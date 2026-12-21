import {
  CarState,
  InputSnapshot,
  PhysicsPropState,
  PlayerState,
  StaticBox,
} from './types';

export const WORLD_HALF_EXTENT = 180;
export const WORLD_BOUNDS = {
  minX: -120,
  maxX: 120,
  minZ: -170,
  maxZ: 170,
};
export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT = 1.75;
export const PLAYER_EYE_HEIGHT = 1.58;
export const GRAVITY = 22.0;

export function getSurfaceHeightOnBox(box: StaticBox, x: number, z: number): number {
  if (!box.isRamp) return box.maxY;
  const low = box.rampLowY ?? box.minY;
  const high = box.rampHighY ?? box.maxY;
  let t = 0;
  if (box.rampAxis === 'z-') {
    t = (box.maxZ - z) / Math.max(0.01, box.maxZ - box.minZ);
  } else if (box.rampAxis === 'z+') {
    t = (z - box.minZ) / Math.max(0.01, box.maxZ - box.minZ);
  } else if (box.rampAxis === 'x+') {
    t = (x - box.minX) / Math.max(0.01, box.maxX - box.minX);
  } else {
    t = (box.maxX - x) / Math.max(0.01, box.maxX - box.minX);
  }
  const clamped = Math.max(0, Math.min(1, t));
  return low + (high - low) * clamped;
}

export function findClimbableTarget(
  player: PlayerState,
  boxes: StaticBox[]
): {
  box: StaticBox;
  landX: number;
  landY: number;
  landZ: number;
  edgeX: number;
  edgeY: number;
  edgeZ: number;
  grabX: number;
  grabZ: number;
} | null {
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  const probeDist = 1.15;
  const probeX = player.x + fwdX * probeDist;
  const probeZ = player.z + fwdZ * probeDist;

  let best: {
    box: StaticBox;
    landX: number;
    landY: number;
    landZ: number;
    edgeX: number;
    edgeY: number;
    edgeZ: number;
    grabX: number;
    grabZ: number;
    dist: number;
  } | null = null;

  for (const box of boxes) {
    if (!box.climbable || box.isRamp) continue;
    const heightDiff = box.maxY - player.y;
    if (heightDiff < 0.35 || heightDiff > 2.45) continue;

    // Nearest point on box XZ
    const nearX = Math.max(box.minX, Math.min(box.maxX, player.x));
    const nearZ = Math.max(box.minZ, Math.min(box.maxZ, player.z));
    const dx = nearX - player.x;
    const dz = nearZ - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.35) continue;

    // Must roughly face the box
    if (dist > 0.05) {
      const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
      if (dot < 0.32) continue;
    } else {
      // Check probe point inside box
      if (probeX < box.minX - 0.3 || probeX > box.maxX + 0.3 || probeZ < box.minZ - 0.3 || probeZ > box.maxZ + 0.3) {
        continue;
      }
    }

    // Direction straight into the column/wall face from the player
    const inX = dist > 0.02 ? dx / dist : fwdX;
    const inZ = dist > 0.02 ? dz / dist : fwdZ;

    // Exact top corner rim where palms & fingers plant onto box.maxY
    const edgeX = Math.max(box.minX + 0.04, Math.min(box.maxX - 0.04, nearX + inX * 0.07));
    const edgeZ = Math.max(box.minZ + 0.04, Math.min(box.maxZ - 0.04, nearZ + inZ * 0.07));
    const grabX = nearX - inX * 0.44;
    const grabZ = nearZ - inZ * 0.44;

    // Compute landing spot slightly inside the ledge top
    const inset = 0.55;
    const landX = Math.max(box.minX + 0.35, Math.min(box.maxX - 0.35, nearX + fwdX * inset));
    const landZ = Math.max(box.minZ + 0.35, Math.min(box.maxZ - 0.35, nearZ + fwdZ * inset));

    if (!best || dist < best.dist) {
      best = {
        box,
        landX,
        landY: box.maxY,
        landZ,
        edgeX,
        edgeY: box.maxY,
        edgeZ,
        grabX,
        grabZ,
        dist,
      };
    }
  }

  return best
    ? {
        box: best.box,
        landX: best.landX,
        landY: best.landY,
        landZ: best.landZ,
        edgeX: best.edgeX,
        edgeY: best.edgeY,
        edgeZ: best.edgeZ,
        grabX: best.grabX,
        grabZ: best.grabZ,
      }
    : null;
}

export function stepPlayerPhysics(
  player: PlayerState,
  input: InputSnapshot,
  boxes: StaticBox[],
  dt: number,
  props: PhysicsPropState[] = [],
  solidCars: CarState[] = []
): { climbedNow: boolean; jumpedNow: boolean; landedNow: boolean; impactSpeed: number } {
  let climbedNow = false;
  let jumpedNow = false;
  let landedNow = false;
  let impactSpeed = 0;

  if (player.inCar) {
    return { climbedNow, jumpedNow, landedNow, impactSpeed };
  }

  if (player.isClimbing) {
    player.climbTimer += dt;
    const t = Math.min(1, player.climbTimer / player.climbDuration);
    const sm = (v: number) => {
      const c = Math.max(0, Math.min(1, v));
      return c * c * (3 - 2 * c);
    };
    const hangY = player.climbHangY ?? player.climbStartY;
    const gx = player.climbGrabX ?? player.climbStartX;
    const gz = player.climbGrabZ ?? player.climbStartZ;
    if (t < 0.28) {
      // Reach: hands plant onto the exact top rim while the body moves onto the wall face
      const k = sm(t / 0.28);
      player.x = player.climbStartX + (gx - player.climbStartX) * k;
      player.z = player.climbStartZ + (gz - player.climbStartZ) * k;
      player.y = player.climbStartY + (hangY - player.climbStartY) * k;
    } else if (t < 0.80) {
      // Pull: hands locked on the column top rim as the body hauls straight up
      const k = sm((t - 0.28) / 0.52);
      player.x = gx;
      player.z = gz;
      player.y = hangY + (player.climbEndY - hangY) * k;
    } else {
      // Mantle: feet clear the lip, push smoothly forward onto the column top
      const k = sm((t - 0.80) / 0.20);
      player.x = gx + (player.climbEndX - gx) * k;
      player.z = gz + (player.climbEndZ - gz) * k;
      player.y = player.climbEndY;
    }
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    if (t >= 1) {
      player.isClimbing = false;
      player.x = player.climbEndX;
      player.z = player.climbEndZ;
      player.y = player.climbEndY;
      player.grounded = true;
    }
    return { climbedNow, jumpedNow, landedNow, impactSpeed };
  }

  // Timers
  if (input.jumpJustPressed) {
    player.jumpBuffer = 0.12;
  } else {
    player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
  }

  if (player.grounded) {
    player.coyoteTimer = 0.1;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  // Check GTA-style vault / climb when pressing jump near a climbable ledge
  if (player.jumpBuffer > 0) {
    const climbTarget = findClimbableTarget(player, boxes);
    if (climbTarget) {
      player.isClimbing = true;
      player.climbTimer = 0;
      player.climbDuration = 0.8 + Math.min(0.12, Math.max(0, climbTarget.landY - player.y) * 0.05);
      player.climbStartX = player.x;
      player.climbStartY = player.y;
      player.climbStartZ = player.z;
      player.climbEndX = climbTarget.landX;
      player.climbEndY = climbTarget.landY;
      player.climbEndZ = climbTarget.landZ;
      // Exact top edge where hands lock onto the column + flush wall-side hang point
      player.climbHangY = Math.max(player.y, climbTarget.landY - 1.56);
      player.climbGrabX = climbTarget.grabX;
      player.climbGrabZ = climbTarget.grabZ;
      player.climbEdgeX = climbTarget.edgeX;
      player.climbEdgeY = climbTarget.edgeY;
      player.climbEdgeZ = climbTarget.edgeZ;
      player.jumpBuffer = 0;
      player.grounded = false;
      climbedNow = true;
      return { climbedNow, jumpedNow, landedNow, impactSpeed };
    }
  }

  // Movement direction relative to yaw
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);

  let wishX = fwdX * input.moveY + rightX * input.moveX;
  let wishZ = fwdZ * input.moveY + rightZ * input.moveX;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // Sprint is unlimited (GTA-style): hold the sprint input and you keep running
  const wantsSprint = input.sprint && wishLen > 0.1;

  const targetSpeed = wantsSprint ? 9.2 : 5.8;
  const accel = player.grounded ? 18.0 : 6.0;
  const targetVx = wishX * targetSpeed;
  const targetVz = wishZ * targetSpeed;

  const blend = 1 - Math.exp(-accel * dt);
  player.vx += (targetVx - player.vx) * blend;
  player.vz += (targetVz - player.vz) * blend;

  // Normal Jump
  if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
    player.vy = 8.1;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBuffer = 0;
    jumpedNow = true;
  }

  // Gravity
  player.vy -= GRAVITY * dt;

  // Integrate XZ then resolve horizontal collisions
  player.x += player.vx * dt;
  player.z += player.vz * dt;

  // World bounds clamp
  const padP = PLAYER_RADIUS + 0.5;
  if (player.x < WORLD_BOUNDS.minX + padP) { player.x = WORLD_BOUNDS.minX + padP; player.vx = 0; }
  if (player.x > WORLD_BOUNDS.maxX - padP) { player.x = WORLD_BOUNDS.maxX - padP; player.vx = 0; }
  if (player.z < WORLD_BOUNDS.minZ + padP) { player.z = WORLD_BOUNDS.minZ + padP; player.vz = 0; }
  if (player.z > WORLD_BOUNDS.maxZ - padP) { player.z = WORLD_BOUNDS.maxZ - padP; player.vz = 0; }

  for (const box of boxes) {
    // Allow stepping up onto ramps or low curbs up to 0.45m
    const surfaceTop = box.isRamp ? getSurfaceHeightOnBox(box, player.x, player.z) : box.maxY;
    if (player.y + 0.42 >= surfaceTop || player.y + PLAYER_HEIGHT <= box.minY) {
      continue;
    }

    const closestX = Math.max(box.minX, Math.min(box.maxX, player.x));
    const closestZ = Math.max(box.minZ, Math.min(box.maxZ, player.z));
    const dx = player.x - closestX;
    const dz = player.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = PLAYER_RADIUS - dist;
        player.x += (dx / dist) * push;
        player.z += (dz / dist) * push;
      } else {
        // Inside AABB: push out along shallowest axis
        const penLeft = Math.abs(player.x - box.minX);
        const penRight = Math.abs(box.maxX - player.x);
        const penFront = Math.abs(player.z - box.minZ);
        const penBack = Math.abs(box.maxZ - player.z);
        const minPen = Math.min(penLeft, penRight, penFront, penBack);
        if (minPen === penLeft) player.x = box.minX - PLAYER_RADIUS;
        else if (minPen === penRight) player.x = box.maxX + PLAYER_RADIUS;
        else if (minPen === penFront) player.z = box.minZ - PLAYER_RADIUS;
        else player.z = box.maxZ + PLAYER_RADIUS;
      }
    }
  }

  // Solid props (trash cans, barrels, crates, cones, targets, mannequins) block the player
  for (const p of props) {
    if (p.exploded) continue;
    const topY = p.y + 2 * getPropEffectiveHalfH(p);
    // Can step over low things; head clears tall stacks
    if (topY <= player.y + 0.35 || p.y >= player.y + PLAYER_HEIGHT - 0.2) continue;
    const rad = Math.max(p.halfW, p.halfD) * 0.9 + PLAYER_RADIUS;
    const dx = player.x - p.x;
    const dz = player.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d >= rad) continue;
    const nx = d > 0.0001 ? dx / d : 1;
    const nz = d > 0.0001 ? dz / d : 0;
    player.x = p.x + nx * rad;
    player.z = p.z + nz * rad;
    const into = -(player.vx * nx + player.vz * nz); // > 0 when walking into the prop
    if (into > 0) {
      player.vx += nx * into;
      player.vz += nz * into;
      // Light shove so props slide instead of acting like walls
      p.vx -= nx * into * 0.55;
      p.vz -= nz * into * 0.55;
    }
  }

  // Parked and driving cars are solid: on foot you can't walk through them
  for (const c of solidCars) {
    if (player.y + 0.3 > c.y + 1.5 || player.y + PLAYER_HEIGHT < c.y) continue;
    const fx = -Math.sin(c.yaw);
    const fz = -Math.cos(c.yaw);
    const rx = Math.cos(c.yaw);
    const rz = -Math.sin(c.yaw);
    const dx = player.x - c.x;
    const dz = player.z - c.z;
    const lf = dx * fx + dz * fz; // along the car
    const lr = dx * rx + dz * rz; // across the car
    const hx = CAR_HALF_W + PLAYER_RADIUS;
    const hz = CAR_HALF_L + PLAYER_RADIUS;
    if (Math.abs(lr) >= hx || Math.abs(lf) >= hz) continue;
    const penR = hx - Math.abs(lr);
    const penF = hz - Math.abs(lf);
    let nx: number;
    let nz: number;
    if (penR < penF) {
      const sgn = lr >= 0 ? 1 : -1;
      nx = rx * sgn;
      nz = rz * sgn;
      player.x += nx * penR;
      player.z += nz * penR;
    } else {
      const sgn = lf >= 0 ? 1 : -1;
      nx = fx * sgn;
      nz = fz * sgn;
      player.x += nx * penF;
      player.z += nz * penF;
    }
    const into = -(player.vx * nx + player.vz * nz);
    if (into > 0) {
      player.vx += nx * into;
      player.vz += nz * into;
    }
  }

  // Integrate Y and resolve ground / platform tops
  const wasGrounded = player.grounded;
  player.y += player.vy * dt;

  let floorY = 0;
  for (const box of boxes) {
    if (
      player.x + PLAYER_RADIUS > box.minX &&
      player.x - PLAYER_RADIUS < box.maxX &&
      player.z + PLAYER_RADIUS > box.minZ &&
      player.z - PLAYER_RADIUS < box.maxZ
    ) {
      const top = box.isRamp ? getSurfaceHeightOnBox(box, player.x, player.z) : box.maxY;
      if (player.y >= top - 0.55 && top > floorY) {
        floorY = top;
      }
      // Head bonk check
      if (!box.isRamp && player.vy > 0 && player.y + PLAYER_HEIGHT > box.minY && player.y < box.minY) {
        player.y = box.minY - PLAYER_HEIGHT;
        player.vy = 0;
      }
    }
  }

  if (player.y <= floorY) {
    if (!wasGrounded && player.vy < 0) {
      impactSpeed = -player.vy;
      if (player.vy < -3.5) {
        landedNow = true;
      }
    }
    player.y = floorY;
    player.vy = 0;
    player.grounded = true;
  } else {
    player.grounded = false;
  }

  if (player.grounded) {
    player.walkDistance += Math.hypot(player.vx, player.vz) * dt;
  }

  return { climbedNow, jumpedNow, landedNow, impactSpeed };
}

// Car footprint (metres): half width and half length
export const CAR_HALF_W = 1.02;
export const CAR_HALF_L = 2.2;

export const CAR_GRAVITY = 16.3;

