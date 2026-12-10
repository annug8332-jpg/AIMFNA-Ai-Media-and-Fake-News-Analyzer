import fs from 'fs';
import path from 'path';

interface ReportSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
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

const REPORT_SECTIONS: ReportSection[] = [
  {
    title: '1. INTRODUCTION & PROBLEM STATEMENT',
    paragraphs: [
      'In the digital era, the rapid proliferation of misinformation, deepfakes, and manipulated media across social networks and news platforms poses a severe threat to public discourse, democratic integrity, and societal trust. Misinformation often spreads faster than verified journalism, exploiting emotional triggers, clickbait framing, and fabricated audio-visual content.',
      'AIMFNA (AI Media & Fake News Analyzer) is engineered as an enterprise-grade, real-time investigative workbench that empowers users—ranging from citizens and journalists to fact-checkers—to instantly verify news articles, claims, images, and videos. By combining state-of-the-art multimodal Gemini AI models with live Google News search grounding and deterministic scoring guardrails, AIMFNA delivers transparent, verifiable credibility analysis.',
    ],
  },
  {
    title: '2. SYSTEM ARCHITECTURE & TECH STACK',
    paragraphs: [
      'AIMFNA is built on a modern, decoupled full-stack architecture optimized for speed, reliability, and security across both web and mobile viewports.',
    ],
    bullets: [
      'Frontend: React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion animations, Lucide icons, and Firebase Client SDK (Auth + Firestore).',
      'Backend: Node.js 22 (native TypeScript execution), Express 4, Multer in-memory file handling, and official @google/genai SDK.',
      'AI Models: gemini-3.1-flash-lite (minimal thinking) for lightning-fast Stage 1 Quick Verdicts; gemini-4-hydrogen (low thinking) for deep multimodal forensics and report synthesis.',
      'Persistence & Security: Firebase Authentication (Email/Password + Google Sign-In with email verification gating) and secure Firestore collections with default-deny rules.',
    ],
  },
  {
    title: '3. CORE USER INTERFACE & WORKFLOW BUTTONS',
    paragraphs: [
      'The AIMFNA user interface is structured around a professional newsroom forensics workbench designed for effortless navigation and rapid triage.',
    ],
    bullets: [
      'Input Mode Tabs: All-in-One, Text Claim, Image, and Video upload tabs.',
      'URL Importer Bar: Allows pasting article URLs (or share text containing URLs) with an automatic Fetch button that extracts clean headline and body text.',
      'Claim Textarea: Supports up to 4,000 characters with live character counter, one-click demo claim buttons, and Enter-key shortcuts.',
      'Analyze & Score Button: Executes Stage 1 instantly, displaying the Quick Verdict card ("Fake", "Doubtful", or "Reliable (Real)") with a concise 1-sentence reason.',
      'Score with Detailed Report Button: Positioned directly underneath, allowing users to run both Quick Verdict and the full Detailed Report in a single click.',
      'Clear Button: Always enabled—even during active analysis—instantly aborts ongoing fetch/analysis requests, clears inputs, and resets all results.',
      'Text Breakdown & Methodology Dropdown: A collapsible accordion container right below the main verdict banner that houses the numeric Text Trust Score gauge (5-95), scoring guardrails, per-modality breakdown cards, and the 4-factor scoring table.',
      'Saved Checks (#history) & FAQ (#faq): Real-time Firestore history allowing users to revisit past reports, delete entries, or clear history.',
    ],
  },
  {
    title: '4. TWO-STAGE AI PIPELINE & VERIFICATION ENGINE',
    paragraphs: [
      'AIMFNA employs a sophisticated two-stage pipeline to balance instant responsiveness with rigorous forensic depth.',
    ],
    bullets: [
      'Stage 1 (Quick Verdict): Evaluates claims against 6 misinformation criteria (sensational/emotional wording, unverifiable sources, factual contradictions, missing details, propaganda/satire cues, and internal inconsistencies).',
      'Stage 2 (Detailed Report): Runs parallel analysis including image/video visual forensics, Google News RSS grounding, Wikipedia background lookups, and Gemini Google Search grounding (5.5s timeout).',
      'Deterministic Scoring Guardrails: Caps trust scores at 35 if debunk headlines or fact-checkers refute the claim; caps at 30 if visual forensics detect AI manipulation; elevates to 70+ for high headline matching without scam flags; and bounds final scores between 5 and 95 (0-39 Fake, 40-69 Doubtful, 70-100 Reliable).',
    ],
  },
  {
    title: '5. CONCLUSION & FUTURE ENHANCEMENTS',
    paragraphs: [
      'AIMFNA successfully bridges the gap between raw web content and verified truth, providing an indispensable tool for combatting digital misinformation. Future enhancements include multilingual regional news support, browser extension integration for one-click browsing checks, and real-time community fact-checking annotations.',
    ],
  },
];

