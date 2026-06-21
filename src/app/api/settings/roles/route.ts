import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-helpers';
import { getAllRoles, createRole, updateRolePermissions, updateRoleLabel, deleteRole } from '@/lib/db';
import type { Permission } from '@/lib/db';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return NextResponse.json({ roles: getAllRoles() });
}

export async function POST(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { name, label, permissions } = (await req.json()) as {
    name: string; label: string; permissions: Permission[];
  };

  if (!name?.trim() || !label?.trim()) {
    return NextResponse.json({ error: 'name y label son requeridos' }, { status: 400 });
  }
  // slug: lowercase, sin espacios
  const slug = name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  if (!slug) return NextResponse.json({ error: 'Nombre inválido' }, { status: 400 });

  try {
    const role = createRole(slug, label.trim(), permissions ?? []);
    return NextResponse.json({ role });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error al crear rol' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { name, label, permissions } = (await req.json()) as {
    name: string; label?: string; permissions?: Permission[];
  };

  if (!name) return NextResponse.json({ error: 'name requerido' }, { status: 400 });
  if (name === 'admin') return NextResponse.json({ error: 'El rol admin no se puede modificar' }, { status: 403 });

  try {
    if (label) updateRoleLabel(name, label);
    if (permissions) updateRolePermissions(name, permissions);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { name } = (await req.json()) as { name: string };
  if (!name) return NextResponse.json({ error: 'name requerido' }, { status: 400 });

  try {
    deleteRole(name);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error al eliminar' }, { status: 500 });
  }
}
