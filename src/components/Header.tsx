import {
  ChevronDown,
  LogOut,
  Mail,
  Menu,
  Moon,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { GoogleIcon } from './GoogleIcon';

interface HeaderProps {
  user: User | null;
  nickname: string | null;
  isEmailVerified: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenAuthModal: () => void;
  onEditNickname: () => void;
  onSignOut: () => void;
}

const NAV_LINKS = [
  { id: 'analyzer', label: 'Analyzer' },
  { id: 'methodology', label: 'Methodology' },
  { id: 'history', label: 'History' },
  { id: 'faq', label: 'FAQ' },
] as const;

export function Header({
  user,
  nickname,
  isEmailVerified,
  theme,
  onToggleTheme,
  onOpenAuthModal,
  onEditNickname,
  onSignOut,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('analyzer');
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ids = NAV_LINKS.map((l) => l.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (!elements.length || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        rootMargin: '-25% 0px -55% 0px',
        threshold: [0.1, 0.35, 0.6],
      },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Close user badge dropdown on outside click or Escape
  useEffect(() => {
    if (!userMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [userMenuOpen]);

  // Reset menu if user signs out
  useEffect(() => {
    if (!user) setUserMenuOpen(false);
  }, [user]);

  const isGoogleUser = Boolean(
    user?.providerData?.some((p) => p.providerId === 'google.com'),
  );
  const badgeName =
    nickname || user?.displayName || user?.email?.split('@')[0] || 'Account';
  const initialChar = (badgeName || 'U')[0].toUpperCase();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/75 dark:bg-[#070B14]/78 backdrop-blur-xl transition-colors duration-300">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="#top"
          className="flex items-center gap-2 sm:gap-2.5 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 rounded-lg transition-opacity hover:opacity-90"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white shadow-sm shadow-blue-600/30">
            <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
          </span>
          <span>AIMFNA</span>
        </a>

        {/* Zone 2: Navigation links with active highlight & smooth underline hover */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-semibold" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => {
            const isActive = activeSection === link.id;
            return (
              <a
                key={link.id}
                href={`#${link.id}`}
                onClick={() => setActiveSection(link.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-200 after:content-[''] after:absolute after:left-0 after:-bottom-0.5 after:h-[2px] after:w-full after:rounded-full after:bg-gradient-to-r after:from-blue-600 after:to-cyan-500 dark:after:from-blue-400 dark:after:to-cyan-300 after:origin-left after:transition-transform after:duration-200 ${
                  isActive
                    ? 'text-blue-600 dark:text-cyan-300 after:scale-x-100'
                    : 'text-slate-600 dark:text-slate-300/85 hover:text-slate-950 dark:hover:text-white after:scale-x-0 hover:after:scale-x-100'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Theme toggle + account badge dropdown / sign-in */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="p-2 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/70 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:border-blue-400/50 dark:hover:border-cyan-400/40 active:scale-95 transition-all duration-200 shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-cyan-300" strokeWidth={1.75} />
            ) : (
              <Moon className="w-4 h-4 text-blue-600" strokeWidth={1.75} />
            )}
          </button>

          {user ? (
            <div ref={userMenuRef} className="relative flex items-center gap-2 min-w-0">
              {!isEmailVerified && (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-300/90 dark:border-amber-500/35 hover:bg-amber-100 dark:hover:bg-amber-500/25 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Verify email</span>
                </button>
              )}

              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-label="Account menu"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/75 dark:bg-slate-900/75 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 hover:border-blue-400/55 dark:hover:border-cyan-400/45 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-all duration-200 max-w-[165px] sm:max-w-[230px] cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={`${badgeName} avatar`}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600/15 to-cyan-500/20 border border-blue-500/30 dark:border-cyan-400/30 flex items-center justify-center text-xs font-bold text-blue-700 dark:text-cyan-300 shrink-0">
                    {initialChar}
                  </span>
                )}
                <span className="truncate">{badgeName}</span>
                <ChevronDown
                  strokeWidth={1.75}
                  className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    role="menu"
                    aria-label="User options"
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute right-0 top-[calc(100%+0.5rem)] w-60 max-w-[calc(100vw-2rem)] aimfna-card p-1.5 z-50"
                  >
                    <div className="px-3 py-2 border-b border-slate-200/80 dark:border-white/[0.08] mb-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {badgeName}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {isGoogleUser ? (
                          <GoogleIcon className="w-3 h-3 shrink-0" />
                        ) : (
                          <Mail className="w-3 h-3 shrink-0 text-blue-600 dark:text-cyan-400" strokeWidth={1.75} />
                        )}
                        <span className="truncate">{user.email || 'Signed in'}</span>
                      </div>
                    </div>

                    {!isEmailVerified && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onOpenAuthModal();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/15 rounded-xl transition-colors cursor-pointer"
                      >
                        <ShieldAlert className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                        <span>Verify email</span>
                      </button>
                    )}

                    {isEmailVerified && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onEditNickname();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white rounded-xl transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" strokeWidth={1.75} />
                        <span>Edit nickname</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-xl transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span>Sign out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-[0_6px_18px_-6px_rgba(37,99,235,0.55)] active:scale-[0.98] rounded-xl transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Sign in</span>
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" strokeWidth={1.75} />
            ) : (
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-200/80 dark:border-white/[0.08] px-4 py-3 flex flex-col gap-1.5 bg-white/95 dark:bg-[#070B14]/95 backdrop-blur-xl"
        >
          {user && (
            <div className="mb-1 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/80 dark:bg-slate-900/60 flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-2 min-w-0">
                {isGoogleUser ? (
                  <GoogleIcon className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400 shrink-0" strokeWidth={1.75} />
                )}
                <span className="truncate font-semibold">{badgeName}</span>
              </div>
              {!isEmailVerified ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuthModal();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-300 bg-amber-100/90 dark:bg-amber-500/15 rounded-full shrink-0 cursor-pointer"
                >
                  <ShieldAlert className="w-3 h-3" strokeWidth={1.75} />
                  <span>Verify</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onEditNickname();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 font-semibold text-blue-700 dark:text-cyan-300 bg-blue-50 dark:bg-blue-500/15 rounded-full shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" strokeWidth={1.75} />
                  <span>Nickname</span>
                </button>
              )}
            </div>
          )}

          {NAV_LINKS.map((link) => {
            const isActive = activeSection === link.id;
            return (
              <a
                key={link.id}
                href={`#${link.id}`}
                onClick={() => {
                  setActiveSection(link.id);
                  setMobileOpen(false);
                }}
                className={`px-3 py-2 rounded-xl text-[15px] font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-cyan-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>
      )}
    </header>
  );
}

