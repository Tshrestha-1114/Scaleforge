/**
 * CosmicEngine — layered 2D canvas overlay that gives every page/context
 * its own visual sector of the universe while maintaining continuity.
 *
 * Sits above the Three.js canvas (z-index 1) but below all UI panels.
 * Each "theme" describes a different region of the galaxy:
 *   home       → Galactic Core
 *   learn      → Knowledge Constellations
 *   caching    → Aurora Nebula
 *   cdn        → Edge Stream Fields
 *   break      → Cosmic Storm
 *   fix        → Crisis Zone
 *   interview  → Command Center
 *   incident   → Solar Flare
 *   score      → Achievement Stellar
 *
 * Transitions use a wormhole flash overlay so context shifts feel like
 * navigating between galactic sectors, not loading a new webpage.
 *
 * Listens: learning:stage_changed, learning:module_opened,
 *          incident:run, interview:open
 */

import { bus } from '../engines/EventBus.js';

// ── Theme definitions ────────────────────────────────────────────────────────

const THEMES = {
  home: {
    label: 'Galactic Core',
    nebulae: [
      { cx: 0.50, cy: 0.45, r: 0.55, color: '#6366f1', opacity: 0.13 },
      { cx: 0.28, cy: 0.32, r: 0.38, color: '#a855f7', opacity: 0.09 },
      { cx: 0.72, cy: 0.62, r: 0.32, color: '#00ffb3', opacity: 0.07 },
      { cx: 0.85, cy: 0.20, r: 0.22, color: '#00e5ff', opacity: 0.05 },
    ],
    dustColor: '#a5b4fc',
    dustCount: 130,
    energyColor: '#6366f1',
    energyStreams: 4,
    speed: 0.30,
    wormholeColor: '#6366f1',
    constellation: false,
    turbulent: false,
    pulsing: false,
  },
  learn: {
    label: 'Knowledge Constellations',
    nebulae: [
      { cx: 0.40, cy: 0.38, r: 0.42, color: '#4f46e5', opacity: 0.09 },
      { cx: 0.65, cy: 0.60, r: 0.36, color: '#7c3aed', opacity: 0.07 },
      { cx: 0.20, cy: 0.72, r: 0.26, color: '#a5b4fc', opacity: 0.05 },
    ],
    dustColor: '#a5b4fc',
    dustCount: 85,
    energyColor: '#6366f1',
    energyStreams: 2,
    speed: 0.15,
    wormholeColor: '#6366f1',
    constellation: true,
    turbulent: false,
    pulsing: false,
  },
  watch: {
    label: 'Observation Sector',
    nebulae: [
      { cx: 0.50, cy: 0.50, r: 0.45, color: '#0ea5e9', opacity: 0.10 },
      { cx: 0.30, cy: 0.60, r: 0.32, color: '#38bdf8', opacity: 0.07 },
      { cx: 0.75, cy: 0.35, r: 0.28, color: '#00e5ff', opacity: 0.06 },
    ],
    dustColor: '#7dd3fc',
    dustCount: 90,
    energyColor: '#38bdf8',
    energyStreams: 3,
    speed: 0.25,
    wormholeColor: '#0ea5e9',
    constellation: false,
    turbulent: false,
    pulsing: false,
  },
  caching: {
    label: 'Aurora Nebula',
    nebulae: [
      { cx: 0.58, cy: 0.30, r: 0.42, color: '#00e5ff', opacity: 0.11 },
      { cx: 0.28, cy: 0.62, r: 0.36, color: '#00ffb3', opacity: 0.09 },
      { cx: 0.80, cy: 0.70, r: 0.26, color: '#0ea5e9', opacity: 0.06 },
      { cx: 0.15, cy: 0.20, r: 0.20, color: '#00ffb3', opacity: 0.05 },
    ],
    dustColor: '#00e5ff',
    dustCount: 100,
    energyColor: '#00ffb3',
    energyStreams: 6,
    speed: 0.55,
    wormholeColor: '#00e5ff',
    constellation: false,
    turbulent: false,
    pulsing: false,
  },
  cdn: {
    label: 'Edge Stream Fields',
    nebulae: [
      { cx: 0.35, cy: 0.40, r: 0.46, color: '#38bdf8', opacity: 0.09 },
      { cx: 0.72, cy: 0.28, r: 0.32, color: '#00e5ff', opacity: 0.08 },
      { cx: 0.18, cy: 0.70, r: 0.30, color: '#7dd3fc', opacity: 0.06 },
      { cx: 0.88, cy: 0.65, r: 0.22, color: '#bae6fd', opacity: 0.04 },
    ],
    dustColor: '#7dd3fc',
    dustCount: 110,
    energyColor: '#38bdf8',
    energyStreams: 8,
    speed: 0.72,
    wormholeColor: '#38bdf8',
    constellation: false,
    turbulent: false,
    pulsing: false,
  },
  break: {
    label: 'Cosmic Storm',
    nebulae: [
      { cx: 0.50, cy: 0.45, r: 0.56, color: '#FF5A5F', opacity: 0.16 },
      { cx: 0.22, cy: 0.30, r: 0.40, color: '#FF8C00', opacity: 0.11 },
      { cx: 0.78, cy: 0.65, r: 0.32, color: '#FFD166', opacity: 0.09 },
      { cx: 0.65, cy: 0.18, r: 0.24, color: '#ff4444', opacity: 0.07 },
    ],
    dustColor: '#FF5A5F',
    dustCount: 160,
    energyColor: '#FF5A5F',
    energyStreams: 5,
    speed: 0.90,
    wormholeColor: '#FF5A5F',
    constellation: false,
    turbulent: true,
    pulsing: false,
  },
  fix: {
    label: 'Crisis Zone',
    nebulae: [
      { cx: 0.50, cy: 0.42, r: 0.48, color: '#7c3aed', opacity: 0.13 },
      { cx: 0.30, cy: 0.60, r: 0.36, color: '#a855f7', opacity: 0.10 },
      { cx: 0.75, cy: 0.30, r: 0.30, color: '#FF5A5F', opacity: 0.07 },
    ],
    dustColor: '#a855f7',
    dustCount: 105,
    energyColor: '#a855f7',
    energyStreams: 3,
    speed: 0.40,
    wormholeColor: '#a855f7',
    constellation: false,
    turbulent: false,
    pulsing: true,
  },
  interview: {
    label: 'Command Center',
    nebulae: [
      { cx: 0.50, cy: 0.50, r: 0.42, color: '#1d4ed8', opacity: 0.11 },
      { cx: 0.22, cy: 0.32, r: 0.32, color: '#2563eb', opacity: 0.08 },
      { cx: 0.78, cy: 0.68, r: 0.28, color: '#60a5fa', opacity: 0.06 },
      { cx: 0.10, cy: 0.80, r: 0.20, color: '#3b82f6', opacity: 0.04 },
    ],
    dustColor: '#60a5fa',
    dustCount: 72,
    energyColor: '#3b82f6',
    energyStreams: 2,
    speed: 0.18,
    wormholeColor: '#2563eb',
    constellation: true,
    turbulent: false,
    pulsing: false,
  },
  incident: {
    label: 'Solar Flare Zone',
    nebulae: [
      { cx: 0.50, cy: 0.40, r: 0.60, color: '#FF5A5F', opacity: 0.18 },
      { cx: 0.20, cy: 0.25, r: 0.44, color: '#FF6B35', opacity: 0.13 },
      { cx: 0.80, cy: 0.60, r: 0.38, color: '#FFD166', opacity: 0.10 },
      { cx: 0.50, cy: 0.80, r: 0.30, color: '#ff2244', opacity: 0.08 },
    ],
    dustColor: '#FF5A5F',
    dustCount: 180,
    energyColor: '#FF5A5F',
    energyStreams: 7,
    speed: 1.0,
    wormholeColor: '#FF5A5F',
    constellation: false,
    turbulent: true,
    pulsing: true,
  },
  score: {
    label: 'Achievement Stellar',
    nebulae: [
      { cx: 0.50, cy: 0.50, r: 0.52, color: '#00ffb3', opacity: 0.13 },
      { cx: 0.28, cy: 0.28, r: 0.36, color: '#00e5ff', opacity: 0.09 },
      { cx: 0.72, cy: 0.72, r: 0.30, color: '#6366f1', opacity: 0.07 },
    ],
    dustColor: '#00ffb3',
    dustCount: 120,
    energyColor: '#00ffb3',
    energyStreams: 5,
    speed: 0.35,
    wormholeColor: '#00ffb3',
    constellation: false,
    turbulent: false,
    pulsing: false,
  },
};

