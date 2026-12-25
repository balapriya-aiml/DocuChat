import type {
  AskResponse,
  DocumentRecord,
  DocumentsSummary,
  HealthResponse,
  ModelOption,
  RagSettings,
  RetrievalLogEntry,
  RetrieveResponse,
  StoredChunk,
} from '../types/rag.ts';

async function parseResponse<T>(res: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    if (!res.ok) {
      throw new Error(`Request failed with status ${res.status}.`);
    }
    throw new Error('Unexpected response format from server.');
  }

  if (!res.ok) {
    const errObj = payload as { error?: string; detail?: string } | null;
    throw new Error(errObj?.error || errObj?.detail || `Request failed (${res.status}).`);
  }

  return payload as T;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 20_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)} seconds. Please try again.`);
    }
    throw new Error(err instanceof Error ? err.message : 'Network error. Please check your connection.');
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  async getHealth(): Promise<HealthResponse> {
    const res = await fetchWithTimeout('/api/health', {}, 15_000);
    return parseResponse<HealthResponse>(res);
  },

  async getDocuments(): Promise<{ documents: DocumentRecord[]; summary: DocumentsSummary }> {
    const res = await fetchWithTimeout('/api/documents', {}, 15_000);
    return parseResponse(res);
  },

  async uploadDocuments(
    files: File[],
    autoProcess = true
  ): Promise<{
    documents: DocumentRecord[];
    errors: Array<{ filename: string; error: string }>;
  }> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    formData.append('autoProcess', String(autoProcess));

    const res = await fetchWithTimeout(
      '/api/documents/upload',
      {
        method: 'POST',
        body: formData,
      },
      120_000
    );
    return parseResponse(res);
  },

  async processDocument(id: string): Promise<{ document: DocumentRecord }> {
    const res = await fetchWithTimeout(
      `/api/documents/${encodeURIComponent(id)}/process`,
      { method: 'POST' },
      120_000
    );
    return parseResponse(res);
  },

  async deleteDocument(id: string): Promise<{ deletedId: string; vectorsRemoved: number; totalChunks: number }> {
    const res = await fetchWithTimeout(
      `/api/documents/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      20_000
    );
    return parseResponse(res);
  },

  async getDocumentChunks(
    id: string
  ): Promise<{ document: DocumentRecord; chunks: StoredChunk[]; totalChunks: number }> {
    const res = await fetchWithTimeout(
      `/api/documents/${encodeURIComponent(id)}/chunks`,
      {},
      20_000
    );
    return parseResponse(res);
  },

  async askQuestion(payload: {
    question: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    documentIds?: string[];
    topK?: number;
    similarityThreshold?: number;
  }): Promise<AskResponse> {
    const res = await fetchWithTimeout(
      '/api/ask',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      75_000
    );
    return parseResponse(res);
  },

  async retrieveChunks(payload: {
    query: string;
    documentIds?: string[];
    topK?: number;
    similarityThreshold?: number;
  }): Promise<RetrieveResponse> {
    const res = await fetchWithTimeout(
      '/api/retrieve',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      35_000
    );
    return parseResponse(res);
  },

  async getRetrievals(): Promise<{
    retrievals: RetrievalLogEntry[];
    totalChunks: number;
    indexedDocuments: number;
    embeddingModel: string;
  }> {
    const res = await fetchWithTimeout('/api/retrievals', {}, 15_000);
    return parseResponse(res);
  },

  async getSettings(): Promise<{
    settings: RagSettings;
    availableModels: ModelOption[];
    embeddingModel: string;
  }> {
    const res = await fetchWithTimeout('/api/settings', {}, 15_000);
    return parseResponse(res);
  },

  async updateSettings(patch: Partial<RagSettings>): Promise<{
    settings: RagSettings;
    availableModels: ModelOption[];
    embeddingModel: string;
  }> {
    const res = await fetchWithTimeout(
      '/api/settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      },
      15_000
    );
    return parseResponse(res);
  },
};
