'use client';

import { use, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';

type ShareStatus = 'active' | 'expired' | 'revoked' | 'not_found';

interface ShareData {
  status: ShareStatus;
  title?: string | null;
  content?: string;
  expires_at?: string;
}

function formatDate(iso?: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso.replace(' ', 'T') + (iso.includes('T') ? '' : 'Z'));
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleString('es', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [data, setData] = useState<ShareData | null>(null);
  const [loading, setLoading] = useState(true);
  const fetched = useRef(false);

  useEffect(() => {
    // Evita doble conteo de lectura en React StrictMode (dev).
    if (fetched.current) return;
    fetched.current = true;

    fetch(`/api/shared/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const json = (await r.json()) as ShareData;
        setData(json);
      })
      .catch(() => setData({ status: 'not_found' }))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <Shell>
        <div style={{
          width: 22, height: 22, border: '2px solid var(--fg-3)',
          borderRightColor: 'transparent', borderRadius: '50%',
          animation: 'wwspin .7s linear infinite',
        }} />
      </Shell>
    );
  }

  if (!data || data.status !== 'active') {
    return <Unavailable status={data?.status ?? 'not_found'} expiresAt={data?.expires_at} />;
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-main)', color: 'var(--fg)' }}>
      {/* Header */}
      <header style={{
        display: 'flex', alignItems: 'center', gap: 12,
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
          <span style={{
            fontWeight: 600, fontSize: 14, letterSpacing: '-0.01em',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{data.title || 'Documento compartido'}</span>
          {data.expires_at && (
            <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>
              Enlace válido hasta el {formatDate(data.expires_at)}
            </span>
          )}
        </div>
      </header>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '40px 24px 80px' }}>
        <div className={`
          prose prose-stone dark:prose-invert max-w-none
          prose-headings:font-semibold prose-headings:tracking-tight
          prose-code:text-sm prose-code:before:content-none prose-code:after:content-none
          prose-pre:bg-[var(--bg-elev)] prose-pre:border prose-pre:border-[var(--border)]
          prose-a:text-[var(--blue)] dark:prose-a:text-[var(--blue)] prose-a:no-underline hover:prose-a:underline
          prose-blockquote:border-l-[var(--border-strong)]
          prose-table:text-sm
        `}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
            components={{
              a: ({ href, children, ...props }) => {
                // Los wikilinks internos no son navegables fuera del vault:
                // se muestran como texto plano.
                if (href?.startsWith('wiki://')) {
                  return <span style={{ color: 'var(--fg)' }}>{children}</span>;
                }
                return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;
              },
            }}
          >
            {data.content ?? ''}
          </ReactMarkdown>
        </div>
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-main)', color: 'var(--fg)', padding: 24,
    }}>
      {children}
    </div>
  );
}

function Unavailable({ status, expiresAt }: { status: ShareStatus; expiresAt?: string }) {
  const messages: Record<ShareStatus, { icon: string; title: string; detail: string }> = {
    expired: {
      icon: '⏳',
      title: 'Este enlace ha vencido',
      detail: expiresAt
        ? `El enlace dejó de estar disponible el ${formatDate(expiresAt)}.`
        : 'El enlace para ver este documento ya no está disponible.',
    },
    revoked: {
      icon: '🚫',
      title: 'Este enlace fue revocado',
      detail: 'Quien lo compartió desactivó el acceso a este documento.',
    },
    not_found: {
      icon: '🔍',
      title: 'Enlace no encontrado',
      detail: 'El enlace es incorrecto o el documento ya no existe.',
    },
    active: { icon: '', title: '', detail: '' },
  };
  const m = messages[status];

  return (
    <Shell>
      <div style={{
        width: '100%', maxWidth: 420, textAlign: 'center',
        background: 'var(--bg-side)', border: '1px solid var(--border)',
        borderRadius: 16, padding: '40px 32px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
      }}>
        <div style={{ fontSize: 44, marginBottom: 16 }}>{m.icon}</div>
        <h1 style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', margin: '0 0 10px', color: 'var(--fg)' }}>
          {m.title}
        </h1>
        <p style={{ fontSize: 14, color: 'var(--fg-2)', margin: 0, lineHeight: 1.6 }}>
          {m.detail}
        </p>
      </div>
    </Shell>
  );
}
