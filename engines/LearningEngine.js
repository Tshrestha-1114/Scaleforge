/**
 * LearningEngine — manages learning module state and progression.
 *
 * One module = 6 ordered stages: learn → watch → break → fix → interview → score
 * Progress is persisted to localStorage so learners can resume.
 *
 * Each module is self-contained content config. Adding a new module
 * (CDN, Load Balancing, etc.) requires only a new entry in MODULES —
 * no changes to engine or UI logic.
 *
 * Emits:
 *   learning:module_opened   { module }
 *   learning:stage_changed   { moduleId, stage, stageIndex }
 *   learning:fix_applied     { moduleId, mitigation, allApplied }
 *   learning:module_complete { moduleId, score }
 *
 * Called from LearningPanel (UI layer only).
 */

import { bus } from './EventBus.js';

const STORAGE_KEY = 'rj_learning_v1';

// Ordered unlock chain — completing each module unlocks the next
export const MODULE_CHAIN = [
  'caching',
  'cdn',
  'load_balancing',
  'databases',
  'distributed_systems',
  'scalability',
];

// ── Stage types ───────────────────────────────────────────────────────────────
// learn      — prose + concept cards
// watch      — guided auto-simulation with annotations
// break      — incident fires, learner observes
// fix        — apply mitigations interactively
// interview  — component challenge with atlas follow-up
// score      — completion summary

// ── Module definitions ────────────────────────────────────────────────────────

