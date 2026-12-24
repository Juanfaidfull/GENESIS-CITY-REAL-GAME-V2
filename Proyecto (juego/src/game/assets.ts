import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { CarKind, FirearmId } from './types';
import type { DeformMesh, PS2CarModel } from './models';
import {
  buildUpgradedPistol,
  buildUpgradedRevolver,
  buildUpgradedRifle,
  buildUpgradedShotgun,
  buildUpgradedSMG,
  buildUpgradedSniper,
} from './weaponMeshes';

export interface WeaponAssetTemplate {
  id: FirearmId;
  group: THREE.Group;
  muzzleLocal: THREE.Vector3;
  sightLocalY: number;
}

export interface CarAssetSpec {
  kind: CarKind;
  displayName: string;
  length: number;
  width: number;
  height: number;
}

export const CAR_SPECS: Record<CarKind, CarAssetSpec> = {
  tristar: { kind: 'tristar', displayName: 'Tristar Racer', length: 4.5, width: 2.02, height: 1.6 },
  beatall: { kind: 'beatall', displayName: 'Beatall Clásico', length: 4.2, width: 1.62, height: 1.58 },
  landyroamer: { kind: 'landyroamer', displayName: 'Landyroamer 4x4', length: 4.46, width: 1.85, height: 2.36 },
  hilux: { kind: 'hilux', displayName: 'Pickup Todoterreno', length: 4.68, width: 2.24, height: 2.28 },
  police_car: { kind: 'police_car', displayName: 'Patrulla Urbana', length: 4.4, width: 2.1, height: 1.46 },
  police_pickup: { kind: 'police_pickup', displayName: 'Camioneta de Policía', length: 4.68, width: 2.24, height: 2.28 },
};

export const CIVILIAN_CAR_KINDS: CarKind[] = ['tristar', 'beatall', 'landyroamer', 'hilux'];

interface NormalizedCarTemplate {
  kind: CarKind;
  bodyMeshes: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; deformable: boolean }>;
  wheels: Array<{
    geometry: THREE.BufferGeometry;
    material: THREE.Material | THREE.Material[];
    x: number;
    y: number;
    z: number;
  }>; // Ordered: [FL, FR, RL, RR]
  isPolice: boolean;
  lightbarY: number;
  lightbarZ: number;
  headlightZ: number;
  taillightZ: number;
  wheelHalfW: number;
  wheelHalfL: number;
  wheelRadius: number;
  bodyHalfW: number;
  bodyHalfL: number;
  bodyHalfH: number;
  wheelLocals: Array<[number, number]>;
  wheelYs: [number, number, number, number];
  wheelTireHalfW: number;
}

export interface GameAssetBundle {
  weapons: Record<FirearmId, WeaponAssetTemplate>;
  cars: Record<CarKind, NormalizedCarTemplate>;
  dispose: () => void;
}

interface WeaponLoadConfig {
  id: FirearmId;
  fileBase: string;
  scale: number;
  gripX: number;
  gripY: number;
  muzzleX: number;
  muzzleY: number;
  topSightY: number;
}

const WEAPON_CONFIGS: WeaponLoadConfig[] = [
  {
    id: 'pistol',
    fileBase: 'Pistol_2',
    scale: 0.13,
    gripX: 0.0,
    gripY: 0.0,
    muzzleX: 1.471,
    muzzleY: 0.558,
    topSightY: 0.749,
  },
  {
    id: 'revolver',
    fileBase: 'Revolver_2',
    scale: 0.135,
    gripX: 0.0,
    gripY: 0.0,
    muzzleX: 1.786,
    muzzleY: 0.523,
    topSightY: 0.665,
  },
  {
    id: 'smg',
    fileBase: 'SubmachineGun_1',
    scale: 0.135,
    gripX: 0.05,
    gripY: 0.0,
    muzzleX: 2.271,
    muzzleY: 0.621,
    topSightY: 0.958,
  },
  {
    id: 'shotgun',
    fileBase: 'Shotgun_ShortStock',
    scale: 0.13,
    gripX: -0.05,
    gripY: -0.04,
    muzzleX: 4.049,
    muzzleY: 0.29,
    topSightY: 0.54,
  },
  {
    id: 'rifle',
    fileBase: 'AssaultRifle_1',
    scale: 0.145,
    gripX: 0.0,
    gripY: 0.05,
    muzzleX: 2.917,
    muzzleY: 0.54,
    topSightY: 0.822,
  },
  {
    id: 'sniper',
    fileBase: 'SniperRifle_1',
    scale: 0.145,
    gripX: 0.0,
    gripY: 0.05,
    muzzleX: 4.5,
    muzzleY: 0.5,
    topSightY: 0.9,
  },
];

function tuneWeaponMaterial(mat: THREE.Material): THREE.MeshStandardMaterial {
  const src = mat as THREE.MeshPhongMaterial & { name?: string };
  const name = (src.name || '').toLowerCase();
  const baseColor = src.color ? src.color.clone() : new THREE.Color(0x555555);
  // Quaternius MTL diffuse Kd values are linear/dark; lift slightly into crisp PBR sRGB range
  baseColor.multiplyScalar(1.35);

  let roughness = 0.5;
  let metalness = 0.5;
  if (name.includes('wood')) {
    roughness = 0.72;
    metalness = 0.05;
  } else if (name.includes('lightmetal')) {
    roughness = 0.28;
    metalness = 0.88;
  } else if (name.includes('darkmetal')) {
    roughness = 0.36;
    metalness = 0.82;
  } else if (name.includes('metal')) {
    roughness = 0.32;
    metalness = 0.85;
  } else if (name.includes('black')) {
    roughness = 0.78;
    metalness = 0.12;
  }

  return new THREE.MeshStandardMaterial({
    name: src.name,
    color: baseColor,
    roughness,
    metalness,
  });
}

