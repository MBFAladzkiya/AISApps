import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  Layers,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import {
  downloadCompetencyMappingTemplateXlsx,
  exportClassCompetencyMappingsExcel,
  exportCompetencyMappingExcel,
  parseCompetencyMappingExcel,
  type ParsedCompetencyImportResult,
} from '../../lib/excelService';
import { generateCompetencyMappingPdf } from '../../lib/pdfService';
import { GuruMapelBar } from '../GuruMapelBar';
import {
  getFaseByTingkat,
  getKktpKey,
  resolveGuruMapel,
  type CompetencyMapping,
  type LingkupMateriItem,
  type PaperSize,
  type SemesterType,
  type TujuanPembelajaranItem,
} from '../../types/siakad';

const MAX_LM = 10;
const MAX_TP = 12;

type SubTab = 'slm' | 'asas';

interface ClassOption {
  key: string;
  rombelId: string;
  rombelNama: string;
  tingkat: number;
  waliKelas?: { nama: string; nbm: string };
}

function buildSampleSlmTemplate(subjectName: string, tingkat: number): LingkupMateriItem[] {
  const s = subjectName || 'Mata Pelajaran';
  return [
    {
      lmNumber: 1,
      judulLm: `Konsep Dasar & Pemahaman Awal ${s} Kelas ${tingkat}`,
      aktif: true,
      includedInAsas: true,
      tujuanPembelajaran: [
        {
          tpNumber: 1,
          kodeTp: 'LM1.TP1',
          deskripsi: `Mengidentifikasi konsep utama dan istilah dasar pada lingkup materi pertama ${s}.`,
          includedInAsas: true,
        },
        {
          tpNumber: 2,
          kodeTp: 'LM1.TP2',
          deskripsi: `Menjelaskan kembali informasi esensial ${s} secara lisan maupun tertulis dengan bahasa sendiri.`,
          includedInAsas: true,
        },
        {
          tpNumber: 3,
          kodeTp: 'LM1.TP3',
          deskripsi: `Menerapkan pemahaman dasar ${s} dalam latihan kontekstual sederhana di kelas.`,
          includedInAsas: false,
        },
      ],
    },
    {
      lmNumber: 2,
      judulLm: `Penerapan & Latihan Terbimbing ${s}`,
      aktif: true,
      includedInAsas: true,
      tujuanPembelajaran: [
        {
          tpNumber: 1,
          kodeTp: 'LM2.TP1',
          deskripsi: `Menganalisis permasalahan sehari-hari yang berkaitan dengan materi kedua ${s}.`,
          includedInAsas: true,
        },
        {
          tpNumber: 2,
          kodeTp: 'LM2.TP2',
          deskripsi: `Menyelesaikan tugas terstruktur dan proyek mini berdasarkan prosedur ${s} secara tepat.`,
          includedInAsas: true,
        },
      ],
    },
    {
      lmNumber: 3,
      judulLm: `Penalaran, Evaluasi & Refleksi ${s}`,
      aktif: true,
      includedInAsas: false,
      tujuanPembelajaran: [
        {
          tpNumber: 1,
          kodeTp: 'LM3.TP1',
          deskripsi: `Membandingkan berbagai strategi penyelesaian masalah pada topik ketiga ${s}.`,
          includedInAsas: false,
        },
        {
          tpNumber: 2,
          kodeTp: 'LM3.TP2',
          deskripsi: `Menyajikan hasil simpulan dan refleksi belajar ${s} secara runtut dan bertanggung jawab.`,
          includedInAsas: false,
        },
      ],
    },
  ];
}

function mergeLingkupMateriLists(
  existing: LingkupMateriItem[],
  incoming: LingkupMateriItem[]
): LingkupMateriItem[] {
  const byLm = new Map<number, LingkupMateriItem>();

  existing.forEach((lm) => {
    byLm.set(lm.lmNumber, {
      ...lm,
      tujuanPembelajaran: lm.tujuanPembelajaran.map((tp) => ({ ...tp })),
    });
  });

  incoming.forEach((inc) => {
    const prev = byLm.get(inc.lmNumber);
    if (!prev) {
      byLm.set(inc.lmNumber, {
        ...inc,
        tujuanPembelajaran: inc.tujuanPembelajaran.map((tp) => ({ ...tp })),
      });
      return;
    }

    const tpByNum = new Map<number, TujuanPembelajaranItem>();
    prev.tujuanPembelajaran.forEach((tp) => tpByNum.set(tp.tpNumber, { ...tp }));
    inc.tujuanPembelajaran.forEach((tp) => tpByNum.set(tp.tpNumber, { ...tp }));

    const mergedTps = Array.from(tpByNum.values())
      .sort((a, b) => a.tpNumber - b.tpNumber)
      .slice(0, MAX_TP);

    const incTitle = inc.judulLm.trim();
    const isFallbackTitle = incTitle === `Lingkup Materi ${inc.lmNumber}`;

    byLm.set(inc.lmNumber, {
      ...prev,
      judulLm: incTitle && (!isFallbackTitle || !prev.judulLm.trim()) ? incTitle : prev.judulLm,
      aktif: true,
      includedInAsas:
        mergedTps.length > 0
          ? mergedTps.some((t) => t.includedInAsas)
          : prev.includedInAsas || inc.includedInAsas,
      tujuanPembelajaran: mergedTps,
    });
  });

  return Array.from(byLm.values())
    .sort((a, b) => a.lmNumber - b.lmNumber)
    .slice(0, MAX_LM);
}

