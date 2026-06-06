/**
 * EventBus — singleton pub/sub backbone.
 *
 * All engines communicate through events instead of holding direct
 * references to each other. This makes each engine independently
 * testable and keeps the dependency graph acyclic.
 *
 * Event catalogue (source of truth):
 *   node:selected       { id }
 *   sim:start           { scenario, label, color }
 *   sim:complete        { scenario, latencyMs, latencyStr, latencyPct, cacheHit }
 *   sim:failure         { type }
 *   sim:automode        { on }
 *   metrics:updated     { requests, latencyStr, latencyPct, latencyColor, latencyClass,
 *                         cacheHitRate, throughput, healthy }
 *   atlas:insight       { text, trigger }
 */

class EventBus {
  #listeners = new Map();

  /** Subscribe. Returns an unsubscribe function. */
  on(event, fn) {
    if (!this.#listeners.has(event)) this.#listeners.set(event, new Set());
    this.#listeners.get(event).add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    this.#listeners.get(event)?.delete(fn);
  }

  /** Subscribe for exactly one firing, then auto-unsubscribe. */
  once(event, fn) {
    const wrap = data => { fn(data); this.off(event, wrap); };
    this.on(event, wrap);
  }

  emit(event, data) {
    this.#listeners.get(event)?.forEach(fn => fn(data));
  }
}

export const bus = new EventBus();
