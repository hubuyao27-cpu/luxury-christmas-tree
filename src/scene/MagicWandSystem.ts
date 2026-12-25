import * as THREE from 'three';
import type { ThemePreset } from '../core/themes';

const WAND_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;

  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    if (aAlpha <= 0.01) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      return;
    }

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(aSize * uPixelRatio * (260.0 / max(1.0, -mvPos.z)), 2.0, 34.0);
    vAlpha = aAlpha;
  }
`;

const WAND_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.48) discard;

    // 4-point star sparkle + soft glowing core
    float core = exp(-d * d * 24.0);
    float cross = exp(-abs(uv.x) * 20.0) * exp(-abs(uv.y) * 5.0)
                + exp(-abs(uv.y) * 20.0) * exp(-abs(uv.x) * 5.0);
    float shape = clamp(core + cross * 0.35, 0.0, 1.0);
    vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), core * 0.72);
    gl_FragColor = vec4(col, shape * vAlpha);
  }
`;

export class MagicWandSystem {
  public readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  private readonly maxParticles = 220;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly sizes: Float32Array;
  private readonly alphas: Float32Array;
  private readonly ages: Float32Array;
  private readonly lifetimes: Float32Array;
  private cursor = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly interactionPlane = new THREE.Plane();
  private readonly planeNormal = new THREE.Vector3();
  private readonly planeAnchor = new THREE.Vector3(0, 0.5, 0);
  private readonly hitPoint = new THREE.Vector3();
  private readonly lastEmitPoint = new THREE.Vector3();
  private hasLastPoint = false;

  private readonly cursorWorldPos = new THREE.Vector3(0, 0, 999);
  private cursorStrength = 0;
  private targetStrength = 0;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  constructor(theme: ThemePreset) {
    this.positions = new Float32Array(this.maxParticles * 3);
    this.velocities = new Float32Array(this.maxParticles * 3);
    this.sizes = new Float32Array(this.maxParticles);
    this.alphas = new Float32Array(this.maxParticles);
    this.ages = new Float32Array(this.maxParticles);
    this.lifetimes = new Float32Array(this.maxParticles);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    this.material = new THREE.ShaderMaterial({
      vertexShader: WAND_VERTEX,
      fragmentShader: WAND_FRAGMENT,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColor: { value: new THREE.Color(theme.emberColor) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  public applyTheme(theme: ThemePreset): void {
    this.material.uniforms.uColor.value.set(theme.emberColor);
  }

  public setPixelRatio(ratio: number): void {
    this.material.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  public getCursorWorldPos(): THREE.Vector3 {
    return this.cursorWorldPos;
  }

  public getCursorStrength(): number {
    return this.cursorStrength;
  }

  public onPointerMove(ndc: THREE.Vector2, camera: THREE.Camera, reducedMotion: boolean): void {
    camera.getWorldDirection(this.planeNormal).negate();
    this.interactionPlane.setFromNormalAndCoplanarPoint(this.planeNormal, this.planeAnchor);
    this.raycaster.setFromCamera(ndc, camera);

    if (!this.raycaster.ray.intersectPlane(this.interactionPlane, this.hitPoint)) {
      return;
    }

    this.cursorWorldPos.copy(this.hitPoint);
    this.targetStrength = reducedMotion ? 0.25 : 1.0;

    if (reducedMotion) return;

    const distMoved = this.hasLastPoint ? this.hitPoint.distanceTo(this.lastEmitPoint) : 1;
    if (distMoved > 0.14) {
      const emitCount = Math.min(4, Math.max(1, Math.floor(distMoved * 2.2)));
      for (let i = 0; i < emitCount; i++) {
        const lerpF = emitCount > 1 ? i / emitCount : 1;
        const px = this.hasLastPoint
          ? THREE.MathUtils.lerp(this.lastEmitPoint.x, this.hitPoint.x, lerpF)
          : this.hitPoint.x;
        const py = this.hasLastPoint
          ? THREE.MathUtils.lerp(this.lastEmitPoint.y, this.hitPoint.y, lerpF)
          : this.hitPoint.y;
        const pz = this.hasLastPoint
          ? THREE.MathUtils.lerp(this.lastEmitPoint.z, this.hitPoint.z, lerpF)
          : this.hitPoint.z;

        this.spawnSparkle(px, py, pz);
      }
      this.lastEmitPoint.copy(this.hitPoint);
      this.hasLastPoint = true;
    }
  }

  public onPointerLeave(): void {
    this.targetStrength = 0;
    this.hasLastPoint = false;
  }

  private spawnSparkle(x: number, y: number, z: number): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxParticles;

    const i3 = idx * 3;
    this.positions[i3] = x + (Math.random() - 0.5) * 0.26;
    this.positions[i3 + 1] = y + (Math.random() - 0.5) * 0.26;
    this.positions[i3 + 2] = z + (Math.random() - 0.5) * 0.26;

    this.velocities[i3] = (Math.random() - 0.5) * 0.75;
    this.velocities[i3 + 1] = 0.45 + Math.random() * 0.85;
    this.velocities[i3 + 2] = (Math.random() - 0.5) * 0.75;

    this.sizes[idx] = 0.13 + Math.random() * 0.16;
    this.alphas[idx] = 0.95;
    this.ages[idx] = 0;
    this.lifetimes[idx] = 0.55 + Math.random() * 0.45;
  }

  public update(dt: number): void {
    // Gently decay cursor repulsion strength when cursor pauses
    this.cursorStrength += (this.targetStrength - this.cursorStrength) * (1 - Math.exp(-dt * 8));
    this.targetStrength *= Math.exp(-dt * 2.2);

    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      if (this.alphas[i] <= 0.005) continue;
      dirty = true;

      this.ages[i] += dt;
      const life = this.ages[i] / Math.max(0.05, this.lifetimes[i]);
      if (life >= 1.0) {
        this.alphas[i] = 0;
        continue;
      }

      const i3 = i * 3;
      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;

      this.alphas[i] = Math.pow(1 - life, 1.8) * 0.9;
    }

    if (dirty) {
      (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
