import { InputSnapshot, PlayerState } from './types';
import { LADDER_RUNG_RADIUS } from './ladderGrip';

export interface LadderDef {
  id: string;
  /** World X center of the ladder mounted flush on a tower wall. */
  x: number;
  /** World Z plane of the ladder rungs/face. */
  z: number;
  /** Bottom foot height of the ladder. */
  minY: number;
  /** Top height where stepping off lands on the platform floor. */
  maxY: number;
  /** Outward unit normal pointing AWAY from the wall toward the climber. */
  faceNormalX: number;
  faceNormalZ: number;
  /** Half width of the climbable rail span. */
  halfWidth: number;
  /** Landing spot on the top floor platform when finishing the climb up. */
  exitX: number;
  exitY: number;
  exitZ: number;
}

export interface LadderStepResult {
  startedMantle: boolean;
  finishedMountDown: boolean;
  exitedTop: boolean;
  exitedBottom: boolean;
  jumpedOff: boolean;
  rungTick: boolean;
  tickKind?: 'rung' | 'ledge' | 'foot';
}

export interface LadderHandWorldTarget {
  /** Exact world-space target point where the PALM sits on the rung/deck */
  x: number;
  y: number;
  z: number;
  /** 0..1 finger wrap curl (0.28 open reaching, 0.96 tightly wrapped around steel rung) */
  curl: number;
  /** True while this hand is planted/locked on a steel rung or platform ledge */
  planted: boolean;
  /** True when palm should lie flat on horizontal concrete deck instead of curling over cylinder rung */
  flatOnDeck?: boolean;
  /** Wrist pitch bias (radians) kept for legacy fallback */
  wristPitch: number;
  /** Wrist roll bias (radians) */
  wristRoll: number;
}

export interface LadderLegPose {
  hipX: number;
  kneeX: number;
  ankleX: number;
  toeX: number;
  planted: boolean;
}

export interface LadderFootWorldTarget {
  /** Exact world-space target point for the ANKLE so the boot sole sits directly ON TOP of the yellow rung */
  x: number;
  y: number;
  z: number;
  /** World-space Y height of the rung bar top surface */
  rungTopY: number;
  /** True while this foot is planted squarely on a yellow steel rung */
  planted: boolean;
  /** Desired foot pitch in character space (radians; negative tilts toes slightly up) */
  footPitch: number;
  /** Desired toe flexion in character space (radians) */
  toePitch: number;
}

export interface LadderBodySway {
  /** Lateral pelvis shift (meters, +right) */
  hipX: number;
  /** Vertical pull heave offset (meters) */
  hipY: number;
  /** Pelvis yaw twist (radians) */
  hipYaw: number;
  /** Pelvis side tilt / hip drop (radians) */
  hipRoll: number;
  /** Torso forward lean (radians) */
  chestPitch: number;
  /** Counter-rotating torso yaw (radians) */
  chestYaw: number;
  /** Shoulder shrug heave (radians) */
  chestRoll: number;
}

/** Physical spacing between horizontal rungs in baseplate.ts (meters). */
export const LADDER_RUNG_SPACING = 0.34;
/** One full left+right climb cycle advances 2 rungs (0.68m). */
export const LADDER_RUNG_CYCLE_M = LADDER_RUNG_SPACING * 2;
/** Deliberate, weighty climbing speed (m/s) — matched symmetrically with downward climb. */
export const LADDER_CLIMB_SPEED = 1.05;
/** Faster sprint-climb speed when holding Shift (m/s) — matched symmetrically with downward climb. */
export const LADDER_FAST_SPEED = 1.55;
/** Deliberately slower, controlled descending speed (m/s). */
export const LADDER_DESCEND_SPEED = 1.05;
/** Slightly faster sprint-descend speed when holding Shift (m/s). */
export const LADDER_FAST_DESCEND_SPEED = 1.55;
/** Maximum lateral head-turn yaw (radians) left/right from the ladder facing direction while climbing. */
export const LADDER_MAX_LOOK_YAW_OFFSET = 0.65;
export const LADDER_MIN_LOOK_PITCH = -1.16;
export const LADDER_MAX_LOOK_PITCH = 1.28;
/** Distance climber stands off the rung plane so both hands AND boots reach the yellow bars naturally without clipping chest/knees. */
export const LADDER_STANDOFF_M = 0.36;
/** Duration (seconds) of the top ledge grab & wall-climb mantle onto the platform floor. */
export const LADDER_MANTLE_DURATION = 0.84;
/** Duration (seconds) of turning around at the top rim and lowering down onto the ladder. */
export const LADDER_MOUNT_DOWN_DURATION = 0.78;
/** Vertical height below topDeckY where climber grabs the top rim and begins mantling. */
export const LADDER_MANTLE_START_OFFSET = 0.54;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function findClimbableLadder(
  playerX: number,
  playerY: number,
  playerZ: number,
  ladders: ReadonlyArray<LadderDef>
): { ladder: LadderDef; atTop: boolean } | null {
  for (const ladder of ladders) {
    const nx = ladder.faceNormalX;
    const nz = ladder.faceNormalZ;
    const dx = playerX - ladder.x;
    const dz = playerZ - ladder.z;
    const outDist = dx * nx + dz * nz;
    const latDist = Math.abs(dx * -nz + dz * nx);

    if (latDist > ladder.halfWidth + 0.9) continue;

    // Standing on top platform edge near the ladder opening to climb down
    const nearTop =
      Math.abs(playerY - ladder.maxY) <= 0.85 &&
      outDist >= -1.85 &&
      outDist <= 0.72;
    if (nearTop) {
      return { ladder, atTop: true };
    }

    // Standing at bottom / climbing along front face
    const onFront =
      outDist >= -0.15 &&
      outDist <= 1.38 &&
      playerY >= ladder.minY - 0.5 &&
      playerY <= ladder.maxY - 0.45 &&
      latDist <= ladder.halfWidth + 0.68;
    if (onFront) {
      return { ladder, atTop: false };
    }
  }
  return null;
}

