# ScaleForge: Design and Implementation of an Interactive System Design Learning Platform

**Tahsin Nayeem Shrestha**
Stony Brook University
tahsin.shrestha@stonybrook.edu

---

## Abstract

This paper documents the design and full-stack implementation of ScaleForge, an interactive web-based platform for learning distributed systems engineering through experiential simulation rather than passive instruction. The platform presents production-grade infrastructure concepts — caching, content delivery networks, load balancing, distributed databases — through a six-stage pedagogical loop: conceptual reading, guided observation, incident diagnosis, mitigation selection, Socratic interview, and scored completion. The system combines a Three.js three-dimensional architecture visualization, a rule-based AI mentor operating without external API dependencies, a real-time incident simulation engine, and a cosmic visual identity system that uses thematic transitions to signal context changes. All components are implemented in native ES modules with no build toolchain, deployed as a static application on Cloudflare Pages. The paper covers the motivation for the approach, the pedagogical framework, the technical architecture of each engine, the visual design system, and the challenges encountered during implementation.

---

## 1. Introduction

System design is one of the most practically important and pedagogically neglected areas of software engineering education. University curricula teach algorithms, data structures, and programming languages with rigorous formalism. Yet the skills most valued in senior engineering roles — designing distributed systems, reasoning about failure modes, making architecture tradeoffs under uncertainty — are almost entirely absent from formal coursework.

The dominant learning resources for system design are passive: textbook chapters, YouTube videos, blog posts, and interview prep guides. These formats have two structural problems. First, they describe systems without letting the learner interact with them. Reading about a cache miss storm is categorically different from watching one happen in real time, diagnosing its cause, and choosing the correct mitigation while a timer counts down. Second, they present knowledge as facts to be memorized rather than reasoning patterns to be internalized. A learner who has read about the thundering herd problem may still not be able to recognize it when they encounter a real symptom (p99 latency spike, database CPU saturation, healthy cache server) during an incident.

ScaleForge is built on the premise that system design intuition is developed through experience — specifically, through the experience of things going wrong. The platform forces the learner into the role of the on-call engineer: observing symptoms, forming hypotheses, selecting interventions, and living with the consequences of wrong choices. The goal is not to teach the correct answer to a set of questions. The goal is to build the pattern recognition that allows a learner to reason correctly about system design problems they have never seen before.

The platform is named ScaleForge — a reference to the process of forging metal, which requires repeated application of heat and pressure. The name reflects the belief that engineering intuition is not transmitted through reading; it is developed through repeated exposure to real problems.

---

## 2. Pedagogical Framework

### 2.1 The Six-Stage Learning Loop

Each module in ScaleForge follows a six-stage progression designed to move the learner from conceptual understanding to demonstrated competence.

**Stage 1: Learn.** The learner encounters the concept through explanatory prose and interactive concept cards. Critically, the Learn stage begins with the *why* before the *what*. The Caching module does not begin with "Redis is an in-memory key-value store." It begins with the question: why is reading from RAM 100,000 times faster than reading from a database? The answer to that question — the physics of memory access — is what gives caching its meaning. A learner who understands the underlying reason will be able to reason about caching in novel contexts. A learner who has only memorized the definition will not.

**Stage 2: Watch.** The learner observes the concept operating in a live three-dimensional simulation. Annotated steps explain what is happening at each moment and why. This stage exists because reading about a system and watching it behave are different cognitive experiences. The Watch stage is not passive video — it fires real simulations in the Three.js visualization, with live metric updates, so the learner observes the same dashboard they will later need to diagnose.

**Stage 3: Break.** Three sequential production incidents play out in real time. The learner watches metrics degrade — latency climbing, error rate increasing, cache hit rate collapsing — and then diagnoses the root cause from a set of multiple-choice options. Each incident is carefully designed to present a realistic symptom pattern that points to a specific failure mode. The correct option requires understanding the mechanism, not pattern-matching on keywords. The reveal after each diagnosis explains the causal chain in depth.

