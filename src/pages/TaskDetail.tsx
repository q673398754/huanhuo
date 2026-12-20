import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { Ticket } from '../components/Ticket';
import { fmtDate, fmtDay, fromNow } from '../format';
import type { Review, Task } from '../types';

type Notice = { text: string; ok: boolean } | null;

export function TaskDetail() {
  const { id } = useParams();
  const { user, refresh } = useAuth();
  const [task, setTask] = useState<Task | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [submission, setSubmission] = useState('');
  const [feedback, setFeedback] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reason, setReason] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await api.task(Number(id));
      setTask(r.task);
      setReviews(r.reviews);
    } catch (e) {
      setNotice({ text: (e as Error).message, ok: false });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, okText: string, after?: () => void) => {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ text: okText, ok: true });
      after?.();
      await load();
      await refresh();
    } catch (e) {
      setNotice({ text: (e as Error).message, ok: false });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="mx-auto max-w-4xl px-4 py-16 text-sm text-ink2 sm:px-6">正在取出这张工票……</div>;
  if (!task) return <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6"><p className="notice">{notice?.text || '任务不存在'}</p><Link to="/" className="btn btn-ghost mt-4">回到任务大厅</Link></div>;

  const isOwner = user?.id === task.owner.id;
  const isWorker = !!user && !!task.worker && user.id === task.worker.id;
  const overdue = task.deadline <= Date.now();
  const myReview = user ? reviews.find((r) => r.reviewer.id === user.id) : undefined;

  const steps = [
    { label: '发布', done: true, sub: `${fmtDay(task.createdAt)} · ${task.owner.name}` },
    { label: '认领', done: !!task.worker, sub: task.worker ? task.worker.name : '等一个人接' },
    { label: '交付', done: !!task.submittedAt, sub: task.submittedAt ? fmtDay(task.submittedAt) : '还没交' },
    { label: '验收', done: task.status === 'accepted', sub: task.status === 'accepted' ? (task.acceptedBy === 'auto' ? '自动验收' : fmtDay(task.acceptedAt || task.updatedAt)) : '等发布者确认' },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Link to="/" className="text-sm text-ink2 hover:text-ink">← 任务大厅</Link>

      <div className="mt-4">
        <Ticket task={task} large animate />
      </div>

      {task.status === 'cancelled' && <p className="notice mt-4">这个任务已撤销，冻结的工分已经退回发布者。</p>}

      <ol className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="任务进度">
        {steps.map((s, i) => (
          <li key={s.label} className={`border-t-2 pt-2 ${s.done ? 'border-ink' : 'border-rule'}`}>
            <span className="num text-xs text-ink2">{i + 1}</span>
            <span className="ml-1.5 text-sm font-medium">{s.label}</span>
            <p className="mt-0.5 text-xs text-ink2">{s.sub}</p>
          </li>
        ))}
      </ol>

      {notice && <p className={`notice mt-6 ${notice.ok ? 'notice--ok' : ''}`} role="status">{notice.text}</p>}

      {task.feedback && task.status === 'claimed' && (
        <div className="mt-6 border border-rule bg-face p-4">
          <p className="text-xs text-ink2">发布者退回了这次交付</p>
          <p className="mt-1 text-sm">{task.feedback}</p>
        </div>
      )}

      {task.submission && (task.status === 'submitted' || task.status === 'accepted') && (
        <div className="mt-6 border border-rule bg-face p-4">
          <p className="text-xs text-ink2">交付内容 · {fmtDate(task.submittedAt || task.updatedAt)}</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{task.submission}</p>
        </div>
      )}

      <section className="mt-8">
        {!user && task.status === 'open' && (
          <p className="text-sm text-ink2">
            <Link to="/login" className="text-ink underline underline-offset-2">登录</Link>后可以认领这个任务。
          </p>
        )}

        {!user && task.status !== 'open' && <p className="text-sm text-ink2">登录后可以查看自己能做什么。</p>}

        {user && task.status === 'open' && !isOwner && (
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.claim(task.id), '已认领。做完在下面交付。')}>
              认领这个任务
            </button>
            <span className="text-sm text-ink2">验收后你会收到 {task.credits} 工分</span>
          </div>
        )}

        {user && task.status === 'open' && isOwner && (
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => act(() => api.cancel(task.id), '任务已撤销，工分已退回。')}>
              撤销任务
            </button>
            <span className="text-sm text-ink2">还没人认领，现在撤销会退回 {task.credits} 工分。</span>
          </div>
        )}

        {user && task.status === 'claimed' && isWorker && (
          <div>
            <label className="label" htmlFor="submission">交付说明</label>
            <textarea
              id="submission"
              className="field min-h-32"
              value={submission}
              onChange={(e) => setSubmission(e.target.value)}
              placeholder="写下你交付了什么、放在哪里、怎么验证。"
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.submit(task.id, submission), '已交付，等发布者验收。', () => setSubmission(''))}>
                提交交付
              </button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => act(() => api.abandon(task.id), '已放弃认领，任务重新开放。')}>
                放弃认领
              </button>
              <span className="text-sm text-ink2">交付后发布者有 7 天验收。</span>
            </div>
          </div>
        )}

        {user && task.status === 'claimed' && isOwner && (
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-sm text-ink2">
              {task.worker?.name} 正在做，{overdue ? '已经过了截止时间。' : `${fromNow(task.deadline)}截止。`}
            </p>
            {overdue && (
              <button type="button" className="btn btn-danger" disabled={busy} onClick={() => act(() => api.cancel(task.id), '任务已撤销，工分已退回。')}>
                逾期撤销
              </button>
            )}
          </div>
        )}

        {user && task.status === 'submitted' && isOwner && (
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.accept(task.id), `已验收，${task.credits} 工分转给了 ${task.worker?.name}。`)}>
                验收通过
              </button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setShowReject((v) => !v)}>
                退回重做
              </button>
              <span className="text-sm text-ink2">{fmtDay((task.submittedAt || 0) + 7 * 86_400_000)} 之前不处理，将自动验收。</span>
            </div>
            {showReject && (
              <div className="mt-4">
                <label className="label" htmlFor="feedback">退回原因（写清楚哪里不符合要求）</label>
                <textarea id="feedback" className="field min-h-24" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
                <button type="button" className="btn btn-ghost mt-3" disabled={busy} onClick={() => act(() => api.reject(task.id, feedback), '已退回，等对方修改后重新交付。', () => { setFeedback(''); setShowReject(false); })}>
                  确认退回
                </button>
              </div>
            )}
          </div>
        )}

        {user && task.status === 'submitted' && isWorker && (
          <p className="text-sm text-ink2">{fmtDay((task.submittedAt || 0) + 7 * 86_400_000)} 之前没有处理，会自动验收。</p>
        )}

        {task.status === 'accepted' && (
          <div className="mt-2">
            <h2 className="text-xl">评价</h2>
            {reviews.length === 0 && <p className="mt-2 text-sm text-ink2">还没有人评价。</p>}
            <ul className="mt-3 space-y-3">
              {reviews.map((r) => (
                <li key={r.id} className="border-l-2 border-rule pl-3">
                  <p className="text-sm">
                    <span className="font-medium">{r.reviewer.name}</span>
                    <span className="num ml-2 text-xs text-ink2">{r.rating} / 5</span>
                  </p>
                  {r.comment && <p className="mt-1 text-sm text-ink2">{r.comment}</p>}
                </li>
              ))}
            </ul>
            {user && (isOwner || isWorker) && !myReview && (
              <div className="mt-5 border border-rule bg-face p-4">
                <p className="text-sm font-medium">给{isOwner ? task.worker?.name : task.owner.name}一个评价</p>
                <div className="mt-3 flex gap-2" role="radiogroup" aria-label="评分">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={rating === n} onClick={() => setRating(n)} className="pill num" aria-pressed={rating === n}>
                      {n}
                    </button>
                  ))}
                </div>
                <label className="label mt-3" htmlFor="comment">评语（可不填）</label>
                <input id="comment" className="field" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} />
                <button type="button" className="btn mt-3" disabled={busy} onClick={() => act(() => api.review(task.id, rating, comment), '评价已发布。', () => setComment(''))}>
                  发布评价
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {user && !isOwner && !isWorker && task.status !== 'cancelled' && (
        <div className="mt-10 border-t border-rule pt-4">
          <button type="button" className="text-sm text-ink2 underline underline-offset-2 hover:text-ink" onClick={() => setShowReport((v) => !v)}>
            举报这个任务
          </button>
          {showReport && (
            <div className="mt-3">
              <label className="label" htmlFor="reason">举报原因</label>
              <textarea id="reason" className="field min-h-20" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="说明它违反了哪条规则。举报只有站长能看到。" />
              <button type="button" className="btn btn-danger mt-3" disabled={busy} onClick={() => act(() => api.report(task.id, reason), '举报已提交，站长会处理。', () => { setReason(''); setShowReport(false); })}>
                提交举报
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
