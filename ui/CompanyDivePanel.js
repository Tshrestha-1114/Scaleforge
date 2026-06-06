/**
 * CompanyDivePanel — guided walkthroughs of real company architectures.
 *
 * Each company is a multi-section deep dive:
 *   explainer → explainer → ... → interview question
 *
 * Users navigate section by section. Interview questions use the same
 * keyword-scoring system as the Learning module interview stage.
 */

import { bus }      from '../engines/EventBus.js';
import { COMPANIES } from '../engines/CompanyDiveEngine.js';

export class CompanyDivePanel {
  #panel       = null;
  #company     = null;
  #sectionIdx  = 0;
  #answered    = new Set();

  constructor() {
    this.#build();
    this.#bindBus();
  }

  open(companyId) {
    const c = COMPANIES.find(c => c.id === (companyId ?? COMPANIES[0].id));
    if (!c) return;
    this.#company    = c;
    this.#sectionIdx = 0;
    this.#answered.clear();
    this.#renderHome();
    this.#panel.classList.add('cd-open');
    document.body.classList.add('cd-active');
    bus.emit('cosmic:theme', { theme: c.theme });
  }

  close() {
    this.#panel.classList.remove('cd-open');
    document.body.classList.remove('cd-active');
    bus.emit('cosmic:theme', { theme: 'home' });
  }

  // ── Build ─────────────────────────────────────────────────────────────────

  #build() {
    this.#panel = document.createElement('div');
    this.#panel.id = 'company-dive-panel';
    this.#panel.innerHTML = `<div id="cd-inner"></div>`;
    document.body.appendChild(this.#panel);
    this.#injectStyles();
  }

