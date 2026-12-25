import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  MessageSquare,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { UploadDropzone } from '../components/UploadDropzone.tsx';
import { api } from '../services/api.ts';
import type { DocumentRecord, DocumentsSummary, StoredChunk } from '../types/rag.ts';
import { formatBytes, formatLocation, formatRelativeDate, statusLabel } from '../utils/format.ts';

interface DocumentsPageProps {
  documents: DocumentRecord[];
  summary: DocumentsSummary;
  maxUploadMb: number;
  onRefresh: () => Promise<void>;
  onOpenChatWithDoc: (docId: string) => void;
}

export function DocumentsPage({
  documents,
  summary,
  maxUploadMb,
  onRefresh,
  onOpenChatWithDoc,
}: DocumentsPageProps) {
  const [uploading, setUploading] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<DocumentRecord | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const [inspectDoc, setInspectDoc] = useState<DocumentRecord | null>(null);
  const [inspectChunks, setInspectChunks] = useState<StoredChunk[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);

  const handleFilesSelected = async (files: File[]) => {
    setFeedback(null);
    setUploading(true);
    try {
      const result = await api.uploadDocuments(files, true);
      await onRefresh();

      const okCount = result.documents.filter((d) => d.status === 'processed').length;
      if (result.errors.length > 0 && okCount > 0) {
        setFeedback({
          type: 'error',
          message: `Processed ${okCount} document${okCount === 1 ? '' : 's'}, with issues: ${result.errors
            .map((e) => `${e.filename} (${e.error})`)
            .join('; ')}`,
        });
      } else if (result.errors.length > 0) {
        setFeedback({
          type: 'error',
          message: result.errors.map((e) => `${e.filename}: ${e.error}`).join(' '),
        });
      } else {
        setFeedback({
          type: 'success',
          message: `Uploaded and indexed ${okCount} document${
            okCount === 1 ? '' : 's'
          } into the vector store.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleReprocess = async (doc: DocumentRecord) => {
    setFeedback(null);
    setProcessingId(doc.id);
    try {
      const res = await api.processDocument(doc.id);
      await onRefresh();
      setFeedback({
        type: 'success',
        message: `Processed "${res.document.originalName}" into ${res.document.chunkCount} chunks with fresh embeddings.`,
      });
    } catch (err) {
      await onRefresh();
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Document processing failed.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingDoc) return;
    setDeletingBusy(true);
    setFeedback(null);
    try {
      const res = await api.deleteDocument(deletingDoc.id);
      if (inspectDoc?.id === deletingDoc.id) {
        setInspectDoc(null);
        setInspectChunks([]);
      }
      await onRefresh();
      setFeedback({
        type: 'success',
        message: `Removed "${deletingDoc.originalName}" and deleted ${res.vectorsRemoved} vector records.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to delete document.',
      });
    } finally {
      setDeletingBusy(false);
      setDeletingDoc(null);
    }
  };

  const handleInspectChunks = async (doc: DocumentRecord) => {
    setInspectDoc(doc);
    setInspectChunks([]);
    setInspectLoading(true);
    try {
      const res = await api.getDocumentChunks(doc.id);
      setInspectChunks(res.chunks);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to load chunks.',
      });
      setInspectDoc(null);
    } finally {
      setInspectLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F1F38]">My Documents</h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Upload PDF, DOCX, or TXT files. Each file is extracted, cleaned, chunked, and embedded
          into the vector database without creating duplicates when reprocessed.
        </p>
        <p className="mt-2 text-xs text-[#64748B]">
          Indexed documents:{' '}
          <span className="font-mono font-medium tabular-nums text-[#0F1F38]">
            {summary.indexedDocuments}
          </span>
          <span className="mx-2" aria-hidden="true">·</span>
          Total stored chunks:{' '}
          <span className="font-mono font-medium tabular-nums text-[#0F1F38]">
            {summary.totalChunks}
          </span>
        </p>
      </div>

      <UploadDropzone
        uploading={uploading}
        maxUploadMb={maxUploadMb}
        onFilesSelected={handleFilesSelected}
        onValidationError={(msg) => setFeedback({ type: 'error', message: msg })}
      />

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
        {documents.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#64748B]">
            Your document library is empty. Upload one or more files above to get started.
          </div>
        ) : (
          <table className="w-full min-w-[740px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="px-4 py-3">Document name</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3 text-right">Pages</th>
                <th className="px-4 py-3 text-right">Chunks</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {documents.map((doc) => {
                const isProcessing = processingId === doc.id || doc.status === 'processing';
                return (
                  <tr key={doc.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3">
                      <div className="max-w-[280px] truncate font-medium text-[#0F1F38]">
                        {doc.originalName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        {doc.extension.slice(1).toUpperCase()}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        Uploaded {formatRelativeDate(doc.uploadedAt)}
                      </div>
                      {doc.errorMessage && (
                        <p className="mt-1 max-w-[320px] text-xs text-[#B91C1C]">
                          {doc.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#475569] whitespace-nowrap">
                      {formatBytes(doc.sizeBytes)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                      {doc.pageCount ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                      {doc.chunkCount}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          doc.status === 'processed'
                            ? 'font-medium text-[#15803D]'
                            : doc.status === 'error'
                            ? 'font-medium text-[#B91C1C]'
                            : 'text-[#475569]'
                        }
                      >
                        {isProcessing ? 'Processing...' : statusLabel(doc.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                        {doc.status === 'processed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenChatWithDoc(doc.id)}
                              title="Chat with this document"
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF]"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Chat
                            </button>
                            <button
                              type="button"
                              onClick={() => handleInspectChunks(doc)}
                              title="Inspect extracted chunks"
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Chunks
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleReprocess(doc)}
                          title="Re-run extraction, chunking, and embedding"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
                          {doc.status === 'processed' ? 'Reprocess' : 'Process'}
                        </button>
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => setDeletingDoc(doc)}
                          title="Delete document and vectors"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {inspectDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1F38]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chunk-modal-title"
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-lg border border-[#E2E8F0] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="min-w-0">
                <h2 id="chunk-modal-title" className="truncate text-base font-semibold text-[#0F1F38]">
                  Stored chunks: {inspectDoc.originalName}
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {inspectChunks.length} indexed chunks · {inspectDoc.embeddingModel || 'gemini-embedding-2'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#475569] hover:bg-[#F1F5F9]"
                aria-label="Close chunk viewer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {inspectLoading ? (
                <p className="py-8 text-center text-sm text-[#64748B]">Loading chunks...</p>
              ) : inspectChunks.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#64748B]">
                  No indexed chunks found for this document.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0]">
                  {inspectChunks.map((chunk) => (
                    <div key={chunk.id} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                        <span className="font-medium text-[#0F1F38]">
                          {formatLocation(chunk.pageNumber, chunk.chunkIndex)}
                          <span className="mx-1.5 text-[#94A3B8]">·</span>
                          <span className="font-mono">Chunk #{chunk.chunkIndex + 1}</span>
                        </span>
                        <span className="font-mono tabular-nums">{chunk.charCount} chars</span>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">
                        {chunk.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deletingDoc)}
        title="Delete document?"
        description={
          deletingDoc
            ? `This removes "${deletingDoc.originalName}" and deletes all ${deletingDoc.chunkCount} associated vector records from the database.`
            : ''
        }
        confirmLabel="Delete document"
        destructive
        busy={deletingBusy}
        onCancel={() => setDeletingDoc(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
