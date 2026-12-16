import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  SpeechRecognitionService,
  SPEECH_RECOGNITION_FACTORY,
  SPEECH_RECOGNITION_UNSUPPORTED_REASON,
} from './speech-recognition';
import { SpeechRecognitionLike, SpeechRecognitionEventLike } from '../models/agent-mode';

function buildMockRecognition(): SpeechRecognitionLike {
  return {
    continuous: false,
    interimResults: false,
    lang: '',
    maxAlternatives: 1,
    onresult: null,
    onerror: null,
    onend: null,
    onstart: null,
    start: vi.fn(),
    stop: vi.fn(),
    abort: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn().mockReturnValue(false),
  };
}

describe('SpeechRecognitionService', () => {
  let service: SpeechRecognitionService;
  let mockRecognition: SpeechRecognitionLike;

  beforeEach(() => {
    mockRecognition = buildMockRecognition();
    TestBed.configureTestingModule({
      providers: [
        { provide: SPEECH_RECOGNITION_FACTORY, useValue: () => mockRecognition },
        { provide: SPEECH_RECOGNITION_UNSUPPORTED_REASON, useValue: null },
      ],
    });
    service = TestBed.inject(SpeechRecognitionService);
  });

  it('isSupported is true when factory is provided', () => {
    expect(service.isSupported()).toBe(true);
  });

  it('isListening starts as false', () => {
    expect(service.isListening()).toBe(false);
  });

  it('start calls recognition.start', () => {
    service.start(
      () => {},
      () => {},
    );
    expect(mockRecognition.start).toHaveBeenCalled();
  });

  it('stop calls recognition.abort', () => {
    service.start(
      () => {},
      () => {},
    );
    service.stop();
    expect(mockRecognition.abort).toHaveBeenCalled();
  });

  it('onstart handler sets isListening to true', () => {
    service.start(
      () => {},
      () => {},
    );
    mockRecognition.onstart?.();
    expect(service.isListening()).toBe(true);
  });

  it('handleResult fires onTranscript callback with transcript text', () => {
    const transcripts: string[] = [];
    service.start(
      (text) => transcripts.push(text),
      () => {},
    );
    const alt = { transcript: 'hello hermes', confidence: 0.9 };
    const resultItem = { isFinal: true, length: 1, item: () => alt, 0: alt };
    const resultList = { length: 1, item: () => resultItem, 0: resultItem };
    const baseEvent = new Event('result');
    Object.assign(baseEvent, { resultIndex: 0, results: resultList });
    mockRecognition.onresult?.(baseEvent as SpeechRecognitionEventLike);
    expect(transcripts).toContain('hello hermes');
  });

  it('isSupported is false when factory returns null', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: SPEECH_RECOGNITION_FACTORY, useValue: null },
        { provide: SPEECH_RECOGNITION_UNSUPPORTED_REASON, useValue: 'browser' },
      ],
    });
    const svc = TestBed.inject(SpeechRecognitionService);
    expect(svc.isSupported()).toBe(false);
    expect(svc.unsupportedReason()).toBe('browser');
  });

  it('unsupportedReason is null when supported', () => {
    expect(service.unsupportedReason()).toBe(null);
  });

  it('unsupportedReason is mobile when provided as mobile', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: SPEECH_RECOGNITION_FACTORY, useValue: null },
        { provide: SPEECH_RECOGNITION_UNSUPPORTED_REASON, useValue: 'mobile' },
      ],
    });
    const svc = TestBed.inject(SpeechRecognitionService);
    expect(svc.isSupported()).toBe(false);
    expect(svc.isSecureContext()).toBe(true);
    expect(svc.unsupportedReason()).toBe('mobile');
  });

  it('isSecureContext is false when reason is insecure-context', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: SPEECH_RECOGNITION_FACTORY, useValue: null },
        { provide: SPEECH_RECOGNITION_UNSUPPORTED_REASON, useValue: 'insecure-context' },
      ],
    });
    const svc = TestBed.inject(SpeechRecognitionService);
    expect(svc.isSecureContext()).toBe(false);
    expect(svc.unsupportedReason()).toBe('insecure-context');
  });
});

describe('SpeechRecognitionService — mobile detection via token factory', () => {
  const WINDOWS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120';
  const MAC_UA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';

  const overriddenProps = ['userAgent', 'platform', 'maxTouchPoints', 'userAgentData'];

  afterEach(() => {
    overriddenProps.forEach((prop) => Reflect.deleteProperty(navigator, prop));
  });

  function override(prop: string, value: string | number | { mobile: boolean }): void {
    Object.defineProperty(navigator, prop, { value, configurable: true });
  }

  function mockNavigator(config: {
    ua?: string;
    platform?: string;
    touchPoints?: number;
    uaDataMobile?: boolean;
  }): void {
    override('userAgent', config.ua ?? WINDOWS_UA);
    override('platform', config.platform ?? 'Win32');
    override('maxTouchPoints', config.touchPoints ?? 0);
    if (config.uaDataMobile !== undefined) {
      override('userAgentData', { mobile: config.uaDataMobile });
    }
  }

  function resolveReason(): string | null {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(SPEECH_RECOGNITION_UNSUPPORTED_REASON);
  }

  it('desktop without touch — not mobile', () => {
    mockNavigator({});
    expect(resolveReason()).not.toBe('mobile');
  });

  it('Windows touchscreen (Surface) — not mobile', () => {
    mockNavigator({ touchPoints: 10, uaDataMobile: false });
    expect(resolveReason()).not.toBe('mobile');
  });

  it('Chromebook in tablet mode — not mobile', () => {
    mockNavigator({
      ua: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/120',
      platform: 'Linux x86_64',
      touchPoints: 10,
      uaDataMobile: false,
    });
    expect(resolveReason()).not.toBe('mobile');
  });

  it('Mac without touch — not mobile', () => {
    mockNavigator({ ua: MAC_UA, platform: 'MacIntel', touchPoints: 0 });
    expect(resolveReason()).not.toBe('mobile');
  });

  it('Android UA — mobile', () => {
    mockNavigator({ ua: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120' });
    expect(resolveReason()).toBe('mobile');
  });

  it('iPhone UA — mobile', () => {
    mockNavigator({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' });
    expect(resolveReason()).toBe('mobile');
  });

  it('iPadOS reporting as Mac with touch — mobile', () => {
    mockNavigator({ ua: MAC_UA, platform: 'MacIntel', touchPoints: 5 });
    expect(resolveReason()).toBe('mobile');
  });

  it('userAgentData.mobile true — mobile', () => {
    mockNavigator({ uaDataMobile: true });
    expect(resolveReason()).toBe('mobile');
  });
});
