// 软 3D 工具包：软陶材质 / 拼图几何 / 会呼吸的角色网格 / 3D 笨鱼 / 道具。
// 约定：一切画面都是 T（歌曲秒数）的纯函数，任意跳帧都得到同一帧。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ATLAS_SIZE, FRAMES } from './data.gen';

export type C = THREE.ColorRepresentation;
export type V3 = [number, number, number];
export const PI = Math.PI;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const inv = (a: number, b: number, x: number) => clamp((x - a) / (b - a || 1e-6));
export const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
export const ss = (a: number, b: number, x: number) => smooth(inv(a, b, x));
export const outC = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
export const inC = (x: number) => Math.pow(clamp(x), 3);
export const back = (x: number, s = 1.9) => { const t = clamp(x) - 1; return 1 + t * t * ((s + 1) * t + s); };
/** 弹簧：0→1，带回弹 */
export const spring = (x: number, f = 2.4, d = 5) => (x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(f * PI * 2 * x));
/** 落地挤压脉冲 */
export const pulse = (x: number, d = 7) => (x < 0 ? 0 : Math.exp(-d * x));
export const wob = (x: number, f = 3, d = 5) => (x < 0 ? 0 : Math.exp(-d * x) * Math.sin(x * f * PI * 2));
export const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const h2 = (a: number, b: number) => hash(a * 17.13 + b * 131.7);
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const arc = (a: V3, b: V3, t: number, h: number): V3 => { const p = mix3(a, b, t); p[1] += h * 4 * t * (1 - t); return p; };

// ---------- 全局着色器参数（色彩波：第 2 镜让世界从灰变彩） ----------
export const G = {
  wc: { value: new THREE.Vector3() }, wr: { value: 1e4 }, wOn: { value: 0 }, wAmt: { value: 1 },
  rim: { value: new THREE.Color(0xffffff) }, rimK: { value: 0.35 },
};
const WAVE = `
uniform vec3 uWC; uniform float uWR; uniform float uWOn; uniform float uWAmt;
vec3 waveCol(vec3 c, vec3 p){
  if(uWOn < .5) return c;
  float d = distance(p.xz, uWC.xz) + abs(p.y-uWC.y)*.35;
  float k = smoothstep(uWR, uWR-1.6, d);
  float g = dot(c, vec3(.3,.55,.15));
  vec3 grey = vec3(g*.62, g*.72, g*.86);
  float ring = exp(-pow((d-uWR+.5)*1.5, 2.));
  return mix(c, grey, (1.-k)*uWAmt) + ring*vec3(1.0,.72,.38)*.55*step(.05,uWR);
}`;
function inject(m: THREE.Material, vivid = false) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uWC: G.wc, uWR: G.wr, uWOn: G.wOn, uWAmt: G.wAmt, uRim: G.rim, uRimK: G.rimK });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp4 = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wp4 = instanceMatrix*wp4;
      #endif
      vWP = (modelMatrix*wp4).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform vec3 uRim; uniform float uRimK;\n${WAVE}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { float fr = pow(1.-clamp(dot(normalize(normal), normalize(vViewPosition)),0.,1.), 2.6);
        gl_FragColor.rgb += (diffuseColor.rgb*.75+.12)*uRim*fr*uRimK;
        ${vivid ? '' : 'gl_FragColor.rgb = waveCol(gl_FragColor.rgb, vWP);'} }`);
  };
  m.customProgramCacheKey = () => 'clay2' + vivid;
}
export interface MO { e?: C; ei?: number; r?: number; o?: number; metal?: number; map?: THREE.Texture; side?: THREE.Side; flat?: boolean; vivid?: boolean }
export function clayU(color: C, o: MO = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.72, metalness: o.metal ?? 0, map: o.map ?? null, side: o.side ?? THREE.FrontSide, flatShading: !!o.flat });
  if (o.e !== undefined) { m.emissive.set(o.e); m.emissiveIntensity = o.ei ?? 1; }
  if (o.o !== undefined && o.o < 1) { m.transparent = true; m.opacity = o.o; m.depthWrite = false; }
  inject(m, o.vivid); return m;
}
const mc = new Map<string, THREE.MeshStandardMaterial>();
export function clay(color: C, o: MO = {}) {
  const k = new THREE.Color(color).getHexString() + JSON.stringify({ ...o, map: o.map?.uuid });
  let m = mc.get(k); if (!m) { m = clayU(color, o); mc.set(k, m); } return m;
}
/** 自发光不受光的材质（可超过 1 亮度触发泛光） */
export function lit(color: C, k = 1, o: { opacity?: number; add?: boolean; map?: THREE.Texture; fog?: boolean; side?: THREE.Side } = {}) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), map: o.map ?? null, fog: o.fog ?? false, side: o.side ?? THREE.FrontSide });
  if (o.opacity !== undefined || o.add) { m.transparent = true; m.opacity = o.opacity ?? 1; m.depthWrite = false; if (o.add) m.blending = THREE.AdditiveBlending; }
  return m;
}

// ---------- 几何 ----------
const gc = new Map<string, THREE.BufferGeometry>();
const cg = (k: string, f: () => THREE.BufferGeometry) => { let g = gc.get(k); if (!g) { g = f(); gc.set(k, g); } return g; };
export const gBox = (w: number, h: number, d: number, r = 0.08) => cg(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)));
export const gBall = (r = 1, s = 24) => cg(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.round(s * 0.7)));
export const gCyl = (a: number, b: number, h: number, s = 24) => cg(`c${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
export const gCap = (r: number, l: number) => cg(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 16));
export const gTor = (R: number, r: number, a = PI * 2) => cg(`t${R},${r},${a}`, () => new THREE.TorusGeometry(R, r, 12, 40, a));
export const gPlane = (w: number, h: number) => cg(`pl${w},${h}`, () => new THREE.PlaneGeometry(w, h));

