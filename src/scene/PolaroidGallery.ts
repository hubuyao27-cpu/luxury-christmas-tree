import * as THREE from 'three';
import {
  DEFAULT_TREE_CONFIG,
  generatePolaroidAnchors,
  type DualTransform,
} from '../core/geometryMath';

export interface PolaroidItem {
  id: string;
  caption: string;
  date: string;
  previewDataUrl: string;
  isBuiltIn: boolean;
  sourceImage?: HTMLImageElement;
  presetKind?: number;
}

interface PolaroidMeshRecord {
  item: PolaroidItem;
  group: THREE.Group;
  frontMesh: THREE.Mesh;
  texture: THREE.CanvasTexture;
  anchor: DualTransform;
}

const BUILTIN_MEMORIES: Array<{ caption: string; date: string; presetKind: number }> = [
  { caption: '冬夜星河 · Starry Eve', date: 'DEC 24', presetKind: 0 },
  { caption: '暖冬热可可 · Warm Cocoa', date: 'DEC 25', presetKind: 1 },
  { caption: '极光雪松 · Aurora Pines', date: 'WINTER', presetKind: 2 },
  { caption: '金色铃铛 · Golden Bells', date: 'XMAS', presetKind: 3 },
  { caption: '雪夜木屋 · Cozy Cabin', date: 'DEC 25', presetKind: 4 },
  { caption: '新年祈愿 · New Year Wish', date: '2027', presetKind: 5 },
];

