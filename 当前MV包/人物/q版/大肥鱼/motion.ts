// 大肥鱼 · 动作库。动作按「秒」定义；头发 / 裙摆 / 尾巴 / 呆毛 / 鳍耳不手 K，由弹簧跟着身体解算。
import { REST, type Pose } from './rig';

type Part = Partial<Pose>;
// riceLevel: 0=满碗(默认) 1=剩半碗 2=空碗（eat 专用）

export interface Clip {
  label: string;
  /** 循环动作：一轮秒数；单次动作：进入段秒数 */
  dur: number;
  /** 单次动作进入后循环的保持段秒数；循环动作不填 */
  hold?: number;
  /** 旧素材里这个动作有几格，用来换算老代码传进来的帧号 */
  old: number;
  pose: (t: number) => Part;
}
const TAU = Math.PI * 2;
const S = (t: number, per: number, ph = 0) => Math.sin(TAU * (t / per + ph));
const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (x: number) => { const k = cl(x); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 关键帧：段间缓入缓出 */
const K = (t: number, ks: [number, number][]) => {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) return mix(ks[i - 1][1], ks[i][1], sm((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0])));
  return ks[ks.length - 1][1];
};
/** 过冲到位 */
const pop = (t: number, t0: number, d: number, over = 1.9) => { const k = cl((t - t0) / d) - 1; return 1 + (over + 1) * k * k * k + over * k * k; };
const blinkAt = (t: number, ...at: number[]) => Math.max(0, ...at.map((a) => 1 - Math.abs(t - a) / 0.085));

/** 侧视步行步态：q=0..0.55 踩地从前向后蹬，q=0.55..1 抬脚从后向前迈（x 负=前，正=后） */
function stepSide(u: number, stride: number, lift: number) {
  const q = ((u % 1) + 1) % 1;
  if (q < 0.55) return { x: mix(-stride, stride, q / 0.55) + 8, y: 0, r: 0 };
  const k = (q - 0.55) / 0.45, air = Math.sin(k * Math.PI);
  return { x: mix(stride, -stride, sm(k)) + 8, y: -air * lift, r: -air * 0.22 + (k > 0.65 ? ((k - 0.65) / 0.35) * 0.14 : 0) };
}
/** 侧视奔跑步态：支撑期更短 (0..0.42)，包含双脚离地的腾空段 */
function runStepSide(u: number, stride: number, lift: number) {
  const q = ((u % 1) + 1) % 1;
  if (q < 0.42) return { x: mix(-stride, stride, q / 0.42) + 6, y: 0, r: q > 0.28 ? -((q - 0.28) / 0.14) * 0.22 : 0 };
  const k = (q - 0.42) / 0.58, air = Math.sin(k * Math.PI);
  return { x: mix(stride, -stride, sm(k)) + 6, y: -air * lift, r: -air * 0.55 + (k > 0.72 ? ((k - 0.72) / 0.28) * 0.32 : 0) };
}
/** 正/背面步态：手臂贴近身侧前后交替摆（前摆在身前 z=1 屈肘、后摆在身后 z=-1 被裙遮做出前后透视，绝不左右平甩像僵尸） */
function walkFront(t: number, d: number, lift: number): Part {
  const s = S(t, d), sw = S(t, d, -0.05), b = Math.abs(s);
  const armSide = (f: number): { s: number; e: number; k: number; z: number } => f >= 0
    ? { s: 0.36 - 0.07 * f, e: -0.32 * f - 0.06, k: 1 - 0.09 * f, z: 1 }
    : { s: 0.42 - 0.03 * f, e: -0.04, k: 0.91 + 0.03 * f, z: -1 };
  const L = armSide(-sw), R = armSide(sw);
  return {
    y: -b * 11, hipX: -s * 9, torso: s * 0.032, head: -s * 0.045, headY: b * 3, yaw: s * 0.09, sy: 1 - (1 - b) * 0.015, sx: 1 + (1 - b) * 0.012,
    fLy: Math.min(0, -s * lift), fRy: Math.min(0, s * lift), fLr: s > 0 ? 0.11 : 0, fRr: s < 0 ? -0.11 : 0,
    aLs: L.s, aLe: L.e, aLk: L.k, aLz: L.z, aRs: R.s, aRe: R.e, aRk: R.k, aRz: R.z,
  };
}