export function getLadderFacingYaw(ladder: LadderDef): number {
  // Forward vector in engine is (-sin(yaw), -cos(yaw)); climber faces INTO wall (-normal)
  return Math.atan2(ladder.faceNormalX, ladder.faceNormalZ);
}

function normalizeAngle(rad: number): number {
  let a = ((rad + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Constrains first-person camera look angles while attached to a ladder so the player can
 * look up, down, and slightly left/right without spinning backward through the tower wall or body.
 */
export function clampLadderCameraAngles(player: PlayerState, ladder: LadderDef): void {
  player.pitch = clamp(player.pitch, LADDER_MIN_LOOK_PITCH, LADDER_MAX_LOOK_PITCH);
  if (player.ladderMountingDown || player.ladderMantling) {
    return;
  }
  const facingYaw = getLadderFacingYaw(ladder);
  const diff = normalizeAngle(player.yaw - facingYaw);
  player.yaw = facingYaw + clamp(diff, -LADDER_MAX_LOOK_YAW_OFFSET, LADDER_MAX_LOOK_YAW_OFFSET);
}

export function shouldHideWeaponOnLadder(onLadder: boolean): boolean {
  return onLadder;
}

export function attachPlayerToLadder(player: PlayerState, ladder: LadderDef, atTop: boolean): void {
  player.onLadder = true;
  player.ladderId = ladder.id;
  player.ladderMantling = false;
  player.ladderMantleTimer = 0;
  player.isClimbing = false;
  player.grounded = false;
  player.vx = 0;
  player.vy = 0;
  player.vz = 0;

  if (atTop) {
    // Start smooth turn-around & climb-over-the-rim transition from player's current spot!
    player.ladderMountingDown = true;
    player.ladderMountDownTimer = 0;
    player.climbStartX = player.x;
    player.climbStartY = player.y;
    player.climbStartZ = player.z;
    player.climbEdgeX = player.yaw; // reuse climbEdgeX briefly to hold starting yaw cleanly
    player.climbEndX = ladder.x + ladder.faceNormalX * LADDER_STANDOFF_M;
    player.climbEndY = Math.max(ladder.minY, ladder.maxY - LADDER_MANTLE_START_OFFSET - 0.24);
    player.climbEndZ = ladder.z + ladder.faceNormalZ * LADDER_STANDOFF_M;
    player.ladderPhase = player.climbEndY / LADDER_RUNG_CYCLE_M;
    player.ladderSpeed = 0;
    return;
  }

  player.ladderMountingDown = false;
  player.ladderMountDownTimer = 0;
  player.x = ladder.x + ladder.faceNormalX * LADDER_STANDOFF_M;
  player.z = ladder.z + ladder.faceNormalZ * LADDER_STANDOFF_M;
  player.y = Math.max(ladder.minY, Math.min(ladder.maxY - LADDER_MANTLE_START_OFFSET - 0.08, player.y));
  player.ladderPhase = player.y / LADDER_RUNG_CYCLE_M;
  player.ladderSpeed = 0;
  player.yaw = getLadderFacingYaw(ladder);
  clampLadderCameraAngles(player, ladder);
}

export function stepLadderClimb(
  player: PlayerState,
  ladder: LadderDef,
  input: InputSnapshot,
  dt: number
): LadderStepResult {
  const safeDt = Math.max(0.001, Math.min(0.08, dt));
  const res: LadderStepResult = {
    startedMantle: false,
    finishedMountDown: false,
    exitedTop: false,
    exitedBottom: false,
    jumpedOff: false,
    rungTick: false,
  };

  player.vx = 0;
  player.vy = 0;
  player.vz = 0;
  player.grounded = false;

  // --- Smooth Top-Down Mount Animation (turn around, kneel palms flat on rim, lower onto ladder) ---
  if (player.ladderMountingDown) {
    const prevT = (player.ladderMountDownTimer ?? 0) / LADDER_MOUNT_DOWN_DURATION;
    const nextTimer = (player.ladderMountDownTimer ?? 0) + safeDt;
    player.ladderMountDownTimer = nextTimer;
    const t = clamp(nextTimer / LADDER_MOUNT_DOWN_DURATION, 0, 1);

    const sx = player.climbStartX;
    const sy = player.climbStartY;
    const sz = player.climbStartZ;
    const startYaw = player.climbEdgeX ?? player.yaw;
    const targetYaw = getLadderFacingYaw(ladder);
    const rimX = ladder.x - ladder.faceNormalX * 0.14;
    const rimZ = ladder.z - ladder.faceNormalZ * 0.14;
    const ex = ladder.x + ladder.faceNormalX * LADDER_STANDOFF_M;
    const ey = Math.max(ladder.minY, ladder.maxY - LADDER_MANTLE_START_OFFSET - 0.24);
    const ez = ladder.z + ladder.faceNormalZ * LADDER_STANDOFF_M;

    if (t < 0.34) {
      // Phase 1: Turn around to face the ladder & kneel hands down onto the top deck edge
      const k = smoothstep(0, 0.34, t);
      player.x = lerp(sx, rimX, k);
      player.z = lerp(sz, rimZ, k);
      player.y = lerp(sy, ladder.maxY - 0.08, k);
      player.yaw = lerpAngle(startYaw, targetYaw, k);
    } else if (t < 0.78) {
      // Phase 2: Palms grip flat on top edge while body swings over rim down to top rungs
      const k = smoothstep(0.34, 0.78, t);
      player.x = lerp(rimX, ex, k);
      player.z = lerp(rimZ, ez, k);
      player.y = lerp(ladder.maxY - 0.08, ey, k);
      player.yaw = targetYaw;
    } else {
      // Phase 3: Hands transition cleanly from deck edge onto the top yellow rusted rungs
      const k = smoothstep(0.78, 1.0, t);
      player.x = ex;
      player.z = ez;
      player.y = ey;
      player.yaw = targetYaw;
      player.ladderPhase = player.y / LADDER_RUNG_CYCLE_M;
      void k;
    }

    if (prevT < 0.32 && t >= 0.32) {
      res.rungTick = true;
      res.tickKind = 'ledge';
    }
    if (prevT < 0.85 && t >= 0.85) {
      res.rungTick = true;
      res.tickKind = 'rung';
    }

    if (t >= 1) {
      player.ladderMountingDown = false;
      player.ladderMountDownTimer = 0;
      player.x = ex;
      player.y = ey;
      player.z = ez;
      player.yaw = targetYaw;
      player.ladderPhase = player.y / LADDER_RUNG_CYCLE_M;
      player.ladderSpeed = 0;
      res.finishedMountDown = true;
    }
    return res;
  }

  // --- Active Top Wall-Climb Mantle ---
  if (player.ladderMantling) {
    const prevT = (player.ladderMantleTimer ?? 0) / LADDER_MANTLE_DURATION;
    const nextTimer = (player.ladderMantleTimer ?? 0) + safeDt;
    player.ladderMantleTimer = nextTimer;
    const t = clamp(nextTimer / LADDER_MANTLE_DURATION, 0, 1);

    const sx = player.climbStartX;
    const sy = player.climbStartY;
    const sz = player.climbStartZ;
    const edgeX = player.climbEdgeX ?? ladder.x;
    const edgeZ = player.climbEdgeZ ?? ladder.z - ladder.faceNormalZ * 0.22;

    if (t < 0.28) {
      // Phase 1: Hands catch & press flat on top deck rim; body dips slightly to load legs
      const k = smoothstep(0, 0.28, t);
      player.x = lerp(sx, ladder.x + ladder.faceNormalX * (LADDER_STANDOFF_M - 0.08), k);
      player.z = lerp(sz, ladder.z + ladder.faceNormalZ * (LADDER_STANDOFF_M - 0.08), k);
      player.y = sy - Math.sin(k * Math.PI) * 0.06 + k * 0.14;
    } else if (t < 0.72) {
      // Phase 2: Strong two-hand push-up driving chest high above deck & sliding knees forward over rim
      const k = smoothstep(0.28, 0.72, t);
      const lift = Math.pow(k, 0.88);
      const arc = Math.sin(k * Math.PI) * 0.14;
      player.x = lerp(ladder.x + ladder.faceNormalX * (LADDER_STANDOFF_M - 0.08), edgeX, k * 0.9);
      player.z = lerp(ladder.z + ladder.faceNormalZ * (LADDER_STANDOFF_M - 0.08), edgeZ, k * 0.9);
      player.y = lerp(sy + 0.14, ladder.exitY + 0.08, lift) + arc;
    } else {
      // Phase 3: Step cleanly onto deck floor and stand upright
      const k = smoothstep(0.72, 1.0, t);
      player.x = lerp(edgeX, ladder.exitX, k);
      player.z = lerp(edgeZ, ladder.exitZ, k);
      player.y = lerp(ladder.exitY + 0.08, ladder.exitY, k);
    }

    if (prevT < 0.24 && t >= 0.24) {
      res.rungTick = true;
      res.tickKind = 'ledge';
    }
    if (prevT < 0.68 && t >= 0.68) {
      res.rungTick = true;
      res.tickKind = 'foot';
    }

    player.yaw = getLadderFacingYaw(ladder);

    if (t >= 1) {
      player.onLadder = false;
      player.ladderId = null;
      player.ladderMantling = false;
      player.ladderMantleTimer = 0;
      player.ladderSpeed = 0;
      player.x = ladder.exitX;
      player.y = ladder.exitY;
      player.z = ladder.exitZ;
      player.vy = 0;
      player.grounded = true;
      res.exitedTop = true;
    }
    return res;
  }

  // --- Standard Rung-to-Rung Climbing ---
  const targetX = ladder.x + ladder.faceNormalX * LADDER_STANDOFF_M;
  const targetZ = ladder.z + ladder.faceNormalZ * LADDER_STANDOFF_M;
  const snap = 1 - Math.exp(-16 * safeDt);
  player.x += (targetX - player.x) * snap;
  player.z += (targetZ - player.z) * snap;

  if (input.jumpJustPressed) {
    player.onLadder = false;
    player.ladderId = null;
    player.ladderMantling = false;
    player.ladderMantleTimer = 0;
    player.ladderMountingDown = false;
    player.ladderMountDownTimer = 0;
    player.ladderSpeed = 0;
    player.vx = ladder.faceNormalX * 3.8;
    player.vz = ladder.faceNormalZ * 3.8;
    player.vy = 4.6;
    res.jumpedOff = true;
    return res;
  }

  const move = Math.abs(input.moveY) > 0.12 ? input.moveY : 0;
  const maxSpeed =
    move >= 0
      ? input.sprint
        ? LADDER_FAST_SPEED
        : LADDER_CLIMB_SPEED
      : input.sprint
      ? LADDER_FAST_DESCEND_SPEED
      : LADDER_DESCEND_SPEED;
  const velY = move * maxSpeed;
  player.ladderSpeed = velY;

  const prevHalfCycle = Math.floor((player.ladderPhase ?? 0) * 2);
  if (move !== 0) {
    player.y += velY * safeDt;
  } else {
    // Auto-settle cleanly onto the exact nearest rung so hands & boots stay crisply locked on steel!
    const mantleCap = ladder.maxY - LADDER_MANTLE_START_OFFSET;
    const snapY = clamp(Math.round(player.y / LADDER_RUNG_SPACING) * LADDER_RUNG_SPACING, ladder.minY, mantleCap);
    const diffY = snapY - player.y;
    player.y = Math.abs(diffY) > 0.002 ? player.y + diffY * (1 - Math.exp(-14 * safeDt)) : snapY;
  }
  player.ladderPhase = player.y / LADDER_RUNG_CYCLE_M;
  const nextHalfCycle = Math.floor(player.ladderPhase * 2);
  if (move !== 0 && nextHalfCycle !== prevHalfCycle) {
    res.rungTick = true;
    res.tickKind = Math.abs(nextHalfCycle) % 2 === 0 ? 'rung' : 'foot';
  }

  // Trigger full wall-climb mantle right before reaching the top edge
  const mantleTriggerY = ladder.maxY - LADDER_MANTLE_START_OFFSET;
  if (player.y >= mantleTriggerY && move > 0.1) {
    player.y = mantleTriggerY;
    player.ladderMantling = true;
    player.ladderMantleTimer = 0;
    player.ladderSpeed = 0;
    player.climbStartX = player.x;
    player.climbStartY = player.y;
    player.climbStartZ = player.z;
    player.climbEdgeX = ladder.x - ladder.faceNormalX * 0.22;
    player.climbEdgeY = ladder.maxY;
    player.climbEdgeZ = ladder.z - ladder.faceNormalZ * 0.22;
    player.climbEndX = ladder.exitX;
    player.climbEndY = ladder.exitY;
    player.climbEndZ = ladder.exitZ;
    res.startedMantle = true;
    return res;
  }

  if (player.y > mantleTriggerY) {
    player.y = mantleTriggerY;
  }

  if (player.y <= ladder.minY && move < -0.1) {
    player.onLadder = false;
    player.ladderId = null;
    player.ladderMantling = false;
    player.ladderMantleTimer = 0;
    player.ladderMountingDown = false;
    player.ladderMountDownTimer = 0;
    player.ladderSpeed = 0;
    player.y = ladder.minY;
    player.x = ladder.x + ladder.faceNormalX * (LADDER_STANDOFF_M + 0.25);
    player.z = ladder.z + ladder.faceNormalZ * (LADDER_STANDOFF_M + 0.25);
    player.grounded = true;
    res.exitedBottom = true;
    return res;
  }

  if (player.y < ladder.minY) {
    player.y = ladder.minY;
  }
  clampLadderCameraAngles(player, ladder);
  return res;
}

/**
 * Evaluates a single hand's exact palm-on-top-of-rung world position.
 * For cylinder rungs (`radius = 0.020m`), palm sits at `rungY + LADDER_RUNG_RADIUS`
 * so fingers drape OVER the bar and wrap completely underneath it!
 */
function evalSingleHandWorld(
  side: -1 | 1,
  playerY: number,
  ladder: LadderDef,
  phase: number,
  speed: number,
  mantling: boolean,
  mantleProgress: number,
  mountingDown = false,
  mountDownProgress = 0
): LadderHandWorldTarget {
  const rightX = ladder.faceNormalZ;
  const rightZ = -ladder.faceNormalX;
  const handOffsetLat = side * 0.125;
  const rungBaseX = ladder.x + rightX * handOffsetLat;
  const rungBaseZ = ladder.z + rightZ * handOffsetLat;
  const RUNG_TOP_OFFSET = LADDER_RUNG_RADIUS; // exact top crest of the 0.020m yellow steel cylinder!

  // --- Mount-Down Animation (turn around, palms plant flat on concrete rim, grab top bars) ---
  if (mountingDown) {
    const t = clamp(mountDownProgress, 0, 1);
    const lipX = ladder.x - ladder.faceNormalX * 0.28 + rightX * (side * 0.21);
    const lipZ = ladder.z - ladder.faceNormalZ * 0.28 + rightZ * (side * 0.21);
    const lipY = ladder.maxY + 0.024;
    const topRungNum = Math.floor((ladder.maxY - 0.18 - ladder.minY) / LADDER_RUNG_SPACING);
    const destY = clamp(
      ladder.minY + (topRungNum - (side === -1 ? 1 : 0)) * LADDER_RUNG_SPACING + RUNG_TOP_OFFSET,
      ladder.minY + LADDER_RUNG_SPACING * 2,
      ladder.maxY - 0.08
    );

    if (t < 0.78) {
      // Palms plant & stay firmly FLAT on the top concrete surface as body lowers over the lip
      return {
        x: lipX,
        y: lipY,
        z: lipZ,
        curl: lerp(0.18, 0.42, smoothstep(0.05, 0.34, t)),
        planted: t > 0.26,
        flatOnDeck: true,
        wristPitch: -0.95,
        wristRoll: side * -0.04,
      };
    } else {
      // Hands release the concrete rim one by one and grab cleanly onto the top yellow rusted rungs
      const delay = side === -1 ? 0 : 0.06;
      const k = smoothstep(0.78 + delay, 0.98, t);
      const out = Math.sin(k * Math.PI) * 0.08;
      return {
        x: lerp(lipX, rungBaseX, k) + ladder.faceNormalX * (out + k * 0.018),
        y: lerp(lipY, destY, k),
        z: lerp(lipZ, rungBaseZ, k) + ladder.faceNormalZ * (out + k * 0.018),
        curl: k < 0.5 ? lerp(0.32, 0.22, k * 2) : lerp(0.22, 0.96, (k - 0.5) * 2),
        planted: k > 0.85,
        flatOnDeck: k < 0.35,
        wristPitch: -0.65,
        wristRoll: 0,
      };
    }
  }

  // --- Top Wall-Climb Mantle Hand Targets (palms flat & clearly visible on top concrete deck!) ---
  if (mantling) {
    const t = clamp(mantleProgress, 0, 1);
    const lipX = ladder.x - ladder.faceNormalX * 0.34 + rightX * (side * 0.22);
    const lipZ = ladder.z - ladder.faceNormalZ * 0.34 + rightZ * (side * 0.22);
    const lipY = ladder.maxY + 0.028;

    const topRungY =
      Math.floor((ladder.maxY - 0.14 - ladder.minY) / LADDER_RUNG_SPACING) * LADDER_RUNG_SPACING +
      ladder.minY +
      RUNG_TOP_OFFSET;
    const preX = rungBaseX + ladder.faceNormalX * 0.02;
    const preZ = rungBaseZ + ladder.faceNormalZ * 0.02;

    if (t < 0.26) {
      // Both hands swing cleanly onto the top concrete deck surface
      const delay = side === -1 ? 0 : 0.05;
      const k = smoothstep(delay, 0.26, t);
      const arc = Math.sin(k * Math.PI) * 0.09;
      return {
        x: lerp(preX, lipX, k),
        y: lerp(topRungY, lipY, k) + arc,
        z: lerp(preZ, lipZ, k),
        curl: lerp(0.28, 0.36, k),
        planted: k > 0.85,
        flatOnDeck: k > 0.45,
        wristPitch: -0.95,
        wristRoll: 0,
      };
    } else if (t < 0.74) {
      // Both palms pressed SOLID FLAT against the top concrete floor supporting body weight!
      return {
        x: lipX,
        y: lipY,
        z: lipZ,
        curl: 0.32,
        planted: true,
        flatOnDeck: true,
        wristPitch: -1.12,
        wristRoll: 0,
      };
    } else {
      // Push off smoothly as player stands upright on the top floor
      const k = smoothstep(0.74, 1.0, t);
      return {
        x: lipX + ladder.faceNormalX * (k * 0.26),
        y: lipY + k * 0.28,
        z: lipZ + ladder.faceNormalZ * (k * 0.26),
        curl: lerp(0.32, 0.26, k),
        planted: false,
        flatOnDeck: false,
        wristPitch: -0.35,
        wristRoll: 0,
      };
    }
  }

  // --- Rung-Locked Centered Hand-Over-Hand Climbing ---
  const moving = Math.abs(speed) > 0.1;
  const offset = side === -1 ? 0 : 0.5;
  const shiftedPhase = phase + offset;
  const cycleIdx = Math.floor(shiftedPhase);
  const u = shiftedPhase - cycleIdx; // [0..1) rising with playerY

  // Always keep both hands centered cleanly at chest-to-brow height (one bar lower, one bar higher!)
  const baseRungNum = Math.round((playerY + 1.44 - ladder.minY) / LADDER_RUNG_SPACING);
  const lowerRungNum = cycleIdx * 2 + (side === -1 ? 5 : 4);
  const clampedLowerY = clamp(
    ladder.minY + lowerRungNum * LADDER_RUNG_SPACING,
    ladder.minY + LADDER_RUNG_SPACING * 2,
    ladder.maxY - 0.04
  ) + RUNG_TOP_OFFSET;
  const clampedUpperY = clamp(
    clampedLowerY - RUNG_TOP_OFFSET + LADDER_RUNG_CYCLE_M,
    ladder.minY + LADDER_RUNG_SPACING * 2,
    ladder.maxY + 0.02
  ) + RUNG_TOP_OFFSET;

  // Idle on ladder: lock cleanly to the exact same rungs as active climbing (zero pop on release!)
  if (!moving) {
    const restRungNum = lowerRungNum;
    const restY = clamp(
      ladder.minY + restRungNum * LADDER_RUNG_SPACING,
      ladder.minY + LADDER_RUNG_SPACING * 2,
      ladder.maxY - 0.02
    ) + RUNG_TOP_OFFSET;
    return {
      x: rungBaseX,
      y: restY,
      z: rungBaseZ,
      curl: 0.98,
      planted: true,
      flatOnDeck: false,
      wristPitch: -0.68,
      wristRoll: 0,
    };
  }

  const goingUp = speed > 0;

  if (goingUp) {
    // UPWARD: 0.00..0.56 hold tight on lower rung while other hand climbs past;
    // 0.56..1.00 release, pull clear, open fingers, and reach 2 rungs higher past holding hand!
    if (u < 0.56) {
      const pullK = u / 0.56;
      return {
        x: rungBaseX,
        y: clampedLowerY,
        z: rungBaseZ,
        curl: 0.98,
        planted: true,
        flatOnDeck: false,
        wristPitch: lerp(-0.56, -0.78, pullK),
        wristRoll: 0,
      };
    } else {
      const sw = (u - 0.56) / 0.44;
      const ease = smoothstep(0, 1, sw);
      const outArc = Math.sin(sw * Math.PI) * 0.095;
      const curl = sw < 0.22 ? lerp(0.98, 0.24, sw / 0.22) : sw < 0.78 ? 0.24 : lerp(0.24, 0.98, (sw - 0.78) / 0.22);
      return {
        x: rungBaseX + ladder.faceNormalX * outArc,
        y: lerp(clampedLowerY, clampedUpperY, ease),
        z: rungBaseZ + ladder.faceNormalZ * outArc,
        curl,
        planted: sw > 0.88,
        flatOnDeck: false,
        wristPitch: -0.45,
        wristRoll: 0,
      };
    }
  } else {
    // DOWNWARD (separate calmer choreography):
    // While u falls 1.00 -> 0.56: step hand smoothly DOWN onto the lower rung while other hand supports weight.
    // While u falls 0.56 -> 0.00: wrap tightly around lower rung & brace body weight smoothly downward.
    if (u >= 0.56) {
      const sw = (1 - u) / 0.44;
      const ease = smoothstep(0, 1, sw);
      const outArc = Math.sin(sw * Math.PI) * 0.085;
      const curl = sw < 0.20 ? lerp(0.98, 0.30, sw / 0.20) : sw < 0.74 ? 0.30 : lerp(0.30, 0.98, (sw - 0.74) / 0.26);
      return {
        x: rungBaseX + ladder.faceNormalX * outArc,
        y: lerp(clampedUpperY, clampedLowerY, ease),
        z: rungBaseZ + ladder.faceNormalZ * outArc,
        curl,
        planted: sw > 0.84,
        flatOnDeck: false,
        wristPitch: -0.52,
        wristRoll: 0,
      };
    } else {
      const braceK = 1 - u / 0.56;
      return {
        x: rungBaseX,
        y: clampedLowerY,
        z: rungBaseZ,
        curl: 0.98,
        planted: true,
        flatOnDeck: false,
        wristPitch: lerp(-0.74, -0.54, braceK),
        wristRoll: 0,
      };
    }
  }
}

export function computeLadderHandWorldTargets(
  playerY: number,
  ladder: LadderDef,
  phase: number,
  speed: number,
  mantling = false,
  mantleProgress = 0,
  mountingDown = false,
  mountDownProgress = 0
): { left: LadderHandWorldTarget; right: LadderHandWorldTarget } {
  return {
    left: evalSingleHandWorld(-1, playerY, ladder, phase, speed, mantling, mantleProgress, mountingDown, mountDownProgress),
    right: evalSingleHandWorld(1, playerY, ladder, phase, speed, mantling, mantleProgress, mountingDown, mountDownProgress),
  };
}

/**
 * Evaluates a single foot's exact ankle target so the boot arch/ball sits directly ON TOP
 * of the 0.020m physical yellow steel rung (contralateral to hands).
 */
function evalSingleFootWorld(
  side: -1 | 1,
  playerY: number,
  ladder: LadderDef,
  phase: number,
  speed: number
): LadderFootWorldTarget {
  const rightX = ladder.faceNormalZ;
  const rightZ = -ladder.faceNormalX;
  const footOffsetLat = side * 0.14;
  const baseX = ladder.x + rightX * footOffsetLat;
  const baseZ = ladder.z + rightZ * footOffsetLat;
  const RUNG_RADIUS = LADDER_RUNG_RADIUS;
  const ANKLE_ABOVE_SOLE = 0.072; // matches rig ankle height so sole kisses top of bar!
  const ANKLE_BACK_FROM_BAR = 0.078; // shifts ankle back so boot ball stands squarely on top of bar with zero knee clipping!

  const maxRungTop = ladder.maxY - 0.34 + RUNG_RADIUS;
  const minRungTop = ladder.minY + RUNG_RADIUS;
  const clampRungTop = (rawY: number) => clamp(rawY, minRungTop, maxRungTop);

  const moving = Math.abs(speed) > 0.1;
  if (!moving) {
    // Standing still on ladder: both boots firmly planted on adjacent rungs (one slightly higher)
    const baseNum = Math.round((playerY + 0.22 - ladder.minY) / LADDER_RUNG_SPACING);
    const rungNum = Math.max(0, baseNum + (side === -1 ? 1 : 0));
    const rungTopY = clampRungTop(ladder.minY + rungNum * LADDER_RUNG_SPACING + RUNG_RADIUS);
    return {
      x: baseX + ladder.faceNormalX * ANKLE_BACK_FROM_BAR,
      y: rungTopY + ANKLE_ABOVE_SOLE,
      z: baseZ + ladder.faceNormalZ * ANKLE_BACK_FROM_BAR,
      rungTopY,
      planted: true,
      footPitch: -0.08,
      toePitch: -0.14,
    };
  }

  // Contralateral gait: LEFT foot (-1) matches RIGHT hand (offset 0.5); RIGHT foot (+1) matches LEFT hand (offset 0)
  const offset = side === -1 ? 0.5 : 0;
  const shiftedPhase = phase + offset;
  const cycleIdx = Math.floor(shiftedPhase);
  const u = shiftedPhase - cycleIdx; // [0..1) rising with playerY
  const goingUp = speed > 0;

  const lowerRungNum = cycleIdx * 2 + (side === -1 ? 0 : 1);
  const lowerTopY = clampRungTop(ladder.minY + lowerRungNum * LADDER_RUNG_SPACING + RUNG_RADIUS);
  const upperTopY = clampRungTop(ladder.minY + (lowerRungNum + 2) * LADDER_RUNG_SPACING + RUNG_RADIUS);

  if (goingUp) {
    // UPWARD: 0.00..0.56 planted squarely on lower rung; 0.56..1.00 lift slightly back and step cleanly 2 rungs up
    if (u < 0.56) {
      const pushK = u / 0.56;
      return {
        x: baseX + ladder.faceNormalX * ANKLE_BACK_FROM_BAR,
        y: lowerTopY + ANKLE_ABOVE_SOLE,
        z: baseZ + ladder.faceNormalZ * ANKLE_BACK_FROM_BAR,
        rungTopY: lowerTopY,
        planted: true,
        footPitch: lerp(-0.04, -0.16, pushK),
        toePitch: lerp(-0.14, -0.22, pushK),
      };
    } else {
      const sw = (u - 0.56) / 0.44;
      const ease = smoothstep(0, 1, sw);
      const outArc = Math.sin(sw * Math.PI) * 0.085;
      const rungTopY = lerp(lowerTopY, upperTopY, ease);
      return {
        x: baseX + ladder.faceNormalX * (ANKLE_BACK_FROM_BAR + outArc),
        y: rungTopY + ANKLE_ABOVE_SOLE + Math.sin(sw * Math.PI) * 0.02,
        z: baseZ + ladder.faceNormalZ * (ANKLE_BACK_FROM_BAR + outArc),
        rungTopY,
        planted: sw > 0.9,
        footPitch: lerp(-0.14, -0.02, Math.sin(sw * Math.PI)),
        toePitch: -0.08,
      };
    }
  } else {
    // DOWNWARD (bound to u so boots NEVER fold up into chest/camera!):
    // While u falls 1.00 -> 0.56: step foot deliberately DOWN onto lowerTopY.
    // While u falls 0.56 -> 0.00: stand solidly on lowerTopY while lowering body weight.
    if (u >= 0.56) {
      const sw = (1 - u) / 0.44;
      const ease = smoothstep(0, 1, sw);
      const outArc = Math.sin(sw * Math.PI) * 0.075;
      const rungTopY = lerp(upperTopY, lowerTopY, ease);
      return {
        x: baseX + ladder.faceNormalX * (ANKLE_BACK_FROM_BAR + outArc),
        y: rungTopY + ANKLE_ABOVE_SOLE + Math.sin(sw * Math.PI) * 0.018,
        z: baseZ + ladder.faceNormalZ * (ANKLE_BACK_FROM_BAR + outArc),
        rungTopY,
        planted: sw > 0.86,
        footPitch: lerp(-0.06, -0.14, ease),
        toePitch: -0.10,
      };
    } else {
      const settleK = 1 - u / 0.56;
      return {
        x: baseX + ladder.faceNormalX * ANKLE_BACK_FROM_BAR,
        y: lowerTopY + ANKLE_ABOVE_SOLE,
        z: baseZ + ladder.faceNormalZ * ANKLE_BACK_FROM_BAR,
        rungTopY: lowerTopY,
        planted: true,
        footPitch: lerp(-0.15, -0.05, settleK),
        toePitch: lerp(-0.20, -0.12, settleK),
      };
    }
  }
}

export function computeLadderFootWorldTargets(
  playerY: number,
  ladder: LadderDef,
  phase: number,
  speed: number,
  mantling = false,
  mountingDown = false
): { left: LadderFootWorldTarget; right: LadderFootWorldTarget } | null {
  // During top mantle / mount-down, procedural FK leg curves drive the smooth ledge step-over
  if (mantling || mountingDown) return null;
  return {
    left: evalSingleFootWorld(-1, playerY, ladder, phase, speed),
    right: evalSingleFootWorld(1, playerY, ladder, phase, speed),
  };
}

/** Legacy camera-local hand helper kept for fallback rigs & unit tests. */
export function computeLadderHandTargets(phase: number, speed: number): {
  left: { x: number; y: number; z: number; curl: number };
  right: { x: number; y: number; z: number; curl: number };
} {
  const moving = Math.abs(speed) > 0.12;
  const ang = phase * Math.PI * 2;
  const leftWave = Math.sin(ang);
  const rightWave = -leftWave;
  const reachAmp = moving ? 0.19 : 0.015;
  const depthAmp = moving ? 0.065 : 0;

  const leftPulling = moving ? Math.cos(ang) <= 0 : true;
  const rightPulling = moving ? Math.cos(ang) > 0 : true;

  return {
    left: {
      x: -0.22,
      y: -0.02 + leftWave * reachAmp,
      z: -0.46 + (leftPulling ? 0.01 : depthAmp),
      curl: leftPulling ? 0.96 : 0.24,
    },
    right: {
      x: 0.22,
      y: -0.02 + rightWave * reachAmp,
      z: -0.46 + (rightPulling ? 0.01 : depthAmp),
      curl: rightPulling ? 0.96 : 0.24,
    },
  };
}

/**
 * Computes contralateral 76-bone leg/knee/ankle/toe climbing poses so looking down
 * clearly shows both boots stepping deliberately from rung to rung — and swinging
 * smoothly over the lip when mantling up or mounting down!
 */
export function computeLadderLegPoses(
  phase: number,
  speed: number,
  mantling = false,
  mantleProgress = 0,
  mountingDown = false,
  mountDownProgress = 0
): { left: LadderLegPose; right: LadderLegPose } {
  if (mountingDown) {
    const t = clamp(mountDownProgress, 0, 1);
    const k = smoothstep(0.18, 0.78, t);
    const build = (delay: number): LadderLegPose => {
      const m = smoothstep(delay, 0.78, t);
      return {
        hipX: lerp(-0.08, -0.58, m * (1 - k * 0.35)),
        kneeX: lerp(0.12, 0.85, m * (1 - k * 0.30)),
        ankleX: lerp(-0.04, -0.22, m),
        toeX: lerp(0, -0.24, m),
        planted: t > 0.75,
      };
    };
    return { left: build(0.16), right: build(0.28) };
  }

  if (mantling) {
    const t = clamp(mantleProgress, 0, 1);
    const leadL = smoothstep(0.18, 0.56, t);
    const leadR = smoothstep(0.32, 0.72, t);
    const stand = smoothstep(0.72, 1.0, t);
    const build = (lead: number, kickDelay: number): LadderLegPose => {
      const kick = Math.sin(smoothstep(kickDelay, 0.72, t) * Math.PI) * (1 - stand);
      return {
        hipX: lerp(-1.14 * lead + 0.12 * (1 - lead), -0.04, stand) - kick * 0.22,
        kneeX: lerp(1.32 * lead + 0.22 * (1 - lead), 0.06, stand) + kick * 0.28,
        ankleX: lerp(-0.24 * lead, -0.03, stand),
        toeX: lerp(-0.30 * lead, 0, stand),
        planted: t > 0.65,
      };
    };
    return {
      left: build(leadL, 0.18),
      right: build(leadR, 0.34),
    };
  }

  const moving = Math.abs(speed) > 0.1;
  const evalLeg = (side: -1 | 1): LadderLegPose => {
    // Contralateral gait: LEFT hand pulling <=> RIGHT foot pushing down!
    const offset = side === -1 ? 0.5 : 0;
    const u = ((phase + offset) % 1 + 1) % 1;
    if (!moving) {
      const high = side === -1 ? 1 : 0.28;
      return {
        hipX: -0.26 - high * 0.40,
        kneeX: 0.34 + high * 0.58,
        ankleX: -0.14 - high * 0.12,
        toeX: -0.22,
        planted: true,
      };
    }

    if (u < 0.56) {
      const k = u / 0.56;
      return {
        hipX: lerp(-0.90, -0.18, k),
        kneeX: lerp(1.18, 0.24, k),
        ankleX: lerp(-0.28, -0.08, k),
        toeX: lerp(-0.26, -0.34, k),
        planted: true,
      };
    } else {
      const k = (u - 0.56) / 0.44;
      const lift = Math.sin(k * Math.PI);
      return {
        hipX: lerp(-0.18, -0.90, smoothstep(0, 1, k)) - lift * 0.12,
        kneeX: lerp(0.24, 1.18, smoothstep(0, 1, k)) + lift * 0.22,
        ankleX: lerp(-0.08, -0.28, k) + lift * 0.10,
        toeX: lerp(-0.34, -0.18, k),
        planted: k > 0.9,
      };
    }
  };

  return { left: evalLeg(-1), right: evalLeg(1) };
}

/** Computes realistic pelvis weight-shift, heave, and chest lean while climbing/mantling/mounting down. */
export function computeLadderBodySway(
  phase: number,
  speed: number,
  mantling = false,
  mantleProgress = 0,
  mountingDown = false,
  mountDownProgress = 0
): LadderBodySway {
  if (mountingDown) {
    const t = clamp(mountDownProgress, 0, 1);
    const lean = Math.sin(smoothstep(0.05, 0.85, t) * Math.PI);
    return {
      hipX: 0,
      hipY: -0.04 * lean,
      hipYaw: 0,
      hipRoll: 0,
      chestPitch: 0.26 * lean,
      chestYaw: 0,
      chestRoll: 0,
    };
  }

  if (mantling) {
    const t = clamp(mantleProgress, 0, 1);
    const lean = Math.sin(smoothstep(0.05, 0.78, t) * Math.PI);
    const push = smoothstep(0.22, 0.66, t) * (1 - smoothstep(0.68, 1.0, t));
    return {
      hipX: 0,
      hipY: -0.04 * Math.sin(smoothstep(0, 0.28, t) * Math.PI) + 0.06 * push,
      hipYaw: 0,
      hipRoll: 0,
      chestPitch: 0.22 * lean + 0.16 * push,
      chestYaw: 0,
      chestRoll: 0,
    };
  }

  const moving = Math.abs(speed) > 0.1;
  if (!moving) {
    return {
      hipX: 0,
      hipY: 0,
      hipYaw: 0,
      hipRoll: 0,
      chestPitch: 0.08,
      chestYaw: 0,
      chestRoll: 0,
    };
  }

  const ang = phase * Math.PI * 2;
  const heave = Math.abs(Math.sin(ang));
  return {
    hipX: Math.sin(ang) * 0.022,
    hipY: -0.026 + heave * 0.042,
    hipYaw: Math.sin(ang) * 0.075,
    hipRoll: Math.sin(ang) * 0.05,
    chestPitch: 0.10 + heave * 0.035,
    chestYaw: -Math.sin(ang) * 0.06,
    chestRoll: -Math.sin(ang) * 0.03,
  };
}
