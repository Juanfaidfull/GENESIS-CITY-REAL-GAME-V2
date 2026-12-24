/**
 * Pure, zero-GC wave simulation and multi-point rigid-body buoyancy engine.
 * Designed so the exact same Gerstner wave parameters drive both the GLSL vertex
 * shader in `waterRender.ts` and CPU physics for buoys, crates, swimming players,
 * and future drivable boats.
 */

export interface RiverBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  surfaceY: number;
  bedY: number;
}

export const RIVER_BOUNDS: RiverBounds = {
  minX: 64,
  maxX: 116,
  minZ: -130,
  maxZ: 130,
  surfaceY: 0.88,
  bedY: -3.85,
};

/** Constant river current flowing North (-Z) strong enough to carry floating swimmers & boats. */
export const WATER_CURRENT = {
  x: 0,
  z: -1.65,
} as const;

/** Slow river tide rise/fall offset synced 1:1 with the GLSL water shader. */
export function getRiverTideOffset(timeSec: number): number {
  return Math.sin(timeSec * 0.45) * 0.16 + Math.sin(timeSec * 0.19) * 0.08;
}

/**
 * Sloped underwater trench depth profile:
 * shallow shelves (~-1.25m) near East/West seawalls sloping sharply down into a deep -3.85m channel.
 */
export function getRiverBedY(x: number, z: number): number {
  const dx = Math.min(x - RIVER_BOUNDS.minX, RIVER_BOUNDS.maxX - x);
  const dz = Math.min(z - RIVER_BOUNDS.minZ, RIVER_BOUNDS.maxZ - z);
  const edgeDist = Math.max(0, Math.min(dx, dz));
  // Smooth shelf drop over first 10.5m from seawalls
  const t = Math.max(0, Math.min(1, edgeDist / 10.5));
  const s = t * t * (3 - 2 * t);
  const shelfY = -1.25;
  return shelfY + (RIVER_BOUNDS.bedY - shelfY) * s;
}

export const MAX_WATER_RIPPLES = 8;
export const WATER_RIPPLE_LIFETIME = 2.4;
export const WATER_RIPPLE_SPEED = 5.2;

export interface GerstnerWaveSpec {
  dirX: number;
  dirZ: number;
  amplitude: number;
  wavelength: number;
  steepness: number;
  speed: number;
}

/**
 * 4-wave directional Gerstner superposition.
 * Sum of amplitudes = 0.59m -> peak-to-trough swells up to ~1.18m for dramatic low-poly action.
 */
export const GERSTNER_WAVES: readonly GerstnerWaveSpec[] = [
  { dirX: 0.42, dirZ: 0.907, amplitude: 0.25, wavelength: 14.5, steepness: 0.46, speed: 1.55 },
  { dirX: -0.78, dirZ: 0.625, amplitude: 0.16, wavelength: 8.8, steepness: 0.42, speed: 1.92 },
  { dirX: 0.22, dirZ: -0.975, amplitude: 0.11, wavelength: 5.4, steepness: 0.38, speed: 2.35 },
  { dirX: 0.91, dirZ: -0.414, amplitude: 0.07, wavelength: 3.6, steepness: 0.36, speed: 2.85 },
];

export const WATER_GRAVITY = 18.5;

export interface WaterRipple {
  active: boolean;
  x: number;
  z: number;
  age: number;
  strength: number;
}

export interface WaterSample {
  y: number;
  nx: number;
  ny: number;
  nz: number;
  foam: number;
}

export interface BuoyancySamplePoint {
  /** Local-space hull probe coordinates (x=right, y=up, z=forward/back). */
  x: number;
  y: number;
  z: number;
  /** Vertical half-extent of the hull slice at this probe point (meters). */
  radius: number;
  /** Relative share of total buoyancy force. */
  weight: number;
}

export interface BuoyantBodyState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  angVelX: number;
  angVelY: number;
  angVelZ: number;
  mass: number;
  inertiaX: number;
  inertiaZ: number;
  /** Total buoyancy multiplier (1.0 = neutral near surface for typical probes). */
  buoyancyForce: number;
  /** Quadratic water drag coefficients. */
  linearDrag: number;
  lateralDrag?: number;
  angularDrag: number;
  /** Restoring righting stiffness (Nm/rad) keeping buoys/boats upright. */
  rightingTorque: number;
  /** Optional anchor tether keeping buoys inside their channel zone. */
  anchorX?: number;
  anchorZ?: number;
  anchorRadius?: number;
  anchorStiffness?: number;
  /** World bounding radius to keep body off quay walls. */
  boundRadius: number;
  /** Previous frame submergence fraction for slam/splash detection. */
  submergedRatio: number;
  lastSplashTimer: number;
}

export interface BuoyancyStepResult {
  submergedRatio: number;
  slamSpeed: number;
  splashX: number;
  splashZ: number;
  inWater: boolean;
}

export interface PlayerWaterState {
  inWater: boolean;
  swimming: boolean;
  depth: number;
  enteredNow: boolean;
  splashedNow: boolean;
  splashStrength: number;
  surfaceY: number;
  tideOffset: number;
  waveNormalX: number;
  waveNormalZ: number;
}