async function loadWeaponTemplate(cfg: WeaponLoadConfig): Promise<WeaponAssetTemplate> {
  if (cfg.id === 'pistol') {
    const built = buildUpgradedPistol();
    return {
      id: 'pistol',
      group: built.group,
      muzzleLocal: built.muzzleLocal,
      sightLocalY: built.sightLocalY,
    };
  }
  if (cfg.id === 'revolver') {
    const built = buildUpgradedRevolver();
    return {
      id: 'revolver',
      group: built.group,
      muzzleLocal: built.muzzleLocal,
      sightLocalY: built.sightLocalY,
    };
  }
  if (cfg.id === 'smg') {
    const built = buildUpgradedSMG();
    return {
      id: 'smg',
      group: built.group,
      muzzleLocal: built.muzzleLocal,
      sightLocalY: built.sightLocalY,
    };
  }
  if (cfg.id === 'shotgun') {
    const built = buildUpgradedShotgun();
    return {
      id: 'shotgun',
      group: built.group,
      muzzleLocal: built.muzzleLocal,
      sightLocalY: built.sightLocalY,
    };
  }
  if (cfg.id === 'rifle') {
    const built = buildUpgradedRifle();
    return {
      id: 'rifle',
      group: built.group,
      muzzleLocal: built.muzzleLocal,
      sightLocalY: built.sightLocalY,
    };
  }
  if (cfg.id === 'sniper') {
    const built = buildUpgradedSniper();
    return {
      id: 'sniper',
      group: built.group,
      muzzleLocal: built.muzzleLocal,
      sightLocalY: built.sightLocalY,
    };
  }

  const mtlLoader = new MTLLoader();
  mtlLoader.setPath('/assets/weapons/');
  const materials = await mtlLoader.loadAsync(`${cfg.fileBase}.mtl`);
  materials.preload();

  const objLoader = new OBJLoader();
  objLoader.setMaterials(materials);
  objLoader.setPath('/assets/weapons/');
  const raw = await objLoader.loadAsync(`${cfg.fileBase}.obj`);

  const group = new THREE.Group();
  const inner = new THREE.Group();

  // Quaternius OBJ weapons point along +X; rotate +90deg around Y so barrel points -Z (camera forward).
  inner.rotation.y = Math.PI / 2;
  inner.scale.setScalar(cfg.scale);
  // Seat raw (gripX, gripY, 0) at hand weaponSocket origin (0, 0, 0)
  inner.position.set(0, -cfg.gripY * cfg.scale, cfg.gripX * cfg.scale);

  raw.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(tuneWeaponMaterial);
      } else if (mesh.material) {
        mesh.material = tuneWeaponMaterial(mesh.material);
      }
    }
  });

  inner.add(raw);
  group.add(inner);

  const muzzleLocal = new THREE.Vector3(
    0,
    (cfg.muzzleY - cfg.gripY) * cfg.scale,
    -(cfg.muzzleX - cfg.gripX) * cfg.scale
  );
  const sightLocalY = (cfg.topSightY - cfg.gripY) * cfg.scale;

  return {
    id: cfg.id,
    group,
    muzzleLocal,
    sightLocalY,
  };
}

