import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Info,
  Printer,
  Scale,
  Search,
  Target,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSiakad } from '../../context/SiakadContext';
import { useTheme } from '../../context/ThemeContext';
import {
  computeRombelCurriculumReport,
  computeSchoolCurriculumReport,
  CURRICULUM_REGULATION_REFERENCES,
  TARAF_SERAP_INTERVALS,
  type CurriculumAnalyticsOptions,
  type DayaSerapBasisMode,
  type TarafSerapPredikat,
  type TargetBasisMode,
} from '../../lib/curriculumAnalyticsEngine';
import type {
  FinalGradeFormulaMode,
  FinalGradeScoreSource,
} from '../../lib/finalGradeEngine';
import {
  exportRombelCurriculumTargetExcel,
  exportSchoolCurriculumTargetExcel,
} from '../../lib/excelService';
import {
  generateRombelCurriculumTargetPdf,
  generateSchoolCurriculumTargetPdf,
} from '../../lib/pdfService';
import type { ActiveTab, PaperSize, SemesterType } from '../../types/siakad';

type ScopeMode = 'rombel' | 'sekolah';
type PredikatFilter = 'ALL' | 'A' | 'B' | 'C' | 'D';

interface TargetDayaSerapModuleProps {
  onNavigate?: (tab: ActiveTab) => void;
}

function getPredikatTextClass(predikat: TarafSerapPredikat): string {
  switch (predikat) {
    case 'A':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'B':
      return 'text-navy-700 dark:text-sky-400';
    case 'C':
      return 'text-amber-700 dark:text-amber-400';
    case 'D':
      return 'text-red-700 dark:text-red-400';
    default:
      return 'text-slate-400 dark:text-slate-500';
  }
}

