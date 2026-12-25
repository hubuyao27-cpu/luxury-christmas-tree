import * as THREE from 'three';
import { createSeededRandom } from '../core/geometryMath';
import type { ThemePreset } from '../core/themes';

const SNOW_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aRank;

  uniform float uTime;
  uniform float uSpeedScale;
  uniform float uDensity;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  varying float vAlpha;

  void main() {
    if (aRank > uDensity) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      return;
    }

    float motionScale = mix(1.0, 0.2, uReducedMotion);
    vec3 pos = position;
    float heightSpan = 30.0;
    float fall = uTime * aSpeed * uSpeedScale * motionScale;
    pos.y = mod(pos.y - fall + 15.0, heightSpan) - 15.0;
    pos.x += sin(uTime * 0.45 * motionScale + aPhase) * 0.75;
    pos.z += cos(uTime * 0.38 * motionScale + aPhase * 1.2) * 0.75;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = 210.0 / max(1.0, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPixelRatio * depthScale, 1.5, 22.0);
    float edgeFade = smoothstep(-15.0, -11.0, pos.y) * (1.0 - smoothstep(11.0, 15.0, pos.y));
    vAlpha = 0.68 * edgeFade;
  }
`;

const SNOW_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.46) discard;
    float soft = pow(max(0.0001, smoothstep(0.46, 0.04, d)), 1.6);
    gl_FragColor = vec4(uColor, soft * vAlpha);
  }
`;

export class SnowSystem {
  public readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  constructor(theme: ThemePreset, count = 2400) {
    const rand = createSeededRandom(7777);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);
    const ranks = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (rand() - 0.5) * 42;
      positions[i3 + 1] = (rand() - 0.5) * 30;
      positions[i3 + 2] = (rand() - 0.5) * 42;
      sizes[i] = 0.065 + rand() * 0.11;
      speeds[i] = 0.55 + rand() * 1.15;
      phases[i] = rand() * Math.PI * 2;
      ranks[i] = rand();
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    this.geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.geometry.setAttribute('aRank', new THREE.BufferAttribute(ranks, 1));

    this.material = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERTEX,
      fragmentShader: SNOW_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uSpeedScale: { value: 1.0 },
        uDensity: { value: 0.78 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uReducedMotion: { value: 0.0 },
        uColor: { value: new THREE.Color(theme.snowColor) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  public applyTheme(theme: ThemePreset): void {
    this.material.uniforms.uColor.value.set(theme.snowColor);
  }

  public update(time: number, reducedMotion: boolean): void {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
  }

  public setSpeed(speed: number): void {
    this.material.uniforms.uSpeedScale.value = speed;
  }

  public setDensity(density: number): void {
    this.material.uniforms.uDensity.value = Math.max(0, Math.min(1, density));
  }

  public setPixelRatio(ratio: number): void {
    this.material.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
