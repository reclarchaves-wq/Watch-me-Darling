import type { AudioOutputOption, WatchDeviceState } from '../types.ts';

interface BleCharacteristicLike {
  uuid: string;
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
    read?: boolean;
  };
  readValue(): Promise<DataView>;
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
  writeValue?(value: BufferSource): Promise<void>;
}

interface BleServiceLike {
  uuid?: string;
  getCharacteristic(uuid: string): Promise<BleCharacteristicLike>;
  getCharacteristics?(): Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected: boolean;
  connect(): Promise<BleGattServerLike>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BleServiceLike>;
  getPrimaryServices?(): Promise<BleServiceLike[]>;
}

interface BleDeviceLike {
  name?: string;
  gatt?: BleGattServerLike;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    requestDevice(options: {
      acceptAllDevices?: boolean;
      filters?: Array<{ namePrefix?: string; name?: string; services?: string[] }>;
      optionalServices?: string[];
    }): Promise<BleDeviceLike>;
    getDevices?: () => Promise<BleDeviceLike[]>;
  };
}

interface BleSession {
  device: BleDeviceLike | null;
  writableChar: BleCharacteristicLike | null;
  lastWriteMs: number;
}

const NORDIC_UART_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const NORDIC_UART_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';

// Standard + Generic OEM Smartwatch BLE GATT Service UUIDs
const GENERIC_WATCH_OPTIONAL_SERVICES = [
  'heart_rate',
  'battery_service',
  'immediate_alert',
  'alert_notification',
  'link_loss',
  'generic_access',
  'device_information',
  NORDIC_UART_SERVICE,
  '0000feea-0000-1000-8000-00805f9b34fb', // Da Fit / MOYoung
  '0000fee7-0000-1000-8000-00805f9b34fb', // Generic Fit / WeChat Fit
  '0000fee0-0000-1000-8000-00805f9b34fb', // Xiaomi / Amazfit / Zepp
  '0000fff0-0000-1000-8000-00805f9b34fb', // GloryFit / Realtek Generic
  '0000ffe0-0000-1000-8000-00805f9b34fb', // Generic BLE UART / HM-10 Watches
  '0000ae00-0000-1000-8000-00805f9b34fb', // Wearfit / HS6620
  '00010203-0405-0607-0809-0a0b0c0d1910', // FitPro / Telink Generic
];

const WATCH_STORAGE_KEY = 'wmd_saved_watch_v1';

const S9_ULTRA_NAME_RE = /\b(s9|gs9|hk9|x9|watch\s*9)\b.*ultra|s9\s*ultra|ultra\s*9/i;
const S9_ULTRA_PREFIXES = ['S9', 'GS9', 'HK9', 'Ultra', 'Watch9', 'Watch'];

const bleSession: BleSession = {
  device: null,
  writableChar: null,
  lastWriteMs: 0,
};

let autoReconnectAttempts = 0;

export function saveRememberedWatchConfig(watch: WatchDeviceState): void {
  if (typeof window === 'undefined') return;
  try {
    if (!watch.connected) return;
    window.localStorage.setItem(
      WATCH_STORAGE_KEY,
      JSON.stringify({
        ...watch,
        savedAt: Date.now(),
      })
    );
  } catch {
    // Ignore storage restriction in private browsing
  }
}

export function loadRememberedWatchConfig(): WatchDeviceState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WATCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WatchDeviceState>;
    if (!parsed || typeof parsed.name !== 'string') return null;
    return {
      connected: true,
      name: parsed.name,
      platformBridge: parsed.platformBridge || 'companion-app-cobind',
      batteryLevel: typeof parsed.batteryLevel === 'number' ? parsed.batteryLevel : null,
      firmwareNote: parsed.firmwareNote || 'Vibration Only · Auto-Synced',
      watchPairCode: parsed.watchPairCode,
      macAddress: parsed.macAddress,
      brandHint: parsed.brandHint,
      qrPayload: parsed.qrPayload,
      companionApp: parsed.companionApp,
      peakAlertBridge: Boolean(parsed.peakAlertBridge),
    };
  } catch {
    return null;
  }
}

export function clearRememberedWatchConfig(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(WATCH_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}

let qrPulseSender: ((intensity: number, frequencyHz: number) => void) | null = null;

export function setWatchQrPulseSender(
  sender: ((intensity: number, frequencyHz: number) => void) | null
): void {
  qrPulseSender = sender;
}

export function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean((navigator as NavigatorWithBluetooth).bluetooth)
  );
}

