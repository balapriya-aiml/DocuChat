export type DocumentStatus = 'uploaded' | 'processing' | 'processed' | 'error';

export interface DocumentRecord {
  id: string;
  originalName: string;
  storedName: string;
  extension: '.pdf' | '.docx' | '.txt';
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  chunkCount: number;
  charCount: number;
  status: DocumentStatus;
  errorMessage: string | null;
  uploadedAt: string;
  processedAt: string | null;
  embeddingModel: string | null;
}

export interface RagSettings {
  chunkSize: number;
  chunkOverlap: number;
  topK: number;
  similarityThreshold: number;
  model: string;
}

export interface VectorRecord {
  id: string;
  documentId: string;
  documentName: string;
  pageNumber: number | null;
  chunkIndex: number;
  text: string;
  charCount: number;
  embedding: number[];
  embeddingModel: string;
  createdAt: string;
}

export interface RetrievedChunk {
  id: string;
  documentId: string;
  documentName: string;
  pageNumber: number | null;
  chunkIndex: number;
  text: string;
  similarity: number;
  aboveThreshold: boolean;
}

export interface RetrievalLogEntry {
  id: string;
  query: string;
  timestamp: string;
  topK: number;
  similarityThreshold: number;
  documentFilter: string[];
  totalIndexedChunks: number;
  matchedCount: number;
  chunks: RetrievedChunk[];
}

export interface AppMetadataState {
  documents: DocumentRecord[];
  settings: RagSettings;
  stats: {
    totalQuestions: number;
  };
  recentRetrievals: RetrievalLogEntry[];
}

export interface ExtractedPage {
  pageNumber: number | null;
  text: string;
}

export interface PreparedChunk {
  chunkIndex: number;
  pageNumber: number | null;
  text: string;
  charCount: number;
}
