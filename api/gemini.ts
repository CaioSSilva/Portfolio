import { GoogleGenerativeAI, Part } from '@google/generative-ai';
import type {
  ApiRequest,
  ApiResponse,
  GeminiFileData,
  GeminiFileEntry,
  GeminiModelRaw,
  GeminiRequestBody,
} from '../src/app/core/models/gemini.js';
import type { Language } from '../src/app/core/language/i18n.types.js';
import {
  ALLOWED_ORIGINS,
  FILE_NAME_PATTERN,
  FILE_URL_PATTERN,
  GENERATE_TIMEOUT_MS,
  LIST_MODELS_TIMEOUT_MS,
  MAX_FILE_B64_LENGTH,
  MAX_FILE_INDEX_ENTRIES,
  MAX_FILE_NAME_LENGTH,
  MAX_FILE_URL_LENGTH,
  MAX_HISTORY_LENGTH,
  MAX_PROMPT_LENGTH,
  MODEL_PATTERN,
  SUPPORTED_LANGUAGES,
} from './_constants.js';
import { buildSystemInstruction } from './_prompt.js';
import { checkRateLimit } from './_rate-limit.js';

function getHeader(req: ApiRequest, name: string): string | undefined {
  const header = req.headers[name];
  return Array.isArray(header) ? header[0] : header;
}

function getOrigin(req: ApiRequest): string | undefined {
  return getHeader(req, 'origin');
}

function getClientKey(req: ApiRequest): string {
  const forwarded = getHeader(req, 'x-forwarded-for');
  return forwarded?.split(',')[0]?.trim() || 'unknown';
}

function isLanguage(value: string): value is Language {
  return SUPPORTED_LANGUAGES.includes(value);
}

function logError(event: string, error: Error | string): void {
  const message = error instanceof Error ? error.message : error;
  console.error(JSON.stringify({ level: 'error', event, message }));
}

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return process.env['VERCEL_ENV'] !== 'production';
}

function isFallbackError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('404') ||
    message.includes('NOT_FOUND') ||
    message.includes('429') ||
    message.includes('RESOURCE_EXHAUSTED')
  );
}

function parseBody(raw: unknown): GeminiRequestBody {
  if (!raw) return {};
  if (typeof raw === 'string') {
    return JSON.parse(raw) as GeminiRequestBody;
  }
  return raw as GeminiRequestBody;
}

function buildParts(
  prompt: string,
  history?: string,
  fileData?: GeminiFileData,
): Array<string | Part> {
  const parts: Array<string | Part> = [];
  if (history) {
    parts.push(history);
  }
  parts.push(prompt);
  if (fileData?.b64 && fileData?.mimeType) {
    parts.push({
      inlineData: { data: fileData.b64, mimeType: fileData.mimeType },
    });
  }
  return parts;
}

async function handleListModels(res: ApiResponse, apiKey: string): Promise<void> {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
    headers: { 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(LIST_MODELS_TIMEOUT_MS),
  });
  if (!response.ok) {
    res.status(response.status).json({ error: `Failed to list models: ${response.status}` });
    return;
  }

  const data = (await response.json()) as { models?: GeminiModelRaw[] };
  const models = (data.models ?? [])
    .filter((model) => model.supportedGenerationMethods?.includes('generateContent'))
    .map((model) => ({
      name: model.name.replace('models/', ''),
      displayName: model.displayName,
      description: model.description ?? '',
    }));

  res.status(200).json({ models });
}

async function generateOnce(
  apiKey: string,
  modelName: string,
  systemInstruction: string,
  parts: Array<string | Part>,
): Promise<string> {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel(
    { model: modelName, systemInstruction },
    { timeout: GENERATE_TIMEOUT_MS },
  );
  const result = await model.generateContent(parts);
  return result.response.text();
}

async function streamOnce(
  apiKey: string,
  modelName: string,
  systemInstruction: string,
  parts: Array<string | Part>,
  res: ApiResponse,
): Promise<void> {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel(
    { model: modelName, systemInstruction },
    { timeout: GENERATE_TIMEOUT_MS },
  );
  const result = await model.generateContentStream(parts);

  for await (const chunk of result.stream) {
    const chunkText = chunk.text();
    if (!chunkText) continue;
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
    }
    res.write(chunkText);
  }

  if (!res.headersSent) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  }
  res.end();
}

