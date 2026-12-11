import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Printer, Stamp, UserCheck } from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import { canAccessTab } from '../../lib/rolePermissions';
import { generatePdfReport, type PdfReportType } from '../../lib/pdfService';
import {
  computeClassFinalLedger,
  computeSubjectFinalGrades,
  type FinalGradeFormulaMode,
  type FinalGradeScoreSource,
} from '../../lib/finalGradeEngine';
import { computeRombelCurriculumReport } from '../../lib/curriculumAnalyticsEngine';
import {
  getKktpKey,
  resolveGuruMapel,
  type ActiveTab,
  type Assessment,
  type PaperOrientation,
  type PaperSize,
} from '../../types/siakad';
import { OfficialKopSurat } from '../OfficialKopSurat';
import { SignatureBlockPreview } from '../SignatureBlockPreview';

const REPORT_OPTIONS: {
  id: PdfReportType;
  title: string;
  desc: string;
  defaultOrientation: PaperOrientation;
  needsRombel?: boolean;
  needsSubject?: boolean;
  isCumulativeFinal?: boolean;
}[] = [
  {
    id: 'nilai_akhir_mapel',
    title: 'Laporan Nilai Akhir Mapel (SLM + ASAS)',
    desc: 'Rata-rata kumulatif seluruh SLM + ASAS per mata pelajaran, KKTP, dan tanda tangan Guru Mapel.',
    defaultOrientation: 'landscape',
    needsRombel: true,
    needsSubject: true,
    isCumulativeFinal: true,
  },
  {
    id: 'capaian_tp_siswa',
    title: 'Laporan Capaian Nilai Tiap TP Siswa',
    desc: 'Matriks nilai perolehan setiap Tujuan Pembelajaran (TP) per siswa, rekap deskripsi TP, ketuntasan KKTP, dan TTD Guru Mapel.',
    defaultOrientation: 'landscape',
    needsRombel: true,
    needsSubject: true,
    isCumulativeFinal: true,
  },
  {
    id: 'leger_akhir_kelas',
    title: 'Leger Nilai Akhir Semua Mapel (SLM + ASAS)',
    desc: 'Rekap nilai akhir kumulatif SLM + ASAS seluruh mapel dalam satu rombel, rata-rata & peringkat.',
    defaultOrientation: 'landscape',
    needsRombel: true,
    isCumulativeFinal: true,
  },
  {
    id: 'tp_tertinggi_terendah',
    title: 'Laporan Nilai TP Tertinggi & Terendah per Mapel',
    desc: 'Rekap nilai TP tertinggi dan TP terendah masing-masing mata pelajaran, selisih, serta rincian per siswa.',
    defaultOrientation: 'landscape',
    needsRombel: true,
    isCumulativeFinal: true,
  },
  {
    id: 'target_daya_serap',
    title: 'Laporan Target Kurikulum, Daya Serap & Taraf Serap',
    desc: 'Analisis PTK, Daya Serap, Taraf Serap (% & Skala 10) serta predikat semua mapel sesuai regulasi.',
    defaultOrientation: 'landscape',
    needsRombel: true,
    isCumulativeFinal: true,
  },
  {
    id: 'biodata_siswa',
    title: 'Daftar Biodata Peserta Didik',
    desc: 'Buku induk siswa lengkap (NIS, NISN, TTL, Agama, Orang Tua, No. Telp, Alamat).',
    defaultOrientation: 'landscape',
    needsRombel: true,
  },
  {
    id: 'matriks_kktp',
    title: 'Matriks Mata Pelajaran & KKTP (Kelas 1–6)',
    desc: 'Tabel ketetapan nilai KKTP Kurikulum Merdeka dinamis per jenjang kelas.',
    defaultOrientation: 'landscape',
  },
  {
    id: 'daftar_rombel',
    title: 'Daftar Kelas, Rombel & Wali Kelas',
    desc: 'Rekap rombongan belajar, Fase A/B/C, jumlah L/P, ruang, dan NBM Wali Kelas.',
    defaultOrientation: 'portrait',
  },
  {
    id: 'leger_analisis',
    title: 'Leger Nilai & Analisis Ketercapaian KKTP',
    desc: 'Rekap nilai SLM (LM 1–10), ASAS, Nilai Akhir, KKTP, status ketercapaian, dan ringkasan statistik ketuntasan.',
    defaultOrientation: 'landscape',
    needsRombel: true,
    needsSubject: true,
    isCumulativeFinal: true,
  },
  {
    id: 'profil_sekolah',
    title: 'Profil Sekolah & Ringkasan Akademik',
    desc: 'Laporan identitas satuan pendidikan, NPSN/NSS, Kepala Sekolah, dan Manajer Kurikulum.',
    defaultOrientation: 'portrait',
  },
];

interface LaporanPdfModuleProps {
  onNavigate?: (tab: ActiveTab) => void;
}

