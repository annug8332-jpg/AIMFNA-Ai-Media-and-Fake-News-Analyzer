import {
  AlertCircle,
  AlertTriangle,
  Check,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Share2,
  Star,
  Video as VideoIcon,
} from 'lucide-react';
import { useState } from 'react';
import { submitAnalysisFeedback } from '../lib/firestoreStore';
import type { ModalityKind, QuickVerdict, TrustReport, Verdict } from '../types/analysis';
import { TrustGauge, verdictForScore, verdictTextClass } from './TrustGauge';

interface TrustReportViewProps {
  report: TrustReport | null;
  quickVerdict?: QuickVerdict | null;
  isQuickLoading?: boolean;
  isStage2Loading?: boolean;
  stage2Error?: string | null;
  onRetryDetailedReport?: () => void;
  uid: string | null;
  isEmailVerified?: boolean;
  savedRecordId: string | null;
}

function modalityIcon(m: ModalityKind) {
  if (m === 'image') return <ImageIcon className="w-4 h-4 text-blue-600 dark:text-cyan-400" strokeWidth={1.75} />;
  if (m === 'video') return <VideoIcon className="w-4 h-4 text-blue-600 dark:text-cyan-400" strokeWidth={1.75} />;
  return <FileText className="w-4 h-4 text-blue-600 dark:text-cyan-400" strokeWidth={1.75} />;
}

function claimStatusClass(status: string): string {
  if (status === 'supported') return 'text-emerald-600 dark:text-emerald-400';
  if (status === 'false') return 'text-red-600 dark:text-red-400';
  if (status === 'disputed') return 'text-amber-600 dark:text-amber-400';
  return 'text-slate-600 dark:text-slate-400';
}

function verdictBannerClass(verdict: Verdict): string {
  if (verdict === 'Fake') {
    return 'border-red-200/90 dark:border-red-500/25 bg-gradient-to-br from-red-50/90 via-rose-50/50 to-white dark:from-red-950/35 dark:via-[#111827] dark:to-[#0C1220]';
  }
  if (verdict === 'Doubtful') {
    return 'border-amber-200/90 dark:border-amber-500/25 bg-gradient-to-br from-amber-50/90 via-orange-50/40 to-white dark:from-amber-950/30 dark:via-[#111827] dark:to-[#0C1220]';
  }
  return 'border-emerald-200/90 dark:border-emerald-500/25 bg-gradient-to-br from-emerald-50/90 via-cyan-50/45 to-white dark:from-emerald-950/30 dark:via-[#111827] dark:to-[#0C1220]';
}

