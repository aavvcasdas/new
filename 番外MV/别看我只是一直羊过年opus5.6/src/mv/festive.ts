import * as THREE from 'three';
import { cyl, felt, merge, mesh, rbox, rnd, sph, type Part, V } from './kit';

/* 年味与羊味道具：春联、鞭炮、灯笼串、牌坊、舞羊狮、羊脸、烟花、红包、孔明灯。全部原创、代码建模。 */
export const FONT = '"ZCOOL KuaiLe","PingFang SC","Microsoft YaHei",sans-serif';
export const PROP_TEXT = '三羊开泰迎新岁万户张灯庆丰年喜气洋洋福恭发财如意大吉';
const RED = '#d8341f', GOLD = '#ffc63d';

export function paper(text: string, w: number, h: number, vertical: boolean, diamond = false): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = Math.round(w * 256); c.height = Math.round(h * 256); const g = c.getContext('2d')!;
  g.fillStyle = RED; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = GOLD; g.lineWidth = 10; g.strokeRect(10, 10, c.width - 20, c.height - 20);
  for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(255,215,90,.55)'; g.beginPath(); g.arc(rnd(i) * c.width, rnd(i + 99) * c.height, 1.5 + rnd(i + 7) * 2, 0, 7); g.fill(); }
  const n = [...text].length, s = vertical ? Math.min(c.width * 0.72, (c.height - 50) / n) : Math.min(c.height * 0.72, (c.width - 50) / n);
  g.fillStyle = '#ffe27a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${diamond ? c.width * 0.62 : s * 0.96}px ${FONT}`;
  if (diamond) { g.save(); g.translate(c.width / 2, c.height / 2); g.rotate(Math.PI / 4); g.fillText(text, 0, c.width * 0.02); g.restore(); }
  else [...text].forEach((ch, i) => g.fillText(ch, vertical ? c.width / 2 : c.width / 2 + (i - (n - 1) / 2) * s * 1.05, vertical ? c.height / 2 + (i - (n - 1) / 2) * s : c.height / 2 + 3));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 })); m.receiveShadow = true;
  if (diamond) m.rotation.z = Math.PI / 4; return m;
}

/** 红门与春联；子节点 top / right / left / fu 可单独拍上去 */
export function door(fur: THREE.Material): THREE.Group {
  const g = new THREE.Group(), p: Part[] = [
    { g: rbox(4.3, 3.7, 0.3, 0.12), c: '#f2dcb8', p: [0, 1.85, -0.25] }, { g: rbox(4.8, 0.35, 0.8, 0.14), c: '#4f7f8c', p: [0, 3.85, -0.15] }, { g: rbox(4.5, 0.2, 0.9, 0.09), c: '#ffffff', p: [0, 4.07, -0.15] },
    { g: rbox(2.2, 2.75, 0.14, 0.05), c: '#7d2a1c', p: [0, 1.37, -0.08] }, { g: rbox(1.02, 2.6, 0.1, 0.03), c: '#b93a26', p: [-0.53, 1.3, 0] }, { g: rbox(1.02, 2.6, 0.1, 0.03), c: '#b93a26', p: [0.53, 1.3, 0] },
    { g: rbox(4.5, 0.16, 0.7, 0.07), c: '#c7b09a', p: [0, 0.04, 0] },
  ];
  for (const s of [-1, 1]) { p.push({ g: sph(0.1), c: GOLD, p: [s * 0.16, 1.25, 0.07], s: [1, 1, 0.5] }, { g: new THREE.TorusGeometry(0.11, 0.022, 8, 20), c: GOLD, p: [s * 0.16, 1.14, 0.12] }); for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) p.push({ g: sph(0.04, 8, 6), c: GOLD, p: [s * (0.42 + k * 0.34), 0.45 + r * 0.22, 0.06] }); }
  g.add(mesh(merge(p), fur));
  const add = (n: string, m: THREE.Mesh, x: number, y: number) => { m.name = n; m.position.set(x, y, 0.09); g.add(m); };
  add('right', paper('三羊开泰迎新岁', 0.5, 2.75, true), 1.48, 1.45); add('left', paper('万户张灯庆丰年', 0.5, 2.75, true), -1.48, 1.45); add('top', paper('喜气洋洋', 2.0, 0.5, false), 0, 3.22); add('fu', paper('福', 0.78, 0.78, false, true), 0, 1.95);
  return g;
}

