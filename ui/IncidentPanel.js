/**
 * IncidentPanel — incident simulator overlay.
 *
 * Flow: Incident List → Live Incident Log → Diagnosis Quiz → Debrief
 *
 * Listens: incident:start, incident:stage, incident:diagnosis,
 *          incident:answer, incident:debrief, incident:aborted
 * Calls:   IncidentEngine.run(), .answer(), .abort(), .complete()
 */

import { bus }                           from '../engines/EventBus.js';
import { INCIDENTS, IncidentEngine }     from '../engines/IncidentEngine.js';

const CSS = `
#incident-overlay {
  position: fixed;
  inset: 0;
  background: rgba(4, 4, 14, 0.97);
  backdrop-filter: blur(24px);
  z-index: 500;
  display: flex;
  flex-direction: column;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  overflow-y: auto;
  transition: opacity 0.3s;
}
#incident-overlay.hidden { opacity: 0; pointer-events: none; }

/* ── Header ── */
.inc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 28px 12px;
  border-bottom: 1px solid rgba(255,90,95,0.2);
  flex-shrink: 0;
}
.inc-header h2 {
  color: #ff5a5f;
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin: 0;
}
.inc-close-btn {
  background: none;
  border: 1px solid rgba(255,90,95,0.3);
  color: rgba(255,90,95,0.6);
  border-radius: 6px;
  padding: 5px 12px;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}
.inc-close-btn:hover { background: rgba(255,90,95,0.1); color: #ff5a5f; }

/* ── Incident list ── */
#inc-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
  padding: 28px;
  max-width: 960px;
  margin: 0 auto;
  width: 100%;
}
#inc-list.hidden { display: none; }

.inc-card {
  background: rgba(255,255,255,0.02);
  border: 1px solid rgba(255,90,95,0.15);
  border-radius: 12px;
  padding: 20px;
  cursor: pointer;
  transition: all 0.25s;
}
.inc-card:hover {
  background: rgba(255,90,95,0.06);
  border-color: rgba(255,90,95,0.4);
  transform: translateY(-2px);
}
.inc-card-icon { font-size: 28px; margin-bottom: 10px; }
.inc-card-title { font-size: 15px; font-weight: 700; color: #e2e8f0; margin-bottom: 3px; }
.inc-card-subtitle { font-size: 11px; color: rgba(255,255,255,0.35); margin-bottom: 12px; line-height: 1.4; }
.inc-severity-badge {
  display: inline-block;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 4px;
  letter-spacing: 0.06em;
  margin-bottom: 10px;
}
.inc-card-summary {
  font-size: 10.5px;
  color: rgba(255,255,255,0.4);
  line-height: 1.55;
}

/* ── Live incident view ── */
#inc-live {
  display: flex;
  flex-direction: column;
  max-width: 860px;
  margin: 0 auto;
  padding: 20px 28px 40px;
  width: 100%;
  gap: 16px;
}
#inc-live.hidden { display: none; }

#inc-live-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
#inc-live-info h3 { font-size: 16px; color: #e2e8f0; margin: 0 0 4px; }
#inc-live-info .inc-subtitle { font-size: 11px; color: rgba(255,255,255,0.35); }

#inc-elapsed {
  text-align: right;
  font-size: 11px;
  color: rgba(255,90,95,0.7);
  font-weight: 700;
}
#inc-elapsed .elapsed-val {
  font-size: 24px;
  display: block;
  color: #ff5a5f;
  letter-spacing: 0.05em;
}

/* Log */
#inc-log-wrap {
  background: rgba(0,0,0,0.4);
  border: 1px solid rgba(255,90,95,0.12);
  border-radius: 10px;
  overflow: hidden;
}
#inc-log-header {
  padding: 10px 14px;
  border-bottom: 1px solid rgba(255,90,95,0.08);
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: rgba(255,90,95,0.5);
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 8px;
}
.inc-live-dot {
  width: 7px; height: 7px;
  border-radius: 50%;
  background: #ff5a5f;
  animation: incDotPulse 1.2s ease-in-out infinite;
}
@keyframes incDotPulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.4;transform:scale(0.7)} }

#inc-log { padding: 4px 0; min-height: 80px; max-height: 340px; overflow-y: auto; }
#inc-log::-webkit-scrollbar { width: 2px; }
#inc-log::-webkit-scrollbar-thumb { background: rgba(255,90,95,0.3); }

.inc-log-entry {
  display: grid;
  grid-template-columns: 60px 1fr;
  gap: 0;
  padding: 0;
  border-bottom: 1px solid rgba(255,255,255,0.03);
  animation: incEntryIn 0.4s ease-out;
}
@keyframes incEntryIn {
  from { opacity: 0; transform: translateX(-8px); }
  to   { opacity: 1; transform: translateX(0); }
}

.inc-log-time {
  padding: 10px 10px 10px 14px;
  font-size: 9.5px;
  color: rgba(255,255,255,0.25);
  font-variant-numeric: tabular-nums;
  border-right: 1px solid rgba(255,255,255,0.04);
  align-self: stretch;
  display: flex;
  align-items: flex-start;
  padding-top: 12px;
}
.inc-log-content { padding: 10px 14px; }
.inc-log-title {
  font-size: 11.5px;
  font-weight: 700;
  margin-bottom: 4px;
}
.inc-log-symptom {
  font-size: 10.5px;
  color: rgba(255,255,255,0.5);
  line-height: 1.5;
}

.sev-warn     { color: #ffd166; }
.sev-error    { color: #ff8c00; }
.sev-critical { color: #ff5a5f; }
.sev-badge {
  display: inline-block;
  font-size: 8.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 3px;
  margin-left: 6px;
  vertical-align: middle;
  letter-spacing: 0.05em;
}
.sev-badge.warn     { background: rgba(255,209,102,0.15); color: #ffd166; border: 1px solid rgba(255,209,102,0.3); }
.sev-badge.error    { background: rgba(255,140,0,0.15);   color: #ff8c00; border: 1px solid rgba(255,140,0,0.3); }
.sev-badge.critical { background: rgba(255,90,95,0.15);   color: #ff5a5f; border: 1px solid rgba(255,90,95,0.3); }

/* Symptom vs cause callout */
.inc-note-box {
  background: rgba(255,90,95,0.05);
  border: 1px solid rgba(255,90,95,0.15);
  border-radius: 8px;
  padding: 12px 14px;
  font-size: 10.5px;
  color: rgba(255,255,255,0.5);
  line-height: 1.55;
}
.inc-note-box strong { color: rgba(255,90,95,0.8); font-size: 9px; text-transform: uppercase; letter-spacing: 0.06em; display: block; margin-bottom: 5px; }

/* ── Diagnosis quiz ── */
#inc-diagnosis {
  background: rgba(255,255,255,0.02);
  border: 1px solid rgba(168,85,247,0.2);
  border-radius: 10px;
  padding: 18px;
  animation: incEntryIn 0.5s ease-out;
}
#inc-diagnosis.hidden { display: none; }
.inc-diag-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(168,85,247,0.6); font-weight: 700; margin-bottom: 10px; }
.inc-diag-question { font-size: 13px; color: #e2e8f0; margin-bottom: 14px; line-height: 1.5; font-weight: 600; }
.inc-diag-options { display: flex; flex-direction: column; gap: 8px; }
.inc-diag-opt {
  padding: 10px 14px;
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 7px;
  background: rgba(255,255,255,0.03);
  font-size: 11.5px;
  color: rgba(255,255,255,0.65);
  cursor: pointer;
  transition: all 0.2s;
  text-align: left;
  font-family: inherit;
  width: 100%;
}
.inc-diag-opt:hover:not(:disabled) { background: rgba(168,85,247,0.1); border-color: rgba(168,85,247,0.3); color: #e2e8f0; }
.inc-diag-opt.correct { background: rgba(0,255,179,0.1); border-color: rgba(0,255,179,0.4); color: #00ffb3; }
.inc-diag-opt.wrong   { background: rgba(255,90,95,0.08); border-color: rgba(255,90,95,0.25); color: rgba(255,90,95,0.7); }
.inc-diag-opt:disabled { cursor: default; }

/* ── Debrief ── */
#inc-debrief {
  display: flex;
  flex-direction: column;
  gap: 16px;
  animation: incEntryIn 0.5s ease-out;
}
#inc-debrief.hidden { display: none; }

.inc-debrief-section { background: rgba(255,255,255,0.02); border: 1px solid rgba(99,102,241,0.15); border-radius: 10px; padding: 16px; }
.inc-section-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(165,180,252,0.5); font-weight: 700; margin-bottom: 10px; }
.inc-root-cause-text { font-size: 12px; color: rgba(255,255,255,0.75); line-height: 1.65; }

.inc-cascade { display: flex; flex-direction: column; gap: 0; }
.inc-cascade-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid rgba(255,255,255,0.04);
}
.inc-cascade-row:last-child { border-bottom: none; }
.inc-cascade-num {
  width: 20px; height: 20px;
  border-radius: 50%;
  background: rgba(255,90,95,0.2);
  border: 1px solid rgba(255,90,95,0.4);
  color: #ff5a5f;
  font-size: 9px;
  font-weight: 700;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}
.inc-cascade-label { font-size: 11.5px; font-weight: 700; color: rgba(255,255,255,0.8); margin-bottom: 2px; }
.inc-cascade-detail { font-size: 10.5px; color: rgba(255,255,255,0.4); line-height: 1.45; }

.inc-mitigation-row {
  padding: 10px 12px;
  border-radius: 7px;
  background: rgba(0,255,179,0.04);
  border: 1px solid rgba(0,255,179,0.1);
  margin-bottom: 6px;
}
.inc-mitigation-row:last-child { margin-bottom: 0; }
.inc-mit-label { font-size: 11px; font-weight: 700; color: #00ffb3; margin-bottom: 3px; }
.inc-mit-detail { font-size: 10.5px; color: rgba(255,255,255,0.45); line-height: 1.5; }

.inc-lesson-box {
  background: rgba(168,85,247,0.06);
  border: 1px solid rgba(168,85,247,0.2);
  border-radius: 8px;
  padding: 14px;
  font-size: 11.5px;
  color: rgba(255,255,255,0.7);
  line-height: 1.65;
  font-style: italic;
}

.inc-debrief-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 4px; }
.inc-btn {
  padding: 10px 20px;
  border-radius: 8px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  letter-spacing: 0.04em;
  transition: all 0.2s;
  border: none;
}
.inc-btn-primary { background: linear-gradient(135deg, #ff5a5f, #ff8c00); color: white; }
.inc-btn-primary:hover { opacity: 0.9; transform: translateY(-1px); }
.inc-btn-ghost { background: rgba(255,255,255,0.05); color: rgba(255,255,255,0.5); border: 1px solid rgba(255,255,255,0.1); }
.inc-btn-ghost:hover { background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.8); }

/* Waiting state */
.inc-waiting {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  font-size: 10.5px;
  color: rgba(255,255,255,0.3);
}
.inc-waiting-dots span {
  display: inline-block;
  width: 4px; height: 4px;
  border-radius: 50%;
  background: rgba(255,90,95,0.5);
  animation: incWaitDot 1.4s ease-in-out infinite;
  margin: 0 1px;
}
.inc-waiting-dots span:nth-child(2) { animation-delay: 0.2s; }
.inc-waiting-dots span:nth-child(3) { animation-delay: 0.4s; }
@keyframes incWaitDot { 0%,80%,100%{opacity:0.2} 40%{opacity:1} }
`;

