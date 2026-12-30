import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Window } from './window';
import { WindowService, TOP_BAR_HEIGHT } from '../../../core/services/window';
import { LanguageService } from '../../../core/services/language';
import { ShortcutService } from '../../../core/services/shortcut';
import { Process } from '../../../core/models/process';
import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { Base } from '../../../core/models/base';

@Component({ selector: 'app-mock-component', template: '<div>Mock App</div>', standalone: true })
class MockAppComponent extends Base {}

const mockProcess: Process = {
  id: 'p1',
  appId: 'files',
  title: 'Files',
  icon: 'fas fa-folder',
  color: '#3584e4',
  component: MockAppComponent,
  isMinimized: false,
  isMaximized: false,
  zIndex: 100,
  cascadeIndex: 0,
};

function makeWindowServiceMock() {
  const isMaximizedSig = signal(false);
  return {
    init: vi.fn(),
    isMaximized: isMaximizedSig,
    isMaximizedSig,
    toggleMaximize: vi.fn(),
    isSnapped: signal(false),
    isVisible: signal(true),
    isClosing: signal(false),
    isAnimatingMinimize: signal(false),
    isDragging: signal(false),
    isResizing: signal(false),
    snapGhost: signal(null),
    screen: {
      isMobile: signal(false),
      isDesktop: signal(true),
    },
    focus: vi.fn(),
    handleWindowShortcut: vi.fn(),
    startDrag: vi.fn(),
    startResize: vi.fn(),
    minimize: vi.fn(),
    close: vi.fn(),
  };
}

describe('Window', () => {
  let component: Window;
  let fixture: ComponentFixture<Window>;
  let windowServiceMock: ReturnType<typeof makeWindowServiceMock>;
  let shortcutServiceMock: { registerWindowHandler: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    windowServiceMock = makeWindowServiceMock();
    shortcutServiceMock = { registerWindowHandler: vi.fn().mockReturnValue(vi.fn()) };

    await TestBed.configureTestingModule({
      imports: [Window],
      providers: [
        LanguageService,
        { provide: ShortcutService, useValue: shortcutServiceMock },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
      .overrideComponent(Window, {
        set: { providers: [{ provide: WindowService, useValue: windowServiceMock }] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(Window);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('process', mockProcess);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('process input reflects the provided process', () => {
    expect(component.process().id).toBe('p1');
    expect(component.process().title).toBe('Files');
  });

  it('TOP_BAR_HEIGHT is a positive number', () => {
    expect(TOP_BAR_HEIGHT).toBeGreaterThan(0);
  });

  it('windowService.init is called after view init', () => {
    expect(windowServiceMock.init).toHaveBeenCalled();
  });

  it('windowService.focus is accessible', () => {
    component.windowService.focus();
    expect(windowServiceMock.focus).toHaveBeenCalled();
  });

  it('registers keyboard shortcut handler with ShortcutService', () => {
    expect(shortcutServiceMock.registerWindowHandler).toHaveBeenCalledWith(
      'p1',
      expect.any(Function),
    );
    const registeredHandler = shortcutServiceMock.registerWindowHandler.mock.calls[0][1] as (
      event: KeyboardEvent,
    ) => boolean;
    const event = new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true });
    registeredHandler(event);
    expect(windowServiceMock.handleWindowShortcut).toHaveBeenCalledWith(event);
  });
});
