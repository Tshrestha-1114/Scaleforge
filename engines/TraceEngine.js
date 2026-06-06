/**
 * TraceEngine — distributed request trace recorder.
 *
 * Every simulation completion produces a detailed trace object modeled on
 * real Jaeger / Zipkin span data. Each span represents one service-level
 * operation with a realistic offset and duration.
 *
 * The trace waterfall UI (ui/TracePanel.js) subscribes to trace:ready
 * and renders the span bars proportionally.
 *
 * Emits:  trace:ready { trace }
 * Listens: sim:complete, sim:failure
 */

import { bus } from './EventBus.js';

// ── Trace templates ─────────────────────────────────────────────────────────
// Each span: { id, label, service, duration (ms), offset (ms into request), color, tag }
// offset + duration of last span ≈ userLatencyMs (the perceived end-to-end time).

const TEMPLATES = {
  hit: {
    title:         'Cache Hit',
    scenario:      'hit',
    userLatencyMs: 12,
    spans: [
      { id: 'dns',       label: 'DNS Resolution',       service: 'Browser',   offset: 0.0,   duration: 2.1,  color: '#6366f1', tag: null },
      { id: 'tls',       label: 'TLS 1.3 Handshake',    service: 'CDN Edge',  offset: 2.1,   duration: 3.4,  color: '#06b6d4', tag: null },
      { id: 'cdn',       label: 'CDN Cache Lookup',      service: 'CDN Edge',  offset: 5.5,   duration: 0.8,  color: '#06b6d4', tag: 'MISS → origin' },
      { id: 'lb',        label: 'LB Route Decision',     service: 'Load Bal.', offset: 6.3,   duration: 0.3,  color: '#7c3aed', tag: null },
      { id: 'api',       label: 'API Handler',           service: 'API',       offset: 6.6,   duration: 1.2,  color: '#a855f7', tag: null },
      { id: 'redis_get', label: 'Redis GET',             service: 'Cache',     offset: 7.8,   duration: 0.7,  color: '#00ffb3', tag: '⚡ HIT' },
      { id: 'serial',    label: 'JSON Serialization',    service: 'API',       offset: 8.5,   duration: 0.5,  color: '#a855f7', tag: null },
      { id: 'net',       label: 'Network Return',        service: 'CDN→User',  offset: 9.0,   duration: 3.0,  color: '#06b6d4', tag: null },
    ],
  },

  miss: {
    title:         'Cache Miss',
    scenario:      'miss',
    userLatencyMs: 143,
    spans: [
      { id: 'dns',       label: 'DNS Resolution',       service: 'Browser',   offset: 0.0,   duration: 2.1,  color: '#6366f1', tag: null },
      { id: 'tls',       label: 'TLS 1.3 Handshake',    service: 'CDN Edge',  offset: 2.1,   duration: 3.4,  color: '#06b6d4', tag: null },
      { id: 'cdn',       label: 'CDN Cache Lookup',      service: 'CDN Edge',  offset: 5.5,   duration: 0.8,  color: '#06b6d4', tag: 'MISS → origin' },
      { id: 'lb',        label: 'LB Route Decision',     service: 'Load Bal.', offset: 6.3,   duration: 0.3,  color: '#7c3aed', tag: null },
      { id: 'api',       label: 'API Handler',           service: 'API',       offset: 6.6,   duration: 1.2,  color: '#a855f7', tag: null },
      { id: 'redis_get', label: 'Redis GET',             service: 'Cache',     offset: 7.8,   duration: 0.7,  color: '#ffd166', tag: '✕ MISS' },
      { id: 'db_query',  label: 'PostgreSQL Query',      service: 'Database',  offset: 8.5,   duration: 95.0, color: '#22c55e', tag: '⚠ SLOW' },
      { id: 'db_net',    label: 'DB Network Return',     service: 'Database',  offset: 103.5, duration: 25.0, color: '#22c55e', tag: null },
      { id: 'cache_set', label: 'Redis SET (warm cache)',service: 'Cache',     offset: 128.5, duration: 5.0,  color: '#00ffb3', tag: 'write-back' },
      { id: 'serial',    label: 'JSON Serialization',    service: 'API',       offset: 133.5, duration: 0.5,  color: '#a855f7', tag: null },
      { id: 'net',       label: 'Network Return',        service: 'CDN→User',  offset: 134.0, duration: 9.0,  color: '#06b6d4', tag: null },
    ],
  },

  dbfail: {
    title:         'Database Failure',
    scenario:      'dbfail',
    userLatencyMs: null,           // timeout — no wall-clock end
    spans: [
      { id: 'dns',     label: 'DNS Resolution',        service: 'Browser',   offset: 0.0,  duration: 2.1,  color: '#6366f1', tag: null },
      { id: 'tls',     label: 'TLS 1.3 Handshake',     service: 'CDN Edge',  offset: 2.1,  duration: 3.4,  color: '#06b6d4', tag: null },
      { id: 'cdn',     label: 'CDN Cache Lookup',       service: 'CDN Edge',  offset: 5.5,  duration: 0.8,  color: '#06b6d4', tag: 'MISS' },
      { id: 'lb',      label: 'LB Route Decision',      service: 'Load Bal.', offset: 6.3,  duration: 0.3,  color: '#7c3aed', tag: null },
      { id: 'api',     label: 'API Handler',            service: 'API',       offset: 6.6,  duration: 1.2,  color: '#a855f7', tag: null },
      { id: 'db_fail', label: 'DB Connection Refused',  service: 'Database',  offset: 7.8,  duration: null, color: '#ff5a5f', tag: '✕ TIMEOUT' },
    ],
  },
};

// ── Engine ────────────────────────────────────────────────────────────────────

export class TraceEngine {
  #latest  = null;
  #history = [];

  constructor() {
    bus.on('sim:complete', ({ scenario }) => this.#record(scenario));
    bus.on('sim:failure',  ()            => this.#record('dbfail'));
  }

  get latest() { return this.#latest; }

  #record(scenario) {
    const tpl = TEMPLATES[scenario];
    if (!tpl) return;

    const trace = {
      ...tpl,
      id:        Date.now().toString(36),
      timestamp: Date.now(),
    };

    this.#latest = trace;
    this.#history.unshift(trace);
    if (this.#history.length > 12) this.#history.pop();

    bus.emit('trace:ready', { trace });
  }
}
