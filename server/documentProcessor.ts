import fs from 'fs';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { ExtractedPage, PreparedChunk } from './types.ts';

export function cleanText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractDocumentPages(
  filePath: string,
  extension: '.pdf' | '.docx' | '.txt'
): Promise<{ pages: ExtractedPage[]; pageCount: number | null; totalChars: number }> {
  const buffer = fs.readFileSync(filePath);
  if (buffer.length === 0) {
    throw new Error('The uploaded file is empty.');
  }

  if (extension === '.txt') {
    const raw = buffer.toString('utf8');
    const cleaned = cleanText(raw);
    if (!cleaned) {
      throw new Error('The text file contains no readable content.');
    }
    return {
      pages: [{ pageNumber: 1, text: cleaned }],
      pageCount: 1,
      totalChars: cleaned.length,
    };
  }

  if (extension === '.docx') {
    const result = await mammoth.extractRawText({ buffer });
    const cleaned = cleanText(result.value || '');
    if (!cleaned) {
      throw new Error('No readable text could be extracted from this DOCX file.');
    }
    return {
      pages: [{ pageNumber: null, text: cleaned }],
      pageCount: null,
      totalChars: cleaned.length,
    };
  }

  if (extension === '.pdf') {
    const uint8 = new Uint8Array(buffer);
    const loadingTask = pdfjsLib.getDocument({
      data: uint8,
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    const pdf = await loadingTask.promise;
    const pages: ExtractedPage[] = [];
    let totalChars = 0;

    try {
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        const lines: string[] = [];
        let lastY: number | null = null;
        let currentLine = '';

        for (const item of content.items) {
          if (!('str' in item)) continue;
          const str = item.str;
          const transform = item.transform as number[] | undefined;
          const y = transform && transform.length >= 6 ? Math.round(transform[5]) : null;

          if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
            if (currentLine.trim()) {
              lines.push(currentLine.trim());
            }
            currentLine = str;
          } else {
            currentLine += (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
          }
          if (y !== null) {
            lastY = y;
          }
        }
        if (currentLine.trim()) {
          lines.push(currentLine.trim());
        }

        const cleanedPage = cleanText(lines.join('\n'));
        if (cleanedPage.length > 0) {
          pages.push({ pageNumber: pageNum, text: cleanedPage });
          totalChars += cleanedPage.length;
        }
        page.cleanup();
      }
    } finally {
      await loadingTask.destroy();
    }

    if (pages.length === 0 || totalChars === 0) {
      throw new Error(
        'No selectable text found in this PDF. Scanned image-only PDFs require OCR before uploading.'
      );
    }

    return {
      pages,
      pageCount: pdf.numPages,
      totalChars,
    };
  }

  throw new Error(`Unsupported file extension: ${extension}`);
}

/**
 * Splits extracted pages into overlapping character chunks while keeping sentence/word boundaries
 * clean and preserving page number metadata on every chunk.
 */
export function chunkPages(
  pages: ExtractedPage[],
  chunkSize: number,
  chunkOverlap: number
): PreparedChunk[] {
  const safeSize = Math.max(200, Math.min(4000, Math.round(chunkSize)));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeSize * 0.6), Math.round(chunkOverlap)));

  const chunks: PreparedChunk[] = [];
  let globalIndex = 0;

  for (const page of pages) {
    const text = page.text;
    if (!text) continue;

    if (text.length <= safeSize) {
      chunks.push({
        chunkIndex: globalIndex++,
        pageNumber: page.pageNumber,
        text,
        charCount: text.length,
      });
      continue;
    }

    let start = 0;
    while (start < text.length) {
      let end = Math.min(text.length, start + safeSize);

      // Prefer breaking on a paragraph, sentence, or space near the end of the window
      if (end < text.length) {
        const searchWindowStart = Math.max(start + Math.floor(safeSize * 0.6), start + 1);
        const slice = text.slice(searchWindowStart, end);

        const paraBreak = slice.lastIndexOf('\n\n');
        const sentenceBreak = Math.max(
          slice.lastIndexOf('. '),
          slice.lastIndexOf('? '),
          slice.lastIndexOf('! '),
          slice.lastIndexOf('.\n')
        );
        const lineBreak = slice.lastIndexOf('\n');
        const spaceBreak = slice.lastIndexOf(' ');

        if (paraBreak > 0) {
          end = searchWindowStart + paraBreak + 2;
        } else if (sentenceBreak > 0) {
          end = searchWindowStart + sentenceBreak + 1;
        } else if (lineBreak > 0) {
          end = searchWindowStart + lineBreak + 1;
        } else if (spaceBreak > 0) {
          end = searchWindowStart + spaceBreak + 1;
        }
      }

      const chunkText = text.slice(start, end).trim();
      if (chunkText.length > 0) {
        chunks.push({
          chunkIndex: globalIndex++,
          pageNumber: page.pageNumber,
          text: chunkText,
          charCount: chunkText.length,
        });
      }

      if (end >= text.length) {
        break;
      }

      let nextStart = Math.max(start + 1, end - safeOverlap);
      // Avoid starting the overlapping chunk mid-word when a nearby whitespace exists
      if (nextStart > 0 && nextStart < end && !/\s/.test(text[nextStart - 1])) {
        const nextSpace = text.slice(nextStart, end).search(/\s/);
        if (nextSpace > 0 && nextStart + nextSpace + 1 < end) {
          nextStart = nextStart + nextSpace + 1;
        }
      }
      start = nextStart;
    }
  }

  return chunks;
}
