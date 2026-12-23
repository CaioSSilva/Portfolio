import { Injectable, inject, signal, computed, effect } from '@angular/core';
import { ScreenService } from './screen';
import { WindowSnapMode } from '../models/desktop';

const SNAP_EDGE_MIN = 16;
const SNAP_EDGE_MAX = 64;
const SNAP_EDGE_DEFAULT = 32;

@Injectable({ providedIn: 'root' })
export class Settings {
  private readonly screen = inject(ScreenService);

  readonly dockSize = signal<number>(this.load('dockSize', 48));
  readonly desktopSize = signal<number>(this.load('desktopSize', 40));
  readonly systemMuted = signal<boolean>(this.load('soundMuted', false));
  readonly autoHideDock = signal<boolean>(this.load('autoHideDock', true));
  readonly tipsEnabled = signal<boolean>(this.loadTipsEnabled());
  readonly geminiModel = signal<string>(this.load('geminiModel', 'gemini-flash-lite-latest'));
  readonly agentModeEnabled = signal<boolean>(this.load('agentModeEnabled', false));
  readonly agentSpeakReplies = signal<boolean>(this.load('agentSpeakReplies', false));
  readonly windowAnimationsEnabled = signal<boolean>(this.load('windowAnimations', true));
  readonly snapEdgeSize = signal<number>(this.loadSnapEdgeSize());
  readonly windowSnapMode = signal<WindowSnapMode>(this.loadSnapMode());
  readonly snapPairingEnabled = signal<boolean>(this.load('snapPairingEnabled', false));

  private readonly desktopWallpaper = signal<string>(
    this.load('wallpaper', '/wallpapers/desktop/default.webp'),
  );
  private readonly mobileWallpaper = signal<string>(
    this.load('mobileWallpaper', '/wallpapers/mobile/default.webp'),
  );

  readonly wallpaper = computed(() =>
    this.screen.isMobile() ? this.mobileWallpaper() : this.desktopWallpaper(),
  );

  private readonly memoryStorage = new Map<string, string>();

  constructor() {
    effect(() => this.save('dockSize', this.dockSize()));
    effect(() => this.save('desktopSize', this.desktopSize()));
    effect(() => this.save('wallpaper', this.desktopWallpaper()));
    effect(() => this.save('mobileWallpaper', this.mobileWallpaper()));
    effect(() => this.save('autoHideDock', this.autoHideDock()));
    effect(() => this.save('soundMuted', this.systemMuted()));
    effect(() => this.save('tipsEnabled', this.tipsEnabled()));
    effect(() => this.save('geminiModel', this.geminiModel()));
    effect(() => this.save('agentModeEnabled', this.agentModeEnabled()));
    effect(() => this.save('agentSpeakReplies', this.agentSpeakReplies()));
    effect(() => this.save('windowAnimations', this.windowAnimationsEnabled()));
    effect(() => this.save('snapEdgeSize', this.snapEdgeSize()));
    effect(() => this.save('windowSnapMode', this.windowSnapMode()));
    effect(() => this.save('snapPairingEnabled', this.snapPairingEnabled()));
  }

  setWallpaper(path: string): void {
    if (this.screen.isMobile()) {
      this.mobileWallpaper.set(path);
    } else {
      this.desktopWallpaper.set(path);
    }
  }

  setDockSize(size: number): void {
    this.dockSize.set(size);
  }

  setDesktopSize(size: number): void {
    this.desktopSize.set(size);
  }

  toggleAutoHideDock(): void {
    this.autoHideDock.update((value) => !value);
  }

  setGeminiModel(model: string): void {
    this.geminiModel.set(model);
  }

  toggleSystemTips(): void {
    this.tipsEnabled.update((value) => !value);
  }

  toggleSystemSounds(): void {
    this.systemMuted.update((value) => !value);
  }

  toggleAgentMode(): void {
    const next = !this.agentModeEnabled();
    this.agentModeEnabled.set(next);
    if (!next) this.agentSpeakReplies.set(false);
  }

  disableAgentMode(): void {
    this.agentModeEnabled.set(false);
    this.agentSpeakReplies.set(false);
  }

  toggleAgentSpeakReplies(): void {
    this.agentSpeakReplies.update((value) => !value);
  }

  toggleWindowAnimations(): void {
    this.windowAnimationsEnabled.update((value) => !value);
  }

  toggleSnapPairing(): void {
    this.snapPairingEnabled.update((value) => !value);
  }

  setSnapEdgeSize(size: number): void {
    this.snapEdgeSize.set(Math.min(SNAP_EDGE_MAX, Math.max(SNAP_EDGE_MIN, size)));
  }

  setWindowSnapMode(mode: WindowSnapMode): void {
    this.windowSnapMode.set(mode);
  }

  private loadTipsEnabled(): boolean {
    try {
      const stage = localStorage.getItem('tipsVisitStage');
      const hasStoredTips = localStorage.getItem('tipsEnabled') !== null;
      if (stage === null && !hasStoredTips) {
        localStorage.setItem('tipsVisitStage', 'first');
        return true;
      }
      localStorage.setItem('tipsVisitStage', 'done');
      return stage === 'first' ? false : this.load('tipsEnabled', true);
    } catch {
      return this.load('tipsEnabled', true);
    }
  }

  private loadSnapEdgeSize(): number {
    const size = this.load('snapEdgeSize', SNAP_EDGE_DEFAULT);
    if (!Number.isFinite(size)) return SNAP_EDGE_DEFAULT;
    return Math.min(SNAP_EDGE_MAX, Math.max(SNAP_EDGE_MIN, size));
  }

  private loadSnapMode(): WindowSnapMode {
    try {
      const value = localStorage.getItem('windowSnapMode');
      return value === 'halves' || value === 'thirds' ? value : 'classic';
    } catch {
      const fallback = this.memoryStorage.get('windowSnapMode');
      return fallback === 'halves' || fallback === 'thirds' ? fallback : 'classic';
    }
  }

  private load<T>(key: string, defaultValue: T): T {
    try {
      const value = localStorage.getItem(key);
      if (value !== null) return this.parseStoredValue(value, defaultValue);
    } catch {
      const fallback = this.memoryStorage.get(key);
      if (fallback !== undefined) return this.parseStoredValue(fallback, defaultValue);
    }
    return defaultValue;
  }

  private parseStoredValue<T>(value: string, defaultValue: T): T {
    if (typeof defaultValue === 'boolean') return (value === 'true') as T;
    if (typeof defaultValue === 'number') return Number(value) as T;
    return value as T;
  }

  private save(key: string, value: string | number | boolean): void {
    const stringValue = value.toString();
    this.memoryStorage.set(key, stringValue);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, stringValue);
      }
    } catch {
      this.memoryStorage.set(key, stringValue);
    }
  }
}
