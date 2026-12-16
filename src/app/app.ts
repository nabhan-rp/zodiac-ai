import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, PLATFORM_ID } from '@angular/core';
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
import { ZodiacAtlas } from './components/zodiac-atlas';
import { ActiveSection } from './models/zodiac.models';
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
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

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
    this.store.setSection(item.key);
    const prefix =
      isPlatformBrowser(this.platformId) && window.location.pathname.startsWith('/zodiak')
        ? '/zodiak'
        : '';
    const target = item.path === '/' ? (prefix || '/') : `${prefix}${item.path}`;
    void this.router.navigateByUrl(target);
  }

  onNewChat(): void {
    this.store.startNewSession();
    const prefix =
      isPlatformBrowser(this.platformId) && window.location.pathname.startsWith('/zodiak')
        ? '/zodiak'
        : '/';
    void this.router.navigateByUrl(prefix);
  }
}