export function isMobileVibrateSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export interface WatchPairHint {
  expectedName?: string;
  expectedMac?: string;
  watchPairCode?: string;
  brandHint?: string;
}

async function discoverWritableWatchChar(server: BleGattServerLike): Promise<{
  char: BleCharacteristicLike | null;
  note: string;
}> {
  try {
    const uart = await server.getPrimaryService(NORDIC_UART_SERVICE);
    return {
      char: await uart.getCharacteristic(NORDIC_UART_RX),
      note: 'Vibration Only · BLE UART',
    };
  } catch {
    // Try immediate alert standard service
  }

  try {
    const alertSvc = await server.getPrimaryService('immediate_alert');
    return {
      char: await alertSvc.getCharacteristic('alert_level'),
      note: 'Vibration Only · BLE Alert Haptics',
    };
  } catch {
    // Scan discovered primary services for any writable generic watch characteristic
  }

  if (typeof server.getPrimaryServices === 'function') {
    try {
      const services = await server.getPrimaryServices();
      for (const svc of services) {
        if (typeof svc.getCharacteristics !== 'function') continue;
        try {
          const chars = await svc.getCharacteristics();
          const writable = chars.find(
            (c) => c.properties?.writeWithoutResponse || c.properties?.write
          );
          if (writable) {
            return {
              char: writable,
              note: 'Vibration Only · Generic BLE Watch',
            };
          }
        } catch {
          // Skip restricted service
        }
      }
    } catch {
      // Ignore primary service enumeration failures
    }
  }

  return {
    char: null,
    note: 'Vibration Only · BLE Watch Bridge',
  };
}

async function connectBleDeviceToSession(
  device: BleDeviceLike,
  hint?: WatchPairHint
): Promise<WatchDeviceState> {
  let writableChar: BleCharacteristicLike | null = null;
  let batteryLevel: number | null = null;
  let firmwareNote = 'Vibration Only · BLE GATT';

  if (device.gatt) {
    const server = device.gatt.connected ? device.gatt : await device.gatt.connect();

    try {
      const batteryService = await server.getPrimaryService('battery_service');
      const batteryChar = await batteryService.getCharacteristic('battery_level');
      const val = await batteryChar.readValue();
      batteryLevel = val.getUint8(0);
    } catch {
      batteryLevel = null;
    }

    const discovered = await discoverWritableWatchChar(server);
    writableChar = discovered.char;
    firmwareNote = discovered.note;
  }

  bleSession.device = device;
  bleSession.writableChar = writableChar;
  autoReconnectAttempts = 0;

  if (typeof device.addEventListener === 'function') {
    device.addEventListener('gattserverdisconnected', () => {
      if (bleSession.device !== device || autoReconnectAttempts >= 3) return;
      autoReconnectAttempts += 1;
      window.setTimeout(() => {
        if (bleSession.device === device && device.gatt && !device.gatt.connected) {
          void connectBleDeviceToSession(device, hint).catch(() => {
            // Silent auto-reconnect best effort
          });
        }
      }, 1500 * autoReconnectAttempts);
    });
  }

  const resolvedName = device.name || hint?.expectedName || 'Generic BLE Smartwatch';
  const state: WatchDeviceState = {
    connected: true,
    name: resolvedName,
    platformBridge: 'ble-gatt',
    batteryLevel,
    firmwareNote: hint?.expectedMac
      ? `${firmwareNote} (${hint.expectedMac.slice(-5)})`
      : firmwareNote,
    watchPairCode: hint?.watchPairCode,
    macAddress: hint?.expectedMac,
    brandHint:
      hint?.brandHint ||
      (S9_ULTRA_NAME_RE.test(resolvedName) ? 'S9 Ultra Smartwatch' : undefined),
  };
  saveRememberedWatchConfig(state);
  return state;
}

export async function autoReconnectSavedBleWatch(
  preferredName?: string
): Promise<WatchDeviceState | null> {
  const nav = navigator as NavigatorWithBluetooth;
  if (!nav.bluetooth || typeof nav.bluetooth.getDevices !== 'function') {
    return null;
  }
  try {
    const devices = await nav.bluetooth.getDevices();
    if (!devices || devices.length === 0) return null;

    const target =
      devices.find((d) => {
        const name = (d.name || '').toLowerCase();
        if (preferredName && name.includes(preferredName.toLowerCase())) return true;
        return S9_ULTRA_NAME_RE.test(d.name || '');
      }) || devices[0];

    if (!target) return null;
    return await connectBleDeviceToSession(target, {
      expectedName: target.name || preferredName || 'S9 Ultra',
      brandHint: S9_ULTRA_NAME_RE.test(target.name || preferredName || '')
        ? 'S9 Ultra Smartwatch'
        : undefined,
    });
  } catch {
    return null;
  }
}

