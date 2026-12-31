import type {
  RegisteredToyRecord,
  ToyCommandFormat,
  ToyConnectionState,
  ToyLinkTransport,
  ToyProtocol,
  ToySignalQuality,
} from '../types.ts';

interface BleCharacteristicLike {
  uuid: string;
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
    read?: boolean;
    notify?: boolean;
  };
  readValue(): Promise<DataView>;
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
  writeValueWithResponse?(value: BufferSource): Promise<void>;
  writeValue?(value: BufferSource): Promise<void>;
}

interface BleServiceLike {
  uuid: string;
  getCharacteristic(uuid: string): Promise<BleCharacteristicLike>;
  getCharacteristics(): Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected: boolean;
  connect(): Promise<BleGattServerLike>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BleServiceLike>;
  getPrimaryServices?(): Promise<BleServiceLike[]>;
}

interface BleAdvertisementEventLike {
  rssi?: number;
}

interface BleDeviceLike {
  id?: string;
  name?: string;
  gatt?: BleGattServerLike;
  watchAdvertisements?: () => Promise<void>;
  addEventListener?: (
    type: string,
    listener: (event?: BleAdvertisementEventLike) => void
  ) => void;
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

interface AndroidDarlingBleBridge {
  supportsBleAdvertise?: () => boolean;
  broadcastLoveSpouse?: (speedLevel: number, channel: number) => boolean;
  broadcastRawManufacturer?: (companyId: number, hexPayload: string) => boolean;
  stopBleAdvertise?: () => void;
}

function getNativeAndroidBleBridge(): AndroidDarlingBleBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { AndroidDarlingBridge?: AndroidDarlingBleBridge })
    .AndroidDarlingBridge;
  return bridge && typeof bridge === 'object' ? bridge : null;
}

export function hasNativeAndroidBleAdvertiser(): boolean {
  const bridge = getNativeAndroidBleBridge();
  if (!bridge || typeof bridge.supportsBleAdvertise !== 'function' || typeof bridge.broadcastLoveSpouse !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.supportsBleAdvertise());
  } catch {
    return false;
  }
}

export function intensityToLoveSpouseSpeed(intensity0to100: number): 0 | 1 | 2 | 3 {
  const clamped = Math.max(0, Math.min(100, Math.round(intensity0to100)));
  if (clamped === 0) return 0;
  if (clamped < 34) return 1;
  if (clamped < 67) return 2;
  return 3;
}

let broadcasterWs: WebSocket | null = null;
let broadcasterWsUrl = '';

export function hasActiveBroadcasterWs(): boolean {
  return Boolean(broadcasterWs && broadcasterWs.readyState === WebSocket.OPEN);
}

export function getBroadcasterWsUrl(): string {
  return broadcasterWsUrl;
}

export interface ToyProtocolPreset {
  id: ToyProtocol;
  label: string;
  brandFamily: string;
  companionApp: string;
  description: string;
  namePrefixes: string[];
  serviceUuids: string[];
  characteristicUuids: string[];
}

export const NORDIC_UART_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NORDIC_UART_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';

export const LOVENSE_SERVICES = [
  '50300001-0023-4bd4-bbd5-a6920e4c5653',
  '5a300001-0023-4bd4-bbd5-a6920e4c5653',
  '45440001-0023-4bd4-bbd5-a6920e4c5653',
  '53300001-0023-4bd4-bbd5-a6920e4c5653',
];

export const WEVIBE_SERVICE = 'f000bb03-0451-4000-b000-000000000000';
export const WEVIBE_TX = 'f000c000-0451-4000-b000-000000000000';

// Common BLE GATT services used by LoveSpouse & generic Android-app-controlled toys
export const GENERIC_TOY_OPTIONAL_SERVICES = [
  'battery_service',
  'device_information',
  'generic_access',
  NORDIC_UART_SERVICE,
  '0000fff0-0000-1000-8000-00805f9b34fb', // LoveSpouse / Generic OEM app toys
  '0000ffe0-0000-1000-8000-00805f9b34fb', // Generic BLE UART / HM-10 app toys
  '0000ae00-0000-1000-8000-00805f9b34fb', // LoveSpouse / AliExpress OEM variants
  '000018f0-0000-1000-8000-00805f9b34fb', // LoveSpouse / Haptic Bridge variants
  '0000f000-0000-1000-8000-00805f9b34fb', // Generic App Vibrators
  '0000fee0-0000-1000-8000-00805f9b34fb', // Generic OEM Control
  '00001910-0000-1000-8000-00805f9b34fb', // Generic App Toy GATT
  '0000a00a-0000-1000-8000-00805f9b34fb', // Svakom / OEM alternate
  WEVIBE_SERVICE,
  ...LOVENSE_SERVICES,
];

export const TOY_PROTOCOL_PRESETS: ToyProtocolPreset[] = [
  {
    id: 'lovespouse',
    label: 'LoveSpouse / App-Controlled Generic',
    brandFamily: 'LoveSpouse',
    companionApp: 'Love Spouse App',
    description:
      'Native BLE support for LoveSpouse & generic 0xFFF0 / 0xFFE0 / 0xAE00 vibrators, eggs, bullets, and wearable toys.',
    namePrefixes: ['LS', 'Love', 'M0', 'X0', 'Z0', 'S0', 'B0', 'WY', 'QY', 'HK', 'YM', 'JD', 'YX', 'BF', 'K0', 'T0'],
    serviceUuids: [
      '0000fff0-0000-1000-8000-00805f9b34fb',
      '0000ffe0-0000-1000-8000-00805f9b34fb',
      '0000ae00-0000-1000-8000-00805f9b34fb',
      '000018f0-0000-1000-8000-00805f9b34fb',
    ],
    characteristicUuids: [
      '0000fff2-0000-1000-8000-00805f9b34fb',
      '0000fff1-0000-1000-8000-00805f9b34fb',
      '0000fff3-0000-1000-8000-00805f9b34fb',
      '0000ffe1-0000-1000-8000-00805f9b34fb',
      '0000ae01-0000-1000-8000-00805f9b34fb',
      '00002af1-0000-1000-8000-00805f9b34fb',
    ],
  },
  {
    id: 'lovense',
    label: 'Lovense Remote Series',
    brandFamily: 'Lovense',
    companionApp: 'Lovense Remote',
    description:
      'Direct Bluetooth GATT ASCII commands (Vibrate:0–20;) for Lush, Hush, Domi, Ferri, Nora, and Max models.',
    namePrefixes: ['LVS-'],
    serviceUuids: LOVENSE_SERVICES,
    characteristicUuids: [
      '50300002-0023-4bd4-bbd5-a6920e4c5653',
      '5a300002-0023-4bd4-bbd5-a6920e4c5653',
      '45440002-0023-4bd4-bbd5-a6920e4c5653',
      '53300002-0023-4bd4-bbd5-a6920e4c5653',
    ],
  },
  {
    id: 'wevibe',
    label: 'We-Vibe / Satisfyer',
    brandFamily: 'We-Vibe / Satisfyer',
    companionApp: 'We-Connect / Satisfyer Connect',
    description:
      'Native 8-byte dual-motor command frames (0–15 intensity) for We-Vibe, Satisfyer, and compatible couples toys.',
    namePrefixes: ['We-Vibe', 'Moxie', 'Sync', 'Satisfyer', 'Curvy'],
    serviceUuids: [WEVIBE_SERVICE],
    characteristicUuids: [WEVIBE_TX],
  },
  {
    id: 'uart-generic',
    label: 'Svakom / Magic Motion / BLE UART',
    brandFamily: 'Magic Motion / Svakom',
    companionApp: 'Magic Motion / Svakom App',
    description:
      'Nordic UART RX bridge (6E400001) used by Magic Motion, Svakom, ZALO, and custom ESP32/Arduino adult toys.',
    namePrefixes: ['Svakom', 'Magic', 'Flamingo', 'Vini', 'Dante', 'ZALO', 'ESP'],
    serviceUuids: [NORDIC_UART_SERVICE],
    characteristicUuids: [NORDIC_UART_RX],
  },
  {
    id: 'generic-ble',
    label: 'Generic Android-App Toy (Auto-Scan)',
    brandFamily: 'Generic App Toy',
    companionApp: 'Generic Android App',
    description:
      'Scans all nearby Bluetooth LE toys, discovers writable GATT characteristics automatically, and replaces the factory app natively.',
    namePrefixes: [],
    serviceUuids: GENERIC_TOY_OPTIONAL_SERVICES,
    characteristicUuids: [],
  },
  {
    id: 'remote-relay',
    label: 'Remote Relay / Virtual Toy',
    brandFamily: 'Remote / Partner Toy',
    companionApp: 'Watch me Darling Cloud Relay',
    description:
      'Control or test toys remotely over the encrypted room WebSocket even on browsers without Web Bluetooth (e.g., iOS Safari).',
    namePrefixes: [],
    serviceUuids: [],
    characteristicUuids: [],
  },
];

