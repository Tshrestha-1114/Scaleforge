/**
 * main.js — application bootstrap.
 *
 * Responsibilities:
 *   - Three.js renderer / scene / camera setup
 *   - Engine instantiation
 *   - Wiring bus events to DOM (UI layer — no business logic here)
 *   - Render loop
 *
 * THREE is loaded as a CDN global before this module executes.
 * All inter-engine communication goes through the EventBus, not direct refs.
 */

import { bus }                              from './engines/EventBus.js';
import { ArchitectureEngine, NODE_DEFS, NODE_INFO } from './engines/ArchitectureEngine.js';
import { SimulationEngine }                 from './engines/SimulationEngine.js';
import { MetricsEngine }                    from './engines/MetricsEngine.js';
import { AtlasEngine }                      from './engines/AtlasEngine.js';
import { LatencyEngine }                    from './engines/LatencyEngine.js';
import { CAPEngine }                        from './engines/CAPEngine.js';
import { TraceEngine }                      from './engines/TraceEngine.js';
import { EnvironmentRenderer }              from './render/EnvironmentRenderer.js';
import { PacketRenderer }                   from './render/PacketRenderer.js';
import { TracePanel }                       from './ui/TracePanel.js';
import { InterviewPanel }                   from './ui/InterviewPanel.js';
import { IncidentEngine }                   from './engines/IncidentEngine.js';
import { IncidentPanel }                    from './ui/IncidentPanel.js';
import { LearningEngine, MODULES, MODULE_CHAIN } from './engines/LearningEngine.js';
import { LearningPanel }                    from './ui/LearningPanel.js';
import { Sidebar }                          from './ui/Sidebar.js';
import { CHALLENGES }                       from './engines/InterviewEngine.js';
import { CosmicEngine }                     from './render/CosmicEngine.js';
import { TimedFixEngine }                   from './engines/TimedFixEngine.js';
import { TimedFixPanel }                    from './ui/TimedFixPanel.js';
import { CompanyDivePanel }                 from './ui/CompanyDivePanel.js';

// ── Three.js bootstrap ────────────────────────────────────────────────────────

const canvas = document.getElementById('c');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x020510, 0.018);

scene.add(new THREE.AmbientLight(0x080820, 2.2));
const dirLight = new THREE.DirectionalLight(0x2244aa, 0.6);
dirLight.position.set(5, 10, 5);
scene.add(dirLight);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, EnvironmentRenderer.CAM_INTRO_Y, EnvironmentRenderer.CAM_INTRO_Z);
camera.lookAt(0, 0.5, 0);

// ── Engine instantiation ──────────────────────────────────────────────────────

const env       = new EnvironmentRenderer(scene, camera);
const arch      = new ArchitectureEngine(scene, camera, canvas);
const packets   = new PacketRenderer(scene, arch);
const cap       = new CAPEngine();
const sim       = new SimulationEngine(arch, packets, cap);
/* eslint-disable no-unused-vars */
const metrics   = new MetricsEngine();      // subscribes via bus
const atlas     = new AtlasEngine();        // subscribes via bus
const latency   = new LatencyEngine();      // subscribes via bus, emits latency:updated
const trace     = new TraceEngine();        // subscribes to sim events, emits trace:ready
const traceUI   = new TracePanel();         // subscribes to trace:ready
// Suppress trace panel while a learning module is open
let learningActive = false;
bus.on('learning:module_opened',  () => { learningActive = true;  document.getElementById('trace-panel')?.classList.add('hidden'); });
bus.on('learning:module_complete',() => { learningActive = false; });
// Patch TracePanel's auto-open: if learning is active, keep panel hidden
const _origTraceOn = bus.on.bind(bus);
const origTraceReady = 'trace:ready';
bus.on(origTraceReady, () => {
  if (learningActive) document.getElementById('trace-panel')?.classList.add('hidden');
});
const interview = new InterviewPanel();     // standalone overlay
const incEngine    = new IncidentEngine(arch);
const incPanel     = new IncidentPanel(incEngine);
const learnEngine  = new LearningEngine();
const learnPanel   = new LearningPanel(learnEngine, sim, incEngine);
const cosmicEngine  = new CosmicEngine();   // layered space overlay + glassmorphism
const timedFixEng   = new TimedFixEngine();
const timedFixPanel = new TimedFixPanel(timedFixEng);
const companyPanel  = new CompanyDivePanel();

