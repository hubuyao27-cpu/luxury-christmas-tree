import * as THREE from 'three';
import {
  createSeededRandom,
  DEFAULT_TREE_CONFIG,
  sampleGalaxyPosition,
  sampleTreePosition,
} from '../core/geometryMath';
import type { ThemePreset } from '../core/themes';

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aChaosPos;
  attribute vec3 aIntroPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aLayer;
  attribute float aRank;
  attribute float aHeightNorm;

  uniform float uTime;
  uniform float uMorph;
  uniform float uIntroProgress;
  uniform float uAudioEnergy;
  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform float uDensity;
  uniform float uReducedMotion;
  uniform vec3 uCursorPos;
  uniform float uCursorStrength;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vLayer;
  varying float vCursorGlow;

  void main() {
    if (aRank > uDensity) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = aColor;
      vLayer = aLayer;
      vCursorGlow = 0.0;
      return;
    }

    float motionScale = mix(1.0, 0.25, uReducedMotion);

    // 1. Dual-state Morph (Tree <-> 3-Arm Galaxy)
    float m = uMorph * uMorph * (3.0 - 2.0 * uMorph);
    vec3 formedPos = mix(position, aChaosPos, m);

    float swirl = sin(m * 3.14159265) * (1.85 + 0.55 * sin(aPhase)) * motionScale;
    float cs = cos(swirl);
    float sn = sin(swirl);
    formedPos.xz = mat2(cs, -sn, sn, cs) * formedPos.xz;

    // 2. Cosmic Genesis Intro: Bottom-to-Top staggered spiral gravitational convergence
    float startDelay = aHeightNorm * 0.44;
    float localIntro = smoothstep(startDelay, startDelay + 0.56, uIntroProgress);
    float easedIntro = localIntro * localIntro * (3.0 - 2.0 * localIntro);

    vec3 pos = mix(aIntroPos, formedPos, easedIntro);
    float introLockFlash = 0.0;
    if (localIntro < 0.999) {
      float introSwirl = pow(max(0.0001, 1.0 - easedIntro), 1.55) * (4.6 + 1.15 * sin(aPhase)) * motionScale;
      float ics = cos(introSwirl);
      float isn = sin(introSwirl);
      pos.xz = mat2(ics, -isn, isn, ics) * pos.xz;
      // Luminous sculpting wave climbing from bottom skirt to apex
      float dl = (localIntro - 0.84) * 9.0;
      introLockFlash = exp(-(dl * dl)) * 0.55;
    }

    // 3. Gentle organic breeze & cosmic drift
    float driftAmp = mix(0.055, 0.26, max(m, 1.0 - easedIntro)) * motionScale;
    pos.x += sin(uTime * 0.72 + aPhase + pos.y * 0.35) * driftAmp;
    pos.y += cos(uTime * 0.58 + aPhase * 1.3) * driftAmp * 0.7;
    pos.z += sin(uTime * 0.65 + aPhase * 0.8 + pos.x * 0.28) * driftAmp;

    // 4. Interactive Magic Wand GPU Particle Repulsion Ripple
    vCursorGlow = 0.0;
    if (uCursorStrength > 0.01 && easedIntro > 0.7) {
      vec3 toParticle = pos - uCursorPos;
      float distC = length(toParticle);
      float radius = 3.1;
      if (distC < radius && distC > 0.001) {
        float rf = max(0.0, 1.0 - distC / radius);
        float falloff = rf * rf;
        vec3 pushDir = normalize(toParticle);
        pos += pushDir * (falloff * 1.15 * uCursorStrength * motionScale);
        vCursorGlow = falloff * uCursorStrength;
      }
    }

    // 5. Subtle radial music beat breathing
    float beatExpand = 1.0 + uAudioEnergy * (aLayer > 0.5 ? 0.065 : 0.025) * motionScale;
    pos.xz *= beatExpand;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Calm starlight twinkle (< 0.5 Hz, strictly compliant with flash safety)
    float twinkleFreq = aLayer > 1.5 ? 1.5 : (aLayer > 0.5 ? 1.05 : 0.75);
    float twinkle = 0.74 + 0.26 * sin(uTime * twinkleFreq * motionScale + aPhase);
    float audioBoost = 1.0 + uAudioEnergy * (aLayer > 0.5 ? 0.35 : 0.14);

    float depthScale = 235.0 / max(1.0, -mvPosition.z);
    float sizeBoost = 1.0 + vCursorGlow * 0.55 + introLockFlash * 0.4;
    gl_PointSize = clamp(aSize * uPointScale * uPixelRatio * depthScale * twinkle * audioBoost * sizeBoost, 1.5, 44.0);

    // Keep emerald foliage rich & deep while letting golden ribbons & sparkles glow cleanly
    float brightness = aLayer > 1.5 ? 1.15 : (aLayer > 0.5 ? 0.96 : 0.62);
    float baseAlpha = aLayer > 1.5 ? 0.84 : (aLayer > 0.5 ? 0.66 : 0.30);
    // Boost starlight visibility when dispersed in galaxy or initial deep-space intro cloud
    float dispersed = max(m, 1.0 - easedIntro);
    baseAlpha = mix(baseAlpha, min(0.88, baseAlpha * 1.6), dispersed);

    vec3 shimmerTint = mix(aColor, vec3(1.0, 0.94, 0.76), clamp(introLockFlash * 0.75 + vCursorGlow * 0.65, 0.0, 1.0));
    vColor = shimmerTint * (brightness + introLockFlash * 0.7 + vCursorGlow * 0.65) * (0.88 + 0.24 * twinkle + uAudioEnergy * 0.22);
    vAlpha = clamp(baseAlpha * (0.78 + 0.22 * twinkle) + introLockFlash * 0.25 + vCursorGlow * 0.3, 0.0, 0.95);
    vLayer = aLayer;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vLayer;
  varying float vCursorGlow;

  void main() {
    if (vAlpha <= 0.01) discard;

    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.48) discard;

    float core = exp(-dist * dist * 26.0);
    float halo = exp(-dist * dist * 8.5) * 0.38;
    float edgeMask = smoothstep(0.48, 0.22, dist);
    float alpha = clamp((core + halo) * edgeMask, 0.0, 1.0) * vAlpha;

    float hotMix = vLayer > 1.5 ? 0.58 : (vLayer > 0.5 ? 0.34 : 0.04);
    hotMix = clamp(hotMix + vCursorGlow * 0.45, 0.0, 0.85);
    vec3 highlight = mix(vColor, vec3(1.0, 0.98, 0.90), core * hotMix);
    gl_FragColor = vec4(highlight, alpha);
  }
