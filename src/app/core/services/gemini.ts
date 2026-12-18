import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { LanguageService } from './language';
import { Settings } from './settings';
import { FileSystem } from './file-system';
import {
  GeminiFileData,
  GeminiFileEntry,
  GeminiGeneratePayload,
  GeminiModel,
} from '../models/gemini';

export type { GeminiModel };

@Injectable({ providedIn: 'root' })
export class Gemini {
  private readonly langService = inject(LanguageService);
  private readonly settings = inject(Settings);
  private readonly fileSystem = inject(FileSystem);

  private async buildFileEntries(): Promise<GeminiFileEntry[]> {
    await this.fileSystem.ensureLoaded();
    if (!this.fileSystem.isLoaded()) return [];
    const entries: GeminiFileEntry[] = [];
    for (const node of this.fileSystem.allFiles()) {
      if (node.url) entries.push({ name: node.name, url: node.url });
    }
    return entries;
  }

  private async buildPayload(
    prompt: string,
    history: string,
    fileData: GeminiFileData | undefined,
    stream: boolean,
  ): Promise<GeminiGeneratePayload> {
    return {
      prompt,
      history,
      fileData,
      model: this.settings.geminiModel(),
      language: this.langService.currentLang(),
      files: await this.buildFileEntries(),
      stream,
    };
  }

  async listModels(signal?: AbortSignal): Promise<GeminiModel[]> {
    const response = signal
      ? await fetch(environment.geminiApiUrl, { signal })
      : await fetch(environment.geminiApiUrl);
    if (!response.ok) throw new Error(`Failed to list models: ${response.status}`);
    const data = (await response.json()) as { models?: GeminiModel[] };
    return data.models ?? [];
  }

  async generateResponse(
    prompt: string,
    history: string,
    fileData?: GeminiFileData,
    signal?: AbortSignal,
  ): Promise<string> {
    const response = await fetch(environment.geminiApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await this.buildPayload(prompt, history, fileData, false)),
      signal,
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
    signal?: AbortSignal,
  ): Promise<string> {
    const response = await fetch(environment.geminiApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await this.buildPayload(prompt, history, fileData, true)),
      signal,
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