// Expose globals for sidebar and other UI
window.__RJ_CHALLENGES__    = { CHALLENGES };
window.__RJ_MODULE_CHAIN__  = { MODULE_CHAIN };

const sidebar = new Sidebar(
  (moduleId) => learnEngine.openModule(moduleId),
  (tool) => {
    if (tool === 'incident')  incPanel.open();
    if (tool === 'interview') interview.open();
    if (tool === 'timedfix')    timedFixPanel.open();
    if (tool === 'companydive') companyPanel.open();
    if (tool === 'cap')       cap.toggleMode();
    if (tool === 'partition') { const t = cap.triggerPartition(); if (!t) showToast('Partition already active', '#FFD166'); }
    if (tool === 'hit')       sim.run('hit');
    if (tool === 'miss')      sim.run('miss');
    if (tool === 'fail')      sim.triggerFailure();
    if (tool === 'auto')      sim.setAutoMode(!sim.autoMode);
  },
  learnEngine,
);
learnPanel.setSidebar(sidebar);

// Wire fix:node_effect from LearningPanel to ArchitectureEngine
bus.on('fix:node_effect', ({ id, color }) => {
  arch.setNodeColor(id, color);
});

// Module unlock: refresh sidebar + show celebration toast
bus.on('learning:module_unlocked', ({ unlockedId }) => {
  const mod = MODULES.find(m => m.id === unlockedId);
  if (mod) {
    sidebar.refreshModules();
    setTimeout(() => showToast(`🔓 ${mod.title} Unlocked!`, mod.color ?? '#00FFB3'), 400);
  }
});
/* eslint-enable no-unused-vars */

// ── CAP partition visual line ─────────────────────────────────────────────────

let partitionLine = null;

function createPartitionLine() {
  const mat = new THREE.LineBasicMaterial({ color: 0xff3333, transparent: true, opacity: 0.85 });
  const dbPos = arch.getBasePosition('db');
  const apiPos = arch.getBasePosition('api');
  const midX = (dbPos.x + apiPos.x) / 2;
  const pts = [
    new THREE.Vector3(midX, -2, 0),
    new THREE.Vector3(midX,  3.5, 0),
  ];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  partitionLine = new THREE.Line(geo, mat);
  partitionLine.visible = false;
  scene.add(partitionLine);
}

createPartitionLine();

// Incident engine patches metrics directly via bus
bus.on('incident:metrics_patch', ({ patch }) => {
  // Reuse the metrics:updated pathway by emitting a compatible event
  const base = metrics.state;
  bus.emit('metrics:updated', { ...base, ...patch });
});

bus.on('cap:partition_start', ({ mode }) => {
  if (partitionLine) partitionLine.visible = true;
  showToast(`⚡ Network Partition! Mode: ${mode} — ${mode === 'CP' ? 'Writes rejected' : 'Divergent writes accepted'}`, '#FF5A5F');
  showMode(`PARTITION: ${mode} MODE`, '#FF5A5F');
});
bus.on('cap:partition_end', () => {
  if (partitionLine) partitionLine.visible = false;
  showToast('Partition healed — replication resuming', '#00FFB3');
});
bus.on('cap:write_rejected', () => showToast('✕ Write rejected (CP mode — consistency preserved)', '#FF5A5F'));
bus.on('cap:stale_write', ()    => showToast('⚠ Stale write accepted (AP mode — divergence accumulating)', '#FFD166'));
bus.on('cap:mode', ({ mode }) => {
  showMode(`CAP Mode: ${mode}`, mode === 'CP' ? '#00E5FF' : '#FFD166');
  const capVal = $('cap-mode-val');
  if (capVal) {
    capVal.textContent = mode;
    capVal.style.color = mode === 'CP' ? '#00e5ff' : '#ffd166';
  }
  const capBtn = $('btn-cap');
  if (capBtn) capBtn.textContent = `⚖ ${mode === 'CP' ? 'AP' : 'CP'}`;
});

// ── Helpers ───────────────────────────────────────────────────────────────────

const $ = id => document.getElementById(id);

