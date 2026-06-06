/**
 * IncidentEngine — scripted multi-stage incident cascades.
 *
 * Each incident is a sequence of timed stages. Every stage fires:
 *   - Visual effects on 3D nodes (color, flash)
 *   - A log entry visible to the learner (symptom language, not cause language)
 *   - A metrics mutation (latency spike, hit rate drop, etc.)
 *
 * At the final stage the engine emits incident:diagnosis with a multiple-choice
 * root-cause question. After the learner answers, incident:debrief fires.
 *
 * Emits:
 *   incident:start     { incident }
 *   incident:stage     { incidentId, stageIndex, stage }
 *   incident:diagnosis { incidentId, question, options, correctIndex }
 *   incident:answer    { incidentId, chosen, correct }
 *   incident:debrief   { incidentId, debrief }
 *   incident:complete  { incidentId }
 *   incident:aborted   { incidentId }
 */

import { bus } from './EventBus.js';

// ── Incident definitions ──────────────────────────────────────────────────────
//
// stage fields:
//   delayMs      — time after incident start before this stage fires
//   title        — short label for the incident log (what the learner sees)
//   symptom      — observable metric change, phrased as an operator would see it
//   internalNote — the real cause (only shown in debrief)
//   severity     — 'warn' | 'error' | 'critical'
//   nodeEffects  — [{ id, color, flash, intensity }]
//   metrics      — partial patch applied to MetricsEngine-style state keys

