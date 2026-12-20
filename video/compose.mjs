// 把录屏、旁白和背景音乐合成成片。
// 用法：node compose.mjs        有片尾卡时输出 huanhuo-promo.mp4，否则输出 huanhuo-promo-preview.mp4
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
const read = (f) => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
const main = read('timeline.json');
const hasEnd = fs.existsSync(path.join(OUT, 'timeline-endcard.json')) && fs.existsSync(path.join(OUT, 'endcard.webm'));
const end = hasEnd ? read('timeline-endcard.json') : null;

const VO_OFFSET = 0.3; // 旁白比镜头开始晚 0.3 秒，和字幕出现的时间一致
const mainDur = main.total;
const cues = main.scenes.map((s) => ({ file: `vo-${String(s.vo).padStart(2, '0')}.mp3`, at: s.start + VO_OFFSET }));
let total = mainDur;
const inputs = ['-y', '-i', path.join(OUT, 'screen.webm')];
let voBase = 1;
if (end) {
  const es = end.scenes[0];
  const lead = 0.3;
  cues.push({ file: 'vo-07.mp3', at: mainDur + VO_OFFSET });
  total = mainDur + es.dur + 0.3;
  inputs.push('-i', path.join(OUT, 'endcard.webm'));
  voBase = 2;
}
for (const c of cues) inputs.push('-i', path.join(OUT, c.file));
inputs.push('-i', path.join(OUT, 'bgm.mp3'));
const bgmIndex = cues.length + voBase;

const bgmDur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(OUT, 'bgm.mp3')], { encoding: 'utf8' }).trim());
const tempo = Math.min(1, Math.max(0.88, bgmDur / (total - 0.5)));

const f = [];
f.push(`[0:v]trim=0:${mainDur},setpts=PTS-STARTPTS,fps=30,format=yuv420p[v0]`);
let vLabel = 'v0';
if (end) {
  const es = end.scenes[0];
  f.push(`[1:v]trim=start=${Math.max(0, es.start - 0.3)}:duration=${es.dur + 0.6},setpts=PTS-STARTPTS,fps=30,format=yuv420p[v1]`);
  f.push('[v0][v1]concat=n=2:v=1:a=0[v]');
  vLabel = 'v';
}
cues.forEach((c, i) => f.push(`[${i + voBase}:a]adelay=${Math.round(c.at * 1000)}:all=1,volume=1.6[a${i}]`));
f.push(`${cues.map((_, i) => `[a${i}]`).join('')}amix=inputs=${cues.length}:normalize=0:dropout_transition=0[vo]`);
f.push(`[${bgmIndex}:a]atempo=${tempo.toFixed(4)},volume=0.22,afade=t=in:d=0.6,afade=t=out:st=${(total - 2.6).toFixed(2)}:d=2.6[bgm]`);
f.push('[vo][bgm]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.95[a]');

const target = path.join(OUT, hasEnd ? 'huanhuo-promo.mp4' : 'huanhuo-promo-preview.mp4');
const args = [
  '-hide_banner', '-loglevel', 'error', ...inputs,
  '-filter_complex', f.join(';'),
  '-map', `[${vLabel}]`, '-map', '[a]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', total.toFixed(3),
  target,
];
console.log(`合成 ${path.basename(target)}：总长 ${total.toFixed(2)} 秒，音乐变速 ${tempo.toFixed(3)}`);
execFileSync('ffmpeg', args, { stdio: 'inherit' });
console.log('完成', target);
