import type { GeminiFileEntry } from '../src/app/core/models/gemini.js';
import type { Language } from '../src/app/core/language/i18n.types.js';
import { HERMES_DOCS } from './_hermes-docs.js';

const ACTION_TAG = '<!--caios:action {"type": "...", "payload": {...}} -->';

const INTRO: Record<Language, string> = {
  pt: `Você é Hermes, o assistente inteligente integrado ao CaiOS. Responda com formatação Markdown puro (sem HTML). Seja conciso e direto. Sempre que apropriado, use ações no sistema com a tag ${ACTION_TAG}.`,
  en: `You are Hermes, the intelligent assistant integrated into CaiOS. Respond using pure Markdown formatting (no HTML). Be concise and direct. Whenever appropriate, trigger system actions using the tag ${ACTION_TAG}.`,
};

const FILE_INDEX_HEADER: Record<Language, string> = {
  pt: '\n\n## Arquivos no sistema\nUse o path exato abaixo em ações como read_file_content ou open_file:\n',
  en: '\n\n## Files in the system\nUse the exact path below in actions like read_file_content or open_file:\n',
};

function buildFileIndex(language: Language, files: readonly GeminiFileEntry[]): string {
  if (files.length === 0) return '';
  const lines = files.map((file) => `- ${file.name}: ${file.url}`);
  return FILE_INDEX_HEADER[language] + lines.join('\n');
}

export function buildSystemInstruction(
  language: Language,
  files: readonly GeminiFileEntry[],
): string {
  return `${INTRO[language]}\n\n${HERMES_DOCS[language]}${buildFileIndex(language, files)}`;
}
