import type { TaskStatus } from '../types';
import { STATUS_LABEL } from '../format';

const TONE: Record<TaskStatus, string> = {
  open: 'stamp--muted',
  claimed: 'stamp--indigo',
  submitted: 'stamp--harvest',
  accepted: '',
  cancelled: 'stamp--muted',
};

export function Stamp({ status, large, animate }: { status: TaskStatus; large?: boolean; animate?: boolean }) {
  return (
    <span key={status} className={`stamp ${TONE[status]} ${large ? 'stamp--lg' : ''} ${animate ? 'stamp-animate' : ''}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}
