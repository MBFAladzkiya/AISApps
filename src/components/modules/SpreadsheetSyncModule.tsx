import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Plus,
  RefreshCw,
  Unlink,
  Upload,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import { AuthPopupError, getGoogleAccessToken } from '../../lib/firebase';
import {
  downloadStudentTemplateXlsx,
  exportFullWorkbookExcel,
  type ParsedStudentRow,
} from '../../lib/excelService';
import {
  createSchoolSpreadsheet,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  pullStudentsFromGoogleSheets,
  pushAllToGoogleSheets,
  SheetsApiError,
  SIAKAD_SHEET_TABS,
} from '../../lib/sheetsService';
import { ConfirmDialog } from '../ConfirmDialog';

export const SpreadsheetSyncModule: React.FC = () => {
  const {
    schoolProfile,
    rombels,
    subjects,
    students,
    assessments,
    hasSheetsToken,
    handleReconnectSheets,
    invalidateSheetsToken,
    updateSpreadsheetMeta,
    bulkImportStudents,
    pushToast,
  } = useSiakad();

  const [urlInput, setUrlInput] = useState(schoolProfile?.spreadsheetUrl || '');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);

  const [pulledPreview, setPulledPreview] = useState<{
    tabUsed: string;
    rows: ParsedStudentRow[];
  } | null>(null);
  const [confirmPullOpen, setConfirmPullOpen] = useState(false);

  useEffect(() => {
    if (schoolProfile?.spreadsheetUrl) {
      setUrlInput(schoolProfile.spreadsheetUrl);
    }
  }, [schoolProfile?.spreadsheetUrl]);

  const ensureToken = async (): Promise<string> => {
    const existing = getGoogleAccessToken();
    if (existing) return existing;
    return await handleReconnectSheets();
  };

  const handleSheetsFailure = (err: unknown, fallbackMessage: string) => {
    if (err instanceof SheetsApiError && err.isAuthError) {
      invalidateSheetsToken();
    }
    const msg = err instanceof Error ? err.message : fallbackMessage;
    if (err instanceof AuthPopupError && err.cancelled) {
      setInlineError(msg);
      pushToast('info', msg);
      return;
    }
    setInlineError(msg);
    pushToast('error', msg);
  };

  const onManualReconnect = async () => {
    setBusyAction('auth');
    setInlineError(null);
    try {
      await handleReconnectSheets();
    } catch (err) {
      handleSheetsFailure(err, 'Gagal mengaktifkan izin akses Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateNewSheet = async () => {
    setBusyAction('create');
    setInlineError(null);
    try {
      const token = await ensureToken();
      const created = await createSchoolSpreadsheet(
        token,
        schoolProfile?.namaSekolah || 'Sekolah Dasar',
        schoolProfile?.tahunPelajaran || '2026/2027'
      );
      await updateSpreadsheetMeta({
        spreadsheetId: created.spreadsheetId,
        spreadsheetUrl: created.spreadsheetUrl,
        spreadsheetTitle: created.title,
        lastSyncedAt: new Date().toLocaleString('id-ID'),
      });
      setUrlInput(created.spreadsheetUrl);
      pushToast('success', `Google Spreadsheet "${created.title}" berhasil dibuat dengan 5 tab IAS.`);
    } catch (err) {
      handleSheetsFailure(err, 'Gagal membuat Google Spreadsheet baru.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectExistingSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setBusyAction('connect');
    setInlineError(null);
    try {
      const token = await ensureToken();
      const meta = await fetchSpreadsheetMetadata(token, urlInput);
      await updateSpreadsheetMeta({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetUrl: meta.spreadsheetUrl,
        spreadsheetTitle: meta.title,
        lastSyncedAt: schoolProfile?.lastSyncedAt || 'Terhubung',
      });
      setUrlInput(meta.spreadsheetUrl);
      pushToast('success', `Berhasil terhubung ke Spreadsheet "${meta.title}".`);
    } catch (err) {
      handleSheetsFailure(
        err,
        'Gagal terhubung ke Spreadsheet. Periksa URL/ID dan hak akses akun Google Anda.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnectSheet = async () => {
    setBusyAction('disconnect');
    setInlineError(null);
    try {
      await updateSpreadsheetMeta({
        spreadsheetId: '',
        spreadsheetUrl: '',
        spreadsheetTitle: '',
        lastSyncedAt: '',
      });
      setUrlInput('');
      pushToast('info', 'Tautan Google Spreadsheet telah diputuskan.');
    } catch (err) {
      handleSheetsFailure(err, 'Gagal memutuskan tautan Google Spreadsheet.');
    } finally {
      setBusyAction(null);
    }
  };

  const executePushToSheets = async () => {
    const targetId = schoolProfile?.spreadsheetId || extractSpreadsheetId(urlInput);
    if (!targetId) {
      pushToast('error', 'Hubungkan atau buat Google Spreadsheet terlebih dahulu.');
      setConfirmPushOpen(false);
      return;
    }
    setBusyAction('push');
    setInlineError(null);
    try {
      const token = await ensureToken();
      const res = await pushAllToGoogleSheets(token, targetId, {
        schoolProfile,
        rombels,
        subjects,
        students,
        assessments,
      });
      await updateSpreadsheetMeta({
        spreadsheetId: targetId,
        spreadsheetUrl:
          schoolProfile?.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${targetId}/edit`,
        spreadsheetTitle: schoolProfile?.spreadsheetTitle || 'IAS (Integrated Assessment System) Spreadsheet',
        lastSyncedAt: new Date().toLocaleString('id-ID'),
      });
      pushToast(
        'success',
        `Sinkronisasi selesai: ${res.updatedCells} sel diperbarui di 5 tab Google Sheets.`
      );
      setConfirmPushOpen(false);
    } catch (err) {
      handleSheetsFailure(err, 'Gagal mengirim data ke Google Sheets.');
      setConfirmPushOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePullPreviewFromSheets = async () => {
    const targetId = schoolProfile?.spreadsheetId || extractSpreadsheetId(urlInput);
    if (!targetId) {
      pushToast('error', 'Hubungkan Google Spreadsheet terlebih dahulu.');
      return;
    }
    setBusyAction('pull');
    setInlineError(null);
    try {
      const token = await ensureToken();
      const res = await pullStudentsFromGoogleSheets(token, targetId, 'Biodata_Siswa');
      if (res.rows.length === 0) {
        pushToast('info', `Tab "${res.tabUsed}" tidak memiliki baris data siswa untuk diimpor.`);
        return;
      }
      setPulledPreview(res);
      setConfirmPullOpen(true);
    } catch (err) {
      handleSheetsFailure(err, 'Gagal membaca data dari Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

  const executePullCommit = async () => {
    if (!pulledPreview) return;
    setBusyAction('commit_pull');
    try {
      await bulkImportStudents(pulledPreview.rows);
      setConfirmPullOpen(false);
      setPulledPreview(null);
    } catch (err) {
      handleSheetsFailure(err, 'Gagal menyimpan data siswa hasil tarikan Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

  const isConnected = Boolean(schoolProfile?.spreadsheetId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          Integrasi Google Sheets & Excel (.xlsx)
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Sinkronisasi dua arah langsung ke Google Spreadsheet sekolah Anda (5 tab otomatis) serta ekspor workbook Excel (.xlsx) lengkap.
        </p>
      </div>

      {/* Google Sheets Connection Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-navy-50 dark:bg-navy-900/40 text-navy-700 dark:text-navy-300 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Koneksi Google Sheets Sekolah
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {hasSheetsToken
                  ? 'Sesi izin Google Sheets aktif di memori browser.'
                  : 'Aktifkan izin Google Sheets terlebih dahulu, atau tekan tombol Buat / Hubungkan Spreadsheet.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onManualReconnect}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-navy-800 dark:text-navy-300 bg-navy-50 dark:bg-navy-900/40 border border-navy-200 dark:border-navy-800 hover:bg-navy-100 dark:hover:bg-navy-800/60 rounded-lg disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'auth' ? 'animate-spin' : ''}`} />
              {busyAction === 'auth'
                ? 'Menghubungkan...'
                : hasSheetsToken
                ? 'Perbarui Izin Sheets'
                : 'Aktifkan Akses Google Sheets'}
            </button>
            <button
              type="button"
              onClick={handleCreateNewSheet}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {busyAction === 'create' ? 'Membuat Spreadsheet...' : 'Buat Google Spreadsheet Baru'}
            </button>
          </div>
        </div>

        {/* Inline Error Diagnostics */}
        {inlineError && (
          <div className="px-6 py-4 bg-red-50/80 flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5 text-xs text-red-800 dark:text-red-300 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{inlineError}</span>
            </div>
            <button
              type="button"
              onClick={() => setInlineError(null)}
              className="text-xs font-medium text-red-700 dark:text-red-400 hover:text-red-900 shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Connect Existing Spreadsheet URL / ID */}
        <div className="p-6 space-y-5">
          <form onSubmit={handleConnectExistingSheet} className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                URL atau ID Google Spreadsheet yang Sudah Ada
              </label>
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit"
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
              />
            </div>
            <div className="sm:self-end">
              <button
                type="submit"
                disabled={busyAction !== null || !urlInput.trim()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-50 whitespace-nowrap"
              >
                <Link2 className="w-4 h-4" />
                {busyAction === 'connect' ? 'Menghubungkan...' : 'Hubungkan'}
              </button>
            </div>
          </form>

          {isConnected && schoolProfile && (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <CheckCircle2 className="w-4 h-4 text-navy-700 dark:text-navy-300 shrink-0" />
                  <span className="truncate">{schoolProfile.spreadsheetTitle || 'Spreadsheet Terhubung'}</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono truncate">
                  ID: {schoolProfile.spreadsheetId} · Sinkronisasi terakhir: {schoolProfile.lastSyncedAt || '—'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={schoolProfile.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-navy-800 dark:text-navy-300 bg-white dark:bg-slate-900 border border-navy-300 dark:border-navy-700 hover:bg-navy-50 dark:hover:bg-navy-900/40 rounded-lg whitespace-nowrap"
                >
                  Buka Google Sheets
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={handleDisconnectSheet}
                  disabled={busyAction !== null}
                  title="Putuskan tautan spreadsheet ini"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-red-300 rounded-lg whitespace-nowrap"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Putuskan
                </button>
              </div>
            </div>
          )}

          {/* 2-Way Sync Actions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1. Kirim Semua Data ke Google Sheets (Push)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  Menulis ulang 5 lembar kerja ({SIAKAD_SHEET_TABS.join(', ')}) di Google Spreadsheet Anda berdasarkan data terbaru di IAS (Integrated Assessment System).
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {rombels.length} Rombel · {subjects.length} Mapel · {students.length} Siswa · {assessments.length} Nilai
                </span>
                <button
                  type="button"
                  disabled={!isConnected || busyAction !== null}
                  onClick={() => setConfirmPushOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-navy-800 dark:bg-navy-600 hover:bg-navy-900 dark:hover:bg-navy-500 rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Kirim ke Sheets
                </button>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  2. Tarik Biodata Siswa dari Google Sheets (Pull)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  Membaca baris data dari tab <span className="font-mono text-slate-800 dark:text-slate-200">Biodata_Siswa</span> pada Google Spreadsheet terhubung, lalu mempratinjau sebelum memperbarui database.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Cocokkan otomatis via NIS/NISN</span>
                <button
                  type="button"
                  disabled={!isConnected || busyAction !== null}
                  onClick={handlePullPreviewFromSheets}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  {busyAction === 'pull' ? 'Membaca Sheets...' : 'Tarik dari Sheets'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Offline Excel (.xlsx) Workbook Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Ekspor & Template Workbook Excel (.xlsx)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Unduh seluruh database sekolah dalam 1 berkas Excel multi-sheet yang strukturnya identik 100% dengan tab Google Spreadsheet Anda.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              exportFullWorkbookExcel({
                schoolProfile,
                rombels,
                subjects,
                students,
                assessments,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-navy-900 dark:bg-navy-700 hover:bg-navy-950 dark:hover:bg-navy-600 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh Database Lengkap (.xlsx — 5 Sheet)
          </button>

          <button
            type="button"
            onClick={() => downloadStudentTemplateXlsx()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-navy-700 dark:text-navy-300" />
            Unduh Template Import Siswa (.xlsx)
          </button>
        </div>
      </div>

      {/* Mandatory Confirmation Dialog before Overwriting Google Sheets */}
      <ConfirmDialog
        open={confirmPushOpen}
        title="Timpa Data di Google Spreadsheet?"
        description={`Tindakan ini akan membersihkan dan menulis ulang 5 lembar kerja pada "${schoolProfile?.spreadsheetTitle || 'Google Spreadsheet'}" dengan data terbaru dari IAS (Integrated Assessment System).`}
        details={[
          `Profil_Sekolah: Data identitas sekolah & pejabat (NBM)`,
          `Kelas_Rombel: ${rombels.length} rombongan belajar`,
          `Mapel_KKTP: ${subjects.length} mata pelajaran & matriks KKTP Kelas 1–6`,
          `Biodata_Siswa: ${students.length} peserta didik`,
          `Nilai_Analisis: ${assessments.length} rekaman penilaian`,
        ]}
        confirmLabel="Ya, Sinkronkan ke Sheets"
        busy={busyAction === 'push'}
        onConfirm={executePushToSheets}
        onCancel={() => setConfirmPushOpen(false)}
      />

      {/* Confirmation Dialog before Pulling from Google Sheets into Firestore */}
      <ConfirmDialog
        open={confirmPullOpen && Boolean(pulledPreview)}
        title={`Impor ${pulledPreview?.rows.length || 0} Siswa dari Google Sheets?`}
        description={`Data dibaca dari tab "${pulledPreview?.tabUsed || ''}". Siswa dengan NIS/NISN yang sama akan diperbarui, sedangkan siswa baru akan ditambahkan ke database.`}
        details={
          pulledPreview?.rows
            .slice(0, 5)
            .map((r) => `${r.namaLengkap} (${r.rombelNama || `Kls ${r.tingkat}`} · NIS ${r.nis || '-'})`) ||
          []
        }
        confirmLabel="Ya, Impor Data Siswa"
        busy={busyAction === 'commit_pull'}
        onConfirm={executePullCommit}
        onCancel={() => {
          setConfirmPullOpen(false);
          setPulledPreview(null);
        }}
      />
    </div>
  );
};
