import type { Verdict } from '../types/analysis';

interface TrustGaugeProps {
  score: number;
  verdict?: Verdict;
  label?: string;
}

export function verdictColor(score: number): string {
  if (score <= 30) return '#EF4444';
  if (score <= 60) return '#F59E0B';
  return '#22C55E';
}

export function verdictTextClass(verdict: Verdict): string {
  if (verdict === 'Fake') return 'text-red-600 dark:text-red-400';
  if (verdict === 'Doubtful') return 'text-amber-600 dark:text-amber-400';
  return 'text-emerald-600 dark:text-emerald-400';
}

export function TrustGauge({ score, verdict, label = 'Authenticity Score' }: TrustGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 80;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const stroke = verdictColor(clamped);

  return (
    <div className="flex flex-col items-center justify-center w-56 shrink-0">
      <div className="relative w-full">
        <svg viewBox="0 0 200 112" className="w-full block" aria-hidden="true">
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke="rgba(148, 163, 184, 0.25)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke={stroke}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1), stroke 300ms ease' }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
          <span className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums font-mono">
            {clamped}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
        </div>
      </div>
      {verdict && (
        <div className="mt-2 text-sm font-semibold tracking-wide">
          <span className={verdictTextClass(verdict)}>{verdict}</span>
          <span className="text-slate-400 dark:text-slate-500 mx-1.5">·</span>
          <span className="text-slate-600 dark:text-slate-400 tabular-nums">{clamped} / 100</span>
        </div>
      )}
    </div>
  );
}