export async function scanAndPairSmartwatch(hint?: WatchPairHint): Promise<WatchDeviceState> {
  const nav = navigator as NavigatorWithBluetooth;
  if (!nav.bluetooth) {
    throw new Error(
      'Web Bluetooth is unavailable in this browser context. Use the QR Watch Receiver or Mobile Haptic Bridge.'
    );
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: GENERIC_WATCH_OPTIONAL_SERVICES,
  });

  return connectBleDeviceToSession(device, hint);
}

export async function scanAndPairS9Ultra(hint?: WatchPairHint): Promise<WatchDeviceState> {
  const nav = navigator as NavigatorWithBluetooth;
  if (!nav.bluetooth) {
    throw new Error('Web Bluetooth is unavailable in this browser.');
  }

  // First try silent auto-reconnect to a previously permitted S9 Ultra
  const silentReconnect = await autoReconnectSavedBleWatch('S9 Ultra');
  if (silentReconnect) {
    return silentReconnect;
  }

  const device = await nav.bluetooth.requestDevice({
    filters: S9_ULTRA_PREFIXES.map((namePrefix) => ({ namePrefix })),
    optionalServices: GENERIC_WATCH_OPTIONAL_SERVICES,
  });

  return connectBleDeviceToSession(device, {
    expectedName: device.name || 'S9 Ultra',
    brandHint: 'S9 Ultra Smartwatch',
    ...hint,
  });
}

export function autoSyncS9UltraFallback(options?: {
  basicApp?: string;
  watchPairCode?: string;
  macAddress?: string;
  enablePeakAlerts?: boolean;
}): WatchDeviceState {
  const cleanApp = options?.basicApp || 'Wearfit Pro / MActive';
  const state = coBindWithBasicWatchApp({
    basicApp: cleanApp,
    watchName: 'S9 Ultra',
    macAddress: options?.macAddress,
    watchPairCode: options?.watchPairCode,
    enablePeakAlerts: Boolean(options?.enablePeakAlerts && isWatchAlertPermissionGranted()),
  });
  const upgraded: WatchDeviceState = {
    ...state,
    brandHint: 'S9 Ultra Smartwatch',
    firmwareNote: state.peakAlertBridge
      ? `Vibration Only · S9 Ultra Auto-Sync (${cleanApp.split('/')[0].trim()} + Alerts)`
      : `Vibration Only · S9 Ultra Auto-Sync (${cleanApp.split('/')[0].trim()})`,
  };
  saveRememberedWatchConfig(upgraded);
  return upgraded;
}

export const BASIC_WATCH_APPS = [
  'Wearfit Pro / MActive',
  'FitPro / HryFine',
  'Laxasfit / HiWatch Pro',
  'RDFit / FereFit',
  'Da Fit / Colmi',
  'GloryFit / VeryFit',
  'Zepp / Amazfit',
  'Xiaomi Mi Fitness',
  'Galaxy Wearable / Wear OS',
  'Huawei Health',
  'Apple Watch App',
  'Other Basic Watch App',
] as const;

let peakAlertBridgeEnabled = false;
let peakAlertCompanionApp = 'Basic Watch App';
let lastPeakAlertMs = 0;

export async function requestWatchAlertPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const result = await Notification.requestPermission();
    return result === 'granted';
  } catch {
    return false;
  }
}

export function isWatchAlertPermissionGranted(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted'
  );
}

function sendWristAlertNotification(
  intensity: number,
  frequencyHz: number,
  forceImmediate = false
): void {
  if (!peakAlertBridgeEnabled && !forceImmediate) return;
  if (!isWatchAlertPermissionGranted()) return;
  const now = performance.now();
  if (!forceImmediate && (intensity < 78 || now - lastPeakAlertMs < 5000)) {
    return;
  }
  lastPeakAlertMs = now;

  const title = 'Watch me Darling · Pulse';
  const body = `Wrist vibe ${Math.round(intensity)}% · ${Math.round(frequencyHz)} Hz (${peakAlertCompanionApp})`;
  const options = {
    body,
    tag: 'wmd-wrist-pulse',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    silent: false,
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.ready
      .then((reg) => {
        if (typeof reg.showNotification === 'function') {
          return reg.showNotification(title, options);
        }
        new Notification(title, options);
        return undefined;
      })
      .catch(() => {
        try {
          new Notification(title, options);
        } catch {
          // Ignore browser notification restrictions
        }
      });
  } else {
    try {
      new Notification(title, options);
    } catch {
      // Ignore browser notification restrictions
    }
  }
}

