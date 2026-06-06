/**
 * ArchitectureEngine — owns the node graph.
 *
 * Responsibilities:
 *   - Node/edge definitions (ground truth for the architecture)
 *   - Building Three.js meshes, glows, lights, connection curves
 *   - Raycaster-based click/hover interaction
 *   - HTML label projection
 *   - Per-frame node animation (rotation, float, pulse)
 *
 * Emits:  node:selected { id }
 * Public: flashNode, setNodeColor, restoreNodeColor, getBasePosition,
 *         getCurve, getMesh, getLight, getClickables, update(dt, t)
 */

import { bus } from './EventBus.js';

// ── Static data ───────────────────────────────────────────────────────────────

export const NODE_DEFS = {
  user:  { pos: [ 0,    7.5, 0], col: 0x00E5FF, glowHex: '#00E5FF', label: 'User',          sub: '',             shape: 'sphere',      r: 0.52, pulseMult: 1.4 },
  cdn:   { pos: [ 0,    4.2, 0], col: 0x00CFFF, glowHex: '#00CFFF', label: 'CDN',           sub: 'Edge Network', shape: 'icosahedron', r: 0.58, pulseMult: 1.0 },
  lb:    { pos: [ 0,    1.0, 0], col: 0x7C3AED, glowHex: '#7C3AED', label: 'Load Balancer', sub: '',             shape: 'torus',       r: 0.6,  pulseMult: 1.0 },
  api:   { pos: [ 0,   -2.2, 0], col: 0xA855F7, glowHex: '#A855F7', label: 'API Service',   sub: '',             shape: 'octahedron',  r: 0.65, pulseMult: 1.2 },
  cache: { pos: [-3.8, -5.8, 0], col: 0x00FFB3, glowHex: '#00FFB3', label: 'Redis Cache',   sub: '',             shape: 'box',         r: 0.52, pulseMult: 1.6 },
  db:    { pos: [ 3.8, -5.8, 0], col: 0x22C55E, glowHex: '#22C55E', label: 'PostgreSQL',    sub: 'Database',     shape: 'sphere',      r: 0.92, pulseMult: 0.7 },
};

export const NODE_INFO = {
  user: {
    what: 'The client — a browser, mobile app, or API consumer — initiating every interaction.',
    why:  'All distributed systems start here. Understanding user behavior shapes every architectural decision.',
    fail: 'Poor network coverage or client bugs. Solved with retry logic, offline-first design, and progressive web apps.',
    who:  ['Chrome', 'Safari', 'iOS', 'Android'],
  },
  cdn: {
    what: 'A globally distributed caching layer that serves content from edge locations near users.',
    why:  'Cuts latency by 200ms+ by serving from the nearest city instead of a distant data center. Handles DDoS at scale.',
    fail: 'A major CDN outage (see Fastly 2021) can take down thousands of sites simultaneously. Use multi-CDN for critical services.',
    who:  ['Cloudflare', 'Fastly', 'Akamai', 'AWS CloudFront'],
  },
  lb: {
    what: 'Routes incoming traffic across server instances using algorithms like Round Robin or Least Connections.',
    why:  'No single server becomes a bottleneck. Enables horizontal scaling — add more servers, not bigger ones.',
    fail: 'Deploy load balancers in active-active HA pairs. A single LB is itself a single point of failure.',
    who:  ['AWS ALB', 'NGINX', 'HAProxy', 'Envoy'],
  },
  api: {
    what: 'Application server handling business logic, auth, validation, and data orchestration.',
    why:  'Decouples frontend from data. Enforces security boundaries. Enables independent scaling of business logic.',
    fail: 'Circuit breakers (Hystrix) and rate limiting prevent cascading failures when downstream services degrade.',
    who:  ['Express', 'FastAPI', 'Spring Boot', 'Rails'],
  },
  cache: {
    what: 'In-memory key-value store holding frequently accessed data at sub-millisecond speeds.',
    why:  'Eliminates redundant database queries. Redis reads in <1ms vs 10–100ms for PostgreSQL. Transforms scalability.',
    fail: '"Cache stampede" — when cache expires, thousands of requests hit the DB simultaneously. Use probabilistic early expiration.',
    who:  ['Redis', 'Memcached', 'DynamoDB DAX', 'Dragonfly'],
  },
  db: {
    what: 'Persistent, ACID-compliant relational storage — the authoritative source of truth for all application data.',
    why:  'Some data must be durably stored and queryable in complex ways. Databases provide consistency guarantees nothing else can.',
    fail: 'Use read replicas for read-heavy workloads, synchronous replication for zero data loss, and automated failover clusters.',
    who:  ['PostgreSQL', 'MySQL', 'CockroachDB', 'Spanner'],
  },
};

export const EDGES = [
  ['user', 'cdn'],
  ['cdn',  'lb'],
  ['lb',   'api'],
  ['api',  'cache'],
  ['api',  'db'],
];

