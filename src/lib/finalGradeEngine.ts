import {
  computeStatusKetercapaian,
  getKktpKey,
  type CompetencyMapping,
  type GradeProcessing,
  type ItemAssessment,
  type KetercapaianStatus,
  type Rombel,
  type Student,
  type Subject,
} from '../types/siakad';
import { computeGradeProcessing, extractOriginalScores } from './gradeProcessingEngine';

export type FinalGradeScoreSource = 'auto_nilai_jadi' | 'nilai_asli_only';
export type FinalGradeFormulaMode = 'kumulatif_langsung' | 'rata_slm_dan_asas';

export interface FinalGradeCalculationOptions {
  scoreSource: FinalGradeScoreSource;
  formulaMode: FinalGradeFormulaMode;
  roundToInteger: boolean;
}

export interface ComponentScoreDetail {
  score: number | null;
  source: 'nilai_jadi' | 'nilai_asli' | 'none';
}

export interface StudentTpScore {
  kodeTp: string;
  deskripsi: string;
  nilai: number;
  totalSkor: number;
  totalSkorMax: number;
  lmNumber: number;
  tpNumber: number;
}

export interface ClassTpMasteryItem {
  kodeTp: string;
  deskripsi: string;
  rataNilai: number;
  nilaiTertinggi: number;
  nilaiTerendah: number;
  tuntasCount: number;
  belumTuntasCount: number;
  persenTuntas: number;
  jumlahSiswa: number;
  lmNumber: number;
  tpNumber: number;
}

export interface SubjectFinalGradeRow {
  studentId: string;
  nis: string;
  nisn: string;
  namaLengkap: string;
  slmScores: Record<number, ComponentScoreDetail>;
  rataSlm: number | null;
  slmCount: number;
  asas: ComponentScoreDetail;
  totalKomponen: number;
  nilaiAkhir: number | null;
  kktp: number;
  status: KetercapaianStatus | 'Belum Dinilai';
  tpScores: StudentTpScore[];
  tpTertinggi: StudentTpScore | null;
  tpTerendah: StudentTpScore | null;
  capaianTertinggiText: string;
  capaianTerendahText: string;
  capaianKompetensi: string;
}

export interface SubjectFinalGradeSummary {
  totalSiswa: number;
  siswaDinilai: number;
  rataRataKelas: number;
  nilaiTertinggi: number;
  nilaiTerendah: number;
  tercapai: number;
  perluBimbingan: number;
  belumTercapai: number;
  persenKetuntasan: number;
  rataRataSlmKelas: number | null;
  rataRataAsasKelas: number | null;
  slmNumbers: number[];
  hasAsas: boolean;
  slmUsingNilaiJadiCount: number;
  asasUsingNilaiJadi: boolean;
  classTpList: ClassTpMasteryItem[];
  classTpTertinggi: ClassTpMasteryItem | null;
  classTpTerendah: ClassTpMasteryItem | null;
}

export interface SubjectFinalGradeReport {
  rombel: Rombel | null;
  subject: Subject | null;
  kktp: number;
  slmNumbers: number[];
  hasAsas: boolean;
  hasAnyData: boolean;
  rows: SubjectFinalGradeRow[];
  summary: SubjectFinalGradeSummary;
  formulaLabel: string;
  sourceModeLabel: string;
}

export interface ClassLedgerSubjectColumn {
  subject: Subject;
  kktp: number;
  slmCount: number;
  hasAsas: boolean;
  hasAnyData: boolean;
  siswaDinilai: number;
  rataRataMapel: number | null;
  totalTpDinilai: number;
  classTpList: ClassTpMasteryItem[];
  classTpTertinggi: ClassTpMasteryItem | null;
  classTpTerendah: ClassTpMasteryItem | null;
  selisihTp: number | null;
}

export interface ClassLedgerStudentRow {
  studentId: string;
  nis: string;
  nisn: string;
  namaLengkap: string;
  scoresBySubjectId: Record<
    string,
    {
      nilaiAkhir: number | null;
      rataSlm: number | null;
      asas: number | null;
      slmCount: number;
      kktp: number;
      status: KetercapaianStatus | 'Belum Dinilai';
      tpTertinggi: StudentTpScore | null;
      tpTerendah: StudentTpScore | null;
      capaianTertinggiText: string;
      capaianTerendahText: string;
      capaianKompetensi: string;
    }
  >;
  jumlahNilai: number;
  rataRataSemuaMapel: number | null;
  mapelDinilai: number;
  mapelTuntas: number;
  peringkat: number | null;
}

