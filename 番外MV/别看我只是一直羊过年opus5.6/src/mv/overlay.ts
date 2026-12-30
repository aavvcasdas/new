import * as THREE from 'three';
import { beatAt, DUR } from './shots';
import { hop, outBack, ramp, rnd, ss } from './kit';

/** 人声时间表（只有时间，不含任何歌词）：[出现, 消失, 唱完, 逐字起音…]，由音频测得 */
const TIMING: number[][] = [
  [0.0, 2.95, 2.3, 0.0, 0.24, 0.5, 0.74, 1.08, 1.34, 1.62, 1.8],
  [3.6, 7.3, 6.55, 3.6, 4.16, 4.48, 4.72, 4.84, 5.18, 5.46, 5.66, 6.02],
  [7.52, 11.55, 11.1, 7.52, 8.08, 8.36, 8.62, 8.8, 9.08, 9.36, 9.58, 9.9],
  [11.78, 15.25, 14.7, 11.78, 12.06, 12.3, 12.5, 12.76, 13.06, 13.32, 13.54, 13.92],
  [15.42, 19.1, 18.15, 15.42, 15.98, 16.22, 16.46, 16.76, 17.04, 17.32, 17.48],
  [19.38, 22.88, 22.55, 19.38, 19.94, 20.22, 20.36, 20.68, 20.88, 21.16, 21.4, 21.7],
  [22.92, 26.9, 26.35, 22.92, 23.84, 24.06, 24.3, 24.6, 24.82, 25.18, 25.34, 25.62],
  [27.16, 30.45, 29.72, 27.16, 27.72, 28.06, 28.26, 28.52, 28.76, 29.12],
  [30.6, 34.78, 34.65, 30.6, 31.16, 31.62, 31.98, 32.2, 32.46, 32.7, 32.98, 33.2, 33.42, 33.66, 33.88, 34.14, 34.4],
  [34.82, 38.68, 38.6, 34.82, 35.12, 35.54, 35.9, 36.14, 36.4, 36.62, 36.88, 37.1, 37.36, 37.58, 37.86, 38.1, 38.36],
  [38.7, 45.9, 44.95, 38.7, 39.04, 39.32, 39.6, 39.8, 40.04, 40.4, 40.8, 41.08, 41.4, 41.96, 42.34, 42.78, 44.28, 44.84],
  [46.38, 50.45, 50.35, 46.38, 46.94, 47.36, 47.84, 48.2, 48.42, 48.66, 48.92, 49.42, 49.6, 49.88, 50.1],
  [50.5, 54.42, 54.35, 50.5, 50.88, 51.14, 51.36, 51.6, 51.86, 52.06, 52.36, 52.58, 52.88, 53.1, 53.32, 53.66, 54.06],
  [54.44, 60.4, 59.4, 54.44, 54.82, 55.2, 55.64, 55.96, 56.1, 56.28, 56.58, 56.82, 57.16, 57.6, 58.0],
  [60.8, 63.74, 62.85, 60.8, 61.44, 61.7, 61.92, 62.16, 62.48],
];
export const SLOT_COUNT = TIMING.length;
export interface Line { a: number; z: number; s: string; on: number[] }

