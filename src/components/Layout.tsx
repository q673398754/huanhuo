import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { IS_DEMO, api } from '../api';
import { useAuth } from '../auth';
import { DemoBar } from './DemoBar';

const NAV = [
  { to: '/', label: '任务大厅', end: true },
  { to: '/publish', label: '发布任务' },
  { to: '/me', label: '我的任务' },
  { to: '/rules', label: '规则' },
];

export function Layout() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const logout = async () => {
    await api.logout();
    setUser(null);
    navigate('/');
  };

  return (
    <div className={`flex min-h-screen flex-col ${IS_DEMO ? 'pb-16' : ''}`}>
      <header className="sticky top-0 z-20 border-b border-rule bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-3">
            <span className="seal px-2 py-1 text-lg leading-none">换活</span>
            <span className="hidden text-sm text-ink2 sm:inline">任务换任务</span>
          </Link>
          <nav className="hidden items-center gap-6 md:flex" aria-label="主导航">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) => `text-sm transition-colors ${isActive ? 'font-medium text-ink underline decoration-cinnabar decoration-2 underline-offset-6' : 'text-ink2 hover:text-ink'}`}
              >
                {n.label}
              </NavLink>
            ))}
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={({ isActive }) => `text-sm ${isActive ? 'font-medium text-ink' : 'text-ink2 hover:text-ink'}`}>
                举报
              </NavLink>
            )}
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <Link to={`/u/${user.id}`} className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{user.name}</span>
                  <span className="num rounded-sm bg-stub px-2 py-0.5 text-xs">{user.credits} 工分</span>
                </Link>
                <button type="button" onClick={logout} className="text-sm text-ink2 hover:text-ink">退出</button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-sm text-ink2 hover:text-ink">登录</Link>
                <Link to="/register" className="btn btn-sm">注册</Link>
              </>
            )}
          </div>
        </div>
        <nav className="flex gap-5 overflow-x-auto border-t border-rule px-4 py-2 md:hidden" aria-label="移动端导航">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `shrink-0 text-sm ${isActive ? 'font-medium text-ink' : 'text-ink2'}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-rule">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-xs text-ink2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>换活 · 任务换任务的撮合社区。工分只在社区内流转，不提现、不转让。</p>
          <p>所有任务都在你自己的账号和额度内完成，平台不托管任何模型凭据。</p>
        </div>
      </footer>

      {IS_DEMO && <DemoBar />}
    </div>
  );
}
