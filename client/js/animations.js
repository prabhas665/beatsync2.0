/**
 * ============================================================
 * animations.js — Production JavaScript Animation Engine
 * Beat Sync · High-Performance 60FPS Micro-Interactions & Physics
 * ============================================================
 */

(function (window, document) {
  'use strict';

  /* ------------------------------------------------------------
     1. SCROLL ANIMATOR (IntersectionObserver Engine)
     ------------------------------------------------------------ */

  class ScrollAnimator {
    constructor(options = {}) {
      this.options = Object.assign(
        {
          threshold: 0.15,
          rootMargin: '0px 0px -50px 0px',
          once: true,
        },
        options
      );

      this.observer = null;
      this.init();
    }

    init() {
      if (!('IntersectionObserver' in window)) {
        // Fallback for older browsers
        document.querySelectorAll('[data-animate]').forEach((el) => {
          el.classList.add('animate-in');
        });
        return;
      }

      this.observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const target = entry.target;
            const delay = parseInt(target.getAttribute('data-delay') || '0', 10);

            if (delay > 0) {
              setTimeout(() => {
                target.classList.add('animate-in');
              }, delay);
            } else {
              target.classList.add('animate-in');
            }

            if (this.options.once) {
              this.observer.unobserve(target);
            }
          }
        });
      }, this.options);
    }

    observe(selector = '[data-animate]') {
      if (!this.observer) return;
      document.querySelectorAll(selector).forEach((el) => {
        this.observer.observe(el);
      });
    }

    disconnect() {
      if (this.observer) this.observer.disconnect();
    }
  }

  /* ------------------------------------------------------------
     2. 3D PARALLAX TILT EFFECT
     ------------------------------------------------------------ */

  class TiltEffect {
    constructor(element, options = {}) {
      this.el = typeof element === 'string' ? document.querySelector(element) : element;
      if (!this.el) return;

      this.options = Object.assign(
        {
          maxTilt: 12,
          perspective: 1000,
          scale: 1.02,
          speed: 400,
          glare: true,
        },
        options
      );

      this.width = null;
      this.height = null;
      this.left = null;
      this.top = null;
      this.transitionTimeout = null;
      this.updateDimensions = this.updateDimensions.bind(this);
      this.onMouseMove = this.onMouseMove.bind(this);
      this.onMouseLeave = this.onMouseLeave.bind(this);
      this.onMouseEnter = this.onMouseEnter.bind(this);

      this.init();
    }

    init() {
      this.el.style.transformStyle = 'preserve-3d';
      this.el.style.perspective = `${this.options.perspective}px`;

      this.el.addEventListener('mouseenter', this.onMouseEnter);
      this.el.addEventListener('mousemove', this.onMouseMove);
      this.el.addEventListener('mouseleave', this.onMouseLeave);
      window.addEventListener('resize', this.updateDimensions);
    }

    updateDimensions() {
      const rect = this.el.getBoundingClientRect();
      this.width = rect.width;
      this.height = rect.height;
      this.left = rect.left;
      this.top = rect.top;
    }

    onMouseEnter() {
      this.updateDimensions();
      this.el.style.transition = `transform ${this.options.speed}ms cubic-bezier(0.2, 0, 0, 1)`;
    }

    onMouseMove(e) {
      if (!this.width || !this.height) this.updateDimensions();

      const x = (e.clientX - this.left) / this.width;
      const y = (e.clientY - this.top) / this.height;

      const tiltX = (this.options.maxTilt / 2 - y * this.options.maxTilt).toFixed(2);
      const tiltY = (x * this.options.maxTilt - this.options.maxTilt / 2).toFixed(2);

      this.el.style.transform = `perspective(${this.options.perspective}px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale3d(${this.options.scale}, ${this.options.scale}, ${this.options.scale})`;
    }

    onMouseLeave() {
      this.el.style.transition = `transform 0.5s ease-out`;
      this.el.style.transform = `perspective(${this.options.perspective}px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`;
    }

    destroy() {
      this.el.removeEventListener('mouseenter', this.onMouseEnter);
      this.el.removeEventListener('mousemove', this.onMouseMove);
      this.el.removeEventListener('mouseleave', this.onMouseLeave);
      window.removeEventListener('resize', this.updateDimensions);
    }
  }

  /* ------------------------------------------------------------
     3. MATERIAL RIPPLE EFFECT
     ------------------------------------------------------------ */

  class RippleEffect {
    static init(selector = '.btn, .ctrl-btn, .panel-tab-btn, .reaction-btn') {
      document.addEventListener('pointerdown', (e) => {
        const target = e.target.closest(selector);
        if (!target) return;
        RippleEffect.create(e, target);
      });
    }

    static create(e, element) {
      const rect = element.getBoundingClientRect();
      const circle = document.createElement('span');
      const diameter = Math.max(rect.width, rect.height);
      const radius = diameter / 2;

      circle.style.width = circle.style.height = `${diameter}px`;
      circle.style.left = `${e.clientX - rect.left - radius}px`;
      circle.style.top = `${e.clientY - rect.top - radius}px`;
      circle.classList.add('ripple-circle');

      const existing = element.querySelector('.ripple-circle');
      if (existing) existing.remove();

      element.classList.add('btn-ripple');
      element.appendChild(circle);

      circle.addEventListener('animationend', () => {
        circle.remove();
      });
    }
  }

  /* ------------------------------------------------------------
     4. ANIMATED NUMBER COUNTER (Stats Count-Up)
     ------------------------------------------------------------ */

  class CounterAnimation {
    constructor(element, options = {}) {
      this.el = typeof element === 'string' ? document.querySelector(element) : element;
      if (!this.el) return;

      this.target = parseFloat(this.el.getAttribute('data-target') || options.target || '0');
      this.duration = options.duration || 1800;
      this.prefix = options.prefix || this.el.getAttribute('data-prefix') || '';
      this.suffix = options.suffix || this.el.getAttribute('data-suffix') || '';
      this.decimals = options.decimals || 0;
      this.hasRun = false;
    }

    start() {
      if (this.hasRun) return;
      this.hasRun = true;

      const startTime = performance.now();
      const startValue = 0;

      const update = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / this.duration, 1);
        const ease = 1 - Math.pow(1 - progress, 3); // Ease out cubic
        const current = startValue + (this.target - startValue) * ease;

        this.el.textContent = `${this.prefix}${current.toFixed(this.decimals)}${this.suffix}`;

        if (progress < 1) {
          requestAnimationFrame(update);
        } else {
          this.el.textContent = `${this.prefix}${this.target.toFixed(this.decimals)}${this.suffix}`;
        }
      };

      requestAnimationFrame(update);
    }
  }

  /* ------------------------------------------------------------
     5. TYPEWRITER EFFECT (Dynamic Text Carousel)
     ------------------------------------------------------------ */

  class TypewriterEffect {
    constructor(element, words = [], options = {}) {
      this.el = typeof element === 'string' ? document.querySelector(element) : element;
      this.words = words;
      this.options = Object.assign(
        {
          typeSpeed: 60,
          deleteSpeed: 35,
          pauseTime: 2200,
          loop: true,
        },
        options
      );

      this.wordIndex = 0;
      this.charIndex = 0;
      this.isDeleting = false;
      this.timeoutId = null;

      if (this.el && this.words.length > 0) {
        this.tick();
      }
    }

    tick() {
      const currentWord = this.words[this.wordIndex % this.words.length];

      if (this.isDeleting) {
        this.charIndex--;
        this.el.textContent = currentWord.substring(0, this.charIndex);
      } else {
        this.charIndex++;
        this.el.textContent = currentWord.substring(0, this.charIndex);
      }

      let delta = this.isDeleting ? this.options.deleteSpeed : this.options.typeSpeed;

      if (!this.isDeleting && this.charIndex === currentWord.length) {
        delta = this.options.pauseTime;
        this.isDeleting = true;
      } else if (this.isDeleting && this.charIndex === 0) {
        this.isDeleting = false;
        this.wordIndex++;
        delta = 400;
      }

      this.timeoutId = setTimeout(() => this.tick(), delta);
    }

    destroy() {
      if (this.timeoutId) clearTimeout(this.timeoutId);
    }
  }

  /* ------------------------------------------------------------
     6. CELEBRATION CONFETTI ENGINE
     ------------------------------------------------------------ */

  class ConfettiEffect {
    static fire(originX = window.innerWidth / 2, originY = window.innerHeight / 2, count = 50) {
      const canvas = document.createElement('canvas');
      canvas.style.position = 'fixed';
      canvas.style.inset = '0';
      canvas.style.width = '100vw';
      canvas.style.height = '100vh';
      canvas.style.pointerEvents = 'none';
      canvas.style.zIndex = '99999';
      document.body.appendChild(canvas);

      const ctx = canvas.getContext('2d');
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;

      const colors = ['#6366f1', '#a855f7', '#ec4899', '#22c55e', '#38bdf8', '#fbbf24'];
      const particles = [];

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5);
        const velocity = Math.random() * 8 + 4;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity - 2,
          radius: Math.random() * 4 + 2,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
          decay: Math.random() * 0.02 + 0.015,
          gravity: 0.18,
          rotation: Math.random() * 360,
          rotationSpeed: (Math.random() - 0.5) * 10,
        });
      }

      function render() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let active = 0;

        particles.forEach((p) => {
          if (p.alpha <= 0) return;
          active++;

          p.x += p.vx;
          p.y += p.vy;
          p.vy += p.gravity;
          p.alpha -= p.decay;
          p.rotation += p.rotationSpeed;

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rotation * Math.PI) / 180);
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.radius, -p.radius, p.radius * 2, p.radius * 1.5);
          ctx.restore();
        });

        if (active > 0) {
          requestAnimationFrame(render);
        } else {
          canvas.remove();
        }
      }

      requestAnimationFrame(render);
    }
  }

  /* ------------------------------------------------------------
     7. PARALLAX CONTROLLER
     ------------------------------------------------------------ */

  class ParallaxController {
    constructor() {
      this.items = [];
      this.ticking = false;
      this.onScroll = this.onScroll.bind(this);
      window.addEventListener('scroll', this.onScroll, { passive: true });
    }

    add(element, speed = 0.2, direction = 'y') {
      const el = typeof element === 'string' ? document.querySelector(element) : element;
      if (!el) return;
      this.items.push({ el, speed, direction });
    }

    onScroll() {
      if (!this.ticking) {
        requestAnimationFrame(() => {
          this.update();
          this.ticking = false;
        });
        this.ticking = true;
      }
    }

    update() {
      const scrollY = window.pageYOffset || document.documentElement.scrollTop;
      this.items.forEach(({ el, speed, direction }) => {
        const offset = scrollY * speed;
        if (direction === 'y') {
          el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
        } else if (direction === 'x') {
          el.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;
        }
      });
    }

    destroy() {
      window.removeEventListener('scroll', this.onScroll);
      this.items = [];
    }
  }

  /* ------------------------------------------------------------
     8. MAGNETIC BUTTON ENGINE
     ------------------------------------------------------------ */

  class MagneticButton {
    constructor(element, strength = 0.25) {
      this.el = typeof element === 'string' ? document.querySelector(element) : element;
      if (!this.el) return;
      this.strength = strength;
      this.bounding = null;

      this.onMouseEnter = this.onMouseEnter.bind(this);
      this.onMouseMove = this.onMouseMove.bind(this);
      this.onMouseLeave = this.onMouseLeave.bind(this);

      this.init();
    }

    init() {
      this.el.addEventListener('mouseenter', this.onMouseEnter);
      this.el.addEventListener('mousemove', this.onMouseMove);
      this.el.addEventListener('mouseleave', this.onMouseLeave);
    }

    onMouseEnter() {
      this.bounding = this.el.getBoundingClientRect();
      this.el.style.transition = 'transform 0.1s ease-out';
    }

    onMouseMove(e) {
      if (!this.bounding) this.bounding = this.el.getBoundingClientRect();
      const x = e.clientX - this.bounding.left - this.bounding.width / 2;
      const y = e.clientY - this.bounding.top - this.bounding.height / 2;
      this.el.style.transform = `translate3d(${x * this.strength}px, ${y * this.strength}px, 0)`;
    }

    onMouseLeave() {
      this.el.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
      this.el.style.transform = 'translate3d(0, 0, 0)';
    }

    destroy() {
      this.el.removeEventListener('mouseenter', this.onMouseEnter);
      this.el.removeEventListener('mousemove', this.onMouseMove);
      this.el.removeEventListener('mouseleave', this.onMouseLeave);
    }
  }

  /* ------------------------------------------------------------
     9. EXPORT & AUTO-INITIALIZATION
     ------------------------------------------------------------ */

  window.BeatAnimations = {
    ScrollAnimator,
    TiltEffect,
    RippleEffect,
    CounterAnimation,
    TypewriterEffect,
    ConfettiEffect,
    ParallaxController,
    MagneticButton,
  };

  document.addEventListener('DOMContentLoaded', () => {
    // 1. Initialize Scroll Animations
    window.scrollAnimator = new ScrollAnimator();
    window.scrollAnimator.observe('[data-animate]');

    // 2. Initialize Button Ripple
    RippleEffect.init('.btn, .ctrl-btn, .panel-tab-btn, .reaction-btn');

    // 3. Initialize Card 3D Tilt
    document.querySelectorAll('[data-tilt]').forEach((el) => {
      new TiltEffect(el);
    });

    // 4. Initialize Parallax Blobs
    window.parallaxController = new ParallaxController();
    document.querySelectorAll('[data-parallax]').forEach((el) => {
      const speed = parseFloat(el.getAttribute('data-parallax-speed') || '0.2');
      window.parallaxController.add(el, speed);
    });

    // 5. Initialize Magnetic Primary Buttons
    document.querySelectorAll('.btn-primary').forEach((btn) => {
      new MagneticButton(btn, 0.18);
    });
  });
})(window, document);
