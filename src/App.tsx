import { onAuthStateChanged, type User } from 'firebase/auth';
import { FileCheck2, Image as ImageIcon, ShieldCheck, Video as VideoIcon } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { AnalyzerWorkbench } from './components/AnalyzerWorkbench';
import { AuthModal } from './components/AuthModal';
import { Header } from './components/Header';
import { HistoryPanel } from './components/HistoryPanel';
import { MethodologySection } from './components/MethodologySection';
import { NicknameModal } from './components/NicknameModal';
import { TrustReportView } from './components/TrustReportView';
import { auth, reloadCurrentUser, signOutUser, testConnection } from './lib/firebase';
import {
  clearUserAnalyses,
  deleteUserAnalysis,
  ensureUserProfile,
  saveAnalysisReport,
  subscribeUserAnalyses,
} from './lib/firestoreStore';
import type { QuickVerdict, SavedAnalysisRecord, TrustReport } from './types/analysis';

function getInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem('aimfna-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [verificationTick, setVerificationTick] = useState(0);

  const [nickname, setNickname] = useState<string | null>(null);
  const [nicknameModalOpen, setNicknameModalOpen] = useState(false);
  const skippedNicknameUidRef = useRef<string | null>(null);

  const [historyItems, setHistoryItems] = useState<SavedAnalysisRecord[]>([]);
  const [activeReport, setActiveReport] = useState<TrustReport | null>(null);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);

  const [quickVerdict, setQuickVerdict] = useState<QuickVerdict | null>(null);
  const [isQuickLoading, setIsQuickLoading] = useState(false);
  const [isStage2Loading, setIsStage2Loading] = useState(false);
  const [stage2Error, setStage2Error] = useState<string | null>(null);
  const [retryDetailedSignal, setRetryDetailedSignal] = useState(0);

  const reportSectionRef = useRef<HTMLDivElement>(null);
  const isEmailVerified = Boolean(user?.emailVerified || (verificationTick > 0 && auth.currentUser?.emailVerified));

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('aimfna-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const syncVerifiedProfile = async (verifiedUser: User) => {
    const profile = await ensureUserProfile(verifiedUser);
    setNickname(profile.nickname);
    if (!profile.nickname && skippedNicknameUidRef.current !== verifiedUser.uid) {
      setNicknameModalOpen(true);
    }
  };

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        try {
          await syncVerifiedProfile(nextUser);
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      } else if (!nextUser) {
        setHistoryItems([]);
        setActiveSavedId(null);
        setVerificationTick(0);
        setNickname(null);
        setNicknameModalOpen(false);
        skippedNicknameUidRef.current = null;
      } else {
        setHistoryItems([]);
        setActiveSavedId(null);
        setNickname(null);
      }
    });
    return () => unsub();
  }, []);

  // Re-check verification status automatically when returning to the tab after clicking email link
  useEffect(() => {
    if (!user || isEmailVerified) return;
    const onFocus = async () => {
      try {
        const reloaded = await reloadCurrentUser();
        if (reloaded?.emailVerified) {
          await syncVerifiedProfile(reloaded);
          setVerificationTick((n) => n + 1);
          setAuthModalOpen(false);
        }
      } catch {
        // ignore transient errors on focus
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user, isEmailVerified]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) return;
    const unsub = subscribeUserAnalyses(
      user.uid,
      (items) => setHistoryItems(items),
      (err) => console.error('History subscription error:', err.message),
    );
    return () => unsub();
  }, [authReady, user, isEmailVerified, verificationTick]);

  const openAuthModal = () => {
    setAuthModalOpen(true);
  };

  const handleVerified = async () => {
    const current = auth.currentUser;
    if (current && current.emailVerified) {
      try {
        await syncVerifiedProfile(current);
      } catch (err) {
        console.error('Failed to sync profile:', err);
      }
      setUser(current);
      setVerificationTick((n) => n + 1);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveReport(null);
    setActiveSavedId(null);
    setQuickVerdict(null);
    setIsQuickLoading(false);
    setIsStage2Loading(false);
    setStage2Error(null);
    setVerificationTick(0);
    setNickname(null);
    setNicknameModalOpen(false);
    skippedNicknameUidRef.current = null;
  };

  const handleAnalysisStart = (options?: { isRetry?: boolean; mode?: 'quick' | 'full' }) => {
    const isRetry = Boolean(options?.isRetry);
    const analysisMode = options?.mode || 'full';
    setActiveReport(null);
    setActiveSavedId(null);
    setStage2Error(null);
    setIsStage2Loading(analysisMode === 'full' || isRetry);
    if (!isRetry) {
      setQuickVerdict(null);
      setIsQuickLoading(true);
      setTimeout(() => {
        reportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleQuickVerdict = (qv: QuickVerdict) => {
    setQuickVerdict(qv);
    setIsQuickLoading(false);
  };

  const handleQuickComplete = () => {
    setIsQuickLoading(false);
    setIsStage2Loading(false);
  };

  const handleStage2Error = (message: string) => {
    setIsQuickLoading(false);
    setIsStage2Loading(false);
    setStage2Error(message);
  };

  const handleAnalysisAbort = () => {
    setIsQuickLoading(false);
    setIsStage2Loading(false);
    setStage2Error(null);
    setQuickVerdict(null);
  };

  const handleClearResults = () => {
    setActiveReport(null);
    setActiveSavedId(null);
    setQuickVerdict(null);
    setIsQuickLoading(false);
    setIsStage2Loading(false);
    setStage2Error(null);
  };

  const handleReportComplete = async (
    report: TrustReport,
    options?: { quickVerdict?: QuickVerdict; fromCache?: boolean },
  ) => {
    setIsQuickLoading(false);
    setIsStage2Loading(false);
    setStage2Error(null);
    if (options?.quickVerdict) {
      setQuickVerdict(options.quickVerdict);
    }
    setActiveReport(report);
    setActiveSavedId(null);

    if (options?.fromCache) {
      setTimeout(() => {
        reportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }

    if (!options?.fromCache && user && (user.emailVerified || auth.currentUser?.emailVerified)) {
      try {
        const savedId = await saveAnalysisReport(user.uid, report);
        setActiveSavedId(savedId);
      } catch (err) {
        console.error('Could not save report to history:', err);
      }
    }
  };

  const handleSelectHistory = (item: SavedAnalysisRecord) => {
    const reconstructed: TrustReport = {
      id: item.id,
      title: item.title,
      textSnippet: item.textSnippet,
      modalities: item.modalities,
      trustScore: item.trustScore,
      verdict: item.verdict,
      summary: item.summary,
      advice: item.advice,
      factors: item.factors,
      modalityReports: item.modalityReports,
      reasons: item.reasons,
      redFlags: item.redFlags,
      claims: item.claims,
      sources: item.sources,
      limits: item.limits,
      headlineMatch: item.headlineMatch,
      evidenceAvailable: item.evidenceAvailable,
      searched: ['Saved Report'],
      tone: null,
      analyzedAt: new Date(item.createdAtMs).toISOString(),
    };
    setQuickVerdict(null);
    setIsQuickLoading(false);
    setIsStage2Loading(false);
    setStage2Error(null);
    setActiveReport(reconstructed);
    setActiveSavedId(item.id);
    setTimeout(() => {
      reportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleDeleteHistory = async (id: string) => {
    if (!user) return;
    await deleteUserAnalysis(user.uid, id);
    if (activeSavedId === id) {
      setActiveReport(null);
      setActiveSavedId(null);
    }
  };

  const handleClearHistory = async () => {
    if (!user || !historyItems.length) return;
    await clearUserAnalyses(
      user.uid,
      historyItems.map((h) => h.id),
    );
    setActiveReport(null);
    setActiveSavedId(null);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="min-h-screen flex flex-col aimfna-canvas-wash text-slate-900 dark:text-slate-100 overflow-x-clip">
        <Header
          user={user}
          nickname={nickname}
          isEmailVerified={isEmailVerified}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onOpenAuthModal={openAuthModal}
          onEditNickname={() => setNicknameModalOpen(true)}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-8 pt-6 pb-16 sm:pt-9 sm:pb-24 space-y-16 sm:space-y-24">
          {/* Compact Hero + First-Screen Workbench Stage with ambient radial glows */}
          <div className="relative space-y-7 sm:space-y-9">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[92%] max-w-[960px] h-72 rounded-full bg-gradient-to-r from-blue-600/14 via-cyan-500/12 to-indigo-600/14 dark:from-blue-600/22 dark:via-cyan-500/16 dark:to-indigo-600/20 blur-3xl -z-10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-64 left-1/2 -translate-x-1/2 w-[85%] max-w-[880px] h-80 rounded-full bg-gradient-to-tr from-cyan-500/10 via-blue-600/10 to-indigo-500/10 dark:from-cyan-500/14 dark:via-blue-600/16 dark:to-indigo-500/12 blur-3xl -z-10"
            />

            <section className="max-w-[960px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
              <div className="lg:col-span-8 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600 dark:text-cyan-400">
                  AI Media &amp; News Verification
                </p>
                <h1
                  className="text-3xl sm:text-4xl lg:text-[2.85rem] font-extrabold text-slate-900 dark:text-white tracking-tight leading-[1.06]"
                  style={{ textWrap: 'balance' }}
                >
                  Verify{' '}
                  <span className="bg-gradient-to-r from-blue-600 via-cyan-500 to-indigo-600 dark:from-blue-400 dark:via-cyan-300 dark:to-indigo-400 bg-clip-text text-transparent">
                    news, images &amp; video
                  </span>{' '}
                  before you share.
                </h1>
                <p className="text-[15px] sm:text-base text-slate-600 dark:text-slate-300/90 max-w-2xl leading-relaxed">
                  Check article links, claims, screenshots, and video clips in seconds with Gemini forensics and live Google News cross-checking.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="inline-flex items-center px-3.5 py-1 rounded-full text-[13px] font-medium bg-white/85 dark:bg-slate-900/75 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-white/10 backdrop-blur-sm">
                    Text · Image · Video
                  </span>
                  <span className="inline-flex items-center px-3.5 py-1 rounded-full text-[13px] font-medium bg-white/85 dark:bg-slate-900/75 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-white/10 backdrop-blur-sm">
                    Live news cross-check
                  </span>
                  <span className="inline-flex items-center px-3.5 py-1 rounded-full text-[13px] font-medium bg-white/85 dark:bg-slate-900/75 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-white/10 backdrop-blur-sm">
                    Media is not stored
                  </span>
                </div>
              </div>

              <div className="lg:col-span-4">
                <div className="relative h-36 sm:h-44 lg:h-48 rounded-[20px] overflow-hidden border border-slate-200/90 dark:border-white/10 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 shadow-[0_18px_40px_-14px_rgba(37,99,235,0.22)] dark:shadow-[0_20px_48px_-14px_rgba(0,0,0,0.7)]">
                  <img
                    src="/src/assets/images/hero_forensics_studio_1796048510508.jpg"
                    alt="Multimodal digital newsroom forensic verification desk"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-3.5">
                    <p className="text-xs font-medium text-cyan-300 tracking-wide">
                      IN · US · UK News Editions
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Primary Analyzer Stage (Wider ~960px centered card visible on first screen) */}
            <section className="max-w-[960px] mx-auto w-full space-y-8">
              <AnalyzerWorkbench
                isSignedIn={Boolean(user)}
                isEmailVerified={isEmailVerified}
                greetingName={
                  user
                    ? nickname || user.displayName || user.email?.split('@')[0] || null
                    : null
                }
                retryDetailedSignal={retryDetailedSignal}
                onRequireSignIn={openAuthModal}
                onRequireVerification={openAuthModal}
                onAnalysisStart={handleAnalysisStart}
                onQuickVerdict={handleQuickVerdict}
                onQuickComplete={handleQuickComplete}
                onStage2Error={handleStage2Error}
                onAnalysisAbort={handleAnalysisAbort}
                onClearResults={handleClearResults}
                onReportComplete={handleReportComplete}
              />

              <div ref={reportSectionRef}>
                {(isQuickLoading || quickVerdict || isStage2Loading || stage2Error || activeReport) && (
                  <TrustReportView
                    key={activeReport?.id || 'live-report'}
                    report={activeReport}
                    quickVerdict={quickVerdict}
                    isQuickLoading={isQuickLoading}
                    isStage2Loading={isStage2Loading}
                    stage2Error={stage2Error}
                    onGenerateDetailedReport={() => setRetryDetailedSignal((n) => n + 1)}
                    onRetryDetailedReport={() => setRetryDetailedSignal((n) => n + 1)}
                    uid={user?.uid || null}
                    isEmailVerified={isEmailVerified}
                    savedRecordId={activeSavedId}
                  />
                )}
              </div>
            </section>
          </div>

          {/* Capabilities Icon Cards */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-8"
          >
            <div className="max-w-xl space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600 dark:text-cyan-400">
                Capabilities
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Three verification layers in one workflow
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="aimfna-card aimfna-card-interactive p-6 sm:p-7 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white shadow-md shadow-blue-600/25">
                  <FileCheck2 className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Text &amp; News URLs
                  </h3>
                  <p className="text-[15px] text-slate-600 dark:text-slate-300/85 leading-relaxed">
                    Auto-fetch article links or match claims across India, US, and UK news editions.
                  </p>
                </div>
              </div>

              <div className="aimfna-card aimfna-card-interactive p-6 sm:p-7 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/25">
                  <ImageIcon className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Image Forensics
                  </h3>
                  <p className="text-[15px] text-slate-600 dark:text-slate-300/85 leading-relaxed">
                    Drop or paste screenshots to detect AI generation cues, splicing, and OCR claims.
                  </p>
                </div>
              </div>

              <div className="aimfna-card aimfna-card-interactive p-6 sm:p-7 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/25">
                  <VideoIcon className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Video Inspection
                  </h3>
                  <p className="text-[15px] text-slate-600 dark:text-slate-300/85 leading-relaxed">
                    Inspect clips for synthetic motion, lip-sync drift, and spoken transcript accuracy.
                  </p>
                </div>
              </div>
            </div>
          </motion.section>

          {/* Saved Checks Section */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            <HistoryPanel
              items={historyItems}
              activeId={activeSavedId}
              isSignedIn={Boolean(user)}
              isEmailVerified={isEmailVerified}
              onRequireVerification={openAuthModal}
              onSelect={handleSelectHistory}
              onDelete={handleDeleteHistory}
              onClearAll={handleClearHistory}
            />
          </motion.div>

          {/* Methodology & FAQ Sections */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            <MethodologySection />
          </motion.div>
        </main>

        <footer className="border-t border-slate-200/80 dark:border-white/[0.08] bg-white/55 dark:bg-[#070B14]/70 backdrop-blur-md py-12 px-4 sm:px-8">
          <div className="max-w-[1200px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 text-sm text-slate-600 dark:text-slate-400">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5 text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white">
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <span>AIMFNA</span>
              </div>
              <p className="text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
                Real-time AI media and fake news analyzer combining multimodal forensic inspection with live news cross-checking.
              </p>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-900 dark:text-slate-200">
                Navigation
              </p>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#analyzer" className="hover:text-blue-600 dark:hover:text-cyan-300 transition-colors">
                    Analyzer Workbench
                  </a>
                </li>
                <li>
                  <a href="#history" className="hover:text-blue-600 dark:hover:text-cyan-300 transition-colors">
                    Saved Checks
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-blue-600 dark:hover:text-cyan-300 transition-colors">
                    Common Questions
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-900 dark:text-slate-200">
                Disclaimer
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Trust Scores (5–95) are provided for decision support only. Media uploads are analyzed in memory and never stored—always verify critical claims with primary official sources.
              </p>
            </div>
          </div>
        </footer>

        <AuthModal
          open={authModalOpen}
          user={user}
          onClose={() => setAuthModalOpen(false)}
          onVerified={handleVerified}
        />

        <NicknameModal
          open={nicknameModalOpen}
          user={user}
          currentNickname={nickname}
          onSaved={(saved) => {
            setNickname(saved);
            setNicknameModalOpen(false);
          }}
          onSkip={() => {
            if (user) skippedNicknameUidRef.current = user.uid;
            setNicknameModalOpen(false);
          }}
        />
      </div>
    </MotionConfig>
  );
}
