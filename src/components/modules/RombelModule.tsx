import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Printer, Search, Trash2, Users, X } from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import { generatePdfReport } from '../../lib/pdfService';
import { ConfirmDialog } from '../ConfirmDialog';
import { getFaseByTingkat, type Rombel, type SemesterType } from '../../types/siakad';

const EMPTY_FORM = {
  namaRombel: '',
  tingkat: 1,
  waliKelasNama: '',
  waliKelasNbm: '',
  waliKelasUid: '',
  kapasitas: 28,
  ruang: '',
  tahunPelajaran: '2026/2027',
  semester: 'Gasal' as SemesterType,
};

export const RombelModule: React.FC = () => {
  const {
    schoolProfile,
    rombels,
    subjects,
    students,
    assessments,
    saveRombel,
    deleteRombel,
  } = useSiakad();

  const [search, setSearch] = useState('');
  const [filterTingkat, setFilterTingkat] = useState<number | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Rombel | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<Rombel | null>(null);

  const filteredRombels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rombels.filter((r) => {
      if (filterTingkat !== 'all' && r.tingkat !== filterTingkat) return false;
      if (!q) return true;
      return (
        r.namaRombel.toLowerCase().includes(q) ||
        r.waliKelasNama.toLowerCase().includes(q) ||
        r.ruang.toLowerCase().includes(q)
      );
    });
  }, [rombels, search, filterTingkat]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      tahunPelajaran: schoolProfile?.tahunPelajaran || '2026/2027',
      semester: schoolProfile?.semester || 'Gasal',
    });
    setModalOpen(true);
  };

  const openEdit = (r: Rombel) => {
    setEditing(r);
    setForm({
      namaRombel: r.namaRombel,
      tingkat: r.tingkat,
      waliKelasNama: r.waliKelasNama,
      waliKelasNbm: r.waliKelasNbm,
      waliKelasUid: r.waliKelasUid || '',
      kapasitas: r.kapasitas,
      ruang: r.ruang || '',
      tahunPelajaran: r.tahunPelajaran,
      semester: r.semester,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.namaRombel.trim()) return;
    setSaving(true);
    try {
      await saveRombel(
        {
          ...form,
          fase: getFaseByTingkat(form.tingkat),
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingTarget) return;
    await deleteRombel(deletingTarget.id);
    setDeletingTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Manajemen Kelas & Rombel
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Kelola rombongan belajar (mis. 1 Ismail, 2 Isa), pemetaan Fase Kurikulum Merdeka (A/B/C), ruang belajar, dan penugasan Wali Kelas.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              generatePdfReport({
                reportType: 'daftar_rombel',
                paperSize: 'F4',
                orientation: 'portrait',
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
            Cetak PDF (F4)
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Rombel
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setFilterTingkat('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filterTingkat === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Semua ({rombels.length})
          </button>
          {[1, 2, 3, 4, 5, 6].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterTingkat(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterTingkat === t
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Kelas {t}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari rombel atau wali kelas..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
          />
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredRombels.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Belum ada data rombongan belajar</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Tambahkan kelas dan rombel pertama Anda (contoh: 1 Ismail, 2 Isa) beserta Wali Kelasnya.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Tambah Rombel Pertama
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Nama Rombel</th>
                  <th className="py-3 px-4">Jenjang / Fase</th>
                  <th className="py-3 px-4">Wali Kelas</th>
                  <th className="py-3 px-4">Ruang</th>
                  <th className="py-3 px-4 text-right">Siswa (L / P)</th>
                  <th className="py-3 px-4 text-right">Terisi / Kap.</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredRombels.map((r) => {
                  const members = students.filter((s) => s.rombelId === r.id && s.statusSiswa === 'Aktif');
                  const lCount = members.filter((s) => s.jenisKelamin === 'L').length;
                  const pCount = members.filter((s) => s.jenisKelamin === 'P').length;
                  const ratio = r.kapasitas > 0 ? Math.min(100, Math.round((members.length / r.kapasitas) * 100)) : 0;

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{r.namaRombel}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {r.tahunPelajaran} · {r.semester}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                        <span>Kelas {r.tingkat}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-medium text-navy-700 dark:text-navy-300">Fase {r.fase}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{r.waliKelasNama || '—'}</div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          NBM: {r.waliKelasNbm || '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-mono text-xs">{r.ruang || '—'}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {lCount} / {pCount}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                          {members.length} / {r.kapasitas}
                        </div>
                        <div className="w-24 ml-auto h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1">
                          <div
                            className={`h-full rounded-full ${
                              ratio >= 95 ? 'bg-amber-500' : 'bg-navy-700 dark:bg-navy-500'
                            }`}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-navy-800 dark:hover:text-navy-300 hover:bg-navy-50 dark:hover:bg-navy-900/40 rounded-md transition-colors mr-1"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTarget(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md transition-colors"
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

      {/* Modal Tambah / Edit Rombel */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? `Ubah Rombel: ${editing.namaRombel}` : 'Tambah Rombongan Belajar Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Nama Rombel <span className="text-red-600 dark:text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.namaRombel}
                    onChange={(e) => setForm({ ...form, namaRombel: e.target.value })}
                    placeholder="Contoh: 1 Ismail"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Jenjang Kelas (Otomatis Fase {getFaseByTingkat(form.tingkat)})
                  </label>
                  <select
                    value={form.tingkat}
                    onChange={(e) => setForm({ ...form, tingkat: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  >
                    {[1, 2, 3, 4, 5, 6].map((t) => (
                      <option key={t} value={t}>
                        Kelas {t} (Fase {getFaseByTingkat(t)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nama Wali Kelas</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.waliKelasNama}
                    onChange={(e) => setForm({ ...form, waliKelasNama: e.target.value })}
                    placeholder="Nurul Hidayah, S.Pd."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">NBM Wali Kelas</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.waliKelasNbm}
                    onChange={(e) => setForm({ ...form, waliKelasNbm: e.target.value })}
                    placeholder="1.210.445"
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Ruang Belajar</label>
                  <input
                    type="text"
                    maxLength={50}
                    value={form.ruang}
                    onChange={(e) => setForm({ ...form, ruang: e.target.value })}
                    placeholder="R.101"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Kapasitas Siswa</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={form.kapasitas}
                    onChange={(e) => setForm({ ...form, kapasitas: Number(e.target.value) || 28 })}
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Semester</label>
                  <select
                    value={form.semester}
                    onChange={(e) => setForm({ ...form, semester: e.target.value as SemesterType })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
                  >
                    <option value="Gasal">Gasal</option>
                    <option value="Genap">Genap</option>
                  </select>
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
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Rombel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title={`Hapus Rombel "${deletingTarget?.namaRombel}"?`}
        description="Rombongan belajar ini akan dihapus dari daftar master kelas. Data peserta didik tetap tersimpan, namun penempatan rombelnya perlu diperbarui."
        confirmLabel="Hapus Rombel"
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeletingTarget(null)}
      />
    </div>
  );
};
