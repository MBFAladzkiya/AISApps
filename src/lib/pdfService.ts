import jsPDF, { GState } from 'jspdf';
import autoTable from 'jspdf-autotable';

const DEFAULT_SCHOOL_LOGO_URL = '/assets/aistudio/LOGO_ALADZKIYA_BARU_fbf292e5.png';
export const OFFICIAL_KOP_SURAT_URL =
  '/assets/aistudio/Screenshot_2026-12-07_at_05-57-34_FORMAT_LAP_EKSTRA.pdf_8b2fa065.png';
import {
  getKktpKey,
  resolveGuruMapel,
  resolveTeacherSignatureAsset,
  type Assessment,
  type CompetencyMapping,
  type GradeProcessing,
  type GradeProcessingConfig,
  type GradeSourceMode,
  type ItemAssessment,
  type ItemAssessmentMode,
  type LingkupMateriItem,
  type PaperOrientation,
  type PaperSize,
  type QuestionItem,
  type Rombel,
  type SchoolProfile,
  type SemesterType,
  type SignatureAssetConfig,
  type SignatureSettings,
  type StampAssetConfig,
  type Student,
  type Subject,
  type TeacherSignature,
} from '../types/siakad';
import type { LearningEvaluationSummary } from './itemAnalytics';
import type { GradeProcessingResult } from './gradeProcessingEngine';
import {
  computeClassFinalLedger,
  computeSubjectFinalGrades,
  type ClassFinalLedgerReport,
  type FinalGradeCalculationOptions,
  type SubjectFinalGradeReport,
} from './finalGradeEngine';
import {
  computeRombelCurriculumReport,
  computeSchoolCurriculumReport,
  type CurriculumAnalyticsOptions,
  type RombelCurriculumTargetReport,
  type SchoolCurriculumTargetReport,
} from './curriculumAnalyticsEngine';

export type PdfReportType =
  | 'nilai_akhir_mapel'
  | 'capaian_tp_siswa'
  | 'leger_akhir_kelas'
  | 'tp_tertinggi_terendah'
  | 'target_daya_serap'
  | 'biodata_siswa'
  | 'matriks_kktp'
  | 'daftar_rombel'
  | 'leger_analisis'
  | 'profil_sekolah';

export interface PdfGenerationOptions {
  reportType: PdfReportType;
  paperSize: PaperSize;
  orientation: PaperOrientation;
  schoolProfile: SchoolProfile | null;
  rombels: Rombel[];
  subjects: Subject[];
  students: Student[];
  assessments: Assessment[];
  itemAssessments?: ItemAssessment[];
  gradeProcessings?: GradeProcessing[];
  competencyMappings?: CompetencyMapping[];
  finalGradeOptions?: FinalGradeCalculationOptions;
  curriculumOptions?: CurriculumAnalyticsOptions;
  curriculumScope?: 'rombel' | 'sekolah';
  selectedRombelId?: string;
  selectedSubjectId?: string;
  guruMapel?: { nama: string; nbm: string };
}

// Exact palette extracted from Profil_Sekolah_A4_86130973.pdf
const PDF_THEME = {
  // Primary Data Table (Office Steel Blue Grid)
  blueHeaderBg: [79, 130, 188] as [number, number, number], // #4F82BC
  blueStripeBg: [219, 229, 242] as [number, number, number], // #DBE5F2 (alternating data rows: 2, 4, 6...)
  blueBorder: [147, 178, 214] as [number, number, number], // #93B2D6

  // Official Kop Surat Steel-Navy Double Rule & Link Blue
  kopRuleBlue: [31, 73, 125] as [number, number, number], // #1F497D
  linkBlue: [0, 0, 255] as [number, number, number], // #0000FF
  black: [0, 0, 0] as [number, number, number],

  // Summary / Ringkasan Analisis Table (Office Crimson Red Accent 2)
  redHeaderBg: [192, 80, 77] as [number, number, number], // #C0504D
  redSoftBg: [242, 219, 219] as [number, number, number], // #F2DBDB (alternating summary columns)
  redBorder: [217, 149, 148] as [number, number, number], // #D99594

  // Neutral / Typography
  white: [255, 255, 255] as [number, number, number],
  textDark: [15, 21, 42] as [number, number, number], // #0F152A
  textSecondary: [30, 41, 58] as [number, number, number], // #1E293A
  textMuted: [51, 65, 83] as [number, number, number], // #334153
  textContact: [70, 84, 105] as [number, number, number], // #465469
  footerGray: [98, 116, 137] as [number, number, number], // #627489
  ruleDark: [31, 73, 125] as [number, number, number], // #1F497D
};

// Pre-cache default school logo as a crisp high-res PNG DataURL so Kop Surat always renders the official circular emblem sharply
let cachedDefaultLogoDataUrl: string | null = null;
if (typeof window !== 'undefined' && DEFAULT_SCHOOL_LOGO_URL) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const maxDim = 640;
      const natW = img.naturalWidth || 640;
      const natH = img.naturalHeight || 640;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(natW * scale));
      canvas.height = Math.max(1, Math.round(natH * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        cachedDefaultLogoDataUrl = canvas.toDataURL('image/png');
      }
    } catch {
      // Ignore cross-origin canvas errors
    }
  };
  img.src = DEFAULT_SCHOOL_LOGO_URL;
}

function resolveLogoDataUrl(school: SchoolProfile | null): string | null {
  if (school?.logoUrl && school.logoUrl.startsWith('data:image/')) {
    return school.logoUrl;
  }
  return cachedDefaultLogoDataUrl;
}

// Active Firestore Digital Signature & School Stamp assets synced by SiakadContext
let activeSignatureSettings: SignatureSettings | null = null;
let activeTeacherSignatures: TeacherSignature[] = [];

export function setActiveSignatureAssets(
  settings: SignatureSettings | null,
  teachers: TeacherSignature[]
): void {
  activeSignatureSettings = settings;
  activeTeacherSignatures = teachers;
}

function drawSignatureImageInPdf(
  doc: jsPDF,
  asset: SignatureAssetConfig | null | undefined,
  centerX: number,
  centerY: number,
  maxWidthMm = 48,
  maxHeightMm = 18.5
): void {
  if (!asset || !asset.imageDataUrl || !asset.imageDataUrl.startsWith('data:image/')) return;
  try {
    const props = doc.getImageProperties(asset.imageDataUrl);
    const natW = props.width || 300;
    const natH = props.height || 120;
    const ratio = natH / natW;

    let drawW = Math.max(12, Math.min(maxWidthMm, Number(asset.widthMm) || 32));
    let drawH = drawW * ratio;
    if (drawH > maxHeightMm) {
      drawH = maxHeightMm;
      drawW = drawH / Math.max(0.05, ratio);
    }
    if (drawW > maxWidthMm) {
      drawW = maxWidthMm;
      drawH = drawW * ratio;
    }

    const clampedOffX = Math.max(-8, Math.min(8, Number(asset.offsetXMm) || 0));
    const clampedOffY = Math.max(-3.5, Math.min(3.5, Number(asset.offsetYMm) || 0));
    const x = centerX - drawW / 2 + clampedOffX;
    const y = centerY - drawH / 2 + clampedOffY;
    const imgFormat = asset.imageDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
    doc.addImage(asset.imageDataUrl, imgFormat, x, y, drawW, drawH);
  } catch {
    // Gracefully skip unreadable image data
  }
}

function drawStampImageInPdf(
  doc: jsPDF,
  stamp: StampAssetConfig | null | undefined,
  centerX: number,
  centerY: number,
  maxSizeMm = 32
): void {
  if (!stamp || !stamp.enabled || !stamp.imageDataUrl || !stamp.imageDataUrl.startsWith('data:image/')) {
    return;
  }
  try {
    const props = doc.getImageProperties(stamp.imageDataUrl);
    const natW = props.width || 240;
    const natH = props.height || 240;
    const ratio = natH / natW;

    let drawW = Math.max(15, Math.min(maxSizeMm, Number(stamp.sizeMm) || 28));
    let drawH = drawW * ratio;
    if (drawH > maxSizeMm) {
      drawH = maxSizeMm;
      drawW = drawH / Math.max(0.05, ratio);
    }
    const clampedOffX = Math.max(-12, Math.min(12, Number(stamp.offsetXMm) || 0));
    const clampedOffY = Math.max(-5, Math.min(5, Number(stamp.offsetYMm) || 0));
    const x = centerX - drawW / 2 + clampedOffX;
    const y = centerY - drawH / 2 + clampedOffY;
    const imgFormat = stamp.imageDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
    const opacity = Math.max(0.1, Math.min(0.85, Number(stamp.opacity) || 0.72));

    doc.saveGraphicsState();
    doc.setGState(new GState({ opacity }));
    doc.addImage(stamp.imageDataUrl, imgFormat, x, y, drawW, drawH);
    doc.restoreGraphicsState();
  } catch {
    // Fallback without GState if environment fails graphics state
    try {
      const drawW = Math.max(15, Math.min(maxSizeMm, Number(stamp.sizeMm) || 28));
      const clampedOffX = Math.max(-12, Math.min(12, Number(stamp.offsetXMm) || 0));
      const clampedOffY = Math.max(-5, Math.min(5, Number(stamp.offsetYMm) || 0));
      const x = centerX - drawW / 2 + clampedOffX;
      const y = centerY - drawW / 2 + clampedOffY;
      doc.addImage(stamp.imageDataUrl, 'PNG', x, y, drawW, drawW);
    } catch {
      // Ignore unrenderable stamp
    }
  }
}

const PDF_MARGIN_X = 12;
const PDF_MARGIN_TOP = 14;
const PDF_MARGIN_BOTTOM = 18;

function createPdfDoc(paperSize: PaperSize, orientation: PaperOrientation): jsPDF {
  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });
  doc.setLineHeightFactor(1.2);
  return doc;
}

function getTableMargin() {
  return {
    top: PDF_MARGIN_TOP,
    bottom: PDF_MARGIN_BOTTOM,
    left: PDF_MARGIN_X,
    right: PDF_MARGIN_X,
  };
}

function getContentWidth(doc: jsPDF): number {
  return doc.internal.pageSize.getWidth() - PDF_MARGIN_X * 2;
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  return (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallbackY;
}

function cleanPdfText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[Σ∑]/g, 'Jml')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~')
    .replace(/Δ/g, 'Delta')
    .replace(/↑/g, 'T:')
    .replace(/↓/g, 'R:')
    .replace(/[✓✔]/g, 'Ya')
    .replace(/[✗✘]/g, 'Tidak')
    .replace(/÷/g, '/')
    // Replace any remaining character outside WinAnsiEncoding (preserves Latin-1 + • – — ‘ ’ “ ” …)
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '');
}

function cleanTableRows(rows: (string | number)[][]): string[][] {
  return rows.map((row) => row.map((cell) => cleanPdfText(cell)));
}

/**
 * Splits a single unbroken token that exceeds maxWidthMm into clean chunks
 * preferring punctuation boundaries (/, -, _, ., @, ,) before character-level splits.
 */
function breakOverwideToken(doc: jsPDF, token: string, maxWidthMm: number): string[] {
  if (!token || doc.getTextWidth(token) <= maxWidthMm) return [token];

  // Try splitting after natural delimiters first
  const segments = token.split(/(?<=[/\-_.,@])/g).filter(Boolean);
  const out: string[] = [];
  let current = '';

  const flushCharByChar = (piece: string) => {
    let buf = '';
    for (const ch of piece) {
      if (buf && doc.getTextWidth(buf + ch) > maxWidthMm) {
        out.push(buf);
        buf = ch;
      } else {
        buf += ch;
      }
    }
    if (buf) out.push(buf);
  };

  for (const seg of segments) {
    if (!current) {
      if (doc.getTextWidth(seg) <= maxWidthMm) {
        current = seg;
      } else {
        flushCharByChar(seg);
      }
    } else if (doc.getTextWidth(current + seg) <= maxWidthMm) {
      current += seg;
    } else {
      out.push(current);
      if (doc.getTextWidth(seg) <= maxWidthMm) {
        current = seg;
      } else {
        current = '';
        flushCharByChar(seg);
      }
    }
  }
  if (current) out.push(current);
  return out.length > 0 ? out : [token];
}

/**
 * Ensures NO single unbroken token inside any line exceeds maxWidthMm,
 * preventing jspdf-autotable from bleeding text across column borders.
 */
function wrapTextLinesSafely(doc: jsPDF, lines: string[], maxWidthMm: number): string[] {
  const safeMaxW = Math.max(3.0, maxWidthMm);
  const result: string[] = [];

  for (const rawLine of lines) {
    const line = String(rawLine ?? '');
    if (!line.trim()) {
      result.push(line);
      continue;
    }
    // Break any token wider than safeMaxW while preserving normal spaces
    const words = line.split(/(\s+)/);
    const rebuiltWords: string[] = [];
    for (const part of words) {
      if (!part || /^\s+$/.test(part)) {
        rebuiltWords.push(part);
      } else if (doc.getTextWidth(part) > safeMaxW) {
        rebuiltWords.push(breakOverwideToken(doc, part, safeMaxW).join(' '));
      } else {
        rebuiltWords.push(part);
      }
    }
    const normalized = rebuiltWords.join('');
    const wrapped = doc.splitTextToSize(normalized, safeMaxW) as string[];
    if (wrapped.length === 0) {
      result.push('');
    } else {
      // Double-check every produced line just in case
      for (const wLine of wrapped) {
        if (doc.getTextWidth(wLine) > safeMaxW + 0.2) {
          result.push(...breakOverwideToken(doc, wLine, safeMaxW));
        } else {
          result.push(wLine);
        }
      }
    }
  }
  return result;
}

function resolveHorizontalPadding(
  cellPadding: unknown
): { left: number; right: number } {
  if (typeof cellPadding === 'number') {
    return { left: cellPadding, right: cellPadding };
  }
  if (Array.isArray(cellPadding)) {
    if (cellPadding.length === 2) {
      const h = Number(cellPadding[1]) || 0;
      return { left: h, right: h };
    }
    if (cellPadding.length >= 4) {
      return { left: Number(cellPadding[3]) || 0, right: Number(cellPadding[1]) || 0 };
    }
  }
  if (cellPadding && typeof cellPadding === 'object') {
    const p = cellPadding as { left?: number; right?: number; horizontal?: number };
    const left = p.left ?? p.horizontal ?? 1.2;
    const right = p.right ?? p.horizontal ?? 1.2;
    return { left, right };
  }
  return { left: 1.2, right: 1.2 };
}

interface PdfColSpec {
  fixed?: number;
  weight?: number;
  min?: number;
  max?: number;
  halign?: 'left' | 'center' | 'right';
  fontStyle?: 'normal' | 'bold' | 'italic';
  fontSize?: number;
  fillColor?: [number, number, number];
  cellPadding?: number | { top: number; bottom: number; left: number; right: number };
}

function buildBalancedColumnStyles(
  totalWidth: number,
  specs: PdfColSpec[]
): Record<number, Record<string, unknown>> {
  const n = specs.length;
  const widths = new Array<number>(n).fill(0);
  const isFlexible = new Array<boolean>(n).fill(false);

  let fixedSum = 0;
  let flexMinSum = 0;

  specs.forEach((s, i) => {
    if (s.fixed !== undefined) {
      widths[i] = s.fixed;
      fixedSum += s.fixed;
    } else {
      isFlexible[i] = true;
      const minW = s.min ?? 8;
      widths[i] = minW;
      flexMinSum += minW;
    }
  });

  if (fixedSum + flexMinSum > totalWidth) {
    // Smoothly scale all columns proportionally so total width NEVER exceeds printable area
    const rawSum = fixedSum + flexMinSum;
    const scale = totalWidth / Math.max(1, rawSum);
    for (let i = 0; i < n; i++) {
      widths[i] = Math.max(6.0, widths[i] * scale);
    }
    const postSum = widths.reduce((a, b) => a + b, 0);
    if (Math.abs(postSum - totalWidth) > 0.05) {
      const ratio = totalWidth / postSum;
      for (let i = 0; i < n; i++) widths[i] *= ratio;
    }
  } else {
    // Distribute remaining space across flexible columns respecting min/max caps
    let remaining = totalWidth - fixedSum;
    const locked = new Array<boolean>(n).fill(false);
    for (let i = 0; i < n; i++) {
      if (!isFlexible[i]) locked[i] = true;
    }

    for (let pass = 0; pass < 4; pass++) {
      let activeWeight = 0;
      for (let i = 0; i < n; i++) {
        if (!locked[i]) activeWeight += specs[i].weight ?? 1;
      }
      if (activeWeight <= 0) break;

      let anyClamped = false;
      for (let i = 0; i < n; i++) {
        if (locked[i]) continue;
        const share = (remaining * (specs[i].weight ?? 1)) / activeWeight;
        const minW = specs[i].min ?? 8;
        const maxW = specs[i].max ?? Infinity;
        if (share < minW) {
          widths[i] = minW;
          remaining -= minW;
          locked[i] = true;
          anyClamped = true;
        } else if (share > maxW) {
          widths[i] = maxW;
          remaining -= maxW;
          locked[i] = true;
          anyClamped = true;
        } else {
          widths[i] = share;
        }
      }
      if (!anyClamped) break;
    }

    // Re-absorb any leftover delta into the widest flexible column (or last column)
    const currentSum = widths.reduce((a, b) => a + b, 0);
    const delta = totalWidth - currentSum;
    if (Math.abs(delta) > 0.01) {
      let targetIdx = -1;
      let maxW = -1;
      for (let i = 0; i < n; i++) {
        if (isFlexible[i] && widths[i] > maxW) {
          maxW = widths[i];
          targetIdx = i;
        }
      }
      if (targetIdx === -1) targetIdx = n - 1;
      widths[targetIdx] = Math.max(6.0, widths[targetIdx] + delta);
    }
  }

  const result: Record<number, Record<string, unknown>> = {};
  specs.forEach((s, i) => {
    const style: Record<string, unknown> = {
      cellWidth: Math.round(widths[i] * 100) / 100,
    };
    if (s.halign) style.halign = s.halign;
    if (s.fontStyle) style.fontStyle = s.fontStyle;
    if (s.fontSize !== undefined) style.fontSize = s.fontSize;
    if (s.fillColor) style.fillColor = s.fillColor;
    if (s.cellPadding !== undefined) style.cellPadding = s.cellPadding;
    result[i] = style;
  });
  return result;
}

type AutoTableOptions = Parameters<typeof autoTable>[1];

/**
 * Unified overlap-proof table renderer used by ALL reports in pdfService.ts.
 * Guarantees that:
 * 1) Total table width equals printable content width cleanly.
 * 2) Narrow headers/codes auto-fit cleanly without mid-word breaks whenever possible.
 * 3) Any long unbroken string (NISN, phone, email, URL, code) wraps strictly inside its cell border.
 */
function renderBalancedTable(
  doc: jsPDF,
  options: AutoTableOptions & {
    colSpecs: PdfColSpec[];
    tableWidth: number;
  }
): void {
  const { colSpecs, tableWidth, didParseCell: userDidParseCell, ...rest } = options;
  const columnStyles = buildBalancedColumnStyles(tableWidth, colSpecs);
  const colWidths = colSpecs.map((_, idx) => Number(columnStyles[idx]?.cellWidth) || 12);

  autoTable(doc, {
    ...rest,
    tableWidth,
    columnStyles,
    didParseCell: (data) => {
      if (userDidParseCell) {
        userDidParseCell(data);
      }

      const colIdx = data.column.index;
      const colSpan = Math.max(1, data.cell.colSpan || 1);
      let cellColW = 0;
      for (let k = 0; k < colSpan; k++) {
        cellColW += colWidths[colIdx + k] ?? 12;
      }

      const { left: padL, right: padR } = resolveHorizontalPadding(data.cell.styles.cellPadding);
      // Reserve 0.75mm inner safety margin for border stroke & font kerning
      const availW = Math.max(3.5, cellColW - padL - padR - 0.75);

      const rawLines = (Array.isArray(data.cell.text)
        ? data.cell.text.map((t) => cleanPdfText(t))
        : [cleanPdfText(data.cell.text)]);
      data.cell.text = rawLines;

      if (rawLines.every((l) => !l.trim())) return;

      const fontFamily = data.cell.styles.font || 'times';
      const fontStyle = data.cell.styles.fontStyle || (data.section === 'head' ? 'bold' : 'normal');
      const baseFontSize = Number(data.cell.styles.fontSize) || 7.5;

      doc.setFont(fontFamily, fontStyle);
      doc.setFontSize(baseFontSize);

      // Measure widest single unbroken token across all lines
      let maxTokenW = 0;
      for (const line of rawLines) {
        const tokens = line.split(/\s+/).filter(Boolean);
        for (const tok of tokens) {
          const w = doc.getTextWidth(tok);
          if (w > maxTokenW) maxTokenW = w;
        }
      }

      if (maxTokenW > availW) {
        const minAllowedFont =
          data.section === 'head'
            ? Math.max(4.8, baseFontSize - 1.5)
            : Math.max(5.0, baseFontSize - 1.2);
        const targetFont = Math.floor(baseFontSize * (availW / maxTokenW) * 0.96 * 10) / 10;

        if (targetFont >= minAllowedFont) {
          // Slightly shrink ONLY this cell so the token fits cleanly on one line
          data.cell.styles.fontSize = targetFont;
          doc.setFontSize(targetFont);
        } else {
          // Shrink to floor and wrap overwide tokens strictly inside availW
          data.cell.styles.fontSize = minAllowedFont;
          doc.setFontSize(minAllowedFont);
          data.cell.text = wrapTextLinesSafely(doc, rawLines, availW);
        }
      }
    },
  });
}

function ensureSpace(doc: jsPDF, currentY: number, requiredMm: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + requiredMm > pageHeight - PDF_MARGIN_BOTTOM) {
    doc.addPage();
    return PDF_MARGIN_TOP + 2;
  }
  return currentY;
}