const LOCAL_TOYS_STORAGE_KEY = 'wmd_saved_toys_v1';
const ACTIVE_TOY_STORAGE_KEY = 'wmd_active_toy_v1';

export interface ToyTelemetrySnapshot {
  batteryLevel: number | null;
  signalRssiDbm: number | null;
  linkLatencyMs: number | null;
  signalQuality: ToySignalQuality;
  linkTransport: ToyLinkTransport;
  telemetryUpdatedAt: number;
  gattConnected: boolean;
  gattReady: boolean;
  lastCommandAt: number | null;
  lastCommandBytesHex: string | null;
  lastWriteError: string | null;
  commandFormat: ToyCommandFormat;
  characteristicUuid: string;
  availableCharUuids: string[];
}

interface DiscoveredWritableChar {
  serviceUuid: string;
  char: BleCharacteristicLike;
}

interface ToyBleSession {
  device: BleDeviceLike | null;
  writableChar: BleCharacteristicLike | null;
  allWritableChars: DiscoveredWritableChar[];
  batteryChar: BleCharacteristicLike | null;
  serviceUuid: string;
  characteristicUuid: string;
  protocol: ToyProtocol;
  commandFormat: ToyCommandFormat;
  lastWriteMs: number;
  lastSentLevel: number;
  isWriting: boolean;
  lastBatteryLevel: number | null;
  lastRssiDbm: number | null;
  lastLatencyMs: number | null;
  lastCommandAt: number | null;
  lastCommandBytesHex: string | null;
  lastWriteError: string | null;
  linkTransport: ToyLinkTransport;
}

const toyBleSession: ToyBleSession = {
  device: null,
  writableChar: null,
  allWritableChars: [],
  batteryChar: null,
  serviceUuid: '',
  characteristicUuid: '',
  protocol: 'generic-ble',
  commandFormat: 'auto',
  lastWriteMs: 0,
  lastSentLevel: -1,
  isWriting: false,
  lastBatteryLevel: null,
  lastRssiDbm: null,
  lastLatencyMs: null,
  lastCommandAt: null,
  lastCommandBytesHex: null,
  lastWriteError: null,
  linkTransport: 'offline',
};

const telemetryListeners = new Set<(snap: ToyTelemetrySnapshot) => void>();

