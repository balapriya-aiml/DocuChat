export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'processed':
      return 'Indexed';
    case 'processing':
      return 'Processing';
    case 'error':
      return 'Error';
    default:
      return 'Uploaded';
  }
}

export function formatLocation(pageNumber: number | null, chunkIndex: number): string {
  if (pageNumber !== null) {
    return `Page ${pageNumber}`;
  }
  return `Chunk ${chunkIndex + 1}`;
}
