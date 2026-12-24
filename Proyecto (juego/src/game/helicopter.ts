import { StaticBox } from './types';
import { getSurfaceHeightOnBox } from './physics';

export type HelicopterDamageState = 'ok' | 'smoking' | 'critical' | 'burning' | 'crashed';
export type HelicopterCrashMode =
  | 'none'
  | 'tail_rotor_spin'
  | 'engine_stall'
  | 'nose_dive'
  | 'barrel_roll'
  | 'midair_fireball';
export type HelicopterHitZone = 'fuselage' | 'tail' | 'engine' | 'rotor' | 'glass';
export type PoliceHeliVariant = 'bw' | 'blue' | 'black' | 'white_blue';

export const POLICE_HELI_VARIANTS: readonly PoliceHeliVariant[] = [
  'bw',
  'blue',
  'black',
  'white_blue',
];

export interface HelicopterState {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Heading in radians (0 = facing -Z North, matching player and cars). */
  yaw: number;
  yawRate: number;
  /** Nose pitch in radians (negative = nose tilted down / forward flight). */
  pitch: number;
  pitchVel: number;
  /** Bank roll in radians. */
  roll: number;
  rollVel: number;
  /** Main rotor normalized angular velocity: 0 = stopped, 0.74 = flight idle, 1.0 = max power. */
  rotorRpm: number;
  mainRotorAngle: number;
  tailRotorAngle: number;
  /** 0..1 visual rotor blur disc opacity factor. */
  rotorBlur: number;
  engineOn: boolean;
  grounded: boolean;
  groundY: number;
  agl: number;
  liftLoad: number;
  horizSpeed: number;
  downwash: number;
  skidCompression: number;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  spawnYaw: number;
  // Damage & realistic multi-mode crash state
  hp: number;
  maxHp: number;
  damageState: HelicopterDamageState;
  tailRotorLost: boolean;
  crashMode: HelicopterCrashMode;
  crashTimer: number;
  burnTimer: number;
  exploded: boolean;
  groundBounceCount: number;
  respawnTimer: number;
  // Police flag & livery variant
  isPolice: boolean;
  policeVariant: PoliceHeliVariant | null;
  orbitAngle: number;
  /** True when the pilot bailed out mid-air; drops immediately under gravity with no autopilot hover. */
  abandoned: boolean;
}

export interface HelicopterInput {
  pitch: number;
  yaw: number;
  strafe: number;
  collective: number;
}

export const IDLE_HELI_INPUT: HelicopterInput = {
  pitch: 0,
  yaw: 0,
  strafe: 0,
  collective: 0,
};

export interface HelicopterStepResult {
  collided: boolean;
  landedNow: boolean;
  impactSpeed: number;
  wallImpactSpeed: number;
  /** True on the exact physics step the helicopter triggers a fiery explosion! */
  explodedNow: boolean;
  /** True on the exact step it loses control / enters burning crash state. */
  crashStartedNow: boolean;
}

export interface HelicopterDamageResult {
  triggeredCrash: boolean;
  triggeredTailLoss: boolean;
  triggeredExplosion: boolean;
  crashMode: HelicopterCrashMode;
}

export const HELI_MAX_HP = 340;
export const POLICE_HELI_MAX_HP = 860;

export const HELI_TUNING = {
  gravity: 16.5,
  idleRpm: 0.74,
  maxRpm: 1.0,
  liftRpmThreshold: 0.52,
  liftRpmFull: 0.74,
  spoolUpRate: 0.44,
  spoolDownRate: 0.24,
  mainRotorMaxOmega: 38.0,
  tailRotorMaxOmega: 68.0,
  maxPitchRad: 0.44,
  maxRollRad: 0.42,
  bankPerYawSpeed: 0.017,
  maxAutoBankRad: 0.34,
  maxYawRate: 2.15,
  yawAccelGround: 0.65,
  yawAccelAir: 6.4,
  yawDamping: 4.8,
  attitudeStiffness: 34.0,
  attitudeDamping: 9.8,
  collectiveClimbAccel: 14.5,
  collectiveDescendAccel: 11.5,
  hoverVerticalDamp: 2.9,
  maxClimbRate: 16.5,
  maxDescendRate: 12.5,
  maxHorizSpeed: 36.0,
  cyclicThrustAccel: 28.0,
  horizDragLinear: 0.68,
  horizDragQuad: 0.014,
  groundEffectHeight: 5.5,
  groundEffectBonus: 0.18,
  etlStartSpeed: 4.5,
  etlFullSpeed: 13.0,
  etlBonus: 0.12,
  maxAltitude: 115.0,
  bodyRadius: 2.35,
  bodyHeight: 2.65,
  boardRadius: 5.6,
  minX: -116,
  maxX: 116,
  minZ: -166,
  maxZ: 166,
} as const;

export function createHelicopterState(
  x: number,
  y: number,
  z: number,
  yaw = Math.PI,
  opts?: {
    id?: string;
    isPolice?: boolean;
    policeVariant?: PoliceHeliVariant | null;
    maxHp?: number;
  }
): HelicopterState {
  const isPolice = Boolean(opts?.isPolice);
  const maxHp = opts?.maxHp ?? (isPolice ? POLICE_HELI_MAX_HP : HELI_MAX_HP);
  return {
    id: opts?.id ?? 'civil-heli-0',
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    yawRate: 0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    rotorRpm: 0,
    mainRotorAngle: 0,
    tailRotorAngle: 0,
    rotorBlur: 0,
    engineOn: false,
    grounded: true,
    groundY: y,
    agl: 0,
    liftLoad: 0,
    horizSpeed: 0,
    downwash: 0,
    skidCompression: 0,
    spawnX: x,
    spawnY: y,
    spawnZ: z,
    spawnYaw: yaw,
    hp: maxHp,
    maxHp,
    damageState: 'ok',
    tailRotorLost: false,
    crashMode: 'none',
    crashTimer: 0,
    burnTimer: 0,
    exploded: false,
    groundBounceCount: 0,
    respawnTimer: 0,
    isPolice,
    policeVariant: opts?.policeVariant ?? null,
    orbitAngle: Math.random() * Math.PI * 2,
    abandoned: false,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export interface HeliRawBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Computes a tight collision box hugging the actual helicopter cabin and landing skids.
 * Trims off the empty side air flanking the narrow elevated tail boom so cars can park right alongside.
 */
export function computeTightHeliCollisionBox(raw: HeliRawBounds): HeliRawBounds {
  const fullW = Math.max(0.5, raw.maxX - raw.minX);
  const fullL = Math.max(1.0, raw.maxZ - raw.minZ);
  const centerX = (raw.minX + raw.maxX) * 0.5;
  const halfW = Math.min(1.06, Math.max(0.75, fullW * 0.37));
  const cabinMinZ = raw.minZ + fullL * 0.04;
  const cabinLen = Math.min(4.2, Math.max(2.2, fullL * 0.43));
  return {
    minX: centerX - halfW,
    maxX: centerX + halfW,
    minY: raw.minY,
    maxY: raw.maxY,
    minZ: cabinMinZ,
    maxZ: cabinMinZ + cabinLen,
  };
}

/**
 * Selects a physically motivated crash failure mode based on hit zone, speed,
 * altitude, and whether the tail rotor was lost.
 */
export function selectCrashMode(
  heli: HelicopterState,
  hitZone: HelicopterHitZone,
  rollSeed = Math.random()
): HelicopterCrashMode {
  if (heli.grounded && heli.agl < 1.5) return 'midair_fireball';
  if (heli.tailRotorLost || hitZone === 'tail') return 'tail_rotor_spin';
  if (hitZone === 'engine' && heli.horizSpeed < 10) return 'engine_stall';
  if (heli.horizSpeed > 18) {
    return rollSeed < 0.5 ? 'nose_dive' : 'barrel_roll';
  }
  if (rollSeed < 0.3) return 'tail_rotor_spin';
  if (rollSeed < 0.58) return 'barrel_roll';
  if (rollSeed < 0.82) return 'nose_dive';
  return 'midair_fireball';
}

export function applyHelicopterDamage(
  heli: HelicopterState,
  amount: number,
  hitZone: HelicopterHitZone = 'fuselage',
  impactDirX = 0,
  impactDirY = 0,
  impactDirZ = 0,
  rollSeed = Math.random()
): HelicopterDamageResult {
  const res: HelicopterDamageResult = {
    triggeredCrash: false,
    triggeredTailLoss: false,
    triggeredExplosion: false,
    crashMode: heli.crashMode,
  };
  if (heli.exploded || amount <= 0) return res;

  // Tail/engine/rotor take slightly amplified damage for rewarding tactical shots
  const zoneMult =
    hitZone === 'tail' ? 1.2 : hitZone === 'engine' ? 1.25 : hitZone === 'rotor' ? 1.05 : 1.0;
  heli.hp = Math.max(0, heli.hp - amount * zoneMult);

  // Subtle physical recoil impulse from heavy gunfire
  if (!heli.grounded) {
    heli.vx += impactDirX * Math.min(1.6, amount * 0.012);
    heli.vy += impactDirY * Math.min(0.6, amount * 0.006);
    heli.vz += impactDirZ * Math.min(1.6, amount * 0.012);
    heli.rollVel += (rollSeed - 0.5) * Math.min(0.7, amount * 0.006);
  }

  // Already crashing/burning: additional gunfire hastens mid-air detonation!
  if (heli.damageState === 'burning') {
    heli.burnTimer += amount * 0.015;
    if (heli.burnTimer >= 2.8 && !heli.exploded) {
      heli.exploded = true;
      heli.damageState = 'crashed';
      res.triggeredExplosion = true;
    }
    return res;
  }

  const ratio = heli.hp / heli.maxHp;

  // Knocking out the tail rotor while critically damaged triggers iconic spin-out!
  if (hitZone === 'tail' && ratio < 0.34 && !heli.tailRotorLost) {
    heli.tailRotorLost = true;
    res.triggeredTailLoss = true;
    if (!heli.grounded) {
      heli.damageState = 'burning';
      heli.crashMode = 'tail_rotor_spin';
      heli.crashTimer = 0;
      heli.burnTimer = 0;
      heli.yawRate = (rollSeed < 0.5 ? 1 : -1) * 4.4;
      res.triggeredCrash = true;
      res.crashMode = heli.crashMode;
      return res;
    }
  }

  if (heli.hp <= 0) {
    const mode = selectCrashMode(heli, hitZone, rollSeed);
    heli.crashMode = mode;
    heli.crashTimer = 0;
    heli.burnTimer = 0;
    res.crashMode = mode;
    res.triggeredCrash = true;

    if (mode === 'midair_fireball') {
      heli.damageState = 'burning';
      heli.exploded = true;
      heli.damageState = 'crashed';
      heli.engineOn = false;
      heli.pitchVel += (rollSeed - 0.5) * 6.5;
      heli.rollVel += (rollSeed < 0.5 ? 1 : -1) * 5.8;
      heli.yawRate += (rollSeed - 0.5) * 7.2;
      heli.vy += heli.grounded ? 7.5 : 3.2;
      heli.grounded = false;
      res.triggeredExplosion = true;
    } else {
      heli.damageState = 'burning';
      if (mode === 'tail_rotor_spin') {
        heli.tailRotorLost = true;
        heli.yawRate = (rollSeed < 0.5 ? 1 : -1) * 5.6;
        heli.rollVel += (rollSeed < 0.5 ? -1 : 1) * 1.9;
      } else if (mode === 'nose_dive') {
        heli.pitchVel -= 3.8;
        heli.rollVel += (rollSeed - 0.5) * 1.6;
      } else if (mode === 'barrel_roll') {
        heli.rollVel += (rollSeed < 0.5 ? 1 : -1) * 4.8;
        heli.pitchVel -= 1.8;
      } else if (mode === 'engine_stall') {
        heli.engineOn = false;
        heli.pitchVel -= 1.2;
        heli.rollVel += (rollSeed - 0.5) * 1.4;
      }
    }
  } else if (ratio < 0.35) {
    heli.damageState = 'critical';
  } else if (ratio < 0.7) {
    heli.damageState = 'smoking';
  }

  return res;
}

/** Computes highest solid landing surface directly beneath the helicopter skids. */
export function sampleHeliGroundY(
  x: number,
  y: number,
  z: number,
  boxes: ReadonlyArray<StaticBox>
): number {
  const r = HELI_TUNING.bodyRadius * 0.72;
  let bestY = 0;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.id === 'player-heli') continue;
    if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) {
      const surfY = b.isRamp ? getSurfaceHeightOnBox(b, x, z) : b.maxY;
      if (surfY > y + 0.95) continue;
      if (surfY > bestY) bestY = surfY;
    }
  }
  return bestY;
}

