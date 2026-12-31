import {
  Battery,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  RefreshCw,
  Signal,
  SignalHigh,
  SignalLow,
  SignalMedium,
  SignalZero,
} from 'lucide-react';
import type { ToyConnectionState, ToySignalQuality } from '../types.ts';

interface ToyTelemetryMeterProps {
  toy: ToyConnectionState;
  variant?: 'bar' | 'compact';
  onRefresh?: () => void;
  refreshing?: boolean;
}

function getBatteryVisual(level: number | null, connected: boolean) {
  if (!connected || level === null) {
    return {
      Icon: Battery,
      textClass: 'text-[#8F8898]',
      fillClass: 'bg-[#3A3444]',
      label: connected ? 'N/A' : '--',
      widthPct: 0,
    };
  }
  const clamped = Math.max(0, Math.min(100, Math.round(level)));
  if (clamped >= 70) {
    return {
      Icon: BatteryFull,
      textClass: 'text-emerald-400',
      fillClass: 'bg-emerald-400',
      label: `${clamped}%`,
      widthPct: clamped,
    };
  }
  if (clamped >= 35) {
    return {
      Icon: BatteryMedium,
      textClass: 'text-[#E8C5A5]',
      fillClass: 'bg-[#E8C5A5]',
      label: `${clamped}%`,
      widthPct: clamped,
    };
  }
  if (clamped >= 15) {
    return {
      Icon: BatteryLow,
      textClass: 'text-amber-400',
      fillClass: 'bg-amber-400',
      label: `${clamped}%`,
      widthPct: clamped,
    };
  }
  return {
    Icon: BatteryWarning,
    textClass: 'text-[#F47286]',
    fillClass: 'bg-[#F47286]',
    label: `${clamped}%`,
    widthPct: Math.max(6, clamped),
  };
}

function getSignalVisual(toy: ToyConnectionState): {
  bars: number;
  quality: ToySignalQuality;
  label: string;
  metric: string;
  textClass: string;
  barActiveClass: string;
  Icon: typeof Signal;
} {
  if (!toy.connected) {
    return {
      bars: 0,
      quality: 'offline',
      label: 'Offline',
      metric: 'No link',
      textClass: 'text-[#8F8898]',
      barActiveClass: 'bg-[#3A3444]',
      Icon: SignalZero,
    };
  }

  const transport =
    toy.linkTransport || (toy.serviceUuid ? 'ble-gatt' : toy.equipmentCode ? 'equipment-relay' : 'remote-relay');

  if (transport === 'ble-advertise') {
    return {
      bars: 4,
      quality: 'excellent',
      label: 'BLE Adv',
      metric: 'Android TX',
      textClass: 'text-emerald-400',
      barActiveClass: 'bg-emerald-400',
      Icon: Signal,
    };
  }

  if (transport === 'ws-bridge') {
    return {
      bars: 4,
      quality: 'excellent',
      label: 'WS Bridge',
      metric: 'ESP32/Local',
      textClass: 'text-emerald-400',
      barActiveClass: 'bg-emerald-400',
      Icon: Signal,
    };
  }

  if (transport === 'equipment-relay' || transport === 'remote-relay') {
    return {
      bars: 3,
      quality: 'relay',
      label: transport === 'equipment-relay' ? 'Code Relay' : 'Cloud Relay',
      metric: toy.equipmentCode ? `#${toy.equipmentCode}` : 'WS Link',
      textClass: 'text-[#E8C5A5]',
      barActiveClass: 'bg-[#E8C5A5]',
      Icon: SignalMedium,
    };
  }

  const quality: ToySignalQuality = toy.signalQuality || 'good';
  const rssi = typeof toy.signalRssiDbm === 'number' ? toy.signalRssiDbm : null;
  const latency = typeof toy.linkLatencyMs === 'number' ? toy.linkLatencyMs : null;
  const metric =
    rssi !== null ? `${rssi} dBm` : latency !== null ? `${latency} ms` : 'BLE GATT';

  if (quality === 'excellent') {
    return {
      bars: 4,
      quality,
      label: 'Strong',
      metric,
      textClass: 'text-emerald-400',
      barActiveClass: 'bg-emerald-400',
      Icon: Signal,
    };
  }
  if (quality === 'good') {
    return {
      bars: 3,
      quality,
      label: 'Good',
      metric,
      textClass: 'text-[#E8C5A5]',
      barActiveClass: 'bg-[#E8C5A5]',
      Icon: SignalHigh,
    };
  }
  if (quality === 'fair') {
    return {
      bars: 2,
      quality,
      label: 'Fair',
      metric,
      textClass: 'text-amber-400',
      barActiveClass: 'bg-amber-400',
      Icon: SignalMedium,
    };
  }
  return {
    bars: 1,
    quality: 'weak',
    label: 'Weak',
    metric,
    textClass: 'text-[#F47286]',
    barActiveClass: 'bg-[#F47286]',
    Icon: SignalLow,
  };
}

