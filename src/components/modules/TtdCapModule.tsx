import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FileSignature,
  ImagePlus,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Sliders,
  Stamp,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useSiakad } from '../../context/SiakadContext';
import {
  estimateDataUrlKb,
  processSignatureOrStampImage,
  readUploadedSignatureFile,
} from '../../lib/signatureImageProcessor';
import {
  DEFAULT_SIGNATURE_ASSET,
  DEFAULT_STAMP_ASSET,
  type ActiveTab,
  type SignatureAssetConfig,
  type SignatureMode,
  type StampAssetConfig,
  type StampTargetSigner,
  type TeacherSignature,
} from '../../types/siakad';
import { SignatureBlockPreview } from '../SignatureBlockPreview';

type AssetTabKey = 'kepsek' | 'kurikulum' | 'guru' | 'stamp';

interface TtdCapModuleProps {
  onNavigate?: (tab: ActiveTab) => void;
}

interface DropzoneProps {
  label: string;
  hint: string;
  imageDataUrl: string;
  isProcessing: boolean;
  onFileSelected: (file: File) => void;
  onClear: () => void;
  isStamp?: boolean;
}

const ImageUploadDropzone: React.FC<DropzoneProps> = ({
  label,
  hint,
  imageDataUrl,
  isProcessing,
  onFileSelected,
  onClear,
  isStamp = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-2.5">
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`relative rounded-xl border-2 border-dashed transition-all cursor-pointer p-4 ${
          isDragging
            ? 'border-navy-600 bg-navy-50/70 dark:bg-navy-900/40'
            : 'border-slate-300 dark:border-slate-700 hover:border-navy-500 dark:hover:border-navy-400 bg-slate-50/70 dark:bg-slate-800/40'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />

        {imageDataUrl ? (
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div
              className={`shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center p-2.5 overflow-hidden ${
                isStamp ? 'w-28 h-28' : 'w-44 h-24'
              }`}
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                backgroundSize: '12px 12px',
                backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                backgroundColor: '#ffffff',
              }}
            >
              <img
                src={imageDataUrl}
                alt={label}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain"
              />
            </div>

            <div className="flex-1 min-w-0 text-center sm:text-left">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {label}
              </p>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                Tersimpan dalam PNG transparan ·{' '}
                <span className="font-mono tabular-nums font-medium">
                  {estimateDataUrlKb(imageDataUrl)} KB
                </span>
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                Klik area ini atau tarik-lepas gambar baru untuk mengganti.
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    inputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-navy-800 dark:text-navy-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Ganti Gambar
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClear();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-5 flex flex-col items-center text-center">
            <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-navy-700 dark:text-navy-300 mb-2.5">
              <ImagePlus className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Klik untuk unggah atau tarik-lepas (drag &amp; drop) gambar {label}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-md">
              {hint}
            </p>
          </div>
        )}

        {isProcessing && (
          <div className="absolute inset-0 bg-white/75 dark:bg-slate-900/75 rounded-xl flex items-center justify-center">
            <div className="flex items-center gap-2 text-xs font-semibold text-navy-800 dark:text-navy-200">
              <div className="w-4 h-4 border-2 border-navy-700 dark:border-navy-300 border-t-transparent rounded-full animate-spin" />
              Memproses gambar...
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (val: number) => void;
  formatValue?: (val: number) => string;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
  formatValue,
}) => (
  <div>
    <div className="flex items-center justify-between text-xs mb-1.5">
      <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <span className="font-mono tabular-nums font-semibold text-navy-800 dark:text-navy-300">
        {formatValue ? formatValue(value) : `${value}${unit}`}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-navy-800 dark:accent-navy-400 cursor-pointer h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg"
    />
  </div>
);

export const TtdCapModule: React.FC<TtdCapModuleProps> = ({ onNavigate }) => {
  const {
    schoolProfile,
    signatureSettings,
    teacherSignatures,
    users,
    rombels,
    subjects,
    saveSignatureSettings,
    saveTeacherSignature,
    deleteTeacherSignature,
    pushToast,
  } = useSiakad();

  const [activeAssetTab, setActiveAssetTab] = useState<AssetTabKey>('kepsek');
  const [mode, setMode] = useState<SignatureMode>('manual');
  const [kepsek, setKepsek] = useState<SignatureAssetConfig>(DEFAULT_SIGNATURE_ASSET);
  const [kurikulum, setKurikulum] = useState<SignatureAssetConfig>(DEFAULT_SIGNATURE_ASSET);
  const [guruDefault, setGuruDefault] = useState<SignatureAssetConfig>(DEFAULT_SIGNATURE_ASSET);
  const [stamp, setStamp] = useState<StampAssetConfig>(DEFAULT_STAMP_ASSET);

  // Keep raw uncropped source images in memory during session so sliders re-process crisply from source
  const [rawSources, setRawSources] = useState<{
    kepsek?: string;
    kurikulum?: string;
    guruDefault?: string;
    stamp?: string;
    teacherDraft?: string;
  }>({});

  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [savingMain, setSavingMain] = useState(false);

  // Preview options
  const [previewLayout, setPreviewLayout] = useState<'3col' | '2col'>('3col');
  const [previewTeacherId, setPreviewTeacherId] = useState<string>('');

  // Per-teacher signature form state
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [teacherForm, setTeacherForm] = useState<{
    guruNama: string;
    guruNbm: string;
    imageDataUrl: string;
    whiteSensitivity: number;
    autoCrop: boolean;
    widthMm: number;
    offsetXMm: number;
    offsetYMm: number;
  }>({
    guruNama: '',
    guruNbm: '',
    imageDataUrl: '',
    whiteSensitivity: 35,
    autoCrop: true,
    widthMm: 30,
    offsetXMm: 0,
    offsetYMm: 0,
  });
  const [savingTeacher, setSavingTeacher] = useState(false);

  // Hydrate form from Firestore signatureSettings
  useEffect(() => {
    if (!signatureSettings) return;
    setMode(signatureSettings.mode || 'manual');
    setKepsek({ ...DEFAULT_SIGNATURE_ASSET, ...signatureSettings.kepsek });
    setKurikulum({ ...DEFAULT_SIGNATURE_ASSET, ...signatureSettings.kurikulum });
    setGuruDefault({ ...DEFAULT_SIGNATURE_ASSET, ...signatureSettings.guruDefault });
    setStamp({ ...DEFAULT_STAMP_ASSET, ...signatureSettings.stamp });
  }, [signatureSettings]);

  // Build quick-select teacher directory from users, rombels, and subjects
  const teacherDirectory = useMemo(() => {
    const map = new Map<string, { nama: string; nbm: string; label: string }>();
    const addEntry = (nama?: string, nbm?: string, roleTag?: string) => {
      const cleanName = (nama || '').trim();
      if (!cleanName) return;
      const key = cleanName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          nama: cleanName,
          nbm: (nbm || '').trim(),
          label: `${cleanName}${nbm ? ` · NBM ${nbm}` : ''}${roleTag ? ` (${roleTag})` : ''}`,
        });
      }
    };
    users.forEach((u) => addEntry(u.displayName, u.nbm, u.jabatan || u.role));
    rombels.forEach((r) => addEntry(r.waliKelasNama, r.waliKelasNbm, `Wali ${r.namaRombel}`));
    subjects.forEach((s) => {
      addEntry(s.guruMapelNama, s.guruMapelNbm, `Mapel ${s.kodeMapel}`);
      if (s.guruMapelPerRombel) {
        Object.values(s.guruMapelPerRombel).forEach((gm) =>
          addEntry(gm.nama, gm.nbm, `Mapel ${s.kodeMapel}`)
        );
      }
    });
    return Array.from(map.values()).sort((a, b) => a.nama.localeCompare(b.nama));
  }, [users, rombels, subjects]);

  const reprocessMainAsset = async (
    key: 'kepsek' | 'kurikulum' | 'guruDefault' | 'stamp',
    sourceUrl: string,
    whiteSensitivity: number,
    autoCrop: boolean
  ) => {
    if (!sourceUrl) return;
    setProcessingKey(key);
    try {
      const result = await processSignatureOrStampImage(sourceUrl, {
        whiteSensitivity,
        autoCrop,
        isStamp: key === 'stamp',
      });
      if (key === 'kepsek') {
        setKepsek((prev) => ({
          ...prev,
          imageDataUrl: result.dataUrl,
          whiteSensitivity,
          autoCrop,
        }));
      } else if (key === 'kurikulum') {
        setKurikulum((prev) => ({
          ...prev,
          imageDataUrl: result.dataUrl,
          whiteSensitivity,
          autoCrop,
        }));
      } else if (key === 'guruDefault') {
        setGuruDefault((prev) => ({
          ...prev,
          imageDataUrl: result.dataUrl,
          whiteSensitivity,
          autoCrop,
        }));
      } else {
        setStamp((prev) => ({
          ...prev,
          imageDataUrl: result.dataUrl,
          whiteSensitivity,
          autoCrop,
        }));
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setProcessingKey(null);
    }
  };

  const handleMainFileUpload = async (
    key: 'kepsek' | 'kurikulum' | 'guruDefault' | 'stamp',
    file: File
  ) => {
    setProcessingKey(key);
    try {
      const workingRaw = await readUploadedSignatureFile(file);
      setRawSources((prev) => ({ ...prev, [key]: workingRaw }));
      const current =
        key === 'kepsek'
          ? kepsek
          : key === 'kurikulum'
          ? kurikulum
          : key === 'guruDefault'
          ? guruDefault
          : stamp;
      await reprocessMainAsset(key, workingRaw, current.whiteSensitivity, current.autoCrop);
      if (mode === 'manual') {
        setMode('digital');
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
      setProcessingKey(null);
    }
  };

  const reprocessTeacherDraft = async (
    sourceUrl: string,
    whiteSensitivity: number,
    autoCrop: boolean
  ) => {
    if (!sourceUrl) return;
    setProcessingKey('teacherDraft');
    try {
      const result = await processSignatureOrStampImage(sourceUrl, {
        whiteSensitivity,
        autoCrop,
        isStamp: false,
      });
      setTeacherForm((prev) => ({
        ...prev,
        imageDataUrl: result.dataUrl,
        whiteSensitivity,
        autoCrop,
      }));
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses gambar TTD guru.');
    } finally {
      setProcessingKey(null);
    }
  };

  const handleTeacherFileUpload = async (file: File) => {
    setProcessingKey('teacherDraft');
    try {
      const workingRaw = await readUploadedSignatureFile(file);
      setRawSources((prev) => ({ ...prev, teacherDraft: workingRaw }));
      await reprocessTeacherDraft(workingRaw, teacherForm.whiteSensitivity, teacherForm.autoCrop);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengunggah gambar TTD guru.');
      setProcessingKey(null);
    }
  };

  const handleSaveMain = async () => {
    setSavingMain(true);
    try {
      await saveSignatureSettings({
        mode,
        kepsek,
        kurikulum,
        guruDefault,
        stamp,
      });
    } finally {
      setSavingMain(false);
    }
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherForm.guruNama.trim()) {
      pushToast('error', 'Masukkan nama guru terlebih dahulu.');
      return;
    }
    if (!teacherForm.imageDataUrl) {
      pushToast('error', 'Unggah gambar tanda tangan guru terlebih dahulu.');
      return;
    }
    setSavingTeacher(true);
    try {
      await saveTeacherSignature(teacherForm, editingTeacherId || undefined);
      setEditingTeacherId(null);
      setRawSources((prev) => ({ ...prev, teacherDraft: undefined }));
      setTeacherForm({
        guruNama: '',
        guruNbm: '',
        imageDataUrl: '',
        whiteSensitivity: 35,
        autoCrop: true,
        widthMm: 30,
        offsetXMm: 0,
        offsetYMm: 0,
      });
    } finally {
      setSavingTeacher(false);
    }
  };

  const startEditTeacher = (ts: TeacherSignature) => {
    setEditingTeacherId(ts.id);
    setRawSources((prev) => ({ ...prev, teacherDraft: ts.imageDataUrl }));
    setTeacherForm({
      guruNama: ts.guruNama,
      guruNbm: ts.guruNbm,
      imageDataUrl: ts.imageDataUrl,
      whiteSensitivity: ts.whiteSensitivity,
      autoCrop: ts.autoCrop,
      widthMm: ts.widthMm,
      offsetXMm: ts.offsetXMm,
      offsetYMm: ts.offsetYMm,
    });
    setPreviewTeacherId(ts.id);
    setPreviewLayout('3col');
  };

  const resetTeacherForm = () => {
    setEditingTeacherId(null);
    setRawSources((prev) => ({ ...prev, teacherDraft: undefined }));
    setTeacherForm({
      guruNama: '',
      guruNbm: '',
      imageDataUrl: '',
      whiteSensitivity: 35,
      autoCrop: true,
      widthMm: 30,
      offsetXMm: 0,
      offsetYMm: 0,
    });
  };

  // Resolve teacher for live preview panel
  const selectedPreviewTeacher = useMemo(() => {
    if (activeAssetTab === 'guru' && teacherForm.imageDataUrl && teacherForm.guruNama.trim()) {
      return {
        nama: teacherForm.guruNama.trim(),
        nbm: teacherForm.guruNbm.trim() || '-',
        overrideAsset: {
          imageDataUrl: teacherForm.imageDataUrl,
          whiteSensitivity: teacherForm.whiteSensitivity,
          autoCrop: teacherForm.autoCrop,
          widthMm: teacherForm.widthMm,
          offsetXMm: teacherForm.offsetXMm,
          offsetYMm: teacherForm.offsetYMm,
        } as SignatureAssetConfig,
      };
    }
    const found = teacherSignatures.find((t) => t.id === previewTeacherId);
    if (found) {
      return {
        nama: found.guruNama,
        nbm: found.guruNbm || '-',
        overrideAsset: undefined,
      };
    }
    const fallbackDir = teacherDirectory[0];
    return {
      nama: fallbackDir?.nama || rombels[0]?.waliKelasNama || 'Guru Mata Pelajaran',
      nbm: fallbackDir?.nbm || rombels[0]?.waliKelasNbm || '-',
      overrideAsset: undefined,
    };
  }, [activeAssetTab, teacherForm, teacherSignatures, previewTeacherId, teacherDirectory, rombels]);

  const assetTabs: {
    key: AssetTabKey;
    label: string;
    ready: boolean;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: 'kepsek', label: 'Kepala Sekolah', ready: Boolean(kepsek.imageDataUrl), icon: PenTool },
    {
      key: 'kurikulum',
      label: 'National Curriculum Manager',
      ready: Boolean(kurikulum.imageDataUrl),
      icon: FileSignature,
    },
    {
      key: 'guru',
      label: `Guru (${teacherSignatures.length + (guruDefault.imageDataUrl ? 1 : 0)})`,
      ready: Boolean(guruDefault.imageDataUrl) || teacherSignatures.length > 0,
      icon: UserCheck,
    },
    {
      key: 'stamp',
      label: 'Stempel Sekolah',
      ready: Boolean(stamp.enabled && stamp.imageDataUrl),
      icon: Stamp,
    },
  ];

  const renderSingleSignatureEditor = (
    key: 'kepsek' | 'kurikulum' | 'guruDefault',
    title: string,
    signerDisplay: string,
    asset: SignatureAssetConfig,
    setAsset: React.Dispatch<React.SetStateAction<SignatureAssetConfig>>
  ) => {
    const sourceUrl = rawSources[key] || asset.imageDataUrl;

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{signerDisplay}</p>
          </div>
          {asset.imageDataUrl && (
            <button
              type="button"
              onClick={() =>
                setAsset((prev) => ({
                  ...prev,
                  widthMm: DEFAULT_SIGNATURE_ASSET.widthMm,
                  offsetXMm: 0,
                  offsetYMm: 0,
                }))
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg self-start sm:self-auto transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Ukuran &amp; Posisi
            </button>
          )}
        </div>

        <ImageUploadDropzone
          label={title}
          hint="Unggah foto/scan tanda tangan di atas kertas putih (PNG/JPG/WebP). Latar belakang putih akan dibersihkan otomatis."
          imageDataUrl={asset.imageDataUrl}
          isProcessing={processingKey === key}
          onFileSelected={(file) => void handleMainFileUpload(key, file)}
          onClear={() => {
            setRawSources((prev) => ({ ...prev, [key]: undefined }));
            setAsset((prev) => ({ ...prev, imageDataUrl: '' }));
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="space-y-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
              <Crop className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
              Pembersihan Latar &amp; Pangkas
            </div>

            <SliderRow
              label="Sensitivitas Hapus Latar Putih"
              value={asset.whiteSensitivity}
              min={0}
              max={100}
              unit="%"
              onChange={(val) => {
                setAsset((prev) => ({ ...prev, whiteSensitivity: val }));
                if (sourceUrl) {
                  void reprocessMainAsset(key, sourceUrl, val, asset.autoCrop);
                }
              }}
            />

            <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pangkas Otomatis (Auto-Crop)
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Memotong area kosong di tepi tanda tangan agar proporsional.
                </span>
              </div>
              <input
                type="checkbox"
                checked={asset.autoCrop}
                onChange={(e) => {
                  const nextCrop = e.target.checked;
                  setAsset((prev) => ({ ...prev, autoCrop: nextCrop }));
                  if (sourceUrl) {
                    void reprocessMainAsset(key, sourceUrl, asset.whiteSensitivity, nextCrop);
                  }
                }}
                className="w-4 h-4 rounded border-slate-300 text-navy-800 focus:ring-navy-600 shrink-0"
              />
            </label>
          </div>

          <div className="space-y-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
              <Sliders className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
              Ukuran &amp; Posisi Geser (mm)
            </div>

            <SliderRow
              label="Ukuran Lebar TTD"
              value={asset.widthMm}
              min={14}
              max={55}
              step={1}
              unit=" mm"
              onChange={(val) => setAsset((prev) => ({ ...prev, widthMm: val }))}
            />

            <SliderRow
              label="Geser Horizontal (X)"
              value={asset.offsetXMm}
              min={-20}
              max={20}
              step={0.5}
              unit=" mm"
              formatValue={(v) => `${v > 0 ? `+${v}` : v} mm`}
              onChange={(val) => setAsset((prev) => ({ ...prev, offsetXMm: val }))}
            />

            <SliderRow
              label="Geser Vertikal (Y)"
              value={asset.offsetYMm}
              min={-15}
              max={15}
              step={0.5}
              unit=" mm"
              formatValue={(v) => `${v > 0 ? `+${v}` : v} mm`}
              onChange={(val) => setAsset((prev) => ({ ...prev, offsetYMm: val }))}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
            Tanda Tangan Digital &amp; Cap Sekolah
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
            Kelola pengesahan mode Manual atau Digital untuk Kepala Sekolah, National Curriculum Manager, Guru, dan Stempel Sekolah. Pengaturan langsung diterapkan ke pratinjau laporan dan seluruh file PDF A4/F4.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('laporan_pdf')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Buka Cetak PDF
            </button>
          )}
          <button
            type="button"
            disabled={savingMain}
            onClick={() => void handleSaveMain()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-navy-800 hover:bg-navy-900 dark:bg-navy-600 dark:hover:bg-navy-500 disabled:opacity-60 rounded-xl shadow-xs transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {savingMain ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </div>

      {/* Mode Switcher: Manual vs Digital */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Mode Pengesahan Laporan &amp; PDF
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pilih apakah dokumen cetak menggunakan ruang tanda tangan basah atau menyisipkan gambar TTD &amp; cap digital secara otomatis.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:w-[500px] shrink-0">
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all ${
                mode === 'manual'
                  ? 'border-navy-700 dark:border-navy-400 bg-navy-50/70 dark:bg-navy-900/40'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                  mode === 'manual'
                    ? 'border-navy-700 bg-navy-800 text-white dark:border-navy-400 dark:bg-navy-500'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {mode === 'manual' && <Check className="w-3 h-3" />}
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                  Mode Manual (Basah)
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  Ruang TTD dibiarkan kosong untuk tanda tangan pena &amp; stempel basah.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('digital')}
              className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all ${
                mode === 'digital'
                  ? 'border-navy-700 dark:border-navy-400 bg-navy-50/70 dark:bg-navy-900/40'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                  mode === 'digital'
                    ? 'border-navy-700 bg-navy-800 text-white dark:border-navy-400 dark:bg-navy-500'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {mode === 'digital' && <Check className="w-3 h-3" />}
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                  Mode Digital (Otomatis)
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  Sisipkan gambar TTD &amp; stempel ke pratinjau laporan dan file PDF A4/F4.
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Main 12-Column Split: Editor (7) + Sticky Live Preview (5) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Asset Editor */}
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {/* Segmented Asset Selector */}
          <div className="p-3 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {assetTabs.map((t) => {
                const Icon = t.icon;
                const active = activeAssetTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveAssetTab(t.key)}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-navy-900 dark:text-white shadow-xs border border-slate-200 dark:border-slate-700'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {activeAssetTab === 'kepsek' &&
              renderSingleSignatureEditor(
                'kepsek',
                'Tanda Tangan Kepala Sekolah',
                `${schoolProfile?.kepalaSekolah || 'Nama Kepala Sekolah belum diatur'} · NBM. ${
                  schoolProfile?.nbmKepalaSekolah || '-'
                }`,
                kepsek,
                setKepsek
              )}

            {activeAssetTab === 'kurikulum' &&
              renderSingleSignatureEditor(
                'kurikulum',
                'Tanda Tangan National Curriculum Manager',
                `${
                  schoolProfile?.manajerKurikulum || 'Nama National Curriculum Manager belum diatur'
                } · NBM. ${schoolProfile?.nbmManajerKurikulum || '-'}`,
                kurikulum,
                setKurikulum
              )}

            {activeAssetTab === 'guru' && (
              <div className="space-y-6">
                {/* Section A: Personal Per-Teacher Signatures */}
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Tanda Tangan Personal Guru Mapel &amp; Wali Kelas
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Dicocokkan otomatis berdasarkan NBM atau Nama Guru penandatangan pada setiap laporan.
                      </p>
                    </div>
                    {editingTeacherId && (
                      <button
                        type="button"
                        onClick={resetTeacherForm}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg self-start"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Baru
                      </button>
                    )}
                  </div>

                  <form onSubmit={handleSaveTeacher} className="space-y-4">
                    {teacherDirectory.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Pilih Cepat dari Data Guru / Wali Kelas
                        </label>
                        <select
                          value=""
                          onChange={(e) => {
                            const found = teacherDirectory.find((d) => d.nama === e.target.value);
                            if (found) {
                              setTeacherForm((prev) => ({
                                ...prev,
                                guruNama: found.nama,
                                guruNbm: found.nbm,
                              }));
                            }
                          }}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                        >
                          <option value="">-- Pilih guru dari master data --</option>
                          {teacherDirectory.map((d) => (
                            <option key={d.nama} value={d.nama}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Nama Lengkap Guru / Wali Kelas
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={teacherForm.guruNama}
                          onChange={(e) =>
                            setTeacherForm((prev) => ({ ...prev, guruNama: e.target.value }))
                          }
                          placeholder="Contoh: Siti Aminah, S.Pd."
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          NBM / NIP (Opsional)
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={teacherForm.guruNbm}
                          onChange={(e) =>
                            setTeacherForm((prev) => ({ ...prev, guruNbm: e.target.value }))
                          }
                          placeholder="Contoh: 1234567"
                          className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                        />
                      </div>
                    </div>

                    <ImageUploadDropzone
                      label={
                        teacherForm.guruNama.trim()
                          ? `TTD ${teacherForm.guruNama.trim()}`
                          : 'Tanda Tangan Guru'
                      }
                      hint="Klik atau tarik-lepas gambar tanda tangan guru (PNG/JPG/WebP)."
                      imageDataUrl={teacherForm.imageDataUrl}
                      isProcessing={processingKey === 'teacherDraft'}
                      onFileSelected={(file) => void handleTeacherFileUpload(file)}
                      onClear={() => {
                        setRawSources((prev) => ({ ...prev, teacherDraft: undefined }));
                        setTeacherForm((prev) => ({ ...prev, imageDataUrl: '' }));
                      }}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
                        <SliderRow
                          label="Sensitivitas Hapus Latar Putih"
                          value={teacherForm.whiteSensitivity}
                          min={0}
                          max={100}
                          unit="%"
                          onChange={(val) => {
                            setTeacherForm((prev) => ({ ...prev, whiteSensitivity: val }));
                            const src = rawSources.teacherDraft || teacherForm.imageDataUrl;
                            if (src) void reprocessTeacherDraft(src, val, teacherForm.autoCrop);
                          }}
                        />
                        <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                          <span>Pangkas Otomatis (Auto-Crop)</span>
                          <input
                            type="checkbox"
                            checked={teacherForm.autoCrop}
                            onChange={(e) => {
                              const nextCrop = e.target.checked;
                              setTeacherForm((prev) => ({ ...prev, autoCrop: nextCrop }));
                              const src = rawSources.teacherDraft || teacherForm.imageDataUrl;
                              if (src) {
                                void reprocessTeacherDraft(
                                  src,
                                  teacherForm.whiteSensitivity,
                                  nextCrop
                                );
                              }
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-navy-800"
                          />
                        </label>
                      </div>

                      <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
                        <SliderRow
                          label="Ukuran Lebar TTD"
                          value={teacherForm.widthMm}
                          min={14}
                          max={55}
                          unit=" mm"
                          onChange={(val) =>
                            setTeacherForm((prev) => ({ ...prev, widthMm: val }))
                          }
                        />
                        <div className="grid grid-cols-2 gap-3">
                          <SliderRow
                            label="Geser X"
                            value={teacherForm.offsetXMm}
                            min={-20}
                            max={20}
                            step={0.5}
                            unit=" mm"
                            formatValue={(v) => `${v > 0 ? `+${v}` : v}mm`}
                            onChange={(val) =>
                              setTeacherForm((prev) => ({ ...prev, offsetXMm: val }))
                            }
                          />
                          <SliderRow
                            label="Geser Y"
                            value={teacherForm.offsetYMm}
                            min={-15}
                            max={15}
                            step={0.5}
                            unit=" mm"
                            formatValue={(v) => `${v > 0 ? `+${v}` : v}mm`}
                            onChange={(val) =>
                              setTeacherForm((prev) => ({ ...prev, offsetYMm: val }))
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      {editingTeacherId && (
                        <button
                          type="button"
                          onClick={resetTeacherForm}
                          className="px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Batal Edit
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={savingTeacher}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-800 hover:bg-navy-900 dark:bg-navy-600 dark:hover:bg-navy-500 disabled:opacity-60 rounded-lg transition-colors"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {savingTeacher
                          ? 'Menyimpan...'
                          : editingTeacherId
                          ? 'Perbarui TTD Guru'
                          : 'Simpan TTD Guru'}
                      </button>
                    </div>
                  </form>

                  {/* Saved Individual Teacher Signatures List */}
                  {teacherSignatures.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Daftar TTD Personal Guru Tersimpan ({teacherSignatures.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {teacherSignatures.map((ts) => (
                          <div
                            key={ts.id}
                            className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                              editingTeacherId === ts.id
                                ? 'border-navy-600 bg-navy-50/50 dark:bg-navy-900/30'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                            }`}
                          >
                            <div className="w-16 h-11 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                              {ts.imageDataUrl && (
                                <img
                                  src={ts.imageDataUrl}
                                  alt={ts.guruNama}
                                  referrerPolicy="no-referrer"
                                  className="max-w-full max-h-full object-contain"
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {ts.guruNama}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                NBM. {ts.guruNbm || '-'} · {ts.widthMm}mm
                              </p>
                              <div className="flex items-center gap-2 mt-1">
                                <button
                                  type="button"
                                  onClick={() => startEditTeacher(ts)}
                                  className="text-[11px] font-semibold text-navy-700 dark:text-navy-300 hover:underline"
                                >
                                  Edit
                                </button>
                                <span className="text-slate-300 dark:text-slate-700">·</span>
                                <button
                                  type="button"
                                  onClick={() => void deleteTeacherSignature(ts.id)}
                                  className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline"
                                >
                                  Hapus
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Section B: Fallback Default Teacher Signature */}
                <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                  {renderSingleSignatureEditor(
                    'guruDefault',
                    'Tanda Tangan Guru Default / Cadangan',
                    'Digunakan otomatis bila guru penandatangan belum memiliki TTD personal di atas (disimpan bersama Pengaturan Utama).',
                    guruDefault,
                    setGuruDefault
                  )}
                </div>
              </div>
            )}

            {activeAssetTab === 'stamp' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Stempel / Cap Resmi Sekolah
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Menimpa area tanda tangan pejabat secara transparan seperti stempel tinta asli.
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={stamp.enabled}
                      onChange={(e) =>
                        setStamp((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="w-4 h-4 rounded border-slate-300 text-navy-800 focus:ring-navy-600"
                    />
                    <span>Tampilkan Cap Sekolah</span>
                  </label>
                </div>

                <ImageUploadDropzone
                  label="Stempel / Cap Sekolah"
                  hint="Unggah gambar cap/stempel sekolah (PNG transparan atau scan di kertas putih). Tinta biru/ungu/merah tetap terjaga saat latar putih dihapus."
                  imageDataUrl={stamp.imageDataUrl}
                  isProcessing={processingKey === 'stamp'}
                  isStamp
                  onFileSelected={(file) => void handleMainFileUpload('stamp', file)}
                  onClear={() => {
                    setRawSources((prev) => ({ ...prev, stamp: undefined }));
                    setStamp((prev) => ({ ...prev, imageDataUrl: '' }));
                  }}
                />

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Posisi Kolom Target Stempel
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                    {(
                      [
                        { id: 'kepsek', label: 'Kepala Sekolah' },
                        { id: 'kurikulum', label: 'National Curriculum Mgr' },
                        { id: 'both', label: 'Keduanya' },
                      ] as { id: StampTargetSigner; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStamp((prev) => ({ ...prev, target: opt.id }))}
                        className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors truncate ${
                          stamp.target === opt.id
                            ? 'bg-white dark:bg-slate-900 text-navy-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Crop className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
                      Pembersihan Latar &amp; Opasitas
                    </div>

                    <SliderRow
                      label="Sensitivitas Hapus Latar Putih"
                      value={stamp.whiteSensitivity}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(val) => {
                        setStamp((prev) => ({ ...prev, whiteSensitivity: val }));
                        const src = rawSources.stamp || stamp.imageDataUrl;
                        if (src) void reprocessMainAsset('stamp', src, val, stamp.autoCrop);
                      }}
                    />

                    <SliderRow
                      label="Transparansi Cap (Opasitas)"
                      value={Math.round(stamp.opacity * 100)}
                      min={15}
                      max={100}
                      step={1}
                      unit="%"
                      onChange={(val) =>
                        setStamp((prev) => ({
                          ...prev,
                          opacity: Math.round(val) / 100,
                        }))
                      }
                    />

                    <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Pangkas Otomatis (Auto-Crop)
                      </span>
                      <input
                        type="checkbox"
                        checked={stamp.autoCrop}
                        onChange={(e) => {
                          const nextCrop = e.target.checked;
                          setStamp((prev) => ({ ...prev, autoCrop: nextCrop }));
                          const src = rawSources.stamp || stamp.imageDataUrl;
                          if (src) {
                            void reprocessMainAsset('stamp', src, stamp.whiteSensitivity, nextCrop);
                          }
                        }}
                        className="w-4 h-4 rounded border-slate-300 text-navy-800 focus:ring-navy-600"
                      />
                    </label>
                  </div>

                  <div className="space-y-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <Sliders className="w-3.5 h-3.5 text-navy-700 dark:text-navy-300" />
                        Ukuran &amp; Posisi Geser Cap
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setStamp((prev) => ({
                            ...prev,
                            sizeMm: DEFAULT_STAMP_ASSET.sizeMm,
                            offsetXMm: DEFAULT_STAMP_ASSET.offsetXMm,
                            offsetYMm: DEFAULT_STAMP_ASSET.offsetYMm,
                            opacity: DEFAULT_STAMP_ASSET.opacity,
                          }))
                        }
                        className="text-[11px] font-semibold text-navy-700 dark:text-navy-300 hover:underline"
                      >
                        Reset
                      </button>
                    </div>

                    <SliderRow
                      label="Ukuran Diameter Cap"
                      value={stamp.sizeMm}
                      min={18}
                      max={52}
                      step={1}
                      unit=" mm"
                      onChange={(val) => setStamp((prev) => ({ ...prev, sizeMm: val }))}
                    />

                    <SliderRow
                      label="Geser Horizontal Cap (X)"
                      value={stamp.offsetXMm}
                      min={-28}
                      max={28}
                      step={0.5}
                      unit=" mm"
                      formatValue={(v) => `${v > 0 ? `+${v}` : v} mm`}
                      onChange={(val) => setStamp((prev) => ({ ...prev, offsetXMm: val }))}
                    />

                    <SliderRow
                      label="Geser Vertikal Cap (Y)"
                      value={stamp.offsetYMm}
                      min={-18}
                      max={18}
                      step={0.5}
                      unit=" mm"
                      formatValue={(v) => `${v > 0 ? `+${v}` : v} mm`}
                      onChange={(val) => setStamp((prev) => ({ ...prev, offsetYMm: val }))}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Sticky Live Paper Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-4">
          <div className="bg-slate-200/80 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Pratinjau Langsung Blok Pengesahan
                </h2>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Mode aktif: <strong className="text-navy-800 dark:text-navy-300">{mode === 'digital' ? 'Digital (Otomatis)' : 'Manual (Basah)'}</strong>
                </p>
              </div>

              <div className="inline-flex p-0.5 bg-white/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewLayout('3col')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    previewLayout === '3col'
                      ? 'bg-navy-800 text-white dark:bg-navy-600'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  3 Kolom
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLayout('2col')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    previewLayout === '2col'
                      ? 'bg-navy-800 text-white dark:bg-navy-600'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  2 Kolom
                </button>
              </div>
            </div>

            {previewLayout === '3col' && teacherSignatures.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  Simulasi Guru:
                </label>
                <select
                  value={previewTeacherId}
                  onChange={(e) => setPreviewTeacherId(e.target.value)}
                  className="flex-1 px-2.5 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Default / Guru Umum</option>
                  {teacherSignatures.map((ts) => (
                    <option key={ts.id} value={ts.id}>
                      {ts.guruNama} {ts.guruNbm ? `(NBM. ${ts.guruNbm})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* White Paper Sheet */}
            <div className="bg-white border border-slate-300 rounded-lg shadow-sm px-4 py-6 overflow-x-auto">
              <div className="min-w-[400px]">
                <div className="border-b border-dashed border-slate-300 pb-3 mb-4 text-center text-[10px] text-slate-400">
                  Akhir Tabel Laporan (PDF A4 / F4 Folio)
                </div>

                <SignatureBlockPreview
                  schoolProfile={schoolProfile}
                  signatureConfig={{
                    mode,
                    kepsek,
                    kurikulum,
                    guruDefault,
                    stamp,
                  }}
                  teacherSignatures={teacherSignatures}
                  showThirdSigner={previewLayout === '3col'}
                  thirdSignerRole="Penyusun, Guru Mata Pelajaran"
                  thirdSignerName={selectedPreviewTeacher.nama}
                  thirdSignerNbm={selectedPreviewTeacher.nbm}
                  previewTeacherAssetOverride={selectedPreviewTeacher.overrideAsset}
                  compact
                />
              </div>
            </div>

            {/* Readiness Summary Strip */}
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {[
                { label: 'TTD Kepala Sekolah', ready: Boolean(kepsek.imageDataUrl) },
                { label: 'TTD National Curriculum Mgr', ready: Boolean(kurikulum.imageDataUrl) },
                {
                  label: `TTD Guru (${teacherSignatures.length} personal${
                    guruDefault.imageDataUrl ? ' + default' : ''
                  })`,
                  ready: Boolean(guruDefault.imageDataUrl) || teacherSignatures.length > 0,
                },
                {
                  label: `Cap Sekolah (${Math.round(stamp.opacity * 100)}%)`,
                  ready: Boolean(stamp.enabled && stamp.imageDataUrl),
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700"
                >
                  <span className="text-slate-700 dark:text-slate-300 truncate">{item.label}</span>
                  <span
                    className={`font-semibold shrink-0 ${
                      item.ready
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.ready ? 'Siap' : 'Kosong'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
