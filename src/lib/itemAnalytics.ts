import type {
  CompetencyMapping,
  ItemAssessment,
  QuestionType,
  Student,
} from '../types/siakad';

export type InstrumentCriteria = 'Baik' | 'Cukup' | 'Kurang';
export type DifficultyCategory =
  | 'Terlalu Sukar'
  | 'Sukar'
  | 'Sedang (Ideal)'
  | 'Mudah'
  | 'Terlalu Mudah';

export interface QuestionAnalysisRow {
  no: number;
  jenis: QuestionType;
  kodeTp: string;
  skorMax: number;
  rataSkor: number;
  indeksKesukaran: number; // 0.00 .. 1.00
  dayaSerapPersen: number; // 0 .. 100
  tingkatKesukaran: DifficultyCategory;
  kriteriaInstrumen: InstrumentCriteria;
  jumlahBenarPenuh: number;
  jumlahKurang: number; // 0 < skor < skorMax
  jumlahSalahTotal: number; // skor === 0
  rekomendasi: string;
}

export interface TpAbsorptionRow {
  kodeTp: string;
  deskripsi: string;
  questionNos: number[];
  totalSkorMaxPerSiswa: number;
  dayaSerapPersen: number; // 0 .. 100
  tuntasKktp: boolean;
  rekomendasi: string;
}

export interface StudentErrorMappingRow {
  studentId: string;
  nis: string;
  namaLengkap: string;
  totalSkor: number;
  totalSkorMax: number;
  nilaiAkhir: number;
  tuntas: boolean;
  soalSalahTotal: number[]; // skor === 0
  soalKurang: { no: number; skor: number; skorMax: number }[]; // 0 < skor < skorMax
  semuaSoalBermasalah: number[]; // union sorted
  tpBelumTuntas: string[]; // TP codes where student's TP avg < KKTP
  tindakLanjut: string;
}

export interface FrequencyBin {
  label: string; // '0–10', '11–20', ..., '91–100'
  min: number;
  max: number;
  count: number;
  percentage: number;
}

export interface LearningEvaluationSummary {
  totalSiswa: number;
  totalSoal: number;
  totalSkorMax: number;
  nilaiTertinggi: number;
  nilaiTerendah: number;
  rataRataKelas: number;
  dayaSerapKelasPersen: number;
  jumlahTuntas: number;
  ketuntasanKlasikalPersen: number;
  soalBaikCount: number;
  soalCukupCount: number;
  soalKurangCount: number;
  frequencyDistribution: FrequencyBin[];
  questionAnalysis: QuestionAnalysisRow[];
  tpAbsorption: TpAbsorptionRow[];
  studentErrors: StudentErrorMappingRow[];
}

const FREQUENCY_RANGES: { label: string; min: number; max: number }[] = [
  { label: '0–10', min: 0, max: 10 },
  { label: '11–20', min: 10.0001, max: 20 },
  { label: '21–30', min: 20.0001, max: 30 },
  { label: '31–40', min: 30.0001, max: 40 },
  { label: '41–50', min: 40.0001, max: 50 },
  { label: '51–60', min: 50.0001, max: 60 },
  { label: '61–70', min: 60.0001, max: 70 },
  { label: '71–80', min: 70.0001, max: 80 },
  { label: '81–90', min: 80.0001, max: 90 },
  { label: '91–100', min: 90.0001, max: 100 },
];