export const MODULES = [
  // ──────────────────────────────────────────────────────────────────────────
  {
    id:          'caching',
    title:       'Caching',
    subtitle:    'The single highest-leverage component in any architecture',
    icon:        '⚡',
    color:       '#00FFB3',
    available:   true,
    estimateMin: 15,

    concepts: ['Cache Hit', 'Cache Miss', 'TTL', 'Cache Invalidation', 'Thundering Herd', 'Eviction Policy'],

    stages: [
      // ── Stage 0: Learn ─────────────────────────────────────────────────
      {
        id:    'learn',
        type:  'learn',
        title: 'Why Caching Exists',
        icon:  '📖',

        sections: [
          {
            heading: 'The Fundamental Problem',
            body: `Reading a value from RAM takes ~100 nanoseconds. Reading the same value from PostgreSQL takes ~10 milliseconds. That's 100,000× slower — not because the database is poorly written, but because it has to fetch from disk, execute a query plan, and traverse indexes.

Caching exists because the fastest way to answer a question is to remember the last answer.`,
          },
          {
            heading: 'What Is a Cache?',
            body: `A cache sits between your expensive data source (the database) and your readers (the API). It stores results in fast memory (RAM). When the same question is asked again, you return the stored result instead of re-executing the expensive operation.

Redis is the most common cache in production systems. It stores key-value pairs in RAM with reads in under 1ms.`,
          },
          {
            heading: 'The Four Core Concepts',
            cards: [
              {
                term:    'Cache Hit',
                color:   '#00FFB3',
                detail:  'The requested key is in the cache. Return immediately — no DB query.',
                example: 'GET /user/42 → cache["user:42"] → ✓ HIT → return in <1ms',
              },
              {
                term:    'Cache Miss',
                color:   '#FFD166',
                detail:  'The key is not in the cache. Fetch from DB, store it, then return.',
                example: 'GET /user/99 → cache["user:99"] → ✗ MISS → DB query → cache.set() → return in 95ms',
              },
              {
                term:    'TTL (Time To Live)',
                color:   '#A855F7',
                detail:  'How long a cache entry lives before it expires and is considered stale.',
                example: 'cache.set("user:42", data, TTL=300s) — entry expires after 5 minutes',
              },
              {
                term:    'Cache Invalidation',
                color:   '#00E5FF',
                detail:  'Actively removing a cache entry when the source data changes.',
                example: 'User updates profile → cache.delete("user:42") → next read is a miss but always fresh',
              },
            ],
          },
          {
            heading: 'The Tradeoffs',
            tradeoffs: [
              { positive: true,  text: 'Reduces latency: 1ms vs 100ms for the same data' },
              { positive: true,  text: 'Protects the database from read traffic — a cache absorbing 90% of reads means your DB serves 10%' },
              { positive: false, text: 'Can serve stale data if TTL is too long or invalidation is missed' },
              { positive: false, text: 'Cache invalidation is hard — "There are only two hard things in CS: cache invalidation and naming things" — Phil Karlton' },
              { positive: false, text: "If the cache goes cold suddenly, the database sees 100% of your traffic — traffic it was never sized to handle. This is the thundering herd." },
            ],
          },
          {
            heading: 'What Pro Engineers Know That Beginners Don\'t',
            body: `Beginners learn: Redis is fast.

Professionals know:
→ When Redis helps (hot read-heavy data with tolerable staleness)
→ When Redis hurts (write-heavy workloads, cache stampedes, memory pressure)
→ When Redis fails (OOM kill, network partition, eviction without warming)

The upcoming stages will show you all three.`,
          },
        ],
      },

      // ── Stage 1: Watch ─────────────────────────────────────────────────
      {
        id:    'watch',
        type:  'watch',
        title: 'See Caching in Action',
        icon:  '👁',

        steps: [
          {
            id:          'hit_intro',
            instruction: 'Watch a cache hit. A request travels from the user through CDN → LB → API, then Redis returns the result instantly.',
            highlight:   'cache',
            scenario:    'hit',
            annotation:  '⚡ Notice the total time: ~12ms. Redis answered in under 1ms. The database was never touched.',
            metric:      'p99: 12ms — this is what caching looks like when it\'s working',
          },
          {
            id:          'miss_intro',
            instruction: 'Now watch a cache miss. The cache returns nothing. The request must travel all the way to the database.',
            highlight:   'db',
            scenario:    'miss',
            annotation:  '✕ Notice the total time: ~143ms. The DB query alone took 95ms. 12× slower — for the exact same data.',
            metric:      'p99: 143ms — the hidden cost of a cold cache',
          },
          {
            id:          'miss_warmup',
            instruction: 'But something important just happened: after the cache miss, Redis stored the result. Watch the next request.',
            highlight:   'cache',
            scenario:    'hit',
            annotation:  '⚡ Same data — now a hit. This is cache warming. The first request pays the full cost; every subsequent request is free.',
            metric:      'This is why cache hit rate is one of the most important metrics you can track',
          },
        ],
      },

      // ── Stage 2: Break ─────────────────────────────────────────────────
      {
        id:    'break',
        type:  'break',
        title: 'Break It',
        icon:  '💥',

        scenarios: [
          {
            id:    'miss_storm',
            title: 'Scenario 1 of 3 — Cache Miss Storm',
            setup: 'An engineer deployed a config change at 2:14 AM. It accidentally set TTL=0 on all cache writes. Every key expires the instant it\'s written. The cache exists — it\'s just always empty.',
            observations: [
              { time: 0,    text: 'p99 latency: 12ms → 143ms. Database CPU: 8% → 71%.' },
              { time: 4000, text: 'Cache hit rate: 94% → 0%. Every request is a miss.' },
              { time: 8000, text: 'DB connection pool at 87%. New requests starting to queue.' },
            ],
            nodeEffects: [
              { time: 0,    id: 'cache', color: '#FF5A5F' },
              { time: 4000, id: 'db',    color: '#FF5A5F' },
            ],
            question: 'The database is overloaded, but the cache server is healthy. What is the most likely cause?',
            options: [
              { label: 'A) Database hardware failure',      correct: false },
              { label: 'B) All cache entries are expiring immediately (TTL=0)', correct: true  },
              { label: 'C) Traffic spike — 10× normal load', correct: false },
              { label: 'D) Redis ran out of memory',        correct: false },
            ],
            correctIndex: 1,
            reveal: 'TTL=0 means every key expires on write. The cache is bypassed on every read. With 94% of reads suddenly hitting the database, DB CPU spiked from 8% to 71%. The cache server looked healthy — no memory issues, no crashes. The bug was silent: a misconfiguration, not a failure.',
          },
          {
            id:    'redis_failure',
            title: 'Scenario 2 of 3 — Redis OOM Kill',
            setup: 'Redis memory limit was not configured. Over 6 hours, it consumed all 8GB of RAM. At 3:47 AM, the Linux OOM killer terminated the Redis process. All cached keys are gone.',
            observations: [
              { time: 0,    text: 'Cache hit rate: 89% → 0% instantly. Redis process: gone.' },
              { time: 3000, text: 'p99 latency: 14ms → 1,800ms. DB CPU: 12% → 95%.' },
              { time: 6000, text: 'DB connection pool saturated. Requests timing out after 5s.' },
              { time: 9000, text: 'Error rate: 0.1% → 34%. Thundering herd in full effect.' },
            ],
            nodeEffects: [
              { time: 0,    id: 'cache', color: '#444466' },
              { time: 3000, id: 'db',    color: '#FF5A5F' },
              { time: 6000, id: 'api',   color: '#FFD166' },
            ],
            question: 'The cache server disappeared. The API servers are still running. What happens next?',
            options: [
              { label: 'A) Requests fail immediately — APIs return 500', correct: false },
              { label: 'B) Every request falls through to the database simultaneously', correct: true  },
              { label: 'C) Traffic automatically routes to a backup cache', correct: false },
              { label: 'D) Response time stays the same — APIs handle it', correct: false },
            ],
            correctIndex: 1,
            reveal: 'This is the thundering herd. Every in-flight request that would have been a cache hit now hits the database at the same time. The database was sized to handle 10% of read traffic (the cache absorbed the other 90%). It cannot absorb 100% suddenly. Connection pools saturate, queries queue, timeouts cascade.',
          },
          {
            id:    'stale_data',
            title: 'Scenario 3 of 3 — Stale Data',
            setup: 'TTL is set to 86,400 seconds (24 hours). A user updates their profile at 9:00 AM. The cache still holds the old version. For the next 24 hours, every read returns yesterday\'s data.',
            observations: [
              { time: 0,    text: 'p99 latency: 11ms. Cache hit rate: 97%. Throughput: 580 r/s.' },
              { time: 3000, text: '→ Everything looks healthy. No alerts fired.' },
              { time: 6000, text: '→ Users are seeing their old username, old profile picture.' },
              { time: 9000, text: '→ The metrics say HEALTHY. The data says WRONG.' },
            ],
            nodeEffects: [
              { time: 0,    id: 'cache', color: '#FFD166' },
            ],
            question: 'Latency is excellent and cache hit rate is 97%. But users are reporting incorrect data. What\'s happening?',
            options: [
              { label: 'A) Database corruption — data is wrong at the source', correct: false },
              { label: 'B) The cache is serving stale data because TTL hasn\'t expired', correct: true  },
              { label: 'C) A network error is returning old responses', correct: false },
              { label: 'D) The API is using an old code version', correct: false },
            ],
            correctIndex: 1,
            reveal: 'This is the hardest failure mode to catch: the system is performing perfectly and the data is wrong. A 24-hour TTL means stale data can persist for a day. Good metrics don\'t mean correct data. This is why cache invalidation — actively deleting a key when the source data changes — is one of the hardest problems in computer science.',
          },
        ],
      },

      // ── Stage 3: Fix ───────────────────────────────────────────────────
      {
        id:    'fix',
        type:  'fix',
        title: 'Fix It',
        icon:  '🔧',

        intro: 'It\'s 4:02 AM. Redis was OOM-killed 15 minutes ago. The thundering herd is ongoing. p99 is at 1,800ms. You have four options. Choose carefully — wrong choices make this worse.',

        brokenMetrics: {
          latency:     '1,800ms',
          cacheHit:    '0%',
          throughput:  '62 r/s',
          errorRate:   '34%',
          latencyColor: '#FF5A5F',
          status:      'CRITICAL',
        },

        choices: [
          {
            id:    'a',
            label: 'A) Increase database connection pool size to 500',
            outcome: 'bad',
            effect: {
              latency:     '2,400ms',
              cacheHit:    '0%',
              throughput:  '41 r/s',
              errorRate:   '61%',
              status:      'CRITICAL',
              latencyColor: '#FF5A5F',
            },
            explanation: 'More connections made it worse. PostgreSQL\'s query planner degrades under extreme connection counts. Each connection uses 10MB of RAM. At 500 connections, Postgres itself ran low on memory. The bottleneck isn\'t connection count — it\'s that every request needs data that should be cached.',
          },
          {
            id:    'b',
            label: 'B) Restart Redis with maxmemory=4gb and maxmemory-policy=allkeys-lru',
            outcome: 'good',
            effect: {
              latency:     '18ms',
              cacheHit:    '76%',
              throughput:  '510 r/s',
              errorRate:   '0.2%',
              status:      'RECOVERING',
              latencyColor: '#00FFB3',
            },
            explanation: 'Correct. Restarting Redis brings the cache back online. Cache warming begins immediately as requests fill it. After a few minutes, 76% of reads are cache hits again. The database load dropped from 95% CPU to 22%. The maxmemory limit prevents another OOM kill. allkeys-lru means Redis evicts cold keys instead of crashing when memory fills.',
          },
          {
            id:    'c',
            label: 'C) Scale up the database to a larger instance',
            outcome: 'partial',
            effect: {
              latency:     '890ms',
              cacheHit:    '0%',
              throughput:  '130 r/s',
              errorRate:   '8%',
              status:      'DEGRADED',
              latencyColor: '#FFD166',
            },
            explanation: 'Partially helped — more CPU reduced timeouts. But this is the wrong abstraction. You\'re paying to permanently scale the database for a traffic pattern that only exists because the cache is gone. The cache will come back. The database bill won\'t go down. This buys time, but doesn\'t fix the problem.',
          },
          {
            id:    'd',
            label: 'D) Enable request coalescing — collapse duplicate in-flight requests',
            outcome: 'partial',
            effect: {
              latency:     '1,100ms',
              cacheHit:    '0%',
              throughput:  '95 r/s',
              errorRate:   '19%',
              status:      'DEGRADED',
              latencyColor: '#FFD166',
            },
            explanation: 'Smart idea, but insufficient alone. Request coalescing (also called "request deduplication") prevents 1,000 identical requests from each spawning a DB query — they share one. This reduced the DB load, but the cache is still gone. The right fix is to restore the cache. Coalescing is a good permanent addition, but not the emergency fix.',
          },
        ],
      },

      // ── Stage 4: Interview ─────────────────────────────────────────────
      {
        id:    'interview',
        type:  'interview',
        title: 'Interview: Caching',
        icon:  '🎓',

        intro: 'You\'re in a system design interview. Atlas is your interviewer. Answer in your own words — there are no multiple choice options. Atlas will push back, ask follow-ups, and give you partial credit for partial answers.',

        conversation: [
          {
            question: 'You just watched caching reduce latency from 143ms to 12ms. In your own words — why is Redis so much faster than a database?',
            keywords: ['memory', 'ram', 'disk', 'database', 'fast', 'store', 'avoid', 'query', 'index', 'nanosecond', 'millisecond', 'read'],
            responseGood: 'Exactly. Redis stores data in RAM — reads take ~100 nanoseconds. PostgreSQL reads from disk — even with indexes, that\'s ~10 milliseconds. 100,000× difference.',
            responseWeak: 'Think about where Redis stores data versus PostgreSQL. One uses RAM, one uses disk. How fast is RAM compared to disk access? Try again with that in mind.',
            pushBack: 'Interesting. Now flip it — if RAM is so much faster, why doesn\'t everyone just put everything in Redis and skip the database entirely?',
            pushBackKeywords: ['persist', 'durable', 'crash', 'restart', 'disk', 'loss', 'volatile', 'memory', 'size', 'expensive', 'cost', 'query', 'relation'],
            pushBackGood: 'Exactly. RAM is volatile — a Redis restart loses everything unless you configure persistence (RDB/AOF). RAM is also expensive and limited. A database gives you durability, complex queries, and terabytes of storage. Redis and Postgres aren\'t competitors — they solve different problems.',
            pushBackWeak: 'Think about what happens when a Redis server crashes. Also consider cost: a terabyte of RAM vs a terabyte of SSD. Would you store your entire user database in Redis?',
          },
          {
            question: 'You saw the thundering herd scenario — Redis goes down, DB gets hammered. What would you do to prevent that in a production system?',
            keywords: ['warm', 'warming', 'circuit breaker', 'replica', 'fallback', 'lru', 'eviction', 'limit', 'memory', 'restart', 'graceful', 'degrade', 'rate limit'],
            responseGood: 'Good instincts. Cache warming is crucial — pre-populate on restart before taking traffic. Circuit breakers prevent the thundering herd from reaching the DB.',
            responseWeak: 'Think about the moment Redis restarts. It\'s empty. 10,000 requests hit immediately. What mechanisms could slow or prevent all of them from reaching the database at once? Consider: what if Redis started filling before serving traffic?',
            pushBack: 'You mentioned circuit breakers. If the circuit breaker trips and starts rejecting requests — aren\'t you just trading a slow system for a broken one?',
            pushBackKeywords: ['trade', 'availability', 'degraded', 'partial', 'recover', 'survive', 'queue', 'retry', 'shed', 'load', 'better', 'timeout', 'fail fast'],
            pushBackGood: 'Right. A circuit breaker trades availability for survival. A 5-second outage while the DB recovers is better than a 10-minute cascading failure that takes down everything. The goal is graceful degradation — serve what you can, shed what you can\'t, recover quickly. "Fail fast" is more user-friendly than "fail slowly."',
            pushBackWeak: 'Consider the alternative: no circuit breaker. The DB is at 100% CPU. New requests keep arriving. Each new request makes it worse. How long until the DB completely stops responding? Is that better or worse than briefly rejecting some requests?',
          },
          {
            question: 'You set a TTL of 5 minutes for user profile data. A user updates their name. What does the system show for the next 5 minutes — and is that acceptable?',
            keywords: ['stale', 'old', 'wrong', 'invalidate', 'delete', 'update', 'write-through', 'consistency', 'tradeoff', 'acceptable', 'depends', 'use case', 'eventual'],
            responseGood: 'Correct — it depends on the use case. For social profiles, showing a 5-minute stale name is probably fine. For a bank balance, never. Proactive invalidation: cache.delete("user:42") on write means the next read is always fresh.',
            responseWeak: 'You\'re right that users see old data. But is that always a problem? Consider a social media profile versus a bank account balance — do they have the same freshness requirements? Also: besides waiting for TTL, is there any way to get fresh data sooner?',
            pushBack: 'What if traffic is so high that the moment you delete "user:42" from cache, 10,000 requests simultaneously try to re-populate it from the DB?',
            pushBackKeywords: ['lock', 'mutex', 'single', 'one', 'coalesce', 'deduplicate', 'queue', 'promise', 'stampede', 'barrier', 'semaphore'],
            pushBackGood: 'You\'re describing the cache stampede on invalidation — a variant of the thundering herd. The solution: a mutex/lock on cache population. Only one request rebuilds the cache entry; others wait and get the result. This is sometimes called "promise coalescing" or a "read-through lock." Some teams use a short stale-while-revalidate window instead — serve slightly stale data while one request refreshes in the background.',
            pushBackWeak: 'Imagine 10,000 simultaneous requests hitting your DB to rebuild one cache key. You\'ve solved the staleness problem but created a new stampede. Is there a way to let only one request hit the DB while the others wait?',
          },
          {
            question: 'Design the caching layer for a URL shortener. 1 billion redirects per day. Short URLs rarely change once created. Sketch the key decisions: what to cache, what TTL, what eviction policy, and how to handle URL deletion.',
            keywords: ['redis', 'cache', 'ttl', 'lru', 'lfu', 'delete', 'invalidate', 'key', 'slug', 'url', 'eviction', '24 hour', 'long', 'popular', 'hot', 'write'],
            responseGood: 'Strong answer. Short URLs are write-once, read-many — perfect for caching. LRU eviction keeps viral URLs warm. Proactive cache.delete(slug) on deletion prevents stale 301 redirects.',
            responseWeak: 'Good start. Think about: what TTL makes sense for URLs that almost never change? What eviction policy fits a workload where some URLs are viral (millions of hits) and most are rarely accessed? And what happens to your cache if a user deletes their short URL — will it still redirect?',
            pushBack: 'Your design has one Redis cluster. Traffic spikes 50× during a viral tweet. Redis can handle ~100k ops/sec. At 50× traffic that\'s 600k redirects/sec hitting one cache. What breaks first, and how do you fix it?',
            pushBackKeywords: ['shard', 'cluster', 'replica', 'read', 'partition', 'distribute', 'tier', 'local', 'in-process', 'memory', 'horizontal', 'scale'],
            pushBackGood: 'Exactly right. At that scale you need either Redis Cluster (horizontal sharding) or a two-tier cache: an in-process LRU cache in each API server holds the top 1,000 URLs with zero network hops, Redis handles the long tail. The in-process cache absorbs the viral spike with nanosecond reads. This is how Bitly and TinyURL operate at scale.',
            pushBackWeak: 'Think about what 600k ops/sec means for a single Redis node. What happens when you hit the limit? Can you add more Redis nodes? Can you add a layer in front of Redis that\'s even faster?',
          },
        ],
      },

      // ── Stage 5: Score ─────────────────────────────────────────────────
      {
        id:    'score',
        type:  'score',
        title: 'Module Complete',
        icon:  '🏆',

        quote: '"There are only two hard things in CS: cache invalidation and naming things." — Phil Karlton. You now understand why.',

        nextModule: {
          id:      'cdn',
          title:   'CDN',
          subtitle: 'Serve the world from the edge',
          locked:  true,
        },
      },
    ],
  },

  // ── CDN Module ────────────────────────────────────────────────────────────
  {
    id:          'cdn',
    title:       'CDN',
    subtitle:    'Serve the world from the edge — before the request reaches your servers',
    icon:        '🌐',
    color:       '#00E5FF',
    available:   true,
    estimateMin: 12,

    concepts: ['Edge Networks', 'Cache-Control', 'Geographic Routing', 'CDN vs Cache', 'Origin Offload', 'Cache Invalidation at Scale'],

    stages: [
      // ── Stage 0: Learn ──────────────────────────────────────────────────
      {
        id: 'learn', type: 'learn', title: 'Why CDNs Exist', icon: '📖',
        sections: [
          {
            heading: 'The Speed of Light Problem',
            body: `A request from Tokyo to a server in Virginia travels ~10,000km. At the speed of light that's ~67ms of latency — before any code runs, before any database query, before any logic. Physics sets a hard floor.

A CDN (Content Delivery Network) places copies of your content at edge nodes around the world. A Tokyo user hits a Tokyo edge node. Round-trip: 2ms instead of 134ms. You didn't make your code faster — you moved the content closer.`,
          },
          {
            heading: 'What a CDN Actually Does',
            body: `A CDN is a distributed network of servers (edge nodes) that cache and serve content from locations near users. When a request arrives at an edge node:

1. If the content is cached → return it instantly (edge hit)
2. If not → fetch from your origin server, cache it, return it

Your origin server only serves uncached (first) requests. A CDN with an 85% hit rate means your origin handles 15% of traffic.`,
          },
          {
            heading: 'The Four Core Concepts',
            cards: [
              {
                term:    'Edge Node',
                color:   '#00E5FF',
                detail:  'A CDN server placed geographically close to users. Major CDNs (Cloudflare, Fastly, Akamai) have 200+ edge locations worldwide.',
                example: 'User in Singapore → hits Singapore edge node (2ms) instead of US origin (180ms)',
              },
              {
                term:    'Cache-Control',
                color:   '#A855F7',
                detail:  'HTTP header your server sends to tell the CDN (and browser) how long to cache a response. The CDN will not re-fetch until TTL expires.',
                example: 'Cache-Control: public, max-age=86400 → CDN caches for 24 hours',
              },
              {
                term:    'Origin Offload',
                color:   '#00FFB3',
                detail:  'The % of requests answered by the CDN without touching your origin. At 90% offload, your origin handles 10× less traffic.',
                example: '1B daily requests × 90% offload = origin sees only 100M requests',
              },
              {
                term:    'Cache Invalidation',
                color:   '#FFD166',
                detail:  'Purging a cached file across all edge nodes before TTL expires. Necessary when you deploy new code or update content. Takes seconds globally on major CDNs.',
                example: 'Deploy new app.js → CDN.purge("/app.js") → all edge nodes fetch fresh copy',
              },
            ],
          },
          {
            heading: 'CDN vs Redis Cache — Different Problems',
            tradeoffs: [
              { positive: true,  text: 'CDN: reduces network latency (geography). Redis: reduces compute latency (database queries). You need both.' },
              { positive: true,  text: 'CDN serves static assets (JS, CSS, images, video) and cacheable API responses at the network edge' },
              { positive: true,  text: 'Redis sits inside your data center, between your API and database — CDN sits between your users and your entire infrastructure' },
              { positive: false, text: 'CDN cannot cache personalized responses (user-specific data) — those always reach your origin' },
              { positive: false, text: 'Stale content: if you deploy new code without purging, users get the old cached version until TTL expires' },
              { positive: false, text: 'Cache poisoning: a CDN caching a 500 error or bad response will serve that error to every user until purged' },
            ],
          },
          {
            heading: 'What You\'ll See at Scale',
            body: `Netflix serves 15% of global internet traffic. ~80% of that is delivered by CDN edge nodes — not Netflix servers. The origin only handles authentication, new content, and cache misses.

Cloudflare processes 45 million HTTP requests per second. Most never reach the origin at all.

A well-configured CDN is the highest-leverage infrastructure change a growing company can make. It costs less than a single server and eliminates an entire category of scaling problems.`,
          },
        ],
      },

      // ── Stage 1: Watch ──────────────────────────────────────────────────
      {
        id: 'watch', type: 'watch', title: 'See the Edge in Action', icon: '👁',
        steps: [
          {
            id:          'cdn_hit',
            instruction: 'Watch a CDN edge hit. The request travels only to the nearest CDN node — your origin server is never contacted.',
            highlight:   'cdn',
            scenario:    'hit',
            annotation:  '⚡ Total time: ~12ms. The CDN edge node answered from cache. Your API server, Redis, and PostgreSQL saw zero load.',
            metric:      'p99: 12ms — served from edge, 8,000km closer to the user than your origin',
          },
          {
            id:          'cdn_miss',
            instruction: 'Now watch a CDN miss. The content isn\'t at the edge yet — the request must travel all the way to your origin.',
            highlight:   'db',
            scenario:    'miss',
            annotation:  '✕ Total time: 143ms. The CDN fetched from origin, cached the response, and returned it. Every subsequent request for this content: 12ms.',
            metric:      'p99: 143ms — origin fetch. But now the CDN has it cached for all future users.',
          },
          {
            id:          'cdn_offload',
            instruction: 'After warming — watch what happens to origin load when the CDN absorbs traffic.',
            highlight:   'cdn',
            scenario:    'hit',
            annotation:  '⚡ Origin at 12% CPU. CDN serving 88% of requests from edge. This is origin offload — your infrastructure doing 10% of the work for the same user experience.',
            metric:      '88% offload rate — the origin is essentially idle for cached content',
          },
        ],
      },

      // ── Stage 2: Break ──────────────────────────────────────────────────
      {
        id: 'break', type: 'break', title: 'Break It', icon: '💥',
        scenarios: [
          {
            id:    'cache_poison',
            title: 'Scenario 1 of 3 — Cache Poisoning',
            setup: 'A bad deploy pushed an API endpoint that returned HTTP 500 with Cache-Control: public, max-age=3600. The CDN cached the error. Now every user gets a 500 for the next hour — even after the bug was fixed at the origin.',
            observations: [
              { time: 0,    text: 'Error rate: 0% → 94%. Origin fix deployed at T+00:00.' },
              { time: 4000, text: 'Error rate still 94% at T+02:00. Origin is returning 200 OK.' },
              { time: 8000, text: 'Users report the site is down. Origin logs show zero errors.' },
              { time: 11000, text: 'Support tickets: "Your site is broken." Engineering: "Origin is fine." Both are correct.' },
            ],
            nodeEffects: [
              { time: 0,    id: 'cdn',  color: '#FF5A5F' },
              { time: 4000, id: 'api',  color: '#22C55E' },
            ],
            question: 'The origin is healthy and returning 200 OK. Error rate is still 94%. What is serving the errors?',
            options: [
              { label: 'A) The database is still returning errors', correct: false },
              { label: 'B) The CDN cached the 500 error response and is serving it from edge', correct: true },
              { label: 'C) DNS is routing users to the wrong server', correct: false },
              { label: 'D) The load balancer is misconfigured', correct: false },
            ],
            correctIndex: 1,
            reveal: 'Cache poisoning. The CDN cached the 500 error (because the response included Cache-Control: public). Now 200+ edge nodes worldwide are serving that error to every user — regardless of what the origin does. The fix at origin did nothing because 94% of requests never reach the origin. You need to purge the CDN cache.',
          },
          {
            id:    'stale_deploy',
            title: 'Scenario 2 of 3 — Stale Deploy',
            setup: 'You deployed a new version of app.js that fixes a critical security vulnerability. Cache-Control was set to max-age=604800 (7 days). The CDN has the old file cached. Users are still running the vulnerable code.',
            observations: [
              { time: 0,    text: 'Deploy complete. New app.js on origin. Vulnerability patched.' },
              { time: 3000, text: 'CDN serving old app.js to 99.7% of users. TTL: 6d 23h remaining.' },
              { time: 7000, text: 'Security scanner: "Vulnerability still detected in production."' },
              { time: 10000, text: 'Dev team: "We deployed the fix 10 minutes ago." Scanner: "Still vulnerable."' },
            ],
            nodeEffects: [
              { time: 0,    id: 'cdn', color: '#FFD166' },
              { time: 3000, id: 'api', color: '#22C55E' },
            ],
            question: 'The fix is on the origin server. Users are still running the old vulnerable code. Why?',
            options: [
              { label: 'A) The deploy didn\'t complete successfully', correct: false },
              { label: 'B) The CDN is serving the old cached file — TTL hasn\'t expired', correct: true },
              { label: 'C) Browser cache is overriding the CDN', correct: false },
              { label: 'D) The load balancer is still routing to old servers', correct: false },
            ],
            correctIndex: 1,
            reveal: 'A 7-day TTL on a JavaScript file means the CDN will serve the same file for 7 days regardless of what\'s on your origin. This is fine for stable assets — catastrophic when you need to deploy a security fix urgently. The solution: cache-busting (versioned filenames like app.a3f9c2.js) so every deploy is a new URL, or proactive CDN purge on deploy.',
          },
          {
            id:    'origin_overload',
            title: 'Scenario 3 of 3 — CDN Bypass Storm',
            setup: 'A competitor published your API endpoint URL. 500,000 bots are hitting your API directly (bypassing CDN) with randomized query strings like /api/search?q=random123. The CDN can\'t cache these — every request hits your origin.',
            observations: [
              { time: 0,    text: 'Origin request rate: 1,200/s → 500,000/s. CDN offload: 88% → 3%.' },
              { time: 4000, text: 'Origin CPU: 12% → 100%. Database connection pool saturated.' },
              { time: 8000, text: 'p99 latency: 14ms → 8,900ms. Real users experiencing timeouts.' },
              { time: 11000, text: 'CDN logs: requests have Cache-Control: private. Correctly not caching.' },
            ],
            nodeEffects: [
              { time: 0,    id: 'cdn', color: '#FFD166' },
              { time: 4000, id: 'api', color: '#FF5A5F' },
              { time: 8000, id: 'db',  color: '#FF5A5F' },
            ],
            question: 'The CDN is working correctly — it\'s not caching private API responses. But the origin is overwhelmed. What is the actual problem?',
            options: [
              { label: 'A) The CDN configuration is wrong', correct: false },
              { label: 'B) Bots are bypassing the CDN entirely, hitting origin directly with uncacheable requests', correct: true },
              { label: 'C) The database is too slow', correct: false },
              { label: 'D) Cache-Control headers are misconfigured', correct: false },
            ],
            correctIndex: 1,
            reveal: 'A CDN only helps if traffic flows through it. Bots hitting your origin IP directly bypass the CDN entirely. Random query strings make every URL unique — even if routed through CDN, nothing is cacheable. The CDN is doing its job correctly. The problem is at the network layer: your origin IP is exposed. Solutions: IP allowlisting (only accept traffic from CDN IPs), rate limiting at edge, or bot management via CDN WAF rules.',
          },
        ],
      },

      // ── Stage 3: Fix ────────────────────────────────────────────────────
      {
        id: 'fix', type: 'fix', title: 'Fix It', icon: '🔧',
        intro: 'The CDN cached a 500 error response. 200 edge nodes worldwide are serving it. The origin is fixed and returning 200 OK. Error rate is stuck at 91%. Users are flooding support. You have four options.',
        brokenMetrics: {
          latency:      '22ms',
          cacheHit:     '91%',
          throughput:   '480 r/s',
          errorRate:    '91%',
          latencyColor: '#FFD166',
          status:       'POISONED',
        },
        choices: [
          {
            id: 'a',
            label: 'A) Restart the origin server to clear the error',
            outcome: 'bad',
            effect: { latency: '22ms', cacheHit: '91%', throughput: '480 r/s', errorRate: '91%', status: 'POISONED', latencyColor: '#FF5A5F' },
            explanation: 'No effect. The origin is already healthy and returning 200 OK — it was never the problem. 91% of requests never reach the origin at all. Restarting it changes nothing for the 200 edge nodes serving cached 500 errors. The CDN doesn\'t know or care that the origin restarted.',
          },
          {
            id: 'b',
            label: 'B) Issue a CDN cache purge for the affected endpoint',
            outcome: 'good',
            effect: { latency: '28ms', cacheHit: '71%', throughput: '490 r/s', errorRate: '0.3%', status: 'RECOVERING', latencyColor: '#00FFB3' },
            explanation: 'Correct. A CDN purge invalidates the cached 500 response across all 200+ edge nodes. Requests now miss the CDN cache (hence hit rate drops temporarily to 71%), reach the healthy origin, get fresh 200 OK responses, and re-populate the cache correctly. Latency briefly increases during re-warming — this is expected and acceptable.',
          },
          {
            id: 'c',
            label: 'C) Set Cache-Control: no-store on the origin and wait',
            outcome: 'partial',
            effect: { latency: '22ms', cacheHit: '91%', throughput: '480 r/s', errorRate: '91%', status: 'POISONED', latencyColor: '#FFD166' },
            explanation: 'Won\'t help immediately. Setting no-store now only affects new responses going forward. The already-cached 500 error has a TTL — edge nodes won\'t re-fetch until it expires. You\'d wait up to an hour for the poison to naturally expire. The right approach: purge immediately, then fix Cache-Control to prevent recurrence.',
          },
          {
            id: 'd',
            label: 'D) Add a Retry-After header to tell clients to retry',
            outcome: 'bad',
            effect: { latency: '22ms', cacheHit: '91%', throughput: '480 r/s', errorRate: '91%', status: 'POISONED', latencyColor: '#FF5A5F' },
            explanation: 'Retry-After is served to clients — but clients are receiving it from the CDN edge, which already cached the 500. The header would also be cached. Even if clients retry, they hit the same poisoned CDN edge and get the same cached error. This changes nothing about the underlying poison. You\'re sending headers into a cached void.',
          },
        ],
      },

      // ── Stage 4: Interview ───────────────────────────────────────────────
      {
        id: 'interview', type: 'interview', title: 'Interview: CDN', icon: '🎓',
        intro: 'Atlas is your interviewer. Answer in your own words. No multiple choice — real interview style. Atlas will push back on weak answers.',
        conversation: [
          {
            question: 'You\'re designing YouTube. Videos range from 1MB to 50GB. 2 billion users worldwide. Why would you use a CDN, and what specifically would you put on it?',
            keywords: ['video', 'static', 'edge', 'latency', 'geography', 'close', 'bandwidth', 'stream', 'cache', 'origin', 'offload', 'user'],
            responseGood: 'Good. Static assets and video segments are perfect CDN candidates — they\'re identical for every user, large, and requested frequently. The edge handles 90%+ of video bandwidth so your origin only manages uploads, auth, and metadata. Follow-up: what would you NOT put on the CDN, and why?',
            responseWeak: 'Think about what makes CDN effective: content that\'s the same for every user, large files, and users distributed globally. What type of YouTube content fits that profile? What\'s the cost of sending a 4K video from one US server to 2B global users?',
          },
          {
            question: 'You deploy a new version of your JavaScript bundle every day. Your CDN TTL is 7 days. How do you ensure users get the new code immediately after every deploy?',
            keywords: ['cache bust', 'hash', 'version', 'filename', 'purge', 'invalidat', 'fingerprint', 'content hash', 'immutable'],
            responseGood: 'Exactly right. Content-hashed filenames (app.a3f9c2.js) mean each deploy produces a new URL — old URLs stay cached forever (immutable), new URLs are CDN misses until warm. No purge needed, no race conditions. The HTML file itself needs a short TTL or no-cache so it always fetches the latest bundle references. Last question: what\'s the risk of setting TTL=0 on everything to always be fresh?',
            responseWeak: 'The core problem: if the URL doesn\'t change, the CDN has no reason to fetch a new copy. Consider what happens if app.js is always app.js — the CDN sees a familiar URL with TTL remaining and serves the old copy. What could you change about the URL to force a cache miss on every deploy?',
          },
          {
            question: 'Your CDN hit rate dropped from 89% to 34% overnight. No code changes were deployed. What are the most likely causes, and how do you investigate?',
            keywords: ['ttl', 'expire', 'traffic', 'new', 'pattern', 'query string', 'vary', 'header', 'dynamic', 'personali', 'invalidat', 'purge', 'logs', 'metrics'],
            responseGood: 'Strong answer. The most common causes in production: TTL expiry on a batch of popular content, a new traffic pattern with unique query strings (each URL is a unique cache key), a Vary header causing fragmentation (same URL cached separately per Accept-Language, User-Agent, etc.), or a mass purge that wasn\'t intentional. CDN logs show cache status (HIT/MISS/BYPASS) per request — that\'s your first tool. Now: design the caching strategy for a news homepage that updates every 5 minutes.',
            responseWeak: 'Think about what controls whether something is a cache hit or miss. Three angles: did the content expire (TTL), did the URLs change (new query params = new cache keys), or did something force bypassing the cache (headers, auth cookies)? Which of those is most likely if no code was deployed?',
          },
          {
            question: 'Design the CDN strategy for a news homepage that must be fresh within 5 minutes, served globally, and handles traffic spikes when breaking news drops.',
            keywords: ['ttl', '5 min', '300', 'purge', 'edge', 'origin', 'stale', 'spike', 'surge', 'shield', 'coalesce', 'regional', 'cache', 'invalidat'],
            responseGood: 'Solid design. Key additions to consider: origin shield (a single regional CDN node that all 200 edge nodes fetch from, preventing 200 simultaneous origin requests on cache miss), stale-while-revalidate (serve slightly stale content while fetching fresh in background — eliminates the miss penalty), and event-based purge on publish (CMS publishes → webhook → CDN purge, no need to wait for TTL). The shield pattern is the most important for breaking news spikes.',
            responseWeak: 'Good start on the TTL. Now think about the spike: a major breaking news event drives 10× traffic. Every edge node\'s cached version expires at the same moment (stampede). What happens when 200 edge nodes simultaneously request the fresh page from your origin? Is there a way to add a layer between edge nodes and origin to prevent that?',
          },
        ],
      },

      // ── Stage 5: Score ───────────────────────────────────────────────────
      {
        id: 'score', type: 'score', title: 'Module Complete', icon: '🏆',
        quote: '"The network is the computer." — John Gage. With a CDN, the network IS your infrastructure. You\'ve learned to make physics your ally.',
        nextModule: { id: 'load_balancing', title: 'Load Balancing', subtitle: 'Distribute traffic intelligently', locked: true },
      },
    ],
  },
  // ──────────────────────────────────────────────────────────────────────────
  {
    id:          'load_balancing',
    title:       'Load Balancing',
    subtitle:    'Distribute traffic intelligently across your fleet',
    icon:        '⚖',
    color:       '#7C3AED',
    available:   false,
    estimateMin: 12,
    concepts: ['Round Robin', 'Least Connections', 'IP Hash', 'Health Checks', 'Connection Draining', 'Layer 4 vs Layer 7'],

    stages: [
      // ── Stage 0: Learn ──────────────────────────────────────────────────
      {
        id: 'learn', type: 'learn', title: 'Why Load Balancers Exist', icon: '📖',
        sections: [
          {
            heading: 'The Single Server Problem',
            body: `One server. One point of failure.

When your app runs on a single machine, every outage — hardware failure, memory leak, bad deploy — takes your entire product offline. With 100 users that's survivable. With 100,000, it's a company-ending event.

A load balancer is a reverse proxy that sits in front of your servers and distributes incoming requests across a fleet. When one server dies, the load balancer simply stops sending traffic to it.`,
          },
          {
            heading: 'What Is a Load Balancer?',
            body: `A load balancer maintains a list of healthy backend servers (the "pool") and routes each new request to one of them. It continuously health-checks each server. The moment a server fails its health check, it's removed from the pool — automatically, in seconds.

Popular implementations: AWS ALB, NGINX, HAProxy, Caddy. Cloudflare handles L4/L7 load balancing at global scale.`,
          },
          {
            heading: 'The Four Algorithms',
            cards: [
              {
                term: 'Round Robin',
                color: '#7C3AED',
                detail: 'Requests go to Server 1, Server 2, Server 3, Server 1... cyclically.',
                example: 'Best when all requests have similar cost and all servers have equal capacity.',
              },
              {
                term: 'Least Connections',
                color: '#00FFB3',
                detail: 'Each new request goes to the server with the fewest active connections.',
                example: 'Best when request duration varies widely (some take 1ms, some take 5s).',
              },
              {
                term: 'IP Hash',
                color: '#FFD166',
                detail: 'Hash the client IP to always route that user to the same server.',
                example: 'Required for stateful apps that store session data in server memory.',
              },
              {
                term: 'Weighted',
                color: '#F472B6',
                detail: 'Assign each server a weight. Higher weight = more traffic.',
                example: 'When servers have different CPU/RAM. A 32-core gets 2× the weight of a 16-core.',
              },
            ],
          },
          {
            heading: 'Health Checks & Failover',
            body: `The load balancer pings each server every few seconds — typically an HTTP GET to /health. If a server fails to respond (or returns a 5xx) three times in a row, it's marked unhealthy and removed from rotation.

When the server recovers and passes health checks again, it rejoins the pool — no manual intervention needed.

**Critical nuance:** A server can pass an HTTP health check while secretly being broken. If your /health endpoint returns 200 without actually checking database connectivity, you'll route requests to a "healthy" server that can't actually serve them.`,
          },
          {
            heading: 'What Pros Know',
            body: `**Sticky sessions (session affinity):** Route a user to the same server every time. Required for apps that store state locally. Dangerous — if that server dies, the user loses their session.

**Layer 4 vs Layer 7:**
- L4 (TCP): Fast, routes by IP/port, can't inspect content. Used for raw performance.
- L7 (HTTP): Slower, but can route by URL path, headers, cookies. /api → backend cluster, /static → CDN.

**Thundering herd on cold start:** Add a new server to the pool. The LB immediately sends it full traffic. The server is cold — caches empty, JVM not warmed up. It struggles under load and may crash before it can serve anything. Fix: gradually ramp new servers into rotation (slow start).`,
          },
        ],
      },

      // ── Stage 1: Watch ─────────────────────────────────────────────────
      {
        id: 'watch', type: 'watch', title: 'Watch It Work', icon: '👁',
        steps: [
          {
            annotation: 'Round Robin in action. Requests distribute evenly across 3 backend nodes. Each node stays at ~33% load.',
            action: 'hit',
            nodeEffects: [
              { id: 'api', color: '#7C3AED' },
              { id: 'lb',  color: '#00FFB3' },
            ],
          },
          {
            annotation: 'Node 2 fails its health check — HTTP 500 returned 3× in a row. Load balancer removes it from the pool. Traffic redistributes to Node 1 and Node 3.',
            action: 'fail',
            nodeEffects: [
              { id: 'api', color: '#FF5A5F' },
              { id: 'lb',  color: '#FFD166' },
            ],
          },
          {
            annotation: 'Node 2 recovers. Health checks pass. It rejoins the pool. Traffic redistributes back to 3 nodes — no manual intervention.',
            action: 'hit',
            nodeEffects: [
              { id: 'api', color: '#00FFB3' },
              { id: 'lb',  color: '#00FFB3' },
            ],
          },
        ],
      },

      // ── Stage 2: Break ─────────────────────────────────────────────────
      {
        id: 'break', type: 'break', title: 'Break It', icon: '💥',
        scenarios: [
          {
            id: 'sticky_trap',
            title: 'Scenario 1 of 3 — Sticky Session Trap',
            setup: 'Your team enabled IP Hash to support sticky sessions. A major enterprise customer uses a shared corporate proxy — 8,000 users all appearing with the same IP. All their traffic routes to Node 1.',
            observations: [
              { time: 0,    text: 'Node 1 CPU: 94%. Node 2 CPU: 11%. Node 3 CPU: 12%. Traffic extremely uneven.' },
              { time: 4000, text: 'Node 1 p99 latency: 4,200ms. Nodes 2 and 3 sitting idle.' },
              { time: 8000, text: 'Node 1 starts rejecting connections. 500 errors for 8,000 enterprise users.' },
            ],
            nodeEffects: [
              { time: 0,    id: 'api', color: '#FF5A5F' },
              { time: 4000, id: 'lb',  color: '#FFD166' },
            ],
            question: 'Node 1 is at 94% CPU while Node 2 and 3 sit idle at 11%. The load balancer is working correctly. What is the root cause?',
            options: [
              { label: 'A) Node 1 has a memory leak', correct: false },
              { label: 'B) IP Hash routing sends all traffic from one IP to one node — and 8,000 users share a corporate proxy IP', correct: true },
              { label: 'C) Round Robin is misconfigured', correct: false },
              { label: 'D) Node 1 is handling larger requests', correct: false },
            ],
            correctIndex: 1,
            reveal: 'IP Hash works by hashing the client IP. When thousands of users share a NAT/proxy IP, they all hash to the same backend. The "load" is perfectly balanced by IP — but your traffic is not.',
          },
          {
            id: 'health_blind_spot',
            title: 'Scenario 2 of 3 — Health Check Blind Spot',
            setup: 'All nodes report healthy (HTTP 200 on /health). But users are experiencing 8,000ms response times. Error rate is 0% — requests are completing, just extremely slowly.',
            observations: [
              { time: 0,    text: 'All 3 nodes: health check passing (HTTP 200). p99: 8,200ms.' },
              { time: 4000, text: 'DB connection pool at 98% utilization. Queries queueing behind pool exhaustion.' },
              { time: 8000, text: '/health returns 200 in 2ms. But actual /api/users takes 8,400ms. The check isn\'t testing DB.' },
            ],
            nodeEffects: [
              { time: 0,    id: 'db',  color: '#FF5A5F' },
              { time: 4000, id: 'api', color: '#FFD166' },
            ],
            question: 'The load balancer thinks all nodes are healthy. Response times are 8,000ms. Error rate is 0%. What is broken?',
            options: [
              { label: 'A) The load balancer algorithm is wrong', correct: false },
              { label: 'B) /health returns 200 without checking DB — the health check is not testing what actually matters', correct: true },
              { label: 'C) The nodes need more CPU', correct: false },
              { label: 'D) Sticky sessions are causing uneven distribution', correct: false },
            ],
            correctIndex: 1,
            reveal: 'A health check that only checks "is the process running?" is dangerously incomplete. Your health endpoint should verify database connectivity, cache availability, and any other dependency that affects actual request handling.',
          },
          {
            id: 'cold_start_herd',
            title: 'Scenario 3 of 3 — Cold Start Thundering Herd',
            setup: 'Traffic spike incoming. You add a 4th node to the pool. The load balancer immediately routes full traffic to it. The node has no warm JVM, no warm cache, no warm connections.',
            observations: [
              { time: 0,    text: 'Node 4 added to pool. LB immediately sends it 25% of traffic.' },
              { time: 4000, text: 'Node 4 CPU: 100%. JVM GC pausing. Response times: 12,000ms.' },
              { time: 8000, text: 'Node 4 crashes. LB removes it. 3 nodes now handling 133% of original load.' },
            ],
            nodeEffects: [
              { time: 0,    id: 'api', color: '#FFD166' },
              { time: 4000, id: 'api', color: '#FF5A5F' },
            ],
            question: 'Adding a new node made the situation worse. Why did Node 4 crash immediately after joining the pool?',
            options: [
              { label: 'A) The node has a hardware defect', correct: false },
              { label: 'B) Round Robin sent it full traffic before it could warm up — JVM, caches, and connection pools were all cold', correct: true },
              { label: 'C) The health check allowed it in too early', correct: false },
              { label: 'D) Node 4 has insufficient RAM', correct: false },
            ],
            correctIndex: 1,
            reveal: 'Slow start is the fix: ramp a new node from 0% → 5% → 25% → 100% over several minutes. NGINX and HAProxy both support "slow_start" configuration. AWS ALB does this automatically during auto-scaling.',
          },
        ],
      },

      // ── Stage 3: Fix ───────────────────────────────────────────────────
      {
        id: 'fix', type: 'fix', title: 'Fix It', icon: '🔧',
        intro: "It's 4:47 AM. One backend node is at 94% CPU. The other two sit at 11%. Sticky sessions based on IP Hash are routing an enterprise customer's entire workforce to a single node. p99 is 4,800ms and rising.",
        brokenMetrics: {
          latency: '4,800ms', cacheHit: '31%', throughput: '180 r/s',
          errorRate: '8%', latencyColor: '#FF5A5F', status: 'CRITICAL',
        },
        choices: [
          {
            id: 'a',
            label: 'A) Restart the hot node — traffic will shift to the other two',
            icon: '🔄',
            outcome: 'bad',
            effect: {
              latency: '4,200ms', cacheHit: '31%', throughput: '190 r/s',
              errorRate: '11%', status: 'CRITICAL', latencyColor: '#FF5A5F',
            },
            explanation: 'Restarting shifts traffic temporarily — but the enterprise IP still hashes to the same node. Once Node 1 restarts, all 8,000 users route back to it. Same problem in 4 minutes.',
          },
          {
            id: 'b',
            label: 'B) Switch to Least Connections + disable session stickiness',
            icon: '⚖',
            outcome: 'good',
            effect: {
              latency: '23ms', cacheHit: '31%', throughput: '640 r/s',
              errorRate: '0.1%', status: 'HEALTHY', latencyColor: '#00FFB3',
            },
            explanation: 'Correct. Least Connections distributes based on actual load, not client IP. Disabling stickiness breaks the IP Hash trap. Sessions must now be stored externally (Redis) — but your cluster is balanced.',
          },
          {
            id: 'c',
            label: 'C) Add a 4th backend node to absorb the extra load',
            icon: '➕',
            outcome: 'partial',
            effect: {
              latency: '2,100ms', cacheHit: '31%', throughput: '290 r/s',
              errorRate: '4%', status: 'DEGRADED', latencyColor: '#FFD166',
            },
            explanation: 'Partial relief — dilutes the problem slightly but all 4 nodes still use IP Hash. The corporate proxy IP now hashes to one of 4 nodes instead of 1 of 3. Root cause untouched.',
          },
          {
            id: 'd',
            label: "D) Increase the hot node's database connection pool to 200",
            icon: '🗄',
            outcome: 'bad',
            effect: {
              latency: '5,100ms', cacheHit: '31%', throughput: '160 r/s',
              errorRate: '14%', status: 'CRITICAL', latencyColor: '#FF5A5F',
            },
            explanation: 'Wrong layer. The problem is load distribution, not database connections. More DB connections on an already saturated node increases memory pressure and worsens the situation.',
          },
        ],
      },

      // ── Stage 4: Interview ─────────────────────────────────────────────
      {
        id: 'interview', type: 'interview', title: 'Interview: Load Balancing', icon: '🎓',
        conversation: [
          {
            question: 'You just saw Round Robin fail when one IP represented 8,000 users. In your own words — why does Round Robin fail when requests have wildly different costs?',
            keywords: ['cost', 'duration', 'long', 'short', 'connection', 'time', 'slow', 'fast', 'equal', 'assume', 'weight', 'uneven', 'same', 'different', 'balance'],
            responseGood: 'Exactly. Round Robin assumes each request costs the same. If one request takes 5ms and another takes 5 seconds, the server handling the slow one falls behind while the others sit idle. Least Connections solves this by routing to whoever is least busy right now.',
            responseWeak: 'Think about what Round Robin actually measures — it counts requests, not work. What happens when some requests take 100× longer than others?',
            pushBack: 'Good. Now flip it: when would Round Robin actually be the right choice over Least Connections?',
            pushBackKeywords: ['simple', 'equal', 'same', 'stateless', 'fast', 'short', 'uniform', 'overhead', 'connection count', 'cost'],
            pushBackGood: 'Right. For stateless APIs with fast, uniform requests — search queries, read endpoints — Round Robin is simpler and adds zero overhead. Least Connections has a cost: tracking connection counts across the fleet requires coordination.',
            pushBackWeak: 'Think about when all requests really are equal — what kind of endpoints would those be?',
          },
          {
            question: "A user's shopping cart keeps emptying mid-session. What load balancer setting is probably misconfigured?",
            keywords: ['sticky', 'session', 'affinity', 'ip hash', 'cookie', 'server', 'state', 'memory', 'local', 'store'],
            responseGood: 'Correct. Session stickiness (affinity) is broken or missing. The cart is stored in server-local memory. When Round Robin routes the next request to a different server, that server has no cart data. Fix: enable sticky sessions via cookie (more reliable than IP Hash) or move cart state to a shared store like Redis.',
            responseWeak: "The cart is stored somewhere on the server. When the user's requests hit different servers, what happens to that data?",
            pushBack: "You mentioned cookie-based stickiness. How does that actually work — what's in the cookie?",
            pushBackKeywords: ['server id', 'backend', 'cookie', 'set-cookie', 'route', 'identifier', 'which server', 'sticky', 'AWSALB', 'SERVERID'],
            pushBackGood: 'Exactly. The load balancer injects a cookie (like AWSALB or SERVERID) that encodes which backend handled the first request. On subsequent requests, the LB reads that cookie and routes to the same backend — without hashing the IP.',
            pushBackWeak: 'The load balancer needs to remember which server the user first landed on. How does it persist that information across requests?',
          },
          {
            question: 'How do you drain a node for deployment without dropping active connections?',
            keywords: ['drain', 'graceful', 'stop', 'deregister', 'wait', 'connection', 'finish', 'complete', 'idle', 'timeout', 'remove', 'health', 'weight', 'zero'],
            responseGood: 'Solid. Connection draining: first, remove the node from the load balancer pool (or set weight to 0) so no new connections arrive. Then wait for in-flight requests to complete — typically with a 30-60 second drain timeout. Once connections reach 0, the node is safe to deploy. AWS ALB and NGINX both support this natively.',
            responseWeak: 'If you kill the server immediately, what happens to users whose requests are in-flight right now? There must be a way to stop new connections without cutting old ones.',
            pushBack: 'What happens if a long-running request takes 10 minutes — like a large file upload — and your drain timeout is only 60 seconds?',
            pushBackKeywords: ['timeout', 'kill', 'cancel', 'error', 'drop', 'abort', 'retry', 'client', 'accept', 'tradeoff', 'force'],
            pushBackGood: 'Exactly the tradeoff. After the drain timeout, you force-close remaining connections. The client gets an error and should retry. Good client code handles this gracefully. For very long operations, you might use a separate endpoint that acknowledges the request and processes it asynchronously via a queue.',
            pushBackWeak: 'The drain timeout is a hard limit — after it expires, something has to give. What happens to connections that are still open?',
          },
          {
            question: 'Design the load balancing layer for a live video streaming platform at 500,000 concurrent viewers.',
            keywords: ['layer 7', 'l7', 'cdn', 'edge', 'geographic', 'region', 'anycast', 'least connection', 'health', 'websocket', 'stream', 'rtmp', 'hls', 'adaptive', 'sticky', 'consistent hash', 'failover'],
            responseGood: "Strong design. Key points: L7 for viewer HTTP requests (HLS/DASH segments served from CDN), L4 for raw video ingest (RTMP from streamer's encoder). Geographic routing sends viewers to the nearest PoP. Consistent hashing keeps a viewer's stream segments on the same edge node (avoids re-buffering on LB switch). Health checks must verify actual stream availability, not just HTTP 200.",
            responseWeak: 'Think about the two different traffic types: the streamer uploading video vs. 500k viewers downloading it. They have very different requirements. Also — where should those 500k viewers actually be getting their data from?',
          },
        ],
      },

      // ── Stage 5: Score ─────────────────────────────────────────────────
      {
        id: 'score', type: 'score', title: 'Module Complete', icon: '🏆',
        quote: '"Distributed systems are hard. Load balancers make them slightly less hard." — Every SRE, 3 AM on-call',
        nextModule: { id: 'databases', title: 'Databases', subtitle: 'Read replicas, sharding, and N+1 queries' },
      },
    ],
  },
  {
    id: 'databases', title: 'Databases', icon: '🗄', color: '#22C55E',
    available: false, estimateMin: 18,
    concepts: ['Read Replicas', 'Sharding', 'Indexes', 'N+1 Queries', 'Connection Pools'],
    stages: [],
  },
  {
    id: 'distributed_systems', title: 'Distributed Systems', icon: '🔗', color: '#A855F7',
    available: false, estimateMin: 20,
    concepts: ['CAP Theorem', 'Eventual Consistency', 'Consensus', 'Network Partitions'],
    stages: [],
  },
  {
    id: 'scalability', title: 'Scalability', icon: '📈', color: '#FFD166',
    available: false, estimateMin: 15,
    concepts: ['Horizontal Scaling', 'Vertical Scaling', 'Queues', 'Backpressure'],
    stages: [],
  },
];

