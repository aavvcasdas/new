// 口播（day）/ MV 工程脚手架（被 cli/new.mjs 与 tests/cli.test.mjs 共用）。
// 仓库里不存放任何口播/MV 样板工程：新开作品由这里现场生成一套空白骨架——
// 只有工程契约（film.json / project.tsx / 占位台词或歌词 / 卡点）和一个无内容的占位镜头，
// 没有示例场景、剧情或运镜，镜头全部由每部作品自己写。
import crypto from 'node:crypto';

const SRT = `1
00:00:04,000 --> 00:00:07,200
这是第一句示例歌词

2
00:00:07,430 --> 00:00:10,600
镜头在歌词前两帧切换

3
00:00:10,860 --> 00:00:14,000
动作跟着节拍一起跳

4
00:00:14,290 --> 00:00:17,500
换成你的歌就能开拍
`;

const LINES = [
  { text: '这是第一句示例歌词', start: 4, end: 7.2 },
  { text: '镜头在歌词前两帧切换', start: 7.43, end: 10.6 },
  { text: '动作跟着节拍一起跳', start: 10.86, end: 14 },
  { text: '换成你的歌就能开拍', start: 14.29, end: 17.5 },
];

/** 返回 MV 工程的初始文件表 { 相对路径: 内容 }；目录（素材/）由调用方自己建 */
export function mvScaffoldFiles({ id, title }) {
  return {
    'film.json': JSON.stringify(
      { id, kind: 'mv', title, subtitles: '歌词.srt', output: `成片/${title}`, video: { bitrate: '2000k', preset: 'medium' } },
      null, 2,
    ) + '\n',
    '歌词.srt': SRT,
    'cues.json': JSON.stringify(
      {
        measured: false,
        method: '规划轴：歌词 .srt 的时间原样照抄，没有对过原曲拍点，只能出无声样片',
        source: { subtitles: '歌词.srt', subtitles_sha256: crypto.createHash('sha256').update(SRT).digest('hex') },
        beat: null,
        lines: LINES,
      },
      null, 1,
    ) + '\n',
    'project.tsx': `// 歌词 MV（MV 线）空白骨架，由 template:new 生成。换 歌词.srt、素材/ 里的原曲，
// 镜头在 shots/ 里全部自己写（脚手架刻意不放示例场景/剧情，避免照抄）。
// 排镜：cue = 从第几句（0 起）开口前 2 帧切入；after = 第几句唱完后 0.15 秒切入；第一个镜头永远从 0 秒开始。
// 卡点：npm run template:film -- align <目录> 按原曲实测拍点重做 cues.json。
import { defineProject, type CueFile } from '@tpl/project';
import cues from './cues.json';
import film from './film.json';
import { SHOTS } from './shots/shots';

export default defineProject({
  id: film.id,
  kind: 'mv',
  title: film.title,
  cues: cues as CueFile,
  shots: SHOTS,
  font: 'serif', // bundled XiaoWei, not an unverified system font
  subtitleLayout: { anchor: 'bottom', inset: 64, treatment: 'plain', fontScale: 0.82 },
  planShots: [{ id: 'L1' }],
  planOptions: { tail: 3.5, beat: 'estimate' },
});
`,
    'shots/shots.ts': `// 空白骨架：只演示镜头的接口契约（build 搭景一次 + 返回逐帧函数给机位），没有任何示例场景、剧情、运镜或表演。
// 搭什么景、机位怎么走、角色怎么演，全部由本片自己写：
//   · 角色与动作清单：通用模板/样板/all_actions、人物动作替换.md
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
`,
  };
}

