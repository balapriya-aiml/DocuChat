import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { RetrievedChunk } from '../types/rag.ts';
import { formatLocation } from '../utils/format.ts';

interface SourceDrawerProps {
  sources: RetrievedChunk[];
  defaultOpen?: boolean;
}

export function SourceDrawer({ sources, defaultOpen = false }: SourceDrawerProps) {
  const [open, setOpen] = useState(defaultOpen);

  if (sources.length === 0) return null;

  return (
    <div className="mt-3 border-t border-[#E2E8F0] pt-3">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
        aria-expanded={open}
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>
          Sources ({sources.length} {sources.length === 1 ? 'passage' : 'passages'})
        </span>
      </button>

      {open && (
        <div className="mt-2.5 divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0] bg-[#F8FAFC]">
          {sources.map((src, idx) => (
            <div key={src.id} className="p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#0F1F38]">
                  {idx + 1}. {src.documentName}
                  <span className="mx-1.5 text-[#94A3B8]">·</span>
                  <span className="font-normal text-[#475569]">
                    {formatLocation(src.pageNumber, src.chunkIndex)}
                  </span>
                </span>
                <span className="font-mono tabular-nums text-[#475569]">
                  Similarity {src.similarity.toFixed(3)}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">
                {src.text}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
