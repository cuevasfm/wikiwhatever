import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { SettingsContent } from '@/components/settings/SettingsContent';

export default async function SettingsPage() {
  const session = await auth();
  if (!session) redirect('/login');
  if (!session.user.permissions.includes('manage_users')) redirect('/');

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-main)', color: 'var(--fg)' }}>
      {/* Header */}
      <header style={{
        display: 'flex', alignItems: 'center', gap: 14,
        padding: '14px 24px', borderBottom: '1px solid var(--border)',
        background: 'var(--bg-side)', position: 'sticky', top: 0, zIndex: 10,
      }}>
        <div style={{
          width: 30, height: 30, borderRadius: 8,
          background: 'var(--accent)', color: 'var(--accent-fg)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: "'JetBrains Mono', monospace", fontWeight: 600,
          fontSize: 13, letterSpacing: '-0.04em', flexShrink: 0,
        }}>ww</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontWeight: 600, fontSize: 13.5, letterSpacing: '-0.01em' }}>Wiki Whatever</span>
          <span style={{ fontSize: 10.5, color: 'var(--fg-3)', letterSpacing: '0.01em' }}>Configuración</span>
        </div>

        <div style={{ flex: 1 }} />

        <a href="/" style={{
          display: 'flex', alignItems: 'center', gap: 6,
          fontSize: 12.5, color: 'var(--fg-2)', textDecoration: 'none',
          border: '1px solid var(--border)', borderRadius: 7, padding: '6px 12px', fontWeight: 500,
        }}>
          <span style={{ fontSize: 14 }}>←</span>
          Volver al vault
        </a>
      </header>

      <div style={{ maxWidth: 920, margin: '0 auto', padding: '32px 24px' }}>
        <SettingsContent currentUserEmail={session.user.email} />
      </div>
    </div>
  );
}