function getRampUphillInfo(box: StaticBox): { upX: number; upZ: number; slope: number } {
  const low = box.rampLowY ?? box.minY;
  const high = box.rampHighY ?? box.maxY;
  const rise = high - low;
  if (box.rampAxis === 'z-') {
    return { upX: 0, upZ: -1, slope: rise / Math.max(0.1, box.maxZ - box.minZ) };
  }
  if (box.rampAxis === 'z+') {
    return { upX: 0, upZ: 1, slope: rise / Math.max(0.1, box.maxZ - box.minZ) };
  }
  if (box.rampAxis === 'x+') {
    return { upX: 1, upZ: 0, slope: rise / Math.max(0.1, box.maxX - box.minX) };
  }
  return { upX: -1, upZ: 0, slope: rise / Math.max(0.1, box.maxX - box.minX) };
}

function getRampUphillPlaneY(box: StaticBox, x: number, z: number): number {
  if (!box.isRamp) return box.maxY;
  const low = box.rampLowY ?? box.minY;
  const high = box.rampHighY ?? box.maxY;
  let t = 0;
  if (box.rampAxis === 'z-') {
    t = (box.maxZ - z) / Math.max(0.01, box.maxZ - box.minZ);
  } else if (box.rampAxis === 'z+') {
    t = (z - box.minZ) / Math.max(0.01, box.maxZ - box.minZ);
  } else if (box.rampAxis === 'x+') {
    t = (x - box.minX) / Math.max(0.01, box.maxX - box.minX);
  } else {
    t = (box.maxX - x) / Math.max(0.01, box.maxX - box.minX);
  }
  const clamped = Math.max(0, Math.min(1.45, t));
  return low + (high - low) * clamped;
}

function isPastRampHighEdge(box: StaticBox, x: number, z: number): boolean {
  if (!box.isRamp) return false;
  if (box.rampAxis === 'z-') {
    return z < box.minZ - 0.05 && x >= box.minX - 0.35 && x <= box.maxX + 0.35;
  }
  if (box.rampAxis === 'z+') {
    return z > box.maxZ + 0.05 && x >= box.minX - 0.35 && x <= box.maxX + 0.35;
  }
  if (box.rampAxis === 'x+') {
    return x > box.maxX + 0.05 && z >= box.minZ - 0.35 && z <= box.maxZ + 0.35;
  }
  return x < box.minX - 0.05 && z >= box.minZ - 0.35 && z <= box.maxZ + 0.35;
}

export const CAR_WHEEL_HALF_W = 0.84;
export const CAR_WHEEL_HALF_L = 1.42;

/**
 * Samples the highest walkable/driveable surface (asphalt y=0, ramp slope, or rooftop) at world (x, z)
 * that sits within `maxStep` above `refY` so wheels never teleport up vertical walls or ramp backs.
 */
export function sampleGroundHeightAt(
  x: number,
  z: number,
  refY: number,
  boxes: StaticBox[],
  maxStep = 0.92
): { y: number; ramp: StaticBox | null; box?: StaticBox | null } {
  let bestY = 0;
  let bestRamp: StaticBox | null = null;
  let bestBox: StaticBox | null = null;
  for (const box of boxes) {
    if (box.isRamp) {
      if (x >= box.minX - 0.14 && x <= box.maxX + 0.14 && z >= box.minZ - 0.14 && z <= box.maxZ + 0.14) {
        const rampH = getSurfaceHeightOnBox(box, x, z);
        if (rampH <= refY + maxStep && rampH >= bestY) {
          bestY = rampH;
          bestRamp = box;
          bestBox = box;
        }
      }
    } else if (x >= box.minX - 0.12 && x <= box.maxX + 0.12 && z >= box.minZ - 0.12 && z <= box.maxZ + 0.12) {
      if (box.maxY <= refY + Math.min(0.55, maxStep) && box.maxY > bestY) {
        bestY = box.maxY;
        bestRamp = null;
        bestBox = box;
      }
    }
  }
  return { y: bestY, ramp: bestRamp, box: bestBox };
}

/**
 * Samples all 4 wheel contact patches (FL, FR, RL, RR) plus center to fit a realistic 3D support plane
 * (center height, pitch, roll) so vehicles hug ramps flush, launch cleanly off lips without dipping/snapping,
 * and tilt realistically toward any overhanging corner or edge without sinking into the surface.
 */
export function sampleCarSupportPlane(
  x: number,
  z: number,
  yaw: number,
  refY: number,
  boxes: StaticBox[],
  maxStep = 0.92,
  velX = 0,
  velZ = 0
): {
  groundY: number;
  slopePitch: number;
  slopeRoll: number;
  activeRamp: StaticBox | null;
  onSlope: boolean;
  wheelHeights: [number, number, number, number];
  supportingBoxes: Set<StaticBox>;
  overhangSlideFwd: number;
} {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const flX = x - rightX * CAR_WHEEL_HALF_W + fwdX * CAR_WHEEL_HALF_L;
  const flZ = z - rightZ * CAR_WHEEL_HALF_W + fwdZ * CAR_WHEEL_HALF_L;
  const frX = x + rightX * CAR_WHEEL_HALF_W + fwdX * CAR_WHEEL_HALF_L;
  const frZ = z + rightZ * CAR_WHEEL_HALF_W + fwdZ * CAR_WHEEL_HALF_L;
  const rlX = x - rightX * CAR_WHEEL_HALF_W - fwdX * CAR_WHEEL_HALF_L;
  const rlZ = z - rightZ * CAR_WHEEL_HALF_W - fwdZ * CAR_WHEEL_HALF_L;
  const rrX = x + rightX * CAR_WHEEL_HALF_W - fwdX * CAR_WHEEL_HALF_L;
  const rrZ = z + rightZ * CAR_WHEEL_HALF_W - fwdZ * CAR_WHEEL_HALF_L;

  const fl = sampleGroundHeightAt(flX, flZ, refY, boxes, maxStep);
  const fr = sampleGroundHeightAt(frX, frZ, refY, boxes, maxStep);
  const rl = sampleGroundHeightAt(rlX, rlZ, refY, boxes, maxStep);
  const rr = sampleGroundHeightAt(rrX, rrZ, refY, boxes, maxStep);
  const ctr = sampleGroundHeightAt(x, z, refY, boxes, maxStep);

  const supportingBoxes = new Set<StaticBox>();
  for (const s of [ctr, fl, fr, rl, rr]) {
    if (s.box) supportingBoxes.add(s.box);
  }

  const wheelLen = CAR_WHEEL_HALF_L * 2;
  const wheelWid = CAR_WHEEL_HALF_W * 2;

  let hFL = fl.y;
  let hFR = fr.y;
  let hRL = rl.y;
  let hRR = rr.y;

  // Dominant ramp currently supporting the vehicle
  const activeRamp =
    ctr.ramp ??
    (rl.ramp && rl.ramp === rr.ramp ? rl.ramp : fl.ramp && fl.ramp === fr.ramp ? fl.ramp : null) ??
    fl.ramp ??
    fr.ramp ??
    rl.ramp ??
    rr.ramp ??
    null;

  // Smooth high-speed launch lip projection:
  // When driving uphill at speed and front/leading wheels cross past the top lip while the CG is still on the ramp,
  // hold the ramp's tangent plane on those leading wheels so pitch & groundY don't plunge nose-down before takeoff.
  let launchingAlongRamp = false;
  if (activeRamp && ctr.ramp === activeRamp) {
    const { upX, upZ } = getRampUphillInfo(activeRamp);
    const velUp = velX * upX + velZ * upZ;
    if (velUp > 2.6) {
      launchingAlongRamp = true;
      if (isPastRampHighEdge(activeRamp, flX, flZ) && hFL < ctr.y - 0.25) {
        hFL = Math.max(hFL, getRampUphillPlaneY(activeRamp, flX, flZ));
      }
      if (isPastRampHighEdge(activeRamp, frX, frZ) && hFR < ctr.y - 0.25) {
        hFR = Math.max(hFR, getRampUphillPlaneY(activeRamp, frX, frZ));
      }
      if (isPastRampHighEdge(activeRamp, rlX, rlZ) && hRL < ctr.y - 0.25) {
        hRL = Math.max(hRL, getRampUphillPlaneY(activeRamp, rlX, rlZ));
      }
      if (isPastRampHighEdge(activeRamp, rrX, rrZ) && hRR < ctr.y - 0.25) {
        hRR = Math.max(hRR, getRampUphillPlaneY(activeRamp, rrX, rrZ));
      }
    }
  }

  let effFL = hFL;
  let effFR = hFR;
  let effRL = hRL;
  let effRR = hRR;
  let overhangSlideFwd = 0;

  const diagA = (hFL + hRR) * 0.5;
  const diagB = (hFR + hRL) * 0.5;
  const diagSupport = Math.max(diagA, diagB);
  const rawAvgY = (hFL + hFR + hRL + hRR) * 0.25;
  let minCenterY = 0;

  // Realistic corner/edge weight support when NOT actively launching uphill at speed
  if (!launchingAlongRamp && Math.max(diagSupport, ctr.y) > 0.28) {
    const supportRef = Math.max(ctr.y, diagSupport);
    const planeFL = hFR + hRL - hRR;
    const planeFR = hFL + hRR - hRL;
    const planeRL = hFL + hRR - hFR;
    const planeRR = hFR + hRL - hFL;

    const dropFL = planeFL - hFL;
    const dropFR = planeFR - hFR;
    const dropRL = planeRL - hRL;
    const dropRR = planeRR - hRR;

    const offCount =
      (hFL < supportRef - 0.38 ? 1 : 0) +
      (hFR < supportRef - 0.38 ? 1 : 0) +
      (hRL < supportRef - 0.38 ? 1 : 0) +
      (hRR < supportRef - 0.38 ? 1 : 0);

    if (offCount === 1 && diagSupport > 0.28) {
      // 3 wheels + diagonal solidly on ramp/deck, 1 corner overhanging:
      // Opposite diagonal pivots flush on surface (no sink!) while overhanging corner dips downward under weight.
      const maxCornerDroop = 0.56;
      if (dropFL > 0.38) effFL = Math.max(hFL, planeFL - maxCornerDroop);
      if (dropFR > 0.38) effFR = Math.max(hFR, planeFR - maxCornerDroop);
      if (dropRL > 0.38) effRL = Math.max(hRL, planeRL - maxCornerDroop);
      if (dropRR > 0.38) effRR = Math.max(hRR, planeRR - maxCornerDroop);
      minCenterY = Math.max(ctr.y - 0.04, diagSupport - 0.04);
    } else {
      const rawFrontAvg = (hFL + hFR) * 0.5;
      const rawRearAvg = (hRL + hRR) * 0.5;
      const rawLeftAvg = (hFL + hRL) * 0.5;
      const rawRightAvg = (hFR + hRR) * 0.5;

      const frontDiff = Math.abs(rawFrontAvg - rawRearAvg);
      const sideDiff = Math.abs(rawRightAvg - rawLeftAvg);

      if (frontDiff > 0.45 && frontDiff >= sideDiff) {
        // Front or rear axle overhanging lip/edge
        const highAxle = Math.max(rawFrontAvg, rawRearAvg);
        const frontOff = rawFrontAvg < rawRearAvg;
        if (ctr.y >= highAxle - 0.48) {
          // CG is still resting on the ramp/deck: prevent belly from sinking while overhanging nose/tail dips downward
          const maxAxleDroop = 0.65;
          if (frontOff) {
            effFL = Math.max(hFL, ctr.y - maxAxleDroop);
            effFR = Math.max(hFR, ctr.y - maxAxleDroop);
          } else {
            effRL = Math.max(hRL, ctr.y - maxAxleDroop);
            effRR = Math.max(hRR, ctr.y - maxAxleDroop);
          }
          minCenterY = Math.max(ctr.y - 0.06, highAxle - 0.14);
        } else {
          // CG has passed past the lip into empty air while rear/front tires still touch the edge:
          // Tip sharply toward drop and let gravity slide the car cleanly off the edge instead of sinking or sticking.
          const tipDroop = 1.05;
          if (frontOff) {
            effFL = Math.max(hFL, highAxle - tipDroop);
            effFR = Math.max(hFR, highAxle - tipDroop);
            overhangSlideFwd = 1;
          } else {
            effRL = Math.max(hRL, highAxle - tipDroop);
            effRR = Math.max(hRR, highAxle - tipDroop);
            overhangSlideFwd = -1;
          }
          minCenterY = Math.max(rawAvgY, highAxle * 0.72);
        }
      } else if (sideDiff > 0.45) {
        // Left or right side straddling an edge: check whether CG core is still well inside the elevated surface
        const leftOff = rawLeftAvg < rawRightAvg;
        const innerSign = leftOff ? -1 : 1;
        const innerSide = sampleGroundHeightAt(
          x + rightX * innerSign * 0.35,
          z + rightZ * innerSign * 0.35,
          refY,
          boxes,
          maxStep
        );
        const highSide = Math.max(rawLeftAvg, rawRightAvg);
        if (ctr.y >= highSide - 0.45 && innerSide.y >= highSide - 0.45) {
          // CG is solidly inside the deck/ramp: tilt toward overhanging side without burying the hull inside the ramp
          const maxSideDroop = 0.58;
          if (leftOff) {
            effFL = Math.max(hFL, hFR - maxSideDroop);
            effRL = Math.max(hRL, hRR - maxSideDroop);
          } else {
            effFR = Math.max(hFR, hFL - maxSideDroop);
            effRR = Math.max(hRR, hRL - maxSideDroop);
          }
          minCenterY = Math.max(ctr.y - 0.08, highSide - 0.16);
        }
      }
    }
  }

  const frontAvg = (effFL + effFR) * 0.5;
  const rearAvg = (effRL + effRR) * 0.5;
  const leftAvg = (effFL + effRL) * 0.5;
  const rightAvg = (effFR + effRR) * 0.5;

  // Match Three.js Euler 'XYZ' Rx(pitch)*Rz(roll) where worldY = cp*sr*lx - sp*lz:
  // Front (-Z) higher => +pitch; Right (+X) higher => +roll; Left (+X negative) higher => -roll.
  const rawPitch = Math.atan2(frontAvg - rearAvg, wheelLen);
  const rawRoll = Math.atan2(rightAvg - leftAvg, wheelWid);
  const slopePitch = Math.max(-0.62, Math.min(0.62, rawPitch));
  const slopeRoll = Math.max(-0.62, Math.min(0.62, rawRoll));

  const wheelAvgY = (effFL + effFR + effRL + effRR) * 0.25;
  const hasAnyRamp = Boolean(ctr.ramp || fl.ramp || fr.ramp || rl.ramp || rr.ramp);
  const onSlope =
    Math.abs(slopePitch) > 0.012 ||
    Math.abs(slopeRoll) > 0.012 ||
    (hasAnyRamp && wheelAvgY > 0.02);

  let groundY = Math.max(wheelAvgY, minCenterY);
  if (ctr.ramp && ctr.y > groundY + 0.04 && (launchingAlongRamp || (frontAvg >= ctr.y - 0.5 && rearAvg >= ctr.y - 0.5))) {
    groundY = Math.max(groundY, ctr.y);
  }
  if (!hasAnyRamp && ctr.y > groundY && (frontAvg >= ctr.y - 0.5 || rearAvg >= ctr.y - 0.5)) {
    groundY = Math.max(groundY, ctr.y - 0.06);
  }

  return {
    groundY,
    slopePitch,
    slopeRoll,
    activeRamp,
    onSlope,
    wheelHeights: [hFL, hFR, hRL, hRR],
    supportingBoxes,
    overhangSlideFwd,
  };
}

