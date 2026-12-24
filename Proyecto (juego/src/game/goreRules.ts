export const OFFICER_BULLET_MARKS_ENABLED = false;
export const CORPSES_CAN_MOVE = false;

export type OfficerHitZone = 'head' | 'chest' | 'arm' | 'leg';

export const OFFICER_SHOTS_TO_KILL: Record<OfficerHitZone, number> = {
  head: 1,
  chest: 2,
  arm: 2,
  leg: 3,
};

const MELEE_ZONE_MULTIPLIER: Record<OfficerHitZone, number> = {
  head: 2.0,
  chest: 1.0,
  arm: 0.75,
  leg: 0.65,
};

export const MAX_GROUND_BLOOD_POOLS = 36;
export const GROUND_BLOOD_CLUSTER_COUNT = 3;
export const GROUND_BLOOD_POOL_LIFE_SEC = 100;
export const GROUND_BLOOD_POOL_FADE_SEC = 8;
export const GROUND_BLOOD_POOL_MAX_OPACITY = 0.68;
export const GROUND_BLOOD_POOL_START_OPACITY = 0.36;
export const GROUND_BLOOD_ACCUMULATE_SEC = 3.5;
export const GROUND_BLOOD_SPREAD_SEC = 8.5;
export const GROUND_BLOOD_POOL_COLOR = 0x420709;

export const GROUND_BLOOD_POOL_MIN_RADIUS = 0.22;
export const GROUND_BLOOD_POOL_MAX_RADIUS = 0.54;
export const GROUND_BLOOD_POOL_DEATH_SIZE = 0.44;
export const GROUND_BLOOD_POOL_INITIAL_RATIO = 0.16;

export interface BloodLobeSpec {
  offsetX: number;
  offsetZ: number;
  targetRadius: number;
  delaySec: number;
  spreadSec: number;
  rotation: number;
}

export const OFFICER_HIT_BLOOD_PARTICLES = {
  count: 2,
  speed: 2.5,
  size: 0.03,
  gravityScale: 0.95,
  color1: 0x6b0b10,
  color2: 0x450608,
} as const;

/** Golpe letal: chorro de sangre más visible para que la muerte "se sienta" al instante. */
export const OFFICER_LETHAL_BLOOD_PARTICLES = {
  count: 6,
  speed: 3.4,
  size: 0.034,
  gravityScale: 0.95,
  color1: 0x6b0b10,
  color2: 0x450608,
} as const;

export const OFFICER_EXPLOSION_BLOOD_PARTICLES = {
  count: 2,
  speed: 2.7,
  size: 0.032,
  gravityScale: 0.95,
  color: 0x5f090d,
} as const;

export const OFFICER_CAR_HIT_BLOOD_PARTICLES = {
  count: 2,
  speed: 2.6,
  size: 0.032,
  gravityScale: 0.95,
  color: 0x6b0b10,
} as const;

export function shouldApplyOfficerBulletMark(): boolean {
  return OFFICER_BULLET_MARKS_ENABLED;
}

export function shouldMoveCorpse(): boolean {
  return CORPSES_CAN_MOVE;
}

export function shouldSpawnBloodPoolOnOfficerHit(isLethal: boolean): boolean {
  return isLethal;
}

export function isInstantKillZone(zone: OfficerHitZone): boolean {
  return zone === 'head';
}

/**
 * Signo del pitch de caída según de dónde vino la bala:
 * - Bala de frente (dot < -0.15): cae de espaldas (supino, fallPitch < 0).
 * - Bala por detrás (dot > 0.15): cae boca abajo (prono, fallPitch > 0).
 * - Sin dirección conocida: reparto aleatorio como antes.
 */
export function computeFallPitchSign(
  officerYaw: number,
  hitDirX?: number,
  hitDirZ?: number
): 1 | -1 {
  const randomSign: 1 | -1 = Math.random() < 0.72 ? 1 : -1;
  if (hitDirX === undefined || hitDirZ === undefined) return randomSign;
  const hz = Math.hypot(hitDirX, hitDirZ);
  if (hz < 1e-4) return randomSign;
  const fwdX = -Math.sin(officerYaw);
  const fwdZ = -Math.cos(officerYaw);
  const dot = (fwdX * hitDirX + fwdZ * hitDirZ) / hz;
  if (dot > 0.15) return 1;
  if (dot < -0.15) return -1;
  return randomSign;
}

/**
 * Computes officer damage by anatomical hit zone:
 * - Firearms: head = instakill (1 shot), chest = 2 shots, arm = 2 shots, leg/foot = 3 shots.
 * - Multi-pellet shotguns scale per pellet so one blast doesn't trigger 6 full-shot hits at once.
 */
export function computeOfficerHitDamage(
  maxHp: number,
  zone: OfficerHitZone,
  isFirearm: boolean,
  baseDamage: number,
  pellets = 1
): number {
  const safeMaxHp = Math.max(1, maxHp);
  if (!isFirearm) {
    return Math.max(1, baseDamage * MELEE_ZONE_MULTIPLIER[zone]);
  }
  const shots = OFFICER_SHOTS_TO_KILL[zone];
  const singleShotDamage = Math.ceil(safeMaxHp / shots);
  if (pellets > 1) {
    return Math.max(1, singleShotDamage / Math.max(1, pellets * 0.65));
  }
  return singleShotDamage;
}

export function computeGroundBloodRadius(baseSize: number, random01: number): number {
  const r = Math.min(1, Math.max(0, random01));
  const scaled = Math.max(0, baseSize) * (0.85 + 0.3 * r);
  return Math.min(GROUND_BLOOD_POOL_MAX_RADIUS, Math.max(GROUND_BLOOD_POOL_MIN_RADIUS, scaled));
}

/** Generates staggered, restrained overlapping blood lobes that accumulate & slowly spread under a fallen body. */
export function computeBloodPoolCluster(
  x: number,
  z: number,
  randomFn: () => number = Math.random
): BloodLobeSpec[] {
  const baseAngle = randomFn() * Math.PI * 2;
  const primaryR = computeGroundBloodRadius(GROUND_BLOOD_POOL_DEATH_SIZE, randomFn());
  const lobe1Angle = baseAngle + (randomFn() - 0.5) * 0.9;
  const lobe2Angle = baseAngle + Math.PI * (0.65 + randomFn() * 0.7);
  const lobe1Dist = 0.14 + randomFn() * 0.12;
  const lobe2Dist = 0.18 + randomFn() * 0.14;

  return [
    {
      offsetX: x,
      offsetZ: z,
      targetRadius: primaryR,
      delaySec: 0,
      spreadSec: GROUND_BLOOD_SPREAD_SEC,
      rotation: baseAngle,
    },
    {
      offsetX: x + Math.cos(lobe1Angle) * lobe1Dist,
      offsetZ: z + Math.sin(lobe1Angle) * lobe1Dist,
      targetRadius: computeGroundBloodRadius(primaryR * 0.72, randomFn()),
      delaySec: 1.15,
      spreadSec: GROUND_BLOOD_SPREAD_SEC - 1.0,
      rotation: lobe1Angle + 0.8,
    },
    {
      offsetX: x + Math.cos(lobe2Angle) * lobe2Dist,
      offsetZ: z + Math.sin(lobe2Angle) * lobe2Dist,
      targetRadius: computeGroundBloodRadius(primaryR * 0.62, randomFn()),
      delaySec: 2.5,
      spreadSec: GROUND_BLOOD_SPREAD_SEC - 2.0,
      rotation: lobe2Angle + 1.4,
    },
  ];
}

export function computeGroundBloodPoolScale(
  targetRadius: number,
  lifeSec: number,
  delaySec = 0,
  spreadSec = GROUND_BLOOD_SPREAD_SEC
): number {
  const activeTime = lifeSec - delaySec;
  if (activeTime <= 0) return 0;
  const dur = Math.max(0.5, spreadSec);
  const t = Math.min(1, activeTime / dur);
  // Slow organic seepage: spreads steadily at first, decelerating as it pools
  const eased = 1 - Math.pow(1 - t, 2.4);
  return targetRadius * (GROUND_BLOOD_POOL_INITIAL_RATIO + (1 - GROUND_BLOOD_POOL_INITIAL_RATIO) * eased);
}

export function computeGroundBloodPoolOpacity(lifeSec: number, delaySec = 0): number {
  const activeTime = lifeSec - delaySec;
  if (activeTime <= 0 || lifeSec >= GROUND_BLOOD_POOL_LIFE_SEC) return 0;

  const remain = GROUND_BLOOD_POOL_LIFE_SEC - lifeSec;
  if (remain < GROUND_BLOOD_POOL_FADE_SEC) {
    return (GROUND_BLOOD_POOL_MAX_OPACITY * remain) / GROUND_BLOOD_POOL_FADE_SEC;
  }

  if (activeTime < GROUND_BLOOD_ACCUMULATE_SEC) {
    const t = activeTime / GROUND_BLOOD_ACCUMULATE_SEC;
    return (
      GROUND_BLOOD_POOL_START_OPACITY +
      (GROUND_BLOOD_POOL_MAX_OPACITY - GROUND_BLOOD_POOL_START_OPACITY) * t
    );
  }
  return GROUND_BLOOD_POOL_MAX_OPACITY;
}

export const DEAD_FALL_ANIM_SEC = 0.9;
export const WRECK_FIRE_EMIT_MAX_SEC = 10.0;
export const WRECK_SMOKE_EMIT_MAX_SEC = 16.0;
export const MAX_MOBILE_POLICE_OFFICERS = 6;
export const MAX_MOBILE_GROUND_BLOOD_POOLS = 18;

/** Freezes skeletal rig updates, AI, and LOS checks once a fallen body has finished collapsing. */
export function shouldFreezeDeadOfficerRig(deadTimerSec: number): boolean {
  return deadTimerSec > DEAD_FALL_ANIM_SEC;
}

/** Keeps charred wreck meshes visible long-term while cutting off expensive fire billboards early. */
export function shouldEmitWreckFire(elapsedSec: number): boolean {
  return elapsedSec >= 0 && elapsedSec < WRECK_FIRE_EMIT_MAX_SEC;
}

/** Keeps charred wreck meshes visible long-term while tapering off smoke billboards early. */
export function shouldEmitWreckSmoke(elapsedSec: number): boolean {
  return elapsedSec >= 0 && elapsedSec < WRECK_SMOKE_EMIT_MAX_SEC;
}

/** True when a blood lobe is at its resting spread & opacity (no need to mutate scale/material each frame). */
export function isBloodPoolAnimationSettled(
  lifeSec: number,
  delaySec: number,
  spreadSec: number
): boolean {
  const activeTime = lifeSec - delaySec;
  if (activeTime < Math.max(spreadSec, GROUND_BLOOD_ACCUMULATE_SEC)) return false;
  return lifeSec < GROUND_BLOOD_POOL_LIFE_SEC - GROUND_BLOOD_POOL_FADE_SEC;
}

/** Default FPS cap: 30 FPS on mobile saves battery unless the user explicitly opted into 60 FPS. */
export function resolveDefaultMaxFps(savedValue: string | null, isMobile: boolean): 30 | 60 {
  if (savedValue === '30') return 30;
  if (savedValue === '60') return 60;
  return isMobile ? 30 : 60;
}

