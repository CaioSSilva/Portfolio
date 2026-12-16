import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSystemInstruction } from './_prompt.js';
import { HERMES_DOCS } from './_hermes-docs.js';

const PUBLIC_DIR = join(__dirname, '..', 'public');

function listPublicFiles(dir: string): string[] {
  return readdirSync(join(PUBLIC_DIR, dir)).map((file) => `/${dir}/${file}`);
}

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

  it.each(['pt', 'en'] as const)(
    'documents every wallpaper file that exists in public/ (%s)',
    (lang) => {
      const wallpapers = [
        ...listPublicFiles('wallpapers/desktop'),
        ...listPublicFiles('wallpapers/mobile'),
        ...listPublicFiles('videos/wallpapers/desktop'),
      ];

      expect(wallpapers.length).toBeGreaterThan(0);
      for (const path of wallpapers) {
        expect(HERMES_DOCS[lang], path).toContain(path);
      }
    },
  );

  it.each(['pt', 'en'] as const)('lists every terminal command and sound (%s)', (lang) => {
    const items = [
      'help',
      'ls',
      'cd',
      'open',
      'date',
      'theme',
      'clear',
      'about',
      'neofetch',
      'whoami',
    ];
    for (const command of items) {
      expect(HERMES_DOCS[lang]).toContain(`- ${command}`);
    }
    expect(HERMES_DOCS[lang]).toContain('mouse_down');
    expect(HERMES_DOCS[lang]).toContain('mouse_up');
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
