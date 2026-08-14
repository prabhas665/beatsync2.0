/**
 * Beat Sync — Room Page JS
 *
 * Handles:
 *  - Socket.IO connection + all sync events
 *  - Audio player (HTML5 Audio API)
 *  - Audio visualizer (Canvas + Web Audio API)
 *  - QR code generation
 *  - File upload with progress
 *  - Activity feed
 *  - Users list
 *  - Host/Guest mode UI
 */

/* ─── URL Params ─────────────────────────────────────────────────────────── */
const params    = new URLSearchParams(window.location.search);
const ROOM_CODE = params.get('room')?.toUpperCase();
const USERNAME  = params.get('user');
const IS_HOST_PARAM = params.get('host') === '1';

// Redirect if missing params
if (!ROOM_CODE || !USERNAME) {
  window.location.href = '/';
}

/* ─── State ──────────────────────────────────────────────────────────────── */
let state = {
  isHost:        false,
  mySocketId:    null,
  hostSocketId:  null,
  users:         [],
  currentTrack:  null,
  isPlaying:     false,
  isSeeking:     false,
  isMuted:       false,
  volume:        0.8,
  defaultSongs:  [],
};

/* ─── DOM Refs ────────────────────────────────────────────────────────────── */
const audio           = document.getElementById('audio-player');
const playPauseBtn    = document.getElementById('play-pause-btn');
const iconPlay        = playPauseBtn.querySelector('.icon-play');
const iconPause       = playPauseBtn.querySelector('.icon-pause');
const progressFill    = document.getElementById('progress-fill');
const progressBar     = document.getElementById('progress-bar');
const progressThumb   = document.getElementById('progress-thumb');
const timeCurrent     = document.getElementById('time-current');
const timeTotal       = document.getElementById('time-total');
const trackName       = document.getElementById('track-name');
const trackMeta       = document.getElementById('track-meta');
const usersList       = document.getElementById('users-list');
const userCount       = document.getElementById('user-count');
const activityFeed    = document.getElementById('activity-feed');
const uploadZone      = document.getElementById('upload-zone');
const uploadInput     = document.getElementById('audio-file-input');
const uploadSection   = document.getElementById('upload-section');
const guestNotice     = document.getElementById('guest-notice');
const uploadProgWrap  = document.getElementById('upload-progress-wrap');
const uploadProgFill  = document.getElementById('upload-progress-fill');
const uploadProgText  = document.getElementById('upload-progress-text');
const restartBtn      = document.getElementById('restart-btn');
const forwardBtn      = document.getElementById('forward-btn');
const volumeSlider    = document.getElementById('volume-slider');
const volValue        = document.getElementById('vol-value');
const muteBtn         = document.getElementById('mute-btn');
const iconVolOn       = muteBtn.querySelector('.icon-vol-on');
const iconVolOff      = muteBtn.querySelector('.icon-vol-off');
const albumArt        = document.getElementById('album-art');
const toastContainer  = document.getElementById('toast-container');
const headerCodeText  = document.getElementById('header-code-text');
const roomCodeChars   = document.getElementById('room-code-chars');
const copyCodeBtn     = document.getElementById('copy-code-btn');
const leaveBtn        = document.getElementById('leave-room-btn');
const blob1           = document.querySelector('.blob-room-1');
const blob2           = document.querySelector('.blob-room-2');
const playBtnPulse    = document.getElementById('play-btn-pulse');

// Chat DOM elements
const chatForm        = document.getElementById('chat-form');
const chatInput       = document.getElementById('chat-input');
const chatMessages    = document.getElementById('chat-messages');
const tabChat         = document.getElementById('tab-chat');
const tabActivity     = document.getElementById('tab-activity');
const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
const rightPanel      = document.getElementById('right-panel');

// Default Playlist DOM elements
const defaultTracksList = document.getElementById('default-tracks-list');

/* ─── Toast ──────────────────────────────────────────────────────────────── */
function showToast(message, type = 'info', duration = 3000) {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const icons = { success:'✓', error:'✕', info:'ℹ', warning:'⚠' };
  toast.textContent = `${icons[type] || '•'} ${message}`;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toast-out 0.3s forwards';
    setTimeout(() => toast.remove(), 350);
  }, duration);
}