// ── Engine ────────────────────────────────────────────────────────────────────

export class LearningEngine {
  #progress = {};   // { [moduleId]: { stageIndex, completedStages, fixesApplied } }
  #active   = null; // { moduleId, stageIndex }

  constructor() {
    this.#load();
  }

  get modules()  { return MODULES; }
  get active()   { return this.#active; }

  getProgress(moduleId) {
    return this.#progress[moduleId] ?? { stageIndex: 0, completedStages: [], fixesApplied: [] };
  }

  /** Returns 'completed' | 'unlocked' | 'locked' for every module. */
  getUnlockState() {
    const state = {};
    for (const id of MODULE_CHAIN) {
      if (this.#progress[id]?.completed) {
        state[id] = 'completed';
      } else if (this.#isUnlockedById(id)) {
        state[id] = 'unlocked';
      } else {
        state[id] = 'locked';
      }
    }
    return state;
  }

  isUnlocked(moduleId) {
    return this.#isUnlockedById(moduleId);
  }

  openModule(moduleId) {
    const mod = MODULES.find(m => m.id === moduleId);
    if (!mod) return false;
    if (!this.#isUnlockedById(moduleId)) return false;

    const prog = this.getProgress(moduleId);
    this.#active = { moduleId, stageIndex: prog.stageIndex };
    bus.emit('learning:module_opened', { module: mod, stageIndex: prog.stageIndex });
    return true;
  }

  goToStage(stageIndex) {
    if (!this.#active) return;
    const { moduleId } = this.#active;
    const mod  = MODULES.find(m => m.id === moduleId);
    const stage = mod?.stages[stageIndex];
    if (!stage) return;

    this.#active.stageIndex = stageIndex;
    this.#progress[moduleId] = { ...this.getProgress(moduleId), stageIndex };
    this.#save();

    bus.emit('learning:stage_changed', { moduleId, stage, stageIndex });
  }

  completeStage(stageIndex) {
    if (!this.#active) return;
    const { moduleId } = this.#active;
    const prog = this.getProgress(moduleId);

    if (!prog.completedStages.includes(stageIndex)) {
      prog.completedStages = [...prog.completedStages, stageIndex];
    }

    this.#progress[moduleId] = prog;
    this.#save();

    const mod = MODULES.find(m => m.id === moduleId);
    const nextIndex = stageIndex + 1;

    if (nextIndex >= mod.stages.length) {
      // Module complete
      const score = this.#computeScore(moduleId);
      this.#progress[moduleId].completed = true;
      this.#save();

      // Unlock next in chain
      const chainIdx  = MODULE_CHAIN.indexOf(moduleId);
      const nextModId = MODULE_CHAIN[chainIdx + 1] ?? null;
      if (nextModId) {
        const nextMod = MODULES.find(m => m.id === nextModId);
        if (nextMod) nextMod.available = true;
        bus.emit('learning:module_unlocked', { unlockedId: nextModId });
      }

      bus.emit('learning:module_complete', { moduleId, score, nextModId });
    } else {
      this.goToStage(nextIndex);
    }
  }

  recordFixChoice(moduleId, choiceId) {
    const prog = this.getProgress(moduleId);
    prog.fixChoice = choiceId;
    this.#progress[moduleId] = prog;
    this.#save();
  }

  // Legacy shim — kept for backward compatibility
  applyFix(moduleId, mitigationId) {
    this.recordFixChoice(moduleId, mitigationId);
    bus.emit('learning:fix_applied', { moduleId, mitigationId, allApplied: true });
    return true;
  }

  isModuleComplete(moduleId) {
    return !!this.#progress[moduleId]?.completed;
  }

  // ── Private ───────────────────────────────────────────────────

  /** First module is always unlocked; subsequent ones unlock when the prior is completed. */
  #isUnlockedById(moduleId) {
    const chainIdx = MODULE_CHAIN.indexOf(moduleId);
    if (chainIdx < 0) return false;           // not in chain
    if (chainIdx === 0) return true;          // caching always open
    const prevId = MODULE_CHAIN[chainIdx - 1];
    return !!this.#progress[prevId]?.completed;
  }

  #computeScore(moduleId) {
    const mod  = MODULES.find(m => m.id === moduleId);
    const prog = this.getProgress(moduleId);
    const totalStages = mod.stages.length;
    const completed   = prog.completedStages.length;
    return Math.round((completed / totalStages) * 100);
  }

  #load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) this.#progress = JSON.parse(raw);
    } catch {}
    // Restore availability for modules unlocked in previous sessions
    for (let i = 1; i < MODULE_CHAIN.length; i++) {
      const prevId = MODULE_CHAIN[i - 1];
      if (this.#progress[prevId]?.completed) {
        const mod = MODULES.find(m => m.id === MODULE_CHAIN[i]);
        if (mod) mod.available = true;
      }
    }
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.#progress));
    } catch {}
  }
}