/** 一挂鞭炮：children[1..] 是单个炮仗，按序隐藏即为炸掉 */
export function crackers(fur: THREE.Material, n = 18): THREE.Group {
  const g = new THREE.Group(); g.add(mesh(merge([{ g: cyl(0.015, 0.015, n * 0.12 + 0.3, 6), c: '#8b5e3c', p: [0, (n * 0.12) / 2, 0] }, { g: sph(0.12), c: GOLD, p: [0, n * 0.12 + 0.2, 0] }]), fur));
  const one = merge([{ g: cyl(0.065, 0.065, 0.3, 12), c: RED }, { g: cyl(0.069, 0.069, 0.045, 12), c: GOLD, p: [0, 0.12, 0] }, { g: cyl(0.069, 0.069, 0.045, 12), c: GOLD, p: [0, -0.12, 0] }]);
  for (let i = 0; i < n; i++) { const m = mesh(one, fur); const s = i % 2 ? 1 : -1; m.position.set(s * 0.13, i * 0.12, 0.02 * s); m.rotation.z = s * 1.05; g.add(m); }
  return g;
}

function lantern(lan: THREE.Material, fur: THREE.Material, caps: THREE.BufferGeometry): THREE.Group {
  const l = new THREE.Group(); const b = mesh(new THREE.SphereGeometry(0.2, 18, 14).scale(1, 0.82, 1).translate(0, -0.27, 0), lan, false); l.add(b, mesh(caps, fur, false)); return l;
}
/** 横挂灯笼串：宽 w，下垂 sag；children[1..] 为灯笼，可摆动 */
export function lanternString(lan: THREE.Material, fur: THREE.Material, n: number, w: number, sag: number): THREE.Group {
  const g = new THREE.Group(), at = (k: number) => V((k - 0.5) * w, -sag * 4 * k * (1 - k), 0);
  g.add(mesh(merge([{ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8))), 40, 0.022, 6), c: '#8b4a2b' }]), fur, false));
  const caps = merge([{ g: cyl(0.085, 0.085, 0.055, 14), c: GOLD, p: [0, -0.1, 0] }, { g: cyl(0.085, 0.085, 0.055, 14), c: GOLD, p: [0, -0.44, 0] }, { g: cyl(0.012, 0.012, 0.1, 5), c: GOLD, p: [0, -0.04, 0] }, { g: cyl(0.018, 0.05, 0.18, 8), c: '#e8513c', p: [0, -0.56, 0] }]);
  for (let i = 0; i < n; i++) { const l = lantern(lan, fur, caps); l.position.copy(at((i + 0.5) / n)); g.add(l); }
  return g;
}

/** 牌坊：立柱在 x=±3.4，横梁 3.35 以上，灯笼最低约 2.75，保证角色从下面跑过不穿模 */
export function paifang(fur: THREE.Material, lan: THREE.Material, text: string): THREE.Group {
  const g = new THREE.Group(), p: Part[] = [];
  for (const s of [-1, 1]) p.push({ g: cyl(0.16, 0.18, 4.1, 16), c: '#b93426', p: [s * 3.4, 2.05, 0] }, { g: rbox(0.55, 0.3, 0.55, 0.08), c: '#bdb3ac', p: [s * 3.4, 0.15, 0] }, { g: cyl(0.2, 0.2, 0.14, 16), c: GOLD, p: [s * 3.4, 3.5, 0] }, { g: sph(0.14), c: GOLD, p: [s * 4.15, 4.62, 0] });
  p.push({ g: rbox(7.3, 0.22, 0.3, 0.07), c: '#b93426', p: [0, 3.55, 0] }, { g: rbox(7.6, 0.24, 0.36, 0.08), c: '#3f7f78', p: [0, 4.15, 0] }, { g: rbox(8.5, 0.18, 0.9, 0.08), c: '#4f6a70', p: [0, 4.45, 0] }, { g: rbox(7.6, 0.14, 0.95, 0.06), c: '#ffffff', p: [0, 4.6, 0] });
  for (let i = -5; i <= 5; i++) p.push({ g: cyl(0.075, 0.075, 0.96, 10), c: '#5d7f86', p: [i * 0.72, 4.42, 0], r: [Math.PI / 2, 0, 0] });
  g.add(mesh(merge(p), fur)); const pl = paper(text, 2.5, 0.72, false); pl.position.set(0, 3.86, 0.24); g.add(pl);
  const caps = merge([{ g: cyl(0.085, 0.085, 0.055, 14), c: GOLD, p: [0, -0.1, 0] }, { g: cyl(0.085, 0.085, 0.055, 14), c: GOLD, p: [0, -0.44, 0] }, { g: cyl(0.018, 0.05, 0.18, 8), c: '#e8513c', p: [0, -0.56, 0] }]);
  for (const x of [-2.7, -1.75, 1.75, 2.7]) { const l = lantern(lan, fur, caps); l.position.set(x, 3.5, 0.1); l.scale.setScalar(1.15); g.add(l); }
  return g;
}

