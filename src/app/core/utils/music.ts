import { FileItem } from '../models/file';
import { LrcLine, TrackMetadata } from '../models/music';

export function parseTrackMetadata(track: FileItem | null | undefined): TrackMetadata {
  if (!track) {
    return { title: '---', artist: '', rawName: '---', coverUrl: undefined };
  }

  const rawName = track.name || '';
  const cleanName = rawName.replace(/\.[^.]+$/, '').trim();

  let title = cleanName;
  let artist = '';

  if (cleanName.includes(' - ')) {
    const parts = cleanName.split(' - ').map((s) => s.trim());
    title = parts[0];
    artist = parts[1] || '';
  }

  let coverUrl = track.thumb;
  if (!coverUrl && track.url) {
    const lastSlash = track.url.lastIndexOf('/');
    if (lastSlash !== -1) {
      const dir = track.url.substring(0, lastSlash);
      const fileName = track.url.substring(lastSlash + 1);
      const baseName = fileName.replace(/\.[^.]+$/, '');
      coverUrl = `${dir}/covers/${baseName}.jpg`;
    }
  }

  return {
    title,
    artist,
    rawName,
    coverUrl,
  };
}

export function parseLrc(lrcText: string): LrcLine[] {
  if (!lrcText || typeof lrcText !== 'string') return [];

  const lines = lrcText.split('\n');
  const result: LrcLine[] = [];
  let offsetSeconds = 0;

  for (const line of lines) {
    const offsetMatch = line.match(/^\[offset:\s*([+-]?\d+)\s*\]/i);
    if (offsetMatch) {
      offsetSeconds = parseInt(offsetMatch[1], 10) / 1000;
    }
  }

  const timeTagRegex = /\[(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (/^\[(ti|ar|al|by|offset|length|re|ve):.*\]$/i.test(trimmed)) {
      continue;
    }

    const matches = Array.from(trimmed.matchAll(timeTagRegex));
    if (!matches.length) continue;

    const text = trimmed.replace(timeTagRegex, '').trim();

    for (const match of matches) {
      let seconds = 0;
      if (match[3] !== undefined) {
        const hours = parseInt(match[1], 10);
        const minutes = parseInt(match[2], 10);
        const secs = parseInt(match[3], 10);
        const ms = match[4] ? parseFloat(`0.${match[4]}`) : 0;
        seconds = hours * 3600 + minutes * 60 + secs + ms;
      } else {
        const minutes = parseInt(match[1], 10);
        const secs = parseInt(match[2], 10);
        const ms = match[4] ? parseFloat(`0.${match[4]}`) : 0;
        seconds = minutes * 60 + secs + ms;
      }

      const finalTime = Math.max(0, parseFloat((seconds + offsetSeconds).toFixed(3)));
      result.push({ time: finalTime, text });
    }
  }

  result.sort((a, b) => a.time - b.time);
  return result;
}
