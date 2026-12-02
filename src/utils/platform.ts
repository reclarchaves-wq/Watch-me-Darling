import type { OrientationMode, PlatformType } from '../types.ts';

export interface PlatformEditionMeta {
  id: PlatformType;
  label: string;
  shortLabel: string;
  osSpec: string;
  distribution: string;
  hapticPath: string;
  earbudPath: string;
  whyChoose: string[];
  installSteps: string[];
}

export const PLATFORM_EDITIONS: PlatformEditionMeta[] = [
  {
    id: 'pc',
    label: 'PC Edition (PWA)',
    shortLabel: 'PC',
    osSpec: 'Windows 10/11 · macOS · Linux Desktop',
    distribution: 'Installable Desktop PWA (Chrome / Edge)',
    hapticPath: 'Web Bluetooth GATT smartwatch direct link (Vibration Only)',
    earbudPath: 'Desktop USB / Bluetooth stereo audio sink routing',
    whyChoose: [
      'Standalone distraction-free desktop window pinned to your Taskbar or Dock (~2 MB footprint).',
      'Full Chrome/Edge selectAudioOutput() routing keeps music in earbuds while isolating your watch.',
      'Direct Web Bluetooth GATT + instant QR watch sync and offline Service Worker speed.',
    ],
    installSteps: [
      'Click "Install PC App" below (or the install icon in Chrome/Edge address bar).',
      'Pin Watch me Darling (18+) to your Taskbar or Dock for standalone window mode.',
      'Use Pair Devices -> Pair BLE Smartwatch while your earbuds handle system audio.',
    ],
  },
  {
    id: 'android-pc',
    label: 'Android PC (PWA / APK)',
    shortLabel: 'And-PC',
    osSpec: 'Chromebook · Windows WSA · Android Desktop / DeX',
    distribution: 'Installable Android Desktop WebAPK + APK Ready',
    hapticPath: 'BLE GATT Smartwatch + Android Desk Haptic Bridge',
    earbudPath: 'A2DP Bluetooth / USB-C Earbud audio output',
    whyChoose: [
      'Runs smoothly in horizontal widescreen mode on Chromebook, Samsung DeX, or Android tablets.',
      'Side-by-side cinema & remote couple touchpad stays responsive with adaptive grid layout.',
      'Choose instant WebAPK install or sideload the native Android APK for hardware permissions.',
    ],
    installSteps: [
      'Click "Install Android PC App" to add Watch me Darling (18+) to your Chromebook or DeX app drawer.',
      'Pair your smartwatch via BLE GATT or Auto Sync S9 Ultra for silent wrist pulses.',
      'Keep wireless earbuds connected for music, voice, and video sound.',
    ],
  },
  {
    id: 'ipad',
    label: 'Apple iPad (iOS 10.0+)',
    shortLabel: 'iPad 10+',
    osSpec: 'Apple iPad · iOS 10.0 through iPadOS 18',
    distribution: 'Safari Standalone Home Screen WebApp (152px iPad Icon)',
    hapticPath: 'Partner Room Sync + QR Watch Link / BLE Companion Bridge',
    earbudPath: 'AirPods / MFi Audio Output via iPad WebAudio',
    whyChoose: [
      'Works on Apple iPad from iOS 10.0 to iPadOS 18 without needing TestFlight or App Store approval.',
      'Expansive landscape split layout puts the live XY Couple Touchpad or Video Player beside your wrist telemetry.',
      'Zero Apple App Store commission on the ₱250 lifetime pass while keeping crisp AirPods stereo isolation.',
    ],
    installSteps: [
      'Open this page in Apple Safari on your iPad (iOS 10.0 or newer).',
      'Tap the Share icon (square with upward arrow) at the top-right toolbar.',
      'Tap "Add to Home Screen" — Watch me Darling launches full-screen as a native 18+ iPad app.',
    ],
  },
  {
    id: 'iphone',
    label: 'iPhone (Apple iOS)',
    shortLabel: 'iPhone',
    osSpec: 'Apple iPhone · iOS 10.0 – iOS 18 Safari',
    distribution: 'Safari Standalone Home Screen WebApp (180px Icon)',
    hapticPath: 'Wrist Pulse Telemetry + QR Watch / Companion Bridge',
    earbudPath: 'AirPods / Lightning / USB-C Earbuds Exclusive Audio',
    whyChoose: [
      'Launches full-screen from your iPhone Home Screen with zero Safari bars or App Store gatekeeping.',
      'Pairs effortlessly with AirPods for private music/video audio while syncing silent wrist pulses via QR or companion watch.',
      'Fast offline-ready shell, instant silent updates, and portrait/landscape adaptive controls.',
    ],
    installSteps: [
      'Open this page in Apple Safari on your iPhone.',
      'Tap the Share button at the bottom of Safari.',
      'Scroll down and tap "Add to Home Screen" to launch full-screen.',
    ],
  },
  {
    id: 'android-phone',
    label: 'Android Phone / APK',
    shortLabel: 'Android',
    osSpec: 'Android 7.0+ (API 24+) · S9 Ultra, WearOS & BLE Watches',
    distribution: 'Direct Android APK + Android Studio Project + WebAPK',
    hapticPath: 'BLE Smartwatch Vibration + Native Android navigator.vibrate',
    earbudPath: 'Bluetooth Earbuds A2DP Exclusive Audio Output',
    whyChoose: [
      'Native Android APK grants direct Bluetooth, Camera QR, Microphone, and Hardware Vibration permissions in one package.',
      'Includes Vertical & Horizontal orientation lock bridge and Auto-Sync S9 Ultra even while Laxasfit/HiWatch Pro stays connected.',
      'Prefer lightweight? Install as a 2 MB Chrome WebAPK with automatic background updates and zero APK updates needed.',
    ],
    installSteps: [
      'Tap "Download Debug APK (.apk)" below to install Watch me Darling (18+) directly on Android 7.0+ phones, or use "Install App (WebAPK)".',
      'Enable "Install unknown apps" if prompted when opening watch-me-darling-debug.apk on your Android device.',
      'Allow Camera, Microphone, Bluetooth & Vibration permissions when launched.',
    ],
  },
];

