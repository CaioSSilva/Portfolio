import { Injectable, signal, computed, effect, inject, untracked } from '@angular/core';
import { FileItem } from '../models/file';
import { LrcLine, LrclibResponse } from '../models/music';
import { parseLrc } from '../utils/music';
import { AudioPlayer } from './audio-player';

const LRCLIB_SEARCH = 'https://lrclib.net/api/search';

@Injectable({ providedIn: 'root' })
export class LyricsService {
  private readonly player = inject(AudioPlayer);

  readonly lines = signal<LrcLine[]>([]);
  readonly isLoading = signal(false);
  readonly hasLyrics = signal(false);
  readonly isPlainOnly = signal(false);

  readonly activeLine = computed(() => {
    const lines = this.lines();
    if (!lines.length) return -1;
    const currentTime = this.player.currentTime();
    let low = 0;
    let high = lines.length - 1;
    let activeIndex = -1;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      if (lines[mid].time <= currentTime) {
        activeIndex = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return activeIndex;
  });

  private abortController: AbortController | null = null;
  private lastFetchedUrl: string | undefined = undefined;

  constructor() {
    effect(() => {
      const track = this.player.currentTrack();
      const duration = this.player.duration();
      untracked(() => {
        if (!track) {
          this.cancelPendingFetch();
          this.reset();
          return;
        }
        if (track.url !== this.lastFetchedUrl && duration > 0 && isFinite(duration)) {
          this.fetchForTrack(track, duration);
        }
      });
    });
  }

  private cancelPendingFetch(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  private reset(): void {
    this.lines.set([]);
    this.hasLyrics.set(false);
    this.isPlainOnly.set(false);
    this.lastFetchedUrl = undefined;
  }

  private async fetchForTrack(track: FileItem, duration: number): Promise<void> {
    this.cancelPendingFetch();
    this.lastFetchedUrl = track.url;
    const controller = new AbortController();
    this.abortController = controller;
    this.resetLyrics();
    try {
      const data = await this.fetchWithFallback(track.name, duration, controller.signal);
      if (!controller.signal.aborted) this.applyLyricsData(data);
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return;
    } finally {
      this.isLoading.set(false);
      if (!controller.signal.aborted) this.abortController = null;
    }
  }

  private resetLyrics(): void {
    this.lines.set([]);
    this.hasLyrics.set(false);
    this.isPlainOnly.set(false);
    this.isLoading.set(true);
  }

  private applyLyricsData(data: LrclibResponse | null): void {
    if (data?.syncedLyrics && data.syncedLyrics.trim().length > 0) {
      const parsed = parseLrc(data.syncedLyrics);
      if (parsed.length > 0) {
        this.lines.set(parsed);
        this.isPlainOnly.set(false);
        this.hasLyrics.set(true);
        return;
      }
    }

    if (data?.plainLyrics && data.plainLyrics.trim().length > 0) {
      this.lines.set(
        data.plainLyrics
          .split('\n')
          .map((text: string) => ({ time: -1, text: text.trim() }))
          .filter((line: LrcLine) => line.text.length > 0),
      );
      this.isPlainOnly.set(true);
      this.hasLyrics.set(true);
    }
  }

  private async fetchWithFallback(
    name: string,
    duration?: number,
    signal?: AbortSignal,
  ): Promise<LrclibResponse | null> {
    const clean = name.replace(/\.[^.]+$/, '').trim();
    const hasSeparator = clean.includes(' - ');

    const searchLrc = async (paramsObj: Record<string, string>): Promise<LrclibResponse[]> => {
      const params = new URLSearchParams(paramsObj);
      const response = await fetch(`${LRCLIB_SEARCH}?${params}`, { signal });
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data) ? data : data ? [data] : [];
    };

    const candidates: LrclibResponse[] = [];

    if (hasSeparator) {
      const [part1, part2] = clean.split(' - ').map((s) => s.trim());
      if (part1 && part2) {
        try {
          const direct = await searchLrc({ track_name: part1, artist_name: part2 });
          if (direct.length > 0) candidates.push(...direct);
        } catch {}

        if (!candidates.some((c) => c.syncedLyrics)) {
          try {
            const swapped = await searchLrc({ track_name: part2, artist_name: part1 });
            if (swapped.length > 0) candidates.push(...swapped);
          } catch {}
        }
      }
    }

    if (!candidates.some((c) => c.syncedLyrics)) {
      const query = clean.replace(' - ', ' ');
      const searchParams: Record<string, string> = { q: query };
      if (duration && isFinite(duration) && duration > 0) {
        searchParams['duration'] = Math.round(duration).toString();
      }
      try {
        const queryResults = await searchLrc(searchParams);
        if (queryResults.length > 0) candidates.push(...queryResults);
      } catch {}

      if (!candidates.some((c) => c.syncedLyrics) && searchParams['duration']) {
        try {
          const fallbackResults = await searchLrc({ q: query });
          if (fallbackResults.length > 0) candidates.push(...fallbackResults);
        } catch {}
      }
    }

    if (!candidates.length) return null;
    return this.selectBestCandidate(candidates, duration);
  }

  private selectBestCandidate(
    results: LrclibResponse[],
    targetDuration?: number,
  ): LrclibResponse | null {
    if (!results || !results.length) return null;

    const withSynced = results.filter(
      (r) => typeof r.syncedLyrics === 'string' && r.syncedLyrics.trim().length > 0,
    );

    if (withSynced.length > 0) {
      if (targetDuration && isFinite(targetDuration) && targetDuration > 0) {
        return withSynced.reduce((best, curr) => {
          if (!best.duration) return curr;
          if (!curr.duration) return best;
          const bestDiff = Math.abs(best.duration - targetDuration);
          const currDiff = Math.abs(curr.duration - targetDuration);
          return currDiff < bestDiff ? curr : best;
        }, withSynced[0]);
      }
      return withSynced[0];
    }

    const withPlain = results.filter(
      (r) => typeof r.plainLyrics === 'string' && r.plainLyrics.trim().length > 0,
    );

    if (withPlain.length > 0) {
      if (targetDuration && isFinite(targetDuration) && targetDuration > 0) {
        return withPlain.reduce((best, curr) => {
          if (!best.duration) return curr;
          if (!curr.duration) return best;
          const bestDiff = Math.abs(best.duration - targetDuration);
          const currDiff = Math.abs(curr.duration - targetDuration);
          return currDiff < bestDiff ? curr : best;
        }, withPlain[0]);
      }
      return withPlain[0];
    }

    return null;
  }
}
