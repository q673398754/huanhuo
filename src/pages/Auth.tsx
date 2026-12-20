import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { IS_DEMO, api } from '../api';
import { useAuth } from '../auth';

export function Login() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setUser(await api.login(email, password));
      navigate(from);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="text-3xl">登录</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label className="label" htmlFor="email">邮箱</label>
          <input id="email" type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="password">密码</label>
          <input id="password" type="password" autoComplete="current-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {error && <p className="notice">{error}</p>}
        <button type="submit" className="btn w-full" disabled={busy}>{busy ? '正在登录……' : '登录'}</button>
      </form>
      {IS_DEMO && (
        <p className="mt-4 text-xs leading-relaxed text-ink2">
          演示账号：linxia@example.com，密码 huanhuo123。也可以直接用页面底部的“切换视角”。
        </p>
      )}
      <p className="mt-6 text-sm text-ink2">
        还没有账号？<Link to="/register" className="text-ink underline underline-offset-2">注册</Link>
      </p>
    </div>
  );
}

export function Register() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setUser(await api.register(name, email, password));
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="text-3xl">注册</h1>
      <p className="mt-2 text-sm text-ink2">注册后送 3 工分，够先发一个小任务。</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label className="label" htmlFor="name">昵称</label>
          <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={20} />
        </div>
        <div>
          <label className="label" htmlFor="email">邮箱</label>
          <input id="email" type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="password">密码（至少 8 位）</label>
          <input id="password" type="password" autoComplete="new-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
        </div>
        {error && <p className="notice">{error}</p>}
        <button type="submit" className="btn w-full" disabled={busy}>{busy ? '正在注册……' : '注册'}</button>
      </form>
      <p className="mt-6 text-sm text-ink2">
        已经有账号？<Link to="/login" className="text-ink underline underline-offset-2">登录</Link>
      </p>
    </div>
  );
}
