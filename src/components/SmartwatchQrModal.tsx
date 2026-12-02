import {
  Bluetooth,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  QrCode,
  RefreshCw,
  Square,
  Upload,
  Watch,
  Waves,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  autoSyncS9UltraFallback,
  BASIC_WATCH_APPS,
  coBindWithBasicWatchApp,
  disconnectSmartwatch,
  isWatchAlertPermissionGranted,
  isWebBluetoothSupported,
  requestWatchAlertPermission,
  scanAndPairS9Ultra,
  scanAndPairSmartwatch,
} from '../engines/bluetoothBridge.ts';
import type { WatchDeviceState } from '../types.ts';
import {
  decodeQrFromImageFile,
  decodeQrFromVideo,
  downloadQrPngFile,
  parseAnySmartwatchQr,
  type ParsedSmartwatchQr,
} from '../utils/qrScanner.ts';
import { DarlingWordmark } from './DarlingWordmark.tsx';

interface SmartwatchQrModalProps {
  open: boolean;
  isInitialOnboarding: boolean;
  initialTab?: 'show' | 'scan' | 'bluetooth';
  onClose: () => void;
  watchCode: string;
  onChangeWatchCode: (nextCode: string) => void;
  watch: WatchDeviceState;
  onUpdateWatch: (next: WatchDeviceState) => void;
  onTestWatchVibration: () => void;
  onCompleteOnboarding: () => void;
  onJoinPartnerRoom?: (roomCode: string) => void;
}

const GENERIC_WATCH_PRESETS = [
  { id: 's9-ultra', label: 'S9 Ultra Smartwatch (Auto-Sync)', watchName: 'S9 Ultra' },
  { id: 'generic', label: 'Any Generic Smartwatch', watchName: 'Generic Smartwatch' },
  { id: 'wearos', label: 'Wear OS / Galaxy Watch', watchName: 'Wear OS Watch' },
  { id: 'oem-fit', label: 'FitPro / Da Fit / GloryFit', watchName: 'Smartband BLE Watch' },
  { id: 'zepp-mi', label: 'Amazfit / Xiaomi / Huawei', watchName: 'Fitness Smartwatch' },
  { id: 'wrist-phone', label: 'Companion Phone Wrist Mode', watchName: 'Wrist Companion' },
] as const;

const SYSTEM_BT_WATCH_SUGGESTIONS = [
  'S9 Ultra',
  'GS9 Ultra',
  'HK9 Ultra',
  'Galaxy Watch',
  'Wear OS Watch',
  'Apple Watch',
  'Amazfit / Zepp Watch',
  'FitPro / Da Fit Watch',
];

