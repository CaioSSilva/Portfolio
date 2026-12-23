import { FileItem } from './file';

export type DiscSpinState = 'playing' | 'seeking-forward' | 'seeking-backward' | 'paused';

export type RepeatMode = 'off' | 'all' | 'one';

export interface LrcLine {
  time: number;
  text: string;
}

export interface LrclibResponse {
  id?: number;
  name?: string;
  trackName?: string | null;
  artistName?: string | null;
  albumName?: string | null;
  duration?: number | null;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

export interface MusicPlayerState {
  currentTrack: FileItem | null;
  isPlaying: boolean;
  isLoading: boolean;
  hasError: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  discSpinState: DiscSpinState;
}

export interface TrackMetadata {
  title: string;
  artist: string;
  rawName: string;
  coverUrl?: string;
}
