/**
 * Sidebar — collapsible left navigation.
 *
 * Shows learning path modules, plus quick access to existing tools
 * (Incident, Interview, Simulation buttons).
 *
 * Emits via direct callbacks (passed in constructor) rather than bus
 * to keep the navigation concerns local.
 */

import { MODULES } from '../engines/LearningEngine.js';

const CSS = `
#sidebar {
  position: fixed;
  top: 0;
  left: 0;
  height: 100vh;
  width: 240px;
  background: rgba(4, 4, 16, 0.96);
  border-right: 1px solid rgba(99,102,241,0.15);
  backdrop-filter: blur(20px);
  z-index: 200;
  display: flex;
  flex-direction: column;
  transform: translateX(0);
  transition: transform 0.3s cubic-bezier(0.4,0,0.2,1), width 0.3s cubic-bezier(0.4,0,0.2,1);
  overflow: hidden;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}
#sidebar.collapsed {
  width: 52px;
}
#sidebar-toggle {
  position: fixed;
  top: 14px;
  left: 196px;
  width: 28px; height: 28px;
  background: rgba(99,102,241,0.15);
  border: 1px solid rgba(99,102,241,0.3);
  border-radius: 6px;
  color: rgba(165,180,252,0.8);
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px;
  z-index: 201;
  transition: left 0.3s cubic-bezier(0.4,0,0.2,1), transform 0.3s;
}
#sidebar.collapsed + #sidebar-toggle,
#sidebar-toggle.collapsed {
  left: 10px;
  transform: scaleX(-1);
}
#sidebar-header {
  padding: 18px 14px 12px;
  border-bottom: 1px solid rgba(99,102,241,0.1);
  flex-shrink: 0;
}
#sidebar-logo {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
  white-space: nowrap;
}
#sidebar-logo .logo-icon {
  font-size: 20px;
  flex-shrink: 0;
}
#sidebar-logo .logo-text {
  font-size: 13px;
  font-weight: 700;
  color: #e2e8f0;
  letter-spacing: 0.02em;
}
#sidebar-logo .logo-sub {
  font-size: 8px;
  color: rgba(165,180,252,0.4);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  display: block;
  margin-top: 1px;
}
#sidebar-body {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 10px 0;
}
#sidebar-body::-webkit-scrollbar { width: 2px; }
#sidebar-body::-webkit-scrollbar-thumb { background: rgba(99,102,241,0.3); }

.sb-section-label {
  font-size: 8.5px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: rgba(165,180,252,0.35);
  padding: 8px 14px 5px;
  white-space: nowrap;
  overflow: hidden;
  font-weight: 700;
}
.sb-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  cursor: pointer;
  transition: all 0.15s;
  border-left: 2px solid transparent;
  white-space: nowrap;
  overflow: hidden;
}
.sb-item:hover {
  background: rgba(99,102,241,0.08);
  border-left-color: rgba(99,102,241,0.4);
}
.sb-item.active {
  background: rgba(99,102,241,0.12);
  border-left-color: #6366f1;
}
.sb-item.locked {
  opacity: 0.4;
  cursor: not-allowed;
}
.sb-item.locked:hover {
  background: none;
  border-left-color: transparent;
}
.sb-item-icon {
  font-size: 15px;
  flex-shrink: 0;
  width: 20px;
  text-align: center;
}
.sb-item-content { overflow: hidden; }
.sb-item-label {
  font-size: 11.5px;
  font-weight: 600;
  color: rgba(255,255,255,0.75);
  display: block;
}
.sb-item.active .sb-item-label { color: #e2e8f0; }
.sb-item-sub {
  font-size: 9px;
  color: rgba(255,255,255,0.3);
  display: block;
  margin-top: 1px;
}
.sb-lock-icon {
  margin-left: auto;
  font-size: 9px;
  color: rgba(255,255,255,0.2);
  flex-shrink: 0;
}
.sb-complete-badge {
  margin-left: auto;
  width: 14px; height: 14px;
  border-radius: 50%;
  background: rgba(0,255,179,0.2);
  border: 1px solid rgba(0,255,179,0.4);
  color: #00ffb3;
  font-size: 8px;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}
.sb-progress-bar {
  height: 2px;
  background: rgba(99,102,241,0.15);
  border-radius: 1px;
  margin: 1px 14px 0;
  overflow: hidden;
}
.sb-progress-fill {
  height: 100%;
  border-radius: 1px;
  transition: width 0.4s ease;
}
.sb-divider {
  height: 1px;
  background: rgba(99,102,241,0.1);
  margin: 8px 14px;
}
.sb-tool-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  cursor: pointer;
  transition: all 0.15s;
  border-left: 2px solid transparent;
  white-space: nowrap;
  background: none;
  border-top: none;
  border-right: none;
  border-bottom: none;
  width: 100%;
  text-align: left;
  font-family: inherit;
  color: rgba(255,255,255,0.6);
  font-size: 11.5px;
  font-weight: 600;
}
.sb-tool-btn:hover {
  background: rgba(255,255,255,0.04);
  border-left-color: rgba(255,255,255,0.15);
  color: rgba(255,255,255,0.85);
}
.sb-tool-btn .sb-item-icon { font-size: 14px; }
.sb-tool-featured {
  color: #00FFB3 !important;
  border-left-color: rgba(0,255,179,0.4) !important;
  background: rgba(0,255,179,0.04) !important;
}
.sb-tool-featured:hover {
  background: rgba(0,255,179,0.08) !important;
  border-left-color: #00FFB3 !important;
}
.sb-tool-company {
  color: #a5b4fc !important;
}
.sb-tool-new {
  font-size: 9px; font-weight: 800; letter-spacing: 0.1em;
  background: rgba(0,255,179,0.15); color: #00FFB3;
  border: 1px solid rgba(0,255,179,0.3); border-radius: 3px;
  padding: 1px 5px; margin-left: auto;
}
`;