function isValidFileEntry(entry: GeminiFileEntry): boolean {
  return (
    typeof entry === 'object' &&
    entry !== null &&
    typeof entry.name === 'string' &&
    typeof entry.url === 'string' &&
    entry.name.length <= MAX_FILE_NAME_LENGTH &&
    entry.url.length <= MAX_FILE_URL_LENGTH &&
    FILE_NAME_PATTERN.test(entry.name) &&
    FILE_URL_PATTERN.test(entry.url) &&
    !entry.url.includes('..')
  );
}

function isValidFiles(files: GeminiFileEntry[]): boolean {
  return (
    Array.isArray(files) &&
    files.length <= MAX_FILE_INDEX_ENTRIES &&
    files.every((entry) => isValidFileEntry(entry))
  );
}

function isValidFileData(fileData: GeminiFileData): boolean {
  return (
    typeof fileData === 'object' &&
    typeof fileData.mimeType === 'string' &&
    typeof fileData.b64 === 'string' &&
    fileData.b64.length <= MAX_FILE_B64_LENGTH
  );
}

function validateText(body: GeminiRequestBody): string | null {
  const { prompt, history, language } = body;
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > MAX_PROMPT_LENGTH) {
    return 'Invalid prompt';
  }
  if (history != null && (typeof history !== 'string' || history.length > MAX_HISTORY_LENGTH)) {
    return 'Invalid history';
  }
  if (language != null && (typeof language !== 'string' || !isLanguage(language))) {
    return 'Invalid language';
  }
  return null;
}

function validateAttachments(body: GeminiRequestBody): string | null {
  const { files, fileData } = body;
  if (files != null && !isValidFiles(files)) return 'Invalid files';
  if (fileData != null && !isValidFileData(fileData)) return 'Invalid file data';
  return null;
}

function validateBody(body: GeminiRequestBody): string | null {
  const textError = validateText(body);
  if (textError) return textError;

  const attachmentError = validateAttachments(body);
  if (attachmentError) return attachmentError;

  const { model } = body;
  if (typeof model !== 'string' || !MODEL_PATTERN.test(model)) return 'Invalid model';

  return null;
}

function applyRateLimit(req: ApiRequest, res: ApiResponse): boolean {
  const result = checkRateLimit(getClientKey(req));
  if (result.allowed) return true;
  res.setHeader('Retry-After', String(result.retryAfterSeconds));
  res.status(429).json({ error: 'Too many requests' });
  return false;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const origin = getOrigin(req);
  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (!applyRateLimit(req, res)) return;

  const primaryKey = process.env['GEMINI_API_KEY'];
  const fallbackKey = process.env['GEMINI_API_KEY_2'];

  if (!primaryKey) {
    logError('missing_api_key', 'GEMINI_API_KEY is not configured');
    res.status(500).json({ error: 'Internal server error' });
    return;
  }

  try {
    if (req.method === 'GET') {
      await handleListModels(res, primaryKey);
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const body = parseBody(req.body);
    const validationError = validateBody(body);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    const prompt = body.prompt!;
    const model = body.model!;
    const history = body.history ?? undefined;
    const fileData = body.fileData ?? undefined;
    const language: Language = body.language && isLanguage(body.language) ? body.language : 'en';
    const systemInstruction = buildSystemInstruction(language, body.files ?? []);
    const stream = Boolean(body.stream);
    const parts = buildParts(prompt, history, fileData);

    if (stream) {
      try {
        await streamOnce(primaryKey, model, systemInstruction, parts, res);
      } catch (error) {
        if (!fallbackKey || res.headersSent || !isFallbackError(error)) {
          throw error;
        }
        await streamOnce(fallbackKey, model, systemInstruction, parts, res);
      }
      return;
    }

    try {
      const text = await generateOnce(primaryKey, model, systemInstruction, parts);
      res.status(200).json({ text });
    } catch (error) {
      if (!fallbackKey || !isFallbackError(error)) {
        throw error;
      }
      const text = await generateOnce(fallbackKey, model, systemInstruction, parts);
      res.status(200).json({ text });
    }
  } catch (error) {
    logError('handler_failure', error as Error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    } else {
      res.end();
    }
  }
}
