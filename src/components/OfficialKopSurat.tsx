import React from 'react';
import { DEFAULT_SCHOOL_LOGO_SRC } from './SchoolLogo';

interface OfficialKopSuratProps {
  logoUrl?: string;
  compact?: boolean;
}

export const OfficialKopSurat: React.FC<OfficialKopSuratProps> = ({
  logoUrl,
  compact = false,
}) => {
  const resolvedLogo = logoUrl && logoUrl.trim() ? logoUrl : DEFAULT_SCHOOL_LOGO_SRC;

  return (
    <div
      className="w-full bg-white text-black select-text"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      <div
        className={`flex items-center justify-center ${
          compact ? 'gap-3 sm:gap-5 px-2 pt-1 pb-2.5' : 'gap-4 sm:gap-6 px-3 pt-1 pb-3'
        }`}
      >
        <img
          src={resolvedLogo}
          alt="Logo SD MBF Al Adzkiya"
          className={`${
            compact ? 'w-[72px] h-[72px] sm:w-[86px] sm:h-[86px]' : 'w-[86px] h-[86px] sm:w-[96px] sm:h-[96px]'
          } object-contain shrink-0`}
        />
        <div className="text-center leading-tight min-w-0">
          <p className={compact ? 'text-[12px] sm:text-[13.5px] tracking-[0.01em]' : 'text-[13px] sm:text-[15px] tracking-[0.01em]'}>
            MAJELIS PENDIDIKAN DASAR &nbsp;MENENGAH
          </p>
          <p className={`${compact ? 'text-[12px] sm:text-[13.5px]' : 'text-[13px] sm:text-[15px]'} mt-[1px]`}>
            DAN PENDIDIKAN NON FORMAL
          </p>
          <p className={`${compact ? 'text-[12px] sm:text-[13.5px]' : 'text-[13px] sm:text-[15px]'} mt-[1px]`}>
            PIMPINAN CABANG MUHAMMADIYAH WONOSOBO
          </p>
          <p
            className={`font-bold tracking-[0.01em] ${
              compact ? 'text-[16px] sm:text-[18px] mt-1' : 'text-[18px] sm:text-[20px] mt-1'
            }`}
          >
            SD MBF AL ADZKIYA
          </p>
          <p className={compact ? 'text-[10px] sm:text-[11px] mt-1' : 'text-[10.5px] sm:text-[11.5px] mt-1'}>
            Jl. Pasukan Ronggolawe, Pagerkukuh, Wonosobo 56311
          </p>
          <p className={compact ? 'text-[9.5px] sm:text-[10.5px] mt-[2px]' : 'text-[10px] sm:text-[11px] mt-[2px]'}>
            Telepon/ WA : &nbsp;0851 9466 8668, email :{' '}
            <span className="text-[#0000ff] underline">sdmbfaladzkiya@gmail.com</span>, web :{' '}
            www.mbfaladzkiya.sch.id
          </p>
        </div>
      </div>

      {/* Double Steel-Navy Rule (#1F497D) matching Profil_Sekolah_A4_86130973.pdf */}
      <div className="w-full pt-0.5">
        <div className="border-t-[1.6px] border-[#1f497d]" />
        <div className="border-t-[1.6px] border-[#1f497d] mt-[2.5px]" />
      </div>
    </div>
  );
};
