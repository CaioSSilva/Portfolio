import { TestBed } from '@angular/core/testing';
import { Component, signal, WritableSignal } from '@angular/core';
import { ShortcutService } from './shortcut';
import { Apps } from './apps';
import { ProcessManager } from './process-manager';
import { Process } from '../models/process';
import { Base } from '../models/base';

@Component({ selector: 'mock-shortcut-app', template: '', standalone: true })
class MockShortcutApp extends Base {}

function makeProcess(id: string, zIndex: number): Process {
  return {
    id,
    appId: id,
    title: id,
    icon: '',
    color: '',
    component: MockShortcutApp,
    isMinimized: false,
    isMaximized: false,
    zIndex,
    cascadeIndex: 0,
  };
}

describe('ShortcutService', () => {
  let service: ShortcutService;
  let appsMock: {
    isAppsGridOpen: WritableSignal<boolean>;
    toggleGrid: ReturnType<typeof vi.fn>;
    closeGrid: ReturnType<typeof vi.fn>;
  };
  let processManagerMock: {
    processes: WritableSignal<Process[]>;
    activeProcessId: WritableSignal<string | null>;
    snapPairRequest: WritableSignal<{ sourceProcessId: string; targetLayout: string } | null>;
    toggleShowDesktop: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    focus: ReturnType<typeof vi.fn>;
    dismissSnapPairing: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    appsMock = {
      isAppsGridOpen: signal(false),
      toggleGrid: vi.fn(),
      closeGrid: vi.fn(),
    };
    processManagerMock = {
      processes: signal([]),
      activeProcessId: signal(null),
      snapPairRequest: signal(null),
      toggleShowDesktop: vi.fn(),
      close: vi.fn(),
      focus: vi.fn(),
      dismissSnapPairing: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        ShortcutService,
        { provide: Apps, useValue: appsMock },
        { provide: ProcessManager, useValue: processManagerMock },
      ],
    });
    service = TestBed.inject(ShortcutService);
  });

  it('toggles Apps Grid when Super/Meta is pressed and released alone', () => {
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Meta' }));
    expect(appsMock.toggleGrid).not.toHaveBeenCalled();

    service.handleKeyUp(new KeyboardEvent('keyup', { key: 'Meta' }));
    expect(appsMock.toggleGrid).toHaveBeenCalledTimes(1);
  });

  it('does not toggle Apps Grid when Super/Meta is combined with another key', () => {
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Meta' }));
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', metaKey: true }));
    service.handleKeyUp(new KeyboardEvent('keyup', { key: 'd', code: 'KeyD', metaKey: true }));
    service.handleKeyUp(new KeyboardEvent('keyup', { key: 'Meta' }));

    expect(appsMock.toggleGrid).not.toHaveBeenCalled();
    expect(processManagerMock.toggleShowDesktop).toHaveBeenCalledTimes(1);
  });

  it('toggles show desktop on Super+D and Ctrl+Alt+D and closes open Apps Grid', () => {
    appsMock.isAppsGridOpen.set(true);
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', metaKey: true }));
    expect(appsMock.closeGrid).toHaveBeenCalledTimes(1);
    expect(processManagerMock.toggleShowDesktop).toHaveBeenCalledTimes(1);

    appsMock.isAppsGridOpen.set(false);
    service.handleKeyDown(
      new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', ctrlKey: true, altKey: true }),
    );
    expect(processManagerMock.toggleShowDesktop).toHaveBeenCalledTimes(2);
  });

  it('closes active focused window on Alt+F4', () => {
    processManagerMock.activeProcessId.set('win-1');
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'F4', altKey: true }));
    expect(processManagerMock.close).toHaveBeenCalledWith('win-1');
  });

  it('does nothing on Alt+F4 when there is no active window', () => {
    processManagerMock.activeProcessId.set(null);
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'F4', altKey: true }));
    expect(processManagerMock.close).not.toHaveBeenCalled();
  });

  it('ignores shortcuts when disabled', () => {
    service.enabled.set(false);
    processManagerMock.activeProcessId.set('win-1');
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'F4', altKey: true }));
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Meta' }));
    service.handleKeyUp(new KeyboardEvent('keyup', { key: 'Meta' }));

    expect(processManagerMock.close).not.toHaveBeenCalled();
    expect(appsMock.toggleGrid).not.toHaveBeenCalled();
  });

  it('dismisses snap pairing on Escape', () => {
    processManagerMock.snapPairRequest.set({
      sourceProcessId: 'p1',
      targetLayout: 'right-half',
    });
    service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(processManagerMock.dismissSnapPairing).toHaveBeenCalledTimes(1);
  });

  it('opens, cycles, and confirms window switcher on Ctrl+Backquote', () => {
    processManagerMock.processes.set([makeProcess('a', 1), makeProcess('b', 2), makeProcess('c', 3)]);
    service.handleKeyDown(
      new KeyboardEvent('keydown', { key: '`', code: 'Backquote', ctrlKey: true }),
    );
    expect(service.switcherVisible()).toBe(true);
    const firstIndex = service.switcherSelectedIndex();

    service.handleKeyDown(
      new KeyboardEvent('keydown', { key: '`', code: 'Backquote', ctrlKey: true }),
    );
    expect(service.switcherSelectedIndex()).not.toBe(firstIndex);

    service.handleKeyUp(new KeyboardEvent('keyup', { ctrlKey: false }));
    expect(service.switcherVisible()).toBe(false);
    expect(processManagerMock.focus).toHaveBeenCalled();
  });

  it('dispatches remaining keydown events to the active registered window handler', () => {
    const handler = vi.fn().mockReturnValue(true);
    const unregister = service.registerWindowHandler('win-1', handler);
    processManagerMock.activeProcessId.set('win-1');

    const event = new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true });
    service.handleKeyDown(event);
    expect(handler).toHaveBeenCalledWith(event);

    unregister();
    handler.mockClear();
    service.handleKeyDown(event);
    expect(handler).not.toHaveBeenCalled();
  });

  it('tabs across non-window UI and only the currently focused window, skipping inactive windows', () => {
    const dockBtn = document.createElement('button');

    const activeWindow = document.createElement('div');
    activeWindow.setAttribute('data-process-id', 'win-1');
    const firstBtn = document.createElement('button');
    activeWindow.append(firstBtn);

    const backgroundWindow = document.createElement('div');
    backgroundWindow.setAttribute('data-process-id', 'win-2');
    const bgBtn = document.createElement('button');
    backgroundWindow.append(bgBtn);

    document.body.append(dockBtn, activeWindow, backgroundWindow);
    processManagerMock.activeProcessId.set('win-1');

    try {
      dockBtn.focus();
      service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
      expect(document.activeElement).toBe(firstBtn);

      service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
      expect(document.activeElement).toBe(dockBtn);

      processManagerMock.activeProcessId.set('win-2');
      service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
      expect(document.activeElement).toBe(bgBtn);

      service.handleKeyDown(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true }),
      );
      expect(document.activeElement).toBe(dockBtn);
    } finally {
      dockBtn.remove();
      activeWindow.remove();
      backgroundWindow.remove();
    }
  });

  it('traps Tab inside shutdown dialog and blocks global shortcuts while it is open', () => {
    const shutdown = document.createElement('app-shutdown');
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const cancelBtn = document.createElement('button');
    const powerBtn = document.createElement('button');
    dialog.append(cancelBtn, powerBtn);
    shutdown.append(dialog);

    const desktopBtn = document.createElement('button');
    document.body.append(shutdown, desktopBtn);

    try {
      cancelBtn.focus();
      service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
      expect(document.activeElement).toBe(powerBtn);

      service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
      expect(document.activeElement).toBe(cancelBtn);

      service.handleKeyDown(
        new KeyboardEvent('keydown', { key: 'd', metaKey: true, cancelable: true }),
      );
      expect(processManagerMock.toggleShowDesktop).not.toHaveBeenCalled();
    } finally {
      shutdown.remove();
      desktopBtn.remove();
    }
  });

  it('does not trap Tab inside notification center dialog', () => {
    const notificationCenter = document.createElement('app-notification-center');
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const clearBtn = document.createElement('button');
    dialog.append(clearBtn);
    notificationCenter.append(dialog);

    const dockBtn = document.createElement('button');
    document.body.append(notificationCenter, dockBtn);

    try {
      clearBtn.focus();
      service.handleKeyDown(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
      expect(document.activeElement).toBe(dockBtn);
    } finally {
      notificationCenter.remove();
      dockBtn.remove();
    }
  });

  it('does not override Tab when already defaultPrevented', () => {
    const activeWindow = document.createElement('div');
    activeWindow.setAttribute('data-process-id', 'win-1');
    const btn = document.createElement('button');
    activeWindow.append(btn);
    document.body.append(activeWindow);
    processManagerMock.activeProcessId.set('win-1');

    try {
      const event = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
      event.preventDefault();
      service.handleKeyDown(event);
      expect(document.activeElement).not.toBe(btn);
    } finally {
      activeWindow.remove();
    }
  });
});
