const INGEST_STEPS = [
  { step: '1', title: 'Document Upload', detail: 'PDF, DOCX, TXT' },
  { step: '2', title: 'Text Extraction', detail: 'Clean text + page #' },
  { step: '3', title: 'Chunking', detail: 'Overlapping windows' },
  { step: '4', title: 'Embeddings', detail: 'gemini-embedding-2' },
  { step: '5', title: 'Vector Store', detail: 'Indexed vectors' },
];

const QUERY_STEPS = [
  { step: '6', title: 'User Question', detail: 'Embedded query' },
  { step: '7', title: 'Cosine Search', detail: 'Top-K + threshold' },
  { step: '8', title: 'Prompt Context', detail: 'Passages + metadata' },
  { step: '9', title: 'Gemini LLM', detail: 'Strict grounding' },
  { step: '10', title: 'Cited Answer', detail: 'Sources attached' },
];

export function RagPipelineDiagram() {
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
      <div className="space-y-6">
        <div>
          <p className="text-xs font-medium text-[#475569]">Indexing pipeline (runs once per document)</p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-5">
            {INGEST_STEPS.map((item, idx) => (
              <div key={item.step} className="relative flex items-center gap-2">
                <div className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3">
                  <div className="font-mono text-[11px] font-medium text-[#2563EB]">
                    Step {item.step}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#0F1F38]">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-xs text-[#64748B]">{item.detail}</div>
                </div>
                {idx < INGEST_STEPS.length - 1 && (
                  <span className="hidden text-[#94A3B8] sm:inline" aria-hidden="true">
                    →
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-[#E2E8F0] pt-5">
          <p className="text-xs font-medium text-[#475569]">Query pipeline (runs on every question)</p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-5">
            {QUERY_STEPS.map((item, idx) => (
              <div key={item.step} className="relative flex items-center gap-2">
                <div className="w-full rounded-md border border-[#BFDBFE] bg-[#EFF6FF]/60 px-3 py-3">
                  <div className="font-mono text-[11px] font-medium text-[#1D4ED8]">
                    Step {item.step}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#0F1F38]">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-xs text-[#475569]">{item.detail}</div>
                </div>
                {idx < QUERY_STEPS.length - 1 && (
                  <span className="hidden text-[#94A3B8] sm:inline" aria-hidden="true">
                    →
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
