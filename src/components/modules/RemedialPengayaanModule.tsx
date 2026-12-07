import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSiakad } from '../../context/SiakadContext';
import { useTheme } from '../../context/ThemeContext';
import {
  computeGradeProcessing,
  createDefaultGradeProcessingConfig,
  extractOriginalScores,
  type FollowUpCategory,
} from '../../lib/gradeProcessingEngine';
import { exportGradeProcessingExcel } from '../../lib/excelService';
import { generateGradeProcessingPdf } from '../../lib/pdfService';
import { GuruMapelBar } from '../GuruMapelBar';
import {
  getKktpKey,
  resolveGuruMapel,
  type ActiveTab,
  type EnrichmentRule,
  type GradeProcessingConfig,
  type GradeSourceMode,
  type PaperSize,
  type RemedialCapMode,
  type SemesterType,
  type StudentRemedialEntry,
} from '../../types/siakad';

type SubTab = 'input_rp' | 'katrol' | 'audit_asli';
type CategoryFilter = 'semua' | 'Remedial' | 'Pengayaan';

interface RemedialPengayaanModuleProps {
  onNavigate?: (tab: ActiveTab) => void;
}

const REMEDIAL_CAP_LABELS: Record<RemedialCapMode, string> = {
  cap_kktp: 'Kunci Maksimal KKTP (Aturan Baku)',
  best_score: 'Nilai Terbaik Tanpa Batas (Asli vs R1/R2)',
  avg_original_remedial: 'Rata-Rata Nilai Asli & Remedial Terbaik',
};

const ENRICHMENT_RULE_LABELS: Record<EnrichmentRule, string> = {
  max_score: 'Ambil Nilai Tertinggi (Asli vs Pengayaan P)',
  avg_score: 'Rata-Rata Nilai Asli & Pengayaan (P)',
  keep_original: 'Pertahankan Nilai Asli (P sebagai Catatan)',
};

