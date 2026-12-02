import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video as VideoIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { auth } from '../lib/firebase';
import type { ModalityReport, StreamProgressEvent, TrustReport } from '../types/analysis';
import { TrustGauge, verdictTextClass } from './TrustGauge';

type InputMode = 'combined' | 'text' | 'image' | 'video';

interface AnalyzerWorkbenchProps {
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onReportComplete: (report: TrustReport) => void;
}

const DEMOS = [
  {
    label: 'Demo A · Viral school closure',
    text: 'BREAKING: Government has ordered all schools across the country to be closed from tomorrow for 15 days. Forward this to all parents immediately!!!',
  },
  {
    label: 'Demo B · ISRO Chandrayaan-3',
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
  onRequireSignIn,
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

  return (
    <section
      id="analyzer"
      onPaste={handleWorkbenchPaste}
      className="relative overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 rounded-2xl p-6 sm:p-8 space-y-7 shadow-lg shadow-slate-900/5 dark:shadow-black/30 transition-colors"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 via-cyan-500 to-indigo-600"
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Verify a Claim or Media
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Paste a link, text, image, or video.
          </p>
        </div>

        {/* Segmented Mode Control */}
        <div
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg self-start shrink-0"
          role="tablist"
          aria-label="Analysis mode"
        >
          {(
            [
              { id: 'combined', label: 'All-in-One' },
              { id: 'text', label: 'Text' },
              { id: 'image', label: 'Image' },
              { id: 'video', label: 'Video' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              onClick={() => {
                setMode(tab.id);
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === tab.id
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Text + News URL Auto-Fetch */}
      {showText && (
        <div className="space-y-3">
          {/* News URL Fetch Bar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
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
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
            <button
              type="button"
              disabled={isFetchingUrl || isAnalyzing || !articleUrl.trim()}
              onClick={() => void fetchArticleText(articleUrl)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isFetchingUrl ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Fetching…</span>
                </>
              ) : (
                <>
                  <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Fetch article</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
            <label htmlFor="claim-text" className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Claim or headline</span>
              {importedNote && (
                <span className="text-emerald-600 dark:text-emerald-400 font-normal">
                  · {importedNote}
                </span>
              )}
            </label>
            <span className="font-mono tabular-nums">{text.length} / 4000</span>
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
            className="w-full min-h-[140px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] px-4 py-3.5 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-blue-500 transition-colors resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {DEMOS.map((demo) => (
                <button
                  key={demo.label}
                  type="button"
                  onClick={() => {
                    setText(demo.text);
                    setImportedNote(null);
                    setError(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  {demo.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500">
              Enter to analyze · Shift+Enter for new line
            </span>
          </div>
        </div>
      )}

      {/* Media Uploaders with Drag-and-Drop & Ctrl+V Paste */}
      {(showImage || showVideo) && (
        <div className="space-y-2">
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
                className={`border border-dashed rounded-lg p-4 transition-colors ${
                  isDraggingImage
                    ? 'border-blue-500 bg-blue-50/85 dark:bg-blue-500/15'
                    : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500/60 bg-gradient-to-b from-slate-50 to-blue-50/40 dark:from-[#0C1322] dark:to-[#090D16]'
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
                    className="w-full py-6 flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
                      <ImageIcon className="w-5 h-5" />
                    </span>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {isDraggingImage ? 'Drop image here' : 'Drop or paste image (Ctrl+V)'}
                    </span>
                    <span className="text-xs text-slate-500">
                      PNG, JPEG, WEBP · Max 12 MB
                    </span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    {imagePreviewUrl && (
                      <img
                        src={imagePreviewUrl}
                        alt="Uploaded image preview"
                        className="w-full h-44 object-contain rounded-md bg-slate-900/10 dark:bg-black/40 border border-slate-200 dark:border-slate-800"
                      />
                    )}
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{imageFile.name}</p>
                        <p className="text-slate-500 tabular-nums">
                          {imageFile.type} · {formatBytes(imageFile.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setImageFile(null);
                          if (imageInputRef.current) imageInputRef.current.value = '';
                        }}
                        className="p-2 text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors cursor-pointer"
                        aria-label="Remove image"
                      >
                        <Trash2 className="w-4 h-4" />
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
                className={`border border-dashed rounded-lg p-4 transition-colors ${
                  isDraggingVideo
                    ? 'border-blue-500 bg-blue-50/85 dark:bg-blue-500/15'
                    : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500/60 bg-gradient-to-b from-slate-50 to-indigo-50/40 dark:from-[#0C1322] dark:to-[#090D16]'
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
                    className="w-full py-6 flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
                      <VideoIcon className="w-5 h-5" />
                    </span>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {isDraggingVideo ? 'Drop video here' : 'Drop or select video clip'}
                    </span>
                    <span className="text-xs text-slate-500">
                      MP4, WEBM, MOV · Max 20 MB
                    </span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    {videoPreviewUrl && (
                      <video
                        src={videoPreviewUrl}
                        controls
                        className="w-full h-44 rounded-md bg-black border border-slate-200 dark:border-slate-800"
                      />
                    )}
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{videoFile.name}</p>
                        <p className="text-slate-500 tabular-nums">
                          {videoFile.type} · {formatBytes(videoFile.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoFile(null);
                          if (videoInputRef.current) videoInputRef.current.value = '';
                        }}
                        className="p-2 text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors cursor-pointer"
                        aria-label="Remove video"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {pasteNotice && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">{pasteNotice}</p>
          )}
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800/80">
        <button
          type="button"
          disabled={isAnalyzing || isFetchingUrl}
          onClick={handleClear}
          className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
        >
          Clear
        </button>

        <button
          type="button"
          disabled={isAnalyzing || isFetchingUrl}
          onClick={handleAnalyze}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Scoring in real time…</span>
            </>
          ) : (
            <>
              {isSignedIn ? <Sparkles className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
              <span>{isSignedIn ? 'Analyze & Score' : 'Sign in to Analyze'}</span>
            </>
          )}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 text-sm text-red-700 dark:text-red-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Real-Time Streaming Progress & Live Partial Score */}
      {isAnalyzing && (
        <div className="border-t border-slate-200 dark:border-slate-800 pt-6 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 items-center">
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
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
                  )}
                  <span
                    className={
                      s.status === 'done'
                        ? 'text-slate-600 dark:text-slate-300'
                        : 'text-slate-900 dark:text-white font-medium'
                    }
                  >
                    0{s.step}. {s.label}
                  </span>
                  {s.detail && <span className="text-xs text-slate-500">· {s.detail}</span>}
                </div>
              ))}
            </div>

            {liveModalities.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                {liveModalities.map((m) => (
                  <div
                    key={m.modality}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                        {m.modality}
                      </span>
                      <span className={`font-mono font-bold tabular-nums ${verdictTextClass(m.verdict)}`}>
                        {m.score} / 100
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{m.summary}</p>
                  </div>
                ))}
              </div>
            )}

            {liveEvidence && (
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <Search className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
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
