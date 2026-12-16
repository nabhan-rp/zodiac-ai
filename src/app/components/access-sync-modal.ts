import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { UiPrefs } from '../services/ui-prefs';
import { ZodiacStore } from '../services/zodiac-store';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: { sitekey: string; theme?: 'light' | 'dark' | 'auto'; callback: (token: string) => void },
      ) => string;
      remove?: (widgetId: string) => void;
    };
  }
}

@Component({
  selector: 'app-access-sync-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="access-modal-title"
      tabindex="-1"
      (click)="onBackdropClick($event)"
      (keydown.escape)="close()"
    >
      <div
        class="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <!-- Header -->
        <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="access-modal-title" class="font-display text-lg font-semibold text-slate-950">
              {{ prefs.t('Akses, Sinkronisasi & Kuota', 'Access, Sync & Quota') }}
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">
              {{
                prefs.t(
                  'Simpan riwayat percakapan lintas perangkat dengan Kode Sesi Anonim atau VZ Account.',
                  'Keep your conversation history across devices using an Anonymous Session Code or VZ Account.'
                )
              }}
            </p>
          </div>
          <button
            type="button"
            (click)="close()"
            [attr.aria-label]="prefs.t('Tutup jendela akses', 'Close access modal')"
            class="p-2 text-slate-400 hover:text-slate-700 rounded-lg min-h-[38px] min-w-[38px] flex items-center justify-center"
          >
            <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">close</mat-icon>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-5">
          <!-- Mode Tabs (VZ Account primary, Anonymous Session Code beside it) -->
          <div class="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl" role="tablist">
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'account'"
              (click)="activeTab.set('account')"
              class="px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors min-h-[40px]"
              [class.bg-white]="activeTab() === 'account'"
              [class.text-slate-950]="activeTab() === 'account'"
              [class.shadow-xs]="activeTab() === 'account'"
              [class.text-slate-600]="activeTab() !== 'account'"
            >
              VZ Account
            </button>
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'code'"
              (click)="activeTab.set('code')"
              class="px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors min-h-[40px]"
              [class.bg-white]="activeTab() === 'code'"
              [class.text-slate-950]="activeTab() === 'code'"
              [class.shadow-xs]="activeTab() === 'code'"
              [class.text-slate-600]="activeTab() !== 'code'"
            >
              {{ prefs.t('Kode Sesi Anonim', 'Anonymous Session Code') }}
            </button>
          </div>

          @if (store.authError()) {
            <div role="alert" class="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {{ store.authError() }}
            </div>
          }

          <!-- TAB 1: ANONYMOUS SESSION CODE -->
          @if (activeTab() === 'code') {
            <div class="space-y-4">
              @if (store.sessionCode(); as code) {
                <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-medium text-slate-500">
                      {{ prefs.t('Kode Sesi Aktif Anda', 'Your Active Session Code') }}
                    </span>
                    <span class="text-xs font-medium text-emerald-700">
                      {{ syncLabel() }}
                    </span>
                  </div>
                  <div class="font-mono text-base sm:text-lg font-bold tracking-wider text-slate-950 select-all break-all">
                    {{ code }}
                  </div>
                  <p class="text-xs text-slate-600 leading-relaxed">
                    {{
                      prefs.t(
                        'Simpan kode ini di tempat aman. Anda dapat membukanya di perangkat lain tanpa email atau kata sandi.',
                        'Keep this code somewhere safe. You can restore your threads on another device with no email or password.'
                      )
                    }}
                  </p>
                  <div class="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      (click)="copyCode(code)"
                      class="inline-flex items-center gap-1.5 bg-blue-800 hover:bg-blue-900 text-white text-xs font-medium px-3.5 py-2 rounded-lg min-h-[38px]"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">content_copy</mat-icon>
                      <span>{{ copied() ? prefs.t('Tersalin!', 'Copied!') : prefs.t('Salin Kode', 'Copy Code') }}</span>
                    </button>
                    <button
                      type="button"
                      (click)="store.syncSessionsNow()"
                      [disabled]="store.syncStatus() === 'syncing'"
                      class="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-medium px-3.5 py-2 rounded-lg min-h-[38px]"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">sync</mat-icon>
                      <span>{{ prefs.t('Sinkronkan Sekarang', 'Sync Now') }}</span>
                    </button>
                    <button
                      type="button"
                      (click)="store.clearSessionCode()"
                      class="inline-flex items-center gap-1.5 bg-white hover:bg-rose-50 border border-slate-300 text-rose-700 text-xs font-medium px-3 py-2 rounded-lg min-h-[38px]"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">link_off</mat-icon>
                      <span>{{ prefs.t('Lepas Kode', 'Disconnect Code') }}</span>
                    </button>
                  </div>
                </div>
              } @else {
                <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div class="text-sm font-semibold text-slate-900">
                    {{ prefs.t('Buat Kode Sesi Baru', 'Create New Session Code') }}
                  </div>
                  <p class="text-xs text-slate-600 leading-relaxed">
                    {{
                      prefs.t(
                        'Kode sesi bergaya ZK-XXXX memberi kuota lebih lega (15/3j, 40/hari, 150/minggu) dan sinkronisasi otomatis lintas perangkat.',
                        'A ZK-XXXX session code unlocks higher limits (15/3h, 40/day, 150/week) and automatic cross-device sync.'
                      )
                    }}
                  </p>

                  @if (store.clientConfig()?.turnstileEnforced && store.clientConfig()?.turnstileSiteKey) {
                    <div #turnstileHost class="pt-1"></div>
                  }

                  <button
                    type="button"
                    (click)="onCreateCode()"
                    [disabled]="creatingCode()"
                    class="inline-flex items-center gap-1.5 bg-blue-800 hover:bg-blue-900 disabled:bg-slate-300 text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-lg min-h-[42px]"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">vpn_key</mat-icon>
                    <span>
                      {{
                        creatingCode()
                          ? prefs.t('Membuat Kode…', 'Generating Code…')
                          : prefs.t('Buat Kode Sesi Anonim', 'Generate Anonymous Code')
                      }}
                    </span>
                  </button>
                </div>
              }

              <!-- Restore Existing Code -->
              <form (submit)="onRestoreCode($event)" class="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <label for="restore-code-input" class="block text-xs font-semibold text-slate-700">
                  {{ prefs.t('Pulihkan dari Kode Sesi yang Sudah Ada', 'Restore from Existing Session Code') }}
                </label>
                <div class="flex flex-col sm:flex-row gap-2">
                  <input
                    id="restore-code-input"
                    type="text"
                    [formControl]="restoreCodeControl"
                    placeholder="ZK-XXXX-XXXX-XXXX-XXXX"
                    class="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono uppercase text-slate-900 min-h-[42px]"
                  />
                  <button
                    type="submit"
                    [disabled]="restoringCode()"
                    class="inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium px-4 py-2 rounded-lg min-h-[42px] whitespace-nowrap"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">download</mat-icon>
                    <span>{{ restoringCode() ? prefs.t('Memulihkan…', 'Restoring…') : prefs.t('Pulihkan', 'Restore') }}</span>
                  </button>
                </div>
              </form>
            </div>
          }

          <!-- TAB 2: VZ ACCOUNT OIDC -->
          @if (activeTab() === 'account') {
            <div class="space-y-4">
              @if (store.oidcUser(); as user) {
                <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <div>
                      <div class="text-sm font-semibold text-slate-950">{{ user.name }}</div>
                      @if (user.email) {
                        <div class="text-xs text-slate-500">{{ user.email }}</div>
                      }
                    </div>
                    <span class="text-xs font-semibold text-emerald-700">
                      {{ prefs.t('Terhubung', 'Connected') }}
                    </span>
                  </div>
                  <p class="text-xs text-slate-600 leading-relaxed">
                    {{
                      prefs.t(
                        'Akun Anda membuka akses Studio Persona AI Kustom, pembuatan Ruang Diskusi Kolaboratif, sinkronisasi otomatis, dan kuota 4× lebih besar.',
                        'Your account unlocks Custom AI Persona Studio, creating Collaborative Rooms, automatic cloud sync, and 4× higher usage quotas.'
                      )
                    }}
                  </p>
                  <div class="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      (click)="store.syncSessionsNow()"
                      class="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-medium px-3.5 py-2 rounded-lg min-h-[38px]"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">sync</mat-icon>
                      <span>{{ prefs.t('Sinkronkan Riwayat', 'Sync History') }}</span>
                    </button>
                    <button
                      type="button"
                      (click)="store.logoutOidc()"
                      class="inline-flex items-center gap-1.5 bg-white hover:bg-rose-50 border border-slate-300 text-rose-700 text-xs font-medium px-3.5 py-2 rounded-lg min-h-[38px]"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">logout</mat-icon>
                      <span>{{ prefs.t('Keluar', 'Sign Out') }}</span>
                    </button>
                  </div>
                </div>
              } @else {
                <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div class="text-sm font-semibold text-slate-950">
                    {{ prefs.t('Masuk dengan VZ Account', 'Sign in with VZ Account') }}
                  </div>
                  <ul class="list-disc pl-5 space-y-1 text-xs text-slate-600 leading-relaxed">
                    <li>{{ prefs.t('Kuota 4× lebih lega (60 / 3 jam, 200 / hari, 800 / minggu).', '4× higher quotas (60 / 3h, 200 / day, 800 / week).') }}</li>
                    <li>{{ prefs.t('Akses penuh Studio Persona AI Kustom.', 'Full access to Custom AI Persona Studio.') }}</li>
                    <li>{{ prefs.t('Membuat dan mengelola Ruang Diskusi Kolaboratif Real-Time.', 'Create and manage Real-Time Collaborative Rooms.') }}</li>
                    <li>{{ prefs.t('Sinkronisasi percakapan otomatis lintas perangkat.', 'Automatic cross-device conversation sync.') }}</li>
                  </ul>
                  <button
                    type="button"
                    (click)="store.startOidcLoginPopup()"
                    [disabled]="store.oidcLoading()"
                    class="inline-flex items-center gap-2 bg-blue-800 hover:bg-blue-900 disabled:bg-slate-300 text-white text-sm font-medium px-4 py-2.5 rounded-xl min-h-[44px]"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">login</mat-icon>
                    <span>
                      {{
                        store.oidcLoading()
                          ? prefs.t('Menghubungkan…', 'Connecting…')
                          : prefs.t('Lanjutkan dengan VZ Account', 'Continue with VZ Account')
                      }}
                    </span>
                  </button>
                </div>
              }
            </div>
          }

          <!-- Quota Usage Card -->
          @let q = store.quota();
          <div class="border-t border-slate-200 pt-4 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-xs font-semibold text-slate-600">
                {{ prefs.t('Kuota Pemakaian Aktif', 'Current Usage Quotas') }}
              </h3>
              <span class="text-xs font-medium text-blue-800">
                {{ tierLabel() }}
              </span>
            </div>

            <div class="grid grid-cols-3 gap-3">
              <div class="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div class="text-[11px] text-slate-500">{{ prefs.t('Per 3 Jam', 'Per 3 Hours') }}</div>
                <div class="text-base font-mono font-bold tabular-nums text-slate-950 mt-0.5">
                  {{ q.window3h.used }} / {{ q.window3h.limit }}
                </div>
              </div>
              <div class="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div class="text-[11px] text-slate-500">{{ prefs.t('Harian', 'Daily') }}</div>
                <div class="text-base font-mono font-bold tabular-nums text-slate-950 mt-0.5">
                  {{ q.windowDay.used }} / {{ q.windowDay.limit }}
                </div>
              </div>
              <div class="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div class="text-[11px] text-slate-500">{{ prefs.t('Mingguan', 'Weekly') }}</div>
                <div class="text-base font-mono font-bold tabular-nums text-slate-950 mt-0.5">
                  {{ q.windowWeek.used }} / {{ q.windowWeek.limit }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AccessSyncModal implements OnDestroy {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);
  private readonly platformId = inject(PLATFORM_ID);

  readonly activeTab = signal<'code' | 'account'>(this.store.accessModalTab());
  readonly restoreCodeControl = new FormControl('', { nonNullable: true });
  readonly creatingCode = signal(false);
  readonly restoringCode = signal(false);
  readonly copied = signal(false);
  readonly turnstileToken = signal<string>('');

  private readonly turnstileHost = viewChild<ElementRef<HTMLElement>>('turnstileHost');
  private turnstileWidgetId: string | null = null;

  constructor() {
    effect(() => {
      const tab = this.activeTab();
      const host = this.turnstileHost();
      if (isPlatformBrowser(this.platformId) && tab === 'code' && host) {
        setTimeout(() => this.tryRenderTurnstile(), 80);
      }
    });
  }

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId) && this.turnstileWidgetId && window.turnstile?.remove) {
      try {
        window.turnstile.remove(this.turnstileWidgetId);
      } catch {
        // Ignore
      }
    }
  }

  private tryRenderTurnstile(): void {
    if (this.turnstileWidgetId) return;
    const siteKey = this.store.clientConfig()?.turnstileSiteKey;
    const enforced = this.store.clientConfig()?.turnstileEnforced;
    const hostEl = this.turnstileHost()?.nativeElement;
    if (!siteKey || !enforced || !hostEl || !window.turnstile) return;
    this.turnstileWidgetId = window.turnstile.render(hostEl, {
      sitekey: siteKey,
      theme: this.prefs.resolvedDark() ? 'dark' : 'light',
      callback: (token: string) => this.turnstileToken.set(token),
    });
  }

  tierLabel(): string {
    const tier = this.store.authTier();
    if (tier === 'oidc') return this.prefs.t('Akun Terverifikasi (4×)', 'Verified Account (4×)');
    if (tier === 'hash') return this.prefs.t('Kode Sesi Anonim', 'Anonymous Session Code');
    return this.prefs.t('Tamu Lokal', 'Local Guest');
  }

  syncLabel(): string {
    const status = this.store.syncStatus();
    if (status === 'syncing') return this.prefs.t('Menyinkronkan…', 'Syncing…');
    if (status === 'offline') return this.prefs.t('Luring · Tersimpan Lokal', 'Offline · Saved Locally');
    if (status === 'local_pending') return this.prefs.t('Tersimpan Lokal · Menunggu Sinkron', 'Saved Locally · Pending Sync');
    return this.prefs.t('Tersinkronisasi', 'Synced');
  }

  async onCreateCode(): Promise<void> {
    this.creatingCode.set(true);
    try {
      await this.store.createSessionCode(this.turnstileToken() || undefined);
    } finally {
      this.creatingCode.set(false);
    }
  }

  async onRestoreCode(event: Event): Promise<void> {
    event.preventDefault();
    const raw = this.restoreCodeControl.value.trim();
    if (!raw) return;
    this.restoringCode.set(true);
    try {
      const ok = await this.store.restoreSessionCode(raw);
      if (ok) {
        this.restoreCodeControl.setValue('');
      }
    } finally {
      this.restoringCode.set(false);
    }
  }

  async copyCode(code: string): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      await navigator.clipboard.writeText(code);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  close(): void {
    this.store.accessModalOpen.set(false);
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }
}
