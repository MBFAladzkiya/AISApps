import {
  getKktpKey,
  resolveGuruMapel,
  type CompetencyMapping,
  type GradeProcessing,
  type ItemAssessment,
  type Rombel,
  type SemesterType,
  type Student,
  type Subject,
} from '../types/siakad';
import {
  computeSubjectFinalGrades,
  type FinalGradeCalculationOptions,
} from './finalGradeEngine';

export type TargetBasisMode = 'tp' | 'lm';
export type DayaSerapBasisMode = 'nilai_rata' | 'ketuntasan_kktp';

export interface CurriculumAnalyticsOptions {
  targetBasis: TargetBasisMode;
  dayaSerapBasis: DayaSerapBasisMode;
  finalGradeOptions: FinalGradeCalculationOptions;
  semesterFilter?: SemesterType | 'Semua';
}

export type TarafSerapPredikat = 'A' | 'B' | 'C' | 'D' | '-';

export interface PredikatInfo {
  predikat: TarafSerapPredikat;
  kategori: string;
  rekomendasi: string;
  tuntasKlasikal: boolean;
}

export interface RegulationReferenceItem {
  kode: string;
  judul: string;
  ringkasan: string;
}

export const CURRICULUM_REGULATION_REFERENCES: RegulationReferenceItem[] = [
  {
    kode: 'PP No. 57 Tahun 2021 jo. PP No. 4 Tahun 2022',
    judul: 'Standar Nasional Pendidikan (SNP)',
    ringkasan:
      'Mengatur standar isi, proses, dan penilaian sebagai dasar evaluasi keterlaksanaan kurikulum dan penjaminan mutu satuan pendidikan.',
  },
  {
    kode: 'Permendikbudristek No. 16 Tahun 2022',
    judul: 'Standar Proses Pendidikan Dasar & Menengah',
    ringkasan:
      'Menekankan keterukuran perencanaan pembelajaran (ATP/LM/TP), pelaksanaan aktif, serta refleksi ketercapaian proses tiap semester.',
  },
  {
    kode: 'Permendikbudristek No. 21 Tahun 2022',
    judul: 'Standar Penilaian Pendidikan',
    ringkasan:
      'Menetapkan penilaian berkeadilan, objektif, dan edukatif berbasis Kriteria Ketercapaian Tujuan Pembelajaran (KKTP) sebagai acuan ketuntasan belajar.',
  },
  {
    kode: 'Permendikbudristek No. 12 Tahun 2024 & PPA BSKAP 2024',
    judul: 'Kurikulum Merdeka & Panduan Pembelajaran dan Asesmen',
    ringkasan:
      'Menjadi acuan pemetaan Lingkup Materi (LM), Tujuan Pembelajaran (TP), asesmen sumatif (SLM/ASAS), dan rentang interval ketercapaian kompetensi.',
  },
  {
    kode: 'Pedoman Supervisi & Evaluasi Mutu Dinas Pendidikan',
    judul: 'Kaidah Analisis PTK, Daya Serap & Taraf Serap Kurikulum',
    ringkasan:
      'Rumus baku administrasi semester: PTK = (Terlaksana / Target) × 100%; Daya Serap (DS) berbasis NR atau Ketuntasan KKTP; Taraf Serap (TSK) = (PTK × DS) / 100 dengan standar ketuntasan klasikal ≥ 85%.',
  },
];

export const TARAF_SERAP_INTERVALS: {
  rentang: string;
  predikat: Exclude<TarafSerapPredikat, '-'>;
  kategori: string;
  tindakLanjut: string;
}[] = [
  {
    rentang: '86,0% – 100,0%',
    predikat: 'A',
    kategori: 'Sangat Baik',
    tindakLanjut: 'Target kurikulum & daya serap optimal; lanjutkan program pengayaan dan praktik baik.',
  },
  {
    rentang: '71,0% – 85,9%',
    predikat: 'B',
    kategori: 'Baik',
    tindakLanjut: 'Target kurikulum tercapai baik; lakukan penguatan terfokus pada TP dengan skor terendah.',
  },
  {
    rentang: '56,0% – 70,9%',
    predikat: 'C',
    kategori: 'Cukup',
    tindakLanjut: 'Ketercapaian parsial; perlu program remedial terbimbing dan evaluasi strategi pembelajaran.',
  },
  {
    rentang: '0,0% – 55,9%',
    predikat: 'D',
    kategori: 'Kurang',
    tindakLanjut: 'Di bawah standar minimal; wajib supervisi akademik, penataan ulang ATP, dan remedial klasikal.',
  },
];