**Stage 4: Fix.** The learner is placed at 4 AM, facing a broken production system, with four possible interventions. The correct intervention recovers the system; the incorrect interventions make things worse in specific, instructive ways. This stage is designed around the insight that knowing what to do is different from knowing what *not* to do. A learner who has watched the database connection pool explode after a well-intentioned misconfiguration will not forget that lesson.

**Stage 5: Interview.** Atlas, the platform's AI mentor, conducts a free-text Socratic interview. There are no multiple choice options. The learner must articulate their understanding in their own words — the same task they will face in a real engineering interview. Atlas responds contextually based on keyword scoring: if the learner demonstrates understanding, Atlas confirms and immediately challenges further with a harder follow-up question. If the answer is weak or incomplete, Atlas redirects without giving away the answer.

**Stage 6: Score.** The learner sees a completion summary — concepts mastered, a quotation from a practicing engineer — and the next module unlocks with a visual animation. The unlock system creates a sense of progression and ensures that each module's concepts are prerequisites for the next.

### 2.2 The Role of Consequence

The most important pedagogical decision in ScaleForge is the consequence system in the Fix stage. Many educational platforms teach through immediate feedback: you chose B, B is incorrect, the correct answer is D. ScaleForge teaches through simulation: you chose to increase the database connection pool. The metrics update. Error rate jumps from 34% to 61%. Throughput drops. The visual indicators on the dashboard turn a deeper red.

This design is deliberate. Human memory is strongly influenced by emotional salience. An engineer who has watched a bad decision make a system catastrophically worse — even in simulation — will remember that pattern viscerally. The consequence simulation encodes the lesson in a different part of the brain than a text explanation of the same fact.

### 2.3 The Timed Fix-It Mode

Beyond the module loop, the Timed Fix-It mode introduces time pressure as an additional pedagogical variable. Real production incidents are managed under time pressure. The cognitive load of an incident is not just diagnostic — it includes the stress of knowing that every second of wrong action is a second of user-facing degradation. Timed Fix-It simulates this by making wrong choices subtract seconds from the countdown. A 40-second penalty for choosing the wrong mitigation is not merely punitive; it mirrors the real cost of pursuing an incorrect hypothesis for several minutes before abandoning it.

The grading system (S, A, B, C) rewards clean, fast diagnosis over lucky guessing. A learner who chooses the right mitigation immediately and has 115 seconds remaining scores higher than a learner who makes one wrong choice, recovers, and finishes with 20 seconds left. This incentivizes the formation of correct diagnostic hypotheses before taking action.

---

## 3. System Architecture

ScaleForge is organized as a collection of independent engines communicating through a central publish-subscribe event bus. This architecture was chosen to maintain separation of concerns: the simulation logic does not know about the UI, the UI does not know about the rendering layer, and the rendering layer does not know about the learning progression system. New modules can be added as pure data configuration without modifying any engine or UI logic.

### 3.1 EventBus

The EventBus is a minimal publish-subscribe system that serves as the sole communication channel between engines. It exposes two methods: `bus.emit(event, payload)` and `bus.on(event, callback)`. No engine holds a reference to any other engine. This design makes each engine independently testable and allows the system to grow without accumulating circular dependencies.

Key events in the system include:

- `learning:module_opened` — fired when a learner opens a module
- `learning:stage_changed` — fired when the active stage changes
- `learning:module_complete` — fired when the score stage completes
- `learning:module_unlocked` — fired when the next module in the chain becomes available
- `sim:start`, `sim:complete`, `sim:failure` — simulation lifecycle
- `metrics:updated` — live metrics state update
- `timedfix:tick`, `timedfix:action_result`, `timedfix:win` — Timed Fix-It game events
- `cosmic:theme` — triggers a galactic sector transition in the visual system

### 3.2 LearningEngine

The LearningEngine is the central data store for module content and learner progression. It serves two distinct roles.

The first role is content configuration. All module content — the prose of the Learn stage, the simulation parameters of the Watch stage, the scenario descriptions and diagnostic options of the Break stage, the mitigation choices and consequence metrics of the Fix stage, the interview questions and keyword lists of the Interview stage — lives in the LearningEngine as a declarative data structure. This means that adding a new module requires zero changes to the UI layer or any engine; it requires only a new entry in the MODULES array following the established schema.

