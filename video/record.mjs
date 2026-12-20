// 在演示站上真实操作一遍并录屏，鼠标、点击波纹和字幕直接录进画面。
// 用法：node record.mjs            录制主流程
//       node record.mjs --endcard <网址>   录制片尾卡
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out');
const BASE = process.env.BASE_URL || 'http://localhost:4173/';
const W = 1920;
const H = 1080;
const endcardUrl = process.argv.includes('--endcard') ? process.argv[process.argv.indexOf('--endcard') + 1] : null;
// 页面整体放大，让界面在 1080p 画面里更清楚（布局等效于约 1280 宽）。片尾卡不放大。
const ZOOM = Number(process.env.REC_ZOOM || (endcardUrl ? 1 : 1.5));

// 每个镜头：旁白序号、时长（秒）、字幕。时长按旁白长度和操作需要设定。
const SCENES = [
  { id: 's1', vo: 1, dur: 4.6, caption: '忙的时候活干不完，闲的时候又没事做。' },
  { id: 's2', vo: 2, dur: 4.2, caption: '换活，让人们用任务换任务。' },
  { id: 's3', vo: 3, dur: 8.4, caption: '把闲时能做的活挂出去，冻结几工分。' },
  { id: 's4', vo: 4, dur: 10.4, caption: '别人用自己的账号认领、交付。' },
  { id: 's5', vo: 5, dur: 9.4, caption: '你验收通过，工分自动记到对方账上。' },
  { id: 's6', vo: 6, dur: 5.4, caption: '工分只能靠干活挣，不提现，不转让。' },
];
const ENDCARD = { id: 's7', vo: 7, dur: 5.2, caption: '换活。你替我干一回，我替你干一回。' };

const OVERLAY_CSS = [
  '#rec-cursor { position: fixed; left: 0; top: 0; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; background: rgba(22,32,28,.85); border: 2px solid #FBFCF9; box-shadow: 0 2px 6px rgba(0,0,0,.25); pointer-events: none; z-index: 2147483647; transition: transform .12s ease; }',
  '#rec-cursor.down { transform: scale(.78); }',
  '.rec-ripple { position: fixed; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; border: 2px solid #C93A2B; pointer-events: none; z-index: 2147483646; animation: rec-ripple .5s ease-out forwards; }',
  '@keyframes rec-ripple { from { transform: scale(.3); opacity: .9; } to { transform: scale(1.5); opacity: 0; } }',
  '#rec-caption { position: fixed; left: 50%; bottom: 84px; transform: translateX(-50%); max-width: 1500px; padding: 12px 28px 14px; background: rgba(22,32,28,.92); color: #FBFCF9; font: 500 34px/1.35 "Noto Sans SC", sans-serif; border-radius: 3px; letter-spacing: .02em; z-index: 2147483645; opacity: 0; transition: opacity .25s ease; pointer-events: none; white-space: nowrap; }',
  '#rec-caption.on { opacity: 1; }',
].join('\n');

// 注入到页面里的录制辅助层：假的鼠标指针、点击波纹和字幕条。只影响画面，不改变任何业务状态。
function installOverlay(opts) {
  const style = document.createElement('style');
  style.textContent = opts.css + '\nhtml { zoom: ' + opts.zoom + ' }';
  const cursor = document.createElement('div');
  cursor.id = 'rec-cursor';
  const caption = document.createElement('div');
  caption.id = 'rec-caption';
  const mount = () => {
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
    if (!document.getElementById('rec-cursor')) {
      document.body.appendChild(cursor);
      document.body.appendChild(caption);
    }
  };
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
  window.addEventListener('mousemove', (e) => {
    cursor.style.left = e.clientX + 'px';
    cursor.style.top = e.clientY + 'px';
  }, true);
  window.addEventListener('mousedown', (e) => {
    cursor.classList.add('down');
    const r = document.createElement('div');
    r.className = 'rec-ripple';
    r.style.left = e.clientX + 'px';
    r.style.top = e.clientY + 'px';
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 520);
  }, true);
  window.addEventListener('mouseup', () => cursor.classList.remove('down'), true);
  window.__recCaption = (text) => {
    caption.textContent = text;
    caption.classList.toggle('on', !!text);
  };
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
  recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
});
await context.addInitScript(() => localStorage.clear());
await context.addInitScript(installOverlay, { css: OVERLAY_CSS, zoom: ZOOM });
const page = await context.newPage();

const t0 = Date.now();
const now = () => (Date.now() - t0) / 1000;
const until = async (sec) => {
  const d = sec - now();
  if (d > 0) await page.waitForTimeout(d * 1000);
};
const say = (text) => page.evaluate((t) => window.__recCaption(t), text);
const moveTo = async (loc) => {
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 16 });
  await page.waitForTimeout(140);
};
const click = async (loc) => {
  await moveTo(loc);
  await loc.click();
  await page.waitForTimeout(220);
};
const type = async (loc, text, delay = 55) => {
  await moveTo(loc);
  await loc.pressSequentially(text, { delay });
};
const nav = (name) => page.locator('header nav').first().getByRole('link', { name, exact: true });
const persona = (name) => page.getByRole('button', { name, exact: true });
const waitText = (text, timeout = 8000) => page.getByText(text).first().waitFor({ state: 'visible', timeout });
const timeline = [];

