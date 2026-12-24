import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { Minimap } from './components/Minimap';
import { PauseModal } from './components/PauseModal';
import { ShopModal } from './components/ShopModal';
import { TitleScreen } from './components/TitleScreen';
import { WardrobeModal } from './components/WardrobeModal';
import { WeaponWheel } from './components/WeaponWheel';
import { SandboxEngine } from './game/engine';
import { HudSnapshot, TouchMode, WeaponId, WEAPONS } from './game/types';
import { createDefaultHeroConfig } from './game/wardrobe';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  cameraMode: 'first_person',
  weaponId: 'fists',
  ammo: 0,
  magSize: WEAPONS.pistol.magSize,
  reloading: false,
  aiming: false,
  swimming: false,
  stamina: 100,
  carSpeedKmh: 0,
  carAirborne: false,
  canEnterCar: false,
  canEnterHeli: false,
  canEnterBoat: false,
  boatSpeedKmh: 0,
  boatAirborne: false,
  boatHpPct: 100,
  boatDamageState: 'ok',
  activeBoatName: 'Lancha Deportiva',
  heliSpeedKmh: 0,
  heliAltitudeM: 0,
  heliRpmPct: 0,
  heliEngineOn: false,
  heliHpPct: 100,
  heliDamageState: 'ok',
  nearWardrobe: false,
  nearShop: false,
  owned: 'fists',
  canClimb: false,
  wantedLevel: 0,
  wantedEvading: false,
  policeActive: false,
  policeVariant: null,
  activePoliceCount: 0,
  playerDamageFlash: 0,
  activeCarName: 'Tristar Racer',
  contextPrompt: null,
  zoneName: 'Baseplate Central',
  hitsCount: 0,
  explosionsCount: 0,
  killFlash: 0,
  muted: false,
  pointerLocked: false,
  playerElevation: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SandboxEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [touchMode, setTouchMode] = useState<TouchMode>('auto');
  const [isTouchViewport, setIsTouchViewport] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [wheelHold, setWheelHold] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopIdx, setShopIdx] = useState(0);
  const [shopClosing, setShopClosing] = useState(false);
  const shopStepAt = useRef(0);
  const shopTakeAt = useRef(0);

  useEffect(() => {
    const checkViewport = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setIsTouchViewport(coarse || window.innerWidth < 860);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new SandboxEngine(
      el,
      (snap) => {
        setHud(snap);
      },
      autostart,
      () => {
        setWheelHold(false);
        setWheelOpen((prev) => !prev);
      },
      () => {
        setWheelOpen(false);
        setWardrobeOpen((prev) => !prev);
      }
    );
    engineRef.current = engine;
    engine.onOpenShop = () => setShopOpen(true);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (hud.phase !== 'playing' || hud.cameraMode !== 'first_person') {
      setWheelOpen(false);
      setWardrobeOpen(false);
    }
  }, [hud.phase, hud.cameraMode]);

  useEffect(() => {
    engineRef.current?.setWheelOpen(wheelOpen);
  }, [wheelOpen]);

  // Gancho solo de desarrollo para pruebas visuales (no entra al build de producción).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __genesisDev?: unknown }).__genesisDev = {
      openWardrobe: () => setWardrobeOpen(true),
      closeWardrobe: () => setWardrobeOpen(false),
      engine: () => engineRef.current,
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setWardrobeOpen(wardrobeOpen || shopOpen);
  }, [wardrobeOpen, shopOpen]);

  // La cámara de la armería sigue al arma elegida; al cerrar vuelve al jugador.
  useEffect(() => {
    if (shopOpen && !shopClosing) engineRef.current?.setShopView(shopIdx);
  }, [shopOpen, shopIdx, shopClosing]);

  // Salir: la cámara vuelve al jugador mientras la interfaz se desvanece; luego se cierra.
  const closeShop = () => {
    if (shopClosing) return;
    setShopClosing(true);
    engineRef.current?.setShopView(-1);
    window.setTimeout(() => {
      setShopOpen(false);
      setShopClosing(false);
    }, 460);
  };

  const showTouchControls =
    hud.phase === 'playing' &&
    !wheelOpen &&
    !wardrobeOpen &&
    !shopOpen &&
    (touchMode === 'always' || (touchMode === 'auto' && isTouchViewport));

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b0d10]">
      <div ref={mountRef} data-testid="sandbox-canvas" className="w-full h-full" />

      {hud.phase === 'playing' && !wardrobeOpen && !wheelOpen && !shopOpen && (
        <Minimap
          engineRef={engineRef}
          active
          compact={isTouchViewport}
          wantedLevel={hud.wantedLevel}
          wantedEvading={hud.wantedEvading}
        />
      )}

      {hud.phase === 'title' && (
        <TitleScreen
          onStart={() => {
            engineRef.current?.startGame();
          }}
        />
      )}

      {hud.killFlash > 0 && <div key={hud.killFlash} className="kill-flash" aria-hidden="true" />}
      {hud.phase === 'playing' && !wardrobeOpen && !shopOpen && (
        <GameHud
          hud={hud}
          showTouchControls={showTouchControls}
          wheelOpen={wheelOpen}
          onToggleWeaponWheel={(fromPress?: boolean) => {
            setWheelHold(Boolean(fromPress));
            setWheelOpen(true);
          }}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => engineRef.current?.setMuted(!hud.muted)}
          onResetWorld={() => engineRef.current?.resetWorld()}
          onTriggerInteract={() => engineRef.current?.triggerTouchAction('interact')}
          onTriggerWardrobe={() => {
            setWheelOpen(false);
            setWardrobeOpen(true);
          }}
        />
      )}

      {showTouchControls && <MobileControls engineRef={engineRef} hud={hud} />}

      {hud.phase === 'playing' && hud.cameraMode === 'first_person' && wheelOpen && !wardrobeOpen && (
        <WeaponWheel
          activeWeapon={hud.weaponId}
          owned={hud.owned}
          ammo={hud.ammo}
          magSize={hud.magSize}
          reloading={hud.reloading}
          holdOpen={wheelHold}
          onSelect={(id: WeaponId) => engineRef.current?.selectWeapon(id)}
          onCycle={(dir: -1 | 1) => engineRef.current?.cycleWeapon(dir)}
          onClose={() => setWheelOpen(false)}
        />
      )}

      {hud.phase === 'playing' && hud.cameraMode === 'first_person' && wardrobeOpen && (
        <WardrobeModal
          initialConfig={engineRef.current?.getHeroConfig() ?? createDefaultHeroConfig()}
          onChange={(cfg) => engineRef.current?.setHeroConfig(cfg)}
          onClose={() => setWardrobeOpen(false)}
        />
      )}

      {hud.phase === 'playing' && shopOpen && (
        <ShopModal
          owned={hud.owned}
          index={shopIdx}
          closing={shopClosing}
          onStep={(dir) => {
            // Límite de velocidad: no se puede pasar de arma en arma más rápido que la animación.
            const now = performance.now();
            if (shopClosing || now - shopStepAt.current < 320) return;
            shopStepAt.current = now;
            setShopIdx((i) => (i + dir + 8) % 8);
          }}
          onTake={(id) => {
            // Comprar o equipar: el arma queda en la mano y la armería sigue abierta.
            const now = performance.now();
            if (now - shopTakeAt.current < 320) return;
            shopTakeAt.current = now;
            engineRef.current?.takeWeapon(id);
          }}
          onClose={closeShop}
        />
      )}

      {hud.phase === 'paused' && (
        <PauseModal
          touchMode={touchMode}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => {
            engineRef.current?.resetWorld();
            engineRef.current?.togglePause();
          }}
          onTitle={() => engineRef.current?.returnToTitle()}
          onSetTouchMode={setTouchMode}
          initialMaxFps={engineRef.current?.getMaxFps() ?? 60}
          onSetMaxFps={(fps) => engineRef.current?.setMaxFps(fps)}
        />
      )}
    </main>
  );
}