The second role is progression management. The engine tracks which stages a learner has completed, which stage they are currently on, and whether each module has been fully completed. This state is persisted to localStorage so that learners can return to the platform and resume where they left off.

The module unlock chain is implemented through a MODULE_CHAIN array that defines the ordered progression from caching to cdn to load_balancing to databases to distributed_systems to scalability. The `#isUnlockedById` method checks whether the previous module in the chain has been completed before allowing the next one to be opened. On page load, the `#load` method restores module availability from persisted progress, so a learner who completed Caching in a previous session will find CDN already unlocked when they return.

When the final stage of a module is completed, the engine marks the module completed, updates the next module's availability, emits `learning:module_unlocked`, and emits `learning:module_complete`. The Sidebar listens for the unlock event and re-renders the module list with updated visual states.

### 3.3 ArchitectureEngine

The ArchitectureEngine manages the three-dimensional node graph rendered by Three.js. Each node (User, CDN, Load Balancer, API Service, Cache, Database) is a glowing sphere with a custom shader material that animates a pulsing aura effect. Node positions define a vertical stack representing a request's path through the system.

The engine exposes `getBasePosition(nodeId)` for the packet renderer to calculate animation paths, and `setNodeColor(nodeId, color)` for the learning panel to apply incident effects — turning a node red when it's failing, yellow when it's degraded, green when it recovers.

Click detection uses Three.js raycasting. On mouse click, the engine casts a ray from the camera through the click point, finds intersecting nodes, and emits `node:selected` with the node ID. The main module listens for this event and renders the info panel.

### 3.4 SimulationEngine

The SimulationEngine manages the lifecycle of request simulations. It supports three explicit modes — cache hit, cache miss, and failure — and an ambient auto mode that fires randomized simulations at intervals.

When a simulation fires, the engine calculates a path through the node graph (which nodes does this request touch, in what order?), emits `sim:start` with a label and color, drives the PacketRenderer to animate along the path, updates the MetricsEngine with new latency and cache hit rate values, and emits `sim:complete` or `sim:failure` on completion.

The SimulationEngine is also used by the Watch stage of each learning module to fire specific, annotated simulations at precise moments in the guided walkthrough.

### 3.5 PacketRenderer

The PacketRenderer animates glowing spheres along curved paths between nodes. Each packet has a color (green for cache hit, yellow for miss, red for failure), a travel speed, and a life cycle (spawn, travel, despawn). Multiple packets can be in flight simultaneously, and the renderer manages a pool of Three.js mesh objects to avoid garbage collection overhead.

Paths are defined as quadratic Bézier curves with control points offset perpendicular to the direct node-to-node line, giving the packets an organic arc rather than a mechanical straight line.

### 3.6 MetricsEngine

The MetricsEngine maintains the current state of all dashboard metrics: request count, latency, cache hit rate, throughput, error rate, and p50/p95/p99 percentile estimates. It listens to simulation events and updates its state model, then emits `metrics:updated` with the full state on each change.

The latency calculation uses a weighted average with exponential decay toward the expected value for each simulation type. Cache hits converge toward 12ms; cache misses toward 180ms; failures toward 2,000ms. This produces realistic-looking metric fluctuations rather than mechanical fixed values.

### 3.7 AtlasEngine

The AtlasEngine provides the rule-based AI mentor accessible from the home screen chat. It does not use any external language model API. Instead, it maintains a knowledge base of system design concepts keyed to common question patterns.

Questions are matched against the knowledge base using keyword extraction and a scoring function that weights exact phrase matches over individual word matches. The response is selected from the matching knowledge base entry and lightly formatted with any relevant technical details.

The interview mode in the LearningPanel operates separately from the AtlasEngine. Interview questions use a per-question keyword list defined in the module data. The learner's answer is scored by counting how many keywords appear in the response. A threshold of two or more matched keywords is classified as a good answer; fewer triggers the weak-answer redirect. This approach is deliberately simple — it prioritizes reliability over sophistication. A rule-based scorer that correctly identifies strong answers 90% of the time is more valuable educationally than a probabilistic system that occasionally fails in ways the learner cannot predict.

