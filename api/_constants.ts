export const ALLOWED_ORIGINS = new Set(['https://caiossilva.com']);

export const MODEL_PATTERN = /^gemini-[a-z0-9.-]+$/i;
export const MAX_PROMPT_LENGTH = 12000;
export const MAX_HISTORY_LENGTH = 40000;
export const MAX_FILE_B64_LENGTH = 4_000_000;

export const SUPPORTED_LANGUAGES: readonly string[] = ['pt', 'en'];
export const MAX_FILE_INDEX_ENTRIES = 200;
export const MAX_FILE_NAME_LENGTH = 120;
export const MAX_FILE_URL_LENGTH = 200;
export const FILE_NAME_PATTERN = /^[\p{L}\p{N} ._()\-,&'+]+$/u;
export const FILE_URL_PATTERN = /^\/data\/[\p{L}\p{N} ._()\-,&'+/]+$/u;

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_REQUESTS = 30;
export const RATE_LIMIT_MAX_TRACKED = 5000;

export const LIST_MODELS_TIMEOUT_MS = 10_000;
export const GENERATE_TIMEOUT_MS = 50_000;
