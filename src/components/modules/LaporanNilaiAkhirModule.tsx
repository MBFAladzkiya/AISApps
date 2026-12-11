import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  Grid3X3,
  ListChecks,
  Printer,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import {
  computeClassFinalLedger,
  computeSubjectFinalGrades,
  type FinalGradeCalculationOptions,
  type FinalGradeFormulaMode,
  type FinalGradeScoreSource,
} from '../../lib/finalGradeEngine';
import {
  exportClassFinalLedgerExcel,
  exportFinalGradeSubjectExcel,
  exportStudentTpScoresExcel,
  exportTpExtremesPerSubjectExcel,
} from '../../lib/excelService';
import {
  generateClassFinalLedgerPdf,
  generateFinalGradeSubjectPdf,
  generateStudentTpScoresPdf,
  generateTpExtremesPerSubjectPdf,
} from '../../lib/pdfService';
import {
  getKktpKey,
  resolveGuruMapel,
  type ActiveTab,
  type PaperSize,
} from '../../types/siakad';
import { GuruMapelBar } from '../GuruMapelBar';

type ViewMode = 'per_mapel' | 'capaian_tp_siswa' | 'semua_mapel' | 'tp_tertinggi_terendah';
type TpReportSubView = 'per_mapel_rekap' | 'per_siswa_matriks';

interface LaporanNilaiAkhirModuleProps {
  onNavigate?: (tab: ActiveTab) => void;
}