export function computeCarBottomOffset(
  pitchAngle: number,
  rollAngle: number,
  roofCrush = 0
): { bottomOffset: number; isInverted: boolean; topTouching: boolean } {
  const halfH = 0.72;
  const effectiveTopH = halfH * (1 - Math.min(0.45, roofCrush * 0.4));
  const halfW = CAR_HALF_W * 0.92;
  const halfL = CAR_HALF_L * 0.88;

  const cp = Math.cos(pitchAngle);
  const sp = Math.sin(pitchAngle);
  const cr = Math.cos(rollAngle);
  const sr = Math.sin(rollAngle);

  // Up axis Y component (local Y in world space after X-pitch then Z-roll)
  // Using Euler 'YXZ': worldY(lx, ly, lz) = -sr*cp*lx + cr*cp*ly + sp*lz
  // (Wait: let's match Three.js chassisPivot rotation.order = 'XZY' or 'ZXY' / 'YXZ':
  // With rotation.x = pitch, rotation.z = roll in default 'XYZ' order:
  // R = Rx(pitch)*Rz(roll) -> row Y: [ -sin(roll)*cos(pitch), cos(roll)*cos(pitch), -sin(pitch) ] -> wait:
  // Rx = [1 0 0; 0 cp -sp; 0 sp cp], Rz = [cr -sr 0; sr cr 0; 0 0 1]
  // (Rx*Rz)_y = [ cp*sr, cp*cr, -sp ] )
  const m10 = cp * sr;
  const m11 = cp * cr;
  const m12 = -sp;

  // Bottom face center is at local (0, -halfH, 0); top face at (0, +effectiveTopH, 0).
  const extX = Math.abs(m10) * halfW;
  const extZ = Math.abs(m12) * halfL;
  const topY = m11 > 0 ? m11 * effectiveTopH : -m11 * halfH;
  const bottomWorldY = -(extX + extZ + Math.max(Math.abs(m11 * halfH), Math.abs(m11 * effectiveTopH)));
  const lowerY = m11 >= 0 ? -m11 * halfH - extX - extZ : m11 * effectiveTopH - extX - extZ;

  // Height offset to add to car.y so the lowest corner rests on groundY (relative to neutral standing height halfH).
  // Allow slight negative drop when inverted with roofCrush so the crushed roof rests flush on asphalt.
  const liftNeeded = isInvertedOffset(m11) ? -(lowerY + halfH) : Math.max(0, -(lowerY + halfH));
  const isInverted = m11 < -0.25;
  const topTouching = m11 < 0.35 || (Math.abs(sp) > 0.65 && topY > 0);
  void bottomWorldY;

  return { bottomOffset: liftNeeded, isInverted, topTouching };
}

function isInvertedOffset(m11: number): boolean {
  return m11 < -0.55;
}

export function triggerTireBlowout(car: CarState, wheelIndex: number): void {
  const speed = Math.hypot(car.vx, car.vz);
  // Left wheels (0=FL, 2=RL) pull left (+1 yaw), right wheels (1=FR, 3=RR) pull right (-1 yaw)
  const pullSide = wheelIndex % 2 === 0 ? 1 : -1;
  const isFront = wheelIndex < 2;
  const flatMask = car.flatMask;
  const flatCount = flatMask ? flatMask.filter(Boolean).length : (car.flatTires ?? 0);
  const frontFlats = flatMask ? (flatMask[0] ? 1 : 0) + (flatMask[1] ? 1 : 0) : (isFront ? 1 : 0);

  car.tireBlowoutDir = pullSide;
  car.rollAngle = car.rollAngle ?? car.rollTilt ?? 0;
  car.pitchAngle = car.pitchAngle ?? car.airPitch ?? 0;
  car.rollRate = car.rollRate ?? 0;
  car.pitchRate = car.pitchRate ?? 0;
  car.yawRate = car.yawRate ?? 0;

  if (speed > 1.8) {
    // Higher speed = violent blowout skid, pull, suspension drop & instability
    const speedFactor = Math.min(1.5, speed / 12.5);
    car.tireBlowoutTimer = Math.max(car.tireBlowoutTimer ?? 0, 0.7 + speedFactor * 0.85 + flatCount * 0.3);

    const rightX = Math.cos(car.yaw);
    const rightZ = -Math.sin(car.yaw);
    // Lateral kick opposite to pull side simulates the tire bead blowing off the rim
    const kick = speed * (0.28 + flatCount * 0.08) * speedFactor * -pullSide;
    car.vx += rightX * kick;
    car.vz += rightZ * kick;

    // Real yaw impulse: front blowouts yank steering aggressively; rear blowouts fishtail violently
    const yawKick = pullSide * (isFront ? 1.85 : 2.35) * speedFactor * (1 + Math.max(0, flatCount - 1) * 0.45);
    car.yawRate += yawKick;
    car.yaw += pullSide * 0.09 * speedFactor;

    // Immediate suspension drop/jolt toward the blown corner
    car.rollRate += -pullSide * (1.2 + speedFactor * 1.4);
    car.pitchRate += (isFront ? -1 : 1) * (0.85 + speedFactor * 0.7);
    car.drifting = true;

    // Single blowout at high speed OR 2+ blowouts at medium speed -> rim catches asphalt & FLIPS/ROLLS the car!
    if (speed > 8.5 || (flatCount >= 2 && speed > 6.0)) {
      const flipFull = speed > 12.0 || flatCount >= 2;
      const isBarrel = Math.abs(car.rollAngle) > 0.1 || !isFront || flatCount === 1;
      car.burnRollTarget = pullSide * (flipFull ? Math.PI * (speed > 16.5 && flatCount >= 2 ? 2.0 : 1.0) : Math.PI * 0.56);
      const rollImpulse = pullSide * (3.1 + Math.min(4.2, (speed - 5.5) * 0.36) + (flatCount >= 2 ? 1.4 : 0));
      car.burnRollRate = rollImpulse;
      if (isBarrel || flatCount >= 2) {
        car.rollRate = Math.abs(car.rollRate) < Math.abs(rollImpulse) ? rollImpulse : car.rollRate;
      }

      // If BOTH front tires blow (or violent high-speed front rim dig), pitch forward into an endo / forward flip!
      if ((frontFlats >= 2 && speed > 7.5) || (isFront && speed > 15.5)) {
        const endoImpulse = -(2.8 + Math.min(3.8, (speed - 7.0) * 0.32)); // nose dives down, tail flips over forward!
        car.pitchRate = Math.min(car.pitchRate, endoImpulse);
        car.burnPitchTarget = -(speed > 14.5 ? Math.PI * 2 : Math.PI);
      }

      car.vy = Math.max(car.vy, 2.2 + Math.min(3.2, speed * 0.14) + (flatCount >= 2 ? 0.8 : 0));
      car.grounded = false;
      car.burnSteer = pullSide * (0.52 + Math.min(0.45, speed / 20));
    }
  } else {
    car.tireBlowoutTimer = Math.max(car.tireBlowoutTimer ?? 0, 0.3);
    car.rollRate += -pullSide * 0.45;
    car.pitchRate += (isFront ? -0.35 : 0.35);
  }
}

export function initiateCarBurnMotion(car: CarState, seed = 0.5): void {
  car.burnActive = true;
  const speed = Math.hypot(car.vx, car.vz);
  const existingSide = (car.burnRollTarget ?? 0) !== 0 ? Math.sign(car.burnRollTarget ?? 1) : 0;
  const side = existingSide || (seed >= 0.5 ? 1 : -1);
  car.rollAngle = car.rollAngle ?? car.rollTilt ?? 0;
  car.pitchAngle = car.pitchAngle ?? car.airPitch ?? 0;
  car.rollRate = car.rollRate ?? 0;
  car.pitchRate = car.pitchRate ?? 0;
  car.yawRate = car.yawRate ?? 0;

  // Never brake abruptly! If moving, swerve and potentially overturn while keeping momentum
  car.burnSteer = side * (0.42 + Math.min(0.55, speed / 18));
  if (speed > 5.8) {
    car.vy = Math.max(car.vy, 2.4 + Math.min(2.8, speed * 0.12));
    car.grounded = false;
    const rollImp = side * (2.6 + Math.min(3.6, (speed - 5.5) * 0.3));
    car.burnRollRate = rollImp;
    car.rollRate = Math.abs(car.rollRate) < Math.abs(rollImp) ? rollImp : car.rollRate;
    car.yawRate += side * 1.4;
    if (Math.abs(car.burnRollTarget ?? 0) < Math.PI * 0.54) {
      car.burnRollTarget = side * (speed > 11.5 ? Math.PI : Math.PI * 0.56);
    }
    // Engine-bay pressure burst at high speed can pitch the car forward slightly into a dramatic flip
    if (speed > 12.5 && seed < 0.45) {
      car.pitchRate -= 2.6 + Math.min(2.4, (speed - 12) * 0.2);
      car.burnPitchTarget = -Math.PI;
    }
  } else {
    car.burnRollRate = car.burnRollRate ?? 0;
    car.burnRollTarget = car.burnRollTarget ?? 0;
  }
}

/**
 * Applies violent underbody/engine-bay explosion launch impulse to a car while preserving momentum.
 */
export function triggerCarExplosionLaunch(
  car: CarState,
  originBiasX = 0,
  originBiasZ = -1.0
): void {
  const speed = Math.hypot(car.vx, car.vz);
  car.grounded = false;
  car.vy = Math.max(car.vy, 5.4 + Math.min(4.2, speed * 0.22));
  car.rollAngle = car.rollAngle ?? car.rollTilt ?? 0;
  car.pitchAngle = car.pitchAngle ?? car.airPitch ?? 0;
  // Blast under the front engine pitches the nose UP or down depending on velocity; high speed favors forward somersault
  car.pitchRate = (car.pitchRate ?? 0) + (speed > 9 ? -4.8 - Math.min(3.5, speed * 0.15) : originBiasZ * -3.6);
  const side = originBiasX !== 0 ? Math.sign(originBiasX) : (car.burnRollTarget ? Math.sign(car.burnRollTarget) : 1);
  car.rollRate = (car.rollRate ?? 0) + side * (3.2 + Math.min(3.8, speed * 0.18));
  car.yawRate = (car.yawRate ?? 0) + side * (1.2 + Math.random() * 1.4);
}

export interface CarStepResult {
  collided: boolean;
  landedIntensity: number;
  wallImpactSpeed: number;
  wallNX: number;
  wallNZ: number;
  wallPointX?: number;
  wallPointZ?: number;
  roofContact?: boolean;
  roofImpactSpeed?: number;
  scrapeIntensity?: number;
}

