import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { UiPrefs } from '../services/ui-prefs';
import { ZodiacStore } from '../services/zodiac-store';

type AnalysisMode = 'ringkasan' | 'ekstrak' | 'tanya';

@Component({
  selector: 'app-document-analyzer',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div class="space-y-1">
          <h1 class="font-display text-2xl sm:text-3xl font-semibold text-slate-950 [text-wrap:balance]">
            {{ prefs.t('Analisis Dokumen & Berkas', 'Document & File Analyzer') }}
          </h1>
          <p class="text-sm text-slate-600 max-w-2xl">
            {{
              prefs.t(
                'Unggah berkas PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), atau catatan teks untuk merangkum poin kunci, mengekstrak data terstruktur, dan mengindeksnya ke Mode Dokumen Saja.',
                'Upload PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), or text files to summarize key points, extract structured data, and index them for Docs-Only AI chat.'
              )
            }}
          </p>
        </div>

        @if (store.uploadedDocFiles().length > 0) {
          <button
            type="button"
            (click)="askInDocsOnlyMode()"
            class="inline-flex items-center gap-1.5 bg-blue-800 hover:bg-blue-900 text-white text-xs sm:text-sm font-medium px-4 py-2 rounded-lg min-h-[42px] transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">forum</mat-icon>
            <span>{{ prefs.t('Tanya di Mode Dokumen Saja', 'Ask in Docs-Only Mode') }}</span>
          </button>
        }
      </div>

      <!-- Indexed Documents Strip -->
      @if (store.uploadedDocFiles().length > 0) {
        <div class="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2 text-blue-950">
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-blue-800">inventory_2</mat-icon>
            <span class="font-semibold">{{ prefs.t('Berkas Terindeks untuk Mode Dokumen Saja:', 'Indexed for Docs-Only Mode:') }}</span>
            @for (f of store.uploadedDocFiles(); track f.fileName) {
              <span class="bg-white border border-blue-200 rounded-md px-2 py-0.5 font-mono text-[11px] text-slate-800">
                {{ f.fileName }} ({{ f.chunkCount }} {{ prefs.t('bagian', 'chunks') }})
              </span>
            }
          </div>
        </div>
      }

      <div class="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-6 items-start">
        <!-- Left Upload & Query Form -->
        <form
          (submit)="onSubmit($event)"
          class="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
        >
          <!-- Dropzone -->
          <div
            (dragover)="onDragOver($event)"
            (dragleave)="dragging.set(false)"
            (drop)="onDrop($event)"
            class="border-2 border-dashed rounded-xl p-5 text-center transition-colors"
            [class.border-blue-500]="dragging()"
            [class.bg-blue-50/50]="dragging()"
            [class.border-slate-300]="!dragging()"
            [class.bg-slate-50/50]="!dragging()"
          >
            <input
              #fileInput
              id="doc-upload-input"
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.json"
              (change)="onFileSelected($event)"
              class="sr-only"
            />

            @if (!selectedFileName()) {
              <div class="space-y-2.5">
                <mat-icon class="!text-[32px] !w-[32px] !h-[32px] text-slate-400">upload_file</mat-icon>
                <div class="text-sm font-semibold text-slate-800">
                  {{ prefs.t('Tarik berkas ke sini atau pilih dari perangkat', 'Drop a file here or choose from your device') }}
                </div>
                <p class="text-xs text-slate-500">
                  PDF · DOCX · XLSX · PPTX · TXT · MD · CSV · JSON ({{ prefs.t('maks. 10 MB', 'max 10 MB') }})
                </p>
                <label
                  for="doc-upload-input"
                  class="inline-flex items-center gap-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold px-3.5 py-2 rounded-lg cursor-pointer min-h-[40px] transition-colors"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">folder_open</mat-icon>
                  <span>{{ prefs.t('Pilih Berkas', 'Choose File') }}</span>
                </label>
              </div>
            } @else {
              <div class="text-left space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-slate-950 truncate">
                      {{ selectedFileName() }}
                    </div>
                    <div class="text-xs font-mono tabular-nums text-slate-500">
                      {{ formattedFileSize() }}
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="clearFile(fileInput)"
                    [attr.aria-label]="prefs.t('Hapus berkas terpilih', 'Remove selected file')"
                    class="p-1.5 text-slate-400 hover:text-rose-600 rounded-md min-h-[36px] min-w-[36px] flex items-center justify-center"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
                  </button>
                </div>
                <label
                  for="doc-upload-input"
                  class="inline-block text-xs font-medium text-blue-800 underline cursor-pointer"
                >
                  {{ prefs.t('Ganti berkas lain', 'Choose another file') }}
                </label>
              </div>
            }
          </div>

          <!-- Analysis Mode -->
          <div class="space-y-1.5">
            <span class="block text-xs font-medium text-slate-600">
              {{ prefs.t('Fokus Analisis', 'Analysis Focus') }}
            </span>
            <div class="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg" role="radiogroup" [attr.aria-label]="prefs.t('Pilih fokus analisis dokumen', 'Select document analysis focus')">
              @for (m of modes; track m.key) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="analysisMode() === m.key"
                  (click)="analysisMode.set(m.key)"
                  class="px-2 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[38px]"
                  [class.bg-white]="analysisMode() === m.key"
                  [class.text-slate-950]="analysisMode() === m.key"
                  [class.shadow-xs]="analysisMode() === m.key"
                  [class.text-slate-600]="analysisMode() !== m.key"
                >
                  {{ prefs.t(m.idLabel, m.enLabel) }}
                </button>
              }
            </div>
          </div>

          <!-- Question Input -->
          <div>
            <label for="doc-question" class="block text-xs font-medium text-slate-600 mb-1">
              {{ prefs.t('Pertanyaan atau Instruksi Khusus', 'Question or Custom Instructions') }}
            </label>
            <textarea
              id="doc-question"
              [formControl]="questionControl"
              rows="3"
              [placeholder]="
                prefs.t(
                  'Contoh: Ringkas poin utama dokumen ini dan ekstrak semua tanggal lahir atau penempatan planet yang tercantum.',
                  'Example: Summarize the key points and extract all birth dates or planetary placements mentioned.'
                )
              "
              class="w-full bg-white border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 rounded-xl px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none resize-none"
            ></textarea>
          </div>

          @if (validationError()) {
            <div role="alert" class="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5">
              {{ validationError() }}
            </div>
          }

          @if (store.docError()) {
            <div role="alert" class="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5">
              {{ store.docError() }}
            </div>
          }

          <button
            type="submit"
            [disabled]="store.docLoading()"
            class="w-full inline-flex items-center justify-center gap-2 bg-blue-800 hover:bg-blue-900 disabled:bg-slate-300 text-white text-sm font-medium px-4 py-2.5 rounded-xl min-h-[44px] transition-colors"
          >
            @if (store.docLoading()) {
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] animate-spin">progress_activity</mat-icon>
              <span>{{ prefs.t('Menganalisis Dokumen…', 'Analyzing Document…') }}</span>
            } @else {
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">description</mat-icon>
              <span>{{ prefs.t('Mulai Analisis & Indeks', 'Analyze & Index File') }}</span>
            }
          </button>
        </form>

        <!-- Right Result Panel -->
        <section
          [attr.aria-label]="prefs.t('Hasil analisis dokumen', 'Document analysis results')"
          class="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 min-h-[420px]"
        >
          @if (store.docLoading()) {
            <div class="space-y-4 py-4">
              <div class="text-sm font-medium text-slate-700">
                {{ prefs.t('Membaca struktur berkas dan menyusun ringkasan…', 'Reading file structure and building summary…') }}
              </div>
              <div class="space-y-2.5">
                <div class="h-4 bg-slate-100 rounded w-1/3 animate-pulse"></div>
                <div class="h-3.5 bg-slate-100 rounded w-full animate-pulse"></div>
                <div class="h-3.5 bg-slate-100 rounded w-5/6 animate-pulse"></div>
                <div class="h-24 bg-slate-100 rounded-lg w-full animate-pulse mt-4"></div>
              </div>
            </div>
          } @else if (store.docResult(); as result) {
            <div class="space-y-6">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
                <div>
                  <h2 class="font-display text-xl font-semibold text-slate-950">
                    {{ result.fileName }}
                  </h2>
                  <div class="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    {{ result.fileTypeLabel }} · {{ formatBytes(result.fileSizeBytes) }}
                    @if (result.indexedChunksCount) {
                      · {{ result.indexedChunksCount }} {{ prefs.t('bagian terindeks', 'chunks indexed') }}
                    }
                  </div>
                </div>
                <button
                  type="button"
                  (click)="askInDocsOnlyMode()"
                  class="inline-flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 text-xs font-medium px-3 py-2 rounded-lg"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">forum</mat-icon>
                  <span>{{ prefs.t('Tanya Lanjutan di Mode Dokumen', 'Continue in Docs-Only Chat') }}</span>
                </button>
              </div>

              <!-- Summary -->
              <div class="space-y-1.5">
                <h3 class="text-xs font-semibold text-slate-500">
                  {{ prefs.t('Ringkasan Utama', 'Executive Summary') }}
                </h3>
                <p class="text-sm text-slate-800 leading-relaxed max-w-[70ch]">
                  {{ result.summary }}
                </p>
              </div>

              <!-- Direct Answer -->
              @if (result.answer) {
                <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <h3 class="text-xs font-semibold text-blue-900">
                    {{ prefs.t('Jawaban atas Pertanyaan Anda', 'Answer to Your Question') }}
                  </h3>
                  <p class="text-sm text-slate-800 leading-relaxed">{{ result.answer }}</p>
                </div>
              }

              <!-- Key Points -->
              @if (result.keyPoints && result.keyPoints.length > 0) {
                <div class="space-y-2">
                  <h3 class="text-xs font-semibold text-slate-500">
                    {{ prefs.t('Poin-Poin Kunci', 'Key Points') }}
                  </h3>
                  <ul class="list-disc pl-5 space-y-1.5 text-sm text-slate-700 leading-relaxed">
                    @for (pt of result.keyPoints; track $index) {
                      <li>{{ pt }}</li>
                    }
                  </ul>
                </div>
              }

              <!-- Extracted Structured Data -->
              @if (result.extractedData && result.extractedData.length > 0) {
                <div class="space-y-2">
                  <h3 class="text-xs font-semibold text-slate-500">
                    {{ prefs.t('Data Terstruktur Terekstrak', 'Extracted Structured Data') }}
                  </h3>
                  <div class="overflow-x-auto border border-slate-200 rounded-lg">
                    <table class="min-w-full text-left text-xs sm:text-sm border-collapse">
                      <thead class="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th class="px-3.5 py-2.5 font-semibold">{{ prefs.t('Entitas / Atribut', 'Entity / Attribute') }}</th>
                          <th class="px-3.5 py-2.5 font-semibold">{{ prefs.t('Nilai', 'Value') }}</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-100">
                        @for (row of result.extractedData; track $index) {
                          <tr>
                            <td class="px-3.5 py-2.5 font-medium text-slate-900 whitespace-nowrap">{{ row.label }}</td>
                            <td class="px-3.5 py-2.5 text-slate-700 tabular-nums">{{ row.value }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }

              <!-- Zodiac / Dual-Lens Note -->
              @if (result.zodiacInsight) {
                <div class="pt-3 border-t border-slate-200 space-y-1.5">
                  <h3 class="text-xs font-semibold text-amber-800">
                    {{ prefs.t('Catatan Reflektif Dua Lensa', 'Dual-Lens Reflective Note') }}
                  </h3>
                  <p class="text-sm text-slate-700 leading-relaxed">{{ result.zodiacInsight }}</p>
                </div>
              }
            </div>
          } @else {
            <div class="h-full flex flex-col items-center justify-center text-center py-14 px-4 space-y-3">
              <mat-icon class="!text-[36px] !w-[36px] !h-[36px] text-slate-300">article</mat-icon>
              <h2 class="font-display text-lg font-semibold text-slate-900">
                {{ prefs.t('Belum ada dokumen yang dianalisis', 'No document analyzed yet') }}
              </h2>
              <p class="text-sm text-slate-500 max-w-md leading-relaxed">
                {{
                  prefs.t(
                    'Unggah laporan peta kelahiran PDF, catatan kepribadian Word, tabel Excel, atau slide PowerPoint di panel kiri. Berkas juga otomatis terindeks untuk tanya jawab ketat di Mode Dokumen Saja.',
                    'Upload a PDF birth chart report, Word notes, Excel table, or PowerPoint slides on the left. Files are also automatically indexed for strict Docs-Only AI chat.'
                  )
                }}
              </p>
            </div>
          }
        </section>
      </div>
    </div>
  `,
})
export class DocumentAnalyzer {
  protected readonly store = inject(ZodiacStore);
  protected readonly prefs = inject(UiPrefs);

  readonly analysisMode = signal<AnalysisMode>('ringkasan');
  readonly dragging = signal(false);
  readonly selectedFileName = signal<string | null>(null);
  readonly selectedMimeType = signal<string>('');
  readonly selectedFileSize = signal<number>(0);
  readonly selectedBase64 = signal<string | null>(null);
  readonly validationError = signal<string | null>(null);

  readonly questionControl = new FormControl('', { nonNullable: true });

  readonly modes: { key: AnalysisMode; idLabel: string; enLabel: string }[] = [
    { key: 'ringkasan', idLabel: 'Ringkasan', enLabel: 'Summary' },
    { key: 'ekstrak', idLabel: 'Ekstrak Data', enLabel: 'Extract Data' },
    { key: 'tanya', idLabel: 'Tanya Berkas', enLabel: 'Ask File' },
  ];

  formattedFileSize(): string {
    return this.formatBytes(this.selectedFileSize());
  }

  formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  askInDocsOnlyMode(): void {
    this.store.setSourceMode('dokumen');
    this.store.setSection('chat');
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.readFile(file);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.readFile(file);
    }
  }

  clearFile(inputEl: HTMLInputElement): void {
    inputEl.value = '';
    this.selectedFileName.set(null);
    this.selectedMimeType.set('');
    this.selectedFileSize.set(0);
    this.selectedBase64.set(null);
    this.validationError.set(null);
  }

  private readFile(file: File): void {
    this.validationError.set(null);
    const allowedExt = /\.(pdf|docx|xlsx|pptx|txt|md|csv|json)$/i;
    if (!allowedExt.test(file.name)) {
      this.validationError.set(
        this.prefs.t(
          'Format berkas tidak didukung. Gunakan PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx), atau teks (.txt/.md/.csv/.json).',
          'Unsupported file format. Use PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx), or text (.txt/.md/.csv/.json).',
        ),
      );
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.validationError.set(
        this.prefs.t(
          'Ukuran berkas melebihi batas maksimal 10 MB.',
          'File size exceeds the 10 MB maximum limit.',
        ),
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result;
      this.selectedFileName.set(file.name);
      this.selectedMimeType.set(file.type || '');
      this.selectedFileSize.set(file.size);
      this.selectedBase64.set(base64);
    };
    reader.onerror = () => {
      this.validationError.set(
        this.prefs.t('Gagal membaca berkas dari perangkat Anda.', 'Failed to read file from your device.'),
      );
    };
    reader.readAsDataURL(file);
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.validationError.set(null);

    const fileName = this.selectedFileName();
    const base64Data = this.selectedBase64();
    if (!fileName || !base64Data) {
      this.validationError.set(
        this.prefs.t(
          'Silakan pilih dan unggah berkas terlebih dahulu sebelum memulai analisis.',
          'Please select a file before starting the analysis.',
        ),
      );
      return;
    }

    await this.store.analyzeDocument({
      fileName,
      mimeType: this.selectedMimeType(),
      base64Data,
      question:
        this.questionControl.value.trim() ||
        this.prefs.t(
          'Ringkas poin utama dan ekstrak data terstruktur penting dari dokumen ini.',
          'Summarize the main points and extract key structured data from this document.',
        ),
      mode: this.analysisMode(),
    });
  }
}
