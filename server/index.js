require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const fs = require('fs');

const socketHandler = require('./socket/socketHandler');

// ─── Initialize Express ───────────────────────────────────────────────────────
const app = express();
const httpServer = http.createServer(app);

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
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  fileFilter: (req, file, cb) => {
    const allowed = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/aac', 'audio/x-m4a', 'audio/mp4'];
    if (allowed.includes(file.mimetype) || file.originalname.match(/\.(mp3|wav|ogg|flac|aac|m4a)$/i)) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files are allowed'));
    }
  },
});

// ─── Upload Route ─────────────────────────────────────────────────────────────
app.post('/api/upload', upload.single('audio'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No audio file provided' });
  }
  res.json({
    success: true,
    url: `/uploads/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size,
  });
});

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ success: true, status: 'Beat Sync server is running', timestamp: new Date().toISOString() });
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
    const audioFiles = files.filter(f => f.match(/\.(mp3|wav|ogg|flac|aac|m4a)$/i));
    const songs = audioFiles.map(file => {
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

// ─── SPA Fallback ─────────────────────────────────────────────────────────────
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '../client', 'index.html'));
});

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  res.status(err.status || 500).json({ success: false, message: err.message });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════╗
  ║       🎵  Beat Sync Server           ║
  ║  http://localhost:${PORT}               ║
  ╚══════════════════════════════════════╝
  `);
});

process.on('SIGTERM', () => {
  httpServer.close(() => process.exit(0));
});