function createPolicePaletteTexture(sourceImg: HTMLImageElement | HTMLCanvasElement): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(sourceImg, 0, 0, 256, 256);

  // Recolor the 32x32 palette cells used by Toyoyo Highlight's body/decals into crisp Police Navy & White
  // Cell coordinates: cx = 0..7 (x*32), cy = 0..7 from top (y*32)
  const paintCell = (cx: number, cy: number, hex: string) => {
    ctx.fillStyle = hex;
    ctx.fillRect(cx * 32, cy * 32, 32, 32);
  };

  // Main painted body & panels -> midnight police navy & crisp white
  paintCell(0, 2, '#132245');
  paintCell(1, 2, '#1a2f60');
  paintCell(2, 2, '#101d3b');
  paintCell(3, 2, '#213a73');
  paintCell(2, 3, '#0e1730');
  paintCell(1, 3, '#e8eef8'); // crisp white stripe accent
  paintCell(1, 0, '#f1f5f9');
  paintCell(2, 0, '#dbe4f0');
  paintCell(3, 0, '#1e3366');
  // Spotlights cover / roof accents -> cool ice-blue/white
  paintCell(5, 2, '#60a5fa');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPoliceBadgeTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#132245';
  ctx.fillRect(4, 4, 248, 88);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(10, 12, 236, 72);

  // Police star emblem on left
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.arc(38, 48, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(38, 48, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 70, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function tuneFbxCarMaterial(
  mat: THREE.Material,
  paletteTex: THREE.Texture
): THREE.MeshStandardMaterial {
  const src = mat as THREE.MeshPhongMaterial & { name?: string };
  const name = (src.name || '').toLowerCase();

  if (name.includes('blackglass') || name.includes('glass') || name.includes('window')) {
    return new THREE.MeshStandardMaterial({
      name: src.name,
      color: 0x152230,
      roughness: 0.14,
      metalness: 0.45,
      side: THREE.DoubleSide,
    });
  }
  if (name.includes('emmisive') || name.includes('emissive')) {
    return new THREE.MeshStandardMaterial({
      name: src.name,
      map: paletteTex,
      color: 0xffffff,
      emissive: 0xffd280,
      emissiveMap: paletteTex,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
  }
  if (name.includes('flatblack')) {
    return new THREE.MeshStandardMaterial({
      name: src.name,
      color: 0x1e222a,
      roughness: 0.72,
      metalness: 0.22,
      side: THREE.DoubleSide,
    });
  }
  return new THREE.MeshStandardMaterial({
    name: src.name,
    map: paletteTex,
    color: 0xffffff,
    roughness: 0.44,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });
}

let sharedUnderbodyFloorMat: THREE.MeshStandardMaterial | null = null;
let sharedUnderbodyLinerMat: THREE.MeshStandardMaterial | null = null;
let sharedUnderbodyDrivetrainMat: THREE.MeshStandardMaterial | null = null;
let sharedUnderbodyExhaustMat: THREE.MeshStandardMaterial | null = null;

function ensureUnderbodyMaterials() {
  if (!sharedUnderbodyFloorMat) {
    sharedUnderbodyFloorMat = new THREE.MeshStandardMaterial({
      name: 'underbody_floorpan',
      color: 0x181c23,
      roughness: 0.86,
      metalness: 0.28,
      side: THREE.DoubleSide,
    });
  }
  if (!sharedUnderbodyLinerMat) {
    sharedUnderbodyLinerMat = new THREE.MeshStandardMaterial({
      name: 'underbody_liner',
      color: 0x101318,
      roughness: 0.94,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
  }
  if (!sharedUnderbodyDrivetrainMat) {
    sharedUnderbodyDrivetrainMat = new THREE.MeshStandardMaterial({
      name: 'underbody_drivetrain',
      color: 0x2a2f38,
      roughness: 0.62,
      metalness: 0.58,
    });
  }
  if (!sharedUnderbodyExhaustMat) {
    sharedUnderbodyExhaustMat = new THREE.MeshStandardMaterial({
      name: 'underbody_exhaust',
      color: 0x4b515c,
      roughness: 0.5,
      metalness: 0.68,
    });
  }
}

/**
 * Generates a solid, vehicle-fitted procedural underbody (floorpan, tapered skid plates,
 * closed wheel-well inner liners, solid front/rear axles, differential, oil sump, driveshaft
 * and exhaust) so zero vehicles look hollow or transparent from below or when flipped.
 */
function buildVehicleUnderbodyMeshes(
  bodyBounds: THREE.Box3,
  wheels: Array<{ x: number; y: number; z: number; geometry: THREE.BufferGeometry }>
): NormalizedCarTemplate['bodyMeshes'] {
  ensureUnderbodyMaterials();
  const parts: NormalizedCarTemplate['bodyMeshes'] = [];

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bodyBounds.getSize(size);
  bodyBounds.getCenter(center);

  // Guard against degenerate bounds
  const bodyW = Math.max(1.2, size.x);
  const bodyL = Math.max(2.6, size.z);
  const minY = Number.isFinite(bodyBounds.min.y) ? bodyBounds.min.y : 0.28;

  let avgWheelY = 0.36;
  let wheelRadius = 0.36;
  let frontZ = -bodyL * 0.31;
  let rearZ = bodyL * 0.31;
  let trackHalfW = bodyW * 0.42;

  if (wheels.length >= 4) {
    avgWheelY = wheels.reduce((acc, w) => acc + w.y, 0) / wheels.length;
    const radSum = wheels.reduce((acc, w) => {
      if (!w.geometry.boundingBox) w.geometry.computeBoundingBox();
      const bb = w.geometry.boundingBox;
      if (!bb) return acc + 0.36;
      return acc + Math.max((bb.max.y - bb.min.y) * 0.5, (bb.max.z - bb.min.z) * 0.5);
    }, 0);
    wheelRadius = Math.max(0.24, Math.min(0.62, radSum / wheels.length));
    frontZ = (wheels[0].z + wheels[1].z) * 0.5;
    rearZ = (wheels[2].z + wheels[3].z) * 0.5;
    trackHalfW =
      wheels.reduce((acc, w) => acc + Math.abs(w.x), 0) / wheels.length;
  }

  // Keep the floorpan snugly tucked inside the lower body silhouette (never hanging below pickup sills/tailgates)
  const panY = Math.max(
    minY + 0.08,
    Math.min(bodyBounds.max.y - 0.55, avgWheelY + 0.06)
  );
  const panThickness = Math.max(0.05, Math.min(0.09, size.y * 0.055));
  const panWidth = Math.max(0.84, Math.min(bodyW * 0.72, trackHalfW * 1.54));
  const panLength = bodyL * 0.74;

  // 1) Main chassis floorpan (faces cleanly downward; mechanical parts mount right below it)
  const floorGeo = new THREE.BoxGeometry(panWidth, panThickness, panLength, 2, 1, 4);
  floorGeo.translate(center.x, panY + panThickness * 0.5, center.z);
  parts.push({ geometry: floorGeo, material: sharedUnderbodyFloorMat!, deformable: true });

  // 2) Full-width inner sill spine between the axles (tucked flush inside rocker panels, above drivetrain)
  const midLen = Math.max(0.8, Math.abs(rearZ - frontZ) - wheelRadius * 2.05);
  const midWidth = Math.max(panWidth, Math.min(bodyW * 0.78, trackHalfW * 1.66));
  const midGeo = new THREE.BoxGeometry(midWidth, panThickness * 0.85, midLen, 2, 1, 2);
  midGeo.translate(center.x, panY + panThickness * 0.92, (frontZ + rearZ) * 0.5);
  parts.push({ geometry: midGeo, material: sharedUnderbodyLinerMat!, deformable: true });

  // 3) Trim front & rear angled skid plates tucked cleanly behind bumpers (no bulky rear slab)
  const skidW = panWidth * 0.76;
  const skidL = Math.max(0.32, Math.min(0.46, bodyL * 0.095));
  const frontSkid = new THREE.BoxGeometry(skidW, 0.045, skidL, 1, 1, 1);
  frontSkid.rotateX(0.32);
  frontSkid.translate(center.x, panY + 0.075, center.z - panLength * 0.5 - skidL * 0.04);
  parts.push({ geometry: frontSkid, material: sharedUnderbodyLinerMat!, deformable: true });

  const rearSkid = new THREE.BoxGeometry(skidW, 0.045, skidL, 1, 1, 1);
  rearSkid.rotateX(-0.3);
  rearSkid.translate(center.x, panY + 0.075, center.z + panLength * 0.5 + skidL * 0.04);
  parts.push({ geometry: rearSkid, material: sharedUnderbodyLinerMat!, deformable: true });

  // 4) Closed inner wheel-well liners behind & inside all 4 wheels (blocks sky behind tires without poking through fenders)
  for (const w of wheels) {
    const signX = w.x < 0 ? -1 : 1;
    if (!w.geometry.boundingBox) w.geometry.computeBoundingBox();
    const wbb = w.geometry.boundingBox;
    const tireW = wbb ? Math.max(0.18, wbb.max.x - wbb.min.x) : 0.28;
    const innerGuardX = w.x - signX * (tireW * 0.62);
    const guardThick = 0.055;
    const guardLen = wheelRadius * 1.66;
    const guardH = wheelRadius * 0.88;

    // Inner vertical backing plate inside the arch
    const backPlate = new THREE.BoxGeometry(guardThick, guardH, guardLen, 1, 1, 1);
    backPlate.translate(innerGuardX, w.y + wheelRadius * 0.16, w.z);
    parts.push({ geometry: backPlate, material: sharedUnderbodyLinerMat!, deformable: true });

    // Tucked inner arch ceiling between body frame and inner tire shoulder (never protrudes outside fender flare)
    const capW = Math.max(0.12, tireW * 0.58);
    const capPlate = new THREE.BoxGeometry(capW, 0.045, guardLen * 0.82, 1, 1, 1);
    capPlate.translate(
      w.x - signX * (tireW * 0.36),
      Math.min(bodyBounds.max.y - 0.24, w.y + wheelRadius * 0.7),
      w.z
    );
    parts.push({ geometry: capPlate, material: sharedUnderbodyLinerMat!, deformable: true });
  }

  // Mechanical underbody detail sits cleanly BELOW floorpan bottom (panY) so it reads clearly from below
  const detailY = panY - 0.025;

  // 5) Twin ladder-frame rails running front-to-back underneath
  const railSpan = Math.max(0.42, panWidth * 0.56);
  for (const sx of [-1, 1]) {
    const rail = new THREE.BoxGeometry(0.095, 0.075, panLength * 0.9, 1, 1, 3);
    rail.translate(center.x + sx * railSpan * 0.5, detailY, center.z);
    parts.push({ geometry: rail, material: sharedUnderbodyDrivetrainMat!, deformable: true });
  }

  // 6) Differential pumpkin, front engine sump & central driveshaft
  // (Solid front/rear axle beams are now dynamic meshes created in hydrateCarModel so they articulate live with wheels!)
  const axleY = Math.min(avgWheelY, detailY - 0.01);
  const diffGeo = new THREE.BoxGeometry(0.22, 0.16, 0.22);
  diffGeo.translate(center.x, axleY + 0.02, rearZ);
  parts.push({ geometry: diffGeo, material: sharedUnderbodyDrivetrainMat!, deformable: true });

  const sumpGeo = new THREE.BoxGeometry(Math.min(0.6, panWidth * 0.42), 0.12, 0.62);
  sumpGeo.translate(center.x, detailY - 0.015, frontZ + 0.18);
  parts.push({ geometry: sumpGeo, material: sharedUnderbodyDrivetrainMat!, deformable: true });

  const shaftLen = Math.max(0.8, Math.abs(rearZ - frontZ));
  const shaftGeo = new THREE.CylinderGeometry(0.034, 0.034, shaftLen, 8);
  shaftGeo.rotateX(Math.PI / 2);
  shaftGeo.translate(center.x, axleY + 0.02, (frontZ + rearZ) * 0.5);
  parts.push({ geometry: shaftGeo, material: sharedUnderbodyDrivetrainMat!, deformable: true });

  // 7) Exhaust pipe & muffler canister clearly visible alongside driveshaft
  const exhaustX = center.x + Math.min(0.34, panWidth * 0.26);
  const pipeLen = panLength * 0.68;
  const pipeGeo = new THREE.CylinderGeometry(0.028, 0.028, pipeLen, 8);
  pipeGeo.rotateX(Math.PI / 2);
  pipeGeo.translate(exhaustX, detailY - 0.035, center.z + 0.1);
  parts.push({ geometry: pipeGeo, material: sharedUnderbodyExhaustMat!, deformable: true });

  const mufflerGeo = new THREE.BoxGeometry(0.16, 0.09, 0.46);
  mufflerGeo.translate(exhaustX, detailY - 0.035, rearZ - 0.48);
  parts.push({ geometry: mufflerGeo, material: sharedUnderbodyExhaustMat!, deformable: true });

  return parts;
}

function measureVehicleMetrics(
  bodyBounds: THREE.Box3,
  orderedWheels: NormalizedCarTemplate['wheels']
) {
  const bSize = new THREE.Vector3();
  bodyBounds.getSize(bSize);
  const bodyHalfW = Math.max(0.75, bSize.x * 0.5);
  const bodyHalfL = Math.max(1.5, bSize.z * 0.5);
  const bodyHalfH = Math.max(0.62, Math.min(1.15, bSize.y * 0.44));

  let wheelHalfW = 0.84;
  let wheelHalfL = 1.42;
  let wheelRadius = 0.36;
  let wheelTireHalfW = 0.14;
  const wheelLocals: Array<[number, number]> = [
    [-0.84, -1.42],
    [0.84, -1.42],
    [-0.84, 1.42],
    [0.84, 1.42],
  ];
  const wheelYs: [number, number, number, number] = [0.36, 0.36, 0.36, 0.36];

  if (orderedWheels.length >= 4) {
    wheelHalfW = Math.max(
      0.58,
      orderedWheels.reduce((acc, w) => acc + Math.abs(w.x), 0) / orderedWheels.length
    );
    wheelHalfL = Math.max(
      0.95,
      orderedWheels.reduce((acc, w) => acc + Math.abs(w.z), 0) / orderedWheels.length
    );
    const rSum = orderedWheels.reduce((acc, w) => {
      if (!w.geometry.boundingBox) w.geometry.computeBoundingBox();
      const bb = w.geometry.boundingBox;
      if (!bb) return acc + 0.36;
      return acc + Math.max((bb.max.y - bb.min.y) * 0.5, (bb.max.z - bb.min.z) * 0.5);
    }, 0);
    wheelRadius = Math.max(0.24, Math.min(0.6, rSum / orderedWheels.length));

    const twSum = orderedWheels.reduce((acc, w) => {
      if (!w.geometry.boundingBox) w.geometry.computeBoundingBox();
      const bb = w.geometry.boundingBox;
      if (!bb) return acc + 0.14;
      return acc + Math.max(0.08, (bb.max.x - bb.min.x) * 0.5);
    }, 0);
    wheelTireHalfW = Math.max(0.08, Math.min(0.28, twSum / orderedWheels.length));

    for (let i = 0; i < 4; i++) {
      wheelLocals[i] = [orderedWheels[i].x, orderedWheels[i].z];
      wheelYs[i] = orderedWheels[i].y;
    }
  }
  return { wheelHalfW, wheelHalfL, wheelRadius, wheelTireHalfW, wheelLocals, wheelYs, bodyHalfW, bodyHalfL, bodyHalfH };
}

function mapMaterialList(
  mat: THREE.Material | THREE.Material[],
  fn: (m: THREE.Material) => THREE.Material
): THREE.Material | THREE.Material[] {
  return Array.isArray(mat) ? mat.map(fn) : fn(mat);
}

const WHEEL_NAME_RE = /wheel/i;

interface FbxLoadConfig {
  kind: CarKind;
  file: string;
  scale: number;
  isPolice?: boolean;
  hoverWheelFix?: boolean;
  skipMeshes?: RegExp;
  lightbarY?: number;
  lightbarZ?: number;
}

const FBX_CAR_CONFIGS: FbxLoadConfig[] = [
  { kind: 'tristar', file: 'Tristar Racer.fbx', scale: 0.0105 },
  { kind: 'beatall', file: 'Beatall.fbx', scale: 0.012 },
  { kind: 'landyroamer', file: 'Landyroamer.fbx', scale: 0.0115 },
  { kind: 'hilux', file: 'Toyoyo Highlight.fbx', scale: 0.0102 },
  {
    kind: 'police_pickup',
    file: 'Toyoyo Highlight.fbx',
    scale: 0.0102,
    isPolice: true,
    lightbarY: 1.98,
    lightbarZ: -0.02,
  },
];

async function loadFbxCarTemplate(
  cfg: FbxLoadConfig,
  paletteTex: THREE.Texture,
  policePaletteTex: THREE.Texture
): Promise<NormalizedCarTemplate> {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (url.includes('387359c5580f06c08c266126b3b46db47e48ba44.png')) {
      return '/assets/cars/387359c5580f06c08c266126b3b46db47e48ba44.png';
    }
    return url;
  });

  const loader = new FBXLoader(manager);
  loader.setPath('/assets/cars/');
  const raw = await loader.loadAsync(cfg.file);
  raw.updateMatrixWorld(true);

  const chosenTex = cfg.isPolice ? policePaletteTex : paletteTex;

  // Collect world-baked geometries first so we know exact overall bounding box & center
  const rawEntries: Array<{
    name: string;
    geo: THREE.BufferGeometry;
    mat: THREE.Material | THREE.Material[];
    isWheel: boolean;
  }> = [];

  const bodyBounds = new THREE.Box3();
  let minWorldY = Infinity;

  raw.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    if (cfg.skipMeshes && cfg.skipMeshes.test(mesh.name)) return;

    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    // Rotate -90 deg around Y so FBX -X forward becomes -Z (game forward), +Z left becomes -X
    geo.rotateY(-Math.PI / 2);
    geo.scale(cfg.scale, cfg.scale, cfg.scale);
    geo.computeBoundingBox();

    const isWheel = WHEEL_NAME_RE.test(mesh.name);
    if (isWheel && cfg.hoverWheelFix && geo.boundingBox) {
      // docLorean hover wheels are flat horizontally; stand them upright around their center
      const wSize = new THREE.Vector3();
      const wCenter = new THREE.Vector3();
      geo.boundingBox.getSize(wSize);
      geo.boundingBox.getCenter(wCenter);
      if (wSize.y < wSize.z * 0.5) {
        geo.translate(-wCenter.x, -wCenter.y, -wCenter.z);
        geo.rotateZ(Math.PI / 2);
        // Drop down so tire bottom touches ~0
        geo.translate(wCenter.x * 0.94, wSize.z * 0.47, wCenter.z);
        geo.computeBoundingBox();
      }
    }

    if (geo.boundingBox) {
      if (!isWheel) bodyBounds.union(geo.boundingBox);
      minWorldY = Math.min(minWorldY, geo.boundingBox.min.y);
    }

    const mat = mapMaterialList(mesh.material, (m) => tuneFbxCarMaterial(m, chosenTex));
    rawEntries.push({ name: mesh.name, geo, mat, isWheel });
  });

  // Center X and Z around main body center, and ground minY to 0
  const bodyCenter = new THREE.Vector3();
  bodyBounds.getCenter(bodyCenter);
  const shiftX = -bodyCenter.x;
  const shiftY = Number.isFinite(minWorldY) ? -minWorldY : 0;
  const shiftZ = -bodyCenter.z;

  const bodyMeshes: NormalizedCarTemplate['bodyMeshes'] = [];
  const wheelCandidates: Array<{
    geo: THREE.BufferGeometry;
    mat: THREE.Material | THREE.Material[];
    cx: number;
    cy: number;
    cz: number;
  }> = [];

  for (const entry of rawEntries) {
    entry.geo.translate(shiftX, shiftY, shiftZ);
    entry.geo.computeBoundingBox();
    entry.geo.computeVertexNormals();

    if (entry.isWheel && entry.geo.boundingBox) {
      const c = new THREE.Vector3();
      entry.geo.boundingBox.getCenter(c);
      // Center each wheel geometry at its own axle origin (0, 0, 0) for clean steering & spinning
      entry.geo.translate(-c.x, -c.y, -c.z);
      wheelCandidates.push({
        geo: entry.geo,
        mat: entry.mat,
        cx: c.x,
        cy: c.y,
        cz: c.z,
      });
    } else {
      // Every non-wheel structural mesh (body, cabin, interior, glass, bumpers, frames, lights)
      // deforms coherently together in 3D when the vehicle takes an impact.
      bodyMeshes.push({ geometry: entry.geo, material: entry.mat, deformable: true });
    }
  }

  // Sort wheels into canonical [FL, FR, RL, RR] order based on car-local position
  // Front = z < 0, Rear = z >= 0; Left = x < 0, Right = x >= 0
  const fl = wheelCandidates.find((w) => w.cz < 0 && w.cx < 0) ?? wheelCandidates[0];
  const fr = wheelCandidates.find((w) => w.cz < 0 && w.cx >= 0) ?? wheelCandidates[1];
  const rl = wheelCandidates.find((w) => w.cz >= 0 && w.cx < 0) ?? wheelCandidates[2];
  const rr = wheelCandidates.find((w) => w.cz >= 0 && w.cx >= 0) ?? wheelCandidates[3];
  const orderedWheels = [fl, fr, rl, rr].filter(Boolean).map((w) => ({
    geometry: w.geo,
    material: w.mat,
    x: w.cx,
    y: w.cy,
    z: w.cz,
  }));

  bodyBounds.translate(new THREE.Vector3(shiftX, shiftY, shiftZ));
  const underbodyParts = buildVehicleUnderbodyMeshes(bodyBounds, orderedWheels);
  bodyMeshes.push(...underbodyParts);
  const metrics = measureVehicleMetrics(bodyBounds, orderedWheels);

  return {
    kind: cfg.kind,
    bodyMeshes,
    wheels: orderedWheels,
    isPolice: Boolean(cfg.isPolice),
    lightbarY: cfg.lightbarY ?? bodyBounds.max.y + 0.04,
    lightbarZ: cfg.lightbarZ ?? 0,
    headlightZ: bodyBounds.min.z + 0.05,
    taillightZ: bodyBounds.max.z - 0.05,
    ...metrics,
  };
}

export function splitRearAxleGeometry(geo: THREE.BufferGeometry): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = nonIdx.attributes.position as THREE.BufferAttribute;
  const norm = nonIdx.attributes.normal as THREE.BufferAttribute | undefined;
  const uv = nonIdx.attributes.uv as THREE.BufferAttribute | undefined;

  const srcGroups =
    nonIdx.groups.length > 0
      ? nonIdx.groups
      : [{ start: 0, count: pos.count, materialIndex: 0 }];

  const resolveMatIdx = (vertIdx: number): number => {
    for (const grp of srcGroups) {
      if (vertIdx >= grp.start && vertIdx < grp.start + grp.count) {
        return grp.materialIndex ?? 0;
      }
    }
    return 0;
  };

  interface Bucket {
    pos: number[];
    norm: number[];
    uv: number[];
  }
  const makeBucketMap = () => new Map<number, Bucket>();
  const leftBuckets = makeBucketMap();
  const rightBuckets = makeBucketMap();

  const getBucket = (map: Map<number, Bucket>, matIdx: number): Bucket => {
    let b = map.get(matIdx);
    if (!b) {
      b = { pos: [], norm: [], uv: [] };
      map.set(matIdx, b);
    }
    return b;
  };

  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const matIdx = resolveMatIdx(i);
    const dst = getBucket(cx < 0 ? leftBuckets : rightBuckets, matIdx);

    for (let k = 0; k < 3; k++) {
      const vi = i + k;
      dst.pos.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
      if (norm) dst.norm.push(norm.getX(vi), norm.getY(vi), norm.getZ(vi));
      if (uv) dst.uv.push(uv.getX(vi), uv.getY(vi));
    }
  }

  const makeGeo = (buckets: Map<number, Bucket>) => {
    const g = new THREE.BufferGeometry();
    const p: number[] = [];
    const n: number[] = [];
    const u: number[] = [];
    const indices = Array.from(buckets.keys()).sort((a, b) => a - b);

    for (const matIdx of indices) {
      const b = buckets.get(matIdx)!;
      if (b.pos.length === 0) continue;
      const startVert = p.length / 3;
      const vertCount = b.pos.length / 3;
      for (let i = 0; i < b.pos.length; i++) p.push(b.pos[i]);
      for (let i = 0; i < b.norm.length; i++) n.push(b.norm[i]);
      for (let i = 0; i < b.uv.length; i++) u.push(b.uv[i]);
      if (nonIdx.groups.length > 0) {
        g.addGroup(startVert, vertCount, matIdx);
      }
    }

    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (n.length === p.length && p.length > 0) {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    } else if (p.length > 0) {
      g.computeVertexNormals();
    }
    if (u.length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.computeBoundingBox();
    return g;
  };

  return [makeGeo(leftBuckets), makeGeo(rightBuckets)];
}

function tuneCopMaterial(mat: THREE.Material): THREE.MeshStandardMaterial {
  const src = mat as THREE.MeshPhongMaterial & { name?: string };
  const name = (src.name || '').toLowerCase();
  const color = src.color ? src.color.clone() : new THREE.Color(0xffffff);

  if (name === 'white') {
    return new THREE.MeshStandardMaterial({ name: src.name, color: 0xeef2f7, roughness: 0.34, metalness: 0.25, side: THREE.DoubleSide });
  }
  if (name === 'windows') {
    return new THREE.MeshStandardMaterial({ name: src.name, color: 0x162230, roughness: 0.14, metalness: 0.45, side: THREE.DoubleSide });
  }
  if (name === 'headlights') {
    return new THREE.MeshStandardMaterial({
      name: src.name,
      color: 0xfff3c4,
      emissive: 0xffdf80,
      emissiveIntensity: 1.2,
      roughness: 0.2,
      side: THREE.DoubleSide,
    });
  }
  if (name === 'taillights') {
    return new THREE.MeshStandardMaterial({
      name: src.name,
      color: 0x991111,
      emissive: 0xff2211,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      side: THREE.DoubleSide,
    });
  }
  if (name === 'bluelights') {
    return new THREE.MeshStandardMaterial({
      name: src.name,
      color: 0x1d4ed8,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      side: THREE.DoubleSide,
    });
  }
  if (name === 'whitelights') {
    return new THREE.MeshStandardMaterial({
      name: src.name,
      color: 0xe2e8f0,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      side: THREE.DoubleSide,
    });
  }
  if (name === 'black') {
    return new THREE.MeshStandardMaterial({ name: src.name, color: 0x1b1e24, roughness: 0.78, metalness: 0.14, side: THREE.DoubleSide });
  }
  return new THREE.MeshStandardMaterial({
    name: src.name,
    color: color.multiplyScalar(1.3),
    roughness: 0.42,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });
}

async function loadCopCarTemplate(): Promise<NormalizedCarTemplate> {
  const mtlLoader = new MTLLoader();
  mtlLoader.setPath('/assets/cars/');
  const materials = await mtlLoader.loadAsync('Cop.mtl');
  materials.preload();

  const objLoader = new OBJLoader();
  objLoader.setMaterials(materials);
  objLoader.setPath('/assets/cars/');
  const raw = await objLoader.loadAsync('Cop.obj');

  const scale = 1.18;
  let minY = Infinity;

  const entries: Array<{
    name: string;
    geo: THREE.BufferGeometry;
    mat: THREE.Material | THREE.Material[];
  }> = [];

  raw.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const geo = mesh.geometry.clone();
    // Cop.obj faces +Z -> rotate PI around Y so front faces -Z (game forward)
    geo.rotateY(Math.PI);
    geo.scale(scale, scale, scale);
    geo.computeBoundingBox();
    if (geo.boundingBox) minY = Math.min(minY, geo.boundingBox.min.y);
    const mat = mapMaterialList(mesh.material, tuneCopMaterial);
    entries.push({ name: mesh.name, geo, mat });
  });

  const shiftY = Number.isFinite(minY) ? -minY : 0;
  const bodyMeshes: NormalizedCarTemplate['bodyMeshes'] = [];
  const wheelCandidates: Array<{
    geo: THREE.BufferGeometry;
    mat: THREE.Material | THREE.Material[];
    cx: number;
    cy: number;
    cz: number;
  }> = [];

  for (const e of entries) {
    e.geo.translate(0, shiftY, 0);
    e.geo.computeBoundingBox();

    if (/BackWheels/i.test(e.name)) {
      const [leftGeo, rightGeo] = splitRearAxleGeometry(e.geo);
      for (const sideGeo of [leftGeo, rightGeo]) {
        const c = new THREE.Vector3();
        sideGeo.boundingBox!.getCenter(c);
        sideGeo.translate(-c.x, -c.y, -c.z);
        wheelCandidates.push({ geo: sideGeo, mat: e.mat, cx: c.x, cy: c.y, cz: c.z });
      }
    } else if (/Wheel/i.test(e.name)) {
      const c = new THREE.Vector3();
      e.geo.boundingBox!.getCenter(c);
      e.geo.translate(-c.x, -c.y, -c.z);
      wheelCandidates.push({ geo: e.geo, mat: e.mat, cx: c.x, cy: c.y, cz: c.z });
    } else {
      bodyMeshes.push({ geometry: e.geo, material: e.mat, deformable: true });
    }
  }

  const fl = wheelCandidates.find((w) => w.cz < 0 && w.cx < 0) ?? wheelCandidates[0];
  const fr = wheelCandidates.find((w) => w.cz < 0 && w.cx >= 0) ?? wheelCandidates[1];
  const rl = wheelCandidates.find((w) => w.cz >= 0 && w.cx < 0) ?? wheelCandidates[2];
  const rr = wheelCandidates.find((w) => w.cz >= 0 && w.cx >= 0) ?? wheelCandidates[3];

  const orderedWheels = [fl, fr, rl, rr].filter(Boolean).map((w) => ({
    geometry: w.geo,
    material: w.mat,
    x: w.cx,
    y: w.cy,
    z: w.cz,
  }));

  const copBodyBounds = new THREE.Box3();
  for (const bm of bodyMeshes) {
    if (!bm.geometry.boundingBox) bm.geometry.computeBoundingBox();
    if (bm.geometry.boundingBox) copBodyBounds.union(bm.geometry.boundingBox);
  }
  const copUnderbody = buildVehicleUnderbodyMeshes(copBodyBounds, orderedWheels);
  bodyMeshes.push(...copUnderbody);
  const copMetrics = measureVehicleMetrics(copBodyBounds, orderedWheels);

  return {
    kind: 'police_car',
    bodyMeshes,
    wheels: orderedWheels,
    isPolice: true,
    lightbarY: 1.44,
    lightbarZ: 0.08,
    headlightZ: -2.15,
    taillightZ: 2.15,
    ...copMetrics,
  };
}