function drawSectionHeading(
  doc: jsPDF,
  title: string,
  startY: number,
  minFollowingMm = 30
): number {
  const y = ensureSpace(doc, startY, minFollowingMm);
  const contentWidth = getContentWidth(doc);
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_THEME.textDark);
  const lines = doc.splitTextToSize(cleanPdfText(title), contentWidth) as string[];
  const lineH = 4.8;
  lines.forEach((line, idx) => {
    doc.text(line, PDF_MARGIN_X, y + idx * lineH);
  });
  return y + lines.length * lineH + 2.2;
}

function drawNoteLines(
  doc: jsPDF,
  paragraphs: { text: string; bold?: boolean; italic?: boolean; fontSize?: number; color?: [number, number, number] }[],
  startY: number
): number {
  const contentWidth = getContentWidth(doc);
  let y = startY;
  for (const p of paragraphs) {
    const fontSize = p.fontSize ?? 8.2;
    const lineH = fontSize * 0.5;
    const style = p.bold ? 'bold' : p.italic ? 'italic' : 'normal';
    doc.setFont('times', style);
    doc.setFontSize(fontSize);
    doc.setTextColor(...(p.color ?? PDF_THEME.textMuted));
    const lines = doc.splitTextToSize(cleanPdfText(p.text), contentWidth) as string[];
    const blockH = lines.length * lineH + 1.5;
    y = ensureSpace(doc, y, blockH);
    lines.forEach((line) => {
      doc.text(line, PDF_MARGIN_X, y);
      y += lineH;
    });
    y += 1.2;
  }
  return y;
}

function getPaperDimensionsMm(size: PaperSize): [number, number] {
  // F4 Folio Indonesia = 215mm x 330mm, A4 = 210mm x 297mm
  return size === 'F4' ? [215, 330] : [210, 297];
}

function getPrimaryTableStyles(fontSize = 8.5, padX?: number, minCellHeight?: number) {
  const hPad = padX ?? (fontSize <= 6.6 ? 1.1 : fontSize <= 7.6 ? 1.5 : 2.3);
  const vPad = fontSize <= 6.6 ? 1.8 : fontSize >= 9.5 ? 2.2 : 2.0;
  const resolvedMinH = minCellHeight ?? (fontSize >= 9.5 ? 7.3 : 0);
  return {
    theme: 'grid' as const,
    showHead: 'everyPage' as const,
    rowPageBreak: 'avoid' as const,
    headStyles: {
      fillColor: PDF_THEME.blueHeaderBg,
      textColor: PDF_THEME.white,
      fontStyle: 'bold' as const,
      fontSize,
      halign: 'center' as const,
      valign: 'middle' as const,
      lineColor: PDF_THEME.blueBorder,
      lineWidth: 0.21,
      minCellHeight: resolvedMinH > 0 ? resolvedMinH + 0.4 : 0,
      cellPadding: { top: vPad + 0.3, bottom: vPad + 0.3, left: hPad, right: hPad },
    },
    // Row 1, 3, 5... = White #FFFFFF; Row 2, 4, 6... = Light Ice Blue #DBE5F2 (exact match to Profil_Sekolah_A4_86130973.pdf)
    bodyStyles: {
      fillColor: PDF_THEME.white,
      textColor: PDF_THEME.textDark,
      fontSize,
      valign: 'middle' as const,
      lineColor: PDF_THEME.blueBorder,
      lineWidth: 0.21,
      minCellHeight: resolvedMinH,
      cellPadding: { top: vPad, bottom: vPad, left: hPad, right: hPad },
    },
    alternateRowStyles: {
      fillColor: PDF_THEME.blueStripeBg,
    },
    styles: {
      font: 'times',
      overflow: 'linebreak' as const,
      textColor: PDF_THEME.textDark,
      lineColor: PDF_THEME.blueBorder,
      lineWidth: 0.21,
    },
  };
}

function getSummaryRedTableStyles(fontSize = 8.5, padX?: number) {
  const hPad = padX ?? (fontSize <= 7.0 ? 1.3 : 2.0);
  const vPad = fontSize <= 7.0 ? 2.0 : 2.3;
  return {
    theme: 'grid' as const,
    showHead: 'everyPage' as const,
    rowPageBreak: 'avoid' as const,
    headStyles: {
      fillColor: PDF_THEME.redHeaderBg,
      textColor: PDF_THEME.white,
      fontStyle: 'bold' as const,
      fontSize,
      halign: 'center' as const,
      valign: 'middle' as const,
      lineColor: PDF_THEME.redBorder,
      lineWidth: 0.21,
      cellPadding: { top: vPad + 0.2, bottom: vPad + 0.2, left: hPad, right: hPad },
    },
    bodyStyles: {
      fillColor: PDF_THEME.white,
      textColor: PDF_THEME.textDark,
      fontStyle: 'bold' as const,
      fontSize,
      halign: 'center' as const,
      valign: 'middle' as const,
      lineColor: PDF_THEME.redBorder,
      lineWidth: 0.21,
      cellPadding: { top: vPad, bottom: vPad, left: hPad, right: hPad },
    },
    styles: {
      font: 'times',
      overflow: 'linebreak' as const,
      textColor: PDF_THEME.textDark,
      lineColor: PDF_THEME.redBorder,
      lineWidth: 0.21,
    },
  };
}

function drawKopSurat(
  doc: jsPDF,
  school: SchoolProfile | null,
  reportTitle: string,
  subtitle: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = PDF_MARGIN_X;
  const contentWidth = pageWidth - marginX * 2;
  const isWide = pageWidth >= 260;

  // Exact vector Kop Surat layout extracted from Profil_Sekolah_A4_86130973.pdf
  const logoDataUrl = resolveLogoDataUrl(school);
  const baseLogoSize = 32.6;
  const baseLogoGap = 4.2;

  const line1 = 'MAJELIS PENDIDIKAN DASAR  MENENGAH';
  const line2 = 'DAN PENDIDIKAN NON FORMAL';
  const line3 = 'PIMPINAN CABANG MUHAMMADIYAH WONOSOBO';
  const line4 = 'SD MBF AL ADZKIYA';
  const line5 = 'Jl. Pasukan Ronggolawe, Pagerkukuh, Wonosobo 56311';
  const contactPrefix = 'Telepon/ WA :  0851 9466 8668, email : ';
  const contactEmail = 'sdmbfaladzkiya@gmail.com';
  const contactSuffix = ', web : www.mbfaladzkiya.sch.id';

  // Measure ALL 6 lines at their true font & size so logo & text NEVER collide or clip margins
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  const baseWPrefix = doc.getTextWidth(contactPrefix);
  const baseWEmail = doc.getTextWidth(contactEmail);
  const baseWSuffix = doc.getTextWidth(contactSuffix);
  const baseContactW = baseWPrefix + baseWEmail + baseWSuffix;
  const baseW5 = doc.getTextWidth(line5);

  doc.setFont('times', 'normal');
  doc.setFontSize(12);
  const baseW1 = doc.getTextWidth(line1);
  const baseW2 = doc.getTextWidth(line2);
  const baseW3 = doc.getTextWidth(line3);

  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  const baseW4 = doc.getTextWidth(line4);

  const rawMaxTextW = Math.max(baseW1, baseW2, baseW3, baseW4, baseW5, baseContactW);
  const rawCombinedW = baseLogoSize + baseLogoGap + rawMaxTextW;
  const fitScale = rawCombinedW > contentWidth - 1 ? (contentWidth - 1) / rawCombinedW : 1;

  const logoSize = baseLogoSize * fitScale;
  const logoGap = baseLogoGap * fitScale;
  const maxHeaderTextW = rawMaxTextW * fitScale;
  const combinedW = logoSize + logoGap + maxHeaderTextW;

  const font12 = 12 * fitScale;
  const font16 = 16 * fitScale;
  const font9 = 9 * fitScale;

  // Center the combined [Logo + Text Block] strictly within [marginX, pageWidth - marginX]
  const centeredStartX = (pageWidth - combinedW) / 2;
  const maxAllowedStartX = pageWidth - marginX - combinedW;
  const logoX = Math.max(marginX, Math.min(maxAllowedStartX, centeredStartX));
  const textCenterX = logoX + logoSize + logoGap + maxHeaderTextW / 2;

  const logoY = 8.6 + (baseLogoSize - logoSize) / 2;
  if (logoDataUrl) {
    try {
      const imgType = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoDataUrl, imgType, logoX, logoY, logoSize, logoSize);
    } catch {
      // Skip logo if unreadable
    }
  }

  // Render exact 6-line Times New Roman official Muhammadiyah Wonosobo / SD MBF Al Adzkiya letterhead
  doc.setTextColor(...PDF_THEME.black);
  doc.setFont('times', 'normal');
  doc.setFontSize(font12);
  doc.text(line1, textCenterX, 11.9, { align: 'center' });
  doc.text(line2, textCenterX, 17.5, { align: 'center' });
  doc.text(line3, textCenterX, 23.1, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(font16);
  doc.text(line4, textCenterX, 29.9, { align: 'center' });

  doc.setFont('times', 'normal');
  doc.setFontSize(font9);
  doc.text(line5, textCenterX, 35.1, { align: 'center' });

  // Line 6: Telepon/ WA + blue underlined email + web
  const wPrefix = doc.getTextWidth(contactPrefix);
  const wEmail = doc.getTextWidth(contactEmail);
  const wSuffix = doc.getTextWidth(contactSuffix);
  const contactTotalW = wPrefix + wEmail + wSuffix;

  const line6Y = 39.2;
  const line6StartX = textCenterX - contactTotalW / 2;
  doc.setTextColor(...PDF_THEME.black);
  doc.text(contactPrefix, line6StartX, line6Y);
  doc.setTextColor(...PDF_THEME.linkBlue);
  doc.text(contactEmail, line6StartX + wPrefix, line6Y);
  doc.setDrawColor(...PDF_THEME.linkBlue);
  doc.setLineWidth(0.15);
  doc.line(
    line6StartX + wPrefix,
    line6Y + 0.5,
    line6StartX + wPrefix + wEmail,
    line6Y + 0.5
  );
  doc.setTextColor(...PDF_THEME.black);
  doc.text(contactSuffix, line6StartX + wPrefix + wEmail, line6Y);

  // Official Steel-Navy Double Rule (#1F497D) aligned flush with table margins
  const ruleY1 = 46.1;
  const ruleY2 = 47.3;
  doc.setDrawColor(...PDF_THEME.kopRuleBlue);
  doc.setLineWidth(0.42);
  doc.line(marginX, ruleY1, pageWidth - marginX, ruleY1);
  doc.line(marginX, ruleY2, pageWidth - marginX, ruleY2);

  // Wrapped document title & subtitle in Times New Roman matching Profil_Sekolah_A4_86130973.pdf
  const centerX = pageWidth / 2;
  let titleY = ruleY2 + (isWide ? 10.5 : 14.0);
  doc.setTextColor(...PDF_THEME.textDark);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(
    cleanPdfText(reportTitle).toUpperCase(),
    contentWidth - 6
  ) as string[];
  titleLines.forEach((line) => {
    doc.text(line, centerX, titleY, { align: 'center' });
    titleY += 5.8;
  });

  if (subtitle && subtitle.trim()) {
    titleY += 0.8;
    doc.setFont('times', 'normal');
    doc.setFontSize(isWide ? 10.5 : 11);
    doc.setTextColor(...PDF_THEME.textMuted);
    const subLines = doc.splitTextToSize(cleanPdfText(subtitle), contentWidth - 4) as string[];
    subLines.forEach((line) => {
      doc.text(line, centerX, titleY, { align: 'center' });
      titleY += 5.2;
    });
    return titleY + (isWide ? 3.2 : 4.2);
  }

  return titleY + 3.6;
}

function drawSignatureBlock(
  doc: jsPDF,
  school: SchoolProfile | null,
  startY: number,
  signer?: { roleLabel?: string; nama: string; nbm: string }
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PDF_MARGIN_X * 2;
  const isWide = pageWidth >= 260;
  const isThreeCol = Boolean(signer);
  const fontSize = isThreeCol && !isWide ? 9.8 : 11;
  const lineH = fontSize >= 11 ? 5.2 : 4.6;

  const isDigital = activeSignatureSettings?.mode === 'digital';
  const stamp = activeSignatureSettings?.stamp;
  const stampOnKepsek =
    isDigital && Boolean(stamp?.enabled) && (stamp?.target === 'kepsek' || stamp?.target === 'both');
  const stampOnKurikulum =
    isDigital && Boolean(stamp?.enabled) && (stamp?.target === 'kurikulum' || stamp?.target === 'both');

  interface SigCol {
    x: number;
    prefix?: string;
    role: string;
    alignRoleWithBottom?: boolean;
    name: string;
    nbm: string;
    sigAsset?: SignatureAssetConfig | null;
    drawStamp?: boolean;
  }

  const colCount = isThreeCol ? 3 : 2;
  const colSlotWidth = contentWidth / colCount;

  const cols: SigCol[] = signer
    ? [
        {
          x: PDF_MARGIN_X + colSlotWidth * 0.5,
          role: 'Mengetahui, Kepala Sekolah',
          alignRoleWithBottom: true,
          name: cleanPdfText(school?.kepalaSekolah || '......................................'),
          nbm: cleanPdfText(`NBM. ${school?.nbmKepalaSekolah || '-'}`),
          sigAsset: isDigital ? activeSignatureSettings?.kepsek : null,
          drawStamp: stampOnKepsek,
        },
        {
          x: PDF_MARGIN_X + colSlotWidth * 1.5,
          prefix: 'Memeriksa,',
          role: 'National Curriculum Manager',
          name: cleanPdfText(school?.manajerKurikulum || '......................................'),
          nbm: cleanPdfText(`NBM. ${school?.nbmManajerKurikulum || '-'}`),
          sigAsset: isDigital ? activeSignatureSettings?.kurikulum : null,
          drawStamp: stampOnKurikulum,
        },
        {
          x: PDF_MARGIN_X + colSlotWidth * 2.5,
          prefix: 'Penyusun,',
          role: cleanPdfText(signer.roleLabel || 'Wali Kelas'),
          name: cleanPdfText(signer.nama || '......................................'),
          nbm: cleanPdfText(`NBM. ${signer.nbm || '-'}`),
          sigAsset: isDigital
            ? resolveTeacherSignatureAsset({
                nama: signer.nama,
                nbm: signer.nbm,
                teacherSignatures: activeTeacherSignatures,
                defaultAsset: activeSignatureSettings?.guruDefault,
              })
            : null,
          drawStamp: false,
        },
      ]
    : [
        {
          // Exact 2-column positions extracted from Profil_Sekolah_A4_86130973.pdf
          x: PDF_MARGIN_X + contentWidth * 0.21,
          role: 'Mengetahui, Kepala Sekolah',
          alignRoleWithBottom: true,
          name: cleanPdfText(school?.kepalaSekolah || '......................................'),
          nbm: cleanPdfText(`NBM. ${school?.nbmKepalaSekolah || '-'}`),
          sigAsset: isDigital ? activeSignatureSettings?.kepsek : null,
          drawStamp: stampOnKepsek,
        },
        {
          x: PDF_MARGIN_X + contentWidth * 0.76,
          prefix: 'Menyetujui,',
          role: 'National Curriculum Manager',
          name: cleanPdfText(school?.manajerKurikulum || '......................................'),
          nbm: cleanPdfText(`NBM. ${school?.nbmManajerKurikulum || '-'}`),
          sigAsset: isDigital ? activeSignatureSettings?.kurikulum : null,
          drawStamp: stampOnKurikulum,
        },
      ];

  // Strict per-column horizontal bounds so text NEVER crosses margins or adjacent columns
  const colMaxWidths = cols.map((col, idx) => {
    const distLeft = col.x - PDF_MARGIN_X;
    const distRight = pageWidth - PDF_MARGIN_X - col.x;
    const leftGap = idx > 0 ? col.x - cols[idx - 1].x - 6 : distLeft * 2;
    const rightGap = idx < cols.length - 1 ? cols[idx + 1].x - col.x - 6 : distRight * 2;
    return Math.max(42, Math.min(colSlotWidth - 5, distLeft * 2 - 2, distRight * 2 - 2, leftGap, rightGap));
  });

  doc.setFont('times', 'normal');
  doc.setFontSize(fontSize);

  const dateLineRaw = cleanPdfText(
    school?.tempatTanggalRapor || 'Wonosobo, 19 Desember 2026'
  );
  const rightColMaxW = colMaxWidths[cols.length - 1];
  const dateLines = wrapTextLinesSafely(doc, [dateLineRaw], rightColMaxW);
  const roleWrapped = cols.map((c, i) => wrapTextLinesSafely(doc, [c.role], colMaxWidths[i]));
  const nbmWrapped = cols.map((c, i) => wrapTextLinesSafely(doc, [c.nbm], colMaxWidths[i]));
  doc.setFont('times', 'bold');
  const nameWrapped = cols.map((c, i) => wrapTextLinesSafely(doc, [c.name], colMaxWidths[i]));

  const maxRoleLines = Math.max(...roleWrapped.map((l) => l.length), 1);
  const maxNameLines = Math.max(...nameWrapped.map((l) => l.length), 1);
  const maxNbmLines = Math.max(...nbmWrapped.map((l) => l.length), 1);

  const dateToPrefixGap = 2.2;
  const sigGapMm = isThreeCol ? 25.0 : 28.0;
  const nbmGapMm = 1.2;

  const totalBlockH =
    dateLines.length * lineH +
    dateToPrefixGap +
    lineH + // prefix row ("Menyetujui,")
    maxRoleLines * lineH +
    sigGapMm +
    maxNameLines * lineH +
    nbmGapMm +
    maxNbmLines * lineH +
    4.0;

  let y = startY + 9.5;
  if (y + totalBlockH > pageHeight - PDF_MARGIN_BOTTOM) {
    doc.addPage();
    y = PDF_MARGIN_TOP + 8;
  }

  const prefixY = y + dateLines.length * lineH + dateToPrefixGap;
  const roleStartY = prefixY + lineH;
  const roleBottomY = roleStartY + (maxRoleLines - 1) * lineH;
  const nameStartY = roleBottomY + sigGapMm;

  // Clear vertical band strictly between role descenders and signer name ascenders
  const clearTopY = roleBottomY + 2.0;
  const clearBottomY = nameStartY - 4.0;
  const clearH = Math.max(13, clearBottomY - clearTopY);
  const sigCenterY = (clearTopY + clearBottomY) / 2;

  // Pass 1: Draw semi-transparent school stamp FIRST (behind text so typography stays crisp)
  cols.forEach((col, i) => {
    if (col.drawStamp) {
      const maxStampSize = Math.min(colMaxWidths[i] - 4, clearH + 7, isThreeCol ? 28 : 32);
      drawStampImageInPdf(doc, stamp, col.x, sigCenterY, maxStampSize);
    }
  });

  // Pass 2: Draw date, role labels, digital signatures, names, and wrapped NBMs
  doc.setFont('times', 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(...PDF_THEME.textDark);

  const rightColX = cols[cols.length - 1].x;
  dateLines.forEach((line, idx) => {
    doc.text(line, rightColX, y + idx * lineH, { align: 'center' });
  });

  cols.forEach((col, i) => {
    doc.setFont('times', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...PDF_THEME.textDark);

    if (col.prefix) {
      doc.text(col.prefix, col.x, prefixY, { align: 'center' });
    }

    const colRoleLines = roleWrapped[i];
    const colRoleY = col.alignRoleWithBottom
      ? roleBottomY - (colRoleLines.length - 1) * lineH
      : roleStartY;
    colRoleLines.forEach((line, li) => {
      doc.text(line, col.x, colRoleY + li * lineH, { align: 'center' });
    });

    if (col.sigAsset) {
      drawSignatureImageInPdf(
        doc,
        col.sigAsset,
        col.x,
        sigCenterY,
        colMaxWidths[i] - 4,
        clearH - 1.5
      );
    }

    doc.setFont('times', 'bold');
    doc.setFontSize(fontSize);
    nameWrapped[i].forEach((line, li) => {
      doc.text(line, col.x, nameStartY + li * lineH, { align: 'center' });
    });

    const nbmStartY = nameStartY + nameWrapped[i].length * lineH + nbmGapMm;
    doc.setFont('times', 'normal');
    doc.setFontSize(fontSize);
    nbmWrapped[i].forEach((line, li) => {
      doc.text(line, col.x, nbmStartY + li * lineH, { align: 'center' });
    });
  });
}

function addPageFooters(doc: jsPDF, paperSize: PaperSize): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(210, 220, 232);
    doc.setLineWidth(0.2);
    doc.line(PDF_MARGIN_X, pageHeight - 12.5, pageWidth - PDF_MARGIN_X, pageHeight - 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...PDF_THEME.footerGray);
    doc.text(
      `IAS (Integrated Assessment System) • Format Kertas ${paperSize}`,
      PDF_MARGIN_X,
      pageHeight - 7.5
    );
    doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - PDF_MARGIN_X, pageHeight - 7.5, {
      align: 'right',
    });
  }
}

