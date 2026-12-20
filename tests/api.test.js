import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { seedDemo } from '../server/seed.js';

function start(opts = {}) {
  const app = createApp({ dbPath: ':memory:', secret: 'test-secret', ...opts });
  if (opts.seed) seedDemo(app.locals.db);
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      resolve({ app, base, close: () => { server.closeAllConnections(); server.close(); } });
    });
  });
}

function client(base) {
  let cookie = '';
  return {
    async req(method, url, body) {
      const res = await fetch(base + url, {
        method,
        headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const data = await res.json().catch(() => null);
      return { status: res.status, data };
    },
  };
}

const reg = (c, name, email) => c.req('POST', '/api/auth/register', { name, email, password: 'password123' });
const task = (over = {}) => ({
  title: '把一篇说明文档译成英文',
  description: '一份中文说明文档，需要译成自然的英文，保持原有段落结构。',
  category: '翻译',
  credits: 2,
  deliverable: 'Markdown 文件',
  deadlineDays: 7,
  agree: true,
  ...over,
});

test('注册赠送工分，登录态通过 cookie 保持', async () => {
  const s = await start();
  const a = client(s.base);
  const r = await reg(a, '阿甲', 'a@example.com');
  assert.equal(r.status, 201);
  assert.equal(r.data.user.credits, 3);
  assert.equal(r.data.user.role, 'admin');
  const me = await a.req('GET', '/api/auth/me');
  assert.equal(me.data.user.name, '阿甲');
  const dup = await reg(client(s.base), '甲二乙', 'a@example.com');
  assert.equal(dup.status, 409);
  const bad = await client(s.base).req('POST', '/api/auth/login', { email: 'a@example.com', password: 'wrongpassword' });
  assert.equal(bad.status, 401);
  s.close();
});

test('发布冻结工分，认领、交付、验收后工分转给完成者', async () => {
  const s = await start();
  const a = client(s.base);
  const b = client(s.base);
  await reg(a, '阿甲', 'a@example.com');
  await reg(b, '阿乙', 'b@example.com');

  const noAuth = await client(s.base).req('POST', '/api/tasks', task());
  assert.equal(noAuth.status, 401);

  const noAgree = await a.req('POST', '/api/tasks', task({ agree: false }));
  assert.equal(noAgree.status, 400);

  const banned = await a.req('POST', '/api/tasks', task({ title: '出租我的账号给需要的人', description: '我有闲置的订阅账号，想出租给需要的人使用。' }));
  assert.equal(banned.status, 400);
  assert.match(banned.data.error, /账号或凭据共享/);

  const pub = await a.req('POST', '/api/tasks', task());
  assert.equal(pub.status, 201);
  const id = pub.data.task.id;
  assert.equal(pub.data.task.status, 'open');
  assert.equal((await a.req('GET', '/api/auth/me')).data.user.credits, 1);
  assert.equal((await a.req('GET', '/api/auth/me')).data.user.frozen, 2);

  const over = await a.req('POST', '/api/tasks', task({ credits: 5 }));
  assert.equal(over.status, 400);
  assert.match(over.data.error, /工分不足/);

  const own = await a.req('POST', `/api/tasks/${id}/claim`);
  assert.equal(own.status, 400);

  const claim = await b.req('POST', `/api/tasks/${id}/claim`);
  assert.equal(claim.status, 200);
  assert.equal(claim.data.task.status, 'claimed');
  assert.equal(claim.data.task.worker.name, '阿乙');

  const early = await a.req('POST', `/api/tasks/${id}/accept`);
  assert.equal(early.status, 409);

  const sub = await b.req('POST', `/api/tasks/${id}/submit`, { submission: '译文已完成，放在 doc.md 里，术语按术语表统一。' });
  assert.equal(sub.data.task.status, 'submitted');

  const acc = await a.req('POST', `/api/tasks/${id}/accept`);
  assert.equal(acc.data.task.status, 'accepted');
  assert.equal(acc.data.task.acceptedBy, 'owner');
  assert.equal((await b.req('GET', '/api/auth/me')).data.user.credits, 5);
  assert.equal((await b.req('GET', '/api/auth/me')).data.user.completed, 1);
  assert.equal((await a.req('GET', '/api/auth/me')).data.user.frozen, 0);

  const ledger = await a.req('GET', '/api/me/ledger');
  assert.equal(ledger.data.items.length, 2);
  assert.equal(ledger.data.items[0].delta, -2);

  const rv1 = await a.req('POST', `/api/tasks/${id}/review`, { rating: 5, comment: '交付很快。' });
  assert.equal(rv1.status, 201);
  const rv2 = await a.req('POST', `/api/tasks/${id}/review`, { rating: 4 });
  assert.equal(rv2.status, 409);
  const outsider = await client(s.base).req('POST', `/api/tasks/${id}/review`, { rating: 1 });
  assert.equal(outsider.status, 401);
  const prof = await (await fetch(`${s.base}/api/users/${claim.data.task.worker.id}`)).json();
  assert.equal(prof.user.rating, 5);
  s.close();
});

test('退回重做、放弃认领、撤销任务', async () => {
  const s = await start();
  const a = client(s.base);
  const b = client(s.base);
  await reg(a, '阿甲', 'a@example.com');
  await reg(b, '阿乙', 'b@example.com');
  const id = (await a.req('POST', '/api/tasks', task())).data.task.id;

  const cancelOpen = await a.req('POST', `/api/tasks/${id}/cancel`);
  assert.equal(cancelOpen.data.task.status, 'cancelled');
  assert.equal((await a.req('GET', '/api/auth/me')).data.user.credits, 3);

  const id2 = (await a.req('POST', '/api/tasks', task({ credits: 1 }))).data.task.id;
  await b.req('POST', `/api/tasks/${id2}/claim`);
  const cancelClaimed = await a.req('POST', `/api/tasks/${id2}/cancel`);
  assert.equal(cancelClaimed.status, 409);

  await b.req('POST', `/api/tasks/${id2}/submit`, { submission: '第一版交付内容在这里。' });
  const rej = await a.req('POST', `/api/tasks/${id2}/reject`, { feedback: '第二段漏了一句，请补上。' });
  assert.equal(rej.data.task.status, 'claimed');
  assert.equal(rej.data.task.feedback, '第二段漏了一句，请补上。');

  const ab = await b.req('POST', `/api/tasks/${id2}/abandon`);
  assert.equal(ab.data.task.status, 'open');
  assert.equal(ab.data.task.worker, null);
  assert.equal((await b.req('GET', '/api/auth/me')).data.user.abandoned, 1);
  s.close();
});

test('交付后 7 天不验收自动通过，逾期未认领自动退回', async () => {
  let clock = Date.now();
  const s = await start({ now: () => clock });
  const a = client(s.base);
  const b = client(s.base);
  await reg(a, '阿甲', 'a@example.com');
  await reg(b, '阿乙', 'b@example.com');
  const id = (await a.req('POST', '/api/tasks', task({ credits: 2 }))).data.task.id;
  const idle = (await a.req('POST', '/api/tasks', task({ title: '没人认领的任务', credits: 1, deadlineDays: 3 }))).data.task.id;
  await b.req('POST', `/api/tasks/${id}/claim`);
  await b.req('POST', `/api/tasks/${id}/submit`, { submission: '交付内容已经提交，请查收。' });

  clock += 8 * 86_400_000;
  const t = await a.req('GET', `/api/tasks/${id}`);
  assert.equal(t.data.task.status, 'accepted');
  assert.equal(t.data.task.acceptedBy, 'auto');
  assert.equal((await b.req('GET', '/api/auth/me')).data.user.credits, 5);
  const gone = await a.req('GET', `/api/tasks/${idle}`);
  assert.equal(gone.data.task.status, 'cancelled');
  assert.equal((await a.req('GET', '/api/auth/me')).data.user.credits, 1);
  s.close();
});

test('举报由站长处理：下架并退回工分', async () => {
  const s = await start();
  const admin = client(s.base);
  const a = client(s.base);
  const b = client(s.base);
  await reg(admin, '站长', 'admin@example.com');
  await reg(a, '阿甲', 'a@example.com');
  await reg(b, '阿乙', 'b@example.com');
  const id = (await a.req('POST', '/api/tasks', task({ credits: 2 }))).data.task.id;

  const rep = await b.req('POST', `/api/tasks/${id}/report`, { reason: '这个任务看起来像是在收集别人的账号信息。' });
  assert.equal(rep.status, 201);
  const again = await b.req('POST', `/api/tasks/${id}/report`, { reason: '再举报一次试试看。' });
  assert.equal(again.status, 409);

  const denied = await a.req('GET', '/api/admin/reports');
  assert.equal(denied.status, 403);
  const list = await admin.req('GET', '/api/admin/reports');
  assert.equal(list.data.items.length, 1);
  const done = await admin.req('POST', `/api/admin/reports/${list.data.items[0].id}/resolve`, { action: 'remove' });
  assert.equal(done.status, 200);
  assert.equal((await admin.req('GET', `/api/tasks/${id}`)).data.task.status, 'cancelled');
  assert.equal((await a.req('GET', '/api/auth/me')).data.user.credits, 3);
  s.close();
});

test('演示数据可以灌入，任务大厅和账本对得上', async () => {
  const s = await start({ seed: true });
  const c = client(s.base);
  const list = await c.req('GET', '/api/tasks?status=open');
  assert.equal(list.data.total, 6);
  const login = await c.req('POST', '/api/auth/login', { email: 'linxia@example.com', password: 'huanhuo123' });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.credits, 3);
  const ledger = await c.req('GET', '/api/me/ledger');
  assert.equal(ledger.data.credits, ledger.data.items[0].balanceAfter);
  const stats = await c.req('GET', '/api/stats');
  assert.equal(stats.data.completed, 3);
  s.close();
});
