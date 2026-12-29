// 口播片（Day 线）空白骨架。新开一集：npm run template:new -- day <目录> "标题"，然后改 台词.txt，
// 镜头在 shots/ 里全部自己写（样板刻意不放示例场景/剧情，避免照抄）。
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
