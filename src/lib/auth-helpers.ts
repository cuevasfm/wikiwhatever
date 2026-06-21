import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import type { Permission } from '@/lib/db';

export async function requirePermission(permission: Permission) {
  const session = await auth();
  if (!session) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }), session: null };
  }
  if (!session.user.permissions.includes(permission)) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }), session: null };
  }
  return { error: null, session };
}

export async function requireAdmin() {
  const session = await auth();
  if (!session) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }), session: null };
  }
  if (!session.user.permissions.includes('manage_users')) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }), session: null };
  }
  return { error: null, session };
}
