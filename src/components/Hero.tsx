import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Task, TaskStatus } from '../types';
import { Ticket } from './Ticket';

const DAY = 86_400_000;

const STEPS: { status: TaskStatus; label: string; note: string }[] = [
  { status: 'open', label: '发布', note: '陈墨挂出任务，3 工分从账上冻结' },
  { status: 'claimed', label: '认领', note: '林夏用自己的账号接下任务' },
  { status: 'submitted', label: '交付', note: '林夏把整理好的纪要交回去' },
  { status: 'accepted', label: '验收', note: '陈墨验收，3 工分记入林夏的账本' },
];

const SAMPLE: Task = {
  id: 7, title: '把会议录音整理成带小标题的纪要',
  description: '一段 45 分钟的产品周会录音，有现成的转写文本。需要删掉口头语，按议题分段，每段加小标题。',
  category: '写作', credits: 3, deliverable: 'Markdown，结尾附待办清单。', deadline: Date.now() + 12 * DAY,
  status: 'open', submission: '', feedback: '', submittedAt: null, acceptedAt: null, acceptedBy: null,
  createdAt: Date.now(), updatedAt: Date.now(),
  owner: { id: 4, name: '陈墨', rating: 5, ratingCount: 1, completed: 0, abandoned: 0 },
  worker: null,
};

export function Hero() {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setStep((s) => (s + 1) % STEPS.length), 2000);
    return () => window.clearInterval(id);
  }, [paused]);

  const current = STEPS[step];
  const demo: Task = {
    ...SAMPLE,
    status: current.status,
    worker: current.status === 'open' ? null : { id: 2, name: '林夏', rating: 5, ratingCount: 1, completed: 1, abandoned: 0 },
  };

  return (
    <section className="border-b border-rule">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14 lg:py-20">
        <div>
          <p className="eyebrow">任务换任务 · 不用钱</p>
          <h1 className="mt-4 text-4xl leading-[1.15] sm:text-5xl lg:text-[3.4rem]">你替我干一回，<br />我替你干一回。</h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink2 sm:text-lg">
            把闲下来时能做的活挂出去，换成忙不过来时别人替你做的活。工分只在社区里流转，不提现、不转让。
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#hall" className="btn">去任务大厅</a>
            <Link to="/publish" className="btn btn-ghost">发布一个任务</Link>
          </div>
          <dl className="mt-9 grid gap-4 border-t border-rule pt-6 sm:grid-cols-3">
            <div>
              <dt className="text-sm font-medium">只用你自己的账号</dt>
              <dd className="mt-1 text-xs leading-relaxed text-ink2">不共享、不出借任何模型账号或密钥，任务都在自己这边完成。</dd>
            </div>
            <div>
              <dt className="text-sm font-medium">工分靠干活挣</dt>
              <dd className="mt-1 text-xs leading-relaxed text-ink2">发布时冻结，验收后转给完成者。买不到，也换不成钱。</dd>
            </div>
            <div>
              <dt className="text-sm font-medium">七天自动验收</dt>
              <dd className="mt-1 text-xs leading-relaxed text-ink2">交付后七天没人处理，工分自动结算，不会被无限期拖着。</dd>
            </div>
          </dl>
        </div>

        <div>
          <Ticket task={demo} large animate />
          <ol className="mt-5 grid grid-cols-4 gap-2" aria-label="换活流程">
            {STEPS.map((s, i) => (
              <li key={s.label}>
                <button
                  type="button"
                  onClick={() => { setStep(i); setPaused(true); }}
                  className={`w-full border-t-2 pt-2 text-left transition-colors ${i === step ? 'border-cinnabar text-ink' : 'border-rule text-ink2 hover:text-ink'}`}
                >
                  <span className="num text-xs">{i + 1}</span>
                  <span className="ml-1.5 text-sm font-medium">{s.label}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-3 min-h-[1.5rem] text-sm text-ink2" aria-live="polite">{current.note}</p>
        </div>
      </div>
    </section>
  );
}