export const PemetaanKompetensiModule: React.FC = () => {
  const {
    schoolProfile,
    rombels,
    subjects,
    competencyMappings,
    currentUserProfile,
    users,
    saveCompetencyMapping,
    pushToast,
  } = useSiakad();

  const [subTab, setSubTab] = useState<SubTab>('slm');
  const [selectedClassKey, setSelectedClassKey] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedSemester, setSelectedSemester] = useState<SemesterType>(
    schoolProfile?.semester || 'Gasal'
  );
  const [pdfPaperSize, setPdfPaperSize] = useState<PaperSize>('F4');

  // Local editable draft state for SLM + ASAS
  const [lmList, setLmList] = useState<LingkupMateriItem[]>([]);
  const [asasCatatan, setAsasCatatan] = useState('');
  const [guruMapelNama, setGuruMapelNama] = useState('');
  const [guruMapelNbm, setGuruMapelNbm] = useState('');
  const [expandedLms, setExpandedLms] = useState<Record<number, boolean>>({ 1: true, 2: true });
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copySourceId, setCopySourceId] = useState('');

  // Excel / CSV Import modal state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importParsing, setImportParsing] = useState(false);
  const [importResult, setImportResult] = useState<ParsedCompetencyImportResult | null>(null);
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [autoSaveImport, setAutoSaveImport] = useState(true);
  const [applyingImport, setApplyingImport] = useState(false);

  // Build available class/rombel options (prefer actual Rombels; fallback to Kelas 1..6)
  const classOptions: ClassOption[] = useMemo(() => {
    if (rombels.length > 0) {
      return rombels.map((r) => ({
        key: r.id,
        rombelId: r.id,
        rombelNama: r.namaRombel,
        tingkat: r.tingkat,
        waliKelas: { nama: r.waliKelasNama, nbm: r.waliKelasNbm },
      }));
    }
    return [1, 2, 3, 4, 5, 6].map((t) => ({
      key: `kelas_${t}`,
      rombelId: '',
      rombelNama: `Kelas ${t}`,
      tingkat: t,
    }));
  }, [rombels]);

  // Sync default semester with schoolProfile when loaded
  useEffect(() => {
    if (schoolProfile?.semester) {
      setSelectedSemester(schoolProfile.semester);
    }
  }, [schoolProfile?.semester]);

  // Select default class
  useEffect(() => {
    if (!selectedClassKey && classOptions.length > 0) {
      setSelectedClassKey(classOptions[0].key);
    } else if (
      selectedClassKey &&
      classOptions.length > 0 &&
      !classOptions.some((c) => c.key === selectedClassKey)
    ) {
      setSelectedClassKey(classOptions[0].key);
    }
  }, [classOptions, selectedClassKey]);

  const currentClass = useMemo(
    () => classOptions.find((c) => c.key === selectedClassKey) || classOptions[0] || null,
    [classOptions, selectedClassKey]
  );

  // Filter subjects active at the chosen grade level (fallback to all subjects if none active)
  const availableSubjects = useMemo(() => {
    if (!currentClass) return subjects;
    const key = getKktpKey(currentClass.tingkat);
    const active = subjects.filter((s) => s.aktifPerJenjang[key]);
    return active.length > 0 ? active : subjects;
  }, [subjects, currentClass]);

  useEffect(() => {
    if (
      availableSubjects.length > 0 &&
      !availableSubjects.some((s) => s.id === selectedSubjectId)
    ) {
      setSelectedSubjectId(availableSubjects[0].id);
    }
  }, [availableSubjects, selectedSubjectId]);

  const currentSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  );

  const activeMapping = useMemo(() => {
    if (!currentClass || !currentSubject) return null;
    return (
      competencyMappings.find(
        (m) =>
          m.subjectId === currentSubject.id &&
          m.semester === selectedSemester &&
          (currentClass.rombelId
            ? m.rombelId === currentClass.rombelId
            : m.rombelId === '' && m.tingkat === currentClass.tingkat)
      ) || null
    );
  }, [competencyMappings, currentClass, currentSubject, selectedSemester]);

  const currentRombelObj = useMemo(
    () => rombels.find((r) => r.id === currentClass?.rombelId) || null,
    [rombels, currentClass]
  );

  const resolvedDefaultGuru = useMemo(
    () =>
      resolveGuruMapel({
        record: activeMapping,
        subject: currentSubject,
        rombelId: currentClass?.rombelId,
        currentUser: currentUserProfile,
        fallbackRombel: currentRombelObj,
      }),
    [activeMapping, currentSubject, currentClass, currentUserProfile, currentRombelObj]
  );

  const masterSubjectGuru = useMemo(
    () =>
      resolveGuruMapel({
        subject: currentSubject,
        rombelId: currentClass?.rombelId,
        currentUser: currentUserProfile,
        fallbackRombel: currentRombelObj,
      }),
    [currentSubject, currentClass, currentUserProfile, currentRombelObj]
  );

  // Load Firestore mapping into local editor when selection or remote doc changes
  useEffect(() => {
    if (activeMapping) {
      const cloned: LingkupMateriItem[] = (activeMapping.lingkupMateriList || []).map((lm) => ({
        ...lm,
        tujuanPembelajaran: (lm.tujuanPembelajaran || []).map((tp) => ({ ...tp })),
      }));
      setLmList(cloned);
      setAsasCatatan(activeMapping.asasCatatan || '');
      const initialExpand: Record<number, boolean> = {};
      cloned.forEach((lm, idx) => {
        initialExpand[lm.lmNumber] = idx < 3;
      });
      setExpandedLms(initialExpand);
    } else {
      setLmList([]);
      setAsasCatatan('');
      setExpandedLms({ 1: true });
    }
    setGuruMapelNama(resolvedDefaultGuru.nama);
    setGuruMapelNbm(resolvedDefaultGuru.nbm);
    setIsDirty(false);
    setCopySourceId('');
  }, [
    activeMapping,
    selectedClassKey,
    selectedSubjectId,
    selectedSemester,
    resolvedDefaultGuru.nama,
    resolvedDefaultGuru.nbm,
  ]);

  // Other mappings for the same subject (for quick clone across parallel classes)
  const cloneableMappings = useMemo(() => {
    if (!currentSubject) return [];
    return competencyMappings.filter(
      (m) => m.subjectId === currentSubject.id && m.id !== activeMapping?.id && m.lingkupMateriList.length > 0
    );
  }, [competencyMappings, currentSubject, activeMapping]);

  // Computed statistics
  const stats = useMemo(() => {
    const totalLm = lmList.length;
    const totalTp = lmList.reduce((acc, lm) => acc + lm.tujuanPembelajaran.length, 0);
    const asasLmCount = lmList.filter(
      (lm) => lm.includedInAsas || lm.tujuanPembelajaran.some((tp) => tp.includedInAsas)
    ).length;
    const asasTpCount = lmList.reduce(
      (acc, lm) => acc + lm.tujuanPembelajaran.filter((tp) => tp.includedInAsas).length,
      0
    );
    const coveragePct = totalTp > 0 ? Math.round((asasTpCount / totalTp) * 100) : 0;
    return { totalLm, totalTp, asasLmCount, asasTpCount, coveragePct };
  }, [lmList]);

  // --- SLM Mutation Handlers ---
  const addLingkupMateri = (specificNumber?: number) => {
    if (lmList.length >= MAX_LM) {
      pushToast('info', `Maksimal ${MAX_LM} Lingkup Materi (LM 1 s.d. LM 10) per mapel.`);
      return;
    }
    const usedNums = new Set(lmList.map((lm) => lm.lmNumber));
    let nextNum = specificNumber;
    if (!nextNum || usedNums.has(nextNum)) {
      for (let i = 1; i <= MAX_LM; i++) {
        if (!usedNums.has(i)) {
          nextNum = i;
          break;
        }
      }
    }
    if (!nextNum) return;

    const newLm: LingkupMateriItem = {
      lmNumber: nextNum,
      judulLm: '',
      aktif: true,
      includedInAsas: false,
      tujuanPembelajaran: [
        {
          tpNumber: 1,
          kodeTp: `LM${nextNum}.TP1`,
          deskripsi: '',
          includedInAsas: false,
        },
      ],
    };

    const nextList = [...lmList, newLm].sort((a, b) => a.lmNumber - b.lmNumber);
    setLmList(nextList);
    setExpandedLms((prev) => ({ ...prev, [nextNum!]: true }));
    setIsDirty(true);
  };

  const removeLingkupMateri = (lmNumber: number) => {
    setLmList((prev) => prev.filter((lm) => lm.lmNumber !== lmNumber));
    setIsDirty(true);
  };

  const updateLmTitle = (lmNumber: number, judulLm: string) => {
    setLmList((prev) =>
      prev.map((lm) => (lm.lmNumber === lmNumber ? { ...lm, judulLm } : lm))
    );
    setIsDirty(true);
  };

  const addTpToLm = (lmNumber: number) => {
    setLmList((prev) =>
      prev.map((lm) => {
        if (lm.lmNumber !== lmNumber) return lm;
        if (lm.tujuanPembelajaran.length >= MAX_TP) {
          pushToast('info', `Maksimal ${MAX_TP} Tujuan Pembelajaran (TP 1 s.d. TP 12) pada LM ${lmNumber}.`);
          return lm;
        }
        const usedTp = new Set(lm.tujuanPembelajaran.map((t) => t.tpNumber));
        let nextTp = 1;
        for (let i = 1; i <= MAX_TP; i++) {
          if (!usedTp.has(i)) {
            nextTp = i;
            break;
          }
        }
        const newItem: TujuanPembelajaranItem = {
          tpNumber: nextTp,
          kodeTp: `LM${lmNumber}.TP${nextTp}`,
          deskripsi: '',
          includedInAsas: lm.includedInAsas && lm.tujuanPembelajaran.every((t) => t.includedInAsas),
        };
        return {
          ...lm,
          tujuanPembelajaran: [...lm.tujuanPembelajaran, newItem].sort(
            (a, b) => a.tpNumber - b.tpNumber
          ),
        };
      })
    );
    setExpandedLms((prev) => ({ ...prev, [lmNumber]: true }));
    setIsDirty(true);
  };

  const updateTpDescription = (lmNumber: number, tpNumber: number, deskripsi: string) => {
    setLmList((prev) =>
      prev.map((lm) => {
        if (lm.lmNumber !== lmNumber) return lm;
        return {
          ...lm,
          tujuanPembelajaran: lm.tujuanPembelajaran.map((tp) =>
            tp.tpNumber === tpNumber ? { ...tp, deskripsi } : tp
          ),
        };
      })
    );
    setIsDirty(true);
  };

  const removeTpFromLm = (lmNumber: number, tpNumber: number) => {
    setLmList((prev) =>
      prev.map((lm) => {
        if (lm.lmNumber !== lmNumber) return lm;
        const remaining = lm.tujuanPembelajaran.filter((tp) => tp.tpNumber !== tpNumber);
        return {
          ...lm,
          includedInAsas: remaining.length > 0 ? remaining.some((t) => t.includedInAsas) : lm.includedInAsas,
          tujuanPembelajaran: remaining,
        };
      })
    );
    setIsDirty(true);
  };

  // --- ASAS Auto-Sync Checkbox Handlers ---
  const toggleLmAsas = (lmNumber: number) => {
    setLmList((prev) =>
      prev.map((lm) => {
        if (lm.lmNumber !== lmNumber) return lm;
        const allSelected =
          lm.tujuanPembelajaran.length > 0
            ? lm.tujuanPembelajaran.every((tp) => tp.includedInAsas)
            : lm.includedInAsas;
        const nextChecked = !allSelected;
        return {
          ...lm,
          includedInAsas: nextChecked,
          tujuanPembelajaran: lm.tujuanPembelajaran.map((tp) => ({
            ...tp,
            includedInAsas: nextChecked,
          })),
        };
      })
    );
    setIsDirty(true);
  };

  const toggleTpAsas = (lmNumber: number, tpNumber: number) => {
    setLmList((prev) =>
      prev.map((lm) => {
        if (lm.lmNumber !== lmNumber) return lm;
        const updatedTps = lm.tujuanPembelajaran.map((tp) =>
          tp.tpNumber === tpNumber ? { ...tp, includedInAsas: !tp.includedInAsas } : tp
        );
        return {
          ...lm,
          includedInAsas: updatedTps.some((tp) => tp.includedInAsas),
          tujuanPembelajaran: updatedTps,
        };
      })
    );
    setIsDirty(true);
  };

  const selectAllAsas = (checked: boolean) => {
    setLmList((prev) =>
      prev.map((lm) => ({
        ...lm,
        includedInAsas: checked,
        tujuanPembelajaran: lm.tujuanPembelajaran.map((tp) => ({
          ...tp,
          includedInAsas: checked,
        })),
      }))
    );
    setIsDirty(true);
  };

  const handleLoadSampleTemplate = () => {
    if (!currentClass || !currentSubject) return;
    const sample = buildSampleSlmTemplate(currentSubject.namaMapel, currentClass.tingkat);
    setLmList(sample);
    setExpandedLms({ 1: true, 2: true, 3: true });
    setAsasCatatan(
      `ASAS Semester ${selectedSemester} mencakup LM 1 dan LM 2 (proporsi 40% Pilihan ganda sederhana, 20% Pilihan ganda kategori, 15% Pilihan ganda kompleks, 15% Esay, 10% Uraian).`
    );
    setIsDirty(true);
    pushToast('info', 'Contoh struktur LM & TP berhasil dimuat. Silakan sesuaikan lalu klik Simpan.');
  };

  const handleCloneFromOtherClass = () => {
    const src = competencyMappings.find((m) => m.id === copySourceId);
    if (!src) return;
    const cloned = src.lingkupMateriList.map((lm) => ({
      ...lm,
      tujuanPembelajaran: lm.tujuanPembelajaran.map((tp) => ({ ...tp })),
    }));
    setLmList(cloned);
    setAsasCatatan(src.asasCatatan || '');
    const exp: Record<number, boolean> = {};
    cloned.forEach((lm, idx) => {
      exp[lm.lmNumber] = idx < 3;
    });
    setExpandedLms(exp);
    setIsDirty(true);
    pushToast('info', `Pemetaan disalin dari ${src.rombelNama}. Klik Simpan untuk menerapkan.`);
  };

  const handleSaveMapping = async () => {
    if (!currentClass || !currentSubject) {
      pushToast('error', 'Pilih Kelas dan Mata Pelajaran terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      await saveCompetencyMapping({
        rombelId: currentClass.rombelId,
        rombelNama: currentClass.rombelNama,
        tingkat: currentClass.tingkat,
        subjectId: currentSubject.id,
        tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
        semester: selectedSemester,
        lingkupMateriList: lmList,
        asasCatatan,
        asasSyncedAt: new Date().toLocaleString('id-ID'),
        guruMapelNama: guruMapelNama.trim(),
        guruMapelNbm: guruMapelNbm.trim(),
      });
      setIsDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = (mode: SubTab) => {
    if (!currentClass || !currentSubject) return;
    generateCompetencyMappingPdf({
      mode,
      paperSize: pdfPaperSize,
      schoolProfile,
      rombelNama: currentClass.rombelNama,
      tingkat: currentClass.tingkat,
      subjectName: currentSubject.namaMapel,
      subjectCode: currentSubject.kodeMapel,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      semester: selectedSemester,
      guruMapel: { nama: guruMapelNama.trim(), nbm: guruMapelNbm.trim() },
      lingkupMateriList: lmList,
      asasCatatan,
    });
  };

  const handleExportExcel = () => {
    if (!currentClass || !currentSubject) return;
    exportCompetencyMappingExcel({
      rombelNama: currentClass.rombelNama,
      tingkat: currentClass.tingkat,
      subjectName: currentSubject.namaMapel,
      subjectCode: currentSubject.kodeMapel,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      semester: selectedSemester,
      lingkupMateriList: lmList,
      asasCatatan,
      guruMapelNama: guruMapelNama.trim(),
      guruMapelNbm: guruMapelNbm.trim(),
    });
    pushToast(
      'success',
      `Pemetaan SLM & ASAS ${currentSubject.namaMapel} (${currentClass.rombelNama}) berhasil diekspor ke Excel.`
    );
  };

  const handleDownloadTemplate = () => {
    downloadCompetencyMappingTemplateXlsx({
      rombelNama: currentClass?.rombelNama,
      subjectName: currentSubject?.namaMapel,
      subjectCode: currentSubject?.kodeMapel,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      semester: selectedSemester,
    });
    pushToast('success', 'Template Excel Pemetaan SLM & ASAS berhasil diunduh.');
  };

  const openImportModal = () => {
    setImportModalOpen(true);
  };

  const closeImportModal = () => {
    if (applyingImport) return;
    setImportModalOpen(false);
    setImportFileName('');
    setImportResult(null);
    setImportParsing(false);
  };

  const handleImportFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportModalOpen(true);
    setImportFileName(file.name);
    setImportParsing(true);
    setImportResult(null);

    try {
      const parsed = await parseCompetencyMappingExcel(file);
      setImportResult(parsed);
      if (parsed.errors.length > 0) {
        pushToast('error', parsed.errors[0].message);
      } else if (parsed.warnings.length > 0) {
        pushToast(
          'info',
          `Terbaca ${parsed.totalLm} LM & ${parsed.totalTp} TP dengan ${parsed.warnings.length} catatan penyesuaian.`
        );
      }
    } catch {
      setImportResult({
        lingkupMateriList: [],
        asasCatatan: '',
        sourceSheetName: '',
        totalRowsRead: 0,
        totalLm: 0,
        totalTp: 0,
        asasTpCount: 0,
        warnings: [],
        errors: [
          {
            rowNumber: 1,
            message:
              'Gagal membaca berkas. Pastikan format file adalah .xlsx, .xls, atau .csv yang valid.',
          },
        ],
      });
      pushToast('error', 'Gagal membaca file Excel/CSV pemetaan.');
    } finally {
      setImportParsing(false);
    }
  };

  const handleApplyImport = async () => {
    if (!importResult || importResult.lingkupMateriList.length === 0 || !currentClass || !currentSubject) {
      return;
    }

    const finalLmList =
      importMode === 'merge' && lmList.length > 0
        ? mergeLingkupMateriLists(lmList, importResult.lingkupMateriList)
        : importResult.lingkupMateriList.map((lm) => ({
            ...lm,
            tujuanPembelajaran: lm.tujuanPembelajaran.map((tp) => ({ ...tp })),
          }));

    const finalCatatan = importResult.asasCatatan || (importMode === 'merge' ? asasCatatan : '');

    const nextExpanded: Record<number, boolean> = {};
    finalLmList.forEach((lm, idx) => {
      nextExpanded[lm.lmNumber] = idx < 4;
    });

    if (autoSaveImport) {
      setApplyingImport(true);
      try {
        await saveCompetencyMapping({
          rombelId: currentClass.rombelId,
          rombelNama: currentClass.rombelNama,
          tingkat: currentClass.tingkat,
          subjectId: currentSubject.id,
          tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
          semester: selectedSemester,
          lingkupMateriList: finalLmList,
          asasCatatan: finalCatatan,
          asasSyncedAt: new Date().toLocaleString('id-ID'),
          guruMapelNama: guruMapelNama.trim(),
          guruMapelNbm: guruMapelNbm.trim(),
        });
        setLmList(finalLmList);
        setAsasCatatan(finalCatatan);
        setExpandedLms(nextExpanded);
        setIsDirty(false);
        setImportModalOpen(false);
        setImportFileName('');
        setImportResult(null);
      } finally {
        setApplyingImport(false);
      }
    } else {
      setLmList(finalLmList);
      setAsasCatatan(finalCatatan);
      setExpandedLms(nextExpanded);
      setIsDirty(true);
      setImportModalOpen(false);
      setImportFileName('');
      setImportResult(null);
      pushToast(
        'info',
        `Hasil impor (${finalLmList.length} LM) diterapkan ke editor. Klik "Simpan Perubahan" untuk menyimpan ke database.`
      );
    }
  };

  const currentKktp = useMemo(() => {
    if (!currentClass || !currentSubject) return null;
    return currentSubject.kktpPerJenjang[getKktpKey(currentClass.tingkat)];
  }, [currentClass, currentSubject]);

  // Overview table of all active subjects for current class
  const classSubjectOverview = useMemo(() => {
    if (!currentClass) return [];
    return availableSubjects.map((subj) => {
      const mapping = competencyMappings.find(
        (m) =>
          m.subjectId === subj.id &&
          m.semester === selectedSemester &&
          (currentClass.rombelId
            ? m.rombelId === currentClass.rombelId
            : m.rombelId === '' && m.tingkat === currentClass.tingkat)
      );
      const lmCount = mapping?.lingkupMateriList.length || 0;
      const tpCount =
        mapping?.lingkupMateriList.reduce((acc, lm) => acc + lm.tujuanPembelajaran.length, 0) || 0;
      const asasTp =
        mapping?.lingkupMateriList.reduce(
          (acc, lm) => acc + lm.tujuanPembelajaran.filter((tp) => tp.includedInAsas).length,
          0
        ) || 0;
      const asasLm =
        mapping?.lingkupMateriList.filter(
          (lm) => lm.includedInAsas || lm.tujuanPembelajaran.some((tp) => tp.includedInAsas)
        ).length || 0;
      return { subj, mapping, lmCount, tpCount, asasLm, asasTp };
    });
  }, [availableSubjects, competencyMappings, currentClass, selectedSemester]);

  const hasAnyClassMapping = useMemo(
    () => classSubjectOverview.some((item) => item.lmCount > 0),
    [classSubjectOverview]
  );

  const handleExportAllClassExcel = () => {
    if (!currentClass || availableSubjects.length === 0) return;
    const mappingsBySubjectId = new Map<string, CompetencyMapping>();
    classSubjectOverview.forEach(({ subj, mapping }) => {
      if (mapping) mappingsBySubjectId.set(subj.id, mapping);
    });
    exportClassCompetencyMappingsExcel({
      rombelNama: currentClass.rombelNama,
      tingkat: currentClass.tingkat,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      semester: selectedSemester,
      subjects: availableSubjects,
      mappingsBySubjectId,
    });
    pushToast(
      'success',
      `Rekap pemetaan SLM & ASAS semua mapel ${currentClass.rombelNama} berhasil diekspor ke Excel.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Pemetaan Kompetensi (SLM & ASAS)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Susun Lingkup Materi (LM 1–10) & Tujuan Pembelajaran (TP 1–12) per kelas/mapel, lalu pilih kompetensi yang diujikan pada ASAS secara otomatis.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportFileSelected}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleDownloadTemplate}
            disabled={!currentSubject || !currentClass}
            title="Unduh template Excel Pemetaan SLM & ASAS"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
            Template
          </button>

          <button
            type="button"
            onClick={openImportModal}
            disabled={!currentSubject || !currentClass}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-navy-800 dark:text-navy-200 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Impor Excel
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!currentSubject || lmList.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor Excel
          </button>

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
              onClick={() => handleExportPdf(subTab)}
              disabled={!currentSubject || lmList.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak {subTab.toUpperCase()} PDF
            </button>
          </div>

          <button
            type="button"
            onClick={handleSaveMapping}
            disabled={saving || !currentSubject || !currentClass}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving
              ? 'Menyimpan...'
              : isDirty
              ? 'Simpan Perubahan'
              : 'Simpan Pemetaan'}
          </button>
        </div>
      </div>

      {/* Selector Bar: Kelas, Mapel, Semester */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        {subjects.length === 0 ? (
          <div className="text-sm text-slate-600 dark:text-slate-400">
            Master Mata Pelajaran masih kosong. Tambahkan mata pelajaran terlebih dahulu pada menu{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">Mapel & KKTP (1–6)</span> atau muat data contoh pada menu{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">Profil Sekolah & TA</span>.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Pilih Kelas / Rombel
              </label>
              <select
                value={selectedClassKey}
                onChange={(e) => setSelectedClassKey(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              >
                {classOptions.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.rombelNama} — Kelas {c.tingkat} (Fase {getFaseByTingkat(c.tingkat)})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Pilih Mata Pelajaran
                {currentKktp !== null && (
                  <span className="ml-2 font-mono font-normal text-navy-700 dark:text-navy-300">
                    · KKTP Kelas {currentClass?.tingkat}: {currentKktp}
                  </span>
                )}
              </label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              >
                {availableSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.kodeMapel}] {s.namaMapel} ({s.kelompok})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Semester ({schoolProfile?.tahunPelajaran || '2026/2027'})
              </label>
              <div className="grid grid-cols-2 border border-slate-300 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-800/60">
                {(['Gasal', 'Genap'] as SemesterType[]).map((sem) => (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => setSelectedSemester(sem)}
                    className={`py-2 text-xs font-semibold transition-colors ${
                      selectedSemester === sem
                        ? 'bg-navy-800 dark:bg-navy-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {sem}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Guru Mata Pelajaran Penandatangan */}
        {currentSubject && currentClass && (
          <div className="mt-4">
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
          </div>
        )}

        {/* Compact Telemetry Strip & Optional Clone Bar */}
        {currentSubject && currentClass && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Lingkup Materi (SLM):</span>{' '}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.totalLm} / {MAX_LM} LM
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Total Tujuan Pembelajaran:</span>{' '}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {stats.totalTp} TP
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Terpilih ASAS:</span>{' '}
                <span className="font-mono font-semibold text-navy-700 dark:text-navy-300 tabular-nums">
                  {stats.asasLmCount} LM · {stats.asasTpCount} TP ({stats.coveragePct}%)
                </span>
              </div>
              {isDirty && (
                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                  • Ada perubahan belum disimpan
                </span>
              )}
            </div>

            {cloneableMappings.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  value={copySourceId}
                  onChange={(e) => setCopySourceId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none"
                >
                  <option value="">Salin pemetaan dari kelas lain...</option>
                  {cloneableMappings.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.rombelNama} ({m.semester} · {m.lingkupMateriList.length} LM)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!copySourceId}
                  onClick={handleCloneFromOtherClass}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mode Switch Tabs: 1. Pemetaan SLM | 2. Pemetaan ASAS */}
      {currentSubject && currentClass && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between flex-wrap gap-3 bg-slate-50/60 dark:bg-slate-800/50">
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setSubTab('slm')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  subTab === 'slm'
                    ? 'border-navy-800 dark:border-navy-400 text-navy-800 dark:text-navy-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Layers className="w-4 h-4" />
                1. Pemetaan Sumatif Lingkup Materi (SLM)
              </button>
              <button
                type="button"
                onClick={() => setSubTab('asas')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  subTab === 'asas'
                    ? 'border-navy-800 dark:border-navy-400 text-navy-800 dark:text-navy-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <BookMarked className="w-4 h-4" />
                2. Pemetaan Sumatif Akhir Semester (ASAS)
                <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-navy-100 dark:bg-navy-900/60 text-navy-800 dark:text-navy-300 tabular-nums">
                  {stats.asasTpCount} TP
                </span>
              </button>
            </div>

            {activeMapping?.asasSyncedAt && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                Tersimpan: {activeMapping.asasSyncedAt}
              </span>
            )}
          </div>

          {/* ================================================================= */}
          {/* TAB 1: PEMETAAN SLM (LM 1 s.d. LM 10 & TP 1 s.d. TP 12)          */}
          {/* ================================================================= */}
          {subTab === 'slm' && (
            <div className="p-6 space-y-5">
              {/* Quick LM 1..10 Slot Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Daftar Lingkup Materi (LM 1 s.d. LM 10)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Klik nomor LM kosong untuk menambahkan, atau klik LM aktif untuk membuka/menutup rincian TP 1–12.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {lmList.length === 0 && (
                    <button
                      type="button"
                      onClick={handleLoadSampleTemplate}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-800 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Isi Contoh LM & TP
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => addLingkupMateri()}
                    disabled={lmList.length >= MAX_LM}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-navy-900 dark:bg-navy-700 hover:bg-navy-950 dark:hover:bg-navy-600 rounded-lg disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Lingkup Materi
                  </button>
                </div>
              </div>

              {/* LM 1..10 Matrix Selector Bar */}
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                {Array.from({ length: MAX_LM }, (_, idx) => idx + 1).map((num) => {
                  const found = lmList.find((lm) => lm.lmNumber === num);
                  const isExpanded = Boolean(expandedLms[num]);
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        if (found) {
                          setExpandedLms((prev) => ({ ...prev, [num]: !prev[num] }));
                        } else {
                          addLingkupMateri(num);
                        }
                      }}
                      className={`px-2 py-2 rounded-lg border text-center transition-colors ${
                        found
                          ? isExpanded
                            ? 'bg-navy-800 dark:bg-navy-600 border-navy-800 dark:border-navy-400 text-white'
                            : 'bg-navy-50 dark:bg-navy-900/40 border-navy-200 dark:border-navy-800 text-navy-900 dark:text-navy-200 hover:bg-navy-100 dark:hover:bg-navy-800/60'
                          : 'bg-white dark:bg-slate-900 border-dashed border-slate-300 dark:border-slate-700 text-slate-400 hover:border-slate-400 hover:text-slate-600'
                      }`}
                    >
                      <div className="text-xs font-mono font-bold">LM {num}</div>
                      <div
                        className={`text-[10px] font-mono mt-0.5 tabular-nums ${
                          found
                            ? isExpanded
                              ? 'text-navy-100'
                              : 'text-navy-700 dark:text-navy-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {found ? `${found.tujuanPembelajaran.length} TP` : '+ Tambah'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* LM Accordion Cards */}
              {lmList.length === 0 ? (
                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center bg-slate-50/50">
                  <Layers className="w-8 h-8 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-3">
                    Belum Ada Lingkup Materi untuk {currentSubject.namaMapel} ({currentClass.rombelNama})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Mulai tambahkan LM 1 s.d. LM 10 beserta rincian Tujuan Pembelajaran (TP 1 s.d. TP 12), atau gunakan tombol contoh untuk langsung mencoba.
                  </p>
                  <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => addLingkupMateri(1)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg"
                    >
                      <Plus className="w-4 h-4" />
                      Buat LM 1 Sekarang
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadSampleTemplate}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-navy-800 dark:text-navy-300 bg-white dark:bg-slate-900 border border-navy-300 dark:border-navy-700 hover:bg-navy-50 dark:hover:bg-navy-900/40 rounded-lg"
                    >
                      <Sparkles className="w-4 h-4" />
                      Muat Contoh Pemetaan
                    </button>
                    <button
                      type="button"
                      onClick={openImportModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg"
                    >
                      <Upload className="w-4 h-4" />
                      Impor dari Excel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {lmList.map((lm) => {
                    const isOpen = Boolean(expandedLms[lm.lmNumber]);
                    const asasSelectedInLm = lm.tujuanPembelajaran.filter(
                      (t) => t.includedInAsas
                    ).length;

                    return (
                      <div
                        key={lm.lmNumber}
                        className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900"
                      >
                        {/* LM Header */}
                        <div className="p-4 bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="flex items-center gap-2.5 flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLms((prev) => ({
                                  ...prev,
                                  [lm.lmNumber]: !prev[lm.lmNumber],
                                }))
                              }
                              className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded"
                              aria-label={`Toggle LM ${lm.lmNumber}`}
                            >
                              {isOpen ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>

                            <span className="px-2.5 py-1 rounded-md bg-navy-800 dark:bg-navy-600 text-white font-mono text-xs font-bold shrink-0">
                              LM {lm.lmNumber}
                            </span>

                            <input
                              type="text"
                              value={lm.judulLm}
                              onChange={(e) => updateLmTitle(lm.lmNumber, e.target.value)}
                              maxLength={180}
                              placeholder={`Judul Lingkup Materi ${lm.lmNumber} (contoh: Bilangan Cacah sampai 1.000)`}
                              className="flex-1 min-w-0 px-3 py-1.5 text-sm font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                            />
                          </div>

                          <div className="flex items-center gap-3 shrink-0 justify-end">
                            <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                              {lm.tujuanPembelajaran.length}/{MAX_TP} TP
                              {asasSelectedInLm > 0 && (
                                <span className="text-navy-700 dark:text-navy-300 ml-1.5">
                                  ({asasSelectedInLm} ASAS)
                                </span>
                              )}
                            </span>

                            <button
                              type="button"
                              onClick={() => addTpToLm(lm.lmNumber)}
                              disabled={lm.tujuanPembelajaran.length >= MAX_TP}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-800 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg disabled:opacity-50 whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Tambah TP
                            </button>

                            <button
                              type="button"
                              onClick={() => removeLingkupMateri(lm.lmNumber)}
                              title={`Hapus LM ${lm.lmNumber}`}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* TP 1..12 Rows */}
                        {isOpen && (
                          <div className="p-4 space-y-2.5">
                            {lm.tujuanPembelajaran.length === 0 ? (
                              <div className="text-xs text-slate-500 dark:text-slate-400 py-2 flex items-center justify-between">
                                <span>Belum ada rincian Tujuan Pembelajaran pada LM {lm.lmNumber}.</span>
                                <button
                                  type="button"
                                  onClick={() => addTpToLm(lm.lmNumber)}
                                  className="text-navy-700 dark:text-navy-300 font-semibold hover:underline"
                                >
                                  + Tambah TP 1
                                </button>
                              </div>
                            ) : (
                              lm.tujuanPembelajaran.map((tp) => (
                                <div
                                  key={tp.tpNumber}
                                  className="flex items-start gap-2.5 group"
                                >
                                  <div className="w-20 shrink-0 pt-2">
                                    <span className="block text-center px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                      TP {tp.tpNumber}
                                    </span>
                                  </div>

                                  <div className="flex-1 min-w-0">
                                    <input
                                      type="text"
                                      value={tp.deskripsi}
                                      onChange={(e) =>
                                        updateTpDescription(
                                          lm.lmNumber,
                                          tp.tpNumber,
                                          e.target.value
                                        )
                                      }
                                      maxLength={300}
                                      placeholder={`Rincian Tujuan Pembelajaran ${tp.tpNumber} untuk LM ${lm.lmNumber}...`}
                                      className="w-full px-3 py-2 text-sm text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                                    />
                                  </div>

                                  <div className="flex items-center gap-1.5 pt-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => toggleTpAsas(lm.lmNumber, tp.tpNumber)}
                                      title={
                                        tp.includedInAsas
                                          ? 'Masuk kisi-kisi ASAS (klik untuk batal)'
                                          : 'Klik untuk tandai masuk ASAS'
                                      }
                                      className={`px-2 py-1 rounded text-[11px] font-mono font-semibold border transition-colors ${
                                        tp.includedInAsas
                                          ? 'bg-navy-50 dark:bg-navy-900/40 border-navy-300 dark:border-navy-700 text-navy-800 dark:text-navy-300'
                                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600'
                                      }`}
                                    >
                                      ASAS
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => removeTpFromLm(lm.lmNumber, tp.tpNumber)}
                                      title={`Hapus TP ${tp.tpNumber}`}
                                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}

                            {lm.tujuanPembelajaran.length > 0 &&
                              lm.tujuanPembelajaran.length < MAX_TP && (
                                <div className="pt-2 pl-[90px]">
                                  <button
                                    type="button"
                                    onClick={() => addTpToLm(lm.lmNumber)}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 dark:text-navy-300 hover:text-navy-800 dark:hover:text-navy-200"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    Tambah TP {lm.tujuanPembelajaran.length + 1} (maks. TP {MAX_TP})
                                  </button>
                                </div>
                              )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Footer Action Hint */}
              {lmList.length > 0 && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Seluruh LM & TP di atas otomatis tersinkronisasi ke tab{' '}
                    <button
                      type="button"
                      onClick={() => setSubTab('asas')}
                      className="font-semibold text-navy-700 dark:text-navy-300 hover:underline"
                    >
                      Pemetaan ASAS →
                    </button>
                  </p>
                  <button
                    type="button"
                    onClick={handleSaveMapping}
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'Menyimpan...' : 'Simpan Pemetaan SLM'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: PEMETAAN ASAS (AUTO-SYNC DARI SLM + CHECKLIST LM & TP)    */}
          {/* ================================================================= */}
          {subTab === 'asas' && (
            <div className="p-6 space-y-5">
              {/* Auto-Sync Control Header */}
              <div className="p-4 rounded-xl bg-navy-50/80 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-navy-800 dark:bg-navy-600 text-white shrink-0">
                    <RefreshCw className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Sinkronisasi Otomatis dari Pemetaan SLM
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Daftar di bawah ini ditarik secara otomatis dari pemetaan SLM{' '}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {currentSubject.namaMapel} · {currentClass.rombelNama} (Semester {selectedSemester})
                      </span>
                      . Centang Lingkup Materi atau TP yang akan diujikan pada ASAS semester berjalan.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => selectAllAsas(true)}
                    disabled={lmList.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-navy-800 dark:text-navy-300 bg-white dark:bg-slate-900 border border-navy-300 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg disabled:opacity-50 whitespace-nowrap"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => selectAllAsas(false)}
                    disabled={lmList.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg disabled:opacity-50 whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Kosongkan
                  </button>
                </div>
              </div>

              {lmList.length === 0 ? (
                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center bg-slate-50/50">
                  <BookMarked className="w-8 h-8 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-3">
                    Data Pemetaan SLM Belum Tersedia
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Isi terlebih dahulu Lingkup Materi (LM 1–10) dan Tujuan Pembelajaran (TP 1–12) pada tab Pemetaan SLM agar otomatis muncul untuk dipilih pada ASAS.
                  </p>
                  <div className="mt-4 flex items-center justify-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSubTab('slm')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg"
                    >
                      Buka Pemetaan SLM
                    </button>
                    <button
                      type="button"
                      onClick={openImportModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-navy-800 dark:text-navy-300 bg-white dark:bg-slate-900 border border-navy-300 dark:border-navy-700 hover:bg-navy-50 dark:hover:bg-navy-900/40 rounded-lg"
                    >
                      <Upload className="w-4 h-4" />
                      Impor dari Excel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left 8 Cols: Interactive SLM -> ASAS Checklist */}
                  <div className="lg:col-span-8 space-y-3.5">
                    {lmList.map((lm) => {
                      const tpCount = lm.tujuanPembelajaran.length;
                      const selectedTpCount = lm.tujuanPembelajaran.filter(
                        (tp) => tp.includedInAsas
                      ).length;
                      const allChecked =
                        tpCount > 0 ? selectedTpCount === tpCount : lm.includedInAsas;
                      const someChecked =
                        tpCount > 0 && selectedTpCount > 0 && selectedTpCount < tpCount;

                      return (
                        <div
                          key={lm.lmNumber}
                          className={`border rounded-xl overflow-hidden transition-colors ${
                            allChecked || someChecked
                              ? 'border-navy-300 dark:border-navy-700 bg-white dark:bg-slate-900'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                          }`}
                        >
                          {/* LM Master Checkbox Row */}
                          <div
                            onClick={() => toggleLmAsas(lm.lmNumber)}
                            role="checkbox"
                            aria-checked={someChecked ? 'mixed' : allChecked}
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleLmAsas(lm.lmNumber);
                              }
                            }}
                            className={`p-4 flex items-center justify-between gap-3 cursor-pointer select-none border-b ${
                              allChecked || someChecked
                                ? 'bg-navy-50/80 dark:bg-navy-900/40 border-navy-200 dark:border-navy-800'
                                : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                  allChecked
                                    ? 'bg-navy-800 dark:bg-navy-600 border-navy-800 dark:border-navy-400 text-white'
                                    : someChecked
                                    ? 'bg-navy-700 dark:bg-navy-500 border-navy-700 dark:border-navy-400 text-white'
                                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                                }`}
                              >
                                {allChecked ? (
                                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                                ) : someChecked ? (
                                  <Minus className="w-3.5 h-3.5 stroke-[3]" />
                                ) : null}
                              </div>

                              <span className="px-2 py-0.5 rounded bg-navy-900 dark:bg-navy-700 text-white font-mono text-[11px] font-bold shrink-0">
                                LM {lm.lmNumber}
                              </span>

                              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {lm.judulLm || `Lingkup Materi ${lm.lmNumber} (belum diberi judul)`}
                              </span>
                            </div>

                            <span className="text-xs font-mono font-semibold text-navy-800 dark:text-navy-300 shrink-0 tabular-nums">
                              {selectedTpCount}/{tpCount} TP
                            </span>
                          </div>

                          {/* TP Checkboxes */}
                          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {lm.tujuanPembelajaran.length === 0 ? (
                              <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                                Belum ada rincian TP di LM {lm.lmNumber}. Anda tetap dapat mencentang LM ini atau lengkapi TP di tab SLM.
                              </div>
                            ) : (
                              lm.tujuanPembelajaran.map((tp) => (
                                <label
                                  key={tp.tpNumber}
                                  className={`flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors ${
                                    tp.includedInAsas
                                      ? 'bg-navy-50/50 dark:bg-navy-900/30 hover:bg-navy-50/80 dark:hover:bg-navy-900/50'
                                      : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={tp.includedInAsas}
                                    onChange={() => toggleTpAsas(lm.lmNumber, tp.tpNumber)}
                                    className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-navy-700 dark:text-navy-300 focus:ring-navy-600 cursor-pointer shrink-0"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        {tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`}
                                      </span>
                                      {tp.includedInAsas && (
                                        <span className="text-[11px] font-medium text-navy-700 dark:text-navy-300">
                                          · Diujikan ASAS
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                                      {tp.deskripsi || (
                                        <span className="italic text-slate-400">
                                          (Deskripsi TP belum diisi di tab SLM)
                                        </span>
                                      )}
                                    </p>
                                  </div>
                                </label>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Right 4 Cols: ASAS Blueprint Summary Panel */}
                  <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/60 dark:bg-slate-800/50 space-y-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Ringkasan Kisi-Kisi ASAS
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {currentClass.rombelNama} · {currentSubject.namaMapel} · Semester{' '}
                          {selectedSemester}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">LM Diujikan</div>
                          <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                            {stats.asasLmCount}
                            <span className="text-xs font-normal text-slate-400">
                              /{stats.totalLm}
                            </span>
                          </div>
                        </div>
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">TP Diujikan</div>
                          <div className="text-xl font-bold font-mono text-navy-700 dark:text-navy-300 tabular-nums mt-0.5">
                            {stats.asasTpCount}
                            <span className="text-xs font-normal text-slate-400">
                              /{stats.totalTp}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-slate-600 dark:text-slate-400 font-medium">Cakupan TP ASAS</span>
                          <span className="font-mono font-semibold text-navy-800 dark:text-navy-300 tabular-nums">
                            {stats.coveragePct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-navy-800 dark:bg-navy-600 transition-all"
                            style={{ width: `${stats.coveragePct}%` }}
                          />
                        </div>
                      </div>

                      {/* Selected Blueprint List */}
                      <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                          Kompetensi Terpilih ASAS:
                        </div>
                        {stats.asasLmCount === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                            Belum ada LM atau TP yang dicentang untuk ASAS.
                          </p>
                        ) : (
                          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                            {lmList
                              .filter(
                                (lm) =>
                                  lm.includedInAsas ||
                                  lm.tujuanPembelajaran.some((t) => t.includedInAsas)
                              )
                              .map((lm) => {
                                const chosenTps = lm.tujuanPembelajaran.filter(
                                  (t) => t.includedInAsas
                                );
                                return (
                                  <div
                                    key={lm.lmNumber}
                                    className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                                  >
                                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                                      LM {lm.lmNumber}: {lm.judulLm || '-'}
                                    </div>
                                    <div className="font-mono text-[11px] text-navy-700 dark:text-navy-300 mt-1">
                                      {chosenTps.length > 0
                                        ? chosenTps
                                            .map((t) => t.kodeTp || `LM${lm.lmNumber}.TP${t.tpNumber}`)
                                            .join(', ')
                                        : 'Seluruh ruang lingkup LM'}
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>

                      {/* ASAS Notes */}
                      <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Catatan / Kisi-Kisi ASAS (Opsional)
                        </label>
                        <textarea
                          rows={3}
                          value={asasCatatan}
                          onChange={(e) => {
                            setAsasCatatan(e.target.value);
                            setIsDirty(true);
                          }}
                          maxLength={500}
                          placeholder="Contoh: 15 Pilihan ganda sederhana, 5 Pilihan ganda kategori, 5 Pilihan ganda kompleks, 5 Esay, 5 Uraian. Waktu 90 menit."
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleSaveMapping}
                        disabled={saving}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50"
                      >
                        <Save className="w-4 h-4" />
                        {saving ? 'Menyimpan Pemetaan ASAS...' : 'Simpan Pemetaan ASAS'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Overview Matrix: Status Pemetaan Seluruh Mapel di Kelas Terpilih */}
      {currentClass && availableSubjects.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Rekap Kelengkapan Pemetaan — {currentClass.rombelNama} (Semester {selectedSemester})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pantau progres pemetaan SLM dan sinkronisasi ASAS pada setiap mata pelajaran aktif di kelas ini.
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportAllClassExcel}
              disabled={!hasAnyClassMapping}
              title={
                hasAnyClassMapping
                  ? 'Ekspor seluruh pemetaan SLM & ASAS untuk semua mapel di kelas ini dalam satu file Excel'
                  : 'Belum ada pemetaan tersimpan pada kelas ini'
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-navy-800 dark:text-navy-200 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Semua Mapel (.xlsx)
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4 text-center">LM (SLM)</th>
                  <th className="py-3 px-4 text-center">TP (SLM)</th>
                  <th className="py-3 px-4 text-center">Diujikan ASAS</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {classSubjectOverview.map(({ subj, lmCount, tpCount, asasLm, asasTp }) => {
                  const isCurrent = subj.id === selectedSubjectId;
                  return (
                    <tr
                      key={subj.id}
                      className={isCurrent ? 'bg-navy-50/70 dark:bg-navy-900/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'}
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {subj.kodeMapel}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {subj.namaMapel}
                        {isCurrent && (
                          <span className="ml-2 text-[11px] font-semibold text-navy-700 dark:text-navy-300">
                            (Sedang dibuka)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {lmCount} / {MAX_LM}
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {tpCount} TP
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">
                        {asasTp > 0 ? (
                          <span className="font-semibold text-navy-700 dark:text-navy-300">
                            {asasLm} LM · {asasTp} TP
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum dipilih</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubjectId(subj.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="text-xs font-semibold text-navy-700 dark:text-navy-300 hover:text-navy-900 dark:hover:text-navy-200 hover:underline"
                        >
                          {isCurrent ? 'Aktif' : 'Kelola'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL IMPOR PEMETAAN SLM & ASAS (EXCEL / CSV)                     */}
      {/* ================================================================= */}
      {importModalOpen && currentClass && currentSubject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-competency-title"
        >
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 bg-slate-50/80 dark:bg-slate-800/60">
              <div>
                <h2
                  id="import-competency-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-5 h-5 text-navy-700 dark:text-navy-300" />
                  Impor Pemetaan SLM & ASAS (Excel / CSV)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Target: <span className="font-semibold text-slate-800 dark:text-slate-200">{currentClass.rombelNama}</span> ·{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{currentSubject.namaMapel}</span> · Semester{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedSemester}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={closeImportModal}
                disabled={applyingImport}
                aria-label="Tutup modal impor"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Step 1: File Picker & Template Download */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {importFileName ? 'Berkas Terpilih' : 'Unggah Berkas Pemetaan (.xlsx, .xls, .csv)'}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {importFileName
                      ? `${importFileName}${
                          importResult?.sourceSheetName
                            ? ` · Sheet "${importResult.sourceSheetName}"`
                            : ''
                        }`
                      : 'Gunakan Template Excel IAS atau file hasil Ekspor Excel Pemetaan SLM & ASAS.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Template (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={importParsing || applyingImport}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {importFileName ? 'Ganti File' : 'Pilih File Excel / CSV'}
                  </button>
                </div>
              </div>

              {/* Parsing Indicator */}
              {importParsing && (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                  Membaca struktur Lingkup Materi & Tujuan Pembelajaran dari berkas...
                </div>
              )}

              {/* Format Guide when no file selected yet */}
              {!importParsing && !importResult && (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Format Kolom yang Didukung Otomatis:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <span className="font-mono font-semibold text-navy-800 dark:text-navy-300">LM</span> &{' '}
                      <span className="font-mono font-semibold text-navy-800 dark:text-navy-300">Judul Lingkup Materi</span>
                      <p className="mt-0.5 text-[11px]">
                        Nomor LM 1–10 (mis. &quot;LM 1&quot; atau &quot;1&quot;). Judul cukup diisi pada baris pertama tiap LM.
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <span className="font-mono font-semibold text-navy-800 dark:text-navy-300">TP</span>,{' '}
                      <span className="font-mono font-semibold text-navy-800 dark:text-navy-300">Kode TP</span> &{' '}
                      <span className="font-mono font-semibold text-navy-800 dark:text-navy-300">Rincian TP</span>
                      <p className="mt-0.5 text-[11px]">
                        Nomor TP 1–12 per LM. Jika kosong, sistem otomatis memberi kode LMx.TPy berurutan.
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <span className="font-mono font-semibold text-navy-800 dark:text-navy-300">Diujikan di ASAS</span>
                      <p className="mt-0.5 text-[11px]">
                        Isi &quot;Ya&quot; (atau 1 / True / ✓) agar otomatis tercentang di Pemetaan ASAS, atau &quot;Tidak&quot;.
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <span className="font-mono font-semibold text-navy-800 dark:text-navy-300">Sheet Info_Catatan</span>
                      <p className="mt-0.5 text-[11px]">
                        Baris &quot;Catatan ASAS&quot; dari template atau hasil ekspor Excel akan ikut diimpor otomatis.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Parsed Preview */}
              {!importParsing && importResult && (
                <div className="space-y-4">
                  {/* Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Lingkup Materi</div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                        {importResult.totalLm} <span className="text-xs font-normal text-slate-400">/ {MAX_LM} LM</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Tujuan Pembelajaran</div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                        {importResult.totalTp} <span className="text-xs font-normal text-slate-400">TP</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-navy-200 dark:border-navy-800 bg-navy-50/60 dark:bg-navy-900/30">
                      <div className="text-[11px] text-navy-700 dark:text-navy-300">Masuk Kisi-Kisi ASAS</div>
                      <div className="text-lg font-bold font-mono text-navy-800 dark:text-navy-200 tabular-nums mt-0.5">
                        {importResult.asasTpCount} <span className="text-xs font-normal text-navy-600/80 dark:text-navy-400">TP</span>
                      </div>
                    </div>
                    <div
                      className={`p-3 rounded-lg border ${
                        importResult.errors.length > 0
                          ? 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30'
                          : importResult.warnings.length > 0
                          ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Validasi Baris</div>
                      <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-slate-900 dark:text-slate-100">
                        {importResult.errors.length > 0
                          ? `${importResult.errors.length} Galat`
                          : importResult.warnings.length > 0
                          ? `${importResult.warnings.length} Catatan`
                          : 'Valid'}
                      </div>
                    </div>
                  </div>

                  {/* Errors */}
                  {importResult.errors.length > 0 && (
                    <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        Berkas Tidak Dapat Diimpor
                      </div>
                      <ul className="list-disc pl-5 space-y-0.5">
                        {importResult.errors.map((err, idx) => (
                          <li key={idx}>
                            Baris {err.rowNumber}: {err.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Warnings */}
                  {importResult.warnings.length > 0 && (
                    <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        Penyesuaian Otomatis ({importResult.warnings.length} baris)
                      </div>
                      <ul className="list-disc pl-5 space-y-0.5 max-h-24 overflow-y-auto">
                        {importResult.warnings.map((w, idx) => (
                          <li key={idx}>
                            Baris {w.rowNumber}: {w.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Import Mode & Save Options */}
                  {importResult.lingkupMateriList.length > 0 && (
                    <>
                      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Mode Penerapan Impor
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label
                            className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                              importMode === 'replace'
                                ? 'border-navy-700 dark:border-navy-400 bg-navy-50/70 dark:bg-navy-900/40'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                            }`}
                          >
                            <input
                              type="radio"
                              name="competencyImportMode"
                              checked={importMode === 'replace'}
                              onChange={() => setImportMode('replace')}
                              className="mt-0.5 text-navy-700 focus:ring-navy-600"
                            />
                            <div>
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                Ganti Pemetaan Saat Ini
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                Mengganti seluruh LM & TP pada mapel ini dengan isi file Excel.
                              </div>
                            </div>
                          </label>

                          <label
                            className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                              importMode === 'merge'
                                ? 'border-navy-700 dark:border-navy-400 bg-navy-50/70 dark:bg-navy-900/40'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                            }`}
                          >
                            <input
                              type="radio"
                              name="competencyImportMode"
                              checked={importMode === 'merge'}
                              onChange={() => setImportMode('merge')}
                              className="mt-0.5 text-navy-700 focus:ring-navy-600"
                            />
                            <div>
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                Gabungkan dengan Data Saat Ini
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                Menambahkan LM/TP baru dan memperbarui nomor LM/TP yang sama.
                              </div>
                            </div>
                          </label>
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={autoSaveImport}
                            onChange={(e) => setAutoSaveImport(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-navy-700 focus:ring-navy-600"
                          />
                          <span>Langsung simpan ke database setelah impor diterapkan</span>
                        </label>
                      </div>

                      {/* Extracted Catatan ASAS */}
                      {importResult.asasCatatan && (
                        <div className="p-3 rounded-lg border border-navy-200 dark:border-navy-800 bg-navy-50/50 dark:bg-navy-900/30 text-xs">
                          <span className="font-semibold text-navy-800 dark:text-navy-300">
                            Catatan ASAS terdeteksi:{' '}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">
                            {importResult.asasCatatan}
                          </span>
                        </div>
                      )}

                      {/* Preview Table */}
                      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                          <span>Pratinjau Data Pemetaan SLM & ASAS</span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {importResult.totalLm} LM · {importResult.totalTp} TP
                          </span>
                        </div>
                        <div className="max-h-64 overflow-y-auto overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                              <tr>
                                <th className="py-2 px-3 w-16">LM</th>
                                <th className="py-2 px-3 w-48">Judul Lingkup Materi</th>
                                <th className="py-2 px-3 w-24">Kode TP</th>
                                <th className="py-2 px-3">Rincian Tujuan Pembelajaran</th>
                                <th className="py-2 px-3 w-20 text-center">ASAS</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {importResult.lingkupMateriList.flatMap((lm) =>
                                lm.tujuanPembelajaran.length === 0
                                  ? [
                                      <tr key={`lm-${lm.lmNumber}`} className="bg-white dark:bg-slate-900">
                                        <td className="py-2 px-3 font-mono font-bold text-navy-800 dark:text-navy-300 align-top">
                                          LM {lm.lmNumber}
                                        </td>
                                        <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200 align-top">
                                          {lm.judulLm}
                                        </td>
                                        <td className="py-2 px-3 font-mono text-slate-400 align-top">-</td>
                                        <td className="py-2 px-3 italic text-slate-400 align-top">
                                          (Tanpa rincian TP)
                                        </td>
                                        <td className="py-2 px-3 text-center align-top">
                                          {lm.includedInAsas ? (
                                            <span className="inline-block px-2 py-0.5 rounded bg-navy-100 dark:bg-navy-900/60 text-navy-800 dark:text-navy-200 font-semibold text-[11px]">
                                              Ya
                                            </span>
                                          ) : (
                                            <span className="text-slate-400 text-[11px]">SLM</span>
                                          )}
                                        </td>
                                      </tr>,
                                    ]
                                  : lm.tujuanPembelajaran.map((tp, idx) => (
                                      <tr
                                        key={`lm-${lm.lmNumber}-tp-${tp.tpNumber}`}
                                        className="bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                      >
                                        <td className="py-2 px-3 font-mono font-bold text-navy-800 dark:text-navy-300 align-top whitespace-nowrap">
                                          {idx === 0 ? `LM ${lm.lmNumber}` : ''}
                                        </td>
                                        <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200 align-top">
                                          {idx === 0 ? lm.judulLm : ''}
                                        </td>
                                        <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300 align-top whitespace-nowrap">
                                          {tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`}
                                        </td>
                                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300 align-top">
                                          {tp.deskripsi || (
                                            <span className="italic text-slate-400">(Kosong)</span>
                                          )}
                                        </td>
                                        <td className="py-2 px-3 text-center align-top">
                                          {tp.includedInAsas ? (
                                            <span className="inline-block px-2 py-0.5 rounded bg-navy-100 dark:bg-navy-900/60 text-navy-800 dark:text-navy-200 font-semibold text-[11px]">
                                              Ya
                                            </span>
                                          ) : (
                                            <span className="text-slate-400 text-[11px]">SLM</span>
                                          )}
                                        </td>
                                      </tr>
                                    ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={closeImportModal}
                disabled={applyingImport}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyImport}
                disabled={
                  applyingImport ||
                  importParsing ||
                  !importResult ||
                  importResult.lingkupMateriList.length === 0
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {applyingImport
                  ? 'Menyimpan Impor...'
                  : autoSaveImport
                  ? 'Terapkan & Simpan'
                  : 'Terapkan ke Editor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
