/**
 * TimedFixEngine — data + logic for Timed Fix-It Recovery Mode.
 *
 * Each scenario is a production incident the player must resolve
 * within a time limit. Wrong actions cost penalty seconds.
 * The player sees live metrics tick in real time.
 *
 * Events emitted:
 *   timedfix:tick          { remaining, elapsed }
 *   timedfix:action_result { action, outcome, feedback, metrics, penalty }
 *   timedfix:win           { scenario, timeUsed, score, grade }
 *   timedfix:lose          { scenario, reason }
 *   timedfix:metric_update { metrics }
 */

import { bus } from './EventBus.js';

// ── Scenario definitions ─────────────────────────────────────────────────────

export const TIMED_SCENARIOS = [
  {
    id: 'cache_oom',
    title: 'Cache OOM Crash',
    subtitle: 'Redis was OOM-killed 4 minutes ago. DB is on fire.',
    flavor: 'It\'s 3:47 AM. PagerDuty woke you up. Error rate at 34% and climbing.',
    timeLimit: 180,
    difficulty: 'MEDIUM',
    theme: 'fix',
    initialMetrics: {
      latency: 1800, latencyStr: '1,800ms', latencyColor: '#FF5A5F',
      cacheHit: 0, errorRate: 34, throughput: 62, status: 'CRITICAL',
    },
    targetMetrics: { latency: 200, cacheHit: 60, errorRate: 5 },
    winCondition: 'Latency below 200ms and cache hit rate above 60%',
    actions: [
      {
        id: 'restart_redis_correct',
        label: 'Restart Redis with maxmemory=4gb, policy=allkeys-lru',
        icon: '⚡',
        outcome: 'good',
        penalty: 0,
        effectDelay: 8000,
        immediateMetrics: {
          latency: 900, latencyStr: '900ms', latencyColor: '#FFD166',
          cacheHit: 0, errorRate: 22, throughput: 130, status: 'RECOVERING',
        },
        finalMetrics: {
          latency: 18, latencyStr: '18ms', latencyColor: '#00FFB3',
          cacheHit: 76, errorRate: 0.2, throughput: 510, status: 'HEALTHY',
        },
        feedback: '✓ Redis back online. Cache is warming up — latency recovering.',
        feedbackFinal: '✓ System fully recovered. Cache hit rate climbing to 76%.',
      },
      {
        id: 'increase_db_pool',
        label: 'Increase database connection pool to 500',
        icon: '🗄',
        outcome: 'bad',
        penalty: 40,
        immediateMetrics: {
          latency: 2400, latencyStr: '2,400ms', latencyColor: '#FF5A5F',
          cacheHit: 0, errorRate: 61, throughput: 41, status: 'CRITICAL',
        },
        feedback: '✗ WRONG: 500 connections overwhelmed Postgres. Error rate doubled. -40s penalty.',
      },
      {
        id: 'scale_db',
        label: 'Vertically scale the database to 32 CPU instance',
        icon: '📈',
        outcome: 'partial',
        penalty: 20,
        immediateMetrics: {
          latency: 680, latencyStr: '680ms', latencyColor: '#FFD166',
          cacheHit: 0, errorRate: 18, throughput: 195, status: 'DEGRADED',
        },
        feedback: '~ Partial: DB handles load better but cache is still gone. -20s penalty.',
      },
      {
        id: 'restart_redis_no_config',
        label: 'Restart Redis without memory config changes',
        icon: '🔄',
        outcome: 'partial',
        penalty: 25,
        effectDelay: 6000,
        immediateMetrics: {
          latency: 800, latencyStr: '800ms', latencyColor: '#FFD166',
          cacheHit: 0, errorRate: 20, throughput: 150, status: 'RECOVERING',
        },
        finalMetrics: {
          latency: 140, latencyStr: '140ms', latencyColor: '#FFD166',
          cacheHit: 42, errorRate: 8, throughput: 280, status: 'DEGRADED',
        },
        feedback: '~ Redis back up but will OOM-crash again without memory limits. -25s penalty.',
        feedbackFinal: '~ System partially recovered — but without maxmemory it\'ll crash again in an hour.',
      },
    ],
  },
  {
    id: 'thundering_herd',
    title: 'Thundering Herd',
    subtitle: '50,000 users hit simultaneously after a deployment.',
    flavor: 'You just shipped a viral feature. Cache is cold. Every request hits the DB.',
    timeLimit: 150,
    difficulty: 'HARD',
    theme: 'break',
    initialMetrics: {
      latency: 3200, latencyStr: '3,200ms', latencyColor: '#FF5A5F',
      cacheHit: 2, errorRate: 52, throughput: 28, status: 'CRITICAL',
    },
    targetMetrics: { latency: 500, cacheHit: 50, errorRate: 10 },
    winCondition: 'Latency below 500ms and error rate below 10%',
    actions: [
      {
        id: 'enable_coalescing',
        label: 'Enable request coalescing + staggered cache warm',
        icon: '🔀',
        outcome: 'good',
        penalty: 0,
        effectDelay: 10000,
        immediateMetrics: {
          latency: 2100, latencyStr: '2,100ms', latencyColor: '#FF5A5F',
          cacheHit: 8, errorRate: 38, throughput: 55, status: 'CRITICAL',
        },
        finalMetrics: {
          latency: 180, latencyStr: '180ms', latencyColor: '#00FFB3',
          cacheHit: 71, errorRate: 1.2, throughput: 640, status: 'HEALTHY',
        },
        feedback: '✓ Coalescing collapsing duplicate requests. DB load dropping.',
        feedbackFinal: '✓ Cache warmed, thundering herd absorbed. System healthy.',
      },
      {
        id: 'add_cache_nodes',
        label: 'Add 4 more Redis nodes',
        icon: '➕',
        outcome: 'partial',
        penalty: 15,
        immediateMetrics: {
          latency: 2800, latencyStr: '2,800ms', latencyColor: '#FF5A5F',
          cacheHit: 2, errorRate: 46, throughput: 38, status: 'CRITICAL',
        },
        feedback: '~ More cache capacity doesn\'t help a cold cache. Problem is volume, not size. -15s.',
      },
      {
        id: 'circuit_breaker',
        label: 'Enable circuit breaker — reject excess requests',
        icon: '⚡',
        outcome: 'partial',
        penalty: 0,
        immediateMetrics: {
          latency: 420, latencyStr: '420ms', latencyColor: '#00FFB3',
          cacheHit: 2, errorRate: 28, throughput: 95, status: 'DEGRADED',
        },
        feedback: '~ Latency looks good but you\'re turning away 50% of users. Partial credit.',
      },
      {
        id: 'restart_everything',
        label: 'Rolling restart of all API servers',
        icon: '🔁',
        outcome: 'bad',
        penalty: 50,
        immediateMetrics: {
          latency: 5000, latencyStr: '5,000ms', latencyColor: '#FF5A5F',
          cacheHit: 0, errorRate: 89, throughput: 8, status: 'CRITICAL',
        },
        feedback: '✗ WRONG: Rolling restart under herd conditions collapsed the cluster. -50s penalty.',
      },
    ],
  },
  {
    id: 'cdn_cache_poison',
    title: 'CDN Cache Poisoning',
    subtitle: 'Malicious responses cached globally across 140 PoPs.',
    flavor: 'A user reported seeing another user\'s data. Cache-Control headers are wrong.',
    timeLimit: 120,
    difficulty: 'EXPERT',
    theme: 'cdn',
    initialMetrics: {
      latency: 24, latencyStr: '24ms', latencyColor: '#FFD166',
      cacheHit: 94, errorRate: 0.1, throughput: 840, status: 'POISONED',
    },
    targetMetrics: { cacheHit: 70, errorRate: 0.1, poisoned: false },
    winCondition: 'Purge poisoned cache without causing a traffic avalanche',
    actions: [
      {
        id: 'targeted_purge',
        label: 'Purge affected URL patterns + set Cache-Control: no-store for user data',
        icon: '🎯',
        outcome: 'good',
        penalty: 0,
        effectDelay: 6000,
        immediateMetrics: {
          latency: 340, latencyStr: '340ms', latencyColor: '#FFD166',
          cacheHit: 0, errorRate: 0.1, throughput: 310, status: 'RECOVERING',
        },
        finalMetrics: {
          latency: 28, latencyStr: '28ms', latencyColor: '#00FFB3',
          cacheHit: 78, errorRate: 0.1, throughput: 820, status: 'HEALTHY',
        },
        feedback: '✓ Targeted purge in progress. User data routes now bypass CDN cache.',
        feedbackFinal: '✓ Cache repopulated with clean content. Poisoned entries gone.',
      },
      {
        id: 'full_purge',
        label: 'Full CDN cache purge across all 140 PoPs',
        icon: '💣',
        outcome: 'partial',
        penalty: 30,
        immediateMetrics: {
          latency: 1200, latencyStr: '1,200ms', latencyColor: '#FF5A5F',
          cacheHit: 0, errorRate: 12, throughput: 88, status: 'DEGRADED',
        },
        feedback: '~ Purge worked but 100% traffic now hits origin. -30s penalty for unnecessary load.',
      },
      {
        id: 'rollback_deploy',
        label: 'Roll back the last deployment',
        icon: '⏪',
        outcome: 'bad',
        penalty: 35,
        immediateMetrics: {
          latency: 24, latencyStr: '24ms', latencyColor: '#FFD166',
          cacheHit: 94, errorRate: 0.1, throughput: 840, status: 'POISONED',
        },
        feedback: '✗ WRONG: Rollback doesn\'t clear already-cached poisoned entries. Still serving bad data. -35s.',
      },
      {
        id: 'disable_cdn',
        label: 'Disable CDN entirely — route all traffic to origin',
        icon: '🚫',
        outcome: 'bad',
        penalty: 45,
        immediateMetrics: {
          latency: 2800, latencyStr: '2,800ms', latencyColor: '#FF5A5F',
          cacheHit: 0, errorRate: 41, throughput: 62, status: 'CRITICAL',
        },
        feedback: '✗ WRONG: Origin can\'t handle full CDN traffic. System collapsing. -45s penalty.',
      },
    ],
  },
];

