'use client';

import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const html = document.documentElement;
    const next = !html.classList.contains('dark');
    html.classList.toggle('dark', next);
    localStorage.setItem('wiki-theme', next ? 'dark' : 'light');
    setIsDark(next);
  }

  return (
    <button
      onClick={toggle}
      title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      style={{
        width: 32, height: 32,
        border: '1px solid var(--border)',
        background: 'var(--bg-elev)',
        borderRadius: 8,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--fg-2)',
        flexShrink: 0,
      }}
    >
      {isDark ? (
        /* Disco lleno — clic para ir a claro */
        <div style={{ width: 15, height: 15, borderRadius: '50%', background: 'currentColor' }} />
      ) : (
        /* Luna creciente — clic para ir a oscuro */
        <div style={{
          width: 15, height: 15, borderRadius: '50%',
          boxShadow: 'inset -4px -2px 0 0 currentColor',
          border: '1.5px solid currentColor',
        }} />
      )}
    </button>
  );
}
