import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  HelpCircle,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import { ResetDataAdminCard } from '../ResetDataAdminCard';
import {
  ALL_USER_ROLES,
  ROLE_DEFINITIONS,
  ROLE_LABELS,
  type AccessLevel,
} from '../../lib/rolePermissions';
import type { ActiveTab, UserProfile, UserRole, UserStatus } from '../../types/siakad';

function getAccessTextClass(level: AccessLevel): string {
  switch (level) {
    case 'penuh':
      return 'text-[#1E3A8A] dark:text-[#60A5FA] font-semibold';
    case 'lihat':
      return 'text-[#475569] dark:text-slate-300 font-semibold';
    case 'terbatas':
      return 'text-[#DC2626] dark:text-[#EF4444] font-semibold';
    default:
      return 'text-[#94A3B8] dark:text-slate-500';
  }
}

function getAccessLabel(level: AccessLevel): string {
  switch (level) {
    case 'penuh':
      return 'Akses Penuh';
    case 'lihat':
      return 'Tinjau / Supervisi';
    case 'terbatas':
      return 'Sesuai Mapel/Rombel';
    default:
      return 'Tidak Tersedia';
  }
}

function getAccessShortLabel(level: AccessLevel): string {
  switch (level) {
    case 'penuh':
      return 'Penuh';
    case 'lihat':
      return 'Supervisi';
    case 'terbatas':
      return 'Terbatas';
    default:
      return '—';
  }
}

interface PenggunaModuleProps {
  onNavigate?: (tab: ActiveTab) => void;
}