export function SmartwatchQrModal({
  open,
  isInitialOnboarding,
  initialTab = 'show',
  onClose,
  watchCode,
  onChangeWatchCode,
  watch,
  onUpdateWatch,
  onTestWatchVibration,
  onCompleteOnboarding,
  onJoinPartnerRoom,
}: SmartwatchQrModalProps) {
  const [tab, setTab] = useState<'show' | 'scan' | 'bluetooth'>(initialTab);
  const [watchPresetId, setWatchPresetId] = useState<string>('s9-ultra');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [qrDownloaded, setQrDownloaded] = useState(false);
  const [isQrDragOver, setIsQrDragOver] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [manualWatchCode, setManualWatchCode] = useState('');
  const [bleScanning, setBleScanning] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [lastScannedQr, setLastScannedQr] = useState<ParsedSmartwatchQr | null>(null);

  // Co-Bind / System Bluetooth Watch Binding state (works even when bound to basic watch app)
  const [basicWatchApp, setBasicWatchApp] = useState<string>(BASIC_WATCH_APPS[0]);
  const [btWatchName, setBtWatchName] = useState('S9 Ultra');
  const [btWatchMac, setBtWatchMac] = useState('');
  const [enablePeakAlerts, setEnablePeakAlerts] = useState<boolean>(
    () => isWatchAlertPermissionGranted()
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  const selectedPreset = useMemo(
    () => GENERIC_WATCH_PRESETS.find((p) => p.id === watchPresetId) ?? GENERIC_WATCH_PRESETS[0],
    [watchPresetId]
  );

  const watchPairUrl = useMemo(() => {
    const base =
      typeof window !== 'undefined' ? window.location.origin : 'https://watchmedarling.app';
    const url = new URL(base);
    url.searchParams.set('watchPair', watchCode);
    if (selectedPreset.id !== 'generic') {
      url.searchParams.set('watchName', selectedPreset.watchName);
    }
    return url.toString();
  }, [watchCode, selectedPreset]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void QRCode.toDataURL(watchPairUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0D0C0F',
        light: '#F5F2EE',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [open, watchPairUrl]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open || tab !== 'scan') {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [open, tab, stopCamera]);

  const applyScannedWatch = useCallback(
    (parsed: ParsedSmartwatchQr) => {
      if (parsed.kind === 'partner-room' && parsed.roomCode) {
        setLastScannedQr(parsed);
        if (onJoinPartnerRoom) {
          onJoinPartnerRoom(parsed.roomCode);
          setStatusNote(
            `Partner Room QR detected (${parsed.roomCode}) and linked to Couple Control.`
          );
        } else {
          setStatusNote(`Partner Room QR detected (${parsed.roomCode}).`);
        }
        return;
      }

      setLastScannedQr(parsed);
      setBtWatchName(parsed.name);
      if (parsed.macAddress) setBtWatchMac(parsed.macAddress);
      onChangeWatchCode(parsed.code);
      onUpdateWatch({
        connected: true,
        name: parsed.name,
        platformBridge: 'qr-watch-link',
        batteryLevel: null,
        firmwareNote: parsed.macAddress
          ? `Vibration Only · ${parsed.brandHint} (${parsed.macAddress})`
          : `Vibration Only · ${parsed.brandHint} (${parsed.code})`,
        watchPairCode: parsed.code,
        macAddress: parsed.macAddress,
        brandHint: parsed.brandHint,
        qrPayload: parsed.rawPayload,
      });
      setStatusNote(
        parsed.macAddress
          ? `Generic watch QR paired (${parsed.name} · ${parsed.macAddress}). Vibration-only active.`
          : `Smartwatch paired via QR (${parsed.name} · ${parsed.code}). Vibration-only active.`
      );
    },
    [onChangeWatchCode, onJoinPartnerRoom, onUpdateWatch]
  );

  useEffect(() => {
    if (!cameraActive || !open || tab !== 'scan') return;
    let active = true;
    let timerId: number | undefined;

    if (!scanCanvasRef.current) {
      scanCanvasRef.current = document.createElement('canvas');
    }

    const tick = async () => {
      if (!active || !videoRef.current || !scanCanvasRef.current) return;
      try {
        const raw = await decodeQrFromVideo(videoRef.current, scanCanvasRef.current);
        const parsed = raw ? parseAnySmartwatchQr(raw) : null;
        if (parsed && active) {
          stopCamera();
          applyScannedWatch(parsed);
          setTab('show');
          return;
        }
      } catch {
        // Ignore transient frame decode errors
      }
      if (active) {
        timerId = window.setTimeout(() => {
          if (active) void tick();
        }, 220);
      }
    };

    void tick();
    return () => {
      active = false;
      if (timerId) window.clearTimeout(timerId);
    };
  }, [cameraActive, open, tab, stopCamera, applyScannedWatch]);

  if (!open) return null;

  const handleCopyWatchUrl = async () => {
    try {
      await navigator.clipboard.writeText(watchPairUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadWatchQr = async () => {
    try {
      await downloadQrPngFile(
        watchPairUrl,
        `watch-me-darling-watch-qr-${watchCode.toLowerCase()}.png`
      );
      setQrDownloaded(true);
      setStatusNote(`Downloaded QR file for Watch ID ${watchCode}.`);
      setTimeout(() => setQrDownloaded(false), 2000);
    } catch {
      setStatusNote('Unable to export QR PNG right now.');
    }
  };

  const handleRegenerateCode = () => {
    const nextCode = `WMD-W${Math.floor(100 + Math.random() * 900)}`;
    onChangeWatchCode(nextCode);
    setLastScannedQr(null);
    setStatusNote(null);
  };

  const handleStartCamera = async () => {
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        'Camera access unavailable here. Load a downloaded QR file, paste the code below, or switch to Bluetooth Bind.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch (err: unknown) {
      setScanError(
        err instanceof Error
          ? err.message
          : 'Camera permission denied. Load a downloaded QR file or switch to Bluetooth Bind.'
      );
      stopCamera();
    }
  };

  const processQrFile = async (file: File) => {
    setScanError(null);
    try {
      const raw = await decodeQrFromImageFile(file);
      const parsed = raw ? parseAnySmartwatchQr(raw) : null;
      if (parsed) {
        applyScannedWatch(parsed);
        setTab('show');
      } else {
        setScanError(
          'No smartwatch QR code detected in that file. Try cropping closer to the QR or use Bluetooth Bind.'
        );
      }
    } catch {
      setScanError('Unable to decode QR from that file. Supported formats: PNG, JPG, WebP, SVG.');
    }
  };

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processQrFile(file);
  };

  const handleManualPair = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAnySmartwatchQr(manualWatchCode);
    if (!parsed) {
      setScanError(
        'Enter any smartwatch QR URL, MAC address (AA:BB:CC:DD:EE:FF), or pairing ID (e.g. WMD-W482).'
      );
      return;
    }
    setScanError(null);
    applyScannedWatch(parsed);
    setManualWatchCode('');
    setTab('show');
  };

  const handleDirectBlePair = async () => {
    setStatusNote(null);
    setBleScanning(true);
    try {
      const paired = await scanAndPairSmartwatch({
        expectedName: lastScannedQr?.name || btWatchName || watch.name,
        expectedMac: lastScannedQr?.macAddress || btWatchMac || watch.macAddress,
        watchPairCode: lastScannedQr?.code || watch.watchPairCode || watchCode,
        brandHint: lastScannedQr?.brandHint || watch.brandHint,
      });
      onUpdateWatch(paired);
      setStatusNote(`Bluetooth paired with ${paired.name} (${paired.firmwareNote}). Auto-sync enabled.`);
    } catch {
      setStatusNote(
        `Watch not listed or held exclusively by ${basicWatchApp}? Use "Co-Bind" or "Auto Sync S9 Ultra" below.`
      );
    } finally {
      setBleScanning(false);
    }
  };

  const handleAutoSyncS9Ultra = async () => {
    setStatusNote(null);
    setBleScanning(true);
    setBtWatchName('S9 Ultra');
    try {
      if (isWebBluetoothSupported()) {
        const paired = await scanAndPairS9Ultra({
          expectedMac: btWatchMac || watch.macAddress,
          watchPairCode: watch.watchPairCode || watchCode,
        });
        onUpdateWatch(paired);
        setStatusNote(
          `S9 Ultra auto-synced via BLE (${paired.firmwareNote}). Will auto-reconnect on next open.`
        );
        return;
      }
    } catch {
      // Fallback seamlessly to Co-Bind alongside Wearfit Pro / FitPro / Laxasfit
    } finally {
      setBleScanning(false);
    }

    let alertsReady = enablePeakAlerts;
    if (enablePeakAlerts && !isWatchAlertPermissionGranted()) {
      alertsReady = await requestWatchAlertPermission();
      setEnablePeakAlerts(alertsReady);
    }
    const synced = autoSyncS9UltraFallback({
      basicApp: basicWatchApp,
      watchPairCode: watch.watchPairCode || watchCode,
      macAddress: btWatchMac,
      enablePeakAlerts: alertsReady,
    });
    onUpdateWatch(synced);
    setStatusNote(
      `S9 Ultra auto-synced alongside ${basicWatchApp} (Vibration Only). Saved for automatic sync on launch.`
    );
  };

  const handleTogglePeakAlerts = async (checked: boolean) => {
    if (!checked) {
      setEnablePeakAlerts(false);
      return;
    }
    const granted = await requestWatchAlertPermission();
    setEnablePeakAlerts(granted);
    if (!granted) {
      setStatusNote(
        'Browser alerts were blocked. Watch vibration still works via device haptics & QR Wrist Receiver.'
      );
    }
  };

  const handleCoBindBasicApp = async (e: React.FormEvent) => {
    e.preventDefault();
    let alertsReady = enablePeakAlerts;
    if (enablePeakAlerts && !isWatchAlertPermissionGranted()) {
      alertsReady = await requestWatchAlertPermission();
      setEnablePeakAlerts(alertsReady);
    }
    const bound = coBindWithBasicWatchApp({
      basicApp: basicWatchApp,
      watchName: btWatchName,
      macAddress: btWatchMac,
      watchPairCode: watch.watchPairCode || watchCode,
      enablePeakAlerts: alertsReady,
    });
    onUpdateWatch(bound);
    setStatusNote(
      `Co-bound with ${bound.name} while keeping ${basicWatchApp} connected! Vibration-only pulses active.`
    );
  };

  const handleDisconnectBluetooth = () => {
    disconnectSmartwatch();
    onUpdateWatch({
      connected: false,
      name: 'Smartwatch Bridge',
      platformBridge: 'virtual-wrist',
      batteryLevel: null,
      firmwareNote: 'Disconnected · Ready for QR or Bluetooth bind',
    });
    setStatusNote('Smartwatch disconnected.');
  };

  const handleProceed = () => {
    if (isInitialOnboarding) {
      onCompleteOnboarding();
    } else {
      onClose();
    }
  };

  const handleSkipVirtual = () => {
    onUpdateWatch({
      connected: false,
      name: 'Virtual Watch Bridge',
      platformBridge: 'virtual-wrist',
      batteryLevel: null,
      firmwareNote: 'Virtual wrist pulse active',
    });
    if (isInitialOnboarding) {
      onCompleteOnboarding();
    } else {
      onClose();
    }
  };

  const webBleReady = isWebBluetoothSupported();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Smartwatch QR and Bluetooth Pairing"
      className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-[#09080B]/92 backdrop-blur-md p-4"
    >
      <div className="my-auto max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#E85D75]/35 bg-[#16141A] p-6 sm:p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            {isInitialOnboarding && (
              <div className="mb-2">
                <DarlingWordmark variant="compact" />
              </div>
            )}
            <span className="text-xs font-semibold text-[#E8C5A5]">
              {isInitialOnboarding
                ? 'Step 1 · Before Anything Else'
                : 'Smartwatch QR & Bluetooth Bridge'}
            </span>
            <h2 className="font-display mt-1 text-2xl font-medium text-[#F5F2EE] text-balance">
              Pair Smartwatch (QR or Bluetooth)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A099A8]">
              Connect any smartwatch via QR code or Bluetooth binding for silent{' '}
              <strong className="text-[#F5F2EE]">Vibration-Only</strong> pulses while audio stays inside your earbuds.
            </p>
          </div>
          {!isInitialOnboarding && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close smartwatch pairing"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0D0C0F] text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Live Watch Link Status Banner */}
        <div
          className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs ${
            watch.connected
              ? 'border-[#E8C5A5]/50 bg-[#1F1A24] text-[#F5F2EE]'
              : 'border-white/[0.08] bg-[#0D0C0F] text-[#A099A8]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {watch.connected ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E8C5A5]" />
            ) : (
              <Watch className="h-4 w-4 shrink-0 text-[#E85D75]" />
            )}
            <span className="truncate">
              {watch.connected
                ? `${watch.name} · ${watch.firmwareNote}`
                : `Ready for QR or Bluetooth Bind · ID ${watchCode}`}
            </span>
          </div>
          {watch.connected && (
            <button
              type="button"
              onClick={onTestWatchVibration}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#E85D75]/20 px-3 py-1.5 text-xs font-semibold text-[#F5F2EE] hover:bg-[#E85D75]/35 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Waves className="h-3.5 w-3.5 text-[#E85D75]" />
              Test Pulse
            </button>
          )}
        </div>

        {/* 3 Equal Pairing Modes: Show Wrist QR | Scan Watch QR | Bluetooth Bind */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-white/[0.08] bg-[#0D0C0F] p-1">
          <button
            type="button"
            onClick={() => setTab('show')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'show'
                ? 'bg-[#E85D75] text-white'
                : 'text-[#A099A8] hover:text-[#F5F2EE]'
            }`}
          >
            <QrCode className="h-4 w-4 shrink-0" />
            <span>Wrist QR</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'scan'
                ? 'bg-[#E85D75] text-white'
                : 'text-[#A099A8] hover:text-[#F5F2EE]'
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" />
            <span>Scan QR</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bluetooth')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'bluetooth'
                ? 'bg-[#E85D75] text-white'
                : 'text-[#A099A8] hover:text-[#F5F2EE]'
            }`}
          >
            <Bluetooth className="h-4 w-4 shrink-0" />
            <span>Bluetooth Bind</span>
          </button>
        </div>

        {tab === 'show' && (
          <div className="mt-4 flex flex-col items-center rounded-2xl border border-white/[0.06] bg-[#0D0C0F] p-5 text-center">
            <div className="mb-3 w-full max-w-xs text-left">
              <label
                htmlFor="generic-watch-preset"
                className="block text-[11px] font-medium text-[#A099A8]"
              >
                Smartwatch Profile
              </label>
              <select
                id="generic-watch-preset"
                value={watchPresetId}
                onChange={(e) => setWatchPresetId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
              >
                {GENERIC_WATCH_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-2xl border border-white/15 bg-[#F5F2EE] p-3.5 shadow-xl">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Smartwatch QR pairing code ${watchCode}`}
                  className="h-44 w-44 rounded-lg"
                />
              ) : (
                <div className="flex h-44 w-44 items-center justify-center text-xs text-[#0D0C0F]">
                  Generating Watch QR...
                </div>
              )}
            </div>

            <div className="mt-3">
              <div className="font-mono-tabular text-sm font-semibold text-[#F5F2EE]">
                Watch Pair ID: {watchCode}
              </div>
              {lastScannedQr?.macAddress && (
                <div className="font-mono-tabular mt-0.5 text-[11px] text-[#E8C5A5]">
                  MAC {lastScannedQr.macAddress} · {lastScannedQr.brandHint}
                </div>
              )}
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#A099A8]">
                Scan this QR with your smartwatch browser, use{' '}
                <strong className="text-[#F5F2EE]">Scan QR</strong> on your watch&apos;s settings QR, or switch to{' '}
                <strong className="text-[#F5F2EE]">Bluetooth Bind</strong>.
              </p>
            </div>

            <div className="mt-4 grid w-full grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadWatchQr()}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E8C5A5]/40 bg-[#1F1A24] px-2.5 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#2A2331] cursor-pointer whitespace-nowrap"
              >
                {qrDownloaded ? (
                  <Check className="h-3.5 w-3.5 text-[#E8C5A5]" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-[#E8C5A5]" />
                )}
                <span>{qrDownloaded ? 'Saved PNG' : 'Download QR'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyWatchUrl()}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#16141A] px-2.5 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#E8C5A5]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </button>
              <button
                type="button"
                onClick={handleRegenerateCode}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#16141A] px-2.5 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#E85D75]" />
                <span>New QR</span>
              </button>
            </div>
          </div>
        )}

        {tab === 'scan' && (
          <div className="mt-4 space-y-3 rounded-2xl border border-white/[0.06] bg-[#0D0C0F] p-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsQrDragOver(true);
              }}
              onDragLeave={() => setIsQrDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsQrDragOver(false);
                const droppedFile = e.dataTransfer.files?.[0];
                if (droppedFile) void processQrFile(droppedFile);
              }}
              className={`relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-xl border bg-[#16141A] transition-colors ${
                isQrDragOver ? 'border-[#E85D75] bg-[#1E1822]' : 'border-white/10'
              }`}
            >
              {cameraActive ? (
                <>
                  <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                  <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-[#E85D75]/80" />
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="absolute bottom-3 right-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0D0C0F]/90 px-3 py-1.5 text-xs font-medium text-[#F5F2EE] border border-white/15 hover:bg-[#231F2B] cursor-pointer"
                  >
                    <Square className="h-3 w-3 text-[#E85D75]" />
                    <span>Stop Camera</span>
                  </button>
                </>
              ) : (
                <div className="p-5 text-center">
                  <Watch className="mx-auto h-7 w-7 text-[#E8C5A5]" />
                  <p className="mt-2 text-xs text-[#A099A8] leading-relaxed">
                    Scan with camera or drop/load a downloaded QR file (PNG, JPG, WebP, SVG) from any smartwatch.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleStartCamera()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Start Camera Scan</span>
                    </button>
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0C0F] px-4 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#221E29] whitespace-nowrap">
                      <Upload className="h-3.5 w-3.5 text-[#E8C5A5]" />
                      <span>Load QR from File</span>
                      <input
                        type="file"
                        accept="image/*,.svg,.png,.jpg,.jpeg,.webp"
                        onChange={(e) => void handleQrImageUpload(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            {scanError && <p className="text-xs text-[#F47286]">{scanError}</p>}

            <form onSubmit={handleManualPair} className="space-y-1.5 pt-1">
              <label htmlFor="manual-watch-qr" className="block text-[11px] font-medium text-[#A099A8]">
                Or paste any watch QR link, Bluetooth MAC, or watch ID
              </label>
              <div className="flex gap-2">
                <input
                  id="manual-watch-qr"
                  type="text"
                  value={manualWatchCode}
                  onChange={(e) => setManualWatchCode(e.target.value)}
                  placeholder="AA:BB:CC:DD:EE:FF, ?watchPair=..., or WATCH-8842"
                  className="h-11 flex-1 rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] placeholder:text-[#6E6778] focus:border-[#E85D75] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#25212C] px-4 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#322C3B] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Link Watch
                </button>
              </div>
            </form>

            <p className="text-[11px] text-[#8F8898]">
              Supported QR formats · Wear OS · Galaxy Watch · FitPro · Da Fit · GloryFit · VeryFit · Wearfit · Amazfit · Raw MAC · Watch me Darling QR
            </p>
          </div>
        )}

        {tab === 'bluetooth' && (
          <div className="mt-4 space-y-4 rounded-2xl border border-white/[0.06] bg-[#0D0C0F] p-5">
            {/* Instant 1-Tap S9 Ultra Auto-Sync */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E85D75]/35 bg-[#1B1520] p-3.5">
              <div>
                <div className="text-xs font-semibold text-[#F5F2EE]">
                  S9 Ultra Instant Auto-Sync
                </div>
                <p className="mt-0.5 text-[11px] text-[#A099A8]">
                  Pairs &amp; remembers your S9 Ultra for automatic vibration sync every time you open the app.
                </p>
              </div>
              <button
                type="button"
                disabled={bleScanning}
                onClick={() => void handleAutoSyncS9Ultra()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Watch className="h-3.5 w-3.5" />
                <span>{bleScanning ? 'Syncing S9 Ultra...' : 'Auto Sync S9 Ultra'}</span>
              </button>
            </div>

            {/* Option 1: Co-Bind While Watch Is Connected to Its Basic App */}
            <form onSubmit={(e) => void handleCoBindBasicApp(e)} className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F5F2EE]">
                  1. Co-Bind While Watch Is Bound to Its Basic App
                </h3>
                <p className="mt-0.5 text-xs text-[#A099A8] leading-relaxed">
                  Already connected to Wearfit Pro, FitPro, Laxasfit, Da Fit, or GloryFit? Keep your basic watch app connected — no unpairing needed.
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="basic-watch-app"
                    className="block text-[11px] font-medium text-[#A099A8]"
                  >
                    Watch&apos;s Basic Companion App
                  </label>
                  <select
                    id="basic-watch-app"
                    value={basicWatchApp}
                    onChange={(e) => setBasicWatchApp(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                  >
                    {BASIC_WATCH_APPS.map((appName) => (
                      <option key={appName} value={appName}>
                        {appName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="bt-watch-name"
                    className="block text-[11px] font-medium text-[#A099A8]"
                  >
                    Watch Name / Model
                  </label>
                  <input
                    id="bt-watch-name"
                    type="text"
                    value={btWatchName}
                    onChange={(e) => setBtWatchName(e.target.value)}
                    placeholder="e.g. Colmi P71 or Galaxy Watch"
                    list="bt-watch-suggestions"
                    className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] placeholder:text-[#6E6778] focus:border-[#E85D75] focus:outline-none"
                  />
                  <datalist id="bt-watch-suggestions">
                    {SYSTEM_BT_WATCH_SUGGESTIONS.map((model) => (
                      <option key={model} value={model} />
                    ))}
                  </datalist>
                </div>
              </div>

              <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#16141A] px-3 py-2 text-xs text-[#D3CDD9]">
                <span>Mirror Peak Pulses via Basic App Watch Alerts</span>
                <input
                  type="checkbox"
                  checked={enablePeakAlerts}
                  onChange={(e) => void handleTogglePeakAlerts(e.target.checked)}
                  className="h-4 w-4 accent-[#E85D75]"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <input
                  id="bt-watch-mac"
                  aria-label="Optional Bluetooth MAC Address"
                  type="text"
                  value={btWatchMac}
                  onChange={(e) => setBtWatchMac(e.target.value)}
                  placeholder="Optional Watch MAC (AA:BB:CC:DD:EE:FF)"
                  className="h-11 flex-1 min-w-[200px] rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] placeholder:text-[#6E6778] focus:border-[#E85D75] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] cursor-pointer whitespace-nowrap"
                >
                  Co-Bind Watch
                </button>
              </div>
            </form>

            {/* Option 2: Direct BLE GATT Scan (For Unbound or Multi-BLE Watches) */}
            <div className="border-t border-white/[0.06] pt-4 space-y-2.5">
              <div>
                <h3 className="text-sm font-semibold text-[#F5F2EE]">
                  2. Direct Bluetooth LE Scan (Unbound / Multi-BLE)
                </h3>
                <p className="mt-0.5 text-xs text-[#A099A8] leading-relaxed">
                  If your smartwatch supports multiple BLE connections or isn&apos;t held by its stock app, scan directly via BLE GATT.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bleScanning}
                  onClick={() => void handleDirectBlePair()}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#E8C5A5]/45 bg-[#1F1A24] px-4 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#2A2331] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Bluetooth className="h-4 w-4 text-[#E8C5A5] shrink-0" />
                  <span>
                    {bleScanning
                      ? 'Scanning Nearby BLE Watches...'
                      : 'Scan Direct BLE Watch'}
                  </span>
                </button>
                {watch.connected && (
                  <button
                    type="button"
                    onClick={handleDisconnectBluetooth}
                    className="min-h-[44px] rounded-xl border border-white/10 bg-[#16141A] px-3.5 py-2 text-xs font-medium text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer whitespace-nowrap"
                  >
                    Disconnect
                  </button>
                )}
              </div>

              <p className="text-[11px] text-[#8F8898]">
                {webBleReady
                  ? 'Tip: Enable App Alerts for your browser inside your watch’s basic app so peak vibrations pass straight to your wrist.'
                  : 'iOS Safari / WebView uses Option 1 (Co-Bind) alongside your watch’s basic app.'}
              </p>
            </div>
          </div>
        )}

        {statusNote && (
          <p className="mt-3 text-xs text-[#E8C5A5] leading-relaxed">{statusNote}</p>
        )}

        {/* Quick Mode Switch + Continue Actions */}
        <div className="mt-4 space-y-2.5 border-t border-white/[0.06] pt-4">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {tab !== 'bluetooth' ? (
              <button
                type="button"
                onClick={() => setTab('bluetooth')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#0D0C0F] px-4 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer whitespace-nowrap"
              >
                <Bluetooth className="h-4 w-4 text-[#E8C5A5] shrink-0" />
                <span>
                  {lastScannedQr?.kind === 'generic-watch-qr'
                    ? 'Open Bluetooth Binding'
                    : 'Use Bluetooth Binding Instead'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setTab('scan')}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#0D0C0F] px-4 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer whitespace-nowrap"
              >
                <QrCode className="h-4 w-4 text-[#E8C5A5] shrink-0" />
                <span>Use Watch QR Code Instead</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleProceed}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                watch.connected
                  ? 'bg-[#E85D75] text-white hover:bg-[#d94d66]'
                  : 'bg-[#25212C] text-[#F5F2EE] hover:bg-[#322C3B]'
              }`}
            >
              <span>
                {watch.connected
                  ? 'Continue to Watch me Darling'
                  : 'Continue after Pairing'}
              </span>
            </button>
          </div>

          {isInitialOnboarding && !watch.connected && (
            <div className="text-center">
              <button
                type="button"
                onClick={handleSkipVirtual}
                className="min-h-[36px] text-xs text-[#8F8898] underline-offset-2 hover:text-[#D3CDD9] hover:underline cursor-pointer"
              >
                Skip for now &amp; preview with Virtual Watch Simulator
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
