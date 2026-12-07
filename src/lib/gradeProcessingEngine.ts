import type {
  Assessment,
  GradeProcessingConfig,
  GradeSourceMode,
  ItemAssessment,
  Student,
  StudentRemedialEntry,
} from '../types/siakad';

export type FollowUpCategory = 'Remedial' | 'Pengayaan';

export interface GradeProcessingRow {
  studentId: string;
  nis: string;
  nisn: string;
  namaLengkap: string;
  nilaiAsli: number;
  hasOriginalScore: boolean;
  kategori: FollowUpCategory;
  r1: number | null;
  r2: number | null;
  p: number | null;
  bestRemedial: number | null;
  nilaiEvaluasi: number;
  cappedAtKktp: boolean;
  enrichmentApplied: boolean;
  nilaiJadi: number;
  selisihKatrol: number;
  selisihTotal: number;
  tuntasAwal: boolean;
  tuntasEvaluasi: boolean;
  tuntasAkhir: boolean;
  catatan: string;
}

export interface GradeProcessingSummary {
  totalSiswa: number;
  siswaDenganNilaiAsli: number;
  jumlahRemedial: number;
  jumlahPengayaan: number;
  remedialSudahInput: number;
  pengayaanSudahInput: number;
  jumlahDikunciKktp: number;
  tuntasAwal: number;
  tuntasEvaluasi: number;
  tuntasAkhir: number;
  persenTuntasAwal: number;
  persenTuntasEvaluasi: number;
  persenTuntasAkhir: number;
  rataNilaiAsli: number;
  rataNilaiEvaluasi: number;
  rataNilaiJadi: number;
  obsMin: number;
  obsMax: number;
  asliMin: number;
  asliMax: number;
  jadiMin: number;
  jadiMax: number;
}

export interface GradeProcessingResult {
  rows: GradeProcessingRow[];
  summary: GradeProcessingSummary;
  sourceLabel: string;
  hasSourceData: boolean;
}