export class Sidebar {
  #el          = null;
  #toggleEl    = null;
  #collapsed   = false;
  #onModule    = null;
  #onTool      = null;
  #learningEng = null;

  /**
   * @param {Function} onModule  - called with (moduleId) when a module is clicked
   * @param {Function} onTool    - called with (toolName) when a tool button is clicked
   * @param {LearningEngine} learningEng
   */
  constructor(onModule, onTool, learningEng) {
    this.#onModule    = onModule;
    this.#onTool      = onTool;
    this.#learningEng = learningEng;
    this.#inject();
  }

  setActiveModule(moduleId) {
    this.#el.querySelectorAll('.sb-module-item').forEach(el => {
      el.classList.toggle('active', el.dataset.id === moduleId);
    });
  }

  refreshProgress() {
    MODULES.forEach(mod => {
      const fill = this.#el.querySelector(`.sb-progress-fill[data-id="${mod.id}"]`);
      if (!fill) return;
      const prog = this.#learningEng.getProgress(mod.id);
      const total = mod.stages.length || 1;
      const pct = Math.round((prog.completedStages?.length ?? 0) / total * 100);
      fill.style.width = pct + '%';

      const badge = this.#el.querySelector(`.sb-complete-badge[data-id="${mod.id}"]`);
      if (badge) badge.style.display = this.#learningEng.isModuleComplete(mod.id) ? 'flex' : 'none';
    });
  }

  // ── Private ───────────────────────────────────────────────────

  #inject() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    this.#el = document.createElement('div');
    this.#el.id = 'sidebar';
    this.#el.innerHTML = `
      <div id="sidebar-header">
        <div id="sidebar-logo">
          <span class="logo-icon">⬡</span>
          <div>
            <span class="logo-text">ScaleForge</span>
            <span class="logo-sub">System Design Academy</span>
          </div>
        </div>
      </div>
      <div id="sidebar-body">
        <div class="sb-section-label">Learning Paths</div>
        ${MODULES.map(mod => this.#renderModule(mod)).join('')}

        <div class="sb-divider"></div>
        <div class="sb-section-label">Tools</div>

        <button class="sb-tool-btn sb-tool-featured" data-tool="timedfix">
          <span class="sb-item-icon">⏱</span>
          <span>Timed Fix-It</span>
          <span class="sb-tool-new">NEW</span>
        </button>
        <button class="sb-tool-btn sb-tool-company" data-tool="companydive">
          <span class="sb-item-icon">🏢</span>
          <span>Company Deep Dives</span>
          <span class="sb-tool-new" style="background:rgba(165,180,252,0.12);color:#a5b4fc;border-color:rgba(165,180,252,0.25)">NEW</span>
        </button>
        <button class="sb-tool-btn" data-tool="incident">
          <span class="sb-item-icon">⚠</span>
          <span>Incident Lab</span>
        </button>
        <button class="sb-tool-btn" data-tool="interview">
          <span class="sb-item-icon">🎓</span>
          <span>Interview Mode</span>
        </button>
        <button class="sb-tool-btn" data-tool="cap">
          <span class="sb-item-icon">⚖</span>
          <span>CAP Theorem</span>
        </button>
        <button class="sb-tool-btn" data-tool="partition">
          <span class="sb-item-icon">⚡</span>
          <span>Network Partition</span>
        </button>

        <div class="sb-divider"></div>
        <div class="sb-section-label">Simulations</div>
        <button class="sb-tool-btn" data-tool="hit">
          <span class="sb-item-icon">⚡</span>
          <span>Cache Hit</span>
        </button>
        <button class="sb-tool-btn" data-tool="miss">
          <span class="sb-item-icon">💾</span>
          <span>Cache Miss</span>
        </button>
        <button class="sb-tool-btn" data-tool="fail">
          <span class="sb-item-icon">🔴</span>
          <span>DB Failure</span>
        </button>
        <button class="sb-tool-btn" data-tool="auto">
          <span class="sb-item-icon">▶</span>
          <span>Auto Mode</span>
        </button>
      </div>
    `;

    document.body.appendChild(this.#el);

    // Toggle button (outside sidebar)
    this.#toggleEl = document.createElement('button');
    this.#toggleEl.id = 'sidebar-toggle';
    this.#toggleEl.textContent = '◀';
    this.#toggleEl.setAttribute('aria-label', 'Toggle sidebar');
    document.body.appendChild(this.#toggleEl);

    this.#toggleEl.addEventListener('click', () => this.#toggle());

    this.#el.querySelectorAll('.sb-module-item').forEach(el => {
      el.addEventListener('click', () => {
        const id    = el.dataset.id;
        const state = el.dataset.state;
        if (state === 'locked') {
          // Find which module unlocks this one and show a tooltip
          const { MODULE_CHAIN } = window.__RJ_MODULE_CHAIN__ ?? {};
          const chain = MODULE_CHAIN ?? ['caching','cdn','load_balancing','databases','distributed_systems','scalability'];
          const idx   = chain.indexOf(id);
          const prevId = idx > 0 ? chain[idx - 1] : null;
          const prevMod = prevId ? MODULES.find(m => m.id === prevId) : null;
          this.#showLockTooltip(el, prevMod ? `Complete "${prevMod.title}" to unlock` : 'Locked');
          return;
        }
        this.#onModule?.(id);
      });
    });

    this.#el.querySelectorAll('.sb-tool-btn').forEach(btn => {
      btn.addEventListener('click', () => this.#onTool?.(btn.dataset.tool));
    });

    // Offset main title and controls for sidebar
    this.#applyBodyOffset(true);
  }

  #renderModule(mod) {
    const unlockState = this.#learningEng.getUnlockState();
    const state = unlockState[mod.id] ?? (mod.available ? 'unlocked' : 'locked');
    const color = mod.color ?? '#6366f1';
    const isCompleted = state === 'completed';
    const isLocked    = state === 'locked';

    return `
      <div class="sb-item sb-module-item sb-state-${state}" data-id="${mod.id}" data-state="${state}">
        <span class="sb-item-icon" style="${isCompleted ? `color:${color};opacity:0.7` : isLocked ? 'opacity:0.35' : ''}">${mod.icon}</span>
        <div class="sb-item-content">
          <span class="sb-item-label" style="${isLocked ? 'opacity:0.4' : isCompleted ? 'opacity:0.65' : ''}">${mod.title}</span>
          <span class="sb-item-sub" style="${isLocked || isCompleted ? 'opacity:0.4' : ''}">
            ${isLocked ? 'Locked' : isCompleted ? 'Completed' : mod.estimateMin + ' min'}
          </span>
        </div>
        ${isLocked
          ? '<span class="sb-lock-icon">🔒</span>'
          : isCompleted
            ? `<span class="sb-complete-badge" data-id="${mod.id}" style="display:flex;color:${color}">✓</span>`
            : `<span class="sb-complete-badge" data-id="${mod.id}" style="display:none">✓</span>`
        }
      </div>
      ${!isLocked ? `<div class="sb-progress-bar"><div class="sb-progress-fill" data-id="${mod.id}" style="width:${isCompleted ? 100 : 0}%;background:${color}"></div></div>` : ''}
    `;
  }

  /** Re-render just the module list to reflect newly unlocked state. */
  refreshModules() {
    const listEl = this.#el.querySelector('#sidebar-body');
    if (!listEl) return;
    // Re-render module items in place
    this.#el.querySelectorAll('.sb-module-item, .sb-progress-bar').forEach(el => el.remove());
    const label = listEl.querySelector('.sb-section-label');
    const divider = listEl.querySelector('.sb-divider');
    const rendered = MODULES.map(mod => this.#renderModule(mod)).join('');
    const tmp = document.createElement('div');
    tmp.innerHTML = rendered;
    while (tmp.firstChild) listEl.insertBefore(tmp.firstChild, divider);

    // Re-bind clicks
    this.#el.querySelectorAll('.sb-module-item').forEach(el => {
      el.addEventListener('click', () => {
        const id    = el.dataset.id;
        const state = el.dataset.state;
        if (state === 'locked') {
          const chain = ['caching','cdn','load_balancing','databases','distributed_systems','scalability'];
          const idx   = chain.indexOf(id);
          const prevId = idx > 0 ? chain[idx - 1] : null;
          const prevMod = prevId ? MODULES.find(m => m.id === prevId) : null;
          this.#showLockTooltip(el, prevMod ? `Complete "${prevMod.title}" to unlock` : 'Locked');
          return;
        }
        this.#onModule?.(id);
      });
    });
    this.refreshProgress();
  }

  #showLockTooltip(anchorEl, message) {
    // Remove any existing tooltip
    document.getElementById('sb-lock-tip')?.remove();
    const tip = document.createElement('div');
    tip.id = 'sb-lock-tip';
    tip.textContent = message;
    Object.assign(tip.style, {
      position: 'fixed', zIndex: '9999',
      background: 'rgba(10,10,30,0.95)',
      border: '1px solid rgba(255,209,102,0.35)',
      color: '#FFD166', fontSize: '12px', fontWeight: '600',
      padding: '8px 14px', borderRadius: '8px',
      pointerEvents: 'none', whiteSpace: 'nowrap',
      boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
    });
    document.body.appendChild(tip);
    const rect = anchorEl.getBoundingClientRect();
    tip.style.left = (rect.right + 10) + 'px';
    tip.style.top  = (rect.top + rect.height / 2 - tip.offsetHeight / 2) + 'px';
    setTimeout(() => tip.remove(), 2500);
  }

  #toggle() {
    this.#collapsed = !this.#collapsed;
    this.#el.classList.toggle('collapsed', this.#collapsed);
    this.#toggleEl.classList.toggle('collapsed', this.#collapsed);
    this.#toggleEl.style.left = this.#collapsed ? '10px' : '196px';
    this.#applyBodyOffset(!this.#collapsed);
  }

  #applyBodyOffset(sidebarOpen) {
    // Shift title, dashboard, controls to avoid sidebar overlap
    const offset = sidebarOpen ? '252px' : '14px';
    const titleEl = document.getElementById('title');
    if (titleEl) titleEl.style.left = offset;
    const modeEl = document.getElementById('mode-indicator');
    // mode indicator stays centered, no change needed
  }
}
