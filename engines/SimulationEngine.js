/**
 * SimulationEngine — owns all simulation logic.
 *
 * Responsibilities:
 *   - Scenario definitions (cache hit, cache miss, DB failure)
 *   - Sequence runner (chains packet hops)
 *   - Ambient background traffic (always-on, independent streams)
 *   - Auto mode timer
 *
 * Emits:
 *   sim:start    { scenario, label, color }
 *   sim:complete { scenario, latencyMs, latencyStr, latencyPct, cacheHit }
 *   sim:failure  { type }
 *   sim:automode { on }
 *
 * Depends on: ArchitectureEngine (node colors/flash), PacketRenderer (fire)
 */

import { bus } from './EventBus.js';

// ── Scenario data ─────────────────────────────────────────────────────────────
// Each step: from/to node ids, duration ms, packet color.
// flashNode/flashCol/flashInt → triggers ArchitectureEngine.flashNode on arrival.
// complete → payload emitted as sim:complete when the packet arrives.

const SCENARIOS = {
  hit: {
    label: '⚡ Cache Hit Path',
    color: '#00FFB3',
    steps: [
      { from: 'user',  to: 'cdn',   ms: 580, col: '#00E5FF' },
      { from: 'cdn',   to: 'lb',    ms: 480, col: '#00E5FF' },
      { from: 'lb',    to: 'api',   ms: 460, col: '#00E5FF' },
      { from: 'api',   to: 'cache', ms: 400, col: '#00FFB3', flashNode: 'cache', flashCol: '#00FFB3', flashInt: 2.5 },
      { from: 'cache', to: 'api',   ms: 320, col: '#00FFB3' },
      { from: 'api',   to: 'lb',    ms: 380, col: '#00FFB3' },
      { from: 'lb',    to: 'cdn',   ms: 380, col: '#00FFB3' },
      {
        from: 'cdn', to: 'user', ms: 480, col: '#00FFB3',
        complete: { scenario: 'hit', latencyMs: 12, latencyStr: '12ms', latencyPct: 8, cacheHit: true },
      },
    ],
  },
  miss: {
    label: '💾 Cache Miss — Full DB Round-trip',
    color: '#FFD166',
    steps: [
      { from: 'user',  to: 'cdn',   ms: 580, col: '#00E5FF' },
      { from: 'cdn',   to: 'lb',    ms: 480, col: '#00E5FF' },
      { from: 'lb',    to: 'api',   ms: 460, col: '#00E5FF' },
      { from: 'api',   to: 'cache', ms: 400, col: '#FFD166', flashNode: 'cache', flashCol: '#FFD166', flashInt: 1.8 },
      { from: 'cache', to: 'api',   ms: 320, col: '#FF8C00' },
      { from: 'api',   to: 'db',    ms: 700, col: '#FFD166', flashNode: 'db',    flashCol: '#22C55E', flashInt: 2.2, dbBound: true },
      { from: 'db',    to: 'api',   ms: 820, col: '#22C55E' },
      { from: 'api',   to: 'lb',    ms: 380, col: '#22C55E' },
      { from: 'lb',    to: 'cdn',   ms: 380, col: '#22C55E' },
      {
        from: 'cdn', to: 'user', ms: 480, col: '#22C55E',
        complete: { scenario: 'miss', latencyMs: 143, latencyStr: '143ms', latencyPct: 58, cacheHit: false },
      },
    ],
  },
};

// Ambient routes run slower and loop forever as background traffic
const AMBIENT_ROUTES = {
  hit: [
    { from: 'user',  to: 'cdn',   ms: 900  },
    { from: 'cdn',   to: 'lb',    ms: 740  },
    { from: 'lb',    to: 'api',   ms: 700  },
    { from: 'api',   to: 'cache', ms: 620  },
    { from: 'cache', to: 'api',   ms: 500  },
    { from: 'api',   to: 'lb',    ms: 570  },
    { from: 'lb',    to: 'cdn',   ms: 570  },
    { from: 'cdn',   to: 'user',  ms: 740  },
  ],
  miss: [
    { from: 'user',  to: 'cdn',   ms: 900  },
    { from: 'cdn',   to: 'lb',    ms: 740  },
    { from: 'lb',    to: 'api',   ms: 700  },
    { from: 'api',   to: 'cache', ms: 620  },
    { from: 'cache', to: 'api',   ms: 500  },
    { from: 'api',   to: 'db',    ms: 1100 },
    { from: 'db',    to: 'api',   ms: 1200 },
    { from: 'api',   to: 'lb',    ms: 570  },
    { from: 'lb',    to: 'cdn',   ms: 570  },
    { from: 'cdn',   to: 'user',  ms: 740  },
  ],
};

