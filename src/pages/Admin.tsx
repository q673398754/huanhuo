import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { fmtDate } from '../format';
import type { ReportItem } from '../types';

export function Admin() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<ReportItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.adminReports('pending');
      setItems(r.items);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') void load();
  }, [user, load]);

  if (!loading && user?.role !== 'admin') {
    return <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6"><p className="notice">只有站长可以处理举报。</p></div>;
  }

  const resolve = async (id: number, action: 'dismiss' | 'remove') => {
    setBusy(true);
    try {
      await api.resolveReport(id, action);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl">待处理的举报</h1>
      {error && <p className="notice mt-4">{error}</p>}
      {!error && items.length === 0 && <p className="mt-4 text-sm text-ink2">没有待处理的举报。</p>}
      <ul className="mt-6 space-y-4">
        {items.map((r) => (
          <li key={r.id} className="border border-rule bg-face p-4">
            <p className="text-sm">
              <Link to={`/tasks/${r.taskId}`} className="font-medium underline underline-offset-2">{r.taskTitle}</Link>
              <span className="num ml-2 text-xs text-ink2">{r.credits} 工分 · {r.taskStatus}</span>
            </p>
            <p className="mt-2 text-sm text-ink2">{r.reason}</p>
            <p className="mt-1 text-xs text-ink2">举报人 {r.reporter.name} · {fmtDate(r.createdAt)}</p>
            <div className="mt-3 flex gap-3">
              <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => resolve(r.id, 'remove')}>下架并退回工分</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => resolve(r.id, 'dismiss')}>驳回</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
