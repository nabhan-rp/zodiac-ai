export type PwaOsKey = 'android' | 'ios' | 'windows' | 'macos' | 'linux';
export type PwaBrowserKey =
  | 'chrome'
  | 'edge'
  | 'safari'
  | 'firefox'
  | 'samsung'
  | 'brave'
  | 'arc'
  | 'other';

export interface PwaPlatformProfile {
  os: PwaOsKey;
  browser: PwaBrowserKey;
  osLabel: string;
  browserLabel: string;
  supportsNativePrompt: boolean;
}

export interface PwaGuideStep {
  id: string;
  en: string;
}

export interface PwaOsGuide {
  os: PwaOsKey;
  tabLabelId: string;
  tabLabelEn: string;
  icon: string;
  browsers: {
    nameId: string;
    nameEn: string;
    steps: PwaGuideStep[];
  }[];
}

export function detectPwaPlatformProfile(
  userAgent: string,
  maxTouchPoints = 0,
): PwaPlatformProfile {
  const ua = (userAgent || '').toLowerCase();

  const isIPadDesktopUa = ua.includes('macintosh') && maxTouchPoints > 1;
  let os: PwaOsKey = 'windows';
  if (/iphone|ipad|ipod/.test(ua) || isIPadDesktopUa) {
    os = 'ios';
  } else if (ua.includes('android')) {
    os = 'android';
  } else if (ua.includes('mac os x') || ua.includes('macintosh')) {
    os = 'macos';
  } else if (ua.includes('linux') || ua.includes('cros')) {
    os = 'linux';
  } else if (ua.includes('windows')) {
    os = 'windows';
  }

  let browser: PwaBrowserKey = 'other';
  if (ua.includes('samsungbrowser')) {
    browser = 'samsung';
  } else if (ua.includes('edg/') || ua.includes('edga/') || ua.includes('edgios/')) {
    browser = 'edge';
  } else if (ua.includes('firefox') || ua.includes('fxios')) {
    browser = 'firefox';
  } else if (ua.includes('brave')) {
    browser = 'brave';
  } else if (ua.includes('arc/')) {
    browser = 'arc';
  } else if (ua.includes('crios/') || ua.includes('chrome/') || ua.includes('chromium/')) {
    browser = 'chrome';
  } else if (ua.includes('safari/')) {
    browser = 'safari';
  }

  const osLabels: Record<PwaOsKey, string> = {
    android: 'Android',
    ios: 'iOS / iPadOS',
    windows: 'Windows',
    macos: 'macOS',
    linux: 'Linux / ChromeOS',
  };

  const browserLabels: Record<PwaBrowserKey, string> = {
    chrome: 'Chrome',
    edge: 'Microsoft Edge',
    safari: 'Safari',
    firefox: 'Firefox',
    samsung: 'Samsung Internet',
    brave: 'Brave',
    arc: 'Arc',
    other: 'Browser',
  };

  const supportsNativePrompt =
    os !== 'ios' &&
    (browser === 'chrome' || browser === 'edge' || browser === 'samsung' || browser === 'brave');

  return {
    os,
    browser,
    osLabel: osLabels[os],
    browserLabel: browserLabels[browser],
    supportsNativePrompt,
  };
}

