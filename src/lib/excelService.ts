import * as XLSX from 'xlsx';
import type {
  Assessment,
  CompetencyMapping,
  GenderType,
  GradeProcessingConfig,
  GradeSourceMode,
  ItemAssessmentMode,
  LingkupMateriItem,
  QuestionItem,
  Rombel,
  SchoolProfile,
  SemesterType,
  Student,
  StudentStatus,
  Subject,
  TujuanPembelajaranItem,
} from '../types/siakad';
import { clampTingkat, sanitizeStr } from '../types/siakad';
import type { LearningEvaluationSummary } from './itemAnalytics';
import type { GradeProcessingResult } from './gradeProcessingEngine';
import type {
  ClassFinalLedgerReport,
  SubjectFinalGradeReport,
} from './finalGradeEngine';
import {
  CURRICULUM_REGULATION_REFERENCES,
  TARAF_SERAP_INTERVALS,
  type RombelCurriculumTargetReport,
  type SchoolCurriculumTargetReport,
} from './curriculumAnalyticsEngine';

export const STUDENT_EXCEL_HEADERS = [
  'NIS',
  'NISN',
  'Nama Lengkap',
  'JK (L/P)',
  'Tempat Lahir',
  'Tanggal Lahir (YYYY-MM-DD)',
  'Agama',
  'Pendidikan Sebelumnya',
  'Alamat Siswa',
  'Rombel',
  'Tingkat (1-6)',
  'Nama Ayah',
  'Pekerjaan Ayah',
  'Nama Ibu',
  'Pekerjaan Ibu',
  'Alamat Orang Tua',
  'Nama Wali',
  'Pekerjaan Wali',
  'Alamat Wali',
  'No. Telp',
  'Status (Aktif/Mutasi/Lulus)',
] as const;

export interface ParsedStudentRow {
  rowNumber: number;
  nis: string;
  nisn: string;
  namaLengkap: string;
  jenisKelamin: GenderType;
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  pendidikanSebelumnya: string;
  alamatSiswa: string;
  rombelNama: string;
  tingkat: number;
  namaAyah: string;
  pekerjaanAyah: string;
  namaIbu: string;
  pekerjaanIbu: string;
  alamatOrtu: string;
  namaWali: string;
  pekerjaanWali: string;
  alamatWali: string;
  noTelp: string;
  statusSiswa: StudentStatus;
}

export interface StudentImportResult {
  validRows: ParsedStudentRow[];
  errors: { rowNumber: number; message: string }[];
}

