import type { RegisteredToyRecord, ToyConnectionState, ToyProtocol } from '../types.ts';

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

interface BleDeviceLike {
  id?: string;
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

interface ToyBleSession {
  device: BleDeviceLike | null;
  writableChar: BleCharacteristicLike | null;
  serviceUuid: string;
  characteristicUuid: string;
  protocol: ToyProtocol;
  lastWriteMs: number;
  lastSentLevel: number;
  isWriting: boolean;
}

const toyBleSession: ToyBleSession = {
  device: null,
  writableChar: null,
  serviceUuid: '',
  characteristicUuid: '',
  protocol: 'generic-ble',
  lastWriteMs: 0,
  lastSentLevel: -1,
  isWriting: false,
};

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
  let serviceUuid = '';
  let characteristicUuid = '';
  let resolvedProtocol: ToyProtocol =
    protocolHint === 'generic-ble'
      ? detectProtocolFromDevice(device.name || '', '')
      : protocolHint;
  let writableChar: BleCharacteristicLike | null = null;

  if (device.gatt) {
    const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
    try {
      const battSvc = await server.getPrimaryService('battery_service');
      const battChar = await battSvc.getCharacteristic('battery_level');
      const val = await battChar.readValue();
      batteryLevel = val.getUint8(0);
    } catch {
      batteryLevel = null;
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
  toyBleSession.serviceUuid = serviceUuid;
  toyBleSession.characteristicUuid = characteristicUuid;
  toyBleSession.protocol = resolvedProtocol;
  toyBleSession.lastSentLevel = -1;

  if (typeof device.addEventListener === 'function') {
    device.addEventListener('gattserverdisconnected', () => {
      if (toyBleSession.device === device) {
        toyBleSession.writableChar = null;
        toyBleSession.lastSentLevel = -1;
      }
    });
  }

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
    statusNote: writableChar
      ? `Native BLE Ready${cleanCode ? ` · Code #${cleanCode}` : ''} · ${finalPreset.label}`
      : `BLE Paired${cleanCode ? ` · Code #${cleanCode}` : ''} · Use Remote Relay if toy uses custom app lock`,
    onlineRegistered: false,
    currentOutput: 0,
  };
  saveActiveToyState(state);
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
    const server = match.gatt.connected ? match.gatt : await match.gatt.connect();
    const detected = detectProtocolFromDevice(match.name || '', '');
    const discovered = await discoverWritableToyChar(server, detected);
    if (!discovered.char) return null;

    toyBleSession.device = match;
    toyBleSession.writableChar = discovered.char;
    toyBleSession.serviceUuid = discovered.serviceUuid;
    toyBleSession.characteristicUuid = discovered.characteristicUuid;
    toyBleSession.protocol = discovered.detectedProtocol;
    const preset = getToyPresetById(discovered.detectedProtocol);
    return {
      connected: true,
      activeToyId: generateToyDocId(match.name || preset.brandFamily),
      name: (match.name || preset.brandFamily).slice(0, 48),
      brand: preset.brandFamily,
      protocol: discovered.detectedProtocol,
      serviceUuid: discovered.serviceUuid.slice(0, 64),
      characteristicUuid: discovered.characteristicUuid.slice(0, 64),
      companionApp: preset.companionApp,
      batteryLevel: null,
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
  toyBleSession.protocol = options.protocol;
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
    statusNote: cleanCode
      ? `Equipment Code #${cleanCode} Bound · ${preset.label}`
      : `Relay Active · ${preset.label}`,
    onlineRegistered: Boolean(options.onlineRegistered),
    currentOutput: 0,
  };
  saveActiveToyState(state);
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
    toyBleSession.isWriting = true;
    void writeBytesToToyChar(toyBleSession.writableChar, bytes)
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
  toyBleSession.serviceUuid = '';
  toyBleSession.characteristicUuid = '';
  toyBleSession.lastSentLevel = -1;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ACTIVE_TOY_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }
}
