'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { SlashCommandDef } from './slashCommands';

interface Props {
  x: number;
  yBottom: number;
  yTop: number;
  items: SlashCommandDef[];
  selectedIndex: number;
  onSelect: (item: SlashCommandDef) => void;
}

const ITEM_H = 44;
const PADDING = 8;
const GAP = 6;

export function SlashMenuUI({ x, yBottom, yTop, items, selectedIndex, onSelect }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Scroll al ítem activo cuando cambia con el teclado
  useEffect(() => {
    if (!menuRef.current) return;
    const active = menuRef.current.children[selectedIndex] as HTMLElement | undefined;
    active?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (typeof document === 'undefined') return null;

  const MENU_W = 240;
  const MENU_MAX_H = 300;

  // Estimar altura real del menú
  const isEmpty = items.length === 0;
  const estimatedH = isEmpty ? 44 : Math.min(items.length * ITEM_H + PADDING, MENU_MAX_H);

  // Espacio disponible arriba y abajo del cursor
  const spaceBelow = window.innerHeight - yBottom - GAP;
  const spaceAbove = yTop - GAP;

  // Colocar debajo si cabe, si no — arriba; limitar maxHeight al espacio disponible
  const showBelow = spaceBelow >= estimatedH || spaceBelow >= spaceAbove;
  const finalY = showBelow ? yBottom + GAP : yTop - Math.min(estimatedH, spaceAbove) - GAP;
  const maxH = showBelow
    ? Math.min(MENU_MAX_H, Math.max(spaceBelow - 4, ITEM_H))
    : Math.min(MENU_MAX_H, Math.max(spaceAbove - 4, ITEM_H));

  // Evitar que el menú se salga por la derecha
  const adjustedX = Math.min(x, window.innerWidth - MENU_W - 8);

  return createPortal(
    <div
      ref={menuRef}
      className="slash-menu"
      style={{
        position: 'fixed',
        left: adjustedX,
        top: finalY,
        zIndex: 9999,
        width: MENU_W,
        maxHeight: maxH,
        overflowY: 'auto',
        background: 'var(--bg-main)',
        border: '1px solid var(--border-strong)',
        borderRadius: 10,
        boxShadow: '0 8px 24px rgba(0,0,0,0.13), 0 2px 6px rgba(0,0,0,0.08)',
        padding: 4,
        animation: 'wwpop .12s ease',
      }}
    >
      {isEmpty ? (
        <div style={{ padding: '8px 10px', fontSize: 12.5, color: 'var(--fg-3)', textAlign: 'center' }}>
          Sin resultados
        </div>
      ) : (
        items.map((item, i) => (
          <button
            key={item.id}
            onMouseDown={(e) => { e.preventDefault(); onSelect(item); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              width: '100%',
              border: 'none',
              borderRadius: 7,
              padding: '7px 8px',
              cursor: 'pointer',
              textAlign: 'left',
              background: i === selectedIndex ? 'var(--hover)' : 'transparent',
              color: 'var(--fg)',
              transition: 'background 0.06s',
            }}
          >
            {/* Ícono de tipo de bloque */}
            <span style={{
              width: 28, height: 28, borderRadius: 6, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--bg-elev)', border: '1px solid var(--border)',
              fontSize: 10.5, fontWeight: 700,
              fontFamily: "'JetBrains Mono', monospace",
              color: 'var(--fg-2)', letterSpacing: '-0.03em',
            }}>
              {item.icon}
            </span>

            {/* Etiqueta + descripción */}
            <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--fg)', lineHeight: 1.3 }}>
                {item.label}
              </span>
              <span style={{ fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.3 }}>
                {item.desc}
              </span>
            </span>
          </button>
        ))
      )}
    </div>,
    document.body,
  );
}
