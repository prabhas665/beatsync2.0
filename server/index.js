require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const os = require('os');

const socketHandler = require('./socket/socketHandler');

// ─── Process Resilience & Global Exception Guards ─────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('⚠️ Uncaught Exception intercepted:', err.message, err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('⚠️ Unhandled Promise Rejection at:', promise, 'reason:', reason);
});

// ─── Initialize Express & HTTP Server ─────────────────────────────────────────
const app = express();
const httpServer = http.createServer(app);

// ─── LAN Network IP Discovery ─────────────────────────────────────────────────
function getLocalNetworkIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Find the first non-internal IPv4 address (Wi-Fi or Ethernet)
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// ─── Socket.IO Setup ──────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

socketHandler(io);

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Ensure uploads directory exists ─────────────────────────────────────────
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// ─── Multer config for audio uploads ─────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const roomPrefix = req.query.roomCode ? `${req.query.roomCode.toUpperCase()}_` : '';
    cb(null, `${roomPrefix}${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB limit
  fileFilter: (req, file, cb) => {
    const allowedMime = [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/ogg',
      'audio/flac',
      'audio/aac',
      'audio/x-m4a',
      'audio/mp4',
    ];
    if (allowedMime.includes(file.mimetype) || file.originalname.match(/\.(mp3|wav|ogg|flac|aac|m4a)$/i)) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files (MP3, WAV, OGG, FLAC, AAC, M4A) are allowed'));
    }
  },
});

// ─── Upload Route (Room-Associated) ───────────────────────────────────────────
app.post('/api/upload', upload.single('audio'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No audio file provided' });
  }

  const fileUrl = `/uploads/${req.file.filename}`;
  const roomCode = req.query.roomCode ? req.query.roomCode.toUpperCase() : null;

  // Track upload with room in socketHandler if room is provided
  if (roomCode && socketHandler.registerRoomUpload) {
    socketHandler.registerRoomUpload(roomCode, path.join(uploadsDir, req.file.filename));
  }

  res.json({
    success: true,
    url: fileUrl,
    filename: req.file.filename,
    originalName: req.file.originalname,
    size: req.file.size,
    roomCode,
  });
});

// ─── Network Info Endpoint (For Mobile QR Scanning on same Wi-Fi) ─────────────
app.get('/api/network-info', (req, res) => {
  const lanIp = getLocalNetworkIp();
  const port = process.env.PORT || 5000;
  res.json({
    success: true,
    lanIp,
    port,
    lanUrl: `http://${lanIp}:${port}`,
    localUrl: `http://localhost:${port}`,
    timestamp: new Date().toISOString(),
  });
});

// ─── Health & Telemetry Check ─────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    success: true,
    status: 'Beat Sync Ultimate Engine running',
    version: '2.5.0-ultimate',
    uptimeSeconds: Math.floor(process.uptime()),
    lanIp: getLocalNetworkIp(),
    memory: {
      rssMb: (mem.rss / (1024 * 1024)).toFixed(1),
      heapUsedMb: (mem.heapUsed / (1024 * 1024)).toFixed(1),
    },
    timestamp: new Date().toISOString(),
  });
});

// ─── Get Default Songs List ───────────────────────────────────────────────────
const songsDir = path.join(__dirname, '../songs');
app.get('/api/default-songs', (req, res) => {
  if (!fs.existsSync(songsDir)) {
    return res.json({ success: true, songs: [] });
  }
  fs.readdir(songsDir, (err, files) => {
    if (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
    const audioFiles = files.filter((f) => f.match(/\.(mp3|wav|ogg|flac|aac|m4a)$/i));
    const songs = audioFiles.map((file) => {
      const filePath = path.join(songsDir, file);
      const stat = fs.statSync(filePath);
      return {
        name: file.replace(/\.[^.]+$/, ''),
        url: `/songs-static/${encodeURIComponent(file)}`,
        size: stat.size,
        duration: 0,
      };
    });
    res.json({ success: true, songs });
  });
});

// ─── Static Files ─────────────────────────────────────────────────────────────
app.use('/uploads', express.static(uploadsDir));
app.use('/songs-static', express.static(songsDir));
app.use(express.static(path.join(__dirname, '../client')));

// ─── Clean Route for Room View (/room -> room.html) ───────────────────────────
app.get('/room', (req, res) => {
  res.sendFile(path.join(__dirname, '../client', 'room.html'));
});

// ─── SPA Fallback ─────────────────────────────────────────────────────────────
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '../client', 'index.html'));
});

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Express Error:', err.message);
  res.status(err.status || 500).json({ success: false, message: err.message });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => {
  const lanIp = getLocalNetworkIp();
  console.log(`
  ╔════════════════════════════════════════════════════╗
  ║       🎵  Beat Sync Ultimate Audio Engine          ║
  ║  Local Access:   http://localhost:${PORT}             ║
  ║  Mobile/LAN QR:  http://${lanIp}:${PORT}       ║
  ╚════════════════════════════════════════════════════╝
  `);
});

process.on('SIGTERM', () => {
  httpServer.close(() => process.exit(0));
});
