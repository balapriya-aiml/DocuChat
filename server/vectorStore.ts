import fs from 'fs';
import path from 'path';
import { VECTOR_DB_FILE, ensureDataDirectories } from './config.ts';
import type { RetrievedChunk, VectorRecord } from './types.ts';

function atomicWriteJson(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  const tempPath = path.join(dir, `.${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}`);
  fs.writeFileSync(tempPath, JSON.stringify(data), 'utf8');
  fs.renameSync(tempPath, filePath);
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0 || !Number.isFinite(denom)) {
    return 0;
  }
  return dot / denom;
}

class LocalVectorStore {
  private records: VectorRecord[] = [];

  constructor() {
    ensureDataDirectories();
    this.records = this.load();
  }

  private load(): VectorRecord[] {
    if (!fs.existsSync(VECTOR_DB_FILE)) {
      return [];
    }
    try {
      const raw = fs.readFileSync(VECTOR_DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as VectorRecord[]) : [];
    } catch {
      return [];
    }
  }

  private persist(): void {
    ensureDataDirectories();
    atomicWriteJson(VECTOR_DB_FILE, this.records);
  }

  /**
   * Replaces all vectors for a given document ID so reprocessing never duplicates records.
   */
  public upsertDocumentChunks(documentId: string, newRecords: VectorRecord[]): number {
    this.records = this.records.filter((r) => r.documentId !== documentId);
    this.records.push(...newRecords);
    this.persist();
    return newRecords.length;
  }

  public deleteDocumentVectors(documentId: string): number {
    const before = this.records.length;
    this.records = this.records.filter((r) => r.documentId !== documentId);
    const removed = before - this.records.length;
    if (removed > 0) {
      this.persist();
    }
    return removed;
  }

  public getChunksByDocument(documentId: string): Omit<VectorRecord, 'embedding'>[] {
    return this.records
      .filter((r) => r.documentId === documentId)
      .sort((a, b) => a.chunkIndex - b.chunkIndex)
      .map(({ embedding: _embedding, ...rest }) => rest);
  }

  public getTotalChunks(): number {
    return this.records.length;
  }

  public getIndexedDocumentCount(): number {
    return new Set(this.records.map((r) => r.documentId)).size;
  }

  public getEmbeddingDimensions(): number | null {
    return this.records.length > 0 ? this.records[0].embedding.length : null;
  }

  public search(
    queryEmbedding: number[],
    options: {
      topK: number;
      similarityThreshold: number;
      documentIds?: string[];
    }
  ): {
    allCandidates: RetrievedChunk[];
    matchedChunks: RetrievedChunk[];
    totalSearched: number;
  } {
    const filterSet =
      options.documentIds && options.documentIds.length > 0
        ? new Set(options.documentIds)
        : null;

    const pool = filterSet
      ? this.records.filter((r) => filterSet.has(r.documentId))
      : this.records;

    const scored: RetrievedChunk[] = pool
      .map((record) => {
        const similarity = Number(
          Math.max(-1, Math.min(1, cosineSimilarity(queryEmbedding, record.embedding))).toFixed(4)
        );
        return {
          id: record.id,
          documentId: record.documentId,
          documentName: record.documentName,
          pageNumber: record.pageNumber,
          chunkIndex: record.chunkIndex,
          text: record.text,
          similarity,
          aboveThreshold: similarity >= options.similarityThreshold,
        };
      })
      .sort((a, b) => b.similarity - a.similarity);

    const topCandidates = scored.slice(0, options.topK);
    const matchedChunks = topCandidates.filter((c) => c.aboveThreshold);

    return {
      allCandidates: topCandidates,
      matchedChunks,
      totalSearched: pool.length,
    };
  }
}

export const vectorStore = new LocalVectorStore();
