import {
  Bluetooth,
  CheckCircle2,
  Cloud,
  Download,
  Film,
  Headphones,
  Pause,
  Play,
  QrCode,
  Radio,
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
import { WEEKLY_OFFERS, getCurrentWeekOfYear } from '../data/weeklyOffers.ts';
import { audioHapticEngine } from '../engines/audioHapticEngine.ts';
import {
  canPickAudioOutputDevice,
  findPreferredEarbudOutput,
  isLikelyWatchAudioLabel,
  listAudioOutputDevices,
  selectEarbudOutputPrompt,
} from '../engines/bluetoothBridge.ts';
import { drawTeaseVideoFrame, getActiveTeaseScene } from '../engines/sensoryMediaRenderer.ts';
import type {
  AudioOutputOption,
  EarbudDeviceState,
  GeneratedTeaseVideo,
  HapticFrame,
  PlanTierId,
  SubscriptionSession,
  ToyConnectionState,
  WatchDeviceState,
} from '../types.ts';
import { ToyTelemetryMeter } from './ToyTelemetryMeter.tsx';

interface VideoModeViewProps {
  frame: HapticFrame;
  planId: PlanTierId;
  session: SubscriptionSession;
  onSessionUpdate: (next: SubscriptionSession) => void;
  onOpenMembership: () => void;
  syncWithPartner: boolean;
  onToggleSyncWithPartner: (val: boolean) => void;
  onEmitVideoSync: (action: 'play' | 'pause' | 'seek', currentTime: number) => void;
  remoteVideoCommand: { action: 'play' | 'pause' | 'seek'; currentTime: number; seq: number } | null;
  watch: WatchDeviceState;
  earbud: EarbudDeviceState;
  onUpdateEarbud: (e: EarbudDeviceState) => void;
  onSelectAudioSink: (deviceId: string) => Promise<void>;
  earbudVolume: number;
  onChangeEarbudVolume: (val: number) => void;
  watchIntensityScale: number;
  onChangeWatchIntensity: (val: number) => void;
  onOpenWatchQr: () => void;
  onOpenDevices: () => void;
  onOpenToys: () => void;
  onTestWatchVibration: () => void;
  onTestEarbudAudio: () => void;
  toy: ToyConnectionState;
  toyEnabled: boolean;
  onToggleToyEnabled: (val: boolean) => void;
  toyIntensityScale: number;
  onChangeToyIntensity: (val: number) => void;
  toyAutoSyncVideo: boolean;
  onToggleToyAutoSyncVideo: (val: boolean) => void;
  onTestToyPulse: (intensity?: number) => void;
  onStopToy: () => void;
  videoPickerSignal?: number;
  onRefreshToyTelemetry?: () => void;
  refreshingToyTelemetry?: boolean;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function VideoModeView({
  frame,
  session,
  onSessionUpdate,
  syncWithPartner,
  onToggleSyncWithPartner,
  onEmitVideoSync,
  remoteVideoCommand,
  watch,
  earbud,
  onUpdateEarbud,
  onSelectAudioSink,
  earbudVolume,
  onChangeEarbudVolume,
  watchIntensityScale,
  onChangeWatchIntensity,
  onOpenWatchQr,
  onOpenDevices,
  onOpenToys,
  onTestWatchVibration,
  onTestEarbudAudio,
  toy,
  toyEnabled,
  onToggleToyEnabled,
  toyIntensityScale,
  onChangeToyIntensity,
  toyAutoSyncVideo,
  onToggleToyAutoSyncVideo,
  onTestToyPulse,
  onStopToy,
  videoPickerSignal = 0,
  onRefreshToyTelemetry,
  refreshingToyTelemetry = false,
}: VideoModeViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ambientCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const teaseCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>('Ambient Cinema Loop');
  const [videoMeta, setVideoMeta] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isAmbientPlaying, setIsAmbientPlaying] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [latencyOffsetMs, setLatencyOffsetMs] = useState(0);
  const [posterFailed, setPosterFailed] = useState(false);
  const [showChooseVideoBanner, setShowChooseVideoBanner] = useState(false);

  // Dual-channel routing controls
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputOption[]>([]);
  const [earbudsMuted, setEarbudsMuted] = useState(false);
  const [sinkFeedback, setSinkFeedback] = useState<string | null>(null);
  const [showPlayerToyPanel, setShowPlayerToyPanel] = useState(false);

  // Free Teasing AI Video Studio (no payment required)
  const currentWeek = session.currentWeekNumber || getCurrentWeekOfYear();
  const weeklyOffer = WEEKLY_OFFERS[currentWeek - 1] || WEEKLY_OFFERS[0];
  const [teasePrompt, setTeasePrompt] = useState(weeklyOffer.teasePrompt);
  const [generatingTease, setGeneratingTease] = useState(false);
  const [teaseError, setTeaseError] = useState<string | null>(null);
  const [generatedTease, setGeneratedTease] = useState<GeneratedTeaseVideo | null>(null);
  const [teasePlaying, setTeasePlaying] = useState(false);
  const [teaseElapsed, setTeaseElapsed] = useState(0);
  const [recordingWebm, setRecordingWebm] = useState(false);

  useEffect(() => {
    if (videoPickerSignal <= 0) return;
    setShowPlayerToyPanel(true);
    setShowChooseVideoBanner(true);
    const timer = window.setTimeout(() => {
      if (!videoUrl) {
        try {
          fileInputRef.current?.click();
        } catch {
          // Browser may block programmatic file dialog outside a direct user gesture;
          // the banner below provides a direct one-tap Choose Video File button.
        }
      }
    }, 120);
    return () => window.clearTimeout(timer);
    // Intentionally trigger only when a new toy connection signal arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoPickerSignal]);

  useEffect(() => {
    void listAudioOutputDevices().then(setAudioOutputs);
  }, []);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      audioHapticEngine.setMediaPlaying(false);
    };
  }, [videoUrl]);

  // Handle incoming remote WebSocket video sync commands
  useEffect(() => {
    if (!remoteVideoCommand || !syncWithPartner) return;
    const vid = videoRef.current;
    if (videoUrl && vid) {
      if (Math.abs(vid.currentTime - remoteVideoCommand.currentTime) > 0.8) {
        vid.currentTime = remoteVideoCommand.currentTime;
      }
      if (remoteVideoCommand.action === 'play') {
        audioHapticEngine.attachMediaElement(vid, 'video');
        audioHapticEngine.setMediaPlaying(true);
        void vid.play();
      } else if (remoteVideoCommand.action === 'pause') {
        vid.pause();
        audioHapticEngine.setMediaPlaying(false);
      }
    } else {
      if (remoteVideoCommand.action === 'play') {
        audioHapticEngine.setSourceMode('video');
        audioHapticEngine.startSynthSoundscape('velvet', 72, 52);
        setIsAmbientPlaying(true);
      } else if (remoteVideoCommand.action === 'pause') {
        audioHapticEngine.stopAllSources();
        setIsAmbientPlaying(false);
      }
    }
  }, [remoteVideoCommand, syncWithPartner, videoUrl]);

  // Procedural 60fps reactive ambient cinema canvas when no external video file is uploaded
  useEffect(() => {
    if (videoUrl) return;
    const canvas = ambientCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;

    const draw = () => {
      t += isAmbientPlaying ? 0.022 : 0.005;
      const w = canvas.width;
      const h = canvas.height;
      const intensityRatio = frame.intensity / 100;

      ctx.fillStyle = '#0D0C0F';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 4; i++) {
        const radius = 55 + i * 42 + intensityRatio * 46 + Math.sin(t + i) * 14;
        const grad = ctx.createRadialGradient(
          w / 2 + Math.cos(t * 0.6 + i) * 32,
          h / 2 + Math.sin(t * 0.5 + i) * 20,
          10,
          w / 2,
          h / 2,
          radius * 1.4
        );
        grad.addColorStop(0, `rgba(232, 93, 117, ${0.18 + intensityRatio * 0.22})`);
        grad.addColorStop(0.6, `rgba(232, 197, 165, ${0.07 + intensityRatio * 0.08})`);
        grad.addColorStop(1, 'rgba(13, 12, 15, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, radius * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [videoUrl, isAmbientPlaying, frame.intensity]);

  // Teasing AI Video 20-second playback loop synced to smartwatch haptics
  useEffect(() => {
    if (!generatedTease) return;
    const canvas = teaseCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawTeaseVideoFrame(ctx, canvas.width, canvas.height, generatedTease, teaseElapsed);

    if (!teasePlaying) return;

    let raf = 0;
    let lastTs = performance.now();
    let lastPulseTs = 0;
    let currentElapsed = teaseElapsed;

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      currentElapsed += dt;
      if (currentElapsed >= generatedTease.durationSeconds) {
        currentElapsed = 0;
      }
      setTeaseElapsed(currentElapsed);
      drawTeaseVideoFrame(ctx, canvas.width, canvas.height, generatedTease, currentElapsed);

      if (now - lastPulseTs >= 280) {
        lastPulseTs = now;
        const activeScene = getActiveTeaseScene(generatedTease, currentElapsed);
        audioHapticEngine.setSourceMode('video');
        audioHapticEngine.triggerManualPulse(
          activeScene.intensity,
          activeScene.frequencyHz,
          'crescendo',
          260,
          false
        );
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [generatedTease, teasePlaying, teaseElapsed]);

  const loadLocalVideoFile = (file: File) => {
    setVideoError(null);
    setShowChooseVideoBanner(false);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoUrl(nextUrl);
    setVideoName(file.name);
    setVideoMeta(
      `${(file.size / (1024 * 1024)).toFixed(1)} MB · Local device file`
    );
    setIsAmbientPlaying(false);
    audioHapticEngine.stopAllSources();

    requestAnimationFrame(() => {
      const vid = videoRef.current;
      if (vid) {
        vid.src = nextUrl;
        audioHapticEngine.attachMediaElement(vid, 'video');
        vid
          .play()
          .then(() => {
            audioHapticEngine.setMediaPlaying(true);
            setIsVideoPlaying(true);
          })
          .catch(() => {
            audioHapticEngine.setMediaPlaying(false);
            setIsVideoPlaying(false);
          });
      }
    });
  };

  const handleUploadVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    loadLocalVideoFile(file);
  };

  const handleDropVideo = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|m4v|webm|mkv|3gp)$/i.test(file.name)) {
      setVideoError('Please choose a supported video file (MP4, MOV, M4V, WebM).');
      return;
    }
    loadLocalVideoFile(file);
  };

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
      setSinkFeedback(`Earbud audio routed to: ${preferred.label}`);
    } else {
      setSinkFeedback('Audio outputs refreshed. Select your Bluetooth earbuds below.');
    }
  };

  const handlePickBluetoothEarbuds = async () => {
    const picked = await selectEarbudOutputPrompt();
    if (picked) {
      if (isLikelyWatchAudioLabel(picked.label)) {
        setSinkFeedback(
          `"${picked.label}" looks like a watch speaker. Pick earbuds so your watch stays vibration-only.`
        );
        return;
      }
      await onSelectAudioSink(picked.deviceId);
      onUpdateEarbud({
        ...earbud,
        connected: true,
        deviceId: picked.deviceId,
        label: picked.label,
      });
      setAudioOutputs((prev) =>
        prev.some((p) => p.deviceId === picked.deviceId) ? prev : [picked, ...prev]
      );
      setSinkFeedback(`Earbud audio locked to: ${picked.label}`);
      return;
    }
    await handleRefreshAudioOutputs();
  };

  const handleToggleEarbudMute = () => {
    const next = !earbudsMuted;
    setEarbudsMuted(next);
    audioHapticEngine.setEarbudMuted(next);
  };

  const toggleAmbientCinema = () => {
    if (isAmbientPlaying) {
      audioHapticEngine.stopAllSources();
      setIsAmbientPlaying(false);
      if (syncWithPartner) onEmitVideoSync('pause', 0);
    } else {
      audioHapticEngine.setSourceMode('video');
      audioHapticEngine.startSynthSoundscape('velvet', 72, 52);
      setIsAmbientPlaying(true);
      if (syncWithPartner) onEmitVideoSync('play', 0);
    }
  };

  const handleGenerateTeaseVideo = async () => {
    setTeaseError(null);
    if (generatingTease) return;
    setGeneratingTease(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session.token) {
        headers.Authorization = `Bearer ${session.token}`;
      }
      const res = await fetch('/api/ai/generate-tease-video', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: teasePrompt.trim() || weeklyOffer.teasePrompt,
        }),
      });
      const data = (await res.json()) as {
        video?: GeneratedTeaseVideo;
        session?: SubscriptionSession;
        error?: string;
      };
      if (!res.ok || !data.video) {
        setTeaseError(data.error || 'Could not generate teasing AI video right now.');
        return;
      }
      if (data.session) {
        onSessionUpdate(data.session);
      }
      setGeneratedTease(data.video);
      setTeaseElapsed(0);
      setTeasePlaying(true);
    } catch {
      setTeaseError('Network interruption while generating teasing AI video.');
    } finally {
      setGeneratingTease(false);
    }
  };

  const handleExportWebm = () => {
    const canvas = teaseCanvasRef.current;
    if (!canvas || !generatedTease || typeof MediaRecorder === 'undefined') return;
    setRecordingWebm(true);
    setTeaseElapsed(0);
    setTeasePlaying(true);

    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `watch-me-darling-week-${generatedTease.weekNumber}-tease.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setRecordingWebm(false);
    };
    recorder.start();
    window.setTimeout(() => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }, 5000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[#F5F2EE]">
          01. Device Video Player · Split Audio &amp; Vibration
        </h2>
        <span className="text-xs text-[#E8C5A5]">
          Free for All Users · Unlimited playback · Earbud Audio + Watch &amp; Sex Toy Sync
        </span>
      </div>

      {/* Prompt banner shown when a Bluetooth sex toy connects and jumps to Video Player */}
      {showChooseVideoBanner && !videoUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E85D75]/45 bg-[#23141B] px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <Vibrate className="h-4 w-4 shrink-0 text-[#E85D75]" />
            <div className="min-w-0">
              <p className="font-semibold text-[#F5F2EE]">
                Connected to {toy.connected ? toy.name : 'your Bluetooth toy'} — choose a video to start
              </p>
              <p className="text-[11px] text-[#E8C5A5]">
                Free for all users · Vibration &amp; intensity automatically sync to your video&apos;s audio
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Choose Video File</span>
            </button>
            <button
              type="button"
              onClick={() => setShowChooseVideoBanner(false)}
              className="min-h-[38px] rounded-xl border border-white/15 bg-[#16141A] px-3 py-2 text-xs text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Video Stage with Drag-and-Drop + File Browse */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDropVideo}
        className={`relative overflow-hidden rounded-3xl border bg-[#16141A] transition-colors ${
          isDragOver ? 'border-[#E85D75]' : 'border-white/[0.08]'
        }`}
      >

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,.mp4,.mov,.m4v,.webm,.mkv,.3gp"
          onChange={handleUploadVideo}
          className="sr-only"
          aria-label="Browse device video file"
        />

        <div className="relative aspect-video w-full bg-[#0D0C0F]">
          {videoUrl ? (
            <video
              ref={videoRef}
              controls
              playsInline
              onLoadedMetadata={() => {
                const vid = videoRef.current;
                if (!vid) return;
                const dims =
                  vid.videoWidth && vid.videoHeight
                    ? `${vid.videoWidth}×${vid.videoHeight}`
                    : 'Video ready';
                setVideoMeta(`${dims} · ${formatDuration(vid.duration)}`);
              }}
              onPlay={() => {
                if (videoRef.current) {
                  audioHapticEngine.attachMediaElement(videoRef.current, 'video');
                  audioHapticEngine.setMediaPlaying(true);
                  setIsVideoPlaying(true);
                  if (syncWithPartner) onEmitVideoSync('play', videoRef.current.currentTime);
                }
              }}
              onPause={() => {
                audioHapticEngine.setMediaPlaying(false);
                setIsVideoPlaying(false);
                if (syncWithPartner && videoRef.current) {
                  onEmitVideoSync('pause', videoRef.current.currentTime);
                }
              }}
              onEnded={() => {
                audioHapticEngine.setMediaPlaying(false);
                setIsVideoPlaying(false);
              }}
              onSeeked={() => {
                if (syncWithPartner && videoRef.current) {
                  onEmitVideoSync('seek', videoRef.current.currentTime);
                }
              }}
              onError={() => {
                audioHapticEngine.setMediaPlaying(false);
                setIsVideoPlaying(false);
                setVideoError(
                  'This video codec could not be decoded by your browser. Try an MP4 (H.264/AAC) or WebM file.'
                );
              }}
              className="h-full w-full object-contain"
            />
          ) : (
            <>
              {!posterFailed && (
                <img
                  src="/src/assets/images/video_cinema_poster_1795443282766.jpg"
                  alt="Couple evening terrace cinema backdrop"
                  referrerPolicy="no-referrer"
                  onError={() => setPosterFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover opacity-55"
                />
              )}
              <canvas
                ref={ambientCanvasRef}
                width={800}
                height={450}
                className="relative h-full w-full object-cover mix-blend-screen"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#F5F2EE]">{videoName}</h2>
                  <p className="text-xs text-[#D3CDD9]">
                    Browse or drop any device video · Earbud audio + {frame.intensity}% Watch vibration
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white shadow-lg hover:bg-[#d94d66]"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Browse Device Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleAmbientCinema}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#16141A]/90 px-4 py-2 text-xs font-semibold text-[#F5F2EE] hover:bg-[#221E29] cursor-pointer"
                  >
                    {isAmbientPlaying ? (
                      <>
                        <Pause className="h-4 w-4" /> Pause Loop
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" /> Ambient Loop
                      </>
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* File Controls + Calibration Bar */}
        <div className="grid gap-4 border-t border-white/[0.06] p-5 sm:grid-cols-2 lg:grid-cols-3 lg:items-center">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#201D27] px-4 py-2 text-xs font-medium text-[#F5F2EE] hover:bg-[#2A2633]"
            >
              <Upload className="h-4 w-4 text-[#E8C5A5]" />
              <span>{videoUrl ? 'Change Device Video' : 'Browse Video File'}</span>
            </button>
            {videoUrl && (
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) videoRef.current.pause();
                  audioHapticEngine.setMediaPlaying(false);
                  URL.revokeObjectURL(videoUrl);
                  setVideoUrl(null);
                  setVideoName('Ambient Cinema Loop');
                  setVideoMeta(null);
                  setVideoError(null);
                  setIsVideoPlaying(false);
                }}
                className="min-h-[44px] rounded-xl border border-white/10 bg-[#0D0C0F] px-3 py-2 text-xs text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer"
              >
                Use Ambient Loop
              </button>
            )}
            {videoMeta && (
              <span className="text-[11px] text-[#A099A8] truncate max-w-[240px]">
                {videoName} ({videoMeta})
              </span>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-[#A099A8]">Watch vs Earbud Sync Offset</span>
              <span className="font-mono-tabular text-[#E8C5A5]">
                {latencyOffsetMs > 0 ? `+${latencyOffsetMs}` : latencyOffsetMs} ms
              </span>
            </div>
            <input
              aria-label="Bluetooth watch sync latency offset"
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

          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-1 lg:justify-end">
            <button
              type="button"
              onClick={() => setShowPlayerToyPanel((prev) => !prev)}
              aria-expanded={showPlayerToyPanel}
              aria-label="Control Bluetooth toy vibration and intensity"
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                toyEnabled && toy.connected
                  ? 'border-[#E85D75] bg-[#E85D75]/20 text-[#F5F2EE]'
                  : 'border-[#E8C5A5]/35 bg-[#1B1721] text-[#E8C5A5] hover:bg-[#26202F]'
              }`}
            >
              <Vibrate className={`h-4 w-4 ${toyEnabled ? 'text-[#E85D75]' : 'text-[#E8C5A5]'}`} />
              <span>
                Toy {toyEnabled ? `${toyIntensityScale}%` : 'Off'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onToggleSyncWithPartner(!syncWithPartner)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                syncWithPartner
                  ? 'bg-[#E85D75]/20 border border-[#E85D75] text-[#F5F2EE]'
                  : 'border border-white/10 bg-[#0D0C0F] text-[#A099A8] hover:text-[#F5F2EE]'
              }`}
            >
              <Radio className="h-4 w-4 text-[#E85D75]" />
              <span>{syncWithPartner ? 'Synced with Partner' : 'Sync with Partner'}</span>
            </button>
          </div>
        </div>

        {/* Inline Video Player Toy Vibration, Intensity & Auto-Sync Bar */}
        {showPlayerToyPanel && (
          <div className="border-t border-[#E85D75]/25 bg-[#120F16] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <Vibrate className="h-4 w-4 text-[#E85D75]" />
                <div>
                  <span className="font-semibold text-[#F5F2EE]">
                    {toy.connected ? toy.name : 'Bluetooth Toy (LoveSpouse / Generic)'}
                  </span>
                  <span className="ml-2 font-mono-tabular text-[11px] text-[#E8C5A5]">
                    Live: {toyEnabled && toyAutoSyncVideo ? `${toy.currentOutput}%` : 'Paused'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleToyEnabled(!toyEnabled)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer ${
                    toyEnabled
                      ? 'bg-[#E85D75] text-white'
                      : 'border border-white/15 bg-[#1B1721] text-[#D3CDD9]'
                  }`}
                >
                  {toyEnabled ? 'Vibrate ON' : 'Vibrate OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleToyAutoSyncVideo(!toyAutoSyncVideo)}
                  className={`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-medium cursor-pointer ${
                    toyAutoSyncVideo
                      ? 'border-[#E8C5A5]/60 bg-[#E8C5A5]/15 text-[#E8C5A5]'
                      : 'border-white/10 bg-[#0D0C0F] text-[#A099A8]'
                  }`}
                >
                  {toyAutoSyncVideo ? 'Auto-Sync Audio: ON' : 'Auto-Sync Audio: OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onTestToyPulse(Math.max(40, toyIntensityScale))}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#1B1721] px-2.5 py-1 text-xs text-[#F5F2EE] hover:bg-[#261F2D] cursor-pointer"
                >
                  <Waves className="h-3.5 w-3.5 text-[#E85D75]" /> Test
                </button>
                <button
                  type="button"
                  onClick={onStopToy}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#1B1721] px-2.5 py-1 text-xs text-[#F47286] hover:bg-[#2A1720] cursor-pointer"
                >
                  <Square className="h-3 w-3 fill-current" /> Stop
                </button>
                <button
                  type="button"
                  onClick={onOpenToys}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E85D75]/45 bg-[#E85D75]/15 px-3 py-1 text-xs font-semibold text-[#F5F2EE] hover:bg-[#E85D75]/25 cursor-pointer"
                >
                  <Bluetooth className="h-3.5 w-3.5 text-[#E8C5A5]" />
                  <span>{toy.connected ? 'Manage' : 'Connect Toy'}</span>
                </button>
              </div>
            </div>

            <div className="mt-3">
              <ToyTelemetryMeter
                toy={toy}
                variant="bar"
                onRefresh={onRefreshToyTelemetry}
                refreshing={refreshingToyTelemetry}
              />
            </div>

            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-[#A099A8]">
                  Toy Vibration Intensity (auto-synced to video audio peaks)
                </span>
                <span className="font-mono-tabular text-[#E85D75]">{toyIntensityScale}%</span>
              </div>
              <input
                aria-label="Video player Bluetooth toy vibration intensity"
                type="range"
                min={1}
                max={100}
                value={toyIntensityScale}
                onChange={(e) => onChangeToyIntensity(Number(e.target.value))}
                className="resona-slider w-full"
              />
            </div>
          </div>
        )}

        {videoError && (
          <div className="border-t border-[#F47286]/30 bg-[#251319] px-5 py-3 text-xs text-[#F47286]">
            {videoError}
          </div>
        )}
      </section>

      {/* Dual-Channel Hardware Split: Earbuds = Audio ONLY | Smartwatch = Vibration ONLY */}
      <section className="grid gap-4 md:grid-cols-2">
        {/* Channel A: Earbuds Audio */}
        <div className="rounded-3xl border border-[#E8C5A5]/25 bg-[#16141A] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8C5A5]/15">
                <Headphones className="h-5 w-5 text-[#E8C5A5]" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F5F2EE]">
                  Earbuds · Audio &amp; Sound Only
                </h3>
                <p className="text-[11px] text-[#A099A8]">
                  Video soundtrack routes here only (never to your watch)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleEarbudMute}
              title="Mute earbuds while smartwatch keeps vibrating"
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                earbudsMuted
                  ? 'border-[#F47286]/50 bg-[#251319] text-[#F47286]'
                  : 'border-white/10 bg-[#0D0C0F] text-[#E8C5A5]'
              }`}
            >
              {earbudsMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{earbudsMuted ? 'Muted' : 'Audio On'}</span>
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-[#A099A8]">
                <label htmlFor="video-earbud-route">Bluetooth Earbud Output</label>
                <div className="flex items-center gap-2">
                  {canPickAudioOutputDevice() && (
                    <button
                      type="button"
                      onClick={() => void handlePickBluetoothEarbuds()}
                      className="text-[#E8C5A5] hover:underline cursor-pointer"
                    >
                      Pick Earbuds
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRefreshAudioOutputs()}
                    aria-label="Refresh audio output devices"
                    className="inline-flex items-center gap-1 text-[#A099A8] hover:text-[#F5F2EE] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh
                  </button>
                </div>
              </div>
              <select
                id="video-earbud-route"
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
                        `"${nextLabel}" looks like a watch speaker. Pick earbuds so your watch stays vibration-only.`
                      );
                    } else {
                      setSinkFeedback(
                        audioHapticEngine.isSinkSelectionSupported()
                          ? `Audio routed to ${nextLabel}`
                          : 'Using OS Bluetooth audio routing (connect AirPods / Buds in device Bluetooth).'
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
                <span className="text-[#A099A8]">Earbud Volume</span>
                <span className="font-mono-tabular text-[#E8C5A5]">
                  {earbudsMuted ? '0% (Muted)' : `${earbudVolume}%`}
                </span>
              </div>
              <input
                aria-label="Video earbud volume"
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={onTestEarbudAudio}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0C0F] px-3 py-1.5 text-xs font-medium text-[#F5F2EE] hover:bg-[#221D28] cursor-pointer"
              >
                <Headphones className="h-3.5 w-3.5 text-[#E8C5A5]" />
                <span>Test Earbud Audio</span>
              </button>
              <span className="text-[11px] text-[#8F8898]">
                {sinkFeedback || 'Haptics stay active even if earbuds are muted'}
              </span>
            </div>
          </div>
        </div>

        {/* Channel B: Smartwatch Vibration Only */}
        <div className="rounded-3xl border border-[#E85D75]/30 bg-[#16141A] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E85D75]/15">
                <Watch className="h-5 w-5 text-[#E85D75]" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F5F2EE]">
                  Smartwatch · Vibration Only
                </h3>
                <p className="text-[11px] text-[#A099A8]">
                  Sub-bass &amp; peaks pulse your wrist · Zero sound on watch
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0D0C0F] px-2.5 py-1 font-mono-tabular text-xs text-[#E85D75]">
              <Waves className="h-3.5 w-3.5" />
              {frame.intensity}%
            </span>
          </div>

          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0D0C0F] px-3 py-2.5 text-xs">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium text-[#F5F2EE]">
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      watch.connected ? 'text-[#E8C5A5]' : 'text-[#8F8898]'
                    }`}
                  />
                  <span className="truncate">{watch.name}</span>
                </div>
                <div className="mt-0.5 truncate text-[11px] text-[#8F8898]">
                  {watch.firmwareNote}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenWatchQr}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#E85D75] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#d94d66] cursor-pointer"
                >
                  <QrCode className="h-3 w-3" />
                  Watch QR
                </button>
                <button
                  type="button"
                  onClick={onOpenDevices}
                  className="min-h-[34px] rounded-lg border border-white/10 bg-[#16141A] px-2.5 py-1 text-[11px] font-medium text-[#D3CDD9] hover:text-[#F5F2EE] cursor-pointer"
                >
                  BLE
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-[#A099A8]">Watch Vibration Intensity</span>
                <span className="font-mono-tabular text-[#E85D75]">{watchIntensityScale}%</span>
              </div>
              <input
                aria-label="Video smartwatch vibration intensity"
                type="range"
                min={0}
                max={100}
                value={watchIntensityScale}
                onChange={(e) => onChangeWatchIntensity(Number(e.target.value))}
                className="resona-slider w-full"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={onTestWatchVibration}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0C0F] px-3 py-1.5 text-xs font-medium text-[#F5F2EE] hover:bg-[#221D28] cursor-pointer"
              >
                <Waves className="h-3.5 w-3.5 text-[#E85D75]" />
                <span>Test Watch Vibration</span>
              </button>
              <span className="font-mono-tabular text-[11px] text-[#8F8898]">
                {frame.frequencyHz} Hz · Zero audio on watch
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Channel C: Native Bluetooth Toy (LoveSpouse, Lovense, We-Vibe & Generic App Toys) */}
      <section className="rounded-3xl border border-[#E85D75]/30 bg-[#16141A] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E85D75]/15">
              <Vibrate className="h-5 w-5 text-[#E85D75]" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F5F2EE]">
                Bluetooth Toy · LoveSpouse &amp; Generic App Toys
              </h3>
              <p className="text-[11px] text-[#A099A8]">
                Native BLE control replacing external Android apps · Auto-syncs to video player audio
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ToyTelemetryMeter
              toy={toy}
              variant="compact"
              onRefresh={onRefreshToyTelemetry}
              refreshing={refreshingToyTelemetry}
            />
            {toy.onlineRegistered && (
              <span className="inline-flex items-center gap-1 rounded-xl border border-[#E8C5A5]/30 bg-[#E8C5A5]/10 px-2.5 py-1 text-[11px] font-medium text-[#E8C5A5]">
                <Cloud className="h-3.5 w-3.5" /> Registered Online
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0D0C0F] px-2.5 py-1 font-mono-tabular text-xs text-[#E85D75]">
              <Waves className="h-3.5 w-3.5" />
              {toyEnabled && toy.connected ? `${toy.currentOutput}%` : '0%'}
            </span>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-12 md:items-center">
          <div className="md:col-span-5">
            <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0D0C0F] px-3 py-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-[#F5F2EE] truncate">
                  {toy.connected ? toy.name : 'No Bluetooth toy paired yet'}
                </div>
                <div className="mt-0.5 text-[11px] text-[#8F8898] truncate">
                  {toy.connected
                    ? `${toy.brand} · ${toy.statusNote}`
                    : 'Supports LoveSpouse, Lovense, We-Vibe & generic BLE'}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenToys}
                className="ml-2 shrink-0 inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#E85D75] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#d94d66] cursor-pointer"
              >
                <Bluetooth className="h-3 w-3" />
                {toy.connected ? 'Manage' : 'Connect'}
              </button>
            </div>
          </div>

          <div className="md:col-span-4">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-[#A099A8]">Toy Intensity Cap</span>
              <span className="font-mono-tabular text-[#E85D75]">{toyIntensityScale}%</span>
            </div>
            <input
              aria-label="Bluetooth toy intensity cap in video mode"
              type="range"
              min={1}
              max={100}
              value={toyIntensityScale}
              onChange={(e) => onChangeToyIntensity(Number(e.target.value))}
              className="resona-slider w-full"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 md:col-span-3 md:justify-end">
            <button
              type="button"
              onClick={() => onToggleToyAutoSyncVideo(!toyAutoSyncVideo)}
              className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                toyAutoSyncVideo
                  ? 'border-[#E8C5A5]/50 bg-[#E8C5A5]/15 text-[#E8C5A5]'
                  : 'border-white/10 bg-[#0D0C0F] text-[#A099A8]'
              }`}
            >
              {toyAutoSyncVideo ? 'Auto-Sync ON' : 'Auto-Sync OFF'}
            </button>
            <button
              type="button"
              onClick={onStopToy}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/10 bg-[#0D0C0F] px-3 py-1.5 text-xs font-medium text-[#F47286] hover:bg-[#2A1720] cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" /> Stop
            </button>
          </div>
        </div>
      </section>

      {/* Free Teasing AI Video Generator (all users) */}
      <section className="overflow-hidden rounded-3xl border border-[#E8C5A5]/25 bg-[#16141A] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-[#E85D75]" />
              <h3 className="text-sm font-semibold text-[#F5F2EE]">
                02. Free Teasing AI Video Generator (20s · Free for All Users)
              </h3>
            </div>
            <p className="mt-1 text-xs text-[#A099A8]">
              Both local device videos and the teasing AI video studio are completely free for all users—with live Smartwatch, Earbud, and Bluetooth sex toy audio-sync.
            </p>
          </div>
          <div className="font-mono-tabular text-xs text-[#E8C5A5]">
            Week {currentWeek}/52 · Free &amp; Unlimited
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-[#0D0C0F] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#E8C5A5]">
              This Week&apos;s Tease Theme: {weeklyOffer.title}
            </span>
            <span className="text-[#8F8898]">{weeklyOffer.bonusPerk}</span>
          </div>

          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={teasePrompt}
              onChange={(e) => setTeasePrompt(e.target.value)}
              placeholder="Describe the teasing mood for your 20-second video..."
              className="h-11 flex-1 rounded-xl border border-white/10 bg-[#16141A] px-3.5 text-sm text-[#F5F2EE] placeholder:text-[#6E6778] focus:border-[#E85D75] focus:outline-none"
            />
            <button
              type="button"
              disabled={generatingTease}
              onClick={() => void handleGenerateTeaseVideo()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#E85D75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d94d66] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {generatingTease ? 'Choreographing 20s...' : 'Generate 20s Tease Video'}
              </span>
            </button>
          </div>
          {teaseError && <p className="mt-2 text-xs text-[#F47286]">{teaseError}</p>}
        </div>

        {generatedTease && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#0D0C0F]">
            <canvas
              ref={teaseCanvasRef}
              width={800}
              height={420}
              className="aspect-video w-full object-cover"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-3 text-xs">
              <div>
                <span className="font-semibold text-[#F5F2EE]">{generatedTease.title}</span>
                <span className="ml-2 font-mono-tabular text-[#8F8898]">
                  {teaseElapsed.toFixed(1)}s / {generatedTease.durationSeconds}s
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTeasePlaying((p) => !p)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#E85D75] px-3 py-1.5 font-semibold text-white hover:bg-[#d94d66] cursor-pointer"
                >
                  {teasePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{teasePlaying ? 'Pause' : 'Play with Watch Pulse'}</span>
                </button>
                <button
                  type="button"
                  disabled={recordingWebm}
                  onClick={handleExportWebm}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#1B1721] px-3 py-1.5 font-medium text-[#E8C5A5] hover:bg-[#251F2E] disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{recordingWebm ? 'Saving clip...' : 'Save Clip'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="text-xs text-[#8F8898]">
        Active status:{' '}
        {videoUrl
          ? isVideoPlaying
            ? 'Playing device video · Earbuds = Audio Only | Smartwatch = Vibration Only'
            : 'Device video paused'
          : isAmbientPlaying
          ? 'Ambient audio-haptic loop running'
          : 'Idle — browse a video file above'}
        .
      </div>
    </div>
  );
}