const TAB: [number, number][] = [[0.36, 0], [0.42, 0], [0.43, 0.05], [0.39, 0.11], [0.33, 0.2], [0.4, 0.29], [0.5, 0.29], [0.6, 0.29], [0.67, 0.2], [0.61, 0.11], [0.57, 0.05], [0.58, 0], [0.64, 0]];
export type Tabs = [number, number, number, number]; // 下 右 上 左：1 凸 -1 凹 0 平
function edge(s: THREE.Shape, ax: number, ay: number, bx: number, by: number, ty: number) {
  if (!ty) { s.lineTo(bx, by); return; }
  const dx = bx - ax, dy = by - ay, nx = dy * ty, ny = -dx * ty;
  const P = (i: number) => { const [u, h] = TAB[i]; return [ax + dx * u + nx * h, ay + dy * u + ny * h]; };
  const a = P(0); s.lineTo(a[0], a[1]);
  for (let i = 1; i < TAB.length; i += 3) { const c1 = P(i), c2 = P(i + 1), e = P(i + 2); s.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], e[0], e[1]); }
  s.lineTo(bx, by);
}
export function jigShape(t: Tabs, inset = 0.985) {
  const h = 0.5 * inset, c = [[-h, -h], [h, -h], [h, h], [-h, h]]; const s = new THREE.Shape(); s.moveTo(c[0][0], c[0][1]);
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; edge(s, a[0], a[1], b[0], b[1], t[i]); }
  return s;
}
/** 拼图块：flat 平躺顶面 y=0；否则竖立朝 +Z，厚度居中。uv = 局部坐标 + .5 */
export const gJig = (t: Tabs, depth = 0.2, flat = false) => cg(`j${t},${depth},${flat}`, () => {
  const b = Math.min(0.06, depth * 0.34);
  const g = new THREE.ExtrudeGeometry(jigShape(t), { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: 3, curveSegments: 5 });
  const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) + 0.5);
  if (flat) { g.rotateX(-PI / 2); g.translate(0, -(depth + b), 0); } else g.translate(0, 0, -depth / 2);
  return g;
});
export const gHeart = (depth = 0.3) => cg(`h${depth}`, () => {
  const s = new THREE.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(-0.15, -0.32, -0.64, -0.1, -0.56, 0.22); s.bezierCurveTo(-0.5, 0.54, -0.12, 0.6, 0, 0.32);
  s.bezierCurveTo(0.12, 0.6, 0.5, 0.54, 0.56, 0.22); s.bezierCurveTo(0.64, -0.1, 0.15, -0.32, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 5, curveSegments: 14 }); g.translate(0, 0, -depth / 2); return g;
});
export const gStar = (d = 0.2) => cg(`st${d}`, () => {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.26 : 0.5, a = PI / 2 + (i * PI) / 5; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(0, r); } s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 4 }); g.translate(0, 0, -d / 2); return g;
});

