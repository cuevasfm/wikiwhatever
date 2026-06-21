import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { SUPER_ADMIN } from '@/auth';
import { getAllUsers, setUserActive, setUserRole, getRoleByName } from '@/lib/db';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return NextResponse.json({ users: getAllUsers() });
}

export async function PATCH(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { email, active, role } = (await req.json()) as {
    email: string; active?: boolean; role?: string;
  };

  if (!email) return NextResponse.json({ error: 'email requerido' }, { status: 400 });
  if (email === SUPER_ADMIN) {
    return NextResponse.json({ error: 'No se puede modificar al administrador principal' }, { status: 403 });
  }

  if (typeof active === 'boolean') setUserActive(email, active);
  if (role) {
    if (!getRoleByName(role)) return NextResponse.json({ error: 'Rol no existe' }, { status: 400 });
    setUserRole(email, role);
  }

  return NextResponse.json({ success: true });
}
