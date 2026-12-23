import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { InputKind } from '../models/input';

const ANY_FINE_QUERY = '(any-pointer: fine)';
const ANY_COARSE_QUERY = '(any-pointer: coarse)';
const PRIMARY_FINE_QUERY = '(pointer: fine)';
const PRIMARY_COARSE_QUERY = '(pointer: coarse)';
const HOVER_QUERY = '(hover: hover)';
const FUNCTION_KEY_PATTERN = /^F\d{1,2}$/;
const PHYSICAL_ONLY_KEYS = new Set([
  'Tab',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Delete',
]);
const LISTENER_OPTIONS: AddEventListenerOptions = { passive: true, capture: true };

function matches(query: string): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(query).matches
  );
}

function detectTouchScreen(): boolean {
  const hasTouchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return matches(ANY_COARSE_QUERY) || hasTouchPoints;
}

function assumesPhysicalKeyboard(): boolean {
  return matches(PRIMARY_FINE_QUERY) && matches(HOVER_QUERY);
}

function isPhysicalKeyboardEvent(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.altKey || event.metaKey) return true;
  return PHYSICAL_ONLY_KEYS.has(event.key) || FUNCTION_KEY_PATTERN.test(event.key);
}

@Injectable({ providedIn: 'root' })
export class InputCapabilityService {
  private readonly destroyRef = inject(DestroyRef);

  readonly hasFinePointer = signal<boolean>(matches(ANY_FINE_QUERY));
  readonly hasTouchScreen = signal<boolean>(detectTouchScreen());
  readonly hasPhysicalKeyboard = signal<boolean>(assumesPhysicalKeyboard());
  readonly activeInput = signal<InputKind>(matches(PRIMARY_COARSE_QUERY) ? 'touch' : 'mouse');

  readonly isTouchActive = computed(() => this.activeInput() === 'touch');
  readonly shouldShowTouchKeys = computed(
    () => this.isTouchActive() && !this.hasPhysicalKeyboard(),
  );

  private readonly onAnyPointerChange = (): void => {
    this.hasFinePointer.set(matches(ANY_FINE_QUERY));
    this.hasTouchScreen.set(detectTouchScreen());
  };

  private readonly onPrimaryPointerChange = (): void => {
    this.hasPhysicalKeyboard.set(assumesPhysicalKeyboard());
    this.activeInput.set(matches(PRIMARY_COARSE_QUERY) ? 'touch' : 'mouse');
  };

  private readonly onPointerActivity = (event: PointerEvent): void => {
    const nextInput: InputKind = event.pointerType === 'touch' ? 'touch' : 'mouse';
    if (this.activeInput() !== nextInput) {
      this.activeInput.set(nextInput);
    }
  };

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (isPhysicalKeyboardEvent(event)) this.hasPhysicalKeyboard.set(true);
  };

  constructor() {
    this.setupListeners();
  }

  private setupListeners(): void {
    if (typeof window === 'undefined') return;
    this.setupMediaListeners();
    this.setupActivityListeners();
  }

  private setupMediaListeners(): void {
    if (typeof window.matchMedia !== 'function') return;
    this.listenToQueries([ANY_FINE_QUERY, ANY_COARSE_QUERY], this.onAnyPointerChange);
    this.listenToQueries([PRIMARY_FINE_QUERY, PRIMARY_COARSE_QUERY], this.onPrimaryPointerChange);
  }

  private listenToQueries(queries: string[], handler: () => void): void {
    const lists = queries.map((query) => window.matchMedia(query));
    lists.forEach((list) => list.addEventListener('change', handler));
    this.destroyRef.onDestroy(() =>
      lists.forEach((list) => list.removeEventListener('change', handler)),
    );
  }

  private setupActivityListeners(): void {
    window.addEventListener('pointerdown', this.onPointerActivity, LISTENER_OPTIONS);
    window.addEventListener('pointermove', this.onPointerActivity, LISTENER_OPTIONS);
    window.addEventListener('keydown', this.onKeydown, LISTENER_OPTIONS);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('pointerdown', this.onPointerActivity, LISTENER_OPTIONS);
      window.removeEventListener('pointermove', this.onPointerActivity, LISTENER_OPTIONS);
      window.removeEventListener('keydown', this.onKeydown, LISTENER_OPTIONS);
    });
  }
}