let cachedBundlePromise: Promise<GameAssetBundle> | null = null;

export function loadGameAssets(): Promise<GameAssetBundle> {
  if (cachedBundlePromise) return cachedBundlePromise;

  cachedBundlePromise = (async () => {
    const texLoader = new THREE.TextureLoader();
    const paletteTex = await texLoader.loadAsync('/assets/cars/387359c5580f06c08c266126b3b46db47e48ba44.png');
    paletteTex.colorSpace = THREE.SRGBColorSpace;
    const policePaletteTex = createPolicePaletteTexture(paletteTex.image as HTMLImageElement);

    const [weaponList, fbxCars, copCar] = await Promise.all([
      Promise.all(WEAPON_CONFIGS.map(loadWeaponTemplate)),
      Promise.all(FBX_CAR_CONFIGS.map((cfg) => loadFbxCarTemplate(cfg, paletteTex, policePaletteTex))),
      loadCopCarTemplate(),
    ]);

    const weapons = {} as Record<FirearmId, WeaponAssetTemplate>;
    for (const w of weaponList) {
      weapons[w.id] = w;
    }

    const cars = {} as Record<CarKind, NormalizedCarTemplate>;
    for (const c of fbxCars) {
      cars[c.kind] = c;
    }
    cars.police_car = copCar;

    return {
      weapons,
      cars,
      dispose: () => {
        paletteTex.dispose();
        policePaletteTex.dispose();
      },
    };
  })();

  return cachedBundlePromise;
}

