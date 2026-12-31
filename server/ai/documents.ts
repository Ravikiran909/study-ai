export interface DocumentChunk {
  index: number;
  text: string;
}

export async function extractDocumentText(
  buffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<{ text: string; pages: number; fileType: 'pdf' | 'docx' | 'txt' }> {
  const lower = originalName.toLowerCase();

  if (mimeType === 'text/plain' || lower.endsWith('.txt')) {
    const text = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
    return { text, pages: Math.max(1, Math.ceil(text.length / 2500)), fileType: 'txt' };
  }

  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lower.endsWith('.docx')
  ) {
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value || '').replace(/\r\n/g, '\n').trim();
    return { text, pages: Math.max(1, Math.ceil(text.length / 2500)), fileType: 'docx' };
  }

  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    const mod = (await import('pdf-parse')) as unknown as {
      default?:
        | ((buf: Buffer) => Promise<{ text: string; numpages: number }>)
        | { PDFParse?: new (opts: { data: Buffer }) => { getText: () => Promise<{ text: string; total: number }>; destroy?: () => Promise<void> } };
      PDFParse?: new (opts: { data: Buffer }) => { getText: () => Promise<{ text: string; total: number }>; destroy?: () => Promise<void> };
    };

    if (typeof mod.default === 'function') {
      const result = await mod.default(buffer);
      return { text: (result.text || '').trim(), pages: result.numpages || 1, fileType: 'pdf' };
    }
    const PDFParseClass = mod.PDFParse || (typeof mod.default === 'object' && mod.default?.PDFParse);
    if (PDFParseClass) {
      const parser = new PDFParseClass({ data: buffer });
      const result = await parser.getText();
      if (parser.destroy) {
        await parser.destroy().catch(() => {});
      }
      return { text: (result.text || '').trim(), pages: result.total || 1, fileType: 'pdf' };
    }
    throw new Error('PDF parser module unavailable.');
  }

  throw new Error('Unsupported file format. Please upload PDF, DOCX, or TXT.');
}

export function chunkDocument(text: string, chunkSize = 1800, overlap = 250): DocumentChunk[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chunks: DocumentChunk[] = [];
  let start = 0;
  let index = 1;
  while (start < clean.length && index <= 40) {
    const end = Math.min(clean.length, start + chunkSize);
    chunks.push({ index, text: clean.slice(start, end) });
    if (end >= clean.length) break;
    start = Math.max(0, end - overlap);
    index += 1;
  }
  return chunks;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'what', 'when', 'where', 'which', 'have', 'does', 'about', 'into', 'your', 'explain', 'give', 'more', 'some',
]);

export function retrieveRelevantChunks(
  chunks: DocumentChunk[],
  query: string,
  maxChunks = 5
): DocumentChunk[] {
  if (chunks.length <= maxChunks) return chunks;
  const terms = Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    )
  );
  if (terms.length === 0) return chunks.slice(0, maxChunks);

  const scored = chunks.map((chunk) => {
    const lc = chunk.text.toLowerCase();
    let score = 0;
    for (const term of terms) {
      let idx = lc.indexOf(term);
      while (idx !== -1) {
        score += 1;
        idx = lc.indexOf(term, idx + term.length);
      }
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score || a.chunk.index - b.chunk.index);
  return scored
    .slice(0, maxChunks)
    .map((s) => s.chunk)
    .sort((a, b) => a.index - b.index);
}