export function createWaterRipplePool(count = MAX_WATER_RIPPLES): WaterRipple[] {
  const pool: WaterRipple[] = [];
  for (let i = 0; i < count; i++) {
    pool.push({ active: false, x: 0, z: -9999, age: 99, strength: 0 });
  }
  return pool;
}

export function pushWaterRipple(pool: WaterRipple[], x: number, z: number, strength = 1.0): void {
  if (!isPointInWater(x, z, 0.5)) return;
  let slotIdx = -1;
  let oldestAge = -1;
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i].active) {
      slotIdx = i;
      break;
    }
    if (pool[i].age > oldestAge) {
      oldestAge = pool[i].age;
      slotIdx = i;
    }
  }
  if (slotIdx < 0) return;
  const r = pool[slotIdx];
  r.active = true;
  r.x = x;
  r.z = z;
  r.age = 0;
  r.strength = Math.max(0.15, Math.min(2.2, strength));
}

export function stepWaterRipples(pool: WaterRipple[], dt: number): void {
  for (let i = 0; i < pool.length; i++) {
    const r = pool[i];
    if (!r.active) continue;
    r.age += dt;
    if (r.age >= WATER_RIPPLE_LIFETIME) {
      r.active = false;
      r.age = 99;
      r.strength = 0;
    }
  }
}

export function isPointInWater(x: number, z: number, pad = 0): boolean {
  return (
    x >= RIVER_BOUNDS.minX - pad &&
    x <= RIVER_BOUNDS.maxX + pad &&
    z >= RIVER_BOUNDS.minZ - pad &&
    z <= RIVER_BOUNDS.maxZ + pad
  );
}

/**
 * Matches edge wave dampening in GLSL vertex shader so waves calm slightly right
 * against the concrete seawall without losing brutal swell across the main river.
 */
export function computeWaveEdgeFactor(x: number, z: number): number {
  const dx = Math.min(x - RIVER_BOUNDS.minX, RIVER_BOUNDS.maxX - x);
  const dz = Math.min(z - RIVER_BOUNDS.minZ, RIVER_BOUNDS.maxZ - z);
  const edgeDist = Math.max(0, Math.min(dx, dz));
  // Smoothstep 0..3.6m mapped to [0.32, 1.0]
  const t = Math.max(0, Math.min(1, edgeDist / 3.6));
  const s = t * t * (3 - 2 * t);
  let factor = 0.32 + 0.68 * s;

  // Keep waves gently calmer directly underneath the main timber pier (x=64..82.5, z=9.5..39.5)
  // so 1.47m storm crests never clip up through the 1.45m wooden planks.
  const pdx = Math.max(0, Math.max(64 - x, x - 82.0));
  const pdz = Math.max(0, Math.max(9.8 - z, z - 39.2));
  const pDist = Math.hypot(pdx, pdz);
  if (pDist < 3.5) {
    const pt = pDist / 3.5;
    const ps = pt * pt * (3 - 2 * pt);
    factor = Math.min(factor, 0.28 + 0.72 * ps);
  }
  return factor;
}

/** Compute raw ripple height displacement at (x, z) from the active ring buffer. */
function evaluateRipples(x: number, z: number, ripples?: readonly WaterRipple[]): number {
  if (!ripples) return 0;
  let sum = 0;
  for (let i = 0; i < ripples.length; i++) {
    const r = ripples[i];
    if (!r.active || r.age >= WATER_RIPPLE_LIFETIME || r.strength <= 0.001) continue;
    const dx = x - r.x;
    const dz = z - r.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 225) continue; // cull beyond 15m radius
    const dist = Math.sqrt(d2);
    const front = r.age * WATER_RIPPLE_SPEED;
    const delta = dist - front;
    const env = Math.exp(-(delta * delta) * 0.95);
    const lifeFade = Math.max(0, 1 - r.age / WATER_RIPPLE_LIFETIME);
    sum += Math.sin(delta * 4.4) * env * lifeFade * r.strength * 0.17;
  }
  return sum;
}

/** Exact single-point Gerstner evaluation used internally for zero-GC sampling. */
function evalGerstnerRaw(
  x: number,
  z: number,
  t: number,
  edge: number,
  out: WaterSample
): void {
  let y = 0;
  let dxd = 0;
  let dzd = 0;
  let foamAccum = 0;

  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const k = (2 * Math.PI) / w.wavelength;
    const phase = k * (w.dirX * x + w.dirZ * z) - w.speed * t * k * 1.45;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const amp = w.amplitude * edge;
    const q = w.steepness / (k * Math.max(0.01, amp * 3.8));
    const qNorm = Math.min(q, 0.92 / Math.max(0.01, k * amp * 4));

    y += amp * s;
    const slope = k * amp * c;
    dxd += w.dirX * slope * (1 - qNorm * k * amp * s * 0.45);
    dzd += w.dirZ * slope * (1 - qNorm * k * amp * s * 0.45);
    if (s > 0.35) {
      foamAccum += (s - 0.35) * (w.amplitude / 0.25);
    }
  }

  // Approximate unit normal perpendicular to slope (dxd, 1, dzd)
  const nx = -dxd;
  const ny = 1;
  const nz = -dzd;
  const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

  out.y = RIVER_BOUNDS.surfaceY + getRiverTideOffset(t) + y;
  out.nx = nx * invLen;
  out.ny = ny * invLen;
  out.nz = nz * invLen;
  out.foam = Math.max(0, Math.min(1, foamAccum * 0.55));
}

