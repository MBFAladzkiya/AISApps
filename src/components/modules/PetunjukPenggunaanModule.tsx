import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Eye,
  FileBarChart2,
  FileSpreadsheet,
  GraduationCap,
  Grid3X3,
  HelpCircle,
  Keyboard,
  Layers,
  Lightbulb,
  Lock,
  Printer,
  RotateCcw,
  Search,
  Shield,
  SlidersHorizontal,
  Stamp,
  Target,
  UserCog,
  Users,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import {
  ALL_USER_ROLES,
  canAccessTab,
  ROLE_DEFINITIONS,
  ROLE_LABELS,
  type AccessLevel,
} from '../../lib/rolePermissions';
import type { ActiveTab, UserRole } from '../../types/siakad';

type GuideCategory =
  | 'semua'
  | 'persiapan'
  | 'penilaian'
  | 'analisis'
  | 'laporan'
  | 'output'
  | 'akses';

interface GuideItem {
  id: string;
  category: Exclude<GuideCategory, 'semua'>;
  title: string;
  subtitle: string;
  targetTab: ActiveTab;
  targetLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  steps: string[];
  tips: string[];
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const CATEGORY_TABS: { id: GuideCategory; label: string }[] = [
  { id: 'semua', label: 'Semua Panduan' },
  { id: 'persiapan', label: 'Master Data & TTD' },
  { id: 'penilaian', label: 'Pemetaan & Butir Soal' },
  { id: 'analisis', label: 'Analisis & Remedial' },
  { id: 'laporan', label: 'Nilai Akhir & Target' },
  { id: 'output', label: 'PDF, Excel & Sheets' },
  { id: 'akses', label: 'Peran & Keamanan' },
];

const TAB_SHORT_LABELS: Record<ActiveTab, string> = {
  dashboard: 'Dashboard & Analisis',
  profil: 'Profil Sekolah & TA',
  ttd_cap: 'TTD & Cap Sekolah',
  rombel: 'Kelas & Rombel',
  mapel_kktp: 'Mapel & KKTP (1–6)',
  siswa: 'Biodata Siswa',
  pemetaan_kompetensi: 'Pemetaan SLM & ASAS',
  input_butir_soal: 'Input Butir Soal',
  analisis_butir: 'Analisis Butir & Serap',
  remedial_pengayaan: 'Remedial & Nilai Jadi',
  laporan_nilai_akhir: 'Laporan Nilai Akhir',
  target_daya_serap: 'Target & Taraf Serap',
  spreadsheet: 'Google Sheets & Excel',
  laporan_pdf: 'Cetak PDF (F4 / A4)',
  pengguna: 'Pengguna & Peran',
  petunjuk: 'Petunjuk Penggunaan',
};

const ROLE_WORKFLOWS: Record<
  UserRole,
  {
    focusTitle: string;
    duties: string[];
    restrictions: string;
    recommendedStartTab: ActiveTab;
    recommendedStartLabel: string;
  }
> = {
  admin: {
    focusTitle: 'Pengelolaan Sistem, Master Data & Kolaborasi Multi-User',
    duties: [
      'Menyiapkan Profil Sekolah, Logo Kop Surat, TTD Digital & Cap Sekolah, Kelas/Rombel, Mapel/KKTP, serta Biodata Peserta Didik.',
      'Mengatur peran akun pendidik (Kepala Sekolah, Manajer Kurikulum, Wali Kelas, Guru Mapel) dan memberikan izin akses ruang kerja sekolah.',
      'Menguji tampilan antarmuka setiap peran menggunakan fitur Pratinjau Peran tanpa mengubah hak akses akun asli.',
      'Melakukan sinkronisasi Google Sheets, cadangan Excel, verifikasi cetak PDF F4/A4, serta Reset Semua Input Data saat pergantian tahun ajaran.',
    ],
    restrictions: 'Memiliki akses baca dan tulis penuh ke seluruh 16 modul aplikasi.',
    recommendedStartTab: 'profil',
    recommendedStartLabel: 'Buka Profil Sekolah',
  },
  kepsek: {
    focusTitle: 'Supervisi Mutu Pembelajaran, Target Kurikulum & Pengesahan',
    duties: [
      'Memantau Dashboard eksekutif ketuntasan KKTP, rata-rata nilai per mapel, dan daftar tindak lanjut remedial.',
      'Melakukan supervisi mutu melalui Analisis Butir & Daya Serap serta Laporan Pencapaian Target Kurikulum (PTK), Daya Serap & Taraf Serap.',
      'Meninjau Laporan Nilai Akhir (SLM + ASAS) beserta capaian TP Tertinggi dan TP Terendah masing-masing mata pelajaran.',
      'Mengesahkan dan mencetak dokumen resmi F4/A4 lengkap dengan tanda tangan dan cap sekolah pada Pusat Cetak PDF.',
    ],
    restrictions:
      'Dibatasi khusus pada supervisi mutu, capaian target kurikulum, dan pengesahan laporan (tidak mengubah Master Data, KKTP, atau input nilai guru).',
    recommendedStartTab: 'target_daya_serap',
    recommendedStartLabel: 'Buka Target & Taraf Serap',
  },
  kurikulum: {
    focusTitle: 'Pengelolaan KKTP, Pemetaan ATP/LM/TP, Daya Serap & Sinkronisasi',
    duties: [
      'Menetapkan struktur Mata Pelajaran aktif, nilai KKTP jenjang Kelas 1–6, serta penugasan Guru Mapel per rombel.',
      'Menyusun dan menyelaraskan Pemetaan Kompetensi ATP / Lingkup Materi (LM 1–10) dan Tujuan Pembelajaran (TP 1–12) untuk SLM dan ASAS.',
      'Menganalisis kualitas instrumen soal, daya serap TP, serta Pencapaian Target Kurikulum dan Taraf Serap seluruh mapel.',
      'Mengelola sinkronisasi dua arah Google Sheets dan ekspor workbook Excel sekolah.',
    ],
    restrictions:
      'Berfokus pada manajemen kurikulum, analisis daya serap, dan sinkronisasi data (tidak mengubah profil/akun pengguna maupun input nilai remedial harian).',
    recommendedStartTab: 'mapel_kktp',
    recommendedStartLabel: 'Buka Mapel & KKTP',
  },
  wali_kelas: {
    focusTitle: 'Pengelolaan Siswa Rombel Binaan, Asesmen & Leger Nilai Kelas',
    duties: [
      'Memutakhirkan Biodata Peserta Didik pada rombel binaan baik secara satuan maupun impor Excel.',
      'Menyusun Pemetaan SLM/ASAS, menginput skor Butir Soal, meninjau Analisis Butir, serta mengolah Remedial, Pengayaan, dan Nilai Jadi.',
      'Memeriksa Laporan Nilai Akhir (SLM + ASAS), capaian TP Tertinggi & Terendah, serta Leger Kelas.',
      'Mencetak laporan kelas resmi F4/A4 dengan blok tanda tangan Wali Kelas.',
    ],
    restrictions:
      'Tidak dapat mengubah Profil Sekolah, pengaturan TTD/Cap sekolah, Matriks KKTP sekolah, maupun manajemen akun pengguna.',
    recommendedStartTab: 'siswa',
    recommendedStartLabel: 'Buka Biodata Siswa',
  },
  guru: {
    focusTitle: 'Asesmen Mata Pelajaran Diampu, Analisis Butir & Nilai Akhir Mapel',
    duties: [
      'Menyusun Pemetaan Kompetensi SLM (LM/TP) dan kisi-kisi ASAS untuk mata pelajaran yang diampu.',
      'Mengatur instrumen 5 jenis soal (Pilihan ganda sederhana, Pilihan ganda kategori, Pilihan ganda kompleks, Esay, Uraian) dan menginput skor siswa.',
      'Menganalisis Indeks Kesukaran soal, peta kesalahan siswa, serta mengolah Remedial (R1/R2) dan Pengayaan (P).',
      'Menyusun dan mencetak Laporan Nilai Akhir Mapel beserta rincian TP Tertinggi dan TP Terendah.',
    ],
    restrictions:
      'Fokus pada asesmen mata pelajaran yang diampu (tidak dapat mengubah Master Data sekolah, Biodata Siswa, Sinkronisasi Sheets, atau Pengguna).',
    recommendedStartTab: 'input_butir_soal',
    recommendedStartLabel: 'Buka Input Butir Soal',
  },
};

const GUIDE_ITEMS: GuideItem[] = [
  {
    id: 'profil',
    category: 'persiapan',
    title: '1. Mengatur Profil Sekolah, Logo & Tahun Ajaran',
    subtitle: 'Menyiapkan identitas resmi satuan pendidikan dan kop surat dokumen cetak PDF.',
    targetTab: 'profil',
    targetLabel: 'Buka Profil Sekolah',
    icon: Building2,
    steps: [
      'Buka menu Master Data → Profil Sekolah & TA pada sidebar kiri.',
      'Unggah Logo Sekolah (format PNG/JPG) agar otomatis tampil di seluruh antarmuka dan Kop Surat PDF.',
      'Isi Nama Sekolah, NPSN, NSS, alamat lengkap, nomor telepon, email, serta website sekolah.',
      'Lengkapi nama & NBM Kepala Sekolah, nama & NBM Manajer Kurikulum, Tahun Pelajaran aktif, Semester (Gasal/Genap), serta Tempat & Tanggal Rapor.',
      'Klik Simpan Profil Sekolah. Pratinjau Kop Surat langsung diperbarui secara otomatis.',
    ],
    tips: [
      'Gunakan logo berlatar transparan (PNG) atau putih bersih agar hasil cetak Kop Surat terlihat tajam dan seimbang.',
      'Jika ruang kerja masih kosong, gunakan tombol Muat Data Contoh di halaman Dashboard untuk langsung mencoba seluruh fitur.',
    ],
  },
  {
    id: 'ttd_cap',
    category: 'persiapan',
    title: '2. Mengatur Tanda Tangan Digital & Cap Sekolah',
    subtitle: 'Mode Manual atau Digital dengan hapus latar putih otomatis, pangkas, posisi & transparansi cap.',
    targetTab: 'ttd_cap',
    targetLabel: 'Buka TTD & Cap Sekolah',
    icon: Stamp,
    steps: [
      'Buka menu Master Data → TTD & Cap Sekolah (atau melalui tombol Atur TTD & Cap pada halaman Cetak PDF).',
      'Pilih mode Manual (ruang kosong untuk tanda tangan basah) atau Digital (menyisipkan gambar tanda tangan & stempel otomatis).',
      'Unggah gambar tanda tangan Kepala Sekolah, National Curriculum Manager, guru/wali kelas, dan Cap/Stempel Sekolah dengan klik atau tarik-lepas (drag & drop).',
      'Sesuaikan sensitivitas hapus latar putih, pangkas otomatis (auto-crop), ukuran (mm), posisi geser (X/Y), serta tingkat transparansi stempel dengan pratinjau langsung.',
      'Klik Simpan Pengaturan. Semua dokumen pratinjau dan unduhan PDF F4/A4 akan otomatis menerapkan TTD & Cap tersebut.',
    ],
    tips: [
      'Gunakan foto tanda tangan di kertas putih bersih dengan tinta hitam/biru pekat agar penghapusan latar putih menghasilkan gambar sangat rapi.',
    ],
  },
  {
    id: 'rombel',
    category: 'persiapan',
    title: '3. Mengelola Kelas, Rombel & Wali Kelas',
    subtitle: 'Membuat daftar rombongan belajar jenjang Kelas 1–6 (Fase A, B, dan C).',
    targetTab: 'rombel',
    targetLabel: 'Buka Kelas & Rombel',
    icon: Users,
    steps: [
      'Buka menu Master Data → Kelas & Rombel lalu klik Tambah Rombel.',
      'Masukkan Nama Rombel (misal: 1 Ismail, 2 Ibrahim), pilih Tingkat Kelas (1 s.d. 6) — Fase A/B/C akan terisi otomatis.',
      'Isi nama Ruang, Kapasitas maksimal, Nama Wali Kelas, dan NBM Wali Kelas.',
      'Klik Simpan. Nama & NBM Wali Kelas otomatis digunakan sebagai blok tanda tangan penyusun pada laporan kelas.',
    ],
    tips: [
      'Pastikan data rombel sudah lengkap sebelum menambahkan atau mengimpor biodata peserta didik.',
    ],
  },
  {
    id: 'mapel_kktp',
    category: 'persiapan',
    title: '4. Menyusun Mata Pelajaran & Matriks KKTP (Kelas 1–6)',
    subtitle: 'Menetapkan acuan ketuntasan dinamis per mata pelajaran, per jenjang kelas, dan guru pengampu.',
    targetTab: 'mapel_kktp',
    targetLabel: 'Buka Mapel & KKTP',
    icon: BookOpen,
    steps: [
      'Buka menu Master Data → Mapel & KKTP (1–6).',
      'Tambahkan mata pelajaran baru atau ubah mata pelajaran yang tersedia (Kode Mapel, Nama Mapel, Kelompok Wajib/Muatan Lokal/Ciri Khusus).',
      'Centang jenjang kelas aktif (Kelas 1–6), tentukan nilai KKTP masing-masing jenjang (misal: 75), serta tetapkan Guru Mapel pengampu.',
      'Simpan perubahan. Nilai KKTP otomatis menjadi patokan deteksi Tuntas, Remedial, Pengayaan, dan Taraf Serap di seluruh modul.',
    ],
    tips: [
      'Anda dapat menonaktifkan mata pelajaran tertentu pada jenjang yang belum mengajarkannya (misal IPAS untuk Kelas 1–2).',
    ],
  },
  {
    id: 'siswa',
    category: 'persiapan',
    title: '5. Mengisi & Mengimpor Biodata Peserta Didik',
    subtitle: 'Input data siswa secara satuan atau impor massal cepat menggunakan Excel (.xlsx).',
    targetTab: 'siswa',
    targetLabel: 'Buka Biodata Siswa',
    icon: GraduationCap,
    steps: [
      'Buka menu Master Data → Biodata Siswa.',
      'Untuk input satuan, klik Tambah Siswa lalu isi NIS, NISN, Nama Lengkap, Rombel, Jenis Kelamin, TTL, Agama, Orang Tua, No. Telp, dan Alamat.',
      'Untuk impor massal, klik Unduh Template Excel (.xlsx), isi daftar siswa di Excel, lalu unggah kembali lewat tombol Impor Excel.',
      'Gunakan kotak pencarian dan filter Rombel untuk memeriksa kelengkapan data siswa.',
    ],
    tips: [
      'Pastikan penulisan nama Rombel di file Excel sama persis dengan nama Rombel di Master Data agar siswa masuk ke kelas yang tepat.',
    ],
  },
  {
    id: 'pemetaan_kompetensi',
    category: 'penilaian',
    title: '6. Pemetaan Kompetensi SLM & Sinkronisasi ASAS',
    subtitle: 'Menyusun Lingkup Materi (LM 1–10) & Tujuan Pembelajaran (TP 1–12) serta kisi-kisi ASAS.',
    targetTab: 'pemetaan_kompetensi',
    targetLabel: 'Buka Pemetaan SLM & ASAS',
    icon: Layers,
    steps: [
      'Buka menu Asesmen & Analisis → Pemetaan SLM & ASAS, lalu pilih Rombel dan Mata Pelajaran.',
      'Pada tab Pemetaan SLM, tambahkan Lingkup Materi (LM 1 s.d. LM 10) beserta rincian Tujuan Pembelajaran (TP 1 s.d. TP 12).',
      'Pindah ke tab Pemetaan ASAS, lalu klik Sinkronisasi dari SLM agar seluruh LM & TP langsung termuat otomatis.',
      'Centang LM dan TP yang diujikan pada Sumatif Akhir Semester (ASAS), tambahkan catatan kisi-kisi bila perlu, lalu klik Simpan.',
    ],
    tips: [
      'Kode dan deskripsi TP yang disimpan di sini otomatis terhubung ke Input Butir Soal dan deskripsi TP Tertinggi/Terendah pada Laporan Nilai Akhir.',
    ],
  },
  {
    id: 'input_butir_soal',
    category: 'penilaian',
    title: '7. Input Nilai Berbasis Butir Soal (SLM & ASAS)',
    subtitle: 'Setup instrumen 5 jenis soal modern dan grid input skor bergaya spreadsheet.',
    targetTab: 'input_butir_soal',
    targetLabel: 'Buka Input Butir Soal',
    icon: Grid3X3,
    steps: [
      'Pilih mode penilaian: SLM (pilih LM 1–10) atau ASAS, kemudian pilih Rombel dan Mata Pelajaran.',
      'Pada tab Setup Instrumen Soal, atur jumlah soal untuk 5 jenis soal: Pilihan ganda sederhana, Pilihan ganda kategori, Pilihan ganda kompleks, Esay, dan Uraian.',
      'Klik Buat / Perbarui Daftar Soal, lalu pada tiap nomor soal pilih Kode TP dan isi Skor Maksimal soal tersebut.',
      'Pindah ke tab Grid Input Skor Siswa untuk mengisi skor per siswa per nomor soal (nilai default otomatis terisi sesuai poin maksimal masing-masing soal). Total Skor, Nilai Akhir skala 100, dan rata-rata per TP dihitung otomatis.',
      'Klik Simpan Skor & Instrumen untuk menyimpan ke database cloud sekolah.',
    ],
    tips: [
      'Gunakan panah keyboard (↑ ↓ ← →), Tab, atau Enter untuk berpindah sel dengan cepat.',
      'Anda dapat menyalin blok angka skor langsung dari Excel/Google Sheets (Ctrl+C) lalu menempelkannya (Ctrl+V) ke sel pertama grid siswa.',
    ],
  },
  {
    id: 'analisis_butir',
    category: 'analisis',
    title: '8. Analisis Butir Soal & Daya Serap Otomatis',
    subtitle: 'Evaluasi kualitas instrumen, daya serap per TP, kesalahan siswa, dan distribusi nilai.',
    targetTab: 'analisis_butir',
    targetLabel: 'Buka Analisis Butir',
    icon: FileBarChart2,
    steps: [
      'Buka menu Asesmen & Analisis → Analisis Butir & Serap lalu pilih Mode (SLM/ASAS), Rombel, dan Mata Pelajaran.',
      'Sistem otomatis menampilkan Nilai Tertinggi, Terendah, Rata-rata Kelas, Daya Serap Kelas, serta grafik Distribusi Frekuensi.',
      'Periksa tab Analisis Instrumen & Daya Serap TP untuk melihat Indeks Kesukaran tiap soal, kriteria instrumen (Baik/Cukup/Kurang), dan persentase serap per TP.',
      'Periksa tab Pemetaan Kesalahan Siswa untuk melihat nomor soal yang perlu pendampingan tiap siswa, lalu unduh Excel atau PDF.',
    ],
    tips: [
      'Soal berkriteria Kurang (terlalu sukar atau terlalu mudah) dapat dijadikan acuan revisi bank soal semester berikutnya.',
    ],
  },
  {
    id: 'remedial_pengayaan',
    category: 'analisis',
    title: '9. Remedial, Pengayaan & Pengolahan Nilai Jadi',
    subtitle: 'Deteksi otomatis di bawah/di atas KKTP, input R1/R2/P, serta katrol nilai dengan audit transparan.',
    targetTab: 'remedial_pengayaan',
    targetLabel: 'Buka Remedial & Nilai Jadi',
    icon: SlidersHorizontal,
    steps: [
      'Buka menu Asesmen & Analisis → Remedial & Nilai Jadi, lalu pilih Sumber Nilai (SLM, ASAS, atau Rekap), Rombel, dan Mata Pelajaran.',
      'Sistem otomatis mengelompokkan siswa di bawah KKTP ke daftar Remedial dan siswa tuntas ke daftar Pengayaan.',
      'Masukkan nilai Remedial 1 (R1), Remedial 2 (R2), atau Pengayaan (P). Secara default nilai remedial dikunci maksimal sebesar KKTP (dapat disesuaikan di Kebijakan Evaluasi).',
      'Jika diperlukan penyesuaian skala kelas, aktifkan Katrol Nilai dengan menentukan rentang Nilai Min dan Max — Nilai Asli tetap tersimpan terpisah pada kolom Audit.',
      'Klik Simpan Pengolahan Nilai.',
    ],
    tips: [
      'Tinjau grafik sebaran Nilai Asli vs Nilai Jadi sebelum mengunduh Excel atau mencetak dokumen PDF.',
    ],
  },
  {
    id: 'laporan_nilai_akhir',
    category: 'laporan',
    title: '10. Laporan Nilai Akhir (SLM + ASAS) & TP Tertinggi/Terendah',
    subtitle: 'Rata-rata kumulatif SLM + ASAS, 2 kolom terpisah TP Tertinggi & TP Terendah, serta Leger Kelas.',
    targetTab: 'laporan_nilai_akhir',
    targetLabel: 'Buka Laporan Nilai Akhir',
    icon: Award,
    steps: [
      'Buka menu Laporan & Ekspor → Laporan Nilai Akhir, lalu pilih Rombel dan Mata Pelajaran.',
      'Tab Laporan Nilai Akhir Mapel menampilkan nilai setiap SLM, nilai ASAS, Rata-rata Kumulatif (SLM + ASAS), serta 2 kolom terpisah: TP Tertinggi dan TP Terendah.',
      'Tab Nilai TP Tertinggi & Terendah per Mapel menyajikan ringkasan khusus penguasaan kompetensi terbaik dan yang perlu penguatan untuk setiap siswa.',
      'Tab Leger Nilai Akhir Kelas merangkum nilai akhir seluruh mata pelajaran dalam satu rombel lengkap dengan peringkat/rata-rata siswa.',
      'Gunakan tombol Ekspor Excel atau Cetak PDF untuk mengunduh laporan resmi siap tanda tangan.',
    ],
    tips: [
      'Pastikan soal-soal pada SLM dan ASAS sudah dipetakan ke Kode TP agar deskripsi TP Tertinggi dan TP Terendah muncul akurat secara otomatis.',
    ],
  },
  {
    id: 'target_daya_serap',
    category: 'laporan',
    title: '11. Pencapaian Target Kurikulum, Daya Serap & Taraf Serap',
    subtitle: 'Analisis PTK, Daya Serap, dan Taraf Serap Kurikulum seluruh mapel sesuai regulasi pendidikan.',
    targetTab: 'target_daya_serap',
    targetLabel: 'Buka Target & Taraf Serap',
    icon: Target,
    steps: [
      'Buka menu Laporan & Ekspor → Target & Taraf Serap, lalu pilih Rombel atau filter jenjang kelas.',
      'Sistem menghitung otomatis Pencapaian Target Kurikulum (PTK %), Daya Serap (DS %), dan Taraf Serap Kurikulum (TSK %) untuk seluruh mata pelajaran.',
      'Periksa klasifikasi predikat capaian (Amat Baik, Baik, Cukup, Kurang) beserta referensi kaidah ketentuan peraturan yang berlaku.',
      'Ekspor laporan ke Excel atau cetak dokumen PDF F4/A4 untuk keperluan supervisi Kepala Sekolah dan Manajer Kurikulum.',
    ],
    tips: [
      'Laporan ini menjadi rujukan utama rapat evaluasi akhir semester dan pengesahan supervisi mutu pembelajaran.',
    ],
  },
  {
    id: 'spreadsheet',
    category: 'output',
    title: '12. Integrasi Google Sheets & Ekspor Workbook Excel',
    subtitle: 'Sinkronisasi dua arah dengan Google Spreadsheet sekolah dan ekspor .xlsx lengkap.',
    targetTab: 'spreadsheet',
    targetLabel: 'Buka Google Sheets & Excel',
    icon: FileSpreadsheet,
    steps: [
      'Buka menu Laporan & Ekspor → Google Sheets & Excel.',
      'Klik Aktifkan Koneksi Google Sheets (jika belum terhubung) dan berikan izin akses Google Sheets.',
      'Pilih Buat Spreadsheet Sekolah Baru untuk membuat buku kerja otomatis berisi tab resmi IAS, atau tempel URL Spreadsheet yang sudah ada.',
      'Gunakan Kirim Data (Push) untuk mencadangkan data ke Google Sheets, Tarik Data Siswa (Pull) untuk menyinkronkan biodata, atau Ekspor Workbook Excel (.xlsx) Lengkap.',
    ],
    tips: [
      'Pastikan pop-up browser diizinkan saat menghubungkan akun Google Sheets.',
    ],
  },
  {
    id: 'laporan_pdf',
    category: 'output',
    title: '13. Pusat Cetak Laporan PDF (F4 / A4)',
    subtitle: 'Pratinjau langsung dan cetak dokumen vektor resmi dengan Kop Surat serta TTD/Cap Digital.',
    targetTab: 'laporan_pdf',
    targetLabel: 'Buka Cetak PDF',
    icon: Printer,
    steps: [
      'Buka menu Laporan & Ekspor → Cetak PDF (F4 / A4).',
      'Pilih jenis laporan yang akan dicetak (Nilai Akhir Mapel, TP Tertinggi & Terendah, Target & Taraf Serap, Leger Kelas, Biodata Siswa, Matriks KKTP, dll.).',
      'Atur ukuran kertas F4 Folio (215×330 mm) atau ISO A4 (210×297 mm) serta orientasi Landscape/Portrait.',
      'Periksa pratinjau dokumen beserta blok tanda tangan (klik Atur TTD & Cap bila perlu menyesuaikan posisi stempel), lalu klik Unduh Laporan PDF.',
    ],
    tips: [
      'Saat mencetak PDF F4 ke printer fisik, pilih ukuran kertas F4/Folio dan skala 100% (Actual Size) pada dialog cetak.',
    ],
  },
  {
    id: 'pengguna',
    category: 'akses',
    title: '14. Manajemen Pengguna, Peran Role & Pratinjau Peran',
    subtitle: 'Mengatur hak akses 5 peran sekolah, penugasan rombel, dan simulasi tampilan peran.',
    targetTab: 'pengguna',
    targetLabel: 'Buka Pengguna & Peran',
    icon: Shield,
    steps: [
      'Pendidik atau staf baru masuk pertama kali menggunakan akun Google mereka pada halaman login IAS.',
      'Admin sekolah membuka menu Pengaturan → Pengguna & Peran untuk melihat daftar akun terdaftar.',
      'Tentukan Peran (Admin, Kepala Sekolah, Manajer Kurikulum, Wali Kelas, atau Guru Mapel), Status Akun, NBM, Jabatan, serta Penugasan Rombel.',
      'Klik Beri Akses Data Sekolah agar staf tersebut dapat mengakses dan berkolaborasi pada ruang kerja sekolah secara real-time.',
      'Gunakan tombol Pratinjau Peran pada navbar atas atau halaman Pengguna untuk mengecek langsung tampilan menu setiap peran.',
    ],
    tips: [
      'Mode Pratinjau Peran tidak mengubah hak akses akun asli Anda — klik Keluar Pratinjau kapan saja untuk kembali ke peran Admin.',
    ],
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-role-diff',
    question: 'Apa perbedaan utama peran Kepala Sekolah, Manajer Kurikulum, Wali Kelas, dan Guru Mapel?',
    answer:
      'Kepala Sekolah berfokus pada supervisi mutu pembelajaran, target kurikulum, dan pengesahan cetak PDF. Manajer Kurikulum mengelola Matriks KKTP, Pemetaan ATP/LM/TP, Analisis Daya Serap, dan Sinkronisasi Sheets/Excel. Wali Kelas mengelola biodata siswa rombel binaan, penilaian, dan leger kelas. Guru Mapel berfokus pada pemetaan, input butir soal, remedial, dan laporan nilai akhir mata pelajaran yang diampu.',
  },
  {
    id: 'faq-paste',
    question: 'Bagaimana cara menyalin nilai siswa langsung dari Excel ke Input Butir Soal?',
    answer:
      'Di Microsoft Excel atau Google Sheets, blok sel angka skor siswa (baris = siswa, kolom = nomor soal) lalu tekan Ctrl+C. Kembali ke Grid Input Skor Siswa di IAS, klik sel nomor soal pertama milik siswa pertama, lalu tekan Ctrl+V. Sistem otomatis memetakan angka ke seluruh baris & kolom serta membatasi skor sesuai Skor Maksimal tiap soal.',
  },
  {
    id: 'faq-ttd',
    question: 'Bagaimana cara memakai Tanda Tangan Digital & Cap Sekolah agar otomatis masuk ke PDF?',
    answer:
      'Buka menu Master Data → TTD & Cap Sekolah, pilih mode Digital, unggah gambar tanda tangan dan stempel sekolah, lalu atur sensitivitas hapus latar putih dan ukuran. Klik Simpan Pengaturan maka seluruh pratinjau dan file PDF F4/A4 otomatis menampilkan tanda tangan dan cap.',
  },
  {
    id: 'faq-katrol',
    question: 'Apakah fitur Katrol Nilai menghapus Nilai Asli siswa?',
    answer:
      'Tidak. IAS menyimpan Nilai Asli (Audit) secara terpisah dari Nilai Pasca Remedial/Pengayaan maupun Nilai Jadi hasil Katrol, sehingga riwayat evaluasi akademik tetap transparan dan dapat diaudit kapan saja di layar maupun cetakan Excel/PDF.',
  },
  {
    id: 'faq-search-theme',
    question: 'Bagaimana cara memakai Pencarian Cepat, Sidebar Lipat, dan Dark/Light Mode?',
    answer:
      'Tekan Ctrl+K (atau klik kotak pencarian di navbar atas) untuk mencari dan melompat langsung ke modul, mata pelajaran, atau nama siswa. Klik tombol panah bundar di tepi sidebar untuk melipat/melebarkan sidebar, serta ikon Matahari/Bulan di kanan atas untuk berganti antara Light Mode dan Dark Mode.',
  },
  {
    id: 'faq-popup',
    question: 'Mengapa muncul pesan jendela login Google atau Google Sheets ditutup?',
    answer:
      'Hal ini terjadi apabila jendela pop-up Google ditutup sebelum selesai memilih akun/izin, atau pop-up diblokir oleh browser. Klik kembali tombol Masuk / Hubungkan, pastikan izin pop-up browser aktif, dan tunggu hingga jendela Google tertutup otomatis.',
  },
];

function getAccessBadgeStyle(level: AccessLevel): string {
  switch (level) {
    case 'penuh':
      return 'text-[#1E3A8A] dark:text-[#60A5FA] font-semibold';
    case 'lihat':
      return 'text-[#475569] dark:text-slate-300 font-semibold';
    case 'terbatas':
      return 'text-[#DC2626] dark:text-[#EF4444] font-semibold';
    default:
      return 'text-[#94A3B8] dark:text-slate-500';
  }
}

function getAccessShortText(level: AccessLevel): string {
  switch (level) {
    case 'penuh':
      return 'Penuh';
    case 'lihat':
      return 'Supervisi';
    case 'terbatas':
      return 'Terbatas';
    default:
      return '—';
  }
}

export const PetunjukPenggunaanModule: React.FC<{ onNavigate: (tab: ActiveTab) => void }> = ({
  onNavigate,
}) => {
  const {
    actualRole,
    effectiveRole,
    isPreviewingRole,
    canPreviewRoles,
    setPreviewRole,
    schoolProfile,
    signatureSettings,
    rombels,
    subjects,
    students,
    competencyMappings,
    itemAssessments,
    gradeProcessings,
  } = useSiakad();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<GuideCategory>('semua');
  const [selectedRoleGuide, setSelectedRoleGuide] = useState<UserRole>(effectiveRole);
  const [showRoleMatrixComparison, setShowRoleMatrixComparison] = useState(false);
  const [expandedGuides, setExpandedGuides] = useState<Record<string, boolean>>({
    profil: true,
    input_butir_soal: true,
  });
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-role-diff');

  const checklistSteps = useMemo(
    () => [
      {
        step: 1,
        label: 'Profil & Logo',
        done: Boolean(schoolProfile?.namaSekolah),
        detail: schoolProfile?.namaSekolah || 'Belum diisi',
        tab: 'profil' as ActiveTab,
      },
      {
        step: 2,
        label: 'TTD & Cap Digital',
        done: Boolean(signatureSettings?.kepsek?.imageDataUrl || signatureSettings?.stamp?.imageDataUrl),
        detail: signatureSettings?.mode === 'digital' ? 'Mode Digital' : 'Mode Manual',
        tab: 'ttd_cap' as ActiveTab,
      },
      {
        step: 3,
        label: 'Kelas & Rombel',
        done: rombels.length > 0,
        detail: `${rombels.length} rombel`,
        tab: 'rombel' as ActiveTab,
      },
      {
        step: 4,
        label: 'Mapel & KKTP',
        done: subjects.length > 0,
        detail: `${subjects.length} mapel`,
        tab: 'mapel_kktp' as ActiveTab,
      },
      {
        step: 5,
        label: 'Biodata Siswa',
        done: students.length > 0,
        detail: `${students.length} siswa`,
        tab: 'siswa' as ActiveTab,
      },
      {
        step: 6,
        label: 'Pemetaan SLM/ASAS',
        done: competencyMappings.length > 0,
        detail: `${competencyMappings.length} pemetaan`,
        tab: 'pemetaan_kompetensi' as ActiveTab,
      },
      {
        step: 7,
        label: 'Input Butir Soal',
        done: itemAssessments.length > 0,
        detail: `${itemAssessments.length} instrumen`,
        tab: 'input_butir_soal' as ActiveTab,
      },
      {
        step: 8,
        label: 'Remedial & Laporan',
        done: gradeProcessings.length > 0 || itemAssessments.length > 0,
        detail: `${gradeProcessings.length} olahan`,
        tab: 'laporan_nilai_akhir' as ActiveTab,
      },
    ],
    [
      schoolProfile,
      signatureSettings,
      rombels.length,
      subjects.length,
      students.length,
      competencyMappings.length,
      itemAssessments.length,
      gradeProcessings.length,
    ]
  );

  const completedCount = checklistSteps.filter((s) => s.done).length;
  const progressPct = Math.round((completedCount / checklistSteps.length) * 100);

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GUIDE_ITEMS.filter((item) => {
      const matchCategory = activeCategory === 'semua' || item.category === activeCategory;
      if (!matchCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.steps.some((s) => s.toLowerCase().includes(q)) ||
        item.tips.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, activeCategory]);

  const toggleGuide = (id: string) => {
    setExpandedGuides((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    filteredGuides.forEach((g) => {
      next[g.id] = true;
    });
    setExpandedGuides(next);
  };

  const collapseAll = () => {
    setExpandedGuides({});
  };

  const activeRoleDef = ROLE_DEFINITIONS[effectiveRole];
  const inspectedRoleDef = ROLE_DEFINITIONS[selectedRoleGuide];
  const inspectedWorkflow = ROLE_WORKFLOWS[selectedRoleGuide];

  return (
    <div className="space-y-6">
      {/* Top Hero Summary: Panduan Penggunaan & Status Peran Aktif */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 sneat-card rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B] dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Pusat Panduan Aplikasi &amp; Peran Pengguna</span>
              </span>
              <span aria-hidden="true">&middot;</span>
              <span>Kurikulum Merdeka</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight mt-2">
              Petunjuk Penggunaan IAS &amp; Hak Akses Peran
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 mt-2 leading-relaxed">
              Panduan lengkap alur kerja aplikasi mulai dari Master Data, TTD &amp; Cap Digital,
              Pemetaan SLM/ASAS, Input 5 Jenis Butir Soal, Analisis Daya Serap, Remedial &amp;
              Katrol, Laporan Nilai Akhir (TP Tertinggi/Terendah), Target Kurikulum, hingga
              pembagian hak akses 5 peran pengguna.
            </p>
          </div>

          {/* Active User Role Context Strip */}
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120]/70 border border-[#E2E8F0] dark:border-[#334155] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <UserCog className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Peran Aktif Anda: {activeRoleDef.label}
                  {isPreviewingRole ? ' (Mode Pratinjau)' : ''}
                </p>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5 leading-snug">
                  {activeRoleDef.tagline} &middot; {activeRoleDef.allowedTabs.length} modul aktif.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {canAccessTab(effectiveRole, ROLE_WORKFLOWS[effectiveRole].recommendedStartTab) && (
                <button
                  type="button"
                  onClick={() => onNavigate(ROLE_WORKFLOWS[effectiveRole].recommendedStartTab)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>{ROLE_WORKFLOWS[effectiveRole].recommendedStartLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Workspace Setup Progress Card */}
        <div className="lg:col-span-4 sneat-card rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                Kesiapan Alur Kerja Sekolah
              </span>
              <span className="font-mono text-lg font-bold tabular-nums text-[#1E3A8A] dark:text-[#60A5FA]">
                {progressPct}%
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#F1F5F9] dark:bg-[#0B1120] overflow-hidden mt-3">
              <div
                className="h-full bg-[#1E3A8A] dark:bg-[#3B82F6] rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-[#475569] dark:text-slate-300 mt-3 leading-relaxed">
              <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {completedCount}
              </span>{' '}
              dari{' '}
              <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {checklistSteps.length}
              </span>{' '}
              tahapan utama sudah memiliki data tersimpan di ruang kerja sekolah.
            </p>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#E2E8F0] dark:border-[#334155] flex items-center justify-between gap-2 text-xs">
            <span className="text-[#64748B] dark:text-slate-400">
              Kelola peran &amp; staf sekolah
            </span>
            {canAccessTab(effectiveRole, 'pengguna') ? (
              <button
                type="button"
                onClick={() => onNavigate('pengguna')}
                className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA] hover:underline whitespace-nowrap cursor-pointer"
              >
                Buka Pengguna &rarr;
              </button>
            ) : (
              <span className="text-xs text-[#94A3B8] dark:text-slate-500">Khusus Admin</span>
            )}
          </div>
        </div>
      </section>

      {/* Interactive 8-Step Workflow Progress Strip */}
      <section className="sneat-card rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Alur Kerja Utama Aplikasi (Urutan Disarankan)
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
              Klik tahap yang tersedia sesuai hak akses peran Anda untuk membuka modul terkait.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
          {checklistSteps.map((s) => {
            const allowed = canAccessTab(effectiveRole, s.tab);
            return (
              <button
                key={s.step}
                type="button"
                disabled={!allowed}
                onClick={() => {
                  if (allowed) onNavigate(s.tab);
                }}
                title={
                  allowed
                    ? `Buka ${s.label}`
                    : `Modul ini tidak tersedia untuk peran ${ROLE_LABELS[effectiveRole]}`
                }
                className={`group text-left p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                  !allowed
                    ? 'bg-[#F8FAFC]/60 dark:bg-[#0B1120]/40 border-[#E2E8F0] dark:border-[#334155]/60 opacity-60 cursor-not-allowed'
                    : s.done
                    ? 'bg-[#1E3A8A]/8 dark:bg-[#3B82F6]/14 border-[#1E3A8A]/30 dark:border-[#3B82F6]/35 hover:border-[#1E3A8A] dark:hover:border-[#3B82F6] cursor-pointer'
                    : 'bg-[#F8FAFC] dark:bg-[#0B1120]/60 border-[#E2E8F0] dark:border-[#334155] hover:border-[#1E3A8A] dark:hover:border-[#3B82F6] cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-mono font-bold text-[#1E3A8A] dark:text-[#60A5FA]">
                    Tahap {s.step}
                  </span>
                  {!allowed ? (
                    <Lock className="w-3.5 h-3.5 text-[#94A3B8] dark:text-slate-500 shrink-0" />
                  ) : s.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-[#60A5FA] shrink-0" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-[#CBD5E1] dark:text-slate-600 shrink-0" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug group-hover:text-[#1E3A8A] dark:group-hover:text-[#60A5FA]">
                    {s.label}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
                    {s.detail}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* DEDICATED SECTION: Panduan Peran & Hak Akses Pengguna (5 Roles + Side-by-Side Matrix) */}
      <section className="sneat-card rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E2E8F0] dark:border-[#334155] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1E3A8A] dark:text-[#60A5FA] mb-1">
              <Shield className="w-4 h-4" />
              <span>Panduan Peran &amp; Hak Akses (Role-Based Access Control)</span>
            </div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Peran Pengguna, Tugas Utama &amp; Cakupan Modul
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
              Pelajari alur penggunaan aplikasi sesuai peran masing-masing atau bandingkan hak akses
              kelima peran secara berdampingan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#F1F5F9] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155]">
              <button
                type="button"
                onClick={() => setShowRoleMatrixComparison(false)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  !showRoleMatrixComparison
                    ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Detail Per Peran
              </button>
              <button
                type="button"
                onClick={() => setShowRoleMatrixComparison(true)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  showRoleMatrixComparison
                    ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Matriks 5 Peran
              </button>
            </div>

            {canPreviewRoles && isPreviewingRole && (
              <button
                type="button"
                onClick={() => setPreviewRole(null)}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] bg-[#FEF2F2] dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Keluar Pratinjau</span>
              </button>
            )}
          </div>
        </div>

        {!showRoleMatrixComparison ? (
          <div>
            {/* Role Selector Tabs */}
            <div className="px-5 sm:px-6 py-3.5 bg-[#F8FAFC] dark:bg-[#0B1120]/60 border-b border-[#E2E8F0] dark:border-[#334155] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {ALL_USER_ROLES.map((rk) => {
                  const def = ROLE_DEFINITIONS[rk];
                  const active = selectedRoleGuide === rk;
                  return (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => setSelectedRoleGuide(rk)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white shadow-xs'
                          : 'bg-white dark:bg-[#1E293B] text-[#475569] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#334155] hover:border-[#1E3A8A]/60 dark:hover:border-[#3B82F6]/60'
                      }`}
                    >
                      {def.label}
                      {rk === effectiveRole ? ' · Aktif' : ''}
                    </button>
                  );
                })}
              </div>

              {canPreviewRoles && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewRole(selectedRoleGuide === actualRole ? null : selectedRoleGuide)
                  }
                  disabled={effectiveRole === selectedRoleGuide}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {effectiveRole === selectedRoleGuide
                      ? `Sedang Aktif (${inspectedRoleDef.shortLabel})`
                      : selectedRoleGuide === actualRole
                      ? 'Kembali ke Peran Asli'
                      : `Pratinjau sebagai ${inspectedRoleDef.shortLabel}`}
                  </span>
                </button>
              )}
            </div>

            {/* Selected Role Detailed Workflow & Modules */}
            <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Role Duties & Boundaries */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {inspectedRoleDef.label}
                  </h3>
                  <p className="text-xs font-medium text-[#1E3A8A] dark:text-[#60A5FA] mt-0.5">
                    {inspectedWorkflow.focusTitle}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">
                    {inspectedRoleDef.scopeSummary}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] mb-2">
                    Alur Tugas &amp; Penggunaan Aplikasi untuk {inspectedRoleDef.shortLabel}:
                  </p>
                  <ol className="space-y-2">
                    {inspectedWorkflow.duties.map((duty, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed"
                      >
                        <span className="w-5 h-5 rounded-md bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <span>{duty}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120]/70 border border-[#E2E8F0] dark:border-[#334155]">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Batasan &amp; Cakupan Hak Akses
                  </p>
                  <p className="text-xs text-[#475569] dark:text-slate-400 mt-1 leading-relaxed">
                    {inspectedWorkflow.restrictions}
                  </p>
                </div>
              </div>

              {/* Right: Accessible Modules & Capability Breakdown */}
              <div className="lg:col-span-5 space-y-4">
                <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120]/70 border border-[#E2E8F0] dark:border-[#334155]">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Modul yang Dapat Diakses
                    </p>
                    <span className="font-mono text-xs font-bold text-[#1E3A8A] dark:text-[#60A5FA]">
                      {inspectedRoleDef.allowedTabs.length} / 16 Modul
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {inspectedRoleDef.allowedTabs.map((tabId) => {
                      const canJumpNow = canAccessTab(effectiveRole, tabId);
                      const isReadOnly = inspectedRoleDef.readOnlyTabs.includes(tabId);
                      return (
                        <button
                          key={tabId}
                          type="button"
                          disabled={!canJumpNow}
                          onClick={() => {
                            if (canJumpNow) onNavigate(tabId);
                          }}
                          className={`text-left px-2.5 py-2 rounded-lg border text-xs flex items-center justify-between gap-1.5 transition-colors ${
                            canJumpNow
                              ? 'bg-white dark:bg-[#1E293B] border-[#E2E8F0] dark:border-[#334155] text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#1E3A8A] dark:hover:border-[#3B82F6] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] cursor-pointer'
                              : 'bg-white/60 dark:bg-[#1E293B]/60 border-[#E2E8F0]/70 dark:border-[#334155]/60 text-[#64748B] dark:text-slate-400 cursor-default'
                          }`}
                        >
                          <span className="truncate font-medium">{TAB_SHORT_LABELS[tabId]}</span>
                          {isReadOnly && (
                            <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 shrink-0">
                              Lihat
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Side-by-Side 5-Role Permission Matrix */
          <div className="p-5 sm:p-6">
            <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#334155] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] dark:bg-[#0B1120] border-b border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-slate-300">
                    <th className="py-3 px-4 font-semibold min-w-[220px]">
                      Kelompok Fitur &amp; Modul
                    </th>
                    {ALL_USER_ROLES.map((rk) => (
                      <th
                        key={rk}
                        className={`py-3 px-3 font-semibold text-center whitespace-nowrap ${
                          rk === effectiveRole
                            ? 'text-[#1E3A8A] dark:text-[#60A5FA] bg-[#1E3A8A]/8 dark:bg-[#3B82F6]/15'
                            : ''
                        }`}
                      >
                        {ROLE_DEFINITIONS[rk].shortLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70 dark:divide-[#334155]/70">
                  {ROLE_DEFINITIONS.admin.capabilities.map((capRow) => (
                    <tr
                      key={capRow.id}
                      className="hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                        {capRow.label}
                      </td>
                      {ALL_USER_ROLES.map((rk) => {
                        const found = ROLE_DEFINITIONS[rk].capabilities.find(
                          (c) => c.id === capRow.id
                        );
                        const lvl: AccessLevel = found?.level || 'tidak';
                        return (
                          <td
                            key={rk}
                            title={found?.note}
                            className={`py-2.5 px-3 text-center whitespace-nowrap ${getAccessBadgeStyle(
                              lvl
                            )} ${rk === effectiveRole ? 'bg-[#1E3A8A]/5 dark:bg-[#3B82F6]/10' : ''}`}
                          >
                            {getAccessShortText(lvl)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-3">
              Keterangan: <span className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">Penuh</span> = Baca &amp; tulis penuh &middot;{' '}
              <span className="font-semibold text-[#475569] dark:text-slate-300">Supervisi</span> = Tinjau &amp; pantau mutu &middot;{' '}
              <span className="font-semibold text-[#DC2626] dark:text-[#EF4444]">Terbatas</span> = Sesuai rombel/mapel diampu &middot;{' '}
              <span className="text-[#94A3B8]">&mdash;</span> = Tidak tersedia.
            </p>
          </div>
        )}
      </section>

      {/* Quick Reference: Formulas & Keyboard Shortcuts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="sneat-card rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Rumus &amp; Standar Kalkulasi Otomatis
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Acuan perhitungan nilai akhir, kesukaran, daya serap, dan taraf serap
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs text-[#475569] dark:text-slate-300">
            <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120]/70 border border-[#E2E8F0] dark:border-[#334155]">
              <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Nilai Butir Soal &amp; Nilai Akhir Mapel (SLM + ASAS)
              </p>
              <p className="font-mono text-xs text-[#1E3A8A] dark:text-[#60A5FA] mt-1">
                Nilai Instrumen = (Skor Siswa ÷ Skor Maks) × 100
              </p>
              <p className="font-mono text-xs text-[#1E3A8A] dark:text-[#60A5FA] mt-0.5">
                Nilai Akhir = Rata-rata Kumulatif (Seluruh SLM + ASAS)
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120]/70 border border-[#E2E8F0] dark:border-[#334155]">
              <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Indeks Kesukaran (P) &amp; Target / Taraf Serap Kurikulum
              </p>
              <p className="mt-1 leading-relaxed">
                <span className="font-mono text-[#1E3A8A] dark:text-[#60A5FA]">
                  P = Rata-rata Skor ÷ Skor Maks
                </span>{' '}
                (0.30–0.70 = Sedang/Baik).{' '}
                <span className="font-mono text-[#1E3A8A] dark:text-[#60A5FA]">
                  Taraf Serap = (PTK × Daya Serap) ÷ 100
                </span>
                .
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120]/70 border border-[#E2E8F0] dark:border-[#334155]">
              <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Kunci Nilai Remedial &amp; Katrol Audit
              </p>
              <p className="mt-1 leading-relaxed">
                Nilai remedial (R1/R2) yang melampaui KKTP secara default dikunci maksimal sebesar
                KKTP. Fitur Katrol tetap menyimpan Nilai Asli secara terpisah untuk audit.
              </p>
            </div>
          </div>
        </div>

        <div className="sneat-card rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] dark:bg-[#334155] text-[#475569] dark:text-slate-200 flex items-center justify-center shrink-0">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Pintasan Keyboard &amp; Navigasi Cepat
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Bekerja lebih cepat di Dashboard IAS dan Grid Input Butir Soal
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#475569] dark:text-slate-300">
            {[
              {
                keys: 'Ctrl + K',
                desc: 'Buka Pencarian Cepat di navbar atas untuk melompat ke modul, mapel, atau siswa.',
              },
              {
                keys: '↑  ↓  ←  →',
                desc: 'Berpindah antar sel siswa & nomor soal pada grid Input Butir Soal.',
              },
              {
                keys: 'Enter / Tab',
                desc: 'Berpindah cepat ke baris siswa berikutnya atau kolom soal sebelah kanan.',
              },
              {
                keys: 'Ctrl + C → V',
                desc: 'Salin matriks skor dari Excel/Google Sheets lalu tempel langsung ke grid.',
              },
            ].map((shortcut) => (
              <div
                key={shortcut.keys}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120]/70 border border-[#E2E8F0] dark:border-[#334155]"
              >
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] font-mono text-xs font-bold text-[#1E3A8A] dark:text-[#60A5FA] whitespace-nowrap self-start sm:self-center">
                  {shortcut.keys}
                </span>
                <span className="sm:text-right leading-relaxed">{shortcut.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Searchable Step-by-Step Module Guides */}
      <section className="sneat-card rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Panduan Detail Per Modul ({GUIDE_ITEMS.length} Panduan)
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
              Cari kata kunci atau pilih kategori untuk melihat langkah penggunaan tiap fitur.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={expandAll}
              className="px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] dark:text-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 hover:bg-[#1E3A8A]/15 dark:hover:bg-[#3B82F6]/25 rounded-lg transition-colors cursor-pointer"
            >
              Buka Semua
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="px-3 py-1.5 text-xs font-semibold text-[#475569] dark:text-slate-200 bg-[#F1F5F9] dark:bg-[#334155] hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg transition-colors cursor-pointer"
            >
              Tutup Semua
            </button>
          </div>
        </div>

        {/* Search & Category Filters */}
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari panduan (misal: TTD Digital, TP Tertinggi, PTK, Pilihan ganda kompleks, Katrol, Peran)..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 dark:focus:ring-[#3B82F6]/30 focus:border-[#1E3A8A] dark:focus:border-[#3B82F6]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {CATEGORY_TABS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white shadow-xs'
                    : 'bg-[#F1F5F9] dark:bg-[#0B1120] text-[#475569] dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#334155]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Accordion List */}
        {filteredGuides.length === 0 ? (
          <div className="text-center py-10 text-sm text-[#64748B] dark:text-slate-400 bg-[#F8FAFC] dark:bg-[#0B1120]/50 rounded-xl border border-dashed border-[#E2E8F0] dark:border-[#334155]">
            Tidak ada panduan yang cocok dengan pencarian{' '}
            <span className="font-semibold">&ldquo;{searchQuery}&rdquo;</span>.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredGuides.map((item) => {
              const Icon = item.icon;
              const isOpen = Boolean(expandedGuides[item.id]);
              const canOpenTarget = canAccessTab(effectiveRole, item.targetTab);

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#1E293B] overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleGuide(item.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {item.title}
                        </h3>
                        <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5 line-clamp-1">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#64748B] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 border-t border-[#E2E8F0] dark:border-[#334155] space-y-3.5">
                      <ol className="space-y-2 pt-2">
                        {item.steps.map((stepText, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed"
                          >
                            <span className="w-5 h-5 rounded-md bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span>{stepText}</span>
                          </li>
                        ))}
                      </ol>

                      {item.tips.length > 0 && (
                        <div className="p-3 rounded-xl bg-[#1E3A8A]/6 dark:bg-[#3B82F6]/12 border border-[#1E3A8A]/15 dark:border-[#3B82F6]/25 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A] dark:text-[#60A5FA]">
                            <Lightbulb className="w-3.5 h-3.5" />
                            <span>Tips Penggunaan</span>
                          </div>
                          {item.tips.map((tip, idx) => (
                            <p
                              key={idx}
                              className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed pl-5"
                            >
                              &bull; {tip}
                            </p>
                          ))}
                        </div>
                      )}

                      <div className="flex justify-end pt-1">
                        {canOpenTarget ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(item.targetTab)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg transition-colors cursor-pointer"
                          >
                            <span>{item.targetLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400 bg-[#F1F5F9] dark:bg-[#0B1120] rounded-lg">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Tidak tersedia untuk peran {ROLE_LABELS[effectiveRole]}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* FAQ & Troubleshooting */}
      <section className="sneat-card rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            Pertanyaan Umum &amp; Solusi Kendala (FAQ)
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Jawaban cepat untuk pertanyaan seputar hak akses peran dan penggunaan fitur teknis.
          </p>
        </div>

        <div className="divide-y divide-[#E2E8F0] dark:divide-[#334155] border border-[#E2E8F0] dark:border-[#334155] rounded-xl overflow-hidden">
          {FAQ_ITEMS.map((faq) => {
            const open = openFaqId === faq.id;
            return (
              <div key={faq.id} className="bg-white dark:bg-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setOpenFaqId(open ? null : faq.id)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/40 transition-colors cursor-pointer"
                >
                  <span className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {faq.question}
                  </span>
                  {open ? (
                    <ChevronUp className="w-4 h-4 text-[#64748B] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                  )}
                </button>
                {open && (
                  <div className="px-4 pb-4 text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
