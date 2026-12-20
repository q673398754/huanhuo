import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { openDb, SIGNUP_GRANT, CATEGORIES } from './db.js';
import { hashPassword, verifyPassword, signToken, verifyToken, parseCookies } from './auth.js';
import { checkContent } from './moderation.js';

const DAY = 86_400_000;
const COOKIE = 'hh_token';

export const RULES = {
  signupGrant: SIGNUP_GRANT,
  autoAcceptDays: 7,
  maxActiveClaims: 5,
  dailyPublishLimit: 10,
  minCredits: 1,
  maxCredits: 20,
  maxDeadlineDays: 30,
  categories: CATEGORIES,
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const bad = (m) => new HttpError(400, m);

const h = (fn) => (req, res, next) => {
  try {
    const r = fn(req, res, next);
    if (r && typeof r.catch === 'function') r.catch(next);
  } catch (e) {
    next(e);
  }
};

function limiter({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const t = Date.now();
    const key = req.ip || 'local';
    const rec = hits.get(key);
    if (!rec || rec.reset < t) {
      hits.set(key, { count: 1, reset: t + windowMs });
      return next();
    }
    if (++rec.count > max) return res.status(429).json({ error: '操作太频繁，请稍后再试' });
    next();
  };
}

const TASK_SELECT = `
SELECT t.*,
  o.name AS owner_name, o.rating_sum AS owner_rs, o.rating_count AS owner_rc, o.completed AS owner_completed, o.abandoned AS owner_abandoned,
  w.name AS worker_name, w.rating_sum AS worker_rs, w.rating_count AS worker_rc, w.completed AS worker_completed, w.abandoned AS worker_abandoned
FROM tasks t
JOIN users o ON o.id = t.owner_id
LEFT JOIN users w ON w.id = t.worker_id
`;

const avg = (sum, count) => (count ? Number((sum / count).toFixed(1)) : null);

export function createApp({ dbPath = ':memory:', secret, staticDir, now = () => Date.now() } = {}) {
  const db = openDb(dbPath);
  const app = express();
  const SECRET = secret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
  let lastSweep = 0;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((req, _res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    const auth = req.headers.authorization || '';
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    const payload = verifyToken(cookies[COOKIE] || bearer, SECRET);
    req.user = payload ? db.prepare('SELECT * FROM users WHERE id=?').get(payload.uid) || null : null;
    if (now() - lastSweep > 30_000) {
      lastSweep = now();
      try {
        sweep();
      } catch (e) {
        console.error('sweep failed', e);
      }
    }
    next();
  });

  const requireAuth = (req, _res, next) => (req.user ? next() : next(new HttpError(401, '请先登录')));
  const requireAdmin = (req, _res, next) =>
    req.user && req.user.role === 'admin' ? next() : next(new HttpError(403, '只有站长可以处理举报'));

  function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw e;
    }
  }

  function moveCredits(userId, delta, reason, taskId) {
    const u = db.prepare('SELECT credits FROM users WHERE id=?').get(userId);
    if (!u) throw new HttpError(404, '用户不存在');
    const next = u.credits + delta;
    if (next < 0) throw new HttpError(400, `工分不足：需要 ${-delta}，当前可用 ${u.credits}`);
    db.prepare('UPDATE users SET credits=? WHERE id=?').run(next, userId);
    db.prepare('INSERT INTO ledger(user_id,delta,balance_after,reason,task_id,created_at) VALUES (?,?,?,?,?,?)').run(
      userId, delta, next, reason, taskId ?? null, now(),
    );
  }

  function frozenOf(id) {
    return db.prepare("SELECT COALESCE(SUM(credits),0) AS f FROM tasks WHERE owner_id=? AND status IN ('open','claimed','submitted')").get(id).f;
  }

  function meView(u) {
    return {
      id: u.id, email: u.email, name: u.name, bio: u.bio, role: u.role,
      credits: u.credits, frozen: frozenOf(u.id),
      rating: avg(u.rating_sum, u.rating_count), ratingCount: u.rating_count,
      completed: u.completed, abandoned: u.abandoned, createdAt: u.created_at,
    };
  }

  function lite(prefix, row) {
    const rs = row[prefix + '_rs'];
    const rc = row[prefix + '_rc'];
    return {
      id: row[prefix + '_id'],
      name: row[prefix + '_name'],
      rating: avg(rs, rc),
      ratingCount: rc,
      completed: row[prefix + '_completed'],
      abandoned: row[prefix + '_abandoned'],
    };
  }

  function taskView(row) {
    return {
      id: row.id, title: row.title, description: row.description, category: row.category,
      credits: row.credits, deliverable: row.deliverable, deadline: row.deadline, status: row.status,
      submission: row.submission, feedback: row.feedback,
      submittedAt: row.submitted_at ?? null, acceptedAt: row.accepted_at ?? null, acceptedBy: row.accepted_by ?? null,
      createdAt: row.created_at, updatedAt: row.updated_at,
      owner: lite('owner', row),
      worker: row.worker_id ? lite('worker', row) : null,
    };
  }

  function getTaskRow(id) {
    const row = db.prepare(`${TASK_SELECT} WHERE t.id=?`).get(id);
    if (!row) throw new HttpError(404, '任务不存在');
    return row;
  }

  function acceptTask(t, by) {
    if (t.status !== 'submitted') throw new HttpError(409, '任务不在待验收状态');
    moveCredits(t.worker_id, t.credits, '完成任务：' + t.title, t.id);
    db.prepare("UPDATE tasks SET status='accepted', accepted_at=?, accepted_by=?, updated_at=? WHERE id=?").run(now(), by, now(), t.id);
    db.prepare('UPDATE users SET completed = completed + 1 WHERE id=?').run(t.worker_id);
  }

  // 定时结算：交付后 7 天没人验收自动通过；挂太久没人认领的任务过期退回。
  function sweep() {
    const t = now();
    for (const task of db.prepare("SELECT * FROM tasks WHERE status='submitted' AND submitted_at <= ?").all(t - RULES.autoAcceptDays * DAY)) {
      try {
        tx(() => acceptTask(task, 'auto'));
      } catch (e) {
        console.error('auto accept failed', task.id, e);
      }
    }
    for (const task of db.prepare("SELECT * FROM tasks WHERE status='open' AND deadline <= ?").all(t)) {
      try {
        tx(() => {
          moveCredits(task.owner_id, task.credits, '任务过期自动退回：' + task.title, task.id);
          db.prepare("UPDATE tasks SET status='cancelled', updated_at=? WHERE id=?").run(t, task.id);
        });
      } catch (e) {
        console.error('auto expire failed', task.id, e);
      }
    }
  }

  function setCookie(res, uid) {
    const token = signToken({ uid }, SECRET, 30 * DAY);
    const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 3600}${secure}`);
  }

  const authLimiter = limiter({ windowMs: 10 * 60_000, max: 30 });

  // ---------- 账号 ----------
  app.post('/api/auth/register', authLimiter, h((req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('邮箱格式不正确');
    if (name.length < 2 || name.length > 20) throw bad('昵称需为 2–20 个字符');
    if (password.length < 8) throw bad('密码至少 8 位');
    const hit = checkContent(name);
    if (hit) throw bad(`昵称包含违规内容（${hit}）`);
    const user = tx(() => {
      if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) throw new HttpError(409, '这个邮箱已经注册过');
      const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
      const role = count === 0 ? 'admin' : 'user';
      const info = db.prepare('INSERT INTO users(email,name,password_hash,credits,role,created_at) VALUES (?,?,?,0,?,?)')
        .run(email, name, hashPassword(password), role, now());
      const id = Number(info.lastInsertRowid);
      moveCredits(id, SIGNUP_GRANT, '新用户赠送工分', null);
      return db.prepare('SELECT * FROM users WHERE id=?').get(id);
    });
    setCookie(res, user.id);
    res.status(201).json({ user: meView(user) });
  }));

  app.post('/api/auth/login', authLimiter, h((req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) throw new HttpError(401, '邮箱或密码不对');
    setCookie(res, user.id);
    res.json({ user: meView(user) });
  }));

  app.post('/api/auth/logout', (_req, res) => {
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => res.json({ user: req.user ? meView(req.user) : null }));
  app.get('/api/rules', (_req, res) => res.json(RULES));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  // ---------- 任务 ----------
  app.get('/api/tasks', h((req, res) => {
    const status = String(req.query.status || 'open');
    const category = String(req.query.category || '');
    const q = String(req.query.q || '').trim();
    const sort = String(req.query.sort || 'new');
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = 12;
    const where = [];
    const params = [];
    if (status === 'active') where.push("t.status IN ('open','claimed','submitted')");
    else if (status !== 'all') {
      where.push('t.status = ?');
      params.push(status);
    }
    if (category) {
      where.push('t.category = ?');
      params.push(category);
    }
    if (q) {
      where.push('(t.title LIKE ? OR t.description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    const order = sort === 'credits' ? 't.credits DESC, t.created_at DESC' : sort === 'deadline' ? 't.deadline ASC' : 't.created_at DESC';
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = db.prepare(`SELECT COUNT(*) AS c FROM tasks t ${w}`).get(...params).c;
    const rows = db.prepare(`${TASK_SELECT} ${w} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, pageSize, (page - 1) * pageSize);
    res.json({ items: rows.map(taskView), total, page, pageSize });
  }));

  app.get('/api/tasks/:id', h((req, res) => {
    const row = getTaskRow(Number(req.params.id));
    const reviews = db.prepare(
      'SELECT r.*, u.name AS reviewer_name FROM reviews r JOIN users u ON u.id = r.reviewer_id WHERE r.task_id=? ORDER BY r.created_at ASC',
    ).all(row.id);
    const reportCount = db.prepare('SELECT COUNT(*) AS c FROM reports WHERE task_id=?').get(row.id).c;
    res.json({
      task: taskView(row),
      reviews: reviews.map((r) => ({
        id: r.id, rating: r.rating, comment: r.comment, createdAt: r.created_at,
        reviewer: { id: r.reviewer_id, name: r.reviewer_name }, targetId: r.target_id,
      })),
      reportCount: req.user && req.user.role === 'admin' ? reportCount : undefined,
    });
  }));

  app.post('/api/tasks', requireAuth, h((req, res) => {
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const category = String(req.body?.category || '');
    const deliverable = String(req.body?.deliverable || '').trim();
    const credits = Number(req.body?.credits);
    const deadlineDays = Number(req.body?.deadlineDays);
    if (title.length < 4 || title.length > 60) throw bad('标题需为 4–60 个字符');
    if (description.length < 10 || description.length > 2000) throw bad('任务说明需为 10–2000 个字符');
    if (!CATEGORIES.includes(category)) throw bad('请选择任务分类');
    if (!Number.isInteger(credits) || credits < RULES.minCredits || credits > RULES.maxCredits) throw bad(`工分需为 ${RULES.minCredits}–${RULES.maxCredits} 的整数`);
    if (!Number.isInteger(deadlineDays) || deadlineDays < 1 || deadlineDays > RULES.maxDeadlineDays) throw bad(`期限需为 1–${RULES.maxDeadlineDays} 天`);
    if (deliverable.length > 500) throw bad('交付要求不超过 500 个字符');
    if (req.body?.agree !== true) throw bad('请先确认任务会在你自己的账号和额度内完成');
    const hit = checkContent(title + '\n' + description + '\n' + deliverable);
    if (hit) throw bad(`内容包含违规信息（${hit}），请修改后再发布`);

    const row = tx(() => {
      const since = now() - DAY;
      const publishedToday = db.prepare('SELECT COUNT(*) AS c FROM tasks WHERE owner_id=? AND created_at >= ?').get(req.user.id, since).c;
      if (publishedToday >= RULES.dailyPublishLimit) throw new HttpError(429, `每天最多发布 ${RULES.dailyPublishLimit} 个任务`);
      const t = now();
      const info = db.prepare(
        'INSERT INTO tasks(owner_id,title,description,category,credits,deliverable,deadline,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      ).run(req.user.id, title, description, category, credits, deliverable, t + deadlineDays * DAY, 'open', t, t);
      const id = Number(info.lastInsertRowid);
      moveCredits(req.user.id, -credits, '发布任务冻结：' + title, id);
      return getTaskRow(id);
    });
    res.status(201).json({ task: taskView(row) });
  }));

  app.post('/api/tasks/:id/claim', requireAuth, h((req, res) => {
    const id = Number(req.params.id);
    const row = tx(() => {
      const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
      if (!t) throw new HttpError(404, '任务不存在');
      if (t.status !== 'open') throw new HttpError(409, '这个任务已经被认领或已结束');
      if (t.owner_id === req.user.id) throw bad('不能认领自己发布的任务');
      if (t.deadline <= now()) throw new HttpError(409, '任务已过截止时间');
      const active = db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE worker_id=? AND status IN ('claimed','submitted')").get(req.user.id).c;
      if (active >= RULES.maxActiveClaims) throw new HttpError(409, `同时最多认领 ${RULES.maxActiveClaims} 个任务，先交付或放弃一个`);
      db.prepare("UPDATE tasks SET status='claimed', worker_id=?, updated_at=? WHERE id=?").run(req.user.id, now(), id);
      return getTaskRow(id);
    });
    res.json({ task: taskView(row) });
  }));

  app.post('/api/tasks/:id/submit', requireAuth, h((req, res) => {
    const id = Number(req.params.id);
    const submission = String(req.body?.submission || '').trim();
    if (submission.length < 5 || submission.length > 5000) throw bad('交付说明需为 5–5000 个字符');
    const hit = checkContent(submission);
    if (hit) throw bad(`交付说明包含违规内容（${hit}）`);
    const row = tx(() => {
      const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
      if (!t) throw new HttpError(404, '任务不存在');
      if (t.status !== 'claimed') throw new HttpError(409, '任务不在进行中');
      if (t.worker_id !== req.user.id) throw new HttpError(403, '只有认领人可以交付');
      db.prepare("UPDATE tasks SET status='submitted', submission=?, submitted_at=?, updated_at=? WHERE id=?").run(submission, now(), now(), id);
      return getTaskRow(id);
    });
    res.json({ task: taskView(row) });
  }));

  app.post('/api/tasks/:id/accept', requireAuth, h((req, res) => {
    const id = Number(req.params.id);
    const row = tx(() => {
      const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
      if (!t) throw new HttpError(404, '任务不存在');
      if (t.owner_id !== req.user.id) throw new HttpError(403, '只有发布人可以验收');
      acceptTask(t, 'owner');
      return getTaskRow(id);
    });
    res.json({ task: taskView(row) });
  }));

  app.post('/api/tasks/:id/reject', requireAuth, h((req, res) => {
    const id = Number(req.params.id);
    const feedback = String(req.body?.feedback || '').trim();
    if (feedback.length < 5 || feedback.length > 1000) throw bad('退回时请写明原因（5–1000 个字符）');
    const row = tx(() => {
      const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
      if (!t) throw new HttpError(404, '任务不存在');
      if (t.owner_id !== req.user.id) throw new HttpError(403, '只有发布人可以退回');
      if (t.status !== 'submitted') throw new HttpError(409, '任务不在待验收状态');
      db.prepare("UPDATE tasks SET status='claimed', feedback=?, updated_at=? WHERE id=?").run(feedback, now(), id);
      return getTaskRow(id);
    });
    res.json({ task: taskView(row) });
  }));

  app.post('/api/tasks/:id/cancel', requireAuth, h((req, res) => {
    const id = Number(req.params.id);
    const row = tx(() => {
      const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
      if (!t) throw new HttpError(404, '任务不存在');
      if (t.owner_id !== req.user.id) throw new HttpError(403, '只有发布人可以撤销');
      if (t.status === 'open') {
        // 还没人认领，直接撤
      } else if (t.status === 'claimed' && t.deadline <= now()) {
        db.prepare('UPDATE users SET abandoned = abandoned + 1 WHERE id=?').run(t.worker_id);
      } else {
        throw new HttpError(409, '任务已被认领，只有逾期未交付时才能撤销');
      }
      moveCredits(t.owner_id, t.credits, '撤销任务退回：' + t.title, t.id);
      db.prepare("UPDATE tasks SET status='cancelled', updated_at=? WHERE id=?").run(now(), id);
      return getTaskRow(id);
    });
    res.json({ task: taskView(row) });
  }));

  app.post('/api/tasks/:id/abandon', requireAuth, h((req, res) => {
    const id = Number(req.params.id);
    const row = tx(() => {
      const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
      if (!t) throw new HttpError(404, '任务不存在');
      if (t.worker_id !== req.user.id) throw new HttpError(403, '只有认领人可以放弃');
      if (t.status !== 'claimed') throw new HttpError(409, '交付之后不能放弃，请等发布人验收');
      db.prepare("UPDATE tasks SET status='open', worker_id=NULL, submission='', updated_at=? WHERE id=?").run(now(), id);
      db.prepare('UPDATE users SET abandoned = abandoned + 1 WHERE id=?').run(req.user.id);
      return getTaskRow(id);
    });
    res.json({ task: taskView(row) });
  }));

  app.post('/api/tasks/:id/report', requireAuth, h((req, res) => {
    const id = Number(req.params.id);
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 5 || reason.length > 500) throw bad('举报原因需为 5–500 个字符');
    const t = db.prepare('SELECT id FROM tasks WHERE id=?').get(id);
    if (!t) throw new HttpError(404, '任务不存在');
    if (db.prepare('SELECT 1 FROM reports WHERE task_id=? AND reporter_id=?').get(id, req.user.id)) throw new HttpError(409, '你已经举报过这个任务');
    db.prepare('INSERT INTO reports(task_id,reporter_id,reason,status,created_at) VALUES (?,?,?,?,?)').run(id, req.user.id, reason, 'pending', now());
    res.status(201).json({ ok: true });
  }));

  app.post('/api/tasks/:id/review', requireAuth, h((req, res) => {
    const id = Number(req.params.id);
    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw bad('评分需为 1–5 星');
    if (comment.length > 300) throw bad('评语不超过 300 个字符');
    const hit = checkContent(comment);
    if (hit) throw bad(`评语包含违规内容（${hit}）`);
    const row = tx(() => {
      const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
      if (!t) throw new HttpError(404, '任务不存在');
      if (t.status !== 'accepted') throw new HttpError(409, '验收之后才能评价');
      const isOwner = t.owner_id === req.user.id;
      const isWorker = t.worker_id === req.user.id;
      if (!isOwner && !isWorker) throw new HttpError(403, '只有任务双方可以评价');
      if (db.prepare('SELECT 1 FROM reviews WHERE task_id=? AND reviewer_id=?').get(id, req.user.id)) throw new HttpError(409, '你已经评价过了');
      const targetId = isOwner ? t.worker_id : t.owner_id;
      db.prepare('INSERT INTO reviews(task_id,reviewer_id,target_id,rating,comment,created_at) VALUES (?,?,?,?,?,?)')
        .run(id, req.user.id, targetId, rating, comment, now());
      db.prepare('UPDATE users SET rating_sum = rating_sum + ?, rating_count = rating_count + 1 WHERE id=?').run(rating, targetId);
      return getTaskRow(id);
    });
    res.status(201).json({ task: taskView(row) });
  }));

  // ---------- 用户 ----------
  app.get('/api/users/:id', h((req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(Number(req.params.id));
    if (!u) throw new HttpError(404, '用户不存在');
    const reviews = db.prepare(
      'SELECT r.*, u.name AS reviewer_name, t.title AS task_title FROM reviews r JOIN users u ON u.id = r.reviewer_id JOIN tasks t ON t.id = r.task_id WHERE r.target_id=? ORDER BY r.created_at DESC LIMIT 20',
    ).all(u.id);
    const published = db.prepare(`${TASK_SELECT} WHERE t.owner_id=? ORDER BY t.created_at DESC LIMIT 10`).all(u.id);
    const worked = db.prepare(`${TASK_SELECT} WHERE t.worker_id=? ORDER BY t.updated_at DESC LIMIT 10`).all(u.id);
    res.json({
      user: {
        id: u.id, name: u.name, bio: u.bio, createdAt: u.created_at,
        rating: avg(u.rating_sum, u.rating_count), ratingCount: u.rating_count,
        completed: u.completed, abandoned: u.abandoned,
      },
      reviews: reviews.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.created_at, taskTitle: r.task_title, reviewer: { id: r.reviewer_id, name: r.reviewer_name } })),
      published: published.map(taskView),
      worked: worked.map(taskView),
    });
  }));

  app.get('/api/me/tasks', requireAuth, h((req, res) => {
    const published = db.prepare(`${TASK_SELECT} WHERE t.owner_id=? ORDER BY t.created_at DESC`).all(req.user.id);
    const claimed = db.prepare(`${TASK_SELECT} WHERE t.worker_id=? ORDER BY t.updated_at DESC`).all(req.user.id);
    res.json({ published: published.map(taskView), claimed: claimed.map(taskView) });
  }));

  app.get('/api/me/ledger', requireAuth, h((req, res) => {
    const rows = db.prepare('SELECT * FROM ledger WHERE user_id=? ORDER BY created_at DESC, id DESC LIMIT 200').all(req.user.id);
    res.json({
      items: rows.map((r) => ({ id: r.id, delta: r.delta, balanceAfter: r.balance_after, reason: r.reason, taskId: r.task_id, createdAt: r.created_at })),
      credits: req.user.credits,
      frozen: frozenOf(req.user.id),
    });
  }));

  app.get('/api/stats', h((_req, res) => {
    const c = (sql) => db.prepare(sql).get().c;
    res.json({
      open: c("SELECT COUNT(*) AS c FROM tasks WHERE status='open'"),
      completed: c("SELECT COUNT(*) AS c FROM tasks WHERE status='accepted'"),
      users: c('SELECT COUNT(*) AS c FROM users'),
      exchanged: db.prepare("SELECT COALESCE(SUM(credits),0) AS c FROM tasks WHERE status='accepted'").get().c,
    });
  }));

  // ---------- 站长 ----------
  app.get('/api/admin/reports', requireAdmin, h((req, res) => {
    const status = String(req.query.status || 'pending');
    const rows = db.prepare(
      'SELECT r.*, t.title AS task_title, t.status AS task_status, t.credits, u.name AS reporter_name FROM reports r JOIN tasks t ON t.id = r.task_id JOIN users u ON u.id = r.reporter_id WHERE r.status=? ORDER BY r.created_at ASC',
    ).all(status);
    res.json({
      items: rows.map((r) => ({ id: r.id, reason: r.reason, status: r.status, createdAt: r.created_at, taskId: r.task_id, taskTitle: r.task_title, taskStatus: r.task_status, credits: r.credits, reporter: { id: r.reporter_id, name: r.reporter_name } })),
    });
  }));

  app.post('/api/admin/reports/:id/resolve', requireAdmin, h((req, res) => {
    const action = String(req.body?.action || '');
    if (action !== 'dismiss' && action !== 'remove') throw bad('处理方式不对');
    const id = Number(req.params.id);
    tx(() => {
      const r = db.prepare('SELECT * FROM reports WHERE id=?').get(id);
      if (!r) throw new HttpError(404, '举报不存在');
      if (r.status !== 'pending') throw new HttpError(409, '这条举报已经处理过');
      if (action === 'remove') {
        const t = db.prepare('SELECT * FROM tasks WHERE id=?').get(r.task_id);
        if (t && (t.status === 'open' || t.status === 'claimed' || t.status === 'submitted')) {
          moveCredits(t.owner_id, t.credits, '违规任务下架退回：' + t.title, t.id);
          db.prepare("UPDATE tasks SET status='cancelled', updated_at=? WHERE id=?").run(now(), t.id);
        }
      }
      db.prepare('UPDATE reports SET status=?, resolution=?, resolved_at=? WHERE id=?').run(action === 'remove' ? 'removed' : 'dismissed', action, now(), id);
    });
    res.json({ ok: true });
  }));

  // ---------- 静态文件 ----------
  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) return res.sendFile(path.join(staticDir, 'index.html'));
      next();
    });
  }

  app.use((req, res) => res.status(404).json({ error: '没有这个接口' }));

  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? '服务器出了点问题，请稍后再试' : err.message });
  });

  app.locals.db = db;
  return app;
}
