# 大肥鱼新画图包（原图）

2026-12-29 按用户要求放入 `人物/q版/` 下，**直接替换**旧骨骼版大肥鱼目录（旧 `front/side/back.webp` 部件与 rig 代码已删除，在 git 历史 c50fe98 及之前，不要再调用旧 `play()` / `bigfishAct`）。

- 26 张 PNG：14 张姿势（idle、smile、sway、eat、wave、hug、surprise、sad、bounce、sing、offer、bow、moved、back）+ 小跳三帧 hop_1..3 + 流泪五帧 cry_1..5 + 眨眼四帧 blink_1..4。
- 来源：`走路和肥鱼.zip` 内 `public/chars/bigfish/`；600×580，脚底锚点 (300,560)（sway/eat/hug/surprise/bounce/back 六张是紧裁图，锚点见 `../治愈表演模块/生成蒙皮.py` 的 ANCHORS）。
- 逐帧顺序真值：走路包 `bigfish.meta.json`（数值已固化进生成脚本与 `../治愈表演模块/rig.json`）。
- 进模块的形态：`../治愈表演模块/` 木偶模块内的 `bigfish`（`assets/bigfish_*.webp` + rig），动作十余个（idle…walk/walk_side/run_side 等），见模块 README。侧边走六帧在本级 `../走路原图/bigfish/`。
- 启用口径不变：大肥鱼是备选形象，仅用户点名时启用，不要默认选。
