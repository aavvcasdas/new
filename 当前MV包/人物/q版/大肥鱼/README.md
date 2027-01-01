# 大肥鱼（骨骼版）· 调用封装说明

> **暂停使用（2026-12-29，用户决定）：本目录先暂时不用。** 大肥鱼现行实现已改为 `人物/代码/治愈表演/` 木偶模块内的新画版（`bigfish`，见该目录 README），本骨骼目录的文件与部件图全部保留、不删，但不要再调用本模块的 `play()` / `动作替换.ts` 的 `bigfishAct`，角色索引也不再登记本目录。需要恢复骨骼版时由用户点名，再把 `人物/角色索引.json` 的 bigfish 改回本目录并删掉本提示。下方为暂停前的模块说明，仅作存档。

大肥鱼（`bigfish`）是本鲸的骨骼版形态：外形逐层取自 Q 版三视图（正 / 侧 / 背拆层），由骨骼代码实时绘制。本目录自 `原模板引擎的 whale 模块/` 整目录移入（2026-12-29 按用户纠正：骨骼版归大肥鱼，本鲸 `whale` 恢复图集版渲染）。本鲸的**默认形象是图集版 `whale`**；本模块是大肥鱼**备选形象**的骨骼实现，仅当用户明确点名大肥鱼/骨骼版、或当场确需骨骼连续动作时才用 `bigfish` 出场；无点名时不要调用本模块，继续用图集版 `whale` 的写法出场。

**封装要点：写法与图集角色完全一致。** 镜头代码里用 `k.actor('bigfish')` 取角色，之后 `act / idle / walk / backWalk / transition / wear / emote` 等方法的签名、动作名、链式习惯与本鲸（图集版）、小克、龙娘等逐字相同——从图集角色改成大肥鱼只需换 id。差别只有两处：贴图来自骨骼部件而非图集帧；多一个骨骼独有的 `play(name, t)`。（以上只说明备选形象的替换方式，出场默认仍是图集版 `whale`。）

## 〇、项目侧直接替换动作（备选形象专用，不要当默认入口）：`动作替换.ts`

本文件夹下另放了项目侧封装文件 **`动作替换.ts`**，拷贝进作品工程（或直接相对引用本路径）即可用，目的就是让项目代码**直接替换动作**，而不是先写个呼吸待机站在那里不动：

```ts
import { bigfishAct } from '.../人物/q版/大肥鱼/动作替换';

const a = k.actor('bigfish');
return ({ t }) => {
  bigfishAct(a, null, t).at(0, 0, 0).size(1.7);      // 缺省：呼吸待机（默认动作）
  bigfishAct(a, 'wave', t).at(0, 0, 0).size(1.7);    // 直接替换成挥手
  bigfishAct(a, 'dance', t, t0).at(0, 0, 0);         // 骨骼独有动作自动走 play()
  return cam;
};
```

路由规则：缺省（`null` / 空 / `'idle'`）走呼吸待机；图集表同名动作走 `act()`；`walk_side / run_side / look / think / laugh / dance` 自动走骨骼 `play(name, 秒数)`。返回值仍是 Actor，`.at().size()` 链式写法不受影响。下面两节是这层封装背后的完整接口，需要更细控制（距离驱动、过渡、叠层）时再看。

## 一、同款写法（直接照抄）

与任意图集角色相同的镜头骨架（写法取自旧样板工程 all_actions/backwalk，样板已删，链式写法照此）：

```ts
build: (k: Kit) => {
  const a = k.actor('bigfish');            // 与 k.actor('whale') 完全同款
  return ({ t }) => {
    a.act('wave', t).at(0, 0, 0).size(1.7).noShadow();   // 派生动作，名字同图集表
    return A;
  };
},
```

```ts
// 背走：位置自算，步态由走过的距离驱动（与图集角色的 backWalkBy 同一约定）
const total = Math.hypot(dx, dz);
return ({ u }) => {
  a.backWalkBy(u * total).at(-1.4 + dx * u, 0, 1.8 + dz * u).size(1.7).noShadow();
  return A;
};
```

选角登记同样照旧：镜头写 `cast: ['bigfish']`。待机、行走、表情贴、道具拿法都与图集角色一致，例如：