/* ─── Time Format ─────────────────────────────────────────────────────────── */
function fmtTime(secs) {
  if (isNaN(secs) || !isFinite(secs)) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/* ─── Socket.IO Setup ─────────────────────────────────────────────────────── */
const socket = io({ transports: ['websocket', 'polling'] });

socket.on('connect', () => {
  console.log('✅ Connected to server:', socket.id);
  state.mySocketId = socket.id;

  // Join or create room based on URL param
  if (IS_HOST_PARAM) {
    socket.emit('create-room', { username: USERNAME, roomCode: ROOM_CODE });
  } else {
    socket.emit('join-room', { username: USERNAME, roomCode: ROOM_CODE });
  }
});

socket.on('connect_error', (err) => {
  console.error('Socket connection error:', err);
  showToast('Failed to connect to server. Retrying...', 'error');
});

/* ─── Room Joined ─────────────────────────────────────────────────────────── */
socket.on('room-joined', (data) => {
  console.log('📦 Room state received:', data);
  state.isHost      = data.isHost;
  state.mySocketId  = socket.id;
  state.hostSocketId = data.hostSocketId || (data.isHost ? socket.id : null);
  state.users       = data.users;

  updateUI();
  renderUsers(data.users);
  setupRoomCode(data.roomCode);
  generateQR(data.roomCode);

  // Restore playback if there's an active track
  if (data.currentTrack) {
    loadTrack(data.currentTrack);

    // Late joiner sync
    socket.emit('request-sync', { roomCode: data.roomCode });
  }

  // Render chat history
  if (data.messages) {
    renderChatHistory(data.messages);
  }

  // Load default songs list
  loadDefaultSongs();

  showToast(data.isHost ? '🎵 Room created! You\'re the host.' : `✅ Joined room ${data.roomCode}`, 'success');
  addActivity({ type: 'join', message: `You joined room ${data.roomCode}`, timestamp: Date.now() });
});

/* ─── User Events ─────────────────────────────────────────────────────────── */
// (Handled by the duplicate listeners below with updateUserCount — no duplicates here)

socket.on('activity', (data) => {
  addActivity(data);
});

socket.on('new-chat-message', (data) => {
  addChatMessage(data);
});

/* ─── Playback Sync Events ───────────────────────────────────────────────── */
socket.on('play-sync', ({ currentTime, serverTimestamp }) => {
  if (state.isHost) return;
  const latency = (Date.now() - serverTimestamp) / 1000;
  const seekTo  = currentTime + latency;
  audio.currentTime = seekTo;
  audio.play().catch(console.warn);
  state.isPlaying = true;
  updatePlayBtn(true);
});

socket.on('pause-sync', ({ currentTime }) => {
  if (state.isHost) return;
  audio.currentTime = currentTime;
  audio.pause();
  state.isPlaying = false;
  updatePlayBtn(false);
});

socket.on('seek-sync', ({ currentTime }) => {
  if (state.isHost) return;
  audio.currentTime = currentTime;
});

/* ─── Song Change ─────────────────────────────────────────────────────────── */
socket.on('song-changed', ({ track, playbackState }) => {
  loadTrack(track);
  audio.pause();
  audio.currentTime = playbackState.currentTime || 0;
  state.isPlaying = false;
  updatePlayBtn(false);
});

/* ─── Late Joiner Sync ────────────────────────────────────────────────────── */
socket.on('sync-response', ({ playbackState, currentTrack, serverTimestamp }) => {
  if (!currentTrack || state.isHost) return;

  loadTrack(currentTrack);

  let ct = playbackState.currentTime || 0;
  if (playbackState.isPlaying) {
    const elapsed = (Date.now() - serverTimestamp) / 1000;
    ct = ct + elapsed;
  }

  audio.currentTime = ct;

  if (playbackState.isPlaying) {
    audio.play().catch(console.warn);
    state.isPlaying = true;
    updatePlayBtn(true);
  }
});

/* ─── Host Transfer ─────────────────────────────────────────────────────── */
socket.on('host-transferred', (data) => {
  const becameHost = data.newHostId === socket.id;
  state.isHost      = becameHost;
  state.hostSocketId = data.newHostId;
  state.users       = data.users;
  updateUI();
  renderUsers(data.users);
  if (becameHost) {
    showToast('👑 You are now the host!', 'warning');
  }
});

socket.on('error', ({ message }) => {
  showToast(message, 'error', 5000);
  // If not in a room, redirect home after a moment
  setTimeout(() => {
    if (!socket.roomCode) window.location.href = '/';
  }, 3000);
});

/* ─── Load Track ─────────────────────────────────────────────────────────── */
function loadTrack(track) {
  if (state.currentTrack && state.currentTrack.url === track.url) {
    highlightActiveDefaultTrack(track.url);
    return;
  }
  state.currentTrack = track;
  audio.src = track.url;
  audio.load();
  trackName.textContent = track.name;
  trackMeta.textContent = track.size ? formatBytes(track.size) : 'Audio Track';
  timeTotal.textContent = fmtTime(track.duration || 0);
  timeCurrent.textContent = '0:00';
  progressFill.style.width = '0%';
  playPauseBtn.disabled = false;
  albumArt.classList.remove('playing');
  document.title = `${track.name} — Beat Sync`;

  highlightActiveDefaultTrack(track.url);
}

function highlightActiveDefaultTrack(url) {
  const trackItems = document.querySelectorAll('.playlist-track-item');
  trackItems.forEach(item => {
    const trackUrl = item.getAttribute('data-url');
    if (trackUrl === url) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });
}

/* ─── Audio Events ───────────────────────────────────────────────────────── */
audio.addEventListener('loadedmetadata', () => {
  timeTotal.textContent = fmtTime(audio.duration);
});

audio.addEventListener('timeupdate', () => {
  if (state.isSeeking || !audio.duration) return;
  const pct = (audio.currentTime / audio.duration) * 100;
  progressFill.style.width = `${pct}%`;
  timeCurrent.textContent = fmtTime(audio.currentTime);
});

audio.addEventListener('ended', () => {
  state.isPlaying = false;
  updatePlayBtn(false);
  albumArt.classList.remove('playing');
  timeCurrent.textContent = fmtTime(audio.duration);
  progressFill.style.width = '100%';
  if (state.isHost) {
    socket.emit('pause', { roomCode: ROOM_CODE, currentTime: audio.duration });
  }
});

audio.addEventListener('play', () => {
  if (!audioCtx) {
    setupVisualizer();
  } else if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  
  if (audio.readyState < 3) {
    albumArt.classList.add('loading');
    albumArt.classList.remove('playing');
  } else {
    albumArt.classList.remove('loading');
    albumArt.classList.add('playing');
  }
});

audio.addEventListener('playing', () => {
  albumArt.classList.remove('loading');
  albumArt.classList.add('playing');
});

audio.addEventListener('waiting', () => {
  albumArt.classList.add('loading');
  albumArt.classList.remove('playing');
});

audio.addEventListener('pause', () => {
  albumArt.classList.remove('playing');
  albumArt.classList.remove('loading');
});

audio.volume = state.volume;

/* ─── Play/Pause Button ──────────────────────────────────────────────────── */
playPauseBtn.addEventListener('click', () => {
  if (!state.isHost) return;
  if (!audio.src || audio.src === window.location.href) {
    showToast('Upload an audio file first', 'warning');
    return;
  }

  if (audio.paused) {
    audio.play().then(() => {
      state.isPlaying = true;
      updatePlayBtn(true);
      socket.emit('play', { roomCode: ROOM_CODE, currentTime: audio.currentTime });
    }).catch(err => {
      console.error(err);
      showToast('Failed to play audio', 'error');
    });
  } else {
    audio.pause();
    state.isPlaying = false;
    updatePlayBtn(false);
    socket.emit('pause', { roomCode: ROOM_CODE, currentTime: audio.currentTime });
  }
});

/* ─── Restart / Forward ──────────────────────────────────────────────────── */
restartBtn.addEventListener('click', () => {
  if (!state.isHost || !audio.src) return;
  audio.currentTime = 0;
  socket.emit('seek', { roomCode: ROOM_CODE, currentTime: 0 });
});

forwardBtn.addEventListener('click', () => {
  if (!state.isHost || !audio.src) return;
  const t = Math.min(audio.currentTime + 10, audio.duration || 0);
  audio.currentTime = t;
  socket.emit('seek', { roomCode: ROOM_CODE, currentTime: t });
});

/* ─── Progress Bar Seeking ───────────────────────────────────────────────── */
progressBar.addEventListener('mousedown', (e) => {
  if (!state.isHost) return;
  state.isSeeking = true;
  seekTo(e);
});

progressBar.addEventListener('mousemove', (e) => {
  if (!state.isSeeking || !state.isHost) return;
  seekTo(e);
});

document.addEventListener('mouseup', (e) => {
  if (!state.isSeeking) return;
  state.isSeeking = false;
  if (state.isHost) {
    socket.emit('seek', { roomCode: ROOM_CODE, currentTime: audio.currentTime });
  }
});

// Touch support
progressBar.addEventListener('touchstart', (e) => {
  if (!state.isHost) return;
  state.isSeeking = true;
  seekTo(e.touches[0]);
}, { passive: true });

progressBar.addEventListener('touchmove', (e) => {
  if (!state.isSeeking || !state.isHost) return;
  seekTo(e.touches[0]);
}, { passive: true });

progressBar.addEventListener('touchend', () => {
  if (!state.isSeeking) return;
  state.isSeeking = false;
  if (state.isHost) {
    socket.emit('seek', { roomCode: ROOM_CODE, currentTime: audio.currentTime });
  }
});

function seekTo(e) {
  if (!audio.duration) return;
  const rect = progressBar.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const time  = ratio * audio.duration;
  audio.currentTime = time;
  progressFill.style.width = `${ratio * 100}%`;
  timeCurrent.textContent = fmtTime(time);
}

/* ─── Keyboard seek ──────────────────────────────────────────────────────── */
progressBar.addEventListener('keydown', (e) => {
  if (!state.isHost || !audio.duration) return;
  let delta = 0;
  if (e.key === 'ArrowRight') delta = 5;
  if (e.key === 'ArrowLeft')  delta = -5;
  if (delta) {
    audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + delta));
    socket.emit('seek', { roomCode: ROOM_CODE, currentTime: audio.currentTime });
  }
});

