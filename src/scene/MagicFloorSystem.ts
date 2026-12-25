import * as THREE from 'three';
import { createSeededRandom, DEFAULT_TREE_CONFIG } from '../core/geometryMath';
import type { ThemePreset } from '../core/themes';

const FLOOR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLOOR_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uReveal;
  uniform float uShockwave;
  uniform float uAudioEnergy;
  uniform float uReducedMotion;
  uniform vec3 uAccent;
  uniform vec3 uSecondary;

  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 0.99) discard;

    float motion = mix(1.0, 0.2, uReducedMotion);
    float t = uTime * motion;
    float angle = atan(p.y, p.x);

    // Reveal mask expands smoothly from center during intro
    float revealEdge = smoothstep(uReveal * 1.15, max(0.0, uReveal * 1.15 - 0.35), r);
    float morphFade = 1.0 - smoothstep(0.0, 0.72, uMorph);
    float outerFade = smoothstep(0.98, 0.52, r);

    // Concentric delicate astrolabe rings (strictly square via multiplication, no pow on signed values)
    float d1 = (r - 0.34) * 58.0;
    float d2 = (r - 0.52) * 72.0;
    float d3 = (r - 0.72) * 52.0;
    float d4 = (r - 0.84) * 84.0;
    float ring1 = exp(-(d1 * d1)) * 0.55;
    float ring2 = exp(-(d2 * d2)) * 0.45;
    float ring3 = exp(-(d3 * d3)) * 0.38;
    float ring4 = exp(-(d4 * d4)) * 0.28;

    // Rotating 12-point compass runes & dashed arc ornaments
    float dashA = smoothstep(0.25, 0.85, sin(angle * 12.0 + t * 0.35));
    float dashB = smoothstep(0.35, 0.9, sin(angle * 24.0 - t * 0.22));
    float dtick = (r - 0.62) * 24.0;
    float ticks = exp(-(dtick * dtick)) * pow(max(0.0001, abs(cos(angle * 6.0 - t * 0.18))), 18.0) * 0.6;

    // Gentle expanding harmonic ripple waves
    float wavePhase = fract(r * 2.2 - t * 0.22);
    float dwave = (wavePhase - 0.15) * 14.0;
    float ripple = exp(-(dwave * dwave)) * (0.24 + uAudioEnergy * 0.42) * smoothstep(0.08, 0.25, r);

    // Dramatic Intro / Star-Ignition Shockwave Sweep
    float shock = 0.0;
    if (uShockwave > 0.001 && uShockwave < 0.999) {
      float shockR = uShockwave * 1.05;
      float dshock = (r - shockR) * 18.0;
      shock = exp(-(dshock * dshock)) * (1.0 - uShockwave) * 1.35;
    }

    // Center soft ice-mirror glow beneath the tree gifts
    float centerGlow = exp(-r * r * 6.5) * (0.26 + uAudioEnergy * 0.14);

    float pattern =
      ring1 * (0.7 + 0.3 * dashA) +
      ring2 * (0.55 + 0.45 * dashB) +
      ring3 * (0.65 + 0.35 * dashA) +
      ring4 +
      ticks +
      ripple +
      shock +
      centerGlow;

    vec3 col = mix(uSecondary, uAccent, clamp(ring1 + ring3 + ticks + shock + 0.45, 0.0, 1.0));
    col += vec3(1.0, 0.96, 0.84) * shock * 0.65;

    float alpha = clamp(pattern, 0.0, 0.88) * revealEdge * morphFade * outerFade;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const FIREFLY_VERTEX = /* glsl */ `
  attribute float aPhase;
  attribute float aRadius;
  attribute float aSpeed;
  attribute float aSize;

  uniform float uTime;
  uniform float uReveal;
  uniform float uAudioEnergy;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  varying float vAlpha;

  void main() {
    float motion = mix(1.0, 0.2, uReducedMotion);
    float t = uTime * motion;

    // Continuous rising helical path from magic floor up into starry night
    float cycle = fract(aPhase * 0.1591549 + t * aSpeed * 0.055);
    float y = -6.7 + cycle * 19.5;
    float swirlAngle = aPhase + cycle * 5.2 + t * 0.22;
    float radialExpand = aRadius * (0.85 + cycle * 0.65) + sin(t * 0.9 + aPhase) * 0.45;

    vec3 pos = vec3(
      cos(swirlAngle) * radialExpand,
      y,
      sin(swirlAngle) * radialExpand
    );

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float fadeInOut = smoothstep(0.0, 0.14, cycle) * (1.0 - smoothstep(0.72, 1.0, cycle));
    float pulse = 0.62 + 0.38 * sin(t * 1.9 + aPhase * 3.0);

    gl_PointSize = clamp(aSize * uPixelRatio * (240.0 / max(1.0, -mvPos.z)) * (0.9 + 0.25 * uAudioEnergy), 2.0, 26.0);
    vAlpha = fadeInOut * pulse * uReveal * 0.85;
  }
`;

