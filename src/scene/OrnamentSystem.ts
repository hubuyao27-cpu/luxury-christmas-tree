import * as THREE from 'three';
import {
  DEFAULT_TREE_CONFIG,
  generateGiftAnchors,
  generateOrnamentAnchors,
  type DualTransform,
} from '../core/geometryMath';
import type { ThemePreset } from '../core/themes';

const STARBURST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Camera-facing billboard quad anchored at star center
    vec4 mvOrigin = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvOrigin.xy += position.xy;
    gl_Position = projectionMatrix * mvOrigin;
  }
`;

const STARBURST_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIgnition;
  uniform float uAudioEnergy;
  uniform float uReducedMotion;
  uniform vec3 uColor;

  varying vec2 vUv;

  void main() {
    if (uIgnition <= 0.005) discard;
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 0.99) discard;

    float motion = mix(1.0, 0.2, uReducedMotion);
    float t = uTime * motion;
    float ang = atan(p.y, p.x);

    // 4-point cinematic anamorphic cross flare
    float horizFlare = exp(-abs(p.y) * 42.0) * exp(-abs(p.x) * 2.1) * 0.68;
    float vertFlare = exp(-abs(p.x) * 42.0) * exp(-abs(p.y) * 3.2) * 0.48;

    // Slowly rotating 8-ray delicate volumetric god-ray spokes
    float raysA = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 8.0 + t * 0.45)), 14.0) * exp(-r * 3.0) * 0.44;
    float raysB = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 12.0 - t * 0.32)), 18.0) * exp(-r * 3.8) * 0.26;

    // Controlled radiant center halo so the 5-pointed 3D star silhouette stays razor sharp
    float core = exp(-r * r * 20.0) * 0.42;
    float halo = exp(-r * r * 4.5) * 0.22;

    float edgeFade = smoothstep(0.98, 0.42, r);
    float energy = (core + halo + horizFlare + vertFlare + raysA + raysB) * edgeFade;

    // Extra ignition flash burst right when star wakes up
    float ignitionBoost = 1.0 + sin(uIgnition * 3.14159) * 0.65 + uAudioEnergy * 0.32;
    vec3 col = mix(uColor, vec3(1.0, 0.98, 0.88), clamp(core + horizFlare * 0.45, 0.0, 1.0));
    float alpha = clamp(energy * ignitionBoost * uIgnition, 0.0, 0.82);

    gl_FragColor = vec4(col, alpha);
  }
`;

const SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    if (uProgress <= 0.005 || uProgress >= 0.995) discard;
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 0.99) discard;

    float ringRadius = uProgress * 0.96;
    float dr1 = (r - ringRadius) * 26.0;
    float dr2 = (r - ringRadius * 0.78) * 32.0;
    float ring = exp(-(dr1 * dr1));
    float innerWave = exp(-(dr2 * dr2)) * 0.45;
    float fade = pow(max(0.0001, 1.0 - uProgress), 1.4) * smoothstep(0.99, 0.78, r);

    vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), ring * 0.7);
    float alpha = (ring + innerWave) * fade * 0.92;
    if (alpha <= 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

function createStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  const outerR = 0.88;
  const innerR = 0.37;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

export class OrnamentSystem {
  public readonly group = new THREE.Group();

  private readonly baubleAnchors: DualTransform[];
  private readonly giftAnchors: DualTransform[];
  private readonly baubles: THREE.InstancedMesh;
  private readonly gifts: THREE.InstancedMesh;
  private readonly giftRibbonsX: THREE.InstancedMesh;
  private readonly giftRibbonsZ: THREE.InstancedMesh;

  private readonly starGroup = new THREE.Group();
  private readonly starMesh: THREE.Mesh;
  private readonly starMaterial: THREE.MeshStandardMaterial;
  private readonly starburstMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly shockwaveMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly starLight: THREE.PointLight;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpPos = new THREE.Vector3();

  constructor(theme: ThemePreset) {
    this.baubleAnchors = generateOrnamentAnchors(136, 2026, DEFAULT_TREE_CONFIG);
    this.giftAnchors = generateGiftAnchors(26, 1225, DEFAULT_TREE_CONFIG);

    // 1. Metallic luxury baubles (InstancedMesh)
    const baubleGeo = new THREE.SphereGeometry(0.21, 20, 20);
    const baubleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.88,
      roughness: 0.16,
      envMapIntensity: 1.55,
    });
    this.baubles = new THREE.InstancedMesh(baubleGeo, baubleMat, this.baubleAnchors.length);
    this.baubles.frustumCulled = false;
    this.group.add(this.baubles);

    // 2. Wrapped gift boxes at the base (InstancedMesh + crossed gold ribbons)
    const giftGeo = new THREE.BoxGeometry(0.76, 0.64, 0.76);
    const giftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.25,
      roughness: 0.42,
      envMapIntensity: 1.0,
    });
    this.gifts = new THREE.InstancedMesh(giftGeo, giftMat, this.giftAnchors.length);
    this.gifts.frustumCulled = false;
    this.group.add(this.gifts);

    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xf4cf73,
      metalness: 0.86,
      roughness: 0.2,
      emissive: 0x523708,
      emissiveIntensity: 0.35,
    });
    const ribbonGeoX = new THREE.BoxGeometry(0.79, 0.67, 0.14);
    const ribbonGeoZ = new THREE.BoxGeometry(0.14, 0.67, 0.79);
    this.giftRibbonsX = new THREE.InstancedMesh(ribbonGeoX, ribbonMat, this.giftAnchors.length);
    this.giftRibbonsZ = new THREE.InstancedMesh(ribbonGeoZ, ribbonMat, this.giftAnchors.length);
    this.giftRibbonsX.frustumCulled = false;
    this.giftRibbonsZ.frustumCulled = false;
    this.group.add(this.giftRibbonsX, this.giftRibbonsZ);

    // 3. Beveled 3D Star Topper + Volumetric Cross-Flare + 3D Shockwave Ring
    const starGeo = createStarGeometry();
    this.starMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.starColor),
      emissive: new THREE.Color(theme.starEmissive),
      emissiveIntensity: 1.45,
      metalness: 0.82,
      roughness: 0.14,
    });
    this.starMesh = new THREE.Mesh(starGeo, this.starMaterial);
    this.starGroup.add(this.starMesh);

    const flareGeo = new THREE.PlaneGeometry(7.0, 7.0);
    const flareMat = new THREE.ShaderMaterial({
      vertexShader: STARBURST_VERTEX,
      fragmentShader: STARBURST_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uIgnition: { value: 0 },
        uAudioEnergy: { value: 0 },
        uReducedMotion: { value: 0 },
        uColor: { value: new THREE.Color(theme.starColor) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starburstMesh = new THREE.Mesh(flareGeo, flareMat);
    this.starburstMesh.frustumCulled = false;
    this.starGroup.add(this.starburstMesh);

    const shockGeo = new THREE.PlaneGeometry(34, 34);
    const shockMat = new THREE.ShaderMaterial({
      vertexShader: SHOCKWAVE_VERTEX,
      fragmentShader: SHOCKWAVE_FRAGMENT,
      uniforms: {
        uProgress: { value: 0 },
        uColor: { value: new THREE.Color(theme.starColor) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.shockwaveMesh = new THREE.Mesh(shockGeo, shockMat);
    this.shockwaveMesh.rotation.x = Math.PI * 0.44;
    this.shockwaveMesh.frustumCulled = false;
    this.starGroup.add(this.shockwaveMesh);

    this.starLight = new THREE.PointLight(new THREE.Color(theme.starEmissive), 5.5, 24, 1.5);
    this.starGroup.add(this.starLight);
    this.starGroup.position.set(0, DEFAULT_TREE_CONFIG.yBottom + DEFAULT_TREE_CONFIG.height + 0.55, 0);
    this.group.add(this.starGroup);

    this.applyTheme(theme);
    this.update(0, 0, 1, 1, 0, 0, false);
  }

  public applyTheme(theme: ThemePreset): void {
    const baublePalette = theme.baubleColors.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < this.baubleAnchors.length; i++) {
      this.baubles.setColorAt(i, baublePalette[this.baubleAnchors[i].colorIndex % baublePalette.length]);
    }
    if (this.baubles.instanceColor) this.baubles.instanceColor.needsUpdate = true;

    const giftPalette = theme.giftColors.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < this.giftAnchors.length; i++) {
      this.gifts.setColorAt(i, giftPalette[this.giftAnchors[i].colorIndex % giftPalette.length]);
    }
    if (this.gifts.instanceColor) this.gifts.instanceColor.needsUpdate = true;

    this.starMaterial.color.set(theme.starColor);
    this.starMaterial.emissive.set(theme.starEmissive);
    this.starburstMesh.material.uniforms.uColor.value.set(theme.starColor);
    this.shockwaveMesh.material.uniforms.uColor.value.set(theme.starColor);
    this.starLight.color.set(theme.starEmissive);
  }

  public update(
    time: number,
    morph: number,
    ornamentReveal: number,
    starIgnition: number,
    shockwave: number,
    audioEnergy: number,
    reducedMotion: boolean,
  ): void {
    const m = morph * morph * (3 - 2 * morph);
    const motionScale = reducedMotion ? 0.2 : 1.0;
    const swirlBase = Math.sin(m * Math.PI) * 1.65 * motionScale;

    // Update baubles with staggered bottom-to-top fly-in during intro
    for (let i = 0; i < this.baubleAnchors.length; i++) {
      const a = this.baubleAnchors[i];
      const hNorm = THREE.MathUtils.clamp(
        (a.treePos.y - DEFAULT_TREE_CONFIG.yBottom) / DEFAULT_TREE_CONFIG.height,
        0,
        1,
      );
      const localRev = THREE.MathUtils.smoothstep(ornamentReveal, hNorm * 0.45, hNorm * 0.45 + 0.55);

      this.tmpPos.set(
        THREE.MathUtils.lerp(a.treePos.x, a.galaxyPos.x, m),
        THREE.MathUtils.lerp(a.treePos.y, a.galaxyPos.y, m),
        THREE.MathUtils.lerp(a.treePos.z, a.galaxyPos.z, m),
      );

      // Fly inward from an outer halo ring during intro
      if (localRev < 0.999) {
        const inv = 1 - localRev;
        const radialBoost = 1 + inv * 1.65;
        const ang = inv * 2.4 * motionScale;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        const rx = this.tmpPos.x * radialBoost;
        const rz = this.tmpPos.z * radialBoost;
        this.tmpPos.x = rx * cs - rz * sn;
        this.tmpPos.z = rx * sn + rz * cs;
        this.tmpPos.y += inv * 2.2;
      }

      if (swirlBase > 0.001) {
        const ang = swirlBase + Math.sin(a.phase) * 0.4 * Math.sin(m * Math.PI);
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        const nx = this.tmpPos.x * cs - this.tmpPos.z * sn;
        const nz = this.tmpPos.x * sn + this.tmpPos.z * cs;
        this.tmpPos.x = nx;
        this.tmpPos.z = nz;
      }
      this.tmpPos.y += Math.sin(time * 1.1 + a.phase) * (0.04 + 0.22 * m) * motionScale;

      const s = a.scale * localRev * (1 + audioEnergy * 0.16 * motionScale);
      this.dummy.position.copy(this.tmpPos);
      this.dummy.rotation.set(time * 0.25 * m, a.treeYaw + time * 0.35 * motionScale, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.baubles.setMatrixAt(i, this.dummy.matrix);
    }
    this.baubles.instanceMatrix.needsUpdate = true;

    // Update gifts + crossed ribbons
    const giftReveal = THREE.MathUtils.smoothstep(ornamentReveal, 0.0, 0.52);
    for (let i = 0; i < this.giftAnchors.length; i++) {
      const g = this.giftAnchors[i];
      this.tmpPos.set(
        THREE.MathUtils.lerp(g.treePos.x, g.galaxyPos.x, m),
        THREE.MathUtils.lerp(g.treePos.y, g.galaxyPos.y, m),
        THREE.MathUtils.lerp(g.treePos.z, g.galaxyPos.z, m),
      );
      if (giftReveal < 0.999) {
        const inv = 1 - giftReveal;
        this.tmpPos.x *= 1 + inv * 0.9;
        this.tmpPos.z *= 1 + inv * 0.9;
        this.tmpPos.y -= inv * 1.4;
      }
      this.tmpPos.y += Math.sin(time * 0.8 + g.phase) * 0.32 * m * motionScale;

      this.dummy.position.copy(this.tmpPos);
      this.dummy.rotation.set(
        Math.sin(time * 0.4 + g.phase) * 0.45 * m * motionScale,
        g.treeYaw + time * 0.35 * m * motionScale,
        Math.cos(time * 0.35 + g.phase) * 0.35 * m * motionScale,
      );
      this.dummy.scale.setScalar(g.scale * giftReveal * (1 + audioEnergy * 0.08 * motionScale));
      this.dummy.updateMatrix();
      this.gifts.setMatrixAt(i, this.dummy.matrix);
      this.giftRibbonsX.setMatrixAt(i, this.dummy.matrix);
      this.giftRibbonsZ.setMatrixAt(i, this.dummy.matrix);
    }
    this.gifts.instanceMatrix.needsUpdate = true;
    this.giftRibbonsX.instanceMatrix.needsUpdate = true;
    this.giftRibbonsZ.instanceMatrix.needsUpdate = true;

    // Update Star Topper, Volumetric Cross-Flare, and 3D Shockwave Ring
    const apexY = DEFAULT_TREE_CONFIG.yBottom + DEFAULT_TREE_CONFIG.height + 0.58;
    this.starGroup.position.y = THREE.MathUtils.lerp(apexY, 0.3, m);
    this.starMesh.rotation.y = time * 0.65 * motionScale;

    const starPop = starIgnition < 1 ? starIgnition * (1 + Math.sin(starIgnition * Math.PI) * 0.35) : 1;
    const starPulse = (1.0 + Math.sin(time * 1.8 * motionScale) * 0.06 + audioEnergy * 0.24) * starPop;
    this.starMesh.scale.setScalar(Math.max(0.0001, starPulse * (1 + m * 0.25)));
    this.starMesh.visible = starIgnition > 0.01;
    this.starMaterial.emissiveIntensity = 1.18 + Math.sin(starIgnition * Math.PI) * 1.1 + audioEnergy * 0.45;

    const fu = this.starburstMesh.material.uniforms;
    fu.uTime.value = time;
    fu.uIgnition.value = starIgnition;
    fu.uAudioEnergy.value = audioEnergy;
    fu.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
    const flareScale = 1.0 + m * 0.42 + audioEnergy * 0.25;
    this.starburstMesh.scale.setScalar(flareScale);

    this.shockwaveMesh.material.uniforms.uProgress.value = shockwave;
    this.shockwaveMesh.visible = shockwave > 0.005 && shockwave < 0.995;

    this.starLight.intensity = (5.0 + audioEnergy * 4.0 + m * 2.5) * starIgnition;
  }

  public dispose(): void {
    this.baubles.geometry.dispose();
    (this.baubles.material as THREE.Material).dispose();
    this.gifts.geometry.dispose();
    (this.gifts.material as THREE.Material).dispose();
    this.giftRibbonsX.geometry.dispose();
    this.giftRibbonsZ.geometry.dispose();
    (this.giftRibbonsX.material as THREE.Material).dispose();
    this.starMesh.geometry.dispose();
    this.starMaterial.dispose();
    this.starburstMesh.geometry.dispose();
    this.starburstMesh.material.dispose();
    this.shockwaveMesh.geometry.dispose();
    this.shockwaveMesh.material.dispose();
  }
}