export function triggerCompanionTestAlert(intensity = 85, frequencyHz = 62): void {
  if (peakAlertBridgeEnabled) {
    sendWristAlertNotification(intensity, frequencyHz, true);
  }
}

export function bindSystemBluetoothWatch(options: {
  name: string;
  macAddress?: string;
  brandHint?: string;
  watchPairCode?: string;
}): WatchDeviceState {
  const cleanName = options.name.trim().slice(0, 36) || 'Bluetooth Smartwatch';
  const cleanMac = options.macAddress?.trim().toUpperCase().slice(0, 20) || undefined;
  peakAlertBridgeEnabled = false;
  const state: WatchDeviceState = {
    connected: true,
    name: cleanName,
    platformBridge: isMobileVibrateSupported() ? 'mobile-vibrate' : 'virtual-wrist',
    batteryLevel: null,
    firmwareNote: cleanMac
      ? `Vibration Only · Bluetooth Bound (${cleanMac})`
      : 'Vibration Only · System Bluetooth Watch',
    watchPairCode: options.watchPairCode,
    macAddress: cleanMac,
    brandHint: options.brandHint || 'System Bluetooth Watch',
  };
  saveRememberedWatchConfig(state);
  return state;
}

export function coBindWithBasicWatchApp(options: {
  basicApp: string;
  watchName?: string;
  macAddress?: string;
  watchPairCode?: string;
  enablePeakAlerts: boolean;
}): WatchDeviceState {
  const cleanApp = options.basicApp.trim().slice(0, 36) || 'Basic Watch App';
  const cleanName =
    options.watchName?.trim().slice(0, 36) || `${cleanApp.split('/')[0].trim()} Watch`;
  const cleanMac = options.macAddress?.trim().toUpperCase().slice(0, 20) || undefined;
  peakAlertCompanionApp = cleanApp;
  peakAlertBridgeEnabled = options.enablePeakAlerts && isWatchAlertPermissionGranted();

  const state: WatchDeviceState = {
    connected: true,
    name: cleanName,
    platformBridge: 'companion-app-cobind',
    batteryLevel: null,
    firmwareNote: peakAlertBridgeEnabled
      ? `Vibration Only · Co-Bound w/ ${cleanApp} + Alerts`
      : `Vibration Only · Co-Bound w/ ${cleanApp}`,
    watchPairCode: options.watchPairCode,
    macAddress: cleanMac,
    brandHint: cleanApp,
    companionApp: cleanApp,
    peakAlertBridge: peakAlertBridgeEnabled,
  };
  saveRememberedWatchConfig(state);
  return state;
}

export function disconnectSmartwatch(): void {
  if (bleSession.device?.gatt?.connected) {
    bleSession.device.gatt.disconnect();
  }
  bleSession.device = null;
  bleSession.writableChar = null;
  peakAlertBridgeEnabled = false;
  clearRememberedWatchConfig();
}

export function dispatchWatchHaptic(
  intensity: number,
  frequencyHz: number,
  bridgeMode: WatchDeviceState['platformBridge'],
  vibrateEnabled: boolean,
  hapticDelayMs = 0
): void {
  const clampedIntensity = Math.max(0, Math.min(100, Math.round(intensity)));
  const now = performance.now();

  if (now - bleSession.lastWriteMs < 75) {
    return;
  }
  bleSession.lastWriteMs = now;

  const emitNow = () => {
    // 1. Real BLE GATT write if smartwatch exposes a writable haptic/UART characteristic
    if (bridgeMode === 'ble-gatt' && bleSession.writableChar) {
      try {
        if (bleSession.writableChar.uuid === NORDIC_UART_RX) {
          const cmd = new TextEncoder().encode(
            `V:${clampedIntensity}:${Math.round(frequencyHz)};`
          );
          void bleSession.writableChar.writeValueWithoutResponse(cmd);
        } else {
          const level = clampedIntensity > 65 ? 2 : clampedIntensity > 20 ? 1 : 0;
          const payload = new Uint8Array([level]);
          if (bleSession.writableChar.properties?.writeWithoutResponse !== false) {
            void bleSession.writableChar.writeValueWithoutResponse(payload);
          } else if (typeof bleSession.writableChar.writeValue === 'function') {
            void bleSession.writableChar.writeValue(payload);
          }
        }
      } catch {
        // Ignore transient GATT busy errors
      }
    }

    // 2. QR-linked Smartwatch WebSocket relay (Vibration Only · Zero Audio)
    if (
      (bridgeMode === 'qr-watch-link' ||
        bridgeMode === 'ble-gatt' ||
        bridgeMode === 'companion-app-cobind') &&
      qrPulseSender
    ) {
      try {
        qrPulseSender(clampedIntensity, Math.round(frequencyHz));
      } catch {
        // Ignore transient socket send error
      }
    }

    // 3. Co-Bind Basic Watch App Alert Bridge on Peak Crests
    if (bridgeMode === 'companion-app-cobind' && peakAlertBridgeEnabled) {
      sendWristAlertNotification(clampedIntensity, frequencyHz, false);
    }

    // 4. Native Android / Mobile Haptics fallback
    if (vibrateEnabled && isMobileVibrateSupported()) {
      if (clampedIntensity > 12) {
        const pulseMs = Math.max(12, Math.min(65, Math.round((clampedIntensity / 100) * 60)));
        navigator.vibrate(pulseMs);
      }
    }
  };

  if (hapticDelayMs > 5) {
    window.setTimeout(emitNow, Math.min(250, Math.round(hapticDelayMs)));
  } else {
    emitNow();
  }
}

