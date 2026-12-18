import { normalizeText } from './text';

describe('normalizeText', () => {
  it('removes accents', () => {
    expect(normalizeText('Currículo')).toBe('curriculo');
  });

  it('lowercases and trims', () => {
    expect(normalizeText('  Músicas  ')).toBe('musicas');
  });

  it('returns an empty string for blank input', () => {
    expect(normalizeText('   ')).toBe('');
  });
});
