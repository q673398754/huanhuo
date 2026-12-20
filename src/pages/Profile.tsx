import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import { Ticket } from '../components/Ticket';
import { fmtDay } from '../format';
import type { Review, Task, User } from '../types';

export function Profile() {
  const { id } = useParams();
  const [user, setUser] = useState<User | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [published, setPublished] = useState<Task[]>([]);
  const [worked, setWorked] = useState<Task[]>([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'worked' | 'published'>('worked');

  useEffect(() => {
    api.user(Number(id))
      .then((r) => {
        setUser(r.user);
        setReviews(r.reviews);
        setPublished(r.published);
        setWorked(r.worked);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  if (error) return <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6"><p className="notice">{error}</p></div>;
  if (!user) return <div className="mx-auto max-w-4xl px-4 py-16 text-sm text-ink2 sm:px-6">正在翻开这个人的账本……</div>;

  const list = tab === 'worked' ? worked : published;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-3xl">{user.name}</h1>
          <p className="mt-2 max-w-xl text-sm text-ink2">{user.bio || '这个人还没写自我介绍。'}</p>
        </div>
        <dl className="flex gap-8">
          <div>
            <dt className="text-xs text-ink2">评分</dt>
            <dd className="num mt-1 text-2xl font-bold">{user.rating === null ? '—' : user.rating.toFixed(1)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink2">完成</dt>
            <dd className="num mt-1 text-2xl font-bold">{user.completed}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink2">放弃</dt>
            <dd className="num mt-1 text-2xl font-bold">{user.abandoned}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_320px]">
        <div>
          <div className="flex gap-6 border-b border-rule" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'worked'} onClick={() => setTab('worked')} className={`-mb-px border-b-2 pb-2 text-sm ${tab === 'worked' ? 'border-cinnabar font-medium text-ink' : 'border-transparent text-ink2'}`}>
              替人做的（{worked.length}）
            </button>
            <button type="button" role="tab" aria-selected={tab === 'published'} onClick={() => setTab('published')} className={`-mb-px border-b-2 pb-2 text-sm ${tab === 'published' ? 'border-cinnabar font-medium text-ink' : 'border-transparent text-ink2'}`}>
              发布的（{published.length}）
            </button>
          </div>
          <div className="mt-6 grid gap-4">
            {list.map((t) => <Ticket key={t.id} task={t} />)}
            {list.length === 0 && <p className="text-sm text-ink2">这里还是空的。</p>}
          </div>
        </div>

        <aside>
          <h2 className="text-xl">收到的评价</h2>
          {reviews.length === 0 && <p className="mt-2 text-sm text-ink2">还没有收到评价。</p>}
          <ul className="mt-4 space-y-4">
            {reviews.map((r) => (
              <li key={r.id} className="border-l-2 border-rule pl-3">
                <p className="text-sm">
                  <span className="font-medium">{r.reviewer.name}</span>
                  <span className="num ml-2 text-xs text-ink2">{r.rating} / 5</span>
                </p>
                {r.comment && <p className="mt-1 text-sm text-ink2">{r.comment}</p>}
                <p className="mt-1 text-xs text-ink2">{r.taskTitle} · {fmtDay(r.createdAt)}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
