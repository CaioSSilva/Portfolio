import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  computed,
  effect,
  untracked,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timer } from 'rxjs';
import { Base, ProcessData } from '../../core/models/base';
import { AUDIO_EXTENSIONS, FileItem } from '../../core/models/file';
import { parseTrackMetadata } from '../../core/utils/music';
import { LanguageService } from '../../core/services/language';
import { FileSystem } from '../../core/services/file-system';
import { AudioPlayer } from '../../core/services/audio-player';
import { LyricsService } from '../../core/services/lyrics';
import { ScreenService } from '../../core/services/screen';
import { SpectrumVisualizer } from '../../core/services/spectrum-visualizer';
import { WINDOW_ANIMATION_DURATION_MS } from '../../core/services/window-constants';

const RESIZE_SETTLE_MS = WINDOW_ANIMATION_DURATION_MS + 70;

@Component({
  selector: 'app-musics',
  standalone: true,
  imports: [NgClass],
  templateUrl: './musics.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './musics.scss',
  providers: [SpectrumVisualizer],
})
export class Musics extends Base {
  private readonly fileSystem = inject(FileSystem);
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  private readonly screen = inject(ScreenService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly spectrum = inject(SpectrumVisualizer);
  readonly lang = inject(LanguageService);
  readonly player = inject(AudioPlayer);
  readonly lyrics = inject(LyricsService);

  readonly isSidebarOpen = signal(!this.screen.isMobile());
  readonly showLyrics = signal(false);
  readonly musicLibrary = signal<FileItem[]>([]);
  readonly thumbError = signal(false);

  private readonly isNarrow = signal(false);
  private readonly isLibraryLoaded = signal(false);
  private readonly isSeeking = signal(false);
  private readonly seekPreview = signal(0);

  private readonly trackMetadata = computed(() => parseTrackMetadata(this.player.currentTrack()));
  readonly trackTitle = computed(() => this.trackMetadata().title || '---');
  readonly artistName = computed(
    () => this.trackMetadata().artist || this.lang.t().audioPlayer.appSubtitle,
  );
  readonly trackCover = computed(
    () => this.player.currentTrack()?.thumb || this.trackMetadata().coverUrl,
  );
  readonly displayTime = computed(() =>
    this.isSeeking() ? this.seekPreview() : this.player.currentTime(),
  );

  private readonly spectrumCanvas = viewChild<ElementRef<HTMLCanvasElement>>('spectrum');

  private isUserScrolling = false;
  private scrollResumeTimer = Subscription.EMPTY;
  private resizeSettleTimer = Subscription.EMPTY;

  constructor() {
    super();
    this.initResizeObserver();
    this.destroyRef.onDestroy(() => this.stopOnDestroy());
    effect(() => this.handleDataEffect());
    effect(() => {
      this.player.currentTrack();
      this.thumbError.set(false);
    });
    effect(() => this.handleLyricsScrollEffect());
    effect(() => this.handleSpectrumEffect());
  }

  seekToLine(time: number, lineIndex: number): void {
    if (time < 0) return;
    this.holdAutoScroll();
    this.player.seek(time);
    const lineElement = document.getElementById(`lyric-line-${lineIndex}`);
    lineElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  onLyricsScroll(): void {
    this.holdAutoScroll();
  }

  loadLibrary(): void {
    const files = this.fileSystem.getFilesByExtensions(AUDIO_EXTENSIONS);
    this.musicLibrary.set(files);

    if (files.length > 0) {
      this.player.trackList.set(files);
    }

    this.isLibraryLoaded.set(true);
  }

  handleVolume(event: Event): void {
    const volume =
      (event.target as HTMLInputElement).valueAsNumber ??
      parseFloat((event.target as HTMLInputElement).value);
    this.player.setVolume(volume);
  }

  onSeekStart(event: Event): void {
    this.isSeeking.set(true);
    this.seekPreview.set((event.target as HTMLInputElement).valueAsNumber);
  }

  onSeekMove(event: Event): void {
    this.seekPreview.set((event.target as HTMLInputElement).valueAsNumber);
    this.player.updateSeekDirection(this.seekPreview());
  }

  onSeekEnd(event: Event): void {
    const seekTime = (event.target as HTMLInputElement).valueAsNumber;
    this.isSeeking.set(false);
    this.player.seek(seekTime, true);
  }

  getTrackTitle(track: FileItem): string {
    return parseTrackMetadata(track).title;
  }

  getTrackArtist(track: FileItem): string {
    return parseTrackMetadata(track).artist || this.lang.t().audioPlayer.appSubtitle;
  }

  getTrackCover(track: FileItem): string | undefined {
    return track.thumb || parseTrackMetadata(track).coverUrl;
  }

  formatTime(time: number): string {
    if (isNaN(time) || !isFinite(time)) return '0:00';
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  }

  private handleDataEffect(): void {
    if (!this.fileSystem.isLoaded()) {
      this.fileSystem.ensureLoaded();
      return;
    }
    if (!this.isLibraryLoaded()) {
      this.loadLibrary();
      return;
    }
    const external = this.data();
    if (external) {
      this.playExternalTrack(external);
    }
  }

  private handleSpectrumEffect(): void {
    const canvas = this.spectrumCanvas()?.nativeElement;
    const analyser = this.player.analyser();
    const isPlaying = this.player.isPlaying();
    this.spectrum.stop();
    if (!canvas || !analyser) return;
    if (isPlaying) this.spectrum.start(canvas, analyser);
    else this.spectrum.clear(canvas);
  }

  private handleLyricsScrollEffect(): void {
    const activeLineIndex = this.lyrics.activeLine();
    if (activeLineIndex < 0 || !this.showLyrics() || this.isUserScrolling) return;
    const lineElement = document.getElementById(`lyric-line-${activeLineIndex}`);
    lineElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  private holdAutoScroll(): void {
    this.isUserScrolling = true;
    this.scrollResumeTimer.unsubscribe();
    this.scrollResumeTimer = timer(1500)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.isUserScrolling = false;
      });
  }

  private initResizeObserver(): void {
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => this.handleResize(entries));
    observer.observe(this.hostEl.nativeElement);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  private handleResize(entries: ResizeObserverEntry[]): void {
    const width = entries[0]?.contentRect.width ?? 0;
    this.resizeSettleTimer.unsubscribe();
    this.resizeSettleTimer = timer(RESIZE_SETTLE_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.applyNarrowState(width));
  }

  private applyNarrowState(width: number): void {
    const narrow = width > 0 && width < 680;
    this.isNarrow.set(narrow);
    if (narrow && !this.screen.isMobile()) {
      this.isSidebarOpen.set(false);
    }
  }

  private playExternalTrack(external: ProcessData | string): void {
    const url = (typeof external === 'string' ? external : external.url) ?? '';
    if (!url) return;

    untracked(() => {
      let track = this.musicLibrary().find((item) => item.url === url);
      if (!track) {
        track = {
          id: `ext-${Date.now()}`,
          name: decodeURIComponent(url.split('/').pop() || 'Unknown'),
          type: 'file',
          icon: 'fas fa-music',
          url,
        };
        this.musicLibrary.update((prev) => [...prev, track!]);
      }
      queueMicrotask(() => this.player.play(track!, this.musicLibrary()));
    });
  }

  private stopOnDestroy(): void {
    this.spectrum.stop();
    this.scrollResumeTimer.unsubscribe();
    this.player.stop();
  }
}