export function isPlayerNearHelicopter(
  px: number,
  py: number,
  pz: number,
  heli: HelicopterState
): boolean {
  if (heli.exploded || heli.damageState === 'crashed' || (heli.abandoned && !heli.grounded)) {
    return false;
  }
  const dx = px - heli.x;
  const dz = pz - heli.z;
  const dy = Math.abs(py - heli.y);
  return dy <= 3.6 && dx * dx + dz * dz <= HELI_TUNING.boardRadius * HELI_TUNING.boardRadius;
}

/**
 * Called when the pilot bails out of a helicopter. If airborne, immediately cuts engine power
 * and drops out of the sky under gravity with realistic pitch/roll/yaw drift (no autopilot hover!).
 */
export function abandonHelicopter(heli: HelicopterState, rollSeed = Math.random()): void {
  if (heli.exploded || heli.damageState === 'crashed') return;
  heli.engineOn = false;
  if (!heli.grounded && heli.agl > 5.0) {
    heli.abandoned = true;
    if (heli.damageState !== 'burning') {
      heli.crashTimer = 0;
      heli.crashMode = heli.horizSpeed > 14 ? 'nose_dive' : 'engine_stall';
      heli.pitchVel += heli.horizSpeed > 10 ? -1.4 : -0.65;
      heli.rollVel += (rollSeed < 0.5 ? -1 : 1) * (0.9 + rollSeed * 1.1);
      heli.yawRate += (rollSeed < 0.5 ? 1 : -1) * (1.2 + rollSeed * 1.4);
    }
  }
}