export function stepCarPhysics(
  car: CarState,
  input: InputSnapshot,
  boxes: StaticBox[],
  dt: number
): CarStepResult {
  let collided = false;
  let landedIntensity = 0;
  let wallImpactSpeed = 0;
  let wallNX = 0;
  let wallNZ = 0;
  let wallPointX = car.x;
  let wallPointZ = car.z;
  let roofContact = false;
  let roofImpactSpeed = 0;
  let scrapeIntensity = 0;

  // Initialize optional 3D dynamics fields cleanly
  let yawRate = car.yawRate ?? 0;
  let pitchAngle = car.pitchAngle ?? car.airPitch ?? 0;
  let pitchRate = car.pitchRate ?? 0;
  let rollAngle = car.rollAngle ?? car.rollTilt ?? 0;
  let rollRate = car.rollRate ?? 0;

  // Popped tires & heavy damage affect speed, grip, steering pull & rollover instability
  const flatMask = car.flatMask;
  const flat = flatMask ? flatMask.filter(Boolean).length : (car.flatTires ?? 0);
  const flatFL = flatMask?.[0] ?? false;
  const flatFR = flatMask?.[1] ?? false;
  const flatRL = flatMask?.[2] ?? false;
  const flatRR = flatMask?.[3] ?? false;
  const frontFlats = (flatFL ? 1 : 0) + (flatFR ? 1 : 0);
  const rearFlats = (flatRL ? 1 : 0) + (flatRR ? 1 : 0);
  const dmg = Math.max(0, Math.min(1, car.damageFactor ?? 0));
  const damageSpeedMult = dmg > 0.35 ? Math.max(0.46, 1 - (dmg - 0.35) * 0.78) : 1.0;
  const damageAccelMult = dmg > 0.35 ? Math.max(0.52, 1 - (dmg - 0.35) * 0.68) : 1.0;

  if ((car.tireBlowoutTimer ?? 0) > 0) {
    car.tireBlowoutTimer = Math.max(0, (car.tireBlowoutTimer ?? 0) - dt);
  }
  const blowoutActive = (car.tireBlowoutTimer ?? 0) > 0;
  const burning = Boolean(car.burnActive);
  const onRoofNow = Boolean(car.onRoof);
  const isTumbling =
    Math.abs(rollAngle) > 0.72 ||
    Math.abs(pitchAngle) > 0.72 ||
    Math.abs(rollRate) > 1.35 ||
    Math.abs(pitchRate) > 1.35 ||
    onRoofNow;

  const fwdX = -Math.sin(car.yaw);
  const fwdZ = -Math.cos(car.yaw);
  const rightX = Math.cos(car.yaw);
  const rightZ = -Math.sin(car.yaw);

  // Sync velocity vector if spawned/initialized via scalar speed
  if (car.vx === 0 && car.vz === 0 && Math.abs(car.speed) > 0.01) {
    car.vx = fwdX * car.speed;
    car.vz = fwdZ * car.speed;
  }

  let forwardVel = car.vx * fwdX + car.vz * fwdZ;
  let lateralVel = car.vx * rightX + car.vz * rightZ;
  const totalHorizSpeed = Math.hypot(forwardVel, lateralVel);

  // Inverted or burning cars have no driver control
  const throttle = burning || onRoofNow ? 0 : input.moveY; // +1 gas, -1 reverse/brake
  const steerInput = burning ? (car.burnSteer ?? 0.45) : onRoofNow ? 0 : -input.moveX; // A (+1 left), D (-1 right)
  car.braking = !burning && !onRoofNow && (input.handbrakeHeld || (throttle < -0.05 && forwardVel > 1.2));

  const flatSpeedCap = flat >= 2 ? 14.5 : flat === 1 ? 18.2 : 21.0;
  const maxSpeed = flatSpeedCap * damageSpeedMult;
  const maxReverse = -9.5 * damageSpeedMult;
  const accelRate = 6.5 * damageAccelMult;
  const brakeRate = 24.5;

  if (car.grounded) {
    if (onRoofNow || Math.abs(rollAngle) > 1.05 || Math.abs(pitchAngle) > 1.05) {
      // Metal roof/doors grinding against asphalt slows car realistically with sparks
      const grindDrag = onRoofNow ? 0.92 : 0.62;
      forwardVel *= Math.exp(-grindDrag * dt);
      lateralVel *= Math.exp(-grindDrag * 0.9 * dt);
      if (Math.abs(forwardVel) < 0.08) forwardVel = 0;
      if (totalHorizSpeed > 1.8) {
        scrapeIntensity = Math.min(1, totalHorizSpeed / 12);
      }
    } else if (burning) {
      // Gentle rolling friction so a burning/flipped car keeps sliding & tumbling until detonation
      const rollDrag = Math.abs(rollAngle) > 0.5 ? 0.52 : 0.34;
      forwardVel *= Math.exp(-rollDrag * dt);
      if (Math.abs(forwardVel) < 0.08) forwardVel = 0;
    } else if (input.handbrakeHeld) {
      const absFwd = Math.abs(forwardVel);
      if (absFwd > 2.2 && Math.abs(steerInput) > 0.08) {
        forwardVel *= Math.exp(-0.85 * dt);
      } else if (absFwd > 0.4) {
        const sign = Math.sign(forwardVel);
        forwardVel -= sign * brakeRate * 0.72 * dt;
        if (Math.abs(forwardVel) < 0.45) forwardVel = 0;
      } else {
        forwardVel = 0;
      }
    } else if (throttle > 0.05) {
      if (forwardVel < -0.4) {
        forwardVel += brakeRate * dt;
      } else {
        forwardVel = Math.min(maxSpeed, forwardVel + throttle * accelRate * dt);
      }
    } else if (throttle < -0.05) {
      if (forwardVel > 0.6) {
        forwardVel -= brakeRate * dt;
      } else {
        forwardVel = Math.max(maxReverse, forwardVel + throttle * accelRate * 0.68 * dt);
      }
    } else {
      forwardVel *= Math.exp(-1.55 * dt);
      if (Math.abs(forwardVel) < 0.06) forwardVel = 0;
    }
  } else {
    const airDrag = Math.exp(-0.14 * dt);
    forwardVel *= airDrag;
    lateralVel *= airDrag;
  }

  // Rhythmic flat-tire vibration & rim-wobble oscillation proportional to speed
  let oscPitch = 0;
  let oscRoll = 0;
  let oscYaw = 0;
  if (flat > 0 && car.grounded && !onRoofNow && totalHorizSpeed > 1.2) {
    const phase = (car.tireOscPhase ?? 0) + totalHorizSpeed * 3.1 * dt;
    car.tireOscPhase = phase;
    const wobAmp = Math.min(1.0, totalHorizSpeed / 12) * (0.65 + flat * 0.25);
    const thump = Math.sin(phase);
    const pullSign = ((flatFL || flatRL) ? 1 : 0) - ((flatFR || flatRR) ? 1 : 0);
    oscRoll = thump * 0.048 * wobAmp * (pullSign || 1);
    oscPitch = Math.cos(phase * 1.15) * 0.032 * wobAmp;
    // Continuous flat-tire pull grows dangerously at medium/high speed
    oscYaw = pullSign * (0.28 + 0.16 * flat) * wobAmp;
    if (flat >= 2 && totalHorizSpeed > 7.5 && Math.abs(lateralVel) > 2.6) {
      // Two+ flats + sideways slide = rim digs in and trips the car into a rollover!
      const tripSign = Math.sign(lateralVel || -pullSign || 1);
      rollRate -= tripSign * (1.8 + totalHorizSpeed * 0.12) * dt;
    }
  }

  // Smooth steering angle + flat-tire pull bias
  const pullSide = ((flatFL || flatRL) ? 1 : 0) - ((flatFR || flatRR) ? 1 : 0);
  const flatPull =
    pullSide * (0.16 + Math.min(0.14, (totalHorizSpeed / 18) * 0.14)) +
    (blowoutActive ? (car.tireBlowoutDir ?? 0) * 0.26 : 0);
  const targetSteer = onRoofNow ? 0 : steerInput * 0.56 + (Math.abs(forwardVel) > 1.2 ? flatPull : 0);
  car.steerAngle += (targetSteer - car.steerAngle) * (1 - Math.exp(-11.5 * dt));

  // Turn rate & powerslide yaw boost + persistent rigid-body yawRate (PIT spins / corner clips / fishtails)
  const speedRatio = Math.min(1, totalHorizSpeed / 4.0);
  const reverseFactor = forwardVel >= -0.2 ? 1 : -1;
  const driftYawBoost = input.handbrakeHeld || blowoutActive || burning ? 1.32 : 1.0;
  const airSteerAuthority = car.grounded && !onRoofNow ? 1.0 : 0.08;

  // World momentum BEFORE applying this step's yaw rotation
  const preYawVx = fwdX * forwardVel + rightX * lateralVel;
  const preYawVz = fwdZ * forwardVel + rightZ * lateralVel;

  // Rear flats destabilize yaw (fishtailing) at speed
  if (rearFlats > 0 && car.grounded && totalHorizSpeed > 4.5) {
    yawRate += (Math.sign(lateralVel || pullSide || 1) * -0.45 * rearFlats * Math.min(1, totalHorizSpeed / 14)) * dt;
  }

  const steerYawVel = car.steerAngle * 3.05 * speedRatio * reverseFactor * driftYawBoost * airSteerAuthority;
  car.yaw += (steerYawVel + yawRate + oscYaw * (car.grounded ? 1 : 0.2)) * dt;

  // Damp yaw angular velocity (tires resist spinning strongly when healthy & grounded)
  const yawDampRate = !car.grounded
    ? 0.65
    : onRoofNow
    ? 1.15
    : input.handbrakeHeld || blowoutActive || burning || flat >= 2
    ? 1.9
    : 5.8;
  yawRate *= Math.exp(-yawDampRate * dt);
  if (Math.abs(yawRate) < 0.01) yawRate = 0;

  // Updated car basis after steering/yaw rotation
  const newFwdX = -Math.sin(car.yaw);
  const newFwdZ = -Math.cos(car.yaw);
  const newRightX = Math.cos(car.yaw);
  const newRightZ = -Math.sin(car.yaw);

  if (car.grounded) {
    let postFwd = preYawVx * newFwdX + preYawVz * newFwdZ;
    let postLat = preYawVx * newRightX + preYawVz * newRightZ;

    const isDriftingCmd = input.handbrakeHeld && (Math.hypot(postFwd, postLat) > 2.4 || Math.abs(steerInput) > 0.08);
    if (!isDriftingCmd && !blowoutActive && !burning && !onRoofNow && flat === 0 && Math.abs(postFwd) > 0.5 && Math.abs(yawRate) < 0.4) {
      const totalBefore = Math.hypot(preYawVx, preYawVz);
      postFwd = Math.sign(postFwd) * Math.min(maxSpeed, totalBefore);
    }

    // Tire lateral grip drops sharply during drift, blowout, flat tires, or inverted sliding
    const baseGrip = onRoofNow
      ? 0.85
      : isDriftingCmd || burning
      ? 2.2
      : blowoutActive
      ? 2.4
      : 12.0;
    const flatGripScale = Math.max(0.24, 1 - 0.22 * frontFlats - 0.38 * rearFlats);
    const lateralGrip = baseGrip * flatGripScale;
    postLat *= Math.exp(-lateralGrip * dt);
    if (Math.abs(postLat) < 0.03) postLat = 0;

    if (isDriftingCmd && throttle > 0.1) {
      postFwd = Math.min(maxSpeed * 0.88, postFwd + 6.8 * dt);
    }

    forwardVel = postFwd;
    lateralVel = postLat;
    car.vx = newFwdX * forwardVel + newRightX * lateralVel;
    car.vz = newFwdZ * forwardVel + newRightZ * lateralVel;
  } else {
    car.vx = preYawVx;
    car.vz = preYawVz;
  }

  car.speed = forwardVel;
  car.driftAngle = Math.atan2(lateralVel, Math.max(2.5, Math.abs(forwardVel)));
  car.drifting =
    car.grounded &&
    !onRoofNow &&
    ((input.handbrakeHeld && totalHorizSpeed > 3.0 && Math.abs(steerInput) > 0.08) ||
      (blowoutActive && totalHorizSpeed > 3.2) ||
      (burning && totalHorizSpeed > 3.0) ||
      (flat >= 2 && totalHorizSpeed > 4.0) ||
      Math.abs(lateralVel) > 2.0);

  // Scripted rollover progress helper for burning / high-speed blowout starts
  if ((burning || blowoutActive) && (car.burnRollTarget ?? 0) !== 0 && totalHorizSpeed > 1.0) {
    const cur = car.burnRollAngle ?? 0;
    const tgt = car.burnRollTarget ?? 0;
    const rate = car.burnRollRate ?? 0;
    if (Math.abs(cur) < Math.abs(tgt)) {
      const next = cur + rate * dt;
      car.burnRollAngle = Math.abs(next) >= Math.abs(tgt) ? tgt : next;
      // Inject matching real rollRate if rollAngle is still lagging behind
      if (Math.abs(rollRate) < Math.abs(rate) * 0.6) {
        rollRate += (rate - rollRate) * Math.min(1, 5.5 * dt);
      }
    }
  }

  // Integrate full 3D pitch & roll angular velocity (damp hard when settled upside-down to stop jitter)
  if (onRoofNow && car.grounded && Math.abs(car.vy) < 0.5) {
    pitchRate *= Math.exp(-12 * dt);
    rollRate *= Math.exp(-12 * dt);
    if (Math.abs(pitchRate) < 0.08) pitchRate = 0;
    if (Math.abs(rollRate) < 0.08) rollRate = 0;
  } else if (isTumbling || Math.abs(rollRate) > 0.05 || Math.abs(pitchRate) > 0.05) {
    pitchAngle += pitchRate * dt;
    rollAngle += rollRate * dt;

    // Gentle aerodynamic damping while airborne, heavier scraping damping on ground
    const angAirDamp = car.grounded ? Math.exp(-4.2 * dt) : Math.exp(-0.28 * dt);
    pitchRate *= angAirDamp;
    rollRate *= angAirDamp;
    if (Math.abs(pitchRate) < 0.02) pitchRate = 0;
    if (Math.abs(rollRate) < 0.02) rollRate = 0;
  }

  // Suspension pitch/roll feel (including flat-tire sag, blowout jolt & oscillation)
  const targetPitch = car.grounded && !onRoofNow
    ? throttle * 0.042 - (car.braking && forwardVel > 1 ? 0.062 : 0) + ((flatFL || flatFR ? -0.032 : 0) + (flatRL || flatRR ? 0.032 : 0)) + oscPitch
    : 0;
  const driftRollExtra = car.drifting ? -Math.sign(lateralVel || -steerInput) * 0.055 : 0;
  // +roll lowers left side (-X), -roll lowers right side (+X) in Three.js Euler 'XYZ'
  const flatRollBias = ((flatFL || flatRL) ? 0.055 : 0) - ((flatFR || flatRR) ? 0.055 : 0);
  const baseTargetRoll = car.grounded && !onRoofNow
    ? -car.steerAngle * speedRatio * 0.11 + driftRollExtra + flatRollBias + oscRoll
    : 0;

  car.pitchTilt += (targetPitch - car.pitchTilt) * (1 - Math.exp(-9 * dt));
  if (isTumbling) {
    // Track full 3D rollAngle on rollTilt for seamless backwards compatibility & HUD/wreck checks
    car.rollTilt = rollAngle;
  } else {
    const desiredRoll = baseTargetRoll + (car.burnRollAngle ?? 0);
    car.rollTilt += (desiredRoll - car.rollTilt) * (1 - Math.exp((burning || blowoutActive ? -7.0 : -8.5) * dt));
    if (Math.abs(car.groundRoll ?? 0) < 0.02) {
      rollAngle += (car.rollTilt - rollAngle) * (1 - Math.exp(-10 * dt));
    }
  }

  // Track complete half-flips for effects/stats
  const totalTiltFlips = Math.floor(Math.abs(rollAngle) / Math.PI) + Math.floor(Math.abs(pitchAngle) / Math.PI);
  if (totalTiltFlips > (car.flipCount ?? 0)) {
    car.flipCount = totalTiltFlips;
  }

  // Recover landing suspension spring offset back to 0
  car.suspensionOffset *= Math.exp(-9.5 * dt);
  if (Math.abs(car.suspensionOffset) < 0.002) car.suspensionOffset = 0;

  car.x += car.vx * dt;
  car.z += car.vz * dt;
  if (!onRoofNow) {
    car.wheelSpin += (car.speed / 0.36) * dt * (car.grounded ? 1 : 0.55);
  }

  // World perimeter bounds (inelastic crumple bounce + accurate bumper contact point)
  const padC = 2.3;
  const bumperReach = (nx: number, nz: number) =>
    CAR_HALF_L * Math.abs(nx * newFwdX + nz * newFwdZ) + CAR_HALF_W * Math.abs(nx * newRightX + nz * newRightZ);
  if (car.x < WORLD_BOUNDS.minX + padC) {
    const vn = -car.vx;
    car.x = WORLD_BOUNDS.minX + padC;
    car.vx = Math.abs(car.vx) * 0.14;
    collided = true;
    if (vn > wallImpactSpeed) {
      wallImpactSpeed = vn; wallNX = 1; wallNZ = 0;
      const r = bumperReach(1, 0);
      wallPointX = car.x - r; wallPointZ = car.z;
    }
  }
  if (car.x > WORLD_BOUNDS.maxX - padC) {
    const vn = car.vx;
    car.x = WORLD_BOUNDS.maxX - padC;
    car.vx = -Math.abs(car.vx) * 0.14;
    collided = true;
    if (vn > wallImpactSpeed) {
      wallImpactSpeed = vn; wallNX = -1; wallNZ = 0;
      const r = bumperReach(-1, 0);
      wallPointX = car.x + r; wallPointZ = car.z;
    }
  }
  if (car.z < WORLD_BOUNDS.minZ + padC) {
    const vn = -car.vz;
    car.z = WORLD_BOUNDS.minZ + padC;
    car.vz = Math.abs(car.vz) * 0.14;
    collided = true;
    if (vn > wallImpactSpeed) {
      wallImpactSpeed = vn; wallNX = 0; wallNZ = 1;
      const r = bumperReach(0, 1);
      wallPointX = car.x; wallPointZ = car.z - r;
    }
  }
  if (car.z > WORLD_BOUNDS.maxZ - padC) {
    const vn = car.vz;
    car.z = WORLD_BOUNDS.maxZ - padC;
    car.vz = -Math.abs(car.vz) * 0.14;
    collided = true;
    if (vn > wallImpactSpeed) {
      wallImpactSpeed = vn; wallNX = 0; wallNZ = -1;
      const r = bumperReach(0, -1);
      wallPointX = car.x; wallPointZ = car.z + r;
    }
  }

  // Ramps, landing rooftops & exact 2D oriented car-vs-box wall collision (zero teleports or giant side gaps)
  const preSupport = sampleCarSupportPlane(car.x, car.z, car.yaw, car.y, boxes, 1.15, car.vx, car.vz);

  for (const box of boxes) {
    // Never horizontally push a car out of a ramp/deck that is actively supporting any of its wheels or center!
    if (preSupport.supportingBoxes.has(box)) continue;
    if (!box.isRamp && car.y >= box.maxY - 0.55) continue;

    // 2D OBB (car) vs AABB (box) Separating Axis Theorem (4 candidate axes)
    const bx = (box.minX + box.maxX) * 0.5;
    const bz = (box.minZ + box.maxZ) * 0.5;
    const bhx = (box.maxX - box.minX) * 0.5;
    const bhz = (box.maxZ - box.minZ) * 0.5;
    const relX = car.x - bx;
    const relZ = car.z - bz;

    const rCarX = CAR_HALF_W * Math.abs(newRightX) + CAR_HALF_L * Math.abs(newFwdX);
    const ovX = rCarX + bhx - Math.abs(relX);
    if (ovX <= 0) continue;

    const rCarZ = CAR_HALF_W * Math.abs(newRightZ) + CAR_HALF_L * Math.abs(newFwdZ);
    const ovZ = rCarZ + bhz - Math.abs(relZ);
    if (ovZ <= 0) continue;

    const dRight = relX * newRightX + relZ * newRightZ;
    const rBoxRight = bhx * Math.abs(newRightX) + bhz * Math.abs(newRightZ);
    const ovRight = CAR_HALF_W + rBoxRight - Math.abs(dRight);
    if (ovRight <= 0) continue;

    const dFwd = relX * newFwdX + relZ * newFwdZ;
    const rBoxFwd = bhx * Math.abs(newFwdX) + bhz * Math.abs(newFwdZ);
    const ovFwd = CAR_HALF_L + rBoxFwd - Math.abs(dFwd);
    if (ovFwd <= 0) continue;

    // Minimum-translation-vector (MTV) pointing out of `box` toward `car`
    let push = ovX;
    let nx = relX >= 0 ? 1 : -1;
    let nz = 0;
    if (ovZ < push) {
      push = ovZ;
      nx = 0;
      nz = relZ >= 0 ? 1 : -1;
    }
    if (ovRight < push) {
      push = ovRight;
      const s = dRight >= 0 ? 1 : -1;
      nx = newRightX * s;
      nz = newRightZ * s;
    }
    if (ovFwd < push) {
      push = ovFwd;
      const s = dFwd >= 0 ? 1 : -1;
      nx = newFwdX * s;
      nz = newFwdZ * s;
    }

    // Estimate exact contact patch by averaging deepest penetrating corners along (-nx, -nz), clamped to box
    let maxDepth = -Infinity;
    const cPts: [number, number, number][] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = car.x + sx * CAR_HALF_W * newRightX + sz * CAR_HALF_L * newFwdX;
        const cz = car.z + sx * CAR_HALF_W * newRightZ + sz * CAR_HALF_L * newFwdZ;
        const depth = -(cx * nx + cz * nz);
        if (depth > maxDepth) maxDepth = depth;
        cPts.push([cx, cz, depth]);
      }
    }
    let sumX = 0;
    let sumZ = 0;
    let cnt = 0;
    for (const [cx, cz, depth] of cPts) {
      if (depth >= maxDepth - 0.14) {
        sumX += Math.max(box.minX, Math.min(box.maxX, cx));
        sumZ += Math.max(box.minZ, Math.min(box.maxZ, cz));
        cnt++;
      }
    }
    const nearX = cnt > 0 ? sumX / cnt : Math.max(box.minX, Math.min(box.maxX, car.x));
    const nearZ = cnt > 0 ? sumZ / cnt : Math.max(box.minZ, Math.min(box.maxZ, car.z));

    // For ramps, ignore contacts at/below the ramp slope surface height at the contact point
    if (box.isRamp) {
      const rampH = getSurfaceHeightOnBox(box, nearX, nearZ);
      if (car.y + 0.55 >= rampH) continue;
    }

    collided = true;
    car.x += nx * push;
    car.z += nz * push;

    const vn = car.vx * nx + car.vz * nz;
    if (vn < 0) {
      const impact = -vn;
      if (impact > wallImpactSpeed) {
        wallImpactSpeed = impact;
        wallNX = nx;
        wallNZ = nz;
        wallPointX = nearX;
        wallPointZ = nearZ;
      }

      // Speed-dependent inelastic restitution: hard crashes crumple instead of bouncing like rubber!
      const restitution = Math.max(0.06, 0.24 - Math.max(0, impact - 4) * 0.015);
      car.vx -= (1 + restitution) * vn * nx;
      car.vz -= (1 + restitution) * vn * nz;

      // Tangent scrape friction
      const tx = -nz;
      const tz = nx;
      const vt = car.vx * tx + car.vz * tz;
      const scrapeFric = Math.min(0.22, impact * 0.014);
      car.vx -= tx * vt * scrapeFric;
      car.vz -= tz * vt * scrapeFric;

      // Corner/glancing yaw torque & front-impact nose dive / rear lift!
      if (impact > 2.2) {
        const rx = nearX - car.x;
        const rz = nearZ - car.z;
        const wallTorque = rx * (-nz) - rz * (-nx);
        yawRate += Math.max(-4.5, Math.min(4.5, -wallTorque * Math.min(18, impact) * 0.14));
      }

      const headDot = nx * newFwdX + nz * newFwdZ; // negative when wall hits front bumper
      const sideDot = nx * newRightX + nz * newRightZ;
      const headOn = Math.abs(headDot);
      const sideHit = Math.abs(sideDot);
      if (impact > 3.2) {
        const hitSign = headDot < 0 ? -1 : 1;
        pitchRate += hitSign * headOn * Math.min(1.6, impact * 0.085);
        const sideSign = sideDot < 0 ? 1 : -1;
        rollRate += sideSign * sideHit * Math.min(1.6, impact * 0.085);
        car.suspensionOffset = -Math.min(0.18, impact * 0.012);
      }
      // Project dent point forward onto actual outer bumper/door face for accurate crumpling
      if (impact > wallImpactSpeed * 0.99 && wallNX === nx && wallNZ === nz) {
        const reach = bumperReach(nx, nz);
        wallPointX = car.x - nx * reach;
        wallPointZ = car.z - nz * reach;
      }
    }
    car.speed = car.vx * newFwdX + car.vz * newFwdZ;
  }

  // Re-sample support plane at post-wall position so groundY/tilt match final frame position
  const support = collided
    ? sampleCarSupportPlane(car.x, car.z, car.yaw, car.y, boxes, 1.15, car.vx, car.vz)
    : preSupport;
  const groundY = support.groundY;
  const activeRamp: StaticBox | null = support.activeRamp;
  const groundPitch = support.onSlope ? support.slopePitch : 0;
  const groundRoll = support.onSlope ? support.slopeRoll : 0;

  // Natural gravity slide if CG has crossed past a ramp/platform lip while overhanging
  if (support.overhangSlideFwd !== 0 && (car.grounded || car.y <= groundY + 0.45) && !isTumbling) {
    const slideAcc = CAR_GRAVITY * 0.52 * support.overhangSlideFwd;
    car.vx += newFwdX * slideAcc * dt;
    car.vz += newFwdZ * slideAcc * dt;
    car.speed = car.vx * newFwdX + car.vz * newFwdZ;
  }

  // Glitch-free 4-wheel ramp/edge tracking + seamless parabolic lip launch
  if (activeRamp && support.onSlope && car.y <= groundY + 0.32 && !isTumbling) {
    const { upX, upZ, slope } = getRampUphillInfo(activeRamp);
    const velAlongRamp = car.vx * upX + car.vz * upZ;
    car.y = groundY;
    car.vy = 0;
    car.grounded = true;
    car.airTime = 0;
    car.wasOnRamp = true;
    car.lastRampVy = velAlongRamp > 1.5 ? velAlongRamp * slope * 1.32 : 0;

    // Orient both pitch AND roll directly to the real 4-wheel support plane (flush on ramp & realistic weight tilt on edges!)
    const planeBlend = 1 - Math.exp(-16 * dt);
    pitchAngle += (groundPitch - pitchAngle) * planeBlend;
    rollAngle += (groundRoll - rollAngle) * planeBlend;
    pitchRate *= Math.exp(-10 * dt);
    rollRate *= Math.exp(-10 * dt);
    car.airPitch = pitchAngle;
  } else {
    if (car.wasOnRamp) {
      car.wasOnRamp = false;
      if (car.lastRampVy > 0.8 && car.y > groundY + 0.02) {
        car.vy = car.lastRampVy;
        car.grounded = false;
      }
      car.lastRampVy = 0;
    }

    if (car.grounded && car.y > groundY + 0.08) {
      car.grounded = false;
    }

    if (!car.grounded || car.y > groundY + 0.02 || car.vy > 0.2) {
      car.grounded = false;
      car.vy -= CAR_GRAVITY * dt;
      car.y += car.vy * dt;
      car.airTime += dt;

      // Preserve smooth launch attitude right after leaving ramp lip, then gently arc toward velocity pitch
      if (Math.abs(pitchRate) < 0.85 && Math.abs(pitchAngle) < 0.65) {
        const targetAirPitch = Math.max(-0.34, Math.min(0.4, car.vy * 0.04));
        const airPitchBlend = car.airTime < 0.18 && car.vy > 0 ? 1.8 : 4.8;
        pitchAngle += (targetAirPitch - pitchAngle) * (1 - Math.exp(-airPitchBlend * dt));
      }

      if (car.y <= groundY) {
        const impactVel = Math.max(0, -car.vy);
        const { isInverted, topTouching } = computeCarBottomOffset(pitchAngle, rollAngle, car.roofCrush ?? 0);

        if (topTouching && (impactVel > 1.6 || totalHorizSpeed > 2.0)) {
          roofContact = true;
          roofImpactSpeed = Math.max(impactVel, totalHorizSpeed * 0.45);
          scrapeIntensity = Math.max(scrapeIntensity, Math.min(1, roofImpactSpeed / 10));
        }

        if (impactVel > 2.2) {
          landedIntensity = Math.min(2.4, impactVel / 4.8);
          car.suspensionOffset = -Math.min(0.28, impactVel * 0.026);
        }

        // Tumbling rebound ONLY on a genuine airborne fall impact (never micro-bounce endlessly on the roof!)
        if (isTumbling && car.airTime > 0.14 && impactVel > 4.0) {
          const bounceRest = isInverted ? 0.18 : 0.24;
          car.vy = Math.max(1.2, impactVel * bounceRest);
          car.y = groundY + 0.02;
          car.grounded = false;

          const bounceDrag = isInverted ? 0.78 : 0.86;
          car.vx *= bounceDrag;
          car.vz *= bounceDrag;
          car.speed = car.vx * newFwdX + car.vz * newFwdZ;

          const latSpd = car.vx * newRightX + car.vz * newRightZ;
          const fwdSpd = car.vx * newFwdX + car.vz * newFwdZ;
          if (Math.abs(rollRate) > 0.8) {
            rollRate = rollRate * 0.64 - latSpd * 0.1;
          }
          if (Math.abs(pitchRate) > 0.8) {
            pitchRate = pitchRate * 0.64 - fwdSpd * 0.08;
          }
          if (impactVel > 5.0 && isInverted) {
            car.roofCrush = Math.min(1, (car.roofCrush ?? 0) + Math.min(0.32, impactVel * 0.025));
          }
        } else {
          car.y = groundY;
          car.vy = 0;
          car.grounded = true;
          car.airTime = 0;
          if (isInverted) {
            // Settle upside down solidly on the crushed roof (zero jitter)
            car.onRoof = true;
            pitchRate *= 0.2;
            rollRate *= 0.2;
            if (impactVel > 3.0) {
              car.roofCrush = Math.min(1, (car.roofCrush ?? 0) + Math.min(0.28, impactVel * 0.024));
            }
          }
        }
      }
    } else {
      car.y = groundY;
      car.vy = 0;
      car.grounded = true;
      car.airTime = 0;

      const { isInverted } = computeCarBottomOffset(pitchAngle, rollAngle, car.roofCrush ?? 0);
      if (isInverted) {
        car.onRoof = true;
        // Settle cleanly & monotonically onto nearest flat PI roof pose with zero angular oscillation
        const targetInvRoll = Math.round(rollAngle / Math.PI) * Math.PI;
        const targetInvPitch = Math.round(pitchAngle / Math.PI) * Math.PI;
        const blend = 1 - Math.exp(-10 * dt);
        rollAngle += (targetInvRoll - rollAngle) * blend;
        pitchAngle += (targetInvPitch - pitchAngle) * blend;
        if (Math.abs(targetInvRoll - rollAngle) < 0.01) rollAngle = targetInvRoll;
        if (Math.abs(targetInvPitch - pitchAngle) < 0.01) pitchAngle = targetInvPitch;
        pitchRate *= Math.exp(-12 * dt);
        rollRate *= Math.exp(-12 * dt);
        if (totalHorizSpeed > 1.5) {
          scrapeIntensity = Math.max(scrapeIntensity, Math.min(1, totalHorizSpeed / 10));
        }
      } else if (Math.abs(rollAngle) > 0.78 && Math.abs(rollAngle) < 2.2) {
        // Resting on side panel smoothly
        car.onRoof = false;
        const targetSide = Math.sign(rollAngle) * (Math.PI * 0.5);
        rollAngle += (targetSide - rollAngle) * (1 - Math.exp(-8 * dt));
        pitchAngle += (0 - pitchAngle) * (1 - Math.exp(-10 * dt));
        pitchRate *= Math.exp(-8 * dt);
        rollRate *= Math.exp(-8 * dt);
        if (totalHorizSpeed > 1.5) {
          scrapeIntensity = Math.max(scrapeIntensity, Math.min(1, totalHorizSpeed / 10));
        }
      } else {
        car.onRoof = false;
        // Settle smoothly onto fitted support plane (flat ground OR corner/edge overhang tilt!)
        const nearestPitch = Math.round(pitchAngle / (Math.PI * 2)) * (Math.PI * 2) + groundPitch;
        const nearestRoll = Math.round(rollAngle / (Math.PI * 2)) * (Math.PI * 2) + groundRoll;
        pitchAngle += (nearestPitch - pitchAngle) * (1 - Math.exp(-12 * dt));
        if (!burning && !blowoutActive) {
          rollAngle += (nearestRoll - rollAngle) * (1 - Math.exp(-10 * dt));
        }
      }
    }
  }

  // Persist 3D state & fitted support plane back to car
  car.groundY = groundY;
  car.groundPitch = car.grounded && support.onSlope ? groundPitch : 0;
  car.groundRoll = car.grounded && support.onSlope ? groundRoll : 0;
  car.yawRate = yawRate;
  car.pitchAngle = pitchAngle;
  car.pitchRate = pitchRate;
  car.rollAngle = rollAngle;
  car.rollRate = rollRate;
  car.airPitch = pitchAngle;
  if (Math.abs(rollAngle) > 0.72 || car.onRoof) {
    car.rollTilt = rollAngle;
  }
  car.roofScrapeIntensity = scrapeIntensity;

  return {
    collided,
    landedIntensity,
    wallImpactSpeed,
    wallNX,
    wallNZ,
    wallPointX,
    wallPointZ,
    roofContact,
    roofImpactSpeed,
    scrapeIntensity,
  };
}