function clearGroup(g: THREE.Group): void {
  while (g.children.length > 0) {
    g.remove(g.children[0]);
  }
}

let sharedPoliceTrimMat: THREE.MeshStandardMaterial | null = null;
let sharedPoliceBadgeMat: THREE.MeshStandardMaterial | null = null;
let sharedPoliceBarGeo: THREE.BoxGeometry | null = null;
let sharedPoliceLampGeo: THREE.BoxGeometry | null = null;
let sharedDoorBadgeGeo: THREE.PlaneGeometry | null = null;
let sharedHoodBadgeGeo: THREE.PlaneGeometry | null = null;
let sharedTailBadgeGeo: THREE.PlaneGeometry | null = null;

type BodyPart = NormalizedCarTemplate['bodyMeshes'][number];

const mergedBodyCache = new WeakMap<NormalizedCarTemplate, BodyPart[]>();

/** Une las piezas opacas de la carrocería que comparten material: misma imagen, muchos menos draw calls. */
function getMergedBodyParts(tpl: NormalizedCarTemplate): BodyPart[] {
  const cached = mergedBodyCache.get(tpl);
  if (cached) return cached;
  const groups = new Map<string, BodyPart[]>();
  const out: BodyPart[] = [];
  for (const part of tpl.bodyMeshes) {
    const mat = part.material;
    if (Array.isArray(mat) || mat.transparent) {
      out.push(part);
      continue;
    }
    const g = part.geometry;
    const attrs = Object.keys(g.attributes).sort().join(',');
    const key = `${mat.uuid}|${part.deformable}|${g.index ? 1 : 0}|${attrs}`;
    const list = groups.get(key);
    if (list) list.push(part);
    else groups.set(key, [part]);
  }
  for (const list of groups.values()) {
    const merged = list.length > 1 ? mergeGeometries(list.map((p) => p.geometry)) : null;
    if (merged) out.push({ ...list[0], geometry: merged });
    else out.push(...list);
  }
  mergedBodyCache.set(tpl, out);
  return out;
}

