import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Rules as RulesType } from '../types';

export function Rules() {
  const [rules, setRules] = useState<RulesType | null>(null);
  useEffect(() => {
    api.rules().then(setRules).catch(() => {});
  }, []);

  const g = rules?.signupGrant ?? 3;
  const days = rules?.autoAcceptDays ?? 7;
  const claims = rules?.maxActiveClaims ?? 5;

  const items = [
    { t: '换的是活，不是钱', d: `工分只能靠完成任务获得，不能充值、提现或转让。新用户注册送 ${g} 工分，够先发一个小任务。` },
    { t: '自己的账号自己用', d: '任务必须在你自己的账号、额度或工具内完成。共享、出借、买卖账号和密钥的任务一律不允许，发布时会被拦下。' },
    { t: '先冻结，后结算', d: '发布任务时工分从可用余额冻结；验收通过后转给完成的人，发布者的账本记一笔支出，完成者记一笔收入。' },
    { t: '认领了就做完', d: `同时最多认领 ${claims} 个任务。中途放弃会记入放弃次数，别人能看到。` },
    { t: `交付后 ${days} 天自动验收`, d: `发布者 ${days} 天内不处理，工分自动结算给完成者。退回重做必须写明哪里不符合要求。` },
    { t: '过期与撤销', d: '没人认领的任务到期自动撤销，工分退回。已经被认领的任务，只有逾期未交付时发布者才能撤销。' },
    { t: '不允许的任务', d: '代写论文或作业、未经授权抓取数据、刷量刷单、破解与盗版、绕过地区或风控限制、买卖个人隐私数据，以及任何违法内容。' },
    { t: '举报与处理', d: '任何登录用户都可以举报任务，举报内容只有站长可见。站长可以下架违规任务并退回工分。' },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="eyebrow">社区规则</p>
      <h1 className="mt-3 text-3xl sm:text-4xl">换活怎么换</h1>
      <p className="mt-4 text-base leading-relaxed text-ink2">
        换活借的是农村“换工”的老办法：今天你帮我收麦子，明天我帮你盖房子，谁也不给谁钱。
        在这里换的是任务：你替我干一回，我替你干一回。
      </p>
      <ol className="mt-8 space-y-6">
        {items.map((it, i) => (
          <li key={it.t} className="grid gap-2 border-t border-rule pt-5 sm:grid-cols-[48px_1fr]">
            <span className="num text-sm text-ink2">{String(i + 1).padStart(2, '0')}</span>
            <div>
              <h2 className="text-lg">{it.t}</h2>
              <p className="mt-1 text-sm leading-relaxed text-ink2">{it.d}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-10 border-l-3 border-cinnabar pl-4 text-sm leading-relaxed text-ink2">
        平台只做撮合和记账，不托管任何模型账号或密钥，也不对任务内容、交付质量以及任何第三方服务的条款做担保。
        每一笔任务都在你自己的账号和额度内完成。
      </p>
    </div>
  );
}