export function computeToySignalQuality(options: {
  connected: boolean;
  linkTransport: ToyLinkTransport;
  signalRssiDbm: number | null;
  linkLatencyMs: number | null;
}): ToySignalQuality {
  if (!options.connected || options.linkTransport === 'offline') {
    return 'offline';
  }
  if (options.linkTransport === 'ble-advertise' || options.linkTransport === 'ws-bridge') {
    return 'excellent';
  }
  if (options.linkTransport === 'equipment-relay' || options.linkTransport === 'remote-relay') {
    return 'relay';
  }
  if (typeof options.signalRssiDbm === 'number') {
    if (options.signalRssiDbm >= -60) return 'excellent';
    if (options.signalRssiDbm >= -72) return 'good';
    if (options.signalRssiDbm >= -84) return 'fair';
    return 'weak';
  }
  if (typeof options.linkLatencyMs === 'number') {
    if (options.linkLatencyMs <= 80) return 'excellent';
    if (options.linkLatencyMs <= 180) return 'good';
    if (options.linkLatencyMs <= 350) return 'fair';
    return 'weak';
  }
  return 'good';
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

function emitTelemetrySnapshot(): void {
  const gattConnected = Boolean(toyBleSession.device?.gatt?.connected);
  const nativeAdvReady =
    toyBleSession.linkTransport === 'ble-advertise' && hasNativeAndroidBleAdvertiser();
  const wsBridgeReady =
    toyBleSession.linkTransport === 'ws-bridge' && hasActiveBroadcasterWs();
  const gattReady = (gattConnected && Boolean(toyBleSession.writableChar)) || nativeAdvReady || wsBridgeReady;
  const transport: ToyLinkTransport = gattConnected
    ? 'ble-gatt'
    : nativeAdvReady
    ? 'ble-advertise'
    : wsBridgeReady
    ? 'ws-bridge'
    : toyBleSession.linkTransport === 'ble-advertise' || toyBleSession.linkTransport === 'ws-bridge'
    ? 'offline'
    : toyBleSession.linkTransport;
  const connected =
    gattConnected ||
    nativeAdvReady ||
    wsBridgeReady ||
    transport === 'equipment-relay' ||
    transport === 'remote-relay';
  const snapshot: ToyTelemetrySnapshot = {
    batteryLevel: toyBleSession.lastBatteryLevel,
    signalRssiDbm: gattConnected ? toyBleSession.lastRssiDbm : null,
    linkLatencyMs: gattConnected ? toyBleSession.lastLatencyMs : null,
    signalQuality: computeToySignalQuality({
      connected,
      linkTransport: transport,
      signalRssiDbm: gattConnected ? toyBleSession.lastRssiDbm : null,
      linkLatencyMs: gattConnected ? toyBleSession.lastLatencyMs : null,
    }),
    linkTransport: transport,
    telemetryUpdatedAt: Date.now(),
    gattConnected,
    gattReady,
    lastCommandAt: toyBleSession.lastCommandAt,
    lastCommandBytesHex: toyBleSession.lastCommandBytesHex,
    lastWriteError: toyBleSession.lastWriteError,
    commandFormat: toyBleSession.commandFormat,
    characteristicUuid: toyBleSession.characteristicUuid,
    availableCharUuids: toyBleSession.allWritableChars.map((c) => c.char.uuid),
  };
  telemetryListeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeToyTelemetry(
  listener: (snap: ToyTelemetrySnapshot) => void
): () => void {
  telemetryListeners.add(listener);
  return () => {
    telemetryListeners.delete(listener);
  };
}

export function setToyCommandFormat(format: ToyCommandFormat): void {
  toyBleSession.commandFormat = format;
  toyBleSession.lastSentLevel = -1;
  toyBleSession.lastWriteError = null;
  emitTelemetrySnapshot();
}

export function selectToyWritableCharacteristic(charUuid: string): boolean {
  const match = toyBleSession.allWritableChars.find(
    (entry) => entry.char.uuid.toLowerCase() === charUuid.toLowerCase()
  );
  if (!match) return false;
  toyBleSession.writableChar = match.char;
  toyBleSession.serviceUuid = match.serviceUuid;
  toyBleSession.characteristicUuid = match.char.uuid;
  toyBleSession.lastSentLevel = -1;
  toyBleSession.lastWriteError = null;
  emitTelemetrySnapshot();
  return true;
}

function attachAdvertisementWatcher(device: BleDeviceLike): void {
  if (typeof device.addEventListener === 'function') {
    device.addEventListener('advertisementreceived', (event) => {
      if (toyBleSession.device === device && typeof event?.rssi === 'number') {
        toyBleSession.lastRssiDbm = Math.round(event.rssi);
        emitTelemetrySnapshot();
      }
    });
  }
  if (typeof device.watchAdvertisements === 'function') {
    void device.watchAdvertisements().catch(() => {
      // Not all platforms/permissions allow BLE advertisement RSSI polling
    });
  }
}

export function hasActiveBleToyGatt(): boolean {
  return Boolean(toyBleSession.device?.gatt?.connected);
}

export async function pollToyTelemetry(
  fallbackState?: Pick<ToyConnectionState, 'connected' | 'linkTransport' | 'equipmentCode' | 'batteryLevel'>
): Promise<ToyTelemetrySnapshot> {
  const gattConnected = Boolean(toyBleSession.device?.gatt?.connected);

  if (gattConnected && toyBleSession.device?.gatt) {
    const start = performance.now();
    let batteryLevel = toyBleSession.lastBatteryLevel;
    let measuredLatencyMs: number | null = toyBleSession.lastLatencyMs;

    try {
      if (!toyBleSession.batteryChar) {
        const battSvc = await toyBleSession.device.gatt.getPrimaryService('battery_service');
        toyBleSession.batteryChar = await battSvc.getCharacteristic('battery_level');
      }
      const val = await toyBleSession.batteryChar.readValue();
      const rawPct = val.getUint8(0);
      if (rawPct >= 0 && rawPct <= 100) {
        batteryLevel = rawPct;
      }
      measuredLatencyMs = Math.max(1, Math.round(performance.now() - start));
    } catch {
      // Device does not expose standard Battery Service (0x180F); keep batteryLevel null honestly
      // and measure link latency via primary service probe when available
      if (toyBleSession.serviceUuid) {
        try {
          await toyBleSession.device.gatt.getPrimaryService(toyBleSession.serviceUuid);
          measuredLatencyMs = Math.max(1, Math.round(performance.now() - start));
        } catch {
          // Ignore probe error
        }
      }
    }

    toyBleSession.lastBatteryLevel = batteryLevel;
    toyBleSession.lastLatencyMs = measuredLatencyMs;
    toyBleSession.linkTransport = 'ble-gatt';
    emitTelemetrySnapshot();

    return {
      batteryLevel,
      signalRssiDbm: toyBleSession.lastRssiDbm,
      linkLatencyMs: measuredLatencyMs,
      signalQuality: computeToySignalQuality({
        connected: true,
        linkTransport: 'ble-gatt',
        signalRssiDbm: toyBleSession.lastRssiDbm,
        linkLatencyMs: measuredLatencyMs,
      }),
      linkTransport: 'ble-gatt',
      telemetryUpdatedAt: Date.now(),
      gattConnected: true,
      gattReady: Boolean(toyBleSession.writableChar),
      lastCommandAt: toyBleSession.lastCommandAt,
      lastCommandBytesHex: toyBleSession.lastCommandBytesHex,
      lastWriteError: toyBleSession.lastWriteError,
      commandFormat: toyBleSession.commandFormat,
      characteristicUuid: toyBleSession.characteristicUuid,
      availableCharUuids: toyBleSession.allWritableChars.map((c) => c.char.uuid),
    };
  }

  const nativeAdvReady =
    toyBleSession.linkTransport === 'ble-advertise' && hasNativeAndroidBleAdvertiser();
  if (nativeAdvReady) {
    return {
      batteryLevel: null,
      signalRssiDbm: null,
      linkLatencyMs: null,
      signalQuality: 'excellent',
      linkTransport: 'ble-advertise',
      telemetryUpdatedAt: Date.now(),
      gattConnected: false,
      gattReady: true,
      lastCommandAt: toyBleSession.lastCommandAt,
      lastCommandBytesHex: toyBleSession.lastCommandBytesHex,
      lastWriteError: toyBleSession.lastWriteError,
      commandFormat: toyBleSession.commandFormat,
      characteristicUuid: toyBleSession.characteristicUuid,
      availableCharUuids: [],
    };
  }

  const wsBridgeReady =
    toyBleSession.linkTransport === 'ws-bridge' && hasActiveBroadcasterWs();
  if (wsBridgeReady) {
    return {
      batteryLevel: null,
      signalRssiDbm: null,
      linkLatencyMs: null,
      signalQuality: 'excellent',
      linkTransport: 'ws-bridge',
      telemetryUpdatedAt: Date.now(),
      gattConnected: false,
      gattReady: true,
      lastCommandAt: toyBleSession.lastCommandAt,
      lastCommandBytesHex: toyBleSession.lastCommandBytesHex,
      lastWriteError: toyBleSession.lastWriteError,
      commandFormat: toyBleSession.commandFormat,
      characteristicUuid: toyBleSession.characteristicUuid,
      availableCharUuids: [],
    };
  }

  const fallbackTransport: ToyLinkTransport = fallbackState?.connected
    ? fallbackState.linkTransport && fallbackState.linkTransport !== 'offline'
      ? fallbackState.linkTransport
      : fallbackState.equipmentCode
      ? 'equipment-relay'
      : 'remote-relay'
    : 'offline';

  return {
    batteryLevel: fallbackState?.batteryLevel ?? toyBleSession.lastBatteryLevel ?? null,
    signalRssiDbm: null,
    linkLatencyMs: null,
    signalQuality: computeToySignalQuality({
      connected: Boolean(fallbackState?.connected),
      linkTransport: fallbackTransport,
      signalRssiDbm: null,
      linkLatencyMs: null,
    }),
    linkTransport: fallbackTransport,
    telemetryUpdatedAt: Date.now(),
    gattConnected: false,
    gattReady: false,
    lastCommandAt: toyBleSession.lastCommandAt,
    lastCommandBytesHex: toyBleSession.lastCommandBytesHex,
    lastWriteError: toyBleSession.lastWriteError,
    commandFormat: toyBleSession.commandFormat,
    characteristicUuid: toyBleSession.characteristicUuid,
    availableCharUuids: toyBleSession.allWritableChars.map((c) => c.char.uuid),
  };
}

let toyRelaySender: ((intensity: number, frequencyHz: number, protocol: ToyProtocol) => void) | null =
  null;

export function setToyRelaySender(
  sender: ((intensity: number, frequencyHz: number, protocol: ToyProtocol) => void) | null
): void {
  toyRelaySender = sender;
}

export function isToyWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean((navigator as NavigatorWithBluetooth).bluetooth)
  );
}

export function getToyPresetById(id: ToyProtocol): ToyProtocolPreset {
  return TOY_PROTOCOL_PRESETS.find((p) => p.id === id) || TOY_PROTOCOL_PRESETS[4];
}

export function detectProtocolFromDevice(
  name: string,
  serviceUuid: string
): ToyProtocol {
  const lowerName = name.toLowerCase();
  const lowerSvc = serviceUuid.toLowerCase();

  if (lowerName.startsWith('lvs-') || LOVENSE_SERVICES.some((s) => s.toLowerCase() === lowerSvc)) {
    return 'lovense';
  }
  if (
    lowerName.includes('we-vibe') ||
    lowerName.includes('satisfyer') ||
    lowerSvc === WEVIBE_SERVICE.toLowerCase()
  ) {
    return 'wevibe';
  }
  if (
    lowerName.includes('love') ||
    lowerName.includes('lovespouse') ||
    /^(ls|m0|x0|z0|s0|b0|wy|qy|ym|yx|bf|k0|t0)/i.test(name) ||
    lowerSvc.includes('0000fff0') ||
    lowerSvc.includes('0000ffe0') ||
    lowerSvc.includes('0000ae00') ||
    lowerSvc.includes('000018f0')
  ) {
    return 'lovespouse';
  }
  if (lowerSvc === NORDIC_UART_SERVICE.toLowerCase()) {
    return 'uart-generic';
  }
  return 'generic-ble';
}

export const LOVESPOUSE_EQUIPMENT_CODE_PRESETS: Array<{ code: string; label: string }> = [
  { code: '7711', label: '7711 (Standard)' },
  { code: '9857', label: '9857 (Wearable / Egg)' },
];

export function normalizeEquipmentCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export function generateToyDocId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 8);
  return `toy-${slug || 'ble'}-${rand}`;
}

export function loadLocalSavedToys(): RegisteredToyRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_TOYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RegisteredToyRecord =>
        Boolean(item && typeof item === 'object' && typeof (item as RegisteredToyRecord).id === 'string')
    );
  } catch {
    return [];
  }
}

