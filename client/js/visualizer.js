/**
 * ============================================================
 * visualizer.js — Advanced Multi-Mode Audio Visualizer Engine
 * Beat Sync · Real-Time Web Audio API & Canvas Visuals
 * ============================================================
 */

(function (window, document) {
  'use strict';

  class AudioVisualizer {
    constructor(canvas, audioElement, options = {}) {
      this.canvas = typeof canvas === 'string' ? document.querySelector(canvas) : canvas;
      if (!this.canvas) throw new Error('Visualizer canvas not found');

      this.ctx = this.canvas.getContext('2d');
      this.audio = audioElement;

      // Web Audio API State
      this.audioCtx = null;
      this.analyser = null;
      this.gainNode = null;
      this.sourceNode = null;
      this.hasConnectedSource = false;

      // Display State
      this.mode = options.mode || 'waveform'; // 'waveform' | 'bars' | 'circular' | 'particles' | 'spectrum'
      this.theme = options.theme || 'purple';
      this.isActive = false;
      this.animFrameId = null;

      // Smoothed Energy & Analysis Data
      this.numPoints = 36;
      this.smoothedWave = new Array(this.numPoints).fill(0);
      this.smoothedBars = new Array(48).fill(0);
      this.bassLevel = 0;
      this.midLevel = 0;
      this.trebleLevel = 0;
      this.beatDetected = false;
      this.lastBeatTime = 0;
      this.bassHistory = [];

      // Particle System (for particle mode)
      this.particles = [];
      this.maxParticles = 90;

      // Theme Palettes
      this.themes = {
        purple: {
          primary: '#a855f7',
          secondary: '#6366f1',
          tertiary: '#ec4899',
          glow: 'rgba(168, 85, 247, 0.4)',
          fill: 'rgba(168, 85, 247, 0.05)',
        },
        ocean: {
          primary: '#06b6d4',
          secondary: '#3b82f6',
          tertiary: '#8b5cf6',
          glow: 'rgba(6, 182, 212, 0.45)',
          fill: 'rgba(6, 182, 212, 0.05)',
        },
        fire: {
          primary: '#f97316',
          secondary: '#ef4444',
          tertiary: '#eab308',
          glow: 'rgba(249, 115, 22, 0.45)',
          fill: 'rgba(249, 115, 22, 0.05)',
        },
        neon: {
          primary: '#22c55e',
          secondary: '#ec4899',
          tertiary: '#6366f1',
          glow: 'rgba(34, 197, 94, 0.45)',
          fill: 'rgba(34, 197, 94, 0.05)',
        },
        monochrome: {
          primary: '#f8fafc',
          secondary: '#94a3b8',
          tertiary: '#475569',
          glow: 'rgba(248, 250, 252, 0.3)',
          fill: 'rgba(248, 250, 252, 0.04)',
        },
      };

      this.resize();
      this.setupResizeObserver();
      this.draw = this.draw.bind(this);
    }

    /* ----------------------------------------------------------
       1. INITIALIZATION & AUDIO CONTEXT
       ---------------------------------------------------------- */

    initAudioContext() {
      if (this.audioCtx) {
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume();
        }
        return;
      }

      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AudioContext();

        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.8;

        // Master GainNode for volume attenuation & pre-amp boost (up to 120%)
        this.gainNode = this.audioCtx.createGain();
        this.gainNode.gain.setValueAtTime(1.0, this.audioCtx.currentTime);

        if (this.audio && !this.hasConnectedSource) {
          this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);
          this.sourceNode.connect(this.analyser);
          this.analyser.connect(this.gainNode);
          this.gainNode.connect(this.audioCtx.destination);
          this.hasConnectedSource = true;
        }

        console.log('✅ Web AudioContext initialized for Beat Sync');
      } catch (err) {
        console.warn('AudioContext initialization warning:', err);
      }
    }

    setupResizeObserver() {
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => this.resize());
        ro.observe(this.canvas.parentElement || this.canvas);
      } else {
        window.addEventListener('resize', () => this.resize());
      }
    }

    resize() {
      const parent = this.canvas.parentElement;
      const w = parent ? parent.clientWidth : this.canvas.clientWidth || 300;
      const h = parent ? parent.clientHeight : this.canvas.clientHeight || 120;

      const dpr = window.devicePixelRatio || 1;
      if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
        this.ctx.scale(dpr, dpr);
      }

      this.width = w;
      this.height = h;
    }

    start() {
      if (!this.isActive) {
        this.isActive = true;
        this.draw();
      }
    }

    stop() {
      this.isActive = false;
      if (this.animFrameId) {
        cancelAnimationFrame(this.animFrameId);
        this.animFrameId = null;
      }
    }

    /* ----------------------------------------------------------
       2. FREQUENCY DATA & AUDIO ANALYSIS
       ---------------------------------------------------------- */

    analyzeAudio() {
      const isPlaying = this.analyser && this.audio && !this.audio.paused;
      const bufferLength = this.analyser ? this.analyser.frequencyBinCount : 128;
      const dataArray = new Uint8Array(bufferLength);

      if (isPlaying) {
        this.analyser.getByteFrequencyData(dataArray);
      }

      // 1. Calculate Frequency Bands
      let bassSum = 0, midSum = 0, trebleSum = 0;
      const bassCutoff = Math.floor(bufferLength * 0.15) || 1;
      const midCutoff = Math.floor(bufferLength * 0.55);

      for (let i = 0; i < bufferLength; i++) {
        const val = dataArray[i];
        if (i < bassCutoff) {
          bassSum += val;
        } else if (i < midCutoff) {
          midSum += val;
        } else {
          trebleSum += val;
        }
      }

      const rawBass = (bassSum / bassCutoff) / 255;
      const rawMid = (midSum / (midCutoff - bassCutoff)) / 255;
      const rawTreble = (trebleSum / (bufferLength - midCutoff)) / 255;

      // Smooth levels
      this.bassLevel = this.bassLevel * 0.7 + rawBass * 0.3;
      this.midLevel = this.midLevel * 0.7 + rawMid * 0.3;
      this.trebleLevel = this.trebleLevel * 0.7 + rawTreble * 0.3;

      // 2. Beat Detection (Bass Energy Spike)
      const now = performance.now();
      this.bassHistory.push(rawBass);
      if (this.bassHistory.length > 25) this.bassHistory.shift();

      const avgBass = this.bassHistory.reduce((a, b) => a + b, 0) / this.bassHistory.length;
      if (rawBass > avgBass * 1.45 && rawBass > 0.25 && now - this.lastBeatTime > 260) {
        this.beatDetected = true;
        this.lastBeatTime = now;
      } else {
        this.beatDetected = false;
      }

      return { dataArray, bufferLength, isPlaying };
    }

    /* ----------------------------------------------------------
       3. MAIN RENDER LOOP
       ---------------------------------------------------------- */

    draw() {
      if (!this.isActive) return;
      this.animFrameId = requestAnimationFrame(this.draw);

      const W = this.width;
      const H = this.height;
      if (!W || !H) return;

      this.ctx.clearRect(0, 0, W, H);

      const { dataArray, bufferLength, isPlaying } = this.analyzeAudio();
      const themeColors = this.themes[this.theme] || this.themes.purple;

      switch (this.mode) {
        case 'bars':
          this.renderBars(dataArray, bufferLength, isPlaying, themeColors, W, H);
          break;
        case 'circular':
          this.renderCircular(dataArray, bufferLength, isPlaying, themeColors, W, H);
          break;
        case 'particles':
          this.renderParticles(dataArray, bufferLength, isPlaying, themeColors, W, H);
          break;
        case 'spectrum':
          this.renderSpectrum(dataArray, bufferLength, isPlaying, themeColors, W, H);
          break;
        case 'waveform':
        default:
          this.renderWaveform(dataArray, bufferLength, isPlaying, themeColors, W, H);
          break;
      }
    }

    /* ----------------------------------------------------------
       4. MODE 1: MULTI-LAYER WAVEFORM
       ---------------------------------------------------------- */

    renderWaveform(data, bufLen, isPlaying, theme, W, H) {
      const step = Math.max(1, Math.floor(bufLen / this.numPoints));

      // Calculate smoothed target amplitudes
      for (let i = 0; i < this.numPoints; i++) {
        let binVal = 0;
        if (isPlaying) {
          const from = i * step;
          const to = Math.min(from + step, bufLen);
          for (let b = from; b < to; b++) binVal += data[b];
          binVal /= Math.max(1, to - from);
        }

        const target = (binVal / 255) * H * 0.72;
        if (target > this.smoothedWave[i]) {
          this.smoothedWave[i] = this.smoothedWave[i] * 0.35 + target * 0.65;
        } else {
          this.smoothedWave[i] = this.smoothedWave[i] * 0.88 + target * 0.12;
        }
      }

      const waveLayers = [
        { stroke: theme.primary, fill: theme.fill, phase: 0.0, speed: 0.003, ampMult: 1.0, width: 3.0, glow: 16 },
        { stroke: theme.secondary, fill: 'transparent', phase: 2.2, speed: -0.002, ampMult: 0.75, width: 1.8, glow: 0 },
        { stroke: theme.tertiary, fill: 'transparent', phase: 4.4, speed: 0.004, ampMult: 0.5, width: 1.2, glow: 0 },
      ];

      const sliceW = W / (this.numPoints - 1);
      const now = performance.now();

      waveLayers.forEach((layer) => {
        this.ctx.beginPath();
        const points = [];

        for (let i = 0; i < this.numPoints; i++) {
          const x = i * sliceW;
          const phase = now * layer.speed + layer.phase + i * 0.26;
          const amp = this.smoothedWave[i] * layer.ampMult;
          const edgeFade = Math.sin((i / (this.numPoints - 1)) * Math.PI);
          const y = H / 2 + Math.sin(phase) * amp * edgeFade;
          points.push({ x, y });
        }

        this.ctx.moveTo(points[0].x, points[0].y);
        for (let i = 0; i < this.numPoints - 1; i++) {
          const cpX = (points[i].x + points[i + 1].x) / 2;
          const cpY = (points[i].y + points[i + 1].y) / 2;
          this.ctx.quadraticCurveTo(points[i].x, points[i].y, cpX, cpY);
        }
        this.ctx.lineTo(W, H / 2);

        this.ctx.save();
        this.ctx.strokeStyle = layer.stroke;
        this.ctx.lineWidth = layer.width;
        if (layer.glow > 0 && isPlaying) {
          this.ctx.shadowBlur = layer.glow;
          this.ctx.shadowColor = layer.stroke;
        }
        this.ctx.stroke();
        this.ctx.restore();

        if (layer.fill !== 'transparent') {
          this.ctx.lineTo(W, H);
          this.ctx.lineTo(0, H);
          this.ctx.closePath();
          this.ctx.fillStyle = layer.fill;
          this.ctx.fill();
        }
      });

      // Subtle center baseline
      this.ctx.beginPath();
      this.ctx.moveTo(0, H / 2);
      this.ctx.lineTo(W, H / 2);
      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      this.ctx.lineWidth = 1;
      this.ctx.stroke();
    }

    /* ----------------------------------------------------------
       5. MODE 2: FREQUENCY BARS (With Mirror Reflection)
       ---------------------------------------------------------- */

    renderBars(data, bufLen, isPlaying, theme, W, H) {
      const numBars = 36;
      const barWidth = Math.max(3, (W / numBars) * 0.65);
      const gap = (W - numBars * barWidth) / (numBars + 1);
      const step = Math.max(1, Math.floor(bufLen / numBars));

      const grad = this.ctx.createLinearGradient(0, H * 0.2, 0, H * 0.8);
      grad.addColorStop(0, theme.tertiary);
      grad.addColorStop(0.5, theme.primary);
      grad.addColorStop(1, theme.secondary);

      for (let i = 0; i < numBars; i++) {
        let val = 0;
        if (isPlaying) {
          const idx = Math.min(i * step, bufLen - 1);
          val = data[idx];
        }

        const targetHeight = (val / 255) * (H * 0.7);
        if (targetHeight > (this.smoothedBars[i] || 0)) {
          this.smoothedBars[i] = (this.smoothedBars[i] || 0) * 0.4 + targetHeight * 0.6;
        } else {
          this.smoothedBars[i] = (this.smoothedBars[i] || 0) * 0.85 + targetHeight * 0.15;
        }

        const barH = Math.max(3, this.smoothedBars[i]);
        const x = gap + i * (barWidth + gap);
        const y = H / 2 - barH / 2;

        // Main bar
        this.ctx.save();
        this.ctx.fillStyle = grad;
        if (isPlaying && barH > H * 0.3) {
          this.ctx.shadowBlur = 10;
          this.ctx.shadowColor = theme.primary;
        }
        this.ctx.beginPath();
        this.ctx.roundRect(x, y, barWidth, barH, 2);
        this.ctx.fill();
        this.ctx.restore();

        // Subtle top cap
        this.ctx.fillStyle = '#ffffff';
        this.ctx.globalAlpha = 0.7;
        this.ctx.fillRect(x, y - 2, barWidth, 2);
        this.ctx.globalAlpha = 1;
      }
    }

    /* ----------------------------------------------------------
       6. MODE 3: CIRCULAR FREQUENCY RADIAL
       ---------------------------------------------------------- */

    renderCircular(data, bufLen, isPlaying, theme, W, H) {
      const centerX = W / 2;
      const centerY = H / 2;
      const baseRadius = Math.min(W, H) * 0.24;
      const numRays = 42;
      const step = Math.max(1, Math.floor(bufLen / numRays));

      // Central pulsing disc
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(centerX, centerY, baseRadius * (1 + this.bassLevel * 0.25), 0, Math.PI * 2);
      this.ctx.fillStyle = theme.fill;
      this.ctx.strokeStyle = theme.primary;
      this.ctx.lineWidth = 2;
      if (isPlaying) {
        this.ctx.shadowBlur = 18;
        this.ctx.shadowColor = theme.primary;
      }
      this.ctx.fill();
      this.ctx.stroke();
      this.ctx.restore();

      // Outer radial bars
      for (let i = 0; i < numRays; i++) {
        let val = isPlaying ? data[Math.min(i * step, bufLen - 1)] : 0;
        const length = (val / 255) * (Math.min(W, H) * 0.32);
        const angle = (i / numRays) * Math.PI * 2 - Math.PI / 2;

        const x1 = centerX + Math.cos(angle) * (baseRadius + 4);
        const y1 = centerY + Math.sin(angle) * (baseRadius + 4);
        const x2 = centerX + Math.cos(angle) * (baseRadius + 4 + length);
        const y2 = centerY + Math.sin(angle) * (baseRadius + 4 + length);

        this.ctx.beginPath();
        this.ctx.moveTo(x1, y1);
        this.ctx.lineTo(x2, y2);
        this.ctx.strokeStyle = i % 2 === 0 ? theme.primary : theme.secondary;
        this.ctx.lineWidth = 3;
        this.ctx.lineCap = 'round';
        this.ctx.stroke();
      }
    }

    /* ----------------------------------------------------------
       7. MODE 4: AUDIO-REACTIVE PARTICLES
       ---------------------------------------------------------- */

    renderParticles(data, bufLen, isPlaying, theme, W, H) {
      const centerX = W / 2;
      const centerY = H / 2;

      // Spawn new particles when playing
      if (isPlaying && this.particles.length < this.maxParticles) {
        const spawnCount = this.beatDetected ? 6 : 2;
        for (let s = 0; s < spawnCount; s++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = Math.random() * 3 + 1 + this.bassLevel * 5;
          this.particles.push({
            x: centerX,
            y: centerY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: Math.random() * 3 + 1.5 + this.bassLevel * 3,
            color: [theme.primary, theme.secondary, theme.tertiary][Math.floor(Math.random() * 3)],
            life: 1.0,
            decay: Math.random() * 0.02 + 0.015,
          });
        }
      }

      // Update & render particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;

        if (p.life <= 0 || p.x < 0 || p.x > W || p.y < 0 || p.y > H) {
          this.particles.splice(i, 1);
          continue;
        }

        this.ctx.save();
        this.ctx.globalAlpha = p.life;
        this.ctx.fillStyle = p.color;
        this.ctx.beginPath();
        this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.restore();
      }

      // Center ring
      this.ctx.beginPath();
      this.ctx.arc(centerX, centerY, 16 + this.bassLevel * 14, 0, Math.PI * 2);
      this.ctx.strokeStyle = theme.primary;
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
    }

    /* ----------------------------------------------------------
       8. MODE 5: GRADIENT SPECTRUM DOME
       ---------------------------------------------------------- */

    renderSpectrum(data, bufLen, isPlaying, theme, W, H) {
      const numPoints = 48;
      const step = Math.max(1, Math.floor(bufLen / numPoints));
      const sliceW = W / (numPoints - 1);

      this.ctx.beginPath();
      this.ctx.moveTo(0, H);

      for (let i = 0; i < numPoints; i++) {
        let val = isPlaying ? data[Math.min(i * step, bufLen - 1)] : 0;
        const target = (val / 255) * (H * 0.85);

        if (!this.smoothedBars[i]) this.smoothedBars[i] = 0;
        this.smoothedBars[i] = this.smoothedBars[i] * 0.8 + target * 0.2;

        const x = i * sliceW;
        const y = H - this.smoothedBars[i];

        if (i === 0) {
          this.ctx.lineTo(x, y);
        } else {
          this.ctx.lineTo(x, y);
        }
      }

      this.ctx.lineTo(W, H);
      this.ctx.closePath();

      const grad = this.ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, theme.secondary);
      grad.addColorStop(0.5, theme.primary);
      grad.addColorStop(1, theme.tertiary);

      this.ctx.fillStyle = grad;
      this.ctx.globalAlpha = 0.8;
      this.ctx.fill();
      this.ctx.globalAlpha = 1;

      this.ctx.strokeStyle = '#ffffff';
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
    }

    /* ----------------------------------------------------------
       9. PUBLIC CONTROLS
       ---------------------------------------------------------- */

    setMode(mode) {
      const allowed = ['waveform', 'bars', 'circular', 'particles', 'spectrum'];
      if (allowed.includes(mode)) {
        this.mode = mode;
        this.particles = [];
      }
    }

    setTheme(themeName) {
      if (this.themes[themeName]) {
        this.theme = themeName;
      }
    }

    getBassLevel() {
      return this.bassLevel;
    }

    getMidLevel() {
      return this.midLevel;
    }

    isBeat() {
      return this.beatDetected;
    }

    setGain(multiplier) {
      if (!this.gainNode || !this.audioCtx) return;
      const clamped = Math.max(0, Math.min(2.0, multiplier));
      const now = this.audioCtx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.linearRampToValueAtTime(clamped, now + 0.05);
    }

    smoothFade(targetVal, durationMs = 80) {
      if (!this.gainNode || !this.audioCtx) return;
      const now = this.audioCtx.currentTime;
      const target = Math.max(0, Math.min(2.0, targetVal));
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.linearRampToValueAtTime(target, now + (durationMs / 1000));
    }

    getGain() {
      return this.gainNode ? this.gainNode.gain.value : 1.0;
    }

    destroy() {
      this.stop();
      if (this.audioCtx && this.audioCtx.state !== 'closed') {
        this.audioCtx.close();
      }
    }
  }

  window.AudioVisualizer = AudioVisualizer;
})(window, document);
