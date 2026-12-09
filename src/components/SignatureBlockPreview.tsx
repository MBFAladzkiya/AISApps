import React from 'react';
import {
  DEFAULT_SIGNATURE_ASSET,
  DEFAULT_STAMP_ASSET,
  resolveTeacherSignatureAsset,
  type SchoolProfile,
  type SignatureAssetConfig,
  type SignatureMode,
  type StampAssetConfig,
  type TeacherSignature,
} from '../types/siakad';

export interface SignaturePreviewConfig {
  mode: SignatureMode;
  kepsek: SignatureAssetConfig;
  kurikulum: SignatureAssetConfig;
  guruDefault: SignatureAssetConfig;
  stamp: StampAssetConfig;
}

interface SignatureBlockPreviewProps {
  schoolProfile: SchoolProfile | null;
  signatureConfig?: SignaturePreviewConfig | null;
  teacherSignatures?: TeacherSignature[];
  showThirdSigner: boolean;
  thirdSignerRole?: string;
  thirdSignerName?: string;
  thirdSignerNbm?: string;
  /** Optional explicit override for teacher preview while editing a single teacher signature */
  previewTeacherAssetOverride?: SignatureAssetConfig | null;
  compact?: boolean;
}

const PX_PER_MM = 2.75;

function renderSignatureImage(
  asset: SignatureAssetConfig | null | undefined,
  altText: string,
  compact: boolean
): React.ReactNode {
  if (!asset || !asset.imageDataUrl) return null;
  const widthPx = Math.min(compact ? 120 : 156, Math.max(36, Math.round(asset.widthMm * PX_PER_MM)));
  const offsetXPx = Math.round(Math.max(-8, Math.min(8, asset.offsetXMm)) * PX_PER_MM);
  const offsetYPx = Math.round(Math.max(-3.5, Math.min(3.5, asset.offsetYMm)) * PX_PER_MM);

  return (
    <img
      src={asset.imageDataUrl}
      alt={altText}
      referrerPolicy="no-referrer"
      className={`pointer-events-none select-none object-contain relative z-10 ${
        compact ? 'max-h-[48px]' : 'max-h-[64px]'
      }`}
      style={{
        width: `${widthPx}px`,
        transform: `translate(${offsetXPx}px, ${offsetYPx}px)`,
      }}
    />
  );
}

function renderStampImage(
  stamp: StampAssetConfig | null | undefined,
  compact: boolean
): React.ReactNode {
  if (!stamp || !stamp.enabled || !stamp.imageDataUrl) return null;
  const maxMm = compact ? 28 : 34;
  const sizePx = Math.round(Math.max(15, Math.min(maxMm, stamp.sizeMm)) * PX_PER_MM);
  const offsetXPx = Math.round(Math.max(-12, Math.min(12, stamp.offsetXMm)) * PX_PER_MM);
  const offsetYPx = Math.round(Math.max(-5, Math.min(5, stamp.offsetYMm)) * PX_PER_MM);

  return (
    <img
      src={stamp.imageDataUrl}
      alt="Stempel / Cap Sekolah"
      referrerPolicy="no-referrer"
      className="pointer-events-none select-none object-contain absolute left-1/2 top-1/2 z-0 mix-blend-multiply"
      style={{
        width: `${sizePx}px`,
        maxHeight: `${sizePx}px`,
        opacity: Math.max(0.1, Math.min(0.85, stamp.opacity)),
        transform: `translate(calc(-50% + ${offsetXPx}px), calc(-50% + ${offsetYPx}px))`,
      }}
    />
  );
}