export function TrustReportView({
  report,
  quickVerdict = null,
  isQuickLoading = false,
  isStage2Loading = false,
  stage2Error = null,
  onRetryDetailedReport,
  uid,
  isEmailVerified = false,
  savedRecordId,
}: TrustReportViewProps) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showAllNews, setShowAllNews] = useState(false);

  // Enforce agreement between score band (70-100 Reliable, 40-69 Doubtful, 0-39 Fake) and headline verdict
  const agreedVerdict: Verdict | null = report
    ? verdictForScore(report.trustScore)
    : quickVerdict?.verdict || null;

  const quickVerdictAdjusted = Boolean(
    report && quickVerdict && agreedVerdict && quickVerdict.verdict !== agreedVerdict,
  );

  const newsSources = report ? report.sources.filter((s) => s.kind === 'news') : [];
  const otherSources = report ? report.sources.filter((s) => s.kind !== 'news') : [];
  const visibleNews = showAllNews ? newsSources : newsSources.slice(0, 5);

  const hasRelatedHeadline = Boolean(report?.headlineMatch && report.headlineMatch.percent > 0);

  const handleShare = async () => {
    if (!report || !agreedVerdict) return;
    const summaryText = `AIMFNA Authenticity Score: ${report.trustScore}/100 (${agreedVerdict}) — ${report.summary}`;
    if (navigator.share) {
      try {
        await navigator.share({ text: summaryText });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSubmitFeedback = async () => {
    if (!rating) {
      setFeedbackMsg('Select a star rating first.');
      return;
    }
    if (!uid || !savedRecordId || !isEmailVerified) {
      setFeedbackMsg('Sign in with a verified email to save feedback on this report.');
      return;
    }
    setSubmittingFeedback(true);
    setFeedbackMsg(null);
    try {
      await submitAnalysisFeedback(uid, savedRecordId, rating, comment);
      setFeedbackMsg('Feedback saved. Thank you for helping calibrate AIMFNA.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Failed to save feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <article className="aimfna-card p-5 sm:p-8 lg:p-10 space-y-8">
      {/* Stage 1 Quick Verdict Banner (before Stage 2 completes) or Final Reconciled Top Card */}
      {!report ? (
        <div
          className={`p-5 sm:p-7 rounded-2xl border transition-colors ${
            quickVerdict
              ? verdictBannerClass(quickVerdict.verdict)
              : 'border-slate-200/85 dark:border-white/[0.08] bg-slate-50/75 dark:bg-[#070B14]/70'
          }`}
        >
          {isQuickLoading && !quickVerdict ? (
            <div className="flex items-center gap-3.5 py-2">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400 shrink-0" strokeWidth={1.75} />
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600 dark:text-cyan-400">
                  Quick Verdict
                </p>
                <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Checking initial authenticity…
                </p>
              </div>
            </div>
          ) : quickVerdict ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-600 dark:text-slate-400">
                Quick Verdict
              </p>
              <h3
                className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${verdictTextClass(quickVerdict.verdict)}`}
              >
                {quickVerdict.verdict}
              </h3>
              <p className="text-[15px] sm:text-base text-slate-800 dark:text-slate-200 leading-relaxed max-w-3xl">
                {quickVerdict.reason}
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        <div
          className={`flex flex-col md:flex-row items-center md:items-start gap-6 p-5 sm:p-6 rounded-2xl border ${verdictBannerClass(agreedVerdict!)}`}
        >
          <TrustGauge
            score={report.trustScore}
            verdict={agreedVerdict!}
            label="Authenticity Score"
          />

          <div className="flex-1 space-y-3 min-w-0 w-full">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>Modalities: {report.modalities.join(' + ')}</span>
              {report.tone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Tone: {report.tone}</span>
                </>
              )}
              {quickVerdictAdjusted && quickVerdict && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    Updated from initial quick verdict ({quickVerdict.verdict}) to match Authenticity Score
                  </span>
                </>
              )}
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug tracking-tight">
              {report.summary}
            </h3>

            <p className="text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed">
              <span className="font-semibold text-slate-900 dark:text-white">Recommended action: </span>
              {report.advice}
            </p>

            {!report.evidenceAvailable && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-amber-300/90 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-500/10 text-sm text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>
                  No matching external news, fact-check, or reference article was found. This score relies primarily on forensic media and linguistic inspection—treat uncorroborated claims with extra caution.
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stage 2 Skeleton Loaders while detailed report is generating */}
      {!report && isStage2Loading && (
        <div className="space-y-6 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-blue-600 dark:text-cyan-400">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={1.75} />
            <span>Generating detailed report...</span>
          </div>

          {/* Gauge + summary skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-[224px_1fr] gap-6 items-center animate-pulse">
            <div className="h-36 rounded-2xl bg-slate-200/75 dark:bg-slate-800/70" />
            <div className="space-y-3">
              <div className="h-4 w-36 rounded bg-slate-200/80 dark:bg-slate-800/80" />
              <div className="h-6 w-5/6 rounded bg-slate-200/80 dark:bg-slate-800/80" />
              <div className="h-4 w-4/5 rounded bg-slate-200/70 dark:bg-slate-800/70" />
              <div className="h-4 w-2/3 rounded bg-slate-200/70 dark:bg-slate-800/70" />
            </div>
          </div>

          {/* Modality breakdown skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-32 rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-slate-100/80 dark:bg-slate-800/50 p-4 space-y-2.5"
              >
                <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-700/80" />
                <div className="h-3.5 w-full rounded bg-slate-200/80 dark:bg-slate-700/60" />
                <div className="h-3.5 w-4/5 rounded bg-slate-200/80 dark:bg-slate-700/60" />
              </div>
            ))}
          </div>

          {/* Closest headline & 4-factor table skeleton */}
          <div className="space-y-4 animate-pulse">
            <div className="h-14 rounded-2xl bg-slate-100/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/[0.06]" />
            <div className="h-44 rounded-2xl bg-slate-100/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/[0.06]" />
          </div>
        </div>
      )}

      {/* Stage 2 failure state keeping Stage 1 verdict visible + Retry detailed report */}
      {!report && !isStage2Loading && stage2Error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl border border-red-300/90 dark:border-red-500/40 bg-red-50/90 dark:bg-red-500/10 text-sm text-red-800 dark:text-red-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" strokeWidth={1.75} />
            <div className="space-y-0.5">
              <p className="font-semibold">Detailed report could not be completed</p>
              <p className="text-red-700 dark:text-red-300">{stage2Error}</p>
            </div>
          </div>

          {onRetryDetailedReport && (
            <button
              type="button"
              onClick={onRetryDetailedReport}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl shadow-sm active:scale-[0.985] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
              <span>Retry detailed report</span>
            </button>
          )}
        </div>
      )}

      {/* Full Stage 2 Sections */}
      {report && (
        <>
          {/* Per-Modality Breakdown */}
          {report.modalityReports.length > 0 && (
            <section className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 space-y-4">
              <h4 className="text-xs font-semibold text-blue-600 dark:text-cyan-400 uppercase tracking-[0.16em]">
                Modality Authenticity Breakdown
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {report.modalityReports.map((mod) => {
                  const modVerdict = verdictForScore(mod.score);
                  return (
                    <div
                      key={mod.modality}
                      className="p-4 rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#070B14]/70 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white capitalize">
                          {modalityIcon(mod.modality)}
                          <span>{mod.modality}</span>
                        </div>
                        <div className="text-sm font-mono font-bold tabular-nums">
                          <span className={verdictTextClass(modVerdict)}>{mod.score}</span>
                          <span className="text-slate-500"> / 100</span>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        <span>Verdict: </span>
                        <span className={`font-semibold ${verdictTextClass(modVerdict)}`}>
                          {modVerdict}
                        </span>
                        {mod.isAiGenerated && (
                          <>
                            <span className="mx-1.5 text-slate-400 dark:text-slate-600">·</span>
                            <span className="text-red-600 dark:text-red-400 font-medium">
                              AI-Generated Cues
                            </span>
                          </>
                        )}
                        {mod.isManipulated && (
                          <>
                            <span className="mx-1.5 text-slate-400 dark:text-slate-600">·</span>
                            <span className="text-red-600 dark:text-red-400 font-medium">
                              Edited / Manipulated
                            </span>
                          </>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {mod.summary}
                      </p>

                      {mod.indicators.length > 0 && (
                        <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                          {mod.indicators.slice(0, 4).map((ind) => (
                            <li key={ind}>{ind}</li>
                          ))}
                        </ul>
                      )}

                      {mod.extractedText && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-semibold text-slate-800 dark:text-slate-300">
                            Extracted OCR / Transcript:{' '}
                          </span>
                          <span className="italic">{mod.extractedText.slice(0, 180)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Closest Live News Headline */}
          <section className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 space-y-2.5">
            {hasRelatedHeadline && report.headlineMatch ? (
              <>
                <div className="flex items-center justify-between gap-4 text-sm">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {report.headlineMatch.passed
                      ? 'Live Headline Match'
                      : 'Closest Live News Headline'}
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      report.headlineMatch.passed
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {report.headlineMatch.percent}% match
                  </span>
                </div>

                <div className="relative h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      report.headlineMatch.passed ? 'bg-emerald-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${Math.min(100, report.headlineMatch.percent)}%` }}
                  />
                </div>

                <a
                  href={report.headlineMatch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-blue-600 dark:text-cyan-400 hover:underline break-words"
                >
                  <span>
                    {report.headlineMatch.title}
                    {report.headlineMatch.source ? ` (${report.headlineMatch.source})` : ''}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                </a>
              </>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#070B14]/70">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Closest Live News Headline
                </span>
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  No matching source found
                </span>
              </div>
            )}
          </section>

          {/* 4-Factor Scoring Rubric Table */}
          <section className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 space-y-4">
            <h4 className="text-xs font-semibold text-blue-600 dark:text-cyan-400 uppercase tracking-[0.16em]">
              4-Factor Scoring Breakdown
            </h4>

            <div className="overflow-x-auto border border-slate-200/85 dark:border-white/[0.08] rounded-2xl">
              <table className="w-full text-left text-sm border-collapse min-w-[520px]">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/90 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-4 font-semibold">Factor</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Points</th>
                    <th className="py-2.5 px-4 font-semibold">Rationale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
                  {report.factors.map((f) => (
                    <tr key={f.key}>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {f.label}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {f.points} / {f.max}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{f.reason}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100/80 dark:bg-slate-900/60 font-semibold text-slate-900 dark:text-white">
                    <td className="py-2.5 px-4">Authenticity Score</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {report.trustScore} / 100
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-normal">
                      Verdict: {agreedVerdict}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {report.limits.length > 0 && (
              <ul className="space-y-1.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 rounded-lg p-3.5 list-disc pl-7">
                {report.limits.map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
              </ul>
            )}
          </section>

          {/* Reasons & Red Flags */}
          {(report.reasons.length > 0 || report.redFlags.length > 0) && (
            <section className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              {report.reasons.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-blue-600 dark:text-cyan-400 uppercase tracking-[0.16em]">
                    Key Findings
                  </h4>
                  <ul className="space-y-1.5 text-[15px] text-slate-700 dark:text-slate-300 list-disc pl-5">
                    {report.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {report.redFlags.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-[0.16em]">
                    Warning Signals Detected
                  </h4>
                  <ul className="space-y-1.5 text-[15px] text-red-700 dark:text-red-300 list-disc pl-5">
                    {report.redFlags.map((flag) => (
                      <li key={flag}>{flag}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Claims Verified */}
          {report.claims.length > 0 && (
            <section className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 space-y-3">
              <h4 className="text-xs font-semibold text-blue-600 dark:text-cyan-400 uppercase tracking-[0.16em]">
                Claims Checked
              </h4>
              <div className="divide-y divide-slate-200/80 dark:divide-white/[0.08] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl bg-slate-50/80 dark:bg-[#070B14]/70 overflow-hidden">
                {report.claims.map((c, idx) => (
                  <div key={`${c.text}-${idx}`} className="p-4 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2 text-[15px]">
                      <span
                        className={`text-xs font-bold uppercase tracking-wide ${claimStatusClass(c.status)}`}
                      >
                        {c.status}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {c.text}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300/85 leading-relaxed">
                      {c.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Dedicated Google News Coverage Section */}
          <section className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-blue-600 dark:text-cyan-400 uppercase tracking-[0.16em]">
                  Google News Coverage
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300/85 mt-1">
                  Ranked articles from live Google News search
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {newsSources.length} {newsSources.length === 1 ? 'article' : 'articles'}
              </span>
            </div>

            {newsSources.length === 0 ? (
              <div className="border border-slate-200/85 dark:border-white/[0.08] rounded-2xl bg-slate-50/80 dark:bg-[#070B14]/70 p-4 text-sm text-slate-600 dark:text-slate-400">
                No matching Google News articles were found for this submission.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="divide-y divide-slate-200/80 dark:divide-white/[0.08] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl bg-slate-50/80 dark:bg-[#070B14]/70 overflow-hidden">
                  {visibleNews.map((src, idx) => {
                    const isDebunk = Boolean(src.rating && /debunk|fact-check/i.test(src.rating));
                    const pctMatch = src.rating?.match(/^(\d+)%/);
                    const isStrongMatch = pctMatch ? Number(pctMatch[1]) >= 60 : false;

                    return (
                      <a
                        key={`${src.url}-${idx}`}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-4 p-4 hover:bg-blue-50/60 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 pt-0.5 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {src.source}
                              </span>
                              {src.publishedAt && (
                                <>
                                  <span
                                    className="text-slate-400 dark:text-slate-600"
                                    aria-hidden="true"
                                  >
                                    ·
                                  </span>
                                  <span className="tabular-nums">
                                    {new Date(src.publishedAt).toLocaleDateString()}
                                  </span>
                                </>
                              )}
                              {src.rating && (
                                <>
                                  <span
                                    className="text-slate-400 dark:text-slate-600"
                                    aria-hidden="true"
                                  >
                                    ·
                                  </span>
                                  <span
                                    className={`font-semibold tabular-nums ${
                                      isDebunk
                                        ? 'text-red-600 dark:text-red-400'
                                        : isStrongMatch
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-blue-600 dark:text-blue-400'
                                    }`}
                                  >
                                    {src.rating}
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                              {src.title}
                            </p>
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-1" />
                      </a>
                    );
                  })}
                </div>

                {newsSources.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllNews((prev) => !prev)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300/90 dark:border-white/12 bg-white/60 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:border-blue-400/60 dark:hover:border-cyan-400/45 active:scale-[0.985] rounded-xl transition-all duration-200 cursor-pointer"
                  >
                    {showAllNews
                      ? 'Show top 5 news articles'
                      : `Show all ${newsSources.length} news articles`}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Web, Fact-Checks & References */}
          {otherSources.length > 0 && (
            <section className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 space-y-3">
              <h4 className="text-xs font-semibold text-blue-600 dark:text-cyan-400 uppercase tracking-[0.16em]">
                Web, Fact-Checks &amp; References
              </h4>
              <div className="divide-y divide-slate-200/80 dark:divide-white/[0.08] border border-slate-200/85 dark:border-white/[0.08] rounded-2xl bg-slate-50/80 dark:bg-[#070B14]/70 overflow-hidden">
                {otherSources.map((src, idx) => (
                  <a
                    key={`${src.url}-${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-4 p-4 hover:bg-blue-50/60 dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        <span className="uppercase font-semibold text-blue-600 dark:text-cyan-400">
                          {src.kind}
                        </span>
                        <span className="mx-1.5 text-slate-400 dark:text-slate-600">·</span>
                        <span>{src.source}</span>
                        {src.rating && (
                          <>
                            <span className="mx-1.5 text-slate-400 dark:text-slate-600">·</span>
                            <span className="text-slate-800 dark:text-slate-200 font-medium">
                              {src.rating}
                            </span>
                          </>
                        )}
                        {src.publishedAt && (
                          <>
                            <span className="mx-1.5 text-slate-400 dark:text-slate-600">·</span>
                            <span className="tabular-nums">
                              {new Date(src.publishedAt).toLocaleDateString()}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-[15px] font-medium text-slate-900 dark:text-slate-100 truncate">
                        {src.title}
                      </p>
                    </div>
                    <ExternalLink
                      className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-1"
                      strokeWidth={1.75}
                    />
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* Feedback & Share */}
          <section className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Rate accuracy:
                </span>
                <div className="flex items-center gap-1" role="group" aria-label="Star rating">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`${star} star${star > 1 ? 's' : ''}`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        strokeWidth={1.75}
                        className={`w-5 h-5 transition-colors ${
                          star <= rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  maxLength={500}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Optional note or correction…"
                  className="flex-1 min-w-[200px] px-3.5 py-2 text-sm rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-[#070B14]/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:focus:ring-cyan-400/30 focus:border-blue-500 dark:focus:border-cyan-400 transition-all duration-200"
                />
                <button
                  type="button"
                  disabled={submittingFeedback}
                  onClick={handleSubmitFeedback}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-[0_6px_18px_-6px_rgba(37,99,235,0.55)] active:scale-[0.985] disabled:opacity-50 rounded-xl transition-all duration-200 cursor-pointer"
                >
                  {submittingFeedback ? 'Saving…' : 'Submit feedback'}
                </button>
              </div>
              {feedbackMsg && (
                <p className="text-xs text-slate-600 dark:text-slate-400">{feedbackMsg}</p>
              )}
            </div>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 border border-slate-300/90 dark:border-white/12 bg-white/60 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:border-blue-400/60 dark:hover:border-cyan-400/45 active:scale-[0.985] rounded-xl transition-all duration-200 self-start sm:self-end shrink-0 cursor-pointer"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} />
              ) : (
                <Share2 className="w-4 h-4" strokeWidth={1.75} />
              )}
              <span>{copied ? 'Copied summary' : 'Share report'}</span>
            </button>
          </section>
        </>
      )}
    </article>
  );
}
