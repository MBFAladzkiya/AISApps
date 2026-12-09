import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'kepsek' | 'kurikulum' | 'wali_kelas' | 'guru';
export type UserStatus = 'aktif' | 'nonaktif';
export type SemesterType = 'Gasal' | 'Genap';
export type FaseType = 'A' | 'B' | 'C';
export type SubjectGroup = 'Wajib' | 'Muatan Lokal' | 'Ciri Khusus';
export type GenderType = 'L' | 'P';
export type StudentStatus = 'Aktif' | 'Mutasi' | 'Lulus';
export type KetercapaianStatus = 'Tercapai' | 'Perlu Bimbingan' | 'Belum Tercapai';
export type PaperSize = 'F4' | 'A4';
export type PaperOrientation = 'portrait' | 'landscape';

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  nbm: string;
  jabatan: string;
  role: UserRole;
  status: UserStatus;
  assignedRombelIds: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SchoolProfile {
  id: string;
  namaSekolah: string;
  npsn: string;
  nss: string;
  alamatLengkap: string;
  kelurahan: string;
  kecamatan: string;
  kabupatenKota: string;
  provinsi: string;
  kodePos: string;
  telepon: string;
  emailSekolah: string;
  website: string;
  kepalaSekolah: string;
  nbmKepalaSekolah: string;
  manajerKurikulum: string;
  nbmManajerKurikulum: string;
  tahunPelajaran: string;
  semester: SemesterType;
  tempatTanggalRapor: string;
  logoUrl?: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
  lastSyncedAt: string;
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Rombel {
  id: string;
  namaRombel: string;
  tingkat: number; // 1..6
  fase: FaseType;
  waliKelasNama: string;
  waliKelasNbm: string;
  waliKelasUid: string;
  kapasitas: number;
  ruang: string;
  tahunPelajaran: string;
  semester: SemesterType;
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface KktpPerJenjang {
  k1: number;
  k2: number;
  k3: number;
  k4: number;
  k5: number;
  k6: number;
}

export interface AktifPerJenjang {
  k1: boolean;
  k2: boolean;
  k3: boolean;
  k4: boolean;
  k5: boolean;
  k6: boolean;
}

export interface GuruMapelInfo {
  nama: string;
  nbm: string;
}

export interface Subject {
  id: string;
  kodeMapel: string;
  namaMapel: string;
  kelompok: SubjectGroup;
  urutan: number;
  kktpPerJenjang: KktpPerJenjang;
  aktifPerJenjang: AktifPerJenjang;
  guruMapelNama?: string;
  guruMapelNbm?: string;
  guruMapelPerRombel?: Record<string, GuruMapelInfo>;
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string;
  namaLengkap: string;
  jenisKelamin: GenderType;
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  pendidikanSebelumnya: string;
  alamatSiswa: string;
  rombelId: string;
  rombelNama: string;
  tingkat: number; // 1..6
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
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Assessment {
  id: string;
  studentId: string;
  rombelId: string;
  subjectId: string;
  tingkat: number;
  tahunPelajaran: string;
  semester: SemesterType;
  tp1: number;
  tp2: number;
  tp3: number;
  tp4: number;
  sts: number;
  sas: number;
  nilaiAkhir: number;
  kktpAcuan: number;
  statusKetercapaian: KetercapaianStatus;
  catatanCapaian: string;
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface TujuanPembelajaranItem {
  tpNumber: number; // 1..12
  kodeTp: string; // e.g. LM1.TP1
  deskripsi: string;
  includedInAsas: boolean;
}

export interface LingkupMateriItem {
  lmNumber: number; // 1..10
  judulLm: string;
  aktif: boolean;
  includedInAsas: boolean;
  tujuanPembelajaran: TujuanPembelajaranItem[]; // max 12 items (TP 1..TP 12)
}

export interface CompetencyMapping {
  id: string;
  rombelId: string;
  rombelNama: string;
  tingkat: number; // 1..6
  subjectId: string;
  tahunPelajaran: string;
  semester: SemesterType;
  lingkupMateriList: LingkupMateriItem[]; // max 10 items (LM 1..LM 10)
  asasCatatan: string;
  asasSyncedAt: string;
  guruMapelNama?: string;
  guruMapelNbm?: string;
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export type ItemAssessmentMode = 'SLM' | 'ASAS';

export type QuestionType =
  | 'Pilihan ganda sederhana'
  | 'Pilihan ganda kategori'
  | 'Pilihan ganda kompleks'
  | 'Esay'
  | 'Uraian';

export interface QuestionTypeCounts {
  pgSederhana: number;
  pgKategori: number;
  mamc: number;
  esay: number;
  uraian: number;
}

export function normalizeQuestionType(raw: unknown): QuestionType {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'pilihan ganda sederhana' || s === 'pilihan ganda') return 'Pilihan ganda sederhana';
  if (s === 'pilihan ganda kategori' || s === 'menjodohkan') return 'Pilihan ganda kategori';
  if (
    s === 'pilihan ganda kompleks' ||
    s === 'pg kompleks' ||
    s === 'mcmv' ||
    s === 'mamc' ||
    s === 'benar/salah' ||
    s === 'benar salah'
  ) {
    return 'Pilihan ganda kompleks';
  }
  if (s === 'esay' || s === 'esai') return 'Esay';
  if (s === 'uraian') return 'Uraian';
  return 'Pilihan ganda sederhana';
}

export function normalizeQuestionTypeCounts(
  raw: Record<string, unknown> | QuestionTypeCounts | null | undefined
): QuestionTypeCounts {
  const rec = (raw || {}) as Record<string, unknown>;
  const clamp = (val: unknown) => Math.max(0, Math.min(60, Math.round(Number(val) || 0)));
  return {
    pgSederhana: clamp(rec.pgSederhana ?? rec.pg),
    pgKategori: clamp(rec.pgKategori ?? rec.menjodohkan),
    mamc: clamp(rec.mamc ?? rec.mcmv ?? rec.benarSalah),
    esay: clamp(rec.esay ?? rec.esai),
    uraian: clamp(rec.uraian),
  };
}

export interface QuestionItem {
  no: number; // 1..100
  jenis: QuestionType;
  kodeTp: string; // e.g. LM1.TP1
  lmNumber: number; // 1..10
  tpNumber: number; // 1..12
  skorMax: number; // 1..100
}

export interface ItemAssessment {
  id: string;
  mode: ItemAssessmentMode;
  lmNumber: number; // 0 for ASAS, 1..10 for SLM
  rombelId: string;
  rombelNama: string;
  tingkat: number; // 1..6
  subjectId: string;
  tahunPelajaran: string;
  semester: SemesterType;
  typeCounts: QuestionTypeCounts;
  questions: QuestionItem[]; // max 100
  studentScores: Record<string, Record<string, number>>; // studentId -> { "1": score, "2": score }
  guruMapelNama?: string;
  guruMapelNbm?: string;
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export type GradeSourceMode = 'SLM' | 'ASAS' | 'REKAP';
export type RemedialCapMode = 'cap_kktp' | 'best_score' | 'avg_original_remedial';
export type EnrichmentRule = 'max_score' | 'avg_score' | 'keep_original';

export interface GradeProcessingConfig {
  remedialCapMode: RemedialCapMode;
  allowRemedialEnrichmentOverride: boolean;
  enrichmentRule: EnrichmentRule;
  katrolEnabled: boolean;
  katrolMin: number;
  katrolMax: number;
  roundToInteger: boolean;
}

export interface StudentRemedialEntry {
  r1: number | null;
  r2: number | null;
  p: number | null;
  nilaiAsliAudit: number;
  catatan: string;
}

export interface GradeProcessing {
  id: string;
  sourceMode: GradeSourceMode;
  lmNumber: number; // 0 for ASAS/REKAP, 1..10 for SLM
  rombelId: string;
  rombelNama: string;
  tingkat: number;
  subjectId: string;
  tahunPelajaran: string;
  semester: SemesterType;
  kktp: number;
  config: GradeProcessingConfig;
  entries: Record<string, StudentRemedialEntry>;
  guruMapelNama?: string;
  guruMapelNbm?: string;
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export type SignatureMode = 'manual' | 'digital';
export type StampTargetSigner = 'kepsek' | 'kurikulum' | 'both';

export interface SignatureAssetConfig {
  imageDataUrl: string;
  whiteSensitivity: number; // 0..100
  autoCrop: boolean;
  widthMm: number; // 12..60
  offsetXMm: number; // -25..25
  offsetYMm: number; // -20..20
}

export interface StampAssetConfig {
  enabled: boolean;
  imageDataUrl: string;
  whiteSensitivity: number; // 0..100
  autoCrop: boolean;
  sizeMm: number; // 15..55
  offsetXMm: number; // -30..30
  offsetYMm: number; // -20..20
  opacity: number; // 0.1..1.0
  target: StampTargetSigner;
}

export interface SignatureSettings {
  id: string;
  mode: SignatureMode;
  kepsek: SignatureAssetConfig;
  kurikulum: SignatureAssetConfig;
  guruDefault: SignatureAssetConfig;
  stamp: StampAssetConfig;
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface TeacherSignature {
  id: string;
  guruNama: string;
  guruNbm: string;
  normalizedKey: string;
  imageDataUrl: string;
  whiteSensitivity: number; // 0..100
  autoCrop: boolean;
  widthMm: number; // 12..60
  offsetXMm: number; // -25..25
  offsetYMm: number; // -20..20
  ownerId: string;
  allowedUids: string[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export const DEFAULT_SIGNATURE_ASSET: SignatureAssetConfig = {
  imageDataUrl: '',
  whiteSensitivity: 35,
  autoCrop: true,
  widthMm: 32,
  offsetXMm: 0,
  offsetYMm: 0,
};

export const DEFAULT_STAMP_ASSET: StampAssetConfig = {
  enabled: true,
  imageDataUrl: '',
  whiteSensitivity: 32,
  autoCrop: true,
  sizeMm: 30,
  offsetXMm: -10,
  offsetYMm: -2,
  opacity: 0.78,
  target: 'kepsek',
};

export type ActiveTab =
  | 'dashboard'
  | 'profil'
  | 'ttd_cap'
  | 'rombel'
  | 'mapel_kktp'
  | 'siswa'
  | 'pemetaan_kompetensi'
  | 'input_butir_soal'
  | 'analisis_butir'
  | 'remedial_pengayaan'
  | 'laporan_nilai_akhir'
  | 'target_daya_serap'
  | 'spreadsheet'
  | 'laporan_pdf'
  | 'pengguna'
  | 'petunjuk';

export const BOOTSTRAP_ADMIN_EMAIL = 'adm.sdmbfaladzkiya@gmail.com';

export function sanitizeStr(val: unknown, maxLen: number): string {
  if (val === null || val === undefined) return '';
  return String(val).trim().slice(0, maxLen);
}

export function clampScore(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function clampTingkat(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1;
  return Math.max(1, Math.min(6, Math.round(num)));
}

export function getFaseByTingkat(tingkat: number): FaseType {
  if (tingkat <= 2) return 'A';
  if (tingkat <= 4) return 'B';
  return 'C';
}

export function getKktpKey(tingkat: number): keyof KktpPerJenjang {
  const clamped = clampTingkat(tingkat);
  return `k${clamped}` as keyof KktpPerJenjang;
}

export function computeNilaiAkhir(scores: {
  tp1: number;
  tp2: number;
  tp3: number;
  tp4: number;
  sts: number;
  sas: number;
}): number {
  const tpValues = [scores.tp1, scores.tp2, scores.tp3, scores.tp4].filter((v) => v > 0);
  const avgTp = tpValues.length > 0 ? tpValues.reduce((a, b) => a + b, 0) / tpValues.length : 0;
  const weighted = avgTp * 0.4 + scores.sts * 0.3 + scores.sas * 0.3;
  return clampScore(weighted);
}

export function computeStatusKetercapaian(
  nilaiAkhir: number,
  kktp: number
): KetercapaianStatus {
  if (nilaiAkhir >= kktp) return 'Tercapai';
  if (nilaiAkhir >= Math.max(0, kktp - 10)) return 'Perlu Bimbingan';
  return 'Belum Tercapai';
}

export function generateCatatanCapaian(
  namaMapel: string,
  nilaiAkhir: number,
  kktp: number
): string {
  if (nilaiAkhir >= Math.min(100, kktp + 12)) {
    return `Menunjukkan penguasaan sangat baik pada capaian pembelajaran ${namaMapel} (melampaui KKTP ${kktp}).`;
  }
  if (nilaiAkhir >= kktp) {
    return `Telah mencapai kriteria ketercapaian tujuan pembelajaran ${namaMapel} dengan baik (KKTP ${kktp}).`;
  }
  if (nilaiAkhir >= Math.max(0, kktp - 10)) {
    return `Perlu bimbingan penguatan pada beberapa tujuan pembelajaran ${namaMapel} agar mencapai KKTP ${kktp}.`;
  }
  return `Memerlukan pendampingan intensif dan program remedial pada materi esensial ${namaMapel} (KKTP ${kktp}).`;
}

export function makeSafeDocId(prefix: string, seed?: string): string {
  const cleanSeed = (seed || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 10);
  const base = cleanSeed ? `${prefix}_${cleanSeed}_${rand}` : `${prefix}_${Date.now()}_${rand}`;
  return base.slice(0, 100);
}

export function resolveGuruMapel(params: {
  record?: { guruMapelNama?: string; guruMapelNbm?: string } | null;
  secondaryRecord?: { guruMapelNama?: string; guruMapelNbm?: string } | null;
  subject?: Subject | null;
  rombelId?: string;
  currentUser?: UserProfile | null;
  fallbackRombel?: Rombel | null;
}): { nama: string; nbm: string; source: string } {
  const { record, secondaryRecord, subject, rombelId, currentUser, fallbackRombel } = params;

  if (record?.guruMapelNama && record.guruMapelNama.trim()) {
    return {
      nama: record.guruMapelNama.trim(),
      nbm: (record.guruMapelNbm || '').trim(),
      source: 'Rekaman Penilaian',
    };
  }

  if (secondaryRecord?.guruMapelNama && secondaryRecord.guruMapelNama.trim()) {
    return {
      nama: secondaryRecord.guruMapelNama.trim(),
      nbm: (secondaryRecord.guruMapelNbm || '').trim(),
      source: 'Instrumen Sumber',
    };
  }

  if (rombelId && subject?.guruMapelPerRombel?.[rombelId]?.nama?.trim()) {
    const assigned = subject.guruMapelPerRombel[rombelId];
    return {
      nama: assigned.nama.trim(),
      nbm: (assigned.nbm || '').trim(),
      source: 'Penugasan Mapel Rombel',
    };
  }

  if (subject?.guruMapelNama && subject.guruMapelNama.trim()) {
    return {
      nama: subject.guruMapelNama.trim(),
      nbm: (subject.guruMapelNbm || '').trim(),
      source: 'Master Mata Pelajaran',
    };
  }

  if (currentUser?.displayName && currentUser.displayName.trim()) {
    return {
      nama: currentUser.displayName.trim(),
      nbm: (currentUser.nbm || '').trim(),
      source: 'Akun Pengguna Aktif',
    };
  }

  if (fallbackRombel?.waliKelasNama && fallbackRombel.waliKelasNama.trim()) {
    return {
      nama: fallbackRombel.waliKelasNama.trim(),
      nbm: (fallbackRombel.waliKelasNbm || '').trim(),
      source: 'Default Wali Kelas',
    };
  }

  return { nama: '', nbm: '', source: 'Belum Diatur' };
}

export function normalizeSignerName(val: string): string {
  return val
    .toLowerCase()
    .replace(/[.,'"`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSignerNbm(val: string): string {
  return val.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function resolveTeacherSignatureAsset(params: {
  nama?: string;
  nbm?: string;
  teacherSignatures?: TeacherSignature[];
  defaultAsset?: SignatureAssetConfig;
}): SignatureAssetConfig | null {
  const { nama = '', nbm = '', teacherSignatures = [], defaultAsset } = params;
  const cleanNbm = normalizeSignerNbm(nbm);
  const cleanName = normalizeSignerName(nama);

  if (cleanNbm) {
    const byNbm = teacherSignatures.find(
      (t) => t.imageDataUrl && normalizeSignerNbm(t.guruNbm) === cleanNbm
    );
    if (byNbm) {
      return {
        imageDataUrl: byNbm.imageDataUrl,
        whiteSensitivity: byNbm.whiteSensitivity,
        autoCrop: byNbm.autoCrop,
        widthMm: byNbm.widthMm,
        offsetXMm: byNbm.offsetXMm,
        offsetYMm: byNbm.offsetYMm,
      };
    }
  }

  if (cleanName) {
    const byExactName = teacherSignatures.find(
      (t) => t.imageDataUrl && normalizeSignerName(t.guruNama) === cleanName
    );
    if (byExactName) {
      return {
        imageDataUrl: byExactName.imageDataUrl,
        whiteSensitivity: byExactName.whiteSensitivity,
        autoCrop: byExactName.autoCrop,
        widthMm: byExactName.widthMm,
        offsetXMm: byExactName.offsetXMm,
        offsetYMm: byExactName.offsetYMm,
      };
    }
  }

  if (defaultAsset?.imageDataUrl) {
    return defaultAsset;
  }

  return null;
}