/** Tactical orbiting pursuit AI for police helicopters. */
export function computePoliceHeliInput(
  heli: HelicopterState,
  targetX: number,
  targetY: number,
  targetZ: number,
  targetVx: number,
  targetVz: number,
  dt: number
): HelicopterInput {
  if (heli.damageState === 'burning' || heli.damageState === 'crashed') {
    return IDLE_HELI_INPUT;
  }
  // Orbit smoothly around predicted target position at ~26m radius & ~19–24m altitude
  heli.orbitAngle = (heli.orbitAngle + dt * 0.42) % (Math.PI * 2);
  const orbitR = 24;
  const predX = targetX + targetVx * 0.65;
  const predZ = targetZ + targetVz * 0.65;
  const goalX = predX + Math.cos(heli.orbitAngle) * orbitR;
  const goalZ = predZ + Math.sin(heli.orbitAngle) * orbitR;
  const goalY = Math.max(targetY + 19, 19) + Math.sin(heli.orbitAngle * 2) * 3.5;

  // Point nose toward target so spotlight always sweeps over the player!
  const toTargetX = targetX - heli.x;
  const toTargetZ = targetZ - heli.z;
  const desiredYaw = Math.atan2(-toTargetX, -toTargetZ);
  const yawErr = wrapAngle(desiredYaw - heli.yaw);
  const yawIn = clamp(-yawErr * 1.9, -1, 1);

  // Move toward orbit goal in heli local space
  const dx = goalX - heli.x;
  const dz = goalZ - heli.z;
  const sinY = Math.sin(heli.yaw);
  const cosY = Math.cos(heli.yaw);
  const localFwd = dx * -sinY + dz * -cosY;
  const localRight = dx * cosY + dz * -sinY;

  const pitchIn = clamp(localFwd * 0.055, -0.85, 0.95);
  const strafeIn = clamp(localRight * 0.06, -0.8, 0.8);
  const altErr = goalY - heli.y;
  const collIn = clamp(altErr * 0.16, -0.85, 1.0);

  return { pitch: pitchIn, yaw: yawIn, strafe: strafeIn, collective: collIn };
}