const FIREFLY_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.48) discard;
    float core = exp(-d * d * 24.0);
    float halo = exp(-d * d * 7.0) * 0.45;
    vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), core * 0.65);
    gl_FragColor = vec4(col, clamp(core + halo, 0.0, 1.0) * vAlpha);
  }
`;

export class MagicFloorSystem {
  public readonly group = new THREE.Group();

  private readonly floorMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly fireflies: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(theme: ThemePreset, fireflyCount = 320) {
    // 1. Sacred Starlight Floor Astrolabe
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.ShaderMaterial({
      vertexShader: FLOOR_VERTEX,
      fragmentShader: FLOOR_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uReveal: { value: 0 },
        uShockwave: { value: 0 },
        uAudioEnergy: { value: 0 },
        uReducedMotion: { value: 0 },
        uAccent: { value: new THREE.Color(theme.cssAccent) },
        uSecondary: { value: new THREE.Color(theme.auroraColors[1]) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = DEFAULT_TREE_CONFIG.yBottom - 0.56;
    this.group.add(this.floorMesh);

    // 2. Rising Golden Fireflies / Wish Embers
    const rand = createSeededRandom(314159);
    const dummyPos = new Float32Array(fireflyCount * 3);
    const phases = new Float32Array(fireflyCount);
    const radii = new Float32Array(fireflyCount);
    const speeds = new Float32Array(fireflyCount);
    const sizes = new Float32Array(fireflyCount);

    for (let i = 0; i < fireflyCount; i++) {
      phases[i] = rand() * Math.PI * 2;
      radii[i] = 2.6 + rand() * 5.8;
      speeds[i] = 0.6 + rand() * 1.1;
      sizes[i] = 0.09 + rand() * 0.13;
    }

    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    ffGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    ffGeo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    ffGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    ffGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const ffMat = new THREE.ShaderMaterial({
      vertexShader: FIREFLY_VERTEX,
      fragmentShader: FIREFLY_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uAudioEnergy: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uReducedMotion: { value: 0 },
        uColor: { value: new THREE.Color(theme.emberColor) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.fireflies = new THREE.Points(ffGeo, ffMat);
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);
  }

  public applyTheme(theme: ThemePreset): void {
    this.floorMesh.material.uniforms.uAccent.value.set(theme.cssAccent);
    this.floorMesh.material.uniforms.uSecondary.value.set(theme.auroraColors[1]);
    this.fireflies.material.uniforms.uColor.value.set(theme.emberColor);
  }

  public setPixelRatio(ratio: number): void {
    this.fireflies.material.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  public update(
    time: number,
    morph: number,
    floorReveal: number,
    atmosphereReveal: number,
    shockwave: number,
    audioEnergy: number,
    reducedMotion: boolean,
  ): void {
    const rm = reducedMotion ? 1.0 : 0.0;
    const fu = this.floorMesh.material.uniforms;
    fu.uTime.value = time;
    fu.uMorph.value = morph;
    fu.uReveal.value = floorReveal;
    fu.uShockwave.value = shockwave;
    fu.uAudioEnergy.value = audioEnergy;
    fu.uReducedMotion.value = rm;

    const eu = this.fireflies.material.uniforms;
    eu.uTime.value = time;
    eu.uReveal.value = atmosphereReveal;
    eu.uAudioEnergy.value = audioEnergy;
    eu.uReducedMotion.value = rm;
  }

  public dispose(): void {
    this.floorMesh.geometry.dispose();
    this.floorMesh.material.dispose();
    this.fireflies.geometry.dispose();
    this.fireflies.material.dispose();
  }
}
