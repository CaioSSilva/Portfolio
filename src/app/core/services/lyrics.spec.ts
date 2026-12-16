import { TestBed } from '@angular/core/testing';
import { LyricsService } from './lyrics';
import { AudioPlayer } from './audio-player';
import { FileItem } from '../models/file';
import { LrclibResponse } from '../models/music';

const mockTrack = (url: string, name = 'Song - Artist.mp3'): FileItem => ({
  id: '1',
  name,
  type: 'file',
  icon: 'fas fa-music',
  url,
});

const SYNCED = '[00:01.00] Hello\n[00:03.00] World';
const PLAIN = 'Hello\nWorld\n\nFoo';

const setupFetch = (body: LrclibResponse[] | null, ok = true) => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok,
    json: () => Promise.resolve(body),
  } as Response);
};

const flush = async () => {
  TestBed.flushEffects();
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(0);
};

describe('LyricsService', () => {
  let service: LyricsService;
  let player: AudioPlayer;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    player = TestBed.inject(AudioPlayer);
    service = TestBed.inject(LyricsService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should start with empty/false defaults', () => {
    expect(service.lines()).toEqual([]);
    expect(service.hasLyrics()).toBe(false);
    expect(service.isLoading()).toBe(false);
    expect(service.isPlainOnly()).toBe(false);
    expect(service.activeLine()).toBe(-1);
  });

  it('should parse synced lyrics and set hasLyrics=true', async () => {
    setupFetch([{ syncedLyrics: SYNCED, plainLyrics: PLAIN }]);
    TestBed.runInInjectionContext(() => {
      player.currentTrack.set(mockTrack('/song.mp3'));
      player.duration.set(200);
    });
    await flush();

    expect(service.hasLyrics()).toBe(true);
    expect(service.isPlainOnly()).toBe(false);
    expect(service.lines().length).toBe(2);
    expect(service.lines()[0]).toEqual({ time: 1, text: 'Hello' });
    expect(service.lines()[1]).toEqual({ time: 3, text: 'World' });
  });

  it('should fall back to plain lyrics when syncedLyrics is empty string', async () => {
    setupFetch([{ syncedLyrics: '', plainLyrics: PLAIN }]);
    player.currentTrack.set(mockTrack('/song2.mp3'));
    player.duration.set(200);
    await flush();

    expect(service.hasLyrics()).toBe(true);
    expect(service.isPlainOnly()).toBe(true);
    expect(service.lines().every((l) => l.time === -1)).toBe(true);
  });

  it('should fall back to plain lyrics when syncedLyrics is null', async () => {
    setupFetch([{ syncedLyrics: null, plainLyrics: PLAIN }]);
    player.currentTrack.set(mockTrack('/song3.mp3'));
    player.duration.set(200);
    await flush();

    expect(service.isPlainOnly()).toBe(true);
    expect(service.hasLyrics()).toBe(true);
  });

  it('should set hasLyrics=false when API returns empty array', async () => {
    setupFetch([]);
    player.currentTrack.set(mockTrack('/song4.mp3'));
    player.duration.set(200);
    await flush();

    expect(service.hasLyrics()).toBe(false);
  });

  it('should set hasLyrics=false when API response is not ok', async () => {
    setupFetch(null, false);
    player.currentTrack.set(mockTrack('/song5.mp3'));
    player.duration.set(200);
    await flush();

    expect(service.hasLyrics()).toBe(false);
  });

  it('should not fetch when duration is 0', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    player.currentTrack.set(mockTrack('/song6.mp3'));
    player.duration.set(0);
    TestBed.flushEffects();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should not re-fetch when same track url is already fetched', async () => {
    setupFetch([{ syncedLyrics: SYNCED, plainLyrics: PLAIN }]);
    const track = mockTrack('/unique-no-refetch.mp3');
    player.currentTrack.set(track);
    player.duration.set(200);
    await flush();

    vi.restoreAllMocks();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    } as Response);

    player.duration.set(201);
    TestBed.flushEffects();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should reset on track set to null', async () => {
    setupFetch([{ syncedLyrics: SYNCED, plainLyrics: PLAIN }]);
    player.currentTrack.set(mockTrack('/song8.mp3'));
    player.duration.set(200);
    await flush();

    player.currentTrack.set(null);
    TestBed.flushEffects();

    expect(service.hasLyrics()).toBe(false);
    expect(service.lines()).toEqual([]);
  });

  it('activeLine should return -1 when no lines', () => {
    expect(service.activeLine()).toBe(-1);
  });

  it('activeLine should return correct index via binary search', async () => {
    setupFetch([{ syncedLyrics: SYNCED, plainLyrics: PLAIN }]);
    player.currentTrack.set(mockTrack('/song9.mp3'));
    player.duration.set(200);
    await flush();

    player.currentTime.set(0.5);
    expect(service.activeLine()).toBe(-1);

    player.currentTime.set(2);
    expect(service.activeLine()).toBe(0);

    player.currentTime.set(4);
    expect(service.activeLine()).toBe(1);
  });

  describe('search strategy', () => {
    const searchedUrls: string[] = [];

    const mockByUrl = (resolver: (url: URL) => LrclibResponse[]): void => {
      searchedUrls.length = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation((input: RequestInfo | URL) => {
        const url = new URL(String(input));
        searchedUrls.push(url.search);
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(resolver(url)),
        } as Response);
      });
    };

    it('searches by track and artist first', async () => {
      mockByUrl(() => [{ syncedLyrics: SYNCED }]);
      player.currentTrack.set(mockTrack('/search1.mp3', 'Cure For Me - AURORA.mp3'));
      player.duration.set(200);
      await flush();

      expect(searchedUrls).toHaveLength(1);
      expect(searchedUrls[0]).toContain('track_name=Cure+For+Me');
      expect(searchedUrls[0]).toContain('artist_name=AURORA');
    });

    it('retries with swapped track and artist when no synced lyrics are found', async () => {
      mockByUrl((url) =>
        url.searchParams.get('track_name') === 'AURORA' ? [{ syncedLyrics: SYNCED }] : [],
      );
      player.currentTrack.set(mockTrack('/search2.mp3', 'AURORA - Cure For Me.mp3'));
      player.duration.set(200);
      await flush();

      expect(service.hasLyrics()).toBe(true);
      expect(service.isPlainOnly()).toBe(false);
    });

    it('falls back to free text query with duration, then without duration', async () => {
      mockByUrl(() => []);
      player.currentTrack.set(mockTrack('/search3.mp3', 'Cure For Me - AURORA.mp3'));
      player.duration.set(200);
      await flush();

      expect(searchedUrls).toHaveLength(4);
      expect(searchedUrls[2]).toContain('q=Cure+For+Me+AURORA');
      expect(searchedUrls[2]).toContain('duration=200');
      expect(searchedUrls[3]).not.toContain('duration=');
    });

    it('uses only the free text query when the name has no separator', async () => {
      mockByUrl(() => []);
      player.currentTrack.set(mockTrack('/search4.mp3', 'SoloTrack.mp3'));
      player.duration.set(200);
      await flush();

      expect(searchedUrls).toHaveLength(2);
      expect(searchedUrls[0]).toContain('q=SoloTrack');
    });

    it('picks the synced candidate with the closest duration', async () => {
      mockByUrl(() => [
        { syncedLyrics: '[00:01.00] Short', duration: 100 },
        { syncedLyrics: '[00:01.00] Closest', duration: 198 },
        { syncedLyrics: '[00:01.00] Far', duration: 400 },
      ]);
      player.currentTrack.set(mockTrack('/search5.mp3'));
      player.duration.set(200);
      await flush();

      expect(service.lines()[0].text).toBe('Closest');
    });

    it('prefers synced over plain candidates', async () => {
      mockByUrl(() => [{ plainLyrics: PLAIN, duration: 200 }, { syncedLyrics: SYNCED }]);
      player.currentTrack.set(mockTrack('/search6.mp3'));
      player.duration.set(200);
      await flush();

      expect(service.isPlainOnly()).toBe(false);
      expect(service.lines()).toHaveLength(2);
    });

    it('treats a request failure as an empty result', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'));
      player.currentTrack.set(mockTrack('/search7.mp3'));
      player.duration.set(200);
      await flush();

      expect(service.hasLyrics()).toBe(false);
      expect(service.isLoading()).toBe(false);
    });

    it('accepts a single object response from the API', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ syncedLyrics: SYNCED }),
      } as Response);
      player.currentTrack.set(mockTrack('/search8.mp3'));
      player.duration.set(200);
      await flush();

      expect(service.hasLyrics()).toBe(true);
    });
  });

  it('should filter empty lines from plain lyrics', async () => {
    setupFetch([{ syncedLyrics: null, plainLyrics: 'Line 1\n\nLine 2\n' }]);
    player.currentTrack.set(mockTrack('/song10.mp3'));
    player.duration.set(200);
    await flush();

    expect(service.lines().length).toBe(2);
    expect(service.lines().every((l) => l.text.length > 0)).toBe(true);
  });
});
