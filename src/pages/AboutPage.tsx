import { RagPipelineDiagram } from '../components/RagPipelineDiagram.tsx';

const CONCEPTS = [
  {
    title: '1. What is Retrieval-Augmented Generation (RAG)?',
    body: 'Retrieval-Augmented Generation combines information retrieval with a large language model. Instead of asking the model to recall facts purely from its training data, the application first searches your uploaded documents for the most relevant passages and places those passages inside the prompt as factual context.',
  },
  {
    title: '2. Why do LLMs sometimes hallucinate?',
    body: 'Large language models predict plausible next words based on statistical patterns learned during training. When asked about private, recent, or domain-specific files they were never trained on, they may invent convincing-sounding answers. Grounding responses in retrieved passages and enforcing a strict fallback message drastically reduces unsupported claims.',
  },
  {
    title: '3. Why is chunking required?',
    body: 'Long PDFs or reports cannot be effectively searched or stuffed whole into a prompt. Splitting documents into smaller overlapping windows keeps each piece focused on one topic, preserves sentence context across boundaries, and lets retrieval return only the exact paragraphs needed to answer a question—along with accurate page numbers.',
  },
  {
    title: '4. What are embeddings?',
    body: 'An embedding converts text into a fixed-length list of numbers (a vector) that captures its semantic meaning rather than just exact keywords. Sentences with similar ideas produce vectors that point in similar directions in high-dimensional space, even when they use different phrasing.',
  },
  {
    title: '5. What does semantic similarity mean?',
    body: 'DocuChat measures the angle between a question vector and each document chunk vector using cosine similarity, producing a score from -1 to 1. Higher scores indicate closer conceptual meaning. A configurable similarity threshold filters out unrelated chunks before generating an answer.',
  },
  {
    title: '6. What does a vector database do?',
    body: 'A vector database stores chunk embeddings alongside their original text and metadata (filename, page number, chunk index). When a user asks a question, it compares the query embedding against stored vectors to retrieve the Top-K closest matches and supports clean deletion when a document is removed.',
  },
];

export function AboutPage() {
  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F1F38]">About Project</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#475569]">
          DocuChat is a Retrieval-Augmented Generation (RAG) web application designed to help
          users query their own PDF, DOCX, and TXT files accurately while minimizing LLM
          hallucinations through strict context grounding and verifiable source citations.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#0F1F38]">
          End-to-end RAG pipeline
        </h2>
        <RagPipelineDiagram />
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {CONCEPTS.map((item) => (
          <article
            key={item.title}
            className="rounded-lg border border-[#E2E8F0] bg-white p-5"
          >
            <h3 className="text-sm font-semibold text-[#0F1F38]">{item.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">{item.body}</p>
          </article>
        ))}
      </section>

      <section className="rounded-lg border border-[#E2E8F0] bg-white p-6">
        <h2 className="text-base font-semibold text-[#0F1F38]">Hallucination guardrail</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#475569]">
          Before calling Gemini, DocuChat filters retrieved passages using your configured
          similarity threshold. If zero passages pass—or if the model inspects the passages and
          determines the answer is not stated—DocuChat responds with:
        </p>
        <p className="mt-3 rounded-md bg-[#F8FAFC] px-4 py-3 font-mono text-xs text-[#0F1F38]">
          &quot;I couldn&apos;t find sufficient information about this in your uploaded documents.&quot;
        </p>
      </section>
    </div>
  );
}
