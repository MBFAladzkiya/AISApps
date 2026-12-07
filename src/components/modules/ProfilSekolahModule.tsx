import React, { useEffect, useRef, useState } from 'react';
import { Building2, ImagePlus, Printer, RotateCcw, Save, Sparkles } from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import { SchoolLogo } from '../SchoolLogo';
import { OfficialKopSurat } from '../OfficialKopSurat';
import { ResetDataAdminCard } from '../ResetDataAdminCard';
import { generatePdfReport } from '../../lib/pdfService';
import type { SemesterType } from '../../types/siakad';

export const ProfilSekolahModule: React.FC = () => {
  const {
    schoolProfile,
    rombels,
    subjects,
    students,
    assessments,
    saveSchoolProfile,
    loadSampleData,
    pushToast,
  } = useSiakad();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState({
    namaSekolah: '',
    npsn: '',
    nss: '',
    alamatLengkap: '',
    kelurahan: '',
    kecamatan: '',
    kabupatenKota: '',
    provinsi: '',
    kodePos: '',
    telepon: '',
    emailSekolah: '',
    website: '',
    kepalaSekolah: '',
    nbmKepalaSekolah: '',
    manajerKurikulum: '',
    nbmManajerKurikulum: '',
    tahunPelajaran: '2026/2027',
    semester: 'Gasal' as SemesterType,
    tempatTanggalRapor: '',
    logoUrl: '',
  });

  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [processingLogo, setProcessingLogo] = useState(false);

  useEffect(() => {
    if (schoolProfile) {
      setForm({
        namaSekolah: schoolProfile.namaSekolah || '',
        npsn: schoolProfile.npsn || '',
        nss: schoolProfile.nss || '',
        alamatLengkap: schoolProfile.alamatLengkap || '',
        kelurahan: schoolProfile.kelurahan || '',
        kecamatan: schoolProfile.kecamatan || '',
        kabupatenKota: schoolProfile.kabupatenKota || '',
        provinsi: schoolProfile.provinsi || '',
        kodePos: schoolProfile.kodePos || '',
        telepon: schoolProfile.telepon || '',
        emailSekolah: schoolProfile.emailSekolah || '',
        website: schoolProfile.website || '',
        kepalaSekolah: schoolProfile.kepalaSekolah || '',
        nbmKepalaSekolah: schoolProfile.nbmKepalaSekolah || '',
        manajerKurikulum: schoolProfile.manajerKurikulum || '',
        nbmManajerKurikulum: schoolProfile.nbmManajerKurikulum || '',
        tahunPelajaran: schoolProfile.tahunPelajaran || '2026/2027',
        semester: schoolProfile.semester || 'Gasal',
        tempatTanggalRapor: schoolProfile.tempatTanggalRapor || '',
        logoUrl: schoolProfile.logoUrl || '',
      });
    } else {
      setForm({
        namaSekolah: '',
        npsn: '',
        nss: '',
        alamatLengkap: '',
        kelurahan: '',
        kecamatan: '',
        kabupatenKota: '',
        provinsi: '',
        kodePos: '',
        telepon: '',
        emailSekolah: '',
        website: '',
        kepalaSekolah: '',
        nbmKepalaSekolah: '',
        manajerKurikulum: '',
        nbmManajerKurikulum: '',
        tahunPelajaran: '2026/2027',
        semester: 'Gasal',
        tempatTanggalRapor: '',
        logoUrl: '',
      });
    }
  }, [schoolProfile]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast('error', 'File harus berupa gambar (PNG, JPG, atau WebP).');
      return;
    }
    setProcessingLogo(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 240;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setProcessingLogo(false);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 180000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        }
        setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
        setProcessingLogo(false);
        pushToast('info', 'Logo sekolah dimuat. Klik "Simpan Profil Sekolah" untuk menerapkan ke seluruh sistem.');
      };
      img.onerror = () => {
        setProcessingLogo(false);
        pushToast('error', 'Gagal memproses gambar logo sekolah.');
      };
      img.src = String(reader.result || '');
    };
    reader.onerror = () => {
      setProcessingLogo(false);
      pushToast('error', 'Gagal membaca file gambar.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.namaSekolah.trim()) return;
    setSaving(true);
    try {
      await saveSchoolProfile(form);
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await loadSampleData();
    } finally {
      setSeeding(false);
    }
  };

  const updateField = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Profil Sekolah & Tahun Ajaran
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Identitas satuan pendidikan, pejabat penandatangan (NBM), serta konfigurasi tahun pelajaran aktif untuk kop surat dan laporan PDF.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {!schoolProfile && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-800 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {seeding ? 'Memuat Data Contoh...' : 'Muat Data Contoh'}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              generatePdfReport({
                reportType: 'profil_sekolah',
                paperSize: 'A4',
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
            Cetak Profil (A4)
          </button>
        </div>
      </div>

      {/* Live Kop Surat & Logo Preview */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-4">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Pratinjau Kop Surat &amp; Logo Sekolah</span>
          <span className="font-mono tabular-nums">
            TP {form.tahunPelajaran || '2026/2027'} · Semester {form.semester}
          </span>
        </div>
        <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 sm:p-6 bg-white text-slate-900">
          <OfficialKopSurat logoUrl={form.logoUrl} />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
        {/* Section 0: Logo Sekolah */}
        <div className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <SchoolLogo
                logoUrl={form.logoUrl}
                schoolName={form.namaSekolah || 'Sekolah'}
                size="lg"
              />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Logo Resmi Sekolah</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed max-w-md">
                  Tampil di sidebar, header mobile/tablet, dashboard, halaman masuk, dan kop surat laporan PDF. Format PNG/JPG/WebP.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={processingLogo}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 hover:bg-navy-100 dark:hover:bg-navy-800/60 border border-navy-200 dark:border-navy-800 rounded-xl transition-colors whitespace-nowrap"
              >
                <ImagePlus className="w-4 h-4" />
                {processingLogo ? 'Memproses...' : 'Unggah Logo Sekolah'}
              </button>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, logoUrl: '' }))}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-xl transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Logo Bawaan
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Section 1: Identitas Sekolah */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base mb-5">
            <Building2 className="w-4 h-4 text-navy-700 dark:text-navy-300" />
            <span>Identitas Satuan Pendidikan</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-6">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Sekolah <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={150}
                value={form.namaSekolah}
                onChange={(e) => updateField('namaSekolah', e.target.value)}
                placeholder="Contoh: SD Muhammadiyah Al Adzkiya"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">NPSN</label>
              <input
                type="text"
                maxLength={20}
                value={form.npsn}
                onChange={(e) => updateField('npsn', e.target.value)}
                placeholder="20403185"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">NSS</label>
              <input
                type="text"
                maxLength={30}
                value={form.nss}
                onChange={(e) => updateField('nss', e.target.value)}
                placeholder="102040208015"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>

            <div className="md:col-span-12">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alamat Lengkap (Jalan / RT / RW)</label>
              <input
                type="text"
                maxLength={300}
                value={form.alamatLengkap}
                onChange={(e) => updateField('alamatLengkap', e.target.value)}
                placeholder="Jl. Pendidikan Islam No. 17, RT 04 / RW 02"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Kelurahan / Desa</label>
              <input
                type="text"
                maxLength={80}
                value={form.kelurahan}
                onChange={(e) => updateField('kelurahan', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Kecamatan</label>
              <input
                type="text"
                maxLength={80}
                value={form.kecamatan}
                onChange={(e) => updateField('kecamatan', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Kabupaten / Kota</label>
              <input
                type="text"
                maxLength={80}
                value={form.kabupatenKota}
                onChange={(e) => updateField('kabupatenKota', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Provinsi</label>
              <input
                type="text"
                maxLength={80}
                value={form.provinsi}
                onChange={(e) => updateField('provinsi', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Kode Pos</label>
              <input
                type="text"
                maxLength={12}
                value={form.kodePos}
                onChange={(e) => updateField('kodePos', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Telepon Sekolah</label>
              <input
                type="text"
                maxLength={30}
                value={form.telepon}
                onChange={(e) => updateField('telepon', e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email Sekolah</label>
              <input
                type="email"
                maxLength={120}
                value={form.emailSekolah}
                onChange={(e) => updateField('emailSekolah', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Website</label>
              <input
                type="text"
                maxLength={150}
                value={form.website}
                onChange={(e) => updateField('website', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Pejabat Penandatangan & Tahun Ajaran */}
        <div className="p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-5">
            Pejabat Penandatangan & Periode Akademik
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.kepalaSekolah}
                onChange={(e) => updateField('kepalaSekolah', e.target.value)}
                placeholder="Drs. H. Ahmad Fauzan, M.Pd."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                NBM Kepala Sekolah
              </label>
              <input
                type="text"
                maxLength={40}
                value={form.nbmKepalaSekolah}
                onChange={(e) => updateField('nbmKepalaSekolah', e.target.value)}
                placeholder="982.410"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Manajer Kurikulum
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.manajerKurikulum}
                onChange={(e) => updateField('manajerKurikulum', e.target.value)}
                placeholder="Ustadzah Siti Rahmawati, S.Pd.I."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                NBM Manajer Kurikulum
              </label>
              <input
                type="text"
                maxLength={40}
                value={form.nbmManajerKurikulum}
                onChange={(e) => updateField('nbmManajerKurikulum', e.target.value)}
                placeholder="1.145.782"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tahun Pelajaran <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={20}
                value={form.tahunPelajaran}
                onChange={(e) => updateField('tahunPelajaran', e.target.value)}
                placeholder="2026/2027"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Semester</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['Gasal', 'Genap'] as const).map((sem) => (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => updateField('semester', sem)}
                    className={`py-1.5 text-sm font-medium rounded-md transition-colors ${
                      form.semester === sem
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sem}
                  </button>
                ))}
              </div>
            </div>
            <div className="md:col-span-6">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tempat & Tanggal Penandatanganan Laporan / Rapor
              </label>
              <input
                type="text"
                maxLength={100}
                value={form.tempatTanggalRapor}
                onChange={(e) => updateField('tempatTanggalRapor', e.target.value)}
                placeholder="Sleman, 19 Desember 2026"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-end gap-3 rounded-b-xl">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Profil Sekolah'}
          </button>
        </div>
      </form>

      {/* Admin-Only Reset All Input Data Section */}
      <ResetDataAdminCard />
    </div>
  );
};
