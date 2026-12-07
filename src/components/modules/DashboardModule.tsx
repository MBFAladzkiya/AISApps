import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  FileBarChart2,
  FileSpreadsheet,
  Grid3X3,
  HelpCircle,
  Layers,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSiakad } from '../../context/SiakadContext';
import { useTheme } from '../../context/ThemeContext';
import { canAccessTab, ROLE_LABELS } from '../../lib/rolePermissions';
import { getKktpKey, type ActiveTab } from '../../types/siakad';

interface DashboardModuleProps {
  onNavigate: (tab: ActiveTab) => void;
}

interface UnifiedScoreEntry {
  id: string;
  studentId: string;
  subjectId: string;
  tingkat: number;
  rombelNama: string;
  nilaiAkhir: number;
  kktpAcuan: number;
  statusKetercapaian: 'Tercapai' | 'Perlu Bimbingan' | 'Belum Tercapai';
  sourceTag: string;
}

type ChartSeriesFilter = 'all' | 'avg' | 'pass';

/** Clean bespoke institutional academic analytics illustration (Navy, Red & Slate) */
const WelcomeIllustration: React.FC = () => (
  <svg
    viewBox="0 0 210 150"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-40 sm:w-48 h-auto shrink-0 select-none"
    aria-hidden="true"
  >
    {/* Soft ambient circle */}
    <circle cx="112" cy="84" r="56" className="fill-[#1E3A8A]/8 dark:fill-[#3B82F6]/14" />
    {/* Dashboard mini card backdrop */}
    <rect
      x="34"
      y="30"
      width="142"
      height="94"
      rx="12"
      className="fill-white dark:fill-[#1E293B] stroke-[#E2E8F0] dark:stroke-[#334155]"
      strokeWidth="1.5"
    />
    {/* Top dots */}
    <circle cx="48" cy="44" r="3" fill="#DC2626" fillOpacity="0.85" />
    <circle cx="58" cy="44" r="3" fill="#94A3B8" fillOpacity="0.7" />
    <circle cx="68" cy="44" r="3" fill="#1E3A8A" fillOpacity="0.85" />
    {/* Red KKTP dashed threshold line */}
    <line
      x1="46"
      y1="72"
      x2="162"
      y2="72"
      stroke="#DC2626"
      strokeOpacity="0.65"
      strokeWidth="1.3"
      strokeDasharray="3.5 3"
    />
    {/* Chart bars inside card */}
    <rect x="48" y="84" width="14" height="26" rx="4" fill="#DC2626" fillOpacity="0.8" />
    <rect x="69" y="70" width="14" height="40" rx="4" fill="#64748B" fillOpacity="0.55" />
    <rect x="90" y="60" width="14" height="50" rx="4" className="fill-[#1E3A8A] dark:fill-[#3B82F6]" />
    <rect x="111" y="75" width="14" height="35" rx="4" fill="#94A3B8" fillOpacity="0.7" />
    <rect x="132" y="54" width="14" height="56" rx="4" className="fill-[#1E3A8A] dark:fill-[#2563EB]" />
    {/* Baseline */}
    <line
      x1="46"
      y1="112"
      x2="162"
      y2="112"
      className="stroke-[#E2E8F0] dark:stroke-[#334155]"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    {/* Floating achievement badge */}
    <rect
      x="136"
      y="16"
      width="56"
      height="34"
      rx="10"
      className="fill-[#1E3A8A] dark:fill-[#2563EB]"
    />
    <path
      d="M154 33L160 39L173 26"
      stroke="#ffffff"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Floating trend spark card */}
    <rect
      x="16"
      y="96"
      width="54"
      height="32"
      rx="9"
      className="fill-white dark:fill-[#1E293B] stroke-[#E2E8F0] dark:stroke-[#334155]"
      strokeWidth="1.5"
    />
    <path
      d="M26 118L36 109L44 113L59 103"
      className="stroke-[#1E3A8A] dark:stroke-[#3B82F6]"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="59" cy="103" r="2.8" fill="#DC2626" />
  </svg>
);

