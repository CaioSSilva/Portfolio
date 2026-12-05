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

export interface GeminiGeneratePayload {
  prompt: string;
  history?: string;
  fileData?: GeminiFileData;
  model: string;
  systemInstruction: string;
  stream: boolean;
}

export interface GeminiRequestBody {
  prompt?: string;
  history?: string;
  fileData?: GeminiFileData;
  model?: string;
  systemInstruction?: string;
  stream?: boolean;
}

export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponse {
  headersSent: boolean;
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(body: unknown): void;
  write(chunk: string): void;
  end(): void;
}
