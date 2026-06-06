/**
 * TimedFixPanel — game-like timed incident recovery UI.
 *
 * The player sees live metrics + a countdown timer and must pick
 * the right actions to stabilize a production system. Wrong choices
 * subtract time. Correct choices trigger animated metric recovery.
 */

import { bus }           from '../engines/EventBus.js';
import { TIMED_SCENARIOS } from '../engines/TimedFixEngine.js';

export class TimedFixPanel {
  #engine    = null;
  #panel     = null;
  #tickUnsub = null;
  #metricUnsub = null;
  #resultUnsub = null;
  #winUnsub  = null;
  #loseUnsub = null;

  constructor(engine) {
    this.#engine = engine;
    this.#build();
    this.#bindBus();
  }

  open(scenarioId) {
    const sc = TIMED_SCENARIOS.find(s => s.id === (scenarioId ?? TIMED_SCENARIOS[0].id));
    if (!sc) return;
    this.#renderScenarioSelect(sc);
    this.#panel.classList.add('tf-open');
    document.body.classList.add('tf-active');
    bus.emit('cosmic:theme', { theme: sc.theme });
  }

  close() {
    this.#panel.classList.remove('tf-open');
    document.body.classList.remove('tf-active');
    this.#engine.stop();
    bus.emit('cosmic:theme', { theme: 'home' });
  }

  // ── Build ─────────────────────────────────────────────────────────────────

  #build() {
    this.#panel = document.createElement('div');
    this.#panel.id = 'timedfix-panel';
    this.#panel.innerHTML = `<div id="tf-inner"></div>`;
    document.body.appendChild(this.#panel);
    this.#injectStyles();
  }

