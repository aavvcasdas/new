# 旧人物封存（2026-12-24）

用户决定：**只留本鲸和豆包的旧有在册线，并加上本轮按新三视图重画的龙娘 / 小克 / 哈吉米；
其余未重画的旧造型角色全部封存、不再使用。** 本次执行范围经用户确认：

- 封存停用：**Kimi（kimi）**、**千问（qwen）**、**狐狸（zai，智谱）** 三位的旧造型。
- 在册五位：whale 本鲸、gpt 龙娘、claude 小克、doubao 豆包、gemini 哈吉米。

## 封存做了什么（代码层下架，源数据未删）

| 层面 | 变更 |
|---|---|
| 烘焙名册 | `通用模板/cast/source/bake_actions.mjs` 移出三人的 CHARS / ROSTER / PROPS_OF（LIB 里仅供三位使用的动作定义保留，未删） |
| 图集 | `cast_atlas.json` 删除三人全部 217 格（基础格、行走、头像、`act_*`），图集从 682 格变为 **465 格**（坐标未重排，在册角色格子位置不变；高度仍 2048×3126），`cast_atlas.png` 已重烘，镜像与 `assets.manifest.json` 已同步 |
| 派生动作 | `cast_actions.json` / `actions_data.js` 只剩五位（共 50 个动作）；`walk:check` 不再检查三人的行走帧 |
| 引擎类型 | `actors.ts` 的 `CharId`、`tachie.ts` 的 `TachieId`、`project.ts` 的名牌/头像表、`tachie-assets.ts` 的立绘注册、`来源/report.ts` 的 CAST 表均移除三人 |
| 角色索引 | `人物/角色索引.json` 移除三人条目（候选从 11 位变为 8 位） |
| 派生表 | `人物/q版/kimi.png`、`qwen.png`、`zai.png` 移入本目录 `q版旧表/`；`行走/walk.png`、`头像/portraits.png`、`变体/variants.png` 已重建为只含在册五位 |
| 测试 | `cast.test.mjs` 格计数 682→465、第三演员改为在册的 gemini；`tachie-layers.test.mjs` 在册立绘数 8→5；`mv-context.test.mjs` 索引数 11→8 |

## 明确保留未动（封存档案，不是删除）

- 源像素数据：三人仍在 `cast/source/sprites_data.js` 与 `walk_cycle_data.js` 中（封存存储，恢复时可直接重烘）。
- 立绘文件：`人物/立绘/` 下三人的 raw/tachie/public、`tachie_anchors.json` 中的锚点条目均在原位保留（引擎已不再注册引用；`人物/立绘/src/mv/` 子系统自己的 CastId 未动，其数据完整性仍可查）。
- 人设页：`设定/人物/Kimi.md`、`千问.md`、`狐狸.md` 保留，页首已加封存横幅。
- 三人专属道具格（prop_scroll / prop_fan / prop_abacus / prop_eyemask）仍由 THINGS 正常烘焙保留在图集中（通用道具，不随角色下架）。
- 历史作品 `番外MV/` 与 `交付/` 快照一律未改：旧片里出现三位的工程使用各自目录里的图集副本。

## 如何恢复某位角色

1. 把该角色加回 `bake_actions.mjs` 的 CHARS / ROSTER / PROPS_OF；
2. 把其格子（基础格、`p_*` 头像、`walk_*`）加回 `cast_atlas.json`（坐标可参考 git 历史或 `q版旧表/` 的旧动作表反推），跑 `npm run actions && npm run atlas`；
3. 把 `q版旧表/<id>.png` 移回 `人物/q版/`，跑 `python3 tools/split_cast.py --write` 重建派生表并同步图集镜像与清单；
4. 引擎侧把 `CharId`/`TachieId`、CAST_SETS、名牌/头像表、立绘注册与 `来源/report.ts` 的行加回；
5. `人物/角色索引.json` 加回条目，并把本目录对应旧表移走；
6. 更新 `cast.test.mjs` 的格计数与相关断言，跑 `npm test` 确认全绿。

## 告知记录

本封存决定已同步写入：`AGENTS.md`「角色封存（2026-12-24，用户决定）」、`通用模板/README.md` 角色表注记、三位的人设页横幅、`人物/README.md` 人数表述。

## 补全记录（2026-12-29）：q版旧表以 2df 分支全量替换补齐

上一版封存不完整：`q版旧表/` 只存了停用的 kimi / qwen / zai 三张；
claude / gemini / gpt / whale 四位在重画高清版时，旧版小图被现行
`当前MV包/人物/q版/` 的高清大图覆盖，在 `arena/891cd656-latest-aiyunying`
分支里没有留档，只能从旧分支追溯。

2026-12-29 按用户指令复核分支 `arena/2df170f0-latest-aiyunying`
（提交 `7d89e33ee7efc1de0df504316b729b4cc658c881`）的 `人物/q版/`，
并将其**全部 14 件人物动作表替换进本目录 `q版旧表/`**（逐文件字节对比，
SHA-256 全等后才落盘）。此前三张与来源完全相同，替换为无变化覆盖；
其余 11 件为补入。本目录现共 14 件、4,230,318 字节：

| 文件 | 类别 | 说明 |
|---|---|---|
| `kimi.png`、`qwen.png`、`zai.png` | A 停用仅存封存 | 2026-12-24 封存停用三位；现行工程已无此三张，与来源哈希一致 |
| `claude.png`（358,367 B）、`gemini.png`（255,656 B）、`gpt.png`（687,542 B）、`whale.png`（380,281 B） | B 旧版仅此保留 | 现行版已是高清重画（12.6 MB / 14.5 MB / 30.2 MB / 15.1 MB），旧版小图仅本目录留存 |
| `doubao.png`、`grok.png`、`grok.assets.manifest.json`、`grok_来源.md`、`笨鱼.png`、`笨鱼_px.png`、`笨鱼_来源.md` | C 与现行完全相同 | 与 `当前MV包/人物/q版/` 同哈希，为完整性一并封存副本，不表示停用 |

未动：现行 `当前MV包/人物/q版/`（含仅 891 分支有的高清版
`本鲸扮小克.png`，2df 来源无此件）一字未改；`封存/番外跳舞/` 两段 GIF
与 2df 分支 `人物/番外跳舞/` 逐字节相同，继续只存档、不绑定动作。
恢复停用角色时仍按上文「如何恢复」第 2–3 步取本表对应文件；恢复
B 类四位旧版则需以本表文件覆盖现行高清表并重跑重建管线，不要直接
混用两代尺寸。
