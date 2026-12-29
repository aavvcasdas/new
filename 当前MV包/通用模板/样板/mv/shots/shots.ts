// 空白骨架：只演示镜头的接口契约（build 搭景一次 + 返回逐帧函数给机位），没有任何示例场景、剧情、运镜或表演。
// 搭什么景、机位怎么走、角色怎么演，全部由每部作品自己写：
//   · 角色与动作清单：通用模板/样板/all_actions、人物动作替换.md
//   · 排镜（第几句歌词切哪个镜头）写在 project.tsx 的 planShots
// 逐帧函数只许读参数里的时间（u / T / bt / line …），不许用 Math.random、Date.now 或自己累加变量——任意跳帧都要画得出同一帧。
import { cam, type Kit, type ShotDef } from '@tpl/core';
import { disc } from '@tpl/kit';

export const SHOTS: ShotDef[] = [
  {
    id: 'L1', look: 'day', title: '占位镜头', cast: [],
    note: '空白骨架：一块平地 + 固定机位，刻意不放任何示例内容。镜头全部自己写。',
    build: (k: Kit) => {
      k.add(disc(300, 0x8a9188));
      return () => cam([0, 1.5, 9], [0, 1.1, 0], 40);
    },
  },
];
