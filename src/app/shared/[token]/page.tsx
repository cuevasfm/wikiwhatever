import type { Metadata } from 'next';
import { SharedView } from '@/components/SharedView';
import { getSharedDocMeta } from '@/lib/share-content';
import { getSiteName } from '@/lib/share';

export const dynamic = 'force-dynamic';

// Metadatos para vistas previas de enlaces (WhatsApp, Slack, Twitter, etc.).
// Se renderizan en el servidor porque los crawlers no ejecutan JavaScript.
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const siteName = getSiteName();
  const meta = await getSharedDocMeta(token);

  if (meta.status !== 'active') {
    return {
      title: `Enlace no disponible · ${siteName}`,
      description: 'Este enlace compartido ya no está disponible.',
      robots: { index: false, follow: false },
    };
  }

  const title = meta.title || 'Documento compartido';
  const description = meta.excerpt || `Documento compartido desde ${siteName}.`;

  return {
    title: `${title} · ${siteName}`,
    description,
    // Enlaces privados: no deben indexarse en buscadores (pero las tarjetas
    // de redes sociales sí leen Open Graph).
    robots: { index: false, follow: false },
    openGraph: {
      type: 'article',
      siteName,
      title,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedView token={token} siteName={getSiteName()} />;
}
