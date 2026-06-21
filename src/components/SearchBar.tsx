'use client';

import { useState } from 'react';

interface Props {
  onSearch: (query: string) => void;
  isSearching: boolean;
  isIndexed: boolean;
}

export function SearchBar({ onSearch, isSearching, isIndexed }: Props) {
  const [query, setQuery] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim()) onSearch(query.trim());
  }

  return (
    <form onSubmit={handleSubmit}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        background: 'var(--bg-side)', border: '1px solid var(--border-strong)',
        borderRadius: 11, padding: '0 8px 0 14px',
        maxWidth: 760, margin: '0 auto',
        opacity: !isIndexed ? 0.6 : 1,
      }}>
        {/* Lupa */}
        <div style={{ position: 'relative', width: 16, height: 16, flexShrink: 0 }}>
          <div style={{
            width: 16, height: 16, border: '2px solid var(--fg-3)',
            borderRadius: '50%', position: 'relative',
          }} />
          <div style={{
            position: 'absolute', width: 2, height: 6,
            background: 'var(--fg-3)', bottom: -5, right: -2,
            transform: 'rotate(-45deg)', borderRadius: 2,
          }} />
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (query.trim()) onSearch(query.trim()); } }}
          placeholder={isIndexed ? 'Pregunta a tu vault en lenguaje natural…' : 'Carga e indexa un vault para buscar'}
          disabled={!isIndexed || isSearching}
          style={{
            flex: 1, border: 'none', background: 'transparent',
            color: 'var(--fg)', fontSize: 14, padding: '11px 4px',
          }}
        />

        <button
          type="submit"
          disabled={!isIndexed || isSearching || query.trim().length === 0}
          style={{
            width: 36, height: 36, flexShrink: 0, border: 'none',
            borderRadius: 9, background: 'var(--accent)', color: 'var(--accent-fg)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            opacity: (!isIndexed || query.trim().length === 0) ? 0.3 : 1,
          }}
        >
          {isSearching ? (
            <div style={{
              width: 15, height: 15,
              border: '2px solid var(--accent-fg)',
              borderRightColor: 'transparent',
              borderRadius: '50%',
              animation: 'wwspin .7s linear infinite',
            }} />
          ) : (
            <span style={{ fontSize: 16, lineHeight: 1 }}>→</span>
          )}
        </button>
      </div>
    </form>
  );
}
