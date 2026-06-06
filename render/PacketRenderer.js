/**
 * PacketRenderer — manages two packet pools.
 *
 *   pool         Bright, user-triggered simulation packets with glowing core + trail.
 *   ambientPool  Dim, always-running background traffic — never blocks user packets.
 *
 * Both pools self-animate via rAF; the main render loop only needs to call
 * renderer.render() — no update() method required here.
 */

export class PacketRenderer {
  #pool;
  #ambientPool;
  #arch;

  constructor(scene, architectureEngine) {
    this.#arch        = architectureEngine;
    this.#pool        = this.#buildPool(scene, 8,  0.13, 1.00, true);
    this.#ambientPool = this.#buildPool(scene, 5,  0.07, 0.35, false);
  }

  // ── Public API ────────────────────────────────────────────────

  /** Fire a bright user-triggered packet. */
  fire(fromId, toId, durationMs, colorHex, onArrive, onDone) {
    const pkt = this.#pool.find(p => p.free) ?? this.#pool[0];
    this.#run(pkt, fromId, toId, durationMs, colorHex, onArrive, onDone, true);
  }

  /** Fire a dim ambient background packet. Returns immediately if pool is full. */
  fireAmbient(fromId, toId, durationMs, onDone) {
    const pkt = this.#ambientPool.find(p => p.free);
    if (!pkt) { setTimeout(onDone, durationMs); return; }
    this.#run(pkt, fromId, toId, durationMs, '#0088dd', null, onDone, false);
  }

  // ── Private ───────────────────────────────────────────────────

  #buildPool(scene, count, radius, opacity, withCore) {
    return Array.from({ length: count }, () => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 12, 12),
        new THREE.MeshBasicMaterial({
          color: 0x00E5FF,
          blending: THREE.AdditiveBlending,
          depthWrite: false, transparent: true, opacity,
        }),
      );
      mesh.visible = false;
      scene.add(mesh);

      const TRAIL_LEN = withCore ? 22 : 12;
      const trailGeo  = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_LEN * 3), 3));
      const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({
        color: 0x00E5FF, size: radius * 0.58,
        transparent: true, opacity: opacity * 0.6,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      trail.visible = false;
      scene.add(trail);

      let coreMesh = null;
      if (withCore) {
        coreMesh = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 1.7, 8, 8),
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            blending: THREE.AdditiveBlending,
            depthWrite: false, transparent: true, opacity: 0.18,
          }),
        );
        coreMesh.visible = false;
        scene.add(coreMesh);
      }

      return { mesh, trail, coreMesh, history: [], free: true, TRAIL_LEN };
    });
  }

  #run(pkt, fromId, toId, durationMs, colorHex, onArrive, onDone, bright) {
    const curve = this.#arch.getCurve(fromId, toId) ?? (() => {
      const f = this.#arch.getBasePosition(fromId);
      const t = this.#arch.getBasePosition(toId);
      return new THREE.QuadraticBezierCurve3(f, f.clone().lerp(t, 0.5), t);
    })();

    pkt.free = false;
    pkt.history = [];
    pkt.mesh.material.color.set(colorHex);
    pkt.trail.material.color.set(colorHex);
    pkt.mesh.visible  = true;
    pkt.trail.visible = true;
    if (pkt.coreMesh) { pkt.coreMesh.material.color.set(colorHex); pkt.coreMesh.visible = true; }

    const t0   = performance.now();
    const tick = () => {
      const raw   = Math.min((performance.now() - t0) / durationMs, 1);
      const eased = raw < 0.5 ? 2 * raw * raw : -1 + (4 - 2 * raw) * raw;
      const pt    = curve.getPoint(eased);

      pkt.mesh.position.copy(pt);
      if (pkt.coreMesh) pkt.coreMesh.position.copy(pt);

      pkt.history.unshift(pt.clone());
      if (pkt.history.length > pkt.TRAIL_LEN) pkt.history.pop();

      const arr = pkt.trail.geometry.attributes.position.array;
      for (let i = 0; i < pkt.TRAIL_LEN; i++) {
        const h = pkt.history[i] ?? pt;
        arr[i * 3] = h.x; arr[i * 3 + 1] = h.y; arr[i * 3 + 2] = h.z;
      }
      pkt.trail.geometry.attributes.position.needsUpdate = true;
      pkt.trail.material.opacity = (bright ? 0.6 : 0.22) * (1 - raw * 0.35);
      if (pkt.coreMesh) pkt.coreMesh.material.opacity = 0.18 * (1 - raw * 0.5);

      if (raw < 1) {
        requestAnimationFrame(tick);
      } else {
        pkt.mesh.visible  = false;
        pkt.trail.visible = false;
        if (pkt.coreMesh) pkt.coreMesh.visible = false;
        pkt.free = true;
        onArrive?.();
        if (onDone) setTimeout(onDone, 60);
      }
    };

    requestAnimationFrame(tick);
  }
}
