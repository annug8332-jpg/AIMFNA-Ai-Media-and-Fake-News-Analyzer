import {
  ChevronDown,
  Compass,
  ScanEye,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

const FACTORS = [
  {
    pts: '35 pts',
    title: 'Evidence Support',
    desc: 'Google Search grounding, live Google News coverage, and verified fact-checks.',
    Icon: SearchCheck,
    accent: 'from-blue-600 to-cyan-500',
  },
  {
    pts: '25 pts',
    title: 'Source Reliability',
    desc: 'Named publishers, official institutions, and absence of chain-forward cues.',
    Icon: ShieldCheck,
    accent: 'from-blue-600 to-indigo-600',
  },
  {
    pts: '20 pts',
    title: 'Context Consistency',
    desc: 'Neutral tone, verifiable dates, and alignment across captions and visuals.',
    Icon: Compass,
    accent: 'from-cyan-500 to-blue-600',
  },
  {
    pts: '20 pts',
    title: 'Media Authenticity',
    desc: 'AI diffusion, image splicing, and video lip-sync or synthetic motion checks.',
    Icon: ScanEye,
    accent: 'from-indigo-600 to-blue-500',
  },
];

const FAQS = [
  {
    q: 'How are text, images, and videos verified together?',
    a: 'Gemini inspects each submitted modality in parallel, then cross-checks extracted claims against Google Search, multi-edition Google News, and Wikipedia into a unified 5–95 score.',
  },
  {
    q: 'Are uploaded images or videos stored?',
    a: 'No. Media binaries are processed in memory and discarded immediately after scoring; only your Trust Report summary is saved to your account.',
  },
  {
    q: 'Is the Trust Score a 100% guarantee?',
    a: 'No. Scores range from 5 to 95 as decision-support guidance—always check the cited articles before sharing critical claims.',
  },
];

export function MethodologyGuide() {
  return (
    <div id="methodology" className="space-y-5 pt-4 border-t border-slate-200/80 dark:border-white/[0.08]">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold tracking-[0.16em] uppercase text-blue-600 dark:text-cyan-400">
          Methodology
        </p>
        <h5 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
          How AIMFNA calculates the verdict &amp; Trust Score
        </h5>
        <p className="text-sm text-slate-600 dark:text-slate-300/85 leading-relaxed">
          Every submission is scored across four weighted pillars and capped automatically if fact-checks debunk a claim or synthetic media is detected.
        </p>
      </div>

      {/* Verdict Scale Bar */}
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#070B14]/70 space-y-4">
        <div className="grid grid-cols-10 gap-2 h-2.5">
          <div className="col-span-4 rounded-full bg-gradient-to-r from-red-600 to-rose-500" />
          <div className="col-span-3 rounded-full bg-gradient-to-r from-amber-500 to-orange-400" />
          <div className="col-span-3 rounded-full bg-gradient-to-r from-emerald-500 to-green-500" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-xl border border-red-200/80 dark:border-red-500/20 bg-red-50/70 dark:bg-red-950/20 px-3.5 py-2.5 space-y-0.5">
            <span className="text-xs font-mono font-bold text-red-600 dark:text-red-400 tabular-nums">
              0–39
            </span>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Fake
            </p>
          </div>

          <div className="rounded-xl border border-amber-200/80 dark:border-amber-500/20 bg-amber-50/70 dark:bg-amber-950/20 px-3.5 py-2.5 space-y-0.5">
            <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              40–69
            </span>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Doubtful
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/20 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 py-2.5 space-y-0.5">
            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              70–100
            </span>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Reliable (Real)
            </p>
          </div>
        </div>
      </div>

      {/* 4 Weighted Pillars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {FACTORS.map(({ pts, title, desc, Icon, accent }) => (
          <div
            key={title}
            className="p-4 rounded-2xl border border-slate-200/85 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#070B14]/70 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`w-8 h-8 rounded-lg bg-gradient-to-br ${accent} flex items-center justify-center text-white shrink-0`}
              >
                <Icon className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <span className="text-xs font-mono font-bold text-blue-600 dark:text-cyan-300 tabular-nums">
                {pts}
              </span>
            </div>
            <h6 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h6>
            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300/85 leading-relaxed">
              {desc}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MethodologySection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section id="faq" className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-[0.16em] uppercase text-blue-600 dark:text-cyan-400">
          FAQ
        </p>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Common questions
        </h2>
      </div>

      <div className="aimfna-card divide-y divide-slate-200/80 dark:divide-white/[0.08] overflow-hidden">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left text-[15px] sm:text-base font-semibold text-slate-900 dark:text-white hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
              >
                <span>{item.q}</span>
                <span
                  className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all duration-200 ${
                    isOpen
                      ? 'bg-blue-600/10 dark:bg-cyan-400/15 border-blue-500/30 dark:border-cyan-400/30 text-blue-600 dark:text-cyan-300'
                      : 'bg-slate-100/80 dark:bg-slate-900/70 border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <ChevronDown
                    strokeWidth={1.75}
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="px-6 pb-5 pt-0.5 text-[15px] text-slate-600 dark:text-slate-300/85 leading-relaxed max-w-3xl">
                      {item.a}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
