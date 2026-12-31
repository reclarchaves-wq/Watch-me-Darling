import {
  Bluetooth,
  Check,
  Cloud,
  CloudOff,
  Download,
  Radio,
  ShieldCheck,
  Square,
  Trash2,
  Vibrate,
  Waves,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  connectLoveSpouseByEquipmentCode,
  connectLoveSpouseNativeAndroid,
  connectToyBroadcasterWs,
  createLoveSpouseCodeToyState,
  createRemoteRelayToyState,
  disconnectBluetoothToy,
  disconnectToyBroadcasterWs,
  emergencyStopToy,
  generateToyDocId,
  getBroadcasterWsUrl,
  getToyPresetById,
  hasActiveBroadcasterWs,
  hasNativeAndroidBleAdvertiser,
  isToyWebBluetoothSupported,
  LOVESPOUSE_EQUIPMENT_CODE_PRESETS,
  normalizeEquipmentCode,
  probeToyWriteFormats,
  scanAndConnectBluetoothToy,
  selectToyWritableCharacteristic,
  setToyCommandFormat,
  TOY_COMMAND_FORMAT_OPTIONS,
  TOY_PROTOCOL_PRESETS,
} from '../engines/toyBridge.ts';
import type {
  RegisteredToyRecord,
  ToyCommandFormat,
  ToyConnectionState,
  ToyProtocol,
} from '../types.ts';
import { ToyTelemetryMeter } from './ToyTelemetryMeter.tsx';

interface ToyBridgeModalProps {
  open: boolean;
  onClose: () => void;
  toy: ToyConnectionState;
  onUpdateToy: (next: ToyConnectionState) => void;
  toyEnabled: boolean;
  onToggleToyEnabled: (val: boolean) => void;
  toyIntensityScale: number;
  onChangeToyIntensity: (val: number) => void;
  toyAutoSyncVideo: boolean;
  onToggleToyAutoSyncVideo: (val: boolean) => void;
  toySyncAiChats: boolean;
  onToggleToySyncAiChats: (val: boolean) => void;
  toySyncSolo: boolean;
  onToggleToySyncSolo: (val: boolean) => void;
  toyAllowPartnerRemote: boolean;
  onToggleToyAllowPartnerRemote: (val: boolean) => void;
  registeredToys: RegisteredToyRecord[];
  onlineSyncAvailable: boolean;
  onRegisterToy: (
    toy: Omit<RegisteredToyRecord, 'uid' | 'createdAt' | 'updatedAt' | 'onlineSynced'>
  ) => Promise<void>;
  onUpdateRegisteredToy: (
    toyId: string,
    patch: Partial<
      Pick<RegisteredToyRecord, 'intensityCap' | 'autoSyncVideo' | 'remotePartnerAllowed'>
    >
  ) => Promise<void>;
  onDeleteRegisteredToy: (toyId: string) => Promise<void>;
  onTestToyPulse: (intensity?: number) => void;
  onOpenAccount: () => void;
  onToyConnectedGoToVideo: (next: ToyConnectionState) => void;
  onNavigateMode: (mode: 'video' | 'chats' | 'solo' | 'control') => void;
  onRefreshToyTelemetry?: () => void;
  refreshingToyTelemetry?: boolean;
}

