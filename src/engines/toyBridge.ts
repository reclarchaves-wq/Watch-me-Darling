import type {
  RegisteredToyRecord,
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
}

interface ToyBleSession {
  device: BleDeviceLike | null;
  writableChar: BleCharacteristicLike | null;
  batteryChar: BleCharacteristicLike | null;
  serviceUuid: string;
  characteristicUuid: string;
  protocol: ToyProtocol;
  lastWriteMs: number;
  lastSentLevel: number;
  isWriting: boolean;
  lastBatteryLevel: number | null;
  lastRssiDbm: number | null;
  lastLatencyMs: number | null;
  linkTransport: ToyLinkTransport;
}

const toyBleSession: ToyBleSession = {
  device: null,
  writableChar: null,
  batteryChar: null,
  serviceUuid: '',
  characteristicUuid: '',
  protocol: 'generic-ble',
  lastWriteMs: 0,
  lastSentLevel: -1,
  isWriting: false,
  lastBatteryLevel: null,
  lastRssiDbm: null,
  lastLatencyMs: null,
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

function emitTelemetrySnapshot(): void {
  const gattConnected = Boolean(toyBleSession.device?.gatt?.connected);
  const transport: ToyLinkTransport = gattConnected
    ? 'ble-gatt'
    : toyBleSession.linkTransport;
  const connected = gattConnected || transport === 'equipment-relay' || transport === 'remote-relay';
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
    return {
      connected: true,
      activeToyId: parsed.activeToyId || null,
      name: parsed.name,
      brand: parsed.brand || 'Generic App Toy',
      protocol: parsed.protocol || 'lovespouse',
      serviceUuid: parsed.serviceUuid || '',
      characteristicUuid: parsed.characteristicUuid || '',
      companionApp: parsed.companionApp || 'Generic Android App',
      equipmentCode:
        typeof parsed.equipmentCode === 'string' && parsed.equipmentCode
          ? normalizeEquipmentCode(parsed.equipmentCode)
          : undefined,
      batteryLevel: typeof parsed.batteryLevel === 'number' ? parsed.batteryLevel : null,
      signalRssiDbm: null,
      linkLatencyMs: null,
      signalQuality: parsed.equipmentCode ? 'relay' : 'offline',
      linkTransport: parsed.equipmentCode ? 'equipment-relay' : 'remote-relay',
      telemetryUpdatedAt: null,
      statusNote: parsed.statusNote || 'Saved toy ready (reconnect BLE if powered off)',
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
  serviceUuid: string;
  characteristicUuid: string;
  detectedProtocol: ToyProtocol;
}> {
  const preset = getToyPresetById(preferredProtocol);

  // 1. Try known service + characteristic pairs from selected protocol first
  for (const svcUuid of preset.serviceUuids) {
    try {
      const svc = await server.getPrimaryService(svcUuid);
      for (const charUuid of preset.characteristicUuids) {
        try {
          const ch = await svc.getCharacteristic(charUuid);
          if (ch.properties?.writeWithoutResponse || ch.properties?.write || !ch.properties) {
            return {
              char: ch,
              serviceUuid: svcUuid,
              characteristicUuid: charUuid,
              detectedProtocol: preferredProtocol,
            };
          }
        } catch {
          // Try next characteristic
        }
      }
      if (typeof svc.getCharacteristics === 'function') {
        const allChars = await svc.getCharacteristics();
        const writable = allChars.find(
          (c) => c.properties?.writeWithoutResponse || c.properties?.write
        );
        if (writable) {
          return {
            char: writable,
            serviceUuid: svcUuid,
            characteristicUuid: writable.uuid,
            detectedProtocol: preferredProtocol,
          };
        }
      }
    } catch {
      // Service not present on this device
    }
  }

  // 2. Fallback: enumerate all primary services to support unknown generic Android-app toys
  if (typeof server.getPrimaryServices === 'function') {
    try {
      const services = await server.getPrimaryServices();
      for (const svc of services) {
        const lowerSvc = (svc.uuid || '').toLowerCase();
        // Skip standard read-only services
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
          const writable = chars.find(
            (c) => c.properties?.writeWithoutResponse || c.properties?.write
          );
          if (writable) {
            return {
              char: writable,
              serviceUuid: svc.uuid,
              characteristicUuid: writable.uuid,
              detectedProtocol: detectProtocolFromDevice('', svc.uuid),
            };
          }
        } catch {
          // Skip restricted service
        }
      }
    } catch {
      // Ignore enumeration errors
    }
  }

  return {
    char: null,
    serviceUuid: '',
    characteristicUuid: '',
    detectedProtocol: preferredProtocol,
  };
}

function buildCommandBytes(intensity0to100: number, protocol: ToyProtocol): Uint8Array {
  const clamped = Math.max(0, Math.min(100, Math.round(intensity0to100)));

  switch (protocol) {
    case 'lovense': {
      // Lovense ASCII GATT command: Vibrate:0..20;
      const lvl20 = clamped === 0 ? 0 : Math.max(1, Math.round((clamped / 100) * 20));
      return new TextEncoder().encode(`Vibrate:${lvl20};`);
    }

    case 'wevibe': {
      // We-Vibe / Satisfyer 8-byte motor frame (0..15)
      const lvl15 = clamped === 0 ? 0 : Math.max(1, Math.round((clamped / 100) * 15));
      return new Uint8Array([0x0f, 0x03, 0x00, lvl15, 0x00, 0x03, 0x00, 0x00]);
    }

    case 'lovespouse': {
      // LoveSpouse & generic 0xFFF0 / 0xFFE0 OEM toy packet:
      // Maps 0 -> stop (0x00), 1..33 -> speed 1, 34..66 -> speed 2, 67..100 -> speed 3,
      // while including proportional byte (0..255) for PWM-capable clones.
      const pwm = Math.round((clamped / 100) * 255);
      const speedStep = clamped === 0 ? 0 : clamped < 34 ? 1 : clamped < 67 ? 2 : 3;
      const checksum = (0x55 + 0x03 + 0x03 + speedStep + pwm) & 0xff;
      return new Uint8Array([0x55, 0x03, 0x03, speedStep, pwm, checksum]);
    }

    case 'uart-generic': {
      return new TextEncoder().encode(`V:${clamped};`);
    }

    case 'generic-ble':
    case 'remote-relay':
    default: {
      // Clean universal single-byte PWM level (0..255) accepted by generic BLE motors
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
  if (ch.properties?.writeWithoutResponse !== false) {
    try {
      await ch.writeValueWithoutResponse(payload);
      return;
    } catch {
      // Fallback to writeValue if device rejects writeWithoutResponse
    }
  }
  if (typeof ch.writeValue === 'function') {
    await ch.writeValue(payload);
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
    serviceUuid = discovered.serviceUuid;
    characteristicUuid = discovered.characteristicUuid;
    resolvedProtocol =
      protocolHint === 'generic-ble'
        ? detectProtocolFromDevice(device.name || '', serviceUuid)
        : discovered.detectedProtocol;
  }

  toyBleSession.device = device;
  toyBleSession.writableChar = writableChar;
  toyBleSession.batteryChar = batteryChar;
  toyBleSession.serviceUuid = serviceUuid;
  toyBleSession.characteristicUuid = characteristicUuid;
  toyBleSession.protocol = resolvedProtocol;
  toyBleSession.lastSentLevel = -1;
  toyBleSession.lastBatteryLevel = batteryLevel;
  toyBleSession.lastRssiDbm = null;
  toyBleSession.lastLatencyMs = linkLatencyMs;
  toyBleSession.linkTransport = 'ble-gatt';

  if (typeof device.addEventListener === 'function') {
    device.addEventListener('gattserverdisconnected', () => {
      if (toyBleSession.device === device) {
        toyBleSession.writableChar = null;
        toyBleSession.batteryChar = null;
        toyBleSession.lastSentLevel = -1;
        toyBleSession.lastRssiDbm = null;
        toyBleSession.lastLatencyMs = null;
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
    activeToyId: generateToyDocId(cleanCode ? `ls-${cleanCode}` : resolvedName),
    name: resolvedName,
    brand: finalPreset.brandFamily,
    protocol: resolvedProtocol,
    serviceUuid: serviceUuid.slice(0, 64),
    characteristicUuid: characteristicUuid.slice(0, 64),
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
    statusNote: writableChar
      ? `Native BLE Ready${cleanCode ? ` · Code #${cleanCode}` : ''} · ${finalPreset.label}`
      : `BLE Paired${cleanCode ? ` · Code #${cleanCode}` : ''} · Use Remote Relay if toy uses custom app lock`,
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
    toyBleSession.batteryChar = batteryChar;
    toyBleSession.serviceUuid = discovered.serviceUuid;
    toyBleSession.characteristicUuid = discovered.characteristicUuid;
    toyBleSession.protocol = discovered.detectedProtocol;
    toyBleSession.lastBatteryLevel = batteryLevel;
    toyBleSession.lastRssiDbm = null;
    toyBleSession.lastLatencyMs = linkLatencyMs;
    toyBleSession.linkTransport = 'ble-gatt';
    attachAdvertisementWatcher(match);

    const preset = getToyPresetById(discovered.detectedProtocol);
    emitTelemetrySnapshot();
    return {
      connected: true,
      activeToyId: generateToyDocId(match.name || preset.brandFamily),
      name: (match.name || preset.brandFamily).slice(0, 48),
      brand: preset.brandFamily,
      protocol: discovered.detectedProtocol,
      serviceUuid: discovered.serviceUuid.slice(0, 64),
      characteristicUuid: discovered.characteristicUuid.slice(0, 64),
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
      statusNote: `Auto-reconnected · ${preset.label}`,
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
  const state: ToyConnectionState = {
    connected: true,
    activeToyId: options.id || generateToyDocId(cleanCode ? `ls-${cleanCode}` : cleanName),
    name: cleanName,
    brand: options.brand.trim().slice(0, 40) || preset.brandFamily,
    protocol: options.protocol,
    serviceUuid: '',
    characteristicUuid: '',
    companionApp: (options.companionApp || preset.companionApp).slice(0, 48),
    equipmentCode: cleanCode || undefined,
    batteryLevel: null,
    signalRssiDbm: null,
    linkLatencyMs: null,
    signalQuality: 'relay',
    linkTransport: transport,
    telemetryUpdatedAt: Date.now(),
    statusNote: cleanCode
      ? `Equipment Code #${cleanCode} Bound · ${preset.label}`
      : `Relay Active · ${preset.label}`,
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

export async function connectLoveSpouseByEquipmentCode(options: {
  equipmentCode: string;
  attemptBle?: boolean;
}): Promise<{ state: ToyConnectionState; viaBle: boolean }> {
  const cleanCode = normalizeEquipmentCode(options.equipmentCode);
  if (cleanCode.length < 3) {
    throw new Error('Enter a valid Love Spouse equipment code number (e.g. 7711, 9857, or your box code).');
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

  if (toyBleSession.writableChar) {
    const bytes = buildCommandBytes(clamped, protocol);
    const writeStart = performance.now();
    toyBleSession.isWriting = true;
    void writeBytesToToyChar(toyBleSession.writableChar, bytes)
      .then(() => {
        const elapsed = Math.max(1, Math.round(performance.now() - writeStart));
        const prev = toyBleSession.lastLatencyMs;
        toyBleSession.lastLatencyMs = prev === null ? elapsed : Math.round(prev * 0.65 + elapsed * 0.35);
      })
      .catch(() => {
        // Ignore transient GATT busy errors
      })
      .finally(() => {
        toyBleSession.isWriting = false;
      });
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
    if (toyBleSession.writableChar) {
      const stopBytes = buildCommandBytes(0, toyBleSession.protocol);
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
  toyBleSession.batteryChar = null;
  toyBleSession.serviceUuid = '';
  toyBleSession.characteristicUuid = '';
  toyBleSession.lastSentLevel = -1;
  toyBleSession.lastBatteryLevel = null;
  toyBleSession.lastRssiDbm = null;
  toyBleSession.lastLatencyMs = null;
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