export const SignatureBlockPreview: React.FC<SignatureBlockPreviewProps> = ({
  schoolProfile,
  signatureConfig,
  teacherSignatures = [],
  showThirdSigner,
  thirdSignerRole = 'Penyusun, Guru Mata Pelajaran',
  thirdSignerName = '......................................',
  thirdSignerNbm = '-',
  previewTeacherAssetOverride,
  compact = false,
}) => {
  const mode: SignatureMode = signatureConfig?.mode || 'manual';
  const isDigital = mode === 'digital';
  const kepsekAsset = signatureConfig?.kepsek || DEFAULT_SIGNATURE_ASSET;
  const kurikulumAsset = signatureConfig?.kurikulum || DEFAULT_SIGNATURE_ASSET;
  const guruDefaultAsset = signatureConfig?.guruDefault || DEFAULT_SIGNATURE_ASSET;
  const stampAsset = signatureConfig?.stamp || DEFAULT_STAMP_ASSET;

  const resolvedTeacherAsset =
    previewTeacherAssetOverride !== undefined
      ? previewTeacherAssetOverride
      : resolveTeacherSignatureAsset({
          nama: thirdSignerName,
          nbm: thirdSignerNbm,
          teacherSignatures,
          defaultAsset: guruDefaultAsset,
        });

  const stampOnKepsek =
    isDigital &&
    stampAsset.enabled &&
    Boolean(stampAsset.imageDataUrl) &&
    (stampAsset.target === 'kepsek' || stampAsset.target === 'both');

  const stampOnKurikulum =
    isDigital &&
    stampAsset.enabled &&
    Boolean(stampAsset.imageDataUrl) &&
    (stampAsset.target === 'kurikulum' || stampAsset.target === 'both');

  const sigSlotClass = compact ? 'h-[60px] my-1' : 'h-[78px] my-1';

  return (
    <div
      className={`text-[#0f152a] ${compact ? 'text-[11px]' : 'text-[12.5px]'}`}
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      <div
        className={`grid ${
          showThirdSigner ? 'grid-cols-3' : 'grid-cols-2'
        } gap-4 text-center items-start`}
      >
        {/* Left: Kepala Sekolah */}
        <div className="min-w-0 px-1">
          {/* Spacer aligns "Mengetahui, Kepala Sekolah" with right column's role line */}
          <p className="invisible select-none mb-2" aria-hidden="true">
            &nbsp;
          </p>
          <p className="invisible select-none" aria-hidden="true">
            &nbsp;
          </p>
          <p className="relative z-10 break-words">Mengetahui, Kepala Sekolah</p>
          <div className={`relative ${sigSlotClass} flex items-center justify-center overflow-visible`}>
            {stampOnKepsek && renderStampImage(stampAsset, compact)}
            {isDigital && renderSignatureImage(kepsekAsset, 'Tanda tangan Kepala Sekolah', compact)}
          </div>
          <p className="relative z-10 font-bold leading-snug break-words">
            {schoolProfile?.kepalaSekolah || '......................................'}
          </p>
          <p className="relative z-10 mt-1 break-words">NBM. {schoolProfile?.nbmKepalaSekolah || '-'}</p>
        </div>

        {/* Center: National Curriculum Manager / Manajer Kurikulum (when 3 columns) */}
        {showThirdSigner && (
          <div className="min-w-0 px-1">
            <p className="invisible select-none mb-2" aria-hidden="true">
              &nbsp;
            </p>
            <p className="relative z-10">Memeriksa,</p>
            <p className="relative z-10 break-words">National Curriculum Manager</p>
            <div className={`relative ${sigSlotClass} flex items-center justify-center overflow-visible`}>
              {stampOnKurikulum && renderStampImage(stampAsset, compact)}
              {isDigital &&
                renderSignatureImage(kurikulumAsset, 'Tanda tangan National Curriculum Manager', compact)}
            </div>
            <p className="relative z-10 font-bold leading-snug break-words">
              {schoolProfile?.manajerKurikulum || '......................................'}
            </p>
            <p className="relative z-10 mt-1 break-words">NBM. {schoolProfile?.nbmManajerKurikulum || '-'}</p>
          </div>
        )}

        {/* Right: Guru Mapel / Wali Kelas OR National Curriculum Manager (2-column mode) */}
        <div className="min-w-0 px-1">
          <p className="relative z-10 mb-2 break-words">
            {schoolProfile?.tempatTanggalRapor || 'Wonosobo, 19 Desember 2026'}
          </p>
          {showThirdSigner ? (
            <>
              <p className="relative z-10">Penyusun,</p>
              <p className="relative z-10 break-words">{thirdSignerRole.replace(/^Penyusun,\s*/i, '')}</p>
            </>
          ) : (
            <>
              <p className="relative z-10">Menyetujui,</p>
              <p className="relative z-10 break-words">National Curriculum Manager</p>
            </>
          )}
          <div className={`relative ${sigSlotClass} flex items-center justify-center overflow-visible`}>
            {!showThirdSigner && stampOnKurikulum && renderStampImage(stampAsset, compact)}
            {isDigital &&
              (showThirdSigner
                ? renderSignatureImage(resolvedTeacherAsset, 'Tanda tangan Guru / Wali Kelas', compact)
                : renderSignatureImage(
                    kurikulumAsset,
                    'Tanda tangan National Curriculum Manager',
                    compact
                  ))}
          </div>
          <p className="relative z-10 font-bold leading-snug break-words">
            {showThirdSigner
              ? thirdSignerName || '......................................'
              : schoolProfile?.manajerKurikulum || '......................................'}
          </p>
          <p className="relative z-10 mt-1 break-words">
            NBM.{' '}
            {showThirdSigner
              ? thirdSignerNbm || '-'
              : schoolProfile?.nbmManajerKurikulum || '-'}
          </p>
        </div>
      </div>
    </div>
  );
};
