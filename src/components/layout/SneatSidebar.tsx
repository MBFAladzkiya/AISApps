import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  FileSpreadsheet,
  GraduationCap,
  Grid3X3,
  HelpCircle,
  Layers,
  Moon,
  Printer,
  Shield,
  SlidersHorizontal,
  Stamp,
  Sun,
  Target,
  Users,
  X,
} from 'lucide-react';
import { SchoolLogo } from '../SchoolLogo';
import { RolePreviewMenu } from '../RolePreviewMenu';
import { canAccessTab } from '../../lib/rolePermissions';
import { useTheme, type FontScale } from '../../context/ThemeContext';
import type { ActiveTab, SchoolProfile, UserRole } from '../../types/siakad';

const DRAWER_FONT_SCALES: Array<{ id: FontScale; label: string; title: string }> = [
  { id: 'sm', label: 'A-', title: 'Perkecil font (90%)' },
  { id: 'md', label: 'A', title: 'Ukuran normal (100%)' },
  { id: 'lg', label: 'A+', title: 'Perbesar font (115%)' },
];

export interface SidebarNavLeaf {
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface SidebarAccordionNode {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  children: SidebarNavLeaf[];
}

interface SidebarSection {
  sectionLabel: string;
  entries: Array<
    | { type: 'leaf'; item: SidebarNavLeaf }
    | { type: 'accordion'; node: SidebarAccordionNode }
  >;
}

const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    sectionLabel: 'Dashboards',
    entries: [
      {
        type: 'leaf',
        item: { id: 'dashboard', label: 'Dashboard & Analisis', icon: BarChart3 },
      },
    ],
  },
  {
    sectionLabel: 'Manajemen Data',
    entries: [
      {
        type: 'accordion',
        node: {
          key: 'master_data',
          label: 'Master Data',
          icon: Building2,
          children: [
            { id: 'profil', label: 'Profil Sekolah & TA', icon: Building2 },
            { id: 'ttd_cap', label: 'TTD & Cap Sekolah', icon: Stamp },
            { id: 'rombel', label: 'Kelas & Rombel', icon: Users },
            { id: 'mapel_kktp', label: 'Mapel & KKTP (1–6)', icon: BookOpen },
            { id: 'siswa', label: 'Biodata Siswa', icon: GraduationCap },
          ],
        },
      },
    ],
  },
  {
    sectionLabel: 'Penilaian & Laporan',
    entries: [
      {
        type: 'accordion',
        node: {
          key: 'asesmen',
          label: 'Asesmen & Analisis',
          icon: Layers,
          children: [
            { id: 'pemetaan_kompetensi', label: 'Pemetaan SLM & ASAS', icon: Layers },
            { id: 'input_butir_soal', label: 'Input Butir Soal', icon: Grid3X3 },
            { id: 'analisis_butir', label: 'Analisis Butir & Serap', icon: FileBarChart2 },
            { id: 'remedial_pengayaan', label: 'Remedial & Nilai Jadi', icon: SlidersHorizontal },
          ],
        },
      },
      {
        type: 'accordion',
        node: {
          key: 'laporan',
          label: 'Laporan & Ekspor',
          icon: Award,
          children: [
            { id: 'laporan_nilai_akhir', label: 'Laporan Nilai Akhir', icon: Award },
            { id: 'target_daya_serap', label: 'Target & Taraf Serap', icon: Target },
            { id: 'spreadsheet', label: 'Google Sheets & Excel', icon: FileSpreadsheet },
            { id: 'laporan_pdf', label: 'Cetak PDF (F4 / A4)', icon: Printer },
          ],
        },
      },
    ],
  },
  {
    sectionLabel: 'Pengaturan',
    entries: [
      {
        type: 'leaf',
        item: { id: 'pengguna', label: 'Pengguna & Peran', icon: Shield },
      },
      {
        type: 'leaf',
        item: { id: 'petunjuk', label: 'Petunjuk Penggunaan', icon: HelpCircle },
      },
    ],
  },
];

interface SneatSidebarProps {
  activeTab: ActiveTab;
  effectiveRole: UserRole;
  canPreviewRoles: boolean;
  schoolProfile: SchoolProfile | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (tab: ActiveTab) => void;
}

