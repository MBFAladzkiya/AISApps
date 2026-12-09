import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Building2,
  CheckCheck,
  GraduationCap,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Stamp,
  Sun,
  X,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import { useTheme, type FontScale } from '../../context/ThemeContext';
import { RolePreviewMenu } from '../RolePreviewMenu';
import { canAccessTab, ROLE_LABELS } from '../../lib/rolePermissions';
import { getKktpKey, type ActiveTab } from '../../types/siakad';

const FONT_SCALE_OPTIONS: Array<{
  id: FontScale;
  label: string;
  title: string;
}> = [
  { id: 'sm', label: 'A-', title: 'Perkecil ukuran font (90%)' },
  { id: 'md', label: 'A', title: 'Ukuran font normal (100%)' },
  { id: 'lg', label: 'A+', title: 'Perbesar ukuran font (115%)' },
];

interface SearchableTabItem {
  id: ActiveTab;
  label: string;
  keywords: string;
}

const SEARCHABLE_TABS: SearchableTabItem[] = [
  { id: 'dashboard', label: 'Dashboard & Analisis', keywords: 'beranda ringkasan statistik grafik kpi' },
  { id: 'profil', label: 'Profil Sekolah & Tahun Ajaran', keywords: 'identitas npsn logo kepala sekolah' },
  { id: 'ttd_cap', label: 'TTD & Cap Sekolah', keywords: 'tanda tangan digital stempel pengesahan' },
  { id: 'rombel', label: 'Kelas & Rombel', keywords: 'rombongan belajar wali kelas tingkat' },
  { id: 'mapel_kktp', label: 'Mapel & KKTP (1–6)', keywords: 'mata pelajaran kurikulum kktp kkm' },
  { id: 'siswa', label: 'Biodata Peserta Didik', keywords: 'murid nisn data siswa kelas' },
  { id: 'pemetaan_kompetensi', label: 'Pemetaan SLM & ASAS', keywords: 'atp lm tp lingkup materi tujuan pembelajaran' },
  { id: 'input_butir_soal', label: 'Input Butir Soal', keywords: 'nilai skor slm asas pg esay uraian pilihan ganda kompleks' },
  { id: 'analisis_butir', label: 'Analisis Butir & Daya Serap', keywords: 'kesukaran peta kesalahan soal' },
  { id: 'remedial_pengayaan', label: 'Remedial & Nilai Jadi', keywords: 'katrol r1 r2 pengayaan tuntas' },
  { id: 'laporan_nilai_akhir', label: 'Laporan Nilai Akhir (SLM + ASAS)', keywords: 'leger tp tertinggi terendah kumulatif' },
  { id: 'target_daya_serap', label: 'Target & Taraf Serap Kurikulum', keywords: 'ptk daya serap regulasi permendikbud' },
  { id: 'spreadsheet', label: 'Google Sheets & Excel', keywords: 'sinkronisasi ekspor xlsx spreadsheet' },
  { id: 'laporan_pdf', label: 'Cetak PDF (F4 / A4)', keywords: 'print rapor dokumen pengesahan' },
  { id: 'pengguna', label: 'Pengguna & Peran', keywords: 'user role akses admin guru kepsek' },
  { id: 'petunjuk', label: 'Petunjuk Penggunaan', keywords: 'bantuan panduan dokumentasi faq' },
];

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  targetTab: ActiveTab;
  tone: 'warning' | 'info' | 'primary';
}

interface SneatNavbarProps {
  activeTab: ActiveTab;
  activeTabTitle: string;
  onOpenMobileMenu: () => void;
  onNavigate: (tab: ActiveTab) => void;
}

