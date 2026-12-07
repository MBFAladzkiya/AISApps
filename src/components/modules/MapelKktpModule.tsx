import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Edit2, Plus, Printer, Save, Trash2, UserCheck, X } from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import { generatePdfReport } from '../../lib/pdfService';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  clampScore,
  type AktifPerJenjang,
  type GuruMapelInfo,
  type KktpPerJenjang,
  type Subject,
  type SubjectGroup,
} from '../../types/siakad';

const GRADE_KEYS: (keyof KktpPerJenjang)[] = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'];

const DEFAULT_KKTP: KktpPerJenjang = { k1: 75, k2: 75, k3: 75, k4: 75, k5: 75, k6: 75 };
const DEFAULT_AKTIF: AktifPerJenjang = { k1: true, k2: true, k3: true, k4: true, k5: true, k6: true };

export const MapelKktpModule: React.FC = () => {
  const {
    schoolProfile,
    rombels,
    subjects,
    students,
    assessments,
    users,
    saveSubject,
    deleteSubject,
    pushToast,
  } = useSiakad();

  const [filterGroup, setFilterGroup] = useState<SubjectGroup | 'all'>('all');
  // Local matrix draft for instant inline spreadsheet editing
  const [drafts, setDrafts] = useState<
    Record<string, { kktpPerJenjang: KktpPerJenjang; aktifPerJenjang: AktifPerJenjang; dirty: boolean }>
  >({});
  const [savingMatrix, setSavingMatrix] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<Subject | null>(null);
  const [savingModal, setSavingModal] = useState(false);
  const [showPerRombel, setShowPerRombel] = useState(false);

  const [form, setForm] = useState({
    kodeMapel: '',
    namaMapel: '',
    kelompok: 'Wajib' as SubjectGroup,
    urutan: 1,
    kktpPerJenjang: { ...DEFAULT_KKTP },
    aktifPerJenjang: { ...DEFAULT_AKTIF },
    guruMapelNama: '',
    guruMapelNbm: '',
    guruMapelPerRombel: {} as Record<string, GuruMapelInfo>,
  });

  useEffect(() => {
    setDrafts((prev) => {
      const next: typeof prev = {};
      for (const s of subjects) {
        if (prev[s.id]?.dirty) {
          next[s.id] = prev[s.id];
        } else {
          next[s.id] = {
            kktpPerJenjang: { ...s.kktpPerJenjang },
            aktifPerJenjang: { ...s.aktifPerJenjang },
            dirty: false,
          };
        }
      }
      return next;
    });
  }, [subjects]);

  const dirtyIds = Object.keys(drafts).filter((id) => drafts[id]?.dirty);

  const visibleSubjects = subjects.filter((s) =>
    filterGroup === 'all' ? true : s.kelompok === filterGroup
  );

  const handleInlineKktpChange = (subjectId: string, key: keyof KktpPerJenjang, raw: string) => {
    const num = raw === '' ? 0 : clampScore(raw);
    setDrafts((prev) => {
      const cur = prev[subjectId];
      if (!cur) return prev;
      return {
        ...prev,
        [subjectId]: {
          ...cur,
          dirty: true,
          kktpPerJenjang: { ...cur.kktpPerJenjang, [key]: num },
        },
      };
    });
  };

  const handleInlineToggleAktif = (subjectId: string, key: keyof AktifPerJenjang) => {
    setDrafts((prev) => {
      const cur = prev[subjectId];
      if (!cur) return prev;
      return {
        ...prev,
        [subjectId]: {
          ...cur,
          dirty: true,
          aktifPerJenjang: { ...cur.aktifPerJenjang, [key]: !cur.aktifPerJenjang[key] },
        },
      };
    });
  };

  const handleSaveAllMatrixChanges = async () => {
    if (dirtyIds.length === 0) return;
    setSavingMatrix(true);
    try {
      for (const id of dirtyIds) {
        const subj = subjects.find((s) => s.id === id);
        const d = drafts[id];
        if (!subj || !d) continue;
        await saveSubject(
          {
            kodeMapel: subj.kodeMapel,
            namaMapel: subj.namaMapel,
            kelompok: subj.kelompok,
            urutan: subj.urutan,
            kktpPerJenjang: d.kktpPerJenjang,
            aktifPerJenjang: d.aktifPerJenjang,
            guruMapelNama: subj.guruMapelNama || '',
            guruMapelNbm: subj.guruMapelNbm || '',
            guruMapelPerRombel: subj.guruMapelPerRombel || {},
          },
          subj.id
        );
      }
      setDrafts((prev) => {
        const cleared: typeof prev = {};
        for (const key of Object.keys(prev)) {
          cleared[key] = { ...prev[key], dirty: false };
        }
        return cleared;
      });
      pushToast('success', `Matriks KKTP (${dirtyIds.length} mata pelajaran) berhasil diperbarui.`);
    } finally {
      setSavingMatrix(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setShowPerRombel(false);
    setForm({
      kodeMapel: '',
      namaMapel: '',
      kelompok: 'Wajib',
      urutan: subjects.length + 1,
      kktpPerJenjang: { ...DEFAULT_KKTP },
      aktifPerJenjang: { ...DEFAULT_AKTIF },
      guruMapelNama: '',
      guruMapelNbm: '',
      guruMapelPerRombel: {},
    });
    setModalOpen(true);
  };

  const openEdit = (s: Subject) => {
    setEditing(s);
    const existingPerRombel = s.guruMapelPerRombel || {};
    setShowPerRombel(Object.keys(existingPerRombel).length > 0);
    setForm({
      kodeMapel: s.kodeMapel,
      namaMapel: s.namaMapel,
      kelompok: s.kelompok,
      urutan: s.urutan,
      kktpPerJenjang: { ...s.kktpPerJenjang },
      aktifPerJenjang: { ...s.aktifPerJenjang },
      guruMapelNama: s.guruMapelNama || '',
      guruMapelNbm: s.guruMapelNbm || '',
      guruMapelPerRombel: Object.fromEntries(
        Object.entries(existingPerRombel).map(([k, v]) => [k, { ...v }])
      ),
    });
    setModalOpen(true);
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.kodeMapel.trim() || !form.namaMapel.trim()) return;
    setSavingModal(true);
    try {
      await saveSubject(form, editing?.id);
      setModalOpen(false);
    } finally {
      setSavingModal(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingTarget) return;
    await deleteSubject(deletingTarget.id);
    setDeletingTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Mata Pelajaran & Matriks KKTP
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Atur Kriteria Ketercapaian Tujuan Pembelajaran (KKTP) secara dinamis untuk setiap jenjang Kelas 1–6 langsung di tabel matriks.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {dirtyIds.length > 0 && (
            <button
              type="button"
              onClick={handleSaveAllMatrixChanges}
              disabled={savingMatrix}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              {savingMatrix ? 'Menyimpan...' : `Simpan Matriks (${dirtyIds.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              generatePdfReport({
                reportType: 'matriks_kktp',
                paperSize: 'F4',
                orientation: 'landscape',
                schoolProfile,
                rombels,
                subjects,
                students,
                assessments,
              })
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Matriks (F4)
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Mapel
          </button>
        </div>
      </div>

      {/* Group Filter & Legend */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
          {(['all', 'Wajib', 'Muatan Lokal', 'Ciri Khusus'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setFilterGroup(g)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterGroup === g
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {g === 'all' ? `Semua Mapel (${subjects.length})` : g}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3">
          <span>Centang untuk mengaktifkan mapel di jenjang tersebut</span>
          <span aria-hidden="true">·</span>
          <span>Skala KKTP: 0–100</span>
        </div>
      </div>

      {/* Dynamic KKTP Matrix Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {visibleSubjects.length === 0 ? (
          <div className="p-12 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Belum ada data mata pelajaran</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Tambahkan mata pelajaran Kurikulum Merdeka (PAI, Bahasa Indonesia, Matematika, IPAS, dll.) beserta nilai KKTP per jenjang kelas.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Tambah Mata Pelajaran
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4 w-12 text-center">No</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-3 text-center">Kelas 1</th>
                  <th className="py-3 px-3 text-center">Kelas 2</th>
                  <th className="py-3 px-3 text-center">Kelas 3</th>
                  <th className="py-3 px-3 text-center">Kelas 4</th>
                  <th className="py-3 px-3 text-center">Kelas 5</th>
                  <th className="py-3 px-3 text-center">Kelas 6</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {visibleSubjects.map((s) => {
                  const rowDraft = drafts[s.id] || {
                    kktpPerJenjang: s.kktpPerJenjang,
                    aktifPerJenjang: s.aktifPerJenjang,
                    dirty: false,
                  };
                  return (
                    <tr
                      key={s.id}
                      className={`transition-colors ${
                        rowDraft.dirty ? 'bg-amber-50/40' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <td className="py-3 px-4 text-center font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {s.urutan}
                      </td>
                      <td className="py-3 px-4 min-w-[240px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{s.namaMapel}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-slate-700 dark:text-slate-300">{s.kodeMapel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{s.kelompok}</span>
                          {rowDraft.dirty && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 dark:text-amber-400 font-medium">Belum disimpan</span>
                            </>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
                          <UserCheck className="w-3 h-3 text-navy-700 dark:text-navy-300 shrink-0" />
                          {s.guruMapelNama ? (
                            <span className="text-slate-700 dark:text-slate-300 font-medium">
                              {s.guruMapelNama}
                              {s.guruMapelNbm ? (
                                <span className="font-mono text-slate-500 dark:text-slate-400 ml-1">
                                  (NBM. {s.guruMapelNbm})
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="italic text-slate-400 dark:text-slate-500">
                              Guru mapel belum diatur
                            </span>
                          )}
                          {s.guruMapelPerRombel && Object.keys(s.guruMapelPerRombel).length > 0 && (
                            <span className="text-navy-700 dark:text-navy-300 font-medium">
                              · +{Object.keys(s.guruMapelPerRombel).length} rombel khusus
                            </span>
                          )}
                        </div>
                      </td>

                      {GRADE_KEYS.map((gKey) => {
                        const isActive = rowDraft.aktifPerJenjang[gKey];
                        const val = rowDraft.kktpPerJenjang[gKey];
                        return (
                          <td key={gKey} className="py-2.5 px-2 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={isActive}
                                onChange={() => handleInlineToggleAktif(s.id, gKey)}
                                title={`Aktifkan ${s.kodeMapel} di Kelas ${gKey.slice(1)}`}
                                className="w-3.5 h-3.5 rounded accent-navy-800 dark:accent-navy-400 cursor-pointer"
                              />
                              <input
                                type="number"
                                min={0}
                                max={100}
                                disabled={!isActive}
                                value={isActive ? val : ''}
                                placeholder="—"
                                onChange={(e) => handleInlineKktpChange(s.id, gKey, e.target.value)}
                                className={`w-14 px-2 py-1 text-center text-sm font-mono tabular-nums border rounded-md transition-colors ${
                                  isActive
                                    ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400'
                                    : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                                }`}
                              />
                            </div>
                          </td>
                        );
                      })}

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-navy-800 dark:hover:text-navy-300 hover:bg-navy-50 dark:hover:bg-navy-900/40 rounded-md mr-1"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTarget(s)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Mapel */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? `Ubah Mapel: ${editing.namaMapel}` : 'Tambah Mata Pelajaran Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Kode Mapel <span className="text-red-600 dark:text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={form.kodeMapel}
                    onChange={(e) => setForm({ ...form, kodeMapel: e.target.value.toUpperCase() })}
                    placeholder="MTK"
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
                <div className="sm:col-span-9">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Nama Mata Pelajaran <span className="text-red-600 dark:text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.namaMapel}
                    onChange={(e) => setForm({ ...form, namaMapel: e.target.value })}
                    placeholder="Matematika"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
                <div className="sm:col-span-8">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Kelompok Mapel</label>
                  <select
                    value={form.kelompok}
                    onChange={(e) => setForm({ ...form, kelompok: e.target.value as SubjectGroup })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                  >
                    <option value="Wajib">Wajib (Kurikulum Merdeka)</option>
                    <option value="Muatan Lokal">Muatan Lokal</option>
                    <option value="Ciri Khusus">Ciri Khusus (ISMUBA / Tahfidz)</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nomor Urut</label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={form.urutan}
                    onChange={(e) => setForm({ ...form, urutan: Number(e.target.value) || 1 })}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              {/* Guru Mata Pelajaran (Penandatangan Laporan) */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
                      Guru Mata Pelajaran Utama (Penandatangan Laporan)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Nama &amp; NBM ini otomatis menjadi penandatangan seluruh laporan penilaian mata pelajaran ini.
                    </p>
                  </div>
                  {users.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const found = users.find((u) => u.uid === e.target.value);
                        if (found) {
                          setForm({
                            ...form,
                            guruMapelNama: found.displayName || '',
                            guruMapelNbm: found.nbm || '',
                          });
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      <option value="">Pilih dari akun guru...</option>
                      {users.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} {u.nbm ? `(${u.nbm})` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-7">
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Nama Guru Mapel
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={form.guruMapelNama}
                      onChange={(e) => setForm({ ...form, guruMapelNama: e.target.value })}
                      placeholder="Contoh: Fajar Nugroho, S.Pd.Gr."
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      NBM / NIP
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={form.guruMapelNbm}
                      onChange={(e) => setForm({ ...form, guruMapelNbm: e.target.value })}
                      placeholder="Contoh: 1.175.609"
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                    />
                  </div>
                </div>

                {rombels.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
                    <button
                      type="button"
                      onClick={() => setShowPerRombel((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 dark:text-navy-300 hover:underline"
                    >
                      {showPerRombel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      Atur Guru Mapel Berbeda per Rombel (Opsional)
                    </button>
                    {showPerRombel && (
                      <div className="mt-3 space-y-2 max-h-44 overflow-y-auto pr-1">
                        {rombels.map((r) => {
                          const assigned = form.guruMapelPerRombel[r.id] || { nama: '', nbm: '' };
                          return (
                            <div
                              key={r.id}
                              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800"
                            >
                              <div className="sm:col-span-3 text-xs font-semibold text-slate-800 dark:text-slate-200">
                                {r.namaRombel} <span className="text-slate-400 font-normal">(Kls {r.tingkat})</span>
                              </div>
                              <div className="sm:col-span-5">
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={assigned.nama}
                                  onChange={(e) => {
                                    const nextNama = e.target.value;
                                    const nextMap = { ...form.guruMapelPerRombel };
                                    if (!nextNama.trim() && !assigned.nbm.trim()) {
                                      delete nextMap[r.id];
                                    } else {
                                      nextMap[r.id] = { nama: nextNama, nbm: assigned.nbm };
                                    }
                                    setForm({ ...form, guruMapelPerRombel: nextMap });
                                  }}
                                  placeholder={form.guruMapelNama || 'Ikuti guru mapel utama'}
                                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                                />
                              </div>
                              <div className="sm:col-span-4">
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={assigned.nbm}
                                  onChange={(e) => {
                                    const nextNbm = e.target.value;
                                    const nextMap = { ...form.guruMapelPerRombel };
                                    if (!assigned.nama.trim() && !nextNbm.trim()) {
                                      delete nextMap[r.id];
                                    } else {
                                      nextMap[r.id] = { nama: assigned.nama, nbm: nextNbm };
                                    }
                                    setForm({ ...form, guruMapelPerRombel: nextMap });
                                  }}
                                  placeholder={form.guruMapelNbm || 'NBM'}
                                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
                  Konfigurasi KKTP Dinamis per Jenjang Kelas (1–6)
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {GRADE_KEYS.map((gKey, idx) => (
                    <div key={gKey} className="border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50/80 dark:bg-slate-800/60">
                      <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 cursor-pointer">
                        <span>Kls {idx + 1}</span>
                        <input
                          type="checkbox"
                          checked={form.aktifPerJenjang[gKey]}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              aktifPerJenjang: {
                                ...form.aktifPerJenjang,
                                [gKey]: e.target.checked,
                              },
                            })
                          }
                          className="accent-navy-800 dark:accent-navy-400"
                        />
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={!form.aktifPerJenjang[gKey]}
                        value={form.kktpPerJenjang[gKey]}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            kktpPerJenjang: {
                              ...form.kktpPerJenjang,
                              [gKey]: clampScore(e.target.value),
                            },
                          })
                        }
                        className="w-full px-2 py-1 text-center text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-400 dark:disabled:text-slate-500"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingModal}
                  className="px-4 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-60"
                >
                  {savingModal ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Mapel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title={`Hapus Mata Pelajaran "${deletingTarget?.namaMapel}"?`}
        description="Mata pelajaran beserta pengaturan KKTP-nya akan dihapus dari daftar master mapel."
        confirmLabel="Hapus Mapel"
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeletingTarget(null)}
      />
    </div>
  );
};
