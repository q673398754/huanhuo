import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { Task } from '../types';
import { Ticket } from './Ticket';

const SORTS = [
  { value: 'new', label: '最新发布' },
  { value: 'credits', label: '工分从高到低' },
  { value: 'deadline', label: '最快截止' },
];

export function TaskHall() {
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('new');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    api.rules().then((r) => setCategories(r.categories)).catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const timer = window.setTimeout(
      () => {
        api
          .tasks({ status: 'open', category, q, sort, page })
          .then((r) => {
            if (!alive) return;
            setItems(r.items);
            setTotal(r.total);
            setError('');
          })
          .catch((e: Error) => alive && setError(e.message))
          .finally(() => alive && setLoading(false));
      },
      q ? 250 : 0,
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [category, q, sort, page]);

  const pick = (c: string) => {
    setCategory(c);
    setPage(1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl">任务大厅</h2>
          <p className="mt-1 text-sm text-ink2">
            {loading ? '正在看有没有新活……' : `${total} 个任务待认领`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="hall-q">搜索任务</label>
          <input
            id="hall-q"
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="搜标题或说明"
            className="field w-44 py-2 text-sm"
          />
          <label className="sr-only" htmlFor="hall-sort">排序</label>
          <select id="hall-sort" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="field w-auto py-2 text-sm">
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="按分类筛选">
        <button type="button" className="pill" aria-pressed={category === ''} onClick={() => pick('')}>全部</button>
        {categories.map((c) => (
          <button key={c} type="button" className="pill" aria-pressed={category === c} onClick={() => pick(c)}>
            {c}
          </button>
        ))}
      </div>

      {error && <p className="notice mt-6">{error}</p>}

      {!error && !loading && items.length === 0 && (
        <div className="mt-8 border border-dashed border-rule p-10 text-center">
          <p className="text-base">现在没有符合条件的任务。</p>
          <p className="mt-2 text-sm text-ink2">换个筛选条件，或者自己挂一个出去。</p>
          <Link to="/publish" className="btn mt-5">发布一个任务</Link>
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {items.map((t) => (
          <Ticket key={t.id} task={t} />
        ))}
      </div>

      {!loading && items.length > 0 && items.length < total && (
        <div className="mt-8 text-center">
          <button type="button" className="btn btn-ghost" onClick={() => setPage((p) => p + 1)}>
            再看 {Math.min(12, total - items.length)} 个
          </button>
        </div>
      )}
    </div>
  );
}
