import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Apps } from './apps';
import { ProcessManager } from './process-manager';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const OVERLAY_SELECTORS = [
  'app-shutdown [role="dialog"]',
  'app-context-menu [role="menu"]',
  'app-snap-pair-picker [role="dialog"]',
  'app-window-switcher [role="dialog"]',
  'app-apps-grid [role="dialog"]',
  'app-mobile-overview [role="dialog"]',
];

@Injectable({ providedIn: 'root' })
export class ShortcutService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly apps = inject(Apps);
  private readonly processManager = inject(ProcessManager);

  readonly enabled = signal(true);
  readonly switcherVisible = signal(false);
  readonly switcherSelectedIndex = signal(0);
  readonly switcherProcesses = computed(() =>
    [...this.processManager.processes()].sort((a, b) => b.zIndex - a.zIndex),
  );

  private isSuperPressedAlone = false;
  private readonly windowHandlers = new Map<string, (event: KeyboardEvent) => boolean>();
  private readonly onKeyDownListener = (event: KeyboardEvent): void => this.handleKeyDown(event);
  private readonly onKeyUpListener = (event: KeyboardEvent): void => this.handleKeyUp(event);
  private readonly onBlurListener = (): void => {
    this.isSuperPressedAlone = false;
  };

  constructor() {
    this.registerGlobalListeners();
  }

  registerWindowHandler(processId: string, handler: (event: KeyboardEvent) => boolean): () => void {
    this.windowHandlers.set(processId, handler);
    return () => this.windowHandlers.delete(processId);
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (!this.enabled()) return;
    if (this.isShutdownDialogOpen()) {
      this.isSuperPressedAlone = false;
      this.handleTabFocusTrap(event);
      return;
    }
    if (this.trackMetaKeyDown(event)) return;

    this.isSuperPressedAlone = false;

    if (this.handleTabFocusTrap(event)) return;
    if (this.handleEscape(event)) return;
    if (this.handleSwitcherShortcut(event)) return;
    if (this.handleShowDesktopShortcut(event)) return;
    if (this.handleCloseActiveWindowShortcut(event)) return;

    const activeId = this.processManager.activeProcessId();
    if (activeId) {
      this.windowHandlers.get(activeId)?.(event);
    }
  }

  handleKeyUp(event: KeyboardEvent): void {
    if (!this.enabled() || this.isShutdownDialogOpen()) {
      this.isSuperPressedAlone = false;
      return;
    }

    if (this.isMetaKey(event.key)) {
      if (this.isSuperPressedAlone) {
        this.isSuperPressedAlone = false;
        event.preventDefault();
        this.apps.toggleGrid();
      }
      return;
    }

    if (!event.ctrlKey && this.switcherVisible()) {
      this.confirmSwitcherSelection();
    }
  }

  confirmSwitcherSelection(): void {
    const selected = this.switcherProcesses()[this.switcherSelectedIndex()];
    if (selected) {
      this.processManager.focus(selected.id);
    }
    this.switcherVisible.set(false);
  }

  selectAndFocusSwitcher(index: number): void {
    this.switcherSelectedIndex.set(index);
    this.confirmSwitcherSelection();
  }

  closeSwitcher(): void {
    this.switcherVisible.set(false);
  }

  private registerGlobalListeners(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDownListener);
    window.addEventListener('keyup', this.onKeyUpListener);
    window.addEventListener('blur', this.onBlurListener);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('keydown', this.onKeyDownListener);
      window.removeEventListener('keyup', this.onKeyUpListener);
      window.removeEventListener('blur', this.onBlurListener);
    });
  }

  private trackMetaKeyDown(event: KeyboardEvent): boolean {
    if (!this.isMetaKey(event.key)) return false;
    if (!event.repeat && !event.ctrlKey && !event.altKey && !event.shiftKey) {
      this.isSuperPressedAlone = true;
    } else if (event.ctrlKey || event.altKey || event.shiftKey) {
      this.isSuperPressedAlone = false;
    }
    return true;
  }

  private handleEscape(event: KeyboardEvent): boolean {
    if (event.key !== 'Escape') return false;
    if (this.processManager.snapPairRequest()) {
      event.preventDefault();
      this.processManager.dismissSnapPairing();
      return true;
    }
    if (this.switcherVisible()) {
      event.preventDefault();
      this.closeSwitcher();
      return true;
    }
    return false;
  }

  private handleSwitcherShortcut(event: KeyboardEvent): boolean {
    if (!event.ctrlKey || event.altKey || event.metaKey || event.code !== 'Backquote') {
      return false;
    }
    event.preventDefault();
    this.cycleSwitcher(event.shiftKey ? -1 : 1);
    return true;
  }

  private handleShowDesktopShortcut(event: KeyboardEvent): boolean {
    if (!this.isShowDesktopShortcut(event)) return false;
    event.preventDefault();
    if (this.apps.isAppsGridOpen()) {
      this.apps.closeGrid();
    }
    this.processManager.toggleShowDesktop();
    return true;
  }

  private handleCloseActiveWindowShortcut(event: KeyboardEvent): boolean {
    const isAltF4 =
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      (event.key === 'F4' || event.code === 'F4');
    if (!isAltF4) return false;
    event.preventDefault();
    const activeId = this.processManager.activeProcessId();
    if (activeId) {
      this.processManager.close(activeId);
    }
    return true;
  }

  private cycleSwitcher(delta: number): void {
    const list = this.switcherProcesses();
    if (!this.switcherVisible()) {
      if (list.length === 0) return;
      this.switcherVisible.set(true);
      this.switcherSelectedIndex.set(list.length > 1 ? 1 : 0);
      return;
    }
    const count = list.length;
    if (count === 0) {
      this.switcherVisible.set(false);
      return;
    }
    this.switcherSelectedIndex.update((index) => (index + delta + count) % count);
  }

  private isMetaKey(key: string): boolean {
    return key === 'Meta' || key === 'OS';
  }

  private handleTabFocusTrap(event: KeyboardEvent): boolean {
    if (event.key !== 'Tab' || event.defaultPrevented) return false;
    if (event.ctrlKey || event.altKey || event.metaKey) return false;
    if (typeof document === 'undefined') return false;

    const overlay = this.getOpenOverlay();
    const focusables = overlay
      ? this.getVisibleFocusables(overlay)
      : this.getDesktopAndActiveWindowFocusables();
    if (focusables.length === 0) {
      if (overlay) event.preventDefault();
      return Boolean(overlay);
    }

    event.preventDefault();
    const nextElement = this.resolveNextTabElement(focusables, overlay, event.shiftKey);
    nextElement.focus();
    return true;
  }

  private isShutdownDialogOpen(): boolean {
    return typeof document !== 'undefined' && Boolean(document.querySelector('app-shutdown [role="dialog"]'));
  }

  private getOpenOverlay(): HTMLElement | null {
    for (const selector of OVERLAY_SELECTORS) {
      const overlay = document.querySelector<HTMLElement>(selector);
      if (overlay) return overlay;
    }
    return null;
  }

  private getDesktopAndActiveWindowFocusables(): HTMLElement[] {
    const activeId = this.processManager.activeProcessId();
    return this.getVisibleFocusables(document.body).filter((element) => {
      const windowEl = element.closest<HTMLElement>('[data-process-id]');
      return !windowEl || windowEl.dataset['processId'] === activeId;
    });
  }

  private getVisibleFocusables(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (element) => this.isElementVisible(element, container),
    );
  }

  private isElementVisible(element: HTMLElement, boundary: HTMLElement): boolean {
    if (element.closest('[hidden]')) return false;
    let current: HTMLElement | null = element;
    while (current) {
      const style = getComputedStyle(current);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      if (current === boundary) break;
      current = current.parentElement;
    }
    return true;
  }

  private resolveNextTabElement(
    focusables: HTMLElement[],
    overlay: HTMLElement | null,
    isShiftPressed: boolean,
  ): HTMLElement {
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement) {
      const currentIndex = focusables.indexOf(activeElement);
      if (currentIndex !== -1) {
        return focusables[this.resolveNextFocusIndex(currentIndex, focusables.length, isShiftPressed)];
      }
      const fallback = this.resolveWindowFocusFallback(
        focusables,
        activeElement,
        overlay,
        isShiftPressed,
      );
      if (fallback) return fallback;
    }
    return isShiftPressed ? focusables[focusables.length - 1] : focusables[0];
  }

  private resolveWindowFocusFallback(
    focusables: HTMLElement[],
    activeElement: HTMLElement,
    overlay: HTMLElement | null,
    isShiftPressed: boolean,
  ): HTMLElement | null {
    const activeId = this.processManager.activeProcessId();
    if (overlay || !activeId || !activeElement.closest('[data-process-id]')) return null;
    const windowFocusables = focusables.filter(
      (element) =>
        element.closest<HTMLElement>('[data-process-id]')?.dataset['processId'] === activeId,
    );
    if (windowFocusables.length === 0) return null;
    return isShiftPressed ? windowFocusables[windowFocusables.length - 1] : windowFocusables[0];
  }

  private resolveNextFocusIndex(
    currentIndex: number,
    total: number,
    isShiftPressed: boolean,
  ): number {
    if (isShiftPressed) {
      return currentIndex <= 0 ? total - 1 : currentIndex - 1;
    }
    return currentIndex === -1 || currentIndex >= total - 1 ? 0 : currentIndex + 1;
  }

  private isShowDesktopShortcut(event: KeyboardEvent): boolean {
    const isKeyD = event.code === 'KeyD' || event.key.toLowerCase() === 'd';
    if (!isKeyD || event.shiftKey) return false;
    const isSuperD = event.metaKey && !event.ctrlKey && !event.altKey;
    const isCtrlAltD = event.ctrlKey && event.altKey && !event.metaKey;
    return isSuperD || isCtrlAltD;
  }
}