export function saveLocalSavedToys(toys: RegisteredToyRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_TOYS_STORAGE_KEY, JSON.stringify(toys.slice(0, 25)));
  } catch {
    // Ignore restricted storage
  }
}

export function saveActiveToyState(state: ToyConnectionState): void {
  if (typeof window === 'undefined') return;
  try {
    if (!state.connected) {
      window.localStorage.removeItem(ACTIVE_TOY_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      ACTIVE_TOY_STORAGE_KEY,
      JSON.stringify({
        ...state,
        currentOutput: 0,
      })
    );
  } catch {
    // Ignore storage error
  }
}

export function loadActiveToyState(): ToyConnectionState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_TOY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ToyConnectionState>;
    if (!parsed || typeof parsed.name !== 'string') return null;
    // Never falsely report a live BLE connection after a page reload before GATT reconnects.
    return {
      connected: false,
      gattReady: false,
      activeToyId: parsed.activeToyId || null,
      name: parsed.name,
      brand: parsed.brand || 'Generic App Toy',
      protocol: parsed.protocol || 'lovespouse',
      commandFormat: parsed.commandFormat || 'auto',
      serviceUuid: parsed.serviceUuid || '',
      characteristicUuid: parsed.characteristicUuid || '',
      companionApp: parsed.companionApp || 'Generic Android App',
      equipmentCode:
        typeof parsed.equipmentCode === 'string' && parsed.equipmentCode
          ? normalizeEquipmentCode(parsed.equipmentCode)
          : undefined,
      batteryLevel: null,
      signalRssiDbm: null,
      linkLatencyMs: null,
      signalQuality: 'offline',
      linkTransport: 'offline',
      telemetryUpdatedAt: null,
      lastWriteError: 'Saved toy is offline — reconnect Bluetooth to send live commands.',
      statusNote: 'Saved toy (offline — tap Scan BLE to reconnect)',
      onlineRegistered: Boolean(parsed.onlineRegistered),
      currentOutput: 0,
    };
  } catch {
    return null;
  }
}

async function discoverWritableToyChar(
  server: BleGattServerLike,
  preferredProtocol: ToyProtocol
): Promise<{
  char: BleCharacteristicLike | null;
  allWritableChars: DiscoveredWritableChar[];
  serviceUuid: string;
  characteristicUuid: string;
  detectedProtocol: ToyProtocol;
}> {
  const preset = getToyPresetById(preferredProtocol);
  const found: DiscoveredWritableChar[] = [];
  const seen = new Set<string>();

  const recordChar = (svcUuid: string, ch: BleCharacteristicLike) => {
    const key = `${svcUuid.toLowerCase()}::${ch.uuid.toLowerCase()}`;
    if (seen.has(key)) return;
    if (ch.properties?.writeWithoutResponse || ch.properties?.write || !ch.properties) {
      seen.add(key);
      found.push({ serviceUuid: svcUuid, char: ch });
    }
  };

  // 1. Probe known service + characteristic pairs from selected protocol first
  for (const svcUuid of preset.serviceUuids) {
    try {
      const svc = await server.getPrimaryService(svcUuid);
      for (const charUuid of preset.characteristicUuids) {
        try {
          const ch = await svc.getCharacteristic(charUuid);
          recordChar(svcUuid, ch);
        } catch {
          // Try next characteristic
        }
      }
      if (typeof svc.getCharacteristics === 'function') {
        const allChars = await svc.getCharacteristics();
        allChars.forEach((c) => recordChar(svcUuid, c));
      }
    } catch {
      // Service not present on this device
    }
  }

  // 2. Also enumerate all primary services to support unknown generic Android-app toys
  if (typeof server.getPrimaryServices === 'function') {
    try {
      const services = await server.getPrimaryServices();
      for (const svc of services) {
        const lowerSvc = (svc.uuid || '').toLowerCase();
        if (
          lowerSvc.includes('1800') ||
          lowerSvc.includes('1801') ||
          lowerSvc.includes('180a') ||
          lowerSvc.includes('180f')
        ) {
          continue;
        }
        try {
          const chars = await svc.getCharacteristics();
          chars.forEach((c) => recordChar(svc.uuid, c));
        } catch {
          // Skip restricted service
        }
      }
    } catch {
      // Ignore enumeration errors
    }
  }

  const primary = found[0] || null;
  return {
    char: primary?.char || null,
    allWritableChars: found,
    serviceUuid: primary?.serviceUuid || '',
    characteristicUuid: primary?.char.uuid || '',
    detectedProtocol: primary
      ? detectProtocolFromDevice('', primary.serviceUuid)
      : preferredProtocol,
  };
}

// Real reverse-engineered LoveSpouse / MuSe 11-byte BLE Manufacturer Advertisement payload:
// Static prefix: 6D B6 43 CE 97 FE 42 7C + 3-byte command (Stop / Speed 1..3)
const LOVESPOUSE_ADV_PREFIX = [0x6d, 0xb6, 0x43, 0xce, 0x97, 0xfe, 0x42, 0x7c];

export function buildLoveSpouseManufacturerFrame(intensity0to100: number): Uint8Array {
  const clamped = Math.max(0, Math.min(100, Math.round(intensity0to100)));
  const cmd =
    clamped === 0
      ? [0xe5, 0x15, 0x7d] // Stop all channels
      : clamped < 34
      ? [0xe4, 0x9c, 0x6c] // Speed 1 (Low)
      : clamped < 67
      ? [0xe7, 0x07, 0x5e] // Speed 2 (Medium)
      : [0xe6, 0x8e, 0x4f]; // Speed 3 (High)
  return new Uint8Array([...LOVESPOUSE_ADV_PREFIX, ...cmd]);
}

function buildCommandBytes(
  intensity0to100: number,
  protocol: ToyProtocol,
  formatOverride: ToyCommandFormat = 'auto'
): Uint8Array {
  const clamped = Math.max(0, Math.min(100, Math.round(intensity0to100)));
  const effectiveFormat: Exclude<ToyCommandFormat, 'auto'> =
    formatOverride !== 'auto'
      ? formatOverride
      : protocol === 'lovense'
      ? 'lovense'
      : protocol === 'wevibe'
      ? 'wevibe'
      : protocol === 'uart-generic'
      ? 'uart'
      : protocol === 'lovespouse'
      ? 'lovespouse-adv'
      : 'pwm-2byte';

  switch (effectiveFormat) {
    case 'lovespouse-adv':
      return buildLoveSpouseManufacturerFrame(clamped);

    case 'lovespouse-gatt': {
      const pwm = Math.round((clamped / 100) * 255);
      const speedStep = clamped === 0 ? 0 : clamped < 34 ? 1 : clamped < 67 ? 2 : 3;
      const checksum = (0x55 + 0x03 + 0x03 + speedStep + pwm) & 0xff;
      return new Uint8Array([0x55, 0x03, 0x03, speedStep, pwm, checksum]);
    }

    case 'lovense': {
      const lvl20 = clamped === 0 ? 0 : Math.max(1, Math.round((clamped / 100) * 20));
      return new TextEncoder().encode(`Vibrate:${lvl20};`);
    }

    case 'wevibe': {
      const lvl15 = clamped === 0 ? 0 : Math.max(1, Math.round((clamped / 100) * 15));
      return new Uint8Array([0x0f, 0x03, 0x00, lvl15, 0x00, 0x03, 0x00, 0x00]);
    }

    case 'uart':
      return new TextEncoder().encode(`V:${clamped};`);

    case 'raw-1byte': {
      const byteVal = Math.round((clamped / 100) * 255);
      return new Uint8Array([byteVal]);
    }

    case 'pwm-2byte':
    default: {
      const byteVal = Math.round((clamped / 100) * 255);
      return new Uint8Array([0x01, byteVal]);
    }
  }
}