/** 羊脸（给云和羊毛球长脸用），朝 +z */
export function sheepFace(fur: THREE.Material): THREE.Group {
  const p: Part[] = [{ g: sph(0.36, 24, 18), c: '#6b5560', s: [1, 0.9, 0.72] }, { g: sph(0.075, 10, 8), c: '#ffb1a8', p: [0, -0.1, 0.25], s: [1.3, 0.8, 0.7] }];
  for (const s of [-1, 1]) { p.push({ g: sph(0.075, 12, 10), c: '#ffffff', p: [s * 0.13, 0.07, 0.23] }, { g: sph(0.04, 10, 8), c: '#1d1418', p: [s * 0.125, 0.065, 0.295] }, { g: sph(0.16, 12, 10), c: '#6b5560', p: [s * 0.44, 0.02, 0], s: [1.4, 0.52, 0.55], r: [0, 0, -s * 0.5] }); for (let i = 0; i < 9; i++) { const a = i * 0.5, r = 0.17 * (1 - i * 0.05); p.push({ g: sph(0.085 * (1 - i * 0.065), 10, 8), c: i % 2 ? '#f0b261' : '#e09a4c', p: [s * (0.3 + Math.sin(a) * r), 0.22 + Math.cos(a) * r - 0.1, 0.02 + i * 0.008] }); } }
  for (let i = -2; i <= 2; i++) p.push({ g: sph(0.13 - Math.abs(i) * 0.015, 14, 10), c: '#fff8ea', p: [i * 0.11, 0.31 - i * i * 0.02, 0.1] });
  const g = new THREE.Group(); g.add(mesh(merge(p), fur)); return g;
}

/** 舞羊狮：head（含可开合下巴 jaw）与若干节 cloth 身体，由外部逐帧摆放 */
export function lion(fur: THREE.Material, wool: THREE.Material) {
  const head = new THREE.Group(), jaw = new THREE.Group();
  const p: Part[] = [{ g: sph(0.74, 32, 24), c: RED, s: [1.08, 0.86, 0.85] }, { g: sph(0.34, 20, 16), c: '#ffd9a0', p: [0, -0.12, 0.55], s: [1.45, 0.8, 0.8] }, { g: sph(0.13), c: '#ff6f8a', p: [0, 0.02, 0.88], s: [1.3, 0.85, 0.8] }, { g: sph(0.2), c: GOLD, p: [0, 0.5, 0.52], s: [1, 1, 0.45] }, { g: sph(0.09), c: '#35b8a0', p: [0, 0.5, 0.63] }];
  const w: Part[] = [];
  for (const s of [-1, 1]) {
    p.push({ g: sph(0.22, 20, 16), c: '#ffffff', p: [s * 0.34, 0.17, 0.57] }, { g: sph(0.11, 16, 12), c: '#1d1418', p: [s * 0.32, 0.15, 0.77] }, { g: sph(0.035, 8, 6), c: '#ffffff', p: [s * 0.29, 0.2, 0.87] }, { g: sph(0.22), c: GOLD, p: [s * 0.95, 0, 0.05], s: [1.5, 0.55, 0.45], r: [0, 0, -s * 0.35] }, { g: sph(0.14), c: '#35b8a0', p: [s * 1.02, -0.01, 0.13], s: [1.4, 0.45, 0.4], r: [0, 0, -s * 0.35] });
    for (let i = 0; i < 13; i++) { const a = i * 0.45, r = 0.34 * (1 - i * 0.045); p.push({ g: sph(0.16 * (1 - i * 0.056), 14, 10), c: i % 2 ? GOLD : '#ff9f2e', p: [s * (0.62 + Math.sin(a) * r), 0.62 + Math.cos(a) * r - 0.2, 0.05 + i * 0.018] }); }
    for (let i = 0; i < 4; i++) w.push({ g: sph(0.14 - i * 0.012, 14, 10), c: '#fffaf0', p: [s * (0.16 + i * 0.16), 0.42 + Math.sin(i) * 0.05, 0.6 - i * 0.04] });
  }
  for (let i = 0; i < 17; i++) { const a = Math.PI * (i / 16) * 1.5 - Math.PI * 0.25; w.push({ g: sph(0.17, 14, 10), c: '#fffaf0', p: [Math.cos(a) * 0.82, Math.sin(a) * 0.66, -0.15] }); }
  head.add(mesh(merge(p), fur), mesh(merge(w), wool));
  const j: Part[] = [{ g: sph(0.4, 20, 16), c: '#b92a18', p: [0, -0.12, 0.3], s: [1.25, 0.4, 1.05] }, { g: sph(0.25), c: '#ff6f8a', p: [0, -0.02, 0.45], s: [1.2, 0.25, 1.1] }]; const jw: Part[] = [];
  for (let i = -3; i <= 3; i++) { j.push({ g: new THREE.ConeGeometry(0.045, 0.11, 6), c: '#ffffff', p: [i * 0.11, 0.05, 0.68 - i * i * 0.018] }); jw.push({ g: sph(0.13, 12, 10), c: '#fffaf0', p: [i * 0.13, -0.3 - (i % 2) * 0.05, 0.55 - i * i * 0.025] }); }
  jaw.add(mesh(merge(j), fur), mesh(merge(jw), wool)); jaw.position.set(0, -0.36, 0.12); head.add(jaw);
  const body: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) { const s = new THREE.Group(), r = 0.52 - i * 0.02; const q: Part[] = [{ g: sph(r, 22, 16), c: i % 2 ? GOLD : RED, s: [0.82, 0.82, 0.9] }]; const fr: Part[] = []; for (let k = 0; k < 7; k++) { const a = (k / 6) * Math.PI - Math.PI / 2; fr.push({ g: sph(0.1, 10, 8), c: '#fffaf0', p: [0, Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.92] }); } if (i === 7) fr.push({ g: sph(0.26), c: '#fffaf0', p: [0.45, 0.2, 0] }); s.add(mesh(merge(q), fur), mesh(merge(fr), wool)); body.push(s); }
  return { head, jaw, body };
}

