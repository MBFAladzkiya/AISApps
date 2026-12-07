import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Download,
  FileBarChart2,
  Printer,
  Search,
  Target,
  UserX,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSiakad } from '../../context/SiakadContext';
import { useTheme } from '../../context/ThemeContext';
import { exportItemAnalyticsExcel } from '../../lib/excelService';
import { computeItemAnalytics } from '../../lib/itemAnalytics';
import { generateItemAnalyticsPdf } from '../../lib/pdfService';
import { GuruMapelBar } from '../GuruMapelBar';
import {
  getFaseByTingkat,
  getKktpKey,
  resolveGuruMapel,
  type ActiveTab,
  type ItemAssessmentMode,
  type PaperSize,
  type SemesterType,
} from '../../types/siakad';

type AnalysisTab = 'statistik' | 'instrumen' | 'kesalahan';

interface AnalisisButirModuleProps {
  onNavigate?: (tab: ActiveTab) => void;
}

export const AnalisisButirModule: React.FC<AnalisisButirModuleProps> = ({ onNavigate }) => {
  const {
    schoolProfile,
    rombels,
    subjects,
    students,
    competencyMappings,
    itemAssessments,
    currentUserProfile,
    users,
  } = useSiakad();
  const { isDark } = useTheme();

  const [activeSubTab, setActiveSubTab] = useState<AnalysisTab>('statistik');
  const [mode, setMode] = useState<ItemAssessmentMode>('SLM');
  const [selectedRombelId, setSelectedRombelId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedLmNumber, setSelectedLmNumber] = useState<number>(1);
  const [selectedSemester, setSelectedSemester] = useState<SemesterType>(
    schoolProfile?.semester || 'Gasal'
  );
  const [pdfPaperSize, setPdfPaperSize] = useState<PaperSize>('F4');
  const [guruMapelNama, setGuruMapelNama] = useState<string>('');
  const [guruMapelNbm, setGuruMapelNbm] = useState<string>('');

  // Filter controls for Student Error Mapping
  const [studentSearch, setStudentSearch] = useState('');
  const [onlyNotMastered, setOnlyNotMastered] = useState(false);

  // Auto-select the first available saved ItemAssessment on initial mount if present
  const [autoInitialized, setAutoInitialized] = useState(false);

  useEffect(() => {
    if (autoInitialized) return;
    if (itemAssessments.length > 0) {
      const first = itemAssessments[0];
      setMode(first.mode);
      setSelectedRombelId(first.rombelId);
      setSelectedSubjectId(first.subjectId);
      setSelectedLmNumber(first.mode === 'SLM' ? Math.max(1, first.lmNumber) : 1);
      setSelectedSemester(first.semester);
      setAutoInitialized(true);
    } else if (rombels.length > 0 && subjects.length > 0) {
      setSelectedRombelId(rombels[0].id);
      setSelectedSubjectId(subjects[0].id);
      setSelectedSemester(schoolProfile?.semester || 'Gasal');
      setAutoInitialized(true);
    }
  }, [itemAssessments, rombels, subjects, schoolProfile?.semester, autoInitialized]);

  const currentRombel = useMemo(
    () => rombels.find((r) => r.id === selectedRombelId) || null,
    [rombels, selectedRombelId]
  );

  const availableSubjects = useMemo(() => {
    if (!currentRombel) return subjects;
    const key = getKktpKey(currentRombel.tingkat);
    const active = subjects.filter((s) => s.aktifPerJenjang[key]);
    return active.length > 0 ? active : subjects;
  }, [subjects, currentRombel]);

  useEffect(() => {
    if (
      availableSubjects.length > 0 &&
      selectedSubjectId &&
      !availableSubjects.some((s) => s.id === selectedSubjectId)
    ) {
      setSelectedSubjectId(availableSubjects[0].id);
    }
  }, [availableSubjects, selectedSubjectId]);

  const currentSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  );

  const currentKktp = useMemo(() => {
    if (!currentRombel || !currentSubject) return 75;
    return currentSubject.kktpPerJenjang[getKktpKey(currentRombel.tingkat)] ?? 75;
  }, [currentRombel, currentSubject]);

  const rombelStudents = useMemo(() => {
    if (!currentRombel) return [];
    return students
      .filter((s) => s.rombelId === currentRombel.id && s.statusSiswa === 'Aktif')
      .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));
  }, [students, currentRombel]);

  // Match the saved ItemAssessment automatically (zero re-entry!)
  const matchedAssessment = useMemo(() => {
    if (!currentRombel || !currentSubject) return null;
    const targetLm = mode === 'ASAS' ? 0 : selectedLmNumber;
    return (
      itemAssessments.find(
        (doc) =>
          doc.mode === mode &&
          doc.lmNumber === targetLm &&
          doc.rombelId === currentRombel.id &&
          doc.subjectId === currentSubject.id &&
          doc.semester === selectedSemester
      ) || null
    );
  }, [itemAssessments, mode, selectedLmNumber, currentRombel, currentSubject, selectedSemester]);

  const linkedMapping = useMemo(() => {
    if (!currentRombel || !currentSubject) return null;
    return (
      competencyMappings.find(
        (m) =>
          m.subjectId === currentSubject.id &&
          m.semester === selectedSemester &&
          (m.rombelId === currentRombel.id ||
            (m.rombelId === '' && m.tingkat === currentRombel.tingkat))
      ) || null
    );
  }, [competencyMappings, currentRombel, currentSubject, selectedSemester]);

  const resolvedDefaultGuru = useMemo(
    () =>
      resolveGuruMapel({
        record: matchedAssessment,
        secondaryRecord: linkedMapping,
        subject: currentSubject,
        rombelId: currentRombel?.id,
        currentUser: currentUserProfile,
        fallbackRombel: currentRombel,
      }),
    [matchedAssessment, linkedMapping, currentSubject, currentRombel, currentUserProfile]
  );

  useEffect(() => {
    setGuruMapelNama(resolvedDefaultGuru.nama);
    setGuruMapelNbm(resolvedDefaultGuru.nbm);
  }, [
    resolvedDefaultGuru.nama,
    resolvedDefaultGuru.nbm,
    selectedRombelId,
    selectedSubjectId,
    mode,
    selectedLmNumber,
    selectedSemester,
  ]);

  const summary = useMemo(() => {
    if (!matchedAssessment || matchedAssessment.questions.length === 0) return null;
    return computeItemAnalytics({
      itemAssessment: matchedAssessment,
      students: rombelStudents,
      kktp: currentKktp,
      mapping: linkedMapping,
    });
  }, [matchedAssessment, rombelStudents, currentKktp, linkedMapping]);

  const filteredStudentErrors = useMemo(() => {
    if (!summary) return [];
    const q = studentSearch.trim().toLowerCase();
    return summary.studentErrors.filter((st) => {
      if (onlyNotMastered && st.tuntas) return false;
      if (!q) return true;
      return (
        st.namaLengkap.toLowerCase().includes(q) ||
        st.nis.toLowerCase().includes(q) ||
        st.tpBelumTuntas.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [summary, studentSearch, onlyNotMastered]);

  const selectSavedInstrument = (docId: string) => {
    const found = itemAssessments.find((i) => i.id === docId);
    if (!found) return;
    setMode(found.mode);
    setSelectedRombelId(found.rombelId);
    setSelectedSubjectId(found.subjectId);
    if (found.mode === 'SLM') {
      setSelectedLmNumber(Math.max(1, found.lmNumber));
    }
    setSelectedSemester(found.semester);
  };

  const handleExportExcel = () => {
    if (!summary || !currentRombel || !currentSubject) return;
    exportItemAnalyticsExcel({
      mode,
      lmNumber: mode === 'ASAS' ? 0 : selectedLmNumber,
      rombelNama: currentRombel.namaRombel,
      subjectName: currentSubject.namaMapel,
      subjectCode: currentSubject.kodeMapel,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      semester: selectedSemester,
      kktp: currentKktp,
      summary,
    });
  };

  const handleExportPdf = () => {
    if (!summary || !currentRombel || !currentSubject) return;
    generateItemAnalyticsPdf({
      mode,
      lmNumber: mode === 'ASAS' ? 0 : selectedLmNumber,
      paperSize: pdfPaperSize,
      schoolProfile,
      rombelNama: currentRombel.namaRombel,
      tingkat: currentRombel.tingkat,
      subjectName: currentSubject.namaMapel,
      subjectCode: currentSubject.kodeMapel,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      semester: selectedSemester,
      kktp: currentKktp,
      guruMapel: { nama: guruMapelNama.trim(), nbm: guruMapelNbm.trim() },
      summary,
    });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Analisis Butir Soal & Daya Serap
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Analisis otomatis tanpa input ulang: indeks kesukaran tiap soal, daya serap per TP, pemetaan kesalahan siswa, serta statistik & distribusi frekuensi nilai.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <select
              value={pdfPaperSize}
              onChange={(e) => setPdfPaperSize(e.target.value as PaperSize)}
              aria-label="Ukuran Kertas PDF"
              className="px-2.5 py-2 text-xs font-mono font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border-r border-slate-200 dark:border-slate-800 focus:outline-none"
            >
              <option value="F4">F4</option>
              <option value="A4">A4</option>
            </select>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!summary}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Laporan PDF
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!summary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor Analisis (.xlsx)
          </button>
        </div>
      </div>

      {/* Filter & Quick Jump Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          {/* Mode */}
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Evaluasi
            </label>
            <div className="grid grid-cols-2 border border-slate-300 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-800/60">
              {(['SLM', 'ASAS'] as ItemAssessmentMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-2 text-xs font-semibold transition-colors ${
                    mode === m
                      ? 'bg-navy-800 dark:bg-navy-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Kelas */}
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Kelas / Rombel
            </label>
            <select
              value={selectedRombelId}
              onChange={(e) => setSelectedRombelId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              {rombels.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.namaRombel} (Kls {r.tingkat} · Fase {getFaseByTingkat(r.tingkat)})
                </option>
              ))}
            </select>
          </div>

          {/* Mapel */}
          <div className={mode === 'SLM' ? 'md:col-span-3' : 'md:col-span-5'}>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Mata Pelajaran{' '}
              <span className="font-mono font-normal text-navy-700 dark:text-navy-300">· KKTP {currentKktp}</span>
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              {availableSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.kodeMapel}] {s.namaMapel}
                </option>
              ))}
            </select>
          </div>

          {/* LM selector for SLM */}
          {mode === 'SLM' && (
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Lingkup Materi
              </label>
              <select
                value={selectedLmNumber}
                onChange={(e) => setSelectedLmNumber(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              >
                {Array.from({ length: 10 }, (_, idx) => idx + 1).map((lmNum) => (
                  <option key={lmNum} value={lmNum}>
                    LM {lmNum}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Semester */}
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Semester
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value as SemesterType)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              <option value="Gasal">Gasal</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
        </div>

        {/* Guru Mata Pelajaran Penandatangan */}
        {currentRombel && currentSubject && (
          <GuruMapelBar
            nama={guruMapelNama}
            nbm={guruMapelNbm}
            sourceLabel={resolvedDefaultGuru.source}
            users={users}
            showReset={
              guruMapelNama !== resolvedDefaultGuru.nama ||
              guruMapelNbm !== resolvedDefaultGuru.nbm
            }
            onResetDefault={() => {
              setGuruMapelNama(resolvedDefaultGuru.nama);
              setGuruMapelNbm(resolvedDefaultGuru.nbm);
            }}
            onChange={({ nama, nbm }) => {
              setGuruMapelNama(nama);
              setGuruMapelNbm(nbm);
            }}
          />
        )}

        {/* Quick Jump to Already-Saved Item Assessments */}
        {itemAssessments.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Sumber data otomatis dari modul <strong>Input Butir Soal</strong> ({itemAssessments.length} instrumen tersimpan):
            </span>
            <select
              value={matchedAssessment?.id || ''}
              onChange={(e) => selectSavedInstrument(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none max-w-xs"
            >
              <option value="">-- Lompat ke Instrumen Tersimpan --</option>
              {itemAssessments.map((ia) => {
                const sb = subjects.find((s) => s.id === ia.subjectId);
                return (
                  <option key={ia.id} value={ia.id}>
                    {ia.rombelNama} · {sb?.kodeMapel || ia.subjectId} ·{' '}
                    {ia.mode === 'ASAS' ? 'ASAS' : `SLM LM ${ia.lmNumber}`} ({ia.semester}) —{' '}
                    {ia.questions.length} Soal
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Empty State when no item assessment exists for selected filter */}
      {!summary ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center space-y-4">
          <FileBarChart2 className="w-9 h-9 text-slate-400 mx-auto" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Belum Ada Data Skor Butir Soal untuk Kombinasi Ini
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-lg mx-auto leading-relaxed">
              Analisis Butir Soal & Daya Serap bekerja otomatis berdasarkan data skor siswa yang disimpan pada modul{' '}
              <strong>Input Butir Soal</strong> untuk{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {currentRombel?.namaRombel || 'Kelas'} · {currentSubject?.namaMapel || 'Mapel'} ·{' '}
                {mode === 'ASAS' ? 'ASAS' : `SLM LM ${selectedLmNumber}`} ({selectedSemester})
              </span>
              .
            </p>
          </div>

          <div className="flex items-center justify-center gap-3 flex-wrap">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('input_butir_soal')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg"
              >
                Buka Input Butir Soal
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {itemAssessments.length > 0 && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800/80 max-w-2xl mx-auto text-left">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
                Atau pilih instrumen yang sudah memiliki data skor:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {itemAssessments.slice(0, 6).map((ia) => {
                  const sb = subjects.find((s) => s.id === ia.subjectId);
                  return (
                    <button
                      key={ia.id}
                      type="button"
                      onClick={() => selectSavedInstrument(ia.id)}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-navy-400 dark:hover:border-navy-500 hover:bg-navy-50/60 dark:hover:bg-navy-900/40 text-left transition-colors"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {ia.rombelNama} · {sb?.namaMapel || ia.subjectId}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {ia.mode === 'ASAS' ? 'ASAS' : `SLM LM ${ia.lmNumber}`} ({ia.semester}) ·{' '}
                        {ia.questions.length} butir soal
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Top 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Nilai Tertinggi / Terendah</div>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-bold text-navy-700 dark:text-navy-300">
                  {summary.nilaiTertinggi}
                </span>
                <span className="text-slate-300">/</span>
                <span className="text-xl font-semibold text-slate-700 dark:text-slate-300">
                  {summary.nilaiTerendah}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                Rentang nilai dari {summary.totalSiswa} peserta didik
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Rata-Rata Kelas</div>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span
                  className={`text-2xl font-bold ${
                    summary.rataRataKelas >= currentKktp ? 'text-navy-700 dark:text-navy-300' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {summary.rataRataKelas}
                </span>
                <span className="text-xs text-slate-400">KKTP {currentKktp}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                {summary.jumlahTuntas} dari {summary.totalSiswa} siswa tuntas ({summary.ketuntasanKlasikalPersen}%)
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Persentase Daya Serap Kelas</div>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {summary.dayaSerapKelasPersen}%
                </span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full ${
                    summary.dayaSerapKelasPersen >= currentKktp ? 'bg-navy-700 dark:bg-navy-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.min(100, summary.dayaSerapKelasPersen)}%` }}
                />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Kriteria Instrumen ({summary.totalSoal} Soal)
              </div>
              <div className="mt-2 flex items-center gap-3 font-mono text-sm font-bold tabular-nums">
                <span className="text-navy-700 dark:text-navy-300">Baik: {summary.soalBaikCount}</span>
                <span className="text-amber-700 dark:text-amber-400">Cukup: {summary.soalCukupCount}</span>
                <span className="text-red-700 dark:text-red-400">Kurang: {summary.soalKurangCount}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                Indeks kesukaran ideal P = 0,30 – 0,70
              </p>
            </div>
          </div>

          {/* Tabbed Analytics Workbench */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 px-6 flex items-center gap-6 overflow-x-auto bg-slate-50/60 dark:bg-slate-800/50">
              <button
                type="button"
                onClick={() => setActiveSubTab('statistik')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  activeSubTab === 'statistik'
                    ? 'border-navy-800 dark:border-navy-400 text-navy-800 dark:text-navy-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                1. Statistik & Distribusi Frekuensi
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('instrumen')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  activeSubTab === 'instrumen'
                    ? 'border-navy-800 dark:border-navy-400 text-navy-800 dark:text-navy-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Target className="w-4 h-4" />
                2. Analisis Instrumen & Daya Serap TP
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('kesalahan')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  activeSubTab === 'kesalahan'
                    ? 'border-navy-800 dark:border-navy-400 text-navy-800 dark:text-navy-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <UserX className="w-4 h-4" />
                3. Pemetaan Kesalahan Siswa
              </button>
            </div>

            {/* ================================================================= */}
            {/* TAB 1: STATISTIK EVALUASI BELAJAR & DISTRIBUSI FREKUENSI (0-100) */}
            {/* ================================================================= */}
            {activeSubTab === 'statistik' && (
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Histogram / Bar Chart (7 Cols) */}
                  <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                    <div className="mb-4">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Grafik Distribusi Frekuensi Nilai Siswa (Rentang 0–100)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Jumlah peserta didik pada setiap interval 10 poin (biru navy menandakan rentang mencapai KKTP {currentKktp}).
                      </p>
                    </div>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={summary.frequencyDistribution}
                          margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke={isDark ? '#334155' : '#E2E8F0'}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#475569' }}
                            axisLine={{ stroke: isDark ? '#334155' : '#E2E8F0' }}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            formatter={(value: unknown) => [`${String(value)} Siswa`, 'Frekuensi']}
                            contentStyle={{
                              borderRadius: '10px',
                              border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                              backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                              color: isDark ? '#F8FAFC' : '#0F172A',
                              fontSize: '12px',
                            }}
                          />
                          <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                            {summary.frequencyDistribution.map((entry) => {
                              const binStart = entry.max - 10;
                              const color =
                                entry.max >= currentKktp && binStart + 1 >= currentKktp - 5
                                  ? isDark
                                    ? '#3B82F6'
                                    : '#1E3A8A'
                                  : entry.max >= Math.max(0, currentKktp - 15)
                                  ? isDark
                                    ? '#94A3B8'
                                    : '#64748B'
                                  : isDark
                                  ? '#EF4444'
                                  : '#DC2626';
                              return <Cell key={entry.label} fill={color} />;
                            })}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Frequency Distribution Table (5 Cols) */}
                  <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Tabel Distribusi Frekuensi Siswa (0–10 s.d. 91–100)
                      </h3>
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-2 px-4">Rentang Nilai</th>
                          <th className="py-2 px-3 text-center">Frekuensi</th>
                          <th className="py-2 px-4 text-right">Persentase</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                        {summary.frequencyDistribution.map((bin) => (
                          <tr
                            key={bin.label}
                            className={bin.count > 0 ? 'bg-white' : 'bg-slate-50/40 text-slate-400'}
                          >
                            <td className="py-2 px-4 font-semibold text-slate-800 dark:text-slate-200">{bin.label}</td>
                            <td className="py-2 px-3 text-center font-bold">
                              {bin.count} siswa
                            </td>
                            <td className="py-2 px-4 text-right">
                              <div className="inline-flex items-center gap-2 justify-end">
                                <div className="w-16 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden hidden sm:block">
                                  <div
                                    className="h-full bg-navy-700 dark:bg-navy-500"
                                    style={{ width: `${bin.percentage}%` }}
                                  />
                                </div>
                                <span>{bin.percentage}%</span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 font-mono font-bold text-slate-900 dark:text-slate-100">
                          <td className="py-2 px-4 font-sans">Total</td>
                          <td className="py-2 px-3 text-center">{summary.totalSiswa} siswa</td>
                          <td className="py-2 px-4 text-right">100%</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 2: ANALISIS INSTRUMEN (INDEKS KESUKARAN) & DAYA SERAP PER TP */}
            {/* ================================================================= */}
            {activeSubTab === 'instrumen' && (
              <div className="p-6 space-y-6">
                {/* Part A: Daya Serap per TP / Indikator */}
                <div className="space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      A. Persentase Daya Serap per Tujuan Pembelajaran (TP) / Indikator
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Dihitung otomatis dari rasio total skor perolehan seluruh siswa terhadap total skor maksimal seluruh soal pada setiap Kode TP.
                    </p>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-3 px-4 w-28">Kode TP</th>
                          <th className="py-3 px-4">Indikator / Tujuan Pembelajaran</th>
                          <th className="py-3 px-3 text-center w-28">No. Soal</th>
                          <th className="py-3 px-4 w-44">Daya Serap (%)</th>
                          <th className="py-3 px-3 text-center w-32">Status (KKTP {currentKktp})</th>
                          <th className="py-3 px-4">Rekomendasi Tindak Lanjut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {summary.tpAbsorption.map((tp) => (
                          <tr key={tp.kodeTp} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                            <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">
                              {tp.kodeTp}
                            </td>
                            <td className="py-3 px-4 text-slate-700 dark:text-slate-300 leading-relaxed">
                              {tp.deskripsi}
                            </td>
                            <td className="py-3 px-3 text-center font-mono text-slate-600 dark:text-slate-400">
                              {tp.questionNos.map((n) => `#${n}`).join(', ')}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className={`h-full ${
                                      tp.tuntasKktp ? 'bg-navy-700 dark:bg-navy-500' : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${Math.min(100, tp.dayaSerapPersen)}%` }}
                                  />
                                </div>
                                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 w-12 text-right tabular-nums">
                                  {tp.dayaSerapPersen}%
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center font-semibold">
                              {tp.tuntasKktp ? (
                                <span className="inline-flex items-center gap-1 text-navy-700 dark:text-navy-300">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Tercapai
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Remedial
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{tp.rekomendasi}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Part B: Analisis Butir Soal (Indeks Kesukaran P & Kriteria Baik/Cukup/Kurang) */}
                <div className="space-y-3 pt-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        B. Analisis Indeks Kesukaran & Kriteria Instrumen Tiap Butir Soal
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Kriteria: <strong className="text-navy-700 dark:text-navy-300">Baik</strong> (P = 0,30–0,70),{' '}
                        <strong className="text-amber-700 dark:text-amber-400">Cukup</strong> (0,20–0,29 atau 0,71–0,85),{' '}
                        <strong className="text-red-700 dark:text-red-400">Kurang</strong> (P &lt; 0,20 terlalu sukar atau P &gt; 0,85 terlalu mudah).
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-3 px-3 text-center w-14">No.</th>
                          <th className="py-3 px-3">Jenis Soal</th>
                          <th className="py-3 px-3">Kode TP</th>
                          <th className="py-3 px-3 text-center">Max</th>
                          <th className="py-3 px-3 text-center">Rata Skor</th>
                          <th className="py-3 px-3 text-center">Indeks (P)</th>
                          <th className="py-3 px-3 text-center">Daya Serap</th>
                          <th className="py-3 px-3">Tingkat Kesukaran</th>
                          <th className="py-3 px-3 text-center">Kriteria</th>
                          <th className="py-3 px-3 text-center">B / K / S</th>
                          <th className="py-3 px-3">Rekomendasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {summary.questionAnalysis.map((q) => {
                          const criteriaStyle =
                            q.kriteriaInstrumen === 'Baik'
                              ? 'bg-navy-50 dark:bg-navy-900/40 text-navy-800 dark:text-navy-300 border-navy-200 dark:border-navy-800'
                              : q.kriteriaInstrumen === 'Cukup'
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                              : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border-red-200 dark:border-red-900/70';
                          return (
                            <tr key={q.no} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                              <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                                #{q.no}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {q.jenis}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {q.kodeTp}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                                {q.skorMax}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                                {q.rataSkor.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                {q.indeksKesukaran.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {q.dayaSerapPersen}%
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {q.tingkatKesukaran}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${criteriaStyle}`}
                                >
                                  {q.kriteriaInstrumen}
                                </span>
                              </td>
                              <td
                                className="py-2.5 px-3 text-center font-mono text-[11px] tabular-nums whitespace-nowrap"
                                title="Benar Penuh / Kurang (Parsial) / Salah Total (0)"
                              >
                                <span className="text-navy-700 dark:text-navy-300 font-semibold">
                                  {q.jumlahBenarPenuh}
                                </span>
                                <span className="text-slate-300">/</span>
                                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                  {q.jumlahKurang}
                                </span>
                                <span className="text-slate-300">/</span>
                                <span className="text-red-700 dark:text-red-400 font-semibold">
                                  {q.jumlahSalahTotal}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{q.rekomendasi}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* TAB 3: PEMETAAN KESALAHAN SISWA UNTUK BAHAN TINDAK LANJUT        */}
            {/* ================================================================= */}
            {activeSubTab === 'kesalahan' && (
              <div className="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Cari nama siswa, NIS, atau kode TP..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyNotMastered}
                      onChange={(e) => setOnlyNotMastered(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-navy-700 dark:text-navy-300 focus:ring-navy-600"
                    />
                    Tampilkan hanya siswa belum tuntas KKTP ({summary.totalSiswa - summary.jumlahTuntas})
                  </label>
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-3 text-center w-10">No</th>
                        <th className="py-3 px-3 min-w-[180px]">Peserta Didik</th>
                        <th className="py-3 px-3 text-center w-24">Nilai Akhir</th>
                        <th className="py-3 px-3 min-w-[160px]">Soal Salah Total (Skor 0)</th>
                        <th className="py-3 px-3 min-w-[180px]">Soal Kurang / Parsial</th>
                        <th className="py-3 px-3 min-w-[130px]">TP Belum Tuntas</th>
                        <th className="py-3 px-3 min-w-[200px]">Rekomendasi Tindak Lanjut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {filteredStudentErrors.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                            Tidak ada data siswa yang sesuai filter.
                          </td>
                        </tr>
                      ) : (
                        filteredStudentErrors.map((st, idx) => (
                          <tr key={st.studentId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                            <td className="py-3 px-3 text-center font-mono text-slate-500 dark:text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">{st.namaLengkap}</div>
                              <div className="text-[11px] font-mono text-slate-400">
                                NIS {st.nis || '-'} · Skor {st.totalSkor}/{st.totalSkorMax}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded font-mono font-bold tabular-nums ${
                                  st.tuntas
                                    ? 'bg-navy-50 dark:bg-navy-900/40 text-navy-800 dark:text-navy-300'
                                    : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400'
                                }`}
                              >
                                {st.nilaiAkhir}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              {st.soalSalahTotal.length === 0 ? (
                                <span className="text-navy-700 dark:text-navy-300 font-medium">Tidak ada</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {st.soalSalahTotal.map((no) => (
                                    <span
                                      key={no}
                                      className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 font-mono text-[11px] font-semibold text-red-800 dark:text-red-300"
                                    >
                                      #{no}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              {st.soalKurang.length === 0 ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {st.soalKurang.map((k) => (
                                    <span
                                      key={k.no}
                                      className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300"
                                      title={`Skor ${k.skor} dari maksimal ${k.skorMax}`}
                                    >
                                      #{k.no} ({k.skor}/{k.skorMax})
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px]">
                              {st.tpBelumTuntas.length === 0 ? (
                                <span className="text-navy-700 dark:text-navy-300 font-sans font-medium">
                                  Semua TP Tuntas
                                </span>
                              ) : (
                                <span className="text-red-700 dark:text-red-400 font-semibold">
                                  {st.tpBelumTuntas.join(', ')}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-700 dark:text-slate-300 leading-relaxed">
                              {st.tindakLanjut}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
