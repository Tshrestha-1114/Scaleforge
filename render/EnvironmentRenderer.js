/**
 * EnvironmentRenderer — deep space environment + camera.
 *
 * Responsibilities:
 *   - Three-layer parallax starfield (far / mid / near)
 *   - Nebula clouds (Gaussian particle clusters, additive blending)
 *   - Cosmic dust (close-range atmospheric depth)
 *   - Cinematic camera fly-in on first load
 *   - Organic multi-frequency camera drift (no mechanical sin-wave feel)
 *
 * Usage: call update(dt, t) once per frame from the main render loop.
 */

export class EnvironmentRenderer {
  static CAM_INTRO_Z    = 46;
  static CAM_INTRO_Y    = 10;
  static CAM_TARGET_Z   = 19;
  static CAM_TARGET_Y   = 1;
  static INTRO_DURATION = 2.8; // seconds

  #scene;
  #camera;
  #starLayers   = [];
  #nebulaGroups = [];

  // Camera state
  #introFraction = 0;
  #camAngle      = 0;
  #camX          = 0;
  #camY          = EnvironmentRenderer.CAM_TARGET_Y;
  #camZ          = EnvironmentRenderer.CAM_TARGET_Z;

  constructor(scene, camera) {
    this.#scene  = scene;
    this.#camera = camera;
    this.#buildStarLayers();
    this.#buildNebulae();
    this.#buildDust();
  }

  /** Call once per frame. */
  update(dt, t) {
    this.#updateIntro(dt);
    this.#updateCamera(dt);
    this.#updateStars(dt);
    this.#updateNebulae(dt, t);
  }

  // ── Private: construction ─────────────────────────────────────

  #buildStarLayers() {
    [
      { count: 5000, rMin: 130, rMax: 240, size: 0.12, opacity: 0.55, speed: 0.0012 },
      { count: 2200, rMin:  70, rMax: 130, size: 0.18, opacity: 0.45, speed: 0.003  },
      { count:  600, rMin:  35, rMax:  70, size: 0.28, opacity: 0.35, speed: 0.007  },
    ].forEach(({ count, rMin, rMax, size, opacity, speed }) => {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi   = Math.acos(2 * Math.random() - 1);
        const r     = rMin + Math.random() * (rMax - rMin);
        pos[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
        pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        pos[i * 3 + 2] = r * Math.cos(phi);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        color: 0xffffff, size, transparent: true, opacity,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      pts.userData.speed = speed;
      this.#scene.add(pts);
      this.#starLayers.push(pts);
    });
  }

  #buildNebulae() {
    [
      { x:  5, y:  4, z: -28, spread: 22, count: 900, color: 0x3b0764, opacity: 0.10, size: 0.55 },
      { x: -9, y:  1, z: -35, spread: 18, count: 700, color: 0x0c2461, opacity: 0.09, size: 0.50 },
      { x:  2, y: -4, z: -22, spread: 15, count: 600, color: 0x1a0a4a, opacity: 0.11, size: 0.45 },
      { x:  8, y: -6, z: -18, spread: 12, count: 500, color: 0x003344, opacity: 0.08, size: 0.40 },
      { x: -4, y:  8, z: -40, spread: 20, count: 500, color: 0x2d0547, opacity: 0.07, size: 0.60 },
      { x:  0, y:  2, z: -50, spread: 30, count: 800, color: 0x0a0030, opacity: 0.06, size: 0.70 },
    ].forEach(({ x, y, z, spread, count, color, opacity, size }) => {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        // Sum of three uniforms → Gaussian-ish distribution
        pos[i * 3]     = (Math.random() + Math.random() + Math.random() - 1.5) * spread;
        pos[i * 3 + 1] = (Math.random() + Math.random() + Math.random() - 1.5) * spread * 0.6;
        pos[i * 3 + 2] = (Math.random() + Math.random() + Math.random() - 1.5) * spread * 0.4;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        color, size, transparent: true, opacity,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      pts.position.set(x, y, z);
      pts.userData.driftSpeed  = 0.0004 + Math.random() * 0.0003;
      pts.userData.driftOffset = Math.random() * Math.PI * 2;
      this.#scene.add(pts);
      this.#nebulaGroups.push(pts);
    });
  }

  #buildDust() {
    const count = 350;
    const pos   = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 20 - 5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0x8899cc, size: 0.06,
      transparent: true, opacity: 0.18,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    pts.userData.speed = 0.018;
    this.#scene.add(pts);
    this.#starLayers.push(pts); // same rotation treatment
  }

  // ── Private: per-frame update ─────────────────────────────────

  #updateIntro(dt) {
    if (this.#introFraction < 1)
      this.#introFraction = Math.min(
        this.#introFraction + dt / EnvironmentRenderer.INTRO_DURATION, 1);
  }

  #updateCamera(dt) {
    this.#camAngle += dt * 0.055;
    const a = this.#camAngle;

    // Multi-frequency drift — four overlapping sine waves per axis
    // gives an organic, non-mechanical feel compared to a single wave
    const driftX = Math.sin(a * 1.0) * 1.6 + Math.sin(a * 2.7) * 0.35 + Math.sin(a * 0.3) * 0.8;
    const driftY = EnvironmentRenderer.CAM_TARGET_Y
                 + Math.sin(a * 0.4) * 0.28
                 + Math.cos(a * 1.5) * 0.12;
    const driftZ = EnvironmentRenderer.CAM_TARGET_Z
                 + Math.cos(a * 0.65) * 0.55
                 + Math.sin(a * 1.2)  * 0.22;

    // Smooth exponential decay toward drift target
    const smooth = 1 - Math.exp(-dt * 2.2);
    this.#camX += (driftX - this.#camX) * smooth;
    this.#camY += (driftY - this.#camY) * smooth;
    this.#camZ += (driftZ - this.#camZ) * smooth;

    // Cubic ease-out fly-in blends intro start with live drift
    const ease = this.#introFraction < 1
      ? 1 - Math.pow(1 - this.#introFraction, 3)
      : 1;

    this.#camera.position.x = this.#camX * ease;
    this.#camera.position.y = EnvironmentRenderer.CAM_INTRO_Y
                            + (this.#camY - EnvironmentRenderer.CAM_INTRO_Y) * ease;
    this.#camera.position.z = EnvironmentRenderer.CAM_INTRO_Z
                            + (this.#camZ - EnvironmentRenderer.CAM_INTRO_Z) * ease;
    this.#camera.lookAt(0, 0.5, 0);
  }

  #updateStars(dt) {
    this.#starLayers.forEach(layer => {
      layer.rotation.y += dt * layer.userData.speed;
      layer.rotation.x += dt * layer.userData.speed * 0.3;
    });
  }

  #updateNebulae(dt, t) {
    this.#nebulaGroups.forEach(n => {
      n.rotation.y += n.userData.driftSpeed;
      n.rotation.x  = Math.sin(t * 0.06 + n.userData.driftOffset) * 0.04;
    });
  }
}