export const SneatNavbar: React.FC<SneatNavbarProps> = ({
  activeTab,
  activeTabTitle,
  onOpenMobileMenu,
  onNavigate,
}) => {
  const {
    firebaseUser,
    currentUserProfile,
    effectiveRole,
    isPreviewingRole,
    canPreviewRoles,
    schoolProfile,
    signatureSettings,
    rombels,
    subjects,
    students,
    itemAssessments,
    handleSignOut,
  } = useSiakad();
  const { isDark, toggleTheme, fontScale, setFontScale } = useTheme();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);

  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Close popovers on outside click / Escape + Ctrl+K shortcut for quick search
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Build real workspace notifications from live Firestore state
  const notifications = useMemo<NotificationItem[]>(() => {
    const list: NotificationItem[] = [];

    if (!schoolProfile?.namaSekolah && canAccessTab(effectiveRole, 'profil')) {
      list.push({
        id: 'missing_profile',
        title: 'Profil Sekolah Belum Lengkap',
        description: 'Lengkapi identitas, NPSN, dan logo sekolah untuk kop laporan resmi.',
        targetTab: 'profil',
        tone: 'warning',
      });
    }

    if (rombels.length === 0 && canAccessTab(effectiveRole, 'rombel')) {
      list.push({
        id: 'missing_rombel',
        title: 'Belum Ada Kelas & Rombel',
        description: 'Tambahkan rombongan belajar agar siswa dan penilaian dapat dipetakan.',
        targetTab: 'rombel',
        tone: 'info',
      });
    }

    if (subjects.length === 0 && canAccessTab(effectiveRole, 'mapel_kktp')) {
      list.push({
        id: 'missing_mapel',
        title: 'Matriks Mapel & KKTP Kosong',
        description: 'Atur mata pelajaran aktif beserta KKTP jenjang 1–6.',
        targetTab: 'mapel_kktp',
        tone: 'info',
      });
    }

    // Count below-KKTP entries across itemAssessments
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    let remedialCount = 0;
    itemAssessments.forEach((ia) => {
      const totalMax = ia.questions.reduce((acc, q) => acc + (Number(q.skorMax) || 0), 0);
      if (totalMax <= 0) return;
      const subj = subjectMap.get(ia.subjectId);
      const kktp = subj ? Number(subj.kktpPerJenjang[getKktpKey(ia.tingkat)]) || 75 : 75;
      Object.values(ia.studentScores || {}).forEach((qScores) => {
        if (!qScores || Object.keys(qScores).length === 0) return;
        const obtained = ia.questions.reduce(
          (sum, q) => sum + (Number(qScores[String(q.no)]) || 0),
          0
        );
        const pct = (obtained / totalMax) * 100;
        if (pct < kktp) remedialCount += 1;
      });
    });

    if (remedialCount > 0 && canAccessTab(effectiveRole, 'remedial_pengayaan')) {
      list.push({
        id: `remedial_${remedialCount}`,
        title: `${remedialCount} Nilai Memerlukan Remedial`,
        description: 'Terdapat capaian peserta didik di bawah KKTP jenjang yang siap ditindaklanjuti.',
        targetTab: 'remedial_pengayaan',
        tone: 'warning',
      });
    }

    if (
      schoolProfile &&
      !signatureSettings?.stamp?.imageDataUrl &&
      canAccessTab(effectiveRole, 'ttd_cap')
    ) {
      list.push({
        id: 'digital_stamp',
        title: 'Atur TTD Digital & Cap Sekolah',
        description: 'Unggah tanda tangan dan stempel resmi untuk pengesahan otomatis PDF.',
        targetTab: 'ttd_cap',
        tone: 'primary',
      });
    }

    if (list.length === 0 && canAccessTab(effectiveRole, 'laporan_pdf')) {
      list.push({
        id: 'ready_pdf',
        title: 'Data Siap Dicetak ke PDF',
        description: `Semester ${schoolProfile?.semester || 'Gasal'} TP ${schoolProfile?.tahunPelajaran || '2026/2027'} terpantau lengkap.`,
        targetTab: 'laporan_pdf',
        tone: 'primary',
      });
    }

    return list;
  }, [schoolProfile, signatureSettings, rombels.length, subjects, itemAssessments, effectiveRole]);

  const unreadCount = notifications.filter((n) => !readNotifIds.includes(n.id)).length;

  // Live search results across accessible menus, subjects, and students
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const accessibleTabs = SEARCHABLE_TABS.filter((t) => canAccessTab(effectiveRole, t.id));
    if (!q) {
      return {
        tabs: accessibleTabs.slice(0, 6),
        subjects: [] as typeof subjects,
        students: [] as typeof students,
      };
    }

    const matchedTabs = accessibleTabs
      .filter(
        (t) =>
          t.label.toLowerCase().includes(q) || t.keywords.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedSubjects = canAccessTab(effectiveRole, 'mapel_kktp')
      ? subjects
          .filter(
            (s) =>
              s.namaMapel.toLowerCase().includes(q) ||
              s.kodeMapel.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];

    const matchedStudents = canAccessTab(effectiveRole, 'siswa')
      ? students
          .filter(
            (st) =>
              st.namaLengkap.toLowerCase().includes(q) ||
              (st.nisn && st.nisn.toLowerCase().includes(q)) ||
              (st.rombelNama && st.rombelNama.toLowerCase().includes(q))
          )
          .slice(0, 4)
      : [];

    return {
      tabs: matchedTabs,
      subjects: matchedSubjects,
      students: matchedStudents,
    };
  }, [searchQuery, effectiveRole, subjects, students]);

  const hasAnySearchResult =
    searchResults.tabs.length > 0 ||
    searchResults.subjects.length > 0 ||
    searchResults.students.length > 0;

  const displayName =
    currentUserProfile?.displayName || firebaseUser?.displayName || 'Pengguna';
  const userEmail = currentUserProfile?.email || firebaseUser?.email || '';
  const userInitial = displayName.trim().charAt(0).toUpperCase() || 'P';

  const handleJump = (tab: ActiveTab) => {
    onNavigate(tab);
    setSearchOpen(false);
    setSearchQuery('');
    setNotifOpen(false);
    setProfileOpen(false);
  };

  return (
    <div className="sticky top-0 z-20 px-3.5 sm:px-6 lg:px-8 pt-3 sm:pt-4 no-print">
      <header className="sneat-navbar backdrop-blur-md rounded-xl min-h-14 sm:min-h-16 py-1.5 px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Mobile Hamburger + Quick Search Bar */}
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden w-10 h-10 -ml-1 flex items-center justify-center rounded-lg text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/60 transition-colors shrink-0 cursor-pointer"
            aria-label="Buka menu navigasi"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Quick Search Bar */}
          <div ref={searchRef} className="relative flex-1 max-w-md min-w-0">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#F1F5F9] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#334155] focus-within:border-[#1E3A8A] dark:focus-within:border-[#3B82F6] focus-within:bg-white dark:focus-within:bg-[#0F172A] transition-all">
              <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Cari menu, mapel, siswa..."
                aria-label="Pencarian cepat"
                className="w-full bg-transparent text-xs sm:text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:outline-none min-w-0"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white p-0.5 shrink-0 cursor-pointer"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium text-[#64748B] dark:text-slate-400 border border-[#CBD5E1] dark:border-[#334155] rounded">
                  Ctrl+K
                </kbd>
              )}
            </div>

            {/* Live Quick Search Popover */}
            {searchOpen && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] rounded-xl shadow-xl overflow-hidden z-50">
                <div className="max-h-[360px] overflow-y-auto sneat-scroll p-2 space-y-2">
                  {!hasAnySearchResult ? (
                    <div className="py-6 px-4 text-center text-xs text-[#64748B] dark:text-slate-400">
                      Tidak ditemukan hasil untuk &ldquo;{searchQuery}&rdquo;
                    </div>
                  ) : (
                    <>
                      {searchResults.tabs.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            {searchQuery ? 'Modul & Menu' : 'Navigasi Cepat'}
                          </p>
                          <div className="space-y-0.5">
                            {searchResults.tabs.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleJump(item.id)}
                                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  activeTab === item.id
                                    ? 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 text-[#1E3A8A] dark:text-[#60A5FA] font-semibold'
                                    : 'text-[#0F172A] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/60'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                                <span className="text-[10px] text-[#64748B] dark:text-slate-400 shrink-0">
                                  Buka
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {searchResults.subjects.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Mata Pelajaran
                          </p>
                          <div className="space-y-0.5">
                            {searchResults.subjects.map((subj) => (
                              <button
                                key={subj.id}
                                type="button"
                                onClick={() => handleJump('mapel_kktp')}
                                className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-[#0F172A] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/60 flex items-center gap-2.5 transition-colors cursor-pointer"
                              >
                                <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-[#60A5FA] shrink-0" />
                                <span className="font-medium truncate">{subj.namaMapel}</span>
                                <span className="ml-auto font-mono text-[10.5px] text-[#64748B] dark:text-slate-400">
                                  {subj.kodeMapel}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {searchResults.students.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                            Peserta Didik
                          </p>
                          <div className="space-y-0.5">
                            {searchResults.students.map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => handleJump('siswa')}
                                className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-[#0F172A] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/60 flex items-center gap-2.5 transition-colors cursor-pointer"
                              >
                                <GraduationCap className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-[#60A5FA] shrink-0" />
                                <span className="font-medium truncate">{st.namaLengkap}</span>
                                <span className="ml-auto text-[10.5px] text-[#64748B] dark:text-slate-400 shrink-0">
                                  {st.rombelNama || `Kls ${st.tingkat}`}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Current Module Context on Extra-Large Screens */}
          <div className="hidden 2xl:flex items-center gap-2 pl-2 border-l border-[#E2E8F0] dark:border-[#334155] min-w-0">
            <span className="text-xs font-medium text-[#475569] dark:text-slate-300 truncate max-w-[220px]">
              {activeTabTitle}
            </span>
          </div>
        </div>

        {/* Right: Role Preview + Font Size (A- / A / A+) + Theme Toggle + Notifications + User Profile Dropdown */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {canPreviewRoles && (
            <div className="hidden md:block shrink-0">
              <RolePreviewMenu variant="header" />
            </div>
          )}

          {/* Font Size Switcher (A- / A / A+) */}
          <div
            role="group"
            aria-label="Pengatur ukuran font"
            className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#0B1120] p-0.5 shrink-0"
          >
            {FONT_SCALE_OPTIONS.map((option) => {
              const active = fontScale === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setFontScale(option.id)}
                  title={option.title}
                  aria-label={option.title}
                  aria-pressed={active}
                  className={`px-1.5 sm:px-2 py-1 text-[11px] sm:text-[12px] leading-none rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white font-semibold shadow-2xs'
                      : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 font-medium'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {/* Dark / Light Mode Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Aktifkan Light Mode' : 'Aktifkan Dark Mode'}
            aria-label={isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 transition-colors shrink-0 cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-[19px] h-[19px] text-amber-400" />
            ) : (
              <Moon className="w-[19px] h-[19px] text-[#1E3A8A]" />
            )}
          </button>

          {/* Notifications Dropdown with Live Red Alert Badge */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              title="Notifikasi"
              aria-label="Buka notifikasi"
              aria-expanded={notifOpen}
              className="relative w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 transition-colors shrink-0 cursor-pointer"
            >
              <Bell className="w-[19px] h-[19px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#DC2626] dark:bg-[#EF4444] text-white font-mono text-[10px] font-bold flex items-center justify-center leading-none ring-2 ring-white dark:ring-[#1E293B]">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                role="dialog"
                aria-label="Daftar Notifikasi"
                className="absolute right-0 top-full mt-2 w-[310px] sm:w-[350px] bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] rounded-xl shadow-xl overflow-hidden z-50"
              >
                <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#334155] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Notifikasi
                    </span>
                    {unreadCount > 0 && (
                      <span className="text-[11px] font-mono font-semibold text-[#DC2626] dark:text-[#EF4444]">
                        {unreadCount} baru
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setReadNotifIds(notifications.map((n) => n.id))}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Tandai dibaca</span>
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[#E2E8F0]/70 dark:divide-[#334155]/70 max-h-[320px] overflow-y-auto sneat-scroll">
                  {notifications.map((item) => {
                    const isRead = readNotifIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setReadNotifIds((prev) =>
                            prev.includes(item.id) ? prev : [...prev, item.id]
                          );
                          handleJump(item.targetTab);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/50 transition-colors flex items-start gap-3 cursor-pointer ${
                          isRead ? 'opacity-70' : ''
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            item.tone === 'warning'
                              ? 'bg-[#FEF2F2] dark:bg-red-950/50 text-[#DC2626] dark:text-[#EF4444]'
                              : item.tone === 'info'
                              ? 'bg-[#F1F5F9] dark:bg-[#334155] text-[#475569] dark:text-slate-200'
                              : 'bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 text-[#1E3A8A] dark:text-[#60A5FA]'
                          }`}
                        >
                          <AlertCircle className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {item.title}
                            </p>
                            {!isRead && (
                              <span
                                aria-hidden="true"
                                className="w-2 h-2 rounded-full bg-[#DC2626] dark:bg-[#EF4444] shrink-0"
                              />
                            )}
                          </div>
                          <p className="text-[11.5px] text-[#64748B] dark:text-slate-400 mt-0.5 leading-snug">
                            {item.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* User Profile Dropdown */}
          <div ref={profileRef} className="relative pl-1">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-label="Menu profil pengguna"
              aria-expanded={profileOpen}
              className="flex items-center gap-2.5 rounded-xl p-1 pr-1.5 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full bg-[#1E3A8A] dark:bg-[#2563EB] text-white font-display font-bold text-xs flex items-center justify-center shadow-xs shrink-0">
                {userInitial}
              </div>
              <div className="hidden md:block text-left min-w-0 max-w-[140px]">
                <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-tight truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-tight mt-0.5 truncate">
                  {ROLE_LABELS[effectiveRole]}
                  {isPreviewingRole ? ' · Pratinjau' : ''}
                </p>
              </div>
            </button>

            {profileOpen && (
              <div
                role="menu"
                aria-label="Menu Akun"
                className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] rounded-xl shadow-xl overflow-hidden z-50"
              >
                {/* User Identity Header */}
                <div className="px-4 py-3.5 border-b border-[#E2E8F0] dark:border-[#334155] flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#1E3A8A] dark:bg-[#2563EB] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                    {userInitial}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {displayName}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-slate-300 truncate">
                      {ROLE_LABELS[effectiveRole]}
                    </p>
                    {userEmail && (
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                        {userEmail}
                      </p>
                    )}
                  </div>
                </div>

                {/* Profile & Settings Actions */}
                <div className="p-1.5 space-y-0.5">
                  {canAccessTab(effectiveRole, 'profil') && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleJump('profil')}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#0F172A] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 transition-colors cursor-pointer"
                    >
                      <Building2 className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                      <span>Profil Saya &amp; Sekolah</span>
                    </button>
                  )}

                  {canAccessTab(effectiveRole, 'ttd_cap') && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleJump('ttd_cap')}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#0F172A] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 transition-colors cursor-pointer"
                    >
                      <Stamp className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                      <span>Pengaturan TTD &amp; Cap</span>
                    </button>
                  )}

                  {canAccessTab(effectiveRole, 'pengguna') && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleJump('pengguna')}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#0F172A] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 transition-colors cursor-pointer"
                    >
                      <Shield className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                      <span>Pengaturan Pengguna</span>
                    </button>
                  )}

                  {!canAccessTab(effectiveRole, 'profil') &&
                    !canAccessTab(effectiveRole, 'pengguna') && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleJump('dashboard')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#0F172A] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 transition-colors cursor-pointer"
                      >
                        <Settings className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                        <span>Ringkasan Akun</span>
                      </button>
                    )}

                  {canAccessTab(effectiveRole, 'petunjuk') && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleJump('petunjuk')}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#0F172A] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155]/70 transition-colors cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-[#64748B] dark:text-slate-400" />
                      <span>Bantuan &amp; Petunjuk</span>
                    </button>
                  )}
                </div>

                {/* Sign Out */}
                <div className="p-1.5 border-t border-[#E2E8F0] dark:border-[#334155]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      void handleSignOut();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Keluar</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
    </div>
  );
};