function drawPresetArtwork(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const cx = x + w / 2;
  const cy = y + h / 2;

  if (kind === 0) {
    // Starry Emerald Night & Golden Crescent
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#041a15');
    g.addColorStop(0.6, '#0b3d2e');
    g.addColorStop(1, '#195c44');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Golden moon
    ctx.fillStyle = '#ffe596';
    ctx.beginPath();
    ctx.arc(x + w * 0.72, y + h * 0.28, w * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#07241c';
    ctx.beginPath();
    ctx.arc(x + w * 0.77, y + h * 0.25, w * 0.125, 0, Math.PI * 2);
    ctx.fill();

    // Silhouette pines
    ctx.fillStyle = '#03130f';
    for (let i = 0; i < 5; i++) {
      const px = x + w * (0.12 + i * 0.2);
      const ph = h * (0.28 + (i % 2) * 0.12);
      ctx.beginPath();
      ctx.moveTo(px, y + h - ph);
      ctx.lineTo(px - w * 0.14, y + h);
      ctx.lineTo(px + w * 0.14, y + h);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 1) {
    // Warm Cocoa & Candlelight Bokeh
    const g = ctx.createRadialGradient(cx, cy * 0.9, 10, cx, cy, w * 0.75);
    g.addColorStop(0, '#7c2d12');
    g.addColorStop(0.55, '#3b1012');
    g.addColorStop(1, '#180608');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Bokeh circles
    for (let i = 0; i < 16; i++) {
      const bx = x + ((i * 73) % 100) / 100 * w;
      const by = y + ((i * 41) % 70) / 100 * h;
      const br = 8 + (i % 5) * 7;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 214, 120, 0.24)' : 'rgba(255, 160, 100, 0.18)';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Minimalist cocoa mug
    ctx.fillStyle = '#e7c26f';
    ctx.fillRect(cx - 56, y + h * 0.56, 112, 94);
    ctx.strokeStyle = '#e7c26f';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx + 56, y + h * 0.68, 24, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    // Steam waves
    ctx.strokeStyle = 'rgba(255, 245, 224, 0.65)';
    ctx.lineWidth = 5;
    for (let s = -1; s <= 1; s++) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 28, y + h * 0.51);
      ctx.bezierCurveTo(
        cx + s * 28 - 14,
        y + h * 0.43,
        cx + s * 28 + 14,
        y + h * 0.37,
        cx + s * 28,
        y + h * 0.3,
      );
      ctx.stroke();
    }
  } else if (kind === 2) {
    // Aurora Borealis over Snow Ridge
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#040c24');
    g.addColorStop(0.55, '#0b2b4a');
    g.addColorStop(1, '#103b59');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    const ag = ctx.createLinearGradient(x, y + h * 0.15, x + w, y + h * 0.55);
    ag.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
    ag.addColorStop(0.35, 'rgba(52, 211, 153, 0.52)');
    ag.addColorStop(0.7, 'rgba(167, 139, 250, 0.48)');
    ag.addColorStop(1, 'rgba(56, 189, 248, 0.05)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.45);
    ctx.bezierCurveTo(x + w * 0.3, y + h * 0.12, x + w * 0.65, y + h * 0.52, x + w, y + h * 0.22);
    ctx.lineTo(x + w, y + h * 0.62);
    ctx.bezierCurveTo(x + w * 0.65, y + h * 0.72, x + w * 0.3, y + h * 0.35, x, y + h * 0.66);
    ctx.closePath();
    ctx.fill();

    // Snow hills
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.8);
    ctx.quadraticCurveTo(cx, y + h * 0.66, x + w, y + h * 0.84);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 3) {
    // Golden Ornament Emblem
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, w * 0.75);
    g.addColorStop(0, '#2a1f08');
    g.addColorStop(1, '#070a09');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Hanging thread
    ctx.strokeStyle = '#f5d27a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, y + h * 0.28);
    ctx.stroke();

    // Golden bauble
    const bg = ctx.createRadialGradient(cx - 28, cy - 18, 10, cx, cy + 16, 98);
    bg.addColorStop(0, '#fff4cc');
    bg.addColorStop(0.35, '#e7b952');
    bg.addColorStop(0.85, '#996b1d');
    bg.addColorStop(1, '#4f3309');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy + 20, 88, 0, Math.PI * 2);
    ctx.fill();

    // Decorative gold star inside bauble
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy + 20, 62, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 4) {
    // Cozy Alpine Cabin with Warm Glowing Window
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(0.65, '#1e293b');
    g.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Cabin body
    ctx.fillStyle = '#3f2214';
    ctx.fillRect(cx - 78, y + h * 0.56, 156, 110);
    // Snowy roof
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - 102, y + h * 0.58);
    ctx.lineTo(cx, y + h * 0.34);
    ctx.lineTo(cx + 102, y + h * 0.58);
    ctx.closePath();
    ctx.fill();

    // Glowing window
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(cx - 26, y + h * 0.65, 52, 46);
    ctx.shadowBlur = 0;
  } else {
    // Golden Fireworks & Wish Star
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#190a1e');
    g.addColorStop(0.55, '#2b102f');
    g.addColorStop(1, '#090d1a');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = '#ffd97d';
    ctx.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const len = i % 2 === 0 ? 105 : 64;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 18, cy - 16 + Math.sin(ang) * 18);
      ctx.lineTo(cx + Math.cos(ang) * len, cy - 16 + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff5d1';
    ctx.beginPath();
    ctx.arc(cx, cy - 16, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle snowfall dots across all preset cards
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  for (let i = 0; i < 24; i++) {
    const sx = x + ((i * 53 + kind * 19) % 100) / 100 * w;
    const sy = y + ((i * 37 + kind * 29) % 100) / 100 * h;
    const sr = 1.5 + (i % 3) * 1.1;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderPolaroidCanvas(
  caption: string,
  date: string,
  sourceImage?: HTMLImageElement,
  presetKind = 0,
): HTMLCanvasElement {
  const width = 512;
  const height = 620;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory Polaroid paper background
  const paper = ctx.createLinearGradient(0, 0, width, height);
  paper.addColorStop(0, '#fcfaf3');
  paper.addColorStop(1, '#efe8d8');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  // Subtle metallic gold border trim
  ctx.strokeStyle = 'rgba(196, 158, 86, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, width - 12, height - 12);

  // Photo viewport
  const pad = 34;
  const photoW = width - pad * 2;
  const photoH = 446;

  if (sourceImage) {
    // Center-crop cover fit
    const imgRatio = sourceImage.naturalWidth / Math.max(1, sourceImage.naturalHeight);
    const boxRatio = photoW / photoH;
    let sx = 0;
    let sy = 0;
    let sw = sourceImage.naturalWidth;
    let sh = sourceImage.naturalHeight;
    if (imgRatio > boxRatio) {
      sw = sourceImage.naturalHeight * boxRatio;
      sx = (sourceImage.naturalWidth - sw) / 2;
    } else {
      sh = sourceImage.naturalWidth / boxRatio;
      sy = (sourceImage.naturalHeight - sh) / 2;
    }
    ctx.drawImage(sourceImage, sx, sy, sw, sh, pad, pad, photoW, photoH);
  } else {
    drawPresetArtwork(ctx, pad, pad, photoW, photoH, presetKind);
  }

  // Crisp inner photo frame border
  ctx.strokeStyle = 'rgba(20, 20, 20, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, photoW, photoH);

  // Caption & date footer
  ctx.fillStyle = '#23201b';
  ctx.font = '600 28px Georgia, "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(caption.slice(0, 24), width / 2, pad + photoH + 54);

  ctx.fillStyle = '#8b7346';
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillText(date, width / 2, pad + photoH + 96);

  return canvas;
}

export class PolaroidGallery {
  public readonly group = new THREE.Group();
  private records: PolaroidMeshRecord[] = [];
  private hoveredId: string | null = null;
  private focusIndex = -1;
  private idCounter = 1;

  private readonly cardGeo = new THREE.PlaneGeometry(1.42, 1.72);
  private readonly backGeo = new THREE.PlaneGeometry(1.42, 1.72);
  private readonly backMat = new THREE.MeshStandardMaterial({
    color: 0xe9e1cf,
    roughness: 0.78,
    metalness: 0.05,
  });
  private readonly clipGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.18, 12);
  private readonly clipMat = new THREE.MeshStandardMaterial({
    color: 0xf0c96a,
    metalness: 0.9,
    roughness: 0.2,
  });

  private readonly tmpPos = new THREE.Vector3();

  constructor() {
    for (const preset of BUILTIN_MEMORIES) {
      this.createRecord({
        caption: preset.caption,
        date: preset.date,
        isBuiltIn: true,
        presetKind: preset.presetKind,
      });
    }
    this.relayout();
  }

  private createRecord(opts: {
    caption: string;
    date: string;
    isBuiltIn: boolean;
    sourceImage?: HTMLImageElement;
    presetKind?: number;
  }): PolaroidItem {
    const id = `polaroid-${this.idCounter++}`;
    const canvas = renderPolaroidCanvas(
      opts.caption,
      opts.date,
      opts.sourceImage,
      opts.presetKind ?? 0,
    );
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const frontMat = new THREE.MeshStandardMaterial({
      map: texture,
      color: 0xd8d2c5,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });

    const frontMesh = new THREE.Mesh(this.cardGeo, frontMat);
    frontMesh.userData.polaroidId = id;

    const backMesh = new THREE.Mesh(this.backGeo, this.backMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -0.012;
    backMesh.userData.polaroidId = id;

    const clipMesh = new THREE.Mesh(this.clipGeo, this.clipMat);
    clipMesh.position.set(0, 0.9, 0);

    const cardGroup = new THREE.Group();
    cardGroup.add(frontMesh, backMesh, clipMesh);
    this.group.add(cardGroup);

    const item: PolaroidItem = {
      id,
      caption: opts.caption,
      date: opts.date,
      previewDataUrl: canvas.toDataURL('image/png'),
      isBuiltIn: opts.isBuiltIn,
      sourceImage: opts.sourceImage,
      presetKind: opts.presetKind,
    };

    this.records.push({
      item,
      group: cardGroup,
      frontMesh,
      texture,
      anchor: {
        treePos: { x: 0, y: 0, z: 0 },
        galaxyPos: { x: 0, y: 0, z: 0 },
        treeYaw: 0,
        scale: 1,
        colorIndex: 0,
        phase: 0,
      },
    });

    return item;
  }

  public async addPhotosFromFiles(files: FileList | File[]): Promise<PolaroidItem[]> {
    const added: PolaroidItem[] = [];
    const list = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, 12);

    for (const file of list) {
      const img = await this.loadImageFile(file);
      if (!img) continue;
      const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 22) || '冬日记忆';
      const now = new Date();
      const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
      const item = this.createRecord({
        caption: baseName,
        date: dateStr,
        isBuiltIn: false,
        sourceImage: img,
      });
      added.push(item);
    }

    if (added.length > 0) {
      this.relayout();
    }
    return added;
  }

  private loadImageFile(file: File): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = String(reader.result);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  public updateCaption(id: string, caption: string): PolaroidItem | null {
    const rec = this.records.find((r) => r.item.id === id);
    if (!rec) return null;
    rec.item.caption = caption.trim() || rec.item.caption;

    const canvas = renderPolaroidCanvas(
      rec.item.caption,
      rec.item.date,
      rec.item.sourceImage,
      rec.item.presetKind ?? 0,
    );
    const nextTex = new THREE.CanvasTexture(canvas);
    nextTex.colorSpace = THREE.SRGBColorSpace;
    nextTex.anisotropy = 4;

    const mat = rec.frontMesh.material as THREE.MeshStandardMaterial;
    rec.texture.dispose();
    rec.texture = nextTex;
    mat.map = nextTex;
    mat.needsUpdate = true;

    rec.item.previewDataUrl = canvas.toDataURL('image/png');
    return rec.item;
  }

  public removePhoto(id: string): boolean {
    if (this.records.length <= 1) return false;
    const idx = this.records.findIndex((r) => r.item.id === id);
    if (idx === -1) return false;

    const [removed] = this.records.splice(idx, 1);
    this.group.remove(removed.group);
    removed.texture.dispose();
    (removed.frontMesh.material as THREE.Material).dispose();
    if (this.hoveredId === id) this.hoveredId = null;
    this.relayout();
    return true;
  }

  public getItems(): PolaroidItem[] {
    return this.records.map((r) => r.item);
  }

  public getItemById(id: string): PolaroidItem | null {
    return this.records.find((r) => r.item.id === id)?.item ?? null;
  }

  public getNextItem(): PolaroidItem | null {
    if (this.records.length === 0) return null;
    this.focusIndex = (this.focusIndex + 1) % this.records.length;
    return this.records[this.focusIndex].item;
  }

  public getWorldPosition(id: string, target = new THREE.Vector3()): THREE.Vector3 | null {
    const rec = this.records.find((r) => r.item.id === id);
    if (!rec) return null;
    return rec.group.getWorldPosition(target);
  }

  public setHovered(id: string | null): void {
    this.hoveredId = id;
  }

  public pick(ndc: THREE.Vector2, camera: THREE.Camera, raycaster: THREE.Raycaster): PolaroidItem | null {
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(this.group.children, true);
    for (const hit of hits) {
      const id = hit.object.userData.polaroidId as string | undefined;
      if (id) return this.getItemById(id);
    }
    return null;
  }

  private relayout(): void {
    const anchors = generatePolaroidAnchors(this.records.length, DEFAULT_TREE_CONFIG);
    for (let i = 0; i < this.records.length; i++) {
      this.records[i].anchor = anchors[i];
    }
  }

  public update(time: number, morph: number, ornamentReveal: number, reducedMotion: boolean): void {
    const m = morph * morph * (3 - 2 * morph);
    const motionScale = reducedMotion ? 0.2 : 1.0;

    for (let i = 0; i < this.records.length; i++) {
      const rec = this.records[i];
      const a = rec.anchor;
      const frac = i / Math.max(1, this.records.length);
      const localRev = THREE.MathUtils.smoothstep(ornamentReveal, frac * 0.4, frac * 0.4 + 0.58);

      this.tmpPos.set(
        THREE.MathUtils.lerp(a.treePos.x, a.galaxyPos.x, m),
        THREE.MathUtils.lerp(a.treePos.y, a.galaxyPos.y, m),
        THREE.MathUtils.lerp(a.treePos.z, a.galaxyPos.z, m),
      );

      if (localRev < 0.999) {
        const inv = 1 - localRev;
        this.tmpPos.x *= 1 + inv * 1.4;
        this.tmpPos.z *= 1 + inv * 1.4;
        this.tmpPos.y += inv * 1.8;
      }

      // Gentle float & hanging sway
      this.tmpPos.y += Math.sin(time * 0.9 + a.phase) * (0.06 + 0.22 * m) * motionScale;
      rec.group.position.copy(this.tmpPos);

      // Face outward in Tree mode and outward along exhibition ring in Galaxy mode
      const outwardYaw = Math.atan2(this.tmpPos.x, this.tmpPos.z);
      rec.group.rotation.y = outwardYaw + Math.sin(time * 0.55 + a.phase) * 0.08 * motionScale;
      rec.group.rotation.z = Math.sin(time * 0.72 + a.phase) * 0.06 * motionScale;
      rec.group.rotation.x = THREE.MathUtils.lerp(-0.12, 0.0, m);

      const isHovered = rec.item.id === this.hoveredId;
      const targetScale = (isHovered ? 1.24 : THREE.MathUtils.lerp(0.95, 1.15, m)) * localRev;
      rec.group.visible = localRev > 0.01;
      rec.group.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.18);
    }
  }

  public dispose(): void {
    for (const rec of this.records) {
      rec.texture.dispose();
      (rec.frontMesh.material as THREE.Material).dispose();
    }
    this.cardGeo.dispose();
    this.backGeo.dispose();
    this.backMat.dispose();
    this.clipGeo.dispose();
    this.clipMat.dispose();
  }
}
