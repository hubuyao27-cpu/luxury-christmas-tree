import * as THREE from 'three';
import type { ThemePreset } from '../core/themes';

const FIREWORK_POINT_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;

  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (aAlpha <= 0.01) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = aColor;
      return;
    }

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(aSize * uPixelRatio * (560.0 / max(1.0, -mvPos.z)), 3.0, 88.0);
    vColor = aColor * 1.55;
    vAlpha = aAlpha;
  }
`;

const FIREWORK_POINT_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.48) discard;

    float core = exp(-d * d * 20.0);
    float halo = exp(-d * d * 6.5) * 0.58;
    vec3 col = mix(vColor, vec3(1.0, 0.99, 0.92), core * 0.65);
    gl_FragColor = vec4(col, clamp(core + halo, 0.0, 1.0) * vAlpha);
  }
`;

const FIREWORK_STREAK_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor * 1.35;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FIREWORK_STREAK_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    gl_FragColor = vec4(vColor, vAlpha);
  }
`;

interface ActiveRocket {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  targetY: number;
  color: THREE.Color;
  secondaryColor: THREE.Color;
  trailTimer: number;
  pattern: 0 | 1 | 2; // 0 = chrysanthemum, 1 = saturn ring, 2 = golden willow
}

export class FireworkSystem {
  public readonly group = new THREE.Group();

  private readonly maxParticles = 1400;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly alphas: Float32Array;
  private readonly ages: Float32Array;
  private readonly lifetimes: Float32Array;
  private readonly drags: Float32Array;
  private readonly gravities: Float32Array;
  private readonly hasStreak: Uint8Array;
  private cursor = 0;

  // Streak line segments (2 vertices per particle: tail -> head)
  private readonly streakPositions: Float32Array;
  private readonly streakColors: Float32Array;
  private readonly streakAlphas: Float32Array;

  private readonly rockets: ActiveRocket[] = [];
  private palette: THREE.Color[];
  private autoShow = false;
  private autoTimer = 2.6;
  private patternCounter = 0;
  private readonly onBurst?: () => void;

  private readonly pointGeo: THREE.BufferGeometry;
  private readonly pointMat: THREE.ShaderMaterial;
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  private readonly streakGeo: THREE.BufferGeometry;
  private readonly streakMat: THREE.ShaderMaterial;
  private readonly streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(theme: ThemePreset, onBurst?: () => void) {
    this.onBurst = onBurst;
    this.palette = theme.fireworkPalette.map((hex) => new THREE.Color(hex));

    this.positions = new Float32Array(this.maxParticles * 3);
    this.velocities = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);
    this.sizes = new Float32Array(this.maxParticles);
    this.alphas = new Float32Array(this.maxParticles);
    this.ages = new Float32Array(this.maxParticles);
    this.lifetimes = new Float32Array(this.maxParticles);
    this.drags = new Float32Array(this.maxParticles);
    this.gravities = new Float32Array(this.maxParticles);
    this.hasStreak = new Uint8Array(this.maxParticles);

    // 1. Glowing Spark Heads & Flash Cores
    this.pointGeo = new THREE.BufferGeometry();
    this.pointGeo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.pointGeo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.pointGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.pointGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    this.pointMat = new THREE.ShaderMaterial({
      vertexShader: FIREWORK_POINT_VERTEX,
      fragmentShader: FIREWORK_POINT_FRAGMENT,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.pointGeo, this.pointMat);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    // 2. Luminous Comet Streak Trails (LineSegments)
    this.streakPositions = new Float32Array(this.maxParticles * 2 * 3);
    this.streakColors = new Float32Array(this.maxParticles * 2 * 3);
    this.streakAlphas = new Float32Array(this.maxParticles * 2);

    this.streakGeo = new THREE.BufferGeometry();
    this.streakGeo.setAttribute('position', new THREE.BufferAttribute(this.streakPositions, 3));
    this.streakGeo.setAttribute('aColor', new THREE.BufferAttribute(this.streakColors, 3));
    this.streakGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.streakAlphas, 1));

    this.streakMat = new THREE.ShaderMaterial({
      vertexShader: FIREWORK_STREAK_VERTEX,
      fragmentShader: FIREWORK_STREAK_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.streaks = new THREE.LineSegments(this.streakGeo, this.streakMat);
    this.streaks.frustumCulled = false;
    this.group.add(this.streaks);
  }

  public applyTheme(theme: ThemePreset): void {
    this.palette = theme.fireworkPalette.map((hex) => new THREE.Color(hex));
  }

  public setPixelRatio(ratio: number): void {
    this.pointMat.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  public setAutoShow(enabled: boolean): void {
    this.autoShow = enabled;
    if (enabled) {
      this.autoTimer = 0.8;
    }
  }

  public isAutoShow(): boolean {
    return this.autoShow;
  }

  /**
   * Launches a 3D physical firework rocket toward an optional target coordinate in the sky.
   */
  public launch(target?: THREE.Vector3): void {
    if (this.rockets.length >= 6) return;

    const tx = target ? THREE.MathUtils.clamp(target.x, -15, 15) : (Math.random() - 0.5) * 18;
    const ty = target ? THREE.MathUtils.clamp(target.y, 4.0, 12.5) : 5.2 + Math.random() * 5.0;
    const tz = target ? THREE.MathUtils.clamp(target.z, -14, -4.5) : -6.0 - Math.random() * 6.0;

    // Keep automatic launches gracefully flanking the tree silhouette
    const framedX = !target && Math.abs(tx) < 4.5 ? (tx >= 0 ? 6.4 : -6.4) : tx;

    const start = new THREE.Vector3(framedX * 0.78, -6.8, tz);
    const flightTime = 0.48 + Math.random() * 0.16;
    const vel = new THREE.Vector3(
      (framedX - start.x) / flightTime,
      (ty - start.y) / flightTime,
      0,
    );

    const primary = this.palette[Math.floor(Math.random() * this.palette.length)].clone();
    const secondary = this.palette[Math.floor(Math.random() * this.palette.length)].clone();
    const pattern = (this.patternCounter++ % 3) as 0 | 1 | 2;

    this.rockets.push({
      pos: start,
      vel,
      targetY: ty,
      color: primary,
      secondaryColor: secondary,
      trailTimer: 0,
      pattern,
    });
  }

  /**
   * Launches a celebratory dual salvo flanking the left and right sides of the Christmas tree.
   */
  public launchSalvo(): void {
    this.launch(new THREE.Vector3(-7.4, 5.4, -6.2));
    this.launch(new THREE.Vector3(7.6, 6.8, -6.8));
  }

  private emitParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: THREE.Color,
    size: number,
    lifetime: number,
    drag: number,
    gravity: number,
    withStreak = true,
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxParticles;

    const i3 = idx * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;

    this.colors[i3] = color.r;
    this.colors[i3 + 1] = color.g;
    this.colors[i3 + 2] = color.b;

    this.sizes[idx] = size;
    this.alphas[idx] = 1.0;
    this.ages[idx] = 0;
    this.lifetimes[idx] = lifetime;
    this.drags[idx] = drag;
    this.gravities[idx] = gravity;
    this.hasStreak[idx] = withStreak ? 1 : 0;
  }

  private explodeRocket(rocket: ActiveRocket): void {
    this.onBurst?.();
    const { pos, color, secondaryColor, pattern } = rocket;

    // Central luminous burst flash sphere
    this.emitParticle(
      pos.x, pos.y, pos.z,
      0, 0, 0,
      new THREE.Color('#fff7db'),
      4.2,
      0.34,
      0.0,
      0.0,
      false,
    );

    if (pattern === 1) {
      // Saturn Double-Ring + Glowing Core
      const ringCount = 88;
      const tiltX = (Math.random() - 0.5) * 0.85;
      const tiltZ = (Math.random() - 0.5) * 0.85;
      const euler = new THREE.Euler(tiltX, 0, tiltZ);
      const dir = new THREE.Vector3();

      for (let i = 0; i < ringCount; i++) {
        const a = (i / ringCount) * Math.PI * 2;
        dir.set(Math.cos(a), (Math.random() - 0.5) * 0.08, Math.sin(a)).applyEuler(euler);
        const speed = 7.8 + Math.random() * 1.5;
        this.emitParticle(
          pos.x, pos.y, pos.z,
          dir.x * speed, dir.y * speed, dir.z * speed,
          color, 0.56 + Math.random() * 0.22, 1.85 + Math.random() * 0.45, 1.35, 2.4, true,
        );
      }
      for (let i = 0; i < 64; i++) {
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const speed = 2.8 + Math.random() * 2.4;
        this.emitParticle(
          pos.x, pos.y, pos.z,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed,
          secondaryColor, 0.52, 1.55 + Math.random() * 0.4, 1.5, 2.1, true,
        );
      }
      return;
    }

    if (pattern === 2) {
      // Golden Willow Cascade (graceful weeping golden trails)
      const count = 150;
      const golden = new THREE.Color('#ffe182');
      for (let i = 0; i < count; i++) {
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const speed = 5.0 + Math.random() * 4.4;
        const c = i % 3 === 0 ? color : golden;
        this.emitParticle(
          pos.x, pos.y, pos.z,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + 1.4,
          Math.sin(phi) * Math.sin(theta) * speed,
          c, 0.54 + Math.random() * 0.24, 2.3 + Math.random() * 0.65, 1.1, 3.6, true,
        );
      }
      return;
    }

    // Classic Chrysanthemum 3D Fibonacci Sphere with double-shell sparks
    const count = 165;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const outer = i % 3 !== 0;
      const speed = (outer ? 7.4 : 4.3) * (0.88 + Math.random() * 0.24);
      const c = outer ? color : secondaryColor;
      this.emitParticle(
        pos.x, pos.y, pos.z,
        Math.cos(theta) * r * speed,
        y * speed,
        Math.sin(theta) * r * speed,
        c, 0.58 + Math.random() * 0.24, 1.85 + Math.random() * 0.5, 1.35, 2.7, true,
      );
    }
  }

  public update(dt: number, reducedMotion: boolean): void {
    if (this.autoShow && !reducedMotion) {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0) {
        this.launch();
        this.autoTimer = 2.4 + Math.random() * 2.2;
      }
    }

    // Update ascending rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.pos.addScaledVector(r.vel, dt);
      r.trailTimer += dt;

      if (r.trailTimer >= 0.015) {
        r.trailTimer = 0;
        this.emitParticle(
          r.pos.x + (Math.random() - 0.5) * 0.14,
          r.pos.y,
          r.pos.z + (Math.random() - 0.5) * 0.14,
          (Math.random() - 0.5) * 0.9,
          -2.4 - Math.random() * 1.4,
          (Math.random() - 0.5) * 0.9,
          r.color,
          0.48,
          0.45,
          1.2,
          1.6,
          true,
        );
      }

      if (r.pos.y >= r.targetY) {
        this.explodeRocket(r);
        this.rockets.splice(i, 1);
      }
    }

    // Integrate spark particles & update streak line vertices
    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const s2 = i * 2;
      const s6 = i * 6;

      if (this.alphas[i] <= 0.005) {
        if (this.streakAlphas[s2] > 0 || this.streakAlphas[s2 + 1] > 0) {
          this.streakAlphas[s2] = 0;
          this.streakAlphas[s2 + 1] = 0;
          dirty = true;
        }
        continue;
      }
      dirty = true;

      this.ages[i] += dt;
      const life = this.ages[i] / Math.max(0.05, this.lifetimes[i]);
      if (life >= 1.0) {
        this.alphas[i] = 0;
        this.streakAlphas[s2] = 0;
        this.streakAlphas[s2 + 1] = 0;
        continue;
      }

      const i3 = i * 3;
      const damp = Math.exp(-this.drags[i] * dt);
      this.velocities[i3] *= damp;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * damp - this.gravities[i] * dt;
      this.velocities[i3 + 2] *= damp;

      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;

      const fade = Math.pow(1 - life, 1.45);
      const shimmer = life > 0.55 ? 0.72 + 0.28 * Math.sin(this.ages[i] * 14.0 + i) : 1.0;
      const alpha = fade * shimmer;
      this.alphas[i] = alpha;

      // Update glowing streak line segment from trailing tail to spark head
      if (this.hasStreak[i]) {
        const trailFactor = 0.22;
        // Tail vertex (fades to transparent)
        this.streakPositions[s6] = this.positions[i3] - this.velocities[i3] * trailFactor;
        this.streakPositions[s6 + 1] = this.positions[i3 + 1] - this.velocities[i3 + 1] * trailFactor;
        this.streakPositions[s6 + 2] = this.positions[i3 + 2] - this.velocities[i3 + 2] * trailFactor;
        // Head vertex (bright luminous spark tip)
        this.streakPositions[s6 + 3] = this.positions[i3];
        this.streakPositions[s6 + 4] = this.positions[i3 + 1];
        this.streakPositions[s6 + 5] = this.positions[i3 + 2];

        this.streakColors[s6] = this.colors[i3];
        this.streakColors[s6 + 1] = this.colors[i3 + 1];
        this.streakColors[s6 + 2] = this.colors[i3 + 2];
        this.streakColors[s6 + 3] = Math.min(1, this.colors[i3] + 0.35);
        this.streakColors[s6 + 4] = Math.min(1, this.colors[i3 + 1] + 0.35);
        this.streakColors[s6 + 5] = Math.min(1, this.colors[i3 + 2] + 0.35);

        this.streakAlphas[s2] = 0.0;
        this.streakAlphas[s2 + 1] = alpha * 0.92;
      } else {
        this.streakAlphas[s2] = 0;
        this.streakAlphas[s2 + 1] = 0;
      }
    }

    if (dirty || this.rockets.length > 0) {
      (this.pointGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.pointGeo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
      (this.pointGeo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
      (this.pointGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;

      (this.streakGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.streakGeo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
      (this.streakGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public dispose(): void {
    this.pointGeo.dispose();
    this.pointMat.dispose();
    this.streakGeo.dispose();
    this.streakMat.dispose();
  }
}