export const PWA_MULTI_OS_GUIDES: readonly PwaOsGuide[] = [
  {
    os: 'android',
    tabLabelId: 'Android',
    tabLabelEn: 'Android',
    icon: 'android',
    browsers: [
      {
        nameId: 'Chrome · Edge · Brave · Samsung Internet',
        nameEn: 'Chrome · Edge · Brave · Samsung Internet',
        steps: [
          {
            id: 'Klik tombol "Pasang Sekarang" di atas bila tersedia, atau ketuk menu titik tiga (⋮) di sudut kanan atas browser.',
            en: 'Tap "Install Now" above if available, or open the three-dot menu (⋮) in the top-right corner of your browser.',
          },
          {
            id: 'Pilih "Tambahkan ke layar utama" atau "Instal aplikasi" (Install app), lalu konfirmasi Pasang.',
            en: 'Select "Add to Home screen" or "Install app", then confirm Install.',
          },
        ],
      },
      {
        nameId: 'Firefox Android',
        nameEn: 'Firefox for Android',
        steps: [
          {
            id: 'Ketuk ikon menu titik tiga (⋮) di bilah alamat, lalu pilih "Instal" (Install).',
            en: 'Tap the three-dot menu (⋮) next to the address bar, then tap "Install".',
          },
          {
            id: 'Ikon Cakrawala Zodiak akan muncul di layar utama dan berjalan dalam mode layar penuh mandiri.',
            en: 'The Cakrawala Zodiak icon will appear on your home screen and open in standalone app mode.',
          },
        ],
      },
    ],
  },
  {
    os: 'ios',
    tabLabelId: 'iOS / iPadOS',
    tabLabelEn: 'iOS / iPadOS',
    icon: 'phone_iphone',
    browsers: [
      {
        nameId: 'Safari (iPhone & iPad)',
        nameEn: 'Safari (iPhone & iPad)',
        steps: [
          {
            id: 'Ketuk tombol Bagikan (ikon kotak dengan panah ke atas) di bilah bawah iPhone atau bilah atas iPad.',
            en: 'Tap the Share button (square with upward arrow) in the bottom bar on iPhone or top bar on iPad.',
          },
          {
            id: 'Gulir ke bawah dan pilih "Tambah ke Layar Utama" (Add to Home Screen).',
            en: 'Scroll down and tap "Add to Home Screen".',
          },
          {
            id: 'Ketuk "Tambah" (Add) di sudut kanan atas untuk menyelesaikan pemasangan.',
            en: 'Tap "Add" in the top-right corner to finish installing.',
          },
        ],
      },
      {
        nameId: 'Chrome / Edge di iOS',
        nameEn: 'Chrome / Edge on iOS',
        steps: [
          {
            id: 'Ketuk ikon Bagikan di kanan bilah alamat, lalu pilih "Tambahkan ke Layar Utama".',
            en: 'Tap the Share icon on the right side of the address bar, then choose "Add to Home Screen".',
          },
        ],
      },
    ],
  },
  {
    os: 'windows',
    tabLabelId: 'Windows',
    tabLabelEn: 'Windows',
    icon: 'desktop_windows',
    browsers: [
      {
        nameId: 'Chrome · Microsoft Edge · Brave',
        nameEn: 'Chrome · Microsoft Edge · Brave',
        steps: [
          {
            id: 'Klik tombol "Pasang Sekarang" di atas, atau klik ikon instalasi di sisi kanan bilah alamat (URL bar).',
            en: 'Click "Install Now" above, or click the install icon on the right side of the address bar.',
          },
          {
            id: 'Konfirmasi "Instal" agar Cakrawala Zodiak muncul di Start Menu dan dapat disematkan ke Taskbar.',
            en: 'Confirm "Install" so Cakrawala Zodiak appears in your Start Menu and can be pinned to the Taskbar.',
          },
        ],
      },
      {
        nameId: 'Firefox Desktop',
        nameEn: 'Firefox Desktop',
        steps: [
          {
            id: 'Firefox desktop dapat menyematkan tab (klik kanan tab → Pin Tab) atau menggunakan ekstensi PWAsForFirefox untuk jendela mandiri.',
            en: 'On desktop Firefox, right-click the tab and choose "Pin Tab" or use the PWAsForFirefox extension for a standalone window.',
          },
        ],
      },
    ],
  },
  {
    os: 'macos',
    tabLabelId: 'macOS',
    tabLabelEn: 'macOS',
    icon: 'laptop_mac',
    browsers: [
      {
        nameId: 'Safari (macOS Sonoma 14+)',
        nameEn: 'Safari (macOS Sonoma 14+)',
        steps: [
          {
            id: 'Klik menu "File" di bilah menu atas macOS (atau klik tombol Bagikan di bilah alat Safari).',
            en: 'Click "File" in the macOS top menu bar (or click the Share icon in Safari toolbar).',
          },
          {
            id: 'Pilih "Tambahkan ke Dock…" (Add to Dock…), lalu klik Tambahkan.',
            en: 'Select "Add to Dock…", then click Add.',
          },
        ],
      },
      {
        nameId: 'Chrome · Edge · Brave · Arc',
        nameEn: 'Chrome · Edge · Brave · Arc',
        steps: [
          {
            id: 'Klik tombol "Pasang Sekarang" atau buka menu Browser → Simpan dan Bagikan → Instal Cakrawala Zodiak.',
            en: 'Click "Install Now" or open Browser Menu → Cast, Save, and Share → Install Cakrawala Zodiak.',
          },
        ],
      },
    ],
  },
  {
    os: 'linux',
    tabLabelId: 'Linux / ChromeOS',
    tabLabelEn: 'Linux / ChromeOS',
    icon: 'computer',
    browsers: [
      {
        nameId: 'Chrome · Chromium · Edge · Brave',
        nameEn: 'Chrome · Chromium · Edge · Brave',
        steps: [
          {
            id: 'Klik tombol "Pasang Sekarang" di atas atau ikon instalasi di ujung kanan bilah alamat.',
            en: 'Click "Install Now" above or the install icon at the right edge of the address bar.',
          },
          {
            id: 'Aplikasi akan otomatis dibuatkan peluncur (.desktop) di daftar aplikasi sistem Anda.',
            en: 'A native desktop launcher entry will automatically be added to your application menu.',
          },
        ],
      },
    ],
  },
];