export function ToyTelemetryMeter({
  toy,
  variant = 'bar',
  onRefresh,
  refreshing = false,
}: ToyTelemetryMeterProps) {
  const battery = getBatteryVisual(toy.batteryLevel, toy.connected);
  const signal = getSignalVisual(toy);
  const BatteryIcon = battery.Icon;

  if (variant === 'compact') {
    return (
      <div
        role="group"
        aria-label="Bluetooth toy battery and signal telemetry"
        className="inline-flex items-center gap-2.5 rounded-lg border border-white/10 bg-[#0D0C0F] px-2.5 py-1 text-[11px]"
      >
        {/* Battery */}
        <span className="inline-flex items-center gap-1" title={`Battery: ${battery.label}`}>
          <BatteryIcon className={`h-3.5 w-3.5 ${battery.textClass}`} />
          <span className={`font-mono-tabular font-medium ${battery.textClass}`}>
            {battery.label}
          </span>
        </span>

        <span className="h-3 w-px bg-white/10" aria-hidden="true" />

        {/* Signal Bars */}
        <span
          className="inline-flex items-center gap-1.5"
          title={`Signal: ${signal.label} (${signal.metric})`}
        >
          <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`w-[3px] rounded-[1px] transition-colors ${
                  step <= signal.bars ? signal.barActiveClass : 'bg-white/15'
                }`}
                style={{ height: `${step * 25}%` }}
              />
            ))}
          </span>
          <span className={`font-mono-tabular font-medium ${signal.textClass}`}>
            {signal.metric}
          </span>
        </span>

        {onRefresh && toy.connected && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh toy battery and signal telemetry"
            className="ml-0.5 text-[#8F8898] hover:text-[#F5F2EE] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Bluetooth toy battery and signal telemetry meter"
      className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/[0.08] bg-[#141118] px-3 py-2.5"
    >
      {/* Battery Telemetry Gauge */}
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-1 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#A099A8] font-medium">
            <BatteryIcon className={`h-3.5 w-3.5 shrink-0 ${battery.textClass}`} />
            <span>Battery</span>
          </span>
          <span className={`font-mono-tabular font-semibold ${battery.textClass}`}>
            {battery.label}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full transition-all duration-300 ${battery.fillClass}`}
            style={{ width: `${battery.widthPct}%` }}
          />
        </div>
        <div className="mt-1 text-[10px] text-[#7D7686] truncate">
          {!toy.connected
            ? 'Connect toy to read charge'
            : toy.batteryLevel !== null
            ? 'BLE Battery Service (0x180F)'
            : 'Battery level not reported'}
        </div>
      </div>

      {/* Signal Telemetry Gauge */}
      <div className="min-w-0 border-l border-white/[0.07] pl-2.5">
        <div className="flex items-center justify-between gap-1 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#A099A8] font-medium">
            <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
              {[1, 2, 3, 4].map((step) => (
                <span
                  key={step}
                  className={`w-[3px] rounded-[1px] transition-colors ${
                    step <= signal.bars ? signal.barActiveClass : 'bg-white/15'
                  }`}
                  style={{ height: `${step * 25}%` }}
                />
              ))}
            </span>
            <span>Signal</span>
          </span>
          <div className="inline-flex items-center gap-1">
            <span className={`font-mono-tabular font-semibold ${signal.textClass}`}>
              {signal.label}
            </span>
            {onRefresh && toy.connected && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh toy battery and signal telemetry"
                className="text-[#8F8898] hover:text-[#F5F2EE] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>
        <div className="mt-1.5 grid grid-cols-4 gap-1">
          {[1, 2, 3, 4].map((step) => (
            <div
              key={step}
              className={`h-1.5 rounded-full transition-colors ${
                step <= signal.bars ? signal.barActiveClass : 'bg-white/10'
              }`}
            />
          ))}
        </div>
        <div className="mt-1 flex items-center justify-between text-[10px] text-[#7D7686]">
          <span className="truncate">{signal.metric}</span>
          {toy.telemetryUpdatedAt && (
            <span className="font-mono-tabular shrink-0 ml-1">
              {new Date(toy.telemetryUpdatedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          )}
        </div>
      </div>

      {/* Honest Hardware Link & Last Command Diagnostics */}
      {(toy.connected || toy.lastWriteError || toy.lastCommandBytesHex) && (
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2 text-[10px]">
          <span
            className={`font-medium ${
              toy.gattReady
                ? 'text-emerald-400'
                : 'text-amber-400'
            }`}
          >
            {toy.gattReady
              ? toy.linkTransport === 'ble-advertise'
                ? 'Hardware Link: Native Android BLE Broadcast'
                : toy.linkTransport === 'ws-bridge'
                ? 'Hardware Link: WS Broadcaster Ready'
                : 'Hardware Link: BLE GATT Ready'
              : 'No Live BLE Link (Relay / Broadcast-Only)'}
          </span>
          {toy.lastCommandBytesHex && (
            <span className="font-mono-tabular text-[#A099A8] truncate max-w-full">
              TX: {toy.lastCommandBytesHex}
            </span>
          )}
          {toy.lastWriteError && (
            <p className="w-full text-[10px] leading-snug text-[#F47286]">
              {toy.lastWriteError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
