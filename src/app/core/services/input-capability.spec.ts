import { TestBed } from '@angular/core/testing';
import { InputCapabilityService } from './input-capability';

type MediaListener = () => void;

interface MediaController {
  setMatch: (query: string, value: boolean) => void;
  fire: (query: string) => void;
}

function installMatchMedia(initial: Record<string, boolean>): MediaController {
  const state = new Map<string, boolean>(Object.entries(initial));
  const listeners = new Map<string, Set<MediaListener>>();

  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    get matches(): boolean {
      return state.get(query) ?? false;
    },
    media: query,
    addEventListener: (_: string, listener: MediaListener): void => {
      const set = listeners.get(query) ?? new Set<MediaListener>();
      set.add(listener);
      listeners.set(query, set);
    },
    removeEventListener: (_: string, listener: MediaListener): void => {
      listeners.get(query)?.delete(listener);
    },
  }));

  return {
    setMatch: (query, value): void => {
      state.set(query, value);
    },
    fire: (query): void => {
      listeners.get(query)?.forEach((listener) => listener());
    },
  };
}

function createService(): InputCapabilityService {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [InputCapabilityService] });
  return TestBed.inject(InputCapabilityService);
}

function dispatchPointer(pointerType: string, type = 'pointerdown'): void {
  const event = new Event(type) as Event & { pointerType: string };
  event.pointerType = pointerType;
  window.dispatchEvent(event);
}

