import type { ReactNode } from 'react';

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-[#0F1F38]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="rounded bg-[#F1F5F9] px-1 py-0.5 font-mono text-[13px] text-[#0F1F38]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

/**
 * Safely renders structured assistant responses using React elements only (no raw HTML injection).
 */
export function AnswerText({ content }: { content: string }) {
  const blocks = content.trim().split(/\n{2,}/);

  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-[#1E293B]">
      {blocks.map((block, blockIdx) => {
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        const isBulletList =
          lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l));
        const isNumberedList =
          lines.length > 0 && lines.every((l) => /^\d+[.)]\s+/.test(l));

        if (isBulletList) {
          return (
            <ul key={blockIdx} className="list-disc space-y-1.5 pl-5">
              {lines.map((line, i) => (
                <li key={i}>{renderInline(line.replace(/^[-*•]\s+/, ''), `b-${blockIdx}-${i}`)}</li>
              ))}
            </ul>
          );
        }

        if (isNumberedList) {
          return (
            <ol key={blockIdx} className="list-decimal space-y-1.5 pl-5">
              {lines.map((line, i) => (
                <li key={i}>{renderInline(line.replace(/^\d+[.)]\s+/, ''), `n-${blockIdx}-${i}`)}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={blockIdx} className="whitespace-pre-wrap">
            {renderInline(block, `p-${blockIdx}`)}
          </p>
        );
      })}
    </div>
  );
}
