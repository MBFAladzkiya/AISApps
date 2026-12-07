import React, { useEffect, useState } from 'react';

export const DEFAULT_SCHOOL_LOGO_SRC = '/assets/aistudio/LOGO_ALADZKIYA_BARU_fbf292e5.png';

interface SchoolLogoProps {
  logoUrl?: string;
  schoolName?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SchoolLogoProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg p-0.5',
  sm: 'w-9 h-9 rounded-xl p-0.5',
  md: 'w-11 h-11 rounded-xl p-1',
  lg: 'w-14 h-14 rounded-2xl p-1',
  xl: 'w-20 h-20 rounded-2xl p-1.5',
};

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  logoUrl,
  schoolName = 'Logo Sekolah',
  size = 'md',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const src = logoUrl && logoUrl.trim().length > 0 ? logoUrl : DEFAULT_SCHOOL_LOGO_SRC;

  useEffect(() => {
    setImgError(false);
  }, [src]);

  return (
    <div
      className={`inline-flex items-center justify-center bg-white dark:bg-slate-100 border border-slate-200/90 dark:border-slate-700 shadow-xs overflow-hidden shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imgError ? (
        <img
          src={src}
          alt={`Logo ${schoolName}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain rounded-[inherit]"
        />
      ) : (
        <svg
          viewBox="0 0 48 48"
          aria-label={`Logo ${schoolName}`}
          className="w-full h-full text-navy-800"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M24 4L40 10V23C40 33.2 33.1 41.3 24 44C14.9 41.3 8 33.2 8 23V10L24 4Z"
            fill="#0f2952"
            fillOpacity="0.12"
            stroke="#0f2952"
            strokeWidth="2.5"
          />
          <path
            d="M15 19.5C18.5 18 21.5 18.8 24 21C26.5 18.8 29.5 18 33 19.5V31C29.5 29.6 26.5 30.3 24 32.5C21.5 30.3 18.5 29.6 15 31V19.5Z"
            stroke="#0f2952"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M24 21V32.5" stroke="#0f2952" strokeWidth="2.2" />
        </svg>
      )}
    </div>
  );
};
