import { Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { SavedAnalysisRecord, Verdict } from '../types/analysis';
import { verdictTextClass } from './TrustGauge';

interface HistoryPanelProps {
  items: SavedAnalysisRecord[];
  activeId: string | null;
  isSignedIn: boolean;
  onSelect: (item: SavedAnalysisRecord) => void;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
}

export function HistoryPanel({
  items,
  activeId,
  isSignedIn,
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
      if (verdictFilter !== 'ALL' && item.verdict !== verdictFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.textSnippet.toLowerCase().includes(q) ||
        item.modalities.join(' ').toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, verdictFilter]);

  return (
    <section
      id="history"
      className="border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 rounded-2xl p-6 sm:p-8 space-y-6 transition-colors"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Saved Checks</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {isSignedIn ? `${items.length} reports stored in your account` : 'Sign in to save your Trust Reports'}
          </p>
        </div>

        {isSignedIn && items.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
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
                className="w-48 sm:w-56 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              {(['ALL', 'Reliable', 'Doubtful', 'Fake'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setVerdictFilter(f)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    verdictFilter === f
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {f === 'ALL' ? 'All' : f}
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
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                armedClearAll
                  ? 'border-red-400 dark:border-red-500/60 bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-300 hover:border-red-400 dark:hover:border-red-500/40'
              }`}
            >
              {armedClearAll ? 'Confirm clear?' : 'Clear all'}
            </button>
          </div>
        )}
      </div>

      {!isSignedIn ? (
        <p className="text-sm text-slate-600 dark:text-slate-400 py-2">
          Sign in with Google to automatically save and revisit your Trust Reports across sessions.
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-slate-500 py-2">
          {items.length === 0
            ? 'No analyses recorded yet. Run your first check above to generate a Trust Report.'
            : 'No saved checks match your filter.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[460px] overflow-y-auto pr-1">
          {filtered.map((item) => {
            const isSelected = activeId === item.id;
            const isArmed = armedDeleteId === item.id;
            return (
              <div
                key={item.id}
                onClick={() => onSelect(item)}
                className={`p-4 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-blue-500/60 bg-blue-50/70 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1120]/80 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="min-w-0 space-y-1.5 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                    {item.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    <span className={`font-semibold ${verdictTextClass(item.verdict)}`}>
                      {item.verdict}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">{item.trustScore}/100</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{item.modalities.join('+')}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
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
                  className={`p-1.5 rounded text-xs shrink-0 transition-colors cursor-pointer ${
                    isArmed
                      ? 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 font-semibold px-2'
                      : 'text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400'
                  }`}
                >
                  {isArmed ? 'Delete?' : <Trash2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
