import * as THREE from 'three';
import FR from '../assets/frames.json';
import { cyl, merge, mesh, rbox, sph, type Part, V, fr, hop, squash, lerp } from './kit';

export type Who = 'whale' | 'claude' | 'gpt' | 'gemini' | 'big';
type Rect = number[]; // x y w h ox oy headCx headTop
const DATA = FR as unknown as Record<Who, { w: number; h: number; f: Record<string, Rect[]> }>;
/** 站姿高度归一化到同一身高（世界单位/像素） */
const HT: Record<Who, number> = { whale: 1.72, claude: 1.74, gpt: 1.84, gemini: 1.78, big: 1.62 };
const PXS = Object.fromEntries((Object.keys(HT) as Who[]).map((w) => { const f = DATA[w].f.idle ?? DATA[w].f.float; return [w, HT[w] / -f[0][5]]; })) as Record<Who, number>;
export const light = { key: { value: new THREE.Color(1, 1, 1) }, amb: { value: new THREE.Color(1, 1, 1) }, rim: { value: new THREE.Color(1, 1, 1) }, dir: { value: V(0.4, 0.8, 0.5) } };

const VERT = `uniform vec4 uRect,uUv; uniform float uBend,uT,uSl; varying vec2 vU; varying float vId; varying vec3 vW;
void main(){ vU=vec2(uUv.x+uv.x*uUv.z,uUv.y+(1.-uv.y)*uUv.w); float id=float(gl_InstanceID); vId=id;
 vec3 p=vec3(uRect.x+uv.x*uRect.z,uRect.y+uv.y*uRect.w,-id*uSl);
 float yy=max(p.y,0.); p.x+=uBend*yy*yy*.22+sin(uT*5.+yy*4.+p.x*3.)*.012*yy*abs(p.x); p.y+=sin(uT*4.+p.x*5.)*.006*abs(p.x);
 float e=1.-id*.006; p.x*=e;
 vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG = `uniform sampler2D map; uniform vec2 uTx; uniform vec3 uKey,uAmb,uRimC,uDir,uTint; uniform float uFlip,uSil,uTintK; varying vec2 vU; varying float vId; varying vec3 vW;
