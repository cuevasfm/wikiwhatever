import crypto from 'crypto';
import {
  getAllDocuments,
  deleteChunksForDocument,
  insertChunk,
  markDocumentIndexed,
  upsertDocument,
} from './db';
import { readMdFile } from './vault-loader';
import { parseDocument } from './markdown-utils';
import { chunkDocument } from './chunker';
import { embedTexts } from './embedder';
import type { IndexResult } from '@/types';

function sha256(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

// Indexes all documents that are new or whose content has changed since the
// last run. Documents whose hash hasn't changed are skipped to avoid redundant
// API calls.
export async function indexVault(
  onProgress?: (current: number, total: number) => void
): Promise<IndexResult> {
  const documents = getAllDocuments();
  const result: IndexResult = { total: documents.length, indexed: 0, skipped: 0, errors: [] };

  for (let i = 0; i < documents.length; i++) {
    const doc = documents[i];
    onProgress?.(i + 1, documents.length);

    try {
      const raw = readMdFile(doc.path);
      const currentHash = sha256(raw);

      if (doc.indexed_at && doc.hash === currentHash) {
        result.skipped++;
        continue;
      }

      const { content, title, tags } = parseDocument(raw, doc.path);
      const chunks = chunkDocument(content);

      if (chunks.length === 0) {
        result.skipped++;
        continue;
      }

      const embeddings = await embedTexts(chunks.map((c) => c.text));

      deleteChunksForDocument(doc.id);

      for (let j = 0; j < chunks.length; j++) {
        insertChunk(doc.id, chunks[j].chunkIndex, chunks[j].heading, chunks[j].text, embeddings[j]);
      }

      upsertDocument(doc.path, currentHash, title, tags);
      markDocumentIndexed(doc.id);

      result.indexed++;
    } catch (err) {
      result.errors.push(`${doc.path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return result;
}
