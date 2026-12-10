import fs from 'fs';
import path from 'path';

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

function getJpegDimensions(buf: Buffer): { width: number; height: number } {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return { width: 1024, height: 576 };
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = buf.readUInt16BE(i + 5);
      const width = buf.readUInt16BE(i + 7);
      return { width, height };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return { width: 1024, height: 576 };
}

const FRONTEND_BLOCKS: PdfBlock[] = [
  { kind: 'section', text: 'FRONTEND ARCHITECTURE & UI PROMPT' },
  {
    kind: 'paragraph',
    text: 'Hey! I need you to build the frontend for AIMFNA (AI Media & Fake News Analyzer). It is a professional newsroom forensics web app where users can verify news links, pasted claims, images, and video clips in real time. Make it feel like an elite, high-trust investigative dashboard built with React 19, TypeScript, Vite, Tailwind CSS, Motion, Lucide icons, and Firebase Client SDK (Auth + Firestore).',
  },
  { kind: 'subheading', text: '1. Overall Layout, Design & Theme' },
  {
    kind: 'bullet',
    text: 'Support seamless Dark Mode and Light Mode with a persistent toggle in the header saved to localStorage, utilizing a sleek glassmorphic slate, deep blue, and vibrant cyan color palette.',
  },
  {
    kind: 'bullet',
    text: 'Design a sticky top navigation bar featuring the AIMFNA glowing shield logo on the left, central navigation items (Analyzer, History, FAQ), and the theme toggle plus user account profile menu on the right.',
  },
  {
    kind: 'bullet',
    text: 'Include a clean hero section above the workbench with an introductory tagline ("Verify news, images & video before you share"), capability badges (Text, Image & Video; Live news cross-check; Zero local media storage), and a professional verification overview card.',
  },

  { kind: 'subheading', text: '2. Analyzer Workbench & Smart Inputs' },
  {
    kind: 'bullet',
    text: 'Provide four interactive input tabs: All-in-One, Text Claim, Image, and Video.',
  },
  {
    kind: 'bullet',
    text: 'Implement an Article URL bar with a "Fetch" button. When users paste raw shared text from social media or news apps, automatically extract the clean URL and fetch the article content when signed in.',
  },
  {
    kind: 'bullet',
    text: 'Provide a headline/claim textarea supporting up to 4,000 characters with a live counter, one-click demo claim buttons, and keyboard shortcuts (Enter to run check, Shift+Enter for new lines).',
  },
  {
    kind: 'bullet',
    text: 'Add drag-and-drop upload zones for images (PNG, JPEG, WEBP, GIF up to 12 MB, plus clipboard Ctrl+V screenshot pasting) and videos (MP4, WEBM, MOV up to 20 MB) with instant preview and remove controls.',
  },
  {
    kind: 'bullet',
    text: 'Display validation and error alert banners directly above the action footer and smoothly scroll them into view so users never miss an error.',
  },

  { kind: 'subheading', text: '3. Action Buttons & Clear Behavior' },
  {
    kind: 'bullet',
    text: 'Place two primary action buttons: "Analyze & Score" (runs fast Stage 1 Quick Verdict immediately) and "Score with Detailed Report" (runs Quick Verdict and full Detailed Report in one click).',
  },
  {
    kind: 'bullet',
    text: 'Keep the "Clear" button always enabled—even during active analysis—so clicking it instantly aborts ongoing fetches, resets all inputs, and clears previous results.',
  },

  { kind: 'subheading', text: '4. Quick Verdict, Detailed Report & Collapsible Breakdown' },
  {
    kind: 'bullet',
    text: 'Quick Verdict Card: Displays verdict badge ("Fake", "Doubtful", or "Reliable (Real)") and a concise 1-sentence reason without showing the numeric trust score.',
  },
  {
    kind: 'bullet',
    text: 'Detailed Report Flow: A card with a "Generate Detailed Report" button appears below Quick Verdict. When generated, it displays the main verdict banner, summary, and recommended action.',
  },
  {
    kind: 'bullet',
    text: 'Text Breakdown & Methodology Dropdown: Place the numeric "Text Trust Score" (5-95 gauge) inside a collapsible accordion dropdown right below the main verdict banner, along with scoring guardrails, per-modality breakdown cards, and the 4-factor rubric table.',
  },
  {
    kind: 'bullet',
    text: 'References & History: Include closest live news headline matches, warning signals, Google News coverage articles, fact-check references, 1-5 star accuracy rating, and a Share/Copy summary button.',
  },

  { kind: 'subheading', text: '5. Authentication & Saved History (#history)' },
  {
    kind: 'bullet',
    text: 'Support Firebase Email/Password and Google Sign-In with email verification gating, nickname setup, and a real-time Firestore saved checks history where users can reopen past reports.',
  },
];