/* ─── Volume ─────────────────────────────────────────────────────────────── */
volumeSlider.addEventListener('input', () => {
  const v = parseInt(volumeSlider.value) / 100;
  audio.volume = v;
  audio.muted  = false;
  state.volume = v;
  state.isMuted = false;
  volValue.textContent = `${volumeSlider.value}%`;
  iconVolOn.classList.remove('hidden');
  iconVolOff.classList.add('hidden');
});

muteBtn.addEventListener('click', () => {
  state.isMuted = !state.isMuted;
  audio.muted = state.isMuted;
  iconVolOn.classList.toggle('hidden', state.isMuted);
  iconVolOff.classList.toggle('hidden', !state.isMuted);
});

/* ─── Update Play Button ─────────────────────────────────────────────────── */
function updatePlayBtn(playing) {
  iconPlay.classList.toggle('hidden', playing);
  iconPause.classList.toggle('hidden', !playing);
}

/* ─── Update UI for host/guest mode ──────────────────────────────────────── */
function updateUI() {
  if (state.isHost) {
    uploadSection.classList.remove('hidden');
    guestNotice.classList.add('hidden');
    playPauseBtn.disabled = !state.currentTrack;
    progressBar.style.cursor = 'pointer';
  } else {
    uploadSection.classList.add('hidden');
    guestNotice.classList.remove('hidden');
    playPauseBtn.disabled = true;
    progressBar.style.cursor = 'default';
  }
}

