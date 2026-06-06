/**
 * TracePanel — distributed trace waterfall rendered in a collapsible DOM panel.
 *
 * Subscribes to trace:ready from TraceEngine and renders Jaeger/Zipkin-style
 * proportional span bars. Auto-opens when a new trace arrives.
 *
 * Listens: trace:ready { trace }
 */

import { bus } from '../engines/EventBus.js';

const CSS = `
#trace-panel {
  position: fixed;
  bottom: 20px;
  left: calc(50% + 120px);
  transform: translateX(-50%);
  width: min(820px, calc(100vw - 300px));
  background: rgba(8, 8, 20, 0.94);
  border: 1px solid rgba(99, 102, 241, 0.35);
  border-radius: 12px;
  backdrop-filter: blur(18px);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 11px;
  z-index: 300;
  transition: transform 0.35s cubic-bezier(0.4,0,0.2,1), opacity 0.35s;
}
#trace-panel.hidden {
  transform: translateX(-50%) translateY(calc(100% + 28px));
  opacity: 0;
  pointer-events: none;
}
#trace-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px 8px;
  border-bottom: 1px solid rgba(99,102,241,0.2);
  cursor: pointer;
  user-select: none;
}
#trace-title {
  color: #a5b4fc;
  font-weight: 700;
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
#trace-scenario-badge {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 20px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
#trace-close {
  color: rgba(165,180,252,0.5);
  font-size: 16px;
  line-height: 1;
  padding: 0 2px;
  transition: color 0.2s;
}
#trace-close:hover { color: #a5b4fc; }
#trace-body { padding: 10px 14px 12px; }
#trace-service-header {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: 8px;
  color: rgba(165,180,252,0.4);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 6px;
  padding-bottom: 4px;
  border-bottom: 1px solid rgba(255,255,255,0.05);
}
.trace-span-row {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: 8px;
  align-items: center;
  margin-bottom: 5px;
}
.trace-span-label {
  color: rgba(255,255,255,0.75);
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.trace-span-label .service {
  color: rgba(165,180,252,0.5);
  font-size: 9.5px;
  display: block;
}
.trace-span-track {
  position: relative;
  height: 18px;
  background: rgba(255,255,255,0.03);
  border-radius: 3px;
  overflow: visible;
}
.trace-span-bar {
  position: absolute;
  top: 2px;
  height: 14px;
  border-radius: 3px;
  display: flex;
  align-items: center;
  padding: 0 5px;
  font-size: 9.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  min-width: 2px;
  transition: filter 0.2s;
}
.trace-span-bar:hover { filter: brightness(1.3); }
.trace-span-bar.timeout {
  background: repeating-linear-gradient(
    45deg,
    rgba(255,90,95,0.4) 0px,
    rgba(255,90,95,0.4) 6px,
    rgba(255,90,95,0.15) 6px,
    rgba(255,90,95,0.15) 12px
  ) !important;
  animation: timeout-pulse 1.5s ease-in-out infinite;
  width: calc(100% - 2px) !important;
  left: 0 !important;
}
@keyframes timeout-pulse {
  0%, 100% { opacity: 0.7; }
  50%       { opacity: 1.0; }
}
.trace-span-tag {
  margin-left: 4px;
  font-size: 9px;
  opacity: 0.9;
}
.trace-span-ms {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translate(calc(100% + 4px), -50%);
  color: rgba(255,255,255,0.35);
  font-size: 9.5px;
  white-space: nowrap;
}
#trace-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(255,255,255,0.05);
  color: rgba(165,180,252,0.5);
  font-size: 10px;
}
#trace-footer .stat { margin-right: 16px; }
#trace-footer .stat span { color: #a5b4fc; font-weight: 700; }
#trace-bottleneck {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 4px;
  background: rgba(255,90,95,0.15);
  color: #ff5a5f;
  border: 1px solid rgba(255,90,95,0.3);
}
`;

