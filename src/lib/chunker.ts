// Splits a markdown document into overlapping chunks suitable for embedding.
// Strategy: split on H1/H2/H3 headings, then further split large sections
// by paragraph to stay near TARGET_CHARS. Each chunk prefixes its heading
// so the embedding carries the section context even without surrounding text.

const TARGET_CHARS = 2000; // ~500 tokens at ~4 chars/token
const OVERLAP_CHARS = 200;

export interface TextChunk {
  text: string;
  heading: string | null;
  chunkIndex: number;
}

export function chunkDocument(content: string): TextChunk[] {
  const sections = splitByHeadings(content);
  const chunks: TextChunk[] = [];
  let idx = 0;

  for (const { heading, body } of sections) {
    const bodyTrimmed = body.trim();
    if (!bodyTrimmed) continue;

    const bodyChunks = splitBySize(bodyTrimmed, TARGET_CHARS, OVERLAP_CHARS);

    for (const bodyPart of bodyChunks) {
      if (bodyPart.trim().length < 40) continue; // skip near-empty fragments

      const text = heading ? `## ${heading}\n\n${bodyPart}` : bodyPart;
      chunks.push({ text, heading, chunkIndex: idx++ });
    }
  }

  return chunks;
}

interface Section {
  heading: string | null;
  body: string;
}

function splitByHeadings(content: string): Section[] {
  const lines = content.split('\n');
  const sections: Section[] = [];
  let currentHeading: string | null = null;
  let buffer: string[] = [];

  for (const line of lines) {
    const match = line.match(/^(#{1,3})\s+(.+)$/);
    if (match) {
      if (buffer.length > 0) {
        sections.push({ heading: currentHeading, body: buffer.join('\n') });
        buffer = [];
      }
      currentHeading = match[2].trim();
    } else {
      buffer.push(line);
    }
  }

  if (buffer.length > 0) {
    sections.push({ heading: currentHeading, body: buffer.join('\n') });
  }

  return sections.length > 0 ? sections : [{ heading: null, body: content }];
}

function splitBySize(text: string, maxChars: number, overlapChars: number): string[] {
  if (text.length <= maxChars) return [text];

  const paragraphs = text.split(/\n{2,}/);
  const result: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    const candidate = current ? current + '\n\n' + para : para;

    if (candidate.length > maxChars && current.length > 0) {
      result.push(current.trim());
      // Carry the last OVERLAP_CHARS of the previous chunk into the next one
      const tail = current.slice(-overlapChars);
      current = tail + '\n\n' + para;
    } else {
      current = candidate;
    }
  }

  if (current.trim()) result.push(current.trim());
  return result.length > 0 ? result : [text];
}
