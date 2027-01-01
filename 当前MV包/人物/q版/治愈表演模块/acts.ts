// 治愈表演 · 动作库与时间线
// 规则（对应「不多动」）：
//   1. 呼吸 4 秒一轮，吸短呼长；没有任何部位用高频正弦抖动。
//   2. 眼睛先到，头晚 0.16 秒，身体再晚 0.34 秒；到位后至少停 1.5 秒。
//   3. 脚钉在地上，重心从胯往上传，不再把整张纸片拿去旋转。
//   4. 头发 / 裙摆 / 呆毛 / 鳍耳 / 尾巴 / 发带全部由弹簧跟随，不手 K。
// 全部是时间的纯函数：跳帧、倒放、逐帧导出结果一致。
import { REST, type Frame, type Params } from './puppet';

export type CharId = 'whale' | 'claude' | 'bigfish';
type Part = Partial<Params>;
/** 姿势关键帧：[动作内秒数, 姿势名, 是否翻面] */
type Key = [number, string, number?];
export interface Act {
  label: string; note: string;
  /** 循环动作：一轮秒数。单次动作：进入段秒数，播完停在 hold 循环里 */
  dur: number; hold?: number;
  arts: Key[]; fade?: number; pose: (t: number) => Part;
}

const TAU = Math.PI * 2;
const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (x: number) => { const k = cl(x); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const S = (t: number, per: number, ph = 0) => Math.sin(TAU * (t / per + ph));
/** 关键帧曲线，段间缓入缓出 */
const K = (t: number, ks: [number, number][]) => {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) return mix(ks[i - 1][1], ks[i][1], sm((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0])));
  return ks[ks.length - 1][1];
};
/** 呼吸：吸气占四成，呼气更长 */
export const breath = (t: number, per = 4) => { const u = (((t / per) % 1) + 1) % 1; return u < 0.42 ? 0.5 - 0.5 * Math.cos((Math.PI * u) / 0.42) : 0.5 + 0.5 * Math.cos((Math.PI * (u - 0.42)) / 0.58); };
/** 眨眼：0.08 秒合上，停一下，0.17 秒慢慢睁开 */
const blink = (t: number, ...at: number[]) => { let v = 0; for (const a of at) { const d = t - a; if (d > 0 && d < 0.3) v = Math.max(v, d < 0.08 ? sm(d / 0.08) : d < 0.13 ? 1 : 1 - sm((d - 0.13) / 0.17)); } return v; };
/** 看向：眼 → 头 → 身，依次延迟 */
const look = (t: number, ks: [number, number][], head = 0.5, body = 2.5): Part => { const g = K(t, ks), h = K(t - 0.16, ks), b = K(t - 0.34, ks); return { gx: g, yaw: h * head, head: h * 0.016, sway: b * body }; };
/** 开口：一字一停，不连续抖动 */
const syl = (t: number, beat = 1) => { const u = ((t / beat) % 1 + 1) % 1, n = Math.floor(t / beat), a = [1.15, 0.8, 1.3, 0.6, 1.05, 0.9, 1.25, 0.35][((n % 8) + 8) % 8]; return mix(0.32, a, u < 0.22 ? sm(u / 0.22) : 1 - 0.75 * sm((u - 0.45) / 0.5)); };
const add = (...ps: Part[]): Part => { const o: Record<string, number> = {}; for (const p of ps) for (const [k, v] of Object.entries(p)) o[k] = (o[k] ?? 0) + (v as number); return o as Part; };
/** 所有动作的底子：呼吸 + 极慢的重心移动 */
const base = (t: number, per = 8, amp = 1): Part => { const b = breath(t, per / Math.max(1, Math.round(per / 4))); return { br: b, sway: S(t, per) * 2.6 * amp, hip: S(t, per, 0.06) * 1.6 * amp, head: S(t, per, -0.1) * 0.014 * amp, aL: (b - 0.5) * 0.03, aR: -(b - 0.5) * 0.03 }; };
/** 一小步：脚交替抬起，重心压向支撑脚 */
const step = (t: number, per: number, lift: number): Part => { const s = S(t, per), c = Math.abs(s); return { lL: Math.max(0, s) * lift, lR: Math.max(0, -s) * lift, sway: s * 4.5, hip: s * 3, head: -s * 0.018, y: -c * 3.2, br: 0.4, aL: -s * 0.05, aR: -s * 0.05, eye: blink(t, per * 0.3) }; };
const side = (t: number, per: number): Part => { const c = Math.cos((TAU * 2 * t) / per); return { y: -2.6 + c * 2.6, head: 0.01 - S(t, per / 2) * 0.006, aL: S(t, per) * 0.06, br: 0.4 }; };

const turn = (t: number, at: number[]) => { let v = 0; for (const a of at) v = Math.max(v, 1 - sm(Math.abs(t - a) / 0.3)); return 1 - 0.2 * v; };

