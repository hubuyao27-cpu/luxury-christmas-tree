import * as THREE from 'three';
import { createSeededRandom } from '../core/geometryMath';
import type { ThemePreset } from '../core/themes';

const AURORA_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const AURORA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uReducedMotion;
  uniform vec3 uSkyBottom;
  uniform vec3 uSkyTop;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  uniform vec3 uAuroraC;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      val += amp * noise(p);
      p = rot * p * 2.02 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elev = clamp(dir.y, -1.0, 1.0);

    // Deep midnight nocturnal sky base gradient
    vec3 sky = mix(uSkyBottom, uSkyTop, smoothstep(-0.22, 0.72, elev));

    // Ethereal silk-curtain Aurora Borealis ribbons across upper sky
    float motion = mix(1.0, 0.18, uReducedMotion);
    float t = uTime * 0.13 * motion;
    float az = atan(dir.z, dir.x);

    // Ribbon 1: graceful sweeping S-curve curtain with crisp bottom edge & silky upward drape
    float warp1 = fbm(vec2(az * 1.45 + t * 0.42, elev * 1.6 - t * 0.15));
    float baseH1 = 0.17 + 0.08 * sin(az * 2.2 + warp1 * 3.4 + t * 0.75);
    float dy1 = elev - baseH1;
    float drape1 = smoothstep(-0.025, 0.015, dy1) * exp(-max(0.0, dy1) * 10.5);
    float fineRays1 = 0.65 + 0.35 * sin(az * 54.0 + warp1 * 14.0 - t * 1.6);

    // Ribbon 2: higher violet/accent secondary silk arc
    float warp2 = fbm(vec2(az * 1.9 - t * 0.35 + 4.2, elev * 2.0 + t * 0.12));
    float baseH2 = 0.27 + 0.09 * cos(az * 2.8 - warp2 * 3.8 - t * 0.6);
    float dy2 = elev - baseH2;
    float drape2 = smoothstep(-0.02, 0.018, dy2) * exp(-max(0.0, dy2) * 11.5);
    float fineRays2 = 0.68 + 0.32 * sin(az * 72.0 - warp2 * 16.0 + t * 1.4);

    float horizonMask = smoothstep(0.03, 0.15, elev) * smoothstep(0.75, 0.36, elev);

    vec3 auroraCol = vec3(0.0);
    vec3 grad1 = mix(uAuroraA, uAuroraB, clamp(dy1 * 5.2, 0.0, 1.0));
    vec3 grad2 = mix(uAuroraB, uAuroraC, clamp(dy2 * 5.5 + 0.2, 0.0, 1.0));
    auroraCol += grad1 * drape1 * fineRays1 * 0.30;
    auroraCol += grad2 * drape2 * fineRays2 * 0.22;
    auroraCol *= horizonMask * uIntensity;

    // Subtle atmospheric horizon mist (avoid pow on negative base for ANGLE/D3D11 safety)
    float mDist = (elev - 0.02) * 7.0;
    float mist = exp(-(mDist * mDist)) * 0.07 * uIntensity;
    sky += auroraCol + uAuroraA * mist;

    gl_FragColor = vec4(sky, 1.0);
  }
`;

const STARFIELD_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float motion = mix(1.0, 0.2, uReducedMotion);
    float twinkle = 0.62 + 0.38 * sin(uTime * 0.9 * motion + aPhase);
    gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / max(1.0, -mvPos.z)) * (0.85 + 0.15 * twinkle), 1.0, 7.5);
    vColor = aColor;
    vAlpha = 0.45 + 0.45 * twinkle;
  }
`;

const STARFIELD_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.48) discard;
    float alpha = exp(-d * d * 24.0) * vAlpha;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

