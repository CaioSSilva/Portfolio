import { Injectable, inject } from '@angular/core';
import { AudioPlayer } from './audio-player';
import { FileSystem } from './file-system';
import { ProcessManager } from './process-manager';
import { NotificationService } from './notification';
import { LanguageService } from './language';
import {
  HermesAction,
  MusicPlayTrackPayload,
  MusicSetVolumePayload,
  MusicSeekPayload,
} from '../models/hermes-action';
import { AUDIO_EXTENSIONS, FileItem } from '../models/file';
import { parseTrackMetadata } from '../utils/music';

@Injectable({ providedIn: 'root' })
export class HermesMediaActionsService {
  private readonly audioPlayer = inject(AudioPlayer);
  private readonly fileSystem = inject(FileSystem);
  private readonly processManager = inject(ProcessManager);
  private readonly notifications = inject(NotificationService);
  private readonly lang = inject(LanguageService);

  async execute(action: HermesAction): Promise<void> {
    switch (action.type) {
      case 'music_play_pause':
        await this.toggleOrStartPlayback();
        break;
      case 'music_next':
        await this.nextOrStartPlayback();
        break;
      case 'music_prev':
        await this.prevOrStartPlayback();
        break;
      case 'music_stop':
        this.audioPlayer.stop();
        break;
      case 'music_play_track':
        await this.playTrack(action);
        break;
      case 'music_set_volume':
        this.setVolume(action);
        break;
      case 'music_toggle_mute':
        this.audioPlayer.toggleMute();
        break;
      case 'music_seek':
        this.seek(action);
        break;
      case 'music_get_current':
        this.getCurrentTrack();
        break;
    }
  }

  private setVolume(action: HermesAction): void {
    const payload = action.payload as MusicSetVolumePayload | undefined;
    const raw = payload?.volume as unknown;
    const parsed = typeof raw === 'string' ? Number(raw.replace('%', '').trim()) : Number(raw);
    if (!Number.isFinite(parsed)) throw new Error('Invalid volume');
    const clamped = Math.min(Math.max(parsed, 0), 100);
    this.audioPlayer.setVolume(clamped / 100);
  }

  private seek(action: HermesAction): void {
    const payload = action.payload as MusicSeekPayload | undefined;
    const seconds = this.parseSeekTime(payload?.time as unknown);
    if (seconds === null) throw new Error('Invalid seek time');
    this.audioPlayer.seek(seconds);
  }

  private parseSeekTime(raw: unknown): number | null {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw !== 'string') return null;

    const trimmed = raw.trim();
    if (/^\d+:\d{1,2}$/.test(trimmed)) {
      const [minutes, seconds] = trimmed.split(':').map(Number);
      return minutes * 60 + seconds;
    }

    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : null;
  }

  private getCurrentTrack(): void {
    const track = this.audioPlayer.currentTrack();
    const isPt = this.lang.currentLang() === 'pt';
    if (!track) {
      this.notifications.show({
        title: this.lang.t().audioPlayer.title,
        message: isPt ? 'Nenhuma música tocando no momento.' : 'No track is currently playing.',
        icon: 'fas fa-music',
      });
      return;
    }
    const label = isPt ? 'Tocando agora' : 'Now playing';
    this.notifications.show({
      title: label,
      message: track.name,
      icon: 'fas fa-music',
    });
  }

  private async getAllAudioTracks(): Promise<FileItem[]> {
    await this.fileSystem.ensureLoaded();
    return this.fileSystem
      .allFiles()
      .filter(
        (fileItem) =>
          !!fileItem.url &&
          AUDIO_EXTENSIONS.includes(this.fileSystem.getFileExtension(fileItem.name)),
      );
  }

  private normalizeText(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  private async playTrack(action: HermesAction): Promise<void> {
    const payload = action.payload as MusicPlayTrackPayload | undefined;
    const query = payload?.query?.trim();
    const tracks = await this.getAllAudioTracks();

    if (tracks.length === 0) throw new Error('No audio tracks available');

    if (!query) {
      await this.audioPlayer.play(tracks[0], tracks);
      return;
    }

    const normalizedQuery = this.normalizeText(query);
    const directResults = this.fileSystem.searchFiles(query);
    const track =
      directResults.find((fileItem) =>
        AUDIO_EXTENSIONS.includes(this.fileSystem.getFileExtension(fileItem.name)),
      ) ??
      tracks.find((fileItem) => {
        const normalizedName = this.normalizeText(fileItem.name);
        const metadata = parseTrackMetadata(fileItem);
        return (
          normalizedName.includes(normalizedQuery) ||
          this.normalizeText(metadata.title).includes(normalizedQuery) ||
          this.normalizeText(metadata.artist).includes(normalizedQuery)
        );
      });

    if (!track) throw new Error(`No track found for: ${query}`);
    this.processManager.openFile(track);
  }

  private async toggleOrStartPlayback(): Promise<void> {
    if (this.audioPlayer.currentTrack()) {
      this.audioPlayer.togglePlay();
      return;
    }

    const tracks = await this.getAllAudioTracks();
    if (tracks.length === 0) throw new Error('No audio tracks available');
    await this.audioPlayer.play(tracks[0], tracks);
  }

  private async nextOrStartPlayback(): Promise<void> {
    if (!this.audioPlayer.currentTrack()) {
      await this.toggleOrStartPlayback();
      return;
    }
    this.audioPlayer.nextTrack();
  }

  private async prevOrStartPlayback(): Promise<void> {
    if (!this.audioPlayer.currentTrack()) {
      await this.toggleOrStartPlayback();
      return;
    }
    this.audioPlayer.prevTrack();
  }
}
