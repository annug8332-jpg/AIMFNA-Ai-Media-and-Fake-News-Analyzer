interface PdfBlock {
  kind: 'section' | 'subheading' | 'paragraph' | 'bullet';
  text: string;
}

function toPdfAscii(str: string): string {
  return str
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(str: string): string {
  return toPdfAscii(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = toPdfAscii(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const BACKEND_BLOCKS: PdfBlock[] = [
  { kind: 'section', text: 'BACKEND ARCHITECTURE & API PROMPT' },
  {
    kind: 'paragraph',
    text: 'Hey! I need you to build the backend for AIMFNA using Node.js 22 (with native TypeScript type stripping—no TS enums or namespaces), Express 4, Multer in-memory file uploads, the official @google/genai SDK, and Firebase Auth + Firestore security rules. Ensure robust error handling, rate limiting, and strict privacy.',
  },
  { kind: 'subheading', text: '1. Server Setup, Auth & Security Guardrails' },
  {
    kind: 'bullet',
    text: 'Run an Express server on port 3000 that serves Vite middleware in development and static dist/ files in production, with HTTP/2-safe Server-Sent Events (SSE) headers and 65-second keep-alive timeouts.',
  },
  {
    kind: 'bullet',
    text: 'Protect /api/fetch-url and /api/analyze with Firebase ID token verification via Google Identity Toolkit, ensuring emailVerified is true, and enforce a per-user rate limit of 15 requests per 60 seconds.',
  },
  {
    kind: 'bullet',
    text: 'Handle uploaded images (up to 12 MB) and videos (up to 20 MB) strictly in memory buffers and discard them immediately after analysis—never save user media to disk or cloud storage buckets.',
  },
  {
    kind: 'bullet',
    text: 'Expose endpoints: GET /healthz, GET /api/health (reporting API key status), POST /api/fetch-url, and POST /api/analyze (supporting JSON and multipart/form-data with 8-second SSE heartbeat pings).',
  },

  { kind: 'subheading', text: '2. Safe Article URL Importer' },
  {
    kind: 'bullet',
    text: 'Validate URLs to ensure http/s schemes without embedded credentials, resolve DNS records, and block localhost, internal hostnames, and private/loopback/link-local/reserved IPv4 or IPv6 addresses across up to 3 manual redirects.',
  },
  {
    kind: 'bullet',
    text: 'Limit downloaded response bodies to 1.5 MB, decode decimal, hex, and named HTML entities cleanly, and extract NewsArticle/Article JSON-LD metadata before falling back to OpenGraph tags and article paragraphs.',
  },
  {
    kind: 'bullet',
    text: 'Send English-India and US Accept-Language headers, and automatically retry once with standard browser user-agent headers if news publishers return HTTP 403 or 406.',
  },

  { kind: 'subheading', text: '3. Two-Stage Gemini Pipeline & Fast Quick Verdict' },
  {
    kind: 'bullet',
    text: 'Support two execution modes in /api/analyze: "quick" (runs Stage 1 Quick Verdict with gemini-3.1-flash-lite and minimal thinking) and "full" (runs Stage 1 and Stage 2 in parallel, or Stage 2 alone with gemini-4-hydrogen when skipQuickVerdict is true).',
  },
  {
    kind: 'bullet',
    text: 'Implement robust upstream resilience: on 429 rate limits, wait 5 seconds and retry once on alternate model buckets; on 503/502/504 errors, perform fast alternating retries (600ms and 1400ms); and maintain a 30-minute in-memory cache.',
  },
  {
    kind: 'bullet',
    text: 'Quick Verdict Misinformation Criteria: Judge claims across 6 factors (sensational/clickbait language, unverifiable sources, factual contradictions, missing details, propaganda/satire, internal inconsistencies). Map "Unverified" to "Doubtful".',
  },

  { kind: 'subheading', text: '4. Live News Search, Grounding & Scoring Guardrails' },
  {
    kind: 'bullet',
    text: 'Strip newsroom header boilerplate, bylines, and timestamp lines ("UPDATED ... IST") when extracting search keywords from pasted articles.',
  },
  {
    kind: 'bullet',
    text: 'Share Google News RSS search between Stage 1 and Stage 2 with automatic Indian (IN) or US region detection and broad keyword fallbacks.',
  },
  {
    kind: 'bullet',
    text: 'Stage 2 Rubric & Guardrails: Combine visual forensics, Google News RSS, Wikipedia, and Gemini Google Search grounding (5.5s timeout) into a 100-point rubric (Evidence 35, Source 25, Context 20, Quality 20). Apply deterministic score caps for debunks/AI-generation and bound final scores between 5 and 95.',
  },

  { kind: 'subheading', text: '5. Firestore Data Model & Security Rules' },
  {
    kind: 'bullet',
    text: 'Enforce default-deny Firestore rules where only verified owners (email_verified == true) can access their user profile (users/{userId}), saved reports (users/{userId}/analyses/{analysisId}), and star feedback (users/{userId}/feedback/{feedbackId}).',
  },
];

export function buildBackendPromptPdfBuffer(): Buffer {
  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 50;
  const topY = 740;
  const bottomY = 56;
  const contentWidth = pageWidth - marginX * 2;

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = topY;

  const startNewPage = () => {
    if (cmds.length) pages.push(cmds);
    cmds = [];
    y = topY;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < bottomY) {
      startNewPage();
    }
  };

  // Page 1 Cover Banner
  cmds.push('0.07 0.14 0.30 rg');
  cmds.push(`${marginX} ${y - 68} ${contentWidth} 76 re f`);
  cmds.push('0.23 0.51 0.96 rg');
  cmds.push(`${marginX} ${y + 4} ${contentWidth} 4 re f`);

  cmds.push('BT');
  cmds.push('/F2 16 Tf');
  cmds.push('1 1 1 rg');
  cmds.push(`${marginX + 18} ${y - 22} Td`);
  cmds.push(`(${escapePdfString('AIMFNA - Backend Architecture & API Prompt')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F1 8.2 Tf');
  cmds.push('0.78 0.87 0.98 rg');
  cmds.push(`${marginX + 18} ${y - 42} Td`);
  cmds.push(`(${escapePdfString('Human-readable backend prompt specification with API & security architecture')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F1 8.0 Tf');
  cmds.push('0.64 0.75 0.90 rg');
  cmds.push(`${marginX + 18} ${y - 57} Td`);
  cmds.push(`(${escapePdfString('Node.js 22, Express, Multer, @google/genai SDK, SSE & Firebase Firestore')}) Tj`);
  cmds.push('ET');

  y -= 92;

  for (const block of BACKEND_BLOCKS) {
    if (block.kind === 'section') {
      ensureSpace(96);
      y -= 8;
      cmds.push('0.93 0.96 1.00 rg');
      cmds.push(`${marginX} ${y - 20} ${contentWidth} 24 re f`);
      cmds.push('0.15 0.39 0.92 rg');
      cmds.push(`${marginX} ${y - 20} 4 24 re f`);

      cmds.push('BT');
      cmds.push('/F2 11.5 Tf');
      cmds.push('0.07 0.14 0.30 rg');
      cmds.push(`${marginX + 12} ${y - 12} Td`);
      cmds.push(`(${escapePdfString(block.text)}) Tj`);
      cmds.push('ET');
      y -= 34;
    } else if (block.kind === 'subheading') {
      ensureSpace(56);
      y -= 6;
      cmds.push('BT');
      cmds.push('/F2 10.5 Tf');
      cmds.push('0.11 0.30 0.72 rg');
      cmds.push(`${marginX} ${y} Td`);
      cmds.push(`(${escapePdfString(block.text)}) Tj`);
      cmds.push('ET');

      cmds.push('0.84 0.88 0.94 RG');
      cmds.push('0.6 w');
      cmds.push(`${marginX} ${y - 5} m ${marginX + contentWidth} ${y - 5} l S`);
      y -= 20;
    } else if (block.kind === 'paragraph') {
      const lines = wrapText(block.text, 90);
      ensureSpace(lines.length * 14 + 10);
      for (const line of lines) {
        ensureSpace(15);
        cmds.push('BT');
        cmds.push('/F1 9.8 Tf');
        cmds.push('0.15 0.19 0.27 rg');
        cmds.push(`${marginX} ${y} Td`);
        cmds.push(`(${escapePdfString(line)}) Tj`);
        cmds.push('ET');
        y -= 14;
      }
      y -= 6;
    } else if (block.kind === 'bullet') {
      const lines = wrapText(block.text, 85);
      ensureSpace(Math.min(lines.length, 2) * 14 + 8);
      for (let i = 0; i < lines.length; i++) {
        ensureSpace(15);
        if (i === 0) {
          cmds.push('0.15 0.39 0.92 rg');
          cmds.push(`${marginX + 4} ${y + 2} 3.5 3.5 re f`);
        }
        cmds.push('BT');
        cmds.push('/F1 9.5 Tf');
        cmds.push('0.16 0.20 0.28 rg');
        cmds.push(`${marginX + 16} ${y} Td`);
        cmds.push(`(${escapePdfString(lines[i])}) Tj`);
        cmds.push('ET');
        y -= 13.5;
      }
      y -= 4;
    }
  }

  if (cmds.length) pages.push(cmds);

  const totalPages = pages.length;
  for (let p = 0; p < totalPages; p++) {
    const footer: string[] = [];
    footer.push('0.86 0.89 0.94 RG');
    footer.push('0.5 w');
    footer.push(`${marginX} 38 m ${marginX + contentWidth} 38 l S`);

    footer.push('BT');
    footer.push('/F1 8.5 Tf');
    footer.push('0.45 0.50 0.58 rg');
    footer.push(`${marginX} 24 Td`);
    footer.push(`(${escapePdfString(`AIMFNA - Backend Prompt & API Specification   |   Page ${p + 1} of ${totalPages}`)}) Tj`);
    footer.push('ET');
    pages[p].push(...footer);
  }

  // Assemble PDF 1.4 binary
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pagesPlaceholderIdx = addObj('');
  const pagesObjId = pagesPlaceholderIdx;

  const pageObjIds: number[] = [];
  for (const pageCmds of pages) {
    const streamStr = pageCmds.join('\n');
    const streamLen = Buffer.byteLength(streamStr, 'latin1');
    const contentId = addObj(`<< /Length ${streamLen} >>\nstream\n${streamStr}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageObjIds.push(pageId);
  }

  objects[pagesPlaceholderIdx - 1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjId} 0 R >>`);

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  const offsets: number[] = [0];
  let cursor = chunks[0].length;

  for (let i = 0; i < objects.length; i++) {
    const objStr = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    const buf = Buffer.from(objStr, 'latin1');
    offsets.push(cursor);
    chunks.push(buf);
    cursor += buf.length;
  }

  const xrefStart = cursor;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(xrefLines.join('') + trailer, 'latin1'));

  return Buffer.concat(chunks);
}