const METEOR_VERTEX = /* glsl */ `
  attribute float aProgress;
  varying float vProgress;
  void main() {
    vProgress = aProgress;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const METEOR_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vProgress;

  void main() {
    // vProgress: 1.0 at bright meteor head, 0.0 at fading tail
    float head = pow(max(0.0001, vProgress), 3.2);
    vec3 col = mix(uColor, vec3(1.0, 0.99, 0.95), head * 0.85);
    gl_FragColor = vec4(col, head * uOpacity * smoothstep(0.0, 0.05, vProgress));
  }
`;

interface MeteorSlot {
  line: THREE.Line<THREE.BufferGeometry, THREE.ShaderMaterial>;
  positions: Float32Array;
  origin: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  duration: number;
  cooldown: number;
  tailLength: number;
}

export class AuroraSkySystem {
  public readonly group = new THREE.Group();

  private readonly domeMesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly starsPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly meteors: MeteorSlot[] = [];
  private readonly rand = createSeededRandom(9001);
  private readonly meteorSegments = 18;

  constructor(theme: ThemePreset) {
    // 1. Procedural Aurora Sky Dome
    const domeGeo = new THREE.SphereGeometry(96, 48, 32);
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERTEX,
      fragmentShader: AURORA_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1.0 },
        uReducedMotion: { value: 0.0 },
        uSkyBottom: { value: new THREE.Color(theme.backgroundHex) },
        uSkyTop: { value: new THREE.Color(theme.fogHex).multiplyScalar(0.55) },
        uAuroraA: { value: new THREE.Color(theme.auroraColors[0]) },
        uAuroraB: { value: new THREE.Color(theme.auroraColors[1]) },
        uAuroraC: { value: new THREE.Color(theme.auroraColors[2]) },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.domeMesh = new THREE.Mesh(domeGeo, domeMat);
    this.group.add(this.domeMesh);