const _sampleTmp: WaterSample = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };

/**
 * Samples the displaced water surface height, unit normal, and crest foam at world (x, z, t).
 * Performs 1 inverse Gerstner step so floating bodies align tightly with the GLSL shader vertices.
 */
export function sampleWaterSurface(
  x: number,
  z: number,
  timeSec: number,
  out: WaterSample,
  ripples?: readonly WaterRipple[]
): WaterSample {
  const edge = computeWaveEdgeFactor(x, z);

  // Estimate horizontal Gerstner shift at (x, z) so we query the displaced vertex height accurately
  let shiftX = 0;
  let shiftZ = 0;
  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const k = (2 * Math.PI) / w.wavelength;
    const phase = k * (w.dirX * x + w.dirZ * z) - w.speed * timeSec * k * 1.45;
    const c = Math.cos(phase);
    const amp = w.amplitude * edge;
    const horiz = w.steepness * amp * 0.72;
    shiftX += w.dirX * horiz * c;
    shiftZ += w.dirZ * horiz * c;
  }

  evalGerstnerRaw(x - shiftX, z - shiftZ, timeSec, edge, out);

  if (ripples) {
    const rh = evaluateRipples(x, z, ripples);
    if (rh !== 0) {
      out.y += rh * edge;
      // Slight finite-difference normal kick for ripple rings
      const eps = 0.25;
      const rx = evaluateRipples(x + eps, z, ripples) - rh;
      const rz = evaluateRipples(x, z + eps, ripples) - rh;
      const nx = out.nx - (rx / eps) * edge;
      const nz = out.nz - (rz / eps) * edge;
      const ny = out.ny;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      out.nx = nx * inv;
      out.ny = ny * inv;
      out.nz = nz * inv;
      out.foam = Math.min(1, out.foam + Math.abs(rh) * 1.8);
    }
  }

  return out;
}

export function getWaterDepth(x: number, z: number, timeSec: number, ripples?: readonly WaterRipple[]): number {
  if (!isPointInWater(x, z)) return 0;
  sampleWaterSurface(x, z, timeSec, _sampleTmp, ripples);
  return Math.max(0, _sampleTmp.y - getRiverBedY(x, z));
}

/**
 * Multi-point Archimedes rigid-body buoyancy integrator (zero GC).
 * Works identically for floating buoys, cargo crates, barrels, and future drivable boats.
 */
