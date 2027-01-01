#!/usr/bin/env python3
"""由 原图/ 重新生成侧边走六帧与大肥鱼的姿势图和蒙皮（2026-12-29 安装记录）。

输入：同级 ../走路原图/<角色>/*.png 与 ../大肥鱼原图/*.png（走路包原图，600x580、脚底锚点 (300,560)；
大肥鱼 sway/eat/hug/surprise/bounce/back 六张是紧裁图，锚点在 ANCHORS 里）。
供体（donor）：`补丁原始rig.json`（补丁.zip 内的原始 rig.json，原样保存）里
的对应姿势条目，权重与锚点按归一化坐标重采样到新图的网格；三角形位图 T
按新图 alpha 覆盖重算。供体固定用原始条目，所以重跑结果不变。
输出：assets/*.webp（逻辑尺寸 2 倍）+ 合并回 rig.json。

用法：在本目录执行  python3 生成蒙皮.py
依赖：Pillow。
"""
import base64
import json
import math
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
RIG_PATH = os.path.join(HERE, 'rig.json')
ASSETS_DIR = os.path.join(HERE, 'assets')
WALK_DIR = os.path.join(HERE, '..', '走路原图')
BF_DIR = os.path.join(HERE, '..', '大肥鱼原图')

ANCHORS = {  # 大肥鱼紧裁姿势图相对左上角的脚底锚点（走路包 rig-data.json）
    'sway': (196, 499), 'eat': (187, 499), 'hug': (196, 501),
    'surprise': (195, 492), 'bounce': (194, 495), 'back': (172, 493),
}
CELL = 14
TARGET_H = 490.0

rig = json.load(open(RIG_PATH, encoding='utf-8'))
DONOR_PATH = os.path.join(HERE, '补丁原始rig.json')
donor_rig = json.load(open(DONOR_PATH, encoding='utf-8')) if os.path.exists(DONOR_PATH) else rig


def sample_W(dg, xs_n, ys_n):
    raw = base64.b64decode(dg['W'])
    n = dg['c'] * dg['r']
    chans = [raw[ch * n:(ch + 1) * n] for ch in range(12)]
    c, r = dg['c'], dg['r']
    out = [bytearray() for _ in range(12)]
    for xn, yn in zip(xs_n, ys_n):
        gx = min(1.0, max(0.0, xn)) * (c - 1)
        gy = min(1.0, max(0.0, yn)) * (r - 1)
        x0, y0 = int(gx), int(gy)
        x1, y1 = min(x0 + 1, c - 1), min(y0 + 1, r - 1)
        fx, fy = gx - x0, gy - y0
        i00, i10, i01, i11 = y0 * c + x0, y0 * c + x1, y1 * c + x0, y1 * c + x1
        for ch in range(12):
            row = chans[ch]
            top = row[i00] * (1 - fx) + row[i10] * fx
            bot = row[i01] * (1 - fx) + row[i11] * fx
            out[ch].append(max(0, min(255, round(top * (1 - fy) + bot * fy))))
    return [bytes(b) for b in out]


