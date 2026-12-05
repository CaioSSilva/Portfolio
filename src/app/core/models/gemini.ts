export interface GeminiModel {
  name: string;
  displayName: string;
  description: string;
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
