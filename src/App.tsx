import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Eye,
  FileBarChart2,
  FileSpreadsheet,
  Grid3X3,
  LayoutGrid,
  Layers,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { SiakadProvider, useSiakad } from './context/SiakadContext';
import { AuthScreen } from './components/AuthScreen';
import { SchoolLogo } from './components/SchoolLogo';
import { SneatSidebar } from './components/layout/SneatSidebar';
import { SneatNavbar } from './components/layout/SneatNavbar';
import { SneatFooter } from './components/layout/SneatFooter';
import { DashboardModule } from './components/modules/DashboardModule';
import { ProfilSekolahModule } from './components/modules/ProfilSekolahModule';
import { TtdCapModule } from './components/modules/TtdCapModule';
import { RombelModule } from './components/modules/RombelModule';
import { MapelKktpModule } from './components/modules/MapelKktpModule';
import { BiodataSiswaModule } from './components/modules/BiodataSiswaModule';
import { PemetaanKompetensiModule } from './components/modules/PemetaanKompetensiModule';
import { InputButirSoalModule } from './components/modules/InputButirSoalModule';
import { AnalisisButirModule } from './components/modules/AnalisisButirModule';
import { RemedialPengayaanModule } from './components/modules/RemedialPengayaanModule';
import { LaporanNilaiAkhirModule } from './components/modules/LaporanNilaiAkhirModule';
import { TargetDayaSerapModule } from './components/modules/TargetDayaSerapModule';
import { SpreadsheetSyncModule } from './components/modules/SpreadsheetSyncModule';
import { LaporanPdfModule } from './components/modules/LaporanPdfModule';
import { PenggunaModule } from './components/modules/PenggunaModule';
import { PetunjukPenggunaanModule } from './components/modules/PetunjukPenggunaanModule';
import {
  ALL_USER_ROLES,
  canAccessTab,
  getDefaultTabForRole,
  isTabReadOnlyForRole,
  ROLE_DEFINITIONS,
  ROLE_LABELS,
} from './lib/rolePermissions';
import type { ActiveTab, UserRole } from './types/siakad';

const SIDEBAR_COLLAPSE_KEY = 'ias_sidebar_collapsed';

const MOBILE_BOTTOM_TABS: {
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Beranda', icon: BarChart3 },
  { id: 'input_butir_soal', label: 'Butir Soal', icon: Grid3X3 },
  { id: 'analisis_butir', label: 'Analisis', icon: FileBarChart2 },
  { id: 'remedial_pengayaan', label: 'Remedial', icon: SlidersHorizontal },
];

const TAB_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Dashboard & Analisis',
  profil: 'Profil Sekolah & Tahun Ajaran',
  ttd_cap: 'Tanda Tangan Digital & Cap Sekolah',
  rombel: 'Manajemen Kelas & Rombel',
  mapel_kktp: 'Mata Pelajaran & Matriks KKTP',
  siswa: 'Biodata Peserta Didik',
  pemetaan_kompetensi: 'Pemetaan Kompetensi (SLM & ASAS)',
  input_butir_soal: 'Input Nilai Berbasis Butir Soal',
  analisis_butir: 'Analisis Butir Soal & Daya Serap',
  remedial_pengayaan: 'Remedial, Pengayaan & Nilai Jadi',
  laporan_nilai_akhir: 'Laporan Nilai Akhir (SLM + ASAS)',
  target_daya_serap: 'Pencapaian Target Kurikulum, Daya Serap & Taraf Serap',
  spreadsheet: 'Integrasi Google Sheets & Excel',
  laporan_pdf: 'Pusat Cetak Laporan PDF',
  pengguna: 'Manajemen Pengguna',
  petunjuk: 'Petunjuk Penggunaan Aplikasi',
};

function getInitialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === 'true';
  } catch {
    return false;
  }
}

