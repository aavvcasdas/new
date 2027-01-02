// 治愈表演 · 网格骨骼渲染器（WebGL2，无第三方依赖）
// 每个姿势是一张完整立绘 + 一张带蒙皮权重的网格：身体用顶点骨骼变形，眼睛 / 嘴 / 腮红在像素着色器里做。
// 坐标：角色单位 = 1x 像素，站姿约 490 高；脚底中点为原点，y 向下。
import RIG_JSON from './rig.json';

export interface PoseRig {
  w: number; h: number; ax: number; ay: number; c: number; r: number;
  nk: number[]; wy: number; hy: number; by: number; hc: number[];
  e?: number[][]; /** 每只眼的 [眼皮肤色, 眼下肤色] */ sc?: number[][]; m?: number[]; el?: number[]; er?: number[]; ex?: number[]; ah?: number[]; tl?: number[]; rb?: number[];
  aL?: number[]; aR?: number[]; hs?: number[]; side?: number; back?: number; T: string; W: string;
}
export const RIG = RIG_JSON as unknown as Record<string, PoseRig>;
export const CELL = 14;
const CH = 12;

/** 一帧的骨骼参数。角度为弧度，位移为角色单位；正值朝画面右 / 下 */
export interface Params {
  x: number; y: number; flip: number;
  /** 重心：sway 上身横移（脚不动），hip 胯部横移，lean 绕脚整体倾斜 */
  sway: number; hip: number; lean: number;
  /** 纵向 / 横向缩放 */
  sq: number; sx: number;
  /** 头：旋转、平移、左右转、上下点 */
  head: number; hx: number; hy: number; yaw: number; pitch: number;
  /** 呼吸 0..1 */
  br: number;
  /** 脸：eye 0 睁 1 闭，gx/gy 视线 -1..1，mouth 张口比例（1 为原画），blush 腮红 */
  eye: number; gx: number; gy: number; mouth: number; blush: number;
  /** 手臂旋转、手部道具平移、抬脚 */
  aL: number; aR: number; hdx: number; hdy: number; lL: number; lR: number;
  /** 风：发梢环境摆动强度 */
  wind: number;
  /** 以下由弹簧自动解算，不用手写 */
  h1: number; h2: number; hY: number; sk: number; ah: number; ear: number; tl: number; rb: number;
}
export const REST: Params = {
  x: 0, y: 0, flip: 0, sway: 0, hip: 0, lean: 0, sq: 1, sx: 1, head: 0, hx: 0, hy: 0, yaw: 0, pitch: 0, br: 0,
  eye: 0, gx: 0, gy: 0, mouth: 1, blush: 0, aL: 0, aR: 0, hdx: 0, hdy: 0, lL: 0, lR: 0, wind: 1,
  h1: 0, h2: 0, hY: 0, sk: 0, ah: 0, ear: 0, tl: 0, rb: 0,
};
/** 一帧画面：主姿势 + 换姿势时正在退场的姿势 */
export interface Frame { art: string; p: Params; flip: number; from?: string; fromFlip?: number; k: number }

const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (x: number) => { const k = cl(x); return k * k * (3 - 2 * k); };
const unb64 = (s: string) => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };

interface Mesh { n: number; x0: Float32Array; y0: Float32Array; w: Float32Array; idx: Uint16Array; buf: Float32Array }
const MESH: Record<string, Mesh> = {};
function mesh(art: string): Mesh {
  if (MESH[art]) return MESH[art];
  const g = RIG[art]; if (!g) throw new Error(`没有这个姿势：${art}`);
  const n = g.c * g.r, raw = unb64(g.W), bits = unb64(g.T), w = new Float32Array(n * CH), x0 = new Float32Array(n), y0 = new Float32Array(n), idx: number[] = [];
  for (let j = 0; j < g.r; j++) for (let i = 0; i < g.c; i++) { const v = j * g.c + i; x0[v] = Math.min(i * CELL, g.w); y0[v] = Math.min(j * CELL, g.h); for (let k = 0; k < CH; k++) w[v * CH + k] = raw[k * n + v] / 255; }
  for (let j = 0; j < g.r - 1; j++) for (let i = 0; i < g.c - 1; i++) { const q = j * (g.c - 1) + i; if (!((bits[q >> 3] >> (7 - (q & 7))) & 1)) continue; const a = j * g.c + i, b = a + 1, c = a + g.c, d = c + 1; idx.push(a, b, c, b, d, c); }
  return (MESH[art] = { n, x0, y0, w, idx: new Uint16Array(idx), buf: new Float32Array(n * 4) });
}