export interface SubjectCurriculumTargetRow {
  subject: Subject;
  guruMapelNama: string;
  guruMapelNbm: string;
  kktp: number;
  // Target Kurikulum (LM & TP)
  hasMapping: boolean;
  targetLmCount: number;
  terlaksanaLmCount: number;
  targetTpCount: number;
  terlaksanaTpCount: number;
  targetBasisCount: number;
  terlaksanaBasisCount: number;
  ptkPersen: number; // 0..100
  tpBelumTerlaksana: string[];
  lmBelumTerlaksana: string[];
  // Data Hasil Belajar & Daya Serap
  totalSiswa: number;
  siswaDinilai: number;
  siswaTuntas: number;
  siswaBelumTuntas: number;
  nilaiRataKelas: number; // NR (0..100)
  ketuntasanKktpPersen: number; // % siswa >= KKTP
  dayaSerapKurikulumPersen: number; // (PTK * NR) / 100
  dayaSerapAcuanPersen: number; // sesuai mode pilihan user (NR atau Ketuntasan KKTP)
  // Taraf Serap Kurikulum
  tarafSerapPersen: number; // (PTK * dayaSerapAcuan) / 100
  tarafSerapSkala10: number; // tarafSerapPersen / 10 (skala 0.00 - 10.00)
  // Predikat & Status
  predikat: TarafSerapPredikat;
  kategori: string;
  tuntasKlasikal: boolean; // ketuntasanKktpPersen >= 85
  rekomendasi: string;
  catatanAudit: string;
  hasAnyData: boolean;
  slmCount: number;
  hasAsas: boolean;
}

export interface RombelCurriculumTargetReport {
  rombel: Rombel | null;
  semesterLabel: string;
  targetBasisLabel: string;
  dayaSerapBasisLabel: string;
  formulaLabel: string;
  rows: SubjectCurriculumTargetRow[];
  summary: {
    totalMapelAktif: number;
    mapelDenganData: number;
    mapelTerpetakan: number;
    totalTargetBasis: number;
    totalTerlaksanaBasis: number;
    rataPtkPersen: number;
    rataNilaiKelas: number;
    rataKetuntasanKktpPersen: number;
    rataDayaSerapAcuanPersen: number;
    rataDayaSerapKurikulumPersen: number;
    rataTarafSerapPersen: number;
    rataTarafSerapSkala10: number;
    mapelTuntasKlasikal: number;
    distribusiPredikat: Record<'A' | 'B' | 'C' | 'D', number>;
    predikatKeseluruhan: TarafSerapPredikat;
    kategoriKeseluruhan: string;
  };
}

export interface SchoolSubjectAggregateRow {
  subject: Subject;
  jumlahRombelAktif: number;
  jumlahRombelTerisi: number;
  totalTargetBasis: number;
  totalTerlaksanaBasis: number;
  rataPtkPersen: number;
  rataNilaiKelas: number;
  rataKetuntasanKktpPersen: number;
  rataDayaSerapAcuanPersen: number;
  rataTarafSerapPersen: number;
  rataTarafSerapSkala10: number;
  predikat: TarafSerapPredikat;
  kategori: string;
  rekomendasi: string;
  byRombel: Record<
    string,
    {
      ptkPersen: number;
      dayaSerapPersen: number;
      tarafSerapPersen: number;
      predikat: TarafSerapPredikat;
      hasAnyData: boolean;
    }
  >;
}

