// 把生成好的音频从云端下载到本地。用法：node fetch-assets.mjs <清单.json> <输出目录>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [, , listPath, outDir] = process.argv;
const items = JSON.parse(fs.readFileSync(listPath, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
for (const { node_id, file } of items) {
  const out = execFileSync('mcode-tools', ['get_asset_url', node_id], { shell: true, encoding: 'utf8' });
  const { download_url } = JSON.parse(out.slice(out.indexOf('{')));
  const res = await fetch(download_url);
  if (!res.ok) throw new Error(`下载失败 ${res.status} ${file}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(path.join(outDir, file), buf);
  console.log(file, buf.length);
}
