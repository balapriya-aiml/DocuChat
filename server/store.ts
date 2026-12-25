import fs from 'fs';
import path from 'path';
import {
  DEFAULT_SETTINGS,
  METADATA_FILE,
  ensureDataDirectories,
} from './config.ts';
import type {
  AppMetadataState,
  DocumentRecord,
  RagSettings,
  RetrievalLogEntry,
} from './types.ts';

function createInitialState(): AppMetadataState {
  return {
    documents: [],
    settings: { ...DEFAULT_SETTINGS },
    stats: { totalQuestions: 0 },
    recentRetrievals: [],
  };
}

function atomicWriteJson(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  const tempPath = path.join(dir, `.${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}`);
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, filePath);
}

class MetadataStore {
  private state: AppMetadataState;

  constructor() {
    ensureDataDirectories();
    this.state = this.load();
  }

  private load(): AppMetadataState {
    if (!fs.existsSync(METADATA_FILE)) {
      return createInitialState();
    }
    try {
      const raw = fs.readFileSync(METADATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AppMetadataState>;
      return {
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings ?? {}),
        },
        stats: {
          totalQuestions:
            typeof parsed.stats?.totalQuestions === 'number'
              ? parsed.stats.totalQuestions
              : 0,
        },
        recentRetrievals: Array.isArray(parsed.recentRetrievals)
          ? parsed.recentRetrievals.slice(0, 20)
          : [],
      };
    } catch {
      return createInitialState();
    }
  }

  private persist(): void {
    ensureDataDirectories();
    atomicWriteJson(METADATA_FILE, this.state);
  }

  public getDocuments(): DocumentRecord[] {
    return [...this.state.documents].sort(
      (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
    );
  }

  public getDocument(id: string): DocumentRecord | undefined {
    return this.state.documents.find((d) => d.id === id);
  }

  public addDocument(doc: DocumentRecord): DocumentRecord {
    this.state.documents.push(doc);
    this.persist();
    return doc;
  }

  public updateDocument(id: string, patch: Partial<DocumentRecord>): DocumentRecord | undefined {
    const idx = this.state.documents.findIndex((d) => d.id === id);
    if (idx === -1) return undefined;
    this.state.documents[idx] = { ...this.state.documents[idx], ...patch };
    this.persist();
    return this.state.documents[idx];
  }

  public removeDocument(id: string): boolean {
    const before = this.state.documents.length;
    this.state.documents = this.state.documents.filter((d) => d.id !== id);
    const removed = this.state.documents.length < before;
    if (removed) {
      this.persist();
    }
    return removed;
  }

  public getSettings(): RagSettings {
    return { ...this.state.settings };
  }

  public updateSettings(patch: Partial<RagSettings>): RagSettings {
    this.state.settings = { ...this.state.settings, ...patch };
    this.persist();
    return this.getSettings();
  }

  public getTotalQuestions(): number {
    return this.state.stats.totalQuestions;
  }

  public incrementQuestions(): number {
    this.state.stats.totalQuestions += 1;
    this.persist();
    return this.state.stats.totalQuestions;
  }

  public getRecentRetrievals(): RetrievalLogEntry[] {
    return [...this.state.recentRetrievals];
  }

  public recordRetrieval(entry: RetrievalLogEntry): void {
    this.state.recentRetrievals.unshift(entry);
    if (this.state.recentRetrievals.length > 20) {
      this.state.recentRetrievals = this.state.recentRetrievals.slice(0, 20);
    }
    this.persist();
  }
}

export const metadataStore = new MetadataStore();