export function buildProjectReportPdfBuffer(): Buffer {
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

  // ================= PAGE 1: COVER PAGE =================
  // Dark decorative top header band
  cmds.push('0.07 0.14 0.30 rg');
  cmds.push(`${marginX} ${y - 90} ${contentWidth} 100 re f`);
  cmds.push('0.23 0.51 0.96 rg');
  cmds.push(`${marginX} ${y + 10} ${contentWidth} 5 re f`);

  cmds.push('BT');
  cmds.push('/F2 20 Tf');
  cmds.push('1 1 1 rg');
  cmds.push(`${marginX + 20} ${y - 30} Td`);
  cmds.push(`(${escapePdfString('AIMFNA')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F2 12.5 Tf');
  cmds.push('0.78 0.87 0.98 rg');
  cmds.push(`${marginX + 20} ${y - 52} Td`);
  cmds.push(`(${escapePdfString('AI Media & Fake News Analyzer')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F1 9 Tf');
  cmds.push('0.64 0.75 0.90 rg');
  cmds.push(`${marginX + 20} ${y - 72} Td`);
  cmds.push(`(${escapePdfString('Comprehensive Project Report & System Manual')}) Tj`);
  cmds.push('ET');

  y -= 130;

  // Metadata Box
  cmds.push('0.95 0.97 1.00 rg');
  cmds.push(`${marginX} ${y - 140} ${contentWidth} 130 re f`);
  cmds.push('0.82 0.88 0.95 RG');
  cmds.push('1 w');
  cmds.push(`${marginX} ${y - 140} ${contentWidth} 130 re S`);

  let metaY = y - 24;
  const drawMetaRow = (label: string, val: string) => {
    cmds.push('BT');
    cmds.push('/F2 10 Tf');
    cmds.push('0.11 0.20 0.38 rg');
    cmds.push(`${marginX + 16} ${metaY} Td`);
    cmds.push(`(${escapePdfString(label)}) Tj`);
    cmds.push('ET');

    cmds.push('BT');
    cmds.push('/F1 10 Tf');
    cmds.push('0.15 0.19 0.27 rg');
    cmds.push(`${marginX + 140} ${metaY} Td`);
    cmds.push(`(${escapePdfString(val)}) Tj`);
    cmds.push('ET');
    metaY -= 22;
  };

  drawMetaRow('Program / Course:', 'B.Tech First Year (Computer Science)');
  drawMetaRow('Project Title:', 'AI Media & Fake News Analyzer (AIMFNA)');
  drawMetaRow('Project Guide:', 'Dr. Sayantan Sinha');
  drawMetaRow('Submission Date:', 'December 2026');

  y -= 160;

  // Group Members Table Header
  cmds.push('BT');
  cmds.push('/F2 11 Tf');
  cmds.push('0.07 0.14 0.30 rg');
  cmds.push(`${marginX} ${y} Td`);
  cmds.push(`(${escapePdfString('PROJECT TEAM MEMBERS (GROUP OF 4)')}) Tj`);
  cmds.push('ET');
  y -= 18;

  // Table header background
  cmds.push('0.15 0.39 0.92 rg');
  cmds.push(`${marginX} ${y - 16} ${contentWidth} 20 re f`);

  cmds.push('BT');
  cmds.push('/F2 9.5 Tf');
  cmds.push('1 1 1 rg');
  cmds.push(`${marginX + 12} ${y - 10} Td`);
  cmds.push(`(${escapePdfString('S.No.')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F2 9.5 Tf');
  cmds.push('1 1 1 rg');
  cmds.push(`${marginX + 70} ${y - 10} Td`);
  cmds.push(`(${escapePdfString('Student Name')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F2 9.5 Tf');
  cmds.push('1 1 1 rg');
  cmds.push(`${marginX + 320} ${y - 10} Td`);
  cmds.push(`(${escapePdfString('University Roll Number')}) Tj`);
  cmds.push('ET');

  y -= 36;

  const members = ['Anirudh', 'Ankush', 'Kartik', 'Manish'];
  for (let i = 0; i < members.length; i++) {
    cmds.push('0.98 0.99 1.00 rg');
    cmds.push(`${marginX} ${y - 14} ${contentWidth} 20 re f`);
    cmds.push('0.85 0.90 0.96 RG');
    cmds.push('0.5 w');
    cmds.push(`${marginX} ${y - 14} ${contentWidth} 20 re S`);

    cmds.push('BT');
    cmds.push('/F1 9.5 Tf');
    cmds.push('0.15 0.19 0.27 rg');
    cmds.push(`${marginX + 16} ${y - 8} Td`);
    cmds.push(`(${escapePdfString(String(i + 1))}) Tj`);
    cmds.push('ET');

    cmds.push('BT');
    cmds.push('/F2 9.5 Tf');
    cmds.push('0.07 0.14 0.30 rg');
    cmds.push(`${marginX + 70} ${y - 8} Td`);
    cmds.push(`(${escapePdfString(members[i])}) Tj`);
    cmds.push('ET');

    // Blank line for Roll No
    cmds.push('0.70 0.75 0.82 RG');
    cmds.push('0.8 w');
    cmds.push(`${marginX + 320} ${y - 6} m ${marginX + 460} ${y - 6} l S`);

    y -= 24;
  }

  startNewPage();

  // ================= PAGE 2: CERTIFICATE & ABSTRACT =================
  // Section: Certificate
  cmds.push('0.93 0.96 1.00 rg');
  cmds.push(`${marginX} ${y - 20} ${contentWidth} 24 re f`);
  cmds.push('0.15 0.39 0.92 rg');
  cmds.push(`${marginX} ${y - 20} 4 24 re f`);

  cmds.push('BT');
  cmds.push('/F2 12 Tf');
  cmds.push('0.07 0.14 0.30 rg');
  cmds.push(`${marginX + 12} ${y - 12} Td`);
  cmds.push(`(${escapePdfString('CERTIFICATE OF APPROVAL')}) Tj`);
  cmds.push('ET');
  y -= 34;

  const certText = 'This is to certify that the project report entitled "AI Media & Fake News Analyzer (AIMFNA)", submitted by Anirudh, Ankush, Kartik, and Manish of B.Tech First Year (Computer Science), under the esteemed guidance of Dr. Sayantan Sinha, embodies authentic project work carried out during the academic year 2026 in partial fulfillment of the requirements for the Computer Science program.';
  const certLines = wrapText(certText, 90);
  for (const line of certLines) {
    ensureSpace(16);
    cmds.push('BT');
    cmds.push('/F1 10 Tf');
    cmds.push('0.15 0.19 0.27 rg');
    cmds.push(`${marginX} ${y} Td`);
    cmds.push(`(${escapePdfString(line)}) Tj`);
    cmds.push('ET');
    y -= 15;
  }
  y -= 30;

  // Signature lines
  cmds.push('BT');
  cmds.push('/F2 10 Tf');
  cmds.push('0.07 0.14 0.30 rg');
  cmds.push(`${marginX} ${y} Td`);
  cmds.push(`(${escapePdfString('Project Guide:')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F2 10 Tf');
  cmds.push('0.07 0.14 0.30 rg');
  cmds.push(`${marginX + 320} ${y} Td`);
  cmds.push(`(${escapePdfString('Head of Department:')}) Tj`);
  cmds.push('ET');
  y -= 35;

  cmds.push('0.50 0.55 0.65 RG');
  cmds.push('0.8 w');
  cmds.push(`${marginX} ${y} m ${marginX + 180} ${y} l S`);
  cmds.push(`${marginX + 320} ${y} m ${marginX + 500} ${y} l S`);
  y -= 14;

  cmds.push('BT');
  cmds.push('/F1 9 Tf');
  cmds.push('0.40 0.45 0.55 rg');
  cmds.push(`${marginX} ${y} Td`);
  cmds.push(`(${escapePdfString('Dr. Sayantan Sinha')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F1 9 Tf');
  cmds.push('0.40 0.45 0.55 rg');
  cmds.push(`${marginX + 320} ${y} Td`);
  cmds.push(`(${escapePdfString('Department of Computer Science')}) Tj`);
  cmds.push('ET');

  y -= 40;

  // Section: Abstract
  ensureSpace(40);
  cmds.push('0.93 0.96 1.00 rg');
  cmds.push(`${marginX} ${y - 20} ${contentWidth} 24 re f`);
  cmds.push('0.15 0.39 0.92 rg');
  cmds.push(`${marginX} ${y - 20} 4 24 re f`);

  cmds.push('BT');
  cmds.push('/F2 12 Tf');
  cmds.push('0.07 0.14 0.30 rg');
  cmds.push(`${marginX + 12} ${y - 12} Td`);
  cmds.push(`(${escapePdfString('ABSTRACT')}) Tj`);
  cmds.push('ET');
  y -= 34;

  const abstractText = 'The rapid proliferation of digital misinformation requires advanced automated verification systems. AIMFNA (AI Media & Fake News Analyzer) provides an integrated web platform leveraging Google Gemini multimodal AI models, live Google News search grounding, and robust scoring guardrails. The system evaluates text claims, news URLs, images, and video clips across a two-stage pipeline—delivering instant Quick Verdicts followed by deep Detailed Reports with transparent trust scoring and fact-check references.';
  const abstractLines = wrapText(abstractText, 90);
  for (const line of abstractLines) {
    ensureSpace(16);
    cmds.push('BT');
    cmds.push('/F1 10 Tf');
    cmds.push('0.15 0.19 0.27 rg');
    cmds.push(`${marginX} ${y} Td`);
    cmds.push(`(${escapePdfString(line)}) Tj`);
    cmds.push('ET');
    y -= 15;
  }

  // ================= PAGES 3+: REPORT SECTIONS =================
  for (const sec of REPORT_SECTIONS) {
    ensureSpace(60);
    y -= 15;
    cmds.push('0.93 0.96 1.00 rg');
    cmds.push(`${marginX} ${y - 20} ${contentWidth} 24 re f`);
    cmds.push('0.15 0.39 0.92 rg');
    cmds.push(`${marginX} ${y - 20} 4 24 re f`);

    cmds.push('BT');
    cmds.push('/F2 11.5 Tf');
    cmds.push('0.07 0.14 0.30 rg');
    cmds.push(`${marginX + 12} ${y - 12} Td`);
    cmds.push(`(${escapePdfString(sec.title)}) Tj`);
    cmds.push('ET');
    y -= 34;

    for (const para of sec.paragraphs) {
      const lines = wrapText(para, 90);
      ensureSpace(lines.length * 14 + 10);
      for (const line of lines) {
        ensureSpace(16);
        cmds.push('BT');
        cmds.push('/F1 9.8 Tf');
        cmds.push('0.15 0.19 0.27 rg');
        cmds.push(`${marginX} ${y} Td`);
        cmds.push(`(${escapePdfString(line)}) Tj`);
        cmds.push('ET');
        y -= 14;
      }
      y -= 6;
    }

    if (sec.bullets) {
      for (const b of sec.bullets) {
        const lines = wrapText(b, 85);
        ensureSpace(Math.min(lines.length, 2) * 14 + 8);
        for (let i = 0; i < lines.length; i++) {
          ensureSpace(16);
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
    footer.push(`(${escapePdfString(`AIMFNA - Project Report & Manual (Dr. Sayantan Sinha)   |   Page ${p + 1} of ${totalPages}`)}) Tj`);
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