export interface RayHitResult {
  distance: number;
  pointX: number;
  pointY: number;
  pointZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
}

export function raycastAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  maxDist: number
): RayHitResult | null {
  let tmin = 0;
  let tmax = maxDist;
  let hitNx = 0;
  let hitNy = 0;
  let hitNz = 0;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    let nx = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; nx = 1; }
    if (t1 > tmin) { tmin = t1; hitNx = nx; hitNy = 0; hitNz = 0; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    let ny = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; ny = 1; }
    if (t1 > tmin) { tmin = t1; hitNx = 0; hitNy = ny; hitNz = 0; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    let nz = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; nz = 1; }
    if (t1 > tmin) { tmin = t1; hitNx = 0; hitNy = 0; hitNz = nz; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }

  if (tmin <= 0 || tmin > maxDist) return null;

  return {
    distance: tmin,
    pointX: ox + dx * tmin,
    pointY: oy + dy * tmin,
    pointZ: oz + dz * tmin,
    normalX: hitNx,
    normalY: hitNy,
    normalZ: hitNz,
  };
}

export function raycastGround(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number
): RayHitResult | null {
  if (dy >= -1e-6 || oy <= 0) return null;
  const t = -oy / dy;
  if (t <= 0 || t > maxDist) return null;
  const px = ox + dx * t;
  const pz = oz + dz * t;
  if (px < -240 || px > 240 || pz < -280 || pz > 280) return null;
  return {
    distance: t,
    pointX: px,
    pointY: 0,
    pointZ: pz,
    normalX: 0,
    normalY: 1,
    normalZ: 0,
  };
}

