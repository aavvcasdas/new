# 当前MV包（MV 制作主工程）

大重构后本包就是仓库里唯一在跑的工程：模板引擎代码、全部人物（Q版图集 + 高清补丁 + 旧图集）、
生成管线、文档与工具都在这里，目录结构自洽。仓库根只保留本包与参考资料（`设定/`、
`封存/参考资料/项目调研/`、`封存/`、`番外MV/` 历史快照，均只读参考）。

## 包含什么（240 个文件，约 119M）

| 路径 | 内容 |
|---|---|
| `package.json`、`tsconfig*.json` | 根配置与命令脚本（`atlas`、`actions`、测试、类型检查等） |
| `tools/cast/assets/` | `cast_atlas.png/.json`（像素总图集，本鲸等在册角色）、`cast_actions.json`（派生动作表）、`tachie/` 立绘与锚点、字体（原在模板引擎 assets 内，模板删除后迁至此处） |
| `tools/cast/` | 图集与动作烘焙管线（`bake_atlas.mjs`、`source/bake_actions.mjs`、`source/*.js` 像素与动作数据；`hd-characters/` 为 Q 版高清重建数据） |
| 模板引擎 / 样板 / 预览台 / CLI | 已删除（原 `通用模板/` 整目录于 2026-12-29 删除）——仓库不再提供模板与脚手架，每支工程的引擎与写法自理；`番外MV/` 单独存放的历史工程，只读不调用（细则见其 `AGENTS.md`） |
| `人物/q版/` | Q版全量图集：whale、gpt、claude、gemini、doubao、`本鲸扮小克`、grok、笨鱼（含 `_px` 与来源说明）；旧大肥鱼骨骼版部件图与代码在 `大肥鱼/` 子目录（2026-12-29 起暂停使用，文件保留） |
| `人物/q版/治愈表演模块/` | 2026-12-29 安装的补丁 v2 木偶模块（本鲸/小克/大肥鱼新画姿势 + WebGL2 蒙皮渲染）：本鲸补丁原生八帧、小克补丁原生三帧侧走、大肥鱼走路包六帧侧走；`puppet.ts`/`acts.ts`/`rig.json`/`assets/`，原图与生成脚本在同目录 |
| `人物/index.json`、`atlas.png`、`角色索引.json`、`README.md`、`高清素材包说明.md` | Q版帧索引（sheet/atlas 矩形与 actions）、像素母图、角色名册 |
| `设定/`（含 `动作库.md`、`立绘.md`、`人物/*.md` 全部人物设定） | 人设与动作设计文档 |
| `docs/` | 制作入口等文档（`docs/mv/制作入口.md` 等） |
| 根文档 | `AGENTS.md`、`README.md`、`人物动作替换.md`、`媒体说明.md`、`素材许可与来源.md` |
| `tools/`、`assets.manifest.json` | 工具脚本（Q版重建、清单校验、MV上下文、QA 等）与资产版本清单 |

在册人物（动作调用）：本鲸 `whale`（新片默认治愈表演新画版，图集版保留旧工程）、龙娘 `gpt`（图集版）、小克 `claude`（新片默认治愈表演新画版，图集版保留旧工程）、哈吉米 `gemini`（图集版）、
豆包 `doubao`（无高清补丁帧，走旧图集）、大肥鱼 `bigfish`（治愈表演木偶版，模块在 `人物/q版/治愈表演模块/`；旧骨骼版暂停）、本鲸扮小克 `fishcopy`。封存的 Kimi/千问/狐狸设定文档在 `设定/人物/`，不参与调用。

## 调用逻辑（整体）

1. 镜头代码调用 `whale.act('wave', T)` 这类方法（`engine/actors.ts`）；
2. 按动作表 `ACTIONS[角色][动作]` 的 `fps/loop` 把相对时间换算为帧名
   （如 `act_whale_wave_0…7`），循环动作回绕、once 动作定格，查不到直接报错；
3. 绘制优先高清补丁：`hdFrameTexture()` → `drawFrame()` 以脚底为锚套用帧参数
   （位移/缩放/旋转/翻转）从补丁图集离屏绘制并缓存为纹理；
   图集里没有该帧时才裁旧图集 `cast_atlas` 的矩形；
4. Q版图集是同一套帧离线烘焙（原生分辨率以脚底锚点极值定格尺寸）的整表快照，
   与实时绘制帧名/行列一一对应。生成管线：`cast/source/bake_actions.mjs` 派生动作表，
   `cast/bake_atlas.mjs` 烘焙旧图集，`tools/rebuild_qban_hd.mjs` 烘焙 Q版表。

例子：本鲸 wave 在 0.125 秒时，8fps 得帧号 1 → `act_whale_wave_1`
→ 姿势格 `whale.wave` + `scale(0.9956,1.008)`、`rotation=0.022` → 离屏绘制上屏。

## 怎么用这包

```bash
cd 当前MV包
npm ci                              # 装依赖（node_modules 需要自己生成）
npm run mv:context                  # 只读打印候选角色与素材路径（可选）
npm test                            # 测试
```

注意：`package.json` 里 `film/new/preview` 是历史模板入口的拦截桩（运行只会提示已删除）；`atlas/actions/test/typecheck` 等维护命令在本包内自洽。历史成片工程在 `番外MV/` 单独存放，只读不调用，不在现行工作流内。

## 未包含（仍在原项目，需要时回原处取）

- `tools/cast/source/*_redraw_refs/`：五位角色的重绘参考图（约 65M），
  运行时与 `bake_actions` 不读取，仅人工重绘阶段参考；
- `番外MV/` 各部成片工程、`素材/` 音视频、根目录用户上传文件；
- `node_modules/`（`npm ci` 生成）、`hd-studio/`（本地未跟踪目录）。
