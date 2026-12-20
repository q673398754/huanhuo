import { Link } from 'react-router-dom';
import type { Task } from '../types';
import { deadlineText, serial } from '../format';
import { Stamp } from './Stamp';

export function Ticket({ task, large, animate }: { task: Task; large?: boolean; animate?: boolean }) {
  const owner = large ? (
    <Link to={`/u/${task.owner.id}`} className="text-ink underline decoration-rule underline-offset-3 hover:decoration-ink">
      {task.owner.name}
    </Link>
  ) : (
    <span className="text-ink">{task.owner.name}</span>
  );
  const card = (
    <article className={`ticket ${large ? 'ticket--lg' : ''}`}>
      <div className="ticket-stub">
        <div className="text-center">
          <div className="ticket-num">{task.credits}</div>
          <div className="mt-1 text-xs text-ink2">工分</div>
        </div>
        <div className="text-center">
          <div className="text-xs font-medium">{task.category}</div>
          <div className="ticket-serial mt-1">{serial(task.id)}</div>
        </div>
      </div>
      <div className="ticket-body">
        <div className="flex items-start justify-between gap-3">
          <h3 className={`${large ? 'text-2xl' : 'text-lg'} leading-snug`}>{task.title}</h3>
          <div className="shrink-0 pt-1">
            {task.status === 'open' ? (
              <span className="text-xs whitespace-nowrap text-ink2">待认领</span>
            ) : (
              <Stamp status={task.status} large={large} animate={animate} />
            )}
          </div>
        </div>
        <p className={`text-ink2 ${large ? 'text-base whitespace-pre-line' : 'text-sm line-clamp-2'}`}>{task.description}</p>
        {large && task.deliverable && (
          <p className="text-sm">
            <span className="text-ink2">交付要求：</span>
            {task.deliverable}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-ink2">
          <span>发布者 {owner}</span>
          {task.owner.rating !== null && <span className="num">{task.owner.rating.toFixed(1)} 分</span>}
          {task.worker && <span>认领者 {task.worker.name}</span>}
          <span className="num">{deadlineText(task.deadline)}</span>
        </div>
      </div>
    </article>
  );
  return large ? card : <Link to={`/tasks/${task.id}`} className="ticket-link block">{card}</Link>;
}
