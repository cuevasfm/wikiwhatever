import crypto from 'crypto';

// Máximo de días de vigencia para un enlace compartido. Configurable vía
// MAX_SHARE_DAYS (entero de días). Por defecto 90 días.
export function getMaxShareDays(): number {
  const raw = process.env.MAX_SHARE_DAYS;
  const parsed = raw ? parseInt(raw, 10) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return 90;
}

// Genera un token URL-safe imposible de adivinar para el enlace público.
export function generateShareToken(): string {
  return crypto.randomBytes(18).toString('base64url');
}

// Nombre público de la wiki, usado en las vistas previas de enlaces
// (Open Graph / tarjetas). Configurable vía SITE_NAME.
export function getSiteName(): string {
  return process.env.SITE_NAME?.trim() || 'Wiki Whatever';
}

// Determina la URL base pública del sitio para construir el enlace compartido.
// Prefiere AUTH_URL (configurada en producción); si no, usa el origin del request.
export function getPublicBaseUrl(requestUrl: string): string {
  const fromEnv = process.env.AUTH_URL?.trim().replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  return new URL(requestUrl).origin;
}

// Convierte una fecha de vencimiento solicitada (por días o por fecha ISO) en
// un timestamp UTC en formato SQLite 'YYYY-MM-DD HH:MM:SS', acotado al máximo
// configurable. Devuelve null si la entrada es inválida o ya está en el pasado.
export function resolveExpiresAt(
  opts: { days?: number; expiresAt?: string },
  now: Date = new Date(),
): { ok: true; value: string; capped: boolean } | { ok: false; error: string } {
  const maxDays = getMaxShareDays();
  const maxMs = now.getTime() + maxDays * 24 * 60 * 60 * 1000;
  const minMs = now.getTime() + 60 * 1000; // al menos 1 minuto en el futuro

  let targetMs: number;

  if (typeof opts.days === 'number' && Number.isFinite(opts.days)) {
    if (opts.days <= 0) return { ok: false, error: 'El número de días debe ser mayor a 0' };
    targetMs = now.getTime() + opts.days * 24 * 60 * 60 * 1000;
  } else if (opts.expiresAt) {
    const parsed = Date.parse(opts.expiresAt);
    if (!Number.isFinite(parsed)) return { ok: false, error: 'Fecha de vencimiento inválida' };
    targetMs = parsed;
  } else {
    return { ok: false, error: 'Especifica días o una fecha de vencimiento' };
  }

  if (targetMs < minMs) return { ok: false, error: 'La fecha de vencimiento debe ser futura' };

  let capped = false;
  if (targetMs > maxMs) {
    targetMs = maxMs;
    capped = true;
  }

  return { ok: true, value: toSqliteUtc(new Date(targetMs)), capped };
}

function toSqliteUtc(d: Date): string {
  return d.toISOString().slice(0, 19).replace('T', ' ');
}
