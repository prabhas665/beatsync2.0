# 🎵 Beat Sync

A real-time synchronized music listening platform where users can create or join rooms and listen to the same music together. One user acts as the Host and controls audio playback (play, pause, seek, and track change) for all other participants in the room.

---

## ⚡ Key Features

- **User Authentication**: Secure signup and login using JWT and bcrypt.
- **Room Management**: Hosts can create custom sessions with unique 6-character room codes and joinable links.
- **Real-time Synchronized Playback**: Sub-200ms latency synchronization using Socket.IO and server timestamp offset compensation.
- **Host Controls Playback**: Play, pause, seek, and track changes are automatically broadcast and enforced.
- **Playlist Uploads**: Host-only track additions (supporting MP3, WAV, OGG up to 50MB) with auto-cleanup of files on room termination.
- **Dynamic Presence System**: Connected participants display instantly in the sidebar with live updates.
- **Automatic Host Promotion**: If the current host leaves, the system automatically transfers host privileges (crown) to the next oldest participant.
- **Live Room Chat**: Integrated chat with both system logs and user-to-user messaging.
- **QR Code Joining**: Room pages feature an auto-generated QR code for mobile scanner discovery.
- **Auto Room Cleanup**: Inactive rooms are cleaned up after 24 hours of inactivity via MongoDB TTL indexes.

---

## 🛠 Tech Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6 Modules), responsive Spotify-inspired glassmorphic UI.
- **Backend**: Node.js, Express.js, Socket.IO.
- **Database**: MongoDB Atlas, Mongoose schemas.
- **Authentication**: JSON Web Tokens (JWT), bcryptjs.

---

## 📁 Project Structure

```
beat-sync/
├── server/
│   ├── config/
│   │   └── db.js                  # Database connection configuration
│   ├── middleware/
│   │   ├── auth.js                # JWT validation & user attachment
│   │   └── upload.js              # Multer file storage & type filtering
│   ├── models/
│   │   ├── User.js                # Users schema with helper methods
│   │   ├── Room.js                # Active rooms with TTL indexes
│   │   ├── Track.js               # Tracks schema with file attachments
│   │   ├── Playlist.js            # Room lists container schema
│   │   └── Message.js             # Chat logs schema
│   ├── routes/
│   │   ├── auth.js                # POST /register, POST /login, GET /me
│   │   ├── rooms.js               # CRUD rooms endpoints
│   │   ├── tracks.js              # Music file upload & removal routes
│   │   └── messages.js            # Message history retriever
│   ├── socket/
│   │   └── socketHandler.js       # Real-time state updates & sync orchestrator
│   ├── uploads/                   # Audio asset target folder
│   ├── .env.example
│   ├── package.json
│   └── index.js                   # Node application entryway
│
├── client/
│   ├── index.html                 # Login & Registration portal
│   ├── dashboard.html             # Main lobby dashboard
│   ├── room.html                  # Playback & synchronizer view
│   ├── css/
│   │   ├── base.css               # Design tokens & color system
│   │   ├── components.css         # Typography, input fields, cards
│   │   ├── layout.css             # Grid grids and panel layouts
│   │   ├── player.css             # Custom progress range & vinyl animations
│   │   └── animations.css         # Timing delays & entry keyframes
│   ├── js/
│   │   ├── api.js                 # API handler with auth interceptor
│   │   ├── auth.js                # Signup/login submit managers
│   │   ├── dashboard.js           # Lobby room queries & validation
│   │   ├── socket.js              # Socket connections & reconnections
│   │   ├── player.js              # Native audio player controls
│   │   ├── chat.js                # Message stream displays
│   │   ├── playlist.js            # Playlist view & host upload bindings
│   │   ├── qrcode.js              # QR canvas utility
│   │   └── room.js                # Primary room manager
│   └── assets/
│
├── .env.example
└── README.md
```

---

## 🚀 Setup & Installation

### Prerequisites
- **Node.js** (v18 or higher recommended)
- **MongoDB Atlas** database URI connection string

### Steps

1. **Install Dependencies**
   Navigate to the `server` directory and install required npm packages:
   ```bash
   cd server
   npm install
   ```

2. **Configure Environment Variables**
   Copy the example environment template and supply your credentials:
   ```bash
   cp .env.example .env
   ```
   Open the `.env` file and input your MongoDB Atlas connection string (`MONGO_URI`) and a secure `JWT_SECRET`.

3. **Start the Application**
   For local development with automatic file watching:
   ```bash
   npm run dev
   ```
   For production environments:
   ```bash
   npm start
   ```

4. **Access the App**
   Open your browser and navigate to:
   ```
   http://localhost:5000
   ```

---

## ⚡ Synchronized Clock-Drift Compensation

To ensure that participants remain perfectly in sync with the host's audio, Beat Sync utilizes network drift calculation:
1. When the host hits play, a message is sent to the server containing `position` and the host's play timestamp.
2. The server broadcasts this to all participants, attaching a new `timestamp` corresponding to server-time.
3. When a participant's browser receives the play instruction, it calculates network delay:
   $$\text{Delay} = \frac{\text{Current Browser Time} - \text{Server Send Timestamp}}{1000}$$
4. The participant seeks to:
   $$\text{Target Position} = \text{Host Position} + \text{Delay}$$
5. The player initiates playback instantly at the adjusted point.