let toastTimer;
function showToast(msg, col = '#00E5FF') {
  const el = $('toast');
  el.textContent = msg;
  el.style.color = col;
  el.style.borderColor = col + '55';
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

let modeTimer;
function showMode(txt, col = '#00E5FF') {
  const el = $('mode-indicator');
  el.textContent = txt;
  el.style.color = col;
  el.style.borderColor = col + '44';
  el.classList.add('show');
  clearTimeout(modeTimer);
  modeTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

// ── Bus → DOM wiring (UI layer) ───────────────────────────────────────────────

// Dashboard
bus.on('metrics:updated', s => {
  $('m-req').textContent = s.requests.toLocaleString();
  const latEl = $('m-lat');
  latEl.textContent = s.latencyStr;
  latEl.className   = 'metric-value ' + s.latencyClass;
  $('b-lat').style.cssText  = `width:${s.latencyPct}%;background:${s.latencyColor}`;
  $('m-cache').textContent  = s.cacheHitRate + '%';
  $('b-cache').style.width  = s.cacheHitRate + '%';
  $('m-tput').textContent   = s.throughput + ' req/s';
  $('b-tput').style.width   = Math.min(s.throughput / 10, 100) + '%';
  if (s.p50 !== null) {
    const p50El = $('m-p50'), p95El = $('m-p95'), p99El = $('m-p99');
    if (p50El) p50El.textContent = s.p50 + 'ms';
    if (p95El) p95El.textContent = s.p95 + 'ms';
    if (p99El) p99El.textContent = s.p99 + 'ms';
  }
});

bus.on('latency:updated', ({ p50, p95, p99, histogram, bucketLabels }) => {
  const hEl = $('latency-histogram');
  if (!hEl) return;
  const max = Math.max(...histogram, 1);
  hEl.innerHTML = histogram.map((count, i) => `
    <div class="hist-bar-wrap" title="${bucketLabels[i]}: ${count}">
      <div class="hist-bar" style="height:${Math.round((count / max) * 52)}px"></div>
      <div class="hist-label">${bucketLabels[i]}</div>
    </div>
  `).join('');
});

// Mode indicator
bus.on('sim:start', ({ label, color }) => showMode(label, color));

// Toasts
bus.on('sim:complete', ({ latencyStr, cacheHit }) => {
  showToast(
    cacheHit ? `⚡ Cache Hit — ${latencyStr} response` : `💾 Cache Miss — ${latencyStr} (DB query)`,
    cacheHit ? '#00FFB3' : '#FFD166',
  );
});
bus.on('sim:failure', ({ type } = {}) => {
  if (type === 'cap_reject') {
    showToast('✕ Write blocked by CP mode — partition active', '#FF5A5F');
  } else {
    showToast('⚠ Connection timeout — DB unreachable', '#FF5A5F');
    setTimeout(() => showToast('System recovered. Consider read replicas + automated failover.', '#A855F7'), 2800);
  }
});

// Auto mode button state
bus.on('sim:automode', ({ on }) => {
  $('btn-auto').classList.toggle('active', on);
  $('btn-auto').textContent = on ? '⏸ Auto' : '▶ Auto';
});

// Atlas insights → auto-appended to chat as Atlas messages
bus.on('atlas:insight', ({ text }) => addAtlasMsg(text, false));

// Node info panel
bus.on('node:selected', ({ id }) => {
  const d    = NODE_DEFS[id];
  const info = NODE_INFO[id];
  $('info-panel-title').textContent = d.label;
  $('info-panel-title').style.color = d.glowHex;
  $('info-body').innerHTML = `
    <div class="info-sec"><h4>What is this?</h4><p>${info.what}</p></div>
    <div class="info-sec"><h4>Why does it exist?</h4><p>${info.why}</p></div>
    <div class="info-sec"><h4>What if it fails?</h4><p>${info.fail}</p></div>
    <div class="info-sec"><h4>Who uses it</h4>
      <div class="tags">${info.who.map(w => `<span class="tag">${w}</span>`).join('')}</div>
    </div>`;
  const panel = $('info-panel');
  panel.classList.add('visible');
  panel.setAttribute('aria-hidden', 'false');
  $('sr-live').textContent = `Showing info for ${d.label}`;
});

// ── Info panel close ──────────────────────────────────────────────────────────

$('info-close').addEventListener('click', () => {
  $('info-panel').classList.remove('visible');
  $('info-panel').setAttribute('aria-hidden', 'true');
});

// ── Atlas chat ────────────────────────────────────────────────────────────────

function addAtlasMsg(text, isUser) {
  const msgs = $('atlas-msgs');
  const div  = document.createElement('div');
  div.className = 'atlas-msg ' + (isUser ? 'from-user' : 'from-atlas');
  div.innerHTML = `<p>${text}</p>`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function sendToAtlas(q) {
  if (!q.trim()) return;
  if (!$('atlas').classList.contains('open')) toggleAtlas(true);
  addAtlasMsg(q, true);
  $('atlas-input').value = '';
  setTimeout(() => addAtlasMsg(atlas.ask(q), false), 650);
}

function toggleAtlas(forceOpen) {
  const el   = $('atlas');
  const open = forceOpen !== undefined ? forceOpen : !el.classList.contains('open');
  el.classList.toggle('open', open);
  $('atlas-header').setAttribute('aria-expanded', open);
  $('atlas-body').setAttribute('aria-hidden', !open);
}

$('atlas-header').addEventListener('click', () => toggleAtlas());
$('atlas-header').addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleAtlas(); }
});
$('atlas-send').addEventListener('click', () => sendToAtlas($('atlas-input').value));
$('atlas-input').addEventListener('keydown', e => { if (e.key === 'Enter') sendToAtlas(e.target.value); });
document.querySelectorAll('.quick-q').forEach(b => b.addEventListener('click', () => sendToAtlas(b.dataset.q)));