export function generatePdfReport(options: PdfGenerationOptions): void {
  const {
    reportType,
    paperSize,
    orientation,
    schoolProfile,
    rombels,
    subjects,
    students,
    assessments,
    itemAssessments = [],
    gradeProcessings = [],
    competencyMappings = [],
    finalGradeOptions = {
      scoreSource: 'auto_nilai_jadi',
      formulaMode: 'kumulatif_langsung',
      roundToInteger: true,
    },
    curriculumOptions,
    curriculumScope = 'rombel',
    selectedRombelId,
    selectedSubjectId,
    guruMapel,
  } = options;

  if (reportType === 'target_daya_serap') {
    const resolvedCurOpts: CurriculumAnalyticsOptions = curriculumOptions || {
      targetBasis: 'tp',
      dayaSerapBasis: 'nilai_rata',
      finalGradeOptions,
      semesterFilter: schoolProfile?.semester || 'Gasal',
    };
    if (curriculumScope === 'sekolah') {
      const schoolReport = computeSchoolCurriculumReport({
        rombels,
        subjects,
        students,
        competencyMappings,
        itemAssessments,
        gradeProcessings,
        options: resolvedCurOpts,
      });
      generateSchoolCurriculumTargetPdf({
        schoolProfile,
        report: schoolReport,
        paperSize,
        orientation,
      });
    } else {
      const rombelObj = rombels.find((r) => r.id === selectedRombelId) || rombels[0] || null;
      const rombelReport = computeRombelCurriculumReport({
        rombel: rombelObj,
        subjects,
        students,
        competencyMappings,
        itemAssessments,
        gradeProcessings,
        options: resolvedCurOpts,
      });
      generateRombelCurriculumTargetPdf({
        schoolProfile,
        report: rombelReport,
        paperSize,
        orientation,
      });
    }
    return;
  }

  if (reportType === 'nilai_akhir_mapel') {
    const rombelObj = rombels.find((r) => r.id === selectedRombelId) || rombels[0] || null;
    const subjectObj = subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;
    const report = computeSubjectFinalGrades({
      rombel: rombelObj,
      subject: subjectObj,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      options: finalGradeOptions,
    });
    const resolvedGm =
      guruMapel && guruMapel.nama.trim()
        ? { nama: guruMapel.nama.trim(), nbm: guruMapel.nbm.trim() }
        : resolveGuruMapel({
            subject: subjectObj,
            rombelId: rombelObj?.id,
            fallbackRombel: rombelObj,
          });
    generateFinalGradeSubjectPdf({
      schoolProfile,
      report,
      paperSize,
      orientation,
      guruMapel: resolvedGm,
    });
    return;
  }

  if (reportType === 'capaian_tp_siswa') {
    const rombelObj = rombels.find((r) => r.id === selectedRombelId) || rombels[0] || null;
    const subjectObj = subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;
    const report = computeSubjectFinalGrades({
      rombel: rombelObj,
      subject: subjectObj,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      options: finalGradeOptions,
    });
    const matchedProc = gradeProcessings.find(
      (g) => g.rombelId === rombelObj?.id && g.subjectId === subjectObj?.id && g.guruMapelNama
    );
    const matchedItem = itemAssessments.find(
      (i) => i.rombelId === rombelObj?.id && i.subjectId === subjectObj?.id && i.guruMapelNama
    );
    const matchedMap = competencyMappings.find(
      (m) => m.rombelId === rombelObj?.id && m.subjectId === subjectObj?.id && m.guruMapelNama
    );
    const resolvedGm =
      guruMapel && guruMapel.nama.trim()
        ? { nama: guruMapel.nama.trim(), nbm: guruMapel.nbm.trim() }
        : resolveGuruMapel({
            record: matchedProc || matchedItem || matchedMap,
            subject: subjectObj,
            rombelId: rombelObj?.id,
            fallbackRombel: rombelObj,
          });
    generateStudentTpScoresPdf({
      schoolProfile,
      report,
      paperSize,
      orientation,
      guruMapel: resolvedGm,
    });
    return;
  }

  if (reportType === 'leger_akhir_kelas') {
    const rombelObj = rombels.find((r) => r.id === selectedRombelId) || rombels[0] || null;
    const ledger = computeClassFinalLedger({
      rombel: rombelObj,
      subjects,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      options: finalGradeOptions,
    });
    generateClassFinalLedgerPdf({
      schoolProfile,
      ledger,
      paperSize,
      orientation,
    });
    return;
  }

  if (reportType === 'tp_tertinggi_terendah') {
    const rombelObj = rombels.find((r) => r.id === selectedRombelId) || rombels[0] || null;
    const ledger = computeClassFinalLedger({
      rombel: rombelObj,
      subjects,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      options: finalGradeOptions,
    });
    generateTpExtremesPerSubjectPdf({
      schoolProfile,
      ledger,
      paperSize,
      orientation,
    });
    return;
  }

  const doc = createPdfDoc(paperSize, orientation);

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  let fileName = `Laporan_${reportType}_${paperSize}.pdf`;

  if (reportType === 'biodata_siswa') {
    const rombelObj = rombels.find((r) => r.id === selectedRombelId);
    const filtered = selectedRombelId
      ? students.filter((s) => s.rombelId === selectedRombelId)
      : students;
    const sorted = [...filtered].sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));

    const startY = drawKopSurat(
      doc,
      schoolProfile,
      'Daftar Biodata Peserta Didik',
      rombelObj
        ? `Rombel: ${rombelObj.namaRombel} (Kelas ${rombelObj.tingkat} / Fase ${rombelObj.fase})  •  Wali Kelas: ${rombelObj.waliKelasNama}`
        : `Seluruh Peserta Didik (${sorted.length} Siswa)`
    );

    if (isWide) {
      renderBalancedTable(doc, {
        ...getPrimaryTableStyles(7.4, 1.7),
        startY,
        margin: tableMargin,
        tableWidth: contentWidth,
        colSpecs: [
          { fixed: 9, halign: 'center', fontStyle: 'bold' }, // No
          { weight: 1.5, min: 24, max: 32, halign: 'center' }, // NIS/NISN
          { weight: 2.3, min: 36, halign: 'left', fontStyle: 'bold' }, // Nama
          { fixed: 9.5, halign: 'center' }, // JK
          { weight: 1.7, min: 28, halign: 'left' }, // TTL
          { weight: 0.9, min: 15, max: 20, halign: 'center' }, // Agama
          { weight: 1.0, min: 16, max: 22, halign: 'center' }, // Rombel
          { weight: 1.9, min: 30, halign: 'left' }, // Ortu
          { weight: 1.3, min: 22, max: 28, halign: 'center' }, // Telp
          { weight: 2.4, min: 38, halign: 'left' }, // Alamat
        ],
        head: [[
          'No',
          'NIS / NISN',
          'Nama Peserta Didik',
          'JK',
          'Tempat, Tgl Lahir',
          'Agama',
          'Rombel',
          'Orang Tua (Ayah / Ibu)',
          'No. Telp',
          'Alamat',
        ]],
        body: cleanTableRows(
          sorted.length > 0
            ? sorted.map((s, idx) => [
                idx + 1,
                `${s.nis || '-'}\n${s.nisn || '-'}`,
                s.namaLengkap,
                s.jenisKelamin,
                `${s.tempatLahir || '-'}, ${s.tanggalLahir || '-'}`,
                s.agama || '-',
                s.rombelNama || `Kls ${s.tingkat}`,
                `${s.namaAyah || '-'} / ${s.namaIbu || '-'}`,
                s.noTelp || '-',
                s.alamatSiswa || '-',
              ])
            : [['-', '-', 'Belum ada data peserta didik.', '-', '-', '-', '-', '-', '-', '-']]
        ),
      });
    } else {
      // Portrait A4/F4: combine JK/Agama and Orang Tua/Telp into 8 roomy columns with zero crowding
      renderBalancedTable(doc, {
        ...getPrimaryTableStyles(6.8, 1.3),
        startY,
        margin: tableMargin,
        tableWidth: contentWidth,
        colSpecs: [
          { fixed: 8, halign: 'center', fontStyle: 'bold' }, // No
          { weight: 1.35, min: 20, max: 26, halign: 'center' }, // NIS/NISN
          { weight: 2.1, min: 28, halign: 'left', fontStyle: 'bold' }, // Nama
          { weight: 0.95, min: 15, max: 20, halign: 'center' }, // JK/Agama
          { weight: 0.9, min: 14, max: 19, halign: 'center' }, // Rombel
          { weight: 1.6, min: 23, halign: 'left' }, // TTL
          { weight: 1.9, min: 27, halign: 'left' }, // Orang Tua & Telp
          { weight: 2.2, min: 30, halign: 'left' }, // Alamat
        ],
        head: [[
          'No',
          'NIS / NISN',
          'Nama Peserta Didik',
          'JK /\nAgama',
          'Rombel',
          'Tempat, Tgl Lahir',
          'Orang Tua & No. Telp',
          'Alamat',
        ]],
        body: cleanTableRows(
          sorted.length > 0
            ? sorted.map((s, idx) => [
                idx + 1,
                `${s.nis || '-'}\n${s.nisn || '-'}`,
                s.namaLengkap,
                `${s.jenisKelamin}\n${s.agama || '-'}`,
                s.rombelNama || `Kls ${s.tingkat}`,
                `${s.tempatLahir || '-'},\n${s.tanggalLahir || '-'}`,
                `${s.namaAyah || '-'} / ${s.namaIbu || '-'}${s.noTelp ? `\nTelp: ${s.noTelp}` : ''}`,
                s.alamatSiswa || '-',
              ])
            : [['-', '-', 'Belum ada data peserta didik.', '-', '-', '-', '-', '-']]
        ),
      });
    }

    const finalY = getLastTableY(doc, startY + 20);
    drawSignatureBlock(
      doc,
      schoolProfile,
      finalY,
      rombelObj
        ? { roleLabel: 'Wali Kelas', nama: rombelObj.waliKelasNama, nbm: rombelObj.waliKelasNbm }
        : undefined
    );
    fileName = `Biodata_Siswa_${rombelObj ? rombelObj.namaRombel.replace(/\s+/g, '_') : 'Semua'}_${paperSize}.pdf`;
  } else if (reportType === 'matriks_kktp') {
    const startY = drawKopSurat(
      doc,
      schoolProfile,
      'Matriks Mata Pelajaran, Guru Pengampu & KKTP Kurikulum Merdeka',
      `Kriteria Ketercapaian Tujuan Pembelajaran Dinamis Jenjang Kelas 1 – 6`
    );

    const sortedSubjects = [...subjects].sort((a, b) => a.urutan - b.urutan);
    const kktpFont = isWide ? 7.8 : 6.8;
    const klsColW = isWide ? 14.5 : 11.5;
    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(kktpFont, isWide ? 1.8 : 1.0),
      startY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: isWide ? 9.5 : 8, halign: 'center', fontStyle: 'bold' }, // No
        { fixed: isWide ? 18 : 15, halign: 'center', fontStyle: 'bold' }, // Kode
        { weight: 2.5, min: 28, halign: 'left', fontStyle: 'bold' }, // Mata Pelajaran
        { weight: 1.35, min: 17, max: 38, halign: 'left' }, // Kelompok
        { weight: 2.1, min: 25, halign: 'left' }, // Guru Mapel
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
      ],
      head: [['No', 'Kode', 'Mata Pelajaran', 'Kelompok', 'Guru Mapel', 'Kls 1', 'Kls 2', 'Kls 3', 'Kls 4', 'Kls 5', 'Kls 6']],
      body: cleanTableRows(
        sortedSubjects.map((m, idx) => [
          idx + 1,
          m.kodeMapel,
          m.namaMapel,
          m.kelompok,
          m.guruMapelNama ? `${m.guruMapelNama}${m.guruMapelNbm ? `\nNBM. ${m.guruMapelNbm}` : ''}` : '-',
          m.aktifPerJenjang.k1 ? m.kktpPerJenjang.k1 : '-',
          m.aktifPerJenjang.k2 ? m.kktpPerJenjang.k2 : '-',
          m.aktifPerJenjang.k3 ? m.kktpPerJenjang.k3 : '-',
          m.aktifPerJenjang.k4 ? m.kktpPerJenjang.k4 : '-',
          m.aktifPerJenjang.k5 ? m.kktpPerJenjang.k5 : '-',
          m.aktifPerJenjang.k6 ? m.kktpPerJenjang.k6 : '-',
        ])
      ),
    });

    const finalY = getLastTableY(doc, startY + 20);
    drawSignatureBlock(doc, schoolProfile, finalY);
    fileName = `Matriks_KKTP_Kelas_1-6_${paperSize}.pdf`;
  } else if (reportType === 'daftar_rombel') {
    const startY = drawKopSurat(
      doc,
      schoolProfile,
      'Daftar Kelas, Rombongan Belajar & Wali Kelas',
      `Rekapitulasi Jumlah Peserta Didik per Rombongan Belajar`
    );

    const sortedRombels = [...rombels].sort(
      (a, b) => a.tingkat - b.tingkat || a.namaRombel.localeCompare(b.namaRombel)
    );
    const rombelFont = isWide ? 8.0 : 7.1;
    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(rombelFont, isWide ? 2.0 : 1.2),
      startY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: isWide ? 10 : 8.5, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 1.5, min: 20, halign: 'left', fontStyle: 'bold' }, // Nama Rombel
        { weight: 1.0, min: 15, max: 24, halign: 'center' }, // Tingkat
        { weight: 0.9, min: 14, max: 22, halign: 'center' }, // Fase
        { weight: 1.1, min: 16, max: 28, halign: 'center' }, // Ruang
        { weight: 2.3, min: 28, halign: 'left' }, // Wali Kelas
        { weight: 1.3, min: 19, max: 30, halign: 'center' }, // NBM
        { fixed: isWide ? 12 : 10, halign: 'center' }, // L
        { fixed: isWide ? 12 : 10, halign: 'center' }, // P
        { weight: 1.15, min: 19, max: 28, halign: 'center', fontStyle: 'bold' }, // Total / Kap.
      ],
      head: [['No', 'Nama Rombel', 'Tingkat', 'Fase', 'Ruang', 'Wali Kelas', 'NBM', 'L', 'P', isWide ? 'Total / Kap.' : 'Total /\nKap.']],
      body: cleanTableRows(
        sortedRombels.map((r, idx) => {
          const list = students.filter((s) => s.rombelId === r.id);
          const lCount = list.filter((s) => s.jenisKelamin === 'L').length;
          const pCount = list.filter((s) => s.jenisKelamin === 'P').length;
          return [
            idx + 1,
            r.namaRombel,
            `Kelas ${r.tingkat}`,
            `Fase ${r.fase}`,
            r.ruang || '-',
            r.waliKelasNama || '-',
            r.waliKelasNbm || '-',
            lCount,
            pCount,
            `${list.length} / ${r.kapasitas}`,
          ];
        })
      ),
    });

    const finalY = getLastTableY(doc, startY + 20);
    drawSignatureBlock(doc, schoolProfile, finalY);
    fileName = `Daftar_Rombel_WaliKelas_${paperSize}.pdf`;
  } else if (reportType === 'leger_analisis') {
    const rombelObj = rombels.find((r) => r.id === selectedRombelId) || rombels[0] || null;
    const subjectObj = subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;

    const subjectReport = computeSubjectFinalGrades({
      rombel: rombelObj,
      subject: subjectObj,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      options: finalGradeOptions,
    });

    const subjectKktp =
      rombelObj && subjectObj
        ? Number(subjectObj.kktpPerJenjang?.[getKktpKey(rombelObj.tingkat)]) ||
          subjectReport.kktp ||
          75
        : subjectReport.kktp || 75;

    const rombelStudents = rombelObj
      ? students
          .filter((s) => s.rombelId === rombelObj.id)
          .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap))
      : [];

    const matchedProc = gradeProcessings.find(
      (g) => g.rombelId === rombelObj?.id && g.subjectId === subjectObj?.id && g.guruMapelNama
    );
    const matchedItem = itemAssessments.find(
      (i) => i.rombelId === rombelObj?.id && i.subjectId === subjectObj?.id && i.guruMapelNama
    );
    const matchedMap = competencyMappings.find(
      (m) => m.rombelId === rombelObj?.id && m.subjectId === subjectObj?.id && m.guruMapelNama
    );

    const resolvedGm =
      guruMapel && guruMapel.nama.trim()
        ? { nama: guruMapel.nama.trim(), nbm: guruMapel.nbm.trim() }
        : resolveGuruMapel({
            record: matchedProc || matchedItem || matchedMap,
            subject: subjectObj,
            rombelId: rombelObj?.id,
            fallbackRombel: rombelObj,
          });

    const startY = drawKopSurat(
      doc,
      schoolProfile,
      'Leger Nilai & Analisis Ketercapaian KKTP',
      rombelObj && subjectObj
        ? `Rombel: ${rombelObj.namaRombel} (Kelas ${rombelObj.tingkat} / Fase ${rombelObj.fase})  •  Mapel: ${subjectObj.namaMapel}${
            resolvedGm.nama ? `  •  Guru Mapel: ${resolvedGm.nama}` : ''
          }  •  KKTP ${subjectKktp}`
        : 'Rekapitulasi Penilaian Kurikulum Merdeka'
    );

    const legacyGraded = rombelStudents
      .map((st) => assessments.find((x) => x.studentId === st.id && x.subjectId === subjectObj?.id))
      .filter((x): x is Assessment => Boolean(x));

    // Prioritize live SLM + ASAS + Remedial/Katrol data; fall back to legacy assessments only when live data is absent and legacy data exists
    const useLiveSlmAsas = subjectReport.hasAnyData || legacyGraded.length === 0;

    let gradedCount = 0;
    let totalSiswa = rombelStudents.length;
    let avg = '0.0';
    let maxVal: number | string = 0;
    let minVal: number | string = 0;
    let tercapai = 0;
    let bimbingan = 0;
    let belum = 0;
    let pctTercapai = '0.0';

    if (useLiveSlmAsas) {
      const slmNums = subjectReport.slmNumbers;
      const maxDetailedSlm = isWide ? 10 : 5;
      const showDetailedSlm = slmNums.length > 0 && slmNums.length <= maxDetailedSlm;
      const totalCols = 3 + (showDetailedSlm ? slmNums.length : 0) + 5;

      const legerFont = showDetailedSlm
        ? slmNums.length >= 8
          ? isWide
            ? 6.9
            : 6.2
          : slmNums.length >= 5
            ? isWide
              ? 7.3
              : 6.4
            : isWide
              ? 7.8
              : 6.9
        : isWide
          ? 8.2
          : 7.4;

      const slmColW =
        slmNums.length >= 8
          ? isWide
            ? 12.2
            : 9.8
          : slmNums.length >= 5
            ? isWide
              ? 13.8
              : 10.6
            : isWide
              ? 15.5
              : 12.0;

      const colSpecs: PdfColSpec[] = [
        { fixed: isWide ? 9 : 7.5, halign: 'center', fontStyle: 'bold' }, // No
        { fixed: isWide ? 21 : 15.5, halign: 'center' }, // NIS
        { weight: 2.5, min: isWide ? 42 : 28, halign: 'left' }, // Nama
        ...(showDetailedSlm
          ? slmNums.map(
              (): PdfColSpec => ({
                fixed: slmColW,
                halign: 'center',
              })
            )
          : []),
        { fixed: isWide ? 16 : 12.5, halign: 'center' }, // Rata SLM
        { fixed: isWide ? 14.5 : 11.5, halign: 'center' }, // ASAS
        { fixed: isWide ? 14 : 11.5, halign: 'center', fontStyle: 'bold' }, // NA
        { fixed: isWide ? 14 : 11.5, halign: 'center' }, // KKTP
        { weight: 1.5, min: isWide ? 34 : 25, max: 52, halign: 'left', fontStyle: 'bold' }, // Status
      ];

      const headRow = [
        'No',
        'NIS',
        'Nama Peserta Didik',
        ...(showDetailedSlm ? slmNums.map((n) => `LM ${n}`) : []),
        isWide ? 'Rata SLM' : 'Rata\nSLM',
        'ASAS',
        'NA',
        'KKTP',
        'Status Ketercapaian',
      ];

      const liveRows = subjectReport.rows.map((r, idx) => [
        idx + 1,
        r.nis || '-',
        r.namaLengkap,
        ...(showDetailedSlm
          ? slmNums.map((n) => {
              const sc = r.slmScores[n]?.score;
              return sc !== null && sc !== undefined ? sc : '-';
            })
          : []),
        r.rataSlm !== null ? r.rataSlm : '-',
        r.asas.score !== null ? r.asas.score : '-',
        r.nilaiAkhir !== null ? r.nilaiAkhir : '-',
        r.kktp || subjectKktp,
        r.status,
      ]);

      renderBalancedTable(doc, {
        ...getPrimaryTableStyles(legerFont, isWide ? 1.5 : 1.0),
        startY,
        margin: tableMargin,
        tableWidth: contentWidth,
        colSpecs,
        head: [headRow],
        body: cleanTableRows(
          liveRows.length > 0
            ? liveRows
            : [
                [
                  '-',
                  '-',
                  'Belum ada data peserta didik pada rombel ini.',
                  ...Array(Math.max(0, totalCols - 3)).fill('-'),
                ],
              ]
        ),
      });

      totalSiswa = subjectReport.summary.totalSiswa || rombelStudents.length;
      gradedCount = subjectReport.summary.siswaDinilai;
      avg = gradedCount > 0 ? subjectReport.summary.rataRataKelas.toFixed(1) : '0.0';
      maxVal = gradedCount > 0 ? subjectReport.summary.nilaiTertinggi : 0;
      minVal = gradedCount > 0 ? subjectReport.summary.nilaiTerendah : 0;
      tercapai = subjectReport.summary.tercapai;
      bimbingan = subjectReport.summary.perluBimbingan;
      belum = subjectReport.summary.belumTercapai;
      pctTercapai = gradedCount > 0 ? subjectReport.summary.persenKetuntasan.toFixed(1) : '0.0';
    } else {
      const rows = rombelStudents.map((st, idx) => {
        const a = assessments.find((x) => x.studentId === st.id && x.subjectId === subjectObj?.id);
        return [
          idx + 1,
          st.nis || '-',
          st.namaLengkap,
          a ? a.tp1 : '-',
          a ? a.tp2 : '-',
          a ? a.tp3 : '-',
          a ? a.tp4 : '-',
          a ? a.sts : '-',
          a ? a.sas : '-',
          a ? a.nilaiAkhir : '-',
          a ? a.kktpAcuan : subjectKktp,
          a ? a.statusKetercapaian : 'Belum Dinilai',
        ];
      });

      const legerFont = isWide ? 7.8 : 6.8;
      const scoreW = isWide ? 14.5 : 10.5;
      renderBalancedTable(doc, {
        ...getPrimaryTableStyles(legerFont, isWide ? 1.8 : 1.0),
        startY,
        margin: tableMargin,
        tableWidth: contentWidth,
        colSpecs: [
          { fixed: isWide ? 9.5 : 8, halign: 'center', fontStyle: 'bold' }, // No
          { fixed: isWide ? 22 : 16.5, halign: 'center' }, // NIS
          { weight: 2.6, min: isWide ? 45 : 28, halign: 'left' }, // Nama
          { fixed: scoreW, halign: 'center' }, // TP1
          { fixed: scoreW, halign: 'center' }, // TP2
          { fixed: scoreW, halign: 'center' }, // TP3
          { fixed: scoreW, halign: 'center' }, // TP4
          { fixed: scoreW, halign: 'center' }, // STS
          { fixed: scoreW, halign: 'center' }, // SAS
          { fixed: isWide ? 15 : 11, halign: 'center', fontStyle: 'bold' }, // NA
          { fixed: isWide ? 15.5 : 12.5, halign: 'center' }, // KKTP
          { weight: 1.7, min: isWide ? 36 : 25, max: 56, halign: 'left', fontStyle: 'bold' }, // Status
        ],
        head: [[
          'No',
          'NIS',
          'Nama Peserta Didik',
          'TP1',
          'TP2',
          'TP3',
          'TP4',
          'STS',
          'SAS',
          'NA',
          'KKTP',
          'Status Ketercapaian',
        ]],
        body: cleanTableRows(
          rows.length > 0
            ? rows
            : [['-', '-', 'Belum ada data peserta didik pada rombel ini.', '-', '-', '-', '-', '-', '-', '-', '-', '-']]
        ),
      });

      gradedCount = legacyGraded.length;
      avg =
        legacyGraded.length > 0
          ? (legacyGraded.reduce((acc, g) => acc + g.nilaiAkhir, 0) / legacyGraded.length).toFixed(1)
          : '0.0';
      maxVal = legacyGraded.length > 0 ? Math.max(...legacyGraded.map((g) => g.nilaiAkhir)) : 0;
      minVal = legacyGraded.length > 0 ? Math.min(...legacyGraded.map((g) => g.nilaiAkhir)) : 0;
      tercapai = legacyGraded.filter((g) => g.statusKetercapaian === 'Tercapai').length;
      bimbingan = legacyGraded.filter((g) => g.statusKetercapaian === 'Perlu Bimbingan').length;
      belum = legacyGraded.filter((g) => g.statusKetercapaian === 'Belum Tercapai').length;
      pctTercapai = legacyGraded.length > 0 ? ((tercapai / legacyGraded.length) * 100).toFixed(1) : '0.0';
    }

    const afterTableY = ensureSpace(doc, getLastTableY(doc, startY + 20) + 6.5, 24);
    const sumFont = isWide ? 7.8 : 6.8;

    renderBalancedTable(doc, {
      ...getSummaryRedTableStyles(sumFont, isWide ? 1.8 : 1.1),
      startY: afterTableY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { weight: 2.3, min: 34, halign: 'left', fillColor: PDF_THEME.white },
        { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.redSoftBg },
        { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.white },
        { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.redSoftBg },
        { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.white },
        { weight: 1.15, min: 18, halign: 'center', fillColor: PDF_THEME.redSoftBg },
        { weight: 1.15, min: 18, halign: 'center', fillColor: PDF_THEME.white },
        { weight: 1.05, min: 16, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      ],
      head: [[
        'Ringkasan Analisis Hasil Belajar',
        isWide ? 'Rata-rata' : 'Rata-\nrata',
        'Tertinggi',
        'Terendah',
        'Tercapai',
        isWide ? 'Perlu Bimbingan' : 'Perlu\nBimbingan',
        isWide ? 'Belum Tercapai' : 'Belum\nTercapai',
        isWide ? '% Tuntas' : '%\nTuntas',
      ]],
      body: cleanTableRows([[
        `${gradedCount} dari ${totalSiswa} siswa dinilai`,
        avg,
        maxVal,
        minVal,
        tercapai,
        bimbingan,
        belum,
        `${pctTercapai}%`,
      ]]),
    });

    const noteY = getLastTableY(doc, afterTableY + 18) + 4.5;
    const afterNoteY = drawNoteLines(
      doc,
      [
        {
          text: useLiveSlmAsas
            ? `Keterangan: KKTP = ${subjectKktp} (Tercapai >= ${subjectKktp}, Perlu Bimbingan ${Math.max(0, subjectKktp - 10)}-${subjectKktp - 1}, Belum Tercapai < ${Math.max(0, subjectKktp - 10)}). Formula: ${subjectReport.formulaLabel} | Sumber: ${subjectReport.sourceModeLabel}.`
            : `Keterangan: KKTP = ${subjectKktp} (Tercapai >= ${subjectKktp}, Perlu Bimbingan ${Math.max(0, subjectKktp - 10)}-${subjectKktp - 1}, Belum Tercapai < ${Math.max(0, subjectKktp - 10)}).`,
          italic: true,
          fontSize: 7.8,
        },
      ],
      noteY
    );

    drawSignatureBlock(doc, schoolProfile, afterNoteY, {
      roleLabel: 'Guru Mata Pelajaran',
      nama: resolvedGm.nama,
      nbm: resolvedGm.nbm,
    });
    const safeRombelName = (rombelObj?.namaRombel || 'Kelas').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safeSubjectCode = (subjectObj?.kodeMapel || 'Mapel').replace(/[^a-zA-Z0-9_-]+/g, '_');
    fileName = `Leger_Analisis_${safeRombelName}_${safeSubjectCode}_${paperSize}.pdf`;
  } else {
    // profil_sekolah
    const startY = drawKopSurat(
      doc,
      schoolProfile,
      'Laporan Profil Sekolah & Ringkasan Akademik',
      `Data Induk Satuan Pendidikan Kurikulum Merdeka`
    );

    const addressFull = [
      schoolProfile?.alamatLengkap,
      schoolProfile?.kelurahan ? `Kel. ${schoolProfile.kelurahan}` : '',
      schoolProfile?.kecamatan ? `Kec. ${schoolProfile.kecamatan}` : '',
      schoolProfile?.kabupatenKota,
    ]
      .filter(Boolean)
      .join(', ');

    const rows = [
      ['Nama Satuan Pendidikan', schoolProfile?.namaSekolah || '-'],
      ['NPSN / NSS', `${schoolProfile?.npsn || '-'} / ${schoolProfile?.nss || '-'}`],
      ['Alamat Lengkap', addressFull || '-'],
      ['Provinsi / Kode Pos', `${schoolProfile?.provinsi || '-'} / ${schoolProfile?.kodePos || '-'}`],
      [
        'Telepon / Email / Website',
        [schoolProfile?.telepon || '-', schoolProfile?.emailSekolah || '-', schoolProfile?.website || '-'].join('  •  '),
      ],
      [
        'Kepala Sekolah & NBM',
        `${schoolProfile?.kepalaSekolah || '-'} (NBM. ${schoolProfile?.nbmKepalaSekolah || '-'})`,
      ],
      [
        'Manajer Kurikulum & NBM',
        `${schoolProfile?.manajerKurikulum || '-'} (NBM. ${schoolProfile?.nbmManajerKurikulum || '-'})`,
      ],
      [
        'Tahun Pelajaran & Semester',
        `${schoolProfile?.tahunPelajaran || '-'} — Semester ${schoolProfile?.semester || 'Gasal'}`,
      ],
      ['Total Rombongan Belajar', `${rombels.length} Rombel`],
      ['Total Mata Pelajaran', `${subjects.length} Mata Pelajaran`],
      [
        'Total Peserta Didik',
        `${students.length} Siswa (L: ${students.filter((s) => s.jenisKelamin === 'L').length}, P: ${students.filter((s) => s.jenisKelamin === 'P').length})`,
      ],
      ['Total Rekap Penilaian Tercatat', `${assessments.length} Entri Nilai`],
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(10, 2.5, 7.3),
      startY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: isWide ? 72 : 58, fontStyle: 'bold', halign: 'left' },
        { weight: 1, min: 100, halign: 'left' },
      ],
      head: [['Atribut Data Induk', 'Keterangan']],
      body: cleanTableRows(rows),
    });

    const finalY = getLastTableY(doc, startY + 40);
    drawSignatureBlock(doc, schoolProfile, finalY);
    fileName = `Profil_Sekolah_${paperSize}.pdf`;
  }

  addPageFooters(doc, paperSize);
  doc.save(fileName);
}

