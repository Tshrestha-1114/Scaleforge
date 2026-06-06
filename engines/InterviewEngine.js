/**
 * InterviewEngine — system design challenge definitions and scoring logic.
 *
 * Four challenges ranging from mid-level to staff. Each challenge defines:
 *   - Requirements and constraints (the "prompt")
 *   - Component rubric: which components to include, why, and how many points
 *   - Four scoring dimensions: scalability, reliability, performance, cost
 *   - Follow-up questions Atlas would ask in a real interview
 *
 * Emits:  interview:evaluated { result }
 * Called: evaluate(challengeId, selectedComponents, notes, elapsedMs)
 */

import { bus } from './EventBus.js';

// ── Challenge definitions ────────────────────────────────────────────────────

export const CHALLENGES = [
  {
    id:         'url_shortener',
    title:      'URL Shortener',
    subtitle:   'bit.ly / TinyURL scale',
    icon:       '🔗',
    level:      'Mid-Level',
    levelColor: '#00FFB3',
    timeMin:    20,
    requirements: [
      '100M URLs stored, 1B redirects / day',
      '10 : 1 read-to-write ratio',
      'p99 redirect latency < 10 ms',
      '99.99% monthly uptime SLA',
      'Custom vanity slugs supported',
    ],
    constraints: [
      'Cloud-only (no self-managed hardware)',
      'Team of 5 engineers',
      'Infrastructure budget ≈ $8k / month',
    ],
    components: {
      cdn:          { label: 'CDN',           required: true,  points: 18,
        reason: 'Popular short URLs are globally accessed. CDN caches hot redirects at edge PoPs, eliminating origin load for viral links. Without CDN, a single viral tweet destroys your origin.' },
      lb:           { label: 'Load Balancer', required: true,  points: 10,
        reason: 'The redirect service is stateless — any instance can handle any request. LB enables horizontal scaling and removes the single-server ceiling.' },
      api:          { label: 'API Service',   required: true,  points: 10,
        reason: 'Stateless redirect handler: slug lookup → 301 response. Keep it stateless so you can scale to 100 instances without coordination.' },
      cache:        { label: 'Redis Cache',   required: true,  points: 27,
        reason: 'The top 10% of URLs serve 90% of traffic (power law distribution). Redis GET at <1 ms vs 10 ms DB read. Without cache, p99 < 10 ms is physically impossible at this scale.' },
      db:           { label: 'Database (PostgreSQL)', required: true,  points: 15,
        reason: 'Persistent ACID storage for URL mappings. Sharded by slug hash. Read replicas handle the 10:1 read ratio — primary only handles writes.' },
      read_replica: { label: 'Read Replica',  required: false, points: 10,
        reason: 'With 10:1 read/write ratio, read replicas offload the primary and improve read-path availability. Essential once you exceed ~5k writes/sec.' },
      queue:        { label: 'Message Queue', required: false, points: 5,
        reason: 'Async analytics processing (click counts, geo stats, device stats) without adding latency to the redirect path. Decouple analytics from serving.' },
      worker:       { label: 'Worker Pool',   required: false, points: 5,
        reason: 'Consumes the analytics queue. Aggregates click data into time-series storage. Separating concerns keeps the redirect service at <1 ms.' },
    },
    maxScore: 100,
    followUps: [
      'A tweet with your short URL goes viral — 10M clicks in 60 seconds. Walk me through what happens at each layer.',
      'Redis crashes unexpectedly. Your cache hit rate drops to 0%. How do you prevent a thundering herd from destroying PostgreSQL?',
      'How do you generate globally unique, URL-safe slugs without a single point of coordination?',
    ],
  },

  {
    id:         'twitter_feed',
    title:      'Twitter Timeline',
    subtitle:   'Social fan-out at scale',
    icon:       '🐦',
    level:      'Senior',
    levelColor: '#00E5FF',
    timeMin:    25,
    requirements: [
      '50M DAU, 500M tweets / day',
      'Timeline loads in < 200 ms globally',
      'Tweet visible to followers within 5 seconds',
      'Celebrities may have 50M+ followers',
      'Real-time push to online followers',
    ],
    constraints: [
      'Strong consistency NOT required for timelines',
      'Must handle celebrities differently from normal users',
      'Read traffic : write traffic ≈ 100 : 1',
    ],
    components: {
      cdn:          { label: 'CDN',           required: true,  points: 12,
        reason: 'Static assets, profile images, and media served from edge. CDN also absorbs the enormous read traffic for static timeline assets and shields the API tier.' },
      lb:           { label: 'Load Balancer', required: true,  points: 10,
        reason: 'Timeline-read, tweet-write, and fan-out services each scale independently and need separate LB routing. Monolithic LB becomes a bottleneck.' },
      api:          { label: 'API Service',   required: true,  points: 10,
        reason: 'Multiple microservices: timeline-read, tweet-write, user-graph, notification. Independent deployability and scaling is the key architectural win.' },
      cache:        { label: 'Redis Cache',   required: true,  points: 28,
        reason: 'Timelines are pre-computed (fan-out on write) and stored per-user in Redis. At 50M DAU with 100:1 read:write, Redis is the only way to serve < 200 ms at this scale.' },
      db:           { label: 'Database',      required: true,  points: 10,
        reason: 'Persistent tweet storage. Sharded by tweet ID. Cassandra for write-heavy time-series tweet storage; MySQL for user accounts (relational, low-write).' },
      queue:        { label: 'Message Queue', required: true,  points: 20,
        reason: 'Fan-out on write: when a tweet is posted, a Kafka message triggers async distribution to followers\' Redis timelines. Without a queue, the tweet-write API blocks on fan-out.' },
      worker:       { label: 'Worker Pool',   required: true,  points: 10,
        reason: 'Fan-out workers consume the queue and write to follower timelines. When @BarackObama tweets, 100M fan-out writes happen asynchronously via a worker fleet.' },
      read_replica: { label: 'Read Replica',  required: false, points: 0,
        reason: 'Less critical — Redis absorbs nearly all timeline reads. DB replicas help for analytics and non-cached queries but aren\'t on the hot path.' },
    },
    maxScore: 100,
    followUps: [
      'When @elonmusk tweets to 150M followers, you cannot synchronously fan-out to 150M Redis keys. What is the hybrid strategy?',
      'A user\'s timeline cache is cold (first login in 6 months). How do you reconstruct a 50-tweet timeline without killing the DB?',
      'How would you implement real-time push notifications for the 5% of followers who are currently online?',
    ],
  },

  {
    id:         'netflix_video',
    title:      'Netflix Video Delivery',
    subtitle:   'Stream 100M hours / day',
    icon:       '🎬',
    level:      'Staff',
    levelColor: '#A855F7',
    timeMin:    30,
    requirements: [
      '200M subscribers globally, 100M streaming hours / day',
      'Video start time < 3 seconds anywhere in the world',
      '4K HDR with adaptive bitrate (ABR)',
      '99.99% streaming uptime',
      'DRM content protection on all streams',
    ],
    constraints: [
      'Video bandwidth dwarfs API traffic by 1000:1',
      'ISP peering capacity is the primary bottleneck',
      'Re-encoding every title into 40+ format/quality variants',
    ],
    components: {
      cdn:          { label: 'CDN',           required: true,  points: 30,
        reason: 'Netflix\'s entire business is a CDN problem. "Open Connect" appliances are co-located INSIDE ISPs (Comcast, AT&T). Without this, 100M streams would saturate internet backbone links and every ISP would throttle Netflix traffic.' },
      lb:           { label: 'Load Balancer', required: true,  points: 10,
        reason: 'API services (auth, metadata, recommendations, DRM licensing) are separate from the video delivery path. Each service scales independently with its own LB.' },
      api:          { label: 'API Service',   required: true,  points: 10,
        reason: 'Streaming manifest service, DRM license service, search, recommendations, user profiles — all separate microservices. Netflix operates 1,000+ microservices.' },
      cache:        { label: 'Redis Cache',   required: true,  points: 15,
        reason: 'User watch history, recommendations, session state, and metadata. Reduces DB pressure for high-read metadata. Critical for the personalized homepage.' },
      db:           { label: 'Database',      required: true,  points: 10,
        reason: 'User accounts (MySQL), watch history (Cassandra — write-heavy append-only), content metadata (MySQL). Multiple database technologies for different access patterns.' },
      queue:        { label: 'Message Queue', required: false, points: 15,
        reason: 'Video transcoding pipeline: 1 upload → 40+ format/quality variants. Kafka orchestrates encoding jobs across a fleet of transcoding workers. Critical for content ingestion.' },
      worker:       { label: 'Worker Pool',   required: false, points: 10,
        reason: 'Transcoding workers: GPU-enabled instances processing 4K HDR encoding jobs. Auto-scaled based on queue depth. Decouples ingestion from serving.' },
      read_replica: { label: 'Read Replica',  required: false, points: 0,
        reason: 'Less critical — CDN handles video bytes; metadata is cached in Redis. DB replicas help analytics teams but not the streaming hot path.' },
    },
    maxScore: 100,
    followUps: [
      'Why does Netflix co-locate servers inside ISPs instead of using AWS CloudFront or a third-party CDN?',
      'How does adaptive bitrate (ABR) streaming work when a mobile user switches from WiFi to LTE mid-stream?',
      'Stranger Things Season 5 just dropped. 50M subscribers try to watch in the first hour. Walk me through the load distribution.',
    ],
  },

  {
    id:         'rate_limiter',
    title:      'Distributed Rate Limiter',
    subtitle:   'API Gateway protection',
    icon:       '🛡',
    level:      'Mid-Level',
    levelColor: '#FFD166',
    timeMin:    15,
    requirements: [
      'Limit: 100 requests / second per user',
      '50M unique users globally',
      'Latency overhead < 1 ms per request',
      'Works correctly across 100+ API server instances',
      'Accurate within 1% at the rate boundary',
    ],
    constraints: [
      'No centralized bottleneck (single-server limiter dies at this scale)',
      'Must gracefully degrade if Redis is unavailable',
      'Algorithm: token bucket or sliding window log',
    ],
    components: {
      cdn:          { label: 'CDN',           required: false, points: 12,
        reason: 'Rate limiting at the CDN edge is the first line of defense. Rejects obvious abuse before it touches your origin. Cloudflare Workers can apply rules with zero added latency.' },
      lb:           { label: 'Load Balancer', required: true,  points: 10,
        reason: 'Distributes traffic across API instances. Consistent hashing on user ID routes the same user to the same API instance, reducing Redis contention for that user\'s counter.' },
      api:          { label: 'API Service',   required: true,  points: 10,
        reason: 'Rate limiting middleware embedded in every API instance. Each check: INCR user_key in Redis → compare to limit → allow/reject. Must be on every instance.' },
      cache:        { label: 'Redis Cache',   required: true,  points: 38,
        reason: 'CRITICAL: Redis atomic INCR + EXPIRE implements sliding window in O(1). INCR is atomic — no race conditions across 100 API servers. Without Redis, accurate distributed counting requires distributed consensus (much slower).' },
      db:           { label: 'Database',      required: false, points: 5,
        reason: 'Optional: persist rate limit configurations, per-customer SLA tiers, and audit logs. Not on the hot path — checked at startup, not per-request.' },
      queue:        { label: 'Message Queue', required: false, points: 5,
        reason: 'Async stream of rate limit events for abuse detection. Consumers look for patterns: distributed attacks where 50K users each send 99 req/s.' },
      worker:       { label: 'Worker Pool',   required: false, points: 5,
        reason: 'Abuse pattern detection: ML models or rule engines running on the event stream. Dynamically tightens limits on detected bad actors.' },
      read_replica: { label: 'Read Replica',  required: false, points: 0,
        reason: 'Not applicable — Redis Cluster handles HA natively. Rate limiting is pure writes (INCR), not reads.' },
    },
    maxScore: 85,
    followUps: [
      'If Redis goes down, do you fail open (allow all traffic) or fail closed (deny all)? What are the business tradeoffs?',
      'Explain the difference between fixed window, sliding window log, and token bucket algorithms. When would you choose each?',
      'A competitor is launching a coordinated attack: 50,000 bots each sending exactly 99 req/s. None individually hit the limit. How do you detect and stop this?',
    ],
  },
];