let strutAssets: {
  piston: THREE.BufferGeometry;
  damper: THREE.BufferGeometry;
  coil: THREE.BufferGeometry;
  axle: THREE.BufferGeometry;
  chrome: THREE.MeshStandardMaterial;
  springBlue: THREE.MeshStandardMaterial;
  springYellow: THREE.MeshStandardMaterial;
} | null = null;

/** Amortiguadores compartidos por todos los autos (antes se creaban de nuevo por cada auto). */
function getStrutAssets() {
  if (strutAssets) return strutAssets;
  const ring = new THREE.TorusGeometry(0.056, 0.012, 6, 12);
  ring.rotateX(Math.PI / 2);
  const rings = [0, 1, 2, 3, 4].map((i) => {
    const g = ring.clone();
    g.rotateX(0.09);
    g.translate(0, (i - 2) * 0.16, 0);
    return g;
  });
  const coil = mergeGeometries(rings)!;
  rings.forEach((g) => g.dispose());
  ring.dispose();
  const axle = new THREE.CylinderGeometry(0.046, 0.046, 1, 8);
  axle.rotateZ(Math.PI / 2);
  const spring = (color: number) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.35 });
  strutAssets = {
    piston: new THREE.CylinderGeometry(0.022, 0.022, 1, 8),
    damper: new THREE.CylinderGeometry(0.044, 0.04, 1, 8),
    coil,
    axle,
    chrome: new THREE.MeshStandardMaterial({ color: 0xd0d7e2, roughness: 0.25, metalness: 0.85 }),
    springBlue: spring(0x3b82f6),
    springYellow: spring(0xeab308),
  };
  return strutAssets;
}

