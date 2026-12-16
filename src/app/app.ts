import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AccessSyncModal } from './components/access-sync-modal';
import { AstrologyCalculator } from './components/astrology-calculator';
import { ChatWorkspace } from './components/chat-workspace';
import { CollabRoomModal } from './components/collab-room-modal';
import { DocumentAnalyzer } from './components/document-analyzer';
import { PersonaStudioModal } from './components/persona-studio-modal';
import { PublicChangelogModal } from './components/public-changelog-modal';
import { PwaInstallModal } from './components/pwa-install-modal';
import { ZodiacAtlas } from './components/zodiac-atlas';
import { ActiveSection } from './models/zodiac.models';
import { PwaManager } from './services/pwa';
import { UiPrefs, UiTheme } from './services/ui-prefs';
import { ZodiacStore } from './services/zodiac-store';

interface NavItem {
  key: ActiveSection;
  idLabel: string;
  enLabel: string;
  path: string;
}

@Component({
  selector: 'app-root',
  imports: [
    MatIconModule,
    ChatWorkspace,
    AstrologyCalculator,
    ZodiacAtlas,
    DocumentAnalyzer,
    AccessSyncModal,
    PersonaStudioModal,
    CollabRoomModal,
    PublicChangelogModal,
    PwaInstallModal,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onGlobalEscape()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class App {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);
  protected readonly pwa = inject(PwaManager);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  readonly accountMenuOpen = signal(false);
  private readonly accountMenuContainer = viewChild<ElementRef<HTMLElement>>('accountMenuContainer');

  readonly navItems: NavItem[] = [
    { key: 'chat', idLabel: 'Tanya AI', enLabel: 'Ask AI', path: '/' },
    { key: 'calculator', idLabel: 'Kalkulator', enLabel: 'Calculator', path: '/kalkulator' },
    { key: 'atlas', idLabel: 'Ensiklopedia', enLabel: 'Encyclopedia', path: '/ensiklopedia' },
    { key: 'documents', idLabel: 'Dokumen', enLabel: 'Documents', path: '/dokumen' },
  ];

  readonly themeModes: { key: UiTheme; icon: string; idLabel: string; enLabel: string }[] = [
    { key: 'system', icon: 'contrast', idLabel: 'Sistem', enLabel: 'System' },
    { key: 'light', icon: 'light_mode', idLabel: 'Terang', enLabel: 'Light' },
    { key: 'dark', icon: 'dark_mode', idLabel: 'Gelap', enLabel: 'Dark' },
  ];

  readonly isAuthenticated = computed(() => Boolean(this.store.oidcUser() || this.store.sessionCode()));

  readonly accountDisplayName = computed(() => {
    const user = this.store.oidcUser();
    if (user) return user.name || user.email || 'VZ Account';
    if (this.store.sessionCode()) return this.prefs.t('Kode Sesi', 'Session Code');
    return this.prefs.t('Masuk', 'Sign In');
  });

  readonly accountInitial = computed(() => {
    const user = this.store.oidcUser();
    if (!user) return '';
    const src = (user.name || user.email || 'U').trim();
    return src.charAt(0).toUpperCase();
  });

  readonly maskedSessionCode = computed(() => {
    const code = this.store.sessionCode();
    if (!code) return '';
    const parts = code.split('-');
    if (parts.length >= 5) {
      return `${parts[0]}-${parts[1]}-••••-${parts[parts.length - 1]}`;
    }
    return `${code.slice(0, 7)}••••`;
  });

  readonly quotaStatusLevel = computed<'normal' | 'warning' | 'exhausted'>(() => {
    const w3 = this.store.quota().window3h;
    if (w3.remaining <= 0) return 'exhausted';
    if (w3.limit > 0 && w3.remaining / w3.limit <= 0.25) return 'warning';
    return 'normal';
  });

  readonly syncStatusLabel = computed(() => {
    const s = this.store.syncStatus();
    if (s === 'syncing') return this.prefs.t('Menyinkronkan…', 'Syncing…');
    if (s === 'offline') return this.prefs.t('Luring · Lokal', 'Offline · Local');
    if (s === 'local_pending') return this.prefs.t('Menunggu Sinkron', 'Pending Sync');
    return this.prefs.t('Tersinkron', 'Synced');
  });

  constructor() {
    this.syncSectionFromUrl(this.router.url);
    this.router.events
      .pipe(filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd))
      .subscribe((ev) => {
        this.syncSectionFromUrl(ev.urlAfterRedirects);
      });

    if (isPlatformBrowser(this.platformId)) {
      const params = new URLSearchParams(window.location.search);
      const roomCode = params.get('room')?.trim();
      if (roomCode) {
        this.store.openCollabModal(roomCode);
      }
    }
  }

  private syncSectionFromUrl(url: string): void {
    const clean = url.split('?')[0].toLowerCase();
    if (clean.endsWith('/kalkulator')) {
      this.store.setSection('calculator');
    } else if (clean.endsWith('/ensiklopedia')) {
      this.store.setSection('atlas');
    } else if (clean.endsWith('/dokumen')) {
      this.store.setSection('documents');
    } else {
      this.store.setSection('chat');
    }
  }

  onGlobalEscape(): void {
    if (this.accountMenuOpen()) {
      this.accountMenuOpen.set(false);
    }
  }

  onDocumentClick(event: MouseEvent): void {
    if (!this.accountMenuOpen()) return;
    const container = this.accountMenuContainer()?.nativeElement;
    if (container && !container.contains(event.target as Node)) {
      this.accountMenuOpen.set(false);
    }
  }

  toggleAccountMenu(): void {
    this.accountMenuOpen.update((open) => !open);
  }

  openLoginModal(): void {
    this.accountMenuOpen.set(false);
    this.store.openAccessModal('account');
  }

  openAccessFromMenu(): void {
    this.accountMenuOpen.set(false);
    this.store.openAccessModal(this.store.oidcUser() ? 'account' : 'code');
  }

  openPersonaFromMenu(): void {
    this.accountMenuOpen.set(false);
    this.store.openPersonaModal();
  }

  openCollabFromMenu(): void {
    this.accountMenuOpen.set(false);
    this.store.openCollabModal();
  }

  openInstallFromMenu(): void {
    this.accountMenuOpen.set(false);
    void this.pwa.triggerInstallOrGuide();
  }

  syncFromMenu(): void {
    void this.store.syncSessionsNow();
    if (this.store.oidcUser()) {
      void this.store.pushInstructionProfileRemote();
    }
  }

  signOutFromMenu(): void {
    this.accountMenuOpen.set(false);
    if (this.store.oidcUser()) {
      void this.store.logoutOidc();
    } else if (this.store.sessionCode()) {
      this.store.clearSessionCode();
    }
  }

  themeIcon(): string {
    const mode = this.prefs.theme();
    if (mode === 'dark') return 'dark_mode';
    if (mode === 'light') return 'light_mode';
    return 'contrast';
  }

  themeTitle(): string {
    const mode = this.prefs.theme();
    if (mode === 'dark') return this.prefs.t('Tema: Gelap (klik untuk ubah)', 'Theme: Dark (click to switch)');
    if (mode === 'light') return this.prefs.t('Tema: Terang (klik untuk ubah)', 'Theme: Light (click to switch)');
    return this.prefs.t('Tema: Sistem (klik untuk ubah)', 'Theme: System (click to switch)');
  }

  navigateTo(item: NavItem): void {
    this.accountMenuOpen.set(false);
    this.store.setSection(item.key);
    const prefix =
      isPlatformBrowser(this.platformId) && window.location.pathname.startsWith('/zodiak')
        ? '/zodiak'
        : '';
    const target = item.path === '/' ? (prefix || '/') : `${prefix}${item.path}`;
    void this.router.navigateByUrl(target);
  }

  onNewChat(): void {
    this.accountMenuOpen.set(false);
    this.store.startNewSession();
    const prefix =
      isPlatformBrowser(this.platformId) && window.location.pathname.startsWith('/zodiak')
        ? '/zodiak'
        : '/';
    void this.router.navigateByUrl(prefix);
  }
}