// ── Engine ────────────────────────────────────────────────────────────────────

export class InterviewEngine {
  evaluate(challengeId, selectedComponents, notes, elapsedMs) {
    const challenge = CHALLENGES.find(c => c.id === challengeId);
    if (!challenge) return null;

    // Score each component
    const componentScores = {};
    let earned = 0;

    Object.entries(challenge.components).forEach(([id, def]) => {
      const included = selectedComponents.includes(id);
      const pts      = included ? def.points : 0;
      componentScores[id] = {
        included,
        points:    pts,
        maxPoints: def.points,
        required:  def.required,
        reason:    def.reason,
        label:     def.label,
      };
      earned += pts;
    });

    // Normalise to 100 regardless of challenge.maxScore
    const rawPct = earned / challenge.maxScore;

    const result = {
      challengeId,
      challengeTitle: challenge.title,
      totalScore:     Math.min(100, Math.round(rawPct * 100)),
      componentScores,
      dimensions: {
        scalability:  this.#scalability(challenge, selectedComponents),
        reliability:  this.#reliability(challenge, selectedComponents),
        performance:  this.#performance(challenge, selectedComponents),
        cost:         this.#cost(challenge, selectedComponents),
      },
      followUps:    challenge.followUps,
      grade:        this.#grade(rawPct),
      timeUsedMs:   elapsedMs,
      timeLimitMs:  challenge.timeMin * 60_000,
      notes,
    };

    bus.emit('interview:evaluated', { result });
    return result;
  }

