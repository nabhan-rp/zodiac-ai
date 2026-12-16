import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  ChatMessage,
  GroundingProvider,
  InstructionMode,
  LensMode,
  ReasoningMode,
  SourceMode,
} from '../models/zodiac.models';
import { PwaManager } from '../services/pwa';
import { UiPrefs } from '../services/ui-prefs';
import { ZodiacStore } from '../services/zodiac-store';

interface StarterPrompt {
  idText: string;
  enText: string;
}

@Component({
  selector: 'app-chat-workspace',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-5 items-start">
      <!-- LEFT SIDEBAR: Conversations, Search, Trash & Workspace Triggers -->
      <aside
        [attr.aria-label]="prefs.t('Daftar percakapan', 'Conversation list')"
        class="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col gap-3 lg:sticky lg:top-20"
      >
        <!-- Top Row: New Chat + Recycle Bin toggle -->
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            (click)="store.startNewSession()"
            class="flex-1 inline-flex items-center justify-center gap-1.5 bg-blue-800 hover:bg-blue-900 text-white text-xs font-medium px-3 py-2 rounded-lg min-h-[38px] transition-colors"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">add</mat-icon>
            <span>{{ prefs.t('Obrolan Baru', 'New Chat') }}</span>
          </button>
          <button
            type="button"
            (click)="showTrash.set(!showTrash())"
            [attr.title]="prefs.t('Tempat Sampah (14 hari)', 'Recycle Bin (14 days)')"
            class="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-medium min-h-[38px] transition-colors"
            [class.bg-amber-50]="showTrash()"
            [class.border-amber-300]="showTrash()"
            [class.text-amber-900]="showTrash()"
            [class.border-slate-200]="!showTrash()"
            [class.text-slate-600]="!showTrash()"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">delete_outline</mat-icon>
            @if (store.trashedSessions().length > 0) {
              <span class="font-mono text-[11px]">{{ store.trashedSessions().length }}</span>
            }
          </button>
        </div>

        <!-- Search Input -->
        <div class="relative">
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2">
            search
          </mat-icon>
          <input
            type="search"
            [formControl]="searchControl"
            (input)="searchTerm.set(searchControl.value)"
            [placeholder]="prefs.t('Cari percakapan…', 'Search chats…')"
            class="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-600 rounded-lg outline-none min-h-[36px]"
          />
        </div>

        <!-- Session List or Recycle Bin -->
        <div class="space-y-1 max-h-[320px] lg:max-h-[360px] overflow-y-auto pr-0.5">
          @if (!showTrash()) {
            @for (ses of filteredActiveSessions(); track ses.id) {
              <div
                class="group rounded-lg border transition-colors px-2.5 py-2"
                [class.bg-blue-50]="store.activeSession().id === ses.id"
                [class.border-blue-200]="store.activeSession().id === ses.id"
                [class.border-transparent]="store.activeSession().id !== ses.id"
                [class.hover:bg-slate-50]="store.activeSession().id !== ses.id"
              >
                <div class="flex items-start justify-between gap-1.5">
                  <button
                    type="button"
                    (click)="store.selectSession(ses.id)"
                    class="flex-1 min-w-0 text-left"
                  >
                    <div class="flex items-center gap-1">
                      @if (ses.pinned) {
                        <mat-icon class="!text-[13px] !w-[13px] !h-[13px] text-blue-700 shrink-0">push_pin</mat-icon>
                      }
                      <span class="text-xs font-medium text-slate-900 truncate block">{{ ses.title }}</span>
                    </div>
                    <div class="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                      <span>{{ sourceModeShortLabel(ses.sourceMode) }}</span>
                      <span>·</span>
                      <span>{{ ses.messages.length }} {{ prefs.t('pesan', 'msgs') }}</span>
                    </div>
                  </button>

                  <div class="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
                    <button
                      type="button"
                      (click)="store.togglePinSession(ses.id)"
                      [attr.title]="ses.pinned ? prefs.t('Lepas pin', 'Unpin') : prefs.t('Sematkan', 'Pin')"
                      class="p-1 rounded text-slate-400 hover:text-blue-700"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">push_pin</mat-icon>
                    </button>
                    <button
                      type="button"
                      (click)="store.duplicateSession(ses.id)"
                      [attr.title]="prefs.t('Duplikasi seluruh percakapan', 'Duplicate full chat')"
                      class="p-1 rounded text-slate-400 hover:text-slate-700"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">content_copy</mat-icon>
                    </button>
                    <button
                      type="button"
                      (click)="store.softDeleteSession(ses.id)"
                      [attr.title]="prefs.t('Pindah ke sampah', 'Move to trash')"
                      class="p-1 rounded text-slate-400 hover:text-rose-600"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">delete</mat-icon>
                    </button>
                  </div>
                </div>
              </div>
            } @empty {
              <p class="text-xs text-slate-500 text-center py-4">
                {{ prefs.t('Tidak ada percakapan cocok.', 'No matching chats.') }}
              </p>
            }
          } @else {
            <div class="text-[11px] font-semibold text-amber-800 px-1 pb-1">
              {{ prefs.t('Tempat Sampah (otomatis terhapus 14 hari)', 'Recycle Bin (auto-cleared after 14 days)') }}
            </div>
            @for (ses of store.trashedSessions(); track ses.id) {
              <div class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 space-y-1.5">
                <div class="text-xs font-medium text-slate-800 truncate">{{ ses.title }}</div>
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="store.restoreSession(ses.id)"
                    class="flex-1 text-[11px] font-medium px-2 py-1 rounded bg-white border border-slate-300 text-blue-800 hover:bg-blue-50"
                  >
                    {{ prefs.t('Pulihkan', 'Restore') }}
                  </button>
                  <button
                    type="button"
                    (click)="store.permanentDeleteSession(ses.id)"
                    class="flex-1 text-[11px] font-medium px-2 py-1 rounded bg-white border border-slate-300 text-rose-700 hover:bg-rose-50"
                  >
                    {{ prefs.t('Hapus Permanen', 'Delete Forever') }}
                  </button>
                </div>
              </div>
            } @empty {
              <p class="text-xs text-slate-500 text-center py-4">
                {{ prefs.t('Tempat sampah kosong.', 'Recycle bin is empty.') }}
              </p>
            }
          }
        </div>

        <!-- Workspace Action Triggers -->
        <div class="border-t border-slate-200 pt-3 space-y-1.5">
          <button
            type="button"
            (click)="store.openAccessModal(store.oidcUser() || !store.sessionCode() ? 'account' : 'code')"
            class="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-800 hover:bg-slate-50 border border-slate-200 transition-colors"
          >
            <span class="flex items-center gap-2 min-w-0">
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-blue-800 shrink-0">
                {{ store.oidcUser() ? 'account_circle' : store.sessionCode() ? 'vpn_key' : 'login' }}
              </mat-icon>
              <span class="truncate">
                {{
                  store.oidcUser()
                    ? store.oidcUser()!.name
                    : store.sessionCode()
                      ? prefs.t('Kode Sesi Aktif', 'Session Code Active')
                      : prefs.t('Masuk / Kode Sesi', 'Sign In / Session Code')
                }}
              </span>
            </span>
            <span class="font-mono text-[10px] tabular-nums text-slate-500 shrink-0">
              {{ store.quota().window3h.remaining }}/{{ store.quota().window3h.limit }}
            </span>
          </button>

          <button
            type="button"
            (click)="store.openPersonaModal()"
            class="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 border border-slate-200 transition-colors"
          >
            <span class="flex items-center gap-2 min-w-0">
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-amber-700 shrink-0">auto_awesome</mat-icon>
              <span class="truncate">{{ prefs.t('Persona AI Kustom', 'Custom AI Personas') }}</span>
            </span>
            @if (activePersonaName()) {
              <span class="text-[10px] text-blue-800 font-semibold truncate max-w-[80px]">
                {{ activePersonaName() }}
              </span>
            }
          </button>

          <button
            type="button"
            (click)="store.openCollabModal()"
            class="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 border border-slate-200 transition-colors"
          >
            <span class="flex items-center gap-2 min-w-0">
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-emerald-700 shrink-0">groups</mat-icon>
              <span class="truncate">{{ prefs.t('Ruang Kolaborasi', 'Collab Room') }}</span>
            </span>
            @if (store.activeCollabRoom()) {
              <span class="text-[10px] font-semibold text-emerald-700">Live</span>
            }
          </button>

          @if (!pwa.isInstalled()) {
            <button
              type="button"
              (click)="pwa.triggerInstallOrGuide()"
              class="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 border border-slate-200 transition-colors"
            >
              <span class="flex items-center gap-2 min-w-0">
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-blue-800 shrink-0">install_mobile</mat-icon>
                <span class="truncate">{{ prefs.t('Pasang Aplikasi', 'Install App') }}</span>
              </span>
              <span class="text-[10px] text-slate-400 shrink-0">PWA</span>
            </button>
          }

          <button
            type="button"
            (click)="store.openChangelogModal()"
            class="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-colors"
          >
            <span class="flex items-center gap-2 min-w-0">
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-slate-500 shrink-0">new_releases</mat-icon>
              <span class="truncate">{{ prefs.t('Catatan Pembaruan', "What's New") }}</span>
            </span>
            <span class="font-mono text-[10px] text-slate-400">v2.1.0</span>
          </button>
        </div>
      </aside>

      <!-- MAIN CHAT PANEL -->
      <section class="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[640px] lg:min-h-[720px] overflow-hidden">
        <!-- Toolbar Row 1: 4 Source Modes + Lens + Model & Reasoning -->
        <div class="px-4 py-3 border-b border-slate-200 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2.5">
            <!-- 4 Source Modes -->
            <div class="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg" role="radiogroup" [attr.aria-label]="prefs.t('Mode sumber jawaban', 'Answer source mode')">
              @for (sm of sourceModes; track sm.key) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="store.activeSession().sourceMode === sm.key"
                  (click)="store.setSourceMode(sm.key)"
                  class="px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[34px]"
                  [class.bg-white]="store.activeSession().sourceMode === sm.key"
                  [class.text-slate-950]="store.activeSession().sourceMode === sm.key"
                  [class.shadow-xs]="store.activeSession().sourceMode === sm.key"
                  [class.text-slate-600]="store.activeSession().sourceMode !== sm.key"
                >
                  {{ prefs.t(sm.idLabel, sm.enLabel) }}
                </button>
              }
            </div>

            <!-- Lens Switcher -->
            <div class="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="radiogroup" [attr.aria-label]="prefs.t('Lensa pembacaan', 'Reading lens')">
              @for (l of lenses; track l.key) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="store.selectedLens() === l.key"
                  (click)="store.setLens(l.key)"
                  class="px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[34px]"
                  [class.bg-white]="store.selectedLens() === l.key"
                  [class.text-slate-950]="store.selectedLens() === l.key"
                  [class.shadow-xs]="store.selectedLens() === l.key"
                  [class.text-slate-600]="store.selectedLens() !== l.key"
                >
                  {{ prefs.t(l.idLabel, l.enLabel) }}
                </button>
              }
            </div>
          </div>

          <!-- Toolbar Row 2: Model + Reasoning + Web Provider + Custom Instructions toggle -->
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <label class="sr-only" for="chat-model-select">{{ prefs.t('Pilih model AI', 'Select AI model') }}</label>
            <select
              id="chat-model-select"
              [value]="store.activeSession().modelId"
              (change)="onModelChange($event)"
              class="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 min-h-[34px] max-w-[230px]"
            >
              @if (store.models().length === 0) {
                <option value="auto">{{ prefs.t('Auto Smart (Otomatis)', 'Auto Smart') }}</option>
              } @else {
                @for (m of store.models(); track m.id) {
                  <option [value]="m.id">{{ m.shortLabel }}</option>
                }
              }
            </select>

            <label class="sr-only" for="chat-reasoning-select">{{ prefs.t('Tingkat penalaran', 'Reasoning level') }}</label>
            <select
              id="chat-reasoning-select"
              [value]="store.activeSession().reasoningMode"
              (change)="onReasoningChange($event)"
              class="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 min-h-[34px]"
            >
              <option value="fast">{{ prefs.t('Penalaran: Cepat', 'Reasoning: Fast') }}</option>
              <option value="low">{{ prefs.t('Penalaran: Low', 'Reasoning: Low') }}</option>
              <option value="high">{{ prefs.t('Penalaran: High', 'Reasoning: High') }}</option>
              <option value="hard">{{ prefs.t('Penalaran: Hard', 'Reasoning: Hard') }}</option>
            </select>

            @if (store.activeSession().sourceMode === 'web') {
              <select
                [value]="store.activeSession().groundingProvider"
                (change)="onGroundingChange($event)"
                [attr.aria-label]="prefs.t('Mesin pencari web', 'Web search provider')"
                class="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 min-h-[34px]"
              >
                <option value="google">Google Search</option>
                <option value="brave">Brave Search</option>
              </select>
            }

            <button
              type="button"
              (click)="showInstructionPanel.set(!showInstructionPanel())"
              [attr.aria-expanded]="showInstructionPanel()"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium min-h-[34px] transition-colors"
              [class.bg-blue-50]="showInstructionPanel() || instructionBadgeHighlighted()"
              [class.border-blue-300]="showInstructionPanel() || instructionBadgeHighlighted()"
              [class.text-blue-900]="showInstructionPanel() || instructionBadgeHighlighted()"
              [class.border-slate-200]="!showInstructionPanel() && !instructionBadgeHighlighted()"
              [class.text-slate-600]="!showInstructionPanel() && !instructionBadgeHighlighted()"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">tune</mat-icon>
              <span>{{ instructionButtonLabel() }}</span>
            </button>

            @if (store.activeSession().sourceMode === 'dokumen') {
              <span class="text-[11px] text-amber-800 font-medium">
                {{ store.uploadedDocFiles().length }} {{ prefs.t('berkas terindeks', 'indexed files') }}
                @if (store.uploadedDocFiles().length === 0) {
                  ·
                  <button type="button" (click)="store.setSection('documents')" class="underline text-blue-800">
                    {{ prefs.t('Unggah berkas', 'Upload file') }}
                  </button>
                }
              </span>
            }
          </div>

          <!-- Collapsible 3-Mode Custom Instructions Drawer (Off / Pure Custom >1 / Per-Preset Addon) -->
          @if (showInstructionPanel()) {
            @let prof = store.instructionProfile();
            <div class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
              <!-- Mode Selector + Storage Scope Indicator -->
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div
                  class="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg"
                  role="radiogroup"
                  [attr.aria-label]="prefs.t('Mode instruksi khusus', 'Custom instruction mode')"
                >
                  @for (m of instructionModes; track m.key) {
                    <button
                      type="button"
                      role="radio"
                      [attr.aria-checked]="prof.mode === m.key"
                      (click)="store.setInstructionMode(m.key)"
                      class="px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[30px]"
                      [class.bg-white]="prof.mode === m.key"
                      [class.text-slate-950]="prof.mode === m.key"
                      [class.shadow-xs]="prof.mode === m.key"
                      [class.text-slate-600]="prof.mode !== m.key"
                    >
                      {{ prefs.t(m.idLabel, m.enLabel) }}
                    </button>
                  }
                </div>

                <span class="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">
                    {{ store.oidcUser() ? 'cloud_done' : 'laptop' }}
                  </mat-icon>
                  <span>
                    @if (store.oidcUser()) {
                      {{
                        store.instructionSyncStatus() === 'syncing'
                          ? prefs.t('Menyinkronkan profil…', 'Syncing profile…')
                          : prefs.t('Sinkron lintas perangkat (Akun)', 'Synced across devices (Account)')
                      }}
                    } @else {
                      {{ prefs.t('Tersimpan lokal di browser ini', 'Saved locally in this browser') }}
                    }
                  </span>
                </span>
              </div>

              <!-- MODE 1: OFF (Preserves drafts safely) -->
              @if (prof.mode === 'off') {
                <div class="bg-white border border-slate-200 rounded-lg px-3 py-2.5 text-xs text-slate-600 space-y-1.5">
                  <div class="font-medium text-slate-800">
                    {{ prefs.t('Instruksi Khusus sedang nonaktif (Off).', 'Custom Instructions are currently Off.') }}
                  </div>
                  <p class="leading-relaxed">
                    {{
                      prefs.t(
                        'AI tidak menerima preset maupun instruksi tambahan apa pun. Seluruh teks preset dan instruksi murni Anda tetap tersimpan aman dan langsung aktif lagi saat Anda menyalakannya kembali.',
                        'No preset or custom text is sent to the AI. All your saved preset addenda and pure custom instructions remain preserved and ready whenever you switch back.'
                      )
                    }}
                  </p>
                </div>
              }

              <!-- MODE 2: NO PRESET / PURE CUSTOM (Supports >1 saved custom instructions, ZERO preset injection) -->
              @if (prof.mode === 'custom_only') {
                @let activeCustom = store.activeCustomInstruction();
                <div class="space-y-2.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    @for (entry of prof.customProfiles; track entry.id) {
                      <button
                        type="button"
                        (click)="store.selectCustomInstructionProfile(entry.id)"
                        class="text-xs px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap"
                        [class.bg-blue-800]="prof.activeCustomId === entry.id"
                        [class.text-white]="prof.activeCustomId === entry.id"
                        [class.border-blue-800]="prof.activeCustomId === entry.id"
                        [class.bg-white]="prof.activeCustomId !== entry.id"
                        [class.border-slate-200]="prof.activeCustomId !== entry.id"
                        [class.text-slate-700]="prof.activeCustomId !== entry.id"
                      >
                        {{ entry.name }}
                      </button>
                    }
                    <button
                      type="button"
                      (click)="store.addCustomInstructionProfile()"
                      [disabled]="prof.customProfiles.length >= 20"
                      class="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-dashed border-slate-300 bg-white hover:bg-slate-100 text-blue-800 font-medium transition-colors"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">add</mat-icon>
                      <span>{{ prefs.t('Tambah Kustom', 'Add Custom') }}</span>
                    </button>
                  </div>

                  <div class="flex items-center gap-2">
                    <label class="sr-only" for="pure-custom-name-input">
                      {{ prefs.t('Nama instruksi kustom', 'Custom instruction name') }}
                    </label>
                    <input
                      id="pure-custom-name-input"
                      type="text"
                      [value]="activeCustom.name"
                      (change)="onRenameCustomProfile($event, activeCustom.id)"
                      [placeholder]="prefs.t('Nama instruksi…', 'Instruction name…')"
                      class="flex-1 max-w-[240px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900"
                    />
                    <button
                      type="button"
                      (click)="store.deleteCustomInstructionProfile(activeCustom.id)"
                      [attr.title]="
                        prof.customProfiles.length > 1
                          ? prefs.t('Hapus instruksi kustom ini', 'Delete this custom instruction')
                          : prefs.t('Kosongkan teks', 'Clear text')
                      "
                      class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-xs text-rose-700"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">
                        {{ prof.customProfiles.length > 1 ? 'delete_outline' : 'backspace' }}
                      </mat-icon>
                      <span>
                        {{
                          prof.customProfiles.length > 1
                            ? prefs.t('Hapus', 'Delete')
                            : prefs.t('Kosongkan', 'Clear')
                        }}
                      </span>
                    </button>
                  </div>

                  <textarea
                    rows="3"
                    [value]="activeCustom.text"
                    (input)="onPureCustomTextInput($event)"
                    [attr.aria-label]="prefs.t('Teks instruksi kustom murni tanpa preset', 'Pure custom instruction text without preset')"
                    [placeholder]="
                      prefs.t(
                        'Tulis instruksi murni Anda di sini (tanpa injeksi preset apa pun)…',
                        'Write your pure custom instructions here (no preset directives injected)…'
                      )
                    "
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 resize-y min-h-[72px]"
                  ></textarea>
                </div>
              }

              <!-- MODE 3: PRESET + INDEPENDENT PER-PRESET ADDENDUM -->
              @if (prof.mode === 'preset') {
                <div class="space-y-2.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-xs font-medium text-slate-600">{{ prefs.t('Preset:', 'Preset:') }}</span>
                    @for (preset of store.presets(); track preset.id) {
                      <button
                        type="button"
                        (click)="store.setPresetInstruction(preset.id)"
                        class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md border transition-colors"
                        [class.bg-blue-800]="prof.presetId === preset.id"
                        [class.text-white]="prof.presetId === preset.id"
                        [class.border-blue-800]="prof.presetId === preset.id"
                        [class.bg-white]="prof.presetId !== preset.id"
                        [class.border-slate-200]="prof.presetId !== preset.id"
                        [class.text-slate-700]="prof.presetId !== preset.id"
                      >
                        <span>{{ preset.shortLabel }}</span>
                        @if (hasPresetAddon(preset.id)) {
                          <span
                            class="w-1.5 h-1.5 rounded-full"
                            [class.bg-blue-200]="prof.presetId === preset.id"
                            [class.bg-blue-700]="prof.presetId !== preset.id"
                            [attr.title]="prefs.t('Memiliki catatan tambahan', 'Has saved addendum')"
                          ></span>
                        }
                      </button>
                    }
                  </div>
                  <div class="space-y-1">
                    <label for="preset-addon-textarea" class="block text-[11px] font-medium text-slate-600">
                      {{
                        prefs.t(
                          'Tambahan khusus untuk preset "' + activePresetShortLabel() + '" (tersimpan terpisah tiap preset):',
                          'Optional addendum for "' + activePresetShortLabel() + '" (saved independently per preset):'
                        )
                      }}
                    </label>
                    <textarea
                      id="preset-addon-textarea"
                      rows="2"
                      [value]="store.activePresetAddon()"
                      (input)="onPresetAddonInput($event)"
                      [placeholder]="
                        prefs.t(
                          'Tambahkan aturan gaya khusus hanya untuk preset ini…',
                          'Add extra style rules specifically for this preset…'
                        )
                      "
                      class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 resize-y min-h-[60px]"
                    ></textarea>
                  </div>
                </div>
              }
            </div>
          }
        </div>

        <!-- MESSAGES STREAM -->
        <div
          class="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5"
          (mouseup)="onTextSelectionChange()"
        >
          <!-- Floating Partial Text Selection Quote Banner -->
          @if (selectedSnippet(); as snip) {
            <div class="sticky top-0 z-10 bg-blue-50 border border-blue-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-3 shadow-sm">
              <div class="text-xs text-blue-950 truncate">
                <strong>{{ prefs.t('Teks terpilih:', 'Selected text:') }}</strong> “{{ snip.excerpt }}”
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  (click)="applyPartialQuote()"
                  class="inline-flex items-center gap-1 bg-blue-800 text-white text-xs font-medium px-2.5 py-1 rounded-lg"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">format_quote</mat-icon>
                  <span>{{ prefs.t('Balas Kutipan', 'Reply to Selection') }}</span>
                </button>
                <button
                  type="button"
                  (click)="selectedSnippet.set(null)"
                  class="p-1 text-slate-500 hover:text-slate-800"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">close</mat-icon>
                </button>
              </div>
            </div>
          }

          @if (store.activeSession().messages.length === 0) {
            <div class="max-w-2xl mx-auto py-8 sm:py-12 text-center space-y-5">
              <div class="space-y-2">
                <h1 class="font-display text-2xl sm:text-3xl font-semibold text-slate-950 [text-wrap:balance]">
                  {{ prefs.t('Tanya Bahasa Zodiak dengan Dua Lensa', 'Explore Zodiac Language Through Two Lenses') }}
                </h1>
                <p class="text-sm text-slate-600 leading-relaxed max-w-xl mx-auto">
                  {{
                    prefs.t(
                      'Gabungkan rujukan pustaka 12 zodiak, kalkulasi astronomi presisi, analisis dokumen unggahan, dan kejujuran ilmiah dalam satu percakapan reflektif.',
                      'Combine 12-sign symbolic knowledge, deterministic astronomical math, uploaded document grounding, and scientific clarity in one reflective workspace.'
                    )
                  }}
                </p>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left pt-2">
                @for (sp of starterPrompts; track $index) {
                  <button
                    type="button"
                    (click)="sendPresetPrompt(prefs.t(sp.idText, sp.enText))"
                    class="border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 rounded-xl p-3.5 text-xs sm:text-sm text-slate-800 leading-snug transition-colors"
                  >
                    {{ prefs.t(sp.idText, sp.enText) }}
                  </button>
                }
              </div>
            </div>
          } @else {
            @for (msg of store.activeSession().messages; track msg.id) {
              <article
                [attr.data-msg-id]="msg.id"
                [attr.data-msg-role]="msg.role"
                class="space-y-2"
                [class.flex]="msg.role === 'user'"
                [class.flex-col]="msg.role === 'user'"
                [class.items-end]="msg.role === 'user'"
              >
                <div
                  class="rounded-2xl px-4 py-3 text-sm leading-relaxed max-w-[88%] sm:max-w-[82%] space-y-2.5"
                  [class.bg-blue-800]="msg.role === 'user'"
                  [class.text-white]="msg.role === 'user'"
                  [class.bg-slate-50]="msg.role === 'assistant'"
                  [class.border]="msg.role === 'assistant'"
                  [class.border-slate-200]="msg.role === 'assistant'"
                  [class.text-slate-900]="msg.role === 'assistant'"
                >
                  <!-- Quoted Excerpt inside Message -->
                  @if (msg.quotedMessage; as qm) {
                    <div
                      class="text-xs rounded-lg px-2.5 py-1.5 border-l-2"
                      [class.bg-blue-900/50]="msg.role === 'user'"
                      [class.border-blue-300]="msg.role === 'user'"
                      [class.text-blue-100]="msg.role === 'user'"
                      [class.bg-white]="msg.role === 'assistant'"
                      [class.border-blue-600]="msg.role === 'assistant'"
                      [class.text-slate-600]="msg.role === 'assistant'"
                    >
                      “{{ qm.excerpt }}”
                    </div>
                  }

                  <!-- Message Body -->
                  <div class="whitespace-pre-wrap break-words">{{ msg.content }}</div>

                  <!-- Assistant Metadata: Model + Deterministic Notes + Reasoning Trace + Citations + Web Sources -->
                  @if (msg.role === 'assistant') {
                    @if (msg.modelUsed || msg.routeReason) {
                      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                        @if (msg.modelUsed) {
                          <span class="font-mono font-medium text-slate-700">{{ msg.modelUsed }}</span>
                        }
                        @if (msg.routeReason) {
                          <span>· {{ msg.routeReason }}</span>
                        }
                      </div>
                    }

                    @if (msg.deterministicNotes && msg.deterministicNotes.length > 0) {
                      <div class="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1">
                        <div class="text-[11px] font-semibold text-blue-800">
                          {{ prefs.t('Kalkulasi Astronomi Deterministik', 'Deterministic Astronomical Math') }}
                        </div>
                        <ul class="list-disc pl-4 space-y-0.5 text-xs text-slate-700">
                          @for (note of msg.deterministicNotes; track $index) {
                            <li>{{ note }}</li>
                          }
                        </ul>
                      </div>
                    }

                    @if (msg.reasoningTrace) {
                      <details class="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs">
                        <summary class="cursor-pointer font-medium text-slate-600">
                          {{ prefs.t('Lihat Ringkasan Penalaran', 'View Reasoning Summary') }}
                        </summary>
                        <div class="mt-2 whitespace-pre-wrap text-slate-700 leading-relaxed">{{ msg.reasoningTrace }}</div>
                      </details>
                    }

                    @if (msg.citations && msg.citations.length > 0) {
                      <div class="flex flex-wrap gap-1.5 pt-1">
                        @for (cit of msg.citations; track cit.id) {
                          <span class="inline-flex items-center gap-1 text-[11px] bg-white border border-slate-200 rounded-md px-2 py-0.5 text-slate-600">
                            <mat-icon class="!text-[12px] !w-[12px] !h-[12px] text-amber-700">menu_book</mat-icon>
                            <span>{{ cit.title }}</span>
                          </span>
                        }
                      </div>
                    }

                    @if (msg.webSources && msg.webSources.length > 0) {
                      <div class="space-y-1 pt-1">
                        <div class="text-[11px] font-semibold text-slate-500">
                          {{ prefs.t('Sumber Web', 'Web Sources') }}
                        </div>
                        <div class="flex flex-wrap gap-1.5">
                          @for (ws of msg.webSources; track ws.url) {
                            <a
                              [href]="ws.url"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="inline-flex items-center gap-1 text-[11px] bg-white border border-slate-200 hover:border-blue-400 rounded-md px-2 py-0.5 text-blue-800 underline"
                            >
                              <mat-icon class="!text-[12px] !w-[12px] !h-[12px]">public</mat-icon>
                              <span class="truncate max-w-[200px]">{{ ws.title }}</span>
                            </a>
                          }
                        </div>
                      </div>
                    }

                    @if (msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0) {
                      <div class="flex flex-wrap gap-1.5 pt-1">
                        @for (fu of msg.suggestedFollowUps; track $index) {
                          <button
                            type="button"
                            (click)="sendPresetPrompt(fu)"
                            class="text-left text-xs bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-700 rounded-lg px-2.5 py-1.5 transition-colors"
                          >
                            {{ fu }}
                          </button>
                        }
                      </div>
                    }
                  }
                </div>

                <!-- Per-Message Action Bar (BOTH User & Assistant!) -->
                <div class="flex flex-wrap items-center gap-1 text-[11px] text-slate-500 px-1">
                  <button
                    type="button"
                    (click)="quoteFullMessage(msg)"
                    class="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 hover:text-slate-900"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">reply</mat-icon>
                    <span>{{ prefs.t('Balas', 'Reply') }}</span>
                  </button>

                  @if (msg.role === 'assistant') {
                    <button
                      type="button"
                      (click)="store.forkSessionAtMessage(store.activeSession().id, msg.id)"
                      [attr.title]="prefs.t('Buat cabang percakapan baru dari titik balasan ini', 'Branch a new conversation from this AI reply')"
                      class="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 hover:text-slate-900"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">call_split</mat-icon>
                      <span>Fork</span>
                    </button>

                    <button
                      type="button"
                      (click)="store.playTts(msg.id, msg.content)"
                      class="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 hover:text-slate-900"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">
                        {{ store.speakingMessageId() === msg.id ? 'stop_circle' : 'volume_up' }}
                      </mat-icon>
                      <span>
                        {{
                          store.speakingMessageId() === msg.id
                            ? prefs.t('Hentikan', 'Stop')
                            : prefs.t('Dengarkan', 'Listen')
                        }}
                      </span>
                    </button>
                  }

                  <button
                    type="button"
                    (click)="store.deleteIndividualMessage(store.activeSession().id, msg.id)"
                    [attr.title]="prefs.t('Hapus pesan ini saja', 'Delete only this message')"
                    class="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-rose-50 hover:text-rose-700"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">delete_outline</mat-icon>
                    <span>{{ prefs.t('Hapus', 'Delete') }}</span>
                  </button>
                </div>
              </article>
            }

            @if (store.chatLoading()) {
              <div class="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 max-w-[75%] space-y-2">
                <div class="flex items-center gap-2 text-xs font-medium text-slate-600">
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] animate-spin text-blue-800">progress_activity</mat-icon>
                  <span>{{ prefs.t('Menyusun jawaban dengan dua lensa…', 'Preparing your dual-lens answer…') }}</span>
                </div>
                <div class="h-3 bg-slate-200/70 rounded w-3/4 animate-pulse"></div>
                <div class="h-3 bg-slate-200/70 rounded w-1/2 animate-pulse"></div>
              </div>
            }
          }
        </div>

        <!-- COMPOSER AREA -->
        <div class="border-t border-slate-200 p-3.5 sm:p-4 bg-white space-y-2.5">
          @if (store.chatError()) {
            <div role="alert" class="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {{ store.chatError() }}
            </div>
          }

          @if (store.voiceError()) {
            <div role="alert" class="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {{ store.voiceError() }}
            </div>
          }

          @if (store.needsNewSessionTurnstile() && store.clientConfig()?.turnstileSiteKey) {
            <div class="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
              <div class="text-xs text-amber-900 font-medium">
                {{ prefs.t('Verifikasi singkat diperlukan untuk memulai sesi baru.', 'Quick verification is needed to start a new session.') }}
              </div>
              <div #chatTurnstileHost></div>
            </div>
          }

          @if (store.quotedMessage(); as activeQuote) {
            <div class="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs text-blue-950">
              <div class="truncate">
                <span class="font-semibold">{{ prefs.t('Membalas:', 'Replying to:') }}</span>
                “{{ activeQuote.excerpt }}”
              </div>
              <button
                type="button"
                (click)="store.clearQuotedMessage()"
                class="p-0.5 text-slate-500 hover:text-slate-800"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">close</mat-icon>
              </button>
            </div>
          }

          <form (submit)="onSubmit($event)" class="flex items-end gap-2">
            <button
              type="button"
              (click)="toggleVoiceRecording()"
              [attr.title]="recording() ? prefs.t('Hentikan rekaman suara', 'Stop voice recording') : prefs.t('Rekam pertanyaan suara', 'Record voice question')"
              class="inline-flex items-center justify-center rounded-xl border min-h-[44px] min-w-[44px] transition-colors shrink-0"
              [class.bg-rose-600]="recording()"
              [class.border-rose-600]="recording()"
              [class.text-white]="recording()"
              [class.bg-white]="!recording()"
              [class.border-slate-300]="!recording()"
              [class.text-slate-700]="!recording()"
              [class.hover:bg-slate-50]="!recording()"
            >
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">
                {{ recording() ? 'stop' : 'mic' }}
              </mat-icon>
            </button>

            <textarea
              [formControl]="messageControl"
              (keydown)="onKeydown($event)"
              rows="1"
              [placeholder]="
                prefs.t(
                  'Tanyakan makna zodiak, aspek derajat, sinastri, atau sorot teks pesan untuk membalas…',
                  'Ask about zodiac traits, aspect degrees, synastry, or highlight any message text to reply…'
                )
              "
              class="flex-1 bg-slate-50 focus:bg-white border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none resize-none min-h-[44px] max-h-[140px]"
            ></textarea>

            <button
              type="submit"
              [disabled]="store.chatLoading() || !messageControl.value.trim()"
              class="inline-flex items-center justify-center gap-1.5 bg-blue-800 hover:bg-blue-900 disabled:bg-slate-300 text-white text-sm font-medium px-4 py-2.5 rounded-xl min-h-[44px] transition-colors shrink-0"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">send</mat-icon>
              <span class="hidden sm:inline">{{ prefs.t('Kirim', 'Send') }}</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  `,
})
export class ChatWorkspace implements OnDestroy {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);
  protected readonly pwa = inject(PwaManager);
  private readonly platformId = inject(PLATFORM_ID);

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly searchTerm = signal('');
  readonly messageControl = new FormControl('', { nonNullable: true });
  readonly showTrash = signal(false);
  readonly showInstructionPanel = signal(false);
  readonly recording = signal(false);
  readonly turnstileToken = signal('');
  readonly selectedSnippet = signal<{ messageId: string; role: 'user' | 'assistant'; excerpt: string } | null>(null);

  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private readonly chatTurnstileHost = viewChild<ElementRef<HTMLElement>>('chatTurnstileHost');

  readonly instructionModes: { key: InstructionMode; idLabel: string; enLabel: string }[] = [
    { key: 'off', idLabel: 'Mati (Off)', enLabel: 'Off' },
    { key: 'custom_only', idLabel: 'Tanpa Preset', enLabel: 'No Preset' },
    { key: 'preset', idLabel: 'Preset', enLabel: 'Preset' },
  ];

  readonly sourceModes: { key: SourceMode; idLabel: string; enLabel: string }[] = [
    { key: 'korpus', idLabel: 'Pustaka Zodiak', enLabel: 'Zodiac Library' },
    { key: 'dokumen', idLabel: 'Dokumen Saja', enLabel: 'Docs Only' },
    { key: 'web', idLabel: 'Pencarian Web', enLabel: 'Web Search' },
    { key: 'murni', idLabel: 'AI Langsung', enLabel: 'Pure AI' },
  ];

  readonly lenses: { key: LensMode; idLabel: string; enLabel: string }[] = [
    { key: 'seimbang', idLabel: 'Seimbang', enLabel: 'Balanced' },
    { key: 'simbolis', idLabel: 'Simbolis', enLabel: 'Symbolic' },
    { key: 'ilmiah', idLabel: 'Ilmiah', enLabel: 'Scientific' },
  ];

  readonly starterPrompts: StarterPrompt[] = [
    {
      idText: 'Bandingkan arketipe Gemini dan Scorpio: gaya komunikasi, sisi matang vs bayangan, serta catatan rasionalnya.',
      enText: 'Compare Gemini and Scorpio archetypes: communication style, mature vs shadow traits, and the scientific perspective.',
    },
    {
      idText: 'Hitung aspek antara Aries 27° dan Scorpio 4° — apakah termasuk out-of-sign dan bagaimana maknanya?',
      enText: 'Calculate the aspect between Aries 27° and Scorpio 4° — is it out-of-sign and how is it interpreted?',
    },
    {
      idText: 'Apa perbedaan zodiak Tropis Barat, Sidereal Lahiri, dan konstelasi IAU untuk Venus 27° Pisces?',
      enText: 'What is the difference between Tropical, Sidereal Lahiri, and IAU constellations for Venus at 27° Pisces?',
    },
    {
      idText: 'Mengapa astrologi tetap relevan sebagai bahasa refleksi diri meski studi empiris tidak menemukan prediksi kausal?',
      enText: 'Why does astrology remain meaningful for self-reflection even though empirical studies find no causal predictive power?',
    },
  ];

  readonly filteredActiveSessions = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const list = this.store.activeSessions();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  });

  readonly activePersonaName = computed<string | null>(() => {
    const pid = this.store.activeSession().personaId;
    if (!pid) return null;
    return this.store.personas().find((p) => p.id === pid)?.name ?? null;
  });

  ngOnDestroy(): void {
    this.store.stopTts();
    this.stopMediaRecorder();
  }

  sourceModeShortLabel(mode: SourceMode): string {
    const found = this.sourceModes.find((m) => m.key === mode);
    return found ? this.prefs.t(found.idLabel, found.enLabel) : mode;
  }

  onModelChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.store.setModelId(val);
  }

  onReasoningChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as ReasoningMode;
    this.store.setReasoningMode(val);
  }

  onGroundingChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as GroundingProvider;
    this.store.setGroundingProvider(val);
  }

  readonly activePresetShortLabel = computed(() => {
    const pid = this.store.instructionProfile().presetId;
    return this.store.presets().find((p) => p.id === pid)?.shortLabel ?? 'Dua Lensa';
  });

  readonly instructionBadgeHighlighted = computed(() => {
    const prof = this.store.instructionProfile();
    if (prof.mode === 'off') return false;
    if (prof.mode === 'custom_only') return Boolean(this.store.activeCustomInstruction().text.trim());
    return prof.presetId !== 'default' || Boolean(this.store.activePresetAddon().trim());
  });

  readonly instructionButtonLabel = computed(() => {
    const prof = this.store.instructionProfile();
    if (prof.mode === 'off') {
      return this.prefs.t('Instruksi: Mati', 'Instructions: Off');
    }
    if (prof.mode === 'custom_only') {
      const name = this.store.activeCustomInstruction().name;
      return this.prefs.t(`Kustom: ${name}`, `Custom: ${name}`);
    }
    return this.prefs.t(`Instruksi: ${this.activePresetShortLabel()}`, `Preset: ${this.activePresetShortLabel()}`);
  });

  hasPresetAddon(presetId: string): boolean {
    return Boolean((this.store.instructionProfile().presetAddons[presetId] ?? '').trim());
  }

  onPresetAddonInput(event: Event): void {
    const val = (event.target as HTMLTextAreaElement).value;
    this.store.setActivePresetAddon(val);
  }

  onPureCustomTextInput(event: Event): void {
    const val = (event.target as HTMLTextAreaElement).value;
    this.store.updateActiveCustomInstructionText(val);
  }

  onRenameCustomProfile(event: Event, id: string): void {
    const val = (event.target as HTMLInputElement).value;
    this.store.renameCustomInstructionProfile(id, val);
  }

  quoteFullMessage(msg: ChatMessage): void {
    const excerpt = msg.content.replace(/\s+/g, ' ').trim().slice(0, 180);
    this.store.setQuotedMessage({
      messageId: msg.id,
      role: msg.role,
      excerpt,
      isPartialSelection: false,
    });
  }

  onTextSelectionChange(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? '';
    if (text.length < 4) {
      this.selectedSnippet.set(null);
      return;
    }
    const anchorEl =
      sel?.anchorNode instanceof HTMLElement ? sel.anchorNode : sel?.anchorNode?.parentElement;
    const article = anchorEl?.closest('[data-msg-id]') as HTMLElement | null;
    if (!article) {
      this.selectedSnippet.set(null);
      return;
    }
    const messageId = article.dataset['msgId'] || '';
    const role = article.dataset['msgRole'] === 'user' ? 'user' : 'assistant';
    if (messageId) {
      this.selectedSnippet.set({
        messageId,
        role,
        excerpt: text.slice(0, 220),
      });
    }
  }

  applyPartialQuote(): void {
    const snip = this.selectedSnippet();
    if (!snip) return;
    this.store.setQuotedMessage({
      messageId: snip.messageId,
      role: snip.role,
      excerpt: snip.excerpt,
      isPartialSelection: true,
    });
    this.selectedSnippet.set(null);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void this.submitCurrentMessage();
    }
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    void this.submitCurrentMessage();
  }

  sendPresetPrompt(prompt: string): void {
    this.messageControl.setValue(prompt);
    void this.submitCurrentMessage();
  }

  private async submitCurrentMessage(): Promise<void> {
    const text = this.messageControl.value.trim();
    if (!text || this.store.chatLoading()) return;
    this.messageControl.setValue('');
    await this.store.sendChatMessage(text, this.turnstileToken() || undefined);
    if (this.store.needsNewSessionTurnstile()) {
      setTimeout(() => this.tryRenderChatTurnstile(), 120);
    }
  }

  private tryRenderChatTurnstile(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const siteKey = this.store.clientConfig()?.turnstileSiteKey;
    const hostEl = this.chatTurnstileHost()?.nativeElement;
    if (!siteKey || !hostEl || !window.turnstile) return;
    hostEl.innerHTML = '';
    window.turnstile.render(hostEl, {
      sitekey: siteKey,
      theme: this.prefs.resolvedDark() ? 'dark' : 'light',
      callback: (token: string) => this.turnstileToken.set(token),
    });
  }

  async toggleVoiceRecording(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.recording()) {
      this.stopMediaRecorder();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioChunks = [];
      const mr = new MediaRecorder(stream);
      this.mediaRecorder = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) this.audioChunks.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(this.audioChunks, { type: mr.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result;
          if (base64) {
            const text = await this.store.transcribeAudio(base64, blob.type || 'audio/webm');
            if (text) {
              const curr = this.messageControl.value.trim();
              this.messageControl.setValue(curr ? `${curr} ${text}` : text);
            }
          }
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      this.recording.set(true);
    } catch {
      this.store.voiceError.set(
        this.prefs.t(
          'Izin mikrofon ditolak atau tidak tersedia di perangkat ini.',
          'Microphone permission denied or unavailable on this device.',
        ),
      );
    }
  }

  private stopMediaRecorder(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // Ignore
      }
    }
    this.mediaRecorder = null;
    this.recording.set(false);
  }
}
