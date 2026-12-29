# 大肥鱼 · 骨骼人物

外形逐层取自 Q 版三视图（正 / 侧 / 背），静止时就是参考图本身。没有用生图模型重画，只做了高清放大、拆层和遮挡处补色。本目录自 `通用模板/engine/whale/` 整目录移入（2026-12-29 按用户纠正：骨骼版归大肥鱼、本鲸恢复图集版）。

| 文件 | 内容 |
| --- | --- |
| `front.webp` `side.webp` `back.webp` | 三个视角的部件图：头发、刘海、脸、眼白、虹膜、睫毛、嘴、鳍耳、手臂、裙子、鲸尾等 |
| `sprites.ts` | 部件坐标 |
| `rig.ts` | 组装与变形。只依赖 Canvas 2D。第一次绘制前要先 `await loadWhale()` |
| `motion.ts` | 动作库 `CLIPS`。头发 / 裙摆 / 鲸尾 / 呆毛 / 鳍耳由弹簧自动跟随，不用手 K |
| `live.ts` | three.js 贴图层，以及旧格名到新动作的对照 |

## 模板里怎么用

旧写法全部照旧：`k.actor('bigfish').act('wave', T)`、`idle(T)`、`walkBy(d)`、`backWalk(ph)`、`transition(a, b, p)`。`loadAtlas()` 已顺带预载部件图。
新动作用 `bigfish.play('dance', t)`，`t` 是动作内秒数（仅 bigfish 可用）。

可用动作：idle wave point eat hop nod shake bow sway surprise sad spin shiver walk walk_back idle_back walk_side run_side look think laugh dance

## 加一个动作

在 `CLIPS` 里加一项，`pose(t)` 只写与站姿不同的量。单次动作写 `hold`，播完会在保持段继续呼吸，不会定死。
侧视默认朝左，`flip: 1` 朝右。

## 仍走旧素材的地方

- `wear()` 服饰叠层按旧像素格对位，戴上后仍显示图集样本鲸（bigfish_* 复制格）。
- `p_whale_*` 头像格未改。
- 本鲸（whale）及其他角色未改：whale 现走图集版渲染（高清帧优先、像素回退），骨骼动作只属于大肥鱼。

来源见 `素材许可与来源.md` 第八节。
