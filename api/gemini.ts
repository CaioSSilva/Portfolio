import { GoogleGenerativeAI, Part } from '@google/generative-ai';

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  headersSent: boolean;
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(body: unknown): void;
  write(chunk: string): void;
  end(): void;
}

interface GeminiModelRaw {
  name: string;
  displayName: string;
  description?: string;
  supportedGenerationMethods?: string[];
}

interface GeminiRequestBody {
  prompt?: string;
  history?: string;
  fileData?: { mimeType: string; b64: string };
  model?: string;
  systemInstruction?: string;
  stream?: boolean;
}

const ALLOWED_ORIGINS = new Set(['https://caiossilva.com', 'https://www.caiossilva.com']);

const MODEL_PATTERN = /^gemini-[a-z0-9.-]+$/i;
const MAX_PROMPT_LENGTH = 12000;

function getOrigin(req: ApiRequest): string | undefined {
  const header = req.headers['origin'];
  return Array.isArray(header) ? header[0] : header;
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
  fileData?: { mimeType: string; b64: string },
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
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
  );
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
  const model = genAI.getGenerativeModel({ model: modelName, systemInstruction });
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
  const model = genAI.getGenerativeModel({ model: modelName, systemInstruction });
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

  const primaryKey = process.env['GEMINI_API_KEY'];
  const fallbackKey = process.env['GEMINI_API_KEY_2'];

  if (!primaryKey) {
    res.status(500).json({ error: 'API key not configured' });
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
    const { prompt, history, fileData, model, systemInstruction = '', stream = false } = body;

    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > MAX_PROMPT_LENGTH) {
      res.status(400).json({ error: 'Invalid prompt' });
      return;
    }

    if (typeof model !== 'string' || !MODEL_PATTERN.test(model)) {
      res.status(400).json({ error: 'Invalid model' });
      return;
    }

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
    if (!res.headersSent) {
      const message = error instanceof Error ? error.message : 'Internal server error';
      res.status(500).json({ error: message });
    } else {
      res.end();
    }
  }
}
