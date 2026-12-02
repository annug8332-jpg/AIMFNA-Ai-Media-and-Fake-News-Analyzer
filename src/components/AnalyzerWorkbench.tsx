import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  MailCheck,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video as VideoIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { auth } from '../lib/firebase';
import type { ModalityReport, StreamProgressEvent, TrustReport } from '../types/analysis';
import { TrustGauge, verdictTextClass } from './TrustGauge';

type InputMode = 'combined' | 'text' | 'image' | 'video';

interface AnalyzerWorkbenchProps {
  isSignedIn: boolean;
  isEmailVerified: boolean;
  greetingName?: string | null;
  onRequireSignIn: () => void;
  onRequireVerification: () => void;
  onReportComplete: (report: TrustReport) => void;
}

const DEMOS = [
  {
    label: 'Viral school closure',
    text: 'BREAKING: Government has ordered all schools across the country to be closed from tomorrow for 15 days. Forward this to all parents immediately!!!',
  },
  {
    label: 'ISRO Chandrayaan-3',
    text: "India's Chandrayaan-3 Vikram lander successfully soft-landed near the Moon's south pole on 23 August 2023, making India the first nation to land in this region. — ISRO",
  },
];

const BARE_URL_RE = /^https?:\/\/[^\s]+$/i;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AnalyzerWorkbench({
  isSignedIn,
  isEmailVerified,
  greetingName,
  onRequireSignIn,
  onRequireVerification,
  onReportComplete,
}: AnalyzerWorkbenchProps) {
  const [mode, setMode] = useState<InputMode>('combined');
  const [articleUrl, setArticleUrl] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [importedNote, setImportedNote] = useState<string | null>(null);

  const [text, setText] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);

  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Real-time streaming state
  const [stages, setStages] = useState<
    Array<{ step: number; label: string; status: 'running' | 'done'; detail?: string }>
  >([]);
  const [livePartialScore, setLivePartialScore] = useState<number | null>(null);
  const [liveModalities, setLiveModalities] = useState<ModalityReport[]>([]);
  const [liveEvidence, setLiveEvidence] = useState<StreamProgressEvent['evidenceSummary'] | null>(
    null,
  );

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  useEffect(() => {
    if (!videoFile) {
      setVideoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setVideoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  const handleImagePick = useCallback((file: File | undefined, sourceLabel?: string) => {
    setError(null);
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Unsupported image format. Please choose PNG, JPEG, WEBP, or GIF.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Image exceeds the 12 MB limit.');
      return;
    }
    setImageFile(file);
    if (sourceLabel) {
      setPasteNotice(sourceLabel);
      setTimeout(() => setPasteNotice(null), 3000);
    }
  }, []);

  const handleVideoPick = useCallback((file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)) {
      setError('Unsupported video format. Please choose MP4, WEBM, or MOV.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('Video exceeds the 20 MB limit.');
      return;
    }
    setVideoFile(file);
  }, []);

  // Global Ctrl+V screenshot paste support anywhere on the page when not typing in history search
  useEffect(() => {
    const onWindowPaste = (e: globalThis.ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('#analyzer') || target?.closest('#history') || target?.tagName === 'INPUT') {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            const ext = item.type.split('/')[1] || 'png';
            const named = new File([blob], `pasted-screenshot.${ext}`, { type: item.type });
            if (mode === 'text' || mode === 'video') setMode('combined');
            handleImagePick(named, 'Pasted screenshot from clipboard');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [handleImagePick, mode]);

  const handleWorkbenchPaste = (e: ClipboardEvent<HTMLElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          const ext = item.type.split('/')[1] || 'png';
          const named = new File([blob], `pasted-screenshot.${ext}`, { type: item.type });
          if (mode === 'text' || mode === 'video') setMode('combined');
          handleImagePick(named, 'Pasted screenshot from clipboard');
          return;
        }
      }
    }
  };

  const fetchArticleText = async (rawUrl: string): Promise<string | null> => {
    if (!isSignedIn || !auth.currentUser) {
      onRequireSignIn();
      return null;
    }
    if (!isEmailVerified || !auth.currentUser.emailVerified) {
      onRequireVerification();
      return null;
    }
    const clean = rawUrl.trim();
    if (!BARE_URL_RE.test(clean)) {
      setError('Enter a valid http:// or https:// news article URL.');
      return null;
    }

    setError(null);
    setImportedNote(null);
    setIsFetchingUrl(true);

    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/fetch-url', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: clean }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        combinedText?: string;
        sourceHost?: string;
        title?: string;
        error?: string;
      };

      if (!res.ok || !body.combinedText) {
        throw new Error(body.error || 'Could not import article from that URL.');
      }

      setText(body.combinedText);
      setImportedNote(`Imported from ${body.sourceHost || 'article link'}`);
      return body.combinedText;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch article URL.');
      return null;
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleClear = () => {
    setArticleUrl('');
    setImportedNote(null);
    setPasteNotice(null);
    setText('');
    setImageFile(null);
    setVideoFile(null);
    setError(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const handleAnalyze = async () => {
    setError(null);
    if (!isSignedIn || !auth.currentUser) {
      onRequireSignIn();
      return;
    }
    if (!isEmailVerified || !auth.currentUser.emailVerified) {
      onRequireVerification();
      return;
    }

    let activeText = mode === 'image' || mode === 'video' ? '' : text.trim();
    const activeImage = mode === 'text' || mode === 'video' ? null : imageFile;
    const activeVideo = mode === 'text' || mode === 'image' ? null : videoFile;

    // Auto-fetch if user entered a bare news URL directly in the claim box or URL bar
    if (showText && !activeText && articleUrl.trim()) {
      const fetched = await fetchArticleText(articleUrl);
      if (!fetched) return;
      activeText = fetched;
    } else if (showText && BARE_URL_RE.test(activeText)) {
      const fetched = await fetchArticleText(activeText);
      if (!fetched) return;
      activeText = fetched;
    }

    if (activeText.length < 10 && !activeImage && !activeVideo) {
      setError('Enter at least 10 characters of text, import a news URL, or attach an image/video.');
      return;
    }

    setIsAnalyzing(true);
    setStages([
      {
        step: 1,
        label: 'Connecting to real-time Gemini forensic stream',
        status: 'running',
      },
    ]);
    setLivePartialScore(null);
    setLiveModalities([]);
    setLiveEvidence(null);

    try {
      const token = await auth.currentUser.getIdToken();
      const hasMedia = Boolean(activeImage || activeVideo);

      let response: Response;
      if (hasMedia) {
        const formData = new FormData();
        if (activeText) formData.append('text', activeText);
        if (activeImage) formData.append('image', activeImage);
        if (activeVideo) formData.append('video', activeVideo);

        response = await fetch('/api/analyze', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });
      } else {
        response = await fetch('/api/analyze', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ text: activeText }),
        });
      }

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed (${response.status})`);
      }

      if (!response.body) {
        throw new Error('Streaming response is unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() || '';

        for (const frame of frames) {
          const line = frame
            .split(/\r?\n/)
            .find((l) => l.startsWith('data: '));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6)) as StreamProgressEvent;

          if (typeof payload.partialScore === 'number') {
            setLivePartialScore(payload.partialScore);
          }

          if (payload.type === 'stage' && payload.step && payload.label) {
            setStages((prev) => {
              const next = prev.filter((s) => s.step !== payload.step);
              next.push({
                step: payload.step!,
                label: payload.label!,
                status: payload.status || 'running',
                detail: payload.detail,
              });
              return next.sort((a, b) => a.step - b.step);
            });
          } else if (payload.type === 'modality' && payload.modalityReport) {
            setLiveModalities((prev) => {
              const filtered = prev.filter(
                (m) => m.modality !== payload.modalityReport!.modality,
              );
              return [...filtered, payload.modalityReport!];
            });
          } else if (payload.type === 'evidence' && payload.evidenceSummary) {
            setLiveEvidence(payload.evidenceSummary);
          } else if (payload.type === 'complete' && payload.report) {
            onReportComplete(payload.report);
          } else if (payload.type === 'error') {
            throw new Error(payload.error || 'Real-time analysis failed.');
          }
        }
      }
    } catch (err) {
      console.error('Analyze request failed:', err);
      const rawMsg = err instanceof Error ? err.message : 'Unable to complete verification.';
      setError(
        rawMsg === 'Failed to fetch'
          ? 'Could not reach the analysis server (network or proxy connection interrupted). Please retry.'
          : rawMsg,
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleImageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImage(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleImagePick(file);
  };

  const handleVideoDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingVideo(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleVideoPick(file);
  };

  const showText = mode === 'combined' || mode === 'text';
  const showImage = mode === 'combined' || mode === 'image';
  const showVideo = mode === 'combined' || mode === 'video';

  const modeTabs = [
    { id: 'combined', label: 'All-in-One', Icon: Layers },
    { id: 'text', label: 'Text', Icon: FileText },
    { id: 'image', label: 'Image', Icon: ImageIcon },
    { id: 'video', label: 'Video', Icon: VideoIcon },
  ] as const;

  return (
    <section
      id="analyzer"
      onPaste={handleWorkbenchPaste}
      className="aimfna-card relative overflow-hidden p-5 sm:p-8 lg:p-10 space-y-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 via-cyan-400 to-indigo-600"
      />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          {greetingName && (
            <p className="text-sm font-semibold text-blue-600 dark:text-cyan-400">
              Welcome, {greetingName}
            </p>
          )}
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Verify a Claim or Media
          </h2>
          <p className="text-[15px] text-slate-600 dark:text-slate-300/85">
            Paste a link, text, image, or video.
          </p>
        </div>

        {/* Larger Icon Segmented Mode Control */}
        <div
          className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 p-1.5 bg-slate-100/90 dark:bg-[#070B14]/80 border border-slate-200/85 dark:border-white/10 rounded-xl w-full lg:w-auto shrink-0"
          role="tablist"
          aria-label="Analysis mode"
        >
          {modeTabs.map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(id);
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_6px_18px_-6px_rgba(37,99,235,0.65)]'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/85 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Icon
                  strokeWidth={1.75}
                  className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-blue-600 dark:text-cyan-400'}`}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Tab Content Area */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {/* Text + News URL Auto-Fetch */}
          {showText && (
            <div className="space-y-3.5">
              {/* News URL Fetch Bar */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Link2
                    strokeWidth={1.75}
                    className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  />
                  <input
                    type="url"
                    value={articleUrl}
                    onChange={(e) => setArticleUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (!isFetchingUrl && !isAnalyzing) {
                          void fetchArticleText(articleUrl);
                        }
                      }
                    }}
                    placeholder="Paste a news article URL (https://…)"
                    aria-label="News article URL"
                    className="w-full pl-10 pr-3.5 py-2.5 text-[15px] rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-[#070B14]/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:focus:ring-cyan-400/30 focus:border-blue-500 dark:focus:border-cyan-400 transition-all duration-200"
                  />
                </div>
                <button
                  type="button"
                  disabled={isFetchingUrl || isAnalyzing || !articleUrl.trim()}
                  onClick={() => void fetchArticleText(articleUrl)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white/70 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-300/90 dark:border-white/12 hover:border-blue-400/60 dark:hover:border-cyan-400/45 active:scale-[0.985] disabled:opacity-50 rounded-xl transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isFetchingUrl ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                      <span>Fetching…</span>
                    </>
                  ) : (
                    <>
                      <Globe className="w-4 h-4 text-blue-600 dark:text-cyan-400" strokeWidth={1.75} />
                      <span>Fetch article</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label
                  htmlFor="claim-text"
                  className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" strokeWidth={1.75} />
                  <span>Claim or headline</span>
                  {importedNote && (
                    <span className="text-[13px] text-blue-600 dark:text-cyan-300 font-medium">
                      · {importedNote}
                    </span>
                  )}
                </label>
                <span className="text-[13px] font-mono font-medium tabular-nums text-slate-600 dark:text-slate-300">
                  {text.length} / 4000
                </span>
              </div>

              <textarea
                id="claim-text"
                value={text}
                maxLength={4000}
                onChange={(e) => {
                  setText(e.target.value);
                  if (importedNote) setImportedNote(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!isAnalyzing && !isFetchingUrl) {
                      void handleAnalyze();
                    }
                  }
                }}
                placeholder="Paste a headline, social post, claim, or article URL…"
                className="w-full min-h-[144px] rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-[#070B14]/75 px-4 py-3.5 text-[15px] sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:focus:ring-cyan-400/30 focus:border-blue-500 dark:focus:border-cyan-400 transition-all duration-200 resize-y"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300 mr-0.5">
                    Try an example:
                  </span>
                  {DEMOS.map((demo) => (
                    <button
                      key={demo.label}
                      type="button"
                      onClick={() => {
                        setText(demo.text);
                        setImportedNote(null);
                        setError(null);
                      }}
                      className="px-3.5 py-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-slate-800/75 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-cyan-300 border border-slate-300/80 dark:border-white/10 hover:border-blue-400/70 dark:hover:border-cyan-400/45 active:scale-[0.98] rounded-full transition-all duration-200 cursor-pointer"
                    >
                      {demo.label}
                    </button>
                  ))}
                </div>
                <span className="text-[13px] text-slate-600 dark:text-slate-400">
                  Enter to analyze · Shift+Enter for new line
                </span>
              </div>
            </div>
          )}

          {/* Media Uploaders with Drag-and-Drop & Ctrl+V Paste */}
          {(showImage || showVideo) && (
            <div className="space-y-2.5">
              <div className={`grid gap-4 ${showImage && showVideo ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
                {showImage && (
                  <div
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setIsDraggingImage(true);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!isDraggingImage) setIsDraggingImage(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setIsDraggingImage(false);
                      }
                    }}
                    onDrop={handleImageDrop}
                    className={`group border-2 border-dashed rounded-2xl p-5 transition-all duration-200 ${
                      isDraggingImage
                        ? 'border-blue-500 dark:border-cyan-400 bg-blue-50/90 dark:bg-blue-500/15'
                        : 'border-slate-300/90 dark:border-slate-600/85 hover:border-blue-500 dark:hover:border-cyan-400 hover:bg-blue-50/65 dark:hover:bg-blue-500/10 bg-slate-50/75 dark:bg-[#070B14]/65'
                    }`}
                  >
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => handleImagePick(e.target.files?.[0])}
                      className="hidden"
                    />
                    {!imageFile ? (
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="w-full py-5 flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer"
                      >
                        <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600/12 to-cyan-500/18 dark:from-blue-500/20 dark:to-cyan-400/20 border border-blue-200/80 dark:border-cyan-400/25 group-hover:border-blue-400 dark:group-hover:border-cyan-400/60 group-hover:scale-105 flex items-center justify-center text-blue-600 dark:text-cyan-300 shadow-sm transition-all duration-200">
                          <ImageIcon className="w-7 h-7" strokeWidth={1.75} />
                        </span>
                        <span className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">
                          {isDraggingImage ? 'Drop image here' : 'Drop or paste image (Ctrl+V)'}
                        </span>
                        <span className="text-[13px] text-slate-600 dark:text-slate-300">
                          PNG, JPEG, WEBP · Max 12 MB
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-3">
                        {imagePreviewUrl && (
                          <img
                            src={imagePreviewUrl}
                            alt="Uploaded image preview"
                            className="w-full h-44 object-contain rounded-xl bg-slate-900/10 dark:bg-black/40 border border-slate-200 dark:border-white/10"
                          />
                        )}
                        <div className="flex items-center justify-between gap-3 text-[13px]">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">{imageFile.name}</p>
                            <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                              {imageFile.type} · {formatBytes(imageFile.size)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setImageFile(null);
                              if (imageInputRef.current) imageInputRef.current.value = '';
                            }}
                            className="p-2 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors cursor-pointer"
                            aria-label="Remove image"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {showVideo && (
                  <div
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setIsDraggingVideo(true);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!isDraggingVideo) setIsDraggingVideo(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setIsDraggingVideo(false);
                      }
                    }}
                    onDrop={handleVideoDrop}
                    className={`group border-2 border-dashed rounded-2xl p-5 transition-all duration-200 ${
                      isDraggingVideo
                        ? 'border-blue-500 dark:border-cyan-400 bg-blue-50/90 dark:bg-blue-500/15'
                        : 'border-slate-300/90 dark:border-slate-600/85 hover:border-blue-500 dark:hover:border-cyan-400 hover:bg-blue-50/65 dark:hover:bg-blue-500/10 bg-slate-50/75 dark:bg-[#070B14]/65'
                    }`}
                  >
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={(e) => handleVideoPick(e.target.files?.[0])}
                      className="hidden"
                    />
                    {!videoFile ? (
                      <button
                        type="button"
                        onClick={() => videoInputRef.current?.click()}
                        className="w-full py-5 flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer"
                      >
                        <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600/12 to-cyan-500/18 dark:from-blue-500/20 dark:to-cyan-400/20 border border-blue-200/80 dark:border-cyan-400/25 group-hover:border-blue-400 dark:group-hover:border-cyan-400/60 group-hover:scale-105 flex items-center justify-center text-blue-600 dark:text-cyan-300 shadow-sm transition-all duration-200">
                          <VideoIcon className="w-7 h-7" strokeWidth={1.75} />
                        </span>
                        <span className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">
                          {isDraggingVideo ? 'Drop video here' : 'Drop or select video clip'}
                        </span>
                        <span className="text-[13px] text-slate-600 dark:text-slate-300">
                          MP4, WEBM, MOV · Max 20 MB
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-3">
                        {videoPreviewUrl && (
                          <video
                            src={videoPreviewUrl}
                            controls
                            className="w-full h-44 rounded-xl bg-black border border-slate-200 dark:border-white/10"
                          />
                        )}
                        <div className="flex items-center justify-between gap-3 text-[13px]">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">{videoFile.name}</p>
                            <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                              {videoFile.type} · {formatBytes(videoFile.size)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setVideoFile(null);
                              if (videoInputRef.current) videoInputRef.current.value = '';
                            }}
                            className="p-2 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors cursor-pointer"
                            aria-label="Remove video"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {pasteNotice && (
                <p className="text-[13px] font-medium text-blue-600 dark:text-cyan-300">{pasteNotice}</p>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/80 dark:border-white/[0.08]">
        <button
          type="button"
          disabled={isAnalyzing || isFetchingUrl}
          onClick={handleClear}
          className="px-3.5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60 active:scale-[0.98] rounded-xl transition-all duration-200 disabled:opacity-50 cursor-pointer"
        >
          Clear
        </button>

        <button
          type="button"
          disabled={isAnalyzing || isFetchingUrl}
          onClick={handleAnalyze}
          className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-base font-bold text-white bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-[0_10px_28px_-6px_rgba(37,99,235,0.55)] hover:shadow-[0_14px_32px_-6px_rgba(37,99,235,0.7)] active:scale-[0.985] disabled:opacity-60 rounded-xl transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.75} />
              <span>Scoring in real time…</span>
            </>
          ) : (
            <>
              {isSignedIn && isEmailVerified ? (
                <Sparkles className="w-5 h-5" strokeWidth={1.75} />
              ) : (
                <Upload className="w-5 h-5" strokeWidth={1.75} />
              )}
              <span>
                {!isSignedIn
                  ? 'Sign in to Analyze'
                  : !isEmailVerified
                    ? 'Verify email to Analyze'
                    : 'Analyze & Score'}
              </span>
            </>
          )}
        </button>
      </div>

      {isSignedIn && !isEmailVerified && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-amber-300/90 dark:border-amber-500/35 bg-amber-50/85 dark:bg-amber-500/10 text-sm text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" strokeWidth={1.75} />
            <span>
              Please verify your email address before running analyses or saving Trust Reports.
            </span>
          </div>
          <button
            type="button"
            onClick={onRequireVerification}
            className="inline-flex items-center justify-center px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-100 bg-amber-200/80 dark:bg-amber-500/25 hover:bg-amber-300/80 dark:hover:bg-amber-500/35 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Verify / Resend email
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-xl border border-red-300/90 dark:border-red-500/40 bg-red-50/90 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {/* Real-Time Streaming Progress & Live Partial Score */}
      {isAnalyzing && (
        <div className="border-t border-slate-200/80 dark:border-white/[0.08] pt-6 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 items-center">
          <div className="flex justify-center">
            <TrustGauge
              score={livePartialScore ?? 50}
              label={livePartialScore !== null ? 'Live Partial Score' : 'Initializing…'}
            />
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              {stages.map((s) => (
                <div key={s.step} className="flex items-center gap-2.5 text-sm">
                  {s.status === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" strokeWidth={1.75} />
                  ) : (
                    <Loader2 className="w-4 h-4 text-blue-600 dark:text-cyan-400 animate-spin shrink-0" strokeWidth={1.75} />
                  )}
                  <span
                    className={
                      s.status === 'done'
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-slate-900 dark:text-white font-semibold'
                    }
                  >
                    0{s.step}. {s.label}
                  </span>
                  {s.detail && <span className="text-[13px] text-slate-600 dark:text-slate-400">· {s.detail}</span>}
                </div>
              ))}
            </div>

            {liveModalities.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
                {liveModalities.map((m) => (
                  <div
                    key={m.modality}
                    className="p-3.5 rounded-2xl border border-slate-200/85 dark:border-white/10 bg-slate-50/80 dark:bg-[#070B14]/75 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                        {m.modality}
                      </span>
                      <span className={`font-mono font-bold tabular-nums ${verdictTextClass(m.verdict)}`}>
                        {m.score} / 100
                      </span>
                    </div>
                    <p className="text-[13px] text-slate-600 dark:text-slate-300 line-clamp-2">{m.summary}</p>
                  </div>
                ))}
              </div>
            )}

            {liveEvidence && (
              <div className="flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-300">
                <Search className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" strokeWidth={1.75} />
                <span className="tabular-nums">
                  Retrieved {liveEvidence.newsCount} news · {liveEvidence.webCount} web ·{' '}
                  {liveEvidence.factChecksCount} fact-checks · {liveEvidence.refsCount} references
                  {liveEvidence.headlinePercent !== null
                    ? ` · Closest headline ${liveEvidence.headlinePercent}%`
                    : ''}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
