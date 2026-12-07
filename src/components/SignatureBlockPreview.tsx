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
  altText: string
): React.ReactNode {
  if (!asset || !asset.imageDataUrl) return null;
  const widthPx = Math.round(asset.widthMm * PX_PER_MM);
  const offsetXPx = Math.round(asset.offsetXMm * PX_PER_MM);
  const offsetYPx = Math.round(asset.offsetYMm * PX_PER_MM);

  return (
    <img
      src={asset.imageDataUrl}
      alt={altText}
      referrerPolicy="no-referrer"
      className="pointer-events-none select-none object-contain max-h-[68px]"
      style={{
        width: `${widthPx}px`,
        transform: `translate(${offsetXPx}px, ${offsetYPx}px)`,
      }}
    />
  );
}

function renderStampImage(stamp: StampAssetConfig | null | undefined): React.ReactNode {
  if (!stamp || !stamp.enabled || !stamp.imageDataUrl) return null;
  const sizePx = Math.round(stamp.sizeMm * PX_PER_MM);
  const offsetXPx = Math.round(stamp.offsetXMm * PX_PER_MM);
  const offsetYPx = Math.round(stamp.offsetYMm * PX_PER_MM);

  return (
    <img
      src={stamp.imageDataUrl}
      alt="Stempel / Cap Sekolah"
      referrerPolicy="no-referrer"
      className="pointer-events-none select-none object-contain absolute left-1/2 top-1/2 mix-blend-multiply"
      style={{
        width: `${sizePx}px`,
        maxHeight: `${sizePx}px`,
        opacity: Math.max(0.1, Math.min(1, stamp.opacity)),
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

  const sigSlotClass = compact ? 'h-[56px]' : 'h-[76px]';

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
        <div>
          {/* Spacer aligns "Mengetahui, Kepala Sekolah" with right column's role line */}
          <p className="invisible select-none mb-2" aria-hidden="true">
            &nbsp;
          </p>
          <p className="invisible select-none" aria-hidden="true">
            &nbsp;
          </p>
          <p>Mengetahui, Kepala Sekolah</p>
          <div className={`relative ${sigSlotClass} flex items-center justify-center overflow-visible`}>
            {isDigital && renderSignatureImage(kepsekAsset, 'Tanda tangan Kepala Sekolah')}
            {stampOnKepsek && renderStampImage(stampAsset)}
          </div>
          <p className="font-bold leading-snug">
            {schoolProfile?.kepalaSekolah || '......................................'}
          </p>
          <p className="mt-1">NBM. {schoolProfile?.nbmKepalaSekolah || '-'}</p>
        </div>

        {/* Center: National Curriculum Manager / Manajer Kurikulum (when 3 columns) */}
        {showThirdSigner && (
          <div>
            <p className="invisible select-none mb-2" aria-hidden="true">
              &nbsp;
            </p>
            <p>Memeriksa,</p>
            <p>National Curriculum Manager</p>
            <div className={`relative ${sigSlotClass} flex items-center justify-center overflow-visible`}>
              {isDigital &&
                renderSignatureImage(kurikulumAsset, 'Tanda tangan National Curriculum Manager')}
              {stampOnKurikulum && renderStampImage(stampAsset)}
            </div>
            <p className="font-bold leading-snug">
              {schoolProfile?.manajerKurikulum || '......................................'}
            </p>
            <p className="mt-1">NBM. {schoolProfile?.nbmManajerKurikulum || '-'}</p>
          </div>
        )}

        {/* Right: Guru Mapel / Wali Kelas OR National Curriculum Manager (2-column mode) */}
        <div>
          <p className="mb-2">
            {schoolProfile?.tempatTanggalRapor || 'Wonosobo, 19 Desember 2026'}
          </p>
          {showThirdSigner ? (
            <>
              <p>Penyusun,</p>
              <p>{thirdSignerRole.replace(/^Penyusun,\s*/i, '')}</p>
            </>
          ) : (
            <>
              <p>Menyetujui,</p>
              <p>National Curriculum Manager</p>
            </>
          )}
          <div className={`relative ${sigSlotClass} flex items-center justify-center overflow-visible`}>
            {isDigital &&
              (showThirdSigner
                ? renderSignatureImage(resolvedTeacherAsset, 'Tanda tangan Guru / Wali Kelas')
                : renderSignatureImage(
                    kurikulumAsset,
                    'Tanda tangan National Curriculum Manager'
                  ))}
            {!showThirdSigner && stampOnKurikulum && renderStampImage(stampAsset)}
          </div>
          <p className="font-bold leading-snug">
            {showThirdSigner
              ? thirdSignerName || '......................................'
              : schoolProfile?.manajerKurikulum || '......................................'}
          </p>
          <p className="mt-1">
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
