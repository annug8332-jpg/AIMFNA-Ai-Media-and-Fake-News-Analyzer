import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import PptxGenJS from 'pptxgenjs';

interface SlideImageAsset {
  key: string;
  relPath: string;
  label: string;
  buffer: Buffer;
  dataUri: string;
  width: number;
  height: number;
}

function getJpegDimensions(buf: Buffer): { width: number; height: number } {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return {
        height: buf.readUInt16BE(i + 5),
        width: buf.readUInt16BE(i + 7),
      };
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
    } else {
      const segLen = buf.readUInt16BE(i + 2);
      if (segLen < 2) break;
      i += 2 + segLen;
    }
  }
  return { width: 1280, height: 720 };
}

function loadPresentationAssets(appDir: string): Record<string, SlideImageAsset> {
  const specs: Array<{ key: string; relPath: string; label: string }> = [
    { key: 'Im1', relPath: 'src/assets/images/aimfna_workbench_view_1796828062518.jpg', label: 'AIMFNA Analyzer Workbench' },
    { key: 'Im2', relPath: 'src/assets/images/aimfna_ui_screenshot_1796826987719.jpg', label: 'Quick Verdict Reliable Real View' },
    { key: 'Im3', relPath: 'src/assets/images/aimfna_detailed_report_1796828063242.jpg', label: 'Detailed Report & 4-Factor Breakdown' },
    { key: 'Im4', relPath: 'src/assets/images/aimfna_history_auth_view_1796828063091.jpg', label: 'Saved Checks History & Auth Modal' },
    { key: 'Im5', relPath: 'src/assets/images/aimfna_light_mode_mobile_1796828094685.jpg', label: 'Light Mode Verification View' },
    { key: 'Im6', relPath: 'src/assets/images/aimfna_tc01_fake_verdict_1796828093268.jpg', label: 'TC01 Fake Forward Detection' },
  ];
  const map: Record<string, SlideImageAsset> = {};
  for (const s of specs) {
    try {
      const fullPath = path.join(appDir, s.relPath);
      if (fs.existsSync(fullPath)) {
        const buffer = fs.readFileSync(fullPath);
        const dims = getJpegDimensions(buffer);
        map[s.key] = {
          key: s.key,
          relPath: s.relPath,
          label: s.label,
          buffer,
          dataUri: `data:image/jpeg;base64,${buffer.toString('base64')}`,
          width: dims.width,
          height: dims.height,
        };
      }
    } catch {
      // Ignore missing asset cleanly
    }
  }
  return map;
}

// Color Palette (Hex for PPTX, RGB 0..1 computed dynamically for PDF)
const C = {
  NAVY_DARK: '0B132B',
  NAVY: '11224D',
  BLUE: '2563EB',
  BLUE_LIGHT: '60A5FA',
  BG_LIGHT: 'F8FAFC',
  CARD_BG: 'FFFFFF',
  CARD_BLUE: 'EFF6FF',
  CARD_GREEN: 'ECFDF5',
  CARD_AMBER: 'FFFBEB',
  CARD_RED: 'FEF2F2',
  BORDER: 'CBD5E1',
  TEXT_DARK: '0F172A',
  TEXT_MUTED: '475569',
  GREEN: '059669',
  AMBER: 'D97706',
  RED: 'DC2626',
  WHITE: 'FFFFFF',
};

