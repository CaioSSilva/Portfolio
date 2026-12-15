import { describe, expect, it } from 'vitest';
import { buildSystemInstruction } from './_prompt.js';
import { HERMES_DOCS } from './_hermes-docs.js';

describe('buildSystemInstruction', () => {
  it('uses the Portuguese intro and docs for pt', () => {
    const result = buildSystemInstruction('pt', []);

    expect(result).toContain('Você é Hermes');
    expect(result).toContain(HERMES_DOCS.pt);
  });

  it('uses the English intro and docs for en', () => {
    const result = buildSystemInstruction('en', []);

    expect(result).toContain('You are Hermes');
    expect(result).toContain(HERMES_DOCS.en);
  });

  it('omits the file index when there are no files', () => {
    expect(buildSystemInstruction('en', [])).not.toContain('## Files in the system');
  });

  it('appends the localized file index when files are provided', () => {
    const files = [{ name: 'Resume.pdf', url: '/data/root/home/documents/Resume.pdf' }];

    const pt = buildSystemInstruction('pt', files);
    const en = buildSystemInstruction('en', files);

    expect(pt).toContain('## Arquivos no sistema');
    expect(en).toContain('## Files in the system');
    expect(pt).toContain('- Resume.pdf: /data/root/home/documents/Resume.pdf');
  });
});
