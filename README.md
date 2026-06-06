# ⬡ ScaleForge — System Design Academy

**The Duolingo, SimCity, and LeetCode of System Design.**

> Learn distributed systems by breaking them, fixing them, and defending your decisions under pressure.

🌐 **Live Demo:** [scaleforge-83v.pages.dev](https://scaleforge-83v.pages.dev)

---

## What Is ScaleForge?

ScaleForge is an interactive system design learning platform. Instead of reading textbooks, you learn by doing — breaking real production systems, fixing live incidents at 3 AM, and answering interview questions the same way you would in a real engineering interview.

Every concept is taught through experience, not explanation.

---

## Features

### 🎓 Six Learning Modules
Each module follows a six-stage loop: **Learn → Watch → Break → Fix → Interview → Score**

| Module | Status | Concepts |
|---|---|---|
| ⚡ Caching | ✅ Available | Cache Hit/Miss, TTL, Thundering Herd, Eviction Policy |
| 🌐 CDN | ✅ Available | Edge Networks, Cache-Control, Geographic Routing, Origin Offload |
| ⚖ Load Balancing | ✅ Available | Round Robin, Least Connections, Health Checks, Sticky Sessions |
| 🗄 Databases | 🔒 Coming Soon | Read Replicas, Sharding, Indexes, N+1 Queries |
| 🔗 Distributed Systems | 🔒 Coming Soon | CAP Theorem, Eventual Consistency, Consensus |
| 📈 Scalability | 🔒 Coming Soon | Horizontal Scaling, Queues, Backpressure |

Modules unlock sequentially — completing Caching unlocks CDN, and so on.

### ⏱ Timed Fix-It Mode
A game-like incident recovery mode. Stabilize a production system before the countdown hits zero. Wrong actions cost penalty seconds.

- **Cache OOM Crash** (MEDIUM, 180s) — Redis was killed 4 minutes ago. DB is on fire.
- **Thundering Herd** (HARD, 150s) — 50,000 users hit simultaneously after a deploy.
- **CDN Cache Poisoning** (EXPERT, 120s) — Malicious responses cached across 140 PoPs globally.

Graded S / A / B / C based on how quickly and cleanly you resolve each incident.

### 🏢 Company Deep Dives
Guided walkthroughs of real production architectures at scale.

- **Netflix** — How they stream to 238M subscribers (Open Connect CDN, EVCache, Chaos Engineering)
- **Uber** — Matching 28M daily trips in real time (Google S2 cells, Schemaless DB, surge pricing)
- **Discord** — 19M concurrent WebSocket connections (Cassandra, hot/cold cache split, Gateway routing)

Each dive ends with a real interview question evaluated by Atlas.

### 🤖 Atlas — AI Systems Mentor
Rule-based Socratic mentor that never gives you the answer directly. If you're on the right track, it confirms and pushes further. If you're off track, it redirects with a question that points you toward the gap in your thinking.

### 🌌 Cosmic Visual System
Every context switch triggers a galactic sector transition with a wormhole flash animation. Ten distinct themes map to different learning contexts — Aurora Nebula for Caching, Cosmic Storm for Break stages, Command Center for interviews. All panels use glassmorphism with the star field visible behind them.

### 🔬 Other Tools
- **Incident Lab** — Trigger major production failures and watch the system respond
- **Interview Mode** — 20+ standalone system design questions
- **CAP Theorem Simulator** — Toggle CP/AP mode, trigger network partitions in real time
- **Request Trace** — Full distributed trace for every simulation (DNS → TLS → CDN → LB → API → Cache → DB)

---

## How It Works — The Six Stages

### 1. Learn 📖
First-principles explanations that start with *why* before *how*. Concept flip cards, real-world analogies, and "what senior engineers know" sections.

### 2. Watch 👁
The 3D architecture visualization comes alive with guided annotations. Watch a cache hit, a cache miss, and a thundering herd play out in real time.

### 3. Break 💥
Three sequential production incidents per module. Metrics update live. Node colors change on the 3D visualization. You diagnose what went wrong with multiple-choice questions and a root cause reveal.

### 4. Fix 🔧
It's 4 AM. Pick the right mitigation from four choices. Wrong choices don't just fail — the metrics get visibly worse, showing you *why* the wrong answer was wrong.

### 5. Interview 🎓
Atlas conducts a free-text Socratic interview. Four questions per module, each with a push-back challenge if you answer well. No multiple choice — you type real answers.

### 6. Score 🏆
Concepts mastered, a quote from a real engineer, and the next module unlocks with an animation.

---

## Tech Stack

- **Three.js r128** — 3D architecture visualization (CDN global, no bundler)
- **Native ES Modules** — no webpack, no build step
- **2D Canvas** — CosmicEngine overlay for nebula/particle effects
- **localStorage** — progress persistence across sessions
- **Cloudflare Pages** — static hosting, zero config deployment

No framework. No dependencies installed. No build step. Open `index.html` and it runs.

---

## Running Locally

```bash
# Clone the repo
git clone https://github.com/Tshrestha-1114/Scaleforge.git
cd Scaleforge

# Serve with any static file server
npx serve . -p 4321
# or
python3 -m http.server 4321
```

Then open `http://localhost:4321` in your browser.

> ⚠️ Must be served over HTTP — ES modules don't work from `file://` directly.

---

## Project Structure

```
Scaleforge/
├── index.html                  # Entry point
├── main.js                     # App bootstrap + engine wiring
├── engines/
│   ├── EventBus.js             # Pub/sub event system
│   ├── LearningEngine.js       # Module data + progression + unlock gates
│   ├── ArchitectureEngine.js   # 3D node management
│   ├── SimulationEngine.js     # Request simulation logic
│   ├── MetricsEngine.js        # Live metrics state
│   ├── AtlasEngine.js          # Rule-based AI mentor
│   ├── TimedFixEngine.js       # Timed Fix-It game logic
│   ├── CompanyDiveEngine.js    # Company deep dive content
│   ├── IncidentEngine.js       # Incident Lab scenarios
│   ├── CAPEngine.js            # CAP theorem simulator
│   ├── TraceEngine.js          # Distributed trace generation
│   └── LatencyEngine.js        # Latency histogram
├── render/
│   ├── EnvironmentRenderer.js  # Three.js starfield + nebulae + camera
│   ├── CosmicEngine.js         # 2D canvas cosmic overlay + themes
│   └── PacketRenderer.js       # Animated request packets
└── ui/
    ├── Sidebar.js              # Navigation + module unlock states
    ├── LearningPanel.js        # All 6 stage UIs
    ├── TimedFixPanel.js        # Timed Fix-It game UI
    ├── CompanyDivePanel.js     # Company deep dive reader
    ├── IncidentPanel.js        # Incident Lab UI
    ├── InterviewPanel.js       # Standalone interview mode
    └── TracePanel.js           # Request trace waterfall
```

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `1` | Fire Cache Hit simulation |
| `2` | Fire Cache Miss simulation |
| `3` | Trigger DB Failure |
| `A` | Toggle Auto Mode |
| `Escape` | Close info panel |

---

## Roadmap

- [ ] Databases module (Read Replicas, Sharding, N+1 Queries)
- [ ] Distributed Systems module (CAP, Consensus, Network Partitions)
- [ ] Scalability module (Queues, Backpressure, Horizontal Scaling)
- [ ] More Company Deep Dives (Stripe, Airbnb, Twitter/X)
- [ ] Global leaderboard for Timed Fix-It scores
- [ ] Multiplayer incident response (coming later)

---

## License

MIT — feel free to fork, learn from, and build on this.

---

*Built with Three.js, vanilla ES modules, and a lot of 3 AM incident retrospectives.*
