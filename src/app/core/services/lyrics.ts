import { Injectable, signal, computed, effect, inject, untracked } from '@angular/core';
import { FileItem } from '../models/file';
import { LrcLine, LrclibResponse } from '../models/music';
import { parseLrc } from '../utils/music';
import { AudioPlayer } from './audio-player';

const LRCLIB_SEARCH = 'https://lrclib.net/api/search';
const TRACK_SEPARATOR = ' - ';

function hasText(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasSyncedCandidate(candidates: LrclibResponse[]): boolean {
  return candidates.some((candidate) => Boolean(candidate.syncedLyrics));
}

function pickClosestDuration(entries: LrclibResponse[], targetDuration?: number): LrclibResponse {
  if (!targetDuration || !isFinite(targetDuration) || targetDuration <= 0) return entries[0];
  return entries.reduce((best, current) => {
    if (!best.duration) return current;
    if (!current.duration) return best;
    const bestDiff = Math.abs(best.duration - targetDuration);
    const currentDiff = Math.abs(current.duration - targetDuration);
    return currentDiff < bestDiff ? current : best;
  }, entries[0]);
}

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
    if (this.applySyncedLyrics(data?.syncedLyrics)) return;
    this.applyPlainLyrics(data?.plainLyrics);
  }

  private applySyncedLyrics(synced: string | null | undefined): boolean {
    if (!hasText(synced)) return false;
    const parsed = parseLrc(synced);
    if (parsed.length === 0) return false;
    this.lines.set(parsed);
    this.isPlainOnly.set(false);
    this.hasLyrics.set(true);
    return true;
  }

  private applyPlainLyrics(plain: string | null | undefined): void {
    if (!hasText(plain)) return;
    this.lines.set(
      plain
        .split('\n')
        .map((text) => ({ time: -1, text: text.trim() }))
        .filter((line) => line.text.length > 0),
    );
    this.isPlainOnly.set(true);
    this.hasLyrics.set(true);
  }

  private async fetchWithFallback(
    name: string,
    duration?: number,
    signal?: AbortSignal,
  ): Promise<LrclibResponse | null> {
    const clean = name.replace(/\.[^.]+$/, '').trim();
    const candidates: LrclibResponse[] = [];

    await this.collectByTrackAndArtist(clean, candidates, signal);
    if (!hasSyncedCandidate(candidates)) {
      await this.collectByQuery(clean, duration, candidates, signal);
    }

    if (!candidates.length) return null;
    return this.selectBestCandidate(candidates, duration);
  }

  private async collectByTrackAndArtist(
    clean: string,
    candidates: LrclibResponse[],
    signal?: AbortSignal,
  ): Promise<void> {
    if (!clean.includes(TRACK_SEPARATOR)) return;
    const [first, second] = clean.split(TRACK_SEPARATOR).map((part) => part.trim());
    if (!first || !second) return;

    candidates.push(...(await this.searchLrc({ track_name: first, artist_name: second }, signal)));
    if (hasSyncedCandidate(candidates)) return;
    candidates.push(...(await this.searchLrc({ track_name: second, artist_name: first }, signal)));
  }

  private async collectByQuery(
    clean: string,
    duration: number | undefined,
    candidates: LrclibResponse[],
    signal?: AbortSignal,
  ): Promise<void> {
    const query = clean.replace(TRACK_SEPARATOR, ' ');
    const params: Record<string, string> = { q: query };
    const hasDuration = Boolean(duration && isFinite(duration) && duration > 0);
    if (hasDuration) params['duration'] = Math.round(duration as number).toString();

    candidates.push(...(await this.searchLrc(params, signal)));
    if (hasDuration && !hasSyncedCandidate(candidates)) {
      candidates.push(...(await this.searchLrc({ q: query }, signal)));
    }
  }

  private async searchLrc(
    params: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<LrclibResponse[]> {
    try {
      const response = await fetch(`${LRCLIB_SEARCH}?${new URLSearchParams(params)}`, { signal });
      if (!response.ok) return [];
      const data: LrclibResponse | LrclibResponse[] | null = await response.json();
      if (Array.isArray(data)) return data;
      return data ? [data] : [];
    } catch {
      return [];
    }
  }

  private selectBestCandidate(
    results: LrclibResponse[],
    targetDuration?: number,
  ): LrclibResponse | null {
    const withSynced = results.filter((entry) => hasText(entry.syncedLyrics));
    if (withSynced.length > 0) return pickClosestDuration(withSynced, targetDuration);

    const withPlain = results.filter((entry) => hasText(entry.plainLyrics));
    if (withPlain.length > 0) return pickClosestDuration(withPlain, targetDuration);

    return null;
  }
}
