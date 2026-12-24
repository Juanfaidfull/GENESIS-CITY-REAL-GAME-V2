import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildBaseCharacter, BuiltCharacter } from '../character/characterBuilder';
import {
  BEARD_STYLES,
  BodyType,
  CharacterConfig,
  CLOTHING_SWATCHES,
  ClothingLoadout,
  ClothingSlotKey,
  createEmptyLoadout,
  HAIR_COLOR_PRESETS,
  HAIR_STYLES,
  MUSTACHE_STYLES,
  OUTFIT_PRESETS,
  SKIN_TONES,
  SLOT_STYLE_OPTIONS,
} from '../character/types';
import { cloneCharacterConfig } from '../game/wardrobe';

interface WardrobeModalProps {
  initialConfig: CharacterConfig;
  onChange: (next: CharacterConfig) => void;
  onClose: () => void;
}

type Focus = 'full' | 'head' | 'torso' | 'hands' | 'legs' | 'feet';
type SectionKind = 'presets' | 'slot' | 'hair' | 'beard' | 'mustache' | 'skin' | 'body';

interface SectionDef {
  id: string;
  label: string;
  kind: SectionKind;
  focus: Focus;
  slot?: ClothingSlotKey;
  maleOnly?: boolean;
}

/** Menú nuevo: cada sección se despliega y mueve la cámara a la parte del cuerpo que cambia. */
const SECTIONS: ReadonlyArray<SectionDef> = [
  { id: 'presets', label: 'Trajes', kind: 'presets', focus: 'full' },
  { id: 'hat', label: 'Sombreros', kind: 'slot', slot: 'hat', focus: 'head' },
  { id: 'hair', label: 'Cabello', kind: 'hair', focus: 'head' },
  { id: 'beard', label: 'Barba', kind: 'beard', focus: 'head', maleOnly: true },
  { id: 'mustache', label: 'Bigote', kind: 'mustache', focus: 'head', maleOnly: true },
  { id: 'shirt', label: 'Poloche', kind: 'slot', slot: 'shirt', focus: 'torso' },
  { id: 'jacket', label: 'Chaqueta', kind: 'slot', slot: 'jacket', focus: 'torso' },
  { id: 'vest', label: 'Chaleco', kind: 'slot', slot: 'vest', focus: 'torso' },
  { id: 'accessories', label: 'Accesorios', kind: 'slot', slot: 'accessories', focus: 'torso' },
  { id: 'gloves', label: 'Guantes', kind: 'slot', slot: 'gloves', focus: 'hands' },
  { id: 'pants', label: 'Pantalones', kind: 'slot', slot: 'pants', focus: 'legs' },
  { id: 'shoes', label: 'Zapatos', kind: 'slot', slot: 'shoes', focus: 'feet' },
  { id: 'skin', label: 'Tono de piel', kind: 'skin', focus: 'full' },
  { id: 'body', label: 'Complexión', kind: 'body', focus: 'full' },
];

const BODY_TYPES: ReadonlyArray<{ id: BodyType; label: string }> = [
  { id: 'slim', label: 'Delgado' },
  { id: 'athletic', label: 'Atlético' },
  { id: 'robust', label: 'Robusto' },
];

/** Vistas de cámara por foco: posición y punto de mira (metros, cuerpo de pie ~1.75 m). */
const FOCUS_VIEWS: Record<Focus, { pos: [number, number, number]; look: [number, number, number]; yaw: number }> = {
  full: { pos: [0, 1.02, 3.15], look: [0, 0.92, 0], yaw: 0.22 },
  head: { pos: [0, 1.62, 1.2], look: [0, 1.58, 0], yaw: 0.22 },
  torso: { pos: [0, 1.25, 1.7], look: [0, 1.2, 0], yaw: 0.22 },
  hands: { pos: [0.56, 1.0, 1.24], look: [0.28, 0.88, 0.02], yaw: -0.34 },
  legs: { pos: [0, 0.72, 2.0], look: [0, 0.74, 0], yaw: 0.22 },
  feet: { pos: [0, 0.36, 1.35], look: [0, 0.22, 0], yaw: 0.22 },
};

