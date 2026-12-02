import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  reloadCurrentUser,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from '../lib/firebase';
import { GoogleIcon } from './GoogleIcon';

type AuthTab = 'signin' | 'signup';
type ModalView = 'auth' | 'forgot' | 'verify';

interface AuthModalProps {
  open: boolean;
  user: User | null;
  onClose: () => void;
  onVerified: () => void;
}

export function AuthModal({ open, user, onClose, onVerified }: AuthModalProps) {
  const [tab, setTab] = useState<AuthTab>('signin');
  const [view, setView] = useState<ModalView>('auth');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Sync modal view when opened or when user verification status changes
  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotice(null);
    if (user && !user.emailVerified) {
      setView('verify');
      if (user.email) setEmail(user.email);
    } else if (!user) {
      setView('auth');
    }
  }, [open, user]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !googleBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, googleBusy, onClose]);

  const handleGoogleContinue = async () => {
    setError(null);
    setNotice(null);
    setGoogleBusy(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser.emailVerified) {
        onVerified();
        onClose();
      } else {
        setView('verify');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (tab === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setBusy(true);
    try {
      if (tab === 'signin') {
        const loggedIn = await signInWithEmail(trimmedEmail, password);
        if (loggedIn.emailVerified) {
          onVerified();
          onClose();
        } else {
          setView('verify');
          setNotice('Your email is not verified yet. Please check your inbox or click "Resend email".');
        }
      } else {
        await signUpWithEmail(trimmedEmail, password);
        setView('verify');
        setNotice(`Verification link sent to ${trimmedEmail}. Please check your inbox and spam folder.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter the email address associated with your account.');
      return;
    }

    setBusy(true);
    try {
      await sendPasswordReset(trimmedEmail);
      setNotice(`Password reset email sent to ${trimmedEmail}. Check your inbox and spam folder.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send password reset email.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setNotice(null);
    setResendBusy(true);
    try {
      await resendVerificationEmail(user);
      setNotice(`Verification email resent to ${user?.email || email.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setResendBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setError(null);
    setNotice(null);
    setCheckBusy(true);
    try {
      const updated = await reloadCurrentUser();
      if (updated?.emailVerified) {
        onVerified();
        onClose();
      } else {
        setError('Your email is still unverified. Click the verification link in your inbox, then check again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh verification status.');
    } finally {
      setCheckBusy(false);
    }
  };

  const handleSwitchAccount = async () => {
    setError(null);
    setNotice(null);
    await signOutUser();
    setPassword('');
    setView('auth');
    setTab('signin');
  };

  const anyBusy = busy || googleBusy || resendBusy || checkBusy;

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
            if (!anyBusy) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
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

            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white shadow-sm shadow-blue-600/30 shrink-0">
                  <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
                </span>
                <div>
                  <h2
                    id="auth-modal-title"
                    className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight"
                  >
                    {view === 'verify'
                      ? 'Verify your email'
                      : view === 'forgot'
                        ? 'Reset your password'
                        : tab === 'signin'
                          ? 'Sign in to AIMFNA'
                          : 'Create your account'}
                  </h2>
                  <p className="text-[13px] text-slate-600 dark:text-slate-400">
                    {view === 'verify'
                      ? 'Email verification is required before analyzing or saving.'
                      : view === 'forgot'
                        ? 'We will send a reset link to your email.'
                        : 'Verify claims and save your Trust Reports.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={anyBusy}
                onClick={onClose}
                aria-label="Close sign-in dialog"
                className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Alert / Status Messages */}
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl border border-red-300/90 dark:border-red-500/40 bg-red-50/90 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" strokeWidth={1.75} />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="flex items-start gap-2.5 p-3.5 rounded-xl border border-blue-200/90 dark:border-cyan-400/30 bg-blue-50/85 dark:bg-blue-500/10 text-sm text-blue-800 dark:text-cyan-200"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-cyan-400" strokeWidth={1.75} />
                <span>{notice}</span>
              </div>
            )}

            {/* VIEW 1: Auth Tabs (Sign in / Create account) */}
            {view === 'auth' && (
              <div className="space-y-4">
                <div
                  className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100/90 dark:bg-[#070B14]/80 border border-slate-200/85 dark:border-white/10 rounded-xl"
                  role="tablist"
                  aria-label="Authentication mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signin'}
                    onClick={() => {
                      setTab('signin');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`py-2 px-3 text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                      tab === 'signin'
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/35'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/85 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signup'}
                    onClick={() => {
                      setTab('signup');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`py-2 px-3 text-sm font-semibold rounded-lg transition-all duration-200 cursor-pointer ${
                      tab === 'signup'
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/35'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/85 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-email"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <Mail
                        strokeWidth={1.75}
                        className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full pl-10 pr-3.5 py-2.5 text-[15px] rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-[#070B14]/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:focus:ring-cyan-400/30 focus:border-blue-500 dark:focus:border-cyan-400 transition-all duration-200"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="auth-password"
                        className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Password
                      </label>
                      {tab === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setView('forgot');
                            setError(null);
                            setNotice(null);
                          }}
                          className="text-[13px] font-medium text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock
                        strokeWidth={1.75}
                        className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={tab === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                        className="w-full pl-10 pr-10 py-2.5 text-[15px] rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-[#070B14]/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:focus:ring-cyan-400/30 focus:border-blue-500 dark:focus:border-cyan-400 transition-all duration-200"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 rounded-lg cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                        ) : (
                          <Eye className="w-4 h-4" strokeWidth={1.75} />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={anyBusy}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-[15px] font-bold text-white bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-[0_8px_24px_-6px_rgba(37,99,235,0.55)] active:scale-[0.985] disabled:opacity-60 rounded-xl transition-all duration-200 cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                        <span>{tab === 'signin' ? 'Signing in…' : 'Creating account…'}</span>
                      </>
                    ) : (
                      <span>{tab === 'signin' ? 'Sign in' : 'Create account'}</span>
                    )}
                  </button>
                </form>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-slate-200/90 dark:border-white/10" />
                  <span className="px-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    or
                  </span>
                  <div className="flex-grow border-t border-slate-200/90 dark:border-white/10" />
                </div>

                <button
                  type="button"
                  disabled={anyBusy}
                  onClick={handleGoogleContinue}
                  className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 text-sm font-semibold text-slate-900 dark:text-white bg-white dark:bg-slate-900/90 border border-slate-300/90 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-blue-400/60 dark:hover:border-cyan-400/45 active:scale-[0.985] disabled:opacity-60 rounded-xl shadow-sm transition-all duration-200 cursor-pointer"
                >
                  {googleBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <GoogleIcon className="w-4 h-4 shrink-0" />
                  )}
                  <span>{googleBusy ? 'Connecting to Google…' : 'Continue with Google'}</span>
                </button>
              </div>
            )}

            {/* VIEW 2: Forgot Password */}
            {view === 'forgot' && (
              <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label
                    htmlFor="reset-email"
                    className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Account email
                  </label>
                  <div className="relative">
                    <Mail
                      strokeWidth={1.75}
                      className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-10 pr-3.5 py-2.5 text-[15px] rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-[#070B14]/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:focus:ring-cyan-400/30 focus:border-blue-500 dark:focus:border-cyan-400 transition-all duration-200"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={anyBusy}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-[15px] font-bold text-white bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-[0_8px_24px_-6px_rgba(37,99,235,0.55)] active:scale-[0.985] disabled:opacity-60 rounded-xl transition-all duration-200 cursor-pointer"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                      <span>Sending reset link…</span>
                    </>
                  ) : (
                    <span>Send reset email</span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={anyBusy}
                  onClick={() => {
                    setView('auth');
                    setTab('signin');
                    setError(null);
                    setNotice(null);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
                  <span>Back to Sign in</span>
                </button>
              </form>
            )}

            {/* VIEW 3: Email Verification Required */}
            {view === 'verify' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/85 dark:bg-[#070B14]/70 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-semibold text-[15px]">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600/15 to-cyan-500/20 border border-blue-500/25 dark:border-cyan-400/25 flex items-center justify-center text-blue-600 dark:text-cyan-300 shrink-0">
                      <MailCheck className="w-5 h-5" strokeWidth={1.75} />
                    </span>
                    <span className="truncate">{user?.email || email}</span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Open the verification email we sent and click the link inside. Analysis and saving Trust Reports stay locked until your email is verified.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={handleCheckVerified}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-[15px] font-bold text-white bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-[0_8px_24px_-6px_rgba(37,99,235,0.55)] active:scale-[0.985] disabled:opacity-60 rounded-xl transition-all duration-200 cursor-pointer"
                  >
                    {checkBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                        <span>Checking status…</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
                        <span>I&apos;ve verified — Check status</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={handleResendVerification}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white/75 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300/90 dark:border-white/15 hover:border-blue-400/60 dark:hover:border-cyan-400/45 active:scale-[0.985] disabled:opacity-60 rounded-xl transition-all duration-200 cursor-pointer"
                  >
                    {resendBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                        <span>Resending…</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4 text-blue-600 dark:text-cyan-400" strokeWidth={1.75} />
                        <span>Resend email</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={anyBusy}
                  onClick={handleSwitchAccount}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Sign out or use another account</span>
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
