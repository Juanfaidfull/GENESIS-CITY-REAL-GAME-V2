import React from 'react';
import { HudSnapshot, WEAPONS } from '../game/types';
import { Icon, PauseGlyph, Slash } from './ui';

interface GameHudProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  wheelOpen: boolean;
  onToggleWeaponWheel: (fromPress?: boolean) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onResetWorld: () => void;
  onTriggerInteract: () => void;
  onTriggerWardrobe: () => void;
}

const SQUARE = 'lp lp-btn cut-8 tone-night w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center';

const BoatGlyph: React.FC<{ className?: string }> = ({ className = 'w-8 h-5' }) => (
  <svg viewBox="0 0 36 22" className={className} aria-hidden="true">
    <path
      d="M3 14L8 19H29L34 12L21 12L17 6H10L12 12H3Z"
      fill="#ffffff"
      stroke="#0b0a1f"
      strokeWidth="2.4"
      strokeLinejoin="round"
      paintOrder="stroke fill"
    />
    <path d="M2 20.5Q9 18.5 17 20.5T34 20.5" fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  showTouchControls,
  wheelOpen,
  onToggleWeaponWheel,
  onTogglePause,
  onToggleMute,
  onResetWorld,
  onTriggerInteract,
  onTriggerWardrobe,
}) => {
  const activeWeapon = WEAPONS[hud.weaponId];
  const inCar = hud.cameraMode === 'third_person_car';
  const inHeli = hud.cameraMode === 'third_person_heli';
  const inBoat = hud.cameraMode === 'third_person_boat';
  const inVehicle = inCar || inHeli || inBoat;

  return (
    // z-20: por encima de MobileControls (z-15), cuyo panel de mirar tapaba el botón de armas
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2 sm:p-4">
      {/* Peripheral damage flash when hit by police gunfire */}
      {hud.playerDamageFlash > 0.02 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none transition-opacity duration-75 bg-[radial-gradient(circle_at_center,transparent_48%,rgba(220,38,38,0.82)_100%)]"
          style={{ opacity: Math.min(0.65, hud.playerDamageFlash * 0.65) }}
        />
      )}

      {/* Sniper tactical telescopic scope overlay when aiming */}
      {!inVehicle && !wheelOpen && hud.weaponId === 'sniper' && hud.aiming && !hud.reloading && (
        <div
          aria-hidden="true"
          data-testid="sniper-scope-overlay"
          className="fixed inset-0 pointer-events-none flex items-center justify-center"
        >
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full"
          >
            <defs>
              <radialGradient id="scopeOcularFade" cx="50%" cy="50%" r="50%">
                <stop offset="88%" stopColor="#05070c" stopOpacity="0" />
                <stop offset="96%" stopColor="#05070c" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#05070c" stopOpacity="0.98" />
              </radialGradient>
              <mask id="scopeApertureMask">
                <rect x="0" y="0" width="1000" height="1000" fill="white" />
                <circle cx="500" cy="500" r="348" fill="black" />
              </mask>
            </defs>
            {/* Outer matte black ocular mask */}
            <rect x="0" y="0" width="1000" height="1000" fill="#05070c" fillOpacity="0.94" mask="url(#scopeApertureMask)" />
            {/* Inner lens edge vignette */}
            <circle cx="500" cy="500" r="350" fill="url(#scopeOcularFade)" stroke="#0b0a1f" strokeWidth="10" />
            <circle cx="500" cy="500" r="344" fill="none" stroke="rgba(167,243,208,0.22)" strokeWidth="1.5" />

            {/* Outer thick duplex stadia posts */}
            <line x1="152" y1="500" x2="360" y2="500" stroke="#090c12" strokeWidth="5.5" />
            <line x1="640" y1="500" x2="848" y2="500" stroke="#090c12" strokeWidth="5.5" />
            <line x1="500" y1="152" x2="500" y2="360" stroke="#090c12" strokeWidth="5.5" />
            <line x1="500" y1="640" x2="500" y2="848" stroke="#090c12" strokeWidth="5.5" />

            {/* Fine inner crosshair hairlines */}
            <line x1="360" y1="500" x2="640" y2="500" stroke="#090c12" strokeWidth="1.6" />
            <line x1="500" y1="360" x2="500" y2="640" stroke="#090c12" strokeWidth="1.6" />

            {/* Mil-dot rangefinder ticks along all 4 axes */}
            {[-120, -90, -60, -30, 30, 60, 90, 120].map((d) => (
              <g key={d}>
                <circle cx={500 + d} cy="500" r="2.6" fill="#090c12" />
                <circle cx="500" cy={500 + d} r="2.6" fill="#090c12" />
              </g>
            ))}

            {/* Illuminated tactical center dot */}
            <circle cx="500" cy="500" r="3.4" fill="#34d399" />
            <circle cx="500" cy="500" r="1.4" fill="#ecfdf5" />
          </svg>
        </div>
      )}

      {/* Center crosshair in first person (hidden when zoomed into sniper optics) */}
      {!inVehicle && !wheelOpen && !(hud.weaponId === 'sniper' && hud.aiming && !hud.reloading) && (
        <div
          aria-hidden="true"
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        >
          {activeWeapon.isFirearm ? (
            <div className={`relative transition-all duration-100 ${hud.aiming ? 'w-2.5 h-2.5' : 'w-6 h-6'}`}>
              <span
                className={`absolute left-1/2 top-0 -translate-x-1/2 w-[2px] ${
                  hud.aiming ? 'h-1 bg-emerald-300' : 'h-1.5 bg-amber-300'
                } shadow-[0_0_2px_#000]`}
              />
              <span
                className={`absolute left-1/2 bottom-0 -translate-x-1/2 w-[2px] ${
                  hud.aiming ? 'h-1 bg-emerald-300' : 'h-1.5 bg-amber-300'
                } shadow-[0_0_2px_#000]`}
              />
              <span
                className={`absolute top-1/2 left-0 -translate-y-1/2 h-[2px] ${
                  hud.aiming ? 'w-1 bg-emerald-300' : 'w-1.5 bg-amber-300'
                } shadow-[0_0_2px_#000]`}
              />
              <span
                className={`absolute top-1/2 right-0 -translate-y-1/2 h-[2px] ${
                  hud.aiming ? 'w-1 bg-emerald-300' : 'w-1.5 bg-amber-300'
                } shadow-[0_0_2px_#000]`}
              />
              <span
                className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${
                  hud.aiming ? 'w-1.5 h-1.5 bg-amber-300' : 'w-1 h-1 bg-white'
                } rounded-full`}
              />
            </div>
          ) : (
            <div className="w-2 h-2 rounded-full border border-white/90 bg-black/45" />
          )}
        </div>
      )}

      {/* Top-right: utility buttons + weapon / car readout (kept slim so it never overlaps the touch controls) */}
      <div className="flex items-start justify-end w-full">
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
              aria-pressed={hud.muted}
              className={`${SQUARE}`}
            >
              <Icon name="horn" w="68%" h="68%" className={hud.muted ? 'opacity-60' : ''} />
              {hud.muted && <Slash />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onResetWorld();
              }}
              aria-label="Reiniciar objetos"
              className={SQUARE}
            >
              <Icon name="reset" w="68%" h="68%" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pausa"
              className={SQUARE}
            >
              <PauseGlyph className="w-[62%] h-[62%]" />
            </button>
          </div>

          {!inVehicle ? (
            // Área de toque: exactamente la caja del botón (mismo tamaño que el icono), sin recortes de clip-path.
            <div
              onPointerDown={(e) => {
                (document.activeElement as HTMLElement | null)?.blur();
                if (!wheelOpen) onToggleWeaponWheel(true);
              }}
              className="relative pointer-events-auto touch-none select-none cursor-pointer"
            >
            {/* Zona de toque extra alrededor del botón (no mueve el diseño) */}
            <div
              aria-hidden="true"
              className="absolute pointer-events-auto touch-none"
              style={{ top: -6, right: -8, bottom: -8, left: -8 }}
            />
            <button
              type="button"
              tabIndex={-1}
              aria-label="Abrir rueda de armas"
              aria-expanded={wheelOpen}
              className={`lp lp-btn cut-8 pointer-events-none h-12 sm:h-14 pl-2.5 pr-3 flex items-center gap-2.5 ${
                wheelOpen ? 'tone-yellow' : 'tone-night'
              }`}
            >
              <Icon name={`weapon_${hud.weaponId}`} w="3.4rem" h="2.4rem" />
              {activeWeapon.isFirearm && (
                <span className="flex items-center gap-1.5">
                  {hud.reloading ? (
                    <Icon name="reload" spin w="1.6rem" h="1.6rem" />
                  ) : (
                    <>
                      <Icon name="ammo" w="0.95rem" h="1.3rem" />
                      <span className="font-arcade lp-num text-lg sm:text-xl leading-none">
                        {hud.ammo}
                        <span className="text-[11px] opacity-80">/{hud.magSize}</span>
                      </span>
                    </>
                  )}
                </span>
              )}
            </button>
            </div>
          ) : hud.cameraMode === 'third_person_heli' ? (
            <div
              className="lp cut-8 tone-night pointer-events-none px-3 py-2 flex flex-col gap-1.5 min-w-[168px]"
              aria-label={`Helicóptero: ${hud.heliSpeedKmh} km/h, altitud ${hud.heliAltitudeM} m, rotor ${hud.heliRpmPct}%`}
            >
              <div className="flex items-end justify-between gap-3">
                <div className="flex items-baseline gap-1">
                  <span className="font-arcade lp-num text-2xl leading-none text-white">{hud.heliSpeedKmh}</span>
                  <span className="font-arcade text-[9px] text-white/75">km/h</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="font-arcade lp-num text-lg leading-none text-[#38bdf8]">{hud.heliAltitudeM}</span>
                  <span className="font-arcade text-[9px] text-white/75">ALT m</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-arcade text-[9px] text-white/80 shrink-0">RPM</span>
                <div className="flex-1 h-2 bg-[#0b0a1f] overflow-hidden border border-white/25">
                  <div
                    className="h-full transition-[width] duration-75"
                    style={{
                      width: `${Math.min(100, Math.max(0, hud.heliRpmPct))}%`,
                      backgroundColor:
                        hud.heliRpmPct >= 55 ? '#22c55e' : hud.heliRpmPct >= 25 ? '#facc15' : '#f97316',
                    }}
                  />
                </div>
                <span className="font-arcade lp-num text-[10px] text-white/90 w-7 text-right">
                  {hud.heliRpmPct}%
                </span>
              </div>
              {hud.heliHpPct < 99 && (
                <div className="flex items-center gap-2">
                  <span
                    className={`font-arcade text-[9px] shrink-0 ${
                      hud.heliDamageState === 'burning' || hud.heliDamageState === 'critical'
                        ? 'text-[#ff4a5a] animate-pulse'
                        : 'text-[#fbbf24]'
                    }`}
                  >
                    {hud.heliDamageState === 'burning' ? 'E·SALTA' : 'CASCO'}
                  </span>
                  <div className="flex-1 h-2 bg-[#0b0a1f] overflow-hidden border border-white/25">
                    <div
                      className="h-full transition-[width] duration-100"
                      style={{
                        width: `${Math.min(100, Math.max(0, hud.heliHpPct))}%`,
                        backgroundColor:
                          hud.heliHpPct >= 60 ? '#facc15' : hud.heliHpPct >= 30 ? '#f97316' : '#ef4444',
                      }}
                    />
                  </div>
                  <span className="font-arcade lp-num text-[10px] text-white/90 w-7 text-right">
                    {hud.heliHpPct}%
                  </span>
                </div>
              )}
            </div>
          ) : inBoat ? (
            <div
              className="lp cut-8 tone-night pointer-events-none px-3 py-1.5 flex flex-col gap-1 min-w-[162px]"
              aria-label={`Lancha: ${hud.boatSpeedKmh} km/h`}
            >
              <div className="flex items-center justify-between gap-2.5">
                <BoatGlyph className="w-8 h-5 shrink-0" />
                <div className="flex items-baseline gap-1">
                  <span className="font-arcade lp-num text-2xl sm:text-3xl leading-none">{hud.boatSpeedKmh}</span>
                  <span className="font-arcade text-[10px] text-white/80">km/h</span>
                </div>
                {hud.boatAirborne && (
                  <span className="lp cut-6 tone-yellow w-7 h-7 flex items-center justify-center">
                    <Icon name="jump" w="78%" h="78%" />
                  </span>
                )}
              </div>
              {hud.boatHpPct < 99 && (
                <div className="flex items-center gap-2">
                  <span
                    className={`font-arcade text-[9px] shrink-0 ${
                      hud.boatDamageState === 'burning' || hud.boatDamageState === 'critical'
                        ? 'text-[#ff4a5a] animate-pulse'
                        : 'text-[#fbbf24]'
                    }`}
                  >
                    {hud.boatDamageState === 'burning' ? 'E·SALTA' : 'CASCO'}
                  </span>
                  <div className="flex-1 h-2 bg-[#0b0a1f] overflow-hidden border border-white/25">
                    <div
                      className="h-full transition-[width] duration-100"
                      style={{
                        width: `${Math.min(100, Math.max(0, hud.boatHpPct))}%`,
                        backgroundColor:
                          hud.boatHpPct >= 60 ? '#38bdf8' : hud.boatHpPct >= 30 ? '#f97316' : '#ef4444',
                      }}
                    />
                  </div>
                  <span className="font-arcade lp-num text-[10px] text-white/90 w-7 text-right">
                    {hud.boatHpPct}%
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div
              className="lp cut-8 tone-night pointer-events-none pl-2.5 pr-3 py-1.5 flex items-center gap-2.5"
              aria-label={`Velocidad ${hud.carSpeedKmh} kilómetros por hora`}
            >
              <Icon name="car" w="2.4rem" h="1.5rem" />
              <span className="font-arcade lp-num text-2xl sm:text-3xl leading-none">{hud.carSpeedKmh}</span>
              <span className="font-arcade text-[10px] text-white/80 -ml-1.5 self-end pb-0.5">km/h</span>
              {hud.carAirborne && (
                <span className="lp cut-6 tone-yellow w-8 h-8 flex items-center justify-center">
                  <Icon name="jump" w="78%" h="78%" />
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom context prompt (desktop only; comes from the engine) */}
      <div className="flex flex-col items-center gap-1.5 pb-1">
        {inHeli && !showTouchControls && (
          <div className="lp cut-6 tone-night pointer-events-none px-3 py-1 font-arcade text-[10px] text-white/90 tracking-wide">
            WASD Volar · Q/Z Lateral · ESPACIO Subir · SHIFT Bajar · E Salir
          </div>
        )}
        {inBoat && !showTouchControls && (
          <div className="lp cut-6 tone-night pointer-events-none px-3 py-1 font-arcade text-[10px] text-white/90 tracking-wide">
            WASD Navegar · ESPACIO Frenar
          </div>
        )}
        {hud.contextPrompt && !showTouchControls && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              if (hud.canEnterCar || hud.canEnterHeli || hud.canEnterBoat || inVehicle) {
                onTriggerInteract();
              } else if (hud.nearShop) {
                onTriggerInteract();
              } else if (hud.nearWardrobe) {
                onTriggerWardrobe();
              }
            }}
            className="lp lp-btn cut-8 tone-yellow pointer-events-auto font-arcade text-xs sm:text-sm text-[#0b0a1f] px-4 py-2"
          >
            {hud.contextPrompt}
          </button>
        )}
      </div>
    </div>
  );
};
