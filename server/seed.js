import fs from 'node:fs';
import { openDb } from './db.js';
import { hashPassword } from './auth.js';

const DAY = 86_400_000;
const DATA = JSON.parse(fs.readFileSync(new URL('../shared/demo-tasks.json', import.meta.url), 'utf8'));

// 演示数据：只在数据库为空时灌入。密码统一为 DATA.password，仅用于本地体验。
export function seedDemo(db, now = Date.now()) {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return false;

  const pw = hashPassword(DATA.password);
  const uid = {};
  const entries = [];
  const insUser = db.prepare('INSERT INTO users(email,name,password_hash,credits,role,bio,created_at) VALUES (?,?,?,0,?,?,?)');
  DATA.users.forEach((u, i) => {
    const at = now - (30 - i) * DAY;
    const info = insUser.run(u.email, u.name, pw, u.role, u.bio, at);
    uid[u.name] = Number(info.lastInsertRowid);
    entries.push({ user: uid[u.name], delta: DATA.grant, reason: '早期成员赠送工分', taskId: null, at });
  });

  const insTask = db.prepare(
    'INSERT INTO tasks(owner_id,title,description,category,credits,deliverable,deadline,status,worker_id,submission,submitted_at,accepted_at,accepted_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  DATA.tasks.forEach((t) => {
    const created = now - t.ago * DAY;
    const submittedAt = t.submission ? now - Math.max(0, t.ago - 1) * DAY - 3_600_000 : null;
    const acceptedAt = t.status === 'accepted' ? now - Math.max(0, t.ago - 2) * DAY : null;
    const info = insTask.run(
      uid[t.owner], t.title, t.description, t.category, t.credits, t.deliverable, created + 14 * DAY, t.status,
      t.worker ? uid[t.worker] : null, t.submission || '', submittedAt, acceptedAt, t.status === 'accepted' ? 'owner' : null,
      created, acceptedAt || submittedAt || created,
    );
    const id = Number(info.lastInsertRowid);
    entries.push({ user: uid[t.owner], delta: -t.credits, reason: '发布任务冻结：' + t.title, taskId: id, at: created });
    if (t.status === 'cancelled') entries.push({ user: uid[t.owner], delta: t.credits, reason: '撤销任务退回：' + t.title, taskId: id, at: now - (t.ago - 1) * DAY });
    if (t.status === 'accepted') {
      entries.push({ user: uid[t.worker], delta: t.credits, reason: '完成任务：' + t.title, taskId: id, at: acceptedAt });
      db.prepare('UPDATE users SET completed = completed + 1 WHERE id=?').run(uid[t.worker]);
    }
    for (const r of t.reviews || []) {
      db.prepare('INSERT INTO reviews(task_id,reviewer_id,target_id,rating,comment,created_at) VALUES (?,?,?,?,?,?)')
        .run(id, uid[r.from], uid[r.to], r.rating, r.comment, now - r.ago * DAY);
      db.prepare('UPDATE users SET rating_sum = rating_sum + ?, rating_count = rating_count + 1 WHERE id=?').run(r.rating, uid[r.to]);
    }
  });

  // 账本按时间顺序落账，保证每行的余额和当时的时间对得上。
  entries.sort((a, b) => a.at - b.at);
  const bal = {};
  const insLedger = db.prepare('INSERT INTO ledger(user_id,delta,balance_after,reason,task_id,created_at) VALUES (?,?,?,?,?,?)');
  for (const e of entries) {
    bal[e.user] = (bal[e.user] ?? 0) + e.delta;
    db.prepare('UPDATE users SET credits=? WHERE id=?').run(bal[e.user], e.user);
    insLedger.run(e.user, e.delta, bal[e.user], e.reason, e.taskId, e.at);
  }
  return true;
}

if (process.argv[1]?.endsWith('seed.js')) {
  const db = openDb(process.env.DB_PATH || './data/huanhuo.db');
  console.log(seedDemo(db) ? '演示数据已灌入' : '数据库里已有数据，跳过');
}
