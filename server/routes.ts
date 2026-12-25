import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_MODELS,
  ALLOWED_MODEL_IDS,
  EMBEDDING_MODEL,
  MAX_UPLOAD_BYTES,
  UPLOAD_DIR,
  ensureDataDirectories,
  resolveInsideDir,
  sanitizeOriginalFilename,
} from './config.ts';
import { formatGeminiError, getGeminiHttpStatus, isGeminiKeyConfigured } from './gemini.ts';
import { answerQuestionWithRag, processDocumentById, retrieveRelevantChunks } from './rag.ts';
import { metadataStore } from './store.ts';
import type { DocumentRecord } from './types.ts';
import { vectorStore } from './vectorStore.ts';

ensureDataDirectories();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDataDirectories();
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error(`Unsupported file type "${ext || 'unknown'}". Only PDF, DOCX, and TXT files are allowed.`));
      return;
    }
    cb(null, true);
  },
});

const settingsSchema = z
  .object({
    chunkSize: z.number().int().min(200).max(4000).optional(),
    chunkOverlap: z.number().int().min(0).max(1500).optional(),
    topK: z.number().int().min(1).max(15).optional(),
    similarityThreshold: z.number().min(0).max(0.95).optional(),
    model: z.string().refine((val) => ALLOWED_MODEL_IDS.has(val), {
      message: 'Selected Gemini model is not supported.',
    }).optional(),
  })
  .strict();

const askSchema = z.object({
  question: z.string().trim().min(1, 'Please enter a question.').max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .optional(),
  documentIds: z.array(z.string().min(1)).optional(),
  topK: z.number().int().min(1).max(15).optional(),
  similarityThreshold: z.number().min(0).max(0.95).optional(),
});

const retrieveSchema = z.object({
  query: z.string().trim().min(1, 'Please enter a search query.').max(1000),
  documentIds: z.array(z.string().min(1)).optional(),
  topK: z.number().int().min(1).max(15).optional(),
  similarityThreshold: z.number().min(0).max(0.95).optional(),
});

