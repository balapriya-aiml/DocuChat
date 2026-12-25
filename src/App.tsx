import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Menu } from 'lucide-react';
import { Sidebar } from './components/Sidebar.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { ChatPage } from './pages/ChatPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { DocumentsPage } from './pages/DocumentsPage.tsx';
import { RetrievalPage } from './pages/RetrievalPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { api } from './services/api.ts';
import type {
  ChatMessage,
  DocumentRecord,
  DocumentsSummary,
  ModelOption,
  PageRoute,
  RagSettings,
  RetrievalLogEntry,
} from './types/rag.ts';

const EMPTY_SUMMARY: DocumentsSummary = {
  totalDocuments: 0,
  processedDocuments: 0,
  indexedDocuments: 0,
  totalChunks: 0,
  totalQuestions: 0,
};

const DEFAULT_SETTINGS: RagSettings = {
  chunkSize: 800,
  chunkOverlap: 150,
  topK: 4,
  similarityThreshold: 0.55,
  model: 'gemini-helium',
};

const DEFAULT_MODELS: ModelOption[] = [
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
];

const PAGE_TITLES: Record<PageRoute, string> = {
  dashboard: 'Dashboard',
  documents: 'My Documents',
  chat: 'Chat With Documents',
  retrieval: 'Retrieval Details',
  settings: 'Settings',
  about: 'About Project',
};

export default function App() {
  const [activePage, setActivePage] = useState<PageRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [summary, setSummary] = useState<DocumentsSummary>(EMPTY_SUMMARY);
  const [settings, setSettings] = useState<RagSettings>(DEFAULT_SETTINGS);
  const [availableModels, setAvailableModels] = useState<ModelOption[]>(DEFAULT_MODELS);
  const [embeddingModel, setEmbeddingModel] = useState('gemini-embedding-2');
  const [maxUploadMb, setMaxUploadMb] = useState(15);
  const [retrievals, setRetrievals] = useState<RetrievalLogEntry[]>([]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('all');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshDocuments = useCallback(async () => {
    const res = await api.getDocuments();
    setDocuments(res.documents);
    setSummary(res.summary);
  }, []);

  const refreshRetrievals = useCallback(async () => {
    const res = await api.getRetrievals();
    setRetrievals(res.retrievals);
  }, []);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const [healthRes, docsRes, settingsRes, retrievalsRes] = await Promise.all([
        api.getHealth(),
        api.getDocuments(),
        api.getSettings(),
        api.getRetrievals(),
      ]);
      setMaxUploadMb(healthRes.maxUploadMb || 15);
      setDocuments(docsRes.documents);
      setSummary(docsRes.summary);
      setSettings(settingsRes.settings);
      setAvailableModels(settingsRes.availableModels);
      setEmbeddingModel(settingsRes.embeddingModel);
      setRetrievals(retrievalsRes.retrievals);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to the DocuChat backend server.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Keep selectedDocId valid if that document gets deleted
  useEffect(() => {
    if (
      selectedDocId !== 'all' &&
      !documents.some((d) => d.id === selectedDocId && d.status === 'processed')
    ) {
      setSelectedDocId('all');
    }
  }, [documents, selectedDocId]);

  const handleOpenChatWithDoc = (docId: string) => {
    setSelectedDocId(docId);
    setActivePage('chat');
  };

  const handleQuestionAnswered = async () => {
    await Promise.all([refreshDocuments(), refreshRetrievals()]);
  };

  return (
    <div className="flex min-h-screen bg-[#F6F8FA] text-[#0F1F38]">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        documentCount={summary.totalDocuments}
        chunkCount={summary.totalChunks}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-md text-[#334155] hover:bg-[#F1F5F9]"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-sm font-semibold text-[#0F1F38] whitespace-nowrap">
            {PAGE_TITLES[activePage]}
          </span>
          <div className="w-10" aria-hidden="true" />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {loadError && (
            <div
              role="alert"
              className="mb-6 flex items-start justify-between gap-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={loadAll}
                className="text-xs font-medium underline whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-4 py-6" aria-busy="true">
              <div className="h-7 w-48 animate-pulse rounded bg-[#E2E8F0]" />
              <div className="h-4 w-96 max-w-full animate-pulse rounded bg-[#E2E8F0]" />
              <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-lg bg-[#E2E8F0]" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activePage === 'dashboard' && (
                <DashboardPage
                  documents={documents}
                  summary={summary}
                  onNavigate={setActivePage}
                  onOpenChatWithDoc={handleOpenChatWithDoc}
                />
              )}

              {activePage === 'documents' && (
                <DocumentsPage
                  documents={documents}
                  summary={summary}
                  maxUploadMb={maxUploadMb}
                  onRefresh={refreshDocuments}
                  onOpenChatWithDoc={handleOpenChatWithDoc}
                />
              )}

              {activePage === 'chat' && (
                <ChatPage
                  documents={documents}
                  settings={settings}
                  messages={messages}
                  onMessagesChange={setMessages}
                  selectedDocId={selectedDocId}
                  onSelectDocId={setSelectedDocId}
                  onNavigate={setActivePage}
                  onQuestionAnswered={handleQuestionAnswered}
                />
              )}

              {activePage === 'retrieval' && (
                <RetrievalPage
                  documents={documents}
                  settings={settings}
                  retrievals={retrievals}
                  onRefreshRetrievals={refreshRetrievals}
                  onSettingsUpdated={setSettings}
                />
              )}

              {activePage === 'settings' && (
                <SettingsPage
                  settings={settings}
                  availableModels={availableModels}
                  embeddingModel={embeddingModel}
                  onSettingsUpdated={setSettings}
                />
              )}

              {activePage === 'about' && <AboutPage />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