def pack_T(mask_rows):
    bits = [b for row in mask_rows for b in row]
    out = bytearray((len(bits) + 7) // 8)
    for q, on in enumerate(bits):
        if on:
            out[q >> 3] |= 1 << (7 - (q & 7))
    return base64.b64encode(bytes(out)).decode()


def convert(src_path, donor_key, out_name, anchor=(300.0, 560.0), side=False, back=False):
    dg = donor_rig[donor_key]
    im = Image.open(src_path).convert('RGBA')
    alpha = im.getchannel('A')
    bbox = alpha.getbbox()
    pad = 6
    left, top = max(0, bbox[0] - pad), max(0, bbox[1] - pad)
    right = min(im.width, bbox[2] + pad)
    bottom = min(im.height, bbox[3] + pad)
    k = TARGET_H / (bottom - top)
    w, h = (right - left) * k, (bottom - top) * k
    ax, ay = (anchor[0] - left) * k, (anchor[1] - top) * k
    crop = im.crop((left, top, right, bottom)).resize(
        (max(1, round(w * 2)), max(1, round(h * 2))), Image.LANCZOS)
    crop.save(os.path.join(ASSETS_DIR, out_name + '.webp'), quality=90, method=6)

    c = math.ceil(w / CELL) + 1
    r = math.ceil(h / CELL) + 1
    xs_n, ys_n = [], []
    for j in range(r):
        for i in range(c):
            xs_n.append(min(i * CELL, w) / w)
            ys_n.append(min(j * CELL, h) / h)
    Wnew = sample_W(dg, xs_n, ys_n)

    la = alpha.crop((left, top, right, bottom)).resize(
        (max(1, round(w)), max(1, round(h))), Image.BOX)
    lw, lh = la.size
    ldata = la.tobytes()
    mask = []
    for j in range(r - 1):
        row = []
        y0, y1 = min(lh, j * CELL), min(lh, (j + 1) * CELL)
        for i in range(c - 1):
            x0, x1 = min(lw, i * CELL), min(lw, (i + 1) * CELL)
            ink = any(max(ldata[yy * lw + x0:yy * lw + x1], default=0) > 20
                      for yy in range(y0, y1))
            row.append(ink)
        mask.append(row)

    def sx(v):
        return v / dg['w'] * w

    def sy(v):
        return v / dg['h'] * h

    def sp(p):
        return [round(sx(p[0]), 1), round(sy(p[1]), 1)]

    entry = {'w': round(w, 1), 'h': round(h, 1), 'ax': round(ax, 1), 'ay': round(ay, 1),
             'c': c, 'r': r, 'nk': sp(dg['nk']), 'wy': round(sy(dg['wy']), 1),
             'hy': round(sy(dg['hy']), 1), 'by': round(sy(dg['by']), 1), 'hc': sp(dg['hc'])}
    for key in ('el', 'er', 'ex', 'ah', 'tl', 'aL', 'aR', 'rb', 'hs'):
        if key in dg:
            entry[key] = sp(dg[key])
    if side or dg.get('side'):
        entry['side'] = 1
    if back or dg.get('back'):
        entry['back'] = 1
    entry['T'] = pack_T(mask)
    entry['W'] = base64.b64encode(b''.join(Wnew)).decode()
    print(f"{out_name:22s} donor={donor_key:14s} logical {w:.0f}x{h:.0f} grid {c}x{r}")
    return entry


def main():
    new = {}
    for i in range(6):
        new[f'fish_sw{i}'] = convert(os.path.join(WALK_DIR, 'whale', f'walk_{i + 1}.png'),
                                     f'fish_sw{i}', f'fish_sw{i}', side=True)
    cl_donors = ['claude_walk0', 'claude_walk1', 'claude_walk2',
                 'claude_walk1', 'claude_walk0', 'claude_walk1']
    for i in range(6):
        new[f'claude_sw{i}'] = convert(os.path.join(WALK_DIR, 'claude', f'walk_{i + 1}.png'),
                                       cl_donors[i], f'claude_sw{i}', side=True)
    pose_donors = {'idle': 'fish_idle', 'smile': 'fish_calm', 'sway': 'fish_hum', 'eat': 'fish_eat',
                   'wave': 'fish_wave', 'hug': 'fish_hug', 'surprise': 'fish_shock', 'sad': 'fish_cry',
                   'bounce': 'fish_jump', 'sing': 'fish_sing', 'offer': 'fish_offer', 'bow': 'fish_bow',
                   'moved': 'fish_calm', 'back': 'fish_back'}
    for pose, donor in pose_donors.items():
        anchor = ANCHORS.get(pose, (300.0, 560.0))
        new[f'bigfish_{pose}'] = convert(os.path.join(BF_DIR, f'{pose}.png'),
                                         donor, f'bigfish_{pose}', anchor=anchor, back=(pose == 'back'))
    for i in range(6):
        new[f'bigfish_sw{i}'] = convert(os.path.join(WALK_DIR, 'bigfish', f'walk_{i + 1}.png'),
                                        f'fish_sw{i}', f'bigfish_sw{i}', side=True)
    for i, donor in enumerate(['fish_idle', 'fish_jump', 'fish_idle']):
        new[f'bigfish_hop{i}'] = convert(os.path.join(BF_DIR, f'hop_{i + 1}.png'),
                                         donor, f'bigfish_hop{i}')
    for i in range(5):
        new[f'bigfish_cry{i}'] = convert(os.path.join(BF_DIR, f'cry_{i + 1}.png'),
                                         'fish_cry', f'bigfish_cry{i}')
    for i in range(4):
        new[f'bigfish_blink{i}'] = convert(os.path.join(BF_DIR, f'blink_{i + 1}.png'),
                                           'fish_idle', f'bigfish_blink{i}')
    rig.update(new)
    with open(RIG_PATH, 'w', encoding='utf-8') as f:
        json.dump(rig, f, ensure_ascii=False, separators=(',', ':'))
    print('rig arts:', len(rig))


if __name__ == '__main__':
    main()
