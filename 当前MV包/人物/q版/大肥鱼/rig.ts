// 大肥鱼 · 分层骨骼人物。外形逐层取自 Q 版三视图（正 / 侧 / 背），不是重新画的；动作由骨骼和弹簧驱动。
// 对外坐标：脚底中点为 (0,0)，y 向下，呆毛顶约 y=-1035。L/R 一律指画面左右。
import { SPRITES } from './sprites';
import frontUrl from './front.webp';
import sideUrl from './side.webp';
import backUrl from './back.webp';

export type View = 'front' | 'side' | 'back';
export type Eye = 'open' | 'happy' | 'shut' | 'squeeze' | 'wide' | 'sad' | 'smug';
export type Mouth = 'smile' | 'open' | 'cat' | 'o' | 'wavy' | 'frown' | 'chew' | 'flat';
export type Hand = 'mitt' | 'open' | 'palm' | 'fist';
export type G = CanvasRenderingContext2D;

export interface Pose {
  view: View; flip: number;
  x: number; y: number; sx: number; sy: number; lean: number;
  hipX: number; hipY: number; torso: number;
  head: number; headX: number; headY: number; yaw: number; pitch: number;
  /** 手臂：s 肩角（0 垂下，正=向外/侧视向前），e 肘弯，k 前缩比例，z 层（-1 身后 0 身侧 1 最前） */
  aLs: number; aLe: number; aLk: number; aLz: number; aLh: Hand;
  aRs: number; aRe: number; aRk: number; aRz: number; aRh: Hand;
  fLx: number; fLy: number; fLr: number; fRx: number; fRy: number; fRr: number;
  eye: Eye; blink: number; gx: number; gy: number; mouth: Mouth; mo: number; brow: number; blush: number;
  tear: number; sweat: number; gloom: number; bowl: number; spoon: number;
  rice: number;
  // 以下为随动量，由弹簧解算自动填写
  hair: number; hair2: number; hairY: number; ahoge: number; ear: number;
  skirt: number; flare: number; tail: number; tail2: number; phase: number;
}
/** 站姿：每个部件都在参考图原位 */
export const REST: Pose = {
  view: 'front', flip: 0, x: 0, y: 0, sx: 1, sy: 1, lean: 0, hipX: 0, hipY: 0, torso: 0,
  head: 0, headX: 0, headY: 0, yaw: 0, pitch: 0,
  aLs: 0.7, aLe: 0, aLk: 1, aLz: 0, aLh: 'mitt', aRs: 0.7, aRe: 0, aRk: 1, aRz: 0, aRh: 'mitt',
  fLx: 0, fLy: 0, fLr: 0, fRx: 0, fRy: 0, fRr: 0,
  eye: 'open', blink: 0, gx: 0, gy: 0, mouth: 'open', mo: 1, brow: 0, blush: 0.75,
  tear: 0, sweat: 0, gloom: 0, bowl: 0, spoon: 0, rice: 0,
  hair: 0, hair2: 0, hairY: 0, ahoge: 0, ear: 0, skirt: 0, flare: 0, tail: 0, tail2: 0, phase: 0,
};

type P = [number, number];
/** 图集的一档：b 位图，f 相对原尺寸的比例 */
interface Img { b: CanvasImageSource; f: number }
type Rect = [number, number, number, number, number, number]; // 图集 x y w h，原图偏移 ox oy
const TAU = Math.PI * 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (x: number) => { const k = cl(x); return k * k * (3 - 2 * k); };
/** 每个角色单位对应多少原图像素 */
const U = 1296 / 1035;
const ART = { front: { x: 470, y: 1318 }, side: { x: 282, y: 1318 }, back: { x: 474, y: 1318 } };

/** 每个视角三档：原尺寸、1/2、1/4。画得小时用小档，清晰又快，不依赖浏览器的缩小算法 */
const IMG: Partial<Record<View, Img[]>> = {};
let SHADE: Img[] = []; // 侧面远侧手脚用的压暗版
let pending: Promise<void> | null = null;
export const whaleReady = () => !!(IMG.front && IMG.side && IMG.back);
function levels(src: HTMLImageElement | HTMLCanvasElement, w: number, h: number): Promise<Img[]> {
  const out: { b: HTMLCanvasElement; f: number }[] = [];
  for (const f of [1, 0.5, 0.25]) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w * f); c.height = Math.ceil(h * f);
    const g = c.getContext('2d')!, p = out[out.length - 1]; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (p) g.drawImage(p.b, 0, 0, w * p.f, h * p.f, 0, 0, w * f, h * f); else g.drawImage(src, 0, 0);
    out.push({ b: c, f });
  }
  // 位图不会再变，画起来比画布快；老浏览器直接用画布
  return Promise.all(out.map(async (l) => { if (typeof createImageBitmap === 'function') { try { return { b: await createImageBitmap(l.b), f: l.f }; } catch { /* 用画布 */ } } return l; }));
}
/** 载入三张部件图。第一次绘制之前必须等它完成 */
export function loadWhale(): Promise<void> {
  if (pending) return pending;
  const load = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(new Error('大肥鱼部件图载入失败')); m.src = url; });
  pending = (async () => {
    const [f, s, b] = await Promise.all([load(frontUrl), load(sideUrl), load(backUrl)]);
    const c = document.createElement('canvas'); c.width = s.naturalWidth; c.height = s.naturalHeight;
    const g = c.getContext('2d')!; g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(52,54,120,.16)'; g.fillRect(0, 0, c.width, c.height);
    SHADE = await levels(c, c.width, c.height);
    const [F, S, B] = await Promise.all([f, s, b].map((m) => levels(m, m.naturalWidth, m.naturalHeight)));
    IMG.front = F; IMG.side = S; IMG.back = B;
  })();
  pending.catch(() => { pending = null; });
  return pending;
}
const pick = (g: G, l: Img[]): Img => { const m = g.getTransform(), k = Math.hypot(m.a, m.b); return l[k > 0.6 ? 0 : k > 0.3 ? 1 : 2]; };

