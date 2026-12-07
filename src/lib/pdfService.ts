import jsPDF, { GState } from 'jspdf';
import autoTable from 'jspdf-autotable';

const DEFAULT_SCHOOL_LOGO_URL = '/assets/aistudio/LOGO_ALADZKIYA_BARU_fbf292e5.png';
export const OFFICIAL_KOP_SURAT_URL =
  '/assets/aistudio/Screenshot_2026-12-07_at_05-57-34_FORMAT_LAP_EKSTRA.pdf_8b2fa065.png';
import {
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
  centerY: number
): void {
  if (!asset || !asset.imageDataUrl || !asset.imageDataUrl.startsWith('data:image/')) return;
  try {
    const props = doc.getImageProperties(asset.imageDataUrl);
    const natW = props.width || 300;
    const natH = props.height || 120;
    const ratio = natH / natW;

    let drawW = Math.max(12, Math.min(60, Number(asset.widthMm) || 32));
    let drawH = drawW * ratio;
    const maxH = 22;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH / Math.max(0.05, ratio);
    }

    const x = centerX - drawW / 2 + (Number(asset.offsetXMm) || 0);
    const y = centerY - drawH / 2 + (Number(asset.offsetYMm) || 0);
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
  centerY: number
): void {
  if (!stamp || !stamp.enabled || !stamp.imageDataUrl || !stamp.imageDataUrl.startsWith('data:image/')) {
    return;
  }
  try {
    const props = doc.getImageProperties(stamp.imageDataUrl);
    const natW = props.width || 240;
    const natH = props.height || 240;
    const ratio = natH / natW;

    const drawW = Math.max(15, Math.min(55, Number(stamp.sizeMm) || 30));
    const drawH = drawW * ratio;
    const x = centerX - drawW / 2 + (Number(stamp.offsetXMm) || 0);
    const y = centerY - drawH / 2 + (Number(stamp.offsetYMm) || 0);
    const imgFormat = stamp.imageDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
    const opacity = Math.max(0.1, Math.min(1, Number(stamp.opacity) || 0.78));

    doc.saveGraphicsState();
    doc.setGState(new GState({ opacity }));
    doc.addImage(stamp.imageDataUrl, imgFormat, x, y, drawW, drawH);
    doc.restoreGraphicsState();
  } catch {
    // Fallback without GState if environment fails graphics state
    try {
      const drawW = Math.max(15, Math.min(55, Number(stamp.sizeMm) || 30));
      const x = centerX - drawW / 2 + (Number(stamp.offsetXMm) || 0);
      const y = centerY - drawW / 2 + (Number(stamp.offsetYMm) || 0);
      doc.addImage(stamp.imageDataUrl, 'PNG', x, y, drawW, drawW);
    } catch {
      // Ignore unrenderable stamp
    }
  }
}

const PDF_MARGIN_X = 12;
const PDF_MARGIN_TOP = 14;
const PDF_MARGIN_BOTTOM = 16;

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
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=')
    .replace(/Δ/g, 'Delta')
    .replace(/↑/g, 'T:')
    .replace(/↓/g, 'R:')
    .replace(/[✓✔]/g, 'Ya')
    .replace(/[✗✘]/g, 'Tidak');
}

function cleanTableRows(rows: (string | number)[][]): string[][] {
  return rows.map((row) => row.map((cell) => cleanPdfText(cell)));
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
  let totalWeight = 0;

  specs.forEach((s, i) => {
    if (s.fixed !== undefined) {
      widths[i] = s.fixed;
      fixedSum += s.fixed;
    } else {
      isFlexible[i] = true;
      const minW = s.min ?? 8;
      widths[i] = minW;
      flexMinSum += minW;
      totalWeight += s.weight ?? 1;
    }
  });

  if (fixedSum + flexMinSum > totalWidth) {
    // Smoothly scale all columns proportionally so total width NEVER exceeds printable area
    const rawSum = fixedSum + flexMinSum;
    const scale = totalWidth / Math.max(1, rawSum);
    for (let i = 0; i < n; i++) {
      widths[i] = Math.max(5.5, widths[i] * scale);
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
      widths[targetIdx] = Math.max(5.5, widths[targetIdx] + delta);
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
  minFollowingMm = 28
): number {
  const y = ensureSpace(doc, startY, minFollowingMm);
  const contentWidth = getContentWidth(doc);
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_THEME.textDark);
  const lines = doc.splitTextToSize(cleanPdfText(title), contentWidth) as string[];
  lines.forEach((line, idx) => {
    doc.text(line, PDF_MARGIN_X, y + idx * 4.4);
  });
  return y + lines.length * 4.4 + 2.0;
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
    const lineH = fontSize * 0.48;
    const style = p.bold ? 'bold' : p.italic ? 'italic' : 'normal';
    doc.setFont('times', style);
    doc.setFontSize(fontSize);
    doc.setTextColor(...(p.color ?? PDF_THEME.textMuted));
    const lines = doc.splitTextToSize(cleanPdfText(p.text), contentWidth) as string[];
    const blockH = lines.length * lineH + 1.2;
    y = ensureSpace(doc, y, blockH);
    lines.forEach((line) => {
      doc.text(line, PDF_MARGIN_X, y);
      y += lineH;
    });
    y += 1.0;
  }
  return y;
}

function getPaperDimensionsMm(size: PaperSize): [number, number] {
  // F4 Folio Indonesia = 215mm x 330mm, A4 = 210mm x 297mm
  return size === 'F4' ? [215, 330] : [210, 297];
}