export function hydrateCarModel(
  shell: PS2CarModel,
  bundle: GameAssetBundle,
  kind: CarKind
): void {
  const tpl = bundle.cars[kind];
  if (!tpl) return;

  // Clear existing visuals inside shell
  clearGroup(shell.bodyGroup);
  clearGroup(shell.wheelFLPivot);
  clearGroup(shell.wheelFRPivot);
  for (let i = shell.chassisPivot.children.length - 1; i >= 0; i--) {
    const child = shell.chassisPivot.children[i];
    if (child !== shell.bodyGroup && child !== shell.wheelFLPivot && child !== shell.wheelFRPivot) {
      shell.chassisPivot.remove(child);
    }
  }
  if (shell.blueLight) {
    shell.root.remove(shell.blueLight);
    shell.blueLight = undefined;
  }
  if (shell.redLight) {
    shell.root.remove(shell.redLight);
    shell.redLight = undefined;
  }

  shell.deform = [];
  shell.wheelSpinMeshes = [];
  shell.tireBase = [];
  shell.brakeLights = [];
  shell.headlights = [];
  shell.lightBlueMat = undefined;
  shell.lightRedMat = undefined;

  // 1. Body meshes (clone geometry only if deformable; share immutable materials across instances)
  for (const part of getMergedBodyParts(tpl)) {
    const geo = part.deformable ? part.geometry.clone() : part.geometry;
    const mesh = new THREE.Mesh(geo, part.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shell.bodyGroup.add(mesh);

    if (part.deformable) {
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const deformEntry: DeformMesh = {
        mesh,
        base: Float32Array.from(pos.array as Float32Array),
      };
      shell.deform.push(deformEntry);
    }
  }

  // 2. Four independent wheel pivots & spin groups in [FL, FR, RL, RR] order (share geometry & material)
  const fl = tpl.wheels[0];
  const fr = tpl.wheels[1];
  const rl = tpl.wheels[2];
  const rr = tpl.wheels[3];

  const makeWheelSpin = (w: NormalizedCarTemplate['wheels'][number]): THREE.Group => {
    const spin = new THREE.Group();
    const mesh = new THREE.Mesh(w.geometry, w.material);
    mesh.castShadow = true;
    spin.add(mesh);
    shell.wheelSpinMeshes.push(spin);
    shell.tireBase.push({ y: 0 });
    return spin;
  };

  shell.wheelHalfW = tpl.wheelHalfW;
  shell.wheelHalfL = tpl.wheelHalfL;
  shell.wheelRadius = tpl.wheelRadius;
  shell.wheelTireHalfW = tpl.wheelTireHalfW;
  shell.wheelLocals = tpl.wheelLocals.map(([x, z]) => [x, z]);
  shell.wheelYs = [...tpl.wheelYs];
  shell.bodyHalfW = tpl.bodyHalfW;
  shell.bodyHalfL = tpl.bodyHalfL;
  shell.bodyHalfH = tpl.bodyHalfH;
  shell.bodyRollCenterY = Math.max(0.32, Math.min(0.56, tpl.wheelRadius * 1.15));
  shell.tireFlatDrop = [0, 0, 0, 0];
  shell.wheelStruts = [];
  shell.axleBeams = [];

  if (fl) {
    shell.wheelFLPivot.position.set(fl.x, fl.y, fl.z);
    shell.wheelFLPivot.add(makeWheelSpin(fl));
    shell.tireBase[0] = { y: fl.y };
  }
  if (fr) {
    shell.wheelFRPivot.position.set(fr.x, fr.y, fr.z);
    shell.wheelFRPivot.add(makeWheelSpin(fr));
    shell.tireBase[1] = { y: fr.y };
  }
  if (rl) {
    const spin = makeWheelSpin(rl);
    spin.position.set(rl.x, rl.y, rl.z);
    shell.chassisPivot.add(spin);
    shell.tireBase[2] = { y: rl.y };
  }
  if (rr) {
    const spin = makeWheelSpin(rr);
    spin.position.set(rr.x, rr.y, rr.z);
    shell.chassisPivot.add(spin);
    shell.tireBase[3] = { y: rr.y };
  }

  // Real telescopic coilover shock absorbers (chrome piston + outer damper cylinder + spring coils)
  // connecting each grounded wheel hub directly to its moving mount point on bodyGroup.
  ensureUnderbodyMaterials();
  const strut = getStrutAssets();
  const unitAxleGeo = strut.axle;

  for (const w of [fl, fr, rl, rr]) {
    if (!w) continue;
    const signX = w.x < 0 ? -1 : 1;
    const strutGroup = new THREE.Group();
    const piston = new THREE.Mesh(strut.piston, strut.chrome);
    const damper = new THREE.Mesh(strut.damper, sharedUnderbodyDrivetrainMat!);
    const coil = new THREE.Group();
    coil.add(new THREE.Mesh(strut.coil, tpl.isPolice ? strut.springBlue : strut.springYellow));
    piston.castShadow = false;
    damper.castShadow = false;
    strutGroup.add(piston, damper, coil);
    shell.chassisPivot.add(strutGroup);
    shell.wheelStruts.push({
      group: strutGroup,
      piston,
      damper,
      coil,
      anchorX: w.x - signX * Math.max(0.14, tpl.wheelTireHalfW * 1.15),
      anchorY: w.y + Math.max(0.32, tpl.wheelRadius * 0.98),
      anchorZ: w.z,
      hubX: w.x - signX * Math.max(0.06, tpl.wheelTireHalfW * 0.48),
      hubZ: w.z,
    });
  }

  if (fl && fr) {
    const fAxle = new THREE.Mesh(unitAxleGeo, sharedUnderbodyDrivetrainMat!);
    shell.chassisPivot.add(fAxle);
    shell.axleBeams.push({
      mesh: fAxle,
      leftIdx: 0,
      rightIdx: 1,
      leftX: fl.x + Math.max(0.04, tpl.wheelTireHalfW * 0.35),
      rightX: fr.x - Math.max(0.04, tpl.wheelTireHalfW * 0.35),
      z: (fl.z + fr.z) * 0.5,
    });
  }
  if (rl && rr) {
    const rAxle = new THREE.Mesh(unitAxleGeo, sharedUnderbodyDrivetrainMat!);
    shell.chassisPivot.add(rAxle);
    shell.axleBeams.push({
      mesh: rAxle,
      leftIdx: 2,
      rightIdx: 3,
      leftX: rl.x + Math.max(0.04, tpl.wheelTireHalfW * 0.35),
      rightX: rr.x - Math.max(0.04, tpl.wheelTireHalfW * 0.35),
      z: (rl.z + rr.z) * 0.5,
    });
  }

  // 3. Police details & flashing red/blue roof lightbar
  if (tpl.isPolice) {
    if (!sharedPoliceTrimMat) {
      sharedPoliceTrimMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.65, metalness: 0.35 });
      sharedPoliceBarGeo = new THREE.BoxGeometry(1.14, 0.06, 0.28);
      sharedPoliceLampGeo = new THREE.BoxGeometry(0.52, 0.12, 0.24);
    }
    const registerDeformable = (mesh: THREE.Mesh) => {
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      shell.deform.push({ mesh, base: Float32Array.from(pos.array as Float32Array) });
    };

    const barBase = new THREE.Mesh(sharedPoliceBarGeo!.clone(), sharedPoliceTrimMat);
    barBase.position.set(0, tpl.lightbarY, tpl.lightbarZ);
    shell.bodyGroup.add(barBase);
    registerDeformable(barBase);

    const lightBlueMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x2563eb,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    const lightRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    shell.lightBlueMat = lightBlueMat;
    shell.lightRedMat = lightRedMat;

    const blueLamp = new THREE.Mesh(sharedPoliceLampGeo!.clone(), lightBlueMat);
    blueLamp.position.set(-0.29, tpl.lightbarY + 0.08, tpl.lightbarZ);
    const redLamp = new THREE.Mesh(sharedPoliceLampGeo!.clone(), lightRedMat);
    redLamp.position.set(0.29, tpl.lightbarY + 0.08, tpl.lightbarZ);
    shell.bodyGroup.add(blueLamp, redLamp);
    registerDeformable(blueLamp);
    registerDeformable(redLamp);

    const blueLight = new THREE.PointLight(0x2563eb, 0, 14, 2);
    blueLight.position.set(-0.6, tpl.lightbarY + 0.38, tpl.lightbarZ);
    const redLight = new THREE.PointLight(0xef4444, 0, 14, 2);
    redLight.position.set(0.6, tpl.lightbarY + 0.38, tpl.lightbarZ);
    shell.root.add(blueLight, redLight);
    shell.blueLight = blueLight;
    shell.redLight = redLight;

    // For Police Pickup conversion, add crisp "POLICÍA" door & hood/tailgate badges
    if (kind === 'police_pickup') {
      if (!sharedPoliceBadgeMat) {
        const badgeTex = createPoliceBadgeTexture('POLICÍA');
        sharedPoliceBadgeMat = new THREE.MeshStandardMaterial({
          map: badgeTex,
          roughness: 0.45,
          metalness: 0.15,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        sharedDoorBadgeGeo = new THREE.PlaneGeometry(0.96, 0.34, 4, 2);
        sharedHoodBadgeGeo = new THREE.PlaneGeometry(0.95, 0.34, 4, 2);
        sharedTailBadgeGeo = new THREE.PlaneGeometry(0.98, 0.32, 4, 2);
      }
      for (const sx of [-1, 1]) {
        const doorBadge = new THREE.Mesh(sharedDoorBadgeGeo!.clone(), sharedPoliceBadgeMat);
        doorBadge.position.set(sx * 0.94, 0.96, -0.15);
        doorBadge.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        shell.bodyGroup.add(doorBadge);
        registerDeformable(doorBadge);
      }
      const hoodBadge = new THREE.Mesh(sharedHoodBadgeGeo!.clone(), sharedPoliceBadgeMat);
      hoodBadge.position.set(0, 1.24, -1.48);
      hoodBadge.rotation.x = -Math.PI / 2 + 0.08;
      shell.bodyGroup.add(hoodBadge);
      registerDeformable(hoodBadge);

      const tailBadge = new THREE.Mesh(sharedTailBadgeGeo!.clone(), sharedPoliceBadgeMat);
      tailBadge.position.set(0, 1.0, 2.29);
      shell.bodyGroup.add(tailBadge);
      registerDeformable(tailBadge);
    }
  }
}
