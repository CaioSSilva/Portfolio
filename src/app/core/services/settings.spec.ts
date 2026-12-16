import { TestBed } from '@angular/core/testing';
import { Settings } from './settings';

describe('Settings', () => {
  let service: Settings;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [Settings],
    });
    service = TestBed.inject(Settings);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should update wallpaper', () => {
    service.setWallpaper('/wallpapers/waves.webp');
    expect(service.wallpaper()).toBe('/wallpapers/waves.webp');
  });

  it('should update dock and desktop size', () => {
    service.setDockSize(64);
    expect(service.dockSize()).toBe(64);

    service.setDesktopSize(48);
    expect(service.desktopSize()).toBe(48);
  });

  it('should toggle options correctly', () => {
    const initialAutoHide = service.autoHideDock();
    service.toggleAutoHideDock();
    expect(service.autoHideDock()).toBe(!initialAutoHide);

    const initialTips = service.tipsEnabled();
    service.toggleSystemTips();
    expect(service.tipsEnabled()).toBe(!initialTips);

    const initialMute = service.systemMuted();
    service.toggleSystemSounds();
    expect(service.systemMuted()).toBe(!initialMute);
  });

  it('should have default geminiModel', () => {
    expect(service.geminiModel()).toBe('gemini-flash-lite-latest');
  });

  it('should setGeminiModel update the signal', () => {
    service.setGeminiModel('gemini-1.5-pro');
    expect(service.geminiModel()).toBe('gemini-1.5-pro');
  });

  it('should setGeminiModel persist across multiple updates', () => {
    service.setGeminiModel('gemini-ultra');
    service.setGeminiModel('gemini-nano');
    expect(service.geminiModel()).toBe('gemini-nano');
  });

  describe('tips after first visit', () => {
    const createService = (): Settings => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [Settings] });
      const created = TestBed.inject(Settings);
      TestBed.tick();
      return created;
    };

    const clearStorage = (): void => {
      localStorage.removeItem('tipsEnabled');
      localStorage.removeItem('tipsVisitStage');
    };

    beforeEach(clearStorage);
    afterEach(clearStorage);

    it('keeps tips on and persisted as enabled during the first visit', () => {
      expect(createService().tipsEnabled()).toBe(true);
      expect(localStorage.getItem('tipsEnabled')).toBe('true');
    });

    it('starts with tips disabled on the second visit', () => {
      createService();
      expect(createService().tipsEnabled()).toBe(false);
      expect(localStorage.getItem('tipsEnabled')).toBe('false');
    });

    it('respects the stored preference from the third visit onwards', () => {
      createService();
      createService().toggleSystemTips();
      TestBed.tick();
      expect(createService().tipsEnabled()).toBe(true);
    });

    it('respects a stored preference when there is no visit marker', () => {
      localStorage.setItem('tipsEnabled', 'true');
      expect(createService().tipsEnabled()).toBe(true);
    });
  });

  describe('persisted snap edge sensitivity', () => {
    const createWithStoredEdgeSize = (stored: string): Settings => {
      localStorage.setItem('snapEdgeSize', stored);
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [Settings] });
      return TestBed.inject(Settings);
    };

    afterEach(() => localStorage.removeItem('snapEdgeSize'));

    it('restores a valid stored value', () => {
      expect(createWithStoredEdgeSize('48').snapEdgeSize()).toBe(48);
    });

    it('falls back to the default when the stored value is not a number', () => {
      expect(createWithStoredEdgeSize('abc').snapEdgeSize()).toBe(32);
    });

    it('constrains out-of-range stored values to the allowed range', () => {
      expect(createWithStoredEdgeSize('500').snapEdgeSize()).toBe(64);
      expect(createWithStoredEdgeSize('-10').snapEdgeSize()).toBe(16);
    });
  });

  it('should configure snap mode and constrain edge sensitivity', () => {
    service.setWindowSnapMode('thirds');
    service.setSnapEdgeSize(60);
    expect(service.windowSnapMode()).toBe('thirds');
    expect(service.snapEdgeSize()).toBe(60);

    service.setSnapEdgeSize(100);
    expect(service.snapEdgeSize()).toBe(64);
    service.setSnapEdgeSize(0);
    expect(service.snapEdgeSize()).toBe(16);
  });

  it('should reset agentSpeakReplies when agent mode is toggled off', () => {
    service.toggleAgentMode();
    service.toggleAgentSpeakReplies();
    expect(service.agentSpeakReplies()).toBe(true);

    service.toggleAgentMode();
    expect(service.agentModeEnabled()).toBe(false);
    expect(service.agentSpeakReplies()).toBe(false);
  });

  it('should reset agentSpeakReplies when disableAgentMode is called', () => {
    service.toggleAgentMode();
    service.toggleAgentSpeakReplies();

    service.disableAgentMode();
    expect(service.agentModeEnabled()).toBe(false);
    expect(service.agentSpeakReplies()).toBe(false);
  });
});
