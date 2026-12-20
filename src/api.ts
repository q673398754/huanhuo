import type { Api, LedgerItem, ReportItem, Review, Rules, Stats, Task, TaskQuery, User, PublishInput } from './types';
import { demoApi } from './demo/demoApi';

export const IS_DEMO = import.meta.env.VITE_DEMO === '1';

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch('/api' + path, {
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || '请求失败，请稍后再试');
  return data as T;
}

const post = <T>(path: string, body?: unknown) =>
  req<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

const httpApi: Api = {
  me: () => req<{ user: User | null }>('/auth/me').then((r) => r.user),
  login: (email, password) => post<{ user: User }>('/auth/login', { email, password }).then((r) => r.user),
  register: (name, email, password) => post<{ user: User }>('/auth/register', { name, email, password }).then((r) => r.user),
  logout: () => post<{ ok: boolean }>('/auth/logout').then(() => undefined),
  rules: () => req<Rules>('/rules'),
  stats: () => req<Stats>('/stats'),
  tasks: (query: TaskQuery) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') p.set(k, String(v));
    return req<{ items: Task[]; total: number; page: number; pageSize: number }>('/tasks?' + p.toString());
  },
  task: (id) => req<{ task: Task; reviews: Review[]; reportCount?: number }>(`/tasks/${id}`),
  publish: (input: PublishInput) => post<{ task: Task }>('/tasks', input).then((r) => r.task),
  claim: (id) => post<{ task: Task }>(`/tasks/${id}/claim`).then((r) => r.task),
  submit: (id, submission) => post<{ task: Task }>(`/tasks/${id}/submit`, { submission }).then((r) => r.task),
  accept: (id) => post<{ task: Task }>(`/tasks/${id}/accept`).then((r) => r.task),
  reject: (id, feedback) => post<{ task: Task }>(`/tasks/${id}/reject`, { feedback }).then((r) => r.task),
  cancel: (id) => post<{ task: Task }>(`/tasks/${id}/cancel`).then((r) => r.task),
  abandon: (id) => post<{ task: Task }>(`/tasks/${id}/abandon`).then((r) => r.task),
  report: (id, reason) => post<{ ok: boolean }>(`/tasks/${id}/report`, { reason }).then(() => undefined),
  review: (id, rating, comment) => post<{ task: Task }>(`/tasks/${id}/review`, { rating, comment }).then((r) => r.task),
  myTasks: () => req<{ published: Task[]; claimed: Task[] }>('/me/tasks'),
  ledger: () => req<{ items: LedgerItem[]; credits: number; frozen: number }>('/me/ledger'),
  user: (id) => req<{ user: User; reviews: Review[]; published: Task[]; worked: Task[] }>(`/users/${id}`),
  adminReports: (status) => req<{ items: ReportItem[] }>(`/admin/reports?status=${status}`),
  resolveReport: (id, action) => post<{ ok: boolean }>(`/admin/reports/${id}/resolve`, { action }).then(() => undefined),
};

export const api: Api = IS_DEMO ? demoApi : httpApi;
