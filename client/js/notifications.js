/**
 * ============================================================
 * notifications.js — Advanced Toast, Dialog & Sound System
 * Beat Sync · Fluid Alerts, Synthesized Audio Chimes & Modals
 * ============================================================
 */

(function (window, document) {
  'use strict';

  class NotificationSystem {
    constructor(containerId = 'toast-container') {
      this.containerId = containerId;
      this.container = document.getElementById(containerId);
      if (!this.container) {
        this.container = document.createElement('div');
        this.container.id = containerId;
        this.container.className = 'toast-container';
        document.body.appendChild(this.container);
      }

      this.notifications = [];
      this.maxVisible = 5;
      this.defaultDuration = 4000;
      this.soundEnabled = true;

      // Web Audio Synthesizer Context for chimes
      this.audioCtx = null;
    }

    /* ----------------------------------------------------------
       1. SYNTHESIZED NOTIFICATION AUDIO CHIMES
       ---------------------------------------------------------- */

    playChime(type = 'info') {
      if (!this.soundEnabled) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!this.audioCtx) this.audioCtx = new AudioCtx();
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume();
        }

        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        if (type === 'success') {
          osc.frequency.setValueAtTime(523.25, now); // C5
          osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12); // E5
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
          osc.start(now);
          osc.stop(now + 0.35);
        } else if (type === 'error') {
          osc.frequency.setValueAtTime(320, now);
          osc.frequency.setValueAtTime(240, now + 0.08);
          gain.gain.setValueAtTime(0.1, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
          osc.start(now);
          osc.stop(now + 0.3);
        } else if (type === 'song') {
          osc.frequency.setValueAtTime(440, now); // A4
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.18); // A5
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
          osc.start(now);
          osc.stop(now + 0.4);
        } else {
          osc.frequency.setValueAtTime(587.33, now); // D5
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
          osc.start(now);
          osc.stop(now + 0.25);
        }
      } catch (err) {
        // Silently catch audio policy blocks
      }
    }

    /* ----------------------------------------------------------
       2. TOAST NOTIFICATIONS
       ---------------------------------------------------------- */

    toast(message, options = {}) {
      const type = options.type || 'info';
      const duration = options.duration !== undefined ? options.duration : this.defaultDuration;
      const id = 'toast_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);

      const toastEl = document.createElement('div');
      toastEl.id = id;
      toastEl.className = `toast toast-${type}`;
      toastEl.setAttribute('role', 'alert');

      const icons = {
        success: '✓',
        error: '✕',
        warning: '⚠',
        info: 'ℹ',
        song: '♪',
      };

      toastEl.innerHTML = `
        <span class="toast-icon" style="font-size:1.05rem; font-weight:800;">${options.icon || icons[type] || '•'}</span>
        <div class="toast-body" style="flex:1; min-width:0;">
          <div class="toast-message" style="word-break:break-word;">${message}</div>
        </div>
        <button class="toast-close" style="background:transparent; border:none; color:var(--color-text-3); cursor:pointer; padding:2px; display:flex;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        ${duration > 0 ? `<div class="toast-progress" style="position:absolute; bottom:0; left:0; height:3px; background:var(--color-primary); width:100%; transition:width ${duration}ms linear;"></div>` : ''}
      `;

      this.container.appendChild(toastEl);
      this.playChime(type);

      // Close Button Handler
      const closeBtn = toastEl.querySelector('.toast-close');
      closeBtn.addEventListener('click', () => this.dismiss(id));

      // Animated progress bar countdown
      if (duration > 0) {
        const prog = toastEl.querySelector('.toast-progress');
        if (prog) {
          requestAnimationFrame(() => {
            prog.style.width = '0%';
          });
        }
        setTimeout(() => this.dismiss(id), duration);
      }

      // Enforce max visible stack
      while (this.container.children.length > this.maxVisible) {
        this.container.removeChild(this.container.firstChild);
      }

      return id;
    }

    success(msg, opts) { return this.toast(msg, Object.assign({ type: 'success' }, opts)); }
    error(msg, opts)   { return this.toast(msg, Object.assign({ type: 'error', duration: 5500 }, opts)); }
    warning(msg, opts) { return this.toast(msg, Object.assign({ type: 'warning' }, opts)); }
    info(msg, opts)    { return this.toast(msg, Object.assign({ type: 'info' }, opts)); }
    song(title, opts)  { return this.toast(`Now Playing: ${title}`, Object.assign({ type: 'song', icon: '🎵' }, opts)); }

    dismiss(id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.style.animation = 'toast-out 0.25s forwards';
      setTimeout(() => {
        if (el.parentNode) el.remove();
      }, 260);
    }

    /* ----------------------------------------------------------
       3. PROMISE-BASED CONFIRMATION MODAL
       ---------------------------------------------------------- */

    confirm(title, message, options = {}) {
      return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay open';
        overlay.style.zIndex = '9999';

        overlay.innerHTML = `
          <div class="modal-card" style="max-width: 400px; padding: var(--space-6);">
            <h3 class="modal-title" style="font-size: 1.3rem;">${title}</h3>
            <p class="modal-subtitle" style="margin-bottom: var(--space-6);">${message}</p>
            <div style="display:flex; justify-content:flex-end; gap:var(--space-3);">
              <button class="btn btn-secondary modal-cancel-btn">${options.cancelText || 'Cancel'}</button>
              <button class="btn ${options.danger ? 'btn-danger-sm' : 'btn-primary'} modal-confirm-btn">${options.confirmText || 'Confirm'}</button>
            </div>
          </div>
        `;

        document.body.appendChild(overlay);

        const confirmBtn = overlay.querySelector('.modal-confirm-btn');
        const cancelBtn = overlay.querySelector('.modal-cancel-btn');

        const cleanUp = (result) => {
          overlay.classList.remove('open');
          setTimeout(() => overlay.remove(), 250);
          resolve(result);
        };

        confirmBtn.addEventListener('click', () => cleanUp(true));
        cancelBtn.addEventListener('click', () => cleanUp(false));
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) cleanUp(false);
        });
      });
    }

    /* ----------------------------------------------------------
       4. CONNECTION STATUS BANNER
       ---------------------------------------------------------- */

    showConnectionStatus(status) {
      let banner = document.getElementById('connection-status-banner');
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'connection-status-banner';
        banner.style.position = 'fixed';
        banner.style.top = '0';
        banner.style.left = '0';
        banner.style.right = '0';
        banner.style.padding = '8px 16px';
        banner.style.textAlign = 'center';
        banner.style.fontSize = '0.82rem';
        banner.style.fontWeight = '700';
        banner.style.zIndex = '9999';
        banner.style.transition = 'transform 0.3s ease';
        document.body.appendChild(banner);
      }

      if (status === 'connected') {
        banner.style.background = 'var(--color-success)';
        banner.style.color = '#000000';
        banner.textContent = '✓ Real-time Sync Restored';
        banner.style.transform = 'translateY(0)';
        setTimeout(() => {
          banner.style.transform = 'translateY(-100%)';
        }, 2200);
      } else if (status === 'disconnected') {
        banner.style.background = 'var(--color-danger)';
        banner.style.color = '#ffffff';
        banner.textContent = '✕ Server connection lost. Trying to reconnect...';
        banner.style.transform = 'translateY(0)';
      }
    }
  }

  // Global instances
  window.notify = new NotificationSystem();

  // Backward-compatible function
  window.showToast = function (message, type = 'info', duration = 3000) {
    return window.notify.toast(message, { type, duration });
  };
})(window, document);