// ── Simulation controls ───────────────────────────────────────────────────────

$('btn-hit').addEventListener('click',  () => sim.run('hit'));
$('btn-miss').addEventListener('click', () => sim.run('miss'));
$('btn-fail').addEventListener('click', () => sim.triggerFailure());
$('btn-auto').addEventListener('click', () => sim.setAutoMode(!sim.autoMode));

const capBtn = $('btn-cap');
if (capBtn) capBtn.addEventListener('click', () => cap.toggleMode());

const partBtn = $('btn-partition');
if (partBtn) partBtn.addEventListener('click', () => {
  const triggered = cap.triggerPartition();
  if (!triggered) showToast('Partition already active', '#FFD166');
});

const ivBtn = $('btn-interview');
if (ivBtn) ivBtn.addEventListener('click', () => interview.open());

const incBtn = $('btn-incident');
if (incBtn) incBtn.addEventListener('click', () => incPanel.open());

// ── Architecture save / load ──────────────────────────────────────────────────
const SAVE_KEY = 'rj_arch_v1';

const saveBtn = $('btn-save');
const loadBtn = $('btn-load');

if (saveBtn) saveBtn.addEventListener('click', () => {
  const data = { ts: Date.now(), notes: $('arch-notes')?.value ?? '' };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  showToast('Architecture saved to localStorage', '#00FFB3');
});

if (loadBtn) loadBtn.addEventListener('click', () => {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) { showToast('No saved architecture found', '#FFD166'); return; }
  try {
    const data = JSON.parse(raw);
    if ($('arch-notes') && data.notes) $('arch-notes').value = data.notes;
    showToast('Architecture loaded', '#00FFB3');
  } catch {
    showToast('Failed to load — corrupted save data', '#FF5A5F');
  }
});

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === '1') $('btn-hit').click();
  if (e.key === '2') $('btn-miss').click();
  if (e.key === '3') $('btn-fail').click();
  if (e.key === 'a' || e.key === 'A') $('btn-auto').click();
  if (e.key === 'Escape') {
    $('info-panel').classList.remove('visible');
    $('info-panel').setAttribute('aria-hidden', 'true');
  }
});

// ── Render loop ───────────────────────────────────────────────────────────────

const clock = new THREE.Clock();
let t = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05); // clamp prevents spiral on tab-blur
  t += dt;

  env.update(dt, t);
  arch.update(dt, t);
  renderer.render(scene, camera);
}

// ── Resize ────────────────────────────────────────────────────────────────────

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ── Boot ──────────────────────────────────────────────────────────────────────

animate();
sim.startAmbient();

setTimeout(() => {
  sim.setAutoMode(true);
  showToast('Click any node to explore it • Press 1, 2, 3 for simulations', '#7C3AED');
}, 1200);