export const LaporanNilaiAkhirModule: React.FC<LaporanNilaiAkhirModuleProps> = ({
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
    currentUserProfile,
    users,
    pushToast,
  } = useSiakad();

  const [viewMode, setViewMode] = useState<ViewMode>('per_mapel');
  const [selectedRombelId, setSelectedRombelId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [scoreSource, setScoreSource] = useState<FinalGradeScoreSource>('auto_nilai_jadi');
  const [formulaMode, setFormulaMode] = useState<FinalGradeFormulaMode>('kumulatif_langsung');
  const [roundToInteger, setRoundToInteger] = useState<boolean>(true);
  const [paperSize, setPaperSize] = useState<PaperSize>('F4');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [guruMapelNama, setGuruMapelNama] = useState<string>('');
  const [guruMapelNbm, setGuruMapelNbm] = useState<string>('');
  const [expandedStudentIds, setExpandedStudentIds] = useState<Record<string, boolean>>({});
  const [expandedTpSubjectIds, setExpandedTpSubjectIds] = useState<Record<string, boolean>>({});
  const [tpSubView, setTpSubView] = useState<TpReportSubView>('per_mapel_rekap');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const activeSubjectsForRombel = useMemo(() => {
    const sorted = [...subjects].sort((a, b) => a.urutan - b.urutan);
    if (!selectedRombel) return sorted;
    const key = getKktpKey(selectedRombel.tingkat);
    const filtered = sorted.filter((s) => s.aktifPerJenjang[key]);
    return filtered.length > 0 ? filtered : sorted;
  }, [subjects, selectedRombel]);

  useEffect(() => {
    if (activeSubjectsForRombel.length === 0) return;
    if (!selectedSubjectId || !activeSubjectsForRombel.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(activeSubjectsForRombel[0].id);
    }
  }, [activeSubjectsForRombel, selectedSubjectId]);

  const selectedSubject = useMemo(
    () =>
      activeSubjectsForRombel.find((s) => s.id === selectedSubjectId) ||
      activeSubjectsForRombel[0] ||
      null,
    [activeSubjectsForRombel, selectedSubjectId]
  );

  const calcOptions = useMemo<FinalGradeCalculationOptions>(
    () => ({
      scoreSource,
      formulaMode,
      roundToInteger,
    }),
    [scoreSource, formulaMode, roundToInteger]
  );

  // Resolve Guru Mapel signing authority for selected rombel + subject
  const resolvedGuruMapel = useMemo(() => {
    const matchedProc = gradeProcessings.find(
      (g) =>
        g.rombelId === selectedRombel?.id &&
        g.subjectId === selectedSubject?.id &&
        g.guruMapelNama?.trim()
    );
    const matchedItem = itemAssessments.find(
      (i) =>
        i.rombelId === selectedRombel?.id &&
        i.subjectId === selectedSubject?.id &&
        i.guruMapelNama?.trim()
    );
    const matchedMap = competencyMappings.find(
      (m) =>
        m.rombelId === selectedRombel?.id &&
        m.subjectId === selectedSubject?.id &&
        m.guruMapelNama?.trim()
    );
    return resolveGuruMapel({
      record: matchedProc || matchedItem || matchedMap,
      subject: selectedSubject,
      rombelId: selectedRombel?.id,
      currentUser: currentUserProfile,
      fallbackRombel: selectedRombel,
    });
  }, [
    gradeProcessings,
    itemAssessments,
    competencyMappings,
    selectedSubject,
    selectedRombel,
    currentUserProfile,
  ]);

  const defaultSubjectGuru = useMemo(
    () =>
      resolveGuruMapel({
        subject: selectedSubject,
        rombelId: selectedRombel?.id,
        currentUser: currentUserProfile,
        fallbackRombel: selectedRombel,
      }),
    [selectedSubject, selectedRombel, currentUserProfile]
  );

  useEffect(() => {
    setGuruMapelNama(resolvedGuruMapel.nama);
    setGuruMapelNbm(resolvedGuruMapel.nbm);
  }, [resolvedGuruMapel.nama, resolvedGuruMapel.nbm, selectedRombel?.id, selectedSubject?.id]);

  // Compute per-subject cumulative SLM + ASAS report including TP tertinggi & terendah
  const subjectReport = useMemo(
    () =>
      computeSubjectFinalGrades({
        rombel: selectedRombel,
        subject: selectedSubject,
        students,
        itemAssessments,
        gradeProcessings,
        competencyMappings,
        options: calcOptions,
      }),
    [
      selectedRombel,
      selectedSubject,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      calcOptions,
    ]
  );

  // Compute multi-subject homeroom ledger including TP tertinggi & terendah per mapel
  const classLedger = useMemo(
    () =>
      computeClassFinalLedger({
        rombel: selectedRombel,
        subjects,
        students,
        itemAssessments,
        gradeProcessings,
        competencyMappings,
        options: calcOptions,
      }),
    [
      selectedRombel,
      subjects,
      students,
      itemAssessments,
      gradeProcessings,
      competencyMappings,
      calcOptions,
    ]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSubjectRows = useMemo(() => {
    if (!normalizedQuery) return subjectReport.rows;
    return subjectReport.rows.filter(
      (r) =>
        r.namaLengkap.toLowerCase().includes(normalizedQuery) ||
        r.nis.toLowerCase().includes(normalizedQuery) ||
        r.nisn.toLowerCase().includes(normalizedQuery)
    );
  }, [subjectReport.rows, normalizedQuery]);

  const filteredLedgerRows = useMemo(() => {
    if (!normalizedQuery) return classLedger.rows;
    return classLedger.rows.filter(
      (r) =>
        r.namaLengkap.toLowerCase().includes(normalizedQuery) ||
        r.nis.toLowerCase().includes(normalizedQuery) ||
        r.nisn.toLowerCase().includes(normalizedQuery)
    );
  }, [classLedger.rows, normalizedQuery]);

  const filteredTpSubjectCols = useMemo(() => {
    if (!normalizedQuery) return classLedger.subjectColumns;
    return classLedger.subjectColumns.filter((col) => {
      const hay = [
        col.subject.kodeMapel,
        col.subject.namaMapel,
        col.classTpTertinggi?.kodeTp || '',
        col.classTpTertinggi?.deskripsi || '',
        col.classTpTerendah?.kodeTp || '',
        col.classTpTerendah?.deskripsi || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [classLedger.subjectColumns, normalizedQuery]);

  const tpExtremesSummary = useMemo(() => {
    type BestTpStat = {
      kodeMapel: string;
      namaMapel: string;
      kodeTp: string;
      rataNilai: number;
    };
    type LowestTpStat = {
      kodeMapel: string;
      namaMapel: string;
      kodeTp: string;
      rataNilai: number;
      kktp: number;
    };

    const cols = classLedger.subjectColumns;
    const withTp = cols.filter((c) => c.classTpTertinggi !== null);
    const withGap = cols.filter((c) => c.selisihTp !== null);
    const avgGap =
      withGap.length > 0
        ? Math.round(
            (withGap.reduce((acc, c) => acc + (c.selisihTp ?? 0), 0) / withGap.length) * 10
          ) / 10
        : null;

    let bestTp: BestTpStat | null = null;
    let lowestTp: LowestTpStat | null = null;
    let belowKktpCount = 0;

    for (const col of cols) {
      if (col.classTpTertinggi) {
        if (!bestTp || col.classTpTertinggi.rataNilai > bestTp.rataNilai) {
          bestTp = {
            kodeMapel: col.subject.kodeMapel,
            namaMapel: col.subject.namaMapel,
            kodeTp: col.classTpTertinggi.kodeTp,
            rataNilai: col.classTpTertinggi.rataNilai,
          };
        }
      }
      const low = col.classTpTerendah || col.classTpTertinggi;
      if (low) {
        if (!lowestTp || low.rataNilai < lowestTp.rataNilai) {
          lowestTp = {
            kodeMapel: col.subject.kodeMapel,
            namaMapel: col.subject.namaMapel,
            kodeTp: low.kodeTp,
            rataNilai: low.rataNilai,
            kktp: col.kktp,
          };
        }
      }
      if (col.classTpTerendah && col.classTpTerendah.rataNilai < col.kktp) {
        belowKktpCount += 1;
      }
    }

    return {
      totalMapel: cols.length,
      mapelDenganTp: withTp.length,
      bestTp,
      lowestTp,
      belowKktpCount,
      avgGap,
    };
  }, [classLedger.subjectColumns]);

  const toggleExpandStudent = (studentId: string) => {
    setExpandedStudentIds((prev) => ({
      ...prev,
      [studentId]: !prev[studentId],
    }));
  };

  const toggleExpandTpSubject = (subjectId: string) => {
    setExpandedTpSubjectIds((prev) => ({
      ...prev,
      [subjectId]: !prev[subjectId],
    }));
  };

  const handleCopyCapaian = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      pushToast('success', 'Deskripsi capaian kompetensi disalin ke papan klip.');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      pushToast('error', 'Gagal menyalin teks ke papan klip.');
    }
  };

  const handleExportPdf = () => {
    if (!selectedRombel) {
      pushToast('error', 'Pilih rombongan belajar terlebih dahulu.');
      return;
    }
    if (viewMode === 'per_mapel') {
      if (!selectedSubject) {
        pushToast('error', 'Pilih mata pelajaran terlebih dahulu.');
        return;
      }
      generateFinalGradeSubjectPdf({
        schoolProfile,
        report: subjectReport,
        paperSize,
        orientation: 'landscape',
        guruMapel: {
          nama: guruMapelNama.trim(),
          nbm: guruMapelNbm.trim(),
        },
      });
      pushToast(
        'success',
        `Laporan Nilai Akhir ${selectedSubject.namaMapel} (${paperSize}) berhasil diunduh.`
      );
    } else if (viewMode === 'capaian_tp_siswa') {
      if (!selectedSubject) {
        pushToast('error', 'Pilih mata pelajaran terlebih dahulu.');
        return;
      }
      generateStudentTpScoresPdf({
        schoolProfile,
        report: subjectReport,
        paperSize,
        orientation: 'landscape',
        guruMapel: {
          nama: guruMapelNama.trim(),
          nbm: guruMapelNbm.trim(),
        },
      });
      pushToast(
        'success',
        `Laporan Capaian Nilai Tiap TP ${selectedSubject.namaMapel} (${paperSize}) berhasil diunduh.`
      );
    } else if (viewMode === 'tp_tertinggi_terendah') {
      generateTpExtremesPerSubjectPdf({
        schoolProfile,
        ledger: classLedger,
        paperSize,
        orientation: 'landscape',
      });
      pushToast(
        'success',
        `Laporan TP Tertinggi & Terendah ${selectedRombel.namaRombel} (${paperSize}) berhasil diunduh.`
      );
    } else {
      generateClassFinalLedgerPdf({
        schoolProfile,
        ledger: classLedger,
        paperSize,
        orientation: 'landscape',
      });
      pushToast(
        'success',
        `Leger Nilai Akhir Semua Mapel ${selectedRombel.namaRombel} (${paperSize}) berhasil diunduh.`
      );
    }
  };

  const handleExportExcel = () => {
    if (!selectedRombel) {
      pushToast('error', 'Pilih rombongan belajar terlebih dahulu.');
      return;
    }
    if (viewMode === 'per_mapel') {
      if (!selectedSubject) {
        pushToast('error', 'Pilih mata pelajaran terlebih dahulu.');
        return;
      }
      exportFinalGradeSubjectExcel({
        schoolProfile,
        report: subjectReport,
        guruMapel: {
          nama: guruMapelNama.trim(),
          nbm: guruMapelNbm.trim(),
        },
      });
      pushToast(
        'success',
        `File Excel Nilai Akhir ${selectedSubject.namaMapel} berhasil diekspor.`
      );
    } else if (viewMode === 'capaian_tp_siswa') {
      if (!selectedSubject) {
        pushToast('error', 'Pilih mata pelajaran terlebih dahulu.');
        return;
      }
      exportStudentTpScoresExcel({
        schoolProfile,
        report: subjectReport,
        guruMapel: {
          nama: guruMapelNama.trim(),
          nbm: guruMapelNbm.trim(),
        },
      });
      pushToast(
        'success',
        `File Excel Capaian Nilai Tiap TP ${selectedSubject.namaMapel} berhasil diekspor.`
      );
    } else if (viewMode === 'tp_tertinggi_terendah') {
      exportTpExtremesPerSubjectExcel({
        schoolProfile,
        ledger: classLedger,
      });
      pushToast(
        'success',
        `File Excel Laporan TP Tertinggi & Terendah ${selectedRombel.namaRombel} berhasil diekspor.`
      );
    } else {
      const perSubjectDetails = classLedger.subjectColumns.map((col) =>
        computeSubjectFinalGrades({
          rombel: selectedRombel,
          subject: col.subject,
          students,
          itemAssessments,
          gradeProcessings,
          competencyMappings,
          options: calcOptions,
        })
      );
      exportClassFinalLedgerExcel({
        schoolProfile,
        ledger: classLedger,
        perSubjectReports: perSubjectDetails,
      });
      pushToast(
        'success',
        `File Excel Leger Nilai Akhir ${selectedRombel.namaRombel} berhasil diekspor.`
      );
    }
  };

  const handleOpenSubjectFromLedger = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setViewMode('per_mapel');
  };

  const renderStatusText = (status: string) => {
    if (status === 'Tercapai') {
      return (
        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          Tercapai
        </span>
      );
    }
    if (status === 'Perlu Bimbingan') {
      return (
        <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
          Perlu Bimbingan
        </span>
      );
    }
    if (status === 'Belum Tercapai') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#DC2626]/20 dark:bg-[#EF4444]/15 dark:text-[#EF4444] dark:border-[#EF4444]/30">
          Belum Tercapai
        </span>
      );
    }
    return <span className="text-xs text-slate-400 dark:text-slate-500">Belum Dinilai</span>;
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header & Export Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Laporan Nilai Akhir &amp; Capaian Kompetensi (SLM + ASAS)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Rekap otomatis nilai akhir kumulatif SLM + ASAS dilengkapi deskripsi capaian kompetensi berbasis nilai TP tertinggi dan TP terendah masing-masing mata pelajaran.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>Ekspor Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-navy-800 hover:bg-navy-900 dark:bg-navy-600 dark:hover:bg-navy-500 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak PDF ({paperSize})</span>
          </button>
        </div>
      </div>

      {/* Mode Switch + Filters + Formula Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          {/* Interactive View Mode Segmented Control */}
          <div className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('per_mapel')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                viewMode === 'per_mapel'
                  ? 'bg-white dark:bg-slate-900 text-navy-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Per Mata Pelajaran</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('capaian_tp_siswa')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                viewMode === 'capaian_tp_siswa'
                  ? 'bg-white dark:bg-slate-900 text-navy-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <ListChecks className="w-4 h-4 shrink-0" />
              <span>Capaian Nilai Tiap TP</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('semua_mapel')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                viewMode === 'semua_mapel'
                  ? 'bg-white dark:bg-slate-900 text-navy-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>Leger Semua Mapel</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tp_tertinggi_terendah')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                viewMode === 'tp_tertinggi_terendah'
                  ? 'bg-white dark:bg-slate-900 text-navy-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <TrendingUp className="w-4 h-4 shrink-0" />
              <span>TP Tertinggi &amp; Terendah</span>
            </button>
          </div>

          {/* Paper Size & Search */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-none sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  viewMode === 'tp_tertinggi_terendah' && tpSubView === 'per_mapel_rekap'
                    ? 'Cari mapel / kode TP...'
                    : 'Cari nama / NIS siswa...'
                }
                className="w-full h-9 pl-8 pr-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['F4', 'A4'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    paperSize === sz
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Selectors Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <div
            className={
              viewMode === 'per_mapel' || viewMode === 'capaian_tp_siswa'
                ? 'md:col-span-4'
                : 'md:col-span-5'
            }
          >
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Kelas / Rombongan Belajar
            </label>
            <select
              value={selectedRombel?.id || ''}
              onChange={(e) => setSelectedRombelId(e.target.value)}
              className="w-full h-10 px-3 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              {sortedRombels.length === 0 ? (
                <option value="">Belum ada data rombel</option>
              ) : (
                sortedRombels.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.namaRombel} — Kelas {r.tingkat} (Fase {r.fase})
                  </option>
                ))
              )}
            </select>
          </div>

          {(viewMode === 'per_mapel' || viewMode === 'capaian_tp_siswa') && (
            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Mata Pelajaran
              </label>
              <select
                value={selectedSubject?.id || ''}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full h-10 px-3 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                {activeSubjectsForRombel.length === 0 ? (
                  <option value="">Belum ada mata pelajaran aktif</option>
                ) : (
                  activeSubjectsForRombel.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.kodeMapel}] {s.namaMapel}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div
            className={
              viewMode === 'per_mapel' || viewMode === 'capaian_tp_siswa'
                ? 'md:col-span-4'
                : 'md:col-span-4'
            }
          >
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Metode Rata-Rata Nilai Akhir
            </label>
            <select
              value={formulaMode}
              onChange={(e) => setFormulaMode(e.target.value as FinalGradeFormulaMode)}
              className="w-full h-10 px-3 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="kumulatif_langsung">
                Kumulatif Langsung: (Σ SLM + ASAS) ÷ N
              </option>
              <option value="rata_slm_dan_asas">
                Berimbang: (Rata-Rata SLM + ASAS) ÷ 2
              </option>
            </select>
          </div>

          {viewMode !== 'per_mapel' && viewMode !== 'capaian_tp_siswa' && (
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Sumber Nilai
              </label>
              <select
                value={scoreSource}
                onChange={(e) => setScoreSource(e.target.value as FinalGradeScoreSource)}
                className="w-full h-10 px-3 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="auto_nilai_jadi">Prioritas Nilai Jadi (R/P) → Asli</option>
                <option value="nilai_asli_only">Nilai Asli Murni Butir Soal</option>
              </select>
            </div>
          )}
        </div>

        {/* Calculation Source & Rounding Controls */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
            {(viewMode === 'per_mapel' || viewMode === 'capaian_tp_siswa') && (
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">Sumber:</span>
                <select
                  value={scoreSource}
                  onChange={(e) => setScoreSource(e.target.value as FinalGradeScoreSource)}
                  className="h-8 px-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
                >
                  <option value="auto_nilai_jadi">
                    Otomatis (Nilai Jadi R/P → Nilai Asli)
                  </option>
                  <option value="nilai_asli_only">Nilai Asli Murni Butir Soal</option>
                </select>
              </div>
            )}

            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={roundToInteger}
                onChange={(e) => setRoundToInteger(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-navy-800 focus:ring-navy-600"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Bulatkan Nilai Akhir ke Bilangan Bulat
              </span>
            </label>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Calculator className="w-3.5 h-3.5 text-navy-700 dark:text-navy-400 shrink-0" />
            <span>
              {viewMode === 'per_mapel' || viewMode === 'capaian_tp_siswa'
                ? subjectReport.formulaLabel
                : classLedger.formulaLabel}
            </span>
          </div>
        </div>

        {/* Signing Teacher Bar (Per Subject & Per TP Modes) */}
        {(viewMode === 'per_mapel' || viewMode === 'capaian_tp_siswa') && selectedSubject && (
          <GuruMapelBar
            nama={guruMapelNama}
            nbm={guruMapelNbm}
            sourceLabel={resolvedGuruMapel.source}
            users={users}
            onChange={(next) => {
              setGuruMapelNama(next.nama);
              setGuruMapelNbm(next.nbm);
            }}
            showReset={
              guruMapelNama !== defaultSubjectGuru.nama ||
              guruMapelNbm !== defaultSubjectGuru.nbm
            }
            onResetDefault={() => {
              setGuruMapelNama(defaultSubjectGuru.nama);
              setGuruMapelNbm(defaultSubjectGuru.nbm);
            }}
          />
        )}
      </div>

      {/* KPI Strip */}
      {viewMode === 'per_mapel' ? (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Rata-Rata Nilai Akhir</span>
              <Award className="w-4 h-4 text-navy-700 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {subjectReport.summary.siswaDinilai > 0
                ? subjectReport.summary.rataRataKelas
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Maks {subjectReport.summary.nilaiTertinggi} · Min {subjectReport.summary.nilaiTerendah}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Ketuntasan KKTP ({subjectReport.kktp})</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-navy-800 dark:text-navy-300">
              {subjectReport.summary.persenKetuntasan}%
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Tercapai {subjectReport.summary.tercapai} · Bimbingan {subjectReport.summary.perluBimbingan} · Belum {subjectReport.summary.belumTercapai}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Rata-Rata Kumulatif SLM</span>
              <Grid3X3 className="w-4 h-4 text-navy-600 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {subjectReport.summary.rataRataSlmKelas !== null
                ? subjectReport.summary.rataRataSlmKelas
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {subjectReport.slmNumbers.length > 0
                ? `${subjectReport.slmNumbers.length} LM terdata (${subjectReport.slmNumbers
                    .map((n) => `LM${n}`)
                    .join(', ')})`
                : 'Belum ada nilai SLM'}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Rata-Rata ASAS</span>
              <SlidersHorizontal className="w-4 h-4 text-navy-600 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {subjectReport.summary.rataRataAsasKelas !== null
                ? subjectReport.summary.rataRataAsasKelas
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {subjectReport.hasAsas
                ? subjectReport.summary.asasUsingNilaiJadi
                  ? 'Menggunakan Nilai Jadi R/P'
                  : 'Menggunakan Nilai Asli Butir'
                : 'Belum ada nilai ASAS'}
            </p>
          </div>
        </div>
      ) : viewMode === 'capaian_tp_siswa' ? (
        (() => {
          const tpList = subjectReport.summary.classTpList;
          const kktpVal = subjectReport.kktp || 75;
          const avgTpAll =
            tpList.length > 0
              ? (tpList.reduce((acc, t) => acc + t.rataNilai, 0) / tpList.length).toFixed(1)
              : '—';
          const avgPersenTuntas =
            tpList.length > 0
              ? (tpList.reduce((acc, t) => acc + t.persenTuntas, 0) / tpList.length).toFixed(1)
              : '0.0';
          const belowKktp = tpList.filter((t) => t.rataNilai < kktpVal).length;
          const gradedTpStudents = subjectReport.rows.filter((r) => r.tpScores.length > 0).length;
          return (
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium">Jumlah TP Terukur</span>
                  <ListChecks className="w-4 h-4 text-navy-700 dark:text-navy-400 shrink-0" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-navy-800 dark:text-navy-300">
                  {tpList.length}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {gradedTpStudents} dari {subjectReport.summary.totalSiswa} siswa terdata · KKTP {kktpVal}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium">Rata-Rata Capaian TP</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {avgTpAll}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Rata-rata ketuntasan TP {avgPersenTuntas}%
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium">TP Tertinggi Kelas</span>
                  <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {subjectReport.summary.classTpTertinggi
                    ? subjectReport.summary.classTpTertinggi.rataNilai
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                  {subjectReport.summary.classTpTertinggi
                    ? `${subjectReport.summary.classTpTertinggi.kodeTp} · Tuntas ${subjectReport.summary.classTpTertinggi.persenTuntas}%`
                    : 'Belum ada data butir soal TP'}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium">TP Terendah Kelas</span>
                  <TrendingDown className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                </div>
                <p
                  className={`mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums ${
                    subjectReport.summary.classTpTerendah &&
                    subjectReport.summary.classTpTerendah.rataNilai < kktpVal
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {subjectReport.summary.classTpTerendah
                    ? subjectReport.summary.classTpTerendah.rataNilai
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                  {subjectReport.summary.classTpTerendah
                    ? `${subjectReport.summary.classTpTerendah.kodeTp} · ${belowKktp} TP < KKTP`
                    : 'Belum ada data butir soal TP'}
                </p>
              </div>
            </div>
          );
        })()
      ) : viewMode === 'tp_tertinggi_terendah' ? (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Mapel Terdata Nilai TP</span>
              <BookOpen className="w-4 h-4 text-navy-700 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-navy-800 dark:text-navy-300">
              {tpExtremesSummary.mapelDenganTp}
              <span className="text-base font-normal text-slate-400 dark:text-slate-500">
                /{tpExtremesSummary.totalMapel}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Mapel memiliki rincian skor butir soal per TP
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">TP Tertinggi Terbaik</span>
              <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {tpExtremesSummary.bestTp ? tpExtremesSummary.bestTp.rataNilai : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
              {tpExtremesSummary.bestTp
                ? `${tpExtremesSummary.bestTp.kodeMapel} · ${tpExtremesSummary.bestTp.kodeTp}`
                : 'Belum ada data TP'}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">TP Terendah Prioritas</span>
              <TrendingDown className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            </div>
            <p
              className={`mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums ${
                tpExtremesSummary.lowestTp &&
                tpExtremesSummary.lowestTp.rataNilai < tpExtremesSummary.lowestTp.kktp
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {tpExtremesSummary.lowestTp ? tpExtremesSummary.lowestTp.rataNilai : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
              {tpExtremesSummary.lowestTp
                ? `${tpExtremesSummary.lowestTp.kodeMapel} · ${tpExtremesSummary.lowestTp.kodeTp} · ${tpExtremesSummary.belowKktpCount} mapel < KKTP`
                : 'Belum ada data TP'}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Rata-Rata Selisih TP</span>
              <SlidersHorizontal className="w-4 h-4 text-navy-600 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {tpExtremesSummary.avgGap !== null ? tpExtremesSummary.avgGap : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Rentang poin antara TP tertinggi &amp; terendah
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Rata-Rata Leger Kelas</span>
              <Award className="w-4 h-4 text-navy-700 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {classLedger.summary.siswaDinilai > 0 ? classLedger.summary.rataRataKelas : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Tertinggi {classLedger.summary.rataTertinggi} · Terendah {classLedger.summary.rataTerendah}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Mata Pelajaran Terisi</span>
              <BookOpen className="w-4 h-4 text-navy-600 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-navy-800 dark:text-navy-300">
              {classLedger.summary.mapelDenganNilai}
              <span className="text-base font-normal text-slate-400 dark:text-slate-500">
                /{classLedger.summary.totalMapelAktif}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Mapel aktif pada Kelas {selectedRombel?.tingkat || '-'}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Peserta Didik Terdata</span>
              <Users className="w-4 h-4 text-navy-600 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {classLedger.summary.siswaDinilai}
              <span className="text-base font-normal text-slate-400 dark:text-slate-500">
                /{classLedger.summary.totalSiswa}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Siswa memiliki nilai SLM/ASAS
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Penandatangan Leger</span>
              <CheckCircle2 className="w-4 h-4 text-navy-600 dark:text-navy-400 shrink-0" />
            </div>
            <p className="mt-2 text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {selectedRombel?.waliKelasNama || 'Wali Kelas Belum Diatur'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
              Wali Kelas · NBM. {selectedRombel?.waliKelasNbm || '-'}
            </p>
          </div>
        </div>
      )}

      {/* Class-Level Highest & Lowest TP Highlight (Per Subject Mode) */}
      {viewMode === 'per_mapel' &&
        (subjectReport.summary.classTpTertinggi || subjectReport.summary.classTpTerendah) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {subjectReport.summary.classTpTertinggi && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <TrendingUp className="w-4 h-4 shrink-0" />
                    Capaian TP Tertinggi Kelas
                  </span>
                  <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                    {subjectReport.summary.classTpTertinggi.kodeTp} · Rata{' '}
                    {subjectReport.summary.classTpTertinggi.rataNilai}
                  </span>
                </div>
                <p className="mt-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {subjectReport.summary.classTpTertinggi.deskripsi}
                </p>
              </div>
            )}

            {subjectReport.summary.classTpTerendah && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                    <TrendingDown className="w-4 h-4 shrink-0" />
                    Capaian TP Terendah Kelas (Prioritas Penguatan)
                  </span>
                  <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400">
                    {subjectReport.summary.classTpTerendah.kodeTp} · Rata{' '}
                    {subjectReport.summary.classTpTerendah.rataNilai}
                  </span>
                </div>
                <p className="mt-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {subjectReport.summary.classTpTerendah.deskripsi}
                </p>
              </div>
            )}
          </div>
        )}

      {/* Main Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {viewMode === 'per_mapel'
                ? `Daftar Nilai Akhir & Capaian TP — ${selectedSubject?.namaMapel || 'Mata Pelajaran'} (${selectedRombel?.namaRombel || '-'})`
                : viewMode === 'capaian_tp_siswa'
                  ? `Matriks Capaian Nilai Tiap TP Siswa — ${selectedSubject?.namaMapel || 'Mata Pelajaran'} (${selectedRombel?.namaRombel || '-'})`
                  : viewMode === 'tp_tertinggi_terendah'
                    ? `Laporan Nilai TP Tertinggi & TP Terendah Masing-Masing Mapel — ${selectedRombel?.namaRombel || '-'}`
                    : `Leger Nilai Akhir Semua Mata Pelajaran — ${selectedRombel?.namaRombel || '-'}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {viewMode === 'per_mapel'
                ? `Tanda (*) menunjukkan komponen Nilai Jadi R/P/Katrol · Capaian disusun otomatis dari nilai TP tertinggi & terendah tiap siswa.`
                : viewMode === 'capaian_tp_siswa'
                  ? `Menampilkan perolehan nilai setiap Tujuan Pembelajaran (skala 0–100) dari seluruh butir soal SLM & ASAS. Arahkan kursor pada nilai untuk melihat rasio skor & deskripsi TP.`
                  : viewMode === 'tp_tertinggi_terendah'
                    ? tpSubView === 'per_mapel_rekap'
                      ? 'Menampilkan nilai rata-rata TP tertinggi dan TP terendah setiap mata pelajaran. Klik nama mapel untuk melihat seluruh TP terukur.'
                      : 'Menampilkan pasangan nilai TP tertinggi (↑) dan TP terendah (↓) masing-masing peserta didik pada setiap mata pelajaran.'
                    : 'Klik baris siswa untuk membuka rincian capaian TP tertinggi & terendah per mata pelajaran, atau klik kode mapel pada header.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
            {viewMode === 'tp_tertinggi_terendah' && (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setTpSubView('per_mapel_rekap')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    tpSubView === 'per_mapel_rekap'
                      ? 'bg-white dark:bg-slate-900 text-navy-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Rekap per Mapel
                </button>
                <button
                  type="button"
                  onClick={() => setTpSubView('per_siswa_matriks')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    tpSubView === 'per_siswa_matriks'
                      ? 'bg-white dark:bg-slate-900 text-navy-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Per Siswa Semua Mapel
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 dark:text-navy-300 hover:underline whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh PDF Resmi</span>
            </button>
          </div>
        </div>

        {viewMode === 'capaian_tp_siswa' ? (
          subjectReport.summary.classTpList.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Belum ada data skor butir soal per TP untuk {selectedSubject?.namaMapel || 'mapel ini'} di {selectedRombel?.namaRombel || 'rombel ini'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-lg mx-auto leading-relaxed">
                Pastikan butir soal SLM/ASAS telah dipetakan ke kode TP (misalnya LM1.TP1, LM1.TP2) dan skor siswa sudah diisi pada modul Input Butir Soal.
              </p>
              {onNavigate && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('input_butir_soal')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-800 hover:bg-navy-900 rounded-lg transition-colors"
                  >
                    <span>Buka Input Butir Soal SLM / ASAS</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <th className="px-3 py-2.5 text-center w-10 sticky left-0 bg-slate-50 dark:bg-slate-800/95 z-10">
                      No
                    </th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap">NIS</th>
                    <th className="px-3 py-2.5 min-w-[200px]">Nama Peserta Didik</th>
                    {subjectReport.summary.classTpList.map((tp) => (
                      <th
                        key={tp.kodeTp}
                        title={`${tp.kodeTp}: ${tp.deskripsi}`}
                        className="px-2.5 py-2.5 text-center whitespace-nowrap cursor-help"
                      >
                        <div className="font-mono font-bold text-navy-800 dark:text-navy-300">
                          {tp.kodeTp}
                        </div>
                        <div className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                          Rata {tp.rataNilai}
                        </div>
                      </th>
                    ))}
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap bg-slate-100/70 dark:bg-slate-800">
                      Rata TP
                    </th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Tuntas TP</th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap">TP Tertinggi</th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap">TP Terendah</th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap bg-slate-100/70 dark:bg-slate-800">
                      Nilai Akhir
                    </th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-[13px]">
                  {filteredSubjectRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9 + subjectReport.summary.classTpList.length}
                        className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                      >
                        Tidak ada siswa yang sesuai dengan kata kunci pencarian.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {filteredSubjectRows.map((r, idx) => {
                        const byCode = new Map(r.tpScores.map((t) => [t.kodeTp, t]));
                        const tpCount = r.tpScores.length;
                        const rataTp =
                          tpCount > 0
                            ? Math.round(
                                (r.tpScores.reduce((acc, t) => acc + t.nilai, 0) / tpCount) * 10
                              ) / 10
                            : null;
                        const tuntasTp = r.tpScores.filter(
                          (t) => t.nilai >= subjectReport.kktp
                        ).length;

                        return (
                          <tr
                            key={r.studentId}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400 sticky left-0 bg-white dark:bg-slate-900">
                              {idx + 1}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {r.nis || '—'}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                              {r.namaLengkap}
                            </td>
                            {subjectReport.summary.classTpList.map((tp) => {
                              const found = byCode.get(tp.kodeTp);
                              const below = found !== undefined && found.nilai < subjectReport.kktp;
                              return (
                                <td
                                  key={`${r.studentId}-${tp.kodeTp}`}
                                  title={
                                    found
                                      ? `${tp.kodeTp}: Nilai ${found.nilai} (Skor ${found.totalSkor}/${found.totalSkorMax}) — ${tp.deskripsi}`
                                      : `${tp.kodeTp}: Belum ada skor`
                                  }
                                  className={`px-2.5 py-2.5 text-center font-mono tabular-nums ${
                                    found === undefined
                                      ? 'text-slate-300 dark:text-slate-600'
                                      : below
                                        ? 'text-red-700 dark:text-red-400 font-bold bg-red-50/40 dark:bg-red-950/15'
                                        : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  }`}
                                >
                                  {found !== undefined ? found.nilai : '—'}
                                </td>
                              );
                            })}
                            <td className="px-2.5 py-2.5 text-center font-mono tabular-nums font-bold text-slate-900 dark:text-white bg-slate-50/70 dark:bg-slate-800/40">
                              {rataTp !== null ? rataTp : '—'}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {tpCount > 0 ? `${tuntasTp}/${tpCount}` : '—'}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {r.tpTertinggi
                                ? `${r.tpTertinggi.kodeTp} (${r.tpTertinggi.nilai})`
                                : '—'}
                            </td>
                            <td
                              className={`px-2.5 py-2.5 text-center font-mono tabular-nums whitespace-nowrap ${
                                r.tpTerendah && r.tpTerendah.nilai < subjectReport.kktp
                                  ? 'text-red-700 dark:text-red-400 font-semibold'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {r.tpTerendah
                                ? `${r.tpTerendah.kodeTp} (${r.tpTerendah.nilai})`
                                : '—'}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono tabular-nums font-bold text-navy-900 dark:text-navy-200 bg-slate-50/70 dark:bg-slate-800/40">
                              {r.nilaiAkhir !== null ? r.nilaiAkhir : '—'}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {renderStatusText(r.status)}
                            </td>
                          </tr>
                        );
                      })}
                      {/* Bottom Class Summary Row */}
                      <tr className="bg-navy-50/70 dark:bg-navy-950/30 border-t-2 border-slate-200 dark:border-slate-700 font-semibold text-xs">
                        <td
                          colSpan={3}
                          className="px-3 py-2.5 text-slate-900 dark:text-slate-100"
                        >
                          Rata-Rata Kelas &amp; % Tuntas per TP (KKTP {subjectReport.kktp})
                        </td>
                        {subjectReport.summary.classTpList.map((tp) => (
                          <td
                            key={`sum-${tp.kodeTp}`}
                            className="px-2.5 py-2.5 text-center font-mono tabular-nums"
                          >
                            <div
                              className={
                                tp.rataNilai < subjectReport.kktp
                                  ? 'text-red-700 dark:text-red-400 font-bold'
                                  : 'text-emerald-700 dark:text-emerald-400 font-bold'
                              }
                            >
                              {tp.rataNilai}
                            </div>
                            <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                              {tp.persenTuntas}%
                            </div>
                          </td>
                        ))}
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-900 dark:text-white">
                          {(
                            subjectReport.summary.classTpList.reduce(
                              (acc, t) => acc + t.rataNilai,
                              0
                            ) / subjectReport.summary.classTpList.length
                          ).toFixed(1)}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          —
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {subjectReport.summary.classTpTertinggi
                            ? `${subjectReport.summary.classTpTertinggi.kodeTp} (${subjectReport.summary.classTpTertinggi.rataNilai})`
                            : '—'}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-red-700 dark:text-red-400 whitespace-nowrap">
                          {subjectReport.summary.classTpTerendah
                            ? `${subjectReport.summary.classTpTerendah.kodeTp} (${subjectReport.summary.classTpTerendah.rataNilai})`
                            : '—'}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums font-bold text-navy-900 dark:text-navy-200">
                          {subjectReport.summary.siswaDinilai > 0
                            ? subjectReport.summary.rataRataKelas
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {subjectReport.summary.persenKetuntasan}% Tuntas
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          )
        ) : viewMode === 'per_mapel' ? (
          !subjectReport.hasAnyData ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Belum ada data nilai SLM maupun ASAS untuk {selectedSubject?.namaMapel || 'mapel ini'} di {selectedRombel?.namaRombel || 'rombel ini'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-lg mx-auto leading-relaxed">
                Nilai akhir kumulatif dan capaian kompetensi TP tertinggi/terendah dihitung otomatis dari skor SLM (LM 1–10) dan ASAS yang diinput pada modul Input Butir Soal maupun Remedial &amp; Nilai Jadi.
              </p>
              {onNavigate && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('input_butir_soal')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-800 hover:bg-navy-900 dark:bg-navy-600 dark:hover:bg-navy-500 rounded-xl transition-colors"
                  >
                    <span>Input Nilai Butir Soal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('remedial_pengayaan')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
                  >
                    <span>Buka Remedial &amp; Nilai Jadi</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <th className="px-3 py-2.5 text-center w-10">No</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">NIS</th>
                    <th className="px-3 py-2.5 min-w-[175px]">Nama Peserta Didik</th>
                    {subjectReport.slmNumbers.map((lmNum) => (
                      <th
                        key={lmNum}
                        className="px-2 py-2.5 text-center whitespace-nowrap font-mono"
                      >
                        LM {lmNum}
                      </th>
                    ))}
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap bg-slate-100/70 dark:bg-slate-800">
                      Rata SLM
                    </th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap">ASAS</th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap bg-navy-50/70 dark:bg-navy-900/40 text-navy-900 dark:text-navy-200">
                      Nilai Akhir
                    </th>
                    <th className="px-2.5 py-2.5 whitespace-nowrap">Status</th>
                    <th className="px-3 py-2.5 min-w-[230px] bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-300">
                      TP Tertinggi
                    </th>
                    <th className="px-3 py-2.5 min-w-[230px] bg-amber-50/50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300">
                      TP Terendah
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-[13px]">
                  {filteredSubjectRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={subjectReport.slmNumbers.length + 9}
                        className="px-4 py-10 text-center text-slate-500 dark:text-slate-400"
                      >
                        Tidak ada peserta didik yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    filteredSubjectRows.map((row, idx) => {
                      const isExpanded = Boolean(expandedStudentIds[`sub_${row.studentId}`]);
                      const copyHighId = `sub_high_${row.studentId}`;
                      const copyLowId = `sub_low_${row.studentId}`;
                      return (
                        <React.Fragment key={row.studentId}>
                          <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors align-top">
                            <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {row.nis || '-'}
                            </td>
                            <td className="px-3 py-3">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {row.namaLengkap}
                              </p>
                              {row.tpScores.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => toggleExpandStudent(`sub_${row.studentId}`)}
                                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-navy-700 dark:text-navy-300 hover:underline"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3 h-3" />
                                  ) : (
                                    <ChevronRight className="w-3 h-3" />
                                  )}
                                  <span>Rincian {row.tpScores.length} TP</span>
                                </button>
                              )}
                            </td>
                            {subjectReport.slmNumbers.map((lmNum) => {
                              const comp = row.slmScores[lmNum];
                              return (
                                <td
                                  key={lmNum}
                                  title={
                                    comp?.source === 'nilai_jadi'
                                      ? 'Diambil dari Nilai Jadi (Remedial/Pengayaan/Katrol)'
                                      : comp?.source === 'nilai_asli'
                                      ? 'Diambil dari Nilai Asli Input Butir Soal'
                                      : 'Belum ada nilai'
                                  }
                                  className="px-2 py-3 text-center font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap"
                                >
                                  {comp && comp.score !== null ? (
                                    <>
                                      {comp.score}
                                      {comp.source === 'nilai_jadi' && (
                                        <sup className="text-[9px] text-navy-600 dark:text-navy-400 ml-0.5">
                                          *
                                        </sup>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-slate-300 dark:text-slate-600">—</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="px-2.5 py-3 text-center font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-800/40">
                              {row.rataSlm !== null ? row.rataSlm : '—'}
                            </td>
                            <td
                              title={
                                row.asas.source === 'nilai_jadi'
                                  ? 'Diambil dari Nilai Jadi ASAS (Remedial/Pengayaan/Katrol)'
                                  : row.asas.source === 'nilai_asli'
                                  ? 'Diambil dari Nilai Asli Butir Soal ASAS'
                                  : 'Belum ada nilai ASAS'
                              }
                              className="px-2.5 py-3 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200"
                            >
                              {row.asas.score !== null ? (
                                <>
                                  {row.asas.score}
                                  {row.asas.source === 'nilai_jadi' && (
                                    <sup className="text-[9px] text-navy-600 dark:text-navy-400 ml-0.5">
                                      *
                                    </sup>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-300 dark:text-slate-600">—</span>
                              )}
                            </td>
                            <td className="px-2.5 py-3 text-center font-mono tabular-nums font-bold text-navy-900 dark:text-white bg-navy-50/50 dark:bg-navy-900/30">
                              {row.nilaiAkhir !== null ? row.nilaiAkhir : '—'}
                            </td>
                            <td className="px-2.5 py-3 whitespace-nowrap">
                              {renderStatusText(row.status)}
                            </td>
                            <td className="px-3 py-3 bg-emerald-50/20 dark:bg-emerald-950/10">
                              {row.tpTertinggi ? (
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-mono tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                      {row.tpTertinggi.kodeTp} ({row.tpTertinggi.nilai})
                                    </p>
                                    <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 leading-relaxed">
                                      {row.capaianTertinggiText}
                                    </p>
                                  </div>
                                  {row.capaianTertinggiText && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopyCapaian(copyHighId, row.capaianTertinggiText)
                                      }
                                      title="Salin deskripsi TP tertinggi"
                                      className="p-1 text-slate-400 hover:text-navy-800 dark:hover:text-navy-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors shrink-0"
                                    >
                                      {copiedKey === copyHighId ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3 bg-amber-50/20 dark:bg-amber-950/10">
                              {row.tpTerendah ? (
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p
                                      className={`font-mono tabular-nums text-xs font-semibold ${
                                        row.tpTerendah.nilai < row.kktp
                                          ? 'text-red-700 dark:text-red-400'
                                          : 'text-amber-700 dark:text-amber-400'
                                      }`}
                                    >
                                      {row.tpTerendah.kodeTp} ({row.tpTerendah.nilai})
                                    </p>
                                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                                      {row.capaianTerendahText}
                                    </p>
                                  </div>
                                  {row.capaianTerendahText && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopyCapaian(copyLowId, row.capaianTerendahText)
                                      }
                                      title="Salin deskripsi TP terendah"
                                      className="p-1 text-slate-400 hover:text-navy-800 dark:hover:text-navy-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors shrink-0"
                                    >
                                      {copiedKey === copyLowId ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              ) : row.tpTertinggi ? (
                                <span className="text-xs text-slate-400 dark:text-slate-500">
                                  Hanya 1 TP terukur
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>
                          </tr>

                          {/* Expandable All-TP Breakdown Row */}
                          {isExpanded && row.tpScores.length > 0 && (
                            <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                              <td
                                colSpan={subjectReport.slmNumbers.length + 9}
                                className="px-5 py-3 border-t border-slate-200/70 dark:border-slate-700/70"
                              >
                                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2">
                                  Rincian Capaian Seluruh TP — {row.namaLengkap}
                                </p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                                  {row.tpScores.map((tp) => {
                                    const isMax = row.tpTertinggi?.kodeTp === tp.kodeTp;
                                    const isMin = row.tpTerendah?.kodeTp === tp.kodeTp;
                                    return (
                                      <div
                                        key={tp.kodeTp}
                                        className="flex items-start justify-between gap-3 py-1 border-b border-slate-200/60 dark:border-slate-700/60"
                                      >
                                        <div className="min-w-0">
                                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                            {tp.kodeTp}
                                          </span>
                                          {isMax && (
                                            <span className="ml-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                              · Tertinggi
                                            </span>
                                          )}
                                          {isMin && (
                                            <span className="ml-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                              · Terendah
                                            </span>
                                          )}
                                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                                            {tp.deskripsi}
                                          </p>
                                        </div>
                                        <div className="text-right font-mono tabular-nums shrink-0">
                                          <span
                                            className={`font-bold ${
                                              tp.nilai < row.kktp
                                                ? 'text-red-700 dark:text-red-400'
                                                : 'text-slate-900 dark:text-slate-100'
                                            }`}
                                          >
                                            {tp.nilai}
                                          </span>
                                          <span className="block text-[10px] text-slate-400">
                                            {tp.totalSkor}/{tp.totalSkorMax}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )
        ) : viewMode === 'tp_tertinggi_terendah' ? (
          tpSubView === 'per_mapel_rekap' ? (
            filteredTpSubjectCols.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Tidak ada mata pelajaran yang sesuai dengan pencarian
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Periksa kata kunci pencarian atau pastikan mata pelajaran aktif pada jenjang kelas ini.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <th className="px-3 py-2.5 text-center w-10">No</th>
                      <th className="px-3 py-2.5 min-w-[200px]">Mata Pelajaran</th>
                      <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Rata Akhir</th>
                      <th className="px-3 py-2.5 min-w-[250px] bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-300">
                        TP Tertinggi (Nilai &amp; Deskripsi)
                      </th>
                      <th className="px-3 py-2.5 min-w-[250px] bg-amber-50/50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300">
                        TP Terendah (Nilai &amp; Deskripsi)
                      </th>
                      <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Selisih</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Rincian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-[13px]">
                    {filteredTpSubjectCols.map((col, idx) => {
                      const isExpanded = Boolean(expandedTpSubjectIds[col.subject.id]);
                      const lowBelowKktp =
                        col.classTpTerendah !== null && col.classTpTerendah.rataNilai < col.kktp;
                      return (
                        <React.Fragment key={col.subject.id}>
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top transition-colors">
                            <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-3">
                              <button
                                type="button"
                                onClick={() =>
                                  col.classTpList.length > 0 &&
                                  toggleExpandTpSubject(col.subject.id)
                                }
                                className="inline-flex items-start gap-1.5 text-left font-semibold text-slate-900 dark:text-slate-100 hover:text-navy-800 dark:hover:text-navy-300 transition-colors"
                              >
                                {col.classTpList.length > 0 ? (
                                  isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                                  )
                                ) : (
                                  <span className="w-3.5 shrink-0" />
                                )}
                                <span>
                                  <span className="font-mono text-navy-800 dark:text-navy-300 mr-1">
                                    [{col.subject.kodeMapel}]
                                  </span>
                                  {col.subject.namaMapel}
                                </span>
                              </button>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 pl-5 font-mono tabular-nums">
                                KKTP {col.kktp} · {col.totalTpDinilai} TP terukur · {col.slmCount} SLM
                                {col.hasAsas ? ' + ASAS' : ''}
                              </p>
                            </td>
                            <td className="px-2.5 py-3 text-center font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                              {col.rataRataMapel !== null ? col.rataRataMapel : '—'}
                            </td>
                            <td className="px-3 py-3 bg-emerald-50/20 dark:bg-emerald-950/10">
                              {col.classTpTertinggi ? (
                                <div>
                                  <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                      {col.classTpTertinggi.kodeTp}
                                    </span>
                                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                                      {col.classTpTertinggi.rataNilai}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-snug">
                                    {col.classTpTertinggi.deskripsi}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400 dark:text-slate-500">
                                  Belum ada data skor butir soal per TP
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 bg-amber-50/20 dark:bg-amber-950/10">
                              {col.classTpTerendah ? (
                                <div>
                                  <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                                    <span
                                      className={`font-bold ${
                                        lowBelowKktp
                                          ? 'text-red-700 dark:text-red-400'
                                          : 'text-amber-700 dark:text-amber-400'
                                      }`}
                                    >
                                      {col.classTpTerendah.kodeTp}
                                    </span>
                                    <span
                                      className={`text-sm font-bold ${
                                        lowBelowKktp
                                          ? 'text-red-700 dark:text-red-400'
                                          : 'text-amber-700 dark:text-amber-400'
                                      }`}
                                    >
                                      {col.classTpTerendah.rataNilai}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-snug">
                                    {col.classTpTerendah.deskripsi}
                                  </p>
                                  <p
                                    className={`text-[11px] font-medium mt-1 ${
                                      lowBelowKktp
                                        ? 'text-red-700 dark:text-red-400'
                                        : 'text-emerald-700 dark:text-emerald-400'
                                    }`}
                                  >
                                    {lowBelowKktp
                                      ? `Di bawah KKTP (${col.kktp}) · Prioritas penguatan`
                                      : `Memenuhi KKTP (${col.kktp})`}
                                  </p>
                                </div>
                              ) : col.classTpTertinggi ? (
                                <span className="text-xs text-slate-400 dark:text-slate-500">
                                  Baru 1 TP terukur pada mapel ini
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>
                            <td className="px-2.5 py-3 text-center font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                              {col.selisihTp !== null ? col.selisihTp : '—'}
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleOpenSubjectFromLedger(col.subject.id)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 dark:text-navy-300 hover:underline"
                              >
                                <span>Buka Mapel</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>

                          {/* Expandable All-TP List for this Subject */}
                          {isExpanded && col.classTpList.length > 0 && (
                            <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                              <td
                                colSpan={7}
                                className="px-5 py-3.5 border-t border-slate-200/70 dark:border-slate-700/70"
                              >
                                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2">
                                  Daftar Lengkap Rata-Rata Seluruh TP — {col.subject.namaMapel} ({col.classTpList.length} TP)
                                </p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                                  {col.classTpList.map((tp) => {
                                    const isMax = col.classTpTertinggi?.kodeTp === tp.kodeTp;
                                    const isMin = col.classTpTerendah?.kodeTp === tp.kodeTp;
                                    return (
                                      <div
                                        key={tp.kodeTp}
                                        className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-200/70 dark:border-slate-700/70"
                                      >
                                        <div className="min-w-0">
                                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                            {tp.kodeTp}
                                          </span>
                                          {isMax && (
                                            <span className="ml-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                              · TP Tertinggi
                                            </span>
                                          )}
                                          {isMin && (
                                            <span className="ml-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                              · TP Terendah
                                            </span>
                                          )}
                                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                                            {tp.deskripsi}
                                          </p>
                                        </div>
                                        <div className="text-right font-mono tabular-nums shrink-0">
                                          <span
                                            className={`font-bold ${
                                              tp.rataNilai < col.kktp
                                                ? 'text-red-700 dark:text-red-400'
                                                : 'text-slate-900 dark:text-slate-100'
                                            }`}
                                          >
                                            {tp.rataNilai}
                                          </span>
                                          <span className="block text-[10px] text-slate-400">
                                            {tp.jumlahSiswa} siswa
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : classLedger.rows.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Belum ada peserta didik terdaftar pada rombel ini
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Tambahkan peserta didik pada menu Biodata Peserta Didik untuk melihat rincian TP per siswa.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <th className="px-3 py-2.5 text-center w-10">No</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">NIS</th>
                    <th className="px-3 py-2.5 min-w-[180px]">Nama Peserta Didik</th>
                    {classLedger.subjectColumns.map((col) => (
                      <th
                        key={col.subject.id}
                        className="px-2.5 py-2 text-center whitespace-nowrap min-w-[115px]"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenSubjectFromLedger(col.subject.id)}
                          title={`Buka rincian ${col.subject.namaMapel}`}
                          className="inline-flex flex-col items-center hover:text-navy-800 dark:hover:text-navy-300 transition-colors"
                        >
                          <span className="font-mono font-bold">{col.subject.kodeMapel}</span>
                          <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                            ↑ Tertinggi / ↓ Terendah
                          </span>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredLedgerRows.map((row, idx) => (
                    <tr
                      key={row.studentId}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {row.nis || '-'}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.namaLengkap}
                      </td>
                      {classLedger.subjectColumns.map((col) => {
                        const sc = row.scoresBySubjectId[col.subject.id];
                        const high = sc?.tpTertinggi;
                        const low = sc?.tpTerendah;
                        return (
                          <td
                            key={col.subject.id}
                            title={
                              high
                                ? `${col.subject.namaMapel}\nTertinggi: ${high.kodeTp} (${high.nilai}) — ${high.deskripsi}${
                                    low
                                      ? `\nTerendah: ${low.kodeTp} (${low.nilai}) — ${low.deskripsi}`
                                      : ''
                                  }`
                                : `${col.subject.namaMapel}: Belum ada skor TP`
                            }
                            className="px-2.5 py-2 text-center font-mono tabular-nums align-middle"
                          >
                            {high ? (
                              <div className="space-y-0.5 leading-tight">
                                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                  ↑ {high.kodeTp} ({high.nilai})
                                </div>
                                {low ? (
                                  <div
                                    className={`text-[11px] font-semibold whitespace-nowrap ${
                                      low.nilai < col.kktp
                                        ? 'text-red-700 dark:text-red-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    ↓ {low.kodeTp} ({low.nilai})
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-slate-400">1 TP</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-300 dark:text-slate-600">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : classLedger.rows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Belum ada peserta didik terdaftar pada rombel ini
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Tambahkan peserta didik pada menu Biodata Peserta Didik untuk melihat leger nilai akhir.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="px-3 py-2.5 text-center w-10">No</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">NIS</th>
                  <th className="px-3 py-2.5 min-w-[190px]">Nama Peserta Didik</th>
                  {classLedger.subjectColumns.map((col) => (
                    <th key={col.subject.id} className="px-2 py-2 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenSubjectFromLedger(col.subject.id)}
                        title={`Lihat rincian SLM + ASAS & capaian TP ${col.subject.namaMapel} (KKTP ${col.kktp})`}
                        className="inline-flex flex-col items-center hover:text-navy-800 dark:hover:text-navy-300 transition-colors"
                      >
                        <span className="font-mono font-bold">{col.subject.kodeMapel}</span>
                        <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                          KKTP {col.kktp}
                        </span>
                      </button>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-center whitespace-nowrap bg-slate-100/70 dark:bg-slate-800">
                    Jumlah
                  </th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap bg-navy-50/70 dark:bg-navy-900/40 text-navy-900 dark:text-navy-200">
                    Rata-Rata
                  </th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Tuntas</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Rank</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-[13px]">
                {filteredLedgerRows.map((row, idx) => {
                  const isExpanded = Boolean(expandedStudentIds[`led_${row.studentId}`]);
                  const gradedSubjectCols = classLedger.subjectColumns.filter(
                    (c) => row.scoresBySubjectId[c.subject.id]?.nilaiAkhir !== null
                  );
                  return (
                    <React.Fragment key={row.studentId}>
                      <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.nis || '-'}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => toggleExpandStudent(`led_${row.studentId}`)}
                            className="inline-flex items-center gap-1.5 text-left font-medium text-slate-900 dark:text-slate-100 hover:text-navy-800 dark:hover:text-navy-300 transition-colors"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span>{row.namaLengkap}</span>
                          </button>
                        </td>
                        {classLedger.subjectColumns.map((col) => {
                          const sc = row.scoresBySubjectId[col.subject.id];
                          const val = sc?.nilaiAkhir;
                          const belowKktp = val !== null && val !== undefined && val < col.kktp;
                          return (
                            <td
                              key={col.subject.id}
                              title={
                                val !== null && val !== undefined
                                  ? `${col.subject.namaMapel}: NA ${val}${
                                      sc.tpTertinggi
                                        ? ` | TP Tertinggi ${sc.tpTertinggi.kodeTp} (${sc.tpTertinggi.nilai})`
                                        : ''
                                    }${
                                      sc.tpTerendah
                                        ? ` | TP Terendah ${sc.tpTerendah.kodeTp} (${sc.tpTerendah.nilai})`
                                        : ''
                                    }`
                                  : `${col.subject.namaMapel}: Belum dinilai`
                              }
                              className={`px-2 py-2.5 text-center font-mono tabular-nums ${
                                val === null || val === undefined
                                  ? 'text-slate-300 dark:text-slate-600'
                                  : belowKktp
                                  ? 'text-red-700 dark:text-red-400 font-semibold'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {val !== null && val !== undefined ? val : '—'}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-800/40">
                          {row.mapelDinilai > 0 ? row.jumlahNilai : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-navy-900 dark:text-white bg-navy-50/50 dark:bg-navy-900/30">
                          {row.rataRataSemuaMapel !== null ? row.rataRataSemuaMapel : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {row.mapelDinilai > 0 ? `${row.mapelTuntas}/${row.mapelDinilai}` : '—'}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                          {row.peringkat !== null ? row.peringkat : '—'}
                        </td>
                      </tr>

                      {/* Expandable Per-Subject Capaian Kompetensi (TP Tertinggi & Terendah) */}
                      {isExpanded && (
                        <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                          <td
                            colSpan={classLedger.subjectColumns.length + 7}
                            className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-700/80"
                          >
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-2.5">
                              Capaian Nilai &amp; TP Tertinggi/Terendah per Mata Pelajaran — {row.namaLengkap}
                            </p>
                            {gradedSubjectCols.length === 0 ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Belum ada nilai SLM maupun ASAS yang tercatat untuk siswa ini.
                              </p>
                            ) : (
                              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900">
                                {gradedSubjectCols.map((col) => {
                                  const sc = row.scoresBySubjectId[col.subject.id];
                                  const cKey = `led_${row.studentId}_${col.subject.id}`;
                                  return (
                                    <div
                                      key={col.subject.id}
                                      className="p-3 flex flex-col lg:flex-row lg:items-start gap-2 lg:gap-4 text-xs"
                                    >
                                      <div className="lg:w-48 shrink-0">
                                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                                          {col.subject.namaMapel}
                                        </p>
                                        <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                          Nilai Akhir:{' '}
                                          <span className="font-bold text-navy-900 dark:text-white">
                                            {sc.nilaiAkhir}
                                          </span>{' '}
                                          · KKTP {sc.kktp}
                                        </p>
                                      </div>

                                      <div className="flex-1 min-w-0 space-y-1">
                                        {sc.tpTertinggi ? (
                                          <>
                                            <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                                              <span className="font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                                                TP Tertinggi {sc.tpTertinggi.kodeTp} ({sc.tpTertinggi.nilai}):
                                              </span>{' '}
                                              {sc.capaianTertinggiText}
                                            </p>
                                            {sc.tpTerendah && (
                                              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                                                <span
                                                  className={`font-semibold font-mono tabular-nums ${
                                                    sc.tpTerendah.nilai < sc.kktp
                                                      ? 'text-red-700 dark:text-red-400'
                                                      : 'text-amber-700 dark:text-amber-400'
                                                  }`}
                                                >
                                                  TP Terendah {sc.tpTerendah.kodeTp} ({sc.tpTerendah.nilai}):
                                                </span>{' '}
                                                {sc.capaianTerendahText}
                                              </p>
                                            )}
                                          </>
                                        ) : (
                                          <p className="text-slate-400 dark:text-slate-500">
                                            Belum ada rincian skor butir soal per TP untuk mapel ini.
                                          </p>
                                        )}
                                      </div>

                                      {sc.capaianKompetensi && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleCopyCapaian(cKey, sc.capaianKompetensi)
                                          }
                                          className="self-start inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-navy-800 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg shrink-0"
                                        >
                                          {copiedKey === cKey ? (
                                            <Check className="w-3 h-3 text-emerald-600" />
                                          ) : (
                                            <Copy className="w-3 h-3" />
                                          )}
                                          <span>Salin</span>
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}

                {/* Class Average Footer Row */}
                <tr className="bg-slate-100/90 dark:bg-slate-800/80 font-semibold border-t border-slate-300 dark:border-slate-700">
                  <td colSpan={3} className="px-3 py-2.5 text-xs text-slate-800 dark:text-slate-100">
                    Rata-Rata Kelas per Mata Pelajaran
                  </td>
                  {classLedger.subjectColumns.map((col) => (
                    <td
                      key={col.subject.id}
                      className="px-2 py-2.5 text-center font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    >
                      {col.rataRataMapel !== null ? col.rataRataMapel : '—'}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-center text-slate-400">—</td>
                  <td className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-navy-900 dark:text-white">
                    {classLedger.summary.siswaDinilai > 0 ? classLedger.summary.rataRataKelas : '—'}
                  </td>
                  <td colSpan={2} className="px-3 py-2.5" />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Summary Table of Highest & Lowest TP per Subject (All-Subjects Ledger Mode) */}
      {viewMode === 'semua_mapel' && classLedger.subjectColumns.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Ringkasan Capaian TP Tertinggi &amp; Terendah Masing-Masing Mata Pelajaran
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Perbandingan tujuan pembelajaran dengan rata-rata capaian tertinggi dan terendah pada setiap mata pelajaran di {selectedRombel?.namaRombel || 'rombel ini'}.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="px-3 py-2.5 min-w-[180px]">Mata Pelajaran</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Rata Akhir</th>
                  <th className="px-3 py-2.5 min-w-[260px]">TP Tertinggi Kelas</th>
                  <th className="px-3 py-2.5 min-w-[260px]">TP Terendah Kelas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {classLedger.subjectColumns.map((col) => (
                  <tr
                    key={col.subject.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                  >
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => handleOpenSubjectFromLedger(col.subject.id)}
                        className="text-left font-semibold text-navy-800 dark:text-navy-300 hover:underline"
                      >
                        [{col.subject.kodeMapel}] {col.subject.namaMapel}
                      </button>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                        KKTP {col.kktp} · {col.slmCount} SLM{col.hasAsas ? ' + ASAS' : ''}
                      </p>
                    </td>
                    <td className="px-2.5 py-3 text-center font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {col.rataRataMapel !== null ? col.rataRataMapel : '—'}
                    </td>
                    <td className="px-3 py-3">
                      {col.classTpTertinggi ? (
                        <div>
                          <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            {col.classTpTertinggi.kodeTp} ({col.classTpTertinggi.rataNilai})
                          </span>
                          <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-snug">
                            {col.classTpTertinggi.deskripsi}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {col.classTpTerendah ? (
                        <div>
                          <span
                            className={`font-mono tabular-nums font-semibold ${
                              col.classTpTerendah.rataNilai < col.kktp
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {col.classTpTerendah.kodeTp} ({col.classTpTerendah.rataNilai})
                          </span>
                          <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-snug">
                            {col.classTpTerendah.deskripsi}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Per-TP Description & Class Mastery Breakdown Card (Capaian Nilai Tiap TP Mode) */}
      {viewMode === 'capaian_tp_siswa' && subjectReport.summary.classTpList.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Rekapitulasi &amp; Deskripsi Tiap Tujuan Pembelajaran ({subjectReport.summary.classTpList.length} TP)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Rincian kompetensi, rata-rata kelas, rentang nilai, serta persentase ketuntasan siswa terhadap KKTP ({subjectReport.kktp}) untuk masing-masing TP.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="px-3 py-2.5 text-center w-10">No</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Kode TP</th>
                  <th className="px-3 py-2.5 min-w-[280px]">Deskripsi Tujuan Pembelajaran</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Rata Kelas</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Tertinggi</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Terendah</th>
                  <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Tuntas KKTP</th>
                  <th className="px-3 py-2.5 min-w-[150px]">% Ketuntasan</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-[13px]">
                {subjectReport.summary.classTpList.map((tp, idx) => {
                  const belowKktp = tp.rataNilai < subjectReport.kktp;
                  return (
                    <tr
                      key={tp.kodeTp}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top transition-colors"
                    >
                      <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-navy-800 dark:text-navy-300 whitespace-nowrap">
                        {tp.kodeTp}
                      </td>
                      <td className="px-3 py-3 text-slate-700 dark:text-slate-200 leading-relaxed">
                        {tp.deskripsi}
                      </td>
                      <td
                        className={`px-2.5 py-3 text-center font-mono tabular-nums font-bold ${
                          belowKktp
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {tp.rataNilai}
                      </td>
                      <td className="px-2.5 py-3 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {tp.nilaiTertinggi}
                      </td>
                      <td className="px-2.5 py-3 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {tp.nilaiTerendah}
                      </td>
                      <td className="px-2.5 py-3 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {tp.tuntasCount}/{tp.jumlahSiswa} siswa
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                belowKktp ? 'bg-red-500' : 'bg-emerald-600'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(0, tp.persenTuntas))}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 w-11 text-right">
                            {tp.persenTuntas}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {belowKktp ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#DC2626]/20 dark:bg-[#EF4444]/15 dark:text-[#EF4444] dark:border-[#EF4444]/30">
                            Perlu Penguatan
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            Memenuhi KKTP
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
