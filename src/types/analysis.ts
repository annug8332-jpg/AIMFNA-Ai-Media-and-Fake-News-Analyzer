export type Verdict = 'Fake' | 'Doubtful' | 'Reliable';

export type ModalityKind = 'text' | 'image' | 'video';

export interface ScoringFactor {
  key: 'evidence' | 'source' | 'context' | 'quality';
  label: string;
  points: number;
  max: number;
  reason: string;
}

export interface ModalityReport {
  modality: ModalityKind;
  score: number;
  verdict: Verdict;
  summary: string;
  indicators: string[];
  extractedText?: string;
  fileName?: string;
  mimeType?: string;
  isAiGenerated?: boolean;
  isManipulated?: boolean;
}

export interface ClaimCheck {
  text: string;
  status: 'supported' | 'disputed' | 'false' | 'unverified';
  explanation: string;
}

export interface SourceEvidence {
  kind: 'factcheck' | 'news' | 'web' | 'reference';
  title: string;
  source: string;
  url: string;
  rating?: string;
  publishedAt?: string | null;
}

export interface HeadlineMatch {
  title: string;
  source: string | null;
  url: string;
  percent: number;
  passed: boolean;
  blocked: boolean;
}

export interface TrustReport {
  id: string;
  title: string;
  textSnippet: string;
  modalities: ModalityKind[];
  trustScore: number;
  verdict: Verdict;
  summary: string;
  advice: string;
  factors: ScoringFactor[];
  modalityReports: ModalityReport[];
  reasons: string[];
  redFlags: string[];
  claims: ClaimCheck[];
  sources: SourceEvidence[];
  limits: string[];
  headlineMatch: HeadlineMatch | null;
  evidenceAvailable: boolean;
  searched: string[];
  tone: string | null;
  analyzedAt: string;
}

export interface SavedAnalysisRecord extends Omit<TrustReport, 'searched' | 'tone' | 'analyzedAt'> {
  uid: string;
  createdAtMs: number;
}

export interface QuickVerdict {
  verdict: Verdict;
  reason: string;
}

export interface StreamProgressEvent {
  type: 'quick_verdict' | 'stage' | 'modality' | 'evidence' | 'complete' | 'stage2_error' | 'error';
  quickVerdict?: QuickVerdict;
  step?: number;
  label?: string;
  status?: 'running' | 'done';
  partialScore?: number;
  detail?: string;
  modalityReport?: ModalityReport;
  evidenceSummary?: {
    factChecksCount: number;
    newsCount: number;
    webCount: number;
    refsCount: number;
    headlinePercent: number | null;
  };
  report?: TrustReport;
  error?: string;
}