/* ─── Render Users ───────────────────────────────────────────────────────── */
function renderUsers(users) {
  userCount.textContent = users.length;

  usersList.innerHTML = '';
  users.forEach((u, i) => {
    const isMe   = u.socketId === socket.id;
    const isHost = u.socketId === state.hostSocketId;

    const item = document.createElement('div');
    item.className = 'user-item';
    item.style.animationDelay = `${i * 50}ms`;

    item.innerHTML = `
      <div class="user-avatar ${isMe ? 'is-you' : ''}" style="background:${u.avatarColor}">
        ${u.username.charAt(0).toUpperCase()}
      </div>
      <div class="user-info">
        <div class="user-name">${escapeHtml(u.username)}</div>
        <div class="user-badges">
          ${isHost ? '<span class="badge-host">👑 Host</span>' : ''}
          ${isMe   ? '<span class="badge-you">You</span>'   : ''}
        </div>
      </div>
    `;

    usersList.appendChild(item);
  });
}


/* ─── Activity Feed ──────────────────────────────────────────────────────── */
let activityEmpty = activityFeed.querySelector('.activity-empty');

function addActivity(event) {
  // Remove empty state
  if (activityEmpty) {
    activityEmpty.remove();
    activityEmpty = null;
  }

  const icons = {
    join:  '→',
    leave: '←',
    song:  '♪',
    host:  '👑',
  };

  const item = document.createElement('div');
  item.className = 'activity-item';

  item.innerHTML = `
    <div class="activity-icon ${event.type}">
      ${icons[event.type] || '•'}
    </div>
    <div class="activity-content">
      <div class="activity-msg">${escapeHtml(event.message)}</div>
      <div class="activity-time">${formatRelativeTime(event.timestamp)}</div>
    </div>
  `;

  activityFeed.insertBefore(item, activityFeed.firstChild);

  // Keep max 50 items
  while (activityFeed.children.length > 50) {
    activityFeed.removeChild(activityFeed.lastChild);
  }
}

/* ─── Room Code Display ──────────────────────────────────────────────────── */
function setupRoomCode(code) {
  headerCodeText.textContent = code;
  roomCodeChars.textContent  = code;
  document.title = `Room ${code} — Beat Sync`;
}

/* ─── Copy Room Code ─────────────────────────────────────────────────────── */
copyCodeBtn.addEventListener('click', () => {
  const joinUrl = `${window.location.origin}/room.html?room=${ROOM_CODE}&user=Guest&host=0`;
  navigator.clipboard.writeText(ROOM_CODE).then(() => {
    showToast('Room code copied!', 'success');
  }).catch(() => {
    showToast('Code: ' + ROOM_CODE, 'info');
  });
});

/* ─── Leave Room ─────────────────────────────────────────────────────────── */
leaveBtn.addEventListener('click', () => {
  socket.emit('leave-room');
  window.location.href = '/';
});