// ---------- 贴图 ----------
export function ctex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let _g: THREE.Texture | null = null;
export const glowTex = () => (_g ??= ctex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,.5)'); g.addColorStop(0.6, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }));
export const textTex = (txt: string, o: { w?: number; h?: number; size?: number; color?: string; bg?: string } = {}) => ctex(o.w ?? 512, o.h ?? 256, (c) => {
  const W = o.w ?? 512, H = o.h ?? 256; if (o.bg) { c.fillStyle = o.bg; c.fillRect(0, 0, W, H); }
  c.font = `${o.size ?? 120}px MVK, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.color ?? '#fff';
  const L = txt.split('\n'); L.forEach((l, i) => c.fillText(l, W / 2, H / 2 + (i - (L.length - 1) / 2) * (o.size ?? 120) * 1.15));
});

// ---------- 角色 ----------
let castTex: THREE.Texture | null = null;
export function setCast(t: THREE.Texture) { castTex = t; }
const NX = 14, NY = 18;
export interface Pose { flip?: boolean; s?: number; rot?: number; spin?: number; sx?: number; sy?: number; bend?: number; yaw?: number; pitch?: number; vis?: boolean; gy?: number; sway?: number; crop?: number }
export class Actor {
  mesh: THREE.Mesh; blob: THREE.Mesh; geo = new THREE.PlaneGeometry(1, 1, NX, NY);
  u = { map: { value: castTex }, tint: { value: new THREE.Color(1, 1, 1) }, rim: { value: new THREE.Color(1, 0.95, 0.85) }, rimK: { value: 0.5 }, dir: { value: new THREE.Vector2(0.6, 0.8) }, flip: { value: 1 }, sat: { value: 1 }, flash: { value: 0 }, alpha: { value: 1 }, ...{ uWC: G.wc, uWR: G.wr, uWOn: G.wOn, uWAmt: G.wAmt } };
  pos = new THREE.Vector3(); o: Pose = {}; w = 1; h = 2; ax = 0.5; blobK = 1;
  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide, alphaToCoverage: true,
      vertexShader: `varying vec2 vUv; varying vec3 vWP; varying float vH; uniform vec2 dir; void main(){ vUv=uv; vH=position.y; vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform vec3 rim; uniform float rimK; uniform vec2 dir; uniform float flip; uniform float sat; uniform float flash; uniform float alpha; varying vec2 vUv; varying vec3 vWP; varying float vH;
      ${WAVE}
      void main(){
        vec4 t = texture2D(map, vUv);
        float a = (t.a-.5)/max(fwidth(t.a),.0001)+.5; a=min(a, smoothstep(.12,.7,t.a)*1.05); a*=alpha; if(a<.04) discard;
        vec2 px = 1./vec2(${ATLAS_SIZE[0].toFixed(1)},${ATLAS_SIZE[1].toFixed(1)});
        vec2 d = vec2(dir.x*flip, dir.y)*px;
        float r1 = t.a - texture2D(map, vUv + d*7., 1.).a;
        float soft = textureLod(map, vUv + d*22., 4.6).a;   // 用模糊 alpha 近似体积：迎光侧亮，背光侧沉
        float soft2 = textureLod(map, vUv - d*22., 4.6).a;
        vec3 c = t.rgb; float g=dot(c,vec3(.3,.55,.15)); c=mix(vec3(g),c,sat);
        c *= tint * (1. + (soft2-soft)*.2);
        c += rim*rimK*clamp(r1,0.,1.)*(.35+c);
        c = mix(c, vec3(1.), flash);
        gl_FragColor = vec4(waveCol(c, vWP), clamp(a,0.,1.));
      }` });
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: castTex, alphaTest: 0.5, side: THREE.DoubleSide });
    this.blob = new THREE.Mesh(gPlane(1, 1), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0x0a1230, transparent: true, opacity: 0.5, depthWrite: false })); this.blob.rotation.x = -PI / 2; this.blob.renderOrder = 1;
  }
  tint(c: C, k = 1) { this.u.tint.value.set(c).multiplyScalar(k); return this; }
  rim(c: C, k = 0.5, dx = 0.6, dy = 0.8) { this.u.rim.value.set(c); this.u.rimK.value = k; this.u.dir.value.set(dx, dy); return this; }
  /** 摆姿势：脚底中心在 (x,y,z)。T 驱动呼吸和发梢摆动 */
  p(name: string, x: number, y: number, z: number, T: number, o: Pose = {}) {
    const f = FRAMES[name]; const [ax, ay, aw, ah, w, h, an] = f; this.o = o; this.pos.set(x, y, z);
    this.mesh.visible = this.blob.visible = o.vis !== false; if (!this.mesh.visible) return this;
    const s = o.s ?? 1, fl = o.flip ? -1 : 1; this.u.flip.value = fl; this.w = w; this.h = h; this.ax = an;
    const br = Math.sin(T * 3.1 + x) * 0.008, sx = s * (o.sx ?? 1) * (1 - br), sy = s * (o.sy ?? 1) * (1 + br), sway = o.sway ?? 1;
    const P = this.geo.attributes.position as THREE.BufferAttribute, U = this.geo.attributes.uv as THREE.BufferAttribute;
    const [W, H] = ATLAS_SIZE; const rot = o.rot ?? 0, spin = o.spin ?? 0, cr = Math.cos(rot), sr = Math.sin(rot), cs = Math.cos(spin), sp = Math.sin(spin), cy = h * 0.45;
    const crop = o.crop ?? 0;
    let n = 0;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, n++) {
      const u = i / NX, v = Math.max(1 - j / NY, crop); let px = (u - an) * w, py = v * h;
      const hh = py / 2, side = Math.abs(px) / 0.8;
      px += (o.bend ?? 0) * hh * hh + Math.sin(T * 2.3 + py * 1.7 + x * 3) * 0.016 * sway * (hh * hh + side * side * 0.8);
      py += Math.sin(T * 2.7 + px * 2.6) * 0.012 * sway * side;
      if (spin) { const a = px * cs - (py - cy) * sp, b = px * sp + (py - cy) * cs; px = a; py = b + cy; }
      px *= fl * sx; py *= sy; P.setXYZ(n, px * cr - py * sr, px * sr + py * cr, Math.sin(u * PI) * 0.05 * s);
      U.setXY(n, (ax + u * aw) / W, 1 - (ay + (1 - v) * ah) / H);
    }
    P.needsUpdate = U.needsUpdate = true; this.mesh.position.copy(this.pos); return this;
  }
  /** 手（或任意局部点）的世界坐标：dx,dy 用角色单位，dz 朝镜头 */
  at(dx: number, dy: number, dz = 0.12): V3 {
    const o = this.o, s = o.s ?? 1, fl = o.flip ? -1 : 1, r = o.rot ?? 0; const x = (dx + (o.bend ?? 0) * (dy / 2) ** 2) * fl * s * (o.sx ?? 1), y = dy * s * (o.sy ?? 1);
    return [this.pos.x + x * Math.cos(r) - y * Math.sin(r), this.pos.y + x * Math.sin(r) + y * Math.cos(r), this.pos.z + dz];
  }
  face(cam: THREE.Camera) {
    const o = this.o; const d = cam.position.clone().sub(this.mesh.getWorldPosition(new THREE.Vector3()));
    const yaw = o.yaw ?? Math.atan2(d.x, d.z) * 0.8, pit = o.pitch ?? -Math.atan2(d.y - 1, Math.hypot(d.x, d.z)) * 0.55;
    this.mesh.rotation.set(pit, yaw, 0, 'YXZ');
    const gy = o.gy ?? 0, hh = Math.max(0, this.pos.y - gy), s = (o.s ?? 1); const k = 1 / (1 + hh * 1.2);
    this.blob.position.set(this.pos.x, gy + 0.03, this.pos.z); this.blob.scale.set(1.7 * s * (1 + hh * 0.25), 0.9 * s * (1 + hh * 0.25), 1); (this.blob.material as THREE.MeshBasicMaterial).opacity = 0.55 * k * this.blobK;
  }
}

// ---------- 3D 笨鱼：抱碗的软陶小鲸 ----------
export class Fish {
  g = new THREE.Group(); tail = new THREE.Group(); eyes: THREE.Mesh[] = []; mouth: THREE.Mesh; bowl = new THREE.Group(); belly: THREE.Mesh; fins: THREE.Mesh[] = []; body = new THREE.Group(); jaw: THREE.Mesh;
  constructor(bowl = true) {
    const pts: THREE.Vector2[] = []; for (let i = 0; i <= 28; i++) { const t = i / 28; pts.push(new THREE.Vector2(Math.max(0.0001, Math.pow(Math.sin(PI * Math.pow(t, 0.72)), 0.72) * (0.62 - t * 0.06)), t * 1.9 - 0.95)); }
    const bg = new THREE.LatheGeometry(pts, 36); bg.rotateZ(PI / 2); // 头朝 +x? t 小端=−x
    const P = bg.attributes.position, col = new Float32Array(P.count * 3), a = new THREE.Color(0x7f98ff), b = new THREE.Color(0x3d57ee), w = new THREE.Color(0xeef1ff), c = new THREE.Color();
    for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < -0.2) c.copy(w); else c.copy(b).lerp(a, ss(-0.1, 0.6, y)); c.toArray(col, i * 3); }
    bg.setAttribute('color', new THREE.BufferAttribute(col, 3)); bg.computeVertexNormals();
    const bm = clayU(0xffffff, { r: 0.42 }); bm.vertexColors = true; this.belly = new THREE.Mesh(bg, bm); bm.side = THREE.DoubleSide; this.body.add(this.belly);
    const dk = clay(0x2c3dc4, { r: 0.45 });
    const st = new THREE.Mesh(gCap(0.13, 0.5), dk); st.rotation.z = 0.95; st.position.set(-0.2, 0.16, 0); this.tail.add(st);
    for (const s of [-1, 1]) { const f = new THREE.Mesh(gBall(0.3, 18), dk); f.scale.set(0.5, 0.22, 1.05); f.position.set(-0.46, 0.4, s * 0.23); f.rotation.set(s * 0.25, s * 0.5, 0.5); this.tail.add(f); }
    this.tail.position.set(-0.82, 0.02, 0); this.body.add(this.tail);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(gBall(0.095, 16), clay(0x0f1640, { r: 0.2 })); e.scale.set(0.6, 1.2, 0.8); e.position.set(0.63, 0.13, s * 0.4); this.body.add(e); this.eyes.push(e);
      const hl = new THREE.Mesh(gBall(0.035, 10), lit(0xffffff, 1.2)); hl.position.set(0.045, 0.035, s * 0.055); e.add(hl);
      const bl = new THREE.Mesh(gBall(0.1, 14), clay(0xff9bb8, { r: 0.9 })); bl.scale.set(0.5, 0.45, 0.5); bl.position.set(0.52, -0.06, s * 0.49); this.body.add(bl);
      const fin = new THREE.Mesh(gBall(0.26, 16), dk); fin.scale.set(1.1, 0.3, 0.55); fin.position.set(0.3, -0.26, s * 0.5); fin.rotation.set(s * 0.6, -s * 0.4, -0.2); this.body.add(fin); this.fins.push(fin);
    }
    this.mouth = new THREE.Mesh(gTor(0.07, 0.018, PI), clay(0x0f1640)); this.mouth.rotation.set(0, PI / 2, PI); this.mouth.position.set(0.86, -0.02, 0); this.body.add(this.mouth);
    this.jaw = new THREE.Mesh(gBall(0.2, 18), clay(0x5a1f3e, { r: 0.6 })); this.jaw.position.set(0.76, -0.04, 0); this.jaw.scale.setScalar(0.001); this.body.add(this.jaw);
    if (bowl) { this.bowl = riceBowl(0.34, 0x4d6bff); this.bowl.position.set(0.72, -0.62, 0); this.body.add(this.bowl); }
    this.g.add(this.body); this.g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }
  /** open 张嘴 0..1；face 眼睛：1 正常，0 眯眼，>1 瞪大 */
  up(T: number, o: { open?: number; eye?: number; wag?: number; puff?: number } = {}) {
    const bl = (T * 0.42) % 1 > 0.95 ? 0.12 : 1; const e = (o.eye ?? 1) * bl;
    this.eyes.forEach((m) => m.scale.set(0.6 * Math.max(1, e), 1.2 * Math.max(0.1, e), 0.8 * Math.max(1, e)));
    this.tail.rotation.z = Math.sin(T * 6 * (o.wag ?? 1)) * 0.25; this.tail.rotation.y = Math.sin(T * 4) * 0.2;
    this.fins.forEach((f, i) => (f.rotation.z = -0.2 + Math.sin(T * 5 + i) * 0.25));
    const op = o.open ?? 0; this.jaw.scale.set(0.9 * op + 0.001, 1.5 * op + 0.001, 1.6 * op + 0.001); this.mouth.visible = op < 0.05;
    const pf = o.puff ?? 0; this.belly.scale.set((1 + pf * 0.12), 1 + pf * 0.3, 1 + pf * 0.3);
    return this;
  }
}
export function riceBowl(r = 0.5, color: C = 0x4d6bff, rice = 1) {
  const g = new THREE.Group(); const pts = [[0.35, 0], [0.42, 0.02], [0.42, 0.08], [0.55, 0.14], [0.86, 0.42], [1, 0.8], [0.95, 0.82], [0.8, 0.46], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x * r, y * r));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), clay(color, { r: 0.35, side: THREE.DoubleSide })));
  const s = new THREE.Mesh(gBall(1, 28), clay(0xfffdf6, { r: 0.9 })); s.scale.set(r * 0.9, r * 0.62 * rice, r * 0.9); s.position.y = r * 0.72; g.add(s);
  for (let i = 0; i < 26; i++) { const a = hash(i) * PI * 2, b = hash(i + 50) * 1.2; const m = new THREE.Mesh(gCap(0.035, 0.05), clay(0xffffff, { r: 0.8 })); m.scale.setScalar(r * 1.6); m.position.set(Math.sin(b) * Math.cos(a) * r * 0.9, r * 0.72 + Math.cos(b) * r * 0.62 * rice, Math.sin(b) * Math.sin(a) * r * 0.9); m.rotation.set(a, b * 3, i); g.add(m); }
  sh(g); return g;
}
export function sh<T extends THREE.Object3D>(o: T, cast = true, recv = true): T { o.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; }

// ---------- 天空 ----------
export function sky(top: C, mid: C, bot: C, o: { stars?: number; sun?: V3; sunC?: C; sunK?: number; cloud?: number } = {}) {
  const c = (x: C) => ({ value: new THREE.Color(x) });
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: c(top), b: c(mid), c: c(bot), st: { value: o.stars ?? 0 }, sd: { value: new THREE.Vector3(...(o.sun ?? [0, 1, 0])).normalize() }, sc: c(o.sunC ?? 0), sk: { value: o.sun ? o.sunK ?? 1 : 0 }, cl: { value: o.cloud ?? 0 }, T: { value: 0 }, uWOn: G.wOn, uWR: G.wr, uWAmt: G.wAmt },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b,c,sd,sc; uniform float st,sk,cl,T,uWOn,uWR,uWAmt;
    float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.71)))*43758.54);} float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
    void main(){ vec3 q=normalize(d); float y=q.y; vec3 k=y>0.?mix(b,a,pow(y,.6)):mix(b,c,pow(-y,.5));
      if(cl>0.&&y>0.){ vec2 p=q.xz/(y+.25)*2.2+T*.03; float f=n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15; k=mix(k,vec3(1.,.98,.96),smoothstep(.52,.72,f)*cl*smoothstep(.0,.3,y)); }
      float s=max(dot(q,sd),0.); k+=sc*sk*(smoothstep(.9965,.9975,s)*1.3+pow(s,60.)*.5+pow(s,8.)*.22);
      if(st>0.){ vec3 g=floor(q*190.); float r=h(g); vec3 f=fract(q*190.)-.5; k+=step(.9955,r)*smoothstep(.5,.05,length(f))*(.6+.6*sin(T*3.+r*400.))*st*smoothstep(-.02,.25,y)*vec3(1.,.95,.85)*1.8; }
      if(uWOn>.5){ float gg=dot(k,vec3(.3,.55,.15)); k=mix(k,vec3(gg*.6,gg*.7,gg*.82),(1.-smoothstep(8.,30.,uWR))*uWAmt); }
      gl_FragColor=vec4(k,1.); }` }));
  m.renderOrder = -10; m.frustumCulled = false; m.userData.sky = 1; return m;
}

