export interface ProcessImageOptions {
  whiteSensitivity: number; // 0..100 (0 = keep background, 100 = aggressive removal)
  autoCrop: boolean;
  isStamp?: boolean;
  maxWidth?: number;
  maxHeight?: number;
  maxDataUrlLength?: number;
}

export interface ProcessedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  byteSize: number;
}

export const MAX_SIGNATURE_DATA_URL_LENGTH = 160000;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat berkas gambar. Pastikan format PNG/JPG/WebP valid.'));
    img.src = src;
  });
}

/**
 * Reads an uploaded image file and normalizes it into a crisp working Data URL
 * (max 760px) so real-time white-removal & auto-crop sliders stay instantaneous.
 */
export async function readUploadedSignatureFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Berkas harus berupa gambar (PNG, JPG, JPEG, atau WebP).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Ukuran berkas terlalu besar. Maksimal 8 MB sebelum diproses.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);
  const maxEdge = 760;
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

/**
 * Applies chroma-aware white-background removal (preserving colored blue/purple/red
 * ink stamps cleanly), optional tight auto-cropping, and size-safe PNG encoding for Firestore & PDF.
 */
export async function processSignatureOrStampImage(
  sourceDataUrl: string,
  options: ProcessImageOptions
): Promise<ProcessedImageResult> {
  if (!sourceDataUrl || !sourceDataUrl.startsWith('data:image/')) {
    return { dataUrl: '', width: 0, height: 0, byteSize: 0 };
  }

  const img = await loadImageElement(sourceDataUrl);
  const srcW = Math.max(1, img.naturalWidth || img.width || 1);
  const srcH = Math.max(1, img.naturalHeight || img.height || 1);

  const workCanvas = document.createElement('canvas');
  workCanvas.width = srcW;
  workCanvas.height = srcH;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) {
    return {
      dataUrl: sourceDataUrl.slice(0, MAX_SIGNATURE_DATA_URL_LENGTH),
      width: srcW,
      height: srcH,
      byteSize: sourceDataUrl.length,
    };
  }

  workCtx.drawImage(img, 0, 0, srcW, srcH);

  const sensitivity = Math.max(0, Math.min(100, Math.round(options.whiteSensitivity)));
  const imageData = workCtx.getImageData(0, 0, srcW, srcH);
  const data = imageData.data;

  if (sensitivity > 0) {
    // Cutoff maps sensitivity 1..100 -> luminance 254..138
    const cutoff = 255 - Math.round(sensitivity * 1.17);
    const feather = 26;
    const lowCut = Math.max(0, cutoff - feather);
    // Stamps often use colored ink (blue/purple/red), so require lower chroma to classify as paper
    const maxPaperChroma = options.isStamp ? 24 : 34;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (chroma <= maxPaperChroma) {
        if (lum >= cutoff) {
          data[i + 3] = 0;
        } else if (lum > lowCut) {
          const factor = (cutoff - lum) / feather;
          data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
        }
      } else if (lum >= Math.min(252, cutoff + 16) && chroma <= maxPaperChroma + 22) {
        // Gentle fringe cleanup on bright anti-aliased edges
        const factor = (255 - lum) / Math.max(8, 255 - cutoff);
        data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
      }
    }
    workCtx.putImageData(imageData, 0, 0);
  }

  // Compute tight bounding box if autoCrop is enabled
  let cropX = 0;
  let cropY = 0;
  let cropW = srcW;
  let cropH = srcH;

  if (options.autoCrop) {
    let minX = srcW;
    let minY = srcH;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < srcH; y++) {
      const rowOffset = y * srcW * 4;
      for (let x = 0; x < srcW; x++) {
        const alpha = data[rowOffset + x * 4 + 3];
        if (alpha > 14) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX >= minX && maxY >= minY) {
      const pad = 4;
      cropX = Math.max(0, minX - pad);
      cropY = Math.max(0, minY - pad);
      cropW = Math.min(srcW - cropX, maxX - minX + 1 + pad * 2);
      cropH = Math.min(srcH - cropY, maxY - minY + 1 + pad * 2);
    }
  }

  // Resize to print-sharp, Firestore-friendly dimensions
  const maxW = options.maxWidth ?? (options.isStamp ? 300 : 380);
  const maxH = options.maxHeight ?? (options.isStamp ? 300 : 190);
  const maxBytes = options.maxDataUrlLength ?? MAX_SIGNATURE_DATA_URL_LENGTH;

  let scale = Math.min(1, maxW / cropW, maxH / cropH);
  let outDataUrl = '';
  let outW = Math.max(1, Math.round(cropW * scale));
  let outH = Math.max(1, Math.round(cropH * scale));

  for (let attempt = 0; attempt < 5; attempt++) {
    outW = Math.max(1, Math.round(cropW * scale));
    outH = Math.max(1, Math.round(cropH * scale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) break;

    outCtx.clearRect(0, 0, outW, outH);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(workCanvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

    outDataUrl = outCanvas.toDataURL('image/png');
    if (outDataUrl.length <= maxBytes) break;
    scale *= 0.8;
  }

  return {
    dataUrl: outDataUrl,
    width: outW,
    height: outH,
    byteSize: outDataUrl.length,
  };
}

export function estimateDataUrlKb(dataUrl: string): number {
  if (!dataUrl) return 0;
  return Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
}