export interface ClassFinalLedgerReport {
  rombel: Rombel | null;
  subjectColumns: ClassLedgerSubjectColumn[];
  rows: ClassLedgerStudentRow[];
  summary: {
    totalSiswa: number;
    siswaDinilai: number;
    totalMapelAktif: number;
    mapelDenganNilai: number;
    rataRataKelas: number;
    rataTertinggi: number;
    rataTerendah: number;
  };
  formulaLabel: string;
  sourceModeLabel: string;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function formatFinalVal(val: number, roundToInteger: boolean): number {
  const clamped = Math.max(0, Math.min(100, val));
  return roundToInteger ? Math.round(clamped) : round1(clamped);
}

export function getFormulaLabel(mode: FinalGradeFormulaMode): string {
  return mode === 'kumulatif_langsung'
    ? 'Rata-Rata Kumulatif (Σ SLM + ASAS) ÷ Jumlah Komponen'
    : 'Rata-Rata Berimbang (Rata-Rata SLM + ASAS) ÷ 2';
}

export function getScoreSourceLabel(source: FinalGradeScoreSource): string {
  return source === 'auto_nilai_jadi'
    ? 'Otomatis (Prioritas Nilai Jadi R/P/Katrol → Nilai Asli Butir Soal)'
    : 'Nilai Asli Murni Butir Soal (SLM & ASAS)';
}

function parseTpOrder(kodeTp: string, lmHint?: number, tpHint?: number): { lm: number; tp: number } {
  const m = kodeTp.match(/LM\s*(\d+)\s*\.?\s*TP\s*(\d+)/i);
  if (m) {
    return { lm: Number(m[1]) || 0, tp: Number(m[2]) || 0 };
  }
  return { lm: Number(lmHint) || 0, tp: Number(tpHint) || 0 };
}

function formatTpPhrase(deskripsi: string, kodeTp: string): string {
  let clean = (deskripsi || '').trim().replace(/\.+$/, '');
  if (!clean) {
    return `kompetensi ${kodeTp}`;
  }
  clean = clean.replace(/^(peserta didik|siswa)\s+(dapat|mampu)\s+/i, '').trim();
  if (clean.length >= 2 && /[A-Z]/.test(clean[0]) && /[a-z]/.test(clean[1])) {
    clean = clean[0].toLowerCase() + clean.slice(1);
  }
  return clean;
}

function buildTpDescriptionLookup(
  competencyMappings: CompetencyMapping[],
  rombel: Rombel,
  subject: Subject
): Map<string, { deskripsi: string; lmNumber: number; tpNumber: number }> {
  const map = new Map<string, { deskripsi: string; lmNumber: number; tpNumber: number }>();

  // Prioritize exact rombel+subject mapping, then same tingkat+subject as fallback
  const matching = competencyMappings
    .filter((cm) => cm.subjectId === subject.id && (cm.rombelId === rombel.id || cm.tingkat === rombel.tingkat))
    .sort((a, b) => (a.rombelId === rombel.id ? -1 : b.rombelId === rombel.id ? 1 : 0));

  matching.forEach((cm) => {
    (cm.lingkupMateriList || []).forEach((lm) => {
      (lm.tujuanPembelajaran || []).forEach((tp) => {
        const code = (tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`).trim();
        if (!code || map.has(code)) return;
        map.set(code, {
          deskripsi: (tp.deskripsi || '').trim(),
          lmNumber: lm.lmNumber,
          tpNumber: tp.tpNumber,
        });
      });
    });
  });

  return map;
}

function buildCapaianNarratives(params: {
  tpTertinggi: StudentTpScore | null;
  tpTerendah: StudentTpScore | null;
  kktp: number;
}): {
  capaianTertinggiText: string;
  capaianTerendahText: string;
  capaianKompetensi: string;
} {
  const { tpTertinggi, tpTerendah, kktp } = params;

  if (!tpTertinggi) {
    return {
      capaianTertinggiText: '',
      capaianTerendahText: '',
      capaianKompetensi: '',
    };
  }

  const highPhrase = formatTpPhrase(tpTertinggi.deskripsi, tpTertinggi.kodeTp);
  let capaianTertinggiText = '';
  if (tpTertinggi.nilai >= Math.min(100, kktp + 12)) {
    capaianTertinggiText = `Menunjukkan penguasaan sangat baik dalam ${highPhrase} (${tpTertinggi.kodeTp}: ${tpTertinggi.nilai}).`;
  } else if (tpTertinggi.nilai >= kktp) {
    capaianTertinggiText = `Menunjukkan penguasaan baik dalam ${highPhrase} (${tpTertinggi.kodeTp}: ${tpTertinggi.nilai}).`;
  } else {
    capaianTertinggiText = `Menunjukkan capaian tertinggi dalam ${highPhrase} (${tpTertinggi.kodeTp}: ${tpTertinggi.nilai}).`;
  }

  let capaianTerendahText = '';
  if (tpTerendah) {
    const lowPhrase = formatTpPhrase(tpTerendah.deskripsi, tpTerendah.kodeTp);
    if (tpTerendah.nilai < kktp) {
      capaianTerendahText = `Perlu bimbingan dan penguatan dalam ${lowPhrase} (${tpTerendah.kodeTp}: ${tpTerendah.nilai}).`;
    } else if (tpTerendah.nilai < Math.min(100, kktp + 10)) {
      capaianTerendahText = `Perlu pemantapan lanjutan dalam ${lowPhrase} (${tpTerendah.kodeTp}: ${tpTerendah.nilai}).`;
    } else {
      capaianTerendahText = `Tetap pertahankan capaian baik dalam ${lowPhrase} (${tpTerendah.kodeTp}: ${tpTerendah.nilai}).`;
    }
  }

  const capaianKompetensi = [capaianTertinggiText, capaianTerendahText]
    .filter(Boolean)
    .join(' ');

  return {
    capaianTertinggiText,
    capaianTerendahText,
    capaianKompetensi,
  };
}

function resolveComponentScoresForKey(params: {
  mode: 'SLM' | 'ASAS';
  lmNumber: number;
  students: Student[];
  kktp: number;
  itemAssessment: ItemAssessment | null;
  gradeProcessing: GradeProcessing | null;
  scoreSource: FinalGradeScoreSource;
}): {
  byStudentId: Record<string, ComponentScoreDetail>;
  hasData: boolean;
  usedNilaiJadi: boolean;
} {
  const { mode, students, kktp, itemAssessment, gradeProcessing, scoreSource } = params;
  const byStudentId: Record<string, ComponentScoreDetail> = {};

  const extracted = extractOriginalScores({
    sourceMode: mode,
    students,
    itemAssessment,
  });

  if (scoreSource === 'auto_nilai_jadi' && gradeProcessing) {
    const computed = computeGradeProcessing({
      students,
      kktp: gradeProcessing.kktp || kktp,
      config: gradeProcessing.config,
      entries: gradeProcessing.entries || {},
      scoreByStudentId: extracted.scoreByStudentId,
      sourceLabel: extracted.sourceLabel,
      hasSourceData: extracted.hasSourceData,
    });

    let anyFound = false;
    computed.rows.forEach((row) => {
      const hasValid = row.hasOriginalScore || row.nilaiEvaluasi > 0 || row.nilaiJadi > 0;
      if (hasValid) {
        byStudentId[row.studentId] = {
          score: row.nilaiJadi,
          source: 'nilai_jadi',
        };
        anyFound = true;
      } else {
        byStudentId[row.studentId] = { score: null, source: 'none' };
      }
    });

    if (anyFound) {
      return { byStudentId, hasData: true, usedNilaiJadi: true };
    }
  }

  let anyRaw = false;
  students.forEach((st) => {
    const rec = extracted.scoreByStudentId[st.id];
    if (rec && rec.hasScore) {
      byStudentId[st.id] = { score: rec.score, source: 'nilai_asli' };
      anyRaw = true;
    } else {
      byStudentId[st.id] = { score: null, source: 'none' };
    }
  });

  return { byStudentId, hasData: anyRaw, usedNilaiJadi: false };
}

/**
 * Computes the cumulative Final Grade (SLM 1..10 + ASAS) and TP mastery (highest & lowest TP)
 * for a specific Rombel and Subject.
 */
export function computeSubjectFinalGrades(params: {
  rombel: Rombel | null;
  subject: Subject | null;
  students: Student[];
  itemAssessments: ItemAssessment[];
  gradeProcessings: GradeProcessing[];
  competencyMappings?: CompetencyMapping[];
  options: FinalGradeCalculationOptions;
}): SubjectFinalGradeReport {
  const {
    rombel,
    subject,
    students,
    itemAssessments,
    gradeProcessings,
    competencyMappings = [],
    options,
  } = params;

  const rombelStudents = rombel
    ? students
        .filter((s) => s.rombelId === rombel.id)
        .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap))
    : [];

  const kktp =
    rombel && subject
      ? Number(subject.kktpPerJenjang[getKktpKey(rombel.tingkat)]) || 75
      : 75;

  const formulaLabel = getFormulaLabel(options.formulaMode);
  const sourceModeLabel = getScoreSourceLabel(options.scoreSource);

  if (!rombel || !subject) {
    return {
      rombel,
      subject,
      kktp,
      slmNumbers: [],
      hasAsas: false,
      hasAnyData: false,
      rows: [],
      summary: {
        totalSiswa: 0,
        siswaDinilai: 0,
        rataRataKelas: 0,
        nilaiTertinggi: 0,
        nilaiTerendah: 0,
        tercapai: 0,
        perluBimbingan: 0,
        belumTercapai: 0,
        persenKetuntasan: 0,
        rataRataSlmKelas: null,
        rataRataAsasKelas: null,
        slmNumbers: [],
        hasAsas: false,
        slmUsingNilaiJadiCount: 0,
        asasUsingNilaiJadi: false,
        classTpList: [],
        classTpTertinggi: null,
        classTpTerendah: null,
      },
      formulaLabel,
      sourceModeLabel,
    };
  }

  // Match all SLM and ASAS records for this rombel + subject (with safe rombelNama fallback if rombelId changed)
  const normRombelNama = (rombel.namaRombel || '').trim().toLowerCase();
  const matchesRombel = (recRombelId: string, recRombelNama?: string) =>
    recRombelId === rombel.id ||
    (Boolean(normRombelNama) && (recRombelNama || '').trim().toLowerCase() === normRombelNama);

  const exactItems = itemAssessments.filter(
    (ia) => ia.rombelId === rombel.id && ia.subjectId === subject.id
  );
  const matchingItems =
    exactItems.length > 0
      ? exactItems
      : itemAssessments.filter(
          (ia) => matchesRombel(ia.rombelId, ia.rombelNama) && ia.subjectId === subject.id
        );

  const exactProcs = gradeProcessings.filter(
    (gp) => gp.rombelId === rombel.id && gp.subjectId === subject.id
  );
  const matchingProcs =
    exactProcs.length > 0
      ? exactProcs
      : gradeProcessings.filter(
          (gp) => matchesRombel(gp.rombelId, gp.rombelNama) && gp.subjectId === subject.id
        );

  const countPopulatedScores = (ia: ItemAssessment): number =>
    Object.values(ia.studentScores || {}).filter(
      (row) => row && Object.keys(row).length > 0
    ).length;

  const pickBestItem = (candidates: ItemAssessment[]): ItemAssessment | null => {
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];
    return [...candidates].sort((a, b) => countPopulatedScores(b) - countPopulatedScores(a))[0];
  };

  const countPopulatedProc = (gp: GradeProcessing): number =>
    Object.keys(gp.entries || {}).length;

  const pickBestProc = (candidates: GradeProcessing[]): GradeProcessing | null => {
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];
    return [...candidates].sort((a, b) => countPopulatedProc(b) - countPopulatedProc(a))[0];
  };

  const tpDescLookup = buildTpDescriptionLookup(competencyMappings, rombel, subject);

  const slmNumSet = new Set<number>();
  matchingItems.forEach((ia) => {
    if (ia.mode === 'SLM' && ia.lmNumber >= 1 && ia.lmNumber <= 10) {
      slmNumSet.add(ia.lmNumber);
    }
  });
  matchingProcs.forEach((gp) => {
    if (gp.sourceMode === 'SLM' && gp.lmNumber >= 1 && gp.lmNumber <= 10) {
      slmNumSet.add(gp.lmNumber);
    }
  });

  const candidateSlmNumbers = Array.from(slmNumSet).sort((a, b) => a - b);

  // Resolve score maps for each candidate LM
  const activeSlmNumbers: number[] = [];
  const slmComponentMaps: Record<number, Record<string, ComponentScoreDetail>> = {};
  let slmUsingNilaiJadiCount = 0;

  candidateSlmNumbers.forEach((lmNum) => {
    const item = pickBestItem(
      matchingItems.filter((ia) => ia.mode === 'SLM' && ia.lmNumber === lmNum)
    );
    const proc = pickBestProc(
      matchingProcs.filter((gp) => gp.sourceMode === 'SLM' && gp.lmNumber === lmNum)
    );

    const resolved = resolveComponentScoresForKey({
      mode: 'SLM',
      lmNumber: lmNum,
      students: rombelStudents,
      kktp,
      itemAssessment: item,
      gradeProcessing: proc,
      scoreSource: options.scoreSource,
    });

    if (resolved.hasData) {
      activeSlmNumbers.push(lmNum);
      slmComponentMaps[lmNum] = resolved.byStudentId;
      if (resolved.usedNilaiJadi) slmUsingNilaiJadiCount += 1;
    }
  });

  // Resolve ASAS component
  const asasItem = pickBestItem(matchingItems.filter((ia) => ia.mode === 'ASAS'));
  const asasProc = pickBestProc(matchingProcs.filter((gp) => gp.sourceMode === 'ASAS'));
  const asasResolved = resolveComponentScoresForKey({
    mode: 'ASAS',
    lmNumber: 0,
    students: rombelStudents,
    kktp,
    itemAssessment: asasItem,
    gradeProcessing: asasProc,
    scoreSource: options.scoreSource,
  });

  const hasAsas = asasResolved.hasData;
  const hasAnyData = activeSlmNumbers.length > 0 || hasAsas;

  // Deduplicate matchingItems (best populated doc per SLM lmNumber and ASAS) so TP scores are never double-counted
  const activeBestItems: ItemAssessment[] = [];
  candidateSlmNumbers.forEach((lmNum) => {
    const best = pickBestItem(
      matchingItems.filter((ia) => ia.mode === 'SLM' && ia.lmNumber === lmNum)
    );
    if (best) activeBestItems.push(best);
  });
  if (asasItem) activeBestItems.push(asasItem);

  // Track class-wide TP averages & mastery across students
  const classTpAccum = new Map<
    string,
    {
      sumNilai: number;
      count: number;
      maxNilai: number;
      minNilai: number;
      tuntasCount: number;
      deskripsi: string;
      lmNumber: number;
      tpNumber: number;
    }
  >();

  const rows: SubjectFinalGradeRow[] = rombelStudents.map((st) => {
    const slmScores: Record<number, ComponentScoreDetail> = {};
    const validSlmVals: number[] = [];

    activeSlmNumbers.forEach((lmNum) => {
      const detail = slmComponentMaps[lmNum]?.[st.id] || { score: null, source: 'none' };
      slmScores[lmNum] = detail;
      if (detail.score !== null) {
        validSlmVals.push(detail.score);
      }
    });

    const rataSlm =
      validSlmVals.length > 0
        ? round1(validSlmVals.reduce((acc, v) => acc + v, 0) / validSlmVals.length)
        : null;

    const asasDetail = hasAsas
      ? asasResolved.byStudentId[st.id] || { score: null, source: 'none' }
      : { score: null, source: 'none' as const };

    const totalKomponen = validSlmVals.length + (asasDetail.score !== null ? 1 : 0);

    let nilaiAkhir: number | null = null;
    if (totalKomponen > 0) {
      if (options.formulaMode === 'kumulatif_langsung') {
        const sumAll =
          validSlmVals.reduce((acc, v) => acc + v, 0) + (asasDetail.score ?? 0);
        nilaiAkhir = formatFinalVal(sumAll / totalKomponen, options.roundToInteger);
      } else {
        if (rataSlm !== null && asasDetail.score !== null) {
          nilaiAkhir = formatFinalVal((rataSlm + asasDetail.score) / 2, options.roundToInteger);
        } else if (rataSlm !== null) {
          nilaiAkhir = formatFinalVal(rataSlm, options.roundToInteger);
        } else if (asasDetail.score !== null) {
          nilaiAkhir = formatFinalVal(asasDetail.score, options.roundToInteger);
        }
      }
    }

    // Aggregate per-TP scores across all deduplicated active SLM & ASAS ItemAssessments
    const stTpMap = new Map<
      string,
      { obtained: number; max: number; lmNumber: number; tpNumber: number }
    >();

    activeBestItems.forEach((ia) => {
      const stRow = ia.studentScores?.[st.id];
      if (!stRow || Object.keys(stRow).length === 0) return;
      (ia.questions || []).forEach((q) => {
        const rawCode = (q.kodeTp || '').trim();
        const code =
          rawCode || (q.lmNumber > 0 && q.tpNumber > 0 ? `LM${q.lmNumber}.TP${q.tpNumber}` : '');
        if (!code || code === '-') return;
        const qMax = Math.max(1, Number(q.skorMax) || 1);
        const rawScore = stRow[String(q.no)];
        const val = typeof rawScore === 'number' && Number.isFinite(rawScore) ? rawScore : 0;
        const ord = parseTpOrder(code, q.lmNumber, q.tpNumber);
        const prev = stTpMap.get(code) || {
          obtained: 0,
          max: 0,
          lmNumber: ord.lm,
          tpNumber: ord.tp,
        };
        prev.obtained += Math.max(0, Math.min(qMax, val));
        prev.max += qMax;
        stTpMap.set(code, prev);
      });
    });

    const tpScores: StudentTpScore[] = Array.from(stTpMap.entries())
      .map(([kodeTp, acc]) => {
        const meta = tpDescLookup.get(kodeTp);
        const nilai = acc.max > 0 ? round1(Math.max(0, Math.min(100, (acc.obtained / acc.max) * 100))) : 0;
        const deskripsi = meta?.deskripsi || `Tujuan Pembelajaran ${kodeTp}`;
        const lmNumber = meta?.lmNumber || acc.lmNumber;
        const tpNumber = meta?.tpNumber || acc.tpNumber;

        // Add to class accumulator
        const clsPrev = classTpAccum.get(kodeTp);
        if (clsPrev) {
          clsPrev.sumNilai += nilai;
          clsPrev.count += 1;
          clsPrev.maxNilai = Math.max(clsPrev.maxNilai, nilai);
          clsPrev.minNilai = Math.min(clsPrev.minNilai, nilai);
          if (nilai >= kktp) clsPrev.tuntasCount += 1;
        } else {
          classTpAccum.set(kodeTp, {
            sumNilai: nilai,
            count: 1,
            maxNilai: nilai,
            minNilai: nilai,
            tuntasCount: nilai >= kktp ? 1 : 0,
            deskripsi,
            lmNumber,
            tpNumber,
          });
        }

        return {
          kodeTp,
          deskripsi,
          nilai,
          totalSkor: round1(acc.obtained),
          totalSkorMax: round1(acc.max),
          lmNumber,
          tpNumber,
        };
      })
      .sort((a, b) => a.lmNumber - b.lmNumber || a.tpNumber - b.tpNumber || a.kodeTp.localeCompare(b.kodeTp));

    let tpTertinggi: StudentTpScore | null = null;
    let tpTerendah: StudentTpScore | null = null;

    if (tpScores.length === 1) {
      tpTertinggi = tpScores[0];
      tpTerendah = null;
    } else if (tpScores.length >= 2) {
      // Highest: max nilai (earliest LM/TP on tie)
      tpTertinggi = tpScores.reduce((best, cur) => (cur.nilai > best.nilai ? cur : best), tpScores[0]);
      // Lowest: min nilai among remaining TPs so highest & lowest are distinct when >= 2 TPs exist
      const others = tpScores.filter((t) => t.kodeTp !== tpTertinggi!.kodeTp);
      tpTerendah = others.reduce((worst, cur) => (cur.nilai < worst.nilai ? cur : worst), others[0]);
    }

    const { capaianTertinggiText, capaianTerendahText, capaianKompetensi } = buildCapaianNarratives({
      tpTertinggi,
      tpTerendah,
      kktp,
    });

    const status: SubjectFinalGradeRow['status'] =
      nilaiAkhir !== null ? computeStatusKetercapaian(nilaiAkhir, kktp) : 'Belum Dinilai';

    return {
      studentId: st.id,
      nis: st.nis,
      nisn: st.nisn,
      namaLengkap: st.namaLengkap,
      slmScores,
      rataSlm,
      slmCount: validSlmVals.length,
      asas: asasDetail,
      totalKomponen,
      nilaiAkhir,
      kktp,
      status,
      tpScores,
      tpTertinggi,
      tpTerendah,
      capaianTertinggiText,
      capaianTerendahText,
      capaianKompetensi,
    };
  });

  const classTpList: ClassTpMasteryItem[] = Array.from(classTpAccum.entries())
    .map(([kodeTp, acc]) => {
      const belumTuntasCount = Math.max(0, acc.count - acc.tuntasCount);
      return {
        kodeTp,
        deskripsi: acc.deskripsi,
        rataNilai: acc.count > 0 ? round1(acc.sumNilai / acc.count) : 0,
        nilaiTertinggi: acc.count > 0 ? acc.maxNilai : 0,
        nilaiTerendah: acc.count > 0 ? acc.minNilai : 0,
        tuntasCount: acc.tuntasCount,
        belumTuntasCount,
        persenTuntas: acc.count > 0 ? round1((acc.tuntasCount / acc.count) * 100) : 0,
        jumlahSiswa: acc.count,
        lmNumber: acc.lmNumber,
        tpNumber: acc.tpNumber,
      };
    })
    .sort((a, b) => a.lmNumber - b.lmNumber || a.tpNumber - b.tpNumber || a.kodeTp.localeCompare(b.kodeTp));

  let classTpTertinggi: ClassTpMasteryItem | null = null;
  let classTpTerendah: ClassTpMasteryItem | null = null;
  if (classTpList.length === 1) {
    classTpTertinggi = classTpList[0];
  } else if (classTpList.length >= 2) {
    classTpTertinggi = classTpList.reduce(
      (best, cur) => (cur.rataNilai > best.rataNilai ? cur : best),
      classTpList[0]
    );
    const others = classTpList.filter((t) => t.kodeTp !== classTpTertinggi!.kodeTp);
    classTpTerendah = others.reduce(
      (worst, cur) => (cur.rataNilai < worst.rataNilai ? cur : worst),
      others[0]
    );
  }

  const gradedRows = rows.filter((r) => r.nilaiAkhir !== null);
  const gradedVals = gradedRows.map((r) => r.nilaiAkhir as number);
  const slmAvgs = rows.filter((r) => r.rataSlm !== null).map((r) => r.rataSlm as number);
  const asasVals = rows.filter((r) => r.asas.score !== null).map((r) => r.asas.score as number);

  const tercapai = gradedRows.filter((r) => r.status === 'Tercapai').length;
  const perluBimbingan = gradedRows.filter((r) => r.status === 'Perlu Bimbingan').length;
  const belumTercapai = gradedRows.filter((r) => r.status === 'Belum Tercapai').length;

  return {
    rombel,
    subject,
    kktp,
    slmNumbers: activeSlmNumbers,
    hasAsas,
    hasAnyData,
    rows,
    summary: {
      totalSiswa: rows.length,
      siswaDinilai: gradedRows.length,
      rataRataKelas:
        gradedVals.length > 0
          ? round1(gradedVals.reduce((a, b) => a + b, 0) / gradedVals.length)
          : 0,
      nilaiTertinggi: gradedVals.length > 0 ? Math.max(...gradedVals) : 0,
      nilaiTerendah: gradedVals.length > 0 ? Math.min(...gradedVals) : 0,
      tercapai,
      perluBimbingan,
      belumTercapai,
      persenKetuntasan:
        gradedRows.length > 0 ? round1((tercapai / gradedRows.length) * 100) : 0,
      rataRataSlmKelas:
        slmAvgs.length > 0
          ? round1(slmAvgs.reduce((a, b) => a + b, 0) / slmAvgs.length)
          : null,
      rataRataAsasKelas:
        asasVals.length > 0
          ? round1(asasVals.reduce((a, b) => a + b, 0) / asasVals.length)
          : null,
      slmNumbers: activeSlmNumbers,
      hasAsas,
      slmUsingNilaiJadiCount,
      asasUsingNilaiJadi: asasResolved.usedNilaiJadi,
      classTpList,
      classTpTertinggi,
      classTpTerendah,
    },
    formulaLabel,
    sourceModeLabel,
  };
}

/**
 * Computes the complete homeroom ledger aggregating cumulative SLM + ASAS Final Grades
 * and highest/lowest TP competency achievements across all active subjects for a given Rombel.
 */
export function computeClassFinalLedger(params: {
  rombel: Rombel | null;
  subjects: Subject[];
  students: Student[];
  itemAssessments: ItemAssessment[];
  gradeProcessings: GradeProcessing[];
  competencyMappings?: CompetencyMapping[];
  options: FinalGradeCalculationOptions;
}): ClassFinalLedgerReport {
  const {
    rombel,
    subjects,
    students,
    itemAssessments,
    gradeProcessings,
    competencyMappings = [],
    options,
  } = params;

  const formulaLabel = getFormulaLabel(options.formulaMode);
  const sourceModeLabel = getScoreSourceLabel(options.scoreSource);

  if (!rombel) {
    return {
      rombel: null,
      subjectColumns: [],
      rows: [],
      summary: {
        totalSiswa: 0,
        siswaDinilai: 0,
        totalMapelAktif: 0,
        mapelDenganNilai: 0,
        rataRataKelas: 0,
        rataTertinggi: 0,
        rataTerendah: 0,
      },
      formulaLabel,
      sourceModeLabel,
    };
  }

  const kktpKey = getKktpKey(rombel.tingkat);
  const activeSubjects = [...subjects]
    .filter((s) => s.aktifPerJenjang[kktpKey])
    .sort((a, b) => a.urutan - b.urutan);

  const rombelStudents = students
    .filter((s) => s.rombelId === rombel.id)
    .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));

  const perSubjectReports = activeSubjects.map((subject) =>
    computeSubjectFinalGrades({
      rombel,
      subject,
      students: rombelStudents,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      options,
    })
  );

  const subjectColumns: ClassLedgerSubjectColumn[] = perSubjectReports.map((rep) => {
    const tpHigh = rep.summary.classTpTertinggi;
    const tpLow = rep.summary.classTpTerendah;
    const selisihTp =
      tpHigh && tpLow
        ? round1(tpHigh.rataNilai - tpLow.rataNilai)
        : tpHigh
          ? 0
          : null;

    return {
      subject: rep.subject!,
      kktp: rep.kktp,
      slmCount: rep.slmNumbers.length,
      hasAsas: rep.hasAsas,
      hasAnyData: rep.hasAnyData,
      siswaDinilai: rep.summary.siswaDinilai,
      rataRataMapel: rep.summary.siswaDinilai > 0 ? rep.summary.rataRataKelas : null,
      totalTpDinilai: rep.summary.classTpList.length,
      classTpList: rep.summary.classTpList,
      classTpTertinggi: tpHigh,
      classTpTerendah: tpLow,
      selisihTp,
    };
  });

  const rowMapBySubject = new Map<string, Map<string, SubjectFinalGradeRow>>();
  perSubjectReports.forEach((rep) => {
    if (!rep.subject) return;
    const m = new Map<string, SubjectFinalGradeRow>();
    rep.rows.forEach((r) => m.set(r.studentId, r));
    rowMapBySubject.set(rep.subject.id, m);
  });

  const baseRows: ClassLedgerStudentRow[] = rombelStudents.map((st) => {
    const scoresBySubjectId: ClassLedgerStudentRow['scoresBySubjectId'] = {};
    let jumlahNilai = 0;
    let mapelDinilai = 0;
    let mapelTuntas = 0;

    activeSubjects.forEach((subj) => {
      const rec = rowMapBySubject.get(subj.id)?.get(st.id);
      const val = rec?.nilaiAkhir ?? null;
      const kktp = Number(subj.kktpPerJenjang[kktpKey]) || 75;
      const status = rec?.status ?? 'Belum Dinilai';

      scoresBySubjectId[subj.id] = {
        nilaiAkhir: val,
        rataSlm: rec?.rataSlm ?? null,
        asas: rec?.asas.score ?? null,
        slmCount: rec?.slmCount ?? 0,
        kktp,
        status,
        tpTertinggi: rec?.tpTertinggi ?? null,
        tpTerendah: rec?.tpTerendah ?? null,
        capaianTertinggiText: rec?.capaianTertinggiText ?? '',
        capaianTerendahText: rec?.capaianTerendahText ?? '',
        capaianKompetensi: rec?.capaianKompetensi ?? '',
      };

      if (val !== null) {
        jumlahNilai += val;
        mapelDinilai += 1;
        if (status === 'Tercapai') mapelTuntas += 1;
      }
    });

    const rataRataSemuaMapel = mapelDinilai > 0 ? round1(jumlahNilai / mapelDinilai) : null;

    return {
      studentId: st.id,
      nis: st.nis,
      nisn: st.nisn,
      namaLengkap: st.namaLengkap,
      scoresBySubjectId,
      jumlahNilai: round1(jumlahNilai),
      rataRataSemuaMapel,
      mapelDinilai,
      mapelTuntas,
      peringkat: null,
    };
  });

  const ranked = baseRows
    .filter((r) => r.rataRataSemuaMapel !== null)
    .sort((a, b) => (b.rataRataSemuaMapel ?? 0) - (a.rataRataSemuaMapel ?? 0));

  const rankByStudentId = new Map<string, number>();
  ranked.forEach((row, idx) => {
    if (idx > 0 && row.rataRataSemuaMapel === ranked[idx - 1].rataRataSemuaMapel) {
      rankByStudentId.set(row.studentId, rankByStudentId.get(ranked[idx - 1].studentId) || idx + 1);
    } else {
      rankByStudentId.set(row.studentId, idx + 1);
    }
  });

  const rows = baseRows.map((r) => ({
    ...r,
    peringkat: rankByStudentId.get(r.studentId) ?? null,
  }));

  const avgs = rows
    .filter((r) => r.rataRataSemuaMapel !== null)
    .map((r) => r.rataRataSemuaMapel as number);

  return {
    rombel,
    subjectColumns,
    rows,
    summary: {
      totalSiswa: rows.length,
      siswaDinilai: avgs.length,
      totalMapelAktif: activeSubjects.length,
      mapelDenganNilai: subjectColumns.filter((c) => c.hasAnyData).length,
      rataRataKelas:
        avgs.length > 0 ? round1(avgs.reduce((a, b) => a + b, 0) / avgs.length) : 0,
      rataTertinggi: avgs.length > 0 ? Math.max(...avgs) : 0,
      rataTerendah: avgs.length > 0 ? Math.min(...avgs) : 0,
    },
    formulaLabel,
    sourceModeLabel,
  };
}
