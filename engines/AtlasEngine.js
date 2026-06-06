/**
 * AtlasEngine — knowledge base + context-aware response generation.
 *
 * Atlas is NOT a chatbot. It's a systems copilot that:
 *   1. Responds to direct questions (ask method)
 *   2. Emits contextual insights triggered by simulation events
 *      without the user asking — making it feel like it understands
 *      the architecture state, not just a static FAQ.
 *
 * Emits:   atlas:insight { text, trigger }
 * Listens: sim:complete, sim:failure, node:selected
 */

import { bus } from './EventBus.js';

// ── Knowledge base ────────────────────────────────────────────────────────────

const KB = {
  cdn:
    'CDNs distribute your content across hundreds of edge PoPs globally. When someone in Tokyo requests your app, they get it from a nearby server — not your origin in Virginia — cutting 200ms+ of latency. Cloudflare alone serves ~20% of all internet traffic. Think of it as a photocopy machine for the internet: your origin makes one copy, the CDN distributes millions.',

  cache:
    "Caching stores the result of an expensive operation so you can return it instantly next time. Redis holds data in RAM: reads in <1ms vs 10–100ms for PostgreSQL. If your API receives 10,000 req/s and 90% ask for the same user profile, you do 1 DB query and serve 9,000 from cache. That's the power. Watch the simulation — see how much faster the green (cache hit) path is.",

  lb:
    "Load balancers are smart traffic cops. Algorithms like Round Robin, Least Connections, or IP Hash spread requests across your server fleet so no single instance drowns. Netflix routes billions of streams through AWS ALBs across thousands of EC2 instances. Without one, your architecture has a hard ceiling on traffic.",

  netflix:
    "Netflix uses 1,000+ microservices. Their CDN (Open Connect) serves video from inside ISP data centers — they co-locate servers inside Comcast, AT&T, etc. Key stack: API Gateway → microservices (Java/Node) → Kafka for async events → Cassandra (writes) + MySQL (reads). They practiced chaos engineering: randomly killing production services to build resilience.",

  twitter:
    "Twitter's hardest problem: fan-out. When @BarackObama tweets, do you write to 130M followers' timelines immediately (write fan-out) or compute it on read? Twitter uses a hybrid: precompute for normal users, lazy-load for celebrities. Key components: Tweets (MySQL + Blob store), Timelines (Redis), Search (Earlybird), Social graph (FlockDB).",

  fail:
    "Failure is inevitable at scale. The patterns: circuit breakers (stop hammering a failing service), bulkheads (isolate failures), retries with exponential backoff, fallbacks (serve stale cache when DB is down), and health checks that remove sick nodes automatically. Jeff Dean's tail latency problem: the slowest 1% of requests drag down the 99th percentile for everyone.",

  api:
    "APIs are contracts between systems. REST uses HTTP verbs + resources. GraphQL lets clients specify exactly what data they need. gRPC uses Protocol Buffers for blazing-fast binary serialization. The key value: frontend and backend can evolve independently. Twitter's API serves 300B requests/day. Good API design is one of the highest-leverage architectural decisions.",

  db:
    "Databases trade off between consistency and availability (CAP theorem). PostgreSQL prioritizes consistency — every read sees the latest write. For scale: read replicas handle 70–80% of traffic (mostly reads), while the primary handles writes. When you outgrow one machine: shard by user ID range, or switch to CockroachDB or Spanner.",
};

// ── Context-aware simulation insights ────────────────────────────────────────
// Atlas picks one randomly to avoid repetition.

const INSIGHTS = {
  hit: [
    'That cache hit saved ~131ms. At 10,000 req/s, that difference is the line between a fast product and an unusably slow one.',
    'Cache hits are essentially free — the CDN served that response without touching your database at all.',
    'Your Redis layer just absorbed a request that would have cost 10× more if it hit PostgreSQL. This is why cache hit rate is one of the most important metrics to watch.',
  ],
  miss: [
    'Cache miss — the request traveled all the way to PostgreSQL. Notice the latency: 12ms → 143ms. That\'s 12× slower for the same data.',
    'This is why cache hit rate matters. An 80% hit rate means 20% of your requests pay full DB cost. At scale, that\'s the difference between 2 DB servers and 20.',
    'After this miss, Redis will cache the result — the next identical request will be a 12ms hit. That\'s cache warming in action.',
  ],
  dbfail: [
    'Your database just went offline. In production: requests fail, users see errors, and on-call engineers get paged. Read replicas and automated failover exist to prevent exactly this.',
    'DB failure cascades fast — API timeouts, cache stampede on recovery, error spikes. This is what circuit breakers and runbooks are for. The best time to prepare is before the outage.',
  ],
};

