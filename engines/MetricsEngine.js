/**
 * MetricsEngine — single source of truth for all system metrics.
 *
 * Listens to simulation events, updates internal state, and emits
 * metrics:updated so the UI layer can repaint the dashboard without
 * knowing anything about simulations.
 *
 * Emits:   metrics:updated { requests, latencyStr, latencyPct, latencyColor,
 *                            latencyClass, cacheHitRate, throughput, healthy }
 * Listens: sim:complete, sim:failure
 */

import { bus } from './EventBus.js';

export class MetricsEngine {
  #state = {
    requests:     1245,
    latencyStr:   '43ms',
    latencyPct:   22,
    latencyColor: '#FFD166',
    latencyClass: 'yellow',
    cacheHitRate: 82,
    throughput:   560,
    healthy:      true,
    p50: null, p95: null, p99: null,
  };

  constructor() {
    bus.on('sim:complete', ({ latencyMs }) => {
      this.#patch({
        requests:     this.#state.requests + 1,
        latencyStr:   `${Math.round(latencyMs)}ms`,
        latencyPct:   Math.min(100, Math.round((latencyMs / 500) * 100)),
        latencyColor: latencyMs < 50  ? '#00FFB3' : latencyMs < 200 ? '#FFD166' : '#FF5A5F',
        latencyClass: latencyMs < 50  ? 'green'   : latencyMs < 200 ? 'yellow'  : 'red',
        healthy: true,
      });
    });

    bus.on('latency:updated', ({ p50, p95, p99 }) => {
      this.#patch({ p50, p95, p99 });
    });

    bus.on('sim:failure', () => {
      this.#patch({ latencyStr: 'TIMEOUT', latencyPct: 100, latencyColor: '#FF5A5F', latencyClass: 'red', healthy: false });
      // Auto-recover after 3 s
      setTimeout(() => this.#patch({ latencyStr: '43ms', latencyPct: 22, latencyColor: '#FFD166', latencyClass: 'yellow', healthy: true }), 3000);
    });

    // Ambient ticker — keeps numbers live between simulations
    setInterval(() => {
      if (!this.#state.healthy) return;
      this.#patch({
        requests:     this.#state.requests + Math.floor(Math.random() * 12) + 2,
        throughput:   495 + Math.floor(Math.random() * 120),
        cacheHitRate: 77  + Math.floor(Math.random() * 10),
      });
    }, 1800);
  }

  get state() { return { ...this.#state }; }

  #patch(partial) {
    Object.assign(this.#state, partial);
    bus.emit('metrics:updated', this.state);
  }
}
