import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Search } from 'lucide-react';
import { api } from '../services/api.ts';
import type {
  DocumentRecord,
  RagSettings,
  RetrievalLogEntry,
  RetrieveResponse,
} from '../types/rag.ts';
import { formatLocation, formatRelativeDate } from '../utils/format.ts';

interface RetrievalPageProps {
  documents: DocumentRecord[];
  settings: RagSettings;
  retrievals: RetrievalLogEntry[];
  onRefreshRetrievals: () => Promise<void>;
  onSettingsUpdated: (next: RagSettings) => void;
}

export function RetrievalPage({
  documents,
  settings,
  retrievals,
  onRefreshRetrievals,
  onSettingsUpdated,
}: RetrievalPageProps) {
  const [query, setQuery] = useState('');
  const [topK, setTopK] = useState(settings.topK);
  const [threshold, setThreshold] = useState(settings.similarityThreshold);
  const [docId, setDocId] = useState('all');
  const [searching, setSearching] = useState(false);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [result, setResult] = useState<RetrieveResponse | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const processedDocs = documents.filter((d) => d.status === 'processed');

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || searching) return;
    setFeedback(null);
    setSearching(true);
    try {
      const res = await api.retrieveChunks({
        query: trimmed,
        topK,
        similarityThreshold: threshold,
        documentIds: docId === 'all' ? undefined : [docId],
      });
      setResult(res);
      await onRefreshRetrievals();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Retrieval test failed.',
      });
    } finally {
      setSearching(false);
    }
  };

  const handleSaveAsDefault = async () => {
    setFeedback(null);
    setSavingDefaults(true);
    try {
      const res = await api.updateSettings({ topK, similarityThreshold: threshold });
      onSettingsUpdated(res.settings);
      setFeedback({
        type: 'success',
        message: `Saved defaults: Top-K = ${res.settings.topK}, similarity threshold = ${res.settings.similarityThreshold.toFixed(2)}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save defaults.',
      });
    } finally {
      setSavingDefaults(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F1F38]">
          Retrieval Details
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#475569]">
          Test semantic cosine similarity search against your vector index, inspect chunk scores,
          and tune Top-K and similarity threshold to filter out irrelevant passages.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="space-y-5 rounded-lg border border-[#E2E8F0] bg-white p-5 sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <label htmlFor="retrieval-query" className="block text-xs font-medium text-[#334155]">
              Search query
            </label>
            <input
              id="retrieval-query"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter a question or phrase to inspect matching chunks..."
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F1F38] placeholder:text-[#94A3B8] focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label htmlFor="retrieval-doc" className="block text-xs font-medium text-[#334155]">
              Document filter
            </label>
            <select
              id="retrieval-doc"
              value={docId}
              onChange={(e) => setDocId(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F1F38] focus:border-[#2563EB]"
            >
              <option value="all">All indexed documents ({processedDocs.length})</option>
              {processedDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.originalName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="retrieval-topk" className="font-medium text-[#334155]">
                Top-K retrieved chunks
              </label>
              <span className="font-mono font-medium tabular-nums text-[#0F1F38]">{topK}</span>
            </div>
            <input
              id="retrieval-topk"
              type="range"
              min={1}
              max={15}
              step={1}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="mt-2 w-full accent-[#2563EB]"
            />
            <p className="mt-1 text-xs text-[#64748B]">
              Maximum candidate chunks returned from cosine similarity search.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="retrieval-threshold" className="font-medium text-[#334155]">
                Similarity threshold
              </label>
              <span className="font-mono font-medium tabular-nums text-[#0F1F38]">
                {threshold.toFixed(2)}
              </span>
            </div>
            <input
              id="retrieval-threshold"
              type="range"
              min={0}
              max={0.95}
              step={0.05}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="mt-2 w-full accent-[#2563EB]"
            />
            <p className="mt-1 text-xs text-[#64748B]">
              Chunks scoring below this value are filtered out before prompting Gemini.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={!query.trim() || searching || processedDocs.length === 0}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap"
          >
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Run retrieval test
          </button>

          <button
            type="button"
            disabled={savingDefaults}
            onClick={handleSaveAsDefault}
            className="min-h-[40px] rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap"
          >
            {savingDefaults ? 'Saving...' : 'Save as chat defaults'}
          </button>
        </div>
      </form>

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

      {result && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-[#0F1F38]">
              Latest retrieval results
            </h2>
            <p className="text-xs text-[#64748B]">
              Passed threshold:{' '}
              <span className="font-mono font-medium tabular-nums text-[#0F1F38]">
                {result.matchedChunks.length}
              </span>
              {' / '}
              <span className="font-mono tabular-nums">{result.allCandidates.length}</span>{' '}
              candidates
              <span className="mx-1.5" aria-hidden="true">·</span>
              Searched{' '}
              <span className="font-mono tabular-nums">{result.totalSearched}</span> chunks
            </p>
          </div>

          {result.allCandidates.length === 0 ? (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
              No chunks were found in the selected document scope.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
              {result.allCandidates.map((chunk, idx) => {
                const pct = Math.max(0, Math.min(100, Math.round(chunk.similarity * 100)));
                return (
                  <div key={chunk.id} className="p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="text-sm font-medium text-[#0F1F38]">
                        {idx + 1}. {chunk.documentName}
                        <span className="mx-1.5 text-[#94A3B8]">·</span>
                        <span className="font-normal text-[#475569]">
                          {formatLocation(chunk.pageNumber, chunk.chunkIndex)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="font-mono font-medium tabular-nums text-[#0F1F38]">
                          Score {chunk.similarity.toFixed(4)}
                        </span>
                        <span
                          className={
                            chunk.aboveThreshold
                              ? 'font-medium text-[#15803D]'
                              : 'font-medium text-[#B45309]'
                          }
                        >
                          {chunk.aboveThreshold ? 'Included' : 'Filtered out'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded bg-[#F1F5F9]">
                      <div
                        className={`h-full rounded ${
                          chunk.aboveThreshold ? 'bg-[#2563EB]' : 'bg-[#CBD5E1]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">
                      {chunk.text}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#0F1F38]">Recent retrieval history</h2>
        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
          {retrievals.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#64748B]">
              No retrieval queries recorded yet. Ask a question in Chat or run a test above.
            </div>
          ) : (
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="px-4 py-3">Search query</th>
                  <th className="px-4 py-3 text-right">Top-K</th>
                  <th className="px-4 py-3 text-right">Threshold</th>
                  <th className="px-4 py-3 text-right">Matched</th>
                  <th className="px-4 py-3 text-right">Top score</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {retrievals.map((entry) => {
                  const topScore = entry.chunks[0]?.similarity;
                  return (
                    <tr key={entry.id} className="hover:bg-[#F8FAFC]">
                      <td className="max-w-[300px] truncate px-4 py-3 text-[#0F1F38]">
                        {entry.query}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                        {entry.topK}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                        {entry.similarityThreshold.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#0F1F38]">
                        {entry.matchedCount}/{entry.chunks.length}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                        {typeof topScore === 'number' ? topScore.toFixed(3) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-[#64748B] whitespace-nowrap">
                        {formatRelativeDate(entry.timestamp)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