export function stepBuoyantBody(
  body: BuoyantBodyState,
  probes: readonly BuoyancySamplePoint[],
  timeSec: number,
  dt: number,
  ripples?: readonly WaterRipple[]
): BuoyancyStepResult {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  body.lastSplashTimer = Math.max(0, body.lastSplashTimer - safeDt);

  const cosY = Math.cos(body.yaw);
  const sinY = Math.sin(body.yaw);
  const cosP = Math.cos(body.pitch);
  const sinP = Math.sin(body.pitch);
  const cosR = Math.cos(body.roll);
  const sinR = Math.sin(body.roll);

  // Basis vectors for Euler Y (yaw) * X (pitch) * Z (roll) rotation matrix
  // Matches Three.js default rotation order if set to 'YXZ'
  const r00 = cosY * cosR + sinY * sinP * sinR;
  const r01 = sinY * sinP * cosR - cosY * sinR;
  const r02 = sinY * cosP;

  const r10 = cosP * sinR;
  const r11 = cosP * cosR;
  const r12 = -sinP;

  const r20 = -sinY * cosR + cosY * sinP * sinR;
  const r21 = cosY * sinP * cosR + sinY * sinR;
  const r22 = cosY * cosP;

  let fx = 0;
  let fy = -body.mass * WATER_GRAVITY;
  let fz = 0;
  let tx = 0; // pitch torque (local X)
  let ty = 0; // yaw torque (local Y)
  let tz = 0; // roll torque (local Z)

  let weightSum = 0;
  let submergedWeight = 0;
  let maxSlam = 0;
  let splashX = body.x;
  let splashZ = body.z;
  let avgNx = 0;
  let avgNz = 0;
  let hitCount = 0;

  for (let i = 0; i < probes.length; i++) {
    const p = probes[i];
    weightSum += p.weight;

    // World offset from body center
    const lx = p.x;
    const ly = p.y;
    const lz = p.z;
    const rx = r00 * lx + r01 * ly + r02 * lz;
    const ry = r10 * lx + r11 * ly + r12 * lz;
    const rz = r20 * lx + r21 * ly + r22 * lz;

    const wx = body.x + rx;
    const wy = body.y + ry;
    const wz = body.z + rz;

    if (!isPointInWater(wx, wz, 2.0)) continue;
    sampleWaterSurface(wx, wz, timeSec, _sampleTmp, ripples);

    const depth = _sampleTmp.y - (wy - p.radius);
    if (depth <= 0) continue;

    const subFrac = Math.max(0, Math.min(1, depth / Math.max(0.08, p.radius * 2)));
    submergedWeight += subFrac * p.weight;
    hitCount++;
    avgNx += _sampleTmp.nx * subFrac;
    avgNz += _sampleTmp.nz * subFrac;

    // World velocity of this hull probe point (v + w x r)
    // Approximate angular velocity in world frame around Y/X/Z
    const wvx = body.angVelX * r00 + body.angVelZ * r02;
    const wvy = body.angVelY;
    const wvz = body.angVelX * r20 + body.angVelZ * r22;
    const pvx = body.vx + (wvy * rz - wvz * ry);
    const pvy = body.vy + (wvz * rx - wvx * rz);
    const pvz = body.vz + (wvx * ry - wvy * rx);

    // Archimedes buoyant lift scaled by local submergence + slamming damping
    const buoyant = body.buoyancyForce * p.weight * subFrac;
    const vertDamp = -pvy * body.mass * 2.6 * p.weight * subFrac;
    const fPointY = buoyant + vertDamp;

    // Surfing force: steep wave slopes shove floating vessels down the wave face!
    const surfForce = body.mass * 6.8 * p.weight * subFrac;
    const fPointX = _sampleTmp.nx * surfForce + (WATER_CURRENT.x - pvx) * body.mass * 0.85 * p.weight * subFrac;
    const fPointZ = _sampleTmp.nz * surfForce + (WATER_CURRENT.z - pvz) * body.mass * 0.85 * p.weight * subFrac;

    fx += fPointX;
    fy += fPointY;
    fz += fPointZ;

    // Torque projected into local X (pitch) and local Z (roll) axes
    const cX = ry * fPointZ - rz * fPointY;
    const cY = rz * fPointX - rx * fPointZ;
    const cZ = rx * fPointY - ry * fPointX;
    tx += cX * r00 + cY * r10 + cZ * r20;
    ty += cX * r01 + cY * r11 + cZ * r21;
    tz += cX * r02 + cY * r12 + cZ * r22;

    if (pvy < -1.15 && subFrac < 0.75) {
      const s = -pvy;
      if (s > maxSlam) {
        maxSlam = s;
        splashX = wx;
        splashZ = wz;
      }
    }
  }

  const submergedRatio = weightSum > 0 ? Math.min(1, submergedWeight / weightSum) : 0;

  // Hydrodynamic quadratic linear drag (with optional anisotropic boat keel drag)
  if (submergedRatio > 0) {
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;
    const vFwd = body.vx * fwdX + body.vz * fwdZ;
    const vLat = body.vx * rightX + body.vz * rightZ;
    const latDrag = body.lateralDrag ?? body.linearDrag;
    const fFwd = -vFwd * Math.abs(vFwd) * body.linearDrag * submergedRatio - vFwd * 0.9 * body.mass * submergedRatio;
    const fLat = -vLat * Math.abs(vLat) * latDrag * submergedRatio - vLat * 1.15 * body.mass * submergedRatio;
    fx += fwdX * fFwd + rightX * fLat;
    fz += fwdZ * fFwd + rightZ * fLat;
    fy += -body.vy * Math.abs(body.vy) * body.linearDrag * 1.6 * submergedRatio;
  }

  // Optional mooring anchor tether (keeps harbor channel buoys roughly on station while tossing wildly)
  if (body.anchorX !== undefined && body.anchorZ !== undefined) {
    const adx = body.anchorX - body.x;
    const adz = body.anchorZ - body.z;
    const adist = Math.hypot(adx, adz);
    const slack = body.anchorRadius ?? 1.2;
    if (adist > slack && adist > 0.001) {
      const pull = (adist - slack) * (body.anchorStiffness ?? body.mass * 5.2);
      fx += (adx / adist) * pull;
      fz += (adz / adist) * pull;
      // Mild restoring velocity damping along tether
      const vn = (body.vx * adx + body.vz * adz) / adist;
      if (vn < 0) {
        fx += (adx / adist) * (-vn * body.mass * 1.8);
        fz += (adz / adist) * (-vn * body.mass * 1.8);
      }
    }
  }

  // Strong upright restoring torque + gentle direct wave-normal tilt alignment
  if (hitCount > 0) {
    avgNx /= hitCount;
    avgNz /= hitCount;
    // Desired local pitch/roll leans aggressively with wave slope
    const desiredPitch = Math.max(-0.55, Math.min(0.55, -(avgNx * -sinY + avgNz * -cosY) * 1.45));
    const desiredRoll = Math.max(-0.55, Math.min(0.55, (avgNx * cosY + avgNz * -sinY) * 1.45));
    tx += (desiredPitch - body.pitch) * body.rightingTorque;
    tz += (desiredRoll - body.roll) * body.rightingTorque;
  } else {
    tx += -body.pitch * body.rightingTorque * 0.15;
    tz += -body.roll * body.rightingTorque * 0.15;
  }

  // Integrate linear motion
  const invMass = 1 / Math.max(0.1, body.mass);
  body.vx += fx * invMass * safeDt;
  body.vy += fy * invMass * safeDt;
  body.vz += fz * invMass * safeDt;

  body.x += body.vx * safeDt;
  body.y += body.vy * safeDt;
  body.z += body.vz * safeDt;

  // Integrate angular motion with hydrodynamic damping
  body.angVelX += (tx / Math.max(0.1, body.inertiaX)) * safeDt;
  body.angVelZ += (tz / Math.max(0.1, body.inertiaZ)) * safeDt;
  body.angVelY += (ty / Math.max(0.2, (body.inertiaX + body.inertiaZ) * 0.7)) * safeDt;

  const angDamp = Math.exp(-(body.angularDrag * (0.4 + 0.9 * submergedRatio)) * safeDt);
  body.angVelX *= angDamp;
  body.angVelY *= angDamp;
  body.angVelZ *= angDamp;

  body.pitch = Math.max(-0.85, Math.min(0.85, body.pitch + body.angVelX * safeDt));
  body.roll = Math.max(-0.85, Math.min(0.85, body.roll + body.angVelZ * safeDt));
  body.yaw += body.angVelY * safeDt;

  // Deep sloped riverbed & seawall containment so bodies never vanish under the map or inside docks
  const localBedY = getRiverBedY(body.x, body.z);
  if (body.y < localBedY + 0.25) {
    body.y = localBedY + 0.25;
    if (body.vy < 0) body.vy = -body.vy * 0.25;
  }
  const pad = body.boundRadius + 0.35;
  if (body.x < RIVER_BOUNDS.minX + pad) {
    body.x = RIVER_BOUNDS.minX + pad;
    if (body.vx < 0) body.vx = -body.vx * 0.35;
  } else if (body.x > RIVER_BOUNDS.maxX - pad) {
    body.x = RIVER_BOUNDS.maxX - pad;
    if (body.vx > 0) body.vx = -body.vx * 0.35;
  }
  if (body.z < RIVER_BOUNDS.minZ + pad) {
    body.z = RIVER_BOUNDS.minZ + pad;
    if (body.vz < 0) body.vz = -body.vz * 0.35;
  } else if (body.z > RIVER_BOUNDS.maxZ - pad) {
    body.z = RIVER_BOUNDS.maxZ - pad;
    if (body.vz > 0) body.vz = -body.vz * 0.35;
  }

  // Trigger slam splash once per plunge
  const newlyPlunged = body.submergedRatio < 0.15 && submergedRatio >= 0.22;
  const slamOut =
    (newlyPlunged || (maxSlam > 1.35 && body.lastSplashTimer <= 0)) && body.lastSplashTimer <= 0
      ? Math.max(maxSlam, newlyPlunged ? 1.5 : 0)
      : 0;
  if (slamOut > 0) body.lastSplashTimer = 0.55;
  body.submergedRatio = submergedRatio;

  return {
    submergedRatio,
    slamSpeed: slamOut,
    splashX,
    splashZ,
    inWater: submergedRatio > 0.02,
  };
}

