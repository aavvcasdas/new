import * as THREE from 'three';
import { Actor, light, type Who } from './actor';
import { Post } from './post';
import { cyl, felt, lerp, merge, mesh, type Part, rbox, rnd, shared, sph, V } from './kit';
import { crackers, door, lanternString, lion, packets, paifang, paper, sheepFace, skyLanterns, Sparks } from './festive';
import uWhale from '../assets/whale.webp'; import uClaude from '../assets/claude.webp'; import uGpt from '../assets/gpt.webp'; import uGem from '../assets/gemini.webp'; import uBig from '../assets/big.webp';

export const R = 18;
const UP = V(0, 1, 0);
export interface Mood { top: string; mid: string; bot: string; sunC: string; key: string; kI: number; dir: [number, number, number]; hs: string; hg: string; hI: number; rim: string; fog: string; fN: number; fF: number; stars?: number; win?: number }
export const MOOD: Record<string, Mood> = {
  dawn: { top: '#7fa3d8', mid: '#f3c6b4', bot: '#ffe0b0', sunC: '#ffd08a', key: '#ffd7a8', kI: 2.5, dir: [-0.6, 0.62, 0.55], hs: '#c9d6ff', hg: '#c98f6a', hI: 1.35, rim: '#ffdcae', fog: '#f6cfb5', fN: 14, fF: 60 },
  grey: { top: '#8f97a3', mid: '#b3b6ba', bot: '#d0cdc6', sunC: '#e8e2d6', key: '#fff0dc', kI: 1.9, dir: [0.5, 0.8, 0.6], hs: '#dfe6f2', hg: '#a08c78', hI: 1.4, rim: '#fff2dd', fog: '#c6c6c4', fN: 16, fF: 70 },
  day: { top: '#2f86d8', mid: '#6dbcf0', bot: '#c3ebf2', sunC: '#fff2c4', key: '#fff1d2', kI: 2.8, dir: [0.55, 0.85, 0.5], hs: '#cfe8ff', hg: '#8fae5e', hI: 1.35, rim: '#fff6da', fog: '#c4e6f2', fN: 18, fF: 80 },
  gold: { top: '#5d6fb8', mid: '#f59a63', bot: '#ffd27a', sunC: '#ffb84a', key: '#ffbe72', kI: 3.0, dir: [-0.75, 0.42, -0.35], hs: '#e8c7d8', hg: '#a8653f', hI: 1.15, rim: '#ffc26b', fog: '#f7a96f', fN: 14, fF: 60 },
  dusk: { top: '#2b2c6e', mid: '#8a4d94', bot: '#f08a72', sunC: '#ff8f5e', key: '#ffb59a', kI: 2.1, dir: [0.6, 0.6, 0.6], hs: '#b5a6e8', hg: '#6a4a78', hI: 1.3, rim: '#ffb18a', fog: '#8d5a92', fN: 13, fF: 55, stars: 0.35, win: 1 },
  night: { top: '#0b1440', mid: '#23357c', bot: '#5a63a8', sunC: '#6f7fd0', key: '#b9caff', kI: 1.5, dir: [-0.5, 0.8, 0.5], hs: '#7f96dd', hg: '#4a4272', hI: 1.25, rim: '#a9c4ff', fog: '#2f407f', fN: 14, fF: 60, stars: 1, win: 1.5 },
};
const tmpC = new THREE.Color();