export function getPropEffectiveHalfH(p: Pick<PhysicsPropState, 'rx' | 'ry' | 'rz' | 'halfW' | 'halfH' | 'halfD'>): number {
  const cx = Math.cos(p.rx);
  const sx = Math.sin(p.rx);
  const cy = Math.cos(p.ry);
  const sy = Math.sin(p.ry);
  const cz = Math.cos(p.rz);
  const sz = Math.sin(p.rz);
  const r10 = cx * sz + sx * sy * cz;
  const r11 = cx * cz - sx * sy * sz;
  const r12 = -sx * cy;
  return Math.abs(r10) * p.halfW + Math.abs(r11) * p.halfH + Math.abs(r12) * p.halfD;
}

export function applyImpulseToProp(
  prop: PhysicsPropState,
  dirX: number,
  dirY: number,
  dirZ: number,
  impulse: number,
  damage: number
): { explodedNow: boolean } {
  if (prop.exploded) return { explodedNow: false };

  const invMass = 1 / Math.max(0.2, prop.mass);
  prop.vx += dirX * impulse * invMass;
  prop.vy += Math.max(0.35, dirY + 0.42) * impulse * invMass * 0.85;
  prop.vz += dirZ * impulse * invMass;

  // Torque around center-of-mass so props topple and spin in hit direction
  const spinScale = Math.min(8.5, impulse * invMass * 1.15);
  prop.avx = Math.max(-12, Math.min(12, prop.avx + (dirZ * 1.15 - 0.12) * spinScale));
  prop.avy = Math.max(-12, Math.min(12, prop.avy + (dirX * 0.7 - dirZ * 0.7) * spinScale));
  prop.avz = Math.max(-12, Math.min(12, prop.avz + (-dirX * 1.15 + 0.12) * spinScale));

  prop.hp -= damage;
  prop.hitFlash = 0.09;

  if (prop.kind === 'mannequin') {
    prop.hp = Math.max(1, prop.hp);
    prop.respawnTimer = 3.2; // stays ragdolled on floor briefly, then stands up
    if (!prop.ragdoll) {
      prop.ragdoll = {
        headPitch: 0, headRoll: 0, torsoTwist: 0,
        armLPitch: 0, armLRoll: 0, armRPitch: 0, armRRoll: 0,
        legLPitch: 0, legRPitch: 0,
      };
    }
    const r = prop.ragdoll;
    const hitMag = Math.min(1.4, impulse * 0.12);
    r.headPitch = Math.max(-0.9, Math.min(0.9, r.headPitch - dirZ * hitMag * 0.85));
    r.headRoll = Math.max(-0.8, Math.min(0.8, r.headRoll + dirX * hitMag * 0.85));
    r.torsoTwist = Math.max(-0.6, Math.min(0.6, r.torsoTwist + (dirX - dirZ) * hitMag * 0.5));
    r.armLPitch = Math.max(-1.6, Math.min(1.6, r.armLPitch - hitMag * 1.1));
    r.armRPitch = Math.max(-1.6, Math.min(1.6, r.armRPitch + hitMag * 0.9));
    r.armLRoll = -0.35 - hitMag * 0.45;
    r.armRRoll = 0.35 + hitMag * 0.45;
    r.legLPitch = Math.max(-1.2, Math.min(1.2, r.legLPitch + hitMag * 0.75));
    r.legRPitch = Math.max(-1.2, Math.min(1.2, r.legRPitch - hitMag * 0.65));
    return { explodedNow: false };
  }

  if (prop.kind === 'barrel' && prop.hp <= 0) {
    prop.exploded = true;
    prop.respawnTimer = 7.0;
    return { explodedNow: true };
  }

  return { explodedNow: false };
}

export function applyExplosionImpulse(
  originX: number,
  originY: number,
  originZ: number,
  radius: number,
  maxForce: number,
  props: PhysicsPropState[],
  excludeId: string
): string[] {
  const chainExploded: string[] = [];

  for (const p of props) {
    if (p.id === excludeId || p.exploded) continue;
    const dx = p.x - originX;
    const dy = (p.y + p.halfH) - originY;
    const dz = p.z - originZ;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > radius || dist < 0.001) continue;

    const falloff = 1 - dist / radius;
    const force = maxForce * falloff;
    const invD = 1 / dist;
    const res = applyImpulseToProp(
      p,
      dx * invD,
      Math.max(0.45, dy * invD + 0.55),
      dz * invD,
      force,
      p.kind === 'barrel' ? 120 * falloff : 30 * falloff
    );
    if (res.explodedNow) {
      chainExploded.push(p.id);
    }
  }

  return chainExploded;
}

export function stepDynamicProps(
  props: PhysicsPropState[],
  boxes: StaticBox[],
  car: CarState,
  dt: number,
  extraCars: CarState[] = []
): { carHitProp: boolean } {
  let carHitProp = false;
  const cars = [car, ...extraCars];

  for (const p of props) {
    if (p.hitFlash > 0) {
      p.hitFlash = Math.max(0, p.hitFlash - dt);
    }

    if (p.exploded) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        p.exploded = false;
        p.hp = p.maxHp;
        p.x = p.spawnX;
        p.y = p.spawnY;
        p.z = p.spawnZ;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.rx = 0;
        p.ry = 0;
        p.rz = 0;
        p.avx = 0;
        p.avy = 0;
        p.avz = 0;
      }
      continue;
    }

    // Mannequins stand back up cleanly at their spawn once settled
    if (p.kind === 'mannequin' && p.respawnTimer > 0) {
      p.respawnTimer -= dt;
      const still =
        Math.hypot(p.vx, p.vz) < 0.25 &&
        Math.abs(p.vy) < 0.3 &&
        Math.hypot(p.avx, p.avy, p.avz) < 0.4;
      if ((p.respawnTimer <= 0 && still) || p.respawnTimer <= -6) {
        p.respawnTimer = 0;
        p.hp = p.maxHp;
        p.x = p.spawnX;
        p.y = p.spawnY;
        p.z = p.spawnZ;
        p.vx = 0; p.vy = 0; p.vz = 0;
        p.rx = 0; p.ry = 0; p.rz = 0;
        p.avx = 0; p.avy = 0; p.avz = 0;
        if (p.ragdoll) {
          p.ragdoll.headPitch = 0; p.ragdoll.headRoll = 0; p.ragdoll.torsoTwist = 0;
          p.ragdoll.armLPitch = 0; p.ragdoll.armLRoll = 0; p.ragdoll.armRPitch = 0; p.ragdoll.armRRoll = 0;
          p.ragdoll.legLPitch = 0; p.ragdoll.legRPitch = 0;
        }
      }
    }

    // Gravity (clamped terminal velocity prevents floor tunneling)
    p.vy = Math.max(-28, p.vy - GRAVITY * dt);

    // Integrate
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.rx += p.avx * dt;
    p.ry += p.avy * dt;
    p.rz += p.avz * dt;

    // World bounds bounce
    const padD = Math.max(p.halfW, p.halfD) + 0.5;
    if (p.x < WORLD_BOUNDS.minX + padD) { p.x = WORLD_BOUNDS.minX + padD; p.vx = Math.abs(p.vx) * 0.5; }
    if (p.x > WORLD_BOUNDS.maxX - padD) { p.x = WORLD_BOUNDS.maxX - padD; p.vx = -Math.abs(p.vx) * 0.5; }
    if (p.z < WORLD_BOUNDS.minZ + padD) { p.z = WORLD_BOUNDS.minZ + padD; p.vz = Math.abs(p.vz) * 0.5; }
    if (p.z > WORLD_BOUNDS.maxZ - padD) { p.z = WORLD_BOUNDS.maxZ - padD; p.vz = -Math.abs(p.vz) * 0.5; }

    // Floor & static platform support (using center-of-mass rotated extent so props NEVER sink!)
    const effHalfH = getPropEffectiveHalfH(p);
    const rad = Math.max(p.halfW, p.halfD);
    let floorY = 0;

    for (const box of boxes) {
      const nearX = Math.max(box.minX, Math.min(box.maxX, p.x));
      const nearZ = Math.max(box.minZ, Math.min(box.maxZ, p.z));
      const dx = p.x - nearX;
      const dz = p.z - nearZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= rad * rad) continue;

      const top = box.isRamp ? getSurfaceHeightOnBox(box, p.x, p.z) : box.maxY;
      if (p.y >= top - 0.35 && p.x >= box.minX - 0.15 && p.x <= box.maxX + 0.15 && p.z >= box.minZ - 0.15 && p.z <= box.maxZ + 0.15) {
        if (top > floorY) floorY = top;
      } else if (p.y + effHalfH * 2 > box.minY && p.y < top - 0.1) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          p.x += nx * (rad - dist);
          p.z += nz * (rad - dist);
          const dot = p.vx * nx + p.vz * nz;
          if (dot < 0) {
            p.vx -= 1.42 * dot * nx;
            p.vz -= 1.42 * dot * nz;
            p.avx += nz * dot * 1.4;
            p.avz -= nx * dot * 1.4;
          }
        }
      }
    }

    const onGround = p.y <= floorY;
    if (onGround) {
      p.y = floorY;
      const restitution = p.kind === 'cardboard' ? 0.24 : p.kind === 'cone' ? 0.34 : 0.28;
      if (p.vy < -1.5) {
        const impact = -p.vy;
        p.vy = impact * restitution;
        // Ground contact converts vertical bounce into realistic slight roll/tumble
        p.avx += (p.vz * 0.35 - p.avx * 0.25);
        p.avz += (-p.vx * 0.35 - p.avz * 0.25);
        if (p.kind === 'mannequin' && p.ragdoll) {
          const jolt = Math.min(0.65, impact * 0.08);
          p.ragdoll.headPitch = Math.max(-0.95, Math.min(0.95, p.ragdoll.headPitch + (Math.random() - 0.5) * jolt));
          p.ragdoll.armLPitch = Math.max(-1.6, Math.min(1.6, p.ragdoll.armLPitch + (Math.random() - 0.5) * jolt * 1.5));
          p.ragdoll.armRPitch = Math.max(-1.6, Math.min(1.6, p.ragdoll.armRPitch + (Math.random() - 0.5) * jolt * 1.5));
          p.ragdoll.legLPitch = Math.max(-1.2, Math.min(1.2, p.ragdoll.legLPitch + (Math.random() - 0.5) * jolt));
          p.ragdoll.legRPitch = Math.max(-1.2, Math.min(1.2, p.ragdoll.legRPitch + (Math.random() - 0.5) * jolt));
        }
      } else {
        p.vy = 0;
      }

      const linDamp = Math.exp((p.kind === 'barrel' ? -4.8 : -6.8) * dt);
      const angDamp = Math.exp(-7.2 * dt);
      p.vx *= linDamp;
      p.vz *= linDamp;
      p.avx *= angDamp;
      p.avy *= angDamp;
      p.avz *= angDamp;

      // Realistic rigid-body settling onto flat faces (NO popping knocked-over boxes back upright!)
      const horizSpeed = Math.hypot(p.vx, p.vz);
      const angSpeed = Math.hypot(p.avx, p.avz);
      if (horizSpeed < 0.75 && angSpeed < 2.2) {
        const settleRate = 1 - Math.exp(-9.5 * dt);
        if (p.kind === 'crate' || p.kind === 'cardboard') {
          const snap90 = (a: number) => Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
          p.rx += (snap90(p.rx) - p.rx) * settleRate;
          p.rz += (snap90(p.rz) - p.rz) * settleRate;
        } else if (p.kind === 'barrel' || p.kind === 'trashcan' || p.kind === 'cone') {
          const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
          const rxW = wrapAngle(p.rx);
          const rzW = wrapAngle(p.rz);
          const tiltMag = Math.hypot(rxW, rzW);
          if (tiltMag > 0.58) {
            // Tipped past balance angle -> fall onto side cleanly!
            const targetRx = Math.abs(rxW) >= Math.abs(rzW) ? Math.sign(rxW || 1) * (Math.PI / 2) : 0;
            const targetRz = Math.abs(rzW) > Math.abs(rxW) ? Math.sign(rzW || 1) * (Math.PI / 2) : 0;
            p.rx += (targetRx - rxW) * settleRate;
            p.rz += (targetRz - rzW) * settleRate;
          } else {
            p.rx += (0 - rxW) * settleRate;
            p.rz += (0 - rzW) * settleRate;
          }
        } else if (p.kind === 'mannequin' || p.kind === 'target') {
          const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
          const rxW = wrapAngle(p.rx);
          const rzW = wrapAngle(p.rz);
          if (Math.hypot(rxW, rzW) > 0.42 || p.respawnTimer > 0) {
            const targetRx = Math.abs(rxW) >= Math.abs(rzW) ? Math.sign(rxW || 1) * (Math.PI / 2) : 0;
            const targetRz = Math.abs(rzW) > Math.abs(rxW) ? Math.sign(rzW || 1) * (Math.PI / 2) : 0;
            p.rx += (targetRx - rxW) * settleRate;
            p.rz += (targetRz - rzW) * settleRate;
          } else {
            p.rx += (0 - rxW) * settleRate;
            p.rz += (0 - rzW) * settleRate;
          }
        }
      }
    } else {
      const airDrag = Math.exp(-0.35 * dt);
      p.vx *= airDrag;
      p.vz *= airDrag;
    }

    // Articulated ragdoll limb settling/flailing for mannequins
    if (p.kind === 'mannequin' && p.ragdoll) {
      const r = p.ragdoll;
      const limbBlend = 1 - Math.exp((onGround ? -5.5 : -2.5) * dt);
      if (!onGround) {
        r.armLPitch += (p.avx * 0.18 - r.armLPitch) * limbBlend;
        r.armRPitch += (-p.avx * 0.18 - r.armRPitch) * limbBlend;
        r.armLRoll += (-0.75 - r.armLRoll) * limbBlend;
        r.armRRoll += (0.75 - r.armRRoll) * limbBlend;
        r.legLPitch += (p.avx * 0.14 - r.legLPitch) * limbBlend;
        r.legRPitch += (-p.avx * 0.14 - r.legRPitch) * limbBlend;
      } else {
        // Splayed pose on floor until stand-up
        const sprawl = p.respawnTimer > 0 ? 1 : 0;
        r.headPitch += (0.28 * sprawl - r.headPitch) * limbBlend;
        r.headRoll += (0.22 * sprawl - r.headRoll) * limbBlend;
        r.torsoTwist += (0.18 * sprawl - r.torsoTwist) * limbBlend;
        r.armLRoll += (-0.55 * sprawl - r.armLRoll) * limbBlend;
        r.armRRoll += (0.55 * sprawl - r.armRRoll) * limbBlend;
        r.armLPitch += (0.45 * sprawl - r.armLPitch) * limbBlend;
        r.armRPitch += (-0.32 * sprawl - r.armRPitch) * limbBlend;
        r.legLPitch += (0.24 * sprawl - r.legLPitch) * limbBlend;
        r.legRPitch += (-0.18 * sprawl - r.legRPitch) * limbBlend;
      }
    }

    // Car <-> Prop collision (player car and any extra cars such as the police)
    for (const c of cars) {
      const cFwdX = -Math.sin(c.yaw);
      const cFwdZ = -Math.cos(c.yaw);
      const cAbsSpeed = Math.abs(c.speed);
      const dxCar = p.x - c.x;
      const dzCar = p.z - c.z;
      const distCar = Math.hypot(dxCar, dzCar);
      const combinedRad = 1.5 + rad;
      if (distCar < combinedRad && Math.abs(p.y - c.y) < 1.65) {
        carHitProp = true;
        const nx = distCar > 0.001 ? dxCar / distCar : cFwdX;
        const nz = distCar > 0.001 ? dzCar / distCar : cFwdZ;
        p.x += nx * (combinedRad - distCar);
        p.z += nz * (combinedRad - distCar);
        const hitForce = Math.max(4.5, cAbsSpeed * 1.45);
        p.vx += (nx * 0.65 + cFwdX * Math.sign(c.speed || 1) * 0.55) * hitForce;
        p.vy += Math.min(8.5, 2.4 + cAbsSpeed * 0.38);
        p.vz += (nz * 0.65 + cFwdZ * Math.sign(c.speed || 1) * 0.55) * hitForce;
        p.avx = Math.max(-11, Math.min(11, p.avx + (Math.random() - 0.5) * hitForce));
        p.avy = Math.max(-11, Math.min(11, p.avy + (Math.random() - 0.5) * hitForce));
        p.avz = Math.max(-11, Math.min(11, p.avz + (Math.random() - 0.5) * hitForce));
        p.hitFlash = 0.08;
        if (p.kind === 'mannequin') {
          p.respawnTimer = 3.2;
          if (!p.ragdoll) {
            p.ragdoll = {
              headPitch: -0.5, headRoll: 0.4, torsoTwist: 0.3,
              armLPitch: -1.1, armLRoll: -0.8, armRPitch: 0.9, armRRoll: 0.8,
              legLPitch: 0.7, legRPitch: -0.6,
            };
          }
        }
      }
    }

    p.y = Math.max(0, p.y);
  }

  // Prop <-> Prop separation + center-of-mass stacking & realistic overhang toppling
  const suppCount = new Int32Array(props.length);
  const suppSumX = new Float64Array(props.length);
  const suppSumZ = new Float64Array(props.length);
  const suppVelX = new Float64Array(props.length);
  const suppVelZ = new Float64Array(props.length);

  for (let i = 0; i < props.length; i++) {
    const a = props[i];
    if (a.exploded) continue;
    for (let j = i + 1; j < props.length; j++) {
      const b = props[j];
      if (b.exploded) continue;

      const dx = b.x - a.x;
      const minXSep = a.halfW + b.halfW;
      if (Math.abs(dx) >= minXSep) continue;
      const dz = b.z - a.z;
      const minZSep = a.halfD + b.halfD;
      if (Math.abs(dz) >= minZSep) continue;

      const aTop = a.y + getPropEffectiveHalfH(a) * 2;
      const bTop = b.y + getPropEffectiveHalfH(b) * 2;

      const bCanRestOnA =
        b.y >= aTop - 0.22 &&
        b.y <= aTop + 0.12 &&
        b.vy <= 0.2 &&
        Math.abs(dx) < a.halfW * 0.9 + b.halfW * 0.3 &&
        Math.abs(dz) < a.halfD * 0.9 + b.halfD * 0.3;

      const aCanRestOnB =
        a.y >= bTop - 0.22 &&
        a.y <= bTop + 0.12 &&
        a.vy <= 0.2 &&
        Math.abs(dx) < b.halfW * 0.9 + a.halfW * 0.3 &&
        Math.abs(dz) < b.halfD * 0.9 + a.halfD * 0.3;

      if (bCanRestOnA) {
        b.y = Math.max(0, aTop);
        b.vy = 0;
        suppCount[j] += 1;
        suppSumX[j] += a.x;
        suppSumZ[j] += a.z;
        suppVelX[j] += a.vx;
        suppVelZ[j] += a.vz;
      } else if (aCanRestOnB) {
        a.y = Math.max(0, bTop);
        a.vy = 0;
        suppCount[i] += 1;
        suppSumX[i] += b.x;
        suppSumZ[i] += b.z;
        suppVelX[i] += b.vx;
        suppVelZ[i] += b.vz;
      } else if (a.y < bTop - 0.15 && b.y < aTop - 0.15) {
        const dist = Math.hypot(dx, dz) || 0.01;
        const overlap = Math.min(minXSep - Math.abs(dx), minZSep - Math.abs(dz));
        const invA = 1 / Math.max(0.25, a.mass);
        const invB = 1 / Math.max(0.25, b.mass);
        const invSum = invA + invB;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * overlap * (invA / invSum);
        a.z -= nz * overlap * (invA / invSum);
        b.x += nx * overlap * (invB / invSum);
        b.z += nz * overlap * (invB / invSum);
        const relVx = a.vx - b.vx;
        const relVz = a.vz - b.vz;
        const sepVel = relVx * nx + relVz * nz;
        if (sepVel > 0) {
          const jImp = (1.35 * sepVel) / invSum;
          a.vx -= jImp * invA * nx;
          a.vz -= jImp * invA * nz;
          b.vx += jImp * invB * nx;
          b.vz += jImp * invB * nz;
          a.avz += nx * sepVel * 0.9;
          a.avx -= nz * sepVel * 0.9;
          b.avz -= nx * sepVel * 0.9;
          b.avx += nz * sepVel * 0.9;
        }
      }
    }
    a.y = Math.max(0, a.y);
  }

  // Apply net support friction, stack damping, and single-sided overhang toppling once per supported prop
  const suppDamp = 1 - Math.exp(-8 * dt);
  const stackAngDamp = Math.exp(-9 * dt);
  for (let i = 0; i < props.length; i++) {
    const sc = suppCount[i];
    if (sc === 0) continue;
    const p = props[i];
    const avgVx = suppVelX[i] / sc;
    const avgVz = suppVelZ[i] / sc;
    p.vx += (avgVx - p.vx) * suppDamp * 0.72;
    p.vz += (avgVz - p.vz) * suppDamp * 0.72;

    const offX = p.x - suppSumX[i] / sc;
    const offZ = p.z - suppSumZ[i] / sc;
    const overhangX = Math.abs(offX) > p.halfW * 0.58;
    const overhangZ = Math.abs(offZ) > p.halfD * 0.58;

    if (overhangX) {
      p.avz -= Math.sign(offX) * 5.2 * dt;
      p.vx += Math.sign(offX) * 1.6 * dt;
    }
    if (overhangZ) {
      p.avx += Math.sign(offZ) * 5.2 * dt;
      p.vz += Math.sign(offZ) * 1.6 * dt;
    }
    if (!overhangX && !overhangZ) {
      p.avx *= stackAngDamp;
      p.avy *= stackAngDamp;
      p.avz *= stackAngDamp;
      if (Math.hypot(p.vx, p.vz) < 0.45 && Math.hypot(p.avx, p.avz) < 1.2) {
        const snapRate = 1 - Math.exp(-10 * dt);
        const snap90 = (a: number) => Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
        p.rx += (snap90(p.rx) - p.rx) * snapRate;
        p.rz += (snap90(p.rz) - p.rz) * snapRate;
      }
    }
  }

  return { carHitProp };
}