export const TargetDayaSerapModule: React.FC<TargetDayaSerapModuleProps> = ({
  onNavigate,
}) => {
  const {
    schoolProfile,
    rombels,
    subjects,
    students,
    competencyMappings,
    itemAssessments,
    gradeProcessings,
    pushToast,
  } = useSiakad();
  const { isDark } = useTheme();

  const [scopeMode, setScopeMode] = useState<ScopeMode>('rombel');
  const [selectedRombelId, setSelectedRombelId] = useState<string>('');
  const [semesterFilter, setSemesterFilter] = useState<SemesterType | 'Semua'>(
    schoolProfile?.semester || 'Gasal'
  );
  const [targetBasis, setTargetBasis] = useState<TargetBasisMode>('tp');
  const [dayaSerapBasis, setDayaSerapBasis] = useState<DayaSerapBasisMode>('nilai_rata');
  const [scoreSource, setScoreSource] = useState<FinalGradeScoreSource>('auto_nilai_jadi');
  const [formulaMode, setFormulaMode] = useState<FinalGradeFormulaMode>('kumulatif_langsung');
  const [paperSize, setPaperSize] = useState<PaperSize>('F4');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [predikatFilter, setPredikatFilter] = useState<PredikatFilter>('ALL');
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});
  const [showRegulationPanel, setShowRegulationPanel] = useState<boolean>(false);

  const sortedRombels = useMemo(
    () =>
      [...rombels].sort(
        (a, b) => a.tingkat - b.tingkat || a.namaRombel.localeCompare(b.namaRombel)
      ),
    [rombels]
  );

  useEffect(() => {
    if (!selectedRombelId && sortedRombels.length > 0) {
      setSelectedRombelId(sortedRombels[0].id);
    }
  }, [sortedRombels, selectedRombelId]);

  const selectedRombel = useMemo(
    () => sortedRombels.find((r) => r.id === selectedRombelId) || sortedRombels[0] || null,
    [sortedRombels, selectedRombelId]
  );

  const analyticsOptions: CurriculumAnalyticsOptions = useMemo(
    () => ({
      targetBasis,
      dayaSerapBasis,
      semesterFilter,
      finalGradeOptions: {
        scoreSource,
        formulaMode,
        roundToInteger: true,
      },
    }),
    [targetBasis, dayaSerapBasis, semesterFilter, scoreSource, formulaMode]
  );

  const rombelReport = useMemo(
    () =>
      computeRombelCurriculumReport({
        rombel: selectedRombel,
        subjects,
        students,
        competencyMappings,
        itemAssessments,
        gradeProcessings,
        options: analyticsOptions,
      }),
    [
      selectedRombel,
      subjects,
      students,
      competencyMappings,
      itemAssessments,
      gradeProcessings,
      analyticsOptions,
    ]
  );

  const schoolReport = useMemo(
    () =>
      computeSchoolCurriculumReport({
        rombels: sortedRombels,
        subjects,
        students,
        competencyMappings,
        itemAssessments,
        gradeProcessings,
        options: analyticsOptions,
      }),
    [
      sortedRombels,
      subjects,
      students,
      competencyMappings,
      itemAssessments,
      gradeProcessings,
      analyticsOptions,
    ]
  );

  const filteredRombelRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rombelReport.rows.filter((r) => {
      if (predikatFilter !== 'ALL' && r.predikat !== predikatFilter) return false;
      if (!q) return true;
      return (
        r.subject.namaMapel.toLowerCase().includes(q) ||
        r.subject.kodeMapel.toLowerCase().includes(q) ||
        r.guruMapelNama.toLowerCase().includes(q)
      );
    });
  }, [rombelReport.rows, searchQuery, predikatFilter]);

  const filteredSchoolRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schoolReport.subjectRows.filter((s) => {
      if (predikatFilter !== 'ALL' && s.predikat !== predikatFilter) return false;
      if (!q) return true;
      return (
        s.subject.namaMapel.toLowerCase().includes(q) ||
        s.subject.kodeMapel.toLowerCase().includes(q)
      );
    });
  }, [schoolReport.subjectRows, searchQuery, predikatFilter]);

  const chartData = useMemo(() => {
    if (scopeMode === 'rombel') {
      return rombelReport.rows.map((r) => ({
        kode: r.subject.kodeMapel,
        nama: r.subject.namaMapel,
        PTK: r.ptkPersen,
        DayaSerap: r.dayaSerapAcuanPersen,
        TarafSerap: r.tarafSerapPersen,
      }));
    }
    return schoolReport.subjectRows.map((s) => ({
      kode: s.subject.kodeMapel,
      nama: s.subject.namaMapel,
      PTK: s.rataPtkPersen,
      DayaSerap: s.rataDayaSerapAcuanPersen,
      TarafSerap: s.rataTarafSerapPersen,
    }));
  }, [scopeMode, rombelReport.rows, schoolReport.subjectRows]);

  const toggleExpand = (id: string) => {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExportExcel = () => {
    if (scopeMode === 'rombel') {
      exportRombelCurriculumTargetExcel({
        schoolProfile,
        report: rombelReport,
      });
      pushToast(
        'success',
        `File Excel Laporan Target Kurikulum & Daya Serap (${
          selectedRombel?.namaRombel || 'Rombel'
        }) berhasil diunduh.`
      );
    } else {
      exportSchoolCurriculumTargetExcel({
        schoolProfile,
        report: schoolReport,
      });
      pushToast(
        'success',
        'File Excel Rekapitulasi Target Kurikulum & Taraf Serap Sekolah berhasil diunduh.'
      );
    }
  };

  const handleExportPdf = () => {
    if (scopeMode === 'rombel') {
      generateRombelCurriculumTargetPdf({
        schoolProfile,
        report: rombelReport,
        paperSize,
        orientation: 'landscape',
      });
      pushToast(
        'success',
        `Laporan PDF (${paperSize}) Pencapaian Target Kurikulum & Daya Serap berhasil dicetak.`
      );
    } else {
      generateSchoolCurriculumTargetPdf({
        schoolProfile,
        report: schoolReport,
        paperSize,
        orientation: 'landscape',
      });
      pushToast(
        'success',
        `Rekap PDF (${paperSize}) Target Kurikulum & Taraf Serap Sekolah berhasil dicetak.`
      );
    }
  };

  const activeSummary =
    scopeMode === 'rombel'
      ? {
          ptk: rombelReport.summary.rataPtkPersen,
          ptkSub: `${rombelReport.summary.totalTerlaksanaBasis} / ${rombelReport.summary.totalTargetBasis} ${
            targetBasis === 'tp' ? 'TP' : 'LM'
          } terlaksana`,
          ds: rombelReport.summary.rataDayaSerapAcuanPersen,
          dsSub:
            dayaSerapBasis === 'ketuntasan_kktp'
              ? `Rata NR ${rombelReport.summary.rataNilaiKelas} · Tuntas KKTP ${rombelReport.summary.rataKetuntasanKktpPersen}%`
              : `Rata NR ${rombelReport.summary.rataNilaiKelas} · Tuntas KKTP ${rombelReport.summary.rataKetuntasanKktpPersen}%`,
          tsk: rombelReport.summary.rataTarafSerapPersen,
          tskSkala: rombelReport.summary.rataTarafSerapSkala10,
          predikat: rombelReport.summary.predikatKeseluruhan,
          kategori: rombelReport.summary.kategoriKeseluruhan,
          distribusi: rombelReport.summary.distribusiPredikat,
          klasikalTitle: `${rombelReport.summary.mapelTuntasKlasikal} / ${rombelReport.summary.mapelDenganData} Mapel`,
          klasikalSub: `Tuntas klasikal ≥ 85% · ${rombelReport.summary.mapelTerpetakan}/${rombelReport.summary.totalMapelAktif} terpetakan`,
        }
      : {
          ptk: schoolReport.summary.rataPtkSekolah,
          ptkSub: `${schoolReport.summary.totalRombel} rombel · ${schoolReport.summary.totalMapel} mata pelajaran`,
          ds: schoolReport.summary.rataDayaSerapSekolah,
          dsSub: `Rata NR ${schoolReport.summary.rataNilaiSekolah} · Tuntas KKTP ${schoolReport.summary.rataKetuntasanSekolah}%`,
          tsk: schoolReport.summary.rataTarafSerapSekolah,
          tskSkala: schoolReport.summary.rataTarafSerapSkala10,
          predikat: schoolReport.summary.predikatSekolah,
          kategori: schoolReport.summary.kategoriSekolah,
          distribusi: schoolReport.summary.distribusiPredikat,
          klasikalTitle: `${schoolReport.summary.mapelTerukur} / ${schoolReport.summary.totalMapel} Mapel`,
          klasikalSub: `Mapel terukur lintas ${schoolReport.summary.totalRombel} rombel aktif`,
        };

  return (
    <div className="space-y-6">
      {/* Header & Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <span>Analisis Mutu Kurikulum</span>
              <span aria-hidden="true">·</span>
              <span>Permendikbudristek 21/2022 &amp; 12/2024</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                TP {schoolProfile?.tahunPelajaran || '2026/2027'}
              </span>
            </div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white tracking-tight text-balance">
              Pencapaian Target Kurikulum, Daya Serap &amp; Taraf Serap Kurikulum
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
              Evaluasi keterlaksanaan Tujuan Pembelajaran / Lingkup Materi, daya serap siswa, dan
              taraf serap seluruh mata pelajaran sesuai kaidah standar penilaian dan supervisi Dinas
              Pendidikan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowRegulationPanel((prev) => !prev)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                showRegulationPanel
                  ? 'border-navy-600 bg-navy-50 dark:bg-navy-900/50 text-navy-800 dark:text-navy-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Kaidah &amp; Regulasi</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={rombels.length === 0 || subjects.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Ekspor Excel</span>
            </button>

            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800">
              {(['F4', 'A4'] as PaperSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    paperSize === sz
                      ? 'bg-white dark:bg-slate-700 text-navy-900 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={rombels.length === 0 || subjects.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-800 hover:bg-navy-900 dark:bg-navy-600 dark:hover:bg-navy-500 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak PDF ({paperSize})</span>
            </button>
          </div>
        </div>

        {/* Scope Toggle + Parameter Controls */}
        <div className="mt-5 pt-5 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setScopeMode('rombel')}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  scopeMode === 'rombel'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Per Rombel (Semua Mapel)</span>
              </button>
              <button
                type="button"
                onClick={() => setScopeMode('sekolah')}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  scopeMode === 'sekolah'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Rekap Seluruh Sekolah</span>
              </button>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {rombelReport.formulaLabel}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {scopeMode === 'rombel' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Kelas / Rombel
                </label>
                <select
                  value={selectedRombelId}
                  onChange={(e) => setSelectedRombelId(e.target.value)}
                  className="w-full h-10 px-3 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-500"
                >
                  {sortedRombels.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.namaRombel} (Kelas {r.tingkat} · Fase {r.fase})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Semester Evaluasi
              </label>
              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value as SemesterType | 'Semua')}
                className="w-full h-10 px-3 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-500"
              >
                <option value="Gasal">Semester Gasal</option>
                <option value="Genap">Semester Genap</option>
                <option value="Semua">Semua Semester (Tahunan)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Basis Target Kurikulum (PTK)
              </label>
              <select
                value={targetBasis}
                onChange={(e) => setTargetBasis(e.target.value as TargetBasisMode)}
                className="w-full h-10 px-3 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-500"
              >
                <option value="tp">Tujuan Pembelajaran (TP)</option>
                <option value="lm">Lingkup Materi (LM)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Acuan Daya Serap (DS)
              </label>
              <select
                value={dayaSerapBasis}
                onChange={(e) => setDayaSerapBasis(e.target.value as DayaSerapBasisMode)}
                className="w-full h-10 px-3 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-500"
              >
                <option value="nilai_rata">Rata-Rata Nilai Kelas (NR — Dinas)</option>
                <option value="ketuntasan_kktp">Ketuntasan KKTP (% Siswa ≥ KKTP)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Sumber &amp; Formula Nilai Akhir
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={scoreSource}
                  onChange={(e) => setScoreSource(e.target.value as FinalGradeScoreSource)}
                  aria-label="Sumber Nilai"
                  className="h-10 px-2 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-500"
                >
                  <option value="auto_nilai_jadi">Nilai Jadi</option>
                  <option value="nilai_asli_only">Nilai Asli</option>
                </select>
                <select
                  value={formulaMode}
                  onChange={(e) => setFormulaMode(e.target.value as FinalGradeFormulaMode)}
                  aria-label="Formula Nilai Akhir"
                  className="h-10 px-2 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-500"
                >
                  <option value="kumulatif_langsung">Kumulatif</option>
                  <option value="rata_slm_dan_asas">50% SLM+ASAS</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Regulatory Framework & Official Formula Reference */}
      {showRegulationPanel && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Landasan Regulasi, Rumus Baku &amp; Kriteria Predikat
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Acuan resmi perhitungan Pencapaian Target Kurikulum (PTK), Daya Serap (DS), dan
                Taraf Serap Kurikulum (TSK) di satuan pendidikan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRegulationPanel(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
            >
              Tutup
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                1. Referensi Peraturan Perundang-Undangan
              </h3>
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border-t border-b border-slate-200/80 dark:border-slate-800">
                {CURRICULUM_REGULATION_REFERENCES.map((reg) => (
                  <div key={reg.kode} className="py-2.5">
                    <p className="text-xs font-semibold text-navy-800 dark:text-sky-300">
                      {reg.kode} — {reg.judul}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {reg.ringkasan}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                  2. Rumus Matematis Baku
                </h3>
                <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 font-mono">
                  <p>
                    <strong className="text-slate-900 dark:text-white">PTK (%)</strong> = (TP atau
                    LM Terlaksana / Total TP atau LM Terprogram) × 100%
                  </p>
                  <p>
                    <strong className="text-slate-900 dark:text-white">DS (NR)</strong> = Σ Nilai
                    Akhir Siswa / Jumlah Siswa Dinilai
                  </p>
                  <p>
                    <strong className="text-slate-900 dark:text-white">DS (KKTP)</strong> = (Siswa
                    Mencapai ≥ KKTP / Siswa Dinilai) × 100%
                  </p>
                  <p>
                    <strong className="text-slate-900 dark:text-white">TSK (%)</strong> = (PTK ×
                    Daya Serap Acuan) / 100 &nbsp;|&nbsp;{' '}
                    <strong className="text-slate-900 dark:text-white">Skala 10</strong> = TSK / 10
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                  3. Interval Predikat &amp; Tindak Lanjut
                </h3>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Rentang TSK</th>
                        <th className="py-2 px-3 font-semibold text-center">Predikat</th>
                        <th className="py-2 px-3 font-semibold">Kategori &amp; Tindak Lanjut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                      {TARAF_SERAP_INTERVALS.map((iv) => (
                        <tr key={iv.predikat}>
                          <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                            {iv.rentang}
                          </td>
                          <td
                            className={`py-2 px-3 text-center font-bold ${getPredikatTextClass(
                              iv.predikat
                            )}`}
                          >
                            {iv.predikat}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {iv.kategori}:
                            </span>{' '}
                            {iv.tindakLanjut}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Empty State if no rombel/subjects */}
      {rombels.length === 0 || subjects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <Target className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
            Data Master Rombel atau Mata Pelajaran Belum Tersedia
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
            Silakan lengkapi data Rombel, Mata Pelajaran &amp; KKTP, Pemetaan SLM/ASAS, serta Input
            Butir Soal terlebih dahulu agar analisis target dan daya serap kurikulum dapat dihitung.
          </p>
          {onNavigate && (
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('pemetaan_kompetensi')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-800 hover:bg-navy-900 rounded-xl transition-colors"
              >
                <span>Buka Pemetaan SLM &amp; ASAS</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* 4-Column Executive KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pencapaian Target Kurikulum (PTK)
              </p>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="font-mono tabular-nums font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
                  {activeSummary.ptk}%
                </span>
                <span className="text-xs font-semibold text-navy-700 dark:text-sky-400">
                  Target 100%
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
                {activeSummary.ptkSub}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Daya Serap Kurikulum (DS)
              </p>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="font-mono tabular-nums font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
                  {activeSummary.ds}%
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {dayaSerapBasis === 'ketuntasan_kktp' ? 'Basis KKTP' : 'Basis NR'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
                {activeSummary.dsSub}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Taraf Serap Kurikulum (TSK)
              </p>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="font-mono tabular-nums font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
                  {activeSummary.tsk}%
                </span>
                <span
                  className={`text-sm font-bold ${getPredikatTextClass(activeSummary.predikat)}`}
                >
                  Predikat {activeSummary.predikat} · {activeSummary.kategori}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
                Skala 0–10: {activeSummary.tskSkala.toFixed(2)} / 10,00
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Ketuntasan Klasikal &amp; Distribusi
              </p>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="font-mono tabular-nums font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
                  {activeSummary.klasikalTitle}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  A:{activeSummary.distribusi.A} · B:{activeSummary.distribusi.B} · C:
                  {activeSummary.distribusi.C} · D:{activeSummary.distribusi.D}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                {activeSummary.klasikalSub}
              </p>
            </div>
          </div>

          {/* Comparative Chart: PTK vs Daya Serap vs Taraf Serap across All Subjects */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Grafik Perbandingan PTK, Daya Serap &amp; Taraf Serap per Mata Pelajaran
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {scopeMode === 'rombel' && selectedRombel
                    ? `${selectedRombel.namaRombel} (Kelas ${selectedRombel.tingkat}) · Garis acuan 85% (Standar Ketuntasan Klasikal) & 71% (Batas Minimal Baik)`
                    : `Agregasi seluruh rombel (${schoolReport.summary.totalRombel} kelas) · Garis acuan 85% & 71%`}
                </p>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {chartData.length} Mata Pelajaran
              </div>
            </div>

            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 8 }}
                  barGap={3}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#334155' : '#E2E8F0'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="kode"
                    tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11 }}
                    axisLine={{ stroke: isDark ? '#334155' : '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                      borderColor: isDark ? '#334155' : '#E2E8F0',
                      color: isDark ? '#F8FAFC' : '#0F172A',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.nama || ''
                    }
                    formatter={(value: unknown, name: unknown) => [
                      `${value}%`,
                      name === 'PTK'
                        ? 'Target Kurikulum (PTK)'
                        : name === 'DayaSerap'
                        ? 'Daya Serap (DS)'
                        : 'Taraf Serap (TSK)',
                    ]}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                    formatter={(value) =>
                      value === 'PTK'
                        ? 'Target Kurikulum (PTK %)'
                        : value === 'DayaSerap'
                        ? 'Daya Serap (DS %)'
                        : 'Taraf Serap (TSK %)'
                    }
                  />
                  <ReferenceLine
                    y={85}
                    stroke={isDark ? '#3B82F6' : '#1E3A8A'}
                    strokeDasharray="4 4"
                    label={{
                      value: '85% Klasikal',
                      position: 'insideTopRight',
                      fill: isDark ? '#60A5FA' : '#1E3A8A',
                      fontSize: 10,
                    }}
                  />
                  <ReferenceLine
                    y={71}
                    stroke={isDark ? '#EF4444' : '#DC2626'}
                    strokeDasharray="4 4"
                    label={{
                      value: '71% Batas Baik',
                      position: 'insideBottomRight',
                      fill: isDark ? '#EF4444' : '#DC2626',
                      fontSize: 10,
                    }}
                  />
                  <Bar dataKey="PTK" fill={isDark ? '#3B82F6' : '#1E3A8A'} radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="DayaSerap" fill={isDark ? '#64748B' : '#475569'} radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="TarafSerap" fill={isDark ? '#94A3B8' : '#94A3B8'} radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Main Analytical Table (Rombel View OR School View) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            {/* Table Toolbar */}
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {scopeMode === 'rombel'
                    ? `Tabel Analisis PTK, Daya Serap & Taraf Serap — ${
                        selectedRombel?.namaRombel || ''
                      }`
                    : 'Tabel Rekapitulasi PTK, Daya Serap & Taraf Serap Tingkat Sekolah'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {scopeMode === 'rombel'
                    ? 'Klik baris mata pelajaran untuk melihat rincian keterlaksanaan LM/TP, TP yang belum terukur, dan rekomendasi supervisi.'
                    : 'Agregasi seluruh rombel aktif pada setiap mata pelajaran disertai matriks perbandingan lintas rombel di bawah.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari mapel atau guru..."
                    className="h-9 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-500 w-48"
                  />
                </div>

                <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  {(['ALL', 'A', 'B', 'C', 'D'] as PredikatFilter[]).map((pf) => (
                    <button
                      key={pf}
                      type="button"
                      onClick={() => setPredikatFilter(pf)}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        predikatFilter === pf
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {pf === 'ALL' ? 'Semua' : `Pred. ${pf}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {scopeMode === 'rombel' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-3 px-3 font-semibold text-center w-10">No</th>
                      <th className="py-3 px-3 font-semibold min-w-[200px]">
                        Mata Pelajaran &amp; Guru
                      </th>
                      <th className="py-3 px-2.5 font-semibold text-center">KKTP</th>
                      <th className="py-3 px-2.5 font-semibold text-right">
                        {targetBasis === 'tp' ? 'TP (Lks/Trg)' : 'LM (Lks/Trg)'}
                      </th>
                      <th className="py-3 px-2.5 font-semibold text-right">PTK (%)</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Tuntas/Siswa</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Rata (NR)</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Tuntas KKTP</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Daya Serap</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Taraf Serap</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Skala 10</th>
                      <th className="py-3 px-3 font-semibold min-w-[140px]">Predikat &amp; Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                    {filteredRombelRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={12}
                          className="py-10 px-4 text-center text-slate-500 dark:text-slate-400"
                        >
                          Tidak ada mata pelajaran yang sesuai dengan filter pencarian.
                        </td>
                      </tr>
                    ) : (
                      filteredRombelRows.map((row, idx) => {
                        const isExpanded = Boolean(expandedRowIds[row.subject.id]);
                        return (
                          <React.Fragment key={row.subject.id}>
                            <tr
                              onClick={() => toggleExpand(row.subject.id)}
                              className="hover:bg-slate-50/90 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                            >
                              <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-500">
                                {idx + 1}
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-start gap-2">
                                  <span className="mt-0.5 text-slate-400 shrink-0">
                                    {isExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                      {row.subject.namaMapel}{' '}
                                      <span className="font-mono text-[11px] font-normal text-slate-400">
                                        ({row.subject.kodeMapel})
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                      Guru: {row.guruMapelNama}
                                      {!row.hasMapping && ' · Belum dipetakan'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-2.5 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {row.kktp}
                              </td>
                              <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {row.terlaksanaBasisCount}/{row.targetBasisCount}
                              </td>
                              <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                                {row.ptkPersen}%
                              </td>
                              <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {row.siswaDinilai > 0
                                  ? `${row.siswaTuntas}/${row.siswaDinilai}`
                                  : '-'}
                              </td>
                              <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {row.siswaDinilai > 0 ? row.nilaiRataKelas : '-'}
                              </td>
                              <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {row.siswaDinilai > 0 ? `${row.ketuntasanKktpPersen}%` : '-'}
                              </td>
                              <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-400">
                                {row.siswaDinilai > 0 ? `${row.dayaSerapAcuanPersen}%` : '-'}
                              </td>
                              <td className="py-3 px-2.5 text-right font-mono tabular-nums font-bold text-navy-800 dark:text-white">
                                {row.siswaDinilai > 0 ? `${row.tarafSerapPersen}%` : '-'}
                              </td>
                              <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {row.siswaDinilai > 0 ? row.tarafSerapSkala10.toFixed(2) : '-'}
                              </td>
                              <td className="py-3 px-3">
                                <p
                                  className={`font-semibold ${getPredikatTextClass(row.predikat)}`}
                                >
                                  {row.predikat !== '-'
                                    ? `${row.predikat} · ${row.kategori}`
                                    : 'Belum Dinilai'}
                                </p>
                                {row.siswaDinilai > 0 && (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {row.tuntasKlasikal
                                      ? 'Tuntas Klasikal (≥85%)'
                                      : 'Perlu Remedial Klasikal'}
                                  </p>
                                )}
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-slate-50/70 dark:bg-slate-800/35">
                                <td colSpan={12} className="px-5 py-4">
                                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                                    <div className="space-y-1.5">
                                      <p className="font-semibold text-slate-900 dark:text-white">
                                        Audit Keterlaksanaan Kurikulum
                                      </p>
                                      <p className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                                        LM: {row.terlaksanaLmCount}/{row.targetLmCount} · TP:{' '}
                                        {row.terlaksanaTpCount}/{row.targetTpCount} · Instrumen:{' '}
                                        {row.slmCount} SLM{row.hasAsas ? ' + ASAS' : ''}
                                      </p>
                                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                                        {row.catatanAudit}
                                      </p>
                                    </div>

                                    <div className="space-y-1.5">
                                      <p className="font-semibold text-slate-900 dark:text-white">
                                        {targetBasis === 'tp'
                                          ? 'TP Terprogram Belum Terukur'
                                          : 'LM Aktif Belum Terukur'}
                                      </p>
                                      {(targetBasis === 'tp'
                                        ? row.tpBelumTerlaksana
                                        : row.lmBelumTerlaksana
                                      ).length > 0 ? (
                                        <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400 max-h-28 overflow-y-auto">
                                          {(targetBasis === 'tp'
                                            ? row.tpBelumTerlaksana
                                            : row.lmBelumTerlaksana
                                          )
                                            .slice(0, 8)
                                            .map((item) => (
                                              <li key={item}>{item}</li>
                                            ))}
                                        </ul>
                                      ) : (
                                        <p className="text-emerald-700 dark:text-emerald-400">
                                          {row.hasMapping
                                            ? 'Seluruh target terprogram telah terlaksana dan diujikan.'
                                            : 'Pemetaan LM/TP belum dibuat untuk mapel ini.'}
                                        </p>
                                      )}
                                    </div>

                                    <div className="space-y-2">
                                      <p className="font-semibold text-slate-900 dark:text-white">
                                        Rekomendasi Tindak Lanjut
                                      </p>
                                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                                        {row.rekomendasi}
                                      </p>
                                      {onNavigate && (
                                        <div className="flex flex-wrap items-center gap-3 pt-1">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onNavigate('pemetaan_kompetensi');
                                            }}
                                            className="text-xs font-semibold text-navy-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                                          >
                                            <span>Kelola Pemetaan LM/TP</span>
                                            <ArrowRight className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onNavigate('input_butir_soal');
                                            }}
                                            className="text-xs font-semibold text-navy-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                                          >
                                            <span>Input Butir Soal</span>
                                            <ArrowRight className="w-3 h-3" />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                  {rombelReport.rows.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100/90 dark:bg-slate-800/80 border-t-2 border-slate-300 dark:border-slate-700 font-semibold text-slate-900 dark:text-white">
                        <td className="py-3 px-3" />
                        <td className="py-3 px-3">RATA-RATA / TOTAL ROMBEL</td>
                        <td className="py-3 px-2.5 text-center">-</td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {rombelReport.summary.totalTerlaksanaBasis}/
                          {rombelReport.summary.totalTargetBasis}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {rombelReport.summary.rataPtkPersen}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {rombelReport.summary.mapelTuntasKlasikal}/
                          {rombelReport.summary.mapelDenganData} Mpl
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {rombelReport.summary.rataNilaiKelas}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {rombelReport.summary.rataKetuntasanKktpPersen}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                          {rombelReport.summary.rataDayaSerapAcuanPersen}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {rombelReport.summary.rataTarafSerapPersen}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {rombelReport.summary.rataTarafSerapSkala10.toFixed(2)}
                        </td>
                        <td
                          className={`py-3 px-3 font-bold ${getPredikatTextClass(
                            rombelReport.summary.predikatKeseluruhan
                          )}`}
                        >
                          {rombelReport.summary.predikatKeseluruhan} ·{' '}
                          {rombelReport.summary.kategoriKeseluruhan}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            ) : (
              /* Whole-School Aggregate Table */
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-3 px-3 font-semibold text-center w-10">No</th>
                      <th className="py-3 px-3 font-semibold min-w-[200px]">Mata Pelajaran</th>
                      <th className="py-3 px-2.5 font-semibold text-center">Rombel Terisi</th>
                      <th className="py-3 px-2.5 font-semibold text-right">
                        Total {targetBasis === 'tp' ? 'TP' : 'LM'}
                      </th>
                      <th className="py-3 px-2.5 font-semibold text-right">Rata PTK</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Rata NR</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Tuntas KKTP</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Daya Serap</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Taraf Serap</th>
                      <th className="py-3 px-2.5 font-semibold text-right">Skala 10</th>
                      <th className="py-3 px-3 font-semibold min-w-[160px]">Predikat &amp; Tindak Lanjut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                    {filteredSchoolRows.map((s, idx) => (
                      <tr
                        key={s.subject.id}
                        className="hover:bg-slate-50/90 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {s.subject.namaMapel}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {s.subject.kodeMapel} · {s.subject.kelompok}
                          </p>
                        </td>
                        <td className="py-3 px-2.5 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {s.jumlahRombelTerisi}/{s.jumlahRombelAktif}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {s.totalTerlaksanaBasis}/{s.totalTargetBasis}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {s.rataPtkPersen}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {s.jumlahRombelTerisi > 0 ? s.rataNilaiKelas : '-'}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {s.jumlahRombelTerisi > 0 ? `${s.rataKetuntasanKktpPersen}%` : '-'}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-400">
                          {s.jumlahRombelTerisi > 0 ? `${s.rataDayaSerapAcuanPersen}%` : '-'}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums font-bold text-navy-800 dark:text-white">
                          {s.jumlahRombelTerisi > 0 ? `${s.rataTarafSerapPersen}%` : '-'}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {s.jumlahRombelTerisi > 0 ? s.rataTarafSerapSkala10.toFixed(2) : '-'}
                        </td>
                        <td className="py-3 px-3">
                          <p className={`font-semibold ${getPredikatTextClass(s.predikat)}`}>
                            {s.predikat !== '-'
                              ? `${s.predikat} · ${s.kategori}`
                              : 'Belum Dinilai'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {s.rekomendasi}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {schoolReport.subjectRows.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100/90 dark:bg-slate-800/80 border-t-2 border-slate-300 dark:border-slate-700 font-semibold text-slate-900 dark:text-white">
                        <td className="py-3 px-3" />
                        <td className="py-3 px-3">RATA-RATA SATUAN PENDIDIKAN</td>
                        <td className="py-3 px-2.5 text-center font-mono tabular-nums">
                          {schoolReport.summary.mapelTerukur}/{schoolReport.summary.totalMapel}
                        </td>
                        <td className="py-3 px-2.5 text-right">-</td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {schoolReport.summary.rataPtkSekolah}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {schoolReport.summary.rataNilaiSekolah}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {schoolReport.summary.rataKetuntasanSekolah}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                          {schoolReport.summary.rataDayaSerapSekolah}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {schoolReport.summary.rataTarafSerapSekolah}%
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                          {schoolReport.summary.rataTarafSerapSkala10.toFixed(2)}
                        </td>
                        <td
                          className={`py-3 px-3 font-bold ${getPredikatTextClass(
                            schoolReport.summary.predikatSekolah
                          )}`}
                        >
                          {schoolReport.summary.predikatSekolah} ·{' '}
                          {schoolReport.summary.kategoriSekolah}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>

          {/* School Mode Secondary Matrix: Mapel x Rombel Taraf Serap */}
          {scopeMode === 'sekolah' && schoolReport.rombels.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Matriks Taraf Serap Kurikulum (TSK %) Lintas Rombel
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Perbandingan langsung persentase Taraf Serap &amp; Predikat setiap mata pelajaran
                  pada seluruh rombongan belajar.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2.5 px-3 font-semibold text-center w-10">No</th>
                      <th className="py-2.5 px-3 font-semibold min-w-[180px]">Mata Pelajaran</th>
                      {schoolReport.rombels.map((r) => (
                        <th
                          key={r.id}
                          className="py-2.5 px-2.5 font-semibold text-center whitespace-nowrap"
                        >
                          {r.namaRombel}
                        </th>
                      ))}
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Rata Sekolah
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                    {filteredSchoolRows.map((s, idx) => (
                      <tr
                        key={s.subject.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                          {s.subject.namaMapel}{' '}
                          <span className="text-[11px] font-mono text-slate-400">
                            ({s.subject.kodeMapel})
                          </span>
                        </td>
                        {schoolReport.rombels.map((r) => {
                          const cell = s.byRombel[r.id];
                          if (!cell || !cell.hasAnyData) {
                            return (
                              <td
                                key={r.id}
                                className="py-2.5 px-2.5 text-center font-mono text-slate-400"
                              >
                                -
                              </td>
                            );
                          }
                          return (
                            <td
                              key={r.id}
                              className="py-2.5 px-2.5 text-center font-mono tabular-nums whitespace-nowrap"
                            >
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {cell.tarafSerapPersen}%
                              </span>{' '}
                              <span
                                className={`font-bold ${getPredikatTextClass(cell.predikat)}`}
                              >
                                ({cell.predikat})
                              </span>
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {s.jumlahRombelTerisi > 0 ? `${s.rataTarafSerapPersen}%` : '-'}{' '}
                          <span className={getPredikatTextClass(s.predikat)}>
                            {s.predikat !== '-' ? `(${s.predikat})` : ''}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Subtle Regulatory Footnote */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-start gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
              <span>
                Perhitungan otomatis bersumber dari Pemetaan LM/TP, Input Butir Soal SLM/ASAS, dan
                Pengolahan Nilai Jadi sesuai Permendikbudristek No. 16/2022, No. 21/2022 &amp; No.
                12/2024.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowRegulationPanel(true)}
              className="text-xs font-semibold text-navy-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Lihat Dasar Hukum Lengkap
            </button>
          </div>
        </>
      )}
    </div>
  );
};