export const DashboardModule: React.FC<DashboardModuleProps> = ({ onNavigate }) => {
  const {
    firebaseUser,
    currentUserProfile,
    effectiveRole,
    schoolProfile,
    rombels,
    subjects,
    students,
    assessments,
    itemAssessments,
    loadSampleData,
  } = useSiakad();
  const { isDark } = useTheme();

  const [seeding, setSeeding] = useState(false);
  const [chartFilter, setChartFilter] = useState<ChartSeriesFilter>('all');

  const unifiedRecords = useMemo<UnifiedScoreEntry[]>(() => {
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const list: UnifiedScoreEntry[] = [];

    itemAssessments.forEach((ia) => {
      const totalMax = ia.questions.reduce((acc, q) => acc + (Number(q.skorMax) || 0), 0);
      if (totalMax <= 0) return;
      const subj = subjectMap.get(ia.subjectId);
      const kktp = subj ? Number(subj.kktpPerJenjang[getKktpKey(ia.tingkat)]) || 75 : 75;
      const sourceTag = ia.mode === 'ASAS' ? 'ASAS' : `SLM LM ${ia.lmNumber}`;

      Object.entries(ia.studentScores || {}).forEach(([studentId, qScores]) => {
        if (!qScores || Object.keys(qScores).length === 0) return;
        const obtained = ia.questions.reduce(
          (sum, q) => sum + (Number(qScores[String(q.no)]) || 0),
          0
        );
        const nilai =
          Math.round(Math.max(0, Math.min(100, (obtained / totalMax) * 100)) * 10) / 10;
        const status: UnifiedScoreEntry['statusKetercapaian'] =
          nilai >= kktp
            ? 'Tercapai'
            : nilai >= Math.max(0, kktp - 10)
            ? 'Perlu Bimbingan'
            : 'Belum Tercapai';
        list.push({
          id: `${ia.id}_${studentId}`,
          studentId,
          subjectId: ia.subjectId,
          tingkat: ia.tingkat,
          rombelNama: ia.rombelNama || `Kelas ${ia.tingkat}`,
          nilaiAkhir: nilai,
          kktpAcuan: kktp,
          statusKetercapaian: status,
          sourceTag,
        });
      });
    });

    if (list.length === 0) {
      assessments.forEach((a) => {
        list.push({
          id: a.id,
          studentId: a.studentId,
          subjectId: a.subjectId,
          tingkat: a.tingkat,
          rombelNama: `Kelas ${a.tingkat}`,
          nilaiAkhir: a.nilaiAkhir,
          kktpAcuan: a.kktpAcuan,
          statusKetercapaian: a.statusKetercapaian,
          sourceTag: `Sem. ${a.semester}`,
        });
      });
    }

    return list;
  }, [itemAssessments, assessments, subjects]);

  const stats = useMemo(() => {
    const activeStudents = students.filter((s) => s.statusSiswa === 'Aktif');
    const laki = activeStudents.filter((s) => s.jenisKelamin === 'L').length;
    const perempuan = activeStudents.filter((s) => s.jenisKelamin === 'P').length;
    const pctActiveStudents =
      students.length > 0 ? Math.round((activeStudents.length / students.length) * 100) : 0;

    const totalGraded = unifiedRecords.length;
    const tercapai = unifiedRecords.filter((a) => a.statusKetercapaian === 'Tercapai').length;
    const bimbingan = unifiedRecords.filter(
      (a) => a.statusKetercapaian === 'Perlu Bimbingan'
    ).length;
    const belum = unifiedRecords.filter((a) => a.statusKetercapaian === 'Belum Tercapai').length;
    const totalRemedial = bimbingan + belum;
    const pctTercapai = totalGraded > 0 ? Math.round((tercapai / totalGraded) * 100) : 0;
    const pctRemedial = totalGraded > 0 ? Math.round((totalRemedial / totalGraded) * 100) : 0;

    const avgNumeric =
      totalGraded > 0
        ? unifiedRecords.reduce((acc, a) => acc + a.nilaiAkhir, 0) / totalGraded
        : 0;
    const avgKktp =
      totalGraded > 0
        ? unifiedRecords.reduce((acc, a) => acc + a.kktpAcuan, 0) / totalGraded
        : 75;
    const deltaVsKktp = Math.round((avgNumeric - avgKktp) * 10) / 10;

    return {
      totalStudents: activeStudents.length,
      pctActiveStudents,
      laki,
      perempuan,
      totalRombels: rombels.length,
      totalSubjects: subjects.length,
      totalGraded,
      tercapai,
      bimbingan,
      belum,
      totalRemedial,
      pctTercapai,
      pctRemedial,
      avgNilai: avgNumeric.toFixed(1),
      avgKktp: Math.round(avgKktp),
      deltaVsKktp,
    };
  }, [students, rombels, subjects, unifiedRecords]);

  const subjectChartData = useMemo(() => {
    return subjects
      .map((s) => {
        const list = unifiedRecords.filter((a) => a.subjectId === s.id);
        if (list.length === 0) return null;
        const avg = Math.round(list.reduce((acc, x) => acc + x.nilaiAkhir, 0) / list.length);
        const passed = list.filter((x) => x.statusKetercapaian === 'Tercapai').length;
        const pct = Math.round((passed / list.length) * 100);
        return {
          kode: s.kodeMapel,
          nama: s.namaMapel,
          rataRata: avg,
          ketuntasan: pct,
          jumlah: list.length,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [subjects, unifiedRecords]);

  const remedialQueue = useMemo(() => {
    const studentMap = new Map(students.map((s) => [s.id, s]));
    const subjectMap = new Map(subjects.map((m) => [m.id, m]));
    return unifiedRecords
      .filter((a) => a.statusKetercapaian !== 'Tercapai')
      .sort((a, b) => a.nilaiAkhir - b.nilaiAkhir)
      .slice(0, 6)
      .map((entry) => ({
        entry,
        student: studentMap.get(entry.studentId),
        subject: subjectMap.get(entry.subjectId),
      }));
  }, [unifiedRecords, students, subjects]);

  const checklistItems = useMemo(
    () => [
      {
        tab: 'profil' as ActiveTab,
        title: 'Profil & Logo Sekolah',
        desc: schoolProfile
          ? `${schoolProfile.namaSekolah} (NPSN ${schoolProfile.npsn || '-'})`
          : 'Belum dilengkapi',
        ready: Boolean(schoolProfile?.namaSekolah),
      },
      {
        tab: 'rombel' as ActiveTab,
        title: 'Kelas & Rombel',
        desc: `${rombels.length} rombel aktif terdaftar`,
        ready: rombels.length > 0,
      },
      {
        tab: 'mapel_kktp' as ActiveTab,
        title: 'Mapel & KKTP (1–6)',
        desc: `${subjects.length} mapel dengan matriks KKTP`,
        ready: subjects.length > 0,
      },
      {
        tab: 'siswa' as ActiveTab,
        title: 'Biodata Peserta Didik',
        desc: `${students.length} peserta didik terdata`,
        ready: students.length > 0,
      },
    ],
    [schoolProfile, rombels.length, subjects.length, students.length]
  );

  const readinessPct = Math.round(
    (checklistItems.filter((c) => c.ready).length / checklistItems.length) * 100
  );

  const isEmptyWorkspace =
    !schoolProfile && rombels.length === 0 && subjects.length === 0 && students.length === 0;

  const displayName =
    currentUserProfile?.displayName || firebaseUser?.displayName || 'Administrator';
  const firstName = displayName.trim().split(/\s+/)[0] || displayName;

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await loadSampleData();
    } finally {
      setSeeding(false);
    }
  };

  const quickShortcuts = [
    {
      tab: 'input_butir_soal' as ActiveTab,
      title: 'Input Butir Soal',
      desc: 'Skor SLM & ASAS dengan navigasi cepat & tempel Excel',
      icon: Grid3X3,
      iconBg: 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA]',
    },
    {
      tab: 'laporan_nilai_akhir' as ActiveTab,
      title: 'Laporan Nilai Akhir',
      desc: 'Kumulatif SLM + ASAS, TP tertinggi & terendah per mapel',
      icon: Award,
      iconBg: 'bg-[#F1F5F9] dark:bg-[#334155] text-[#0F172A] dark:text-[#F8FAFC]',
    },
    {
      tab: 'target_daya_serap' as ActiveTab,
      title: 'Target & Taraf Serap',
      desc: 'Analisis PTK, Daya Serap & Taraf Serap sesuai regulasi',
      icon: Target,
      iconBg: 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA]',
    },
    {
      tab: 'analisis_butir' as ActiveTab,
      title: 'Analisis Butir & Serap',
      desc: 'Indeks kesukaran, serap per TP & peta kesalahan siswa',
      icon: FileBarChart2,
      iconBg: 'bg-[#F1F5F9] dark:bg-[#334155] text-[#475569] dark:text-slate-200',
    },
    {
      tab: 'remedial_pengayaan' as ActiveTab,
      title: 'Remedial & Nilai Jadi',
      desc: 'Input R1/R2/P, kunci KKTP & audit Nilai Asli terpisah',
      icon: SlidersHorizontal,
      iconBg: 'bg-[#FEF2F2] dark:bg-red-950/50 text-[#DC2626] dark:text-[#EF4444]',
    },
    {
      tab: 'mapel_kktp' as ActiveTab,
      title: 'Mapel & Matriks KKTP',
      desc: 'Tetapkan mata pelajaran aktif, nilai KKTP (1–6) & guru',
      icon: BookOpen,
      iconBg: 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA]',
    },
    {
      tab: 'pemetaan_kompetensi' as ActiveTab,
      title: 'Pemetaan SLM & ASAS',
      desc: 'Susun Lingkup Materi (SLM) & Tujuan Pembelajaran',
      icon: Layers,
      iconBg: 'bg-[#F1F5F9] dark:bg-[#334155] text-[#475569] dark:text-slate-200',
    },
    {
      tab: 'spreadsheet' as ActiveTab,
      title: 'Google Sheets & Excel',
      desc: 'Sinkronisasi 2 arah Google Sheets & ekspor workbook',
      icon: FileSpreadsheet,
      iconBg: 'bg-[#F1F5F9] dark:bg-[#334155] text-[#0F172A] dark:text-[#F8FAFC]',
    },
    {
      tab: 'laporan_pdf' as ActiveTab,
      title: 'Cetak PDF F4 / A4',
      desc: 'Pratinjau & unduh dokumen resmi dengan blok tanda tangan',
      icon: Printer,
      iconBg: 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA]',
    },
  ]
    .filter((card) => canAccessTab(effectiveRole, card.tab))
    .slice(0, 4);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Row 1: Welcome Card (8 cols) + 2 Highlight KPI Cards (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Welcome Card */}
        <div className="lg:col-span-8 sneat-card rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B] dark:text-slate-400">
              <span className="font-medium text-[#475569] dark:text-slate-200">
                {schoolProfile?.namaSekolah || 'IAS · Integrated Assessment System'}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span className="font-mono tabular-nums">
                TP {schoolProfile?.tahunPelajaran || '2026/2027'}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span>Semester {schoolProfile?.semester || 'Gasal'}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                Peran: {ROLE_LABELS[effectiveRole]}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight mt-2">
              {isEmptyWorkspace
                ? `Selamat datang, ${firstName}!`
                : `Selamat datang kembali, ${firstName}!`}
            </h1>

            <p className="text-sm text-[#475569] dark:text-slate-300 mt-2 leading-relaxed max-w-xl">
              {isEmptyWorkspace ? (
                <>
                  Ruang kerja Kurikulum Merdeka Anda siap digunakan. Lengkapi Master Data sekolah
                  secara manual atau muat paket data contoh lengkap untuk langsung melihat analitik
                  &amp; cetak laporan PDF F4/A4.
                </>
              ) : stats.totalGraded > 0 ? (
                <>
                  Ketuntasan KKTP hari ini mencapai{' '}
                  <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {stats.pctTercapai}%
                  </span>{' '}
                  dari{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {stats.totalGraded}
                  </span>{' '}
                  entri nilai dengan rata-rata{' '}
                  <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {stats.avgNilai}
                  </span>
                  .
                  {stats.totalRemedial > 0
                    ? ` Terdapat ${stats.totalRemedial} nilai memerlukan tindak lanjut remedial.`
                    : ' Seluruh capaian yang dinilai telah memenuhi KKTP.'}
                </>
              ) : (
                <>
                  Master data tercatat{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {stats.totalStudents}
                  </span>{' '}
                  siswa pada{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {stats.totalRombels}
                  </span>{' '}
                  rombel. Mulai input skor butir soal untuk memunculkan grafik analitik otomatis.
                </>
              )}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {isEmptyWorkspace ? (
                <>
                  <button
                    type="button"
                    onClick={handleSeed}
                    disabled={seeding}
                    className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs sm:text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg shadow-xs transition-all whitespace-nowrap disabled:opacity-60 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{seeding ? 'Memuat Data Contoh...' : 'Muat Data Contoh'}</span>
                  </button>
                  {canAccessTab(effectiveRole, 'profil') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('profil')}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs sm:text-sm font-semibold text-[#1E3A8A] dark:text-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 hover:bg-[#1E3A8A]/15 dark:hover:bg-[#3B82F6]/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>Atur Manual</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </>
              ) : (
                <>
                  {canAccessTab(effectiveRole, 'laporan_pdf') ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('laporan_pdf')}
                      className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs sm:text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg shadow-xs transition-all whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Cetak Laporan PDF</span>
                    </button>
                  ) : canAccessTab(effectiveRole, 'input_butir_soal') ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('input_butir_soal')}
                      className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs sm:text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg shadow-xs transition-all whitespace-nowrap cursor-pointer"
                    >
                      <Grid3X3 className="w-4 h-4" />
                      <span>Input Butir Soal</span>
                    </button>
                  ) : null}

                  {canAccessTab(effectiveRole, 'laporan_nilai_akhir') ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('laporan_nilai_akhir')}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs sm:text-sm font-semibold text-[#1E3A8A] dark:text-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 hover:bg-[#1E3A8A]/15 dark:hover:bg-[#3B82F6]/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>Lihat Nilai Akhir</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : canAccessTab(effectiveRole, 'target_daya_serap') ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('target_daya_serap')}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs sm:text-sm font-semibold text-[#1E3A8A] dark:text-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 hover:bg-[#1E3A8A]/15 dark:hover:bg-[#3B82F6]/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>Target &amp; Taraf Serap</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : null}
                  {canAccessTab(effectiveRole, 'petunjuk') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('petunjuk')}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs sm:text-sm font-semibold text-[#475569] dark:text-slate-200 bg-[#F1F5F9] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155] hover:bg-slate-200/80 dark:hover:bg-[#334155] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
                      <span>Panduan &amp; Peran</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right Institutional Illustration */}
          <div className="hidden sm:flex items-center justify-end shrink-0">
            <WelcomeIllustration />
          </div>
        </div>

        {/* Highlight KPI Pair (4 cols) */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-4">
          {/* Ketuntasan KKTP */}
          <div className="sneat-card rounded-xl p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <span className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                Target 75%
              </span>
            </div>
            <div className="mt-4">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Ketuntasan KKTP
              </p>
              <p className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1">
                {stats.pctTercapai}%
              </p>
              <div
                className={`mt-2 inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                  stats.pctTercapai >= 75 || stats.totalGraded === 0
                    ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                    : 'text-[#DC2626] dark:text-[#EF4444]'
                }`}
              >
                {stats.pctTercapai >= 75 || stats.totalGraded === 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{stats.tercapai} tuntas</span>
              </div>
            </div>
          </div>

          {/* Rata-rata Nilai */}
          <div className="sneat-card rounded-xl p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <span className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                KKTP {stats.avgKktp}
              </span>
            </div>
            <div className="mt-4">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Rata-rata Nilai
              </p>
              <p className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1">
                {stats.avgNilai}
              </p>
              <div
                className={`mt-2 inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                  stats.deltaVsKktp >= 0 || stats.totalGraded === 0
                    ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                    : 'text-[#DC2626] dark:text-[#EF4444]'
                }`}
              >
                {stats.deltaVsKktp >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {stats.totalGraded > 0
                    ? `${stats.deltaVsKktp >= 0 ? '+' : ''}${stats.deltaVsKktp} vs KKTP`
                    : 'Menunggu nilai'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: 4-Column KPI Stat Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Stat 1: Peserta Didik */}
        <div className="sneat-card rounded-xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400 truncate">
                Peserta Didik Aktif
              </p>
              <p className="mt-1.5 text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.totalStudents}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA] font-mono tabular-nums">
                  {stats.pctActiveStudents}% aktif
                </span>
                <span className="text-[#64748B] dark:text-slate-400 truncate">
                  &middot; L:{stats.laki} P:{stats.perempuan}
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Stat 2: Rombel & Mapel */}
        <div className="sneat-card rounded-xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400 truncate">
                Rombel &amp; Mapel
              </p>
              <p className="mt-1.5 text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.totalRombels}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#475569] dark:text-slate-200 font-mono tabular-nums">
                  {stats.totalSubjects} Mapel
                </span>
                <span className="text-[#64748B] dark:text-slate-400 truncate">
                  &middot; Kelas 1–6
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] dark:bg-[#334155] text-[#475569] dark:text-slate-200 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Stat 3: Entri Nilai Tercatat */}
        <div className="sneat-card rounded-xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400 truncate">
                Entri Nilai Tercatat
              </p>
              <p className="mt-1.5 text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.totalGraded}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA] font-mono tabular-nums">
                  {subjectChartData.length} mapel
                </span>
                <span className="text-[#64748B] dark:text-slate-400 truncate">
                  &middot; teranalisis
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <FileBarChart2 className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Stat 4: Perlu Tindak Lanjut Remedial */}
        <div className="sneat-card rounded-xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400 truncate">
                Perlu Remedial
              </p>
              <p className="mt-1.5 text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.totalRemedial}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span
                  className={`font-semibold font-mono tabular-nums ${
                    stats.totalRemedial === 0
                      ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                      : 'text-[#DC2626] dark:text-[#EF4444]'
                  }`}
                >
                  {stats.pctRemedial}%
                </span>
                <span className="text-[#64748B] dark:text-slate-400 truncate">
                  &middot; di bawah KKTP
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#FEF2F2] dark:bg-red-950/50 text-[#DC2626] dark:text-[#EF4444] flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Primary Analytics Chart (7 cols) + Compact Remedial Table (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Main Bar Chart */}
        <div className="lg:col-span-7 sneat-card rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Analitik Ketercapaian KKTP per Mapel
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                Perbandingan rata-rata nilai, persentase ketuntasan, dan garis batas KKTP
              </p>
            </div>

            {/* Working Series Filter Segmented Switch */}
            <div className="inline-flex items-center p-1 rounded-lg bg-[#F1F5F9] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155] shrink-0 self-start">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'avg', label: 'Rata-rata' },
                  { id: 'pass', label: 'Ketuntasan' },
                ] as { id: ChartSeriesFilter; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChartFilter(opt.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                    chartFilter === opt.id
                      ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white shadow-2xs'
                      : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {subjectChartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-[#E2E8F0] dark:border-[#334155] rounded-xl p-6">
              <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Belum ada data penilaian untuk dianalisis
              </p>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 max-w-sm">
                Grafik ketercapaian per mata pelajaran akan tampil otomatis setelah guru mapel
                menginput skor pada modul Input Butir Soal.
              </p>
              {canAccessTab(effectiveRole, 'input_butir_soal') && (
                <button
                  type="button"
                  onClick={() => onNavigate('input_butir_soal')}
                  className="mt-4 h-9 px-4 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg transition-colors cursor-pointer"
                >
                  Buka Input Butir Soal
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569] dark:text-slate-400 mb-3">
                {(chartFilter === 'all' || chartFilter === 'avg') && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#1E3A8A] dark:bg-[#3B82F6]" />
                    <span>Rata-rata Nilai</span>
                  </span>
                )}
                {(chartFilter === 'all' || chartFilter === 'pass') && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#64748B] dark:bg-[#94A3B8]" />
                    <span>% Tercapai KKTP</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-[#DC2626] dark:text-[#EF4444] font-medium">
                  <span className="w-4 border-t-2 border-dashed border-[#DC2626] dark:border-[#EF4444]" />
                  <span>Batas KKTP ({stats.avgKktp})</span>
                </span>
              </div>
              <div className="h-64 sm:h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={subjectChartData}
                    margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#334155' : '#E2E8F0'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="kode"
                      tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#475569' }}
                      axisLine={{ stroke: isDark ? '#334155' : '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(59,130,246,0.1)' : 'rgba(30,58,138,0.06)' }}
                      contentStyle={{
                        backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                        borderColor: isDark ? '#334155' : '#E2E8F0',
                        color: isDark ? '#F8FAFC' : '#0F172A',
                        borderRadius: '10px',
                        boxShadow: isDark
                          ? '0 6px 20px rgba(0,0,0,0.45)'
                          : '0 6px 20px rgba(15,23,42,0.12)',
                        fontSize: '12px',
                      }}
                    />
                    <ReferenceLine
                      y={stats.avgKktp}
                      stroke={isDark ? '#EF4444' : '#DC2626'}
                      strokeDasharray="4 4"
                      strokeWidth={1.75}
                      label={{
                        value: `KKTP ${stats.avgKktp}`,
                        position: 'insideTopRight',
                        fill: isDark ? '#EF4444' : '#DC2626',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    />
                    {(chartFilter === 'all' || chartFilter === 'avg') && (
                      <Bar
                        dataKey="rataRata"
                        name="Rata-rata Nilai"
                        fill={isDark ? '#3B82F6' : '#1E3A8A'}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={30}
                      />
                    )}
                    {(chartFilter === 'all' || chartFilter === 'pass') && (
                      <Bar
                        dataKey="ketuntasan"
                        name="% Tercapai KKTP"
                        fill={isDark ? '#94A3B8' : '#64748B'}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={30}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>

        {/* Compact Responsive Remedial & Activity Table */}
        <div className="lg:col-span-5 sneat-card rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Tindak Lanjut &amp; Remedial
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                Ringkasan nilai peserta didik di bawah KKTP
              </p>
            </div>
            {canAccessTab(effectiveRole, 'remedial_pengayaan') && (
              <button
                type="button"
                onClick={() => onNavigate('remedial_pengayaan')}
                className="text-xs font-semibold text-[#1E3A8A] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Kelola &rarr;
              </button>
            )}
          </div>

          {remedialQueue.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 border border-dashed border-[#E2E8F0] dark:border-[#334155] rounded-xl px-4">
              <div className="w-11 h-11 rounded-xl bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center mb-2.5">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.totalGraded > 0
                  ? 'Semua peserta didik mencapai KKTP'
                  : 'Belum ada catatan tindak lanjut'}
              </p>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">
                {stats.totalGraded > 0
                  ? 'Tidak ada siswa yang berada di bawah kriteria ketuntasan.'
                  : 'Daftar remedial otomatis muncul setelah nilai diinput.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6 flex-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] dark:border-[#334155] text-xs uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                    <th className="pb-2.5 font-semibold">Peserta Didik</th>
                    <th className="pb-2.5 font-semibold text-right">Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70 dark:divide-[#334155]/60">
                  {remedialQueue.map(({ entry, student, subject }) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/40 transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate max-w-[200px] sm:max-w-[240px]">
                          {student?.namaLengkap || entry.studentId}
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-slate-400 truncate max-w-[200px] sm:max-w-[240px] mt-0.5">
                          {student?.rombelNama || entry.rombelNama} &middot;{' '}
                          {subject?.kodeMapel || entry.subjectId} &middot; {entry.sourceTag}
                        </p>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="font-mono text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                          {entry.nilaiAkhir}{' '}
                          <span className="text-xs font-normal text-[#64748B] dark:text-slate-400">
                            / {entry.kktpAcuan}
                          </span>
                        </div>
                        <div
                          className={`inline-flex items-center justify-end gap-1 text-xs font-semibold mt-0.5 px-1.5 py-0.5 rounded ${
                            entry.statusKetercapaian === 'Belum Tercapai'
                              ? 'bg-[#FEF2F2] dark:bg-red-950/50 text-[#DC2626] dark:text-[#EF4444]'
                              : 'bg-red-50/70 dark:bg-red-950/30 text-[#DC2626]/90 dark:text-red-300'
                          }`}
                        >
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{entry.statusKetercapaian}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Quick Workflow Shortcuts (7 cols) + Master Data Readiness (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Quick Module Access */}
        <div className="lg:col-span-7 sneat-card rounded-xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Akses Cepat Modul
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
              Pintasan modul utama sesuai hak akses peran Anda
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {quickShortcuts.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.tab}
                  type="button"
                  onClick={() => onNavigate(card.tab)}
                  className="group text-left p-4 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0B1120]/60 hover:border-[#1E3A8A]/60 dark:hover:border-[#3B82F6]/60 hover:bg-white dark:hover:bg-[#1E293B] transition-all flex items-start gap-3.5 cursor-pointer"
                >
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] group-hover:text-[#1E3A8A] dark:group-hover:text-[#60A5FA] transition-colors truncate">
                        {card.title}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#94A3B8] dark:text-slate-500 group-hover:text-[#1E3A8A] dark:group-hover:text-[#60A5FA] shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Master Data Readiness Checklist */}
        <div className="lg:col-span-5 sneat-card rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Kesiapan Master Data
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                Kelengkapan data dasar sekolah &amp; kurikulum
              </p>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-[#1E3A8A] dark:text-[#60A5FA]">
              {readinessPct}%
            </span>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2 rounded-full bg-[#F1F5F9] dark:bg-[#0B1120] overflow-hidden mb-4">
            <div
              className="h-full rounded-full bg-[#1E3A8A] dark:bg-[#3B82F6] transition-all duration-300"
              style={{ width: `${readinessPct}%` }}
            />
          </div>

          <div className="space-y-2.5 flex-1">
            {checklistItems.map((item) => {
              const allowed = canAccessTab(effectiveRole, item.tab);
              return (
                <button
                  key={item.tab}
                  type="button"
                  disabled={!allowed}
                  onClick={() => {
                    if (allowed) onNavigate(item.tab);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0B1120]/50 flex items-center justify-between gap-3 transition-colors ${
                    allowed
                      ? 'hover:border-[#1E3A8A]/60 dark:hover:border-[#3B82F6]/60 hover:bg-white dark:hover:bg-[#1E293B] cursor-pointer'
                      : 'opacity-75 cursor-default'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 inline-flex items-center gap-1 ${
                      item.ready
                        ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                        : 'text-[#DC2626] dark:text-[#EF4444]'
                    }`}
                  >
                    {item.ready ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{item.ready ? 'Siap' : 'Perlu Isi'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
