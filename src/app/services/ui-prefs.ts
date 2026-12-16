import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export type UiLang = 'id' | 'en';
export type UiTheme = 'system' | 'light' | 'dark';

const LANG_KEY = 'cakrawala_zodiak_lang_v1';
const THEME_KEY = 'cakrawala_zodiak_theme_v1';

@Injectable({ providedIn: 'root' })
export class UiPrefs {
  private readonly platformId = inject(PLATFORM_ID);

  readonly lang = signal<UiLang>('id');
  readonly theme = signal<UiTheme>('system');
  readonly systemPrefersDark = signal(false);

  readonly resolvedDark = computed<boolean>(() => {
    const mode = this.theme();
    if (mode === 'dark') return true;
    if (mode === 'light') return false;
    return this.systemPrefersDark();
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      try {
        const savedLang = localStorage.getItem(LANG_KEY);
        if (savedLang === 'en' || savedLang === 'id') {
          this.lang.set(savedLang);
        }
        const savedTheme = localStorage.getItem(THEME_KEY);
        if (savedTheme === 'system' || savedTheme === 'light' || savedTheme === 'dark') {
          this.theme.set(savedTheme);
        }
      } catch {
        // Ignore storage restrictions
      }

      const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
      if (mq) {
        this.systemPrefersDark.set(mq.matches);
        const onChange = (ev: MediaQueryListEvent): void => {
          this.systemPrefersDark.set(ev.matches);
          this.applyDomTheme();
        };
        mq.addEventListener('change', onChange);
      }

      this.applyDomLang();
      this.applyDomTheme();
    }
  }

  /** Reactive bilingual helper: returns Indonesian or English string based on current lang() signal. */
  t(idText: string, enText: string): string {
    return this.lang() === 'en' ? enText : idText;
  }

  setLang(next: UiLang): void {
    this.lang.set(next);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(LANG_KEY, next);
      } catch {
        // Ignore
      }
      this.applyDomLang();
    }
  }

  toggleLang(): void {
    this.setLang(this.lang() === 'id' ? 'en' : 'id');
  }

  setTheme(next: UiTheme): void {
    this.theme.set(next);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // Ignore
      }
      this.applyDomTheme();
    }
  }

  cycleTheme(): void {
    const curr = this.theme();
    const next: UiTheme = curr === 'system' ? 'light' : curr === 'light' ? 'dark' : 'system';
    this.setTheme(next);
  }

  private applyDomTheme(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    document.documentElement.classList.toggle('dark', this.resolvedDark());
  }

  private applyDomLang(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    document.documentElement.lang = this.lang();
  }
}
