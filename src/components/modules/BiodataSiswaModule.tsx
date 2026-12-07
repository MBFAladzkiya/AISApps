import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  Filter,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import {
  downloadStudentTemplateXlsx,
  exportStudentsExcel,
  parseStudentsExcel,
  type ParsedStudentRow,
} from '../../lib/excelService';
import { generatePdfReport } from '../../lib/pdfService';
import { canWriteDomain } from '../../lib/rolePermissions';
import { ConfirmDialog } from '../ConfirmDialog';
import type { GenderType, Student, StudentStatus } from '../../types/siakad';

const EMPTY_STUDENT = {
  nis: '',
  nisn: '',
  namaLengkap: '',
  jenisKelamin: 'L' as GenderType,
  tempatLahir: '',
  tanggalLahir: '',
  agama: 'Islam',
  pendidikanSebelumnya: '',
  alamatSiswa: '',
  rombelId: '',
  rombelNama: '',
  tingkat: 1,
  namaAyah: '',
  pekerjaanAyah: '',
  namaIbu: '',
  pekerjaanIbu: '',
  alamatOrtu: '',
  namaWali: '',
  pekerjaanWali: '',
  alamatWali: '',
  noTelp: '',
  statusSiswa: 'Aktif' as StudentStatus,
};

export const BiodataSiswaModule: React.FC = () => {
  const {
    effectiveRole,
    schoolProfile,
    rombels,
    subjects,
    students,
    assessments,
    saveStudent,
    deleteStudent,
    bulkDeleteStudents,
    bulkImportStudents,
    pushToast,
  } = useSiakad();

  const canManageStudents = canWriteDomain(effectiveRole, 'student');

  const [search, setSearch] = useState('');
  const [filterRombel, setFilterRombel] = useState<string>('all');
  const [filterGender, setFilterGender] = useState<'all' | GenderType>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | StudentStatus>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [formTab, setFormTab] = useState<'identitas' | 'ortu' | 'wali'>('identitas');
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState(EMPTY_STUDENT);
  const [saving, setSaving] = useState(false);

  const [detailTarget, setDetailTarget] = useState<Student | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<Student | null>(null);

  // Filtered bulk-delete modal state
  const [filteredDeleteOpen, setFilteredDeleteOpen] = useState(false);
  const [filteredDeleteChecked, setFilteredDeleteChecked] = useState(false);
  const [filteredDeletePhrase, setFilteredDeletePhrase] = useState('');
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Excel import preview modal state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<{
    fileName: string;
    validRows: ParsedStudentRow[];
    errors: { rowNumber: number; message: string }[];
  } | null>(null);
  const [importing, setImporting] = useState(false);

  const unassignedCount = useMemo(
    () => students.filter((s) => !s.rombelId).length,
    [students]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (filterRombel === '__unassigned__') {
        if (s.rombelId) return false;
      } else if (filterRombel !== 'all' && s.rombelId !== filterRombel) {
        return false;
      }
      if (filterGender !== 'all' && s.jenisKelamin !== filterGender) return false;
      if (filterStatus !== 'all' && s.statusSiswa !== filterStatus) return false;
      if (!q) return true;
      return (
        s.namaLengkap.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.namaAyah.toLowerCase().includes(q) ||
        s.namaIbu.toLowerCase().includes(q)
      );
    });
  }, [students, search, filterRombel, filterGender, filterStatus]);

  const hasActiveFilter =
    filterRombel !== 'all' ||
    filterGender !== 'all' ||
    filterStatus !== 'all' ||
    search.trim().length > 0;

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (filterRombel === '__unassigned__') {
      parts.push('Rombel: Belum ditempatkan');
    } else if (filterRombel !== 'all') {
      const r = rombels.find((item) => item.id === filterRombel);
      parts.push(`Rombel: ${r ? `${r.namaRombel} (Kelas ${r.tingkat})` : filterRombel}`);
    }
    if (filterGender !== 'all') {
      parts.push(`JK: ${filterGender === 'L' ? 'Laki-laki' : 'Perempuan'}`);
    }
    if (filterStatus !== 'all') {
      parts.push(`Status: ${filterStatus}`);
    }
    if (search.trim()) {
      parts.push(`Kata kunci: "${search.trim()}"`);
    }
    return parts;
  }, [filterRombel, filterGender, filterStatus, search, rombels]);

  const resetAllFilters = () => {
    setFilterRombel('all');
    setFilterGender('all');
    setFilterStatus('all');
    setSearch('');
  };

  const openFilteredDeleteModal = () => {
    if (filteredStudents.length === 0) return;
    setFilteredDeleteChecked(false);
    setFilteredDeletePhrase('');
    setFilteredDeleteOpen(true);
  };

  const handleConfirmFilteredDelete = async () => {
    if (filteredStudents.length === 0) return;
    setBulkDeleting(true);
    try {
      const targetIds = filteredStudents.map((s) => s.id);
      const deleted = await bulkDeleteStudents(targetIds);
      if (deleted > 0) {
        setFilteredDeleteOpen(false);
        setFilteredDeleteChecked(false);
        setFilteredDeletePhrase('');
        if (detailTarget && targetIds.includes(detailTarget.id)) {
          setDetailTarget(null);
        }
      }
    } finally {
      setBulkDeleting(false);
    }
  };

  const openCreate = () => {
    const defaultRombel = rombels.find((r) => r.id === filterRombel) || rombels[0];
    setEditing(null);
    setFormTab('identitas');
    setForm({
      ...EMPTY_STUDENT,
      rombelId: defaultRombel?.id || '',
      rombelNama: defaultRombel?.namaRombel || '',
      tingkat: defaultRombel?.tingkat || 1,
    });
    setModalOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    setFormTab('identitas');
    setForm({
      nis: s.nis,
      nisn: s.nisn,
      namaLengkap: s.namaLengkap,
      jenisKelamin: s.jenisKelamin,
      tempatLahir: s.tempatLahir,
      tanggalLahir: s.tanggalLahir,
      agama: s.agama,
      pendidikanSebelumnya: s.pendidikanSebelumnya,
      alamatSiswa: s.alamatSiswa,
      rombelId: s.rombelId,
      rombelNama: s.rombelNama,
      tingkat: s.tingkat,
      namaAyah: s.namaAyah,
      pekerjaanAyah: s.pekerjaanAyah,
      namaIbu: s.namaIbu,
      pekerjaanIbu: s.pekerjaanIbu,
      alamatOrtu: s.alamatOrtu,
      namaWali: s.namaWali,
      pekerjaanWali: s.pekerjaanWali,
      alamatWali: s.alamatWali,
      noTelp: s.noTelp,
      statusSiswa: s.statusSiswa,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.namaLengkap.trim()) return;
    setSaving(true);
    try {
      await saveStudent(form, editing?.id);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseStudentsExcel(file);
      setImportPreview({
        fileName: file.name,
        validRows: parsed.validRows,
        errors: parsed.errors,
      });
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Gagal membaca berkas Excel (.xlsx).'
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.validRows.length === 0) return;
    setImporting(true);
    try {
      await bulkImportStudents(importPreview.validRows);
      setImportPreview(null);
    } finally {
      setImporting(false);
    }
  };

  const selectedRombelObj = rombels.find((r) => r.id === filterRombel);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Biodata Peserta Didik
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Buku induk biodata siswa lengkap (NIS, NISN, TTL, Pendidikan Sebelumnya, Data Orang Tua/Wali, Kontak) dilengkapi Import & Export Excel (.xlsx).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => downloadStudentTemplateXlsx()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
            Template .xlsx
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-800 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Excel
          </button>

          <button
            type="button"
            onClick={() =>
              exportStudentsExcel(
                filteredStudents,
                selectedRombelObj
                  ? selectedRombelObj.namaRombel
                  : filterRombel === '__unassigned__'
                  ? 'Belum_Ditempatkan'
                  : 'Semua_Rombel'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>

          <button
            type="button"
            onClick={() =>
              generatePdfReport({
                reportType: 'biodata_siswa',
                paperSize: 'F4',
                orientation: 'landscape',
                schoolProfile,
                rombels,
                subjects,
                students: filteredStudents,
                assessments,
                selectedRombelId:
                  filterRombel === 'all' || filterRombel === '__unassigned__'
                    ? undefined
                    : filterRombel,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF (F4)
          </button>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Siswa
          </button>
        </div>
      </div>

      {/* Filters & Hapus Terfilter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <select
              value={filterRombel}
              onChange={(e) => setFilterRombel(e.target.value)}
              aria-label="Filter Rombel"
              className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              <option value="all">Semua Rombel ({students.length} Siswa)</option>
              {unassignedCount > 0 && (
                <option value="__unassigned__">
                  Belum ditempatkan ({unassignedCount} Siswa)
                </option>
              )}
              {rombels.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.namaRombel} — Kelas {r.tingkat}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | StudentStatus)}
              aria-label="Filter Status Siswa"
              className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              <option value="all">Semua Status</option>
              <option value="Aktif">Status: Aktif</option>
              <option value="Mutasi">Status: Mutasi</option>
              <option value="Lulus">Status: Lulus</option>
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {([
                { key: 'all', label: 'Semua' },
                { key: 'L', label: 'Laki-laki' },
                { key: 'P', label: 'Perempuan' },
              ] as const).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilterGender(item.key)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filterGender === item.key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full xl:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Nama, NIS, NISN, Orang Tua..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            />
          </div>
        </div>

        {/* Active Filter Summary + Hapus Terfilter Action */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 tabular-nums">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              Menampilkan <strong className="font-semibold">{filteredStudents.length}</strong> dari{' '}
              <strong className="font-semibold">{students.length}</strong> peserta didik
            </span>

            {activeFilterSummary.map((label) => (
              <span
                key={label}
                className="inline-flex items-center px-2 py-0.5 rounded-md bg-navy-50 dark:bg-navy-900/40 text-navy-800 dark:text-navy-200 border border-navy-200/70 dark:border-navy-800 font-medium"
              >
                {label}
              </span>
            ))}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Filter
              </button>
            )}
          </div>

          {canManageStudents && filteredStudents.length > 0 && (
            <button
              type="button"
              onClick={openFilteredDeleteModal}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {hasActiveFilter
                ? `Hapus Terfilter (${filteredStudents.length})`
                : `Hapus Semua Ditampilkan (${filteredStudents.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <UserRound className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Belum ada data peserta didik</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Tambahkan biodata peserta didik secara manual atau unggah berkas Excel (.xlsx) menggunakan template resmi.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-800 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg"
              >
                <Upload className="w-4 h-4" />
                Import Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg"
              >
                <Plus className="w-4 h-4" />
                Tambah Siswa
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">NIS / NISN</th>
                  <th className="py-3 px-4">Nama Peserta Didik</th>
                  <th className="py-3 px-4">Rombel</th>
                  <th className="py-3 px-4">TTL & Agama</th>
                  <th className="py-3 px-4">Orang Tua / Wali</th>
                  <th className="py-3 px-4">No. Telp</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">
                      <div className="text-slate-900 dark:text-slate-100 font-medium">{s.nis || '—'}</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">{s.nisn || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{s.namaLengkap}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {s.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>{s.statusSiswa}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{s.rombelNama || 'Belum ditempatkan'}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Kelas {s.tingkat}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                      <div>
                        {s.tempatLahir || '—'}, <span className="font-mono tabular-nums">{s.tanggalLahir || '—'}</span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">{s.agama || 'Islam'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{s.namaAyah || '—'}</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">Ibu: {s.namaIbu || '—'}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {s.noTelp || '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(s)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md mr-1"
                        title="Lihat Detail Biodata"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-navy-800 dark:hover:text-navy-300 hover:bg-navy-50 dark:hover:bg-navy-900/40 rounded-md mr-1"
                        title="Ubah Biodata"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTarget(s)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md"
                        title="Hapus Siswa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Biodata Siswa */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? `Ubah Biodata: ${editing.namaLengkap}` : 'Tambah Biodata Peserta Didik'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-4 text-sm shrink-0">
              {([
                { key: 'identitas', label: '1. Identitas Peserta Didik' },
                { key: 'ortu', label: '2. Data Ayah & Ibu' },
                { key: 'wali', label: '3. Data Wali & Kontak' },
              ] as const).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFormTab(t.key)}
                  className={`pb-3 font-medium border-b-2 transition-colors whitespace-nowrap ${
                    formTab === t.key
                      ? 'border-navy-800 dark:border-navy-400 text-navy-800 dark:text-navy-300'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 flex flex-col">
              <div className="p-6 space-y-4 flex-1">
                {formTab === 'identitas' && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">NIS</label>
                      <input
                        type="text"
                        maxLength={30}
                        value={form.nis}
                        onChange={(e) => setForm({ ...form, nis: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">NISN</label>
                      <input
                        type="text"
                        maxLength={20}
                        value={form.nisn}
                        onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-8">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Nama Lengkap <span className="text-red-600 dark:text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={form.namaLengkap}
                        onChange={(e) => setForm({ ...form, namaLengkap: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Jenis Kelamin</label>
                      <select
                        value={form.jenisKelamin}
                        onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value as GenderType })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                      >
                        <option value="L">Laki-laki (L)</option>
                        <option value="P">Perempuan (P)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Tempat Lahir</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={form.tempatLahir}
                        onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-6">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Tanggal Lahir</label>
                      <input
                        type="date"
                        value={form.tanggalLahir}
                        onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Agama</label>
                      <select
                        value={form.agama}
                        onChange={(e) => setForm({ ...form, agama: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                      >
                        {['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'].map((ag) => (
                          <option key={ag} value={ag}>{ag}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-8">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Pendidikan Sebelumnya (TK/RA/PAUD)</label>
                      <input
                        type="text"
                        maxLength={120}
                        value={form.pendidikanSebelumnya}
                        onChange={(e) => setForm({ ...form, pendidikanSebelumnya: e.target.value })}
                        placeholder="Contoh: TK ABA Wedomartani"
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Rombongan Belajar</label>
                      <select
                        value={form.rombelId}
                        onChange={(e) => {
                          const r = rombels.find((x) => x.id === e.target.value);
                          setForm({
                            ...form,
                            rombelId: r?.id || '',
                            rombelNama: r?.namaRombel || '',
                            tingkat: r?.tingkat || form.tingkat,
                          });
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                      >
                        <option value="">— Belum ditempatkan —</option>
                        {rombels.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.namaRombel} (Kelas {r.tingkat} / Fase {r.fase})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Status Peserta Didik</label>
                      <select
                        value={form.statusSiswa}
                        onChange={(e) => setForm({ ...form, statusSiswa: e.target.value as StudentStatus })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                      >
                        <option value="Aktif">Aktif</option>
                        <option value="Mutasi">Mutasi</option>
                        <option value="Lulus">Lulus</option>
                      </select>
                    </div>
                    <div className="sm:col-span-12">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alamat Lengkap Peserta Didik</label>
                      <textarea
                        rows={2}
                        maxLength={250}
                        value={form.alamatSiswa}
                        onChange={(e) => setForm({ ...form, alamatSiswa: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>
                )}

                {formTab === 'ortu' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nama Ayah</label>
                      <input
                        type="text"
                        maxLength={120}
                        value={form.namaAyah}
                        onChange={(e) => setForm({ ...form, namaAyah: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Pekerjaan Ayah</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={form.pekerjaanAyah}
                        onChange={(e) => setForm({ ...form, pekerjaanAyah: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nama Ibu</label>
                      <input
                        type="text"
                        maxLength={120}
                        value={form.namaIbu}
                        onChange={(e) => setForm({ ...form, namaIbu: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Pekerjaan Ibu</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={form.pekerjaanIbu}
                        onChange={(e) => setForm({ ...form, pekerjaanIbu: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alamat Orang Tua</label>
                      <textarea
                        rows={2}
                        maxLength={250}
                        value={form.alamatOrtu}
                        onChange={(e) => setForm({ ...form, alamatOrtu: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>
                )}

                {formTab === 'wali' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nama Wali (Opsional)</label>
                      <input
                        type="text"
                        maxLength={120}
                        value={form.namaWali}
                        onChange={(e) => setForm({ ...form, namaWali: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Pekerjaan Wali</label>
                      <input
                        type="text"
                        maxLength={80}
                        value={form.pekerjaanWali}
                        onChange={(e) => setForm({ ...form, pekerjaanWali: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alamat Wali</label>
                      <textarea
                        rows={2}
                        maxLength={250}
                        value={form.alamatWali}
                        onChange={(e) => setForm({ ...form, alamatWali: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Nomor Telepon / WhatsApp Aktif</label>
                      <input
                        type="text"
                        maxLength={30}
                        value={form.noTelp}
                        onChange={(e) => setForm({ ...form, noTelp: e.target.value })}
                        placeholder="081234567890"
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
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
                  className="px-5 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Peserta Didik'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Biodata Modal */}
      {detailTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{detailTarget.namaLengkap}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                  NIS: {detailTarget.nis || '—'} · NISN: {detailTarget.nisn || '—'} · {detailTarget.rombelNama || `Kelas ${detailTarget.tingkat}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-5 text-sm">
              <div className="grid grid-cols-2 gap-y-3 gap-x-6">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Jenis Kelamin</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Tempat, Tanggal Lahir</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.tempatLahir || '—'}, {detailTarget.tanggalLahir || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Agama</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.agama || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Pendidikan Sebelumnya</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.pendidikanSebelumnya || '—'}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Alamat Peserta Didik</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.alamatSiswa || '—'}</span>
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 grid grid-cols-2 gap-y-3 gap-x-6">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Nama Ayah / Pekerjaan</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.namaAyah || '—'} ({detailTarget.pekerjaanAyah || '—'})</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Nama Ibu / Pekerjaan</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.namaIbu || '—'} ({detailTarget.pekerjaanIbu || '—'})</span>
                </div>
                <div className="col-span-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Alamat Orang Tua</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.alamatOrtu || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">Nama Wali / Pekerjaan</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{detailTarget.namaWali || '—'} {detailTarget.pekerjaanWali ? `(${detailTarget.pekerjaanWali})` : ''}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">No. Telepon / WhatsApp</span>
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{detailTarget.noTelp || '—'}</span>
                </div>
              </div>
            </div>
            <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = detailTarget;
                  setDetailTarget(null);
                  openEdit(target);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg"
              >
                Ubah Biodata
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Excel Preview Modal */}
      {importPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Pratinjau Import Excel: {importPreview.fileName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {importPreview.validRows.length} baris valid siap diimpor · {importPreview.errors.length} baris dilewati
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {importPreview.errors.length > 0 && (
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <p className="font-semibold">Catatan Validasi Baris:</p>
                  {importPreview.errors.slice(0, 5).map((e, i) => (
                    <p key={i}>Baris {e.rowNumber}: {e.message}</p>
                  ))}
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold">
                      <th className="py-2 px-3">NIS</th>
                      <th className="py-2 px-3">NISN</th>
                      <th className="py-2 px-3">Nama Lengkap</th>
                      <th className="py-2 px-3">JK</th>
                      <th className="py-2 px-3">Rombel</th>
                      <th className="py-2 px-3">Orang Tua</th>
                      <th className="py-2 px-3">No. Telp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {importPreview.validRows.slice(0, 50).map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="py-2 px-3 font-mono">{r.nis || '—'}</td>
                        <td className="py-2 px-3 font-mono">{r.nisn || '—'}</td>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">{r.namaLengkap}</td>
                        <td className="py-2 px-3">{r.jenisKelamin}</td>
                        <td className="py-2 px-3">{r.rombelNama || `Kls ${r.tingkat}`}</td>
                        <td className="py-2 px-3">{r.namaAyah || '—'} / {r.namaIbu || '—'}</td>
                        <td className="py-2 px-3 font-mono">{r.noTelp || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {importPreview.validRows.length > 50 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Menampilkan 50 baris pertama dari total {importPreview.validRows.length} baris valid.
                </p>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                disabled={importing}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importing || importPreview.validRows.length === 0}
                className="px-5 py-2 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-60"
              >
                {importing
                  ? 'Mengimpor ke Database...'
                  : `Impor ${importPreview.validRows.length} Peserta Didik`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title={`Hapus Peserta Didik "${deletingTarget?.namaLengkap}"?`}
        description="Biodata siswa ini akan dihapus permanen dari database sekolah."
        confirmLabel="Hapus Siswa"
        variant="danger"
        onConfirm={async () => {
          if (!deletingTarget) return;
          await deleteStudent(deletingTarget.id);
          setDeletingTarget(null);
        }}
        onCancel={() => setDeletingTarget(null)}
      />

      {/* Modal Konfirmasi Hapus Terfilter */}
      {filteredDeleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="filtered-delete-title"
        >
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="filtered-delete-title"
                    className="text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {hasActiveFilter
                      ? `Hapus ${filteredStudents.length} Biodata Siswa Terfilter?`
                      : `Hapus Seluruh ${filteredStudents.length} Biodata Siswa?`}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Data biodata siswa yang cocok dengan filter aktif akan dihapus permanen dari database sekolah dan tidak dapat dikembalikan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => setFilteredDeleteOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md disabled:opacity-50"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Kriteria Filter Aktif */}
              {hasActiveFilter ? (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Kriteria Filter yang Diterapkan:
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeFilterSummary.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200">
                  <p className="font-semibold">Perhatian: Tidak ada filter aktif</p>
                  <p className="mt-0.5">
                    Seluruh <strong>{filteredStudents.length}</strong> data biodata peserta didik di semua rombel akan dihapus. Pilih filter Rombel, Status, Jenis Kelamin, atau Pencarian terlebih dahulu jika hanya ingin menghapus sebagian siswa.
                  </p>
                </div>
              )}

              {/* Pratinjau Daftar Siswa */}
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Pratinjau Peserta Didik yang Akan Dihapus ({filteredStudents.length} Siswa):
                </p>
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden max-h-48 overflow-y-auto sneat-scroll">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold">
                        <th className="py-1.5 px-3">Nama Peserta Didik</th>
                        <th className="py-1.5 px-3">NIS / NISN</th>
                        <th className="py-1.5 px-3">Rombel</th>
                        <th className="py-1.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredStudents.slice(0, 12).map((st) => (
                        <tr key={st.id}>
                          <td className="py-1.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                            {st.namaLengkap}
                          </td>
                          <td className="py-1.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {st.nis || st.nisn || '—'}
                          </td>
                          <td className="py-1.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {st.rombelNama || 'Belum ditempatkan'}
                          </td>
                          <td className="py-1.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {st.statusSiswa}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filteredStudents.length > 12 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                    ...dan {filteredStudents.length - 12} peserta didik lainnya yang cocok dengan filter ini.
                  </p>
                )}
              </div>

              {/* Konfirmasi Keamanan */}
              {hasActiveFilter ? (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50/70 dark:bg-red-950/30 border border-red-200/80 dark:border-red-900/60 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filteredDeleteChecked}
                    onChange={(e) => setFilteredDeleteChecked(e.target.checked)}
                    disabled={bulkDeleting}
                    className="mt-0.5 rounded border-red-300 text-red-600 focus:ring-red-500"
                  />
                  <span className="text-xs text-red-900 dark:text-red-200 leading-relaxed">
                    Saya telah memeriksa kriteria filter dan daftar pratinjau di atas, serta yakin ingin menghapus permanen{' '}
                    <strong>{filteredStudents.length} biodata peserta didik</strong> tersebut.
                  </span>
                </label>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ketik <span className="font-mono font-bold text-red-600 dark:text-red-400">HAPUS SEMUA</span> untuk mengonfirmasi penghapusan seluruh biodata siswa:
                  </label>
                  <input
                    type="text"
                    value={filteredDeletePhrase}
                    onChange={(e) => setFilteredDeletePhrase(e.target.value)}
                    disabled={bulkDeleting}
                    placeholder="HAPUS SEMUA"
                    className="w-full px-3 py-2 text-sm font-mono border border-red-300 dark:border-red-800 rounded-lg bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/30"
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => setFilteredDeleteOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmFilteredDelete}
                disabled={
                  bulkDeleting ||
                  filteredStudents.length === 0 ||
                  (hasActiveFilter
                    ? !filteredDeleteChecked
                    : filteredDeletePhrase.trim().toUpperCase() !== 'HAPUS SEMUA')
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {bulkDeleting
                  ? `Menghapus ${filteredStudents.length} Siswa...`
                  : `Hapus ${filteredStudents.length} Siswa`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
