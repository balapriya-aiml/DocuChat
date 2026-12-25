import path from 'path';
import fs from 'fs';

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.resolve(ROOT_DIR, 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
export const METADATA_FILE = path.resolve(DATA_DIR, 'metadata.json');
export const VECTOR_DB_FILE = path.resolve(DATA_DIR, 'vectordb.json');

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
export const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt']);

export const EMBEDDING_MODEL = 'gemini-embedding-2';

export const ALLOWED_MODELS = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium (Default)',
    description: 'Balanced speed and grounded reasoning for document Q&A.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Fastest lightweight model for quick factual lookups.',
  },
] as const;

export const ALLOWED_MODEL_IDS = new Set<string>(ALLOWED_MODELS.map((m) => m.id));

export const INSUFFICIENT_INFO_MESSAGE =
  "I couldn't find sufficient information about this in your uploaded documents.";

export const DEFAULT_SETTINGS = {
  chunkSize: 800,
  chunkOverlap: 150,
  topK: 4,
  similarityThreshold: 0.55,
  model: 'gemini-helium' as string,
};

export function ensureDataDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export function resolveInsideDir(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, targetPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid file path.');
  }
  return resolvedTarget;
}

export function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || 'document.txt');
  const cleaned = base.replace(/[^\w.\- ()]/g, '_').trim();
  return cleaned.slice(0, 180) || 'document.txt';
}