function fishActs(main: string): Record<string, Act> {
  const I = main;
  return {
    idle: { label: '呼吸待机', note: '慢呼吸，偶尔看一眼旁边', dur: 8, arts: [[0, I]], pose: (t) => add(base(t), look(t, [[2.6, 0], [3.0, 0.85], [5.2, 0.85], [5.7, 0]]), { eye: 0.06 + blink(t, 1.3, 2.62, 6.5), mouth: 0.5 + breath(t) * 0.5 }) },
    hum: { label: '闭眼哼歌', note: '双手合在心口，跟着拍子轻轻晃', dur: 8, arts: [[0, 'fish_hum']], pose: (t) => add(base(t, 8, 1.5), { head: S(t, 4) * 0.032, hdy: -breath(t) * 2.2, pitch: S(t, 4, 0.12) * 0.25, blush: 0.5 }) },
    sing: { label: '轻声唱', note: '一字一停的口型，重心慢慢挪', dur: 8, arts: [[0, 'fish_sing']], pose: (t) => add(base(t, 8, 2), { mouth: syl(t), head: S(t, 4) * 0.026, aR: S(t, 4, -0.08) * 0.1, pitch: -syl(t) * 0.2 }) },
    wave: { label: '小幅挥手', note: '摆三下就停，手腕带动，肩不动', dur: 5, arts: [[0, 'fish_wave']], pose: (t) => { const e = sm((t - 0.3) / 0.4) * (1 - sm((t - 2.5) / 0.7)); return add(base(t, 5), { aL: Math.sin(TAU * 1.15 * (t - 0.3)) * 0.2 * e, head: 0.025 * e, yaw: -0.25 * e, gx: -0.25 * e, eye: blink(t, 3.3), mouth: 0.55 + 0.5 * e, blush: 0.3 * e }); } },
    point: { label: '递出去', note: '先收一下再送出，送到后稳稳托住', dur: 1.3, hold: 8, arts: [[0, I], [0.3, 'fish_offer']], pose: (t) => { const k = K(t, [[0, 0], [0.28, -0.5], [0.95, 1.12], [1.3, 1]]); return add(base(Math.max(0, t - 1.3)), { sway: 6 * k, hip: 3 * k, yaw: 0.35 * k, gx: 0.3 * cl(k), aL: 0.05 * (1 - k), aR: 0.06 * (1 - k), eye: blink(t, 0.22, 4.2, 7.6), mouth: 0.6 + 0.4 * breath(t), blush: 0.3 }); } },
    eat: { label: '捧碗吃饭', note: '捧近、抿一口、满足地歇一会儿', dur: 8, arts: [[0, 'fish_eat']], pose: (t) => { const b = K(t, [[0.4, 0], [1.1, 1], [1.9, 1], [2.6, 0]]), c = sm((t - 2.5) / 0.3) * (1 - sm((t - 5.0) / 0.5)); return add(base(t), { hdy: -7 * b, pitch: 0.55 * b, hy: 2.5 * b, mouth: 1 - 0.55 * b - c * 0.35 * (0.5 - 0.5 * Math.cos(TAU * 1.25 * t)), head: 0.03 * sm((t - 5) / 0.8) * (1 - sm((t - 7.2) / 0.7)), blush: 0.3 + 0.5 * c }); } },
    hop: { label: '轻轻一跳', note: '蹲一下、飘起来、落地缓住', dur: 3.2, fade: 0.16, arts: [[0, I], [0.46, 'fish_jump'], [1.22, I]], pose: (t) => { const a = cl((t - 0.48) / 0.74), air = t > 0.48 && t < 1.22 ? 4 * a * (1 - a) : 0; return add(base(t, 3.2, 0.4), { y: -30 * air, sq: 1 + K(t, [[0, 0], [0.34, -0.045], [0.5, 0.025], [0.9, 0], [1.2, 0.01], [1.36, -0.04], [1.66, 0.008], [2, 0]]), pitch: K(t, [[0, 0], [0.34, 0.4], [0.7, -0.3], [1.36, 0.45], [1.9, 0]]), aL: -air * 0.1, aR: air * 0.1, eye: K(t, [[0.1, 0], [0.34, 0.5], [0.46, 1], [1.24, 1], [1.5, 0]]) + blink(t, 2.5), blush: 0.6 }); } },
    nod: { label: '慢慢点头', note: '点两下，第二下更轻', dur: 2.6, hold: 8, arts: [[0, I]], pose: (t) => { const n = K(t, [[0, 0], [0.15, -0.12], [0.6, 1], [1.1, 0.1], [1.55, 0.6], [2.1, 0]]); return add(base(Math.max(0, t - 2.6)), { pitch: n * 0.95, hy: n * 5, eye: 0.06 + 0.75 * sm(n * 1.3) + blink(t, 5.4, 9), mouth: 0.45, blush: 0.4 * cl(n) }); } },
    shake: { label: '嘴硬别过脸', note: '扭头，过一会儿偷看一眼', dur: 1, hold: 8, arts: [[0, I], [0.22, 'fish_pout']], pose: (t) => { const k = sm(t / 0.9), h = Math.max(0, t - 1), pk = K(h, [[2.6, 0], [2.9, 1], [4.1, 1], [4.5, 0]]); return add(base(h), { yaw: -0.4 * k + 0.25 * K(h - 0.2, [[2.6, 0], [2.9, 1], [4.1, 1], [4.5, 0]]), gx: -0.5 * k + 1.3 * pk, head: -0.012 * k, sway: -3 * k, eye: blink(t, 0.16, 3.5, 7.4), blush: 0.35 * k + 0.4 * pk }); } },
    bow: { label: '鞠躬', note: '低头停住，再慢慢起身', dur: 4, hold: 8, arts: [[0, I], [0.36, 'fish_bow'], [2.9, I]], pose: (t) => { const b = K(t, [[0, 0], [0.2, -0.1], [0.9, 1], [2.2, 1], [3.2, 0]]); return add(base(Math.max(0, t - 4)), { pitch: 0.7 * b, hy: 7 * b, sq: 1 - 0.014 * b, eye: K(t, [[0.1, 0], [0.4, 1], [2.8, 1], [3.3, 0]]) + blink(t, 6.1, 9.8), br: 0.3 * b }); } },
    sway: { label: '随歌轻摆', note: '胯先走，头最后到', dur: 8, arts: [[0, 'fish_hum']], pose: (t) => add(base(t), { sway: S(t, 4) * 9, hip: S(t, 4, 0.07) * 6, head: -S(t, 4, -0.09) * 0.042, y: -Math.abs(S(t, 4)) * 1.5, yaw: S(t, 4, -0.1) * 0.22, blush: 0.4 }) },
    surprise: { label: '微微一惊', note: '只弹一下就收住，随后眨两次眼', dur: 1, hold: 8, fade: 0.14, arts: [[0, I], [0.14, 'fish_shock']], pose: (t) => { const j = K(t, [[0, 0], [0.12, -0.25], [0.3, 1], [0.62, 0]]), k = sm((t - 0.1) / 0.25); return add(base(Math.max(0, t - 1)), { y: -7 * cl(j), sq: 1 + 0.02 * j, pitch: -0.3 * k, hy: -2 * k, eye: blink(t, 0.06, 1.7, 2.15, 6.4), mouth: 0.7 + 0.35 * k * (1 - 0.4 * sm((t - 1.2) / 0.6)), blush: 0.25 }); } },
    sad: { label: '低落', note: '头慢慢沉下去，叹一口长气', dur: 1.5, hold: 8, arts: [[0, I], [0.4, 'fish_cry']], pose: (t) => { const k = sm(t / 1.4), h = Math.max(0, t - 1.5), sg = K(h, [[3, 0], [4, 1], [5.6, -0.3], [7, 0]]); return add(base(h, 8, 0.6), { pitch: 0.45 * k - 0.2 * sg, hy: 4 * k - 3 * sg, head: 0.02 * k, br: sg * 0.6, eye: 0.2 * k + blink(t, 0.3, 4, 7.2), sq: 1 - 0.006 * k, mouth: 1 }); } },
    spin: { label: '慢慢转一圈', note: '转身时收窄，裙摆最后停', dur: 4.4, fade: 0.2, arts: [[0, I], [0.7, 'fish_walk1'], [1.2, 'fish_back'], [1.75, 'fish_walk1', 1], [2.25, 'fish_twirl'], [3.6, I]], pose: (t) => add({ br: breath(t, 4.4) }, { sx: turn(t, [0.78, 1.28, 1.83, 2.33]), y: -Math.sin(Math.PI * cl((t - 0.5) / 2.2)) * 7, sway: K(t, [[0, 0], [0.5, -5], [1.5, 4], [2.6, 3], [3.6, 0]]), aL: K(t, [[2.2, 0], [2.8, 0.08], [3.6, 0]]), aR: -K(t, [[2.2, 0], [2.8, 0.08], [3.6, 0]]), eye: blink(t, 0.55, 3.5), wind: 1.6, blush: 0.3 }) },
    shiver: { label: '怕冷抱紧', note: '缩一下、抱紧玩偶、慢慢暖过来', dur: 8, arts: [[0, 'fish_hug']], pose: (t) => { const e = sm((t - 0.4) / 0.2) * (1 - sm((t - 0.9) / 0.5)) + 0.6 * sm((t - 3.1) / 0.2) * (1 - sm((t - 3.5) / 0.4)); return add(base(t, 8, 0.6), { x: Math.sin(TAU * 6 * t) * 0.8 * e, hy: 4 * sm(t / 0.5) * (1 - sm((t - 6.5) / 1.3)), hdy: -3 * sm((t - 1.6) / 1) * (1 - sm((t - 6.6) / 1.2)), sq: 1 - 0.008 * e, eye: 0.15 + 0.3 * e + blink(t, 2.2, 6.2), blush: 0.3 }); } },
    hug: { label: '抱着小鲸鱼', note: '抱紧一点，脸蹭过去', dur: 8, arts: [[0, 'fish_hug']], pose: (t) => { const q = K(t, [[1.2, 0], [2.2, 1], [4.6, 1], [6, 0]]); return add(base(t, 8, 1.3), { hdy: -3.5 * q, hdx: 1.5 * q, head: -0.045 * q, eye: 0.1 + K(t, [[1.3, 0], [2, 0.9], [4.4, 0.9], [5, 0]]) + blink(t, 6.9), blush: 0.3 + 0.5 * q }); } },
    sleep: { label: '坐着睡着', note: '呼吸更深，头一点点沉', dur: 8, arts: [[0, 'fish_sleep']], pose: (t) => { const n = K(t, [[0, 0], [5, 1], [5.5, 0.1], [6.4, 0]]); return { br: breath(t) * 1.5, hy: 3.5 * n, head: -0.03 * n, pitch: 0.35 * n, mouth: 0.8 + breath(t) * 0.4, wind: 0.5, blush: 0.25 }; } },
    think: { label: '歪头想', note: '视线先飘走，想到了再收回来', dur: 8, arts: [[0, 'fish_think']], pose: (t) => add(base(t), { gx: K(t, [[1, 0], [1.4, 0.7], [3.6, 0.7], [4, -0.6], [6, -0.6], [6.5, 0]]), gy: K(t, [[1, 0], [1.4, -0.7], [6, -0.7], [6.5, 0]]), head: K(t - 0.2, [[1, 0], [1.6, 0.025], [3.6, 0.025], [4.3, -0.025], [6, -0.025], [6.8, 0]]), eye: blink(t, 0.9, 3.7, 6.2) }) },
    laugh: { label: '掩嘴轻笑', note: '肩膀抖三下，随后长长呼一口气', dur: 5, arts: [[0, 'fish_laugh']], pose: (t) => { const e = sm((t - 0.2) / 0.2) * (1 - sm((t - 1.5) / 0.8)); return add(base(t, 5), { y: -Math.abs(Math.sin(TAU * 1.1 * t)) * 2.6 * e, pitch: 0.25 * e, head: 0.03 * e, mouth: 0.7 + 0.35 * e, blush: 0.4 + 0.4 * e }); } },
    gaze: { label: '抬头看星星', note: '眼睛发亮，视线慢慢划过天空', dur: 8, arts: [[0, 'fish_gaze']], pose: (t) => add(base(t), { gx: K(t, [[1.5, -0.3], [3.2, 0.6], [5.4, 0.6], [7.2, -0.3]]), gy: -0.35, yaw: K(t - 0.25, [[1.5, -0.1], [3.2, 0.25], [5.4, 0.25], [7.2, -0.1]]), pitch: -0.3 - 0.12 * breath(t), hdy: -1.5 * breath(t), eye: blink(t, 1.45, 5.3), blush: 0.3 }) },
    twirl: { label: '展臂慢旋', note: '手臂先落，裙摆后停', dur: 8, arts: [[0, 'fish_twirl']], pose: (t) => add(base(t, 8, 1.6), { aL: S(t, 4) * 0.07, aR: -S(t, 4, 0.05) * 0.07, head: S(t, 4, -0.12) * 0.03, y: -breath(t) * 3, wind: 1.5, blush: 0.3 }) },
    yawn: { label: '打哈欠', note: '越张越大，收住后眯一会儿眼', dur: 5.5, arts: [[0, I], [0.7, 'fish_yawn'], [3.5, I]], fade: 0.3, pose: (t) => { const y = K(t, [[0.7, 0.35], [1.7, 1.25], [2.5, 1.2], [3.3, 0.3]]); return add({ br: K(t, [[0, 0], [1.8, 1.5], [3.4, 0], [5.5, 0]]) }, { mouth: t < 0.75 || t > 3.55 ? 0.6 : y, pitch: -0.35 * K(t, [[0.5, 0], [1.7, 1], [3.3, 0]]), aR: -0.07 * K(t, [[0.8, 0], [1.9, 1], [3.2, 0]]), head: 0.02 * K(t, [[0.8, 0], [1.9, 1], [3.2, 0]]), eye: K(t, [[0.1, 0.05], [0.6, 1], [3.5, 1], [4.2, 0.4], [5.1, 0.05], [5.5, 0.05]]) }); } },
    glow: { label: '捧着光', note: '低头看着掌心，轻轻托高', dur: 8, arts: [[0, 'fish_glow']], pose: (t) => add(base(t), { hdy: -5 * K(t, [[1, 0], [2.6, 1], [5, 1], [6.8, 0]]), gy: K(t, [[1, 0.4], [2.6, 0.05], [5, 0.05], [6.8, 0.4]]), pitch: K(t, [[1, 0.3], [2.8, 0], [5.2, 0], [7, 0.3]]), eye: blink(t, 0.95, 4.6), blush: 0.35 }) },
    dance: { label: '慢舞', note: '两拍一个姿势，衔接处重心带过去', dur: 12, fade: 0.36, arts: [[0, 'fish_sing'], [3, 'fish_twirl'], [6, 'fish_hum'], [9, 'fish_gaze']], pose: (t) => add(base(t, 6), { sway: S(t, 6, -0.02) * 9, hip: S(t, 6, 0.06) * 6, head: -S(t, 6, -0.08) * 0.03, y: -Math.abs(S(t, 6)) * 4, mouth: syl(t) * 0.9, wind: 1.5, blush: 0.4 }) },
    look: { label: '左右看看', note: '眼到、头到、身到，每边停两秒', dur: 8, arts: [[0, I]], pose: (t) => add(base(t, 8, 0.4), look(t, [[0.5, 0], [0.9, -1], [3, -1], [3.5, 1], [5.8, 1], [6.3, 0]], 0.6, 4), { eye: blink(t, 0.5, 3.15, 6), mouth: 0.45 }) },
    walk: { label: '正面小步走', note: '抬脚交替，重心压向支撑脚', dur: 1.44, arts: [[0, I]], pose: (t) => step(t, 1.44, 15) },
    walk_back: { label: '背面走', note: '新画的八帧背面走路循环', dur: 1.6, fade: 0.001, arts: [[0, 'fish_bw0'], [0.2, 'fish_bw1'], [0.4, 'fish_bw2'], [0.6, 'fish_bw3'], [0.8, 'fish_bw4'], [1.0, 'fish_bw5'], [1.2, 'fish_bw6'], [1.4, 'fish_bw7']], pose: () => ({ br: 0.3, wind: 0.9 }) },
    idle_back: { label: '背面待机', note: '只剩呼吸和发梢', dur: 8, arts: [[0, 'fish_back']], pose: (t) => base(t, 8, 1.3) },
    walk_side: { label: '侧面走', note: '新画的八帧侧面走路循环', dur: 1.6, fade: 0.001, arts: [[0, 'fish_sw0'], [0.2, 'fish_sw1'], [0.4, 'fish_sw2'], [0.6, 'fish_sw3'], [0.8, 'fish_sw4'], [1.0, 'fish_sw5'], [1.2, 'fish_sw6'], [1.4, 'fish_sw7']], pose: () => ({ br: 0.3, wind: 0.9 }) },
    run_side: { label: '侧面小跑', note: '同一套八帧中间帧加快播', dur: 0.96, fade: 0.001, arts: [[0, 'fish_sw0'], [0.12, 'fish_sw1'], [0.24, 'fish_sw2'], [0.36, 'fish_sw3'], [0.48, 'fish_sw4'], [0.6, 'fish_sw5'], [0.72, 'fish_sw6'], [0.84, 'fish_sw7']], pose: () => ({ br: 0.5, wind: 1.5, lean: 0.03 }) },
  };
}
const C = 'claude_idle';
const claude: Record<string, Act> = {
  idle: { label: '呼吸待机', note: '站得很稳，只有目光在走', dur: 8, arts: [[0, C]], pose: (t) => add(base(t, 8, 0.8), look(t, [[2.8, 0], [3.2, -0.8], [5.6, -0.8], [6.1, 0]], 0.4, 2), { eye: 0.05 + blink(t, 1.5, 2.85, 6.9), hdy: -breath(t) * 1.2 }) },
  hum: { label: '闭眼哼歌', note: '手按在心口，口型一字一停', dur: 8, arts: [[0, 'claude_hum']], pose: (t) => add(base(t, 8, 1.4), { mouth: syl(t, 1), head: S(t, 4) * 0.026, pitch: -syl(t, 1) * 0.18, blush: 0.3 }) },
  curtsy: { label: '提裙行礼', note: '慢慢沉下去，停住，再起来', dur: 4.4, hold: 8, arts: [[0, C], [0.5, 'claude_curtsy'], [3.2, C]], fade: 0.26, pose: (t) => { const b = K(t, [[0, 0], [0.3, -0.1], [1.2, 1], [2.5, 1], [3.5, 0]]); return add(base(Math.max(0, t - 4.4), 8, 0.8), { sq: 1 - 0.028 * b, pitch: 0.5 * b, hy: 4 * b, head: 0.03 * b, aL: 0.06 * b, aR: -0.06 * b, eye: K(t, [[0.1, 0], [0.5, 1], [3.2, 1], [3.7, 0]]) + blink(t, 6.2, 10), blush: 0.3 * cl(b) }); } },
  read: { label: '看书', note: '目光一行行走，读到一半抬头想想', dur: 8, arts: [[0, 'claude_read']], pose: (t) => { const u = K(t, [[4.6, 0], [5.1, 1], [6.8, 1], [7.4, 0]]), r = K(t, [[0.2, -0.7], [1.9, 0.7], [2.1, -0.7], [4.3, 0.7], [4.7, 0], [7.4, 0], [8, -0.7]]); return add(base(t, 8, 0.7), { gx: r, gy: 0.65 * (1 - u), pitch: 0.3 * (1 - u) - 0.1 * u, yaw: r * 0.1, hdy: -breath(t) * 1.6, head: 0.02 * u, eye: 0.16 * (1 - u) + blink(t, 2, 4.6, 7.2) }); } },
  tilt: { label: '托腮歪头', note: '头一点点靠过去，安静看着你', dur: 1, hold: 8, arts: [[0, C], [0.3, 'claude_think']], fade: 0.26, pose: (t) => { const k = sm(t / 1), h = Math.max(0, t - 1); return add(base(h), { head: -0.03 * k - 0.014 * S(h, 8), gx: 0.1, eye: 0.08 + blink(t, 0.25, 3.4, 7.6), pitch: 0.12 * k, blush: 0.3 * k }); } },
  nod: { label: '点头答应', note: '闭眼笑着点一下，再点一下', dur: 2.6, hold: 8, arts: [[0, C], [0.3, 'claude_agree']], pose: (t) => { const n = K(t, [[0, 0], [0.2, -0.1], [0.8, 1], [1.3, 0.15], [1.75, 0.55], [2.3, 0]]); return add(base(Math.max(0, t - 2.6)), { pitch: 0.75 * n, hy: 4 * n, aL: -0.04 * n + 0.02 * S(t, 4), eye: K(t, [[0.1, 0], [0.34, 1]]), blush: 0.4 }); } },
  shake: { label: '温和拒绝', note: '掌心推出去就停，不来回甩头', dur: 1.1, hold: 8, arts: [[0, C], [0.3, 'claude_refuse']], pose: (t) => { const k = sm(t / 1); return add(base(Math.max(0, t - 1.1), 8, 0.7), { sway: -4 * k, yaw: 0.2 * k, head: 0.02 * k, aL: 0.06 * (1 - k) + 0.02 * S(t, 4), eye: K(t, [[0.1, 0], [0.34, 1]]) }); } },
  petri: { label: '怔住', note: '整个人停住一秒半，再慢慢呼出来', dur: 0.9, hold: 8, fade: 0.14, arts: [[0, C], [0.14, 'claude_petri']], pose: (t) => { const h = Math.max(0, t - 0.9), r = sm((h - 1.5) / 1.2) * (1 - sm((h - 6.6) / 1.4)); return { y: -5 * K(t, [[0, 0], [0.28, 1], [0.55, 0]]), pitch: -0.25, hy: -2 + 2 * r, br: r * breath(h - 1.5), eye: blink(t, 0.05, 2.5, 2.95, 6.8), mouth: 1 - 0.35 * r, aL: 0.03 * r, aR: -0.03 * r, sway: S(h, 8) * 2 * r, wind: 0.3 + 0.7 * r }; } },
  lookaround: { label: '远望', note: '先看看右边，再搭手往左望，停三秒', dur: 8, arts: [[0, C], [1.9, 'claude_look'], [6.2, C]], fade: 0.3, pose: (t) => add(base(t, 8, 0.6), { gx: K(t, [[0.3, 0], [0.7, 0.9], [1.5, 0.9], [1.85, -0.2], [2.6, -0.5], [5, -0.5], [5.8, 0]]), yaw: K(t - 0.16, [[0.3, 0], [0.8, 0.5], [1.5, 0.5], [2, -0.15], [5.2, -0.3], [6.2, 0]]), sway: K(t - 0.34, [[0.3, 0], [0.9, 2.5], [1.5, 2.5], [2.3, -4], [5.4, -4], [6.3, 0]]), eye: blink(t, 1.72, 4.1, 6.05) }) },
  sad: { label: '悄悄擦泪', note: '低头，手慢慢抹一下，再深呼吸', dur: 1.5, hold: 8, arts: [[0, C], [0.4, 'claude_cry']], fade: 0.3, pose: (t) => { const k = sm(t / 1.4), h = Math.max(0, t - 1.5), sg = K(h, [[3.4, 0], [4.4, 1], [6, 0]]); return add(base(h, 8, 0.6), { pitch: 0.4 * k - 0.15 * sg, hy: 3.5 * k - 2.5 * sg, head: -0.02 * k + 0.012 * S(h, 4), br: sg * 0.6, eye: 0.15 * k + blink(t, 0.34, 4.4, 8) }); } },
  hop: { label: '轻轻一跳', note: '裙摆先起，头发最后落', dur: 3.2, fade: 0.16, arts: [[0, C], [0.46, 'claude_jump'], [1.2, C]], pose: (t) => { const a = cl((t - 0.48) / 0.72), air = t > 0.48 && t < 1.2 ? 4 * a * (1 - a) : 0; return add(base(t, 3.2, 0.4), { y: -24 * air, sq: 1 + K(t, [[0, 0], [0.34, -0.035], [0.5, 0.02], [0.9, 0], [1.18, 0.008], [1.34, -0.032], [1.64, 0.006], [2, 0]]), pitch: K(t, [[0, 0], [0.34, 0.35], [0.7, -0.25], [1.34, 0.4], [1.9, 0]]), aL: air * 0.08, aR: -air * 0.08, eye: K(t, [[0.1, 0], [0.34, 0.5], [0.46, 1], [1.24, 1], [1.5, 0]]) + blink(t, 2.5), blush: 0.5 }); } },
  tea: { label: '喝茶', note: '端起、闻一闻、放下时舒一口气', dur: 8, arts: [[0, 'claude_tea']], pose: (t) => { const s = K(t, [[0.6, 0], [1.9, 1], [3.6, 1], [5, 0]]), r = K(t, [[4.6, 0], [5.6, 1], [7, 1], [7.9, 0]]); return add(base(t, 8, 0.7), { hdy: -8 * s, pitch: 0.4 * s - 0.25 * r, hy: 2 * s - 2 * r, head: 0.025 * r, br: 0.4 * r, blush: 0.25 + 0.4 * r }); } },
  sleep: { label: '抱书打盹', note: '头慢慢歪下去，惊一下又睡着', dur: 8, arts: [[0, 'claude_sleep']], pose: (t) => { const n = K(t, [[0, 0], [5, 1], [5.5, 0.1], [6.4, 0]]); return { br: breath(t) * 1.4, hy: 3 * n, head: -0.03 * n, pitch: 0.3 * n, hdy: -breath(t) * 1.4, wind: 0.5 }; } },
  wave: { label: '小幅挥手', note: '只动手腕，摆三下就停', dur: 5, arts: [[0, 'claude_wave']], pose: (t) => { const e = sm((t - 0.3) / 0.4) * (1 - sm((t - 2.5) / 0.7)); return add(base(t, 5, 0.8), { aL: Math.sin(TAU * 1.1 * (t - 0.3)) * 0.17 * e, head: -0.02 * e, gx: -0.2 * e, eye: blink(t, 3.3), mouth: 0.5 + 0.5 * e, blush: 0.3 * e }); } },
  sway: { label: '随歌轻摆', note: '胯先走，头最后到', dur: 8, arts: [[0, 'claude_hum']], pose: (t) => add(base(t), { sway: S(t, 4) * 7.5, hip: S(t, 4, 0.07) * 5, head: -S(t, 4, -0.09) * 0.036, yaw: S(t, 4, -0.1) * 0.18, mouth: syl(t) * 0.8, aR: S(t, 4, -0.1) * 0.05, blush: 0.3 }) },
  spin: { label: '慢慢转一圈', note: '转完接一个提裙', dur: 4.6, fade: 0.2, arts: [[0, C], [0.7, 'claude_walk1'], [1.25, 'claude_back'], [1.8, 'claude_walk1', 1], [2.3, 'claude_curtsy'], [3.8, C]], pose: (t) => ({ br: breath(t, 4.6), sx: turn(t, [0.78, 1.33, 1.88, 2.38]), y: -Math.sin(Math.PI * cl((t - 0.5) / 1.9)) * 5, sway: K(t, [[0, 0], [0.5, -4], [1.5, 3], [2.6, 2], [3.6, 0]]), sq: 1 - 0.02 * K(t, [[2.3, 0], [2.9, 1], [3.4, 1], [3.9, 0]]), eye: K(t, [[0.4, 0], [0.55, 0.6], [0.8, 0], [3.6, 0.6], [4.1, 0]]), wind: 1.5 }) },
  walk: { label: '正面小步走', note: '步子更小，肩几乎不动', dur: 1.6, arts: [[0, C]], pose: (t) => step(t, 1.6, 11) },
  walk_side: { label: '侧面走', note: '慢步，一轮两步', dur: 1.68, fade: 0.1, arts: [[0, 'claude_walk0'], [0.42, 'claude_walk1'], [0.84, 'claude_walk2'], [1.26, 'claude_walk1']], pose: (t) => add(side(t, 1.68), { eye: blink(t, 0.5) * 0.9 }) },
  walk_back: { label: '背面走', note: '同正面步态', dur: 1.6, arts: [[0, 'claude_back']], pose: (t) => step(t, 1.6, 11) },
  idle_back: { label: '背面待机', note: '只剩呼吸和发梢', dur: 8, arts: [[0, 'claude_back']], pose: (t) => base(t, 8, 1.1) },
};