The push-back layer adds a second level of depth to the interview. After a good answer, Atlas fires a harder follow-up question before advancing to the next question. This mirrors the real interview pattern where a strong initial answer invites a more challenging probe. The push-back is tracked with a boolean flag (`#ivAwaitingPushBack`) so the system knows whether to evaluate the next input as a push-back response or a new question answer.

### 3.8 TimedFixEngine

The TimedFixEngine manages the game state for Timed Fix-It mode. Each scenario is defined as a data structure containing the initial metrics, target metrics for the win condition, a set of available actions, and for each action: the outcome (good, bad, partial), any time penalty, immediate metric effects, optional delayed final metric effects, and feedback text.

The engine runs a one-second interval timer that emits `timedfix:tick` with the remaining time and elapsed time. When the learner selects an action, the engine applies any penalty to the remaining time, updates the metrics to the action's immediate effect, emits `timedfix:action_result`, and schedules a delayed final metric update if the action has one (representing the system recovering over 8–10 seconds after a correct mitigation).

Win detection compares the current metrics against the scenario's target metrics after any good action's final effects have applied. If all targets are met, the engine stops the timer, calculates a score based on time remaining, derives a grade (S/A/B/C), and emits `timedfix:win`.

### 3.9 CosmicEngine

The CosmicEngine renders the layered visual overlay that gives each context its distinct galactic sector identity. It creates a 2D canvas element positioned above the Three.js canvas (z-index 1) but below all UI panels (which sit at z-index 200–500).

Ten themes are defined, each specifying: an array of nebula clouds (center position, radius, color, opacity), dust particle color and count, energy stream color and count, animation speed, and whether to render constellation lines (used for the Interview/learn themes).

The render loop runs at requestAnimationFrame and draws five layers per frame:

1. Nebulae — radial gradient circles with additive blending
2. Dust particles — small points with twinkle animation driven by sinusoidal opacity functions
3. Energy streams — traveling gradient lines that loop continuously across the canvas
4. Constellation lines — connecting nearby dust particles for the knowledge-themed contexts
5. Vignette — a radial gradient darkening the edges to focus attention on the center

Theme transitions use a wormhole flash effect: a full-viewport overlay div fades in to the new theme's wormhole color, the theme swaps at peak opacity, and the overlay fades out. This creates a visual jump cut that signals a meaningful context change rather than a seamless blend that might go unnoticed.

The engine also injects glassmorphism CSS globally: `backdrop-filter: blur(28px) saturate(1.4)` on the learning panel, sidebar, trace panel, and incident panel. This ensures that stars and nebulae are faintly visible behind every UI surface, maintaining the sense that all panels exist within the same cosmic universe rather than floating in front of a background.

---

## 4. Module Content Design

### 4.1 The Caching Module

The Caching module was designed first and served as the template for all subsequent modules. It introduces the most fundamental performance optimization in distributed systems and contains failure modes (thundering herd, OOM eviction, stale data) that recur across every other module.

The Break stage scenarios were designed around a key pedagogical principle: the symptom and the cause must be plausibly separable. In the Cache Miss Storm scenario, the cache server is healthy — all its health checks pass, it's consuming normal CPU — but every request is a miss because TTL was set to zero. A learner who simply looks at the cache server's health metrics will not find the problem there. They must reason about what "healthy cache server, zero hit rate" implies about the configuration, not the infrastructure.

The Fix stage consequence design required careful calibration. The wrong choices needed to be plausibly correct to a learner with incomplete understanding, and their failure modes needed to teach something about why they were wrong. "Increase database connection pool to 500" is a choice an engineer might genuinely consider when the database is under load — it sounds like it should help. Showing that it makes things dramatically worse teaches the concept that connection pools have an optimal size and that exceeding it causes contention, not relief.

### 4.2 The CDN Module

The CDN module introduced a different class of failure: failures that are invisible at the infrastructure level but catastrophic at the user experience level. Cache poisoning — where incorrect or malicious content is stored in a CDN cache and served to millions of users — passes all health checks. Latency looks normal. Error rate is 0%. The system appears healthy while actively harming users.

