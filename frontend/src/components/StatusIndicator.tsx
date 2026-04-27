import { useEffect, useState } from 'react';
import { cn } from '../lib/utils';

type Status = 'checking' | 'online' | 'offline';

interface HealthInfo {
  knowledge?: string;
  style?: string;
  judge?: string;
}

export const StatusIndicator: React.FC = () => {
  const [status, setStatus] = useState<Status>('checking');
  const [info, setInfo] = useState<HealthInfo | null>(null);

  const check = async () => {
    try {
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), 3000);
      const res = await fetch('/api/health', { signal: ctrl.signal });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      setStatus('online');
      setInfo(data.models ?? null);
    } catch {
      setStatus('offline');
      setInfo(null);
    }
  };

  useEffect(() => {
    check();
    const id = setInterval(check, 15000);
    return () => clearInterval(id);
  }, []);

  const color =
    status === 'online'
      ? 'bg-emerald-500'
      : status === 'offline'
      ? 'bg-red-500'
      : 'bg-amber-500';
  const label =
    status === 'online' ? 'Backend online' : status === 'offline' ? 'Backend offline' : 'Checking…';

  const tooltip =
    status === 'online' && info
      ? `Knowledge: ${info.knowledge ?? '?'}\nStyle: ${info.style ?? '?'}\nJudge: ${info.judge ?? '?'}`
      : label;

  return (
    <div
      className="inline-flex items-center gap-2 text-[11px] text-muted-foreground"
      title={tooltip}
    >
      <span className="relative flex h-2 w-2">
        {status === 'checking' && (
          <span className={cn('animate-ping absolute inline-flex h-full w-full rounded-full opacity-60', color)} />
        )}
        <span className={cn('relative inline-flex h-2 w-2 rounded-full', color)} />
      </span>
      <span>{label}</span>
    </div>
  );
};