function getPrimaryTableStyles(fontSize = 8.5, padX?: number, minCellHeight?: number) {
  const hPad = padX ?? (fontSize <= 6.6 ? 1.2 : fontSize <= 7.6 ? 1.6 : 2.3);
  const vPad = fontSize <= 6.6 ? 1.7 : fontSize >= 9.5 ? 2.2 : 2.0;
  const resolvedMinH = minCellHeight ?? (fontSize >= 9.5 ? 7.3 : undefined);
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
      minCellHeight: resolvedMinH ? resolvedMinH + 0.4 : undefined,
      cellPadding: { top: vPad + 0.2, bottom: vPad + 0.2, left: hPad, right: hPad },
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
  const hPad = padX ?? (fontSize <= 7.0 ? 1.4 : 2.0);
  const vPad = fontSize <= 7.0 ? 1.9 : 2.3;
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
      cellPadding: { top: vPad + 0.1, bottom: vPad + 0.1, left: hPad, right: hPad },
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
  const logoSize = 32.6;
  const logoGap = 4.2;

  const line1 = 'MAJELIS PENDIDIKAN DASAR  MENENGAH';
  const line2 = 'DAN PENDIDIKAN NON FORMAL';
  const line3 = 'PIMPINAN CABANG MUHAMMADIYAH WONOSOBO';
  const line4 = 'SD MBF AL ADZKIYA';
  const line5 = 'Jl. Pasukan Ronggolawe, Pagerkukuh, Wonosobo 56311';
  const contactPrefix = 'Telepon/ WA :  0851 9466 8668, email : ';
  const contactEmail = 'sdmbfaladzkiya@gmail.com';
  const contactSuffix = ', web : www.mbfaladzkiya.sch.id';

  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  const wPrefix = doc.getTextWidth(contactPrefix);
  const wEmail = doc.getTextWidth(contactEmail);
  const wSuffix = doc.getTextWidth(contactSuffix);
  const contactTotalW = wPrefix + wEmail + wSuffix;

  doc.setFontSize(12);
  const maxHeaderTextW = Math.max(
    doc.getTextWidth(line1),
    doc.getTextWidth(line3),
    contactTotalW
  );

  // Center the combined [Logo + Text Block] composition across the page (exact match on A4 Portrait & balanced on Landscape)
  const combinedW = logoSize + logoGap + maxHeaderTextW;
  const blockStartX = Math.max(marginX, (pageWidth - combinedW) / 2);
  const logoX = isWide ? blockStartX : Math.max(marginX + 6, blockStartX);
  const textCenterX = logoX + logoSize + logoGap + maxHeaderTextW / 2;

  const logoY = 8.6;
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
  doc.setFontSize(12);
  doc.text(line1, textCenterX, 11.9, { align: 'center' });
  doc.text(line2, textCenterX, 17.5, { align: 'center' });
  doc.text(line3, textCenterX, 23.1, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.text(line4, textCenterX, 29.9, { align: 'center' });

  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(line5, textCenterX, 35.1, { align: 'center' });

  // Line 6: Telepon/ WA + blue underlined email + web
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
  let titleY = ruleY2 + (isWide ? 10.5 : 14.2);
  doc.setTextColor(...PDF_THEME.textDark);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(
    cleanPdfText(reportTitle).toUpperCase(),
    contentWidth - 6
  ) as string[];
  titleLines.forEach((line) => {
    doc.text(line, centerX, titleY, { align: 'center' });
    titleY += 5.4;
  });

  if (subtitle && subtitle.trim()) {
    titleY += 0.9;
    doc.setFont('times', 'normal');
    doc.setFontSize(isWide ? 10.5 : 11);
    doc.setTextColor(...PDF_THEME.textMuted);
    const subLines = doc.splitTextToSize(cleanPdfText(subtitle), contentWidth - 4) as string[];
    subLines.forEach((line) => {
      doc.text(line, centerX, titleY, { align: 'center' });
      titleY += 4.8;
    });
    return titleY + (isWide ? 3.2 : 4.2);
  }

  return titleY + 3.5;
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
  const fontSize = isThreeCol && !isWide ? 10 : 11;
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
  const maxTextW = Math.max(52, colSlotWidth - 6);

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

  doc.setFont('times', 'normal');
  doc.setFontSize(fontSize);

  const dateLineRaw = cleanPdfText(
    school?.tempatTanggalRapor || 'Wonosobo, 19 Desember 2026'
  );
  const dateLines = doc.splitTextToSize(dateLineRaw, maxTextW + 12) as string[];
  const roleWrapped = cols.map((c) => doc.splitTextToSize(c.role, maxTextW) as string[]);
  doc.setFont('times', 'bold');
  const nameWrapped = cols.map((c) => doc.splitTextToSize(c.name, maxTextW) as string[]);

  const maxRoleLines = Math.max(...roleWrapped.map((l) => l.length), 1);
  const maxNameLines = Math.max(...nameWrapped.map((l) => l.length), 1);

  const dateToPrefixGap = 2.0;
  const sigGapMm = isThreeCol ? 23.0 : 27.0;
  const nbmGapMm = 1.0;

  const totalBlockH =
    dateLines.length * lineH +
    dateToPrefixGap +
    lineH + // prefix row ("Menyetujui,")
    maxRoleLines * lineH +
    sigGapMm +
    maxNameLines * lineH +
    nbmGapMm +
    lineH +
    2.5;

  let y = startY + 9.5;
  if (y + totalBlockH > pageHeight - PDF_MARGIN_BOTTOM) {
    doc.addPage();
    y = PDF_MARGIN_TOP + 8;
  }

  doc.setFont('times', 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(...PDF_THEME.textDark);

  const rightColX = cols[cols.length - 1].x;
  dateLines.forEach((line, idx) => {
    doc.text(line, rightColX, y + idx * lineH, { align: 'center' });
  });

  const prefixY = y + dateLines.length * lineH + dateToPrefixGap;
  const roleStartY = prefixY + lineH;
  const roleBottomY = roleStartY + (maxRoleLines - 1) * lineH;
  const sigCenterY = roleBottomY + sigGapMm * 0.48;
  const nameStartY = roleBottomY + sigGapMm;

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
      drawSignatureImageInPdf(doc, col.sigAsset, col.x, sigCenterY);
    }
    if (col.drawStamp) {
      drawStampImageInPdf(doc, stamp, col.x, sigCenterY);
    }

    doc.setFont('times', 'bold');
    doc.setFontSize(fontSize);
    nameWrapped[i].forEach((line, li) => {
      doc.text(line, col.x, nameStartY + li * lineH, { align: 'center' });
    });

    const nbmY = nameStartY + nameWrapped[i].length * lineH + nbmGapMm;
    doc.setFont('times', 'normal');
    doc.setFontSize(fontSize);
    doc.text(col.nbm, col.x, nbmY, { align: 'center' });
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
    doc.line(PDF_MARGIN_X, pageHeight - 11.5, pageWidth - PDF_MARGIN_X, pageHeight - 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...PDF_THEME.footerGray);
    doc.text(
      `IAS (Integrated Assessment System) • Format Kertas ${paperSize}`,
      PDF_MARGIN_X,
      pageHeight - 7
    );
    doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - PDF_MARGIN_X, pageHeight - 7, {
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });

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

    const bioFont = isWide ? 7.4 : 6.4;
    autoTable(doc, {
      ...getPrimaryTableStyles(bioFont, isWide ? 1.8 : 1.2),
      startY,
      margin: tableMargin,
      tableWidth: contentWidth,
      columnStyles: buildBalancedColumnStyles(contentWidth, [
        { fixed: isWide ? 9 : 7.5, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 1.5, min: isWide ? 24 : 18, max: 30, halign: 'center' }, // NIS/NISN
        { weight: 2.3, min: isWide ? 36 : 25, halign: 'left', fontStyle: 'bold' }, // Nama
        { fixed: isWide ? 9 : 7.5, halign: 'center' }, // JK
        { weight: 1.7, min: isWide ? 28 : 20, halign: 'left' }, // TTL
        { weight: 0.9, min: isWide ? 15 : 12, max: 20, halign: 'center' }, // Agama
        { weight: 1.0, min: isWide ? 16 : 13, max: 22, halign: 'center' }, // Rombel
        { weight: 1.9, min: isWide ? 30 : 22, halign: 'left' }, // Ortu
        { weight: 1.3, min: isWide ? 22 : 17, max: 28, halign: 'center' }, // Telp
        { weight: 2.4, min: isWide ? 38 : 26, halign: 'left' }, // Alamat
      ]),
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
    const kktpFont = isWide ? 7.8 : 7.0;
    const klsColW = isWide ? 14 : 10.5;
    autoTable(doc, {
      ...getPrimaryTableStyles(kktpFont, isWide ? 1.8 : 1.2),
      startY,
      margin: tableMargin,
      tableWidth: contentWidth,
      columnStyles: buildBalancedColumnStyles(contentWidth, [
        { fixed: isWide ? 9.5 : 8, halign: 'center', fontStyle: 'bold' }, // No
        { fixed: isWide ? 18 : 14, halign: 'center', fontStyle: 'bold' }, // Kode
        { weight: 2.5, min: 30, halign: 'left', fontStyle: 'bold' }, // Mata Pelajaran
        { weight: 1.4, min: 18, max: 38, halign: 'left' }, // Kelompok
        { weight: 2.1, min: 26, halign: 'left' }, // Guru Mapel
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
        { fixed: klsColW, halign: 'center' },
      ]),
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
    const rombelFont = isWide ? 8.0 : 7.2;
    autoTable(doc, {
      ...getPrimaryTableStyles(rombelFont, isWide ? 2.0 : 1.4),
      startY,
      margin: tableMargin,
      tableWidth: contentWidth,
      columnStyles: buildBalancedColumnStyles(contentWidth, [
        { fixed: isWide ? 10 : 8.5, halign: 'center', fontStyle: 'bold' }, // No
        { weight: 1.5, min: 20, halign: 'left', fontStyle: 'bold' }, // Nama Rombel
        { weight: 1.0, min: 15, max: 24, halign: 'center' }, // Tingkat
        { weight: 0.9, min: 14, max: 22, halign: 'center' }, // Fase
        { weight: 1.1, min: 16, max: 28, halign: 'center' }, // Ruang
        { weight: 2.3, min: 30, halign: 'left' }, // Wali Kelas
        { weight: 1.3, min: 19, max: 30, halign: 'center' }, // NBM
        { fixed: isWide ? 12 : 9.5, halign: 'center' }, // L
        { fixed: isWide ? 12 : 9.5, halign: 'center' }, // P
        { weight: 1.1, min: 18, max: 28, halign: 'center', fontStyle: 'bold' }, // Total / Kap.
      ]),
      head: [['No', 'Nama Rombel', 'Tingkat', 'Fase', 'Ruang', 'Wali Kelas', 'NBM', 'L', 'P', 'Total / Kap.']],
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
    const rombelObj = rombels.find((r) => r.id === selectedRombelId) || rombels[0];
    const subjectObj = subjects.find((s) => s.id === selectedSubjectId) || subjects[0];
    const rombelStudents = rombelObj
      ? students
          .filter((s) => s.rombelId === rombelObj.id)
          .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap))
      : [];

    const resolvedGm =
      guruMapel && guruMapel.nama.trim()
        ? { nama: guruMapel.nama.trim(), nbm: guruMapel.nbm.trim() }
        : resolveGuruMapel({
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
          }`
        : 'Rekapitulasi Penilaian Kurikulum Merdeka'
    );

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
        a ? a.kktpAcuan : '-',
        a ? a.statusKetercapaian : 'Belum Dinilai',
      ];
    });

    const legerFont = isWide ? 7.8 : 6.9;
    const scoreW = isWide ? 14.5 : 10.5;
    autoTable(doc, {
      ...getPrimaryTableStyles(legerFont, isWide ? 1.8 : 1.1),
      startY,
      margin: tableMargin,
      tableWidth: contentWidth,
      columnStyles: buildBalancedColumnStyles(contentWidth, [
        { fixed: isWide ? 9.5 : 8, halign: 'center', fontStyle: 'bold' }, // No
        { fixed: isWide ? 22 : 16, halign: 'center' }, // NIS
        { weight: 2.8, min: isWide ? 45 : 30, halign: 'left' }, // Nama
        { fixed: scoreW, halign: 'center' }, // TP1
        { fixed: scoreW, halign: 'center' }, // TP2
        { fixed: scoreW, halign: 'center' }, // TP3
        { fixed: scoreW, halign: 'center' }, // TP4
        { fixed: scoreW, halign: 'center' }, // STS
        { fixed: scoreW, halign: 'center' }, // SAS
        { fixed: isWide ? 15 : 11, halign: 'center', fontStyle: 'bold' }, // NA
        { fixed: isWide ? 15.5 : 11.5, halign: 'center' }, // KKTP
        { weight: 1.8, min: isWide ? 36 : 26, max: 56, halign: 'left', fontStyle: 'bold' }, // Status
      ]),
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

    // Summary analysis statistics
    const graded = rombelStudents
      .map((st) => assessments.find((x) => x.studentId === st.id && x.subjectId === subjectObj?.id))
      .filter((x): x is Assessment => Boolean(x));

    const avg =
      graded.length > 0
        ? (graded.reduce((acc, g) => acc + g.nilaiAkhir, 0) / graded.length).toFixed(1)
        : '0.0';
    const maxVal = graded.length > 0 ? Math.max(...graded.map((g) => g.nilaiAkhir)) : 0;
    const minVal = graded.length > 0 ? Math.min(...graded.map((g) => g.nilaiAkhir)) : 0;
    const tercapai = graded.filter((g) => g.statusKetercapaian === 'Tercapai').length;
    const bimbingan = graded.filter((g) => g.statusKetercapaian === 'Perlu Bimbingan').length;
    const belum = graded.filter((g) => g.statusKetercapaian === 'Belum Tercapai').length;
    const pctTercapai = graded.length > 0 ? ((tercapai / graded.length) * 100).toFixed(1) : '0.0';

    const afterTableY = ensureSpace(doc, getLastTableY(doc, startY + 20) + 6.5, 22);
    const sumFont = isWide ? 7.8 : 6.9;

    autoTable(doc, {
      ...getSummaryRedTableStyles(sumFont, isWide ? 1.8 : 1.2),
      startY: afterTableY,
      margin: tableMargin,
      tableWidth: contentWidth,
      columnStyles: buildBalancedColumnStyles(contentWidth, [
        { weight: 2.4, min: 36, halign: 'left', fillColor: PDF_THEME.white },
        { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.redSoftBg },
        { weight: 0.9, min: 15, halign: 'center', fillColor: PDF_THEME.white },
        { weight: 0.9, min: 15, halign: 'center', fillColor: PDF_THEME.redSoftBg },
        { weight: 0.9, min: 15, halign: 'center', fillColor: PDF_THEME.white },
        { weight: 1.1, min: 17, halign: 'center', fillColor: PDF_THEME.redSoftBg },
        { weight: 1.1, min: 17, halign: 'center', fillColor: PDF_THEME.white },
        { weight: 1.1, min: 17, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      ]),
      head: [[
        'Ringkasan Analisis Hasil Belajar',
        'Rata-rata',
        'Tertinggi',
        'Terendah',
        'Tercapai',
        'Bimbingan',
        'Belum Tercapai',
        '% Tuntas',
      ]],
      body: cleanTableRows([[
        `${graded.length} dari ${rombelStudents.length} siswa dinilai`,
        avg,
        maxVal,
        minVal,
        tercapai,
        bimbingan,
        belum,
        `${pctTercapai}%`,
      ]]),
    });

    const finalY = getLastTableY(doc, afterTableY + 18);
    drawSignatureBlock(doc, schoolProfile, finalY, {
      roleLabel: 'Guru Mata Pelajaran',
      nama: resolvedGm.nama,
      nbm: resolvedGm.nbm,
    });
    fileName = `Leger_Analisis_${rombelObj?.namaRombel.replace(/\s+/g, '_') || 'Kelas'}_${subjectObj?.kodeMapel || 'Mapel'}_${paperSize}.pdf`;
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

    autoTable(doc, {
      ...getPrimaryTableStyles(10, 2.5, 7.3),
      startY,
      margin: tableMargin,
      tableWidth: contentWidth,
      columnStyles: buildBalancedColumnStyles(contentWidth, [
        { fixed: isWide ? 72 : 58, fontStyle: 'bold', halign: 'left' },
        { weight: 1, min: 100, halign: 'left' },
      ]),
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
  });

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

  autoTable(doc, {
    ...getPrimaryTableStyles(7.8, 1.8),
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
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: 14, fontStyle: 'bold', halign: 'center' },
      { weight: 1.6, min: 36, max: 48, halign: 'left' },
      { fixed: 22, fontStyle: 'bold', halign: 'center' },
      { weight: 3.2, min: 65, halign: 'left' },
      { fixed: 23, halign: 'center', fontStyle: 'bold' },
    ]),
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format,
  });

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

  // Determine whether all question + TP columns fit cleanly in one table, or chunk into balanced sections
  const minQColW = 9.2;
  const fixedNoW = 8.5;
  const fixedNamaW = Math.min(44, Math.max(34, contentWidth * 0.145));
  const fixedTotalW = 13.5;
  const fixedNilaiW = 13.5;
  const tpColW = tpCodes.length > 0 ? Math.max(12.5, Math.min(18, 84 / tpCodes.length)) : 0;
  const reservedSummaryW = fixedNoW + fixedNamaW + fixedTotalW + fixedNilaiW + tpCodes.length * tpColW;
  const availableForAllQ = contentWidth - reservedSummaryW;
  const fitsSingleTable = questions.length === 0 || questions.length * minQColW <= availableForAllQ;

  if (fitsSingleTable) {
    const totalCols = 2 + questions.length + 2 + tpCodes.length;
    const fontSize = totalCols > 20 ? 6.2 : totalCols > 14 ? 6.8 : 7.4;
    const padX = totalCols > 20 ? 0.9 : totalCols > 14 ? 1.2 : 1.6;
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
      { weight: 3.0, min: 34, max: 54, halign: 'left' },
      ...questions.map((): PdfColSpec => ({ weight: 0.72, min: 8.5, max: 14, halign: 'center' })),
      { weight: 1.0, min: 12.5, max: 18, halign: 'center', fontStyle: 'bold' },
      { weight: 1.0, min: 12.5, max: 18, halign: 'center', fontStyle: 'bold' },
      ...tpCodes.map((): PdfColSpec => ({ weight: 1.05, min: 12.5, max: 20, halign: 'center' })),
    ];

    autoTable(doc, {
      ...primary,
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      bodyStyles: {
        ...primary.bodyStyles,
        halign: 'center',
      },
      columnStyles: buildBalancedColumnStyles(contentWidth, colSpecs),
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
    // Multi-part balanced layout: Part 1..K for question scores, final part for Total + Nilai + Rata per TP
    const maxQPerChunk = Math.max(10, Math.floor((contentWidth - fixedNoW - fixedNamaW) / 11.2));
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
        24
      );

      const primary = getPrimaryTableStyles(6.8, 1.1);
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
        ...chunk.map((): PdfColSpec => ({ weight: 1.0, min: 9.5, halign: 'center' })),
      ];

      autoTable(doc, {
        ...primary,
        startY: cursorY,
        margin: tableMargin,
        tableWidth: contentWidth,
        bodyStyles: {
          ...primary.bodyStyles,
          halign: 'center',
        },
        columnStyles: buildBalancedColumnStyles(contentWidth, colSpecs),
        head: [cleanTableRows([headRow])[0]],
        body: cleanTableRows(bodyRows),
      });

      cursorY = getLastTableY(doc, cursorY + 30) + 6;
    });

    // Final summary table: Total Skor, Nilai (100), and Rata per TP
    cursorY = drawSectionHeading(
      doc,
      `Rekapitulasi Total Skor, Nilai Akhir (Skala 100) & Rata-rata per TP`,
      cursorY,
      32
    );

    const sumCols = 4 + tpCodes.length;
    const sumFont = sumCols > 14 ? 6.6 : 7.4;
    const sumPrimary = getPrimaryTableStyles(sumFont, sumCols > 14 ? 1.1 : 1.7);

    const sumHead = [
      'No',
      'Nama Siswa',
      `Total Skor\n(Max ${totalSkorMax})`,
      'Nilai\n(100)',
      ...tpCodes.map((code) => `Rata\n${code}`),
    ];
    const sumBody = rows.map((r, idx) => [
      idx + 1,
      r.namaLengkap,
      r.totalSkor,
      r.nilaiAkhir,
      ...tpCodes.map((code) => r.tpAverages[code] ?? 0),
    ]);
    const sumFooter = [
      '',
      'Rata-rata Kelas',
      '',
      avgNilaiAkhir,
      ...tpCodes.map((code) => avgByTp[code] ?? 0),
    ];

    const sumSpecs: PdfColSpec[] = [
      { fixed: 9, fontStyle: 'bold', halign: 'center' },
      { weight: 2.8, min: 44, max: 68, halign: 'left' },
      { weight: 1.1, min: 18, max: 26, halign: 'center', fontStyle: 'bold' },
      { weight: 1.0, min: 16, max: 24, halign: 'center', fontStyle: 'bold' },
      ...tpCodes.map((): PdfColSpec => ({ weight: 1.0, min: 14, halign: 'center' })),
    ];

    autoTable(doc, {
      ...sumPrimary,
      startY: cursorY,
      margin: tableMargin,
      tableWidth: contentWidth,
      bodyStyles: {
        ...sumPrimary.bodyStyles,
        halign: 'center',
      },
      columnStyles: buildBalancedColumnStyles(contentWidth, sumSpecs),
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

    cursorY = getLastTableY(doc, cursorY + 30);
  }

  drawSignatureBlock(doc, schoolProfile, cursorY + 2, {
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
  });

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

  autoTable(doc, {
    ...getSummaryRedTableStyles(7.6, 1.8),
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { weight: 1.5, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 0.9, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.8, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.1, halign: 'center', fillColor: PDF_THEME.redSoftBg },
    ]),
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

  y = getLastTableY(doc, y + 25) + 4;

  const freqStyles = getPrimaryTableStyles(7.4, 1.4);
  autoTable(doc, {
    ...freqStyles,
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    bodyStyles: {
      ...freqStyles.bodyStyles,
      halign: 'center',
    },
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: 24, fontStyle: 'bold', halign: 'left' },
      ...summary.frequencyDistribution.map((): PdfColSpec => ({ weight: 1.0, min: 14, halign: 'center' })),
    ]),
    head: [cleanTableRows([['Rentang', ...summary.frequencyDistribution.map((b) => b.label)]])[0]],
    body: cleanTableRows([
      ['Siswa', ...summary.frequencyDistribution.map((b) => String(b.count))],
      ['Persen', ...summary.frequencyDistribution.map((b) => `${b.percentage}%`)],
    ]),
  });

  y = getLastTableY(doc, y + 20) + 6.5;

  // Section 2: Daya Serap per TP / Indikator
  y = drawSectionHeading(doc, '2. Persentase Daya Serap per TP / Indikator', y, 32);

  autoTable(doc, {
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
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: 20, fontStyle: 'bold', halign: 'center' },
      { weight: 3.2, min: 60, halign: 'left' },
      { fixed: 22, halign: 'center' },
      { fixed: 20, halign: 'center', fontStyle: 'bold' },
      { fixed: 26, halign: 'center', fontStyle: 'bold' },
    ]),
  });

  y = getLastTableY(doc, y + 25) + 6.5;

  // Section 3: Analisis Butir Soal (Indeks Kesukaran)
  y = drawSectionHeading(doc, '3. Analisis Instrumen & Indeks Kesukaran Tiap Soal', y, 36);

  const qTable = getPrimaryTableStyles(7.0, 1.2);
  autoTable(doc, {
    ...qTable,
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    bodyStyles: {
      ...qTable.bodyStyles,
      halign: 'center',
    },
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: 9, fontStyle: 'bold', halign: 'center' }, // No
      { weight: 2.0, min: 30, halign: 'left' }, // Jenis
      { fixed: 19, halign: 'center', fontStyle: 'bold' }, // Kode TP
      { fixed: 11, halign: 'center' }, // Max
      { fixed: 12, halign: 'center' }, // Rata
      { fixed: 16.5, halign: 'center' }, // Indeks (P)
      { fixed: 15.5, halign: 'center' }, // Serap %
      { weight: 1.15, min: 20, halign: 'center' }, // Tingkat
      { weight: 1.15, min: 20, fontStyle: 'bold', halign: 'center' }, // Kriteria
    ]),
    head: [['No', 'Jenis Soal', 'Kode TP', 'Max', 'Rata', 'Indeks (P)', 'Serap %', 'Tingkat', 'Kriteria']],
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

  autoTable(doc, {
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
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: 9, halign: 'center', fontStyle: 'bold' },
      { weight: 1.9, min: 34, halign: 'left' },
      { fixed: 13, halign: 'center', fontStyle: 'bold' },
      { weight: 1.2, min: 22, halign: 'left' },
      { weight: 1.5, min: 28, halign: 'left' },
      { weight: 2.2, min: 40, halign: 'left' },
    ]),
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format,
  });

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
  autoTable(doc, {
    ...getPrimaryTableStyles(7.3, 1.5),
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
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: 9, halign: 'center', fontStyle: 'bold' }, // No
      { fixed: 20, halign: 'center' }, // NIS
      { weight: 2.3, min: 40, halign: 'left' }, // Nama
      { fixed: 16.5, halign: 'center', fontStyle: 'bold' }, // Nilai Asli
      { fixed: 20, halign: 'center' }, // Program
      { fixed: 11.5, halign: 'center' }, // R1
      { fixed: 11.5, halign: 'center' }, // R2
      { fixed: 11.5, halign: 'center' }, // P
      { fixed: 15, halign: 'center', fontStyle: 'bold' }, // Pasca R/P
      { fixed: 14.5, halign: 'center' }, // Katrol
      { fixed: 15.5, halign: 'center', fontStyle: 'bold' }, // Nilai Jadi
      { fixed: 22, halign: 'center', fontStyle: 'bold' }, // Status
      { weight: 2.4, min: 42, halign: 'left' }, // Catatan
    ]),
  });

  y = ensureSpace(doc, getLastTableY(doc, y + 30) + 6.5, 28);

  // Summary & Audit Policy Table
  autoTable(doc, {
    ...getSummaryRedTableStyles(7.4, 1.8),
    startY: y,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { weight: 1.0, min: 42, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.5, min: 60, halign: 'left', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.2, min: 52, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.3, min: 56, halign: 'center', fillColor: PDF_THEME.redSoftBg },
    ]),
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const subtitle =
    rombel && subject
      ? `Rombel: ${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})  •  Mapel: ${subject.namaMapel} (${subject.kodeMapel})${
          resolvedGm.nama ? `  •  Guru Mapel: ${resolvedGm.nama}` : ''
        }  •  KKTP ${report.kktp}`
      : 'Rekapitulasi Nilai Akhir Kumulatif SLM + ASAS';

  const startY = drawKopSurat(
    doc,
    schoolProfile,
    'Laporan Nilai Akhir Mata Pelajaran (Kumulatif SLM + ASAS)',
    subtitle
  );

  const slmCols = report.slmNumbers;
  const hasSlmCols = slmCols.length > 0;
  const slmCount = hasSlmCols ? slmCols.length : 1;
  const baseFont = isWide
    ? slmCount > 6
      ? 6.3
      : 6.9
    : slmCount > 4
      ? 5.6
      : 6.2;
  const padX = isWide ? (slmCount > 6 ? 1.0 : 1.3) : 0.8;
  const tpFont = Math.max(5.4, baseFont - 0.5);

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
  const scoreColW = isWide ? (slmCount > 6 ? 9.8 : 11.2) : slmCount > 4 ? 7.6 : 8.8;

  const colSpecs: PdfColSpec[] = [
    { fixed: isWide ? 7.8 : 6.5, halign: 'center', fontStyle: 'bold' }, // No
    { fixed: isWide ? 16.5 : 13, halign: 'center' }, // NIS
    { weight: 2.2, min: isWide ? 32 : 22, max: 46, halign: 'left' }, // Nama
    ...Array.from({ length: slmCount }, (): PdfColSpec => ({ fixed: scoreColW, halign: 'center' })), // LM 1..N
    { fixed: isWide ? 11.5 : 9, halign: 'center' }, // Rata SLM
    { fixed: isWide ? 11.5 : 9, halign: 'center' }, // ASAS
    { fixed: isWide ? 12 : 9.5, halign: 'center', fontStyle: 'bold' }, // Nilai Akhir
    { fixed: isWide ? 10.5 : 8.5, halign: 'center' }, // KKTP
    { fixed: isWide ? 20 : 15, halign: 'left', fontStyle: 'bold' }, // Status
    { weight: 3.1, min: isWide ? 36 : 23, halign: 'left', fontSize: tpFont }, // TP Tertinggi
    { weight: 3.1, min: isWide ? 36 : 23, halign: 'left', fontSize: tpFont }, // TP Terendah
  ];

  autoTable(doc, {
    ...getPrimaryTableStyles(baseFont, padX),
    startY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, colSpecs),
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

  const afterTableY = ensureSpace(doc, getLastTableY(doc, startY + 25) + 6.5, 22);
  const { summary } = report;

  autoTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.4 : 6.6, isWide ? 1.6 : 1.0),
    startY: afterTableY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { weight: 2.5, min: 36, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 14, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 0.9, min: 13, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 0.9, min: 13, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 0.9, min: 13, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.2, min: 16, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.1, min: 15, halign: 'center', fillColor: PDF_THEME.white },
    ]),
    head: [[
      'Ringkasan Nilai Akhir',
      'Rata SLM',
      'Rata ASAS',
      'Rata Akhir',
      'Tertinggi',
      'Terendah',
      'Tercapai',
      'Bimbingan / Belum',
      '% Tuntas',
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });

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

  const startY = drawKopSurat(
    doc,
    schoolProfile,
    'Leger Nilai Akhir Semua Mata Pelajaran (Kumulatif SLM + ASAS)',
    subtitle
  );

  const subjectCols = ledger.subjectColumns;
  const totalCols = 7 + subjectCols.length;
  const fontSize = isWide
    ? totalCols > 18
      ? 6.3
      : totalCols > 14
        ? 6.8
        : 7.4
    : totalCols > 14
      ? 5.6
      : 6.2;
  const padX = isWide ? (totalCols > 18 ? 0.9 : 1.3) : 0.7;

  const headRow = [
    'No',
    'NIS',
    'Nama Peserta Didik',
    ...subjectCols.map((c) => `${c.subject.kodeMapel}\n(${c.kktp})`),
    'Jml',
    'Rata\nAkhir',
    'Tuntas',
    'Rank',
  ];

  const bodyRows = ledger.rows.map((r, idx) => [
    idx + 1,
    r.nis || '-',
    r.namaLengkap,
    ...subjectCols.map((c) => {
      const val = r.scoresBySubjectId[c.subject.id]?.nilaiAkhir;
      return val !== null && val !== undefined ? String(val) : '-';
    }),
    r.mapelDinilai > 0 ? String(r.jumlahNilai) : '-',
    r.rataRataSemuaMapel !== null ? String(r.rataRataSemuaMapel) : '-',
    r.mapelDinilai > 0 ? `${r.mapelTuntas}/${r.mapelDinilai}` : '-',
    r.peringkat !== null ? String(r.peringkat) : '-',
  ]);

  const footerAvgRow = [
    '',
    '',
    'Rata-Rata Kelas per Mapel',
    ...subjectCols.map((c) => (c.rataRataMapel !== null ? String(c.rataRataMapel) : '-')),
    '',
    ledger.summary.rataRataKelas > 0 ? String(ledger.summary.rataRataKelas) : '-',
    '',
    '',
  ];

  const ledgerColSpecs: PdfColSpec[] = [
    { fixed: isWide ? 8 : 6.5, halign: 'center', fontStyle: 'bold' }, // No
    { fixed: isWide ? 17 : 13.5, halign: 'center' }, // NIS
    { weight: 3.2, min: isWide ? 36 : 24, max: 56, halign: 'left' }, // Nama
    ...subjectCols.map((): PdfColSpec => ({ weight: 1.0, min: isWide ? 11 : 8, max: 18, halign: 'center' })),
    { fixed: isWide ? 12 : 9.5, halign: 'center' }, // Jml
    { fixed: isWide ? 13 : 10, halign: 'center', fontStyle: 'bold' }, // Rata
    { fixed: isWide ? 13.5 : 10.5, halign: 'center' }, // Tuntas
    { fixed: isWide ? 10 : 8, halign: 'center', fontStyle: 'bold' }, // Rank
  ];

  autoTable(doc, {
    ...getPrimaryTableStyles(fontSize, padX),
    startY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, ledgerColSpecs),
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

  const afterTableY = ensureSpace(doc, getLastTableY(doc, startY + 25) + 6.5, 22);
  const { summary } = ledger;

  autoTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.4 : 6.7, isWide ? 1.8 : 1.1),
    startY: afterTableY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { weight: 2.2, min: 36, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.2, min: 22, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 18, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 18, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 18, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.8, min: 32, halign: 'center', fillColor: PDF_THEME.redSoftBg },
    ]),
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

    autoTable(doc, {
      ...getPrimaryTableStyles(isWide ? 7.0 : 6.4, isWide ? 1.6 : 1.1),
      startY: tpSectionY,
      margin: tableMargin,
      tableWidth: contentWidth,
      columnStyles: buildBalancedColumnStyles(contentWidth, [
        { fixed: isWide ? 8.5 : 7, halign: 'center', fontStyle: 'bold' },
        { weight: 1.7, min: isWide ? 38 : 26, max: 52, halign: 'left', fontStyle: 'bold' },
        { fixed: isWide ? 12.5 : 10, halign: 'center' },
        { fixed: isWide ? 13 : 10.5, halign: 'center', fontStyle: 'bold' },
        { weight: 3.2, min: 45, halign: 'left' },
        { weight: 3.2, min: 45, halign: 'left' },
      ]),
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });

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

  autoTable(doc, {
    ...getPrimaryTableStyles(isWide ? 7.1 : 6.4, isWide ? 1.5 : 1.0),
    startY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: isWide ? 8 : 6.5, halign: 'center', fontStyle: 'bold' }, // No
      { fixed: isWide ? 14.5 : 12, halign: 'center', fontStyle: 'bold' }, // Kode
      { weight: 1.6, min: isWide ? 34 : 24, max: 46, halign: 'left', fontStyle: 'bold' }, // Mapel
      { fixed: isWide ? 11.5 : 9.5, halign: 'center' }, // KKTP
      { fixed: isWide ? 11 : 9, halign: 'center' }, // Jml TP
      { fixed: isWide ? 12.5 : 10, halign: 'center', fontStyle: 'bold' }, // Rata
      { weight: 3.3, min: 42, halign: 'left' }, // TP Tertinggi
      { weight: 3.3, min: 42, halign: 'left' }, // TP Terendah
      { fixed: isWide ? 13 : 10.5, halign: 'center', fontStyle: 'bold' }, // Selisih
    ]),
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

  const afterMainY = ensureSpace(doc, getLastTableY(doc, startY + 28) + 6.5, 22);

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

  autoTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.4 : 6.8, isWide ? 1.8 : 1.2),
    startY: afterMainY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { weight: 2.3, min: 42, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 1.5, min: 28, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.5, min: 28, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.1, min: 22, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.1, min: 22, halign: 'center', fillColor: PDF_THEME.white },
    ]),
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

  // Optional Section 2: Per-Student TP Tertinggi & Terendah across subjects (chunked cleanly so columns never crowd)
  const subjectsWithStudentTp = cols.filter((c) => c.classTpTertinggi !== null);
  const studentsWithAnyTp = ledger.rows.filter((r) =>
    subjectsWithStudentTp.some((c) => r.scoresBySubjectId[c.subject.id]?.tpTertinggi !== null)
  );

  if (subjectsWithStudentTp.length > 0 && studentsWithAnyTp.length > 0) {
    const maxColsPerChunk = isWide ? 8 : 5;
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
        { fixed: isWide ? 8.5 : 7, halign: 'center', fontStyle: 'bold' },
        { weight: 2.0, min: isWide ? 36 : 28, max: 50, halign: 'left' },
        ...matrixCols.map((): PdfColSpec => ({ weight: 1.2, min: 20, halign: 'center' })),
      ];

      autoTable(doc, {
        ...getPrimaryTableStyles(isWide ? 6.6 : 6.1, isWide ? 1.2 : 0.9),
        startY: sec2Y,
        margin: tableMargin,
        tableWidth: contentWidth,
        columnStyles: buildBalancedColumnStyles(contentWidth, matrixSpecs),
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

  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const subtitle = rombel
    ? `Rombel: ${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})  •  Wali Kelas: ${
        rombel.waliKelasNama || '-'
      }  •  TP ${schoolProfile?.tahunPelajaran || rombel.tahunPelajaran} (${report.semesterLabel})`
    : `Analisis Pencapaian Target Kurikulum, Daya Serap & Taraf Serap (${report.semesterLabel})`;

  const startY = drawKopSurat(
    doc,
    schoolProfile,
    'Laporan Pencapaian Target Kurikulum, Daya Serap & Taraf Serap',
    subtitle
  );

  const headRow = isWide
    ? [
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
      ]
    : [
        'No',
        'Mapel',
        'Guru',
        'KKTP',
        'Tgt',
        'Lks',
        'PTK%',
        'Tnt/S',
        'NR',
        'KKTP%',
        'DS%',
        'TS%',
        'Sk.10',
        'Pr.',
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

  const { summary } = report;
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

  const mainFont = isWide ? 6.6 : 5.5;
  const mainPadX = isWide ? 1.1 : 0.65;

  autoTable(doc, {
    ...getPrimaryTableStyles(mainFont, mainPadX),
    startY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: isWide ? 7.2 : 6, halign: 'center', fontStyle: 'bold' }, // No
      { weight: 2.1, min: isWide ? 34 : 21, max: 44, halign: 'left', fontStyle: 'bold' }, // Mapel
      { weight: 1.5, min: isWide ? 24 : 15, max: 32, halign: 'left' }, // Guru
      { fixed: isWide ? 10 : 7.8, halign: 'center' }, // KKTP
      { fixed: isWide ? 11 : 7.5, halign: 'center' }, // Target
      { fixed: isWide ? 12.5 : 7.5, halign: 'center' }, // Laksana
      { fixed: isWide ? 12.5 : 9.2, halign: 'center', fontStyle: 'bold' }, // PTK
      { fixed: isWide ? 13.5 : 9.8, halign: 'center' }, // Tuntas/Siswa
      { fixed: isWide ? 11 : 8, halign: 'center' }, // NR
      { fixed: isWide ? 13 : 9.5, halign: 'center' }, // Tuntas KKTP %
      { fixed: isWide ? 13.5 : 9.5, halign: 'center', fontStyle: 'bold' }, // Daya Serap
      { fixed: isWide ? 13.5 : 9.5, halign: 'center', fontStyle: 'bold' }, // Taraf Serap
      { fixed: isWide ? 11 : 8.5, halign: 'center' }, // Skala 10
      { fixed: isWide ? 9.5 : 6.8, halign: 'center', fontStyle: 'bold' }, // Pred
      { weight: 3.1, min: isWide ? 44 : 26, halign: 'left', fontSize: isWide ? 6.2 : 5.3 }, // Kategori
    ]),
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

  const afterTableY = ensureSpace(doc, getLastTableY(doc, startY + 28) + 6, 22);

  autoTable(doc, {
    ...getSummaryRedTableStyles(isWide ? 7.3 : 6.5, isWide ? 1.6 : 1.0),
    startY: afterTableY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { weight: 2.5, min: 40, halign: 'left', fillColor: PDF_THEME.white },
      { weight: 0.9, min: 15, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.0, min: 16, halign: 'center', fillColor: PDF_THEME.white },
      { weight: 1.3, min: 22, halign: 'center', fillColor: PDF_THEME.redSoftBg },
      { weight: 1.5, min: 24, halign: 'center', fillColor: PDF_THEME.white },
    ]),
    head: [[
      'Ringkasan Capaian Kurikulum Rombel',
      'Rata PTK',
      'Rata Nilai (NR)',
      'Tuntas KKTP',
      'Daya Serap',
      'Taraf Serap',
      'Predikat Mutu',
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
  const format = getPaperDimensionsMm(paperSize);
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });

  const contentWidth = getContentWidth(doc);
  const isWide = doc.internal.pageSize.getWidth() >= 260;
  const tableMargin = getTableMargin();

  const subtitle = `Rekapitulasi Seluruh Satuan Pendidikan (${report.summary.totalRombel} Rombel • ${
    report.summary.totalMapel
  } Mapel)  •  TP ${schoolProfile?.tahunPelajaran || '2026/2027'} (${report.semesterLabel})`;

  const startY = drawKopSurat(
    doc,
    schoolProfile,
    'Rekapitulasi Pencapaian Target Kurikulum, Daya Serap & Taraf Serap Sekolah',
    subtitle
  );

  const headRow = isWide
    ? [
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
      ]
    : [
        'No',
        'Mata Pelajaran',
        'Rmb',
        'Tgt',
        'Lks',
        'PTK%',
        'NR',
        'KKTP%',
        'DS%',
        'TS%',
        'Sk.10',
        'Pr.',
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

  const { summary } = report;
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

  autoTable(doc, {
    ...getPrimaryTableStyles(isWide ? 6.8 : 5.8, isWide ? 1.2 : 0.75),
    startY,
    margin: tableMargin,
    tableWidth: contentWidth,
    columnStyles: buildBalancedColumnStyles(contentWidth, [
      { fixed: isWide ? 7.8 : 6.2, halign: 'center', fontStyle: 'bold' }, // No
      { weight: 2.2, min: isWide ? 38 : 26, max: 52, halign: 'left', fontStyle: 'bold' }, // Mapel
      { fixed: isWide ? 14 : 9.5, halign: 'center' }, // Rombel Terisi
      { fixed: isWide ? 11.5 : 8.5, halign: 'center' }, // Target
      { fixed: isWide ? 13 : 8.5, halign: 'center' }, // Laksana
      { fixed: isWide ? 13.5 : 10, halign: 'center', fontStyle: 'bold' }, // PTK
      { fixed: isWide ? 12 : 9, halign: 'center' }, // NR
      { fixed: isWide ? 13.5 : 10.5, halign: 'center' }, // Tuntas KKTP
      { fixed: isWide ? 14.5 : 10.5, halign: 'center', fontStyle: 'bold' }, // Daya Serap
      { fixed: isWide ? 14.5 : 10.5, halign: 'center', fontStyle: 'bold' }, // Taraf Serap
      { fixed: isWide ? 11.5 : 9, halign: 'center' }, // Skala 10
      { fixed: isWide ? 10 : 7.5, halign: 'center', fontStyle: 'bold' }, // Pred
      { weight: 3.1, min: isWide ? 48 : 30, halign: 'left', fontSize: isWide ? 6.4 : 5.5 }, // Kategori
    ]),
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

  let finalY = getLastTableY(doc, startY + 28) + 4.5;

  const regNote =
    `Dasar Regulasi: PP 57/2021 jo. PP 4/2022 (SNP), Permendikbudristek 16/2022, Permendikbudristek 21/2022 (KKTP), Permendikbudristek 12/2024 & PPA BSKAP 2024. ` +
    `Basis Target: ${report.targetBasisLabel} | Basis Daya Serap: ${report.dayaSerapBasisLabel} | Predikat: A (86–100%), B (71–85%), C (56–70%), D (<= 55%).`;
  finalY = drawNoteLines(
    doc,
    [{ text: regNote, italic: true, fontSize: 7.0, color: PDF_THEME.textMuted }],
    finalY
  );

  drawSignatureBlock(doc, schoolProfile, finalY, {
    roleLabel: 'Manajer Kurikulum',
    nama: schoolProfile?.manajerKurikulum || '',
    nbm: schoolProfile?.nbmManajerKurikulum || '',
  });
  addPageFooters(doc, paperSize);

  doc.save(`Rekap_Target_DayaSerap_TarafSerap_Sekolah_${paperSize}.pdf`);
}