export class World {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 220); post!: Post; r!: THREE.WebGLRenderer;
  planet = new THREE.Group(); act!: Record<Who, Actor>; key = new THREE.DirectionalLight('#fff', 2); hemi = new THREE.HemisphereLight('#fff', '#888', 1); glow = new THREE.PointLight('#ffb650', 0, 14, 1.6);
  su!: Record<string, THREE.IUniform>; sun = new THREE.Group(); sunFace = { sleep: new THREE.Group(), awake: new THREE.Group(), happy: new THREE.Group() }; sunMat!: THREE.MeshStandardMaterial; sunSpin = new THREE.Group();
  clouds: THREE.Mesh[] = []; blobs!: THREE.InstancedMesh; blobP: THREE.Vector3[] = []; P: Record<string, THREE.Object3D> = {}; parts!: THREE.InstancedMesh; partMat!: THREE.MeshBasicMaterial; dominoes: THREE.Mesh[] = []; wolves: THREE.Group[] = []; balloons: THREE.Group[] = []; pops: THREE.InstancedMesh[] = []; snowmen: THREE.Group[] = [];
  gates: THREE.Group[] = []; strings: THREE.Group[] = []; faces: THREE.Group[] = []; crack: THREE.Group[] = []; door!: THREE.Group; lion!: ReturnType<typeof lion>; sparks = new Sparks(); packets = packets(); skyDome!: THREE.Mesh; lanterns = skyLanterns(); poles: THREE.Mesh[] = []; banner!: THREE.Mesh; private herd: { x: number; z: number; y?: number; r?: number; s?: number; sq?: number }[] = [];
  front!: THREE.Group; winMat!: THREE.MeshStandardMaterial; lanMat!: THREE.MeshStandardMaterial; thread!: THREE.Mesh; threadMat!: THREE.MeshStandardMaterial; fur = felt({ vc: true }); wool = felt({ vc: true, mode: 'wool' });

  async init(canvas: HTMLCanvasElement, w: number, h: number, samples = 4) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(1); r.setSize(w, h, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = true;
    this.post = new Post(r, w, h, samples); this.cam.aspect = w / h;
    const L = new THREE.TextureLoader(), T = async (u: string) => { const t = await L.loadAsync(u); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
    const [a, b, c, d, e] = await Promise.all([uWhale, uClaude, uGpt, uGem, uBig].map(T));
    Actor.alt = e; this.act = { whale: new Actor('whale', a, this.fur, this.wool), claude: new Actor('claude', b, this.fur, this.wool), gpt: new Actor('gpt', c, this.fur, this.wool), gemini: new Actor('gemini', d, this.fur, this.wool), big: new Actor('big', e, this.fur, this.wool) };
    Object.values(this.act).forEach((q) => this.scene.add(q.root));
    const k = this.key; k.castShadow = true; k.shadow.mapSize.set(2048, 2048); const sc = k.shadow.camera; sc.left = sc.bottom = -11; sc.right = sc.top = 11; sc.near = 1; sc.far = 60; k.shadow.bias = -0.0006; k.shadow.normalBias = 0.03; k.shadow.radius = 5;
    this.scene.add(k, k.target, this.hemi, this.glow, this.planet); this.scene.fog = new THREE.Fog('#fff', 10, 60); this.planet.position.y = -R;
    this.buildSky(); this.buildPlanet(); this.buildSun(); this.buildProps(); this.buildFestive();
  }
  resize(w: number, h: number) { this.r.setSize(w, h, false); this.post.size(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  private buildSky() {
    this.su = { cT: { value: new THREE.Color() }, cM: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, sC: { value: new THREE.Color() }, sD: { value: V(0, 0.3, -1) }, sK: { value: 1 }, star: { value: 0 }, paint: { value: 9 }, pT: { value: new THREE.Color('#9a9da3') }, pB: { value: new THREE.Color('#cbc8c0') }, time: shared.uTime };
    const m = new THREE.ShaderMaterial({
      uniforms: this.su, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: `varying vec3 vD; varying vec4 vC; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); vC=gl_Position; }`,
      fragmentShader: `varying vec3 vD; varying vec4 vC; uniform vec3 cT,cM,cB,sC,sD,pT,pB; uniform float sK,star,paint,time;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 d=normalize(vD); float y=d.y; vec2 q=vec2(atan(d.x,-d.z),y); vec3 c=mix(cB,cM,smoothstep(-.12,.2,y)); c=mix(c,cT,smoothstep(.12,.75,y));
       float a=acos(clamp(dot(d,normalize(sD)),-1.,1.)); float rg=0.; for(int i=1;i<5;i++) rg+=1.-smoothstep(-.006,.006,a-float(i)*.13-.01*sin(atan(d.y-sD.y,d.x-sD.x)*14.)); c+=sC*(rg*.055+.35*exp(-a*3.2))*sK;
       float w=n(q*vec2(5.,22.)+7.)*.6+n(q*vec2(14.,60.))*.4; c*=.965+.07*w;
       if(star>0.){ vec2 g=q*vec2(26.,30.); vec2 id=floor(g); vec2 o=vec2(h(id),h(id+7.))*.7+.15; float s=h(id+3.); float r=length((fract(g)-o)*vec2(cos(y),1.)); float tw=.6+.4*sin(time*3.+s*40.); c+=vec3(1.,.93,.75)*star*step(.62,s)*smoothstep(.09*s,.0,r)*tw*1.6*smoothstep(-.05,.2,y); }
       vec2 sc=vC.xy/vC.w; float e=paint+(n(vec2(sc.y*5.,1.))-.5)*.10+(n(vec2(sc.y*42.,3.))-.5)*.07; float pm=smoothstep(-.01,.01,sc.x-e); vec3 gy=mix(pB,pT,smoothstep(-.1,.6,y))*(.9+.14*w); float wet=smoothstep(.16,.0,e-sc.x)*(1.-pm); c=mix(c*(1.-wet*.16),gy,pm);
       gl_FragColor=vec4(c,1.); }`,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 32), m); this.skyDome.frustumCulled = false; this.skyDome.renderOrder = -10; this.scene.add(this.skyDome);
  }
  /** 沿跑道坐标放物件：front 道绕 x 轴，side 道绕 z 轴。返回星球局部矩阵 */
  lane(axis: 'z' | 'x', arc: number, lat: number, h = 0, spin = 0, s = 1): THREE.Matrix4 {
    const la = lat / R, d = axis === 'z' ? V(Math.sin(la), Math.cos(la) * Math.cos(arc / R), Math.cos(la) * Math.sin(arc / R)) : V(Math.cos(la) * Math.sin(arc / R), Math.cos(la) * Math.cos(arc / R), Math.sin(la));
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin)); return new THREE.Matrix4().compose(d.multiplyScalar(R + h), q, V(s, s, s));
  }
  put(o: THREE.Object3D, m: THREE.Matrix4) { m.decompose(o.position, o.quaternion, o.scale); return o; }
  private inst(g: THREE.BufferGeometry, m: THREE.Material, ms: THREE.Matrix4[], cast = true) { const o = new THREE.InstancedMesh(g, m, ms.length); ms.forEach((q, i) => o.setMatrixAt(i, q)); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; this.planet.add(o); return o; }
  private scatter(n: number, seed: number, clear: number, sMin: number, sMax: number, near = 99): THREE.Matrix4[] {
    const out: THREE.Matrix4[] = []; let i = 0;
    while (out.length < n && i < n * 40) { i++; const z = rnd(seed + i * 3.1) * 2 - 1, a = rnd(seed + i * 7.7) * 6.283, q = Math.sqrt(1 - z * z), d = V(q * Math.cos(a), z, q * Math.sin(a)); if (Math.abs(d.x) * R < clear || Math.abs(d.z) * R < clear) continue; if (Math.min(Math.abs(d.x), Math.abs(d.z)) * R > near) continue; if (clear > 2 && ((d.z * R > 1.5 && d.z * R < 12) || Math.abs(d.x) * R < 5)) continue; const s = lerp(sMin, sMax, rnd(i + seed * 2)); out.push(new THREE.Matrix4().compose(d.clone().multiplyScalar(R - 0.03), new THREE.Quaternion().setFromUnitVectors(UP, d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd(i * 5 + seed) * 6.28)), V(s, s, s))); }
    return out;
  }
  private buildPlanet() {
    const g = new THREE.SphereGeometry(R, 200, 140), p = g.attributes.position, v = V(0, 0, 0); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().divideScalar(R), off = Math.min(1, Math.max(0, Math.min(Math.abs(n.x), Math.abs(n.z)) * R - 2.4) / 3); v.multiplyScalar(1 + off * 0.028 * (Math.sin(n.x * 9 + 1) * Math.sin(n.y * 8) * Math.sin(n.z * 10) + 0.2)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
    this.planet.add(mesh(g, felt({ mode: 'planet', fiber: 1.2 }), false));
    // 草：三片叶子一簇
    const blade = (x: number, z: number, r: number, h: number, c: string): Part => ({ g: new THREE.ConeGeometry(0.035, h, 5).translate(0, h / 2, 0), c, p: [x, 0, z], r: [z * 5, 0, r] });
    this.inst(merge([blade(0, 0, 0.1, 0.3, '#86b93c'), blade(0.06, 0.03, -0.35, 0.22, '#6aa234'), blade(-0.06, 0.02, 0.42, 0.24, '#a4cc4c')]), felt({ vc: true, mode: 'grow' }), [...this.scatter(3600, 1, 0.3, 0.55, 1.15), ...this.scatter(6500, 311, 0.3, 0.5, 1.1, 5)], false);
    const flower = (c: string, c2: string) => { const q: Part[] = [{ g: cyl(0.014, 0.018, 0.34, 6), c: '#5f9a38', p: [0, 0.17, 0] }, { g: sph(0.055, 8, 5), c: c2, p: [0, 0.37, 0.02], s: [1, 0.7, 1] }]; for (let i = 0; i < 5; i++) { const a = i * 1.2566; q.push({ g: sph(0.06, 7, 5), c, p: [Math.cos(a) * 0.075, 0.355, Math.sin(a) * 0.075], s: [1.05, 0.45, 1.05] }); } return merge(q); };
    ([['#ff8a7a', '#ffe08a'], ['#fff6ea', '#f7b23b'], ['#f6b3d0', '#fff0b8'], ['#ffc84a', '#d8632f']] as const).forEach((c, i) => this.inst(flower(c[0], c[1]), felt({ vc: true, mode: 'grow', bloom: true }), [...this.scatter(120, 40 + i * 13, 0.5, 0.8, 1.5), ...this.scatter(170, 400 + i * 13, 0.6, 0.7, 1.4, 4.5)], false));
    // 毛球树 / 松塔树
    const pom = (cs: string[]) => merge([{ g: cyl(0.1, 0.16, 1.2, 10), c: '#8b5e3c', p: [0, 0.6, 0] }, { g: sph(0.72, 20, 16), c: cs[0], p: [0, 1.65, 0] }, { g: sph(0.48, 18, 14), c: cs[1], p: [0.5, 1.35, 0.15] }, { g: sph(0.44, 18, 14), c: cs[2], p: [-0.48, 1.45, 0.1] }, { g: sph(0.4, 18, 14), c: cs[1], p: [0.05, 2.25, 0.05] }]);
    this.pops.push(this.inst(pom(['#5f9f63', '#7db56a', '#4c8a5c']), this.wool, this.scatter(22, 7, 3.6, 0.9, 1.5)), this.inst(pom(['#f0927c', '#f7b39a', '#e87a6c']), this.wool, this.scatter(12, 91, 3.8, 0.8, 1.3)), this.inst(pom(['#f5e8d4', '#fff7ea', '#ead7bd']), this.wool, this.scatter(12, 55, 3.6, 0.8, 1.2)));
    this.inst(merge([{ g: cyl(0.1, 0.14, 0.6, 10), c: '#7a5138', p: [0, 0.3, 0] }, ...[0, 1, 2, 3].map((i) => ({ g: new THREE.ConeGeometry(0.75 - i * 0.16, 0.75, 16), c: i % 2 ? '#3f8071' : '#4f9680', p: [0, 0.8 + i * 0.42, 0] as [number, number, number] })), { g: sph(0.12), c: '#fff3d8', p: [0, 2.5, 0] }]), this.fur, this.scatter(26, 23, 3.4, 0.8, 1.6));
    this.inst(merge([{ g: sph(0.4, 14, 10), c: '#bdb3ac', p: [0, 0.12, 0], s: [1.2, 0.7, 1] }, { g: sph(0.25, 12, 10), c: '#d3cac2', p: [0.4, 0.08, 0.15] }]), this.fur, this.scatter(40, 77, 2.3, 0.5, 1));
    // 窗花：红色剪纸
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d')!; x.fillStyle = '#ffcf6e'; x.fillRect(0, 0, 256, 256); x.translate(128, 128); x.fillStyle = '#cf3322'; for (let i = 0; i < 8; i++) { x.save(); x.rotate((i * Math.PI) / 4); x.beginPath(); x.moveTo(0, -18); x.bezierCurveTo(34, -52, 20, -88, 0, -104); x.bezierCurveTo(-20, -88, -34, -52, 0, -18); x.fill(); x.fillStyle = '#ffcf6e'; x.beginPath(); x.arc(0, -66, 9, 0, 7); x.fill(); x.fillStyle = '#cf3322'; x.beginPath(); x.arc(44, -100, 10, 0, 7); x.fill(); x.restore(); } x.strokeStyle = '#7b3a2a'; x.lineWidth = 18; x.strokeRect(-128, -128, 256, 256); const wt = new THREE.CanvasTexture(cv); wt.colorSpace = THREE.SRGBColorSpace;
    this.winMat = new THREE.MeshStandardMaterial({ map: wt, emissiveMap: wt, emissive: '#ffffff', emissiveIntensity: 0.2, roughness: 0.8 });
    const house = (wall: string, roof: string) => merge([{ g: rbox(1.9, 1.5, 1.6, 0.18), c: wall, p: [0, 0.7, 0] }, { g: new THREE.ConeGeometry(1.75, 1.15, 4, 1).rotateY(Math.PI / 4), c: roof, p: [0, 1.95, 0], s: [1, 1, 0.9] }, { g: sph(1, 20, 12), c: '#ffffff', p: [0, 2.12, 0], s: [0.85, 0.48, 0.78] }, { g: sph(0.4), c: '#fff', p: [0.75, 1.62, 0.55], s: [1.1, 0.5, 0.8] }, { g: sph(0.36), c: '#fff', p: [-0.8, 1.6, 0.5], s: [1.1, 0.5, 0.8] }, { g: rbox(0.44, 0.85, 0.12, 0.05), c: '#b8452f', p: [-0.4, 0.42, 0.82] }, { g: sph(0.04, 8, 8), c: '#ffd77a', p: [-0.26, 0.42, 0.9] }, { g: cyl(0.14, 0.16, 0.7), c: '#c98a63', p: [0.6, 2.3, -0.2] }, { g: sph(0.2), c: '#fff', p: [0.6, 2.67, -0.2], s: [1, 0.5, 1] }]);
    const H: THREE.Matrix4[][] = [[], [], []]; const back: THREE.Matrix4[] = []; for (let i = 0; i < 12; i++) { const m = this.lane('x', 30 + i * 3.1, -4.6 - (i % 3) * 1.1, 0, (rnd(i) - 0.5) * 0.5, 1 + rnd(i + 4) * 0.35); H[i % 3].push(m); back.push(m); } for (const [a, l, s] of [[-26, -5, 0.4], [-31, 5.2, -0.5], [-37, -5.4, 0.6], [-43, 5, -0.4]] as const) { const m = this.lane('z', a, l, 0, s, 1.1); H[Math.abs(a) % 3].push(m); back.push(m); }
    ([['#f4dfc0', '#c9573f'], ['#e9c7b1', '#4f7f8c'], ['#dfe3c4', '#d98b3c']] as const).forEach((c, i) => H[i].length && this.inst(house(c[0], c[1]), this.fur, H[i]));
    const win = mergeWin(); this.inst(win, this.winMat, back, false);
    // 终幕专用：星球正面的小村庄（平时隐藏，避免挡镜头）
    const fv = new THREE.Group(); fv.rotation.z = -43.6 / R; this.planet.add(fv); this.front = fv; const at = (x: number, y: number, s: number, sp: number) => { const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)), d = V(x, y, z).normalize(); return new THREE.Matrix4().compose(d.clone().multiplyScalar(R - 0.05), new THREE.Quaternion().setFromUnitVectors(UP, d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, sp)), V(s, s, s)); };
    const fi = (g: THREE.BufferGeometry, m: THREE.Material, ms: THREE.Matrix4[]) => { const o = new THREE.InstancedMesh(g, m, ms.length); ms.forEach((q, i) => o.setMatrixAt(i, q)); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; fv.add(o); }; const FH: THREE.Matrix4[][] = [[], [], []], FT: THREE.Matrix4[][] = [[], []], fw: THREE.Matrix4[] = [];
    for (let i = 0; i < 74; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 74) * 0.95, x = Math.cos(a) * q, y = Math.sin(a) * q; if (y > 0.86) continue; if (i % 3 === 0) { const m = at(x, y, 1.05 + rnd(i) * 0.4, Math.PI * 0.0 + (rnd(i) - 0.5) * 0.7); FH[(i / 3) % 3].push(m); fw.push(m); } else FT[i % 2].push(at(x, y, 0.8 + rnd(i) * 0.6, i)); }
    ([['#f4dfc0', '#c9573f'], ['#e9c7b1', '#4f7f8c'], ['#dfe3c4', '#d98b3c']] as const).forEach((c, i) => fi(house(c[0], c[1]), this.fur, FH[i])); fi(win, this.winMat, fw); fi(pom(['#f5e8d4', '#fff7ea', '#ead7bd']), this.wool, FT[0]); fi(pom(['#5f9f63', '#7db56a', '#dfeadf']), this.wool, FT[1]);
    // 灯笼杆
    this.lanMat = felt({ color: '#e23b28', emissive: '#ff4a22', ei: 0.3 }); const poles: THREE.Matrix4[] = []; for (let i = 0; i < 9; i++) poles.push(this.lane('x', 28.5 + i * 4.3, 2.1 - (i % 2) * 4.3, 0, i, 1)); for (let i = 0; i < 6; i++) poles.push(this.lane('z', -24 - i * 5, i % 2 ? 2.4 : -2.4, 0, i, 1));
    this.inst(merge([{ g: cyl(0.045, 0.06, 2, 8), c: '#7a5138', p: [0, 1, 0] }, { g: cyl(0.03, 0.03, 0.6, 8), c: '#7a5138', p: [0.25, 1.95, 0], r: [0, 0, 1.57] }, { g: sph(0.09), c: '#fff', p: [0, 2.04, 0], s: [1, 0.6, 1] }, { g: cyl(0.09, 0.09, 0.06, 12), c: '#ffcf62', p: [0.5, 1.8, 0] }, { g: cyl(0.09, 0.09, 0.06, 12), c: '#ffcf62', p: [0.5, 1.4, 0] }, { g: cyl(0.02, 0.05, 0.2, 8), c: '#ffcf62', p: [0.5, 1.26, 0] }]), this.fur, poles); this.inst(sph(0.22).scale(1, 0.86, 1).translate(0.5, 1.6, 0), this.lanMat, poles, false);
    for (let i = 0; i < 5; i++) { const s = new THREE.Group(); s.add(mesh(merge([{ g: sph(0.55, 22, 18), c: '#fbfbff', p: [0, 0.45, 0] }, { g: sph(0.38, 20, 16), c: '#ffffff', p: [0, 1.15, 0] }, { g: new THREE.ConeGeometry(0.06, 0.32, 8), c: '#f08a35', p: [0, 1.15, 0.45], r: [1.57, 0, 0] }, { g: sph(0.04, 8, 8), c: dark, p: [-0.12, 1.26, 0.35] }, { g: sph(0.04, 8, 8), c: dark, p: [0.12, 1.26, 0.35] }, { g: cyl(0.26, 0.3, 0.2), c: '#c83c2d', p: [0, 1.52, 0], r: [0, 0, 0.12] }]), this.fur)); this.put(s, this.lane('x', 31 + i * 7.4, -1.6, 0, 0.2, 0.85)); this.planet.add(s); this.snowmen.push(s); }
  }
  private buildSun() {
    this.sunMat = felt({ vc: true, emissive: '#ff9a1c', ei: 0.55 }); const p: Part[] = [{ g: sph(0.95, 32, 24), c: '#f2a21e' }]; const cs = ['#ffc23a', '#ffb02a', '#ffd35c', '#f79a1c'];
    for (let k = 0; k < 7; k++) { const ax: [number, number, number] = [rnd(k) * 6, rnd(k + 9) * 6, rnd(k + 20) * 6]; for (let i = -4; i <= 4; i++) { const o = i * 0.115, rr = Math.sqrt(1 - o * o) * (0.965 + k * 0.006), g = new THREE.TorusGeometry(rr, 0.055, 6, 48, i % 2 ? 6.3 : 6.3); g.translate(0, 0, o); p.push({ g, c: cs[(k + i + 8) % 4], r: ax }); } }
    this.sunSpin.add(mesh(merge(p), this.sunMat)); this.sun.add(this.sunSpin);
    const f = (parts: Part[]) => { const m = mesh(merge([...parts, { g: sph(0.13), c: '#ff7d4d', p: [-0.5, -0.12, 0.98], s: [1.2, 0.7, 0.2] }, { g: sph(0.13), c: '#ff7d4d', p: [0.5, -0.12, 0.98], s: [1.2, 0.7, 0.2] }]), felt({ vc: true, fiber: 0.3, emissive: '#301008', ei: 0.4 }), false); return m; };
    const arc = (x: number, y: number, r: number, up: boolean, l = 2.4, th = 0.035): Part => ({ g: new THREE.TorusGeometry(r, th, 8, 20, l).rotateZ((up ? 0 : Math.PI) + (Math.PI - l) / 2), c: '#5a2413', p: [x, y, 1.07] });
    this.sunFace.sleep.add(f([arc(-0.33, 0.14, 0.12, false), arc(0.33, 0.14, 0.12, false), { g: sph(0.05), c: '#5a2413', p: [0, -0.12, 1.08] }]));
    this.sunFace.awake.add(f([{ g: sph(0.16), c: '#fffaf0', p: [-0.32, 0.12, 1.0], s: [1, 1.15, 0.5] }, { g: sph(0.16), c: '#fffaf0', p: [0.32, 0.12, 1.0], s: [1, 1.15, 0.5] }, { g: sph(0.065), c: '#4a1d10', p: [-0.3, 0.11, 1.09] }, { g: sph(0.065), c: '#4a1d10', p: [0.3, 0.11, 1.09] }, { g: sph(0.1), c: '#7d2a18', p: [0, -0.2, 1.05], s: [0.9, 1.2, 0.4] }]));
    this.sunFace.happy.add(f([arc(-0.33, 0.06, 0.13, true), arc(0.33, 0.06, 0.13, true), { ...arc(0, -0.08, 0.17, false, 2.9), c: '#5a2413' }]));
    this.sun.add(this.sunFace.sleep, this.sunFace.awake, this.sunFace.happy); this.scene.add(this.sun);
    this.threadMat = felt({ color: '#ffbe3a', emissive: '#ff9a1c', ei: 0.45 }); this.thread = new THREE.Mesh(new THREE.BufferGeometry(), this.threadMat); this.thread.castShadow = true; this.thread.frustumCulled = false; this.scene.add(this.thread);
  }
  rope(pts: THREE.Vector3[], r = 0.035, seg = 70) { this.thread.geometry.dispose(); this.thread.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 7); this.thread.visible = true; }
  face(k: 'sleep' | 'awake' | 'happy' | 'none') { for (const n of ['sleep', 'awake', 'happy'] as const) this.sunFace[n].visible = n === k; }

  private add(name: string, o: THREE.Object3D, parent: THREE.Object3D = this.scene) { this.P[name] = o; parent.add(o); return o; }
  private buildProps() {
    const F = this.fur, W = this.wool;
    for (let i = 0; i < 16; i++) { const q: Part[] = [], n = 6 + (i % 3); for (let k = 0; k < n; k++) { const x = (k / (n - 1) - 0.5) * 2.6; q.push({ g: sph(0.42 + 0.3 * Math.sin((k / (n - 1)) * Math.PI) * (0.8 + rnd(i * 9 + k) * 0.4), 20, 14), c: '#ffffff', p: [x, 0.12 * Math.sin(k * 2.2 + i), (rnd(k + i * 5) - 0.5) * 0.7] }); } q.push({ g: sph(0.6, 20, 14), c: '#fff', p: [0.1, -0.05, 0], s: [2, 0.6, 1.2] }); const m = mesh(merge(q), felt({ vc: true, mode: 'wool', emissive: '#8fa6c8', ei: 0.12 })); m.receiveShadow = true; this.clouds.push(m); this.scene.add(m); }
    // 羊毛团（路人羊，圆滚滚没有脖子）
    const bp: Part[] = []; for (let i = 0; i < 26; i++) { const y = 1 - (i / 25) * 2, a = i * 2.4, q = Math.sqrt(1 - y * y); bp.push({ g: sph(0.2, 10, 8), c: '#fff8ea', p: [q * Math.cos(a) * 0.42, 0.62 + y * 0.36, q * Math.sin(a) * 0.4] }); } bp.push({ g: sph(0.4), c: '#fff8ea', p: [0, 0.62, 0] }, { g: sph(0.21), c: '#6b5560', p: [0, 0.66, 0.47], s: [1, 0.86, 0.75] }); for (const s of [-1, 1]) bp.push({ g: sph(0.035, 8, 8), c: '#fff', p: [s * 0.08, 0.7, 0.61] }, { g: sph(0.018, 6, 6), c: '#1d1418', p: [s * 0.08, 0.7, 0.64] }, { g: sph(0.09, 10, 8), c: '#6b5560', p: [s * 0.27, 0.78, 0.36], s: [1.5, 0.6, 0.6], r: [0, 0, -s * 0.5] }, { g: cyl(0.06, 0.06, 0.3, 8), c: '#5a4650', p: [s * 0.18, 0.12, 0.16] }, { g: cyl(0.06, 0.06, 0.3, 8), c: '#5a4650', p: [s * 0.18, 0.12, -0.16] });
    this.blobs = new THREE.InstancedMesh(merge(bp), W, 60); this.blobs.castShadow = this.blobs.receiveShadow = true; this.blobs.frustumCulled = false; this.scene.add(this.blobs);
    // 刷天滚筒 + 吊板
    const sw = new THREE.Group(); sw.add(mesh(merge([{ g: rbox(2.6, 0.14, 0.7, 0.06), c: '#c98d55' }, { g: cyl(0.025, 0.025, 14, 8), c: '#f0dcb8', p: [-1.15, 7, 0] }, { g: cyl(0.025, 0.025, 14, 8), c: '#f0dcb8', p: [1.15, 7, 0] }]), F)); this.add('swing', sw);
    const ro = new THREE.Group(); ro.add(mesh(merge([{ g: cyl(0.05, 0.05, 2.7, 10), c: '#b9764a', p: [0, -1.35, 0] }, { g: cyl(0.03, 0.03, 0.8, 8), c: '#8a94a3', p: [0, 0, 0] }]), F)); const rw = mesh(merge([{ g: cyl(0.34, 0.34, 3.2, 24), c: '#4ba7ea', r: [0, 0, 0] }, { g: cyl(0.36, 0.36, 0.12, 24), c: '#f4ead8', p: [0, 1.6, 0] }, { g: cyl(0.36, 0.36, 0.12, 24), c: '#f4ead8', p: [0, -1.6, 0] }]), W); rw.name = 'roll'; ro.add(rw); this.add('roller', ro);
    this.add('bucket', new THREE.Group()).add(mesh(merge([{ g: new THREE.CylinderGeometry(0.42, 0.34, 0.6, 22, 1, true), c: '#dfe5ea', p: [0, 0.3, 0] }, { g: cyl(0.4, 0.4, 0.04, 22), c: '#3b98e6', p: [0, 0.52, 0] }, { g: new THREE.TorusGeometry(0.42, 0.03, 8, 24).rotateX(1.57), c: '#b9c2ca', p: [0, 0.6, 0] }, { g: rbox(0.8, 0.14, 0.02, 0.01), c: '#3b98e6', p: [0, 0.35, 0.38] }]), felt({ vc: true, fiber: 0.4 })));
    const splat: Part[] = []; for (let i = 0; i < 14; i++) { const a = i * 0.45, q = 0.5 + rnd(i) * 0.7; splat.push({ g: sph(0.12 + rnd(i + 5) * 0.14, 12, 8), c: '#3b98e6', p: [Math.cos(a) * q, 0.02, Math.sin(a) * q * 0.7], s: [1, 0.2, 1] }); } splat.push({ g: sph(0.7), c: '#3b98e6', s: [1, 0.06, 0.75] }); this.add('splat', mesh(merge(splat), felt({ vc: true, fiber: 0.3, rough: 0.4 })));
    const bush: Part[] = []; for (let i = 0; i < 12; i++) bush.push({ g: sph(0.38 + rnd(i) * 0.16, 16, 12), c: ['#5f9f63', '#7db56a', '#4c8a5c'][i % 3], p: [(i / 11 - 0.5) * 2.2, 0.3 + 0.28 * Math.sin((i / 11) * 3.14), (rnd(i + 3) - 0.5) * 0.5] }); this.add('bush', mesh(merge(bush), W));
    // 麻将骨牌
    const pat = (k: number) => { const c = document.createElement('canvas'); c.width = 192; c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#fff8e8'; g.fillRect(0, 0, 192, 256); const dot = (x: number, y: number, r: number, a: string) => { g.fillStyle = a; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#fff8e8'; g.beginPath(); g.arc(x, y, r * 0.55, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(x, y, r * 0.28, 0, 7); g.fill(); }; const C = ['#c93a2b', '#2f7a52', '#2b5fa8']; if (k === 0) dot(96, 128, 62, C[0]); if (k === 1) { dot(96, 70, 38, C[1]); dot(96, 186, 38, C[2]); } if (k === 2) { dot(50, 60, 30, C[2]); dot(96, 128, 30, C[0]); dot(142, 196, 30, C[1]); } if (k === 3) for (const x of [50, 142]) for (const y of [70, 186]) dot(x, y, 32, x < 90 ? C[1] : C[2]); if (k === 4) for (let i = 0; i < 6; i++) { g.fillStyle = C[i % 2 ? 1 : 0]; const x = 45 + (i % 3) * 51, y = 38 + Math.floor(i / 3) * 96; g.beginPath(); g.roundRect(x - 12, y, 24, 84, 12); g.fill(); g.fillStyle = '#fff8e8'; g.fillRect(x - 12, y + 38, 24, 6); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const pats = [0, 1, 2, 3, 4].map((k) => felt({ map: pat(k), fiber: 0.35, rough: 0.6 })), tb = merge([{ g: rbox(0.3, 1.5, 1.08, 0.09, 5), c: '#fff8e8', p: [0.05, 0.75, 0] }, { g: rbox(0.2, 1.5, 1.08, 0.09, 5), c: '#38a077', p: [-0.14, 0.75, 0] }]), tm = felt({ vc: true, fiber: 0.35, rough: 0.55 });
    for (let i = 0; i < 26; i++) { const t = mesh(tb, tm); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.2).rotateY(Math.PI / 2).translate(0.206, 0.75, 0), pats[(i * 3) % 5]); t.add(f); const f2 = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.96).translate(0, 0, 0), pats[(i * 3) % 5]); f2.visible = false; t.add(f2); this.dominoes.push(t); this.scene.add(t); }
    const ss = new THREE.Group(), plank = new THREE.Group(); plank.name = 'plank'; plank.add(mesh(merge([{ g: rbox(5, 0.16, 0.9, 0.07), c: '#e2a25e' }, { g: rbox(0.5, 0.05, 0.92, 0.02), c: '#d8402f', p: [2.1, 0.09, 0] }, { g: rbox(0.5, 0.05, 0.92, 0.02), c: '#3f7f78', p: [-2.1, 0.09, 0] }]), F)); plank.position.y = 0.62; ss.add(plank, mesh(merge([{ g: cyl(0.14, 0.14, 1.1).rotateX(1.57), c: '#fff0d2', p: [0, 0.5, 0] }, { g: new THREE.ConeGeometry(0.5, 0.6, 4).rotateY(0.785), c: '#4f8fa8', p: [0, 0.28, 0] }]), F)); this.add('seesaw', ss);
    // 纸板狼（一根杆子推着一排）
    const shp = new THREE.Shape([[-0.55, 0], [-0.6, 0.7], [-0.72, 1.25], [-0.62, 1.95], [-0.42, 1.62], [0, 1.72], [0.42, 1.62], [0.62, 1.95], [0.72, 1.25], [0.6, 0.7], [0.55, 0]].map(([x, y]) => new THREE.Vector2(x, y))); const card = new THREE.ExtrudeGeometry(shp, { depth: 0.05, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 3 });
    for (let i = 0; i < 4; i++) { const g = new THREE.Group(); const t: Part[] = [{ g: card, c: ['#5d6670', '#6a5f72', '#4f6a70', '#73675f'][i] }, { g: rbox(1.2, 1.7, 0.03, 0.01), c: '#c79a66', p: [0, 0.85, -0.05] }, { g: cyl(0.05, 0.05, 1.2, 8), c: '#a9713f', p: [0, 0.4, -0.12] }]; for (const s of [-1, 1]) t.push({ g: sph(0.13), c: '#ffe25e', p: [s * 0.25, 1.2, 0.1], s: [1.1, 0.8, 0.3] }, { g: sph(0.05), c: '#1b1216', p: [s * 0.22, 1.2, 0.15], s: [1, 1, 0.4] }, { g: rbox(0.28, 0.05, 0.03, 0.015), c: '#1b1216', p: [s * 0.26, 1.36, 0.12], r: [0, 0, s * 0.4] }); for (let k = -3; k <= 3; k++) t.push({ g: new THREE.ConeGeometry(0.055, 0.14, 4), c: '#fff', p: [k * 0.11, 0.84, 0.1], r: [k % 2 ? Math.PI : 0, 0, 0] }); g.add(mesh(merge(t), F)); this.wolves.push(g); this.scene.add(g); }
    this.add('rail', mesh(merge([{ g: cyl(0.05, 0.05, 7.6, 10).rotateZ(1.57), c: '#a9713f', p: [0, 0.42, -0.2] }, ...[-3.4, -1.2, 1.2, 3.4].map((x) => ({ g: new THREE.TorusGeometry(0.2, 0.06, 8, 18), c: '#3e3338', p: [x, 0.24, -0.35] as [number, number, number], r: [0, 1.57, 0] as [number, number, number] })), ...[-3.4, -1.2, 1.2, 3.4].map((x) => ({ g: rbox(0.1, 0.1, 0.8, 0.03), c: '#a9713f', p: [x, 0.3, -0.35] as [number, number, number] }))]), F));
    // 气球（笑脸）
    for (let i = 0; i < 12; i++) { const c = ['#ff7a6b', '#ffc447', '#7fc6a4', '#7fb2ee', '#d9a2ea', '#ffa7c0'][i % 6], g = new THREE.Group(); g.add(mesh(merge([{ g: sph(0.46, 24, 18), c, s: [1, 1.12, 1] }, { g: new THREE.ConeGeometry(0.08, 0.1, 8), c, p: [0, -0.55, 0] }, { g: cyl(0.01, 0.01, 1.5, 5), c: '#fff', p: [0, -1.3, 0] }, { g: new THREE.TorusGeometry(0.17, 0.028, 6, 16, 2.6).rotateZ(Math.PI + 0.27), c: '#4a2a22', p: [0, -0.02, 0.45] }, { g: sph(0.045, 8, 8), c: '#4a2a22', p: [-0.15, 0.14, 0.43] }, { g: sph(0.045, 8, 8), c: '#4a2a22', p: [0.15, 0.14, 0.43] }]), felt({ vc: true, fiber: 0.5 }))); this.balloons.push(g); this.scene.add(g); }
    this.add('ball', mesh(merge([{ g: sph(1, 40, 30), c: '#fbfcff' }, ...Array.from({ length: 22 }, (_, i) => { const y = 1 - (i / 21) * 2, a = i * 2.4, q = Math.sqrt(1 - y * y); return { g: sph(0.16 + rnd(i) * 0.12, 12, 10), c: '#ffffff', p: [q * Math.cos(a) * 0.9, y * 0.9, q * Math.sin(a) * 0.9] as [number, number, number] }; })]), F));
    const pile: Part[] = []; for (let i = 0; i < 16; i++) { const a = i * 2.4, q = Math.sqrt(i / 16) * 2.6; pile.push({ g: sph(0.95 - q * 0.17, 20, 14), c: '#fafbff', p: [Math.cos(a) * q, 0.05, Math.sin(a) * q * 0.55], s: [1.1, 0.75, 1] }); } this.add('pile', mesh(merge(pile), F));
    this.add('umb', mesh(merge([{ g: new THREE.SphereGeometry(1.15, 28, 10, 0, 6.29, 0, 1.25), c: '#e2574c', s: [1, 0.7, 1] }, { g: cyl(0.03, 0.03, 1.9, 8), c: '#8b5e3c', p: [0, -0.15, 0] }, { g: sph(0.07), c: '#ffd35c', p: [0, 0.83, 0] }, ...Array.from({ length: 8 }, (_, i) => ({ g: sph(0.07, 8, 8), c: '#fff3df', p: [Math.cos(i * 0.785) * 1.09, 0.25, Math.sin(i * 0.785) * 1.09] as [number, number, number] }))]), felt({ vc: true, side2: true })));
    // 蒸笼 + 饺子
    const st = new THREE.Group(), ringG = (y: number): Part[] => [{ g: cyl(0.52, 0.52, 0.24, 30), c: '#dcae6a', p: [0, y, 0] }, { g: new THREE.TorusGeometry(0.52, 0.035, 8, 34).rotateX(1.57), c: '#b9813f', p: [0, y + 0.1, 0] }, { g: new THREE.TorusGeometry(0.52, 0.035, 8, 34).rotateX(1.57), c: '#b9813f', p: [0, y - 0.09, 0] }];
    const dum = (x: number, z: number, r: number, y = 0.44): Part[] => [{ g: sph(0.15, 16, 12), c: '#fff6e6', p: [x, y, z], s: [1.25, 0.72, 0.8], r: [0, r, 0] }, ...[-2, -1, 0, 1, 2].map((k) => ({ g: sph(0.04, 8, 6), c: '#fffdf4', p: [x + Math.cos(r) * k * 0.055, y + 0.105 - k * k * 0.012, z - Math.sin(r) * k * 0.055] as [number, number, number] }))];
    st.add(mesh(merge([...ringG(0.12), ...ringG(0.36), ...[0, 1, 2, 3, 4].flatMap((i) => dum(Math.cos(i * 1.257) * 0.27, Math.sin(i * 1.257) * 0.27, i * 1.7, 0.5)), ...dum(0, 0, 0.4, 0.56)]), F)); const lid = mesh(merge([{ g: new THREE.SphereGeometry(0.56, 28, 10, 0, 6.29, 0, 1.4), c: '#e3b875', s: [1, 0.42, 1], p: [0, 0, 0] }, { g: sph(0.07), c: '#d8402f', p: [0, 0.27, 0] }, { g: rbox(0.12, 0.03, 0.9, 0.01), c: '#d8402f', p: [0, 0.19, 0] }, { g: rbox(0.9, 0.03, 0.12, 0.01), c: '#d8402f', p: [0, 0.19, 0] }]), F); lid.name = 'lid'; st.add(lid); this.add('steamer', st);
    // 年夜饭桌
    const tbl: Part[] = [{ g: cyl(2.1, 2.1, 0.16, 48), c: '#b5532f', p: [0, 0.72, 0] }, { g: new THREE.TorusGeometry(2.1, 0.09, 10, 60).rotateX(1.57), c: '#d8402f', p: [0, 0.72, 0] }, { g: cyl(0.3, 0.55, 0.7, 20), c: '#8b4a2b', p: [0, 0.35, 0] }, { g: cyl(0.75, 0.6, 0.34, 30), c: '#d79a3a', p: [0, 0.98, 0] }, { g: cyl(0.68, 0.68, 0.04, 30), c: '#e8653a', p: [0, 1.14, 0] }, { g: cyl(0.16, 0.2, 0.42, 16), c: '#e5b252', p: [0, 1.25, 0] }]; for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5, x = Math.cos(a) * 1.42, z = Math.sin(a) * 1.42; tbl.push({ g: cyl(0.3, 0.18, 0.15, 20), c: i % 2 ? '#f5ead8' : '#8fc3d6', p: [x, 0.88, z] }, ...(i % 3 === 0 ? dum(x, z, i, 0.98) : i % 3 === 1 ? [0, 1, 2].map((k) => ({ g: sph(0.1), c: '#ff9a3a', p: [x + Math.cos(k * 2.1) * 0.1, 0.99 + (k === 2 ? 0.08 : 0), z + Math.sin(k * 2.1) * 0.1] as [number, number, number] })) : [{ g: sph(0.2), c: '#ffffff', p: [x, 0.98, z] as [number, number, number], s: [1, 0.7, 1] as [number, number, number] }])); } for (const [x, z] of [[-0.35, 0.3], [0.38, 0.22], [0.1, -0.42], [-0.3, -0.3]]) tbl.push({ g: sph(0.1), c: '#fff4e0', p: [x, 1.18, z] }); this.add('table', mesh(merge(tbl), F));
    // 歪脖子树（挂太阳）
    const br: Part[] = []; for (let i = 0; i < 60; i++) { const k = i / 59; br.push({ g: sph(0.25 - k * 0.13, 12, 10), c: i % 6 < 3 ? '#8b5e3c' : '#80563a', p: [-3.1 + Math.pow(k, 1.6) * 3.3, k < 0.6 ? k * 6.2 : 3.72 + Math.sin((k - 0.6) * 3.9) * 0.55, -1.1], s: 1 }); } br.push({ g: sph(0.8), c: '#fffdf8', p: [-2.75, 3.9, -1.2], s: [1.3, 0.8, 1] }, { g: sph(0.55), c: '#ffffff', p: [-1.6, 4.5, -1.2], s: [1.4, 0.7, 1] }, { g: sph(0.45), c: '#fff', p: [-3.6, 3.4, -1.1] }); this.add('tree', mesh(merge(br), W));
    this.add('cap', mesh(merge([{ g: cyl(0.4, 0.45, 0.2, 20), c: '#d8402f', p: [0, 1.02, 0] }, { g: cyl(0.3, 0.35, 0.16, 20), c: '#d8402f', p: [0, -1.05, 0] }, ...Array.from({ length: 9 }, (_, i) => ({ g: cyl(0.03, 0.035, 0.8, 6), c: '#e8513c', p: [Math.cos(i * 0.7) * 0.18, -1.5, Math.sin(i * 0.7) * 0.18] as [number, number, number] }))]), F), this.sun);
    this.partMat = new THREE.MeshBasicMaterial({ color: '#fff', fog: true }); this.parts = new THREE.InstancedMesh(sph(1, 10, 8), this.partMat, 420); this.parts.frustumCulled = false; for (let i = 0; i < 420; i++) this.parts.setColorAt(i, tmpC.set('#fff')); this.scene.add(this.parts);
  }

  /* ---------- 每帧重置：全部画面都是时间的纯函数，任意跳帧结果一致 ---------- */
  reset(t: number) {
    for (const a of Object.values(this.act)) { a.reset(); a.u.uT.value = t; } for (const o of Object.values(this.P)) { o.visible = false; } this.thread.visible = false; this.sun.visible = false; this.parts.visible = false; this.blobs.visible = false; this.glow.intensity = 0; this.scene.position.set(0, 0, 0);
    this.herd = []; this.sparks.reset(); this.packets.visible = false; this.lanterns.visible = false; this.door.visible = false; this.lion.head.visible = false; this.lion.body.forEach((o) => (o.visible = false)); for (const f of shared.uFeet.value) f.set(0, 0, 0, 0);
    this.banner.visible = false;
    for (const l of [this.clouds, this.dominoes, this.wolves, this.balloons, this.gates, this.strings, this.faces, this.crack, this.poles]) for (const o of l as THREE.Object3D[]) { o.visible = false; o.scale.setScalar(1); o.rotation.set(0, 0, 0); } this.snowmen.forEach((s) => (s.visible = true));
    this.planet.visible = true; this.front.visible = false; this.planet.quaternion.identity(); this.planet.position.set(0, -R, 0); this.planet.scale.setScalar(1); shared.uTime.value = t; shared.uGrow.value = 4; shared.uGrowO.value.set(0, 1, 0); shared.uSnow.value = 0; this.su.paint.value = 9; this.su.sK.value = 1; this.face('none'); this.sun.scale.setScalar(1); this.sun.rotation.set(0, 0, 0); this.sunSpin.rotation.set(0, 0, 0); this.sunMat.emissiveIntensity = 0.55;
    Object.assign(this.post.s, { focus: 7, range: 7, blur: 0.8, whipX: 0, whipY: 0, irisR: 3, irisX: 0.5, irisY: 0.5, flash: 0, fade: 0, sat: 1, expo: 1, warm: 0, vig: 1, punch: 0 }); this.post.s.irisCol.set('#fff3e0'); this.post.s.flashCol.set('#fff'); this.cam.up.set(0, 1, 0);
  }
  mood(a: Mood, b?: Mood, k = 0) {
    const L = (x: string, y?: string) => { const c = new THREE.Color(x); return b && y ? c.lerp(tmpC.set(y), k) : c; }, N = (x: number, y?: number) => (b && y !== undefined ? lerp(x, y, k) : x), s = this.su;
    s.cT.value.copy(L(a.top, b?.top)); s.cM.value.copy(L(a.mid, b?.mid)); s.cB.value.copy(L(a.bot, b?.bot)); s.sC.value.copy(L(a.sunC, b?.sunC)); s.star.value = N(a.stars ?? 0, b?.stars ?? 0);
    this.key.color.copy(L(a.key, b?.key)); this.key.intensity = N(a.kI, b?.kI); this.hemi.color.copy(L(a.hs, b?.hs)); this.hemi.groundColor.copy(L(a.hg, b?.hg)); this.hemi.intensity = N(a.hI, b?.hI);
    const d = V(N(a.dir[0], b?.dir[0]), N(a.dir[1], b?.dir[1]), N(a.dir[2], b?.dir[2])).normalize(); this.key.position.copy(d).multiplyScalar(28); this.key.target.position.set(0, 0, 0); light.dir.value.copy(d);
    light.key.value.copy(this.key.color).multiplyScalar(this.key.intensity * 0.2); light.amb.value.copy(this.hemi.color).lerp(tmpC.set('#fff'), 0.45).multiplyScalar(this.hemi.intensity * 0.42); light.rim.value.copy(L(a.rim, b?.rim)); shared.uRim.value.copy(light.rim.value);
    const f = this.scene.fog as THREE.Fog; f.color.copy(L(a.fog, b?.fog)); f.near = N(a.fN, b?.fN); f.far = N(a.fF, b?.fF); const wk = N(a.win ?? 0, b?.win ?? 0); this.winMat.emissiveIntensity = 0.15 + wk * 1.1; this.lanMat.emissiveIntensity = 0.25 + wk * 1.3;
  }
  camera(p: [number, number, number], t: [number, number, number], fov = 35, roll = 0) { const c = this.cam; c.position.set(...p); c.fov = fov; c.up.set(Math.sin(roll), Math.cos(roll), 0); c.lookAt(...t); c.updateProjectionMatrix(); this.skyDome.position.copy(c.position); }
  sunAt(x: number, y: number, z: number, s: number, f: 'sleep' | 'awake' | 'happy' | 'none', roll = 0) { const o = this.sun; o.visible = true; o.position.set(x, y, z); o.scale.setScalar(s); o.lookAt(this.cam.position); o.rotateZ(roll); this.face(f); this.su.sD.value.copy(o.position).sub(this.cam.position).normalize(); }
  /** 粒子：雪 / 雨 / 毛絮 / 花瓣，绕 center 的盒子循环 */
  particles(t: number, o: { n: number; box: [number, number, number]; c: [number, number, number]; v: [number, number, number]; size: number; len?: number; cols: string[]; wob?: number }) {
    this.parts.visible = true; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), d = V(...o.v).normalize(); if (o.len) q.setFromUnitVectors(UP, d); const w = (a: number, b: number) => (((a % b) + b) % b) - b / 2;
    for (let i = 0; i < 420; i++) { if (i >= o.n) { m.makeScale(0, 0, 0); this.parts.setMatrixAt(i, m); continue; } const s = o.size * (0.5 + rnd(i + 2)), wb = o.wob ?? 0.3; m.compose(V(o.c[0] + w(rnd(i) * 99 + o.v[0] * t + Math.sin(t * 1.3 + i) * wb, o.box[0]), o.c[1] + w(rnd(i + 50) * 99 + o.v[1] * t, o.box[1]), o.c[2] + w(rnd(i + 90) * 99 + o.v[2] * t + Math.cos(t + i) * wb, o.box[2])), q, V(s, o.len ? s * o.len : s, s)); this.parts.setMatrixAt(i, m); this.parts.setColorAt(i, tmpC.set(o.cols[i % o.cols.length])); }
    this.parts.instanceMatrix.needsUpdate = true; this.parts.instanceColor!.needsUpdate = true;
  }
  /** 羊毛团群演：先登记，finalize() 里避开角色后再摆放 */
  flock(list: { x: number; z: number; y?: number; r?: number; s?: number; sq?: number }[]) { this.herd.push(...list); }
  private buildFestive() {
    const F = this.fur, W = this.wool, L = this.lanMat;
    this.door = door(F); this.scene.add(this.door);
    for (const t of ['喜气洋洋', '三羊开泰', '万事如意', '恭喜发财', '羊年大吉']) { const g = paifang(F, L, t); this.gates.push(g); this.scene.add(g); }
    for (let i = 0; i < 6; i++) { const g = lanternString(L, F, 7, 8, 0.7); this.strings.push(g); this.scene.add(g); }
    for (let i = 0; i < 12; i++) { const g = sheepFace(F); this.faces.push(g); this.scene.add(g); }
    for (let i = 0; i < 3; i++) { const g = crackers(F); this.crack.push(g); this.scene.add(g); }
    this.lion = lion(F, W); this.scene.add(this.lion.head, ...this.lion.body);
    this.scene.add(this.sparks.m, this.packets, this.lanterns);
    const pg = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0); for (let i = 0; i < 8; i++) { const m = mesh(pg, felt({ color: '#b9772f', fiber: 0.4 })); this.poles.push(m); this.scene.add(m); }
    this.banner = paper('羊年大吉', 0.78, 2.3, true); this.scene.add(this.banner);
  }
  /** 挂一串灯笼：i 号串放到指定位置 */
  string(i: number, x: number, y: number, z: number, s = 1, t = 0, roll = 0) { const g = this.strings[i]; g.visible = true; g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.z = roll; g.children.forEach((c, k) => { if (k) c.rotation.z = Math.sin(t * 2.4 + k + i) * 0.11 - roll; }); }
  /** 细杆 / 细线：从 a 连到 b */
  pole(i: number, a: THREE.Vector3, b: THREE.Vector3, r = 0.035) { const m = this.poles[i], d = b.clone().sub(a), l = d.length(); m.visible = true; m.position.copy(a); m.scale.set(r, l, r); m.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); }
  /** 鞭炮：burn 为已炸掉的个数（从下往上），返回当前引爆点 */
  firecracker(i: number, x: number, y: number, z: number, burn: number, s = 1) { const g = this.crack[i]; g.visible = true; g.position.set(x, y, z); g.scale.setScalar(s); g.children.forEach((c, k) => { if (k) c.visible = k - 1 >= burn; }); const at = V(x, y + Math.min(18, burn) * 0.12 * s, z); if (burn > 0 && burn < 19) { const f = Math.floor(burn); for (let n = 0; n < 16; n++) { const a = rnd(n + f * 17) * 6.28, r = 0.12 + rnd(n * 3 + f) * 0.55 * (0.4 + (burn - f)); this.sparks.dot(at.clone().add(V(Math.cos(a) * r, Math.sin(a) * r, rnd(n + f) * 0.3)), 0.028 + rnd(n) * 0.02, n % 3 ? '#ffd45a' : '#fff6d8', 3); } for (let n = 0; n < Math.min(90, f * 5); n++) { const age = (burn - n / 5) * 0.14, a = rnd(n * 7.7) * 6.28, v = 0.6 + rnd(n * 2.2) * 1.2; this.sparks.dot(V(x + Math.cos(a) * v * Math.min(age, 0.9), Math.max(0.05, y + (n / 5) * 0.12 * s + Math.sin(a) * v * age - 1.6 * age * age), z + Math.sin(a * 3) * 0.4), 0.038, '#d8341f', 1); } } return at; }
  /** 角色避让：草让开脚下、羊往前后挪、重叠角色沿视线拉开深度（画面投影不变） */
  finalize() {
    const actors = Object.values(this.act).filter((a) => a.root.visible); let n = 0;
    for (const a of actors) { const p = a.root.position, s = a.root.scale.x; if (n < 8) shared.uFeet.value[n++].set(p.x, p.y, p.z, s); }
    this.blobs.visible = this.herd.length > 0; const m = new THREE.Matrix4();
    for (let i = 0; i < 60; i++) {
      const f = this.herd[i]; if (!f) { this.blobs.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; }
      const s = f.s ?? 1, k = f.sq ?? 1; let z = f.z;
      if ((f.y ?? 0) < 0.6) for (const a of actors) { const p = a.root.position, wx = Math.max(0, Math.min(1, (1.5 - Math.abs(f.x - p.x)) / 0.45)), d = z - p.z, need = 0.45 + 0.5 * s; if (wx > 0 && Math.abs(d) < need) z += (p.z + (d > 0 ? need : -need) - z) * wx; }
      const gy = Math.sqrt(Math.max(0, R * R - f.x * f.x - z * z)) - R;
      m.compose(V(f.x, gy + (f.y ?? 0), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(z / R, f.r ?? 0, -f.x / R)), V(s / Math.sqrt(k), s * k, s / Math.sqrt(k))); this.blobs.setMatrixAt(i, m);
    }
    this.blobs.instanceMatrix.needsUpdate = true;
    const cam = this.cam; cam.updateMatrixWorld(); const fwd = cam.getWorldDirection(V(0, 0, 0)), tn = Math.tan((cam.fov * Math.PI) / 360);
    const list = actors.map((a) => { const s = a.root.scale.x, c = V(0, 0.95 * s, 0).applyEuler(a.root.rotation).add(a.root.position), d = c.clone().sub(cam.position).dot(fwd), q = c.project(cam); return { a, d, x: q.x * cam.aspect, y: q.y, hw: (0.7 * s) / (d * tn), hh: (1.05 * s) / (d * tn) }; }).filter((q) => q.d > 0.5).sort((p, q) => q.d - p.d);
    for (let i = 1; i < list.length; i++) {
      const p = list[i]; let max = p.d;
      for (let j = 0; j < i; j++) { const q = list[j]; if (Math.abs(p.x - q.x) < p.hw + q.hw && Math.abs(p.y - q.y) < p.hh + q.hh) max = Math.min(max, q.d - 0.72); }
      max = Math.max(max, p.d * 0.55);
      if (max < p.d - 1e-4) { const k = max / p.d; p.a.root.position.sub(cam.position).multiplyScalar(k).add(cam.position); p.a.root.scale.multiplyScalar(k); p.d = max; }
    }
  }
  gy(x: number, z = 0) { return Math.sqrt(Math.max(0, R * R - x * x - z * z)) - R; }
  render(t: number, ov: THREE.Texture | null) { this.post.render(this.scene, this.cam, t, ov); }
}
const dark = '#2a2026';
function mergeWin() { const a = new THREE.PlaneGeometry(0.62, 0.62).translate(0.4, 0.85, 0.83), b = new THREE.PlaneGeometry(0.55, 0.55).rotateY(Math.PI / 2).translate(0.98, 0.8, 0), c = new THREE.PlaneGeometry(0.55, 0.55).rotateY(-Math.PI / 2).translate(-0.98, 0.8, 0); return mergeAll([a, b, c]); }
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
function mergeAll(g: THREE.BufferGeometry[]) { return mergeGeometries(g)!; }
