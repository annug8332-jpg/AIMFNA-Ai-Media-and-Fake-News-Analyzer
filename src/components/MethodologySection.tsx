import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

const FACTORS = [
  {
    pts: '35 pts',
    title: 'Evidence Support',
    desc: 'Google Search grounding, multi-edition Google News, and verified fact-checks.',
  },
  {
    pts: '25 pts',
    title: 'Source Reliability',
    desc: 'Named publishers, official institutions, and absence of chain-forward cues.',
  },
  {
    pts: '20 pts',
    title: 'Context Consistency',
    desc: 'Neutral tone, verifiable dates, and alignment across captions and visuals.',
  },
  {
    pts: '20 pts',
    title: 'Media Authenticity',
    desc: 'AI diffusion, image splicing, and video lip-sync or synthetic motion checks.',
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

export function MethodologySection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="space-y-16">
      <section id="methodology" className="space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-blue-600 dark:text-blue-400">
            Methodology
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            How the Trust Score works
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Every submission is scored across four weighted pillars and capped automatically when fact-checks debunk a claim or synthetic manipulation is detected.
          </p>
        </div>

        {/* Scale Bar */}
        <div className="border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 rounded-2xl p-6 space-y-3">
          <div className="grid grid-cols-10 gap-2 h-2.5">
            <div className="col-span-3 rounded-full bg-gradient-to-r from-red-600 to-rose-500" />
            <div className="col-span-3 rounded-full bg-gradient-to-r from-amber-500 to-orange-400" />
            <div className="col-span-4 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-1">
            <div>
              <span className="font-semibold text-red-600 dark:text-red-400 tabular-nums">0–30</span>
              <span className="text-slate-400 dark:text-slate-500 mx-1.5">·</span>
              <span className="text-slate-700 dark:text-slate-300">Fake / Manipulated</span>
            </div>
            <div>
              <span className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">31–60</span>
              <span className="text-slate-400 dark:text-slate-500 mx-1.5">·</span>
              <span className="text-slate-700 dark:text-slate-300">Doubtful / Unverified</span>
            </div>
            <div>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">61–100</span>
              <span className="text-slate-400 dark:text-slate-500 mx-1.5">·</span>
              <span className="text-slate-700 dark:text-slate-300">Reliable / Authentic</span>
            </div>
          </div>
        </div>

        {/* 4-Card Rubric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FACTORS.map((f) => (
            <div
              key={f.title}
              className="border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 rounded-2xl p-6 space-y-2.5"
            >
              <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                {f.pts}
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{f.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-blue-600 dark:text-blue-400">
            FAQ
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Common questions
          </h2>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800 bg-white/95 dark:bg-[#111827]/95 overflow-hidden transition-colors">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