  #bindBus() {
    bus.on('companydive:open', ({ companyId } = {}) => this.open(companyId));
  }

  // ── Company selector ──────────────────────────────────────────────────────

  #renderHome() {
    const inner = this.#panel.querySelector('#cd-inner');
    inner.innerHTML = `
      <div class="cd-page">
        <div class="cd-top-bar">
          <div>
            <span class="cd-badge">🏢 COMPANY DEEP DIVES</span>
            <h2>Learn from Real Architectures</h2>
            <p class="cd-top-sub">How do the world's most-visited systems actually work?</p>
          </div>
          <button class="cd-exit-btn" id="cd-exit">✕ Exit</button>
        </div>

        <div class="cd-company-grid">
          ${COMPANIES.map(c => `
            <div class="cd-company-card" data-company="${c.id}" style="--company-color:${c.accentColor}">
              <div class="cd-company-logo">${c.logo}</div>
              <div class="cd-company-info">
                <h3>${c.name}</h3>
                <p>${c.tagline}</p>
                <div class="cd-company-stats">
                  ${c.stats.map(s => `
                    <div class="cd-stat">
                      <span class="cd-stat-val">${s.value}</span>
                      <span class="cd-stat-key">${s.label}</span>
                    </div>
                  `).join('')}
                </div>
                <p class="cd-teaser">${c.teaser}</p>
                <div class="cd-card-footer">
                  <span class="cd-sections-count">${c.sections.length} sections</span>
                  <button class="cd-start-btn" data-company="${c.id}">Explore Architecture →</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    inner.querySelector('#cd-exit').addEventListener('click', () => this.close());
    inner.querySelectorAll('.cd-start-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.#company    = COMPANIES.find(c => c.id === btn.dataset.company);
        this.#sectionIdx = 0;
        this.#answered.clear();
        bus.emit('cosmic:theme', { theme: this.#company.theme });
        this.#renderSection();
      });
    });
  }

  // ── Section reader ────────────────────────────────────────────────────────

  #renderSection() {
    const c  = this.#company;
    const sc = c.sections[this.#sectionIdx];
    const inner = this.#panel.querySelector('#cd-inner');

    const isLast  = this.#sectionIdx === c.sections.length - 1;
    const navDots = c.sections.map((s, i) => `
      <div class="cd-nav-dot ${i === this.#sectionIdx ? 'cd-dot-active' : i < this.#sectionIdx ? 'cd-dot-done' : ''}"
           title="${s.title}"></div>
    `).join('');

    inner.innerHTML = `
      <div class="cd-page cd-reader-page">

        <!-- Top nav -->
        <div class="cd-reader-nav">
          <button class="cd-back-company" id="cd-back-company">← ${c.name}</button>
          <div class="cd-nav-dots">${navDots}</div>
          <button class="cd-exit-btn cd-exit-sm" id="cd-exit-sm">✕</button>
        </div>

        <!-- Company header strip -->
        <div class="cd-company-strip" style="border-color: ${c.accentColor}40">
          <span class="cd-strip-logo">${c.logo}</span>
          <span class="cd-strip-name" style="color:${c.accentColor}">${c.name}</span>
          <span class="cd-strip-section">${this.#sectionIdx + 1} / ${c.sections.length}</span>
        </div>

        <!-- Section content -->
        <div class="cd-section-body" id="cd-section-body">
          ${sc.type === 'question' ? this.#renderQuestionHTML(sc) : this.#renderExplainerHTML(sc)}
        </div>

        <!-- Footer nav -->
        <div class="cd-reader-footer">
          ${this.#sectionIdx > 0
            ? `<button class="cd-nav-btn cd-nav-prev" id="cd-prev">← Back</button>`
            : `<button class="cd-nav-btn cd-nav-ghost" id="cd-back2">← All Companies</button>`
          }
          <div class="cd-progress-label">${this.#sectionIdx + 1} of ${c.sections.length}</div>
          ${sc.type !== 'question'
            ? `<button class="cd-nav-btn cd-nav-next" id="cd-next">${isLast ? 'Finish →' : 'Continue →'}</button>`
            : `<button class="cd-nav-btn cd-nav-next cd-nav-disabled" id="cd-next" disabled>Answer to continue</button>`
          }
        </div>
      </div>
    `;

    // Nav bindings
    inner.querySelector('#cd-exit-sm').addEventListener('click', () => this.close());
    inner.querySelector('#cd-back-company')?.addEventListener('click', () => this.#renderHome());
    inner.querySelector('#cd-back2')?.addEventListener('click', () => this.#renderHome());
    inner.querySelector('#cd-prev')?.addEventListener('click', () => { this.#sectionIdx--; this.#renderSection(); });

    const nextBtn = inner.querySelector('#cd-next');
    if (nextBtn && !nextBtn.disabled) {
      nextBtn.addEventListener('click', () => {
        if (isLast) { this.#renderComplete(); return; }
        this.#sectionIdx++;
        this.#renderSection();
      });
    }

    // Bind question if needed
    if (sc.type === 'question') this.#bindQuestion(sc);
  }

  // ── Explainer HTML ────────────────────────────────────────────────────────

  #renderExplainerHTML(sc) {
    const callout = sc.callout ? `
      <div class="cd-callout cd-callout-${sc.callout.type}">
        ${sc.callout.type === 'module' ? '📚' : '💡'}
        ${sc.callout.text}
      </div>
    ` : '';

    return `
      <div class="cd-explainer">
        <div class="cd-section-icon">${sc.icon}</div>
        <h2 class="cd-section-title">${sc.title}</h2>
        <div class="cd-section-text">${this.#mdToHtml(sc.body)}</div>
        ${callout}
        <div class="cd-key-insight">
          <span class="cd-insight-label">KEY INSIGHT</span>
          <p>${sc.keyInsight}</p>
        </div>
      </div>
    `;
  }

  // ── Question HTML ─────────────────────────────────────────────────────────

  #renderQuestionHTML(sc) {
    return `
      <div class="cd-question-block">
        <div class="cd-section-icon">${sc.icon}</div>
        <h2 class="cd-section-title">${sc.title}</h2>
        <div class="cd-interview-prompt">
          <div class="cd-interviewer-avatar">👔</div>
          <div class="cd-prompt-bubble">${sc.prompt}</div>
        </div>
        <div class="cd-hints" id="cd-hints">
          <button class="cd-hints-toggle" id="cd-hints-toggle">💡 Show hints</button>
          <div class="cd-hints-list hidden" id="cd-hints-list">
            ${sc.hints.map(h => `<div class="cd-hint">→ ${h}</div>`).join('')}
          </div>
        </div>
        <div class="cd-answer-area">
          <textarea class="cd-answer-input" id="cd-answer-input"
            placeholder="Walk me through your design thinking..." rows="6"></textarea>
          <button class="cd-submit-btn" id="cd-submit">Submit Answer →</button>
        </div>
        <div class="cd-feedback-area hidden" id="cd-feedback-area"></div>
      </div>
    `;
  }

  #bindQuestion(sc) {
    const inner = this.#panel.querySelector('#cd-inner');

    inner.querySelector('#cd-hints-toggle')?.addEventListener('click', () => {
      const list = inner.querySelector('#cd-hints-list');
      list.classList.toggle('hidden');
      inner.querySelector('#cd-hints-toggle').textContent =
        list.classList.contains('hidden') ? '💡 Show hints' : '💡 Hide hints';
    });

    const submitBtn = inner.querySelector('#cd-submit');
    submitBtn?.addEventListener('click', () => {
      const answer = inner.querySelector('#cd-answer-input')?.value?.trim() ?? '';
      if (answer.length < 20) return;

      const words = answer.toLowerCase().split(/\W+/);
      const matched = sc.keywords.filter(k => words.some(w => w.includes(k)));
      const isGood  = matched.length >= 3;

      const feedbackArea = inner.querySelector('#cd-feedback-area');
      feedbackArea.classList.remove('hidden');
      feedbackArea.innerHTML = `
        <div class="cd-feedback cd-feedback-${isGood ? 'good' : 'weak'}">
          <div class="cd-feedback-avatar">🤖 Atlas</div>
          <p>${isGood ? sc.responseGood : sc.responseWeak}</p>
          ${isGood ? `<div class="cd-keywords-matched">
            ${matched.map(k => `<span class="cd-kw">${k}</span>`).join('')}
          </div>` : ''}
        </div>
      `;

      // Enable continue after answering
      if (isGood) {
        this.#answered.add(sc.id);
        const nextBtn = inner.querySelector('#cd-next');
        if (nextBtn) {
          nextBtn.disabled = false;
          nextBtn.classList.remove('cd-nav-disabled');
          nextBtn.textContent = this.#sectionIdx === this.#company.sections.length - 1
            ? 'Finish →' : 'Continue →';
          nextBtn.addEventListener('click', () => {
            if (this.#sectionIdx === this.#company.sections.length - 1) {
              this.#renderComplete();
            } else {
              this.#sectionIdx++;
              this.#renderSection();
            }
          });
        }
        submitBtn.disabled = true;
        submitBtn.textContent = '✓ Answered';
      } else {
        // Allow retry
        inner.querySelector('#cd-answer-input').value = '';
      }
    });
  }

  // ── Completion screen ─────────────────────────────────────────────────────

  #renderComplete() {
    const c = this.#company;
    const inner = this.#panel.querySelector('#cd-inner');
    bus.emit('cosmic:theme', { theme: 'score' });

    inner.innerHTML = `
      <div class="cd-complete">
        <div class="cd-complete-logo">${c.logo}</div>
        <h2>Deep Dive Complete</h2>
        <p class="cd-complete-sub">You just explored how <strong>${c.name}</strong> handles ${c.stats[0].value} ${c.stats[0].label.toLowerCase()}.</p>

        <div class="cd-complete-takeaways">
          <div class="cd-takeaways-label">WHAT YOU LEARNED</div>
          ${c.sections.filter(s => s.type !== 'question').map(s => `
            <div class="cd-takeaway">
              <span class="cd-takeaway-icon">${s.icon}</span>
              <span>${s.keyInsight}</span>
            </div>
          `).join('')}
        </div>

        <div class="cd-complete-next">
          <button class="cd-btn-primary" id="cd-other-companies">Explore Another Company →</button>
          <button class="cd-btn-ghost" id="cd-done">Done</button>
        </div>
      </div>
    `;

    inner.querySelector('#cd-other-companies').addEventListener('click', () => {
      bus.emit('cosmic:theme', { theme: 'home' });
      this.#renderHome();
    });
    inner.querySelector('#cd-done').addEventListener('click', () => this.close());
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  #mdToHtml(text) {
    return text
      // Bold
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      // Code blocks
      .replace(/```[\s\S]*?```/g, m => `<pre class="cd-code">${m.slice(3, -3).trim()}</pre>`)
      // Headers
      .replace(/^(#{1,3})\s+(.+)$/gm, (_, h, t) => `<h${h.length + 2} class="cd-subhead">${t}</h${h.length + 2}>`)
      // Bullet lists: group consecutive lines
      .replace(/(?:^- .+\n?)+/gm, block =>
        '<ul>' + block.trim().split('\n').map(l => `<li>${l.slice(2)}</li>`).join('') + '</ul>'
      )
      // Paragraphs
      .split(/\n\n+/)
      .map(p => p.startsWith('<') ? p : `<p>${p.replace(/\n/g, '<br>')}</p>`)
      .join('\n');
  }

  // ── Styles ────────────────────────────────────────────────────────────────

  #injectStyles() {
    const s = document.createElement('style');
    s.textContent = `
      #company-dive-panel {
        position: fixed; inset: 0; z-index: 490;
        background: rgba(2, 2, 12, 0.95);
        backdrop-filter: blur(32px) saturate(1.5);
        display: none; flex-direction: column;
        font-family: inherit; color: #e0e0ff;
        overflow-y: auto;
      }
      #company-dive-panel.cd-open { display: flex; }
      #cd-inner { flex: 1; display: flex; flex-direction: column; }
      .cd-page { flex: 1; display: flex; flex-direction: column; padding: 0; }

      /* Top bar */
      .cd-top-bar {
        display: flex; align-items: flex-start; justify-content: space-between;
        padding: 32px 48px 20px; border-bottom: 1px solid rgba(99,102,241,0.12);
        flex-shrink: 0;
      }
      .cd-badge {
        display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.12em;
        color: #a5b4fc; border: 1px solid rgba(165,180,252,0.3); border-radius: 4px;
        padding: 3px 10px; margin-bottom: 10px;
      }
      .cd-top-bar h2 { font-size: 28px; font-weight: 700; margin: 0 0 6px; color: #fff; }
      .cd-top-sub { color: rgba(160,160,200,0.7); font-size: 14px; margin: 0; }
      .cd-exit-btn {
        background: none; border: 1px solid rgba(255,90,95,0.35); color: #FF5A5F;
        font-size: 13px; padding: 8px 16px; border-radius: 6px; cursor: pointer;
        transition: all 0.2s; white-space: nowrap;
      }
      .cd-exit-btn:hover { background: rgba(255,90,95,0.08); }
      .cd-exit-sm {
        background: none; border: 1px solid rgba(255,255,255,0.1); color: rgba(160,160,200,0.5);
        font-size: 12px; padding: 6px 12px; border-radius: 6px; cursor: pointer;
      }
      .cd-exit-sm:hover { border-color: rgba(255,90,95,0.3); color: #FF5A5F; }

      /* Company grid */
      .cd-company-grid {
        display: flex; flex-direction: column; gap: 24px; padding: 32px 48px;
        overflow-y: auto;
      }
      .cd-company-card {
        display: flex; gap: 28px;
        background: rgba(8,8,24,0.7); border: 1px solid rgba(var(--company-color), 0.15);
        border-color: color-mix(in srgb, var(--company-color) 20%, transparent);
        border-radius: 16px; padding: 28px; transition: all 0.2s;
      }
      .cd-company-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 40px rgba(0,0,0,0.3);
        border-color: color-mix(in srgb, var(--company-color) 40%, transparent);
      }
      .cd-company-logo { font-size: 56px; flex-shrink: 0; line-height: 1; }
      .cd-company-info { flex: 1; min-width: 0; }
      .cd-company-info h3 { font-size: 22px; font-weight: 700; margin: 0 0 6px; color: #fff; }
      .cd-company-info > p { font-size: 14px; color: rgba(160,160,200,0.75); margin: 0 0 16px; }
      .cd-company-stats {
        display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 16px;
      }
      .cd-stat { display: flex; flex-direction: column; gap: 2px; }
      .cd-stat-val { font-size: 18px; font-weight: 700; color: var(--company-color); }
      .cd-stat-key { font-size: 10px; letter-spacing: 0.1em; color: rgba(140,140,180,0.5); }
      .cd-teaser { font-size: 13px; color: rgba(180,180,220,0.65); margin: 0 0 20px; line-height: 1.6; }
      .cd-card-footer { display: flex; align-items: center; justify-content: space-between; }
      .cd-sections-count { font-size: 12px; color: rgba(140,140,180,0.5); }
      .cd-start-btn {
        padding: 10px 24px; border-radius: 8px; font-size: 13px; font-weight: 600;
        background: linear-gradient(135deg, #6366f1, #7c3aed); border: none; color: #fff;
        cursor: pointer; transition: all 0.2s;
      }
      .cd-start-btn:hover { transform: translateX(3px); box-shadow: 0 4px 16px rgba(99,102,241,0.35); }

      /* Reader nav */
      .cd-reader-page { min-height: 100vh; }
      .cd-reader-nav {
        display: flex; align-items: center; justify-content: space-between;
        padding: 20px 48px 16px; border-bottom: 1px solid rgba(99,102,241,0.1);
        flex-shrink: 0;
      }
      .cd-back-company {
        background: none; border: none; color: rgba(165,180,252,0.7); font-size: 13px;
        cursor: pointer; padding: 0; transition: color 0.2s;
      }
      .cd-back-company:hover { color: #a5b4fc; }
      .cd-nav-dots { display: flex; gap: 8px; align-items: center; }
      .cd-nav-dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: rgba(99,102,241,0.2); transition: all 0.3s;
      }
      .cd-dot-active  { background: #6366f1; transform: scale(1.3); }
      .cd-dot-done    { background: #00FFB3; }

      /* Company strip */
      .cd-company-strip {
        display: flex; align-items: center; gap: 12px;
        padding: 12px 48px; border-bottom: 1px solid;
        background: rgba(6,6,20,0.6);
        flex-shrink: 0;
      }
      .cd-strip-logo { font-size: 20px; }
      .cd-strip-name { font-size: 13px; font-weight: 700; letter-spacing: 0.05em; }
      .cd-strip-section { margin-left: auto; font-size: 11px; color: rgba(140,140,180,0.5); }

      /* Explainer content */
      .cd-section-body { flex: 1; overflow-y: auto; padding: 40px 48px; max-width: 760px; }
      .cd-explainer, .cd-question-block { display: flex; flex-direction: column; gap: 24px; }
      .cd-section-icon { font-size: 36px; }
      .cd-section-title { font-size: 28px; font-weight: 700; color: #fff; margin: 0; line-height: 1.2; }
      .cd-section-text { font-size: 15px; line-height: 1.75; color: rgba(200,200,230,0.9); }
      .cd-section-text p { margin: 0 0 16px; }
      .cd-section-text strong { color: #e0e0ff; }
      .cd-section-text ul { padding-left: 20px; margin: 0 0 16px; }
      .cd-section-text li { margin-bottom: 6px; }
      .cd-subhead { font-size: 16px; font-weight: 700; color: #a5b4fc; margin: 20px 0 8px; }
      .cd-code {
        background: rgba(4,4,16,0.9); border: 1px solid rgba(99,102,241,0.2);
        border-radius: 8px; padding: 16px; font-family: 'Courier New', monospace;
        font-size: 13px; color: #a5b4fc; overflow-x: auto; margin: 8px 0;
      }

      /* Callout */
      .cd-callout {
        padding: 14px 18px; border-radius: 10px; font-size: 13px; line-height: 1.5;
        display: flex; gap: 10px; align-items: flex-start;
      }
      .cd-callout-stat   { background: rgba(99,102,241,0.08); border: 1px solid rgba(99,102,241,0.2); color: rgba(180,180,220,0.85); }
      .cd-callout-module { background: rgba(0,255,179,0.06); border: 1px solid rgba(0,255,179,0.2); color: rgba(180,240,210,0.85); }

      /* Key insight */
      .cd-key-insight {
        background: rgba(99,102,241,0.06); border-left: 3px solid #6366f1;
        border-radius: 0 10px 10px 0; padding: 16px 20px;
      }
      .cd-insight-label { font-size: 10px; font-weight: 800; letter-spacing: 0.14em; color: #6366f1; display: block; margin-bottom: 6px; }
      .cd-key-insight p { margin: 0; font-size: 14px; color: rgba(200,200,230,0.9); line-height: 1.6; font-style: italic; }

      /* Interview question */
      .cd-interview-prompt { display: flex; gap: 14px; align-items: flex-start; }
      .cd-interviewer-avatar {
        width: 40px; height: 40px; border-radius: 50%; background: rgba(99,102,241,0.15);
        border: 1px solid rgba(99,102,241,0.3); display: flex; align-items: center;
        justify-content: center; font-size: 20px; flex-shrink: 0;
      }
      .cd-prompt-bubble {
        background: rgba(8,8,28,0.8); border: 1px solid rgba(99,102,241,0.2);
        border-radius: 0 12px 12px 12px; padding: 16px 18px;
        font-size: 15px; line-height: 1.6; color: rgba(200,200,230,0.9);
      }

      /* Hints */
      .cd-hints { }
      .cd-hints-toggle {
        background: none; border: 1px solid rgba(255,209,102,0.25); color: #FFD166;
        font-size: 12px; padding: 6px 14px; border-radius: 6px; cursor: pointer;
        transition: all 0.2s;
      }
      .cd-hints-toggle:hover { background: rgba(255,209,102,0.08); }
      .cd-hints-list { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }
      .cd-hints-list.hidden { display: none; }
      .cd-hint { font-size: 13px; color: rgba(255,209,102,0.75); padding-left: 8px; }

      /* Answer area */
      .cd-answer-area { display: flex; flex-direction: column; gap: 12px; }
      .cd-answer-input {
        background: rgba(4,4,16,0.8); border: 1px solid rgba(99,102,241,0.2);
        border-radius: 10px; color: #e0e0ff; font-size: 14px; line-height: 1.6;
        padding: 14px 16px; resize: vertical; font-family: inherit; min-height: 120px;
        transition: border-color 0.2s;
      }
      .cd-answer-input:focus { outline: none; border-color: rgba(99,102,241,0.5); }
      .cd-submit-btn {
        align-self: flex-start; padding: 12px 28px; border-radius: 8px; font-size: 14px;
        font-weight: 600; background: linear-gradient(135deg, #6366f1, #7c3aed);
        border: none; color: #fff; cursor: pointer; transition: all 0.2s;
      }
      .cd-submit-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(99,102,241,0.4); }
      .cd-submit-btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

      /* Feedback */
      .cd-feedback-area.hidden { display: none; }
      .cd-feedback {
        padding: 18px; border-radius: 10px; display: flex; flex-direction: column; gap: 12px;
      }
      .cd-feedback-good { background: rgba(0,255,179,0.06); border: 1px solid rgba(0,255,179,0.2); }
      .cd-feedback-weak { background: rgba(255,209,102,0.06); border: 1px solid rgba(255,209,102,0.2); }
      .cd-feedback-avatar { font-size: 12px; font-weight: 700; color: rgba(140,140,180,0.6); }
      .cd-feedback p { margin: 0; font-size: 14px; line-height: 1.6; color: rgba(200,200,230,0.9); }
      .cd-keywords-matched { display: flex; flex-wrap: wrap; gap: 6px; }
      .cd-kw {
        font-size: 11px; padding: 2px 8px; border-radius: 4px;
        background: rgba(0,255,179,0.1); color: #00FFB3; border: 1px solid rgba(0,255,179,0.2);
      }

      /* Footer nav */
      .cd-reader-footer {
        display: flex; align-items: center; justify-content: space-between;
        padding: 20px 48px; border-top: 1px solid rgba(99,102,241,0.1);
        flex-shrink: 0;
      }
      .cd-progress-label { font-size: 12px; color: rgba(140,140,180,0.5); }
      .cd-nav-btn {
        padding: 12px 24px; border-radius: 8px; font-size: 14px; font-weight: 600;
        cursor: pointer; transition: all 0.2s; border: none;
      }
      .cd-nav-next {
        background: linear-gradient(135deg, #6366f1, #7c3aed); color: #fff;
      }
      .cd-nav-next:hover:not(:disabled) { transform: translateX(3px); box-shadow: 0 4px 16px rgba(99,102,241,0.4); }
      .cd-nav-prev, .cd-nav-ghost {
        background: rgba(10,10,30,0.7); border: 1px solid rgba(99,102,241,0.2); color: #a5b4fc;
      }
      .cd-nav-prev:hover, .cd-nav-ghost:hover { border-color: rgba(99,102,241,0.4); }
      .cd-nav-disabled { opacity: 0.4; cursor: not-allowed !important; }
      .cd-nav-disabled:hover { transform: none !important; box-shadow: none !important; }

      /* Complete screen */
      .cd-complete {
        display: flex; flex-direction: column; align-items: center;
        padding: 60px 48px; text-align: center; gap: 28px;
      }
      .cd-complete-logo { font-size: 72px; }
      .cd-complete h2 { font-size: 36px; font-weight: 800; color: #fff; margin: 0; }
      .cd-complete-sub { font-size: 16px; color: rgba(160,160,200,0.8); margin: 0; }
      .cd-complete-sub strong { color: #e0e0ff; }
      .cd-complete-takeaways {
        background: rgba(8,8,24,0.7); border: 1px solid rgba(99,102,241,0.15);
        border-radius: 14px; padding: 24px; max-width: 620px; width: 100%; text-align: left;
      }
      .cd-takeaways-label {
        font-size: 10px; font-weight: 800; letter-spacing: 0.14em;
        color: rgba(140,140,180,0.5); margin-bottom: 16px;
      }
      .cd-takeaway {
        display: flex; gap: 12px; align-items: flex-start; margin-bottom: 14px;
        font-size: 14px; line-height: 1.5; color: rgba(200,200,230,0.85);
      }
      .cd-takeaway:last-child { margin-bottom: 0; }
      .cd-takeaway-icon { flex-shrink: 0; font-size: 18px; }
      .cd-complete-next { display: flex; gap: 14px; }
      .cd-btn-primary {
        padding: 14px 28px; border-radius: 10px; font-size: 15px; font-weight: 600;
        background: linear-gradient(135deg, #6366f1, #7c3aed); border: none; color: #fff;
        cursor: pointer; transition: all 0.2s;
      }
      .cd-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 6px 24px rgba(99,102,241,0.4); }
      .cd-btn-ghost {
        padding: 14px 28px; border-radius: 10px; font-size: 15px;
        background: none; border: 1px solid rgba(255,255,255,0.1);
        color: rgba(140,140,180,0.5); cursor: pointer; transition: all 0.2s;
      }
      .cd-btn-ghost:hover { color: rgba(180,180,220,0.7); border-color: rgba(255,255,255,0.15); }
    `;
    document.head.appendChild(s);
  }
}