describe('InputCapabilityService', () => {
  const originalMatchMedia = window.matchMedia;
  const originalMaxTouchPoints = Object.getOwnPropertyDescriptor(
    Navigator.prototype,
    'maxTouchPoints',
  );

  function setMaxTouchPoints(value: number): void {
    Object.defineProperty(navigator, 'maxTouchPoints', { value, configurable: true });
  }

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    delete (navigator as { maxTouchPoints?: number }).maxTouchPoints;
    if (originalMaxTouchPoints) {
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', originalMaxTouchPoints);
    }
  });

  describe('initial detection', () => {
    it('detects a mouse-only desktop', () => {
      installMatchMedia({
        '(any-pointer: fine)': true,
        '(pointer: fine)': true,
        '(hover: hover)': true,
      });
      setMaxTouchPoints(0);
      const service = createService();

      expect(service.hasFinePointer()).toBe(true);
      expect(service.hasTouchScreen()).toBe(false);
      expect(service.hasPhysicalKeyboard()).toBe(true);
      expect(service.activeInput()).toBe('mouse');
      expect(service.shouldShowTouchKeys()).toBe(false);
    });

    it('detects a touch-only phone or tablet', () => {
      installMatchMedia({
        '(any-pointer: coarse)': true,
        '(pointer: coarse)': true,
      });
      setMaxTouchPoints(5);
      const service = createService();

      expect(service.hasFinePointer()).toBe(false);
      expect(service.hasTouchScreen()).toBe(true);
      expect(service.hasPhysicalKeyboard()).toBe(false);
      expect(service.activeInput()).toBe('touch');
      expect(service.shouldShowTouchKeys()).toBe(true);
    });

    it('detects a hybrid laptop with a primary fine pointer and a touch screen', () => {
      installMatchMedia({
        '(any-pointer: fine)': true,
        '(any-pointer: coarse)': true,
        '(pointer: fine)': true,
        '(hover: hover)': true,
      });
      setMaxTouchPoints(10);
      const service = createService();

      expect(service.hasFinePointer()).toBe(true);
      expect(service.hasTouchScreen()).toBe(true);
      expect(service.activeInput()).toBe('mouse');
      expect(service.hasPhysicalKeyboard()).toBe(true);
    });

    it('treats maxTouchPoints as touch capability even without a coarse pointer query', () => {
      installMatchMedia({});
      setMaxTouchPoints(2);
      expect(createService().hasTouchScreen()).toBe(true);
    });

    it('falls back safely when matchMedia is unavailable', () => {
      (window as { matchMedia?: unknown }).matchMedia = undefined;
      setMaxTouchPoints(0);
      const service = createService();

      expect(service.hasFinePointer()).toBe(false);
      expect(service.hasTouchScreen()).toBe(false);
      expect(service.activeInput()).toBe('mouse');
    });
  });

  describe('media query changes', () => {
    it('reacts when a mouse is plugged into a touch-only device', () => {
      const media = installMatchMedia({ '(any-pointer: coarse)': true, '(pointer: coarse)': true });
      setMaxTouchPoints(5);
      const service = createService();
      expect(service.hasFinePointer()).toBe(false);

      media.setMatch('(any-pointer: fine)', true);
      media.fire('(any-pointer: fine)');

      expect(service.hasFinePointer()).toBe(true);
      expect(service.hasTouchScreen()).toBe(true);
    });

    it('reacts when the primary pointer changes (2-in-1 tablet mode switch)', () => {
      const media = installMatchMedia({
        '(any-pointer: fine)': true,
        '(any-pointer: coarse)': true,
        '(pointer: fine)': true,
        '(hover: hover)': true,
      });
      setMaxTouchPoints(10);
      const service = createService();
      expect(service.activeInput()).toBe('mouse');

      media.setMatch('(pointer: fine)', false);
      media.setMatch('(pointer: coarse)', true);
      media.setMatch('(hover: hover)', false);
      media.fire('(pointer: coarse)');

      expect(service.activeInput()).toBe('touch');
      expect(service.hasPhysicalKeyboard()).toBe(false);
    });

    it('removes media listeners when destroyed', () => {
      const media = installMatchMedia({ '(any-pointer: fine)': true });
      setMaxTouchPoints(0);
      const service = createService();
      TestBed.resetTestingModule();

      media.setMatch('(any-pointer: fine)', false);
      media.fire('(any-pointer: fine)');

      expect(service.hasFinePointer()).toBe(true);
    });
  });

  describe('runtime activity', () => {
    let service: InputCapabilityService;

    beforeEach(() => {
      installMatchMedia({ '(any-pointer: coarse)': true, '(pointer: coarse)': true });
      setMaxTouchPoints(5);
      service = createService();
    });

    it('switches to mouse when a mouse pointer is used', () => {
      expect(service.activeInput()).toBe('touch');
      dispatchPointer('mouse');
      expect(service.activeInput()).toBe('mouse');
      expect(service.isTouchActive()).toBe(false);
    });

    it('switches back to touch when a finger is used', () => {
      dispatchPointer('mouse');
      dispatchPointer('touch');
      expect(service.activeInput()).toBe('touch');
      expect(service.isTouchActive()).toBe(true);
    });

    it('treats pen input as non-touch', () => {
      dispatchPointer('pen');
      expect(service.activeInput()).toBe('mouse');
    });

    it('tracks pointermove as activity', () => {
      dispatchPointer('mouse', 'pointermove');
      expect(service.activeInput()).toBe('mouse');
    });

    it('detects a physical keyboard from shortcut modifiers', () => {
      expect(service.hasPhysicalKeyboard()).toBe(false);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }));
      expect(service.hasPhysicalKeyboard()).toBe(true);
    });

    it('detects a physical keyboard from navigation keys', () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(service.hasPhysicalKeyboard()).toBe(true);
    });

    it('detects a physical keyboard from function keys', () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5' }));
      expect(service.hasPhysicalKeyboard()).toBe(true);
    });

    it('does not treat plain character input as a physical keyboard', () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
      expect(service.hasPhysicalKeyboard()).toBe(false);
    });

    it('hides touch helper keys once a physical keyboard is detected', () => {
      expect(service.shouldShowTouchKeys()).toBe(true);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
      expect(service.shouldShowTouchKeys()).toBe(false);
    });
  });
});
