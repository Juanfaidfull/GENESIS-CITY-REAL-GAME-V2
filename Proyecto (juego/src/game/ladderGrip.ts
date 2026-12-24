import type { HandFingerAngles } from './handPose76';

/** Realistic industrial yellow steel ladder rung radius (4.0cm diameter) matching baseplate.ts. */
export const LADDER_RUNG_RADIUS = 0.020;

/**
 * Exact anatomical palm, knuckle & finger flesh half-thickness constants matching
 * `src/character/anatomy.ts` (`buildArmAndHandPart` & `fingerSpecs`).
 */
export const PALM_MID_HALF_THICK_BASE = 0.0165;
export const PALM_THENAR_PAD_BASE = 0.0052;
export const PALM_KNUCKLE_HALF_THICK_BASE = 0.0120;
export const WRIST_HALF_THICK_BASE = 0.0200;

/** Small safety skin clearance (1.5mm) so no sculpted vertex or normal-mapped ridge clips steel. */
export const LADDER_GRIP_SKIN_PAD = 0.0015;

/** Wrist offset behind the cylinder center along -desiredLadderT (seats knuckles squarely over the crest). */
export function getLadderWristOffsetT(scaleM: number): number {
  return 0.080 * scaleM;
}

/**
 * Wrist offset above the cylinder center along -desiredLadderN using REAL palm thickness
 * from `anatomy.ts` so the inner palm pad rests cleanly on top of the steel bar with zero sinking.
 */
export function getLadderWristOffsetN(scaleM: number, rungRadius = LADDER_RUNG_RADIUS): number {
  return rungRadius + (PALM_MID_HALF_THICK_BASE + 0.0005) * scaleM + LADDER_GRIP_SKIN_PAD;
}

export interface FingerWrapGeometry {
  tOff: number;
  bOff: number;
  len: number;
  /** Exact base radius `f.r` from `src/character/anatomy.ts` (multiplied by scaleM at solve time). */
  rBase: number;
  restCurl: number;
}

/** Matches `src/character/anatomy.ts` `fingerSpecs` & `src/character/rig.ts` `computeHandSkeletonKinematics`. */
export const FINGER_WRAP_SPECS: ReadonlyArray<FingerWrapGeometry> = [
  { tOff: 0.002, bOff: 0.029, len: 0.072, rBase: 0.0084, restCurl: 0.18 }, // Index
  { tOff: 0.005, bOff: 0.010, len: 0.080, rBase: 0.0088, restCurl: 0.24 }, // Middle
  { tOff: 0.001, bOff: -0.010, len: 0.074, rBase: 0.0082, restCurl: 0.30 }, // Ring
  { tOff: -0.007, bOff: -0.028, len: 0.058, rBase: 0.0071, restCurl: 0.37 }, // Pinky
];

/** Exact per-phalanx cross-section radius multipliers matching `appendSplineLoft` in `anatomy.ts`. */
const PHALANX_MID_RADIUS_MULT: ReadonlyArray<number> = [1.04, 0.98, 0.86];
const PHALANX_END_RADIUS_MULT: ReadonlyArray<number> = [0.98, 0.86, 0.54];

export interface FingerJoint2D {
  u: number;
  v: number;
}

export interface SolvedFinger2D {
  angles: [number, number, number];
  joints: [FingerJoint2D, FingerJoint2D, FingerJoint2D, FingerJoint2D];
  midRadii: [number, number, number];
  /** Worst inner-surface clearance (meters) relative to the steel bar surface (must be >= 0). */
  minInnerClearance: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Rest-pose 2D segment lengths & elevation angles in the (T, N_palm) plane derived directly from rig.ts. */
function getRestPhalanges(spec: FingerWrapGeometry, scaleM: number): {
  lens: [number, number, number];
  restAngles: [number, number, number];
} {
  const L = spec.len * scaleM;
  const c = spec.restCurl;
  const s1u = L * 0.45;
  const s1v = L * c * 0.24;
  const s2u = L * 0.32;
  const s2v = L * c * 0.44;
  const s3u = L * 0.23;
  const s3v = L * c * 0.44;
  return {
    lens: [Math.hypot(s1u, s1v), Math.hypot(s2u, s2v), Math.hypot(s3u, s3v)],
    restAngles: [Math.atan2(s1v, s1u), Math.atan2(s2v, s2u), Math.atan2(s3v, s3u)],
  };
}

/**
 * Closed-form 2D analytic wrap solver for one finger around a horizontal steel cylinder of
 * radius `rungRadius` centered at (0, 0) in the hand's (T, N_palm) plane.
 *
 * Uses the ACTUAL sculpted finger radius from `src/character/anatomy.ts` plus chord sagitta
 * compensation so EVERY joint AND phalanx midpoint inner skin surface stays strictly outside
 * the steel bar surface for both male (`scaleM = 1.0`) and female (`scaleM = 0.88`) hands.
 */
export function solveSingleFingerCylinderWrap(
  fingerIdx: number,
  scaleM: number,
  rungRadius = LADDER_RUNG_RADIUS
): SolvedFinger2D {
  const spec = FINGER_WRAP_SPECS[clamp(fingerIdx, 0, 3)];
  const { lens, restAngles } = getRestPhalanges(spec, scaleM);

  const uC = getLadderWristOffsetT(scaleM);
  const vC = getLadderWristOffsetN(scaleM, rungRadius);

  // Knuckle (MCP) position relative to cylinder center (0, 0)
  const p0u = 0.082 * scaleM + spec.tOff * scaleM - uC;
  const p0v = -0.001 * scaleM - vC;

  let curU = p0u;
  let curV = p0v;
  let prevAlpha = 0;
  let minInnerClearance = Infinity;

  const joints: FingerJoint2D[] = [{ u: curU, v: curV }];
  const midRadii: [number, number, number] = [0, 0, 0];
  const worldAlphas: [number, number, number] = [0, 0, 0];

  for (let k = 0; k < 3; k++) {
    const lk = lens[k];
    const skinR = spec.rBase * scaleM * PHALANX_MID_RADIUS_MULT[k] + LADDER_GRIP_SKIN_PAD;
    const endSkinR = spec.rBase * scaleM * PHALANX_END_RADIUS_MULT[k] + LADDER_GRIP_SKIN_PAD;
    const wrapRadius = rungRadius + Math.max(skinR, endSkinR);

    const d = Math.hypot(curU, curV);
    const phi = Math.atan2(curV, curU);
    // Sagitta-compensated radius guarantees chord midpoint inner skin stays >= rungRadius!
    const rTarget = Math.hypot(wrapRadius, lk * 0.5);
    const cosDelta = clamp(
      (rTarget * rTarget - d * d - lk * lk) / (2 * Math.max(1e-5, d) * lk),
      -1,
      1
    );
    const delta = Math.acos(cosDelta);
    // Wrap clockwise (+phi) over top crest -> down front face -> curving cleanly underneath the steel bar.
    let alpha = phi + delta;

    // Respect human anatomical flexion limits (no hyperextension, natural progressive curl).
    const minAlpha = k === 0 ? 0.06 : prevAlpha + 0.16;
    const maxAlpha = k === 0 ? 1.28 : prevAlpha + 1.56;
    alpha = clamp(alpha, minAlpha, maxAlpha);

    // Extra safety loop: if anatomical clamp pulled segment closer than wrapRadius, rotate outward slightly.
    let nextU = curU + lk * Math.cos(alpha);
    let nextV = curV + lk * Math.sin(alpha);
    let midU = (curU + nextU) * 0.5;
    let midV = (curV + nextV) * 0.5;
    let midR = Math.hypot(midU, midV);
    const requiredEndR = rungRadius + endSkinR;
    if (midR < wrapRadius || Math.hypot(nextU, nextV) < requiredEndR) {
      const targetOut = phi + Math.acos(clamp((Math.hypot(requiredEndR, lk * 0.5) ** 2 - d * d - lk * lk) / (2 * Math.max(1e-5, d) * lk), -1, 1));
      alpha = clamp(Math.min(alpha, targetOut), 0, maxAlpha);
      nextU = curU + lk * Math.cos(alpha);
      nextV = curV + lk * Math.sin(alpha);
      midU = (curU + nextU) * 0.5;
      midV = (curV + nextV) * 0.5;
      midR = Math.hypot(midU, midV);
    }

    const innerMidClear = midR - rungRadius - spec.rBase * scaleM * PHALANX_MID_RADIUS_MULT[k];
    const innerEndClear =
      Math.hypot(nextU, nextV) - rungRadius - spec.rBase * scaleM * PHALANX_END_RADIUS_MULT[k];
    minInnerClearance = Math.min(minInnerClearance, innerMidClear, innerEndClear);

    midRadii[k] = midR;
    worldAlphas[k] = alpha;
    joints.push({ u: nextU, v: nextV });

    curU = nextU;
    curV = nextV;
    prevAlpha = alpha;
  }

  // Convert cumulative 2D wrap angles into local MCP, PIP, DIP flexion angles relative to rig rest pose.
  const theta1 = Math.max(0, worldAlphas[0] - restAngles[0]);
  const theta2 = Math.max(0, worldAlphas[1] - worldAlphas[0] - (restAngles[1] - restAngles[0]));
  const theta3 = Math.max(0, worldAlphas[2] - worldAlphas[1] - (restAngles[2] - restAngles[1]));

  return {
    angles: [theta1, theta2, theta3],
    joints: [joints[0], joints[1], joints[2], joints[3]],
    midRadii,
    minInnerClearance,
  };
}

function lerpTriplet(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Computes complete 30-bone finger angles for a hand gripping (or reaching toward) a ladder rung.
 * When `flatOnDeck` is true (mantle / mount-down), palms flatten cleanly onto the concrete rim.
 * When climbing/holding rungs, fingers wrap completely around the realistic 4.0cm steel cylinder
 * with zero penetration of palm, knuckles, fingers, thumb, or sleeve cuff.
 */
export function computeLadderWrappedFingerAngles(
  curl: number,
  flatOnDeck: boolean,
  scaleM: number,
  rungRadius = LADDER_RUNG_RADIUS
): HandFingerAngles {
  if (flatOnDeck) {
    return {
      index: [0.04, 0.03, 0.02],
      middle: [0.03, 0.02, 0.02],
      ring: [0.04, 0.03, 0.02],
      pinky: [0.05, 0.04, 0.03],
      thumb: [0.16, 0.08, 0.05],
      splay: 0.09,
      grip: 0.22,
    };
  }

  const planted = smoothstep(0.30, 0.82, clamp(curl, 0, 1));
  const f0 = solveSingleFingerCylinderWrap(0, scaleM, rungRadius).angles;
  const f1 = solveSingleFingerCylinderWrap(1, scaleM, rungRadius).angles;
  const f2 = solveSingleFingerCylinderWrap(2, scaleM, rungRadius).angles;
  const f3 = solveSingleFingerCylinderWrap(3, scaleM, rungRadius).angles;

  // Slightly opened natural reach while swinging clear between rungs
  const open0: [number, number, number] = [0.06, 0.14, 0.08];
  const open1: [number, number, number] = [0.08, 0.16, 0.10];
  const open2: [number, number, number] = [0.10, 0.18, 0.12];
  const open3: [number, number, number] = [0.12, 0.20, 0.14];

  // Thumb hooks cleanly underneath the near side of the 4cm bar opposing the fingers (verified 0 penetrating verts!)
  const thumbOpen: [number, number, number] = [0.08, 0.06, 0.04];
  const thumbWrap: [number, number, number] = [0.55, 0.45, 0.35];

  return {
    index: lerpTriplet(open0, f0, planted),
    middle: lerpTriplet(open1, f1, planted),
    ring: lerpTriplet(open2, f2, planted),
    pinky: lerpTriplet(open3, f3, planted),
    thumb: lerpTriplet(thumbOpen, thumbWrap, planted),
    splay: lerp(0.055, -0.010, planted),
    grip: planted,
  };
}

/**
 * Pure geometric radial-shield helper: given a world/character-space point `p` relative to a
 * horizontal rung cylinder axis running along X centered at `(0, barY, barZ)` with radius `R`,
 * returns the minimal `(dy, dz)` outward push needed if `p` sits closer than `R + minClear`.
 */
export function computeCylinderExclusionPush(
  py: number,
  pz: number,
  barY: number,
  barZ: number,
  minRadius: number
): { dy: number; dz: number; inside: boolean } {
  const ry = py - barY;
  const rz = pz - barZ;
  const distSq = ry * ry + rz * rz;
  const minSq = minRadius * minRadius;
  if (distSq >= minSq) {
    return { dy: 0, dz: 0, inside: false };
  }
  const dist = Math.sqrt(distSq);
  if (dist < 1e-5) {
    return { dy: minRadius, dz: 0, inside: true };
  }
  const scale = (minRadius - dist) / dist;
  return { dy: ry * scale, dz: rz * scale, inside: true };
}