export class Sparks {
  m: THREE.InstancedMesh; private n = 0; private mat = new THREE.Matrix4(); private c = new THREE.Color(); private q = new THREE.Quaternion();
  constructor(max = 1600) { this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial({ fog: false }), max); this.m.frustumCulled = false; for (let i = 0; i < max; i++) this.m.setColorAt(i, this.c.set('#fff')); this.m.count = 0; }
  reset() { this.n = 0; this.m.count = 0; }
  dot(p: THREE.Vector3, s: number, col: string, k = 1) { if (this.n >= this.m.instanceMatrix.count) return; this.mat.compose(p, this.q, V(s, s, s)); this.m.setMatrixAt(this.n, this.mat); this.m.setColorAt(this.n, this.c.set(col).multiplyScalar(k)); this.n++; this.m.count = this.n; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor!.needsUpdate = true; }
  /** 烟花：age 秒；确定性的球形爆开 + 下坠 + 拖尾 */
  firework(age: number, at: [number, number, number], radius: number, col: string, size: number, seed: number) {
    if (age < 0) { if (age > -0.45) { const k = 1 + age / 0.45; for (let i = 0; i < 6; i++) this.dot(V(at[0], at[1] - radius * 2.2 * (1 - k) - i * radius * 0.07, at[2]), size * (0.9 - i * 0.12), '#ffe7a8', 2); } return; } if (age > 1.7) return;
    const fade = Math.max(0, 1 - age / 1.7);
    for (let i = 0; i < 70; i++) { const z = 1 - (i / 69) * 2, a = i * 2.39996 + seed, rr = Math.sqrt(1 - z * z), v = 0.82 + rnd(i + seed * 7) * 0.3; for (let k = 0; k < 3; k++) { const ag = Math.max(0, age - k * 0.06), r = radius * v * (1 - Math.exp(-4.2 * ag)); this.dot(V(at[0] + rr * Math.cos(a) * r, at[1] + z * r - 0.32 * radius * ag * ag, at[2] + rr * Math.sin(a) * r * 0.4), size * fade * (1 - k * 0.27), i % 7 === 0 ? '#ffffff' : col, 2.6 - k * 0.6); } }
  }
}

export function packets(n = 80): THREE.InstancedMesh {
  const g = merge([{ g: rbox(0.26, 0.38, 0.04, 0.015, 2), c: RED }, { g: cyl(0.07, 0.07, 0.052, 16), c: GOLD, p: [0, 0.04, 0], r: [Math.PI / 2, 0, 0] }, { g: rbox(0.27, 0.035, 0.048, 0.01, 1), c: GOLD, p: [0, 0.11, 0] }]);
  const m = new THREE.InstancedMesh(g, felt({ vc: true, fiber: 0.3, emissive: '#401008' }), n); m.frustumCulled = false; return m;
}
export function skyLanterns(n = 26): THREE.InstancedMesh {
  const g = merge([{ g: sph(0.26, 16, 12), c: '#ffa53a', s: [1, 1.2, 1] }, { g: cyl(0.14, 0.14, 0.08, 14), c: '#b4301f', p: [0, -0.31, 0] }, { g: cyl(0.14, 0.14, 0.08, 14), c: '#b4301f', p: [0, 0.31, 0] }, { g: cyl(0.02, 0.05, 0.22, 8), c: '#e8513c', p: [0, -0.44, 0] }]);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.35, 1.1) }), n); m.frustumCulled = false; return m;
}