export const INCIDENTS = [
  // ─────────────────────────────────────────────────────────────────────────
  {
    id:       'cache_stampede',
    title:    'Cache Stampede',
    subtitle: 'Redis OOM kill → thundering herd → total DB overload',
    icon:     '⚡',
    severity: 'P1',
    severityColor: '#FF5A5F',
    durationMs: 28000,
    summary: 'At 02:14 UTC, the Redis instance was killed by the OOM killer after memory usage hit 100%. Every in-flight request simultaneously missed the now-empty cache and hit the database directly — a thundering herd.',

    stages: [
      {
        delayMs: 0,
        title:   'Redis process killed by OOM killer',
        symptom: 'Cache hit rate drops from 83% → 0% instantly. No Redis errors yet — connections timeout silently.',
        internalNote: 'The OS killed Redis because it exceeded the memory limit. The cache is now completely cold.',
        severity: 'warn',
        nodeEffects: [{ id: 'cache', color: '#FFD166', flash: true, intensity: 3.0 }],
        metrics: { cacheHitRate: 0, latencyStr: '89ms', latencyPct: 44, latencyColor: '#FFD166', latencyClass: 'yellow' },
      },
      {
        delayMs: 4000,
        title:   'All requests falling through to database',
        symptom: 'DB query rate spikes 10x. p99 latency climbs to 340ms. DB CPU at 78%.',
        internalNote: 'Thundering herd: every request that was previously served from cache now hits the DB simultaneously. The DB was sized for 10% of this read volume.',
        severity: 'error',
        nodeEffects: [
          { id: 'cache', color: '#FF5A5F', flash: true, intensity: 4.0 },
          { id: 'db',    color: '#FFD166', flash: true, intensity: 3.5 },
        ],
        metrics: { cacheHitRate: 0, latencyStr: '340ms', latencyPct: 68, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 210 },
      },
      {
        delayMs: 10000,
        title:   'Database connection pool exhausted',
        symptom: 'API servers returning 503s. DB connection wait queue at 100%. p99 > 2,000ms.',
        internalNote: 'The DB has a max_connections limit of 100. With 10x normal query rate, every connection is held open waiting for slow queries. New connections queue, then time out.',
        severity: 'critical',
        nodeEffects: [
          { id: 'db',  color: '#FF5A5F', flash: true, intensity: 6.0 },
          { id: 'api', color: '#FFD166', flash: true, intensity: 3.0 },
        ],
        metrics: { cacheHitRate: 0, latencyStr: '2,100ms', latencyPct: 95, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 55, healthy: false },
      },
      {
        delayMs: 18000,
        title:   'Database refusing new connections',
        symptom: 'Error rate 100%. All users see 500 errors. DB CPU at 100%, I/O saturated.',
        internalNote: 'The DB is now fully overloaded. It is spending more CPU on connection management than query execution. The entire service is down.',
        severity: 'critical',
        nodeEffects: [
          { id: 'db',  color: '#FF0000', flash: true, intensity: 8.0 },
          { id: 'api', color: '#FF5A5F', flash: true, intensity: 5.0 },
          { id: 'lb',  color: '#FFD166', flash: true, intensity: 3.0 },
        ],
        metrics: { cacheHitRate: 0, latencyStr: 'TIMEOUT', latencyPct: 100, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 0, healthy: false },
      },
    ],

    diagnosis: {
      question: 'The system is fully down. What is the root cause of this outage?',
      options: [
        'The database ran out of disk space',
        'A thundering herd caused by a cold cache after Redis was OOM-killed',
        'The load balancer stopped routing traffic',
        'A bad deployment overwrote the Redis connection config',
      ],
      correctIndex: 1,
    },

    debrief: {
      rootCause: 'Redis was killed by the OS OOM killer after exceeding its memory limit. Every cached key was lost simultaneously. All requests — previously served from cache at <1ms — fell through to the database at once. The DB, sized for 10% of this read volume, collapsed under the load.',
      cascade: [
        { label: 'Redis OOM kill',           detail: 'Memory limit hit → OS kills process → cache cold' },
        { label: 'Thundering herd',           detail: '100% of reads hit DB simultaneously instead of <10%' },
        { label: 'DB connection exhaustion',  detail: 'max_connections=100 hit → new requests queue → timeout' },
        { label: 'Total service outage',      detail: 'DB CPU saturated on connection overhead, not queries' },
      ],
      mitigations: [
        { label: 'Cache warming',        detail: 'On Redis restart, pre-populate the top 10% of keys from DB before serving traffic.' },
        { label: 'Request coalescing',   detail: 'Collapse duplicate in-flight cache misses for the same key into one DB query (dogpile lock).' },
        { label: 'Circuit breaker',      detail: 'When cache miss rate exceeds 50%, throttle incoming traffic to protect the DB.' },
        { label: 'Redis memory policy',  detail: 'Set maxmemory-policy=allkeys-lru so Redis evicts LRU keys gracefully instead of getting OOM-killed.' },
        { label: 'DB connection pooling', detail: 'PgBouncer limits DB connections to max_connections; API servers queue at the pooler, not the DB.' },
      ],
      lessonsLearned: 'The thundering herd is the hidden danger of caching. Your cache does not just speed up reads — it protects your database from its own traffic. When the cache disappears, you discover your DB was never actually sized for your real read volume.',
    },
  },

  // ─────────────────────────────────────────────────────────────────────────
  {
    id:       'traffic_spike',
    title:    'Traffic Spike Cascade',
    subtitle: 'Viral content → cold cache death spiral → replica lag',
    icon:     '📈',
    severity: 'P2',
    severityColor: '#FFD166',
    durationMs: 32000,
    summary: 'A piece of content went viral at 14:30 UTC, driving 10x normal traffic within 90 seconds. The system had no auto-scaling policy. What followed was a cascade of four compounding failures.',

    stages: [
      {
        delayMs: 0,
        title:   'Traffic 10x above baseline',
        symptom: 'Request rate: 500 → 5,000 req/s. LB CPU at 95%. API response times climbing.',
        internalNote: 'A viral tweet linked directly to a resource. Traffic spiked from baseline in under 2 minutes.',
        severity: 'warn',
        nodeEffects: [
          { id: 'cdn', color: '#FFD166', flash: true, intensity: 3.0 },
          { id: 'lb',  color: '#FFD166', flash: true, intensity: 3.0 },
        ],
        metrics: { latencyStr: '180ms', latencyPct: 56, latencyColor: '#FFD166', latencyClass: 'yellow', throughput: 890, cacheHitRate: 71 },
      },
      {
        delayMs: 7000,
        title:   'API instances at CPU limit — queue building',
        symptom: 'API CPU 100%. Request queue depth: 12,000. p95 latency: 800ms.',
        internalNote: 'No auto-scaling. The fixed fleet of API instances cannot absorb the spike. The LB queues requests that overflow the connection limit.',
        severity: 'error',
        nodeEffects: [
          { id: 'api', color: '#FFD166', flash: true, intensity: 4.0 },
          { id: 'lb',  color: '#FF5A5F', flash: true, intensity: 4.0 },
        ],
        metrics: { latencyStr: '800ms', latencyPct: 78, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 490, cacheHitRate: 58 },
      },
      {
        delayMs: 15000,
        title:   'Cache eviction storm — hit rate collapsing',
        symptom: 'Cache hit rate: 58% → 21%. Memory pressure causing LRU evictions of hot keys.',
        internalNote: 'The viral content is new — it was never cached. Meanwhile, the traffic spike is causing the Redis LRU to evict previously-cached hot keys to make room. The cache is now actively getting worse.',
        severity: 'critical',
        nodeEffects: [
          { id: 'cache', color: '#FF5A5F', flash: true, intensity: 5.0 },
          { id: 'db',    color: '#FFD166', flash: true, intensity: 3.5 },
        ],
        metrics: { latencyStr: '1,400ms', latencyPct: 88, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 280, cacheHitRate: 21 },
      },
      {
        delayMs: 23000,
        title:   'Read replicas lagging — serving stale data',
        symptom: 'DB replica lag: 47 seconds. Users seeing data from 47s ago. Some reads failing.',
        internalNote: 'With cache hit rate at 21%, the DB read replicas are receiving far more queries than they were provisioned for. Replication lag grows as replicas fall behind the write stream.',
        severity: 'critical',
        nodeEffects: [
          { id: 'db',    color: '#FF5A5F', flash: true, intensity: 6.0 },
          { id: 'cache', color: '#FF5A5F', flash: true, intensity: 4.0 },
          { id: 'api',   color: '#FF5A5F', flash: true, intensity: 4.0 },
        ],
        metrics: { latencyStr: '2,800ms', latencyPct: 98, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 95, cacheHitRate: 14, healthy: false },
      },
    ],

    diagnosis: {
      question: 'Four compounding failures degraded the system. Which failure triggered the death spiral?',
      options: [
        'The load balancer ran out of IP connections',
        'A cache eviction storm caused by LRU pressure from new content with no TTL strategy',
        'The database primary ran out of disk space',
        'Auto-scaling launched too many instances and caused a resource contention issue',
      ],
      correctIndex: 1,
    },

    debrief: {
      rootCause: 'No auto-scaling + no cache strategy for viral content. The system was sized for baseline traffic, not peak. The cache made it worse: viral content (never cached) competed with hot cached keys for memory, causing LRU evictions that degraded the cache hit rate precisely when the DB needed protection most.',
      cascade: [
        { label: '10x traffic spike',       detail: 'No auto-scaling → API fleet immediately at capacity' },
        { label: 'Request queue buildup',   detail: 'LB queuing > API capacity → p95 climbs to 800ms' },
        { label: 'Cache eviction storm',    detail: 'New viral content fills cache → evicts hot keys → hit rate 58%→21%' },
        { label: 'Replica lag spiral',      detail: 'DB reads 5x above replica capacity → 47s lag → stale reads' },
      ],
      mitigations: [
        { label: 'Auto-scaling policy',       detail: 'Scale API instances on queue depth, not CPU. CPU lags behind; queue depth is immediate.' },
        { label: 'Cache reservation',         detail: 'Reserve 20% of Redis memory for "burst" keys. Viral content gets a dedicated LRU pool.' },
        { label: 'CDN caching for popular content', detail: 'Viral content should be cached at the CDN edge, never reaching the origin.' },
        { label: 'Read replica auto-scaling', detail: 'Add read replicas dynamically when replica lag exceeds 5 seconds.' },
        { label: 'Rate limiting',             detail: 'Apply per-user rate limits at the CDN/LB layer to cap the blast radius of any viral event.' },
      ],
      lessonsLearned: 'Viral traffic is qualitatively different from baseline traffic — it is concentrated on content that your cache has never seen. Design for the access pattern, not just the volume. The worst outcome is a cache that actively degrades under the spike it was supposed to absorb.',
    },
  },

  // ─────────────────────────────────────────────────────────────────────────
  {
    id:       'bad_deploy',
    title:    'Bad Deploy Rollout',
    subtitle: 'Silent canary errors → retry storm → fleet collapse',
    icon:     '🚢',
    severity: 'P1',
    severityColor: '#FF5A5F',
    durationMs: 30000,
    summary: 'A new API version was deployed via rolling update at 19:45 UTC. The new version had a subtle N+1 query bug that only manifested under real traffic. No automated rollback trigger was configured.',

    stages: [
      {
        delayMs: 0,
        title:   'Deploy starts — 5% of traffic on new version',
        symptom: 'Error rate on new instances: 1.8%. Within normal noise floor. Monitoring did not alert.',
        internalNote: 'The new API version has an N+1 query bug in a code path that is only hit in production with real user data. The bug fires a separate DB query for each item in a list response.',
        severity: 'warn',
        nodeEffects: [{ id: 'api', color: '#FFD166', flash: false, intensity: 2.0 }],
        metrics: { latencyStr: '67ms', latencyPct: 33, latencyColor: '#FFD166', latencyClass: 'yellow' },
      },
      {
        delayMs: 6000,
        title:   'Rolling deploy reaches 50% of fleet',
        symptom: 'Error rate climbs to 8.4%. p99: 420ms. First PagerDuty alert fires.',
        internalNote: 'The deploy continued rolling because no automated error-rate gate was configured. By the time the alert fired, half the fleet was on the bad version.',
        severity: 'error',
        nodeEffects: [
          { id: 'api', color: '#FF5A5F', flash: true, intensity: 4.0 },
          { id: 'db',  color: '#FFD166', flash: true, intensity: 3.0 },
        ],
        metrics: { latencyStr: '420ms', latencyPct: 72, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 430, cacheHitRate: 74 },
      },
      {
        delayMs: 13000,
        title:   'Client retry storm begins',
        symptom: 'Request rate: 500 → 1,800 req/s. Clients retrying failed requests without backoff.',
        internalNote: 'Mobile clients have an aggressive retry policy: retry immediately on any 5xx error, up to 3 times. 8% error rate × 3 retries = effective 24% traffic amplification. The good instances are now receiving retry traffic from the bad instances\' failures.',
        severity: 'critical',
        nodeEffects: [
          { id: 'api', color: '#FF5A5F', flash: true, intensity: 6.0 },
          { id: 'lb',  color: '#FF5A5F', flash: true, intensity: 5.0 },
          { id: 'db',  color: '#FF5A5F', flash: true, intensity: 5.0 },
        ],
        metrics: { latencyStr: '1,100ms', latencyPct: 88, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 210, cacheHitRate: 61, healthy: false },
      },
      {
        delayMs: 21000,
        title:   'Good instances overwhelmed — full fleet degraded',
        symptom: 'Error rate: 94%. All instances failing. Engineer initiates rollback — ETA 8 minutes.',
        internalNote: 'The retry storm generated 3.6x normal traffic. Even the old "good" instances, which handle requests correctly, are now overloaded. The load balancer is routing to all instances regardless of health. The rollback started too late — it will take another 8 minutes.',
        severity: 'critical',
        nodeEffects: [
          { id: 'api', color: '#FF0000', flash: true, intensity: 8.0 },
          { id: 'lb',  color: '#FF5A5F', flash: true, intensity: 6.0 },
          { id: 'cdn', color: '#FFD166', flash: true, intensity: 3.0 },
          { id: 'db',  color: '#FF5A5F', flash: true, intensity: 5.0 },
        ],
        metrics: { latencyStr: 'TIMEOUT', latencyPct: 100, latencyColor: '#FF5A5F', latencyClass: 'red', throughput: 0, cacheHitRate: 42, healthy: false },
      },
    ],

    diagnosis: {
      question: 'The outage was caused by a chain of failures. What single control would have prevented it from reaching the "full fleet degraded" stage?',
      options: [
        'Deploying during off-peak hours instead of peak traffic',
        'An automated canary rollback gate that halts the deploy when error rate exceeds 2%',
        'Increasing the database connection pool size',
        'Disabling retries on the mobile client',
      ],
      correctIndex: 1,
    },

    debrief: {
      rootCause: 'A silent N+1 query bug in the new API version was not caught in staging because it only manifests with real production data patterns. The deploy had no automated rollback gate — it continued rolling despite rising error rates. Client retry amplification turned a partial failure into a complete outage.',
      cascade: [
        { label: 'N+1 query bug',           detail: 'New version fires one DB query per list item instead of one JOIN' },
        { label: 'No rollback gate',         detail: 'Deploy continues to 50% fleet despite 1.8% → 8.4% error rate' },
        { label: 'Retry storm',             detail: 'Clients retry immediately × 3 → 3.6x traffic amplification' },
        { label: 'Good instances saturated', detail: 'Healthy instances receive retry overflow → full fleet degraded' },
      ],
      mitigations: [
        { label: 'Automated canary gate',   detail: 'Halt deploy if error rate on new instances exceeds 2% for 60 seconds. Rollback automatically.' },
        { label: 'Shadow testing',          detail: 'Replay production traffic against the new version in a shadow environment before rollout.' },
        { label: 'Exponential backoff',     detail: 'Clients retry with jitter: 1s, 2s, 4s max. Prevents retry storm from amplifying a partial failure.' },
        { label: 'Circuit breaker at LB',   detail: 'LB stops routing to instances with >5% error rate. Bad instances cannot contaminate the fleet.' },
        { label: 'Query analysis in CI',    detail: 'EXPLAIN ANALYZE every new DB query in CI. Flag N+1 patterns before they reach production.' },
      ],
      lessonsLearned: 'A deploy is not safe until it has been validated with real production traffic — staging cannot reproduce all failure modes. The most dangerous bugs are the silent ones: low initial error rates that do not trigger alerts until the blast radius has already grown beyond containment.',
    },
  },
];

