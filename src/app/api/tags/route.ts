import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { getAllTags, getDocumentsByTag } from '@/lib/db';
import { syncTagsFromVault } from '@/lib/vault-loader';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { error } = await requirePermission('view');
  if (error) return error;

  syncTagsFromVault();

  const tag = req.nextUrl.searchParams.get('tag');
  if (tag) {
    return NextResponse.json(getDocumentsByTag(tag));
  }
  return NextResponse.json(getAllTags());
}
