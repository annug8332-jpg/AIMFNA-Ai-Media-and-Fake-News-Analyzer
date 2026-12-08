import { BookmarkCheck, History, MailCheck, Search, SearchX, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { SavedAnalysisRecord, Verdict } from '../types/analysis';
import { formatVerdictLabel, verdictForScore, verdictTextClass } from './TrustGauge';

interface HistoryPanelProps {
  items: SavedAnalysisRecord[];
  activeId: string | null;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  onRequireVerification: () => void;
  onSelect: (item: SavedAnalysisRecord) => void;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
}

export function HistoryPanel({
  items,
  activeId,
  isSignedIn,
  isEmailVerified,
  onRequireVerification,
  onSelect,
  onDelete,
  onClearAll,
}: HistoryPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<'ALL' | Verdict>('ALL');
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
  const [armedClearAll, setArmedClearAll] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const agreedVerdict = verdictForScore(item.trustScore);
      if (verdictFilter !== 'ALL' && agreedVerdict !== verdictFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.textSnippet.toLowerCase().includes(q) ||
        item.modalities.join(' ').toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, verdictFilter]);

  return (
    <section id="history" className="aimfna-card p-6 sm:p-8 lg:p-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold tracking-[0.16em] uppercase text-blue-600 dark:text-cyan-400">
            Account History
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Saved Checks
          </h2>
          <p className="text-[15px] text-slate-600 dark:text-slate-300/85 tabular-nums">
            {isSignedIn && isEmailVerified
              ? `${items.length} report${items.length === 1 ? '' : 's'} saved to your account`
              : isSignedIn
                ? 'Verify your email address to save and sync your Trust Reports'
                : 'Sign in with email or Google to save and revisit your Trust Reports'}
          </p>
        </div>

        {isSignedIn && isEmailVerified && items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filtered.length > 0) {
                    e.preventDefault();
                    onSelect(filtered[0]);
                  }
                }}
                placeholder="Search checks…"
                aria-label="Search saved checks"
                className="w-44 sm:w-56 pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/75 dark:bg-[#070B14]/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:focus:ring-cyan-400/30 focus:border-blue-500 dark:focus:border-cyan-400 transition-all duration-200"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 dark:bg-[#070B14]/80 border border-slate-200/80 dark:border-white/10 rounded-xl">
              {(['ALL', 'Reliable', 'Doubtful', 'Fake'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setVerdictFilter(f)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                    verdictFilter === f
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25'
                      : 'text-slate-600 dark:text-slate-300/80 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f === 'ALL' ? 'All' : formatVerdictLabel(f)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={async () => {
                if (!armedClearAll) {
                  setArmedClearAll(true);
                  setTimeout(() => setArmedClearAll(false), 3000);
                  return;
                }
                setArmedClearAll(false);
                await onClearAll();
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                armedClearAll
                  ? 'border-red-400 dark:border-red-500/60 bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                  : 'border-slate-300/90 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-300 hover:border-red-400 dark:hover:border-red-500/40'
              }`}
            >
              {armedClearAll ? 'Confirm clear?' : 'Clear all'}
            </button>
          </div>
        )}
      </div>

      {!isSignedIn ? (
        <div className="rounded-2xl border border-dashed border-slate-300/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#070B14]/55 p-8 sm:p-10 flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600/15 to-cyan-500/20 border border-blue-500/20 dark:border-cyan-400/25 flex items-center justify-center text-blue-600 dark:text-cyan-300">
            <BookmarkCheck className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Your saved checks will appear here
          </h3>
          <p className="text-[15px] text-slate-600 dark:text-slate-300/80 max-w-md leading-relaxed">
            Sign in with email or Google from the header to automatically keep a private timeline of your Trust Reports across devices.
          </p>
        </div>
      ) : !isEmailVerified ? (
        <div className="rounded-2xl border border-dashed border-amber-300/90 dark:border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/15 p-8 sm:p-10 flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-100/90 dark:bg-amber-500/20 border border-amber-400/40 dark:border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-300">
            <MailCheck className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Verify your email to unlock Saved Checks
          </h3>
          <p className="text-[15px] text-slate-600 dark:text-slate-300/80 max-w-md leading-relaxed">
            Your account is signed in, but email verification is required before saving or syncing reports.
          </p>
          <button
            type="button"
            onClick={onRequireVerification}
            className="mt-1 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl shadow-sm transition-all cursor-pointer"
          >
            Verify email
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#070B14]/55 p-8 sm:p-10 flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600/15 to-cyan-500/20 border border-blue-500/20 dark:border-cyan-400/25 flex items-center justify-center text-blue-600 dark:text-cyan-300">
            {items.length === 0 ? (
              <History className="w-6 h-6" strokeWidth={1.75} />
            ) : (
              <SearchX className="w-6 h-6" strokeWidth={1.75} />
            )}
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {items.length === 0 ? 'No saved checks yet' : 'No matching reports'}
          </h3>
          <p className="text-[15px] text-slate-600 dark:text-slate-300/80 max-w-md leading-relaxed">
            {items.length === 0
              ? 'Run your first text, link, image, or video verification above to save a Trust Report here.'
              : 'Try clearing your search or switching the verdict filter to view your other saved reports.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[460px] overflow-y-auto pr-1 pt-0.5">
          {filtered.map((item) => {
            const isSelected = activeId === item.id;
            const isArmed = armedDeleteId === item.id;
            return (
              <div
                key={item.id}
                onClick={() => onSelect(item)}
                className={`p-4 rounded-2xl border flex items-start justify-between gap-3 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 ${
                  isSelected
                    ? 'border-blue-500/70 dark:border-cyan-400/55 bg-blue-50/80 dark:bg-blue-950/35 shadow-[0_8px_24px_-10px_rgba(37,99,235,0.28)]'
                    : 'border-slate-200/85 dark:border-white/[0.08] bg-white/75 dark:bg-[#070B14]/70 hover:border-blue-400/60 dark:hover:border-cyan-400/40 hover:shadow-[0_12px_28px_-12px_rgba(37,99,235,0.22)]'
                }`}
              >
                <div className="min-w-0 space-y-1.5 flex-1">
                  <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                    {item.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-slate-600 dark:text-slate-400 tabular-nums">
                    {(() => {
                      const agreedVerdict = verdictForScore(item.trustScore);
                      return (
                        <span className={`font-semibold ${verdictTextClass(agreedVerdict)}`}>
                          {formatVerdictLabel(agreedVerdict)}
                        </span>
                      );
                    })()}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {item.trustScore}/100
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{item.modalities.join('+')}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {new Date(item.createdAtMs).toLocaleDateString()}
                  </p>
                </div>

                <button
                  type="button"
                  aria-label="Delete saved check"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (!isArmed) {
                      setArmedDeleteId(item.id);
                      setTimeout(() => {
                        setArmedDeleteId((curr) => (curr === item.id ? null : curr));
                      }, 3000);
                      return;
                    }
                    setArmedDeleteId(null);
                    await onDelete(item.id);
                  }}
                  className={`p-2 rounded-lg text-xs shrink-0 transition-colors cursor-pointer ${
                    isArmed
                      ? 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 font-semibold px-2.5'
                      : 'text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50/70 dark:hover:bg-red-500/10'
                  }`}
                >
                  {isArmed ? 'Delete?' : <Trash2 className="w-4 h-4" strokeWidth={1.75} />}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