// Per-node insights when a user clicks a node — Atlas becomes a tour guide
const NODE_INSIGHTS = {
  user:  'Every architecture exists to serve this node. Always design from the user backwards — what latency, reliability, and consistency do they actually need?',
  cdn:   'The CDN sits between every user and your origin. It\'s your first line of defense against latency and DDoS. A good CDN makes your app feel local to every user on earth.',
  lb:    'The load balancer is invisible to users but critical to scale. Without it, one busy server is your ceiling. With it, you can add capacity horizontally — no downtime, no migration.',
  api:   "Keep this stateless — any instance should handle any request. That's the key to horizontal scaling. Stateful APIs are a scaling trap that's very expensive to escape later.",
  cache: 'Redis is one of the highest-leverage components in any architecture. A cache hit costs ~0.1ms. A DB query costs 10–100ms. At scale, that gap is the difference between 1 DB server and 50.',
  db:    'The database is the source of truth. Everything else is a derivative. Treat it as your most precious resource — cache aggressively, query sparingly, replicate carefully.',
};

// ── Engine ────────────────────────────────────────────────────────────────────

export class AtlasEngine {
  // Context lets Atlas respond to the current architecture state, not just keywords
  #ctx = { lastScenario: null, selectedNode: null, failures: 0 };
  #cooldown = false; // throttle auto-insights so Atlas doesn't spam

  constructor() {
    bus.on('sim:complete', ({ scenario }) => {
      this.#ctx.lastScenario = scenario;
      this.#maybeInsight(INSIGHTS[scenario]);
    });

    bus.on('sim:failure', () => {
      this.#ctx.failures++;
      // Always emit on failure — it's the most educational moment
      this.#emitInsight(INSIGHTS.dbfail, 'sim');
    });

    bus.on('node:selected', ({ id }) => {
      this.#ctx.selectedNode = id;
      const text = NODE_INSIGHTS[id];
      if (text) bus.emit('atlas:insight', { text, trigger: 'node' });
    });
  }

  /**
   * Respond to a user's text question.
   * Returns a string — the caller decides where to display it.
   */
  ask(question) {
    const q = question.toLowerCase();
    if (q.match(/cdn|edge|cloudflare/))           return KB.cdn;
    if (q.match(/cach|redis|memcach/))             return KB.cache;
    if (q.match(/load.?balanc|lb|nginx|haprox/))  return KB.lb;
    if (q.match(/netflix/))                        return KB.netflix;
    if (q.match(/twitter|tweet/))                  return KB.twitter;
    if (q.match(/fail|down|outage|crash/))         return KB.fail;
    if (q.match(/api|rest|graphql|grpc/))          return KB.api;
    if (q.match(/database|db|postgres|sql/))       return KB.db;
    if (q.match(/hi|hello|hey/))
      return "Hey! I'm Atlas — your systems design guide. Click any node to explore it, or ask me about CDNs, caching, load balancers, databases, or how companies like Netflix and Twitter solve scale.";
    if (q.match(/scale|design|architect/))
      return "The scale playbook: find your bottleneck (usually the DB), cache above it, use read replicas, shard when you outgrow one machine, and use async queues (Kafka, SQS) to decouple bursty workloads. What are you designing?";
    return "In distributed systems, the answer almost always involves CAP theorem tradeoffs — consistency, availability, and partition tolerance. Ask me about a specific component or company (Netflix, Twitter, Uber) for a concrete deep-dive.";
  }

  // ── Private ───────────────────────────────────────────────────

  #maybeInsight(pool) {
    if (this.#cooldown) return;
    this.#emitInsight(pool, 'sim');
    this.#cooldown = true;
    setTimeout(() => { this.#cooldown = false; }, 7000);
  }

  #emitInsight(pool, trigger) {
    if (!pool?.length) return;
    const text = pool[Math.floor(Math.random() * pool.length)];
    bus.emit('atlas:insight', { text, trigger });
  }
}
