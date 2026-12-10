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

const PROMPT_BLOCKS: PdfBlock[] = [
  { kind: 'section', text: 'PART 1: FRONTEND PROMPT (HUMAN SPECIFICATION)' },
  {
    kind: 'paragraph',
    text: 'I want you to build the frontend for AIMFNA (AI Media & Fake News Analyzer), a modern web app that lets users paste a news link, claim, image, or video clip and quickly check whether it looks Reliable (Real), Doubtful, or Fake. Build it with React, TypeScript, Vite, Tailwind CSS, Motion animations, Lucide icons, and Firebase Client SDK (Auth + Firestore).',
  },
  { kind: 'subheading', text: '1. Overall Look, Feel & Navigation' },
  {
    kind: 'bullet',
    text: 'Support both Dark Mode and Light Mode (with a theme toggle in the header saved to localStorage) using a clean glassmorphic slate, blue, and cyan newsroom-forensics aesthetic. Make every layout responsive from 390px mobile to 1440px desktop with zero horizontal overflow.',
  },
  {
    kind: 'bullet',
    text: 'Create a sticky top navigation bar with the AIMFNA shield logo on the left, three navigation links in the center (Analyzer, History, FAQ), and the theme toggle plus user account menu on the right. Do not place Methodology in the header, top page body, or footer.',
  },
  {
    kind: 'bullet',
    text: 'Above the workbench, display a compact hero section introducing the tool ("Verify news, images & video before you share"), three short capability highlights (Text, Image & Video; Live news cross-check; Media is not stored), and a newsroom verification image card.',
  },

  { kind: 'subheading', text: '2. Analyzer Workbench & Smart Inputs' },
  {
    kind: 'bullet',
    text: 'Provide four input mode tabs inside the main Analyzer card: All-in-One, Text, Image, and Video.',
  },
  {
    kind: 'bullet',
    text: 'Include a news article URL bar with a Fetch article button. If the user pastes a link—even inside share text copied from a news site or messaging app—cleanly extract the URL and automatically import the article text when signed in and verified.',
  },
  {
    kind: 'bullet',
    text: 'Provide a Claim or headline textarea (up to 4,000 characters with a live character counter), two one-click demo claims ("Viral school closure" and "ISRO Chandrayaan-3"), and a helpful status prompt below the box. Pressing Enter should run the quick check while Shift+Enter adds a new line.',
  },
  {
    kind: 'bullet',
    text: 'Include drag-and-drop and click-to-upload dropzones for images (PNG, JPEG, WEBP, GIF up to 12 MB, plus global Ctrl+V clipboard screenshot paste) and videos (MP4, WEBM, MOV up to 20 MB), showing instant previews and remove buttons.',
  },
  {
    kind: 'bullet',
    text: 'Always display validation or request error alerts directly above the action footer—and smoothly scroll them into view—so users never miss an error hidden below the upload boxes.',
  },

  { kind: 'subheading', text: '3. Action Buttons & Clear Behavior' },
  {
    kind: 'bullet',
    text: 'Make the primary button "Analyze & Score" run a fast Quick Verdict check only (returning the verdict and a short reason right away without waiting on the full report).',
  },
  {
    kind: 'bullet',
    text: 'Place a second button directly underneath it called "Score with Detailed Report" so users can run both the Quick Verdict and the full Detailed Report in one click whenever they want everything upfront.',
  },
  {
    kind: 'bullet',
    text: 'Keep the "Clear" button on the left always enabled—even while an analysis is running—so clicking Clear immediately cancels any active request, resets all text/URL/media inputs, and clears both the Quick Verdict and Detailed Report from the screen.',
  },

  { kind: 'subheading', text: '4. Quick Verdict, Detailed Report & Dropdown Structure' },
  {
    kind: 'bullet',
    text: 'When Quick Verdict finishes, display a clean verdict card showing "Quick Verdict", the verdict label ("Fake", "Doubtful", or "Reliable (Real)"), and a concise 1-sentence reason. Do NOT show the numeric Text Trust Score inside the Quick Verdict card.',
  },
  {
    kind: 'bullet',
    text: 'Right underneath the Quick Verdict card, show a "Detailed Report" prompt card with a "Generate Detailed Report" button so the user can generate the full report with sources and scoring breakdown on demand.',
  },
  {
    kind: 'bullet',
    text: 'When the Detailed Report finishes, display a clear main verdict banner ("Fake", "Doubtful", or "Reliable (Real)"), summary, recommended action, and an amber caution banner if no matching external evidence was found.',
  },
  {
    kind: 'bullet',
    text: 'Put the numeric "Text Trust Score" inside a collapsible dropdown box titled "Text Breakdown & Methodology" right below the main verdict banner. Inside that dropdown, show the circular Text Trust Score gauge (5-95), scoring guardrails, per-modality breakdown cards (Text, Image, Video), the 4-factor scoring breakdown table, checked claims list, and the full Methodology guide.',
  },
  {
    kind: 'bullet',
    text: 'Below the dropdown, display the Closest Live News Headline match bar, Key Findings and Warning Signals, a Google News Coverage list (ranked articles with outlet, date, match percentage or debunk badge, and Show all toggle), a Web, Fact-Checks & References list, a 1-5 star accuracy rating + comment form, and a Share / Copy summary button.',
  },

  { kind: 'subheading', text: '5. Accounts, Saved History & FAQ' },
  {
    kind: 'bullet',
    text: 'Add a sign-in modal supporting Email/Password and Google Sign-In, requiring email verification before running analyses or saving reports, plus an optional Nickname setup modal for verified users.',
  },
  {
    kind: 'bullet',
    text: 'Display a real-time Saved Checks section (#history) backed by Firestore where users can reopen past detailed reports, delete individual checks, or clear their history, followed by a Common Questions (#faq) accordion.',
  },

  { kind: 'section', text: 'PART 2: BACKEND PROMPT (HUMAN SPECIFICATION)' },
  {
    kind: 'paragraph',
    text: 'I want you to build the backend for AIMFNA using Node.js 22 (compatible with native TypeScript execution—no TypeScript enums or namespaces), Express, Multer in-memory file uploads, the official @google/genai SDK, and Firebase Auth + Firestore security rules.',
  },
  { kind: 'subheading', text: '1. Server Setup, Auth & Privacy Rules' },
  {
    kind: 'bullet',
    text: 'Run an Express server on port 3000 that serves Vite middleware in development and the compiled dist/ frontend in production, with HTTP/2-safe Server-Sent Events (SSE) headers and 65s keep-alive timeouts.',
  },
  {
    kind: 'bullet',
    text: 'Protect /api/fetch-url and /api/analyze with Firebase ID token verification via Google Identity Toolkit, requiring emailVerified to be true, and enforce a 15 requests per 60 seconds per-user rate limit.',
  },
  {
    kind: 'bullet',
    text: 'Handle uploaded images (up to 12 MB) and videos (up to 20 MB) strictly in memory buffers and discard them immediately after analysis—never save user media files to disk or cloud storage.',
  },
  {
    kind: 'bullet',
    text: 'Expose GET /healthz, GET /api/health (reporting API key availability), POST /api/fetch-url, and POST /api/analyze (supporting both JSON and multipart/form-data and streaming progress events with 8-second ping heartbeats).',
  },

  { kind: 'subheading', text: '2. Safe Article URL Importer' },
  {
    kind: 'bullet',
    text: 'Before fetching any article URL, validate that it uses http or https without embedded credentials, resolve DNS records, and block localhost, internal hostnames, and private/loopback/link-local/reserved IPv4 or IPv6 addresses across up to 3 manual redirects.',
  },
  {
    kind: 'bullet',
    text: 'Limit downloaded responses to 1.5 MB, decode decimal, hex, and named HTML entities cleanly, and extract NewsArticle/Article JSON-LD metadata (headline, description, articleBody) before falling back to OpenGraph meta tags and <article>/<main> paragraphs.',
  },
  {
    kind: 'bullet',
    text: 'Send English-India + US Accept-Language headers, and if a news publisher returns HTTP 403 or 406 to the custom fetcher User-Agent, automatically retry once with standard browser headers.',
  },

  { kind: 'subheading', text: '3. Two-Stage Gemini Pipeline & Fast Quick Verdict' },
  {
    kind: 'bullet',
    text: 'Support two execution modes in /api/analyze: "quick" (runs Stage 1 Quick Verdict only and emits quick_verdict) and "full" (runs Stage 1 and Stage 2 in parallel, or Stage 2 alone when skipQuickVerdict is true for on-demand Detailed Report generation).',
  },
  {
    kind: 'bullet',
    text: 'Use gemini-3.1-flash-lite with minimal thinking for Stage 1 Quick Verdict and gemini-4-hydrogen with low thinking for Stage 2 image/video forensics, Google Search grounding, and final 4-factor report synthesis.',
  },
  {
    kind: 'bullet',
    text: 'Build resilience for free-tier limits and busy upstream servers: on 429 rate-limit errors wait 5 seconds and retry once on the alternate model bucket; on 503/502/504 high-demand errors perform fast alternating-model retries (600ms and 1400ms); and keep a bounded 30-minute in-memory cache for repeated identical text.',
  },
  {
    kind: 'bullet',
    text: 'In the Quick Verdict prompt, judge claims using 6 misinformation criteria: sensational/clickbait wording, vague or unverifiable sources, contradictions with well-established facts, missing who/what/when/where details, manipulation/propaganda/satire cues, and internal inconsistencies. Map "Unverified" to "Doubtful" and never mark recent news "Fake" purely due to AI cutoff.',
  },

  { kind: 'subheading', text: '4. Live News Search, Grounding & Scoring Guardrails' },
  {
    kind: 'bullet',
    text: 'When extracting search keywords from pasted news articles, strip newsroom header boilerplate, bylines, and date/time lines (such as "UPDATED ... IST" or "Listen to Story") so searches reflect the actual story.',
  },
  {
    kind: 'bullet',
    text: 'Share one live Google News RSS search between Stage 1 (waiting up to 650ms) and Stage 2. Automatically choose the Indian (IN) Google News edition when Indian context is detected and US otherwise, and automatically fall back to a broader 3-keyword query (or alternate region) if fewer than 2 articles return.',
  },
  {
    kind: 'bullet',
    text: 'In Stage 2, run visual/video forensics, Google News RSS, optional GNews and Google Fact Check APIs, Wikipedia background lookup (top 3 keywords), and Gemini Google Search grounding (5.5-second timeout) in parallel, then consolidate into a 100-point rubric (Evidence 35, Source 25, Context 20, Quality 20) while ignoring harmless user typos.',
  },
  {
    kind: 'bullet',
    text: 'Apply deterministic guardrails: cap score at 35 if fact-checkers or debunk headlines refute the claim; cap at 30 if image/video forensics detect AI generation or manipulation; raise to 70 when a live news headline matches >= 60% without debunk or scam flags; and bound final scores between 5 and 95 (0-39 Fake, 40-69 Doubtful, 70-100 Reliable).',
  },

  { kind: 'subheading', text: '5. Firestore Data Model & Security Rules' },
  {
    kind: 'bullet',
    text: 'Enforce strict default-deny Firestore security rules where only verified owners (email_verified == true and auth.uid == userId) can read/write their own profile (users/{userId}), create/read/delete saved Trust Reports (users/{userId}/analyses/{analysisId}), and submit 1-5 star feedback referencing an existing saved report (users/{userId}/feedback/{feedbackId}).',
  },
];