await page.goto(BASE);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(900);
const start = now();

async function scene(def, fn) {
  const s = now();
  timeline.push({ id: def.id, vo: def.vo, caption: def.caption, start: Number(s.toFixed(3)), end: Number((s + def.dur).toFixed(3)) });
  await page.waitForTimeout(300);
  await say(def.caption);
  if (fn) await fn();
  await until(s + def.dur);
  await say('');
}

if (endcardUrl) {
  await scene(ENDCARD, async () => {
    await page.evaluate((url) => {
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483640;background:#EEF0EA;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;text-align:center;';
      const seal = document.createElement('div');
      seal.className = 'seal';
      seal.style.cssText = 'font-size:64px;padding:10px 22px 12px';
      seal.textContent = '换活';
      const h1 = document.createElement('h1');
      h1.style.cssText = 'font-size:76px;line-height:1.2;margin:0';
      h1.textContent = '你替我干一回，我替你干一回。';
      const eyebrow = document.createElement('p');
      eyebrow.className = 'eyebrow';
      eyebrow.style.cssText = 'font-size:20px';
      eyebrow.textContent = '任务换任务 · 不用钱';
      const link = document.createElement('p');
      link.className = 'num';
      link.style.cssText = 'font-size:30px;margin:8px 0 0;padding:10px 22px;border:1px solid #C5CCC0;background:#FBFCF9';
      link.textContent = url;
      const note = document.createElement('p');
      note.style.cssText = 'font-size:22px;color:#55605A;margin:0';
      note.textContent = '工分只在社区里流转，不提现、不转让';
      el.append(seal, h1, eyebrow, link, note);
      document.body.appendChild(el);
    }, endcardUrl);
  });
} else {
  await scene(SCENES[0]);

  await scene(SCENES[1], async () => {
    await page.mouse.move(W / 2, 520);
    for (let i = 0; i < 7; i++) {
      await page.mouse.wheel(0, 108);
      await page.waitForTimeout(110);
    }
    await moveTo(page.locator('.ticket-link').nth(1));
  });

  await scene(SCENES[2], async () => {
    await click(nav('发布任务'));
    await waitText('工票预览');
    await type(page.getByLabel('标题'), '把一段英文邮件译成中文');
    await page.getByLabel('分类').selectOption('翻译');
    await click(page.getByRole('button', { name: '2', exact: true }));
    await type(page.getByLabel('任务说明'), '一封约 400 词的英文商务邮件，需要译成自然的中文，语气保持礼貌。', 30);
    await type(page.getByLabel('交付要求'), '纯文本，直接贴在这里。');
    await click(page.getByRole('checkbox'));
    await page.waitForTimeout(300);
    await click(page.getByRole('button', { name: '发布任务', exact: true }));
    await waitText('撤销任务');
  });

  await scene(SCENES[3], async () => {
    await click(persona('周屿'));
    await waitText('1 工分');
    await click(nav('任务大厅'));
    await waitText('任务大厅');
    await click(page.locator('.ticket-link').filter({ hasText: '把一段英文邮件译成中文' }));
    await waitText('认领这个任务');
    await click(page.getByRole('button', { name: '认领这个任务' }));
    await waitText('已认领');
    await type(page.getByLabel('交付说明'), '译文已完成，直接贴在下面，语气按原邮件保持礼貌。', 35);
    await click(page.getByRole('button', { name: '提交交付' }));
    await waitText('已交付');
  });

  await scene(SCENES[4], async () => {
    await click(persona('林夏'));
    await waitText('验收通过');
    await click(page.getByRole('button', { name: '验收通过' }));
    await waitText('已验收');
    await page.waitForTimeout(700);
    await click(persona('周屿'));
    await waitText('3 工分');
    await click(nav('我的任务'));
    await waitText('我的任务');
    await click(page.getByRole('tab', { name: '工分账本' }));
    await waitText('完成任务：把一段英文邮件译成中文');
  });

  await scene(SCENES[5], async () => {
    await click(nav('规则'));
    await waitText('换活怎么换');
    await page.mouse.move(W / 2, 560);
    for (let i = 0; i < 9; i++) {
      await page.mouse.wheel(0, 96);
      await page.waitForTimeout(150);
    }
  });
}

const total = Number(now().toFixed(3));
const file = endcardUrl ? 'timeline-endcard.json' : 'timeline.json';
fs.writeFileSync(path.join(OUT, file), JSON.stringify({ start: Number(start.toFixed(3)), total, scenes: timeline }, null, 2));
const video = page.video();
await context.close();
await browser.close();
const videoPath = await video.path();
const target = path.join(OUT, endcardUrl ? 'endcard.webm' : 'screen.webm');
fs.renameSync(videoPath, target);
console.log('录制完成', target, total + 's');
