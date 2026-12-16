import { TestBed } from '@angular/core/testing';
import { HermesMediaActionsService } from './hermes-media-actions';
import { AudioPlayer } from './audio-player';
import { FileSystem } from './file-system';
import { ProcessManager } from './process-manager';
import { NotificationService } from './notification';
import { LanguageService } from './language';
import { FileItem } from '../models/file';
import { signal } from '@angular/core';

describe('HermesMediaActionsService', () => {
  let service: HermesMediaActionsService;
  let audioPlayerSpy: {
    play: ReturnType<typeof vi.fn>;
    togglePlay: ReturnType<typeof vi.fn>;
    nextTrack: ReturnType<typeof vi.fn>;
    prevTrack: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    setVolume: ReturnType<typeof vi.fn>;
    toggleMute: ReturnType<typeof vi.fn>;
    seek: ReturnType<typeof vi.fn>;
    currentTrack: ReturnType<typeof signal<FileItem | null>>;
  };
  let fileSystemSpy: {
    ensureLoaded: ReturnType<typeof vi.fn>;
    allFiles: ReturnType<typeof vi.fn>;
    searchFiles: ReturnType<typeof vi.fn>;
    getFileExtension: ReturnType<typeof vi.fn>;
  };
  let processManagerSpy: { openFile: ReturnType<typeof vi.fn> };
  let notificationSpy: { show: ReturnType<typeof vi.fn> };
  let languageSpy: { currentLang: ReturnType<typeof vi.fn>; t: ReturnType<typeof vi.fn> };

  const mockTrack: FileItem = {
    id: 'song1',
    name: 'bohemian.mp3',
    type: 'file',
    icon: 'fas fa-music',
    url: '/data/music/bohemian.mp3',
  };

  beforeEach(() => {
    audioPlayerSpy = {
      play: vi.fn().mockResolvedValue(undefined),
      togglePlay: vi.fn(),
      nextTrack: vi.fn(),
      prevTrack: vi.fn(),
      stop: vi.fn(),
      setVolume: vi.fn(),
      toggleMute: vi.fn(),
      seek: vi.fn(),
      currentTrack: signal<FileItem | null>(null),
    };
    fileSystemSpy = {
      ensureLoaded: vi.fn().mockResolvedValue(undefined),
      allFiles: vi.fn().mockReturnValue([mockTrack]),
      searchFiles: vi.fn().mockReturnValue([mockTrack]),
      getFileExtension: vi.fn().mockReturnValue('mp3'),
    };
    processManagerSpy = { openFile: vi.fn() };
    notificationSpy = { show: vi.fn() };
    languageSpy = {
      currentLang: vi.fn().mockReturnValue('en'),
      t: vi.fn().mockReturnValue({ audioPlayer: { title: 'Music' } }),
    };

    TestBed.configureTestingModule({
      providers: [
        HermesMediaActionsService,
        { provide: AudioPlayer, useValue: audioPlayerSpy },
        { provide: FileSystem, useValue: fileSystemSpy },
        { provide: ProcessManager, useValue: processManagerSpy },
        { provide: NotificationService, useValue: notificationSpy },
        { provide: LanguageService, useValue: languageSpy },
      ],
    });

    service = TestBed.inject(HermesMediaActionsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('music_play_pause calls togglePlay when a track is loaded', async () => {
    audioPlayerSpy.currentTrack.set(mockTrack);
    await service.execute({ type: 'music_play_pause' });
    expect(audioPlayerSpy.togglePlay).toHaveBeenCalled();
  });

  it('music_play_pause starts first available track when no track is loaded', async () => {
    await service.execute({ type: 'music_play_pause' });
    expect(audioPlayerSpy.play).toHaveBeenCalledWith(mockTrack, [mockTrack]);
  });

  it('music_next calls nextTrack when a track is loaded', async () => {
    audioPlayerSpy.currentTrack.set(mockTrack);
    await service.execute({ type: 'music_next' });
    expect(audioPlayerSpy.nextTrack).toHaveBeenCalled();
  });

  it('music_next starts playback when no track is loaded', async () => {
    await service.execute({ type: 'music_next' });
    expect(audioPlayerSpy.play).toHaveBeenCalledWith(mockTrack, [mockTrack]);
  });

  it('music_prev calls prevTrack when a track is loaded', async () => {
    audioPlayerSpy.currentTrack.set(mockTrack);
    await service.execute({ type: 'music_prev' });
    expect(audioPlayerSpy.prevTrack).toHaveBeenCalled();
  });

  it('music_stop calls stop', async () => {
    await service.execute({ type: 'music_stop' });
    expect(audioPlayerSpy.stop).toHaveBeenCalled();
  });

  it('music_set_volume sets volume between 0 and 1', async () => {
    await service.execute({ type: 'music_set_volume', payload: { volume: 50 } });
    expect(audioPlayerSpy.setVolume).toHaveBeenCalledWith(0.5);
  });

  it('music_set_volume accepts percentage strings', async () => {
    await service.execute({ type: 'music_set_volume', payload: { volume: '75%' as never } });
    expect(audioPlayerSpy.setVolume).toHaveBeenCalledWith(0.75);
  });

  it('music_set_volume rejects when volume is not a number', async () => {
    await expect(service.execute({ type: 'music_set_volume', payload: {} })).rejects.toThrow(
      'Invalid volume',
    );
  });

  it('music_toggle_mute calls toggleMute', async () => {
    await service.execute({ type: 'music_toggle_mute' });
    expect(audioPlayerSpy.toggleMute).toHaveBeenCalled();
  });

  it('music_seek calls seek with specified time', async () => {
    await service.execute({ type: 'music_seek', payload: { time: 45 } });
    expect(audioPlayerSpy.seek).toHaveBeenCalledWith(45);
  });

  it('music_seek parses mm:ss strings', async () => {
    await service.execute({ type: 'music_seek', payload: { time: '1:30' as never } });
    expect(audioPlayerSpy.seek).toHaveBeenCalledWith(90);
  });

  it('music_seek rejects when time is not a number', async () => {
    await expect(service.execute({ type: 'music_seek', payload: {} })).rejects.toThrow(
      'Invalid seek time',
    );
  });

  it('music_play_track searches and opens the track', async () => {
    await service.execute({ type: 'music_play_track', payload: { query: 'bohemian' } });
    expect(processManagerSpy.openFile).toHaveBeenCalledWith(mockTrack);
  });

  describe('music_play_track metadata fallback', () => {
    const auroraTrack: FileItem = {
      id: 'song2',
      name: 'Cure For Me - AURORA.mp3',
      type: 'file',
      icon: 'fas fa-music',
      url: '/data/music/Cure For Me - AURORA.mp3',
    };

    beforeEach(() => {
      fileSystemSpy.searchFiles.mockReturnValue([]);
      fileSystemSpy.allFiles.mockReturnValue([mockTrack, auroraTrack]);
    });

    it('matches by artist when direct search finds nothing', async () => {
      await service.execute({ type: 'music_play_track', payload: { query: 'aurora' } });
      expect(processManagerSpy.openFile).toHaveBeenCalledWith(auroraTrack);
    });

    it('matches by title when direct search finds nothing', async () => {
      await service.execute({ type: 'music_play_track', payload: { query: 'cure for' } });
      expect(processManagerSpy.openFile).toHaveBeenCalledWith(auroraTrack);
    });

    it('rejects when no track matches name, title or artist', async () => {
      await expect(
        service.execute({ type: 'music_play_track', payload: { query: 'nonexistent' } }),
      ).rejects.toThrow('No track found for: nonexistent');
    });
  });

  it('music_play_track plays first track when query is omitted', async () => {
    await service.execute({ type: 'music_play_track', payload: {} });
    expect(audioPlayerSpy.play).toHaveBeenCalledWith(mockTrack, [mockTrack]);
  });

  it('music_play_track rejects when no tracks exist', async () => {
    fileSystemSpy.allFiles.mockReturnValue([]);
    await expect(service.execute({ type: 'music_play_track', payload: {} })).rejects.toThrow(
      'No audio tracks available',
    );
  });

  describe('music_get_current', () => {
    it('shows a notification with the current track name when playing', async () => {
      audioPlayerSpy.currentTrack.set(mockTrack);
      await service.execute({ type: 'music_get_current' });
      expect(notificationSpy.show).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'bohemian.mp3' }),
      );
    });

    it('shows a notification with no-track message when nothing is playing', async () => {
      audioPlayerSpy.currentTrack.set(null);
      await service.execute({ type: 'music_get_current' });
      expect(notificationSpy.show).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'No track is currently playing.' }),
      );
    });

    it('uses Portuguese message when lang is pt', async () => {
      languageSpy.currentLang.mockReturnValue('pt');
      audioPlayerSpy.currentTrack.set(null);
      await service.execute({ type: 'music_get_current' });
      expect(notificationSpy.show).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Nenhuma música tocando no momento.' }),
      );
    });
  });
});
