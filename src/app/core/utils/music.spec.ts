import { parseTrackMetadata, parseLrc } from './music';
import { FileItem } from '../models/file';

describe('music utils', () => {
  describe('parseTrackMetadata', () => {
    it('returns default metadata for null or undefined track', () => {
      expect(parseTrackMetadata(null)).toEqual({
        title: '---',
        artist: '',
        rawName: '---',
        coverUrl: undefined,
      });
      expect(parseTrackMetadata(undefined)).toEqual({
        title: '---',
        artist: '',
        rawName: '---',
        coverUrl: undefined,
      });
    });

    it('parses title and artist when separated by " - "', () => {
      const track: FileItem = {
        id: '1',
        name: 'Ready or Not - Bridgit Mendler.mp3',
        type: 'file',
        icon: 'fas fa-music',
        url: '/data/root/home/musics/Ready or Not - Bridgit Mendler.mp3',
      };
      const result = parseTrackMetadata(track);
      expect(result.title).toBe('Ready or Not');
      expect(result.artist).toBe('Bridgit Mendler');
      expect(result.rawName).toBe('Ready or Not - Bridgit Mendler.mp3');
      expect(result.coverUrl).toBe(
        '/data/root/home/musics/covers/Ready or Not - Bridgit Mendler.jpg',
      );
    });

    it('uses track thumb when explicitly provided', () => {
      const track: FileItem = {
        id: '2',
        name: 'Track.mp3',
        type: 'file',
        icon: 'fas fa-music',
        thumb: '/custom/thumb.png',
      };
      const result = parseTrackMetadata(track);
      expect(result.title).toBe('Track');
      expect(result.artist).toBe('');
      expect(result.coverUrl).toBe('/custom/thumb.png');
    });

    it('handles filenames without separator', () => {
      const track: FileItem = {
        id: '3',
        name: 'SoloTrack.wav',
        type: 'file',
        icon: 'fas fa-music',
        url: '/music/SoloTrack.wav',
      };
      const result = parseTrackMetadata(track);
      expect(result.title).toBe('SoloTrack');
      expect(result.artist).toBe('');
      expect(result.coverUrl).toBe('/music/covers/SoloTrack.jpg');
    });
  });

  describe('parseLrc', () => {
    it('returns empty array for invalid or empty input', () => {
      expect(parseLrc('')).toEqual([]);
      expect(parseLrc(null as unknown as string)).toEqual([]);
    });

    it('parses standard timestamped lines and sorts by time', () => {
      const lrc = '[00:03.00] Second line\n[00:01.00] First line';
      const result = parseLrc(lrc);
      expect(result).toEqual([
        { time: 1, text: 'First line' },
        { time: 3, text: 'Second line' },
      ]);
    });

    it('handles multiple timestamps per line', () => {
      const lrc = '[00:01.50][00:05.50] Repeated chorus';
      const result = parseLrc(lrc);
      expect(result).toEqual([
        { time: 1.5, text: 'Repeated chorus' },
        { time: 5.5, text: 'Repeated chorus' },
      ]);
    });

    it('applies offset tag correctly', () => {
      const lrc = '[offset:500]\n[00:01.00] Offset text';
      const result = parseLrc(lrc);
      expect(result).toEqual([{ time: 1.5, text: 'Offset text' }]);
    });

    it('ignores metadata tags like [ar:...], [ti:...]', () => {
      const lrc = '[ar:Artist]\n[ti:Title]\n[00:02.00] Song starts';
      const result = parseLrc(lrc);
      expect(result).toEqual([{ time: 2, text: 'Song starts' }]);
    });

    it('handles hh:mm:ss format', () => {
      const lrc = '[01:02:03.50] Long audio text';
      const result = parseLrc(lrc);
      expect(result).toEqual([{ time: 3723.5, text: 'Long audio text' }]);
    });
  });
});
