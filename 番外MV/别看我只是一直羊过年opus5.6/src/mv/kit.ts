import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ---------- 数学与缓动 ---------- */
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const sat = (x: number) => clamp(x);
export const ramp = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
export const smooth = (x: number) => { x = sat(x); return x * x * (3 - 2 * x); };
export const ss = (x: number, a: number, b: number) => smooth(ramp(x, a, b));
export const outCubic = (x: number) => 1 - Math.pow(1 - sat(x), 3);
export const inCubic = (x: number) => Math.pow(sat(x), 3);
export const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * sat(x)));
export const outBack = (x: number, s = 1.9) => { x = sat(x) - 1; return x * x * ((s + 1) * x + s) + 1; };
export const outElastic = (x: number) => { x = sat(x); return x === 0 || x === 1 ? x : Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * 2.094) + 1; };
export const fr = (x: number) => x - Math.floor(x);
/** 踩拍脉冲：拍点最大，随后衰减 */
export const pulse = (b: number, k = 5) => Math.exp(-fr(b) * k);
/** 踩拍小跳高度 0..1 */
export const hop = (b: number) => { const f = fr(b); return 4 * f * (1 - f); };
/** 落地压扁：拍点附近 <1，空中 >1 */
export const squash = (b: number, a = 0.14) => 1 + a * (hop(b) - 0.55) * 0.9 - a * Math.exp(-fr(b) * 14);
export const rnd = (n: number) => fr(Math.sin(n * 127.1 + 11.7) * 43758.5453);
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ---------- 毛毡材质 ---------- */
export const shared = {
  uGrow: { value: 0 }, uGrowO: { value: V(0, 1, 0) }, uSnow: { value: 0 }, uTime: { value: 0 }, uRim: { value: new THREE.Color('#ffe9cf') }, uRimK: { value: 0.35 }, uFeet: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
};
const NOISE = `
float n3h(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(n3h(i),n3h(i+vec3(1,0,0)),f.x),mix(n3h(i+vec3(0,1,0)),n3h(i+vec3(1,1,0)),f.x),f.y),mix(mix(n3h(i+vec3(0,0,1)),n3h(i+vec3(1,0,1)),f.x),mix(n3h(i+vec3(0,1,1)),n3h(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
export interface FeltOpt { color?: string; vc?: boolean; mode?: 'plain' | 'planet' | 'grow' | 'wool'; bloom?: boolean; side2?: boolean; emissive?: string; ei?: number; fiber?: number; map?: THREE.Texture; rough?: number }
export function felt(o: FeltOpt = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? '#ffffff', vertexColors: !!o.vc, roughness: o.rough ?? 0.95, metalness: 0, emissive: o.emissive ?? '#000000', emissiveIntensity: o.ei ?? 1, map: o.map ?? null, side: o.side2 ? THREE.DoubleSide : THREE.FrontSide });
  const mode = o.mode ?? 'plain', fib = { value: o.fiber ?? 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uFib: fib });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vOP; varying vec3 vOD; uniform float uGrow,uTime,uSnow; uniform vec3 uGrowO; uniform vec4 uFeet[8];`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vOP=position; vOD=normalize(position);
      ${mode === 'grow' ? `
        vec3 ip=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 idn=normalize(ip); float ga=acos(clamp(dot(idn,normalize(uGrowO)),-1.,1.));
        float g=clamp((uGrow-ga)*7.,0.,1.); vec3 wp=(modelMatrix*vec4(ip,1.)).xyz; for(int fi=0;fi<8;fi++){ if(uFeet[fi].w>0.){ vec3 dd=(wp-uFeet[fi].xyz)/(vec3(.78,1.6,.55)*uFeet[fi].w); g*=smoothstep(.75,1.15,length(dd)); } } float hs=fract(sin(dot(ip,vec3(12.9,78.2,37.7)))*4375.5); g*=1.-smoothstep(hs-.05,hs+.05,uSnow*${o.bloom ? '1.2' : '.82'}); float bo=1.+.55*sin(g*3.1416)*(1.-g); transformed*=g*bo; transformed.xz+=vec2(sin(uTime*2.+ip.x*3.),cos(uTime*1.7+ip.z*3.))*.06*position.y*g;` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOP; varying vec3 vOD; uniform float uGrow,uSnow,uFib,uRimK; uniform vec3 uGrowO,uRim; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float fbN=n3(vOP*vec3(38.,30.,38.))*.6+n3(vOP*95.)*.4; float bgN=n3(vOP*2.3);
      ${mode === 'planet' ? `
        float ga=acos(clamp(dot(vOD,normalize(uGrowO)),-1.,1.)); float gn=(n3(vOP*1.6)-.5)*.16; float g=smoothstep(-.03,.05,uGrow-ga+gn);
        float p1=n3(vOP*.55),p2=n3(vOP*1.7+9.);
        vec3 dry=mix(vec3(.43,.29,.16),vec3(.62,.45,.25),p1); vec3 gr=mix(vec3(.17,.42,.10),vec3(.46,.68,.17),smoothstep(.25,.75,p1*.7+p2*.3));
        float quilt=smoothstep(.0,.05,abs(fract(p1*5.)-.5)); vec3 land=mix(dry,gr,g); land*=.9+.1*quilt;
        float sn=smoothstep(.62,.38,p2*.35+p1*.35+(1.-uSnow)*.75); vec3 snow=mix(vec3(.80,.86,.97),vec3(.97,.97,1.),p2);
        diffuseColor.rgb=mix(land,snow,sn);` : ''}
      ${mode === 'wool' ? 'fbN=n3(vOP*16.)*.55+n3(vOP*44.)*.45;' : ''}
      diffuseColor.rgb*=1.+((fbN-.5)*.34+(bgN-.5)*.12)*uFib;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float e=.02; vec3 q=vOP*${mode === 'wool' ? '15.' : '34.'}; float n0=n3(q); vec3 gd=vec3(n3(q+vec3(.35,0,0))-n0,n3(q+vec3(0,.35,0))-n0,n3(q+vec3(0,0,.35))-n0); normal=normalize(normal-normalize(gd+1e-4)*length(gd)*${mode === 'wool' ? '1.1' : '.55'}*uFib); }`)
      .replace('#include <opaque_fragment>', `{ float nv=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.); outgoingLight+=diffuseColor.rgb*uRim*pow(nv,2.2)*uRimK*1.6; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'felt-' + mode + (o.bloom ? 'b' : '');
  return m;
}

/* ---------- 合并几何 ---------- */
export interface Part { g: THREE.BufferGeometry; c: string; p?: [number, number, number]; r?: [number, number, number]; s?: number | [number, number, number] }
export function merge(parts: Part[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  return mergeGeometries(parts.map((q) => {
    let g = q.g.index ? q.g.toNonIndexed() : q.g.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    const s = q.s ?? 1, m = new THREE.Matrix4().compose(V(...(q.p ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(q.r ?? [0, 0, 0]))), typeof s === 'number' ? V(s, s, s) : V(...s));
    g = g.applyMatrix4(m); c.set(q.c); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }))!;
}
export const sph = (r = 1, a = 18, b = 14) => new THREE.SphereGeometry(r, a, b);
export const cyl = (a: number, b: number, h: number, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
/** 圆角盒 */
export function rbox(w: number, h: number, d: number, r = 0.1, seg = 4): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2), p = g.attributes.position, n = g.attributes.normal, v = V(0, 0, 0), q = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); q.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(q); if (v.lengthSq() > 1e-9) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r); } v.add(q); p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
export function mesh(g: THREE.BufferGeometry, m: THREE.Material, cast = true): THREE.Mesh { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; }