export function generateCompetencyMappingPdf(options: {
  mode: 'slm' | 'asas';
  paperSize: PaperSize;
  schoolProfile: SchoolProfile | null;
  rombelNama: string;
  tingkat: number;
  subjectName: string;
  subjectCode: string;
  tahunPelajaran: string;
  semester: SemesterType;
  guruMapel?: { nama: string; nbm: string };
  waliKelas?: { nama: string; nbm: string };
  lingkupMateriList: LingkupMateriItem[];
  asasCatatan?: string;
}): void {
  const {
    mode,
    paperSize,
    schoolProfile,
    rombelNama,
    tingkat,
    subjectName,
    subjectCode,
    tahunPelajaran,
    semester,
    guruMapel,
    waliKelas,
    lingkupMateriList,
    asasCatatan,
  } = options;

  const signer = guruMapel?.nama?.trim() ? guruMapel : waliKelas;
  const doc = createPdfDoc(paperSize, 'portrait');

  const contentWidth = getContentWidth(doc);
  const tableMargin = getTableMargin();

  const title =
    mode === 'slm'
      ? `Pemetaan Sumatif Lingkup Materi (SLM)`
      : `Pemetaan & Kisi-Kisi Sumatif Akhir Semester (ASAS)`;
  const subtitle = `Kelas ${rombelNama} (Tingkat ${tingkat})  •  Mapel: ${subjectName} (${subjectCode})${
    signer?.nama ? `  •  Guru Mapel: ${signer.nama}` : ''
  }  •  TP ${tahunPelajaran} Semester ${semester}`;

  const startY = drawKopSurat(doc, schoolProfile, title, subtitle);

  const rows: (string | number)[][] = [];
  lingkupMateriList.forEach((lm) => {
    const tps =
      mode === 'asas'
        ? lm.tujuanPembelajaran.filter((tp) => tp.includedInAsas)
        : lm.tujuanPembelajaran;

    if (mode === 'asas' && !lm.includedInAsas && tps.length === 0) {
      return;
    }

    if (tps.length === 0) {
      rows.push([
        `LM ${lm.lmNumber}`,
        lm.judulLm || '-',
        '-',
        'Belum ada rincian TP',
        lm.includedInAsas ? 'Ya (ASAS)' : 'Tidak',
      ]);
    } else {
      tps.forEach((tp, idx) => {
        rows.push([
          idx === 0 ? `LM ${lm.lmNumber}` : '',
          idx === 0 ? lm.judulLm || '-' : '',
          tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`,
          tp.deskripsi || '-',
          tp.includedInAsas ? 'Ya (ASAS)' : 'SLM Saja',
        ]);
      });
    }
  });

  renderBalancedTable(doc, {
    ...getPrimaryTableStyles(7.8, 1.7),
    startY,
    margin: tableMargin,
    tableWidth: contentWidth,
    head: [
      mode === 'slm'
        ? ['LM', 'Lingkup Materi', 'Kode TP', 'Rincian Tujuan Pembelajaran (TP)', 'Status ASAS']
        : ['LM', 'Lingkup Materi Diujikan', 'Kode TP', 'Tujuan Pembelajaran Diujikan (ASAS)', 'Keterangan'],
    ],
    body: cleanTableRows(
      rows.length > 0
        ? rows
        : [['-', 'Belum ada data pemetaan kompetensi', '-', '-', '-']]
    ),
    colSpecs: [
      { fixed: 15, fontStyle: 'bold', halign: 'center' },
      { weight: 1.55, min: 35, max: 46, halign: 'left' },
      { fixed: 23, fontStyle: 'bold', halign: 'center' },
      { weight: 3.1, min: 62, halign: 'left' },
      { fixed: 24, halign: 'center', fontStyle: 'bold' },
    ],
  });

  let afterY = getLastTableY(doc, startY + 30);

  if (mode === 'asas' && asasCatatan && asasCatatan.trim()) {
    afterY = drawNoteLines(
      doc,
      [
        { text: 'Catatan / Kisi-Kisi ASAS:', bold: true, fontSize: 8.2, color: PDF_THEME.textDark },
        { text: asasCatatan.trim(), fontSize: 8.0, color: PDF_THEME.textSecondary },
      ],
      afterY + 6
    );
  }

  drawSignatureBlock(doc, schoolProfile, afterY + 2, {
    roleLabel: 'Guru Mata Pelajaran',
    nama: signer?.nama || '',
    nbm: signer?.nbm || '',
  });
  addPageFooters(doc, paperSize);

  const safeRombel = rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Pemetaan_${mode.toUpperCase()}_${safeRombel}_${safeSubj}_${paperSize}.pdf`);
}

export function generateItemAssessmentPdf(options: {
  mode: ItemAssessmentMode;
  lmNumber: number;
  paperSize: PaperSize;
  schoolProfile: SchoolProfile | null;
  rombelNama: string;
  tingkat: number;
  subjectName: string;
  subjectCode: string;
  tahunPelajaran: string;
  semester: SemesterType;
  kktp: number;
  guruMapel?: { nama: string; nbm: string };
  waliKelas?: { nama: string; nbm: string };
  questions: QuestionItem[];
  tpCodes: string[];
  totalSkorMax: number;
  avgNilaiAkhir: number;
  avgByTp: Record<string, number>;
  rows: {
    nis: string;
    namaLengkap: string;
    scores: Record<string, number>;
    totalSkor: number;
    nilaiAkhir: number;
    tpAverages: Record<string, number>;
  }[];
}): void {
  const {
    mode,
    lmNumber,
    paperSize,
    schoolProfile,
    rombelNama,
    tingkat,
    subjectName,
    subjectCode,
    tahunPelajaran,
    semester,
    kktp,
    guruMapel,
    waliKelas,
    questions,
    tpCodes,
    totalSkorMax,
    avgNilaiAkhir,
    avgByTp,
    rows,
  } = options;

  const signer = guruMapel?.nama?.trim() ? guruMapel : waliKelas;
  const doc = createPdfDoc(paperSize, 'landscape');

  const contentWidth = getContentWidth(doc);
  const tableMargin = getTableMargin();

  const labelMode =
    mode === 'ASAS'
      ? 'Sumatif Akhir Semester (ASAS)'
      : `Sumatif Lingkup Materi (SLM — LM ${lmNumber})`;
  let cursorY = drawKopSurat(
    doc,
    schoolProfile,
    `Analisis Nilai Berbasis Butir Soal — ${labelMode}`,
    `Rombel: ${rombelNama} (Kelas ${tingkat})  •  Mapel: ${subjectName} (${subjectCode})${
      signer?.nama ? `  •  Guru Mapel: ${signer.nama}` : ''
    }  •  KKTP ${kktp}  •  TP ${tahunPelajaran} Sem. ${semester}`
  );

  // Determine whether all question + TP columns fit comfortably in one table without crowding
  const minQColW = 10.5;
  const fixedNoW = 8.5;
  const fixedNamaW = Math.min(44, Math.max(36, contentWidth * 0.145));
  const fixedTotalW = 15.0;
  const fixedNilaiW = 14.5;
  const minTpColW = 16.5;
  const reservedSummaryW = fixedNoW + fixedNamaW + fixedTotalW + fixedNilaiW + tpCodes.length * minTpColW;
  const availableForAllQ = contentWidth - reservedSummaryW;
  const fitsSingleTable =
    tpCodes.length <= 6 &&
    (questions.length === 0 || questions.length * minQColW <= availableForAllQ);

  if (fitsSingleTable) {
    const totalCols = 2 + questions.length + 2 + tpCodes.length;
    const fontSize = totalCols > 18 ? 6.4 : totalCols > 13 ? 6.9 : 7.4;
    const padX = totalCols > 18 ? 0.9 : totalCols > 13 ? 1.2 : 1.5;
    const primary = getPrimaryTableStyles(fontSize, padX);

    const headRow = [
      'No',
      'Nama Siswa',
      ...questions.map((q) => `#${q.no}\n(${q.skorMax})`),
      `Total\n(${totalSkorMax})`,
      'Nilai\n(100)',
      ...tpCodes.map((code) => `Rata\n${code}`),
    ];

    const bodyRows = rows.map((r, idx) => [
      idx + 1,
      r.namaLengkap,
      ...questions.map((q) => r.scores[String(q.no)] ?? 0),
      r.totalSkor,
      r.nilaiAkhir,
      ...tpCodes.map((code) => r.tpAverages[code] ?? 0),
    ]);

    const footerRow = [
      '',
      'Rata-rata Kelas',
      ...questions.map(() => ''),
      '',
      avgNilaiAkhir,
      ...tpCodes.map((code) => avgByTp[code] ?? 0),
    ];

    const colSpecs: PdfColSpec[] = [
      { fixed: fixedNoW, fontStyle: 'bold', halign: 'center' },
      { weight: 3.0, min: 36, max: 54, halign: 'left' },
      ...questions.map((): PdfColSpec => ({ weight: 0.78, min: 10.2, max: 14.5, halign: 'center' })),
      { weight: 1.05, min: 14.5, max: 19, halign: 'center', fontStyle: 'bold' },
      { weight: 1.0, min: 14, max: 18, halign: 'center', fontStyle: 'bold' },
      ...tpCodes.map((): PdfColSpec => ({ weight: 1.15, min: 16, max: 22, halign: 'center' })),
    ];

    renderBalancedTable(doc, {
      ...primary,
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      bodyStyles: {
        ...primary.bodyStyles,
        halign: 'center',
      },
      colSpecs,
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === bodyRows.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
        }
      },
      head: [cleanTableRows([headRow])[0]],
      body: cleanTableRows([...bodyRows, footerRow]),
    });

    cursorY = getLastTableY(doc, cursorY + 40);
  } else {
    // Multi-part balanced layout: Part 1..K for question scores, final part(s) for Total + Nilai + Rata per TP
    const maxQPerChunk = Math.max(10, Math.floor((contentWidth - fixedNoW - fixedNamaW) / 12.0));
    const chunks: QuestionItem[][] = [];
    for (let i = 0; i < questions.length; i += maxQPerChunk) {
      chunks.push(questions.slice(i, i + maxQPerChunk));
    }

    chunks.forEach((chunk, chunkIdx) => {
      if (chunkIdx > 0) {
        doc.addPage();
        cursorY = PDF_MARGIN_TOP + 2;
      }
      const firstNo = chunk[0]?.no ?? 1;
      const lastNo = chunk[chunk.length - 1]?.no ?? firstNo;
      cursorY = drawSectionHeading(
        doc,
        `Bagian ${chunkIdx + 1}: Rincian Skor Butir Soal #${firstNo} s.d. #${lastNo}`,
        cursorY,
        28
      );

      const primary = getPrimaryTableStyles(6.9, 1.1);
      const headRow = [
        'No',
        'Nama Siswa',
        ...chunk.map((q) => `#${q.no}\n(${q.skorMax})`),
      ];
      const bodyRows = rows.map((r, idx) => [
        idx + 1,
        r.namaLengkap,
        ...chunk.map((q) => r.scores[String(q.no)] ?? 0),
      ]);

      const colSpecs: PdfColSpec[] = [
        { fixed: 9, fontStyle: 'bold', halign: 'center' },
        { weight: 2.8, min: 42, max: 62, halign: 'left' },
        ...chunk.map((): PdfColSpec => ({ weight: 1.0, min: 10.5, halign: 'center' })),
      ];

      renderBalancedTable(doc, {
        ...primary,
        startY: cursorY,
        margin: tableMargin,
        tableWidth: contentWidth,
        bodyStyles: {
          ...primary.bodyStyles,
          halign: 'center',
        },
        colSpecs,
        head: [cleanTableRows([headRow])[0]],
        body: cleanTableRows(bodyRows),
      });

      cursorY = getLastTableY(doc, cursorY + 30) + 6;
    });

    // Final summary table(s): Total Skor, Nilai (100), and Rata per TP (chunked if many TPs)
    const maxTpPerChunk = Math.max(6, Math.floor((contentWidth - 9 - 48 - 20 - 18) / 17.5));
    const tpChunks: string[][] = [];
    if (tpCodes.length === 0) {
      tpChunks.push([]);
    } else {
      for (let i = 0; i < tpCodes.length; i += maxTpPerChunk) {
        tpChunks.push(tpCodes.slice(i, i + maxTpPerChunk));
      }
    }

    tpChunks.forEach((tpChunk, tpIdx) => {
      const partLabel = tpChunks.length > 1 ? ` (Bagian ${tpIdx + 1}/${tpChunks.length})` : '';
      cursorY = drawSectionHeading(
        doc,
        `Rekapitulasi Total Skor, Nilai Akhir (Skala 100) & Rata-rata per TP${partLabel}`,
        cursorY,
        34
      );

      const sumCols = 4 + tpChunk.length;
      const sumFont = sumCols > 12 ? 6.8 : 7.4;
      const sumPrimary = getPrimaryTableStyles(sumFont, sumCols > 12 ? 1.1 : 1.6);

      const sumHead = [
        'No',
        'Nama Siswa',
        `Total Skor\n(Max ${totalSkorMax})`,
        'Nilai\n(100)',
        ...tpChunk.map((code) => `Rata\n${code}`),
      ];
      const sumBody = rows.map((r, idx) => [
        idx + 1,
        r.namaLengkap,
        r.totalSkor,
        r.nilaiAkhir,
        ...tpChunk.map((code) => r.tpAverages[code] ?? 0),
      ]);
      const sumFooter = [
        '',
        'Rata-rata Kelas',
        '',
        avgNilaiAkhir,
        ...tpChunk.map((code) => avgByTp[code] ?? 0),
      ];

      const sumSpecs: PdfColSpec[] = [
        { fixed: 9, fontStyle: 'bold', halign: 'center' },
        { weight: 2.8, min: 44, max: 68, halign: 'left' },
        { weight: 1.1, min: 19, max: 26, halign: 'center', fontStyle: 'bold' },
        { weight: 1.0, min: 17, max: 24, halign: 'center', fontStyle: 'bold' },
        ...tpChunk.map((): PdfColSpec => ({ weight: 1.05, min: 16.5, halign: 'center' })),
      ];

      renderBalancedTable(doc, {
        ...sumPrimary,
        startY: cursorY,
        margin: tableMargin,
        tableWidth: contentWidth,
        bodyStyles: {
          ...sumPrimary.bodyStyles,
          halign: 'center',
        },
        colSpecs: sumSpecs,
        didParseCell: (data) => {
          if (data.section === 'body' && data.row.index === sumBody.length) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = PDF_THEME.redSoftBg;
            data.cell.styles.lineColor = PDF_THEME.redBorder;
          }
        },
        head: [cleanTableRows([sumHead])[0]],
        body: cleanTableRows([...sumBody, sumFooter]),
      });

      cursorY = getLastTableY(doc, cursorY + 30) + 6;
    });
  }

  drawSignatureBlock(doc, schoolProfile, cursorY, {
    roleLabel: 'Guru Mata Pelajaran',
    nama: signer?.nama || '',
    nbm: signer?.nbm || '',
  });
  addPageFooters(doc, paperSize);

  const safeRombel = rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const modeTag = mode === 'ASAS' ? 'ASAS' : `SLM_LM${lmNumber}`;
  doc.save(`Analisis_Butir_${modeTag}_${safeRombel}_${safeSubj}_${paperSize}.pdf`);
}

export function generateItemAnalyticsPdf(options: {
  mode: ItemAssessmentMode;
  lmNumber: number;
  paperSize: PaperSize;
  schoolProfile: SchoolProfile | null;
  rombelNama: string;
  tingkat: number;
  subjectName: string;
  subjectCode: string;
  tahunPelajaran: string;
  semester: SemesterType;
  kktp: number;
  guruMapel?: { nama: string; nbm: string };
  waliKelas?: { nama: string; nbm: string };
  summary: LearningEvaluationSummary;
}): void {
  const {
    mode,
    lmNumber,
    paperSize,
    schoolProfile,
    rombelNama,
    tingkat,
    subjectName,
    subjectCode,
    tahunPelajaran,
    semester,
    kktp,
    guruMapel,
    waliKelas,
    summary,
  } = options;

  const signer = guruMapel?.nama?.trim() ? guruMapel : waliKelas;
  const doc = createPdfDoc(paperSize, 'portrait');

  const contentWidth = getContentWidth(doc);
  const tableMargin = getTableMargin();

  const labelMode =
    mode === 'ASAS'
      ? 'Sumatif Akhir Semester (ASAS)'
      : `Sumatif Lingkup Materi (SLM — LM ${lmNumber})`;

  let y = drawKopSurat(
    doc,
    schoolProfile,
    `Laporan Analisis Butir Soal & Daya Serap — ${labelMode}`,
    `Rombel: ${rombelNama} (Kelas ${tingkat})  •  ${subjectName} (${subjectCode})${
      signer?.nama ? `  •  Guru Mapel: ${signer.nama}` : ''
    }  •  KKTP ${kktp}  •  TP ${tahunPelajaran} Sem. ${semester}`
  );

  // Section 1: Statistik Evaluasi Belajar
  y = drawSectionHeading(doc, '1. Statistik Evaluasi Belajar & Distribusi Frekuensi', y, 36);

  renderBalancedTable(doc, {
    ...getSummaryRedTableStyles(7.6, 1.8),
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    colSpecs: [
      { weight: 1.5, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 0.9, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.8, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.1, halign: 'center', fillColor: PDF_THEME.redSoftBg },
    ],
    head: [['Statistik', 'Nilai', 'Statistik', 'Nilai']],
    body: cleanTableRows([
      ['Nilai Tertinggi', String(summary.nilaiTertinggi), 'Daya Serap Kelas', `${summary.dayaSerapKelasPersen}%`],
      [
        'Nilai Terendah',
        String(summary.nilaiTerendah),
        'Ketuntasan Klasikal',
        `${summary.jumlahTuntas}/${summary.totalSiswa} (${summary.ketuntasanKlasikalPersen}%)`,
      ],
      [
        'Rata-Rata Kelas',
        String(summary.rataRataKelas),
        'Instrumen (Baik / Cukup / Kurang)',
        `${summary.soalBaikCount} / ${summary.soalCukupCount} / ${summary.soalKurangCount}`,
      ],
    ]),
  });

  y = getLastTableY(doc, y + 25) + 4.5;

  const freqStyles = getPrimaryTableStyles(7.4, 1.4);
  renderBalancedTable(doc, {
    ...freqStyles,
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    bodyStyles: {
      ...freqStyles.bodyStyles,
      halign: 'center',
    },
    colSpecs: [
      { fixed: 24, fontStyle: 'bold', halign: 'left' },
      ...summary.frequencyDistribution.map((): PdfColSpec => ({ weight: 1.0, min: 15, halign: 'center' })),
    ],
    head: [cleanTableRows([['Rentang', ...summary.frequencyDistribution.map((b) => b.label)]])[0]],
    body: cleanTableRows([
      ['Siswa', ...summary.frequencyDistribution.map((b) => String(b.count))],
      ['Persen', ...summary.frequencyDistribution.map((b) => `${b.percentage}%`)],
    ]),
  });

  y = getLastTableY(doc, y + 20) + 6.5;

  // Section 2: Daya Serap per TP / Indikator
  y = drawSectionHeading(doc, '2. Persentase Daya Serap per TP / Indikator', y, 32);

  renderBalancedTable(doc, {
    ...getPrimaryTableStyles(7.5, 1.6),
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    head: [['Kode TP', 'Indikator / Deskripsi', 'No. Soal', 'Daya Serap', 'Status']],
    body: cleanTableRows(
      summary.tpAbsorption.length > 0
        ? summary.tpAbsorption.map((tp) => [
            tp.kodeTp,
            tp.deskripsi,
            tp.questionNos.join(', '),
            `${tp.dayaSerapPersen}%`,
            tp.tuntasKktp ? 'Tercapai' : 'Perlu Remedial',
          ])
        : [['-', 'Belum ada data TP terukur.', '-', '-', '-']]
    ),
    colSpecs: [
      { fixed: 22, fontStyle: 'bold', halign: 'center' },
      { weight: 3.2, min: 58, halign: 'left' },
      { fixed: 22, halign: 'center' },
      { fixed: 21, halign: 'center', fontStyle: 'bold' },
      { fixed: 27, halign: 'center', fontStyle: 'bold' },
    ],
  });

  y = getLastTableY(doc, y + 25) + 6.5;

  // Section 3: Analisis Butir Soal (Indeks Kesukaran)
  y = drawSectionHeading(doc, '3. Analisis Instrumen & Indeks Kesukaran Tiap Soal', y, 36);

  const qTable = getPrimaryTableStyles(7.0, 1.1);
  renderBalancedTable(doc, {
    ...qTable,
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    bodyStyles: {
      ...qTable.bodyStyles,
      halign: 'center',
    },
    colSpecs: [
      { fixed: 9, fontStyle: 'bold', halign: 'center' }, // No
      { weight: 2.1, min: 32, halign: 'left' }, // Jenis
      { fixed: 21, halign: 'center', fontStyle: 'bold' }, // Kode TP
      { fixed: 11.5, halign: 'center' }, // Max
      { fixed: 12.5, halign: 'center' }, // Rata
      { fixed: 16, halign: 'center' }, // Indeks (P)
      { fixed: 15.5, halign: 'center' }, // Daya Serap
      { weight: 1.1, min: 20, halign: 'center' }, // Tingkat
      { weight: 1.1, min: 20, fontStyle: 'bold', halign: 'center' }, // Kriteria
    ],
    head: [['No', 'Jenis Soal', 'Kode TP', 'Max', 'Rata', 'Indeks\n(P)', 'Daya\nSerap', 'Tingkat', 'Kriteria']],
    body: cleanTableRows(
      summary.questionAnalysis.length > 0
        ? summary.questionAnalysis.map((q) => [
            q.no,
            q.jenis,
            q.kodeTp,
            q.skorMax,
            q.rataSkor,
            q.indeksKesukaran.toFixed(2),
            `${q.dayaSerapPersen}%`,
            q.tingkatKesukaran,
            q.kriteriaInstrumen,
          ])
        : [['-', 'Belum ada butir soal.', '-', '-', '-', '-', '-', '-', '-']]
    ),
  });

  y = getLastTableY(doc, y + 30) + 6.5;

  // Section 4: Pemetaan Kesalahan Siswa
  y = drawSectionHeading(doc, '4. Pemetaan Kesalahan Siswa & Tindak Lanjut', y, 36);

  renderBalancedTable(doc, {
    ...getPrimaryTableStyles(7.2, 1.4),
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    head: [['No', 'Nama Siswa', 'Nilai', 'Soal Salah (0)', 'Soal Kurang', 'Tindak Lanjut']],
    body: cleanTableRows(
      summary.studentErrors.length > 0
        ? summary.studentErrors.map((st, idx) => [
            idx + 1,
            st.namaLengkap,
            String(st.nilaiAkhir),
            st.soalSalahTotal.length > 0 ? st.soalSalahTotal.join(', ') : '-',
            st.soalKurang.length > 0
              ? st.soalKurang.map((k) => `#${k.no}(${k.skor}/${k.skorMax})`).join(', ')
              : '-',
            st.tindakLanjut,
          ])
        : [['-', 'Belum ada data siswa.', '-', '-', '-', '-']]
    ),
    colSpecs: [
      { fixed: 9, halign: 'center', fontStyle: 'bold' },
      { weight: 1.9, min: 34, halign: 'left' },
      { fixed: 13.5, halign: 'center', fontStyle: 'bold' },
      { weight: 1.2, min: 22, halign: 'left' },
      { weight: 1.5, min: 28, halign: 'left' },
      { weight: 2.2, min: 40, halign: 'left' },
    ],
  });

  const finalY = getLastTableY(doc, y + 30);
  drawSignatureBlock(doc, schoolProfile, finalY + 2, {
    roleLabel: 'Guru Mata Pelajaran',
    nama: signer?.nama || '',
    nbm: signer?.nbm || '',
  });
  addPageFooters(doc, paperSize);

  const safeRombel = rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const modeTag = mode === 'ASAS' ? 'ASAS' : `SLM_LM${lmNumber}`;
  doc.save(`Laporan_Analisis_Daya_Serap_${modeTag}_${safeRombel}_${safeSubj}_${paperSize}.pdf`);
}

export function generateGradeProcessingPdf(params: {
  schoolProfile: SchoolProfile | null;
  rombelNama: string;
  tingkat: number;
  guruMapel?: { nama: string; nbm: string };
  waliKelas?: { nama: string; nbm: string };
  subjectName: string;
  subjectCode: string;
  sourceMode: GradeSourceMode;
  lmNumber: number;
  semester: SemesterType;
  tahunPelajaran: string;
  kktp: number;
  config: GradeProcessingConfig;
  result: GradeProcessingResult;
  paperSize: PaperSize;
}): void {
  const {
    schoolProfile,
    rombelNama,
    tingkat,
    guruMapel,
    waliKelas,
    subjectName,
    subjectCode,
    sourceMode,
    lmNumber,
    semester,
    tahunPelajaran,
    kktp,
    config,
    result,
    paperSize,
  } = params;

  const signer = guruMapel?.nama?.trim() ? guruMapel : waliKelas;
  const doc = createPdfDoc(paperSize, 'landscape');

  const contentWidth = getContentWidth(doc);
  const tableMargin = getTableMargin();

  const modeTitle =
    sourceMode === 'SLM'
      ? `SUMATIF LINGKUP MATERI (SLM) — LM ${lmNumber}`
      : sourceMode === 'ASAS'
      ? 'SUMATIF AKHIR SEMESTER (ASAS)'
      : 'REKAP NILAI AKHIR SEMESTER';

  let y = drawKopSurat(
    doc,
    schoolProfile,
    `DAFTAR REMEDIAL, PENGAYAAN & PENGOLAHAN NILAI JADI (${modeTitle})`,
    `Rombel: ${rombelNama} (Kelas ${tingkat})  •  ${subjectCode} — ${subjectName}${
      signer?.nama ? `  •  Guru Mapel: ${signer.nama}` : ''
    }  •  KKTP: ${kktp}  •  Sem. ${semester} TP ${tahunPelajaran}`
  );

  const capLabel =
    config.remedialCapMode === 'cap_kktp'
      ? `Kunci Maks KKTP (${kktp})${
          config.allowRemedialEnrichmentOverride ? ' + Override Pengayaan' : ''
        }`
      : config.remedialCapMode === 'best_score'
      ? 'Nilai Terbaik Tanpa Batas'
      : 'Rata-Rata Asli & Remedial';

  const katrolLabel = config.katrolEnabled
    ? `AKTIF (Rentang ${config.katrolMin}–${config.katrolMax}, ${
        config.roundToInteger ? 'Bulat' : '1 Desimal'
      })`
    : 'NONAKTIF (Menggunakan Nilai Pasca R/P)';

  const { summary } = result;

  // Main Separated Audit & Final Grade Table
  renderBalancedTable(doc, {
    ...getPrimaryTableStyles(7.3, 1.4),
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    head: [[
      'No',
      'NIS',
      'Nama Peserta Didik',
      'Nilai Asli\n(Audit)',
      'Program',
      'R1',
      'R2',
      'P',
      'Pasca\nR/P',
      'Katrol\n(+/-)',
      'Nilai\nJadi',
      'Status Akhir',
      'Catatan / Keterangan',
    ]],
    body: cleanTableRows(
      result.rows.length > 0
        ? result.rows.map((r, idx) => [
            idx + 1,
            r.nis || '-',
            r.namaLengkap,
            String(r.nilaiAsli),
            r.kategori,
            r.r1 === null ? '-' : String(r.r1),
            r.r2 === null ? '-' : String(r.r2),
            r.p === null ? '-' : String(r.p),
            String(r.nilaiEvaluasi),
            config.katrolEnabled
              ? r.selisihKatrol > 0
                ? `+${r.selisihKatrol}`
                : String(r.selisihKatrol)
              : '-',
            String(r.nilaiJadi),
            r.tuntasAkhir ? 'Tuntas' : 'Belum Tuntas',
            r.cappedAtKktp
              ? `Kunci KKTP${r.catatan ? `; ${r.catatan}` : ''}`
              : r.catatan || '-',
          ])
        : [['-', '-', 'Belum ada data pengolahan nilai.', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-']]
    ),
    colSpecs: [
      { fixed: 9, halign: 'center', fontStyle: 'bold' }, // No
      { fixed: 20, halign: 'center' }, // NIS
      { weight: 2.3, min: 40, halign: 'left' }, // Nama
      { fixed: 17.5, halign: 'center', fontStyle: 'bold' }, // Nilai Asli
      { fixed: 21, halign: 'center' }, // Program
      { fixed: 11.5, halign: 'center' }, // R1
      { fixed: 11.5, halign: 'center' }, // R2
      { fixed: 11.5, halign: 'center' }, // P
      { fixed: 16, halign: 'center', fontStyle: 'bold' }, // Pasca R/P
      { fixed: 16, halign: 'center' }, // Katrol
      { fixed: 16, halign: 'center', fontStyle: 'bold' }, // Nilai Jadi
      { fixed: 22.5, halign: 'center', fontStyle: 'bold' }, // Status
      { weight: 2.4, min: 40, halign: 'left' }, // Catatan
    ],
  });

  y = ensureSpace(doc, getLastTableY(doc, y + 30) + 6.5, 28);

  // Summary & Audit Policy Table
  renderBalancedTable(doc, {
    ...getSummaryRedTableStyles(7.4, 1.8),
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    colSpecs: [
      { weight: 1.0, min: 42, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.5, min: 60, halign: 'left', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.2, min: 52, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.3, min: 56, halign: 'center', fillColor: PDF_THEME.redSoftBg },
    ],
    head: [['Kebijakan Evaluasi & Audit', 'Detail Konfigurasi', 'Ringkasan Statistik Kelas', 'Hasil']],
    body: cleanTableRows([
      [
        'Sumber Nilai Asli',
        result.sourceLabel,
        'Siswa Remedial / Pengayaan',
        `${summary.jumlahRemedial} Remedial / ${summary.jumlahPengayaan} Pengayaan`,
      ],
      [
        'Aturan Batas Remedial',
        capLabel,
        'Rata-Rata (Asli -> Pasca R/P -> Jadi)',
        `${summary.rataNilaiAsli} -> ${summary.rataNilaiEvaluasi} -> ${summary.rataNilaiJadi}`,
      ],
      [
        'Konfigurasi Katrol Nilai',
        katrolLabel,
        'Ketuntasan (Awal -> Akhir)',
        `${summary.persenTuntasAwal}% -> ${summary.persenTuntasAkhir}% (${summary.tuntasAkhir}/${summary.totalSiswa} tuntas)`,
      ],
    ]),
  });

  const finalY = getLastTableY(doc, y + 25);
  drawSignatureBlock(doc, schoolProfile, finalY + 2, {
    roleLabel: 'Guru Mata Pelajaran',
    nama: signer?.nama || '',
    nbm: signer?.nbm || '',
  });
  addPageFooters(doc, paperSize);

  const safeRombel = rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const modeTag = sourceMode === 'SLM' ? `SLM_LM${lmNumber}` : sourceMode;
  doc.save(`Laporan_Remedial_NilaiJadi_${modeTag}_${safeRombel}_${safeSubj}_${paperSize}.pdf`);
}

export function generateFinalGradeSubjectPdf(params: {
  schoolProfile: SchoolProfile | null;
  report: SubjectFinalGradeReport;
  paperSize: PaperSize;
  orientation?: PaperOrientation;
  guruMapel?: { nama: string; nbm: string };
}): void {
  const {
    schoolProfile,
    report,
    paperSize,
    orientation = 'landscape',
    guruMapel,
  } = params;

  const rombel = report.rombel;
  const subject = report.subject;
  const resolvedGm =
    guruMapel && guruMapel.nama.trim()
      ? { nama: guruMapel.nama.trim(), nbm: guruMapel.nbm.trim() }
      : resolveGuruMapel({
          subject,
          rombelId: rombel?.id,
          fallbackRombel: rombel,
        });

  const doc = createPdfDoc(paperSize, orientation);

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const subtitle =
    rombel && subject
      ? `Rombel: ${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})  •  Mapel: ${subject.namaMapel} (${subject.kodeMapel})${
          resolvedGm.nama ? `  •  Guru Mapel: ${resolvedGm.nama}` : ''
        }  •  KKTP ${report.kktp}`
      : 'Rekapitulasi Nilai Akhir Kumulatif SLM + ASAS';

  let cursorY = drawKopSurat(
    doc,
    schoolProfile,
    'Laporan Nilai Akhir Mata Pelajaran (Kumulatif SLM + ASAS)',
    subtitle
  );

  const slmCols = report.slmNumbers;
  const hasSlmCols = slmCols.length > 0;
  const slmCount = hasSlmCols ? slmCols.length : 1;
  const useUnifiedLayout = isWide && slmCount <= 6;

  if (useUnifiedLayout) {
    const baseFont = slmCount > 4 ? 6.7 : 7.0;
    const padX = slmCount > 4 ? 1.1 : 1.3;
    const tpFont = Math.max(5.8, baseFont - 0.4);

    const headRow = [
      'No',
      'NIS',
      'Nama Peserta Didik',
      ...(hasSlmCols ? slmCols.map((n) => `LM${n}`) : ['SLM']),
      'Rata\nSLM',
      'ASAS',
      'Nilai\nAkhir',
      'KKTP',
      'Status',
      'TP Tertinggi',
      'TP Terendah',
    ];

    const bodyRows = report.rows.map((r, idx) => [
      idx + 1,
      r.nis || '-',
      r.namaLengkap,
      ...(hasSlmCols
        ? slmCols.map((n) =>
            r.slmScores[n]?.score !== null && r.slmScores[n]?.score !== undefined
              ? String(r.slmScores[n].score)
              : '-'
          )
        : ['-']),
      r.rataSlm !== null ? String(r.rataSlm) : '-',
      r.asas.score !== null ? String(r.asas.score) : '-',
      r.nilaiAkhir !== null ? String(r.nilaiAkhir) : '-',
      String(r.kktp),
      r.status,
      r.tpTertinggi
        ? `${r.tpTertinggi.kodeTp} (${r.tpTertinggi.nilai}) — ${r.capaianTertinggiText}`
        : '-',
      r.tpTerendah
        ? `${r.tpTerendah.kodeTp} (${r.tpTerendah.nilai}) — ${r.capaianTerendahText}`
        : r.tpTertinggi
          ? 'Hanya 1 TP terukur'
          : '-',
    ]);

    const tpTerendahColIndex = headRow.length - 1;
    const tpTertinggiColIndex = headRow.length - 2;
    const scoreColW = slmCount > 4 ? 10.8 : 11.8;

    const colSpecs: PdfColSpec[] = [
      { fixed: 8, halign: 'center', fontStyle: 'bold' }, // No
      { fixed: 17.5, halign: 'center' }, // NIS
      { weight: 2.2, min: 32, max: 46, halign: 'left' }, // Nama
      ...Array.from({ length: slmCount }, (): PdfColSpec => ({ fixed: scoreColW, halign: 'center' })), // LM 1..N
      { fixed: 12, halign: 'center' }, // Rata SLM
      { fixed: 12, halign: 'center' }, // ASAS
      { fixed: 12.5, halign: 'center', fontStyle: 'bold' }, // Nilai Akhir
      { fixed: 12, halign: 'center' }, // KKTP
      { fixed: 22, halign: 'left', fontStyle: 'bold' }, // Status
      { weight: 3.1, min: 36, halign: 'left', fontSize: tpFont }, // TP Tertinggi
      { weight: 3.1, min: 36, halign: 'left', fontSize: tpFont }, // TP Terendah
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(baseFont, padX),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs,
      head: [cleanTableRows([headRow])[0]],
      body: cleanTableRows(
        bodyRows.length > 0
          ? bodyRows
          : [
              [
                '-',
                '-',
                'Belum ada data peserta didik pada rombel ini.',
                ...Array(headRow.length - 3).fill('-'),
              ],
            ]
      ),
      didParseCell: (data) => {
        if (data.section === 'body' && report.rows[data.row.index]) {
          const row = report.rows[data.row.index];
          if (data.column.index === tpTertinggiColIndex && row.tpTertinggi) {
            data.cell.styles.textColor = [6, 95, 70];
          }
          if (data.column.index === tpTerendahColIndex && row.tpTerendah && row.tpTerendah.nilai < row.kktp) {
            data.cell.styles.textColor = [185, 28, 28];
          }
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 25);
  } else {
    // Portrait OR many SLMs (> 6): Split into roomy Score Table(s) + roomy TP Extremes Table
    const maxSlmPerChunk = isWide ? 12 : 6;
    const slmChunks: number[][] = [];
    if (!hasSlmCols) {
      slmChunks.push([]);
    } else {
      for (let i = 0; i < slmCols.length; i += maxSlmPerChunk) {
        slmChunks.push(slmCols.slice(i, i + maxSlmPerChunk));
      }
    }

    slmChunks.forEach((chunk, chunkIdx) => {
      const isLastChunk = chunkIdx === slmChunks.length - 1;
      const partLabel = slmChunks.length > 1 ? ` (Bagian ${chunkIdx + 1}/${slmChunks.length})` : '';
      cursorY = drawSectionHeading(
        doc,
        `Bagian 1${partLabel}: Rekapitulasi Nilai SLM, ASAS & Nilai Akhir`,
        chunkIdx === 0 ? cursorY : cursorY + 6,
        30
      );

      const chunkHasCols = chunk.length > 0;
      const headRow = [
        'No',
        'NIS',
        'Nama Peserta Didik',
        ...(chunkHasCols ? chunk.map((n) => `LM${n}`) : ['SLM']),
        ...(isLastChunk ? ['Rata\nSLM', 'ASAS', 'Nilai\nAkhir', 'KKTP', 'Status'] : []),
      ];

      const bodyRows = report.rows.map((r, idx) => [
        idx + 1,
        r.nis || '-',
        r.namaLengkap,
        ...(chunkHasCols
          ? chunk.map((n) =>
              r.slmScores[n]?.score !== null && r.slmScores[n]?.score !== undefined
                ? String(r.slmScores[n].score)
                : '-'
            )
          : ['-']),
        ...(isLastChunk
          ? [
              r.rataSlm !== null ? String(r.rataSlm) : '-',
              r.asas.score !== null ? String(r.asas.score) : '-',
              r.nilaiAkhir !== null ? String(r.nilaiAkhir) : '-',
              String(r.kktp),
              r.status,
            ]
          : []),
      ]);

      const scoreFont = isWide ? 7.2 : 6.9;
      const lmCount = chunkHasCols ? chunk.length : 1;
      const colSpecs: PdfColSpec[] = [
        { fixed: isWide ? 8.5 : 7.5, halign: 'center', fontStyle: 'bold' }, // No
        { fixed: isWide ? 18 : 16.5, halign: 'center' }, // NIS
        { weight: 2.8, min: isWide ? 42 : 30, halign: 'left' }, // Nama
        ...Array.from({ length: lmCount }, (): PdfColSpec => ({
          weight: 0.78,
          min: isWide ? 11.5 : 9.8,
          max: 16,
          halign: 'center',
        })),
        ...(isLastChunk
          ? [
              { fixed: isWide ? 13 : 11, halign: 'center' as const }, // Rata SLM
              { fixed: isWide ? 13 : 11, halign: 'center' as const }, // ASAS
              { fixed: isWide ? 13.5 : 11.5, halign: 'center' as const, fontStyle: 'bold' as const }, // Nilai Akhir
              { fixed: isWide ? 12.5 : 11.5, halign: 'center' as const }, // KKTP
              { weight: 1.45, min: isWide ? 24 : 20, max: 34, halign: 'left' as const, fontStyle: 'bold' as const }, // Status
            ]
          : []),
      ];

      renderBalancedTable(doc, {
        ...getPrimaryTableStyles(scoreFont, isWide ? 1.4 : 1.0),
        startY: cursorY,
        margin: tableMargin,
        tableWidth: contentWidth,
        colSpecs,
        head: [cleanTableRows([headRow])[0]],
        body: cleanTableRows(
          bodyRows.length > 0
            ? bodyRows
            : [
                [
                  '-',
                  '-',
                  'Belum ada data peserta didik pada rombel ini.',
                  ...Array(headRow.length - 3).fill('-'),
                ],
              ]
        ),
      });

      cursorY = getLastTableY(doc, cursorY + 25);
    });

    // Bagian 2: TP Tertinggi & TP Terendah per Peserta Didik (roomy description columns)
    if (report.rows.length > 0) {
      cursorY = drawSectionHeading(
        doc,
        'Bagian 2: Rincian Capaian TP Tertinggi & TP Terendah Peserta Didik',
        cursorY + 6.5,
        34
      );

      const tpBody = report.rows.map((r, idx) => [
        idx + 1,
        r.namaLengkap,
        r.nilaiAkhir !== null ? String(r.nilaiAkhir) : '-',
        r.tpTertinggi
          ? `${r.tpTertinggi.kodeTp} (${r.tpTertinggi.nilai}) — ${r.capaianTertinggiText}`
          : '-',
        r.tpTerendah
          ? `${r.tpTerendah.kodeTp} (${r.tpTerendah.nilai}) — ${r.capaianTerendahText}`
          : r.tpTertinggi
            ? 'Hanya 1 TP terukur'
            : '-',
      ]);

      renderBalancedTable(doc, {
        ...getPrimaryTableStyles(isWide ? 7.2 : 6.9, isWide ? 1.6 : 1.2),
        startY: cursorY,
        margin: tableMargin,
        tableWidth: contentWidth,
        colSpecs: [
          { fixed: isWide ? 8.5 : 7.5, halign: 'center', fontStyle: 'bold' }, // No
          { weight: 1.7, min: isWide ? 38 : 30, max: 52, halign: 'left', fontStyle: 'bold' }, // Nama
          { fixed: isWide ? 15 : 13, halign: 'center', fontStyle: 'bold' }, // NA
          { weight: 3.1, min: 52, halign: 'left' }, // TP Tertinggi
          { weight: 3.1, min: 52, halign: 'left' }, // TP Terendah
        ],
        head: [[
          'No',
          'Nama Peserta Didik',
          'Nilai\nAkhir',
          'TP Tertinggi (Kode, Skor & Deskripsi)',
          'TP Terendah (Kode, Skor & Deskripsi)',
        ]],
        body: cleanTableRows(tpBody),
        didParseCell: (data) => {
          if (data.section === 'body' && report.rows[data.row.index]) {
            const row = report.rows[data.row.index];
            if (data.column.index === 3 && row.tpTertinggi) {
              data.cell.styles.textColor = [6, 95, 70];
            }
            if (data.column.index === 4 && row.tpTerendah && row.tpTerendah.nilai < row.kktp) {
              data.cell.styles.textColor = [185, 28, 28];
            }
          }
        },
      });

      cursorY = getLastTableY(doc, cursorY + 25);
    }
  }

  const afterTableY = ensureSpace(doc, cursorY + 6.5, 24);
  const { summary } = report;

  renderBalancedTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.4 : 6.6, isWide ? 1.6 : 1.0),
    startY: afterTableY,
    margin: tableMargin,
    tableWidth: contentWidth,
    colSpecs: [
      { weight: 2.3, min: 34, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.25, min: 17, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.05, min: 15, halign: 'center', fillColor: PDF_THEME.white },
    ],
    head: [[
      'Ringkasan Nilai Akhir',
      'Rata\nSLM',
      'Rata\nASAS',
      'Rata\nAkhir',
      'Tertinggi',
      'Terendah',
      'Tercapai',
      'Bimbingan\n/ Belum',
      '%\nTuntas',
    ]],
    body: cleanTableRows([[
      `${summary.siswaDinilai} dari ${summary.totalSiswa} siswa (${summary.slmNumbers.length} SLM${
        summary.hasAsas ? ' + ASAS' : ''
      })`,
      summary.rataRataSlmKelas !== null ? String(summary.rataRataSlmKelas) : '-',
      summary.rataRataAsasKelas !== null ? String(summary.rataRataAsasKelas) : '-',
      String(summary.rataRataKelas),
      String(summary.nilaiTertinggi),
      String(summary.nilaiTerendah),
      String(summary.tercapai),
      `${summary.perluBimbingan} / ${summary.belumTercapai}`,
      `${summary.persenKetuntasan}%`,
    ]]),
  });

  let finalY = getLastTableY(doc, afterTableY + 18) + 4.5;

  const noteBlocks: { text: string; bold?: boolean; italic?: boolean; fontSize?: number; color?: [number, number, number] }[] = [];
  if (summary.classTpTertinggi || summary.classTpTerendah) {
    noteBlocks.push({
      text: 'Ringkasan Capaian TP Tertinggi & Terendah Kelas:',
      bold: true,
      fontSize: 7.5,
      color: PDF_THEME.textDark,
    });
    if (summary.classTpTertinggi) {
      noteBlocks.push({
        text: `• TP Tertinggi: ${summary.classTpTertinggi.kodeTp} (Rata-rata ${summary.classTpTertinggi.rataNilai}) — ${summary.classTpTertinggi.deskripsi}`,
        fontSize: 7.2,
        color: PDF_THEME.textSecondary,
      });
    }
    if (summary.classTpTerendah) {
      noteBlocks.push({
        text: `• TP Terendah: ${summary.classTpTerendah.kodeTp} (Rata-rata ${summary.classTpTerendah.rataNilai}) — ${summary.classTpTerendah.deskripsi}`,
        fontSize: 7.2,
        color: PDF_THEME.textSecondary,
      });
    }
  }
  noteBlocks.push({
    text: `Rumus: ${report.formulaLabel}  •  Sumber: ${report.sourceModeLabel}`,
    italic: true,
    fontSize: 7.1,
    color: PDF_THEME.textMuted,
  });

  finalY = drawNoteLines(doc, noteBlocks, finalY);

  drawSignatureBlock(doc, schoolProfile, finalY, {
    roleLabel: 'Guru Mata Pelajaran',
    nama: resolvedGm.nama,
    nbm: resolvedGm.nbm,
  });
  addPageFooters(doc, paperSize);

  const safeRombel = (rombel?.namaRombel || 'Kelas').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = (subject?.kodeMapel || 'Mapel').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Laporan_Nilai_Akhir_SLM_ASAS_${safeRombel}_${safeSubj}_${paperSize}.pdf`);
}

export function generateClassFinalLedgerPdf(params: {
  schoolProfile: SchoolProfile | null;
  ledger: ClassFinalLedgerReport;
  paperSize: PaperSize;
  orientation?: PaperOrientation;
}): void {
  const { schoolProfile, ledger, paperSize, orientation = 'landscape' } = params;
  const rombel = ledger.rombel;

  const doc = createPdfDoc(paperSize, orientation);

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const subtitle = rombel
    ? `Rombel: ${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})  •  Wali Kelas: ${
        rombel.waliKelasNama || '-'
      }  •  TP ${schoolProfile?.tahunPelajaran || rombel.tahunPelajaran} Sem. ${
        schoolProfile?.semester || rombel.semester
      }`
    : 'Leger Nilai Akhir Kumulatif SLM + ASAS Semua Mata Pelajaran';

  let cursorY = drawKopSurat(
    doc,
    schoolProfile,
    'Leger Nilai Akhir Semua Mata Pelajaran (Kumulatif SLM + ASAS)',
    subtitle
  );

  const subjectCols = ledger.subjectColumns;
  // Chunk subject columns cleanly so every subject column stays roomy (>= 13.5mm) with zero text overlap
  const maxSubjPerTable = isWide ? 11 : 6;
  const subjChunks: typeof subjectCols[] = [];
  if (subjectCols.length === 0) {
    subjChunks.push([]);
  } else {
    for (let i = 0; i < subjectCols.length; i += maxSubjPerTable) {
      subjChunks.push(subjectCols.slice(i, i + maxSubjPerTable));
    }
  }

  subjChunks.forEach((chunk, chunkIdx) => {
    const isLastChunk = chunkIdx === subjChunks.length - 1;
    if (subjChunks.length > 1) {
      const rangeText = chunk.map((c) => c.subject.kodeMapel).join(', ');
      cursorY = drawSectionHeading(
        doc,
        `Bagian ${chunkIdx + 1}/${subjChunks.length}: Leger Mata Pelajaran (${rangeText})${
          isLastChunk ? ' & Peringkat Kelas' : ''
        }`,
        chunkIdx === 0 ? cursorY : cursorY + 6.5,
        30
      );
    }

    const totalCols = 3 + chunk.length + (isLastChunk ? 4 : 0);
    const fontSize = isWide
      ? totalCols > 15
        ? 6.8
        : 7.3
      : totalCols > 11
        ? 6.4
        : 6.9;
    const padX = isWide ? (totalCols > 15 ? 1.1 : 1.4) : 0.9;

    const headRow = [
      'No',
      'NIS',
      'Nama Peserta Didik',
      ...chunk.map((c) => `${c.subject.kodeMapel}\n(${c.kktp})`),
      ...(isLastChunk ? ['Jml', 'Rata\nAkhir', 'Tuntas', 'Rank'] : []),
    ];

    const bodyRows = ledger.rows.map((r, idx) => [
      idx + 1,
      r.nis || '-',
      r.namaLengkap,
      ...chunk.map((c) => {
        const val = r.scoresBySubjectId[c.subject.id]?.nilaiAkhir;
        return val !== null && val !== undefined ? String(val) : '-';
      }),
      ...(isLastChunk
        ? [
            r.mapelDinilai > 0 ? String(r.jumlahNilai) : '-',
            r.rataRataSemuaMapel !== null ? String(r.rataRataSemuaMapel) : '-',
            r.mapelDinilai > 0 ? `${r.mapelTuntas}/${r.mapelDinilai}` : '-',
            r.peringkat !== null ? String(r.peringkat) : '-',
          ]
        : []),
    ]);

    const footerAvgRow = [
      '',
      '',
      'Rata-Rata Kelas per Mapel',
      ...chunk.map((c) => (c.rataRataMapel !== null ? String(c.rataRataMapel) : '-')),
      ...(isLastChunk
        ? ['', ledger.summary.rataRataKelas > 0 ? String(ledger.summary.rataRataKelas) : '-', '', '']
        : []),
    ];

    const ledgerColSpecs: PdfColSpec[] = [
      { fixed: isWide ? 8.5 : 7.5, halign: 'center', fontStyle: 'bold' }, // No
      { fixed: isWide ? 17.5 : 15, halign: 'center' }, // NIS
      { weight: 3.0, min: isWide ? 38 : 28, max: 58, halign: 'left' }, // Nama
      ...chunk.map((): PdfColSpec => ({
        weight: 1.0,
        min: isWide ? 13.5 : 12.5,
        max: 22,
        halign: 'center',
      })),
      ...(isLastChunk
        ? [
            { fixed: isWide ? 13 : 10.5, halign: 'center' as const }, // Jml
            { fixed: isWide ? 13.5 : 11, halign: 'center' as const, fontStyle: 'bold' as const }, // Rata
            { fixed: isWide ? 14.5 : 12, halign: 'center' as const }, // Tuntas
            { fixed: isWide ? 11 : 9.5, halign: 'center' as const, fontStyle: 'bold' as const }, // Rank
          ]
        : []),
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(fontSize, padX),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: ledgerColSpecs,
      head: [cleanTableRows([headRow])[0]],
      body: cleanTableRows(bodyRows.length > 0 ? [...bodyRows, footerAvgRow] : [footerAvgRow]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === bodyRows.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 25);
  });

  const afterTableY = ensureSpace(doc, cursorY + 6.5, 24);
  const { summary } = ledger;

  renderBalancedTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.4 : 6.7, isWide ? 1.8 : 1.1),
    startY: afterTableY,
    margin: tableMargin,
    tableWidth: contentWidth,
    colSpecs: [
      { weight: 2.2, min: 36, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.2, min: 22, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 18, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 18, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 18, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.8, min: 32, halign: 'center', fillColor: PDF_THEME.redSoftBg },
    ],
    head: [[
      'Ringkasan Leger Nilai Akhir',
      'Mapel Aktif / Terisi',
      'Rata-Rata Kelas',
      'Rata Tertinggi',
      'Rata Terendah',
      'Formula Kumulatif',
    ]],
    body: cleanTableRows([[
      `${summary.siswaDinilai} dari ${summary.totalSiswa} siswa memiliki nilai`,
      `${summary.mapelDenganNilai} / ${summary.totalMapelAktif} mapel`,
      String(summary.rataRataKelas),
      String(summary.rataTertinggi),
      String(summary.rataTerendah),
      ledger.formulaLabel,
    ]]),
  });

  let finalY = getLastTableY(doc, afterTableY + 18);

  if (subjectCols.length > 0) {
    const tpSectionY = drawSectionHeading(
      doc,
      'Ringkasan Capaian TP Tertinggi & Terendah Masing-Masing Mata Pelajaran',
      finalY + 7,
      34
    );

    const tpSummaryBody = subjectCols.map((col, idx) => [
      idx + 1,
      `${col.subject.namaMapel} (${col.subject.kodeMapel})`,
      String(col.kktp),
      col.rataRataMapel !== null ? String(col.rataRataMapel) : '-',
      col.classTpTertinggi
        ? `${col.classTpTertinggi.kodeTp} (${col.classTpTertinggi.rataNilai}) — ${col.classTpTertinggi.deskripsi}`
        : 'Belum ada data butir TP',
      col.classTpTerendah
        ? `${col.classTpTerendah.kodeTp} (${col.classTpTerendah.rataNilai}) — ${col.classTpTerendah.deskripsi}`
        : col.classTpTertinggi
          ? 'Hanya 1 TP terukur'
          : '-',
    ]);

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(isWide ? 7.1 : 6.6, isWide ? 1.6 : 1.1),
      startY: tpSectionY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: isWide ? 8.5 : 7.5, halign: 'center', fontStyle: 'bold' },
        { weight: 1.7, min: isWide ? 38 : 26, max: 52, halign: 'left', fontStyle: 'bold' },
        { fixed: isWide ? 13 : 11.5, halign: 'center' },
        { fixed: isWide ? 13.5 : 11.5, halign: 'center', fontStyle: 'bold' },
        { weight: 3.2, min: 44, halign: 'left' },
        { weight: 3.2, min: 44, halign: 'left' },
      ],
      head: [[
        'No',
        'Mata Pelajaran',
        'KKTP',
        'Rata',
        'TP Tertinggi Kelas (Skor & Deskripsi)',
        'TP Terendah Kelas (Skor & Deskripsi)',
      ]],
      body: cleanTableRows(tpSummaryBody),
    });

    finalY = getLastTableY(doc, tpSectionY + 24);
  }

  drawSignatureBlock(
    doc,
    schoolProfile,
    finalY + 2,
    rombel
      ? {
          roleLabel: 'Wali Kelas',
          nama: rombel.waliKelasNama || '',
          nbm: rombel.waliKelasNbm || '',
        }
      : undefined
  );
  addPageFooters(doc, paperSize);

  const safeRombel = (rombel?.namaRombel || 'Kelas').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Leger_Nilai_Akhir_SLM_ASAS_${safeRombel}_${paperSize}.pdf`);
}

export function generateTpExtremesPerSubjectPdf(params: {
  schoolProfile: SchoolProfile | null;
  ledger: ClassFinalLedgerReport;
  paperSize: PaperSize;
  orientation?: PaperOrientation;
}): void {
  const { schoolProfile, ledger, paperSize, orientation = 'landscape' } = params;
  const rombel = ledger.rombel;

  const doc = createPdfDoc(paperSize, orientation);

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const subtitle = rombel
    ? `Rombel: ${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})  •  Wali Kelas: ${
        rombel.waliKelasNama || '-'
      }  •  TP ${schoolProfile?.tahunPelajaran || rombel.tahunPelajaran} Sem. ${
        schoolProfile?.semester || rombel.semester
      }`
    : 'Rekap Nilai TP Tertinggi dan TP Terendah Masing-Masing Mata Pelajaran';

  const startY = drawKopSurat(
    doc,
    schoolProfile,
    'Laporan Nilai TP Tertinggi & TP Terendah per Mata Pelajaran',
    subtitle
  );

  const cols = ledger.subjectColumns;

  const bodyRows = cols.map((col, idx) => [
    idx + 1,
    col.subject.kodeMapel,
    col.subject.namaMapel,
    String(col.kktp),
    col.totalTpDinilai > 0 ? String(col.totalTpDinilai) : '-',
    col.rataRataMapel !== null ? String(col.rataRataMapel) : '-',
    col.classTpTertinggi
      ? `${col.classTpTertinggi.kodeTp} (${col.classTpTertinggi.rataNilai}) — ${col.classTpTertinggi.deskripsi}`
      : 'Belum ada data butir soal TP',
    col.classTpTerendah
      ? `${col.classTpTerendah.kodeTp} (${col.classTpTerendah.rataNilai}) — ${col.classTpTerendah.deskripsi}`
      : col.classTpTertinggi
        ? 'Hanya 1 TP terukur'
        : '-',
    col.selisihTp !== null ? String(col.selisihTp) : '-',
  ]);

  renderBalancedTable(doc, {
    ...getPrimaryTableStyles(isWide ? 7.1 : 6.5, isWide ? 1.5 : 1.0),
    startY,
    margin: tableMargin,
    tableWidth: contentWidth,
    colSpecs: [
      { fixed: isWide ? 8 : 7, halign: 'center', fontStyle: 'bold' }, // No
      { fixed: isWide ? 15 : 13.5, halign: 'center', fontStyle: 'bold' }, // Kode
      { weight: 1.55, min: isWide ? 34 : 23, max: 46, halign: 'left', fontStyle: 'bold' }, // Mapel
      { fixed: isWide ? 12 : 11.5, halign: 'center' }, // KKTP
      { fixed: isWide ? 11.5 : 10.5, halign: 'center' }, // Jml TP
      { fixed: isWide ? 13 : 11.5, halign: 'center', fontStyle: 'bold' }, // Rata
      { weight: 3.2, min: 42, halign: 'left' }, // TP Tertinggi
      { weight: 3.2, min: 42, halign: 'left' }, // TP Terendah
      { fixed: isWide ? 14 : 12.5, halign: 'center', fontStyle: 'bold' }, // Selisih
    ],
    head: [[
      'No',
      'Kode',
      'Mata Pelajaran',
      'KKTP',
      'Jml\nTP',
      'Rata\nAkhir',
      'TP Tertinggi Kelas (Kode, Nilai & Deskripsi)',
      'TP Terendah Kelas (Kode, Nilai & Deskripsi)',
      'Selisih',
    ]],
    body: cleanTableRows(
      bodyRows.length > 0
        ? bodyRows
        : [['-', '-', 'Belum ada mata pelajaran aktif pada rombel ini.', '-', '-', '-', '-', '-', '-']]
    ),
    didParseCell: (data) => {
      if (data.section === 'body' && cols[data.row.index]) {
        const col = cols[data.row.index];
        if (data.column.index === 7 && col.classTpTerendah && col.classTpTerendah.rataNilai < col.kktp) {
          data.cell.styles.textColor = [185, 28, 28];
        }
        if (data.column.index === 6 && col.classTpTertinggi) {
          data.cell.styles.textColor = [6, 95, 70];
        }
      }
    },
  });

  const afterMainY = ensureSpace(doc, getLastTableY(doc, startY + 28) + 6.5, 24);

  // Compute summary metrics across all subjects
  const subjectsWithTp = cols.filter((c) => c.classTpTertinggi !== null);
  const subjectsWithGap = cols.filter((c) => c.selisihTp !== null);
  const avgGap =
    subjectsWithGap.length > 0
      ? (
          Math.round(
            (subjectsWithGap.reduce((acc, c) => acc + (c.selisihTp ?? 0), 0) /
              subjectsWithGap.length) *
              10
          ) / 10
        ).toFixed(1)
      : '-';

  const bestSubjectTp = subjectsWithTp.reduce<{
    kodeMapel: string;
    kodeTp: string;
    nilai: number;
  } | null>((best, col) => {
    const tp = col.classTpTertinggi;
    if (!tp) return best;
    if (!best || tp.rataNilai > best.nilai) {
      return { kodeMapel: col.subject.kodeMapel, kodeTp: tp.kodeTp, nilai: tp.rataNilai };
    }
    return best;
  }, null);

  const lowestSubjectTp = cols.reduce<{
    kodeMapel: string;
    kodeTp: string;
    nilai: number;
  } | null>((worst, col) => {
    const tp = col.classTpTerendah || col.classTpTertinggi;
    if (!tp) return worst;
    if (!worst || tp.rataNilai < worst.nilai) {
      return { kodeMapel: col.subject.kodeMapel, kodeTp: tp.kodeTp, nilai: tp.rataNilai };
    }
    return worst;
  }, null);

  const belowKktpTpCount = cols.filter(
    (c) => c.classTpTerendah && c.classTpTerendah.rataNilai < c.kktp
  ).length;

  renderBalancedTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.4 : 6.8, isWide ? 1.8 : 1.2),
    startY: afterMainY,
    margin: tableMargin,
    tableWidth: contentWidth,
    colSpecs: [
      { weight: 2.3, min: 42, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.5, min: 28, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.5, min: 28, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.1, min: 22, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.1, min: 22, halign: 'center', fillColor: PDF_THEME.white },
    ],
    head: [[
      'Ringkasan Capaian TP Semua Mapel',
      'TP Tertinggi Terbaik',
      'TP Terendah Prioritas',
      'Mapel TP < KKTP',
      'Rata Selisih TP',
    ]],
    body: cleanTableRows([[
      `${subjectsWithTp.length} dari ${cols.length} mapel memiliki data TP terukur`,
      bestSubjectTp
        ? `${bestSubjectTp.kodeMapel} · ${bestSubjectTp.kodeTp} (${bestSubjectTp.nilai})`
        : '-',
      lowestSubjectTp
        ? `${lowestSubjectTp.kodeMapel} · ${lowestSubjectTp.kodeTp} (${lowestSubjectTp.nilai})`
        : '-',
      `${belowKktpTpCount} mapel`,
      avgGap !== '-' ? `${avgGap} poin` : '-',
    ]]),
  });

  let finalY = getLastTableY(doc, afterMainY + 18);

  // Optional Section 2: Per-Student TP Tertinggi & Terendah across subjects (roomy chunks so zero overlap)
  const subjectsWithStudentTp = cols.filter((c) => c.classTpTertinggi !== null);
  const studentsWithAnyTp = ledger.rows.filter((r) =>
    subjectsWithStudentTp.some((c) => r.scoresBySubjectId[c.subject.id]?.tpTertinggi !== null)
  );

  if (subjectsWithStudentTp.length > 0 && studentsWithAnyTp.length > 0) {
    const maxColsPerChunk = isWide ? 7 : 4;
    for (let offset = 0; offset < subjectsWithStudentTp.length; offset += maxColsPerChunk) {
      const matrixCols = subjectsWithStudentTp.slice(offset, offset + maxColsPerChunk);
      const partLabel =
        subjectsWithStudentTp.length > maxColsPerChunk
          ? ` (Bagian ${Math.floor(offset / maxColsPerChunk) + 1})`
          : '';
      const sec2Y = drawSectionHeading(
        doc,
        `Rincian Nilai TP Tertinggi (T) & TP Terendah (R) Per Peserta Didik${partLabel}`,
        finalY + 7,
        36
      );

      const matrixHead = [
        'No',
        'Nama Peserta Didik',
        ...matrixCols.map((c) => `${c.subject.kodeMapel}\n(T / R)`),
      ];

      const matrixBody = studentsWithAnyTp.map((st, idx) => [
        idx + 1,
        st.namaLengkap,
        ...matrixCols.map((c) => {
          const sc = st.scoresBySubjectId[c.subject.id];
          if (!sc?.tpTertinggi) return '-';
          const highStr = `T: ${sc.tpTertinggi.kodeTp} (${sc.tpTertinggi.nilai})`;
          const lowStr = sc.tpTerendah ? `\nR: ${sc.tpTerendah.kodeTp} (${sc.tpTerendah.nilai})` : '';
          return `${highStr}${lowStr}`;
        }),
      ]);

      const matrixSpecs: PdfColSpec[] = [
        { fixed: isWide ? 8.5 : 7.5, halign: 'center', fontStyle: 'bold' },
        { weight: 1.9, min: isWide ? 36 : 30, max: 50, halign: 'left' },
        ...matrixCols.map((): PdfColSpec => ({ weight: 1.25, min: 26, halign: 'center' })),
      ];

      renderBalancedTable(doc, {
        ...getPrimaryTableStyles(isWide ? 6.8 : 6.5, isWide ? 1.3 : 1.0),
        startY: sec2Y,
        margin: tableMargin,
        tableWidth: contentWidth,
        colSpecs: matrixSpecs,
        head: [cleanTableRows([matrixHead])[0]],
        body: cleanTableRows(matrixBody),
      });

      finalY = getLastTableY(doc, sec2Y + 24);
    }
  }

  drawSignatureBlock(
    doc,
    schoolProfile,
    finalY + 2,
    rombel
      ? {
          roleLabel: 'Wali Kelas',
          nama: rombel.waliKelasNama || '',
          nbm: rombel.waliKelasNbm || '',
        }
      : undefined
  );
  addPageFooters(doc, paperSize);

  const safeRombel = (rombel?.namaRombel || 'Kelas').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Laporan_TP_Tertinggi_Terendah_${safeRombel}_${paperSize}.pdf`);
}

export function generateRombelCurriculumTargetPdf(params: {
  schoolProfile: SchoolProfile | null;
  report: RombelCurriculumTargetReport;
  paperSize: PaperSize;
  orientation?: PaperOrientation;
}): void {
  const { schoolProfile, report, paperSize, orientation = 'landscape' } = params;
  const rombel = report.rombel;

  const doc = createPdfDoc(paperSize, orientation);

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const subtitle = rombel
    ? `Rombel: ${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})  •  Wali Kelas: ${
        rombel.waliKelasNama || '-'
      }  •  TP ${schoolProfile?.tahunPelajaran || rombel.tahunPelajaran} (${report.semesterLabel})`
    : `Analisis Pencapaian Target Kurikulum, Daya Serap & Taraf Serap (${report.semesterLabel})`;

  let cursorY = drawKopSurat(
    doc,
    schoolProfile,
    'Laporan Pencapaian Target Kurikulum, Daya Serap & Taraf Serap',
    subtitle
  );

  const { summary } = report;

  if (isWide) {
    // Landscape A4/F4: unified 15-column layout with widened numeric columns
    const headRow = [
      'No',
      'Mata Pelajaran',
      'Guru Mapel',
      'KKTP',
      'Target',
      'Laksana',
      'PTK\n(%)',
      'Tuntas/\nSiswa',
      'Rata\n(NR)',
      'Tuntas\nKKTP %',
      'Daya\nSerap %',
      'Taraf\nSerap %',
      'Skala\n10',
      'Pred.',
      'Kategori & Tindak Lanjut',
    ];

    const bodyRows = report.rows.map((r, idx) => [
      idx + 1,
      `${r.subject.namaMapel} (${r.subject.kodeMapel})`,
      r.guruMapelNama,
      String(r.kktp),
      String(r.targetBasisCount),
      String(r.terlaksanaBasisCount),
      `${r.ptkPersen}%`,
      r.siswaDinilai > 0 ? `${r.siswaTuntas}/${r.siswaDinilai}` : '-',
      r.siswaDinilai > 0 ? String(r.nilaiRataKelas) : '-',
      r.siswaDinilai > 0 ? `${r.ketuntasanKktpPersen}%` : '-',
      r.siswaDinilai > 0 ? `${r.dayaSerapAcuanPersen}%` : '-',
      r.siswaDinilai > 0 ? `${r.tarafSerapPersen}%` : '-',
      r.siswaDinilai > 0 ? r.tarafSerapSkala10.toFixed(2) : '-',
      r.predikat,
      `${r.kategori} — ${r.rekomendasi}`,
    ]);

    const totalAvgRow = [
      '',
      'RATA-RATA / TOTAL ROMBEL',
      '',
      '',
      String(summary.totalTargetBasis),
      String(summary.totalTerlaksanaBasis),
      `${summary.rataPtkPersen}%`,
      `${summary.mapelTuntasKlasikal}/${summary.mapelDenganData} Mpl`,
      String(summary.rataNilaiKelas),
      `${summary.rataKetuntasanKktpPersen}%`,
      `${summary.rataDayaSerapAcuanPersen}%`,
      `${summary.rataTarafSerapPersen}%`,
      summary.rataTarafSerapSkala10.toFixed(2),
      summary.predikatKeseluruhan,
      `${summary.kategoriKeseluruhan} (A:${summary.distribusiPredikat.A}, B:${summary.distribusiPredikat.B}, C:${summary.distribusiPredikat.C}, D:${summary.distribusiPredikat.D})`,
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(6.6, 1.0),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: 7.5, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 2.0, min: 32, max: 44, halign: 'left', fontStyle: 'bold' }, // Mapel
        { weight: 1.4, min: 22, max: 32, halign: 'left' }, // Guru
        { fixed: 11.5, halign: 'center' }, // KKTP
        { fixed: 12, halign: 'center' }, // Target
        { fixed: 13.5, halign: 'center' }, // Laksana
        { fixed: 13.5, halign: 'center', fontStyle: 'bold' }, // PTK
        { fixed: 16.5, halign: 'center' }, // Tuntas/Siswa
        { fixed: 12, halign: 'center' }, // NR
        { fixed: 14.5, halign: 'center' }, // Tuntas KKTP %
        { fixed: 15, halign: 'center', fontStyle: 'bold' }, // Daya Serap
        { fixed: 15, halign: 'center', fontStyle: 'bold' }, // Taraf Serap
        { fixed: 12.5, halign: 'center' }, // Skala 10
        { fixed: 10.5, halign: 'center', fontStyle: 'bold' }, // Pred
        { weight: 2.8, min: 40, halign: 'left', fontSize: 6.2 }, // Kategori
      ],
      head: [cleanTableRows([headRow])[0]],
      body: cleanTableRows(bodyRows.length > 0 ? [...bodyRows, totalAvgRow] : [totalAvgRow]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === bodyRows.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 28);
  } else {
    // Portrait A4/F4: split 15 columns into 2 roomy, crystal-clear tables with ZERO horizontal squeezing
    cursorY = drawSectionHeading(
      doc,
      'Bagian 1: Pencapaian Target Kurikulum (PTK) & Ketuntasan Kelas',
      cursorY,
      32
    );

    const part1Body = report.rows.map((r, idx) => [
      idx + 1,
      `${r.subject.namaMapel} (${r.subject.kodeMapel})`,
      r.guruMapelNama,
      String(r.kktp),
      String(r.targetBasisCount),
      String(r.terlaksanaBasisCount),
      `${r.ptkPersen}%`,
      r.siswaDinilai > 0 ? `${r.siswaTuntas}/${r.siswaDinilai}` : '-',
      r.siswaDinilai > 0 ? String(r.nilaiRataKelas) : '-',
    ]);

    const part1Total = [
      '',
      'RATA-RATA / TOTAL ROMBEL',
      '',
      '',
      String(summary.totalTargetBasis),
      String(summary.totalTerlaksanaBasis),
      `${summary.rataPtkPersen}%`,
      `${summary.mapelTuntasKlasikal}/${summary.mapelDenganData} Mpl`,
      String(summary.rataNilaiKelas),
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(7.1, 1.2),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: 8, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 2.3, min: 36, halign: 'left', fontStyle: 'bold' }, // Mapel
        { weight: 1.6, min: 26, halign: 'left' }, // Guru
        { fixed: 12.5, halign: 'center' }, // KKTP
        { fixed: 13.5, halign: 'center' }, // Target
        { fixed: 14.5, halign: 'center' }, // Laksana
        { fixed: 15, halign: 'center', fontStyle: 'bold' }, // PTK %
        { fixed: 19, halign: 'center' }, // Tuntas / Siswa
        { fixed: 14, halign: 'center', fontStyle: 'bold' }, // Rata NR
      ],
      head: [[
        'No',
        'Mata Pelajaran',
        'Guru Mapel',
        'KKTP',
        'Target',
        'Laksana',
        'PTK\n(%)',
        'Tuntas /\nSiswa',
        'Rata\n(NR)',
      ]],
      body: cleanTableRows(part1Body.length > 0 ? [...part1Body, part1Total] : [part1Total]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === part1Body.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 28) + 6.5;

    cursorY = drawSectionHeading(
      doc,
      'Bagian 2: Analisis Daya Serap, Taraf Serap & Tindak Lanjut',
      cursorY,
      34
    );

    const part2Body = report.rows.map((r, idx) => [
      idx + 1,
      `${r.subject.namaMapel} (${r.subject.kodeMapel})`,
      r.siswaDinilai > 0 ? `${r.ketuntasanKktpPersen}%` : '-',
      r.siswaDinilai > 0 ? `${r.dayaSerapAcuanPersen}%` : '-',
      r.siswaDinilai > 0 ? `${r.tarafSerapPersen}%` : '-',
      r.siswaDinilai > 0 ? r.tarafSerapSkala10.toFixed(2) : '-',
      r.predikat,
      `${r.kategori} — ${r.rekomendasi}`,
    ]);

    const part2Total = [
      '',
      'RATA-RATA / TOTAL ROMBEL',
      `${summary.rataKetuntasanKktpPersen}%`,
      `${summary.rataDayaSerapAcuanPersen}%`,
      `${summary.rataTarafSerapPersen}%`,
      summary.rataTarafSerapSkala10.toFixed(2),
      summary.predikatKeseluruhan,
      `${summary.kategoriKeseluruhan} (A:${summary.distribusiPredikat.A}, B:${summary.distribusiPredikat.B}, C:${summary.distribusiPredikat.C}, D:${summary.distribusiPredikat.D})`,
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(7.0, 1.15),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: 8, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 1.9, min: 32, halign: 'left', fontStyle: 'bold' }, // Mapel
        { fixed: 16, halign: 'center' }, // Tuntas KKTP %
        { fixed: 16, halign: 'center', fontStyle: 'bold' }, // Daya Serap %
        { fixed: 16, halign: 'center', fontStyle: 'bold' }, // Taraf Serap %
        { fixed: 13.5, halign: 'center' }, // Skala 10
        { fixed: 12, halign: 'center', fontStyle: 'bold' }, // Predikat
        { weight: 2.8, min: 46, halign: 'left' }, // Kategori & Tindak Lanjut
      ],
      head: [[
        'No',
        'Mata Pelajaran',
        'Tuntas\nKKTP %',
        'Daya\nSerap %',
        'Taraf\nSerap %',
        'Skala\n10',
        'Pred.',
        'Kategori & Tindak Lanjut',
      ]],
      body: cleanTableRows(part2Body.length > 0 ? [...part2Body, part2Total] : [part2Total]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === part2Body.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 28);
  }

  const afterTableY = ensureSpace(doc, cursorY + 6.5, 24);

  renderBalancedTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.3 : 6.6, isWide ? 1.6 : 1.0),
    startY: afterTableY,
    margin: tableMargin,
    tableWidth: contentWidth,
    colSpecs: [
      { weight: 2.4, min: 38, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 0.95, min: 15, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.35, min: 22, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.5, min: 24, halign: 'center', fillColor: PDF_THEME.white },
    ],
    head: [[
      'Ringkasan Capaian Kurikulum Rombel',
      'Rata\nPTK',
      'Rata\nNilai (NR)',
      'Tuntas\nKKTP',
      'Daya\nSerap',
      'Taraf\nSerap',
      'Predikat\nMutu',
    ]],
    body: cleanTableRows([[
      `${summary.mapelDenganData} dari ${summary.totalMapelAktif} Mapel terukur (${summary.mapelTuntasKlasikal} tuntas klasikal >= 85%)`,
      `${summary.rataPtkPersen}%`,
      String(summary.rataNilaiKelas),
      `${summary.rataKetuntasanKktpPersen}%`,
      `${summary.rataDayaSerapAcuanPersen}%`,
      `${summary.rataTarafSerapPersen}% (${summary.rataTarafSerapSkala10.toFixed(2)}/10)`,
      `${summary.predikatKeseluruhan} — ${summary.kategoriKeseluruhan}`,
    ]]),
  });

  let finalY = getLastTableY(doc, afterTableY + 18) + 4.5;

  const regNote =
    `Dasar Regulasi: PP 57/2021 jo. PP 4/2022 (SNP), Permendikbudristek 16/2022 (Standar Proses), Permendikbudristek 21/2022 (Standar Penilaian/KKTP), Permendikbudristek 12/2024 & PPA BSKAP 2024. ` +
    `Kaidah Rumus: ${report.formulaLabel} | Basis Target: ${report.targetBasisLabel} | Predikat: A (86–100%), B (71–85%), C (56–70%), D (<= 55%).`;
  finalY = drawNoteLines(
    doc,
    [{ text: regNote, italic: true, fontSize: 7.0, color: PDF_THEME.textMuted }],
    finalY
  );

  drawSignatureBlock(
    doc,
    schoolProfile,
    finalY,
    rombel
      ? {
          roleLabel: 'Wali Kelas',
          nama: rombel.waliKelasNama || '',
          nbm: rombel.waliKelasNbm || '',
        }
      : undefined
  );
  addPageFooters(doc, paperSize);

  const safeRombel = (rombel?.namaRombel || 'Kelas').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Laporan_Target_DayaSerap_TarafSerap_${safeRombel}_${paperSize}.pdf`);
}

