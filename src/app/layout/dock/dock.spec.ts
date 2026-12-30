import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Dock } from './dock';
import { DockService } from '../../core/services/dock';
import { Apps } from '../../core/services/apps';
import { ProcessManager } from '../../core/services/process-manager';
import { Settings } from '../../core/services/settings';
import { ContextMenuService } from '../../core/services/context-menu';
import { LanguageService } from '../../core/services/language';
import { AppDefinition } from '../../core/models/dock';
describe('Dock', () => {
  let component: Dock;
  let fixture: ComponentFixture<Dock>;
  let isDockHidden: ReturnType<typeof signal<boolean>>;
  let contextMenuIsOpen: ReturnType<typeof signal<boolean>>;
  let contextMenuOrigin: ReturnType<typeof signal<'dock' | 'other' | null>>;
  let dockMock: Pick<
    DockService,
    | 'pinnedAppIds'
    | 'forceShow'
    | 'dockItems'
    | 'pinApp'
    | 'unpinApp'
    | 'handleAppClick'
    | 'openActiveApp'
    | 'closeActiveApp'
    | 'unPinActiveApp'
    | 'hasPinnedAppWithId'
  >;
  let appsMock: Pick<
    Apps,
    | 'openApp'
    | 'isAppsGridOpen'
    | 'appsDefinition'
    | 'appSearchResult'
    | 'searchQuery'
    | 'openContextMenuAt'
    | 'toggleGrid'
    | 'onRightClickApp'
  > & { appsRegistry: ReturnType<typeof signal<Record<string, AppDefinition | undefined>>> };

  beforeEach(async () => {
    dockMock = {
      forceShow: signal(false),
      dockItems: signal([]),
      pinnedAppIds: signal([]),
      pinApp: vi.fn(),
      unpinApp: vi.fn(),
      handleAppClick: vi.fn(),
      openActiveApp: vi.fn(),
      closeActiveApp: vi.fn(),
      unPinActiveApp: vi.fn(),
      hasPinnedAppWithId: vi.fn().mockReturnValue(false),
    };

    appsMock = {
      openApp: vi.fn(),
      isAppsGridOpen: signal(false),
      appsRegistry: signal({}),
      appsDefinition: signal([]),
      appSearchResult: signal([]),
      searchQuery: signal(''),
      openContextMenuAt: vi.fn(),
      toggleGrid: vi.fn(),
      onRightClickApp: vi.fn(),
    };

    const settingsMock = {
      wallpaper: signal(''),
      tipsEnabled: signal(false),
      dockSize: signal(48),
      desktopSize: signal(40),
      systemMuted: signal(false),
      autoHideDock: signal(true),
    };
    isDockHidden = signal(true);
    contextMenuIsOpen = signal(false);
    contextMenuOrigin = signal<'dock' | 'other' | null>(null);

    await TestBed.configureTestingModule({
      imports: [Dock],
      providers: [
        { provide: DockService, useValue: dockMock },
        {
          provide: ProcessManager,
          useValue: {
            processes: signal([]),
            isTopBarHidden: signal(false),
            isDockHidden,
            hasActiveProcesses: signal(false),
            focus: vi.fn(),
          },
        },
        { provide: Settings, useValue: settingsMock },
        {
          provide: ContextMenuService,
          useValue: {
            isOpen: contextMenuIsOpen,
            position: signal({ x: 0, y: 0 }),
            activeAppId: signal(null),
            activeItem: signal(null),
            origin: contextMenuOrigin,
            close: vi.fn(),
            openApp: vi.fn(),
          },
        },
        LanguageService,
        { provide: Apps, useValue: appsMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Dock);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the dock visible only for an open menu from the dock', () => {
    fixture.detectChanges();
    const dockElement = fixture.nativeElement.querySelector('[data-dock-area]') as HTMLElement;
    expect(dockElement.classList.contains('translate-y-[150%]')).toBe(true);

    contextMenuIsOpen.set(true);
    contextMenuOrigin.set('other');
    fixture.detectChanges();
    expect(dockElement.classList.contains('translate-y-[150%]')).toBe(true);

    contextMenuOrigin.set('dock');
    fixture.detectChanges();
    expect(dockElement.classList.contains('translate-y-[150%]')).toBe(false);

    contextMenuIsOpen.set(false);
    fixture.detectChanges();
    expect(dockElement.classList.contains('translate-y-[150%]')).toBe(true);
  });

  it('keeps the dock visible while the apps grid is open', () => {
    fixture.detectChanges();
    const dockElement = fixture.nativeElement.querySelector('[data-dock-area]') as HTMLElement;
    expect(dockElement.classList.contains('translate-y-[150%]')).toBe(true);

    appsMock.isAppsGridOpen.set(true);
    fixture.detectChanges();
    expect(dockElement.classList.contains('translate-y-[150%]')).toBe(false);

    appsMock.isAppsGridOpen.set(false);
    fixture.detectChanges();
    expect(dockElement.classList.contains('translate-y-[150%]')).toBe(true);
  });

  it('marks a long-press context menu as originating from the dock', () => {
    vi.useFakeTimers();
    const event = new Event('touchstart');
    Object.defineProperty(event, 'touches', {
      value: [{ clientX: 140, clientY: 720 }],
    });

    component.onItemTouchStart(event as TouchEvent, 'files');
    vi.advanceTimersByTime(500);

    expect(appsMock.openContextMenuAt).toHaveBeenCalledWith(140, 720, 'files', 'dock');
    vi.useRealTimers();
  });

  it('getAppLabel returns localized app name', () => {
    const label = component.getAppLabel('about', 'About');
    expect(typeof label).toBe('string');
  });

  it('getAppLabel falls back to defaultTitle when appId not in lang', () => {
    const label = component.getAppLabel('unknownApp999', 'My Default');
    expect(label).toBe('My Default');
  });

  it('itemNewPinPos defaults to null', () => {
    expect(component.itemNewPinPos()).toBeNull();
  });

  it('onDrop calls dock.pinApp with appId and position then resets', () => {
    component.itemNewPinPos.set(2);
    const dt: Partial<DataTransfer> = {
      getData: vi.fn().mockReturnValue('browser'),
    };
    const event: Partial<DragEvent> = { preventDefault: vi.fn(), dataTransfer: dt as DataTransfer };
    component.onDrop(event as DragEvent);
    expect(dockMock.pinApp).toHaveBeenCalledWith('browser', 2);
    expect(component.itemNewPinPos()).toBeNull();
  });

  it('onDrop does nothing if appId is empty', () => {
    component.itemNewPinPos.set(1);
    const dt: Partial<DataTransfer> = {
      getData: vi.fn().mockReturnValue(''),
    };
    const event: Partial<DragEvent> = { preventDefault: vi.fn(), dataTransfer: dt as DataTransfer };
    component.onDrop(event as DragEvent);
    expect(dockMock.pinApp).not.toHaveBeenCalled();
    expect(component.itemNewPinPos()).toBeNull();
  });
});
