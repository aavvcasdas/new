// 大肥鱼（骨骼版）· 项目侧动作替换封装（拷贝到作品工程里直接用）
//
// 目的：镜头代码不用关心骨骼版与图集版的差别，拿 `k.actor('bigfish')` 后
// 把动作名传进来即可直接替换动作；缺省（null / 空 / 'idle'）就是默认的呼吸待机，
// 不会定死在那里不动，也不用先写一堆 idle 占位再改。
// 定位：大肥鱼是备选形象，默认形象是本鲸图集版 whale。无用户明确点名骨骼版/大肥鱼时不要调用本封装，默认走图集角色的 act()。
//
//   import { bigfishAct } from '.../人物/q版/大肥鱼/动作替换';
//   const a = k.actor('bigfish');
//   return ({ t }) => {
//     bigfishAct(a, null, t).at(0, 0, 0).size(1.7);        // 默认：呼吸待机
//     bigfishAct(a, 'wave', t).at(0, 0, 0).size(1.7);      // 直接换成挥手
//     bigfishAct(a, 'dance', t, t0).at(0, 0, 0);           // 骨骼独有动作，t0 为动作开始秒
//     return cam;
//   };
//
// 路由规则：
//   - null / undefined / '' / 'idle' → idle(T) 呼吸待机（默认动作）
//   - BIGFISH_BONE_ONLY 里的名字     → play(name, T - t0) 骨骼独有动作（按动作内秒数）
//   - 其余名字                       → act(name, T, t0)，与图集角色同名同语义直接替换
// 背走 / 侧走距离驱动不在本封装内：照图集写法用 walkBy / backWalkBy / walkX（见 README）。

/**
 * 镜头侧 Actor 的最小结构（只声明本封装用到的 idle / act / play，且都返回自身便于链式调用）。
 * 原先借用模板引擎的 Actor 类型；模板引擎已删除，这里自带结构声明——
 * 作品工程传入的 Actor 只要有这三个方法即可，链式的 at()/size() 等按调用方自己的 Actor 写。
 */
export interface Actor {
  idle(T: number): Actor;
  act(name: string, T: number, t0?: number): Actor;
  play(name: string, t: number): Actor;
}

/** 与图集 `act()` 同名的 13 个动作（idle 在本封装里走默认呼吸待机）。 */
export const BIGFISH_ACTS = [
  'idle', 'wave', 'point', 'eat', 'hop', 'nod', 'shake', 'bow', 'sway', 'surprise', 'sad', 'spin', 'shiver',
] as const;

/** 模板旧动作表里没有、只能走骨骼 `play()` 的动作。 */
export const BIGFISH_BONE_ONLY = [
  'walk_side', 'run_side', 'look', 'think', 'laugh', 'dance',
] as const;

const BONE_ONLY: readonly string[] = BIGFISH_BONE_ONLY;

/**
 * 直接替换大肥鱼当前动作。缺省呼吸待机；传动作名即换动作，不必改引擎或先占位。
 * 返回值仍是 Actor 本身，`.at().size().noShadow()` 等链式写法照常跟在后面。
 */
export function bigfishAct(a: Actor, name: string | null | undefined, T: number, t0 = 0): Actor {
  if (!name || name === 'idle') return a.idle(T);
  if (BONE_ONLY.includes(name)) return a.play(name, Math.max(0, T - t0));
  return a.act(name, T, t0);
}

/** 骨骼独有动作直呼：t 为动作内秒数（仅 bigfish 可用，非 bigfish 会报错并列出可用动作）。 */
export function bigfishPlay(a: Actor, name: string, t: number): Actor {
  return a.play(name, t);
}