function safeUnlink(storedName: string): void {
  try {
    const filePath = resolveInsideDir(UPLOAD_DIR, storedName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors for missing/invalid paths
  }
}

export const apiRouter = Router();

apiRouter.get('/health', (_req: Request, res: Response) => {
  const docs = metadataStore.getDocuments();
  const processedCount = docs.filter((d) => d.status === 'processed').length;
  res.json({
    status: 'ok',
    runtime: 'express-node',
    geminiConfigured: isGeminiKeyConfigured(),
    embeddingModel: EMBEDDING_MODEL,
    totalDocuments: docs.length,
    processedDocuments: processedCount,
    indexedDocuments: vectorStore.getIndexedDocumentCount(),
    totalChunks: vectorStore.getTotalChunks(),
    embeddingDimensions: vectorStore.getEmbeddingDimensions(),
    totalQuestions: metadataStore.getTotalQuestions(),
    maxUploadMb: Math.round(MAX_UPLOAD_BYTES / (1024 * 1024)),
  });
});

apiRouter.get('/documents', (_req: Request, res: Response) => {
  const docs = metadataStore.getDocuments();
  res.json({
    documents: docs,
    summary: {
      totalDocuments: docs.length,
      processedDocuments: docs.filter((d) => d.status === 'processed').length,
      indexedDocuments: vectorStore.getIndexedDocumentCount(),
      totalChunks: vectorStore.getTotalChunks(),
      totalQuestions: metadataStore.getTotalQuestions(),
    },
  });
});

apiRouter.post('/documents/upload', (req: Request, res: Response) => {
  upload.array('files', 10)(req, res, async (err: unknown) => {
    if (err) {
      const msg =
        err instanceof multer.MulterError
          ? err.code === 'LIMIT_FILE_SIZE'
            ? `File exceeds the ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB size limit.`
            : err.message
          : err instanceof Error
          ? err.message
          : 'Upload failed.';
      res.status(400).json({ error: msg });
      return;
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Please select at least one PDF, DOCX, or TXT file.' });
      return;
    }

    const autoProcess = req.body?.autoProcess !== 'false';
    const created: DocumentRecord[] = [];
    const errors: Array<{ filename: string; error: string }> = [];

    for (const file of files) {
      const originalName = sanitizeOriginalFilename(file.originalname);
      const ext = path.extname(originalName).toLowerCase() as '.pdf' | '.docx' | '.txt';

      if (file.size === 0) {
        safeUnlink(file.filename);
        errors.push({ filename: originalName, error: 'The uploaded file is empty (0 bytes).' });
        continue;
      }

      if (!ALLOWED_EXTENSIONS.has(ext)) {
        safeUnlink(file.filename);
        errors.push({
          filename: originalName,
          error: 'Unsupported file type. Only PDF, DOCX, and TXT are allowed.',
        });
        continue;
      }

      const record: DocumentRecord = {
        id: crypto.randomUUID(),
        originalName,
        storedName: file.filename,
        extension: ext,
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: file.size,
        pageCount: null,
        chunkCount: 0,
        charCount: 0,
        status: 'uploaded',
        errorMessage: null,
        uploadedAt: new Date().toISOString(),
        processedAt: null,
        embeddingModel: null,
      };

      metadataStore.addDocument(record);

      if (autoProcess) {
        try {
          const processed = await processDocumentById(record.id);
          created.push(processed);
        } catch (procErr) {
          const failed = metadataStore.getDocument(record.id);
          created.push(failed ?? record);
          errors.push({
            filename: originalName,
            error: procErr instanceof Error ? procErr.message : 'Processing failed.',
          });
        }
      } else {
        created.push(record);
      }
    }

    if (created.length === 0 && errors.length > 0) {
      res.status(400).json({ error: errors[0].error, errors });
      return;
    }

    res.status(201).json({
      documents: created,
      errors,
    });
  });
});

apiRouter.post('/documents/:id/process', async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  const doc = metadataStore.getDocument(id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  try {
    const updated = await processDocumentById(id);
    res.json({ document: updated });
  } catch (err) {
    res.status(getGeminiHttpStatus(err)).json({ error: formatGeminiError(err) });
  }
});

apiRouter.get('/documents/:id/chunks', (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  const doc = metadataStore.getDocument(id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const chunks = vectorStore.getChunksByDocument(id);
  res.json({
    document: doc,
    chunks,
    totalChunks: chunks.length,
  });
});

apiRouter.delete('/documents/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  const doc = metadataStore.getDocument(id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  const vectorsRemoved = vectorStore.deleteDocumentVectors(id);
  safeUnlink(doc.storedName);
  metadataStore.removeDocument(id);

  res.json({
    deletedId: id,
    vectorsRemoved,
    totalChunks: vectorStore.getTotalChunks(),
  });
});

apiRouter.post('/ask', async (req: Request, res: Response) => {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid question payload.',
    });
    return;
  }

  try {
    const result = await answerQuestionWithRag(parsed.data);
    res.json(result);
  } catch (err) {
    res.status(getGeminiHttpStatus(err)).json({ error: formatGeminiError(err) });
  }
});

apiRouter.post('/retrieve', async (req: Request, res: Response) => {
  const parsed = retrieveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid retrieval query.',
    });
    return;
  }

  try {
    const result = await retrieveRelevantChunks({
      query: parsed.data.query,
      documentIds: parsed.data.documentIds,
      topK: parsed.data.topK,
      similarityThreshold: parsed.data.similarityThreshold,
      logRetrieval: true,
    });
    res.json(result);
  } catch (err) {
    res.status(getGeminiHttpStatus(err)).json({ error: formatGeminiError(err) });
  }
});

apiRouter.get('/retrievals', (_req: Request, res: Response) => {
  res.json({
    retrievals: metadataStore.getRecentRetrievals(),
    totalChunks: vectorStore.getTotalChunks(),
    indexedDocuments: vectorStore.getIndexedDocumentCount(),
    embeddingModel: EMBEDDING_MODEL,
  });
});

apiRouter.get('/settings', (_req: Request, res: Response) => {
  res.json({
    settings: metadataStore.getSettings(),
    availableModels: ALLOWED_MODELS,
    embeddingModel: EMBEDDING_MODEL,
  });
});

apiRouter.put('/settings', (req: Request, res: Response) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid settings values.',
    });
    return;
  }

  const current = metadataStore.getSettings();
  const nextChunkSize = parsed.data.chunkSize ?? current.chunkSize;
  const nextOverlap = parsed.data.chunkOverlap ?? current.chunkOverlap;

  if (nextOverlap >= nextChunkSize) {
    res.status(400).json({
      error: 'Chunk overlap must be smaller than chunk size.',
    });
    return;
  }

  const updated = metadataStore.updateSettings(parsed.data);
  res.json({
    settings: updated,
    availableModels: ALLOWED_MODELS,
    embeddingModel: EMBEDDING_MODEL,
  });
});
