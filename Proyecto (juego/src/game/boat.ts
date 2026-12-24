import type { StaticBox } from './types';
import {
  WATER_GRAVITY,
  RIVER_BOUNDS,
  BuoyancySamplePoint,
  BuoyantBodyState,
  WaterRipple,
  getRiverBedY,
  getRiverTideOffset,
  isPointInWater,
  sampleWaterSurface,
  stepBuoyantBody,
} from './water';

export type BoatLivery = 'civilian_sport' | 'civilian_teal' | 'police_blue';
export type BoatDamageState = 'ok' | 'smoking' | 'critical' | 'burning' | 'sunk';

export interface BoatInput {
  throttle: number; // -1 reverse .. +1 full ahead
  steer: number; // -1 left (A) .. +1 right (D)
  brake: boolean;
}

export const IDLE_BOAT_INPUT: BoatInput = {
  throttle: 0,
  steer: 0,
  brake: false,
};

export const BOAT_HALF_W = 1.24;
/** Calado del casco (m bajo la línea de agua): la cabina queda sobre el agua. Usado por modelo y física. */
export const BOAT_KEEL_DRAFT_M = 0.12;
/** Factor de flotación (ajustado con simulación: el barco reposa en la línea de agua). */
export const BOAT_BUOYANCY_K = 2.0;
/** Amortiguación del rebote vertical (1/s). */
export const BOAT_HEAVE_DAMP = 3.0;

/** Altura de la cubierta de popa sobre la línea de flotación (debe coincidir con el modelo visual). */
export const BOAT_DECK_LIFT_M = 0.12;
/** Franco mínimo del espejo de popa sobre la superficie del agua (m). Evita que el agua entre por atrás. */
export const BOAT_STERN_FREEBOARD_M = 0.05;
/** Distancia del espejo de popa al centro del barco (+Z local). */
export const BOAT_HALF_L = 3.55;
export const BOAT_TRANSOM_Z = BOAT_HALF_L - 0.5;
export const BOAT_HEIGHT = 2.95;
export const BOAT_MAX_HP_CIVIL = 260;
export const BOAT_MAX_HP_POLICE = 320;
export const BOAT_TOP_SPEED_CIVIL = 26.5; // ~95 km/h
export const BOAT_TOP_SPEED_POLICE = 28.5; // ~102 km/h

/**
 * 6-point multi-probe deep-V planing hull.
 * Coordinates relative to boat center at waterline (y=0, bow = -Z, stern = +Z).
 */
export const BOAT_HULL_PROBES: readonly BuoyancySamplePoint[] = [
  // Esferas centradas en la línea de flotación (y≈0): ~50% sumergidas en reposo, igual que el casco visual.
  { x: -0.68, y: 0.0, z: -2.45, radius: 0.28, weight: 0.165 }, // Proa babor
  { x: 0.68, y: 0.0, z: -2.45, radius: 0.28, weight: 0.165 },  // Proa estribor
  { x: -1.04, y: 0.0, z: 0.0, radius: 0.28, weight: 0.17 },   // Chine medio babor
  { x: 1.04, y: 0.0, z: 0.0, radius: 0.28, weight: 0.17 },    // Chine medio estribor
  { x: -0.92, y: 0.0, z: 2.45, radius: 0.28, weight: 0.165 }, // Popa babor
  { x: 0.92, y: 0.0, z: 2.45, radius: 0.28, weight: 0.165 },  // Popa estribor
];

export interface BoatState extends BuoyantBodyState {
  id: string;
  livery: BoatLivery;
  displayName: string;
  isPolice: boolean;
  /** Spawn & mooring station coordinates. */
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  /** True while docked untouched so gentle mooring tether keeps it beside pier/ramp across waves. */
  moored: boolean;
  /** Forward signed speed along hull (-Z) in m/s. */
  forwardSpeed: number;
  /** 0..1 planing lift ratio once on plane above ~7 m/s. */
  planingRatio: number;
  /** Current steering wheel / helm angle (-1..+1). */
  steerAngle: number;
  /** Current throttle command (-1..+1) for RPM audio / prop wash / radar. */
  throttle: number;
  /** Radar scanner bar rotation angle (rad). */
  radarAngle: number;
  /** True when all hull probes clear the water surface mid-wave-jump. */
  airborne: boolean;
  airTime: number;
  /** True while hull rests partially or fully on concrete launch ramp / bank. */
  groundedOnRamp: boolean;
  topSpeed: number;
  hp: number;
  maxHp: number;
  damageState: BoatDamageState;
  burnTimer: number;
  sunk: boolean;
  respawnTimer: number;
  /** Police AI navigation recovery state. */
  aiStuckTimer: number;
  aiReverseTimer: number;
  aiReverseDir: number;
  fireCooldown: number;
}

export interface BoatStepResult {
  inWater: boolean;
  airborne: boolean;
  submergedRatio: number;
  slamSpeed: number;
  splashX: number;
  splashZ: number;
  wallImpactSpeed: number;
  wakeIntensity: number;
  sunkNow: boolean;
}

export interface BoatDamageResult {
  damaged: boolean;
  destroyedNow: boolean;
  hp: number;
  damageState: BoatDamageState;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createBoatState(
  id: string,
  x: number,
  z: number,
  yaw: number,
  opts?: {
    livery?: BoatLivery;
    displayName?: string;
    isPolice?: boolean;
    moored?: boolean;
    topSpeed?: number;
  }
): BoatState {
  const isPolice = Boolean(opts?.isPolice);
  const livery: BoatLivery = opts?.livery ?? (isPolice ? 'police_blue' : 'civilian_sport');
  const maxHp = isPolice ? BOAT_MAX_HP_POLICE : BOAT_MAX_HP_CIVIL;
  const mass = 1650;
  return {
    id,
    livery,
    displayName: opts?.displayName ?? (isPolice ? 'Lancha Policial' : 'Lancha Deportiva'),
    isPolice,
    x,
    y: RIVER_BOUNDS.surfaceY + 0.14,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    roll: 0,
    angVelX: 0,
    angVelY: 0,
    angVelZ: 0,
    mass,
    inertiaX: 3400,
    inertiaZ: 1450,
    buoyancyForce: mass * WATER_GRAVITY * BOAT_BUOYANCY_K,
    linearDrag: 34,
    lateralDrag: 420,
    angularDrag: 3.1,
    rightingTorque: 9200,
    anchorX: opts?.moored ? x : undefined,
    anchorZ: opts?.moored ? z : undefined,
    anchorRadius: opts?.moored ? 0.55 : undefined,
    anchorStiffness: opts?.moored ? mass * 4.5 : undefined,
    boundRadius: 2.3,
    submergedRatio: 0.55,
    lastSplashTimer: 0.5,
    spawnX: x,
    spawnZ: z,
    spawnYaw: yaw,
    moored: Boolean(opts?.moored),
    forwardSpeed: 0,
    planingRatio: 0,
    steerAngle: 0,
    throttle: 0,
    radarAngle: 0,
    airborne: false,
    airTime: 0,
    groundedOnRamp: false,
    topSpeed: opts?.topSpeed ?? (isPolice ? BOAT_TOP_SPEED_POLICE : BOAT_TOP_SPEED_CIVIL),
    hp: maxHp,
    maxHp,
    damageState: 'ok',
    burnTimer: 0,
    sunk: false,
    respawnTimer: 0,
    aiStuckTimer: 0,
    aiReverseTimer: 0,
    aiReverseDir: 1,
    fireCooldown: 0.6,
  };
}

/** Releases dock mooring tether so the boat can drift freely & respond to throttle. */
export function releaseBoatMooring(boat: BoatState): void {
  if (!boat.moored) return;
  boat.moored = false;
  boat.anchorX = undefined;
  boat.anchorZ = undefined;
  boat.anchorRadius = undefined;
  boat.anchorStiffness = undefined;
}

/** Evaluate height of concrete boat launch ramp or deck surface if (wx, wz) sits over a sloped ramp. */
function sampleLaunchRampY(wx: number, wz: number, staticBoxes: readonly StaticBox[]): number | null {
  for (let i = 0; i < staticBoxes.length; i++) {
    const b = staticBoxes[i];
    if (!b.isRamp) continue;
    if (wx < b.minX || wx > b.maxX || wz < b.minZ || wz > b.maxZ) continue;
    const hLow = b.rampLowY ?? b.minY;
    const hHigh = b.rampHighY ?? b.maxY;
    const lenX = Math.max(0.01, b.maxX - b.minX);
    const lenZ = Math.max(0.01, b.maxZ - b.minZ);
    let t = 0;
    if (b.rampAxis === 'x-') {
      t = (b.maxX - wx) / lenX;
    } else if (b.rampAxis === 'x+') {
      t = (wx - b.minX) / lenX;
    } else if (b.rampAxis === 'z-') {
      t = (b.maxZ - wz) / lenZ;
    } else {
      t = (wz - b.minZ) / lenZ;
    }
    t = clamp(t, 0, 1);
    return hLow + (hHigh - hLow) * t;
  }
  return null;
}

/**
 * Resolves solid oriented hull collisions against riverbanks, timber pier, breakwater, and rocks.
 * Uses 8 perimeter test points around the boat's local rectangle against horizontal AABBs.
 */
function resolveBoatVsStaticBoxes(boat: BoatState, staticBoxes: readonly StaticBox[], dt: number): { impactSpeed: number; groundedOnRamp: boolean } {
  const sinY = Math.sin(boat.yaw);
  const cosY = Math.cos(boat.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let maxImpact = 0;
  let groundedOnRamp = false;

  // 1) Support keel onto submerged concrete Boat Launch Ramp (x=60..78, z=-6..+4)
  const hullBottomOffset = BOAT_KEEL_DRAFT_M;
  const rampSupportPts: Array<[number, number]> = [
    [boat.x + fwdX * 2.2, boat.z + fwdZ * 2.2],
    [boat.x, boat.z],
    [boat.x - fwdX * 2.2, boat.z - fwdZ * 2.2],
  ];
  let highestRampKeel = -Infinity;
  for (let i = 0; i < rampSupportPts.length; i++) {
    const [rx, rz] = rampSupportPts[i];
    const ry = sampleLaunchRampY(rx, rz, staticBoxes);
    if (ry !== null && ry > highestRampKeel) {
      highestRampKeel = ry;
    }
  }
  if (highestRampKeel > -Infinity && boat.y - hullBottomOffset <= highestRampKeel + 0.08) {
    groundedOnRamp = true;
    const minCenterY = highestRampKeel + hullBottomOffset;
    if (boat.y < minCenterY) {
      boat.y = minCenterY;
      if (boat.vy < 0) boat.vy *= -0.1;
    }
    // Gentle concrete ramp friction + slight downhill slide back toward river (+X) when not throttling up
    const slideDamp = Math.exp(-1.6 * dt);
    boat.vx *= slideDamp;
    boat.vz *= slideDamp;
    if (boat.throttle <= 0.05) {
      boat.vx += 3.2 * dt;
    }
  }

  // 2) Perimeter circle/corner hull checks against vertical harbor walls, pier, breakwater & rocks
  const sampleStations: Array<[number, number, number]> = [
    [0, -BOAT_HALF_L + 0.65, 0.72],          // Bow stem
    [-0.86, -BOAT_HALF_L * 0.55, 0.58],      // Bow port shoulder
    [0.86, -BOAT_HALF_L * 0.55, 0.58],       // Bow starboard shoulder
    [-BOAT_HALF_W + 0.28, 0.0, 0.56],        // Mid port gunwale
    [BOAT_HALF_W - 0.28, 0.0, 0.56],         // Mid starboard gunwale
    [-0.95, BOAT_HALF_L - 0.55, 0.56],       // Stern port quarter
    [0.95, BOAT_HALF_L - 0.55, 0.56],        // Stern starboard quarter
    [0, BOAT_HALF_L - 0.5, 0.72],            // Transom stern
  ];

  const boatMinY = boat.y - hullBottomOffset;
  const boatMaxY = boat.y + 1.85;

  for (let pass = 0; pass < 2; pass++) {
    for (let s = 0; s < sampleStations.length; s++) {
      const [lx, lz, rad] = sampleStations[s];
      const wx = boat.x + rightX * lx - fwdX * lz;
      const wz = boat.z + rightZ * lx - fwdZ * lz;

      for (let bIdx = 0; bIdx < staticBoxes.length; bIdx++) {
        const box = staticBoxes[bIdx];
        if (box.isRamp) continue;
        // Skip riverbed boulders far below the hull draft
        if (box.maxY <= boatMinY + 0.14 || box.minY >= boatMaxY) continue;
        // Skip distant boxes fast
        if (
          wx + rad <= box.minX ||
          wx - rad >= box.maxX ||
          wz + rad <= box.minZ ||
          wz - rad >= box.maxZ
        ) {
          continue;
        }

        const cx = clamp(wx, box.minX, box.maxX);
        const cz = clamp(wz, box.minZ, box.maxZ);
        let dx = wx - cx;
        let dz = wz - cz;
        let dist = Math.hypot(dx, dz);

        if (dist < rad) {
          let nx = 0;
          let nz = 0;
          let pen = 0;
          if (dist > 0.0001) {
            nx = dx / dist;
            nz = dz / dist;
            pen = rad - dist;
          } else {
            // Inside box center fallback: push out along nearest face
            const dLeft = Math.abs(wx - box.minX);
            const dRight = Math.abs(box.maxX - wx);
            const dFront = Math.abs(wz - box.minZ);
            const dBack = Math.abs(box.maxZ - wz);
            const m = Math.min(dLeft, dRight, dFront, dBack);
            if (m === dLeft) { nx = -1; pen = dLeft + rad; }
            else if (m === dRight) { nx = 1; pen = dRight + rad; }
            else if (m === dFront) { nz = -1; pen = dFront + rad; }
            else { nz = 1; pen = dBack + rad; }
          }

          boat.x += nx * pen;
          boat.z += nz * pen;

          const vn = boat.vx * nx + boat.vz * nz;
          if (vn < 0) {
            const impact = -vn;
            if (impact > maxImpact) maxImpact = impact;
            const bounce = impact > 3.5 ? 0.36 : 0.16;
            boat.vx -= (1 + bounce) * vn * nx;
            boat.vz -= (1 + bounce) * vn * nz;
            // Torque kick on bow/stern glancing blows
            const relX = wx - boat.x;
            const relZ = wz - boat.z;
            const crossY = relZ * nx - relX * nz;
            boat.angVelY += clamp(crossY * impact * 0.09, -1.6, 1.6);
          }
        }
      }
    }
  }

  // Hard river channel safety rail outside the concrete boat launch slip (z=-6..+4)
  const inLaunchSlip = boat.z >= -6.2 && boat.z <= 4.2 && boat.x >= 57.5;
  const minAllowedX = inLaunchSlip ? 58.2 : RIVER_BOUNDS.minX + BOAT_HALF_W * 0.88;
  const maxAllowedX = RIVER_BOUNDS.maxX - BOAT_HALF_W * 0.88;
  const minAllowedZ = RIVER_BOUNDS.minZ + BOAT_HALF_W * 0.95;
  const maxAllowedZ = RIVER_BOUNDS.maxZ - BOAT_HALF_W * 0.95;

  if (boat.x < minAllowedX) {
    boat.x = minAllowedX;
    if (boat.vx < 0) {
      maxImpact = Math.max(maxImpact, -boat.vx);
      boat.vx = -boat.vx * 0.25;
    }
  } else if (boat.x > maxAllowedX) {
    boat.x = maxAllowedX;
    if (boat.vx > 0) {
      maxImpact = Math.max(maxImpact, boat.vx);
      boat.vx = -boat.vx * 0.25;
    }
  }
  if (boat.z < minAllowedZ) {
    boat.z = minAllowedZ;
    if (boat.vz < 0) {
      maxImpact = Math.max(maxImpact, -boat.vz);
      boat.vz = -boat.vz * 0.25;
    }
  } else if (boat.z > maxAllowedZ) {
    boat.z = maxAllowedZ;
    if (boat.vz > 0) {
      maxImpact = Math.max(maxImpact, boat.vz);
      boat.vz = -boat.vz * 0.25;
    }
  }

  return { impactSpeed: maxImpact, groundedOnRamp };
}

/**
 * Steps full hydrodynamic rigid-body physics for a single boat riding Gerstner waves,
 * river current, planing lift, carving turns, wave jumps, and solid harbor obstacles.
 */
const _sternWaterSample = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };

export function stepBoatPhysics(
  boat: BoatState,
  input: BoatInput,
  staticBoxes: readonly StaticBox[],
  timeSec: number,
  dt: number,
  ripples?: readonly WaterRipple[]
): BoatStepResult {
  const safeDt = clamp(dt, 0.001, 0.05);

  if (boat.sunk) {
    boat.respawnTimer += safeDt;
    const bedY = isPointInWater(boat.x, boat.z, 2) ? getRiverBedY(boat.x, boat.z) : 0;
    if (boat.y > bedY + 0.35) {
      boat.vy = Math.max(-2.6, boat.vy - 4.8 * safeDt);
      boat.y += boat.vy * safeDt;
      boat.pitch += (0.28 - boat.pitch) * Math.min(1, safeDt * 1.4);
      boat.roll += (0.22 - boat.roll) * Math.min(1, safeDt * 1.4);
    } else {
      boat.y = bedY + 0.35;
      boat.vy = 0;
    }
    boat.vx *= Math.exp(-3.5 * safeDt);
    boat.vz *= Math.exp(-3.5 * safeDt);
    boat.x += boat.vx * safeDt;
    boat.z += boat.vz * safeDt;
    boat.forwardSpeed = 0;
    boat.planingRatio = 0;
    boat.throttle = 0;
    return {
      inWater: true,
      airborne: false,
      submergedRatio: 1,
      slamSpeed: 0,
      splashX: boat.x,
      splashZ: boat.z,
      wallImpactSpeed: 0,
      wakeIntensity: 0,
      sunkNow: false,
    };
  }

  let sunkNow = false;
  if (boat.damageState === 'burning') {
    boat.burnTimer += safeDt;
    if (boat.burnTimer >= 5.2) {
      boat.sunk = true;
      boat.damageState = 'sunk';
      sunkNow = true;
    }
  }

  const thr = boat.sunk ? 0 : clamp(input.throttle, -1, 1);
  const str = boat.sunk ? 0 : clamp(input.steer, -1, 1);

  if (Math.abs(thr) > 0.08 || Math.abs(str) > 0.08 || input.brake) {
    releaseBoatMooring(boat);
  }

  boat.throttle += (thr - boat.throttle) * (1 - Math.exp(-10 * safeDt));
  boat.steerAngle += (str - boat.steerAngle) * (1 - Math.exp(-11 * safeDt));
  if (!boat.sunk && (Math.abs(boat.throttle) > 0.06 || !boat.moored || boat.isPolice)) {
    boat.radarAngle = (boat.radarAngle + safeDt * 3.4) % (Math.PI * 2);
  }

  const sinY = Math.sin(boat.yaw);
  const cosY = Math.cos(boat.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  const vFwd = boat.vx * fwdX + boat.vz * fwdZ;
  const vLat = boat.vx * rightX + boat.vz * rightZ;
  boat.forwardSpeed = vFwd;

  const prevAirborne = boat.airborne;
  const inWaterArea = isPointInWater(boat.x, boat.z, 2.0);
  const bRes = stepBuoyantBody(boat, BOAT_HULL_PROBES, timeSec, safeDt, ripples);

  // Amortiguación vertical del casco: se asienta sobre la ola en vez de rebotar.
  if (bRes.submergedRatio > 0.05) {
    boat.vy *= Math.exp(-BOAT_HEAVE_DAMP * safeDt);
  }

  // Control de popa a baja velocidad (amarrado, quieto o maniobrando): el espejo no baja a la superficie,
  // así el agua no entra por atrás. En planeo no se toca el trim (la popa va en el agua por la hélice).
  if (!boat.sunk && !boat.airborne && Math.abs(vFwd) < 5.0) {
    const sx = boat.x + Math.sin(boat.yaw) * BOAT_TRANSOM_Z;
    const sz = boat.z + Math.cos(boat.yaw) * BOAT_TRANSOM_Z;
    const surfAtStern = sampleWaterSurface(sx, sz, timeSec, _sternWaterSample, ripples).y;
    const deckAtRest = boat.y + BOAT_DECK_LIFT_M;
    const maxPitch = Math.asin(clamp((deckAtRest - surfAtStern - BOAT_STERN_FREEBOARD_M) / BOAT_TRANSOM_Z, -0.5, 0.5));
    if (boat.pitch > maxPitch) {
      boat.pitch += (maxPitch - boat.pitch) * Math.min(1, safeDt * 14);
      if (boat.angVelX > 0) boat.angVelX *= Math.exp(-10 * safeDt);
    }
  }

  // Determine planing state & airborne wave-jump state
  const airborneNow = inWaterArea && bRes.submergedRatio < 0.035 && !boat.groundedOnRamp;
  boat.airborne = airborneNow;
  if (airborneNow) {
    boat.airTime += safeDt;
  } else {
    boat.airTime = 0;
  }

  const speedAbs = Math.abs(vFwd);
  const speedNorm = clamp(speedAbs / Math.max(1, boat.topSpeed), 0, 1);
  const planing = !airborneNow && vFwd > 5.5 ? clamp((vFwd - 5.5) / 11.5, 0, 1) : 0;
  boat.planingRatio = planing;

  // Dynamic hydrodynamic trim, propulsion & carving turns when hull/stern touches water
  const propWet = bRes.submergedRatio > 0.05;
  if (propWet && !boat.sunk) {
    // Subtle hydrodynamic planing lift raises hull slightly onto step while keeping stern in water
    // (sin empuje vertical extra: el planeo se logra con el trim de proa, no saltando)
    // Bow lifts cleanly when gunning throttle / planing; dips gently under hard braking/reverse
    const trimTarget =
      input.brake
        ? -0.08 * speedNorm
        : thr > 0.05
        ? 0.11 * thr + 0.14 * planing
        : thr < -0.05
        ? -0.07 * Math.abs(thr)
        : 0;
    boat.angVelX += (trimTarget - boat.pitch) * 32.0 * safeDt;

    // Propulsion thrust along hull -Z axis
    const dmgScale = boat.damageState === 'burning' ? 0.55 : boat.damageState === 'critical' ? 0.78 : 1.0;
    const thrustAccel = thr >= 0 ? thr * 22.8 * dmgScale : thr * 13.5 * dmgScale;
    let nextVFwd = vFwd + thrustAccel * safeDt;

    if (input.brake) {
      const hydroBrake = Math.exp(-4.2 * safeDt);
      nextVFwd *= hydroBrake;
    }

    // Clamp top forward & reverse speed with smooth water resistance taper
    const maxFwd = boat.topSpeed * dmgScale;
    const maxRev = -9.5;
    if (nextVFwd > maxFwd) {
      nextVFwd += (maxFwd - nextVFwd) * (1 - Math.exp(-5 * safeDt));
    } else if (nextVFwd < maxRev) {
      nextVFwd = maxRev;
    }

    // Reduce forward drag slightly while planing on the hull step
    const planingAssist = (nextVFwd - vFwd);
    boat.vx += fwdX * planingAssist;
    boat.vz += fwdZ * planingAssist;

    // Rudder yaw steering authority: works with prop-wash even from low speed, scales crisply with speed!
    const steerSign = vFwd >= -1.2 ? 1 : -1;
    // Timón realista: la eficacia depende del flujo de agua (velocidad avanzando + hélice).
    // Parado casi no gira; en planeo gira más abierto (radio ~25 m a 20 m/s) y sin trompear.
    const flowSpeed = clamp(speedAbs / 12, 0, 1);
    const propWash = Math.abs(thr) * 0.12; // hélice empujando agua aun sin velocidad
    const rudderAuthority = clamp(flowSpeed * 1.25 + propWash, 0, 1.35);
    const turnRadiusFactor = 1 - speedNorm * 0.12; // a tope de velocidad el casco abre la curva
    const targetYawRate = -boat.steerAngle * rudderAuthority * turnRadiusFactor * steerSign;
    boat.angVelY += (targetYawRate - boat.angVelY) * (1 - Math.exp(-7.0 * safeDt));

    // Dynamic carving bank-into-turn roll:
    // Left turn (steer < 0, A) -> bank port side down (+roll); Right turn (steer > 0, D) -> -roll
    const bankAmount = -boat.steerAngle * steerSign * (0.12 + 0.34 * speedNorm) * (0.7 + 0.3 * Math.min(1, rudderAuthority));
    boat.angVelZ += (bankAmount - boat.roll) * 14.5 * safeDt;

    // Slight stern power-slide kickout & lateral keel bite so carving turns spray dramatic wake arcs!
    // Velocidad actual (ya incluye el empuje de la hélice)
    const hsNow = Math.hypot(boat.vx, boat.vz);
    const vFwdNow = boat.vx * fwdX + boat.vz * fwdZ;
    const vLatNow = boat.vx * rightX + boat.vz * rightZ;
    const keelBite = Math.exp(-(3.4 + 2.2 * (1 - speedNorm)) * safeDt);
    const nextVLat = vLatNow * keelBite;
    const latDelta = nextVLat - vLatNow;
    boat.vx += rightX * latDelta;
    boat.vz += rightZ * latDelta;
    // El casco no pierde velocidad al girar: la componente lateral que se corta pasa a avance.
    const fwdKeep = Math.sqrt(Math.max(0, hsNow * hsNow - nextVLat * nextVLat));
    const fwdSign = vFwdNow >= 0 ? 1 : -1;
    const fwdFix = fwdSign * fwdKeep - vFwdNow;
    boat.vx += fwdX * fwdFix;
    boat.vz += fwdZ * fwdFix;
  }

  // Clamp total horizontal velocity within physical sanity bounds
  const hSpd = Math.hypot(boat.vx, boat.vz);
  const hardCap = boat.topSpeed * 1.18;
  if (hSpd > hardCap) {
    boat.vx = (boat.vx / hSpd) * hardCap;
    boat.vz = (boat.vz / hSpd) * hardCap;
  }

  // Solid collision vs harbor seawalls, timber pier, breakwater, rocks & concrete launch ramp
  const wallCol = resolveBoatVsStaticBoxes(boat, staticBoxes, safeDt);
  boat.groundedOnRamp = wallCol.groundedOnRamp;

  // Heavy wall/pier crash damage & jolt
  if (wallCol.impactSpeed > 7.5 && !boat.sunk) {
    const crashDmg = (wallCol.impactSpeed - 7.5) * 3.4;
    applyBoatDamage(boat, crashDmg);
  }

  // Keep boat hull cleanly above sloped riverbed in shallow edges
  if (inWaterArea && !boat.groundedOnRamp) {
    const bedY = getRiverBedY(boat.x, boat.z);
    if (boat.y < bedY + BOAT_KEEL_DRAFT_M) {
      boat.y = bedY + BOAT_KEEL_DRAFT_M;
      if (boat.vy < 0) boat.vy = 0;
    }
  }

  boat.forwardSpeed = boat.vx * (-Math.sin(boat.yaw)) + boat.vz * (-Math.cos(boat.yaw));

  // Extra dramatic slam splash when landing from a wave jump
  let slamSpeed = bRes.slamSpeed;
  if (prevAirborne && !airborneNow && boat.vy < -2.2) {
    slamSpeed = Math.max(slamSpeed, -boat.vy * 1.15);
  }

  const wakeIntensity =
    !airborneNow && inWaterArea && !boat.sunk
      ? clamp((Math.abs(boat.forwardSpeed) * 0.045 + Math.abs(boat.throttle) * 0.25), 0, 1.3)
      : 0;

  return {
    inWater: bRes.inWater,
    airborne: airborneNow,
    submergedRatio: bRes.submergedRatio,
    slamSpeed,
    splashX: bRes.splashX,
    splashZ: bRes.splashZ,
    wallImpactSpeed: wallCol.impactSpeed,
    wakeIntensity,
    sunkNow,
  };
}

/**
 * Resolves solid elastic hull-to-hull collision between two boats (e.g., player boat vs Police Pursuit Boat).
 * Exchanges linear momentum, yaw spin torque, and applies hull impact damage on hard rams.
 */
export function resolveBoatPair(
  a: BoatState,
  b: BoatState
): { collided: boolean; impactSpeed: number; hitX: number; hitZ: number } {
  if (a.sunk || b.sunk) {
    return { collided: false, impactSpeed: 0, hitX: 0, hitZ: 0 };
  }
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // Two overlapping longitudinal capsule circles (bow + stern) give tight hull-shaped boat collisions!
  const fwdAx = -Math.sin(a.yaw);
  const fwdAz = -Math.cos(a.yaw);
  const fwdBx = -Math.sin(b.yaw);
  const fwdBz = -Math.cos(b.yaw);

  let bestPen = 0;
  let bestNx = 0;
  let bestNz = 0;
  let bestHitX = (a.x + b.x) * 0.5;
  let bestHitZ = (a.z + b.z) * 0.5;

  const rCap = 1.48;
  const minDist = rCap * 2;
  const offsets = [-1.85, 0, 1.85];

  if (dx * dx + dz * dz < 81) {
    for (let i = 0; i < offsets.length; i++) {
      const ax = a.x + fwdAx * offsets[i];
      const az = a.z + fwdAz * offsets[i];
      for (let j = 0; j < offsets.length; j++) {
        const bx = b.x + fwdBx * offsets[j];
        const bz = b.z + fwdBz * offsets[j];
        const cdx = bx - ax;
        const cdz = bz - az;
        const d2 = cdx * cdx + cdz * cdz;
        if (d2 < minDist * minDist && d2 > 0.00001) {
          const d = Math.sqrt(d2);
          const pen = minDist - d;
          if (pen > bestPen) {
            bestPen = pen;
            bestNx = cdx / d;
            bestNz = cdz / d;
            bestHitX = ax + bestNx * rCap;
            bestHitZ = az + bestNz * rCap;
          }
        }
      }
    }
  }

  if (bestPen <= 0) {
    return { collided: false, impactSpeed: 0, hitX: 0, hitZ: 0 };
  }

  releaseBoatMooring(a);
  releaseBoatMooring(b);

  const totalMass = a.mass + b.mass;
  const shareA = b.mass / totalMass;
  const shareB = a.mass / totalMass;

  a.x -= bestNx * bestPen * shareA;
  a.z -= bestNz * bestPen * shareA;
  b.x += bestNx * bestPen * shareB;
  b.z += bestNz * bestPen * shareB;

  const relVx = b.vx - a.vx;
  const relVz = b.vz - a.vz;
  const relVn = relVx * bestNx + relVz * bestNz;
  let impactSpeed = 0;

  if (relVn < 0) {
    impactSpeed = -relVn;
    const restitution = 0.42;
    const impulse = (1 + restitution) * impactSpeed;
    a.vx -= bestNx * impulse * shareA;
    a.vz -= bestNz * impulse * shareA;
    b.vx += bestNx * impulse * shareB;
    b.vz += bestNz * impulse * shareB;

    // Spin & roll kick from broadside collisions
    const crossA = (bestHitZ - a.z) * bestNx - (bestHitX - a.x) * bestNz;
    const crossB = (bestHitZ - b.z) * -bestNx - (bestHitX - b.x) * -bestNz;
    a.angVelY += clamp(crossA * impactSpeed * 0.08, -1.4, 1.4);
    b.angVelY += clamp(crossB * impactSpeed * 0.08, -1.4, 1.4);

    if (impactSpeed > 7.5) {
      const dmg = (impactSpeed - 7.5) * 3.8;
      applyBoatDamage(a, dmg);
      applyBoatDamage(b, dmg);
    }
  }

  return { collided: true, impactSpeed, hitX: bestHitX, hitZ: bestHitZ };
}

export function applyBoatDamage(boat: BoatState, amount: number): BoatDamageResult {
  if (boat.sunk || amount <= 0) {
    return {
      damaged: false,
      destroyedNow: false,
      hp: boat.hp,
      damageState: boat.damageState,
    };
  }
  const prevState = boat.damageState;
  boat.hp = Math.max(0, boat.hp - amount);
  const ratio = boat.hp / Math.max(1, boat.maxHp);

  if (boat.hp <= 0) {
    boat.damageState = 'burning';
  } else if (ratio < 0.34) {
    boat.damageState = 'critical';
  } else if (ratio < 0.68) {
    boat.damageState = 'smoking';
  } else {
    boat.damageState = 'ok';
  }

  return {
    damaged: true,
    destroyedNow: prevState !== 'burning' && boat.damageState === 'burning',
    hp: boat.hp,
    damageState: boat.damageState,
  };
}

/**
 * Checks whether the player can board a boat from the pier, launch ramp, or while swimming alongside.
 */
export function isPlayerNearBoat(
  px: number,
  py: number,
  pz: number,
  boat: BoatState
): boolean {
  if (boat.sunk || boat.damageState === 'burning') return false;
  if (Math.abs(py - boat.y) > 2.65) return false;
  // Transform player into boat hull local coords so boarding works cleanly along full gunwale length
  const dx = px - boat.x;
  const dz = pz - boat.z;
  const cosY = Math.cos(boat.yaw);
  const sinY = Math.sin(boat.yaw);
  const localX = dx * cosY - dz * sinY;
  const localZ = dx * sinY + dz * cosY;
  return Math.abs(localX) <= BOAT_HALF_W + 3.15 && Math.abs(localZ) <= BOAT_HALF_L + 1.85;
}

/**
 * Strict Police Boat spawn rule requested by user:
 * Police boats ONLY deploy/pursue when the player has wanted stars AND is aboard a boat
 * trying to escape wanted stars by water.
 */
export function shouldPursueWithPoliceBoat(
  wantedLevel: number,
  playerInBoat: boolean
): boolean {
  return wantedLevel >= 1 && playerInBoat;
}

/**
 * Selects an unobstructed deep-water spawn coordinate inside the river channel
 * (x = 90..108, z = -118..118) ~58..72m ahead/behind the fleeing player boat.
 */
export function findPoliceBoatSpawn(
  targetX: number,
  targetZ: number,
  _targetYaw: number
): { x: number; z: number; yaw: number } {
  // Prefer opposite side along deep channel so pursuit boat charges dramatically down the river
  const dirZ = targetZ > 0 ? -1 : 1;
  let spawnZ = clamp(targetZ + dirZ * 66, -118, 118);
  // Avoid sitting directly aligned with breakwater or buoys
  if (Math.abs(spawnZ - -59) < 8) spawnZ += dirZ * 12;
  // Deep east-center channel x=92..106 is always clear of both the pier (x<=82) & breakwater (x<=86)
  const spawnX = clamp(targetX < 92 ? 98 : 90, 88, 108);
  const toTargetX = targetX - spawnX;
  const toTargetZ = targetZ - spawnZ;
  const yaw = Math.atan2(-toTargetX, -toTargetZ);
  return { x: spawnX, z: spawnZ, yaw };
}

/**
 * River navigation & intercept AI for the Blue Police Pursuit Boat:
 * Avoids seawalls, the timber pier (x=64..82.5, z=9..40), and the North breakwater (x=64..87, z=-63..-55),
 * leads moving targets, rams/flanks alongside, and backs out cleanly if pinned.
 */
export function stepPoliceBoatAI(
  boat: BoatState,
  targetX: number,
  targetZ: number,
  targetVx: number,
  targetVz: number,
  wantedLevel: number,
  dt: number
): BoatInput {
  if (boat.sunk || boat.damageState === 'burning') {
    return IDLE_BOAT_INPUT;
  }

  const dist = Math.hypot(targetX - boat.x, targetZ - boat.z);
  const speed = Math.hypot(boat.vx, boat.vz);

  // If pinned against concrete seawall/pier, execute short reverse + turn maneuver
  if (boat.aiReverseTimer > 0) {
    boat.aiReverseTimer = Math.max(0, boat.aiReverseTimer - dt);
    return {
      throttle: -0.92,
      steer: boat.aiReverseDir,
      brake: false,
    };
  }

  if (speed < 1.35 && dist > 10) {
    boat.aiStuckTimer += dt;
    if (boat.aiStuckTimer > 1.25) {
      boat.aiStuckTimer = 0;
      boat.aiReverseTimer = 0.85;
      // Turn toward deep channel center (x=96)
      boat.aiReverseDir = boat.x < 92 ? -1 : 1;
      return { throttle: -0.92, steer: boat.aiReverseDir, brake: false };
    }
  } else {
    boat.aiStuckTimer = Math.max(0, boat.aiStuckTimer - dt * 2);
  }

  // Lead moving player boat smoothly
  const leadSec = clamp(dist / 26, 0.15, 1.35);
  let aimX = clamp(targetX + targetVx * leadSec, RIVER_BOUNDS.minX + 6, RIVER_BOUNDS.maxX - 5);
  let aimZ = clamp(targetZ + targetVz * leadSec, RIVER_BOUNDS.minZ + 8, RIVER_BOUNDS.maxZ - 8);

  // Channel detour waypoints around Pier (x<=83.5, z=8..41) & Breakwater (x<=87.5, z=-64..-54)
  const needsDetourAroundPier =
    (boat.z < 10 && aimZ > 12 && (boat.x < 86 || aimX < 86)) ||
    (boat.z > 39 && aimZ < 38 && (boat.x < 86 || aimX < 86));
  const needsDetourAroundBreakwater =
    (boat.z < -63 && aimZ > -56 && (boat.x < 90 || aimX < 90)) ||
    (boat.z > -55 && aimZ < -62 && (boat.x < 90 || aimX < 90));

  if (needsDetourAroundPier) {
    aimX = Math.max(aimX, 92);
    aimZ = boat.z < 24 ? 10 : 39;
  } else if (needsDetourAroundBreakwater) {
    aimX = Math.max(aimX, 94);
    aimZ = boat.z < -59 ? -63 : -55;
  }

  // Desired bearing in world coordinates (Three.js yaw=0 faces -Z)
  let desiredYaw = Math.atan2(-(aimX - boat.x), -(aimZ - boat.z));

  // Forward obstacle-avoidance whisker bias against riverbanks, pier, and breakwater
  const fwdX = -Math.sin(boat.yaw);
  const fwdZ = -Math.cos(boat.yaw);
  const lookAhead = clamp(9 + speed * 0.65, 9, 21);
  const probeX = boat.x + fwdX * lookAhead;
  const probeZ = boat.z + fwdZ * lookAhead;

  let avoidSteer = 0;
  if (probeX < RIVER_BOUNDS.minX + 5.5) {
    // Near west wall: steer East (+X)
    avoidSteer += Math.sin(boat.yaw) >= 0 ? -0.9 : 0.9;
    desiredYaw = Math.atan2(-1, fwdZ >= 0 ? 0.25 : -0.25);
  } else if (probeX > RIVER_BOUNDS.maxX - 5.5) {
    // Near east wall: steer West (-X)
    desiredYaw = Math.atan2(1, fwdZ >= 0 ? 0.25 : -0.25);
  }
  if (probeZ < RIVER_BOUNDS.minZ + 7) {
    desiredYaw = Math.atan2(-(96 - boat.x), -1);
  } else if (probeZ > RIVER_BOUNDS.maxZ - 7) {
    desiredYaw = Math.atan2(-(96 - boat.x), 1);
  }

  // Direct pier & breakwater whisker clearance
  if (probeX < 85.5 && probeZ > 7.5 && probeZ < 41.5) {
    desiredYaw = Math.atan2(-(94 - boat.x), -(aimZ - boat.z));
  } else if (probeX < 89.5 && probeZ > -64.5 && probeZ < -53.5) {
    desiredYaw = Math.atan2(-(96 - boat.x), -(aimZ - boat.z));
  }

  const yawErr = wrapAngle(desiredYaw - boat.yaw);
  // yaw > 0 turns left (steer < 0), yaw < 0 turns right (steer > 0)
  let steer = clamp(-yawErr * 1.65 + avoidSteer, -1, 1);

  // Throttle aggression scales with wanted stars (1★ tailing -> 3★-6★ full pursuit & ramming)
  const aggression = clamp(0.72 + (wantedLevel - 1) * 0.08, 0.72, 1.0);
  let throttle = aggression;

  if (Math.abs(yawErr) > 1.25 && dist < 24) {
    // Sharp tight turn around close target: ease throttle to carve tighter radius
    throttle = 0.42;
  } else if (dist < 8.5 && speed > 13) {
    // Match/shadow speed cleanly when right alongside so police boat broadsides instead of overshooting
    throttle = 0.35;
  }

  return {
    throttle,
    steer,
    brake: false,
  };
}
