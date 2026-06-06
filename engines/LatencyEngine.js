/**
 * LatencyEngine — rolling latency distribution tracker.
 *
 * Maintains a ring buffer of the last 120 latency samples and computes
 * p50 / p95 / p99 percentiles + a histogram bucketed for display.
 *
 * Seeded with a realistic baseline distribution on construction so the
 * histogram is meaningful from the first page load.
 *
 * Emits:  latency:updated { p50, p95, p99, count, histogram, bucketLabels }
 * Records: driven by sim:complete + ambient ticker
 */

import { bus } from './EventBus.js';

export const BUCKET_EDGES  = [5, 10, 20, 50, 100, 200, 500];
export const BUCKET_LABELS = ['<5', '5–10', '10–20', '20–50', '50–100', '100–200', '200–500', '>500'];

const MAX_SAMPLES = 120;

export class LatencyEngine {
  #buf   = [];

  constructor() {
    this.#seed();

    // Record every completed simulation
    bus.on('sim:complete', ({ latencyMs }) => this.record(latencyMs));

    // Ambient background samples (model: ~83% hit rate at this system)
    setInterval(() => {
      const hit = Math.random() < 0.83;
      const ms  = hit
        ? 8  + Math.random() * 14          // 8–22 ms  (cache hit path)
        : 90 + Math.random() * 120;        // 90–210 ms (miss / DB path)
      this.record(ms);
    }, 2400);
  }

  record(ms) {
    this.#buf.push(ms);
    if (this.#buf.length > MAX_SAMPLES) this.#buf.shift();
    bus.emit('latency:updated', this.#stats());
  }

  get snapshot() { return this.#stats(); }

  // ── Private ──────────────────────────────────────────────────

  #stats() {
    const sorted = [...this.#buf].sort((a, b) => a - b);
    return {
      p50:          Math.round(this.#percentile(sorted, 50)),
      p95:          Math.round(this.#percentile(sorted, 95)),
      p99:          Math.round(this.#percentile(sorted, 99)),
      count:        sorted.length,
      histogram:    this.#histogram(sorted),
      bucketLabels: BUCKET_LABELS,
    };
  }

  #percentile(sorted, p) {
    if (!sorted.length) return 0;
    const idx = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
    return sorted[idx];
  }

  #histogram(sorted) {
    const counts = new Array(BUCKET_EDGES.length + 1).fill(0);
    sorted.forEach(v => {
      const i = BUCKET_EDGES.findIndex(e => v < e);
      counts[i === -1 ? BUCKET_EDGES.length : i]++;
    });
    return counts;
  }

  /** Seed 60 samples representing a healthy system baseline. */
  #seed() {
    for (let i = 0; i < 60; i++) {
      const hit = Math.random() < 0.82;
      this.#buf.push(hit ? 8 + Math.random() * 10 : 110 + Math.random() * 80);
    }
  }
}
