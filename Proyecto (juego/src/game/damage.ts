import { CarState } from './types';

// Hidden car durability. The player never sees these numbers: the car just gets dented,
// smokes & slows down when badly hurt, and eventually burns in motion before exploding.
export const CAR_MAX_HEALTH = 620;
export const BURN_FUSE = 4.2; // seconds a wrecked car burns (and rolls/skids if moving) before blowing up
export const BODY_SHOTS_TO_EXPLODE = 14;
export const TIRE_SHOTS_TO_POP = 2;
export const ROOF_BURN_DELAY = 6.5; // seconds upside-down while heavily damaged before igniting
const MAX_DENTS = 60;

export interface Dent {
  x: number; // car-local position (model space: x right, z toward the back, -z is the front)
  y: number;
  z: number;
  nx: number; // outward surface normal at the impact (car-local)
  ny?: number; // vertical component of outward normal (for roof/hood/underbody dents)
  nz: number;
  depth: number; // how far the panel is pushed in (metres)
  radius: number; // how wide the crease is (metres)
  energy?: number; // normalized 0..1 impact energy for metal wrinkle/crumple
  seed?: number; // deterministic wrinkle seed so adjacent meshes crease identically
}

export interface CarDamage {
  health: number;
  bodyShots: number;
  tireShots: number[]; // per wheel: FL, FR, RL, RR
  flat: boolean[];
  dents: Dent[];
  roofCrush?: number; // 0..1 accumulated vertical collapse of roof/pillars from rollovers
  cooldown: number; // stops one long scrape from registering a hundred impacts
  dirty: boolean; // visuals need a refresh
  destroyed: boolean;
  burning: boolean; // wrecked, on fire, about to blow
  fuse: number;
  popStage?: number;
  roofBurnTimer?: number; // tracks sustained inverted time before rollover fire can start
}

export function createCarDamage(): CarDamage {
  return {
    health: CAR_MAX_HEALTH,
    bodyShots: 0,
    tireShots: [0, 0, 0, 0],
    flat: [false, false, false, false],
    dents: [],
    roofCrush: 0,
    cooldown: 0,
    dirty: true,
    destroyed: false,
    burning: false,
    fuse: 0,
    popStage: 0,
    roofBurnTimer: 0,
  };
}

export function tickCarDamage(d: CarDamage, dt: number): void {
  d.cooldown = Math.max(0, d.cooldown - dt);
}

export function flatCount(d: CarDamage): number {
  return d.flat.filter(Boolean).length;
}

/** 0 = pristine, 1 = wrecked/about to burn (used to slow down heavily damaged cars) */
export function carDamageFactor(d: CarDamage): number {
  const hpRatio = Math.max(0, Math.min(1, d.health / CAR_MAX_HEALTH));
  const shotsRatio = Math.max(0, Math.min(1, 1 - d.bodyShots / BODY_SHOTS_TO_EXPLODE));
  const integrity = Math.min(hpRatio, shotsRatio);
  const roofPenalty = (d.roofCrush ?? 0) * 0.25;
  return Math.min(1, 1 - integrity + roofPenalty);
}

// World point -> car-local (model space). Same convention as the car model: root.rotation.y = yaw.
export function localFromWorld(car: CarState, wx: number, wy: number, wz: number): { x: number; y: number; z: number } {
  const dx = wx - car.x;
  const dz = wz - car.z;
  const c = Math.cos(car.yaw);
  const s = Math.sin(car.yaw);
  return { x: c * dx - s * dz, y: wy - car.y, z: s * dx + c * dz };
}

export function localDirXZ(car: CarState, nx: number, nz: number): { x: number; z: number } {
  const c = Math.cos(car.yaw);
  const s = Math.sin(car.yaw);
  return { x: c * nx - s * nz, z: s * nx + c * nz };
}

// Registers a hit that deforms the ENTIRE car structure (exterior, frames, bumpers, cabin, interior, glass).
// `nOut` points from the car surface toward whatever hit it. Optional `nOutY` enables full 3D hood/roof/floor dents.
// Returns the health lost.
export function registerImpact(
  d: CarDamage,
  car: CarState,
  wx: number,
  wy: number,
  wz: number,
  nOutX: number,
  nOutZ: number,
  speed: number,
  nOutY = 0
): number {
  if (d.destroyed || d.burning || speed < 2.6) return 0;
  if (d.cooldown > 0 && speed < 12) return 0;
  d.cooldown = speed > 16 ? 0.14 : 0.22;

  const p = localFromWorld(car, wx, wy, wz);
  const nXZ = localDirXZ(car, nOutX, nOutZ);
  const nLen = Math.hypot(nXZ.x, nOutY, nXZ.z) || 1;
  const nx = nXZ.x / nLen;
  const ny = nOutY / nLen;
  const nz = nXZ.z / nLen;

  // Visible scrapes/dents start at low speed (~2.6 m/s); high-speed slams deeply crumple the frame
  const eDent = Math.max(0, speed - 2.6);
  const energy = Math.max(0.12, Math.min(1, eDent / 16));
  const depth = Math.max(0.045, Math.min(0.6, 0.045 + 0.042 * Math.pow(eDent, 1.04)));
  const radius = Math.max(0.85, Math.min(2.15, 0.85 + 0.08 * eDent));
  const seed = (Math.round(p.x * 13) * 0.71 + Math.round(p.z * 17) * 1.13 + d.dents.length * 2.31) % 6.283;

  d.dents.push({
    x: p.x,
    y: Math.max(0.22, Math.min(1.65, p.y)),
    z: p.z,
    nx,
    ny,
    nz,
    depth,
    radius,
    energy,
    seed,
  });
  if (d.dents.length > MAX_DENTS) d.dents.shift();
  d.dirty = true;

  // Keep structural crash health sturdy so gentle bumps barely scratch it
  const eHp = Math.max(0, speed - 4.2);
  const loss = speed < 4.6 ? 0 : Math.max(0, Math.min(42, 0.72 * Math.pow(eHp, 1.38)));
  d.health = Math.max(0, d.health - loss);
  return loss;
}

/**
 * Registers roof/pillar crushing during a rollover or inverted asphalt landing.
 * Flattens upper cabin meshes, windows, pillars, and roof trims coherently together.
 */
export function registerRoofCrush(
  d: CarDamage,
  intensity: number,
  sideBias = 0
): number {
  if (d.destroyed || intensity <= 0.05) return 0;
  const prev = d.roofCrush ?? 0;
  const delta = Math.min(0.42, intensity * 0.28);
  const next = Math.min(1, prev + delta);
  d.roofCrush = next;

  // Add a wide downward structural dent across the roof/cabin greenhouse
  const crushDepth = Math.min(0.48, 0.14 + intensity * 0.26);
  const clampedBias = Math.max(-0.55, Math.min(0.55, sideBias));
  d.dents.push({
    x: clampedBias,
    y: 1.48,
    z: 0.05 + (d.dents.length % 3 - 1) * 0.28,
    nx: clampedBias * 0.45,
    ny: 0.92,
    nz: 0.05,
    depth: crushDepth,
    radius: 1.85,
    energy: Math.min(1, 0.45 + intensity * 0.55),
    seed: (d.dents.length * 1.9 + 0.7) % 6.283,
  });
  if (d.dents.length > MAX_DENTS) d.dents.shift();
  d.dirty = true;

  const loss = Math.min(14, intensity * 6.5);
  d.health = Math.max(0, d.health - loss);
  return next;
}

/**
 * Applies dramatic outward/inward blast crumpling across all panels when a car ignites or pops.
 */
export function registerBlastDeformation(d: CarDamage, count = 4, strength = 1.0): void {
  if (d.destroyed) return;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (d.dents.length * 0.37);
    const nx = Math.cos(a) * 0.85;
    const ny = 0.28 + ((i % 2) * 0.22);
    const nz = Math.sin(a) * 0.85;
    const len = Math.hypot(nx, ny, nz) || 1;
    d.dents.push({
      x: Math.cos(a) * 0.95,
      y: 0.55 + (i % 3) * 0.28,
      z: Math.sin(a) * 1.65,
      nx: nx / len,
      ny: ny / len,
      nz: nz / len,
      depth: 0.22 + 0.16 * strength,
      radius: 1.45,
      energy: Math.min(1, 0.65 * strength),
      seed: a,
    });
    if (d.dents.length > MAX_DENTS) d.dents.shift();
  }
  d.dirty = true;
}