export const LaporanPdfModule: React.FC<LaporanPdfModuleProps> = ({ onNavigate }) => {
  const {
    schoolProfile,
    signatureSettings,
    teacherSignatures,
    effectiveRole,
    rombels,
    subjects,
    students,
    assessments,
    competencyMappings,
    itemAssessments,
    gradeProcessings,
    currentUserProfile,
    users,
    pushToast,
  } = useSiakad();

  const [reportType, setReportType] = useState<PdfReportType>('nilai_akhir_mapel');
  const [paperSize, setPaperSize] = useState<PaperSize>('F4');
  const [orientation, setOrientation] = useState<PaperOrientation>('landscape');
  const [selectedRombelId, setSelectedRombelId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [guruMapelNama, setGuruMapelNama] = useState<string>('');
  const [guruMapelNbm, setGuruMapelNbm] = useState<string>('');
  const [formulaMode, setFormulaMode] = useState<FinalGradeFormulaMode>('kumulatif_langsung');
  const [scoreSource, setScoreSource] = useState<FinalGradeScoreSource>('auto_nilai_jadi');
  const [roundToInteger, setRoundToInteger] = useState<boolean>(true);

  useEffect(() => {
    if (!selectedRombelId && rombels.length > 0) setSelectedRombelId(rombels[0].id);
  }, [rombels, selectedRombelId]);

  useEffect(() => {
    if (!selectedSubjectId && subjects.length > 0) setSelectedSubjectId(subjects[0].id);
  }, [subjects, selectedSubjectId]);

  const currentOpt = REPORT_OPTIONS.find((o) => o.id === reportType)!;
  const selectedRombelObj = rombels.find((r) => r.id === selectedRombelId) || rombels[0];
  const selectedSubjectObj = subjects.find((s) => s.id === selectedSubjectId) || subjects[0];

  const resolvedGuruMapel = useMemo(() => {
    const matchedProc = gradeProcessings.find(
      (g) => g.rombelId === selectedRombelObj?.id && g.subjectId === selectedSubjectObj?.id && g.guruMapelNama
    );
    const matchedItem = itemAssessments.find(
      (i) => i.rombelId === selectedRombelObj?.id && i.subjectId === selectedSubjectObj?.id && i.guruMapelNama
    );
    const matchedMap = competencyMappings.find(
      (m) => m.rombelId === selectedRombelObj?.id && m.subjectId === selectedSubjectObj?.id && m.guruMapelNama
    );
    return resolveGuruMapel({
      record: matchedProc || matchedItem || matchedMap,
      subject: selectedSubjectObj,
      rombelId: selectedRombelObj?.id,
      currentUser: currentUserProfile,
      fallbackRombel: selectedRombelObj,
    });
  }, [
    gradeProcessings,
    itemAssessments,
    competencyMappings,
    selectedSubjectObj,
    selectedRombelObj,
    currentUserProfile,
  ]);

  useEffect(() => {
    setGuruMapelNama(resolvedGuruMapel.nama);
    setGuruMapelNbm(resolvedGuruMapel.nbm);
  }, [resolvedGuruMapel.nama, resolvedGuruMapel.nbm, selectedRombelId, selectedSubjectId]);

  const handleSelectReport = (id: PdfReportType) => {
    setReportType(id);
    const opt = REPORT_OPTIONS.find((o) => o.id === id);
    if (opt) setOrientation(opt.defaultOrientation);
  };

  const handleDownloadPdf = () => {
    if (currentOpt.needsRombel && !selectedRombelObj) {
      pushToast('error', 'Data rombel belum tersedia untuk dicetak.');
      return;
    }
    if (currentOpt.needsSubject && !selectedSubjectObj) {
      pushToast('error', 'Data mata pelajaran belum tersedia untuk dicetak.');
      return;
    }

    try {
      generatePdfReport({
        reportType,
        paperSize,
        orientation,
        schoolProfile,
        rombels,
        subjects,
        students,
        assessments,
        itemAssessments,
        gradeProcessings,
        competencyMappings,
        finalGradeOptions: {
          formulaMode,
          scoreSource,
          roundToInteger,
        },
        curriculumOptions: {
          targetBasis: 'tp',
          dayaSerapBasis: 'nilai_rata',
          semesterFilter: schoolProfile?.semester || 'Gasal',
          finalGradeOptions: {
            formulaMode,
            scoreSource,
            roundToInteger,
          },
        },
        curriculumScope: 'rombel',
        selectedRombelId: selectedRombelObj?.id,
        selectedSubjectId: selectedSubjectObj?.id,
        guruMapel:
          reportType === 'leger_analisis' ||
          reportType === 'nilai_akhir_mapel' ||
          reportType === 'capaian_tp_siswa'
            ? { nama: guruMapelNama.trim(), nbm: guruMapelNbm.trim() }
            : undefined,
      });
      pushToast(
        'success',
        `Dokumen PDF "${currentOpt.title}" (${paperSize} ${orientation === 'landscape' ? 'Landscape' : 'Portrait'}) berhasil dibuat.`
      );
    } catch (error) {
      console.error('Gagal mencetak PDF:', error);
      pushToast(
        'error',
        `Gagal membuat file PDF: ${error instanceof Error ? error.message : 'Terjadi kesalahan saat merender dokumen.'}`
      );
    }
  };

  const finalSubjectPreview = useMemo(
    () =>
      computeSubjectFinalGrades({
        rombel: selectedRombelObj || null,
        subject: selectedSubjectObj || null,
        students,
        itemAssessments,
        gradeProcessings,
        competencyMappings,
        options: { formulaMode, scoreSource, roundToInteger },
      }),
    [
      selectedRombelObj,
      selectedSubjectObj,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      formulaMode,
      scoreSource,
      roundToInteger,
    ]
  );

  const finalClassLedgerPreview = useMemo(
    () =>
      computeClassFinalLedger({
        rombel: selectedRombelObj || null,
        subjects,
        students,
        itemAssessments,
        gradeProcessings,
        competencyMappings,
        options: { formulaMode, scoreSource, roundToInteger },
      }),
    [
      selectedRombelObj,
      subjects,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      formulaMode,
      scoreSource,
      roundToInteger,
    ]
  );

  const curriculumPreview = useMemo(
    () =>
      computeRombelCurriculumReport({
        rombel: selectedRombelObj || null,
        subjects,
        students,
        competencyMappings,
        itemAssessments,
        gradeProcessings,
        options: {
          targetBasis: 'tp',
          dayaSerapBasis: 'nilai_rata',
          semesterFilter: schoolProfile?.semester || 'Gasal',
          finalGradeOptions: { formulaMode, scoreSource, roundToInteger },
        },
      }),
    [
      selectedRombelObj,
      subjects,
      students,
      competencyMappings,
      itemAssessments,
      gradeProcessings,
      schoolProfile?.semester,
      formulaMode,
      scoreSource,
      roundToInteger,
    ]
  );

  const legerPreviewData = useMemo(() => {
    const rombelStudents = selectedRombelObj
      ? students
          .filter((s) => s.rombelId === selectedRombelObj.id)
          .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap))
      : [];

    const subjectKktp =
      selectedRombelObj && selectedSubjectObj
        ? Number(selectedSubjectObj.kktpPerJenjang?.[getKktpKey(selectedRombelObj.tingkat)]) ||
          finalSubjectPreview.kktp ||
          75
        : finalSubjectPreview.kktp || 75;

    const legacyGraded = rombelStudents
      .map((st) =>
        assessments.find((x) => x.studentId === st.id && x.subjectId === selectedSubjectObj?.id)
      )
      .filter((x): x is Assessment => Boolean(x));

    const useLiveSlmAsas = finalSubjectPreview.hasAnyData || legacyGraded.length === 0;

    if (useLiveSlmAsas) {
      const slmNums = finalSubjectPreview.slmNumbers;
      const maxDetailedSlm = orientation === 'landscape' ? 10 : 5;
      const showDetailedSlm = slmNums.length > 0 && slmNums.length <= maxDetailedSlm;

      const scoreHeaders = [
        ...(showDetailedSlm ? slmNums.map((n) => `LM ${n}`) : []),
        'Rata SLM',
        'ASAS',
        'NA',
        'KKTP',
      ];

      const rows = finalSubjectPreview.rows.map((r, idx) => ({
        no: idx + 1,
        nis: r.nis || '-',
        nama: r.namaLengkap,
        scoreCols: [
          ...(showDetailedSlm
            ? slmNums.map((n) => {
                const sc = r.slmScores[n]?.score;
                return sc !== null && sc !== undefined ? sc : '-';
              })
            : []),
          r.rataSlm !== null ? r.rataSlm : '-',
          r.asas.score !== null ? r.asas.score : '-',
          r.nilaiAkhir !== null ? r.nilaiAkhir : '-',
          r.kktp || subjectKktp,
        ] as (string | number)[],
        status: r.status,
      }));

      const gradedCount = finalSubjectPreview.summary.siswaDinilai;

      return {
        useLiveSlmAsas: true,
        kktp: subjectKktp,
        scoreHeaders,
        totalSiswa: finalSubjectPreview.summary.totalSiswa || rombelStudents.length,
        gradedCount,
        rows: rows.slice(0, 8),
        extraCount: Math.max(0, rows.length - 8),
        avg: gradedCount > 0 ? finalSubjectPreview.summary.rataRataKelas.toFixed(1) : '0.0',
        maxVal: gradedCount > 0 ? finalSubjectPreview.summary.nilaiTertinggi : 0,
        minVal: gradedCount > 0 ? finalSubjectPreview.summary.nilaiTerendah : 0,
        tercapai: finalSubjectPreview.summary.tercapai,
        bimbingan: finalSubjectPreview.summary.perluBimbingan,
        belum: finalSubjectPreview.summary.belumTercapai,
        pctTercapai:
          gradedCount > 0 ? finalSubjectPreview.summary.persenKetuntasan.toFixed(1) : '0.0',
        footNote: `Keterangan: KKTP = ${subjectKktp} (Tercapai >= ${subjectKktp}, Perlu Bimbingan ${Math.max(0, subjectKktp - 10)}-${subjectKktp - 1}, Belum Tercapai < ${Math.max(0, subjectKktp - 10)}). Formula: ${finalSubjectPreview.formulaLabel} | Sumber: ${finalSubjectPreview.sourceModeLabel}.`,
      };
    }

    const scoreHeaders = ['TP1', 'TP2', 'TP3', 'TP4', 'STS', 'SAS', 'NA', 'KKTP'];
    const rows = rombelStudents.map((st, idx) => {
      const a = assessments.find(
        (x) => x.studentId === st.id && x.subjectId === selectedSubjectObj?.id
      );
      return {
        no: idx + 1,
        nis: st.nis || '-',
        nama: st.namaLengkap,
        scoreCols: [
          a ? a.tp1 : '-',
          a ? a.tp2 : '-',
          a ? a.tp3 : '-',
          a ? a.tp4 : '-',
          a ? a.sts : '-',
          a ? a.sas : '-',
          a ? a.nilaiAkhir : '-',
          a ? a.kktpAcuan : subjectKktp,
        ] as (string | number)[],
        status: a ? a.statusKetercapaian : 'Belum Dinilai',
      };
    });

    const avg =
      legacyGraded.length > 0
        ? (legacyGraded.reduce((acc, g) => acc + g.nilaiAkhir, 0) / legacyGraded.length).toFixed(1)
        : '0.0';
    const maxVal = legacyGraded.length > 0 ? Math.max(...legacyGraded.map((g) => g.nilaiAkhir)) : 0;
    const minVal = legacyGraded.length > 0 ? Math.min(...legacyGraded.map((g) => g.nilaiAkhir)) : 0;
    const tercapai = legacyGraded.filter((g) => g.statusKetercapaian === 'Tercapai').length;
    const bimbingan = legacyGraded.filter((g) => g.statusKetercapaian === 'Perlu Bimbingan').length;
    const belum = legacyGraded.filter((g) => g.statusKetercapaian === 'Belum Tercapai').length;
    const pctTercapai =
      legacyGraded.length > 0 ? ((tercapai / legacyGraded.length) * 100).toFixed(1) : '0.0';

    return {
      useLiveSlmAsas: false,
      kktp: subjectKktp,
      scoreHeaders,
      totalSiswa: rombelStudents.length,
      gradedCount: legacyGraded.length,
      rows: rows.slice(0, 8),
      extraCount: Math.max(0, rows.length - 8),
      avg,
      maxVal,
      minVal,
      tercapai,
      bimbingan,
      belum,
      pctTercapai,
      footNote: `Keterangan: KKTP = ${subjectKktp} (Tercapai >= ${subjectKktp}, Perlu Bimbingan ${Math.max(0, subjectKktp - 10)}-${subjectKktp - 1}, Belum Tercapai < ${Math.max(0, subjectKktp - 10)}).`,
    };
  }, [
    selectedRombelObj,
    selectedSubjectObj,
    students,
    assessments,
    finalSubjectPreview,
    orientation,
  ]);

  const isGuruMapelSigned =
    reportType === 'leger_analisis' ||
    reportType === 'nilai_akhir_mapel' ||
    reportType === 'capaian_tp_siswa';
  const isWaliSigned =
    (reportType === 'biodata_siswa' && Boolean(selectedRombelId) && Boolean(selectedRombelObj)) ||
    ((reportType === 'leger_akhir_kelas' || reportType === 'tp_tertinggi_terendah') &&
      Boolean(selectedRombelObj));
  const showThirdSigner = isGuruMapelSigned || isWaliSigned;
  const thirdSignerRole = isGuruMapelSigned
    ? 'Penyusun, Guru Mata Pelajaran'
    : 'Penyusun, Wali Kelas';
  const thirdSignerName = isGuruMapelSigned
    ? guruMapelNama.trim() || '......................................'
    : selectedRombelObj?.waliKelasNama || '......................................';
  const thirdSignerNbm = isGuruMapelSigned
    ? guruMapelNbm.trim() || '-'
    : selectedRombelObj?.waliKelasNbm || '-';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Pusat Cetak Laporan PDF (F4 / A4)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Hasilkan dokumen PDF vektor siap cetak dengan Kop Surat resmi, tabel berbingkai standar cetak, ringkasan analisis, blok tanda tangan Kepala Sekolah &amp; Manajer Kurikulum (NBM), serta ukuran kertas F4 Folio (215×330mm) atau A4 (210×297mm).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onNavigate && canAccessTab(effectiveRole, 'ttd_cap') && (
            <button
              type="button"
              onClick={() => onNavigate('ttd_cap')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-navy-800 dark:text-navy-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Stamp className="w-4 h-4" />
              Atur TTD &amp; Cap
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Unduh Laporan PDF ({paperSize})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Report Configurator */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">1. Pilih Jenis Laporan</h2>
            <div className="space-y-2">
              {REPORT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectReport(opt.id)}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                    reportType === opt.id
                      ? 'border-navy-800 dark:border-navy-400 bg-navy-50/60 dark:bg-navy-900/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <FileText
                      className={`w-4 h-4 shrink-0 ${
                        reportType === opt.id ? 'text-navy-700 dark:text-navy-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{opt.title}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 pl-6 leading-relaxed">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">2. Pengaturan Kertas &amp; Cakupan</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Ukuran Kertas</label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(['F4', 'A4'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPaperSize(sz)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        paperSize === sz
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] font-mono text-slate-400 mt-1">
                  {paperSize === 'F4' ? '215 × 330 mm (Folio)' : '210 × 297 mm (ISO A4)'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Orientasi</label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {([
                    { k: 'portrait', l: 'Portrait' },
                    { k: 'landscape', l: 'Landscape' },
                  ] as const).map((o) => (
                    <button
                      key={o.k}
                      type="button"
                      onClick={() => setOrientation(o.k)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        orientation === o.k
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {o.l}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {currentOpt.needsRombel && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Filter Rombel
                </label>
                <select
                  value={selectedRombelId}
                  onChange={(e) => setSelectedRombelId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                >
                  {reportType === 'biodata_siswa' && (
                    <option value="">Seluruh Rombel ({students.length} Siswa)</option>
                  )}
                  {rombels.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.namaRombel} — Kelas {r.tingkat} (Wali: {r.waliKelasNama || '-'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {currentOpt.needsSubject && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Mata Pelajaran
                  </label>
                  <select
                    value={selectedSubjectId}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        [{s.kodeMapel}] {s.namaMapel}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Guru Mapel Penandatangan */}
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800 dark:text-navy-300">
                      <UserCheck className="w-3.5 h-3.5" />
                      Guru Mapel Penandatangan
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {resolvedGuruMapel.source}
                    </span>
                  </div>

                  {users.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const u = users.find((x) => x.uid === e.target.value);
                        if (u) {
                          setGuruMapelNama(u.displayName || '');
                          setGuruMapelNbm(u.nbm || '');
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                    >
                      <option value="">Isi cepat dari daftar pengguna...</option>
                      {users.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} {u.nbm ? `(NBM. ${u.nbm})` : ''}
                        </option>
                      ))}
                    </select>
                  )}

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Nama Guru Mapel
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={guruMapelNama}
                      onChange={(e) => setGuruMapelNama(e.target.value)}
                      placeholder="Nama lengkap & gelar guru mapel"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      NBM / NIP
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={guruMapelNbm}
                      onChange={(e) => setGuruMapelNbm(e.target.value)}
                      placeholder="NBM guru mapel"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </div>
                </div>
              </div>
            )}

            {currentOpt.isCumulativeFinal && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                <p className="text-xs font-semibold text-navy-800 dark:text-navy-300">
                  Pengaturan Rumus Kumulatif SLM + ASAS
                </p>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Metode Rata-Rata
                  </label>
                  <select
                    value={formulaMode}
                    onChange={(e) => setFormulaMode(e.target.value as FinalGradeFormulaMode)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    <option value="kumulatif_langsung">Kumulatif: (Σ SLM + ASAS) ÷ N</option>
                    <option value="rata_slm_dan_asas">Berimbang: (Rata SLM + ASAS) ÷ 2</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Sumber Nilai Komponen
                  </label>
                  <select
                    value={scoreSource}
                    onChange={(e) => setScoreSource(e.target.value as FinalGradeScoreSource)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    <option value="auto_nilai_jadi">Nilai Jadi (R/P) → Nilai Asli</option>
                    <option value="nilai_asli_only">Nilai Asli Murni Butir Soal</option>
                  </select>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={roundToInteger}
                    onChange={(e) => setRoundToInteger(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-navy-800"
                  />
                  <span>Bulatkan ke bilangan bulat</span>
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Right: 100% Matching Print Paper Preview (always crisp white paper) */}
        <div className="lg:col-span-8 bg-slate-200/80 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 mb-3">
            <span className="font-semibold">
              Pratinjau Dokumen · {paperSize} ({orientation === 'landscape' ? 'Landscape' : 'Portrait'})
              <span className="font-normal text-slate-500 dark:text-slate-400">
                {' '}
                · Pengesahan:{' '}
                <strong className="text-navy-800 dark:text-navy-300">
                  {signatureSettings?.mode === 'digital' ? 'TTD & Cap Digital' : 'Manual (Basah)'}
                </strong>
              </span>
            </span>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 text-navy-700 dark:text-navy-300 hover:text-navy-900 dark:hover:text-navy-200 font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / Unduh Sekarang
            </button>
          </div>

          <div className="bg-white text-[#0f152a] border border-slate-300 rounded shadow-md px-5 py-6 sm:px-8 sm:py-7 min-h-[540px] flex flex-col justify-between overflow-x-auto">
            <div
              className={orientation === 'landscape' ? 'min-w-[660px]' : 'min-w-[560px]'}
              style={{ fontFamily: '"Times New Roman", Times, serif' }}
            >
              {/* Official Vector Kop Surat matching Profil_Sekolah_A4_86130973.pdf */}
              <OfficialKopSurat logoUrl={schoolProfile?.logoUrl} compact />

              {/* Report Title & Subtitle */}
              <div className="text-center mt-6 mb-4">
                <p className="text-[13.5px] sm:text-[15px] font-bold uppercase tracking-[0.01em] text-[#0f152a]">
                  {reportType === 'profil_sekolah'
                    ? 'LAPORAN PROFIL SEKOLAH & RINGKASAN AKADEMIK'
                    : currentOpt.title}
                </p>
                <p className="text-[11.5px] sm:text-[12.5px] text-[#334153] mt-1">
                  {reportType === 'profil_sekolah'
                    ? 'Data Induk Satuan Pendidikan Kurikulum Merdeka'
                    : (reportType === 'leger_analisis' ||
                        reportType === 'nilai_akhir_mapel' ||
                        reportType === 'capaian_tp_siswa') &&
                      selectedRombelObj &&
                      selectedSubjectObj
                    ? `Rombel: ${selectedRombelObj.namaRombel} (Kelas ${selectedRombelObj.tingkat} / Fase ${selectedRombelObj.fase})  •  Mapel: ${selectedSubjectObj.namaMapel}${
                        guruMapelNama.trim() ? `  •  Guru Mapel: ${guruMapelNama.trim()}` : ''
                      }  •  KKTP ${reportType === 'leger_analisis' ? legerPreviewData.kktp : finalSubjectPreview.kktp}`
                    : (reportType === 'biodata_siswa' ||
                        reportType === 'leger_akhir_kelas' ||
                        reportType === 'tp_tertinggi_terendah' ||
                        reportType === 'target_daya_serap') &&
                      selectedRombelObj
                    ? `Rombel: ${selectedRombelObj.namaRombel} (Kelas ${selectedRombelObj.tingkat} / Fase ${selectedRombelObj.fase})  •  Wali Kelas: ${selectedRombelObj.waliKelasNama}`
                    : `Tahun Pelajaran ${schoolProfile?.tahunPelajaran || '2026/2027'}  •  Semester ${schoolProfile?.semester || 'Gasal'}`}
                </p>
              </div>

              {/* Primary Table (Office Steel Blue #4F81BD / #DBE5F1 / #95B3D7) */}
              {reportType === 'nilai_akhir_mapel' ? (
                <>
                  <table className="w-full border-collapse text-[9.5px]">
                    <thead>
                      <tr className="bg-[#4f81bd] text-white">
                        {[
                          'No',
                          'NIS',
                          'Nama Peserta Didik',
                          ...(finalSubjectPreview.slmNumbers.length > 0
                            ? finalSubjectPreview.slmNumbers.slice(0, 4).map((n) => `LM ${n}`)
                            : ['SLM']),
                          'Rata SLM',
                          'ASAS',
                          'NA',
                          'Status',
                          'TP Tertinggi',
                          'TP Terendah',
                        ].map((h) => (
                          <th
                            key={h}
                            className="border border-[#4f81bd] px-1.5 py-1.5 font-bold text-center leading-tight"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {finalSubjectPreview.rows.slice(0, 6).length > 0 ? (
                        finalSubjectPreview.rows.slice(0, 6).map((r, i) => (
                          <tr
                            key={r.studentId}
                            className={i % 2 === 1 ? 'bg-[#dbe5f2]' : 'bg-white'}
                          >
                            <td className="border border-[#95b3d7] px-1 py-1.5 text-center font-bold">
                              {i + 1}
                            </td>
                            <td className="border border-[#95b3d7] px-1 py-1.5 text-center">
                              {r.nis || '-'}
                            </td>
                            <td className="border border-[#95b3d7] px-1.5 py-1.5 text-left">
                              {r.namaLengkap}
                            </td>
                            {(finalSubjectPreview.slmNumbers.length > 0
                              ? finalSubjectPreview.slmNumbers.slice(0, 4)
                              : [0]
                            ).map((n) => (
                              <td
                                key={n}
                                className="border border-[#95b3d7] px-1 py-1.5 text-center"
                              >
                                {n > 0 &&
                                r.slmScores[n]?.score !== null &&
                                r.slmScores[n]?.score !== undefined
                                  ? r.slmScores[n].score
                                  : '-'}
                              </td>
                            ))}
                            <td className="border border-[#95b3d7] px-1 py-1.5 text-center">
                              {r.rataSlm ?? '-'}
                            </td>
                            <td className="border border-[#95b3d7] px-1 py-1.5 text-center">
                              {r.asas.score ?? '-'}
                            </td>
                            <td className="border border-[#95b3d7] px-1 py-1.5 text-center font-bold">
                              {r.nilaiAkhir ?? '-'}
                            </td>
                            <td className="border border-[#95b3d7] px-1.5 py-1.5 text-left font-bold leading-snug">
                              {r.status}
                            </td>
                            <td className="border border-[#95b3d7] px-1.5 py-1.5 text-left text-[8.3px] leading-snug text-emerald-900">
                              {r.tpTertinggi
                                ? `${r.tpTertinggi.kodeTp} (${r.tpTertinggi.nilai}) — ${r.capaianTertinggiText}`
                                : '-'}
                            </td>
                            <td
                              className={`border border-[#95b3d7] px-1.5 py-1.5 text-left text-[8.3px] leading-snug ${
                                r.tpTerendah && r.tpTerendah.nilai < r.kktp
                                  ? 'text-red-800'
                                  : 'text-[#1e293a]'
                              }`}
                            >
                              {r.tpTerendah
                                ? `${r.tpTerendah.kodeTp} (${r.tpTerendah.nilai}) — ${r.capaianTerendahText}`
                                : r.tpTertinggi
                                  ? 'Hanya 1 TP terukur'
                                  : '-'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr className="bg-[#dbe5f1]">
                          <td
                            colSpan={Math.max(10, Math.min(4, finalSubjectPreview.slmNumbers.length) + 9)}
                            className="border border-[#95b3d7] py-4 text-center text-slate-600"
                          >
                            Belum ada data peserta didik pada rombel ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  {finalSubjectPreview.rows.length > 6 && (
                    <p className="text-[9.5px] text-slate-500 mt-1 text-right italic">
                      + {finalSubjectPreview.rows.length - 6} siswa &amp; seluruh LM tercetak lengkap pada file PDF
                    </p>
                  )}

                  <table className="w-full border-collapse text-[10px] mt-4">
                    <thead>
                      <tr className="bg-[#c0504d] text-white">
                        {[
                          'Ringkasan Nilai Akhir',
                          'Rata SLM',
                          'Rata ASAS',
                          'Rata Akhir',
                          'Tertinggi',
                          'Terendah',
                          'Tercapai',
                          '% Ketuntasan',
                        ].map((h) => (
                          <th
                            key={h}
                            className="border border-[#c0504d] px-1.5 py-1.5 font-bold text-center leading-tight"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold text-[#0f162a]">
                        <td className="border border-[#d99594] bg-white px-2 py-1.5 text-left">
                          {finalSubjectPreview.summary.siswaDinilai} dari{' '}
                          {finalSubjectPreview.summary.totalSiswa} siswa dinilai
                        </td>
                        <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                          {finalSubjectPreview.summary.rataRataSlmKelas ?? '-'}
                        </td>
                        <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                          {finalSubjectPreview.summary.rataRataAsasKelas ?? '-'}
                        </td>
                        <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                          {finalSubjectPreview.summary.rataRataKelas}
                        </td>
                        <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                          {finalSubjectPreview.summary.nilaiTertinggi}
                        </td>
                        <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                          {finalSubjectPreview.summary.nilaiTerendah}
                        </td>
                        <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                          {finalSubjectPreview.summary.tercapai}
                        </td>
                        <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                          {finalSubjectPreview.summary.persenKetuntasan}%
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  {(finalSubjectPreview.summary.classTpTertinggi ||
                    finalSubjectPreview.summary.classTpTerendah) && (
                    <p className="text-[9px] text-[#1e293a] mt-1.5 leading-snug">
                      {finalSubjectPreview.summary.classTpTertinggi && (
                        <span>
                          <strong>TP Tertinggi Kelas:</strong>{' '}
                          {finalSubjectPreview.summary.classTpTertinggi.kodeTp} (
                          {finalSubjectPreview.summary.classTpTertinggi.rataNilai})
                        </span>
                      )}
                      {finalSubjectPreview.summary.classTpTertinggi &&
                        finalSubjectPreview.summary.classTpTerendah &&
                        '  •  '}
                      {finalSubjectPreview.summary.classTpTerendah && (
                        <span>
                          <strong>TP Terendah Kelas:</strong>{' '}
                          {finalSubjectPreview.summary.classTpTerendah.kodeTp} (
                          {finalSubjectPreview.summary.classTpTerendah.rataNilai})
                        </span>
                      )}
                    </p>
                  )}
                  <p className="text-[9px] text-[#334154] italic mt-1">
                    Rumus: {finalSubjectPreview.formulaLabel} • Sumber: {finalSubjectPreview.sourceModeLabel}
                  </p>
                </>
              ) : reportType === 'capaian_tp_siswa' ? (
                (() => {
                  const tpCols = finalSubjectPreview.summary.classTpList;
                  const maxPreviewTp = orientation === 'landscape' ? 8 : 5;
                  const visibleTps = tpCols.slice(0, maxPreviewTp);
                  const hiddenTpCount = Math.max(0, tpCols.length - visibleTps.length);
                  const kktpVal = finalSubjectPreview.kktp || 75;
                  const tpBelowKktp = tpCols.filter((t) => t.rataNilai < kktpVal).length;
                  const avgPersenTuntas =
                    tpCols.length > 0
                      ? (
                          tpCols.reduce((acc, t) => acc + t.persenTuntas, 0) / tpCols.length
                        ).toFixed(1)
                      : '0.0';
                  const studentsWithTp = finalSubjectPreview.rows.filter(
                    (r) => r.tpScores.length > 0
                  ).length;

                  return (
                    <>
                      <table className="w-full border-collapse text-[9.5px]">
                        <thead>
                          <tr className="bg-[#4f81bd] text-white">
                            {[
                              'No',
                              'NIS',
                              'Nama Peserta Didik',
                              ...(visibleTps.length > 0
                                ? visibleTps.map((t) => t.kodeTp)
                                : ['Nilai TP']),
                              'Rata TP',
                              'Tuntas TP',
                              'NA',
                              'Status',
                            ].map((h) => (
                              <th
                                key={h}
                                className="border border-[#4f81bd] px-1.5 py-1.5 font-bold text-center leading-tight"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {finalSubjectPreview.rows.slice(0, 7).length > 0 ? (
                            <>
                              {finalSubjectPreview.rows.slice(0, 7).map((r, i) => {
                                const byCode = new Map(r.tpScores.map((t) => [t.kodeTp, t]));
                                const tpCount = r.tpScores.length;
                                const rataTp =
                                  tpCount > 0
                                    ? Math.round(
                                        (r.tpScores.reduce((acc, t) => acc + t.nilai, 0) / tpCount) *
                                          10
                                      ) / 10
                                    : null;
                                const tuntasTp = r.tpScores.filter((t) => t.nilai >= kktpVal).length;
                                return (
                                  <tr
                                    key={r.studentId}
                                    className={i % 2 === 1 ? 'bg-[#dbe5f2]' : 'bg-white'}
                                  >
                                    <td className="border border-[#95b3d7] px-1 py-1.5 text-center font-bold">
                                      {i + 1}
                                    </td>
                                    <td className="border border-[#95b3d7] px-1 py-1.5 text-center">
                                      {r.nis || '-'}
                                    </td>
                                    <td className="border border-[#95b3d7] px-1.5 py-1.5 text-left">
                                      {r.namaLengkap}
                                    </td>
                                    {visibleTps.length > 0 ? (
                                      visibleTps.map((tp) => {
                                        const val = byCode.get(tp.kodeTp)?.nilai;
                                        return (
                                          <td
                                            key={tp.kodeTp}
                                            className={`border border-[#95b3d7] px-1 py-1.5 text-center ${
                                              val === undefined
                                                ? ''
                                                : val < kktpVal
                                                  ? 'text-red-700 font-bold'
                                                  : 'text-emerald-800'
                                            }`}
                                          >
                                            {val !== undefined ? val : '-'}
                                          </td>
                                        );
                                      })
                                    ) : (
                                      <td className="border border-[#95b3d7] px-1 py-1.5 text-center">
                                        -
                                      </td>
                                    )}
                                    <td className="border border-[#95b3d7] px-1 py-1.5 text-center font-bold">
                                      {rataTp !== null ? rataTp : '-'}
                                    </td>
                                    <td className="border border-[#95b3d7] px-1 py-1.5 text-center">
                                      {tpCount > 0 ? `${tuntasTp}/${tpCount}` : '-'}
                                    </td>
                                    <td className="border border-[#95b3d7] px-1 py-1.5 text-center font-bold">
                                      {r.nilaiAkhir ?? '-'}
                                    </td>
                                    <td className="border border-[#95b3d7] px-1.5 py-1.5 text-left font-bold leading-snug">
                                      {r.status}
                                    </td>
                                  </tr>
                                );
                              })}
                              {visibleTps.length > 0 && (
                                <tr className="bg-[#f2dbdb] font-bold text-[#0f162a]">
                                  <td
                                    colSpan={3}
                                    className="border border-[#d99594] px-2 py-1.5 text-left"
                                  >
                                    Rata-Rata Kelas per TP
                                  </td>
                                  {visibleTps.map((tp) => (
                                    <td
                                      key={`avg-${tp.kodeTp}`}
                                      className="border border-[#d99594] px-1 py-1.5 text-center"
                                    >
                                      {tp.rataNilai}
                                    </td>
                                  ))}
                                  <td className="border border-[#d99594] px-1 py-1.5 text-center">
                                    -
                                  </td>
                                  <td className="border border-[#d99594] px-1 py-1.5 text-center">
                                    -
                                  </td>
                                  <td className="border border-[#d99594] px-1 py-1.5 text-center">
                                    {finalSubjectPreview.summary.siswaDinilai > 0
                                      ? finalSubjectPreview.summary.rataRataKelas
                                      : '-'}
                                  </td>
                                  <td className="border border-[#d99594] px-1.5 py-1.5 text-left">
                                    {finalSubjectPreview.summary.persenKetuntasan}% Tuntas
                                  </td>
                                </tr>
                              )}
                            </>
                          ) : (
                            <tr className="bg-[#dbe5f1]">
                              <td
                                colSpan={Math.max(8, visibleTps.length + 7)}
                                className="border border-[#95b3d7] py-4 text-center text-slate-600"
                              >
                                Belum ada data peserta didik atau skor butir soal per TP pada mapel ini.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                      {(finalSubjectPreview.rows.length > 7 || hiddenTpCount > 0) && (
                        <p className="text-[9.5px] text-slate-500 mt-1 text-right italic">
                          {finalSubjectPreview.rows.length > 7
                            ? `+ ${finalSubjectPreview.rows.length - 7} siswa lainnya`
                            : ''}
                          {finalSubjectPreview.rows.length > 7 && hiddenTpCount > 0 ? ' & ' : ''}
                          {hiddenTpCount > 0 ? `+ ${hiddenTpCount} TP lainnya` : ''} serta tabel lengkap deskripsi tiap TP akan tercetak otomatis pada file PDF
                        </p>
                      )}

                      <table className="w-full border-collapse text-[10px] mt-4">
                        <thead>
                          <tr className="bg-[#c0504d] text-white">
                            {[
                              'Ringkasan Capaian Nilai TP',
                              'Jml TP',
                              'TP Tertinggi',
                              'TP Terendah',
                              'TP < KKTP',
                              'Rata % Tuntas TP',
                            ].map((h) => (
                              <th
                                key={h}
                                className="border border-[#c0504d] px-1.5 py-1.5 font-bold text-center leading-tight"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="font-bold text-[#0f162a]">
                            <td className="border border-[#d99594] bg-white px-2 py-1.5 text-left">
                              {studentsWithTp} dari {finalSubjectPreview.summary.totalSiswa} siswa terdata TP
                            </td>
                            <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                              {tpCols.length} TP
                            </td>
                            <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                              {finalSubjectPreview.summary.classTpTertinggi
                                ? `${finalSubjectPreview.summary.classTpTertinggi.kodeTp} (${finalSubjectPreview.summary.classTpTertinggi.rataNilai})`
                                : '-'}
                            </td>
                            <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                              {finalSubjectPreview.summary.classTpTerendah
                                ? `${finalSubjectPreview.summary.classTpTerendah.kodeTp} (${finalSubjectPreview.summary.classTpTerendah.rataNilai})`
                                : '-'}
                            </td>
                            <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                              {tpBelowKktp} TP
                            </td>
                            <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                              {avgPersenTuntas}%
                            </td>
                          </tr>
                        </tbody>
                      </table>
                      <p className="text-[8.8px] text-[#334154] italic mt-2">
                        Keterangan: Nilai tiap TP dihitung dari persentase skor perolehan seluruh butir soal SLM &amp; ASAS berlabel kode TP. Acuan KKTP = {kktpVal} (hijau &ge; {kktpVal}, merah &lt; {kktpVal}).
                      </p>
                    </>
                  );
                })()
              ) : reportType === 'leger_akhir_kelas' ? (
                <>
                  <table className="w-full border-collapse text-[9.5px]">
                    <thead>
                      <tr className="bg-[#4f81bd] text-white">
                        <th className="border border-[#4f81bd] px-1 py-1.5 font-bold text-center">No</th>
                        <th className="border border-[#4f81bd] px-1.5 py-1.5 font-bold text-left">
                          Nama Peserta Didik
                        </th>
                        {finalClassLedgerPreview.subjectColumns.slice(0, 8).map((c) => (
                          <th
                            key={c.subject.id}
                            className="border border-[#4f81bd] px-1 py-1.5 font-bold text-center whitespace-nowrap"
                          >
                            {c.subject.kodeMapel}
                          </th>
                        ))}
                        <th className="border border-[#4f81bd] px-1.5 py-1.5 font-bold text-center">
                          Rata
                        </th>
                        <th className="border border-[#4f81bd] px-1.5 py-1.5 font-bold text-center">
                          Rank
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {finalClassLedgerPreview.rows.slice(0, 8).map((r, i) => (
                        <tr
                          key={r.studentId}
                          className={i % 2 === 1 ? 'bg-[#dbe5f2]' : 'bg-white'}
                        >
                          <td className="border border-[#95b3d7] px-1 py-1.5 text-center font-bold">
                            {i + 1}
                          </td>
                          <td className="border border-[#95b3d7] px-1.5 py-1.5 text-left">
                            {r.namaLengkap}
                          </td>
                          {finalClassLedgerPreview.subjectColumns.slice(0, 8).map((c) => (
                            <td
                              key={c.subject.id}
                              className="border border-[#95b3d7] px-1 py-1.5 text-center"
                            >
                              {r.scoresBySubjectId[c.subject.id]?.nilaiAkhir ?? '-'}
                            </td>
                          ))}
                          <td className="border border-[#95b3d7] px-1.5 py-1.5 text-center font-bold">
                            {r.rataRataSemuaMapel ?? '-'}
                          </td>
                          <td className="border border-[#95b3d7] px-1.5 py-1.5 text-center font-bold">
                            {r.peringkat ?? '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {(finalClassLedgerPreview.rows.length > 8 ||
                    finalClassLedgerPreview.subjectColumns.length > 8) && (
                    <p className="text-[9.5px] text-slate-500 mt-1 text-right italic">
                      Seluruh {finalClassLedgerPreview.rows.length} siswa &amp;{' '}
                      {finalClassLedgerPreview.subjectColumns.length} mata pelajaran tercetak lengkap pada file PDF
                    </p>
                  )}
                </>
              ) : reportType === 'tp_tertinggi_terendah' ? (
                <>
                  <table className="w-full border-collapse text-[9.2px]">
                    <thead>
                      <tr className="bg-[#4f81bd] text-white">
                        {[
                          'No',
                          'Kode',
                          'Mata Pelajaran',
                          'KKTP',
                          'Jml TP',
                          'Rata',
                          'TP Tertinggi Kelas',
                          'TP Terendah Kelas',
                          'Selisih',
                        ].map((h) => (
                          <th
                            key={h}
                            className="border border-[#4f81bd] px-1.5 py-1.5 font-bold text-center leading-tight"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {finalClassLedgerPreview.subjectColumns.length > 0 ? (
                        finalClassLedgerPreview.subjectColumns.map((col, i) => (
                          <tr
                            key={col.subject.id}
                            className={i % 2 === 1 ? 'bg-[#dbe5f2]' : 'bg-white'}
                          >
                            <td className="border border-[#95b3d7] px-1 py-1 text-center font-bold">
                              {i + 1}
                            </td>
                            <td className="border border-[#95b3d7] px-1 py-1 text-center font-bold">
                              {col.subject.kodeMapel}
                            </td>
                            <td className="border border-[#95b3d7] px-1.5 py-1 text-left font-medium">
                              {col.subject.namaMapel}
                            </td>
                            <td className="border border-[#95b3d7] px-1 py-1 text-center">
                              {col.kktp}
                            </td>
                            <td className="border border-[#95b3d7] px-1 py-1 text-center">
                              {col.totalTpDinilai > 0 ? col.totalTpDinilai : '-'}
                            </td>
                            <td className="border border-[#95b3d7] px-1 py-1 text-center font-bold">
                              {col.rataRataMapel ?? '-'}
                            </td>
                            <td className="border border-[#95b3d7] px-1.5 py-1 text-left text-[8.5px] leading-snug text-emerald-900">
                              {col.classTpTertinggi
                                ? `${col.classTpTertinggi.kodeTp} (${col.classTpTertinggi.rataNilai}) — ${col.classTpTertinggi.deskripsi}`
                                : 'Belum ada data TP'}
                            </td>
                            <td
                              className={`border border-[#95b3d7] px-1.5 py-1 text-left text-[8.5px] leading-snug ${
                                col.classTpTerendah && col.classTpTerendah.rataNilai < col.kktp
                                  ? 'text-red-800 font-medium'
                                  : 'text-[#1e293a]'
                              }`}
                            >
                              {col.classTpTerendah
                                ? `${col.classTpTerendah.kodeTp} (${col.classTpTerendah.rataNilai}) — ${col.classTpTerendah.deskripsi}`
                                : col.classTpTertinggi
                                  ? 'Hanya 1 TP terukur'
                                  : '-'}
                            </td>
                            <td className="border border-[#95b3d7] px-1 py-1 text-center font-bold">
                              {col.selisihTp ?? '-'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr className="bg-[#dbe5f1]">
                          <td
                            colSpan={9}
                            className="border border-[#95b3d7] py-4 text-center text-slate-600"
                          >
                            Belum ada mata pelajaran aktif pada rombel ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  <p className="text-[9px] text-slate-500 mt-1.5 italic">
                    Dilengkapi tabel ringkasan statistik &amp; matriks TP tertinggi/terendah per peserta didik pada file PDF siap cetak.
                  </p>
                </>
              ) : reportType === 'target_daya_serap' ? (
                <>
                  <table className="w-full border-collapse text-[9.2px]">
                    <thead>
                      <tr className="bg-[#4f81bd] text-white">
                        {[
                          'No',
                          'Mata Pelajaran',
                          'KKTP',
                          'TP (L/T)',
                          'PTK %',
                          'Rata (NR)',
                          'Tuntas %',
                          'Daya Serap',
                          'Taraf Serap',
                          'Skala 10',
                          'Predikat',
                        ].map((h) => (
                          <th
                            key={h}
                            className="border border-[#4f81bd] px-1.5 py-1.5 font-bold text-center leading-tight"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {curriculumPreview.rows.map((r, i) => (
                        <tr
                          key={r.subject.id}
                          className={i % 2 === 1 ? 'bg-[#dbe5f2]' : 'bg-white'}
                        >
                          <td className="border border-[#95b3d7] px-1 py-1 text-center font-bold">
                            {i + 1}
                          </td>
                          <td className="border border-[#95b3d7] px-2 py-1 text-left font-medium">
                            {r.subject.namaMapel}
                          </td>
                          <td className="border border-[#95b3d7] px-1 py-1 text-center">
                            {r.kktp}
                          </td>
                          <td className="border border-[#95b3d7] px-1 py-1 text-center">
                            {r.terlaksanaBasisCount}/{r.targetBasisCount}
                          </td>
                          <td className="border border-[#95b3d7] px-1 py-1 text-center font-bold">
                            {r.ptkPersen}%
                          </td>
                          <td className="border border-[#95b3d7] px-1 py-1 text-center">
                            {r.siswaDinilai > 0 ? r.nilaiRataKelas : '-'}
                          </td>
                          <td className="border border-[#95b3d7] px-1 py-1 text-center">
                            {r.siswaDinilai > 0 ? `${r.ketuntasanKktpPersen}%` : '-'}
                          </td>
                          <td className="border border-[#95b3d7] px-1 py-1 text-center font-bold">
                            {r.siswaDinilai > 0 ? `${r.dayaSerapAcuanPersen}%` : '-'}
                          </td>
                          <td className="border border-[#95b3d7] px-1 py-1 text-center font-bold">
                            {r.siswaDinilai > 0 ? `${r.tarafSerapPersen}%` : '-'}
                          </td>
                          <td className="border border-[#95b3d7] px-1 py-1 text-center">
                            {r.siswaDinilai > 0 ? r.tarafSerapSkala10.toFixed(2) : '-'}
                          </td>
                          <td className="border border-[#95b3d7] px-1.5 py-1 text-center font-bold">
                            {r.predikat !== '-' ? `${r.predikat} (${r.kategori})` : '-'}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#f2dbdb] font-bold text-[#0f162a]">
                        <td className="border border-[#d99594] px-1 py-1" />
                        <td className="border border-[#d99594] px-2 py-1 text-left">
                          RATA-RATA / TOTAL ROMBEL
                        </td>
                        <td className="border border-[#d99594] px-1 py-1 text-center">-</td>
                        <td className="border border-[#d99594] px-1 py-1 text-center">
                          {curriculumPreview.summary.totalTerlaksanaBasis}/
                          {curriculumPreview.summary.totalTargetBasis}
                        </td>
                        <td className="border border-[#d99594] px-1 py-1 text-center">
                          {curriculumPreview.summary.rataPtkPersen}%
                        </td>
                        <td className="border border-[#d99594] px-1 py-1 text-center">
                          {curriculumPreview.summary.rataNilaiKelas}
                        </td>
                        <td className="border border-[#d99594] px-1 py-1 text-center">
                          {curriculumPreview.summary.rataKetuntasanKktpPersen}%
                        </td>
                        <td className="border border-[#d99594] px-1 py-1 text-center">
                          {curriculumPreview.summary.rataDayaSerapAcuanPersen}%
                        </td>
                        <td className="border border-[#d99594] px-1 py-1 text-center">
                          {curriculumPreview.summary.rataTarafSerapPersen}%
                        </td>
                        <td className="border border-[#d99594] px-1 py-1 text-center">
                          {curriculumPreview.summary.rataTarafSerapSkala10.toFixed(2)}
                        </td>
                        <td className="border border-[#d99594] px-1.5 py-1 text-center">
                          {curriculumPreview.summary.predikatKeseluruhan}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[8.8px] text-[#334154] italic mt-2">
                    Acuan Regulasi: PP 57/2021 jo. PP 4/2022, Permendikbudristek 16/2022, 21/2022 (KKTP), 12/2024 &amp; PPA BSKAP 2024. {curriculumPreview.formulaLabel}
                  </p>
                </>
              ) : reportType === 'leger_analisis' ? (
                <>
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr className="bg-[#4f81bd] text-white">
                        {[
                          'No',
                          'NIS',
                          'Nama Peserta Didik',
                          ...legerPreviewData.scoreHeaders,
                          'Status Ketercapaian',
                        ].map((h) => (
                          <th
                            key={h}
                            className="border border-[#4f81bd] px-1.5 py-1.5 font-bold text-center leading-tight"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {legerPreviewData.rows.length > 0 ? (
                        legerPreviewData.rows.map((r, i) => (
                          <tr
                            key={`${r.nis}-${r.no}`}
                            className={i % 2 === 1 ? 'bg-[#dbe5f2]' : 'bg-white'}
                          >
                            <td className="border border-[#95b3d7] px-1.5 py-1.5 text-center font-bold">{r.no}</td>
                            <td className="border border-[#95b3d7] px-1.5 py-1.5 text-center">{r.nis}</td>
                            <td className="border border-[#95b3d7] px-2.5 py-1.5 text-left">{r.nama}</td>
                            {r.scoreCols.map((val, colIdx) => {
                              const isNaCol = legerPreviewData.scoreHeaders[colIdx] === 'NA';
                              return (
                                <td
                                  key={`${r.no}-col-${colIdx}`}
                                  className={`border border-[#95b3d7] px-1.5 py-1.5 text-center ${
                                    isNaCol ? 'font-bold' : ''
                                  }`}
                                >
                                  {val}
                                </td>
                              );
                            })}
                            <td className="border border-[#95b3d7] px-2.5 py-1.5 text-left font-bold">{r.status}</td>
                          </tr>
                        ))
                      ) : (
                        <tr className="bg-[#dbe5f1]">
                          <td
                            colSpan={4 + legerPreviewData.scoreHeaders.length}
                            className="border border-[#95b3d7] py-4 text-center text-slate-600"
                          >
                            Belum ada data peserta didik pada rombel ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  {legerPreviewData.extraCount > 0 && (
                    <p className="text-[9.5px] text-slate-500 mt-1 text-right italic">
                      + {legerPreviewData.extraCount} siswa lainnya akan tercetak lengkap pada file PDF
                    </p>
                  )}

                  {/* Summary Table (Office Crimson Red Accent 2: #C0504D / #F2DBDB / #D99594) */}
                  <table className="w-full border-collapse text-[10px] mt-4">
                    <thead>
                      <tr className="bg-[#c0504d] text-white">
                        {[
                          'Ringkasan Analisis Hasil Belajar',
                          'Nilai Rata-rata',
                          'Tertinggi',
                          'Terendah',
                          'Tercapai',
                          'Perlu Bimbingan',
                          'Belum Tercapai',
                          '% Ketuntasan',
                        ].map((h) => (
                          <th
                            key={h}
                            className="border border-[#c0504d] px-1.5 py-1.5 font-bold text-center leading-tight"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold text-[#0f162a]">
                        <td className="border border-[#d99594] bg-white px-2 py-1.5 text-left">
                          {legerPreviewData.gradedCount} dari {legerPreviewData.totalSiswa} siswa dinilai
                        </td>
                        <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                          {legerPreviewData.avg}
                        </td>
                        <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                          {legerPreviewData.maxVal}
                        </td>
                        <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                          {legerPreviewData.minVal}
                        </td>
                        <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                          {legerPreviewData.tercapai}
                        </td>
                        <td className="border border-[#d99594] bg-[#f2dbdb] px-1.5 py-1.5 text-center">
                          {legerPreviewData.bimbingan}
                        </td>
                        <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                          {legerPreviewData.belum}
                        </td>
                        <td className="border border-[#d99594] bg-white px-1.5 py-1.5 text-center">
                          {legerPreviewData.pctTercapai}%
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[8.8px] text-[#334154] italic mt-2">
                    {legerPreviewData.footNote}
                  </p>
                </>
              ) : reportType === 'profil_sekolah' ? (
                <table className="w-full border-collapse text-[11.5px]">
                  <thead>
                    <tr className="bg-[#4f82bc] text-white">
                      <th className="border border-[#93b2d6] px-2.5 py-2 font-bold text-center w-[31%]">
                        Atribut Data Induk
                      </th>
                      <th className="border border-[#93b2d6] px-2.5 py-2 font-bold text-center">
                        Keterangan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['Nama Satuan Pendidikan', schoolProfile?.namaSekolah || '-'],
                      ['NPSN / NSS', `${schoolProfile?.npsn || '-'} / ${schoolProfile?.nss || '-'}`],
                      [
                        'Alamat Lengkap',
                        [
                          schoolProfile?.alamatLengkap,
                          schoolProfile?.kelurahan ? `Kel. ${schoolProfile.kelurahan}` : '',
                          schoolProfile?.kecamatan ? `Kec. ${schoolProfile.kecamatan}` : '',
                          schoolProfile?.kabupatenKota,
                        ]
                          .filter(Boolean)
                          .join(', ') || '-',
                      ],
                      [
                        'Provinsi / Kode Pos',
                        `${schoolProfile?.provinsi || '-'} / ${schoolProfile?.kodePos || '-'}`,
                      ],
                      [
                        'Telepon / Email / Website',
                        [
                          schoolProfile?.telepon || '-',
                          schoolProfile?.emailSekolah || '-',
                          schoolProfile?.website || '-',
                        ].join('  •  '),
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
                    ].map(([label, val], idx) => (
                      <tr key={label} className={idx % 2 === 1 ? 'bg-[#dbe5f2]' : 'bg-white'}>
                        <td className="border border-[#93b2d6] px-2.5 py-1.5 font-bold text-left">
                          {label}
                        </td>
                        <td className="border border-[#93b2d6] px-2.5 py-1.5 text-left">{val}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#4f82bc] text-white">
                      <th className="border border-[#93b2d6] px-2.5 py-1.5 font-bold text-center">
                        Struktur Tabel Standar Cetak ({currentOpt.title})
                      </th>
                      <th className="border border-[#93b2d6] px-2.5 py-1.5 font-bold text-center w-36">
                        Jumlah Data
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="bg-white">
                      <td className="border border-[#93b2d6] px-2.5 py-1.5 font-bold">
                        Header tabel Steel Blue (#4F82BC) otomatis berulang pada setiap halaman baru
                      </td>
                      <td className="border border-[#93b2d6] px-2.5 py-1.5 text-center font-bold">
                        {reportType === 'matriks_kktp'
                          ? `${subjects.length} Mapel`
                          : reportType === 'daftar_rombel'
                          ? `${rombels.length} Rombel`
                          : `${students.length} Siswa`}
                      </td>
                    </tr>
                    <tr className="bg-[#dbe5f2]">
                      <td className="border border-[#93b2d6] px-2.5 py-1.5 font-bold">
                        Baris data belang Putih &amp; Biru Muda (#DBE5F2) dengan garis kisi (#93B2D6)
                      </td>
                      <td className="border border-[#93b2d6] px-2.5 py-1.5 text-center font-bold">
                        {paperSize} {orientation === 'landscape' ? 'Landscape' : 'Portrait'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}

              {/* 3-Column / 2-Column Centered Signature Block with Live Digital TTD & School Stamp */}
              <div className="mt-7">
                <SignatureBlockPreview
                  schoolProfile={schoolProfile}
                  signatureConfig={signatureSettings}
                  teacherSignatures={teacherSignatures}
                  showThirdSigner={showThirdSigner}
                  thirdSignerRole={thirdSignerRole}
                  thirdSignerName={thirdSignerName}
                  thirdSignerNbm={thirdSignerNbm}
                />
              </div>
            </div>

            {/* Footer matching Profil_Sekolah_A4_86130973.pdf (Arial 7.6pt + thin rule) */}
            <div
              className={`mt-8 pt-2 border-t border-[#d2dce8] flex items-center justify-between text-[9.5px] text-[#627489] ${
                orientation === 'landscape' ? 'min-w-[660px]' : 'min-w-[560px]'
              }`}
              style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
            >
              <span>IAS (Integrated Assessment System) • Format Kertas {paperSize}</span>
              <span>Halaman 1 dari 1</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
