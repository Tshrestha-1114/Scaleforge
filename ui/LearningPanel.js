/**
 * LearningPanel — renders the active learning module stage.
 *
 * Slides in from the right. Renders each of the 6 stage types:
 *   learn | watch | break | fix | interview | score
 *
 * Coordinates with LearningEngine, SimulationEngine, IncidentEngine,
 * and InterviewEngine via events and direct calls.
 *
 * Listens: learning:module_opened, learning:stage_changed,
 *          learning:fix_applied, learning:module_complete
 */

import { bus }                            from '../engines/EventBus.js';
import { MODULES }                        from '../engines/LearningEngine.js';
import { InterviewEngine, CHALLENGES }    from '../engines/InterviewEngine.js';

const ivEngine = new InterviewEngine();

const CSS = `
#learning-panel {
  position: fixed;
  top: 0;
  right: 0;
  width: 440px;
  height: 100vh;
  background: rgba(4, 4, 16, 0.97);
  border-left: 1px solid rgba(99,102,241,0.2);
  backdrop-filter: blur(24px);
  z-index: 400;
  display: flex;
  flex-direction: column;
  transform: translateX(100%);
  transition: transform 0.35s cubic-bezier(0.4,0,0.2,1);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}
#learning-panel.open {
  transform: translateX(0);
}
#lp-header {
  padding: 16px 20px 12px;
  border-bottom: 1px solid rgba(99,102,241,0.12);
  flex-shrink: 0;
}
#lp-module-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
#lp-module-title .lp-icon { font-size: 18px; }
#lp-module-title .lp-name {
  font-size: 13px;
  font-weight: 700;
  color: #e2e8f0;
}
#lp-close {
  margin-left: auto;
  background: none;
  border: 1px solid rgba(165,180,252,0.2);
  color: rgba(165,180,252,0.5);
  border-radius: 5px;
  padding: 3px 9px;
  font-family: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.15s;
}
#lp-close:hover { color: #a5b4fc; border-color: rgba(165,180,252,0.5); }

/* Stage progress dots */
#lp-progress {
  display: flex;
  gap: 6px;
  align-items: center;
}
.lp-dot {
  width: 24px; height: 4px;
  border-radius: 2px;
  background: rgba(99,102,241,0.2);
  transition: background 0.3s;
  cursor: pointer;
  position: relative;
}
.lp-dot.completed  { background: rgba(0,255,179,0.5); }
.lp-dot.active     { background: #6366f1; }
.lp-dot-label {
  position: absolute;
  bottom: -16px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 7px;
  color: rgba(165,180,252,0.4);
  white-space: nowrap;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.lp-dot.active .lp-dot-label { color: #a5b4fc; }

#lp-body {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}
#lp-body::-webkit-scrollbar { width: 3px; }
#lp-body::-webkit-scrollbar-thumb { background: rgba(99,102,241,0.3); }
#lp-iv-thread {
  max-height: 340px;
  overflow-y: auto;
  padding-right: 4px;
  scroll-behavior: smooth;
}
#lp-iv-thread::-webkit-scrollbar { width: 2px; }
#lp-iv-thread::-webkit-scrollbar-thumb { background: rgba(168,85,247,0.3); }

/* Stage header */
.lp-stage-header { margin-bottom: 20px; }
.lp-stage-type {
  font-size: 8.5px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: rgba(165,180,252,0.45);
  font-weight: 700;
  margin-bottom: 5px;
}
.lp-stage-title {
  font-size: 17px;
  font-weight: 700;
  color: #e2e8f0;
  line-height: 1.25;
}

/* ── Learn stage ── */
.lp-section { margin-bottom: 22px; }
.lp-section-heading {
  font-size: 11px;
  font-weight: 700;
  color: rgba(165,180,252,0.8);
  text-transform: uppercase;
  letter-spacing: 0.07em;
  margin-bottom: 8px;
  padding-bottom: 5px;
  border-bottom: 1px solid rgba(99,102,241,0.12);
}
.lp-body-text {
  font-size: 12px;
  color: rgba(255,255,255,0.65);
  line-height: 1.7;
  white-space: pre-wrap;
}
.lp-cards { display: flex; flex-direction: column; gap: 8px; }
.lp-concept-card {
  border-radius: 8px;
  padding: 12px 14px;
  border: 1px solid rgba(99,102,241,0.15);
  background: rgba(99,102,241,0.04);
}
.lp-card-term {
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 4px;
}
.lp-card-detail {
  font-size: 11px;
  color: rgba(255,255,255,0.55);
  line-height: 1.55;
  margin-bottom: 4px;
}
.lp-card-example {
  font-size: 10px;
  color: rgba(165,180,252,0.5);
  font-style: italic;
  line-height: 1.45;
}
.lp-tradeoffs { display: flex; flex-direction: column; gap: 6px; }
.lp-tradeoff {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 11.5px;
  color: rgba(255,255,255,0.6);
  line-height: 1.5;
  padding: 6px 10px;
  border-radius: 6px;
}
.lp-tradeoff.pos { background: rgba(0,255,179,0.04); border: 1px solid rgba(0,255,179,0.1); }
.lp-tradeoff.neg { background: rgba(255,90,95,0.04);  border: 1px solid rgba(255,90,95,0.1); }
.lp-tradeoff-icon { font-size: 13px; flex-shrink: 0; margin-top: 1px; }

/* ── Watch stage ── */
.lp-watch-step {
  background: rgba(255,255,255,0.02);
  border: 1px solid rgba(99,102,241,0.15);
  border-radius: 10px;
  padding: 14px;
  margin-bottom: 12px;
  transition: border-color 0.3s;
}
.lp-watch-step.active {
  border-color: rgba(99,102,241,0.5);
  background: rgba(99,102,241,0.06);
}
.lp-watch-step.done {
  border-color: rgba(0,255,179,0.2);
  opacity: 0.7;
}
.lp-watch-instruction {
  font-size: 12px;
  color: rgba(255,255,255,0.7);
  line-height: 1.6;
  margin-bottom: 10px;
}
.lp-watch-annotation {
  font-size: 11px;
  color: #a5b4fc;
  background: rgba(99,102,241,0.1);
  border-radius: 6px;
  padding: 8px 10px;
  display: none;
  line-height: 1.5;
}
.lp-watch-step.done .lp-watch-annotation { display: block; }
.lp-watch-metric {
  font-size: 10px;
  color: rgba(255,209,102,0.7);
  margin-top: 6px;
  font-style: italic;
  display: none;
}
.lp-watch-step.done .lp-watch-metric { display: block; }
.lp-watch-btn {
  padding: 7px 14px;
  border-radius: 6px;
  background: rgba(99,102,241,0.15);
  border: 1px solid rgba(99,102,241,0.35);
  color: #a5b4fc;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}
.lp-watch-btn:hover { background: rgba(99,102,241,0.25); }
.lp-watch-btn:disabled { opacity: 0.4; cursor: default; }

/* ── Break stage ── */
.lp-break-scenario-nav {
  display: flex;
  gap: 6px;
  margin-bottom: 14px;
}
.lp-break-nav-dot {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: rgba(255,90,95,0.15);
  transition: background 0.3s;
}
.lp-break-nav-dot.active { background: #FF5A5F; }
.lp-break-nav-dot.done   { background: rgba(0,255,179,0.5); }
.lp-break-setup {
  font-size: 12px;
  color: rgba(255,255,255,0.65);
  line-height: 1.65;
  padding: 12px 14px;
  background: rgba(255,90,95,0.05);
  border: 1px solid rgba(255,90,95,0.2);
  border-radius: 8px;
  margin-bottom: 12px;
}
.lp-break-scenario-title {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: #FF5A5F;
  margin-bottom: 8px;
}
.lp-break-obs-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 14px;
}
.lp-break-obs {
  font-size: 11px;
  color: rgba(255,255,255,0.5);
  padding: 6px 10px;
  background: rgba(255,255,255,0.02);
  border-left: 2px solid rgba(255,90,95,0.3);
  border-radius: 0 5px 5px 0;
  opacity: 0;
  transition: opacity 0.5s;
}
.lp-break-obs.visible { opacity: 1; }
.lp-break-question {
  font-size: 12.5px;
  font-weight: 600;
  color: rgba(255,255,255,0.85);
  line-height: 1.55;
  margin-bottom: 10px;
  padding: 12px;
  background: rgba(168,85,247,0.05);
  border: 1px solid rgba(168,85,247,0.2);
  border-radius: 8px;
  display: none;
  animation: lpFadeIn 0.4s ease;
}
.lp-break-question.show { display: block; }
.lp-break-options { display: flex; flex-direction: column; gap: 7px; margin-bottom: 12px; }
.lp-break-option {
  padding: 9px 12px;
  border-radius: 7px;
  border: 1px solid rgba(99,102,241,0.2);
  background: rgba(255,255,255,0.02);
  font-size: 11.5px;
  color: rgba(255,255,255,0.7);
  cursor: pointer;
  transition: all 0.15s;
}
.lp-break-option:hover { background: rgba(99,102,241,0.08); border-color: rgba(99,102,241,0.4); }
.lp-break-option.correct { background: rgba(0,255,179,0.08); border-color: rgba(0,255,179,0.4); color: #00ffb3; }
.lp-break-option.wrong   { background: rgba(255,90,95,0.07); border-color: rgba(255,90,95,0.3); color: rgba(255,90,95,0.7); }
.lp-break-reveal {
  font-size: 11.5px;
  color: rgba(255,255,255,0.65);
  line-height: 1.7;
  padding: 12px 14px;
  background: rgba(168,85,247,0.06);
  border: 1px solid rgba(168,85,247,0.2);
  border-radius: 8px;
  display: none;
  animation: lpFadeIn 0.5s ease;
  margin-bottom: 10px;
}
.lp-break-reveal.show { display: block; }
@keyframes lpFadeIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
.lp-break-next-scenario {
  width: 100%;
  padding: 9px;
  border-radius: 7px;
  background: rgba(255,90,95,0.12);
  border: 1px solid rgba(255,90,95,0.3);
  color: #FF5A5F;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s;
  display: none;
}
.lp-break-next-scenario.show { display: block; }
.lp-break-next-scenario:hover { background: rgba(255,90,95,0.2); }

/* ── Fix stage ── */
.lp-fix-state {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 16px;
}
.lp-fix-metric {
  background: rgba(255,255,255,0.02);
  border: 1px solid rgba(99,102,241,0.12);
  border-radius: 7px;
  padding: 10px;
  text-align: center;
}
.lp-fix-metric-label {
  font-size: 8.5px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: rgba(165,180,252,0.4);
  margin-bottom: 4px;
}
.lp-fix-metric-val {
  font-size: 14px;
  font-weight: 700;
  transition: color 0.5s;
}
.lp-fix-choice {
  border-radius: 8px;
  border: 1px solid rgba(99,102,241,0.2);
  padding: 11px 13px;
  margin-bottom: 8px;
  background: rgba(255,255,255,0.02);
  cursor: pointer;
  transition: all 0.2s;
  font-size: 11.5px;
  color: rgba(255,255,255,0.75);
  font-weight: 600;
}
.lp-fix-choice:hover:not(.selected) { background: rgba(99,102,241,0.08); border-color: rgba(99,102,241,0.4); }
.lp-fix-choice.selected { cursor: default; }
.lp-fix-choice.good     { border-color: rgba(0,255,179,0.4);  background: rgba(0,255,179,0.06);  color: #00ffb3; }
.lp-fix-choice.bad      { border-color: rgba(255,90,95,0.35); background: rgba(255,90,95,0.06);  color: rgba(255,90,95,0.8); }
.lp-fix-choice.partial  { border-color: rgba(255,209,102,0.4);background: rgba(255,209,102,0.06);color: #FFD166; }
.lp-fix-explanation {
  font-size: 11px;
  color: rgba(255,255,255,0.5);
  line-height: 1.6;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(255,255,255,0.06);
  display: none;
}
.lp-fix-explanation.show { display: block; animation: lpFadeIn 0.4s ease; }
.lp-fix-success {
  background: rgba(0,255,179,0.08);
  border: 1px solid rgba(0,255,179,0.25);
  border-radius: 8px;
  padding: 14px;
  font-size: 12px;
  color: #00ffb3;
  line-height: 1.6;
  display: none;
  animation: lpFadeIn 0.5s ease;
  margin-top: 10px;
}
.lp-fix-success.show { display: block; }

/* ── Interview stage ── */
.lp-interview-intro {
  font-size: 11.5px;
  color: rgba(255,255,255,0.6);
  line-height: 1.65;
  margin-bottom: 14px;
  padding: 11px 13px;
  background: rgba(168,85,247,0.05);
  border: 1px solid rgba(168,85,247,0.15);
  border-radius: 8px;
}
.lp-iv-progress {
  display: flex;
  gap: 5px;
  margin-bottom: 16px;
}
.lp-iv-prog-dot {
  flex: 1;
  height: 3px;
  border-radius: 2px;
  background: rgba(168,85,247,0.15);
  transition: background 0.3s;
}
.lp-iv-prog-dot.active   { background: #a855f7; }
.lp-iv-prog-dot.answered { background: rgba(0,255,179,0.5); }
.lp-iv-atlas-block {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
  animation: lpFadeIn 0.4s ease;
}
.lp-iv-avatar {
  width: 28px; height: 28px;
  border-radius: 50%;
  background: linear-gradient(135deg, #6366f1, #a855f7);
  display: flex; align-items: center; justify-content: center;
  font-size: 13px;
  flex-shrink: 0;
  margin-top: 2px;
}
.lp-iv-bubble {
  background: rgba(168,85,247,0.07);
  border: 1px solid rgba(168,85,247,0.2);
  border-radius: 0 10px 10px 10px;
  padding: 10px 12px;
  font-size: 12px;
  color: rgba(255,255,255,0.8);
  line-height: 1.6;
  font-weight: 500;
}
.lp-iv-response-block {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
  flex-direction: row-reverse;
  animation: lpFadeIn 0.3s ease;
}
.lp-iv-response-bubble {
  background: rgba(99,102,241,0.1);
  border: 1px solid rgba(99,102,241,0.25);
  border-radius: 10px 0 10px 10px;
  padding: 9px 12px;
  font-size: 11.5px;
  color: rgba(255,255,255,0.7);
  line-height: 1.55;
  max-width: 85%;
}
.lp-iv-input-area {
  margin-top: 4px;
}
.lp-iv-textarea {
  width: 100%;
  box-sizing: border-box;
  background: rgba(255,255,255,0.03);
  border: 1px solid rgba(99,102,241,0.25);
  border-radius: 8px;
  color: rgba(255,255,255,0.8);
  font-family: inherit;
  font-size: 12px;
  line-height: 1.5;
  padding: 10px 12px;
  resize: none;
  min-height: 70px;
  transition: border-color 0.2s;
}
.lp-iv-textarea:focus { outline: none; border-color: rgba(99,102,241,0.5); }
.lp-iv-textarea::placeholder { color: rgba(255,255,255,0.2); }
.lp-iv-send {
  margin-top: 7px;
  padding: 8px 16px;
  border-radius: 6px;
  background: linear-gradient(135deg, #6366f1, #a855f7);
  border: none;
  color: white;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: opacity 0.2s;
}
.lp-iv-send:hover { opacity: 0.88; }
.lp-iv-send:disabled { opacity: 0.35; cursor: default; }

/* ── Score stage ── */
.lp-score-hero {
  text-align: center;
  padding: 24px 0 20px;
}
.lp-score-trophy { font-size: 48px; margin-bottom: 10px; }
.lp-score-title { font-size: 18px; font-weight: 700; color: #e2e8f0; margin-bottom: 4px; }
.lp-score-sub { font-size: 11px; color: rgba(255,255,255,0.35); }
.lp-concepts-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 14px 0;
}
.lp-concept-tag {
  padding: 3px 10px;
  border-radius: 20px;
  font-size: 10px;
  font-weight: 600;
  background: rgba(0,255,179,0.1);
  border: 1px solid rgba(0,255,179,0.25);
  color: #00ffb3;
}
.lp-score-quote {
  font-size: 11.5px;
  color: rgba(165,180,252,0.6);
  font-style: italic;
  line-height: 1.65;
  padding: 14px;
  border-left: 3px solid rgba(168,85,247,0.4);
  background: rgba(168,85,247,0.04);
  border-radius: 0 6px 6px 0;
  margin: 16px 0;
}
.lp-next-module {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  background: rgba(255,255,255,0.02);
  border: 1px solid rgba(99,102,241,0.15);
  border-radius: 10px;
  opacity: 0.6;
}
.lp-next-module .nm-icon { font-size: 22px; }
.lp-next-module .nm-label { font-size: 9px; color: rgba(165,180,252,0.4); text-transform: uppercase; letter-spacing: 0.07em; }
.lp-next-module .nm-title { font-size: 13px; font-weight: 700; color: rgba(255,255,255,0.5); }
.lp-next-module .nm-lock { margin-left: auto; font-size: 16px; }

/* ── Nav footer ── */
#lp-footer {
  padding: 14px 20px;
  border-top: 1px solid rgba(99,102,241,0.1);
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
}
.lp-nav-btn {
  padding: 9px 18px;
  border-radius: 7px;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s;
  border: none;
  letter-spacing: 0.03em;
}
.lp-nav-btn.primary {
  background: linear-gradient(135deg, #6366f1, #a855f7);
  color: white;
}
.lp-nav-btn.primary:hover { opacity: 0.9; transform: translateY(-1px); }
.lp-nav-btn.primary:disabled { opacity: 0.35; transform: none; cursor: default; }
.lp-nav-btn.ghost {
  background: rgba(255,255,255,0.04);
  color: rgba(255,255,255,0.4);
  border: 1px solid rgba(255,255,255,0.08);
}
.lp-nav-btn.ghost:hover { background: rgba(255,255,255,0.08); color: rgba(255,255,255,0.7); }
.lp-stage-counter {
  font-size: 10px;
  color: rgba(165,180,252,0.35);
}
`;