// ───────── 部件绘制 ─────────
class Sheet {
  /** 横条互压的原图像素数：缩得越小压得越多，保证压住至少 1.5 个屏幕像素 */
  readonly ov: number;
  constructor(private g: G, readonly v: View, private img: Img) { const m = g.getTransform(); this.ov = cl(Math.ceil(1.6 / (Math.hypot(m.a, m.b) || 1)), 2, 12); }
  r(n: string): Rect { return (SPRITES[this.v].s as unknown as Record<string, Rect>)[n]; }
  put(n: string, dx = 0, dy = 0) { const [x, y, w, h, ox, oy] = this.r(n), { b, f } = this.img; this.g.drawImage(b, x * f, y * f, w * f, h * f, ox + dx, oy + dy, w, h); }
  /** 按横条变形：y0 以上不动，以下由 fn(原图 y) 给出横移 dx、横向缩放 sx、竖移 dy。相邻横条互压，不露缝 */
  warp(n: string, y0: number, cx: number, fn: (y: number) => { dx: number; sx?: number; dy?: number }, dx = 0, dy = 0, step = 11) {
    const [x, y, w, h, ox, oy] = this.r(n), g = this.g, { b, f } = this.img, a = cl(Math.round(y0 - oy), 0, h);
    if (a > 0) { const aa = Math.min(h, a + this.ov); g.drawImage(b, x * f, y * f, w * f, aa * f, ox + dx, oy + dy, w, aa); }
    for (let i = a; i < h; i += step) {
      const hh = Math.min(step, h - i), ex = Math.min(this.ov, h - i - hh), q = fn(oy + i + hh / 2), s = q.sx ?? 1, t0 = oy + i + (fn(oy + i).dy ?? 0), t1 = oy + i + hh + (fn(oy + i + hh).dy ?? 0);
      g.drawImage(b, x * f, (y + i) * f, w * f, (hh + ex) * f, cx + (ox - cx) * s + q.dx + dx, t0 + dy, w * s, t1 - t0 + ex);
    }
  }
  spin(n: string, px: number, py: number, a: number, dx = 0, dy = 0, shear = 0) { const g = this.g; g.save(); g.translate(px + dx, py + dy); g.rotate(a); if (shear) g.transform(1, 0, shear, 1, 0, 0); g.translate(-px, -py); this.put(n); g.restore(); }
}
/** 手臂贴图已转成竖直，肩关节在 (110,26)。沿骨骼曲线一段段摆放，肘部自然弯 */
const ARM = { px: 110, py: 26, len: 268 };
const armTh = (y: number, s: number, e: number) => s + e * sm((y / ARM.len - 0.26) / 0.4);
function armPath(s: number, e: number, k: number, y1: number): [number, number, number] { let x = 0, y = 0; for (let i = 0; i < y1; i += 6) { const th = armTh(i + 3, s, e), d = Math.min(6, y1 - i) * k; x += Math.sin(th) * d; y += Math.cos(th) * d; } return [x, y, armTh(y1, s, e)]; }
/** dir：-1 向画面左为正，1 向画面右为正；t0..t1 只画其中一段（用于前臂盖在脸前、肩仍在荷叶边下） */
function arm(g: G, S: Sheet, img: Img, n: string, X: number, Y: number, dir: number, s: number, e: number, k: number, t0 = 0, t1 = 1) {
  const [x, y, w, h, ox, oy] = S.r(n), top = oy - ARM.py, N = Math.abs(e) > 0.35 ? 6 : 13, bend = Math.min(1.6, Math.abs(e) * 0.75);
  let px = 0, py = 0; const L = h + top;
  for (let i = Math.min(0, top); i < L; i += N) {
    const th = armTh(Math.max(0, i + N / 2), s, e), d = N * k;
    if (i >= t0 * ARM.len - (t0 ? 0 : 99) && i < t1 * ARM.len + (t1 >= 1 ? 99 : 0)) {
      const sy = i - top, hh = Math.min(N, h - sy); if (sy >= 0 && hh > 0) {
        const ov = Math.min(h - sy - hh, S.ov + bend * 4 * Math.sin(Math.PI * cl((i / ARM.len - 0.2) / 0.55)));
        const bx = i < 0 ? Math.sin(s) * i : px, by = i < 0 ? Math.cos(s) * i : py;
        g.save(); g.translate(X + dir * bx, Y + by); g.rotate(-dir * th); g.drawImage(img.b, x * img.f, (y + sy) * img.f, w * img.f, (hh + ov) * img.f, ox - ARM.px, -0.3, w, (hh + ov) * k + 0.6); g.restore();
      }
    }
    if (i >= 0) { px += Math.sin(th) * d; py += Math.cos(th) * d; }
  }
}
const about = (g: G, px: number, py: number, a: number, dx: number, dy: number, fn: () => void) => { g.save(); g.translate(px + dx, py + dy); g.rotate(a); g.translate(-px, -py); fn(); g.restore(); };