function hexToRgbPdf(hex: string): string {
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function toPdfAscii(str: string): string {
  return str
    .replace(/`/g, '')
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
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
  const rawWords = clean.split(' ');
  const words: string[] = [];
  for (const w of rawWords) {
    if (w.length <= maxChars) {
      words.push(w);
    } else {
      let rest = w;
      while (rest.length > maxChars) {
        words.push(rest.slice(0, maxChars));
        rest = rest.slice(maxChars);
      }
      if (rest) words.push(rest);
    }
  }
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    if (!cur) cur = word;
    else if (cur.length + 1 + word.length <= maxChars) cur += ` ${word}`;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Dual-target Slide Surface Renderer (13.333" x 7.5" widescreen in inches;
 * maps 1:1 to 960 x 540 pt landscape PDF where 1 inch = 72 pt!).
 */
class SlideCanvas {
  readonly slideW = 13.333;
  readonly slideH = 7.5;
  readonly pdfW = 960;
  readonly pdfH = 540;

  private pptxSlide: PptxGenJS.Slide | null;
  private pdfCmds: string[];

  constructor(pptxSlide: PptxGenJS.Slide | null, pdfCmds: string[]) {
    this.pptxSlide = pptxSlide;
    this.pdfCmds = pdfCmds;
  }

  private toPdfY(yIn: number, hIn = 0): number {
    return this.pdfH - (yIn + hIn) * 72;
  }

  private toPdfX(xIn: number): number {
    return xIn * 72;
  }

  setBackground(hex: string): void {
    if (this.pptxSlide) {
      this.pptxSlide.background = { color: hex };
    }
    this.pdfCmds.push(`${hexToRgbPdf(hex)} rg`);
    this.pdfCmds.push(`0 0 ${this.pdfW} ${this.pdfH} re f`);
  }

  drawRect(x: number, y: number, w: number, h: number, fillHex: string, strokeHex?: string, lineWidthPt = 0.8): void {
    if (this.pptxSlide) {
      this.pptxSlide.addShape('rect', {
        x,
        y,
        w,
        h,
        fill: { color: fillHex },
        ...(strokeHex ? { line: { color: strokeHex, width: lineWidthPt } } : {}),
      });
    }
    const px = this.toPdfX(x);
    const py = this.toPdfY(y, h);
    const pw = w * 72;
    const ph = h * 72;
    this.pdfCmds.push(`${hexToRgbPdf(fillHex)} rg`);
    this.pdfCmds.push(`${px.toFixed(1)} ${py.toFixed(1)} ${pw.toFixed(1)} ${ph.toFixed(1)} re f`);
    if (strokeHex) {
      this.pdfCmds.push(`${hexToRgbPdf(strokeHex)} RG`);
      this.pdfCmds.push(`${lineWidthPt} w`);
      this.pdfCmds.push(`${px.toFixed(1)} ${py.toFixed(1)} ${pw.toFixed(1)} ${ph.toFixed(1)} re S`);
    }
  }

  drawLine(x1: number, y1: number, x2: number, y2: number, strokeHex = C.BLUE, widthPt = 1.5): void {
    if (this.pptxSlide) {
      this.pptxSlide.addShape('line', {
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        w: Math.abs(x2 - x1),
        h: Math.abs(y2 - y1),
        line: { color: strokeHex, width: widthPt },
      });
    }
    this.pdfCmds.push(`${hexToRgbPdf(strokeHex)} RG`);
    this.pdfCmds.push(`${widthPt} w`);
    this.pdfCmds.push(
      `${this.toPdfX(x1).toFixed(1)} ${this.toPdfY(y1).toFixed(1)} m ${this.toPdfX(x2).toFixed(1)} ${this.toPdfY(y2).toFixed(1)} l S`,
    );
  }

  drawArrowRight(x1: number, y: number, x2: number, colorHex = C.BLUE): void {
    if (this.pptxSlide) {
      this.pptxSlide.addShape('rightArrow', {
        x: x1,
        y: y - 0.08,
        w: x2 - x1,
        h: 0.16,
        fill: { color: colorHex },
      });
    }
    const py = this.toPdfY(y);
    const px1 = this.toPdfX(x1);
    const px2 = this.toPdfX(x2);
    this.pdfCmds.push(`${hexToRgbPdf(colorHex)} RG`);
    this.pdfCmds.push(`1.6 w`);
    this.pdfCmds.push(`${px1.toFixed(1)} ${py.toFixed(1)} m ${(px2 - 5).toFixed(1)} ${py.toFixed(1)} l S`);
    this.pdfCmds.push(`${hexToRgbPdf(colorHex)} rg`);
    this.pdfCmds.push(
      `${px2.toFixed(1)} ${py.toFixed(1)} m ${(px2 - 7).toFixed(1)} ${(py + 4).toFixed(1)} l ${(px2 - 7).toFixed(1)} ${(py - 4).toFixed(1)} l f`,
    );
  }

  drawText(
    x: number,
    y: number,
    w: number,
    text: string,
    opts: {
      fontSize?: number;
      bold?: boolean;
      color?: string;
      align?: 'left' | 'center' | 'right';
      lineHMult?: number;
      boxH?: number;
    } = {},
  ): void {
    const fontSize = opts.fontSize ?? 12;
    const bold = opts.bold ?? false;
    const color = opts.color ?? C.TEXT_DARK;
    const align = opts.align ?? 'left';
    const lineHMult = opts.lineHMult ?? 1.25;

    if (this.pptxSlide) {
      this.pptxSlide.addText(text, {
        x,
        y,
        w,
        h: opts.boxH ?? Math.max(0.42, (fontSize / 72) * 4.5),
        fontSize,
        bold,
        color,
        align,
        valign: 'top',
        fontFace: 'Calibri',
        wrap: true,
        margin: 0,
      });
    }

    const approxChars = Math.max(10, Math.floor((w * 72) / (fontSize * (bold ? 0.52 : 0.48))));
    const lines = wrapText(text, approxChars);
    const lineStepPt = fontSize * lineHMult;
    let curPdfY = this.pdfH - y * 72 - fontSize * 0.88;

    for (const line of lines) {
      const estW = line.length * fontSize * (bold ? 0.52 : 0.48);
      let px = x * 72;
      if (align === 'center') {
        px = x * 72 + (w * 72 - estW) / 2;
      } else if (align === 'right') {
        px = x * 72 + (w * 72 - estW);
      }
      this.pdfCmds.push('BT');
      this.pdfCmds.push(`/${bold ? 'F2' : 'F1'} ${fontSize} Tf`);
      this.pdfCmds.push(`${hexToRgbPdf(color)} rg`);
      this.pdfCmds.push(`${Math.max(12, px).toFixed(1)} ${curPdfY.toFixed(1)} Td`);
      this.pdfCmds.push(`(${escapePdfString(line)}) Tj`);
      this.pdfCmds.push('ET');
      curPdfY -= lineStepPt;
    }
  }

  drawBullets(
    x: number,
    y: number,
    w: number,
    items: string[],
    opts: { fontSize?: number; color?: string; bulletColor?: string; gapIn?: number } = {},
  ): void {
    const fontSize = opts.fontSize ?? 11.5;
    const color = opts.color ?? C.TEXT_DARK;
    const bulletColor = opts.bulletColor ?? C.BLUE;
    const gapIn = opts.gapIn ?? 0.08;

    if (this.pptxSlide) {
      this.pptxSlide.addText(
        items.map((item) => ({
          text: item,
          options: { bullet: { indent: 14 }, paraSpaceAfter: 6 },
        })),
        {
          x,
          y,
          w,
          h: 4.5,
          fontSize,
          color,
          valign: 'top',
          fontFace: 'Calibri',
          wrap: true,
          margin: 0,
        },
      );
    }

    const approxChars = Math.max(14, Math.floor(((w - 0.25) * 72) / (fontSize * 0.49)));
    const lineStepIn = (fontSize * 1.24) / 72;
    let curY = y;

    for (const item of items) {
      const lines = wrapText(item, approxChars);
      for (let i = 0; i < lines.length; i++) {
        if (i === 0) {
          this.pdfCmds.push(`${hexToRgbPdf(bulletColor)} rg`);
          const bx = (x + 0.04) * 72;
          const by = this.pdfH - curY * 72 - fontSize * 0.62;
          this.pdfCmds.push(`${bx.toFixed(1)} ${by.toFixed(1)} 4.2 4.2 re f`);
        }
        const tx = (x + 0.2) * 72;
        const ty = this.pdfH - curY * 72 - fontSize * 0.85;
        this.pdfCmds.push('BT');
        this.pdfCmds.push(`/F1 ${fontSize} Tf`);
        this.pdfCmds.push(`${hexToRgbPdf(color)} rg`);
        this.pdfCmds.push(`${tx.toFixed(1)} ${ty.toFixed(1)} Td`);
        this.pdfCmds.push(`(${escapePdfString(lines[i])}) Tj`);
        this.pdfCmds.push('ET');
        curY += lineStepIn;
      }
      curY += gapIn;
    }
  }

  drawCard(
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    bodyOrBullets: string | string[],
    opts: {
      bgHex?: string;
      accentHex?: string;
      titleColor?: string;
      bodyColor?: string;
      fontSize?: number;
    } = {},
  ): void {
    const bgHex = opts.bgHex ?? C.CARD_BG;
    const accentHex = opts.accentHex ?? C.BLUE;
    const titleColor = opts.titleColor ?? C.NAVY;
    const bodyColor = opts.bodyColor ?? C.TEXT_MUTED;
    const fontSize = opts.fontSize ?? 11;

    this.drawRect(x, y, w, h, bgHex, C.BORDER, 0.75);
    this.drawRect(x, y, w, 0.07, accentHex);
    this.drawText(x + 0.18, y + 0.15, w - 0.36, title, { fontSize: 13.5, bold: true, color: titleColor });

    if (Array.isArray(bodyOrBullets)) {
      this.drawBullets(x + 0.18, y + 0.48, w - 0.36, bodyOrBullets, {
        fontSize,
        color: bodyColor,
        bulletColor: accentHex,
        gapIn: 0.06,
      });
    } else {
      this.drawText(x + 0.18, y + 0.48, w - 0.36, bodyOrBullets, {
        fontSize,
        color: bodyColor,
        lineHMult: 1.28,
        boxH: Math.max(0.4, h - 0.54),
      });
    }
  }

  drawTable(
    x: number,
    y: number,
    colWidths: number[],
    headers: string[],
    rows: string[][],
    rowH = 0.44,
    fontSize = 10.2,
  ): void {
    const totalW = colWidths.reduce((a, b) => a + b, 0);
    if (this.pptxSlide) {
      const pptxRows: PptxGenJS.TableRow[] = [
        headers.map((h) => ({
          text: h,
          options: {
            bold: true,
            color: C.WHITE,
            fill: { color: C.NAVY },
            fontSize: fontSize + 0.5,
            valign: 'middle' as const,
          },
        })),
        ...rows.map((r, ri) =>
          r.map((cell, ci) => ({
            text: cell,
            options: {
              bold: ci === 0,
              color: ci === 0 ? C.NAVY : C.TEXT_DARK,
              fill: { color: ri % 2 === 0 ? 'FFFFFF' : 'F1F5F9' },
              fontSize,
              valign: 'middle' as const,
            },
          })),
        ),
      ];
      this.pptxSlide.addTable(pptxRows, {
        x,
        y,
        w: totalW,
        colW: colWidths,
        border: { pt: 0.75, color: C.BORDER },
        fontFace: 'Calibri',
        rowH,
        margin: [0.05, 0.08, 0.05, 0.08],
      });
      return;
    }

    // PDF Vector Table
    let cy = y;
    const hdrH = Math.max(0.4, rowH * 0.92);
    this.drawRect(x, cy, totalW, hdrH, C.NAVY);
    let cx = x;
    for (let i = 0; i < headers.length; i++) {
      this.drawText(cx + 0.08, cy + 0.09, colWidths[i] - 0.16, headers[i], {
        fontSize: fontSize + 0.3,
        bold: true,
        color: C.WHITE,
      });
      cx += colWidths[i];
    }
    cy += hdrH;

    for (let r = 0; r < rows.length; r++) {
      const bg = r % 2 === 0 ? 'FFFFFF' : 'F1F5F9';
      this.drawRect(x, cy, totalW, rowH, bg, C.BORDER, 0.5);
      cx = x;
      for (let c = 0; c < rows[r].length; c++) {
        this.drawText(cx + 0.08, cy + 0.08, colWidths[c] - 0.16, rows[r][c], {
          fontSize,
          bold: c === 0,
          color: c === 0 ? C.NAVY : C.TEXT_DARK,
          lineHMult: 1.18,
        });
        if (c > 0) {
          this.drawLine(cx, cy, cx, cy + rowH, C.BORDER, 0.5);
        }
        cx += colWidths[c];
      }
      cy += rowH;
    }
  }

  drawImage(asset: SlideImageAsset | undefined, x: number, y: number, maxW: number, maxH: number, caption?: string): void {
    if (!asset) {
      this.drawRect(x, y, maxW, maxH, 'E2E8F0', C.BORDER, 0.8);
      this.drawText(x + 0.2, y + maxH / 2 - 0.15, maxW - 0.4, caption || '[Project Screenshot]', {
        fontSize: 11,
        color: C.TEXT_MUTED,
        align: 'center',
      });
      return;
    }
    const aspect = asset.width / asset.height;
    let renderW = maxW;
    let renderH = renderW / aspect;
    if (renderH > maxH) {
      renderH = maxH;
      renderW = renderH * aspect;
    }
    const dx = x + (maxW - renderW) / 2;

    if (this.pptxSlide) {
      this.pptxSlide.addImage({
        data: asset.dataUri,
        x: dx,
        y,
        w: renderW,
        h: renderH,
        altText: asset.label,
      });
    }

    const px = this.toPdfX(dx);
    const py = this.toPdfY(y, renderH);
    const pw = renderW * 72;
    const ph = renderH * 72;
    this.pdfCmds.push('q');
    this.pdfCmds.push(`${pw.toFixed(1)} 0 0 ${ph.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)} cm`);
    this.pdfCmds.push(`/${asset.key} Do`);
    this.pdfCmds.push('Q');

    // Frame stroke around image
    this.pdfCmds.push(`${hexToRgbPdf(C.BORDER)} RG 0.8 w ${px.toFixed(1)} ${py.toFixed(1)} ${pw.toFixed(1)} ${ph.toFixed(1)} re S`);

    if (caption) {
      this.drawText(x, y + renderH + 0.08, maxW, caption, {
        fontSize: 9.5,
        bold: true,
        color: C.NAVY,
        align: 'center',
      });
    }
  }

  drawChrome(slideNum: number, sectionTag: string, title: string): void {
    this.setBackground(C.BG_LIGHT);
    // Top Header Bar
    this.drawRect(0, 0, this.slideW, 1.02, C.NAVY_DARK);
    this.drawRect(0, 1.02, this.slideW, 0.05, C.BLUE);
    this.drawText(0.55, 0.14, 5.0, sectionTag.toUpperCase(), {
      fontSize: 9.5,
      bold: true,
      color: C.BLUE_LIGHT,
    });
    this.drawText(0.55, 0.38, 11.8, title, {
      fontSize: 21,
      bold: true,
      color: C.WHITE,
    });
    // Bottom Footer
    this.drawLine(0.55, 7.08, 12.78, 7.08, C.BORDER, 0.6);
    this.drawText(0.55, 7.16, 8.8, 'AIMFNA - AI Media & Fake News Analyzer  |  B.Tech 1st Sem CSE  |  Guide: Dr. Sayantan Sinha', {
      fontSize: 9,
      color: C.TEXT_MUTED,
    });
    this.drawText(10.8, 7.16, 1.98, `Slide ${slideNum} of 15`, {
      fontSize: 9,
      bold: true,
      color: C.NAVY,
      align: 'right',
    });
  }
}

function renderAll15Slides(
  pptx: PptxGenJS | null,
  assets: Record<string, SlideImageAsset>,
): { pdfPages: string[][] } {
  const pdfPages: string[][] = [];

  const createSlide = (notes: string): SlideCanvas => {
    const pSlide = pptx ? pptx.addSlide() : null;
    if (pSlide && notes) pSlide.addNotes(notes);
    const cmds: string[] = [];
    pdfPages.push(cmds);
    return new SlideCanvas(pSlide, cmds);
  };

  // ==================== SLIDE 1: COVER SLIDE ====================
  {
    const s = createSlide(
      'Welcome everyone. Today we present AIMFNA (AI Media & Fake News Analyzer), developed by Anirudh, Ankush, Kartik, and Manish under Dr. Sayantan Sinha.',
    );
    s.setBackground(C.NAVY_DARK);
    s.drawRect(0, 0, 13.333, 0.12, C.BLUE);
    s.drawRect(0.6, 0.55, 12.13, 2.25, C.NAVY, C.BLUE, 1.0);
    s.drawText(0.9, 0.78, 11.5, 'B.TECH FIRST YEAR (1ST SEMESTER)  |  COMPUTER SCIENCE & ENGINEERING', {
      fontSize: 11,
      bold: true,
      color: C.BLUE_LIGHT,
      align: 'center',
    });
    s.drawText(0.9, 1.15, 11.5, 'AIMFNA — AI Media & Fake News Analyzer', {
      fontSize: 30,
      bold: true,
      color: C.WHITE,
      align: 'center',
    });
    s.drawText(0.9, 1.88, 11.5, 'Real-Time Text Claim Verification & Live Trusted-Source Grounding System', {
      fontSize: 14.5,
      color: 'CBD5E1',
      align: 'center',
    });
    s.drawText(0.9, 2.28, 11.5, '(With Image & Video Forensics Scoped for Future Upgrade Beyond Gemini Free-Tier Limits)', {
      fontSize: 11.5,
      color: '93C5FD',
      align: 'center',
    });

    // Left Metadata Card
    s.drawRect(0.6, 3.1, 4.9, 3.65, '162447', C.BLUE, 0.8);
    s.drawText(0.85, 3.3, 4.4, 'PROJECT DETAILS', { fontSize: 12, bold: true, color: C.BLUE_LIGHT });
    s.drawText(0.85, 3.72, 4.4, 'Project Guide:', { fontSize: 10.5, bold: true, color: '94A3B8' });
    s.drawText(0.85, 3.96, 4.4, 'Dr. Sayantan Sinha', { fontSize: 14.5, bold: true, color: C.WHITE });
    s.drawText(0.85, 4.45, 4.4, 'Department & Program:', { fontSize: 10.5, bold: true, color: '94A3B8' });
    s.drawText(0.85, 4.68, 4.4, 'B.Tech 1st Year (1st Sem) CSE', { fontSize: 12.5, bold: true, color: C.WHITE });
    s.drawText(0.85, 5.18, 4.4, 'Primary Core Focus:', { fontSize: 10.5, bold: true, color: '94A3B8' });
    s.drawText(0.85, 5.42, 4.4, 'Text-Based News & Claim Verification', { fontSize: 12, bold: true, color: '34D399' });
    s.drawText(0.85, 5.9, 4.4, 'College / Academic Year:', { fontSize: 10.5, bold: true, color: '94A3B8' });
    s.drawText(0.85, 6.14, 4.4, '_______________________  |  2026-27', { fontSize: 11.5, color: C.WHITE });

    // Right Team Table
    s.drawText(5.85, 3.1, 6.8, 'SUBMITTED BY (GROUP OF 4 STUDENTS)', { fontSize: 12, bold: true, color: C.BLUE_LIGHT });
    s.drawTable(
      5.85,
      3.48,
      [0.75, 2.55, 3.55],
      ['S.No.', 'Student Name', 'Roll Number (To Be Filled)'],
      [
        ['1', 'Anirudh', '________________________'],
        ['2', 'Ankush', '________________________'],
        ['3', 'Kartik', '________________________'],
        ['4', 'Manish', '________________________'],
      ],
      0.56,
      11.5,
    );
    s.drawText(10.8, 7.1, 1.98, 'Slide 1 of 15', { fontSize: 9.5, bold: true, color: '94A3B8', align: 'right' });
  }

  // ==================== SLIDE 2: AGENDA & PRESENTATION ROADMAP ====================
  {
    const s = createSlide('Overview of the 15-slide presentation focusing on the Text Verification engine and Gemini Free API scope.');
    s.drawChrome(2, 'Presentation Overview', 'Agenda & Project Focus Areas');
    s.drawText(0.55, 1.25, 12.2, 'AIMFNA focuses primarily on reliable, live-grounded Text & URL Verification while scoping heavy Video/Image AI forensics under Gemini Free-Tier limitations.', {
      fontSize: 13,
      bold: true,
      color: C.NAVY,
    });
    const cards = [
      {
        t: '1. Problem & Scope (Slides 3-4)',
        b: ['Viral WhatsApp text hoaxes & cutoff drift', 'Why we prioritize Text Verification today', 'Video/Image positioned cleanly as Future Scope'],
        c: C.BLUE,
      },
      {
        t: '2. Core Text Engine (Slides 5-9)',
        b: ['3-tier React + Express + Gemini stack', 'SSRF-safe URL & India Today copy cleanup', 'Two-Stage Quick Verdict + 4-Layer Rubric'],
        c: C.GREEN,
      },
      {
        t: '3. UI, Security & Tests (Slides 10-13)',
        b: ['Live Workbench & Detailed Report screenshots', 'Firebase Auth & Default-Deny Firestore rules', 'Test Cases TC01-TC07 & resolved defects'],
        c: C.NAVY,
      },
      {
        t: '4. API Limits & Roadmap (Slides 14-15)',
        b: ['Gemini Free API Key RPM/TPM constraints', 'Why video/image hits quota fast on free tier', 'Phase-2 Roadmap: Deepfakes & regional speech'],
        c: C.AMBER,
      },
    ];
    cards.forEach((card, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      s.drawCard(0.55 + col * 6.25, 1.85 + row * 2.52, 5.95, 2.3, card.t, card.b, {
        accentHex: card.c,
        fontSize: 11.5,
      });
    });
  }

  // ==================== SLIDE 3: PROBLEM STATEMENT ====================
  {
    const s = createSlide('Why text misinformation spreads rapidly and why naive AI chatbots fail.');
    s.drawChrome(3, 'Chapter 1-2: Problem Statement', 'The Text Misinformation & Fact-Checking Gap');
    s.drawCard(
      0.55,
      1.3,
      5.9,
      5.4,
      'Real-World Text Misinformation Challenges',
      [
        'Viral Chat Forwards: Unverified WhatsApp & Telegram text alerts ("All schools closed tomorrow!!!") spread panic within minutes.',
        'Manipulated Headlines: Fabricated quotes or edited breaking news snippets shared out of chronological context.',
        'Boilerplate Copy Pollution: Copying articles from portals adds timestamps ("UPDATED IST"), author bylines, and UI prompts that break simple search.',
        'Slow Manual Verification: Human editorial fact-checkers publish debunks hours or days after a hoax peaks.',
      ],
      { bgHex: C.CARD_RED, accentHex: C.RED, fontSize: 11.5 },
    );
    s.drawCard(
      6.75,
      1.3,
      6.0,
      2.55,
      'Why Static AI / Un-Grounded LLMs Fail',
      [
        'Knowledge Cutoff Errors: Offline LLMs guess or falsely mark true breaking stories as "Fake" when published recently.',
        'Hallucinated Sources: Pure LLM prompts can invent plausible-looking links without actually checking live reporting.',
      ],
      { bgHex: C.CARD_AMBER, accentHex: C.AMBER, fontSize: 11.3 },
    );
    s.drawCard(
      6.75,
      4.08,
      6.0,
      2.62,
      'Our Engineering Goal for AIMFNA',
      [
        'Deliver a fast Stage 1 Quick Verdict in plain English plus an on-demand Stage 2 Detailed Report grounded in Google News & Wikipedia.',
        'Handle text claims & public article URLs robustly inside Gemini Free-Tier token budgets.',
      ],
      { bgHex: C.CARD_GREEN, accentHex: C.GREEN, fontSize: 11.3 },
    );
  }

  // ==================== SLIDE 4: PROJECT SCOPE ====================
  {
    const s = createSlide('Clear boundary between our production text pipeline and future image/video expansion.');
    s.drawChrome(4, 'Scope & Focus Strategy', 'Core Text Implementation vs. Media Future Scope');
    s.drawTable(
      0.55,
      1.35,
      [2.6, 5.1, 4.5],
      ['Verification Capability', 'Current Build Focus (Text Core Active)', 'Why Scoped / Future Direction'],
      [
        ['Text Claim Analysis', 'LIVE CORE: Stage 1 Flash-Lite 6-criteria triage + Stage 2 deep reasoning up to 4,000 chars.', 'Compact token cost; ideal for Gemini Free-Tier speed & quota limits.'],
        ['News URL Import', 'LIVE CORE: SSRF-safe HTML fetcher, hex entity decoder, JSON-LD NewsArticle parser.', 'Cleanly extracts headline & body while stripping newsroom boilerplate noise.'],
        ['Live Search Grounding', 'LIVE CORE: Parallel Google News RSS (IN/US editions) + Wikipedia + Search Grounding.', 'Eliminates static AI cutoff errors on today\'s breaking stories.'],
        ['Image Analysis', 'PROTOTYPE UI / FUTURE: Workbench upload zone built; deep forensic inspection deferred.', 'High-res image tokens rapidly exhaust Gemini Free API RPM/TPM limits.'],
        ['Video Deepfake Check', 'FUTURE SCOPE: Dropzone UI ready; multi-frame temporal AI analysis deferred to Phase 2.', 'Streaming MB video frames requires paid-tier Gemini quotas & higher TPM.'],
      ],
      0.74,
      10.2,
    );
    s.drawRect(0.55, 6.08, 12.23, 0.72, C.CARD_BLUE, C.BLUE, 0.8);
    s.drawText(0.75, 6.23, 11.83, 'Key Takeaway: Keeping our production engine centered on Text + Live News RAG makes AIMFNA fast, dependable, and cost-free on educational API keys.', {
      fontSize: 11.2,
      bold: true,
      color: C.NAVY,
    });
  }

  // ==================== SLIDE 5: THREE-TIER SYSTEM ARCHITECTURE ====================
  {
    const s = createSlide('Three-tier full-stack architecture using React 19, Express 4, Firebase, and Gemini Text Models.');
    s.drawChrome(5, 'System Architecture', 'Three-Tier Architecture Built for Real-Time Text Grounding');

    // Tier 1
    s.drawRect(0.55, 1.28, 12.23, 1.45, C.CARD_BLUE, C.BLUE, 1.0);
    s.drawText(0.75, 1.38, 9.0, 'TIER 1: FRONTEND CLIENT (REACT 19 + VITE 8 + TAILWIND V4)', { fontSize: 10.5, bold: true, color: C.BLUE });
    s.drawCard(0.75, 1.68, 3.7, 0.9, 'AnalyzerWorkbench.tsx', 'Text / URL input, Demo chips, AbortController Clear.', { bgHex: C.WHITE, fontSize: 9.8 });
    s.drawCard(4.8, 1.68, 3.7, 0.9, 'TrustReportView.tsx', 'Quick Verdict card + Collapsible Detailed Dropdown.', { bgHex: C.WHITE, fontSize: 9.8 });
    s.drawCard(8.85, 1.68, 3.7, 0.9, 'Firebase Web SDK v13', 'Email-Verified Auth + Real-Time Firestore History.', { bgHex: C.WHITE, fontSize: 9.8 });

    // Tier 2
    s.drawRect(0.55, 3.05, 12.23, 1.55, 'F1F5F9', C.NAVY, 1.0);
    s.drawText(0.75, 3.15, 6.5, 'TIER 2: EXPRESS 4 API & STREAM GATEWAY (NODE.JS 22 ON PORT 3000)', { fontSize: 10.5, bold: true, color: C.NAVY });
    s.drawCard(0.75, 3.45, 3.7, 1.0, 'Auth & Rate Limiter', 'Verifies Firebase ID tokens + 15 req/60s throttle.', { bgHex: C.WHITE, accentHex: C.NAVY, fontSize: 9.8 });
    s.drawCard(4.8, 3.45, 3.7, 1.0, 'SSRF Safe urlFetcher.ts', 'Blocks private IPs/DNS + decodes JSON-LD articles.', { bgHex: C.WHITE, accentHex: C.NAVY, fontSize: 9.8 });
    s.drawCard(8.85, 3.45, 3.7, 1.0, 'SSE Stream + Retry Engine', 'Pushes Quick Verdict early; 429 cooldown + 30m cache.', { bgHex: C.WHITE, accentHex: C.NAVY, fontSize: 9.8 });

    // Tier 3
    s.drawRect(0.55, 4.92, 12.23, 1.78, C.CARD_GREEN, C.GREEN, 1.0);
    s.drawText(0.75, 5.02, 7.5, 'TIER 3: EXTERNAL AI, LIVE EVIDENCE & CLOUD PERSISTENCE', { fontSize: 10.5, bold: true, color: C.GREEN });
    s.drawCard(0.75, 5.34, 3.7, 1.18, 'Gemini Text Models', 'Stage 1: Flash-Lite (fast)\nStage 2: Gemini 4 Hydrogen', { bgHex: C.WHITE, accentHex: C.AMBER, fontSize: 9.8 });
    s.drawCard(4.8, 5.34, 3.7, 1.18, 'Live Evidence Feeds', 'Google News RSS (IN/US) + Wikipedia REST + Search', { bgHex: C.WHITE, accentHex: C.GREEN, fontSize: 9.8 });
    s.drawCard(8.85, 5.34, 3.7, 1.18, 'Cloud Firestore DB', 'Default-deny users/{uid}/analyses & feedback store', { bgHex: C.WHITE, accentHex: C.GREEN, fontSize: 9.8 });
  }

  // ==================== SLIDE 6: TEXT INTAKE & SSRF-SAFE URL IMPORTER ====================
  {
    const s = createSlide('How pasted news links and share snippets are safely fetched, cleaned, and extracted.');
    s.drawChrome(6, 'Core Module 1: Text & URL Intake', 'Smart Article Importer & Newsroom Noise Filtering');

    // Horizontal Pipeline
    const steps = [
      ['1. Paste Input', 'Detects URL even inside WhatsApp share text'],
      ['2. SSRF Guard', 'Blocks localhost, 10.x, 127.x & DNS private IPs'],
      ['3. 1.5 MB Fetch', 'Manual redirect check + 403/406 browser retry'],
      ['4. Clean Text', 'Hex entity decode + JSON-LD NewsArticle'],
      ['5. Query Prep', 'Strips UPDATED IST, bylines & stop-words'],
    ];
    steps.forEach(([t, d], i) => {
      const bx = 0.55 + i * 2.52;
      s.drawCard(bx, 1.32, 2.22, 1.68, t, d, {
        bgHex: C.CARD_BLUE,
        accentHex: C.BLUE,
        fontSize: 10,
      });
      if (i < 4) s.drawArrowRight(bx + 2.24, 2.15, bx + 2.5, C.BLUE);
    });

    s.drawCard(
      0.55,
      3.35,
      5.95,
      3.45,
      'Solving Real-World Copy/Paste Failures',
      [
        'Hex Entity Fix: Many Indian portals encode apostrophes as &#x27;; our decoder cleanly restores readable punctuation.',
        'JSON-LD Extraction: Reads structured <script type="application/ld+json"> NewsArticle blocks instead of scraping noisy sidebar ads.',
        'Boilerplate Filtering: Removes "Listen to Story", "UPDATED: IST", and agency tags so live news queries match real headlines.',
      ],
      { fontSize: 10.8 },
    );
    s.drawCard(
      6.78,
      3.35,
      6.0,
      3.45,
      'Defense-in-Depth URL Security',
      [
        'Protocol Whitelist: Strictly HTTP/HTTPS; rejects file://, ftp://, and credentialed URLs.',
        'Pre-Socket DNS Check: Resolves A/AAAA records via dns.lookup({ all: true }) and rejects RFC1918, loopback, link-local, and cloud metadata endpoints.',
        'Stream Ceiling: Aborts responses > 1.5 MB to prevent server memory exhaustion.',
      ],
      { accentHex: C.GREEN, bgHex: C.CARD_GREEN, fontSize: 10.8 },
    );
  }

  // ==================== SLIDE 7: TWO-STAGE TEXT VERIFICATION WORKFLOW ====================
  {
    const s = createSlide('Two-stage SSE pipeline decoupling instant Quick Verdict from deeper source reports.');
    s.drawChrome(7, 'Core Module 2: Verification Flow', 'Two-Stage Text Pipeline: Quick Verdict -> Detailed Report');

    s.drawCard(
      0.55,
      1.35,
      5.8,
      3.65,
      'Stage 1: "Analyze & Score" (Quick Verdict)',
      [
        'Model: gemini-3.1-flash-lite with ThinkingLevel.MINIMAL.',
        '6-Criteria Triage: Evaluates clickbait phrasing, vague attribution, factual contradiction, missing who/what/when/where, propaganda cues, and internal logic.',
        'Clean Output: Shows verdict badge (Fake / Doubtful / Reliable) + 1 plain-English reason.',
        'Design Rule: Deliberately omits numeric Trust Score clutter from Quick Verdict.',
      ],
      { bgHex: C.CARD_BLUE, accentHex: C.BLUE, fontSize: 10.8 },
    );

    s.drawArrowRight(6.42, 3.15, 6.92, C.BLUE);

    s.drawCard(
      6.98,
      1.35,
      5.8,
      3.65,
      'Stage 2: "Generate Detailed Report"',
      [
        'Model: gemini-4-hydrogen paired with parallel live search feeds.',
        'On-Demand Trigger: Avoids recomputing Stage 1 (skipQuickVerdict: true) OR runs concurrently via "Score with Detailed Report".',
        'Collapsible Dropdown: Houses numeric 5-95 TrustGauge, guardrails, 4-factor table, and methodology cleanly inside "Text Breakdown & Methodology".',
        'Live Evidence Cards: Lists Closest Live News Headline + clickable links.',
      ],
      { bgHex: C.CARD_GREEN, accentHex: C.GREEN, fontSize: 10.8 },
    );

    s.drawRect(0.55, 5.25, 12.23, 1.5, 'FFF7ED', C.AMBER, 1.0);
    s.drawText(0.8, 5.38, 11.7, 'Always-Enabled "Clear" Control & AbortController State Hygiene', { fontSize: 13, bold: true, color: C.NAVY });
    s.drawText(0.8, 5.74, 11.7, 'Unlike typical UIs that disable Reset while loading, clicking Clear at ANY moment immediately invokes abortControllerRef.current.abort() to cancel active SSE streams and resets all text inputs, Quick Verdict cards, and Detailed Reports together.', {
      fontSize: 11,
      color: C.TEXT_DARK,
    });
  }

  // ==================== SLIDE 8: LIVE TRUSTED-SOURCE GROUNDING (RAG) ====================
  {
    const s = createSlide('Retrieval-Augmented Generation using Google News RSS, Wikipedia, and Google Search Grounding.');
    s.drawChrome(8, 'Core Module 3: Evidence Grounding', 'Cross-Checking Claims Against Live Trusted Sources');

    s.drawCard(
      0.55,
      1.32,
      3.85,
      3.5,
      'Google News RSS (Primary)',
      [
        'Shared lookup launched immediately alongside Stage 1.',
        'Region-Aware: Auto-selects India edition (hl=en-IN&gl=IN) for Indian topics, else US.',
        'Smart Fallback: Retries top 3 clean keywords if < 2 matches return.',
      ],
      { bgHex: C.CARD_BLUE, accentHex: C.BLUE, fontSize: 10.5 },
    );
    s.drawCard(
      4.74,
      1.32,
      3.85,
      3.5,
      'Wikipedia REST API',
      [
        'Retrieves encyclopedic summaries for historical events, institutions, and verified facts.',
        'Excels on established background queries (e.g. ISRO Chandrayaan-3).',
        'Zero API key cost & reliable latency.',
      ],
      { bgHex: C.CARD_GREEN, accentHex: C.GREEN, fontSize: 10.5 },
    );
    s.drawCard(
      8.93,
      1.32,
      3.85,
      3.5,
      'Gemini Search Grounding',
      [
        'Invoked with ThinkingLevel.LOW and a disciplined 5,500ms timeout.',
        'Extracts verified web citations only from actual returned snippets.',
        'Optional Google Fact Check Tools & GNews support when keys configured.',
      ],
      { bgHex: C.CARD_AMBER, accentHex: C.AMBER, fontSize: 10.5 },
    );

    s.drawCard(
      0.55,
      5.05,
      12.23,
      1.7,
      'Zero-Hallucination & Honest Uncertainty Guarantee',
      'If external live searches return zero corroborating outlets, AIMFNA NEVER guesses "Fake" or fabricates URLs. Instead, the backend explicitly marks evidenceAvailable: false, shifts the verdict safely to "Doubtful", and surfaces an amber "No external evidence retrieved" warning banner.',
      { bgHex: C.WHITE, accentHex: C.NAVY, fontSize: 11 },
    );
  }

  // ==================== SLIDE 9: 4-LAYER RUBRIC & GUARDRAILS ====================
  {
    const s = createSlide('Four-layer 100-point scoring formula and deterministic guardrails bounded between 5 and 95.');
    s.drawChrome(9, 'Core Module 4: Scoring Engine', 'Four-Layer Text Rubric & Deterministic Guardrails (5-95)');

    s.drawTable(
      0.55,
      1.32,
      [3.1, 1.65, 7.45],
      ['Rubric Factor', 'Max Weight', 'How Text Claims Are Evaluated'],
      [
        ['1. Verification Evidence', '35 Points', 'Corroboration from Google News headlines, Wikipedia summaries & Search references.'],
        ['2. Source Reliability', '25 Points', 'Named authoritative institutions/publications vs. anonymous forwards or phishing URLs.'],
        ['3. Context & Consistency', '20 Points', 'Temporal timeline coherence, internal logical consistency, and factual precision.'],
        ['4. Editorial Quality', '20 Points', 'Neutral reporting vs. urgent caps, forwarding demands, and harmless-typo forgiveness.'],
      ],
      0.66,
      10.8,
    );

    s.drawCard(
      0.55,
      4.65,
      3.9,
      2.1,
      'Debunk Cap <= 35',
      'Whenever live news headlines or fact-checks explicitly refute or label the claim a hoax/scam, final score is capped at 35 (Fake).',
      { bgHex: C.CARD_RED, accentHex: C.RED, fontSize: 10.5 },
    );
    s.drawCard(
      4.71,
      4.65,
      3.9,
      2.1,
      'Headline Match Lift >= 70',
      'When live Google News coverage shows >= 60% token overlap with zero debunk flags, score is raised to at least 70 (Reliable Real).',
      { bgHex: C.CARD_GREEN, accentHex: C.GREEN, fontSize: 10.5 },
    );
    s.drawCard(
      8.88,
      4.65,
      3.9,
      2.1,
      'Strict 5 to 95 Bounds',
      'Scores are clamped strictly to [5, 95] (0-39 Fake | 40-69 Doubtful | 70-100 Reliable) so absolute 0% or 100% certainty is never overstated.',
      { bgHex: C.CARD_BLUE, accentHex: C.BLUE, fontSize: 10.5 },
    );
  }

  // ==================== SLIDE 10: UI SHOWCASE PART 1 ====================
  {
    const s = createSlide('Actual application screenshots of the Analyzer Workbench and Stage 1 Quick Verdict card.');
    s.drawChrome(10, 'UI Demonstration (Part 1)', 'Analyzer Workbench & Stage 1 Quick Verdict Screen');
    s.drawImage(assets['Im1'], 0.55, 1.32, 5.95, 3.85, 'Figure 10.1: AIMFNA Workbench (URL Fetcher, Claim Box, Demo Chips & Controls)');
    s.drawImage(assets['Im2'], 6.82, 1.32, 5.95, 3.85, 'Figure 10.2: Stage 1 Quick Verdict Output (Verdict Label + Concise Reason)');
    s.drawCard(
      0.55,
      5.55,
      12.22,
      1.25,
      'Designed for Speed & Zero Clutter',
      'Users paste any text claim or URL, click one-click Demo Chips ("Viral school closure", "ISRO Chandrayaan-3"), and inspect Stage 1 Quick Verdict cleanly without distracting numeric meters.',
      { fontSize: 10.8 },
    );
  }

  // ==================== SLIDE 11: UI SHOWCASE PART 2 ====================
  {
    const s = createSlide('Screenshots of the Detailed Report Dropdown, Saved Checks History, Sign-In Modal, and Light Mode.');
    s.drawChrome(11, 'UI Demonstration (Part 2)', 'Detailed Report Dropdown, Saved History & Light Mode');
    s.drawImage(assets['Im3'], 0.55, 1.32, 5.95, 3.85, 'Figure 11.1: Collapsible "Text Breakdown & Methodology" + Live News Cards');
    s.drawImage(assets['Im4'], 6.82, 1.32, 5.95, 3.85, 'Figure 11.2: Cloud Firestore Saved Checks History + Email/Google Sign-In');
    s.drawCard(
      0.55,
      5.55,
      12.22,
      1.25,
      'Transparent Scoring & Persistence',
      'Expanding "Text Breakdown & Methodology" reveals the animated 5-95 Trust Score gauge, 4-factor points table, and Methodology guide, while verified users reopen past checks in one click.',
      { accentHex: C.GREEN, fontSize: 10.8 },
    );
  }

  // ==================== SLIDE 12: SECURITY, AUTH & PRIVACY ====================
  {
    const s = createSlide('Authentication, default-deny Firestore security rules, rate limits, and zero-disk privacy.');
    s.drawChrome(12, 'Security & Privacy Architecture', 'Protecting User Accounts, API Quotas & Data Integrity');
    s.drawCard(
      0.55,
      1.32,
      5.95,
      2.62,
      'Firebase Auth & Email Verification',
      [
        'Supports Email/Password sign-up and Google OAuth Sign-In.',
        'Server enforces email_verified === true via Google Identity Toolkit lookup before allowing verification calls.',
        'Auto-refreshes user session on browser tab focus return.',
      ],
      { accentHex: C.BLUE, fontSize: 10.8 },
    );
    s.drawCard(
      6.82,
      1.32,
      5.95,
      2.62,
      'Default-Deny Firestore Rules',
      [
        'Catch-all rule denies all public read/write operations.',
        'users/{uid}/analyses/{id}: Strictly owner-scoped & immutable.',
        'users/{uid}/feedback/{id}: Validates rating 1-5 & comment <= 500 chars.',
      ],
      { accentHex: C.GREEN, bgHex: C.CARD_GREEN, fontSize: 10.8 },
    );
    s.drawCard(
      0.55,
      4.18,
      5.95,
      2.58,
      'Backend Abuse & SSRF Defense',
      [
        'Per-user sliding rate limiter: max 15 verification requests / 60s.',
        'Zero API keys shipped to frontend; all Gemini calls run on Express.',
        'SSRF URL guard blocks localhost, metadata IPs, and private subnets.',
      ],
      { accentHex: C.NAVY, fontSize: 10.8 },
    );
    s.drawCard(
      6.82,
      4.18,
      5.95,
      2.58,
      'Zero-Disk Privacy & Caching',
      [
        'No user uploaded media is ever written to server disks or buckets.',
        '30-minute in-memory text analysis cache prevents redundant duplicate API calls on identical text claims.',
      ],
      { accentHex: C.AMBER, bgHex: C.CARD_AMBER, fontSize: 10.8 },
    );
  }

  // ==================== SLIDE 13: TESTING & RESULTS ====================
  {
    const s = createSlide('Actual test cases verified end-to-end plus honest reporting of test scope.');
    s.drawChrome(13, 'Testing & Verification Results', 'Real Text & Security Test Cases + TC01 Evidence');

    s.drawTable(
      0.55,
      1.32,
      [0.75, 2.55, 3.65],
      ['ID', 'Scenario Tested', 'Observed Production Result'],
      [
        ['TC01', 'Fake WhatsApp forward', 'Quick Verdict: Fake; Score 22/100; flagged urgency & no source.'],
        ['TC02', 'Verified historical claim', 'Chandrayaan-3 verified Reliable; Wikipedia + news matched.'],
        ['TC05', 'India Today URL paste', 'Decoded 2,877 clean chars; fetched 29-92 Indian RSS hits.'],
        ['TC06', 'Mid-stream Clear click', 'AbortController cancelled fetch & wiped verdicts cleanly.'],
        ['TC07', 'SSRF 127.0.0.1 attack', 'Blocked immediately at URL pre-flight validation (HTTP 400).'],
      ],
      0.72,
      9.8,
    );

    s.drawImage(assets['Im6'], 7.82, 1.32, 4.95, 3.25, 'Figure 13.1: TC01 Fake Forward Breakdown (22/100 Low Trust)');
    s.drawCard(
      7.82,
      4.95,
      4.95,
      1.8,
      'Honest Academic Limitation',
      'We intentionally do NOT claim an unmeasured "95% accuracy" metric. Results depend on live public news availability and prompt grounding quality.',
      { bgHex: C.CARD_AMBER, accentHex: C.AMBER, fontSize: 10 },
    );
  }

  // ==================== SLIDE 14: GEMINI FREE API KEY LIMITATIONS ====================
  {
    const s = createSlide('Explaining Gemini Free-Tier API constraints that motivate focusing on Text now and Media in Future Scope.');
    s.drawChrome(14, 'API Constraints & Engineering Tradeoffs', 'Gemini Free API Key Limitations (Why Media Is Future Scope)');

    s.drawCard(
      0.55,
      1.32,
      5.95,
      3.52,
      'Why Free-Tier API Restricts Image & Video',
      [
        'Strict RPM / TPM Quotas: Free Gemini API keys enforce tight Requests-Per-Minute & Tokens-Per-Minute caps.',
        'Massive Multimodal Payload Cost: Even a short 10-20 MB video expands into thousands of visual frame tokens per request, triggering instant HTTP 429 rate-limit exhaustion.',
        'High Grounding Latency: Running multimodal frame inspection + Search Grounding on free tier risks proxy/gateway timeouts.',
      ],
      { bgHex: C.CARD_RED, accentHex: C.RED, fontSize: 10.6 },
    );

    s.drawCard(
      6.82,
      1.32,
      5.95,
      3.52,
      'Why Text Analysis Thrives Under Free Tier',
      [
        'Compact Token Footprint: A 4,000-character claim uses < 1,000 tokens, letting Stage 1 Flash-Lite respond reliably inside free quotas.',
        'Dual-Model Resilience: Stage 1 uses Flash-Lite; Stage 2 uses Gemini 4 Hydrogen with automatic 5s HTTP 429 bucket cooldown and 600ms/1.4s 503 retries.',
        'Server Cache Shield: Repeated identical text checks hit our 30-min cache with ZERO extra Gemini API calls.',
      ],
      { bgHex: C.CARD_GREEN, accentHex: C.GREEN, fontSize: 10.6 },
    );

    s.drawRect(0.55, 5.1, 12.22, 1.65, C.CARD_BLUE, C.BLUE, 1.0);
    s.drawText(0.8, 5.22, 11.7, 'Architectural Readiness Already Built Into AIMFNA', { fontSize: 13, bold: true, color: C.NAVY });
    s.drawText(0.8, 5.58, 11.7, 'Although production usage focuses on Text & URL verification under free-tier keys, AIMFNA already implements Multer RAM buffers (<= 12 MB images / <= 20 MB videos) and inline multimodal prompts—so upgrading to a paid Gemini API key unlocks full Image & Video forensics immediately without rewriting the architecture.', {
      fontSize: 10.8,
      color: C.TEXT_DARK,
    });
  }

  // ==================== SLIDE 15: FUTURE SCOPE & CONCLUSION ====================
  {
    const s = createSlide('Future roadmap for paid-tier image/video forensics and project conclusion.');
    s.drawChrome(15, 'Future Scope & Conclusion', 'Phase-2 Expansion Roadmap & Summary');

    const roadmap = [
      {
        t: '1. Paid Video Forensics',
        b: ['Upgrade to Paid Gemini API quota', 'Frame-by-frame lip-sync & temporal artifact analysis'],
        c: C.BLUE,
      },
      {
        t: '2. Image C2PA Forensics',
        b: ['Cryptographic Content Credentials (C2PA)', 'Automated reverse-image & AI watermark detection'],
        c: C.AMBER,
      },
      {
        t: '3. Indian Regional Text',
        b: ['Native Hindi, Bengali, Tamil & Marathi claims', 'WhatsApp voice-note audio misinformation check'],
        c: C.GREEN,
      },
      {
        t: '4. Browser & Mobile Apps',
        b: ['One-click Chrome/Edge extension overlay', 'Android/iOS WhatsApp "Share to AIMFNA" sheet'],
        c: C.NAVY,
      },
    ];
    roadmap.forEach((r, idx) => {
      s.drawCard(0.55 + idx * 3.12, 1.32, 2.92, 2.55, r.t, r.b, { accentHex: r.c, fontSize: 10 });
    });

    s.drawRect(0.55, 4.15, 12.22, 2.65, C.NAVY_DARK, C.BLUE, 1.2);
    s.drawText(0.85, 4.35, 11.6, 'CONCLUSION & THANK YOU', { fontSize: 16, bold: true, color: C.BLUE_LIGHT });
    s.drawText(0.85, 4.78, 11.6, 'AIMFNA successfully demonstrates a practical, privacy-preserving, two-stage Text & Live-News Verification platform built by first-year B.Tech CSE students (Anirudh, Ankush, Kartik, Manish) under Dr. Sayantan Sinha. By combining fast AI linguistic screening with real-time Google News & Wikipedia grounding, it tackles everyday misinformation transparently today while providing an upgrade-ready path for Video & Image forensics.', {
      fontSize: 11.2,
      color: C.WHITE,
      lineHMult: 1.32,
    });
    s.drawText(0.85, 6.22, 11.6, 'Thank You!   |   Questions & Live Workbench Demonstration Welcome', {
      fontSize: 13,
      bold: true,
      color: '34D399',
      align: 'center',
    });
  }

  return { pdfPages };
}

export async function buildPresentationPptxBuffer(appDir: string): Promise<Buffer> {
  const assets = loadPresentationAssets(appDir);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 inches
  // Avoid unescaped XML characters like '&' in metadata (pptxgenjs writes Company verbatim into app.xml)
  pptx.author = 'Anirudh, Ankush, Kartik, Manish (Guide: Dr. Sayantan Sinha)';
  pptx.company = 'B.Tech 1st Year (1st Sem) CSE';
  pptx.subject = 'AIMFNA Text Verification Project Presentation';
  pptx.title = 'AIMFNA - AI Media and Fake News Analyzer';

  renderAll15Slides(pptx, assets);

  const rawOut = await pptx.write({ outputType: 'nodebuffer' });
  const rawBuf = Buffer.isBuffer(rawOut) ? rawOut : Buffer.from(rawOut as Uint8Array);

  // Sanitize OOXML package: strip phantom [Content_Types].xml <Override> entries that do not exist in the ZIP
  const zip = await JSZip.loadAsync(rawBuf);
  const ctFile = zip.file('[Content_Types].xml');
  if (ctFile) {
    const ctXml = await ctFile.async('string');
    const cleanedCtXml = ctXml.replace(
      /<Override\s+PartName="\/([^"]+)"[^>]*\/>/g,
      (fullMatch, partPath: string) => (zip.file(partPath) ? fullMatch : ''),
    );
    if (cleanedCtXml !== ctXml) {
      zip.file('[Content_Types].xml', cleanedCtXml);
    }
  }

  return await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export function buildPresentationPdfBuffer(appDir: string): Buffer {
  const assets = loadPresentationAssets(appDir);
  const { pdfPages } = renderAll15Slides(null, assets);

  const pdfW = 960;
  const pdfH = 540;
  const usedAssets = Object.values(assets);

  const objects: Array<string | Buffer> = [];
  const addObj = (body: string | Buffer): number => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const imgIdMap = new Map<string, number>();
  for (const asset of usedAssets) {
    const header = Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width ${asset.width} /Height ${asset.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${asset.buffer.length} >>\nstream\n`,
      'latin1',
    );
    const footer = Buffer.from('\nendstream', 'latin1');
    const id = addObj(Buffer.concat([header, asset.buffer, footer]));
    imgIdMap.set(asset.key, id);
  }

  const pageIds: number[] = [];
  const pagesObjIdPlaceholderIndex = objects.length;
  addObj(''); // placeholder

  const xobjDictEntries = usedAssets.map((a) => `/${a.key} ${imgIdMap.get(a.key)} 0 R`).join(' ');
  const resourceDict = `<< /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >>${xobjDictEntries ? ` /XObject << ${xobjDictEntries} >>` : ''} >>`;

  for (const cmds of pdfPages) {
    const streamStr = cmds.join('\n');
    const streamId = addObj(`<< /Length ${Buffer.byteLength(streamStr, 'latin1')} >>\nstream\n${streamStr}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesObjIdPlaceholderIndex + 1} 0 R /MediaBox [0 0 ${pdfW} ${pdfH}] /Resources ${resourceDict} /Contents ${streamId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[pagesObjIdPlaceholderIndex] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjIdPlaceholderIndex + 1} 0 R >>`);

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  const offsets: number[] = [0];
  let bytePos = chunks[0].length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(bytePos);
    const prefix = Buffer.from(`${i + 1} 0 obj\n`, 'latin1');
    const body = Buffer.isBuffer(objects[i]) ? (objects[i] as Buffer) : Buffer.from(objects[i] as string, 'latin1');
    const suffix = Buffer.from('\nendobj\n', 'latin1');
    chunks.push(prefix, body, suffix);
    bytePos += prefix.length + body.length + suffix.length;
  }

  const xrefStart = bytePos;
  const xrefLines = [`xref`, `0 ${objects.length + 1}`, `0000000000 65535 f `];
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n `);
  }
  xrefLines.push(`trailer`, `<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>`, `startxref`, `${xrefStart}`, `%%EOF`);
  chunks.push(Buffer.from(xrefLines.join('\n'), 'latin1'));

  return Buffer.concat(chunks);
}
