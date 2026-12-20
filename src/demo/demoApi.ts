// 演示模式：在浏览器里跑一份和后端同规则的数据副本，不连接任何服务器。
// 规则与 server/app.js 保持一致；数据存在 localStorage，可随时重置。
import data from '../../shared/demo-tasks.json';
import categories from '../../shared/categories.json';
import { checkContent } from '../../server/moderation.js';
import type { Api, LedgerItem, PublishInput, ReportItem, Review, Rules, Stats, Task, TaskQuery, TaskStatus, User, UserLite } from '../types';

const KEY = 'huanhuo-demo-v1';
const DAY = 86_400_000;

interface RawUser {
  id: number; email: string; name: string; role: string; bio: string; credits: number;
  ratingSum: number; ratingCount: number; completed: number; abandoned: number; createdAt: number;
}
interface RawTask {
  id: number; ownerId: number; workerId: number | null; title: string; description: string; category: string;
  credits: number; deliverable: string; deadline: number; status: TaskStatus; submission: string; feedback: string;
  submittedAt: number | null; acceptedAt: number | null; acceptedBy: string | null; createdAt: number; updatedAt: number;
}
interface RawReview { id: number; taskId: number; reviewerId: number; targetId: number; rating: number; comment: string; createdAt: number }
interface RawReport { id: number; taskId: number; reporterId: number; reason: string; status: 'pending' | 'dismissed' | 'removed'; createdAt: number }
interface State { users: RawUser[]; tasks: RawTask[]; ledger: (LedgerItem & { userId: number })[]; reviews: RawReview[]; reports: RawReport[]; meId: number | null; seq: number }

export const DEMO_RULES: Rules = {
  signupGrant: 3, autoAcceptDays: 7, maxActiveClaims: 5, dailyPublishLimit: 10,
  minCredits: 1, maxCredits: 20, maxDeadlineDays: 30, categories: categories as string[],
};

function build(now: number): State {
  const s: State = { users: [], tasks: [], ledger: [], reviews: [], reports: [], meId: null, seq: 1 };
  const idByName: Record<string, number> = {};
  const entries: { uid: number; delta: number; reason: string; taskId: number | null; at: number }[] = [];
  const move = (uid: number, delta: number, reason: string, taskId: number | null, at: number) => {
    entries.push({ uid, delta, reason, taskId, at });
  };
  data.users.forEach((u, i) => {
    const id = i + 1;
    const at = now - (30 - i) * DAY;
    idByName[u.name] = id;
    s.users.push({ id, email: u.email, name: u.name, role: u.role, bio: u.bio, credits: 0, ratingSum: 0, ratingCount: 0, completed: 0, abandoned: 0, createdAt: at });
    move(id, data.grant, '早期成员赠送工分', null, at);
  });
  data.tasks.forEach((t, i) => {
    const id = i + 1;
    const ownerId = idByName[t.owner];
    const workerId = t.worker ? idByName[t.worker] : null;
    const created = now - t.ago * DAY;
    const submittedAt = t.submission ? now - Math.max(0, t.ago - 1) * DAY - 3_600_000 : null;
    const acceptedAt = t.status === 'accepted' ? now - Math.max(0, t.ago - 2) * DAY : null;
    s.tasks.push({
      id, ownerId, workerId, title: t.title, description: t.description, category: t.category, credits: t.credits,
      deliverable: t.deliverable, deadline: created + 14 * DAY, status: t.status as TaskStatus,
      submission: t.submission || '', feedback: '', submittedAt, acceptedAt, acceptedBy: t.status === 'accepted' ? 'owner' : null,
      createdAt: created, updatedAt: acceptedAt || submittedAt || created,
    });
    move(ownerId, -t.credits, '发布任务冻结：' + t.title, id, created);
    if (t.status === 'cancelled') move(ownerId, t.credits, '撤销任务退回：' + t.title, id, now - (t.ago - 1) * DAY);
    if (t.status === 'accepted' && workerId) {
      move(workerId, t.credits, '完成任务：' + t.title, id, acceptedAt!);
      s.users.find((x) => x.id === workerId)!.completed += 1;
    }
    for (const r of t.reviews || []) {
      s.reviews.push({ id: s.seq++, taskId: id, reviewerId: idByName[r.from], targetId: idByName[r.to], rating: r.rating, comment: r.comment, createdAt: now - r.ago * DAY });
      const target = s.users.find((x) => x.id === idByName[r.to])!;
      target.ratingSum += r.rating;
      target.ratingCount += 1;
    }
  });
  // 账本按时间顺序落账，保证每行的余额和当时的时间对得上。
  entries.sort((a, b) => a.at - b.at);
  for (const e of entries) {
    const u = s.users.find((x) => x.id === e.uid)!;
    u.credits += e.delta;
    s.ledger.unshift({ id: s.seq++, userId: e.uid, delta: e.delta, balanceAfter: u.credits, reason: e.reason, taskId: e.taskId, createdAt: e.at });
  }
  s.meId = idByName['林夏'];
  return s;
}

