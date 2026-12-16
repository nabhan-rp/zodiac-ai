import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { parseMarkdownBlocks } from '../../lib/markdown-blocks';

@Component({
  selector: 'app-markdown-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-3 text-[15px] leading-relaxed text-slate-800">
      @for (block of blocks(); track $index) {
        @switch (block.type) {
          @case ('heading') {
            @if (block.level === 1) {
              <h3 class="font-display text-lg font-semibold text-slate-950 pt-1">
                @for (seg of block.segments; track $index) {
                  @if (seg.type === 'bold') {
                    <strong class="font-semibold">{{ seg.value }}</strong>
                  } @else if (seg.type === 'italic') {
                    <em>{{ seg.value }}</em>
                  } @else if (seg.type === 'code') {
                    <code class="font-mono text-xs bg-slate-100 text-slate-900 px-1.5 py-0.5 rounded">{{ seg.value }}</code>
                  } @else {
                    <span>{{ seg.value }}</span>
                  }
                }
              </h3>
            } @else if (block.level === 2) {
              <h4 class="font-display text-base font-semibold text-slate-900 pt-1">
                @for (seg of block.segments; track $index) {
                  @if (seg.type === 'bold') {
                    <strong class="font-semibold">{{ seg.value }}</strong>
                  } @else if (seg.type === 'italic') {
                    <em>{{ seg.value }}</em>
                  } @else if (seg.type === 'code') {
                    <code class="font-mono text-xs bg-slate-100 text-slate-900 px-1.5 py-0.5 rounded">{{ seg.value }}</code>
                  } @else {
                    <span>{{ seg.value }}</span>
                  }
                }
              </h4>
            } @else {
              <h5 class="text-sm font-semibold text-slate-900 pt-1">
                @for (seg of block.segments; track $index) {
                  @if (seg.type === 'bold') {
                    <strong class="font-semibold">{{ seg.value }}</strong>
                  } @else if (seg.type === 'italic') {
                    <em>{{ seg.value }}</em>
                  } @else if (seg.type === 'code') {
                    <code class="font-mono text-xs bg-slate-100 text-slate-900 px-1.5 py-0.5 rounded">{{ seg.value }}</code>
                  } @else {
                    <span>{{ seg.value }}</span>
                  }
                }
              </h5>
            }
          }
          @case ('paragraph') {
            <p class="max-w-[70ch]">
              @for (seg of block.segments; track $index) {
                @if (seg.type === 'bold') {
                  <strong class="font-semibold text-slate-950">{{ seg.value }}</strong>
                } @else if (seg.type === 'italic') {
                  <em class="italic">{{ seg.value }}</em>
                } @else if (seg.type === 'code') {
                  <code class="font-mono text-xs bg-slate-100 text-slate-900 px-1.5 py-0.5 rounded tabular-nums">{{ seg.value }}</code>
                } @else {
                  <span>{{ seg.value }}</span>
                }
              }
            </p>
          }
          @case ('list') {
            @if (block.ordered) {
              <ol class="list-decimal pl-5 space-y-1.5 max-w-[70ch]">
                @for (item of block.items; track $index) {
                  <li>
                    @for (seg of item; track $index) {
                      @if (seg.type === 'bold') {
                        <strong class="font-semibold text-slate-950">{{ seg.value }}</strong>
                      } @else if (seg.type === 'italic') {
                        <em class="italic">{{ seg.value }}</em>
                      } @else if (seg.type === 'code') {
                        <code class="font-mono text-xs bg-slate-100 text-slate-900 px-1.5 py-0.5 rounded tabular-nums">{{ seg.value }}</code>
                      } @else {
                        <span>{{ seg.value }}</span>
                      }
                    }
                  </li>
                }
              </ol>
            } @else {
              <ul class="list-disc pl-5 space-y-1.5 max-w-[70ch]">
                @for (item of block.items; track $index) {
                  <li>
                    @for (seg of item; track $index) {
                      @if (seg.type === 'bold') {
                        <strong class="font-semibold text-slate-950">{{ seg.value }}</strong>
                      } @else if (seg.type === 'italic') {
                        <em class="italic">{{ seg.value }}</em>
                      } @else if (seg.type === 'code') {
                        <code class="font-mono text-xs bg-slate-100 text-slate-900 px-1.5 py-0.5 rounded tabular-nums">{{ seg.value }}</code>
                      } @else {
                        <span>{{ seg.value }}</span>
                      }
                    }
                  </li>
                }
              </ul>
            }
          }
          @case ('table') {
            <div class="overflow-x-auto border border-slate-200 rounded-lg bg-white my-2">
              <table class="min-w-full text-left text-xs sm:text-sm border-collapse">
                <thead class="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    @for (cell of block.headers; track $index) {
                      <th class="px-3 py-2 font-semibold whitespace-nowrap">
                        @for (seg of cell; track $index) {
                          <span>{{ seg.value }}</span>
                        }
                      </th>
                    }
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @for (row of block.rows; track $index) {
                    <tr class="hover:bg-slate-50/70">
                      @for (cell of row; track $index) {
                        <td class="px-3 py-2 text-slate-700 tabular-nums">
                          @for (seg of cell; track $index) {
                            @if (seg.type === 'bold') {
                              <strong class="font-semibold text-slate-950">{{ seg.value }}</strong>
                            } @else {
                              <span>{{ seg.value }}</span>
                            }
                          }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }
      }
    </div>
  `,
})
export class MarkdownView {
  readonly content = input.required<string>();
  readonly blocks = computed(() => parseMarkdownBlocks(this.content()));
}