This scenario was designed to teach the concept that "system health" is not the same as "correct behavior." Health checks and metrics measure infrastructure, not correctness. A system that confidently serves wrong data at high speed and low latency is not a healthy system.

The CDN Fix stage introduced a subtlety not present in the Caching module: the most correct intervention (targeted cache purge with Cache-Control: no-store for user data routes) is more nuanced than simply "restart the broken thing." It requires the learner to distinguish between purging affected content and purging everything, and to understand the cost of the latter — a thundering herd of origin requests when the CDN cache is cold.

### 4.3 The Load Balancing Module

The Load Balancing module introduced the concept of failure modes that arise from the interaction between the load balancer's algorithm and the traffic it is distributing — failures that would not occur with any single server configuration.

The Sticky Session Trap scenario is particularly instructive because the load balancer is behaving exactly as configured. IP Hash is working correctly. Health checks are passing. The problem is that the algorithm's assumptions (unique IPs correspond to distinct users with distinct load) are violated by the reality of NAT and corporate proxy infrastructure. The lesson is that a load balancer algorithm is not inherently correct or incorrect; its correctness depends on the properties of the traffic it is handling.

The Health Check Blind Spot scenario teaches a related lesson: a monitoring system is only as useful as what it measures. An HTTP health check that returns 200 without querying the database, checking the cache, or testing any downstream dependency is not testing whether the server can actually serve requests. It is testing whether the HTTP server process is running. These are very different things.

---

## 5. Visual Design System

### 5.1 Motivation for the Cosmic Theme

The visual identity of ScaleForge uses deep space as its organizing metaphor. This choice reflects the structure of the content. Distributed systems are, in a meaningful sense, invisible. The engineer cannot see the packets traveling between nodes, the cache being checked and populated, the connection pool filling and draining. The simulation and visualization layer makes these invisible processes visible.

The cosmic metaphor extends this: navigating between modules is represented as traveling between different sectors of a galaxy. The Caching module is the Aurora Nebula (teal, energetic, fast-moving). The Break stage is the Cosmic Storm (red, turbulent, chaotic). The Interview stage is the Command Center (structured, precise, constellation-like grid). Each theme is designed to evoke the emotional register of the learning context it represents.

### 5.2 The Wormhole Transition

The wormhole flash transition was designed to make context changes feel deliberate and significant rather than incidental. A simple fade or instant swap between themes would communicate that two contexts are functionally similar. The wormhole — a full-viewport color flash at the theme's primary color, timed to mask the transition — communicates that the learner is moving to a meaningfully different place.

This design decision was informed by the observation that learners in passive formats frequently lose track of where they are in the material. The cosmic visual system makes the learner's current context immediately legible from the visual identity of the interface, without requiring them to check a breadcrumb or navigation element.

### 5.3 Glassmorphism and Depth

All UI panels in ScaleForge use `backdrop-filter: blur()` to create a translucent glass effect. This design choice serves a functional purpose: the stars and nebulae visible behind each panel maintain the sense that the UI exists within the cosmic universe rather than on top of it. If panels used fully opaque backgrounds, the 3D visualization and CosmicEngine overlay would become purely decorative — visible only when no panel is open. The glassmorphism approach keeps the visual system present throughout the learning experience.

---

## 6. Company Deep Dives

The Company Deep Dives feature bridges the gap between learning concepts in isolation and understanding how those concepts combine in real systems at scale.

Each deep dive follows the same five-section structure: the scale problem, the primary architectural decision, the caching or distribution strategy, a resilience or operational story, and a final interview question. The content is grounded in publicly documented engineering decisions — Netflix's Open Connect CDN, Uber's Google S2 geospatial partitioning, Discord's migration from PostgreSQL to Cassandra — not in hypothetical examples.

