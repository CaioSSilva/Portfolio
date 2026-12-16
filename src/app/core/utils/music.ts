import { FileItem } from '../models/file';
import { LrcLine, TrackMetadata } from '../models/music';

const TRACK_SEPARATOR = ' - ';
const OFFSET_PATTERN = /^\[offset:\s*([+-]?\d+)\s*\]/i;
const METADATA_TAG_PATTERN = /^\[(ti|ar|al|by|offset|length|re|ve):.*\]$/i;
const TIME_TAG_PATTERN = /\[(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,3}))?\]/g;

function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '');
}

function deriveCoverUrl(track: FileItem): string | undefined {
  if (track.thumb) return track.thumb;
  if (!track.url) return undefined;
  const lastSlash = track.url.lastIndexOf('/');
  if (lastSlash === -1) return undefined;
  const directory = track.url.substring(0, lastSlash);
  const baseName = stripExtension(track.url.substring(lastSlash + 1));
  return `${directory}/covers/${baseName}.jpg`;
}

export function parseTrackMetadata(track: FileItem | null | undefined): TrackMetadata {
  if (!track) {
    return { title: '---', artist: '', rawName: '---', coverUrl: undefined };
  }

  const rawName = track.name || '';
  const cleanName = stripExtension(rawName).trim();
  const [title, artist = ''] = cleanName.includes(TRACK_SEPARATOR)
    ? cleanName.split(TRACK_SEPARATOR).map((part) => part.trim())
    : [cleanName];

  return { title, artist, rawName, coverUrl: deriveCoverUrl(track) };
}

function parseOffsetSeconds(lines: string[]): number {
  let offsetSeconds = 0;
  for (const line of lines) {
    const offsetMatch = line.match(OFFSET_PATTERN);
    if (offsetMatch) offsetSeconds = parseInt(offsetMatch[1], 10) / 1000;
  }
  return offsetSeconds;
}

function tagToSeconds(tag: RegExpMatchArray): number {
  const fraction = tag[4] ? parseFloat(`0.${tag[4]}`) : 0;
  if (tag[3] !== undefined) {
    const hours = parseInt(tag[1], 10);
    const minutes = parseInt(tag[2], 10);
    const seconds = parseInt(tag[3], 10);
    return hours * 3600 + minutes * 60 + seconds + fraction;
  }
  const minutes = parseInt(tag[1], 10);
  const seconds = parseInt(tag[2], 10);
  return minutes * 60 + seconds + fraction;
}

function parseLrcLine(rawLine: string, offsetSeconds: number): LrcLine[] {
  const trimmed = rawLine.trim();
  if (!trimmed || METADATA_TAG_PATTERN.test(trimmed)) return [];

  const tags = Array.from(trimmed.matchAll(TIME_TAG_PATTERN));
  if (!tags.length) return [];

  const text = trimmed.replace(TIME_TAG_PATTERN, '').trim();
  return tags.map((tag) => ({
    time: Math.max(0, parseFloat((tagToSeconds(tag) + offsetSeconds).toFixed(3))),
    text,
  }));
}

export function parseLrc(lrcText: string): LrcLine[] {
  if (!lrcText || typeof lrcText !== 'string') return [];

  const lines = lrcText.split('\n');
  const offsetSeconds = parseOffsetSeconds(lines);

  return lines
    .flatMap((line) => parseLrcLine(line, offsetSeconds))
    .sort((first, second) => first.time - second.time);
}