async function writeBytesToToyChar(
  ch: BleCharacteristicLike,
  bytes: Uint8Array
): Promise<void> {
  const payload = bytes.slice().buffer as ArrayBuffer;
  const supportsNoResp = ch.properties?.writeWithoutResponse === true;
  const supportsResp = ch.properties?.write === true;

  if (supportsNoResp && !supportsResp) {
    await ch.writeValueWithoutResponse(payload);
    return;
  }
  if (supportsResp && !supportsNoResp) {
    if (typeof ch.writeValueWithResponse === 'function') {
      await ch.writeValueWithResponse(payload);
      return;
    }
    if (typeof ch.writeValue === 'function') {
      await ch.writeValue(payload);
      return;
    }
  }
  // Both or unknown properties: try withoutResponse first, then withResponse, then legacy writeValue
  try {
    await ch.writeValueWithoutResponse(payload);
    return;
  } catch {
    if (typeof ch.writeValueWithResponse === 'function') {
      await ch.writeValueWithResponse(payload);
      return;
    }
    if (typeof ch.writeValue === 'function') {
      await ch.writeValue(payload);
      return;
    }
    throw new Error('Characteristic rejected both writeWithoutResponse and writeWithResponse.');
  }
}

export async function scanAndConnectBluetoothToy(options?: {
  protocolHint?: ToyProtocol;
  useNameFilters?: boolean;
  equipmentCode?: string;
}): Promise<ToyConnectionState> {
  const nav = navigator as NavigatorWithBluetooth;
  if (!nav.bluetooth) {
    throw new Error(
      'Web Bluetooth is not available in this browser. Use Chrome/Edge on Android or PC, or bind your Love Spouse equipment code in Relay mode.'
    );
  }

  const protocolHint = options?.protocolHint || 'generic-ble';
  const cleanCode = options?.equipmentCode ? normalizeEquipmentCode(options.equipmentCode) : '';
  const preset = getToyPresetById(protocolHint);

  const requestOpts =
    options?.useNameFilters && preset.namePrefixes.length > 0
      ? {
          filters: preset.namePrefixes.slice(0, 12).map((namePrefix) => ({ namePrefix })),
          optionalServices: GENERIC_TOY_OPTIONAL_SERVICES,
        }
      : {
          acceptAllDevices: true,
          optionalServices: GENERIC_TOY_OPTIONAL_SERVICES,
        };

  const device = await nav.bluetooth.requestDevice(requestOpts);
  let batteryLevel: number | null = null;
  let batteryChar: BleCharacteristicLike | null = null;
  let linkLatencyMs: number | null = null;
  let serviceUuid = '';
  let characteristicUuid = '';
  let resolvedProtocol: ToyProtocol =
    protocolHint === 'generic-ble'
      ? detectProtocolFromDevice(device.name || '', '')
      : protocolHint;
  let writableChar: BleCharacteristicLike | null = null;
  let allWritableChars: DiscoveredWritableChar[] = [];

  if (device.gatt) {
    const connectStart = performance.now();
    const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
    linkLatencyMs = Math.max(1, Math.round(performance.now() - connectStart));
    try {
      const battStart = performance.now();
      const battSvc = await server.getPrimaryService('battery_service');
      batteryChar = await battSvc.getCharacteristic('battery_level');
      const val = await batteryChar.readValue();
      const rawPct = val.getUint8(0);
      batteryLevel = rawPct >= 0 && rawPct <= 100 ? rawPct : null;
      linkLatencyMs = Math.max(1, Math.round(performance.now() - battStart));
    } catch {
      batteryLevel = null;
      batteryChar = null;
    }

    const discovered = await discoverWritableToyChar(server, resolvedProtocol);
    writableChar = discovered.char;
    allWritableChars = discovered.allWritableChars;
    serviceUuid = discovered.serviceUuid;
    characteristicUuid = discovered.characteristicUuid;
    resolvedProtocol =
      protocolHint === 'generic-ble'
        ? detectProtocolFromDevice(device.name || '', serviceUuid)
        : discovered.detectedProtocol;
  }

  toyBleSession.device = device;
  toyBleSession.writableChar = writableChar;
  toyBleSession.allWritableChars = allWritableChars;
  toyBleSession.batteryChar = batteryChar;
  toyBleSession.serviceUuid = serviceUuid;
  toyBleSession.characteristicUuid = characteristicUuid;
  toyBleSession.protocol = resolvedProtocol;
  toyBleSession.commandFormat = 'auto';
  toyBleSession.lastSentLevel = -1;
  toyBleSession.lastBatteryLevel = batteryLevel;
  toyBleSession.lastRssiDbm = null;
  toyBleSession.lastLatencyMs = linkLatencyMs;
  toyBleSession.lastCommandAt = null;
  toyBleSession.lastCommandBytesHex = null;
  toyBleSession.lastWriteError = writableChar
    ? null
    : 'No writable BLE characteristic found. Broadcast-only LoveSpouse toys cannot be controlled directly by browser Web Bluetooth.';
  toyBleSession.linkTransport = 'ble-gatt';

  if (typeof device.addEventListener === 'function') {
    device.addEventListener('gattserverdisconnected', () => {
      if (toyBleSession.device === device) {
        toyBleSession.writableChar = null;
        toyBleSession.allWritableChars = [];
        toyBleSession.batteryChar = null;
        toyBleSession.lastSentLevel = -1;
        toyBleSession.lastRssiDbm = null;
        toyBleSession.lastLatencyMs = null;
        toyBleSession.lastWriteError = 'Bluetooth link disconnected — reconnect toy.';
        toyBleSession.linkTransport = 'offline';
        emitTelemetrySnapshot();
      }
    });
  }
  attachAdvertisementWatcher(device);

  const finalPreset = getToyPresetById(resolvedProtocol);
  const fallbackName = cleanCode ? `LoveSpouse #${cleanCode}` : finalPreset.brandFamily || 'Bluetooth Toy';
  const resolvedName = (device.name || fallbackName)
    .trim()
    .slice(0, 48);

  const state: ToyConnectionState = {
    connected: true,
    gattReady: Boolean(writableChar),
    activeToyId: generateToyDocId(cleanCode ? `ls-${cleanCode}` : resolvedName),
    name: resolvedName,
    brand: finalPreset.brandFamily,
    protocol: resolvedProtocol,
    commandFormat: 'auto',
    serviceUuid: serviceUuid.slice(0, 64),
    characteristicUuid: characteristicUuid.slice(0, 64),
    availableCharUuids: allWritableChars.map((c) => c.char.uuid),
    companionApp: finalPreset.companionApp,
    equipmentCode: cleanCode || undefined,
    batteryLevel,
    signalRssiDbm: null,
    linkLatencyMs,
    signalQuality: computeToySignalQuality({
      connected: true,
      linkTransport: 'ble-gatt',
      signalRssiDbm: null,
      linkLatencyMs,
    }),
    linkTransport: 'ble-gatt',
    telemetryUpdatedAt: Date.now(),
    lastCommandAt: null,
    lastCommandBytesHex: null,
    lastWriteError: toyBleSession.lastWriteError,
    statusNote: writableChar
      ? `BLE GATT Ready (${allWritableChars.length} writable char${allWritableChars.length === 1 ? '' : 's'})${cleanCode ? ` · Code #${cleanCode}` : ''}`
      : `BLE paired, but NO writable GATT channel found (broadcast-only toy needs an ESP32/LS-Buttplug bridge or Love Spouse app)`,
    onlineRegistered: false,
    currentOutput: 0,
  };
  saveActiveToyState(state);
  emitTelemetrySnapshot();
  return state;
}

