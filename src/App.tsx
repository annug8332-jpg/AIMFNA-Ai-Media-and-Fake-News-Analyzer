import { onAuthStateChanged, type User } from 'firebase/auth';
import { FileCheck2, Image as ImageIcon, ShieldCheck, Video as VideoIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AnalyzerWorkbench } from './components/AnalyzerWorkbench';
import { GoogleIcon } from './components/GoogleIcon';
import { Header } from './components/Header';
import { HistoryPanel } from './components/HistoryPanel';
import { MethodologySection } from './components/MethodologySection';
import { TrustReportView } from './components/TrustReportView';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import {
  clearUserAnalyses,
  deleteUserAnalysis,
  ensureUserProfile,
  saveAnalysisReport,
  subscribeUserAnalyses,
} from './lib/firestoreStore';
import type { SavedAnalysisRecord, TrustReport } from './types/analysis';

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
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [historyItems, setHistoryItems] = useState<SavedAnalysisRecord[]>([]);
  const [activeReport, setActiveReport] = useState<TrustReport | null>(null);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);

  const reportSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('aimfna-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await ensureUserProfile(nextUser);
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      } else {
        setHistoryItems([]);
        setActiveSavedId(null);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeUserAnalyses(
      user.uid,
      (items) => setHistoryItems(items),
      (err) => console.error('History subscription error:', err.message),
    );
    return () => unsub();
  }, [authReady, user]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    await signOutUser();
    setActiveReport(null);
    setActiveSavedId(null);
  };

  const handleReportComplete = async (report: TrustReport) => {
    setActiveReport(report);
    setActiveSavedId(null);
    setTimeout(() => {
      reportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);

    if (user) {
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
    <div id="top" className="min-h-screen flex flex-col aimfna-canvas-wash text-slate-900 dark:text-slate-100 transition-colors">
      <Header
        user={user}
        authBusy={authBusy}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-20 sm:space-y-24">
        {/* Hero Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center pt-2">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
              AI Media &amp; News Verification
            </p>
            <h1
              className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold text-slate-900 dark:text-white tracking-tight leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Verify{' '}
              <span className="bg-gradient-to-r from-blue-600 via-cyan-600 to-indigo-600 dark:from-blue-400 dark:via-cyan-300 dark:to-indigo-400 bg-clip-text text-transparent">
                news, images &amp; video
              </span>{' '}
              before you share.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300/90 max-w-lg leading-relaxed">
              Check article links, claims, screenshots, and video clips in seconds with Gemini forensics and live Google News cross-checking.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#analyzer"
                className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl transition-colors"
              >
                Start Analyzing
              </a>
              <a
                href="#methodology"
                className="inline-flex items-center justify-center px-5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 bg-white/70 dark:bg-slate-900/60 rounded-xl transition-colors"
              >
                How scoring works
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-80 lg:h-[380px] rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-700/80 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 shadow-xl shadow-blue-950/10 dark:shadow-black/40">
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
              <div className="absolute inset-x-0 bottom-0 p-6">
                <p className="text-xs font-medium text-cyan-300 tracking-wide">
                  Real-Time Multimodal Engine · IN · US · UK News Editions
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Auth Prompt Banner when signed out */}
        {authReady && !user && (
          <section className="border border-blue-200 dark:border-blue-500/35 bg-gradient-to-r from-blue-50 via-indigo-50/75 to-cyan-50/75 dark:from-blue-950/40 dark:via-[#111827]/95 dark:to-cyan-950/35 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>Sign in with Google to run analyses</span>
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Unlock live Gemini verification and save your Trust Reports privately.
              </p>
              {authError && <p className="text-xs text-red-600 dark:text-red-400 pt-1">{authError}</p>}
            </div>
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 dark:border-transparent hover:bg-slate-100 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GoogleIcon className="w-4 h-4 shrink-0" />
              <span>{authBusy ? 'Signing in…' : 'Continue with Google'}</span>
            </button>
          </section>
        )}

        {/* Primary Analyzer Stage (Full-width airy stage) */}
        <section className="max-w-4xl mx-auto w-full space-y-8">
          <AnalyzerWorkbench
            isSignedIn={Boolean(user)}
            onRequireSignIn={handleSignIn}
            onReportComplete={handleReportComplete}
          />

          <div ref={reportSectionRef}>
            {activeReport && (
              <TrustReportView
                key={activeReport.id}
                report={activeReport}
                uid={user?.uid || null}
                savedRecordId={activeSavedId}
              />
            )}
          </div>
        </section>

        {/* 3-Card Feature Showcase */}
        <section className="space-y-8">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
              Capabilities
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Three verification layers in one workflow
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="group rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 hover:border-blue-400/70 dark:hover:border-blue-500/50 transition-colors">
              <div className="relative h-48 overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-cyan-950">
                <img
                  src="/src/assets/images/modality_text_news_1796048511855.jpg"
                  alt="Editorial news article verification and headline matching"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-5 flex items-center gap-2.5 text-white">
                  <FileCheck2 className="w-4 h-4 text-cyan-300 shrink-0" />
                  <h3 className="text-base font-bold tracking-tight">Text &amp; News URLs</h3>
                </div>
              </div>
              <p className="p-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Auto-fetch article links or match claims across India, US, and UK news editions.
              </p>
            </div>

            <div className="group rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 hover:border-blue-400/70 dark:hover:border-blue-500/50 transition-colors">
              <div className="relative h-48 overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950">
                <img
                  src="/src/assets/images/modality_image_lens_1796048511612.jpg"
                  alt="Digital image forensics lens inspecting pixel patterns"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-5 flex items-center gap-2.5 text-white">
                  <ImageIcon className="w-4 h-4 text-blue-300 shrink-0" />
                  <h3 className="text-base font-bold tracking-tight">Image Forensics</h3>
                </div>
              </div>
              <p className="p-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Drop or paste screenshots to detect AI generation cues, splicing, and OCR claims.
              </p>
            </div>

            <div className="group rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 hover:border-blue-400/70 dark:hover:border-blue-500/50 transition-colors">
              <div className="relative h-48 overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950">
                <img
                  src="/src/assets/images/modality_video_reel_1796048512485.jpg"
                  alt="Video timeline inspection for deepfake detection"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-5 flex items-center gap-2.5 text-white">
                  <VideoIcon className="w-4 h-4 text-emerald-300 shrink-0" />
                  <h3 className="text-base font-bold tracking-tight">Video Inspection</h3>
                </div>
              </div>
              <p className="p-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Inspect clips for synthetic motion, lip-sync drift, and spoken transcript accuracy.
              </p>
            </div>
          </div>
        </section>

        {/* Saved Checks Section (Full-width airy grid instead of cramped sidebar) */}
        <HistoryPanel
          items={historyItems}
          activeId={activeSavedId}
          isSignedIn={Boolean(user)}
          onSelect={handleSelectHistory}
          onDelete={handleDeleteHistory}
          onClearAll={handleClearHistory}
        />

        <MethodologySection />
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800/80 py-8 px-5 sm:px-8 text-xs text-slate-500">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>AIMFNA — AI Media &amp; Fake News Analyzer</span>
          <span>Decision-support guidance only. Always verify critical claims with primary official sources.</span>
        </div>
      </footer>
    </div>
  );
}