export const RemedialPengayaanModule: React.FC<RemedialPengayaanModuleProps> = ({
  onNavigate,
}) => {
  const {
    schoolProfile,
    rombels,
    subjects,
    students,
    assessments,
    itemAssessments,
    gradeProcessings,
    currentUserProfile,
    users,
    saveGradeProcessing,
    deleteGradeProcessing,
    pushToast,
  } = useSiakad();
  const { isDark } = useTheme();

  const [sourceMode, setSourceMode] = useState<GradeSourceMode>('SLM');
  const [selectedRombelId, setSelectedRombelId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedLm, setSelectedLm] = useState<number>(1);
  const [selectedSemester, setSelectedSemester] = useState<SemesterType>(
    schoolProfile?.semester || 'Gasal'
  );

  const [activeSubTab, setActiveSubTab] = useState<SubTab>('input_rp');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('semua');
  const [paperSize, setPaperSize] = useState<PaperSize>('F4');
  const [showConfigPanel, setShowConfigPanel] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);

  // Sync default selections from existing itemAssessments or master data
  useEffect(() => {
    if (!selectedRombelId && rombels.length > 0) {
      const preferredItem = itemAssessments[0];
      if (preferredItem && rombels.some((r) => r.id === preferredItem.rombelId)) {
        setSelectedRombelId(preferredItem.rombelId);
        setSelectedSubjectId(preferredItem.subjectId);
        setSourceMode(preferredItem.mode);
        setSelectedLm(preferredItem.mode === 'SLM' ? preferredItem.lmNumber || 1 : 1);
        setSelectedSemester(preferredItem.semester);
      } else {
        setSelectedRombelId(rombels[0].id);
      }
    }
  }, [rombels, itemAssessments, selectedRombelId]);

  useEffect(() => {
    if (!selectedSubjectId && subjects.length > 0) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [subjects, selectedSubjectId]);

  const currentRombel = useMemo(
    () => rombels.find((r) => r.id === selectedRombelId) || null,
    [rombels, selectedRombelId]
  );

  const currentSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  );

  const currentTingkat = currentRombel?.tingkat || 1;
  const currentKktp = useMemo(() => {
    if (!currentSubject) return 75;
    return Number(currentSubject.kktpPerJenjang[getKktpKey(currentTingkat)]) || 75;
  }, [currentSubject, currentTingkat]);

  const rombelStudents = useMemo(
    () =>
      students
        .filter((s) => s.rombelId === selectedRombelId && s.statusSiswa === 'Aktif')
        .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap)),
    [students, selectedRombelId]
  );

  // Locate matching source data (ItemAssessment or Rekap Assessments)
  const matchingItemAssessment = useMemo(() => {
    if (sourceMode === 'REKAP' || !selectedRombelId || !selectedSubjectId) return null;
    const targetLm = sourceMode === 'SLM' ? selectedLm : 0;
    return (
      itemAssessments.find(
        (ia) =>
          ia.mode === sourceMode &&
          ia.lmNumber === targetLm &&
          ia.rombelId === selectedRombelId &&
          ia.subjectId === selectedSubjectId &&
          ia.semester === selectedSemester
      ) || null
    );
  }, [
    itemAssessments,
    sourceMode,
    selectedLm,
    selectedRombelId,
    selectedSubjectId,
    selectedSemester,
  ]);

  const matchingRekapAssessments = useMemo(() => {
    if (sourceMode !== 'REKAP' || !selectedRombelId || !selectedSubjectId) return [];
    return assessments.filter(
      (a) =>
        a.rombelId === selectedRombelId &&
        a.subjectId === selectedSubjectId &&
        a.semester === selectedSemester
    );
  }, [assessments, sourceMode, selectedRombelId, selectedSubjectId, selectedSemester]);

  // Locate saved GradeProcessing record
  const savedProcessing = useMemo(() => {
    if (!selectedRombelId || !selectedSubjectId) return null;
    const targetLm = sourceMode === 'SLM' ? selectedLm : 0;
    return (
      gradeProcessings.find(
        (gp) =>
          gp.sourceMode === sourceMode &&
          gp.lmNumber === targetLm &&
          gp.rombelId === selectedRombelId &&
          gp.subjectId === selectedSubjectId &&
          gp.semester === selectedSemester
      ) || null
    );
  }, [
    gradeProcessings,
    sourceMode,
    selectedLm,
    selectedRombelId,
    selectedSubjectId,
    selectedSemester,
  ]);

  // Local editable state for config, entries, and Guru Mapel
  const [config, setConfig] = useState<GradeProcessingConfig>(() =>
    createDefaultGradeProcessingConfig(75)
  );
  const [entries, setEntries] = useState<Record<string, StudentRemedialEntry>>({});
  const [guruMapelNama, setGuruMapelNama] = useState<string>('');
  const [guruMapelNbm, setGuruMapelNbm] = useState<string>('');
  const [isDirty, setIsDirty] = useState(false);

  const resolvedDefaultGuru = useMemo(
    () =>
      resolveGuruMapel({
        record: savedProcessing,
        secondaryRecord: matchingItemAssessment,
        subject: currentSubject,
        rombelId: currentRombel?.id,
        currentUser: currentUserProfile,
        fallbackRombel: currentRombel,
      }),
    [savedProcessing, matchingItemAssessment, currentSubject, currentRombel, currentUserProfile]
  );

  const masterSubjectGuru = useMemo(
    () =>
      resolveGuruMapel({
        subject: currentSubject,
        rombelId: currentRombel?.id,
        currentUser: currentUserProfile,
        fallbackRombel: currentRombel,
      }),
    [currentSubject, currentRombel, currentUserProfile]
  );

  // Sync local state whenever selection or saved record changes
  useEffect(() => {
    if (savedProcessing) {
      setConfig({ ...savedProcessing.config });
      setEntries({ ...savedProcessing.entries });
    } else {
      setConfig(createDefaultGradeProcessingConfig(currentKktp));
      setEntries({});
    }
    setGuruMapelNama(resolvedDefaultGuru.nama);
    setGuruMapelNbm(resolvedDefaultGuru.nbm);
    setIsDirty(false);
  }, [
    savedProcessing,
    currentKktp,
    selectedRombelId,
    selectedSubjectId,
    sourceMode,
    selectedLm,
    selectedSemester,
    resolvedDefaultGuru.nama,
    resolvedDefaultGuru.nbm,
  ]);

  // Extract original scores (Daftar Nilai Asli) automatically
  const originalExtraction = useMemo(
    () =>
      extractOriginalScores({
        sourceMode,
        students: rombelStudents,
        itemAssessment: matchingItemAssessment,
        rekapAssessments: matchingRekapAssessments,
      }),
    [sourceMode, rombelStudents, matchingItemAssessment, matchingRekapAssessments]
  );

  // Live evaluation & Katrol calculation
  const processingResult = useMemo(
    () =>
      computeGradeProcessing({
        students: rombelStudents,
        kktp: currentKktp,
        config,
        entries,
        scoreByStudentId: originalExtraction.scoreByStudentId,
        sourceLabel: originalExtraction.sourceLabel,
        hasSourceData: originalExtraction.hasSourceData,
      }),
    [rombelStudents, currentKktp, config, entries, originalExtraction]
  );

  const filteredRows = useMemo(() => {
    if (categoryFilter === 'semua') return processingResult.rows;
    return processingResult.rows.filter((r) => r.kategori === categoryFilter);
  }, [processingResult.rows, categoryFilter]);

  const katrolValidationError = useMemo(() => {
    if (!config.katrolEnabled) return null;
    if (config.katrolMin <= currentKktp) {
      return `Rentang Nilai Min Katrol (${config.katrolMin}) sebaiknya lebih besar dari KKTP (${currentKktp}).`;
    }
    if (config.katrolMax <= config.katrolMin) {
      return `Rentang Nilai Max Katrol (${config.katrolMax}) harus lebih besar dari Nilai Min (${config.katrolMin}).`;
    }
    if (config.katrolMax > 100) {
      return 'Rentang Nilai Max Katrol maksimal 100.';
    }
    return null;
  }, [config.katrolEnabled, config.katrolMin, config.katrolMax, currentKktp]);

  const updateStudentField = (
    studentId: string,
    field: 'r1' | 'r2' | 'p' | 'catatan',
    rawValue: string
  ) => {
    const srcScore = originalExtraction.scoreByStudentId[studentId]?.score ?? 0;
    setEntries((prev) => {
      const existing: StudentRemedialEntry = prev[studentId] || {
        r1: null,
        r2: null,
        p: null,
        nilaiAsliAudit: srcScore,
        catatan: '',
      };

      if (field === 'catatan') {
        return {
          ...prev,
          [studentId]: {
            ...existing,
            nilaiAsliAudit: srcScore,
            catatan: rawValue.slice(0, 160),
          },
        };
      }

      const trimmed = rawValue.trim();
      let parsed: number | null = null;
      if (trimmed !== '') {
        const num = Number(trimmed);
        if (Number.isFinite(num)) {
          parsed = Math.max(0, Math.min(100, Math.round(num * 10) / 10));
        }
      }

      return {
        ...prev,
        [studentId]: {
          ...existing,
          nilaiAsliAudit: srcScore,
          [field]: parsed,
        },
      };
    });
    setIsDirty(true);
  };

  const updateConfigField = <K extends keyof GradeProcessingConfig>(
    key: K,
    value: GradeProcessingConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const handleResetEntries = () => {
    setEntries({});
    setConfig(createDefaultGradeProcessingConfig(currentKktp));
    setIsDirty(true);
    pushToast('info', 'Input R1, R2, P dan konfigurasi katrol direset ke bawaan (belum disimpan).');
  };

  const handleSave = async () => {
    if (!currentRombel || !currentSubject) {
      pushToast('error', 'Pilih Kelas/Rombel dan Mata Pelajaran terlebih dahulu.');
      return;
    }
    if (config.katrolEnabled && config.katrolMax < config.katrolMin) {
      pushToast('error', 'Nilai Max Katrol harus lebih besar atau sama dengan Nilai Min Katrol.');
      return;
    }

    setSaving(true);
    try {
      // Snapshot Nilai Asli for every student in the class to guarantee complete audit trail
      const auditEntries: Record<string, StudentRemedialEntry> = {};
      processingResult.rows.forEach((row) => {
        auditEntries[row.studentId] = {
          r1: row.r1,
          r2: row.r2,
          p: row.p,
          nilaiAsliAudit: row.nilaiAsli,
          catatan: row.catatan,
        };
      });

      await saveGradeProcessing({
        sourceMode,
        lmNumber: sourceMode === 'SLM' ? selectedLm : 0,
        rombelId: currentRombel.id,
        rombelNama: currentRombel.namaRombel,
        tingkat: currentRombel.tingkat,
        subjectId: currentSubject.id,
        tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
        semester: selectedSemester,
        kktp: currentKktp,
        config,
        entries: auditEntries,
        guruMapelNama: guruMapelNama.trim(),
        guruMapelNbm: guruMapelNbm.trim(),
      });
      setIsDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async () => {
    if (!savedProcessing) return;
    await deleteGradeProcessing(savedProcessing.id);
    setEntries({});
    setConfig(createDefaultGradeProcessingConfig(currentKktp));
    setIsDirty(false);
  };

  const handleExportExcel = () => {
    if (!currentRombel || !currentSubject || processingResult.rows.length === 0) {
      pushToast('error', 'Tidak ada data siswa untuk diekspor ke Excel.');
      return;
    }
    exportGradeProcessingExcel({
      schoolProfile,
      rombelNama: currentRombel.namaRombel,
      tingkat: currentRombel.tingkat,
      guruMapel: guruMapelNama.trim(),
      guruMapelNbm: guruMapelNbm.trim(),
      subjectName: currentSubject.namaMapel,
      subjectCode: currentSubject.kodeMapel,
      sourceMode,
      lmNumber: sourceMode === 'SLM' ? selectedLm : 0,
      semester: selectedSemester,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      kktp: currentKktp,
      config,
      result: processingResult,
    });
    pushToast('success', 'Laporan Excel Remedial, Pengayaan & Audit Nilai Asli berhasil diunduh.');
  };

  const handleExportPdf = () => {
    if (!currentRombel || !currentSubject || processingResult.rows.length === 0) {
      pushToast('error', 'Tidak ada data siswa untuk dicetak ke PDF.');
      return;
    }
    generateGradeProcessingPdf({
      schoolProfile,
      rombelNama: currentRombel.namaRombel,
      tingkat: currentRombel.tingkat,
      guruMapel: { nama: guruMapelNama.trim(), nbm: guruMapelNbm.trim() },
      subjectName: currentSubject.namaMapel,
      subjectCode: currentSubject.kodeMapel,
      sourceMode,
      lmNumber: sourceMode === 'SLM' ? selectedLm : 0,
      semester: selectedSemester,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      kktp: currentKktp,
      config,
      result: processingResult,
      paperSize,
    });
    pushToast('success', `Laporan PDF (${paperSize}) Remedial & Pengolahan Nilai Jadi siap diunduh.`);
  };

  const handleKeyNav = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colKey: 'r1' | 'r2' | 'p'
  ) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      const next = document.querySelector<HTMLInputElement>(
        `input[data-rp-cell="${rowIndex + 1}-${colKey}"]`
      );
      next?.focus();
      next?.select();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = document.querySelector<HTMLInputElement>(
        `input[data-rp-cell="${rowIndex - 1}-${colKey}"]`
      );
      prev?.focus();
      prev?.select();
    }
  };

  const chartData = useMemo(
    () =>
      processingResult.rows.slice(0, 24).map((r) => ({
        nama: r.namaLengkap.split(' ')[0].slice(0, 10),
        fullName: r.namaLengkap,
        nilaiAsli: r.nilaiAsli,
        nilaiEvaluasi: r.nilaiEvaluasi,
        nilaiJadi: r.nilaiJadi,
      })),
    [processingResult.rows]
  );

  const { summary } = processingResult;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Remedial, Pengayaan &amp; Pengolahan Nilai Jadi
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Deteksi otomatis siswa di bawah/di atas KKTP, input nilai Remedial (R1, R2) &amp; Pengayaan (P),
            serta katrol nilai berbasis rentang dengan audit Daftar Nilai Asli terpisah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={paperSize}
            onChange={(e) => setPaperSize(e.target.value as PaperSize)}
            className="h-9 px-2.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            title="Ukuran Kertas PDF"
          >
            <option value="F4">Kertas F4</option>
            <option value="A4">Kertas A4</option>
          </select>

          <button
            type="button"
            onClick={handleExportExcel}
            className="h-9 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg inline-flex items-center gap-1.5 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
            <span>Audit Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="h-9 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg inline-flex items-center gap-1.5 transition-colors"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span>Cetak PDF</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !currentRombel || !currentSubject}
            className="h-9 px-4 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : isDirty ? 'Simpan Perubahan*' : 'Simpan Pengolahan'}</span>
          </button>
        </div>
      </div>

      {/* Scope & Source Filter Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Sumber Nilai Asli
            </label>
            <select
              value={sourceMode}
              onChange={(e) => setSourceMode(e.target.value as GradeSourceMode)}
              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              <option value="SLM">Butir Soal SLM (Per LM)</option>
              <option value="ASAS">Butir Soal ASAS</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Kelas / Rombel
            </label>
            <select
              value={selectedRombelId}
              onChange={(e) => setSelectedRombelId(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              {rombels.length === 0 && <option value="">Belum ada rombel</option>}
              {rombels.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.namaRombel} (Kelas {r.tingkat})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Mata Pelajaran (KKTP: {currentKktp})
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              {subjects.length === 0 && <option value="">Belum ada mapel</option>}
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.kodeMapel} — {s.namaMapel}
                </option>
              ))}
            </select>
          </div>

          {sourceMode === 'SLM' ? (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Lingkup Materi (LM)
              </label>
              <select
                value={selectedLm}
                onChange={(e) => setSelectedLm(Number(e.target.value))}
                className="w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              >
                {Array.from({ length: 10 }, (_, idx) => idx + 1).map((lm) => (
                  <option key={lm} value={lm}>
                    LM {lm}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Mode Evaluasi
              </label>
              <div className="h-9 px-3 flex items-center text-xs font-medium text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg">
                {sourceMode === 'ASAS' ? 'Sumatif Akhir Semester' : 'Rekap Nilai Semester'}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Semester
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value as SemesterType)}
              className="w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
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
              guruMapelNama !== masterSubjectGuru.nama ||
              guruMapelNbm !== masterSubjectGuru.nbm
            }
            onResetDefault={() => {
              setGuruMapelNama(masterSubjectGuru.nama);
              setGuruMapelNbm(masterSubjectGuru.nbm);
              setIsDirty(true);
            }}
            onChange={({ nama, nbm }) => {
              setGuruMapelNama(nama);
              setGuruMapelNbm(nbm);
              setIsDirty(true);
            }}
          />
        )}

        {/* Source Status Strip & Quick Jump */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                processingResult.hasSourceData ? 'bg-navy-700 dark:bg-navy-500' : 'bg-amber-500'
              }`}
            />
            <span className="truncate">
              <strong className="text-slate-800 dark:text-slate-200">Sumber Nilai Asli:</strong>{' '}
              {processingResult.sourceLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {itemAssessments.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const chosen = itemAssessments.find((ia) => ia.id === e.target.value);
                  if (!chosen) return;
                  setSourceMode(chosen.mode);
                  setSelectedRombelId(chosen.rombelId);
                  setSelectedSubjectId(chosen.subjectId);
                  setSelectedLm(chosen.mode === 'SLM' ? chosen.lmNumber || 1 : 1);
                  setSelectedSemester(chosen.semester);
                }}
                className="h-8 px-2.5 text-[11px] bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300"
              >
                <option value="">Buka cepat data butir soal tersimpan...</option>
                {itemAssessments.map((ia) => {
                  const subj = subjects.find((s) => s.id === ia.subjectId);
                  return (
                    <option key={ia.id} value={ia.id}>
                      {ia.mode === 'ASAS' ? 'ASAS' : `SLM LM ${ia.lmNumber}`} · {ia.rombelNama} ·{' '}
                      {subj?.kodeMapel || ia.subjectId} ({ia.semester})
                    </option>
                  );
                })}
              </select>
            )}

            {!processingResult.hasSourceData && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('input_butir_soal')}
                className="h-8 px-3 text-[11px] font-semibold text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 hover:bg-navy-100 dark:hover:bg-navy-800/60 border border-navy-200 dark:border-navy-800 rounded-lg inline-flex items-center gap-1"
              >
                <span>Isi Nilai Asli</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Daftar Remedial (&lt; {currentKktp})</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {summary.jumlahRemedial}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              siswa ({summary.remedialSudahInput} sudah input R1/R2)
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {summary.jumlahDikunciKktp > 0
              ? `${summary.jumlahDikunciKktp} siswa dikunci maksimal KKTP (${currentKktp})`
              : 'Deteksi otomatis dari Nilai Asli'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Daftar Pengayaan (≥ {currentKktp})</span>
            <Sparkles className="w-4 h-4 text-navy-700 dark:text-navy-300" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {summary.jumlahPengayaan}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              siswa ({summary.pengayaanSudahInput} sudah input P)
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Memenuhi KKTP {currentKktp} pada penilaian awal
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Rata-Rata Asli → Nilai Jadi</span>
            <Award className="w-4 h-4 text-navy-700 dark:text-navy-300" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-lg font-semibold text-slate-500 dark:text-slate-400">{summary.rataNilaiAsli}</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-2xl font-display font-bold text-navy-800 dark:text-navy-300">
              {summary.rataNilaiJadi}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Pasca R/P: <span className="font-mono font-semibold">{summary.rataNilaiEvaluasi}</span> ·{' '}
            {config.katrolEnabled
              ? `Katrol ${config.katrolMin}–${config.katrolMax}`
              : 'Katrol nonaktif'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Ketuntasan Awal → Akhir</span>
            <CheckCircle2 className="w-4 h-4 text-navy-700 dark:text-navy-300" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-lg font-semibold text-slate-500 dark:text-slate-400">
              {summary.persenTuntasAwal}%
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
              {summary.persenTuntasAkhir}%
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {summary.tuntasAkhir} dari {summary.siswaDenganNilaiAsli || summary.totalSiswa} siswa
            tuntas akhir
          </p>
        </div>
      </div>

      {/* Configurable Evaluation Logic & Katrol Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowConfigPanel((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-left hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-navy-700 dark:text-navy-300" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Konfigurasi Aturan Evaluasi Remedial, Pengayaan &amp; Katrol Nilai
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {REMEDIAL_CAP_LABELS[config.remedialCapMode]} ·{' '}
                {config.katrolEnabled
                  ? `Katrol Aktif (${config.katrolMin} s.d. ${config.katrolMax})`
                  : 'Katrol Nilai Nonaktif'}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-navy-800 dark:text-navy-300">
            {showConfigPanel ? 'Sembunyikan' : 'Atur Kebijakan'}
          </span>
        </button>

        {showConfigPanel && (
          <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Column: Remedial & Pengayaan Rules */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Aturan Nilai Remedial (R1, R2) &amp; Pengayaan (P)
                </h3>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kebijakan Batas Nilai Remedial
                </label>
                <select
                  value={config.remedialCapMode}
                  onChange={(e) =>
                    updateConfigField('remedialCapMode', e.target.value as RemedialCapMode)
                  }
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                >
                  <option value="cap_kktp">
                    Kunci Maksimal KKTP ({currentKktp}) — Baku Kurikulum Merdeka
                  </option>
                  <option value="best_score">
                    Ambil Nilai Terbaik Tanpa Batas (Asli vs R1/R2)
                  </option>
                  <option value="avg_original_remedial">
                    Rata-Rata Nilai Asli &amp; Remedial Terbaik
                  </option>
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Pada aturan baku, jika nilai remedial melampaui KKTP ({currentKktp}), nilai akhir
                  evaluasi dikunci maksimal sebesar {currentKktp}.
                </p>
              </div>

              {config.remedialCapMode === 'cap_kktp' && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.allowRemedialEnrichmentOverride}
                    onChange={(e) =>
                      updateConfigField('allowRemedialEnrichmentOverride', e.target.checked)
                    }
                    className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-navy-700 dark:text-navy-300 focus:ring-navy-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <strong className="font-semibold text-slate-900 dark:text-slate-100">
                      Pengecualian Program Pengayaan:
                    </strong>{' '}
                    Siswa remedial yang telah mencapai KKTP lalu mengikuti Pengayaan (P) boleh
                    memperoleh nilai di atas KKTP sesuai aturan pengayaan sekolah.
                  </span>
                </label>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Aturan Pengolahan Nilai Pengayaan (P)
                </label>
                <select
                  value={config.enrichmentRule}
                  onChange={(e) =>
                    updateConfigField('enrichmentRule', e.target.value as EnrichmentRule)
                  }
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                >
                  <option value="max_score">{ENRICHMENT_RULE_LABELS.max_score}</option>
                  <option value="avg_score">{ENRICHMENT_RULE_LABELS.avg_score}</option>
                  <option value="keep_original">{ENRICHMENT_RULE_LABELS.keep_original}</option>
                </select>
              </div>
            </div>

            {/* Right Column: Katrol Nilai Berbasis Rentang */}
            <div className="space-y-4 lg:border-l lg:border-slate-200 lg:pl-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-navy-700 dark:text-navy-300" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Fitur Katrol Nilai (Berbasis Rentang)
                  </h3>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.katrolEnabled}
                    onChange={(e) => updateConfigField('katrolEnabled', e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700 text-navy-700 dark:text-navy-300 focus:ring-navy-600"
                  />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Aktifkan Katrol</span>
                </label>
              </div>

              <div
                className={`grid grid-cols-2 gap-3 ${
                  config.katrolEnabled ? '' : 'opacity-50 pointer-events-none'
                }`}
              >
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Nilai Min (&gt; KKTP {currentKktp})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={config.katrolMin}
                    onChange={(e) =>
                      updateConfigField(
                        'katrolMin',
                        Math.max(0, Math.min(100, Number(e.target.value) || 0))
                      )
                    }
                    className="w-full h-9 px-3 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Nilai Max (&gt; KKTP {currentKktp})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={config.katrolMax}
                    onChange={(e) =>
                      updateConfigField(
                        'katrolMax',
                        Math.max(0, Math.min(100, Number(e.target.value) || 0))
                      )
                    }
                    className="w-full h-9 px-3 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.roundToInteger}
                  onChange={(e) => updateConfigField('roundToInteger', e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-navy-700 dark:text-navy-300 focus:ring-navy-600"
                />
                <span>Bulatkan Nilai Jadi ke bilangan bulat (standar rapor)</span>
              </label>

              {katrolValidationError && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{katrolValidationError}</span>
                </div>
              )}

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-800 dark:text-slate-200">Rumus Katrol Proporsional (Menjaga Peringkat):</strong>{' '}
                Nilai Pasca R/P terendah kelas (<span className="font-mono">{summary.obsMin}</span>)
                dipetakan ke <span className="font-mono font-semibold">{config.katrolMin}</span> dan
                tertinggi (<span className="font-mono">{summary.obsMax}</span>) ke{' '}
                <span className="font-mono font-semibold">{config.katrolMax}</span>.{' '}
                <strong className="text-navy-800 dark:text-navy-300">Daftar Nilai Asli tetap disimpan terpisah</strong>{' '}
                sebagai bukti transparansi audit akademik.
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'input_rp' as SubTab, label: '1. Input Remedial (R1, R2) & Pengayaan (P)' },
            { id: 'katrol' as SubTab, label: '2. Simulasi & Pengolahan Katrol Nilai' },
            { id: 'audit_asli' as SubTab, label: '3. Audit Transparansi (Daftar Nilai Asli Terpisah)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeSubTab === tab.id
                  ? 'bg-navy-800 dark:bg-navy-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetEntries}
            className="h-8 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg inline-flex items-center gap-1"
            title="Reset input lokal"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          {savedProcessing && (
            <button
              type="button"
              onClick={() => void handleDeleteSaved()}
              className="h-8 px-2.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg inline-flex items-center gap-1"
              title="Hapus pengolahan tersimpan"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Tersimpan</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State when no students */}
      {rombelStudents.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Belum ada peserta didik aktif pada rombel ini
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Silakan pilih rombel lain atau tambahkan data siswa di menu Biodata Peserta Didik.
          </p>
        </div>
      ) : (
        <>
          {/* SUB-TAB 1: Input Remedial (R1, R2) & Pengayaan (P) */}
          {activeSubTab === 'input_rp' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {(['semua', 'Remedial', 'Pengayaan'] as CategoryFilter[]).map((f) => {
                    const count =
                      f === 'semua'
                        ? processingResult.rows.length
                        : processingResult.rows.filter((r) => r.kategori === f).length;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setCategoryFilter(f)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          categoryFilter === f
                            ? 'bg-navy-900 dark:bg-navy-700 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {f === 'semua'
                          ? `Semua (${count})`
                          : f === 'Remedial'
                          ? `Daftar Remedial (${count})`
                          : `Daftar Pengayaan (${count})`}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Gunakan <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-[10px]">Enter</kbd> /{' '}
                  <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-[10px]">↑↓</kbd>{' '}
                  untuk navigasi cepat antar baris siswa.
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <th className="py-2.5 px-3 w-10 text-center">No</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Nama Peserta Didik</th>
                      <th className="py-2.5 px-3 text-center w-24">Nilai Asli</th>
                      <th className="py-2.5 px-3 text-center w-28">Program</th>
                      <th className="py-2.5 px-2 text-center w-24">R1</th>
                      <th className="py-2.5 px-2 text-center w-24">R2</th>
                      <th className="py-2.5 px-2 text-center w-24">Pengayaan (P)</th>
                      <th className="py-2.5 px-3 text-center w-28">Pasca R/P</th>
                      <th className="py-2.5 px-3 text-center w-24">Nilai Jadi</th>
                      <th className="py-2.5 px-3 min-w-[160px]">Catatan Tindak Lanjut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {filteredRows.map((row, idx) => {
                      const isRemedial = row.kategori === 'Remedial';
                      const canEditP =
                        !isRemedial ||
                        (config.remedialCapMode === 'cap_kktp' &&
                          config.allowRemedialEnrichmentOverride);
                      return (
                        <tr
                          key={row.studentId}
                          className={
                            isRemedial
                              ? 'bg-amber-50/40 dark:bg-amber-950/25 hover:bg-amber-50/70 dark:hover:bg-amber-950/40'
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/60'
                          }
                        >
                          <td className="py-2 px-3 text-center font-mono text-slate-500 dark:text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{row.namaLengkap}</div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              NIS: {row.nis || '-'}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums font-bold">
                            {row.hasOriginalScore ? (
                              <span
                                className={
                                  row.nilaiAsli < currentKktp
                                    ? 'text-red-700'
                                    : 'text-navy-800 dark:text-navy-300'
                                }
                              >
                                {row.nilaiAsli}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">Belum ada</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${
                                isRemedial
                                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                                  : 'bg-navy-50 dark:bg-navy-900/40 text-navy-800 dark:text-navy-300 border-navy-200 dark:border-navy-800'
                              }`}
                            >
                              {row.kategori}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              disabled={!isRemedial}
                              data-rp-cell={`${idx}-r1`}
                              value={row.r1 === null ? '' : row.r1}
                              onChange={(e) => updateStudentField(row.studentId, 'r1', e.target.value)}
                              onKeyDown={(e) => handleKeyNav(e, idx, 'r1')}
                              placeholder={isRemedial ? '0-100' : '—'}
                              className="w-20 h-8 px-2 text-center font-mono tabular-nums text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400 disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-400 dark:disabled:text-slate-500"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              disabled={!isRemedial}
                              data-rp-cell={`${idx}-r2`}
                              value={row.r2 === null ? '' : row.r2}
                              onChange={(e) => updateStudentField(row.studentId, 'r2', e.target.value)}
                              onKeyDown={(e) => handleKeyNav(e, idx, 'r2')}
                              placeholder={isRemedial ? '0-100' : '—'}
                              className="w-20 h-8 px-2 text-center font-mono tabular-nums text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400 disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-400 dark:disabled:text-slate-500"
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              disabled={!canEditP}
                              data-rp-cell={`${idx}-p`}
                              value={row.p === null ? '' : row.p}
                              onChange={(e) => updateStudentField(row.studentId, 'p', e.target.value)}
                              onKeyDown={(e) => handleKeyNav(e, idx, 'p')}
                              placeholder={canEditP ? '0-100' : '—'}
                              className="w-20 h-8 px-2 text-center font-mono tabular-nums text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400 disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-400 dark:disabled:text-slate-500"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                              {row.nilaiEvaluasi}
                            </div>
                            {row.cappedAtKktp && (
                              <div className="text-[10px] font-medium text-amber-700 dark:text-amber-400">
                                Dikunci KKTP
                              </div>
                            )}
                            {row.enrichmentApplied && (
                              <div className="text-[10px] font-medium text-navy-700 dark:text-navy-300">
                                +Pengayaan
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className="font-mono tabular-nums text-sm font-bold text-navy-800 dark:text-navy-300">
                              {row.nilaiJadi}
                            </span>
                            {config.katrolEnabled && row.selisihKatrol !== 0 && (
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {row.selisihKatrol > 0 ? `+${row.selisihKatrol}` : row.selisihKatrol}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={row.catatan}
                              onChange={(e) =>
                                updateStudentField(row.studentId, 'catatan', e.target.value)
                              }
                              placeholder="Catatan singkat..."
                              className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: Simulasi & Pengolahan Katrol Nilai */}
          {activeSubTab === 'katrol' && (
            <div className="space-y-5">
              {/* Visual Before/After Chart */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Perbandingan Nilai Asli vs Pasca Remedial/Pengayaan vs Nilai Jadi
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Rentang Asli: {summary.asliMin}–{summary.asliMax} · Rentang Pasca R/P:{' '}
                      {summary.obsMin}–{summary.obsMax} · Rentang Nilai Jadi: {summary.jadiMin}–
                      {summary.jadiMax}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded border ${
                      config.katrolEnabled
                        ? 'bg-navy-50 dark:bg-navy-900/40 text-navy-800 dark:text-navy-300 border-navy-200 dark:border-navy-800'
                        : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {config.katrolEnabled
                      ? `Katrol Aktif: ${config.katrolMin} – ${config.katrolMax}`
                      : 'Katrol Belum Diaktifkan'}
                  </span>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#E2E8F0'} />
                      <XAxis dataKey="nama" tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                          backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                          color: isDark ? '#F8FAFC' : '#0F172A',
                          fontSize: '12px',
                        }}
                        formatter={(value: unknown, name: unknown) => [
                          String(value),
                          name === 'nilaiAsli'
                            ? 'Nilai Asli'
                            : name === 'nilaiEvaluasi'
                            ? 'Pasca R/P'
                            : 'Nilai Jadi',
                        ]}
                        labelFormatter={(_label, payload) =>
                          payload?.[0]?.payload?.fullName || ''
                        }
                      />
                      <Legend
                        formatter={(val) =>
                          val === 'nilaiAsli'
                            ? 'Nilai Asli'
                            : val === 'nilaiEvaluasi'
                            ? 'Pasca R/P'
                            : 'Nilai Jadi'
                        }
                      />
                      <Bar dataKey="nilaiAsli" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="nilaiEvaluasi" fill={isDark ? '#64748B' : '#475569'} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="nilaiJadi" fill={isDark ? '#3B82F6' : '#1E3A8A'} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Detailed Katrol Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <th className="py-2.5 px-3 w-10 text-center">No</th>
                        <th className="py-2.5 px-3">Nama Peserta Didik</th>
                        <th className="py-2.5 px-3 text-center">Nilai Asli</th>
                        <th className="py-2.5 px-3 text-center">Pasca R/P</th>
                        <th className="py-2.5 px-3 text-center">Selisih Katrol (Δ)</th>
                        <th className="py-2.5 px-3 text-center">Nilai Jadi Final</th>
                        <th className="py-2.5 px-3 text-center">Total Kenaikan</th>
                        <th className="py-2.5 px-3 text-center">Status Akhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                      {processingResult.rows.map((row, idx) => (
                        <tr key={row.studentId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                          <td className="py-2.5 px-3 text-center font-mono text-slate-500 dark:text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                            {row.namaLengkap}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {row.nilaiAsli}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                            {row.nilaiEvaluasi}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                            <span
                              className={
                                row.selisihKatrol > 0
                                  ? 'text-navy-700 dark:text-navy-300 font-semibold'
                                  : 'text-slate-400'
                              }
                            >
                              {row.selisihKatrol > 0
                                ? `+${row.selisihKatrol}`
                                : row.selisihKatrol}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-sm font-bold text-navy-800 dark:text-navy-300">
                            {row.nilaiJadi}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {row.selisihTotal > 0 ? `+${row.selisihTotal}` : row.selisihTotal}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${
                                row.tuntasAkhir
                                  ? 'bg-navy-50 dark:bg-navy-900/40 text-navy-800 dark:text-navy-300 border-navy-200 dark:border-navy-800'
                                  : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/70'
                              }`}
                            >
                              {row.tuntasAkhir ? 'Tuntas' : 'Belum Tuntas'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 3: Audit Transparansi (Daftar Nilai Asli Terpisah) */}
          {activeSubTab === 'audit_asli' && (
            <div className="space-y-4">
              <div className="bg-navy-900 dark:bg-navy-700 text-white rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-navy-300 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-semibold">
                      Log Transparansi Audit Akademik — Daftar Nilai Asli Terpisah
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Daftar Nilai Asli dari {processingResult.sourceLabel} dijaga tetap utuh secara
                      terpisah dari nilai remedial, pengayaan, dan penyesuaian katrol untuk kebutuhan
                      verifikasi kepala sekolah, manajer kurikulum, maupun pengawas.
                    </p>
                  </div>
                </div>
                <div className="text-xs font-mono text-navy-200 shrink-0">
                  KKTP Acuan: {currentKktp}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        <th colSpan={3} className="py-2 px-3 bg-slate-100 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-800">
                          Identitas Peserta Didik
                        </th>
                        <th
                          colSpan={2}
                          className="py-2 px-3 bg-navy-50/80 dark:bg-navy-900/50 text-navy-900 dark:text-navy-200 text-center border-r border-slate-200 dark:border-slate-800"
                        >
                          Daftar Nilai Asli (Murni)
                        </th>
                        <th
                          colSpan={4}
                          className="py-2 px-3 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-center border-r border-slate-200 dark:border-slate-800"
                        >
                          Rekam Remedial &amp; Pengayaan
                        </th>
                        <th
                          colSpan={2}
                          className="py-2 px-3 bg-navy-50/80 dark:bg-navy-900/40 text-navy-900 dark:text-navy-200 text-center"
                        >
                          Nilai Jadi (Rapor)
                        </th>
                      </tr>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <th className="py-2 px-3 w-10 text-center">No</th>
                        <th className="py-2 px-3 w-24">NIS</th>
                        <th className="py-2 px-3 border-r border-slate-200 dark:border-slate-800">Nama Peserta Didik</th>
                        <th className="py-2 px-3 text-center">Nilai Asli</th>
                        <th className="py-2 px-3 text-center border-r border-slate-200 dark:border-slate-800">
                          Status Awal
                        </th>
                        <th className="py-2 px-2 text-center">R1</th>
                        <th className="py-2 px-2 text-center">R2</th>
                        <th className="py-2 px-2 text-center">P</th>
                        <th className="py-2 px-3 text-center border-r border-slate-200 dark:border-slate-800">
                          Pasca R/P
                        </th>
                        <th className="py-2 px-3 text-center">Katrol (Δ)</th>
                        <th className="py-2 px-3 text-center">Nilai Jadi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                      {processingResult.rows.map((row, idx) => (
                        <tr key={row.studentId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                          <td className="py-2 px-3 text-center font-mono text-slate-500 dark:text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">{row.nis || '-'}</td>
                          <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800">
                            {row.namaLengkap}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 bg-navy-50/30 dark:bg-navy-950/40">
                            {row.nilaiAsli}
                          </td>
                          <td className="py-2 px-3 text-center border-r border-slate-200 dark:border-slate-800 bg-navy-50/30 dark:bg-navy-950/40">
                            <span
                              className={`text-[11px] font-semibold ${
                                row.tuntasAwal ? 'text-navy-700 dark:text-navy-300' : 'text-red-700 dark:text-red-400'
                              }`}
                            >
                              {row.tuntasAwal ? 'Tuntas' : 'Remedial'}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {row.r1 ?? '—'}
                          </td>
                          <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {row.r2 ?? '—'}
                          </td>
                          <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {row.p ?? '—'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800">
                            {row.nilaiEvaluasi}
                            {row.cappedAtKktp && (
                              <span className="block text-[10px] font-normal text-amber-700 dark:text-amber-400">
                                (Kunci KKTP)
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-600 dark:text-slate-400 bg-navy-50/30 dark:bg-navy-950/30">
                            {config.katrolEnabled
                              ? row.selisihKatrol > 0
                                ? `+${row.selisihKatrol}`
                                : row.selisihKatrol
                              : 'Nonaktif'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums font-bold text-navy-800 dark:text-navy-300 bg-navy-50/30 dark:bg-navy-950/30">
                            {row.nilaiJadi}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
