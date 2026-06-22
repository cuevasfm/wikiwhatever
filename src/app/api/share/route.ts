import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { readMdFile } from '@/lib/vault-loader';
import {
  createShareLink, getAllShareLinks, getShareLinksForPath,
  getShareLinkByToken, revokeShareLink, shareLinkStatus, logActivity,
} from '@/lib/db';
import { generateShareToken, getMaxShareDays, getPublicBaseUrl, resolveExpiresAt } from '@/lib/share';

export const dynamic = 'force-dynamic';

function withStatusAndUrl(req: NextRequest, links: ReturnType<typeof getAllShareLinks>) {
  const base = getPublicBaseUrl(req.url);
  return links.map((l) => ({
    ...l,
    status: shareLinkStatus(l),
    url: `${base}/shared/${l.token}`,
  }));
}

// Lista enlaces compartidos. Sin ?path devuelve todos (panel de control);
// con ?path devuelve solo los de ese documento.
export async function GET(req: NextRequest) {
  const { error } = await requirePermission('share');
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const path = searchParams.get('path');
  const links = path ? getShareLinksForPath(path) : getAllShareLinks();

  return NextResponse.json({
    links: withStatusAndUrl(req, links),
    maxDays: getMaxShareDays(),
  });
}

// Crea un nuevo enlace compartido para un documento.
export async function POST(req: NextRequest) {
  const { error, session } = await requirePermission('share');
  if (error) return error;

  let body: { path?: string; days?: number; expiresAt?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Cuerpo de la petición inválido' }, { status: 400 });
  }

  const { path, days, expiresAt } = body;
  if (!path) return NextResponse.json({ error: 'path es requerido' }, { status: 400 });
  if (path.includes('..')) return NextResponse.json({ error: 'Ruta inválida' }, { status: 400 });

  // Verifica que el documento exista antes de crear el enlace.
  try { readMdFile(path); } catch {
    return NextResponse.json({ error: 'El documento no existe' }, { status: 404 });
  }

  const resolved = resolveExpiresAt({ days, expiresAt });
  if (!resolved.ok) return NextResponse.json({ error: resolved.error }, { status: 400 });

  const token = generateShareToken();
  const record = createShareLink(token, path, session!.user.email!, resolved.value);
  logActivity(session!.user.email!, 'share', path, { token, expires_at: resolved.value });

  const base = getPublicBaseUrl(req.url);
  return NextResponse.json({
    link: { ...record, status: shareLinkStatus(record), url: `${base}/shared/${token}` },
    capped: resolved.capped,
  });
}

// Revoca un enlace (lo deja en el historial pero ya no es accesible).
export async function DELETE(req: NextRequest) {
  const { error, session } = await requirePermission('share');
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const token = searchParams.get('token');
  if (!token) return NextResponse.json({ error: 'token es requerido' }, { status: 400 });

  const link = getShareLinkByToken(token);
  if (!link) return NextResponse.json({ error: 'Enlace no encontrado' }, { status: 404 });

  revokeShareLink(token);
  logActivity(session!.user.email!, 'share_revoke', link.doc_path, { token });
  return NextResponse.json({ success: true });
}
