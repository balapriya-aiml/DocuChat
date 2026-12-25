import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api.ts';
import type { ModelOption, RagSettings } from '../types/rag.ts';

interface SettingsPageProps {
  settings: RagSettings;
  availableModels: ModelOption[];
  embeddingModel: string;
  onSettingsUpdated: (next: RagSettings) => void;
}

export function SettingsPage({
  settings,
  availableModels,
  embeddingModel,
  onSettingsUpdated,
}: SettingsPageProps) {
  const [chunkSize, setChunkSize] = useState(settings.chunkSize);
  const [chunkOverlap, setChunkOverlap] = useState(settings.chunkOverlap);
  const [topK, setTopK] = useState(settings.topK);
  const [similarityThreshold, setSimilarityThreshold] = useState(settings.similarityThreshold);
  const [model, setModel] = useState(settings.model);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    setChunkSize(settings.chunkSize);
    setChunkOverlap(settings.chunkOverlap);
    setTopK(settings.topK);
    setSimilarityThreshold(settings.similarityThreshold);
    setModel(settings.model);
  }, [settings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (chunkOverlap >= chunkSize) {
      setFeedback({
        type: 'error',
        message: 'Chunk overlap must be smaller than chunk size.',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateSettings({
        chunkSize,
        chunkOverlap,
        topK,
        similarityThreshold,
        model,
      });
      onSettingsUpdated(res.settings);
      setFeedback({
        type: 'success',
        message: 'RAG settings saved and applied to future processing and queries.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F1F38]">Settings</h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Configure how documents are split into chunks, how many passages are retrieved during
          semantic search, and which Gemini model generates grounded answers.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-lg border border-[#E2E8F0] bg-white p-6"
      >
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-[#0F1F38]">Document chunking</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="setting-chunk-size" className="block text-xs font-medium text-[#334155]">
                Chunk size (characters)
              </label>
              <input
                id="setting-chunk-size"
                type="number"
                min={200}
                max={4000}
                step={50}
                value={chunkSize}
                onChange={(e) => setChunkSize(Number(e.target.value))}
                className="mt-1.5 min-h-[40px] w-full rounded-md border border-[#CBD5E1] px-3 font-mono text-sm tabular-nums text-[#0F1F38] focus:border-[#2563EB]"
              />
              <p className="mt-1 text-xs text-[#64748B]">Recommended: 600–1200 characters.</p>
            </div>

            <div>
              <label htmlFor="setting-overlap" className="block text-xs font-medium text-[#334155]">
                Chunk overlap (characters)
              </label>
              <input
                id="setting-overlap"
                type="number"
                min={0}
                max={1500}
                step={25}
                value={chunkOverlap}
                onChange={(e) => setChunkOverlap(Number(e.target.value))}
                className="mt-1.5 min-h-[40px] w-full rounded-md border border-[#CBD5E1] px-3 font-mono text-sm tabular-nums text-[#0F1F38] focus:border-[#2563EB]"
              />
              <p className="mt-1 text-xs text-[#64748B]">Preserves context across boundaries.</p>
            </div>
          </div>
          <p className="text-xs text-[#64748B]">
            Note: Chunk size and overlap changes apply to newly uploaded documents or when you
            click Reprocess on an existing document.
          </p>
        </section>

        <div className="border-t border-[#E2E8F0]" />

        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-[#0F1F38]">Semantic retrieval</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="setting-topk" className="font-medium text-[#334155]">
                  Top-K retrieval value
                </label>
                <span className="font-mono font-medium tabular-nums text-[#0F1F38]">{topK}</span>
              </div>
              <input
                id="setting-topk"
                type="range"
                min={1}
                max={15}
                step={1}
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
                className="mt-2 w-full accent-[#2563EB]"
              />
              <p className="mt-1 text-xs text-[#64748B]">
                Number of top matching chunks passed to the model.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="setting-threshold" className="font-medium text-[#334155]">
                  Similarity threshold
                </label>
                <span className="font-mono font-medium tabular-nums text-[#0F1F38]">
                  {similarityThreshold.toFixed(2)}
                </span>
              </div>
              <input
                id="setting-threshold"
                type="range"
                min={0}
                max={0.95}
                step={0.05}
                value={similarityThreshold}
                onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
                className="mt-2 w-full accent-[#2563EB]"
              />
              <p className="mt-1 text-xs text-[#64748B]">
                Minimum cosine similarity required to include a chunk.
              </p>
            </div>
          </div>
        </section>

        <div className="border-t border-[#E2E8F0]" />

        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-[#0F1F38]">Gemini model configuration</h2>
          <div>
            <label htmlFor="setting-model" className="block text-xs font-medium text-[#334155]">
              Answer generation model
            </label>
            <select
              id="setting-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="mt-1.5 min-h-[40px] w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F1F38] focus:border-[#2563EB]"
            >
              {availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            {availableModels.find((m) => m.id === model)?.description && (
              <p className="mt-1 text-xs text-[#64748B]">
                {availableModels.find((m) => m.id === model)?.description}
              </p>
            )}
          </div>

          <div className="rounded-md bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
            Embedding model: <span className="font-mono font-medium text-[#0F1F38]">{embeddingModel}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            API credentials are managed server-side via environment variables.
          </div>
        </section>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 rounded-md border px-4 py-3 text-sm ${
              feedback.type === 'error'
                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              setChunkSize(800);
              setChunkOverlap(150);
              setTopK(4);
              setSimilarityThreshold(0.55);
              setModel('gemini-helium');
              setFeedback(null);
            }}
            className="min-h-[40px] rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
          >
            Reset defaults
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] rounded-md bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
