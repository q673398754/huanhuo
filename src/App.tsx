import { useEffect } from 'react';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './auth';
import { Layout } from './components/Layout';
import { Admin } from './pages/Admin';
import { Login, Register } from './pages/Auth';
import { Home } from './pages/Home';
import { MyTasks } from './pages/MyTasks';
import { Profile } from './pages/Profile';
import { Publish } from './pages/Publish';
import { Rules } from './pages/Rules';
import { TaskDetail } from './pages/TaskDetail';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
      <h1 className="text-3xl">这里没有东西</h1>
      <p className="mt-3 text-sm text-ink2">地址可能写错了，或者这个任务已经被撤下。</p>
      <Link to="/" className="btn mt-6">回到任务大厅</Link>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <ScrollToTop />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="tasks/:id" element={<TaskDetail />} />
            <Route path="publish" element={<Publish />} />
            <Route path="me" element={<MyTasks />} />
            <Route path="u/:id" element={<Profile />} />
            <Route path="rules" element={<Rules />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="admin" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
