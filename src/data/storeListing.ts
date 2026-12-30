export interface StoreListingCopy {
  store: 'playstore' | 'appstore';
  storeLabel: string;
  appTitle: string;
  subtitleOrShort: string;
  promoLine: string;
  fullDescription: string;
  whatsNew: string;
  keywords: string;
}

export const STORE_LISTINGS: Record<'playstore' | 'appstore', StoreListingCopy> = {
  playstore: {
    store: 'playstore',
    storeLabel: 'Google Play Store & Android APK / PWA',
    appTitle: 'Watch me Darling (18+): Watch Pulse & Couple Sync',
    subtitleOrShort:
      '18+ Adults Only · Earbuds hold music & cinema; smartwatch holds silent pulse waves.',
    promoLine:
      'Earbuds = Music & Audio ONLY. Smartwatch = Vibration ONLY. Free unlimited Video Player & Bluetooth toy sync for all users. One ₱250 lifetime pass unlocks Solo, Couple & unlimited AI Chat.',
    fullDescription: `AGE NOTICE: Strictly for adults aged 18 years old and above only. Published by Reclar Chaves (reclarchaves@gmail.com).

WHAT WATCH ME DARLING DOES
Stop settling for flat screens and silent calls. Watch me Darling turns the smartwatch and wireless earbuds you already own into a private dual-channel sensory bridge—built for long-distance couples and immersive solo nights.

Whenever you play music, watch local videos, or connect with your partner across miles, Watch me Darling separates your hardware channels in real time:
• EARBUDS = MUSIC, VOICE & CINEMA ONLY — High-clarity stereo audio routes strictly to your wireless earbuds or AirPods, never leaking through watch speakers.
• SMARTWATCH = VIBRATION PULSES ONLY — Sub-bass waves, vocal cadence, and fingertip glides convert into silent, calibrated tactile pulses on your wrist.

CORE MODES & HARDWARE FEATURES
1. SOLO MODE — SENSORY LEISURE ON DEMAND
• Play any local audio track, hum into your mic, or pick curated Velvet, Midnight Rain, and Deep Pulse soundscapes.
• Sculpt custom rhythms on the Solo Touch Pad and choose between Sub-Bass, Vocal Pulse, Heartbeat, and Edge Trigger conversion curves.
• Includes 10 complimentary Solo AI Intimate Chat messages right out of the box.

2. COUPLE REMOTE CONTROL — TOUCH ACROSS ANY DISTANCE
• Pair privately in seconds via Room Code or one-scan QR Code.
• Glide across the live XY Remote Touchpad to stream continuous intensity and frequency waves straight to your partner’s smartwatch, broadcast music pulses live, and send playable heartbeat notes in private couple chat.

3. FREE UNLIMITED DEVICE VIDEO PLAYER & AI TEASE STUDIO
• Browse and play unlimited video files directly from your phone, tablet, or PC with zero time limits.
• Keep soundtrack audio inside your earbuds while bass swells pulse on your watch, complete with Bluetooth audio-to-haptic latency sync offset.

4. AUTO-SYNC S9 ULTRA & ALREADY-PAIRED WATCH SUPPORT
• Works even when your smartwatch is already paired to its factory companion app (Laxasfit, HiWatch Pro, RDFit, FereFit, WearOS, Samsung Galaxy Watch, Apple Watch).
• Connect via 1-tap Auto-Sync S9 Ultra, direct Web Bluetooth GATT, or QR-to-Watch browser bridge.
• Switch seamlessly between Vertical (portrait) and Horizontal (landscape) modes on phones, tablets, and desktops.

WHY INSTALL THE PWA, ANDROID APK, OR APPLE EDITION?
• WHY INSTALL THE PWA APP (PC, Android PC, Phone & Tablet):
  – Zero app-store wait: 1-tap install in ~2 MB with instant silent updates and offline shell caching.
  – Full-screen standalone window with desktop/mobile audio sink selection so earbuds never lose priority.
• WHY INSTALL THE ANDROID APK (Android 7.0+ / Android Studio / Google Play TWA):
  – Full native Android hardware permissions for Bluetooth smartwatch bridging, Camera QR scanning, Microphone rhythm capture, and native haptic vibration.
  – Built-in Vertical & Horizontal orientation lock bridge and reliable background audio/pulse continuity without browser URL bars.
• WHY INSTALL ON APPLE (iPhone & iPad iOS 10.0–iPadOS 18):
  – Bypasses App Store restrictions via Apple Safari "Add to Home Screen" with crisp 180px iPhone & 152px iPad icons.
  – Dedicated widescreen iPad split-view ergonomics, tight AirPods stereo isolation, and zero Apple 30% store fee markup on the ₱250 lifetime pass.

TRANSPARENT PRE-DOWNLOAD PASS + OPTIONAL AI PACKS
• Free for Everyone: Unlimited Device Video Player, Bluetooth Sex Toy audio-sync, and Teasing AI Video Generator.
• ₱250 First Payment (Lifetime Unlimited): Unlocks full Solo Mode, full Couple Mode, and unlimited AI Chat forever.
• Optional Add-On 1 (₱150): Chat-Referenced AI Mood Image Pack.

STRICTLY 18+ ADULTS ONLY TO DOWNLOAD & USE.`,
    whatsNew:
      'Updated by Reclar Chaves with Auto-Sync S9 Ultra, strict Earbud Audio / Watch Vibration hardware split, Vertical & Horizontal Android layout modes, full PWABuilder store manifest, and downloadable Android Studio APK project.',
    keywords:
      'watch me darling, 18+ smartwatch vibration, s9 ultra sync, couple distance app, audio to haptic, earbud watch sync, android apk, pwa',
  },
  appstore: {
    store: 'appstore',
    storeLabel: 'Apple App Store & iOS Safari WebApp',
    appTitle: 'Watch me Darling — 18+ Watch & Couple Sync',
    subtitleOrShort: '18+ Only · AirPods audio & silent wrist pulses',
    promoLine:
      'Strictly 18+ to download. Music in your AirPods, silent pulse waves on your wrist—available via instant Apple Safari Home Screen App, PWA, or Android APK.',
    fullDescription: `AGE RESTRICTION: Strictly 18 years old and above only. Published by Reclar Chaves (reclarchaves@gmail.com).

DETAILED APP OVERVIEW
Some connections are meant to be felt, not just texted. Watch me Darling reimagines your smartwatch and AirPods or wireless earbuds as a discreet, dual-channel sensory instrument for long-distance adult couples and solo relaxation.

Load your favorite tracks, browse unlimited local videos from your device, or pair with your partner across time zones. Watch me Darling locks crystal-clear sound strictly inside your AirPods/earbuds while converting every sub-bass swell, vocal inflection, and fingertip glide into silent vibration pulses on your wrist—zero speaker leaks, zero disruption.

CORE CAPABILITIES
1. Effortless Solo Escape & Audio-to-Pulse Engine
• Curated Velvet, Midnight Rain, and Deep Pulse soundscapes plus local music playback and live microphone hum detection.
• Real-time Sub-Bass, Vocal Pulse, Heartbeat, and Edge Trigger tactile curves.
• 10 complimentary Solo AI Intimate Chat messages included on preview.

2. Real-Time Long-Distance Couple Bridge
• Instant private Room Code or QR Code pairing with live XY Remote Touchpad control, shared beat streaming, and private tactile chat notes.

3. Free Unlimited Device Video Player + Latency Offset
• Free for all users with zero time caps: play any local video on iPad (iOS 10.0+), iPhone, Android, or PC with simultaneous AirPods audio, synced smartwatch pulses, Bluetooth toy sync, and the Teasing AI Video Generator.

4. Universal Watch Pairing & Orientation Freedom
• Connects via QR Watch Link or Web Bluetooth even if your watch remains bound to its original companion app (Apple Watch, S9 Ultra, Laxasfit, WearOS).
• Adaptive Vertical and Horizontal layouts tailored for iPad widescreen multitasking and one-handed iPhone control.

ADVANTAGES BY PLATFORM — APPLE vs. PWA vs. ANDROID APK
• WHY USERS NEED IT ON APPLE (iPhone & iPad iOS 10.0+):
  – Instant Safari "Add to Home Screen" installation—works smoothly from iOS 10.0 through iPadOS 18 with no App Store review delays or 30% platform surcharges.
  – Full-screen standalone app icons (180px iPhone / 152px iPad), seamless AirPods stereo audio isolation, and QR watch-sync that works alongside your Apple Watch ecosystem.
• WHY USERS NEED THE PWA APP (PC, Android PC & Any Browser):
  – Installs in seconds at ~2 MB with offline readiness, automatic updates, and desktop audio output sink switching to keep music locked on earbuds.
• WHY ANDROID USERS NEED THE APK:
  – Native Android 7.0+ APK package with full Bluetooth, Camera QR, Mic, and Hardware Vibration access, native Vertical/Horizontal orientation lock, and zero browser chrome.

TRANSPARENT LIFETIME CORE ACCESS
• Free for Everyone: Unlimited Video Player, Bluetooth sex toy sync, and Teasing AI Video Studio.
• ₱250 First Payment unlocks unlimited Solo Mode, Couple Mode, and AI Chat for life.
• Optional creative add-on: ₱150 Chat-Referenced AI Image Pack.

Strictly 18+ Adults Only · Owner & Publisher: Reclar Chaves (reclarchaves@gmail.com).`,
    whatsNew:
      'Release by Reclar Chaves with iPad (iOS 10.0+) & iPhone Safari Home Screen support, strict AirPods/earbud audio vs. watch-only vibration split, Auto-Sync S9 Ultra, and vertical/horizontal landscape layouts.',
    keywords:
      'watch me darling, 18+ couples distance, watch haptics, audio vibration, solo relaxation, smartwatch pulse, airpods watch sync, ipad webapp',
  },
};
