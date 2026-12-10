import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Grid3X3,
  Keyboard,
  Layers,
  ListChecks,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import { exportItemAssessmentExcel } from '../../lib/excelService';
import { generateItemAssessmentPdf } from '../../lib/pdfService';
import { GuruMapelBar } from '../GuruMapelBar';
import {
  getFaseByTingkat,
  getKktpKey,
  resolveGuruMapel,
  type ItemAssessmentMode,
  type PaperSize,
  type QuestionItem,
  type QuestionType,
  type QuestionTypeCounts,
  type SemesterType,
} from '../../types/siakad';

type WorkTab = 'setup' | 'grid';

const QUESTION_TYPE_META: {
  key: keyof QuestionTypeCounts;
  label: QuestionType;
  short: string;
  defaultMax: number;
}[] = [
  { key: 'pgSederhana', label: 'Pilihan ganda sederhana', short: 'PGS', defaultMax: 1 },
  { key: 'pgKategori', label: 'Pilihan ganda kategori', short: 'PGK', defaultMax: 3 },
  { key: 'mamc', label: 'Pilihan ganda kompleks', short: 'PGKom', defaultMax: 3 },
  { key: 'esay', label: 'Esay', short: 'ES', defaultMax: 3 },
  { key: 'uraian', label: 'Uraian', short: 'UR', defaultMax: 5 },
];

const DEFAULT_COUNTS: QuestionTypeCounts = {
  pgSederhana: 5,
  pgKategori: 0,
  mamc: 0,
  esay: 3,
  uraian: 2,
};

interface TpOption {
  kodeTp: string;
  lmNumber: number;
  tpNumber: number;
  label: string;
  deskripsi: string;
}

function shortJenis(jenis: QuestionType): string {
  const found = QUESTION_TYPE_META.find((m) => m.label === jenis);
  return found ? found.short : 'SOAL';
}

function defaultMaxForJenis(jenis: QuestionType): number {
  const found = QUESTION_TYPE_META.find((m) => m.label === jenis);
  return found ? found.defaultMax : 1;
}

function buildQuestionList(
  counts: QuestionTypeCounts,
  previous: QuestionItem[],
  tpOptions: TpOption[],
  fallbackLm: number
): QuestionItem[] {
  const result: QuestionItem[] = [];
  let no = 1;

  // Index previous items by (jenis, occurrenceIdx) so changing counts keeps existing mappings
  const prevByJenis = new Map<QuestionType, QuestionItem[]>();
  previous.forEach((q) => {
    const arr = prevByJenis.get(q.jenis) || [];
    arr.push(q);
    prevByJenis.set(q.jenis, arr);
  });

  const defaultTp = tpOptions[0];

  for (const meta of QUESTION_TYPE_META) {
    const count = Math.max(0, Math.min(60, Math.round(Number(counts[meta.key]) || 0)));
    const prevPool = prevByJenis.get(meta.label) || [];
    for (let i = 0; i < count; i++) {
      if (result.length >= 100) break;
      const existing = prevPool[i];
      if (existing) {
        result.push({
          ...existing,
          no,
          jenis: meta.label,
        });
      } else {
        result.push({
          no,
          jenis: meta.label,
          kodeTp: defaultTp ? defaultTp.kodeTp : '',
          lmNumber: defaultTp ? defaultTp.lmNumber : Math.max(1, fallbackLm),
          tpNumber: defaultTp ? defaultTp.tpNumber : 1,
          skorMax: meta.defaultMax,
        });
      }
      no += 1;
    }
  }
  return result;
}

function formatScoreNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function getEffectiveCellScore(
  row: Record<string, number> | undefined,
  q: QuestionItem
): number {
  const explicit = row?.[String(q.no)];
  if (explicit !== undefined && Number.isFinite(explicit)) {
    return Math.max(0, Math.min(q.skorMax, explicit));
  }
  return q.skorMax;
}