window.addEventListener('beforeunload', () => {
  socket.emit('leave-room');
});

/* ─── QR Code Generation ─────────────────────────────────────────────────── */
function generateQR(code) {
  const qrContainer = document.getElementById('qr-container');
  const joinUrl = `${window.location.origin}?room=${code}`;

  // Clear container
  qrContainer.innerHTML = '';

  // QRCodeJS library (loaded from js/qrcode.min.js) — creates an img inside the div
  try {
    new QRCode(qrContainer, {
      text:         joinUrl,
      width:        140,
      height:       140,
      colorDark:    '#000000',
      colorLight:   '#ffffff',
      correctLevel: QRCode.CorrectLevel.M,
    });
  } catch (e) {
    console.warn('QR generation failed:', e);
    // Fallback: show the URL as text
    qrContainer.innerHTML = `<div style="font-size:0.6rem;word-break:break-all;padding:4px;color:#333">${joinUrl}</div>`;
  }
}

/* ─── File Upload ─────────────────────────────────────────────────────────── */
uploadZone.addEventListener('click', () => uploadInput.click());

uploadZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') uploadInput.click();
});

uploadInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) handleFileUpload(file);
  uploadInput.value = '';
});

// Drag & Drop
uploadZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  uploadZone.classList.add('dragging');
});

uploadZone.addEventListener('dragleave', (e) => {
  if (!uploadZone.contains(e.relatedTarget)) {
    uploadZone.classList.remove('dragging');
  }
});

uploadZone.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadZone.classList.remove('dragging');
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('audio/')) {
    handleFileUpload(file);
  } else {
    showToast('Please drop an audio file', 'error');
  }
});

async function handleFileUpload(file) {
  if (!state.isHost) return;

  // 100MB limit
  if (file.size > 100 * 1024 * 1024) {
    showToast('File too large. Max 100MB', 'error');
    return;
  }

  showUploadProgress(true);
  setUploadProgress(0, 'Uploading...');

  const formData = new FormData();
  formData.append('audio', file);

  try {
    // Upload with XHR for progress tracking
    const response = await uploadWithProgress(formData, (pct) => {
      setUploadProgress(pct, `Uploading... ${pct}%`);
    });

    if (response.success) {
      setUploadProgress(100, 'Processing...');

      // Get duration from the file locally
      const duration = await getAudioDuration(file);

      const track = {
        name:     file.name.replace(/\.[^.]+$/, ''), // strip extension
        url:      response.url,
        size:     file.size,
        duration: duration,
      };

      loadTrack(track);
      socket.emit('song-change', { roomCode: ROOM_CODE, track });
      showToast(`🎵 Now playing: ${track.name}`, 'success');
    } else {
      showToast('Upload failed: ' + response.message, 'error');
    }
  } catch (err) {
    console.error('Upload error:', err);
    showToast('Upload failed. Please try again.', 'error');
  } finally {
    setTimeout(() => showUploadProgress(false), 1000);
  }
}

function uploadWithProgress(formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) {
        const pct = Math.round((e.loaded / e.total) * 100);
        onProgress(pct);
      }
    });

    xhr.addEventListener('load', () => {
      try {
        resolve(JSON.parse(xhr.responseText));
      } catch (e) {
        reject(new Error('Invalid server response'));
      }
    });

    xhr.addEventListener('error', () => reject(new Error('Network error')));
    xhr.send(formData);
  });
}

function getAudioDuration(file) {
  return new Promise((resolve) => {
    const url  = URL.createObjectURL(file);
    const tmp  = new Audio();
    tmp.preload = 'metadata';
    tmp.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(tmp.duration || 0);
    };
    tmp.onerror = () => resolve(0);
    tmp.src = url;
  });
}

function showUploadProgress(show) {
  if (show) {
    uploadProgWrap.classList.remove('hidden');
    uploadZone.style.pointerEvents = 'none';
    uploadZone.style.opacity = '0.5';
  } else {
    uploadProgWrap.classList.add('hidden');
    uploadZone.style.pointerEvents = '';
    uploadZone.style.opacity = '';
  }
}

function setUploadProgress(pct, text) {
  uploadProgFill.style.width = `${pct}%`;
  uploadProgText.textContent = text;
}

/* ─── Audio Visualizer (Web Audio API) ──────────────────────────────────── */
let audioCtx, analyser, sourceNode, animFrameId;
const visCanvas = document.getElementById('visualizer-canvas');
const visCtx    = visCanvas.getContext('2d');

/* ─── Waveform state ────────────────────────────────────────────────────── */
let wavePoints = [];
const NUM_POINTS = 32;