export function ToyBridgeModal({
  open,
  onClose,
  toy,
  onUpdateToy,
  toyEnabled,
  onToggleToyEnabled,
  toyIntensityScale,
  onChangeToyIntensity,
  toyAutoSyncVideo,
  onToggleToyAutoSyncVideo,
  toySyncAiChats,
  onToggleToySyncAiChats,
  toySyncSolo,
  onToggleToySyncSolo,
  toyAllowPartnerRemote,
  onToggleToyAllowPartnerRemote,
  registeredToys,
  onlineSyncAvailable,
  onRegisterToy,
  onUpdateRegisteredToy,
  onDeleteRegisteredToy,
  onTestToyPulse,
  onOpenAccount,
  onToyConnectedGoToVideo,
  onNavigateMode,
  onRefreshToyTelemetry,
  refreshingToyTelemetry = false,
}: ToyBridgeModalProps) {
  const [activeTab, setActiveTab] = useState<'connect' | 'registry' | 'protocols'>('connect');
  const [selectedProtocol, setSelectedProtocol] = useState<ToyProtocol>('lovespouse');
  const [toyName, setToyName] = useState('LoveSpouse Classic');
  const [probing, setProbing] = useState(false);
  const [probeLog, setProbeLog] = useState<string | null>(null);
  const [toyBrand, setToyBrand] = useState('LoveSpouse');
  const [companionApp, setCompanionApp] = useState('Love Spouse App');
  const [equipmentCode, setEquipmentCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bridgeWsUrl, setBridgeWsUrl] = useState(() => getBroadcasterWsUrl() || 'ws://192.168.1.50:81');
  const [connectingBridge, setConnectingBridge] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (toy.connected) {
      setSelectedProtocol(toy.protocol);
      setToyName(toy.name);
      setToyBrand(toy.brand);
      setCompanionApp(toy.companionApp);
      setEquipmentCode(toy.equipmentCode || '');
    }
    const existingWs = getBroadcasterWsUrl();
    if (existingWs) setBridgeWsUrl(existingWs);
  }, [open, toy.connected, toy.protocol, toy.name, toy.brand, toy.companionApp, toy.equipmentCode]);

  if (!open) return null;

  const bleSupported = isToyWebBluetoothSupported();
  const nativeAdvSupported = hasNativeAndroidBleAdvertiser();
  const wsBridgeActive = hasActiveBroadcasterWs() && toy.linkTransport === 'ws-bridge';

  const applyPresetFields = (protocol: ToyProtocol) => {
    const preset = getToyPresetById(protocol);
    setSelectedProtocol(protocol);
    setToyBrand(preset.brandFamily);
    setCompanionApp(preset.companionApp);
    setToyName(
      protocol === 'lovespouse'
        ? 'LoveSpouse Classic'
        : protocol === 'lovense'
        ? 'Lovense Lush / Hush'
        : protocol === 'wevibe'
        ? 'We-Vibe / Satisfyer'
        : protocol === 'uart-generic'
        ? 'Magic Motion / Svakom'
        : protocol === 'remote-relay'
        ? 'Remote Partner Toy'
        : 'Generic App Vibrator'
    );
  };

  const handleScanBle = async (protocolHint: ToyProtocol, useNameFilters: boolean) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setScanning(true);
    try {
      const next = await scanAndConnectBluetoothToy({
        protocolHint,
        useNameFilters,
        equipmentCode: equipmentCode || undefined,
      });
      setSelectedProtocol(next.protocol);
      setToyName(next.name);
      setToyBrand(next.brand);
      setCompanionApp(next.companionApp);
      if (next.equipmentCode) setEquipmentCode(next.equipmentCode);
      if (next.gattReady) {
        onToyConnectedGoToVideo(next);
      } else {
        onUpdateToy(next);
        setErrorMessage(
          next.lastWriteError ||
            'Paired over Bluetooth, but no writable GATT characteristic was found. If this is a LoveSpouse broadcast-only toy, browser Web Bluetooth cannot drive it directly.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bluetooth scan cancelled or unavailable.';
      setErrorMessage(msg);
    } finally {
      setScanning(false);
    }
  };

  const handleConnectByEquipmentCode = async (attemptBle: boolean) => {
    setErrorMessage(null);
    setStatusMessage(null);
    const cleaned = normalizeEquipmentCode(equipmentCode);
    if (cleaned.length < 3) {
      setErrorMessage('Enter a Love Spouse equipment code number (at least 3 characters, e.g. 7711 or 9857).');
      return;
    }
    setEquipmentCode(cleaned);
    setScanning(true);
    try {
      if (attemptBle) {
        const { state, viaBle } = await connectLoveSpouseByEquipmentCode({
          equipmentCode: cleaned,
          attemptBle: true,
        });
        setSelectedProtocol('lovespouse');
        setToyName(state.name);
        setToyBrand(state.brand);
        setCompanionApp(state.companionApp);
        if (viaBle && state.gattReady) {
          onToyConnectedGoToVideo(state);
        } else {
          onUpdateToy(state);
          setErrorMessage(
            viaBle
              ? 'Bluetooth paired, but this toy has NO writable GATT channel. Standard LoveSpouse toys listen to raw BLE advertisements (6DB643CE97FE427C) which web browsers cannot broadcast—use an ESP32/LS-Buttplug bridge or the Love Spouse app.'
              : `Saved code #${cleaned} for relay only (no live Bluetooth link established). Note: browser Web Bluetooth cannot broadcast raw LoveSpouse advertisement frames directly to physical hardware.`
          );
        }
      } else {
        const state = createLoveSpouseCodeToyState({
          equipmentCode: cleaned,
          name: toyName && !/classic/i.test(toyName) ? toyName : `LoveSpouse #${cleaned}`,
        });
        setSelectedProtocol('lovespouse');
        setToyName(state.name);
        setToyBrand(state.brand);
        setCompanionApp(state.companionApp);
        onUpdateToy(state);
        setErrorMessage(
          `Saved code #${cleaned} in Relay-Only mode (no direct Bluetooth link). Physical LoveSpouse toys require either a GATT-compatible bridge or the Love Spouse app to react.`
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not bind Love Spouse equipment code.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleActivateNativeAdvertiser = () => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const next = connectLoveSpouseNativeAndroid({
        equipmentCode: equipmentCode || undefined,
      });
      setSelectedProtocol('lovespouse');
      setToyName(next.name);
      setToyBrand(next.brand);
      setCompanionApp(next.companionApp);
      setStatusMessage('Native Android BLE Broadcaster activated. Tap Test to vibrate your LoveSpouse toy.');
      onToyConnectedGoToVideo(next);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Native Android BLE Broadcaster unavailable.'
      );
    }
  };

  const handleConnectWsBridge = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setConnectingBridge(true);
    try {
      const next = await connectToyBroadcasterWs(bridgeWsUrl, equipmentCode || undefined);
      setSelectedProtocol('lovespouse');
      setToyName(next.name);
      setToyBrand(next.brand);
      setCompanionApp(next.companionApp);
      setStatusMessage(`Connected to local broadcaster bridge (${bridgeWsUrl.trim()}).`);
      onToyConnectedGoToVideo(next);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not connect to WebSocket broadcaster bridge.'
      );
    } finally {
      setConnectingBridge(false);
    }
  };

  const handleDisconnectWsBridge = () => {
    disconnectToyBroadcasterWs();
    setStatusMessage('Local WebSocket broadcaster disconnected.');
    onUpdateToy({
      ...toy,
      connected: false,
      gattReady: false,
      linkTransport: 'offline',
      signalQuality: 'offline',
      statusNote: 'Broadcaster bridge disconnected',
      currentOutput: 0,
    });
  };

  const handleActivateRelay = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const next = createRemoteRelayToyState({
      name: toyName,
      brand: toyBrand,
      protocol: selectedProtocol,
      companionApp,
      equipmentCode: equipmentCode || undefined,
      onlineRegistered: false,
    });
    onToyConnectedGoToVideo(next);
  };

  const handleRegisterCurrentOnline = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const cleanCode = normalizeEquipmentCode(equipmentCode);
      const id =
        toy.activeToyId ||
        (cleanCode ? `ls-code-${cleanCode.toLowerCase()}` : generateToyDocId(toyName));
      await onRegisterToy({
        id,
        name: (toyName || toy.name || 'Bluetooth Toy').trim().slice(0, 48),
        brand: (toyBrand || toy.brand || 'Generic App Toy').trim().slice(0, 40),
        protocol: selectedProtocol,
        serviceUuid: toy.serviceUuid || '',
        characteristicUuid: toy.characteristicUuid || '',
        companionApp: (companionApp || toy.companionApp || '').trim().slice(0, 48),
        equipmentCode: cleanCode || undefined,
        intensityCap: Math.max(1, Math.min(100, Math.round(toyIntensityScale || 85))),
        autoSyncVideo: toyAutoSyncVideo,
        remotePartnerAllowed: toyAllowPartnerRemote,
      });
      onUpdateToy({
        ...toy,
        connected: true,
        activeToyId: id,
        name: (toyName || toy.name).trim().slice(0, 48),
        brand: (toyBrand || toy.brand).trim().slice(0, 40),
        protocol: selectedProtocol,
        companionApp: (companionApp || toy.companionApp).trim().slice(0, 48),
        equipmentCode: cleanCode || undefined,
        onlineRegistered: onlineSyncAvailable,
        statusNote: onlineSyncAvailable
          ? `Registered online${cleanCode ? ` · Code #${cleanCode}` : ''} & ready for all modes`
          : 'Saved on this device (sign in to sync online)',
      });
      setStatusMessage(
        onlineSyncAvailable
          ? `Registered "${toyName.trim() || toy.name}"${cleanCode ? ` (#${cleanCode})` : ''} online in your account.`
          : 'Saved locally on this device. Sign in to register online across devices.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to register toy right now.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = () => {
    disconnectBluetoothToy();
    onUpdateToy({
      connected: false,
      activeToyId: null,
      name: 'Bluetooth Toy',
      brand: 'LoveSpouse / Generic',
      protocol: 'lovespouse',
      serviceUuid: '',
      characteristicUuid: '',
      companionApp: 'Love Spouse App',
      batteryLevel: null,
      statusNote: 'Not paired — connect BLE or select a toy',
      onlineRegistered: false,
      currentOutput: 0,
    });
    setStatusMessage('Bluetooth toy disconnected and motor stopped.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bluetooth Toy Bridge & Online Registry"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#16141A] p-6 sm:rounded-3xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/20 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-[#E8C5A5]">
              18+ Free for All Users · Native Hardware Bridge
            </span>
            <h2 className="font-display mt-1 text-2xl font-medium text-[#F5F2EE]">
              Bluetooth Toys &amp; LoveSpouse Sync
            </h2>
            <p className="mt-1 text-xs text-[#A099A8]">
              Free for every user: connect LoveSpouse, Lovense, We-Vibe, Satisfyer, or generic Android-app toys via Bluetooth, register them online, and use them across Video Player, AI Chats, Solo Mode, and Partner Control.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Bluetooth toy bridge"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0D0C0F] text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Toy Status Bar & Telemetry Meter */}
        <div className="mt-4 space-y-2.5 rounded-2xl border border-[#E85D75]/25 bg-[#0D0C0F] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-semibold text-[#F5F2EE]">
                <Vibrate className={`h-4 w-4 ${toy.connected ? 'text-[#E85D75]' : 'text-[#8F8898]'}`} />
                <span className="truncate">{toy.connected ? toy.name : 'No toy connected yet'}</span>
                {toy.onlineRegistered && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#E8C5A5]/30 bg-[#E8C5A5]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#E8C5A5]">
                    <Cloud className="h-3 w-3" /> Registered
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-[11px] text-[#8F8898]">
                {toy.connected
                  ? `${toy.brand} · ${toy.statusNote}`
                  : 'Scan a nearby BLE toy or activate Remote Relay below.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono-tabular text-xs font-semibold text-[#E85D75]">
                {toyEnabled && toy.connected ? `${toy.currentOutput}%` : 'OFF'}
              </span>
              <button
                type="button"
                onClick={() => onTestToyPulse(Math.max(40, toyIntensityScale))}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#E85D75] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#d94d66] cursor-pointer"
              >
                <Waves className="h-3 w-3" /> Test
              </button>
              <button
                type="button"
                onClick={() => emergencyStopToy(toy.protocol)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#1B1721] px-2.5 py-1 text-[11px] font-semibold text-[#F5F2EE] hover:bg-[#2A2333] cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current text-[#F47286]" /> Stop
              </button>
            </div>
          </div>

          <ToyTelemetryMeter
            toy={toy}
            variant="bar"
            onRefresh={onRefreshToyTelemetry}
            refreshing={refreshingToyTelemetry}
          />

          {/* Packet Format & Characteristic Troubleshooting (for toys that pair but don't vibrate) */}
          {toy.connected && (
            <div className="space-y-2 rounded-xl border border-white/[0.07] bg-[#141118] px-3 py-2.5 text-[11px]">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor="toy-cmd-format" className="block text-[10px] text-[#A099A8]">
                    Command Packet Format
                  </label>
                  <select
                    id="toy-cmd-format"
                    value={toy.commandFormat || 'auto'}
                    onChange={(e) => {
                      const nextFmt = e.target.value as ToyCommandFormat;
                      setToyCommandFormat(nextFmt);
                      setProbeLog(`Format switched to ${nextFmt}. Tap Test to verify motor reaction.`);
                    }}
                    className="mt-1 h-8 w-full rounded-lg border border-white/10 bg-[#0D0C0F] px-2 text-[11px] text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                  >
                    {TOY_COMMAND_FORMAT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {toy.availableCharUuids && toy.availableCharUuids.length > 1 && (
                  <div>
                    <label htmlFor="toy-char-select" className="block text-[10px] text-[#A099A8]">
                      BLE Write Characteristic ({toy.availableCharUuids.length})
                    </label>
                    <select
                      id="toy-char-select"
                      value={toy.characteristicUuid}
                      onChange={(e) => {
                        selectToyWritableCharacteristic(e.target.value);
                        setProbeLog(`Switched write char to ${e.target.value.slice(0, 8)}…`);
                      }}
                      className="font-mono-tabular mt-1 h-8 w-full rounded-lg border border-white/10 bg-[#0D0C0F] px-2 text-[11px] text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                    >
                      {toy.availableCharUuids.map((uuid) => (
                        <option key={uuid} value={uuid}>
                          {uuid.slice(0, 8)}…{uuid.slice(-4)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={probing || !toy.gattReady}
                  onClick={() => {
                    setProbing(true);
                    setProbeLog('Probing all 7 command formats… feel which pulse triggers the motor.');
                    void probeToyWriteFormats((fmt, hex, status, detail) => {
                      setProbeLog(
                        status === 'sent'
                          ? `Sent ${fmt}: ${hex}`
                          : `Rejected ${fmt}: ${detail || 'error'}`
                      );
                    })
                      .then((res) => {
                        setProbeLog(
                          `Probe done: ${res.succeeded} sent, ${res.failed} rejected. Pick the matching format above.`
                        );
                      })
                      .catch((err) => {
                        setProbeLog(err instanceof Error ? err.message : 'Probe failed.');
                      })
                      .finally(() => setProbing(false));
                  }}
                  className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#E8C5A5]/40 bg-[#1B1721] px-2.5 py-1 text-[10px] font-semibold text-[#E8C5A5] hover:bg-[#26202F] disabled:opacity-45 cursor-pointer"
                >
                  <Waves className="h-3 w-3" />
                  <span>{probing ? 'Probing Formats…' : 'Probe All Formats'}</span>
                </button>
                {probeLog && (
                  <span className="font-mono-tabular text-[10px] text-[#A099A8] truncate max-w-full">
                    {probeLog}
                  </span>
                )}
              </div>

              {!toy.gattReady && (
                <p className="text-[10px] leading-relaxed text-[#E8C5A5]">
                  Why isn&apos;t the toy reacting? Most LoveSpouse toys only listen to raw BLE advertisement broadcasts (<span className="font-mono-tabular">6DB643CE97FE427C</span>), which web browsers cannot transmit directly. Use the <span className="font-semibold">LoveSpouse Broadcast Bridge</span> panel below (Native Android app or ESP32 / LS-Buttplug WebSocket bridge) or a direct GATT toy (Lovense, We-Vibe, Satisfyer, Svakom).
                </p>
              )}
            </div>
          )}
        </div>

        {/* Quick Jump to Toy-Enabled Features */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-[#8F8898]">Use toy in:</span>
          {(
            [
              { id: 'video', label: 'Video Player' },
              { id: 'chats', label: 'AI & Partner Chats' },
              { id: 'solo', label: 'Solo Mode' },
              { id: 'control', label: 'Partner Control' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onClose();
                onNavigateMode(item.id);
              }}
              className="min-h-[30px] rounded-lg border border-white/10 bg-[#0D0C0F] px-2.5 py-1 font-medium text-[#E8C5A5] hover:border-[#E85D75]/50 hover:text-[#F5F2EE] cursor-pointer whitespace-nowrap"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.06] bg-[#0D0C0F] p-1">
          {(
            [
              { id: 'connect', label: 'Connect & Register' },
              { id: 'registry', label: `Online Toys (${registeredToys.length})` },
              { id: 'protocols', label: 'Supported Brands' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                activeTab === tab.id
                  ? 'bg-[#25212C] text-[#F5F2EE]'
                  : 'text-[#8F8898] hover:text-[#F5F2EE]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Connect & Register Online */}
        {activeTab === 'connect' && (
          <div className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={scanning || !bleSupported}
                onClick={() => void handleScanBle('lovespouse', true)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#E85D75] px-4 py-3 text-xs font-semibold text-white hover:bg-[#d94d66] disabled:opacity-50 cursor-pointer"
              >
                <Bluetooth className="h-4 w-4" />
                <span>{scanning ? 'Scanning LoveSpouse...' : 'Pair LoveSpouse / LS Toy (BLE)'}</span>
              </button>

              <button
                type="button"
                disabled={scanning || !bleSupported}
                onClick={() => void handleScanBle('generic-ble', false)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#E8C5A5]/40 bg-[#1B1721] px-4 py-3 text-xs font-semibold text-[#F5F2EE] hover:bg-[#26202F] disabled:opacity-50 cursor-pointer"
              >
                <Radio className="h-4 w-4 text-[#E8C5A5]" />
                <span>{scanning ? 'Scanning All Toys...' : 'Scan Any Generic Bluetooth Toy'}</span>
              </button>
            </div>

            {/* Love Spouse Equipment Code Number Connect Card */}
            <div className="rounded-2xl border border-[#E85D75]/35 bg-[#1B141B] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#F5F2EE]">
                    Connect Love Spouse via Equipment Code Number
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#A099A8]">
                    Enter the binding code from your Love Spouse box or manual (no QR scanner required)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {LOVESPOUSE_EQUIPMENT_CODE_PRESETS.map((preset) => (
                    <button
                      key={preset.code}
                      type="button"
                      onClick={() => {
                        setEquipmentCode(preset.code);
                        setSelectedProtocol('lovespouse');
                        setToyBrand('LoveSpouse');
                        setCompanionApp('Love Spouse App');
                        setToyName(`LoveSpouse #${preset.code}`);
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D0C0F] px-2.5 py-1 font-mono-tabular text-[11px] text-[#E8C5A5] hover:border-[#E85D75] hover:text-[#F5F2EE] cursor-pointer"
                    >
                      #{preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  id="toy-equipment-code-quick"
                  type="text"
                  maxLength={24}
                  value={equipmentCode}
                  onChange={(e) => setEquipmentCode(normalizeEquipmentCode(e.target.value))}
                  placeholder="Equipment code number (e.g. 7711, 9857)"
                  className="font-mono-tabular h-11 min-w-[200px] flex-1 rounded-xl border border-white/10 bg-[#0D0C0F] px-3.5 text-sm uppercase text-[#F5F2EE] placeholder:normal-case placeholder:text-[#6E6778] focus:border-[#E85D75] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={scanning || !bleSupported}
                  onClick={() => void handleConnectByEquipmentCode(true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Bluetooth className="h-4 w-4" />
                  <span>Pair BLE + Code</span>
                </button>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void handleConnectByEquipmentCode(false)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E8C5A5]/45 bg-[#0D0C0F] px-4 py-2 text-xs font-semibold text-[#E8C5A5] hover:bg-[#261F2D] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Radio className="h-4 w-4" />
                  <span>Bind Code (No BLE)</span>
                </button>
              </div>
            </div>

            {/* LoveSpouse Real Radio Broadcaster Bridge (Native Android BLE + ESP32/LS-Buttplug WS) */}
            <div className="rounded-2xl border border-emerald-500/30 bg-[#101815] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#F5F2EE]">
                    LoveSpouse Broadcast Bridge (Real Vibration Fix)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#A099A8]">
                    Transmits real <span className="font-mono-tabular text-emerald-300">0xFFF0 · 6DB643CE97FE427C</span> BLE advertisement frames so physical LoveSpouse toys react live.
                  </p>
                </div>
                {nativeAdvSupported ? (
                  <button
                    type="button"
                    onClick={handleActivateNativeAdvertiser}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-[#0B120F] hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
                  >
                    <Bluetooth className="h-3.5 w-3.5" />
                    <span>Activate Native Android BLE Broadcaster</span>
                  </button>
                ) : (
                  <span className="rounded-lg border border-white/10 bg-[#0D0C0F] px-2.5 py-1 text-[10px] font-medium text-[#E8C5A5]">
                    Browser detected — use Android App or WS Bridge
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  id="toy-ws-bridge-url"
                  type="text"
                  value={bridgeWsUrl}
                  onChange={(e) => setBridgeWsUrl(e.target.value)}
                  placeholder="ws://192.168.1.50:81"
                  aria-label="Local WebSocket broadcaster bridge URL"
                  className="font-mono-tabular h-10 min-w-[200px] flex-1 rounded-xl border border-white/10 bg-[#0D0C0F] px-3 text-xs text-[#F5F2EE] placeholder:text-[#6E6778] focus:border-emerald-400 focus:outline-none"
                />
                {wsBridgeActive ? (
                  <button
                    type="button"
                    onClick={handleDisconnectWsBridge}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F47286]/45 bg-[#251319] px-3.5 py-2 text-xs font-semibold text-[#F47286] hover:bg-[#311820] cursor-pointer whitespace-nowrap"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    <span>Disconnect Bridge</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={connectingBridge}
                    onClick={() => void handleConnectWsBridge()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    <span>{connectingBridge ? 'Connecting...' : 'Connect WS Bridge'}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                <a
                  href="/downloads/lovespouse-esp32-bridge.ino"
                  download
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D0C0F] px-3 py-1 font-medium text-[#E8C5A5] hover:border-emerald-400/50 hover:text-[#F5F2EE]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>ESP32 Bridge Firmware (.ino)</span>
                </a>
                <a
                  href="/downloads/watch-me-darling-android-studio.zip"
                  download
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D0C0F] px-3 py-1 font-medium text-[#E8C5A5] hover:border-emerald-400/50 hover:text-[#F5F2EE]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Updated Android Project (.zip)</span>
                </a>
              </div>
            </div>

            {!bleSupported && !nativeAdvSupported && (
              <p className="rounded-xl border border-[#E8C5A5]/25 bg-[#1B1721] px-3.5 py-2.5 text-[11px] text-[#E8C5A5]">
                This browser does not expose Web Bluetooth (use Chrome or Edge on Android / PC for direct GATT pairing, or connect the LoveSpouse Broadcast Bridge above).
              </p>
            )}

            {/* Intensity & Auto-Sync Settings */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D0C0F] p-4 space-y-3.5">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#F5F2EE]">Toy Vibration Intensity Cap</span>
                  <span className="font-mono-tabular text-[#E85D75]">{toyIntensityScale}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={toyIntensityScale}
                  aria-label="Toy vibration intensity cap"
                  onChange={(e) => onChangeToyIntensity(Number(e.target.value))}
                  className="resona-slider w-full"
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#16141A] px-3 py-2.5 text-xs text-[#D3CDD9]">
                  <span>Toy Output (Master)</span>
                  <input
                    type="checkbox"
                    checked={toyEnabled}
                    onChange={(e) => onToggleToyEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#E85D75]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#16141A] px-3 py-2.5 text-xs text-[#D3CDD9]">
                  <span>Video Audio Sync</span>
                  <input
                    type="checkbox"
                    checked={toyAutoSyncVideo}
                    onChange={(e) => onToggleToyAutoSyncVideo(e.target.checked)}
                    className="h-4 w-4 accent-[#E85D75]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#16141A] px-3 py-2.5 text-xs text-[#D3CDD9]">
                  <span>AI &amp; Partner Chats</span>
                  <input
                    type="checkbox"
                    checked={toySyncAiChats}
                    onChange={(e) => onToggleToySyncAiChats(e.target.checked)}
                    className="h-4 w-4 accent-[#E85D75]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#16141A] px-3 py-2.5 text-xs text-[#D3CDD9]">
                  <span>Solo Music &amp; Mic</span>
                  <input
                    type="checkbox"
                    checked={toySyncSolo}
                    onChange={(e) => onToggleToySyncSolo(e.target.checked)}
                    className="h-4 w-4 accent-[#E85D75]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#16141A] px-3 py-2.5 text-xs text-[#D3CDD9]">
                  <span>Partner Control</span>
                  <input
                    type="checkbox"
                    checked={toyAllowPartnerRemote}
                    onChange={(e) => onToggleToyAllowPartnerRemote(e.target.checked)}
                    className="h-4 w-4 accent-[#E85D75]"
                  />
                </label>
              </div>
            </div>

            {/* Online Registration Form */}
            <form
              onSubmit={handleActivateRelay}
              className="rounded-2xl border border-white/[0.08] bg-[#0D0C0F] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F5F2EE]">
                  Register Toy Profile Online
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#E8C5A5]">
                  {onlineSyncAvailable ? (
                    <>
                      <Cloud className="h-3.5 w-3.5" /> Synced to your verified account
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-[#8F8898]" /> Local until signed in
                    </>
                  )}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="toy-name-input" className="block text-[11px] text-[#A099A8]">
                    Toy Name
                  </label>
                  <input
                    id="toy-name-input"
                    type="text"
                    maxLength={48}
                    value={toyName}
                    onChange={(e) => setToyName(e.target.value)}
                    placeholder="e.g. LoveSpouse Bullet"
                    className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="toy-brand-input" className="block text-[11px] text-[#A099A8]">
                    Brand / Family
                  </label>
                  <input
                    id="toy-brand-input"
                    type="text"
                    maxLength={40}
                    value={toyBrand}
                    onChange={(e) => setToyBrand(e.target.value)}
                    placeholder="e.g. LoveSpouse, Lovense"
                    className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="toy-protocol-select" className="block text-[11px] text-[#A099A8]">
                    Native Protocol
                  </label>
                  <select
                    id="toy-protocol-select"
                    value={selectedProtocol}
                    onChange={(e) => applyPresetFields(e.target.value as ToyProtocol)}
                    className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                  >
                    {TOY_PROTOCOL_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="toy-app-input" className="block text-[11px] text-[#A099A8]">
                    Original Companion App Replaced
                  </label>
                  <input
                    id="toy-app-input"
                    type="text"
                    maxLength={48}
                    value={companionApp}
                    onChange={(e) => setCompanionApp(e.target.value)}
                    placeholder="e.g. Love Spouse App"
                    className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs text-[#F5F2EE] focus:border-[#E85D75] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="toy-code-input" className="block text-[11px] text-[#A099A8]">
                    Equipment Code Number (Optional · Love Spouse Box / Manual Code)
                  </label>
                  <input
                    id="toy-code-input"
                    type="text"
                    maxLength={24}
                    value={equipmentCode}
                    onChange={(e) => setEquipmentCode(normalizeEquipmentCode(e.target.value))}
                    placeholder="e.g. 7711, 9857, or your device code"
                    className="font-mono-tabular mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#16141A] px-3 text-xs uppercase text-[#F5F2EE] placeholder:normal-case placeholder:text-[#6E6778] focus:border-[#E85D75] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleRegisterCurrentOnline()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] disabled:opacity-60 cursor-pointer"
                >
                  <Cloud className="h-4 w-4" />
                  <span>{saving ? 'Registering...' : 'Register Toy Online'}</span>
                </button>
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#16141A] px-4 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer"
                >
                  <Radio className="h-4 w-4 text-[#E8C5A5]" />
                  <span>Use Remote Relay Mode</span>
                </button>
                {toy.connected && (
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="min-h-[42px] rounded-xl border border-white/10 bg-[#16141A] px-3.5 py-2 text-xs text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer"
                  >
                    Disconnect
                  </button>
                )}
                {!onlineSyncAvailable && (
                  <button
                    type="button"
                    onClick={onOpenAccount}
                    className="min-h-[42px] rounded-xl border border-[#E8C5A5]/40 bg-[#1B1721] px-3.5 py-2 text-xs font-medium text-[#E8C5A5] hover:bg-[#261F2D] cursor-pointer"
                  >
                    Sign In for Cloud Sync
                  </button>
                )}
              </div>
            </form>

            {statusMessage && (
              <p className="flex items-center gap-2 text-xs text-[#E8C5A5]">
                <Check className="h-4 w-4 shrink-0" />
                <span>{statusMessage}</span>
              </p>
            )}
            {errorMessage && (
              <p className="rounded-xl border border-[#F47286]/40 bg-[#251319] px-3.5 py-2.5 text-xs text-[#F47286]">
                {errorMessage}
              </p>
            )}
          </div>
        )}

        {/* Tab 2: Online Registered Toys */}
        {activeTab === 'registry' && (
          <div className="mt-5 space-y-3">
            {registeredToys.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0D0C0F] p-6 text-center">
                <Vibrate className="mx-auto h-7 w-7 text-[#8F8898]" />
                <p className="mt-2 text-sm font-medium text-[#F5F2EE]">
                  No registered toys yet
                </p>
                <p className="mt-1 text-xs text-[#A099A8]">
                  Pair a LoveSpouse, Lovense, or generic Android-app Bluetooth toy in the Connect tab and click Register Toy Online.
                </p>
              </div>
            ) : (
              registeredToys.map((item) => {
                const isActive = toy.connected && toy.activeToyId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      isActive
                        ? 'border-[#E85D75]/60 bg-[#1B141B]'
                        : 'border-white/[0.08] bg-[#0D0C0F]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#F5F2EE] truncate">
                            {item.name}
                          </span>
                          <span className="text-[11px] text-[#E8C5A5]">{item.brand}</span>
                          {item.equipmentCode && (
                            <span className="rounded-md border border-white/10 bg-[#16141A] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#E8C5A5]">
                              #{item.equipmentCode}
                            </span>
                          )}
                          {item.onlineSynced && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#E8C5A5]">
                              <ShieldCheck className="h-3 w-3" /> Online
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#8F8898]">
                          Protocol: {item.protocol} · Cap {item.intensityCap}%
                          {item.equipmentCode ? ` · Code #${item.equipmentCode}` : ''}
                          {item.companionApp ? ` · Replaces ${item.companionApp}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = createRemoteRelayToyState({
                              id: item.id,
                              name: item.name,
                              brand: item.brand,
                              protocol: item.protocol,
                              companionApp: item.companionApp,
                              equipmentCode: item.equipmentCode,
                              onlineRegistered: Boolean(item.onlineSynced),
                            });
                            onUpdateToy(next);
                            onChangeToyIntensity(item.intensityCap);
                            onToggleToyAutoSyncVideo(item.autoSyncVideo);
                            onToggleToyAllowPartnerRemote(item.remotePartnerAllowed);
                            onToyConnectedGoToVideo(next);
                          }}
                          className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                            isActive
                              ? 'bg-[#E85D75] text-white'
                              : 'border border-white/15 bg-[#16141A] text-[#F5F2EE] hover:bg-[#231F2B]'
                          }`}
                        >
                          {isActive ? 'Active' : 'Activate'}
                        </button>
                        {bleSupported && item.protocol !== 'remote-relay' && (
                          <button
                            type="button"
                            onClick={() => void handleScanBle(item.protocol, false)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#E8C5A5]/40 bg-[#16141A] px-2.5 py-1.5 text-xs text-[#E8C5A5] hover:bg-[#231F2B] cursor-pointer"
                          >
                            <Bluetooth className="h-3 w-3" /> BLE
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => void onDeleteRegisteredToy(item.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#16141A] text-[#8F8898] hover:text-[#F47286] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-3 border-t border-white/[0.06] pt-2.5 text-[11px] text-[#A099A8]">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.autoSyncVideo}
                          onChange={(e) =>
                            void onUpdateRegisteredToy(item.id, {
                              autoSyncVideo: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 accent-[#E85D75]"
                        />
                        Auto-sync video audio
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.remotePartnerAllowed}
                          onChange={(e) =>
                            void onUpdateRegisteredToy(item.id, {
                              remotePartnerAllowed: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 accent-[#E85D75]"
                        />
                        Allow partner remote
                      </label>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Tab 3: Supported Brands & Protocols */}
        {activeTab === 'protocols' && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {TOY_PROTOCOL_PRESETS.map((preset) => (
              <div
                key={preset.id}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0D0C0F] p-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-[#F5F2EE]">{preset.label}</h3>
                  <p className="mt-0.5 text-[11px] text-[#E8C5A5]">
                    Replaces: {preset.companionApp}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#A099A8]">
                    {preset.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    applyPresetFields(preset.id);
                    setActiveTab('connect');
                  }}
                  className="mt-3 min-h-[38px] w-full rounded-xl border border-white/15 bg-[#16141A] px-3 py-1.5 text-xs font-semibold text-[#F5F2EE] hover:border-[#E85D75]/60 hover:bg-[#231F2B] cursor-pointer"
                >
                  Select &amp; Pair {preset.brandFamily}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
