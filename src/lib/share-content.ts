import { cache } from 'react';
import { getShareLinkByToken, shareLinkStatus } from './db';
import { readMdFile } from './vault-loader';
import { parseDocument, markdownToExcerpt } from './markdown-utils';
import type { ShareLinkStatus } from './db';

export interface SharedDocMeta {
  status: ShareLinkStatus | 'not_found';
  docPath: string | null;
  title: string | null;
  excerpt: string | null;
}

// Obtiene los metadatos de un documento compartido SIN registrar una lectura.
// Se usa en generateMetadata y en la imagen Open Graph. Memoizado por request
// con React cache para evitar leer el archivo y consultar la base dos veces.
export const getSharedDocMeta = cache(async (token: string): Promise<SharedDocMeta> => {
  const link = getShareLinkByToken(token);
  if (!link) return { status: 'not_found', docPath: null, title: null, excerpt: null };

  const status = shareLinkStatus(link);
  if (status !== 'active') {
    return { status, docPath: link.doc_path, title: null, excerpt: null };
  }

  try {
    const raw = readMdFile(link.doc_path);
    const parsed = parseDocument(raw, link.doc_path);
    return {
      status: 'active',
      docPath: link.doc_path,
      title: parsed.title,
      excerpt: markdownToExcerpt(parsed.content),
    };
  } catch {
    return { status: 'not_found', docPath: link.doc_path, title: null, excerpt: null };
  }
});
