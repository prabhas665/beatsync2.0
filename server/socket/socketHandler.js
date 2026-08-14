/**
 * Beat Sync — Socket.IO Handler (No Auth / No DB)
 *
 * In-memory room management:
 *   rooms = Map<roomCode, RoomState>
 *
 * RoomState {
 *   code: string
 *   hostId: string            // socket.id of current host
 *   users: Map<socketId, User>
 *   playbackState: PlaybackState
 *   currentTrack: TrackInfo | null
 * }
 *
 * User { socketId, username, avatarColor, joinedAt }
 * PlaybackState { isPlaying, currentTime, lastUpdated, serverTimestamp }
 * TrackInfo { name, url, duration }
 */

const fs = require('fs');
const path = require('path');

const rooms = new Map();

// Setup server logs file for college evaluation demonstration
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}
const logFilePath = path.join(logsDir, 'room_activity.log');

function logActivity(message) {
  const timestamp = new Date().toLocaleString();
  const logLine = `[${timestamp}] ${message}\r\n`;
  fs.appendFileSync(logFilePath, logLine, 'utf8');
}

// Generate a random avatar color
const AVATAR_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316',
  '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6',
];
function randomColor() {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

const MAX_USERS = 10;

const socketHandler = (io) => {
  io.on('connection', (socket) => {
    console.log(`🔌 Connected: ${socket.id}`);

    // ───────────────────────────────────────────────────────────────────────
    // CREATE ROOM
    // ───────────────────────────────────────────────────────────────────────
    socket.on('create-room', ({ username, roomCode }) => {
      const code = roomCode?.toUpperCase();
      if (!code || !username) {
        return socket.emit('error', { message: 'Invalid room code or username.' });
      }

      let room = rooms.get(code);

      // Handle reconnect/refresh if room already exists
      if (room) {
        const hostActive = room.users.has(room.hostId);
        const existingUser = [...room.users.values()].find(
          (u) => u.username.toLowerCase() === username.trim().toLowerCase()
        );

        if (!hostActive || (existingUser && room.hostId === existingUser.socketId)) {
          // Reclaim host status
          if (existingUser) {
            room.users.delete(existingUser.socketId);
          }

          const user = {
            socketId: socket.id,
            username: username.trim().slice(0, 20),
            avatarColor: existingUser ? existingUser.avatarColor : randomColor(),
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
            user,
            users: [...room.users.values()],
            playbackState: room.playbackState,
            currentTrack: room.currentTrack,
            messages: room.messages || [],
          });

          // Notify others
          socket.to(code).emit('user-joined', { users: [...room.users.values()] });

          logActivity(`👑 HOST "${username}" reclaimed Room "${code}" (Socket ID: ${socket.id})`);
          console.log(`👑 Host reclaimed room: ${code}`);
          return;
        } else {
          return socket.emit('error', { message: 'Room code already in use.' });
        }
      }

      const user = {
        socketId: socket.id,
        username: username.trim().slice(0, 20),
        avatarColor: randomColor(),
        joinedAt: Date.now(),
      };

      room = {
        code,
        hostId: socket.id,
        users: new Map([[socket.id, user]]),
        playbackState: { isPlaying: false, currentTime: 0, lastUpdated: Date.now(), serverTimestamp: Date.now() },
        currentTrack: null,
        messages: [],
      };

      rooms.set(code, room);
      socket.join(code);
      socket.roomCode = code;

      socket.emit('room-joined', {
        roomCode: code,
        isHost: true,
        hostSocketId: socket.id,
        user,
        users: [...room.users.values()],
        playbackState: room.playbackState,
        currentTrack: room.currentTrack,
        messages: room.messages || [],
      });

      logActivity(`🏠 HOST "${username}" created Room "${code}" (Socket ID: ${socket.id})`);
      console.log(`🏠 Room created: ${code} by ${username}`);
    });

    // ───────────────────────────────────────────────────────────────────────
    // JOIN ROOM
    // ───────────────────────────────────────────────────────────────────────
    socket.on('join-room', ({ username, roomCode }) => {
      const code = roomCode?.toUpperCase();
      if (!code || !username) {
        return socket.emit('error', { message: 'Username and room code are required.' });
      }

      const room = rooms.get(code);
      if (!room) {
        return socket.emit('error', { message: 'Room not found. Check the room code and try again.' });
      }

      // Check if username already exists in this room (clean up duplicate on refresh)
      const existingUser = [...room.users.values()].find(
        (u) => u.username.toLowerCase() === username.trim().toLowerCase()
      );
      if (existingUser) {
        room.users.delete(existingUser.socketId);
      }

      if (room.users.size >= MAX_USERS) {
        return socket.emit('error', { message: `Room is full (max ${MAX_USERS} users).` });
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

      // Send full state to joiner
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

      // Notify others
      socket.to(code).emit('user-joined', { user, users: [...room.users.values()] });

      // Activity log
      io.to(code).emit('activity', {
        type: 'join',
        username: user.username,
        timestamp: Date.now(),
        message: `${user.username} joined the room`,
      });

      logActivity(`👤 USER "${username}" joined Room "${code}" (Socket ID: ${socket.id})`);
      console.log(`👤 ${username} joined room ${code} (${room.users.size}/${MAX_USERS})`);
    });

    // ───────────────────────────────────────────────────────────────────────
    // PLAYBACK — HOST ONLY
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

    // ───────────────────────────────────────────────────────────────────────
    // SONG CHANGE (Host uploads/changes song)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('song-change', ({ roomCode, track }) => {
      const room = rooms.get(roomCode);
      if (!room || room.hostId !== socket.id) return;

      room.currentTrack = track;
      room.playbackState.isPlaying = false;
      room.playbackState.currentTime = 0;
      room.playbackState.lastUpdated = Date.now();

      // Broadcast to all (including sender) so everyone's UI updates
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
    // CHAT MESSAGES
    // ───────────────────────────────────────────────────────────────────────
    socket.on('send-chat-message', ({ roomCode, message }) => {
      const room = rooms.get(roomCode);
      if (!room) return;

      const user = room.users.get(socket.id);
      if (!user) return;

      if (!message || message.trim() === '') return;

      const msgObj = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
        username: user.username,
        text: message.trim().slice(0, 150),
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
    // SYNC REQUEST (Late joiners ask for current state)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('request-sync', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room) return;

      // Compute current time accounting for elapsed time if playing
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
    // DISCONNECT
    // ───────────────────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      const code = socket.roomCode;
      if (!code) return;

      const room = rooms.get(code);
      if (!room) return;

      const user = room.users.get(socket.id);
      const wasHost = room.hostId === socket.id;

      room.users.delete(socket.id);

      logActivity(`🔌 USER "${user?.username || 'Unknown'}" disconnected from Room "${code}" (Socket ID: ${socket.id})`);
      console.log(`🔌 Disconnected: ${socket.id} from room ${code}`);

      // Empty room — cleanup
      if (room.users.size === 0) {
        rooms.delete(code);
        logActivity(`🗑️ ROOM "${code}" deleted because it became empty`);
        console.log(`🗑️ Room ${code} deleted (empty)`);
        return;
      }

      // Notify remaining users
      io.to(code).emit('user-left', {
        socketId: socket.id,
        username: user?.username || 'Someone',
        users: [...room.users.values()],
      });

      io.to(code).emit('activity', {
        type: 'leave',
        username: user?.username || 'Someone',
        timestamp: Date.now(),
        message: `${user?.username || 'Someone'} left the room`,
      });

      // Host transfer
      if (wasHost) {
        const nextUser = room.users.values().next().value;
        if (nextUser) {
          room.hostId = nextUser.socketId;

          io.to(code).emit('host-transferred', {
            newHostId: nextUser.socketId,
            newHostName: nextUser.username,
            users: [...room.users.values()],
          });

          io.to(code).emit('activity', {
            type: 'host',
            username: nextUser.username,
            timestamp: Date.now(),
            message: `${nextUser.username} is now the host`,
          });

          logActivity(`👑 HOST TRANSFERRED to "${nextUser.username}" in Room "${code}"`);
          console.log(`👑 Host transferred to ${nextUser.username} in room ${code}`);
        }
      }
    });

    // ───────────────────────────────────────────────────────────────────────
    // LEAVE ROOM (Explicit)
    // ───────────────────────────────────────────────────────────────────────
    socket.on('leave-room', () => {
      socket.disconnect(true);
    });

    // ───────────────────────────────────────────────────────────────────────
    // REQUEST STATE FOR EVALUATOR DEBUG PANEL
    // ───────────────────────────────────────────────────────────────────────
    socket.on('request-inspector-state', ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room) {
        return socket.emit('inspector-state', { error: `Room ${roomCode} not found in server memory.` });
      }

      // Format room data into standard JSON objects/arrays (since Map is not natively JSON stringifiable)
      const inspectableState = {
        serverMetadata: {
          timestamp: new Date().toLocaleString(),
          logFilePath: 'server/logs/room_activity.log',
          storageMechanism: 'Node.js in-memory Map (RAM)',
          maxConnectedUsersLimit: MAX_USERS,
        },
        roomDetails: {
          code: room.code,
          activeHostSocketId: room.hostId,
          activeHostName: room.users.get(room.hostId)?.username || 'No Host',
          totalUsersConnected: room.users.size
        },
        connectedUsersList: [...room.users.values()].map(u => ({
          socketId: u.socketId,
          username: u.username,
          avatarColor: u.avatarColor,
          joinedAtString: new Date(u.joinedAt).toLocaleTimeString(),
        })),
        playbackState: {
          isPlaying: room.playbackState.isPlaying,
          currentTimeSeconds: room.playbackState.currentTime.toFixed(2) + 's',
          lastUpdatedString: new Date(room.playbackState.lastUpdated).toLocaleTimeString()
        },
        currentTrack: room.currentTrack ? {
          name: room.currentTrack.name,
          url: room.currentTrack.url,
          fileSizeBytes: room.currentTrack.size,
          durationFormatted: room.currentTrack.duration ? (room.currentTrack.duration.toFixed(1) + 's') : 'Unknown'
        } : 'No audio loaded'
      };

      socket.emit('inspector-state', inspectableState);
    });
  });
};

module.exports = socketHandler;