export function buildPromptsPdfBuffer(): Buffer {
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
  cmds.push('/F2 17 Tf');
  cmds.push('1 1 1 rg');
  cmds.push(`${marginX + 18} ${y - 22} Td`);
  cmds.push(`(${escapePdfString('AIMFNA - AI Media & Fake News Analyzer')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F1 10.5 Tf');
  cmds.push('0.78 0.87 0.98 rg');
  cmds.push(`${marginX + 18} ${y - 42} Td`);
  cmds.push(`(${escapePdfString('Structured Human Prompts for Frontend & Backend Architecture')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F1 8.2 Tf');
  cmds.push('0.64 0.75 0.90 rg');
  cmds.push(`${marginX + 18} ${y - 57} Td`);
  cmds.push(`(${escapePdfString('UI workflow, Quick Verdict, Detailed Report, URL Importer, Gemini AI & Firestore')}) Tj`);
  cmds.push('ET');

  y -= 92;

  for (const block of PROMPT_BLOCKS) {
    if (block.kind === 'section') {
      ensureSpace(96);
      y -= 8;
      cmds.push('0.93 0.96 1.00 rg');
      cmds.push(`${marginX} ${y - 20} ${contentWidth} 24 re f`);
      cmds.push('0.15 0.39 0.92 rg');
      cmds.push(`${marginX} ${y - 20} 4 24 re f`);

      cmds.push('BT');
      cmds.push('/F2 12 Tf');
      cmds.push('0.07 0.14 0.30 rg');
      cmds.push(`${marginX + 12} ${y - 12} Td`);
      cmds.push(`(${escapePdfString(block.text)}) Tj`);
      cmds.push('ET');
      y -= 34;
    } else if (block.kind === 'subheading') {
      ensureSpace(56);
      y -= 6;
      cmds.push('BT');
      cmds.push('/F2 11 Tf');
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
        cmds.push('/F1 10 Tf');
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
        cmds.push('/F1 9.8 Tf');
        cmds.push('0.16 0.20 0.28 rg');
        cmds.push(`${marginX + 16} ${y} Td`);
        cmds.push(`(${escapePdfString(lines[i])}) Tj`);
        cmds.push('ET');
        y -= 13.8;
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
    footer.push(`(${escapePdfString(`AIMFNA - Frontend & Backend Prompts   |   Page ${p + 1} of ${totalPages}`)}) Tj`);
    footer.push('ET');
    pages[p].push(...footer);
  }

  // Assemble raw PDF 1.4 binary
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pagesPlaceholderIdx = addObj(''); // index 2 (obj 3)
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