// ───────── 线条类表情（颜色、粗细取自参考图的睫毛和嘴线）─────────
function curve(g: G, p: P[], move = true) { if (move) g.moveTo(p[0][0], p[0][1]); for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } }
/** 两头细中间粗的笔触 */
function brush(g: G, p: P[], w: number, fill: string | CanvasGradient, thin = 0.12) {
  const N = 26, q: P[] = [];
  for (let i = 0; i <= N; i++) { const t = (i / N) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(t)), u = t - k, a = p[Math.max(0, k - 1)], b = p[k], c = p[k + 1], d = p[Math.min(p.length - 1, k + 2)]; const h = (m: 0 | 1) => 0.5 * (2 * b[m] + (c[m] - a[m]) * u + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * u * u + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * u ** 3); q.push([h(0), h(1)]); }
  const L: P[] = [], R: P[] = [];
  q.forEach((c, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, z = (w / 2) * mix(thin, 1, Math.sin((i / N) * Math.PI) ** 0.7); L.push([c[0] - ((b[1] - a[1]) / l) * z, c[1] + ((b[0] - a[0]) / l) * z]); R.push([c[0] + ((b[1] - a[1]) / l) * z, c[1] - ((b[0] - a[0]) / l) * z]); });
  g.beginPath(); curve(g, L); R.reverse(); g.lineTo(R[0][0], R[0][1]); curve(g, R, false); g.closePath(); g.fillStyle = fill; g.fill();
}
function lashInk(g: G, x0: number, x1: number) { const q = g.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, '#6b2536'); q.addColorStop(0.28, '#17143a'); q.addColorStop(0.75, '#1b1a45'); q.addColorStop(1, '#4a2140'); return q; }
/** 闭眼类：d=-1 画面左眼，1 画面右眼；w 为横向压缩（侧脸） */
function closedEye(g: G, k: Eye, x: number, y: number, d: number, w = 1) {
  g.save(); g.translate(x, y); g.scale(d * w, 1); const ink = lashInk(g, 60, -44);
  if (k === 'happy') { brush(g, [[60, 14], [42, -14], [14, -29], [-16, -25], [-44, 6]], 13, ink); brush(g, [[52, -4], [66, -8], [76, -6]], 5, ink); brush(g, [[36, -20], [48, -30], [58, -33]], 5, ink); }
  else if (k === 'squeeze') { brush(g, [[52, -32], [16, -14], [-32, 2], [-34, 4]], 13, ink, 0.3); brush(g, [[-34, 0], [-30, 4], [14, 16], [50, 32]], 12, ink, 0.3); }
  else { brush(g, [[60, -2], [40, 16], [10, 26], [-20, 22], [-44, 4]], 12, ink); brush(g, [[50, 9], [64, 14], [74, 13]], 5, ink); brush(g, [[34, 20], [44, 30], [52, 33]], 5, ink); }
  g.restore();
}
/** 睁眼：眼白、虹膜、睫毛三层都是参考图原件。眼皮下压时裁掉眼球上缘，睫毛跟着落 */
function openEye(g: G, S: Sheet, tag: string, op: readonly (readonly number[])[], c: P, d: number, p: Pose, dx: number, dy: number) {
  const wide = p.eye === 'wide', sad = p.eye === 'sad', lid = Math.max(p.blink, p.eye === 'smug' ? 0.4 : sad ? 0.16 : 0), n = op.length, half = tag === 'e' ? 9 : 11;
  const top = op.slice(0, half), bot = [op[n - 1], ...op.slice(half)].slice(1), by = (x: number) => { const s = bot.slice().sort((a, b) => a[0] - b[0]); let i = 1; while (i < s.length - 1 && s[i][0] < x) i++; return mix(s[i - 1][1], s[i][1], cl((x - s[i - 1][0]) / (s[i][0] - s[i - 1][0] || 1))); };
  g.save(); g.translate(dx, dy); if (wide) { g.translate(c[0], c[1]); g.scale(1.07, 1.09); g.translate(-c[0], -c[1]); }
  const tilt = sad ? d * 0.13 : p.eye === 'smug' ? -d * 0.07 : 0;
  g.save(); g.beginPath();
  top.forEach(([x, y], i) => { const yy = mix(y, by(x), lid) + (x - c[0]) * tilt; if (i) g.lineTo(x, yy); else g.moveTo(x, yy); }); bot.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.clip();
  S.put(tag + 'White');
  const gx = p.gx * (tag === 'e' ? 4 : 8), gy = p.gy * 6;
  if (wide) { g.save(); g.translate(c[0] + gx, c[1] + 4 + gy); g.scale(0.74, 0.74); g.translate(-c[0], -c[1]); S.put(tag + 'Iris'); g.restore(); } else S.put(tag + 'Iris', gx, gy + lid * 3);
  g.restore();
  g.save(); g.translate(c[0], 500 + lid * 78); g.transform(1, tilt, 0, 1 - lid * 0.55, 0, 0); g.translate(-c[0], -500); S.put(tag + 'Lash'); g.restore();
  g.restore();
}
function mouth(g: G, S: Sheet, p: Pose, x: number, y: number, w: number, dx: number, dy: number) {
  const m = p.mouth, ln = '#8a3b4b', o = p.mo;
  if (m === 'open') { const top = S.v === 'side' ? 617 : 602; g.save(); g.translate(x + dx, top + dy); g.scale(mix(0.94, 1, o), cl(mix(0.42, 1, o), 0.3, 1.3)); g.translate(-x, -top); S.put('mouth'); g.restore(); return; }
  g.save(); g.translate(x + dx, y + dy); g.scale(w, 1); g.strokeStyle = ln; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
  const li = (q: P[]) => { g.beginPath(); curve(g, q); g.stroke(); };
  if (m === 'o') { g.beginPath(); g.ellipse(0, 12, 15 + 6 * o, 14 + 17 * o, 0, 0, TAU); g.fillStyle = '#cf6470'; g.fill(); g.save(); g.clip(); g.beginPath(); g.ellipse(0, 26 + 12 * o, 17, 16, 0, 0, TAU); g.fillStyle = '#fbb6b8'; g.fill(); g.restore(); g.beginPath(); g.ellipse(0, 12, 15 + 6 * o, 14 + 17 * o, 0, 0, TAU); g.stroke(); }
  else if (m === 'chew') { g.beginPath(); g.ellipse(0, 6, 15 - o * 4, 5 + o * 9, 0, 0, TAU); g.fillStyle = '#fbb6b8'; g.fill(); g.stroke(); }
  else if (m === 'cat') li([[-26, -2], [-17, 9], [-6, 7], [0, -2], [6, 7], [17, 9], [26, -2]]);
  else if (m === 'wavy') li([[-28, 7], [-16, -3], [-6, 8], [6, -3], [16, 8], [28, -1]]);
  else if (m === 'frown') li([[-20, 13], [-8, 3], [8, 2], [20, 12]]);
  else if (m === 'flat') li([[-15, 5], [0, 2], [15, 6]]);
  else li([[-24, -2], [-12, 8], [0, 11], [12, 8], [24, -2]]);
  g.restore();
}
function blushOn(g: G, x: number, y: number, p: Pose) { const k = (p.blush - 0.75) * 1.6; if (k <= 0) return; const q = g.createRadialGradient(x, y, 2, x, y, 46); q.addColorStop(0, `rgba(255,120,130,${k})`); q.addColorStop(1, 'rgba(255,140,145,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, 48, 32, 0, 0, TAU); g.fill(); }
function tearsOn(g: G, x: number, y: number, k: number) { if (k <= 0) return; g.save(); g.globalAlpha = Math.min(1, k * 2); g.fillStyle = 'rgba(178,226,255,.95)'; g.strokeStyle = '#6aa9e4'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(x, y, 13, 9, 0, 0, TAU); g.fill(); g.stroke(); if (k > 0.45) { const d = (k - 0.45) * 105; g.beginPath(); g.moveTo(x, y + d - 12); g.bezierCurveTo(x + 16, y + d + 10, x + 10, y + d + 23, x, y + d + 23); g.bezierCurveTo(x - 10, y + d + 23, x - 16, y + d + 10, x, y + d - 12); g.fill(); g.stroke(); } g.restore(); }
function bowl(g: G, x: number, y: number, ph = 0, rice = 0) {
  g.save(); g.translate(x, y); g.scale(1.18, 1.18);
  // 袅袅白饭热气
  for (const [ox, sp] of [[-26, 0], [4, 1.7], [28, 3.1]] as const) {
    const u = ((ph * 0.18 + sp) % 1), yy = -54 - u * 44, dx = Math.sin(ph + sp * 2 + u * 5) * 6;
    g.save(); g.globalAlpha = Math.sin(u * Math.PI) * 0.62; g.strokeStyle = '#ffffff'; g.lineWidth = 4.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(ox + dx * 0.4, yy + 14); g.quadraticCurveTo(ox - dx, yy + 7, ox + dx, yy); g.stroke(); g.restore();
  }
  // 软糯白米饭团（rice 0=满/1=半/2=空）
  if (rice < 2) {
    g.lineWidth = 4; g.strokeStyle = '#232650'; g.fillStyle = '#fbfcff'; // 描边同碗身，白色饭团在白色上衣前也看得清
    const half = rice >= 1, top = half ? -46 : -64, lx = half ? -44 : -50, rx = half ? 44 : 50; // 满碗饭团高高隆出碗口
    g.beginPath(); g.moveTo(-48, -10); g.lineTo(lx, -10);
    g.bezierCurveTo(lx - 2, half ? -38 : -48, half ? -22 : -28, top, 0, top);
    g.bezierCurveTo(half ? 22 : 28, top, rx + 2, half ? -38 : -48, rx, -10); g.lineTo(52, -10); g.closePath(); g.fill(); g.stroke(); // 立刻描轮廓（clip 后的当前路径会被米粒短线占用）
    g.save(); g.clip();
    const rg = g.createLinearGradient(0, top, 0, -8); rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.62, '#eef2ff'); rg.addColorStop(1, '#c3d2f2');
    g.fillStyle = rg; g.fillRect(-56, top - 4, 112, -4 - top);
    g.strokeStyle = '#8fa3cc'; g.lineWidth = 2.4;
    const grains = half ? [[-20, -26], [4, -30], [20, -24]] : [[-28, -30], [-8, -44], [12, -38], [28, -24], [-16, -22], [2, -28]];
    for (const [a, b] of grains) { g.beginPath(); g.moveTo(a, b); g.lineTo(a + 7, b - 2); g.stroke(); }
    if (half) {
      g.strokeStyle = '#a9bde0'; g.lineWidth = 1.8;
      g.beginPath(); g.ellipse(0, -26, 26, 5, 0, 0, TAU); g.stroke();
    }
    g.restore();
  } else { // 吃光：碗底留几粒沾着的米
    g.lineWidth = 2; g.strokeStyle = '#c8d1ec';
    g.beginPath(); g.ellipse(0, -12, 38, 5, 0, 0, TAU); g.stroke();
    g.strokeStyle = '#dfe7fa'; g.lineWidth = 2.2;
    for (const [a, b] of [[-14, -11], [0, -13], [13, -11]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(a + 6, b - 1); g.stroke(); }
  }
  // 青花瓷碗身 + 小鲸鱼图案
  const q = g.createLinearGradient(-56, -12, 56, 38); q.addColorStop(0, '#72aef0'); q.addColorStop(0.55, '#4b82cf'); q.addColorStop(1, '#31549e');
  g.beginPath(); g.moveTo(-56, -12); g.bezierCurveTo(-51, 28, -28, 38, 0, 38); g.bezierCurveTo(28, 38, 51, 28, 56, -12); g.closePath();
  g.fillStyle = q; g.fill(); g.lineWidth = 3.4; g.strokeStyle = '#232650'; g.stroke();
  g.fillStyle = '#f2f7ff'; g.beginPath(); g.ellipse(0, -12, 56, 7.5, 0, 0, TAU); g.fill(); g.lineWidth = 3; g.stroke(); // 白瓷碗口（原浅蓝读作水面）
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, -12, 46, 4.5, 0, 0, TAU); g.fill();
  // 碗上的小鲸鱼印花
  g.save(); g.translate(-4, 14); g.scale(0.6, 0.6); g.fillStyle = '#ffffff';
  g.beginPath(); g.ellipse(0, 0, 18, 12, 0, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(14, 0); g.lineTo(26, -10); g.lineTo(22, 0); g.lineTo(26, 8); g.closePath(); g.fill();
  g.fillStyle = '#232650'; g.beginPath(); g.arc(-8, -2, 2.2, 0, TAU); g.fill();
  g.restore();
  // 碗底白圈
  g.fillStyle = '#ffffff'; g.strokeStyle = '#232650'; g.lineWidth = 2.8;
  g.beginPath(); g.ellipse(0, 38, 22, 5, 0, 0, TAU); g.fill(); g.stroke();
  g.restore();
}
function brows(g: G, p: Pose, dx: number, dy: number) {
  const b = p.brow, sad = p.eye === 'sad'; g.save(); g.globalAlpha = 0.9;
  for (const d of [-1, 1]) { const o = -Math.max(0, b) * 14 + (b < 0 ? 2 : 0) + (sad ? 8 : 0), i = -Math.max(0, b) * 14 - (b < 0 ? b * 17 : 0) - (sad ? 9 : 0); brush(g, [[470 + dx + d * 164, 438 + dy + o], [470 + dx + d * 140, 422 + dy + mix(o, i, 0.3)], [470 + dx + d * 112, 413 + dy + mix(o, i, 0.65)], [470 + dx + d * 78, 414 + dy + i]], 5, '#27316c'); }
  g.restore();
}

// ───────── 三个视角 ─────────
const wave = (p: Pose, y: number, a: number) => Math.sin(p.phase + y * 0.017) * a;
function front(g: G, p: Pose, S: Sheet, img: Img) {
  const Y = p.yaw, T = p.pitch, sw = p.hair - p.head * 0.8, h2 = p.hair2 - p.head * 0.3;
  const body = (fn: () => void) => about(g, 470, 830, p.torso, p.hipX * U, p.hipY * U, fn);
  const head = (fn: () => void, k = 1) => body(() => about(g, 470, 672, p.head * k, p.headX * U, p.headY * U * mix(1, k, 0.4), fn));
  const arms = (z: number, a: number, b: number) => body(() => { if (p.aLz === z) arm(g, S, img, 'armL', 352, 742, -1, p.aLs, p.aLe, p.aLk, a, b); if (p.aRz === z) arm(g, S, img, 'armR', 588, 742, 1, p.aRs, p.aRe, p.aRk, a, b); });
  body(() => { g.save(); g.translate(640, 1150); g.rotate(p.tail * 0.16); g.transform(1, 0, -p.tail * 0.2 - p.tail2 * 0.2, 1, 0, 0); g.translate(-640, -1150); S.put('tail'); g.restore(); });
  head(() => S.warp('hair', 545, 470, (y) => { const s = cl((y - 545) / 400); return { dx: sw * s * 100 + h2 * s * s * 70 + wave(p, y, 3.6 * s), sx: 1 + p.hairY * 0.24 * s, dy: -p.hairY * 46 * s * s }; }, -Y * 9, -T * 2), 0.55);
  arms(-1, 0, 1);
  about(g, 405, 1150, p.fLr * 0.6, p.fLx * U, p.fLy * U, () => S.put('legL')); about(g, 543, 1150, p.fRr * 0.6, p.fRx * U, p.fRy * U, () => S.put('legR'));
  body(() => S.warp('dress', 872, 470, (y) => { const s = cl((y - 872) / 300); return { dx: p.skirt * s ** 1.25 * 52 + wave(p, y * 1.6, 1.6 * s), sx: 1 + p.flare * 0.17 * s, dy: -p.flare * s * s * 26 }; }));
  arms(0, 0, 1); arms(1, 0, 0.18);
  body(() => { S.put('frill'); if (p.bowl) bowl(g, 470, 826 + (p.headY - 2) * 0.35, p.phase, p.rice ?? 0); });
  head(() => {
    const fx = Y * 15, fy = T * 13;
    S.put('nape', Y * 4, T * 5);
    S.spin('earL', 186, 470, p.ear * 0.55, -Y * 9, -T * 4); S.spin('earR', 754, 470, -p.ear * 0.55, -Y * 9, -T * 4);
    S.put('face', Y * 7, T * 4); blushOn(g, 338 + fx, 606 + fy, p); blushOn(g, 602 + fx, 606 + fy, p);
    const closed = p.eye === 'happy' || p.eye === 'shut' || p.eye === 'squeeze', kind: Eye = closed ? p.eye : 'shut';
    if (closed || p.blink > 0.12 || p.eye !== 'open') { S.put('lidL', Y * 7, T * 4); S.put('lidR', Y * 7, T * 4); } // 眼皮下来时换干净的眼周皮肤
    if (closed || p.blink > 0.8) { closedEye(g, kind, 366 + fx, 552 + fy, -1); closedEye(g, kind, 574 + fx, 552 + fy, 1); }
    else { openEye(g, S, 'eL', SPRITES.front.openL, [370, 543], -1, p, fx * (Y > 0 ? 1.12 : 0.9), fy); openEye(g, S, 'eR', SPRITES.front.openR, [573, 543], 1, p, fx * (Y > 0 ? 0.9 : 1.12), fy); }
    mouth(g, S, p, 470, 616, 1, fx * 1.1, fy * 1.05);
    if (p.gloom > 0) { g.save(); g.globalAlpha = p.gloom * 0.85; const q = g.createLinearGradient(0, 400, 0, 575); q.addColorStop(0, 'rgba(72,88,175,.8)'); q.addColorStop(1, 'rgba(110,130,215,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(470, 500, 190, 100, 0, 0, TAU); g.fill(); g.restore(); }
    for (const n of ['curlL', 'curlR']) S.warp(n, 590, 470, (y) => { const s = cl((y - 590) / 210); return { dx: sw * s * 46 + h2 * s * s * 30 + wave(p, y * 1.3 + (n === 'curlL' ? 0 : 90), 2.2 * s), sx: 1 + p.hairY * 0.1 * s, dy: -p.hairY * 18 * s }; }, Y * 7, T * 7);
    S.warp('fhair', 470, 470, (y) => { const s = cl((y - 470) / 170); return { dx: (sw * 0.7 + h2 * 0.4) * s * s * 22 + wave(p, y, 1 * s), dy: -p.hairY * 7 * s * s }; }, Y * 9, T * 8);
    if (!closed || p.eye === 'happy') tearsOn(g, 318 + fx, 588 + fy, p.eye === 'happy' ? 0 : p.tear), tearsOn(g, 624 + fx, 588 + fy, p.eye === 'happy' ? 0 : p.tear);
    brows(g, p, Y * 13, T * 9);
    S.put('band', Y * 5, T * 5); S.spin('bow', 790, 396, p.hair * 0.14 - p.ear * 0.12, Y * 3, T * 4); S.spin('ahoge', 466, 124, p.ahoge * 0.5, Y * 6, T * 5, -p.ahoge * 0.32);
    if (p.sweat > 0) { g.save(); g.globalAlpha = Math.min(1, p.sweat); g.translate(702, 440 + p.sweat * 28); g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(23, 2, 17, 22, 0, 22); g.bezierCurveTo(-17, 22, -23, 2, 0, -30); g.fillStyle = '#c3e8ff'; g.fill(); g.lineWidth = 3.4; g.strokeStyle = '#4f95da'; g.stroke(); g.restore(); }
  });
  if (p.spoon) body(() => { const h = armPath(p.aRs, p.aRe, p.aRk, 236); g.save(); g.translate(588 + h[0], 742 + h[1]); g.rotate(-0.55); g.lineCap = 'round'; for (const [w, c] of [[11, '#1b1a45'], [5.5, '#d7d9ee']] as const) { g.beginPath(); g.moveTo(8, 8); g.lineTo(-64, -10); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } g.beginPath(); g.ellipse(-76, -13, 20, 13, 0.2, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#1b1a45'; g.stroke(); g.restore(); });
  arms(1, 0.14, 1);
}
function side(g: G, p: Pose, S: Sheet, img: Img) {
  const T = p.pitch, sw = p.hair - p.head * 0.8, h2 = p.hair2 - p.head * 0.3;
  const body = (fn: () => void) => about(g, 282, 830, p.torso, p.hipX * U, p.hipY * U, fn);
  const head = (fn: () => void, k = 1) => body(() => about(g, 262, 676, p.head * k, p.headX * U, p.headY * U, fn));
  // 腿绕髋摆：脚往前时鞋尖自然抬起，往后时脚跟离地
  const leg = (sh: Sheet, fx: number, fy: number, r: number, off: number) => { const R = 236, x = cl(fx * U * 1.35, -165, 165), a = -Math.asin(cl(x / R, -0.9, 0.9)); about(g, 285 + off, 1080, a + r * 0.25, p.hipX * U, fy * U * 0.9 + R * (1 - Math.cos(a)) * 0.55, () => sh.put('leg', off)); };
  const shade = pick(g, SHADE), far = new Sheet(g, 'side', shade);
  body(() => { g.save(); g.translate(440, 1110); g.rotate(p.tail * 0.14); g.transform(1, 0, -p.tail * 0.2 - p.tail2 * 0.2, 1, 0, 0); g.translate(-440, -1110); S.put('tail'); g.restore(); });
  body(() => arm(g, S, shade, 'arm', 282, 744, -1, p.aRs, p.aRe, p.aRk));
  leg(far, p.fRx, p.fRy, p.fRr, -6); leg(S, p.fLx, p.fLy, p.fLr, 0);
  head(() => S.warp('hair', 540, 300, (y) => { const s = cl((y - 540) / 440); return { dx: sw * s * 105 + h2 * s * s * 75 + p.hairY * 40 * s + wave(p, y, 3.6 * s), dy: -p.hairY * 60 * s * s }; }), 0.6);
  body(() => S.warp('dress', 872, 282, (y) => { const s = cl((y - 872) / 300); return { dx: p.skirt * s ** 1.25 * 52 + wave(p, y * 1.6, 1.6 * s), sx: 1 + p.flare * 0.17 * s, dy: -p.flare * s * s * 26 }; }));
  body(() => arm(g, S, img, 'arm', 292, 742, -1, p.aLs, p.aLe, p.aLk));
  head(() => {
    const curl = (n: string) => S.warp(n, 660, 240, (y) => { const s = cl((y - 660) / 150); return { dx: sw * s * 40 + h2 * s * s * 28 + p.hairY * 12 * s + wave(p, y * 1.3 + (n === 'curlN' ? 80 : 0), 2 * s), dy: -p.hairY * 14 * s }; }, 0, T * 6);
    curl('curlF'); S.spin('ear', 402, 478, -p.ear * 0.5); S.put('face', 0, T * 3); blushOn(g, 200, 610 + T * 9, p);
    const closed = p.eye === 'happy' || p.eye === 'shut' || p.eye === 'squeeze', fy = T * 10;
    if (closed || p.blink > 0.12 || p.eye !== 'open') S.put('lid', 0, T * 3);
    if (closed || p.blink > 0.8) closedEye(g, closed ? p.eye : 'shut', 186, 552 + fy, 1, 0.72); else openEye(g, S, 'e', SPRITES.side.open, [180, 549], 1, p, 0, fy);
    mouth(g, S, p, 127, 632, 0.55, 0, fy);
    curl('curlN');
    S.warp('fhair', 450, 240, (y) => { const s = cl((y - 450) / 190); return { dx: (sw * 0.7 + h2 * 0.4) * s * s * 26 + wave(p, y, s), dy: -p.hairY * 7 * s * s }; }, 0, T * 6);
    tearsOn(g, 226, 590 + fy, p.tear);
    g.save(); g.globalAlpha = 0.9; brush(g, [[212, 446], [200, 428], [180, 414], [150, 417]].map(([x, y]) => [x, y + T * 7 - Math.max(0, p.brow) * 12] as P), 5, '#27316c'); g.restore();
    S.put('band', 0, T * 4); S.spin('bow', 437, 410, p.hair * 0.14, 0, T * 3); S.spin('ahoge', 282, 160, p.ahoge * 0.5, 0, T * 4, -p.ahoge * 0.32);
  });
}
function back(g: G, p: Pose, S: Sheet) {
  const fi = pick(g, IMG.front!), F = new Sheet(g, 'front', fi), sw = p.hair - p.head * 0.8, h2 = p.hair2 - p.head * 0.3;
  const body = (fn: () => void) => about(g, 474, 830, p.torso, p.hipX * U, p.hipY * U, fn);
  const arms = (f: (z: number) => boolean) => body(() => { if (f(p.aLz)) arm(g, F, fi, 'armL', 362, 742, -1, p.aLs, p.aLe, p.aLk); if (f(p.aRz)) arm(g, F, fi, 'armR', 586, 742, 1, p.aRs, p.aRe, p.aRk); });
  arms((z) => z > 0);
  about(g, 405, 1150, p.fLr * 0.6, p.fLx * U, p.fLy * U, () => S.put('legL')); about(g, 543, 1150, p.fRr * 0.6, p.fRx * U, p.fRy * U, () => S.put('legR'));
  body(() => S.warp('dress', 880, 474, (y) => { const s = cl((y - 880) / 290); return { dx: p.skirt * s ** 1.25 * 52 + wave(p, y * 1.6, 1.6 * s), sx: 1 + p.flare * 0.17 * s, dy: -p.flare * s * s * 26 }; }));
  arms((z) => z <= 0);
  body(() => { S.spin('tail', 476, 890, p.tail * 0.2 + p.tail2 * 0.08); S.put('knot'); });
  body(() => about(g, 474, 672, p.head, p.headX * U, p.headY * U, () => {
    S.spin('earL', 196, 470, p.ear * 0.55); S.spin('earR', 752, 470, -p.ear * 0.55);
    S.warp('hair', 545, 474, (y) => { const s = cl((y - 545) / 430); return { dx: sw * s * 100 + h2 * s * s * 70 + wave(p, y, 3.6 * s), sx: 1 + p.hairY * 0.24 * s, dy: -p.hairY * 46 * s * s }; });
    S.spin('ahoge', 480, 108, p.ahoge * 0.5, 0, 0, -p.ahoge * 0.32); S.put('band'); S.spin('bow', 168, 402, p.hair * 0.14);
  }));
}

export function drawWhale(g: G, p: Pose) {
  const set = IMG[p.view]; if (!set) return; // 还没载入：先 await loadWhale()
  const A = ART[p.view];
  g.save(); g.imageSmoothingEnabled = true; g.lineJoin = 'round'; g.lineCap = 'round';
  g.translate(p.x, p.y); g.scale((p.flip ? -1 : 1) * p.sx, p.sy); g.rotate(p.lean); g.scale(1 / U, 1 / U); g.translate(-A.x, -A.y);
  g.imageSmoothingQuality = 'low';
  const img = pick(g, set);
  const S = new Sheet(g, p.view, img);
  if (p.view === 'front') front(g, p, S, img); else if (p.view === 'side') side(g, p, S, img); else back(g, p, S);
  g.restore();
}
/** 手部位置（角色单位），给道具对位用 */
export function handPos(s: number, e: number, k: number): [number, number] { const h = armPath(s, e, k, 236); return [(118 + h[0]) / U, (742 - 1318 + h[1]) / U]; }
