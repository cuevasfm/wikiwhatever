import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getShareLinkByToken, shareLinkStatus, registerShareView } from '@/lib/db';
import { readMdFile } from '@/lib/vault-loader';
import { transformWikilinks, parseDocument } from '@/lib/markdown-utils';

export const dynamic = 'force-dynamic';

// Endpoint PÚBLICO (sin sesión). Sirve un documento compartido por su token.
// Devuelve siempre 200 con un campo `status` para que la página pública
// pueda mostrar un mensaje claro cuando el enlace venció o fue revocado.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;

  const link = getShareLinkByToken(token);
  if (!link) {
    return NextResponse.json({ status: 'not_found' }, { status: 404 });
  }

  const status = shareLinkStatus(link);
  if (status !== 'active') {
    return NextResponse.json({ status, expires_at: link.expires_at });
  }

  let title: string | null = null;
  let content: string;
  try {
    const raw = readMdFile(link.doc_path);
    const parsed = parseDocument(raw, link.doc_path);
    title = parsed.title;
    content = transformWikilinks(parsed.content);
  } catch {
    return NextResponse.json({ status: 'not_found' }, { status: 404 });
  }

  // Solo contamos la lectura cuando se entrega contenido real.
  registerShareView(token);

  return NextResponse.json({
    status: 'active',
    title,
    content,
    expires_at: link.expires_at,
  });
}