/** 大肥鱼（bigfish）：走路包新画的姿势 + 逐帧动作（walk/hop/cry/blink），参数曲线照本鲸版。 */
function bigfishActs(): Record<string, Act> {
  const I = 'bigfish_idle';
  return {
    idle: { label: '呼吸待机', note: '慢呼吸，偶尔看一眼旁边', dur: 8, arts: [[0, I]], pose: (t) => add(base(t), look(t, [[2.6, 0], [3.0, 0.85], [5.2, 0.85], [5.7, 0]]), { eye: 0.06 + blink(t, 1.3, 2.62, 6.5), mouth: 0.5 + breath(t) * 0.5 }) },
    hum: { label: '闭眼哼歌', note: '用眯眼笑姿势轻晃', dur: 8, arts: [[0, 'bigfish_smile']], pose: (t) => add(base(t, 8, 1.5), { head: S(t, 4) * 0.032, hdy: -breath(t) * 2.2, pitch: S(t, 4, 0.12) * 0.25, blush: 0.5 }) },
    smile: { label: '眯眼笑', note: '原画已闭眼笑，轻轻晃', dur: 8, arts: [[0, 'bigfish_smile']], pose: (t) => add(base(t, 8, 1.2), { head: S(t, 4) * 0.02, blush: 0.45 }) },
    sing: { label: '轻声唱', note: '一字一停的口型，重心慢慢挪', dur: 8, arts: [[0, 'bigfish_sing']], pose: (t) => add(base(t, 8, 2), { mouth: syl(t), head: S(t, 4) * 0.026, aR: S(t, 4, -0.08) * 0.1, pitch: -syl(t) * 0.2 }) },
    wave: { label: '小幅挥手', note: '摆三下就停，手腕带动，肩不动', dur: 5, arts: [[0, 'bigfish_wave']], pose: (t) => { const e = sm((t - 0.3) / 0.4) * (1 - sm((t - 2.5) / 0.7)); return add(base(t, 5), { aL: Math.sin(TAU * 1.15 * (t - 0.3)) * 0.2 * e, head: 0.025 * e, yaw: -0.25 * e, gx: -0.25 * e, eye: blink(t, 3.3), mouth: 0.55 + 0.5 * e, blush: 0.3 * e }); } },
    point: { label: '递出去', note: '先收一下再送出，送到后稳稳托住', dur: 1.3, hold: 8, arts: [[0, I], [0.3, 'bigfish_offer']], pose: (t) => { const k = K(t, [[0, 0], [0.28, -0.5], [0.95, 1.12], [1.3, 1]]); return add(base(Math.max(0, t - 1.3)), { sway: 6 * k, hip: 3 * k, yaw: 0.35 * k, gx: 0.3 * cl(k), aL: 0.05 * (1 - k), aR: 0.06 * (1 - k), eye: blink(t, 0.22, 4.2, 7.6), mouth: 0.6 + 0.4 * breath(t), blush: 0.3 }); } },
    eat: { label: '捧碗干饭', note: '捧近、抿一口、满足地歇一会儿', dur: 8, arts: [[0, 'bigfish_eat']], pose: (t) => { const b = K(t, [[0.4, 0], [1.1, 1], [1.9, 1], [2.6, 0]]), c = sm((t - 2.5) / 0.3) * (1 - sm((t - 5.0) / 0.5)); return add(base(t), { hdy: -7 * b, pitch: 0.55 * b, hy: 2.5 * b, mouth: 1 - 0.55 * b - c * 0.35 * (0.5 - 0.5 * Math.cos(TAU * 1.25 * t)), head: 0.03 * sm((t - 5) / 0.8) * (1 - sm((t - 7.2) / 0.7)), blush: 0.3 + 0.5 * c }); } },
    hop: { label: '小跳', note: '预压 → 腾空 → 落地缓冲，约 1.2 秒', dur: 1.2, fade: 0.08, arts: [[0, I], [0.25, 'bigfish_hop0'], [0.5, 'bigfish_hop1'], [0.85, 'bigfish_hop2'], [1.05, I]], pose: (t) => { const a = cl((t - 0.25) / 0.6), air = t > 0.25 && t < 0.85 ? 4 * a * (1 - a) : 0; return add(base(t, 1.2, 0.3), { y: -26 * air, sq: 1 + K(t, [[0, 0], [0.25, -0.04], [0.5, 0.02], [0.85, 0], [1.0, -0.03], [1.2, 0]]), blush: 0.5 }); } },
    bounce: { label: '开心跳定格', note: '跳起定格一下，再落回站姿', dur: 1, hold: 8, fade: 0.18, arts: [[0, I], [0.3, 'bigfish_bounce']], pose: (t) => { const a = cl(t / 0.8), air = t < 0.8 ? 4 * a * (1 - a) : 0; return add(base(Math.max(0, t - 1)), { y: -20 * air, sq: 1 + 0.02 * air, blush: 0.5 }); } },
    blink: { label: '眨眼', note: '逐帧手绘眨眼，身体像素不动', dur: 0.4, fade: 0.05, arts: [[0, I], [0.08, 'bigfish_blink0'], [0.16, 'bigfish_blink1'], [0.24, 'bigfish_blink2'], [0.32, 'bigfish_blink3']], pose: (t) => ({ br: breath(t, 4) * 0.5 }) },
    cry: { label: '流泪', note: '含泪 → 落泪 → 擦泪 → 含泪，约 6.6 秒一轮', dur: 6.6, fade: 0.25, arts: [[0, 'bigfish_cry0'], [1.7, 'bigfish_cry1'], [3.4, 'bigfish_cry2'], [4.4, 'bigfish_cry3'], [5.5, 'bigfish_cry4']], pose: (t) => add(base(t, 6.6, 0.5), { pitch: 0.35, hy: 3, head: 0.015 * S(t, 6.6) }) },
    sad: { label: '低落', note: '头慢慢沉下去，叹一口长气', dur: 1.5, hold: 8, arts: [[0, I], [0.4, 'bigfish_sad']], pose: (t) => { const k = sm(t / 1.4), h = Math.max(0, t - 1.5), sg = K(h, [[3, 0], [4, 1], [5.6, -0.3], [7, 0]]); return add(base(h, 8, 0.6), { pitch: 0.45 * k - 0.2 * sg, hy: 4 * k - 3 * sg, head: 0.02 * k, br: sg * 0.6, eye: 0.2 * k + blink(t, 0.3, 4, 7.2), sq: 1 - 0.006 * k, mouth: 1 }); } },
    bow: { label: '鞠躬', note: '低头停住，再慢慢起身', dur: 4, hold: 8, arts: [[0, I], [0.36, 'bigfish_bow'], [2.9, I]], pose: (t) => { const b = K(t, [[0, 0], [0.2, -0.1], [0.9, 1], [2.2, 1], [3.2, 0]]); return add(base(Math.max(0, t - 4)), { pitch: 0.7 * b, hy: 7 * b, sq: 1 - 0.014 * b, eye: K(t, [[0.1, 0], [0.4, 1], [2.8, 1], [3.3, 0]]) + blink(t, 6.1, 9.8), br: 0.3 * b }); } },
    nod: { label: '慢慢点头', note: '点两下，第二下更轻', dur: 2.6, hold: 8, arts: [[0, I]], pose: (t) => { const n = K(t, [[0, 0], [0.15, -0.12], [0.6, 1], [1.1, 0.1], [1.55, 0.6], [2.1, 0]]); return add(base(Math.max(0, t - 2.6)), { pitch: n * 0.95, hy: n * 5, eye: 0.06 + 0.75 * sm(n * 1.3) + blink(t, 5.4, 9), mouth: 0.45, blush: 0.4 * cl(n) }); } },
    shake: { label: '嘴硬别过脸', note: '扭头，过一会儿偷看一眼', dur: 1, hold: 8, arts: [[0, I], [0.22, 'bigfish_sad']], pose: (t) => { const k = sm(t / 0.9), h = Math.max(0, t - 1); return add(base(h), { yaw: -0.4 * k + 0.25 * K(h - 0.2, [[2.6, 0], [2.9, 1], [4.1, 1], [4.5, 0]]), gx: -0.5 * k + 1.3 * K(h, [[2.6, 0], [2.9, 1], [4.1, 1], [4.5, 0]]), head: -0.012 * k, sway: -3 * k, eye: blink(t, 0.16, 3.5, 7.4), blush: 0.35 * k }); } },
    think: { label: '歪头想', note: '视线先飘走，想到了再收回来', dur: 8, arts: [[0, 'bigfish_moved']], pose: (t) => add(base(t), { gx: K(t, [[1, 0], [1.4, 0.7], [3.6, 0.7], [4, -0.6], [6, -0.6], [6.5, 0]]), gy: K(t, [[1, 0], [1.4, -0.7], [6, -0.7], [6.5, 0]]), head: K(t - 0.2, [[1, 0], [1.6, 0.025], [3.6, 0.025], [4.3, -0.025], [6, -0.025], [6.8, 0]]), eye: blink(t, 0.9, 3.7, 6.2) }) },
    tilt: { label: '歪头', note: '头一点点靠过去，安静看着你', dur: 1, hold: 8, arts: [[0, I], [0.3, 'bigfish_smile']], fade: 0.26, pose: (t) => { const k = sm(t / 1), h = Math.max(0, t - 1); return add(base(h), { head: -0.03 * k - 0.014 * S(h, 8), gx: 0.1, eye: 0.08 + blink(t, 0.25, 3.4, 7.6), pitch: 0.12 * k, blush: 0.3 * k }); } },
    lookaround: { label: '远望', note: '先往右看，再往左望，停三秒', dur: 8, arts: [[0, I], [1.9, 'bigfish_moved'], [6.2, I]], fade: 0.3, pose: (t) => add(base(t, 8, 0.6), { gx: K(t, [[0.3, 0], [0.7, 0.9], [1.5, 0.9], [1.85, -0.2], [2.6, -0.5], [5, -0.5], [5.8, 0]]), yaw: K(t - 0.16, [[0.3, 0], [0.8, 0.5], [1.5, 0.5], [2, -0.15], [5.2, -0.3], [6.2, 0]]), sway: K(t - 0.34, [[0.3, 0], [0.9, 2.5], [1.5, 2.5], [2.3, -4], [5.4, -4], [6.3, 0]]), eye: blink(t, 1.72, 4.1, 6.05) }) },
    look: { label: '左右看看', note: '眼到、头到、身到，每边停两秒', dur: 8, arts: [[0, I]], pose: (t) => add(base(t, 8, 0.4), look(t, [[0.5, 0], [0.9, -1], [3, -1], [3.5, 1], [5.8, 1], [6.3, 0]], 0.6, 4), { eye: blink(t, 0.5, 3.15, 6), mouth: 0.45 }) },
    moved: { label: '感动', note: '捧着手，轻轻晃，安静地开心', dur: 8, arts: [[0, 'bigfish_moved']], pose: (t) => add(base(t, 8, 0.7), { blush: 0.5, head: S(t, 4) * 0.015, pitch: 0.12 }) },
    laugh: { label: '轻笑', note: '肩膀抖三下，随后长长呼一口气', dur: 5, arts: [[0, 'bigfish_smile']], pose: (t) => { const e = sm((t - 0.2) / 0.2) * (1 - sm((t - 1.5) / 0.8)); return add(base(t, 5), { y: -Math.abs(Math.sin(TAU * 1.1 * t)) * 2.6 * e, pitch: 0.25 * e, head: 0.03 * e, mouth: 0.7 + 0.35 * e, blush: 0.4 + 0.4 * e }); } },
    hug: { label: '抱着小鲸鱼', note: '抱紧一点，脸蹭过去', dur: 8, arts: [[0, 'bigfish_hug']], pose: (t) => { const q = K(t, [[1.2, 0], [2.2, 1], [4.6, 1], [6, 0]]); return add(base(t, 8, 1.3), { hdy: -3.5 * q, hdx: 1.5 * q, head: -0.045 * q, eye: 0.1 + K(t, [[1.3, 0], [2, 0.9], [4.4, 0.9], [5, 0]]) + blink(t, 6.9), blush: 0.3 + 0.5 * q }); } },
    shiver: { label: '怕冷抱紧', note: '缩一下、抱紧玩偶、慢慢暖过来', dur: 8, arts: [[0, 'bigfish_hug']], pose: (t) => { const e = sm((t - 0.4) / 0.2) * (1 - sm((t - 0.9) / 0.5)) + 0.6 * sm((t - 3.1) / 0.2) * (1 - sm((t - 3.5) / 0.4)); return add(base(t, 8, 0.6), { x: Math.sin(TAU * 6 * t) * 0.8 * e, hy: 4 * sm(t / 0.5) * (1 - sm((t - 6.5) / 1.3)), hdy: -3 * sm((t - 1.6) / 1) * (1 - sm((t - 6.6) / 1.2)), sq: 1 - 0.008 * e, eye: 0.15 + 0.3 * e + blink(t, 2.2, 6.2), blush: 0.3 }); } },
    sway: { label: '张手轻摇', note: '胯先走，头最后到', dur: 8, arts: [[0, 'bigfish_sway']], pose: (t) => add(base(t), { sway: S(t, 4) * 9, hip: S(t, 4, 0.07) * 6, head: -S(t, 4, -0.09) * 0.042, y: -Math.abs(S(t, 4)) * 1.5, yaw: S(t, 4, -0.1) * 0.22, blush: 0.4 }) },
    dance: { label: '张手跳舞', note: '随节奏轻摆，张手姿势循环', dur: 8, arts: [[0, 'bigfish_sway']], pose: (t) => add(base(t, 4, 1.6), { sway: S(t, 2) * 10, hip: S(t, 2, 0.07) * 7, head: -S(t, 2, -0.09) * 0.045, y: -Math.abs(S(t, 2)) * 2, blush: 0.4 }) },
    spin: { label: '慢慢转一圈', note: '转身时收窄，尾巴最后停', dur: 4.4, fade: 0.2, arts: [[0, I], [0.7, 'bigfish_sw2'], [1.2, 'bigfish_back'], [1.75, 'bigfish_sw2', 1], [2.25, 'bigfish_sway'], [3.6, I]], pose: (t) => add({ br: breath(t, 4.4) }, { sx: turn(t, [0.78, 1.28, 1.83, 2.33]), y: -Math.sin(Math.PI * cl((t - 0.5) / 2.2)) * 7, sway: K(t, [[0, 0], [0.5, -5], [1.5, 4], [2.6, 3], [3.6, 0]]), aL: K(t, [[2.2, 0], [2.8, 0.08], [3.6, 0]]), aR: -K(t, [[2.2, 0], [2.8, 0.08], [3.6, 0]]), eye: blink(t, 0.55, 3.5), wind: 1.6, blush: 0.3 }) },
    walk: { label: '正面小步走', note: '抬脚交替，重心压向支撑脚', dur: 1.44, arts: [[0, I]], pose: (t) => step(t, 1.44, 15) },
    walk_side: { label: '侧面走', note: '走路包六帧侧面走（walk_1..6），一轮两步', dur: 1.6, fade: 0.001, arts: [[0, 'bigfish_sw0'], [0.27, 'bigfish_sw1'], [0.53, 'bigfish_sw2'], [0.8, 'bigfish_sw3'], [1.07, 'bigfish_sw4'], [1.33, 'bigfish_sw5']], pose: () => ({ br: 0.3, wind: 0.9 }) },
    run_side: { label: '侧面小跑', note: '同一套六帧侧面走加快播', dur: 0.96, fade: 0.001, arts: [[0, 'bigfish_sw0'], [0.16, 'bigfish_sw1'], [0.32, 'bigfish_sw2'], [0.48, 'bigfish_sw3'], [0.64, 'bigfish_sw4'], [0.8, 'bigfish_sw5']], pose: () => ({ br: 0.5, wind: 1.5, lean: 0.03 }) },
    walk_back: { label: '背面走', note: '同正面步态', dur: 1.6, arts: [[0, 'bigfish_back']], pose: (t) => step(t, 1.6, 15) },
    idle_back: { label: '背面待机', note: '只剩呼吸和发梢', dur: 8, arts: [[0, 'bigfish_back']], pose: (t) => base(t, 8, 1.1) },
  };
}

