import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  computeNilaiAkhir,
  computeStatusKetercapaian,
  generateCatatanCapaian,
  getFaseByTingkat,
  getKktpKey,
} from '../types/siakad';

export async function seedSampleSchoolData(ownerId: string, allowedUids: string[]): Promise<void> {
  const uidList = Array.from(new Set([ownerId, ...allowedUids])).slice(0, 50);
  const now = serverTimestamp();
  const tahunPelajaran = '2026/2027';
  const semester = 'Gasal' as const;

  const batch = writeBatch(db);

  // 1. Profil Sekolah
  batch.set(doc(db, 'school_profiles', 'profil_utama'), {
    namaSekolah: 'SD Muhammadiyah Al Adzkiya',
    npsn: '20403185',
    nss: '102040208015',
    alamatLengkap: 'Jl. Pendidikan Islam No. 17, RT 04 / RW 02',
    kelurahan: 'Wedomartani',
    kecamatan: 'Ngemplak',
    kabupatenKota: 'Kab. Sleman',
    provinsi: 'DI Yogyakarta',
    kodePos: '55584',
    telepon: '(0274) 884512',
    emailSekolah: 'adm.sdmbfaladzkiya@gmail.com',
    website: 'https://sdmaladzkiya.sch.id',
    kepalaSekolah: 'Drs. H. Ahmad Fauzan, M.Pd.',
    nbmKepalaSekolah: '982.410',
    manajerKurikulum: 'Ustadzah Siti Rahmawati, S.Pd.I.',
    nbmManajerKurikulum: '1.145.782',
    tahunPelajaran,
    semester,
    tempatTanggalRapor: 'Sleman, 19 Desember 2026',
    spreadsheetId: '',
    spreadsheetUrl: '',
    spreadsheetTitle: '',
    lastSyncedAt: '',
    ownerId,
    allowedUids: uidList,
    createdAt: now,
    updatedAt: now,
  });

  // 2. Rombel (Kelas 1 - 6)
  const rombels = [
    { id: 'rombel_1_ismail', namaRombel: '1 Ismail', tingkat: 1, waliKelasNama: 'Nurul Hidayah, S.Pd.', waliKelasNbm: '1.210.445', kapasitas: 28, ruang: 'R.101' },
    { id: 'rombel_2_isa', namaRombel: '2 Isa', tingkat: 2, waliKelasNama: 'Dewi Kartika Sari, S.Pd.', waliKelasNbm: '1.218.902', kapasitas: 28, ruang: 'R.102' },
    { id: 'rombel_3_ibrahim', namaRombel: '3 Ibrahim', tingkat: 3, waliKelasNama: 'Muhammad Arifin, S.Pd.', waliKelasNbm: '1.198.330', kapasitas: 28, ruang: 'R.201' },
    { id: 'rombel_4_musa', namaRombel: '4 Musa', tingkat: 4, waliKelasNama: 'Rina Kusuma Wardani, S.Pd.', waliKelasNbm: '1.204.511', kapasitas: 28, ruang: 'R.202' },
    { id: 'rombel_5_muhammad', namaRombel: '5 Muhammad', tingkat: 5, waliKelasNama: 'Fajar Nugroho, S.Pd.Gr.', waliKelasNbm: '1.175.609', kapasitas: 28, ruang: 'R.301' },
    { id: 'rombel_6_yusuf', namaRombel: '6 Yusuf', tingkat: 6, waliKelasNama: 'Hendra Wijaya, M.Pd.', waliKelasNbm: '1.089.214', kapasitas: 28, ruang: 'R.302' },
  ];

  for (const r of rombels) {
    batch.set(doc(db, 'rombels', r.id), {
      namaRombel: r.namaRombel,
      tingkat: r.tingkat,
      fase: getFaseByTingkat(r.tingkat),
      waliKelasNama: r.waliKelasNama,
      waliKelasNbm: r.waliKelasNbm,
      waliKelasUid: '',
      kapasitas: r.kapasitas,
      ruang: r.ruang,
      tahunPelajaran,
      semester,
      ownerId,
      allowedUids: uidList,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 3. Mata Pelajaran & Matriks KKTP Dinamis Kelas 1-6
  const subjects = [
    {
      id: 'mapel_pai',
      kodeMapel: 'PAI',
      namaMapel: 'Pendidikan Agama Islam & Budi Pekerti',
      kelompok: 'Wajib' as const,
      urutan: 1,
      kktpPerJenjang: { k1: 75, k2: 75, k3: 76, k4: 78, k5: 78, k6: 80 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Ustadz Ahmad Syafi\'i, S.Pd.I.',
      guruMapelNbm: '1.162.304',
    },
    {
      id: 'mapel_pancasila',
      kodeMapel: 'PPKN',
      namaMapel: 'Pendidikan Pancasila',
      kelompok: 'Wajib' as const,
      urutan: 2,
      kktpPerJenjang: { k1: 72, k2: 72, k3: 75, k4: 75, k5: 76, k6: 78 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Nurul Hidayah, S.Pd.',
      guruMapelNbm: '1.210.445',
    },
    {
      id: 'mapel_bindo',
      kodeMapel: 'BIND',
      namaMapel: 'Bahasa Indonesia',
      kelompok: 'Wajib' as const,
      urutan: 3,
      kktpPerJenjang: { k1: 72, k2: 74, k3: 75, k4: 75, k5: 76, k6: 78 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Dewi Kartika Sari, S.Pd.',
      guruMapelNbm: '1.218.902',
    },
    {
      id: 'mapel_mtk',
      kodeMapel: 'MTK',
      namaMapel: 'Matematika',
      kelompok: 'Wajib' as const,
      urutan: 4,
      kktpPerJenjang: { k1: 70, k2: 70, k3: 72, k4: 72, k5: 74, k6: 75 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Fajar Nugroho, S.Pd.Gr.',
      guruMapelNbm: '1.175.609',
    },
    {
      id: 'mapel_ipas',
      kodeMapel: 'IPAS',
      namaMapel: 'Ilmu Pengetahuan Alam & Sosial (IPAS)',
      kelompok: 'Wajib' as const,
      urutan: 5,
      kktpPerJenjang: { k1: 70, k2: 70, k3: 74, k4: 75, k5: 75, k6: 76 },
      aktifPerJenjang: { k1: false, k2: false, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Rina Kusuma Wardani, S.Pd.',
      guruMapelNbm: '1.204.511',
    },
    {
      id: 'mapel_pjok',
      kodeMapel: 'PJOK',
      namaMapel: 'Pendidikan Jasmani, Olahraga & Kesehatan',
      kelompok: 'Wajib' as const,
      urutan: 6,
      kktpPerJenjang: { k1: 75, k2: 75, k3: 75, k4: 76, k5: 76, k6: 78 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Bambang Prasetyo, S.Or.',
      guruMapelNbm: '1.184.221',
    },
    {
      id: 'mapel_seni',
      kodeMapel: 'SENI',
      namaMapel: 'Seni Budaya & Prakarya',
      kelompok: 'Wajib' as const,
      urutan: 7,
      kktpPerJenjang: { k1: 74, k2: 74, k3: 75, k4: 75, k5: 76, k6: 76 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Lestari Wulandari, S.Sn.',
      guruMapelNbm: '1.229.118',
    },
    {
      id: 'mapel_bing',
      kodeMapel: 'BING',
      namaMapel: 'Bahasa Inggris',
      kelompok: 'Muatan Lokal' as const,
      urutan: 8,
      kktpPerJenjang: { k1: 70, k2: 70, k3: 72, k4: 73, k5: 74, k6: 75 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Aulia Rahmadhani, S.Pd.',
      guruMapelNbm: '1.235.870',
    },
    {
      id: 'mapel_kmd',
      kodeMapel: 'KMD',
      namaMapel: 'Kemuhammadiyahan & Bahasa Arab',
      kelompok: 'Ciri Khusus' as const,
      urutan: 9,
      kktpPerJenjang: { k1: 75, k2: 75, k3: 75, k4: 76, k5: 78, k6: 80 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Ustadz Ridwan Hakim, Lc.',
      guruMapelNbm: '1.150.492',
    },
    {
      id: 'mapel_tahfidz',
      kodeMapel: 'THFZ',
      namaMapel: 'Tahfidzul Qur\'an',
      kelompok: 'Ciri Khusus' as const,
      urutan: 10,
      kktpPerJenjang: { k1: 76, k2: 76, k3: 78, k4: 78, k5: 80, k6: 80 },
      aktifPerJenjang: { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true },
      guruMapelNama: 'Ustadzah Hafshah Al-Hafidzah, S.Ag.',
      guruMapelNbm: '1.191.640',
    },
  ];

  for (const s of subjects) {
    batch.set(doc(db, 'subjects', s.id), {
      kodeMapel: s.kodeMapel,
      namaMapel: s.namaMapel,
      kelompok: s.kelompok,
      urutan: s.urutan,
      kktpPerJenjang: s.kktpPerJenjang,
      aktifPerJenjang: s.aktifPerJenjang,
      guruMapelNama: s.guruMapelNama,
      guruMapelNbm: s.guruMapelNbm,
      guruMapelPerRombel: {},
      ownerId,
      allowedUids: uidList,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Phase 1: School Profile + Rombels + Subjects (0 relational exists() lookups)
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed_master');
  }

  // 4. Biodata Peserta Didik (10 siswa tersebar di 1 Ismail, 2 Isa, 3 Ibrahim, 4 Musa)
  const students = [
    { id: 'siswa_01', nis: '2601001', nisn: '3194827101', namaLengkap: 'Abdullah Azzam Pratama', jenisKelamin: 'L' as const, tempatLahir: 'Sleman', tanggalLahir: '2019-05-14', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Wedomartani', alamatSiswa: 'Perum Pesona Merapi Blok B4, Ngemplak', rombelId: 'rombel_1_ismail', rombelNama: '1 Ismail', tingkat: 1, namaAyah: 'Budi Pratama', pekerjaanAyah: 'Wiraswasta', namaIbu: 'Siti Aminah', pekerjaanIbu: 'Guru', alamatOrtu: 'Perum Pesona Merapi Blok B4, Ngemplak', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560001' },
    { id: 'siswa_02', nis: '2601002', nisn: '3194827102', namaLengkap: 'Aisyah Humaira Putri', jenisKelamin: 'P' as const, tempatLahir: 'Yogyakarta', tanggalLahir: '2019-08-22', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Condongcatur', alamatSiswa: 'Jl. Kaliurang Km 10, Sleman', rombelId: 'rombel_1_ismail', rombelNama: '1 Ismail', tingkat: 1, namaAyah: 'Rahmat Hidayat', pekerjaanAyah: 'PNS', namaIbu: 'Laila Fitriani', pekerjaanIbu: 'Ibu Rumah Tangga', alamatOrtu: 'Jl. Kaliurang Km 10, Sleman', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560002' },
    { id: 'siswa_03', nis: '2601003', nisn: '3194827103', namaLengkap: 'Muhammad Fatih Al-Ghozali', jenisKelamin: 'L' as const, tempatLahir: 'Bantul', tanggalLahir: '2019-02-11', agama: 'Islam', pendidikanSebelumnya: 'TK IT Al-Kautsar', alamatSiswa: 'Krajan RT 02, Wedomartani', rombelId: 'rombel_1_ismail', rombelNama: '1 Ismail', tingkat: 1, namaAyah: 'Dwi Santoso', pekerjaanAyah: 'Karyawan Swasta', namaIbu: 'Nadia Kusuma', pekerjaanIbu: 'Perawat', alamatOrtu: 'Krajan RT 02, Wedomartani', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560003' },
    { id: 'siswa_04', nis: '2601004', nisn: '3194827104', namaLengkap: 'Nafisah Zahra Ramadhani', jenisKelamin: 'P' as const, tempatLahir: 'Sleman', tanggalLahir: '2019-11-03', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Ngemplak', alamatSiswa: 'Krapyak RT 05, Wedomartani', rombelId: 'rombel_1_ismail', rombelNama: '1 Ismail', tingkat: 1, namaAyah: 'Eko Wahyudi', pekerjaanAyah: 'Arsitek', namaIbu: 'Tri Wahyuni', pekerjaanIbu: 'Akuntan', alamatOrtu: 'Krapyak RT 05, Wedomartani', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560004' },
    { id: 'siswa_05', nis: '2502001', nisn: '3184827201', namaLengkap: 'Rayyan Zaki Alfarizi', jenisKelamin: 'L' as const, tempatLahir: 'Sleman', tanggalLahir: '2018-04-18', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Wedomartani', alamatSiswa: 'Pokoh Baru RT 01, Wedomartani', rombelId: 'rombel_2_isa', rombelNama: '2 Isa', tingkat: 2, namaAyah: 'Agus Setiawan', pekerjaanAyah: 'Dosen', namaIbu: 'Rini Anggraini', pekerjaanIbu: 'Apoteker', alamatOrtu: 'Pokoh Baru RT 01, Wedomartani', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560005' },
    { id: 'siswa_06', nis: '2502002', nisn: '3184827202', namaLengkap: 'Khadijah Salma Azzahra', jenisKelamin: 'P' as const, tempatLahir: 'Yogyakarta', tanggalLahir: '2018-09-09', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Maguwoharjo', alamatSiswa: 'Tajem Baru Blok C2, Maguwoharjo', rombelId: 'rombel_2_isa', rombelNama: '2 Isa', tingkat: 2, namaAyah: 'Hendra Gunawan', pekerjaanAyah: 'Pengusaha', namaIbu: 'Indah Permata', pekerjaanIbu: 'Desainer', alamatOrtu: 'Tajem Baru Blok C2, Maguwoharjo', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560006' },
    { id: 'siswa_07', nis: '2502003', nisn: '3184827203', namaLengkap: 'Umar Faruq Wibowo', jenisKelamin: 'L' as const, tempatLahir: 'Klaten', tanggalLahir: '2018-01-27', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Klaten', alamatSiswa: 'Jetis RT 03, Wedomartani', rombelId: 'rombel_2_isa', rombelNama: '2 Isa', tingkat: 2, namaAyah: 'Slamet Wibowo', pekerjaanAyah: 'TNI/Polri', namaIbu: 'Yuliastuti', pekerjaanIbu: 'Ibu Rumah Tangga', alamatOrtu: 'Jetis RT 03, Wedomartani', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560007' },
    { id: 'siswa_08', nis: '2403001', nisn: '3174827301', namaLengkap: 'Hafizah Qonita Rahman', jenisKelamin: 'P' as const, tempatLahir: 'Sleman', tanggalLahir: '2017-07-12', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Wedomartani', alamatSiswa: 'Babadan Baru No. 11, Ngemplak', rombelId: 'rombel_3_ibrahim', rombelNama: '3 Ibrahim', tingkat: 3, namaAyah: 'Taufik Rahman', pekerjaanAyah: 'Dokter', namaIbu: 'Mardiyah Hasan', pekerjaanIbu: 'Dokter Gigi', alamatOrtu: 'Babadan Baru No. 11, Ngemplak', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560008' },
    { id: 'siswa_09', nis: '2403002', nisn: '3174827302', namaLengkap: 'Salman Al-Farisi Nugraha', jenisKelamin: 'L' as const, tempatLahir: 'Yogyakarta', tanggalLahir: '2017-03-30', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Minomartani', alamatSiswa: 'Perum Minomartani Jl. Lele 8', rombelId: 'rombel_3_ibrahim', rombelNama: '3 Ibrahim', tingkat: 3, namaAyah: 'Wahyu Nugraha', pekerjaanAyah: 'Pegawai BUMN', namaIbu: 'Fitri Handayani', pekerjaanIbu: 'Wiraswasta', alamatOrtu: 'Perum Minomartani Jl. Lele 8', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560009' },
    { id: 'siswa_10', nis: '2304001', nisn: '3164827401', namaLengkap: 'Maryam Salsabila Hakim', jenisKelamin: 'P' as const, tempatLahir: 'Sleman', tanggalLahir: '2016-10-05', agama: 'Islam', pendidikanSebelumnya: 'TK ABA Ngemplak', alamatSiswa: 'Bakungan RT 04, Wedomartani', rombelId: 'rombel_4_musa', rombelNama: '4 Musa', tingkat: 4, namaAyah: 'Lukman Hakim', pekerjaanAyah: 'Notaris', namaIbu: 'Ratna Sari Dewi', pekerjaanIbu: 'Ibu Rumah Tangga', alamatOrtu: 'Bakungan RT 04, Wedomartani', namaWali: '', pekerjaanWali: '', alamatWali: '', noTelp: '081234560010' },
  ];

  // Phase 2: Students in chunks of 5 (5 exists() lookups per batch <= 20 Firestore limit)
  for (let i = 0; i < students.length; i += 5) {
    const studentBatch = writeBatch(db);
    const ts = serverTimestamp();
    for (const st of students.slice(i, i + 5)) {
      const { id, ...studentFields } = st;
      studentBatch.set(doc(db, 'students', id), {
        ...studentFields,
        statusSiswa: 'Aktif',
        ownerId,
        allowedUids: uidList,
        createdAt: ts,
        updatedAt: ts,
      });
    }
    try {
      await studentBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_seed_students');
    }
  }

  // 5. Penilaian Contoh (untuk 1 Ismail & 2 Isa pada Mapel PAI, Bahasa Indonesia, Matematika)
  const sampleAssessments = [
    { studentId: 'siswa_01', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_mtk', tp1: 84, tp2: 88, tp3: 82, tp4: 86, sts: 85, sas: 88 },
    { studentId: 'siswa_02', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_mtk', tp1: 72, tp2: 68, tp3: 70, tp4: 74, sts: 66, sas: 68 },
    { studentId: 'siswa_03', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_mtk', tp1: 90, tp2: 92, tp3: 88, tp4: 91, sts: 89, sas: 94 },
    { studentId: 'siswa_04', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_mtk', tp1: 60, tp2: 58, tp3: 62, tp4: 60, sts: 55, sas: 58 },
    { studentId: 'siswa_01', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_bindo', tp1: 86, tp2: 84, tp3: 88, tp4: 85, sts: 84, sas: 86 },
    { studentId: 'siswa_02', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_bindo', tp1: 82, tp2: 80, tp3: 84, tp4: 82, sts: 80, sas: 82 },
    { studentId: 'siswa_03', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_bindo', tp1: 78, tp2: 75, tp3: 76, tp4: 74, sts: 72, sas: 75 },
    { studentId: 'siswa_04', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_bindo', tp1: 70, tp2: 68, tp3: 72, tp4: 70, sts: 68, sas: 66 },
    { studentId: 'siswa_01', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_pai', tp1: 90, tp2: 92, tp3: 88, tp4: 90, sts: 88, sas: 92 },
    { studentId: 'siswa_02', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_pai', tp1: 85, tp2: 88, tp3: 84, tp4: 86, sts: 84, sas: 86 },
    { studentId: 'siswa_03', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_pai', tp1: 80, tp2: 82, tp3: 78, tp4: 80, sts: 78, sas: 82 },
    { studentId: 'siswa_04', rombelId: 'rombel_1_ismail', tingkat: 1, subjectId: 'mapel_pai', tp1: 76, tp2: 78, tp3: 75, tp4: 77, sts: 76, sas: 78 },
    { studentId: 'siswa_05', rombelId: 'rombel_2_isa', tingkat: 2, subjectId: 'mapel_mtk', tp1: 88, tp2: 86, tp3: 90, tp4: 88, sts: 85, sas: 90 },
    { studentId: 'siswa_06', rombelId: 'rombel_2_isa', tingkat: 2, subjectId: 'mapel_mtk', tp1: 76, tp2: 74, tp3: 78, tp4: 76, sts: 74, sas: 76 },
    { studentId: 'siswa_07', rombelId: 'rombel_2_isa', tingkat: 2, subjectId: 'mapel_mtk', tp1: 64, tp2: 66, tp3: 62, tp4: 68, sts: 62, sas: 65 },
  ];

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  // Phase 3: Assessments in chunks of 4 (4 x 3 = 12 exists() lookups per batch <= 20 Firestore limit)
  for (let i = 0; i < sampleAssessments.length; i += 4) {
    const assessmentBatch = writeBatch(db);
    const ts = serverTimestamp();
    for (const a of sampleAssessments.slice(i, i + 4)) {
      const subj = subjectMap.get(a.subjectId)!;
      const kktp = subj.kktpPerJenjang[getKktpKey(a.tingkat)];
      const nilaiAkhir = computeNilaiAkhir(a);
      const statusKetercapaian = computeStatusKetercapaian(nilaiAkhir, kktp);
      const catatanCapaian = generateCatatanCapaian(subj.namaMapel, nilaiAkhir, kktp);
      const docId = `nilai_${a.studentId}_${a.subjectId}`;

      assessmentBatch.set(doc(db, 'assessments', docId), {
        studentId: a.studentId,
        rombelId: a.rombelId,
        subjectId: a.subjectId,
        tingkat: a.tingkat,
        tahunPelajaran,
        semester,
        tp1: a.tp1,
        tp2: a.tp2,
        tp3: a.tp3,
        tp4: a.tp4,
        sts: a.sts,
        sas: a.sas,
        nilaiAkhir,
        kktpAcuan: kktp,
        statusKetercapaian,
        catatanCapaian,
        ownerId,
        allowedUids: uidList,
        createdAt: ts,
        updatedAt: ts,
      });
    }
    try {
      await assessmentBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_seed_assessments');
    }
  }

  // Phase 4: Sample Competency Mappings (SLM & ASAS) — 2 docs x 2 exists() = 4 lookups <= 20
  const mappingBatch = writeBatch(db);
  const tsMap = serverTimestamp();

  mappingBatch.set(doc(db, 'competency_mappings', 'map_rombel_1_ismail_mapel_mtk_gasal'), {
    rombelId: 'rombel_1_ismail',
    rombelNama: '1 Ismail',
    tingkat: 1,
    subjectId: 'mapel_mtk',
    tahunPelajaran,
    semester,
    lingkupMateriList: [
      {
        lmNumber: 1,
        judulLm: 'Bilangan Cacah sampai 20',
        aktif: true,
        includedInAsas: true,
        tujuanPembelajaran: [
          {
            tpNumber: 1,
            kodeTp: 'LM1.TP1',
            deskripsi: 'Membilang, membaca, dan menulis lambang bilangan cacah 1 sampai 20 dengan tepat.',
            includedInAsas: true,
          },
          {
            tpNumber: 2,
            kodeTp: 'LM1.TP2',
            deskripsi: 'Membandingkan dan mengurutkan bilangan cacah sampai 20 dari terkecil hingga terbesar.',
            includedInAsas: true,
          },
          {
            tpNumber: 3,
            kodeTp: 'LM1.TP3',
            deskripsi: 'Mengurai dan menyusun kembali bilangan cacah sampai 20 berdasarkan nilai tempat satuan dan puluhan.',
            includedInAsas: false,
          },
        ],
      },
      {
        lmNumber: 2,
        judulLm: 'Penjumlahan & Pengurangan sampai 20',
        aktif: true,
        includedInAsas: true,
        tujuanPembelajaran: [
          {
            tpNumber: 1,
            kodeTp: 'LM2.TP1',
            deskripsi: 'Menyelesaikan operasi penjumlahan dua bilangan dengan hasil maksimal 20.',
            includedInAsas: true,
          },
          {
            tpNumber: 2,
            kodeTp: 'LM2.TP2',
            deskripsi: 'Menyelesaikan operasi pengurangan bilangan sampai 20 menggunakan benda konkret maupun simbol.',
            includedInAsas: true,
          },
          {
            tpNumber: 3,
            kodeTp: 'LM2.TP3',
            deskripsi: 'Memecahkan soal cerita sederhana yang melibatkan penjumlahan dan pengurangan dalam kehidupan sehari-hari.',
            includedInAsas: true,
          },
        ],
      },
      {
        lmNumber: 3,
        judulLm: 'Pengenalan Bangun Datar Sederhana',
        aktif: true,
        includedInAsas: true,
        tujuanPembelajaran: [
          {
            tpNumber: 1,
            kodeTp: 'LM3.TP1',
            deskripsi: 'Mengenal bentuk segitiga, segi empat, dan lingkaran pada benda di lingkungan sekitar.',
            includedInAsas: true,
          },
          {
            tpNumber: 2,
            kodeTp: 'LM3.TP2',
            deskripsi: 'Mengelompokkan benda konkret berdasarkan kesamaan bentuk bangun datarnya.',
            includedInAsas: false,
          },
        ],
      },
    ],
    asasCatatan: 'ASAS Gasal Matematika Kelas 1 terdiri atas 15 soal pilihan ganda dan 5 soal isian singkat (waktu 60 menit).',
    asasSyncedAt: 'Sinkronisasi awal',
    guruMapelNama: 'Fajar Nugroho, S.Pd.Gr.',
    guruMapelNbm: '1.175.609',
    ownerId,
    allowedUids: uidList,
    createdAt: tsMap,
    updatedAt: tsMap,
  });

  mappingBatch.set(doc(db, 'competency_mappings', 'map_rombel_1_ismail_mapel_bindo_gasal'), {
    rombelId: 'rombel_1_ismail',
    rombelNama: '1 Ismail',
    tingkat: 1,
    subjectId: 'mapel_bindo',
    tahunPelajaran,
    semester,
    lingkupMateriList: [
      {
        lmNumber: 1,
        judulLm: 'Bunyi Huruf, Suku Kata & Membaca Permulaan',
        aktif: true,
        includedInAsas: true,
        tujuanPembelajaran: [
          {
            tpNumber: 1,
            kodeTp: 'LM1.TP1',
            deskripsi: 'Mengenali bentuk dan bunyi huruf vokal serta konsonan dalam kata sehari-hari.',
            includedInAsas: true,
          },
          {
            tpNumber: 2,
            kodeTp: 'LM1.TP2',
            deskripsi: 'Merangkai suku kata sederhana menjadi kata bermakna dengan lafal yang jelas.',
            includedInAsas: true,
          },
        ],
      },
      {
        lmNumber: 2,
        judulLm: 'Memahami Cerita Bergambar & Kalimat Sederhana',
        aktif: true,
        includedInAsas: true,
        tujuanPembelajaran: [
          {
            tpNumber: 1,
            kodeTp: 'LM2.TP1',
            deskripsi: 'Menjawab pertanyaan sederhana tentang tokoh dan peristiwa dari teks cerita yang disimak.',
            includedInAsas: true,
          },
          {
            tpNumber: 2,
            kodeTp: 'LM2.TP2',
            deskripsi: 'Menulis kalimat pendek dengan huruf kapital di awal kalimat dan tanda titik di akhir.',
            includedInAsas: false,
          },
        ],
      },
    ],
    asasCatatan: 'ASAS Gasal Bahasa Indonesia Kelas 1 menguji pemahaman menyimak cerita dan membaca kata sederhana.',
    asasSyncedAt: 'Sinkronisasi awal',
    guruMapelNama: 'Dewi Kartika Sari, S.Pd.',
    guruMapelNbm: '1.218.902',
    ownerId,
    allowedUids: uidList,
    createdAt: tsMap,
    updatedAt: tsMap,
  });

  try {
    await mappingBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed_competency_mappings');
  }
}