/** 把一行字对到起音点上：字数和起音数不同时按比例插值 */
function spread(s: string, onsets: number[], end: number): number[] {
  const n = [...s].length, pts = [...onsets, end], M = onsets.length;
  return [...Array(n + 1)].map((_, i) => { const x = (i * M) / n, k = Math.min(M - 1, Math.floor(x)), f = x - k; return pts[k] + (pts[k + 1] - pts[k]) * f; });
}
/** 支持 LRC（带时间戳）或纯文本（每行一句，自动对位）。只保留含汉字的行。 */
export function parseLyrics(src: string): Line[] {
  const han = /[\u3400-\u9fff]/, timed: { t: number; s: string }[] = [], plain: string[] = [];
  for (const r of src.split(/\r?\n/)) {
    const s = r.replace(/\[[^\]]*\]/g, '').trim(); if (!s || !han.test(s)) continue;
    const st = [...r.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]; if (st.length) st.forEach((m) => timed.push({ t: +m[1] * 60 + +m[2], s })); else plain.push(s);
  }
  if (timed.length) { timed.sort((x, y) => x.t - y.t); return timed.map((q, i) => { const z = Math.min(timed[i + 1]?.t ?? DUR, q.t + 7.5), end = q.t + (z - q.t) * 0.85; return { a: q.t, z, s: q.s, on: spread(q.s, [...Array([...q.s].length)].map((_, k) => q.t + ((end - q.t) * k) / [...q.s].length), end) }; }).filter((q) => q.a < DUR); }
  return plain.slice(0, TIMING.length).map((s, i) => { const [a, z, end, ...on] = TIMING[i]; return { a, z, s, on: spread(s, on, end) }; });
}

