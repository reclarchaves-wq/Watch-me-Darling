import jsQR from 'jsqr';
import QRCode from 'qrcode';

interface BarcodeResultLike {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<BarcodeResultLike[]>;
}

interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
}

export interface ParsedSmartwatchQr {
  kind: 'wmd-receiver' | 'generic-watch-qr' | 'partner-room';
  code: string;
  macAddress?: string;
  name: string;
  brandHint: string;
  rawPayload: string;
  roomCode?: string;
}

function normalizeMac(raw: string): string | undefined {
  const cleaned = raw.trim().toUpperCase().replace(/[^0-9A-F]/g, '');
  if (cleaned.length !== 12) return undefined;
  return cleaned.match(/.{2}/g)?.join(':');
}

function findMacInString(text: string): string | undefined {
  const delimitedMatch = text.match(/([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}/);
  if (delimitedMatch) {
    return normalizeMac(delimitedMatch[0]);
  }
  const compactMatch = text.match(/(?:^|[^0-9A-Za-z])([0-9A-Fa-f]{12})(?:$|[^0-9A-Za-z])/);
  if (compactMatch) {
    return normalizeMac(compactMatch[1]);
  }
  return undefined;
}

function detectBrandHint(raw: string, modelHint?: string): string {
  const haystack = `${raw} ${modelHint || ''}`.toLowerCase();
  if (haystack.includes('watchpair') || haystack.includes('watchmedarling')) {
    return 'Watch me Darling Receiver';
  }
  if (
    haystack.includes('s9 ultra') ||
    haystack.includes('s9-ultra') ||
    haystack.includes('gs9') ||
    haystack.includes('hk9') ||
    haystack.includes('watch9') ||
    haystack.includes('ultra9')
  ) {
    return 'S9 Ultra Smartwatch';
  }
  if (haystack.includes('wearos') || haystack.includes('wear os') || haystack.includes('google.com/wear')) {
    return 'Wear OS Smartwatch';
  }
  if (haystack.includes('samsung') || haystack.includes('galaxy') || haystack.includes('wearable')) {
    return 'Samsung Galaxy Watch';
  }
  if (haystack.includes('dafit') || haystack.includes('da fit') || haystack.includes('moyoung') || haystack.includes('colmi')) {
    return 'Da Fit / Colmi Watch';
  }
  if (haystack.includes('fitpro') || haystack.includes('hryfine') || haystack.includes('lefun') || haystack.includes('laxasfit')) {
    return 'FitPro / HryFine / Laxasfit';
  }
  if (haystack.includes('gloryfit') || haystack.includes('veryfit') || haystack.includes('ido')) {
    return 'GloryFit / VeryFit Watch';
  }
  if (haystack.includes('wearfit') || haystack.includes('mactive') || haystack.includes('rdfit') || haystack.includes('ferefit')) {
    return 'Wearfit Pro / RDFit Watch';
  }
  if (haystack.includes('zepp') || haystack.includes('amazfit') || haystack.includes('huami')) {
    return 'Amazfit / Zepp Watch';
  }
  if (haystack.includes('xiaomi') || haystack.includes('mifit') || haystack.includes('miwear') || haystack.includes('haylou')) {
    return 'Xiaomi / Haylou Watch';
  }
  if (haystack.includes('huawei') || haystack.includes('honor') || haystack.includes('hihonor')) {
    return 'Huawei / Honor Watch';
  }
  if (haystack.includes('noise') || haystack.includes('fireboltt') || haystack.includes('boat')) {
    return 'Noise / Fire-Boltt / boAt';
  }
  if (haystack.includes('garmin') || haystack.includes('fitbit') || haystack.includes('polar')) {
    return 'Garmin / Fitbit / Polar';
  }
  return 'Generic BLE Smartwatch';
}

function sanitizeCodeToken(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
}

export function parseAnySmartwatchQr(raw: string): ParsedSmartwatchQr | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. JSON payload encoded by many generic OEM smartwatches
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const str = (keys: string[]): string | undefined => {
        for (const k of keys) {
          const val = obj[k];
          if (typeof val === 'string' && val.trim()) return val.trim();
        }
        return undefined;
      };

      const watchPair = str(['watchPair', 'watch']);
      if (watchPair) {
        const code = sanitizeCodeToken(watchPair);
        if (code) {
          return {
            kind: 'wmd-receiver',
            code,
            name: str(['watchName', 'name']) || `QR Watch (${code})`,
            brandHint: 'Watch me Darling Receiver',
            rawPayload: trimmed,
          };
        }
      }

      const macRaw = str(['mac', 'macAddress', 'bt', 'ble', 'addr', 'address', 'bssid']);
      const macAddress = macRaw ? normalizeMac(macRaw) || findMacInString(macRaw) : findMacInString(trimmed);
      const model = str(['name', 'model', 'deviceName', 'devName', 'brand']);
      const idToken = str(['id', 'deviceId', 'devId', 'sn', 'serial', 'code']);
      const brandHint = detectBrandHint(trimmed, model);

      const code =
        (macAddress ? macAddress.replace(/:/g, '').slice(0, 12) : '') ||
        (idToken ? sanitizeCodeToken(idToken) : '');

      if (code || macAddress) {
        const resolvedCode = code || 'GENERIC-WATCH';
        const resolvedName = model
          ? model.slice(0, 32)
          : macAddress
          ? `${brandHint.split('/')[0].trim()} (${macAddress.slice(-5)})`
          : `Smartwatch (${resolvedCode.slice(0, 12)})`;
        return {
          kind: 'generic-watch-qr',
          code: resolvedCode,
          macAddress,
          name: resolvedName,
          brandHint,
          rawPayload: trimmed,
        };
      }
    } catch {
      // Continue to URL / key-value parsers
    }
  }

  // 2. URL or custom scheme (https://..., ble://..., wearos://..., fitpro://...)
  try {
    const normalizedForUrl = trimmed.includes('://')
      ? trimmed
      : trimmed.includes('?') && trimmed.includes('=')
      ? `https://watch.local/${trimmed.replace(/^\/+/, '')}`
      : '';

    if (normalizedForUrl) {
      const url = new URL(normalizedForUrl);
      const allParams = new URLSearchParams(url.search);
      if (url.hash.includes('=')) {
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
        hashParams.forEach((v, k) => {
          if (!allParams.has(k)) allParams.set(k, v);
        });
      }

      const watchPair = allParams.get('watchPair') || allParams.get('watch');
      if (watchPair) {
        const code = sanitizeCodeToken(watchPair);
        if (code) {
          const customName = allParams.get('watchName') || allParams.get('name');
          return {
            kind: 'wmd-receiver',
            code,
            name: customName ? customName.trim().slice(0, 32) : `QR Watch (${code})`,
            brandHint: 'Watch me Darling Receiver',
            rawPayload: trimmed,
          };
        }
      }

      const roomParam = allParams.get('room');
      if (roomParam) {
        const roomCode = roomParam.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
        if (roomCode) {
          return {
            kind: 'partner-room',
            code: roomCode,
            roomCode,
            name: `Partner Room ${roomCode}`,
            brandHint: 'Partner Room QR',
            rawPayload: trimmed,
          };
        }
      }

      const paramKeys = ['mac', 'm', 'bt', 'ble', 'addr', 'address', 'device', 'dev', 'deviceId', 'devId', 'sn', 'serial', 'id', 'code', 'p', 'd'];
      let paramVal = '';
      for (const k of paramKeys) {
        const v = allParams.get(k);
        if (v && v.trim()) {
          paramVal = v.trim();
          break;
        }
      }

      const modelName =
        allParams.get('name') ||
        allParams.get('model') ||
        allParams.get('deviceName') ||
        allParams.get('brand') ||
        undefined;

      const macAddress =
        (paramVal ? normalizeMac(paramVal) || findMacInString(paramVal) : undefined) ||
        findMacInString(trimmed);

      const brandHint = detectBrandHint(trimmed, modelName);

      if (macAddress || paramVal) {
        const code = macAddress
          ? macAddress.replace(/:/g, '')
          : sanitizeCodeToken(paramVal);
        if (code.length >= 3) {
          const friendlyName = modelName
            ? modelName.trim().slice(0, 32)
            : macAddress
            ? `${brandHint.split('/')[0].trim()} (${macAddress.slice(-5)})`
            : `${brandHint.split('/')[0].trim()} (${code.slice(0, 10)})`;
          return {
            kind: 'generic-watch-qr',
            code,
            macAddress,
            name: friendlyName,
            brandHint,
            rawPayload: trimmed,
          };
        }
      }

      // Fallback for brand download/pair QR URLs with path segment
      const pathSegments = url.pathname.split('/').filter(Boolean);
      const lastSeg = pathSegments[pathSegments.length - 1];
      if (lastSeg && lastSeg.length >= 4 && !/^(app|download|index|home)$/i.test(lastSeg)) {
        const segCode = sanitizeCodeToken(lastSeg);
        if (segCode.length >= 4) {
          return {
            kind: 'generic-watch-qr',
            code: segCode,
            macAddress,
            name: modelName?.trim().slice(0, 32) || `${brandHint.split('/')[0].trim()} (${segCode.slice(0, 8)})`,
            brandHint,
            rawPayload: trimmed,
          };
        }
      }
    }
  } catch {
    // Not a URL; fall through to delimited/MAC/plain-code parsing
  }

  // 3. Key-value / pipe / semicolon generic watch QR strings (e.g. "DF|AA:BB:CC:DD:EE:FF|Watch7" or "MAC:AABBCCDDEEFF;NAME:SW02")
  const macFound = findMacInString(trimmed);
  const nameMatch = trimmed.match(/(?:name|model|dev|watch)[:=]\s*([A-Za-z0-9 _-]{2,28})/i);
  const detectedName = nameMatch?.[1]?.trim();
  const brandHint = detectBrandHint(trimmed, detectedName);

  if (macFound) {
    const code = macFound.replace(/:/g, '');
    return {
      kind: 'generic-watch-qr',
      code,
      macAddress: macFound,
      name: detectedName || `${brandHint.split('/')[0].trim()} (${macFound.slice(-5)})`,
      brandHint,
      rawPayload: trimmed,
    };
  }

  // 4. Plain Watch Code / Pairing ID (e.g., WMD-W482, WATCH-8842, SW-9012, etc.)
  const cleaned = sanitizeCodeToken(trimmed.replace(/[:|_]/g, '-'));
  if (cleaned.length >= 4) {
    return {
      kind: 'generic-watch-qr',
      code: cleaned,
      name: detectedName || `Smartwatch (${cleaned.slice(0, 12)})`,
      brandHint,
      rawPayload: trimmed,
    };
  }

  return null;
}