```ts
const w = k.actor('bigfish');
return (f) => {
  const { T } = f;
  w.idle(T).at(-1, 0, 0);                                   // 待机（呼吸 + 眨眼）
  if (f.said(2)) w.act('hop', T, f.when(2)).emote('fx_heart', T);  // 第三句说到就开心跳
  return cam;
};
```

## 二、方法总表（签名以被调用工程的 Actor 实现与本模块 live.ts 为准）

除 `play()` 外全部与图集角色共用同名方法；下表只写骨骼版的实际行为。

| 方法 | 签名 | 大肥鱼（骨骼版）行为 |
| --- | --- | --- |
| `act` | `act(name, T, t0 = 0)` | 13 个旧动作（`idle wave point eat hop nod shake bow sway surprise sad spin shiver`），按秒取骨骼姿势；循环回绕、不循环播完定格。与图集版同名同语义 |
| `idle` / `front` | `idle(T)` / `front(T)` | 待机呼吸 + 眨眼；`front` 老写法自动映射到骨骼 idle / blink，老镜头不用改 |
| `set` | `set(key)` | 直接置旧格名；经格名映射（`act_bigfish_*`、`walk_bigfish_*`、`bigfish_idle` 等）转成对应骨骼动作 |
| `transition` | `transition(from, to, progress)` | 骨骼姿势间混合，无双层重影、不回旧像素图；`wear()` 叠层期间禁用（报错，所有角色同规） |
| `walk` / `walkBy` / `walkX` | `walk(T, rate = 1)` / `walkBy(dist, cycle = 1.15)` / `walkX(a, b, p, y, z)` | 侧走映射 `walk_side` 骨骼；`walkBy` 距离驱动脚不打滑，周期与图集版同约定（1.15 × 缩放）；`walkX` 从 a 走到 b，回头自动转身 |
| `backWalk` / `backWalkBy` | `backWalk(ph, amp = 0.65)` / `backWalkBy(dist, cycle = 1.15, amp = 0.65)` | 背走映射 `walk_back` 骨骼（重心摆动 / 落地压扁 / 浮动在骨骼内） |
| `walkAway` / `back` | `walkAway(a, b, p, x, y)` / `back(T)` | 背对镜头走远 / 背向站立呼吸，映射 `walk_back` / `idle_back` |
| `frontWalk` / `frontWalkBy` | `frontWalk(phase, dir, brisk)` / `frontWalkBy(dist, cycle, dir, brisk)` | 正面小步走映射骨骼 `walk`，自带前倾 |
| `wear` | `wear(w)`，w ∈ crown / hood / tophat / bow / tiara / ears / tail | 叠服饰层后底卡回落图集格（`bigfish_*` 复制格），骨骼暂停；去掉叠层恢复骨骼（见第四节） |
| `emote` | `emote(fx, T)` | 头顶表情贴（fx_heart / fx_sweat 等），与全体共用，照常贴在骨骼卡上方 |
| `wind` / `head` / `breath` / `lean` | — | 可照图集写法链式调用、不报错；但骨骼版不吃这套着色器次级运动——头发 / 裙摆 / 鲸尾 / 呆毛由弹簧自动跟随，头与身姿势在动作关键帧里，不要依赖它们给大肥鱼做飘发或歪头 |
| `at` / `size` / `noShadow` | `at(x, y, z)` / `size(s)` / `noShadow()` | 定位三件套，与全体共用；链在动作方法之后，每帧调用 |

其中 `eat`（干饭）骨骼版自带可见的碗与饭量变化（满碗→半碗→空碗在动作内解算）；图集回退路径才用 `prop_bowl` 道具。

## 三、骨骼独有：`play(name, t)`

模板旧动作表里没有的动作（侧走跑、`look / think / laugh / dance`）只能用 `play` 播，`t` 是动作内累计秒数：

```ts
a.play('dance', T);        // 动作内秒数；只由时间决定，跳帧/倒序渲染结果一致
a.play('look', T * 0.5);   // 需要放慢就自己缩放 t
```