const DAY_SCRIPT = `# 口播台词：一行一句 = 一屏字幕。井号开头的行是注释。
# 行首可以写「角色:」指定说话人，或「角色/头像:」连表情一起换；不写就用 film.json 里的 speaker。
#   角色：whale gpt claude doubao gemini bigfish fishcopy（已封存停用的 kimi/qwen/zai 不再参与新片）
#   头像：图集里 p_ 开头的格子，如 p_whale_think、p_whale_shout、p_gpt_haughty（见 通用模板/README.md）
# 一句别超过 22 个字（超了字号会自动缩小），口播里的数字写成汉字。
本鲸来演示一下口播片的骨架。
一句台词一屏字，左边是说话人的头像。
镜头在每句开口前两帧切换。
把这几句换成你的台词就能开工啦。
`;

const DAY_LINES = [
  { text: '本鲸来演示一下口播片的骨架。', start: 0.25, end: 4.269, who: 'whale' },
  { text: '一句台词一屏字，左边是说话人的头像。', start: 4.449, end: 9.511, who: 'whale' },
  { text: '镜头在每句开口前两帧切换。', start: 9.691, end: 13.713, who: 'whale' },
  { text: '把这几句换成你的台词就能开工啦。', start: 13.893, end: 17.915, who: 'whale' },
];

/** 返回口播（day）工程的初始文件表 { 相对路径: 内容 }；目录（素材/）由调用方自己建 */
export function dayScaffoldFiles({ id, title }) {
  return {
    'film.json': JSON.stringify(
      { id, kind: 'day', title, script: '台词.txt', speaker: 'whale', output: `成片/${title}`, video: { bitrate: '1500k', preset: 'medium' } },
      null, 2,
    ) + '\n',
    '台词.txt': DAY_SCRIPT,
    'cues.json': JSON.stringify(
      {
        measured: false,
        method: '规划轴：按 3.36 字/秒估算（每个分句不少于 0.8 秒，每个标点 0.15 秒，句间 0.18 秒）。没有对齐任何音频，只能出无声样片',
        source: { script: '台词.txt', script_sha256: crypto.createHash('sha256').update(DAY_SCRIPT).digest('hex') },
        beat: null,
        lines: DAY_LINES,
      },
      null, 1,
    ) + '\n',
    'project.tsx': `// 口播片（Day 线）空白骨架，由 template:new -- day 生成。改 台词.txt，
// 镜头在 shots/ 里全部自己写（脚手架刻意不放示例场景/剧情，避免照抄）。
// 排镜：每个镜头从「第 cue 句开口前 2 帧」开始（cue 从 0 数）。第一个镜头永远从 0 秒开始。
import { defineProject, type CueFile } from '@tpl/project';
import cues from './cues.json';
import film from './film.json';
import { SHOTS } from './shots/shots';

export default defineProject({
  id: film.id,
  kind: 'day',
  title: film.title,
  cues: cues as CueFile,
  shots: SHOTS,
  planShots: [{ id: 'S1', cue: 0 }],
  // 最后一句说完再留 0.6 秒就结束：不加片尾卡、不加角标。
  planOptions: { tail: 0.6 },
});
`,
    'shots/shots.ts': `// 空白骨架：只演示镜头的接口契约（build 搭景一次 + 返回逐帧函数给机位），没有任何示例场景、剧情、运镜或表演。
// 搭什么景、机位怎么走、角色怎么演，全部由每一集自己写：
//   · 角色与动作清单：通用模板/样板/all_actions、人物动作替换.md
//   · 排镜（第几句台词切哪个镜头）写在 project.tsx 的 planShots
// 逐帧函数只许读参数里的时间（u / T / line …），不许用 Math.random、Date.now 或自己累加变量——任意跳帧都要画得出同一帧。
import { cam, type Kit, type ShotDef } from '@tpl/core';
import { disc } from '@tpl/kit';

export const SHOTS: ShotDef[] = [
  {
    id: 'S1', look: 'day', title: '占位镜头', cast: [],
    note: '空白骨架：一块平地 + 固定机位，刻意不放任何示例内容。镜头全部自己写。',
    build: (k: Kit) => {
      k.add(disc(300, 0x8a9188));
      return () => cam([0, 1.5, 9], [0, 1.1, 0], 40);
    },
  },
];
`,
  };
}