const WATCH_AUDIO_RE =
  /watch|band|wear\s*os|amazfit|zepp|colmi|fitpro|gloryfit|dafit|wearfit|garmin|huawei\s*gt|miband|mi\s*watch|galaxy\s*watch|apple\s*watch/i;

const EARBUD_AUDIO_RE =
  /airpod|earbud|buds|earphone|headphone|headset|beats|bose|sennheiser|jbl|sony\s*(wf|wh|linkbuds)|anker|soundcore|jabra|nothing\s*ear|pixel\s*buds|redmi\s*buds|realme\s*buds|oppo\s*enco|edifier|marshall|shokz|bluetooth/i;

export function isLikelyWatchAudioLabel(label: string): boolean {
  return WATCH_AUDIO_RE.test(label);
}

export function isLikelyEarbudLabel(label: string): boolean {
  if (!label) return false;
  return EARBUD_AUDIO_RE.test(label) && !WATCH_AUDIO_RE.test(label);
}

export function findPreferredEarbudOutput(
  outputs: AudioOutputOption[]
): AudioOutputOption | null {
  if (outputs.length === 0) return null;
  const namedEarbud = outputs.find((o) => isLikelyEarbudLabel(o.label));
  if (namedEarbud) return namedEarbud;
  const nonWatchNonDefault = outputs.find(
    (o) => o.deviceId !== 'default' && !isLikelyWatchAudioLabel(o.label)
  );
  if (nonWatchNonDefault) return nonWatchNonDefault;
  const nonWatch = outputs.find((o) => !isLikelyWatchAudioLabel(o.label));
  return nonWatch || outputs[0];
}

export function canPickAudioOutputDevice(): boolean {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) return false;
  const md = navigator.mediaDevices as MediaDevices & {
    selectAudioOutput?: () => Promise<MediaDeviceInfo>;
  };
  return typeof md.selectAudioOutput === 'function';
}

export async function selectEarbudOutputPrompt(): Promise<AudioOutputOption | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) return null;
  const md = navigator.mediaDevices as MediaDevices & {
    selectAudioOutput?: () => Promise<MediaDeviceInfo>;
  };
  if (typeof md.selectAudioOutput !== 'function') return null;
  try {
    const info = await md.selectAudioOutput();
    return {
      deviceId: info.deviceId || 'default',
      label: info.label || 'Selected Bluetooth Earbuds',
    };
  } catch {
    return null;
  }
}

export async function listAudioOutputDevices(): Promise<AudioOutputOption[]> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== 'function'
  ) {
    return [{ deviceId: 'default', label: 'System Audio / Earbuds (Default)' }];
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices
      .filter((d) => d.kind === 'audiooutput')
      .map((d, idx) => ({
        deviceId: d.deviceId || `output-${idx}`,
        label: d.label || (idx === 0 ? 'Default Earbuds / Speakers' : `Bluetooth Audio ${idx + 1}`),
      }));

    if (outputs.length === 0) {
      return [{ deviceId: 'default', label: 'System Audio / Earbuds (Default)' }];
    }
    return outputs;
  } catch {
    return [{ deviceId: 'default', label: 'System Audio / Earbuds (Default)' }];
  }
}
