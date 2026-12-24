import {
  BEARD_STYLES,
  BodyType,
  CharacterConfig,
  createEmptyLoadout,
  EYE_COLORS,
  FacialExpressionId,
  Gender,
  HAIR_COLOR_PRESETS,
  HairStyleId,
  MUSTACHE_STYLES,
  SKIN_TONES,
} from '../character/types';
import { raycastAABB, WORLD_BOUNDS } from './physics';
import { RIVER_BOUNDS, getRiverBedY, isPointInWater } from './water';
import { PoliceWeaponId, StaticBox, WEAPONS } from './types';

export const MAX_WANTED_LEVEL = 6;
export const MAX_POLICE_HEAT = 165;

// Smooth progressive thresholds (no instant 0 -> 3 jump)
export const WANTED_THRESHOLDS: ReadonlyArray<number> = [
  0,   // 0 stars
  10,  // 1 star: 1-2 foot officers, pistols only
  28,  // 2 stars: 1 police car + pistol/revolver (also minimum floor on cop kill)
  54,  // 3 stars: 2 police cars + smg/shotgun/pistol/revolver
  84,  // 4 stars: 3 police cars + tactical uniforms + rifle/shotgun/smg
  116, // 5 stars: 3 police cars + 1 police helicopter
  146, // 6 stars: 3 police cars + 2 police helicopters
];

export interface SquadTargets {
  cars: number;
  helis: number;
  initialFootOfficers: number;
  maxFootOfficers: number;
}

export function heatToWantedLevel(heat: number): number {
  if (heat < WANTED_THRESHOLDS[1]) return 0;
  for (let lvl = MAX_WANTED_LEVEL; lvl >= 1; lvl--) {
    if (heat >= WANTED_THRESHOLDS[lvl]) return lvl;
  }
  return 0;
}

export function starDropHeatTarget(currentLevel: number): number {
  if (currentLevel <= 1) return 0;
  return Math.max(WANTED_THRESHOLDS[currentLevel - 1], WANTED_THRESHOLDS[currentLevel] - 2);
}

export function applyCopKillHeat(currentHeat: number): number {
  // Killing an officer immediately bumps wanted level to at least 2 stars
  return Math.min(MAX_POLICE_HEAT, Math.max(currentHeat + 9, WANTED_THRESHOLDS[2]));
}

export function getSquadTargetsForLevel(wantedLevel: number): SquadTargets {
  const lvl = Math.max(0, Math.min(MAX_WANTED_LEVEL, Math.floor(wantedLevel)));
  switch (lvl) {
    case 0:
      return { cars: 0, helis: 0, initialFootOfficers: 0, maxFootOfficers: 0 };
    case 1:
      return { cars: 0, helis: 0, initialFootOfficers: 1, maxFootOfficers: 1 };
    case 2:
      return { cars: 1, helis: 0, initialFootOfficers: 1, maxFootOfficers: 2 };
    case 3:
      return { cars: 1, helis: 0, initialFootOfficers: 2, maxFootOfficers: 2 };
    case 4:
      return { cars: 2, helis: 0, initialFootOfficers: 2, maxFootOfficers: 3 };
    case 5:
      return { cars: 2, helis: 1, initialFootOfficers: 2, maxFootOfficers: 3 };
    case 6:
    default:
      return { cars: 2, helis: 2, initialFootOfficers: 3, maxFootOfficers: 3 };
  }
}

const WEAPON_POOLS_BY_LEVEL: Record<number, ReadonlyArray<PoliceWeaponId>> = {
  1: ['pistol'],
  2: ['pistol', 'pistol', 'revolver'],
  3: ['pistol', 'revolver', 'smg', 'shotgun'],
  4: ['smg', 'shotgun', 'rifle', 'smg'],
  5: ['smg', 'shotgun', 'rifle', 'rifle'],
  6: ['rifle', 'shotgun', 'smg', 'rifle'],
};

export function pickPoliceWeaponForLevel(wantedLevel: number, seed: number): PoliceWeaponId {
  const lvl = Math.max(1, Math.min(MAX_WANTED_LEVEL, Math.floor(wantedLevel)));
  const pool = WEAPON_POOLS_BY_LEVEL[lvl] ?? WEAPON_POOLS_BY_LEVEL[1];
  const idx = Math.abs(Math.floor(seed)) % pool.length;
  return pool[idx];
}

export type PoliceUniformTier = 'patrol' | 'veteran' | 'swat';

export function getUniformTierForLevel(wantedLevel: number): PoliceUniformTier {
  if (wantedLevel >= 4) return 'swat';
  if (wantedLevel >= 3) return 'veteran';
  return 'patrol';
}

