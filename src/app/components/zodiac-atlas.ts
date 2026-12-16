import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ZodiacSignProfile } from '../models/zodiac.models';
import { UiPrefs } from '../services/ui-prefs';
import { ZodiacStore } from '../services/zodiac-store';

type AtlasTab = 'signs' | 'houses' | 'planets' | 'decans' | 'studies';
type ElementFilter = 'Semua' | 'Api' | 'Tanah' | 'Udara' | 'Air';

@Component({
  selector: 'app-zodiac-atlas',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Header & Sub-Navigation -->
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div class="space-y-1">
          <h1 class="font-display text-2xl sm:text-3xl font-semibold text-slate-950 [text-wrap:balance]">
            {{ prefs.t('Ensiklopedia Bahasa Zodiak', 'Zodiac Language Encyclopedia') }}
          </h1>
          <p class="text-sm text-slate-600 max-w-2xl">
            {{
              prefs.t(
                'Rujukan lengkap 12 zodiak (Tropis, Sidereal & IAU), 12 rumah astrologi, 10 planet beserta martabat esensialnya, 36 dekan, dan kompilasi studi ilmiah empiris.',
                'Complete reference for 12 zodiac signs (Tropical, Sidereal & IAU), 12 astrological houses, 10 planets with essential dignities, 36 decans, and empirical scientific studies.'
              )
            }}
          </p>
        </div>

        <div
          role="tablist"
          [attr.aria-label]="prefs.t('Bagian ensiklopedia zodiak', 'Zodiac encyclopedia sections')"
          class="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start"
        >
          @for (tab of tabs; track tab.key) {
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === tab.key"
              (click)="activeTab.set(tab.key)"
              class="px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              [class.bg-white]="activeTab() === tab.key"
              [class.text-slate-950]="activeTab() === tab.key"
              [class.shadow-xs]="activeTab() === tab.key"
              [class.text-slate-600]="activeTab() !== tab.key"
              [class.hover:text-slate-900]="activeTab() !== tab.key"
            >
              {{ prefs.t(tab.idLabel, tab.enLabel) }}
            </button>
          }
        </div>
      </div>

      @if (store.catalogLoading()) {
        <div class="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
          {{ prefs.t('Memuat pustaka zodiak…', 'Loading zodiac library…') }}
        </div>
      } @else if (store.catalogError()) {
        <div role="alert" class="bg-rose-50 border border-rose-200 rounded-xl p-5 text-sm text-rose-900">
          {{ store.catalogError() }}
        </div>
      } @else {
        <!-- TAB 1: 12 ZODIAK -->
        @if (activeTab() === 'signs') {
          <div class="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-6 items-start">
            <!-- Left Filter + Sign List -->
            <div class="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div class="relative">
                <label for="atlas-search" class="sr-only">{{ prefs.t('Cari zodiak atau arketipe', 'Search sign or archetype') }}</label>
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
                  search
                </mat-icon>
                <input
                  id="atlas-search"
                  type="search"
                  [formControl]="searchControl"
                  (input)="searchTerm.set(searchControl.value)"
                  [placeholder]="prefs.t('Cari zodiak, Sanskerta, atau arketipe...', 'Search sign, Sanskrit, or archetype...')"
                  class="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-600 rounded-lg outline-none min-h-[42px]"
                />
              </div>

              <div class="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg" role="group" [attr.aria-label]="prefs.t('Filter elemen zodiak', 'Filter by element')">
                @for (el of elementFilters; track el.key) {
                  <button
                    type="button"
                    (click)="elementFilter.set(el.key)"
                    class="flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[36px]"
                    [class.bg-white]="elementFilter() === el.key"
                    [class.text-slate-950]="elementFilter() === el.key"
                    [class.shadow-xs]="elementFilter() === el.key"
                    [class.text-slate-600]="elementFilter() !== el.key"
                  >
                    {{ prefs.t(el.idLabel, el.enLabel) }}
                  </button>
                }
              </div>

              <div class="space-y-1 max-h-[540px] overflow-y-auto pr-0.5">
                @for (sign of filteredSigns(); track sign.name) {
                  <button
                    type="button"
                    (click)="selectedSignName.set(sign.name)"
                    class="w-full text-left px-3 py-2.5 rounded-lg border transition-colors min-h-[52px]"
                    [class.bg-blue-50]="selectedSign()?.name === sign.name"
                    [class.border-blue-300]="selectedSign()?.name === sign.name"
                    [class.bg-white]="selectedSign()?.name !== sign.name"
                    [class.border-transparent]="selectedSign()?.name !== sign.name"
                    [class.hover:bg-slate-50]="selectedSign()?.name !== sign.name"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-sm text-slate-950">
                        {{ sign.name }}
                        <span class="font-normal text-slate-500">({{ sign.sanskrit }})</span>
                      </span>
                      <span class="text-xs font-mono tabular-nums text-slate-500">
                        {{ sign.ecliptic_start }}°–{{ sign.ecliptic_end }}°
                      </span>
                    </div>
                    <div class="text-xs text-slate-500 mt-0.5">
                      {{ sign.element }} · {{ sign.modality }} · {{ sign.tropical_dates }}
                    </div>
                  </button>
                } @empty {
                  <p class="text-xs text-slate-500 py-6 text-center">
                    {{ prefs.t('Tidak ada zodiak yang cocok dengan pencarian Anda.', 'No signs match your search.') }}
                  </p>
                }
              </div>
            </div>

            <!-- Right Detail Dossier -->
            @let current = selectedSign();
            @if (current) {
              <article class="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
                <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                  <div class="space-y-1">
                    <div class="text-xs text-slate-500">
                      {{ current.element }} · {{ current.modality }} · {{ prefs.t('Polaritas', 'Polarity') }} {{ current.polarity }} · {{ current.natural_house }}
                    </div>
                    <h2 class="font-display text-2xl sm:text-3xl font-semibold text-slate-950">
                      {{ current.name }}
                      <span class="text-lg font-normal text-slate-500">— {{ current.sanskrit }}</span>
                    </h2>
                    <p class="text-sm font-medium text-amber-800">{{ current.archetype }}</p>
                  </div>

                  <button
                    type="button"
                    (click)="discussSign(current)"
                    class="inline-flex items-center gap-1.5 bg-blue-800 hover:bg-blue-900 text-white text-sm font-medium px-4 py-2 rounded-lg min-h-[42px] transition-colors whitespace-nowrap self-start"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">forum</mat-icon>
                    <span>{{ prefs.t('Diskusikan Zodiak Ini', 'Discuss This Sign') }}</span>
                  </button>
                </div>

                <!-- 3-Calendar Comparison Strip -->
                <dl class="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div>
                    <dt class="text-xs text-slate-500">{{ prefs.t('Tropis (Barat)', 'Tropical (Western)') }}</dt>
                    <dd class="text-sm font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                      {{ current.tropical_dates }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">Sidereal Lahiri (2026)</dt>
                    <dd class="text-sm font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                      {{ current.sidereal_dates_2026 }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-slate-500">{{ prefs.t('Konstelasi IAU', 'IAU Constellation') }}</dt>
                    <dd class="text-sm font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                      {{ current.iau_dates }}
                    </dd>
                  </div>
                </dl>

                <!-- Structural Metadata -->
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span class="text-xs text-slate-500 block">{{ prefs.t('Penguasa Tradisional / Modern', 'Traditional / Modern Ruler') }}</span>
                    <span class="font-medium text-slate-900">
                      {{ current.traditional_ruler }} / {{ current.modern_ruler }}
                    </span>
                  </div>
                  <div>
                    <span class="text-xs text-slate-500 block">{{ prefs.t('Sumbu Oposisi (180°)', 'Opposition Axis (180°)') }}</span>
                    <span class="font-medium text-slate-900">{{ current.opposite }}</span>
                  </div>
                  <div>
                    <span class="text-xs text-slate-500 block">{{ prefs.t('Rentang Ekliptika', 'Ecliptic Span') }}</span>
                    <span class="font-mono font-medium tabular-nums text-slate-900">
                      {{ current.ecliptic_start }}° – {{ current.ecliptic_end }}°
                    </span>
                  </div>
                </div>

                <!-- Integrated vs Shadow -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
                  <div class="space-y-1.5">
                    <h3 class="text-xs font-semibold text-emerald-800">
                      {{ prefs.t('Ekspresi Matang (Integrated)', 'Mature Expression (Integrated)') }}
                    </h3>
                    <p class="text-sm text-slate-700 leading-relaxed">{{ current.integrated }}</p>
                  </div>
                  <div class="space-y-1.5">
                    <h3 class="text-xs font-semibold text-amber-800">
                      {{ prefs.t('Sisi Bayangan (Shadow)', 'Shadow Side') }}
                    </h3>
                    <p class="text-sm text-slate-700 leading-relaxed">{{ current.shadow }}</p>
                  </div>
                </div>

                <!-- Communication, Friendly vs Romantic, Work -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-slate-100">
                  <div class="space-y-3">
                    <div>
                      <h3 class="text-xs font-semibold text-slate-500">
                        {{ prefs.t('Komunikasi & Filter Memori', 'Communication & Memory Filter') }}
                      </h3>
                      <p class="text-sm text-slate-700 mt-1 leading-relaxed">{{ current.memory_comm }}</p>
                    </div>
                    <div>
                      <h3 class="text-xs font-semibold text-slate-500">
                        {{ prefs.t('Sinyal Ramah vs. Romantis', 'Friendly vs. Romantic Signals') }}
                      </h3>
                      <p class="text-sm text-slate-700 mt-1 leading-relaxed">
                        <strong>{{ prefs.t('Ramah biasa:', 'Friendly:') }}</strong> {{ current.friendly_signal }}
                      </p>
                      <p class="text-sm text-slate-700 mt-1.5 leading-relaxed">
                        <strong>{{ prefs.t('Ketertarikan romantis:', 'Romantic interest:') }}</strong> {{ current.romantic_signal }}
                      </p>
                    </div>
                  </div>

                  <div class="space-y-3">
                    <div>
                      <h3 class="text-xs font-semibold text-slate-500">
                        {{ prefs.t('Kekuatan & Tantangan Kerja', 'Work Strengths & Challenges') }}
                      </h3>
                      <p class="text-sm text-slate-700 mt-1 leading-relaxed">
                        <strong>{{ prefs.t('Kekuatan:', 'Strengths:') }}</strong> {{ current.work_strength }}
                      </p>
                      <p class="text-sm text-slate-700 mt-1.5 leading-relaxed">
                        <strong>{{ prefs.t('Tantangan:', 'Challenges:') }}</strong> {{ current.work_challenge }}
                      </p>
                    </div>
                    <div>
                      <h3 class="text-xs font-semibold text-slate-500">
                        {{ prefs.t('Tiga Dekan (Irisan 10°)', 'Three Decans (10° Slices)') }}
                      </h3>
                      <ul class="mt-1.5 space-y-1.5 text-xs text-slate-700">
                        @for (dec of current.decans; track dec[0]) {
                          <li class="leading-relaxed">
                            <span class="font-mono font-semibold text-slate-900">{{ dec[0] }}</span>
                            · <strong>{{ dec[1] }}</strong> — {{ dec[2] }}
                          </li>
                        }
                      </ul>
                    </div>
                  </div>
                </div>
              </article>
            }
          </div>
        }

        <!-- TAB 2: 12 RUMAH ASTROLOGI -->
        @if (activeTab() === 'houses') {
          <div class="space-y-6">
            <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              @for (house of store.catalog()?.houses?.houses ?? []; track house.number) {
                <article class="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                  <div class="flex items-center justify-between text-xs text-slate-500">
                    <span class="font-mono font-semibold tabular-nums text-slate-900">
                      {{ prefs.t('Rumah', 'House') }} {{ house.number }}
                    </span>
                    <span>
                      {{ house.category }}
                      @if (house.angle) {
                        · {{ house.angle }}
                      }
                    </span>
                  </div>
                  <h2 class="font-display text-lg font-semibold text-slate-950">
                    {{ house.name }}
                  </h2>
                  <ul class="list-disc pl-4 space-y-1 text-xs text-slate-700">
                    @for (dom of house.domains; track dom) {
                      <li>{{ dom }}</li>
                    }
                  </ul>
                  <div class="pt-2 border-t border-slate-100 text-xs text-slate-500">
                    {{ prefs.t('Analogi tanda:', 'Sign analogy:') }} {{ house.natural_sign_mnemonic }}
                    @if (house.planetary_joy) {
                      · Planetary Joy: <strong class="text-slate-800">{{ house.planetary_joy }}</strong>
                    }
                  </div>
                </article>
              }
            </div>

            <!-- House Systems Comparison -->
            <div class="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
              <h2 class="font-display text-lg font-semibold text-slate-950">
                {{ prefs.t('Perbandingan Sistem Pembagian Rumah', 'House Division Systems Comparison') }}
              </h2>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                @for (sys of store.catalog()?.houses?.metadata?.house_systems ?? []; track sys.name) {
                  <div class="border border-slate-200 rounded-lg p-3.5 bg-slate-50/60 space-y-1">
                    <div class="text-sm font-semibold text-slate-950">{{ sys.name }}</div>
                    <div class="text-xs text-slate-500">{{ sys.type }}</div>
                    <p class="text-xs text-slate-700 leading-relaxed pt-1">{{ sys.notes }}</p>
                  </div>
                }
              </div>
            </div>
          </div>
        }

        <!-- TAB 3: 10 PLANET & DIGNITIES -->
        @if (activeTab() === 'planets') {
          <div class="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div class="overflow-x-auto">
              <table class="min-w-full text-left text-sm border-collapse">
                <thead class="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th class="px-4 py-3 font-semibold">Planet</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Durasi / Tanda', 'Duration / Sign') }}</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Kecepatan Harian', 'Daily Speed') }}</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Siklus Retrograde', 'Retrograde Cycle') }}</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Domain Psikologis', 'Psychological Domain') }}</th>
                    <th class="px-4 py-3 font-semibold">Domicile / Exaltation</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @for (pl of store.catalog()?.planets?.planets ?? []; track pl.name_id) {
                    <tr class="hover:bg-slate-50/70 align-top">
                      <td class="px-4 py-3.5 whitespace-nowrap">
                        <div class="font-semibold text-slate-950">{{ prefs.lang() === 'en' ? pl.name_en : pl.name_id }}</div>
                        <div class="text-xs text-slate-500">{{ pl.category }}</div>
                      </td>
                      <td class="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {{ pl.approx_per_sign }}
                      </td>
                      <td class="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {{ pl.avg_daily_speed }}
                      </td>
                      <td class="px-4 py-3.5 text-xs text-slate-700">
                        {{ pl.retrograde_cycle }}
                      </td>
                      <td class="px-4 py-3.5 text-xs text-slate-700 max-w-xs leading-relaxed">
                        {{ pl.psychological_domain }}
                      </td>
                      <td class="px-4 py-3.5 text-xs text-slate-700">
                        @if (pl.classical_dignity) {
                          <div><strong>Domicile:</strong> {{ pl.classical_dignity.domicile.join(', ') }}</div>
                          <div>
                            <strong>Exaltation:</strong> {{ pl.classical_dignity.exaltation.sign }} ({{ pl.classical_dignity.exaltation.exact_degree }}°)
                          </div>
                        } @else if (pl.modern_attribution) {
                          <div><strong>Modern:</strong> {{ pl.modern_attribution.domicile.join(', ') }}</div>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <!-- TAB 4: 36 DEKAN -->
        @if (activeTab() === 'decans') {
          <div class="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 class="font-display text-lg font-semibold text-slate-950">
                {{ prefs.t('Tabel 36 Dekan: Triplisitas Modern vs. Chaldean Face', '36 Decans Table: Modern Triplicity vs. Chaldean Face') }}
              </h2>
              <span class="text-xs text-slate-500">{{ prefs.t('Irisan 10° melingkari 360° ekliptika', '10° slices around the 360° ecliptic') }}</span>
            </div>
            <div class="overflow-x-auto">
              <table class="min-w-full text-left text-xs sm:text-sm border-collapse">
                <thead class="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th class="px-4 py-3 font-semibold">#</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Zodiak', 'Sign') }}</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Elemen', 'Element') }}</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Dekan', 'Decan') }}</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Rentang', 'Range') }}</th>
                    <th class="px-4 py-3 font-semibold">{{ prefs.t('Triplisitas Modern', 'Modern Triplicity') }}</th>
                    <th class="px-4 py-3 font-semibold">Chaldean Face</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @for (row of store.catalog()?.decans ?? []; track row.decan_global_id) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="px-4 py-2.5 font-mono tabular-nums text-slate-500">{{ row.decan_global_id }}</td>
                      <td class="px-4 py-2.5 font-semibold text-slate-900">{{ row.sign }}</td>
                      <td class="px-4 py-2.5 text-slate-600">{{ row.element }}</td>
                      <td class="px-4 py-2.5 font-mono tabular-nums text-slate-700">{{ prefs.t('Dekan', 'Decan') }} {{ row.decan_in_sign }}</td>
                      <td class="px-4 py-2.5 font-mono tabular-nums text-slate-700">{{ row.degree_range }}</td>
                      <td class="px-4 py-2.5 text-slate-800">
                        {{ row.modern_triplicity_sign }} ({{ row.modern_triplicity_ruler }})
                      </td>
                      <td class="px-4 py-2.5 font-medium text-amber-900">{{ row.chaldean_face_ruler }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <!-- TAB 5: STUDI ILMIAH -->
        @if (activeTab() === 'studies') {
          <div class="space-y-4">
            <div class="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <h2 class="font-display text-xl font-semibold text-slate-950">
                {{ prefs.t('Ringkasan Bukti Empiris & Psikologi Kognitif (1949–2024)', 'Empirical Evidence & Cognitive Psychology Summary (1949–2024)') }}
              </h2>
              <p class="text-sm text-slate-600 mt-1 max-w-3xl leading-relaxed">
                {{
                  prefs.t(
                    'Lensa ilmiah membedakan keindahan bahasa simbolik dari klaim prediksi kausal. Berikut tujuh rujukan utama yang mendasari prinsip kejujuran epistemik dalam aplikasi ini.',
                    'The scientific lens distinguishes symbolic reflection from causal prediction claims. Below are seven foundational empirical studies guiding epistemic honesty in this workspace.'
                  )
                }}
              </p>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              @for (st of store.catalog()?.studies ?? []; track st.authors + st.year) {
                <article class="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <div class="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span class="font-semibold text-slate-900">{{ st.authors }}</span>
                    <span class="font-mono tabular-nums">{{ st.year }}</span>
                  </div>
                  <div class="text-sm font-medium text-blue-900">{{ st.scope }}</div>
                  <p class="text-xs text-slate-600 leading-relaxed">
                    <strong>{{ prefs.t('Metode:', 'Method:') }}</strong> {{ st.method }}
                  </p>
                  <p class="text-xs text-slate-800 leading-relaxed">
                    <strong>{{ prefs.t('Temuan:', 'Finding:') }}</strong> {{ st.finding }}
                  </p>
                </article>
              }
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class ZodiacAtlas {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);

  readonly activeTab = signal<AtlasTab>('signs');
  readonly elementFilter = signal<ElementFilter>('Semua');
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly searchTerm = signal('');
  readonly selectedSignName = signal<string>('Gemini');

  readonly tabs: { key: AtlasTab; idLabel: string; enLabel: string }[] = [
    { key: 'signs', idLabel: '12 Zodiak', enLabel: '12 Signs' },
    { key: 'houses', idLabel: '12 Rumah', enLabel: '12 Houses' },
    { key: 'planets', idLabel: '10 Planet', enLabel: '10 Planets' },
    { key: 'decans', idLabel: '36 Dekan', enLabel: '36 Decans' },
    { key: 'studies', idLabel: 'Studi Ilmiah', enLabel: 'Scientific Studies' },
  ];

  readonly elementFilters: { key: ElementFilter; idLabel: string; enLabel: string }[] = [
    { key: 'Semua', idLabel: 'Semua', enLabel: 'All' },
    { key: 'Api', idLabel: 'Api', enLabel: 'Fire' },
    { key: 'Tanah', idLabel: 'Tanah', enLabel: 'Earth' },
    { key: 'Udara', idLabel: 'Udara', enLabel: 'Air' },
    { key: 'Air', idLabel: 'Air', enLabel: 'Water' },
  ];

  readonly filteredSigns = computed<ZodiacSignProfile[]>(() => {
    const all = this.store.catalog()?.signs ?? [];
    const el = this.elementFilter();
    const q = this.searchTerm().trim().toLowerCase();
    return all.filter((s) => {
      if (el !== 'Semua' && s.element !== el) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.sanskrit.toLowerCase().includes(q) ||
        s.archetype.toLowerCase().includes(q) ||
        s.traditional_ruler.toLowerCase().includes(q)
      );
    });
  });

  readonly selectedSign = computed<ZodiacSignProfile | null>(() => {
    const list = this.filteredSigns();
    const name = this.selectedSignName();
    return list.find((s) => s.name === name) ?? list[0] ?? null;
  });

  discussSign(sign: ZodiacSignProfile): void {
    void this.store.askFromOtherView(
      this.prefs.t(
        `Berikan analisis mendalam dua lensa untuk zodiak ${sign.name} (${sign.element}, ${sign.modality}): sisi integrated vs shadow, gaya komunikasi & kerja, serta pengingat rasionalnya.`,
        `Provide an in-depth dual-lens analysis of ${sign.name} (${sign.element}, ${sign.modality}): integrated vs shadow traits, communication & work style, and rational reminders.`,
      ),
    );
  }
}