/** 原画里头的倾角：鲸鱼娘看呆毛根，小克看花饰 */
const tiltOf = (art: string) => { const g = RIG[art]; if (g.ah) return Math.atan2(g.ah[0] - g.nk[0], g.nk[1] - g.ah[1]) + 0.087; if (g.rb) return 0.796 - Math.atan2(g.nk[1] - g.rb[1], Math.max(20, g.rb[0] - g.nk[0])); return 0; };

/** 骨骼变形：把静止网格按参数摆好，写进 m.buf（x, y, u, v），坐标以脚底为原点 */
function deform(art: string, p: Params, mvx: number, mvy: number, tilt: number): Mesh {
  const g = RIG[art], m = mesh(art), { x0, y0, w, buf } = m, [nx, ny] = g.nk, [cx, cy] = g.hc, fish = art.startsWith('fish');
  const rot = (px: number, py: number, a: number, x: number, y: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a); return [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c]; };
  const cF = Math.cos(p.lean), sF = Math.sin(p.lean), chY = (ny + g.wy) / 2, leg = Math.max(20, g.ay - g.hy), vh = (g.ay - cy) / g.ay, hr = p.head + tilt;
  for (let i = 0; i < m.n; i++) {
    const o = i * CH; let x = x0[i], y = y0[i];
    const W0 = w[o], W1 = w[o + 1], W2 = w[o + 2], W3 = w[o + 3], W4 = w[o + 4], W5 = w[o + 5], W6 = w[o + 6], W7 = w[o + 7], W8 = w[o + 8], W9 = w[o + 9];
    // 末端小骨头：鳍耳、呆毛 / 发带、尾巴、手臂
    if (W5 > 0.004) { const q = g.el ?? g.ex; if (q) [x, y] = rot(q[0], q[1], -p.ear * W5, x, y); }
    if (W6 > 0.004 && g.er) [x, y] = rot(g.er[0], g.er[1], p.ear * W6, x, y);
    if (W7 > 0.004) { if (fish && g.ah) [x, y] = rot(g.ah[0], g.ah[1], p.ah * W7, x, y); else if (g.rb) [x, y] = rot(g.rb[0], g.rb[1], p.rb * W7, x, y); }
    if (W8 > 0.004 && g.tl) [x, y] = rot(g.tl[0], g.tl[1], p.tl * W8, x, y);
    if (W3 > 0.004 && g.aL) [x, y] = rot(g.aL[0], g.aL[1], p.aL * W3, x, y);
    if (W4 > 0.004 && g.aR) [x, y] = rot(g.aR[0], g.aR[1], p.aR * W4, x, y);
    x += p.hdx * W9; y += p.hdy * W9;
    // 抬脚：整条小腿往上收
    const l = p.lL * w[o + 10] + p.lR * w[o + 11]; if (l) y -= l * cl((y - g.hy) / leg);
    // 头发两级延迟、裙摆
    x += p.h1 * W1 + p.h2 * W1 * W1; y += p.hY * W1;
    x += p.sk * W2;
    // 呼吸：胸口微张、肩以上抬起
    const up = sm((g.wy - y) / Math.max(20, g.wy - ny - 8)), bell = Math.exp(-(((y - chY) / 30) ** 2));
    x += (x - nx) * 0.02 * p.br * bell; y -= p.br * 2.8 * up;
    // 头：球面视差做左右转 / 上下点，再绕脖子转
    if (W0 > 0.004) {
      const dx = (x - cx) / 104, dy = (y - cy) / 104, d = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
      x += (p.yaw * 10 * d - Math.abs(p.yaw) * 2.5 * dx) * W0; y += p.pitch * 8 * d * W0;
      if (hr) [x, y] = rot(nx, ny, hr * W0, x, y);
      x += p.hx * W0; y += p.hy * W0;
    }
    // 重心：脚钉在地上，越往上移动越多；胯部单独横移
    const v = cl((g.ay - y) / g.ay), hp = Math.exp(-(((v - 0.34) / 0.2) ** 2)) * sm(v / 0.12);
    x += p.sway * sm(v * 0.98) + p.hip * hp;
    // 换姿势：整个身体从脚往上逐渐靠向下一个姿势
    if (mvx || mvy) { const q = Math.min(1.15, v / vh), e = q * q * (2 - q); x += mvx * e; y += mvy * q; }
    x = (x - g.ax) * p.sx * (1 + (1 - p.sq) * 0.5); y = (y - g.ay) * p.sq;
    const X = x * cF - y * sF, Y = x * sF + y * cF, b = i * 4;
    buf[b] = X; buf[b + 1] = Y; buf[b + 2] = x0[i]; buf[b + 3] = y0[i];
  }
  return m;
}

