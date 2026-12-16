import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { CustomPersona, ReasoningMode, SourceMode } from '../models/zodiac.models';
import { UiPrefs } from '../services/ui-prefs';
import { ZodiacStore } from '../services/zodiac-store';

@Component({
  selector: 'app-persona-studio-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="persona-modal-title"
      tabindex="-1"
      (click)="onBackdropClick($event)"
      (keydown.escape)="close()"
    >
      <div
        class="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <!-- Header -->
        <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="persona-modal-title" class="font-display text-lg font-semibold text-slate-950">
              {{ prefs.t('Studio Persona AI Kustom', 'Custom AI Persona Studio') }}
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">
              {{
                prefs.t(
                  'Buat asisten khusus dengan karakter, instruksi sistem, mode sumber, dan preferensi model sendiri.',
                  'Create specialized assistants with custom instructions, source mode, and preferred model settings.'
                )
              }}
            </p>
          </div>
          <button
            type="button"
            (click)="close()"
            [attr.aria-label]="prefs.t('Tutup studio persona', 'Close persona studio')"
            class="p-2 text-slate-400 hover:text-slate-700 rounded-lg min-h-[38px] min-w-[38px] flex items-center justify-center"
          >
            <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">close</mat-icon>
          </button>
        </div>

        <div class="p-5 overflow-y-auto">
          @if (!store.oidcUser()) {
            <div class="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-3">
              <mat-icon class="!text-[36px] !w-[36px] !h-[36px] text-blue-800">auto_awesome</mat-icon>
              <h3 class="font-display text-lg font-semibold text-slate-950">
                {{ prefs.t('Masuk untuk Membuat Persona AI Kustom', 'Sign In to Create Custom AI Personas') }}
              </h3>
              <p class="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                {{
                  prefs.t(
                    'Studio Persona AI Kustom menyimpan profil asisten pribadi Anda secara aman lintas perangkat dan hanya tersedia bagi pengguna yang masuk dengan VZ Account.',
                    'Custom AI Persona Studio securely saves your personal assistant profiles across devices and is available when signed in with VZ Account.'
                  )
                }}
              </p>
              <button
                type="button"
                (click)="openLogin()"
                class="inline-flex items-center gap-2 bg-blue-800 hover:bg-blue-900 text-white text-sm font-medium px-4 py-2.5 rounded-xl min-h-[44px]"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">login</mat-icon>
                <span>{{ prefs.t('Masuk dengan VZ Account', 'Sign in with VZ Account') }}</span>
              </button>
            </div>
          } @else {
            <div class="grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)] gap-5 items-start">
              <!-- Saved Persona List -->
              <div class="space-y-2.5">
                <button
                  type="button"
                  (click)="resetEditor()"
                  class="w-full inline-flex items-center justify-center gap-1.5 bg-blue-800 hover:bg-blue-900 text-white text-xs font-medium px-3 py-2.5 rounded-lg min-h-[40px]"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">add</mat-icon>
                  <span>{{ prefs.t('Persona Baru', 'New Persona') }}</span>
                </button>

                <button
                  type="button"
                  (click)="selectPersonaForChat(null)"
                  class="w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-colors"
                  [class.bg-blue-50]="!store.activeSession().personaId"
                  [class.border-blue-300]="!store.activeSession().personaId"
                  [class.border-slate-200]="!!store.activeSession().personaId"
                >
                  <div class="font-semibold text-slate-900">
                    {{ prefs.t('Asisten Standar', 'Default Assistant') }}
                  </div>
                  <div class="text-[11px] text-slate-500 mt-0.5">
                    {{ prefs.t('Tanpa persona kustom', 'No custom persona') }}
                  </div>
                </button>

                @for (p of store.personas(); track p.id) {
                  <div
                    class="rounded-lg border p-2.5 space-y-2 transition-colors"
                    [class.bg-blue-50]="store.activeSession().personaId === p.id"
                    [class.border-blue-300]="store.activeSession().personaId === p.id"
                    [class.border-slate-200]="store.activeSession().personaId !== p.id"
                  >
                    <button type="button" (click)="editPersona(p)" class="w-full text-left">
                      <div class="text-xs font-semibold text-slate-950 truncate">{{ p.name }}</div>
                      <div class="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{{ p.description }}</div>
                    </button>
                    <div class="flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="selectPersonaForChat(p.id)"
                        class="flex-1 text-[11px] font-medium px-2 py-1 rounded bg-white border border-slate-200 text-blue-800 hover:bg-blue-50"
                      >
                        {{
                          store.activeSession().personaId === p.id
                            ? prefs.t('Aktif', 'Active')
                            : prefs.t('Pakai', 'Use')
                        }}
                      </button>
                      <button
                        type="button"
                        (click)="store.deletePersona(p.id)"
                        [attr.aria-label]="prefs.t('Hapus persona', 'Delete persona')"
                        class="p-1 text-slate-400 hover:text-rose-600 rounded"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete</mat-icon>
                      </button>
                    </div>
                  </div>
                } @empty {
                  <p class="text-xs text-slate-500 py-3 text-center">
                    {{ prefs.t('Belum ada persona tersimpan.', 'No saved personas yet.') }}
                  </p>
                }
              </div>

              <!-- Persona Editor Form -->
              <form [formGroup]="form" (submit)="onSave($event)" class="space-y-4 border border-slate-200 rounded-xl p-4 bg-slate-50/40">
                <div class="text-sm font-semibold text-slate-950">
                  {{
                    editingId()
                      ? prefs.t('Ubah Persona', 'Edit Persona')
                      : prefs.t('Buat Persona Baru', 'Create New Persona')
                  }}
                </div>

                <div>
                  <label for="persona-name" class="block text-xs font-medium text-slate-600 mb-1">
                    {{ prefs.t('Nama Persona', 'Persona Name') }}
                  </label>
                  <input
                    id="persona-name"
                    type="text"
                    formControlName="name"
                    [placeholder]="prefs.t('Contoh: Mentor Astrologi Klasik', 'Example: Classical Astrology Mentor')"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                  />
                </div>

                <div>
                  <label for="persona-desc" class="block text-xs font-medium text-slate-600 mb-1">
                    {{ prefs.t('Deskripsi Singkat', 'Short Description') }}
                  </label>
                  <input
                    id="persona-desc"
                    type="text"
                    formControlName="description"
                    [placeholder]="prefs.t('Fokus martabat esensial & analogi reflektif', 'Focused on essential dignities & reflective metaphors')"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                  />
                </div>

                <div>
                  <label for="persona-prompt" class="block text-xs font-medium text-slate-600 mb-1">
                    {{ prefs.t('Instruksi Sistem Persona', 'Persona System Instructions') }}
                  </label>
                  <textarea
                    id="persona-prompt"
                    rows="4"
                    formControlName="systemPrompt"
                    [placeholder]="prefs.t('Jelaskan gaya bahasa, kerangka berpikir, dan batasan yang harus diikuti persona ini…', 'Describe the tone, framework, and boundaries this persona should follow…')"
                    class="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 resize-none"
                  ></textarea>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label for="persona-source" class="block text-xs font-medium text-slate-600 mb-1">
                      {{ prefs.t('Mode Sumber Default', 'Default Source Mode') }}
                    </label>
                    <select
                      id="persona-source"
                      formControlName="defaultSourceMode"
                      class="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 min-h-[40px]"
                    >
                      <option value="korpus">{{ prefs.t('Pustaka Zodiak', 'Zodiac Library') }}</option>
                      <option value="dokumen">{{ prefs.t('Dokumen Saja', 'Docs Only') }}</option>
                      <option value="web">{{ prefs.t('Pencarian Web', 'Web Search') }}</option>
                      <option value="murni">{{ prefs.t('AI Langsung', 'Pure AI') }}</option>
                    </select>
                  </div>

                  <div>
                    <label for="persona-model" class="block text-xs font-medium text-slate-600 mb-1">
                      {{ prefs.t('Model Default', 'Default Model') }}
                    </label>
                    <select
                      id="persona-model"
                      formControlName="defaultModelId"
                      class="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 min-h-[40px]"
                    >
                      @for (m of store.models(); track m.id) {
                        <option [value]="m.id">{{ m.shortLabel }}</option>
                      }
                    </select>
                  </div>

                  <div>
                    <label for="persona-reasoning" class="block text-xs font-medium text-slate-600 mb-1">
                      {{ prefs.t('Penalaran', 'Reasoning') }}
                    </label>
                    <select
                      id="persona-reasoning"
                      formControlName="defaultReasoningMode"
                      class="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 min-h-[40px]"
                    >
                      <option value="fast">{{ prefs.t('Cepat', 'Fast') }}</option>
                      <option value="low">Low</option>
                      <option value="high">High</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                </div>

                @if (saveMessage()) {
                  <div class="text-xs text-emerald-700 font-medium">{{ saveMessage() }}</div>
                }

                <div class="flex justify-end gap-2 pt-1">
                  <button
                    type="submit"
                    [disabled]="saving()"
                    class="inline-flex items-center gap-1.5 bg-blue-800 hover:bg-blue-900 disabled:bg-slate-300 text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-lg min-h-[42px]"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">save</mat-icon>
                    <span>
                      {{
                        saving()
                          ? prefs.t('Menyimpan…', 'Saving…')
                          : prefs.t('Simpan Persona', 'Save Persona')
                      }}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class PersonaStudioModal {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);

  readonly editingId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveMessage = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    systemPrompt: new FormControl('', { nonNullable: true }),
    defaultModelId: new FormControl('auto', { nonNullable: true }),
    defaultSourceMode: new FormControl<SourceMode>('korpus', { nonNullable: true }),
    defaultReasoningMode: new FormControl<ReasoningMode>('fast', { nonNullable: true }),
    preferredVoice: new FormControl('id-ID-GadisNeural', { nonNullable: true }),
  });

  resetEditor(): void {
    this.editingId.set(null);
    this.saveMessage.set(null);
    this.form.reset({
      name: '',
      description: '',
      systemPrompt: '',
      defaultModelId: 'auto',
      defaultSourceMode: 'korpus',
      defaultReasoningMode: 'fast',
      preferredVoice: this.prefs.lang() === 'en' ? 'en-US-JennyNeural' : 'id-ID-GadisNeural',
    });
  }

  editPersona(p: CustomPersona): void {
    this.editingId.set(p.id);
    this.saveMessage.set(null);
    this.form.setValue({
      name: p.name,
      description: p.description,
      systemPrompt: p.systemPrompt,
      defaultModelId: p.defaultModelId || 'auto',
      defaultSourceMode: p.defaultSourceMode || 'korpus',
      defaultReasoningMode: p.defaultReasoningMode || 'fast',
      preferredVoice: p.preferredVoice || 'id-ID-GadisNeural',
    });
  }

  selectPersonaForChat(personaId: string | null): void {
    this.store.setPersonaId(personaId);
    this.close();
  }

  async onSave(event: Event): Promise<void> {
    event.preventDefault();
    const val = this.form.getRawValue();
    if (!val.name.trim() || !val.systemPrompt.trim()) return;
    this.saving.set(true);
    this.saveMessage.set(null);
    try {
      const saved = await this.store.savePersona({
        id: this.editingId() ?? undefined,
        name: val.name.trim(),
        description: val.description.trim(),
        systemPrompt: val.systemPrompt.trim(),
        defaultModelId: val.defaultModelId,
        defaultSourceMode: val.defaultSourceMode,
        defaultReasoningMode: val.defaultReasoningMode,
        preferredVoice: val.preferredVoice,
      });
      if (saved) {
        this.editingId.set(saved.id);
        this.saveMessage.set(this.prefs.t('Persona berhasil disimpan.', 'Persona saved successfully.'));
      }
    } finally {
      this.saving.set(false);
    }
  }

  openLogin(): void {
    this.close();
    this.store.openAccessModal();
  }

  close(): void {
    this.store.personaModalOpen.set(false);
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }
}