`;

export class TreeParticleSystem {
  public readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly count: number;
  private readonly layers: Float32Array;
  private readonly colorIndices: Uint8Array;

  constructor(theme: ThemePreset, count = 42000) {
    this.count = count;
    const rand = createSeededRandom(20261225);

    const targetPositions = new Float32Array(count * 3);
    const chaosPositions = new Float32Array(count * 3);
    const introPositions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const ranks = new Float32Array(count);
    const heightNorms = new Float32Array(count);
    this.layers = new Float32Array(count);
    this.colorIndices = new Uint8Array(count);

    for (let i = 0; i < count; i++) {
      const p = rand();
      const layer: 0 | 1 | 2 = p < 0.70 ? 0 : p < 0.88 ? 1 : 2;
      this.layers[i] = layer;
      this.colorIndices[i] = Math.floor(rand() * 12);

      const treePos = sampleTreePosition(layer, rand, DEFAULT_TREE_CONFIG);
      const galaxyPos = sampleGalaxyPosition(rand);

      // Sculpted cosmic spiral funnel for dramatic 6.5s Genesis Intro convergence
      const introArm = i % 3;
      const introRadius = 9.5 + Math.pow(rand(), 0.72) * 16.5;
      const introAngle = (introArm / 3) * Math.PI * 2 + introRadius * 0.28 + (rand() - 0.5) * 1.3;
      const introY = (rand() - 0.48) * 19.5;

      const i3 = i * 3;
      targetPositions[i3] = treePos.x;
      targetPositions[i3 + 1] = treePos.y;
      targetPositions[i3 + 2] = treePos.z;

      chaosPositions[i3] = galaxyPos.x;
      chaosPositions[i3 + 1] = galaxyPos.y;
      chaosPositions[i3 + 2] = galaxyPos.z;

      introPositions[i3] = Math.cos(introAngle) * introRadius;
      introPositions[i3 + 1] = introY;
      introPositions[i3 + 2] = Math.sin(introAngle) * introRadius;

      heightNorms[i] = THREE.MathUtils.clamp(
        (treePos.y - DEFAULT_TREE_CONFIG.yBottom) / DEFAULT_TREE_CONFIG.height,
        0,
        1,
      );

      sizes[i] =
        layer === 0
          ? 0.075 + rand() * 0.085
          : layer === 1
            ? 0.11 + rand() * 0.09
            : 0.13 + rand() * 0.12;

      phases[i] = rand() * Math.PI * 2;
      ranks[i] = rand();
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(targetPositions, 3));
    this.geometry.setAttribute('aChaosPos', new THREE.BufferAttribute(chaosPositions, 3));
    this.geometry.setAttribute('aIntroPos', new THREE.BufferAttribute(introPositions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.geometry.setAttribute('aLayer', new THREE.BufferAttribute(this.layers, 1));
    this.geometry.setAttribute('aRank', new THREE.BufferAttribute(ranks, 1));
    this.geometry.setAttribute('aHeightNorm', new THREE.BufferAttribute(heightNorms, 1));

    this.applyTheme(theme);

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uIntroProgress: { value: 0 },
        uAudioEnergy: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uPointScale: { value: 1.0 },
        uDensity: { value: 1.0 },
        uReducedMotion: { value: 0.0 },
        uCursorPos: { value: new THREE.Vector3(0, 0, 999) },
        uCursorStrength: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  public applyTheme(theme: ThemePreset): void {
    const colorAttr = this.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const array = colorAttr.array as Float32Array;
    const foliage = theme.foliagePalette.map((hex) => new THREE.Color(hex));
    const ribbon = theme.ribbonPalette.map((hex) => new THREE.Color(hex));
    const sparkle = theme.sparklePalette.map((hex) => new THREE.Color(hex));

    for (let i = 0; i < this.count; i++) {
      const layer = this.layers[i];
      const idx = this.colorIndices[i];
      const c =
        layer === 0
          ? foliage[idx % foliage.length]
          : layer === 1
            ? ribbon[idx % ribbon.length]
            : sparkle[idx % sparkle.length];

      const i3 = i * 3;
      array[i3] = c.r;
      array[i3 + 1] = c.g;
      array[i3 + 2] = c.b;
    }

    colorAttr.needsUpdate = true;
  }

  public update(
    time: number,
    morph: number,
    introProgress: number,
    audioEnergy: number,
    reducedMotion: boolean,
    cursorLocalPos: THREE.Vector3,
    cursorStrength: number,
  ): void {
    const u = this.material.uniforms;
    u.uTime.value = time;
    u.uMorph.value = morph;
    u.uIntroProgress.value = introProgress;
    u.uAudioEnergy.value = audioEnergy;
    u.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
    u.uCursorPos.value.copy(cursorLocalPos);
    u.uCursorStrength.value = cursorStrength;
  }

  public setPixelRatio(ratio: number): void {
    this.material.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  public setPointScale(scale: number): void {
    this.material.uniforms.uPointScale.value = scale;
  }

  public setDensity(density: number): void {
    this.material.uniforms.uDensity.value = Math.max(0.15, Math.min(1.0, density));
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