The final interview question in each deep dive requires the learner to synthesize concepts from the dive with concepts from the learning modules. The Netflix offline download question requires reasoning about CDN distribution (from the CDN module), HTTP range requests for resumable downloads (new concept introduced in the question), and DRM license management (application of TTL concepts from the Caching module). A learner who has completed the Caching and CDN modules and read all five Netflix sections should be able to construct a reasonable answer; a learner who skipped to the question should not.

---

## 7. Implementation Challenges

### 7.1 The Push-Back Bug

The most significant logic bug encountered during development was a failure in the Interview stage's push-back system. After the learner answered a question well and received a push-back challenge, answering the push-back correctly caused the system to repeat the original question rather than advancing to the next one.

The root cause was a state management error. The question index variable (`#ivQuestion`) was not incremented before the system called the function that would load the next question. The function calculated "next question" as `conversation[#ivQuestion]`, which still pointed to the question that had just been answered. The fix required introducing a single `#completeQuestion` method that always marked the current dot as answered and incremented `#ivQuestion` before doing anything else — ensuring that both the normal answer path and the push-back answer path used the same state transition function.

This bug illustrated a general principle: state transitions in multi-path flows should always converge to a single function that owns the transition. Having two code paths that independently attempted to advance the question index was inherently fragile.

### 7.2 The Fix Stage Schema Migration

The original Fix stage used a `mitigations` array to represent available interventions. During the redesign to support consequence simulation, the schema was changed to a `choices` array with a different structure. The LearningEngine's `applyFix` method continued to reference `fix.mitigations.every(...)` after the migration, causing a runtime error.

The fix required both updating the method to use the new schema and adding a backward-compatibility shim that preserved the existing `applyFix` interface while internally delegating to the new `recordFixChoice` method. This pattern — maintaining a public interface while changing the internal implementation — allowed the LearningPanel to continue calling `applyFix` without modification.

### 7.3 CosmicEngine Canvas Injection

The CosmicEngine injects a 2D canvas element into the document body and positions it above the Three.js canvas using CSS z-index. On the initial implementation, the canvas was not appearing in the DOM despite no JavaScript errors. The root cause was that the CosmicEngine was being instantiated before the DOM was fully rendered, causing `document.body.children[1]` to resolve to an element that did not yet exist.

The fix was to ensure the CosmicEngine is instantiated after all other engines and UI components have been created and their DOM elements appended. The correct insertion point — as the second child of body, after the Three.js canvas — became available once the rendering order was established.

### 7.4 No-Bundler Constraint

A core constraint of the project was that it must be deployable as a pure static site with no build toolchain. This eliminated the use of npm packages for anything other than local development tooling. The Three.js library is loaded as a CDN global, which means the ES module import syntax is not available — all Three.js usage references the global `THREE` object.

This constraint also required that every import between project files use explicit `.js` file extensions, which are required by native ES module resolution but omitted when tools like webpack or Vite handle module resolution. This created occasional friction when adding new files.

The constraint turned out to have a significant benefit: the absence of a build step made the development feedback loop nearly instantaneous. Saving a file and refreshing the browser was the entire workflow. There was no compilation step, no bundling step, and no source map to configure. This simplicity was worth the constraints it imposed.

---

## 8. Deployment

ScaleForge is deployed on Cloudflare Pages as a static site. The deployment configuration is minimal:

- **Build command:** none
- **Build output directory:** `/` (root)
- **Production branch:** `main`

Every push to the main branch triggers an automatic redeployment, typically completing in under 60 seconds. The absence of a build step means there is nothing to compile or bundle — Cloudflare simply serves the files from the repository root.

The live deployment is accessible at `scaleforge-83v.pages.dev`. The repository is publicly available at `github.com/Tshrestha-1114/Scaleforge`.

---

## 9. Results and Evaluation

The platform currently implements three complete learning modules (Caching, CDN, Load Balancing) with full six-stage content, three Timed Fix-It scenarios at escalating difficulty, three company deep dives (Netflix, Uber, Discord), and a complete module unlock system.

The Caching module, which served as the template for all subsequent content, demonstrates the full pedagogical loop described in Section 2. The Break stage's three scenarios cover the three most common caching failure modes in production systems. The Fix stage's consequence simulation correctly models the behavior of each intervention. The Interview stage's keyword scoring correctly classifies strong answers and weak answers across a range of phrasings.