const STAGE_TYPE_LABELS = {
  learn:     '📖 Learn',
  watch:     '👁 Watch',
  break:     '💥 Break',
  fix:       '🔧 Fix',
  interview: '🎓 Interview',
  score:     '🏆 Complete',
};

export class LearningPanel {
  #el              = null;
  #engine          = null;
  #simEngine       = null;
  #incEngine       = null;
  #module          = null;
  #stageIndex      = 0;
  #watchStep       = 0;
  #fixApplied      = new Set();
  #sidebar         = null;
  #breakScenario   = 0;   // which sub-scenario we're on (0–2)
  #ivQuestion      = 0;   // which interview question we're on

  constructor(learningEngine, simEngine, incEngine) {
    this.#engine    = learningEngine;
    this.#simEngine = simEngine;
    this.#incEngine = incEngine;
    this.#inject();
    this.#bindBus();
  }

  setSidebar(sidebar) { this.#sidebar = sidebar; }

  // ── Bus bindings ───────────────────────────────────────────────

  #bindBus() {
    bus.on('learning:module_opened', ({ module, stageIndex }) => {
      this.#module     = module;
      this.#stageIndex = stageIndex ?? 0;
      this.#fixApplied = new Set();
      this.#renderStage();
      this.#open();
      this.#sidebar?.setActiveModule(module.id);
    });

    bus.on('learning:stage_changed', ({ stage, stageIndex }) => {
      this.#stageIndex = stageIndex;
      this.#renderStage();
    });

    bus.on('learning:fix_applied', () => {
      // Fix completion is handled directly in #bindFix now
    });

    bus.on('learning:module_complete', () => {
      this.#sidebar?.refreshProgress();
    });

    // When sim:complete fires during watch stage, advance to next watch step
    bus.on('sim:complete', ({ scenario }) => {
      if (this.#module && this.#currentStage()?.type === 'watch') {
        this.#onSimComplete(scenario);
      }
    });
  }

