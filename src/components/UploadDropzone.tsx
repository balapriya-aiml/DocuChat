import { useRef, useState, type DragEvent } from 'react';
import { Upload, Loader2 } from 'lucide-react';

interface UploadDropzoneProps {
  uploading: boolean;
  maxUploadMb: number;
  onFilesSelected: (files: File[]) => void;
  onValidationError: (message: string) => void;
  compact?: boolean;
}

const ALLOWED_EXTS = ['.pdf', '.docx', '.txt'];

export function UploadDropzone({
  uploading,
  maxUploadMb,
  onFilesSelected,
  onValidationError,
  compact = false,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const validateAndEmit = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const valid: File[] = [];
    const rejected: string[] = [];
    const maxBytes = maxUploadMb * 1024 * 1024;

    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      const hasValidExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
      if (!hasValidExt) {
        rejected.push(`${file.name}: unsupported format (use PDF, DOCX, or TXT).`);
        continue;
      }
      if (file.size === 0) {
        rejected.push(`${file.name}: file is empty (0 bytes).`);
        continue;
      }
      if (file.size > maxBytes) {
        rejected.push(`${file.name}: exceeds the ${maxUploadMb} MB size limit.`);
        continue;
      }
      valid.push(file);
    }

    if (rejected.length > 0) {
      onValidationError(rejected.join(' '));
    }

    if (valid.length > 0) {
      onFilesSelected(valid);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    validateAndEmit(e.dataTransfer.files);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!uploading) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`rounded-lg border border-dashed transition-colors ${
        dragging
          ? 'border-[#2563EB] bg-[#EFF6FF]'
          : 'border-[#CBD5E1] bg-white hover:border-[#94A3B8]'
      } ${compact ? 'px-5 py-6' : 'px-6 py-10'} text-center`}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        className="hidden"
        onChange={(e) => {
          validateAndEmit(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-[#EFF6FF] text-[#2563EB]">
        {uploading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <Upload className="h-5 w-5" />
        )}
      </div>

      <p className="mt-3 text-sm font-medium text-[#0F1F38]">
        {uploading
          ? 'Uploading, extracting text, and generating embeddings...'
          : 'Drop PDF, DOCX, or TXT files here'}
      </p>
      <p className="mt-1 text-xs text-[#64748B]">
        Up to {maxUploadMb} MB per file · Multiple files supported
      </p>

      <div className="mt-4">
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="min-h-[40px] rounded-md bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
        >
          {uploading ? 'Processing...' : 'Select files'}
        </button>
      </div>
    </div>
  );
}
