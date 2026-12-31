import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccountAuthModal } from './components/AccountAuthModal.tsx';
import { AgeGateModal } from './components/AgeGateModal.tsx';
import { ChatsView } from './components/ChatsView.tsx';
import { ControlModeView } from './components/ControlModeView.tsx';
import { CoupleHeroStrip } from './components/CoupleHeroStrip.tsx';
import { DeviceBridgeModal } from './components/DeviceBridgeModal.tsx';
import { InstallAppModal } from './components/InstallAppModal.tsx';
import { MembershipView } from './components/MembershipView.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { QrPairingModal } from './components/QrPairingModal.tsx';
import { SmartwatchQrModal } from './components/SmartwatchQrModal.tsx';
import { SoloModeView } from './components/SoloModeView.tsx';
import { TopBar } from './components/TopBar.tsx';
import { ToyBridgeModal } from './components/ToyBridgeModal.tsx';
import { VideoModeView } from './components/VideoModeView.tsx';
import { WatchHapticVisualizer } from './components/WatchHapticVisualizer.tsx';
import { WatchReceiverView } from './components/WatchReceiverView.tsx';
import { getCurrentWeekOfYear } from './data/weeklyOffers.ts';
import { audioHapticEngine } from './engines/audioHapticEngine.ts';
import {
  autoReconnectSavedBleWatch,
  autoSyncS9UltraFallback,
  dispatchWatchHaptic,
  findPreferredEarbudOutput,
  isWatchAlertPermissionGranted,
  isWebBluetoothSupported,
  listAudioOutputDevices,
  loadRememberedWatchConfig,
  requestWatchAlertPermission,
  saveRememberedWatchConfig,
  scanAndPairS9Ultra,
  setWatchQrPulseSender,
  triggerCompanionTestAlert,
} from './engines/bluetoothBridge.ts';
import {
  autoReconnectSavedBleToy,
  dispatchToyPulse,
  emergencyStopToy,
  hasActiveBleToyGatt,
  isToyWebBluetoothSupported,
  loadActiveToyState,
  loadLocalSavedToys,
  pollToyTelemetry,
  saveLocalSavedToys,
  setToyRelaySender,
  subscribeToyTelemetry,
} from './engines/toyBridge.ts';
import {
  auth,
  deleteRegisteredToyOnline,
  isUserContactVerified,
  listRegisteredToys,
  loadVerifiedUserProfile,
  registerToyOnline,
  retryFirestoreConnection,
  updateRegisteredToyOnline,
  type VerifiedAccountProfile,
} from './firebase.ts';
import {
  applyAndroidOrientation,
  detectInitialPlatform,
  generateClientId,
} from './utils/platform.ts';
import type {
  AddOnId,
  AddOnPackage,
  AppMode,
  ConversionCurve,
  EarbudDeviceState,
  HapticFrame,
  OrientationMode,
  PartnerMember,
  PlanTierId,
  PlatformType,
  PulsePattern,
  RegisteredToyRecord,
  RoomChatMessage,
  SoundscapeTrack,
  SubscriptionPlan,
  SubscriptionSession,
  SuggestedPulse,
  ToyConnectionState,
  WatchDeviceState,
} from './types.ts';

const INITIAL_FRAME: HapticFrame = {
  intensity: 0,
  frequencyHz: 48,
  subBassEnergy: 0,
  midEnergy: 0,
  pattern: 'wave',
  sourceMode: 'solo',
  timestamp: Date.now(),
};

function getInitialRoomAndMode(): {
  room: string;
  mode: AppMode;
  watchPair: string | null;
  watchPairName: string;
} {
  if (typeof window === 'undefined') {
    return { room: 'WMD-4821', mode: 'solo', watchPair: null, watchPairName: 'Generic Smartwatch' };
  }
  const params = new URLSearchParams(window.location.search);
  const watchPairRaw = params.get('watchPair') || params.get('watch');
  const watchPair = watchPairRaw
    ? watchPairRaw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20) || null
    : null;
  const watchPairNameRaw = params.get('watchName');
  const watchPairName = watchPairNameRaw
    ? watchPairNameRaw.trim().slice(0, 36) || 'Generic Smartwatch'
    : 'Generic Smartwatch';
  const param = params.get('room');
  if (param) {
    const cleaned = param.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
    if (cleaned) return { room: cleaned, mode: 'control', watchPair, watchPairName };
  }
  return { room: 'WMD-4821', mode: 'solo', watchPair, watchPairName };
}

function getInitialAgeVerified(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem('wmd_age_18_ok') === 'true';
  } catch {
    return false;
  }
}

function getInitialWatchSetupDone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem('wmd_watch_qr_done') === 'true';
  } catch {
    return false;
  }
}

interface ToyFeaturePrefs {
  autoSyncVideo: boolean;
  syncAiChats: boolean;
  syncSolo: boolean;
  allowPartnerRemote: boolean;
}

