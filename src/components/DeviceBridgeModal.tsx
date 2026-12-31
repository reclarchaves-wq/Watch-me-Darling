import { Bluetooth, Headphones, QrCode, RefreshCw, Smartphone, Vibrate, Watch, Waves, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  autoSyncS9UltraFallback,
  BASIC_WATCH_APPS,
  canPickAudioOutputDevice,
  coBindWithBasicWatchApp,
  disconnectSmartwatch,
  findPreferredEarbudOutput,
  isLikelyWatchAudioLabel,
  isMobileVibrateSupported,
  isWatchAlertPermissionGranted,
  isWebBluetoothSupported,
  listAudioOutputDevices,
  requestWatchAlertPermission,
  scanAndPairS9Ultra,
  scanAndPairSmartwatch,
  selectEarbudOutputPrompt,
} from '../engines/bluetoothBridge.ts';
import {
  connectLoveSpouseByEquipmentCode,
  connectLoveSpouseNativeAndroid,
  hasNativeAndroidBleAdvertiser,
  isToyWebBluetoothSupported,
  LOVESPOUSE_EQUIPMENT_CODE_PRESETS,
  normalizeEquipmentCode,
  scanAndConnectBluetoothToy,
} from '../engines/toyBridge.ts';
import { getPlatformMeta } from '../utils/platform.ts';
import type {
  AudioOutputOption,
  EarbudDeviceState,
  PlatformType,
  ToyConnectionState,
  WatchDeviceState,
} from '../types.ts';

interface DeviceBridgeModalProps {
  open: boolean;
  onClose: () => void;
  watch: WatchDeviceState;
  onUpdateWatch: (w: WatchDeviceState) => void;
  earbud: EarbudDeviceState;
  onUpdateEarbud: (e: EarbudDeviceState) => void;
  onSelectAudioSink: (deviceId: string) => Promise<void>;
  vibrateEnabled: boolean;
  onToggleVibrate: (val: boolean) => void;
  platform: PlatformType;
  onTestWatchVibration: () => void;
  onTestEarbudAudio: () => void;
  onTestDualSync: () => void;
  onOpenQr: () => void;
  onOpenWatchQr: () => void;
  toy: ToyConnectionState;
  onOpenToys: () => void;
  onToyConnectedGoToVideo: (next: ToyConnectionState) => void;
}

