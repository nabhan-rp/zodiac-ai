import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { UiPrefs } from '../services/ui-prefs';
import { ZodiacStore } from '../services/zodiac-store';

interface PublicReleaseEntry {
  version: string;
  date: string;
  badgeId: string;
  badgeEn: string;
  summaryId: string;
  summaryEn: string;
  highlights: { id: string; en: string }[];
}

@Component({
  selector: 'app-public-changelog-modal',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="changelog-modal-title"
      tabindex="-1"
      (click)="onBackdropClick($event)"
      (keydown.escape)="close()"
    >
      <div
        class="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
      >
        <!-- Header -->
        <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="changelog-modal-title" class="font-display text-lg font-semibold text-slate-950">
              {{ prefs.t('Catatan Pembaruan', 'What’s New & Changelog') }}
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">
              {{ prefs.t('Riwayat fitur dan penyempurnaan terbaru di Cakrawala Zodiak.', 'Latest features and improvements in Cakrawala Zodiak.') }}
            </p>
          </div>
          <button
            type="button"
            (click)="close()"
            [attr.aria-label]="prefs.t('Tutup catatan pembaruan', 'Close changelog')"
            class="p-2 text-slate-400 hover:text-slate-700 rounded-lg min-h-[38px] min-w-[38px] flex items-center justify-center"
          >
            <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">close</mat-icon>
          </button>
        </div>

        <!-- Release Timeline -->
        <div class="p-5 overflow-y-auto space-y-6">
          @for (rel of releases; track rel.version) {
            <article class="border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 bg-slate-50/50">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div class="flex items-center gap-2.5">
                  <span class="font-mono text-sm font-bold text-slate-950">{{ rel.version }}</span>
                  <span class="text-xs font-medium text-blue-800">
                    {{ prefs.t(rel.badgeId, rel.badgeEn) }}
                  </span>
                </div>
                <span class="font-mono text-xs tabular-nums text-slate-500">{{ rel.date }}</span>
              </div>

              <p class="text-sm text-slate-700 leading-relaxed">
                {{ prefs.t(rel.summaryId, rel.summaryEn) }}
              </p>

              <ul class="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                @for (item of rel.highlights; track $index) {
                  <li>{{ prefs.t(item.id, item.en) }}</li>
                }
              </ul>
            </article>
          }
        </div>
      </div>
    </div>
  `,
})
export class PublicChangelogModal {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);

  readonly releases: PublicReleaseEntry[] = [
    {
      version: 'v2.0.0',
      date: '2026-12-16',
      badgeId: 'Rilis Utama · Ruang Kerja Lengkap',
      badgeEn: 'Major Release · Full AI Workspace',
      summaryId:
        'Pembaruan menyeluruh yang menghadirkan 4 mode sumber jawaban, pemilihan model cerdas otomatis per pertanyaan, kontrol percakapan presisi, ruang kolaborasi real-time, suara dua arah, tampilan gelap/terang/sistem, dan dukungan dwibahasa.',
      summaryEn:
        'A comprehensive release introducing 4 answer source modes, dynamic per-turn smart model routing, granular conversation controls, real-time collaborative rooms, two-way voice, system/dark/light themes, and full EN/ID bilingual support.',
      highlights: [
        {
          id: 'Antarmuka Dwibahasa (Indonesia & English) serta Pengalih Tema (Sistem / Terang / Gelap) yang tersimpan otomatis.',
          en: 'Full Bilingual UI (Indonesian & English) plus persistent Theme Switcher (System / Light / Dark).',
        },
        {
          id: '4 Mode Sumber: Pustaka Zodiak, Dokumen Saja (anti-halusinasi ketat khusus berkas unggahan), Web Search, dan Murni AI.',
          en: '4 Source Modes: Zodiac Library, Uploaded Docs Only (strict anti-hallucination grounding), Web Search, and Pure AI.',
        },
        {
          id: 'Auto Smart Routing dinamis di setiap pertanyaan + 4 tingkat penalaran (Cepat, Low, High, Hard) dan pilihan multi-model.',
          en: 'Dynamic per-turn Auto Smart Routing + 4 reasoning levels (Fast, Low, High, Hard) and multi-model selection.',
        },
        {
          id: 'Kontrol percakapan lengkap: Pin, Cari, Duplikasi seluruh obrolan, Fork dari balasan AI mana pun, Tempat Sampah 14 hari, kutip-balas teks parsial, dan hapus pesan individual (pengguna maupun AI).',
          en: 'Granular conversation controls: Pin, Search, Duplicate full chat, Fork from any AI reply, 14-day Recycle Bin, partial text quote-reply, and individual message deletion (both user and AI).',
        },
        {
          id: 'Memori cerdas lintas 16 percakapan terakhir, Preset Instruksi Khusus, dan Studio Persona AI kustom.',
          en: 'Optimized memory across your 16 most recent conversations, Preset Custom Instructions, and Custom AI Persona Studio.',
        },
        {
          id: 'Kode Sesi Anonim lintas perangkat & opsi Masuk dengan VZ Account lengkap dengan sinkronisasi otomatis saat kembali daring.',
          en: 'Cross-device Anonymous Session Code & optional VZ Account sign-in with automatic offline-to-online sync.',
        },
        {
          id: 'Ruang Diskusi Kolaboratif Real-Time dengan tautan/kode 6 karakter, PIN, kunci akses, ruang tunggu host, serta fitur suara (Dengarkan jawaban & Rekam pertanyaan).',
          en: 'Real-Time Collaborative Chatrooms with invite links/6-char join codes, PIN, access keys, host waiting room, plus voice playback & voice input.',
        },
      ],
    },
    {
      version: 'v1.0.0',
      date: '2026-12-16',
      badgeId: 'Rilis Perdana',
      badgeEn: 'Initial Release',
      summaryId:
        'Peluncuran awal Cakrawala Zodiak dengan pendekatan Dua Lensa (Simbolis & Ilmiah), kalkulator geometri astronomi 360°, ensiklopedia lengkap, dan analisis berkas.',
      summaryEn:
        'Initial launch of Cakrawala Zodiak featuring the Dual-Lens approach (Symbolic & Scientific), deterministic 360° astrology calculator, complete encyclopedia, and document analyzer.',
      highlights: [
        {
          id: 'Asisten tanya jawab pustaka bahasa zodiak lengkap dengan rujukan sumber.',
          en: 'Zodiac knowledge Q&A assistant with grounded citations.',
        },
        {
          id: 'Kalkulator Aspek 360° (deteksi out-of-sign), Essential Dignity klasik, 36 Dekan, konversi Sidereal Lahiri, dan Matriks Sinastri 144 Pasangan.',
          en: '360° Aspect Calculator (with out-of-sign detection), classical Essential Dignity, 36 Decans, Sidereal Lahiri conversion, and 144-Pair Synastry Matrix.',
        },
        {
          id: 'Ensiklopedia 12 Zodiak, 12 Rumah, 10 Planet, 36 Dekan, dan 7 Studi Empiris Ilmiah (1949–2024).',
          en: 'Encyclopedia covering 12 Signs, 12 Houses, 10 Planets, 36 Decans, and 7 Empirical Scientific Studies (1949–2024).',
        },
        {
          id: 'Analisis berkas PDF, Word, Excel, PowerPoint, dan teks dengan ekstraksi poin terstruktur.',
          en: 'Document analyzer for PDF, Word, Excel, PowerPoint, and text files with structured extraction.',
        },
      ],
    },
  ];

  close(): void {
    this.store.changelogModalOpen.set(false);
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }
}
