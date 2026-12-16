import { TestBed } from '@angular/core/testing';
import { WindowSnapLayout } from '../models/desktop';
import { ScreenService } from './screen';
import { Settings } from './settings';
import { WindowSnapService } from './window-snap';

describe('WindowSnapService', () => {
  let service: WindowSnapService;
  let settings: Settings;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [WindowSnapService, Settings, ScreenService],
    });
    service = TestBed.inject(WindowSnapService);
    settings = TestBed.inject(Settings);
    settings.setWindowSnapMode('classic');
    settings.setSnapEdgeSize(32);
  });

  it('calculates classic corner zones and available desktop height', () => {
    const target = service.calculateSnap(1279, 799, 1280, 800);

    expect(target?.layout).toBe('bottom-right');
    expect(target?.rect).toEqual({
      x: 640,
      y: 416,
      width: 640,
      height: 384,
    });
  });

  it('calculates the configured thirds zones', () => {
    settings.setWindowSnapMode('thirds');

    const target = service.calculateSnap(0, 300, 1200, 800);

    expect(target?.layout).toBe('left-third');
    expect(target?.rect).toEqual({
      x: 0,
      y: 32,
      width: 400,
      height: 768,
    });
  });

  it('resolves layout shortcuts and restore actions consistently', () => {
    const bottomShortcut = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      altKey: true,
    });
    const restoreShortcut = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      altKey: true,
    });

    expect(service.resolveShortcut(bottomShortcut, 'classic', false, false, null)).toEqual({
      type: 'layout',
      layout: 'bottom-half',
    });
    expect(service.resolveShortcut(restoreShortcut, 'classic', false, true, 'bottom-half')).toEqual(
      {
        type: 'restore',
      },
    );
  });

  it('keeps lower-corner shortcuts exclusive to classic mode', () => {
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      altKey: true,
      ctrlKey: true,
    });

    expect(service.resolveShortcut(event, 'classic', false, false, null)).toEqual({
      type: 'layout',
      layout: 'bottom-left',
    });

    settings.setWindowSnapMode('halves');
    expect(service.resolveShortcut(event, 'halves', false, false, null)).toBeNull();
  });

  it('does not treat Alt+Shift+ArrowUp as a snap shortcut', () => {
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowUp',
      altKey: true,
      shiftKey: true,
    });

    expect(service.resolveShortcut(event, 'classic', false, false, null)).toBeNull();
  });

  it.each(['classic', 'halves', 'thirds'] as const)(
    'does not treat Alt+Shift+ArrowDown as a snap shortcut in %s mode',
    (mode) => {
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        altKey: true,
        shiftKey: true,
      });

      expect(service.resolveShortcut(event, mode, false, false, null)).toBeNull();
    },
  );

  it.each([
    ['ArrowLeft', 'top-left'],
    ['ArrowRight', 'top-right'],
  ] as const)('maps Alt+Shift+%s to the upper corner in classic mode', (key, layout) => {
    const event = new KeyboardEvent('keydown', { key, altKey: true, shiftKey: true });

    expect(service.resolveShortcut(event, 'classic', false, false, null)).toEqual({
      type: 'layout',
      layout,
    });
  });

  it.each([
    ['ArrowLeft', 'halves'],
    ['ArrowRight', 'halves'],
    ['ArrowLeft', 'thirds'],
    ['ArrowRight', 'thirds'],
  ] as const)('ignores Alt+Shift+%s outside classic mode (%s)', (key, mode) => {
    const event = new KeyboardEvent('keydown', { key, altKey: true, shiftKey: true });

    expect(service.resolveShortcut(event, mode, false, false, null)).toBeNull();
  });

  it.each([
    ['classic', ['top-left', 'top-right', 'bottom-left', 'bottom-right']],
    ['halves', ['maximize', 'maximize', 'left-half', 'right-half']],
    ['thirds', ['left-third', 'right-third', 'left-third', 'right-third']],
  ] as const)('resolves drag zones for the corners in %s mode', (mode, expected) => {
    settings.setWindowSnapMode(mode);

    const corners = [
      service.calculateSnap(0, 33, 1200, 800)?.layout,
      service.calculateSnap(1199, 33, 1200, 800)?.layout,
      service.calculateSnap(0, 799, 1200, 800)?.layout,
      service.calculateSnap(1199, 799, 1200, 800)?.layout,
    ];

    expect(corners).toEqual([...expected]);
  });

  it.each([
    ['classic', 'bottom-half'],
    ['halves', 'bottom-half'],
    ['thirds', 'center-third'],
  ] as const)('resolves the bottom-center drag zone in %s mode', (mode, layout) => {
    settings.setWindowSnapMode(mode);

    expect(service.calculateSnap(600, 799, 1200, 800)?.layout).toBe(layout);
  });

  it.each(['classic', 'halves', 'thirds'] as const)(
    'maximizes from the top-center drag zone in %s mode',
    (mode) => {
      settings.setWindowSnapMode(mode);

      expect(service.calculateSnap(600, 33, 1200, 800)?.layout).toBe('maximize');
    },
  );

  it('accepts all supported snap layouts when calculating their rectangles', () => {
    const layouts: WindowSnapLayout[] = [
      'maximize',
      'left-half',
      'right-half',
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
      'bottom-half',
      'left-third',
      'center-third',
      'right-third',
    ];

    for (const layout of layouts) {
      const rect = service.getSnapRect(layout, 1200, 800);
      expect(rect.width).toBeGreaterThan(0);
      expect(rect.height).toBeGreaterThan(0);
    }
  });
});