  #bindBus() {
    bus.on('timedfix:open', ({ scenarioId } = {}) => this.open(scenarioId));
  }

  // ── Scenario selection screen ────────────────────────────────────────────

  #renderScenarioSelect(defaultSc) {
    const inner = this.#panel.querySelector('#tf-inner');
    inner.innerHTML = `
      <div class="tf-header">
        <div class="tf-header-left">
          <span class="tf-badge">⏱ TIMED FIX-IT MODE</span>
          <h2>Choose Your Incident</h2>
          <p class="tf-sub">Stabilize a production system before time runs out. Wrong actions cost seconds.</p>
        </div>
        <button class="tf-close-btn" id="tf-close">✕ Exit</button>
      </div>
      <div class="tf-scenario-grid">
        ${TIMED_SCENARIOS.map(sc => `
          <div class="tf-scenario-card ${sc.id === defaultSc.id ? 'tf-card-selected' : ''}"
               data-scenario="${sc.id}">
            <div class="tf-card-diff tf-diff-${sc.difficulty.toLowerCase()}">${sc.difficulty}</div>
            <h3>${sc.title}</h3>
            <p class="tf-card-sub">${sc.subtitle}</p>
            <div class="tf-card-meta">
              <span>⏱ ${sc.timeLimit}s limit</span>
              <span>🎯 ${sc.winCondition}</span>
            </div>
            <button class="tf-start-btn" data-scenario="${sc.id}">Start Incident →</button>
          </div>
        `).join('')}
      </div>
    `;

    inner.querySelector('#tf-close').addEventListener('click', () => this.close());
    inner.querySelectorAll('.tf-start-btn').forEach(btn => {
      btn.addEventListener('click', () => this.#startGame(btn.dataset.scenario));
    });
    inner.querySelectorAll('.tf-scenario-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('tf-start-btn')) return;
        inner.querySelectorAll('.tf-scenario-card').forEach(c => c.classList.remove('tf-card-selected'));
        card.classList.add('tf-card-selected');
      });
    });
  }

  // ── Game screen ──────────────────────────────────────────────────────────

  #startGame(scenarioId) {
    const sc = TIMED_SCENARIOS.find(s => s.id === scenarioId);
    if (!sc) return;
    bus.emit('cosmic:theme', { theme: sc.theme });
    this.#engine.startScenario(scenarioId);
    this.#renderGameScreen(sc);
  }

  #renderGameScreen(sc) {
    const inner = this.#panel.querySelector('#tf-inner');
    inner.innerHTML = `
      <div class="tf-game-layout">

        <!-- Left: timer + metrics -->
        <div class="tf-game-left">
          <div class="tf-timer-ring" id="tf-timer-ring">
            <svg viewBox="0 0 120 120" class="tf-ring-svg">
              <circle cx="60" cy="60" r="52" class="tf-ring-bg"/>
              <circle cx="60" cy="60" r="52" class="tf-ring-fill" id="tf-ring-fill"
                stroke-dasharray="326.7" stroke-dashoffset="0"/>
            </svg>
            <div class="tf-timer-text">
              <div class="tf-timer-num" id="tf-timer-num">${sc.timeLimit}</div>
              <div class="tf-timer-label">seconds</div>
            </div>
          </div>

          <div class="tf-flavor">"${sc.flavor}"</div>

          <div class="tf-metrics-grid">
            <div class="tf-metric">
              <div class="tf-metric-val" id="tf-lat" style="color:${sc.initialMetrics.latencyColor}">${sc.initialMetrics.latencyStr}</div>
              <div class="tf-metric-key">LATENCY</div>
            </div>
            <div class="tf-metric">
              <div class="tf-metric-val" id="tf-cache" style="color:#FFD166">${sc.initialMetrics.cacheHit}%</div>
              <div class="tf-metric-key">CACHE HIT</div>
            </div>
            <div class="tf-metric">
              <div class="tf-metric-val" id="tf-error" style="color:#FF5A5F">${sc.initialMetrics.errorRate}%</div>
              <div class="tf-metric-key">ERROR RATE</div>
            </div>
            <div class="tf-metric">
              <div class="tf-metric-val" id="tf-tput" style="color:#a5b4fc">${sc.initialMetrics.throughput} r/s</div>
              <div class="tf-metric-key">THROUGHPUT</div>
            </div>
          </div>

          <div class="tf-status-bar">
            <span class="tf-status-dot"></span>
            <span id="tf-status-text">${sc.initialMetrics.status}</span>
          </div>

          <div class="tf-win-condition">
            🎯 Win: ${sc.winCondition}
          </div>
        </div>

        <!-- Right: actions + log -->
        <div class="tf-game-right">
          <div class="tf-incident-header">
            <h2>${sc.title}</h2>
            <p>${sc.subtitle}</p>
          </div>

          <div class="tf-actions-label">AVAILABLE ACTIONS</div>
          <div class="tf-actions-list" id="tf-actions">
            ${sc.actions.map(a => `
              <button class="tf-action-btn tf-outcome-${a.outcome}" data-action="${a.id}" id="tf-act-${a.id}">
                <span class="tf-action-icon">${a.icon}</span>
                <span class="tf-action-label">${a.label}</span>
                ${a.penalty > 0 ? `<span class="tf-action-penalty">-${a.penalty}s</span>` : ''}
              </button>
            `).join('')}
          </div>

          <div class="tf-log-label">INCIDENT LOG</div>
          <div class="tf-log" id="tf-log">
            <div class="tf-log-entry tf-log-system">⚡ INCIDENT STARTED — ${sc.subtitle}</div>
            <div class="tf-log-entry tf-log-system">🎯 Objective: ${sc.winCondition}</div>
          </div>
        </div>

      </div>
    `;

    this.#bindGameActions(sc);
    this.#bindTimerUpdates(sc);
  }

  #bindGameActions(sc) {
    const inner = this.#panel.querySelector('#tf-inner');
    inner.querySelectorAll('.tf-action-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const actionId = btn.dataset.action;
        const result   = this.#engine.applyAction(actionId);
        if (!result) return;
        btn.disabled = true;
        btn.classList.add('tf-used');
      });
    });
  }

  #bindTimerUpdates(sc) {
    const circumference = 326.7;

    // Tick listener
    if (this.#tickUnsub) this.#tickUnsub();
    this.#tickUnsub = bus.on('timedfix:tick', ({ remaining }) => {
      const numEl  = this.#panel.querySelector('#tf-timer-num');
      const ringEl = this.#panel.querySelector('#tf-ring-fill');
      if (!numEl) return;

      numEl.textContent = remaining;
      const pct    = remaining / sc.timeLimit;
      const offset = circumference * (1 - pct);
      if (ringEl) ringEl.style.strokeDashoffset = offset;

      // Color the ring based on urgency
      if (ringEl) {
        ringEl.style.stroke = pct > 0.5 ? '#00FFB3' : pct > 0.25 ? '#FFD166' : '#FF5A5F';
      }
      if (numEl) {
        numEl.style.color = pct > 0.5 ? '#00FFB3' : pct > 0.25 ? '#FFD166' : '#FF5A5F';
        if (remaining <= 10) numEl.classList.add('tf-timer-pulse');
      }
    });

    // Metric update listener
    if (this.#metricUnsub) this.#metricUnsub();
    this.#metricUnsub = bus.on('timedfix:metric_update', ({ metrics: m }) => {
      const set = (id, val, color) => {
        const el = this.#panel.querySelector(id);
        if (!el) return;
        el.textContent = val;
        if (color) el.style.color = color;
        el.classList.add('tf-metric-flash');
        setTimeout(() => el.classList.remove('tf-metric-flash'), 600);
      };
      set('#tf-lat',   m.latencyStr,         m.latencyColor);
      set('#tf-cache', m.cacheHit + '%',      m.cacheHit > 60 ? '#00FFB3' : m.cacheHit > 30 ? '#FFD166' : '#FF5A5F');
      set('#tf-error', m.errorRate + '%',     m.errorRate < 5 ? '#00FFB3' : m.errorRate < 20 ? '#FFD166' : '#FF5A5F');
      set('#tf-tput',  m.throughput + ' r/s', '#a5b4fc');

      const statusEl = this.#panel.querySelector('#tf-status-text');
      if (statusEl) statusEl.textContent = m.status;
      const dotEl = this.#panel.querySelector('.tf-status-dot');
      if (dotEl) dotEl.style.background = m.status === 'HEALTHY' ? '#00FFB3' : m.status === 'RECOVERING' ? '#FFD166' : '#FF5A5F';
    });

    // Action result feedback
    if (this.#resultUnsub) this.#resultUnsub();
    this.#resultUnsub = bus.on('timedfix:action_result', ({ feedback, penalty, outcome }) => {
      const log = this.#panel.querySelector('#tf-log');
      if (!log) return;
      const entry = document.createElement('div');
      entry.className = `tf-log-entry tf-log-${outcome}`;
      entry.textContent = feedback;
      if (penalty > 0) {
        const penEl = document.createElement('span');
        penEl.className = 'tf-log-penalty';
        penEl.textContent = ` (−${penalty}s)`;
        entry.appendChild(penEl);
      }
      log.appendChild(entry);
      log.scrollTop = log.scrollHeight;
    });

    // Win
    if (this.#winUnsub) this.#winUnsub();
    this.#winUnsub = bus.on('timedfix:win', ({ score, grade, timeRemaining }) => {
      this.#renderResult(true, { score, grade, timeRemaining, sc });
    });

    // Lose
    if (this.#loseUnsub) this.#loseUnsub();
    this.#loseUnsub = bus.on('timedfix:lose', ({ reason, sc: loseSc }) => {
      this.#renderResult(false, { reason, sc: loseSc ?? sc });
    });
  }

  // ── Result screen ─────────────────────────────────────────────────────────

  #renderResult(won, { score, grade, timeRemaining, reason, sc }) {
    const inner = this.#panel.querySelector('#tf-inner');
    bus.emit('cosmic:theme', { theme: won ? 'score' : 'fix' });

    inner.innerHTML = `
      <div class="tf-result ${won ? 'tf-result-win' : 'tf-result-lose'}">
        <div class="tf-result-icon">${won ? '🏆' : '💀'}</div>
        <h2>${won ? 'System Stabilized' : 'System Collapse'}</h2>
        <p class="tf-result-sub">${won
          ? `You recovered the incident with ${timeRemaining}s remaining.`
          : `Time expired. The system remained critical.`
        }</p>

        ${won ? `
          <div class="tf-result-score">
            <div class="tf-grade">${grade}</div>
            <div class="tf-score-num">${score} pts</div>
          </div>
          <div class="tf-result-hint">
            ${grade === 'S' ? 'Flawless execution. You diagnosed it in record time.' :
              grade === 'A' ? 'Clean fix. A senior engineer would be proud.' :
              grade === 'B' ? 'You got there — but some wrong moves cost you time.' :
                              'You fixed it, but the detours were expensive.'}
          </div>
        ` : `
          <div class="tf-result-hint">
            ${reason ?? 'Every second wasted on a wrong action was a second the system burned.'}
          </div>
        `}

        <div class="tf-result-actions">
          <button class="tf-btn-primary" id="tf-retry">↺ Try Again</button>
          <button class="tf-btn-secondary" id="tf-pick-other">Choose Another Incident</button>
          <button class="tf-btn-ghost" id="tf-exit-result">Exit</button>
        </div>
      </div>
    `;

    inner.querySelector('#tf-retry').addEventListener('click', () => this.#startGame(sc.id));
    inner.querySelector('#tf-pick-other').addEventListener('click', () => this.#renderScenarioSelect(sc));
    inner.querySelector('#tf-exit-result').addEventListener('click', () => this.close());
  }

  // ── Styles ────────────────────────────────────────────────────────────────

  #injectStyles() {
    const s = document.createElement('style');
    s.textContent = `
      #timedfix-panel {
        position: fixed; inset: 0; z-index: 500;
        background: rgba(2, 2, 12, 0.94);
        backdrop-filter: blur(32px) saturate(1.5);
        display: none; flex-direction: column;
        font-family: inherit; color: #e0e0ff;
        overflow-y: auto;
      }
      #timedfix-panel.tf-open { display: flex; }
      #tf-inner { flex: 1; display: flex; flex-direction: column; padding: 0; }

      /* Header */
      .tf-header {
        display: flex; align-items: flex-start; justify-content: space-between;
        padding: 32px 40px 20px; border-bottom: 1px solid rgba(99,102,241,0.15);
      }
      .tf-badge {
        display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.12em;
        color: #00FFB3; border: 1px solid #00FFB3; border-radius: 4px;
        padding: 3px 10px; margin-bottom: 10px;
      }
      .tf-header h2 { font-size: 28px; font-weight: 700; margin: 0 0 6px; color: #fff; }
      .tf-sub { color: rgba(180,180,220,0.7); font-size: 14px; margin: 0; }
      .tf-close-btn {
        background: none; border: 1px solid rgba(255,90,95,0.4); color: #FF5A5F;
        font-size: 13px; padding: 8px 16px; border-radius: 6px; cursor: pointer;
        transition: all 0.2s; white-space: nowrap; margin-top: 4px;
      }
      .tf-close-btn:hover { background: rgba(255,90,95,0.1); }

      /* Scenario selection */
      .tf-scenario-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 20px; padding: 32px 40px;
      }
      .tf-scenario-card {
        background: rgba(10,10,30,0.6); border: 1px solid rgba(99,102,241,0.2);
        border-radius: 14px; padding: 24px; cursor: pointer;
        transition: all 0.2s; position: relative; overflow: hidden;
      }
      .tf-scenario-card:hover { border-color: rgba(99,102,241,0.5); transform: translateY(-2px); }
      .tf-card-selected { border-color: #6366f1 !important; background: rgba(99,102,241,0.08) !important; }
      .tf-card-diff {
        display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: 0.14em;
        padding: 3px 8px; border-radius: 4px; margin-bottom: 12px;
      }
      .tf-diff-medium  { background: rgba(0,229,255,0.15); color: #00e5ff; }
      .tf-diff-hard    { background: rgba(255,209,102,0.15); color: #FFD166; }
      .tf-diff-expert  { background: rgba(255,90,95,0.15); color: #FF5A5F; }
      .tf-scenario-card h3 { font-size: 18px; font-weight: 700; margin: 0 0 8px; color: #fff; }
      .tf-card-sub { font-size: 13px; color: rgba(180,180,220,0.75); margin: 0 0 16px; line-height: 1.5; }
      .tf-card-meta { display: flex; flex-direction: column; gap: 4px; margin-bottom: 16px; }
      .tf-card-meta span { font-size: 12px; color: rgba(160,160,200,0.6); }
      .tf-start-btn {
        width: 100%; padding: 10px; border-radius: 8px; font-size: 13px; font-weight: 600;
        background: linear-gradient(135deg, #6366f1, #7c3aed); border: none; color: #fff;
        cursor: pointer; transition: all 0.2s;
      }
      .tf-start-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 20px rgba(99,102,241,0.4); }

      /* Game layout */
      .tf-game-layout {
        display: grid; grid-template-columns: 320px 1fr; flex: 1;
        gap: 0; height: calc(100vh - 1px); max-height: 100vh;
      }

      /* Left column */
      .tf-game-left {
        padding: 32px 28px; border-right: 1px solid rgba(99,102,241,0.15);
        display: flex; flex-direction: column; align-items: center; gap: 20px;
        overflow-y: auto;
      }
      .tf-timer-ring { position: relative; width: 160px; height: 160px; flex-shrink: 0; }
      .tf-ring-svg { width: 100%; height: 100%; transform: rotate(-90deg); }
      .tf-ring-bg { fill: none; stroke: rgba(99,102,241,0.12); stroke-width: 8; }
      .tf-ring-fill {
        fill: none; stroke: #00FFB3; stroke-width: 8; stroke-linecap: round;
        transition: stroke-dashoffset 0.9s linear, stroke 0.4s;
      }
      .tf-timer-text {
        position: absolute; inset: 0; display: flex; flex-direction: column;
        align-items: center; justify-content: center;
      }
      .tf-timer-num {
        font-size: 42px; font-weight: 800; color: #00FFB3; line-height: 1;
        transition: color 0.4s;
      }
      @keyframes tf-pulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.08)} }
      .tf-timer-pulse { animation: tf-pulse 0.4s ease infinite; }
      .tf-timer-label { font-size: 11px; color: rgba(180,180,220,0.5); letter-spacing: 0.08em; }
      .tf-flavor {
        font-size: 12px; font-style: italic; color: rgba(160,160,200,0.6); text-align: center;
        line-height: 1.5; padding: 0 4px;
      }
      .tf-metrics-grid {
        display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: 100%;
      }
      .tf-metric {
        background: rgba(8,8,28,0.7); border: 1px solid rgba(99,102,241,0.12);
        border-radius: 10px; padding: 12px; text-align: center;
      }
      .tf-metric-val { font-size: 18px; font-weight: 700; transition: color 0.4s; }
      .tf-metric-key { font-size: 9px; letter-spacing: 0.1em; color: rgba(140,140,180,0.5); margin-top: 4px; }
      @keyframes tf-flash { 0%{opacity:1} 50%{opacity:0.3} 100%{opacity:1} }
      .tf-metric-flash { animation: tf-flash 0.5s ease; }
      .tf-status-bar {
        display: flex; align-items: center; gap: 8px;
        background: rgba(8,8,28,0.7); border: 1px solid rgba(99,102,241,0.12);
        border-radius: 8px; padding: 10px 16px; width: 100%;
      }
      .tf-status-dot {
        width: 8px; height: 8px; border-radius: 50%; background: #FF5A5F;
        animation: tf-pulse 1s ease infinite; flex-shrink: 0;
      }
      #tf-status-text { font-size: 12px; font-weight: 700; letter-spacing: 0.1em; color: #FF5A5F; }
      .tf-win-condition {
        font-size: 11px; color: rgba(0,255,179,0.6); text-align: center; line-height: 1.5;
        background: rgba(0,255,179,0.05); border: 1px solid rgba(0,255,179,0.12);
        border-radius: 8px; padding: 10px 12px; width: 100%;
      }

      /* Right column */
      .tf-game-right {
        display: flex; flex-direction: column; padding: 32px 36px; overflow-y: auto;
      }
      .tf-incident-header { margin-bottom: 24px; }
      .tf-incident-header h2 { font-size: 22px; font-weight: 700; color: #fff; margin: 0 0 4px; }
      .tf-incident-header p { font-size: 13px; color: rgba(160,160,200,0.7); margin: 0; }
      .tf-actions-label, .tf-log-label {
        font-size: 10px; font-weight: 700; letter-spacing: 0.14em;
        color: rgba(140,140,180,0.5); margin-bottom: 12px;
      }
      .tf-actions-list { display: flex; flex-direction: column; gap: 10px; margin-bottom: 28px; }
      .tf-action-btn {
        display: flex; align-items: center; gap: 12px; padding: 14px 18px;
        border-radius: 10px; cursor: pointer; font-size: 14px; font-weight: 500;
        text-align: left; transition: all 0.2s; border: 1px solid;
        background: rgba(8,8,28,0.8);
      }
      .tf-outcome-good   { border-color: rgba(0,255,179,0.15); color: #e0e0ff; }
      .tf-outcome-bad    { border-color: rgba(255,90,95,0.15);  color: #e0e0ff; }
      .tf-outcome-partial{ border-color: rgba(255,209,102,0.15);color: #e0e0ff; }
      .tf-action-btn:hover:not(:disabled) {
        transform: translateX(4px);
        border-color: rgba(99,102,241,0.5);
        background: rgba(99,102,241,0.08);
      }
      .tf-action-btn:disabled, .tf-used {
        opacity: 0.45; cursor: not-allowed; transform: none;
      }
      .tf-action-icon { font-size: 18px; flex-shrink: 0; }
      .tf-action-label { flex: 1; }
      .tf-action-penalty {
        font-size: 11px; font-weight: 700; color: #FF5A5F;
        background: rgba(255,90,95,0.1); border: 1px solid rgba(255,90,95,0.2);
        border-radius: 4px; padding: 2px 6px; flex-shrink: 0;
      }

      /* Log */
      .tf-log {
        flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;
        max-height: 260px; padding-right: 4px;
      }
      .tf-log::-webkit-scrollbar { width: 4px; }
      .tf-log::-webkit-scrollbar-thumb { background: rgba(99,102,241,0.3); border-radius: 2px; }
      .tf-log-entry {
        font-size: 13px; padding: 10px 14px; border-radius: 8px; line-height: 1.4;
        border-left: 3px solid;
      }
      .tf-log-system  { border-color: rgba(99,102,241,0.5); background: rgba(99,102,241,0.08); color: rgba(165,180,252,0.8); }
      .tf-log-good    { border-color: #00FFB3; background: rgba(0,255,179,0.06); color: rgba(200,255,230,0.9); }
      .tf-log-bad     { border-color: #FF5A5F; background: rgba(255,90,95,0.06);  color: rgba(255,200,200,0.9); }
      .tf-log-partial { border-color: #FFD166; background: rgba(255,209,102,0.06);color: rgba(255,240,200,0.9); }
      .tf-log-penalty { font-size: 11px; font-weight: 700; color: #FF5A5F; }

      /* Result screen */
      .tf-result {
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        min-height: 100vh; text-align: center; padding: 48px 32px;
      }
      .tf-result-icon { font-size: 80px; margin-bottom: 20px; }
      .tf-result h2   { font-size: 36px; font-weight: 800; margin: 0 0 12px; color: #fff; }
      .tf-result-sub  { font-size: 16px; color: rgba(160,160,200,0.8); margin: 0 0 32px; }
      .tf-result-score { display: flex; align-items: center; gap: 24px; margin-bottom: 16px; }
      .tf-grade {
        width: 80px; height: 80px; border-radius: 50%; display: flex; align-items: center;
        justify-content: center; font-size: 40px; font-weight: 900;
        background: linear-gradient(135deg, #00FFB3, #6366f1);
        color: #fff; text-shadow: 0 2px 8px rgba(0,0,0,0.4);
      }
      .tf-score-num { font-size: 48px; font-weight: 800; color: #00FFB3; }
      .tf-result-hint { font-size: 15px; color: rgba(165,180,252,0.75); margin-bottom: 40px; max-width: 480px; }
      .tf-result-actions { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; }
      .tf-btn-primary {
        padding: 14px 28px; border-radius: 10px; font-size: 15px; font-weight: 600;
        background: linear-gradient(135deg, #6366f1, #7c3aed); border: none; color: #fff;
        cursor: pointer; transition: all 0.2s;
      }
      .tf-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 6px 24px rgba(99,102,241,0.4); }
      .tf-btn-secondary {
        padding: 14px 28px; border-radius: 10px; font-size: 15px; font-weight: 600;
        background: rgba(10,10,30,0.8); border: 1px solid rgba(99,102,241,0.3);
        color: #a5b4fc; cursor: pointer; transition: all 0.2s;
      }
      .tf-btn-secondary:hover { border-color: rgba(99,102,241,0.6); color: #e0e0ff; }
      .tf-btn-ghost {
        padding: 14px 28px; border-radius: 10px; font-size: 15px;
        background: none; border: 1px solid rgba(255,255,255,0.08);
        color: rgba(140,140,180,0.5); cursor: pointer; transition: all 0.2s;
      }
      .tf-btn-ghost:hover { color: rgba(180,180,220,0.7); border-color: rgba(255,255,255,0.15); }
    `;
    document.head.appendChild(s);
  }
}
