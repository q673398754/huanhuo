import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { Ticket } from '../components/Ticket';
import { fmtDate } from '../format';
import type { LedgerItem, Task } from '../types';

type Tab = 'claimed' | 'published' | 'ledger';
const TABS: { key: Tab; label: string }[] = [
  { key: 'claimed', label: '我认领的' },
  { key: 'published', label: '我发布的' },
  { key: 'ledger', label: '工分账本' },
];

export function MyTasks() {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<Tab>('claimed');
  const [published, setPublished] = useState<Task[]>([]);
  const [claimed, setClaimed] = useState<Task[]>([]);
  const [ledger, setLedger] = useState<LedgerItem[]>([]);
  const [frozen, setFrozen] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    try {
      if (tab === 'ledger') {
        const r = await api.ledger();
        setLedger(r.items);
        setFrozen(r.frozen);
      } else {
        const r = await api.myTasks();
        setPublished(r.published);
        setClaimed(r.claimed);
      }
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [tab]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  if (!loading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <h1 className="text-3xl">我的任务</h1>
        <p className="mt-3 text-sm text-ink2">登录后可以看到你认领和发布的任务，以及工分账本。</p>
        <Link to="/login" state={{ from: '/me' }} className="btn mt-5">去登录</Link>
      </div>
    );
  }
  if (!user) return null;

  const list = tab === 'claimed' ? claimed : published;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl">我的任务</h1>
        {user && (
          <p className="text-sm text-ink2">
            可用 <span className="num text-ink">{user.credits}</span> 工分 · 冻结中 <span className="num text-ink">{tab === 'ledger' ? frozen : user.frozen}</span>
          </p>
        )}
      </div>

      <div className="mt-6 flex gap-6 border-b border-rule" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 pb-2 text-sm transition-colors ${tab === t.key ? 'border-cinnabar font-medium text-ink' : 'border-transparent text-ink2 hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="notice mt-6">{error}</p>}

      {tab !== 'ledger' && !busy && !error && list.length === 0 && (
        <div className="mt-8 border border-dashed border-rule p-10 text-center">
          <p className="text-base">{tab === 'claimed' ? '你还没有认领任何任务。' : '你还没有发布过任务。'}</p>
          <Link to={tab === 'claimed' ? '/' : '/publish'} className="btn mt-5">{tab === 'claimed' ? '去任务大厅看看' : '发布一个任务'}</Link>
        </div>
      )}

      {tab !== 'ledger' && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {list.map((t) => <Ticket key={t.id} task={t} />)}
        </div>
      )}

      {tab === 'ledger' && (
        <div className="mt-6">
          <p className="text-sm text-ink2">工分只能靠完成任务获得，不能充值、提现或转让。</p>
          <div className="mt-4">
            {ledger.map((l) => (
              <div key={l.id} className="ledger-row text-sm">
                <div>
                  <p>{l.reason}</p>
                  <p className="num mt-0.5 text-xs text-ink2">{fmtDate(l.createdAt)}</p>
                </div>
                <span className={`num self-center font-medium ${l.delta > 0 ? 'text-indigo' : 'text-cinnabar'}`}>{l.delta > 0 ? '+' : ''}{l.delta}</span>
                <span className="num self-center text-ink2">余额 {l.balanceAfter}</span>
              </div>
            ))}
            {!busy && ledger.length === 0 && <p className="mt-6 text-sm text-ink2">账本还是空的。</p>}
          </div>
        </div>
      )}
    </div>
  );
}