function setupVisualizer() {
  if (audioCtx) return;
  try {
    audioCtx   = new (window.AudioContext || window.webkitAudioContext)();
    analyser   = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    sourceNode = audioCtx.createMediaElementSource(audio);
    sourceNode.connect(analyser);
    analyser.connect(audioCtx.destination);
    drawVisualizer();
  } catch (e) {
    console.warn('AudioContext not supported:', e);
  }
}

function drawVisualizer() {
  animFrameId = requestAnimationFrame(drawVisualizer);

  const W = visCanvas.offsetWidth;
  const H = visCanvas.offsetHeight;
  if (visCanvas.width !== W || visCanvas.height !== H) {
    visCanvas.width  = W;
    visCanvas.height = H;
    wavePoints = [];
  }

  const isPlaying = analyser && !audio.paused;
  const bufLen = analyser ? analyser.frequencyBinCount : 128;
  const data   = new Uint8Array(bufLen);
  if (isPlaying) {
    analyser.getByteFrequencyData(data);
  }

  visCtx.clearRect(0, 0, W, H);

  // 1. Calculate overall volume and bass averages (for play button pulse & lights)
  let sum = 0, bassSum = 0;
  const bassBins = Math.floor(bufLen * 0.15) || 1;
  for (let i = 0; i < bufLen; i++) {
    sum += data[i];
    if (i < bassBins) bassSum += data[i];
  }
  const normalized = isPlaying ? (sum / bufLen) / 255 : 0;
  const bassNorm   = isPlaying ? (bassSum / bassBins) / 255 : 0;

  // 2. Ambient background light reaction (subtle)
  if (isPlaying) {
    if (blob1) blob1.style.opacity = 0.15 + normalized * 0.25;
    if (blob2) blob2.style.opacity = 0.12 + normalized * 0.20;
  } else {
    if (blob1) blob1.style.opacity = '';
    if (blob2) blob2.style.opacity = '';
  }

  // 3. Play Button Pulse Ring (expanding elegantly with bass hits)
  if (playBtnPulse) {
    if (isPlaying) {
      const pulseScale = 1 + bassNorm * 0.35;
      const pulseOpacity = 0.15 + bassNorm * 0.45;
      playBtnPulse.style.transform = `scale(${pulseScale})`;
      playBtnPulse.style.opacity = pulseOpacity;
    } else {
      playBtnPulse.style.transform = 'scale(1)';
      playBtnPulse.style.opacity = 0;
    }
  }

  // 4. Map frequency data to smooth wave points
  if (wavePoints.length !== NUM_POINTS) {
    wavePoints = new Array(NUM_POINTS).fill(0);
  }

  const step = Math.max(1, Math.floor(bufLen / NUM_POINTS));
  for (let i = 0; i < NUM_POINTS; i++) {
    let binVal = 0;
    if (isPlaying) {
      const from = i * step;
      const to   = Math.min(from + step, bufLen);
      for (let b = from; b < to; b++) binVal += data[b];
      binVal /= (to - from);
    }
    
    // Convert bin value to target height (maximum 75% of canvas height)
    const target = (binVal / 255) * H * 0.75;
    
    // Fast rise, slow fall
    if (target > wavePoints[i]) {
      wavePoints[i] = wavePoints[i] * 0.4 + target * 0.6;
    } else {
      wavePoints[i] = wavePoints[i] * 0.88 + target * 0.12;
    }
  }

  // 5. Draw the waves (Option A: Layered smooth curves with neon purple gradient)
  // We will draw 3 layered overlapping waves for a luxury fluid aesthetic
  const waveLayers = [
    { stroke: '#a855f7', fill: 'rgba(168, 85, 247, 0.04)', phase: 0.0, speed: 0.003, ampMult: 1.0, width: 3.0, glow: 15 },
    { stroke: '#6366f1', fill: 'rgba(99, 102, 241, 0.02)', phase: 2.0, speed: -0.002, ampMult: 0.75, width: 1.8, glow: 0 },
    { stroke: '#ec4899', fill: 'rgba(236, 72, 153, 0.01)', phase: 4.0, speed: 0.004, ampMult: 0.5, width: 1.2, glow: 0 }
  ];

  const sliceW = W / (NUM_POINTS - 1);
  const time = Date.now();

  waveLayers.forEach(wave => {
    visCtx.beginPath();
    
    // Store calculated coordinates for this wave
    const points = [];
    for (let i = 0; i < NUM_POINTS; i++) {
      const x = i * sliceW;
      
      // Calculate smooth time-based phase modulation
      const phase = time * wave.speed + wave.phase + (i * 0.28);
      const amp = wavePoints[i] * wave.ampMult;
      
      // Anchor left and right edges to baseline
      const edgeFade = Math.sin((i / (NUM_POINTS - 1)) * Math.PI);
      const y = H / 2 + Math.sin(phase) * amp * edgeFade;
      
      points.push({ x, y });
    }

    // Connect points using quadratic curves for premium fluid shape
    visCtx.moveTo(points[0].x, points[0].y);
    for (let i = 0; i < NUM_POINTS - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cpX = (p0.x + p1.x) / 2;
      visCtx.quadraticCurveTo(p0.x, p0.y, cpX, (p0.y + p1.y) / 2);
    }
    visCtx.lineTo(W, H / 2);

    // Draw main glowing stroke
    visCtx.save();
    visCtx.strokeStyle = wave.stroke;
    visCtx.lineWidth = wave.width;
    visCtx.globalAlpha = 0.85;
    if (wave.glow > 0 && isPlaying) {
      visCtx.shadowBlur = wave.glow;
      visCtx.shadowColor = wave.stroke;
    }
    visCtx.stroke();
    visCtx.restore();

    // Soft gradient fill
    visCtx.lineTo(W, H);
    visCtx.lineTo(0, H);
    visCtx.closePath();
    visCtx.fillStyle = wave.fill;
    visCtx.fill();
  });

  // Draw a very subtle baseline in the center
  visCtx.beginPath();
  visCtx.moveTo(0, H / 2);
  visCtx.lineTo(W, H / 2);
  visCtx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  visCtx.lineWidth = 1;
  visCtx.stroke();
}