// ── Engine ────────────────────────────────────────────────────────────────────

export class ArchitectureEngine {
  meshes        = {};
  glowMeshes    = {};
  lights        = {};
  basePositions = {};
  curves        = {};

  #labelEls = {};
  #raycaster = new THREE.Raycaster();
  #mouse     = new THREE.Vector2();
  #labelTmp  = new THREE.Vector3();
  #scene;
  #camera;
  #canvas;

  constructor(scene, camera, canvas) {
    this.#scene  = scene;
    this.#camera = camera;
    this.#canvas = canvas;

    this.#buildNodes();
    this.#buildConnections();
    this.#buildLabels();
    this.#setupInteraction();
  }

  // ── Public API ────────────────────────────────────────────────

  getBasePosition(id)  { return this.basePositions[id]; }
  getCurve(from, to)   { return this.curves[`${from}>${to}`]; }
  getMesh(id)          { return this.meshes[id]; }
  getLight(id)         { return this.lights[id]; }
  getClickables()      { return Object.values(this.meshes); }

  flashNode(id, colorHex, intensity) {
    const m = this.meshes[id], l = this.lights[id];
    const savedEI = m.material.emissiveIntensity;
    const savedLI = l.intensity;
    m.material.emissive.set(colorHex);
    m.material.emissiveIntensity = intensity;
    l.intensity = intensity * 3;
    setTimeout(() => {
      m.material.emissive.setHex(NODE_DEFS[id].col);
      m.material.emissiveIntensity = savedEI;
      l.intensity = savedLI;
    }, 500);
  }

  setNodeColor(id, colorHex) {
    this.meshes[id].material.color.set(colorHex);
    this.meshes[id].material.emissive.set(colorHex);
    this.lights[id].color.set(colorHex);
  }

  restoreNodeColor(id) {
    const col = NODE_DEFS[id].col;
    this.meshes[id].material.color.setHex(col);
    this.meshes[id].material.emissive.setHex(col);
    this.lights[id].color.setHex(col);
  }

  /** Called once per frame by the main render loop. */
  update(dt, t) {
    this.#animateNodes(dt, t);
    this.#projectLabels();
  }

  // ── Private: construction ─────────────────────────────────────

  #buildNodes() {
    Object.entries(NODE_DEFS).forEach(([id, d]) => {
      const posVec = new THREE.Vector3(...d.pos);
      this.basePositions[id] = posVec.clone();

      const geo = this.#makeGeometry(d.shape, d.r);
      const mat = new THREE.MeshStandardMaterial({
        color: d.col, emissive: d.col, emissiveIntensity: 0.38,
        roughness: 0.2, metalness: 0.9,
        transparent: true, opacity: 0.97,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(posVec);
      mesh.userData.id = id;
      this.#scene.add(mesh);
      this.meshes[id] = mesh;

      if (id === 'db') this.#addPlanetaryRings(mesh, d);

      // Tight inner glow
      const innerGlow = this.#makeGlowSphere(d, 2.6, 0.038);
      innerGlow.position.copy(posVec);
      this.#scene.add(innerGlow);
      this.glowMeshes[id] = innerGlow;

      // Wider outer haze (no reference needed after construction)
      const outerGlow = this.#makeGlowSphere(d, 4.5, 0.012);
      outerGlow.position.copy(posVec);
      this.#scene.add(outerGlow);

      const light = new THREE.PointLight(d.col, 1.6, 8);
      light.position.copy(posVec);
      this.#scene.add(light);
      this.lights[id] = light;
    });
  }

  #makeGeometry(shape, r) {
    switch (shape) {
      case 'sphere':      return new THREE.SphereGeometry(r, 48, 48);
      case 'icosahedron': return new THREE.IcosahedronGeometry(r, 2);
      case 'torus':       return new THREE.TorusGeometry(r, 0.2, 24, 96);
      case 'octahedron':  return new THREE.OctahedronGeometry(r, 0);
      case 'box':         return new THREE.BoxGeometry(r * 1.5, r * 1.5, r * 1.5);
      default:            return new THREE.SphereGeometry(r, 16, 16);
    }
  }

