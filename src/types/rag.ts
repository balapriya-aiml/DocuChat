export type DocumentStatus = 'uploaded' | 'processing' | 'processed' | 'error';

export type PageRoute =
  | 'dashboard'
  | 'documents'
  | 'chat'
  | 'retrieval'
  | 'settings'
  | 'about';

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

export interface DocumentsSummary {
  totalDocuments: number;
  processedDocuments: number;
  indexedDocuments: number;
  totalChunks: number;
  totalQuestions: number;
}

export interface RagSettings {
  chunkSize: number;
  chunkOverlap: number;
  topK: number;
  similarityThreshold: number;
  model: string;
}

export interface ModelOption {
  id: string;
  label: string;
  description: string;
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

export interface StoredChunk {
  id: string;
  documentId: string;
  documentName: string;
  pageNumber: number | null;
  chunkIndex: number;
  text: string;
  charCount: number;
  embeddingModel: string;
  createdAt: string;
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  insufficientInfo?: boolean;
  sources?: RetrievedChunk[];
  candidates?: RetrievedChunk[];
  searchQuery?: string;
  modelUsed?: string;
  error?: boolean;
}

export interface HealthResponse {
  status: string;
  runtime: string;
  geminiConfigured: boolean;
  embeddingModel: string;
  totalDocuments: number;
  processedDocuments: number;
  indexedDocuments: number;
  totalChunks: number;
  embeddingDimensions: number | null;
  totalQuestions: number;
  maxUploadMb: number;
}

export interface AskResponse {
  answer: string;
  insufficientInfo: boolean;
  sources: RetrievedChunk[];
  candidates: RetrievedChunk[];
  searchQuery: string;
  modelUsed: string;
  totalQuestions: number;
  topK: number;
  similarityThreshold: number;
}

export interface RetrieveResponse {
  query: string;
  topK: number;
  similarityThreshold: number;
  totalSearched: number;
  allCandidates: RetrievedChunk[];
  matchedChunks: RetrievedChunk[];
  retrievalEntry?: RetrievalLogEntry;
}
