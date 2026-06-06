/**
 * InterviewPanel — full-screen interview simulator overlay.
 *
 * Flow: Challenge List → Workspace (timer + checklist + notes) → Scorecard
 *
 * Listens: interview:evaluated { result }
 * Calls:   InterviewEngine.evaluate(...)
 */

import { bus }                          from '../engines/EventBus.js';
import { CHALLENGES, InterviewEngine }  from '../engines/InterviewEngine.js';

const engine = new InterviewEngine();

const CSS = `
#interview-overlay {
  position: fixed;
  inset: 0;
  background: rgba(4,4,14,0.96);
  backdrop-filter: blur(24px);
  z-index: 500;
  display: flex;
  flex-direction: column;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  overflow-y: auto;
  transition: opacity 0.3s;
}
#interview-overlay.hidden {
  opacity: 0;
  pointer-events: none;
}
#interview-overlay .iv-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 28px 14px;
  border-bottom: 1px solid rgba(99,102,241,0.2);
  flex-shrink: 0;
}
#interview-overlay .iv-header h2 {
  color: #a5b4fc;
  font-size: 14px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin: 0;
}
.iv-close-btn {
  background: none;
  border: 1px solid rgba(165,180,252,0.25);
  color: rgba(165,180,252,0.6);
  border-radius: 6px;
  padding: 5px 12px;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}
.iv-close-btn:hover { background: rgba(165,180,252,0.1); color: #a5b4fc; }

/* ── Challenge list ── */
#iv-challenge-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
  padding: 28px;
  max-width: 1100px;
  margin: 0 auto;
  width: 100%;
}
.iv-challenge-card {
  background: rgba(255,255,255,0.03);
  border: 1px solid rgba(99,102,241,0.2);
  border-radius: 12px;
  padding: 20px;
  cursor: pointer;
  transition: all 0.25s;
}
.iv-challenge-card:hover {
  background: rgba(99,102,241,0.08);
  border-color: rgba(99,102,241,0.5);
  transform: translateY(-2px);
}
.iv-card-icon { font-size: 28px; margin-bottom: 10px; }
.iv-card-title { font-size: 15px; font-weight: 700; color: #e2e8f0; margin-bottom: 2px; }
.iv-card-subtitle { font-size: 11px; color: rgba(255,255,255,0.4); margin-bottom: 10px; }
.iv-card-level {
  display: inline-block;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 20px;
  letter-spacing: 0.05em;
  margin-bottom: 12px;
}
.iv-card-meta { font-size: 10.5px; color: rgba(255,255,255,0.4); }
.iv-card-meta span { color: rgba(165,180,252,0.7); }

/* ── Workspace ── */
#iv-workspace {
  display: flex;
  flex-direction: column;
  gap: 0;
  max-width: 900px;
  margin: 0 auto;
  padding: 20px 28px 40px;
  width: 100%;
}
#iv-workspace.hidden { display: none; }
#iv-challenge-list.hidden { display: none; }
#iv-scorecard.hidden { display: none; }

#iv-ws-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 20px;
  margin-bottom: 18px;
}
#iv-ws-info { flex: 1; }
#iv-ws-info h3 { color: #e2e8f0; font-size: 16px; margin: 0 0 4px; }
#iv-ws-info .ws-subtitle { color: rgba(255,255,255,0.4); font-size: 11px; }

#iv-timer {
  font-size: 28px;
  font-weight: 700;
  color: #a5b4fc;
  letter-spacing: 0.06em;
  text-align: right;
  min-width: 100px;
}
#iv-timer.warn { color: #ffd166; }
#iv-timer.danger { color: #ff5a5f; animation: timer-pulse 1s ease-in-out infinite; }
@keyframes timer-pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }

#iv-ws-columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.iv-section {
  background: rgba(255,255,255,0.02);
  border: 1px solid rgba(99,102,241,0.15);
  border-radius: 10px;
  padding: 16px;
}
.iv-section-title {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: rgba(165,180,252,0.5);
  margin-bottom: 12px;
  font-weight: 700;
}
.iv-req-item, .iv-con-item {
  font-size: 11px;
  color: rgba(255,255,255,0.65);
  padding: 4px 0;
  border-bottom: 1px solid rgba(255,255,255,0.04);
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.iv-req-item::before { content: '→'; color: #a5b4fc; flex-shrink: 0; }
.iv-con-item::before { content: '⚠'; color: #ffd166; flex-shrink: 0; font-size: 10px; }

#iv-component-grid {
  margin-top: 16px;
  background: rgba(255,255,255,0.02);
  border: 1px solid rgba(99,102,241,0.15);
  border-radius: 10px;
  padding: 16px;
}
.iv-component-checks {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.iv-comp-check {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: rgba(255,255,255,0.03);
  border: 1px solid rgba(255,255,255,0.07);
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.2s;
  user-select: none;
}
.iv-comp-check:hover { background: rgba(99,102,241,0.1); border-color: rgba(99,102,241,0.3); }
.iv-comp-check.checked {
  background: rgba(99,102,241,0.15);
  border-color: rgba(99,102,241,0.5);
}
.iv-comp-check input[type=checkbox] { display: none; }
.iv-check-box {
  width: 14px; height: 14px;
  border: 1.5px solid rgba(165,180,252,0.4);
  border-radius: 3px;
  flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  font-size: 10px;
  color: transparent;
  transition: all 0.15s;
}
.iv-comp-check.checked .iv-check-box {
  background: #6366f1;
  border-color: #6366f1;
  color: white;
}
.iv-comp-label { font-size: 11px; color: rgba(255,255,255,0.7); }
.iv-comp-check.checked .iv-comp-label { color: #e2e8f0; }
.iv-comp-pts {
  margin-left: auto;
  font-size: 9.5px;
  color: rgba(165,180,252,0.5);
  font-weight: 700;
}
.iv-comp-check.checked .iv-comp-pts { color: #a5b4fc; }
.iv-required-dot {
  width: 5px; height: 5px;
  border-radius: 50%;
  background: #00ffb3;
  flex-shrink: 0;
}

#iv-notes-area {
  margin-top: 16px;
  background: rgba(255,255,255,0.02);
  border: 1px solid rgba(99,102,241,0.15);
  border-radius: 10px;
  padding: 16px;
}
#iv-notes {
  width: 100%;
  height: 80px;
  background: rgba(255,255,255,0.03);
  border: 1px solid rgba(99,102,241,0.2);
  border-radius: 7px;
  color: rgba(255,255,255,0.8);
  font-family: inherit;
  font-size: 11.5px;
  padding: 10px;
  resize: none;
  outline: none;
  box-sizing: border-box;
  margin-top: 8px;
  transition: border-color 0.2s;
}
#iv-notes:focus { border-color: rgba(99,102,241,0.5); }

#iv-ws-actions {
  display: flex;
  gap: 10px;
  margin-top: 16px;
  justify-content: flex-end;
}
.iv-btn {
  padding: 10px 22px;
  border-radius: 8px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  letter-spacing: 0.04em;
  transition: all 0.2s;
  border: none;
}
.iv-btn-primary {
  background: linear-gradient(135deg, #6366f1, #a855f7);
  color: white;
}
.iv-btn-primary:hover { opacity: 0.9; transform: translateY(-1px); }
.iv-btn-ghost {
  background: rgba(255,255,255,0.05);
  color: rgba(255,255,255,0.5);
  border: 1px solid rgba(255,255,255,0.1);
}
.iv-btn-ghost:hover { background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.8); }

/* ── Scorecard ── */
#iv-scorecard {
  max-width: 820px;
  margin: 0 auto;
  padding: 24px 28px 60px;
  width: 100%;
}
#iv-score-hero {
  text-align: center;
  padding: 28px 0 24px;
  border-bottom: 1px solid rgba(99,102,241,0.15);
  margin-bottom: 24px;
}
#iv-grade-letter {
  font-size: 72px;
  font-weight: 900;
  line-height: 1;
  margin-bottom: 6px;
}
#iv-grade-label { font-size: 14px; font-weight: 600; margin-bottom: 4px; }
#iv-score-number { font-size: 13px; color: rgba(255,255,255,0.5); }

#iv-dims-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 24px;
}
.iv-dim-card {
  background: rgba(255,255,255,0.03);
  border: 1px solid rgba(99,102,241,0.15);
  border-radius: 8px;
  padding: 14px;
  text-align: center;
}
.iv-dim-name { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: rgba(165,180,252,0.5); margin-bottom: 6px; }
.iv-dim-score { font-size: 22px; font-weight: 700; color: #a5b4fc; }

#iv-comp-results { margin-bottom: 24px; }
.iv-comp-result-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 7px;
  margin-bottom: 4px;
  font-size: 11px;
}
.iv-comp-result-row.included { background: rgba(0,255,179,0.06); border: 1px solid rgba(0,255,179,0.15); }
.iv-comp-result-row.excluded { background: rgba(255,90,95,0.05); border: 1px solid rgba(255,90,95,0.1); }
.iv-comp-result-row.excluded.optional { background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.06); }
.iv-comp-result-icon { font-size: 13px; flex-shrink: 0; }
.iv-comp-result-name { font-weight: 600; color: rgba(255,255,255,0.8); min-width: 150px; }
.iv-comp-result-pts { color: rgba(165,180,252,0.7); font-size: 10.5px; margin-left: auto; }
.iv-comp-result-reason { font-size: 10px; color: rgba(255,255,255,0.35); padding: 4px 12px 4px 23px; margin-bottom: 2px; line-height: 1.5; }

#iv-followups { margin-bottom: 24px; }
.iv-followup-item {
  padding: 12px 14px;
  border-left: 3px solid rgba(168,85,247,0.4);
  background: rgba(168,85,247,0.05);
  border-radius: 0 7px 7px 0;
  font-size: 11.5px;
  color: rgba(255,255,255,0.7);
  margin-bottom: 8px;
  line-height: 1.55;
}
.iv-followup-q { color: rgba(168,85,247,0.7); font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 5px; font-weight: 700; }
`;