// ── Engine ────────────────────────────────────────────────────────────────────

export class IncidentEngine {
  #arch;
  #active      = null;
  #timers      = [];

  constructor(architectureEngine) {
    this.#arch = architectureEngine;
  }

  get incidents() { return INCIDENTS; }
  get active()    { return this.#active; }

  run(incidentId) {
    if (this.#active) this.abort();

    const incident = INCIDENTS.find(i => i.id === incidentId);
    if (!incident) return;

    this.#active = incidentId;
    bus.emit('incident:start', { incident });

    incident.stages.forEach((stage, index) => {
      const t = setTimeout(() => {
        // Patch metrics
        if (stage.metrics) {
          bus.emit('incident:metrics_patch', { patch: stage.metrics });
        }

        // Visual node effects
        if (stage.nodeEffects) {
          stage.nodeEffects.forEach(({ id, color, flash, intensity }) => {
            this.#arch.setNodeColor(id, color);
            if (flash) this.#arch.flashNode(id, color, intensity ?? 3.0);
          });
        }

        bus.emit('incident:stage', { incidentId, stageIndex: index, stage });
      }, stage.delayMs);

      this.#timers.push(t);
    });

    // After last stage, emit diagnosis
    const lastDelay = incident.stages.at(-1).delayMs + 3000;
    const diagT = setTimeout(() => {
      bus.emit('incident:diagnosis', {
        incidentId,
        ...incident.diagnosis,
      });
    }, lastDelay);
    this.#timers.push(diagT);
  }

  answer(incidentId, chosenIndex) {
    const incident = INCIDENTS.find(i => i.id === incidentId);
    if (!incident) return;

    const correct = chosenIndex === incident.diagnosis.correctIndex;
    bus.emit('incident:answer', { incidentId, chosen: chosenIndex, correct });

    setTimeout(() => {
      bus.emit('incident:debrief', { incidentId, debrief: incident.debrief });
    }, 800);
  }

  abort() {
    if (!this.#active) return;
    const id = this.#active;
    this.#timers.forEach(clearTimeout);
    this.#timers = [];

    // Restore all nodes
    ['user','cdn','lb','api','cache','db'].forEach(n => {
      try { this.#arch.restoreNodeColor(n); } catch {}
    });

    bus.emit('incident:aborted', { incidentId: id });
    this.#active = null;
  }

  complete(incidentId) {
    this.#timers.forEach(clearTimeout);
    this.#timers = [];

    ['user','cdn','lb','api','cache','db'].forEach(n => {
      try { this.#arch.restoreNodeColor(n); } catch {}
    });

    bus.emit('incident:complete', { incidentId });
    this.#active = null;
  }
}
