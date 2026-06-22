import { ImageResponse } from 'next/og';
import { getSharedDocMeta } from '@/lib/share-content';
import { getSiteName } from '@/lib/share';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const dynamic = 'force-dynamic';

// Tarjeta de marca generada para la vista previa del enlace compartido.
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const siteName = getSiteName();
  const meta = await getSharedDocMeta(token);

  const isActive = meta.status === 'active';
  const title = isActive ? (meta.title || 'Documento compartido') : 'Enlace no disponible';
  const excerpt = isActive
    ? (meta.excerpt || '')
    : 'Este enlace compartido ya no está disponible.';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #0c0a09 0%, #1c1917 100%)',
          padding: '72px 80px',
          color: '#fafaf9',
        }}
      >
        {/* Marca */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: '#fafaf9',
              color: '#0c0a09',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 40,
              fontWeight: 700,
              letterSpacing: '-2px',
            }}
          >
            ww
          </div>
          <div style={{ fontSize: 30, fontWeight: 600, color: '#d6d3d1' }}>{siteName}</div>
        </div>

        {/* Título + extracto */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              fontSize: 64,
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: '-2px',
              // Limita visualmente a ~2 líneas con el alto del contenedor.
              display: 'flex',
              maxHeight: 300,
              overflow: 'hidden',
            }}
          >
            {title}
          </div>
          {excerpt && (
            <div
              style={{
                marginTop: 28,
                fontSize: 30,
                lineHeight: 1.4,
                color: '#a8a29e',
                display: 'flex',
                maxHeight: 130,
                overflow: 'hidden',
              }}
            >
              {excerpt}
            </div>
          )}
        </div>

        {/* Pie */}
        <div style={{ display: 'flex', fontSize: 24, color: '#78716c' }}>
          Documento compartido
        </div>
      </div>
    ),
    { ...size },
  );
}
