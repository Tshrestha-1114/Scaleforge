/**
 * CompanyDiveEngine — data for Company Deep Dive mode.
 *
 * Each company is a guided walkthrough of real architectural decisions,
 * tied back to the modules the player has learned.
 * Sections alternate between reading, diagrams, and Socratic questions.
 */

export const COMPANIES = [
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 'netflix',
    name: 'Netflix',
    logo: '🎬',
    tagline: 'Streaming to 238M subscribers across 190 countries',
    theme: 'cdn',
    color: '#E50914',
    accentColor: '#FF6B6B',
    requiredModules: ['caching', 'cdn'],
    stats: [
      { label: 'Subscribers',    value: '238M' },
      { label: 'Daily streams',  value: '1B+' },
      { label: 'CDN bandwidth',  value: '150 Tbps' },
      { label: 'Cache hit rate', value: '95%+' },
    ],
    teaser: 'Netflix serves 15% of the world\'s internet traffic. Every engineering decision at this scale is worth studying.',
    sections: [
      {
        id: 'scale',
        type: 'explainer',
        title: 'The Scale Problem',
        icon: '📡',
        body: `In 2007, Netflix mailed DVDs. By 2023, they stream to 238 million subscribers simultaneously.

The engineering challenge: delivering the same video file to millions of users across 190 countries — without lag, buffering, or a single point of failure.

A traditional server setup would collapse under this load. A single 4K stream is 25 Mbps. Multiply that by 238 million concurrent viewers. You'd need a data center the size of a small city.

Netflix's answer was radical: **don't serve video from your servers at all**.`,
        keyInsight: 'At massive scale, moving content closer to users is cheaper than buying more servers.',
        callout: { type: 'stat', text: 'If Netflix served video from a single data center, a transatlantic cable would saturate in under 3 minutes.' },
      },
      {
        id: 'open_connect',
        type: 'explainer',
        title: 'Open Connect: Netflix\'s Custom CDN',
        icon: '🌐',
        body: `In 2012, Netflix built Open Connect — their own global CDN.

Instead of paying Akamai or Cloudflare, they placed custom hardware appliances directly inside ISP networks. These Open Connect Appliances (OCAs) are rack-mounted servers with 100–250TB of storage that live in your internet provider's building.

When you press play on Stranger Things, the video comes from an OCA two miles from your home — not a Netflix data center 3,000 miles away.

**How it works:**
1. Netflix pre-populates OCAs with popular content every night during off-peak hours
2. Your Netflix client pings the nearest OCA first
3. If the OCA has the file (cache hit), it streams directly to you
4. Only misses fall back to Netflix's origin servers`,
        keyInsight: 'Netflix pre-positions content rather than reacting to requests. This inverts the traditional CDN model.',
        callout: { type: 'module', moduleId: 'cdn', text: 'You learned this in CDN → how geographic caching eliminates round-trip latency.' },
      },
      {
        id: 'caching_layers',
        type: 'explainer',
        title: 'Three Layers of Caching',
        icon: '⚡',
        body: `Netflix uses caching at every layer — not just for video:

**Layer 1 — EVCache (in-memory, global)**
Built on Memcached. Stores user data: viewing history, recommendations, account info. 30 million operations per second. Response time: ~1ms.

**Layer 2 — Open Connect (edge, video)**
The CDN appliances. Stores video segments. Cache hit rate: 95%+. Response time: ~5ms (local network).

**Layer 3 — Client-side (device)**
Your Netflix app buffers the next 30 seconds of video into device memory. Even if your internet drops for 10 seconds, playback continues uninterrupted.

Each layer has different TTLs, eviction policies, and consistency requirements.`,
        keyInsight: 'Caching is not a single thing — Netflix has dedicated caching systems for each data type, each optimized differently.',
        callout: { type: 'module', moduleId: 'caching', text: 'You saw this pattern in Caching → different eviction policies for different access patterns.' },
      },
      {
        id: 'resilience',
        type: 'explainer',
        title: 'Chaos Engineering: Breaking Things on Purpose',
        icon: '💥',
        body: `Netflix invented Chaos Monkey in 2011 — a tool that randomly kills production servers during business hours.

The logic: if your system can't survive random failures in production, it will eventually fail when you least expect it. Better to fail predictably on your terms than catastrophically at 2AM.

The Simian Army (the broader toolkit) includes:
- **Chaos Monkey** — kills random EC2 instances
- **Latency Monkey** — injects artificial delays in service calls
- **Chaos Gorilla** — simulates an entire AWS availability zone going down
- **Doctor Monkey** — checks instance health metrics and removes unhealthy nodes

Netflix's services are designed to degrade gracefully. If the recommendation engine is down, you still get video — just with generic suggestions instead of personalized ones.`,
        keyInsight: 'Resilience isn\'t about preventing failures. It\'s about making your system fail gracefully when failures happen.',
        callout: { type: 'stat', text: 'Netflix\'s Chaos Engineering approach is now an industry standard — Google, Amazon, and Microsoft all run similar programs.' },
      },
      {
        id: 'interview_q',
        type: 'question',
        title: 'Interview Question',
        icon: '🎓',
        prompt: 'A Netflix interviewer asks: "We need to add a feature where users can download movies for offline viewing. The files are 2–10GB each. How would you design the download system?"',
        hints: ['Think about where downloads should be served from', 'Consider resumable downloads — what if the user loses connection at 80%?', 'What happens when a movie\'s license expires but a user has it downloaded?'],
        keywords: ['cdn', 'edge', 'range', 'byte', 'chunk', 'resume', 'drm', 'license', 'expiry', 'ttl', 'expire', 'token', 'presign', 's3', 'offset', 'parallel'],
        responseGood: 'Strong answer. Key points: serve from Open Connect edge nodes (same CDN), use HTTP Range requests for resumable downloads, store a download token with expiry that matches the license window. DRM validation happens at play-time, not download-time.',
        responseWeak: 'Think about where the file should come from (hint: Netflix already has a global distribution system for large video files) and what "offline" means for DRM licenses that expire.',
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 'uber',
    name: 'Uber',
    logo: '🚗',
    tagline: 'Matching 5M daily trips in real-time across 10,000 cities',
    theme: 'learn',
    color: '#000000',
    accentColor: '#00D4AA',
    requiredModules: ['caching'],
    stats: [
      { label: 'Daily trips',     value: '28M' },
      { label: 'Cities',          value: '10,000+' },
      { label: 'GPS updates/sec', value: '1M+' },
      { label: 'Match latency',   value: '<500ms' },
    ],
    teaser: 'Uber\'s core problem is deceptively simple: match a rider to the nearest driver in under a second. At global scale, this is one of the hardest real-time systems ever built.',
    sections: [
      {
        id: 'matching',
        type: 'explainer',
        title: 'The Matching Problem',
        icon: '📍',
        body: `Every second, Uber's system must:

1. Know the exact location of every driver on Earth (updated every 4 seconds)
2. When a rider requests a trip, find the nearest available driver
3. Calculate ETAs for the top candidates
4. Send a match request to the best driver
5. Do all of this in under 500ms

Globally, Uber processes over **1 million GPS location updates per second**. Storing and querying this in a traditional relational database would be catastrophically slow.`,
        keyInsight: 'Uber\'s location system is essentially a real-time spatial index that must survive constant writes and millisecond reads simultaneously.',
        callout: { type: 'stat', text: 'During New Year\'s Eve in NYC, Uber sees a 10× traffic spike. The system must handle this without pre-scaling.' },
      },
      {
        id: 'geospatial',
        type: 'explainer',
        title: 'Google S2: Dividing the World into Cells',
        icon: '🗺',
        body: `Uber uses Google S2 to partition the Earth's surface into a hierarchy of cells — like a quad-tree over the globe.

Each cell has an ID. A driver's location maps to a cell. When a rider requests a trip, Uber searches outward from the rider's cell in concentric rings until it finds enough available drivers.

**Why this matters for caching:**
Cell IDs are stable. A driver in Times Square maps to the same cell ID whether it's 2PM or 2AM. This means:
- Driver supply per cell can be cached
- Historical demand per cell can be precomputed
- Surge pricing can be calculated cell-by-cell in real time

Uber stores driver-to-cell mappings in Redis (in-memory), refreshed every 4 seconds. The cache TTL matches the GPS update interval — so the data is always fresh enough to be useful.`,
        keyInsight: 'Geospatial partitioning converts a "nearest neighbor" problem into a cache-friendly key lookup.',
        callout: { type: 'module', moduleId: 'caching', text: 'The TTL=4s matches GPS update frequency — the same TTL alignment you studied in Caching.' },
      },
      {
        id: 'schemaless',
        type: 'explainer',
        title: 'Schemaless: Uber\'s Custom Database',
        icon: '🗄',
        body: `By 2016, Uber had outgrown MySQL. Trips involve dozens of state transitions — requested, accepted, en route, arrived, completed — and each needs to be durable and queryable.

Uber built Schemaless — a sharded MySQL system with a document-oriented interface. Key design decisions:

**Cell-based sharding:** Data is partitioned by a "row key" hashed across shards. A trip's entire lifecycle lives on one shard, so queries never need to cross nodes.

**Append-only writes:** Uber never updates rows. They append new state entries. The current state is always the latest entry. This means:
- No write conflicts
- Full audit trail of every state transition
- Easy replication (just replay the append log)

**Dual-write during migration:** When Uber later migrated to a new system, they wrote to both old and new databases simultaneously for months, validating consistency before cutting over.`,
        keyInsight: 'Append-only storage and cell-based sharding let Uber scale writes linearly without cross-shard transactions.',
        callout: { type: 'stat', text: 'Uber\'s Schemaless handles over 1M writes per second across their trip data.' },
      },
      {
        id: 'surge',
        type: 'explainer',
        title: 'Surge Pricing: Real-Time Supply/Demand',
        icon: '📈',
        body: `Surge pricing is Uber's mechanism for balancing supply and demand in real time.

The system continuously calculates a surge multiplier per S2 cell:
- Monitor: riders requesting / drivers available per cell per minute
- If ratio exceeds threshold: increase multiplier (e.g., 2.1×)
- Higher prices attract more drivers into the cell
- At equilibrium, surge drops back to 1×

**The engineering challenge:** surge calculations must complete in under 100ms to feel responsive in the app.

Uber precomputes demand forecasts using historical trip data (ML models trained on past patterns). These forecasts are cached per cell with a 5-minute TTL — fresh enough to be useful, stale enough to not thrash the cache constantly.

Real-time corrections are applied on top of the forecasts as live data streams in.`,
        keyInsight: 'Surge pricing is a feedback control loop operating on cached geospatial data — not a live database query.',
        callout: { type: 'module', moduleId: 'caching', text: 'Precomputed forecasts + short TTL = the write-through caching pattern from the Caching module.' },
      },
      {
        id: 'interview_q',
        type: 'question',
        title: 'Interview Question',
        icon: '🎓',
        prompt: 'An Uber interviewer asks: "Design a system that shows a rider the real-time location of their driver on a map, updated every 2 seconds, for 10 million concurrent active trips."',
        hints: ['How often does the driver\'s phone send GPS updates?', 'How do you push updates to the rider\'s app without them polling?', 'What happens if a driver\'s phone loses signal for 30 seconds?'],
        keywords: ['websocket', 'push', 'poll', 'sse', 'server-sent', 'pubsub', 'pub/sub', 'redis', 'fanout', 'queue', 'mqtt', 'geohash', 'cell', 'interpolat', 'dead reckoning', 'last known', 'stale'],
        responseGood: 'Excellent. Key components: driver app pushes GPS every 4s via WebSocket (not polling), server stores in Redis with TTL=5s, rider app subscribes to a per-trip channel via WebSocket/SSE, server fans out driver updates to rider channels. Handle signal loss with dead reckoning (interpolate last known velocity).',
        responseWeak: 'Think about the communication direction — who pushes and who receives? Polling 10M clients every 2s would overwhelm any server. There\'s a push-based pattern that scales much better here.',
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 'discord',
    name: 'Discord',
    logo: '💬',
    tagline: '19M concurrent users in persistent real-time chat rooms',
    theme: 'interview',
    color: '#5865F2',
    accentColor: '#a5b4fc',
    requiredModules: ['caching'],
    stats: [
      { label: 'Concurrent users',   value: '19M' },
      { label: 'Messages/day',       value: '4B' },
      { label: 'Servers (guilds)',    value: '19M+' },
      { label: 'Message read ratio', value: '50:1' },
    ],
    teaser: 'Discord\'s hardest problem isn\'t sending messages — it\'s reading them. 50 reads for every write means their storage architecture is entirely optimized for read performance.',
    sections: [
      {
        id: 'read_heavy',
        type: 'explainer',
        title: 'The Read-Heavy Problem',
        icon: '📖',
        body: `Discord's message load is asymmetric: for every message sent, there are roughly 50 message reads.

When you open a channel with 100,000 messages and scroll up, Discord has to serve that message history fast — ideally in under 100ms.

**Early architecture (PostgreSQL):**
Discord started with a single PostgreSQL database. By 2017, they had 100 million messages and queries were taking seconds. The "recent messages" query — fetch the last 50 messages for a channel — required a full table scan on a billion-row table.

Indexes helped but couldn't solve the fundamental problem: the data was too big and too hot for a single RDBMS to handle.`,
        keyInsight: 'When read latency becomes a product problem, the answer is almost always caching — but only after understanding the access patterns.',
        callout: { type: 'stat', text: 'Discord\'s message table hit 1 billion rows in 2017. By 2023, it was over 4 trillion rows.' },
      },
      {
        id: 'cassandra',
        type: 'explainer',
        title: 'Cassandra: Optimized for Discord\'s Access Pattern',
        icon: '🏛',
        body: `Discord migrated to Apache Cassandra — a wide-column distributed database designed for time-series data.

**Why Cassandra fits Discord:**
- Messages are almost always read by channel + time range ("last 50 messages in channel X")
- Messages are almost never updated or deleted
- Writes happen at high, sustained volume (4B messages/day)
- High availability matters more than strict consistency

**Discord's Cassandra schema:**
\`\`\`
(channel_id, bucket, message_id) → message_data
\`\`\`
- Partition key: channel_id + time bucket (e.g., per month)
- Clustering key: message_id (Snowflake ID, time-ordered)
- All messages in a channel-month live on the same node

This means fetching the last 50 messages is a single-node, sequential disk read — no joins, no indexes, just reading the tail of a sorted partition.`,
        keyInsight: 'Discord picked Cassandra not because it\'s the "best" database, but because its data model matches Discord\'s exact access pattern.',
        callout: { type: 'stat', text: 'Discord later moved to ScyllaDB (Cassandra-compatible, written in C++) and reduced p99 latency from 40ms to 15ms.' },
      },
      {
        id: 'message_cache',
        type: 'explainer',
        title: 'Caching Messages: The Hot/Cold Split',
        icon: '🔥',
        body: `Not all Discord channels are equally active. A server with 1M members might have a #general channel getting thousands of messages per minute — and a #rules channel that hasn't been updated in 3 years.

**Discord's approach:**
- Recent messages (last 30 days) are cached aggressively in Redis
- Hot channels get dedicated cache shards
- Cold channels are fetched from Cassandra on demand, then cached for 5 minutes
- Very cold data (>1 year old) is archived to cheaper object storage

**Cache invalidation:**
When a message is deleted or edited, Discord broadcasts a cache invalidation event to all cache nodes via pub/sub. This ensures that deleted messages don't linger in caches — a compliance requirement for their GDPR obligations.`,
        keyInsight: 'The hot/cold split lets Discord spend memory budget on the 1% of channels that get 90% of reads.',
        callout: { type: 'module', moduleId: 'caching', text: 'This is the LRU eviction pattern from the Caching module — hot data stays warm, cold data gets evicted.' },
      },
      {
        id: 'websockets',
        type: 'explainer',
        title: 'Gateway: 19M Persistent WebSocket Connections',
        icon: '⚡',
        body: `Discord's most unusual engineering challenge isn't storage — it's connections.

When you open Discord, your client maintains a persistent WebSocket connection to a Gateway server. This connection stays open as long as you're online. With 19M concurrent users, Discord maintains 19M open TCP connections simultaneously.

**The challenge:**
Each connection consumes file descriptors, memory, and CPU. A single server can handle ~65,000 connections. To handle 19M, you need ~300 servers — but these servers are mostly idle, just keeping connections alive.

**Discord's solution:**
Gateway servers are stateless — they only route messages. Your connection state (which guilds you're in, your presence status) is stored in a distributed session store (Redis Cluster).

When you send a message, the Gateway server looks up which other connections need to receive it, then fans out the delivery. For a message in a 500,000-member server, this might mean 100,000 simultaneous WebSocket writes.`,
        keyInsight: '19M idle connections require different engineering than 19M active requests. Stateless gateways + shared session state is the pattern.',
        callout: { type: 'stat', text: 'Discord\'s Rust rewrite of their message fanout service reduced memory per connection from 2MB to 0.5MB — 4× improvement.' },
      },
      {
        id: 'interview_q',
        type: 'question',
        title: 'Interview Question',
        icon: '🎓',
        prompt: 'A Discord interviewer asks: "A popular server with 800,000 members is getting spam-attacked — 10,000 messages per second from bots. Your database is melting. Walk me through how you\'d protect the system in the next 30 minutes."',
        hints: ['What\'s the first thing you can do without a deploy?', 'How do you distinguish bots from real users?', 'What do you sacrifice to keep the system alive for real users?'],
        keywords: ['rate limit', 'throttle', 'circuit breaker', 'block', 'ban', 'queue', 'buffer', 'drop', 'shed', 'backpressure', 'token bucket', 'leaky', 'identify', 'pattern', 'heuristic', 'temp', 'feature flag'],
        responseGood: 'Solid incident response. Immediate: rate limit writes per user-per-channel (token bucket, 5 msg/sec), enable write shedding at the gateway (drop messages when DB queue > threshold). Short-term: identify bot accounts via message pattern analysis, mass-ban via admin tooling. Feature flag to disable message history for the affected server temporarily.',
        responseWeak: 'Think about what you can do RIGHT NOW without a code deploy. Hint: rate limiting and circuit breakers can often be configured at runtime via feature flags. What\'s the fastest lever you have?',
      },
    ],
  },
];