export async function autoReconnectSavedBleToy(
  preferredName?: string
): Promise<ToyConnectionState | null> {
  const nav = navigator as NavigatorWithBluetooth;
  if (!nav.bluetooth || typeof nav.bluetooth.getDevices !== 'function') return null;
  try {
    const devices = await nav.bluetooth.getDevices();
    if (!devices.length) return null;
    const match = preferredName
      ? devices.find((d) =>
          (d.name || '').toLowerCase().includes(preferredName.toLowerCase())
        )
      : devices[0];
    if (!match || !match.gatt) return null;
    const connectStart = performance.now();
    const server = match.gatt.connected ? match.gatt : await match.gatt.connect();
    let linkLatencyMs: number | null = Math.max(1, Math.round(performance.now() - connectStart));
    let batteryLevel: number | null = null;
    let batteryChar: BleCharacteristicLike | null = null;
    try {
      const battStart = performance.now();
      const battSvc = await server.getPrimaryService('battery_service');
      batteryChar = await battSvc.getCharacteristic('battery_level');
      const val = await batteryChar.readValue();
      const rawPct = val.getUint8(0);
      batteryLevel = rawPct >= 0 && rawPct <= 100 ? rawPct : null;
      linkLatencyMs = Math.max(1, Math.round(performance.now() - battStart));
    } catch {
      batteryLevel = null;
      batteryChar = null;
    }

    const detected = detectProtocolFromDevice(match.name || '', '');
    const discovered = await discoverWritableToyChar(server, detected);
    if (!discovered.char) return null;

    toyBleSession.device = match;
    toyBleSession.writableChar = discovered.char;
    toyBleSession.allWritableChars = discovered.allWritableChars;
    toyBleSession.batteryChar = batteryChar;
    toyBleSession.serviceUuid = discovered.serviceUuid;
    toyBleSession.characteristicUuid = discovered.characteristicUuid;
    toyBleSession.protocol = discovered.detectedProtocol;
    toyBleSession.lastBatteryLevel = batteryLevel;
    toyBleSession.lastRssiDbm = null;
    toyBleSession.lastLatencyMs = linkLatencyMs;
    toyBleSession.lastWriteError = null;
    toyBleSession.linkTransport = 'ble-gatt';
    attachAdvertisementWatcher(match);

    const preset = getToyPresetById(discovered.detectedProtocol);
    emitTelemetrySnapshot();
    return {
      connected: true,
      gattReady: true,
      activeToyId: generateToyDocId(match.name || preset.brandFamily),
      name: (match.name || preset.brandFamily).slice(0, 48),
      brand: preset.brandFamily,
      protocol: discovered.detectedProtocol,
      commandFormat: toyBleSession.commandFormat,
      serviceUuid: discovered.serviceUuid.slice(0, 64),
      characteristicUuid: discovered.characteristicUuid.slice(0, 64),
      availableCharUuids: discovered.allWritableChars.map((c) => c.char.uuid),
      companionApp: preset.companionApp,
      batteryLevel,
      signalRssiDbm: null,
      linkLatencyMs,
      signalQuality: computeToySignalQuality({
        connected: true,
        linkTransport: 'ble-gatt',
        signalRssiDbm: null,
        linkLatencyMs,
      }),
      linkTransport: 'ble-gatt',
      telemetryUpdatedAt: Date.now(),
      lastWriteError: null,
      statusNote: `Auto-reconnected (BLE GATT Ready) · ${preset.label}`,
      onlineRegistered: false,
      currentOutput: 0,
    };
  } catch {
    return null;
  }
}

export function createRemoteRelayToyState(options: {
  id?: string;
  name: string;
  brand: string;
  protocol: ToyProtocol;
  companionApp?: string;
  equipmentCode?: string;
  onlineRegistered?: boolean;
}): ToyConnectionState {
  const preset = getToyPresetById(options.protocol);
  const cleanCode = options.equipmentCode ? normalizeEquipmentCode(options.equipmentCode) : '';
  const cleanName =
    options.name.trim().slice(0, 48) ||
    (cleanCode ? `LoveSpouse #${cleanCode}` : preset.brandFamily);
  const transport: ToyLinkTransport = cleanCode ? 'equipment-relay' : 'remote-relay';
  toyBleSession.protocol = options.protocol;
  toyBleSession.linkTransport = transport;
  toyBleSession.lastBatteryLevel = null;
  toyBleSession.lastRssiDbm = null;
  toyBleSession.lastLatencyMs = null;
  toyBleSession.lastWriteError = cleanCode
    ? 'Code saved for relay only — browser Web Bluetooth cannot broadcast raw LoveSpouse advertisement frames directly to physical hardware.'
    : 'Cloud Relay only — no direct Bluetooth hardware link on this device.';
  const state: ToyConnectionState = {
    connected: true,
    gattReady: false,
    activeToyId: options.id || generateToyDocId(cleanCode ? `ls-${cleanCode}` : cleanName),
    name: cleanName,
    brand: options.brand.trim().slice(0, 40) || preset.brandFamily,
    protocol: options.protocol,
    commandFormat: toyBleSession.commandFormat,
    serviceUuid: '',
    characteristicUuid: '',
    availableCharUuids: [],
    companionApp: (options.companionApp || preset.companionApp).slice(0, 48),
    equipmentCode: cleanCode || undefined,
    batteryLevel: null,
    signalRssiDbm: null,
    linkLatencyMs: null,
    signalQuality: 'relay',
    linkTransport: transport,
    telemetryUpdatedAt: Date.now(),
    lastWriteError: toyBleSession.lastWriteError,
    statusNote: cleanCode
      ? `Relay Only (No Direct BLE) · Code #${cleanCode}`
      : `Cloud Relay Only (No Direct BLE) · ${preset.label}`,
    onlineRegistered: Boolean(options.onlineRegistered),
    currentOutput: 0,
  };
  saveActiveToyState(state);
  emitTelemetrySnapshot();
  return state;
}

export function createLoveSpouseCodeToyState(options: {
  equipmentCode: string;
  name?: string;
  onlineRegistered?: boolean;
}): ToyConnectionState {
  const cleanCode = normalizeEquipmentCode(options.equipmentCode);
  if (cleanCode.length < 3) {
    throw new Error('Enter a valid Love Spouse equipment code number (at least 3 characters, e.g. 7711 or 9857).');
  }
  return createRemoteRelayToyState({
    id: `ls-code-${cleanCode.toLowerCase()}`,
    name: options.name?.trim() || `LoveSpouse #${cleanCode}`,
    brand: 'LoveSpouse',
    protocol: 'lovespouse',
    companionApp: 'Love Spouse App',
    equipmentCode: cleanCode,
    onlineRegistered: options.onlineRegistered,
  });
}

export function connectLoveSpouseNativeAndroid(options?: {
  equipmentCode?: string;
  name?: string;
}): ToyConnectionState {
  if (!hasNativeAndroidBleAdvertiser()) {
    throw new Error(
      'Native Android BLE Advertiser is not available in this browser. Install the updated Watch me Darling Android app or connect an ESP32/LS-Buttplug WebSocket bridge.'
    );
  }

  disconnectToyBroadcasterWs();
  const cleanCode = options?.equipmentCode ? normalizeEquipmentCode(options.equipmentCode) : '';
  const name =
    options?.name?.trim().slice(0, 48) ||
    (cleanCode ? `LoveSpouse #${cleanCode}` : 'LoveSpouse Native BLE');

  toyBleSession.device = null;
  toyBleSession.writableChar = null;
  toyBleSession.allWritableChars = [];
  toyBleSession.batteryChar = null;
  toyBleSession.serviceUuid = '0000fff0-0000-1000-8000-00805f9b34fb';
  toyBleSession.characteristicUuid = 'ble-advertise:6DB643CE97FE427C';
  toyBleSession.protocol = 'lovespouse';
  toyBleSession.commandFormat = 'lovespouse-adv';
  toyBleSession.lastSentLevel = -1;
  toyBleSession.lastBatteryLevel = null;
  toyBleSession.lastRssiDbm = null;
  toyBleSession.lastLatencyMs = null;
  toyBleSession.lastCommandAt = null;
  toyBleSession.lastCommandBytesHex = null;
  toyBleSession.lastWriteError = null;
  toyBleSession.linkTransport = 'ble-advertise';

  const state: ToyConnectionState = {
    connected: true,
    gattReady: true,
    activeToyId: generateToyDocId(cleanCode ? `ls-${cleanCode}` : name),
    name,
    brand: 'LoveSpouse',
    protocol: 'lovespouse',
    commandFormat: 'lovespouse-adv',
    serviceUuid: '0000fff0-0000-1000-8000-00805f9b34fb',
    characteristicUuid: 'ble-advertise:6DB643CE97FE427C',
    availableCharUuids: [],
    companionApp: 'Native Android BLE Broadcaster',
    equipmentCode: cleanCode || undefined,
    batteryLevel: null,
    signalRssiDbm: null,
    linkLatencyMs: null,
    signalQuality: 'excellent',
    linkTransport: 'ble-advertise',
    telemetryUpdatedAt: Date.now(),
    lastCommandAt: null,
    lastCommandBytesHex: null,
    lastWriteError: null,
    statusNote: `Native Android BLE Broadcaster Ready (0xFFF0 · 6DB643...)${cleanCode ? ` · Code #${cleanCode}` : ''}`,
    onlineRegistered: false,
    currentOutput: 0,
  };
  saveActiveToyState(state);
  emitTelemetrySnapshot();
  return state;
}