export interface SchoolCurriculumTargetReport {
  semesterLabel: string;
  targetBasisLabel: string;
  dayaSerapBasisLabel: string;
  rombels: Rombel[];
  subjectRows: SchoolSubjectAggregateRow[];
  rombelReports: RombelCurriculumTargetReport[];
  summary: {
    totalRombel: number;
    totalMapel: number;
    mapelTerukur: number;
    rataPtkSekolah: number;
    rataNilaiSekolah: number;
    rataKetuntasanSekolah: number;
    rataDayaSerapSekolah: number;
    rataTarafSerapSekolah: number;
    rataTarafSerapSkala10: number;
    predikatSekolah: TarafSerapPredikat;
    kategoriSekolah: string;
    distribusiPredikat: Record<'A' | 'B' | 'C' | 'D', number>;
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function classifyTarafSerap(
  tarafSerapPersen: number,
  ketuntasanKktpPersen: number,
  hasAnyData: boolean
): PredikatInfo {
  if (!hasAnyData) {
    return {
      predikat: '-',
      kategori: 'Belum Dinilai',
      rekomendasi: 'Lengkapi pemetaan LM/TP dan input nilai butir soal SLM/ASAS.',
      tuntasKlasikal: false,
    };
  }
  const tuntasKlasikal = ketuntasanKktpPersen >= 85;
  if (tarafSerapPersen >= 86) {
    return {
      predikat: 'A',
      kategori: 'Sangat Baik',
      rekomendasi: tuntasKlasikal
        ? 'Optimal — lanjutkan pengayaan dan dokumentasikan praktik baik pembelajaran.'
        : 'Taraf serap tinggi, lakukan pendampingan individual bagi siswa yang belum tuntas KKTP.',
      tuntasKlasikal,
    };
  }
  if (tarafSerapPersen >= 71) {
    return {
      predikat: 'B',
      kategori: 'Baik',
      rekomendasi: tuntasKlasikal
        ? 'Tercapai baik — pertahankan ritme pembelajaran dan penguatan TP terendah.'
        : 'Target tercapai baik, tingkatkan ketuntasan klasikal (≥ 85%) melalui remedial terarah.',
      tuntasKlasikal,
    };
  }
  if (tarafSerapPersen >= 56) {
    return {
      predikat: 'C',
      kategori: 'Cukup',
      rekomendasi:
        'Perlu program remedial terbimbing dan percepatan keterlaksanaan TP yang belum terukur.',
      tuntasKlasikal,
    };
  }
  return {
    predikat: 'D',
    kategori: 'Kurang',
    rekomendasi:
      'Wajib supervisi akademik, evaluasi metode pembelajaran, dan remedial klasikal segera.',
    tuntasKlasikal,
  };
}

function extractTargetAndExecution(params: {
  rombelId: string;
  subjectId: string;
  competencyMappings: CompetencyMapping[];
  itemAssessments: ItemAssessment[];
  semesterFilter?: SemesterType | 'Semua';
}) {
  const { rombelId, subjectId, competencyMappings, itemAssessments, semesterFilter } = params;

  const matchedMappings = competencyMappings.filter(
    (m) =>
      m.rombelId === rombelId &&
      m.subjectId === subjectId &&
      (!semesterFilter || semesterFilter === 'Semua' || m.semester === semesterFilter)
  );

  // Use the latest mapping if multiple exist
  const mapping = matchedMappings[0] || null;

  const matchedItems = itemAssessments.filter(
    (item) =>
      item.rombelId === rombelId &&
      item.subjectId === subjectId &&
      (!semesterFilter || semesterFilter === 'Semua' || item.semester === semesterFilter)
  );

  // Check which items actually have recorded scores or questions
  const executedItems = matchedItems.filter((item) => {
    const hasQuestions = (item.questions || []).length > 0;
    const hasStudentScores = Object.values(item.studentScores || {}).some(
      (scoreMap) => Object.keys(scoreMap || {}).length > 0
    );
    return hasQuestions && hasStudentScores;
  });

  // Collect executed TP codes and executed LM numbers
  const executedTpSet = new Set<string>();
  const executedLmSet = new Set<number>();

  executedItems.forEach((item) => {
    if (item.mode === 'SLM' && item.lmNumber > 0) {
      executedLmSet.add(item.lmNumber);
    }
    (item.questions || []).forEach((q) => {
      if (q.kodeTp && q.kodeTp.trim()) {
        executedTpSet.add(q.kodeTp.trim().toUpperCase());
      }
      if (q.lmNumber && q.lmNumber > 0) {
        executedLmSet.add(q.lmNumber);
      }
    });
  });

  // Planned LM & TP from competencyMapping
  const activeLms = (mapping?.lingkupMateriList || []).filter((lm) => lm.aktif);
  const plannedLmNumbers = new Set<number>();
  const plannedLmLabels = new Map<number, string>();
  const plannedTpList: { kode: string; label: string }[] = [];
  const plannedTpSet = new Set<string>();

  activeLms.forEach((lm) => {
    plannedLmNumbers.add(lm.lmNumber);
    plannedLmLabels.set(
      lm.lmNumber,
      lm.judulLm?.trim() ? `LM ${lm.lmNumber} (${lm.judulLm.trim()})` : `LM ${lm.lmNumber}`
    );
    (lm.tujuanPembelajaran || []).forEach((tp) => {
      const kode = (tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`).trim().toUpperCase();
      if (!plannedTpSet.has(kode)) {
        plannedTpSet.add(kode);
        plannedTpList.push({
          kode,
          label: tp.deskripsi?.trim() ? `${kode}: ${tp.deskripsi.trim()}` : kode,
        });
      }
    });
  });

  const hasMapping = Boolean(mapping && (plannedLmNumbers.size > 0 || plannedTpSet.size > 0));

  let targetLmCount = plannedLmNumbers.size;
  let terlaksanaLmCount = 0;
  let targetTpCount = plannedTpSet.size;
  let terlaksanaTpCount = 0;
  const tpBelumTerlaksana: string[] = [];
  const lmBelumTerlaksana: string[] = [];

  if (hasMapping) {
    plannedLmNumbers.forEach((lmNo) => {
      if (executedLmSet.has(lmNo)) {
        terlaksanaLmCount += 1;
      } else {
        lmBelumTerlaksana.push(plannedLmLabels.get(lmNo) || `LM ${lmNo}`);
      }
    });

    plannedTpList.forEach((tp) => {
      if (executedTpSet.has(tp.kode)) {
        terlaksanaTpCount += 1;
      } else {
        tpBelumTerlaksana.push(tp.label);
      }
    });

    // If mapping had LM without individual TP rows, fall back gracefully on TP count
    if (targetTpCount === 0 && executedTpSet.size > 0) {
      targetTpCount = executedTpSet.size;
      terlaksanaTpCount = executedTpSet.size;
    }
  } else {
    // No mapping created yet; count executed items directly for transparency
    targetLmCount = executedLmSet.size;
    terlaksanaLmCount = executedLmSet.size;
    targetTpCount = executedTpSet.size;
    terlaksanaTpCount = executedTpSet.size;
  }

  return {
    mapping,
    hasMapping,
    targetLmCount,
    terlaksanaLmCount,
    targetTpCount,
    terlaksanaTpCount,
    tpBelumTerlaksana,
    lmBelumTerlaksana,
  };
}

export function computeRombelCurriculumReport(params: {
  rombel: Rombel | null;
  subjects: Subject[];
  students: Student[];
  competencyMappings: CompetencyMapping[];
  itemAssessments: ItemAssessment[];
  gradeProcessings: GradeProcessing[];
  options: CurriculumAnalyticsOptions;
}): RombelCurriculumTargetReport {
  const {
    rombel,
    subjects,
    students,
    competencyMappings,
    itemAssessments,
    gradeProcessings,
    options,
  } = params;

  const targetBasisLabel =
    options.targetBasis === 'tp'
      ? 'Basis Tujuan Pembelajaran (TP Terlaksana / TP Terprogram)'
      : 'Basis Lingkup Materi (LM Terlaksana / LM Aktif)';

  const dayaSerapBasisLabel =
    options.dayaSerapBasis === 'ketuntasan_kktp'
      ? 'Ketuntasan Klasikal KKTP (% Siswa ≥ KKTP — Permendikbudristek 21/2022)'
      : 'Nilai Rata-Rata Kelas (NR — Format Administrasi Dinas Pendidikan)';

  const semesterLabel =
    options.semesterFilter && options.semesterFilter !== 'Semua'
      ? `Semester ${options.semesterFilter}`
      : rombel
      ? `Semester ${rombel.semester}`
      : 'Semua Semester';

  const filteredItems =
    options.semesterFilter && options.semesterFilter !== 'Semua'
      ? itemAssessments.filter((i) => i.semester === options.semesterFilter)
      : itemAssessments;

  const filteredProcs =
    options.semesterFilter && options.semesterFilter !== 'Semua'
      ? gradeProcessings.filter((g) => g.semester === options.semesterFilter)
      : gradeProcessings;

  const sortedSubjects = [...subjects].sort((a, b) => a.urutan - b.urutan);
  const activeSubjects = rombel
    ? (() => {
        const key = getKktpKey(rombel.tingkat);
        const filtered = sortedSubjects.filter((s) => s.aktifPerJenjang[key]);
        return filtered.length > 0 ? filtered : sortedSubjects;
      })()
    : sortedSubjects;

  if (!rombel) {
    return {
      rombel: null,
      semesterLabel,
      targetBasisLabel,
      dayaSerapBasisLabel,
      formulaLabel: 'PTK = (Terlaksana / Target) × 100% · TSK = (PTK × Daya Serap) / 100',
      rows: [],
      summary: {
        totalMapelAktif: 0,
        mapelDenganData: 0,
        mapelTerpetakan: 0,
        totalTargetBasis: 0,
        totalTerlaksanaBasis: 0,
        rataPtkPersen: 0,
        rataNilaiKelas: 0,
        rataKetuntasanKktpPersen: 0,
        rataDayaSerapAcuanPersen: 0,
        rataDayaSerapKurikulumPersen: 0,
        rataTarafSerapPersen: 0,
        rataTarafSerapSkala10: 0,
        mapelTuntasKlasikal: 0,
        distribusiPredikat: { A: 0, B: 0, C: 0, D: 0 },
        predikatKeseluruhan: '-',
        kategoriKeseluruhan: 'Belum Dinilai',
      },
    };
  }

  const rows: SubjectCurriculumTargetRow[] = activeSubjects.map((subject) => {
    const finalReport = computeSubjectFinalGrades({
      rombel,
      subject,
      students,
      itemAssessments: filteredItems,
      gradeProcessings: filteredProcs,
      competencyMappings,
      options: options.finalGradeOptions,
    });

    const targetData = extractTargetAndExecution({
      rombelId: rombel.id,
      subjectId: subject.id,
      competencyMappings,
      itemAssessments: filteredItems,
      semesterFilter: options.semesterFilter,
    });

    const matchedProc = filteredProcs.find(
      (g) => g.rombelId === rombel.id && g.subjectId === subject.id && g.guruMapelNama
    );
    const matchedItem = filteredItems.find(
      (i) => i.rombelId === rombel.id && i.subjectId === subject.id && i.guruMapelNama
    );
    const gm = resolveGuruMapel({
      record: matchedProc || matchedItem || targetData.mapping,
      subject,
      rombelId: rombel.id,
      fallbackRombel: rombel,
    });

    const targetBasisCount =
      options.targetBasis === 'tp' ? targetData.targetTpCount : targetData.targetLmCount;
    const terlaksanaBasisCount =
      options.targetBasis === 'tp' ? targetData.terlaksanaTpCount : targetData.terlaksanaLmCount;

    const ptkPersen =
      targetBasisCount > 0
        ? round1(Math.min(100, (terlaksanaBasisCount / targetBasisCount) * 100))
        : 0;

    const totalSiswa = finalReport.summary.totalSiswa;
    const siswaDinilai = finalReport.summary.siswaDinilai;
    const siswaTuntas = finalReport.summary.tercapai;
    const siswaBelumTuntas = Math.max(0, siswaDinilai - siswaTuntas);
    const nilaiRataKelas = finalReport.summary.rataRataKelas;
    const ketuntasanKktpPersen = finalReport.summary.persenKetuntasan;

    const hasAnyData = siswaDinilai > 0 || targetBasisCount > 0;

    // Daya Serap Kurikulum klasik = (PTK * NR) / 100
    const dayaSerapKurikulumPersen =
      siswaDinilai > 0 ? round1((ptkPersen * nilaiRataKelas) / 100) : 0;

    // Daya Serap acuan sesuai pilihan mode
    const dayaSerapAcuanPersen =
      siswaDinilai > 0
        ? options.dayaSerapBasis === 'ketuntasan_kktp'
          ? ketuntasanKktpPersen
          : nilaiRataKelas
        : 0;

    // Taraf Serap Kurikulum (%) = (PTK * Daya Serap Acuan) / 100
    const tarafSerapPersen =
      siswaDinilai > 0 ? round1((ptkPersen * dayaSerapAcuanPersen) / 100) : 0;
    const tarafSerapSkala10 = round2(tarafSerapPersen / 10);

    const predInfo = classifyTarafSerap(
      tarafSerapPersen,
      ketuntasanKktpPersen,
      siswaDinilai > 0
    );

    let catatanAudit = '';
    if (!targetData.hasMapping && siswaDinilai > 0) {
      catatanAudit = 'Target LM/TP belum dipetakan di menu Pemetaan SLM & ASAS (dihitung dari butir yang diujikan).';
    } else if (targetData.hasMapping && siswaDinilai === 0) {
      catatanAudit = 'Pemetaan LM/TP tersedia, namun nilai butir soal SLM/ASAS belum diinput.';
    } else if (!targetData.hasMapping && siswaDinilai === 0) {
      catatanAudit = 'Belum ada pemetaan LM/TP maupun input penilaian pada mapel ini.';
    } else if (ptkPersen < 100) {
      const sisaCount =
        options.targetBasis === 'tp'
          ? targetData.tpBelumTerlaksana.length
          : targetData.lmBelumTerlaksana.length;
      catatanAudit = `Tersisa ${sisaCount} ${options.targetBasis === 'tp' ? 'TP' : 'LM'} terprogram yang belum terukur pada SLM/ASAS.`;
    } else {
      catatanAudit = 'Seluruh target kurikulum terprogram telah dilaksanakan dan diukur.';
    }

    return {
      subject,
      guruMapelNama: gm.nama || '-',
      guruMapelNbm: gm.nbm || '',
      kktp: finalReport.kktp,
      hasMapping: targetData.hasMapping,
      targetLmCount: targetData.targetLmCount,
      terlaksanaLmCount: targetData.terlaksanaLmCount,
      targetTpCount: targetData.targetTpCount,
      terlaksanaTpCount: targetData.terlaksanaTpCount,
      targetBasisCount,
      terlaksanaBasisCount,
      ptkPersen,
      tpBelumTerlaksana: targetData.tpBelumTerlaksana,
      lmBelumTerlaksana: targetData.lmBelumTerlaksana,
      totalSiswa,
      siswaDinilai,
      siswaTuntas,
      siswaBelumTuntas,
      nilaiRataKelas,
      ketuntasanKktpPersen,
      dayaSerapKurikulumPersen,
      dayaSerapAcuanPersen,
      tarafSerapPersen,
      tarafSerapSkala10,
      predikat: predInfo.predikat,
      kategori: predInfo.kategori,
      tuntasKlasikal: predInfo.tuntasKlasikal,
      rekomendasi: predInfo.rekomendasi,
      catatanAudit,
      hasAnyData,
      slmCount: finalReport.slmNumbers.length,
      hasAsas: finalReport.hasAsas,
    };
  });

  const rowsWithScores = rows.filter((r) => r.siswaDinilai > 0);
  const rowsWithTarget = rows.filter((r) => r.targetBasisCount > 0);
  const mapelTerpetakan = rows.filter((r) => r.hasMapping).length;
  const totalTargetBasis = rows.reduce((acc, r) => acc + r.targetBasisCount, 0);
  const totalTerlaksanaBasis = rows.reduce((acc, r) => acc + r.terlaksanaBasisCount, 0);

  const rataPtkPersen =
    rowsWithTarget.length > 0
      ? round1(rowsWithTarget.reduce((acc, r) => acc + r.ptkPersen, 0) / rowsWithTarget.length)
      : 0;

  const rataNilaiKelas =
    rowsWithScores.length > 0
      ? round1(rowsWithScores.reduce((acc, r) => acc + r.nilaiRataKelas, 0) / rowsWithScores.length)
      : 0;

  const rataKetuntasanKktpPersen =
    rowsWithScores.length > 0
      ? round1(
          rowsWithScores.reduce((acc, r) => acc + r.ketuntasanKktpPersen, 0) / rowsWithScores.length
        )
      : 0;

  const rataDayaSerapAcuanPersen =
    rowsWithScores.length > 0
      ? round1(
          rowsWithScores.reduce((acc, r) => acc + r.dayaSerapAcuanPersen, 0) / rowsWithScores.length
        )
      : 0;

  const rataDayaSerapKurikulumPersen =
    rowsWithScores.length > 0
      ? round1(
          rowsWithScores.reduce((acc, r) => acc + r.dayaSerapKurikulumPersen, 0) /
            rowsWithScores.length
        )
      : 0;

  const rataTarafSerapPersen =
    rowsWithScores.length > 0
      ? round1(
          rowsWithScores.reduce((acc, r) => acc + r.tarafSerapPersen, 0) / rowsWithScores.length
        )
      : 0;

  const rataTarafSerapSkala10 = round2(rataTarafSerapPersen / 10);

  const distribusiPredikat: Record<'A' | 'B' | 'C' | 'D', number> = { A: 0, B: 0, C: 0, D: 0 };
  let mapelTuntasKlasikal = 0;

  rowsWithScores.forEach((r) => {
    if (r.predikat !== '-') {
      distribusiPredikat[r.predikat] += 1;
    }
    if (r.tuntasKlasikal) mapelTuntasKlasikal += 1;
  });

  const overallPred = classifyTarafSerap(
    rataTarafSerapPersen,
    rataKetuntasanKktpPersen,
    rowsWithScores.length > 0
  );

  return {
    rombel,
    semesterLabel,
    targetBasisLabel,
    dayaSerapBasisLabel,
    formulaLabel:
      options.dayaSerapBasis === 'ketuntasan_kktp'
        ? 'PTK = (Terlaksana/Target)×100% · DS = % Tuntas KKTP · TSK = (PTK×DS)/100'
        : 'PTK = (Terlaksana/Target)×100% · DS = Rata Nilai (NR) · TSK = (PTK×NR)/100',
    rows,
    summary: {
      totalMapelAktif: rows.length,
      mapelDenganData: rowsWithScores.length,
      mapelTerpetakan,
      totalTargetBasis,
      totalTerlaksanaBasis,
      rataPtkPersen,
      rataNilaiKelas,
      rataKetuntasanKktpPersen,
      rataDayaSerapAcuanPersen,
      rataDayaSerapKurikulumPersen,
      rataTarafSerapPersen,
      rataTarafSerapSkala10,
      mapelTuntasKlasikal,
      distribusiPredikat,
      predikatKeseluruhan: overallPred.predikat,
      kategoriKeseluruhan: overallPred.kategori,
    },
  };
}

export function computeSchoolCurriculumReport(params: {
  rombels: Rombel[];
  subjects: Subject[];
  students: Student[];
  competencyMappings: CompetencyMapping[];
  itemAssessments: ItemAssessment[];
  gradeProcessings: GradeProcessing[];
  options: CurriculumAnalyticsOptions;
}): SchoolCurriculumTargetReport {
  const {
    rombels,
    subjects,
    students,
    competencyMappings,
    itemAssessments,
    gradeProcessings,
    options,
  } = params;

  const sortedRombels = [...rombels].sort(
    (a, b) => a.tingkat - b.tingkat || a.namaRombel.localeCompare(b.namaRombel)
  );
  const sortedSubjects = [...subjects].sort((a, b) => a.urutan - b.urutan);

  const rombelReports = sortedRombels.map((rombel) =>
    computeRombelCurriculumReport({
      rombel,
      subjects: sortedSubjects,
      students,
      competencyMappings,
      itemAssessments,
      gradeProcessings,
      options,
    })
  );

  const subjectRows: SchoolSubjectAggregateRow[] = sortedSubjects.map((subject) => {
    const matchedRows: { rombelId: string; row: SubjectCurriculumTargetRow }[] = [];
    const byRombel: SchoolSubjectAggregateRow['byRombel'] = {};

    rombelReports.forEach((rep) => {
      if (!rep.rombel) return;
      const found = rep.rows.find((r) => r.subject.id === subject.id);
      if (found) {
        matchedRows.push({ rombelId: rep.rombel.id, row: found });
        byRombel[rep.rombel.id] = {
          ptkPersen: found.ptkPersen,
          dayaSerapPersen: found.dayaSerapAcuanPersen,
          tarafSerapPersen: found.tarafSerapPersen,
          predikat: found.predikat,
          hasAnyData: found.siswaDinilai > 0,
        };
      }
    });

    const scored = matchedRows.filter((m) => m.row.siswaDinilai > 0);
    const targeted = matchedRows.filter((m) => m.row.targetBasisCount > 0);
    const totalTargetBasis = matchedRows.reduce((acc, m) => acc + m.row.targetBasisCount, 0);
    const totalTerlaksanaBasis = matchedRows.reduce(
      (acc, m) => acc + m.row.terlaksanaBasisCount,
      0
    );

    const rataPtkPersen =
      targeted.length > 0
        ? round1(targeted.reduce((acc, m) => acc + m.row.ptkPersen, 0) / targeted.length)
        : 0;
    const rataNilaiKelas =
      scored.length > 0
        ? round1(scored.reduce((acc, m) => acc + m.row.nilaiRataKelas, 0) / scored.length)
        : 0;
    const rataKetuntasanKktpPersen =
      scored.length > 0
        ? round1(scored.reduce((acc, m) => acc + m.row.ketuntasanKktpPersen, 0) / scored.length)
        : 0;
    const rataDayaSerapAcuanPersen =
      scored.length > 0
        ? round1(scored.reduce((acc, m) => acc + m.row.dayaSerapAcuanPersen, 0) / scored.length)
        : 0;
    const rataTarafSerapPersen =
      scored.length > 0
        ? round1(scored.reduce((acc, m) => acc + m.row.tarafSerapPersen, 0) / scored.length)
        : 0;
    const rataTarafSerapSkala10 = round2(rataTarafSerapPersen / 10);

    const predInfo = classifyTarafSerap(
      rataTarafSerapPersen,
      rataKetuntasanKktpPersen,
      scored.length > 0
    );

    return {
      subject,
      jumlahRombelAktif: matchedRows.length,
      jumlahRombelTerisi: scored.length,
      totalTargetBasis,
      totalTerlaksanaBasis,
      rataPtkPersen,
      rataNilaiKelas,
      rataKetuntasanKktpPersen,
      rataDayaSerapAcuanPersen,
      rataTarafSerapPersen,
      rataTarafSerapSkala10,
      predikat: predInfo.predikat,
      kategori: predInfo.kategori,
      rekomendasi: predInfo.rekomendasi,
      byRombel,
    };
  });

  const measuredSubjects = subjectRows.filter((s) => s.jumlahRombelTerisi > 0);
  const targetedSubjects = subjectRows.filter((s) => s.totalTargetBasis > 0);

  const rataPtkSekolah =
    targetedSubjects.length > 0
      ? round1(
          targetedSubjects.reduce((acc, s) => acc + s.rataPtkPersen, 0) / targetedSubjects.length
        )
      : 0;
  const rataNilaiSekolah =
    measuredSubjects.length > 0
      ? round1(
          measuredSubjects.reduce((acc, s) => acc + s.rataNilaiKelas, 0) / measuredSubjects.length
        )
      : 0;
  const rataKetuntasanSekolah =
    measuredSubjects.length > 0
      ? round1(
          measuredSubjects.reduce((acc, s) => acc + s.rataKetuntasanKktpPersen, 0) /
            measuredSubjects.length
        )
      : 0;
  const rataDayaSerapSekolah =
    measuredSubjects.length > 0
      ? round1(
          measuredSubjects.reduce((acc, s) => acc + s.rataDayaSerapAcuanPersen, 0) /
            measuredSubjects.length
        )
      : 0;
  const rataTarafSerapSekolah =
    measuredSubjects.length > 0
      ? round1(
          measuredSubjects.reduce((acc, s) => acc + s.rataTarafSerapPersen, 0) /
            measuredSubjects.length
        )
      : 0;
  const rataTarafSerapSkala10 = round2(rataTarafSerapSekolah / 10);

  const distribusiPredikat: Record<'A' | 'B' | 'C' | 'D', number> = { A: 0, B: 0, C: 0, D: 0 };
  measuredSubjects.forEach((s) => {
    if (s.predikat !== '-') distribusiPredikat[s.predikat] += 1;
  });

  const schoolPred = classifyTarafSerap(
    rataTarafSerapSekolah,
    rataKetuntasanSekolah,
    measuredSubjects.length > 0
  );

  const targetBasisLabel =
    options.targetBasis === 'tp'
      ? 'Basis Tujuan Pembelajaran (TP Terlaksana / TP Terprogram)'
      : 'Basis Lingkup Materi (LM Terlaksana / LM Aktif)';

  const dayaSerapBasisLabel =
    options.dayaSerapBasis === 'ketuntasan_kktp'
      ? 'Ketuntasan Klasikal KKTP (% Siswa ≥ KKTP — Permendikbudristek 21/2022)'
      : 'Nilai Rata-Rata Kelas (NR — Format Administrasi Dinas Pendidikan)';

  const semesterLabel =
    options.semesterFilter && options.semesterFilter !== 'Semua'
      ? `Semester ${options.semesterFilter}`
      : 'Semua Semester';

  return {
    semesterLabel,
    targetBasisLabel,
    dayaSerapBasisLabel,
    rombels: sortedRombels,
    subjectRows,
    rombelReports,
    summary: {
      totalRombel: sortedRombels.length,
      totalMapel: subjectRows.length,
      mapelTerukur: measuredSubjects.length,
      rataPtkSekolah,
      rataNilaiSekolah,
      rataKetuntasanSekolah,
      rataDayaSerapSekolah,
      rataTarafSerapSekolah,
      rataTarafSerapSkala10,
      predikatSekolah: schoolPred.predikat,
      kategoriSekolah: schoolPred.kategori,
      distribusiPredikat,
    },
  };
}
