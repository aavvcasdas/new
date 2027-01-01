#!/usr/bin/env node
/**
 * 新增动作补丁：把「新增动作清单.json」里的帧并入高清角色图集（hd-characters）。
 *
 * 会做的事：
 *   1. 把新帧 PNG 追加到图集底部（4096 宽不变，高度变长），重写 characters-hd.webp
 *   2. hd-characters.json：新增 cells（姿势格）、frames（动作帧）、pose（姿势表）
 *   3. actions.json：新增动作定义（单帧定格，loop=false）
 *   4. hd-characters.test.mjs：同步 ATLAS_HEIGHT 与姿势总数断言
 *   5. 跑一遍 node --test 验证（失败会报错并回滚提示）
 *
 * 不碰像素图集（cast_atlas / sprites_data）：新帧是高清 Q 版画风，和像素风不混。
 *
 * 用法（在仓库根目录）：
 *   node 人物素材/add_actions.mjs                 # 自动找 当前MV包/tools/cast
 *   node 人物素材/add_actions.mjs --cast <路径>    # 手动指定 cast 目录
 *   node 人物素材/add_actions.mjs --dry-run        # 只打印将要做的事
 *
 * 依赖（自动探测，顺序）：sharp → python3+PIL。都没有会报错并给出安装命令。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const DRY = args.includes('--dry-run');
const log = (...a) => console.log('[补丁]', ...a);
const die = (m) => { console.error('[补丁] 失败：' + m); process.exit(1); };

// ---------- 定位 ----------
function findCast() {
  const direct = opt('--cast', null);
  if (direct) return path.resolve(direct);
  const candidates = [
    path.join(process.cwd(), '当前MV包/tools/cast'),
    path.join(HERE, '../../当前MV包/tools/cast'),
    path.join(HERE, '../当前MV包/tools/cast'),
  ];
  for (const c of candidates) if (fs.existsSync(path.join(c, 'hd-characters/hd-characters.json'))) return c;
  die('找不到 cast 目录，请用 --cast <路径> 指定（里面应有 hd-characters/hd-characters.json）');
}
const CAST = findCast();
const HD = path.join(CAST, 'hd-characters');
const FRAMES_DIR = path.resolve(opt('--frames', HERE));
const MANIFEST = path.resolve(opt('--manifest', path.join(HERE, '新增动作清单.json')));
if (!fs.existsSync(MANIFEST)) die('清单不存在：' + MANIFEST);
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const data = JSON.parse(fs.readFileSync(path.join(HD, 'hd-characters.json'), 'utf8'));
const actions = JSON.parse(fs.readFileSync(path.join(HD, 'actions.json'), 'utf8'));
const testPath = path.join(HD, 'hd-characters.test.mjs');
const testSrc = fs.readFileSync(testPath, 'utf8');

const ATLAS_W = 4096;
const PAD = 8;
const atlasWebp = path.join(HD, 'characters-hd.webp');
const atlasPng = path.join(HD, 'characters-hd.png');
const atlasPath = fs.existsSync(atlasWebp) ? atlasWebp : atlasPng;
if (!fs.existsSync(atlasPath)) die('图集不存在：' + atlasPath);

// ---------- 读 PNG 尺寸（只读 IHDR，不解码） ----------
function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') die('不是 PNG：' + file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

// ---------- 收集新帧 ----------
const todo = [];
for (const f of manifest.frames) {
  if (f.character === 'duo') continue; // 双人帧是整图，不进单人姿势系统
  const file = path.join(FRAMES_DIR, f.dir, f.file);
  if (!fs.existsSync(file)) die('帧文件不存在：' + file);
  const cellName = `${f.character}.${f.pose}`;
  if (data.cells[cellName]) { log(`跳过（已存在）：${cellName}`); continue; }
  if (actions[f.character]?.[f.pose]) { log(`跳过（动作已存在）：${f.character}.${f.pose}`); continue; }
  const [w, h] = pngSize(file);
  todo.push({ ...f, file, w, h, cellName });
}
if (!todo.length) { log('没有新帧要加（都已存在）。'); process.exit(0); }
log(`新帧 ${todo.length} 张：${todo.map((t) => t.cellName).join('、')}`);

// ---------- 排布：从图集底部往下接 ----------
const curH = Number((testSrc.match(/const ATLAS_HEIGHT = (\d+);/) || [])[1]);
if (!curH) die('测试文件里找不到 ATLAS_HEIGHT');
let x = PAD, y = curH + PAD, rowH = 0;
const placed = [];
for (const t of todo) {
  if (x + t.w + PAD > ATLAS_W) { x = PAD; y += rowH + PAD; rowH = 0; }
  placed.push({ ...t, x, y });
  x += t.w + PAD; rowH = Math.max(rowH, t.h);
}
const newH = Math.ceil((y + rowH + PAD) / 16) * 16;
log(`图集 ${ATLAS_W}×${curH} → ${ATLAS_W}×${newH}`);

// ---------- 合成 ----------
async function compositeSharp() {
  const sharp = (await import('sharp')).default;
  const overlay = [{ input: atlasPath, left: 0, top: 0 }, ...placed.map((p) => ({ input: p.file, left: p.x, top: p.y }))];
  const canvas = sharp({ create: { width: ATLAS_W, height: newH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  const img = canvas.composite(overlay);
  try { return { buf: await img.webp({ quality: 90 }).toBuffer(), webp: true }; }
  catch { return { buf: await img.png().toBuffer(), webp: false }; }
}
function compositePython() {
  const spec = { atlas: atlasPath, w: ATLAS_W, h: newH, items: placed.map((p) => ({ file: p.file, x: p.x, y: p.y })) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'addact-'));
  const specFile = path.join(dir, 'spec.json'), outWebp = path.join(dir, 'out.webp'), outPng = path.join(dir, 'out.png');
  fs.writeFileSync(specFile, JSON.stringify(spec));
  const py = `
import json, sys
from PIL import Image
s = json.load(open(sys.argv[1]))
base = Image.open(s['atlas']).convert('RGBA')
canvas = Image.new('RGBA', (s['w'], s['h']), (0,0,0,0))
canvas.alpha_composite(base, (0,0))
for it in s['items']:
    im = Image.open(it['file']).convert('RGBA')
    canvas.alpha_composite(im, (it['x'], it['y']))
try:
    canvas.save(sys.argv[2], 'WEBP', quality=90, method=6)
    print('webp')
except Exception:
    canvas.save(sys.argv[3], 'PNG')
    print('png')
`;
  const r = spawnSync('python3', ['-c', py, specFile, outWebp, outPng], { encoding: 'utf8' });
  if (r.status !== 0) die('python3+PIL 合成失败：' + (r.stderr || '').slice(0, 400));
  const webp = r.stdout.trim() === 'webp';
  return { buf: fs.readFileSync(webp ? outWebp : outPng), webp };
}
let backend = null, result = null;
try { result = await compositeSharp(); backend = 'sharp'; }
catch { try { result = compositePython(); backend = 'python3+PIL'; } catch (e) { /* fallthrough */ } }
if (!result) die('需要 sharp 或 python3+PIL 之一来合成图集。安装：npm i sharp（在 cast 目录）或 pip install pillow');
log(`合成后端：${backend}，输出格式：${result.webp ? 'webp' : 'png'}`);

