// 从 @fontsource 生成只引用 woff2 的字体样式表（去掉 woff 回退和用不到的字重）。
// 用法：node scripts/gen-fonts.mjs   生成 src/fonts.css 后提交即可。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = [
  ['noto-serif-sc', 900],
  ['noto-sans-sc', 400],
  ['noto-sans-sc', 500],
  ['noto-sans-sc', 700],
  ['jetbrains-mono', 500],
  ['jetbrains-mono', 700],
];

let out = '/* 由 scripts/gen-fonts.mjs 生成，请勿手改 */\n';
for (const [family, weight] of FONTS) {
  const file = path.join(root, 'node_modules', '@fontsource', family, weight + '.css');
  const css = fs.readFileSync(file, 'utf8');
  for (const block of css.match(/@font-face\s*{[^}]*}/g) || []) {
    const src = block.match(/src:\s*([^;]+);/);
    if (!src) continue;
    const woff2 = src[1].match(/url\(([^)]+\.woff2)\)\s*format\('woff2'\)/);
    if (!woff2) continue;
    const url = '../node_modules/@fontsource/' + family + '/files/' + path.basename(woff2[1]);
    out += block.replace(/src:\s*[^;]+;/, `src: url(${url}) format('woff2');`) + '\n';
  }
}
fs.writeFileSync(path.join(root, 'src', 'fonts.css'), out);
console.log('src/fonts.css 已生成，' + (out.match(/@font-face/g) || []).length + ' 个 @font-face');