// ── Engine ────────────────────────────────────────────────────────────────────

export class SimulationEngine {
  #running   = false;
  #autoMode  = false;
  #autoTimer = null;
  #arch;
  #packets;
  #cap;

  constructor(architectureEngine, packetRenderer, capEngine = null) {
    this.#arch    = architectureEngine;
    this.#packets = packetRenderer;
    this.#cap     = capEngine;
  }

  get isRunning() { return this.#running; }
  get autoMode()  { return this.#autoMode; }

  // ── User-triggered scenarios ──────────────────────────────────

  run(scenarioName) {
    if (this.#running || !SCENARIOS[scenarioName]) return;
    const s = SCENARIOS[scenarioName];
    bus.emit('sim:start', { scenario: scenarioName, label: s.label, color: s.color });
    this.#runSeq(s.steps, 0);
  }

  triggerFailure() {
    if (this.#running) return;
    this.#running = true;
    bus.emit('sim:start', { scenario: 'dbfail', label: '⚠ Database Failure', color: '#FF5A5F' });

    const savedLightIntensity = this.#arch.getLight('db').intensity;
    this.#arch.setNodeColor('db', '#FF5A5F');
    this.#arch.getLight('db').intensity = 5;

    const steps = [
      { from: 'user', to: 'cdn', ms: 550, col: '#FF5A5F' },
      { from: 'cdn',  to: 'lb',  ms: 450, col: '#FF5A5F' },
      { from: 'lb',   to: 'api', ms: 420, col: '#FF5A5F' },
      {
        from: 'api', to: 'db', ms: 650, col: '#FF5A5F',
        onArrive: () => {
          bus.emit('sim:failure', { type: 'db' });
          setTimeout(() => {
            this.#arch.restoreNodeColor('db');
            this.#arch.getLight('db').intensity = savedLightIntensity;
            this.#running = false;
          }, 2000);
        },
      },
    ];

    this.#runRaw(steps, 0);
  }

  // ── Auto mode ─────────────────────────────────────────────────

  setAutoMode(on) {
    this.#autoMode = on;
    clearInterval(this.#autoTimer);
    if (on) {
      const tick = () => { if (!this.#running) this.run(Math.random() > 0.28 ? 'hit' : 'miss'); };
      tick();
      this.#autoTimer = setInterval(tick, 3800);
    }
    bus.emit('sim:automode', { on });
  }

  // ── Ambient traffic ───────────────────────────────────────────

  /** Launch three staggered background streams that loop forever. */
  startAmbient() {
    this.#ambientStream('hit',  400);
    this.#ambientStream('miss', 1800);
    this.#ambientStream('hit',  3200);
  }

  // ── Private ───────────────────────────────────────────────────

  /** Run a named-scenario step chain. Sets/clears this.#running. */
  #runSeq(steps, i) {
    if (i >= steps.length) { this.#running = false; return; }
    this.#running = true;
    const s = steps[i];

    // CAP check before DB-bound steps
    if (s.dbBound && this.#cap) {
      const access = this.#cap.checkDbAccess();
      if (access === 'reject') {
        bus.emit('sim:failure', { type: 'cap_reject' });
        this.#running = false;
        return;
      }
    }

    this.#packets.fire(s.from, s.to, s.ms, s.col,
      () => {
        if (s.flashNode) this.#arch.flashNode(s.flashNode, s.flashCol, s.flashInt);
        if (s.complete)  bus.emit('sim:complete', s.complete);
      },
      () => this.#runSeq(steps, i + 1),
    );
  }

  /** Run a raw step array (failure scenario — has onArrive callbacks, no complete). */
  #runRaw(steps, i) {
    if (i >= steps.length) return;
    const s = steps[i];
    this.#packets.fire(s.from, s.to, s.ms, s.col, s.onArrive ?? null,
      () => this.#runRaw(steps, i + 1),
    );
  }

  #ambientStream(routeKey, initialDelayMs) {
    const run = (key, idx) => {
      const route = AMBIENT_ROUTES[key];
      if (idx >= route.length) {
        setTimeout(() => run(Math.random() > 0.3 ? 'hit' : 'miss', 0),
          300 + Math.random() * 700);
        return;
      }
      const { from, to, ms } = route[idx];
      this.#packets.fireAmbient(from, to, ms, () => run(key, idx + 1));
    };
    setTimeout(() => run(routeKey, 0), initialDelayMs);
  }
}
