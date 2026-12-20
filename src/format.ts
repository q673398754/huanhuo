import type { TaskStatus } from './types';

const DAY = 86_400_000;

export const STATUS_LABEL: Record<TaskStatus, string> = {
  open: '待认领',
  claimed: '进行中',
  submitted: '待验收',
  accepted: '已验收',
  cancelled: '已撤销',
};

export function fmtDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fmtDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export function fromNow(ms: number, now = Date.now()): string {
  const diff = ms - now;
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60_000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return diff > 0 ? `${mins} 分钟后` : `${mins} 分钟前`;
  const hours = Math.round(abs / 3_600_000);
  if (hours < 24) return diff > 0 ? `${hours} 小时后` : `${hours} 小时前`;
  const days = Math.round(abs / DAY);
  return diff > 0 ? `${days} 天后` : `${days} 天前`;
}

export function deadlineText(deadline: number, now = Date.now()): string {
  return deadline > now ? `${fromNow(deadline, now)}截止` : `已过截止时间`;
}

export function serial(id: number): string {
  return '№ ' + String(id).padStart(4, '0');
}

export function stars(rating: number | null): string {
  if (rating === null) return '暂无评分';
  return `${rating.toFixed(1)} 分 · `;
}
