/**
 * ============================================================
 * page-transition.js — Branded Page Loader & Transition System
 * Beat Sync · Fluid Entry/Exit & Preloading Experience
 * ============================================================
 */

(function (window, document) {
  'use strict';

  /* ------------------------------------------------------------
     1. BRANDED PAGE LOADER
     ------------------------------------------------------------ */

  class PageLoader {
    constructor() {
      this.element = null;
      this.progressFill = null;
      this.textElement = null;
      this.isVisible = true;

      this.createDOM();
    }

    createDOM() {
      // Check if already in DOM
      let existing = document.getElementById('page-loader-overlay');
      if (existing) {
        this.element = existing;
        this.progressFill = this.element.querySelector('.loader-progress-fill');
        this.textElement = this.element.querySelector('.loader-text');
        return;
      }

      this.element = document.createElement('div');
      this.element.id = 'page-loader-overlay';
      this.element.className = 'page-loader';

      this.element.innerHTML = `
        <div class="page-loader-content">
          <div class="loader-logo">
            <svg width="48" height="48" viewBox="0 0 28 28" fill="none">
              <rect width="28" height="28" rx="8" fill="url(#loaderGrad)"/>
              <path d="M8 10 Q10 7 12 10 Q14 13 16 10 Q18 7 20 10" stroke="white" stroke-width="2" stroke-linecap="round" fill="none"/>
              <path d="M8 14 Q10 11 12 14 Q14 17 16 14 Q18 11 20 14" stroke="white" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.7"/>
              <path d="M8 18 Q10 15 12 18 Q14 21 16 18 Q18 15 20 18" stroke="white" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.4"/>
              <defs>
                <linearGradient id="loaderGrad" x1="0" y1="0" x2="28" y2="28">
                  <stop offset="0%" stop-color="#6366f1"/>
                  <stop offset="100%" stop-color="#a855f7"/>
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div class="loader-brand">Beat Sync</div>
          <div class="loader-bars">
            <div class="loader-bar"></div>
            <div class="loader-bar"></div>
            <div class="loader-bar"></div>
            <div class="loader-bar"></div>
            <div class="loader-bar"></div>
          </div>
          <div class="loader-text">Syncing Audio Engine...</div>
          <div class="loader-progress">
            <div class="loader-progress-fill" style="width: 25%;"></div>
          </div>
        </div>
      `;

      document.body.prepend(this.element);
      this.progressFill = this.element.querySelector('.loader-progress-fill');
      this.textElement = this.element.querySelector('.loader-text');
    }

    setProgress(percent) {
      if (this.progressFill) {
        this.progressFill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
      }
    }

    setText(text) {
      if (this.textElement) {
        this.textElement.textContent = text;
      }
    }

    show(text = 'Loading...') {
      this.setText(text);
      this.element.classList.remove('hidden');
      this.isVisible = true;
    }

    hide() {
      if (!this.isVisible) return;
      this.setProgress(100);
      setTimeout(() => {
        this.element.classList.add('hidden');
        this.isVisible = false;
      }, 250);
    }
  }

  /* ------------------------------------------------------------
     2. FLUID PAGE TRANSITION
     ------------------------------------------------------------ */

  class PageTransition {
    constructor() {
      this.overlay = null;
      this.createDOM();
    }

    createDOM() {
      this.overlay = document.createElement('div');
      this.overlay.className = 'page-transition';
      this.overlay.innerHTML = `<div class="page-transition-circle"></div>`;
      document.body.appendChild(this.overlay);
    }

    navigateTo(url) {
      this.overlay.classList.add('active');
      setTimeout(() => {
        window.location.href = url;
      }, 350);
    }

    playEnterAnimation() {
      this.overlay.classList.remove('active');
    }
  }

  /* ------------------------------------------------------------
     3. EXPORT & AUTO-INITIALIZATION
     ------------------------------------------------------------ */

  window.PageLoader = PageLoader;
  window.PageTransition = PageTransition;

  document.addEventListener('DOMContentLoaded', () => {
    window.pageLoader = new PageLoader();
    window.pageTransition = new PageTransition();

    // Auto fade loader on window fully loaded
    window.addEventListener('load', () => {
      window.pageLoader.setProgress(100);
      window.pageLoader.setText('Ready!');
      setTimeout(() => {
        window.pageLoader.hide();
        window.pageTransition.playEnterAnimation();
      }, 300);
    });

    // Fallback if load takes too long
    setTimeout(() => {
      if (window.pageLoader && window.pageLoader.isVisible) {
        window.pageLoader.hide();
      }
    }, 2500);
  });
})(window, document);