  #makeGlowSphere(d, radiusMult, opacity) {
    return new THREE.Mesh(
      new THREE.SphereGeometry(d.r * radiusMult, 16, 16),
      new THREE.MeshBasicMaterial({
        color: d.col, transparent: true, opacity,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
  }

  #addPlanetaryRings(mesh, d) {
    [
      { radius: d.r * 1.85, tube: 0.055, opacity: 0.28, rx: Math.PI * 0.28, rz: 0   },
      { radius: d.r * 2.50, tube: 0.030, opacity: 0.12, rx: Math.PI * 0.18, rz: 0.4 },
    ].forEach(({ radius, tube, opacity, rx, rz }) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, tube, 8, 80),
        new THREE.MeshBasicMaterial({
          color: 0x22C55E, transparent: true, opacity,
          blending: THREE.AdditiveBlending, depthWrite: false,
        }),
      );
      ring.rotation.x = rx;
      ring.rotation.z = rz;
      mesh.add(ring);
    });
  }

  #buildConnections() {
    EDGES.forEach(([a, b]) => {
      const from = this.basePositions[a];
      const to   = this.basePositions[b];
      const mid  = from.clone().lerp(to, 0.5).addScalar((Math.random() - 0.5) * 0.3);

      const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
      this.curves[`${a}>${b}`] = curve;
      this.curves[`${b}>${a}`] = new THREE.QuadraticBezierCurve3(to, mid, from);

      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(50));
      this.#scene.add(new THREE.Line(geo, new THREE.LineBasicMaterial({
        color: 0x0d1833, transparent: true, opacity: 0.55,
      })));
      this.#scene.add(new THREE.Line(geo, new THREE.LineBasicMaterial({
        color: 0x1a3060, transparent: true, opacity: 0.18,
        blending: THREE.AdditiveBlending,
      })));
    });
  }

  #buildLabels() {
    const container = document.getElementById('labels');
    Object.entries(NODE_DEFS).forEach(([id, d]) => {
      const el = document.createElement('div');
      el.className = 'node-label';
      el.innerHTML = `<div class="title">${d.label}</div>` +
        (d.sub ? `<div class="sub">${d.sub}</div>` : '');
      container.appendChild(el);
      this.#labelEls[id] = el;
    });
  }

  #setupInteraction() {
    const canvas = this.#canvas;
    const tmp    = new THREE.Vector2();

    canvas.addEventListener('click', e => {
      tmp.x = (e.clientX / window.innerWidth)  *  2 - 1;
      tmp.y = (e.clientY / window.innerHeight) * -2 + 1;
      this.#raycaster.setFromCamera(tmp, this.#camera);
      const hits = this.#raycaster.intersectObjects(this.getClickables(), true);
      if (!hits.length) return;
      const id = hits[0].object.userData.id ?? hits[0].object.parent?.userData?.id;
      if (id) bus.emit('node:selected', { id });
    });

    canvas.addEventListener('mousemove', e => {
      tmp.x = (e.clientX / window.innerWidth)  *  2 - 1;
      tmp.y = (e.clientY / window.innerHeight) * -2 + 1;
      this.#raycaster.setFromCamera(tmp, this.#camera);
      canvas.style.cursor = this.#raycaster.intersectObjects(this.getClickables()).length
        ? 'pointer' : 'default';
    });
  }

  // ── Private: per-frame animation ──────────────────────────────

  #animateNodes(dt, t) {
    Object.entries(NODE_DEFS).forEach(([id, d]) => {
      const m    = this.meshes[id];
      const g    = this.glowMeshes[id];
      const l    = this.lights[id];
      const base = this.basePositions[id];

      switch (d.shape) {
        case 'torus':       m.rotation.y += dt * 1.2; m.rotation.x = Math.sin(t * 0.5) * 0.38; break;
        case 'icosahedron': m.rotation.y += dt * 0.65; m.rotation.z += dt * 0.18; break;
        case 'octahedron':  m.rotation.y += dt * 0.85; m.rotation.z += dt * 0.32; break;
        case 'box':         m.rotation.x += dt * 1.5;  m.rotation.y += dt * 2.0;  break;
        default: if (id === 'db') m.rotation.y += dt * 0.18; break;
      }

      const floatFreq = id === 'cache' ? 2.4 : 1.3 + base.x * 0.08;
      const floatAmt  = id === 'user' ? 0.12 : (id === 'db' || id === 'cache') ? 0.045 : 0.065;
      m.position.y = base.y + Math.sin(t * floatFreq + base.x * 0.4) * floatAmt;

      const pulse = (Math.sin(t * 2.1 * d.pulseMult + base.y * 0.5) + 1) * 0.5;
      m.material.emissiveIntensity = 0.25 + pulse * 0.30;
      l.intensity  = 1.0 + pulse * 1.8;
      l.position.copy(m.position);

      g.position.copy(m.position);
      g.material.opacity = 0.028 + pulse * 0.045;
      g.scale.setScalar(1 + pulse * 0.07);
    });
  }

  #projectLabels() {
    const tmp = this.#labelTmp;
    Object.entries(NODE_DEFS).forEach(([id, d]) => {
      tmp.copy(this.meshes[id].position);
      tmp.y -= d.r + 0.55;
      tmp.project(this.#camera);
      this.#labelEls[id].style.left = ((tmp.x *  0.5 + 0.5) * window.innerWidth)  + 'px';
      this.#labelEls[id].style.top  = ((tmp.y * -0.5 + 0.5) * window.innerHeight) + 'px';
    });
  }
}