export function buildFrontendPromptPdfBuffer(appDir: string): Buffer {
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
  cmds.push(`(${escapePdfString('AIMFNA - Frontend Architecture & UI Prompt')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F1 8.2 Tf');
  cmds.push('0.78 0.87 0.98 rg');
  cmds.push(`${marginX + 18} ${y - 42} Td`);
  cmds.push(`(${escapePdfString('Human-readable frontend prompt specification with UI workflow & requirements')}) Tj`);
  cmds.push('ET');

  cmds.push('BT');
  cmds.push('/F1 8.0 Tf');
  cmds.push('0.64 0.75 0.90 rg');
  cmds.push(`${marginX + 18} ${y - 57} Td`);
  cmds.push(`(${escapePdfString('React 19, TypeScript, Tailwind CSS, Motion, Lucide Icons & Firebase Client SDK')}) Tj`);
  cmds.push('ET');

  y -= 92;

  for (const block of FRONTEND_BLOCKS) {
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

  // Load project screenshot image if exists
  let jpegBuf: Buffer | null = null;
  let imgWidth = 1024;
  let imgHeight = 576;
  try {
    const imgPath = path.join(appDir, 'src/assets/images/aimfna_ui_screenshot_1796826987719.jpg');
    if (fs.existsSync(imgPath)) {
      jpegBuf = fs.readFileSync(imgPath);
      const dims = getJpegDimensions(jpegBuf);
      imgWidth = dims.width;
      imgHeight = dims.height;
    }
  } catch (err) {
    console.warn('Could not load project screenshot for PDF:', err);
  }

  if (jpegBuf) {
    ensureSpace(230);
    y -= 10;
    // Section header for Screenshot
    cmds.push('0.93 0.96 1.00 rg');
    cmds.push(`${marginX} ${y - 20} ${contentWidth} 24 re f`);
    cmds.push('0.15 0.39 0.92 rg');
    cmds.push(`${marginX} ${y - 20} 4 24 re f`);

    cmds.push('BT');
    cmds.push('/F2 11.5 Tf');
    cmds.push('0.07 0.14 0.30 rg');
    cmds.push(`${marginX + 12} ${y - 12} Td`);
    cmds.push(`(${escapePdfString('PROJECT USER INTERFACE SCREENSHOT')}) Tj`);
    cmds.push('ET');
    y -= 32;

    const renderW = contentWidth;
    const renderH = Math.min(210, Math.round(renderW * (imgHeight / imgWidth)));
    ensureSpace(renderH + 20);

    cmds.push('q');
    cmds.push(`${renderW} 0 0 ${renderH} ${marginX} ${y - renderH} cm`);
    cmds.push('/Im1 Do');
    cmds.push('Q');

    // Border around image
    cmds.push('0.75 0.81 0.90 RG');
    cmds.push('0.8 w');
    cmds.push(`${marginX} ${y - renderH} ${renderW} ${renderH} re S`);
    y -= (renderH + 15);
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
    footer.push(`(${escapePdfString(`AIMFNA - Frontend Prompt & UI Specification   |   Page ${p + 1} of ${totalPages}`)}) Tj`);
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
  
  let imgObjId = 0;
  let resourcesStr = `<< /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >>`;
  if (jpegBuf) {
    imgObjId = addObj(`<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuf.length} >>\nstream\n${jpegBuf.toString('binary')}\nendstream`);
    resourcesStr += ` /XObject << /Im1 ${imgObjId} 0 R >>`;
  }
  resourcesStr += ' >>';

  const pagesPlaceholderIdx = addObj('');
  const pagesObjId = pagesPlaceholderIdx;

  const pageObjIds: number[] = [];
  for (const pageCmds of pages) {
    const streamStr = pageCmds.join('\n');
    const streamLen = Buffer.byteLength(streamStr, 'latin1');
    const contentId = addObj(`<< /Length ${streamLen} >>\nstream\n${streamStr}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources ${resourcesStr} /Contents ${contentId} 0 R >>`,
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
