import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { Ticket } from '../components/Ticket';
import type { Task } from '../types';

const DAY = 86_400_000;
const QUICK = [1, 2, 3, 5, 10];

export function Publish() {
  const { user, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [credits, setCredits] = useState(3);
  const [deadlineDays, setDeadlineDays] = useState(7);
  const [description, setDescription] = useState('');
  const [deliverable, setDeliverable] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.rules().then((r) => {
      setCategories(r.categories);
      setCategory(r.categories[0]);
    }).catch(() => {});
  }, []);

  if (!loading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <h1 className="text-3xl">发布任务</h1>
        <p className="mt-3 text-sm text-ink2">发布任务需要先登录，因为工分要记在你的账上。</p>
        <Link to="/login" state={{ from: '/publish' }} className="btn mt-5">去登录</Link>
      </div>
    );
  }
  if (!user) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const t = await api.publish({ title, description, category, credits, deliverable, deadlineDays, agree });
      await refresh();
      navigate(`/tasks/${t.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const preview: Task = {
    id: 0, title: title.trim() || '任务标题会出现在这里', description: description.trim() || '任务说明会出现在这里，写清楚要做什么、有什么材料。',
    category: category || '分类', credits, deliverable, deadline: Date.now() + deadlineDays * DAY, status: 'open',
    submission: '', feedback: '', submittedAt: null, acceptedAt: null, acceptedBy: null, createdAt: Date.now(), updatedAt: Date.now(),
    owner: { id: user.id, name: user.name, rating: user.rating, ratingCount: user.ratingCount, completed: user.completed, abandoned: user.abandoned },
    worker: null,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl">发布任务</h1>
      <p className="mt-2 text-sm text-ink2">你现在的可用工分是 <span className="num text-ink">{user.credits}</span>。发布时先冻结，验收后转给完成的人。</p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_1fr]">
        <form onSubmit={submit} className="space-y-5">
          <div>
            <label className="label" htmlFor="title">标题</label>
            <input id="title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="一句话说清要做什么" />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="category">分类</label>
              <select id="category" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="deadline">期限</label>
              <select id="deadline" className="field" value={deadlineDays} onChange={(e) => setDeadlineDays(Number(e.target.value))}>
                {[1, 3, 7, 14, 30].map((d) => <option key={d} value={d}>{d} 天内交付</option>)}
              </select>
            </div>
          </div>
          <div>
            <span className="label">工分</span>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK.map((n) => (
                <button key={n} type="button" className="pill num" aria-pressed={credits === n} onClick={() => setCredits(n)}>{n}</button>
              ))}
              <input
                type="number"
                min={1}
                max={20}
                value={credits}
                onChange={(e) => setCredits(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="field num w-20 py-1.5 text-sm"
                aria-label="自定义工分"
              />
              <span className="hint">1–20。活越费事，给得越多。</span>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="description">任务说明</label>
            <textarea id="description" className="field min-h-36" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} placeholder="要做什么、有什么材料、有什么限制。写清楚能省掉来回追问。" />
          </div>
          <div>
            <label className="label" htmlFor="deliverable">交付要求</label>
            <input id="deliverable" className="field" value={deliverable} onChange={(e) => setDeliverable(e.target.value)} maxLength={500} placeholder="例如：Markdown 文件，术语按术语表统一" />
          </div>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 accent-ink" />
            <span>这个任务会在我自己的账号和额度内完成，不涉及共享、出借或买卖任何账号与密钥。</span>
          </label>
          {error && <p className="notice">{error}</p>}
          <button type="submit" className="btn" disabled={busy}>{busy ? '正在发布……' : '发布任务'}</button>
        </form>

        <div>
          <p className="eyebrow">工票预览</p>
          <div className="mt-3">
            <Ticket task={preview} large />
          </div>
          <p className="hint mt-3">发布后这张工票会挂到任务大厅，认领和验收的每一步都会盖上印章。</p>
        </div>
      </div>
    </div>
  );
}
