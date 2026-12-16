import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import {
  detectPwaPlatformProfile,
  PwaPlatformProfile,
} from '../../lib/pwa-platform';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

@Injectable({ providedIn: 'root' })
export class PwaManager {
  private readonly platformId = inject(PLATFORM_ID);

  private readonly deferredPrompt = signal<BeforeInstallPromptEvent | null>(null);
  readonly isInstalled = signal(false);
  readonly isOnline = signal(true);
  readonly installModalOpen = signal(false);
  readonly installing = signal(false);
  readonly platformProfile = signal<PwaPlatformProfile>(detectPwaPlatformProfile('', 0));

  readonly canNativeInstall = computed(() => Boolean(this.deferredPrompt()) && !this.isInstalled());

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    this.isOnline.set(navigator.onLine);
    this.platformProfile.set(
      detectPwaPlatformProfile(navigator.userAgent || '', navigator.maxTouchPoints || 0),
    );

    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    this.isInstalled.set(Boolean(isStandalone));

    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault();
      this.deferredPrompt.set(event as BeforeInstallPromptEvent);
    });

    window.addEventListener('appinstalled', () => {
      this.isInstalled.set(true);
      this.deferredPrompt.set(null);
      this.installModalOpen.set(false);
    });

    window.addEventListener('online', () => this.isOnline.set(true));
    window.addEventListener('offline', () => this.isOnline.set(false));

    this.registerServiceWorker();
  }

  private registerServiceWorker(): void {
    if (!('serviceWorker' in navigator)) return;
    const isSubpath = window.location.pathname === '/zodiak' || window.location.pathname.startsWith('/zodiak/');
    const swUrl = isSubpath ? '/zodiak/sw.js' : '/sw.js';
    const scope = isSubpath ? '/zodiak/' : '/';
    navigator.serviceWorker.register(swUrl, { scope }).catch(() => {
      // Ignore registration failure in restricted iframe sandboxes
    });
  }

  openInstallGuide(): void {
    this.installModalOpen.set(true);
  }

  closeInstallGuide(): void {
    this.installModalOpen.set(false);
  }

  async triggerInstallOrGuide(): Promise<void> {
    if (this.canNativeInstall()) {
      const ok = await this.promptNativeInstall();
      if (!ok) {
        this.installModalOpen.set(true);
      }
      return;
    }
    this.installModalOpen.set(true);
  }

  async promptNativeInstall(): Promise<boolean> {
    const promptEvt = this.deferredPrompt();
    if (!promptEvt) return false;
    this.installing.set(true);
    try {
      await promptEvt.prompt();
      const { outcome } = await promptEvt.userChoice;
      if (outcome === 'accepted') {
        this.isInstalled.set(true);
        this.deferredPrompt.set(null);
        this.installModalOpen.set(false);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      this.installing.set(false);
    }
  }
}
