# 🎵 Beat Sync

A real-time synchronized music listening platform where users create or join rooms and listen to the same music together. One user acts as the **Host** and controls audio playback (play, pause, seek, and track change) for everyone else in the room.

> **Note:** This is the current implementation. Rooms, users, chat, and playback state are held **in memory** on the server (no database). Everything resets when the server restarts. Authentication is **not** implemented — anyone can join a room with any display name.

---

## ⚡ Key Features

- **Room Management**: Hosts create sessions with a custom 6-character room code; guests join via code or shareable link/QR.
- **Real-time Synchronized Playback**: Low-latency sync using Socket.IO. The host's play/pause/seek/track-change actions are broadcast to all participants, with network-latency compensation so guests stay in time.
- **Host Controls Playback**: Only the host can play, pause, seek, restart, or skip forward; guests follow automatically.
- **Track Sources**:
  - **Host uploads** — drag & drop or pick an audio file (MP3/WAV/OGG/FLAC/AAC/M4A, up to 100 MB) served from the server.
  - **Default songs** — any `.mp3`/`.wav`/`.ogg`/`.flac`/`.aac`/`.m4a` files placed in the `songs/` folder are listed automatically (see note below).
- **Dynamic Presence**: Connected participants appear instantly in the sidebar with live join/leave updates.
- **Automatic Host Promotion**: If the host leaves, host privileges (the 👑 crown) transfer to the next participant.
- **Live Room Chat**: In-room chat with system activity logs (joins, leaves, song changes, host transfers).
- **QR Code Joining**: The room page shows an auto-generated QR code for quick mobile joining.
- **Audio Visualizer**: Canvas/Web Audio API waveform that reacts to playback.
- **State Inspector**: A debug panel that prints the server's in-memory room state (handy for demos/evaluation).

---

## 🛠 Tech Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES modules), responsive Spotify-inspired glassmorphic UI.
- **Backend**: Node.js, Express.js, Socket.IO.
- **State**: In-memory JavaScript `Map` (no external database).
- **Uploads**: Multer (disk storage under `server/uploads/`).

---

## 📁 Project Structure

```
beat-sync/
├── server/
│   ├── socket/
│   │   └── socketHandler.js      # In-memory room state + real-time sync orchestrator
│   ├── uploads/                  # Runtime host-uploaded audio (gitignored)
│   ├── logs/
│   │   └── room_activity.log     # Runtime activity log (gitignored)
│   ├── index.js                  # Express app: static files, upload route, health check
│   ├── package.json
│   └── .env.example
│
├── client/
│   ├── index.html                # Landing / join-create portal
│   ├── room.html                 # Playback & sync view
│   ├── css/
│   │   ├── base.css              # Design tokens & color system
│   │   ├── landing.css           # Landing page styles
│   │   └── room.css              # Room page styles
│   └── js/
│       ├── landing.js            # Landing page logic
│       ├── room.js               # Primary room manager (socket, player, chat, visualizer)
│       └── qrcode.min.js         # QR code library
│
├── songs/                        # Optional default tracks (gitignored — add your own)
├── .env.example
├── .gitignore
└── README.md
```

---

## 🚀 Setup & Installation

### Prerequisites
- **Node.js** (v18 or higher recommended).

> No database or external service is required — just Node.js.

### Steps

1. **Install Dependencies**
   ```bash
   cd server
   npm install
   ```

2. **Configure Environment (optional)**
   A `.env` file is optional. Copy the example to customize the port or client URL:
   ```bash
   cp .env.example .env
   ```
   Available variables:
   ```
   PORT=5000
   CLIENT_URL=http://localhost:5000
   NODE_ENV=development
   ```

3. **(Optional) Add Default Songs**
   Drop audio files into the `songs/` folder. They will appear in the room's default playlist automatically.
   > The `songs/` folder is gitignored so sample files are not committed. Add your own locally.

4. **Start the Application**
   ```bash
   # Development (auto-restart with nodemon)
   npm run dev

   # Production
   npm start
   ```

5. **Access the App**
   Open your browser and navigate to:
   ```
   http://localhost:5000
   ```

---

## 🎮 How to Use

1. On the landing page, enter a **username** and either:
   - create a room (you become the **host** with a 6-character code), or
   - join an existing room by entering its code.
2. **Host**: upload a track or pick a default song, then use play/pause/seek — everyone syncs to you.
3. **Guests**: just listen; controls are host-only. Share the QR code or room link to invite others.

---

## 🔌 API Reference

| Method | Endpoint            | Description                                         |
|--------|---------------------|-----------------------------------------------------|
| GET    | `/api/health`       | Health check — returns server status.               |
| POST   | `/api/upload`       | Host audio upload (multipart `audio` field, ≤100MB).|
| GET    | `/api/default-songs`| Lists audio files available in the `songs/` folder. |

Static assets and the SPA are served from the root; uploaded files from `/uploads` and default songs from `/songs-static`.

---

## ⚡ Synchronized Playback (Latency Compensation)

To keep guests in time with the host:

1. When the host plays/pauses/seeks, the server broadcasts the action with a `serverTimestamp`.
2. Each guest computes the one-way network delay as:
   $$\text{Delay} = \frac{\text{Current Browser Time} - \text{Server Send Timestamp}}{1000}$$
3. On play, the guest seeks to:
   $$\text{Target Position} = \text{Host Position} + \text{Delay}$$
   and starts playback at that adjusted point.
4. Late joiners request a `sync-response` that accounts for elapsed playing time since the last update.

---

## ⚠️ Known Limitations / Roadmap

- **No persistence** — all rooms, users, chat, and playback state live in RAM and are lost on server restart.
- **No authentication** — display names are not verified; anyone can join any room with any name.
- **Uploaded files are not auto-deleted** when a room ends (manually clear `server/uploads/` if needed).
- **Not designed for production scale** — single Node process, in-memory state, `CORS` open to all origins.

Potential future work: MongoDB persistence, JWT auth, upload cleanup on room termination, room TTL/expiry, and rate limiting.
