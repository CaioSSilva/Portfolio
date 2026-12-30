import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WindowSwitcher } from './window-switcher';
import { ProcessManager } from '../../core/services/process-manager';
import { ShortcutService } from '../../core/services/shortcut';
import { signal } from '@angular/core';
import { Process } from '../../core/models/process';
import { Component } from '@angular/core';
import { Base } from '../../core/models/base';
import { Apps } from '../../core/services/apps';

@Component({ selector: 'mock-app', template: '', standalone: true })
class MockApp extends Base {}

function makeProcess(id: string, zIndex: number): Process {
  return {
    id,
    appId: id,
    title: id,
    icon: '',
    color: '',
    component: MockApp,
    isMinimized: false,
    isMaximized: false,
    zIndex,
    cascadeIndex: 0,
  };
}

describe('WindowSwitcher', () => {
  let component: WindowSwitcher;
  let fixture: ComponentFixture<WindowSwitcher>;
  let shortcutService: ShortcutService;
  let processesSig: ReturnType<typeof signal<Process[]>>;
  let focusMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    processesSig = signal([]);
    focusMock = vi.fn();

    await TestBed.configureTestingModule({
      imports: [WindowSwitcher],
      providers: [
        ShortcutService,
        {
          provide: Apps,
          useValue: { isAppsGridOpen: signal(false), toggleGrid: vi.fn(), closeGrid: vi.fn() },
        },
        {
          provide: ProcessManager,
          useValue: {
            processes: processesSig,
            focus: focusMock,
            activeProcessId: signal(null),
            snapPairRequest: signal(null),
            dismissSnapPairing: vi.fn(),
            toggleShowDesktop: vi.fn(),
            close: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    shortcutService = TestBed.inject(ShortcutService);
    fixture = TestBed.createComponent(WindowSwitcher);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('isVisible defaults to false', () => {
    expect(component.isVisible()).toBe(false);
  });

  it('processes computed returns sorted processes by zIndex descending', () => {
    processesSig.set([makeProcess('a', 10), makeProcess('b', 30), makeProcess('c', 20)]);
    fixture.detectChanges();
    const sorted = component.processes();
    expect(sorted[0].id).toBe('b');
    expect(sorted[1].id).toBe('c');
    expect(sorted[2].id).toBe('a');
  });

  it('renders ARIA dialog, listbox, and option roles when visible', () => {
    processesSig.set([makeProcess('a', 1), makeProcess('b', 2)]);
    shortcutService.handleKeyDown(
      new KeyboardEvent('keydown', { key: '`', code: 'Backquote', ctrlKey: true }),
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[role="option"]').length).toBe(2);
  });

  it('confirmSelection focuses selected process and hides', () => {
    processesSig.set([makeProcess('x', 1), makeProcess('y', 2)]);
    component.isVisible.set(true);
    component.selectedIndex.set(0);
    component.confirmSelection();
    expect(focusMock).toHaveBeenCalled();
    expect(component.isVisible()).toBe(false);
  });

  it('selectAndFocus sets index and confirms selection', () => {
    processesSig.set([makeProcess('a', 1), makeProcess('b', 2)]);
    component.isVisible.set(true);
    component.selectAndFocus(1);
    expect(focusMock).toHaveBeenCalled();
    expect(component.isVisible()).toBe(false);
  });
});