export const SneatSidebar: React.FC<SneatSidebarProps> = ({
  activeTab,
  effectiveRole,
  canPreviewRoles,
  schoolProfile,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onNavigate,
}) => {
  const { isDark, toggleTheme, fontScale, setFontScale } = useTheme();
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({
    master_data: true,
    asesmen: true,
    laporan: true,
  });

  // Filter sections and accordion children based on active role RBAC
  const visibleSections = useMemo(() => {
    return SIDEBAR_SECTIONS.map((section) => {
      const filteredEntries = section.entries
        .map((entry) => {
          if (entry.type === 'leaf') {
            return canAccessTab(effectiveRole, entry.item.id) ? entry : null;
          }
          const allowedChildren = entry.node.children.filter((c) =>
            canAccessTab(effectiveRole, c.id)
          );
          if (allowedChildren.length === 0) return null;
          // If only 1 child is permitted for this role, elevate to direct leaf for zero extra clicks
          if (allowedChildren.length === 1) {
            return { type: 'leaf' as const, item: allowedChildren[0] };
          }
          return {
            type: 'accordion' as const,
            node: { ...entry.node, children: allowedChildren },
          };
        })
        .filter((e): e is NonNullable<typeof e> => Boolean(e));

      return {
        ...section,
        entries: filteredEntries,
      };
    }).filter((s) => s.entries.length > 0);
  }, [effectiveRole]);

  // Automatically expand the accordion that owns the currently active tab
  useEffect(() => {
    for (const section of SIDEBAR_SECTIONS) {
      for (const entry of section.entries) {
        if (
          entry.type === 'accordion' &&
          entry.node.children.some((child) => child.id === activeTab)
        ) {
          setOpenAccordions((prev) =>
            prev[entry.node.key] ? prev : { ...prev, [entry.node.key]: true }
          );
        }
      }
    }
  }, [activeTab]);

  const toggleAccordion = (key: string, isCollapsedDesktop: boolean) => {
    if (isCollapsedDesktop) {
      onToggleCollapse();
      setOpenAccordions((prev) => ({ ...prev, [key]: true }));
      return;
    }
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const schoolName = schoolProfile?.namaSekolah || 'IAS';

  const renderContent = (isDrawer: boolean) => {
    const isCompact = !isDrawer && collapsed;

    return (
      <div className="flex flex-col h-full sneat-sidebar relative select-none text-slate-100">
        {/* Top Brand Area */}
        <div
          className={`min-h-16 py-2 flex items-center shrink-0 border-b border-slate-800/90 ${
            isCompact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            title={schoolName}
            className={`flex items-center gap-3 text-left min-w-0 group cursor-pointer ${
              isCompact ? 'justify-center' : 'flex-1'
            }`}
          >
            <SchoolLogo
              logoUrl={schoolProfile?.logoUrl}
              schoolName={schoolName}
              size={isCompact ? 'sm' : 'md'}
              className="shrink-0 ring-2 ring-white/20 group-hover:ring-[#3B82F6]/60 transition-all"
            />
            {!isCompact && (
              <div className="min-w-0">
                <span className="block font-display font-bold text-[15px] leading-tight tracking-tight text-white truncate">
                  {schoolProfile?.namaSekolah || 'IAS Admin'}
                </span>
                <span className="block text-[11px] font-medium text-slate-400 leading-tight mt-0.5 truncate">
                  Integrated Assessment
                </span>
              </div>
            )}
          </button>

          {isDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="w-9 h-9 -mr-1 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Tutup menu navigasi"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Floating Collapse Toggle (Desktop Only) */}
        {!isDrawer && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Lebarkan Sidebar' : 'Lipat Sidebar'}
            aria-label={collapsed ? 'Lebarkan Sidebar' : 'Lipat Sidebar'}
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-full bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white shadow-sm ring-[5px] ring-[#F1F5F9] dark:ring-[#0B1120] absolute -right-3.5 top-4.5 z-40 transition-all duration-200 cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        )}

        {/* Mobile Drawer Academic Period + Quick Theme & Font Size Strip */}
        {isDrawer && (
          <div className="px-4 py-2.5 bg-slate-900/95 border-b border-slate-800 space-y-2 text-[11px] text-slate-300">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono tabular-nums font-semibold truncate text-slate-200">
                TP {schoolProfile?.tahunPelajaran || '2026/2027'} · {schoolProfile?.semester || 'Gasal'}
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 hover:bg-slate-700 font-medium shrink-0 cursor-pointer"
              >
                {isDark ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[#60A5FA]" />
                )}
                <span>{isDark ? 'Terang' : 'Gelap'}</span>
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-400">
                Ukuran Font
              </span>
              <div
                role="group"
                aria-label="Pengatur ukuran font mobile"
                className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-800 p-0.5 shrink-0"
              >
                {DRAWER_FONT_SCALES.map((opt) => {
                  const active = fontScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFontScale(opt.id)}
                      title={opt.title}
                      aria-pressed={active}
                      className={`px-2 py-1 text-[11px] leading-none rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2563EB] text-white font-semibold'
                          : 'text-slate-300 hover:bg-slate-700 font-medium'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Structured Navigation with Category Headers & Accordion Dropdowns */}
        <nav
          aria-label="Navigasi utama"
          className="flex-1 overflow-y-auto sneat-scroll py-4 px-3 space-y-5"
        >
          {visibleSections.map((section) => (
            <div key={section.sectionLabel}>
              {/* Category Header */}
              {isCompact ? (
                <div className="flex justify-center my-2" aria-hidden="true">
                  <span className="w-6 h-px bg-slate-700/80" />
                </div>
              ) : (
                <div className="flex items-center gap-2 px-3 mb-2">
                  <span className="w-3 h-px bg-slate-700" aria-hidden="true" />
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {section.sectionLabel}
                  </p>
                </div>
              )}

              <div className="space-y-1">
                {section.entries.map((entry) => {
                  if (entry.type === 'leaf') {
                    const { item } = entry;
                    const Icon = item.icon;
                    const active = activeTab === item.id;

                    return (
                      <div key={item.id} className="relative">
                        <button
                          type="button"
                          onClick={() => onNavigate(item.id)}
                          title={isCompact ? item.label : undefined}
                          className={`w-full flex items-center ${
                            isCompact ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2.5'
                          } text-[13.5px] rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#1E3A8A] text-white font-semibold shadow-xs'
                              : 'text-slate-300 hover:text-white hover:bg-slate-800/80 font-medium'
                          }`}
                        >
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 ${
                              active ? 'text-white' : 'text-slate-400'
                            }`}
                          />
                          {!isCompact && <span className="truncate">{item.label}</span>}
                        </button>
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute -right-3 top-1.5 bottom-1.5 w-1 rounded-l-full bg-[#DC2626] dark:bg-[#EF4444]"
                          />
                        )}
                      </div>
                    );
                  }

                  // Accordion Group
                  const { node } = entry;
                  const ParentIcon = node.icon;
                  const hasActiveChild = node.children.some((child) => child.id === activeTab);
                  const isOpen = Boolean(openAccordions[node.key]) && !isCompact;

                  return (
                    <div key={node.key} className="space-y-1">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => toggleAccordion(node.key, isCompact)}
                          title={isCompact ? node.label : undefined}
                          aria-expanded={isOpen}
                          className={`w-full flex items-center ${
                            isCompact
                              ? 'justify-center px-0 py-2.5'
                              : 'justify-between gap-2.5 px-3.5 py-2.5'
                          } text-[13.5px] rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                            hasActiveChild
                              ? 'bg-[#1E3A8A]/85 text-white font-semibold'
                              : 'text-slate-300 hover:text-white hover:bg-slate-800/80 font-medium'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <ParentIcon
                              className={`w-[18px] h-[18px] shrink-0 ${
                                hasActiveChild ? 'text-white' : 'text-slate-400'
                              }`}
                            />
                            {!isCompact && <span className="truncate">{node.label}</span>}
                          </span>
                          {!isCompact && (
                            <ChevronDown
                              className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                                isOpen ? 'rotate-180' : ''
                              } ${hasActiveChild ? 'text-white' : 'text-slate-400'}`}
                            />
                          )}
                        </button>
                        {hasActiveChild && isCompact && (
                          <span
                            aria-hidden="true"
                            className="absolute -right-3 top-1.5 bottom-1.5 w-1 rounded-l-full bg-[#DC2626] dark:bg-[#EF4444]"
                          />
                        )}
                      </div>

                      {/* Accordion Submenu Items */}
                      {isOpen && (
                        <div className="pl-3 space-y-0.5 pt-0.5">
                          {node.children.map((child) => {
                            const active = activeTab === child.id;
                            return (
                              <div key={child.id} className="relative">
                                <button
                                  type="button"
                                  onClick={() => onNavigate(child.id)}
                                  className={`w-full flex items-center gap-3 pl-3.5 pr-3 py-2 text-[13px] rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                                    active
                                      ? 'bg-[#1E3A8A] text-white font-semibold shadow-2xs'
                                      : 'text-slate-300 hover:text-white hover:bg-slate-800/75 font-medium'
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 transition-all ${
                                      active
                                        ? 'bg-[#EF4444] ring-[3px] ring-[#EF4444]/30'
                                        : 'bg-slate-500'
                                    }`}
                                  />
                                  <span className="truncate">{child.label}</span>
                                </button>
                                {active && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute -right-3 top-1.5 bottom-1.5 w-1 rounded-l-full bg-[#DC2626] dark:bg-[#EF4444]"
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Role Preview Switch (Expanded Sidebar / Drawer) */}
        {canPreviewRoles && !isCompact && (
          <div className="p-3 border-t border-slate-800 shrink-0">
            <RolePreviewMenu
              variant="sidebar"
              onRoleSelected={onCloseMobile}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Fixed Desktop Institutional Navy Sidebar */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 border-r border-slate-800/90 dark:border-[#334155]/80 transition-[width] duration-250 ease-out ${
          collapsed ? 'w-[78px]' : 'w-[260px]'
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile & Tablet Offcanvas Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0B1120]/70 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <aside className="relative w-[280px] max-w-[85vw] h-full shadow-2xl z-10">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
