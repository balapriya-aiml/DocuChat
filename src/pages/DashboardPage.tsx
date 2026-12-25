import { ArrowRight, FileText, Upload } from 'lucide-react';
import type { DocumentRecord, DocumentsSummary, PageRoute } from '../types/rag.ts';
import { formatBytes, formatRelativeDate, statusLabel } from '../utils/format.ts';

interface DashboardPageProps {
  documents: DocumentRecord[];
  summary: DocumentsSummary;
  onNavigate: (page: PageRoute) => void;
  onOpenChatWithDoc: (docId: string) => void;
}

export function DashboardPage({
  documents,
  summary,
  onNavigate,
  onOpenChatWithDoc,
}: DashboardPageProps) {
  const recentDocs = documents.slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F1F38]">
            Welcome to DocuChat
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#475569]">
            Upload your documents, convert them into searchable vector embeddings, and ask
            questions grounded strictly in your files with page-level source citations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('documents')}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
        >
          <Upload className="h-4 w-4" />
          Upload document
        </button>
      </div>

      <section
        aria-label="Workspace summary"
        className="grid grid-cols-2 divide-x divide-y divide-[#E2E8F0] overflow-hidden rounded-lg border border-[#E2E8F0] bg-white lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Uploaded documents</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F1F38]">
            {summary.totalDocuments}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Processed documents</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F1F38]">
            {summary.processedDocuments}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Indexed chunks</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F1F38]">
            {summary.totalChunks}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">Total questions asked</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F1F38]">
            {summary.totalQuestions}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F1F38]">
              Recently uploaded documents
            </h2>
            {documents.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-3 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
            {recentDocs.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-[#F1F5F9] text-[#64748B]">
                  <FileText className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-[#0F1F38]">
                  No documents uploaded yet
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Upload a PDF, DOCX, or TXT file to index it and start asking questions.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('documents')}
                  className="mt-4 min-h-[40px] rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#0F1F38] hover:bg-[#F8FAFC] whitespace-nowrap"
                >
                  Go to My Documents
                </button>
              </div>
            ) : (
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                    <th className="px-4 py-3">Document</th>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3 text-right">Chunks</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {recentDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <div className="max-w-[260px] truncate font-medium text-[#0F1F38]">
                          {doc.originalName}
                        </div>
                        <div className="mt-0.5 text-xs text-[#64748B]">
                          {doc.extension.slice(1).toUpperCase()}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          {formatRelativeDate(doc.uploadedAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#475569] whitespace-nowrap">
                        {formatBytes(doc.sizeBytes)}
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
                          {statusLabel(doc.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {doc.status === 'processed' ? (
                          <button
                            type="button"
                            onClick={() => onOpenChatWithDoc(doc.id)}
                            className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                          >
                            Ask questions
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigate('documents')}
                            className="text-xs font-medium text-[#475569] hover:text-[#0F1F38]"
                          >
                            Manage
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-base font-semibold text-[#0F1F38]">Quick start guide</h2>
          <ol className="mt-3 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
            <li className="p-4">
              <p className="text-sm font-semibold text-[#0F1F38]">1. Upload your files</p>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                Add PDF, DOCX, or TXT files in My Documents. Empty or unsupported files are
                validated automatically.
              </p>
            </li>
            <li className="p-4">
              <p className="text-sm font-semibold text-[#0F1F38]">2. Chunk and embed</p>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                Text is cleaned, split into overlapping chunks with page numbers, and embedded
                using Gemini Embedding 2.
              </p>
            </li>
            <li className="p-4">
              <p className="text-sm font-semibold text-[#0F1F38]">3. Ask grounded questions</p>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                Use Chat With Documents to query specific files or your full library and expand
                Sources to verify every passage.
              </p>
            </li>
            <li className="p-4">
              <p className="text-sm font-semibold text-[#0F1F38]">4. Tune retrieval quality</p>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                Inspect similarity scores in Retrieval Details and adjust Top-K or threshold in
                Settings to filter weak matches.
              </p>
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
}