/**
 * Lightweight wading & buoyant swimming pass applied after normal player physics
 * when the player walks or jumps into the river channel.
 */
export function stepPlayerWaterPhysics(
  player: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    grounded: boolean;
  },
  timeSec: number,
  dt: number,
  jumpHeld: boolean,
  wasInWater: boolean,
  ripples?: readonly WaterRipple[]
): PlayerWaterState {
  const tideOffset = getRiverTideOffset(timeSec);
  if (!isPointInWater(player.x, player.z)) {
    return {
      inWater: false,
      swimming: false,
      depth: 0,
      enteredNow: false,
      splashedNow: false,
      splashStrength: 0,
      surfaceY: RIVER_BOUNDS.surfaceY + tideOffset,
      tideOffset,
      waveNormalX: 0,
      waveNormalZ: 0,
    };
  }

  sampleWaterSurface(player.x, player.z, timeSec, _sampleTmp, ripples);
  const surfY = _sampleTmp.y;
  const bedY = getRiverBedY(player.x, player.z);
  const depth = Math.max(0, surfY - player.y);

  // If standing high on a timber pier or concrete launch deck above the water surface, stay dry!
  if (player.y > surfY + 0.08) {
    return {
      inWater: false,
      swimming: false,
      depth: 0,
      enteredNow: false,
      splashedNow: false,
      splashStrength: 0,
      surfaceY: surfY,
      tideOffset,
      waveNormalX: 0,
      waveNormalZ: 0,
    };
  }

  const enteredNow = !wasInWater && depth > 0.14;
  const swimming = depth > 0.42;

  // Hydrodynamic water drag + steady river current drift + wave-slope surfing push!
  const drag = swimming ? 2.2 : 1.05;
  const damp = Math.exp(-drag * dt);
  const slopePushX = _sampleTmp.nx * (swimming ? 4.8 : 1.8);
  const slopePushZ = _sampleTmp.nz * (swimming ? 4.8 : 1.8);
  const currentScale = swimming ? 2.35 : 0.7;
  player.vx = player.vx * damp + (WATER_CURRENT.x * currentScale + slopePushX) * dt;
  player.vz = player.vz * damp + (WATER_CURRENT.z * currentScale + slopePushZ) * dt;

  // Gently bob and ride the exact live wave surface & rising/falling tide!
  if (swimming) {
    const floatTargetY = Math.max(bedY + 0.15, surfY - 1.08);
    const err = floatTargetY - player.y;
    // Strong spring-damper buoyancy keeps the swimmer riding every crest, trough, and tide shift smoothly
    const springAccel = err * 24.0 - player.vy * 5.6;
    player.vy += springAccel * dt;
    if (jumpHeld) {
      player.vy = Math.max(player.vy, 6.8); // strong upward swim leap to climb onto pier/ramp
    }
    player.vy = Math.max(-5.5, Math.min(8.2, player.vy));
    player.y += player.vy * dt;
    player.grounded = false;
  } else if (depth > 0.12 && player.vy < -2.4) {
    player.vy *= Math.exp(-5.0 * dt);
  }

  // Softly keep floating player inside river channel bounds if carried by current
  const cPad = 0.65;
  if (player.x < RIVER_BOUNDS.minX + cPad && swimming) {
    player.x = RIVER_BOUNDS.minX + cPad;
    if (player.vx < 0) player.vx = 0;
  } else if (player.x > RIVER_BOUNDS.maxX - cPad && swimming) {
    player.x = RIVER_BOUNDS.maxX - cPad;
    if (player.vx > 0) player.vx = 0;
  }
  if (player.z < RIVER_BOUNDS.minZ + cPad && swimming) {
    player.z = RIVER_BOUNDS.minZ + cPad;
    if (player.vz < 0) player.vz = 0;
  } else if (player.z > RIVER_BOUNDS.maxZ - cPad && swimming) {
    player.z = RIVER_BOUNDS.maxZ - cPad;
    if (player.vz > 0) player.vz = 0;
  }

  // Clamp cleanly above sloped riverbed trench
  if (player.y < bedY) {
    player.y = bedY;
    if (player.vy < 0) player.vy = 0;
    player.grounded = true;
  }

  const horizSpeed = Math.hypot(player.vx, player.vz);
  const splashedNow = enteredNow || (swimming && jumpHeld);
  const splashStrength = enteredNow
    ? Math.max(0.85, Math.min(2.0, Math.abs(player.vy) * 0.24 + horizSpeed * 0.08))
    : swimming && jumpHeld
    ? 0.95
    : 0;

  return {
    inWater: depth > 0.08,
    swimming,
    depth,
    enteredNow,
    splashedNow,
    splashStrength,
    surfaceY: surfY,
    tideOffset,
    waveNormalX: _sampleTmp.nx,
    waveNormalZ: _sampleTmp.nz,
  };
}