export function getPlatformMeta(id: PlatformType): PlatformEditionMeta {
  return PLATFORM_EDITIONS.find((p) => p.id === id) || PLATFORM_EDITIONS[0];
}

export function detectInitialPlatform(): PlatformType {
  if (typeof navigator === 'undefined') return 'pc';
  const ua = navigator.userAgent.toLowerCase();
  const maxTouch = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;

  // Apple iPad (covers iOS 10.0-12 "iPad" UA as well as iPadOS 13+ "Macintosh" + touch)
  if (/ipad/.test(ua) || (/macintosh/.test(ua) && maxTouch > 1)) {
    return 'ipad';
  }
  if (/iphone|ipod/.test(ua)) {
    return 'iphone';
  }
  if (/cros/.test(ua)) {
    return 'android-pc';
  }
  if (/android/.test(ua)) {
    const isLargeOrDesktop =
      !/mobile/.test(ua) ||
      (typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) >= 720);
    return isLargeOrDesktop ? 'android-pc' : 'android-phone';
  }
  return 'pc';
}

export function generateClientId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(16).slice(2, 10);
  const ts = Date.now().toString(16);
  return `${prefix}-${ts}-${rand}`;
}

export async function applyAndroidOrientation(mode: OrientationMode): Promise<void> {
  if (typeof window === 'undefined') return;

  const winWithBridge = window as Window & {
    AndroidDarlingBridge?: { setOrientation?: (m: string) => void };
  };
  if (typeof winWithBridge.AndroidDarlingBridge?.setOrientation === 'function') {
    try {
      winWithBridge.AndroidDarlingBridge.setOrientation(mode);
    } catch {
      // Ignore bridge error
    }
  }

  const orientation = typeof screen !== 'undefined'
    ? (screen.orientation as ScreenOrientation & {
        lock?: (o: 'portrait-primary' | 'landscape-primary') => Promise<void>;
        unlock?: () => void;
      })
    : undefined;

  if (!orientation) return;
  try {
    if (mode === 'vertical' && typeof orientation.lock === 'function') {
      await orientation.lock('portrait-primary');
    } else if (mode === 'horizontal' && typeof orientation.lock === 'function') {
      await orientation.lock('landscape-primary');
    } else if (mode === 'auto' && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // Browser outside fullscreen/PWA ignores lock(), while CSS/React layout mode still applies cleanly
  }
}