// ---------- 拼图地面（两种互补形状的 InstancedMesh） ----------
const DM = new THREE.Object3D(), DC = new THREE.Color();
export class Board {
  g = new THREE.Group(); im: THREE.InstancedMesh[]; map: [number, number][] = []; n: number; cx: number[] = []; cz: number[] = [];
  constructor(public nx: number, public nz: number, public size: number, color: (x: number, z: number, i: number) => C, o: { depth?: number; r?: number; wall?: boolean; mat?: THREE.Material } = {}) {
    const mat = o.mat ?? clay(0xffffff, { r: o.r ?? 0.7 }); this.n = nx * nz; const d = o.depth ?? 0.22;
    this.im = ([[1, -1, 1, -1], [-1, 1, -1, 1]] as Tabs[]).map((t) => { const m = new THREE.InstancedMesh(gJig(t, d, !o.wall), mat, Math.ceil(this.n / 2) + 1); m.count = 0; m.receiveShadow = true; m.castShadow = true; m.frustumCulled = false; this.g.add(m); return m; });
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const k = (x + z) % 2, i = this.im[k].count++; const id = this.map.push([k, i]) - 1; this.cx.push((x - (nx - 1) / 2) * size); this.cz.push((z - (nz - 1) / 2) * size);
      this.im[k].setColorAt(i, DC.set(color(x, z, id))); this.set(id);
    }
  }
  set(id: number, dy = 0, rx = 0, ry = 0, rz = 0, s = 1, dx = 0, dz = 0) {
    const [k, i] = this.map[id]; DM.position.set(this.cx[id] + dx, dy, this.cz[id] + dz); DM.rotation.set(rx, ry, rz); DM.scale.set(this.size * s, s, this.size * s); DM.updateMatrix();
    this.im[k].setMatrixAt(i, DM.matrix); this.im[k].instanceMatrix.needsUpdate = true;
  }
  /** 墙面用：直接给完整位姿 */
  put(id: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) {
    const [k, i] = this.map[id]; DM.position.set(x, y, z); DM.rotation.set(rx, ry, rz); DM.scale.setScalar(s); DM.updateMatrix(); this.im[k].setMatrixAt(i, DM.matrix); this.im[k].instanceMatrix.needsUpdate = true;
  }
  col(id: number, c: C) { const [k, i] = this.map[id]; this.im[k].setColorAt(i, DC.set(c)); this.im[k].instanceColor!.needsUpdate = true; }
}
/** 实例粒子 */
export class Many {
  m: THREE.InstancedMesh;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, public n: number, colors?: C[]) {
    this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.m.castShadow = false;
    if (colors) for (let i = 0; i < n; i++) this.m.setColorAt(i, DC.set(colors[i % colors.length])); for (let i = 0; i < n; i++) this.set(i, 0, 0, 0, 0);
  }
  set(i: number, x: number, y: number, z: number, s: number | V3, rx = 0, ry = 0, rz = 0) { DM.position.set(x, y, z); DM.rotation.set(rx, ry, rz); if (typeof s === 'number') DM.scale.setScalar(s); else DM.scale.set(...s); DM.updateMatrix(); this.m.setMatrixAt(i, DM.matrix); this.m.instanceMatrix.needsUpdate = true; }
}

