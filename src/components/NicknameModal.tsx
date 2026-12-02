import type { User } from 'firebase/auth';
import { AlertCircle, Loader2, Sparkles, UserRound, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { saveUserNickname, validateNickname } from '../lib/firestoreStore';

interface NicknameModalProps {
  open: boolean;
  user: User | null;
  currentNickname: string | null;
  onSaved: (nickname: string) => void;
  onSkip: () => void;
}

export function NicknameModal({
  open,
  user,
  currentNickname,
  onSaved,
  onSkip,
}: NicknameModalProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValue(currentNickname || '');
    setError(null);
  }, [open, currentNickname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onSkip]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const check = validateNickname(value);
    if (!check.valid) {
      setError(check.error || 'Please enter a valid nickname.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const saved = await saveUserNickname(user, check.trimmed);
      onSaved(saved);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save nickname right now. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const trimmedLen = value.trim().length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 dark:bg-[#03060D]/75 backdrop-blur-sm overflow-y-auto"
          onClick={() => {
            if (!saving) onSkip();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="nickname-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="aimfna-card relative w-full max-w-md p-5 sm:p-7 space-y-5 overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 via-cyan-400 to-indigo-600"
            />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white shadow-sm shadow-blue-600/30 shrink-0">
                  <Sparkles className="w-5 h-5" strokeWidth={1.75} />
                </span>
                <div>
                  <h2
                    id="nickname-modal-title"
                    className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight"
                  >
                    Choose a nickname
                  </h2>
                  <p className="text-[13px] text-slate-600 dark:text-slate-400">
                    This is how your name appears in AIMFNA
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={onSkip}
                aria-label="Close nickname dialog"
                className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="nickname-input"
                    className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Nickname
                  </label>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {trimmedLen} / 20
                  </span>
                </div>

                <div className="relative">
                  <UserRound
                    strokeWidth={1.75}
                    className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="nickname-input"
                    type="text"
                    maxLength={24}
                    autoFocus
                    value={value}
                    onChange={(e) => {
                      setValue(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. Alex_Reporter"
                    className="w-full pl-10 pr-3.5 py-2.5 text-[15px] rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-[#070B14]/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:focus:ring-cyan-400/30 focus:border-blue-500 dark:focus:border-cyan-400 transition-all duration-200"
                  />
                </div>

                <p className="text-[13px] text-slate-500 dark:text-slate-400">
                  2–20 characters · letters, numbers, spaces, underscores, and hyphens only.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-xl border border-red-300/90 dark:border-red-500/40 bg-red-50/90 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" strokeWidth={1.75} />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row-reverse sm:items-center justify-between gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-6 text-[15px] font-bold text-white bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-[0_8px_24px_-6px_rgba(37,99,235,0.55)] active:scale-[0.985] disabled:opacity-60 rounded-xl transition-all duration-200 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <span>Save</span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={onSkip}
                  className="w-full sm:w-auto py-2 px-3 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer disabled:opacity-50"
                >
                  Skip for now
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
