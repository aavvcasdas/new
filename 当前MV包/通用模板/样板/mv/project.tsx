// 歌词 MV（MV 线）空白骨架。新开一部：npm run template:new -- mv <目录> "<歌名>"，然后换 歌词.srt、素材/ 里的原曲，
// 镜头在 shots/ 里全部自己写（样板刻意不放示例场景/剧情，避免照抄）。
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