export function createDefaultGradeProcessingConfig(kktp: number): GradeProcessingConfig {
  const safeKktp = Math.max(0, Math.min(100, Math.round(Number(kktp) || 75)));
  const defaultMin = Math.min(98, safeKktp + 1);
  const defaultMax = Math.min(100, Math.max(defaultMin + 10, 95));
  return {
    remedialCapMode: 'cap_kktp',
    allowRemedialEnrichmentOverride: false,
    enrichmentRule: 'max_score',
    katrolEnabled: false,
    katrolMin: defaultMin,
    katrolMax: defaultMax,
    roundToInteger: true,
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function formatFinalScore(val: number, roundToInteger: boolean): number {
  const clamped = Math.max(0, Math.min(100, val));
  return roundToInteger ? Math.round(clamped) : round1(clamped);
}

/**
 * Extracts original scores (Daftar Nilai Asli) automatically from existing
 * ItemAssessment (SLM / ASAS) or Assessment (Rekap Nilai) records without re-entry.
 */
export function extractOriginalScores(params: {
  sourceMode: GradeSourceMode;
  students: Student[];
  itemAssessment?: ItemAssessment | null;
  rekapAssessments?: Assessment[];
}): {
  scoreByStudentId: Record<string, { score: number; hasScore: boolean }>;
  hasSourceData: boolean;
  sourceLabel: string;
} {
  const { sourceMode, students, itemAssessment, rekapAssessments = [] } = params;
  const scoreByStudentId: Record<string, { score: number; hasScore: boolean }> = {};

  if (sourceMode === 'SLM' || sourceMode === 'ASAS') {
    if (!itemAssessment || itemAssessment.questions.length === 0) {
      students.forEach((s) => {
        scoreByStudentId[s.id] = { score: 0, hasScore: false };
      });
      return {
        scoreByStudentId,
        hasSourceData: false,
        sourceLabel:
          sourceMode === 'SLM'
            ? 'Belum ada data Input Butir Soal SLM pada LM ini'
            : 'Belum ada data Input Butir Soal ASAS',
      };
    }

    const totalMax = itemAssessment.questions.reduce(
      (sum, q) => sum + (Number(q.skorMax) || 0),
      0
    );

    let anyScore = false;
    students.forEach((st) => {
      const row = itemAssessment.studentScores?.[st.id];
      if (!row || Object.keys(row).length === 0 || totalMax <= 0) {
        scoreByStudentId[st.id] = { score: 0, hasScore: false };
        return;
      }
      const totalObtained = itemAssessment.questions.reduce(
        (sum, q) => sum + (Number(row[String(q.no)]) || 0),
        0
      );
      const nilai = round1(Math.max(0, Math.min(100, (totalObtained / totalMax) * 100)));
      scoreByStudentId[st.id] = { score: nilai, hasScore: true };
      anyScore = true;
    });

    return {
      scoreByStudentId,
      hasSourceData: anyScore,
      sourceLabel:
        sourceMode === 'SLM'
          ? `Input Butir Soal SLM LM ${itemAssessment.lmNumber} (${itemAssessment.questions.length} butir, Skor Maks ${totalMax})`
          : `Input Butir Soal ASAS (${itemAssessment.questions.length} butir, Skor Maks ${totalMax})`,
    };
  }

  // REKAP mode: pull from assessments collection
  const byStudent = new Map<string, Assessment>();
  rekapAssessments.forEach((a) => byStudent.set(a.studentId, a));

  let anyRekap = false;
  students.forEach((st) => {
    const rec = byStudent.get(st.id);
    if (rec && Number.isFinite(Number(rec.nilaiAkhir))) {
      scoreByStudentId[st.id] = {
        score: round1(Math.max(0, Math.min(100, Number(rec.nilaiAkhir)))),
        hasScore: true,
      };
      anyRekap = true;
    } else {
      scoreByStudentId[st.id] = { score: 0, hasScore: false };
    }
  });

  return {
    scoreByStudentId,
    hasSourceData: anyRekap,
    sourceLabel: anyRekap
      ? `Rekap Nilai Akhir & KKTP (${rekapAssessments.length} data tersimpan)`
      : 'Belum ada data Rekap Nilai pada rombel & mapel ini',
  };
}

export function computeGradeProcessing(params: {
  students: Student[];
  kktp: number;
  config: GradeProcessingConfig;
  entries: Record<string, StudentRemedialEntry>;
  scoreByStudentId: Record<string, { score: number; hasScore: boolean }>;
  sourceLabel: string;
  hasSourceData: boolean;
}): GradeProcessingResult {
  const { students, kktp, config, entries, scoreByStudentId, sourceLabel, hasSourceData } = params;
  const safeKktp = Math.max(0, Math.min(100, Number(kktp) || 75));

  const parseOptScore = (v: number | null | undefined): number | null => {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return null;
    return round1(Math.max(0, Math.min(100, Number(v))));
  };

  // Pass 1: Evaluate Remedial (R1, R2) & Pengayaan (P) rules per student
  const evaluated = students.map((st) => {
    const src = scoreByStudentId[st.id] || { score: 0, hasScore: false };
    const entry = entries[st.id];
    const nilaiAsli = src.hasScore
      ? src.score
      : entry && Number.isFinite(entry.nilaiAsliAudit)
      ? round1(Math.max(0, Math.min(100, entry.nilaiAsliAudit)))
      : 0;
    const hasOriginalScore = src.hasScore;

    const kategori: FollowUpCategory = nilaiAsli < safeKktp ? 'Remedial' : 'Pengayaan';
    const r1 = parseOptScore(entry?.r1);
    const r2 = parseOptScore(entry?.r2);
    const p = parseOptScore(entry?.p);

    const remedialCandidates = [r1, r2].filter((v): v is number => v !== null);
    const bestRemedial =
      remedialCandidates.length > 0 ? Math.max(...remedialCandidates) : null;

    let nilaiEvaluasi = nilaiAsli;
    let cappedAtKktp = false;
    let enrichmentApplied = false;

    if (kategori === 'Remedial') {
      if (bestRemedial !== null) {
        if (config.remedialCapMode === 'cap_kktp') {
          if (bestRemedial > safeKktp) {
            nilaiEvaluasi = Math.max(nilaiAsli, safeKktp);
            cappedAtKktp = true;
          } else {
            nilaiEvaluasi = Math.max(nilaiAsli, bestRemedial);
          }

          // Configurable school policy override: student completed remedial >= KKTP AND joined Pengayaan (P)
          if (
            config.allowRemedialEnrichmentOverride &&
            bestRemedial >= safeKktp &&
            p !== null
          ) {
            const baseForP = Math.max(nilaiEvaluasi, safeKktp);
            if (config.enrichmentRule === 'max_score') {
              nilaiEvaluasi = Math.max(baseForP, p);
            } else if (config.enrichmentRule === 'avg_score') {
              nilaiEvaluasi = Math.max(baseForP, (baseForP + p) / 2);
            }
            if (nilaiEvaluasi > safeKktp) {
              cappedAtKktp = false;
              enrichmentApplied = true;
            }
          }
        } else if (config.remedialCapMode === 'best_score') {
          nilaiEvaluasi = Math.max(nilaiAsli, bestRemedial);
        } else {
          // avg_original_remedial
          nilaiEvaluasi = Math.max(nilaiAsli, (nilaiAsli + bestRemedial) / 2);
        }
      }
    } else {
      // Pengayaan (nilaiAsli >= KKTP)
      if (p !== null) {
        if (config.enrichmentRule === 'max_score') {
          nilaiEvaluasi = Math.max(nilaiAsli, p);
          enrichmentApplied = p > nilaiAsli;
        } else if (config.enrichmentRule === 'avg_score') {
          nilaiEvaluasi = Math.max(nilaiAsli, (nilaiAsli + p) / 2);
          enrichmentApplied = nilaiEvaluasi > nilaiAsli;
        } else {
          nilaiEvaluasi = nilaiAsli;
        }
      }
    }

    nilaiEvaluasi = round1(Math.max(0, Math.min(100, nilaiEvaluasi)));

    return {
      studentId: st.id,
      nis: st.nis,
      nisn: st.nisn,
      namaLengkap: st.namaLengkap,
      nilaiAsli,
      hasOriginalScore,
      kategori,
      r1,
      r2,
      p,
      bestRemedial,
      nilaiEvaluasi,
      cappedAtKktp,
      enrichmentApplied,
      catatan: entry?.catatan || '',
    };
  });

  // Pass 2: Range-based Katrol Nilai (proportional linear scaling preserving rank order)
  const scoredRows = evaluated.filter((r) => r.hasOriginalScore || r.nilaiEvaluasi > 0);
  const evalValues = scoredRows.map((r) => r.nilaiEvaluasi);
  const obsMin = evalValues.length > 0 ? Math.min(...evalValues) : 0;
  const obsMax = evalValues.length > 0 ? Math.max(...evalValues) : 0;

  const targetMin = Math.max(0, Math.min(100, Number(config.katrolMin) || safeKktp + 1));
  const targetMax = Math.max(targetMin, Math.min(100, Number(config.katrolMax) || 95));

  const rows: GradeProcessingRow[] = evaluated.map((r) => {
    let rawFinal = r.nilaiEvaluasi;

    if (config.katrolEnabled && (r.hasOriginalScore || r.nilaiEvaluasi > 0)) {
      if (obsMax > obsMin) {
        rawFinal =
          targetMin + ((r.nilaiEvaluasi - obsMin) / (obsMax - obsMin)) * (targetMax - targetMin);
      } else {
        rawFinal = targetMin;
      }
    }

    const nilaiJadi =
      r.hasOriginalScore || r.nilaiEvaluasi > 0
        ? formatFinalScore(rawFinal, config.roundToInteger)
        : 0;

    return {
      ...r,
      nilaiJadi,
      selisihKatrol: round1(nilaiJadi - r.nilaiEvaluasi),
      selisihTotal: round1(nilaiJadi - r.nilaiAsli),
      tuntasAwal: r.hasOriginalScore && r.nilaiAsli >= safeKktp,
      tuntasEvaluasi: (r.hasOriginalScore || r.nilaiEvaluasi > 0) && r.nilaiEvaluasi >= safeKktp,
      tuntasAkhir: (r.hasOriginalScore || r.nilaiEvaluasi > 0) && nilaiJadi >= safeKktp,
    };
  });

  // Summary statistics
  const totalSiswa = rows.length;
  const withScore = rows.filter((r) => r.hasOriginalScore);
  const denom = withScore.length || totalSiswa || 1;

  const jumlahRemedial = rows.filter((r) => r.hasOriginalScore && r.kategori === 'Remedial').length;
  const jumlahPengayaan = rows.filter(
    (r) => r.hasOriginalScore && r.kategori === 'Pengayaan'
  ).length;
  const remedialSudahInput = rows.filter(
    (r) => r.kategori === 'Remedial' && r.bestRemedial !== null
  ).length;
  const pengayaanSudahInput = rows.filter(
    (r) => r.kategori === 'Pengayaan' && r.p !== null
  ).length;
  const jumlahDikunciKktp = rows.filter((r) => r.cappedAtKktp).length;

  const tuntasAwal = rows.filter((r) => r.tuntasAwal).length;
  const tuntasEvaluasi = rows.filter((r) => r.tuntasEvaluasi).length;
  const tuntasAkhir = rows.filter((r) => r.tuntasAkhir).length;

  const activeSet = withScore.length > 0 ? withScore : rows;
  const rataNilaiAsli =
    activeSet.length > 0
      ? round1(activeSet.reduce((s, r) => s + r.nilaiAsli, 0) / activeSet.length)
      : 0;
  const rataNilaiEvaluasi =
    activeSet.length > 0
      ? round1(activeSet.reduce((s, r) => s + r.nilaiEvaluasi, 0) / activeSet.length)
      : 0;
  const rataNilaiJadi =
    activeSet.length > 0
      ? round1(activeSet.reduce((s, r) => s + r.nilaiJadi, 0) / activeSet.length)
      : 0;

  const asliVals = activeSet.map((r) => r.nilaiAsli);
  const jadiVals = activeSet.map((r) => r.nilaiJadi);

  return {
    rows,
    summary: {
      totalSiswa,
      siswaDenganNilaiAsli: withScore.length,
      jumlahRemedial,
      jumlahPengayaan,
      remedialSudahInput,
      pengayaanSudahInput,
      jumlahDikunciKktp,
      tuntasAwal,
      tuntasEvaluasi,
      tuntasAkhir,
      persenTuntasAwal: withScore.length > 0 ? round1((tuntasAwal / denom) * 100) : 0,
      persenTuntasEvaluasi: withScore.length > 0 ? round1((tuntasEvaluasi / denom) * 100) : 0,
      persenTuntasAkhir: withScore.length > 0 ? round1((tuntasAkhir / denom) * 100) : 0,
      rataNilaiAsli,
      rataNilaiEvaluasi,
      rataNilaiJadi,
      obsMin: round1(obsMin),
      obsMax: round1(obsMax),
      asliMin: asliVals.length > 0 ? Math.min(...asliVals) : 0,
      asliMax: asliVals.length > 0 ? Math.max(...asliVals) : 0,
      jadiMin: jadiVals.length > 0 ? Math.min(...jadiVals) : 0,
      jadiMax: jadiVals.length > 0 ? Math.max(...jadiVals) : 0,
    },
    sourceLabel,
    hasSourceData,
  };
}
