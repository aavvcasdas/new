// 大肥鱼 · three.js 实时层：每个渲染帧把骨骼画进一张透明画布，当作角色纸片的贴图。
import * as THREE from 'three';
import { drawWhale, loadWhale, type Pose } from './rig';
import { blend, poseAt, secondsFromOldFrame } from './motion';

/** 画布覆盖的角色空间（单位同 rig.ts）：左右各 520，脚下留 40，头上留够起跳高度 */
export const BOX = { w: 1040, h: 1250, foot: 40, stand: 1035 };
const sm = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

export class WhaleLive {
  readonly w: number; readonly h: number; readonly tex: THREE.CanvasTexture;
  private g: CanvasRenderingContext2D; private sig = ''; private pending: Pose | null = null;
  private last: { name: string; clock: number; pose: Pose } | null = null;
  private from: { pose: Pose; clock: number } | null = null;
  /** scale：每个角色单位多少像素。0.8 ≈ 站姿 830px；1.25 是部件图的原始精度，大特写用 */
  constructor(private scale = 0.8, flipY = false, srgb = false) {
    const cv = document.createElement('canvas'); cv.width = this.w = Math.round(BOX.w * scale); cv.height = this.h = Math.round(BOX.h * scale);
    this.g = cv.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.flipY = flipY; this.tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.magFilter = THREE.LinearFilter; this.tex.anisotropy = 4;
  }
  /** 换动作时按骨骼过渡 0.14 秒。跳时间 / 倒放时直接切，不留残影 */
  ease(name: string, clock: number, pose: Pose, dur = 0.14): Pose {
    const l = this.last, d = l ? clock - l.clock : -1;
    if (!l || d < 0 || d > 0.25) this.from = null; else if (l.name !== name) this.from = { pose: l.pose, clock: l.clock };
    const out = this.from && clock - this.from.clock < dur ? blend(this.from.pose, pose, sm((clock - this.from.clock) / dur)) : pose;
    this.last = { name, clock, pose: out };
    return out;
  }
  /** 只登记姿势；真正画在 flush()，一帧里改几次也只画最后一次 */
  pose(p: Pose): this { this.pending = p; return this; }
  flush(): void {
    const p = this.pending; if (!p) return; this.pending = null;
    const sig = Object.values(p).map((v) => (typeof v === 'number' ? v.toFixed(4) : v)).join();
    if (sig === this.sig) return; this.sig = sig;
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.w, this.h);
    g.setTransform(this.scale, 0, 0, this.scale, this.w / 2, this.h - BOX.foot * this.scale);
    drawWhale(g, p); this.tex.needsUpdate = true;
  }
}
/** 旧素材格名 → 动作与秒数；不认识的返回 null */
export function fromSpriteKey(key: string, clock: number): { name: string; t: number; flip?: boolean } | null {
  const a = /^act_bigfish_([a-z]+)_(\d+)$/.exec(key); if (a) return { name: a[1], t: secondsFromOldFrame(a[1], Number(a[2])) };
  const w = /^walk_bigfish_(\d+)$/.exec(key); if (w) return { name: 'walk_side', t: secondsFromOldFrame('walk_side', Number(w[1])), flip: true };
  if (/^bigfish_(big_)?(idle|blink)$/.test(key)) return { name: 'idle', t: clock };
  if (/^bigfish_(big_)?wave$/.test(key)) return { name: 'wave', t: clock };
  if (/^bigfish_(big_)?point$/.test(key)) return { name: 'point', t: 0.75 + Math.max(0, clock) };
  return null;
}
export { poseAt, blend, drawWhale, loadWhale };
export type { Pose };
