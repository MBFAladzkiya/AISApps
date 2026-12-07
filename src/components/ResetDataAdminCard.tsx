import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  GraduationCap,
  Layers,
  RotateCcw,
  ShieldAlert,
  Stamp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useSiakad, type ResetWorkspaceOptions } from '../context/SiakadContext';

const CONFIRM_PHRASE = 'RESET DATA';

interface ResetCategoryItem {
  key: keyof ResetWorkspaceOptions;
  label: string;
  description: string;
  count: number;
  countLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const ResetDataAdminCard: React.FC = () => {
  const {
    actualRole,
    effectiveRole,
    isPreviewingRole,
    schoolProfile,
    signatureSettings,
    teacherSignatures,
    rombels,
    subjects,
    students,
    assessments,
    competencyMappings,
    itemAssessments,
    gradeProcessings,
    resetWorkspaceData,
  } = useSiakad();

  const [selection, setSelection] = useState<ResetWorkspaceOptions>({
    assessmentsAndGrades: true,
    competencyMappings: true,
    students: true,
    subjects: true,
    rombels: true,
    signatures: true,
    schoolProfile: true,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [resetting, setResetting] = useState(false);

  const categories = useMemo<ResetCategoryItem[]>(() => {
    const gradeTotal = itemAssessments.length + gradeProcessings.length + assessments.length;
    const signatureTotal =
      teacherSignatures.length + (signatureSettings ? 1 : 0);

    return [
      {
        key: 'assessmentsAndGrades',
        label: 'Data Nilai, Butir Soal & Remedial',
        description: 'Instrumen SLM/ASAS, skor siswa, pengolahan remedial/pengayaan, katrol & rekap.',
        count: gradeTotal,
        countLabel: `${itemAssessments.length} instrumen · ${gradeProcessings.length} olahan`,
        icon: Award,
      },
      {
        key: 'competencyMappings',
        label: 'Pemetaan Kompetensi (SLM & ASAS)',
        description: 'Seluruh Lingkup Materi (LM), Tujuan Pembelajaran (TP), dan kisi-kisi ASAS.',
        count: competencyMappings.length,
        countLabel: `${competencyMappings.length} pemetaan`,
        icon: Layers,
      },
      {
        key: 'students',
        label: 'Biodata Peserta Didik',
        description: 'Seluruh daftar siswa, NIS/NISN, data orang tua, dan penempatan rombel.',
        count: students.length,
        countLabel: `${students.length} siswa`,
        icon: GraduationCap,
      },
      {
        key: 'subjects',
        label: 'Mata Pelajaran & Matriks KKTP (1–6)',
        description: 'Daftar mata pelajaran aktif, nilai KKTP jenjang, dan penugasan guru mapel.',
        count: subjects.length,
        countLabel: `${subjects.length} mapel`,
        icon: BookOpen,
      },
      {
        key: 'rombels',
        label: 'Kelas & Rombongan Belajar',
        description: 'Daftar rombel jenjang 1–6, ruang kelas, wali kelas, dan penugasan rombel staf.',
        count: rombels.length,
        countLabel: `${rombels.length} rombel`,
        icon: Users,
      },
      {
        key: 'signatures',
        label: 'Tanda Tangan Digital & Cap Sekolah',
        description: 'Pengaturan mode TTD, gambar TTD Kepsek/Kurikulum/Guru, dan stempel sekolah.',
        count: signatureTotal,
        countLabel: `${signatureTotal} konfigurasi/aset`,
        icon: Stamp,
      },
      {
        key: 'schoolProfile',
        label: 'Profil Sekolah, Logo & Tahun Ajaran',
        description: 'Identitas sekolah, NPSN, kop surat, logo, dan tautan Google Sheets.',
        count: schoolProfile ? 1 : 0,
        countLabel: schoolProfile ? '1 profil sekolah' : '0 profil',
        icon: Building2,
      },
    ];
  }, [
    itemAssessments.length,
    gradeProcessings.length,
    assessments.length,
    competencyMappings.length,
    students.length,
    subjects.length,
    rombels.length,
    teacherSignatures.length,
    signatureSettings,
    schoolProfile,
  ]);

  // Strictly visible only for real Admin Sekolah (never in role preview or non-admin roles)
  if (actualRole !== 'admin' || effectiveRole !== 'admin' || isPreviewingRole) {
    return null;
  }

  const totalWorkspaceRecords = categories.reduce((sum, c) => sum + c.count, 0);
  const selectedCategories = categories.filter((c) => selection[c.key]);
  const selectedRecordsCount = selectedCategories.reduce((sum, c) => sum + c.count, 0);

  const toggleCategory = (key: keyof ResetWorkspaceOptions) => {
    setSelection((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPresetAll = () => {
    setSelection({
      assessmentsAndGrades: true,
      competencyMappings: true,
      students: true,
      subjects: true,
      rombels: true,
      signatures: true,
      schoolProfile: true,
    });
  };

  const applyPresetAssessmentOnly = () => {
    setSelection({
      assessmentsAndGrades: true,
      competencyMappings: true,
      students: false,
      subjects: false,
      rombels: false,
      signatures: false,
      schoolProfile: false,
    });
  };

  const isConfirmPhraseValid = confirmInput.trim().toUpperCase() === CONFIRM_PHRASE;

  const handleExecuteReset = async () => {
    if (!isConfirmPhraseValid || resetting) return;
    setResetting(true);
    try {
      await resetWorkspaceData(selection);
      setModalOpen(false);
      setConfirmInput('');
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <section className="sneat-card rounded-xl overflow-hidden border border-red-200 dark:border-red-900/60">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-red-200/80 dark:border-red-900/50 bg-[#FEF2F2] dark:bg-red-950/25 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#DC2626]/12 dark:bg-[#EF4444]/15 text-[#DC2626] dark:text-[#EF4444] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Reset Semua Input Data Sekolah (Khusus Admin)
              </h2>
              <p className="text-xs text-[#475569] dark:text-slate-300 mt-0.5 leading-relaxed">
                Hapus permanen data yang telah diinput pada ruang kerja sekolah untuk memulai tahun
                ajaran baru atau membersihkan data uji coba. Akun login pengguna tetap aman dan tidak
                dihapus.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={applyPresetAssessmentOnly}
              className="h-9 px-3 text-xs font-semibold text-[#475569] dark:text-slate-200 bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] hover:border-[#1E3A8A] dark:hover:border-[#3B82F6] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Pilih Penilaian Saja
            </button>
            <button
              type="button"
              onClick={applyPresetAll}
              className="h-9 px-3 text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] bg-white dark:bg-[#1E293B] border border-red-200 dark:border-red-800/70 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Pilih Semua Data
            </button>
          </div>
        </div>

        {/* Category Selection Grid */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const checked = selection[cat.key];
              return (
                <label
                  key={cat.key}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
                    checked
                      ? 'bg-[#FEF2F2] dark:bg-red-950/25 border-red-300 dark:border-red-800/70'
                      : 'bg-[#F8FAFC] dark:bg-[#0B1120]/60 border-[#E2E8F0] dark:border-[#334155] hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(cat.key)}
                    className="mt-1 accent-[#DC2626] w-4 h-4 shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        <Icon className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400 shrink-0" />
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#64748B] dark:text-slate-400 shrink-0">
                        {cat.countLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-snug">
                      {cat.description}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>

          {/* Action Footer */}
          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#334155] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#475569] dark:text-slate-400">
              {totalWorkspaceRecords === 0 ? (
                <span>Ruang kerja saat ini sudah kosong (0 data tersimpan).</span>
              ) : (
                <span>
                  Terpilih{' '}
                  <strong className="font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedCategories.length}
                  </strong>{' '}
                  kategori (
                  <strong className="font-mono tabular-nums text-[#DC2626] dark:text-[#EF4444]">
                    {selectedRecordsCount} dokumen
                  </strong>{' '}
                  dari total {totalWorkspaceRecords} dokumen).
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={selectedRecordsCount === 0 || resetting}
              onClick={() => {
                setConfirmInput('');
                setModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 h-9 px-4 text-xs sm:text-sm font-semibold text-white bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {selectedCategories.length === categories.length
                  ? 'Reset Semua Input Data'
                  : 'Reset Data Terpilih'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Double-Confirmation Danger Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-data-modal-title"
        >
          <div
            className="fixed inset-0 bg-[#0B1120]/70 backdrop-blur-xs"
            onClick={() => {
              if (!resetting) setModalOpen(false);
            }}
          />
          <div className="relative z-10 w-full max-w-lg bg-white dark:bg-[#1E293B] border border-red-200 dark:border-red-900/70 rounded-xl shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#334155] flex items-start justify-between gap-3 bg-[#FEF2F2] dark:bg-red-950/35">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#DC2626] text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="reset-data-modal-title"
                    className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Konfirmasi Reset Permanen Data Sekolah
                  </h3>
                  <p className="text-xs text-[#DC2626] dark:text-[#EF4444] mt-0.5">
                    Tindakan ini tidak dapat dibatalkan setelah dijalankan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={resetting}
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-white/60 dark:hover:bg-[#334155]"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                Anda akan menghapus permanen{' '}
                <strong className="font-mono text-[#DC2626] dark:text-[#EF4444]">
                  {selectedRecordsCount} dokumen
                </strong>{' '}
                dari database sekolah pada kategori berikut:
              </p>

              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155] space-y-1.5 max-h-44 overflow-y-auto sneat-scroll">
                {selectedCategories
                  .filter((c) => c.count > 0)
                  .map((c) => (
                    <div
                      key={c.key}
                      className="flex items-center justify-between gap-2 text-xs text-[#475569] dark:text-slate-300"
                    >
                      <span className="font-medium truncate">&bull; {c.label}</span>
                      <span className="font-mono font-semibold text-[#DC2626] dark:text-[#EF4444] shrink-0">
                        {c.count} data
                      </span>
                    </div>
                  ))}
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-phrase"
                  className="block text-xs font-semibold text-[#475569] dark:text-slate-200 mb-1.5"
                >
                  Ketik{' '}
                  <span className="font-mono px-1.5 py-0.5 rounded bg-[#FEF2F2] dark:bg-red-950/60 text-[#DC2626] dark:text-[#EF4444] border border-red-200 dark:border-red-900/60">
                    {CONFIRM_PHRASE}
                  </span>{' '}
                  untuk melanjutkan:
                </label>
                <input
                  id="reset-confirm-phrase"
                  type="text"
                  autoComplete="off"
                  value={confirmInput}
                  onChange={(e) => setConfirmInput(e.target.value)}
                  placeholder={CONFIRM_PHRASE}
                  disabled={resetting}
                  className="w-full px-3.5 py-2 text-sm font-mono uppercase tracking-wider border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-white dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/30 focus:border-[#DC2626]"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0B1120]/70 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setModalOpen(false)}
                className="h-9 px-4 text-xs font-semibold text-[#475569] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#334155] rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!isConfirmPhraseValid || resetting}
                onClick={() => void handleExecuteReset()}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
                <span>{resetting ? 'Menghapus Data...' : 'Ya, Reset Permanen'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
