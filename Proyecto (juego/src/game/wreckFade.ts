import * as THREE from 'three';

/** Segundos que un vehículo destruido se queda visible sin cambios. */
export const WRECK_VISIBLE_SECONDS = 12;
/** Duración de la animación de desvanecimiento (transparencia hasta desaparecer). */
export const WRECK_FADE_SECONDS = 3;
/** Vida total de un resto: 12 s visible + 3 s desvaneciéndose. */
export const WRECK_TOTAL_SECONDS = WRECK_VISIBLE_SECONDS + WRECK_FADE_SECONDS;

/**
 * Opacidad de un vehículo destruido según cuántos segundos lleva así.
 * 1 = visible · entre 12 y 15 s se desvanece con suavizado · 0 = ya desapareció.
 */
export function wreckAlphaForAge(age: number): number {
  if (age <= WRECK_VISIBLE_SECONDS) return 1;
  const t = Math.min(1, (age - WRECK_VISIBLE_SECONDS) / WRECK_FADE_SECONDS);
  return 1 - t * t * (3 - 2 * t);
}

interface FadeSlot {
  mesh: THREE.Mesh;
  original: THREE.Material | THREE.Material[];
  faded: THREE.Material[];
}

interface HulkFade {
  slots: FadeSlot[];
  hiddenByFade: boolean;
}

const handles = new WeakMap<THREE.Object3D, HulkFade>();

function getHandle(root: THREE.Object3D): HulkFade {
  let h = handles.get(root);
  if (!h) {
    h = { slots: [], hiddenByFade: false };
    handles.set(root, h);
  }
  return h;
}

/** Clona los materiales de cada malla (así no se tocan los materiales compartidos con otros vehículos). */
function prepareFade(root: THREE.Object3D, h: HulkFade): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const original = mesh.material;
    const list = Array.isArray(original) ? original : [original];
    const faded = list.map((mat) => {
      const c = mat.clone();
      c.transparent = true;
      c.depthWrite = false;
      c.needsUpdate = true;
      return c;
    });
    h.slots.push({ mesh, original, faded });
    mesh.material = Array.isArray(original) ? faded : faded[0];
  });
}

function restoreFade(h: HulkFade): void {
  for (const slot of h.slots) {
    slot.mesh.material = slot.original;
    for (const m of slot.faded) m.dispose();
  }
  h.slots = [];
}

/**
 * Aplica la opacidad de desvanecimiento a un modelo. Con alpha 1 restaura el modelo original
 * (por ejemplo, al reaparecer un vehículo nuevo). Con alpha 0 lo oculta.
 */
export function applyWreckFade(root: THREE.Object3D, alpha: number): void {
  const h = getHandle(root);
  if (alpha >= 1) {
    if (h.slots.length > 0) restoreFade(h);
    if (h.hiddenByFade) {
      root.visible = true;
      h.hiddenByFade = false;
    }
    return;
  }
  if (alpha <= 0 && !root.visible && h.slots.length === 0) return;
  if (h.slots.length === 0) prepareFade(root, h);
  const a = Math.max(0, alpha);
  for (const slot of h.slots) {
    for (const m of slot.faded) m.opacity = a;
  }
  if (a <= 0 && root.visible) {
    root.visible = false;
    h.hiddenByFade = true;
  }
}
