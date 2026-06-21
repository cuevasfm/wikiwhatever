import { signIn } from '@/auth';
import { AuthError } from 'next-auth';
import { redirect } from 'next/navigation';

type Props = {
  searchParams: Promise<{ error?: string }>;
};

async function handleLogin(formData: FormData) {
  'use server';
  try {
    await signIn('credentials', {
      email: formData.get('email'),
      password: formData.get('password'),
      redirectTo: '/',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect('/login?error=invalid');
    }
    throw error;
  }
}

export default async function LoginPage({ searchParams }: Props) {
  const { error } = await searchParams;

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-main)', padding: 24,
    }}>
      <div style={{
        width: '100%', maxWidth: 380,
        background: 'var(--bg-side)', border: '1px solid var(--border)',
        borderRadius: 16, padding: '36px 32px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 13,
            background: 'var(--accent)', color: 'var(--accent-fg)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: "'JetBrains Mono', monospace", fontWeight: 600,
            fontSize: 20, letterSpacing: '-0.04em', marginBottom: 16,
          }}>ww</div>
          <h1 style={{
            fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em',
            color: 'var(--fg)', margin: '0 0 6px',
          }}>Wiki Whatever</h1>
          <p style={{ fontSize: 13, color: 'var(--fg-3)', margin: 0 }}>
            Acceso privado
          </p>
        </div>

        {/* Error */}
        {error && (
          <div style={{
            marginBottom: 16, padding: '10px 14px',
            background: 'color-mix(in srgb, #ef4444 12%, transparent)',
            border: '1px solid color-mix(in srgb, #ef4444 30%, transparent)',
            borderRadius: 8, fontSize: 13, color: '#ef4444',
            textAlign: 'center',
          }}>
            Email o contraseña incorrectos.
          </div>
        )}

        {/* Form */}
        <form action={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{
              display: 'block', fontSize: 12, fontWeight: 500,
              color: 'var(--fg-2)', marginBottom: 6,
            }}>
              Email
            </label>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              defaultValue={process.env.ADMIN_EMAIL ?? ''}
              style={{
                width: '100%', padding: '9px 12px',
                background: 'var(--bg-main)', border: '1px solid var(--border-strong)',
                borderRadius: 8, fontSize: 14, color: 'var(--fg)',
                outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label style={{
              display: 'block', fontSize: 12, fontWeight: 500,
              color: 'var(--fg-2)', marginBottom: 6,
            }}>
              Contraseña
            </label>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              style={{
                width: '100%', padding: '9px 12px',
                background: 'var(--bg-main)', border: '1px solid var(--border-strong)',
                borderRadius: 8, fontSize: 14, color: 'var(--fg)',
                outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>

          <button
            type="submit"
            style={{
              marginTop: 4,
              width: '100%', padding: '10px 16px',
              background: 'var(--accent)', color: 'var(--accent-fg)',
              border: 'none', borderRadius: 9, cursor: 'pointer',
              fontSize: 14, fontWeight: 600,
            }}
          >
            Iniciar sesión
          </button>
        </form>

        {/* Separador */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          margin: '20px 0 16px',
        }}>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>o</span>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        </div>

        {/* Google — deshabilitado */}
        <button
          disabled
          title="Login con Google no disponible en este momento"
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 10, padding: '11px 16px',
            background: 'var(--bg-main)', border: '1px solid var(--border)',
            borderRadius: 9, cursor: 'not-allowed',
            fontSize: 14, fontWeight: 500,
            color: 'var(--fg-3)', opacity: 0.5,
          }}
        >
          <GoogleIcon />
          Continuar con Google
        </button>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853"/>
      <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
    </svg>
  );
}