- 仅 `bigfish` 可用。非 bigfish 调用或名字不在 `CLIPS` 里直接报错，并列出全部可用动作。
- `CLIPS` 共 22 个动作（定义在 `motion.ts`）：
  - 与 `act()` 同名的 13 个：`idle wave point eat hop nod shake bow sway surprise sad spin shiver`（经 `play` 可精确到任意秒，不受 8fps 帧表限制）；
  - 已被统一接口内部映射的 3 个：`walk walk_back idle_back`（平时用 `walkBy / backWalkBy / back`，不必直呼）；
  - 真正的骨骼独有 6 个：`walk_side run_side look think laugh dance`。
- 循环与定格语义与 `act()` 一致：循环动作按时长回绕；单次动作播完停在保持段继续呼吸，不会定死。
- `_side` 动作默认朝画面右（内部已翻面）；要反向走用 `walkX` / `walkBy`（距离反向自动转身），不要靠 `play` 的秒数倒推。
- 距离驱动的步态优先用统一接口（`walkBy / backWalkBy`），`play('walk_side', t)` 只适合自己拿稳秒数的场合。

## 四、`wear()` 与图集回退（设计如此，不是 bug）

- 链上 `wear(...)` 后，每帧底卡改走图集格（`act_bigfish_*`，与本鲸图集共用同一矩形的复制格）再叠服饰层，骨骼暂停；`begin()` 清掉叠层后恢复骨骼渲染。叠层仍按旧像素格对位，所以戴上服饰后看到的是图集样本鲸的底图。
- 无画布环境或部件图尚未载入时，骨骼拦截自动跳过、回落图集帧出画面，不会因为缺部件而报错或空白。纯逻辑预检（逐帧走镜头逻辑）走的也是这条回落，不影响确定性校验结果。
- 与本鲸（图集版）同框时两者站高锚点一致（脚底为原点、87 单位半高），同一 `size()` 下观察高度相同。

## 五、加载与确定性

- `loadAtlas()` 已顺带预载三张部件图（`front.webp` / `side.webp` / `back.webp`，2048 宽），作品代码不需要额外的 `await`；部件必须先于第一帧就绪，由模板入口统一处理。
- 全部动作都是时间的纯函数：任意跳帧、倒序渲染结果一致（模板预检「顺着走、倒着走结果一致」对骨骼版同样成立）。

## 六、模块文件与加动作

| 文件 | 内容 |
| --- | --- |
| `front.webp` `side.webp` `back.webp` | 三个视角的部件图：头发、刘海、脸、眼白、虹膜、睫毛、嘴、鳍耳、手臂、裙子、鲸尾等 |
| `sprites.ts` | 部件坐标 |
| `rig.ts` | 组装与变形（Canvas 2D）。第一次绘制前要先 `await loadWhale()`（模板的 `loadAtlas()` 已顺带调用） |
| `motion.ts` | 动作库 `CLIPS`。头发 / 裙摆 / 鲸尾 / 呆毛 / 鳍耳由弹簧自动跟随，不用手 K |
| `live.ts` | three.js 贴图层，以及旧格名到新动作的映射 |

加一个动作：在 `motion.ts` 的 `CLIPS` 里加一项，`pose(t)` 只写与站姿不同的量。单次动作写 `hold`，播完会在保持段继续呼吸。侧视部件默认朝左，动作里用 `flip: 1` 朝右。新增动作后，图集角色走 `act()` 不受影响；大肥鱼经 `play()` 或（如名称与旧动作同名）`act()` 播出——同名时记得骨骼版拦截优先，`act()` 会按秒播骨骼版。

素材来源与核权见仓库根 `素材许可与来源.md` 第八节（部件取自公开图库同款「大肥鱼娘三视图设定集」，授权未标注，发布 / 商用前需核权）。

## 七、常见问题

- **`play` 报「没有骨骼动作」**：多半是把 `play` 用在非 bigfish 角色上，或动作名不在上面 22 个里；报错信息会列出全部可用名。
- **戴上 `wear` 后看起来变回图集脸**：设计如此，叠层按旧像素格对位，必须回落复制格（见第四节）。
- **`transition` 报 wear layers 错误**：叠层期间不允许过渡，先去掉 `wear()`。
- **`wind()` 链上没效果**：骨骼版头发走弹簧不走着色器，属预期；要飘发感就用动作本身或等步态自带的前倾与摆动。
