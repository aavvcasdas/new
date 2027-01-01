// 引擎：25 个镜头各自一套场景；景深 + 泛光 + 调色 + 拼图转场 + 拼图歌词条，全部在一条后期链里合成（导出画面与预览一致）。
import * as THREE from 'three';
import castUrl from './assets/cast.webp';
import fontUrl from './assets/zcool.woff2';
import { LYRICS } from './data.gen';
import { Actor, Fish, G, clamp, gPlane, hash, inv, jigShape, setCast, sky, spring, type C, type V3 } from './kit';

export const DURATION = 60.8;
export const BEAT = 60 / 95, BEAT0 = 20.68;
export interface F { T: number; t: number; u: number; dur: number; beat: number; bar: number; kick: number }
export interface Out { p: V3; l: V3; fov?: number; roll?: number; shake?: number; focus?: number; dof?: number; white?: number; black?: number; warm?: number; lyric?: boolean; vig?: number }
export interface Shot { id: string; t0: number; name: string; tr?: [string, number]; build: (k: Kit) => (f: F) => Out }

export class Kit {
  s = new THREE.Scene(); actors: Actor[] = []; skies: THREE.Mesh[] = []; sun!: THREE.DirectionalLight; hemi!: THREE.HemisphereLight;
  constructor(private eng: Engine) {}
  add<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T { o.position.set(x, y, z); this.s.add(o); return o; }
  who(): Actor { const a = new Actor(); this.actors.push(a); this.s.add(a.mesh, a.blob); return a; }
  fish(s = 1, bowl = true) { const f = new Fish(bowl); f.g.scale.setScalar(s); this.s.add(f.g); return f; }
  light(h: [C, C, number], d: [C, number, number, number, number], r = 9, bias = -0.0006) {
    this.hemi = new THREE.HemisphereLight(...h); this.s.add(this.hemi); const l = new THREE.DirectionalLight(d[0], d[1]); l.position.set(d[2], d[3], d[4]); l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048); const c = l.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.5; c.far = 60; l.shadow.bias = bias; l.shadow.normalBias = 0.03; l.shadow.radius = 5; this.s.add(l, l.target); this.sun = l;
  }
  point(c: C, k: number, x: number, y: number, z: number, dist = 12) { const p = new THREE.PointLight(c, k, dist, 1.6); p.position.set(x, y, z); this.s.add(p); return p; }
  fog(c: C, a: number, b: number) { this.s.fog = new THREE.Fog(c, a, b); this.s.background = new THREE.Color(c); }
  sky(a: C, b: C, c: C, o = {}) { const m = sky(a, b, c, o); this.skies.push(m); this.s.add(m); return m; }
  snap(id: string, t: number): THREE.Texture { return this.eng.snap(id, t); }
}

const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const JIG = `
bool tab(vec2 d){ return length(d-vec2(.17,0.))<.115 || (d.x<.12&&abs(d.y)<.062); } // d.x=离边距离 d.y=沿边偏移
vec2 cellOf(vec2 p){ // p 单位为格；返回带凹凸榫的格子编号
  vec2 c=floor(p), f=p-c; bool s=mod(c.x+c.y,2.)<.5;
  if(s){ if(tab(vec2(1.-f.x,f.y-.5))) return c+vec2(1,0); if(tab(vec2(f.x,f.y-.5))) return c-vec2(1,0); }
  else { if(tab(vec2(1.-f.y,f.x-.5))) return c+vec2(0,1); if(tab(vec2(f.y,f.x-.5))) return c-vec2(0,1); }
  return c; }`;