function sweep(s: State) {
  const now = Date.now();
  for (const t of s.tasks) {
    if (t.status === 'submitted' && t.submittedAt && t.submittedAt <= now - DEMO_RULES.autoAcceptDays * DAY && t.workerId) {
      accept(s, t, 'auto');
    } else if (t.status === 'open' && t.deadline <= now) {
      move(s, t.ownerId, t.credits, '任务过期自动退回：' + t.title, t.id);
      t.status = 'cancelled';
      t.updatedAt = now;
    }
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch {}
  const s = build(Date.now());
  save(s);
  return s;
}
function save(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}
function commit<T>(s: State, fn: () => T): T {
  const r = fn();
  save(s);
  return r;
}

const userOf = (s: State, id: number) => s.users.find((x) => x.id === id);
function need(s: State): RawUser {
  const u = s.meId ? userOf(s, s.meId) : null;
  if (!u) throw new Error('请先登录');
  return u;
}
function find(s: State, id: number): RawTask {
  const t = s.tasks.find((x) => x.id === id);
  if (!t) throw new Error('任务不存在');
  return t;
}
function move(s: State, uid: number, delta: number, reason: string, taskId: number | null) {
  const u = userOf(s, uid)!;
  if (u.credits + delta < 0) throw new Error(`工分不足：需要 ${-delta}，当前可用 ${u.credits}`);
  u.credits += delta;
  s.ledger.unshift({ id: s.seq++, userId: uid, delta, balanceAfter: u.credits, reason, taskId, createdAt: Date.now() });
}
const frozenOf = (s: State, uid: number) =>
  s.tasks.filter((t) => t.ownerId === uid && ['open', 'claimed', 'submitted'].includes(t.status)).reduce((a, t) => a + t.credits, 0);
function lite(s: State, id: number): UserLite {
  const u = userOf(s, id)!;
  return { id, name: u.name, rating: u.ratingCount ? Number((u.ratingSum / u.ratingCount).toFixed(1)) : null, ratingCount: u.ratingCount, completed: u.completed, abandoned: u.abandoned };
}
function view(s: State, t: RawTask): Task {
  const { ownerId, workerId, ...rest } = t;
  return { ...rest, owner: lite(s, ownerId), worker: workerId ? lite(s, workerId) : null };
}
function toUser(s: State, u: RawUser): User {
  return {
    id: u.id, email: u.email, name: u.name, bio: u.bio, role: u.role, credits: u.credits, frozen: frozenOf(s, u.id),
    rating: u.ratingCount ? Number((u.ratingSum / u.ratingCount).toFixed(1)) : null, ratingCount: u.ratingCount,
    completed: u.completed, abandoned: u.abandoned, createdAt: u.createdAt,
  };
}
function accept(s: State, t: RawTask, by: string) {
  if (t.status !== 'submitted' || !t.workerId) throw new Error('任务不在待验收状态');
  move(s, t.workerId, t.credits, '完成任务：' + t.title, t.id);
  t.status = 'accepted';
  t.acceptedAt = Date.now();
  t.acceptedBy = by;
  t.updatedAt = Date.now();
  userOf(s, t.workerId)!.completed += 1;
}
const fail = (m: string): never => {
  throw new Error(m);
};

export const demoApi: Api = {
  me: async () => {
    const s = load();
    const u = s.meId ? userOf(s, s.meId) : null;
    return u ? toUser(s, u) : null;
  },
  login: async (email, password) => {
    const s = load();
    const u = s.users.find((x) => x.email === email.trim().toLowerCase());
    if (!u || password !== data.password) throw new Error('邮箱或密码不对');
    s.meId = u.id;
    save(s);
    return toUser(s, u);
  },
  register: async (name, email, password) => {
    const s = load();
    const n = name.trim();
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) fail('邮箱格式不正确');
    if (n.length < 2 || n.length > 20) fail('昵称需为 2–20 个字符');
    if (password.length < 8) fail('密码至少 8 位');
    if (checkContent(n)) fail('昵称包含违规内容');
    if (s.users.some((x) => x.email === e)) fail('这个邮箱已经注册过');
    const id = Math.max(0, ...s.users.map((x) => x.id)) + 1;
    const u: RawUser = { id, email: e, name: n, role: 'user', bio: '', credits: 0, ratingSum: 0, ratingCount: 0, completed: 0, abandoned: 0, createdAt: Date.now() };
    s.users.push(u);
    move(s, id, DEMO_RULES.signupGrant, '新用户赠送工分', null);
    s.meId = id;
    save(s);
    return toUser(s, u);
  },
  logout: async () => {
    const s = load();
    s.meId = null;
    save(s);
  },
  rules: async () => DEMO_RULES,
  stats: async () => {
    const s = load();
    return {
      open: s.tasks.filter((t) => t.status === 'open').length,
      completed: s.tasks.filter((t) => t.status === 'accepted').length,
      users: s.users.length,
      exchanged: s.tasks.filter((t) => t.status === 'accepted').reduce((a, t) => a + t.credits, 0),
    };
  },
  tasks: async (query: TaskQuery) => {
    const s = load();
    sweep(s);
    save(s);
    let list = s.tasks.slice();
    const status = query.status || 'open';
    if (status === 'active') list = list.filter((t) => ['open', 'claimed', 'submitted'].includes(t.status));
    else if (status !== 'all') list = list.filter((t) => t.status === status);
    if (query.category) list = list.filter((t) => t.category === query.category);
    if (query.q) {
      const q = query.q.toLowerCase();
      list = list.filter((t) => t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));
    }
    if (query.sort === 'credits') list.sort((a, b) => b.credits - a.credits || b.createdAt - a.createdAt);
    else if (query.sort === 'deadline') list.sort((a, b) => a.deadline - b.deadline);
    else list.sort((a, b) => b.createdAt - a.createdAt);
    const pageSize = 12;
    const page = Math.max(1, query.page || 1);
    return { items: list.slice((page - 1) * pageSize, page * pageSize).map((t) => view(s, t)), total: list.length, page, pageSize };
  },
  task: async (id) => {
    const s = load();
    sweep(s);
    save(s);
    const t = find(s, id);
    const me = s.meId ? userOf(s, s.meId) : null;
    return {
      task: view(s, t),
      reviews: s.reviews.filter((r) => r.taskId === id).map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, reviewer: { id: r.reviewerId, name: userOf(s, r.reviewerId)!.name }, targetId: r.targetId })),
      reportCount: me && me.role === 'admin' ? s.reports.filter((r) => r.taskId === id).length : undefined,
    };
  },
  publish: async (input: PublishInput) => {
    const s = load();
    const me = need(s);
    const { title, description, category, credits, deliverable, deadlineDays, agree } = input;
    if (title.trim().length < 4 || title.trim().length > 60) fail('标题需为 4–60 个字符');
    if (description.trim().length < 10 || description.trim().length > 2000) fail('任务说明需为 10–2000 个字符');
    if (!DEMO_RULES.categories.includes(category)) fail('请选择任务分类');
    if (!Number.isInteger(credits) || credits < DEMO_RULES.minCredits || credits > DEMO_RULES.maxCredits) fail(`工分需为 ${DEMO_RULES.minCredits}–${DEMO_RULES.maxCredits} 的整数`);
    if (!Number.isInteger(deadlineDays) || deadlineDays < 1 || deadlineDays > DEMO_RULES.maxDeadlineDays) fail(`期限需为 1–${DEMO_RULES.maxDeadlineDays} 天`);
    if (deliverable.length > 500) fail('交付要求不超过 500 个字符');
    if (!agree) fail('请先确认任务会在你自己的账号和额度内完成');
    const hit = checkContent(title + '\n' + description + '\n' + deliverable);
    if (hit) fail(`内容包含违规信息（${hit}），请修改后再发布`);
    return commit(s, () => {
      const today = s.tasks.filter((t) => t.ownerId === me.id && t.createdAt >= Date.now() - DAY).length;
      if (today >= DEMO_RULES.dailyPublishLimit) fail(`每天最多发布 ${DEMO_RULES.dailyPublishLimit} 个任务`);
      const now = Date.now();
      const id = Math.max(0, ...s.tasks.map((x) => x.id)) + 1;
      const t: RawTask = {
        id, ownerId: me.id, workerId: null, title: title.trim(), description: description.trim(), category, credits,
        deliverable: deliverable.trim(), deadline: now + deadlineDays * DAY, status: 'open', submission: '', feedback: '',
        submittedAt: null, acceptedAt: null, acceptedBy: null, createdAt: now, updatedAt: now,
      };
      s.tasks.push(t);
      move(s, me.id, -credits, '发布任务冻结：' + t.title, id);
      return view(s, t);
    });
  },
  claim: async (id) => {
    const s = load();
    const me = need(s);
    return commit(s, () => {
      const t = find(s, id);
      if (t.status !== 'open') fail('这个任务已经被认领或已结束');
      if (t.ownerId === me.id) fail('不能认领自己发布的任务');
      if (t.deadline <= Date.now()) fail('任务已过截止时间');
      const active = s.tasks.filter((x) => x.workerId === me.id && ['claimed', 'submitted'].includes(x.status)).length;
      if (active >= DEMO_RULES.maxActiveClaims) fail(`同时最多认领 ${DEMO_RULES.maxActiveClaims} 个任务，先交付或放弃一个`);
      t.status = 'claimed';
      t.workerId = me.id;
      t.updatedAt = Date.now();
      return view(s, t);
    });
  },
  submit: async (id, submission) => {
    const s = load();
    const me = need(s);
    const text = submission.trim();
    if (text.length < 5 || text.length > 5000) fail('交付说明需为 5–5000 个字符');
    const hit = checkContent(text);
    if (hit) fail(`交付说明包含违规内容（${hit}）`);
    return commit(s, () => {
      const t = find(s, id);
      if (t.status !== 'claimed') fail('任务不在进行中');
      if (t.workerId !== me.id) fail('只有认领人可以交付');
      t.status = 'submitted';
      t.submission = text;
      t.submittedAt = Date.now();
      t.updatedAt = Date.now();
      return view(s, t);
    });
  },
  accept: async (id) => {
    const s = load();
    const me = need(s);
    return commit(s, () => {
      const t = find(s, id);
      if (t.ownerId !== me.id) fail('只有发布人可以验收');
      accept(s, t, 'owner');
      return view(s, t);
    });
  },
  reject: async (id, feedback) => {
    const s = load();
    const me = need(s);
    if (feedback.trim().length < 5 || feedback.trim().length > 1000) fail('退回时请写明原因（5–1000 个字符）');
    return commit(s, () => {
      const t = find(s, id);
      if (t.ownerId !== me.id) fail('只有发布人可以退回');
      if (t.status !== 'submitted') fail('任务不在待验收状态');
      t.status = 'claimed';
      t.feedback = feedback.trim();
      t.updatedAt = Date.now();
      return view(s, t);
    });
  },
  cancel: async (id) => {
    const s = load();
    const me = need(s);
    return commit(s, () => {
      const t = find(s, id);
      if (t.ownerId !== me.id) fail('只有发布人可以撤销');
      if (t.status === 'open') {
        // 还没人认领，直接撤
      } else if (t.status === 'claimed' && t.deadline <= Date.now()) {
        userOf(s, t.workerId!)!.abandoned += 1;
      } else {
        fail('任务已被认领，只有逾期未交付时才能撤销');
      }
      move(s, t.ownerId, t.credits, '撤销任务退回：' + t.title, t.id);
      t.status = 'cancelled';
      t.updatedAt = Date.now();
      return view(s, t);
    });
  },
  abandon: async (id) => {
    const s = load();
    const me = need(s);
    return commit(s, () => {
      const t = find(s, id);
      if (t.workerId !== me.id) fail('只有认领人可以放弃');
      if (t.status !== 'claimed') fail('交付之后不能放弃，请等发布人验收');
      t.status = 'open';
      t.workerId = null;
      t.submission = '';
      t.updatedAt = Date.now();
      me.abandoned += 1;
      return view(s, t);
    });
  },
  report: async (id, reason) => {
    const s = load();
    const me = need(s);
    if (reason.trim().length < 5 || reason.trim().length > 500) fail('举报原因需为 5–500 个字符');
    find(s, id);
    if (s.reports.some((r) => r.taskId === id && r.reporterId === me.id)) fail('你已经举报过这个任务');
    commit(s, () => {
      s.reports.push({ id: s.seq++, taskId: id, reporterId: me.id, reason: reason.trim(), status: 'pending', createdAt: Date.now() });
    });
  },
  review: async (id, rating, comment) => {
    const s = load();
    const me = need(s);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail('评分需为 1–5 星');
    if (comment.length > 300) fail('评语不超过 300 个字符');
    const hit = checkContent(comment);
    if (hit) fail(`评语包含违规内容（${hit}）`);
    return commit(s, () => {
      const t = find(s, id);
      if (t.status !== 'accepted') fail('验收之后才能评价');
      const isOwner = t.ownerId === me.id;
      const isWorker = t.workerId === me.id;
      if (!isOwner && !isWorker) fail('只有任务双方可以评价');
      if (s.reviews.some((r) => r.taskId === id && r.reviewerId === me.id)) fail('你已经评价过了');
      const targetId = isOwner ? t.workerId! : t.ownerId;
      s.reviews.push({ id: s.seq++, taskId: id, reviewerId: me.id, targetId, rating, comment, createdAt: Date.now() });
      const target = userOf(s, targetId)!;
      target.ratingSum += rating;
      target.ratingCount += 1;
      return view(s, t);
    });
  },
  myTasks: async () => {
    const s = load();
    const me = need(s);
    const by = (a: RawTask, b: RawTask) => b.createdAt - a.createdAt;
    return {
      published: s.tasks.filter((t) => t.ownerId === me.id).sort(by).map((t) => view(s, t)),
      claimed: s.tasks.filter((t) => t.workerId === me.id).sort((a, b) => b.updatedAt - a.updatedAt).map((t) => view(s, t)),
    };
  },
  ledger: async () => {
    const s = load();
    const me = need(s);
    return { items: s.ledger.filter((l) => l.userId === me.id).sort((a, b) => b.createdAt - a.createdAt || b.id - a.id).slice(0, 200).map(({ userId: _uid, ...l }) => l), credits: me.credits, frozen: frozenOf(s, me.id) };
  },
  user: async (id) => {
    const s = load();
    const u = userOf(s, id);
    if (!u) throw new Error('用户不存在');
    return {
      user: toUser(s, u),
      reviews: s.reviews.filter((r) => r.targetId === id).sort((a, b) => b.createdAt - a.createdAt).map((r) => ({
        id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, taskTitle: find(s, r.taskId).title,
        reviewer: { id: r.reviewerId, name: userOf(s, r.reviewerId)!.name },
      })),
      published: s.tasks.filter((t) => t.ownerId === id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 10).map((t) => view(s, t)),
      worked: s.tasks.filter((t) => t.workerId === id).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 10).map((t) => view(s, t)),
    };
  },
  adminReports: async (status) => {
    const s = load();
    const me = need(s);
    if (me.role !== 'admin') fail('只有站长可以处理举报');
    return {
      items: s.reports.filter((r) => r.status === status).map((r) => {
        const t = find(s, r.taskId);
        return { id: r.id, reason: r.reason, status: r.status, createdAt: r.createdAt, taskId: t.id, taskTitle: t.title, taskStatus: t.status, credits: t.credits, reporter: { id: r.reporterId, name: userOf(s, r.reporterId)!.name } };
      }),
    };
  },
  resolveReport: async (id, action) => {
    const s = load();
    const me = need(s);
    if (me.role !== 'admin') fail('只有站长可以处理举报');
    commit(s, () => {
      const r = s.reports.find((x) => x.id === id);
      if (!r) throw new Error('举报不存在');
      if (r.status !== 'pending') fail('这条举报已经处理过');
      if (action === 'remove') {
        const t = find(s, r.taskId);
        if (['open', 'claimed', 'submitted'].includes(t.status)) {
          move(s, t.ownerId, t.credits, '违规任务下架退回：' + t.title, t.id);
          t.status = 'cancelled';
          t.updatedAt = Date.now();
        }
      }
      r.status = action === 'remove' ? 'removed' : 'dismissed';
    });
  },
};

export function demoPersonas(): { id: number; name: string }[] {
  return load().users.map((u) => ({ id: u.id, name: u.name }));
}
export function demoSwitch(id: number): User {
  const s = load();
  const u = userOf(s, id);
  if (!u) throw new Error('用户不存在');
  s.meId = id;
  save(s);
  return toUser(s, u);
}
export function demoReset(): User | null {
  const s = build(Date.now());
  save(s);
  const u = s.meId ? userOf(s, s.meId)! : null;
  return u ? toUser(s, u) : null;
}