function classifyDifficulty(p: number): {
  tingkat: DifficultyCategory;
  kriteria: InstrumentCriteria;
  rekomendasi: string;
} {
  if (p >= 0.3 && p <= 0.7) {
    return {
      tingkat: 'Sedang (Ideal)',
      kriteria: 'Baik',
      rekomendasi: 'Pertahankan pada bank soal',
    };
  }
  if (p >= 0.2 && p < 0.3) {
    return {
      tingkat: 'Sukar',
      kriteria: 'Cukup',
      rekomendasi: 'Cek redaksi & tingkat kesulitan',
    };
  }
  if (p > 0.7 && p <= 0.85) {
    return {
      tingkat: 'Mudah',
      kriteria: 'Cukup',
      rekomendasi: 'Layak pakai; variasi pengecoh',
    };
  }
  if (p < 0.2) {
    return {
      tingkat: 'Terlalu Sukar',
      kriteria: 'Kurang',
      rekomendasi: 'Revisi butir soal / remedial materi',
    };
  }
  return {
    tingkat: 'Terlalu Mudah',
    kriteria: 'Kurang',
    rekomendasi: 'Tingkatkan level kognitif (HOTS)',
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function computeItemAnalytics(params: {
  itemAssessment: ItemAssessment;
  students: Student[];
  kktp: number;
  mapping?: CompetencyMapping | null;
}): LearningEvaluationSummary {
  const { itemAssessment, students, kktp, mapping } = params;
  const questions = itemAssessment.questions || [];
  const scoresMap = itemAssessment.studentScores || {};

  // Build TP description lookup from CompetencyMapping
  const tpDescMap = new Map<string, string>();
  if (mapping) {
    mapping.lingkupMateriList.forEach((lm) => {
      lm.tujuanPembelajaran.forEach((tp) => {
        const code = tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`;
        if (tp.deskripsi) {
          tpDescMap.set(code, tp.deskripsi);
        }
      });
    });
  }

  const totalSiswa = students.length;
  const totalSoal = questions.length;
  const totalSkorMax = questions.reduce((acc, q) => acc + (Number(q.skorMax) || 0), 0);

  // 1. Analisis Butir Soal (Indeks Kesukaran P & Kriteria Baik/Cukup/Kurang)
  const questionAnalysis: QuestionAnalysisRow[] = questions.map((q) => {
    const qMax = Math.max(1, Number(q.skorMax) || 1);
    let sumSkor = 0;
    let benarPenuh = 0;
    let kurang = 0;
    let salahTotal = 0;

    students.forEach((st) => {
      const raw = scoresMap[st.id]?.[String(q.no)];
      const val = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
      sumSkor += val;
      if (val >= qMax) {
        benarPenuh += 1;
      } else if (val <= 0) {
        salahTotal += 1;
      } else {
        kurang += 1;
      }
    });

    const rataSkor = totalSiswa > 0 ? round2(sumSkor / totalSiswa) : 0;
    const indeksKesukaran = totalSiswa > 0 ? round2(Math.min(1, Math.max(0, rataSkor / qMax))) : 0;
    const dayaSerapPersen = round1(indeksKesukaran * 100);
    const { tingkat, kriteria, rekomendasi } = classifyDifficulty(indeksKesukaran);

    return {
      no: q.no,
      jenis: q.jenis,
      kodeTp: q.kodeTp || '-',
      skorMax: qMax,
      rataSkor,
      indeksKesukaran,
      dayaSerapPersen,
      tingkatKesukaran: tingkat,
      kriteriaInstrumen: kriteria,
      jumlahBenarPenuh: benarPenuh,
      jumlahKurang: kurang,
      jumlahSalahTotal: salahTotal,
      rekomendasi,
    };
  });

  // Group questions by TP code
  const tpGroups = new Map<string, { nos: number[]; maxPerStudent: number }>();
  questions.forEach((q) => {
    const code = (q.kodeTp || '').trim() || 'Tanpa TP';
    const entry = tpGroups.get(code) || { nos: [], maxPerStudent: 0 };
    entry.nos.push(q.no);
    entry.maxPerStudent += Math.max(1, Number(q.skorMax) || 1);
    tpGroups.set(code, entry);
  });

  // 2. Persentase Daya Serap per TP / Indikator
  const tpAbsorption: TpAbsorptionRow[] = Array.from(tpGroups.entries()).map(([kodeTp, grp]) => {
    let totalAchieved = 0;
    const totalPossible = grp.maxPerStudent * totalSiswa;

    students.forEach((st) => {
      const stRow = scoresMap[st.id] || {};
      grp.nos.forEach((qNo) => {
        const val = stRow[String(qNo)];
        if (typeof val === 'number' && Number.isFinite(val)) {
          totalAchieved += val;
        }
      });
    });

    const dayaSerapPersen =
      totalPossible > 0 ? round1((totalAchieved / totalPossible) * 100) : 0;
    const tuntasKktp = dayaSerapPersen >= kktp;

    let rekomendasi = 'Pengayaan & penguatan konsep lanjutan';
    if (dayaSerapPersen < Math.max(0, kktp - 15)) {
      rekomendasi = 'Pembelajaran ulang klasikal & latihan terstruktur';
    } else if (!tuntasKktp) {
      rekomendasi = 'Bimbingan kelompok & remedial indikator terkait';
    }

    return {
      kodeTp,
      deskripsi: tpDescMap.get(kodeTp) || `Indikator kompetensi ${kodeTp}`,
      questionNos: grp.nos,
      totalSkorMaxPerSiswa: grp.maxPerStudent,
      dayaSerapPersen,
      tuntasKktp,
      rekomendasi,
    };
  });

  // 3. Pemetaan Kesalahan Siswa + Statistik Evaluasi Belajar
  let grandTotalSkor = 0;
  const finalGrades: number[] = [];

  const studentErrors: StudentErrorMappingRow[] = students.map((st) => {
    const stRow = scoresMap[st.id] || {};
    let totalSkor = 0;
    const soalSalahTotal: number[] = [];
    const soalKurang: { no: number; skor: number; skorMax: number }[] = [];

    questions.forEach((q) => {
      const qMax = Math.max(1, Number(q.skorMax) || 1);
      const raw = stRow[String(q.no)];
      const val = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
      totalSkor += val;
      if (val <= 0) {
        soalSalahTotal.push(q.no);
      } else if (val < qMax) {
        soalKurang.push({ no: q.no, skor: val, skorMax: qMax });
      }
    });

    totalSkor = round2(totalSkor);
    grandTotalSkor += totalSkor;

    const nilaiAkhir = totalSkorMax > 0 ? round1((totalSkor / totalSkorMax) * 100) : 0;
    finalGrades.push(nilaiAkhir);
    const tuntas = nilaiAkhir >= kktp;

    // Identify TPs where this student scored below KKTP
    const tpBelumTuntas: string[] = [];
    tpGroups.forEach((grp, kodeTp) => {
      let sumTp = 0;
      grp.nos.forEach((qNo) => {
        const raw = stRow[String(qNo)];
        if (typeof raw === 'number' && Number.isFinite(raw)) sumTp += raw;
      });
      const pct = grp.maxPerStudent > 0 ? (sumTp / grp.maxPerStudent) * 100 : 0;
      if (pct < kktp) {
        tpBelumTuntas.push(kodeTp);
      }
    });

    const semuaSoalBermasalah = [
      ...soalSalahTotal,
      ...soalKurang.map((k) => k.no),
    ].sort((a, b) => a - b);

    let tindakLanjut = 'Pengayaan materi lanjutan';
    if (!tuntas && nilaiAkhir < Math.max(0, kktp - 15)) {
      tindakLanjut = `Remedial intensif (${tpBelumTuntas.slice(0, 3).join(', ') || 'seluruh materi'})`;
    } else if (!tuntas) {
      tindakLanjut = `Bimbingan & remedial pada ${tpBelumTuntas.slice(0, 3).join(', ') || 'soal belum tuntas'}`;
    } else if (semuaSoalBermasalah.length > 0) {
      tindakLanjut = `Tuntas — ulas singkat soal No. ${semuaSoalBermasalah.slice(0, 4).join(', ')}`;
    }

    return {
      studentId: st.id,
      nis: st.nis,
      namaLengkap: st.namaLengkap,
      totalSkor,
      totalSkorMax,
      nilaiAkhir,
      tuntas,
      soalSalahTotal,
      soalKurang,
      semuaSoalBermasalah,
      tpBelumTuntas,
      tindakLanjut,
    };
  });

  const nilaiTertinggi = finalGrades.length > 0 ? Math.max(...finalGrades) : 0;
  const nilaiTerendah = finalGrades.length > 0 ? Math.min(...finalGrades) : 0;
  const rataRataKelas =
    finalGrades.length > 0
      ? round1(finalGrades.reduce((a, b) => a + b, 0) / finalGrades.length)
      : 0;
  const grandMaxPossible = totalSkorMax * totalSiswa;
  const dayaSerapKelasPersen =
    grandMaxPossible > 0 ? round1((grandTotalSkor / grandMaxPossible) * 100) : 0;
  const jumlahTuntas = studentErrors.filter((s) => s.tuntas).length;
  const ketuntasanKlasikalPersen =
    totalSiswa > 0 ? round1((jumlahTuntas / totalSiswa) * 100) : 0;

  // 4. Distribusi Frekuensi Rentang Nilai (0-10, 11-20, ..., 91-100)
  const frequencyDistribution: FrequencyBin[] = FREQUENCY_RANGES.map((bin, idx) => {
    const count = finalGrades.filter((g) => {
      if (idx === 0) return g >= 0 && g <= 10;
      return g > idx * 10 && g <= (idx + 1) * 10;
    }).length;
    return {
      label: bin.label,
      min: bin.min,
      max: bin.max,
      count,
      percentage: totalSiswa > 0 ? round1((count / totalSiswa) * 100) : 0,
    };
  });

  const soalBaikCount = questionAnalysis.filter((q) => q.kriteriaInstrumen === 'Baik').length;
  const soalCukupCount = questionAnalysis.filter((q) => q.kriteriaInstrumen === 'Cukup').length;
  const soalKurangCount = questionAnalysis.filter((q) => q.kriteriaInstrumen === 'Kurang').length;

  return {
    totalSiswa,
    totalSoal,
    totalSkorMax,
    nilaiTertinggi,
    nilaiTerendah,
    rataRataKelas,
    dayaSerapKelasPersen,
    jumlahTuntas,
    ketuntasanKlasikalPersen,
    soalBaikCount,
    soalCukupCount,
    soalKurangCount,
    frequencyDistribution,
    questionAnalysis,
    tpAbsorption,
    studentErrors,
  };
}
