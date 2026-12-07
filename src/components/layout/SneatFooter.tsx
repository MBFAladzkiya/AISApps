import React from 'react';
import { canAccessTab } from '../../lib/rolePermissions';
import type { ActiveTab, UserRole } from '../../types/siakad';

interface SneatFooterProps {
  schoolName: string;
  effectiveRole: UserRole;
  onNavigate: (tab: ActiveTab) => void;
}

export const SneatFooter: React.FC<SneatFooterProps> = ({
  schoolName,
  effectiveRole,
  onNavigate,
}) => {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto px-3.5 sm:px-6 lg:px-8 pb-20 lg:pb-5 pt-2 no-print">
      <div className="max-w-[1440px] w-full mx-auto border-t border-[#E2E8F0] dark:border-[#334155] pt-4 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-[#64748B] dark:text-slate-400">
        <p className="text-center sm:text-left">
          &copy; {year}{' '}
          <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {schoolName}
          </span>{' '}
          &middot; IAS (Integrated Assessment System)
        </p>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          {canAccessTab(effectiveRole, 'petunjuk') && (
            <button
              type="button"
              onClick={() => onNavigate('petunjuk')}
              className="hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
            >
              Dokumentasi &amp; Bantuan
            </button>
          )}
          {canAccessTab(effectiveRole, 'laporan_pdf') && (
            <button
              type="button"
              onClick={() => onNavigate('laporan_pdf')}
              className="hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
            >
              Pusat Cetak PDF
            </button>
          )}
          {canAccessTab(effectiveRole, 'profil') && (
            <button
              type="button"
              onClick={() => onNavigate('profil')}
              className="hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
            >
              Pengaturan
            </button>
          )}
          <span className="font-mono text-[11px] text-[#64748B] dark:text-slate-500">
            Kurikulum Merdeka &middot; v2.6
          </span>
        </div>
      </div>
    </footer>
  );
};
