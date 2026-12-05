import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { LanguageService } from './language';
import { Settings } from './settings';
import { FileSystem } from './file-system';
import { HERMES_DOCS } from './hermes-docs';
import { GeminiFileData, GeminiGeneratePayload, GeminiModel } from '../models/gemini';

export type { GeminiModel };

@Injectable({ providedIn: 'root' })
export class Gemini {
  private readonly langService = inject(LanguageService);
  private readonly settings = inject(Settings);
  private readonly fileSystem = inject(FileSystem);

  private buildSystemInstruction(): string {
    const currentLang = this.langService.currentLang();
    const docs = HERMES_DOCS[currentLang] ?? HERMES_DOCS['en'];
    const fileIndex = this.buildFileIndex(currentLang);

    return currentLang === 'pt'
      ? `Você é Hermes, o assistente inteligente integrado ao CaiOS. Responda com formatação Markdown puro (sem HTML). Seja conciso e direto. Sempre que apropriado, use ações no sistema com a tag <!--caios:action {"type": "...", "payload": {...}} -->.\n\n${docs}${fileIndex}`
      : `You are Hermes, the intelligent assistant integrated into CaiOS. Respond using pure Markdown formatting (no HTML). Be concise and direct. Whenever appropriate, trigger system actions using the tag <!--caios:action {"type": "...", "payload": {...}} -->.\n\n${docs}${fileIndex}`;
  }

  private buildFileIndex(lang: string): string {
    if (!this.fileSystem.isLoaded()) return '';
    const lines: string[] = [];
    for (const node of this.fileSystem.allFiles()) {
      if (node.url) lines.push(`- ${node.name}: ${node.url}`);
    }
    if (lines.length === 0) return '';
    const header =
      lang === 'pt'
        ? '\n\n## Arquivos no sistema\nUse o path exato abaixo em ações como read_file_content ou open_file:\n'
        : '\n\n## Files in the system\nUse the exact path below in actions like read_file_content or open_file:\n';
    return header + lines.join('\n');
  }

  private buildPayload(
    prompt: string,
    history: string,
    fileData: GeminiFileData | undefined,
    stream: boolean,
  ): GeminiGeneratePayload {
    return {
      prompt,
      history,
      fileData,
      model: this.settings.geminiModel(),
      systemInstruction: this.buildSystemInstruction(),
      stream,
    };
  }

  async listModels(): Promise<GeminiModel[]> {
    const response = await fetch(environment.geminiApiUrl);
    if (!response.ok) throw new Error(`Failed to list models: ${response.status}`);
    const data = (await response.json()) as { models?: GeminiModel[] };
    return data.models ?? [];
  }

  async generateResponse(
    prompt: string,
    history: string,
    fileData?: GeminiFileData,
  ): Promise<string> {
    const response = await fetch(environment.geminiApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.buildPayload(prompt, history, fileData, false)),
    });

    if (!response.ok) {
      throw new Error(`Failed to generate response: ${response.status}`);
    }

    const data = (await response.json()) as { text?: string };
    return data.text ?? '';
  }

  async generateResponseStream(
    prompt: string,
    history: string,
    fileData: GeminiFileData | undefined,
    onChunk: (chunkText: string) => void,
  ): Promise<string> {
    const response = await fetch(environment.geminiApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.buildPayload(prompt, history, fileData, true)),
    });

    if (!response.ok || !response.body) {
      throw new Error(`Failed to stream response: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunkText = decoder.decode(value, { stream: true });
      fullText += chunkText;
      onChunk(fullText);
    }

    const remaining = decoder.decode();
    if (remaining) {
      fullText += remaining;
      onChunk(fullText);
    }

    return fullText;
  }
}