/** Maximum shallow water depth a car can still ford with engine running (meters). */
export const CAR_SHALLOW_WATER_DEPTH = 0.56;
/** Depth at which water floods the engine bay/intake, stalling and sinking the car (meters). */
export const CAR_FLOOD_DEPTH = 0.90;

export interface CarWaterStepResult {
  inWater: boolean;
  shallow: boolean;
  deep: boolean;
  floodedNow: boolean;
  ejectPlayer: boolean;
  waterDepth: number;
  surfaceY: number;
  bedY: number;
  splashStrength: number;
}

/**
 * Hydrodynamic water response for land vehicles (civilian & police cars).
 * - Dry above water (e.g. driving on the elevated timber pier).
 * - Shallow water (ramp lip / ankle-to-hub deep): drivable with light drag & splashes.
 * - Deep water (>= CAR_FLOOD_DEPTH): engine floods & stalls, car loses propulsion,
 *   drifts briefly with current, pitches nose-heavy & tilts realistically, and sinks
 *   all the way down onto the sloped riverbed!
 */
export function stepCarWaterPhysics(
  car: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    speed: number;
    grounded: boolean;
    pitchAngle?: number;
    rollAngle?: number;
    pitchRate?: number;
    rollRate?: number;
    airPitch?: number;
    floodLevel?: number;
    flooded?: boolean;
    bodyHalfH?: number;
    onRoof?: boolean;
  },
  timeSec: number,
  dt: number,
  ripples?: readonly WaterRipple[]
): CarWaterStepResult {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const bedY = getRiverBedY(car.x, car.z);
  const tide = getRiverTideOffset(timeSec);

  if (!isPointInWater(car.x, car.z, 0.35)) {
    return {
      inWater: false,
      shallow: false,
      deep: false,
      floodedNow: false,
      ejectPlayer: false,
      waterDepth: 0,
      surfaceY: RIVER_BOUNDS.surfaceY + tide,
      bedY: 0,
      splashStrength: 0,
    };
  }

  sampleWaterSurface(car.x, car.z, timeSec, _sampleTmp, ripples);
  const surfY = _sampleTmp.y;
  const submergence = surfY - car.y;

  // Elevated dry structures (timber pier topY=1.45, upper launch ramp) keep wheels dry
  if (submergence <= 0.08) {
    return {
      inWater: false,
      shallow: false,
      deep: false,
      floodedNow: false,
      ejectPlayer: false,
      waterDepth: 0,
      surfaceY: surfY,
      bedY,
      splashStrength: 0,
    };
  }

  const prevFlooded = Boolean(car.flooded);
  let floodLevel = car.floodLevel ?? 0;
  const deep = submergence >= CAR_FLOOD_DEPTH;
  const shallow = !deep && submergence > 0.12;
  const speed = Math.hypot(car.vx, car.vz);

  if (deep || prevFlooded) {
    // Water pours rapidly into engine bay & cabin once deep enough to swamp the intake
    const fillRate = deep ? 0.42 + Math.min(0.65, (submergence - CAR_FLOOD_DEPTH) * 0.45) : 0.25;
    floodLevel = Math.min(1, floodLevel + fillRate * safeDt);
    car.floodLevel = floodLevel;
    if (submergence >= CAR_FLOOD_DEPTH + 0.14 || floodLevel >= 0.28) {
      car.flooded = true;
    }
  } else if (shallow) {
    // Mild intake moisture if splashing slowly in shallow ramp water (dries/stays below stall)
    floodLevel = Math.max(0, Math.min(0.18, floodLevel + (submergence - 0.35) * 0.08 * safeDt));
    car.floodLevel = floodLevel;
  }

  const floodedNow = !prevFlooded && Boolean(car.flooded);
  const fwdX = -Math.sin(car.yaw);
  const fwdZ = -Math.cos(car.yaw);

  // Hydrodynamic water drag slows cars realistically in shallows and stops flooded wrecks fast
  const dragRate = car.flooded ? 2.1 : shallow ? 0.75 + submergence * 0.9 : 1.45;
  const damp = Math.exp(-dragRate * safeDt);
  car.vx *= damp;
  car.vz *= damp;

  // River current pushes submerged/sinking cars slowly downstream (North -Z)
  if (submergence > 0.35 && car.y > bedY + 0.14) {
    const curFactor = car.flooded ? 0.55 * (1 - floodLevel * 0.5) : 0.18;
    car.vx += WATER_CURRENT.x * curFactor * safeDt;
    car.vz += WATER_CURRENT.z * curFactor * safeDt;
  }

  car.speed = car.vx * fwdX + car.vz * fwdZ;

  // Realistic sinking dynamics once flooded or deep in river (never magically floats forever!)
  if (car.flooded || deep) {
    // Trapped air pocket slows the plunge briefly, then water fills cabin & drops car onto seabed
    const airFactor = Math.max(0, 1 - floodLevel * 1.15);
    const sinkAccel = -WATER_GRAVITY * (0.28 + (1 - airFactor) * 0.45);
    const verticalWaterDrag = Math.exp(-(car.flooded ? 3.2 : 2.1) * safeDt);

    if (car.y > bedY + 0.06) {
      car.grounded = false;
      car.vy = (car.vy + sinkAccel * safeDt) * verticalWaterDrag;
      // Terminal gentle sinking velocity through dense water
      car.vy = Math.max(-3.6, Math.min(1.5, car.vy));
      car.y += car.vy * safeDt;

      // Engine-heavy nose dip (+pitch = front down? Match car convention: front -Z higher => +pitch, so nose-down is negative)
      const seedSide = Math.sin(car.x * 1.7 + car.z * 1.3 + car.yaw) >= 0 ? 1 : -1;
      const targetSinkPitch = -0.22 - floodLevel * 0.16;
      const targetSinkRoll = seedSide * (0.12 + floodLevel * 0.24);
      const curPitch = car.pitchAngle ?? car.airPitch ?? 0;
      const curRoll = car.rollAngle ?? 0;
      const tiltBlend = 1 - Math.exp(-1.6 * safeDt);
      if (!car.onRoof) {
        car.pitchAngle = curPitch + (targetSinkPitch - curPitch) * tiltBlend;
        car.rollAngle = curRoll + (targetSinkRoll - curRoll) * tiltBlend;
        car.airPitch = car.pitchAngle;
        car.pitchRate = (car.pitchRate ?? 0) * Math.exp(-3.5 * safeDt);
        car.rollRate = (car.rollRate ?? 0) * Math.exp(-3.5 * safeDt);
      }
    }

    if (car.y <= bedY + 0.06) {
      car.y = bedY;
      if (car.vy < 0) car.vy = 0;
      car.grounded = true;
      // Extra mud/silt friction once resting on the riverbed
      car.vx *= Math.exp(-4.5 * safeDt);
      car.vz *= Math.exp(-4.5 * safeDt);
      car.speed = car.vx * fwdX + car.vz * fwdZ;
    }

    // Clamp softly inside deep river walls so sunken wrecks never clip out under concrete
    const wallPad = 1.65;
    if (car.x < RIVER_BOUNDS.minX + wallPad) {
      car.x = RIVER_BOUNDS.minX + wallPad;
      if (car.vx < 0) car.vx = 0;
    } else if (car.x > RIVER_BOUNDS.maxX - wallPad) {
      car.x = RIVER_BOUNDS.maxX - wallPad;
      if (car.vx > 0) car.vx = 0;
    }
    if (car.z < RIVER_BOUNDS.minZ + wallPad) {
      car.z = RIVER_BOUNDS.minZ + wallPad;
      if (car.vz < 0) car.vz = 0;
    } else if (car.z > RIVER_BOUNDS.maxZ - wallPad) {
      car.z = RIVER_BOUNDS.maxZ - wallPad;
      if (car.vz > 0) car.vz = 0;
    }
  }

  const splashStrength =
    floodedNow
      ? 1.85
      : speed > 1.2
      ? Math.min(1.6, 0.35 + speed * 0.11 + Math.min(0.5, submergence * 0.35))
      : deep && Math.abs(car.vy) > 0.6
      ? Math.min(1.4, Math.abs(car.vy) * 0.45)
      : 0;

  return {
    inWater: true,
    shallow,
    deep,
    floodedNow,
    ejectPlayer: Boolean(car.flooded) || submergence >= CAR_FLOOD_DEPTH + 0.16,
    waterDepth: submergence,
    surfaceY: surfY,
    bedY,
    splashStrength,
  };
}