// ---------- 写回 ----------
const bak = (p) => { if (!DRY) fs.copyFileSync(p, p + '.bak'); };
if (!DRY) {
  bak(atlasPath); bak(path.join(HD, 'hd-characters.json')); bak(path.join(HD, 'actions.json')); bak(testPath);
  if (result.webp) { fs.writeFileSync(atlasWebp, result.buf); if (fs.existsSync(atlasPng)) fs.unlinkSync(atlasPng); }
  else { fs.writeFileSync(atlasPng, result.buf); if (fs.existsSync(atlasWebp)) fs.unlinkSync(atlasWebp); log('注意：改用了 PNG 图集并移除了 webp（测试允许二选一）'); }
}

// cells / frames / pose / actions
for (const p of placed) {
  const upp = manifest.reference[p.character].unitsPerPixel;
  const hU = +(p.h * upp).toFixed(2);
  data.cells[p.cellName] = [p.x, p.y, p.w, p.h, upp, +((0.5 - p.anchorX) * p.w * upp).toFixed(2), 0, 0, hU, +(hU * 0.53).toFixed(1), +(hU * 0.94).toFixed(1)];
  const frameName = `act_${p.character}_${p.pose}_0`;
  data.frames[frameName] = [p.cellName, 0, 0, 1, 1, 0, 0];
  (data.pose[p.character] ??= []).push(p.pose);
  (actions[p.character] ??= {})[p.pose] = { label: p.label, fps: 8, loop: false, frames: [frameName], fx: null, size: [Math.round(p.w * upp), Math.round(hU)] };
}
const poseCount = Object.values(data.pose).reduce((n, v) => n + v.length, 0);
if (!DRY) {
  fs.writeFileSync(path.join(HD, 'hd-characters.json'), JSON.stringify(data, null, 2) + '\n');
  fs.writeFileSync(path.join(HD, 'actions.json'), JSON.stringify(actions, null, 2) + '\n');
  let t = testSrc
    .replace(/const ATLAS_HEIGHT = \d+;/, `const ATLAS_HEIGHT = ${newH};`)
    .replace(/assert\.equal\(poseCells\.length, \d+\);/, `assert.equal(poseCells.length, ${poseCount});`)
    .replace(/六个角色共 \d+ 个姿势/, `六个角色共 ${poseCount} 个姿势`);
  fs.writeFileSync(testPath, t);
}
log(`新增姿势 ${placed.length} 个，总姿势数 ${poseCount}`);
log(DRY ? '（dry-run，未写盘）' : '已写盘（原文件备份为 .bak）');

// ---------- 验证 ----------
if (!DRY) {
  const r = spawnSync('node', ['--test', 'hd-characters.test.mjs'], { cwd: HD, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = /pass \d+/.test(out) && !/fail [1-9]/.test(out);
  log(pass ? '测试通过 ✓' : '测试未通过，请看下面输出（可用 .bak 回滚）：\n' + out.slice(-2000));
  process.exit(pass ? 0 : 1);
}