function loadToyFeaturePrefs(): ToyFeaturePrefs {
  const defaults: ToyFeaturePrefs = {
    autoSyncVideo: true,
    syncAiChats: true,
    syncSolo: true,
    allowPartnerRemote: true,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem('wmd_toy_features_v1');
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ToyFeaturePrefs>;
    return {
      autoSyncVideo: parsed.autoSyncVideo !== false,
      syncAiChats: parsed.syncAiChats !== false,
      syncSolo: parsed.syncSolo !== false,
      allowPartnerRemote: parsed.allowPartnerRemote !== false,
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const initialBoot = getInitialRoomAndMode();
  const [ageVerified18Plus, setAgeVerified18Plus] = useState<boolean>(getInitialAgeVerified);
  const [watchPairReceiverCode, setWatchPairReceiverCode] = useState<string | null>(
    initialBoot.watchPair
  );
  const [watchPairReceiverName, setWatchPairReceiverName] = useState<string>(
    initialBoot.watchPairName
  );
  const [watchCode, setWatchCode] = useState<string>(() => {
    const rand = Math.floor(100 + Math.random() * 900);
    return `WMD-W${rand}`;
  });
  const [watchOnboardingDone, setWatchOnboardingDone] = useState<boolean>(
    () =>
      Boolean(initialBoot.watchPair) ||
      getInitialWatchSetupDone() ||
      Boolean(loadRememberedWatchConfig())
  );
  const [watchQrModalOpen, setWatchQrModalOpen] = useState(false);
  const [watchModalTab, setWatchModalTab] = useState<'show' | 'scan' | 'bluetooth'>('show');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [accountProfile, setAccountProfile] = useState<VerifiedAccountProfile | null>(null);
  const [lastWatchReceiverPulse, setLastWatchReceiverPulse] = useState<{
    intensity: number;
    frequencyHz: number;
    timestamp: number;
  } | null>(null);

  const [activeMode, setActiveMode] = useState<AppMode>(initialBoot.mode);
  const [platform, setPlatform] = useState<PlatformType>(detectInitialPlatform);
  const [orientationMode, setOrientationMode] = useState<OrientationMode>(() => {
    if (typeof window === 'undefined') return 'auto';
    try {
      const saved = window.localStorage.getItem('wmd_orientation_mode');
      if (saved === 'vertical' || saved === 'horizontal' || saved === 'auto') {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return 'auto';
  });
  const [isLandscapeViewport, setIsLandscapeViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight;
  });
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [toysOpen, setToysOpen] = useState(false);
  const [videoPickerSignal, setVideoPickerSignal] = useState(0);
  const [qrOpen, setQrOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateOrientation = () => {
      setIsLandscapeViewport(window.innerWidth > window.innerHeight);
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  const handleChangeOrientationMode = useCallback((nextMode: OrientationMode) => {
    setOrientationMode(nextMode);
    try {
      window.localStorage.setItem('wmd_orientation_mode', nextMode);
    } catch {
      // Ignore storage error
    }
    void applyAndroidOrientation(nextMode);
  }, []);

  const handleConfirm18Plus = useCallback(() => {
    setAgeVerified18Plus(true);
    try {
      window.sessionStorage.setItem('wmd_age_18_ok', 'true');
    } catch {
      // Ignore storage error in restricted Safari modes
    }
  }, []);

  const handleCompleteWatchOnboarding = useCallback(() => {
    setWatchOnboardingDone(true);
    setWatchQrModalOpen(false);
    try {
      window.sessionStorage.setItem('wmd_watch_qr_done', 'true');
    } catch {
      // Ignore storage error in restricted Safari modes
    }
  }, []);

  // Listen to Firebase Auth state & load verified user profile from Firestore
  useEffect(() => {
    const syncAccountFromCloud = (user: User) => {
      if (!isUserContactVerified(user)) {
        setAccountProfile(null);
        return;
      }
      void loadVerifiedUserProfile(user)
        .then((loaded) => {
          if (loaded) {
            setAccountProfile(loaded);
            setUserName(loaded.displayName);
          } else if (user.displayName) {
            setUserName(user.displayName);
          }
        })
        .catch(() => {
          // Structured error already logged inside loadVerifiedUserProfile
        });
      void listRegisteredToys(user)
        .then((onlineToys) => {
          // Preserve locally cached toys when Firestore is temporarily unreachable (null).
          if (!onlineToys) return;
          setRegisteredToys(onlineToys);
          saveLocalSavedToys(onlineToys);
        })
        .catch(() => {
          // Structured error already logged inside listRegisteredToys
        });
    };

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        syncAccountFromCloud(user);
      } else {
        setAccountProfile(null);
      }
    });

    const handleOnline = () => {
      const current = auth.currentUser;
      if (!current) return;
      void retryFirestoreConnection().then((ok) => {
        if (ok) syncAccountFromCloud(current);
      });
    };
    window.addEventListener('online', handleOnline);

    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Audio-Haptic State
  const [frame, setFrame] = useState<HapticFrame>(INITIAL_FRAME);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [curve, setCurve] = useState<ConversionCurve>('sub-bass');
  const [watchIntensityScale, setWatchIntensityScale] = useState(82);
  const [earbudVolume, setEarbudVolume] = useState(76);
  const [vibrateEnabled, setVibrateEnabled] = useState(true);

  // Paired Dual Devices (auto-restored from remembered smartwatch / S9 Ultra binding)
  const [watch, setWatch] = useState<WatchDeviceState>(() => {
    const remembered = loadRememberedWatchConfig();
    if (remembered) return remembered;
    return {
      connected: false,
      name: 'Smartwatch Bridge',
      platformBridge: 'virtual-wrist',
      batteryLevel: null,
      firmwareNote: 'Virtual wrist pulse active',
    };
  });
  const [earbud, setEarbud] = useState<EarbudDeviceState>({
    connected: true,
    deviceId: 'default',
    label: 'Earbuds / System Audio',
    volume: 76,
    balance: 0,
  });

  // Paired Bluetooth Adult Toy State (LoveSpouse, Lovense, We-Vibe & Generic App Toys)
  const [toy, setToy] = useState<ToyConnectionState>(() => {
    const saved = loadActiveToyState();
    if (saved) return saved;
    return {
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
    };
  });
  const [toyEnabled, setToyEnabled] = useState(true);
  const [toyIntensityScale, setToyIntensityScale] = useState(78);
  const initialToyPrefs = loadToyFeaturePrefs();
  const [toyAutoSyncVideo, setToyAutoSyncVideo] = useState(initialToyPrefs.autoSyncVideo);
  const [toySyncAiChats, setToySyncAiChats] = useState(initialToyPrefs.syncAiChats);
  const [toySyncSolo, setToySyncSolo] = useState(initialToyPrefs.syncSolo);
  const [toyAllowPartnerRemote, setToyAllowPartnerRemote] = useState(
    initialToyPrefs.allowPartnerRemote
  );
  const [registeredToys, setRegisteredToys] = useState<RegisteredToyRecord[]>(() =>
    loadLocalSavedToys()
  );
  const [refreshingToyTelemetry, setRefreshingToyTelemetry] = useState(false);

  const handleRefreshToyTelemetry = useCallback(async () => {
    setRefreshingToyTelemetry(true);
    try {
      const snap = await pollToyTelemetry(toyRef.current);
      setToy((prev) => ({
        ...prev,
        gattReady: snap.gattReady,
        batteryLevel: snap.batteryLevel,
        signalRssiDbm: snap.signalRssiDbm,
        linkLatencyMs: snap.linkLatencyMs,
        signalQuality: snap.signalQuality,
        linkTransport: snap.linkTransport,
        telemetryUpdatedAt: snap.telemetryUpdatedAt,
        lastCommandAt: snap.lastCommandAt,
        lastCommandBytesHex: snap.lastCommandBytesHex,
        lastWriteError: snap.lastWriteError,
        commandFormat: snap.commandFormat,
        characteristicUuid: snap.characteristicUuid || prev.characteristicUuid,
        availableCharUuids: snap.availableCharUuids,
      }));
    } finally {
      setRefreshingToyTelemetry(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToyTelemetry((snap) => {
      setToy((prev) => ({
        ...prev,
        gattReady: snap.gattReady,
        batteryLevel: snap.batteryLevel,
        signalRssiDbm: snap.signalRssiDbm,
        linkLatencyMs: snap.linkLatencyMs,
        signalQuality: snap.signalQuality,
        linkTransport: snap.linkTransport,
        telemetryUpdatedAt: snap.telemetryUpdatedAt,
        lastCommandAt: snap.lastCommandAt,
        lastCommandBytesHex: snap.lastCommandBytesHex,
        lastWriteError: snap.lastWriteError,
        commandFormat: snap.commandFormat,
        characteristicUuid: snap.characteristicUuid || prev.characteristicUuid,
        availableCharUuids: snap.availableCharUuids,
      }));
    });
    const interval = window.setInterval(() => {
      if (hasActiveBleToyGatt()) {
        void pollToyTelemetry(toyRef.current);
      }
    }, 15000);
    return () => {
      unsubscribe();
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    try {
      const prefs: ToyFeaturePrefs = {
        autoSyncVideo: toyAutoSyncVideo,
        syncAiChats: toySyncAiChats,
        syncSolo: toySyncSolo,
        allowPartnerRemote: toyAllowPartnerRemote,
      };
      window.localStorage.setItem('wmd_toy_features_v1', JSON.stringify(prefs));
    } catch {
      // Ignore storage error
    }
  }, [toyAutoSyncVideo, toySyncAiChats, toySyncSolo, toyAllowPartnerRemote]);

  // Silently re-establish BLE GATT link to remembered S9 Ultra / smartwatch & Bluetooth toy on launch
  useEffect(() => {
    let cancelled = false;
    const savedWatch = loadRememberedWatchConfig();
    if (savedWatch && isWebBluetoothSupported()) {
      void autoReconnectSavedBleWatch(savedWatch.name).then((reconnected) => {
        if (!cancelled && reconnected) {
          setWatch(reconnected);
        }
      });
    }
    const savedToy = loadActiveToyState();
    if (savedToy && isToyWebBluetoothSupported()) {
      void autoReconnectSavedBleToy(savedToy.name).then((reconnectedToy) => {
        if (!cancelled && reconnectedToy) {
          setToy((prev) => ({
            ...reconnectedToy,
            activeToyId: prev.activeToyId || reconnectedToy.activeToyId,
            onlineRegistered: prev.onlineRegistered,
          }));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically bind connected Bluetooth earbuds (never watch speaker) on boot & devicechange
  const earbudIdRef = useRef(earbud.deviceId);
  earbudIdRef.current = earbud.deviceId;
  useEffect(() => {
    let active = true;
    const syncPreferredEarbuds = async () => {
      const outputs = await listAudioOutputDevices();
      if (!active || outputs.length === 0) return;
      const preferred = findPreferredEarbudOutput(outputs);
      if (!preferred) return;

      const currentStillPresent = outputs.some((o) => o.deviceId === earbudIdRef.current);
      if (earbudIdRef.current === 'default' || !currentStillPresent) {
        setEarbud((prev) => ({
          ...prev,
          connected: true,
          deviceId: preferred.deviceId,
          label: preferred.label,
        }));
        if (audioHapticEngine.isSinkSelectionSupported()) {
          void audioHapticEngine.setAudioSink(preferred.deviceId);
        }
      }
    };

    void syncPreferredEarbuds();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (md && typeof md.addEventListener === 'function') {
      const onDeviceChange = () => {
        void syncPreferredEarbuds();
      };
      md.addEventListener('devicechange', onDeviceChange);
      return () => {
        active = false;
        md.removeEventListener('devicechange', onDeviceChange);
      };
    }
    return () => {
      active = false;
    };
  }, []);

  // WebSocket Partner Room State
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [roomId, setRoomId] = useState(initialBoot.room);
  const [userName, setUserName] = useState('You');
  const [selfId, setSelfId] = useState<string | null>(null);
  const [members, setMembers] = useState<PartnerMember[]>([]);
  const [roomMessages, setRoomMessages] = useState<RoomChatMessage[]>([]);
  const [broadcastAudioToPartner, setBroadcastAudioToPartner] = useState(false);
  const [lastReceivedNote, setLastReceivedNote] = useState<string | null>(null);
  const [syncVideoWithPartner, setSyncVideoWithPartner] = useState(false);
  const [remoteVideoCommand, setRemoteVideoCommand] = useState<{
    action: 'play' | 'pause' | 'seek';
    currentTime: number;
    seq: number;
  } | null>(null);

  // Subscription & Add-On State (token kept strictly in React memory)
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [addOns, setAddOns] = useState<AddOnPackage[]>([]);
  const [session, setSession] = useState<SubscriptionSession>({
    planId: 'free',
    active: false,
    addOnImageUnlocked: false,
    addOnVideoUnlocked: true,
    videoSecondsUsedThisWeek: 0,
    videoSecondsWeeklyLimit: 20,
    currentWeekNumber: getCurrentWeekOfYear(),
    expiresAt: null,
    token: null,
  });

  // Fetch subscription plans and add-ons on mount
  useEffect(() => {
    void fetch('/api/subscription/plans')
      .then((r) => r.json())
      .then(
        (data: {
          plans?: SubscriptionPlan[];
          addOns?: AddOnPackage[];
          currentWeekNumber?: number;
        }) => {
          if (Array.isArray(data.plans)) setPlans(data.plans);
          if (Array.isArray(data.addOns)) setAddOns(data.addOns);
          if (typeof data.currentWeekNumber === 'number') {
            setSession((prev) => ({
              ...prev,
              currentWeekNumber: data.currentWeekNumber!,
            }));
          }
        }
      )
      .catch(() => {
        // Ignore transient offline error
      });
  }, []);

  // Refs for 60fps loop access without tearing down subscription
  const watchRef = useRef(watch);
  watchRef.current = watch;
  const vibrateRef = useRef(vibrateEnabled);
  vibrateRef.current = vibrateEnabled;
  const broadcastAudioRef = useRef(broadcastAudioToPartner);
  broadcastAudioRef.current = broadcastAudioToPartner;
  const toyRef = useRef(toy);
  toyRef.current = toy;
  const toyEnabledRef = useRef(toyEnabled);
  toyEnabledRef.current = toyEnabled;
  const toyIntensityRef = useRef(toyIntensityScale);
  toyIntensityRef.current = toyIntensityScale;
  const toyAutoSyncVideoRef = useRef(toyAutoSyncVideo);
  toyAutoSyncVideoRef.current = toyAutoSyncVideo;
  const toySyncAiChatsRef = useRef(toySyncAiChats);
  toySyncAiChatsRef.current = toySyncAiChats;
  const toySyncSoloRef = useRef(toySyncSolo);
  toySyncSoloRef.current = toySyncSolo;
  const toyAllowPartnerRef = useRef(toyAllowPartnerRemote);
  toyAllowPartnerRef.current = toyAllowPartnerRemote;
  const lastWsPulseSentRef = useRef(0);
  const lastToyUiSyncRef = useRef(0);
  const lastToyUiValRef = useRef(0);

  // Subscribe to Web Audio -> Haptic frame engine (Smartwatch + Bluetooth Toy auto-sync)
  useEffect(() => {
    const unsubscribe = audioHapticEngine.subscribe((nextFrame) => {
      setFrame(nextFrame);
      dispatchWatchHaptic(
        nextFrame.intensity,
        nextFrame.frequencyHz,
        watchRef.current.platformBridge,
        vibrateRef.current,
        audioHapticEngine.getHapticDelayMs()
      );

      // Drive Bluetooth Toy (LoveSpouse / Lovense / We-Vibe / Generic BLE) across Video, AI Chats, Solo & Control
      const activeToy = toyRef.current;
      const modeAllowed =
        nextFrame.sourceMode === 'video'
          ? toyAutoSyncVideoRef.current
          : nextFrame.sourceMode === 'chat'
          ? toySyncAiChatsRef.current
          : nextFrame.sourceMode === 'solo'
          ? toySyncSoloRef.current
          : toyAllowPartnerRef.current;

      if (activeToy.connected && toyEnabledRef.current && modeAllowed) {
        // Prefer unscaled burst intensity (AI chat, partner control, touch sculptor) so watch slider never dims the toy
        const activeBurstRaw = audioHapticEngine.getActiveBurstIntensity();
        const rawEnergy =
          activeBurstRaw !== null
            ? activeBurstRaw
            : Math.min(
                100,
                Math.round(nextFrame.subBassEnergy * 0.72 + nextFrame.midEnergy * 0.28)
              );
        const toyLevel = Math.min(
          100,
          Math.round((rawEnergy * toyIntensityRef.current) / 100)
        );
        const sentLevel = dispatchToyPulse(
          toyLevel,
          nextFrame.frequencyHz,
          activeToy.protocol
        );
        const now = performance.now();
        if (
          now - lastToyUiSyncRef.current >= 140 &&
          Math.abs(sentLevel - lastToyUiValRef.current) >= 3
        ) {
          lastToyUiSyncRef.current = now;
          lastToyUiValRef.current = sentLevel;
          setToy((prev) => (prev.currentOutput === sentLevel ? prev : { ...prev, currentOutput: sentLevel }));
        }
      }

      if (
        broadcastAudioRef.current &&
        nextFrame.intensity > 5 &&
        wsRef.current?.readyState === WebSocket.OPEN
      ) {
        const now = performance.now();
        if (now - lastWsPulseSentRef.current >= 70) {
          lastWsPulseSentRef.current = now;
          wsRef.current.send(
            JSON.stringify({
              type: 'haptic:pulse',
              intensity: nextFrame.intensity,
              frequencyHz: nextFrame.frequencyHz,
              pattern: nextFrame.pattern,
              sourceMode: nextFrame.sourceMode,
            })
          );
        }
      }
    });
    return unsubscribe;
  }, []);

  // Forward live toy relay frames to paired WebSocket room when partner remote is enabled
  useEffect(() => {
    setToyRelaySender((intensity, frequencyHz, protocol) => {
      if (
        toyAllowPartnerRef.current &&
        wsRef.current?.readyState === WebSocket.OPEN
      ) {
        wsRef.current.send(
          JSON.stringify({
            type: 'toy:pulse',
            intensity,
            frequencyHz,
            protocol,
          })
        );
      }
    });
    return () => setToyRelaySender(null);
  }, []);

  const watchCodeRef = useRef(watchCode);
  watchCodeRef.current = watchCode;

  // Forward live haptic frames to QR-linked smartwatch when active
  useEffect(() => {
    setWatchQrPulseSender((intensity, frequencyHz) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'watch:pulse',
            watchCode: watchCodeRef.current,
            intensity,
            frequencyHz,
          })
        );
      }
    });
    return () => setWatchQrPulseSender(null);
  }, []);

  // Connect & auto-reconnect WebSocket room & watch QR relay
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | undefined;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsConnected(true);
        if (watchPairReceiverCode) {
          socket.send(
            JSON.stringify({
              type: 'watch:join',
              watchCode: watchPairReceiverCode,
              watchName: watchPairReceiverName,
            })
          );
          return;
        }
        socket.send(
          JSON.stringify({
            type: 'watch:host',
            watchCode: watchCodeRef.current,
          })
        );
        socket.send(
          JSON.stringify({
            type: 'room:join',
            roomId,
            name: userName,
            platform,
            watchConnected: watchRef.current.connected,
            earbudConnected: earbud.connected,
            watchName: watchRef.current.name,
            earbudName: earbud.label,
          })
        );
      };

      socket.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (msg.type === 'watch:paired') {
          const pairedCode = String(msg.watchCode || watchCodeRef.current);
          const pairedName = String(msg.watchName || 'QR Paired Smartwatch');
          const nextWatch: WatchDeviceState = {
            connected: true,
            name: pairedName,
            platformBridge: 'qr-watch-link',
            batteryLevel: null,
            firmwareNote: `Vibration Only · QR Linked (${pairedCode})`,
            watchPairCode: pairedCode,
          };
          saveRememberedWatchConfig(nextWatch);
          setWatch(nextWatch);
        } else if (msg.type === 'watch:disconnected') {
          setWatch((prev) =>
            prev.platformBridge === 'qr-watch-link'
              ? {
                  connected: false,
                  name: 'Smartwatch Bridge',
                  platformBridge: 'virtual-wrist',
                  batteryLevel: null,
                  firmwareNote: 'QR watch link disconnected',
                }
              : prev
          );
        } else if (msg.type === 'watch:pulse') {
          setLastWatchReceiverPulse({
            intensity: Number(msg.intensity) || 0,
            frequencyHz: Number(msg.frequencyHz) || 60,
            timestamp: Number(msg.timestamp) || Date.now(),
          });
        } else if (msg.type === 'room:joined') {
          setSelfId(typeof msg.selfId === 'string' ? msg.selfId : null);
          if (Array.isArray(msg.members)) setMembers(msg.members as PartnerMember[]);
          if (Array.isArray(msg.messages)) setRoomMessages(msg.messages as RoomChatMessage[]);
        } else if (msg.type === 'room:presence') {
          if (Array.isArray(msg.members)) setMembers(msg.members as PartnerMember[]);
        } else if (msg.type === 'haptic:pulse') {
          const intensity = Number(msg.intensity) || 0;
          const hz = Number(msg.frequencyHz) || 60;
          const pattern = (msg.pattern as PulsePattern) || 'wave';
          const senderName = String(msg.senderName || 'Partner');
          audioHapticEngine.setSourceMode('control');
          audioHapticEngine.triggerManualPulse(intensity, hz, pattern, 320, false);
          if (toyRef.current.connected && toyEnabledRef.current && toyAllowPartnerRef.current) {
            const scaledToy = Math.round((intensity * toyIntensityRef.current) / 100);
            dispatchToyPulse(scaledToy, hz, toyRef.current.protocol, true);
            setToy((prev) => ({ ...prev, currentOutput: scaledToy }));
          }
          setLastReceivedNote(`Receiving ${intensity}% · ${hz} Hz from ${senderName}`);
        } else if (msg.type === 'toy:pulse') {
          if (toyRef.current.connected && toyEnabledRef.current && toyAllowPartnerRef.current) {
            const incomingIntensity = Number(msg.intensity) || 0;
            const hz = Number(msg.frequencyHz) || 65;
            const scaled = Math.min(
              100,
              Math.round((incomingIntensity * toyIntensityRef.current) / 100)
            );
            dispatchToyPulse(scaled, hz, toyRef.current.protocol, true);
            setToy((prev) => ({ ...prev, currentOutput: scaled }));
          }
        } else if (msg.type === 'chat:message') {
          const incoming = msg.message as RoomChatMessage | undefined;
          if (!incoming) return;
          setRoomMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
          if (incoming.attachedPulse && incoming.senderId !== selfId) {
            audioHapticEngine.setSourceMode('chat');
            audioHapticEngine.triggerManualPulse(
              incoming.attachedPulse.intensity,
              incoming.attachedPulse.baseHz,
              incoming.attachedPulse.pattern,
              950,
              false
            );
          }
        } else if (msg.type === 'video:sync') {
          setRemoteVideoCommand({
            action: (msg.action as 'play' | 'pause' | 'seek') || 'seek',
            currentTime: Number(msg.currentTime) || 0,
            seq: Date.now(),
          });
        }
      };

      socket.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2200);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
    // Only reconnect lifecycle on mount; room switches emit room:join directly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-host watch QR code whenever regenerated
  useEffect(() => {
    if (!watchPairReceiverCode && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'watch:host',
          watchCode,
        })
      );
    }
  }, [watchCode, watchPairReceiverCode]);

  // Push device status changes to room members
  useEffect(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'device:status',
          watchConnected: watch.connected,
          earbudConnected: earbud.connected,
          watchName: watch.name,
          earbudName: earbud.label,
        })
      );
    }
  }, [watch.connected, watch.name, earbud.connected, earbud.label]);

  const handleJoinRoom = useCallback(
    (nextRoomId: string, nextName: string) => {
      const cleanedRoom = nextRoomId.trim().toUpperCase() || 'WMD-4821';
      const cleanedName = nextName.trim() || 'Partner';
      setRoomId(cleanedRoom);
      setUserName(cleanedName);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'room:join',
            roomId: cleanedRoom,
            name: cleanedName,
            platform,
            watchConnected: watch.connected,
            earbudConnected: earbud.connected,
            watchName: watch.name,
            earbudName: earbud.label,
          })
        );
      }
    },
    [platform, watch.connected, watch.name, earbud.connected, earbud.label]
  );

  const handlePlayTrack = (track: SoundscapeTrack) => {
    audioHapticEngine.setSourceMode('solo');
    audioHapticEngine.startSynthSoundscape(track.synthPreset, track.bpm, track.baseHz);
    setActiveTrackId(track.id);
    setIsPlaying(true);
  };

  const handleStopPlayback = () => {
    audioHapticEngine.stopAllSources();
    setIsPlaying(false);
  };

  const handleChangeCurve = (nextCurve: ConversionCurve) => {
    setCurve(nextCurve);
    audioHapticEngine.setConversionCurve(nextCurve);
  };

  const handleChangeWatchIntensity = (val: number) => {
    setWatchIntensityScale(val);
    audioHapticEngine.setWatchIntensityScale(val);
  };

  const handleChangeEarbudVolume = (val: number) => {
    setEarbudVolume(val);
    setEarbud((prev) => ({ ...prev, volume: val }));
    audioHapticEngine.setEarbudVolume(val);
  };

  const handleUpdateEarbud = (next: EarbudDeviceState) => {
    setEarbud(next);
    audioHapticEngine.setEarbudBalance(next.balance);
  };

  const resolveCurrentSourceMode = () =>
    activeMode === 'membership'
      ? 'solo'
      : activeMode === 'chats'
      ? 'chat'
      : activeMode;

  const handleTestWatchVibration = () => {
    audioHapticEngine.setSourceMode(resolveCurrentSourceMode());
    audioHapticEngine.triggerManualPulse(85, 62, 'heartbeat', 750, false);
    if (watchRef.current.platformBridge === 'companion-app-cobind') {
      triggerCompanionTestAlert(85, 62);
    }
  };

  const handleTestEarbudAudio = () => {
    audioHapticEngine.playEarbudAudioChime();
  };

  const handleTestDualSync = () => {
    audioHapticEngine.setSourceMode(resolveCurrentSourceMode());
    audioHapticEngine.triggerManualPulse(85, 68, 'heartbeat', 700, false);
    if (watchRef.current.platformBridge === 'companion-app-cobind') {
      triggerCompanionTestAlert(85, 68);
    }
    audioHapticEngine.playEarbudAudioChime();
  };

  const handleAutoSyncS9Ultra = async () => {
    if (isWebBluetoothSupported()) {
      try {
        const paired = await scanAndPairS9Ultra({
          watchPairCode: watchRef.current.watchPairCode || watchCodeRef.current,
          macAddress: watchRef.current.macAddress,
        } as Parameters<typeof scanAndPairS9Ultra>[0]);
        setWatch(paired);
        handleCompleteWatchOnboarding();
        audioHapticEngine.triggerManualPulse(80, 62, 'heartbeat', 550, false);
        return;
      } catch {
        // Fallback to S9 Ultra basic-app co-bind if watch is held by Wearfit Pro / FitPro / Laxasfit
      }
    }
    const alertsReady =
      isWatchAlertPermissionGranted() || (await requestWatchAlertPermission());
    const synced = autoSyncS9UltraFallback({
      basicApp: watchRef.current.companionApp || 'Wearfit Pro / MActive',
      watchPairCode: watchRef.current.watchPairCode || watchCodeRef.current,
      macAddress: watchRef.current.macAddress,
      enablePeakAlerts: alertsReady,
    });
    setWatch(synced);
    handleCompleteWatchOnboarding();
    audioHapticEngine.triggerManualPulse(80, 62, 'heartbeat', 550, false);
    if (synced.peakAlertBridge) {
      triggerCompanionTestAlert(80, 62);
    }
  };

  const handleSendPartnerPulse = useCallback(
    (intensity: number, frequencyHz: number, pattern: PulsePattern) => {
      audioHapticEngine.setSourceMode('control');
      audioHapticEngine.triggerManualPulse(intensity, frequencyHz, pattern, 260, false);

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'haptic:pulse',
            intensity,
            frequencyHz,
            pattern,
            sourceMode: 'control',
          })
        );
      }
    },
    []
  );

  const handleSendRoomMessage = (text: string, attachedPulse?: SuggestedPulse) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'chat:send',
          id: generateClientId('msg'),
          text,
          attachedPulse,
        })
      );
    }
  };

  const handlePlaySuggestedPulse = (pulse: SuggestedPulse) => {
    audioHapticEngine.setSourceMode('chat');
    audioHapticEngine.triggerManualPulse(
      pulse.intensity,
      pulse.baseHz,
      pulse.pattern,
      1400,
      false
    );
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'haptic:pulse',
          intensity: pulse.intensity,
          frequencyHz: pulse.baseHz,
          pattern: pulse.pattern,
          sourceMode: 'chat',
        })
      );
    }
  };

  const handleEmitVideoSync = (action: 'play' | 'pause' | 'seek', currentTime: number) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'video:sync',
          action,
          currentTime,
        })
      );
    }
  };

  const handleActivatePlan = async (planId: PlanTierId) => {
    if (planId === 'lifetime' && !ageVerified18Plus) {
      setAgeVerified18Plus(false);
      return;
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session.token) {
      headers.Authorization = `Bearer ${session.token}`;
    }
    const res = await fetch('/api/subscription/activate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId, ageVerified18Plus }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as SubscriptionSession;
    setSession(data);
  };

  const handleActivateAddOn = async (addOnId: AddOnId) => {
    if (!ageVerified18Plus) {
      setAgeVerified18Plus(false);
      return;
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session.token) {
      headers.Authorization = `Bearer ${session.token}`;
    }
    const res = await fetch('/api/subscription/activate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ addOnId, ageVerified18Plus }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as SubscriptionSession;
    setSession(data);
  };

  const handleTestToyPulse = useCallback((intensity = 72) => {
    const clamped = Math.max(10, Math.min(100, Math.round(intensity)));
    dispatchToyPulse(clamped, 75, toyRef.current.protocol, true);
    setToy((prev) => ({ ...prev, currentOutput: clamped }));
    window.setTimeout(() => {
      dispatchToyPulse(0, 48, toyRef.current.protocol, true);
      setToy((prev) => ({ ...prev, currentOutput: 0 }));
    }, 650);
  }, []);

  const handleStopToy = useCallback(() => {
    emergencyStopToy(toyRef.current.protocol);
    setToy((prev) => ({ ...prev, currentOutput: 0 }));
  }, []);

  const handleToyConnectedGoToVideo = useCallback((nextToy: ToyConnectionState) => {
    setToy(nextToy);
    setToyEnabled(true);
    setToyAutoSyncVideo(true);
    setDevicesOpen(false);
    setToysOpen(false);
    setActiveMode('video');
    setVideoPickerSignal((n) => n + 1);
  }, []);

  const handleRegisterToy = useCallback(
    async (
      input: Omit<RegisteredToyRecord, 'uid' | 'createdAt' | 'updatedAt' | 'onlineSynced'>
    ) => {
      if (firebaseUser && isUserContactVerified(firebaseUser)) {
        const saved = await registerToyOnline(firebaseUser, input);
        setRegisteredToys((prev) => {
          const next = [saved, ...prev.filter((t) => t.id !== saved.id)];
          saveLocalSavedToys(next);
          return next;
        });
      } else {
        const localRecord: RegisteredToyRecord = {
          ...input,
          uid: 'local',
          updatedAt: Date.now(),
          onlineSynced: false,
        };
        setRegisteredToys((prev) => {
          const next = [localRecord, ...prev.filter((t) => t.id !== localRecord.id)];
          saveLocalSavedToys(next);
          return next;
        });
      }
    },
    [firebaseUser]
  );

  const handleUpdateRegisteredToy = useCallback(
    async (
      toyId: string,
      patch: Partial<
        Pick<RegisteredToyRecord, 'intensityCap' | 'autoSyncVideo' | 'remotePartnerAllowed'>
      >
    ) => {
      setRegisteredToys((prev) => {
        const next = prev.map((item) =>
          item.id === toyId ? { ...item, ...patch, updatedAt: Date.now() } : item
        );
        saveLocalSavedToys(next);
        return next;
      });
      if (toyRef.current.activeToyId === toyId) {
        if (patch.intensityCap !== undefined) setToyIntensityScale(patch.intensityCap);
        if (patch.autoSyncVideo !== undefined) setToyAutoSyncVideo(patch.autoSyncVideo);
        if (patch.remotePartnerAllowed !== undefined) {
          setToyAllowPartnerRemote(patch.remotePartnerAllowed);
        }
      }
      if (firebaseUser && isUserContactVerified(firebaseUser)) {
        await updateRegisteredToyOnline(firebaseUser, toyId, patch);
      }
    },
    [firebaseUser]
  );

  const handleDeleteRegisteredToy = useCallback(
    async (toyId: string) => {
      setRegisteredToys((prev) => {
        const next = prev.filter((item) => item.id !== toyId);
        saveLocalSavedToys(next);
        return next;
      });
      if (firebaseUser && isUserContactVerified(firebaseUser)) {
        await deleteRegisteredToyOnline(firebaseUser, toyId);
      }
    },
    [firebaseUser]
  );

  const partnerConnected = members.some((m) => m.id !== selfId);

  if (watchPairReceiverCode) {
    return (
      <>
        <WatchReceiverView
          watchCode={watchPairReceiverCode}
          watchName={watchPairReceiverName}
          onChangeWatchName={(nextName) => {
            setWatchPairReceiverName(nextName);
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'watch:join',
                  watchCode: watchPairReceiverCode,
                  watchName: nextName,
                })
              );
            }
          }}
          wsConnected={wsConnected}
          lastPulse={lastWatchReceiverPulse}
          onExitReceiverMode={() => {
            setWatchPairReceiverCode(null);
            if (typeof window !== 'undefined') {
              const nextUrl = new URL(window.location.href);
              nextUrl.searchParams.delete('watchPair');
              nextUrl.searchParams.delete('watch');
              nextUrl.searchParams.delete('watchName');
              window.history.replaceState({}, '', nextUrl.toString());
            }
          }}
        />
        <AgeGateModal open={!ageVerified18Plus} onConfirm18Plus={handleConfirm18Plus} />
      </>
    );
  }

  const isAccountVerified = Boolean(firebaseUser && isUserContactVerified(firebaseUser));
  const needsMandatoryAuth =
    ageVerified18Plus && watchOnboardingDone && authReady && !isAccountVerified;
  const useHorizontalGrid =
    orientationMode === 'horizontal' ||
    (orientationMode === 'auto' && isLandscapeViewport);
  const useVerticalGrid = orientationMode === 'vertical';

  return (
    <div
      data-orientation-mode={orientationMode}
      className="min-h-screen bg-[#0D0C0F] text-[#F5F2EE] pb-24 landscape:pb-16 md:pb-12"
    >
      <TopBar
        activeMode={activeMode}
        onSelectMode={setActiveMode}
        onOpenDevices={() => setDevicesOpen(true)}
        onOpenToys={() => setToysOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
        accountVerified={isAccountVerified}
        accountLabel={accountProfile?.displayName || firebaseUser?.displayName || undefined}
        dualLinkActive={watch.connected && earbud.connected}
        toyConnected={toy.connected}
      />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <CoupleHeroStrip
          activeMode={activeMode}
          onSelectMode={setActiveMode}
          roomId={roomId}
          members={members}
          selfId={selfId}
          wsConnected={wsConnected}
          onSendQuickHeartbeat={() => handleSendPartnerPulse(78, 54, 'heartbeat')}
          platform={platform}
          watchConnected={watch.connected}
          earbudConnected={earbud.connected}
          onOpenQr={() => setQrOpen(true)}
          onOpenInstall={() => setInstallOpen(true)}
        />

        <div
          className={`grid gap-6 items-start ${
            useVerticalGrid
              ? 'grid-cols-1'
              : useHorizontalGrid
              ? 'grid-cols-12'
              : 'grid-cols-1 landscape:grid-cols-12 lg:grid-cols-12'
          }`}
        >
          {/* Primary Active Mode Workspace */}
          <div
            className={
              useVerticalGrid
                ? ''
                : useHorizontalGrid
                ? 'col-span-7 lg:col-span-8'
                : 'landscape:col-span-7 lg:col-span-8'
            }
          >
            {activeMode === 'solo' && (
              <SoloModeView
                frame={frame}
                activeTrackId={activeTrackId}
                isPlaying={isPlaying}
                onPlayTrack={handlePlayTrack}
                onStopPlayback={handleStopPlayback}
                curve={curve}
                onChangeCurve={handleChangeCurve}
                planId={session.planId}
                session={session}
                onActivatePlan={handleActivatePlan}
                onActivateAddOn={handleActivateAddOn}
                onPlaySuggestedPulse={handlePlaySuggestedPulse}
                onOpenMembership={() => setActiveMode('membership')}
                watch={watch}
                earbud={earbud}
                onUpdateEarbud={handleUpdateEarbud}
                onSelectAudioSink={async (id) => {
                  await audioHapticEngine.setAudioSink(id);
                }}
                earbudVolume={earbudVolume}
                onChangeEarbudVolume={handleChangeEarbudVolume}
                watchIntensityScale={watchIntensityScale}
                onChangeWatchIntensity={handleChangeWatchIntensity}
                onTestWatchVibration={handleTestWatchVibration}
                onTestEarbudAudio={handleTestEarbudAudio}
                onOpenWatchBluetooth={() => {
                  setWatchModalTab('bluetooth');
                  setWatchQrModalOpen(true);
                }}
                toy={toy}
                toyEnabled={toyEnabled}
                toyIntensityScale={toyIntensityScale}
                onChangeToyIntensity={setToyIntensityScale}
                toySyncSolo={toySyncSolo}
                onToggleToySyncSolo={setToySyncSolo}
                toySyncAiChats={toySyncAiChats}
                onOpenToys={() => setToysOpen(true)}
                onTestToyPulse={handleTestToyPulse}
                onStopToy={handleStopToy}
              />
            )}

            {activeMode === 'control' && (
              <ControlModeView
                roomId={roomId}
                onJoinRoom={handleJoinRoom}
                userName={userName}
                wsConnected={wsConnected}
                members={members}
                selfId={selfId}
                broadcastAudioToPartner={broadcastAudioToPartner}
                onToggleBroadcastAudio={setBroadcastAudioToPartner}
                onSendPartnerPulse={handleSendPartnerPulse}
                lastReceivedNote={lastReceivedNote}
                planId={session.planId}
                onOpenMembership={() => setActiveMode('membership')}
                onOpenQr={() => setQrOpen(true)}
                toy={toy}
                toyEnabled={toyEnabled}
                toyIntensityScale={toyIntensityScale}
                onChangeToyIntensity={setToyIntensityScale}
                toyAllowPartnerRemote={toyAllowPartnerRemote}
                onToggleToyAllowPartnerRemote={setToyAllowPartnerRemote}
                onOpenToys={() => setToysOpen(true)}
                onStopToy={handleStopToy}
              />
            )}

            {activeMode === 'video' && (
              <VideoModeView
                frame={frame}
                planId={session.planId}
                session={session}
                onSessionUpdate={setSession}
                onOpenMembership={() => setActiveMode('membership')}
                syncWithPartner={syncVideoWithPartner}
                onToggleSyncWithPartner={setSyncVideoWithPartner}
                onEmitVideoSync={handleEmitVideoSync}
                remoteVideoCommand={remoteVideoCommand}
                watch={watch}
                earbud={earbud}
                onUpdateEarbud={handleUpdateEarbud}
                onSelectAudioSink={async (id) => {
                  await audioHapticEngine.setAudioSink(id);
                }}
                earbudVolume={earbudVolume}
                onChangeEarbudVolume={handleChangeEarbudVolume}
                watchIntensityScale={watchIntensityScale}
                onChangeWatchIntensity={handleChangeWatchIntensity}
                onOpenWatchQr={() => {
                  setWatchModalTab('show');
                  setWatchQrModalOpen(true);
                }}
                onOpenDevices={() => setDevicesOpen(true)}
                onOpenToys={() => setToysOpen(true)}
                onTestWatchVibration={handleTestWatchVibration}
                onTestEarbudAudio={handleTestEarbudAudio}
                toy={toy}
                toyEnabled={toyEnabled}
                onToggleToyEnabled={setToyEnabled}
                toyIntensityScale={toyIntensityScale}
                onChangeToyIntensity={setToyIntensityScale}
                toyAutoSyncVideo={toyAutoSyncVideo}
                onToggleToyAutoSyncVideo={setToyAutoSyncVideo}
                onTestToyPulse={handleTestToyPulse}
                onStopToy={handleStopToy}
                videoPickerSignal={videoPickerSignal}
                onRefreshToyTelemetry={() => void handleRefreshToyTelemetry()}
                refreshingToyTelemetry={refreshingToyTelemetry}
              />
            )}

            {activeMode === 'chats' && (
              <ChatsView
                roomId={roomId}
                selfId={selfId}
                roomMessages={roomMessages}
                onSendRoomMessage={handleSendRoomMessage}
                onPlayPulse={handlePlaySuggestedPulse}
                partnerConnected={partnerConnected}
                planId={session.planId}
                session={session}
                onActivateAddOn={handleActivateAddOn}
                onOpenMembership={() => setActiveMode('membership')}
                toy={toy}
                toyEnabled={toyEnabled}
                toyIntensityScale={toyIntensityScale}
                onChangeToyIntensity={setToyIntensityScale}
                toySyncAiChats={toySyncAiChats}
                onToggleToySyncAiChats={setToySyncAiChats}
                onOpenToys={() => setToysOpen(true)}
                onStopToy={handleStopToy}
              />
            )}

            {activeMode === 'membership' && (
              <MembershipView
                plans={plans}
                addOns={addOns}
                session={session}
                onActivatePlan={handleActivatePlan}
                onActivateAddOn={handleActivateAddOn}
                onOpenInstall={() => setInstallOpen(true)}
                onOpenVideo={() => setActiveMode('video')}
              />
            )}
          </div>

          {/* Persistent Smartwatch + Earbuds Dual-Link Telemetry Sidebar */}
          <div
            className={
              useVerticalGrid
                ? ''
                : useHorizontalGrid
                ? 'col-span-5 sticky top-20 lg:col-span-4 lg:top-24'
                : 'landscape:col-span-5 landscape:sticky landscape:top-20 lg:col-span-4 lg:sticky lg:top-24'
            }
          >
            <WatchHapticVisualizer
              frame={frame}
              watch={watch}
              earbud={earbud}
              platform={platform}
              onChangePlatform={setPlatform}
              orientationMode={orientationMode}
              onChangeOrientationMode={handleChangeOrientationMode}
              watchIntensityScale={watchIntensityScale}
              onChangeWatchIntensity={handleChangeWatchIntensity}
              earbudVolume={earbudVolume}
              onChangeEarbudVolume={handleChangeEarbudVolume}
              onOpenDevices={() => setDevicesOpen(true)}
              onOpenToys={() => setToysOpen(true)}
              onOpenWatchQr={() => {
                setWatchModalTab('show');
                setWatchQrModalOpen(true);
              }}
              onOpenWatchBluetooth={() => {
                setWatchModalTab('bluetooth');
                setWatchQrModalOpen(true);
              }}
              onAutoSyncS9Ultra={() => void handleAutoSyncS9Ultra()}
              onOpenInstall={() => setInstallOpen(true)}
              onTestWatchVibration={handleTestWatchVibration}
              onTestEarbudAudio={handleTestEarbudAudio}
              toy={toy}
              toyEnabled={toyEnabled}
              toyIntensityScale={toyIntensityScale}
              onChangeToyIntensity={setToyIntensityScale}
            />
          </div>
        </div>
      </main>

      <MobileBottomNav activeMode={activeMode} onSelectMode={setActiveMode} />

      <OfflineIndicator />

      <DeviceBridgeModal
        open={devicesOpen}
        onClose={() => setDevicesOpen(false)}
        watch={watch}
        onUpdateWatch={setWatch}
        earbud={earbud}
        onUpdateEarbud={handleUpdateEarbud}
        onSelectAudioSink={async (id) => {
          await audioHapticEngine.setAudioSink(id);
        }}
        vibrateEnabled={vibrateEnabled}
        onToggleVibrate={setVibrateEnabled}
        platform={platform}
        onTestWatchVibration={handleTestWatchVibration}
        onTestEarbudAudio={handleTestEarbudAudio}
        onTestDualSync={handleTestDualSync}
        onOpenQr={() => setQrOpen(true)}
        onOpenWatchQr={() => {
          setWatchModalTab('show');
          setWatchQrModalOpen(true);
        }}
        toy={toy}
        onOpenToys={() => {
          setDevicesOpen(false);
          setToysOpen(true);
        }}
        onToyConnectedGoToVideo={handleToyConnectedGoToVideo}
      />

      <ToyBridgeModal
        open={toysOpen}
        onClose={() => setToysOpen(false)}
        toy={toy}
        onUpdateToy={setToy}
        onToyConnectedGoToVideo={handleToyConnectedGoToVideo}
        toyEnabled={toyEnabled}
        onToggleToyEnabled={setToyEnabled}
        toyIntensityScale={toyIntensityScale}
        onChangeToyIntensity={setToyIntensityScale}
        toyAutoSyncVideo={toyAutoSyncVideo}
        onToggleToyAutoSyncVideo={setToyAutoSyncVideo}
        toySyncAiChats={toySyncAiChats}
        onToggleToySyncAiChats={setToySyncAiChats}
        toySyncSolo={toySyncSolo}
        onToggleToySyncSolo={setToySyncSolo}
        toyAllowPartnerRemote={toyAllowPartnerRemote}
        onToggleToyAllowPartnerRemote={setToyAllowPartnerRemote}
        registeredToys={registeredToys}
        onlineSyncAvailable={isAccountVerified}
        onRegisterToy={handleRegisterToy}
        onUpdateRegisteredToy={handleUpdateRegisteredToy}
        onDeleteRegisteredToy={handleDeleteRegisteredToy}
        onTestToyPulse={handleTestToyPulse}
        onOpenAccount={() => {
          setToysOpen(false);
          setAccountModalOpen(true);
        }}
        onNavigateMode={(mode) => setActiveMode(mode)}
        onRefreshToyTelemetry={() => void handleRefreshToyTelemetry()}
        refreshingToyTelemetry={refreshingToyTelemetry}
      />

      <QrPairingModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        roomId={roomId}
        userName={userName}
        onJoinRoom={handleJoinRoom}
      />

      <InstallAppModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        selectedPlatform={platform}
        onSelectPlatform={setPlatform}
        ageVerified18Plus={ageVerified18Plus}
        onRequireAgeGate={() => {
          setInstallOpen(false);
          setAgeVerified18Plus(false);
        }}
      />

      {/* Priority Step 1: Smartwatch QR or Bluetooth Pairing Before Entering Main Workspace */}
      <SmartwatchQrModal
        open={(ageVerified18Plus && !watchOnboardingDone) || watchQrModalOpen}
        isInitialOnboarding={!watchOnboardingDone}
        initialTab={watchModalTab}
        onClose={() => setWatchQrModalOpen(false)}
        watchCode={watchCode}
        onChangeWatchCode={setWatchCode}
        watch={watch}
        onUpdateWatch={setWatch}
        onTestWatchVibration={handleTestWatchVibration}
        onCompleteOnboarding={handleCompleteWatchOnboarding}
        onJoinPartnerRoom={(code) => handleJoinRoom(code, userName)}
      />

      {/* Step 2: Verified Email or Mobile Account Sign-Up / Sign-In */}
      <AccountAuthModal
        open={needsMandatoryAuth || accountModalOpen}
        isMandatoryOnboarding={needsMandatoryAuth}
        currentUser={firebaseUser}
        profile={accountProfile}
        onClose={() => setAccountModalOpen(false)}
        onVerifiedComplete={(prof) => {
          setAccountProfile(prof);
          setUserName(prof.displayName);
          setAccountModalOpen(false);
        }}
      />

      <AgeGateModal open={!ageVerified18Plus} onConfirm18Plus={handleConfirm18Plus} />
    </div>
  );
}
