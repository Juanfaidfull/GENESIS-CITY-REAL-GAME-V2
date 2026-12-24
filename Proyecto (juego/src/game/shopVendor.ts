import * as THREE from 'three';
import { buildBaseCharacter, getActiveCharacterMeshes } from '../character/characterBuilder';
import { applyAnimationPoseToRig } from '../character/animations';
import { createDefaultHeroConfig } from './wardrobe';

const TORSO = new Set(['Hips', 'Spine', 'Spine1', 'Chest', 'UpperChest']);

/** Barriga: ensancha solo los vértices del tronco (copia la geometría para no tocar la del jugador). */
function addBelly(mesh: THREE.SkinnedMesh) {
  const geo = mesh.geometry.clone();
  const pos = geo.getAttribute('position');
  const si = geo.getAttribute('skinIndex');
  const sw = geo.getAttribute('skinWeight');
  for (let i = 0; i < pos.count; i++) {
    let torso = 0;
    for (let k = 0; k < 4; k++) if (TORSO.has(mesh.skeleton.bones[si.getComponent(i, k)]?.name)) torso += sw.getComponent(i, k);
    const y = pos.getY(i);
    const f = Math.exp(-(((y - 1.1) / 0.21) ** 2)) * torso;
    if (f < 0.01) continue;
    const z = pos.getZ(i);
    pos.setXYZ(i, pos.getX(i) * (1 + 0.28 * f), y, z * (1 + (z > 0 ? 0.8 : 0.18) * f));
  }
  mesh.geometry = geo;
}

export function createVendor(animation: 'idle' | 'lean_wall_chill' = 'lean_wall_chill') {
  const cfg = createDefaultHeroConfig();
  cfg.gender = 'male';
  cfg.morphs = { ...cfg.morphs, bodyType: 'robust', heightScale: 1.04, testExpression: 0.6 };
  cfg.hairStyle = 'short';
  cfg.beardStyle = 'full';
  cfg.mustacheStyle = 'classic';
  cfg.hairColorHex = '#3b281e';
  const c = cfg.clothing!;
  const wear = (slot: keyof typeof c, styleId: string, colorHex: string) => Object.assign(c[slot], { styleId, colorHex });
  wear('shirt', 'dress_shirt', '#2b2f36');
  wear('jacket', 'none', '#23262e');
  wear('vest', 'tactical_vest', '#4d5a36');
  wear('pants', 'cargo', '#3a3f4a');
  wear('shoes', 'boots', '#2a211b');
  wear('hat', 'baseball_cap', '#7a2222');
  wear('gloves', 'none', '#23262e');
  wear('accessories', 'none', '#23262e');

  const built = buildBaseCharacter(cfg, 2, 512);
  getActiveCharacterMeshes(built).forEach(addBelly);
  let time = 0;
  let pending = 0;
  const pose = () => applyAnimationPoseToRig(built.skeleton, 'male', animation, time);
  pose();
  /** Coloca al vendedor: pies sobre el piso y espalda a `wallZ`. */
  const place = (wallZ: number) => {
    built.group.position.set(0, 0, 0);
    built.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.group, true);
    if (!Number.isFinite(box.min.y) || !Number.isFinite(box.min.z)) return;
    built.group.position.set(0, -box.min.y, wallZ - box.min.z);
  };
  return {
    place,
    group: built.group,
    /** Anima a 30 Hz y solo cuando el jugador está cerca. */
    update(dt: number, distance: number) {
      time += dt;
      pending += dt;
      if (distance > 25 || pending < 1 / 30) return;
      pending = 0;
      pose();
    },
  };
}