// ── Engine class ─────────────────────────────────────────────────────────────

export class TimedFixEngine {
  #scenario      = null;
  #metrics       = null;
  #timeRemaining = 0;
  #elapsed       = 0;
  #timer         = null;
  #solved        = false;
  #usedActions   = new Set();

  get scenario()      { return this.#scenario; }
  get metrics()       { return { ...this.#metrics }; }
  get timeRemaining() { return this.#timeRemaining; }
  get isRunning()     { return !!this.#timer; }
  get usedActions()   { return this.#usedActions; }

  startScenario(scenarioId) {
    const sc = TIMED_SCENARIOS.find(s => s.id === scenarioId);
    if (!sc) return;

    this.#stop();
    this.#scenario      = sc;
    this.#metrics       = { ...sc.initialMetrics };
    this.#timeRemaining = sc.timeLimit;
    this.#elapsed       = 0;
    this.#solved        = false;
    this.#usedActions   = new Set();

    bus.emit('timedfix:metric_update', { metrics: this.metrics });
    this.#startTimer();
  }

  applyAction(actionId) {
    if (!this.#scenario || !this.#timer || this.#solved) return null;
    if (this.#usedActions.has(actionId)) return null;

    const action = this.#scenario.actions.find(a => a.id === actionId);
    if (!action) return null;

    this.#usedActions.add(actionId);

    // Apply penalty
    if (action.penalty > 0) {
      this.#timeRemaining = Math.max(0, this.#timeRemaining - action.penalty);
    }

    // Apply immediate metrics
    this.#metrics = { ...action.immediateMetrics };
    bus.emit('timedfix:metric_update', { metrics: this.metrics });
    bus.emit('timedfix:action_result', {
      action, outcome: action.outcome,
      feedback: action.feedback,
      metrics: this.metrics,
      penalty: action.penalty,
    });

    // Apply delayed final metrics if action has them
    if (action.effectDelay && action.finalMetrics) {
      setTimeout(() => {
        if (!this.#solved) {
          this.#metrics = { ...action.finalMetrics };
          bus.emit('timedfix:metric_update', { metrics: this.metrics });
          if (action.feedbackFinal) {
            bus.emit('timedfix:action_result', {
              action, outcome: action.outcome,
              feedback: action.feedbackFinal,
              metrics: this.metrics,
              penalty: 0,
            });
          }
          if (action.outcome === 'good') {
            this.#checkWin();
          }
        }
      }, action.effectDelay);
    } else if (action.outcome === 'good') {
      setTimeout(() => this.#checkWin(), 500);
    }

    return action;
  }

  stop() { this.#stop(); }

  // ── Private ───────────────────────────────────────────────────────────────

  #startTimer() {
    this.#timer = setInterval(() => {
      this.#timeRemaining = Math.max(0, this.#timeRemaining - 1);
      this.#elapsed++;

      bus.emit('timedfix:tick', {
        remaining: this.#timeRemaining,
        elapsed: this.#elapsed,
      });

      if (this.#timeRemaining <= 0) {
        this.#stop();
        bus.emit('timedfix:lose', {
          scenario: this.#scenario,
          reason: 'Time expired',
        });
      }
    }, 1000);
  }

  #stop() {
    if (this.#timer) {
      clearInterval(this.#timer);
      this.#timer = null;
    }
  }

  #checkWin() {
    const m  = this.#metrics;
    const tg = this.#scenario.targetMetrics;
    const latencyOk  = tg.latency  ? m.latency  <= tg.latency  : true;
    const cacheOk    = tg.cacheHit ? m.cacheHit >= tg.cacheHit : true;
    const errorOk    = tg.errorRate ? m.errorRate <= tg.errorRate : true;

    if (latencyOk && cacheOk && errorOk) {
      this.#solved = true;
      this.#stop();

      const timeUsed = this.#scenario.timeLimit - this.#timeRemaining;
      const pct      = this.#timeRemaining / this.#scenario.timeLimit;
      const score    = Math.round(1000 * pct + (this.#elapsed < 30 ? 200 : 0));
      const grade    = pct > 0.7 ? 'S' : pct > 0.5 ? 'A' : pct > 0.3 ? 'B' : 'C';

      bus.emit('timedfix:win', {
        scenario: this.#scenario,
        timeUsed,
        timeRemaining: this.#timeRemaining,
        score,
        grade,
      });
    }
  }
}
