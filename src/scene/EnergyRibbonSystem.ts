import * as THREE from 'three';
import { DEFAULT_TREE_CONFIG, treeOuterRadius } from '../core/geometryMath';
import type { ThemePreset } from '../core/themes';

const RIBBON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const RIBBON_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform float uMorph;
  uniform float uAudioEnergy;
  uniform float uReducedMotion;
  uniform float uPhaseOffset;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float morphFade = 1.0 - smoothstep(0.0, 0.45, uMorph);
    if (morphFade <= 0.01 || uReveal <= 0.005) discard;

    // Progressive bottom-to-top growth during Genesis Intro
    float revealMask = smoothstep(uReveal + 0.04, uReveal - 0.06, vUv.x);
    if (revealMask <= 0.01) discard;

    float motion = mix(1.0, 0.2, uReducedMotion);
    float t = uTime * motion;

    // Glowing head spark while climbing during intro
    float headSpark = 0.0;
    if (uReveal < 0.995) {
      float dh = (vUv.x - uReveal) * 28.0;
      headSpark = exp(-(dh * dh)) * 1.45;
    }

    // Dual travelling light streams flowing upward toward the star topper
    float stream1 = pow(max(0.0001, 0.5 + 0.5 * sin(vUv.x * 22.0 - t * 2.6 + uPhaseOffset)), 3.4);
    float stream2 = pow(max(0.0001, 0.5 + 0.5 * sin(vUv.x * 46.0 - t * 4.2 - uPhaseOffset * 1.5)), 5.0);
    float endTaper = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.91, vUv.x);

    // Soft silk edge glow via Fresnel-like normal dot product
    float centerCore = pow(max(0.0001, abs(dot(normalize(vNormal), normalize(vViewDir)))), 0.65);

    float intensity = (0.28 + stream1 * 0.62 + stream2 * 0.42 + uAudioEnergy * 0.35 + headSpark) * centerCore;
    vec3 col = mix(uColorA, uColorB, clamp(stream1 * 0.65 + vUv.x * 0.35, 0.0, 1.0));
    col += vec3(1.0, 0.98, 0.90) * (stream2 * 0.42 + headSpark * 0.7);

    float alpha = clamp(intensity, 0.0, 0.92) * endTaper * revealMask * morphFade;
    gl_FragColor = vec4(col, alpha);
  }
`;

function createSpiralRibbonGeometry(phaseOffset: number, turns: number, radiusPad: number): THREE.TubeGeometry {
  const sampleCount = 160;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const angle = phaseOffset + t * Math.PI * 2 * turns;
    const r = treeOuterRadius(t, DEFAULT_TREE_CONFIG) + radiusPad * (1 - t * 0.45);
    const y = DEFAULT_TREE_CONFIG.yBottom + 0.25 + t * (DEFAULT_TREE_CONFIG.height + 0.15);
    pts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 220, 0.058, 8, false);
}

export class EnergyRibbonSystem {
  public readonly group = new THREE.Group();
  private readonly meshes: Array<THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>> = [];

  constructor(theme: ThemePreset) {
    const configs = [
      { phaseOffset: 0, turns: 5.2, radiusPad: 0.34 },
      { phaseOffset: Math.PI, turns: 4.6, radiusPad: 0.44 },
    ];

    for (const cfg of configs) {
      const geo = createSpiralRibbonGeometry(cfg.phaseOffset, cfg.turns, cfg.radiusPad);
      const mat = new THREE.ShaderMaterial({
        vertexShader: RIBBON_VERTEX,
        fragmentShader: RIBBON_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uReveal: { value: 0 },
          uMorph: { value: 0 },
          uAudioEnergy: { value: 0 },
          uReducedMotion: { value: 0 },
          uPhaseOffset: { value: cfg.phaseOffset },
          uColorA: { value: new THREE.Color(theme.ribbonColor) },
          uColorB: { value: new THREE.Color(theme.starColor) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }

  public applyTheme(theme: ThemePreset): void {
    for (const mesh of this.meshes) {
      mesh.material.uniforms.uColorA.value.set(theme.ribbonColor);
      mesh.material.uniforms.uColorB.value.set(theme.starColor);
    }
  }

  public update(
    time: number,
    morph: number,
    ribbonReveal: number,
    audioEnergy: number,
    reducedMotion: boolean,
  ): void {
    const rm = reducedMotion ? 1.0 : 0.0;
    for (const mesh of this.meshes) {
      const u = mesh.material.uniforms;
      u.uTime.value = time;
      u.uMorph.value = morph;
      u.uReveal.value = ribbonReveal;
      u.uAudioEnergy.value = audioEnergy;
      u.uReducedMotion.value = rm;
    }
  }

  public dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
