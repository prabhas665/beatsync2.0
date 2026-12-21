/**
 * ============================================================
 * socketHandler.js — Ultimate Real-Time Sync & State Engine
 * Beat Sync · Phase-Locked Audio Relay, Session Security & Telemetry
 * ============================================================
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// In-Memory Storage of Active Listening Rooms
const rooms = new Map();

// Map of room uploads for storage garbage collection: Map<roomCode, Set<filePath>>
const roomUploads = new Map();

// Host Reconnect Grace Timers: Map<roomCode, { timer, oldHostId, hostToken }>
const hostGraceTimers = new Map();

// Rate Limiting Map: Map<socketId, { count, resetTime }>
const rateLimits = new Map();

// Server Logs Directory & File
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}
const logFilePath = path.join(logsDir, 'room_activity.log');

function logActivity(message) {
  const timestamp = new Date().toLocaleString();
  const logLine = `[${timestamp}] ${message}\r\n`;
  try {
    fs.appendFileSync(logFilePath, logLine, 'utf8');
  } catch (e) {}
}

// Generate Secure Host Token
function generateToken() {
  return 'hst_' + crypto.randomBytes(16).toString('hex');
}

// Avatar Colors
const AVATAR_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316',
  '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6',
];
function randomColor() {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

const MAX_USERS = 10;

// Rate limit helper (max 5 events per 2 seconds)
function checkRateLimit(socketId, maxAllowed = 5, windowMs = 2000) {
  const now = Date.now();
  let record = rateLimits.get(socketId);
  if (!record || now > record.resetTime) {
    record = { count: 1, resetTime: now + windowMs };
    rateLimits.set(socketId, record);
    return true;
  }
  record.count++;
  return record.count <= maxAllowed;
}

// Garbage Collect Room Uploaded Files
function cleanupRoomUploads(roomCode) {
  const files = roomUploads.get(roomCode);
  if (files && files.size > 0) {
    files.forEach((filePath) => {
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          logActivity(`🧹 Deleted uploaded file: ${path.basename(filePath)} for Room ${roomCode}`);
          console.log(`🧹 Auto-purged uploaded file: ${path.basename(filePath)}`);
        }
      } catch (err) {
        console.warn('Failed to delete uploaded file:', err.message);
      }
    });
    roomUploads.delete(roomCode);
  }
}

const socketHandler = (io) => {
  io.on('connection', (socket) => {
    // ───────────────────────────────────────────────────────────────────────
    // 1. CREATE ROOM (With Host Token & Reconnect Reclaim)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('create-room', ({ username, roomCode, hostToken }) => {
      const code = roomCode?.toUpperCase();
      if (!code || !username) {
        return socket.emit('error', { message: 'Invalid room code or username.' });
      }

      let room = rooms.get(code);

      // Handle Reconnection / Refresh if room already exists
      if (room) {
        // Clear any active grace period timer
        const grace = hostGraceTimers.get(code);
        if (grace) {
          clearTimeout(grace.timer);
          hostGraceTimers.delete(code);
        }

        const isAuthorizedHost = (hostToken && room.hostToken === hostToken) ||
                                 (!room.users.has(room.hostId) && room.hostUsername === username.trim());

        if (isAuthorizedHost) {
          // Clean up old socket if existing
          for (const [sId, u] of room.users.entries()) {
            if (u.username.toLowerCase() === username.trim().toLowerCase()) {
              room.users.delete(sId);
            }
          }

          const user = {
            socketId: socket.id,
            username: username.trim().slice(0, 20),
            avatarColor: randomColor(),
            joinedAt: Date.now(),
          };

          room.users.set(socket.id, user);
          room.hostId = socket.id;
          socket.join(code);
          socket.roomCode = code;

          socket.emit('room-joined', {
            roomCode: code,
            isHost: true,
            hostSocketId: socket.id,
            hostToken: room.hostToken,
            user,
            users: [...room.users.values()],
            playbackState: room.playbackState,
            currentTrack: room.currentTrack,
            messages: room.messages || [],
          });

          socket.to(code).emit('user-joined', { user, users: [...room.users.values()] });
          logActivity(`👑 HOST "${username}" reclaimed Room "${code}" via secure token`);
          console.log(`👑 Host reclaimed room: ${code}`);
          return;
        } else {
          return socket.emit('error', { message: 'Room code is already active. Please enter as Guest or pick a new code.' });
        }
      }

      // New Room Creation
      const newHostToken = generateToken();
      const user = {
        socketId: socket.id,
        username: username.trim().slice(0, 20),
        avatarColor: randomColor(),
        joinedAt: Date.now(),
      };

      room = {
        code,
        hostId: socket.id,
        hostUsername: user.username,
        hostToken: newHostToken,
        users: new Map([[socket.id, user]]),
        playbackState: { isPlaying: false, currentTime: 0, lastUpdated: Date.now(), serverTimestamp: Date.now() },
        currentTrack: null,
        messages: [],
        createdAt: Date.now(),
      };

      rooms.set(code, room);
      socket.join(code);
      socket.roomCode = code;

      socket.emit('room-joined', {
        roomCode: code,
        isHost: true,
        hostSocketId: socket.id,
        hostToken: newHostToken,
        user,
        users: [...room.users.values()],
        playbackState: room.playbackState,
        currentTrack: room.currentTrack,
        messages: room.messages || [],
      });

      logActivity(`🏠 HOST "${username}" created Room "${code}"`);
      console.log(`🏠 Room created: ${code} by ${username}`);
    });

    // ───────────────────────────────────────────────────────────────────────
    // 2. JOIN ROOM (Guest)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('join-room', ({ username, roomCode }) => {
      const code = roomCode?.toUpperCase();
      if (!code || !username) {
        return socket.emit('error', { message: 'Username and room code are required.' });
      }

      const room = rooms.get(code);
      if (!room) {
        return socket.emit('error', { message: 'Room not found. Check code and try again.' });
      }

      // Check duplicates
      const existingUser = [...room.users.values()].find(
        (u) => u.username.toLowerCase() === username.trim().toLowerCase()
      );
      if (existingUser) {
        room.users.delete(existingUser.socketId);
      }

      if (room.users.size >= MAX_USERS) {
        return socket.emit('error', { message: `Room is at max capacity (${MAX_USERS} users).` });
      }

      const user = {
        socketId: socket.id,
        username: username.trim().slice(0, 20),
        avatarColor: existingUser ? existingUser.avatarColor : randomColor(),
        joinedAt: Date.now(),
      };

      room.users.set(socket.id, user);
      socket.join(code);
      socket.roomCode = code;

      socket.emit('room-joined', {
        roomCode: code,
        isHost: false,
        hostSocketId: room.hostId,
        user,
        users: [...room.users.values()],
        playbackState: room.playbackState,
        currentTrack: room.currentTrack,
        messages: room.messages || [],
      });

      socket.to(code).emit('user-joined', { user, users: [...room.users.values()] });

      io.to(code).emit('activity', {
        type: 'join',
        username: user.username,
        timestamp: Date.now(),
        message: `${user.username} joined the room`,
      });

      logActivity(`👤 USER "${username}" joined Room "${code}"`);
    });

    // ───────────────────────────────────────────────────────────────────────
    // 3. PLAYBACK SYNC & HOST HEARTBEAT (Phase-Locked Audio)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('play', ({ roomCode, currentTime }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;

      room.playbackState.isPlaying = true;
      room.playbackState.currentTime = currentTime || 0;
      room.playbackState.lastUpdated = Date.now();
      room.playbackState.serverTimestamp = Date.now();

      socket.to(roomCode).emit('play-sync', {
        currentTime: currentTime || 0,
        serverTimestamp: Date.now(),
      });
    });

    socket.on('pause', ({ roomCode, currentTime }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;

      room.playbackState.isPlaying = false;
      room.playbackState.currentTime = currentTime || 0;
      room.playbackState.lastUpdated = Date.now();

      socket.to(roomCode).emit('pause-sync', { currentTime: currentTime || 0 });
    });

    socket.on('seek', ({ roomCode, currentTime }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;

      room.playbackState.currentTime = currentTime || 0;
      room.playbackState.lastUpdated = Date.now();

      socket.to(roomCode).emit('seek-sync', { currentTime: currentTime || 0 });
    });

    // Host Periodic Heartbeat (Relayed every 3 seconds to eliminate audio drift)
    socket.on('host-heartbeat', ({ roomCode, currentTime, isPlaying }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;

      room.playbackState.currentTime = currentTime;
      room.playbackState.isPlaying = isPlaying;
      room.playbackState.lastUpdated = Date.now();

      // Relay pulse to guests
      socket.to(roomCode).emit('sync-pulse', {
        targetTime: currentTime,
        isPlaying,
        serverTimestamp: Date.now(),
      });
    });

    // ───────────────────────────────────────────────────────────────────────
    // 4. SONG CHANGE
    // ───────────────────────────────────────────────────────────────────────
    socket.on('song-change', ({ roomCode, track }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;

      room.currentTrack = track;
      room.playbackState.isPlaying = false;
      room.playbackState.currentTime = 0;
      room.playbackState.lastUpdated = Date.now();

      io.to(roomCode).emit('song-changed', {
        track,
        playbackState: room.playbackState,
      });

      io.to(roomCode).emit('activity', {
        type: 'song',
        username: room.users.get(socket.id)?.username || 'Host',
        timestamp: Date.now(),
        message: `Now playing: ${track.name}`,
      });
    });

    // ───────────────────────────────────────────────────────────────────────
    // 5. CHAT MESSAGES (With Server-Side Sanitization & Rate Limiting)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('send-chat-message', ({ roomCode, message }) => {
      const room = rooms.get(roomCode);
      if (!room) return;
      const user = room.users.get(socket.id);
      if (!user) return;

      // Rate limit check
      if (!checkRateLimit(socket.id, 5, 2000)) {
        return socket.emit('error', { message: 'Chatting too fast. Please wait a moment.' });
      }

      if (!message || typeof message !== 'string') return;
      const cleanText = message.trim().slice(0, 150);
      if (!cleanText) return;

      const msgObj = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        username: user.username,
        text: cleanText,
        avatarColor: user.avatarColor,
        isHost: room.hostId === socket.id,
        timestamp: Date.now(),
      };

      if (!room.messages) room.messages = [];
      room.messages.push(msgObj);
      if (room.messages.length > 100) room.messages.shift();

      io.to(roomCode).emit('new-chat-message', msgObj);
    });

    // ───────────────────────────────────────────────────────────────────────
    // 6. EMOJI REACTIONS (With Rate Limiting)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('send-reaction', ({ roomCode, emoji }) => {
      const room = rooms.get(roomCode);
      if (!room) return;
      const user = room.users.get(socket.id);
      if (!user) return;

      // Rate limit check
      if (!checkRateLimit(socket.id, 8, 2000)) return;

      socket.to(roomCode).emit('new-reaction', {
        emoji,
        username: user.username,
        avatarColor: user.avatarColor,
        timestamp: Date.now(),
      });
    });

    // ───────────────────────────────────────────────────────────────────────
    // 7. TYPING INDICATOR & PING
    // ───────────────────────────────────────────────────────────────────────
    socket.on('typing', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room) return;
      const user = room.users.get(socket.id);
      if (!user) return;

      socket.to(roomCode).emit('user-typing', {
        username: user.username,
        socketId: socket.id,
      });
    });

    socket.on('ping-latency', (callback) => {
      if (typeof callback === 'function') callback();
    });

    // ───────────────────────────────────────────────────────────────────────
    // 8. LATE JOINER SYNC REQUEST
    // ───────────────────────────────────────────────────────────────────────
    socket.on('request-sync', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room) return;

      let currentTime = room.playbackState.currentTime;
      if (room.playbackState.isPlaying) {
        const elapsed = (Date.now() - room.playbackState.lastUpdated) / 1000;
        currentTime = Math.min(currentTime + elapsed, room.currentTrack?.duration || currentTime + elapsed);
      }

      socket.emit('sync-response', {
        playbackState: { ...room.playbackState, currentTime },
        currentTrack: room.currentTrack,
        serverTimestamp: Date.now(),
      });
    });

    // ───────────────────────────────────────────────────────────────────────
    // 9. DISCONNECT (With 5s Host Grace Window & Auto-Storage Purge)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      const code = socket.roomCode;
      if (!code) return;

      const room = rooms.get(code);
      if (!room) return;

      const user = room.users.get(socket.id);
      const wasHost = room.hostId === socket.id;

      room.users.delete(socket.id);
      rateLimits.delete(socket.id);

      logActivity(`🔌 USER "${user?.username || 'Unknown'}" disconnected from Room "${code}"`);

      // If room is completely empty, clean up after 10 seconds unless reconnected
      if (room.users.size === 0) {
        setTimeout(() => {
          const currentRoom = rooms.get(code);
          if (currentRoom && currentRoom.users.size === 0) {
            cleanupRoomUploads(code);
            rooms.delete(code);
            logActivity(`🗑️ Empty Room "${code}" automatically destroyed & storage purged`);
            console.log(`🗑️ Room ${code} destroyed`);
          }
        }, 10000);
        return;
      }

      // Notify remaining users
      io.to(code).emit('user-left', {
        socketId: socket.id,
        username: user?.username || 'Someone',
        users: [...room.users.values()],
      });

      // Host Grace Period (5 seconds before transferring host to a guest)
      if (wasHost) {
        const timer = setTimeout(() => {
          const currentRoom = rooms.get(code);
          if (!currentRoom) return;

          // If host hasn't reclaimed within 5 seconds, transfer crown
          if (!currentRoom.users.has(currentRoom.hostId)) {
            const nextUser = currentRoom.users.values().next().value;
            if (nextUser) {
              currentRoom.hostId = nextUser.socketId;
              currentRoom.hostUsername = nextUser.username;

              io.to(code).emit('host-transferred', {
                newHostId: nextUser.socketId,
                newHostName: nextUser.username,
                users: [...currentRoom.users.values()],
              });

              io.to(code).emit('activity', {
                type: 'host',
                username: nextUser.username,
                timestamp: Date.now(),
                message: `${nextUser.username} is now the host`,
              });

              logActivity(`👑 Host transferred to "${nextUser.username}" after timeout`);
            }
          }
          hostGraceTimers.delete(code);
        }, 5000);

        hostGraceTimers.set(code, { timer, oldHostId: socket.id, hostToken: room.hostToken });
      }
    });

    socket.on('leave-room', () => {
      socket.disconnect(true);
    });

    // ───────────────────────────────────────────────────────────────────────
    // 10. STATE INSPECTOR 2.0 (Real-Time Telemetry Dashboard)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('request-inspector-state', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room) {
        return socket.emit('inspector-state', { error: `Room ${roomCode} not active in server RAM.` });
      }

      const mem = process.memoryUsage();
      let uploadsSizeTotal = 0;
      const uploadsList = roomUploads.get(roomCode);
      if (uploadsList) {
        uploadsList.forEach((fp) => {
          try {
            if (fs.existsSync(fp)) uploadsSizeTotal += fs.statSync(fp).size;
          } catch (e) {}
        });
      }

      const telemetry = {
        serverTelemetry: {
          uptimeSeconds: Math.floor(process.uptime()),
          nodeVersion: process.version,
          totalActiveRooms: rooms.size,
          heapUsedMb: (mem.heapUsed / (1024 * 1024)).toFixed(2) + ' MB',
          rssMb: (mem.rss / (1024 * 1024)).toFixed(2) + ' MB',
          roomDiskFootprintMb: (uploadsSizeTotal / (1024 * 1024)).toFixed(2) + ' MB',
        },
        roomSession: {
          code: room.code,
          activeHostSocketId: room.hostId,
          activeHostName: room.hostUsername || room.users.get(room.hostId)?.username,
          hasHostTokenProtection: !!room.hostToken,
          connectedUsersCount: room.users.size,
          roomAgeMinutes: Math.floor((Date.now() - room.createdAt) / 60000),
        },
        phaseLockedPlayback: {
          isPlaying: room.playbackState.isPlaying,
          currentTimeSeconds: room.playbackState.currentTime.toFixed(2) + 's',
          heartbeatRelayActive: true,
          lastUpdatedAgoMs: Date.now() - room.playbackState.lastUpdated + 'ms',
        },
        currentTrack: room.currentTrack || 'No audio loaded',
        connectedUsersList: [...room.users.values()].map((u) => ({
          username: u.username,
          socketId: u.socketId,
          isHost: u.socketId === room.hostId,
        })),
      };

      socket.emit('inspector-state', telemetry);
    });
  });
};

// Export upload tracker helper
socketHandler.registerRoomUpload = function (roomCode, filePath) {
  if (!roomUploads.has(roomCode)) {
    roomUploads.set(roomCode, new Set());
  }
  roomUploads.get(roomCode).add(filePath);
};

module.exports = socketHandler;
