import {
  Bluetooth,
  Headphones,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Upload,
  Vibrate,
  Volume2,
  VolumeX,
  Watch,
  Waves,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SOUNDSCAPES } from '../data/soundscapes.ts';
import { ToyTelemetryMeter } from './ToyTelemetryMeter.tsx';
import { WEEKLY_OFFERS, getCurrentWeekOfYear } from '../data/weeklyOffers.ts';
import { audioHapticEngine } from '../engines/audioHapticEngine.ts';
import {
  canPickAudioOutputDevice,
  findPreferredEarbudOutput,
  isLikelyWatchAudioLabel,
  listAudioOutputDevices,
  selectEarbudOutputPrompt,
} from '../engines/bluetoothBridge.ts';
import type {
  AddOnId,
  AudioOutputOption,
  ConversionCurve,
  EarbudDeviceState,
  HapticFrame,
  PlanTierId,
  PulsePattern,
  SoundscapeTrack,
  SubscriptionSession,
  SuggestedPulse,
  ToyConnectionState,
  WatchDeviceState,
} from '../types.ts';
import { SoloAiChat } from './SoloAiChat.tsx';

interface SoloModeViewProps {
  frame: HapticFrame;
  activeTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: SoundscapeTrack) => void;
  onStopPlayback: () => void;
  curve: ConversionCurve;
  onChangeCurve: (curve: ConversionCurve) => void;
  planId: PlanTierId;
  session: SubscriptionSession;
  onActivatePlan: (planId: PlanTierId) => Promise<void>;
  onActivateAddOn: (addOnId: AddOnId) => Promise<void>;
  onPlaySuggestedPulse: (pulse: SuggestedPulse) => void;
  onOpenMembership: () => void;
  watch: WatchDeviceState;
  earbud: EarbudDeviceState;
  onUpdateEarbud: (e: EarbudDeviceState) => void;
  onSelectAudioSink: (deviceId: string) => Promise<void>;
  earbudVolume: number;
  onChangeEarbudVolume: (val: number) => void;
  watchIntensityScale: number;
  onChangeWatchIntensity: (val: number) => void;
  onTestWatchVibration: () => void;
  onTestEarbudAudio: () => void;
  onOpenWatchBluetooth: () => void;
  toy: ToyConnectionState;
  toyEnabled: boolean;
  toyIntensityScale: number;
  onChangeToyIntensity: (val: number) => void;
  toySyncSolo: boolean;
  onToggleToySyncSolo: (val: boolean) => void;
  toySyncAiChats: boolean;
  onOpenToys: () => void;
  onTestToyPulse: (intensity?: number) => void;
  onStopToy: () => void;
}

const CURVES: { id: ConversionCurve; label: string; detail: string; lifetimeOnly?: boolean }[] = [
  { id: 'sub-bass', label: 'Sub-Bass Lock', detail: '20–90 Hz deep rhythm' },
  { id: 'heartbeat', label: 'Heartbeat', detail: 'Organic double-pulse cadence', lifetimeOnly: true },
  { id: 'melodic-wave', label: 'Melodic Wave', detail: 'Smooth mid-band swell', lifetimeOnly: true },
  { id: 'transient-spark', label: 'Transient Spark', detail: 'Crisp percussive peaks', lifetimeOnly: true },
];

