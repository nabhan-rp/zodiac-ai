import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  analyzePlacement,
  detectAspectBetween,
  PLANET_ORDER,
  PlanetNameId,
  SIGN_ORDER,
  ZodiacSignName,
} from '../../lib/astrology-engine';
import { UiPrefs } from '../services/ui-prefs';
import { ZodiacStore } from '../services/zodiac-store';
import { EclipticWheel } from './ecliptic-wheel';

type CalculatorTab = 'aspect' | 'dignity' | 'synastry';

@Component({
  selector: 'app-astrology-calculator',
  imports: [ReactiveFormsModule, MatIconModule, EclipticWheel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Page Header + Segmented Mode Bar -->
      <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div class="space-y-1">
          <h1 class="font-display text-2xl sm:text-3xl font-semibold text-slate-950 [text-wrap:balance]">
            {{ prefs.t('Kalkulator Geometri & Martabat Planet', 'Planetary Geometry & Dignity Calculator') }}
          </h1>
          <p class="text-sm text-slate-600 max-w-2xl">
            {{
              prefs.t(
                'Hitung sudut aspek 360° termasuk deteksi out-of-sign, skor Essential Dignity klasik, 36 Dekan, konversi Sidereal Lahiri, serta matriks 144 pasangan zodiak.',
                'Compute 360° aspect angles with out-of-sign detection, classical Essential Dignity scores, 36 Decans, Sidereal Lahiri conversion, and the 144-pair zodiac matrix.'
              )
            }}
          </p>
        </div>

        <div
          role="tablist"
          [attr.aria-label]="prefs.t('Mode kalkulator zodiak', 'Zodiac calculator mode')"
          class="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start max-w-full overflow-x-auto"
        >
          @for (tab of tabs; track tab.key) {
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === tab.key"
              (click)="activeTab.set(tab.key)"
              class="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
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

      <!-- TAB 1: ASPECT 360° CALCULATOR + SVG ECLIPTIC WHEEL -->
      @if (activeTab() === 'aspect') {
        <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
          <!-- Controls & Breakdown -->
          <div class="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="font-display text-lg font-semibold text-slate-950">
                {{ prefs.t('Parameter Dua Titik Ekliptika', 'Two Ecliptic Point Parameters') }}
              </h2>
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  (click)="applyAspectPreset('Aries', 27, 'Scorpio', 4)"
                  class="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Aries 27° vs Scorpio 4°
                </button>
                <button
                  type="button"
                  (click)="applyAspectPreset('Pisces', 28, 'Cancer', 1)"
                  class="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Pisces 28° vs Cancer 1°
                </button>
                <button
                  type="button"
                  (click)="applyAspectPreset('Leo', 15, 'Sagitarius', 15)"
                  class="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Leo 15° vs Sagitarius 15°
                </button>
              </div>
            </div>

            <form [formGroup]="aspectForm" class="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <!-- Point A -->
              <fieldset class="space-y-3 border border-slate-200 rounded-xl p-4 bg-slate-50/50">
                <legend class="text-xs font-semibold text-blue-800 px-1">{{ prefs.t('Titik A', 'Point A') }}</legend>
                <div>
                  <label for="sign-a" class="block text-xs font-medium text-slate-600 mb-1">{{ prefs.t('Zodiak A', 'Sign A') }}</label>
                  <select
                    id="sign-a"
                    formControlName="sign1"
                    (change)="syncAspect()"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                  >
                    @for (sign of signs; track sign) {
                      <option [value]="sign">{{ sign }}</option>
                    }
                  </select>
                </div>
                <div>
                  <div class="flex items-center justify-between text-xs mb-1">
                    <label for="deg-a" class="font-medium text-slate-600">{{ prefs.t('Derajat dalam Zodiak (0°–29,9°)', 'Degree in Sign (0°–29.9°)') }}</label>
                    <span class="font-mono tabular-nums font-semibold text-slate-900">{{ deg1Val() }}°</span>
                  </div>
                  <input
                    id="deg-a"
                    type="number"
                    step="0.5"
                    min="0"
                    max="29.9"
                    formControlName="deg1"
                    (input)="syncAspect()"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 min-h-[42px]"
                  />
                </div>
              </fieldset>

              <!-- Point B -->
              <fieldset class="space-y-3 border border-slate-200 rounded-xl p-4 bg-slate-50/50">
                <legend class="text-xs font-semibold text-amber-800 px-1">{{ prefs.t('Titik B', 'Point B') }}</legend>
                <div>
                  <label for="sign-b" class="block text-xs font-medium text-slate-600 mb-1">{{ prefs.t('Zodiak B', 'Sign B') }}</label>
                  <select
                    id="sign-b"
                    formControlName="sign2"
                    (change)="syncAspect()"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                  >
                    @for (sign of signs; track sign) {
                      <option [value]="sign">{{ sign }}</option>
                    }
                  </select>
                </div>
                <div>
                  <div class="flex items-center justify-between text-xs mb-1">
                    <label for="deg-b" class="font-medium text-slate-600">{{ prefs.t('Derajat dalam Zodiak (0°–29,9°)', 'Degree in Sign (0°–29.9°)') }}</label>
                    <span class="font-mono tabular-nums font-semibold text-slate-900">{{ deg2Val() }}°</span>
                  </div>
                  <input
                    id="deg-b"
                    type="number"
                    step="0.5"
                    min="0"
                    max="29.9"
                    formControlName="deg2"
                    (input)="syncAspect()"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 min-h-[42px]"
                  />
                </div>
              </fieldset>
            </form>

            <!-- Results Metric Grid -->
            @let res = aspectResult();
            <div class="border-t border-slate-200 pt-5 space-y-4">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div class="text-xs text-slate-500">{{ prefs.t('Sudut Aktual', 'Actual Angle') }}</div>
                  <div class="text-2xl font-mono font-semibold tabular-nums text-slate-950 mt-0.5">
                    {{ res.actualAngle.toFixed(2) }}°
                  </div>
                </div>
                <div>
                  <div class="text-xs text-slate-500">{{ prefs.t('Aspek Terdeteksi', 'Detected Aspect') }}</div>
                  <div class="text-lg font-semibold text-slate-950 mt-1 leading-tight">
                    {{ res.aspect }}
                  </div>
                  <div class="text-xs text-slate-500">{{ res.aspectLabelId }}</div>
                </div>
                <div>
                  <div class="text-xs text-slate-500">{{ prefs.t('Toleransi Orb', 'Orb Tolerance') }}</div>
                  <div class="text-2xl font-mono font-semibold tabular-nums text-slate-950 mt-0.5">
                    {{ res.orb !== null ? res.orb.toFixed(2) + '°' : '—' }}
                  </div>
                </div>
                <div>
                  <div class="text-xs text-slate-500">{{ prefs.t('Status Tanda', 'Sign Status') }}</div>
                  <div
                    class="text-sm font-semibold mt-1.5"
                    [class.text-amber-700]="res.isOutOfSign"
                    [class.text-emerald-700]="!res.isOutOfSign"
                  >
                    {{ res.isOutOfSign ? 'Out-of-Sign' : prefs.t('In-Sign Standar', 'Standard In-Sign') }}
                  </div>
                  <div class="text-xs font-mono tabular-nums text-slate-500">
                    {{ prefs.t('Jarak tanda', 'Whole-sign angle') }} {{ res.wholeSignAngle }}°
                  </div>
                </div>
              </div>

              <p class="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 leading-relaxed">
                {{ res.interpretationNote }}
              </p>

              <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span class="text-xs text-slate-500">
                  {{ prefs.t('Kategori dinamika:', 'Dynamics category:') }}
                  <strong class="text-slate-800">{{ res.category }}</strong>
                </span>
                <button
                  type="button"
                  (click)="askAspectInAi()"
                  class="inline-flex items-center gap-1.5 bg-blue-800 hover:bg-blue-900 text-white text-sm font-medium px-4 py-2 rounded-lg min-h-[42px] transition-colors whitespace-nowrap"
                >
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">forum</mat-icon>
                  <span>{{ prefs.t('Tanyakan Analisis ke AI', 'Ask AI to Analyze') }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Right Column: Live 360° Ecliptic SVG Wheel -->
          <div class="bg-white border border-slate-200 rounded-xl p-5 flex flex-col items-center">
            <div class="w-full flex items-center justify-between mb-3">
              <h2 class="text-sm font-semibold text-slate-900">{{ prefs.t('Diagram Ekliptika 360°', '360° Ecliptic Diagram') }}</h2>
              <span class="text-xs font-mono text-slate-500">{{ prefs.t('12 Tanda · 36 Dekan', '12 Signs · 36 Decans') }}</span>
            </div>
            <app-ecliptic-wheel [aspectResult]="aspectResult()" />
          </div>
        </div>
      }

      <!-- TAB 2: ESSENTIAL DIGNITY, DECANS, TERMS & SIDEREAL LAHIRI -->
      @if (activeTab() === 'dignity') {
        <div class="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-6 items-start">
          <form
            [formGroup]="dignityForm"
            class="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <h2 class="font-display text-lg font-semibold text-slate-950">
              {{ prefs.t('Posisi Planet Tropis', 'Tropical Planetary Placement') }}
            </h2>

            <div>
              <label for="dig-planet" class="block text-xs font-medium text-slate-600 mb-1">Planet</label>
              <select
                id="dig-planet"
                formControlName="planet"
                (change)="syncDignity()"
                class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px]"
              >
                @for (pl of planets; track pl) {
                  <option [value]="pl">{{ pl }}</option>
                }
              </select>
            </div>

            <div>
              <label for="dig-sign" class="block text-xs font-medium text-slate-600 mb-1">{{ prefs.t('Zodiak (Tropis)', 'Sign (Tropical)') }}</label>
              <select
                id="dig-sign"
                formControlName="sign"
                (change)="syncDignity()"
                class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px]"
              >
                @for (sign of signs; track sign) {
                  <option [value]="sign">{{ sign }}</option>
                }
              </select>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="dig-deg" class="block text-xs font-medium text-slate-600 mb-1">{{ prefs.t('Derajat (0–29,9)', 'Degree (0–29.9)') }}</label>
                <input
                  id="dig-deg"
                  type="number"
                  step="0.5"
                  min="0"
                  max="29.9"
                  formControlName="degree"
                  (input)="syncDignity()"
                  class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 min-h-[42px]"
                />
              </div>
              <div>
                <label for="dig-year" class="block text-xs font-medium text-slate-600 mb-1">{{ prefs.t('Tahun Lahiri', 'Lahiri Year') }}</label>
                <input
                  id="dig-year"
                  type="number"
                  min="1900"
                  max="2100"
                  formControlName="year"
                  (input)="syncDignity()"
                  class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 min-h-[42px]"
                />
              </div>
            </div>

            <div class="pt-2 border-t border-slate-200 space-y-2">
              <div class="text-xs font-medium text-slate-500">{{ prefs.t('Contoh Cepat', 'Quick Presets') }}</div>
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  (click)="applyDignityPreset('Venus', 'Pisces', 27)"
                  class="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Venus 27° Pisces
                </button>
                <button
                  type="button"
                  (click)="applyDignityPreset('Matahari', 'Leo', 15.5)"
                  class="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Matahari 15,5° Leo
                </button>
                <button
                  type="button"
                  (click)="applyDignityPreset('Bulan', 'Capricorn', 10)"
                  class="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Bulan 10° Capricorn
                </button>
              </div>
            </div>
          </form>

          @let dig = dignityResult();
          <div class="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
            <div class="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div class="text-xs text-slate-500">
                  {{ dig.essentialDignity.system }} · {{ prefs.t('Elemen', 'Element') }} {{ dig.input.element }}
                </div>
                <h2 class="font-display text-2xl font-semibold text-slate-950 mt-0.5">
                  {{ dig.input.planet }} {{ prefs.t('di', 'in') }} {{ dig.input.tropicalFormatted }}
                </h2>
                <div class="text-xs font-mono tabular-nums text-slate-500 mt-1">
                  {{ prefs.t('Bujur absolut Tropis:', 'Absolute Tropical longitude:') }} {{ dig.input.tropicalAbsoluteDeg }}°
                </div>
              </div>

              @if (dig.essentialDignity.computedScoreExTriplicity !== null) {
                <div class="text-right">
                  <div class="text-xs text-slate-500">{{ prefs.t('Skor Lilly (ex-Triplicity)', 'Lilly Score (ex-Triplicity)') }}</div>
                  <div
                    class="text-3xl font-mono font-bold tabular-nums"
                    [class.text-emerald-700]="dig.essentialDignity.computedScoreExTriplicity > 0"
                    [class.text-rose-700]="dig.essentialDignity.computedScoreExTriplicity < 0"
                    [class.text-slate-800]="dig.essentialDignity.computedScoreExTriplicity === 0"
                  >
                    {{ dig.essentialDignity.computedScoreExTriplicity >= 0 ? '+' : '' }}{{ dig.essentialDignity.computedScoreExTriplicity }}
                  </div>
                </div>
              }
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div class="space-y-2">
                <h3 class="text-xs font-semibold text-slate-500">
                  {{ prefs.t('Status Martabat Esensial', 'Essential Dignity Status') }}
                </h3>
                <ul class="space-y-1.5 text-sm text-slate-800">
                  @for (cond of dig.essentialDignity.conditions; track cond) {
                    <li class="font-medium">{{ cond }}</li>
                  }
                </ul>
                <p class="text-xs text-slate-500 leading-relaxed">
                  {{ dig.essentialDignity.sectNote }}
                </p>
              </div>

              <div class="space-y-2">
                <h3 class="text-xs font-semibold text-slate-500">
                  {{ prefs.t('Dekan & Egyptian Terms', 'Decans & Egyptian Terms') }}
                </h3>
                <dl class="space-y-1.5 text-sm">
                  <div class="flex justify-between gap-2">
                    <dt class="text-slate-500">{{ prefs.t('Dekan', 'Decan') }} ({{ dig.decans.degreeBand }})</dt>
                    <dd class="font-medium text-slate-900">{{ prefs.t('Dekan', 'Decan') }} {{ dig.decans.decanNumber }}</dd>
                  </div>
                  <div class="flex justify-between gap-2">
                    <dt class="text-slate-500">{{ prefs.t('Triplisitas Modern', 'Modern Triplicity') }}</dt>
                    <dd class="font-medium text-slate-900">
                      {{ dig.decans.modernTriplicity.subSign }} ({{ dig.decans.modernTriplicity.subRuler }})
                    </dd>
                  </div>
                  <div class="flex justify-between gap-2">
                    <dt class="text-slate-500">Chaldean Face</dt>
                    <dd class="font-medium text-slate-900">{{ dig.decans.traditionalChaldeanFaceRuler }}</dd>
                  </div>
                  <div class="flex justify-between gap-2">
                    <dt class="text-slate-500">{{ prefs.t('Penguasa Egyptian Term', 'Egyptian Term Ruler') }}</dt>
                    <dd class="font-medium text-slate-900">{{ dig.egyptianTermRuler }}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <!-- Sidereal Lahiri Conversion Block -->
            <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div class="space-y-1">
                <div class="text-xs font-medium text-slate-500">
                  {{ prefs.t('Konversi Sidereal Veda', 'Vedic Sidereal Conversion') }} (Lahiri Ayanamsa {{ dig.siderealLahiri.year }}: {{ dig.siderealLahiri.ayanamsaDms }})
                </div>
                <div class="text-lg font-mono font-semibold tabular-nums text-slate-950">
                  {{ dig.siderealLahiri.siderealFormatted }}
                </div>
                <div class="text-xs text-slate-600">
                  {{
                    dig.siderealLahiri.shiftedSign
                      ? prefs.t('Bergeser ke tanda sebelumnya dibanding zodiak Tropis Barat.', 'Shifts to the previous sign compared to Western Tropical zodiac.')
                      : prefs.t('Tetap berada pada tanda zodiak yang sama dengan Tropis Barat.', 'Remains in the same sign as Western Tropical zodiac.')
                  }}
                </div>
              </div>

              <button
                type="button"
                (click)="askDignityInAi()"
                class="inline-flex items-center gap-1.5 bg-blue-800 hover:bg-blue-900 text-white text-sm font-medium px-4 py-2 rounded-lg min-h-[42px] transition-colors whitespace-nowrap self-start sm:self-center"
              >
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">forum</mat-icon>
                <span>{{ prefs.t('Bahas Penempatan Ini', 'Discuss Placement') }}</span>
              </button>
            </div>
          </div>
        </div>
      }

      <!-- TAB 3: 144-PAIR SYNASTRY MATRIX LOOKUP -->
      @if (activeTab() === 'synastry') {
        <div class="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <form [formGroup]="synastryForm" class="flex flex-wrap items-end gap-4">
              <div>
                <label for="syn-a" class="block text-xs font-medium text-slate-600 mb-1">{{ prefs.t('Zodiak Pihak A', 'Person A Sign') }}</label>
                <select
                  id="syn-a"
                  formControlName="signA"
                  (change)="syncSynastry()"
                  class="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px] min-w-[160px]"
                >
                  @for (sign of signs; track sign) {
                    <option [value]="sign">{{ sign }}</option>
                  }
                </select>
              </div>
              <div>
                <label for="syn-b" class="block text-xs font-medium text-slate-600 mb-1">{{ prefs.t('Zodiak Pihak B', 'Person B Sign') }}</label>
                <select
                  id="syn-b"
                  formControlName="signB"
                  (change)="syncSynastry()"
                  class="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px] min-w-[160px]"
                >
                  @for (sign of signs; track sign) {
                    <option [value]="sign">{{ sign }}</option>
                  }
                </select>
              </div>
            </form>

            <button
              type="button"
              (click)="askSynastryInAi()"
              class="inline-flex items-center gap-1.5 bg-blue-800 hover:bg-blue-900 text-white text-sm font-medium px-4 py-2 rounded-lg min-h-[42px] transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">forum</mat-icon>
              <span>{{ prefs.t('Analisis Sinastri di AI', 'Analyze Synastry in AI') }}</span>
            </button>
          </div>

          @let pair = synastryRow();
          @if (pair) {
            <div class="border-t border-slate-200 pt-5 space-y-5">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div class="bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <div class="text-xs text-slate-500">{{ prefs.t('Sudut & Aspek Tanda', 'Sign Angle & Aspect') }}</div>
                  <div class="text-xl font-mono font-semibold tabular-nums text-slate-950 mt-1">
                    {{ pair.angle_deg }}° · {{ pair.aspect }}
                  </div>
                </div>
                <div class="bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <div class="text-xs text-slate-500">{{ prefs.t('Kategori Dinamika', 'Dynamics Category') }}</div>
                  <div class="text-lg font-semibold text-slate-950 mt-1">
                    {{ pair.category }}
                  </div>
                </div>
                <div class="bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <div class="text-xs text-slate-500">{{ prefs.t('Pola Struktural', 'Structural Pattern') }}</div>
                  <div class="text-sm font-medium text-slate-800 mt-1 leading-snug">
                    {{ pair.structural_pattern }}
                  </div>
                </div>
              </div>

              @let profA = signProfileA();
              @let profB = signProfileB();
              @if (profA && profB) {
                <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div class="border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div class="flex items-center justify-between">
                      <h3 class="font-display text-lg font-semibold text-slate-950">{{ profA.name }}</h3>
                      <span class="text-xs text-slate-500">{{ profA.element }} · {{ profA.modality }}</span>
                    </div>
                    <p class="text-xs text-slate-600"><strong>{{ prefs.t('Memori & Komunikasi:', 'Memory & Communication:') }}</strong> {{ profA.memory_comm }}</p>
                    <p class="text-xs text-slate-600"><strong>{{ prefs.t('Sinyal Ramah:', 'Friendly Signal:') }}</strong> {{ profA.friendly_signal }}</p>
                    <p class="text-xs text-slate-600"><strong>{{ prefs.t('Sinyal Romantis:', 'Romantic Signal:') }}</strong> {{ profA.romantic_signal }}</p>
                  </div>

                  <div class="border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div class="flex items-center justify-between">
                      <h3 class="font-display text-lg font-semibold text-slate-950">{{ profB.name }}</h3>
                      <span class="text-xs text-slate-500">{{ profB.element }} · {{ profB.modality }}</span>
                    </div>
                    <p class="text-xs text-slate-600"><strong>{{ prefs.t('Memori & Komunikasi:', 'Memory & Communication:') }}</strong> {{ profB.memory_comm }}</p>
                    <p class="text-xs text-slate-600"><strong>{{ prefs.t('Sinyal Ramah:', 'Friendly Signal:') }}</strong> {{ profB.friendly_signal }}</p>
                    <p class="text-xs text-slate-600"><strong>{{ prefs.t('Sinyal Romantis:', 'Romantic Signal:') }}</strong> {{ profB.romantic_signal }}</p>
                  </div>
                </div>
              }

              <p class="text-xs text-slate-500 leading-relaxed">
                {{
                  prefs.t(
                    'Catatan empiris: Matriks ini memetakan geometri simbolik Zodiak Matahari. Studi sensus David Voas (2007) atas 10 juta pasangan menikah membuktikan kecocokan hubungan nyata ditentukan oleh komunikasi, keselarasan nilai, dan rasa hormat—bukan tanda kelahiran.',
                    'Empirical note: This matrix maps symbolic Sun-sign geometry. David Voas (2007) census analysis of 10 million married couples showed real-world compatibility depends on communication, shared values, and respect—not birth signs.'
                  )
                }}
              </p>
            </div>
          } @else {
            <p class="text-sm text-slate-500 py-4">{{ prefs.t('Memuat matriks 144 pasangan…', 'Loading 144-pair matrix…') }}</p>
          }
        </div>
      }
    </div>
  `,
})
export class AstrologyCalculator {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);

  readonly activeTab = signal<CalculatorTab>('aspect');
  readonly signs = SIGN_ORDER;
  readonly planets = PLANET_ORDER;

  readonly tabs: { key: CalculatorTab; idLabel: string; enLabel: string }[] = [
    { key: 'aspect', idLabel: 'Aspek 360°', enLabel: '360° Aspects' },
    { key: 'dignity', idLabel: 'Essential Dignity & Sidereal', enLabel: 'Essential Dignity & Sidereal' },
    { key: 'synastry', idLabel: 'Sinastri 144 Pasangan', enLabel: '144-Pair Synastry' },
  ];

  readonly aspectForm = new FormGroup({
    sign1: new FormControl<ZodiacSignName>('Aries', { nonNullable: true }),
    deg1: new FormControl<number>(27, { nonNullable: true }),
    sign2: new FormControl<ZodiacSignName>('Scorpio', { nonNullable: true }),
    deg2: new FormControl<number>(4, { nonNullable: true }),
  });

  readonly sign1Val = signal<ZodiacSignName>('Aries');
  readonly deg1Val = signal<number>(27);
  readonly sign2Val = signal<ZodiacSignName>('Scorpio');
  readonly deg2Val = signal<number>(4);

  readonly aspectResult = computed(() =>
    detectAspectBetween(this.sign1Val(), this.deg1Val(), this.sign2Val(), this.deg2Val()),
  );

  readonly dignityForm = new FormGroup({
    planet: new FormControl<PlanetNameId>('Venus', { nonNullable: true }),
    sign: new FormControl<ZodiacSignName>('Pisces', { nonNullable: true }),
    degree: new FormControl<number>(27, { nonNullable: true }),
    year: new FormControl<number>(2026, { nonNullable: true }),
  });

  readonly digPlanet = signal<PlanetNameId>('Venus');
  readonly digSign = signal<ZodiacSignName>('Pisces');
  readonly digDeg = signal<number>(27);
  readonly digYear = signal<number>(2026);

  readonly dignityResult = computed(() =>
    analyzePlacement(this.digPlanet(), this.digSign(), this.digDeg(), this.digYear()),
  );

  readonly synastryForm = new FormGroup({
    signA: new FormControl<ZodiacSignName>('Gemini', { nonNullable: true }),
    signB: new FormControl<ZodiacSignName>('Scorpio', { nonNullable: true }),
  });

  readonly synA = signal<ZodiacSignName>('Gemini');
  readonly synB = signal<ZodiacSignName>('Scorpio');

  readonly synastryRow = computed(() => {
    const matrix = this.store.catalog()?.matrix144 ?? [];
    return matrix.find((r) => r.sign_a === this.synA() && r.sign_b === this.synB()) ?? null;
  });

  readonly signProfileA = computed(() => {
    const all = this.store.catalog()?.signs ?? [];
    return all.find((s) => s.name === this.synA()) ?? null;
  });

  readonly signProfileB = computed(() => {
    const all = this.store.catalog()?.signs ?? [];
    return all.find((s) => s.name === this.synB()) ?? null;
  });

  private clampDeg(val: number): number {
    if (!Number.isFinite(val)) return 0;
    return Math.min(29.9, Math.max(0, Number(val)));
  }

  private clampYear(val: number): number {
    if (!Number.isFinite(val)) return 2026;
    return Math.min(2100, Math.max(1900, Math.round(val)));
  }

  syncAspect(): void {
    const raw = this.aspectForm.getRawValue();
    this.sign1Val.set(raw.sign1);
    this.deg1Val.set(this.clampDeg(Number(raw.deg1)));
    this.sign2Val.set(raw.sign2);
    this.deg2Val.set(this.clampDeg(Number(raw.deg2)));
  }

  applyAspectPreset(s1: ZodiacSignName, d1: number, s2: ZodiacSignName, d2: number): void {
    this.aspectForm.setValue({ sign1: s1, deg1: d1, sign2: s2, deg2: d2 });
    this.syncAspect();
  }

  syncDignity(): void {
    const raw = this.dignityForm.getRawValue();
    this.digPlanet.set(raw.planet);
    this.digSign.set(raw.sign);
    this.digDeg.set(this.clampDeg(Number(raw.degree)));
    this.digYear.set(this.clampYear(Number(raw.year)));
  }

  applyDignityPreset(planet: PlanetNameId, sign: ZodiacSignName, degree: number): void {
    this.dignityForm.patchValue({ planet, sign, degree });
    this.syncDignity();
  }

  syncSynastry(): void {
    const raw = this.synastryForm.getRawValue();
    this.synA.set(raw.signA);
    this.synB.set(raw.signB);
  }

  askAspectInAi(): void {
    const r = this.aspectResult();
    void this.store.askFromOtherView(
      this.prefs.t(
        `Tolong jelaskan dinamika aspek ${r.point1.sign} ${r.point1.degree}° terhadap ${r.point2.sign} ${r.point2.degree}° (sudut ${r.actualAngle}°, ${r.aspect}, ${r.isOutOfSign ? 'out-of-sign' : 'in-sign'}) dengan pendekatan dua lensa.`,
        `Please explain the aspect dynamics between ${r.point1.sign} ${r.point1.degree}° and ${r.point2.sign} ${r.point2.degree}° (${r.actualAngle}°, ${r.aspect}, ${r.isOutOfSign ? 'out-of-sign' : 'in-sign'}) using the dual-lens approach.`,
      ),
    );
  }

  askDignityInAi(): void {
    const d = this.dignityResult();
    void this.store.askFromOtherView(
      this.prefs.t(
        `Bagaimana membaca penempatan ${d.input.planet} di ${d.input.degreeInSign}° ${d.input.sign} secara Essential Dignity, Dekan ${d.decans.decanNumber}, dan perbedaan dengan posisi Sidereal Lahiri (${d.siderealLahiri.siderealFormatted})?`,
        `How should we read ${d.input.planet} at ${d.input.degreeInSign}° ${d.input.sign} in terms of Essential Dignity, Decan ${d.decans.decanNumber}, and its Sidereal Lahiri counterpart (${d.siderealLahiri.siderealFormatted})?`,
      ),
    );
  }

  askSynastryInAi(): void {
    void this.store.askFromOtherView(
      this.prefs.t(
        `Analisis dinamika hubungan antara ${this.synA()} dan ${this.synB()} menggunakan kerangka sinastri peta penuh (Inner Script) serta catatan objektif ilmiahnya.`,
        `Analyze the relationship dynamics between ${this.synA()} and ${this.synB()} using the full-chart synastry framework alongside objective scientific notes.`,
      ),
    );
  }
}