export const ACTS: Record<CharId, Record<string, Act>> = { whale: fishActs('fish_idle'), claude, bigfish: bigfishActs() };
export const NAMES: Record<CharId, string> = { whale: '本鲸', claude: '小克', bigfish: '大肥鱼' };
export const artsOf = (c: CharId) => [...new Set(Object.values(ACTS[c]).flatMap((a) => a.arts.map((k) => k[1])))];

/** 演出提示：从 t 秒起演 act */
export interface Cue { t: number; act: string; flip?: number }
const wrap = (a: Act, t: number) => { const u = Math.max(0, t); return a.hold ? (u < a.dur ? u : a.dur + ((u - a.dur) % a.hold)) : u % a.dur; };
const actOf = (c: CharId, n: string) => { const a = ACTS[c][n]; if (!a) throw new Error(`${NAMES[c]}没有动作「${n}」。可用：${Object.keys(ACTS[c]).join('、')}`); return a; };
const KEYS = Object.keys(REST) as (keyof Params)[];
const full = (p: Part): Params => ({ ...REST, ...p, sq: p.sq ?? 1, sx: p.sx ?? 1 });
const cueAt = (cs: Cue[], T: number) => { let i = 0; while (i + 1 < cs.length && cs[i + 1].t <= T) i++; return i; };
/** 某一刻的身体参数（不含弹簧）。换动作时 0.55 秒缓混，旧动作在混合期间继续走，不会冻住 */
function bodyAt(c: CharId, cs: Cue[], T: number): Params {
  const i = cueAt(cs, T), u = cs[i], a = actOf(c, u.act), p = full(a.pose(wrap(a, T - u.t)));
  if (i > 0 && T - u.t < 0.55) { const v = cs[i - 1], b = actOf(c, v.act), q = full(b.pose(wrap(b, T - v.t))), k = sm((T - u.t) / 0.55); for (const n of KEYS) p[n] = mix(q[n], p[n], k); }
  return p;
}
/** 某一刻用哪张姿势图，以及从哪张溶过来 */
function artAt(c: CharId, cs: Cue[], T: number): { art: string; flip: number; from?: string; fromFlip?: number; k: number } {
  const i = cueAt(cs, T), u = cs[i], a = actOf(c, u.act), L = T - u.t, t = wrap(a, L);
  let j = 0; while (j + 1 < a.arts.length && a.arts[j + 1][0] <= t) j++;
  const cur = a.arts[j], f = (n?: number, q = u) => ((n ?? 0) ^ (q.flip ?? 0)) & 1; let prev: [string, number] | null = null;
  if (j > 0) prev = [a.arts[j - 1][1], f(a.arts[j - 1][2])];
  else if (!a.hold && L >= a.dur && a.arts.length > 1) { const z = a.arts[a.arts.length - 1]; prev = [z[1], f(z[2])]; }
  else if (i > 0 && L < a.dur) { const v = artAt(c, cs.slice(0, i), u.t - 1e-4); prev = [v.art, v.flip]; }
  const now: [string, number] = [cur[1], f(cur[2])], d = a.fade ?? 0.22, k = (t - cur[0]) / (j === 0 && L < a.dur ? Math.max(d, 0.26) : d);
  return prev && k < 1 && (prev[0] !== now[0] || prev[1] !== now[1]) ? { art: now[0], flip: now[1], from: prev[0], fromFlip: prev[1], k } : { art: now[0], flip: now[1], k: 1 };
}
/** 弹簧：从 1.7 秒前开始解到现在，所以任意跳时间结果都一样 */
function follow(c: CharId, cs: Cue[], T: number, p: Params, per: number) {
  const H = 1 / 30, N = 51, sp = (w: number, z: number) => ({ w: TAU * w, z, a: 0, p: 0, v: 0, s: 0 });
  const g = { h1: sp(0.95, 0.42), h2: sp(0.7, 0.45), hy: sp(1.3, 0.4), sk: sp(1.25, 0.42), ah: sp(1.45, 0.24), er: sp(1.5, 0.36), tl: sp(0.8, 0.4), rb: sp(1.05, 0.34) };
  const go = (q: ReturnType<typeof sp>, a: number) => { if (!q.s) { q.p = a; q.s = 1; } for (let i = 0; i < 2; i++) { q.v += (q.w * q.w * (a - q.p) - 2 * q.z * q.w * q.v) * (H / 2); q.p += q.v * (H / 2); } q.a = a; return q.p - a; };
  let h1 = 0, h2 = 0, hY = 0, sk = 0, ah = 0, ear = 0, tl = 0, rb = 0;
  for (let i = N; i >= 0; i--) {
    const b = i ? bodyAt(c, cs, Math.max(cs[0].t, T - i * H)) : p, top = b.x + b.sway + b.hx + b.head * 150 + b.yaw * 5 + b.lean * 300, vy = b.y + b.hy - b.br * 2.8 + (b.sq - 1) * -260;
    h1 = go(g.h1, top); h2 = go(g.h2, g.h1.p); hY = go(g.hy, vy); sk = go(g.sk, b.x + b.hip * 1.6 + b.sway * 0.5 + b.lean * 120 + (1 - b.sx) * 40); ah = go(g.ah, top + vy * 0.9); ear = go(g.er, vy); tl = go(g.tl, b.hip * 2 + b.sway + b.y * 0.4); rb = go(g.rb, top);
  }
  const w = p.wind, L = (x: number, m: number) => m * Math.tanh(x / m), q = TAU / per, N1 = (ph: number) => Math.sin(T * q + ph), N2 = (ph: number) => Math.sin(T * 2 * q + ph);
  p.h1 = L(h1 * 0.9, 20) + w * (1.9 * N1(0) + 1.1 * N2(1)); p.h2 = L(h2, 18) + w * (2.1 * N1(-0.8) + 1.2 * N2(0.1));
  p.hY = L(hY * 0.55, 12); p.sk = L(sk * 0.7, 12) + w * 0.7 * N1(2); p.ah = L(ah * 0.011, 0.34) + w * 0.022 * N1(0.6); p.ear = L(ear * 0.016, 0.3) + 0.03 * N1(0.5) * w;
  p.tl = L(tl * 0.012, 0.25) + 0.09 * N1(1.2) * (0.5 + 0.5 * w); p.rb = L(rb * 0.016, 0.3) + w * 0.035 * N1(1.5);
}
/** 一段演出在 T 秒的画面。整支 MV 直接喂时间轴即可；per 是环境风的周期，烘焙循环动图时传动作长度 */
export function perform(c: CharId, cues: Cue[], T: number, per = 8): Frame {
  const p = bodyAt(c, cues, T); follow(c, cues, T, p, per); p.eye = cl(p.eye); return { ...artAt(c, cues, T), p };
}
/** 单个动作在动作内 t 秒的画面。循环动作首尾相接；单次动作从进入段开始演 */
export function actAt(c: CharId, act: string, t: number, flip = 0): Frame {
  const a = actOf(c, act), L = a.hold ?? a.dur; return perform(c, [{ t: a.hold ? 0 : -100 * a.dur, act, flip }], t, L * Math.max(1, Math.round(8 / L)));
}