  // ── Dimension scoring ─────────────────────────────────────────

  #scalability(ch, chosen) {
    const weights = { lb: 30, cache: 40, cdn: 20, worker: 10 };
    return this.#dimScore(weights, chosen);
  }

  #reliability(ch, chosen) {
    const weights = { cache: 25, db: 25, queue: 25, worker: 15, read_replica: 10 };
    return this.#dimScore(weights, chosen);
  }

  #performance(ch, chosen) {
    const weights = { cache: 45, cdn: 30, read_replica: 15, lb: 10 };
    return this.#dimScore(weights, chosen);
  }

  #cost(ch, chosen) {
    const required = Object.entries(ch.components).filter(([, d]) => d.required).map(([k]) => k);
    const allReqPresent = required.every(k => chosen.includes(k));
    if (!allReqPresent) return 35; // missing required components is expensive (outages cost money)
    const optional = Object.keys(ch.components).filter(k => !ch.components[k].required);
    const usedOpt  = optional.filter(k => chosen.includes(k)).length;
    // Light over-engineering is fine; heavy over-engineering hurts cost score
    return Math.max(45, 100 - usedOpt * 7);
  }

  #dimScore(weights, chosen) {
    const total  = Object.values(weights).reduce((a, b) => a + b, 0);
    const earned = Object.entries(weights).reduce((sum, [k, w]) => sum + (chosen.includes(k) ? w : 0), 0);
    return Math.round((earned / total) * 100);
  }

  #grade(pct) {
    if (pct >= 0.90) return { letter: 'S',  label: 'Exceptional — Strong Hire',    color: '#00FFB3' };
    if (pct >= 0.78) return { letter: 'A',  label: 'Solid — Hire',                 color: '#00E5FF' };
    if (pct >= 0.63) return { letter: 'B',  label: 'Good — Hire with Discussion',  color: '#A855F7' };
    if (pct >= 0.48) return { letter: 'C',  label: 'Partial — No Hire (yet)',      color: '#FFD166' };
    return               { letter: 'D',  label: 'Incomplete — Study More',       color: '#FF5A5F' };
  }
}
