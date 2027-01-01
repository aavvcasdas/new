# 立绘原图（art/raw）

> 来源：按用户要求，从 `aavvcasdas/latest-aiyunying` 分支 `arena/2df170f0-latest-aiyunying`（commit `7d89e33`）拷回本仓。拷回日期：2026-12-29。

## 本目录内容

- `art/raw/{whale,gpt,claude,doubao,gemini}.png`：五位在册角色的全身立绘原图（透明底、正面）。与 `tools/cast/assets/tachie/` 里烘焙用切图同字节（哈希一致），那边是现行烘焙入口，这里是原图存档位。
- `art/tachie/metrics.json`：立绘度量数据，随原图一并拷回。

同批一并拷回的素材表（路径与上游一致）：

- `../头像/portraits.png`、`../变体/variants.png`、`../特效/fx.png`、`../行走/walk.png`、`../道具/props.png`

## 没有拷回的东西

- `kimi` / `qwen` / `zai` 的原图：三位已封存停用（见仓根规则与 `封存/旧人物2026-12-24/`），不恢复。
- `人物/提示词/*.txt`（绿幕提示词）：已整体封存至 `封存/历史文档/提示词/`，与现行生图边界不符，不恢复。
- 上游 `人物/立绘/` 下的 Next 工程骨架、音频与字体：与原图无关的网页工程残留，不拷。
- `public/tachie/` 重复件：与 `art/tachie` 同字节，现行切图已在 `tools/cast/assets/tachie/`。

## 三视图板在哪

不在这里，也不在 `q版/`（`q版/` 只有动作表）：三视图查看用板在 [`../参考/设定图/`](../参考/设定图/README.md)；全量上游存档（含原图切片）在 `封存/参考资料/ai-chan-sheets/`，只作存档不引用。
