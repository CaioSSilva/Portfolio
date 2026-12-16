import type { Language } from '../language/i18n.types';

export interface GeminiModel {
  name: string;
  displayName: string;
  description: string;
}

export interface GeminiModelRaw {
  name: string;
  displayName: string;
  description?: string;
  supportedGenerationMethods?: string[];
}

export interface GeminiFileData {
  mimeType: string;
  b64: string;
}

export interface GeminiFileEntry {
  name: string;
  url: string;
}

export interface GeminiGeneratePayload {
  prompt: string;
  history?: string;
  fileData?: GeminiFileData;
  model: string;
  language: Language;
  files: GeminiFileEntry[];
  stream: boolean;
}

export interface GeminiRequestBody {
  prompt?: string;
  history?: string;
  fileData?: GeminiFileData;
  model?: string;
  language?: string;
  files?: GeminiFileEntry[];
  stream?: boolean;
}

export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiJsonBody {
  error?: string;
  text?: string;
  models?: GeminiModel[];
}

export interface ApiResponse {
  headersSent: boolean;
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(body: ApiJsonBody): void;
  write(chunk: string): void;
  end(): void;
}