export function generateSchoolCurriculumTargetPdf(params: {
  schoolProfile: SchoolProfile | null;
  report: SchoolCurriculumTargetReport;
  paperSize: PaperSize;
  orientation?: PaperOrientation;
}): void {
  const { schoolProfile, report, paperSize, orientation = 'landscape' } = params;
  const doc = createPdfDoc(paperSize, orientation);

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const subtitle = `Rekapitulasi Seluruh Satuan Pendidikan (${report.summary.totalRombel} Rombel • ${
    report.summary.totalMapel
  } Mapel)  •  TP ${schoolProfile?.tahunPelajaran || '2026/2027'} (${report.semesterLabel})`;

  let cursorY = drawKopSurat(
    doc,
    schoolProfile,
    'Rekapitulasi Pencapaian Target Kurikulum, Daya Serap & Taraf Serap Sekolah',
    subtitle
  );

  const { summary } = report;

  if (isWide) {
    const headRow = [
      'No',
      'Mata Pelajaran',
      'Rombel\nTerisi',
      'Target',
      'Laksana',
      'Rata\nPTK %',
      'Rata\nNR',
      'Tuntas\nKKTP %',
      'Daya\nSerap %',
      'Taraf\nSerap %',
      'Skala\n10',
      'Pred.',
      'Kategori & Rekomendasi',
    ];

    const bodyRows = report.subjectRows.map((s, idx) => [
      idx + 1,
      `${s.subject.namaMapel} (${s.subject.kodeMapel})`,
      `${s.jumlahRombelTerisi}/${s.jumlahRombelAktif}`,
      String(s.totalTargetBasis),
      String(s.totalTerlaksanaBasis),
      `${s.rataPtkPersen}%`,
      s.jumlahRombelTerisi > 0 ? String(s.rataNilaiKelas) : '-',
      s.jumlahRombelTerisi > 0 ? `${s.rataKetuntasanKktpPersen}%` : '-',
      s.jumlahRombelTerisi > 0 ? `${s.rataDayaSerapAcuanPersen}%` : '-',
      s.jumlahRombelTerisi > 0 ? `${s.rataTarafSerapPersen}%` : '-',
      s.jumlahRombelTerisi > 0 ? s.rataTarafSerapSkala10.toFixed(2) : '-',
      s.predikat,
      `${s.kategori} — ${s.rekomendasi}`,
    ]);

    const totalRow = [
      '',
      'RATA-RATA SATUAN PENDIDIKAN',
      `${summary.mapelTerukur}/${summary.totalMapel}`,
      '',
      '',
      `${summary.rataPtkSekolah}%`,
      String(summary.rataNilaiSekolah),
      `${summary.rataKetuntasanSekolah}%`,
      `${summary.rataDayaSerapSekolah}%`,
      `${summary.rataTarafSerapSekolah}%`,
      summary.rataTarafSerapSkala10.toFixed(2),
      summary.predikatSekolah,
      `${summary.kategoriSekolah} (A:${summary.distribusiPredikat.A}, B:${summary.distribusiPredikat.B}, C:${summary.distribusiPredikat.C}, D:${summary.distribusiPredikat.D})`,
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(6.8, 1.15),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: 8, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 2.1, min: 38, max: 52, halign: 'left', fontStyle: 'bold' }, // Mapel
        { fixed: 15.5, halign: 'center' }, // Rombel Terisi
        { fixed: 12.5, halign: 'center' }, // Target
        { fixed: 14, halign: 'center' }, // Laksana
        { fixed: 14.5, halign: 'center', fontStyle: 'bold' }, // PTK
        { fixed: 13, halign: 'center' }, // NR
        { fixed: 15, halign: 'center' }, // Tuntas KKTP
        { fixed: 15.5, halign: 'center', fontStyle: 'bold' }, // Daya Serap
        { fixed: 15.5, halign: 'center', fontStyle: 'bold' }, // Taraf Serap
        { fixed: 12.5, halign: 'center' }, // Skala 10
        { fixed: 11, halign: 'center', fontStyle: 'bold' }, // Pred
        { weight: 3.0, min: 46, halign: 'left', fontSize: 6.4 }, // Kategori
      ],
      head: [cleanTableRows([headRow])[0]],
      body: cleanTableRows(bodyRows.length > 0 ? [...bodyRows, totalRow] : [totalRow]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === bodyRows.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 28);
  } else {
    // Portrait A4/F4: split 13 columns into 2 roomy tables
    cursorY = drawSectionHeading(
      doc,
      'Bagian 1: Rekapitulasi Target Kurikulum & Rata-Rata Nilai Sekolah',
      cursorY,
      32
    );

    const part1Body = report.subjectRows.map((s, idx) => [
      idx + 1,
      `${s.subject.namaMapel} (${s.subject.kodeMapel})`,
      `${s.jumlahRombelTerisi}/${s.jumlahRombelAktif}`,
      String(s.totalTargetBasis),
      String(s.totalTerlaksanaBasis),
      `${s.rataPtkPersen}%`,
      s.jumlahRombelTerisi > 0 ? String(s.rataNilaiKelas) : '-',
    ]);

    const part1Total = [
      '',
      'RATA-RATA SATUAN PENDIDIKAN',
      `${summary.mapelTerukur}/${summary.totalMapel}`,
      '',
      '',
      `${summary.rataPtkSekolah}%`,
      String(summary.rataNilaiSekolah),
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(7.4, 1.4),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: 9, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 3.0, min: 52, halign: 'left', fontStyle: 'bold' }, // Mapel
        { fixed: 21, halign: 'center' }, // Rombel Terisi
        { fixed: 17, halign: 'center' }, // Target
        { fixed: 18, halign: 'center' }, // Laksana
        { fixed: 19, halign: 'center', fontStyle: 'bold' }, // Rata PTK %
        { fixed: 17, halign: 'center', fontStyle: 'bold' }, // Rata NR
      ],
      head: [[
        'No',
        'Mata Pelajaran',
        'Rombel\nTerisi',
        'Target',
        'Laksana',
        'Rata\nPTK %',
        'Rata\nNR',
      ]],
      body: cleanTableRows(part1Body.length > 0 ? [...part1Body, part1Total] : [part1Total]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === part1Body.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 28) + 6.5;

    cursorY = drawSectionHeading(
      doc,
      'Bagian 2: Rekapitulasi Daya Serap, Taraf Serap & Rekomendasi Sekolah',
      cursorY,
      34
    );

    const part2Body = report.subjectRows.map((s, idx) => [
      idx + 1,
      `${s.subject.namaMapel} (${s.subject.kodeMapel})`,
      s.jumlahRombelTerisi > 0 ? `${s.rataKetuntasanKktpPersen}%` : '-',
      s.jumlahRombelTerisi > 0 ? `${s.rataDayaSerapAcuanPersen}%` : '-',
      s.jumlahRombelTerisi > 0 ? `${s.rataTarafSerapPersen}%` : '-',
      s.jumlahRombelTerisi > 0 ? s.rataTarafSerapSkala10.toFixed(2) : '-',
      s.predikat,
      `${s.kategori} — ${s.rekomendasi}`,
    ]);

    const part2Total = [
      '',
      'RATA-RATA SATUAN PENDIDIKAN',
      `${summary.rataKetuntasanSekolah}%`,
      `${summary.rataDayaSerapSekolah}%`,
      `${summary.rataTarafSerapSekolah}%`,
      summary.rataTarafSerapSkala10.toFixed(2),
      summary.predikatSekolah,
      `${summary.kategoriSekolah} (A:${summary.distribusiPredikat.A}, B:${summary.distribusiPredikat.B}, C:${summary.distribusiPredikat.C}, D:${summary.distribusiPredikat.D})`,
    ];

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(7.0, 1.15),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: 8, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 1.9, min: 32, halign: 'left', fontStyle: 'bold' }, // Mapel
        { fixed: 16, halign: 'center' }, // Tuntas KKTP %
        { fixed: 16, halign: 'center', fontStyle: 'bold' }, // Daya Serap %
        { fixed: 16, halign: 'center', fontStyle: 'bold' }, // Taraf Serap %
        { fixed: 13.5, halign: 'center' }, // Skala 10
        { fixed: 12, halign: 'center', fontStyle: 'bold' }, // Pred
        { weight: 2.8, min: 46, halign: 'left' }, // Kategori & Rekomendasi
      ],
      head: [[
        'No',
        'Mata Pelajaran',
        'Tuntas\nKKTP %',
        'Daya\nSerap %',
        'Taraf\nSerap %',
        'Skala\n10',
        'Pred.',
        'Kategori & Rekomendasi',
      ]],
      body: cleanTableRows(part2Body.length > 0 ? [...part2Body, part2Total] : [part2Total]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === part2Body.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 28);
  }

  let finalY = cursorY + 4.5;

  const regNote =
    `Dasar Regulasi: PP 57/2021 jo. PP 4/2022 (SNP), Permendikbudristek 16/2022, Permendikbudristek 21/2022 (KKTP), Permendikbudristek 12/2024 & PPA BSKAP 2024. ` +
    `Basis Target: ${report.targetBasisLabel} | Basis Daya Serap: ${report.dayaSerapBasisLabel} | Predikat: A (86–100%), B (71–85%), C (56–70%), D (<= 55%).`;
  finalY = drawNoteLines(
    doc,
    [{ text: regNote, italic: true, fontSize: 7.0, color: PDF_THEME.textMuted }],
    finalY
  );

  // Clean 2-column school-level sign-off (Kepala Sekolah & National Curriculum Manager, no duplicate)
  drawSignatureBlock(doc, schoolProfile, finalY);
  addPageFooters(doc, paperSize);

  doc.save(`Rekap_Target_DayaSerap_TarafSerap_Sekolah_${paperSize}.pdf`);
}