const SCENARIO_BADGE = {
  hit:    { label: '⚡ Cache Hit',        bg: 'rgba(0,255,179,0.15)',  color: '#00ffb3' },
  miss:   { label: '✕ Cache Miss',        bg: 'rgba(255,209,102,0.15)', color: '#ffd166' },
  dbfail: { label: '✕ DB Failure',        bg: 'rgba(255,90,95,0.15)',  color: '#ff5a5f' },
};

export class TracePanel {
  #el    = null;
  #trace = null;

  constructor() {
    this.#inject();
    bus.on('trace:ready', ({ trace }) => this.#render(trace));
  }

  #inject() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    this.#el = document.createElement('div');
    this.#el.id = 'trace-panel';
    this.#el.classList.add('hidden');
    this.#el.innerHTML = `
      <div id="trace-header">
        <span id="trace-title">Request Trace</span>
        <span id="trace-scenario-badge"></span>
        <span id="trace-close">✕</span>
      </div>
      <div id="trace-body">
        <div id="trace-service-header">
          <div>Operation / Service</div>
          <div>Timeline</div>
        </div>
        <div id="trace-spans"></div>
        <div id="trace-footer"></div>
      </div>
    `;
    document.body.appendChild(this.#el);

    this.#el.querySelector('#trace-header').addEventListener('click', e => {
      if (e.target.id === 'trace-close') this.#hide();
    });
  }

  #render(trace) {
    this.#trace = trace;
    const badge = SCENARIO_BADGE[trace.scenario] ?? SCENARIO_BADGE.hit;

    const badgeEl = this.#el.querySelector('#trace-scenario-badge');
    badgeEl.textContent = badge.label;
    badgeEl.style.cssText = `background:${badge.bg};color:${badge.color};border:1px solid ${badge.color}40;`;

    const totalMs = trace.userLatencyMs ?? (trace.spans.at(-1).offset + 20);
    const spansEl = this.#el.querySelector('#trace-spans');
    spansEl.innerHTML = '';

    let bottleneck = null;
    let maxDur = 0;

    trace.spans.forEach(span => {
      if (span.duration !== null && span.duration > maxDur) {
        maxDur = span.duration;
        bottleneck = span;
      }

      const leftPct  = (span.offset / totalMs) * 100;
      const isTimeout = span.duration === null;
      const widthPct = isTimeout ? 0 : Math.max(0.5, (span.duration / totalMs) * 100);

      const row = document.createElement('div');
      row.className = 'trace-span-row';
      row.innerHTML = `
        <div class="trace-span-label">
          ${span.label}
          <span class="service">${span.service}</span>
        </div>
        <div class="trace-span-track">
          <div class="trace-span-bar ${isTimeout ? 'timeout' : ''}"
               style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;background:${span.color}55;border-left:2px solid ${span.color};">
            ${span.tag ? `<span class="trace-span-tag">${span.tag}</span>` : ''}
          </div>
          <div class="trace-span-ms">${isTimeout ? 'TIMEOUT' : `${span.duration.toFixed(1)}ms`}</div>
        </div>
      `;
      spansEl.appendChild(row);
    });

    const footerEl = this.#el.querySelector('#trace-footer');
    const totalLabel = trace.userLatencyMs !== null ? `${trace.userLatencyMs}ms` : '—';
    footerEl.innerHTML = `
      <div>
        <span class="stat">Total: <span>${totalLabel}</span></span>
        <span class="stat">Spans: <span>${trace.spans.length}</span></span>
        <span class="stat">Time: <span>${new Date(trace.timestamp).toLocaleTimeString()}</span></span>
      </div>
      ${bottleneck ? `<span id="trace-bottleneck">⚠ Bottleneck: ${bottleneck.label} (${bottleneck.duration.toFixed(1)}ms)</span>` : ''}
    `;

    this.#show();
  }

  #show() {
    this.#el.classList.remove('hidden');
  }

  #hide() {
    this.#el.classList.add('hidden');
  }
}
