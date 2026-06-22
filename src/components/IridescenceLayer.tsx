'use client';

import { useEffect, useRef } from 'react';

// Capa de iridiscencia que sigue al cursor. Actualiza las variables CSS
// --ww-mx / --ww-my con un suavizado (lerp) para un seguimiento fluido, y solo
// se activa en dispositivos con mouse y sin preferencia de movimiento reducido.
export function IridescenceLayer() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const fine = window.matchMedia('(pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || reduced) return;

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight * 0.4;
    let curX = targetX;
    let curY = targetY;
    let raf = 0;
    let running = false;

    const render = () => {
      curX += (targetX - curX) * 0.09;
      curY += (targetY - curY) * 0.09;
      el.style.setProperty('--ww-mx', `${(curX / window.innerWidth) * 100}%`);
      el.style.setProperty('--ww-my', `${(curY / window.innerHeight) * 100}%`);
      if (Math.abs(targetX - curX) > 0.4 || Math.abs(targetY - curY) > 0.4) {
        raf = requestAnimationFrame(render);
      } else {
        running = false;
      }
    };

    const kick = () => {
      if (!running) {
        running = true;
        raf = requestAnimationFrame(render);
      }
    };

    const onMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      kick();
    };

    window.addEventListener('pointermove', onMove, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <div ref={ref} className="ww-iridescence" aria-hidden="true" />;
}