  // ── Open / close ───────────────────────────────────────────────

  #open() {
    this.#el.classList.add('open');
  }

  close() {
    this.#el.classList.remove('open');
    this.#sidebar?.setActiveModule(null);
  }

  // ── Render dispatch ────────────────────────────────────────────

  #renderStage() {
    if (!this.#module) return;
    const stage = this.#currentStage();
    if (!stage) return;

    this.#updateProgressDots();

    const body = this.#el.querySelector('#lp-body');
    body.scrollTop = 0;

    switch (stage.type) {
      case 'learn':     body.innerHTML = this.#renderLearn(stage);     this.#bindLearn(stage);     break;
      case 'watch':     body.innerHTML = this.#renderWatch(stage);     this.#bindWatch(stage);     break;
      case 'break':     body.innerHTML = this.#renderBreak(stage);     this.#bindBreak(stage);     break;
      case 'fix':       body.innerHTML = this.#renderFix(stage);       this.#bindFix(stage);       break;
      case 'interview': body.innerHTML = this.#renderInterview(stage); this.#bindInterview(stage); break;
      case 'score':     body.innerHTML = this.#renderScore(stage);     this.#bindScore(stage);     break;
    }

    this.#updateFooter();
  }

  // ── Stage: Learn ───────────────────────────────────────────────

  #renderLearn(stage) {
    const sections = stage.sections.map(sec => {
      let inner = '';

      if (sec.body) {
        inner = `<div class="lp-body-text">${this.#esc(sec.body)}</div>`;
      }

      if (sec.cards) {
        inner = `<div class="lp-cards">${sec.cards.map(c => `
          <div class="lp-concept-card" style="border-color:${c.color}33;background:${c.color}08">
            <div class="lp-card-term" style="color:${c.color}">${c.term}</div>
            <div class="lp-card-detail">${c.detail}</div>
            <div class="lp-card-example">${this.#esc(c.example)}</div>
          </div>
        `).join('')}</div>`;
      }

      if (sec.tradeoffs) {
        inner = `<div class="lp-tradeoffs">${sec.tradeoffs.map(t => `
          <div class="lp-tradeoff ${t.positive ? 'pos' : 'neg'}">
            <span class="lp-tradeoff-icon">${t.positive ? '✓' : '✗'}</span>
            <span>${t.text}</span>
          </div>
        `).join('')}</div>`;
      }

      return `
        <div class="lp-section">
          <div class="lp-section-heading">${sec.heading}</div>
          ${inner}
        </div>
      `;
    }).join('');

    return `
      <div class="lp-stage-header">
        <div class="lp-stage-type">${STAGE_TYPE_LABELS.learn}</div>
        <div class="lp-stage-title">${stage.title}</div>
      </div>
      ${sections}
    `;
  }

  #bindLearn() {
    // Footer "Continue" enabled immediately
  }

  // ── Stage: Watch ───────────────────────────────────────────────

  #renderWatch(stage) {
    this.#watchStep = 0;
    const steps = stage.steps.map((step, i) => `
      <div class="lp-watch-step ${i === 0 ? 'active' : ''}" data-step="${i}">
        <div class="lp-watch-instruction">${step.instruction}</div>
        <button class="lp-watch-btn" data-step="${i}" ${i !== 0 ? 'disabled' : ''}>
          ▶ Run Simulation
        </button>
        <div class="lp-watch-annotation">${step.annotation}</div>
        <div class="lp-watch-metric">${step.metric}</div>
      </div>
    `).join('');

    return `
      <div class="lp-stage-header">
        <div class="lp-stage-type">${STAGE_TYPE_LABELS.watch}</div>
        <div class="lp-stage-title">${stage.title}</div>
      </div>
      <div id="lp-watch-steps">${steps}</div>
    `;
  }

  #bindWatch(stage) {
    this.#el.querySelectorAll('.lp-watch-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const stepIdx = parseInt(btn.dataset.step);
        const step    = stage.steps[stepIdx];
        btn.disabled  = true;
        btn.textContent = '⏳ Running…';
        this.#simEngine?.run(step.scenario);
        // sim:complete will call #onSimComplete
      });
    });
  }

  #onSimComplete(scenario) {
    const stage = this.#currentStage();
    if (!stage || stage.type !== 'watch') return;

    const stepEl = this.#el.querySelector(`.lp-watch-step[data-step="${this.#watchStep}"]`);
    if (stepEl) {
      stepEl.classList.remove('active');
      stepEl.classList.add('done');
      const btn = stepEl.querySelector('.lp-watch-btn');
      if (btn) btn.textContent = '✓ Done';
    }

    this.#watchStep++;

    const nextStep = this.#el.querySelector(`.lp-watch-step[data-step="${this.#watchStep}"]`);
    if (nextStep) {
      nextStep.classList.add('active');
      const nextBtn = nextStep.querySelector('.lp-watch-btn');
      if (nextBtn) nextBtn.disabled = false;
    }

    // All steps done — enable Continue
    if (this.#watchStep >= stage.steps.length) {
      this.#setNextEnabled(true);
    }
  }

  // ── Stage: Break ───────────────────────────────────────────────

  #renderBreak(stage) {
    this.#breakScenario = 0;
    const sc = stage.scenarios[0];
    const navDots = stage.scenarios.map((_, i) =>
      `<div class="lp-break-nav-dot ${i === 0 ? 'active' : ''}" data-i="${i}"></div>`
    ).join('');

    return `
      <div class="lp-stage-header">
        <div class="lp-stage-type">${STAGE_TYPE_LABELS.break}</div>
        <div class="lp-stage-title">${stage.title}</div>
      </div>
      <div class="lp-break-scenario-nav">${navDots}</div>
      <div id="lp-break-inner">${this.#renderBreakScenario(sc)}</div>
    `;
  }

  #renderBreakScenario(sc) {
    const obsList = sc.observations.map((obs, i) =>
      `<div class="lp-break-obs" data-oi="${i}">${obs.text}</div>`
    ).join('');

    const optHtml = sc.options.map((opt, i) =>
      `<div class="lp-break-option" data-oi="${i}">${opt.label}</div>`
    ).join('');

    return `
      <div class="lp-break-scenario-title">${sc.title}</div>
      <div class="lp-break-setup">${sc.setup}</div>
      <button class="lp-watch-btn" id="lp-break-fire" style="width:100%;margin-bottom:12px">
        ⚠ Observe This Failure
      </button>
      <div class="lp-break-obs-list" id="lp-obs-list">${obsList}</div>
      <div class="lp-break-question" id="lp-break-q">${sc.question}</div>
      <div class="lp-break-options" id="lp-break-opts" style="display:none">${optHtml}</div>
      <div class="lp-break-reveal" id="lp-break-reveal"></div>
      <button class="lp-break-next-scenario" id="lp-break-next">Next Scenario →</button>
    `;
  }

  #bindBreak(stage) {
    this.#bindBreakScenario(stage, stage.scenarios[0]);
  }

  #bindBreakScenario(stage, sc) {
    const fireBtn = this.#el.querySelector('#lp-break-fire');
    if (!fireBtn) return;

    fireBtn.addEventListener('click', () => {
      fireBtn.disabled = true;
      fireBtn.textContent = '⏳ Observing…';

      // Show observations progressively
      sc.observations.forEach((obs, i) => {
        setTimeout(() => {
          const el = this.#el.querySelector(`.lp-break-obs[data-oi="${i}"]`);
          if (el) el.classList.add('visible');
        }, obs.time + 300);
      });

      // Apply node effects
      sc.nodeEffects?.forEach(ne => {
        setTimeout(() => bus.emit('fix:node_effect', { id: ne.id, color: ne.color }), ne.time + 300);
      });

      const lastObs = sc.observations[sc.observations.length - 1];
      const revealAt = (lastObs?.time ?? 0) + 1800;

      setTimeout(() => {
        fireBtn.textContent = '✓ Observation complete';
        // Show question + options
        this.#el.querySelector('#lp-break-q')?.classList.add('show');
        this.#el.querySelector('#lp-break-opts').style.display = 'flex';
        this.#el.querySelector('#lp-break-opts').style.flexDirection = 'column';

        this.#el.querySelectorAll('.lp-break-option').forEach(opt => {
          opt.addEventListener('click', () => {
            const chosen = parseInt(opt.dataset.oi);
            const isCorrect = chosen === sc.correctIndex;

            this.#el.querySelectorAll('.lp-break-option').forEach(o => {
              const idx = parseInt(o.dataset.oi);
              if (idx === sc.correctIndex) o.classList.add('correct');
              else if (idx === chosen && !isCorrect) o.classList.add('wrong');
              o.style.pointerEvents = 'none';
            });

            const revealEl = this.#el.querySelector('#lp-break-reveal');
            revealEl.innerHTML = sc.reveal;
            revealEl.classList.add('show');

            const nextBtn = this.#el.querySelector('#lp-break-next');
            const isLast = this.#breakScenario >= stage.scenarios.length - 1;
            if (isLast) {
              nextBtn.textContent = '✓ All scenarios complete';
              nextBtn.style.background = 'rgba(0,255,179,0.12)';
              nextBtn.style.borderColor = 'rgba(0,255,179,0.3)';
              nextBtn.style.color = '#00ffb3';
              nextBtn.classList.add('show');
              nextBtn.addEventListener('click', () => this.#setNextEnabled(true));
            } else {
              nextBtn.classList.add('show');
              nextBtn.addEventListener('click', () => this.#advanceBreakScenario(stage));
            }
          });
        });
      }, revealAt);
    });
  }

  #advanceBreakScenario(stage) {
    this.#breakScenario++;
    const sc = stage.scenarios[this.#breakScenario];

    // Update nav dots
    this.#el.querySelectorAll('.lp-break-nav-dot').forEach((dot, i) => {
      dot.classList.toggle('done', i < this.#breakScenario);
      dot.classList.toggle('active', i === this.#breakScenario);
    });

    const inner = this.#el.querySelector('#lp-break-inner');
    if (inner) {
      inner.innerHTML = this.#renderBreakScenario(sc);
      this.#bindBreakScenario(stage, sc);
    }
  }

  // ── Stage: Fix ────────────────────────────────────────────────

  #renderFix(stage) {
    const m = stage.brokenMetrics;
    const metricHtml = `
      <div class="lp-fix-state">
        <div class="lp-fix-metric">
          <div class="lp-fix-metric-label">p99 Latency</div>
          <div class="lp-fix-metric-val" id="fm-latency" style="color:${m.latencyColor ?? '#FF5A5F'}">${m.latency}</div>
        </div>
        <div class="lp-fix-metric">
          <div class="lp-fix-metric-label">Cache Hit</div>
          <div class="lp-fix-metric-val" id="fm-cache" style="color:#FF5A5F">${m.cacheHit}</div>
        </div>
        <div class="lp-fix-metric">
          <div class="lp-fix-metric-label">Throughput</div>
          <div class="lp-fix-metric-val" id="fm-throughput" style="color:#FF5A5F">${m.throughput}</div>
        </div>
        <div class="lp-fix-metric">
          <div class="lp-fix-metric-label">Error Rate</div>
          <div class="lp-fix-metric-val" id="fm-errors" style="color:#FF5A5F">${m.errorRate}</div>
        </div>
      </div>
      <div id="fm-status-bar" style="font-size:10px;font-weight:700;color:#FF5A5F;text-align:center;letter-spacing:0.08em;margin-bottom:14px;">
        ▲ SYSTEM STATUS: ${m.status}
      </div>
    `;

    const choiceHtml = stage.choices.map(c => `
      <div class="lp-fix-choice" data-id="${c.id}">
        ${c.label}
        <div class="lp-fix-explanation" id="fix-exp-${c.id}">${c.explanation}</div>
      </div>
    `).join('');

    return `
      <div class="lp-stage-header">
        <div class="lp-stage-type">${STAGE_TYPE_LABELS.fix}</div>
        <div class="lp-stage-title">${stage.title}</div>
      </div>
      <p style="font-size:11.5px;color:rgba(255,255,255,0.5);line-height:1.6;margin-bottom:14px">${stage.intro}</p>
      ${metricHtml}
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.07em;color:rgba(165,180,252,0.45);margin-bottom:8px;font-weight:700;">Choose your action:</div>
      ${choiceHtml}
      <div class="lp-fix-success" id="lp-fix-success"></div>
    `;
  }

  #bindFix(stage) {
    this.#el.querySelectorAll('.lp-fix-choice').forEach(el => {
      el.addEventListener('click', () => {
        // Prevent double-clicks
        if (el.classList.contains('selected')) return;

        const choiceId = el.dataset.id;
        const choice   = stage.choices.find(c => c.id === choiceId);
        if (!choice) return;

        // Mark all as selected (disable further clicks)
        this.#el.querySelectorAll('.lp-fix-choice').forEach(c => {
          c.classList.add('selected');
          c.style.pointerEvents = 'none';
        });

        // Style the chosen option
        el.classList.add(choice.outcome); // 'good' | 'bad' | 'partial'
        this.#el.querySelector(`#fix-exp-${choiceId}`)?.classList.add('show');

        // Update metrics display
        this.#applyFixEffect(choice.effect);

        // Apply node visual if good/partial
        if (choice.outcome === 'good') {
          bus.emit('fix:node_effect', { id: 'cache', color: '#00FFB3' });
          bus.emit('fix:node_effect', { id: 'db', color: '#22C55E' });
        } else if (choice.outcome === 'partial') {
          bus.emit('fix:node_effect', { id: 'db', color: '#FFD166' });
        } else {
          bus.emit('fix:node_effect', { id: 'db', color: '#FF5A5F' });
        }

        // Show outcome message and enable Continue
        const successEl = this.#el.querySelector('#lp-fix-success');
        if (choice.outcome === 'good') {
          successEl.innerHTML = `✓ Correct. System recovering. ${choice.effect.status} — p99 back to ${choice.effect.latency}.`;
          successEl.classList.add('show');
          this.#setNextEnabled(true);
        } else {
          successEl.innerHTML = `${choice.outcome === 'bad' ? '✗' : '△'} ${choice.outcome === 'bad' ? 'That made things worse.' : 'Partial improvement — but not enough.'} Review the explanation above, then continue.`;
          successEl.style.background = choice.outcome === 'bad' ? 'rgba(255,90,95,0.08)' : 'rgba(255,209,102,0.08)';
          successEl.style.borderColor = choice.outcome === 'bad' ? 'rgba(255,90,95,0.25)' : 'rgba(255,209,102,0.25)';
          successEl.style.color = choice.outcome === 'bad' ? '#FF5A5F' : '#FFD166';
          successEl.classList.add('show');
          // Always let them continue — the lesson is in the consequence
          setTimeout(() => this.#setNextEnabled(true), 1200);
        }
      });
    });
  }

  #applyFixEffect(effect) {
    const setMetric = (id, val, color) => {
      const el = this.#el.querySelector(id);
      if (el) { el.textContent = val; el.style.color = color; }
    };

    const latColor = effect.latencyColor ?? (parseInt(effect.latency) < 100 ? '#00FFB3' : parseInt(effect.latency) < 500 ? '#FFD166' : '#FF5A5F');
    const hitColor = parseInt(effect.cacheHit) > 60 ? '#00FFB3' : parseInt(effect.cacheHit) > 20 ? '#FFD166' : '#FF5A5F';
    const errColor = parseInt(effect.errorRate) < 2 ? '#00FFB3' : parseInt(effect.errorRate) < 15 ? '#FFD166' : '#FF5A5F';
    const tpColor  = parseInt(effect.throughput) > 300 ? '#00FFB3' : parseInt(effect.throughput) > 100 ? '#FFD166' : '#FF5A5F';

    setMetric('#fm-latency',    effect.latency,    latColor);
    setMetric('#fm-cache',      effect.cacheHit,   hitColor);
    setMetric('#fm-throughput', effect.throughput,  tpColor);
    setMetric('#fm-errors',     effect.errorRate,  errColor);

    const statusBar = this.#el.querySelector('#fm-status-bar');
    if (statusBar && effect.status) {
      const statusColor = effect.status === 'RECOVERING' ? '#00FFB3' : effect.status === 'DEGRADED' ? '#FFD166' : '#FF5A5F';
      statusBar.textContent = `▲ SYSTEM STATUS: ${effect.status}`;
      statusBar.style.color = statusColor;
    }
  }

  // ── Stage: Interview ──────────────────────────────────────────

  #renderInterview(stage) {
    this.#ivQuestion = 0;
    this.#ivAwaitingPushBack = false;
    const first = stage.conversation[0];
    const progDots = stage.conversation.map((_, i) =>
      `<div class="lp-iv-prog-dot ${i === 0 ? 'active' : ''}" data-i="${i}"></div>`
    ).join('');

    return `
      <div class="lp-stage-header">
        <div class="lp-stage-type">${STAGE_TYPE_LABELS.interview}</div>
        <div class="lp-stage-title">${stage.title}</div>
      </div>
      <div class="lp-interview-intro">${stage.intro}</div>
      <div class="lp-iv-progress">${progDots}</div>
      <div id="lp-iv-thread">
        ${this.#renderAtlasBubble(first.question)}
      </div>
      <div id="lp-iv-input-area" class="lp-iv-input-area">
        <textarea class="lp-iv-textarea" id="lp-iv-ta" placeholder="Type your answer here…" rows="3"></textarea>
        <button class="lp-iv-send" id="lp-iv-send">Send →</button>
      </div>
    `;
  }

  #renderAtlasBubble(text) {
    return `
      <div class="lp-iv-atlas-block">
        <div class="lp-iv-avatar">⬡</div>
        <div class="lp-iv-bubble">${text}</div>
      </div>
    `;
  }

  #renderUserBubble(text) {
    return `
      <div class="lp-iv-response-block">
        <div class="lp-iv-response-bubble">${this.#esc(text)}</div>
      </div>
    `;
  }

  #bindInterview(stage) {
    this.#el.querySelector('#lp-iv-send').addEventListener('click', () => {
      this.#submitInterviewAnswer(stage);
    });
    this.#el.querySelector('#lp-iv-ta').addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) this.#submitInterviewAnswer(stage);
    });
  }

  // Tracks whether we're awaiting a push-back answer on the current question
  #ivAwaitingPushBack = false;

  #submitInterviewAnswer(stage) {
    const ta = this.#el.querySelector('#lp-iv-ta');
    if (!ta) return;
    const answer = ta.value.trim();
    if (!answer) return;

    const qConfig = stage.conversation[this.#ivQuestion];
    if (!qConfig) return;

    ta.disabled = true;
    const sendBtn = this.#el.querySelector('#lp-iv-send');
    sendBtn.disabled = true;
    sendBtn.textContent = '…';

    const lower = answer.toLowerCase();
    const thread = this.#el.querySelector('#lp-iv-thread');

    setTimeout(() => {
      thread.insertAdjacentHTML('beforeend', this.#renderUserBubble(answer));

      // ── Push-back mode: evaluate the push-back answer ──────────────
      if (this.#ivAwaitingPushBack) {
        this.#ivAwaitingPushBack = false;

        const pbKeywords = qConfig.pushBackKeywords ?? [];
        const pbMatched  = pbKeywords.filter(kw => lower.includes(kw));
        const pbGood     = pbMatched.length >= 2;
        const pbResponse = pbGood
          ? qConfig.pushBackGood
          : (qConfig.pushBackWeak ?? qConfig.pushBackGood);

        setTimeout(() => {
          thread.insertAdjacentHTML('beforeend', this.#renderAtlasBubble(pbResponse));
          thread.scrollTop = thread.scrollHeight;
          // Now mark this question done and move to next
          this.#completeQuestion(stage, ta, sendBtn, thread);
        }, 700);
        return;
      }

      // ── Normal question mode ───────────────────────────────────────
      const matched = qConfig.keywords.filter(kw => lower.includes(kw));
      const isGood  = matched.length >= 2;

      setTimeout(() => {
        thread.insertAdjacentHTML('beforeend', this.#renderAtlasBubble(
          isGood ? qConfig.responseGood : qConfig.responseWeak
        ));
        thread.scrollTop = thread.scrollHeight;

        if (isGood && qConfig.pushBack) {
          // Fire push-back challenge — stay on same question until answered
          setTimeout(() => {
            thread.insertAdjacentHTML('beforeend', this.#renderAtlasBubble(
              `<span style="color:rgba(255,209,102,0.9);font-size:10px;font-weight:700;letter-spacing:0.06em;display:block;margin-bottom:6px">⬡ ATLAS PUSH-BACK</span>${qConfig.pushBack}`
            ));
            thread.scrollTop = thread.scrollHeight;
            this.#ivAwaitingPushBack = true;
            ta.value = '';
            ta.disabled = false;
            ta.focus();
            sendBtn.disabled = false;
            sendBtn.textContent = 'Send →';
          }, 800);
        } else {
          // Weak answer or no push-back — advance directly
          this.#completeQuestion(stage, ta, sendBtn, thread);
        }
      }, 700);
    }, 300);
  }

  // Mark current question's dot as done, increment counter, load next question or finish
  #completeQuestion(stage, ta, sendBtn, thread) {
    const dot = this.#el.querySelector(`.lp-iv-prog-dot[data-i="${this.#ivQuestion}"]`);
    if (dot) { dot.classList.remove('active'); dot.classList.add('answered'); }

    this.#ivQuestion++;
    const isLast = this.#ivQuestion >= stage.conversation.length;

    if (isLast) {
      setTimeout(() => {
        this.#el.querySelector('#lp-iv-input-area').innerHTML = `
          <div style="padding:10px 0;font-size:11.5px;color:rgba(0,255,179,0.8);font-weight:600;">
            ✓ Interview complete. Click Continue to see your score.
          </div>
        `;
        this.#setNextEnabled(true);
      }, 400);
    } else {
      const nextQ = stage.conversation[this.#ivQuestion];
      setTimeout(() => {
        thread.insertAdjacentHTML('beforeend', this.#renderAtlasBubble(nextQ.question));
        thread.scrollTop = thread.scrollHeight;

        const nextDot = this.#el.querySelector(`.lp-iv-prog-dot[data-i="${this.#ivQuestion}"]`);
        if (nextDot) nextDot.classList.add('active');

        ta.value = '';
        ta.disabled = false;
        ta.focus();
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send →';
      }, 600);
    }
  }

  // ── Stage: Score ──────────────────────────────────────────────

  #renderScore(stage) {
    const concepts = this.#module.concepts.map(c =>
      `<span class="lp-concept-tag">${c}</span>`
    ).join('');

    const next = stage.nextModule;
    return `
      <div class="lp-stage-header">
        <div class="lp-stage-type">${STAGE_TYPE_LABELS.score}</div>
        <div class="lp-stage-title">${stage.title}</div>
      </div>
      <div class="lp-score-hero">
        <div class="lp-score-trophy">🏆</div>
        <div class="lp-score-title">${this.#module.title} Complete</div>
        <div class="lp-score-sub">${this.#module.estimateMin} min module finished</div>
      </div>
      <div class="lp-section-heading">Concepts Mastered</div>
      <div class="lp-concepts-list">${concepts}</div>
      <div class="lp-score-quote">${stage.quote}</div>
      ${next ? `
        <div class="lp-section-heading" style="margin-top:16px">Up Next</div>
        <div class="lp-next-module" id="lp-next-module-card">
          <span class="nm-icon">${MODULES.find(m=>m.id===next.id)?.icon ?? '🔒'}</span>
          <div>
            <div class="nm-label">Next Module</div>
            <div class="nm-title">${next.title}</div>
          </div>
          <span class="nm-lock" id="nm-lock-icon">🔒</span>
        </div>
      ` : ''}
    `;
  }

  #bindScore(stage) {
    // completeStage emits learning:module_complete + learning:module_unlocked
    this.#engine.completeStage(this.#stageIndex);

    // Animate the lock → unlock on the next module card after a brief delay
    setTimeout(() => {
      const lockIcon = this.#el.querySelector('#nm-lock-icon');
      if (lockIcon) {
        lockIcon.textContent = '🔓';
        lockIcon.style.transition = 'all 0.4s';
        lockIcon.style.color = '#00FFB3';
        lockIcon.style.fontSize = '20px';
      }
      const card = this.#el.querySelector('#lp-next-module-card');
      if (card) {
        card.style.transition = 'all 0.4s';
        card.style.borderColor = 'rgba(0,255,179,0.35)';
        card.style.background  = 'rgba(0,255,179,0.06)';
      }
    }, 600);

    this.#setNextEnabled(false); // no next stage — module done
  }

  // ── Progress dots ─────────────────────────────────────────────

  #updateProgressDots() {
    const prog = this.#engine.getProgress(this.#module.id);
    const dotsEl = this.#el.querySelector('#lp-progress');
    dotsEl.innerHTML = this.#module.stages.map((s, i) => {
      const done    = prog.completedStages?.includes(i);
      const active  = i === this.#stageIndex;
      return `
        <div class="lp-dot ${done ? 'completed' : active ? 'active' : ''}" data-i="${i}" title="${s.title}">
          <span class="lp-dot-label">${s.id}</span>
        </div>
      `;
    }).join('');

    dotsEl.querySelectorAll('.lp-dot').forEach(dot => {
      dot.addEventListener('click', () => {
        const i = parseInt(dot.dataset.i);
        const prog = this.#engine.getProgress(this.#module.id);
        if (prog.completedStages?.includes(i) || i === this.#stageIndex) {
          this.#engine.goToStage(i);
        }
      });
    });
  }

  // ── Footer ────────────────────────────────────────────────────

  #updateFooter() {
    const footer = this.#el.querySelector('#lp-footer');
    const stage  = this.#currentStage();
    const isLast = this.#stageIndex >= this.#module.stages.length - 1;
    const isFirst = this.#stageIndex === 0;

    // Watch and break stages start with Next disabled (enabled after completing the step)
    const startDisabled = ['watch', 'break', 'fix', 'interview'].includes(stage?.type);

    footer.innerHTML = `
      <button class="lp-nav-btn ghost" id="lp-prev" ${isFirst ? 'disabled' : ''}>← Back</button>
      <span class="lp-stage-counter">${this.#stageIndex + 1} / ${this.#module.stages.length}</span>
      ${isLast
        ? `<button class="lp-nav-btn primary" id="lp-done">Finish Module ✓</button>`
        : `<button class="lp-nav-btn primary" id="lp-next" ${startDisabled ? 'disabled' : ''}>Continue →</button>`
      }
    `;

    footer.querySelector('#lp-prev')?.addEventListener('click', () => {
      if (this.#stageIndex > 0) this.#engine.goToStage(this.#stageIndex - 1);
    });

    footer.querySelector('#lp-next')?.addEventListener('click', () => {
      this.#engine.completeStage(this.#stageIndex);
    });

    footer.querySelector('#lp-done')?.addEventListener('click', () => {
      this.#engine.completeStage(this.#stageIndex);
      this.close();
    });
  }

  #setNextEnabled(enabled) {
    const btn = this.#el.querySelector('#lp-next');
    if (btn) btn.disabled = !enabled;
  }

  // ── Helpers ───────────────────────────────────────────────────

  #currentStage() {
    return this.#module?.stages[this.#stageIndex];
  }

  #esc(text) {
    return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>');
  }

  // ── DOM setup ─────────────────────────────────────────────────

  #inject() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    this.#el = document.createElement('div');
    this.#el.id = 'learning-panel';
    this.#el.innerHTML = `
      <div id="lp-header">
        <div id="lp-module-title">
          <span class="lp-icon"></span>
          <span class="lp-name"></span>
          <button id="lp-close">✕ Close</button>
        </div>
        <div id="lp-progress"></div>
      </div>
      <div id="lp-body"></div>
      <div id="lp-footer"></div>
    `;
    document.body.appendChild(this.#el);
    this.#el.querySelector('#lp-close').addEventListener('click', () => this.close());
  }
}
