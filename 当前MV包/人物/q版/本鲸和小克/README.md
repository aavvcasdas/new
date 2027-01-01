# 治愈表演 · 本鲸 / 小克 / 大肥鱼

按新定妆图重画、重绑的 Q 版人物和慢动作引擎。无第三方运行时依赖，渲染用 WebGL2。

2026-12-29 安装仓库根的 `补丁.zip`（补丁 v2）时做了两处改动，其余按补丁原样；同日用户又决定 whale/claude 侧边走改回补丁原生帧（见下「侧边走补充」），现行状态如下：

1. **侧边走**：本鲸 `walk_side/run_side` 用补丁原生八帧 `fish_sw0..7`、小克 `walk_side` 用补丁原生三帧 `claude_walk0..2` 往返（2026-12-29 用户要求回退）；**大肥鱼** `walk_side/run_side` 用走路包 `walk_1..6` 六帧（裁透明边、等比转成 webp 并生成蒙皮：逻辑高 490、脚底锚点按原图），原图在同级 `../大肥鱼原图/` 的 `walk_1..6.png`。
2. **加入大肥鱼 `bigfish`**：补丁原包不含大肥鱼；本模块的大肥鱼姿势与逐帧动作（走路六帧、小跳三帧、流泪五帧、眨眼四帧）全部取自 `走路和肥鱼.zip` 的 `public/chars/bigfish/`，蒙皮按归一化坐标从补丁本鲸对应姿势重采样生成，动作参数曲线照本鲸版。

旧的骨骼版大肥鱼（原 `人物/q版/大肥鱼/` 骨骼目录：front/side/back.webp 与 rig 代码）已按用户要求删除替换（在 git 历史里，c50fe98 及之前），不要再调用它的 `play()` / `动作替换.ts`；原路径现为 `人物/q版/大肥鱼原图/`（新画大肥鱼图包，见下「原图分工」）。注：whale/claude 曾按上条 1 改用走路包六帧（`fish_sw0..5`/`claude_sw0..5`），2026-12-29 用户决定取消该做法、改回补丁原生帧，bigfish 六帧原图已于 2026-12-29 并入同级 `../大肥鱼原图/`，原 `走路原图/` 文件夹已删除（whale/claude 两套原图在 git 历史 42e3f51）。

## 原图分工

- 大肥鱼原图在同级 `../大肥鱼原图/*.png`（32 张：姿势 14 + 小跳 3 + 流泪 5 + 眨眼 4 + 走路包侧走六帧 walk_1..6）。本模块 `assets/` 的 bigfish 姿势图由这些原图经蒙皮生成（生成脚本 `生成蒙皮.py` 已按新位置改好路径，挂载位置重跑不迁移）。原 `../走路原图/` 文件夹（whale/claude/bigfish 三套走路六帧）已于 2026-12-29 注销：whale/claude 改回补丁原生侧走后两套原图已删除（在 git 历史 42e3f51），bigfish 六帧并入 `../大肥鱼原图/`。
- 顺序/锚点真值：走路包 `bigfish.meta.json`（大肥鱼逐帧顺序）与 `walk_cycles`（六帧走路循环顺序），数值已固化进 `生成蒙皮.py` 与 `rig.json`。

## 接入

```ts
import { PuppetRenderer, perform, actAt, artUrl } from './治愈表演'; // 按工程实际相对路径引用

const R = new PuppetRenderer(1280, 720);
await R.load(['fish_idle', 'claude_idle', 'bigfish_idle'], artUrl); // 或自己给 (art) => 图片地址

// 整段演出：cues 是动作时间轴
const frame = perform('whale', [
  { t: 0, act: 'idle' },
  { t: 4, act: 'gaze' },
  { t: 9, act: 'sing' },
], T);
R.clear();
R.draw(frame, 640, 660, 1); // x、y 是脚底画布坐标，最后一个参数是每角色单位像素
```

`artUrl` 不在本模块内：姿势地址由使用工程自己给（例如 Vite 的 `import.meta.glob('./assets/*.webp', { query: '?url' })`，或把 `assets/` 当静态目录发）。three.js 工程可以把渲染器画布离屏后当 `CanvasTexture` 用。

角色 id：`whale` 本鲸（姿势名 `fish_*`）、`claude` 小克（`claude_*`）、`bigfish` 大肥鱼（`bigfish_*`）。

## 动作

