import { useState } from 'react';
import { useAuth } from '../auth';
import { demoPersonas, demoReset, demoSwitch } from '../demo/demoApi';

export function DemoBar() {
  const { user, setUser, refresh } = useAuth();
  const [personas, setPersonas] = useState(() => demoPersonas());
  const [busy, setBusy] = useState(false);

  const switchTo = (id: number) => {
    setUser(demoSwitch(id));
  };
  const reset = async () => {
    setBusy(true);
    setUser(demoReset());
    setPersonas(demoPersonas());
    await refresh();
    setBusy(false);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink bg-ink text-face">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-xs sm:px-6">
        <span className="font-medium">演示模式</span>
        <span className="text-face/70">数据只存在你的浏览器里，可以随便点</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-face/70">切换视角</span>
          {personas.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => switchTo(p.id)}
              aria-pressed={user?.id === p.id}
              className={`rounded-sm border px-2 py-0.5 transition-colors ${user?.id === p.id ? 'border-face bg-face text-ink' : 'border-face/40 text-face hover:border-face'}`}
            >
              {p.name}
            </button>
          ))}
        </div>
        <button type="button" onClick={reset} disabled={busy} className="ml-auto underline underline-offset-2 text-face/80 hover:text-face">
          重置数据
        </button>
      </div>
    </div>
  );
}