export function downloadStudentTemplateXlsx(): void {
  const sampleRows = [
    [
      '2601099',
      '3194827999',
      'Contoh: Ahmad Zaki Mubarak',
      'L',
      'Sleman',
      '2019-06-15',
      'Islam',
      'TK ABA Wedomartani',
      'Jl. Pendidikan No. 12, Ngemplak, Sleman',
      '1 Ismail',
      1,
      'H. Ridwan Kamil',
      'Wiraswasta',
      'Hj. Siti Maryam',
      'Guru',
      'Jl. Pendidikan No. 12, Ngemplak, Sleman',
      '',
      '',
      '',
      '081234567890',
      'Aktif',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet([[...STUDENT_EXCEL_HEADERS], ...sampleRows]);
  ws['!cols'] = STUDENT_EXCEL_HEADERS.map((h) => ({ wch: Math.max(16, h.length + 4) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Biodata_Siswa');
  XLSX.writeFile(wb, 'Template_Import_Biodata_Siswa_IAS.xlsx');
}

function normalizeKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickField(record: Record<string, unknown>, aliases: string[]): string {
  for (const key of Object.keys(record)) {
    const norm = normalizeKey(key);
    if (aliases.includes(norm)) {
      const val = record[key];
      if (val !== undefined && val !== null) return String(val).trim();
    }
  }
  return '';
}

function normalizeExcelDate(raw: string): string {
  if (!raw) return '';
  // Handle Excel serial dates if numeric
  if (/^\d{5}$/.test(raw)) {
    const serial = Number(raw);
    const utcDays = Math.floor(serial - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return sanitizeStr(raw, 25);
}

export async function parseStudentsExcel(file: File): Promise<StudentImportResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const targetSheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('siswa')) || wb.SheetNames[0];
  const sheet = wb.Sheets[targetSheetName];
  if (!sheet) {
    return { validRows: [], errors: [{ rowNumber: 1, message: 'Sheet tidak ditemukan dalam berkas Excel.' }] };
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const validRows: ParsedStudentRow[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2;
    const namaLengkap = sanitizeStr(
      pickField(row, ['namalengkap', 'nama', 'namasiswa', 'namapesertadidik']),
      120
    );
    if (!namaLengkap) {
      errors.push({ rowNumber, message: 'Nama Lengkap wajib diisi.' });
      return;
    }

    const jkRaw = pickField(row, ['jklp', 'jk', 'jeniskelamin', 'lp', 'kelamin']).toUpperCase();
    const jenisKelamin: GenderType = jkRaw.startsWith('P') || jkRaw.startsWith('W') ? 'P' : 'L';

    let tempatLahir = sanitizeStr(pickField(row, ['tempatlahir', 'tmptlahir']), 80);
    let tanggalLahir = normalizeExcelDate(
      pickField(row, ['tanggallahiryyyymmdd', 'tanggallahir', 'tgllahir'])
    );

    // Support combined TTL column like "Sleman, 2019-05-14"
    if (!tempatLahir && !tanggalLahir) {
      const ttl = pickField(row, ['ttl', 'tempattanggallahir']);
      if (ttl.includes(',')) {
        const parts = ttl.split(',');
        tempatLahir = sanitizeStr(parts[0], 80);
        tanggalLahir = sanitizeStr(parts.slice(1).join(','), 25);
      } else {
        tempatLahir = sanitizeStr(ttl, 80);
      }
    }

    const rombelNama = sanitizeStr(pickField(row, ['rombel', 'kelas', 'namarombel']), 60);
    const tingkatRaw = pickField(row, ['tingkat16', 'tingkat', 'jenjang']);
    const inferredTingkat = tingkatRaw
      ? clampTingkat(tingkatRaw)
      : clampTingkat(parseInt(rombelNama.match(/\d+/)?.[0] || '1', 10));

    const statusRaw = pickField(row, ['statusaktifmutasilulus', 'status', 'statussiswa']);
    let statusSiswa: StudentStatus = 'Aktif';
    if (statusRaw.toLowerCase().includes('mutasi')) statusSiswa = 'Mutasi';
    else if (statusRaw.toLowerCase().includes('lulus')) statusSiswa = 'Lulus';

    validRows.push({
      rowNumber,
      nis: sanitizeStr(pickField(row, ['nis', 'nomorinduk']), 30),
      nisn: sanitizeStr(pickField(row, ['nisn']), 20),
      namaLengkap,
      jenisKelamin,
      tempatLahir,
      tanggalLahir,
      agama: sanitizeStr(pickField(row, ['agama']) || 'Islam', 30),
      pendidikanSebelumnya: sanitizeStr(
        pickField(row, ['pendidikansebelumnya', 'asaltk', 'asalsekolah']),
        120
      ),
      alamatSiswa: sanitizeStr(pickField(row, ['alamatsiswa', 'alamat', 'alamatpesertadidik']), 250),
      rombelNama,
      tingkat: inferredTingkat,
      namaAyah: sanitizeStr(pickField(row, ['namaayah', 'ayah']), 120),
      pekerjaanAyah: sanitizeStr(pickField(row, ['pekerjaanayah', 'kerjaayah']), 80),
      namaIbu: sanitizeStr(pickField(row, ['namaibu', 'ibu']), 120),
      pekerjaanIbu: sanitizeStr(pickField(row, ['pekerjaanibu', 'kerjaibu']), 80),
      alamatOrtu: sanitizeStr(pickField(row, ['alamatorangtua', 'alamatortu']), 250),
      namaWali: sanitizeStr(pickField(row, ['namawali', 'wali']), 120),
      pekerjaanWali: sanitizeStr(pickField(row, ['pekerjaanwali', 'kerjawali']), 80),
      alamatWali: sanitizeStr(pickField(row, ['alamatwali']), 250),
      noTelp: sanitizeStr(pickField(row, ['notelp', 'telp', 'nohp', 'hp', 'telepon', 'whatsapp']), 30),
      statusSiswa,
    });
  });

  return { validRows, errors };
}

export function exportStudentsExcel(students: Student[], fileLabel = 'Semua_Rombel'): void {
  const rows = students.map((s) => [
    s.nis,
    s.nisn,
    s.namaLengkap,
    s.jenisKelamin,
    s.tempatLahir,
    s.tanggalLahir,
    s.agama,
    s.pendidikanSebelumnya,
    s.alamatSiswa,
    s.rombelNama,
    s.tingkat,
    s.namaAyah,
    s.pekerjaanAyah,
    s.namaIbu,
    s.pekerjaanIbu,
    s.alamatOrtu,
    s.namaWali,
    s.pekerjaanWali,
    s.alamatWali,
    s.noTelp,
    s.statusSiswa,
  ]);

  const ws = XLSX.utils.aoa_to_sheet([[...STUDENT_EXCEL_HEADERS], ...rows]);
  ws['!cols'] = STUDENT_EXCEL_HEADERS.map((h) => ({ wch: Math.max(14, h.length + 3) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Biodata_Siswa');
  const safeLabel = fileLabel.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Biodata_Siswa_${safeLabel}.xlsx`);
}

export function exportFullWorkbookExcel(params: {
  schoolProfile: SchoolProfile | null;
  rombels: Rombel[];
  subjects: Subject[];
  students: Student[];
  assessments: Assessment[];
}): void {
  const { schoolProfile, rombels, subjects, students, assessments } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Profil_Sekolah
  const profilRows = schoolProfile
    ? [
        ['Field', 'Nilai'],
        ['Nama Sekolah', schoolProfile.namaSekolah],
        ['NPSN', schoolProfile.npsn],
        ['NSS', schoolProfile.nss],
        ['Alamat Lengkap', schoolProfile.alamatLengkap],
        ['Kelurahan', schoolProfile.kelurahan],
        ['Kecamatan', schoolProfile.kecamatan],
        ['Kabupaten/Kota', schoolProfile.kabupatenKota],
        ['Provinsi', schoolProfile.provinsi],
        ['Kode Pos', schoolProfile.kodePos],
        ['Telepon', schoolProfile.telepon],
        ['Email Sekolah', schoolProfile.emailSekolah],
        ['Website', schoolProfile.website],
        ['Kepala Sekolah', schoolProfile.kepalaSekolah],
        ['NBM Kepala Sekolah', schoolProfile.nbmKepalaSekolah],
        ['Manajer Kurikulum', schoolProfile.manajerKurikulum],
        ['NBM Manajer Kurikulum', schoolProfile.nbmManajerKurikulum],
        ['Tahun Pelajaran', schoolProfile.tahunPelajaran],
        ['Semester', schoolProfile.semester],
        ['Tempat & Tanggal Rapor', schoolProfile.tempatTanggalRapor],
      ]
    : [['Field', 'Nilai']];
  const wsProfil = XLSX.utils.aoa_to_sheet(profilRows);
  wsProfil['!cols'] = [{ wch: 28 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, wsProfil, 'Profil_Sekolah');

  // Sheet 2: Kelas_Rombel
  const rombelHeaders = [
    'ID Rombel',
    'Nama Rombel',
    'Tingkat',
    'Fase',
    'Wali Kelas',
    'NBM Wali Kelas',
    'Kapasitas',
    'Ruang',
    'Tahun Pelajaran',
    'Semester',
  ];
  const rombelRows = rombels.map((r) => [
    r.id,
    r.namaRombel,
    r.tingkat,
    r.fase,
    r.waliKelasNama,
    r.waliKelasNbm,
    r.kapasitas,
    r.ruang,
    r.tahunPelajaran,
    r.semester,
  ]);
  const wsRombel = XLSX.utils.aoa_to_sheet([rombelHeaders, ...rombelRows]);
  wsRombel['!cols'] = rombelHeaders.map((h) => ({ wch: Math.max(14, h.length + 4) }));
  XLSX.utils.book_append_sheet(wb, wsRombel, 'Kelas_Rombel');

  // Sheet 3: Mapel_KKTP
  const mapelHeaders = [
    'Urutan',
    'Kode Mapel',
    'Nama Mata Pelajaran',
    'Kelompok',
    'KKTP Kelas 1',
    'KKTP Kelas 2',
    'KKTP Kelas 3',
    'KKTP Kelas 4',
    'KKTP Kelas 5',
    'KKTP Kelas 6',
  ];
  const mapelRows = [...subjects]
    .sort((a, b) => a.urutan - b.urutan)
    .map((m) => [
      m.urutan,
      m.kodeMapel,
      m.namaMapel,
      m.kelompok,
      m.aktifPerJenjang.k1 ? m.kktpPerJenjang.k1 : '-',
      m.aktifPerJenjang.k2 ? m.kktpPerJenjang.k2 : '-',
      m.aktifPerJenjang.k3 ? m.kktpPerJenjang.k3 : '-',
      m.aktifPerJenjang.k4 ? m.kktpPerJenjang.k4 : '-',
      m.aktifPerJenjang.k5 ? m.kktpPerJenjang.k5 : '-',
      m.aktifPerJenjang.k6 ? m.kktpPerJenjang.k6 : '-',
    ]);
  const wsMapel = XLSX.utils.aoa_to_sheet([mapelHeaders, ...mapelRows]);
  wsMapel['!cols'] = mapelHeaders.map((h) => ({ wch: Math.max(14, h.length + 4) }));
  XLSX.utils.book_append_sheet(wb, wsMapel, 'Mapel_KKTP');

  // Sheet 4: Biodata_Siswa
  const studentRows = students.map((s) => [
    s.nis,
    s.nisn,
    s.namaLengkap,
    s.jenisKelamin,
    s.tempatLahir,
    s.tanggalLahir,
    s.agama,
    s.pendidikanSebelumnya,
    s.alamatSiswa,
    s.rombelNama,
    s.tingkat,
    s.namaAyah,
    s.pekerjaanAyah,
    s.namaIbu,
    s.pekerjaanIbu,
    s.alamatOrtu,
    s.namaWali,
    s.pekerjaanWali,
    s.alamatWali,
    s.noTelp,
    s.statusSiswa,
  ]);
  const wsStudents = XLSX.utils.aoa_to_sheet([[...STUDENT_EXCEL_HEADERS], ...studentRows]);
  wsStudents['!cols'] = STUDENT_EXCEL_HEADERS.map((h) => ({ wch: Math.max(14, h.length + 3) }));
  XLSX.utils.book_append_sheet(wb, wsStudents, 'Biodata_Siswa');

  // Sheet 5: Nilai_Analisis
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const subjectMap = new Map(subjects.map((m) => [m.id, m]));
  const rombelMap = new Map(rombels.map((r) => [r.id, r]));
  const nilaiHeaders = [
    'NIS',
    'Nama Siswa',
    'Rombel',
    'Tingkat',
    'Kode Mapel',
    'Mata Pelajaran',
    'TP 1',
    'TP 2',
    'TP 3',
    'TP 4',
    'STS',
    'SAS',
    'Nilai Akhir',
    'KKTP',
    'Status Ketercapaian',
    'Catatan Capaian',
  ];
  const nilaiRows = assessments.map((a) => {
    const st = studentMap.get(a.studentId);
    const sb = subjectMap.get(a.subjectId);
    const rb = rombelMap.get(a.rombelId);
    return [
      st?.nis || '-',
      st?.namaLengkap || a.studentId,
      rb?.namaRombel || st?.rombelNama || '-',
      a.tingkat,
      sb?.kodeMapel || '-',
      sb?.namaMapel || a.subjectId,
      a.tp1,
      a.tp2,
      a.tp3,
      a.tp4,
      a.sts,
      a.sas,
      a.nilaiAkhir,
      a.kktpAcuan,
      a.statusKetercapaian,
      a.catatanCapaian,
    ];
  });
  const wsNilai = XLSX.utils.aoa_to_sheet([nilaiHeaders, ...nilaiRows]);
  wsNilai['!cols'] = nilaiHeaders.map((h) => ({ wch: Math.max(12, h.length + 4) }));
  XLSX.utils.book_append_sheet(wb, wsNilai, 'Nilai_Analisis');

  const safeSchool = (schoolProfile?.namaSekolah || 'IAS_Integrated_Assessment_System').replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Database_Lengkap_${safeSchool}.xlsx`);
}

export const COMPETENCY_TEMPLATE_HEADERS = [
  'LM',
  'Judul Lingkup Materi',
  'TP',
  'Kode TP',
  'Rincian Tujuan Pembelajaran (TP)',
  'Diujikan di ASAS (Ya/Tidak)',
] as const;

export interface ParsedCompetencyImportResult {
  lingkupMateriList: LingkupMateriItem[];
  asasCatatan: string;
  sourceSheetName: string;
  totalRowsRead: number;
  totalLm: number;
  totalTp: number;
  asasTpCount: number;
  warnings: { rowNumber: number; message: string }[];
  errors: { rowNumber: number; message: string }[];
}

export function downloadCompetencyMappingTemplateXlsx(params?: {
  rombelNama?: string;
  subjectName?: string;
  subjectCode?: string;
  tahunPelajaran?: string;
  semester?: SemesterType;
}): void {
  const rombel = params?.rombelNama || 'Kelas 1';
  const subj = params?.subjectName || 'Mata Pelajaran';
  const subjCode = params?.subjectCode || 'MAPEL';
  const tpTa = params?.tahunPelajaran || '2026/2027';
  const sem = params?.semester || 'Gasal';

  const sampleRows: (string | number)[][] = [
    [
      'LM 1',
      `Konsep Dasar & Pemahaman Awal ${subj}`,
      'TP 1',
      'LM1.TP1',
      `Mengidentifikasi konsep utama dan istilah dasar pada lingkup materi pertama ${subj}.`,
      'Ya',
    ],
    [
      'LM 1',
      `Konsep Dasar & Pemahaman Awal ${subj}`,
      'TP 2',
      'LM1.TP2',
      `Menjelaskan kembali informasi esensial ${subj} secara lisan maupun tertulis dengan runtut.`,
      'Ya',
    ],
    [
      'LM 1',
      `Konsep Dasar & Pemahaman Awal ${subj}`,
      'TP 3',
      'LM1.TP3',
      `Menerapkan pemahaman dasar ${subj} dalam latihan kontekstual sederhana di kelas.`,
      'Tidak',
    ],
    [
      'LM 2',
      `Penerapan & Pemecahan Masalah ${subj}`,
      'TP 1',
      'LM2.TP1',
      `Menganalisis permasalahan sehari-hari yang berkaitan dengan materi kedua ${subj}.`,
      'Ya',
    ],
    [
      'LM 2',
      `Penerapan & Pemecahan Masalah ${subj}`,
      'TP 2',
      'LM2.TP2',
      `Menyelesaikan tugas terstruktur berdasarkan prosedur ${subj} secara tepat.`,
      'Ya',
    ],
  ];

  const wsMain = XLSX.utils.aoa_to_sheet([[...COMPETENCY_TEMPLATE_HEADERS], ...sampleRows]);
  wsMain['!cols'] = [
    { wch: 10 },
    { wch: 36 },
    { wch: 10 },
    { wch: 13 },
    { wch: 62 },
    { wch: 26 },
  ];

  const infoRows: (string | number)[][] = [
    ['Atribut', 'Nilai'],
    ['Kelas / Rombel', rombel],
    ['Mata Pelajaran', subj],
    ['Tahun Pelajaran', tpTa],
    ['Semester', sem],
    [
      'Catatan ASAS',
      `ASAS Semester ${sem} mencakup LM 1 dan LM 2 yang ditandai "Ya" pada kolom Diujikan di ASAS.`,
    ],
    [],
    ['Petunjuk Pengisian Template Pemetaan SLM & ASAS:', ''],
    ['1. Kolom LM', 'Isi nomor Lingkup Materi 1 s.d. 10 (contoh: "LM 1" atau "1").'],
    ['2. Judul Lingkup Materi', 'Boleh diisi pada baris pertama tiap LM; baris TP berikutnya pada LM yang sama akan mengikuti otomatis.'],
    ['3. Kolom TP & Kode TP', 'Isi nomor TP 1 s.d. 12 (contoh: "TP 1" atau "1"). Jika dikosongkan, sistem akan memberi nomor & kode otomatis (LMx.TPy).'],
    ['4. Diujikan di ASAS', 'Isi "Ya" agar TP masuk kisi-kisi ASAS, atau "Tidak" jika hanya untuk SLM.'],
  ];
  const wsInfo = XLSX.utils.aoa_to_sheet(infoRows);
  wsInfo['!cols'] = [{ wch: 34 }, { wch: 72 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsMain, 'Pemetaan_SLM_ASAS');
  XLSX.utils.book_append_sheet(wb, wsInfo, 'Info_Catatan');

  const safeSubj = subjCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Template_Pemetaan_SLM_ASAS_${safeSubj}_${sem}.xlsx`);
}

function parseAsasFlag(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  if (!v) return false;
  return (
    v === 'ya' ||
    v === 'y' ||
    v === 'yes' ||
    v === '1' ||
    v === 'true' ||
    v === 'v' ||
    v === '✓' ||
    v === '✔' ||
    v === 'x' ||
    v === 'asas' ||
    v === 'aktif' ||
    v === 'diujikan' ||
    v.includes('diujikan') ||
    v.startsWith('ya')
  );
}

function parseLeadingNumber(raw: string, pattern: RegExp): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const matched = trimmed.match(pattern);
  if (matched && matched[1]) {
    const num = parseInt(matched[1], 10);
    return Number.isFinite(num) ? num : null;
  }
  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export async function parseCompetencyMappingExcel(
  file: File
): Promise<ParsedCompetencyImportResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  const targetSheetName =
    wb.SheetNames.find((n) => {
      const low = n.toLowerCase();
      return low.includes('pemetaan_slm') || low.includes('slm_asas') || low.includes('slm');
    }) ||
    wb.SheetNames.find((n) => n.toLowerCase().includes('pemetaan')) ||
    wb.SheetNames[0];

  if (!targetSheetName || !wb.Sheets[targetSheetName]) {
    return {
      lingkupMateriList: [],
      asasCatatan: '',
      sourceSheetName: '',
      totalRowsRead: 0,
      totalLm: 0,
      totalTp: 0,
      asasTpCount: 0,
      warnings: [],
      errors: [{ rowNumber: 1, message: 'Sheet data pemetaan tidak ditemukan dalam berkas Excel.' }],
    };
  }

  const sheet = wb.Sheets[targetSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const warnings: { rowNumber: number; message: string }[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  if (rawRows.length === 0) {
    return {
      lingkupMateriList: [],
      asasCatatan: '',
      sourceSheetName: targetSheetName,
      totalRowsRead: 0,
      totalLm: 0,
      totalTp: 0,
      asasTpCount: 0,
      warnings,
      errors: [{ rowNumber: 1, message: 'Sheet tidak memiliki baris data. Pastikan baris header berada di baris 1.' }],
    };
  }

  // Extract optional Catatan ASAS from Info_Catatan or Pemetaan_ASAS sheet
  let asasCatatan = '';
  const infoSheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('info'));
  if (infoSheetName && wb.Sheets[infoSheetName]) {
    const infoMatrix = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets[infoSheetName], {
      header: 1,
      defval: '',
    });
    for (const row of infoMatrix) {
      const k = String(row[0] ?? '').trim().toLowerCase();
      if (k.includes('catatan asas')) {
        const val = String(row[1] ?? '').trim();
        if (val) {
          asasCatatan = sanitizeStr(val, 500);
          break;
        }
      }
    }
  }
  if (!asasCatatan) {
    const asasSheetName = wb.SheetNames.find((n) => n.toLowerCase() === 'pemetaan_asas');
    if (asasSheetName && wb.Sheets[asasSheetName]) {
      const asasMatrix = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets[asasSheetName], {
        header: 1,
        defval: '',
      });
      for (const row of asasMatrix) {
        const k = String(row[0] ?? '').trim().toLowerCase();
        if (k.startsWith('catatan asas')) {
          const val = String(row[1] ?? '').trim();
          if (val) {
            asasCatatan = sanitizeStr(val, 500);
            break;
          }
        }
      }
    }
  }

  // Group parsed entries by lmNumber (1..10)
  const lmMap = new Map<
    number,
    {
      lmNumber: number;
      judulLm: string;
      includedInAsas: boolean;
      tps: TujuanPembelajaranItem[];
    }
  >();

  let lastLmNum: number | null = null;
  let totalRowsRead = 0;

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2;

    const lmRaw = pickField(row, [
      'lm',
      'nolm',
      'nomorlm',
      'lingkupmateri',
      'kodelM'.toLowerCase(),
    ]);
    const judulLmRaw = sanitizeStr(
      pickField(row, [
        'judullingkupmateri',
        'judullm',
        'namalm',
        'materi',
        'judullingkupmateriasas',
      ]),
      180
    );
    const tpRaw = pickField(row, ['tp', 'notp', 'nomortp']);
    const kodeTpRaw = sanitizeStr(pickField(row, ['kodetp', 'kode']), 24);
    const deskripsiRaw = sanitizeStr(
      pickField(row, [
        'rinciantujuanpembelajarantp',
        'tujuanpembelajaran',
        'rinciantujuanpembelajaran',
        'deskripsitp',
        'deskripsi',
        'rinciantp',
        'tujuanpembelajarandiujikanasas',
        'indikator',
      ]),
      300
    );
    const asasRaw = pickField(row, [
      'diujikandiasasyatidak',
      'diujikandiasas',
      'statusasas',
      'asas',
      'masukasas',
      'includedinasas',
    ]);
    const rowCatatan = sanitizeStr(pickField(row, ['catatanasas', 'catatan']), 500);
    if (rowCatatan && !asasCatatan) {
      asasCatatan = rowCatatan;
    }

    // Skip footer/note rows like "Catatan ASAS:" or completely blank rows
    const firstNonEmpty = Object.values(row)
      .map((v) => String(v ?? '').trim())
      .find(Boolean);
    if (!firstNonEmpty) return;
    if (firstNonEmpty.toLowerCase().startsWith('catatan asas')) {
      const vals = Object.values(row)
        .map((v) => String(v ?? '').trim())
        .filter(Boolean);
      if (vals[1] && !asasCatatan) asasCatatan = sanitizeStr(vals[1], 500);
      return;
    }

    totalRowsRead += 1;

    // Resolve lmNumber from LM column, Kode TP (e.g. LM2.TP1), or carry-forward lastLmNum
    let lmNum =
      parseLeadingNumber(lmRaw, /lm\s*[-_.]?\s*(\d+)/i) ??
      parseLeadingNumber(kodeTpRaw, /lm\s*[-_.]?\s*(\d+)/i);

    if (lmNum === null && (judulLmRaw || deskripsiRaw) && lastLmNum !== null) {
      lmNum = lastLmNum;
    }

    if (lmNum === null) {
      warnings.push({
        rowNumber,
        message: 'Nomor LM tidak terdeteksi (isi angka 1–10 atau "LM 1"). Baris dilewati.',
      });
      return;
    }

    if (lmNum < 1 || lmNum > 10) {
      warnings.push({
        rowNumber,
        message: `LM ${lmNum} melebihi batas maksimal (LM 1 s.d. LM 10). Baris dilewati.`,
      });
      return;
    }

    lastLmNum = lmNum;

    let group = lmMap.get(lmNum);
    if (!group) {
      group = {
        lmNumber: lmNum,
        judulLm: judulLmRaw,
        includedInAsas: false,
        tps: [],
      };
      lmMap.set(lmNum, group);
    } else if (judulLmRaw && !group.judulLm) {
      group.judulLm = judulLmRaw;
    }

    const isAsas = parseAsasFlag(asasRaw);

    // Allow LM-only row (no TP code/description)
    const hasTpContent = Boolean(
      deskripsiRaw || (kodeTpRaw && kodeTpRaw !== '-') || tpRaw
    );
    if (!hasTpContent) {
      if (isAsas) group.includedInAsas = true;
      return;
    }

    // Resolve tpNumber (1..12)
    let tpNum =
      parseLeadingNumber(tpRaw, /tp\s*[-_.]?\s*(\d+)/i) ??
      parseLeadingNumber(kodeTpRaw, /tp\s*[-_.]?\s*(\d+)/i);

    const usedTpNums = new Set(group.tps.map((t) => t.tpNumber));
    if (tpNum === null || tpNum < 1 || tpNum > 12 || usedTpNums.has(tpNum)) {
      if (tpNum !== null && (tpNum < 1 || tpNum > 12)) {
        warnings.push({
          rowNumber,
          message: `Nomor TP ${tpNum} pada LM ${lmNum} di luar rentang 1–12; dinomori ulang otomatis.`,
        });
      }
      let nextAvailable = -1;
      for (let candidate = 1; candidate <= 12; candidate++) {
        if (!usedTpNums.has(candidate)) {
          nextAvailable = candidate;
          break;
        }
      }
      if (nextAvailable === -1) {
        warnings.push({
          rowNumber,
          message: `LM ${lmNum} sudah mencapai batas maksimal 12 TP. Baris dilewati.`,
        });
        return;
      }
      tpNum = nextAvailable;
    }

    const normalizedCode =
      kodeTpRaw && kodeTpRaw !== '-' ? sanitizeStr(kodeTpRaw, 20) : `LM${lmNum}.TP${tpNum}`;

    group.tps.push({
      tpNumber: tpNum,
      kodeTp: normalizedCode,
      deskripsi: deskripsiRaw,
      includedInAsas: isAsas,
    });
    if (isAsas) {
      group.includedInAsas = true;
    }
  });

  const lingkupMateriList: LingkupMateriItem[] = Array.from(lmMap.values())
    .sort((a, b) => a.lmNumber - b.lmNumber)
    .slice(0, 10)
    .map((g) => {
      const sortedTps = g.tps
        .sort((a, b) => a.tpNumber - b.tpNumber)
        .slice(0, 12);
      const anyTpAsas = sortedTps.some((t) => t.includedInAsas);
      return {
        lmNumber: g.lmNumber,
        judulLm: g.judulLm || `Lingkup Materi ${g.lmNumber}`,
        aktif: true,
        includedInAsas: sortedTps.length > 0 ? anyTpAsas : g.includedInAsas,
        tujuanPembelajaran: sortedTps,
      };
    });

  if (lingkupMateriList.length === 0) {
    errors.push({
      rowNumber: 1,
      message:
        'Tidak ada data LM & TP yang valid ditemukan. Gunakan Template Excel agar nama kolom sesuai.',
    });
  }

  const totalTp = lingkupMateriList.reduce((acc, lm) => acc + lm.tujuanPembelajaran.length, 0);
  const asasTpCount = lingkupMateriList.reduce(
    (acc, lm) => acc + lm.tujuanPembelajaran.filter((t) => t.includedInAsas).length,
    0
  );

  return {
    lingkupMateriList,
    asasCatatan,
    sourceSheetName: targetSheetName,
    totalRowsRead,
    totalLm: lingkupMateriList.length,
    totalTp,
    asasTpCount,
    warnings,
    errors,
  };
}

export function exportCompetencyMappingExcel(params: {
  rombelNama: string;
  tingkat: number;
  subjectName: string;
  subjectCode: string;
  tahunPelajaran: string;
  semester: SemesterType;
  lingkupMateriList: LingkupMateriItem[];
  asasCatatan?: string;
  guruMapelNama?: string;
  guruMapelNbm?: string;
}): void {
  const wb = XLSX.utils.book_new();

  const slmHeaders = [
    'Kelas / Rombel',
    'Tingkat',
    'Mata Pelajaran',
    'Tahun Pelajaran',
    'Semester',
    'LM',
    'Judul Lingkup Materi',
    'TP',
    'Kode TP',
    'Rincian Tujuan Pembelajaran (TP)',
    'Diujikan di ASAS (Ya/Tidak)',
  ];

  const slmRows: (string | number)[][] = [];
  const asasRows: (string | number)[][] = [];

  params.lingkupMateriList.forEach((lm) => {
    if (lm.tujuanPembelajaran.length === 0) {
      const row = [
        params.rombelNama,
        params.tingkat,
        params.subjectName,
        params.tahunPelajaran,
        params.semester,
        `LM ${lm.lmNumber}`,
        lm.judulLm,
        '-',
        '-',
        '',
        lm.includedInAsas ? 'Ya' : 'Tidak',
      ];
      slmRows.push(row);
      if (lm.includedInAsas) asasRows.push(row);
      return;
    }
    lm.tujuanPembelajaran.forEach((tp) => {
      const row = [
        params.rombelNama,
        params.tingkat,
        params.subjectName,
        params.tahunPelajaran,
        params.semester,
        `LM ${lm.lmNumber}`,
        lm.judulLm,
        `TP ${tp.tpNumber}`,
        tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`,
        tp.deskripsi,
        tp.includedInAsas ? 'Ya' : 'Tidak',
      ];
      slmRows.push(row);
      if (tp.includedInAsas) asasRows.push(row);
    });
  });

  const wsSlm = XLSX.utils.aoa_to_sheet([slmHeaders, ...slmRows]);
  wsSlm['!cols'] = [
    { wch: 16 },
    { wch: 9 },
    { wch: 24 },
    { wch: 15 },
    { wch: 11 },
    { wch: 8 },
    { wch: 32 },
    { wch: 8 },
    { wch: 12 },
    { wch: 54 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSlm, 'Pemetaan_SLM');

  const asasHeaders = [
    'Kelas / Rombel',
    'Tingkat',
    'Mata Pelajaran',
    'Tahun Pelajaran',
    'Semester',
    'LM',
    'Judul Lingkup Materi (ASAS)',
    'TP',
    'Kode TP',
    'Tujuan Pembelajaran Diujikan (ASAS)',
    'Status ASAS',
  ];
  const wsAsas = XLSX.utils.aoa_to_sheet([
    asasHeaders,
    ...asasRows,
    ...(params.asasCatatan ? [['Catatan ASAS:', params.asasCatatan]] : []),
  ]);
  wsAsas['!cols'] = wsSlm['!cols'];
  XLSX.utils.book_append_sheet(wb, wsAsas, 'Pemetaan_ASAS');

  const infoRows: (string | number)[][] = [
    ['Atribut', 'Nilai'],
    ['Kelas / Rombel', params.rombelNama],
    ['Tingkat', params.tingkat],
    ['Kode Mapel', params.subjectCode],
    ['Mata Pelajaran', params.subjectName],
    ['Tahun Pelajaran', params.tahunPelajaran],
    ['Semester', params.semester],
    ['Guru Mata Pelajaran', params.guruMapelNama || '-'],
    ['NBM Guru Mapel', params.guruMapelNbm || '-'],
    ['Catatan ASAS', params.asasCatatan || ''],
  ];
  const wsInfo = XLSX.utils.aoa_to_sheet(infoRows);
  wsInfo['!cols'] = [{ wch: 24 }, { wch: 64 }];
  XLSX.utils.book_append_sheet(wb, wsInfo, 'Info_Catatan');

  const safeRombel = params.rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = params.subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Pemetaan_Kompetensi_${safeRombel}_${safeSubj}_${params.semester}.xlsx`);
}

export function exportClassCompetencyMappingsExcel(params: {
  rombelNama: string;
  tingkat: number;
  tahunPelajaran: string;
  semester: SemesterType;
  subjects: Subject[];
  mappingsBySubjectId: Map<string, CompetencyMapping>;
}): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekap Kelengkapan per Mapel
  const summaryHeaders = [
    'Kode Mapel',
    'Mata Pelajaran',
    'Kelompok',
    'Jumlah LM (SLM)',
    'Jumlah TP (SLM)',
    'LM Diujikan ASAS',
    'TP Diujikan ASAS',
    'Cakupan ASAS (%)',
    'Catatan ASAS',
  ];
  const summaryRows: (string | number)[][] = [];
  const detailRows: (string | number)[][] = [];

  params.subjects.forEach((subj) => {
    const mapping = params.mappingsBySubjectId.get(subj.id);
    const lms = mapping?.lingkupMateriList || [];
    const totalLm = lms.length;
    const totalTp = lms.reduce((acc, lm) => acc + lm.tujuanPembelajaran.length, 0);
    const asasLm = lms.filter(
      (lm) => lm.includedInAsas || lm.tujuanPembelajaran.some((t) => t.includedInAsas)
    ).length;
    const asasTp = lms.reduce(
      (acc, lm) => acc + lm.tujuanPembelajaran.filter((t) => t.includedInAsas).length,
      0
    );
    const pct = totalTp > 0 ? Math.round((asasTp / totalTp) * 100) : 0;

    summaryRows.push([
      subj.kodeMapel,
      subj.namaMapel,
      subj.kelompok,
      totalLm,
      totalTp,
      asasLm,
      asasTp,
      pct,
      mapping?.asasCatatan || '-',
    ]);

    lms.forEach((lm) => {
      if (lm.tujuanPembelajaran.length === 0) {
        detailRows.push([
          params.rombelNama,
          params.tingkat,
          subj.kodeMapel,
          subj.namaMapel,
          params.semester,
          `LM ${lm.lmNumber}`,
          lm.judulLm,
          '-',
          '-',
          '',
          lm.includedInAsas ? 'Ya' : 'Tidak',
        ]);
        return;
      }
      lm.tujuanPembelajaran.forEach((tp) => {
        detailRows.push([
          params.rombelNama,
          params.tingkat,
          subj.kodeMapel,
          subj.namaMapel,
          params.semester,
          `LM ${lm.lmNumber}`,
          lm.judulLm,
          `TP ${tp.tpNumber}`,
          tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`,
          tp.deskripsi,
          tp.includedInAsas ? 'Ya' : 'Tidak',
        ]);
      });
    });
  });

  const wsSummary = XLSX.utils.aoa_to_sheet([summaryHeaders, ...summaryRows]);
  wsSummary['!cols'] = [
    { wch: 12 },
    { wch: 28 },
    { wch: 16 },
    { wch: 15 },
    { wch: 15 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Rekap_Mapel_Kelas');

  const detailHeaders = [
    'Kelas / Rombel',
    'Tingkat',
    'Kode Mapel',
    'Mata Pelajaran',
    'Semester',
    'LM',
    'Judul Lingkup Materi',
    'TP',
    'Kode TP',
    'Rincian Tujuan Pembelajaran (TP)',
    'Diujikan di ASAS (Ya/Tidak)',
  ];
  const wsDetail = XLSX.utils.aoa_to_sheet([detailHeaders, ...detailRows]);
  wsDetail['!cols'] = [
    { wch: 16 },
    { wch: 9 },
    { wch: 12 },
    { wch: 24 },
    { wch: 11 },
    { wch: 8 },
    { wch: 32 },
    { wch: 8 },
    { wch: 12 },
    { wch: 54 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Pemetaan_Semua_Mapel');

  const safeRombel = params.rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Pemetaan_SLM_ASAS_Semua_Mapel_${safeRombel}_${params.semester}.xlsx`);
}

export function exportItemAssessmentExcel(params: {
  mode: ItemAssessmentMode;
  lmNumber: number;
  rombelNama: string;
  subjectName: string;
  subjectCode: string;
  tahunPelajaran: string;
  semester: SemesterType;
  kktp: number;
  questions: QuestionItem[];
  tpCodes: string[];
  totalSkorMax: number;
  rows: {
    nis: string;
    namaLengkap: string;
    scores: Record<string, number>;
    totalSkor: number;
    nilaiAkhir: number;
    tpAverages: Record<string, number>;
  }[];
}): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Setup Instrumen Soal
  const instrHeaders = ['No. Soal', 'Jenis Soal', 'Kode TP', 'LM', 'TP', 'Skor Maksimal'];
  const instrRows = params.questions.map((q) => [
    q.no,
    q.jenis,
    q.kodeTp,
    `LM ${q.lmNumber}`,
    `TP ${q.tpNumber}`,
    q.skorMax,
  ]);
  const wsInstr = XLSX.utils.aoa_to_sheet([instrHeaders, ...instrRows]);
  wsInstr['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 14 },
    { wch: 8 },
    { wch: 8 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsInstr, 'Instrumen_Soal');

  // Sheet 2: Grid Skor Siswa & Kalkulasi Otomatis
  const scoreHeaders = [
    'No',
    'NIS',
    'Nama Peserta Didik',
    ...params.questions.map((q) => `S${q.no} (${q.kodeTp || '-'} / Max ${q.skorMax})`),
    `Total Skor (Max ${params.totalSkorMax})`,
    'Nilai Akhir (100)',
    `Status (KKTP ${params.kktp})`,
    ...params.tpCodes.map((code) => `Rata ${code}`),
  ];

  const scoreRows = params.rows.map((r, idx) => [
    idx + 1,
    r.nis || '-',
    r.namaLengkap,
    ...params.questions.map((q) => r.scores[String(q.no)] ?? 0),
    r.totalSkor,
    r.nilaiAkhir,
    r.nilaiAkhir >= params.kktp ? 'Tuntas' : 'Belum Tuntas',
    ...params.tpCodes.map((code) => r.tpAverages[code] ?? 0),
  ]);

  const wsScores = XLSX.utils.aoa_to_sheet([scoreHeaders, ...scoreRows]);
  wsScores['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 28 },
    ...params.questions.map(() => ({ wch: 14 })),
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    ...params.tpCodes.map(() => ({ wch: 13 })),
  ];
  XLSX.utils.book_append_sheet(wb, wsScores, 'Analisis_Butir_Skor');

  const safeRombel = params.rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = params.subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const modeTag = params.mode === 'ASAS' ? 'ASAS' : `SLM_LM${params.lmNumber}`;
  XLSX.writeFile(wb, `Nilai_Butir_${modeTag}_${safeRombel}_${safeSubj}_${params.semester}.xlsx`);
}

export function exportItemAnalyticsExcel(params: {
  mode: ItemAssessmentMode;
  lmNumber: number;
  rombelNama: string;
  subjectName: string;
  subjectCode: string;
  tahunPelajaran: string;
  semester: SemesterType;
  kktp: number;
  summary: LearningEvaluationSummary;
}): void {
  const { summary } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Statistik Evaluasi & Distribusi Frekuensi
  const statRows: (string | number)[][] = [
    ['Statistik Evaluasi Belajar', 'Nilai'],
    ['Kelas / Rombel', params.rombelNama],
    ['Mata Pelajaran', `${params.subjectName} (${params.subjectCode})`],
    ['Jenis Evaluasi', params.mode === 'ASAS' ? 'ASAS' : `SLM LM ${params.lmNumber}`],
    ['Tahun Pelajaran / Semester', `${params.tahunPelajaran} — ${params.semester}`],
    ['KKTP Acuan', params.kktp],
    ['Jumlah Peserta Didik', summary.totalSiswa],
    ['Jumlah Butir Soal', summary.totalSoal],
    ['Skor Maksimal Ideal', summary.totalSkorMax],
    ['Nilai Tertinggi', summary.nilaiTertinggi],
    ['Nilai Terendah', summary.nilaiTerendah],
    ['Rata-Rata Kelas', summary.rataRataKelas],
    ['Persentase Daya Serap Kelas (%)', summary.dayaSerapKelasPersen],
    ['Jumlah Siswa Tuntas KKTP', summary.jumlahTuntas],
    ['Ketuntasan Klasikal (%)', summary.ketuntasanKlasikalPersen],
    ['Soal Kriteria Baik / Cukup / Kurang', `${summary.soalBaikCount} / ${summary.soalCukupCount} / ${summary.soalKurangCount}`],
    ['', ''],
    ['Rentang Nilai', 'Frekuensi (Siswa)', 'Persentase (%)'],
    ...summary.frequencyDistribution.map((bin) => [bin.label, bin.count, bin.percentage]),
  ];
  const wsStat = XLSX.utils.aoa_to_sheet(statRows);
  wsStat['!cols'] = [{ wch: 34 }, { wch: 24 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsStat, 'Statistik_Evaluasi');

  // Sheet 2: Analisis Butir Soal
  const qHeaders = [
    'No. Soal',
    'Jenis Soal',
    'Kode TP',
    'Skor Max',
    'Rata-Rata Skor',
    'Indeks Kesukaran (P)',
    'Daya Serap (%)',
    'Tingkat Kesukaran',
    'Kriteria Instrumen',
    'Benar Penuh',
    'Kurang/Parsial',
    'Salah Total',
    'Rekomendasi',
  ];
  const qRows = summary.questionAnalysis.map((q) => [
    q.no,
    q.jenis,
    q.kodeTp,
    q.skorMax,
    q.rataSkor,
    q.indeksKesukaran,
    q.dayaSerapPersen,
    q.tingkatKesukaran,
    q.kriteriaInstrumen,
    q.jumlahBenarPenuh,
    q.jumlahKurang,
    q.jumlahSalahTotal,
    q.rekomendasi,
  ]);
  const wsQ = XLSX.utils.aoa_to_sheet([qHeaders, ...qRows]);
  wsQ['!cols'] = [
    { wch: 10 },
    { wch: 16 },
    { wch: 12 },
    { wch: 10 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, wsQ, 'Analisis_Butir_Soal');

  // Sheet 3: Daya Serap per TP / Indikator
  const tpHeaders = [
    'Kode TP',
    'Deskripsi Indikator / TP',
    'Nomor Soal',
    'Skor Max TP',
    'Daya Serap (%)',
    'Status KKTP',
    'Rekomendasi Tindak Lanjut',
  ];
  const tpRows = summary.tpAbsorption.map((tp) => [
    tp.kodeTp,
    tp.deskripsi,
    tp.questionNos.join(', '),
    tp.totalSkorMaxPerSiswa,
    tp.dayaSerapPersen,
    tp.tuntasKktp ? 'Tercapai' : 'Perlu Remedial',
    tp.rekomendasi,
  ]);
  const wsTp = XLSX.utils.aoa_to_sheet([tpHeaders, ...tpRows]);
  wsTp['!cols'] = [
    { wch: 14 },
    { wch: 46 },
    { wch: 16 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTp, 'Daya_Serap_TP');

  // Sheet 4: Pemetaan Kesalahan Siswa
  const errHeaders = [
    'No',
    'NIS',
    'Nama Peserta Didik',
    'Total Skor',
    'Nilai Akhir',
    'Status KKTP',
    'No. Soal Salah Total',
    'No. Soal Kurang/Parsial',
    'TP Belum Tuntas',
    'Tindak Lanjut',
  ];
  const errRows = summary.studentErrors.map((st, idx) => [
    idx + 1,
    st.nis || '-',
    st.namaLengkap,
    st.totalSkor,
    st.nilaiAkhir,
    st.tuntas ? 'Tuntas' : 'Belum Tuntas',
    st.soalSalahTotal.length > 0 ? st.soalSalahTotal.join(', ') : '-',
    st.soalKurang.length > 0
      ? st.soalKurang.map((k) => `#${k.no}(${k.skor}/${k.skorMax})`).join(', ')
      : '-',
    st.tpBelumTuntas.length > 0 ? st.tpBelumTuntas.join(', ') : '-',
    st.tindakLanjut,
  ]);
  const wsErr = XLSX.utils.aoa_to_sheet([errHeaders, ...errRows]);
  wsErr['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 28 },
    { wch: 11 },
    { wch: 11 },
    { wch: 14 },
    { wch: 20 },
    { wch: 26 },
    { wch: 20 },
    { wch: 38 },
  ];
  XLSX.utils.book_append_sheet(wb, wsErr, 'Pemetaan_Kesalahan_Siswa');

  const safeRombel = params.rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = params.subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const modeTag = params.mode === 'ASAS' ? 'ASAS' : `SLM_LM${params.lmNumber}`;
  XLSX.writeFile(wb, `Analisis_Daya_Serap_${modeTag}_${safeRombel}_${safeSubj}_${params.semester}.xlsx`);
}

export function exportGradeProcessingExcel(params: {
  schoolProfile: SchoolProfile | null;
  rombelNama: string;
  tingkat: number;
  guruMapel?: string;
  guruMapelNbm?: string;
  waliKelas?: string;
  subjectName: string;
  subjectCode: string;
  sourceMode: GradeSourceMode;
  lmNumber: number;
  semester: SemesterType;
  tahunPelajaran: string;
  kktp: number;
  config: GradeProcessingConfig;
  result: GradeProcessingResult;
}): void {
  const wb = XLSX.utils.book_new();
  const { result, config, kktp } = params;
  const { summary } = result;
  const modeLabel =
    params.sourceMode === 'SLM'
      ? `SLM — Lingkup Materi ${params.lmNumber}`
      : params.sourceMode === 'ASAS'
      ? 'Sumatif Akhir Semester (ASAS)'
      : 'Rekap Nilai Akhir & KKTP';

  const capRuleLabel =
    config.remedialCapMode === 'cap_kktp'
      ? `Kunci Maksimal KKTP (${kktp})${
          config.allowRemedialEnrichmentOverride ? ' + Pengecualian Pengayaan (P)' : ''
        }`
      : config.remedialCapMode === 'best_score'
      ? 'Nilai Terbaik Tanpa Batas'
      : 'Rata-Rata Nilai Asli & Remedial';

  const guruDisplay = params.guruMapel
    ? `${params.guruMapel}${params.guruMapelNbm ? ` (NBM. ${params.guruMapelNbm})` : ''}`
    : params.waliKelas || '-';

  // Sheet 1: Daftar Nilai Asli (Audit Transparansi Terpisah)
  const auditHeaderRows: (string | number)[][] = [
    ['DAFTAR NILAI ASLI (AUDIT TRANSPARANSI AKADEMIK) — IAS (Integrated Assessment System)'],
    ['Satuan Pendidikan', params.schoolProfile?.namaSekolah || 'Sekolah Dasar'],
    ['Tahun Pelajaran / Semester', `${params.tahunPelajaran} / ${params.semester}`],
    ['Kelas / Rombel', `${params.rombelNama} (Kelas ${params.tingkat})`],
    ['Mata Pelajaran', `${params.subjectCode} — ${params.subjectName}`],
    ['Guru Mata Pelajaran', guruDisplay],
    ['Sumber Evaluasi', `${modeLabel} (${result.sourceLabel})`],
    ['KKTP Acuan', kktp],
    ['Aturan Remedial', capRuleLabel],
    [
      'Status Katrol Nilai',
      config.katrolEnabled
        ? `AKTIF (Rentang ${config.katrolMin} s.d. ${config.katrolMax}, ${
            config.roundToInteger ? 'Dibulatkan' : '1 Desimal'
          })`
        : 'NONAKTIF',
    ],
    [],
    [
      'No',
      'NIS',
      'NISN',
      'Nama Peserta Didik',
      'Nilai Asli (Murni)',
      'Status Awal (vs KKTP)',
      'Kategori Program',
    ],
    ...result.rows.map((r, idx) => [
      idx + 1,
      r.nis || '-',
      r.nisn || '-',
      r.namaLengkap,
      r.nilaiAsli,
      r.tuntasAwal ? 'Tuntas' : 'Belum Tuntas',
      r.kategori,
    ]),
  ];
  const wsAudit = XLSX.utils.aoa_to_sheet(auditHeaderRows);
  wsAudit['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 16 },
    { wch: 30 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAudit, 'Daftar_Nilai_Asli_Audit');

  // Sheet 2: Input Remedial (R1, R2) & Pengayaan (P)
  const rpHeaders = [
    'No',
    'NIS',
    'Nama Peserta Didik',
    'Nilai Asli',
    'Program',
    'Remedial 1 (R1)',
    'Remedial 2 (R2)',
    'Pengayaan (P)',
    'Nilai Pasca R/P',
    'Keterangan Aturan',
    'Catatan Guru',
  ];
  const rpRows = result.rows.map((r, idx) => [
    idx + 1,
    r.nis || '-',
    r.namaLengkap,
    r.nilaiAsli,
    r.kategori,
    r.r1 ?? '-',
    r.r2 ?? '-',
    r.p ?? '-',
    r.nilaiEvaluasi,
    r.cappedAtKktp
      ? `Dikunci Maks KKTP (${kktp})`
      : r.enrichmentApplied
      ? 'Pengayaan Diterapkan'
      : 'Normal',
    r.catatan || '-',
  ]);
  const wsRp = XLSX.utils.aoa_to_sheet([rpHeaders, ...rpRows]);
  wsRp['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 28 },
    { wch: 12 },
    { wch: 13 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 15 },
    { wch: 24 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRp, 'Remedial_Pengayaan_R1_R2_P');

  // Sheet 3: Pengolahan Nilai Jadi & Katrol
  const katrolHeaders = [
    'No',
    'NIS',
    'Nama Peserta Didik',
    'Nilai Asli',
    'Nilai Pasca R/P',
    'Selisih Katrol (Delta)',
    'Nilai Jadi Final',
    'Total Kenaikan',
    'Status Akhir',
  ];
  const katrolRows = result.rows.map((r, idx) => [
    idx + 1,
    r.nis || '-',
    r.namaLengkap,
    r.nilaiAsli,
    r.nilaiEvaluasi,
    r.selisihKatrol,
    r.nilaiJadi,
    r.selisihTotal,
    r.tuntasAkhir ? 'Tuntas' : 'Belum Tuntas',
  ]);
  const katrolSummaryRows: (string | number)[][] = [
    [],
    ['RINGKASAN STATISTIK PENGOLAHAN'],
    ['Rata-Rata Nilai Asli', summary.rataNilaiAsli],
    ['Rata-Rata Pasca R/P', summary.rataNilaiEvaluasi],
    ['Rata-Rata Nilai Jadi Final', summary.rataNilaiJadi],
    ['Ketuntasan Awal (%)', `${summary.persenTuntasAwal}% (${summary.tuntasAwal}/${summary.totalSiswa})`],
    ['Ketuntasan Akhir (%)', `${summary.persenTuntasAkhir}% (${summary.tuntasAkhir}/${summary.totalSiswa})`],
  ];
  const wsKatrol = XLSX.utils.aoa_to_sheet([katrolHeaders, ...katrolRows, ...katrolSummaryRows]);
  wsKatrol['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 28 },
    { wch: 12 },
    { wch: 15 },
    { wch: 20 },
    { wch: 16 },
    { wch: 15 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsKatrol, 'Pengolahan_Nilai_Jadi_Katrol');

  const safeRombel = params.rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = params.subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const modeTag =
    params.sourceMode === 'SLM' ? `SLM_LM${params.lmNumber}` : params.sourceMode;
  XLSX.writeFile(
    wb,
    `Remedial_Katrol_Audit_${modeTag}_${safeRombel}_${safeSubj}_${params.semester}.xlsx`
  );
}

export function exportFinalGradeSubjectExcel(params: {
  schoolProfile: SchoolProfile | null;
  report: SubjectFinalGradeReport;
  guruMapel?: { nama: string; nbm: string };
}): void {
  const { schoolProfile, report, guruMapel } = params;
  const wb = XLSX.utils.book_new();
  const rombelNama = report.rombel?.namaRombel || 'Kelas';
  const subjectName = report.subject?.namaMapel || 'Mata Pelajaran';
  const subjectCode = report.subject?.kodeMapel || 'MAPEL';
  const guruDisplay = guruMapel?.nama
    ? `${guruMapel.nama}${guruMapel.nbm ? ` (NBM. ${guruMapel.nbm})` : ''}`
    : '-';

  const slmCols = report.slmNumbers;

  const headerMeta: (string | number)[][] = [
    ['LAPORAN NILAI AKHIR & CAPAIAN KOMPETENSI (KUMULATIF SLM + ASAS) — IAS'],
    ['Satuan Pendidikan', schoolProfile?.namaSekolah || 'Sekolah Dasar'],
    [
      'Tahun Pelajaran / Semester',
      `${schoolProfile?.tahunPelajaran || '-'} / ${schoolProfile?.semester || 'Gasal'}`,
    ],
    [
      'Kelas / Rombel',
      report.rombel
        ? `${report.rombel.namaRombel} (Kelas ${report.rombel.tingkat} / Fase ${report.rombel.fase})`
        : '-',
    ],
    ['Mata Pelajaran', `${subjectCode} — ${subjectName}`],
    ['Guru Mata Pelajaran', guruDisplay],
    ['KKTP Acuan', report.kktp],
    ['Rumus Perhitungan', report.formulaLabel],
    ['Sumber Data Nilai', report.sourceModeLabel],
    [],
    [
      'No',
      'NIS',
      'NISN',
      'Nama Peserta Didik',
      ...slmCols.map((n) => `SLM LM ${n}`),
      'Rata-Rata SLM',
      'ASAS',
      'Jml Komponen',
      'Nilai Akhir',
      'KKTP',
      'Status Ketercapaian',
      'TP Tertinggi',
      'TP Terendah',
    ],
  ];

  const dataRows = report.rows.map((r, idx) => [
    idx + 1,
    r.nis || '-',
    r.nisn || '-',
    r.namaLengkap,
    ...slmCols.map((n) => r.slmScores[n]?.score ?? '-'),
    r.rataSlm ?? '-',
    r.asas.score ?? '-',
    r.totalKomponen,
    r.nilaiAkhir ?? '-',
    r.kktp,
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

  const { summary } = report;
  const summaryRows: (string | number)[][] = [
    [],
    ['RINGKASAN ANALISIS NILAI AKHIR & CAPAIAN TP'],
    ['Peserta Didik Dinilai', `${summary.siswaDinilai} dari ${summary.totalSiswa} siswa`],
    ['Rata-Rata SLM Kelas', summary.rataRataSlmKelas ?? '-'],
    ['Rata-Rata ASAS Kelas', summary.rataRataAsasKelas ?? '-'],
    ['Rata-Rata Nilai Akhir Kelas', summary.rataRataKelas],
    ['Nilai Tertinggi / Terendah', `${summary.nilaiTertinggi} / ${summary.nilaiTerendah}`],
    ['Tercapai KKTP', `${summary.tercapai} siswa (${summary.persenKetuntasan}%)`],
    ['Perlu Bimbingan', `${summary.perluBimbingan} siswa`],
    ['Belum Tercapai', `${summary.belumTercapai} siswa`],
    [
      'TP Tertinggi Kelas',
      summary.classTpTertinggi
        ? `${summary.classTpTertinggi.kodeTp} (Rata ${summary.classTpTertinggi.rataNilai}) — ${summary.classTpTertinggi.deskripsi}`
        : '-',
    ],
    [
      'TP Terendah Kelas',
      summary.classTpTerendah
        ? `${summary.classTpTerendah.kodeTp} (Rata ${summary.classTpTerendah.rataNilai}) — ${summary.classTpTerendah.deskripsi}`
        : '-',
    ],
  ];

  const wsMain = XLSX.utils.aoa_to_sheet([...headerMeta, ...dataRows, ...summaryRows]);
  wsMain['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 16 },
    { wch: 30 },
    ...slmCols.map(() => ({ wch: 11 })),
    { wch: 14 },
    { wch: 11 },
    { wch: 14 },
    { wch: 13 },
    { wch: 10 },
    { wch: 20 },
    { wch: 46 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMain, 'Nilai_Akhir_SLM_ASAS');

  // Sheet 2: Rincian Nilai per TP (Siswa x Semua TP)
  const tpCols = summary.classTpList;
  if (tpCols.length > 0) {
    const tpHeaders = [
      'No',
      'NIS',
      'Nama Peserta Didik',
      ...tpCols.map((t) => t.kodeTp),
      'TP Tertinggi',
      'TP Terendah',
    ];
    const tpRows = report.rows.map((r, idx) => {
      const byCode = new Map(r.tpScores.map((t) => [t.kodeTp, t.nilai]));
      return [
        idx + 1,
        r.nis || '-',
        r.namaLengkap,
        ...tpCols.map((t) => byCode.get(t.kodeTp) ?? '-'),
        r.tpTertinggi ? `${r.tpTertinggi.kodeTp} (${r.tpTertinggi.nilai})` : '-',
        r.tpTerendah ? `${r.tpTerendah.kodeTp} (${r.tpTerendah.nilai})` : '-',
      ];
    });
    const tpLegend: (string | number)[][] = [
      [],
      ['KETERANGAN DESKRIPSI TP', 'Rata-Rata Kelas'],
      ...tpCols.map((t) => [`${t.kodeTp}: ${t.deskripsi}`, t.rataNilai]),
    ];
    const wsTp = XLSX.utils.aoa_to_sheet([tpHeaders, ...tpRows, ...tpLegend]);
    wsTp['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 28 },
      ...tpCols.map(() => ({ wch: 12 })),
      { wch: 20 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, wsTp, 'Rincian_Nilai_Per_TP');
  }

  // Sheet 3: Rincian Sumber Nilai per Komponen (Audit)
  const auditHeaders = [
    'No',
    'NIS',
    'Nama Peserta Didik',
    ...slmCols.map((n) => `Sumber LM ${n}`),
    'Sumber ASAS',
  ];
  const srcLabel = (s: 'nilai_jadi' | 'nilai_asli' | 'none') =>
    s === 'nilai_jadi' ? 'Nilai Jadi (R/P)' : s === 'nilai_asli' ? 'Nilai Asli (Butir)' : '-';
  const auditRows = report.rows.map((r, idx) => [
    idx + 1,
    r.nis || '-',
    r.namaLengkap,
    ...slmCols.map((n) => srcLabel(r.slmScores[n]?.source || 'none')),
    srcLabel(r.asas.source),
  ]);
  const wsAudit = XLSX.utils.aoa_to_sheet([auditHeaders, ...auditRows]);
  wsAudit['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 30 },
    ...slmCols.map(() => ({ wch: 18 })),
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAudit, 'Audit_Sumber_Nilai');

  const safeRombel = rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSubj = subjectCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sem = schoolProfile?.semester || 'Gasal';
  XLSX.writeFile(wb, `Nilai_Akhir_SLM_ASAS_${safeRombel}_${safeSubj}_${sem}.xlsx`);
}

export function exportClassFinalLedgerExcel(params: {
  schoolProfile: SchoolProfile | null;
  ledger: ClassFinalLedgerReport;
  perSubjectReports?: SubjectFinalGradeReport[];
}): void {
  const { schoolProfile, ledger, perSubjectReports = [] } = params;
  const wb = XLSX.utils.book_new();
  const rombelNama = ledger.rombel?.namaRombel || 'Kelas';

  const metaRows: (string | number)[][] = [
    ['LEGER NILAI AKHIR SEMUA MATA PELAJARAN (KUMULATIF SLM + ASAS) — IAS'],
    ['Satuan Pendidikan', schoolProfile?.namaSekolah || 'Sekolah Dasar'],
    [
      'Tahun Pelajaran / Semester',
      `${schoolProfile?.tahunPelajaran || '-'} / ${schoolProfile?.semester || 'Gasal'}`,
    ],
    [
      'Kelas / Rombel',
      ledger.rombel
        ? `${ledger.rombel.namaRombel} (Kelas ${ledger.rombel.tingkat} / Fase ${ledger.rombel.fase})`
        : '-',
    ],
    [
      'Wali Kelas',
      ledger.rombel
        ? `${ledger.rombel.waliKelasNama || '-'}${ledger.rombel.waliKelasNbm ? ` (NBM. ${ledger.rombel.waliKelasNbm})` : ''}`
        : '-',
    ],
    ['Rumus Perhitungan', ledger.formulaLabel],
    ['Sumber Data Nilai', ledger.sourceModeLabel],
    [],
    [
      'No',
      'NIS',
      'NISN',
      'Nama Peserta Didik',
      ...ledger.subjectColumns.map((c) => `${c.subject.kodeMapel} (KKTP ${c.kktp})`),
      'Jumlah Nilai',
      'Rata-Rata',
      'Mapel Tuntas',
      'Peringkat',
    ],
  ];

  const bodyRows = ledger.rows.map((r, idx) => [
    idx + 1,
    r.nis || '-',
    r.nisn || '-',
    r.namaLengkap,
    ...ledger.subjectColumns.map((c) => r.scoresBySubjectId[c.subject.id]?.nilaiAkhir ?? '-'),
    r.mapelDinilai > 0 ? r.jumlahNilai : '-',
    r.rataRataSemuaMapel ?? '-',
    r.mapelDinilai > 0 ? `${r.mapelTuntas}/${r.mapelDinilai}` : '-',
    r.peringkat ?? '-',
  ]);

  const avgRow = [
    '',
    '',
    '',
    'Rata-Rata Kelas per Mapel',
    ...ledger.subjectColumns.map((c) => c.rataRataMapel ?? '-'),
    '',
    ledger.summary.rataRataKelas || '-',
    '',
    '',
  ];

  const wsLedger = XLSX.utils.aoa_to_sheet([...metaRows, ...bodyRows, avgRow]);
  wsLedger['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 16 },
    { wch: 30 },
    ...ledger.subjectColumns.map(() => ({ wch: 14 })),
    { wch: 13 },
    { wch: 12 },
    { wch: 14 },
    { wch: 11 },
  ];
  XLSX.utils.book_append_sheet(wb, wsLedger, 'Leger_Semua_Mapel');

  // Sheet 2: Capaian Kompetensi Siswa (TP Tertinggi & Terendah per Mapel)
  const capHeaders = [
    'NIS',
    'Nama Peserta Didik',
    'Kode Mapel',
    'Mata Pelajaran',
    'Nilai Akhir',
    'KKTP',
    'Status',
    'TP Tertinggi',
    'TP Terendah',
    'Deskripsi Capaian Kompetensi',
  ];
  const capRows: (string | number)[][] = [];
  ledger.rows.forEach((r) => {
    ledger.subjectColumns.forEach((col) => {
      const sc = r.scoresBySubjectId[col.subject.id];
      if (!sc || sc.nilaiAkhir === null) return;
      capRows.push([
        r.nis || '-',
        r.namaLengkap,
        col.subject.kodeMapel,
        col.subject.namaMapel,
        sc.nilaiAkhir,
        sc.kktp,
        sc.status,
        sc.tpTertinggi ? `${sc.tpTertinggi.kodeTp} (${sc.tpTertinggi.nilai})` : '-',
        sc.tpTerendah ? `${sc.tpTerendah.kodeTp} (${sc.tpTerendah.nilai})` : '-',
        sc.capaianKompetensi || '-',
      ]);
    });
  });
  const wsCap = XLSX.utils.aoa_to_sheet([capHeaders, ...capRows]);
  wsCap['!cols'] = [
    { wch: 14 },
    { wch: 28 },
    { wch: 12 },
    { wch: 24 },
    { wch: 12 },
    { wch: 9 },
    { wch: 18 },
    { wch: 20 },
    { wch: 20 },
    { wch: 64 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCap, 'Capaian_TP_Per_Mapel');

  // Sheet 3: Ringkasan TP Tertinggi & Terendah Kelas per Mapel
  const ringkasHeaders = [
    'Kode Mapel',
    'Mata Pelajaran',
    'KKTP',
    'Rata-Rata Akhir',
    'TP Tertinggi Kelas',
    'Deskripsi TP Tertinggi',
    'TP Terendah Kelas',
    'Deskripsi TP Terendah',
  ];
  const ringkasRows = ledger.subjectColumns.map((col) => [
    col.subject.kodeMapel,
    col.subject.namaMapel,
    col.kktp,
    col.rataRataMapel ?? '-',
    col.classTpTertinggi
      ? `${col.classTpTertinggi.kodeTp} (${col.classTpTertinggi.rataNilai})`
      : '-',
    col.classTpTertinggi?.deskripsi || '-',
    col.classTpTerendah
      ? `${col.classTpTerendah.kodeTp} (${col.classTpTerendah.rataNilai})`
      : '-',
    col.classTpTerendah?.deskripsi || '-',
  ]);
  const wsRingkas = XLSX.utils.aoa_to_sheet([ringkasHeaders, ...ringkasRows]);
  wsRingkas['!cols'] = [
    { wch: 12 },
    { wch: 26 },
    { wch: 9 },
    { wch: 15 },
    { wch: 20 },
    { wch: 44 },
    { wch: 20 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRingkas, 'Ringkasan_TP_Mapel');

  // Optional detail sheet per subject with data
  const usedSheetNames = new Set<string>([
    'Leger_Semua_Mapel',
    'Capaian_TP_Per_Mapel',
    'Ringkasan_TP_Mapel',
  ]);
  perSubjectReports
    .filter((rep) => rep.subject && rep.hasAnyData)
    .forEach((rep) => {
      const base = `Mapel_${(rep.subject?.kodeMapel || 'MP').replace(/[^a-zA-Z0-9_]/g, '')}`.slice(
        0,
        28
      );
      let sheetName = base;
      let counter = 2;
      while (usedSheetNames.has(sheetName)) {
        sheetName = `${base.slice(0, 26)}_${counter++}`;
      }
      usedSheetNames.add(sheetName);

      const slmCols = rep.slmNumbers;
      const head = [
        'No',
        'NIS',
        'Nama Peserta Didik',
        ...slmCols.map((n) => `SLM LM ${n}`),
        'Rata SLM',
        'ASAS',
        'Nilai Akhir',
        'KKTP',
        'Status',
        'TP Tertinggi',
        'TP Terendah',
        'Capaian Kompetensi',
      ];
      const rows = rep.rows.map((r, idx) => [
        idx + 1,
        r.nis || '-',
        r.namaLengkap,
        ...slmCols.map((n) => r.slmScores[n]?.score ?? '-'),
        r.rataSlm ?? '-',
        r.asas.score ?? '-',
        r.nilaiAkhir ?? '-',
        r.kktp,
        r.status,
        r.tpTertinggi ? `${r.tpTertinggi.kodeTp} (${r.tpTertinggi.nilai})` : '-',
        r.tpTerendah ? `${r.tpTerendah.kodeTp} (${r.tpTerendah.nilai})` : '-',
        r.capaianKompetensi || '-',
      ]);
      const wsSub = XLSX.utils.aoa_to_sheet([head, ...rows]);
      wsSub['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 28 },
        ...slmCols.map(() => ({ wch: 10 })),
        { wch: 11 },
        { wch: 10 },
        { wch: 12 },
        { wch: 9 },
        { wch: 18 },
        { wch: 20 },
        { wch: 20 },
        { wch: 60 },
      ];
      XLSX.utils.book_append_sheet(wb, wsSub, sheetName);
    });

  const safeRombel = rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sem = schoolProfile?.semester || 'Gasal';
  XLSX.writeFile(wb, `Leger_Nilai_Akhir_SLM_ASAS_${safeRombel}_${sem}.xlsx`);
}

export function exportTpExtremesPerSubjectExcel(params: {
  schoolProfile: SchoolProfile | null;
  ledger: ClassFinalLedgerReport;
}): void {
  const { schoolProfile, ledger } = params;
  const wb = XLSX.utils.book_new();
  const rombelNama = ledger.rombel?.namaRombel || 'Kelas';

  // Sheet 1: Rekap TP Tertinggi & Terendah per Mata Pelajaran
  const metaRows: (string | number)[][] = [
    ['LAPORAN NILAI TP TERTINGGI & TP TERENDAH MASING-MASING MATA PELAJARAN — IAS'],
    ['Satuan Pendidikan', schoolProfile?.namaSekolah || 'Sekolah Dasar'],
    [
      'Tahun Pelajaran / Semester',
      `${schoolProfile?.tahunPelajaran || '-'} / ${schoolProfile?.semester || 'Gasal'}`,
    ],
    [
      'Kelas / Rombel',
      ledger.rombel
        ? `${ledger.rombel.namaRombel} (Kelas ${ledger.rombel.tingkat} / Fase ${ledger.rombel.fase})`
        : '-',
    ],
    [
      'Wali Kelas',
      ledger.rombel
        ? `${ledger.rombel.waliKelasNama || '-'}${ledger.rombel.waliKelasNbm ? ` (NBM. ${ledger.rombel.waliKelasNbm})` : ''}`
        : '-',
    ],
    ['Rumus Perhitungan', ledger.formulaLabel],
    [],
    [
      'No',
      'Kode Mapel',
      'Mata Pelajaran',
      'KKTP',
      'Jml TP Dinilai',
      'Rata-Rata Nilai Akhir',
      'Kode TP Tertinggi',
      'Nilai TP Tertinggi',
      'Deskripsi TP Tertinggi',
      'Kode TP Terendah',
      'Nilai TP Terendah',
      'Deskripsi TP Terendah',
      'Selisih TP',
      'Catatan TP Terendah',
    ],
  ];

  const rekapRows = ledger.subjectColumns.map((col, idx) => {
    const low = col.classTpTerendah;
    const note = !col.classTpTertinggi
      ? 'Belum ada data skor butir soal TP'
      : !low
        ? 'Baru 1 TP terukur'
        : low.rataNilai < col.kktp
          ? 'Di bawah KKTP (Prioritas Penguatan)'
          : 'Tercapai (≥ KKTP)';

    return [
      idx + 1,
      col.subject.kodeMapel,
      col.subject.namaMapel,
      col.kktp,
      col.totalTpDinilai,
      col.rataRataMapel ?? '-',
      col.classTpTertinggi?.kodeTp || '-',
      col.classTpTertinggi ? col.classTpTertinggi.rataNilai : '-',
      col.classTpTertinggi?.deskripsi || '-',
      low?.kodeTp || '-',
      low ? low.rataNilai : '-',
      low?.deskripsi || '-',
      col.selisihTp ?? '-',
      note,
    ];
  });

  const wsRekap = XLSX.utils.aoa_to_sheet([...metaRows, ...rekapRows]);
  wsRekap['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 26 },
    { wch: 8 },
    { wch: 13 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 44 },
    { wch: 16 },
    { wch: 16 },
    { wch: 44 },
    { wch: 12 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'TP_Tertinggi_Terendah_Mapel');

  // Sheet 2: Daftar Seluruh TP Terukur per Mapel
  const allTpHeaders = [
    'Kode Mapel',
    'Mata Pelajaran',
    'KKTP',
    'Kode TP',
    'Rata-Rata Nilai TP',
    'Jml Siswa',
    'Kategori',
    'Deskripsi Tujuan Pembelajaran',
  ];
  const allTpRows: (string | number)[][] = [];
  ledger.subjectColumns.forEach((col) => {
    col.classTpList.forEach((tp) => {
      const isMax = col.classTpTertinggi?.kodeTp === tp.kodeTp;
      const isMin = col.classTpTerendah?.kodeTp === tp.kodeTp;
      const kategori = isMax ? 'TP Tertinggi' : isMin ? 'TP Terendah' : 'TP Lainnya';
      allTpRows.push([
        col.subject.kodeMapel,
        col.subject.namaMapel,
        col.kktp,
        tp.kodeTp,
        tp.rataNilai,
        tp.jumlahSiswa,
        kategori,
        tp.deskripsi,
      ]);
    });
  });

  const wsAllTp = XLSX.utils.aoa_to_sheet([allTpHeaders, ...allTpRows]);
  wsAllTp['!cols'] = [
    { wch: 12 },
    { wch: 26 },
    { wch: 8 },
    { wch: 14 },
    { wch: 18 },
    { wch: 11 },
    { wch: 16 },
    { wch: 56 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAllTp, 'Rincian_Semua_TP');

  // Sheet 3: TP Tertinggi & Terendah Per Peserta Didik per Mapel
  const studentHeaders = [
    'NIS',
    'Nama Peserta Didik',
    'Kode Mapel',
    'Mata Pelajaran',
    'Nilai Akhir',
    'KKTP',
    'Kode TP Tertinggi',
    'Nilai TP Tertinggi',
    'Kode TP Terendah',
    'Nilai TP Terendah',
    'Selisih',
    'Deskripsi Capaian Kompetensi',
  ];
  const studentRows: (string | number)[][] = [];
  ledger.rows.forEach((r) => {
    ledger.subjectColumns.forEach((col) => {
      const sc = r.scoresBySubjectId[col.subject.id];
      if (!sc || (!sc.tpTertinggi && sc.nilaiAkhir === null)) return;
      const selisih =
        sc.tpTertinggi && sc.tpTerendah
          ? Math.round((sc.tpTertinggi.nilai - sc.tpTerendah.nilai) * 10) / 10
          : sc.tpTertinggi
            ? 0
            : '-';
      studentRows.push([
        r.nis || '-',
        r.namaLengkap,
        col.subject.kodeMapel,
        col.subject.namaMapel,
        sc.nilaiAkhir ?? '-',
        sc.kktp,
        sc.tpTertinggi?.kodeTp || '-',
        sc.tpTertinggi ? sc.tpTertinggi.nilai : '-',
        sc.tpTerendah?.kodeTp || '-',
        sc.tpTerendah ? sc.tpTerendah.nilai : '-',
        selisih,
        sc.capaianKompetensi || '-',
      ]);
    });
  });

  const wsStudent = XLSX.utils.aoa_to_sheet([studentHeaders, ...studentRows]);
  wsStudent['!cols'] = [
    { wch: 14 },
    { wch: 28 },
    { wch: 12 },
    { wch: 24 },
    { wch: 12 },
    { wch: 8 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 10 },
    { wch: 62 },
  ];
  XLSX.utils.book_append_sheet(wb, wsStudent, 'TP_Per_Siswa_Mapel');

  const safeRombel = rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sem = schoolProfile?.semester || 'Gasal';
  XLSX.writeFile(wb, `Laporan_TP_Tertinggi_Terendah_${safeRombel}_${sem}.xlsx`);
}

function buildRegulationSheet(): XLSX.WorkSheet {
  const rows: (string | number)[][] = [
    ['KAIDAH KETENTUAN PERATURAN & RUMUS BAKU ANALISIS KURIKULUM'],
    ['IAS (Integrated Assessment System) — Kurikulum Merdeka'],
    [],
    ['A. DASAR HUKUM & REFERENSI REGULASI'],
    ['No', 'Regulasi / Pedoman', 'Ruang Lingkup', 'Ringkasan Ketentuan'],
    ...CURRICULUM_REGULATION_REFERENCES.map((ref, idx) => [
      idx + 1,
      ref.kode,
      ref.judul,
      ref.ringkasan,
    ]),
    [],
    ['B. RUMUS BAKU PERHITUNGAN'],
    ['Indikator', 'Simbol', 'Rumus Matematis', 'Keterangan'],
    [
      'Pencapaian Target Kurikulum',
      'PTK (%)',
      '(Jumlah TP atau LM Terlaksana / Total TP atau LM Terprogram) × 100%',
      'Mengukur keterlaksanaan program pembelajaran (ATP/LM/TP) pada semester berjalan.',
    ],
    [
      'Daya Serap Klasikal (KKTP)',
      'DS KKTP (%)',
      '(Jumlah Siswa Mencapai ≥ KKTP / Jumlah Siswa Dinilai) × 100%',
      'Mengacu Permendikbudristek No. 21 Tahun 2022; ketuntasan klasikal ideal ≥ 85%.',
    ],
    [
      'Daya Serap Nilai (NR)',
      'NR',
      'Σ Nilai Akhir Siswa / Jumlah Siswa Dinilai',
      'Rata-rata nilai rapor kumulatif SLM + ASAS skala 0–100.',
    ],
    [
      'Taraf Serap Kurikulum (%)',
      'TSK (%)',
      '(PTK (%) × Daya Serap Acuan (%)) / 100',
      'Mengukur efektivitas penyerapan kurikulum secara menyeluruh terhadap target semester.',
    ],
    [
      'Taraf Serap Skala 10',
      'TSK (0–10)',
      'TSK (%) / 10',
      'Konversi standar mutu pendidikan skala 0,00 – 10,00 untuk pelaporan Dinas Pendidikan.',
    ],
    [],
    ['C. KRITERIA PREDIKAT & REKOMENDASI TINDAK LANJUT'],
    ['Rentang Taraf Serap', 'Predikat', 'Kategori', 'Rekomendasi Tindak Lanjut'],
    ...TARAF_SERAP_INTERVALS.map((item) => [
      item.rentang,
      item.predikat,
      item.kategori,
      item.tindakLanjut,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 24 }, { wch: 36 }, { wch: 40 }, { wch: 68 }];
  return ws;
}

export function exportRombelCurriculumTargetExcel(params: {
  schoolProfile: SchoolProfile | null;
  report: RombelCurriculumTargetReport;
}): void {
  const { schoolProfile, report } = params;
  const wb = XLSX.utils.book_new();
  const rombel = report.rombel;
  const rombelNama = rombel?.namaRombel || 'Rombel';
  const tp = schoolProfile?.tahunPelajaran || rombel?.tahunPelajaran || '2026/2027';

  // Sheet 1: Laporan PTK, Daya Serap & Taraf Serap Semua Mapel
  const headerMeta: (string | number)[][] = [
    ['LAPORAN ANALISIS PENCAPAIAN TARGET KURIKULUM, DAYA SERAP & TARAF SERAP KURIKULUM'],
    ['Satuan Pendidikan', schoolProfile?.namaSekolah || 'Sekolah Dasar'],
    ['NPSN / NSS', `${schoolProfile?.npsn || '-'} / ${schoolProfile?.nss || '-'}`],
    ['Tahun Pelajaran / Semester', `${tp} / ${report.semesterLabel}`],
    [
      'Kelas / Rombel',
      rombel ? `${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})` : '-',
    ],
    [
      'Wali Kelas',
      rombel?.waliKelasNama
        ? `${rombel.waliKelasNama}${rombel.waliKelasNbm ? ` (NBM. ${rombel.waliKelasNbm})` : ''}`
        : '-',
    ],
    ['Basis Target Kurikulum', report.targetBasisLabel],
    ['Basis Daya Serap Acuan', report.dayaSerapBasisLabel],
    ['Rumus Baku', report.formulaLabel],
    [],
  ];

  const tableHead = [
    'No',
    'Kode Mapel',
    'Mata Pelajaran',
    'Guru Mata Pelajaran',
    'KKTP',
    'Target (Terprogram)',
    'Terlaksana',
    'Target Kurikulum (PTK %)',
    'Siswa Dinilai',
    'Siswa Tuntas',
    'Rata Nilai Kelas (NR)',
    'Ketuntasan KKTP (%)',
    'Daya Serap Acuan (%)',
    'Taraf Serap (%)',
    'Taraf Serap (Skala 10)',
    'Predikat',
    'Kategori',
    'Status Klasikal (≥85%)',
    'Rekomendasi Tindak Lanjut',
  ];

  const tableBody = report.rows.map((r, idx) => [
    idx + 1,
    r.subject.kodeMapel,
    r.subject.namaMapel,
    r.guruMapelNama,
    r.kktp,
    r.targetBasisCount,
    r.terlaksanaBasisCount,
    r.ptkPersen,
    r.siswaDinilai,
    r.siswaTuntas,
    r.siswaDinilai > 0 ? r.nilaiRataKelas : '-',
    r.siswaDinilai > 0 ? r.ketuntasanKktpPersen : '-',
    r.siswaDinilai > 0 ? r.dayaSerapAcuanPersen : '-',
    r.siswaDinilai > 0 ? r.tarafSerapPersen : '-',
    r.siswaDinilai > 0 ? r.tarafSerapSkala10 : '-',
    r.predikat,
    r.kategori,
    r.siswaDinilai > 0 ? (r.tuntasKlasikal ? 'Tuntas Klasikal' : 'Perlu Remedial Klasikal') : '-',
    r.rekomendasi,
  ]);

  const { summary } = report;
  const totalRow: (string | number)[] = [
    '',
    '',
    'RATA-RATA / TOTAL ROMBEL',
    '',
    '',
    summary.totalTargetBasis,
    summary.totalTerlaksanaBasis,
    summary.rataPtkPersen,
    '',
    '',
    summary.rataNilaiKelas,
    summary.rataKetuntasanKktpPersen,
    summary.rataDayaSerapAcuanPersen,
    summary.rataTarafSerapPersen,
    summary.rataTarafSerapSkala10,
    summary.predikatKeseluruhan,
    summary.kategoriKeseluruhan,
    `${summary.mapelTuntasKlasikal}/${summary.mapelDenganData} Mapel Tuntas`,
    `Distribusi Predikat: A=${summary.distribusiPredikat.A}, B=${summary.distribusiPredikat.B}, C=${summary.distribusiPredikat.C}, D=${summary.distribusiPredikat.D}`,
  ];

  const signRows: (string | number)[][] = [
    [],
    ['Mengetahui,', '', '', '', 'Diperiksa Oleh,', '', '', '', schoolProfile?.tempatTanggalRapor || ''],
    ['Kepala Sekolah', '', '', '', 'Manajer Kurikulum', '', '', '', 'Wali Kelas'],
    [],
    [],
    [
      schoolProfile?.kepalaSekolah || '........................',
      '',
      '',
      '',
      schoolProfile?.manajerKurikulum || '........................',
      '',
      '',
      '',
      rombel?.waliKelasNama || '........................',
    ],
    [
      `NBM. ${schoolProfile?.nbmKepalaSekolah || '-'}`,
      '',
      '',
      '',
      `NBM. ${schoolProfile?.nbmManajerKurikulum || '-'}`,
      '',
      '',
      '',
      `NBM. ${rombel?.waliKelasNbm || '-'}`,
    ],
  ];

  const wsMain = XLSX.utils.aoa_to_sheet([
    ...headerMeta,
    tableHead,
    ...tableBody,
    totalRow,
    ...signRows,
  ]);
  wsMain['!cols'] = [
    { wch: 5 },
    { wch: 11 },
    { wch: 30 },
    { wch: 24 },
    { wch: 7 },
    { wch: 16 },
    { wch: 12 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 9 },
    { wch: 14 },
    { wch: 22 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMain, 'Laporan_PTK_DS_TSK');

  // Sheet 2: Rincian Audit Keterlaksanaan LM & TP per Mapel
  const auditHead = [
    'No',
    'Mata Pelajaran',
    'Status Pemetaan',
    'LM Terlaksana / Target',
    'TP Terlaksana / Target',
    'PTK (%)',
    'SLM Terinput',
    'ASAS',
    'TP Belum Terlaksana / Terukur',
    'Catatan Audit Kurikulum',
  ];
  const auditBody = report.rows.map((r, idx) => [
    idx + 1,
    `${r.subject.namaMapel} (${r.subject.kodeMapel})`,
    r.hasMapping ? 'Sudah Dipetakan' : 'Belum Dipetakan',
    `${r.terlaksanaLmCount} / ${r.targetLmCount}`,
    `${r.terlaksanaTpCount} / ${r.targetTpCount}`,
    r.ptkPersen,
    r.slmCount,
    r.hasAsas ? 'Ada' : 'Belum',
    r.tpBelumTerlaksana.length > 0 ? r.tpBelumTerlaksana.join('; ') : '-',
    r.catatanAudit,
  ]);
  const wsAudit = XLSX.utils.aoa_to_sheet([auditHead, ...auditBody]);
  wsAudit['!cols'] = [
    { wch: 5 },
    { wch: 32 },
    { wch: 18 },
    { wch: 20 },
    { wch: 20 },
    { wch: 10 },
    { wch: 12 },
    { wch: 8 },
    { wch: 48 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAudit, 'Rincian_Target_LM_TP');

  // Sheet 3: Kaidah Regulasi & Rumus
  XLSX.utils.book_append_sheet(wb, buildRegulationSheet(), 'Kaidah_Regulasi_Rumus');

  const safeRombel = rombelNama.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sem = schoolProfile?.semester || 'Gasal';
  XLSX.writeFile(wb, `Laporan_Target_DayaSerap_TarafSerap_${safeRombel}_${sem}.xlsx`);
}

export function exportSchoolCurriculumTargetExcel(params: {
  schoolProfile: SchoolProfile | null;
  report: SchoolCurriculumTargetReport;
}): void {
  const { schoolProfile, report } = params;
  const wb = XLSX.utils.book_new();
  const tp = schoolProfile?.tahunPelajaran || '2026/2027';

  // Sheet 1: Rekap Seluruh Sekolah per Mapel
  const meta: (string | number)[][] = [
    ['REKAPITULASI PENCAPAIAN TARGET KURIKULUM, DAYA SERAP & TARAF SERAP TINGKAT SEKOLAH'],
    ['Satuan Pendidikan', schoolProfile?.namaSekolah || 'Sekolah Dasar'],
    ['Tahun Pelajaran / Periode', `${tp} / ${report.semesterLabel}`],
    ['Basis Target Kurikulum', report.targetBasisLabel],
    ['Basis Daya Serap Acuan', report.dayaSerapBasisLabel],
    [],
  ];

  const head = [
    'No',
    'Kode Mapel',
    'Mata Pelajaran',
    'Rombel Terisi / Aktif',
    'Total Target',
    'Total Terlaksana',
    'Rata PTK (%)',
    'Rata Nilai (NR)',
    'Rata Tuntas KKTP (%)',
    'Rata Daya Serap (%)',
    'Rata Taraf Serap (%)',
    'Taraf Serap (Skala 10)',
    'Predikat',
    'Kategori',
    'Rekomendasi Tindak Lanjut',
  ];

  const body = report.subjectRows.map((s, idx) => [
    idx + 1,
    s.subject.kodeMapel,
    s.subject.namaMapel,
    `${s.jumlahRombelTerisi} / ${s.jumlahRombelAktif}`,
    s.totalTargetBasis,
    s.totalTerlaksanaBasis,
    s.rataPtkPersen,
    s.jumlahRombelTerisi > 0 ? s.rataNilaiKelas : '-',
    s.jumlahRombelTerisi > 0 ? s.rataKetuntasanKktpPersen : '-',
    s.jumlahRombelTerisi > 0 ? s.rataDayaSerapAcuanPersen : '-',
    s.jumlahRombelTerisi > 0 ? s.rataTarafSerapPersen : '-',
    s.jumlahRombelTerisi > 0 ? s.rataTarafSerapSkala10 : '-',
    s.predikat,
    s.kategori,
    s.rekomendasi,
  ]);

  const { summary } = report;
  const totalRow: (string | number)[] = [
    '',
    '',
    'RATA-RATA SATUAN PENDIDIKAN',
    `${summary.mapelTerukur}/${summary.totalMapel} Mapel`,
    '',
    '',
    summary.rataPtkSekolah,
    summary.rataNilaiSekolah,
    summary.rataKetuntasanSekolah,
    summary.rataDayaSerapSekolah,
    summary.rataTarafSerapSekolah,
    summary.rataTarafSerapSkala10,
    summary.predikatSekolah,
    summary.kategoriSekolah,
    `A=${summary.distribusiPredikat.A}, B=${summary.distribusiPredikat.B}, C=${summary.distribusiPredikat.C}, D=${summary.distribusiPredikat.D}`,
  ];

  const wsSchool = XLSX.utils.aoa_to_sheet([...meta, head, ...body, totalRow]);
  wsSchool['!cols'] = [
    { wch: 5 },
    { wch: 11 },
    { wch: 30 },
    { wch: 18 },
    { wch: 12 },
    { wch: 14 },
    { wch: 13 },
    { wch: 14 },
    { wch: 17 },
    { wch: 17 },
    { wch: 17 },
    { wch: 17 },
    { wch: 9 },
    { wch: 14 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSchool, 'Rekap_Sekolah_Semua_Mapel');

  // Sheet 2: Matriks Taraf Serap Mapel x Rombel
  const matrixHead = [
    'No',
    'Mata Pelajaran',
    ...report.rombels.map((r) => `${r.namaRombel} (TSK %)`),
    'Rata Sekolah (%)',
    'Predikat',
  ];
  const matrixBody = report.subjectRows.map((s, idx) => [
    idx + 1,
    `${s.subject.namaMapel} (${s.subject.kodeMapel})`,
    ...report.rombels.map((r) => {
      const cell = s.byRombel[r.id];
      return cell && cell.hasAnyData ? `${cell.tarafSerapPersen}% (${cell.predikat})` : '-';
    }),
    s.jumlahRombelTerisi > 0 ? s.rataTarafSerapPersen : '-',
    s.predikat,
  ]);
  const wsMatrix = XLSX.utils.aoa_to_sheet([matrixHead, ...matrixBody]);
  wsMatrix['!cols'] = [
    { wch: 5 },
    { wch: 32 },
    ...report.rombels.map(() => ({ wch: 18 })),
    { wch: 16 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Matriks_TSK_Per_Rombel');

  // Sheet 3: Kaidah Regulasi & Rumus
  XLSX.utils.book_append_sheet(wb, buildRegulationSheet(), 'Kaidah_Regulasi_Rumus');

  const sem = schoolProfile?.semester || 'Gasal';
  XLSX.writeFile(wb, `Rekap_Target_DayaSerap_TarafSerap_Sekolah_${sem}.xlsx`);
}

export function exportStudentTpScoresExcel(params: {
  schoolProfile: SchoolProfile | null;
  report: SubjectFinalGradeReport;
  guruMapel?: { nama: string; nbm: string };
}): void {
  const { schoolProfile, report, guruMapel } = params;
  const wb = XLSX.utils.book_new();
  const rombel = report.rombel;
  const subject = report.subject;
  const kktp = report.kktp || 75;
  const tpList = report.summary.classTpList;
  const tpYear = schoolProfile?.tahunPelajaran || rombel?.tahunPelajaran || '2026/2027';
  const sem = schoolProfile?.semester || rombel?.semester || 'Gasal';

  // Sheet 1: Matriks Nilai Tiap TP Siswa
  const meta: (string | number)[][] = [
    ['LAPORAN CAPAIAN NILAI TIAP TUJUAN PEMBELAJARAN (TP) PESERTA DIDIK'],
    ['Satuan Pendidikan', schoolProfile?.namaSekolah || 'Sekolah Dasar'],
    [
      'Rombel / Kelas',
      rombel ? `${rombel.namaRombel} (Kelas ${rombel.tingkat} / Fase ${rombel.fase})` : '-',
    ],
    ['Mata Pelajaran', subject ? `[${subject.kodeMapel}] ${subject.namaMapel}` : '-'],
    ['KKTP', kktp],
    ['Guru Mata Pelajaran', guruMapel?.nama || '-'],
    ['Tahun Pelajaran / Semester', `${tpYear} / ${sem}`],
    [],
  ];

  const matrixHead = [
    'No',
    'NIS',
    'Nama Peserta Didik',
    ...tpList.map((tp) => tp.kodeTp),
    'Rata-Rata TP',
    'TP Tuntas',
    'TP Tertinggi',
    'TP Terendah',
    'Nilai Akhir',
    'Status KKTP',
  ];

  const matrixBody: (string | number)[][] = report.rows.map((r, idx) => {
    const byCode = new Map(r.tpScores.map((t) => [t.kodeTp, t]));
    const tpCount = r.tpScores.length;
    const rataTp =
      tpCount > 0
        ? Math.round((r.tpScores.reduce((acc, t) => acc + t.nilai, 0) / tpCount) * 10) / 10
        : '-';
    const tuntasTp = r.tpScores.filter((t) => t.nilai >= kktp).length;

    return [
      idx + 1,
      r.nis || '-',
      r.namaLengkap,
      ...tpList.map((tp) => {
        const found = byCode.get(tp.kodeTp);
        return found ? found.nilai : '-';
      }),
      rataTp,
      tpCount > 0 ? `${tuntasTp}/${tpCount}` : '-',
      r.tpTertinggi ? `${r.tpTertinggi.kodeTp} (${r.tpTertinggi.nilai})` : '-',
      r.tpTerendah ? `${r.tpTerendah.kodeTp} (${r.tpTerendah.nilai})` : '-',
      r.nilaiAkhir !== null ? r.nilaiAkhir : '-',
      r.status,
    ];
  });

  if (tpList.length > 0) {
    matrixBody.push([
      '',
      '',
      'RATA-RATA KELAS PER TP',
      ...tpList.map((tp) => tp.rataNilai),
      '',
      '',
      report.summary.classTpTertinggi
        ? `${report.summary.classTpTertinggi.kodeTp} (${report.summary.classTpTertinggi.rataNilai})`
        : '-',
      report.summary.classTpTerendah
        ? `${report.summary.classTpTerendah.kodeTp} (${report.summary.classTpTerendah.rataNilai})`
        : '-',
      report.summary.siswaDinilai > 0 ? report.summary.rataRataKelas : '-',
      `${report.summary.persenKetuntasan}% Tuntas`,
    ]);
  }

  const wsMatrix = XLSX.utils.aoa_to_sheet([...meta, matrixHead, ...matrixBody]);
  wsMatrix['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 30 },
    ...tpList.map(() => ({ wch: 11 })),
    { wch: 13 },
    { wch: 11 },
    { wch: 16 },
    { wch: 16 },
    { wch: 12 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Matriks_Nilai_TP_Siswa');

  // Sheet 2: Rekap & Deskripsi Tiap TP
  const descHead = [
    'No',
    'Kode TP',
    'Lingkup Materi',
    'Deskripsi Tujuan Pembelajaran',
    'Jumlah Siswa',
    'Rata-Rata Kelas',
    'Tertinggi',
    'Terendah',
    'Siswa Tuntas',
    'Belum Tuntas',
    '% Ketuntasan',
    'Keterangan',
  ];
  const descBody = tpList.map((tp, idx) => [
    idx + 1,
    tp.kodeTp,
    `LM ${tp.lmNumber}`,
    tp.deskripsi,
    tp.jumlahSiswa,
    tp.rataNilai,
    tp.nilaiTertinggi,
    tp.nilaiTerendah,
    tp.tuntasCount,
    tp.belumTuntasCount,
    tp.persenTuntas,
    tp.rataNilai >= kktp ? 'Memenuhi KKTP' : 'Perlu Penguatan',
  ]);
  const wsDesc = XLSX.utils.aoa_to_sheet([descHead, ...descBody]);
  wsDesc['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 14 },
    { wch: 54 },
    { wch: 13 },
    { wch: 15 },
    { wch: 11 },
    { wch: 11 },
    { wch: 13 },
    { wch: 13 },
    { wch: 14 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDesc, 'Rekap_Deskripsi_TP');

  const safeRombel = (rombel?.namaRombel || 'Kelas').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeSubj = (subject?.kodeMapel || 'Mapel').replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `Laporan_Capaian_Nilai_TP_${safeRombel}_${safeSubj}_${sem}.xlsx`);
}