export const PenggunaModule: React.FC<PenggunaModuleProps> = ({ onNavigate }) => {
  const {
    firebaseUser,
    currentUserProfile,
    isBootstrapAdmin,
    actualRole,
    effectiveRole,
    isPreviewingRole,
    canPreviewRoles,
    setPreviewRole,
    users,
    rombels,
    schoolProfile,
    updateUserAccount,
    grantStaffAccessToWorkspace,
  } = useSiakad();

  const [myForm, setMyForm] = useState({
    displayName: '',
    nbm: '',
    jabatan: '',
  });
  const [savingMe, setSavingMe] = useState(false);
  const [grantingUid, setGrantingUid] = useState<string | null>(null);
  const [inspectedRole, setInspectedRole] = useState<UserRole>(effectiveRole);
  const [matrixViewMode, setMatrixViewMode] = useState<'single' | 'compare'>('single');

  // Filter & Search state for Staff table
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<UserStatus | 'all'>('all');

  // Staff Edit & Rombel Assignment Modal state (Admin)
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editForm, setEditForm] = useState<{
    displayName: string;
    nbm: string;
    jabatan: string;
    role: UserRole;
    status: UserStatus;
    assignedRombelIds: string[];
  }>({
    displayName: '',
    nbm: '',
    jabatan: '',
    role: 'guru',
    status: 'aktif',
    assignedRombelIds: [],
  });
  const [savingStaff, setSavingStaff] = useState(false);

  useEffect(() => {
    setInspectedRole(effectiveRole);
  }, [effectiveRole]);

  useEffect(() => {
    if (currentUserProfile) {
      setMyForm({
        displayName: currentUserProfile.displayName || '',
        nbm: currentUserProfile.nbm || '',
        jabatan: currentUserProfile.jabatan || '',
      });
    }
  }, [currentUserProfile]);

  const userStats = useMemo(() => {
    const activeCount = users.filter((u) => u.status === 'aktif').length;
    const connectedCount = users.filter(
      (u) =>
        u.uid === schoolProfile?.ownerId ||
        Boolean(schoolProfile?.allowedUids?.includes(u.uid))
    ).length;
    const pendingCount = Math.max(0, users.length - connectedCount);
    const roleCounts: Record<UserRole, number> = {
      admin: 0,
      kepsek: 0,
      kurikulum: 0,
      wali_kelas: 0,
      guru: 0,
    };
    users.forEach((u) => {
      if (roleCounts[u.role] !== undefined) roleCounts[u.role] += 1;
    });
    return {
      total: users.length,
      activeCount,
      connectedCount,
      pendingCount,
      roleCounts,
    };
  }, [users, schoolProfile]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.nbm && u.nbm.toLowerCase().includes(q)) ||
        (u.jabatan && u.jabatan.toLowerCase().includes(q))
      );
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const rombelMap = useMemo(() => new Map(rombels.map((r) => [r.id, r])), [rombels]);

  const handleSaveSelf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingMe(true);
    try {
      await updateUserAccount(firebaseUser.uid, myForm);
    } finally {
      setSavingMe(false);
    }
  };

  const handleGrantWorkspace = async (uid: string) => {
    setGrantingUid(uid);
    try {
      await grantStaffAccessToWorkspace(uid);
    } finally {
      setGrantingUid(null);
    }
  };

  const openEditStaff = (u: UserProfile) => {
    setEditingUser(u);
    setEditForm({
      displayName: u.displayName || '',
      nbm: u.nbm || '',
      jabatan: u.jabatan || '',
      role: u.role,
      status: u.status,
      assignedRombelIds: Array.isArray(u.assignedRombelIds) ? [...u.assignedRombelIds] : [],
    });
  };

  const toggleEditRombel = (rombelId: string) => {
    setEditForm((prev) => {
      const exists = prev.assignedRombelIds.includes(rombelId);
      return {
        ...prev,
        assignedRombelIds: exists
          ? prev.assignedRombelIds.filter((id) => id !== rombelId)
          : [...prev.assignedRombelIds, rombelId],
      };
    });
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingStaff(true);
    try {
      const isSelf = editingUser.uid === firebaseUser?.uid;
      await updateUserAccount(
        editingUser.uid,
        isSelf
          ? {
              displayName: editForm.displayName,
              nbm: editForm.nbm,
              jabatan: editForm.jabatan,
              assignedRombelIds: editForm.assignedRombelIds,
            }
          : editForm
      );
      setEditingUser(null);
    } finally {
      setSavingStaff(false);
    }
  };

  const inspectedDef = ROLE_DEFINITIONS[inspectedRole];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
            Manajemen Pengguna &amp; Peran Role
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-400 mt-1">
            Kelola profil pendidik, 5 peran akses sekolah, penugasan rombel binaan, pratinjau
            tampilan peran, dan izin kolaborasi data.
          </p>
        </div>

        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('petunjuk')}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-semibold text-[#1E3A8A] dark:text-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 hover:bg-[#1E3A8A]/15 dark:hover:bg-[#3B82F6]/25 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
            <span>Panduan Alur Peran</span>
          </button>
        )}
      </div>

      {/* 4-Card Role & User KPI Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="sneat-card rounded-xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Total Pengguna
              </p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {userStats.total}
              </p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                Aktif: {userStats.activeCount} akun
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="sneat-card rounded-xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Terhubung Sekolah
              </p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {userStats.connectedCount}
              </p>
              <p className="mt-1 text-xs text-[#1E3A8A] dark:text-[#60A5FA] font-medium">
                Kolaborasi real-time
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="sneat-card rounded-xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Menunggu Akses
              </p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {userStats.pendingCount}
              </p>
              <p className={`mt-1 text-xs ${userStats.pendingCount > 0 ? 'text-[#DC2626] dark:text-[#EF4444] font-medium' : 'text-[#64748B] dark:text-slate-400'}`}>
                {userStats.pendingCount > 0 ? 'Perlu persetujuan admin' : 'Semua sudah terhubung'}
              </p>
            </div>
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${userStats.pendingCount > 0 ? 'bg-[#FEF2F2] dark:bg-red-950/50 text-[#DC2626] dark:text-[#EF4444]' : 'bg-[#F1F5F9] dark:bg-[#334155] text-[#475569] dark:text-slate-200'}`}>
              <UserCog className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="sneat-card rounded-xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Struktur Peran RBAC
              </p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                5 Role
              </p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400 truncate">
                Admin · Kepsek · Kurikulum · Wali · Guru
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] dark:bg-[#334155] text-[#475569] dark:text-slate-200 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Role Preview & Permission Matrix */}
      <div className="sneat-card rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E2E8F0] dark:border-[#334155] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Pratinjau Tampilan Peran &amp; Matriks Hak Akses
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
              Bandingkan cakupan modul tiap peran dan uji tampilan antarmuka secara langsung tanpa
              mengubah hak akses akun asli.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#F1F5F9] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155]">
              <button
                type="button"
                onClick={() => setMatrixViewMode('single')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  matrixViewMode === 'single'
                    ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Per Peran
              </button>
              <button
                type="button"
                onClick={() => setMatrixViewMode('compare')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                  matrixViewMode === 'compare'
                    ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Bandingkan 5 Peran
              </button>
            </div>

            {canPreviewRoles && isPreviewingRole && (
              <button
                type="button"
                onClick={() => setPreviewRole(null)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Kembali ke {ROLE_LABELS[actualRole]}</span>
              </button>
            )}
          </div>
        </div>

        {matrixViewMode === 'single' ? (
          <>
            {/* Role Selector Tabs */}
            <div className="px-5 sm:px-6 pt-4 pb-3 border-b border-[#E2E8F0] dark:border-[#334155] flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC] dark:bg-[#0B1120]/60">
              <div className="inline-flex flex-wrap items-center gap-1.5">
                {ALL_USER_ROLES.map((rk) => {
                  const def = ROLE_DEFINITIONS[rk];
                  const isInspected = inspectedRole === rk;
                  return (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => setInspectedRole(rk)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                        isInspected
                          ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white shadow-xs'
                          : 'bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-slate-200 hover:border-[#1E3A8A]/60 dark:hover:border-[#3B82F6]/60'
                      }`}
                    >
                      {def.shortLabel}
                      <span className="ml-1 font-mono text-[10.5px] opacity-80">
                        ({userStats.roleCounts[rk]})
                      </span>
                      {rk === actualRole ? ' · Asli' : ''}
                    </button>
                  );
                })}
              </div>

              {canPreviewRoles && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewRole(inspectedRole === actualRole ? null : inspectedRole)
                  }
                  disabled={effectiveRole === inspectedRole}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {effectiveRole === inspectedRole
                      ? `Sedang Aktif (${inspectedDef.shortLabel})`
                      : inspectedRole === actualRole
                      ? 'Aktifkan Peran Asli'
                      : `Pratinjau sebagai ${inspectedDef.shortLabel}`}
                  </span>
                </button>
              )}
            </div>

            {/* Selected Role Summary + Capabilities Table */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {inspectedDef.label}
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                    {inspectedDef.tagline}
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#1E3A8A] dark:text-[#60A5FA] shrink-0 font-semibold">
                  {inspectedDef.scopeSummary}
                </span>
              </div>

              <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#334155] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] dark:bg-[#0B1120] border-b border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-slate-300">
                      <th className="py-2.5 px-4 font-semibold">Kelompok Fitur &amp; Modul</th>
                      <th className="py-2.5 px-4 font-semibold">Tingkat Akses</th>
                      <th className="py-2.5 px-4 font-semibold">Keterangan Cakupan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/70 dark:divide-[#334155]/70">
                    {inspectedDef.capabilities.map((cap) => (
                      <tr
                        key={cap.id}
                        className="hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/40 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                          {cap.label}
                        </td>
                        <td
                          className={`py-2.5 px-4 whitespace-nowrap ${getAccessTextClass(
                            cap.level
                          )}`}
                        >
                          {getAccessLabel(cap.level)}
                        </td>
                        <td className="py-2.5 px-4 text-[#475569] dark:text-slate-400">
                          {cap.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="p-5 sm:p-6">
            <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#334155] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] dark:bg-[#0B1120] border-b border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-slate-300">
                    <th className="py-3 px-4 font-semibold min-w-[220px]">
                      Kelompok Fitur &amp; Modul
                    </th>
                    {ALL_USER_ROLES.map((rk) => (
                      <th
                        key={rk}
                        className={`py-3 px-3 font-semibold text-center whitespace-nowrap ${
                          rk === effectiveRole
                            ? 'text-[#1E3A8A] dark:text-[#60A5FA] bg-[#1E3A8A]/8 dark:bg-[#3B82F6]/15'
                            : ''
                        }`}
                      >
                        {ROLE_DEFINITIONS[rk].shortLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70 dark:divide-[#334155]/70">
                  {ROLE_DEFINITIONS.admin.capabilities.map((capRow) => (
                    <tr
                      key={capRow.id}
                      className="hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                        {capRow.label}
                      </td>
                      {ALL_USER_ROLES.map((rk) => {
                        const found = ROLE_DEFINITIONS[rk].capabilities.find(
                          (c) => c.id === capRow.id
                        );
                        const lvl: AccessLevel = found?.level || 'tidak';
                        return (
                          <td
                            key={rk}
                            title={found?.note}
                            className={`py-2.5 px-3 text-center whitespace-nowrap ${getAccessTextClass(
                              lvl
                            )} ${rk === effectiveRole ? 'bg-[#1E3A8A]/5 dark:bg-[#3B82F6]/10' : ''}`}
                          >
                            {getAccessShortLabel(lvl)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Own Profile Card */}
      <form onSubmit={handleSaveSelf} className="sneat-card rounded-xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Profil Akun Anda
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
              {firebaseUser?.email} &middot; Peran Asli:{' '}
              <strong className="text-[#1E3A8A] dark:text-[#60A5FA]">
                {ROLE_LABELS[actualRole]}
              </strong>
              {isPreviewingRole && (
                <span> &middot; Sedang mempratinjau: {ROLE_LABELS[effectiveRole]}</span>
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#475569] dark:text-slate-300 mb-1.5">
              Nama Lengkap &amp; Gelar
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={myForm.displayName}
              onChange={(e) => setMyForm({ ...myForm, displayName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 dark:focus:ring-[#3B82F6]/30 focus:border-[#1E3A8A] dark:focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] dark:text-slate-300 mb-1.5">
              NBM / NIP
            </label>
            <input
              type="text"
              maxLength={40}
              value={myForm.nbm}
              onChange={(e) => setMyForm({ ...myForm, nbm: e.target.value })}
              placeholder="1.145.782"
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 dark:focus:ring-[#3B82F6]/30 focus:border-[#1E3A8A] dark:focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] dark:text-slate-300 mb-1.5">
              Jabatan
            </label>
            <input
              type="text"
              maxLength={80}
              value={myForm.jabatan}
              onChange={(e) => setMyForm({ ...myForm, jabatan: e.target.value })}
              placeholder="Wali Kelas 1 Ismail / Manajer Kurikulum"
              className="w-full px-3.5 py-2 text-sm border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 dark:focus:ring-[#3B82F6]/30 focus:border-[#1E3A8A] dark:focus:border-[#3B82F6]"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={savingMe}
            className="inline-flex items-center gap-2 h-9 px-4 text-xs sm:text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savingMe ? 'Menyimpan...' : 'Simpan Profil Saya'}</span>
          </button>
        </div>
      </form>

      {/* Multi-User Staff Management (Admin View) */}
      <div className="sneat-card rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E2E8F0] dark:border-[#334155] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Daftar Pengguna, Peran &amp; Penugasan Rombel
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                {isBootstrapAdmin
                  ? 'Setiap pendidik yang masuk dengan akun Google muncul di daftar ini. Atur peran, penugasan rombel, dan berikan akses ruang kerja sekolah.'
                  : 'Hanya Administrator Utama sekolah yang dapat mengubah peran pengguna lain.'}
              </p>
            </div>
            <div className="text-xs font-mono text-[#64748B] dark:text-slate-400 flex items-center gap-1.5 shrink-0">
              <Users className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
              <span>
                {filteredUsers.length} / {users.length} Pengguna
              </span>
            </div>
          </div>

          {/* Search & Role/Status Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, email, NBM, atau jabatan..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 dark:focus:ring-[#3B82F6]/30 focus:border-[#1E3A8A] dark:focus:border-[#3B82F6]"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Filter peran pengguna"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as UserRole | 'all')}
                className="w-full h-9 px-3 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F8FAFC]"
              >
                <option value="all">Semua Peran</option>
                {ALL_USER_ROLES.map((rk) => (
                  <option key={rk} value={rk}>
                    {ROLE_LABELS[rk]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Filter status pengguna"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as UserStatus | 'all')}
                className="w-full h-9 px-3 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155] rounded-lg text-[#0F172A] dark:text-[#F8FAFC]"
              >
                <option value="all">Semua Status</option>
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] dark:bg-[#0B1120] border-b border-[#E2E8F0] dark:border-[#334155] text-xs uppercase tracking-wider font-semibold text-[#64748B] dark:text-slate-400">
                <th className="py-3 px-4">Pengguna</th>
                <th className="py-3 px-4">NBM &amp; Jabatan</th>
                <th className="py-3 px-4">Peran</th>
                <th className="py-3 px-4">Rombel Binaan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi &amp; Kolaborasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]/70 dark:divide-[#334155]/70">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-4 text-center text-xs text-[#64748B] dark:text-slate-400"
                  >
                    Tidak ada pengguna yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const hasWorkspaceAccess =
                    u.uid === schoolProfile?.ownerId ||
                    Boolean(schoolProfile?.allowedUids?.includes(u.uid));
                  const initial = (u.displayName || u.email || 'U').trim().charAt(0).toUpperCase();
                  const assignedNames = (u.assignedRombelIds || [])
                    .map((id) => rombelMap.get(id)?.namaRombel)
                    .filter(Boolean);

                  return (
                    <tr
                      key={u.uid}
                      className="hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <div className="w-8 h-8 rounded-full bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 text-[#1E3A8A] dark:text-[#60A5FA] font-display font-bold text-xs flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {u.displayName}
                            </div>
                            <div className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                              {u.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475569] dark:text-slate-300">
                        <div className="font-medium">{u.jabatan || '—'}</div>
                        <div className="font-mono text-[#64748B] dark:text-slate-400 mt-0.5">
                          NBM: {u.nbm || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {isBootstrapAdmin && u.uid !== firebaseUser?.uid ? (
                          <select
                            aria-label={`Ubah peran ${u.displayName}`}
                            value={u.role}
                            onChange={(e) =>
                              void updateUserAccount(u.uid, { role: e.target.value as UserRole })
                            }
                            className="px-2.5 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-white dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]"
                          >
                            {Object.entries(ROLE_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                            {ROLE_LABELS[u.role]}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475569] dark:text-slate-400 max-w-[180px]">
                        {assignedNames.length > 0 ? (
                          <span className="line-clamp-2">{assignedNames.join(', ')}</span>
                        ) : (
                          <span className="text-[#94A3B8] dark:text-slate-500">Semua / Belum diatur</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isBootstrapAdmin && u.uid !== firebaseUser?.uid ? (
                          <select
                            aria-label={`Ubah status ${u.displayName}`}
                            value={u.status}
                            onChange={(e) =>
                              void updateUserAccount(u.uid, {
                                status: e.target.value as UserStatus,
                              })
                            }
                            className="px-2.5 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-white dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]"
                          >
                            <option value="aktif">Aktif</option>
                            <option value="nonaktif">Nonaktif</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              u.status === 'aktif'
                                ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                                : 'text-[#DC2626] dark:text-[#EF4444]'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{u.status === 'aktif' ? 'Aktif' : 'Nonaktif'}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {isBootstrapAdmin && (
                            <button
                              type="button"
                              onClick={() => openEditStaff(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#475569] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#334155] hover:border-[#1E3A8A] dark:hover:border-[#3B82F6] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] rounded-lg transition-colors cursor-pointer"
                              title="Edit detail staf & penugasan rombel"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}

                          {canPreviewRoles && u.role !== effectiveRole && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewRole(u.role === actualRole ? null : u.role)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#475569] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#334155] hover:border-[#1E3A8A] dark:hover:border-[#3B82F6] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] rounded-lg transition-colors cursor-pointer"
                              title={`Pratinjau tampilan peran ${ROLE_LABELS[u.role]}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Pratinjau</span>
                            </button>
                          )}

                          {hasWorkspaceAccess ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Terhubung</span>
                            </span>
                          ) : isBootstrapAdmin ? (
                            <button
                              type="button"
                              disabled={grantingUid === u.uid}
                              onClick={() => void handleGrantWorkspace(u.uid)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>{grantingUid === u.uid ? 'Memproses...' : 'Beri Akses'}</span>
                            </button>
                          ) : (
                            <span className="text-xs text-[#94A3B8] dark:text-slate-500">
                              Menunggu admin
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin-Only Reset All Input Data Section */}
      <ResetDataAdminCard />

      {/* Edit Staff & Rombel Assignment Modal (Admin) */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0B1120]/70 backdrop-blur-xs"
            onClick={() => setEditingUser(null)}
          />
          <form
            onSubmit={handleSaveStaff}
            className="relative z-10 w-full max-w-lg bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#334155] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Edit Profil &amp; Penugasan Staf
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                  {editingUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto sneat-scroll">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#475569] dark:text-slate-300 mb-1">
                    Nama Lengkap &amp; Gelar
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={editForm.displayName}
                    onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-slate-300 mb-1">
                    NBM / NIP
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={editForm.nbm}
                    onChange={(e) => setEditForm({ ...editForm, nbm: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] dark:text-slate-300 mb-1">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={editForm.jabatan}
                    onChange={(e) => setEditForm({ ...editForm, jabatan: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>

                {editingUser.uid !== firebaseUser?.uid && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#475569] dark:text-slate-300 mb-1">
                        Peran Akses (Role)
                      </label>
                      <select
                        value={editForm.role}
                        onChange={(e) =>
                          setEditForm({ ...editForm, role: e.target.value as UserRole })
                        }
                        className="w-full px-3 py-2 text-sm border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        {ALL_USER_ROLES.map((rk) => (
                          <option key={rk} value={rk}>
                            {ROLE_LABELS[rk]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#475569] dark:text-slate-300 mb-1">
                        Status Akun
                      </label>
                      <select
                        value={editForm.status}
                        onChange={(e) =>
                          setEditForm({ ...editForm, status: e.target.value as UserStatus })
                        }
                        className="w-full px-3 py-2 text-sm border border-[#E2E8F0] dark:border-[#334155] rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        <option value="aktif">Aktif</option>
                        <option value="nonaktif">Nonaktif</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              {/* Rombel Assignment Checkboxes */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#475569] dark:text-slate-200">
                    Penugasan Rombel Binaan (Opsional)
                  </label>
                  <span className="font-mono text-xs text-[#1E3A8A] dark:text-[#60A5FA]">
                    {editForm.assignedRombelIds.length} dipilih
                  </span>
                </div>
                {rombels.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-slate-400 p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155]">
                    Belum ada data Rombel terdaftar. Tambahkan kelas pada menu Kelas &amp; Rombel.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto sneat-scroll p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155]">
                    {rombels.map((r) => {
                      const checked = editForm.assignedRombelIds.includes(r.id);
                      return (
                        <label
                          key={r.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/15 border-[#1E3A8A]/50 dark:border-[#3B82F6]/50 text-[#1E3A8A] dark:text-[#60A5FA] font-semibold'
                              : 'bg-white dark:bg-[#1E293B] border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEditRombel(r.id)}
                            className="accent-[#1E3A8A]"
                          />
                          <span className="truncate">{r.namaRombel}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#334155] flex items-center justify-end gap-2 bg-[#F8FAFC] dark:bg-[#0B1120]/70">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="h-9 px-3.5 text-xs font-semibold text-[#475569] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#334155] rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingStaff}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingStaff ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
