import type { ActiveTab, UserRole } from '../types/siakad';

export type AccessLevel = 'penuh' | 'lihat' | 'terbatas' | 'tidak';

export type WriteDomain =
  | 'school_profile'
  | 'signature_settings'
  | 'spreadsheet_meta'
  | 'rombel'
  | 'subject_kktp'
  | 'student'
  | 'competency_mapping'
  | 'item_assessment'
  | 'grade_processing'
  | 'assessment';

export interface RoleCapability {
  id: string;
  label: string;
  level: AccessLevel;
  note: string;
}

export interface RoleDefinition {
  role: UserRole;
  label: string;
  shortLabel: string;
  tagline: string;
  scopeSummary: string;
  allowedTabs: ActiveTab[];
  readOnlyTabs: ActiveTab[];
  writableDomains: WriteDomain[];
  capabilities: RoleCapability[];
}

export const ALL_USER_ROLES: UserRole[] = [
  'admin',
  'kepsek',
  'kurikulum',
  'wali_kelas',
  'guru',
];

export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  admin: {
    role: 'admin',
    label: 'Admin / Operator',
    shortLabel: 'Admin',
    tagline: 'Kendali penuh master data sekolah, penilaian, ekspor, dan manajemen akun.',
    scopeSummary: 'Seluruh 16 modul aktif · Akses baca & tulis penuh',
    allowedTabs: [
      'dashboard',
      'profil',
      'ttd_cap',
      'rombel',
      'mapel_kktp',
      'siswa',
      'pemetaan_kompetensi',
      'input_butir_soal',
      'analisis_butir',
      'remedial_pengayaan',
      'laporan_nilai_akhir',
      'target_daya_serap',
      'spreadsheet',
      'laporan_pdf',
      'pengguna',
      'petunjuk',
    ],
    readOnlyTabs: [],
    writableDomains: [
      'school_profile',
      'signature_settings',
      'spreadsheet_meta',
      'rombel',
      'subject_kktp',
      'student',
      'competency_mapping',
      'item_assessment',
      'grade_processing',
      'assessment',
    ],
    capabilities: [
      { id: 'master', label: 'Profil Sekolah, TTD & Cap, Rombel & Biodata Siswa', level: 'penuh', note: 'Kelola penuh' },
      { id: 'kktp', label: 'Pengelolaan Mapel & Matriks KKTP (1–6)', level: 'penuh', note: 'Kelola penuh' },
      { id: 'atp', label: 'Pemetaan ATP / LM & TP (SLM & ASAS)', level: 'penuh', note: 'Kelola penuh' },
      { id: 'input', label: 'Input Butir Soal, Remedial & Nilai Jadi', level: 'penuh', note: 'Kelola penuh' },
      { id: 'supervisi', label: 'Supervisi Mutu, Analisis Daya Serap & Target Kurikulum', level: 'penuh', note: 'Pantau & ekspor' },
      { id: 'pengesahan', label: 'Laporan Nilai Akhir & Pengesahan Cetak PDF (F4/A4)', level: 'penuh', note: 'Lihat & cetak' },
      { id: 'sync', label: 'Sinkronisasi Data (Google Sheets & Excel)', level: 'penuh', note: 'Sinkronisasi 2 arah' },
      { id: 'pengguna', label: 'Manajemen Pengguna & Hak Akses', level: 'penuh', note: 'Kelola akun' },
    ],
  },
  kepsek: {
    role: 'kepsek',
    label: 'Kepala Sekolah',
    shortLabel: 'Kepala Sekolah',
    tagline: 'Supervisi mutu pembelajaran, capaian target kurikulum, dan pengesahan laporan.',
    scopeSummary: '6 modul supervisi & pengesahan · Khusus monitoring & cetak resmi',
    allowedTabs: [
      'dashboard',
      'analisis_butir',
      'laporan_nilai_akhir',
      'target_daya_serap',
      'laporan_pdf',
      'petunjuk',
    ],
    readOnlyTabs: ['dashboard', 'analisis_butir', 'laporan_nilai_akhir', 'target_daya_serap'],
    writableDomains: [],
    capabilities: [
      { id: 'master', label: 'Profil Sekolah, Rombel & Biodata Siswa', level: 'tidak', note: 'Dikelola Admin & Wali Kelas' },
      { id: 'kktp', label: 'Pengelolaan Mapel & Matriks KKTP (1–6)', level: 'tidak', note: 'Dikelola Manajer Kurikulum' },
      { id: 'atp', label: 'Pemetaan ATP / LM & TP (SLM & ASAS)', level: 'tidak', note: 'Dikelola Kurikulum & Guru' },
      { id: 'input', label: 'Input Butir Soal, Remedial & Nilai Jadi', level: 'tidak', note: 'Tugas Guru Mapel & Wali Kelas' },
      { id: 'supervisi', label: 'Supervisi Mutu, Analisis Daya Serap & Target Kurikulum', level: 'lihat', note: 'Dashboard, Analisis Butir & PTK/TSK' },
      { id: 'pengesahan', label: 'Laporan Nilai Akhir & Pengesahan Cetak PDF (F4/A4)', level: 'penuh', note: 'Tinjau, ekspor & sahkan laporan' },
      { id: 'sync', label: 'Sinkronisasi Data (Google Sheets & Excel)', level: 'tidak', note: 'Dikelola Manajer Kurikulum' },
      { id: 'pengguna', label: 'Manajemen Pengguna & Hak Akses', level: 'tidak', note: 'Dikelola Admin / Operator' },
    ],
  },
  kurikulum: {
    role: 'kurikulum',
    label: 'Manajer Kurikulum',
    shortLabel: 'Kurikulum',
    tagline: 'Pengelolaan KKTP, pemetaan ATP/LM/TP, analisis daya serap, dan sinkronisasi data.',
    scopeSummary: '7 modul kurikulum · KKTP, ATP/LM/TP, Daya Serap & Sinkronisasi',
    allowedTabs: [
      'dashboard',
      'mapel_kktp',
      'pemetaan_kompetensi',
      'analisis_butir',
      'target_daya_serap',
      'spreadsheet',
      'petunjuk',
    ],
    readOnlyTabs: [],
    writableDomains: ['subject_kktp', 'competency_mapping', 'spreadsheet_meta'],
    capabilities: [
      { id: 'master', label: 'Profil Sekolah, Rombel & Biodata Siswa', level: 'tidak', note: 'Dikelola Admin & Wali Kelas' },
      { id: 'kktp', label: 'Pengelolaan Mapel & Matriks KKTP (1–6)', level: 'penuh', note: 'Atur mapel, KKTP & guru mapel' },
      { id: 'atp', label: 'Pemetaan ATP / LM & TP (SLM & ASAS)', level: 'penuh', note: 'Susun & kelola LM/TP semester' },
      { id: 'input', label: 'Input Butir Soal, Remedial & Nilai Jadi', level: 'tidak', note: 'Tugas Guru Mapel & Wali Kelas' },
      { id: 'supervisi', label: 'Supervisi Mutu, Analisis Daya Serap & Target Kurikulum', level: 'penuh', note: 'Analisis Butir, Daya Serap & PTK/TSK' },
      { id: 'pengesahan', label: 'Laporan Nilai Akhir & Pengesahan Cetak PDF (F4/A4)', level: 'tidak', note: 'Wewenang Kepala Sekolah & Wali' },
      { id: 'sync', label: 'Sinkronisasi Data (Google Sheets & Excel)', level: 'penuh', note: 'Sinkronisasi 2 arah & ekspor' },
      { id: 'pengguna', label: 'Manajemen Pengguna & Hak Akses', level: 'tidak', note: 'Dikelola Admin / Operator' },
    ],
  },
  wali_kelas: {
    role: 'wali_kelas',
    label: 'Wali Kelas',
    shortLabel: 'Wali Kelas',
    tagline: 'Pendataan siswa rombel binaan, pengolahan penilaian, dan leger nilai akhir kelas.',
    scopeSummary: '10 modul kelas & penilaian · Fokus rombel binaan',
    allowedTabs: [
      'dashboard',
      'siswa',
      'pemetaan_kompetensi',
      'input_butir_soal',
      'analisis_butir',
      'remedial_pengayaan',
      'laporan_nilai_akhir',
      'target_daya_serap',
      'laporan_pdf',
      'petunjuk',
    ],
    readOnlyTabs: [],
    writableDomains: [
      'student',
      'competency_mapping',
      'item_assessment',
      'grade_processing',
      'assessment',
    ],
    capabilities: [
      { id: 'master', label: 'Profil Sekolah, Rombel & Biodata Siswa', level: 'terbatas', note: 'Biodata siswa rombel binaan' },
      { id: 'kktp', label: 'Pengelolaan Mapel & Matriks KKTP (1–6)', level: 'tidak', note: 'Dikelola Manajer Kurikulum' },
      { id: 'atp', label: 'Pemetaan ATP / LM & TP (SLM & ASAS)', level: 'penuh', note: 'Kelola LM/TP kelas binaan' },
      { id: 'input', label: 'Input Butir Soal, Remedial & Nilai Jadi', level: 'penuh', note: 'Input & olah nilai siswa' },
      { id: 'supervisi', label: 'Supervisi Mutu, Analisis Daya Serap & Target Kurikulum', level: 'lihat', note: 'Analisis rombel binaan' },
      { id: 'pengesahan', label: 'Laporan Nilai Akhir & Pengesahan Cetak PDF (F4/A4)', level: 'penuh', note: 'Leger & cetak laporan kelas' },
      { id: 'sync', label: 'Sinkronisasi Data (Google Sheets & Excel)', level: 'tidak', note: 'Dikelola Manajer Kurikulum' },
      { id: 'pengguna', label: 'Manajemen Pengguna & Hak Akses', level: 'tidak', note: 'Dikelola Admin / Operator' },
    ],
  },
  guru: {
    role: 'guru',
    label: 'Guru Mapel',
    shortLabel: 'Guru Mapel',
    tagline: 'Pemetaan SLM/ASAS, input nilai butir soal, analisis daya serap, dan nilai akhir mapel.',
    scopeSummary: '9 modul asesmen & pelaporan mata pelajaran',
    allowedTabs: [
      'dashboard',
      'pemetaan_kompetensi',
      'input_butir_soal',
      'analisis_butir',
      'remedial_pengayaan',
      'laporan_nilai_akhir',
      'target_daya_serap',
      'laporan_pdf',
      'petunjuk',
    ],
    readOnlyTabs: [],
    writableDomains: [
      'competency_mapping',
      'item_assessment',
      'grade_processing',
      'assessment',
    ],
    capabilities: [
      { id: 'master', label: 'Profil Sekolah, Rombel & Biodata Siswa', level: 'tidak', note: 'Dikelola Admin & Wali Kelas' },
      { id: 'kktp', label: 'Pengelolaan Mapel & Matriks KKTP (1–6)', level: 'tidak', note: 'Dikelola Manajer Kurikulum' },
      { id: 'atp', label: 'Pemetaan ATP / LM & TP (SLM & ASAS)', level: 'penuh', note: 'Mapel yang diampu' },
      { id: 'input', label: 'Input Butir Soal, Remedial & Nilai Jadi', level: 'penuh', note: 'Mapel yang diampu' },
      { id: 'supervisi', label: 'Supervisi Mutu, Analisis Daya Serap & Target Kurikulum', level: 'terbatas', note: 'Analisis mapel diampu' },
      { id: 'pengesahan', label: 'Laporan Nilai Akhir & Pengesahan Cetak PDF (F4/A4)', level: 'terbatas', note: 'Laporan & tanda tangan guru mapel' },
      { id: 'sync', label: 'Sinkronisasi Data (Google Sheets & Excel)', level: 'tidak', note: 'Dikelola Manajer Kurikulum' },
      { id: 'pengguna', label: 'Manajemen Pengguna & Hak Akses', level: 'tidak', note: 'Dikelola Admin / Operator' },
    ],
  },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: ROLE_DEFINITIONS.admin.label,
  kepsek: ROLE_DEFINITIONS.kepsek.label,
  kurikulum: ROLE_DEFINITIONS.kurikulum.label,
  wali_kelas: ROLE_DEFINITIONS.wali_kelas.label,
  guru: ROLE_DEFINITIONS.guru.label,
};

export function canAccessTab(role: UserRole, tab: ActiveTab): boolean {
  return ROLE_DEFINITIONS[role].allowedTabs.includes(tab);
}

export function isTabReadOnlyForRole(role: UserRole, tab: ActiveTab): boolean {
  return ROLE_DEFINITIONS[role].readOnlyTabs.includes(tab);
}

export function canWriteDomain(role: UserRole, domain: WriteDomain): boolean {
  return ROLE_DEFINITIONS[role].writableDomains.includes(domain);
}

export function getDefaultTabForRole(role: UserRole): ActiveTab {
  return ROLE_DEFINITIONS[role].allowedTabs[0] || 'dashboard';
}