export const CLIPS: Record<string, Clip> = {
  idle: { label: '呼吸待机', dur: 4.8, old: 8, pose: (t) => {
    const b = S(t, 2.4), w = S(t, 4.8);
    return { hipX: w * 7, torso: w * 0.018, head: S(t, 4.8, 0.88) * 0.05, headY: -b * 4, sy: 1 + b * 0.007, sx: 1 - b * 0.004, yaw: S(t, 4.8, 0.8) * 0.2, pitch: b * 0.07, aLs: 0.7 + b * 0.035, aRs: 0.7 + b * 0.035, aLe: w * 0.05, aRe: - w * 0.05, blink: blinkAt(t, 1.3, 3.5, 3.78), mouth: 'open', mo: 0.95 + b * 0.05 };
  } },
  wave: { label: '挥手打招呼', dur: 2, old: 8, pose: (t) => {
    const w = S(t, 0.5), b = Math.abs(S(t, 1));
    return { hipX: 5 + S(t, 1) * 4, y: -b * 7, torso: 0.032 + S(t, 1) * 0.012, head: -0.07 + S(t, 1) * 0.03, yaw: 0.1, aRs: 1.56 + w * 0.05, aRe: 0.62 + w * 0.32, aRk: 1.0, aRz: 0, aRh: 'open', aLs: 0.44 + S(t, 1) * 0.05, aLe: -0.06, aLz: 0, blink: blinkAt(t, 0.75), mouth: 'open', mo: 0.95 };
  } },
  point: { label: '递出去 / 看这边', dur: 0.75, hold: 2.4, old: 6, pose: (t) => {
    const a = K(t, [[0, 0], [0.16, -0.35]]), k = t < 0.16 ? a : mix(-0.35, 1, pop(t, 0.16, 0.42)), h = t > 0.75 ? S(t - 0.75, 1.2) : 0;
    return { hipX: 16 * k, torso: 0.085 * k, head: -0.1 * k + h * 0.02, yaw: 0.5 * k, gx: 0.6 * cl(k), y: h * -3, aRs: 0.7 + 0.74 * k + h * 0.05, aRe: 0.26 * k + h * 0.05, aRk: 1 + 0.18 * k, aRz: 1, aRh: k > 0.3 ? 'palm' : 'mitt', aLs: 0.7 + 0.1 * k, aLe: - 1.5 * cl(k), mouth: 'open', mo: 0.8, blink: Math.max(blinkAt(t, 0.17), blinkAt(t, 2.3)) };
  } },
  eat: { label: '干饭', dur: 5.4, old: 8, pose: (t) => {
    const TL = t;
    // 第一口 [0.30,1.25] 第二口 [2.15,3.10] 两次吃完
    const biteA = K(TL, [[0, 0], [0.30, 0], [0.62, 1], [0.95, 1], [1.18, 0], [5.4, 0]]);
    const biteB = K(TL, [[0, 0], [2.15, 0], [2.47, 1], [2.90, 1], [3.13, 0], [5.4, 0]]);
    const bite = Math.max(biteA, biteB), doA = TL > 0.3 && TL < 1.25, doB = TL > 2.15 && TL < 3.1, doing = doA || doB;
    const chew = doing && TL > 0.9 && TL < 4.8 ? S(TL - (doA ? 0.9 : 2.85), 0.32) : 0;
    const rice = TL < 1.02 ? 0 : TL < 3.0 ? 1 : 2;
    const cheer = (doA && TL > 0.95 && TL < 1.45) || (doB && TL > 2.95 && TL < 3.45);
    return {
      bowl: 1, spoon: 0, rice,
      hipX: S(TL, 5.4) * 3.2, y: -Math.abs(chew) * 4.2, sy: 1 - bite * 0.014,
      pitch: mix(0.20, 0.38, bite) - Math.abs(chew) * 0.07,
      headY: bite * 7.5 - Math.abs(chew) * 3, head: S(TL, 2.35) * 0.038,
      aLs: 0.46, aLe: -1.60 - bite * 0.05, aLk: 0.96, aLz: 1, aLh: 'mitt',
      aRs: 0.46, aRe: -1.60 - bite * 0.05, aRk: 0.96, aRz: 1, aRh: 'mitt',
      eye: cheer ? 'happy' : 'open', gy: doing && bite > 0.35 ? 0.85 : 0.42,
      mouth: doing && bite > 0.5 ? 'o' : Math.abs(chew) > 0.12 ? 'chew' : 'smile',
      mo: doing && bite > 0.5 ? 0.85 : 0.42 + Math.abs(chew) * 0.48,
      blush: cheer ? 1 : 0.9,
    };
  } },
  hop: { label: '开心跳', dur: 0.9, old: 8, pose: (t) => {
    const u = t / 0.9, a = cl((u - 0.125) / 0.625), air = u > 0.125 && u < 0.75 ? Math.sin(a * Math.PI) : 0;
    const sq = K(u, [[0, 0.9], [0.06, 1], [0.15, -0.55], [0.3, -0.2], [0.7, -0.25], [0.77, 0.2], [0.83, 0.85], [0.92, 0.35], [1, 0.9]]), up = K(u, [[0, 0], [0.06, -0.15], [0.24, 1], [0.62, 1], [0.86, 0.12], [1, 0]]);
    const upK = u > 0.26 && u < 0.68;
    return { y: -air * 108, sy: 1 - sq * 0.085, sx: 1 + sq * 0.06, hipY: sq > 0 ? sq * 12 : 0, headY: sq > 0 ? sq * 7 : 0, pitch: -air * 0.22 + (sq > 0 ? sq * 0.28 : 0), aLs: mix(0.52, 1.58, up), aRs: mix(0.52, 1.58, up), aLe: mix(-0.1, 0.22, up), aRe: mix(-0.1, 0.22, up), aLk: 1 + up * 0.08, aRk: 1 + up * 0.08, aLz: 1, aRz: 1, aLh: up > 0.4 ? 'open' : 'mitt', aRh: up > 0.4 ? 'open' : 'mitt', fLx: -air * 11, fRx: air * 11, fLy: -air * 20, fRy: -air * 32, fLr: air * 0.28, fRr: -air * 0.34, eye: upK ? 'happy' : 'open', mouth: 'open', mo: 0.65 + air * 0.5, blush: 1 };
  } },
  nod: { label: '点头', dur: 1, old: 6, pose: (t) => {
    const n = K(t, [[0, 0], [0.1, -0.25], [0.28, 1], [0.46, 0.05], [0.62, 0.75], [0.84, 0], [1, 0]]);
    return { pitch: n * 0.95, headY: n * 15, head: S(t, 1) * 0.015, hipY: Math.max(0, n) * 4, y: 0, aLs: 0.62 - n * 0.05, aRs: 0.62 - n * 0.05, eye: n > 0.42 ? 'happy' : 'open', mouth: 'smile', torso: S(t, 1) * 0.01 };
  } },
  shake: { label: '嘴硬别过脸', dur: 0.45, hold: 1.8, old: 8, pose: (t) => {
    const k = pop(t, 0, 0.4, 1.4), h = Math.max(0, t - 0.45), y = Math.sin((TAU * h) / 0.9);
    return { yaw: (-0.65 + 0.42 * y) * k, head: (0.055 - y * 0.05) * k, torso: 0.025 * k, hipX: 10 * k, aLs: mix(0.7, 0.34, k), aRs: mix(0.7, 0.5, k), aLe: mix(0, -1.82, k), aRe: mix(0, -2.12, k), aLk: 1 + 0.32 * k, aRk: 1 + 0.32 * k, aLz: 1, aRz: 1, aLh: 'fist', aRh: 'fist', eye: 'smug', gx: -0.4, brow: -1, mouth: 'frown', blush: 1, y: Math.abs(y) * -4, fRy: t > 0.45 ? Math.min(0, -S(h, 0.45) * 7) : 0 };
  } },
  bow: { label: '鞠躬', dur: 1.6, hold: 2.4, old: 8, pose: (t) => {
    const b = K(t, [[0, 0], [0.12, -0.12], [0.5, 1], [0.95, 1], [1.4, -0.04], [1.6, 0]]), h = K(t, [[0, 0], [0.26, 1], [1.15, 1], [1.5, 0]]);
    return { pitch: b * 1.5, headY: b * 52, sy: 1 - b * 0.05, hipY: b * 7, aLs: mix(0.7, 0.34, h), aRs: mix(0.7, 0.34, h), aLe: mix(0, -1.25, h), aRe: mix(0, -1.25, h), eye: 'open', mouth: 'open', mo: 0.72, blink: 0, head: b * 0.02 };
  } },
  sway: { label: '摇摆舞', dur: 2.4, old: 8, pose: (t) => {
    const w = S(t, 2.4), b = Math.abs(S(t, 1.2));
    return { hipX: w * 24, torso: w * 0.075, head: -w * 0.105, yaw: w * 0.2, y: -b * 9, sy: 1 - (1 - b) * 0.024, sx: 1 + (1 - b) * 0.014, aLs: 0.62 - w * 0.14, aLe: -0.14 - w * 0.18, aRs: 0.62 + w * 0.14, aRe: -0.14 + w * 0.18, aLz: 0, aRz: 0, eye: 'open', blink: blinkAt(t, 1.15), mouth: 'open', mo: 0.78, blush: 0.9 };
  } },
  surprise: { label: '吃惊', dur: 0.6, hold: 1.2, old: 6, pose: (t) => {
    const c = K(t, [[0, 0], [0.1, 1], [0.17, 0]]), k = t < 0.1 ? 0 : pop(t, 0.1, 0.32, 2.3), j = K(t, [[0.1, 0], [0.24, 1], [0.44, 0]]), h = t > 0.6 ? Math.sin((TAU * (t - 0.6)) / 0.15) : 0;
    return { y: -j * 62, sy: 1 - c * 0.08 + j * 0.05, sx: 1 + c * 0.05 - j * 0.03, headY: c * 10 - k * 4, pitch: -0.3 * k, x: h * 1.6, aLs: mix(0.7, 1.02, k), aRs: mix(0.7, 1.02, k), aLe: mix(0, 2.22, cl(k, 0, 1.1)), aRe: mix(0, 2.22, cl(k, 0, 1.1)), aLk: 1.05, aRk: 1.05, aLz: 1, aRz: 1, aLh: 'open', aRh: 'open', fLx: -j * 10, fRx: j * 10, fLr: j * 0.25, fRr: -j * 0.25, eye: t < 0.1 ? 'open' : 'wide', brow: k, mouth: k > 0.2 ? 'o' : 'smile', mo: 0.75 + 0.1 * h, sweat: cl((t - 0.45) * 3), blush: 0.35 };
  } },
  sad: { label: '低落', dur: 1, hold: 2.4, old: 6, pose: (t) => {
    const k = K(t, [[0, 0], [0.14, -0.1], [0.75, 1.06], [1, 1]]), h = Math.max(0, t - 1), so = h > 0 ? Math.max(0, S(h, 0.6)) * (h % 2.4 < 1.2 ? 1 : 0) : 0;
    return { pitch: k * 0.85, headY: k * 20 - so * 6, head: k * 0.05 + (h ? S(h, 2.4) * 0.018 : 0), hipY: k * 7, sy: 1 - k * 0.018 + so * 0.008, y: 0, aLs: mix(0.7, 0.38, k), aRs: mix(0.7, 0.38, k), aLe: mix(0, -1.35, k), aRe: mix(0, -1.35, k), eye: k > 0.4 ? 'sad' : 'open', gy: 0.8 * k, brow: 0.5 * k, mouth: k > 0.45 ? 'wavy' : 'flat', tear: cl((t - 0.6) * 1.3) * (h ? 0.62 + 0.38 * ((h % 1.2) / 1.2) : 1), blush: 0.6, ear: 0.35 * k };
  } },
  spin: { label: '转圈', dur: 1.5, old: 8, pose: (t) => {
    const u = t / 1.5, a = ((mix(u, sm(u), 0.45)) * 360) % 360, r = (a * Math.PI) / 180, b = Math.abs(S(t, 0.75));
    const base: Part = { y: -b * 16, aLs: 1.25, aRs: 1.25, aLe: 0.2, aRe: 0.2, aLk: 1.08, aRk: 1.08, aLh: 'open', aRh: 'open', fLy: -Math.max(0, S(t, 0.75)) * 22, fRy: -Math.max(0, -S(t, 0.75)) * 22, mouth: 'open', mo: 0.9, eye: 'open', blush: 1 };
    if (a < 52 || a > 308) return { ...base, view: 'front', yaw: Math.sin(r) * 1.25, sx: mix(0.86, 1, Math.max(0, Math.cos(r) * 2 - 1)) };
    if (a < 128) return { ...base, view: 'side', flip: 1, sx: mix(0.86, 1, Math.sin(r) ** 3), aLs: 0.9, aRs: 0.9 };
    if (a < 232) return { ...base, view: 'back', sx: mix(0.86, 1, Math.max(0, -Math.cos(r) * 2 - 1)) };
    return { ...base, view: 'side', flip: 0, sx: mix(0.86, 1, Math.abs(Math.sin(r)) ** 3), aLs: 0.9, aRs: 0.9 };
  } },
  shiver: { label: '发抖', dur: 0.8, old: 4, pose: (t) => {
    const j = S(t, 0.1), q = S(t, 0.4);
    return { x: j * 3.6, head: q * 0.025 + j * 0.01, headY: 12 + q * 2, pitch: 0.4, sy: 0.965, hipY: 7, aLs: 0.62 + j * 0.02, aRs: 0.56 - j * 0.02, aLe: -2.05, aRe: -1.95, aLz: 1, aRz: 1, aLh: 'fist', aRh: 'fist', fLr: 0.16, fRr: -0.16, fLx: 8, fRx: -8, eye: 'sad', gloom: 1, mouth: 'wavy', sweat: 1, blush: 0.1, ear: 0.3 };
  } },
  walk: { label: '正面走', dur: 0.9, old: 8, pose: (t) => ({ ...walkFront(t, 0.9, 40), mouth: 'open', mo: 0.6 }) },
  walk_back: { label: '背面走', dur: 0.9, old: 8, pose: (t) => ({ ...walkFront(t, 0.9, 40), view: 'back' }) },
  idle_back: { label: '背面待机', dur: 4.8, old: 8, pose: (t) => ({ ...CLIPS.idle.pose(t), view: 'back', yaw: 0 }) },
  walk_side: { label: '侧面走', dur: 0.96, old: 8, pose: (t) => {
    const u = t / 0.96, l = stepSide(u, 42, 30), r = stepSide(u + 0.5, 42, 30), c = Math.cos(TAU * u), b = Math.abs(Math.sin(TAU * u));
    const sw = -c;
    const armP = (f: number) => f >= 0 ? { s: -0.04 + 0.28 * f, e: 0.14 + 0.22 * f } : { s: -0.04 + 0.28 * f, e: 0.12 + 0.06 * f };
    const L = armP(sw), R = armP(-sw);
    return { view: 'side', fLx: l.x, fLy: l.y, fLr: l.r, fRx: r.x, fRy: r.y, fRr: r.r, y: -b * 10, torso: -0.025, head: 0.02 + Math.cos(2 * TAU * u) * 0.016, lean: -0.012, aLs: L.s, aLe: L.e, aRs: R.s, aRe: R.e, mouth: 'open', mo: 0.55, sy: 1 - (1 - b) * 0.012 };
  } },
  run_side: { label: '侧面跑', dur: 0.56, old: 8, pose: (t) => {
    const u = t / 0.56, l = runStepSide(u, 82, 72), r = runStepSide(u + 0.5, 82, 72), c = Math.cos(TAU * u), b = Math.abs(Math.sin(TAU * (u - 0.12)));
    const sw = -c;
    const armP = (f: number) => f >= 0 ? { s: -0.06 + 0.52 * f, e: 0.72 + 0.22 * f } : { s: -0.06 + 0.52 * f, e: 0.72 };
    const L = armP(sw), R = armP(-sw);
    return { view: 'side', fLx: l.x, fLy: l.y, fLr: l.r, fRx: r.x, fRy: r.y, fRr: r.r, y: -b * 34, lean: -0.105, torso: -0.055, head: 0.085 - b * 0.03, aLs: L.s, aLe: L.e, aRs: R.s, aRe: R.e, aLh: 'fist', aRh: 'fist', mouth: 'open', mo: 0.95, sy: 1 + (b - 0.5) * 0.04 };
  } },
  look: { label: '左右张望', dur: 3.6, old: 8, pose: (t) => {
    const k = K(t, [[0, 0], [0.15, 0.12], [0.45, -1], [1.35, -1], [1.7, 0.1], [2.05, 1], [2.95, 1], [3.35, 0], [3.6, 0]]);
    return { yaw: k * 0.85, gx: K(t, [[0, 0], [0.28, -1], [1.35, -0.8], [1.62, 1], [2.95, 0.8], [3.3, 0], [3.6, 0]]), head: k * 0.07, hipX: k * 11, torso: k * 0.035, blink: blinkAt(t, 0.3, 1.6, 3.2), aLs: 0.7 - k * 0.08, aRs: 0.7 + k * 0.08, mouth: 'cat', brow: 0.35, y: -Math.abs(S(t, 1.8)) * 3 };
  } },
  think: { label: '想一想', dur: 0.6, hold: 3.2, old: 8, pose: (t) => {
    const k = K(t, [[0, 0], [0.1, -0.12], [0.45, 1.08], [0.6, 1]]), h = Math.max(0, t - 0.6), w = S(h, 3.2);
    return { head: 0.12 * k + w * 0.03, yaw: 0.2 * k, pitch: -0.2 * k, gx: 0.7 * k, gy: -0.7 * k, hipX: -8 * k, torso: -0.03 * k, aRs: mix(0.7, 0.62, k), aRe: mix(0, -3.18, k), aRk: 1.02, aRz: 1, aRh: 'fist', aLs: mix(0.7, 0.6, k), aLe: mix(0, -1.75, k), aLz: 1, mouth: h % 3.2 > 1.7 ? 'cat' : 'flat', brow: 0.4 * k, blink: blinkAt(t, 1.7, 3), fRr: h > 0 ? -0.14 * Math.max(0, S(h, 0.8)) : 0, y: -Math.abs(S(h, 1.6)) * 3 };
  } },
  laugh: { label: '笑弯了眼', dur: 1.6, old: 8, pose: (t) => {
    const b = Math.abs(S(t, 0.4)), w = S(t, 1.6);
    return { y: -b * 8, headY: b * 5, head: w * 0.075, pitch: -0.15 + b * 0.15, sy: 1 - (1 - b) * 0.018, sx: 1 + (1 - b) * 0.012, torso: w * 0.02, aRs: 1.05, aRe: -3.75 + b * 0.05, aRk: 1.03, aRz: 1, aLs: 0.5, aLe: -1.6, aLz: 1, eye: 'open', mouth: 'open', mo: 0.7 + b * 0.35, blush: 1 };
  } },
  dance: { label: '踩拍摇摆舞', dur: 1.6, old: 8, pose: (t) => {
    const w = S(t, 1.6), beat = (t % 0.8) / 0.8, sq = Math.exp(-beat * 6) * Math.sin(beat * Math.PI * 2), b = Math.abs(S(t, 0.8));
    return {
      hipX: w * 26, torso: w * 0.085, head: -w * 0.125, yaw: w * 0.24,
      y: -b * 12, sy: 1 - Math.max(0, sq) * 0.04, sx: 1 + Math.max(0, sq) * 0.028,
      aLs: 0.56 - w * 0.18, aLe: -0.16 - w * 0.24, aLk: 1, aLz: 0,
      aRs: 0.56 + w * 0.18, aRe: -0.16 + w * 0.24, aRk: 1, aRz: 0,
      eye: 'open', blink: blinkAt(t, 0.78), mouth: 'open', mo: 0.82 + b * 0.15, blush: 0.95,
    };
  } },
};

