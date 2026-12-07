import React from 'react';
import { RotateCcw, UserCheck } from 'lucide-react';
import type { UserProfile } from '../types/siakad';

interface GuruMapelBarProps {
  nama: string;
  nbm: string;
  sourceLabel?: string;
  users?: UserProfile[];
  onChange: (next: { nama: string; nbm: string }) => void;
  onResetDefault?: () => void;
  showReset?: boolean;
  readOnlyHint?: string;
}

export const GuruMapelBar: React.FC<GuruMapelBarProps> = ({
  nama,
  nbm,
  sourceLabel,
  users = [],
  onChange,
  onResetDefault,
  showReset = false,
  readOnlyHint,
}) => {
  const handlePickUser = (uid: string) => {
    if (!uid) return;
    const found = users.find((u) => u.uid === uid || u.id === uid);
    if (!found) return;
    onChange({
      nama: found.displayName || '',
      nbm: found.nbm || '',
    });
  };

  return (
    <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800/80">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800 dark:text-navy-300">
            <UserCheck className="w-3.5 h-3.5" />
            Guru Mata Pelajaran (Penandatangan Laporan)
          </span>
          {sourceLabel && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              · Sumber: <span className="font-medium text-slate-700 dark:text-slate-300">{sourceLabel}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {users.length > 0 && (
            <select
              value=""
              onChange={(e) => handlePickUser(e.target.value)}
              aria-label="Pilih dari Daftar Guru Terdaftar"
              className="h-8 px-2.5 text-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
            >
              <option value="">Isi cepat dari daftar pengguna...</option>
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.displayName} {u.nbm ? `(NBM. ${u.nbm})` : ''}
                </option>
              ))}
            </select>
          )}
          {showReset && onResetDefault && (
            <button
              type="button"
              onClick={onResetDefault}
              className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
              title="Kembalikan ke Guru Mapel bawaan dari Master Mata Pelajaran"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Bawaan
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-7">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Nama Lengkap &amp; Gelar Guru Mapel
          </label>
          <input
            type="text"
            maxLength={120}
            value={nama}
            onChange={(e) => onChange({ nama: e.target.value, nbm })}
            placeholder="Contoh: Fajar Nugroho, S.Pd.Gr."
            className="w-full h-9 px-3 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
          />
        </div>
        <div className="sm:col-span-5">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            NBM / NIP Guru Mapel
          </label>
          <input
            type="text"
            maxLength={40}
            value={nbm}
            onChange={(e) => onChange({ nama, nbm: e.target.value })}
            placeholder="Contoh: 1.175.609"
            className="w-full h-9 px-3 text-xs sm:text-sm font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-navy-600/25 focus:border-navy-700 dark:focus:border-navy-400"
          />
        </div>
      </div>

      {readOnlyHint && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
          {readOnlyHint}
        </p>
      )}
    </div>
  );
};