function seededRand(seed: number): () => number {
  let s = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const BODY_TYPES: ReadonlyArray<BodyType> = ['slim', 'athletic', 'robust'];
const HAIR_IDS_SHORT: ReadonlyArray<HairStyleId> = ['short', 'medium', 'curly', 'bald', 'braids'];
const HAIR_IDS_FEMALE: ReadonlyArray<HairStyleId> = ['ponytail', 'short', 'medium', 'braids'];

export function generatePoliceCharacterConfig(
  tier: PoliceUniformTier,
  seed: number,
): CharacterConfig {
  const rnd = seededRand(seed + 137);
  const pick = <T,>(arr: ReadonlyArray<T>): T => arr[Math.floor(rnd() * arr.length) % arr.length];

  const gender: Gender = rnd() < 0.74 ? 'male' : 'female';
  // Ensure all 3 body builds ('slim', 'athletic', 'robust') generate cleanly across officers
  const bodyType: BodyType = BODY_TYPES[Math.abs(Math.floor(seed)) % BODY_TYPES.length];
  const heightScale = Number((0.94 + rnd() * 0.13).toFixed(3));

  const skinTone = pick(SKIN_TONES);
  const eyeColor = pick(EYE_COLORS);
  const hairPreset = pick(HAIR_COLOR_PRESETS.slice(0, 5));
  const hairStyle = gender === 'male' ? pick(HAIR_IDS_SHORT) : pick(HAIR_IDS_FEMALE);
  const beardStyle =
    gender === 'male' && rnd() < 0.45 ? pick(BEARD_STYLES).id : 'none';
  const mustacheStyle =
    gender === 'male' && rnd() < 0.35 ? pick(MUSTACHE_STYLES).id : 'none';

  const clothing = createEmptyLoadout();
  const shirtBlues = ['#355070', '#2b4360', '#3e5c76', '#2a3d56'];
  const navyTone = pick(['#1b2738', '#1f2d42', '#172233']);

  if (tier === 'patrol') {
    clothing.shirt = { styleId: 'dress_shirt', colorHex: pick(shirtBlues), materialId: 'cotton' };
    clothing.pants = { styleId: 'dress_pants', colorHex: navyTone, materialId: 'cotton' };
    clothing.shoes = { styleId: 'boots', colorHex: '#191b20', materialId: 'leather' };
    clothing.hat = { styleId: 'police_cap', colorHex: navyTone, materialId: 'nylon_hivis' };
    clothing.accessories = {
      styleId: rnd() < 0.25 ? 'sunglasses' : 'utility_belt',
      colorHex: '#1b1d23',
      materialId: 'leather',
    };
  } else if (tier === 'veteran') {
    clothing.shirt = { styleId: 'dress_shirt', colorHex: '#2f4562', materialId: 'cotton' };
    clothing.jacket = { styleId: 'police_jacket', colorHex: navyTone, materialId: 'nylon_hivis' };
    clothing.vest =
      rnd() < 0.65
        ? { styleId: 'tactical_vest', colorHex: '#1b2028', materialId: 'nylon_hivis' }
        : { styleId: 'none', colorHex: '#1b2028', materialId: 'nylon_hivis' };
    clothing.pants = { styleId: rnd() < 0.5 ? 'cargo' : 'dress_pants', colorHex: navyTone, materialId: 'cotton' };
    clothing.shoes = { styleId: 'boots', colorHex: '#17191e', materialId: 'leather' };
    clothing.gloves = { styleId: 'tactical', colorHex: '#1f2229', materialId: 'leather' };
    clothing.hat = { styleId: 'police_cap', colorHex: navyTone, materialId: 'nylon_hivis' };
    clothing.accessories = { styleId: 'utility_belt', colorHex: '#1b1d23', materialId: 'leather' };
  } else {
    // SWAT / Tactical Unit (4★ - 6★)
    clothing.shirt = { styleId: 'tshirt', colorHex: '#1c2129', materialId: 'cotton' };
    clothing.jacket = { styleId: 'police_jacket', colorHex: '#182130', materialId: 'nylon_hivis' };
    clothing.vest = { styleId: 'tactical_vest', colorHex: '#141921', materialId: 'nylon_hivis' };
    clothing.pants = { styleId: 'cargo', colorHex: '#18202c', materialId: 'cotton' };
    clothing.shoes = { styleId: 'boots', colorHex: '#14161a', materialId: 'leather' };
    clothing.gloves = { styleId: 'tactical', colorHex: '#1b1e24', materialId: 'leather' };
    clothing.hat = { styleId: 'tactical_helmet', colorHex: '#161b23', materialId: 'nylon_hivis' };
    clothing.accessories = {
      styleId: rnd() < 0.25 ? 'gas_mask' : 'utility_belt',
      colorHex: '#181a20',
      materialId: 'leather',
    };
  }

  return {
    gender,
    skinToneId: skinTone.id,
    eyeColorId: eyeColor.id,
    baseFinish: 'underwear',
    morphs: {
      bodyType,
      heightScale,
      jawWidth: Number(((rnd() - 0.5) * 1.1).toFixed(2)),
      cheekbones: Number(((rnd() - 0.5) * 1.0).toFixed(2)),
      eyeSize: Number(((rnd() - 0.5) * 0.7).toFixed(2)),
      noseWidth: Number(((rnd() - 0.5) * 0.9).toFixed(2)),
      mouthFullness: Number(((rnd() - 0.5) * 0.8).toFixed(2)),
      testExpression: 0,
    },
    hairStyle,
    beardStyle,
    mustacheStyle,
    hairColorHex: hairPreset.hex,
    hairGrayscale: false,
    clothing,
  };
}

export type OfficerBehaviorState =
  | 'advancing'
  | 'moving_to_cover'
  | 'in_cover'
  | 'peeking'
  | 'reloading'
  | 'searching'
  | 'returning_to_car'
  | 'in_car'
  | 'dead';

export interface CoverCarObstacle {
  id: string;
  x: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
  isPoliceCar: boolean;
  /** Auto incendiándose (a punto de explotar): jamás sirve como cobertura y hay que alejarse */
  burning?: boolean;
  /** Índice del patrullero dueño (slot del PoliceCarUnit); coincide con officer.carSlotIndex */
  slotIdx?: number;
}

export interface PoliceOfficerState {
  id: number;
  seed: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  aimPitch: number;
  walkDist: number;
  speedRatio: number;
  walkDir: number;
  strafeRatio: number;
  crouch: number;
  targetCrouch: number;
  hp: number;
  maxHp: number;
  weapon: PoliceWeaponId;
  ammo: number;
  magSize: number;
  reloadTimer: number;
  reloadDuration: number;
  fireCooldown: number;
  burstRemaining: number;
  recoilKick: number;
  aiming: boolean;
  behavior: OfficerBehaviorState;
  stateTimer: number;
  suppressedTimer: number;
  painTimer: number;
  coverX: number;
  coverZ: number;
  coverId: string | null;
  peekOffsetX: number;
  peekOffsetZ: number;
  strafeSign: number;
  hitFlash: number;
  deadTimer: number;
  fallPitch: number;
  fallRoll: number;
  expression: FacialExpressionId;
  uniformTier: PoliceUniformTier;
  config: CharacterConfig;
  carSlotIndex: number;
  /** Su patrullero sigue operativo: posición (y yaw) a la que volver para subir y perseguir */
  hasCar: boolean;
  carX: number;
  carZ: number;
  carYaw: number;
  /** La IA lo pidió: el motor lo sube al patrullero y el auto vuelve a perseguir */
  boardCarRequest: boolean;
  /** Gracia tras bajarse del patrullero: evita el baile bajar/subir cuando el sospechoso se mueve */
  remountGraceTimer: number;
  /** Huyendo de un auto incendiado: corre lejos de fleeFrom mientras dure */
  fleeTimer: number;
  fleeFromX: number;
  fleeFromZ: number;
}

export interface OfficerStepResult {
  firedShot: boolean;
  shotOriginX: number;
  shotOriginY: number;
  shotOriginZ: number;
  shotDirX: number;
  shotDirY: number;
  shotDirZ: number;
  weapon: PoliceWeaponId;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function createPoliceOfficer(
  id: number,
  x: number,
  z: number,
  yaw: number,
  wantedLevel: number,
  seed: number,
  carSlotIndex = -1,
): PoliceOfficerState {
  const tier = getUniformTierForLevel(wantedLevel);
  const weapon = pickPoliceWeaponForLevel(wantedLevel, seed);
  const spec = WEAPONS[weapon];
  const maxHp = tier === 'swat' ? 135 : tier === 'veteran' ? 105 : 85;
  const config = generatePoliceCharacterConfig(tier, seed);

  return {
    id,
    seed,
    x,
    y: 0,
    z,
    vx: 0,
    vz: 0,
    yaw,
    aimPitch: 0,
    walkDist: 0,
    speedRatio: 0,
    walkDir: 1,
    strafeRatio: 0,
    crouch: 0,
    targetCrouch: 0,
    hp: maxHp,
    maxHp,
    weapon,
    ammo: spec.magSize,
    magSize: spec.magSize,
    reloadTimer: 0,
    reloadDuration: spec.reloadDuration,
    fireCooldown: 0.45 + (Math.abs(seed) % 5) * 0.12,
    burstRemaining: 0,
    recoilKick: 0,
    aiming: false,
    behavior: 'advancing',
    stateTimer: 0.4,
    suppressedTimer: 0,
    painTimer: 0,
    coverX: x,
    coverZ: z,
    coverId: null,
    peekOffsetX: 0,
    peekOffsetZ: 0,
    strafeSign: seed % 2 === 0 ? 1 : -1,
    hitFlash: 0,
    deadTimer: 0,
    fallPitch: 0,
    fallRoll: 0,
    expression: 'angry',
    uniformTier: tier,
    config,
    carSlotIndex,
    hasCar: false,
    carX: x,
    carZ: z,
    carYaw: yaw,
    boardCarRequest: false,
    remountGraceTimer: 0,
    fleeTimer: 0,
    fleeFromX: 0,
    fleeFromZ: 0,
  };
}

/** Profundidad (m) hasta la que un policía a pie puede vadear. Más hondo que esto no entra. */
const OFFICER_MAX_WADE_DEPTH = 1.2;

// ===================== Persecución ida-y-vuelta =====================
// El sospechoso (a pie) más lejos que esto: el oficial deja de seguirlo a pie,
// vuelve a SU patrullero, se sube y la persecución sigue en auto.
export const REMOUNT_ON_FOOT_DIST = 24;
// Sospechoso a pie RETROCEDIENDO (alejándose) más lejos que esto: remonta ya (persigue en auto).
export const REMOUNT_ESCAPING_ON_FOOT_DIST = 16;
// Sospechoso en vehículo más lejos que esto (y en movimiento): vuelve al patrullero.
export const REMOUNT_IN_VEHICLE_DIST = 15;
// Fuera del alcance práctico de sus armas: vuelve al patrullero y persigue en auto.
export const REMOUNT_OUT_OF_RANGE = 34;
// Peleando a pie: si se aleja MÁS que esto de SU patrullero, vuelve a él (correa táctica).
export const FOOT_LEASH_FROM_OWN_CAR = 18;
// Cobertura ajena (otros coches / cajas): solo se acepta a menos de esto de SU patrullero.
// Nunca más cruzan media pista para esconderse detrás de cualquier cosa rara.
export const COVER_LEASH_FROM_OWN_CAR = 11;

/** Agua honda: los policías a pie no entran; se quedan en la orilla y la persecución sigue en lancha. */
function isDeepWaterForOfficer(x: number, z: number): boolean {
  if (!isPointInWater(x, z, 0.6)) return false;
  return RIVER_BOUNDS.surfaceY - getRiverBedY(x, z) > OFFICER_MAX_WADE_DEPTH;
}

function isPointBlockedForOfficer(
  x: number,
  z: number,
  boxes: ReadonlyArray<StaticBox>,
  carObstacles: ReadonlyArray<CoverCarObstacle> = [],
): boolean {
  if (isDeepWaterForOfficer(x, z)) return true;
  if (
    x < WORLD_BOUNDS.minX + 2.5 ||
    x > WORLD_BOUNDS.maxX - 2.5 ||
    z < WORLD_BOUNDS.minZ + 2.5 ||
    z > WORLD_BOUNDS.maxZ - 2.5
  ) {
    return true;
  }
  for (const b of boxes) {
    if (b.isRamp || b.minY > 1.7) continue;
    if (x > b.minX - 0.55 && x < b.maxX + 0.55 && z > b.minZ - 0.55 && z < b.maxZ + 0.55) {
      return true;
    }
  }
  for (const car of carObstacles) {
    const dx = x - car.x;
    const dz = z - car.z;
    const cy = Math.cos(car.yaw);
    const sy = Math.sin(car.yaw);
    const lx = dx * cy - dz * sy;
    const lz = dx * sy + dz * cy;
    if (Math.abs(lx) < car.halfW + 0.42 && Math.abs(lz) < car.halfL + 0.42) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves solid officer-vs-vehicle OBB penetration so officers never clip through cars
 * when taking cover behind hoods, doors, or trunks.
 */
export function resolveOfficerCarCollision(
  officer: PoliceOfficerState,
  carObstacles: ReadonlyArray<CoverCarObstacle>,
  radius = 0.48,
): void {
  for (const car of carObstacles) {
    const dx = officer.x - car.x;
    const dz = officer.z - car.z;
    const maxR = Math.hypot(car.halfW, car.halfL) + radius + 0.25;
    if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;

    const cy = Math.cos(car.yaw);
    const sy = Math.sin(car.yaw);
    // Transform into car local frame: +X = right, +Z = rear (since world forward = -sin, -cos)
    const lx = dx * cy - dz * sy;
    const lz = dx * sy + dz * cy;
    const extW = car.halfW + radius;
    const extL = car.halfL + radius;
    if (Math.abs(lx) >= extW || Math.abs(lz) >= extL) continue;

    const penX = extW - Math.abs(lx);
    const penZ = extL - Math.abs(lz);
    let pushLocalX = 0;
    let pushLocalZ = 0;
    if (penX < penZ) {
      pushLocalX = lx >= 0 ? penX : -penX;
    } else {
      pushLocalZ = lz >= 0 ? penZ : -penZ;
    }

    const pushWorldX = pushLocalX * cy + pushLocalZ * sy;
    const pushWorldZ = -pushLocalX * sy + pushLocalZ * cy;
    officer.x += pushWorldX;
    officer.z += pushWorldZ;

    // Damp velocity pointing into the vehicle hull
    const pLen = Math.hypot(pushWorldX, pushWorldZ) || 1;
    const nx = pushWorldX / pLen;
    const nz = pushWorldZ / pLen;
    const vn = officer.vx * nx + officer.vz * nz;
    if (vn < 0) {
      officer.vx -= nx * vn;
      officer.vz -= nz * vn;
    }
  }
}

export interface CoverCandidateResult {
  x: number;
  z: number;
  coverId: string;
  peekOffsetX: number;
  peekOffsetZ: number;
}

/**
 * Finds tactical cover behind a police cruiser, parked vehicle, or low static box
 * positioned strictly on the side AWAY from the player at safe combat distance (>= 8m).
 */
export function findBestCoverSpot(
  officer: PoliceOfficerState,
  playerX: number,
  playerZ: number,
  carObstacles: ReadonlyArray<CoverCarObstacle>,
  boxes: ReadonlyArray<StaticBox>,
  otherOfficers: ReadonlyArray<PoliceOfficerState>,
): CoverCandidateResult | null {
  let bestScore = Infinity;
  let best: CoverCandidateResult | null = null;

  const isOccupied = (cx: number, cz: number): boolean => {
    for (const o of otherOfficers) {
      if (o.id === officer.id || o.behavior === 'dead') continue;
      if (Math.hypot(o.coverX - cx, o.coverZ - cz) < 1.65) return true;
      if (Math.hypot(o.x - cx, o.z - cz) < 1.45) return true;
    }
    return false;
  };

  // 1) Prioritize cars (especially THEIR OWN cruiser!) as primary tactical cover
  for (const car of carObstacles) {
    // Un auto incendiándose (a punto de explotar) NO es cobertura: hay que alejarse de él
    if (car.burning) continue;
    const distCarToPlayer = Math.hypot(car.x - playerX, car.z - playerZ);
    if (distCarToPlayer < 7.2 || distCarToPlayer > 44) continue;

    // Correa táctica: con patrullero propio solo usan coberturas ajenas CERCANAS a SU
    // patrullero. Jamás se alejan corriendo a cubrirse detrás de cualquier coche tirado por ahí.
    const isOwnCruiser = car.slotIdx !== undefined && car.slotIdx === officer.carSlotIndex;
    if (officer.hasCar && !isOwnCruiser) {
      if (Math.hypot(car.x - officer.carX, car.z - officer.carZ) > COVER_LEASH_FROM_OWN_CAR) continue;
    }

    // Direction from player -> car (away side gives protection from player gunfire)
    const awayLen = distCarToPlayer || 1;
    const ax = (car.x - playerX) / awayLen;
    const az = (car.z - playerZ) / awayLen;

    // Project onto car local axes to choose cleanest side/rear cover spots
    const cy = Math.cos(car.yaw);
    const sy = Math.sin(car.yaw);
    const localAx = ax * cy - az * sy;
    const localAz = ax * sy + az * cy;

    // Pick side/rear offsets on the side facing away from player, with clean 0.95m clearance outside car hull
    const sideOffset = Math.abs(localAx) > Math.abs(localAz)
      ? { lx: Math.sign(localAx || 1) * (car.halfW + 0.98), lz: officer.strafeSign * 0.72 }
      : { lx: officer.strafeSign * 0.85, lz: Math.sign(localAz || 1) * (car.halfL + 1.05) };

    const wx = car.x + sideOffset.lx * cy + sideOffset.lz * sy;
    const wz = car.z - sideOffset.lx * sy + sideOffset.lz * cy;

    if (Math.hypot(wx - playerX, wz - playerZ) < 8.0) continue;
    if (isPointBlockedForOfficer(wx, wz, boxes, carObstacles)) continue;
    if (isOccupied(wx, wz)) continue;

    const distToOfficer = Math.hypot(wx - officer.x, wz - officer.z);
    const idealCombatDistPenalty = Math.abs(Math.hypot(wx - playerX, wz - playerZ) - 15) * 0.65;
    const policeBonus = car.isPoliceCar ? -6.5 : 0;
    // Su PROPIO patrullero es su hogar táctico: se quedan pegados a él y no se alejan
    // a cubrirse detrás de cualquier cosa rara que haya por ahí.
    const ownCarBonus = car.slotIdx !== undefined && car.slotIdx === officer.carSlotIndex ? -9.5 : 0;
    const sameCoverBonus = officer.coverId === car.id ? -3.0 : 0;
    const score = distToOfficer + idealCombatDistPenalty + policeBonus + ownCarBonus + sameCoverBonus;

    if (score < bestScore) {
      bestScore = score;
      // Peek hacia la ESQUINA del coche: asoman la cabeza por la esquina del parachoques
      // para verte y dispararte, en vez de ametrallar a través del casco.
      const cornerLx = Math.sign(sideOffset.lx || officer.strafeSign) * (car.halfW + 0.55);
      const cornerLz = Math.sign(sideOffset.lz || officer.strafeSign) * (car.halfL + 0.62);
      const cornerWx = car.x + cornerLx * cy + cornerLz * sy;
      const cornerWz = car.z - cornerLx * sy + cornerLz * cy;
      best = {
        x: wx,
        z: wz,
        coverId: car.id,
        peekOffsetX: cornerWx - wx,
        peekOffsetZ: cornerWz - wz,
      };
    }
  }

  // 2) Secondary: cover behind crates/walls/barriers of crouch-to-standing height
  for (const box of boxes) {
    if (box.isRamp || box.maxY < 0.8 || box.minY > 0.6) continue;
    const bx = (box.minX + box.maxX) * 0.5;
    const bz = (box.minZ + box.maxZ) * 0.5;
    const distBoxToPlayer = Math.hypot(bx - playerX, bz - playerZ);
    if (distBoxToPlayer < 8.5 || distBoxToPlayer > 36) continue;

    // Correa táctica: con patrullero propio, ni muros ni cajas lejos de SU patrullero
    if (officer.hasCar && Math.hypot(bx - officer.carX, bz - officer.carZ) > COVER_LEASH_FROM_OWN_CAR) continue;

    const ax = (bx - playerX) / (distBoxToPlayer || 1);
    const az = (bz - playerZ) / (distBoxToPlayer || 1);
    const halfX = (box.maxX - box.minX) * 0.5;
    const halfZ = (box.maxZ - box.minZ) * 0.5;
    if (halfX > 14 || halfZ > 14) continue;

    // Pegado a la cara del muro opuesta al jugador (no en diagonal desde el centro)
    const faceX = Math.abs(ax) * halfZ > Math.abs(az) * halfX;
    const tall = box.maxY > 1.5;
    const half = faceX ? halfZ : halfX;
    const mid = faceX ? bz : bx;
    const mine = faceX ? officer.z : officer.x;
    const end = mine >= mid ? 1 : -1;
    // Muro alto: cerca de la esquina para asomarse. Muro bajo: donde le quede cerca.
    const along = tall
      ? mid + end * Math.max(0, half - 0.45)
      : mid + clamp(mine - mid, -Math.max(0, half - 0.45), Math.max(0, half - 0.45));
    const wx = faceX ? bx + Math.sign(ax) * (halfX + 0.75) : along;
    const wz = faceX ? along : bz + Math.sign(az) * (halfZ + 0.75);
    const peek = tall ? end * 1.25 : 0;
    if (Math.hypot(wx - playerX, wz - playerZ) < 8.2) continue;
    if (isPointBlockedForOfficer(wx, wz, boxes, carObstacles)) continue;
    if (isOccupied(wx, wz)) continue;

    const distToOfficer = Math.hypot(wx - officer.x, wz - officer.z);
    const idealCombatDistPenalty = Math.abs(Math.hypot(wx - playerX, wz - playerZ) - 16) * 0.7;
    const score = distToOfficer + idealCombatDistPenalty + 3.5;

    if (score < bestScore) {
      bestScore = score;
      best = {
        x: wx,
        z: wz,
        coverId: box.id,
        peekOffsetX: faceX ? 0 : peek,
        peekOffsetZ: faceX ? peek : 0,
      };
    }
  }

  return best;
}

/**
 * 2D segment vs oriented car box (OBB): true si el segmento XZ cruza el casco del coche.
 * Con esto la vista/los disparos de la policía quedan bloqueados por su propio patrullero:
 * ya no ametrallan "a través" del auto, tienen que asomarse por la esquina para disparar.
 */
function segmentHitsCarOBB(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  car: CoverCarObstacle,
): boolean {
  const cy = Math.cos(car.yaw);
  const sy = Math.sin(car.yaw);
  const rx0 = x0 - car.x;
  const rz0 = z0 - car.z;
  const rx1 = x1 - car.x;
  const rz1 = z1 - car.z;
  // Punto (rx, rz) al marco local del coche (misma convención que el resto del archivo)
  const lx0 = rx0 * cy - rz0 * sy;
  const lz0 = rx0 * sy + rz0 * cy;
  const lx1 = rx1 * cy - rz1 * sy;
  const lz1 = rx1 * sy + rz1 * cy;
  const dx = lx1 - lx0;
  const dz = lz1 - lz0;
  let tmin = 0;
  let tmax = 1;
  // Slab X local
  if (Math.abs(dx) < 1e-9) {
    if (Math.abs(lx0) > car.halfW) return false;
  } else {
    let t1 = (-car.halfW - lx0) / dx;
    let t2 = (car.halfW - lx0) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  // Slab Z local
  if (Math.abs(dz) < 1e-9) {
    if (Math.abs(lz0) > car.halfL) return false;
  } else {
    let t1 = (-car.halfL - lz0) / dz;
    let t2 = (car.halfL - lz0) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return true;
}

export function hasPoliceLineOfSight(
  fromX: number,
  fromY: number,
  fromZ: number,
  toX: number,
  toY: number,
  toZ: number,
  boxes: ReadonlyArray<StaticBox>,
  carObstacles: ReadonlyArray<CoverCarObstacle> = [],
): boolean {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return true;
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;
  for (const b of boxes) {
    if (b.isRamp || b.maxY < 1.15) continue;
    const hit = raycastAABB(
      fromX,
      fromY,
      fromZ,
      nx,
      ny,
      nz,
      b.minX,
      b.minY,
      b.minZ,
      b.maxX,
      b.maxY,
      b.maxZ,
      dist - 0.35,
    );
    if (hit) return false;
  }
  // Los coches también tapan la línea de visión: sin "disparos mágicos a través del auto".
  for (const car of carObstacles) {
    if (segmentHitsCarOBB(fromX, fromZ, toX, toZ, car)) return false;
  }
  return true;
}

/**
 * Generates an intentionally imprecise police bullet trajectory (never aimbot accuracy).
 */
export function computePoliceShotRay(
  originX: number,
  originY: number,
  originZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  targetSpeed: number,
  weapon: PoliceWeaponId,
  randA: number,
  randB: number,
): { dx: number; dy: number; dz: number } {
  const tx = targetX - originX;
  const ty = targetY - originY;
  const tz = targetZ - originZ;
  const dist = Math.hypot(tx, ty, tz) || 1;
  const baseDx = tx / dist;
  const baseDy = ty / dist;
  const baseDz = tz / dist;

  // Deliberately modest accuracy ("no tengan mucha puntería"): ~0.11..0.18 rad spread
  const baseInaccuracy =
    weapon === 'shotgun'
      ? 0.165
      : weapon === 'smg'
      ? 0.15
      : weapon === 'rifle'
      ? 0.118
      : weapon === 'revolver'
      ? 0.135
      : 0.145;
  const speedPenalty = Math.min(0.065, targetSpeed * 0.004);
  const spread = baseInaccuracy + speedPenalty;

  const yawJitter = (randA - 0.5) * 2 * spread;
  const pitchJitter = (randB - 0.5) * 1.45 * spread;

  const cosJ = Math.cos(yawJitter);
  const sinJ = Math.sin(yawJitter);
  const rx = baseDx * cosJ - baseDz * sinJ;
  const rz = baseDx * sinJ + baseDz * cosJ;
  const ry = baseDy + pitchJitter;
  const n = Math.hypot(rx, ry, rz) || 1;
  return { dx: rx / n, dy: ry / n, dz: rz / n };
}

export function stepPoliceOfficerAI(
  officer: PoliceOfficerState,
  targetX: number,
  targetY: number,
  targetZ: number,
  targetSpeed: number,
  playerSpotted: boolean,
  searchX: number,
  searchZ: number,
  carObstacles: ReadonlyArray<CoverCarObstacle>,
  boxes: ReadonlyArray<StaticBox>,
  otherOfficers: ReadonlyArray<PoliceOfficerState>,
  dt: number,
  randFn: () => number = Math.random,
  playerInVehicle: boolean = false,
  playerVx: number = 0,
  playerVz: number = 0,
): OfficerStepResult {
  const noShot: OfficerStepResult = {
    firedShot: false,
    shotOriginX: officer.x,
    shotOriginY: officer.y + 1.32,
    shotOriginZ: officer.z,
    shotDirX: 0,
    shotDirY: 0,
    shotDirZ: -1,
    weapon: officer.weapon,
  };

  if (officer.behavior === 'dead') {
    officer.deadTimer += dt;
    officer.vx = 0;
    officer.vz = 0;
    officer.speedRatio = 0;
    officer.aiming = false;
    officer.expression = 'dead';
    return noShot;
  }

  // Viajando dentro de su patrullero: el motor lo posiciona y oculta; no actúa.
  if (officer.behavior === 'in_car') {
    officer.vx = 0;
    officer.vz = 0;
    officer.speedRatio = 0;
    officer.aiming = false;
    officer.boardCarRequest = false;
    return noShot;
  }

  officer.hitFlash = Math.max(0, officer.hitFlash - dt);
  officer.suppressedTimer = Math.max(0, officer.suppressedTimer - dt);
  officer.painTimer = Math.max(0, officer.painTimer - dt);
  officer.fireCooldown = Math.max(0, officer.fireCooldown - dt);
  officer.remountGraceTimer = Math.max(0, officer.remountGraceTimer - dt);
  officer.recoilKick = Math.max(0, officer.recoilKick - dt * 6.5);
  officer.stateTimer -= dt;

  const toPlayerX = targetX - officer.x;
  const toPlayerZ = targetZ - officer.z;
  const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);
  const hasLOS =
    playerSpotted &&
    distToPlayer < 48 &&
    hasPoliceLineOfSight(
      officer.x,
      officer.y + 1.35,
      officer.z,
      targetX,
      targetY + 1.1,
      targetZ,
      boxes,
      carObstacles,
    );

  // Inteligencia de persecución ida-y-vuelta: los oficiales NO persiguen a pie sin fin.
  // Si el sospechoso se aleja caminando, huye en vehículo o simplemente se sale del alcance
  // de sus armas, sueltan la cobertura, corren a SU patrullero, se suben y el auto reanuda
  // la caza. Se vuelven a bajar cuando llegan cerca con el jugador a pie.
  if (officer.hasCar) {
    const distToCar = Math.hypot(officer.carX - officer.x, officer.carZ - officer.z);
    const outOfRange = distToPlayer > REMOUNT_OUT_OF_RANGE;
    const playerOnFootFar = !playerInVehicle && distToPlayer > REMOUNT_ON_FOOT_DIST;
    // Se está ALEJANDO a pie (retrocede caminando o sale corriendo): no lo siguen a pie
    // por media ciudad; vuelven al patrullero y la persecución sigue en auto.
    const playerEscapingOnFoot =
      !playerInVehicle &&
      officer.remountGraceTimer <= 0 &&
      targetSpeed > 1.6 &&
      distToPlayer > REMOUNT_ESCAPING_ON_FOOT_DIST &&
      toPlayerX * playerVx + toPlayerZ * playerVz > 0; // se está alejando de mí
    const playerVehicleLeaving =
      playerInVehicle &&
      officer.remountGraceTimer <= 0 &&
      distToPlayer > REMOUNT_IN_VEHICLE_DIST &&
      targetSpeed > 3.5;
    // Correa: peleando a pie demasiado lejos de SU patrullero (el auto es su hogar táctico)
    const strayedFromOwnCar =
      distToCar > FOOT_LEASH_FROM_OWN_CAR && distToPlayer > 8 && officer.remountGraceTimer <= 0;
    if (
      (outOfRange || playerOnFootFar || playerEscapingOnFoot || playerVehicleLeaving || strayedFromOwnCar) &&
      officer.fleeTimer <= 0 &&
      officer.behavior !== 'reloading' &&
      officer.behavior !== 'returning_to_car'
    ) {
      officer.behavior = 'returning_to_car';
      officer.coverId = null;
      officer.aiming = false;
      // Corre hasta la puerta por lejos que esté el patrullero: nunca se rinde a media vuelta
      officer.stateTimer = Math.max(4, distToCar / 3.6 + 2.5);
    }
  }

  // Reload handling
  if (officer.behavior === 'reloading') {
    officer.reloadTimer -= dt;
    officer.targetCrouch = 1.0; // crouch safely in cover while reloading!
    officer.aiming = false;
    if (officer.reloadTimer <= 0) {
      officer.ammo = officer.magSize;
      officer.behavior = officer.coverId ? 'in_cover' : 'advancing';
      officer.stateTimer = 0.65 + randFn() * 0.55;
    }
  } else if (!playerSpotted && distToPlayer > 36 && !officer.hasCar) {
    // Sin patrullero propio (policía de a pie): busca al sospechoso andando.
    // CON patrullero: jamás se va a buscarlo a pie por ahí; vuelve al auto y el auto persigue.
    officer.behavior = 'searching';
  } else if (officer.behavior === 'searching' && (playerSpotted || distToPlayer < 32)) {
    officer.behavior = 'advancing';
    officer.stateTimer = 0.4;
  }

  // Movement & Tactical State Machine
  let desiredMoveX = 0;
  let desiredMoveZ = 0;
  let moveSpeed = 3.2;

  if (officer.fleeTimer > 0) {
    // ¡Su cobertura (o el auto a su lado) está ardiendo y a punto de explotar!
    // Corren lejos del fuego a todo lo que dan; luego la IA normal busca otra cobertura.
    officer.fleeTimer -= dt;
    officer.aiming = false;
    officer.targetCrouch = 0.06;
    officer.coverId = null;
    if (officer.behavior !== 'advancing' && officer.behavior !== 'searching') {
      officer.behavior = 'advancing';
      officer.stateTimer = 0.3;
    }
    const fleeX = officer.x - officer.fleeFromX;
    const fleeZ = officer.z - officer.fleeFromZ;
    const fleeD = Math.hypot(fleeX, fleeZ) || 1;
    desiredMoveX = fleeX / fleeD;
    desiredMoveZ = fleeZ / fleeD;
    moveSpeed = 4.55;
  } else if (officer.behavior === 'returning_to_car') {
    // Correr de vuelta a SU patrullero para subirse y seguir la persecución.
    // Si el sospechoso le pega encima mientras corre, le devuelve el fuego en retirada.
    officer.targetCrouch = 0.05;
    officer.aiming = distToPlayer < 20;
    if (hasLOS && distToPlayer <= 18 && officer.ammo > 0 && officer.fireCooldown <= 0 && officer.burstRemaining <= 0) {
      officer.burstRemaining = 2;
    }
    if (!officer.hasCar || officer.stateTimer <= 0) {
      officer.behavior = 'advancing';
      officer.stateTimer = 0.4;
    } else {
      const cy = Math.cos(officer.carYaw);
      const sy = Math.sin(officer.carYaw);
      // Puerta del conductor (lateral derecho del casco)
      const doorX = officer.carX + 1.62 * cy + 0.45 * sy;
      const doorZ = officer.carZ - 1.62 * sy + 0.45 * cy;
      const ddx = doorX - officer.x;
      const ddz = doorZ - officer.z;
      const dd = Math.hypot(ddx, ddz);
      if (dd < 1.35) {
        officer.boardCarRequest = true;
        officer.behavior = 'in_car';
        officer.vx = 0;
        officer.vz = 0;
      } else {
        let dirX = ddx / dd;
        let dirZ = ddz / dd;
        // Esquivar el casco del propio coche tangencialmente al llegar
        const aheadX = officer.x + dirX * 1.55;
        const aheadZ = officer.z + dirZ * 1.55;
        if (isPointBlockedForOfficer(aheadX, aheadZ, boxes, carObstacles)) {
          const perpX = -dirZ * officer.strafeSign;
          const perpZ = dirX * officer.strafeSign;
          const sign = isPointBlockedForOfficer(officer.x + perpX * 1.4, officer.z + perpZ * 1.4, boxes, carObstacles) ? -1 : 1;
          dirX = dirX * 0.35 + perpX * sign * 0.94;
          dirZ = dirZ * 0.35 + perpZ * sign * 0.94;
          const n = Math.hypot(dirX, dirZ) || 1;
          dirX /= n;
          dirZ /= n;
        }
        desiredMoveX = dirX;
        desiredMoveZ = dirZ;
        moveSpeed = 4.55;
      }
    }
  } else if (officer.behavior === 'searching') {
    officer.targetCrouch = 0.12;
    officer.aiming = true;
    const sx = searchX - officer.x;
    const sz = searchZ - officer.z;
    const sd = Math.hypot(sx, sz);
    if (sd > 6.5) {
      desiredMoveX = sx / sd;
      desiredMoveZ = sz / sd;
      moveSpeed = 2.9;
    }
  } else if (officer.behavior === 'advancing') {
    officer.targetCrouch = officer.suppressedTimer > 0.2 ? 0.72 : 0.08;
    officer.aiming = distToPlayer < 32;

    // Seek tactical cover behind a car/box if available within range
    if (officer.stateTimer <= 0 || officer.suppressedTimer > 0.15) {
      const cover = findBestCoverSpot(
        officer,
        targetX,
        targetZ,
        carObstacles,
        boxes,
        otherOfficers,
      );
      if (cover) {
        officer.coverX = cover.x;
        officer.coverZ = cover.z;
        officer.coverId = cover.coverId;
        officer.peekOffsetX = cover.peekOffsetX;
        officer.peekOffsetZ = cover.peekOffsetZ;
        officer.behavior = 'moving_to_cover';
        officer.stateTimer = 4.2;
      } else {
        officer.stateTimer = 1.1;
      }
    }

    if (officer.behavior === 'advancing') {
      // NEVER rush blindly on top of the player: maintain safe combat standoff (>= 8.5m)
      if (distToPlayer > 17.5) {
        desiredMoveX = toPlayerX / (distToPlayer || 1);
        desiredMoveZ = toPlayerZ / (distToPlayer || 1);
        moveSpeed = distToPlayer > 26 ? 4.35 : 3.45;
      } else if (distToPlayer < 5.5) {
        // Way too close -> briskly reposition diagonally back while aiming
        const rx = -toPlayerX / (distToPlayer || 1);
        const rz = -toPlayerZ / (distToPlayer || 1);
        // Lado alternante (acotado cada ~3 m caminados): ya no deriva en diagonal hasta el infinito
        const sideSign =
          (Math.floor(officer.walkDist / 3) % 2 === 0 ? 1 : -1) * officer.strafeSign;
        const px = -rz * sideSign * 0.48;
        const pz = rx * sideSign * 0.48;
        const rLen = Math.hypot(rx + px, rz + pz) || 1;
        desiredMoveX = (rx + px) / rLen;
        desiredMoveZ = (rz + pz) / rLen;
        moveSpeed = 3.15;
        officer.targetCrouch = 0.25;
      } else if (distToPlayer < 8.2) {
        // Close combat standoff -> drop into low kneeling crouch instead of clumsy backward creeping!
        desiredMoveX = 0;
        desiredMoveZ = 0;
        moveSpeed = 0;
        officer.targetCrouch = 0.88;
        if (hasLOS && officer.ammo > 0 && officer.fireCooldown <= 0 && officer.burstRemaining <= 0) {
          officer.burstRemaining = officer.weapon === 'smg' ? 4 : officer.weapon === 'rifle' ? 3 : 2;
        }
      } else {
        // Medium standoff: alternate between crisp lateral patrol & low tactical kneeling bursts
        const px = -toPlayerZ / (distToPlayer || 1);
        const pz = toPlayerX / (distToPlayer || 1);
        // Patrulla lateral ACOTADA: cambia de lado cada ~3 m caminados. Ya no deriva
        // de lado hasta el infinito mientras el sospechoso se aleja.
        const patrolSign =
          (Math.floor(officer.walkDist / 3) % 2 === 0 ? 1 : -1) * officer.strafeSign;
        const shouldKneelFire = hasLOS && (officer.suppressedTimer > 0 || officer.burstRemaining > 0);
        desiredMoveX = shouldKneelFire ? 0 : px * patrolSign;
        desiredMoveZ = shouldKneelFire ? 0 : pz * patrolSign;
        moveSpeed = shouldKneelFire ? 0 : 2.85;
        officer.targetCrouch = officer.suppressedTimer > 0 ? 1.0 : shouldKneelFire ? 0.78 : 0.15;
        if (hasLOS && officer.ammo > 0 && officer.fireCooldown <= 0 && officer.burstRemaining <= 0) {
          officer.burstRemaining = officer.weapon === 'smg' ? 4 : officer.weapon === 'rifle' ? 3 : 2;
        }
      }
    }
  } else if (officer.behavior === 'moving_to_cover') {
    const cx = officer.coverX - officer.x;
    const cz = officer.coverZ - officer.z;
    const cd = Math.hypot(cx, cz);
    officer.aiming = true;
    officer.targetCrouch = cd < 1.8 ? 0.82 : 0.06;
    if (cd < 0.75) {
      officer.behavior = 'in_cover';
      officer.stateTimer = 0.85 + randFn() * 0.85;
      officer.targetCrouch = 1.0;
    } else if (officer.stateTimer <= 0 || Math.hypot(officer.coverX - targetX, officer.coverZ - targetZ) < 6.5) {
      officer.coverId = null;
      officer.behavior = 'advancing';
      officer.stateTimer = 0.5;
    } else {
      let dirX = cx / cd;
      let dirZ = cz / cd;
      // Look 1.6m ahead: if blocked by a car hull, smoothly steer tangentially around bumper instead of rubbing into car!
      const aheadX = officer.x + dirX * 1.55;
      const aheadZ = officer.z + dirZ * 1.55;
      if (isPointBlockedForOfficer(aheadX, aheadZ, boxes, carObstacles)) {
        const perpX = -dirZ * officer.strafeSign;
        const perpZ = dirX * officer.strafeSign;
        const tryAltX = officer.x + perpX * 1.4;
        const tryAltZ = officer.z + perpZ * 1.4;
        const sign = isPointBlockedForOfficer(tryAltX, tryAltZ, boxes, carObstacles) ? -1 : 1;
        dirX = dirX * 0.35 + perpX * sign * 0.94;
        dirZ = dirZ * 0.35 + perpZ * sign * 0.94;
        const n = Math.hypot(dirX, dirZ) || 1;
        dirX /= n;
        dirZ /= n;
      }
      desiredMoveX = dirX;
      desiredMoveZ = dirZ;
      moveSpeed = 4.15;
    }
  } else if (officer.behavior === 'in_cover') {
    officer.targetCrouch = 1.0;
    officer.aiming = true;
    const cx = officer.coverX - officer.x;
    const cz = officer.coverZ - officer.z;
    const cd = Math.hypot(cx, cz);
    if (cd > 0.35) {
      desiredMoveX = cx / cd;
      desiredMoveZ = cz / cd;
      moveSpeed = 2.4;
    }

    // ¿La cobertura sigue entre él y el jugador? Si lo flanquean, busca otra
    const car = carObstacles.find((c) => c.id === officer.coverId);
    const wall = boxes.find((b) => b.id === officer.coverId);
    const d = distToPlayer || 1;
    const ux = toPlayerX / d;
    const uz = toPlayerZ / d;
    let flanked = false;
    if (cd < 0.6 && car) {
      const t = clamp((car.x - officer.x) * ux + (car.z - officer.z) * uz, 0, d);
      flanked = Math.hypot(car.x - officer.x - ux * t, car.z - officer.z - uz * t) > car.halfL + 0.5;
    } else if (cd < 0.6 && wall) {
      flanked = !raycastAABB(officer.x, wall.minY + 0.4, officer.z, ux, 0, uz,
        wall.minX - 0.3, wall.minY, wall.minZ - 0.3, wall.maxX + 0.3, wall.maxY, wall.maxZ + 0.3, d);
    }

    if (distToPlayer < 6.5 || flanked || distToPlayer > 26) {
      // Flanqueado, arrinconado… o el sospechoso se está ALEJANDO: dejan de cubrirse
      // y salen a enfrentarlo en vez de quedarse escondidos mirando.
      officer.coverId = null;
      officer.behavior = 'advancing';
      officer.stateTimer = 0.2;
    } else if (officer.ammo <= 0) {
      officer.behavior = 'reloading';
      officer.reloadTimer = officer.reloadDuration;
    } else if (officer.stateTimer <= 0 && officer.suppressedTimer < 1.05) {
      // Peek out slightly to fire burst. Bajo fuego dirigido pueden asomarse igual
      // (responden el fuego); solo un impacto directo reciente los mantiene agachados.
      officer.behavior = 'peeking';
      officer.burstRemaining =
        officer.weapon === 'smg'
          ? 4 + Math.floor(randFn() * 2)
          : officer.weapon === 'rifle'
          ? 3 + Math.floor(randFn() * 2)
          : officer.weapon === 'shotgun'
          ? 1
          : 2 + Math.floor(randFn() * 2);
      // El peek ahora camina hasta la ESQUINA del coche: el timer cubre también el viaje.
      const peekTravel = Math.hypot(officer.peekOffsetX, officer.peekOffsetZ);
      officer.stateTimer = 1.15 + randFn() * 0.55 + peekTravel / 2.1;
    }
  } else if (officer.behavior === 'peeking') {
    // Keep low tactical kneeling peek (0.58) so officer shoots while staying crouched low ("planchado")
    officer.targetCrouch = 0.08; // se levanta, dispara y vuelve a agacharse
    officer.aiming = true;
    const peekX = officer.coverX + officer.peekOffsetX;
    const peekZ = officer.coverZ + officer.peekOffsetZ;
    const px = peekX - officer.x;
    const pz = peekZ - officer.z;
    const pd = Math.hypot(px, pz);
    if (pd > 0.25) {
      desiredMoveX = px / pd;
      desiredMoveZ = pz / pd;
      moveSpeed = 2.4;
    }

    if (officer.ammo <= 0) {
      officer.behavior = 'reloading';
      officer.reloadTimer = officer.reloadDuration;
    } else if (
      officer.stateTimer <= 0 ||
      officer.suppressedTimer > 1.35 ||
      (officer.burstRemaining <= 0 && officer.fireCooldown > 0.15)
    ) {
      // Duck back into full cover ("Cubrirse y disparar. Cubrirse y disparar.")
      // Solo un impacto directo reciente (> 1.35) los obliga a agacharse de golpe.
      officer.behavior = officer.coverId ? 'in_cover' : 'advancing';
      officer.stateTimer = 1.05 + randFn() * 0.95;
      officer.targetCrouch = 1.0;
    }
  }

  // Smooth crouch transition
  officer.crouch += (officer.targetCrouch - officer.crouch) * (1 - Math.exp(-8.5 * dt));

  // Repulsion from other living officers + obstacle safety step
  let repX = 0;
  let repZ = 0;
  for (const other of otherOfficers) {
    if (other.id === officer.id || other.behavior === 'dead') continue;
    const dx = officer.x - other.x;
    const dz = officer.z - other.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.01 && d < 1.35) {
      const push = (1.35 - d) * 2.4;
      repX += (dx / d) * push;
      repZ += (dz / d) * push;
    }
  }

  // Slow down while crouched
  const crouchSpeedMul = 1 - officer.crouch * 0.42;
  const targetVx = desiredMoveX * moveSpeed * crouchSpeedMul + repX;
  const targetVz = desiredMoveZ * moveSpeed * crouchSpeedMul + repZ;
  officer.vx += (targetVx - officer.vx) * (1 - Math.exp(-10 * dt));
  officer.vz += (targetVz - officer.vz) * (1 - Math.exp(-10 * dt));

  const nextX = officer.x + officer.vx * dt;
  const nextZ = officer.z + officer.vz * dt;
  if (!isPointBlockedForOfficer(nextX, officer.z, boxes)) {
    officer.x = nextX;
  } else {
    officer.vx *= -0.2;
  }
  if (!isPointBlockedForOfficer(officer.x, nextZ, boxes)) {
    officer.z = nextZ;
  } else {
    officer.vz *= -0.2;
  }

  // Enforce solid vehicle hull collision so officers NEVER walk through cars
  resolveOfficerCarCollision(officer, carObstacles);

  const actualSpeed = Math.hypot(officer.vx, officer.vz);
  officer.walkDist += actualSpeed * dt;
  officer.speedRatio = actualSpeed > 0.2 ? clamp(actualSpeed / 4.2, 0.25, 1) : 0;

  // Facing & Aim pitch (smoothly turn toward movement when sprinting far, otherwise track suspect)
  let desiredYaw = officer.yaw;
  if (officer.behavior === 'searching' && actualSpeed > 0.4) {
    desiredYaw = Math.atan2(-officer.vx, -officer.vz);
  } else if (officer.behavior === 'moving_to_cover' && distToPlayer > 16 && actualSpeed > 1.8) {
    desiredYaw = Math.atan2(-officer.vx, -officer.vz);
  } else if (officer.aiming || hasLOS || distToPlayer < 36) {
    desiredYaw = Math.atan2(-toPlayerX, -toPlayerZ);
  } else if (actualSpeed > 0.4) {
    desiredYaw = Math.atan2(-officer.vx, -officer.vz);
  }
  const yawDiff = wrapAngle(desiredYaw - officer.yaw);
  officer.yaw = wrapAngle(officer.yaw + yawDiff * (1 - Math.exp(-9.5 * dt)));

  // Compute movement direction relative to facing so 3P walk cycle plays forward, reverse, or strafe accurately
  if (actualSpeed > 0.2) {
    const fwdX = -Math.sin(officer.yaw);
    const fwdZ = -Math.cos(officer.yaw);
    const rightX = Math.cos(officer.yaw);
    const rightZ = -Math.sin(officer.yaw);
    const fwdDot = (officer.vx * fwdX + officer.vz * fwdZ) / actualSpeed;
    const rightDot = (officer.vx * rightX + officer.vz * rightZ) / actualSpeed;
    officer.walkDir = fwdDot < -0.25 ? -1 : 1;
    officer.strafeRatio = clamp(rightDot, -1, 1);
  } else {
    officer.walkDir = 1;
    officer.strafeRatio = 0;
  }

  const eyeHeight = 1.48 - officer.crouch * 0.42;
  const desiredPitch = clamp(
    Math.atan2((targetY + 1.05) - (officer.y + eyeHeight), Math.max(1.5, distToPlayer)),
    -0.62,
    0.62,
  );
  officer.aimPitch += (desiredPitch - officer.aimPitch) * (1 - Math.exp(-8 * dt));

  // Facial expression
  officer.expression =
    officer.painTimer > 0
      ? 'pain'
      : officer.behavior === 'peeking' || officer.burstRemaining > 0
      ? 'rage'
      : 'angry';

  // Firing logic (only when exposed/peeking or standoff with clear LOS, NEVER through full crouch cover!)
  const canShootPose =
    (officer.behavior === 'peeking' ||
      officer.behavior === 'advancing' ||
      (officer.behavior === 'returning_to_car' && distToPlayer < 20)) &&
    officer.fleeTimer <= 0 &&
    officer.crouch < 0.92 &&
    officer.ammo > 0;

  if (
    canShootPose &&
    hasLOS &&
    officer.burstRemaining > 0 &&
    officer.fireCooldown <= 0 &&
    distToPlayer <= 42
  ) {
    officer.ammo -= 1;
    officer.burstRemaining -= 1;
    officer.recoilKick = 0.85;
    officer.fireCooldown =
      officer.weapon === 'smg'
        ? 0.14
        : officer.weapon === 'rifle'
        ? 0.19
        : officer.weapon === 'shotgun'
        ? 0.92
        : officer.weapon === 'revolver'
        ? 0.62
        : 0.42;

    if (officer.ammo <= 0) {
      officer.behavior = 'reloading';
      officer.reloadTimer = officer.reloadDuration;
    } else if (officer.burstRemaining <= 0 && officer.coverId) {
      officer.stateTimer = Math.min(officer.stateTimer, 0.18);
    }

    const muzX = officer.x - Math.sin(officer.yaw) * 0.48;
    const muzY = officer.y + (1.36 - officer.crouch * 0.36);
    const muzZ = officer.z - Math.cos(officer.yaw) * 0.48;
    const ray = computePoliceShotRay(
      muzX,
      muzY,
      muzZ,
      targetX,
      targetY + 1.05,
      targetZ,
      targetSpeed,
      officer.weapon,
      randFn(),
      randFn(),
    );

    return {
      firedShot: true,
      shotOriginX: muzX,
      shotOriginY: muzY,
      shotOriginZ: muzZ,
      shotDirX: ray.dx,
      shotDirY: ray.dy,
      shotDirZ: ray.dz,
      weapon: officer.weapon,
    };
  }

  return noShot;
}

export interface EvasionStepInput {
  heat: number;
  wantedLevel: number;
  evadeTimer: number;
  playerX: number;
  playerZ: number;
  searchX: number;
  searchZ: number;
  searchRadius: number;
  spotted: boolean;
  dt: number;
}

export interface EvasionStepResult {
  heat: number;
  evadeTimer: number;
  evading: boolean;
  starDropped: boolean;
}

// Challenging to break radar & requires sustained unspotted time outside radar before stars decay one by one
export const EVADE_INITIAL_HOLD_SEC = 6.5;
export const EVADE_STAR_STEP_SEC = 4.2;

export function stepWantedEvasion(inp: EvasionStepInput): EvasionStepResult {
  if (inp.wantedLevel <= 0) {
    return { heat: inp.heat, evadeTimer: 0, evading: false, starDropped: false };
  }

  const distFromSearch = Math.hypot(inp.playerX - inp.searchX, inp.playerZ - inp.searchZ);
  const outsideSearch = distFromSearch > inp.searchRadius;

  // If seen by any police unit (officer, cruiser, or helicopter), reset evasion completely
  if (inp.spotted) {
    return {
      heat: inp.heat,
      evadeTimer: 0,
      evading: false,
      starDropped: false,
    };
  }

  // Must actually escape OUTSIDE the radar search circle (or wait hidden much longer inside)
  // Fuera del radar se pierden rápido; escondido dentro, más despacio
  const rate = outsideSearch ? 1.0 : 0.3;
  const evading = outsideSearch;
  let nextTimer = inp.evadeTimer + inp.dt * rate;
  let nextHeat = inp.heat;
  let starDropped = false;

  const threshold = EVADE_INITIAL_HOLD_SEC + EVADE_STAR_STEP_SEC;
  if (nextTimer >= threshold) {
    nextHeat = starDropHeatTarget(inp.wantedLevel);
    // Keep initial hold satisfied so subsequent stars drop every EVADE_STAR_STEP_SEC
    nextTimer = EVADE_INITIAL_HOLD_SEC;
    starDropped = true;
  }

  return {
    heat: nextHeat,
    evadeTimer: nextTimer,
    evading,
    starDropped,
  };
}