// ───────── 随动解算 ─────────
const RATE = 60;
const solved = new Map<string, Pose[]>();
export const clipLength = (n: string) => CLIPS[n].dur + (CLIPS[n].hold ?? 0);
function get(name: string): Clip { const c = CLIPS[name]; if (!c) throw new Error(`[大肥鱼] 没有动作「${name}」，可用：${Object.keys(CLIPS).join(' ')}`); return c; }

export function solve(name: string): Pose[] {
  const hit = solved.get(name); if (hit) return hit;
  const c = get(name), total = clipLength(name), hold = c.hold ?? c.dur, n = Math.round(total * RATE), h = Math.round(hold * RATE);
  const at = (i: number) => { let t = i / RATE; if (c.hold) { if (t >= total) t = c.dur + ((t - c.dur) % hold); } else t = ((t % c.dur) + c.dur) % c.dur; return { ...REST, ...c.pose(t) } as Pose; };
  type V = { x: number; v: number }; const mk = (): V => ({ x: 0, v: 0 });
  const st = { hair: mk(), hair2: mk(), hairY: mk(), aho: mk(), ear: mk(), sk: mk(), fl: mk(), tail: mk(), tail2: mk() };
  const spr = (s: V, target: number, k: number, d: number, dt: number) => { s.v += ((target - s.x) * k - s.v * d) * dt; s.x += s.v * dt; };
  const out: Pose[] = [], warm = c.hold ? 0 : n * 4, end = c.hold ? n + h * 2 : warm + n;
  const headX = (p: Pose) => (p.flip ? -1 : 1) * (p.x + p.hipX * 0.8 + p.headX + p.torso * 150 + p.head * 190 + p.lean * 600 + p.yaw * 34);
  const yaw = name === 'spin' ? 1 : 0, cyc = Math.max(1, Math.round((c.hold ? hold : c.dur) / 1.6));
  let prev = at(0);
  for (let i = 0; i < end; i++) {
    const p = at(i), dt = 1 / RATE, same = p.view === prev.view && p.flip === prev.flip;
    const vx = same ? (headX(p) - headX(prev)) / dt : 0, vy = (p.y + p.headY + p.hipY - prev.y - prev.headY - prev.hipY) / dt, bx = same ? (p.x + p.hipX * 1.2 + p.torso * 260 - prev.x - prev.hipX * 1.2 - prev.torso * 260) / dt : 0;
    const run = name === 'run_side' ? 0.42 : name === 'walk_side' ? 0.17 : 0, ph = (TAU * cyc * (i / RATE - (c.hold ? c.dur : 0))) / (c.hold ? hold : c.dur), am = Math.sin(ph) * 0.028;
    for (let q = 0; q < 2; q++) {
      const d = dt / 2;
      spr(st.hair, cl(-vx * 0.0021, -0.5, 0.5) + run * 0.7 + am, 85, 8.5, d);
      spr(st.hair2, st.hair.x * 1.25 + run * 0.5 + Math.sin(ph - 0.9) * 0.035, 52, 6.2, d);
      spr(st.hairY, cl(vy * 0.00115, -0.3, 0.75) + yaw * 0.62 + run * 0.35, 80, 9, d);
      spr(st.aho, cl(-vx * 0.0016 - vy * 0.00035, -0.45, 0.45) + am * 0.8, 210, 6.5, d);
      spr(st.ear, cl(vy * 0.0011, -0.4, 0.5) + p.ear * -1 + yaw * 0.25 + run * 0.4, 130, 8, d);
      spr(st.sk, cl(-bx * 0.0032, -0.8, 0.8) + run * 0.5, 95, 7.5, d);
      spr(st.fl, cl(vy * 0.0013, -0.35, 0.9) + yaw * 1.05, 90, 8, d);
      spr(st.tail, cl(-bx * 0.0026, -0.5, 0.5) + Math.sin(ph) * 0.09 + (yaw ? -0.35 : 0) + p.pitch * -0.05, 60, 6, d);
      spr(st.tail2, st.tail.x * 1.1 + Math.sin(ph - 1) * 0.12 + cl(vy * 0.0008, -0.3, 0.3), 46, 5, d);
    }
    prev = p;
    const g: Pose = { ...p, hair: st.hair.x, hair2: st.hair2.x, hairY: st.hairY.x, ahoge: st.aho.x, ear: st.ear.x, skirt: st.sk.x, flare: st.fl.x, tail: st.tail.x, tail2: st.tail2.x, phase: ph };
    if (c.hold) { if (i < n) out.push(g); else if (i >= n + h) { const j = Math.round(c.dur * RATE) + (i - n - h); const k = sm((i - n - h) / 20); out[j] = blend(out[j], g, k); } } else if (i >= warm) out.push(g);
  }
  solved.set(name, out); return out;
}
const KEYS = (Object.keys(REST) as (keyof Pose)[]).filter((k) => typeof REST[k] === 'number' && k !== 'flip' && k !== 'phase');
/** 两个姿势之间按骨骼过渡（不是叠图，不会出重影） */
export function blend(a: Pose, b: Pose, k: number): Pose {
  if (k <= 0) return a; if (k >= 1) return b;
  const o = { ...(k < 0.5 ? a : b) } as Pose;
  if (a.view === b.view && a.flip === b.flip) for (const q of KEYS) (o as unknown as Record<string, number>)[q] = mix(a[q] as number, b[q] as number, k);
  if (a.phase !== b.phase) o.phase = k < 0.5 ? a.phase : b.phase;
  return o;
}
/** 取某个动作在第 t 秒的姿势；单次动作播完自动进入保持段，不会定死 */
export function poseAt(name: string, t: number): Pose {
  const c = get(name), fr = solve(name), n = fr.length, s = Math.round(c.dur * RATE);
  let f = (Number.isFinite(t) ? t : 0) * RATE;
  if (!c.hold) f = ((f % n) + n) % n; else { f = Math.max(0, f); if (f >= n) f = s + ((f - s) % (n - s)); }
  const i = Math.floor(f), j = i + 1 < n ? i + 1 : c.hold ? s : 0;
  return blend(fr[i], fr[j], f - i);
}
/** 老代码传的是「第几格」：换算成秒 */
export function secondsFromOldFrame(name: string, f: number, oldCount = CLIPS[name]?.old ?? 8): number { return (f / oldCount) * get(name).dur; }