export const FONT = '"ZCOOL KuaiLe","PingFang SC","Microsoft YaHei",sans-serif';
type G = CanvasRenderingContext2D;
function glyph(g: G, ch: string, x: number, y: number, size: number, fill: string | CanvasGradient, edge: string, w: number) { g.font = `${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = edge; g.lineWidth = w; g.strokeText(ch, x, y + size * 0.045); g.strokeText(ch, x, y); g.fillStyle = fill; g.fillText(ch, x, y); }
const disc = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
function horn(g: G, x: number, y: number, r: number, dir: number) { g.save(); g.translate(x, y); g.scale(dir, 1); g.lineCap = 'round'; for (const [c, extra] of [['#8c3a22', 10], ['#f4b95c', 0]] as const) { g.strokeStyle = c; for (let i = 0; i < 26; i++) { const k = i / 26, a = -2.5 + k * 5.4, rr = r * (1 - k * 0.62), a2 = -2.5 + (k + 1 / 26) * 5.4, rr2 = r * (1 - (k + 1 / 26) * 0.62); g.lineWidth = r * 0.56 * (1 - k * 0.6) + extra; g.beginPath(); g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); g.lineTo(Math.cos(a2) * rr2, Math.sin(a2) * rr2); g.stroke(); } } g.restore(); }
/** 打拍子的小羊头 */
function sheep(g: G, x: number, y: number, r: number, tilt: number) {
  g.save(); g.translate(x, y); g.rotate(tilt);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; disc(g, Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.66, r * 0.5 + 3, '#7a2a1c'); }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; disc(g, Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.66, r * 0.5, '#fffaf0'); }
  disc(g, 0, 0, r * 0.85, '#fffaf0'); horn(g, -r * 0.95, -r * 0.5, r * 0.42, 1); horn(g, r * 0.95, -r * 0.5, r * 0.42, -1); disc(g, 0, r * 0.18, r * 0.62, '#7a5a66');
  for (const s of [-1, 1]) { disc(g, s * r * 0.23, r * 0.08, r * 0.15, '#fff'); disc(g, s * r * 0.23, r * 0.1, r * 0.08, '#22161c'); disc(g, s * r * 0.42, r * 0.34, r * 0.11, '#ff9d95'); }
  g.strokeStyle = '#fff'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(0, r * 0.3, r * 0.18, 0.5, 2.6); g.stroke(); g.restore();
}
function lantern(g: G, x: number, y: number, r: number, swing: number) { g.save(); g.translate(x, y); g.rotate(swing); g.strokeStyle = '#ffd45a'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, r * 0.6); g.stroke(); g.fillStyle = '#e23b28'; g.beginPath(); g.ellipse(0, r * 1.45, r, r * 0.86, 0, 0, 7); g.fill(); g.strokeStyle = '#ff8a5a'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, r * 1.45, r * 0.45, r * 0.84, 0, 0, 7); g.stroke(); g.fillStyle = '#ffd45a'; g.fillRect(-r * 0.45, r * 0.5, r * 0.9, r * 0.2); g.fillRect(-r * 0.45, r * 2.22, r * 0.9, r * 0.2); g.fillRect(-r * 0.12, r * 2.4, r * 0.24, r * 0.75); g.restore(); }

/** 绘制一句字幕：红绸带 + 逐字点亮 + 跳动的小羊。cx/cy 为绸带中心，画布按 1920 宽设计 */
export function drawLine(g: G, ln: Line, t: number, beat: number, cx = 960, cy = 970) {
  const cs = [...ln.s], n = cs.length, sz = Math.min(66, 1480 / n), sp = sz * 1.04, W = n * sp + 100, H = sz * 1.6, x0 = cx - ((n - 1) * sp) / 2;
  const inK = outBack(ramp(t, ln.a - 0.14, ln.a + 0.16), 1.6), out = ramp(t, ln.z - 0.12, ln.z + 0.12); if (inK <= 0 || out >= 1) return;
  g.save(); g.globalAlpha = (1 - out) * Math.min(1, inK * 1.4); g.translate(0, (1 - inK) * 46 + out * 30);
  g.save(); g.translate(cx, cy); g.scale(0.55 + 0.45 * inK, 1);
  const ribbon = (grow: number) => { const w = W / 2 + grow, h = H / 2 + grow; g.beginPath(); g.moveTo(-w - 34, -h); g.lineTo(w + 34, -h); g.lineTo(w + 6, 0); g.lineTo(w + 34, h); g.lineTo(-w - 34, h); g.lineTo(-w - 6, 0); g.closePath(); };
  g.shadowColor = 'rgba(40,8,4,.45)'; g.shadowBlur = 24; g.shadowOffsetY = 8; const bg = g.createLinearGradient(0, -H / 2, 0, H / 2); bg.addColorStop(0, 'rgba(214,62,40,.92)'); bg.addColorStop(1, 'rgba(146,28,22,.92)'); g.fillStyle = bg; ribbon(0); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = '#ffcf5a'; g.lineWidth = 5; g.lineJoin = 'round'; ribbon(0); g.stroke(); g.setLineDash([10, 9]); g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,226,150,.8)'; ribbon(-9); g.stroke(); g.setLineDash([]); g.restore();
  lantern(g, cx - (W / 2 + 20) * (0.55 + 0.45 * inK), cy + H / 2 - 4, 17, Math.sin(t * 3.2) * 0.16); lantern(g, cx + (W / 2 + 20) * (0.55 + 0.45 * inK), cy + H / 2 - 4, 17, Math.sin(t * 3.2 + 1.6) * 0.16);
  let cur = -1; for (let i = 0; i < n; i++) if (t >= ln.on[i]) cur = i;
  const gold = g.createLinearGradient(0, cy - sz / 2, 0, cy + sz / 2); gold.addColorStop(0, '#fff27a'); gold.addColorStop(0.5, '#ffc800'); gold.addColorStop(1, '#ff8400');
  cs.forEach((c, i) => {
    const k = outBack(ramp(t, ln.a - 0.1 + i * 0.012, ln.a + 0.14 + i * 0.012), 2.2); if (k <= 0) return; const age = t - ln.on[i], pop = age >= 0 ? Math.exp(-age * 7) : 0, x = x0 + i * sp;
    g.save(); g.translate(x, cy + 2 - pop * 13); g.scale(k * (1 + pop * 0.2), k * (1 + pop * 0.2)); g.rotate(Math.sin(i * 2.3) * 0.03);
    glyph(g, c, 0, 0, sz, '#ffffff', '#57130c', sz * 0.17);
    const p = ramp(t, ln.on[i], Math.min(ln.on[i + 1], ln.on[i] + 0.45)); if (p > 0) { g.beginPath(); g.rect(-sz * 0.6, -sz * 0.75, sz * 1.2 * p, sz * 1.5); g.clip(); glyph(g, c, 0, 0, sz, gold, '#57130c', sz * 0.17); }
    g.restore();
  });
  const i = Math.max(0, cur), seg = Math.max(0.06, ln.on[i + 1] - ln.on[i]), f = cur < 0 ? 0 : ramp(t, ln.on[i], ln.on[i] + seg), x = x0 + Math.min(n - 1, i + (i < n - 1 ? f : 0)) * sp;
  const jump = cur >= 0 && f < 1 ? 4 * f * (1 - f) * 34 : hop(beat) * 14; sheep(g, x, cy - H / 2 - 24 - jump, 25, Math.sin(f * Math.PI) * 0.25 - 0.06);
  g.restore();
}

export class Overlay {
  cv = document.createElement('canvas'); g: G; tex: THREE.CanvasTexture; lines: Line[] = [];
  constructor() { this.cv.width = 1920; this.cv.height = 1080; this.g = this.cv.getContext('2d')!; this.tex = new THREE.CanvasTexture(this.cv); this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter; this.tex.premultiplyAlpha = true; }
  /** 返回 null 表示此刻画面上没有字 */
  draw(t: number): THREE.Texture | null {
    const b = beatAt(t), g = this.g, title = b > 4.2 && b < 8, ln = this.lines.find((q) => t >= q.a - 0.15 && t < q.z + 0.12);
    if (!title && !ln) return null; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 1920, 1080);
    if (title) this.title(b);
    if (ln) drawLine(g, ln, t, b);
    this.tex.needsUpdate = true; return this.tex;
  }
  private title(b: number) {
    const g = this.g, out = ss(b, 7.5, 7.95);
    [...'别看我只是'].forEach((c, i) => { const k = outBack(ramp(b, 4.25 + i * 0.12, 4.7 + i * 0.12), 2.6); if (k <= 0) return; g.save(); g.translate(960 + (i - 2) * 134 - out * 1700, 108 - hop(b + i * 0.14) * 8 + Math.abs(i - 2) * 7); g.rotate((i - 2) * 0.05); g.scale(k, k); glyph(g, c, 0, 0, 122, '#fff6e4', '#8c3a22', 22); g.restore(); });
    [...'一只羊'].forEach((c, i) => {
      const k = outBack(ramp(b, 5.0 + i * 0.5, 5.45 + i * 0.5), 3); if (k <= 0) return; const size = i === 2 ? 270 : 214; g.save(); g.translate([665, 900, 1205][i] + out * 1700, (i === 2 ? 345 : 355) - hop(b + i * 0.2) * 14); g.rotate([-0.09, 0.05, -0.02][i] + out * 2); g.scale(k, k);
      if (i === 2) { horn(g, -120, -70, 52, 1); horn(g, 120, -70, 52, -1); }
      const gr = g.createLinearGradient(0, -size / 2, 0, size / 2); gr.addColorStop(0, '#fff1a0'); gr.addColorStop(0.55, '#ffc12e'); gr.addColorStop(1, '#ff8a1c'); glyph(g, c, 0, 0, size, gr, '#8c3a22', 32); g.restore();
    });
    const s = ramp(b, 6.3, 6.8) * (1 - out); if (s > 0) sheep(g, 1440, 340 - hop(b) * 46 + (1 - s) * 60, 46 * Math.min(1, s * 1.4), Math.sin(b * Math.PI) * 0.18);
    for (let i = 0; i < 16; i++) { const k = ramp(b, 6.0 + rnd(i) * 0.3, 7.4) * (1 - out); if (k <= 0 || k >= 1) continue; const a = i * 0.39 + 0.2; disc(g, 960 + Math.cos(a) * (380 + k * 260), 250 + Math.sin(a) * (170 + k * 90) + k * k * 90, 9 * (1 - k) + 2, i % 2 ? '#ffd23a' : '#ff5a3c'); }
  }
}