const MainWorkspace: React.FC = () => {
  const {
    firebaseUser,
    actualRole,
    effectiveRole,
    isPreviewingRole,
    canPreviewRoles,
    setPreviewRole,
    authReady,
    dataLoading,
    schoolProfile,
    toasts,
    pushToast,
    dismissToast,
  } = useSiakad();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(getInitialSidebarCollapsed);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const visibleMobileBottomTabs = useMemo(() => {
    const allowed = MOBILE_BOTTOM_TABS.filter((t) => canAccessTab(effectiveRole, t.id));
    if (allowed.length >= 4) return allowed.slice(0, 4);
    const extras: {
      id: ActiveTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }[] = [
      { id: 'mapel_kktp', label: 'KKTP', icon: BookOpen },
      { id: 'pemetaan_kompetensi', label: 'ATP/TP', icon: Layers },
      { id: 'target_daya_serap', label: 'Target', icon: Target },
      { id: 'laporan_nilai_akhir', label: 'Nilai Akhir', icon: Award },
      { id: 'spreadsheet', label: 'Sinkron', icon: FileSpreadsheet },
      { id: 'laporan_pdf', label: 'Cetak PDF', icon: Printer },
    ];
    for (const ex of extras) {
      if (allowed.length >= 4) break;
      if (canAccessTab(effectiveRole, ex.id) && !allowed.some((a) => a.id === ex.id)) {
        allowed.push(ex);
      }
    }
    return allowed;
  }, [effectiveRole]);

  useEffect(() => {
    if (!canAccessTab(effectiveRole, activeTab)) {
      setActiveTab(getDefaultTabForRole(effectiveRole));
    }
  }, [effectiveRole, activeTab]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#0B1120] flex items-center justify-center px-6">
        <div className="flex flex-col items-center text-center">
          <SchoolLogo size="lg" schoolName="IAS" className="mb-4" />
          <div className="w-6 h-6 border-2 border-[#1E3A8A] dark:border-[#3B82F6] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400 mt-3">
            Memuat IAS (Integrated Assessment System)...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen />;
  }

  const navigate = (tab: ActiveTab) => {
    if (!canAccessTab(effectiveRole, tab)) {
      pushToast(
        'info',
        `Menu "${TAB_TITLES[tab]}" tidak tersedia untuk peran ${ROLE_LABELS[effectiveRole]}.${
          isPreviewingRole ? ' Klik Keluar Pratinjau untuk mengakses kembali.' : ''
        }`
      );
      return;
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const schoolName = schoolProfile?.namaSekolah || 'IAS';
  const isDrawerMenuActive = !visibleMobileBottomTabs.some((t) => t.id === activeTab);
  const currentRoleDef = ROLE_DEFINITIONS[effectiveRole];
  const isCurrentTabReadOnly = isTabReadOnlyForRole(effectiveRole, activeTab);

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] flex transition-colors duration-200">
      {/* Sneat Collapsible Sidebar (Desktop Fixed + Mobile Offcanvas) */}
      <SneatSidebar
        activeTab={activeTab}
        effectiveRole={effectiveRole}
        canPreviewRoles={canPreviewRoles}
        schoolProfile={schoolProfile}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapse}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={navigate}
      />

      {/* Main Content Wrapper */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-screen transition-[padding] duration-250 ease-out ${
          sidebarCollapsed ? 'lg:pl-[78px]' : 'lg:pl-[260px]'
        }`}
      >
        {/* Floating Rounded Sneat Navbar */}
        <SneatNavbar
          activeTab={activeTab}
          activeTabTitle={TAB_TITLES[activeTab]}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={navigate}
        />

        {/* Responsive Main Content Area */}
        <main className="flex-1 px-3.5 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6 max-w-[1440px] w-full mx-auto">
          {/* Active Role Preview Banner */}
          {isPreviewingRole && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Eye className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-amber-950 dark:text-amber-100">
                    Mode Pratinjau Peran: {currentRoleDef.label}
                    <span className="font-normal text-amber-800 dark:text-amber-300">
                      {' '}
                      · {currentRoleDef.allowedTabs.length} dari{' '}
                      {ROLE_DEFINITIONS.admin.allowedTabs.length} modul aktif
                      {isCurrentTabReadOnly ? ' · Modul ini bersifat tinjauan supervisi' : ''}
                    </span>
                  </p>
                  <p className="text-[11.5px] text-amber-800/90 dark:text-amber-300/90 mt-0.5 leading-snug">
                    {currentRoleDef.tagline}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="Ganti peran pratinjau"
                  value={effectiveRole}
                  onChange={(e) => {
                    const next = e.target.value as UserRole;
                    setPreviewRole(next === actualRole ? null : next);
                  }}
                  className="h-9 px-2.5 text-xs font-semibold bg-white dark:bg-[#1E293B] border border-amber-300 dark:border-amber-700 rounded-lg text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                >
                  {ALL_USER_ROLES.map((rk) => (
                    <option key={rk} value={rk}>
                      {ROLE_LABELS[rk]}
                      {rk === actualRole ? ' (Asli)' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setPreviewRole(null)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Keluar Pratinjau</span>
                </button>
              </div>
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 h-44 sneat-card rounded-xl animate-pulse" />
                <div className="lg:col-span-4 grid grid-cols-2 gap-4">
                  <div className="h-44 sneat-card rounded-xl animate-pulse" />
                  <div className="h-44 sneat-card rounded-xl animate-pulse" />
                </div>
              </div>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 sneat-card rounded-xl animate-pulse" />
                ))}
              </div>
              <div className="h-80 sneat-card rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && <DashboardModule onNavigate={navigate} />}
              {activeTab === 'profil' && <ProfilSekolahModule />}
              {activeTab === 'ttd_cap' && <TtdCapModule onNavigate={navigate} />}
              {activeTab === 'rombel' && <RombelModule />}
              {activeTab === 'mapel_kktp' && <MapelKktpModule />}
              {activeTab === 'siswa' && <BiodataSiswaModule />}
              {activeTab === 'pemetaan_kompetensi' && <PemetaanKompetensiModule />}
              {activeTab === 'input_butir_soal' && <InputButirSoalModule />}
              {activeTab === 'analisis_butir' && <AnalisisButirModule onNavigate={navigate} />}
              {activeTab === 'remedial_pengayaan' && (
                <RemedialPengayaanModule onNavigate={navigate} />
              )}
              {activeTab === 'laporan_nilai_akhir' && (
                <LaporanNilaiAkhirModule onNavigate={navigate} />
              )}
              {activeTab === 'target_daya_serap' && (
                <TargetDayaSerapModule onNavigate={navigate} />
              )}
              {activeTab === 'spreadsheet' && <SpreadsheetSyncModule />}
              {activeTab === 'laporan_pdf' && <LaporanPdfModule onNavigate={navigate} />}
              {activeTab === 'pengguna' && <PenggunaModule onNavigate={navigate} />}
              {activeTab === 'petunjuk' && <PetunjukPenggunaanModule onNavigate={navigate} />}
            </>
          )}
        </main>

        {/* Sneat Footer */}
        <SneatFooter
          schoolName={schoolName}
          effectiveRole={effectiveRole}
          onNavigate={navigate}
        />
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi cepat mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#1E293B]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#334155] pb-safe no-print"
      >
        <div className="grid grid-cols-5 items-center h-[62px] max-w-2xl mx-auto px-1">
          {visibleMobileBottomTabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-[#1E3A8A] dark:text-[#60A5FA] font-semibold'
                    : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] font-medium'
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center rounded-lg px-3 py-1 transition-colors ${
                    active ? 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20' : ''
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                </span>
                <span className="text-[10px] leading-tight tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isDrawerMenuActive || mobileMenuOpen
                ? 'text-[#1E3A8A] dark:text-[#60A5FA] font-semibold'
                : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] font-medium'
            }`}
          >
            <span
              className={`inline-flex items-center justify-center rounded-lg px-3 py-1 transition-colors ${
                isDrawerMenuActive || mobileMenuOpen ? 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20' : ''
              }`}
            >
              <LayoutGrid className="w-[18px] h-[18px] shrink-0" />
            </span>
            <span className="text-[10px] leading-tight tracking-tight whitespace-nowrap">
              Menu
            </span>
          </button>
        </div>
      </nav>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-5 left-3.5 right-3.5 sm:left-auto sm:right-5 z-50 space-y-2 sm:max-w-sm sm:w-full pointer-events-none no-print">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg text-xs font-medium ${
                t.type === 'success'
                  ? 'bg-white dark:bg-[#1E293B] border-[#1E3A8A]/35 dark:border-[#3B82F6]/50 text-[#0F172A] dark:text-[#F8FAFC]'
                  : t.type === 'error'
                  ? 'bg-[#FEF2F2] dark:bg-[#1E293B] border-[#DC2626]/40 dark:border-[#EF4444]/60 text-[#DC2626] dark:text-[#F87171]'
                  : 'bg-white dark:bg-[#1E293B] border-[#E2E8F0] dark:border-[#334155] text-[#0F172A] dark:text-[#F8FAFC]'
              }`}
            >
              <span className="leading-relaxed">{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white shrink-0 p-0.5"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SiakadProvider>
          <MainWorkspace />
        </SiakadProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