export const InputButirSoalModule: React.FC = () => {
  const {
    schoolProfile,
    rombels,
    subjects,
    students,
    competencyMappings,
    itemAssessments,
    currentUserProfile,
    users,
    saveItemAssessment,
    pushToast,
  } = useSiakad();

  const [mode, setMode] = useState<ItemAssessmentMode>('SLM');
  const [workTab, setWorkTab] = useState<WorkTab>('setup');
  const [selectedRombelId, setSelectedRombelId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedLmNumber, setSelectedLmNumber] = useState<number>(1);
  const [selectedSemester, setSelectedSemester] = useState<SemesterType>(
    schoolProfile?.semester || 'Gasal'
  );
  const [pdfPaperSize, setPdfPaperSize] = useState<PaperSize>('F4');

  // Local editable state
  const [typeCounts, setTypeCounts] = useState<QuestionTypeCounts>({ ...DEFAULT_COUNTS });
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [studentScores, setStudentScores] = useState<Record<string, Record<string, number>>>({});
  const [guruMapelNama, setGuruMapelNama] = useState<string>('');
  const [guruMapelNbm, setGuruMapelNbm] = useState<string>('');
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingCell, setEditingCell] = useState<{ key: string; value: string } | null>(null);
  const [syncParallelClasses, setSyncParallelClasses] = useState(true);
  const [autoFilledFromRombel, setAutoFilledFromRombel] = useState<string | null>(null);

  // Refs for keyboard arrow navigation in spreadsheet grid
  const cellRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (schoolProfile?.semester) {
      setSelectedSemester(schoolProfile.semester);
    }
  }, [schoolProfile?.semester]);

  useEffect(() => {
    if (rombels.length > 0 && !rombels.some((r) => r.id === selectedRombelId)) {
      setSelectedRombelId(rombels[0].id);
    }
  }, [rombels, selectedRombelId]);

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
      !availableSubjects.some((s) => s.id === selectedSubjectId)
    ) {
      setSelectedSubjectId(availableSubjects[0].id);
    }
  }, [availableSubjects, selectedSubjectId]);

  const currentSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  );

  const rombelStudents = useMemo(() => {
    if (!currentRombel) return [];
    return students
      .filter((s) => s.rombelId === currentRombel.id && s.statusSiswa === 'Aktif')
      .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));
  }, [students, currentRombel]);

  const currentKktp = useMemo(() => {
    if (!currentRombel || !currentSubject) return 75;
    return currentSubject.kktpPerJenjang[getKktpKey(currentRombel.tingkat)] ?? 75;
  }, [currentRombel, currentSubject]);

  // Parallel classes of the same grade level (tingkat) excluding the currently selected rombel
  const parallelRombels = useMemo(() => {
    if (!currentRombel) return [];
    return rombels
      .filter((r) => r.tingkat === currentRombel.tingkat && r.id !== currentRombel.id)
      .sort((a, b) => a.namaRombel.localeCompare(b.namaRombel));
  }, [rombels, currentRombel]);

  // Pull linked CompetencyMapping (SLM & ASAS) for this class + subject + semester
  // Priority: exact rombel -> grade-wide (rombelId === '') -> any parallel class at the same tingkat
  const linkedMapping = useMemo(() => {
    if (!currentRombel || !currentSubject) return null;
    const sameSubjSem = competencyMappings.filter(
      (m) => m.subjectId === currentSubject.id && m.semester === selectedSemester
    );
    return (
      sameSubjSem.find((m) => m.rombelId === currentRombel.id) ||
      sameSubjSem.find((m) => m.rombelId === '' && m.tingkat === currentRombel.tingkat) ||
      sameSubjSem.find(
        (m) => m.tingkat === currentRombel.tingkat && m.lingkupMateriList.length > 0
      ) ||
      null
    );
  }, [competencyMappings, currentRombel, currentSubject, selectedSemester]);

  // Build available TP options based on Mode (SLM per LM vs ASAS synced TPs)
  const { tpOptions, mappingSourceNote } = useMemo(() => {
    const opts: TpOption[] = [];
    let note = '';

    if (mode === 'SLM') {
      const lmObj = linkedMapping?.lingkupMateriList.find((l) => l.lmNumber === selectedLmNumber);
      if (lmObj && lmObj.tujuanPembelajaran.length > 0) {
        lmObj.tujuanPembelajaran.forEach((tp) => {
          const code = tp.kodeTp || `LM${selectedLmNumber}.TP${tp.tpNumber}`;
          opts.push({
            kodeTp: code,
            lmNumber: selectedLmNumber,
            tpNumber: tp.tpNumber,
            label: `${code}${tp.deskripsi ? ` — ${tp.deskripsi.slice(0, 65)}` : ''}`,
            deskripsi: tp.deskripsi || `Tujuan Pembelajaran ${tp.tpNumber}`,
          });
        });
        note = `Tersinkronisasi dengan Pemetaan SLM LM ${selectedLmNumber}: ${lmObj.judulLm || '-'} (${opts.length} TP).`;
      } else {
        for (let t = 1; t <= 12; t++) {
          const code = `LM${selectedLmNumber}.TP${t}`;
          opts.push({
            kodeTp: code,
            lmNumber: selectedLmNumber,
            tpNumber: t,
            label: `${code} (Default TP ${t})`,
            deskripsi: `Tujuan Pembelajaran ${t} pada LM ${selectedLmNumber}`,
          });
        }
        note = `Belum ada pemetaan LM ${selectedLmNumber} di modul Pemetaan SLM & ASAS — menggunakan kode TP default LM${selectedLmNumber}.TP1–TP12.`;
      }
    } else {
      // ASAS mode: prefer TPs checked for ASAS in linkedMapping
      if (linkedMapping && linkedMapping.lingkupMateriList.length > 0) {
        linkedMapping.lingkupMateriList.forEach((lm) => {
          lm.tujuanPembelajaran
            .filter((tp) => tp.includedInAsas)
            .forEach((tp) => {
              const code = tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`;
              opts.push({
                kodeTp: code,
                lmNumber: lm.lmNumber,
                tpNumber: tp.tpNumber,
                label: `${code} (${lm.judulLm ? lm.judulLm.slice(0, 26) : `LM ${lm.lmNumber}`})${
                  tp.deskripsi ? ` — ${tp.deskripsi.slice(0, 48)}` : ''
                }`,
                deskripsi: tp.deskripsi || `Tujuan Pembelajaran ${tp.tpNumber}`,
              });
            });
        });

        if (opts.length > 0) {
          note = `Tersinkronisasi otomatis dengan Pemetaan ASAS Semester ${selectedSemester} (${opts.length} TP terpilih).`;
        } else {
          // Fallback to all mapped SLM TPs if ASAS checklist hasn't been ticked yet
          linkedMapping.lingkupMateriList.forEach((lm) => {
            lm.tujuanPembelajaran.forEach((tp) => {
              const code = tp.kodeTp || `LM${lm.lmNumber}.TP${tp.tpNumber}`;
              opts.push({
                kodeTp: code,
                lmNumber: lm.lmNumber,
                tpNumber: tp.tpNumber,
                label: `${code} — ${tp.deskripsi ? tp.deskripsi.slice(0, 55) : `TP ${tp.tpNumber}`}`,
                deskripsi: tp.deskripsi || `Tujuan Pembelajaran ${tp.tpNumber}`,
              });
            });
          });
          note =
            opts.length > 0
              ? 'Belum ada TP yang dicentang pada tab ASAS; menampilkan seluruh TP dari pemetaan SLM.'
              : 'Belum ada pemetaan kompetensi SLM/ASAS; menggunakan kode LM.TP default.';
        }
      }

      if (opts.length === 0) {
        for (let lm = 1; lm <= 5; lm++) {
          for (let tp = 1; tp <= 4; tp++) {
            const code = `LM${lm}.TP${tp}`;
            opts.push({
              kodeTp: code,
              lmNumber: lm,
              tpNumber: tp,
              label: `${code} (Default)`,
              deskripsi: `LM ${lm} Tujuan Pembelajaran ${tp}`,
            });
          }
        }
        note =
          'Pemetaan ASAS belum diisi pada modul Pemetaan SLM & ASAS — menggunakan pilihan kode LM.TP default.';
      }
    }

    return { tpOptions: opts, mappingSourceNote: note };
  }, [mode, linkedMapping, selectedLmNumber, selectedSemester]);

  // Existing saved ItemAssessment doc matching current filter context
  const savedItemDoc = useMemo(() => {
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

  // Parallel class ItemAssessment at the same tingkat to auto-fill instrument mapping if current rombel has none yet
  const parallelSourceDoc = useMemo(() => {
    if (!currentRombel || !currentSubject) return null;
    const targetLm = mode === 'ASAS' ? 0 : selectedLmNumber;
    const parallelIdSet = new Set(parallelRombels.map((r) => r.id));
    if (parallelIdSet.size === 0) return null;

    const candidates = itemAssessments.filter(
      (doc) =>
        doc.mode === mode &&
        doc.lmNumber === targetLm &&
        doc.subjectId === currentSubject.id &&
        doc.semester === selectedSemester &&
        doc.tingkat === currentRombel.tingkat &&
        parallelIdSet.has(doc.rombelId) &&
        doc.questions.length > 0
    );
    if (candidates.length === 0) return null;

    const getMillis = (ts: unknown): number => {
      if (!ts) return 0;
      if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
        try {
          return (ts as { toMillis: () => number }).toMillis();
        } catch {
          return 0;
        }
      }
      if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
        return Number((ts as { seconds: number }).seconds || 0) * 1000;
      }
      return 0;
    };

    return [...candidates].sort((a, b) => getMillis(b.updatedAt) - getMillis(a.updatedAt))[0];
  }, [
    itemAssessments,
    parallelRombels,
    mode,
    selectedLmNumber,
    currentRombel,
    currentSubject,
    selectedSemester,
  ]);

  const resolvedDefaultGuru = useMemo(
    () =>
      resolveGuruMapel({
        record: savedItemDoc,
        secondaryRecord: linkedMapping,
        subject: currentSubject,
        rombelId: currentRombel?.id,
        currentUser: currentUserProfile,
        fallbackRombel: currentRombel,
      }),
    [savedItemDoc, linkedMapping, currentSubject, currentRombel, currentUserProfile]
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

  // Load saved instrument & scores into local draft when context changes
  // If current class has no question mapping yet, automatically inherit from a parallel class of the same tingkat
  useEffect(() => {
    if (savedItemDoc && savedItemDoc.questions.length > 0) {
      setTypeCounts({ ...savedItemDoc.typeCounts });
      setQuestions(savedItemDoc.questions.map((q) => ({ ...q })));
      const clonedScores: Record<string, Record<string, number>> = {};
      Object.entries(savedItemDoc.studentScores || {}).forEach(([stId, row]) => {
        clonedScores[stId] = { ...row };
      });
      setStudentScores(clonedScores);
      setAutoFilledFromRombel(null);
    } else if (parallelSourceDoc) {
      setTypeCounts({ ...parallelSourceDoc.typeCounts });
      setQuestions(parallelSourceDoc.questions.map((q) => ({ ...q })));
      setStudentScores({});
      setAutoFilledFromRombel(parallelSourceDoc.rombelNama || `Kelas ${parallelSourceDoc.tingkat}`);
    } else {
      setTypeCounts({ ...DEFAULT_COUNTS });
      setQuestions([]);
      setStudentScores({});
      setAutoFilledFromRombel(null);
    }
    setGuruMapelNama(resolvedDefaultGuru.nama);
    setGuruMapelNbm(resolvedDefaultGuru.nbm);
    setEditingCell(null);
    setIsDirty(false);
  }, [
    savedItemDoc,
    parallelSourceDoc,
    mode,
    selectedLmNumber,
    selectedRombelId,
    selectedSubjectId,
    selectedSemester,
    resolvedDefaultGuru.nama,
    resolvedDefaultGuru.nbm,
  ]);

  // --- Instrument Setup Calculations & Validation ---
  const plannedTotalQuestions =
    typeCounts.pgSederhana +
    typeCounts.pgKategori +
    typeCounts.mamc +
    typeCounts.esay +
    typeCounts.uraian;

  const totalSkorMax = useMemo(
    () => questions.reduce((acc, q) => acc + (Number(q.skorMax) || 0), 0),
    [questions]
  );

  const missingTpNumbers = useMemo(
    () => questions.filter((q) => !q.kodeTp.trim() || q.skorMax <= 0).map((q) => q.no),
    [questions]
  );

  // Unique TP columns ordered consistently for live per-TP average calculation
  const uniqueTpGroups = useMemo(() => {
    const map = new Map<string, { kodeTp: string; questionNos: number[]; maxTotal: number }>();
    questions.forEach((q) => {
      const code = q.kodeTp.trim();
      if (!code) return;
      const existing = map.get(code) || { kodeTp: code, questionNos: [], maxTotal: 0 };
      existing.questionNos.push(q.no);
      existing.maxTotal += Number(q.skorMax) || 0;
      map.set(code, existing);
    });
    return Array.from(map.values());
  }, [questions]);

  // --- Instrument Handlers ---
  const handleCountChange = (key: keyof QuestionTypeCounts, raw: string) => {
    const val = Math.max(0, Math.min(60, Math.round(Number(raw) || 0)));
    setTypeCounts((prev) => ({ ...prev, [key]: val }));
  };

  const handleApplyInstrumentStructure = () => {
    if (plannedTotalQuestions === 0) {
      pushToast('error', 'Masukkan minimal 1 soal pada salah satu dari 5 jenis soal.');
      return;
    }
    if (plannedTotalQuestions > 100) {
      pushToast('error', 'Maksimal total 100 butir soal per instrumen.');
      return;
    }
    const generated = buildQuestionList(
      typeCounts,
      questions,
      tpOptions,
      mode === 'SLM' ? selectedLmNumber : 1
    );
    setQuestions(generated);
    setIsDirty(true);
    pushToast(
      'success',
      `Struktur ${generated.length} butir soal berhasil diterapkan. Pastikan Kode TP & Skor Maksimal sudah sesuai.`
    );
  };

  const handleQuestionTpChange = (qNo: number, kodeTp: string) => {
    const foundOpt = tpOptions.find((o) => o.kodeTp === kodeTp);
    setQuestions((prev) =>
      prev.map((q) =>
        q.no === qNo
          ? {
              ...q,
              kodeTp,
              lmNumber: foundOpt ? foundOpt.lmNumber : q.lmNumber,
              tpNumber: foundOpt ? foundOpt.tpNumber : q.tpNumber,
            }
          : q
      )
    );
    setIsDirty(true);
  };

  const handleQuestionMaxChange = (qNo: number, raw: string) => {
    const num = Math.max(1, Math.min(100, Number(raw) || 1));
    setQuestions((prev) => prev.map((q) => (q.no === qNo ? { ...q, skorMax: num } : q)));
    setIsDirty(true);
  };

  const handleAutoDistributeTp = () => {
    if (questions.length === 0 || tpOptions.length === 0) return;
    setQuestions((prev) =>
      prev.map((q, idx) => {
        const opt = tpOptions[idx % tpOptions.length];
        return {
          ...q,
          kodeTp: opt.kodeTp,
          lmNumber: opt.lmNumber,
          tpNumber: opt.tpNumber,
        };
      })
    );
    setIsDirty(true);
    pushToast('info', 'Kode TP didistribusikan merata ke seluruh nomor soal.');
  };

  const handleResetDefaultMaxByJenis = () => {
    setQuestions((prev) =>
      prev.map((q) => ({
        ...q,
        skorMax: defaultMaxForJenis(q.jenis),
      }))
    );
    setIsDirty(true);
  };

  // --- Spreadsheet Grid Score Handlers ---
  const updateCellScore = (
    cellKey: string,
    studentId: string,
    qNo: number,
    raw: string,
    skorMax: number
  ) => {
    setEditingCell({ key: cellKey, value: raw });
    const normalized = raw.replace(',', '.').trim();
    if (normalized === '') {
      // Keep cell visually blank while the user is typing a replacement score
      return;
    }
    const num = Number(normalized);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(0, Math.min(skorMax, Math.round(num * 100) / 100));
    setStudentScores((prev) => {
      const nextRow = { ...(prev[studentId] || {}) };
      nextRow[String(qNo)] = clamped;
      return { ...prev, [studentId]: nextRow };
    });
    setIsDirty(true);
  };

  const handleCellBlur = (cellKey: string, studentId: string, qNo: number) => {
    if (editingCell?.key === cellKey && editingCell.value.trim() === '') {
      setStudentScores((prev) => {
        const existingRow = prev[studentId];
        if (!existingRow || existingRow[String(qNo)] === undefined) return prev;
        const nextRow = { ...existingRow };
        delete nextRow[String(qNo)];
        setIsDirty(true);
        return { ...prev, [studentId]: nextRow };
      });
    }
    setEditingCell((prev) => (prev?.key === cellKey ? null : prev));
  };

  const focusGridCell = (rIdx: number, cIdx: number) => {
    if (rIdx < 0 || rIdx >= rombelStudents.length || cIdx < 0 || cIdx >= questions.length) {
      return;
    }
    const el = cellRefs.current[`${rIdx}_${cIdx}`];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rIdx: number,
    cIdx: number
  ) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusGridCell(rIdx, cIdx + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusGridCell(rIdx, cIdx - 1);
    } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      focusGridCell(rIdx + 1, cIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusGridCell(rIdx - 1, cIdx);
    }
  };

  const handleCellPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    startRowIdx: number,
    startColIdx: number
  ) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;

    // Intercept multi-cell paste (tabs or newlines) from Excel / Google Sheets
    const isMultiCell = text.includes('\t') || text.includes('\n');
    if (!isMultiCell) return;

    e.preventDefault();
    const pastedRows = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line, idx, arr) => !(idx === arr.length - 1 && line.trim() === ''));

    let appliedRows = 0;
    let appliedColsMax = 0;

    setStudentScores((prev) => {
      const next = { ...prev };
      pastedRows.forEach((line, rOffset) => {
        const targetRowIdx = startRowIdx + rOffset;
        if (targetRowIdx >= rombelStudents.length) return;
        const student = rombelStudents[targetRowIdx];
        const cols = line.split('\t');
        const currentRowScores = { ...(next[student.id] || {}) };
        let rowHasValid = false;

        cols.forEach((rawCell, cOffset) => {
          const targetColIdx = startColIdx + cOffset;
          if (targetColIdx >= questions.length) return;
          const q = questions[targetColIdx];
          const cleaned = rawCell.replace(',', '.').trim();
          if (cleaned === '') return;
          const num = Number(cleaned);
          if (Number.isFinite(num)) {
            currentRowScores[String(q.no)] = Math.max(
              0,
              Math.min(q.skorMax, Math.round(num * 100) / 100)
            );
            rowHasValid = true;
            if (cOffset + 1 > appliedColsMax) appliedColsMax = cOffset + 1;
          }
        });

        if (rowHasValid) {
          next[student.id] = currentRowScores;
          appliedRows += 1;
        }
      });
      return next;
    });

    if (appliedRows > 0) {
      setEditingCell(null);
      setIsDirty(true);
      pushToast(
        'success',
        `Berhasil menempelkan skor dari Excel (${appliedRows} siswa × ${appliedColsMax} butir soal).`
      );
    }
  };

  const handleResetScores = () => {
    setStudentScores({});
    setEditingCell(null);
    setIsDirty(true);
    pushToast(
      'info',
      'Seluruh skor siswa pada grid telah dikembalikan ke poin maksimal default masing-masing bobot soal. Klik Simpan untuk menerapkan.'
    );
  };

  // --- Auto-Calculation Engine: Total Skor, Nilai Akhir (100), & Rata-rata per TP ---
  // Unedited cells default to each question's max score (q.skorMax)
  const questionByNo = useMemo(() => {
    const map = new Map<number, QuestionItem>();
    questions.forEach((q) => map.set(q.no, q));
    return map;
  }, [questions]);

  const effectiveStudentScores = useMemo(() => {
    const result: Record<string, Record<string, number>> = { ...studentScores };
    rombelStudents.forEach((student) => {
      const existingRow = studentScores[student.id];
      const fullRow: Record<string, number> = {};
      questions.forEach((q) => {
        fullRow[String(q.no)] = getEffectiveCellScore(existingRow, q);
      });
      result[student.id] = fullRow;
    });
    return result;
  }, [rombelStudents, studentScores, questions]);

  const studentCalculations = useMemo(() => {
    return rombelStudents.map((student) => {
      const row = studentScores[student.id];
      let totalSkor = 0;
      let filledCount = 0;

      questions.forEach((q) => {
        const val = getEffectiveCellScore(row, q);
        totalSkor += val;
        filledCount += 1;
      });

      const nilaiAkhir =
        totalSkorMax > 0 ? Math.round(((totalSkor / totalSkorMax) * 100) * 10) / 10 : 0;

      const tpAverages: Record<string, number> = {};
      uniqueTpGroups.forEach((grp) => {
        let sumTp = 0;
        grp.questionNos.forEach((qNo) => {
          const qObj = questionByNo.get(qNo);
          if (qObj) {
            sumTp += getEffectiveCellScore(row, qObj);
          }
        });
        tpAverages[grp.kodeTp] =
          grp.maxTotal > 0 ? Math.round(((sumTp / grp.maxTotal) * 100) * 10) / 10 : 0;
      });

      return {
        student,
        totalSkor: Math.round(totalSkor * 100) / 100,
        nilaiAkhir,
        filledCount,
        tpAverages,
        tuntas: nilaiAkhir >= currentKktp,
      };
    });
  }, [rombelStudents, studentScores, questions, questionByNo, totalSkorMax, uniqueTpGroups, currentKktp]);

  // Class-level averages per question, total, final grade, and per TP
  const classSummary = useMemo(() => {
    const n = studentCalculations.length;
    if (n === 0) {
      return {
        avgByQuestion: {} as Record<number, number>,
        avgTotalSkor: 0,
        avgNilaiAkhir: 0,
        tuntasCount: 0,
        avgByTp: {} as Record<string, number>,
      };
    }

    const avgByQuestion: Record<number, number> = {};
    questions.forEach((q) => {
      const sum = rombelStudents.reduce((acc, st) => {
        const val = getEffectiveCellScore(studentScores[st.id], q);
        return acc + val;
      }, 0);
      avgByQuestion[q.no] = Math.round((sum / n) * 100) / 100;
    });

    const avgTotalSkor =
      Math.round(
        (studentCalculations.reduce((acc, c) => acc + c.totalSkor, 0) / n) * 10
      ) / 10;
    const avgNilaiAkhir =
      Math.round(
        (studentCalculations.reduce((acc, c) => acc + c.nilaiAkhir, 0) / n) * 10
      ) / 10;
    const tuntasCount = studentCalculations.filter((c) => c.tuntas).length;

    const avgByTp: Record<string, number> = {};
    uniqueTpGroups.forEach((grp) => {
      const sum = studentCalculations.reduce(
        (acc, c) => acc + (c.tpAverages[grp.kodeTp] || 0),
        0
      );
      avgByTp[grp.kodeTp] = Math.round((sum / n) * 10) / 10;
    });

    return { avgByQuestion, avgTotalSkor, avgNilaiAkhir, tuntasCount, avgByTp };
  }, [studentCalculations, questions, rombelStudents, studentScores, uniqueTpGroups]);

  // --- Save & Export Actions ---
  const handleSaveAll = async () => {
    if (!currentRombel || !currentSubject) {
      pushToast('error', 'Pilih Kelas dan Mata Pelajaran terlebih dahulu.');
      return;
    }
    if (questions.length === 0) {
      pushToast('error', 'Terapkan struktur instrumen soal terlebih dahulu sebelum menyimpan.');
      return;
    }
    if (missingTpNumbers.length > 0) {
      pushToast(
        'error',
        `Wajib memilih Kode TP dan Skor Maksimal (> 0) pada nomor soal: ${missingTpNumbers.slice(0, 8).join(', ')}.`
      );
      setWorkTab('setup');
      return;
    }

    setSaving(true);
    try {
      await saveItemAssessment({
        mode,
        lmNumber: mode === 'ASAS' ? 0 : selectedLmNumber,
        rombelId: currentRombel.id,
        rombelNama: currentRombel.namaRombel,
        tingkat: currentRombel.tingkat,
        subjectId: currentSubject.id,
        tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
        semester: selectedSemester,
        typeCounts,
        questions,
        studentScores: effectiveStudentScores,
        guruMapelNama: guruMapelNama.trim(),
        guruMapelNbm: guruMapelNbm.trim(),
        syncParallelClasses,
      });
      setIsDirty(false);
      setAutoFilledFromRombel(null);
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    if (!currentRombel || !currentSubject || questions.length === 0) return;
    exportItemAssessmentExcel({
      mode,
      lmNumber: mode === 'ASAS' ? 0 : selectedLmNumber,
      rombelNama: currentRombel.namaRombel,
      subjectName: currentSubject.namaMapel,
      subjectCode: currentSubject.kodeMapel,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      semester: selectedSemester,
      kktp: currentKktp,
      questions,
      tpCodes: uniqueTpGroups.map((g) => g.kodeTp),
      rows: studentCalculations.map((c) => ({
        nis: c.student.nis,
        namaLengkap: c.student.namaLengkap,
        scores: effectiveStudentScores[c.student.id] || {},
        totalSkor: c.totalSkor,
        nilaiAkhir: c.nilaiAkhir,
        tpAverages: c.tpAverages,
      })),
      totalSkorMax,
    });
  };

  const handleExportPdf = () => {
    if (!currentRombel || !currentSubject || questions.length === 0) return;
    generateItemAssessmentPdf({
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
      questions,
      tpCodes: uniqueTpGroups.map((g) => g.kodeTp),
      rows: studentCalculations.map((c) => ({
        nis: c.student.nis,
        namaLengkap: c.student.namaLengkap,
        scores: effectiveStudentScores[c.student.id] || {},
        totalSkor: c.totalSkor,
        nilaiAkhir: c.nilaiAkhir,
        tpAverages: c.tpAverages,
      })),
      totalSkorMax,
      avgNilaiAkhir: classSummary.avgNilaiAkhir,
      avgByTp: classSummary.avgByTp,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Input Nilai Berbasis Butir Soal (SLM & ASAS)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Atur instrumen 5 jenis soal & kode TP, input skor siswa layaknya spreadsheet Excel, dan dapatkan kalkulasi otomatis nilai akhir serta rata-rata per TP.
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
              disabled={questions.length === 0 || rombelStudents.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={questions.length === 0 || rombelStudents.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor Excel
          </button>

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving || !currentRombel || !currentSubject || questions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : isDirty ? 'Simpan Perubahan' : 'Simpan Instrumen & Skor'}
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        {rombels.length === 0 || subjects.length === 0 ? (
          <div className="text-sm text-slate-600 dark:text-slate-400">
            Lengkapi terlebih dahulu Master Data{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">Kelas & Rombel</span> serta{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">Mapel & KKTP</span> sebelum menyusun instrumen butir soal.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              {/* Mode Switch: SLM vs ASAS */}
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Jenis Penilaian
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
                      {m === 'SLM' ? 'SLM (Per LM)' : 'ASAS'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Kelas / Rombel */}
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

              {/* Mata Pelajaran */}
              <div className={mode === 'SLM' ? 'md:col-span-3' : 'md:col-span-4'}>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mata Pelajaran{' '}
                  <span className="font-mono font-normal text-navy-700 dark:text-navy-300">
                    · KKTP {currentKktp}
                  </span>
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

              {/* Lingkup Materi selector (SLM only) */}
              {mode === 'SLM' && (
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Lingkup Materi (LM 1–10)
                  </label>
                  <select
                    value={selectedLmNumber}
                    onChange={(e) => setSelectedLmNumber(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  >
                    {Array.from({ length: 10 }, (_, idx) => idx + 1).map((lmNum) => {
                      const mapped = linkedMapping?.lingkupMateriList.find(
                        (l) => l.lmNumber === lmNum
                      );
                      return (
                        <option key={lmNum} value={lmNum}>
                          LM {lmNum}
                          {mapped?.judulLm
                            ? ` — ${mapped.judulLm.slice(0, 32)}`
                            : mapped
                            ? ` (${mapped.tujuanPembelajaran.length} TP)`
                            : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Semester */}
              {mode === 'ASAS' && (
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
              )}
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

            {/* Mapping Sync Notice + Quick Summary */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs">
              <div className="text-slate-600 dark:text-slate-400 flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300 shrink-0" />
                <span>{mappingSourceNote}</span>
              </div>
              <div className="flex items-center gap-5 font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                <span>
                  Soal: <strong>{questions.length}</strong>
                </span>
                <span>
                  Skor Max: <strong>{totalSkorMax}</strong>
                </span>
                <span>
                  Siswa Aktif: <strong>{rombelStudents.length}</strong>
                </span>
                {mode === 'SLM' && (
                  <select
                    value={selectedSemester}
                    onChange={(e) => setSelectedSemester(e.target.value as SemesterType)}
                    aria-label="Semester"
                    className="px-2 py-0.5 text-xs border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-800/60"
                  >
                    <option value="Gasal">Sem. Gasal</option>
                    <option value="Genap">Sem. Genap</option>
                  </select>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Main Workspace Container: Step 1 Setup Instrumen | Step 2 Grid Input Skor */}
      {currentRombel && currentSubject && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {/* Segmented Workflow Tabs */}
          <div className="border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between flex-wrap gap-3 bg-slate-50/60 dark:bg-slate-800/50">
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setWorkTab('setup')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  workTab === 'setup'
                    ? 'border-navy-800 dark:border-navy-400 text-navy-800 dark:text-navy-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <ListChecks className="w-4 h-4" />
                1. Setup Instrumen Soal
                <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-800 dark:text-slate-200 tabular-nums">
                  {questions.length} Soal
                </span>
              </button>
              <button
                type="button"
                onClick={() => setWorkTab('grid')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  workTab === 'grid'
                    ? 'border-navy-800 dark:border-navy-400 text-navy-800 dark:text-navy-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Grid3X3 className="w-4 h-4" />
                2. Grid Input Skor Siswa & Kalkulasi Otomatis
              </button>
            </div>

            {isDirty && (
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                • Perubahan belum disimpan
              </span>
            )}
          </div>

          {/* ================================================================= */}
          {/* TAB 1: SETUP INSTRUMEN 5 JENIS SOAL + PEMETAAN TP & SKOR MAX     */}
          {/* ================================================================= */}
          {workTab === 'setup' && (
            <div className="p-6 space-y-6">
              {/* 5 Jenis Soal Counter Panel */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/50 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Komposisi Jumlah Soal Berdasarkan 5 Jenis Soal
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Tentukan jumlah butir soal untuk masing-masing jenis (maksimal 100 soal total), lalu klik Terapkan Struktur Soal.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      Total: <strong className="text-slate-900 dark:text-slate-100">{plannedTotalQuestions}</strong> / 100
                    </span>
                    <button
                      type="button"
                      onClick={handleApplyInstrumentStructure}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-navy-900 dark:bg-navy-700 hover:bg-navy-950 dark:hover:bg-navy-600 rounded-lg whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Terapkan Struktur Soal
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {QUESTION_TYPE_META.map((meta) => (
                    <div
                      key={meta.key}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3"
                    >
                      <div className="flex items-start justify-between gap-1.5 mb-1.5 min-h-[2rem]">
                        <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug">
                          {meta.label}
                        </label>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {meta.short}
                        </span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={typeCounts[meta.key]}
                        onChange={(e) => handleCountChange(meta.key, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                      />
                      <p className="text-[10px] text-slate-400 mt-1">
                        Default max: {meta.defaultMax} poin
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Parallel Class Auto-Sync Info & Toggle */}
              {parallelRombels.length > 0 && (
                <div className="p-3.5 rounded-xl bg-navy-50/70 dark:bg-navy-950/30 border border-navy-200/80 dark:border-navy-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Layers className="w-4 h-4 text-navy-700 dark:text-navy-300 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={syncParallelClasses}
                          onChange={(e) => setSyncParallelClasses(e.target.checked)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-navy-700 focus:ring-navy-600"
                        />
                        <span>
                          Sinkronisasi Otomatis ke Kelas Paralel Tingkat {currentRombel.tingkat} (
                          {parallelRombels.map((r) => r.namaRombel).join(', ')})
                        </span>
                      </label>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Saat disimpan, komposisi jumlah soal, pemetaan Kode{' '}
                        {mode === 'ASAS' ? 'LM.TP' : 'TP'}, dan Skor Maksimal per butir soal otomatis terisi ke seluruh kelas paralel pada tingkatan yang sama tanpa mengubah skor siswa di kelas lain.
                      </p>
                      {autoFilledFromRombel && (
                        <p className="text-[11px] font-medium text-navy-800 dark:text-navy-300 pt-0.5">
                          • Pemetaan soal saat ini terisi otomatis dari kelas paralel{' '}
                          <strong>{autoFilledFromRombel}</strong>. Anda dapat langsung mengisi skor siswa pada Tab 2 atau menyimpannya sekarang.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Validation Warning if Missing TP */}
              {missingTpNumbers.length > 0 && (
                <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>{missingTpNumbers.length} nomor soal</strong> belum memilih Kode TP atau Skor Maksimal masih 0 (Nomor:{' '}
                    <span className="font-mono">{missingTpNumbers.slice(0, 12).join(', ')}</span>). Setiap nomor soal wajib memiliki Kode TP dan Skor Maksimal.
                  </span>
                </div>
              )}

              {/* Question-by-Question TP & Max Score Table */}
              {questions.length === 0 ? (
                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center bg-slate-50/50">
                  <ListChecks className="w-8 h-8 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-3">
                    Instrumen Butir Soal Belum Dibuat
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Atur jumlah soal pada 5 jenis soal di atas, kemudian tekan{' '}
                    <strong>Terapkan Struktur Soal</strong> untuk memetakan Kode TP dan Skor Maksimal setiap nomor soal.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Pemetaan Kode {mode === 'ASAS' ? 'LM.TP (ASAS)' : `TP (LM ${selectedLmNumber})`} & Skor Maksimal per Butir Soal
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Total {questions.length} butir soal · Total Skor Maksimal:{' '}
                        <span className="font-mono font-semibold text-navy-700 dark:text-navy-300">
                          {totalSkorMax}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={handleAutoDistributeTp}
                        className="px-3 py-1.5 text-xs font-medium text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-800 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg whitespace-nowrap"
                      >
                        Bagi Kode TP Merata
                      </button>
                      <button
                        type="button"
                        onClick={handleResetDefaultMaxByJenis}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg whitespace-nowrap"
                      >
                        Reset Skor Default
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-3 w-16 text-center">No.</th>
                          <th className="py-2.5 px-3 w-56">Jenis Soal</th>
                          <th className="py-2.5 px-3">
                            {mode === 'ASAS' ? 'Kode LM.TP (Wajib)' : 'Kode TP (Wajib)'}
                          </th>
                          <th className="py-2.5 px-3 w-36 text-right">Skor Maksimal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                        {questions.map((q) => {
                          const isInvalid = !q.kodeTp.trim() || q.skorMax <= 0;
                          return (
                            <tr
                              key={q.no}
                              className={isInvalid ? 'bg-amber-50/60' : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/60'}
                            >
                              <td className="py-2 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                {q.no}
                              </td>
                              <td className="py-2 px-3 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                <span className="font-mono text-[11px] text-slate-400 mr-1.5">
                                  [{shortJenis(q.jenis)}]
                                </span>
                                {q.jenis}
                              </td>
                              <td className="py-2 px-3">
                                <select
                                  value={q.kodeTp}
                                  onChange={(e) => handleQuestionTpChange(q.no, e.target.value)}
                                  className={`w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600/25 ${
                                    !q.kodeTp
                                      ? 'border-amber-400 text-amber-800 dark:text-amber-300'
                                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  <option value="">-- Wajib Pilih Kode TP --</option>
                                  {q.kodeTp && !tpOptions.some((opt) => opt.kodeTp === q.kodeTp) && (
                                    <option value={q.kodeTp}>{q.kodeTp}</option>
                                  )}
                                  {tpOptions.map((opt) => (
                                    <option key={opt.kodeTp} value={opt.kodeTp}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-3 text-right">
                                <input
                                  type="number"
                                  min={1}
                                  max={100}
                                  step="any"
                                  value={q.skorMax}
                                  onChange={(e) => handleQuestionMaxChange(q.no, e.target.value)}
                                  className="w-24 px-2.5 py-1.5 text-xs font-mono font-semibold text-right text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Live TP Weight Distribution Strip */}
                  {uniqueTpGroups.length > 0 && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                        Distribusi Soal & Bobot Skor per Kode TP
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                        {uniqueTpGroups.map((grp) => (
                          <div
                            key={grp.kodeTp}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 text-xs"
                          >
                            <div className="font-mono font-bold text-navy-800 dark:text-navy-300">
                              {grp.kodeTp}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                              {grp.questionNos.length} soal · Max {formatScoreNum(grp.maxTotal)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setWorkTab('grid')}
                      disabled={missingTpNumbers.length > 0}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 border border-navy-300 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg disabled:opacity-50"
                    >
                      Lanjut ke Grid Input Skor Siswa →
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveAll}
                      disabled={saving || missingTpNumbers.length > 0}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      {saving ? 'Menyimpan...' : 'Simpan Setup Instrumen'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: GRID INPUT SKOR SISWA (SPREADSHEET + AUTO-CALCULATION)    */}
          {/* ================================================================= */}
          {workTab === 'grid' && (
            <div className="p-6 space-y-5">
              {questions.length === 0 ? (
                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center bg-slate-50/50">
                  <Grid3X3 className="w-8 h-8 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-3">
                    Setup Instrumen Soal Terlebih Dahulu
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Grid skor siswa akan terbentuk otomatis sesuai jumlah soal, Kode TP, dan Skor Maksimal yang Anda atur pada Tab 1.
                  </p>
                  <button
                    type="button"
                    onClick={() => setWorkTab('setup')}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg"
                  >
                    Buka Setup Instrumen Soal
                  </button>
                </div>
              ) : rombelStudents.length === 0 ? (
                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center bg-slate-50/50">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Belum ada peserta didik aktif di rombel {currentRombel.namaRombel}.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Tambahkan atau impor biodata siswa pada menu Biodata Peserta Didik terlebih dahulu.
                  </p>
                </div>
              ) : (
                <>
                  {/* Spreadsheet Hint & Action Bar */}
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Keyboard className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
                        <span>
                          Navigasi sel: <strong className="font-mono text-slate-900 dark:text-slate-100">↑ ↓ ← →</strong> /{' '}
                          <strong className="font-mono text-slate-900 dark:text-slate-100">Enter</strong>
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <ClipboardPaste className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
                        <span>
                          <strong>Copy-Paste Excel:</strong> Pilih sel awal lalu tekan{' '}
                          <span className="font-mono text-slate-900 dark:text-slate-100">Ctrl+V</span>
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={handleResetScores}
                        title="Kembalikan seluruh skor ke poin maksimal default masing-masing bobot soal"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-red-300 rounded-lg whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Skor Default
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveAll}
                        disabled={saving || missingTpNumbers.length > 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50 whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {saving ? 'Menyimpan...' : 'Simpan Skor'}
                      </button>
                    </div>
                  </div>

                  {missingTpNumbers.length > 0 && (
                    <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
                      <span>
                        Ada {missingTpNumbers.length} butir soal yang belum memiliki Kode TP. Lengkapi pada Setup Instrumen agar perhitungan per TP akurat.
                      </span>
                      <button
                        type="button"
                        onClick={() => setWorkTab('setup')}
                        className="font-semibold text-amber-950 underline shrink-0"
                      >
                        Perbaiki Setup
                      </button>
                    </div>
                  )}

                  {/* Spreadsheet Matrix Table */}
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-max min-w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          <th
                            rowSpan={2}
                            className="py-2.5 px-2.5 text-center border-r border-slate-200 dark:border-slate-800 sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 w-10"
                          >
                            No
                          </th>
                          <th
                            rowSpan={2}
                            className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700 sticky left-10 z-20 bg-slate-100 dark:bg-slate-800 min-w-[200px] max-w-[240px]"
                          >
                            Nama Peserta Didik
                          </th>
                          {questions.map((q) => (
                            <th
                              key={q.no}
                              className="py-1.5 px-1.5 text-center border-r border-slate-200 dark:border-slate-800 min-w-[66px]"
                            >
                              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">#{q.no}</div>
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {shortJenis(q.jenis)} · Max {q.skorMax}
                              </div>
                            </th>
                          ))}
                          <th
                            rowSpan={2}
                            className="py-2.5 px-3 text-center border-l-2 border-slate-300 dark:border-slate-700 border-r border-slate-200 dark:border-slate-800 bg-slate-200/70 min-w-[82px]"
                          >
                            <div>Total Skor</div>
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              Max {formatScoreNum(totalSkorMax)}
                            </div>
                          </th>
                          <th
                            rowSpan={2}
                            className="py-2.5 px-3 text-center border-r border-slate-300 dark:border-slate-700 bg-navy-50 dark:bg-navy-900/40 text-navy-900 dark:text-navy-200 min-w-[86px]"
                          >
                            <div>Nilai Akhir</div>
                            <div className="text-[10px] font-mono text-navy-700 dark:text-navy-300">
                              Skala 100
                            </div>
                          </th>
                          {uniqueTpGroups.map((grp) => (
                            <th
                              key={grp.kodeTp}
                              rowSpan={2}
                              className="py-2.5 px-2.5 text-center border-r border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 min-w-[78px]"
                            >
                              <div className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {grp.kodeTp}
                              </div>
                              <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                Rata TP
                              </div>
                            </th>
                          ))}
                        </tr>
                        <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-mono text-navy-800 dark:text-navy-300">
                          {questions.map((q) => (
                            <th
                              key={`tp-${q.no}`}
                              className="py-1 px-1 text-center border-r border-slate-200 dark:border-slate-800 font-semibold truncate max-w-[74px]"
                              title={q.kodeTp || 'Belum pilih TP'}
                            >
                              {q.kodeTp || '—'}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                        {studentCalculations.map((calc, rIdx) => {
                          const rowScores = studentScores[calc.student.id] || {};
                          const gradeColor =
                            calc.nilaiAkhir >= currentKktp
                              ? 'text-navy-800 dark:text-navy-200 bg-navy-50/80 dark:bg-navy-900/40'
                              : calc.nilaiAkhir >= Math.max(0, currentKktp - 10)
                              ? 'text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/40'
                              : 'text-red-700 dark:text-red-400 bg-red-50/60';

                          return (
                            <tr key={calc.student.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                              <td className="py-1.5 px-2.5 text-center font-mono text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 sticky left-0 z-10 bg-white dark:bg-slate-900">
                                {rIdx + 1}
                              </td>
                              <td className="py-1.5 px-3 border-r border-slate-300 dark:border-slate-700 sticky left-10 z-10 bg-white dark:bg-slate-900">
                                <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[215px]">
                                  {calc.student.namaLengkap}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400">
                                  NIS {calc.student.nis || '-'}
                                </div>
                              </td>

                              {questions.map((q, cIdx) => {
                                const cellKey = `${rIdx}_${cIdx}`;
                                const effectiveVal = getEffectiveCellScore(rowScores, q);
                                const inputVal =
                                  editingCell?.key === cellKey
                                    ? editingCell.value
                                    : formatScoreNum(effectiveVal);
                                const scoreTone =
                                  effectiveVal === 0
                                    ? 'text-red-600 dark:text-red-400 font-semibold'
                                    : effectiveVal < q.skorMax
                                    ? 'text-amber-700 dark:text-amber-300 font-semibold'
                                    : 'text-slate-900 dark:text-slate-100';
                                return (
                                  <td
                                    key={q.no}
                                    className="p-0.5 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                                  >
                                    <input
                                      ref={(el) => {
                                        cellRefs.current[cellKey] = el;
                                      }}
                                      type="text"
                                      inputMode="decimal"
                                      value={inputVal}
                                      onChange={(e) =>
                                        updateCellScore(
                                          cellKey,
                                          calc.student.id,
                                          q.no,
                                          e.target.value,
                                          q.skorMax
                                        )
                                      }
                                      onBlur={() => handleCellBlur(cellKey, calc.student.id, q.no)}
                                      onKeyDown={(e) => handleCellKeyDown(e, rIdx, cIdx)}
                                      onPaste={(e) => handleCellPaste(e, rIdx, cIdx)}
                                      onFocus={(e) => e.currentTarget.select()}
                                      placeholder={formatScoreNum(q.skorMax)}
                                      aria-label={`${calc.student.namaLengkap} Soal ${q.no}`}
                                      className={`w-full h-8 px-1.5 text-center font-mono text-xs tabular-nums ${scoreTone} bg-transparent rounded focus:outline-none focus:bg-navy-50 dark:focus:bg-navy-900/50 focus:ring-2 focus:ring-navy-600/40 dark:focus:ring-navy-400/40`}
                                    />
                                  </td>
                                );
                              })}

                              {/* Auto Total Skor */}
                              <td className="py-1.5 px-2.5 text-center font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums border-l-2 border-slate-300 dark:border-slate-700 border-r border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60">
                                {formatScoreNum(calc.totalSkor)}
                              </td>

                              {/* Auto Nilai Akhir (Skala 100) */}
                              <td
                                className={`py-1.5 px-2.5 text-center font-mono font-bold tabular-nums border-r border-slate-300 dark:border-slate-700 ${gradeColor}`}
                              >
                                {formatScoreNum(calc.nilaiAkhir)}
                              </td>

                              {/* Auto Rata-rata per TP */}
                              {uniqueTpGroups.map((grp) => {
                                const tpVal = calc.tpAverages[grp.kodeTp] ?? 0;
                                const tpOk = tpVal >= currentKktp;
                                return (
                                  <td
                                    key={grp.kodeTp}
                                    className={`py-1.5 px-2 text-center font-mono tabular-nums border-r border-slate-200 dark:border-slate-800 ${
                                      tpOk ? 'text-navy-800 dark:text-navy-300 font-semibold' : 'text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    {formatScoreNum(tpVal)}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>

                      {/* Footer: Class Averages per Item, Total, Final Grade, & Per TP */}
                      <tfoot>
                        <tr className="bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                          <td
                            colSpan={2}
                            className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700 sticky left-0 z-10 bg-slate-100 dark:bg-slate-800 font-sans"
                          >
                            Rata-rata Kelas ({classSummary.tuntasCount}/{rombelStudents.length}{' '}
                            Tuntas KKTP {currentKktp})
                          </td>
                          {questions.map((q) => (
                            <td
                              key={`avg-${q.no}`}
                              className="py-2.5 px-1.5 text-center border-r border-slate-200 dark:border-slate-800 tabular-nums text-slate-700 dark:text-slate-300"
                            >
                              {formatScoreNum(classSummary.avgByQuestion[q.no] ?? 0)}
                            </td>
                          ))}
                          <td className="py-2.5 px-2.5 text-center border-l-2 border-slate-300 dark:border-slate-700 border-r border-slate-200 dark:border-slate-800 tabular-nums">
                            {formatScoreNum(classSummary.avgTotalSkor)}
                          </td>
                          <td className="py-2.5 px-2.5 text-center border-r border-slate-300 dark:border-slate-700 bg-navy-100/80 dark:bg-navy-900/50 text-navy-900 dark:text-navy-200 tabular-nums">
                            {formatScoreNum(classSummary.avgNilaiAkhir)}
                          </td>
                          {uniqueTpGroups.map((grp) => {
                            const avg = classSummary.avgByTp[grp.kodeTp] ?? 0;
                            return (
                              <td
                                key={`avg-tp-${grp.kodeTp}`}
                                className={`py-2.5 px-2 text-center border-r border-slate-200 dark:border-slate-800 tabular-nums ${
                                  avg >= currentKktp ? 'text-navy-800 dark:text-navy-300' : 'text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {formatScoreNum(avg)}
                              </td>
                            );
                          })}
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Per-TP Mastery Analytics Bar Summary */}
                  {uniqueTpGroups.length > 0 && (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/50 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            Analisis Rata-Rata Ketercapaian per Tujuan Pembelajaran (TP)
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Dihitung otomatis dari bobot soal masing-masing Kode TP dibandingkan terhadap KKTP {currentKktp}.
                          </p>
                        </div>
                        <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          Rata-rata Nilai Akhir Kelas:{' '}
                          <strong className="text-navy-800 dark:text-navy-300">
                            {formatScoreNum(classSummary.avgNilaiAkhir)}
                          </strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {uniqueTpGroups.map((grp) => {
                          const avg = classSummary.avgByTp[grp.kodeTp] ?? 0;
                          const isTuntas = avg >= currentKktp;
                          const tpInfo = tpOptions.find((o) => o.kodeTp === grp.kodeTp);
                          return (
                            <div
                              key={grp.kodeTp}
                              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                                  {grp.kodeTp}
                                </span>
                                <span
                                  className={`font-mono text-xs font-bold tabular-nums ${
                                    isTuntas ? 'text-navy-700 dark:text-navy-300' : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {formatScoreNum(avg)} / 100
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full transition-all ${
                                    isTuntas ? 'bg-navy-700 dark:bg-navy-500' : 'bg-amber-500'
                                  }`}
                                  style={{ width: `${Math.min(100, Math.max(0, avg))}%` }}
                                />
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                                {tpInfo?.deskripsi ||
                                  `${grp.questionNos.length} butir soal (No. ${grp.questionNos.join(', ')})`}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