drawVisualizer();

// Unconditional user gesture interaction to ensure visualizer gets unlocked
const resumeAudioContext = () => {
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().then(() => {
      console.log('🔊 AudioContext resumed successfully');
    });
  }
};
document.addEventListener('click', resumeAudioContext);
document.addEventListener('touchstart', resumeAudioContext);
document.addEventListener('keydown', resumeAudioContext);

/* ─── Helpers ────────────────────────────────────────────────────────────── */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* ─── Chat Logic ─────────────────────────────────────────────────────────── */
let chatEmpty = chatMessages ? chatMessages.querySelector('.chat-empty') : null;

function renderChatHistory(messages) {
  if (!chatMessages) return;
  chatMessages.innerHTML = '';
  chatEmpty = null;
  
  if (!messages || messages.length === 0) {
    chatMessages.innerHTML = `
      <div class="chat-empty">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
        <p>No messages yet.<br>Start the conversation!</p>
      </div>
    `;
    chatEmpty = chatMessages.querySelector('.chat-empty');
    return;
  }
  
  messages.forEach(msg => {
    addChatMessage(msg, false);
  });
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addChatMessage(msg, shouldScroll = true) {
  if (!chatMessages) return;
  
  if (chatEmpty) {
    chatEmpty.remove();
    chatEmpty = null;
  }

  const isMe = msg.username.toLowerCase() === USERNAME.toLowerCase();
  const isHost = msg.isHost;
  const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const item = document.createElement('div');
  item.className = `chat-msg-item ${isMe ? 'is-me' : ''}`;

  item.innerHTML = `
    <div class="chat-avatar" style="background:${msg.avatarColor}">
      ${msg.username.charAt(0).toUpperCase()}
    </div>
    <div class="chat-msg-content">
      <div class="chat-msg-header">
        <span class="chat-msg-sender">${escapeHtml(msg.username)}</span>
        ${isHost ? '<span class="badge-host" style="font-size:0.55rem; padding:1px 4px; line-height:1; vertical-align:middle;">👑 Host</span>' : ''}
        ${isMe ? '<span class="badge-you" style="font-size:0.55rem; padding:1px 4px; line-height:1; vertical-align:middle;">You</span>' : ''}
        <span class="chat-msg-time">${time}</span>
      </div>
      <div class="chat-msg-text">${escapeHtml(msg.text)}</div>
    </div>
  `;

  chatMessages.appendChild(item);

  if (shouldScroll) {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }
}

// Chat Form Submit
if (chatForm) {
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    socket.emit('send-chat-message', { roomCode: ROOM_CODE, message: text });
    chatInput.value = '';
  });
}

// Tab Switching
function switchTab(tabId) {
  const chatSection = document.getElementById('chat-section');
  const activitySection = document.getElementById('activity-section');

  if (tabId === 'chat-section') {
    if (tabChat) tabChat.classList.add('active');
    if (tabActivity) tabActivity.classList.remove('active');
    if (chatSection) chatSection.style.display = 'flex';
    if (activitySection) activitySection.style.display = 'none';
    if (chatMessages) chatMessages.scrollTop = chatMessages.scrollHeight;
  } else {
    if (tabChat) tabChat.classList.remove('active');
    if (tabActivity) tabActivity.classList.add('active');
    if (chatSection) chatSection.style.display = 'none';
    if (activitySection) activitySection.style.display = 'flex';
  }
}

