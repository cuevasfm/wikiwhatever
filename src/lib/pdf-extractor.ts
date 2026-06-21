// Use the internal lib path to avoid pdf-parse/index.js loading test fixtures
// at module-load time (which fails if the test PDF file isn't available).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
  buffer: Buffer,
  options?: { max?: number }
) => Promise<{ text: string; numpages: number; info: Record<string, string> }>;

export async function extractPdfText(
  buffer: Buffer
): Promise<{ text: string; pages: number; title: string | null }> {
  const data = await pdfParse(buffer);

  const text = data.text
    .replace(/\f/g, '\n\n')      // page breaks → blank lines
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { text, pages: data.numpages, title: data.info?.Title || null };
}

// Wraps extracted PDF text in a minimal markdown document so the rest of
// the pipeline (chunking, embedding, rendering) can treat it uniformly.
export async function pdfBufferToMarkdown(buffer: Buffer, originalFilename: string): Promise<string> {
  const { text, pages, title } = await extractPdfText(buffer);
  const displayTitle = title || originalFilename.replace(/\.pdf$/i, '');

  const frontmatter = [
    '---',
    `title: "${displayTitle.replace(/"/g, "'")}"`,
    `source_type: pdf`,
    `original_filename: "${originalFilename}"`,
    `pages: ${pages}`,
    '---',
  ].join('\n');

  return `${frontmatter}\n\n# ${displayTitle}\n\n${text}`;
}