// Cars are oriented boxes (SAT). Impulse uses both masses so the heavier car shoves the lighter one.
export interface CarContact {
  nx: number; // unit normal from car a toward car b
  nz: number;
  impact: number; // closing speed along the normal
  pax: number; // contact point on a's surface
  paz: number;
  pbx: number; // contact point on b's surface
  pbz: number;
}

export interface CarPairResult {
  collided: boolean;
  impact: number;
  contact?: CarContact;
}

function carAxes(c: CarState) {
  return {
    fx: -Math.sin(c.yaw),
    fz: -Math.cos(c.yaw),
    rx: Math.cos(c.yaw),
    rz: -Math.sin(c.yaw),
  };
}

export function resolveCarPair(a: CarState, b: CarState, massA = 1, massB = 1): CarPairResult {
  if (Math.abs(a.y - b.y) > 1.35) return { collided: false, impact: 0 };
  const A = carAxes(a);
  const B = carAxes(b);
  const cdx = b.x - a.x;
  const cdz = b.z - a.z;
  const axes = [
    { x: A.fx, z: A.fz },
    { x: A.rx, z: A.rz },
    { x: B.fx, z: B.fz },
    { x: B.rx, z: B.rz },
  ];
  let minPen = Infinity;
  let nx = 0;
  let nz = 0;
  for (const ax of axes) {
    const ra = CAR_HALF_L * Math.abs(A.fx * ax.x + A.fz * ax.z) + CAR_HALF_W * Math.abs(A.rx * ax.x + A.rz * ax.z);
    const rb = CAR_HALF_L * Math.abs(B.fx * ax.x + B.fz * ax.z) + CAR_HALF_W * Math.abs(B.rx * ax.x + B.rz * ax.z);
    const dist = cdx * ax.x + cdz * ax.z;
    const pen = ra + rb - Math.abs(dist);
    if (pen <= 0) return { collided: false, impact: 0 };
    if (pen < minPen) {
      minPen = pen;
      const sgn = dist >= 0 ? 1 : -1;
      nx = ax.x * sgn;
      nz = ax.z * sgn;
    }
  }

  // Contact points: where each box's surface faces the other one along the normal
  const ra = CAR_HALF_L * Math.abs(A.fx * nx + A.fz * nz) + CAR_HALF_W * Math.abs(A.rx * nx + A.rz * nz);
  const rb = CAR_HALF_L * Math.abs(B.fx * nx + B.fz * nz) + CAR_HALF_W * Math.abs(B.rx * nx + B.rz * nz);
  const contact0 = { pax: a.x + nx * ra, paz: a.z + nz * ra, pbx: b.x - nx * rb, pbz: b.z - nz * rb };
  const midX = (contact0.pax + contact0.pbx) * 0.5;
  const midZ = (contact0.paz + contact0.pbz) * 0.5;

  // Separate in proportion to mass: the lighter car moves more
  const total = massA + massB;
  a.x -= nx * minPen * (massB / total);
  a.z -= nz * minPen * (massB / total);
  b.x += nx * minPen * (massA / total);
  b.z += nz * minPen * (massA / total);

  // Relative velocity along contact normal (including rotational lever-arm contributions)
  const rAx = midX - a.x;
  const rAz = midZ - a.z;
  const rBx = midX - b.x;
  const rBz = midZ - b.z;
  const yawRateA = a.yawRate ?? 0;
  const yawRateB = b.yawRate ?? 0;

  // Velocity at contact point: v + omega x r (in XZ, omega=+Y -> vx += w*rz, vz -= w*rx)
  const vAcx = a.vx + yawRateA * rAz;
  const vAcz = a.vz - yawRateA * rAx;
  const vBcx = b.vx + yawRateB * rBz;
  const vBcz = b.vz - yawRateB * rBx;

  const rel = (vBcx - vAcx) * nx + (vBcz - vAcz) * nz; // negative when closing
  let impact = 0;
  if (rel < 0) {
    impact = -rel;
    // Real cars crumple inelastically at high speed instead of bouncing like billiard balls
    const e = Math.max(0.06, 0.28 - Math.max(0, impact - 3.5) * 0.015);

    // Yaw moment of inertia for oriented car box
    const inertiaFactor = (CAR_HALF_W * CAR_HALF_W + CAR_HALF_L * CAR_HALF_L) / 3.0;
    const IA = massA * inertiaFactor * 1.15;
    const IB = massB * inertiaFactor * 1.15;

    // Cross products (r x n)_y = rAz * nx - rAx * nz (matches omega x r sign above)
    const rACrossN = rAz * nx - rAx * nz;
    const rBCrossN = rBz * nx - rBx * nz;

    const denom = 1 / massA + 1 / massB + (rACrossN * rACrossN) / IA + (rBCrossN * rBCrossN) / IB;
    let J = (-(1 + e) * rel) / denom;
    J = Math.min(J, 14.5 * Math.min(massA, massB));

    // Linear momentum transfer
    a.vx -= (nx * J) / massA;
    a.vz -= (nz * J) / massA;
    b.vx += (nx * J) / massB;
    b.vz += (nz * J) / massB;

    // Tangent metal-on-metal friction impulse (sideswipes & PIT drag)
    const tx = -nz;
    const tz = nx;
    const relT = (vBcx - vAcx) * tx + (vBcz - vAcz) * tz;
    const jt = Math.max(-J * 0.36, Math.min(J * 0.36, -relT / (1 / massA + 1 / massB)));
    a.vx -= (tx * jt) / massA;
    a.vz -= (tz * jt) / massA;
    b.vx += (tx * jt) / massB;
    b.vz += (tz * jt) / massB;

    // True angular yaw impulse (moderate realistic PIT/T-bone spins without crazy pinwheeling)
    a.yawRate = Math.max(-3.0, Math.min(3.0, yawRateA - (rACrossN * J) / IA * 0.72));
    b.yawRate = Math.max(-3.0, Math.min(3.0, yawRateB + (rBCrossN * J) / IB * 0.72));

    // 3D pitch & roll transfer (subtle nose dive / body lean on solid crashes)
    const impA = J / massA;
    const impB = J / massB;
    const aHead = (nx * A.fx + nz * A.fz); // +1 if hit on front bumper
    const aSide = (nx * A.rx + nz * A.rz); // +1 if hit on right side
    const bHead = -(nx * B.fx + nz * B.fz);
    const bSide = -(nx * B.rx + nz * B.rz);

    // Keep pitch/roll subtle & realistic so car-to-car crashes never flip vehicles downward into the road
    a.pitchRate = (a.pitchRate ?? 0) - aHead * Math.min(1.15, impA * 0.085);
    b.pitchRate = (b.pitchRate ?? 0) - bHead * Math.min(1.15, impB * 0.085);
    a.rollRate = (a.rollRate ?? 0) - aSide * Math.min(1.35, impA * 0.1);
    b.rollRate = (b.rollRate ?? 0) - bSide * Math.min(1.35, impB * 0.1);

    // Keep cars grounded on normal collisions; only colossal T-bones/head-ons (>18 m/s) lift them off the ground
    if (impact > 18.0) {
      const liftA = Math.min(3.2, (impA - 6.0) * 0.28);
      const liftB = Math.min(3.2, (impB - 6.0) * 0.28);
      if (liftA > 0.6) {
        a.vy = Math.max(a.vy, liftA);
        a.grounded = false;
        if (Math.abs(aSide) > 0.65 && impact > 20.0) a.rollRate -= Math.sign(aSide) * 2.1;
      }
      if (liftB > 0.6) {
        b.vy = Math.max(b.vy, liftB);
        b.grounded = false;
        if (Math.abs(bSide) > 0.65 && impact > 20.0) b.rollRate -= Math.sign(bSide) * 2.1;
      }
    }

    a.suspensionOffset = -Math.min(0.18, impA * 0.014);
    b.suspensionOffset = -Math.min(0.18, impB * 0.014);

    a.speed = a.vx * A.fx + a.vz * A.fz;
    b.speed = b.vx * B.fx + b.vz * B.fz;
  }
  return {
    collided: true,
    impact,
    contact: { nx, nz, impact, ...contact0 },
  };
}

/**
 * Returns true only when the player stands right outside the driver-side (left) cabin door.
 */
export function isPlayerAtDriverDoor(
  player: { x: number; y: number; z: number },
  car: { x: number; y: number; z: number; yaw: number }
): boolean {
  if (Math.abs(player.y - car.y) > 1.75) return false;
  const dx = player.x - car.x;
  const dz = player.z - car.z;
  const cos = Math.cos(car.yaw);
  const sin = Math.sin(car.yaw);
  // Car-local axes: +X is right, -X is driver left, -Z is forward
  const lx = cos * dx - sin * dz;
  const lz = sin * dx + cos * dz;
  return lx <= -0.55 && lx >= -2.55 && lz >= -1.35 && lz <= 0.95;
}

