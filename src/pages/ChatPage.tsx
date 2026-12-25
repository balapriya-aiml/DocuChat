import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Loader2,
  Send,
  Trash2,
} from 'lucide-react';
import { AnswerText } from '../components/AnswerText.tsx';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { SourceDrawer } from '../components/SourceDrawer.tsx';
import { api } from '../services/api.ts';
import type { ChatMessage, DocumentRecord, PageRoute, RagSettings } from '../types/rag.ts';

interface ChatPageProps {
  documents: DocumentRecord[];
  settings: RagSettings;
  messages: ChatMessage[];
  onMessagesChange: (next: ChatMessage[]) => void;
  selectedDocId: string;
  onSelectDocId: (id: string) => void;
  onNavigate: (page: PageRoute) => void;
  onQuestionAnswered: () => Promise<void>;
}

export function ChatPage({
  documents,
  settings,
  messages,
  onMessagesChange,
  selectedDocId,
  onSelectDocId,
  onNavigate,
  onQuestionAnswered,
}: ChatPageProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const processedDocs = documents.filter((d) => d.status === 'processed');

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    const question = input.trim();
    if (!question || sending || processedDocs.length === 0) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };

    const historyForRequest = messages
      .filter((m) => !m.error)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    const nextMessages = [...messages, userMsg];
    onMessagesChange(nextMessages);
    setInput('');
    setSending(true);

    try {
      const response = await api.askQuestion({
        question,
        history: historyForRequest,
        documentIds: selectedDocId === 'all' ? undefined : [selectedDocId],
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: response.answer,
        timestamp: new Date().toISOString(),
        insufficientInfo: response.insufficientInfo,
        sources: response.sources,
        candidates: response.candidates,
        searchQuery: response.searchQuery,
        modelUsed: response.modelUsed,
      };

      onMessagesChange([...nextMessages, assistantMsg]);
      await onQuestionAnswered();
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        content:
          err instanceof Error
            ? err.message
            : 'Unable to generate an answer right now. Please try again.',
        timestamp: new Date().toISOString(),
        error: true,
      };
      onMessagesChange([...nextMessages, errorMsg]);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] min-h-[540px] flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F1F38]">
            Chat With Documents
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Top-K <span className="font-mono tabular-nums text-[#0F1F38]">{settings.topK}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Threshold{' '}
            <span className="font-mono tabular-nums text-[#0F1F38]">
              {settings.similarityThreshold.toFixed(2)}
            </span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Model <span className="font-mono text-[#0F1F38]">{settings.model}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="doc-scope" className="sr-only">
            Document scope
          </label>
          <select
            id="doc-scope"
            value={selectedDocId}
            onChange={(e) => onSelectDocId(e.target.value)}
            className="min-h-[40px] max-w-[240px] rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0F1F38] focus:border-[#2563EB]"
          >
            <option value="all">All indexed documents ({processedDocs.length})</option>
            {processedDocs.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.originalName}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={messages.length === 0}
            onClick={() => setConfirmClear(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40 whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" />
            Clear chat
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-6">
          {processedDocs.length === 0 ? (
            <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[#F1F5F9] text-[#64748B]">
                <FileText className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-[#0F1F38]">
                No indexed documents yet
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                Upload and process at least one PDF, DOCX, or TXT document before asking questions.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="mt-5 min-h-[40px] rounded-md bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                Upload documents
              </button>
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center text-center">
              <h2 className="text-base font-semibold text-[#0F1F38]">
                Ask a question about your documents
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                Every question is converted into an embedding, matched against your indexed chunks
                using cosine similarity, and answered strictly from the retrieved passages.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {[
                  'Summarize the main points of this document.',
                  'What key dates or figures are mentioned?',
                  'List the main recommendations or conclusions.',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#334155] transition-colors hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
                >
                  {msg.role === 'user' ? (
                    <div className="max-w-[85%] rounded-lg bg-[#2563EB] px-4 py-3 text-[15px] leading-relaxed text-white">
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  ) : (
                    <div
                      className={`w-full max-w-[92%] rounded-lg border px-4 py-3.5 ${
                        msg.error
                          ? 'border-[#FECACA] bg-[#FEF2F2]'
                          : 'border-[#E2E8F0] bg-white'
                      }`}
                    >
                      {msg.error ? (
                        <div className="flex items-start gap-2.5 text-sm text-[#991B1B]">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{msg.content}</span>
                        </div>
                      ) : (
                        <>
                          {msg.insufficientInfo && (
                            <p className="mb-2 text-xs font-medium text-[#B45309]">
                              No matching passage met the grounding criteria.
                            </p>
                          )}
                          <AnswerText content={msg.content} />
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                            <span>
                              {msg.modelUsed ? `Answered by ${msg.modelUsed}` : 'DocuChat'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded px-2 text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F1F38]"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[#15803D]" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                          {msg.sources && msg.sources.length > 0 && (
                            <SourceDrawer sources={msg.sources} />
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="flex items-center gap-2.5 text-sm text-[#475569]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                  <span>Retrieving relevant passages and generating grounded answer...</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={handleSend}
          className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:p-4"
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2.5">
            <label htmlFor="chat-input" className="sr-only">
              Ask a question
            </label>
            <textarea
              id="chat-input"
              rows={2}
              value={input}
              disabled={processedDocs.length === 0 || sending}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                processedDocs.length === 0
                  ? 'Upload and process a document first...'
                  : 'Ask a question about your uploaded documents... (Enter to send)'
              }
              className="flex-1 resize-none rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F1F38] placeholder:text-[#94A3B8] focus:border-[#2563EB] disabled:bg-[#F1F5F9]"
            />
            <button
              type="submit"
              disabled={!input.trim() || processedDocs.length === 0 || sending}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </div>
        </form>
      </div>

      <ConfirmModal
        open={confirmClear}
        title="Clear conversation?"
        description="This clears the messages in the current chat view. Your uploaded documents and indexed vectors remain intact."
        confirmLabel="Clear chat"
        destructive
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          onMessagesChange([]);
          setConfirmClear(false);
        }}
      />
    </div>
  );
}
