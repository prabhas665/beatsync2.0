/**
 * Beat Sync — Landing Page JS
 * Handles: particle canvas, mouse glow, modal open/close,
 *          room code generation, form submission → redirect to room page
 */

/* ─── Particle System ─────────────────────────────────────────────────────── */
const canvas = document.getElementById('particle-canvas');
const ctx = canvas.getContext('2d');
let particles = [];

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

class Particle {
  constructor() { this.reset(); }
  reset() {
    this.x = Math.random() * canvas.width;
    this.y = Math.random() * canvas.height;
    this.vx = (Math.random() - 0.5) * 0.4;
    this.vy = (Math.random() - 0.5) * 0.4;
    this.radius = Math.random() * 1.5 + 0.5;
    this.alpha = Math.random() * 0.5 + 0.1;
    this.color = ['#6366f1','#a855f7','#ec4899','#818cf8'][Math.floor(Math.random()*4)];
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    if (this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height) this.reset();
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

// Create particles
for (let i = 0; i < 80; i++) particles.push(new Particle());

// Draw connections
function drawConnections() {
  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const dx = particles[i].x - particles[j].x;
      const dy = particles[i].y - particles[j].y;
      const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist < 120) {
        ctx.beginPath();
        ctx.moveTo(particles[i].x, particles[i].y);
        ctx.lineTo(particles[j].x, particles[j].y);
        ctx.strokeStyle = '#6366f1';
        ctx.globalAlpha = (1 - dist/120) * 0.12;
        ctx.lineWidth = 0.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
}

function animateParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawConnections();
  particles.forEach(p => { p.update(); p.draw(); });
  requestAnimationFrame(animateParticles);
}
animateParticles();

/* ─── Mouse Glow ─────────────────────────────────────────────────────────── */
const glow = document.getElementById('mouse-glow');
document.addEventListener('mousemove', (e) => {
  glow.style.left = e.clientX + 'px';
  glow.style.top  = e.clientY + 'px';
});

/* ─── Scroll-triggered animations ────────────────────────────────────────── */
function animateOnScroll() {
  document.querySelectorAll('[data-animate]').forEach(el => {
    const delay = parseInt(el.dataset.delay || 0);
    setTimeout(() => {
      el.classList.add('animate-in');
      el.style.animationDelay = `${delay}ms`;
    }, delay);
  });
}
// Trigger immediately on load (all elements visible on landing)
window.addEventListener('load', () => setTimeout(animateOnScroll, 100));

/* ─── Room Code Generator ─────────────────────────────────────────────────── */
function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No ambiguous chars
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

let currentCode = generateCode();
document.getElementById('code-text').textContent = currentCode;

document.getElementById('refresh-code').addEventListener('click', () => {
  currentCode = generateCode();
  const codeEl = document.getElementById('code-text');
  codeEl.style.opacity = '0';
  codeEl.style.transform = 'scale(0.8)';
  setTimeout(() => {
    codeEl.textContent = currentCode;
    codeEl.style.transition = 'all 0.3s cubic-bezier(0.34,1.56,0.64,1)';
    codeEl.style.opacity = '1';
    codeEl.style.transform = 'scale(1)';
  }, 150);
});

/* ─── Toast Notifications ─────────────────────────────────────────────────── */
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const icons = {
    success: '✓',
    error:   '✕',
    info:    'ℹ',
    warning: '⚠',
  };

  toast.innerHTML = `<span style="font-size:1rem">${icons[type] || icons.info}</span> ${message}`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3600);
}

/* ─── Modal Logic ─────────────────────────────────────────────────────────── */
function openModal(id) {
  const modal = document.getElementById(id);
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  // Focus first input
  const firstInput = modal.querySelector('input');
  if (firstInput) setTimeout(() => firstInput.focus(), 300);
}

function closeModal(id) {
  const modal = document.getElementById(id);
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

// Open buttons
document.getElementById('create-room-btn').addEventListener('click', () => openModal('create-modal'));
document.getElementById('join-room-btn').addEventListener('click', ()   => openModal('join-modal'));

// Close buttons
document.getElementById('create-modal-close').addEventListener('click', () => closeModal('create-modal'));
document.getElementById('join-modal-close').addEventListener('click',   () => closeModal('join-modal'));

// Close on backdrop click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal(overlay.id);
  });
});

// Close on Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal('create-modal');
    closeModal('join-modal');
  }
});

/* ─── Navigate to Room ────────────────────────────────────────────────────── */
function goToRoom(roomCode, username, isHost) {
  const params = new URLSearchParams({
    room:     roomCode,
    user:     username,
    host:     isHost ? '1' : '0',
  });
  window.location.href = `/room.html?${params.toString()}`;
}

/* ─── Create Room Form ────────────────────────────────────────────────────── */
document.getElementById('create-room-form').addEventListener('submit', (e) => {
  e.preventDefault();

  const usernameInput = document.getElementById('create-username');
  const username = usernameInput.value.trim();

  if (!username) {
    usernameInput.classList.add('error');
    usernameInput.focus();
    showToast('Please enter your display name', 'error');
    return;
  }

  usernameInput.classList.remove('error');

  // Animate button
  const btn = document.getElementById('create-submit');
  btn.disabled = true;
  btn.innerHTML = `<span style="display:inline-flex;align-items:center;gap:8px">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation:spin 0.8s linear infinite">
      <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"/>
    </svg>
    Creating Room...
  </span>`;

  setTimeout(() => {
    goToRoom(currentCode, username, true);
  }, 400);
});

/* ─── Join Room Form ─────────────────────────────────────────────────────── */
document.getElementById('join-room-form').addEventListener('submit', (e) => {
  e.preventDefault();

  const usernameInput = document.getElementById('join-username');
  const codeInput     = document.getElementById('join-code');

  const username = usernameInput.value.trim();
  const code     = codeInput.value.trim().toUpperCase();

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
    showToast('Please fill in all fields', 'error');
    return;
  }

  const btn = document.getElementById('join-submit');
  btn.disabled = true;
  btn.innerHTML = `<span style="display:inline-flex;align-items:center;gap:8px">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation:spin 0.8s linear infinite">
      <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"/>
    </svg>
    Joining...
  </span>`;

  setTimeout(() => {
    goToRoom(code, username, false);
  }, 400);
});

/* ─── Input auto-format for join code ────────────────────────────────────── */
const joinCodeInput = document.getElementById('join-code');
joinCodeInput.addEventListener('input', (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

/* ─── Spin animation for loading ─────────────────────────────────────────── */
const spinStyle = document.createElement('style');
spinStyle.textContent = `@keyframes spin { to { transform: rotate(360deg); } }`;
document.head.appendChild(spinStyle);

/* ─── Input error reset ──────────────────────────────────────────────────── */
document.querySelectorAll('.form-input').forEach(input => {
  input.addEventListener('input', () => input.classList.remove('error'));
});

/* ─── QR Code / Direct URL Join Auto-fill ────────────────────────────────── */
window.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get('room');
  if (roomParam) {
    const codeInput = document.getElementById('join-code');
    if (codeInput) {
      codeInput.value = roomParam.toUpperCase().replace(/[^A-Z0-9]/g, '');
      openModal('join-modal');
    }
  }
});

