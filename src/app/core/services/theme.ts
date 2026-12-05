import { Injectable, signal, effect } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Theme {
  readonly isDarkMode = signal<boolean>(this.getInitialTheme());

  constructor() {
    effect(() => {
      this.applyTheme(this.isDarkMode());
    });
    this.listenToSystemChanges();
  }

  toggle(): void {
    this.isDarkMode.update((dark) => !dark);
  }

  setDark(value: boolean): void {
    this.isDarkMode.set(value);
  }

  private applyTheme(isDark: boolean): void {
    document.documentElement.classList.toggle('dark', isDark);
    this.saveTheme(isDark ? 'dark' : 'light');
  }

  private listenToSystemChanges(): void {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', (event) => {
          if (!this.getSavedTheme()) {
            this.isDarkMode.set(event.matches);
          }
        });
      }
    }
  }

  private getInitialTheme(): boolean {
    const saved = this.getSavedTheme();
    if (saved) return saved === 'dark';
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  }

  private getSavedTheme(): string | null {
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
        return localStorage.getItem('theme');
      }
    } catch {}
    return null;
  }

  private saveTheme(theme: 'dark' | 'light'): void {
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
        localStorage.setItem('theme', theme);
      }
    } catch {}
  }
}