export class InterviewPanel {
  #overlay     = null;
  #challenge   = null;
  #startTime   = null;
  #timerInt    = null;
  #view        = 'list'; // 'list' | 'workspace' | 'scorecard'

  constructor() {
    this.#inject();
  }

  open() {
    this.#showView('list');
    this.#overlay.classList.remove('hidden');
  }

  close() {
    this.#overlay.classList.add('hidden');
    this.#stopTimer();
  }

  #inject() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    this.#overlay = document.createElement('div');
    this.#overlay.id = 'interview-overlay';
    this.#overlay.classList.add('hidden');

    this.#overlay.innerHTML = `
      <div class="iv-header">
        <h2>System Design Interview Simulator</h2>
        <button class="iv-close-btn" id="iv-close">✕ Exit</button>
      </div>
      <div id="iv-challenge-list"></div>
      <div id="iv-workspace" class="hidden">
        <div id="iv-ws-top">
          <div id="iv-ws-info">
            <h3 id="iv-ws-title"></h3>
            <div class="ws-subtitle" id="iv-ws-subtitle"></div>
          </div>
          <div id="iv-timer">00:00</div>
        </div>
        <div id="iv-ws-columns">
          <div class="iv-section">
            <div class="iv-section-title">Requirements</div>
            <div id="iv-requirements"></div>
          </div>
          <div class="iv-section">
            <div class="iv-section-title">Constraints</div>
            <div id="iv-constraints"></div>
          </div>
        </div>
        <div id="iv-component-grid">
          <div class="iv-section-title">Select Components</div>
          <div class="iv-component-checks" id="iv-components"></div>
        </div>
        <div id="iv-notes-area">
          <div class="iv-section-title">Design Notes</div>
          <textarea id="iv-notes" placeholder="Sketch your reasoning: why each component, tradeoffs, bottlenecks…"></textarea>
        </div>
        <div id="iv-ws-actions">
          <button class="iv-btn iv-btn-ghost" id="iv-back-btn">← Back</button>
          <button class="iv-btn iv-btn-primary" id="iv-submit-btn">Submit Design →</button>
        </div>
      </div>
      <div id="iv-scorecard" class="hidden"></div>
    `;

    document.body.appendChild(this.#overlay);

    this.#overlay.querySelector('#iv-close').addEventListener('click', () => this.close());
    this.#overlay.querySelector('#iv-back-btn').addEventListener('click', () => {
      this.#stopTimer();
      this.#showView('list');
    });
    this.#overlay.querySelector('#iv-submit-btn').addEventListener('click', () => this.#submit());

    this.#renderChallengeList();
  }

  #renderChallengeList() {
    const list = this.#overlay.querySelector('#iv-challenge-list');
    list.innerHTML = CHALLENGES.map(c => `
      <div class="iv-challenge-card" data-id="${c.id}">
        <div class="iv-card-icon">${c.icon}</div>
        <div class="iv-card-title">${c.title}</div>
        <div class="iv-card-subtitle">${c.subtitle}</div>
        <div class="iv-card-level" style="background:${c.levelColor}22;color:${c.levelColor};border:1px solid ${c.levelColor}44">${c.level}</div>
        <div class="iv-card-meta">
          ⏱ <span>${c.timeMin} min</span> &nbsp;·&nbsp;
          🧩 <span>${Object.keys(c.components).length}</span> components
        </div>
      </div>
    `).join('');

    list.querySelectorAll('.iv-challenge-card').forEach(card => {
      card.addEventListener('click', () => this.#startChallenge(card.dataset.id));
    });
  }

  #startChallenge(id) {
    this.#challenge = CHALLENGES.find(c => c.id === id);
    if (!this.#challenge) return;

    const ch = this.#challenge;
    this.#overlay.querySelector('#iv-ws-title').textContent = `${ch.icon}  ${ch.title}`;
    this.#overlay.querySelector('#iv-ws-subtitle').textContent = ch.subtitle;

    this.#overlay.querySelector('#iv-requirements').innerHTML =
      ch.requirements.map(r => `<div class="iv-req-item">${r}</div>`).join('');
    this.#overlay.querySelector('#iv-constraints').innerHTML =
      ch.constraints.map(c => `<div class="iv-con-item">${c}</div>`).join('');

    const grid = this.#overlay.querySelector('#iv-components');
    grid.innerHTML = Object.entries(ch.components).map(([key, def]) => `
      <label class="iv-comp-check" data-key="${key}">
        <div class="iv-check-box">✓</div>
        ${def.required ? '<div class="iv-required-dot" title="Required"></div>' : ''}
        <span class="iv-comp-label">${def.label}</span>
        <span class="iv-comp-pts">${def.points}pt</span>
      </label>
    `).join('');

    grid.querySelectorAll('.iv-comp-check').forEach(el => {
      el.addEventListener('click', () => {
        el.classList.toggle('checked');
      });
    });

    this.#overlay.querySelector('#iv-notes').value = '';
    this.#showView('workspace');
    this.#startTimer(ch.timeMin * 60);
  }

  #startTimer(totalSec) {
    this.#startTime = Date.now();
    const timerEl = this.#overlay.querySelector('#iv-timer');
    const updateTimer = () => {
      const elapsed = Math.floor((Date.now() - this.#startTime) / 1000);
      const remaining = Math.max(0, totalSec - elapsed);
      const m = String(Math.floor(remaining / 60)).padStart(2, '0');
      const s = String(remaining % 60).padStart(2, '0');
      timerEl.textContent = `${m}:${s}`;

      const pct = remaining / totalSec;
      timerEl.className = '';
      timerEl.id = 'iv-timer';
      if (pct <= 0.1) timerEl.classList.add('danger');
      else if (pct <= 0.25) timerEl.classList.add('warn');
    };
    updateTimer();
    this.#timerInt = setInterval(updateTimer, 500);
  }

  #stopTimer() {
    clearInterval(this.#timerInt);
    this.#timerInt = null;
  }

  #submit() {
    if (!this.#challenge) return;
    this.#stopTimer();

    const selected = [...this.#overlay.querySelectorAll('.iv-comp-check.checked')]
      .map(el => el.dataset.key);
    const notes = this.#overlay.querySelector('#iv-notes').value;
    const elapsed = this.#startTime ? Date.now() - this.#startTime : 0;

    const result = engine.evaluate(this.#challenge.id, selected, notes, elapsed);
    this.#renderScorecard(result);
    this.#showView('scorecard');
  }

  #renderScorecard(result) {
    const ch = this.#challenge;
    const sc = this.#overlay.querySelector('#iv-scorecard');

    const compRows = Object.entries(result.componentScores).map(([, cs]) => {
      const included = cs.included;
      const icon = included ? '✓' : (cs.required ? '✕' : '○');
      const rowClass = included ? 'included' : (cs.required ? 'excluded' : 'excluded optional');
      return `
        <div class="iv-comp-result-row ${rowClass}">
          <span class="iv-comp-result-icon">${icon}</span>
          <span class="iv-comp-result-name">${cs.label}</span>
          <span class="iv-comp-result-pts">${included ? `+${cs.points}` : `0 / ${cs.maxPoints}`}pt</span>
        </div>
        <div class="iv-comp-result-reason">${cs.reason}</div>
      `;
    }).join('');

    const followUpHtml = result.followUps.map((q, i) => `
      <div class="iv-followup-item">
        <div class="iv-followup-q">Follow-up ${i + 1}</div>
        ${q}
      </div>
    `).join('');

    sc.innerHTML = `
      <div id="iv-score-hero">
        <div id="iv-grade-letter" style="color:${result.grade.color}">${result.grade.letter}</div>
        <div id="iv-grade-label" style="color:${result.grade.color}">${result.grade.label}</div>
        <div id="iv-score-number">${result.totalScore} / 100 &nbsp;·&nbsp; ${ch.title} &nbsp;·&nbsp; ${Math.round(result.timeUsedMs / 60000)} min used</div>
      </div>
      <div id="iv-dims-row">
        ${Object.entries(result.dimensions).map(([dim, score]) => `
          <div class="iv-dim-card">
            <div class="iv-dim-name">${dim}</div>
            <div class="iv-dim-score">${score}</div>
          </div>
        `).join('')}
      </div>
      <div id="iv-comp-results">
        <div class="iv-section-title" style="font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:rgba(165,180,252,.5);margin-bottom:10px;font-weight:700;">Component Analysis</div>
        ${compRows}
      </div>
      <div id="iv-followups">
        <div class="iv-section-title" style="font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:rgba(165,180,252,.5);margin-bottom:10px;font-weight:700;">Atlas Would Ask…</div>
        ${followUpHtml}
      </div>
      <div style="text-align:center;margin-top:16px;">
        <button class="iv-btn iv-btn-ghost" id="iv-retry-btn">← Try Another Challenge</button>
      </div>
    `;

    sc.querySelector('#iv-retry-btn').addEventListener('click', () => this.#showView('list'));
  }

  #showView(view) {
    this.#view = view;
    this.#overlay.querySelector('#iv-challenge-list').classList.toggle('hidden', view !== 'list');
    this.#overlay.querySelector('#iv-workspace').classList.toggle('hidden', view !== 'workspace');
    this.#overlay.querySelector('#iv-scorecard').classList.toggle('hidden', view !== 'scorecard');
  }
}