export class Engine {
  r: THREE.WebGLRenderer; cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 700);
  private a!: THREE.WebGLRenderTarget; private b!: THREE.WebGLRenderTarget; private m!: THREE.WebGLRenderTarget; private q1!: THREE.WebGLRenderTarget; private q2!: THREE.WebGLRenderTarget; private e1!: THREE.WebGLRenderTarget; private e2!: THREE.WebGLRenderTarget;
  private quad = new THREE.Mesh(gPlane(2, 2)); private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mix: THREE.ShaderMaterial; private blur: THREE.ShaderMaterial; private fin: THREE.ShaderMaterial;
  private ly = document.createElement('canvas'); private lt: THREE.CanvasTexture; private lkey = '';
  private built = new Map<string, { k: Kit; up: (f: F) => Out }>(); private snaps = new Map<string, { id: string; t: number; rt: THREE.WebGLRenderTarget }>();
  lyrics = true; ready = false; w = 0; h = 0;
  constructor(public canvas: HTMLCanvasElement, public shots: Shot[]) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.r.setPixelRatio(1);
    this.quad.frustumCulled = false; this.qs.add(this.quad); this.ly.width = 1920; this.ly.height = 200; this.lt = new THREE.CanvasTexture(this.ly); this.lt.colorSpace = THREE.NoColorSpace; this.lt.generateMipmaps = false; this.lt.minFilter = THREE.LinearFilter; this.lt.premultiplyAlpha = true;
    const S = (f: string, u: Record<string, unknown>) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false });
    this.mix = S(`varying vec2 v; uniform sampler2D A,B; uniform int k; uniform float p; ${JIG}
      float hs(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}
      float heart(vec2 q){ q.y=-q.y*1.05+.12; q.x*=.95; float a=q.x*q.x+q.y*q.y-1.; q.y=-q.y; a=q.x*q.x+q.y*q.y-1.; return a*a*a-q.x*q.x*q.y*q.y*q.y; }
      void main(){ vec3 c;
        if(k==1){ vec2 g=vec2(9.6,5.4); vec2 id=cellOf(v*g); float o=(id.x/g.x*.6+(1.-id.y/g.y)*.15+hs(id)*.25); float z=clamp((p*1.45-o)*2.4,0.,1.); vec2 ce=(id+.5)/g; float sc=1.-pow(1.-z,3.); float an=(1.-z)*(hs(id+3.)-.5)*1.6;
          vec2 q=(v-ce)*vec2(1.7778,1.)/max(sc,.001); q=mat2(cos(an),-sin(an),sin(an),cos(an))*q/vec2(1.7778,1.); vec2 uv=ce+q; bool inn=z>.0&&all(lessThan(abs(cellOf(uv*g)-id),vec2(.5)));
          bool ed=false; for(int i=0;i<4;i++){ vec2 dd=i<2?vec2(i==0?.045:-.045,0.):vec2(0.,i==2?.045:-.045); if(any(greaterThan(abs(cellOf(uv*g+dd)-id),vec2(.5)))) ed=true; }
          c=inn?texture2D(B,uv).rgb:texture2D(A,v).rgb*(z>0.?1.-.45*z:1.); if(inn&&z<.98) c=c*(1.+.35*(1.-z))+(ed?vec3(1.,.93,.8)*.55*(1.-z*z):vec3(0.));
        } else if(k==2){ float d=smoothstep(0.,1.,p); vec3 s=vec3(0); for(int i=0;i<9;i++){ float o=(float(i)-4.)*.018*sin(p*3.1416); float x=v.x+d+o; s+=x<1.?texture2D(A,vec2(x,v.y)).rgb:texture2D(B,vec2(x-1.,v.y)).rgb; } c=s/9.;
        } else if(k==3){ float d=smoothstep(0.,1.,p); vec3 s=vec3(0); for(int i=0;i<9;i++){ float o=(float(i)-4.)*.018*sin(p*3.1416); float x=v.x-d+o; s+=x>0.?texture2D(A,vec2(x,v.y)).rgb:texture2D(B,vec2(x+1.,v.y)).rgb; } c=s/9.;
        } else if(k==4){ vec2 q=(v-.5)*vec2(1.78,1.)*2.; float r=.02+p*p*4.6; float h=heart(q/r); c=mix(texture2D(B,v).rgb,texture2D(A,v).rgb,smoothstep(-.02,.02,h)); c+=vec3(1.,.55,.45)*smoothstep(.35,0.,abs(h))*.8*(1.-p);
        } else if(k==5){ float z=1.+p*p*1.6; vec3 s=vec3(0); for(int i=0;i<8;i++){ float q=float(i)/8.*.12*p; s+=texture2D(A,(v-.5)/(z+q*4.)+.5).rgb; } float z2=.55+.45*p; vec3 t=vec3(0); for(int i=0;i<8;i++){ float q=1.+float(i)/8.*.18*(1.-p); t+=texture2D(B,clamp((v-.5)*mix(.6,1.,p)*q+.5,0.,1.)).rgb; } c=mix(s/8.,t/8.,smoothstep(.35,.65,p));
        } else if(k==6){ float y=smoothstep(0.,1.,p); vec3 s=vec3(0); for(int i=0;i<9;i++){ float o=(float(i)-4.)*.02*sin(p*3.1416); float x=v.y-y+o; s+=x>0.?texture2D(A,vec2(v.x,x)).rgb:texture2D(B,vec2(v.x,x+1.)).rgb; } c=s/9.;
        } else c=mix(texture2D(A,v).rgb,texture2D(B,v).rgb,smoothstep(0.,1.,p));
        gl_FragColor=vec4(c,1.); }`, { A: null, B: null, k: 0, p: 0 });
    this.blur = S(`varying vec2 v; uniform sampler2D A; uniform vec2 d; void main(){ vec3 s=texture2D(A,v).rgb*.196; s=min(s,vec3(6.)); for(int i=1;i<5;i++){ float w=i==1?.175:i==2?.122:i==3?.068:.037; vec2 o=d*(float(i)*1.6); s+=(min(texture2D(A,v+o).rgb,vec3(6.))+min(texture2D(A,v-o).rgb,vec3(6.)))*w; } gl_FragColor=vec4(s,1.); }`, { A: null, d: new THREE.Vector2() });
    this.fin = S(`varying vec2 v; uniform sampler2D A,Q,E,D,L; uniform float fo,dof,near,far,white,black,T,warm,vig; uniform float ly; uniform vec2 px;
      float lin(float z){ return near*far/(far-z*(far-near)); }
      float hs(vec2 q){return fract(sin(dot(q,vec2(12.98,78.23))+T)*43758.5);}
      void main(){ vec3 c=texture2D(A,v).rgb; vec3 q=texture2D(Q,v).rgb; vec3 e=texture2D(E,v).rgb;
        float z=lin(texture2D(D,v).r); float co=clamp((abs(z-fo)-fo*.22)/(fo*1.1),0.,1.)*dof;
        vec3 s=(texture2D(Q,v+px*vec2(2.,1.)).rgb+texture2D(Q,v-px*vec2(2.,-1.)).rgb+q)/3.;
        c=mix(c,s,smoothstep(0.,1.,co));
        float l=dot(e,vec3(.3,.55,.15)); c+=e*(.05+.5*smoothstep(.55,1.6,l)); c+=q*.12*smoothstep(1.,2.5,dot(q,vec3(.33)));
        c=mix(c,vec3(1.,.93,.8)*dot(c,vec3(.33))*1.05,warm*.5);
        c=c*1.02; vec3 x=max(c,0.); c=mix(x,.78+.22*(1.-exp(-(x-.78)/.22*.8)),step(.78,x));   // 柔肩：高光不糊
        float g=dot(c,vec3(.3,.55,.15)); c=mix(vec3(g),c,1.1); c+=vec3(.004,.008,.022)*(1.-g);
        vec2 w=(v-.5)*vec2(1.15,1.); c*=1.-dot(w,w)*vig;
        c=mix(c,vec3(1.,.985,.95),white); c*=1.-black;
        c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); c+=(hs(v*900.)-.5)*.014;
        float lh=200./1080.; if(ly>.5&&v.y<lh+.028&&v.y>.028){ vec4 t=texture2D(L,vec2(v.x,(v.y-.028)/lh)); c=c*(1.-t.a)+t.rgb; }
        gl_FragColor=vec4(c,1.); }`, { A: null, Q: null, E: null, D: null, L: this.lt, fo: 8, dof: 1, near: 0.1, far: 700, white: 0, black: 0, T: 0, warm: 0, vig: 0.55, ly: 1, px: new THREE.Vector2() });
    this.setSize(1280, 720);
  }
  setSize(w: number, h: number) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.r.setSize(w, h, false);
    [this.a, this.b, this.m, this.q1, this.q2, this.e1, this.e2].forEach((t) => { t?.depthTexture?.dispose(); t?.dispose(); });
    const R = (W: number, H: number, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, W | 0), Math.max(2, H | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    const D = () => ({ depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(w, h) }); this.a = R(w, h, D()); this.b = R(w, h, { depthBuffer: true, samples: 4 }); this.m = R(w, h);
    this.q1 = R(w / 3, h / 3); this.q2 = R(w / 3, h / 3); this.e1 = R(w / 10, h / 10); this.e2 = R(w / 10, h / 10);
  }
  async load(prog: (p: number) => void) {
    const [tex] = await Promise.all([new THREE.TextureLoader().loadAsync(castUrl), new FontFace('MVK', `url(${fontUrl})`).load().then((f) => document.fonts.add(f))]);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; setCast(tex); this.r.initTexture(tex); prog(0.15);
    for (let i = 0; i < this.shots.length; i++) { this.get(this.shots[i]); prog(0.15 + (0.35 * i) / this.shots.length); await new Promise((r) => setTimeout(r, 0)); }
    this.cam.aspect = 16 / 9; this.cam.updateProjectionMatrix();
    for (const s of this.snaps.values()) { this.view(this.shots.find((x) => x.id === s.id)!, s.t, s.rt); await new Promise((r) => setTimeout(r, 0)); }
    // 每个镜头预热一帧，避免播放时首帧卡顿
    const w = this.w, h = this.h; this.setSize(320, 180);
    for (let i = 0; i < this.shots.length; i++) { this.view(this.shots[i], this.shots[i].t0 + 0.5, this.b); prog(0.5 + (0.5 * (i + 1)) / this.shots.length); await new Promise((r) => setTimeout(r, 0)); }
    this.setSize(w, h); this.ready = true;
  }
  snap(id: string, t: number) { const k = id + t; let s = this.snaps.get(k); if (!s) { s = { id, t, rt: new THREE.WebGLRenderTarget(576, 324, { type: THREE.HalfFloatType, samples: 2 }) }; this.snaps.set(k, s); } return s.rt.texture; }
  private get(s: Shot) { let b = this.built.get(s.id); if (!b) { const k = new Kit(this); const up = s.build(k); b = { k, up }; this.built.set(s.id, b); } return b; }
  idx(T: number) { let i = 0; this.shots.forEach((s, j) => { if (T >= s.t0) i = j; }); return i; }
  private view(s: Shot, T: number, rt: THREE.WebGLRenderTarget): Out {
    const { k, up } = this.get(s), i = this.shots.indexOf(s), t1 = this.shots[i + 1]?.t0 ?? DURATION; G.wOn.value = 0; G.wAmt.value = 1; G.wr.value = 1e4; G.rimK.value = 0.35; G.rim.value.set(0xffffff);
    const beat = (T - BEAT0) / BEAT, fr = beat - Math.floor(beat);
    const o = up({ T, t: T - s.t0, u: (T - s.t0) / (t1 - s.t0), dur: t1 - s.t0, beat, bar: beat / 4, kick: T > 20.5 && T < 59.6 ? Math.exp(-fr * 5) : 0 });
    const c = this.cam; const sk = o.shake ?? 0, hh = 0.012; c.position.set(o.p[0] + Math.sin(T * 1.3) * hh + (hash(Math.floor(T * 30)) - 0.5) * sk, o.p[1] + Math.sin(T * 1.7 + 2) * hh + (hash(Math.floor(T * 30) + 9) - 0.5) * sk, o.p[2]);
    c.up.set(0, 1, 0); c.lookAt(...o.l); if (o.roll) c.rotateZ(o.roll); const kk = T > 20.5 && T < 59.6 ? Math.exp(-fr * 5) : 0; c.fov = (o.fov ?? 36) * (1 - kk * 0.012); c.updateProjectionMatrix(); c.updateMatrixWorld();
    k.actors.forEach((a) => a.mesh.visible && a.face(c)); k.skies.forEach((m) => { m.position.copy(c.position); (m.material as THREE.ShaderMaterial).uniforms.T.value = T; });
    this.r.setRenderTarget(rt); this.r.clear(); this.r.render(k.s, c); return { ...o, focus: o.focus ?? c.position.distanceTo(new THREE.Vector3(...o.l)) };
  }
  private pass(m: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(rt); this.r.render(this.qs, this.qc); }
  render(T: number) {
    T = clamp(T, 0, DURATION - 0.001); const i = this.idx(T), s = this.shots[i]; const tr = s.tr, d = tr?.[1] ?? 0, p = d ? (T - s.t0) / d : 1; let src = this.a.texture;
    const K: Record<string, number> = { jig: 1, whipL: 2, whipR: 3, heart: 4, zoom: 5, down: 6, fade: 7 };
    if (tr && i > 0 && p < 1) this.view(this.shots[i - 1], T, this.b);
    const o = this.view(s, T, this.a);
    if (tr && i > 0 && p < 1) { const u = this.mix.uniforms; u.A.value = this.b.texture; u.B.value = this.a.texture; u.k.value = K[tr[0]] ?? 0; u.p.value = p; this.pass(this.mix, this.m); src = this.m.texture; }
    const bl = (a: THREE.Texture, t: THREE.WebGLRenderTarget, x: number, y: number) => { this.blur.uniforms.A.value = a; this.blur.uniforms.d.value.set(x, y); this.pass(this.blur, t); };
    const W = this.q1.width, H = this.q1.height, w = this.e1.width, h = this.e1.height;
    bl(src, this.q2, 0.6 / W, 0); bl(this.q2.texture, this.q1, 0, 0.6 / H); bl(this.q1.texture, this.q2, 1.1 / W, 0); bl(this.q2.texture, this.q1, 0, 1.1 / H);
    bl(this.q1.texture, this.e2, 1 / w, 0); bl(this.e2.texture, this.e1, 0, 1 / h); bl(this.e1.texture, this.e2, 1.6 / w, 0); bl(this.e2.texture, this.e1, 0, 1.6 / h);
    this.drawLyric(T); const u = this.fin.uniforms; u.A.value = src; u.Q.value = this.q1.texture; u.E.value = this.e1.texture; u.D.value = this.a.depthTexture; u.fo.value = o.focus; u.dof.value = (o.dof ?? 0.85) * (tr && p < 1 ? clamp(p * 3 - 2) : 1); u.T.value = T % 10;
    u.white.value = o.white ?? 0; u.black.value = o.black ?? 0; u.warm.value = o.warm ?? 0; u.vig.value = o.vig ?? 0.5; u.ly.value = this.lyrics && o.lyric !== false ? 1 : 0; u.px.value.set(1 / W, 1 / H);
    this.pass(this.fin, null);
  }
  private paths = ([[1, -1, 1, -1], [-1, 1, -1, 1]] as const).map((t) => { const p = new Path2D(); jigShape([...t] as [number, number, number, number], 0.97).getPoints(5).forEach((q, i) => (i ? p.lineTo(q.x, -q.y) : p.moveTo(q.x, -q.y))); p.closePath(); return p; });
  /** 歌词 = 一排拼图块，唱到哪个字就扣上哪一块 */
  private drawLyric(T: number) {
    const L = LYRICS.find((l) => T >= l.t[0] - 0.12 && T < l.end + 0.02); const key = L ? (T > L.t[L.t.length - 1] + 0.6 && T < L.end - 0.2 ? L.text : String(T)) : ''; if (key === this.lkey) return; this.lkey = key;
    const c = this.ly.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 1920, 200);
    if (L) {
      const n = L.text.length, S = Math.min(96, 1560 / n), x0 = 960 - ((n - 1) * S) / 2, out = inv(L.end - 0.12, L.end + 0.02, T);
      c.font = '0.66px MVK, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const a = T - L.t[i] + 0.06; const x = x0 + i * S; 
        c.save(); c.translate(x, 100); c.scale(S, S);
        if (a <= 0) { c.globalAlpha = 0.2 * (1 - out); c.fillStyle = '#0b1640'; c.fill(this.paths[i % 2]); c.restore(); continue; }
        const k = spring(a * 1.5, 1.6, 6.5), up = Math.max(0, 1 - a * 5); c.globalAlpha = Math.min(1, a * 14) * (1 - out); c.translate(0, -up * 0.55 + out * 0.3); c.rotate((hash(i * 7 + n) - 0.5) * 0.5 * up); c.scale(0.55 + k * 0.45, 0.55 + k * 0.45);
        c.shadowColor = 'rgba(8,16,60,.55)'; c.shadowBlur = 10; c.shadowOffsetY = 5; const hot = Math.max(0, 1 - a * 2.2);
        const g = c.createLinearGradient(0, -0.5, 0, 0.5); const bl = i % 2; g.addColorStop(0, bl ? '#fffaf0' : '#eaf4ff'); g.addColorStop(1, bl ? '#ffe3bd' : '#bcdcff'); c.fillStyle = g; c.fill(this.paths[i % 2]); c.shadowColor = 'transparent';
        if (hot > 0) { c.globalAlpha *= hot; c.fillStyle = '#ffb14d'; c.fill(this.paths[i % 2]); c.globalAlpha = 1 - out; }
        c.lineWidth = 0.025; c.strokeStyle = 'rgba(255,255,255,.9)'; c.stroke(this.paths[i % 2]);
        c.fillStyle = '#1b2a6b'; c.fillText(L.text[i], 0, 0.03); c.restore();
      }
    }
    this.lt.needsUpdate = true;
  }
}