const VS = `#version 300 es
layout(location=0) in vec4 a; uniform vec4 uT; uniform vec2 uV; out vec2 q;
void main(){ vec2 s=vec2(uT.x+a.x*uT.z,uT.y+a.y*uT.w); q=a.zw; gl_Position=vec4(s.x/uV.x*2.-1.,1.-s.y/uV.y*2.,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 q; out vec4 O; uniform sampler2D tx; uniform vec2 uS; uniform float uL,uA,uC,uMo,uBl; uniform vec2 uG; uniform int uN;
uniform vec4 uE[2]; uniform float uR[2]; uniform vec4 uM; uniform vec4 uTint; uniform vec3 uK[4]; uniform vec3 uInk; uniform vec2 uF;
vec4 S(vec2 p){ return textureLod(tx,p/uS,uL); }
void main(){
  if(q.y<uF.x||q.y>uF.y){ vec4 t=S(q); t.rgb=mix(t.rgb,uTint.rgb*t.a,uTint.a); O=t*uA; return; } // 脸以外不做表情计算
  vec2 p=q; float lid=0.,ink=0.; vec3 kin=vec3(0.);
  for(int i=0;i<uN;i++){
    vec4 E=uE[i]; float c=cos(uR[i]),s=sin(uR[i]); vec2 d=q-E.xy; vec2 l=vec2(d.x*c+d.y*s,-d.x*s+d.y*c)/E.zw;
    if(abs(l.x)<1.45&&l.y>-1.95&&l.y<1.6){
      float C=uC*(1.-smoothstep(.98,1.42,abs(l.x))), y=l.y, x=l.x;
      // 视线：只推动虹膜，越靠近眼眶移动越少
      float r=length(vec2(l.x*1.05,l.y*.92)), g=(1.-smoothstep(.2,1.02,r))*(1.-C); x-=uG.x*.11*g; y-=uG.y*.1*g;
      // 半闭：上睫毛整条往下走，眼球被压扁，眼皮从上方带下来
      const float T=.5,K=.85; float L=mix(-1.,.5-.42*min(1.,l.x*l.x),C);
      if(l.y>=-1.-K&&l.y<L) y=-1.-K+(l.y+1.+K)/(L+1.+K)*K; else if(l.y>=L&&l.y<1.){ float Td=min(T,(1.-L)*.5); y=l.y<L+Td?-1.+(l.y-L)*T/Td:mix(-1.+T,1.,(l.y-L-Td)/max(.02,1.-L-Td)); }
      vec2 e=vec2(x,y)*E.zw; if(l.y<1.) p=E.xy+vec2(e.x*c-e.y*s,e.x*s+e.y*c);
      // 全闭：压扁的眼球换成眼下肤色，睫毛换成一条两头细、中间粗的弧线
      float f=smoothstep(.62,.88,uC);
      if(f>0.){ float bx=(1.-smoothstep(.86,1.,abs(l.x)))*smoothstep(L-.06,L+.04,l.y)*(1.-smoothstep(.98,1.14,l.y)); if(f*bx>lid){ lid=f*bx; kin=uK[i*2+1]; }
        float ax=abs(l.x*.96), yc=.5-.42*l.x*l.x, w=(.30*(1.-ax*ax*ax)+.03)*E.w*.5, dd=abs((l.y-yc)*E.w)/sqrt(1.+pow(.84*l.x*E.w/E.z,2.)); ink=max(ink,f*(1.-smoothstep(w-.35,w+.55,dd))*(1.-smoothstep(1.,1.06,ax))); }
    }
  }
  if(uM.z>0.){ vec2 l=(q-uM.xy)/uM.zw; float r=length(l*vec2(.8,1.)); if(r<2.){ float f=1.-smoothstep(1.1,1.95,r), k=1./max(.16,uMo)-1., m=max(1.3,abs(l.y)); p=uM.xy+vec2(l.x*(1.+(1.-uMo)*.16*f),clamp(l.y*(1.+k*f),-m,m))*uM.zw; } }
  vec4 t=S(p); t=mix(t,vec4(kin,1.),lid); t.rgb=mix(t.rgb,uInk,ink);
  if(uBl>0.) for(int i=0;i<uN;i++){ vec4 E=uE[i]; vec2 d=(q-E.xy-vec2(0.,E.w+9.))/vec2(20.,10.); t.rgb=mix(t.rgb,vec3(1.,.52,.5)*t.a,uBl*.34*exp(-dot(d,d)*1.3)*smoothstep(.55,.8,min(t.r,t.g*1.25))); }
  t.rgb=mix(t.rgb,uTint.rgb*t.a,uTint.a); O=t*uA;
}`;