if (tabChat) tabChat.addEventListener('click', () => switchTab('chat-section'));
if (tabActivity) tabActivity.addEventListener('click', () => switchTab('activity-section'));

// Responsive Drawer Toggle
if (toggleSidebarBtn) {
  toggleSidebarBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (rightPanel) rightPanel.classList.toggle('open');
  });
}

// Close sidebar on document click (outside of sidebar)
document.addEventListener('click', (e) => {
  if (window.innerWidth < 1100 && rightPanel) {
    if (rightPanel.classList.contains('open') &&
        !rightPanel.contains(e.target) &&
        (!toggleSidebarBtn || !toggleSidebarBtn.contains(e.target))) {
      rightPanel.classList.remove('open');
    }
  }
});

/* ─── Default Playlist Logic ──────────────────────────────────────────────── */
async function loadDefaultSongs() {
  if (!defaultTracksList) return;
  
  try {
    const res = await fetch('/api/default-songs');
    const data = await res.json();
    
    if (data.success && data.songs) {
      state.defaultSongs = data.songs;
      renderDefaultSongs(data.songs);
    } else {
      defaultTracksList.innerHTML = '<div class="playlist-empty">Failed to load tracks</div>';
    }
  } catch (err) {
    console.error('Error fetching default songs:', err);
    defaultTracksList.innerHTML = '<div class="playlist-empty">Error loading tracks</div>';
  }
}

function renderDefaultSongs(songs) {
  if (!defaultTracksList) return;
  defaultTracksList.innerHTML = '';
  
  if (songs.length === 0) {
    defaultTracksList.innerHTML = '<div class="playlist-empty">No default tracks available</div>';
    return;
  }
  
  songs.forEach(song => {
    const isActive = state.currentTrack && state.currentTrack.url === song.url;
    const item = document.createElement('div');
    item.className = `playlist-track-item ${isActive ? 'active' : ''}`;
    item.setAttribute('data-url', song.url);
    
    item.innerHTML = `
      <div class="playlist-track-name" title="${escapeHtml(song.name)}">
        ${escapeHtml(song.name)}
      </div>
      <div class="playlist-track-icon">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="5 3 19 12 5 21 5 3"/>
        </svg>
      </div>
    `;
    
    item.addEventListener('click', () => {
      if (state.isHost) {
        loadTrack(song);
        socket.emit('song-change', { roomCode: ROOM_CODE, track: song });
        showToast(`🎵 Loaded default song: ${song.name}`, 'success');
      } else {
        showToast('Only the host can change tracks', 'warning');
      }
    });
    
    defaultTracksList.appendChild(item);
  });
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatRelativeTime(ts) {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 5) return 'Just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
  return `${Math.floor(diff/3600)}h ago`;
}

/* ─── State Inspector Modal Controls (College Presentation) ──────────────── */
const inspectBtn      = document.getElementById('inspect-state-btn');
const inspectModal    = document.getElementById('inspector-modal');
const inspectClose    = document.getElementById('inspector-modal-close');
const jsonView        = document.getElementById('inspector-json-view');
const copyJsonBtn     = document.getElementById('inspector-copy-btn');
const refreshJsonBtn  = document.getElementById('inspector-refresh-btn');

function openInspector() {
  inspectModal.classList.add('open');
  inspectModal.setAttribute('aria-hidden', 'false');
  requestInspectorData();
}

function closeInspector() {
  inspectModal.classList.remove('open');
  inspectModal.setAttribute('aria-hidden', 'true');
}

function requestInspectorData() {
  jsonView.textContent = "Fetching raw server RAM memory state...";
  socket.emit('request-inspector-state', { roomCode: ROOM_CODE });
}

inspectBtn.addEventListener('click', openInspector);
inspectClose.addEventListener('click', closeInspector);

// Close on background click
inspectModal.addEventListener('click', (e) => {
  if (e.target === inspectModal) closeInspector();
});

// Refresh button click
refreshJsonBtn.addEventListener('click', requestInspectorData);

// Copy JSON to clipboard
copyJsonBtn.addEventListener('click', () => {
  const text = jsonView.textContent;
  navigator.clipboard.writeText(text).then(() => {
    showToast('JSON state copied to clipboard!', 'success');
  }).catch(() => {
    showToast('Failed to copy text', 'error');
  });
});

// Close inspector on Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeInspector();
});

// Socket listener for inspector state return
socket.on('inspector-state', (data) => {
  if (data.error) {
    jsonView.textContent = JSON.stringify(data, null, 2);
    jsonView.style.color = '#ef4444'; // red for errors
  } else {
    jsonView.textContent = JSON.stringify(data, null, 2);
    jsonView.style.color = '#a5b4fc'; // default violet
  }
});

/* ─── Initial UI State ───────────────────────────────────────────────────── */
updateUI();
setupRoomCode(ROOM_CODE);