float H(vec2 u){ return textureLod(map,u,4.).a*.5+textureLod(map,u,5.3).a*.5; }
void main(){ vec4 t=texture2D(map,vU); float a=clamp((t.a-.5)/max(fwidth(t.a),.0001)+.5,0.,1.); if(a<.02) discard;
 vec2 e=uTx*14.; float hx=H(vU+vec2(e.x,0.))-H(vU-vec2(e.x,0.)); float hy=H(vU+vec2(0.,e.y))-H(vU-vec2(0.,e.y));
 vec3 n=normalize(vec3(-hx*2.4*uFlip,hy*2.4,1.)); vec3 L=normalize((viewMatrix*vec4(uDir,0.)).xyz);
 float d=dot(n,L)*.5+.5; vec3 c=t.rgb/max(t.a,.6); 
 vec3 lit=uAmb*(.78+.22*n.y)+uKey*smoothstep(.2,.95,d);
 vec3 o=c*lit; float edge=1.-H(vU); float rl=smoothstep(.15,.6,edge)*smoothstep(-.1,.7,dot(n.xy,normalize(L.xy+vec2(.0001,.4)))); o+=uRimC*rl*(.25+c)*.75;
 if(vId>.5) o=c*(uAmb*.62+uKey*.16)*(1.-vId*.03);
 o=mix(o,uTint*(.35+.65*dot(c,vec3(.33))),uTintK); o=mix(o,uAmb*vec3(.10,.05,.09)+uRimC*rl*rl*.42,uSil);
 gl_FragColor=vec4(o,a); }`;

function horn(side: number, col: string, col2: string): Part[] {
  const out: Part[] = []; for (let i = 0; i < 11; i++) { const a = i * 0.46, r = 0.15 * (1 - i * 0.045), s = 0.075 * (1 - i * 0.068); out.push({ g: sph(1, 12, 10), c: i % 2 ? col : col2, s: [s, s, s * 0.95], p: [side * (0.02 + Math.sin(a) * r + i * 0.004), Math.cos(a) * r - 0.14, -0.02 + i * 0.012] }); }
  return out;
}
interface Fit { hw: number; hh: number; neck: number; wool: string; horn: [string, string] | null; scarf: [string, string]; fat?: number }
/** 每个人的羊装配色都不同：奶油 / 蜜桃 / 薰衣草 / 芝麻糯米 */
const FIT: Record<Who, Fit> = {
  whale: { hw: 0.4, hh: 0.62, neck: 0.7, wool: '#fff3df', horn: ['#e59a55', '#f4c083'], scarf: ['#d8402f', '#ffe3b8'] },
  claude: { hw: 0.36, hh: 0.62, neck: 0.68, wool: '#ffd9c9', horn: ['#7d9a5c', '#b4c98a'], scarf: ['#3f7f78', '#f5ead2'] },
  gpt: { hw: 0.36, hh: 0.6, neck: 0.76, wool: '#e6dcff', horn: null, scarf: ['#e8a628', '#fff2cf'] },
  gemini: { hw: 0.43, hh: 0.64, neck: 0.78, wool: '#66707a', horn: null, scarf: ['#c23a35', '#f1e2c8'] },
  big: { hw: 0.42, hh: 0.62, neck: 0.76, wool: '#f7f7f2', horn: ['#5b4b53', '#8b7580'], scarf: ['#5b86c9', '#ffffff'], fat: 1.24 },
};

export class Actor {
  root = new THREE.Group(); inner = new THREE.Group(); body: THREE.InstancedMesh; cos = new THREE.Group(); hat = new THREE.Group(); scarf = new THREE.Group();
  u: Record<string, THREE.IUniform>; private fit: Fit; private flip = 1; private own: THREE.Texture; static alt: THREE.Texture; hx = 0; hy = 1.6;
  constructor(readonly who: Who, tex: THREE.Texture, fur: THREE.Material, wool: THREE.Material) {
    const d = DATA[who]; this.fit = FIT[who]; this.own = tex;
    this.u = {
      map: { value: tex }, uTx: { value: new THREE.Vector2(1 / d.w, 1 / d.h) }, uRect: { value: new THREE.Vector4() }, uUv: { value: new THREE.Vector4() }, uBend: { value: 0 }, uT: { value: 0 }, uSl: { value: 0.022 },
      uKey: light.key, uAmb: light.amb, uRimC: light.rim, uDir: light.dir, uFlip: { value: 1 }, uSil: { value: 0 }, uTint: { value: new THREE.Color('#fff') }, uTintK: { value: 0 },
    };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, alphaToCoverage: true });
    this.body = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 10, 16).translate(0.5, 0.5, 0), m, 7);
    for (let i = 0; i < 7; i++) this.body.setMatrixAt(i, new THREE.Matrix4());
    this.body.frustumCulled = false; this.body.castShadow = true;
    this.body.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, side: THREE.DoubleSide, fragmentShader: `#include <packing>\nuniform sampler2D map; varying vec2 vU; void main(){ if(texture2D(map,vU).a<.5) discard; gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }` });
    this.buildCostume(fur, wool); this.inner.add(this.body, this.cos); this.cos.add(this.hat, this.scarf); this.root.add(this.inner); this.set('idle', 0);
  }
  /* 角色贴图占 z∈[-0.13,0] 的薄层；服装部件要么整体在前(z>0)，要么整体在后(z<-0.14)，避免穿插 */
  private buildCostume(fur: THREE.Material, wool: THREE.Material) {
    const f = this.fit, w = this.who;
    if (w === 'gemini') { // 阿呜的自制狼帽：一只耳朵耷拉着，两颗扣子眼不配对
      const c = f.wool, c2 = '#8d97a0', p: Part[] = [
        { g: new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, 1.75), c, s: [0.52, 0.44, 0.4], p: [0, -0.15, -0.05] },
        { g: new THREE.TorusGeometry(0.48, 0.05, 8, 30), c: c2, r: [Math.PI / 2, 0, 0], s: [1, 0.82, 1], p: [0, -0.19, -0.05] },
        { g: new THREE.ConeGeometry(0.17, 0.46, 14), c, p: [-0.33, 0.35, -0.05], r: [0, 0, 0.28], s: [1, 1, 0.55] }, { g: new THREE.ConeGeometry(0.1, 0.32, 12), c: '#e8a99a', p: [-0.325, 0.32, 0.02], r: [0, 0, 0.28], s: [1, 1, 0.4] },
        { g: new THREE.ConeGeometry(0.17, 0.28, 14), c, p: [0.33, 0.27, -0.05], r: [0, 0, -0.35], s: [1, 1, 0.55] }, { g: new THREE.ConeGeometry(0.13, 0.27, 14), c: c2, p: [0.5, 0.3, 0], r: [0, 0, -2.5], s: [1, 1, 0.5] },
        { g: rbox(0.36, 0.17, 0.4, 0.08), c: '#d9cfc0', p: [0, -0.04, 0.4], r: [0.16, 0, 0] }, { g: sph(0.07), c: '#2c2328', p: [0, 0.04, 0.6], s: [1.2, 0.85, 0.8] },
        { g: cyl(0.075, 0.075, 0.03), c: '#e4573d', p: [-0.2, 0.12, 0.29], r: [1.3, 0, 0.2] }, { g: cyl(0.095, 0.095, 0.03), c: '#ffe9bf', p: [0.21, 0.13, 0.28], r: [1.3, 0, -0.2] },
      ];
      for (const [x, y] of [[-0.215, 0.135], [-0.185, 0.105], [0.23, 0.15], [0.19, 0.11]]) p.push({ g: sph(0.014, 6, 6), c: '#33272b', p: [x, y, 0.315] });
      for (let i = -3; i <= 3; i++) p.push({ g: new THREE.ConeGeometry(0.036, 0.09, 6), c: '#fff8ea', p: [i * 0.048, -0.15, 0.55 - Math.abs(i) * 0.02], r: [Math.PI, 0, 0] });
      this.hat.add(mesh(merge(p), fur));
    } else {
      const ring: Part[] = [], N = 15;
      for (let i = 0; i < N; i++) { const a = lerp(-0.45, Math.PI + 0.45, i / (N - 1)), s = 0.15 + 0.035 * Math.sin(i * 2.7); ring.push({ g: sph(s, 16, 12), c: f.wool, p: [Math.cos(a) * f.hw * 1.12, -f.hh * 0.5 + Math.sin(a) * f.hh * 0.56, -0.34 + 0.02 * Math.sin(i * 1.9)] }); }
      for (let i = 0; i < 7; i++) { const x = (i - 3) / 3, r = 0.12 - Math.abs(x) * 0.025; ring.push({ g: sph(r, 14, 10), c: f.wool, p: [x * f.hw * 0.66, 0.055 - x * x * 0.1, 0.095], s: [1, 1, 0.65] }); }
      if (w === 'big') ring.push({ g: sph(0.2), c: '#fffdf6', p: [0.02, 0.25, 0.02], s: [1.15, 0.8, 0.7] }, { g: sph(0.05, 10, 8), c: '#d8402f', p: [0.02, 0.41, 0.08] });
      this.hat.add(mesh(merge(ring), wool));
      if (f.horn) this.hat.add(mesh(merge([-1, 1].flatMap((sd) => horn(sd, ...f.horn!).map((q) => ({ ...q, p: [q.p![0] + sd * f.hw * 0.9, q.p![1] + 0.09, q.p![2] + 0.12] as [number, number, number] })))), fur));
      this.hat.add(mesh(merge([-1, 1].flatMap((s) => [{ g: sph(0.1, 14, 10), c: f.wool, p: [s * f.hw * 1.22, -0.27, 0.07] as [number, number, number], s: [1.7, 0.72, 0.45] as [number, number, number], r: [0, 0, s * -0.42] as [number, number, number] }, { g: sph(0.07, 12, 8), c: '#f3a7a0', p: [s * f.hw * 1.24, -0.275, 0.11] as [number, number, number], s: [1.6, 0.6, 0.35] as [number, number, number], r: [0, 0, s * -0.42] as [number, number, number] }])), fur));
    }
    // 卷毛领 + 彩缎结 + 小金铃：贴在胸前，不再是会穿过身体的整圈围巾
    const [a, b] = f.scarf;
    if (w !== 'gemini') { const col: Part[] = []; for (let i = 0; i < 9; i++) { const q = lerp(0.05, Math.PI - 0.05, i / 8); col.push({ g: sph(0.062 + 0.008 * (i % 2), 12, 10), c: '#fffaf0', p: [Math.cos(q) * 0.21, -Math.sin(q) * 0.075, 0.08], s: [1, 1, 0.75] }); } this.scarf.add(mesh(merge(col), wool)); }
    const bell: Part[] = [{ g: sph(0.068, 18, 14), c: '#ffc63d', p: [0, -0.165, 0.12], s: [1, 0.96, 0.7] }, { g: rbox(0.085, 0.016, 0.02, 0.006, 1), c: '#7a4a12', p: [0, -0.185, 0.17] }, { g: sph(0.016, 8, 6), c: '#7a4a12', p: [0, -0.21, 0.16] }, { g: sph(0.032, 10, 8), c: b, p: [0, -0.095, 0.14] }];
    for (const s of [-1, 1]) bell.push({ g: new THREE.ConeGeometry(0.05, 0.12, 10), c: a, p: [s * 0.07, -0.095, 0.13], r: [0, 0, s * Math.PI / 2], s: [1, 1, 0.5] });
    this.scarf.add(mesh(merge(bell), fur));
  }
  /** 选动作帧；f 为浮点帧号，自动循环；hold=true 则播完定格 */
  set(anim: string, f: number, hold = false): this {
    const w: Who = !DATA[this.who].f[anim] && this.who === 'whale' && DATA.big.f[anim] ? 'big' : this.who, d = DATA[w], PX = w === this.who ? PXS[w] : PXS.big * (HT.whale / HT.big), fs = d.f[anim] ?? d.f.idle ?? d.f.float, n = fs.length, i = hold ? Math.min(n - 1, Math.max(0, Math.floor(f))) : ((Math.floor(f) % n) + n) % n, r = fs[i];
    this.u.map.value = w === this.who ? this.own : Actor.alt; this.u.uTx.value.set(1 / d.w, 1 / d.h);
    this.u.uUv.value.set(r[0] / d.w, r[1] / d.h, r[2] / d.w, r[3] / d.h); this.u.uRect.value.set(r[4] * PX, -(r[5] + r[3]) * PX, r[2] * PX, r[3] * PX);
    this.hx = r[6] * PX; this.hy = -r[7] * PX; this.hat.position.set(this.hx, this.hy, 0.02); this.scarf.position.set(this.hx * 0.75, this.hy - this.fit.neck, 0.03); const fly = anim === 'hover'; this.scarf.visible = !fly; this.hat.visible = !fly; this.body.scale.setScalar(fly ? 1.45 : 1); this.hat.rotation.set(0, 0, 0); return this;
  }
  reset() { this.root.visible = false; this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.scale.setScalar(1); this.inner.position.set(0, 0, 0); this.inner.rotation.set(0, 0, 0); this.inner.scale.set(this.fit.fat ?? 1, 1, 1); this.u.uBend.value = 0; this.u.uSil.value = 0; this.u.uTintK.value = 0; this.u.uFlip.value = 1; this.flip = 1; this.cos.visible = true; this.body.visible = true; this.wool(1); }
  wool(k: number) { this.hat.scale.setScalar(k); }
  at(x: number, y: number, z: number): this { this.root.visible = true; this.root.position.set(x, y, z); return this; }
  scale(s: number): this { this.root.scale.setScalar(s); return this; }
  face(dir: 1 | -1): this { this.flip = dir; this.u.uFlip.value = dir; this.inner.scale.x = Math.abs(this.inner.scale.x) * dir; return this; }
  sq(sy: number): this { const f = this.fit.fat ?? 1; this.inner.scale.set((f * this.flip) / Math.sqrt(Math.max(0.05, sy)), sy, 1); return this; }
  rot(z: number, x = 0, y = 0): this { this.root.rotation.set(x, y, z); return this; }
  tilt(z: number, py = 0.8): this { this.inner.rotation.z = z; this.inner.position.set(Math.sin(z) * py, py - Math.cos(z) * py, 0); return this; }
  bend(b: number): this { this.u.uBend.value = b; return this; }
  /** 踩拍蹦跳：高度 + 压扁回弹 + 左右摇头；ph 为错拍 */
  bounce(b: number, h = 0.35, rock = 0.1, ph = 0): this { const q = b + ph; this.sq(squash(q)); this.root.position.y += hop(q) * h; this.tilt((Math.floor(q) % 2 ? 1 : -1) * rock * Math.sin(fr(q) * Math.PI)); return this; }
  tint(c: string, k: number): this { this.u.uTint.value.set(c); this.u.uTintK.value = k; return this; }
}