export type DebrisPartKind =
  | 'chassis'
  | 'hood'
  | 'trunk'
  | 'door'
  | 'roof'
  | 'bumper'
  | 'engine'
  | 'wheel'
  | 'glass';

export interface DebrisPieceState {
  x: number;
  y: number; // world center Y
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  halfW: number;
  halfH: number;
  halfD: number;
  radius: number;
  isWheel: boolean;
  bounciness: number;
  life: number;
  smoking?: boolean;
  burning?: boolean;
  secondaryBlast?: boolean;
  secondaryDone?: boolean;
  mass?: number; // kg-scaled relative mass (chassis=8, engine=4.5, wheel=1.2, door=0.9, glass=0.15)
  airDrag?: number; // aerodynamic drag coeff (flat panels flutter/slow faster than dense engine block)
  groundFriction?: number; // metallic scrape drag when sliding on asphalt
  kind?: DebrisPartKind;
  wreckId?: number; // shared group ID so all pieces of a wrecked car dissolve together
  fadeDuration?: number; // seconds at end of life during which opacity dissolves smoothly 1 -> 0
  flatResting?: boolean; // when true, panel settles broad-side-down instead of standing on a thin edge
}

export interface DebrisBlastEvent {
  x: number;
  y: number;
  z: number;
}

export interface DebrisScrapeEvent {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  intensity: number;
}

export interface FlatTireSag {
  pitchSag: number; // rad (negative drops front nose -Z, positive drops rear tail +Z)
  rollSag: number; // rad (positive drops left side -X, negative drops right side +X)
  dropY: number; // vertical body sag in metres (negative = lower toward ground)
}

/**
 * Computes realistic static suspension sag/lean from punctured tires [FL, FR, RL, RR].
 * Sign matches Three.js Euler 'XYZ' car space where -Z is front and +X is right.
 */
export function computeFlatTireSag(flat?: boolean[]): FlatTireSag {
  if (!flat || flat.length < 4) return { pitchSag: 0, rollSag: 0, dropY: 0 };
  const fl = flat[0] ? 1 : 0;
  const fr = flat[1] ? 1 : 0;
  const rl = flat[2] ? 1 : 0;
  const rr = flat[3] ? 1 : 0;
  const count = fl + fr + rl + rr;
  if (count === 0) return { pitchSag: 0, rollSag: 0, dropY: 0 };

  const leftBias = (fl + rl) - (fr + rr); // + = left side lower -> +roll
  const frontBias = (fl + fr) - (rl + rr); // + = front lower -> -pitch
  const rollSag = leftBias * 0.072; // ~4.1° lean for one side flat
  const pitchSag = -frontBias * 0.044; // ~2.5° dive/squat for one axle flat
  const dropY = -count * 0.036; // each flat lowers ride height ~3.6cm (all 4 = -14.4cm)
  return { pitchSag, rollSag, dropY };
}

export function getDebrisEffectiveHalfH(p: DebrisPieceState): number {
  if (p.isWheel) {
    // Cylinder axle sits along local X; rz = +-PI/2 lays tire flat on ground
    const flatFactor = Math.min(1, Math.abs(Math.sin(p.rz)));
    return p.radius * (1 - flatFactor) + p.halfH * flatFactor;
  }
  const cX = Math.abs(Math.cos(p.rx));
  const sX = Math.abs(Math.sin(p.rx));
  const cZ = Math.abs(Math.cos(p.rz));
  const sZ = Math.abs(Math.sin(p.rz));
  const minFloor = p.kind === 'glass' ? 0.015 : 0.03;
  return Math.max(minFloor, p.halfH * cX * cZ + p.halfD * sX + p.halfW * sZ * cX);
}

export function stepDebrisPhysics(
  pieces: DebrisPieceState[],
  boxes: StaticBox[],
  dt: number,
  props?: PhysicsPropState[],
  outScrapes?: DebrisScrapeEvent[]
): DebrisBlastEvent[] {
  const gravity = 19.6;
  const blastEvents: DebrisBlastEvent[] = [];
  for (const p of pieces) {
    p.life -= dt;
    const mass = p.mass ?? (p.isWheel ? 1.2 : 1.0);
    const airDrag = p.airDrag ?? (p.kind === 'hood' || p.kind === 'door' || p.kind === 'roof' ? 0.52 : p.kind === 'glass' ? 0.85 : 0.16);
    const groundFric = p.groundFriction ?? (p.isWheel ? 2.4 : p.kind === 'chassis' ? 3.2 : 4.8);

    // Aerodynamic drag while airborne (flat car doors/hoods catch air and tumble naturally)
    const dragMult = Math.exp(-airDrag * dt);
    p.vx *= dragMult;
    p.vz *= dragMult;
    p.vy -= gravity * dt;

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    p.rx += p.sx * dt;
    p.ry += p.sy * dt;
    p.rz += p.sz * dt;

    // Keep debris inside perimeter walls with inelastic bounce
    const padD = p.radius + 0.5;
    if (p.x < WORLD_BOUNDS.minX + padD) { p.x = WORLD_BOUNDS.minX + padD; p.vx = Math.abs(p.vx) * 0.42; }
    if (p.x > WORLD_BOUNDS.maxX - padD) { p.x = WORLD_BOUNDS.maxX - padD; p.vx = -Math.abs(p.vx) * 0.42; }
    if (p.z < WORLD_BOUNDS.minZ + padD) { p.z = WORLD_BOUNDS.minZ + padD; p.vz = Math.abs(p.vz) * 0.42; }
    if (p.z > WORLD_BOUNDS.maxZ - padD) { p.z = WORLD_BOUNDS.maxZ - padD; p.vz = -Math.abs(p.vz) * 0.42; }

    const effH = getDebrisEffectiveHalfH(p);

    // Strict center-over-box check for floor support so panels never hover off edges,
    // while keeping p.radius padding for side-wall bounces so flying debris never tunnels through walls.
    let floorY = 0;
    for (const box of boxes) {
      const nearXZ =
        p.x >= box.minX - p.radius &&
        p.x <= box.maxX + p.radius &&
        p.z >= box.minZ - p.radius &&
        p.z <= box.maxZ + p.radius;
      if (!nearXZ) continue;

      const inStrictXZ =
        p.x >= box.minX &&
        p.x <= box.maxX &&
        p.z >= box.minZ &&
        p.z <= box.maxZ;

      if (box.isRamp) {
        if (inStrictXZ) {
          const rh = getSurfaceHeightOnBox(box, p.x, p.z);
          if (p.y - effH >= rh - 0.55 && rh > floorY) {
            floorY = rh;
          }
        }
        continue;
      }

      if (inStrictXZ && p.y - effH >= box.maxY - 0.3 && box.maxY > floorY) {
        floorY = box.maxY;
      } else if (p.y - effH < box.maxY - 0.08) {
        const nearX = Math.max(box.minX, Math.min(box.maxX, p.x));
        const nearZ = Math.max(box.minZ, Math.min(box.maxZ, p.z));
        const dx = p.x - nearX;
        const dz = p.z - nearZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < p.radius * p.radius && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          p.x += nx * (p.radius - d);
          p.z += nz * (p.radius - d);
          const vn = p.vx * nx + p.vz * nz;
          if (vn < 0) {
            const wallE = Math.min(0.45, p.bounciness + 0.1);
            p.vx -= (1 + wallE) * vn * nx;
            p.vz -= (1 + wallE) * vn * nz;
            p.sy += (Math.random() - 0.5) * 4.5;
            if (outScrapes && -vn > 3.5 && p.kind !== 'glass' && !p.isWheel) {
              outScrapes.push({ x: nearX, y: p.y, z: nearZ, vx: p.vx, vz: p.vz, intensity: Math.min(1, -vn / 12) });
            }
          }
        }
      }
    }

    // Fast flying car parts knock dynamic crates/cones/barrels aside proportional to mass!
    if (props && Math.hypot(p.vx, p.vz) > 1.8 && p.kind !== 'glass') {
      for (const prop of props) {
        if (prop.exploded) continue;
        const dx = prop.x - p.x;
        const dz = prop.z - p.z;
        const minR = p.radius + Math.max(prop.halfW, prop.halfD);
        if (Math.abs(dx) < minR && Math.abs(dz) < minR && Math.abs(p.y - (prop.y + prop.halfH)) < 1.25) {
          const d = Math.hypot(dx, dz) || 0.01;
          const nx = dx / d;
          const nz = dz / d;
          const spd = Math.hypot(p.vx, p.vz);
          const massRatio = mass / (mass + Math.max(0.5, prop.mass));
          const knock = Math.min(14, spd * (0.45 + massRatio * 0.65));
          prop.vx += nx * knock;
          prop.vz += nz * knock;
          prop.vy = Math.max(prop.vy, 1.4 + knock * 0.22);
          prop.avx += (Math.random() - 0.5) * 6;
          prop.avz += (Math.random() - 0.5) * 6;
          const keep = Math.max(0.45, Math.min(0.92, massRatio * 1.1));
          p.vx *= keep;
          p.vz *= keep;
        }
      }
    }

    const minCenterY = floorY + effH;
    if (p.y < minCenterY) {
      p.y = minCenterY;
      const horizSpeed = Math.hypot(p.vx, p.vz);
      if (p.vy < -1.2) {
        const impSpeed = -p.vy;
        p.vy = impSpeed * p.bounciness;
        const bounceScrub = p.isWheel ? 0.86 : p.kind === 'chassis' ? 0.78 : 0.72;
        p.vx *= bounceScrub;
        p.vz *= bounceScrub;
        // Ground-scrape rotational torque scaled inversely with mass for natural weighty tumbling
        const spinKick = 0.44 / Math.max(0.7, Math.pow(mass, 0.25));
        p.sx = p.sx * 0.68 + p.vz * spinKick;
        p.sy *= 0.78;
        p.sz = p.sz * 0.68 - p.vx * spinKick;
        if (outScrapes && impSpeed > 2.6 && p.kind !== 'glass' && !p.isWheel) {
          outScrapes.push({
            x: p.x,
            y: floorY + 0.08,
            z: p.z,
            vx: p.vx,
            vz: p.vz,
            intensity: Math.min(1, impSpeed / 10),
          });
        }
        if (p.secondaryBlast && !p.secondaryDone && impSpeed > 3.2) {
          p.secondaryDone = true;
          p.vy = Math.max(p.vy, 5.4);
          p.sx += (Math.random() - 0.5) * 10;
          p.sz += (Math.random() - 0.5) * 10;
          blastEvents.push({ x: p.x, y: p.y, z: p.z });
        }
      } else {
        p.vy = 0;
        const drag = Math.exp(-groundFric * dt);
        p.vx *= drag;
        p.vz *= drag;
        p.sx *= drag;
        p.sy *= drag;
        p.sz *= drag;

        // Metal parts grinding across asphalt emit sparks while fast
        if (outScrapes && horizSpeed > 3.8 && p.kind !== 'glass' && !p.isWheel && Math.random() < dt * 22) {
          outScrapes.push({
            x: p.x,
            y: floorY + 0.06,
            z: p.z,
            vx: p.vx,
            vz: p.vz,
            intensity: Math.min(1, horizSpeed / 14),
          });
        }

        // Wheels tip onto their flat side; flat body panels ALWAYS settle broad-side-down (never balanced on a thin edge!)
        if (p.isWheel && horizSpeed < 2.2) {
          const targetRz = (p.rz >= 0 ? 1 : -1) * (Math.PI / 2);
          p.rz += (targetRz - p.rz) * (1 - Math.exp(-10.5 * dt));
          p.rx *= Math.exp(-10 * dt);
          p.y = floorY + getDebrisEffectiveHalfH(p);
        } else if (!p.isWheel && horizSpeed < 2.15) {
          if (p.kind === 'door') {
            // Door is thin along local X -> settle flat at rz = +-PI/2, rx = 0/PI
            const targetRz = (p.rz >= 0 ? 1 : -1) * (Math.PI / 2);
            const targetRx = Math.round(p.rx / Math.PI) * Math.PI;
            p.rz += (targetRz - p.rz) * (1 - Math.exp(-11 * dt));
            p.rx += (targetRx - p.rx) * (1 - Math.exp(-11 * dt));
          } else if (p.kind === 'hood' || p.kind === 'trunk' || p.kind === 'roof' || p.kind === 'glass' || p.kind === 'chassis' || p.kind === 'bumper' || p.flatResting) {
            // Horizontal slabs settle flat on top/bottom broad face (rx & rz multiples of PI)
            const snap180 = (a: number) => Math.round(a / Math.PI) * Math.PI;
            p.rx += (snap180(p.rx) - p.rx) * (1 - Math.exp(-11 * dt));
            p.rz += (snap180(p.rz) - p.rz) * (1 - Math.exp(-11 * dt));
          } else {
            const snap90 = (a: number) => Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
            p.rx += (snap90(p.rx) - p.rx) * (1 - Math.exp(-10 * dt));
            p.rz += (snap90(p.rz) - p.rz) * (1 - Math.exp(-10 * dt));
          }
          p.y = floorY + getDebrisEffectiveHalfH(p);
        }
      }
    }
  }
  return blastEvents;
}

export interface ShellCasingState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  life: number;
  isShotgunHull: boolean;
}

export interface ShellBounceEvent {
  intensity: number;
  isShotgunHull: boolean;
}

export const SHELL_CASING_LIFETIME = 2.0;

export function stepShellCasingPhysics(
  casings: ShellCasingState[],
  dt: number,
  boxes?: StaticBox[]
): ShellBounceEvent[] {
  const gravity = 18.5;
  const baseFloorH = 0.012;
  const bounces: ShellBounceEvent[] = [];

  for (const c of casings) {
    if (!c.active) continue;
    c.life -= dt;
    if (c.life <= 0) {
      c.active = false;
      continue;
    }
    c.vy -= gravity * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.z += c.vz * dt;
    c.rx += c.sx * dt;
    c.ry += c.sy * dt;
    c.rz += c.sz * dt;

    let floorH = baseFloorH;
    if (boxes && boxes.length > 0) {
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        if (c.x < box.minX || c.x > box.maxX || c.z < box.minZ || c.z > box.maxZ) continue;
        const top = box.isRamp ? getSurfaceHeightOnBox(box, c.x, c.z) : box.maxY;
        if (c.y >= top - 0.18 && top + baseFloorH > floorH) {
          floorH = top + baseFloorH;
        }
      }
    }

    if (c.y < floorH) {
      c.y = floorH;
      if (c.vy < -0.55) {
        const impactVel = -c.vy;
        bounces.push({
          intensity: Math.max(0.18, Math.min(1, (impactVel - 0.45) / 4.2)),
          isShotgunHull: c.isShotgunHull,
        });
        c.vy = impactVel * 0.42;
        c.vx *= 0.65;
        c.vz *= 0.65;
        c.sx *= 0.68;
        c.sy *= 0.68;
        c.sz *= 0.68;
      } else {
        c.vy = 0;
        const d = Math.exp(-9 * dt);
        c.vx *= d;
        c.vz *= d;
        c.sx *= d;
        c.sy *= d;
        c.sz *= d;
      }
    }
  }
  return bounces;
}