export function generateStudentTpScoresPdf(params: {
  schoolProfile: SchoolProfile | null;
  report: SubjectFinalGradeReport;
  paperSize: PaperSize;
  orientation?: PaperOrientation;
  guruMapel?: { nama: string; nbm: string };
}): void {
  const { schoolProfile, report, paperSize, orientation = 'landscape', guruMapel } = params;
  const rombel = report.rombel;
  const subject = report.subject;
  const kktp = report.kktp || 75;
  const tpList = report.summary.classTpList;

  const doc = createPdfDoc(paperSize, orientation);
  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const resolvedGm =
    guruMapel && guruMapel.nama.trim()
      ? { nama: guruMapel.nama.trim(), nbm: guruMapel.nbm.trim() }
      : resolveGuruMapel({
          subject,
          rombelId: rombel?.id,
          fallbackRombel: rombel,
        });

  const subtitle =
    rombel && subject
      ? `Rombel: ${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})  •  Mapel: ${subject.namaMapel}${
          resolvedGm.nama ? `  •  Guru Mapel: ${resolvedGm.nama}` : ''
        }  •  KKTP ${kktp}`
      : 'Laporan Capaian Nilai Tiap Tujuan Pembelajaran (TP) Peserta Didik';

  let cursorY = drawKopSurat(
    doc,
    schoolProfile,
    'Laporan Capaian Nilai Tiap Tujuan Pembelajaran (TP) Siswa',
    subtitle
  );

  // Split TP columns into safe chunks so wide TP sets never crowd or overlap
  const maxTpPerChunk = isWide ? 10 : 5;
  const tpChunks: typeof tpList[] = [];
  if (tpList.length === 0) {
    tpChunks.push([]);
  } else {
    for (let i = 0; i < tpList.length; i += maxTpPerChunk) {
      tpChunks.push(tpList.slice(i, i + maxTpPerChunk));
    }
  }

  // Pre-compute student TP lookup maps and per-student TP averages
  const studentMeta = report.rows.map((r) => {
    const byCode = new Map(r.tpScores.map((t) => [t.kodeTp, t]));
    const tpCount = r.tpScores.length;
    const rataTp =
      tpCount > 0
        ? Math.round((r.tpScores.reduce((acc, t) => acc + t.nilai, 0) / tpCount) * 10) / 10
        : null;
    const tuntasTp = r.tpScores.filter((t) => t.nilai >= kktp).length;
    return { row: r, byCode, tpCount, rataTp, tuntasTp };
  });

  const allStudentRataTp = studentMeta
    .map((m) => m.rataTp)
    .filter((v): v is number => v !== null);
  const overallClassRataTp =
    allStudentRataTp.length > 0
      ? Math.round(
          (allStudentRataTp.reduce((acc, v) => acc + v, 0) / allStudentRataTp.length) * 10
        ) / 10
      : null;

  // Bagian 1: Matriks Nilai Tiap TP per Peserta Didik
  tpChunks.forEach((chunk, chunkIdx) => {
    const isLastChunk = chunkIdx === tpChunks.length - 1;
    const hasTpCols = chunk.length > 0;
    const compactHeader = chunk.length >= (isWide ? 6 : 4);

    if (tpChunks.length > 1) {
      const heading = hasTpCols
        ? `Bagian 1.${chunkIdx + 1}: Matriks Nilai Siswa per TP (${chunk[0].kodeTp} s.d. ${
            chunk[chunk.length - 1].kodeTp
          })`
        : 'Bagian 1: Matriks Nilai Siswa per TP';
      cursorY = drawSectionHeading(doc, heading, chunkIdx === 0 ? cursorY : cursorY + 6, 32);
    }

    const tpHeaders = hasTpCols
      ? chunk.map((tp) => (compactHeader ? tp.kodeTp.replace(/\./g, '\n') : tp.kodeTp))
      : ['Nilai TP'];

    const headRow = [
      'No',
      'NIS',
      'Nama Peserta Didik',
      ...tpHeaders,
      ...(isLastChunk ? ['Rata\nTP', 'Tuntas\nTP', 'Nilai\nAkhir', 'Status'] : []),
    ];

    const bodyRows: (string | number)[][] = studentMeta.map((m, idx) => [
      idx + 1,
      m.row.nis || '-',
      m.row.namaLengkap,
      ...(hasTpCols
        ? chunk.map((tp) => {
            const found = m.byCode.get(tp.kodeTp);
            return found ? String(found.nilai) : '-';
          })
        : ['-']),
      ...(isLastChunk
        ? [
            m.rataTp !== null ? String(m.rataTp) : '-',
            m.tpCount > 0 ? `${m.tuntasTp}/${m.tpCount}` : '-',
            m.row.nilaiAkhir !== null ? String(m.row.nilaiAkhir) : '-',
            m.row.status,
          ]
        : []),
    ]);

    // Append class average per TP row at the bottom of each chunk when data exists
    const hasSummaryRow = bodyRows.length > 0 && hasTpCols;
    if (hasSummaryRow) {
      bodyRows.push([
        '',
        '',
        'Rata-Rata Kelas per TP',
        ...chunk.map((tp) => String(tp.rataNilai)),
        ...(isLastChunk
          ? [
              overallClassRataTp !== null ? String(overallClassRataTp) : '-',
              '-',
              report.summary.siswaDinilai > 0 ? String(report.summary.rataRataKelas) : '-',
              `${report.summary.persenKetuntasan}% Tuntas`,
            ]
          : []),
      ]);
    }

    const tpColCount = hasTpCols ? chunk.length : 1;
    const scoreFont =
      tpColCount >= 8 ? (isWide ? 6.7 : 6.1) : tpColCount >= 5 ? (isWide ? 7.2 : 6.4) : isWide ? 7.7 : 7.0;

    const colSpecs: PdfColSpec[] = [
      { fixed: isWide ? 8.5 : 7.5, halign: 'center', fontStyle: 'bold' }, // No
      { fixed: isWide ? 18 : 15, halign: 'center' }, // NIS
      { weight: 2.5, min: isWide ? 38 : 28, halign: 'left' }, // Nama
      ...Array.from({ length: tpColCount }, (): PdfColSpec => ({
        weight: 0.78,
        min: isWide ? 11.5 : 10,
        max: 19,
        halign: 'center',
      })),
      ...(isLastChunk
        ? [
            { fixed: isWide ? 13 : 11, halign: 'center' as const, fontStyle: 'bold' as const }, // Rata TP
            { fixed: isWide ? 14 : 11.5, halign: 'center' as const }, // Tuntas TP
            { fixed: isWide ? 13.5 : 11.5, halign: 'center' as const, fontStyle: 'bold' as const }, // NA
            { weight: 1.35, min: isWide ? 24 : 19, max: 36, halign: 'left' as const, fontStyle: 'bold' as const }, // Status
          ]
        : []),
    ];

    const summaryRowIdx = hasSummaryRow ? bodyRows.length - 1 : -1;

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(scoreFont, isWide ? 1.3 : 0.9),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs,
      head: [cleanTableRows([headRow])[0]],
      body: cleanTableRows(
        bodyRows.length > 0
          ? bodyRows
          : [
              [
                '-',
                '-',
                'Belum ada data peserta didik atau skor butir soal per TP pada mapel ini.',
                ...Array(Math.max(0, headRow.length - 3)).fill('-'),
              ],
            ]
      ),
      didParseCell: (data) => {
        if (data.section !== 'body') return;
        if (hasSummaryRow && data.row.index === summaryRowIdx) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = PDF_THEME.redSoftBg;
          data.cell.styles.lineColor = PDF_THEME.redBorder;
          return;
        }
        if (hasTpCols && data.column.index >= 3 && data.column.index < 3 + chunk.length) {
          const stMeta = studentMeta[data.row.index];
          const tpItem = chunk[data.column.index - 3];
          const sc = stMeta?.byCode.get(tpItem.kodeTp)?.nilai;
          if (sc !== undefined) {
            if (sc < kktp) {
              data.cell.styles.textColor = [185, 28, 28];
              data.cell.styles.fontStyle = 'bold';
            } else {
              data.cell.styles.textColor = [6, 95, 70];
            }
          }
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 25);
  });

  // Bagian 2: Rekapitulasi & Deskripsi Setiap Tujuan Pembelajaran (TP)
  if (tpList.length > 0) {
    cursorY = drawSectionHeading(
      doc,
      `Bagian 2: Rekapitulasi Ketercapaian & Deskripsi Tujuan Pembelajaran (${tpList.length} TP)`,
      cursorY + 6.5,
      34
    );

    const tpDescRows = tpList.map((tp, idx) => [
      idx + 1,
      tp.kodeTp,
      tp.deskripsi,
      String(tp.rataNilai),
      String(tp.nilaiTertinggi),
      String(tp.nilaiTerendah),
      `${tp.tuntasCount}/${tp.jumlahSiswa}`,
      `${tp.persenTuntas}%`,
      tp.rataNilai >= kktp ? 'Memenuhi KKTP' : 'Perlu Penguatan',
    ]);

    renderBalancedTable(doc, {
      ...getPrimaryTableStyles(isWide ? 7.3 : 6.7, isWide ? 1.5 : 1.0),
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      colSpecs: [
        { fixed: isWide ? 8.5 : 7.5, halign: 'center', fontStyle: 'bold' }, // No
        { fixed: isWide ? 19 : 16, halign: 'center', fontStyle: 'bold' }, // Kode TP
        { weight: 3.4, min: isWide ? 60 : 40, halign: 'left' }, // Deskripsi TP
        { fixed: isWide ? 15 : 12.5, halign: 'center', fontStyle: 'bold' }, // Rata Kelas
        { fixed: isWide ? 14 : 11.5, halign: 'center' }, // Tertinggi
        { fixed: isWide ? 14 : 11.5, halign: 'center' }, // Terendah
        { fixed: isWide ? 16 : 13.5, halign: 'center' }, // Tuntas
        { fixed: isWide ? 14.5 : 12, halign: 'center', fontStyle: 'bold' }, // % Tuntas
        { weight: 1.35, min: isWide ? 24 : 20, max: 36, halign: 'left', fontStyle: 'bold' }, // Keterangan
      ],
      head: [[
        'No',
        'Kode TP',
        'Deskripsi Tujuan Pembelajaran (TP)',
        'Rata\nKelas',
        'Tertinggi',
        'Terendah',
        'Tuntas\nKKTP',
        '%\nTuntas',
        'Keterangan',
      ]],
      body: cleanTableRows(tpDescRows),
      didParseCell: (data) => {
        if (data.section === 'body' && tpList[data.row.index]) {
          const tp = tpList[data.row.index];
          if (data.column.index === 3 || data.column.index === 8) {
            data.cell.styles.textColor = tp.rataNilai < kktp ? [185, 28, 28] : [6, 95, 70];
          }
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 25);
  }

  // Ringkasan Analisis Capaian TP (Crimson Red Summary Table)
  const afterTablesY = ensureSpace(doc, cursorY + 6.5, 24);
  const tpBelowKktpCount = tpList.filter((tp) => tp.rataNilai < kktp).length;
  const avgPersenTuntasTp =
    tpList.length > 0
      ? (tpList.reduce((acc, tp) => acc + tp.persenTuntas, 0) / tpList.length).toFixed(1)
      : '0.0';
  const studentsWithTp = studentMeta.filter((m) => m.tpCount > 0).length;

  renderBalancedTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.4 : 6.6, isWide ? 1.5 : 1.0),
    startY: afterTablesY,
    margin: tableMargin,
    tableWidth: contentWidth,
    colSpecs: [
      { weight: 2.1, min: 32, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 15, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.1, min: 16, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.5, min: 22, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.5, min: 22, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.1, min: 16, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.1, min: 16, halign: 'center', fillColor: PDF_THEME.white },
    ],
    head: [[
      'Ringkasan Capaian Nilai TP',
      'Jml TP\nTerukur',
      'Rata\nCapaian TP',
      'TP Tertinggi Kelas',
      'TP Terendah Kelas',
      'TP < KKTP',
      'Rata %\nTuntas TP',
    ]],
    body: cleanTableRows([[
      `${studentsWithTp} dari ${report.summary.totalSiswa} siswa terdata TP`,
      String(tpList.length),
      overallClassRataTp !== null ? String(overallClassRataTp) : '-',
      report.summary.classTpTertinggi
        ? `${report.summary.classTpTertinggi.kodeTp} (${report.summary.classTpTertinggi.rataNilai})`
        : '-',
      report.summary.classTpTerendah
        ? `${report.summary.classTpTerendah.kodeTp} (${report.summary.classTpTerendah.rataNilai})`
        : '-',
      `${tpBelowKktpCount} TP`,
      `${avgPersenTuntasTp}%`,
    ]]),
  });

  const noteY = getLastTableY(doc, afterTablesY + 18) + 4.5;
  const afterNoteY = drawNoteLines(
    doc,
    [
      {
        text: `Keterangan: Nilai tiap TP (skala 0-100) dihitung otomatis dari persentase skor perolehan seluruh butir soal SLM & ASAS yang dipetakan ke kode TP tersebut. Acuan KKTP = ${kktp} (nilai hijau >= ${kktp} memenuhi KKTP, nilai merah < ${kktp} perlu penguatan).`,
        italic: true,
        fontSize: 7.6,
      },
    ],
    noteY
  );

  drawSignatureBlock(doc, schoolProfile, afterNoteY, {
    roleLabel: 'Guru Mata Pelajaran',
    nama: resolvedGm.nama,
    nbm: resolvedGm.nbm,
  });
  addPageFooters(doc, paperSize);

  const safeRombel = (rombel?.namaRombel || 'Kelas').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeSubj = (subject?.kodeMapel || 'Mapel').replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Laporan_Capaian_Nilai_TP_${safeRombel}_${safeSubj}_${paperSize}.pdf`);
}