export class PuppetRenderer {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  private gl: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {};
  private tex = new Map<string, WebGLTexture>(); private ibo = new Map<string, WebGLBuffer>(); private vbo: WebGLBuffer;
  private img = new Map<string, TexImageSource & { width: number; height: number }>();
  constructor(w = 1280, h = 720, canvas?: HTMLCanvasElement) {
    this.canvas = canvas ?? document.createElement('canvas'); this.canvas.width = w; this.canvas.height = h;
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('当前环境没有 WebGL2，请改用烘焙好的动作表');
    this.gl = gl; const pr = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader'); gl.attachShader(pr, sh); }
    gl.linkProgram(pr); gl.useProgram(pr);
    for (const n of ['uT', 'uV', 'uS', 'uL', 'uA', 'uC', 'uMo', 'uBl', 'uG', 'uN', 'uE', 'uR', 'uM', 'uTint', 'uK', 'uInk', 'uF']) this.u[n] = gl.getUniformLocation(pr, n);
    this.vbo = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  /** 载入姿势图。url(姿势名) 返回图片地址 */
  async load(arts: string[], url: (art: string) => string, onProgress?: (done: number, all: number) => void): Promise<void> {
    let n = 0; const queue = [...new Set(arts)];
    const worker = async () => {
      while (queue.length) {
        const a = queue.shift()!;
        if (!this.img.has(a)) {
          let src: (TexImageSource & { width: number; height: number }) | null = null; let last = '';
          for (let attempt = 0; attempt < 3 && !src; attempt++) {
            try { const im = new Image(); im.decoding = 'async'; im.src = url(a); await im.decode(); src = im; }
            catch (e) {
              last = e instanceof Error ? e.message : String(e); await new Promise((r) => setTimeout(r, 50 * attempt + 30));
              try { const bm = await createImageBitmap(await (await fetch(url(a))).blob()); src = bm as unknown as TexImageSource & { width: number; height: number }; }
              catch (e2) { last = e2 instanceof Error ? e2.message : String(e2); await new Promise((r) => setTimeout(r, 90 * attempt + 40)); }
            }
          }
          if (!src) throw new Error(`姿势图载入失败：${a}（${last}）`);
          this.img.set(a, src);
        }
        onProgress?.(++n, arts.length);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
  }
  ready(art: string) { return this.img.has(art); }
  private vw = 0; private vh = 0;
  resize(w: number, h: number) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } this.vw = w; this.vh = h; }
  /** 多块画面共用一个渲染器：画布只增不减，每次只用左上角 w×h，画完用 blit 取走 */
  region(w: number, h: number) { if (this.canvas.width < w) this.canvas.width = w; if (this.canvas.height < h) this.canvas.height = h; this.vw = w; this.vh = h; }
  blit(g: CanvasRenderingContext2D, x = 0, y = 0) { g.drawImage(this.canvas as HTMLCanvasElement, 0, 0, this.vw, this.vh, x, y, this.vw, this.vh); }
  clear() { const gl = this.gl, { width, height } = this.canvas; if (!this.vw) { this.vw = width; this.vh = height; } gl.viewport(0, 0, width, height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.viewport(0, height - this.vh, this.vw, this.vh); }
  private bind(art: string) {
    const gl = this.gl; let t = this.tex.get(art);
    if (!t) {
      const im = this.img.get(art); if (!im) throw new Error(`姿势图还没载入：${art}`);
      t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.tex.set(art, t);
      const b = gl.createBuffer()!; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh(art).idx, gl.STATIC_DRAW); this.ibo.set(art, b);
    }
    gl.bindTexture(gl.TEXTURE_2D, t); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo.get(art)!);
  }
  private layer(art: string, p: Params, flip: number, x: number, y: number, s: number, alpha: number, mvx: number, mvy: number, tilt: number, tint: number[]) {
    const gl = this.gl, g = RIG[art], m = deform(art, p, flip ? -mvx : mvx, mvy, flip ? -tilt : tilt), u = this.u, f = flip ? -1 : 1; this.bind(art);
    gl.bufferData(gl.ARRAY_BUFFER, m.buf, gl.DYNAMIC_DRAW);
    gl.uniform4f(u.uT, x + p.x * s, y + p.y * s, s * f, s); gl.uniform2f(u.uV, this.vw, this.vh); gl.uniform2f(u.uS, g.w, g.h);
    gl.uniform1f(u.uL, Math.max(0, Math.log2(2 / s) - 0.25)); gl.uniform1f(u.uA, alpha); gl.uniform1f(u.uC, cl(p.eye)); gl.uniform2f(u.uG, flip ? -p.gx : p.gx, p.gy); gl.uniform1f(u.uMo, Math.max(0.16, p.mouth)); gl.uniform1f(u.uBl, p.blush);
    // 原画已经画了眼线和闭眼表情：不再用程序在眼睛上再画一条线（用户反馈眨眼会出现双层眼线）。
    const e = g.e ?? []; gl.uniform1i(u.uN, 0);
    if (e.length) { const E = new Float32Array(8), R = new Float32Array(2); e.forEach((q, i) => { E.set([q[0], (q[1] + q[2]) / 2, q[3], (q[2] - q[1]) / 2], i * 4); R[i] = (q[4] * Math.PI) / 180; }); gl.uniform4fv(u.uE, E); gl.uniform1fv(u.uR, R); gl.uniform3fv(u.uK, new Float32Array([0, 1, 2, 3].flatMap((i) => (g.sc?.[i] ?? g.sc?.[i % 2] ?? [255, 232, 218]).map((v) => v / 255)))); }
    if (art.startsWith('fish')) gl.uniform3f(u.uInk, 0.13, 0.1, 0.24); else gl.uniform3f(u.uInk, 0.24, 0.1, 0.08);
    const mo = g.m; let f0 = 1e4, f1 = -1e4; for (const q of e) { const r = q[2] - q[1]; f0 = Math.min(f0, q[1] - r - q[3] * 0.4); f1 = Math.max(f1, q[2] + r + q[3]); } if (mo) { f0 = Math.min(f0, mo[1] - 30); f1 = Math.max(f1, mo[1] + 30); } gl.uniform2f(u.uF, f0, f1);
    // 嘴型同样保留原画，不做网格拉扯。
    gl.uniform4f(u.uM, mo?.[0] ?? 0, mo?.[1] ?? 0, 0, 1); gl.uniform4f(u.uTint, tint[0], tint[1], tint[2], tint[3]);
    gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0);
  }
  /**
   * 画一个人物。x,y 脚底在画布上的像素，s 每角色单位多少像素（站高 H 就传 H/490）。
   * 换姿势时两张图的头先对齐再溶解，所以脸不会出现重影，也不会一帧硬跳。
   */
  draw(f: Frame, x: number, y: number, s: number, tint: number[] = [0, 0, 0, 0]) {
    if (f.from && f.k < 1 && this.ready(f.from)) {
      const a = RIG[f.from], b = RIG[f.art], A = f.fromFlip ? 1 : 0, B = f.flip ? 1 : 0, k = sm(f.k);
      const ox = (A ? -1 : 1) * (a.hc[0] - a.ax), nx = (B ? -1 : 1) * (b.hc[0] - b.ax), dx = nx - ox, dy = b.hc[1] - b.ay - (a.hc[1] - a.ay);
      const dt = a.side || b.side || a.back || b.back ? 0 : (B ? -1 : 1) * tiltOf(f.art) - (A ? -1 : 1) * tiltOf(f.from);
      if (k < 1) this.layer(f.from, f.p, A, x, y, s, k < 0.55 ? 1 : 1 - sm((k - 0.55) / 0.45), dx * k, dy * k, dt * k, tint);
      this.layer(f.art, f.p, B, x, y, s, sm(k / 0.55), -dx * (1 - k), -dy * (1 - k), -dt * (1 - k), tint);
    } else this.layer(f.art, f.p, f.flip, x, y, s, 1, 0, 0, 0, tint);
  }
}
/**
 * 整个页面只开一个 WebGL2 上下文。Remotion 每一帧都调用它，不能每帧 new 一个（浏览器上限约 8–16 个，超了 CONTEXT_LOST）。
 * 尺寸变化时只改 region，纹理缓存保留。
 */
let SHARED: PuppetRenderer | null = null;
export function sharedRenderer(w = 1280, h = 720): PuppetRenderer {
  if (!SHARED) SHARED = new PuppetRenderer(w, h);
  else SHARED.region(w, h);
  return SHARED;
}

/** 把当前帧的骨骼网格画成线框，调试权重用 */
export function wire(g: CanvasRenderingContext2D, f: Frame, x: number, y: number, s: number) {
  const m = deform(f.art, f.p, 0, 0, 0), q = f.flip ? -1 : 1, px = (i: number) => x + (m.buf[i * 4] * q + 0) * s + f.p.x * s, py = (i: number) => y + m.buf[i * 4 + 1] * s + f.p.y * s;
  g.beginPath(); for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]; g.moveTo(px(a), py(a)); g.lineTo(px(b), py(b)); g.lineTo(px(c), py(c)); } g.stroke();
}