The unlock system correctly gates module access based on completion state, persists across sessions using localStorage, and provides visual feedback — an animated lock-to-unlock transition, a toast notification, and a sidebar refresh — when a new module becomes available.

The Timed Fix-It mode demonstrates that the time-pressure mechanic works as intended: incorrect choices visibly worsen system metrics and subtract time from the countdown, directly simulating the cost of pursuing an incorrect hypothesis during a real incident.

---

## 10. Future Work

Several features are planned for future development:

**Remaining modules.** The Databases, Distributed Systems, and Scalability modules are defined in the module chain but contain no stage content. Each will follow the same six-stage template with scenarios appropriate to their concepts: N+1 query detection, read replica lag, sharding strategies (Databases); leader election, split-brain scenarios, consensus failures (Distributed Systems); queue backpressure, horizontal scaling limits, cascading overload (Scalability).

**Additional company deep dives.** Stripe (payment processing consistency, idempotency keys), Airbnb (search index architecture, double-booking prevention), and Twitter/X (fan-out at scale, hot user problem) are candidates for future deep dives.

**Global leaderboard.** The Timed Fix-It mode calculates a score and grade but does not persist or compare scores across learners. A leaderboard would add social motivation to the game mechanic.

**Multiplayer incident response.** A mode in which two learners work the same incident simultaneously, seeing each other's actions in real time, would introduce collaboration and communication as additional dimensions of the learning experience. This feature was explicitly deferred in the initial implementation to avoid the complexity of real-time synchronization until the single-player experience was validated.

---

## 11. Conclusion

ScaleForge demonstrates that the key concepts of distributed systems engineering — caching, content delivery, load balancing, and their associated failure modes — can be taught effectively through interactive simulation rather than passive instruction. The six-stage pedagogical loop moves learners from conceptual understanding to demonstrated diagnostic capability within a single module. The consequence simulation in the Fix stage encodes lessons about incorrect interventions in a way that text explanation cannot replicate. The Socratic interview format requires learners to articulate their understanding rather than recognize correct answers, which more closely mirrors the competency demanded in real engineering interviews.

The system was implemented entirely in native ES modules without a build toolchain, demonstrating that a complex, multi-engine interactive application can be built and deployed as a static site accessible to any learner with a browser and an internet connection.

The most important lesson from the project itself is architectural: the decision to route all inter-engine communication through a central event bus, and to represent all module content as declarative data configuration, allowed the platform to grow from one module to three without modifying any UI or engine logic. The CDN and Load Balancing modules were implemented entirely as data additions to the LearningEngine. This extensibility is the property that makes the platform viable as a living product: new content can be added by anyone who understands the data schema, without requiring expertise in the rendering or simulation layer.

---

## References

1. Kleppmann, M. (2017). *Designing Data-Intensive Applications*. O'Reilly Media.
2. Newman, S. (2015). *Building Microservices*. O'Reilly Media.
3. Netflix Technology Blog. (2016). *Zuul 2: The Netflix Journey to Asynchronous, Non-Blocking Systems*. Netflix.
4. Bronson, N. et al. (2013). *TAO: Facebook's Distributed Data Store for the Social Graph*. USENIX ATC.
5. Beyer, B. et al. (2016). *Site Reliability Engineering: How Google Runs Production Systems*. O'Reilly Media.
6. Amazon Web Services. (2022). *Application Load Balancer — Developer Guide*. AWS Documentation.
7. Discord Engineering Blog. (2020). *How Discord Stores Billions of Messages*. Discord.
8. Uber Engineering Blog. (2018). *Schemaless: Uber's System for Time-Series Database Storage*. Uber.
9. Nygard, M. T. (2007). *Release It! Design and Deploy Production-Ready Software*. Pragmatic Bookshelf.
10. Cabrera, L. F., & Kurt, C. (2004). *Web Services Architecture*. W3C Working Group Note.

---

*ScaleForge source code: github.com/Tshrestha-1114/Scaleforge*
*Live deployment: scaleforge-83v.pages.dev*
