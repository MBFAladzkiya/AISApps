import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, RotateCcw } from 'lucide-react';
import { useSiakad } from '../context/SiakadContext';
import {
  ALL_USER_ROLES,
  ROLE_DEFINITIONS,
  ROLE_LABELS,
} from '../lib/rolePermissions';
import type { UserRole } from '../types/siakad';

interface RolePreviewMenuProps {
  variant?: 'header' | 'sidebar';
  onRoleSelected?: () => void;
}

export const RolePreviewMenu: React.FC<RolePreviewMenuProps> = ({
  variant = 'header',
  onRoleSelected,
}) => {
  const {
    actualRole,
    effectiveRole,
    isPreviewingRole,
    canPreviewRoles,
    setPreviewRole,
  } = useSiakad();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!canPreviewRoles) return null;

  const handleSelect = (role: UserRole) => {
    setPreviewRole(role === actualRole ? null : role);
    setOpen(false);
    onRoleSelected?.();
  };

  return (
    <div ref={containerRef} className="relative">
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title={
            isPreviewingRole
              ? `Pratinjau Peran Aktif: ${ROLE_LABELS[effectiveRole]}`
              : 'Pratinjau Tampilan Peran / Role'
          }
          aria-label="Buka menu Pratinjau Peran"
          aria-expanded={open}
          className={`min-h-[40px] px-2.5 sm:px-3 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            isPreviewingRole
              ? 'border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60'
              : open
              ? 'border-navy-600 bg-navy-50 dark:bg-navy-900/60 text-navy-800 dark:text-navy-200'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <Eye className="w-[17px] h-[17px] shrink-0" />
          <span className="hidden xl:inline">
            {isPreviewingRole
              ? `Pratinjau: ${ROLE_DEFINITIONS[effectiveRole].shortLabel}`
              : 'Pratinjau Peran'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
            isPreviewingRole
              ? 'border-amber-500/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
              : 'border-slate-700/90 bg-slate-800/80 text-slate-100 hover:bg-slate-800'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Eye className="w-3.5 h-3.5 shrink-0 text-[#60A5FA]" />
            <span className="truncate">
              {isPreviewingRole
                ? `Pratinjau: ${ROLE_DEFINITIONS[effectiveRole].shortLabel}`
                : 'Pratinjau Peran'}
            </span>
          </span>
          <span className="text-[11px] font-normal text-slate-400 shrink-0">
            Ganti
          </span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Pilih Peran untuk Pratinjau"
          className={`absolute z-50 w-[310px] sm:w-[340px] bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] rounded-2xl shadow-xl overflow-hidden ${
            variant === 'header'
              ? 'right-0 top-full mt-2'
              : 'left-0 bottom-full mb-2'
          }`}
        >
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Pratinjau Tampilan Peran (Role)
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              Lihat navigasi &amp; cakupan modul sesuai peran tanpa mengubah hak akses akun asli.
            </p>
          </div>

          <div className="p-2 space-y-1 max-h-[340px] overflow-y-auto">
            {ALL_USER_ROLES.map((roleKey) => {
              const def = ROLE_DEFINITIONS[roleKey];
              const isSelected = effectiveRole === roleKey;
              const isOriginal = actualRole === roleKey;

              return (
                <button
                  key={roleKey}
                  type="button"
                  onClick={() => handleSelect(roleKey)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-start justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-navy-50 dark:bg-navy-900/60 text-navy-950 dark:text-white'
                      : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <span>{def.label}</span>
                      {isOriginal && (
                        <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                          · Peran Asli
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {def.scopeSummary}
                    </p>
                  </div>
                  <span className="mt-0.5 shrink-0">
                    {isSelected ? (
                      <Check className="w-4 h-4 text-navy-700 dark:text-sky-400" />
                    ) : (
                      <span className="w-4 h-4 block" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {isPreviewingRole && (
            <div className="px-3 py-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => {
                  setPreviewRole(null);
                  setOpen(false);
                  onRoleSelected?.();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-navy-800 hover:bg-navy-900 dark:bg-navy-600 dark:hover:bg-navy-500 rounded-xl transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Kembali ke Peran Asli ({ROLE_DEFINITIONS[actualRole].shortLabel})</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