export function disconnectToyBroadcasterWs(): void {
  if (broadcasterWs) {
    try {
      if (broadcasterWs.readyState === WebSocket.OPEN) {
        broadcasterWs.send(
          JSON.stringify({
            type: 'lovespouse',
            channel: 0,
            speed: 0,
            intensity: 0,
            companyId: 0xfff0,
            hex: '6DB643CE97FE427CE5157D',
          })
        );
      }
      broadcasterWs.close();
    } catch {
      // Ignore close error
    }
    broadcasterWs = null;
  }
  broadcasterWsUrl = '';
  if (toyBleSession.linkTransport === 'ws-bridge') {
    toyBleSession.linkTransport = 'offline';
    toyBleSession.lastWriteError = 'Local WebSocket broadcaster disconnected.';
    emitTelemetrySnapshot();
  }
}

export async function connectToyBroadcasterWs(
  rawUrl: string,
  equipmentCode?: string
): Promise<ToyConnectionState> {
  const trimmed = rawUrl.trim();
  if (!/^wss?:\/\/.+/i.test(trimmed)) {
    throw new Error('Enter a valid WebSocket bridge URL starting with ws:// or wss:// (e.g. ws://192.168.1.50:81).');
  }

  disconnectToyBroadcasterWs();

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let ws: WebSocket;
    try {
      ws = new WebSocket(trimmed);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to open WebSocket bridge URL.'));
      return;
    }

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        ws.close();
      } catch {
        // Ignore close error
      }
      reject(new Error(`Timed out connecting to ${trimmed}. Ensure the ESP32 / LS-Buttplug bridge is running on the same network.`));
    }, 6000);

    ws.onopen = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      broadcasterWs = ws;
      broadcasterWsUrl = trimmed;
      resolve();
    };

    ws.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(
        new Error(
          `Could not connect to ${trimmed}. Note: HTTPS pages may require wss:// or a local Chrome allowance for ws:// LAN bridges.`
        )
      );
    };

    ws.onclose = () => {
      if (broadcasterWs === ws) {
        broadcasterWs = null;
        broadcasterWsUrl = '';
        if (toyBleSession.linkTransport === 'ws-bridge') {
          toyBleSession.linkTransport = 'offline';
          toyBleSession.lastWriteError = 'Broadcaster bridge WebSocket closed.';
          emitTelemetrySnapshot();
        }
      }
    };
  });

  const cleanCode = equipmentCode ? normalizeEquipmentCode(equipmentCode) : '';
  const name = cleanCode ? `LoveSpouse #${cleanCode} (Bridge)` : 'LoveSpouse WS Bridge';

  toyBleSession.device = null;
  toyBleSession.writableChar = null;
  toyBleSession.allWritableChars = [];
  toyBleSession.batteryChar = null;
  toyBleSession.serviceUuid = '0000fff0-0000-1000-8000-00805f9b34fb';
  toyBleSession.characteristicUuid = trimmed.slice(0, 64);
  toyBleSession.protocol = 'lovespouse';
  toyBleSession.commandFormat = 'lovespouse-adv';
  toyBleSession.lastSentLevel = -1;
  toyBleSession.lastBatteryLevel = null;
  toyBleSession.lastRssiDbm = null;
  toyBleSession.lastLatencyMs = null;
  toyBleSession.lastCommandAt = null;
  toyBleSession.lastCommandBytesHex = null;
  toyBleSession.lastWriteError = null;
  toyBleSession.linkTransport = 'ws-bridge';

  const state: ToyConnectionState = {
    connected: true,
    gattReady: true,
    activeToyId: generateToyDocId(cleanCode ? `ls-ws-${cleanCode}` : 'ls-ws-bridge'),
    name,
    brand: 'LoveSpouse',
    protocol: 'lovespouse',
    commandFormat: 'lovespouse-adv',
    serviceUuid: '0000fff0-0000-1000-8000-00805f9b34fb',
    characteristicUuid: trimmed.slice(0, 64),
    availableCharUuids: [],
    companionApp: 'ESP32 / Local WS Broadcaster',
    equipmentCode: cleanCode || undefined,
    batteryLevel: null,
    signalRssiDbm: null,
    linkLatencyMs: null,
    signalQuality: 'excellent',
    linkTransport: 'ws-bridge',
    telemetryUpdatedAt: Date.now(),
    lastCommandAt: null,
    lastCommandBytesHex: null,
    lastWriteError: null,
    statusNote: `WS Broadcaster Connected (${trimmed})`,
    onlineRegistered: false,
    currentOutput: 0,
  };
  saveActiveToyState(state);
  emitTelemetrySnapshot();
  return state;
}

export async function connectLoveSpouseByEquipmentCode(options: {
  equipmentCode: string;
  attemptBle?: boolean;
}): Promise<{ state: ToyConnectionState; viaBle: boolean }> {
  const cleanCode = normalizeEquipmentCode(options.equipmentCode);
  if (cleanCode.length < 3) {
    throw new Error('Enter a valid Love Spouse equipment code number (e.g. 7711, 9857, or your box code).');
  }

  if (hasNativeAndroidBleAdvertiser()) {
    const state = connectLoveSpouseNativeAndroid({ equipmentCode: cleanCode });
    return { state, viaBle: true };
  }

  if (options.attemptBle !== false && isToyWebBluetoothSupported()) {
    try {
      const bleState = await scanAndConnectBluetoothToy({
        protocolHint: 'lovespouse',
        useNameFilters: false,
        equipmentCode: cleanCode,
      });
      return { state: bleState, viaBle: true };
    } catch {
      // Fallback to equipment-code relay binding so LoveSpouse works even when BLE picker is skipped or unavailable
    }
  }

  return {
    state: createLoveSpouseCodeToyState({ equipmentCode: cleanCode }),
    viaBle: false,
  };
}

export const TOY_COMMAND_FORMAT_OPTIONS: Array<{ id: ToyCommandFormat; label: string; hint: string }> = [
  { id: 'auto', label: 'Auto (by brand)', hint: 'Picks the default packet format for the paired toy protocol.' },
  { id: 'lovespouse-adv', label: 'LoveSpouse 11B (6DB643...)', hint: 'Official reverse-engineered LoveSpouse/MuSe broadcast payload.' },
  { id: 'lovespouse-gatt', label: 'LoveSpouse OEM 6B (55 03)', hint: 'Alternate 6-byte checksum GATT packet for OEM clones.' },
  { id: 'lovense', label: 'Lovense ASCII (Vibrate:x;)', hint: 'Standard Lovense Remote command format (0..20).' },
  { id: 'wevibe', label: 'We-Vibe / Satisfyer 8B', hint: '8-byte dual-motor command frame (0..15).' },
  { id: 'uart', label: 'BLE UART (V:xx;)', hint: 'Nordic UART text format for Svakom/Magic Motion/ESP32.' },
  { id: 'pwm-2byte', label: 'Generic PWM 2B (01 xx)', hint: 'Universal 2-byte intensity command (0x01, 0..255).' },
  { id: 'raw-1byte', label: 'Raw 1-Byte (00..FF)', hint: 'Single raw speed byte for simple vibrators.' },
];