// ---------- 布景小件 ----------
export const PAL = { cob: 0x2f63f0, sky: 0x8ecbff, org: 0xff8a3a, cream: 0xfff0d4, coral: 0xff6d62, mint: 0x8fdcc0, butter: 0xffd566, lav: 0xb9a6f5, pink: 0xffb3c7, navy: 0x1c2c6b, wood: 0xb87848, leaf: 0x6cc58a };
export function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent?: THREE.Object3D) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent?.add(o); return o; }
export function cloud(s = 1, c: C = 0xffffff, seed = 1, e = 0.12) { const g = new THREE.Group(), m = clay(c, { r: 1, e: c, ei: e }); [[0, 0, 0, 0.7], [0.65, -0.12, 0.1, 0.5], [-0.7, -0.1, 0, 0.55], [0.25, 0.32, -0.1, 0.52], [-0.3, 0.25, 0.1, 0.45], [1.05, -0.24, 0, 0.32], [-1.15, -0.22, 0.05, 0.34]].forEach(([x, y, z, r], i) => { const b = mesh(gBall(1, 20), m, x, y, z, g); b.scale.setScalar(r * (0.9 + hash(seed * 9 + i) * 0.25)); b.castShadow = false; }); g.scale.setScalar(s); return g; }
export function house(c: C, roof: C, h = 2, w = 1.8, seed = 1, win: C = 0xffe2a0, winK = 0.6) {
  const g = new THREE.Group(); mesh(gBox(w, h, 1.5, 0.12), clay(c), 0, h / 2, 0, g);
  const r = mesh(cg('roof', () => { const s = new THREE.Shape(); s.moveTo(-0.62, 0); s.lineTo(0.62, 0); s.lineTo(0, 0.56); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3 }); e.translate(0, 0, -0.5); return e; }), clay(roof), 0, h, 0, g); r.scale.set(w, w * 0.8, 1.7);
  const wm = clay(win, { e: win, ei: winK }); const rows = Math.max(1, Math.floor((h - 0.8) / 0.7));
  for (let i = 0; i < rows; i++) for (const s of [-1, 1]) { mesh(gBox(0.42, 0.46, 0.1, 0.05), clay(0xffffff), s * w * 0.24, h - 0.5 - i * 0.7, 0.75, g); mesh(gBox(0.32, 0.36, 0.1, 0.04), wm, s * w * 0.24, h - 0.5 - i * 0.7, 0.78, g); }
  mesh(gBox(0.42, 0.66, 0.12, 0.1), clay(PAL.wood), (hash(seed) - 0.5) * 0.4, 0.33, 0.76, g); return g;
}
export function tree(c: C = PAL.leaf, s = 1, seed = 1) { const g = new THREE.Group(); mesh(gCyl(0.1, 0.15, 0.9), clay(PAL.wood), 0, 0.45, 0, g); [[0, 1.35, 0, 0.62], [0.36, 1.1, 0.1, 0.42], [-0.38, 1.12, 0.05, 0.44], [0.08, 1.75, -0.05, 0.4]].forEach(([x, y, z, r], i) => mesh(gBall(1, 18), clay(c, { r: 0.95 }), x, y, z, g).scale.setScalar(r * (0.92 + hash(seed + i) * 0.2))); g.scale.setScalar(s); return g; }
export function lamp(on = 1) { const g = new THREE.Group(), d = clay(0x2b3563, { r: 0.4 }); mesh(gCyl(0.06, 0.1, 3.2), d, 0, 1.6, 0, g); mesh(gCyl(0.2, 0.26, 0.2), d, 0, 0.1, 0, g); mesh(gTor(0.3, 0.05, PI), d, 0.3, 3.2, 0, g); mesh(gCyl(0.1, 0.3, 0.2), d, 0.6, 3.12, 0, g); mesh(gBall(0.19, 18), lit(0xffd98a, 1 + on * 1.6), 0.6, 2.98, 0, g).castShadow = false; return g; }
export function gift(s = 1, c: C = 0xffffff, rib: C = PAL.sky) { const g = new THREE.Group(), lid = new THREE.Group(); mesh(gBox(1.5, 1.3, 1.5, 0.1), clay(c), 0, 0.65, 0, g); mesh(gBox(0.3, 1.32, 1.54, 0.06), clay(rib), 0, 0.65, 0, g); mesh(gBox(1.54, 1.32, 0.3, 0.06), clay(rib), 0, 0.65, 0, g); mesh(gBox(1.7, 0.36, 1.7, 0.1), clay(c), 0, 0.18, 0, lid); mesh(gBox(0.32, 0.38, 1.74, 0.08), clay(rib), 0, 0.18, 0, lid); mesh(gBox(1.74, 0.38, 0.32, 0.08), clay(rib), 0, 0.18, 0, lid); for (const d of [-1, 1]) { const b = mesh(gTor(0.26, 0.09), clay(rib), d * 0.3, 0.55, 0, lid); b.rotation.z = d * 0.5; b.scale.set(1.3, 0.8, 1.2); } lid.position.y = 1.3; g.add(lid); g.scale.setScalar(s); return { g, lid }; }
/** 折纸花：open 0..1 展开 */
export class PaperFlower {
  g = new THREE.Group(); pet: THREE.Group[] = [];
  constructor(c: C = PAL.org, n = 6) {
    const m = clay(c, { side: THREE.DoubleSide, flat: true, r: 0.9 }), geo = cg('petal', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.26, 0.42, 0.1, 0, 0.5, -0.04, 0, 0, 0, 0, 0.5, -0.04, -0.26, 0.42, 0.1, 0.26, 0.42, 0.1, 0, 0.86, 0.06, 0, 0.5, -0.04, 0, 0.5, -0.04, 0, 0.86, 0.06, -0.26, 0.42, 0.1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(24).fill(0), 2)); g.computeVertexNormals(); return g; });
    for (let i = 0; i < n; i++) { const p = new THREE.Group(); p.rotation.z = (i / n) * PI * 2; const h = new THREE.Group(); mesh(geo, m, 0, 0, 0, h); p.add(h); this.pet.push(h); this.g.add(p); }
    mesh(gBall(0.14, 14), clay(PAL.butter), 0, 0, 0.08, this.g);
  }
  open(k: number) { this.pet.forEach((p) => (p.rotation.x = lerp(1.45, 0.25, k))); return this; }
}
/** 折纸鸟：拍翅 */
export class PaperBird {
  g = new THREE.Group(); l = new THREE.Group(); r = new THREE.Group();
  constructor(c: C = 0xffffff) {
    const m = clay(c, { side: THREE.DoubleSide, flat: true, r: 0.95, e: c, ei: 0.12 }); const tri = (v: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); return g; };
    mesh(tri([-0.5, 0, 0, 0.5, 0, 0, 0, -0.34, 0, -0.5, 0, 0, -1.05, 0.42, 0, -0.3, -0.12, 0, 0.5, 0, 0, 0.3, -0.12, 0, 0.86, 0.5, 0, 0.86, 0.5, 0, 0.78, 0.36, 0, 1.12, 0.32, 0]), m, 0, 0, 0, this.g);
    mesh(tri([-0.42, 0, 0, 0.4, 0, 0, -0.1, 0.15, 1.15]), m, 0, 0, 0, this.l); mesh(tri([-0.42, 0, 0, 0.4, 0, 0, -0.1, 0.15, -1.15]), m, 0, 0, 0, this.r); this.g.add(this.l, this.r);
  }
  flap(a: number) { this.l.rotation.x = -a; this.r.rotation.x = a; return this; }
}
export function phone(c: C) { const g = new THREE.Group(), hs = new THREE.Group(); mesh(gBox(1.5, 0.55, 1.1, 0.2), clay(c, { r: 0.4 }), 0, 0.28, 0, g); const d = mesh(gCyl(0.36, 0.36, 0.1), clay(0xfffaf0), 0, 0.5, 0.3, g); d.rotation.x = 0.7; for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; const b = mesh(gBall(0.055, 8), clay(c), Math.cos(a) * 0.23, 0.55 - Math.sin(a) * 0.17, 0.34 + Math.sin(a) * 0.2, g); b.castShadow = false; } mesh(gCap(0.13, 1.2), clay(c, { r: 0.4 }), 0, 0.2, 0, hs).rotation.z = PI / 2; for (const s of [-1, 1]) mesh(gCyl(0.24, 0.28, 0.26), clay(c, { r: 0.4 }), s * 0.66, 0.08, 0, hs); hs.position.set(0, 0.62, -0.2); g.add(hs); return { g, hs }; }
export function sofa(c: C, w = 3.6) { const g = new THREE.Group(), m = clay(c, { r: 0.95 }); mesh(gBox(w, 0.6, 1.5, 0.2), m, 0, 0.35, 0, g); mesh(gBox(w, 1.7, 0.5, 0.24), m, 0, 0.95, -0.7, g); for (const s of [-1, 1]) mesh(gBox(0.5, 1.05, 1.6, 0.24), m, s * (w / 2 + 0.1), 0.55, 0, g); for (const s of [-1, 1]) mesh(gBox(w / 2 - 0.1, 0.25, 1.35, 0.12), clay(new THREE.Color(c).offsetHSL(0, 0, 0.06)), s * w / 4, 0.7, 0.08, g); return g; }
/** 小羊玩偶：只在柜角、枕边待着的新年小彩蛋 */
export function sheep(s = 0.5) { const g = new THREE.Group(); [[0, 0.5, 0, 0.5], [0.3, 0.6, 0.1, 0.32], [-0.35, 0.58, 0.05, 0.34], [0, 0.82, 0, 0.35], [-0.1, 0.45, 0.32, 0.32], [0.24, 0.42, 0.28, 0.28]].forEach(([x, y, z, r]) => mesh(gBall(1, 16), clay(0xfffaf0, { r: 1 }), x, y, z, g).scale.setScalar(r)); mesh(gBall(0.26, 16), clay(0xf0d0b4), 0.1, 0.72, 0.5, g); for (const d of [-1, 1]) { mesh(gBall(0.035, 8), clay(0x222233), 0.1 + d * 0.1, 0.76, 0.74, g); const h = mesh(gTor(0.13, 0.05, PI * 1.4), clay(PAL.butter), 0.1 + d * 0.26, 0.88, 0.42, g); h.rotation.y = d * 0.6; mesh(gCyl(0.07, 0.07, 0.3), clay(0x4a4458), d * 0.2, 0.12, 0.2, g); } mesh(gBox(0.4, 0.1, 0.3, 0.04), clay(0xe0453a), 0.08, 0.5, 0.55, g); g.scale.setScalar(s); return g; }
export function umbrella(c: C, c2: C) { const g = new THREE.Group(), dome = new THREE.Group(); const N = 8; for (let i = 0; i < N; i++) mesh(cg('umb', () => new THREE.SphereGeometry(1.35, 8, 10, 0, (PI * 2) / 8, 0, 1.15)), clay(i % 2 ? c : c2, { side: THREE.DoubleSide }), 0, -0.55, 0, dome).rotation.y = (i / N) * PI * 2; mesh(gBall(0.07, 10), clay(PAL.butter), 0, 0.85, 0, dome); dome.position.y = 1.6; g.add(dome); mesh(gCyl(0.03, 0.03, 2.2), clay(0xf5e6cc), 0, 1.2, 0, g); mesh(gTor(0.1, 0.03, PI), clay(c), 0.1, 0.1, 0, g).rotation.z = PI; return { g, dome }; }
export function tvSet(tex: THREE.Texture) { const g = new THREE.Group(); mesh(gBox(3, 2.1, 1.2, 0.3), clay(PAL.org), 0, 1.35, 0, g); mesh(gBox(2.5, 1.65, 0.2, 0.2), clay(0x2a2540), 0, 1.35, 0.55, g); mesh(gPlane(2.3, 1.45), lit(0xffffff, 1.1, { map: tex }), 0, 1.35, 0.67, g).castShadow = false; for (const s of [-1, 1]) { mesh(gCyl(0.06, 0.06, 0.4), clay(PAL.wood), s, 0.15, 0, g); const a = mesh(gCyl(0.025, 0.025, 1), clay(0x777a90), s * 0.35, 2.8, 0, g); a.rotation.z = -s * 0.5; mesh(gBall(0.07, 8), clay(PAL.coral), s * 0.6, 3.25, 0, g); } return g; }
export function bike(c: C) { const g = new THREE.Group(), w: THREE.Group[] = []; const m = clay(c, { r: 0.4 }); for (const x of [-0.95, 0.95]) { const q = new THREE.Group(); mesh(gTor(0.5, 0.07), clay(0x39405f), 0, 0, 0, q); for (let i = 0; i < 6; i++) { const s = mesh(gCyl(0.012, 0.012, 0.96, 6), clay(0xdfe4f5), 0, 0, 0, q); s.rotation.z = (i / 6) * PI; } q.position.set(x, 0.55, 0); g.add(q); w.push(q); } const bar = (a: V3, b: V3, r = 0.055) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); const o = mesh(gCyl(r, r, 1), m, 0, 0, 0, g); o.scale.y = A.distanceTo(B); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); }; bar([-0.95, 0.55, 0], [-0.3, 1.15, 0]); bar([-0.95, 0.55, 0], [0, 0.5, 0]); bar([0, 0.5, 0], [-0.3, 1.25, 0]); bar([-0.3, 1.1, 0], [0.7, 1.2, 0]); bar([0, 0.5, 0], [0.7, 1.2, 0]); bar([0.95, 0.55, 0], [0.62, 1.6, 0]); bar([0.62, 1.6, -0.3], [0.62, 1.6, 0.3], 0.04); mesh(gBox(0.5, 0.12, 0.3, 0.06), clay(PAL.wood), -0.32, 1.3, 0, g); mesh(gBox(0.8, 0.08, 0.4, 0.04), clay(PAL.wood), -1.0, 1.15, 0, g); return { g, w }; }