export function DeviceBridgeModal({
  open,
  onClose,
  watch,
  onUpdateWatch,
  earbud,
  onUpdateEarbud,
  onSelectAudioSink,
  vibrateEnabled,
  onToggleVibrate,
  platform,
  onTestWatchVibration,
  onTestEarbudAudio,
  onTestDualSync,
  onOpenQr,
  onOpenWatchQr,
  toy,
  onOpenToys,
  onToyConnectedGoToVideo,
}: DeviceBridgeModalProps) {
  const [bleStatus, setBleStatus] = useState<string | null>(null);
  const [toyScanStatus, setToyScanStatus] = useState<string | null>(null);
  const [scanningToy, setScanningToy] = useState(false);
  const [equipmentCode, setEquipmentCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [basicWatchApp, setBasicWatchApp] = useState<string>(BASIC_WATCH_APPS[0]);
  const [systemBtName, setSystemBtName] = useState('S9 Ultra');
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputOption[]>([]);

  useEffect(() => {
    if (!open) return;
    void listAudioOutputDevices().then(setAudioOutputs);
  }, [open]);

  if (!open) return null;

  const handleScanWatch = async () => {
    setBleStatus(null);
    setScanning(true);
    try {
      const paired = await scanAndPairSmartwatch();
      onUpdateWatch(paired);
      setBleStatus(`Connected to ${paired.name} (${paired.firmwareNote}). Auto-sync saved.`);
    } catch {
      setBleStatus(
        `Watch already held by ${basicWatchApp}? Click "Auto Sync S9 Ultra" or "Co-Bind" below.`
      );
    } finally {
      setScanning(false);
    }
  };

  const handleAutoSyncS9Ultra = async () => {
    setBleStatus(null);
    setScanning(true);
    setSystemBtName('S9 Ultra');
    try {
      if (isWebBluetoothSupported()) {
        const paired = await scanAndPairS9Ultra({
          watchPairCode: watch.watchPairCode,
        });
        onUpdateWatch(paired);
        setBleStatus(`S9 Ultra auto-synced via BLE (${paired.firmwareNote}).`);
        return;
      }
    } catch {
      // Seamless fallback to Co-Bind S9 Ultra alongside its basic watch app
    } finally {
      setScanning(false);
    }

    const alertsReady = isWatchAlertPermissionGranted() || (await requestWatchAlertPermission());
    const synced = autoSyncS9UltraFallback({
      basicApp: basicWatchApp,
      watchPairCode: watch.watchPairCode,
      enablePeakAlerts: alertsReady,
    });
    onUpdateWatch(synced);
    setBleStatus(`S9 Ultra auto-synced alongside ${basicWatchApp} (Vibration Only).`);
  };

  const handleCoBindWatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const alertsReady = isWatchAlertPermissionGranted() || (await requestWatchAlertPermission());
    const bound = coBindWithBasicWatchApp({
      basicApp: basicWatchApp,
      watchName: systemBtName,
      watchPairCode: watch.watchPairCode,
      enablePeakAlerts: alertsReady,
    });
    onUpdateWatch(bound);
    setBleStatus(`Co-bound ${bound.name} alongside ${basicWatchApp} (Vibration Only).`);
  };

  const handleDisconnectWatch = () => {
    disconnectSmartwatch();
    onUpdateWatch({
      connected: false,
      name: 'Virtual Watch Bridge',
      platformBridge: 'virtual-wrist',
      batteryLevel: null,
      firmwareNote: 'Simulated wrist motor active',
    });
    setBleStatus('Smartwatch disconnected; virtual haptic bridge active.');
  };

  const handleScanSexToy = async (protocolHint: 'lovespouse' | 'generic-ble', useNameFilters: boolean) => {
    setToyScanStatus(null);
    setScanningToy(true);
    try {
      const connected = await scanAndConnectBluetoothToy({ protocolHint, useNameFilters });
      if (connected.gattReady) {
        onToyConnectedGoToVideo(connected);
      } else {
        setToyScanStatus(
          connected.lastWriteError ||
            'Bluetooth paired, but NO writable GATT characteristic was found. Broadcast-only LoveSpouse toys need an ESP32/LS-Buttplug bridge or the Love Spouse app.'
        );
      }
    } catch (err) {
      setToyScanStatus(
        err instanceof Error
          ? err.message
          : 'Scan cancelled. Make sure your Bluetooth toy is powered on and nearby.'
      );
    } finally {
      setScanningToy(false);
    }
  };

  const handleConnectEquipmentCode = async (e: React.FormEvent, codeOverride?: string) => {
    e.preventDefault();
    setToyScanStatus(null);
    const cleaned = normalizeEquipmentCode(codeOverride ?? equipmentCode);
    if (cleaned.length < 3) {
      setToyScanStatus('Enter your Love Spouse equipment code number (e.g. 7711 or 9857).');
      return;
    }
    setEquipmentCode(cleaned);
    setScanningToy(true);
    try {
      if (hasNativeAndroidBleAdvertiser()) {
        const nativeState = connectLoveSpouseNativeAndroid({ equipmentCode: cleaned });
        onToyConnectedGoToVideo(nativeState);
        return;
      }
      const { state, viaBle } = await connectLoveSpouseByEquipmentCode({
        equipmentCode: cleaned,
        attemptBle: true,
      });
      if (viaBle && state.gattReady) {
        onToyConnectedGoToVideo(state);
      } else {
        setToyScanStatus(
          viaBle
            ? 'Bluetooth paired, but NO writable GATT channel was found. Broadcast-only LoveSpouse toys need the updated Android app, an ESP32/LS-Buttplug WS bridge, or the Love Spouse app.'
            : `No live BLE link established for code #${cleaned}. Web browsers cannot broadcast raw LoveSpouse advertisement frames — open Online Registry / Relay to connect an ESP32 WS bridge or download the updated Android project.`
        );
      }
    } catch (err) {
      setToyScanStatus(
        err instanceof Error
          ? err.message
          : 'Could not connect with that equipment code.'
      );
    } finally {
      setScanningToy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dual Device Bluetooth Bridge"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#16141A] p-6 sm:rounded-3xl">
        {/* Drag handle on mobile */}
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/20 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-medium text-[#F5F2EE]">
              Dual-Link Device Bridge
            </h2>
            <p className="mt-1 text-xs text-[#A099A8]">
              Connect your smartwatch (QR or Bluetooth binding) and wireless earbuds simultaneously across iOS, Android, and desktop.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close device bridge"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#0D0C0F] text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {/* Smartwatch Card */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0D0C0F] p-4">
            <div className="flex items-center gap-2.5">
              <Watch className="h-5 w-5 text-[#E85D75]" />
              <div>
                <h3 className="text-sm font-semibold text-[#F5F2EE]">
                  1. Smartwatch · Vibration Only
                </h3>
                <p className="text-[11px] text-[#8F8898]">
                  Pulse motor only · Zero audio routed to watch
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                disabled={scanning}
                onClick={() => void handleAutoSyncS9Ultra()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] disabled:opacity-60 cursor-pointer"
              >
                <Watch className="h-4 w-4" />
                <span>{scanning ? 'Syncing S9 Ultra...' : 'Auto Sync S9 Ultra'}</span>
              </button>

              <button
                type="button"
                disabled={scanning}
                onClick={() => void handleScanWatch()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#16141A] px-4 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#231F2B] disabled:opacity-60 cursor-pointer"
              >
                <Bluetooth className="h-4 w-4 text-[#E8C5A5]" />
                <span>{scanning ? 'Scanning BLE...' : 'Scan & Bind Any BLE Watch'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWatchQr();
                }}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#E85D75]/40 bg-[#E85D75]/12 px-4 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#E85D75]/22 cursor-pointer"
              >
                <QrCode className="h-4 w-4 text-[#E85D75]" />
                <span>Pair Smartwatch with QR</span>
              </button>

              <form onSubmit={(e) => void handleCoBindWatch(e)} className="space-y-1.5 pt-0.5">
                <select
                  aria-label="Basic watch companion app"
                  value={basicWatchApp}
                  onChange={(e) => setBasicWatchApp(e.target.value)}
                  className="h-9 w-full rounded-xl border border-white/10 bg-[#16141A] px-2.5 text-xs text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                >
                  {BASIC_WATCH_APPS.map((appName) => (
                    <option key={appName} value={appName}>
                      Already bound to: {appName}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    aria-label="Paired Bluetooth watch name"
                    value={systemBtName}
                    onChange={(e) => setSystemBtName(e.target.value)}
                    placeholder="Watch name (e.g. Colmi P71)"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#16141A] px-2.5 text-xs text-[#F5F2EE] placeholder:text-[#6E6778] focus:border-[#E85D75] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] shrink-0 rounded-xl border border-[#E8C5A5]/40 bg-[#1F1A24] px-3 py-1.5 text-xs font-semibold text-[#F5F2EE] hover:bg-[#2A2331] cursor-pointer whitespace-nowrap"
                  >
                    Co-Bind
                  </button>
                </div>
              </form>

              {watch.connected && (
                <button
                  type="button"
                  onClick={handleDisconnectWatch}
                  className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#16141A] px-3 py-2 text-xs text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer"
                >
                  Disconnect {watch.name}
                </button>
              )}

              <label className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-xl border border-white/[0.06] bg-[#16141A] px-3 py-2 text-xs text-[#D3CDD9]">
                <span>Android / Mobile Vibration</span>
                <input
                  type="checkbox"
                  checked={vibrateEnabled}
                  onChange={(e) => onToggleVibrate(e.target.checked)}
                  className="h-4 w-4 accent-[#E85D75]"
                />
              </label>

              <button
                type="button"
                onClick={onTestWatchVibration}
                className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#16141A] px-3 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer"
              >
                <Waves className="h-3.5 w-3.5 text-[#E85D75]" />
                Test Silent Watch Vibration
              </button>
            </div>

            <p className="mt-3 text-[11px] text-[#8F8898] leading-relaxed">
              {bleStatus ||
                (isWebBluetoothSupported()
                  ? 'Ready for direct BLE smartwatch scan or OS Bluetooth watch binding.'
                  : isMobileVibrateSupported()
                  ? 'Bind your OS-paired Bluetooth watch above or use QR Wrist Receiver.'
                  : 'Bind your paired Bluetooth watch above or preview via Virtual Wrist.')}
            </p>
          </div>

          {/* Earbuds Card */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0D0C0F] p-4">
            <div className="flex items-center gap-2.5">
              <Headphones className="h-5 w-5 text-[#E8C5A5]" />
              <div>
                <h3 className="text-sm font-semibold text-[#F5F2EE]">
                  2. Earbuds · Sounds &amp; Audio
                </h3>
                <p className="text-[11px] text-[#8F8898]">
                  AirPods · Galaxy Buds · Exclusive audio output
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="flex items-center justify-between text-[11px] text-[#A099A8]">
                  <label htmlFor="audio-sink-select">Select Earbud Audio Route</label>
                  <div className="flex items-center gap-2">
                    {canPickAudioOutputDevice() && (
                      <button
                        type="button"
                        onClick={() => {
                          void selectEarbudOutputPrompt().then((picked) => {
                            if (!picked) return;
                            onUpdateEarbud({
                              ...earbud,
                              connected: true,
                              deviceId: picked.deviceId,
                              label: picked.label,
                            });
                            setAudioOutputs((prev) =>
                              prev.some((p) => p.deviceId === picked.deviceId)
                                ? prev
                                : [picked, ...prev]
                            );
                            void onSelectAudioSink(picked.deviceId);
                          });
                        }}
                        className="text-[#E8C5A5] hover:underline cursor-pointer"
                      >
                        Pick Earbuds
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void listAudioOutputDevices().then((list) => {
                          setAudioOutputs(list);
                          const pref = findPreferredEarbudOutput(list);
                          if (pref && pref.deviceId !== earbud.deviceId) {
                            onUpdateEarbud({
                              ...earbud,
                              connected: true,
                              deviceId: pref.deviceId,
                              label: pref.label,
                            });
                            void onSelectAudioSink(pref.deviceId);
                          }
                        })
                      }
                      className="inline-flex items-center gap-1 hover:text-[#F5F2EE] cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh
                    </button>
                  </div>
                </div>
                <select
                  id="audio-sink-select"
                  value={earbud.deviceId}
                  onChange={(e) => {
                    const selected = audioOutputs.find((o) => o.deviceId === e.target.value);
                    const nextLabel = selected?.label || 'Bluetooth Earbuds';
                    onUpdateEarbud({
                      ...earbud,
                      connected: true,
                      deviceId: e.target.value,
                      label: nextLabel,
                    });
                    void onSelectAudioSink(e.target.value);
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                >
                  {audioOutputs.map((opt) => (
                    <option key={opt.deviceId} value={opt.deviceId}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {isLikelyWatchAudioLabel(earbud.label) && (
                  <p className="mt-1.5 text-[11px] text-[#F47286]">
                    This looks like a smartwatch audio channel. Pick your earbuds so your watch stays vibration-only.
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#A099A8]">
                  <span>Earbud Stereo Balance</span>
                  <span className="font-mono-tabular">
                    {earbud.balance === 0
                      ? 'Center'
                      : earbud.balance < 0
                      ? `L ${Math.abs(Math.round(earbud.balance * 100))}%`
                      : `R ${Math.round(earbud.balance * 100)}%`}
                  </span>
                </div>
                <input
                  aria-label="Earbud stereo balance"
                  type="range"
                  min={-1}
                  max={1}
                  step={0.1}
                  value={earbud.balance}
                  onChange={(e) =>
                    onUpdateEarbud({ ...earbud, balance: Number(e.target.value) })
                  }
                  className="resona-slider w-full"
                />
              </div>

              <button
                type="button"
                onClick={onTestEarbudAudio}
                className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#16141A] px-3 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer"
              >
                <Headphones className="h-3.5 w-3.5 text-[#E8C5A5]" />
                Test Earbud Sound Chime
              </button>
            </div>
          </div>
        </div>

        {/* Free Bluetooth Sex Toy Quick Scan Card */}
        <div className="mt-4 rounded-2xl border border-[#E85D75]/35 bg-[#1B141B] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E85D75]/15">
                <Vibrate className="h-5 w-5 text-[#E85D75]" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F5F2EE]">
                  3. Sex Toy · Bluetooth Scan (LoveSpouse &amp; Generic)
                </h3>
                <p className="text-[11px] text-[#E8C5A5]">
                  Free for all users · Syncs with Video Player, AI Chats, Solo &amp; Partner Control
                </p>
              </div>
            </div>
            {toy.connected && (
              <span className="text-[11px] font-medium text-[#E8C5A5]">
                Active: {toy.name}
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={scanningToy || !isToyWebBluetoothSupported()}
              onClick={() => void handleScanSexToy('generic-ble', false)}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Bluetooth className="h-4 w-4" />
              <span>{scanningToy ? 'Scanning Sex Toy...' : 'Scan Sex Toy (BLE) & Open Video'}</span>
            </button>
            <button
              type="button"
              disabled={scanningToy || !isToyWebBluetoothSupported()}
              onClick={() => void handleScanSexToy('lovespouse', true)}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E8C5A5]/40 bg-[#0D0C0F] px-3.5 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#241E2B] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Vibrate className="h-4 w-4 text-[#E85D75]" />
              <span>Scan LoveSpouse</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenToys();
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0C0F] px-3.5 py-2 text-xs font-medium text-[#D3CDD9] hover:text-[#F5F2EE] cursor-pointer whitespace-nowrap"
            >
              Online Registry / Relay
            </button>
          </div>

          {/* Love Spouse Equipment Code Number Pairing */}
          <form
            onSubmit={(e) => void handleConnectEquipmentCode(e)}
            className="mt-3 rounded-xl border border-white/[0.08] bg-[#0D0C0F] p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="device-bridge-ls-code"
                className="text-[11px] font-medium text-[#E8C5A5]"
              >
                Love Spouse Equipment Code Number (Box / Manual)
              </label>
              <div className="flex items-center gap-1.5">
                {LOVESPOUSE_EQUIPMENT_CODE_PRESETS.map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => {
                      setEquipmentCode(preset.code);
                      setToyScanStatus(null);
                    }}
                    className="rounded-md border border-white/10 bg-[#16141A] px-2 py-0.5 font-mono-tabular text-[10px] text-[#D3CDD9] hover:border-[#E85D75]/60 hover:text-[#F5F2EE] cursor-pointer"
                  >
                    #{preset.code}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                id="device-bridge-ls-code"
                type="text"
                inputMode="text"
                maxLength={24}
                value={equipmentCode}
                onChange={(e) => setEquipmentCode(normalizeEquipmentCode(e.target.value))}
                placeholder="Enter code (e.g. 7711, 9857)"
                className="font-mono-tabular h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs uppercase text-[#F5F2EE] placeholder:normal-case placeholder:text-[#6E6778] focus:border-[#E85D75] focus:outline-none"
              />
              <button
                type="submit"
                disabled={scanningToy}
                className="min-h-[40px] shrink-0 rounded-xl border border-[#E8C5A5]/45 bg-[#E8C5A5]/15 px-3.5 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#E8C5A5]/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {scanningToy ? 'Binding...' : 'Connect Code'}
              </button>
            </div>
            <p className="mt-1.5 text-[10px] text-[#8F8898]">
              Works with or without Web Bluetooth: tries BLE handshake first, then binds via code relay free for all users.
            </p>
          </form>

          {!isToyWebBluetoothSupported() && (
            <p className="mt-2 text-[11px] text-[#E8C5A5]">
              Direct BLE scanning requires Chrome or Edge on Android / PC. Enter your Love Spouse equipment code above or tap &ldquo;Online Registry / Relay&rdquo; to connect free.
            </p>
          )}
          {toyScanStatus && (
            <p className="mt-2 text-[11px] text-[#F47286]">{toyScanStatus}</p>
          )}
        </div>

        {/* Platform Companion Summary */}
        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-[#0D0C0F] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F2EE]">
            <Smartphone className="h-4 w-4 text-[#E8C5A5]" />
            <span>
              {getPlatformMeta(platform).label} · {getPlatformMeta(platform).osSpec}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#A099A8] leading-relaxed">
            {getPlatformMeta(platform).earbudPath} &mdash; {getPlatformMeta(platform).hapticPath}. Zero speaker sound ever routes to your watch.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenQr();
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#0D0C0F] px-4 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer"
          >
            <QrCode className="h-4 w-4 text-[#E8C5A5]" />
            QR Code Partner Pairing
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onTestDualSync}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E85D75]/40 bg-[#E85D75]/12 px-4 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#E85D75]/22 cursor-pointer"
            >
              <Waves className="h-4 w-4 text-[#E85D75]" />
              Test Both (Earbud Audio + Watch Vibration)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-[#25212C] px-5 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#322C3B] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