- 本鲸 `whale`：`idle hum sing wave point eat hop nod shake bow sway surprise sad spin shiver hug sleep think laugh gaze twirl yawn glow dance look walk walk_back walk_side run_side idle_back`
- 小克 `claude`：`idle hum curtsy read think jump cry agree lookaround petri shake tilt nod sad hop tea sleep wave sway spin walk walk_side walk_back idle_back`
- 大肥鱼 `bigfish`：`idle hum smile sing wave point eat hop bounce blink cry sad bow nod shake think tilt look lookaround moved laugh hug shiver sway dance spin walk walk_side run_side walk_back idle_back`

动作是时间的纯函数：跳帧、倒放、逐帧导出结果一致。循环动作首尾相接；单次动作进入后停在保持段继续呼吸。

侧边走补充（2026-12-29 现行）：本鲸 `walk_side` 是补丁原生八帧循环（一轮 1.6 秒）、`run_side` 同一套八帧加快播（0.96 秒一轮）；小克 `walk_side` 是补丁原生三帧往返（走-走-停-走，一轮 1.68 秒，含眨眼），无 `run_side`；大肥鱼 `walk_side` 是走路包六帧循环（1.6 秒）、`run_side` 同一套六帧加快播（0.96 秒一轮）。脚步按时间均匀切帧，位移由使用方按步速对齐；走路包原版的距离驱动走路（`softrig` 的 `walkAct`/`walkTo`）**没有**装进来，需要脚不打滑的距离驱动时回 `原图/` 对照走路包的做法另接。

## 按补丁的口径（本次保留）

1. 不再用程序在原画上叠加眨眼 / 嘴型：`puppet.ts` 里眼睛着色器已关（`uN=0`）、嘴型不做网格拉扯。原画本身已有眼线和闭眼表情，叠加会出现双层眼线；闭眼请用 `hum / sleep / laugh / eat` 等自带闭眼的姿势。大肥鱼的 `blink` 动作是走路包逐帧手绘帧（`bigfish_blink0..3`），不是程序叠加，可以用。
2. 本鲸的 `walk_back` 仍是补丁的八帧背面走（`fish_bw0..7`）；小克与大肥鱼的 `walk_back` 是背面姿势配正面步态参数。转身动作 `spin` 里补丁原有的侧面/背面过渡帧（`fish_walk1`、`claude_walk1`）保留原样。
3. 本鲸 `walk`（正面小步走）是参数步态不是帧动画，照补丁。

## 排动作

- 一个动作至少给 3 秒，治愈片常用 4–8 秒换一次。
- 换动作放在句尾或呼吸处，不要卡在每一拍。
- 同框两人错开 0.5 秒以上再换动作。
- `hop / spin / surprise` 是重音，一支片子用一两次。

## 文件

| 文件 | 内容 |
| --- | --- |
| `assets/*.webp` | 90 张透明姿势图（本鲸 patch 原图＋补丁原生侧走八帧、小克补丁原生侧走三帧、大肥鱼 32），约 980 px 高 |
| `rig.json` | 脚底锚点、网格、12 路蒙皮权重（补丁原生 58 条 + 本次生成大肥鱼 32 条） |
| `puppet.ts` | WebGL2 网格渲染器 |
| `acts.ts` | 动作库、时间轴、弹簧跟随（含 `bigfishActs`） |
| `../大肥鱼原图/` | 生成大肥鱼姿势与六帧侧走用的原图 PNG（walk_1..6.png 为走路包六帧侧走，见上「原图分工」） |
| `补丁原始rig.json` | 补丁.zip 内的原始 rig.json（供体条目来源，重跑 `生成蒙皮.py` 时固定用它） |
| `生成蒙皮.py` | 由 `原图/` 重新生成大肥鱼姿势图及蒙皮的脚本（Pillow，见文件头说明；whale/claude 侧走为补丁原生帧，不由本脚本生成） |

## 与仓库其他角色系统的关系

- 这是与像素图集（`tools/cast/`、`人物/atlas.png`）、笨鱼代码并存的另一套渲染；**新片默认走本模块**（2026-12-29 用户定案）：新建 MV 时本鲸/小克默认用 `whale`/`claude` 新画版，`bigfish` 仍是备选、点名才出场。图集版保留供旧工程（旧工程不迁移），未迁移角色（龙娘/哈吉米/豆包/本鲸扮小克）仍走图集。细则见根 `AGENTS.md` 与包内 `AGENTS.md` 角色节。
- 出处与许可：补丁与走路包是用户 2026-12-29 提供的交付包，角色图为按新定妆图重画的 AI 生成图，许可未核，见包内 `素材许可与来源.md` 新增行。
