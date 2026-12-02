import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { SavedAnalysisRecord, TrustReport } from '../types/analysis';

function makeValidId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

const NICKNAME_RE = /^[a-zA-Z0-9 _-]+$/;

export function validateNickname(raw: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, trimmed, error: 'Please enter a nickname.' };
  }
  if (trimmed.length < 2) {
    return { valid: false, trimmed, error: 'Nickname must be at least 2 characters long.' };
  }
  if (trimmed.length > 20) {
    return { valid: false, trimmed, error: 'Nickname must be 20 characters or fewer.' };
  }
  if (!NICKNAME_RE.test(trimmed)) {
    return {
      valid: false,
      trimmed,
      error: 'Nickname can only contain letters, numbers, spaces, underscores, and hyphens.',
    };
  }
  return { valid: true, trimmed };
}

export async function ensureUserProfile(user: User): Promise<{ nickname: string | null }> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'AIMFNA User').slice(0, 120);
  const email = (user.email || '').slice(0, 200);
  const photoURL = (user.photoURL || '').slice(0, 500);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { nickname: null };
    } else {
      const existingData = snap.data();
      const rawNickname =
        typeof existingData?.nickname === 'string' ? existingData.nickname.trim() : '';
      await updateDoc(ref, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
      return { nickname: rawNickname || null };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserNickname(user: User, rawNickname: string): Promise<string> {
  const check = validateNickname(rawNickname);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid nickname.');
  }

  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'AIMFNA User').slice(0, 120);
  const email = (user.email || '').slice(0, 200);
  const photoURL = (user.photoURL || '').slice(0, 500);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        nickname: check.trimmed,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        nickname: check.trimmed,
        updatedAt: serverTimestamp(),
      });
    }
    return check.trimmed;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAnalysisReport(uid: string, report: TrustReport): Promise<string> {
  const analysisId = makeValidId();
  const path = `users/${uid}/analyses/${analysisId}`;
  const ref = doc(db, 'users', uid, 'analyses', analysisId);

  const sanitizedPayload = {
    uid,
    title: (report.title || 'Media & Claim Check').slice(0, 180),
    textSnippet: (report.textSnippet || '').slice(0, 1000),
    modalities: report.modalities.slice(0, 3),
    trustScore: Math.max(0, Math.min(100, Math.round(Number(report.trustScore) || 0))),
    verdict: report.verdict,
    summary: (report.summary || '').slice(0, 1000),
    advice: (report.advice || '').slice(0, 500),
    factors: report.factors.slice(0, 6).map((f) => ({
      key: f.key,
      label: String(f.label).slice(0, 80),
      points: Math.round(Number(f.points) || 0),
      max: Math.round(Number(f.max) || 0),
      reason: String(f.reason || '').slice(0, 300),
    })),
    modalityReports: report.modalityReports.slice(0, 3).map((m) => ({
      modality: m.modality,
      score: Math.max(0, Math.min(100, Math.round(Number(m.score) || 0))),
      verdict: m.verdict,
      summary: String(m.summary || '').slice(0, 500),
      indicators: (m.indicators || []).slice(0, 8).map((ind) => String(ind).slice(0, 200)),
      ...(m.extractedText ? { extractedText: m.extractedText.slice(0, 400) } : {}),
      ...(m.fileName ? { fileName: m.fileName.slice(0, 120) } : {}),
      ...(m.mimeType ? { mimeType: m.mimeType.slice(0, 60) } : {}),
      ...(typeof m.isAiGenerated === 'boolean' ? { isAiGenerated: m.isAiGenerated } : {}),
      ...(typeof m.isManipulated === 'boolean' ? { isManipulated: m.isManipulated } : {}),
    })),
    reasons: report.reasons.slice(0, 10).map((r) => String(r).slice(0, 300)),
    redFlags: report.redFlags.slice(0, 15).map((r) => String(r).slice(0, 160)),
    claims: report.claims.slice(0, 10).map((c) => ({
      text: String(c.text || '').slice(0, 300),
      status: c.status,
      explanation: String(c.explanation || '').slice(0, 300),
    })),
    sources: report.sources.slice(0, 20).map((s) => ({
      kind: s.kind,
      title: String(s.title || '').slice(0, 220),
      source: String(s.source || '').slice(0, 100),
      url: String(s.url || '').slice(0, 500),
      ...(s.rating ? { rating: String(s.rating).slice(0, 80) } : {}),
      ...(s.publishedAt ? { publishedAt: String(s.publishedAt).slice(0, 60) } : {}),
    })),
    limits: report.limits.slice(0, 10).map((l) => String(l).slice(0, 300)),
    headlineMatch: report.headlineMatch
      ? {
          title: String(report.headlineMatch.title || '').slice(0, 240),
          source: report.headlineMatch.source ? String(report.headlineMatch.source).slice(0, 100) : null,
          url: String(report.headlineMatch.url || '').slice(0, 500),
          percent: Math.round(Number(report.headlineMatch.percent) || 0),
          passed: Boolean(report.headlineMatch.passed),
          blocked: Boolean(report.headlineMatch.blocked),
        }
      : null,
    evidenceAvailable: Boolean(report.evidenceAvailable),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, sanitizedPayload);
    return analysisId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserAnalyses(
  uid: string,
  onData: (items: SavedAnalysisRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `users/${uid}/analyses`;
  const q = query(
    collection(db, 'users', uid, 'analyses'),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(30),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedAnalysisRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | undefined;
        return {
          id: d.id,
          uid: data.uid,
          title: data.title,
          textSnippet: data.textSnippet || '',
          modalities: data.modalities || ['text'],
          trustScore: data.trustScore,
          verdict: data.verdict,
          summary: data.summary || '',
          advice: data.advice || '',
          factors: data.factors || [],
          modalityReports: data.modalityReports || [],
          reasons: data.reasons || [],
          redFlags: data.redFlags || [],
          claims: data.claims || [],
          sources: data.sources || [],
          limits: data.limits || [],
          headlineMatch: data.headlineMatch ?? null,
          evidenceAvailable: Boolean(data.evidenceAvailable),
          createdAtMs: ts ? ts.toMillis() : Date.now(),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    },
  );
}

export async function deleteUserAnalysis(uid: string, analysisId: string): Promise<void> {
  const path = `users/${uid}/analyses/${analysisId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'analyses', analysisId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearUserAnalyses(uid: string, analysisIds: string[]): Promise<void> {
  if (!analysisIds.length) return;
  const path = `users/${uid}/analyses`;
  try {
    const batch = writeBatch(db);
    for (const id of analysisIds) {
      batch.delete(doc(db, 'users', uid, 'analyses', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitAnalysisFeedback(
  uid: string,
  analysisId: string,
  rating: number,
  comment = '',
): Promise<void> {
  const feedbackId = makeValidId();
  const path = `users/${uid}/feedback/${feedbackId}`;
  const ref = doc(db, 'users', uid, 'feedback', feedbackId);
  try {
    await setDoc(ref, {
      uid,
      analysisId,
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      comment: comment.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
