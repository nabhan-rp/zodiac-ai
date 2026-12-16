import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PWA_MULTI_OS_GUIDES, PwaOsKey } from '../../lib/pwa-platform';
import { PwaManager } from '../services/pwa';
import { UiPrefs } from '../services/ui-prefs';

@Component({
  selector: 'app-pwa-install-modal',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
      tabindex="-1"
      (click)="onBackdropClick($event)"
      (keydown.escape)="close()"
    >
      <div
        class="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <!-- Header -->
        <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <img
              src="icon.svg"
              alt="Cakrawala Zodiak"
              width="36"
              height="36"
              class="w-9 h-9 rounded-xl shrink-0 border border-slate-200"
            />
            <div class="min-w-0">
              <h2 id="pwa-modal-title" class="font-display text-lg font-semibold text-slate-950 truncate">
                {{ prefs.t('Pasang Cakrawala Zodiak', 'Install Cakrawala Zodiak') }}
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                {{
                  prefs.t(
                    'Akses cepat dari layar utama atau dock, lengkap dengan mode luring.',
                    'Quick launch from your home screen or dock with offline tools.'
                  )
                }}
              </p>
            </div>
          </div>
          <button
            type="button"
            (click)="close()"
            [attr.aria-label]="prefs.t('Tutup panduan pemasangan', 'Close install guide')"
            class="p-2 text-slate-400 hover:text-slate-700 rounded-lg min-h-[38px] min-w-[38px] flex items-center justify-center shrink-0"
          >
            <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">close</mat-icon>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-5">
          <!-- Detected Platform + Instant Native Install -->
          <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-0.5">
              <div class="text-xs font-medium text-slate-500">
                {{ prefs.t('Perangkat terdeteksi', 'Detected device') }}
              </div>
              <div class="text-sm font-semibold text-slate-950">
                {{ pwa.platformProfile().osLabel }} · {{ pwa.platformProfile().browserLabel }}
              </div>
            </div>

            @if (pwa.canNativeInstall()) {
              <button
                type="button"
                (click)="pwa.promptNativeInstall()"
                [disabled]="pwa.installing()"
                class="inline-flex items-center justify-center gap-1.5 bg-blue-800 hover:bg-blue-900 disabled:bg-slate-300 text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-xl min-h-[42px] whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">download</mat-icon>
                <span>
                  {{
                    pwa.installing()
                      ? prefs.t('Memasang…', 'Installing…')
                      : prefs.t('Pasang Sekarang', 'Install Now')
                  }}
                </span>
              </button>
            } @else {
              <span class="text-xs font-medium text-blue-800">
                {{ prefs.t('Ikuti panduan singkat di bawah', 'Follow the quick steps below') }}
              </span>
            }
          </div>

          <!-- Multi-OS Tabs -->
          <div class="space-y-3">
            <div
              class="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto"
              role="tablist"
              [attr.aria-label]="prefs.t('Pilih sistem operasi', 'Select operating system')"
            >
              @for (g of guides; track g.os) {
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="selectedOs() === g.os"
                  (click)="selectedOs.set(g.os)"
                  class="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[38px]"
                  [class.bg-white]="selectedOs() === g.os"
                  [class.text-slate-950]="selectedOs() === g.os"
                  [class.shadow-xs]="selectedOs() === g.os"
                  [class.text-slate-600]="selectedOs() !== g.os"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">{{ g.icon }}</mat-icon>
                  <span>{{ prefs.t(g.tabLabelId, g.tabLabelEn) }}</span>
                </button>
              }
            </div>

            <!-- Steps per Browser on Selected OS -->
            @let currentGuide = activeGuide();
            <div class="space-y-3">
              @for (b of currentGuide.browsers; track b.nameId) {
                <div class="border border-slate-200 rounded-xl p-4 space-y-2">
                  <h3 class="text-xs sm:text-sm font-semibold text-slate-950">
                    {{ prefs.t(b.nameId, b.nameEn) }}
                  </h3>
                  <ol class="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                    @for (step of b.steps; track $index) {
                      <li>{{ prefs.t(step.id, step.en) }}</li>
                    }
                  </ol>
                </div>
              }
            </div>
          </div>

          <!-- Offline Capabilities Note -->
          <div class="border-t border-slate-200 pt-4 flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-emerald-700 shrink-0 mt-0.5">offline_pin</mat-icon>
            <div>
              <strong class="text-slate-900">
                {{ prefs.t('Tetap Berguna Saat Luring:', 'Works Offline:') }}
              </strong>
              {{
                prefs.t(
                  'Antarmuka utama, Kalkulator 360°, Ensiklopedia 12 Zodiak, dan riwayat percakapan lokal tetap dapat dibuka tanpa internet dan tersinkron otomatis saat kembali daring.',
                  'The app shell, 360° Calculator, 12-Sign Encyclopedia, and local chat history remain accessible offline and sync automatically when back online.'
                )
              }}
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PwaInstallModal {
  protected readonly pwa = inject(PwaManager);
  protected readonly prefs = inject(UiPrefs);

  readonly guides = PWA_MULTI_OS_GUIDES;
  readonly selectedOs = signal<PwaOsKey>(this.pwa.platformProfile().os);

  readonly activeGuide = computed(() => {
    const key = this.selectedOs();
    return this.guides.find((g) => g.os === key) ?? this.guides[0];
  });

  close(): void {
    this.pwa.closeInstallGuide();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }
}
