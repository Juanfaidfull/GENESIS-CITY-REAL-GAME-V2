import { useEffect, useState, type CSSProperties } from 'react';
import { WEAPONS, WeaponId } from '../game/types';
import { SHOP_ORDER } from '../game/gunShop';

/**
 * Armería en vista de cámara. Solo lo necesario sobre la pantalla:
 * nombre del arma arriba, flechas grises a los costados, botón amarillo abajo y cerrar.
 * La cámara del juego hace el resto (va frente a cada arma).
 */
export function ShopModal({
  owned,
  index,
  closing,
  onStep,
  onTake,
  onClose,
}: {
  owned: string;
  index: number;
  closing: boolean;
  onStep: (dir: -1 | 1) => void;
  onTake: (id: WeaponId) => void;
  onClose: () => void;
}) {
  const have = owned.split(',');
  const id = SHOP_ORDER[index];
  const mine = have.includes(id);
  // Fundido de entrada (al montar) y de salida (al cerrar).
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(true), 30);
    return () => window.clearTimeout(t);
  }, []);
  const visible = shown && !closing;

  const arrow = (side: 'left' | 'right'): CSSProperties => ({
    position: 'absolute',
    top: '50%',
    marginTop: -36,
    [side]: 'max(16px, env(safe-area-inset-' + side + '))',
    width: 64,
    height: 72,
    borderRadius: 14,
    border: '3px solid #15151a',
    background: '#8b8f98',
    color: '#fff',
    fontSize: 48,
    lineHeight: 1,
    fontWeight: 700,
    pointerEvents: 'auto',
    touchAction: 'none',
  });

  return (
    <div
      role="dialog"
      aria-label="Armería"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 30,
        color: '#fff',
        pointerEvents: 'none',
        opacity: visible ? 1 : 0,
        transition: 'opacity 0.36s ease',
      }}
    >
      <h2
        style={{
          position: 'absolute',
          top: 12,
          left: 0,
          right: 0,
          margin: 0,
          textAlign: 'center',
          fontSize: 'clamp(22px, 7vh, 40px)',
          fontWeight: 900,
          letterSpacing: 1,
          textShadow: '0 3px 0 #000',
        }}
      >
        {WEAPONS[id].name}
      </h2>

      <button
        type="button"
        aria-label="Cerrar"
        onClick={onClose}
        style={{
          position: 'absolute',
          top: 12,
          right: 16,
          width: 44,
          height: 44,
          borderRadius: 14,
          border: '3px solid #15151a',
          background: '#d92c45',
          color: '#fff',
          fontSize: 20,
          fontWeight: 900,
          pointerEvents: 'auto',
          touchAction: 'none',
        }}
      >
        ✕
      </button>

      <button type="button" aria-label="Anterior" onClick={() => onStep(-1)} style={arrow('left')}>
        ‹
      </button>
      <button type="button" aria-label="Siguiente" onClick={() => onStep(1)} style={arrow('right')}>
        ›
      </button>

      <button
        type="button"
        onClick={() => onTake(id)}
        disabled={closing}
        style={{
          position: 'absolute',
          bottom: 'max(14px, env(safe-area-inset-bottom))',
          left: '50%',
          transform: 'translateX(-50%)',
          minWidth: 220,
          padding: '12px 18px',
          borderRadius: 14,
          border: '3px solid #15133d',
          background: mine ? '#8b8f98' : '#ffd23a',
          color: '#15133d',
          fontSize: 18,
          fontWeight: 800,
          pointerEvents: 'auto',
          touchAction: 'none',
        }}
      >
        {mine ? 'Equipar' : 'Comprar'}
      </button>
    </div>
  );
}