const FOCUS_LABEL: Record<Focus, string> = {
  full: 'Cuerpo completo',
  head: 'Cabeza',
  torso: 'Torso',
  hands: 'Manos',
  legs: 'Piernas',
  feet: 'Pies',
};

/** Brazos al costado (pose de reposo del vestidor). La pose de brazos cruzados aún no está resuelta. */
const ARM_REST_POSE_EULER: Record<string, [number, number, number]> = {
  LeftUpperArm: [0.06, 0.0, -0.2],
  RightUpperArm: [0.06, 0.0, 0.2],
};

type Option = { id: string; label: string; swatch?: string };
type Swatch = { label: string; hex: string };

export const WardrobeModal: React.FC<WardrobeModalProps> = ({ initialConfig, onChange, onClose }) => {
  const [draft, setDraft] = useState<CharacterConfig>(() => cloneCharacterConfig(initialConfig));
  const [openId, setOpenId] = useState<string>('presets');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const turntableRef = useRef<THREE.Group | null>(null);
  const builtRef = useRef<BuiltCharacter | null>(null);
  const isSoftwareGlRef = useRef(false);
  const yawRef = useRef(0.22);
  const targetYawRef = useRef(0.22);
  const focusRef = useRef<Focus>('full');
  const genderRef = useRef(draft.gender);
  const restRef = useRef<Map<string, THREE.Quaternion> | null>(null);
  const dragRef = useRef<{ active: boolean; x: number }>({ active: false, x: 0 });
  const rafRef = useRef(0);

  const sections = useMemo(
    () => SECTIONS.filter((s) => !s.maleOnly || draft.gender === 'male'),
    [draft.gender]
  );
  const openSection = sections.find((s) => s.id === openId) ?? null;
  const focus: Focus = openSection ? openSection.focus : 'full';

  useEffect(() => {
    focusRef.current = focus;
    targetYawRef.current = FOCUS_VIEWS[focus].yaw;
  }, [focus]);

  useEffect(() => {
    genderRef.current = draft.gender;
  }, [draft.gender]);

  const commit = (updater: (prev: CharacterConfig) => CharacterConfig) => {
    setDraft((prev) => {
      const next = updater(cloneCharacterConfig(prev));
      onChange(next);
      return next;
    });
  };

  // Escena 3D de estudio (renderer, luces y cámara) con foco por sección
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const w = Math.max(200, el.clientWidth || 360);
    const h = Math.max(200, el.clientHeight || 420);

    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    let isSoftwareGl = false;
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      isSoftwareGl = /swiftshader|llvmpipe|software|mesa/i.test(rStr);
    }
    isSoftwareGlRef.current = isSoftwareGl;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    el.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x3c434f);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.08, 40);

    scene.add(new THREE.HemisphereLight(0xeef4ff, 0x454a54, 0.96));

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.56);
    keyLight.position.set(1.6, 5.4, 2.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 2.2;
    keyLight.shadow.camera.bottom = -0.3;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.015;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbe8ff, 0.68);
    fillLight.position.set(-2.5, 1.8, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf3f7ff, 0.92);
    rimLight.position.set(-0.6, 2.5, -2.8);
    scene.add(rimLight);

    const floorGeo = new THREE.CircleGeometry(3.2, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.16 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const shadowDiscGeo = new THREE.CircleGeometry(0.46, 32);
    shadowDiscGeo.rotateX(-Math.PI / 2);
    const shadowDiscMat = new THREE.MeshBasicMaterial({ color: 0x1e222a, transparent: true, opacity: 0.28, depthWrite: false });
    const shadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    shadowDisc.position.y = 0.002;
    scene.add(shadowDisc);

    const turntable = new THREE.Group();
    scene.add(turntable);
    turntableRef.current = turntable;

    const resizeObserver = new ResizeObserver(() => {
      const nw = Math.max(200, el.clientWidth);
      const nh = Math.max(200, el.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(el);

    const camPos = new THREE.Vector3();
    const lookAt = new THREE.Vector3(0, 0.92, 0);
    let cameraReady = false;
    const t0 = performance.now();

    const animate = () => {
      rafRef.current = requestAnimationFrame(animate);
      yawRef.current += (targetYawRef.current - yawRef.current) * 0.12;
      turntable.rotation.y = yawRef.current;

      // Respiración suave sobre el pecho mientras el mannequin tiene los brazos cruzados
      const built = builtRef.current;
      const rest = restRef.current;
      if (built && rest) {
        const chest = built.skeleton.bones.find((b) => b.name === 'UpperChest');
        const chestRest = rest.get('UpperChest');
        if (chest && chestRest) {
          const tSec = (performance.now() - t0) / 1000;
          const breath = Math.sin(tSec * 1.6) * 0.012;
          chest.quaternion.copy(chestRest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(breath, 0, 0, 'YXZ')));
        }
      }

      const view = FOCUS_VIEWS[focusRef.current];
      // Ajuste de distancia según proporción y altura del área 3D: la figura entra en cualquier pantalla
      const zScale = camera.aspect < 0.9 ? 1.35 : camera.aspect < 1.25 ? 1.15 : 1;
      const shortStage = el.clientHeight < 260 ? 1.2 : 1;
      camPos.set(view.pos[0], view.pos[1], view.pos[2] * zScale * shortStage);
      if (!cameraReady) {
        // Primer fotograma: la cámara nace ya en la vista de la sección (sin deslizarse desde el origen)
        camera.position.copy(camPos);
        lookAt.set(view.look[0], view.look[1], view.look[2]);
        cameraReady = true;
      } else {
        camera.position.lerp(camPos, 0.12);
        lookAt.lerp(new THREE.Vector3(view.look[0], view.look[1], view.look[2]), 0.12);
      }
      camera.lookAt(lookAt);

      renderer.render(scene, camera);
    };
    animate();

    const onPointerDown = (e: PointerEvent) => {
      dragRef.current = { active: true, x: e.clientX };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      targetYawRef.current += (e.clientX - dragRef.current.x) * 0.008;
      dragRef.current.x = e.clientX;
    };
    const onPointerUp = () => {
      dragRef.current.active = false;
      targetYawRef.current = FOCUS_VIEWS[focusRef.current].yaw;
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      cancelAnimationFrame(rafRef.current);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      if (builtRef.current) {
        turntable.remove(builtRef.current.group);
        builtRef.current.dispose();
        builtRef.current = null;
      }
      floorGeo.dispose();
      floorMat.dispose();
      shadowDiscGeo.dispose();
      shadowDiscMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      turntableRef.current = null;
    };
  }, []);

  // Reconstruye el mannequin cuando cambia la configuración
  useEffect(() => {
    const turntable = turntableRef.current;
    if (!turntable) return;
    if (builtRef.current) {
      turntable.remove(builtRef.current.group);
      builtRef.current.dispose();
      builtRef.current = null;
    }
    const built = buildBaseCharacter(draft, isSoftwareGlRef.current ? 1 : 4);
    built.material.envMapIntensity = 0.68;
    built.skinnedMesh.castShadow = !isSoftwareGlRef.current;
    Object.values(built.modularMeshes).forEach((m) => {
      if (m) m.castShadow = !isSoftwareGlRef.current;
    });
    // Guarda la rotación de reposo y aplica la pose de brazos cruzados sobre ella.
    const restMap = new Map<string, THREE.Quaternion>();
    built.skeleton.bones.forEach((b) => restMap.set(b.name, b.quaternion.clone()));
    const eu = new THREE.Euler(0, 0, 0, 'YXZ');
    const qd = new THREE.Quaternion();
    Object.entries(ARM_REST_POSE_EULER).forEach(([name, e]) => {
      const bone = built.skeleton.bones.find((b) => b.name === name);
      const rest = restMap.get(name);
      if (!bone || !rest) return;
      eu.set(e[0], e[1], e[2], 'YXZ');
      qd.setFromEuler(eu);
      bone.quaternion.copy(rest).multiply(qd);
    });
    restRef.current = restMap;
    built.group.updateMatrixWorld(true);
    turntable.add(built.group);
    builtRef.current = built;
  }, [draft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // ---- Lectura y escritura de cada sección ----
  const optionsFor = (s: SectionDef): Option[] => {
    switch (s.kind) {
      case 'presets':
        return OUTFIT_PRESETS.map((p) => ({ id: p.id, label: p.label }));
      case 'slot':
        return (SLOT_STYLE_OPTIONS[s.slot as ClothingSlotKey] as ReadonlyArray<{ id: string; label: string }>).map((o) => ({
          id: o.id,
          label: o.label,
        }));
      case 'hair':
        return HAIR_STYLES.map((h) => ({ id: h.id, label: h.label }));
      case 'beard':
        return BEARD_STYLES.map((b) => ({ id: b.id, label: b.label }));
      case 'mustache':
        return MUSTACHE_STYLES.map((m) => ({ id: m.id, label: m.label }));
      case 'skin':
        return SKIN_TONES.map((t) => ({ id: t.id, label: t.label, swatch: t.baseHex }));
      case 'body':
        return BODY_TYPES.map((b) => ({ id: b.id, label: b.label }));
    }
  };

  const activeOptionId = (s: SectionDef): string => {
    switch (s.kind) {
      case 'presets':
        return '';
      case 'slot':
        return draft.clothing?.[s.slot as ClothingSlotKey]?.styleId ?? 'none';
      case 'hair':
        return draft.hairStyle ?? '';
      case 'beard':
        return draft.beardStyle ?? 'none';
      case 'mustache':
        return draft.mustacheStyle ?? 'none';
      case 'skin':
        return draft.skinToneId;
      case 'body':
        return draft.morphs.bodyType;
    }
  };

  const selectOption = (s: SectionDef, id: string) => {
    switch (s.kind) {
      case 'presets': {
        const preset = OUTFIT_PRESETS.find((p) => p.id === id);
        if (!preset) return;
        commit((prev) => {
          const source = prev.gender === 'female' ? preset.female : preset.male;
          const nextLoadout = createEmptyLoadout();
          const targetMap = nextLoadout as unknown as Record<ClothingSlotKey, { styleId: string; colorHex: string; materialId: string }>;
          (Object.keys(nextLoadout) as ClothingSlotKey[]).forEach((k) => {
            targetMap[k] = { ...source[k] };
          });
          prev.clothing = nextLoadout;
          return prev;
        });
        return;
      }
      case 'slot':
        commit((prev) => {
          const cloth = prev.clothing ?? createEmptyLoadout();
          const map = cloth as unknown as Record<ClothingSlotKey, { styleId: string; colorHex: string; materialId: string }>;
          map[s.slot as ClothingSlotKey] = { ...map[s.slot as ClothingSlotKey], styleId: id };
          prev.clothing = cloth;
          return prev;
        });
        return;
      case 'hair':
        commit((prev) => ({ ...prev, hairStyle: id as CharacterConfig['hairStyle'] }));
        return;
      case 'beard':
        commit((prev) => ({ ...prev, beardStyle: id as CharacterConfig['beardStyle'] }));
        return;
      case 'mustache':
        commit((prev) => ({ ...prev, mustacheStyle: id as CharacterConfig['mustacheStyle'] }));
        return;
      case 'skin':
        commit((prev) => ({ ...prev, skinToneId: id }));
        return;
      case 'body':
        commit((prev) => ({ ...prev, morphs: { ...prev.morphs, bodyType: id as BodyType } }));
        return;
    }
  };

  /** Colores disponibles de la sección (null si no tiene color). */
  const colorsFor = (s: SectionDef): Swatch[] | null => {
    if (s.kind === 'slot') {
      const styleId = draft.clothing?.[s.slot as ClothingSlotKey]?.styleId ?? 'none';
      if (styleId === 'none') return null;
      return CLOTHING_SWATCHES.map((c) => ({ label: c.label, hex: c.hex }));
    }
    if (s.kind === 'hair' || s.kind === 'beard' || s.kind === 'mustache') {
      return HAIR_COLOR_PRESETS.map((c) => ({ label: c.label, hex: c.hex }));
    }
    return null;
  };

  const activeColorFor = (s: SectionDef): string | null => {
    if (s.kind === 'slot') return draft.clothing?.[s.slot as ClothingSlotKey]?.colorHex ?? null;
    if (s.kind === 'hair' || s.kind === 'beard' || s.kind === 'mustache') return draft.hairColorHex ?? null;
    return null;
  };

  const selectColor = (s: SectionDef, hex: string) => {
    if (s.kind === 'slot') {
      commit((prev) => {
        const cloth = prev.clothing ?? createEmptyLoadout();
        const map = cloth as unknown as Record<ClothingSlotKey, { styleId: string; colorHex: string; materialId: string }>;
        map[s.slot as ClothingSlotKey] = { ...map[s.slot as ClothingSlotKey], colorHex: hex };
        prev.clothing = cloth;
        return prev;
      });
      return;
    }
    commit((prev) => ({ ...prev, hairColorHex: hex, hairGrayscale: false }));
  };

  /** Resumen corto que se ve al cerrar cada sección. */
  const summaryFor = (s: SectionDef): string => {
    if (s.kind === 'presets') return '';
    const id = activeOptionId(s);
    const opt = optionsFor(s).find((o) => o.id === id);
    if (!opt || id === 'none') return 'Ninguno';
    return opt.label;
  };

  const toggle = (id: string) => setOpenId((prev) => (prev === id ? '' : id));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0d1016] text-stone-100 select-none">
      <style>{`
        @media (max-height: 500px) {
          .wdr-header { padding-top: 6px; padding-bottom: 6px; }
          .wdr-header p { display: none; }
          .wdr-footer { display: none; }
        }
      `}</style>
      <header className="wdr-header flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-base font-bold tracking-wide">Vestidor</h2>
          <p className="hidden text-[11px] text-stone-400 sm:block">Abre una sección y mira la prenda de cerca</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-black shadow"
        >
          Listo
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="relative h-[24dvh] min-h-[170px] shrink-0 md:h-auto md:min-h-0 md:flex-1">
        <div ref={mountRef} className="absolute inset-0" />
        <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-amber-300">
          {FOCUS_LABEL[focus]}
        </div>
        {openSection && (
          <button
            type="button"
            onClick={() => setOpenId('')}
            className="absolute bottom-3 right-3 rounded-full bg-white/10 px-3 py-1 text-xs text-stone-200 backdrop-blur"
          >
            Ver todo
          </button>
        )}
      </div>

      <section className="wdr-panel grid min-h-0 flex-1 auto-rows-max grid-cols-3 content-start gap-1.5 overflow-y-auto border-t border-white/10 bg-[#11151d] p-2 md:w-[380px] md:flex-none md:border-l md:border-t-0">
        {sections.map((s) => {
          const isOpen = openId === s.id;
          const options = isOpen ? optionsFor(s) : [];
          const colors = isOpen ? colorsFor(s) : null;
          const activeColor = isOpen ? activeColorFor(s) : null;
          const activeId = isOpen ? activeOptionId(s) : '';
          return (
            <div
              key={s.id}
              className={`rounded-xl border border-white/5 bg-white/[0.03] ${isOpen ? 'col-span-full' : ''}`}
            >
              <button
                type="button"
                onClick={() => toggle(s.id)}
                aria-expanded={isOpen}
                className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="text-[13px] font-semibold leading-tight">{s.label}</span>
                  <span className="truncate text-[11px] leading-tight text-stone-400">{summaryFor(s)}</span>
                </span>
                <span
                  className={`inline-block pt-0.5 text-stone-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  aria-hidden
                >
                  ▾
                </span>
              </button>

              {isOpen && (
                <div className="space-y-3 px-3 pb-3">
                  <div className="grid grid-cols-3 gap-1.5">
                    {options.map((o) => {
                      const active = o.id === activeId;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            selectOption(s, o.id);
                            if (s.kind === 'presets') setOpenId(s.id);
                          }}
                          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            active ? 'bg-amber-400 text-black' : 'bg-white/5 text-stone-200 hover:bg-white/10'
                          }`}
                        >
                          {o.swatch && <span className="h-3 w-3 rounded-full ring-1 ring-white/30" style={{ background: o.swatch }} />}
                          <span className="truncate">{o.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {colors && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {colors.map((c) => {
                        const active = activeColor?.toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            aria-label={c.label}
                            aria-pressed={active}
                            onClick={() => selectColor(s, c.hex)}
                            className={`h-7 w-7 rounded-full ring-2 ${active ? 'ring-amber-400' : 'ring-white/15'}`}
                            style={{ background: c.hex }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
      </div>

      <footer className="wdr-footer flex items-center justify-center border-t border-white/10 px-4 py-3">
        <span className="text-[11px] text-stone-500">Los cambios se guardan solos</span>
      </footer>
    </div>
  );
};
