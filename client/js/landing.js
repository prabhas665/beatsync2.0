/**
 * ============================================================
 * landing.js — Landing Page Controller & Visual Dynamics
 * Beat Sync · Particle Swarm, Typewriter, Modals & Navigation
 * ============================================================
 */

(function (window, document) {
  'use strict';

  /* ------------------------------------------------------------
     1. HIGH-DENSITY PARTICLE CANVAS (with Cursor Gravitation)
     ------------------------------------------------------------ */

  const canvas = document.getElementById('particle-canvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let mouse = { x: null, y: null, radius: 140 };

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  window.addEventListener('mouseout', () => {
    mouse.x = null;
    mouse.y = null;
  });

  class Particle {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = Math.random() * canvas.width;
      this.y = Math.random() * canvas.height;
      this.vx = (Math.random() - 0.5) * 0.5;
      this.vy = (Math.random() - 0.5) * 0.5;
      this.radius = Math.random() * 1.8 + 0.6;
      this.alpha = Math.random() * 0.5 + 0.15;
      this.color = ['#6366f1', '#a855f7', '#ec4899', '#818cf8', '#38bdf8'][Math.floor(Math.random() * 5)];
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;

      // Mouse interactive repulsion/attraction
      if (mouse.x !== null && mouse.y !== null) {
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < mouse.radius) {
          const force = (mouse.radius - dist) / mouse.radius;
          const dirX = (dx / dist) * force * 1.5;
          const dirY = (dy / dist) * force * 1.5;
          this.x -= dirX;
          this.y -= dirY;
        }
      }

      // Screen boundaries
      if (this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height) {
        this.reset();
      }
    }

    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.globalAlpha = this.alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Generate 100 particles for rich cosmic ambiance
  for (let i = 0; i < 100; i++) {
    particles.push(new Particle());
  }

  function drawConnections() {
    const maxDist = 115;
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < maxDist) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = '#6366f1';
          ctx.globalAlpha = (1 - dist / maxDist) * 0.14;
          ctx.lineWidth = 0.6;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  function animateParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawConnections();
    particles.forEach((p) => {
      p.update();
      p.draw();
    });
    requestAnimationFrame(animateParticles);
  }
  animateParticles();

  /* ------------------------------------------------------------
     2. MOUSE GLOW AMBIANCE TRACKER
     ------------------------------------------------------------ */

  const glow = document.getElementById('mouse-glow');
  if (glow) {
    let currentX = window.innerWidth / 2;
    let currentY = window.innerHeight / 2;
    let targetX = currentX;
    let targetY = currentY;

    document.addEventListener('mousemove', (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
    });

    function updateGlowPosition() {
      currentX += (targetX - currentX) * 0.12;
      currentY += (targetY - currentY) * 0.12;
      glow.style.left = `${currentX}px`;
      glow.style.top = `${currentY}px`;
      requestAnimationFrame(updateGlowPosition);
    }
    updateGlowPosition();
  }

  /* ------------------------------------------------------------
     3. TYPEWRITER EFFECT FOR SUBTITLE
     ------------------------------------------------------------ */

  const subtitleEl = document.getElementById('typewriter-subtitle');
  if (subtitleEl && window.BeatAnimations && window.BeatAnimations.TypewriterEffect) {
    const phrases = [
      'Create a room, share the code, vibe together in real-time stereo sync.',
      'Everyone hears the exact same beat at the exact same moment.',
      'Zero accounts, zero friction — just pure synchronized music with friends.',
      'Upload any audio file or pick from built-in community tracks.',
    ];
    new window.BeatAnimations.TypewriterEffect(subtitleEl, phrases, {
      typeSpeed: 45,
      deleteSpeed: 25,
      pauseTime: 3200,
      loop: true,
    });
  }

  /* ------------------------------------------------------------
     4. NUMBER COUNTER ANIMATIONS ON STATS
     ------------------------------------------------------------ */

  const statsSection = document.querySelector('.hero-stats');
  if (statsSection && window.BeatAnimations && window.BeatAnimations.CounterAnimation) {
    let hasCounted = false;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !hasCounted) {
            hasCounted = true;
            document.querySelectorAll('[data-counter]').forEach((el) => {
              const counter = new window.BeatAnimations.CounterAnimation(el);
              counter.start();
            });
          }
        });
      },
      { threshold: 0.5 }
    );
    observer.observe(statsSection);
  }

  /* ------------------------------------------------------------
     5. ROOM CODE GENERATION & REFRESH ANIMATION
     ------------------------------------------------------------ */

  function generateCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  let currentCode = generateCode();
  const codeTextEl = document.getElementById('code-text');
  if (codeTextEl) codeTextEl.textContent = currentCode;

  const refreshBtn = document.getElementById('refresh-code');
  if (refreshBtn && codeTextEl) {
    refreshBtn.addEventListener('click', () => {
      currentCode = generateCode();
      codeTextEl.style.opacity = '0';
      codeTextEl.style.transform = 'scale(0.85)';
      refreshBtn.style.transform = 'rotate(180deg)';

      setTimeout(() => {
        codeTextEl.textContent = currentCode;
        codeTextEl.style.transition = 'all 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)';
        codeTextEl.style.opacity = '1';
        codeTextEl.style.transform = 'scale(1)';
        refreshBtn.style.transform = 'rotate(0deg)';
      }, 150);
    });
  }

  /* ------------------------------------------------------------
     6. MODAL INTERACTION LOGIC
     ------------------------------------------------------------ */

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');

    const firstInput = modal.querySelector('input');
    if (firstInput) {
      setTimeout(() => firstInput.focus(), 250);
    }
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  // Open triggers
  const createBtn = document.getElementById('create-room-btn');
  const joinBtn = document.getElementById('join-room-btn');
  if (createBtn) createBtn.addEventListener('click', () => openModal('create-modal'));
  if (joinBtn) joinBtn.addEventListener('click', () => openModal('join-modal'));

  // Close triggers
  const createClose = document.getElementById('create-modal-close');
  const joinClose = document.getElementById('join-modal-close');
  if (createClose) createClose.addEventListener('click', () => closeModal('create-modal'));
  if (joinClose) joinClose.addEventListener('click', () => closeModal('join-modal'));

  // Backdrop click dismiss
  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  // Escape key dismiss
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal('create-modal');
      closeModal('join-modal');
    }
  });

  /* ------------------------------------------------------------
     7. NAVIGATION TO ROOM WITH PAGE TRANSITION
     ------------------------------------------------------------ */

  function goToRoom(roomCode, username, isHost) {
    const params = new URLSearchParams({
      room: roomCode,
      user: username,
      host: isHost ? '1' : '0',
    });
    const url = `/room.html?${params.toString()}`;

    if (window.pageTransition) {
      window.pageTransition.navigateTo(url);
    } else {
      window.location.href = url;
    }
  }

  /* ------------------------------------------------------------
     8. CREATE ROOM FORM SUBMISSION
     ------------------------------------------------------------ */

  const createForm = document.getElementById('create-room-form');
  if (createForm) {
    createForm.addEventListener('submit', (e) => {
      e.preventDefault();

      const usernameInput = document.getElementById('create-username');
      const username = usernameInput.value.trim();

      if (!username) {
        usernameInput.classList.add('error');
        usernameInput.focus();
        if (window.notify) window.notify.warning('Please enter your display name');
        return;
      }

      usernameInput.classList.remove('error');

      const submitBtn = document.getElementById('create-submit');
      submitBtn.disabled = true;
      submitBtn.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:8px">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation:rotate-slow 0.8s linear infinite">
            <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"/>
          </svg>
          Initializing Room Deck...
        </span>
      `;

      // Trigger Confetti Celebration on room creation
      if (window.BeatAnimations && window.BeatAnimations.ConfettiEffect) {
        const rect = submitBtn.getBoundingClientRect();
        window.BeatAnimations.ConfettiEffect.fire(rect.left + rect.width / 2, rect.top, 40);
      }

      setTimeout(() => {
        goToRoom(currentCode, username, true);
      }, 450);
    });
  }

  /* ------------------------------------------------------------
     9. JOIN ROOM FORM SUBMISSION
     ------------------------------------------------------------ */

  const joinForm = document.getElementById('join-room-form');
  if (joinForm) {
    joinForm.addEventListener('submit', (e) => {
      e.preventDefault();

      const usernameInput = document.getElementById('join-username');
      const codeInput = document.getElementById('join-code');

      const username = usernameInput.value.trim();
      const code = codeInput.value.trim().toUpperCase();

      let valid = true;

      if (!username) {
        usernameInput.classList.add('error');
        usernameInput.focus();
        valid = false;
      } else {
        usernameInput.classList.remove('error');
      }

      if (!code || code.length < 4) {
        codeInput.classList.add('error');
        if (valid) codeInput.focus();
        valid = false;
      } else {
        codeInput.classList.remove('error');
      }

      if (!valid) {
        if (window.notify) window.notify.warning('Please fill in both name and room code');
        return;
      }

      const submitBtn = document.getElementById('join-submit');
      submitBtn.disabled = true;
      submitBtn.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:8px">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation:rotate-slow 0.8s linear infinite">
            <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"/>
          </svg>
          Syncing to Session...
        </span>
      `;

      setTimeout(() => {
        goToRoom(code, username, false);
      }, 400);
    });
  }

  // Join Code auto-format
  const joinCodeInput = document.getElementById('join-code');
  if (joinCodeInput) {
    joinCodeInput.addEventListener('input', (e) => {
      e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    });
  }

  // Clear errors on input
  document.querySelectorAll('.form-input').forEach((input) => {
    input.addEventListener('input', () => input.classList.remove('error'));
  });

  // URL Auto-fill parameter (?room=CODE) & LAN Discovery
  window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomParam = urlParams.get('room');
    if (roomParam) {
      if (joinCodeInput) {
        joinCodeInput.value = roomParam.toUpperCase().replace(/[^A-Z0-9]/g, '');
        openModal('join-modal');
      }
    }

    // Discover LAN IP for instant Mobile Wi-Fi pairing
    fetch('/api/network-info')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.localIps && data.localIps.length > 0) {
          const netBadge = document.getElementById('landing-network-badge');
          const netText = document.getElementById('landing-network-text');
          if (netText) {
            netText.textContent = `LAN: ${data.localIps[0]}:${data.port}`;
          }
          if (netBadge) {
            netBadge.title = `Host LAN URL: ${data.lanUrl} (Connect any device on this Wi-Fi)`;
          }
        }
      })
      .catch(() => {});
  });
})(window, document);
