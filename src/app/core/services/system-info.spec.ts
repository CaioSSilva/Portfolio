import { TestBed } from '@angular/core/testing';
import { SystemInfoService } from './system-info';
import { APP_VERSION } from '../version';
import { ScreenService } from './screen';

describe('SystemInfoService', () => {
  let service: SystemInfoService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SystemInfoService, ScreenService],
    });

    service = TestBed.inject(SystemInfoService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should expose an info object', () => {
    expect(service.info).toBeDefined();
  });

  it('should have os set to CaiOS string', () => {
    expect(service.info.os).toBe(`Cai_OS ${APP_VERSION}`);
  });

  it('should have the app version as kernel', () => {
    expect(service.info.kernel).toBe(APP_VERSION);
  });

  it('should expose arch as a string', () => {
    expect(typeof service.info.arch).toBe('string');
  });

  it('should expose cpu as number or dash string', () => {
    const cpu = service.info.cpu;
    expect(typeof cpu === 'number' || cpu === '—').toBe(true);
  });

  it('should expose ram as approximate "≈ N GB" or dash string', () => {
    expect(/^≈ [\d.]+ GB$/.test(service.info.ram) || service.info.ram === '—').toBe(true);
  });

  it('should expose resolution as "W × H" pattern or dash string', () => {
    const res = service.info.resolution;
    const isPattern = /^\d+ × \d+$/.test(res) || res === '—';
    expect(isPattern).toBe(true);
  });

  it('should expose language from navigator.language', () => {
    expect(typeof service.info.language).toBe('string');
    expect(service.info.language.length).toBeGreaterThan(0);
  });

  it('should expose browser as non-empty string', () => {
    expect(typeof service.info.browser).toBe('string');
    expect(service.info.browser.length).toBeGreaterThan(0);
  });

  describe('browser detection', () => {
    const cases: [string, string, string][] = [
      [
        'Chrome',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Chrome 131',
      ],
      [
        'Edge',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
        'Edge 131',
      ],
      [
        'Firefox',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
        'Firefox 133',
      ],
      [
        'Safari',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
        'Safari 18',
      ],
    ];

    it.each(cases)('should detect %s instead of the trailing Safari token', (_, ua, expected) => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [SystemInfoService, ScreenService] });
      expect(TestBed.inject(SystemInfoService).info.browser).toBe(expected);
    });
  });

  describe('architecture detection', () => {
    const cases: [string, string, string, string][] = [
      ['Apple Silicon', 'arm', '64', 'arm64'],
      ['Intel/AMD 64-bit', 'x86', '64', 'x86_64'],
      ['Intel/AMD 32-bit', 'x86', '32', 'x86'],
    ];

    afterEach(() => {
      Object.defineProperty(navigator, 'userAgentData', { value: undefined, configurable: true });
    });

    it.each(cases)(
      'should resolve %s from userAgentData',
      async (_, architecture, bitness, expected) => {
        Object.defineProperty(navigator, 'userAgentData', {
          value: { getHighEntropyValues: () => Promise.resolve({ architecture, bitness }) },
          configurable: true,
        });
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ providers: [SystemInfoService, ScreenService] });
        const info = TestBed.inject(SystemInfoService).info;
        await Promise.resolve();
        await Promise.resolve();
        expect(info.arch).toBe(expected);
      },
    );

    it('should keep navigator.platform when userAgentData is unavailable', () => {
      expect(service.info.arch).toBe(navigator.platform);
    });
  });
});