function stepCrashPhysics(
  heli: HelicopterState,
  boxes: ReadonlyArray<StaticBox>,
  dt: number,
  result: HelicopterStepResult
): HelicopterStepResult {
  heli.crashTimer += dt;
  if (heli.damageState === 'burning') {
    heli.burnTimer += dt;
  }

  // Uncontrolled angular torques depending on crash mode & airspeed
  if (!heli.grounded) {
    const spinSign = heli.yawRate >= 0 ? 1 : -1;
    if (heli.crashMode === 'tail_rotor_spin') {
      heli.yawRate = lerp(heli.yawRate, spinSign * 6.8, dt * 1.6);
      heli.pitchVel += Math.sin(heli.crashTimer * 3.2) * 2.2 * dt;
      heli.rollVel += Math.cos(heli.crashTimer * 2.7) * 2.4 * dt;
      heli.rotorRpm = Math.max(0.28, heli.rotorRpm - dt * 0.1);
    } else if (heli.crashMode === 'nose_dive') {
      heli.pitchVel = lerp(heli.pitchVel, -1.6, dt * 2.0);
      heli.yawRate *= Math.exp(-0.4 * dt);
      heli.rollVel += Math.sin(heli.crashTimer * 4.5) * 1.8 * dt;
      heli.rotorRpm = Math.max(0.18, heli.rotorRpm - dt * 0.18);
    } else if (heli.crashMode === 'barrel_roll') {
      const rSign = heli.rollVel >= 0 ? 1 : -1;
      heli.rollVel = lerp(heli.rollVel, rSign * 5.2, dt * 1.8);
      heli.pitchVel -= 0.7 * dt;
      heli.yawRate += rSign * 0.8 * dt;
      heli.rotorRpm = Math.max(0.16, heli.rotorRpm - dt * 0.22);
    } else if (heli.crashMode === 'engine_stall') {
      heli.pitchVel *= Math.exp(-0.85 * dt);
      heli.rollVel *= Math.exp(-0.85 * dt);
      heli.yawRate = lerp(heli.yawRate, spinSign * 2.1, dt * 0.9);
      heli.rotorRpm = Math.max(0.1, heli.rotorRpm - dt * 0.26);
    } else {
      // midair_fireball tumbling wreck
      heli.rotorRpm = Math.max(0, heli.rotorRpm - dt * 0.45);
      heli.pitchVel *= Math.exp(-0.35 * dt);
      heli.rollVel *= Math.exp(-0.35 * dt);
      heli.yawRate *= Math.exp(-0.35 * dt);
    }

    // Immediate downward fall under gravity — no autopilot hovering!
    const gravScale = heli.abandoned && heli.damageState !== 'burning'
      ? 0.9
      : heli.crashMode === 'engine_stall'
      ? 0.76
      : heli.crashMode === 'tail_rotor_spin'
      ? 0.82
      : 1.05;
    heli.vy -= HELI_TUNING.gravity * gravScale * dt;

    // Slight forward dive acceleration during nose_dive
    if (heli.crashMode === 'nose_dive') {
      const fX = -Math.sin(heli.yaw);
      const fZ = -Math.cos(heli.yaw);
      heli.vx += fX * 5.2 * dt;
      heli.vz += fZ * 5.2 * dt;
    }

    heli.vx *= Math.exp(-0.14 * dt);
    heli.vz *= Math.exp(-0.14 * dt);
  } else {
    // Skidding / tumbling wreck on the ground preserving momentum
    heli.rotorRpm = Math.max(0, heli.rotorRpm - dt * 0.55);
    heli.vx *= Math.exp(-1.8 * dt);
    heli.vz *= Math.exp(-1.8 * dt);
    heli.yawRate *= Math.exp(-2.6 * dt);
    heli.pitchVel *= Math.exp(-4.5 * dt);
    heli.rollVel *= Math.exp(-4.5 * dt);
    // Settle resting pitch/roll toward flat or tilted side wreck
    const restRoll = Math.abs(wrapAngle(heli.roll)) > 0.9 ? (heli.roll > 0 ? 1.45 : -1.45) : 0;
    heli.roll = lerp(heli.roll, restRoll, dt * 2.5);
    heli.pitch = lerp(heli.pitch, 0.08, dt * 2.5);
  }

  heli.mainRotorAngle += heli.rotorRpm * HELI_TUNING.mainRotorMaxOmega * dt;
  if (!heli.tailRotorLost) {
    heli.tailRotorAngle += heli.rotorRpm * HELI_TUNING.tailRotorMaxOmega * dt;
  }
  heli.rotorBlur = smoothstep(0.42, 0.86, heli.rotorRpm);

  heli.yaw += heli.yawRate * dt;
  heli.pitch += heli.pitchVel * dt;
  heli.roll += heli.rollVel * dt;

  heli.x += heli.vx * dt;
  heli.y += heli.vy * dt;
  heli.z += heli.vz * dt;

  // World bounds & walls during crash tumble
  const rad = HELI_TUNING.bodyRadius;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.id === 'player-heli' || b.isRamp || heli.y + 0.4 >= b.maxY || heli.y + HELI_TUNING.bodyHeight <= b.minY) continue;
    const cx = clamp(heli.x, b.minX, b.maxX);
    const cz = clamp(heli.z, b.minZ, b.maxZ);
    const dx = heli.x - cx;
    const dz = heli.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rad * rad || d2 < 1e-6) continue;
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const nz = dz / d;
    heli.x += nx * (rad - d);
    heli.z += nz * (rad - d);
    const vn = heli.vx * nx + heli.vz * nz;
    if (vn < 0) {
      result.collided = true;
      result.wallImpactSpeed = Math.max(result.wallImpactSpeed, -vn);
      heli.vx -= nx * vn * 1.45;
      heli.vz -= nz * vn * 1.45;
      heli.vx *= 0.65;
      heli.vz *= 0.65;
      if (-vn > 5.5 && !heli.exploded) {
        heli.exploded = true;
        heli.damageState = 'crashed';
        result.explodedNow = true;
      }
    }
  }

  heli.x = clamp(heli.x, HELI_TUNING.minX, HELI_TUNING.maxX);
  heli.z = clamp(heli.z, HELI_TUNING.minZ, HELI_TUNING.maxZ);

  // Ground impact & realistic speed-dependent bounce/tumble + explosion!
  const surfY = sampleHeliGroundY(heli.x, heli.y, heli.z, boxes);
  heli.groundY = surfY;
  if (heli.y <= surfY) {
    const impact = Math.max(0, -heli.vy);
    const totalSpd = Math.hypot(heli.vx, heli.vy, heli.vz);
    heli.y = surfY;
    if (impact > 1.2) {
      result.landedNow = true;
      result.impactSpeed = impact;
      heli.groundBounceCount += 1;
      if (!heli.exploded && (impact > 4.2 || totalSpd > 8.5)) {
        heli.exploded = true;
        heli.damageState = 'crashed';
        result.explodedNow = true;
        heli.vy = Math.min(8.5, impact * 0.42 + 2.6);
        heli.pitchVel += (Math.random() - 0.5) * 4.5;
        heli.rollVel += (Math.random() - 0.5) * 5.2;
        heli.yawRate += (Math.random() - 0.5) * 4.0;
        heli.grounded = false;
      } else if (heli.groundBounceCount <= 2 && impact > 2.4) {
        heli.vy = impact * 0.28;
        heli.vx *= 0.72;
        heli.vz *= 0.72;
        heli.grounded = false;
      } else {
        heli.vy = 0;
        heli.grounded = true;
      }
    } else {
      heli.vy = 0;
      heli.grounded = true;
    }
  }

  // Time out burning in mid-air -> explodes violently even if super high up!
  if (!heli.exploded && heli.damageState === 'burning' && heli.burnTimer > 4.8) {
    heli.exploded = true;
    heli.damageState = 'crashed';
    result.explodedNow = true;
  }

  if (heli.exploded) {
    heli.respawnTimer += dt;
  }

  heli.agl = Math.max(0, heli.y - heli.groundY);
  heli.horizSpeed = Math.hypot(heli.vx, heli.vz);
  heli.downwash = 0;
  return result;
}

