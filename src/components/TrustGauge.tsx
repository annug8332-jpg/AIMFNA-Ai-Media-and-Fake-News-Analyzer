import type { Verdict } from '../types/analysis';

interface TrustGaugeProps {
  score: number;
  verdict?: Verdict;
  label?: string;
}

// Score 70-100 = Reliable, 40-69 = Doubtful, 0-39 = Fake
export function verdictForScore(score: number): Verdict {
  const rounded = Math.round(score);
  if (rounded < 40) return 'Fake';
  if (rounded < 70) return 'Doubtful';
  return 'Reliable';
}

export function formatVerdictLabel(verdict: Verdict): string {
  if (verdict === 'Reliable') return 'Reliable (Real)';
  return verdict;
}

export function verdictColor(score: number): string {
  const rounded = Math.round(score);
  if (rounded < 40) return '#EF4444';
  if (rounded < 70) return '#F59E0B';
  return '#22C55E';
}

export function verdictTextClass(verdict: Verdict): string {
  if (verdict === 'Fake') return 'text-red-600 dark:text-red-400';
  if (verdict === 'Doubtful') return 'text-amber-600 dark:text-amber-400';
  return 'text-emerald-600 dark:text-emerald-400';
}

export function TrustGauge({ score, verdict, label = 'Text Trust Score' }: TrustGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 80;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const stroke = verdictColor(clamped);

  return (
    <div className="flex flex-col items-center justify-center w-56 shrink-0">
      {verdict && (
        <div
          className={`mb-2 text-xl sm:text-2xl font-extrabold tracking-tight text-center ${verdictTextClass(verdict)}`}
        >
          {formatVerdictLabel(verdict)}
        </div>
      )}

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
            style={{
              transition:
                'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1), stroke 300ms ease',
            }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
          <span className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums font-mono">
            {clamped}
          </span>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>
        </div>
      </div>

      <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-400 text-center">
        100 = authentic, 0 = fake
      </p>
    </div>
  );
}
