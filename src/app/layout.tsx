import type { Metadata, Viewport } from 'next';
import { SessionProvider } from 'next-auth/react';
import { auth } from '@/auth';
import { ServiceWorkerRegistrar } from '@/components/ServiceWorkerRegistrar';
import { IridescenceLayer } from '@/components/IridescenceLayer';
import './globals.css';
import 'highlight.js/styles/github.css';

function resolveMetadataBase(): URL | undefined {
  const raw = process.env.AUTH_URL?.trim();
  if (!raw) return undefined;
  try { return new URL(raw); } catch { return undefined; }
}

export const metadata: Metadata = {
  // Base usada para resolver URLs absolutas (p.ej. la imagen Open Graph de los
  // enlaces compartidos), necesarias para las vistas previas en WhatsApp/Slack.
  metadataBase: resolveMetadataBase(),
  title: 'Wiki Whatever',
  description: 'Personal wiki with semantic search over Obsidian vaults',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Wiki Whatever' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafaf9' },
    { media: '(prefers-color-scheme: dark)',  color: '#0c0a09' },
  ],
};

const themeInitScript = `(function(){
  var t = localStorage.getItem('wiki-theme');
  if (t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  return (
    <html lang="es" suppressHydrationWarning className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="h-full flex flex-col" style={{ background: 'var(--bg-main)', color: 'var(--fg)' }}>
        <SessionProvider session={session}>
          {children}
        </SessionProvider>
        <IridescenceLayer />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