export class IncidentPanel {
  #overlay    = null;
  #engine     = null;
  #activeId   = null;
  #startTime  = null;
  #elapsedInt = null;
  #stageCount = 0;

  constructor(incidentEngine) {
    this.#engine = incidentEngine;
    this.#inject();
    this.#bindBus();
  }

  open() {
    this.#showView('list');
    this.#overlay.classList.remove('hidden');
  }

  close() {
    this.#overlay.classList.add('hidden');
    if (this.#activeId) this.#engine.abort();
    this.#stopElapsed();
  }

  // ── Private: setup ─────────────────────────────────────────────

  #inject() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    this.#overlay = document.createElement('div');
    this.#overlay.id = 'incident-overlay';
    this.#overlay.classList.add('hidden');
    this.#overlay.innerHTML = `
      <div class="inc-header">
        <h2>⚠ Incident Simulator</h2>
        <button class="inc-close-btn" id="inc-close">✕ Exit</button>
      </div>
      <div id="inc-list"></div>
      <div id="inc-live" class="hidden">
        <div id="inc-live-top">
          <div id="inc-live-info">
            <h3 id="inc-live-title"></h3>
            <div class="inc-subtitle" id="inc-live-subtitle"></div>
          </div>
          <div id="inc-elapsed">
            <span class="elapsed-val" id="inc-elapsed-val">00:00</span>
            incident time
          </div>
        </div>
        <div id="inc-log-wrap">
          <div id="inc-log-header">
            <div class="inc-live-dot"></div>
            LIVE INCIDENT LOG
          </div>
          <div id="inc-log">
            <div class="inc-waiting">Incident starting<div class="inc-waiting-dots"><span></span><span></span><span></span></div></div>
          </div>
        </div>
        <div id="inc-diagnosis" class="hidden">
          <div class="inc-diag-label">🔎 Root Cause Analysis</div>
          <div class="inc-diag-question" id="inc-diag-q"></div>
          <div class="inc-diag-options" id="inc-diag-opts"></div>
        </div>
        <div id="inc-debrief" class="hidden"></div>
      </div>
    `;
    document.body.appendChild(this.#overlay);

    this.#overlay.querySelector('#inc-close').addEventListener('click', () => this.close());
    this.#renderList();
  }

  #renderList() {
    const list = this.#overlay.querySelector('#inc-list');
    list.innerHTML = INCIDENTS.map(inc => `
      <div class="inc-card" data-id="${inc.id}">
        <div class="inc-card-icon">${inc.icon}</div>
        <div class="inc-card-title">${inc.title}</div>
        <div class="inc-card-subtitle">${inc.subtitle}</div>
        <div class="inc-severity-badge" style="background:${inc.severityColor}22;color:${inc.severityColor};border:1px solid ${inc.severityColor}44">${inc.severity}</div>
        <div class="inc-card-summary">${inc.summary}</div>
      </div>
    `).join('');

    list.querySelectorAll('.inc-card').forEach(card => {
      card.addEventListener('click', () => this.#start(card.dataset.id));
    });
  }

  // ── Private: bus bindings ──────────────────────────────────────

  #bindBus() {
    bus.on('incident:start', ({ incident }) => {
      this.#activeId  = incident.id;
      this.#stageCount = 0;
      this.#overlay.querySelector('#inc-live-title').textContent   = `${incident.icon}  ${incident.title}`;
      this.#overlay.querySelector('#inc-live-subtitle').textContent = incident.subtitle;
      this.#overlay.querySelector('#inc-log').innerHTML = `
        <div class="inc-waiting">Cascade beginning<div class="inc-waiting-dots"><span></span><span></span><span></span></div></div>
      `;
      this.#overlay.querySelector('#inc-diagnosis').classList.add('hidden');
      this.#overlay.querySelector('#inc-debrief').classList.add('hidden');
      this.#showView('live');
      this.#startElapsed();
    });

    bus.on('incident:stage', ({ stageIndex, stage }) => {
      this.#stageCount++;
      this.#appendLogEntry(stageIndex, stage);
    });

    bus.on('incident:diagnosis', ({ incidentId, question, options, correctIndex }) => {
      this.#stopElapsed();
      this.#renderDiagnosis(question, options, correctIndex);
    });

    bus.on('incident:answer', ({ chosen, correct }) => {
      this.#lockDiagnosisOptions(chosen, correct);
    });

    bus.on('incident:debrief', ({ incidentId, debrief }) => {
      const incident = INCIDENTS.find(i => i.id === incidentId);
      this.#renderDebrief(incident, debrief);
    });

    bus.on('incident:aborted', () => {
      this.#stopElapsed();
      this.#activeId = null;
    });
  }

  // ── Private: log entries ───────────────────────────────────────

  #appendLogEntry(index, stage) {
    const log = this.#overlay.querySelector('#inc-log');

    // Remove waiting indicator on first real entry
    const waiting = log.querySelector('.inc-waiting');
    if (waiting) waiting.remove();

    const elapsed = this.#startTime ? Math.round((Date.now() - this.#startTime) / 1000) : 0;
    const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const ss = String(elapsed % 60).padStart(2, '0');

    const entry = document.createElement('div');
    entry.className = 'inc-log-entry';
    entry.innerHTML = `
      <div class="inc-log-time">T+${mm}:${ss}</div>
      <div class="inc-log-content">
        <div class="inc-log-title sev-${stage.severity}">
          ${stage.title}
          <span class="sev-badge ${stage.severity}">${stage.severity.toUpperCase()}</span>
        </div>
        <div class="inc-log-symptom">${stage.symptom}</div>
      </div>
    `;
    log.appendChild(entry);
    log.scrollTop = log.scrollHeight;
  }

  // ── Private: diagnosis ─────────────────────────────────────────

  #renderDiagnosis(question, options, correctIndex) {
    const diagEl = this.#overlay.querySelector('#inc-diagnosis');
    diagEl.querySelector('#inc-diag-q').textContent = question;

    const optsEl = diagEl.querySelector('#inc-diag-opts');
    optsEl.innerHTML = options.map((opt, i) => `
      <button class="inc-diag-opt" data-index="${i}">${opt}</button>
    `).join('');

    optsEl.querySelectorAll('.inc-diag-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        this.#engine.answer(this.#activeId, parseInt(btn.dataset.index));
      });
    });

    diagEl.classList.remove('hidden');
    diagEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  #lockDiagnosisOptions(chosen, correct) {
    const opts = this.#overlay.querySelectorAll('.inc-diag-opt');
    opts.forEach((btn, i) => {
      btn.disabled = true;
      const idx = parseInt(btn.dataset.index);
      if (idx === chosen && correct)  btn.classList.add('correct');
      if (idx === chosen && !correct) btn.classList.add('wrong');
      // Always reveal the correct one after a moment
      if (!correct) {
        setTimeout(() => {
          this.#overlay.querySelectorAll('.inc-diag-opt').forEach(b => {
            if (parseInt(b.dataset.index) !== chosen) b.classList.add('correct');
          });
        }, 900);
      }
    });
  }

  // ── Private: debrief ──────────────────────────────────────────

  #renderDebrief(incident, debrief) {
    const debriefEl = this.#overlay.querySelector('#inc-debrief');

    const cascadeRows = debrief.cascade.map((row, i) => `
      <div class="inc-cascade-row">
        <div class="inc-cascade-num">${i + 1}</div>
        <div>
          <div class="inc-cascade-label">${row.label}</div>
          <div class="inc-cascade-detail">${row.detail}</div>
        </div>
      </div>
    `).join('');

    const mitigationRows = debrief.mitigations.map(m => `
      <div class="inc-mitigation-row">
        <div class="inc-mit-label">✓ ${m.label}</div>
        <div class="inc-mit-detail">${m.detail}</div>
      </div>
    `).join('');

    debriefEl.innerHTML = `
      <div class="inc-debrief-section">
        <div class="inc-section-label">Root Cause</div>
        <div class="inc-root-cause-text">${debrief.rootCause}</div>
      </div>
      <div class="inc-debrief-section">
        <div class="inc-section-label">Failure Cascade</div>
        <div class="inc-cascade">${cascadeRows}</div>
      </div>
      <div class="inc-debrief-section">
        <div class="inc-section-label">Mitigations</div>
        ${mitigationRows}
      </div>
      <div class="inc-lesson-box">"${debrief.lessonsLearned}"</div>
      <div class="inc-debrief-actions">
        <button class="inc-btn inc-btn-ghost" id="inc-back-list">← Run Another Incident</button>
      </div>
    `;

    debriefEl.classList.remove('hidden');
    debriefEl.scrollIntoView({ behavior: 'smooth', block: 'start' });

    debriefEl.querySelector('#inc-back-list').addEventListener('click', () => {
      this.#engine.complete(this.#activeId ?? incident?.id);
      this.#showView('list');
    });
  }

  // ── Private: helpers ──────────────────────────────────────────

  #start(id) {
    this.#engine.run(id);
  }

  #startElapsed() {
    this.#startTime = Date.now();
    const el = this.#overlay.querySelector('#inc-elapsed-val');
    this.#elapsedInt = setInterval(() => {
      const s = Math.floor((Date.now() - this.#startTime) / 1000);
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      el.textContent = `${mm}:${ss}`;
    }, 500);
  }

  #stopElapsed() {
    clearInterval(this.#elapsedInt);
    this.#elapsedInt = null;
  }

  #showView(view) {
    this.#overlay.querySelector('#inc-list').classList.toggle('hidden', view !== 'list');
    this.#overlay.querySelector('#inc-live').classList.toggle('hidden', view !== 'live');
  }
}