export function SoloModeView({
  frame,
  activeTrackId,
  isPlaying,
  onPlayTrack,
  onStopPlayback,
  curve,
  onChangeCurve,
  planId,
  session,
  onActivatePlan,
  onActivateAddOn,
  onPlaySuggestedPulse,
  onOpenMembership,
  watch,
  earbud,
  onUpdateEarbud,
  onSelectAudioSink,
  earbudVolume,
  onChangeEarbudVolume,
  watchIntensityScale,
  onChangeWatchIntensity,
  onTestWatchVibration,
  onTestEarbudAudio,
  onOpenWatchBluetooth,
  toy,
  toyEnabled,
  toyIntensityScale,
  onChangeToyIntensity,
  toySyncSolo,
  onToggleToySyncSolo,
  toySyncAiChats,
  onOpenToys,
  onTestToyPulse,
  onStopToy,
}: SoloModeViewProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [localFileUrl, setLocalFileUrl] = useState<string | null>(null);
  const [localPlaying, setLocalPlaying] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [padPos, setPadPos] = useState<{ x: number; y: number } | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputOption[]>([]);
  const [earbudsMuted, setEarbudsMuted] = useState<boolean>(() => audioHapticEngine.isEarbudMuted());
  const [latencyOffsetMs, setLatencyOffsetMs] = useState<number>(() =>
    audioHapticEngine.getLatencyOffsetMs()
  );
  const [sinkFeedback, setSinkFeedback] = useState<string | null>(null);

  const weekNum = session.currentWeekNumber || getCurrentWeekOfYear();
  const weeklyDrop = WEEKLY_OFFERS[weekNum - 1] || WEEKLY_OFFERS[0];

  useEffect(() => {
    void listAudioOutputDevices().then(setAudioOutputs);
  }, []);

  // Pause uploaded audio cleanly if a Soundscape starts playing
  useEffect(() => {
    if (isPlaying && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setLocalPlaying(false);
    }
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      if (localFileUrl) {
        URL.revokeObjectURL(localFileUrl);
      }
      audioHapticEngine.setMediaPlaying(false);
    };
  }, [localFileUrl]);

  const handleRefreshAudioOutputs = async () => {
    const list = await listAudioOutputDevices();
    setAudioOutputs(list);
    const preferred = findPreferredEarbudOutput(list);
    if (preferred && preferred.deviceId !== earbud.deviceId) {
      onUpdateEarbud({
        ...earbud,
        connected: true,
        deviceId: preferred.deviceId,
        label: preferred.label,
      });
      await onSelectAudioSink(preferred.deviceId);
      setSinkFeedback(`Music routed to ${preferred.label}`);
    } else {
      setSinkFeedback(`Found ${list.length} audio output${list.length === 1 ? '' : 's'}`);
    }
  };

  const handlePickBluetoothEarbuds = async () => {
    const picked = await selectEarbudOutputPrompt();
    if (!picked) return;
    if (isLikelyWatchAudioLabel(picked.label)) {
      setSinkFeedback(
        `"${picked.label}" looks like a watch speaker. Pick your earbuds so the watch stays vibration-only.`
      );
      return;
    }
    onUpdateEarbud({
      ...earbud,
      connected: true,
      deviceId: picked.deviceId,
      label: picked.label,
    });
    setAudioOutputs((prev) =>
      prev.some((p) => p.deviceId === picked.deviceId) ? prev : [picked, ...prev]
    );
    await onSelectAudioSink(picked.deviceId);
    setSinkFeedback(`Music locked to ${picked.label}`);
  };

  const handleToggleEarbudMute = () => {
    const next = !earbudsMuted;
    setEarbudsMuted(next);
    audioHapticEngine.setEarbudMuted(next);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localFileUrl) {
      URL.revokeObjectURL(localFileUrl);
    }
    const url = URL.createObjectURL(file);
    setLocalFileUrl(url);
    setLocalFileName(file.name);
    setMicActive(false);
    onStopPlayback();

    requestAnimationFrame(() => {
      const el = audioRef.current;
      if (el) {
        el.src = url;
        audioHapticEngine.attachMediaElement(el, 'solo');
        audioHapticEngine.setMediaPlaying(true);
        void el.play().catch(() => {
          setLocalPlaying(false);
          audioHapticEngine.setMediaPlaying(false);
        });
      }
    });
  };

  const toggleLocalAudio = () => {
    const el = audioRef.current;
    if (!el || !localFileUrl) return;
    if (el.paused) {
      onStopPlayback();
      audioHapticEngine.attachMediaElement(el, 'solo');
      audioHapticEngine.setMediaPlaying(true);
      void el.play().catch(() => {
        setLocalPlaying(false);
        audioHapticEngine.setMediaPlaying(false);
      });
    } else {
      el.pause();
      audioHapticEngine.setMediaPlaying(false);
    }
  };

  const toggleMic = async () => {
    setMicError(null);
    if (micActive) {
      audioHapticEngine.stopMicrophone();
      setMicActive(false);
      return;
    }
    try {
      onStopPlayback();
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setLocalPlaying(false);
      }
      audioHapticEngine.setSourceMode('solo');
      await audioHapticEngine.startMicrophone();
      setMicActive(true);
    } catch (err: unknown) {
      setMicError(
        err instanceof Error
          ? err.message
          : 'Microphone access was blocked. Allow microphone permission to convert voice to watch pulses.'
      );
      setMicActive(false);
    }
  };

  const handlePadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    setPadPos({ x, y });
    const hz = Math.round(35 + x * 165);
    const intensity = Math.round(15 + y * 85);
    const pattern: PulsePattern = y > 0.7 ? 'crescendo' : x > 0.55 ? 'rhythmic' : 'wave';
    audioHapticEngine.setSourceMode('solo');
    audioHapticEngine.triggerManualPulse(intensity, hz, pattern, 260, false);
  };

  return (
    <div className="space-y-6">
      {/* Subtle Weekly Tease Offer Nudge */}
      {(!session.addOnImageUnlocked || planId === 'free') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8C5A5]/25 bg-[#1B1721] px-5 py-3.5">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#E8C5A5]" />
            <div>
              <div className="text-xs font-semibold text-[#F5F2EE]">
                Week {weeklyDrop.week} Tease Offer · {weeklyDrop.title}
              </div>
              <p className="mt-0.5 text-[11px] text-[#A099A8]">{weeklyDrop.hook}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMembership}
            className="min-h-[36px] rounded-xl bg-[#E85D75] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d94d66] cursor-pointer whitespace-nowrap"
          >
            {planId === 'free' ? 'Unlock ₱250 Lifetime' : 'Explore Add-Ons'}
          </button>
        </div>
      )}

      {/* Dual-Channel Hardware Split: Earbuds = Music Only | Smartwatch = Vibration Only */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#E8C5A5]/25 bg-[#16141A] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8C5A5]/15">
                <Headphones className="h-4 w-4 text-[#E8C5A5]" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F5F2EE]">
                  Earbuds · Music &amp; Audio Only
                </h2>
                <p className="text-[11px] text-[#A099A8]">
                  Soundscapes &amp; tracks route strictly to earbuds
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleEarbudMute}
              title="Mute earbud music while smartwatch keeps vibrating"
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                earbudsMuted
                  ? 'border-[#F47286]/50 bg-[#251319] text-[#F47286]'
                  : 'border-white/10 bg-[#0D0C0F] text-[#E8C5A5]'
              }`}
            >
              {earbudsMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{earbudsMuted ? 'Muted' : 'Music On'}</span>
            </button>
          </div>

          <div className="mt-3.5 space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-[#A099A8]">
                <label htmlFor="solo-earbud-route">Earbud Audio Output</label>
                <div className="flex items-center gap-2">
                  {canPickAudioOutputDevice() && (
                    <button
                      type="button"
                      onClick={() => void handlePickBluetoothEarbuds()}
                      className="text-[#E8C5A5] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Pick Earbuds
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRefreshAudioOutputs()}
                    aria-label="Refresh earbud audio devices"
                    className="inline-flex items-center gap-1 text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh
                  </button>
                </div>
              </div>
              <select
                id="solo-earbud-route"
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
                  void onSelectAudioSink(e.target.value).then(() => {
                    if (isLikelyWatchAudioLabel(nextLabel)) {
                      setSinkFeedback(
                        `Warning: "${nextLabel}" appears to be a watch speaker. Pick earbuds so watch stays vibration-only.`
                      );
                    } else {
                      setSinkFeedback(
                        audioHapticEngine.isSinkSelectionSupported()
                          ? `Music routed to ${nextLabel}`
                          : 'Using device Bluetooth earbud output.'
                      );
                    }
                  });
                }}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0D0C0F] px-3 text-xs text-[#F5F2EE] focus:border-[#E8C5A5] focus:outline-none"
              >
                {audioOutputs.map((opt) => (
                  <option key={opt.deviceId} value={opt.deviceId}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-[#A099A8]">Earbud Music Volume</span>
                <span className="font-mono-tabular text-[#E8C5A5]">
                  {earbudsMuted ? '0% (Watch Still Vibrating)' : `${earbudVolume}%`}
                </span>
              </div>
              <input
                aria-label="Solo earbud music volume"
                type="range"
                min={0}
                max={100}
                value={earbudVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (earbudsMuted && v > 0) {
                    setEarbudsMuted(false);
                    audioHapticEngine.setEarbudMuted(false);
                  }
                  onChangeEarbudVolume(v);
                }}
                className="resona-slider w-full"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={onTestEarbudAudio}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0C0F] px-3 py-1.5 text-xs font-medium text-[#F5F2EE] hover:bg-[#201D27] cursor-pointer whitespace-nowrap"
              >
                <Headphones className="h-3.5 w-3.5 text-[#E8C5A5]" />
                Test Earbud Sound
              </button>
              {sinkFeedback && (
                <span className="text-[11px] text-[#E8C5A5] truncate max-w-[230px]">
                  {sinkFeedback}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E85D75]/25 bg-[#16141A] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E85D75]/15">
                <Watch className="h-4 w-4 text-[#E85D75]" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F5F2EE]">
                  Smartwatch · Vibration Only
                </h2>
                <p className="text-[11px] text-[#A099A8]">
                  {watch.connected ? `${watch.name} · Zero watch audio` : 'Music basslines vibrate your wrist silently'}
                </p>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#E85D75]">
              {frame.intensity}%
            </span>
          </div>

          <div className="mt-3.5 space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-[#A099A8]">Watch Vibration Intensity</span>
                <span className="font-mono-tabular text-[#E85D75]">{watchIntensityScale}%</span>
              </div>
              <input
                aria-label="Solo watch vibration intensity"
                type="range"
                min={0}
                max={100}
                value={watchIntensityScale}
                onChange={(e) => onChangeWatchIntensity(Number(e.target.value))}
                className="resona-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-[#A099A8]">Watch vs Earbud Sync</span>
                <span className="font-mono-tabular text-[#E8C5A5]">
                  {latencyOffsetMs > 0 ? `+${latencyOffsetMs}` : latencyOffsetMs} ms
                </span>
              </div>
              <input
                aria-label="Watch vs earbud sync offset"
                type="range"
                min={-200}
                max={200}
                step={10}
                value={latencyOffsetMs}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setLatencyOffsetMs(next);
                  audioHapticEngine.setLatencyOffsetMs(next);
                }}
                className="resona-slider w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onTestWatchVibration}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0C0F] px-3 py-1.5 text-xs font-medium text-[#F5F2EE] hover:bg-[#201D27] cursor-pointer whitespace-nowrap"
              >
                <Waves className="h-3.5 w-3.5 text-[#E85D75]" />
                Test Watch Vibe
              </button>
              <button
                type="button"
                onClick={onOpenWatchBluetooth}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E85D75]/40 bg-[#E85D75]/12 px-3 py-1.5 text-xs font-semibold text-[#F5F2EE] hover:bg-[#E85D75]/22 cursor-pointer whitespace-nowrap"
              >
                <Bluetooth className="h-3.5 w-3.5 text-[#E85D75]" />
                {watch.connected ? 'Watch Bound' : 'Bind Watch'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Channel C: Bluetooth Toy Sync (Music, Mic & Touch Sculptor) */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E85D75]/25 bg-[#16141A] px-4 py-3.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E85D75]/15">
            <Vibrate className={`h-4 w-4 ${toy.connected && toyEnabled && toySyncSolo ? 'text-[#E85D75]' : 'text-[#8F8898]'}`} />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-[#F5F2EE] truncate">
              {toy.connected ? `${toy.name} · Solo Mode Sync` : 'Bluetooth Toy · Soundscapes, Mic & Touch'}
            </h3>
            <p className="text-[11px] text-[#A099A8]">
              {toy.connected
                ? toyEnabled && toySyncSolo
                  ? `Live output: ${toy.currentOutput}% · Synced to soundscapes, music, voice mic & touch pad`
                  : 'Solo sync paused — toggle on to pulse your toy with audio & touch'
                : 'Pair LoveSpouse or any generic BLE toy to feel music, mic & Solo AI chat pulses'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {toy.connected && (
            <>
              <ToyTelemetryMeter toy={toy} variant="compact" />
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  aria-label="Bluetooth toy intensity in Solo Mode"
                  min={1}
                  max={100}
                  value={toyIntensityScale}
                  onChange={(e) => onChangeToyIntensity(Number(e.target.value))}
                  className="resona-slider w-20"
                />
                <span className="font-mono-tabular text-[11px] text-[#E8C5A5] w-8 text-right">
                  {toyIntensityScale}%
                </span>
              </div>
              <button
                type="button"
                onClick={() => onToggleToySyncSolo(!toySyncSolo)}
                className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  toySyncSolo
                    ? 'border-[#E85D75] bg-[#E85D75]/20 text-[#F5F2EE]'
                    : 'border-white/10 bg-[#0D0C0F] text-[#A099A8]'
                }`}
              >
                {toySyncSolo ? 'Solo Sync ON' : 'Solo Sync OFF'}
              </button>
              <button
                type="button"
                onClick={() => onTestToyPulse(Math.max(40, toyIntensityScale))}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#0D0C0F] px-2.5 py-1 text-[11px] text-[#F5F2EE] hover:bg-[#231F2B] cursor-pointer"
              >
                <Waves className="h-3 w-3 text-[#E85D75]" /> Test
              </button>
              <button
                type="button"
                onClick={onStopToy}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#0D0C0F] px-2.5 py-1 text-[11px] text-[#F47286] hover:bg-[#2A1720] cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" /> Stop
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onOpenToys}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#E85D75] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#d94d66] cursor-pointer whitespace-nowrap"
          >
            <Bluetooth className="h-3.5 w-3.5" />
            <span>{toy.connected ? 'Manage' : 'Connect Toy'}</span>
          </button>
        </div>
      </section>

      {/* Curated Soundscapes Grid */}
      <section aria-labelledby="soundscapes-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="soundscapes-heading" className="text-base font-semibold text-[#F5F2EE]">
            01. Sensory Soundscapes
          </h2>
          <span className="text-xs text-[#8F8898]">Earbuds play music · Watch vibrates</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 items-stretch">
          {SOUNDSCAPES.map((track) => {
            const active = activeTrackId === track.id && isPlaying;
            const imgFailed = Boolean(failedImages[track.id]);
            return (
              <div
                key={track.id}
                className={`group flex flex-col overflow-hidden rounded-2xl border transition-colors ${
                  active
                    ? 'border-[#E85D75]/60 bg-[#1E1A22]'
                    : 'border-white/[0.08] bg-[#16141A] hover:border-white/20'
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden bg-[#1D1924]">
                  {!imgFailed ? (
                    <img
                      src={track.coverImage}
                      alt={track.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [track.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#2B1B26] to-[#131118] p-4 text-center">
                      <Volume2 className="h-8 w-8 text-[#E85D75]" />
                      <span className="mt-2 text-sm font-medium text-[#F5F2EE]">
                        {track.title}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <button
                    type="button"
                    onClick={() => (active ? onStopPlayback() : onPlayTrack(track))}
                    aria-label={active ? `Pause ${track.title}` : `Play ${track.title}`}
                    className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#E85D75] text-white shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    {active ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
                  </button>
                </div>

                <div className="p-4">
                  <h3 className="text-base font-semibold text-[#F5F2EE] truncate">
                    {track.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#A099A8] truncate">{track.subtitle}</p>
                  <div className="mt-3 flex items-center gap-2 text-xs text-[#8F8898] font-mono-tabular">
                    <span>{track.bpm} BPM</span>
                    <span aria-hidden="true">·</span>
                    <span>{track.baseHz} Hz</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Personal Audio & Voice-to-Pulse Inputs */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#16141A] p-5">
          <h3 className="text-sm font-semibold text-[#F5F2EE]">02. Your Music Library</h3>
          <p className="mt-1 text-xs text-[#A099A8] leading-relaxed">
            Load any MP3, WAV, or M4A track from your device. Basslines drive your watch while melodies play in your earbuds.
          </p>

          <audio
            ref={audioRef}
            onPlay={() => {
              setLocalPlaying(true);
              audioHapticEngine.setMediaPlaying(true);
            }}
            onPause={() => {
              setLocalPlaying(false);
              audioHapticEngine.setMediaPlaying(false);
            }}
            onEnded={() => {
              setLocalPlaying(false);
              audioHapticEngine.setMediaPlaying(false);
            }}
            className="hidden"
          />

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#201D27] px-4 py-2 text-xs font-medium text-[#F5F2EE] transition-colors hover:bg-[#2A2633]">
              <Upload className="h-4 w-4 text-[#E8C5A5]" />
              <span>{localFileName ? 'Change Audio File' : 'Select Audio File'}</span>
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            {localFileUrl && (
              <button
                type="button"
                onClick={toggleLocalAudio}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#d94d66] cursor-pointer"
              >
                {localPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span className="max-w-[140px] truncate">{localFileName}</span>
              </button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#16141A] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#F5F2EE]">03. Live Voice-to-Pulse</h3>
            {planId !== 'lifetime' && (
              <button
                type="button"
                onClick={onOpenMembership}
                className="text-xs font-medium text-[#E8C5A5] hover:underline cursor-pointer"
              >
                ₱250 Lifetime
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-[#A099A8] leading-relaxed">
            Speak, hum, or capture room acoustics through your microphone to drive real-time smartwatch pulses without speaker feedback.
          </p>

          <div className="mt-4">
            <button
              type="button"
              onClick={toggleMic}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                micActive
                  ? 'bg-[#E85D75] text-white'
                  : 'border border-white/10 bg-[#201D27] text-[#F5F2EE] hover:bg-[#2A2633]'
              }`}
            >
              {micActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#E85D75]" />}
              <span>{micActive ? 'Stop Voice Capture' : 'Enable Microphone Pulse'}</span>
            </button>
            {micError && <p className="mt-2 text-xs text-[#F47286]">{micError}</p>}
          </div>
        </div>
      </section>

      {/* Tactile Conversion Curve + Solo Touch Sculptor */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#16141A] p-5">
          <h3 className="text-sm font-semibold text-[#F5F2EE]">04. Audio-to-Pulse Curve</h3>
          <p className="mt-1 text-xs text-[#A099A8]">
            Choose how frequencies map onto your smartwatch linear motor.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CURVES.map((item) => {
              const selected = curve === item.id;
              const locked = item.lifetimeOnly && planId === 'free' && !toy.connected;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (locked) {
                      onOpenMembership();
                    } else {
                      onChangeCurve(item.id);
                    }
                  }}
                  className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#E85D75] bg-[#E85D75]/12 text-[#F5F2EE]'
                      : 'border-white/[0.07] bg-[#0D0C0F] text-[#A099A8] hover:border-white/20 hover:text-[#F5F2EE]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F5F2EE]">{item.label}</span>
                    {locked && <span className="text-[11px] text-[#E8C5A5]">₱250</span>}
                  </div>
                  <span className="mt-0.5 text-[11px] text-[#8F8898]">{item.detail}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#16141A] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F5F2EE]">05. Solo Touch Sculptor</h3>
            <span className="text-[11px] text-[#8F8898] font-mono-tabular">
              {padPos
                ? `${Math.round(35 + padPos.x * 165)} Hz · ${Math.round(15 + padPos.y * 85)}%`
                : 'Drag to pulse'}
            </span>
          </div>
          <div
            role="application"
            aria-label="Solo tactile touchpad"
            onPointerDown={handlePadPointer}
            onPointerMove={(e) => {
              if (e.buttons === 1) handlePadPointer(e);
            }}
            onPointerUp={() => setPadPos(null)}
            onPointerLeave={() => setPadPos(null)}
            className="relative mt-3 h-40 w-full touch-none select-none overflow-hidden rounded-xl border border-white/10 bg-[#0D0C0F] cursor-crosshair"
          >
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-[#6E6778]">
              Touch &amp; glide — X: Frequency · Y: Intensity
            </div>
            {padPos && (
              <div
                className="pointer-events-none absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#E85D75] bg-[#E85D75]/25"
                style={{
                  left: `${padPos.x * 100}%`,
                  bottom: `${padPos.y * 100}%`,
                  transform: 'translate(-50%, 50%)',
                }}
              />
            )}
          </div>
        </div>
      </section>

      {/* Solo AI Intimate Chat (10 free messages then ₱250 lifetime + Add-On 1 & 2 offer) */}
      <SoloAiChat
        session={session}
        onPlayPulse={onPlaySuggestedPulse}
        onActivatePlan={onActivatePlan}
        onActivateAddOn={onActivateAddOn}
        onOpenMembership={onOpenMembership}
        toyConnected={toy.connected}
        toyName={toy.name}
        toyEnabled={toyEnabled}
        toySyncAiChats={toySyncAiChats}
        onOpenToys={onOpenToys}
      />
    </div>
  );
}