export async function probeToyWriteFormats(
  onProgress?: (label: string, hex: string, status: 'sent' | 'error', detail?: string) => void
): Promise<{ succeeded: number; failed: number }> {
  const ch = toyBleSession.writableChar;
  if (!ch || !toyBleSession.device?.gatt?.connected) {
    toyBleSession.lastWriteError =
      'No live BLE GATT characteristic connected. Pair directly via Bluetooth first (browser cannot broadcast to LoveSpouse advert-only toys).';
    emitTelemetrySnapshot();
    throw new Error(toyBleSession.lastWriteError);
  }

  const formatsToTest: Exclude<ToyCommandFormat, 'auto'>[] = [
    'lovespouse-adv',
    'pwm-2byte',
    'raw-1byte',
    'lovespouse-gatt',
    'uart',
    'lovense',
    'wevibe',
  ];

  let succeeded = 0;
  let failed = 0;
  for (const fmt of formatsToTest) {
    const startBytes = buildCommandBytes(70, toyBleSession.protocol, fmt);
    const hex = bytesToHex(startBytes);
    try {
      await writeBytesToToyChar(ch, startBytes);
      toyBleSession.lastCommandAt = Date.now();
      toyBleSession.lastCommandBytesHex = hex;
      toyBleSession.lastWriteError = null;
      succeeded += 1;
      onProgress?.(fmt, hex, 'sent');
      emitTelemetrySnapshot();
      await new Promise((r) => window.setTimeout(r, 420));
      const stopBytes = buildCommandBytes(0, toyBleSession.protocol, fmt);
      await writeBytesToToyChar(ch, stopBytes).catch(() => {});
      await new Promise((r) => window.setTimeout(r, 120));
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message : 'Write rejected by toy';
      toyBleSession.lastWriteError = `${fmt}: ${msg}`;
      onProgress?.(fmt, hex, 'error', msg);
      emitTelemetrySnapshot();
    }
  }
  return { succeeded, failed };
}

export function dispatchToyPulse(
  intensity0to100: number,
  frequencyHz: number,
  protocolOverride?: ToyProtocol,
  forceSend = false
): number {
  const clamped = Math.max(0, Math.min(100, Math.round(intensity0to100)));
  const now = performance.now();
  const isStop = clamped === 0;

  // Throttle BLE writes to protect generic Android-app toy chips
  if (!forceSend && !isStop && now - toyBleSession.lastWriteMs < 85) {
    return toyBleSession.lastSentLevel >= 0 ? toyBleSession.lastSentLevel : clamped;
  }
  if (!forceSend && Math.abs(clamped - toyBleSession.lastSentLevel) < 2 && !(isStop && toyBleSession.lastSentLevel !== 0)) {
    return clamped;
  }
  if (toyBleSession.isWriting && !isStop) {
    return clamped;
  }

  toyBleSession.lastWriteMs = now;
  toyBleSession.lastSentLevel = clamped;
  const protocol = protocolOverride || toyBleSession.protocol || 'generic-ble';
  const bytes = buildCommandBytes(clamped, protocol, toyBleSession.commandFormat);
  const hex = bytesToHex(bytes);
  const speed = intensityToLoveSpouseSpeed(clamped);

  if (toyBleSession.linkTransport === 'ble-advertise' && hasNativeAndroidBleAdvertiser()) {
    const bridge = getNativeAndroidBleBridge();
    try {
      const ok = isStop
        ? (() => {
            bridge?.stopBleAdvertise?.();
            return true;
          })()
        : Boolean(bridge?.broadcastLoveSpouse?.(speed, 0));
      toyBleSession.lastCommandAt = Date.now();
      toyBleSession.lastCommandBytesHex = bytesToHex(buildLoveSpouseManufacturerFrame(clamped));
      toyBleSession.lastWriteError = ok
        ? null
        : 'Android BLE advertiser refused broadcast (check Bluetooth is ON and Nearby Devices / Advertise permission is granted).';
      if (forceSend || !ok) emitTelemetrySnapshot();
    } catch (err) {
      toyBleSession.lastWriteError =
        err instanceof Error ? err.message : 'Native Android BLE broadcast failed.';
      emitTelemetrySnapshot();
    }
  } else if (hasActiveBroadcasterWs() && broadcasterWs) {
    const frameBytes = buildLoveSpouseManufacturerFrame(clamped);
    const frameHex = bytesToHex(frameBytes);
    try {
      broadcasterWs.send(
        JSON.stringify({
          type: 'lovespouse',
          channel: 0,
          speed,
          intensity: clamped,
          companyId: 0xfff0,
          hex: frameHex.replace(/\s+/g, ''),
        })
      );
      toyBleSession.lastCommandAt = Date.now();
      toyBleSession.lastCommandBytesHex = frameHex;
      toyBleSession.lastWriteError = null;
      if (forceSend) emitTelemetrySnapshot();
    } catch (err) {
      toyBleSession.lastWriteError =
        err instanceof Error ? err.message : 'Failed to send frame to WebSocket broadcaster bridge.';
      emitTelemetrySnapshot();
    }
  } else if (toyBleSession.writableChar && toyBleSession.device?.gatt?.connected) {
    const writeStart = performance.now();
    toyBleSession.isWriting = true;
    void writeBytesToToyChar(toyBleSession.writableChar, bytes)
      .then(() => {
        const elapsed = Math.max(1, Math.round(performance.now() - writeStart));
        const prev = toyBleSession.lastLatencyMs;
        toyBleSession.lastLatencyMs = prev === null ? elapsed : Math.round(prev * 0.65 + elapsed * 0.35);
        toyBleSession.lastCommandAt = Date.now();
        toyBleSession.lastCommandBytesHex = hex;
        toyBleSession.lastWriteError = null;
        if (forceSend) emitTelemetrySnapshot();
      })
      .catch((err) => {
        toyBleSession.lastWriteError =
          err instanceof Error ? err.message : 'Bluetooth GATT write failed on toy characteristic';
        emitTelemetrySnapshot();
      })
      .finally(() => {
        toyBleSession.isWriting = false;
      });
  } else if (forceSend && !isStop) {
    toyBleSession.lastCommandBytesHex = hex;
    toyBleSession.lastWriteError =
      toyBleSession.linkTransport === 'equipment-relay'
        ? 'No direct BLE radio link: LoveSpouse broadcast toys need the Native Android app, an ESP32/LS-Buttplug WebSocket bridge, or the Love Spouse app.'
        : 'No live BLE GATT or broadcaster bridge link — connect your toy or WS bridge before testing.';
    emitTelemetrySnapshot();
  }

  if (toyRelaySender) {
    try {
      toyRelaySender(clamped, Math.round(frequencyHz), protocol);
    } catch {
      // Ignore transient relay errors
    }
  }

  return clamped;
}

export function emergencyStopToy(protocolOverride?: ToyProtocol): void {
  dispatchToyPulse(0, 48, protocolOverride, true);
}

export function disconnectBluetoothToy(): void {
  try {
    getNativeAndroidBleBridge()?.stopBleAdvertise?.();
  } catch {
    // Ignore native stop errors
  }
  disconnectToyBroadcasterWs();
  try {
    if (toyBleSession.writableChar) {
      const stopBytes = buildCommandBytes(0, toyBleSession.protocol, toyBleSession.commandFormat);
      void writeBytesToToyChar(toyBleSession.writableChar, stopBytes).catch(() => {});
    }
    if (toyBleSession.device?.gatt?.connected) {
      toyBleSession.device.gatt.disconnect();
    }
  } catch {
    // Ignore disconnect errors
  }
  toyBleSession.device = null;
  toyBleSession.writableChar = null;
  toyBleSession.allWritableChars = [];
  toyBleSession.batteryChar = null;
  toyBleSession.serviceUuid = '';
  toyBleSession.characteristicUuid = '';
  toyBleSession.lastSentLevel = -1;
  toyBleSession.lastBatteryLevel = null;
  toyBleSession.lastRssiDbm = null;
  toyBleSession.lastLatencyMs = null;
  toyBleSession.lastCommandAt = null;
  toyBleSession.lastCommandBytesHex = null;
  toyBleSession.lastWriteError = null;
  toyBleSession.linkTransport = 'offline';
  emitTelemetrySnapshot();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ACTIVE_TOY_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }
}