    // 2. Deep Space Starfield (2,800 pinpoint stars)
    const starCount = 2800;
    const starPos = new Float32Array(starCount * 3);
    const starSize = new Float32Array(starCount);
    const starPhase = new Float32Array(starCount);
    const starColor = new Float32Array(starCount * 3);
    const starTints = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#dbeafe'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#e0f2fe'),
    ];

    for (let i = 0; i < starCount; i++) {
      const u = this.rand();
      const v = this.rand();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 64 + this.rand() * 24;
      const i3 = i * 3;
      starPos[i3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i3 + 1] = r * Math.cos(phi);
      starPos[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      starSize[i] = 0.45 + Math.pow(this.rand(), 2.2) * 1.5;
      starPhase[i] = this.rand() * Math.PI * 2;

      const tint = starTints[i % starTints.length];
      starColor[i3] = tint.r;
      starColor[i3 + 1] = tint.g;
      starColor[i3 + 2] = tint.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColor, 3));

    const starMat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VERTEX,
      fragmentShader: STARFIELD_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uReducedMotion: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.starsPoints = new THREE.Points(starGeo, starMat);
    this.group.add(this.starsPoints);

    // 3. Shooting Meteors Pool (4 reusable streaking meteors)
    const progressAttr = new Float32Array(this.meteorSegments);
    for (let s = 0; s < this.meteorSegments; s++) {
      progressAttr[s] = s / (this.meteorSegments - 1);
    }

    for (let m = 0; m < 4; m++) {
      const positions = new Float32Array(this.meteorSegments * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aProgress', new THREE.BufferAttribute(progressAttr.slice(), 1));

      const mat = new THREE.ShaderMaterial({
        vertexShader: METEOR_VERTEX,
        fragmentShader: METEOR_FRAGMENT,
        uniforms: {
          uColor: { value: new THREE.Color(theme.starColor) },
          uOpacity: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });

      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      this.group.add(line);

      this.meteors.push({
        line,
        positions,
        origin: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        age: 0,
        duration: 1.0,
        cooldown: 1.2 + m * 2.4 + this.rand() * 2.0,
        tailLength: 9.0,
      });
    }
  }

  private spawnMeteor(slot: MeteorSlot): void {
    const angle = (this.rand() - 0.5) * Math.PI * 1.15 - Math.PI * 0.5;
    const dist = 48 + this.rand() * 14;
    const startY = 18 + this.rand() * 16;
    slot.origin.set(Math.cos(angle) * dist, startY, Math.sin(angle) * dist);

    const speed = 26 + this.rand() * 14;
    const dirX = (this.rand() > 0.5 ? 1 : -1) * (0.65 + this.rand() * 0.45);
    const dirY = -(0.32 + this.rand() * 0.35);
    const dirZ = (this.rand() - 0.5) * 0.4;
    slot.velocity.set(dirX, dirY, dirZ).normalize().multiplyScalar(speed);
    slot.age = 0;
    slot.duration = 0.85 + this.rand() * 0.55;
    slot.tailLength = 7.5 + this.rand() * 5.5;
  }

  public applyTheme(theme: ThemePreset): void {
    const u = this.domeMesh.material.uniforms;
    u.uSkyBottom.value.set(theme.backgroundHex);
    u.uSkyTop.value.set(theme.fogHex).multiplyScalar(0.55);
    u.uAuroraA.value.set(theme.auroraColors[0]);
    u.uAuroraB.value.set(theme.auroraColors[1]);
    u.uAuroraC.value.set(theme.auroraColors[2]);

    for (const m of this.meteors) {
      m.line.material.uniforms.uColor.value.set(theme.starColor);
    }
  }

  public setAuroraIntensity(intensity: number): void {
    this.domeMesh.material.uniforms.uIntensity.value = Math.max(0, Math.min(2, intensity));
  }

  public setPixelRatio(ratio: number): void {
    this.starsPoints.material.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  public update(time: number, dt: number, reducedMotion: boolean): void {
    const rm = reducedMotion ? 1.0 : 0.0;
    this.domeMesh.material.uniforms.uTime.value = time;
    this.domeMesh.material.uniforms.uReducedMotion.value = rm;

    this.starsPoints.material.uniforms.uTime.value = time;
    this.starsPoints.material.uniforms.uReducedMotion.value = rm;
    this.starsPoints.rotation.y = time * (reducedMotion ? 0.002 : 0.01);

    // Update shooting meteors
    for (const slot of this.meteors) {
      if (reducedMotion) {
        slot.line.material.uniforms.uOpacity.value = 0;
        continue;
      }

      if (slot.cooldown > 0) {
        slot.cooldown -= dt;
        slot.line.material.uniforms.uOpacity.value = 0;
        if (slot.cooldown <= 0) {
          this.spawnMeteor(slot);
        }
        continue;
      }

      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.line.material.uniforms.uOpacity.value = 0;
        slot.cooldown = 3.2 + this.rand() * 5.2;
        continue;
      }

      const life = slot.age / slot.duration;
      const fade = Math.sin(life * Math.PI);
      slot.line.material.uniforms.uOpacity.value = fade * 0.92;

      const headX = slot.origin.x + slot.velocity.x * slot.age;
      const headY = slot.origin.y + slot.velocity.y * slot.age;
      const headZ = slot.origin.z + slot.velocity.z * slot.age;

      const speedLen = slot.velocity.length();
      const nx = slot.velocity.x / speedLen;
      const ny = slot.velocity.y / speedLen;
      const nz = slot.velocity.z / speedLen;

      for (let s = 0; s < this.meteorSegments; s++) {
        const frac = s / (this.meteorSegments - 1); // 0 = tail, 1 = head
        const backDist = (1 - frac) * slot.tailLength;
        const idx = s * 3;
        slot.positions[idx] = headX - nx * backDist;
        slot.positions[idx + 1] = headY - ny * backDist;
        slot.positions[idx + 2] = headZ - nz * backDist;
      }
      (slot.line.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public dispose(): void {
    this.domeMesh.geometry.dispose();
    this.domeMesh.material.dispose();
    this.starsPoints.geometry.dispose();
    this.starsPoints.material.dispose();
    for (const m of this.meteors) {
      m.line.geometry.dispose();
      m.line.material.dispose();
    }
  }
}
