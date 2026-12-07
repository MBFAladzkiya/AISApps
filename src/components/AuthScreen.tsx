import React, { useState } from 'react';
import { BookOpenCheck, FileSpreadsheet, Moon, Printer, Sun, Users } from 'lucide-react';
import { useSiakad } from '../context/SiakadContext';
import { useTheme } from '../context/ThemeContext';
import { AuthPopupError, FIREBASE_AUTH_SETTINGS_URL } from '../lib/firebase';
import { DEFAULT_SCHOOL_LOGO_SRC, SchoolLogo } from './SchoolLogo';

export const AuthScreen: React.FC = () => {
  const { handleSignIn } = useSiakad();
  const { isDark, toggleTheme } = useTheme();
  const [signingIn, setSigningIn] = useState(false);
  const [notice, setNotice] = useState<{
    kind: 'info' | 'error';
    text: string;
    code?: string;
  } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const onLoginClick = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setNotice(null);
    try {
      await handleSignIn();
    } catch (err) {
      if (err instanceof AuthPopupError && err.cancelled) {
        setNotice({ kind: 'info', text: err.message, code: err.code });
      } else {
        setNotice({
          kind: 'error',
          code: err instanceof AuthPopupError ? err.code : undefined,
          text:
            err instanceof Error
              ? err.message
              : 'Gagal masuk dengan akun Google. Pastikan jendela pop-up tidak diblokir.',
        });
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#0B1120] grid grid-cols-1 lg:grid-cols-12 transition-colors">
      {/* Left Column: Deep Navy Institutional Hero */}
      <div className="relative lg:col-span-7 bg-[#0F172A] overflow-hidden flex flex-col justify-between min-h-[260px] sm:min-h-[320px] lg:min-h-screen">
        {!imgFailed ? (
          <img
            src="/assets/aistudio/ASSESMENT_a98c7722.png"
            alt="Suasana ceria peserta didik mengikuti asesmen sekolah"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1E3A8A] via-[#0F172A] to-[#0B1120]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120]/95 via-[#0F172A]/75 to-[#1E3A8A]/45" />
        {/* Top Institutional Red Brand Accent Line */}
        <div className="relative z-10 h-1 w-full bg-[#DC2626]" />

        <div className="relative z-10 p-6 sm:p-8 lg:p-12 flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-3 text-white">
            <SchoolLogo
              logoUrl={DEFAULT_SCHOOL_LOGO_SRC}
              size="md"
              schoolName="SD Muhammadiyah Bilingual Full Day School Al Adzkiya"
              className="border-white/25 shadow-md"
            />
            <div>
              <span className="block font-display font-bold text-base sm:text-lg tracking-tight leading-tight">
                IAS (Integrated Assessment System)
              </span>
              <span className="block text-[11px] text-navy-200 font-medium mt-0.5">
                Kurikulum Merdeka · Jenjang SD / MI
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
            className="lg:hidden min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl bg-white/15 backdrop-blur-md border border-white/20 text-white hover:bg-white/25 transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="relative z-10 p-6 sm:p-8 lg:p-12 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight tracking-tight">
            Sistem Informasi Penilaian &amp; Analisis Hasil Belajar Terpadu
          </h1>

          <div className="mt-6 sm:mt-8 pt-5 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-3.5 text-xs text-slate-200">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-navy-300 shrink-0" />
              <span>Multi-User Realtime</span>
            </div>
            <div className="flex items-center gap-2">
              <BookOpenCheck className="w-4 h-4 text-navy-300 shrink-0" />
              <span>Matriks KKTP 1–6</span>
            </div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-navy-300 shrink-0" />
              <span>Google Sheets &amp; Excel</span>
            </div>
            <div className="flex items-center gap-2">
              <Printer className="w-4 h-4 text-navy-300 shrink-0" />
              <span>Cetak PDF F4 &amp; A4</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Clean Sign-in Panel */}
      <div className="relative lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-white dark:bg-[#1E293B] border-t lg:border-t-0 lg:border-l border-[#E2E8F0] dark:border-[#334155]">
        <button
          type="button"
          onClick={toggleTheme}
          title={isDark ? 'Aktifkan Light Mode' : 'Aktifkan Dark Mode'}
          aria-label={isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
          className="hidden lg:inline-flex items-center gap-2 absolute top-6 right-6 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0B1120] text-xs font-medium text-[#475569] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#334155] transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#1E3A8A]" />}
          <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        </button>

        <div className="w-full max-w-md">
          <div className="flex items-center gap-3.5 mb-6">
            <SchoolLogo
              logoUrl={DEFAULT_SCHOOL_LOGO_SRC}
              size="lg"
              schoolName="SD Muhammadiyah Bilingual Full Day School Al Adzkiya"
            />
            <div>
              <p className="text-xs font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                Portal Pendidik &amp; Admin
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
                Masuk Ruang Kerja Sekolah
              </h2>
            </div>
          </div>

          <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
            Gunakan akun Google resmi sekolah atau akun pendidik Anda untuk mengelola Master Data, menginput skor butir soal, analisis daya serap, dan menyinkronkan Spreadsheet.
          </p>

          {notice && (
            <div
              className={`mt-5 p-3.5 rounded-xl border text-xs leading-relaxed space-y-2.5 ${
                notice.kind === 'info'
                  ? 'bg-[#F8FAFC] dark:bg-[#0B1120] border-[#E2E8F0] dark:border-[#334155] text-[#475569] dark:text-slate-200'
                  : 'bg-[#FEF2F2] dark:bg-red-950/50 border-red-200 dark:border-red-900/70 text-[#DC2626] dark:text-[#EF4444]'
              }`}
            >
              <p>{notice.text}</p>
              {notice.code === 'auth/unauthorized-domain' && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined' && navigator.clipboard) {
                        void navigator.clipboard.writeText(window.location.hostname);
                      }
                    }}
                    className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-red-300 dark:border-red-800 font-mono text-[11px] font-semibold hover:bg-white dark:hover:bg-slate-900 transition-colors"
                  >
                    Salin Domain: {typeof window !== 'undefined' ? window.location.hostname : ''}
                  </button>
                  <a
                    href={FIREBASE_AUTH_SETTINGS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center font-semibold underline hover:opacity-80"
                  >
                    Buka Authorized Domains Firebase Console →
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="mt-7">
            <button
              type="button"
              onClick={onLoginClick}
              disabled={signingIn}
              className="gsi-material-button w-full"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {signingIn ? 'Menghubungkan Akun Google...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-[#E2E8F0] dark:border-[#334155] space-y-3 text-xs text-[#64748B] dark:text-slate-400">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
              <span className="text-[#0F172A] dark:text-[#F8FAFC] font-medium">
                Integrasi Spreadsheet
              </span>
              <span>Izin Google Sheets diaktifkan saat sinkronisasi</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
              <span className="text-[#0F172A] dark:text-[#F8FAFC] font-medium">
                Keamanan Data Siswa
              </span>
              <span>Terisolasi per ruang kerja &amp; peran staf</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