export function stepHelicopterPhysics(
  heli: HelicopterState,
  input: HelicopterInput,
  boxes: ReadonlyArray<StaticBox>,
  rawDt: number
): HelicopterStepResult {
  const dt = clamp(rawDt, 0, 0.05);
  const result: HelicopterStepResult = {
    collided: false,
    landedNow: false,
    impactSpeed: 0,
    wallImpactSpeed: 0,
    explodedNow: false,
    crashStartedNow: false,
  };
  if (dt <= 0) return result;

  if (heli.damageState === 'burning' || heli.damageState === 'crashed' || heli.abandoned) {
    return stepCrashPhysics(heli, boxes, dt, result);
  }

  const pitchIn = clamp(input.pitch, -1, 1);
  const yawIn = clamp(input.yaw, -1, 1);
  const strafeIn = clamp(input.strafe, -1, 1);
  const collIn = clamp(input.collective, -1, 1);

  // 1. Progressive turbine spool-up / spool-down
  const controlDemand = Math.max(
    Math.abs(collIn),
    Math.abs(pitchIn) * 0.65,
    Math.abs(strafeIn) * 0.65
  );
  const targetRpm = heli.engineOn
    ? clamp(HELI_TUNING.idleRpm + controlDemand * 0.24, 0, HELI_TUNING.maxRpm)
    : 0;
  if (targetRpm > heli.rotorRpm) {
    const rate = HELI_TUNING.spoolUpRate * (0.7 + 0.6 * (targetRpm - heli.rotorRpm));
    heli.rotorRpm = Math.min(targetRpm, heli.rotorRpm + rate * dt);
  } else {
    const rate = HELI_TUNING.spoolDownRate * (0.35 + 0.65 * heli.rotorRpm);
    heli.rotorRpm = Math.max(targetRpm, heli.rotorRpm - rate * dt);
  }

  heli.mainRotorAngle += heli.rotorRpm * HELI_TUNING.mainRotorMaxOmega * dt;
  if (!heli.tailRotorLost) {
    heli.tailRotorAngle += heli.rotorRpm * HELI_TUNING.tailRotorMaxOmega * dt;
  }
  const twoPi = Math.PI * 2;
  if (heli.mainRotorAngle > twoPi * 1000) heli.mainRotorAngle %= twoPi;
  if (heli.tailRotorAngle > twoPi * 1000) heli.tailRotorAngle %= twoPi;
  heli.rotorBlur = smoothstep(0.42, 0.86, heli.rotorRpm);

  const liftAuthority = smoothstep(
    HELI_TUNING.liftRpmThreshold,
    HELI_TUNING.liftRpmFull,
    heli.rotorRpm
  );

  const sinY = Math.sin(heli.yaw);
  const cosY = Math.cos(heli.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  const vFwd = heli.vx * fwdX + heli.vz * fwdZ;
  const vRight = heli.vx * rightX + heli.vz * rightZ;
  const horizSpeed = Math.hypot(heli.vx, heli.vz);

  // 2. Yaw torque (tail rotor)
  const yawAuthority = smoothstep(0.32, 0.72, heli.rotorRpm);
  const yawAccel = heli.grounded ? HELI_TUNING.yawAccelGround * liftAuthority : HELI_TUNING.yawAccelAir;
  const desiredYawRate = -yawIn * HELI_TUNING.maxYawRate * yawAuthority;
  const yawBlend = 1 - Math.exp(-(Math.abs(yawIn) > 0.05 ? yawAccel : HELI_TUNING.yawDamping) * dt);
  heli.yawRate += (desiredYawRate - heli.yawRate) * yawBlend;
  if (heli.grounded && heli.agl < 0.05 && collIn <= 0.1) {
    heli.yawRate *= Math.exp(-9 * dt);
  }
  heli.yaw += heli.yawRate * dt;

  const sY = Math.sin(heli.yaw);
  const cY = Math.cos(heli.yaw);
  const fX = -sY;
  const fZ = -cY;
  const rX = cY;
  const rZ = -sY;

  // 3. Attitude (cyclic pitch & roll) with critically damped springs + coordinated turn banking
  const airFactor = heli.grounded ? smoothstep(0.65, 1.0, heli.rotorRpm) * 0.25 : 1.0;
  const targetPitch = -pitchIn * HELI_TUNING.maxPitchRad * airFactor;
  const autoBank = heli.grounded
    ? 0
    : clamp(heli.yawRate * vFwd * HELI_TUNING.bankPerYawSpeed, -HELI_TUNING.maxAutoBankRad, HELI_TUNING.maxAutoBankRad);
  const targetRoll = clamp(
    -strafeIn * HELI_TUNING.maxRollRad * airFactor + autoBank,
    -HELI_TUNING.maxRollRad * 1.15,
    HELI_TUNING.maxRollRad * 1.15
  );

  const k = HELI_TUNING.attitudeStiffness;
  const c = HELI_TUNING.attitudeDamping;
  const pitchAcc = (targetPitch - heli.pitch) * k - heli.pitchVel * c;
  const rollAcc = (targetRoll - heli.roll) * k - heli.rollVel * c;
  heli.pitchVel += pitchAcc * dt;
  heli.rollVel += rollAcc * dt;
  heli.pitch += heli.pitchVel * dt;
  heli.roll += heli.rollVel * dt;

  // 4. Aerodynamic ground effect & effective translational lift (ETL)
  const surfaceY = sampleHeliGroundY(heli.x, heli.y, heli.z, boxes);
  heli.groundY = surfaceY;
  heli.agl = Math.max(0, heli.y - surfaceY);

  const geFactor =
    1 + HELI_TUNING.groundEffectBonus * (1 - clamp(heli.agl / HELI_TUNING.groundEffectHeight, 0, 1));
  const etlFactor =
    1 + HELI_TUNING.etlBonus * smoothstep(HELI_TUNING.etlStartSpeed, HELI_TUNING.etlFullSpeed, horizSpeed);
  const aeroBonus = geFactor * etlFactor;

  // 5. Collective & cyclic thrust integration
  const grav = HELI_TUNING.gravity;
  const wantTakeoff = collIn > 0.05 && liftAuthority > 0.25;
  let ay = -grav;

  if (liftAuthority > 0.001) {
    if (heli.grounded && !wantTakeoff) {
      ay = -grav * 0.25;
      heli.liftLoad = lerp(heli.liftLoad, heli.engineOn ? 0.22 : 0, 1 - Math.exp(-5 * dt));
    } else {
      const hoverThrust = grav * liftAuthority;
      const ceilingSoft = 1 - smoothstep(HELI_TUNING.maxAltitude - 14, HELI_TUNING.maxAltitude, heli.y);
      const collAccel =
        collIn >= 0
          ? collIn * HELI_TUNING.collectiveClimbAccel * ceilingSoft
          : collIn * HELI_TUNING.collectiveDescendAccel;
      const flareDamp =
        collIn < 0 && heli.agl < 3.2 && heli.vy < -2.2 ? (1 - heli.agl / 3.2) * 0.55 : 0;
      const dampVy = Math.abs(collIn) < 0.05 ? HELI_TUNING.hoverVerticalDamp : 0.85;
      const tiltCos = Math.max(0.84, Math.cos(heli.pitch) * Math.cos(heli.roll));
      const verticalThrust = (hoverThrust * Math.min(1.12, aeroBonus) + collAccel) * (0.9 + 0.1 * tiltCos);

      ay = verticalThrust - grav - heli.vy * (dampVy + flareDamp * 3.0);

      if (heli.grounded && wantTakeoff && liftAuthority > 0.55) {
        ay = Math.max(ay, 4.5 + collIn * 6.5);
        heli.grounded = false;
      }

      const loadTarget = clamp(0.45 + Math.max(0, collIn) * 0.45 + (1 - tiltCos) * 1.4, 0, 1);
      heli.liftLoad = lerp(heli.liftLoad, loadTarget, 1 - Math.exp(-6 * dt));
    }
  } else {
    heli.liftLoad = lerp(heli.liftLoad, 0, 1 - Math.exp(-5 * dt));
  }

  let ax = 0;
  let az = 0;
  if (!heli.grounded && liftAuthority > 0.25) {
    const fwdAccel = -Math.sin(heli.pitch) * HELI_TUNING.cyclicThrustAccel * liftAuthority * aeroBonus;
    const rightAccel = -Math.sin(heli.roll) * HELI_TUNING.cyclicThrustAccel * 0.82 * liftAuthority * aeroBonus;
    ax += fX * fwdAccel + rX * rightAccel;
    az += fZ * fwdAccel + rZ * rightAccel;

    const cornerGrip = Math.min(1, Math.abs(heli.yawRate) * 0.45);
    const sideCancel = vRight * cornerGrip * 1.4 * (1 - Math.abs(strafeIn));
    ax -= rX * sideCancel;
    az -= rZ * sideCancel;
  }

  const dragLin = heli.grounded ? 5.2 : HELI_TUNING.horizDragLinear;
  const dragFactor = dragLin + HELI_TUNING.horizDragQuad * horizSpeed;
  ax -= heli.vx * dragFactor;
  az -= heli.vz * dragFactor;

  heli.vx += ax * dt;
  heli.vy += ay * dt;
  heli.vz += az * dt;

  const nextHoriz = Math.hypot(heli.vx, heli.vz);
  if (nextHoriz > HELI_TUNING.maxHorizSpeed) {
    const s = HELI_TUNING.maxHorizSpeed / nextHoriz;
    heli.vx *= s;
    heli.vz *= s;
  }
  heli.vy = clamp(heli.vy, -HELI_TUNING.maxDescendRate, HELI_TUNING.maxClimbRate);

  if (heli.y >= HELI_TUNING.maxAltitude && heli.vy > 0) {
    heli.vy *= 0.25;
  }

  heli.x += heli.vx * dt;
  heli.y += heli.vy * dt;
  heli.z += heli.vz * dt;

  // 6. Horizontal wall collision pushback + high-speed crash damage
  const rad = HELI_TUNING.bodyRadius;
  const topY = heli.y + HELI_TUNING.bodyHeight;
  const botY = heli.y + 0.35;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.id === 'player-heli' || b.isRamp) continue;
    if (topY <= b.minY || botY >= b.maxY) continue;
    if (b.maxY - heli.y < 0.55) continue;

    const closestX = clamp(heli.x, b.minX, b.maxX);
    const closestZ = clamp(heli.z, b.minZ, b.maxZ);
    const dx = heli.x - closestX;
    const dz = heli.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= rad * rad) continue;

    let nx = 0;
    let nz = 0;
    let overlap = 0;
    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      nx = dx / dist;
      nz = dz / dist;
      overlap = rad - dist;
    } else {
      const penL = heli.x - b.minX;
      const penR = b.maxX - heli.x;
      const penB = heli.z - b.minZ;
      const penF = b.maxZ - heli.z;
      const minPen = Math.min(penL, penR, penB, penF);
      if (minPen === penL) { nx = -1; overlap = penL + rad; }
      else if (minPen === penR) { nx = 1; overlap = penR + rad; }
      else if (minPen === penB) { nz = -1; overlap = penB + rad; }
      else { nz = 1; overlap = penF + rad; }
    }

    heli.x += nx * overlap;
    heli.z += nz * overlap;
    const vn = heli.vx * nx + heli.vz * nz;
    if (vn < 0) {
      const impact = -vn;
      if (impact > result.wallImpactSpeed) result.wallImpactSpeed = impact;
      heli.vx -= nx * vn * 1.18;
      heli.vz -= nz * vn * 1.18;
      heli.vx *= 0.88;
      heli.vz *= 0.88;
      result.collided = true;

      // Very hard wall slam triggers real crash damage!
      if (impact > 11.5) {
        const dmgRes = applyHelicopterDamage(heli, (impact - 9.0) * 14, 'fuselage', nx, 0, nz);
        if (dmgRes.triggeredCrash) result.crashStartedNow = true;
        if (dmgRes.triggeredExplosion) result.explodedNow = true;
      }
    }
  }

  // 7. World boundary soft containment
  if (heli.x < HELI_TUNING.minX) {
    heli.x = HELI_TUNING.minX;
    if (heli.vx < 0) heli.vx = -heli.vx * 0.25;
  } else if (heli.x > HELI_TUNING.maxX) {
    heli.x = HELI_TUNING.maxX;
    if (heli.vx > 0) heli.vx = -heli.vx * 0.25;
  }
  if (heli.z < HELI_TUNING.minZ) {
    heli.z = HELI_TUNING.minZ;
    if (heli.vz < 0) heli.vz = -heli.vz * 0.25;
  } else if (heli.z > HELI_TUNING.maxZ) {
    heli.z = HELI_TUNING.maxZ;
    if (heli.vz > 0) heli.vz = -heli.vz * 0.25;
  }

  // 8. Ground & rooftop landing resolution
  const postGroundY = sampleHeliGroundY(heli.x, heli.y, heli.z, boxes);
  heli.groundY = postGroundY;
  if (heli.y <= postGroundY) {
    const impact = Math.max(0, -heli.vy);
    if (!heli.grounded && impact > 0.7) {
      result.landedNow = true;
      result.impactSpeed = impact;
      heli.skidCompression = clamp(impact / 9.5, 0.15, 1.0);
      if (impact > 9.5) {
        const dmgRes = applyHelicopterDamage(heli, (impact - 7.5) * 16, 'fuselage', 0, 1, 0);
        if (dmgRes.triggeredCrash) result.crashStartedNow = true;
        if (dmgRes.triggeredExplosion) result.explodedNow = true;
      }
    }
    heli.y = postGroundY;
    heli.vy = Math.max(0, heli.vy);
    heli.grounded = true;
    if (!wantTakeoff && Math.abs(pitchIn) < 0.05 && Math.abs(strafeIn) < 0.05) {
      heli.vx *= Math.exp(-6.5 * dt);
      heli.vz *= Math.exp(-6.5 * dt);
      if (Math.hypot(heli.vx, heli.vz) < 0.04) {
        heli.vx = 0;
        heli.vz = 0;
      }
    }
  } else if (heli.y > postGroundY + 0.08) {
    heli.grounded = false;
  }

  if (heli.y > HELI_TUNING.maxAltitude) {
    heli.y = HELI_TUNING.maxAltitude;
    if (heli.vy > 0) heli.vy = 0;
  }

  heli.skidCompression *= Math.exp(-10 * dt);
  heli.agl = Math.max(0, heli.y - heli.groundY);
  heli.horizSpeed = Math.hypot(heli.vx, heli.vz);
  heli.downwash =
    heli.rotorRpm > 0.45 && heli.agl < 8.5
      ? clamp((heli.rotorRpm - 0.42) * 1.65, 0, 1) * (1 - heli.agl / 8.5)
      : 0;

  return result;
}