export interface BuoyCollisionResult {
  collided: boolean;
  impactSpeed: number;
  hitX: number;
  hitZ: number;
}

/**
 * Resolves solid, pushable horizontal collision between any actor (swimming/walking player
 * or car) and a floating buoy/crate/barrel. Pushing knocks the buoy across the waves with
 * realistic pitch/roll tilt torque and a slight downward bob dip so nothing clips straight through.
 */
export function resolveActorVsBuoy(
  actor: { x: number; y: number; z: number; vx: number; vz: number },
  actorRadius: number,
  actorHalfHeight: number,
  buoy: BuoyantBodyState,
  buoyHalfHeight: number,
  pushStrength: number,
  actorPushback: number
): BuoyCollisionResult {
  const dy = actor.y + actorHalfHeight - buoy.y;
  if (Math.abs(dy) > actorHalfHeight + buoyHalfHeight + 0.45) {
    return { collided: false, impactSpeed: 0, hitX: buoy.x, hitZ: buoy.z };
  }

  const dx = buoy.x - actor.x;
  const dz = buoy.z - actor.z;
  const minDist = actorRadius + buoy.boundRadius;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minDist * minDist) {
    return { collided: false, impactSpeed: 0, hitX: buoy.x, hitZ: buoy.z };
  }

  const dist = Math.sqrt(d2);
  const nx = dist > 0.001 ? dx / dist : 1;
  const nz = dist > 0.001 ? dz / dist : 0;
  const overlap = minDist - dist;

  // Separate horizontally (buoy moves more freely in water than a heavy car/player)
  const totalShare = 1 + Math.max(0, actorPushback);
  const buoySep = overlap * (1 / totalShare);
  const actorSep = overlap * (actorPushback / totalShare);
  buoy.x += nx * buoySep;
  buoy.z += nz * buoySep;
  if (actorPushback > 0) {
    actor.x -= nx * actorSep;
    actor.z -= nz * actorSep;
  }

  // Relative approaching speed along contact normal
  const relVx = actor.vx - buoy.vx;
  const relVz = actor.vz - buoy.vz;
  const approach = relVx * nx + relVz * nz;
  const impulse = Math.max(approach, 0.85) * pushStrength + overlap * 2.2;

  buoy.vx += nx * impulse;
  buoy.vz += nz * impulse;

  // Cap wild impulses so anchored harbor buoys bounce crisply without exploding off-screen
  const maxSpd = 12.5;
  const bSpd = Math.hypot(buoy.vx, buoy.vz);
  if (bSpd > maxSpd) {
    buoy.vx = (buoy.vx / bSpd) * maxSpd;
    buoy.vz = (buoy.vz / bSpd) * maxSpd;
  }

  // Dramatic tilt away from impact + subtle bob plunge
  const cosY = Math.cos(buoy.yaw);
  const sinY = Math.sin(buoy.yaw);
  const localNx = nx * cosY - nz * sinY;
  const localNz = nx * sinY + nz * cosY;
  const tiltKick = Math.min(3.8, 0.9 + impulse * 0.48);
  buoy.angVelX += -localNz * tiltKick;
  buoy.angVelZ += localNx * tiltKick;
  buoy.vy -= Math.min(2.2, 0.4 + impulse * 0.16);

  if (actorPushback > 0 && approach > 0) {
    actor.vx -= nx * approach * actorPushback * 0.45;
    actor.vz -= nz * approach * actorPushback * 0.45;
  }

  return {
    collided: true,
    impactSpeed: Math.max(approach, impulse * 0.4),
    hitX: actor.x + nx * actorRadius,
    hitZ: actor.z + nz * actorRadius,
  };
}

/** Light elastic separation between two neighboring floating buoys/props. */
export function resolveBuoyPair(a: BuoyantBodyState, b: BuoyantBodyState): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const minDist = a.boundRadius + b.boundRadius;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minDist * minDist || d2 < 0.00001) return false;

  const dist = Math.sqrt(d2);
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = (minDist - dist) * 0.5;
  a.x -= nx * overlap;
  a.z -= nz * overlap;
  b.x += nx * overlap;
  b.z += nz * overlap;

  const relVn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  if (relVn < 0) {
    const j = -relVn * 0.65;
    a.vx -= nx * j;
    a.vz -= nz * j;
    b.vx += nx * j;
    b.vz += nz * j;
  }
  return true;
}