export function parseRoomQr(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const param = parsed.searchParams.get('room');
    if (param) {
      return param.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) || null;
    }
  } catch {
    // Not a URL; inspect as direct room code
  }
  const match = trimmed.toUpperCase().match(/[A-Z0-9]{2,8}-[A-Z0-9]{2,8}|[A-Z0-9]{4,12}/);
  return match ? match[0].slice(0, 16) : null;
}

export async function decodeQrFromVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): Promise<string | null> {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  const DetectorCtor = (window as WindowWithBarcodeDetector).BarcodeDetector;
  if (DetectorCtor) {
    try {
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const hits = await detector.detect(video);
      const val = hits[0]?.rawValue;
      if (val) return val;
    } catch {
      // Fall back to jsQR canvas frame scan
    }
  }

  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.max(1, Math.round(video.videoWidth * scale));
  const h = Math.max(1, Math.round(video.videoHeight * scale));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const result = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
  return result?.data || null;
}

async function loadImageSourceFromFile(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  try {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    };
  } catch {
    // Fallback via HTMLImageElement (supports SVG QR downloads and edge-case image formats)
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = objectUrl;
      });
      return {
        width: img.naturalWidth || 512,
        height: img.naturalHeight || 512,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err;
    }
  }
}

export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const source = await loadImageSourceFromFile(file);
  try {
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(source.width, source.height));
    const w = Math.max(1, Math.round(source.width * scale));
    const h = Math.max(1, Math.round(source.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    // White backdrop ensures transparent PNG/SVG QR files decode cleanly
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    source.draw(ctx, w, h);

    const DetectorCtor = (window as WindowWithBarcodeDetector).BarcodeDetector;
    if (DetectorCtor) {
      try {
        const detector = new DetectorCtor({ formats: ['qr_code'] });
        const hits = await detector.detect(canvas);
        const val = hits[0]?.rawValue;
        if (val) return val;
      } catch {
        // Fall back to jsQR
      }
    }

    const imgData = ctx.getImageData(0, 0, w, h);
    const result = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
    return result?.data || null;
  } finally {
    source.cleanup();
  }
}

export async function downloadQrPngFile(payload: string, filename: string): Promise<void> {
  const dataUrl = await QRCode.toDataURL(payload, {
    width: 512,
    margin: 3,
    color: {
      dark: '#0D0C0F',
      light: '#F5F2EE',
    },
  });
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