// ── Engine ────────────────────────────────────────────────────────────────────

export class CosmicEngine {
  #canvas     = null;
  #ctx        = null;
  #theme      = THEMES.home;
  #t          = 0;
  #particles  = [];
  #streams    = [];
  #wormhole   = null;
  #themeLabel = null;

  constructor() {
    this.#injectCanvas();
    this.#injectWormhole();
    this.#injectThemeLabel();
    this.#buildParticles();
    this.#buildStreams();
    this.#loop();
    this.#bindBus();
    this.#applyGlobalGlass();
  }

  /** Switch to a named theme with optional wormhole transition. */
  setTheme(themeId, animate = true) {
    const next = THEMES[themeId];
    if (!next || next === this.#theme) return;

    if (animate) {
      this.#flashWormhole(next.wormholeColor, () => {
        this.#theme = next;
        this.#buildParticles();
        this.#buildStreams();
        this.#showThemeLabel(next.label);
      });
    } else {
      this.#theme = next;
      this.#buildParticles();
      this.#buildStreams();
    }
  }

  // ── Bus wiring ───────────────────────────────────────────────

  #bindBus() {
    // Stage-type → theme
    const stageMap = {
      learn:     'learn',
      watch:     'watch',
      break:     'break',
      fix:       'fix',
      interview: 'interview',
      score:     'score',
    };
    bus.on('learning:stage_changed', ({ stage }) => {
      this.setTheme(stageMap[stage.type] ?? 'learn');
    });

    // Module → theme on open
    const moduleMap = {
      caching:             'caching',
      cdn:                 'cdn',
      load_balancing:      'learn',
      databases:           'learn',
      distributed_systems: 'learn',
      scalability:         'learn',
    };
    bus.on('learning:module_opened', ({ module }) => {
      this.setTheme(moduleMap[module.id] ?? 'learn');
    });

    // Tools
    bus.on('incident:run',      () => this.setTheme('incident'));
    bus.on('incident:complete', () => this.setTheme('home'));
    bus.on('interview:open',    () => this.setTheme('interview'));
    bus.on('interview:close',   () => this.setTheme('home'));
    bus.on('learning:module_complete', () => this.setTheme('score'));

    // Generic theme override (used by TimedFixPanel and others)
    bus.on('cosmic:theme', ({ theme }) => this.setTheme(theme));
  }

  // ── Canvas setup ─────────────────────────────────────────────

  #injectCanvas() {
    this.#canvas = document.createElement('canvas');
    this.#canvas.id = 'cosmic-overlay';
    this.#canvas.style.cssText = [
      'position:fixed', 'top:0', 'left:0',
      'width:100%', 'height:100%',
      'pointer-events:none',
      'z-index:1',
    ].join(';');
    // Insert right after the Three.js canvas (first child of body)
    document.body.insertBefore(this.#canvas, document.body.children[1] ?? document.body.firstChild.nextSibling);
    this.#ctx = this.#canvas.getContext('2d');
    this.#resize();
    window.addEventListener('resize', () => this.#resize());
  }

  #resize() {
    this.#canvas.width  = window.innerWidth;
    this.#canvas.height = window.innerHeight;
  }

  // ── Wormhole transition ──────────────────────────────────────

  #injectWormhole() {
    this.#wormhole = document.createElement('div');
    this.#wormhole.id = 'cosmic-wormhole';
    Object.assign(this.#wormhole.style, {
      position:      'fixed',
      top:           '0', left: '0',
      width:         '100%', height: '100%',
      pointerEvents: 'none',
      zIndex:        '9998',
      opacity:       '0',
      transition:    'opacity 0.35s ease',
      background:    'radial-gradient(ellipse at center, rgba(99,102,241,0.7) 0%, rgba(0,0,0,0.92) 55%, transparent 100%)',
    });
    document.body.appendChild(this.#wormhole);
  }

  #flashWormhole(color, onPeak) {
    const el = this.#wormhole;
    // Update glow color
    const r = parseInt(color.slice(1,3),16);
    const g = parseInt(color.slice(3,5),16);
    const b = parseInt(color.slice(5,7),16);
    el.style.background = `radial-gradient(ellipse at center, rgba(${r},${g},${b},0.65) 0%, rgba(0,0,0,0.90) 55%, transparent 100%)`;

    // Fade in → callback at peak → fade out
    el.style.opacity = '1';
    setTimeout(() => {
      onPeak?.();
      el.style.opacity = '0';
    }, 350);
  }

  // ── Theme label toast ────────────────────────────────────────

  #injectThemeLabel() {
    this.#themeLabel = document.createElement('div');
    this.#themeLabel.id = 'cosmic-sector-label';
    Object.assign(this.#themeLabel.style, {
      position:     'fixed',
      top:          '16px',
      left:         '50%',
      transform:    'translateX(-50%)',
      zIndex:       '9997',
      fontFamily:   "'JetBrains Mono', monospace",
      fontSize:     '9px',
      fontWeight:   '700',
      letterSpacing:'0.15em',
      textTransform:'uppercase',
      color:        'rgba(165,180,252,0.55)',
      padding:      '3px 12px',
      background:   'rgba(4,4,16,0.5)',
      borderRadius: '20px',
      border:       '1px solid rgba(99,102,241,0.15)',
      opacity:      '0',
      transition:   'opacity 0.5s ease',
      pointerEvents:'none',
    });
    document.body.appendChild(this.#themeLabel);
  }

  #showThemeLabel(text) {
    const el = this.#themeLabel;
    el.textContent = `⬡ ${text}`;
    el.style.opacity = '1';
    clearTimeout(this._labelTimer);
    this._labelTimer = setTimeout(() => { el.style.opacity = '0'; }, 2200);
  }

  // ── Glassmorphism for all panels ─────────────────────────────

  #applyGlobalGlass() {
    const style = document.createElement('style');
    style.id = 'cosmic-glass';
    style.textContent = `
      /* ── Global cosmic body ── */
      body {
        background: #020208 !important;
      }

      /* ── Learning Panel ── */
      #learning-panel {
        background: rgba(4, 4, 18, 0.78) !important;
        backdrop-filter: blur(28px) saturate(1.4) !important;
        border-left: 1px solid rgba(99,102,241,0.25) !important;
        box-shadow: -8px 0 40px rgba(0,0,0,0.5), inset 0 0 60px rgba(99,102,241,0.03) !important;
      }

      /* ── Sidebar ── */
      #sidebar {
        background: rgba(3, 3, 14, 0.82) !important;
        backdrop-filter: blur(24px) saturate(1.3) !important;
        border-right: 1px solid rgba(99,102,241,0.18) !important;
        box-shadow: 4px 0 32px rgba(0,0,0,0.45) !important;
      }

      /* ── Trace Panel ── */
      #trace-panel {
        background: rgba(5, 5, 18, 0.80) !important;
        backdrop-filter: blur(22px) saturate(1.3) !important;
        border: 1px solid rgba(99,102,241,0.28) !important;
        box-shadow: 0 8px 40px rgba(0,0,0,0.55) !important;
      }

      /* ── Incident Panel ── */
      #incident-panel {
        background: rgba(8, 4, 14, 0.82) !important;
        backdrop-filter: blur(24px) saturate(1.2) !important;
        border: 1px solid rgba(255,90,95,0.18) !important;
        box-shadow: 0 8px 40px rgba(0,0,0,0.5) !important;
      }

      /* ── Interview Panel ── */
      #interview-panel {
        background: rgba(2, 5, 18, 0.80) !important;
        backdrop-filter: blur(26px) saturate(1.4) !important;
        border: 1px solid rgba(99,102,241,0.22) !important;
        box-shadow: 0 8px 40px rgba(0,0,0,0.5) !important;
      }

      /* ── Atlas chat bubble ── */
      #atlas-panel {
        background: rgba(4, 4, 18, 0.80) !important;
        backdrop-filter: blur(18px) !important;
        border: 1px solid rgba(99,102,241,0.2) !important;
      }

      /* ── Live metrics dashboard ── */
      #metrics-panel, .dashboard {
        background: rgba(4, 4, 16, 0.75) !important;
        backdrop-filter: blur(20px) !important;
      }

      /* ── Control bar ── */
      #controls {
        background: rgba(4, 4, 16, 0.72) !important;
        backdrop-filter: blur(18px) !important;
        border-top: 1px solid rgba(99,102,241,0.12) !important;
      }

      /* ── All modal/overlay cards get glass treatment ── */
      .lp-concept-card,
      .lp-watch-step,
      .lp-fix-metric,
      .lp-iv-bubble,
      .lp-break-setup,
      .lp-interview-intro {
        backdrop-filter: blur(8px) !important;
      }

      /* ── Subtle star shimmer on panel borders ── */
      #learning-panel::before,
      #trace-panel::before {
        content: '';
        position: absolute;
        inset: 0;
        background: radial-gradient(ellipse at 20% 10%, rgba(99,102,241,0.04) 0%, transparent 60%);
        pointer-events: none;
        border-radius: inherit;
      }
    `;
    document.head.appendChild(style);
  }

  // ── Particle system ──────────────────────────────────────────

  #buildParticles() {
    const theme = this.#theme;
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.#particles = Array.from({ length: theme.dustCount }, () => ({
      x:          Math.random() * W,
      y:          Math.random() * H,
      r:          Math.random() * 1.4 + 0.25,
      vx:         (Math.random() - 0.5) * theme.speed * 0.25,
      vy:         (Math.random() - 0.5) * theme.speed * 0.25,
      opacity:    Math.random() * 0.55 + 0.15,
      twinkle:    Math.random() * Math.PI * 2,
      twinkleSpd: Math.random() * 0.018 + 0.004,
    }));
  }

  // ── Energy stream system ─────────────────────────────────────

  #buildStreams() {
    const theme = this.#theme;
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.#streams = Array.from({ length: theme.energyStreams }, () => ({
      x:        Math.random() * W,
      y:        Math.random() * H,
      angle:    Math.random() * Math.PI * 2,
      len:      Math.random() * 220 + 80,
      speed:    theme.speed * (Math.random() * 0.4 + 0.2),
      opacity:  Math.random() * 0.14 + 0.04,
      width:    Math.random() * 1.2 + 0.4,
      progress: Math.random(),
    }));
  }

  // ── Main render loop ─────────────────────────────────────────

  #loop() {
    requestAnimationFrame(() => this.#loop());
    this.#t += 0.007;
    this.#draw();
  }

  #draw() {
    const ctx   = this.#ctx;
    const W     = this.#canvas.width;
    const H     = this.#canvas.height;
    const theme = this.#theme;
    const t     = this.#t;

    ctx.clearRect(0, 0, W, H);

    // ── 1. Nebula clouds ─────────────────────────────────────────
    theme.nebulae.forEach((n, i) => {
      const pulse = theme.pulsing
        ? 1 + Math.sin(t * 1.2 + i * 1.3) * 0.08
        : 1 + Math.sin(t * 0.25 + i * 2.1) * 0.04;
      const driftX = Math.sin(t * 0.18 + i * 1.7) * 0.02;
      const driftY = Math.cos(t * 0.13 + i * 2.3) * 0.015;
      const cx = (n.cx + driftX) * W;
      const cy = (n.cy + driftY) * H;
      const rx = n.r * Math.min(W, H) * pulse;

      const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      grd.addColorStop(0,   this.#rgba(n.color, n.opacity));
      grd.addColorStop(0.45, this.#rgba(n.color, n.opacity * 0.45));
      grd.addColorStop(1,   'transparent');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);
    });

    // ── 2. Cosmic dust particles ──────────────────────────────────
    this.#particles.forEach(p => {
      p.twinkle += p.twinkleSpd;
      p.x += p.vx;
      p.y += p.vy;

      if (theme.turbulent) {
        p.vx += (Math.random() - 0.5) * 0.04;
        p.vy += (Math.random() - 0.5) * 0.04;
        p.vx = Math.max(-2, Math.min(2, p.vx));
        p.vy = Math.max(-2, Math.min(2, p.vy));
      }

      // Wrap edges
      if (p.x < 0) p.x = W; else if (p.x > W) p.x = 0;
      if (p.y < 0) p.y = H; else if (p.y > H) p.y = 0;

      const alpha = p.opacity * (0.55 + Math.sin(p.twinkle) * 0.45);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = this.#rgba(theme.dustColor, alpha);
      ctx.fill();
    });

    // ── 3. Energy streams ─────────────────────────────────────────
    this.#streams.forEach(s => {
      s.progress += s.speed * 0.0028;
      if (s.progress >= 1) {
        s.progress = 0;
        s.x        = Math.random() * W;
        s.y        = Math.random() * H;
        s.angle    = Math.random() * Math.PI * 2;
      }

      const ex  = s.x + Math.cos(s.angle) * s.len;
      const ey  = s.y + Math.sin(s.angle) * s.len;
      const grd = ctx.createLinearGradient(s.x, s.y, ex, ey);
      const head = Math.min(s.progress + 0.12, 1);
      grd.addColorStop(0,    'transparent');
      grd.addColorStop(Math.max(0, s.progress - 0.02), 'transparent');
      grd.addColorStop(s.progress, this.#rgba(theme.energyColor, s.opacity));
      grd.addColorStop(head,  this.#rgba(theme.energyColor, s.opacity * 0.25));
      grd.addColorStop(1,    'transparent');

      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = grd;
      ctx.lineWidth   = s.width;
      ctx.stroke();
    });

    // ── 4. Constellation lines (learn / interview themes) ─────────
    if (theme.constellation) {
      const pts = this.#particles.slice(0, 24);
      ctx.lineWidth = 0.5;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const a = pts[i], b = pts[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 130) {
            ctx.globalAlpha = (1 - d / 130) * 0.22;
            ctx.strokeStyle = theme.dustColor;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    // ── 5. Vignette ───────────────────────────────────────────────
    const vig = ctx.createRadialGradient(W/2, H/2, H * 0.28, W/2, H/2, H * 1.1);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  // ── Helpers ──────────────────────────────────────────────────

  #rgba(hex, alpha) {
    const r = parseInt(hex.slice(1,3), 16);
    const g = parseInt(hex.slice(3,5), 16);
    const b = parseInt(hex.slice(5,7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
}
