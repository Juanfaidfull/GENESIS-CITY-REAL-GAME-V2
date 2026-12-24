import {
  CAR_HALF_L,
  CAR_HALF_W,
  GRAVITY,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  WORLD_BOUNDS,
  getSurfaceHeightOnBox,
} from './physics';
import { CarState, PlayerState, StaticBox } from './types';

export type PlayerRagdollPhase = 'none' | 'tumbling' | 'getting_up';
export type RagdollTriggerReason = 'fall' | 'vehicle' | 'explosion';

export interface ExplosionPlayerImpulse {
  pushVx: number;
  pushVy: number;
  pushVz: number;
  shouldRagdoll: boolean;
  intensity: number;
}

export interface PlayerRagdollState {
  phase: PlayerRagdollPhase;
  reason: RagdollTriggerReason;
  timer: number;
  settleTimer: number;
  getUpDuration: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  bodyPitch: number;
  bodyRoll: number;
  bodyYaw: number;
  angPitch: number;
  angRoll: number;
  angYaw: number;
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  camPitch: number;
  camRoll: number;
  camYawOffset: number;
  impactPulse: number;
  startEyeY: number;
  startCamPitch: number;
  startCamRoll: number;
  startCamYawOffset: number;
}

export interface RagdollStepResult {
  bounced: boolean;
  bounceIntensity: number;
  stoodUpNow: boolean;
}

export const RAGDOLL_FALL_THRESHOLD = 14.0; // High vertical drop requirement for realistic fall ragdoll
const RAGDOLL_BODY_RADIUS = 0.34;
const RAGDOLL_FLOOR_OFFSET = 0.28;

export function createPlayerRagdollState(): PlayerRagdollState {
  return {
    phase: 'none',
    reason: 'fall',
    timer: 0,
    settleTimer: 0,
    getUpDuration: 0.34,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    bodyYaw: 0,
    angPitch: 0,
    angRoll: 0,
    angYaw: 0,
    eyeX: 0,
    eyeY: PLAYER_EYE_HEIGHT,
    eyeZ: 0,
    camPitch: 0,
    camRoll: 0,
    camYawOffset: 0,
    impactPulse: 0,
    startEyeY: PLAYER_EYE_HEIGHT,
    startCamPitch: 0,
    startCamRoll: 0,
    startCamYawOffset: 0,
  };
}

export function computeExplosionPlayerImpulse(
  playerX: number,
  playerY: number,
  playerZ: number,
  playerYaw: number,
  originX: number,
  originY: number,
  originZ: number,
  outerRadius = 9.5,
  ragdollRadius = 5.6
): ExplosionPlayerImpulse {
  const dx = playerX - originX;
  const dy = Math.max(0, playerY + 0.6 - originY);
  const dz = playerZ - originZ;
  const hDist = Math.hypot(dx, dz);
  const dist = Math.hypot(dx, dy, dz);

  if (dist >= outerRadius) {
    return { pushVx: 0, pushVy: 0, pushVz: 0, shouldRagdoll: false, intensity: 0 };
  }

  const nx = hDist > 0.01 ? dx / hDist : -Math.sin(playerYaw);
  const nz = hDist > 0.01 ? dz / hDist : -Math.cos(playerYaw);
  const intensity = Math.max(0, Math.min(1, 1 - dist / outerRadius));
  const shouldRagdoll = dist <= ragdollRadius;

  if (shouldRagdoll) {
    const closeNorm = Math.max(0, Math.min(1, 1 - dist / ragdollRadius));
    const pushHoriz = 6.2 + closeNorm * 6.8;
    const pushVy = 4.2 + closeNorm * 3.8;
    return {
      pushVx: nx * pushHoriz,
      pushVy,
      pushVz: nz * pushHoriz,
      shouldRagdoll: true,
      intensity,
    };
  }

  const outerNorm = Math.max(0, Math.min(1, 1 - (dist - ragdollRadius) / Math.max(0.1, outerRadius - ragdollRadius)));
  const pushHoriz = 2.8 + outerNorm * 4.4;
  const pushVy = 0.9 + outerNorm * 1.9;
  return {
    pushVx: nx * pushHoriz,
    pushVy,
    pushVz: nz * pushHoriz,
    shouldRagdoll: false,
    intensity,
  };
}

export interface VehicleRagdollImpulse {
  vx: number;
  vy: number;
  vz: number;
  impactSeverity: number;
  isHoodScoop: boolean;
}

/**
 * Computes physically grounded launch velocity when a moving car strikes the player.
 * Combines the car's true momentum vector, contact normal, and hood-scoop vs side-swipe geometry.
 */
export function computeVehicleRagdollImpulse(
  player: PlayerState,
  car: CarState
): VehicleRagdollImpulse {
  const dx = player.x - car.x;
  const dz = player.z - car.z;
  const cosY = Math.cos(car.yaw);
  const sinY = Math.sin(car.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  const localX = dx * rightX + dz * rightZ;
  const localFwd = dx * fwdX + dz * fwdZ;
  const carVx = car.vx;
  const carVz = car.vz;
  const carSpeed = Math.hypot(carVx, carVz);
  const carDirX = carSpeed > 0.1 ? carVx / carSpeed : fwdX;
  const carDirZ = carSpeed > 0.1 ? carVz / carSpeed : fwdZ;

  // Front bumper / hood strike scoops the player UP and along the car's travel vector
  const isHoodScoop = Math.abs(localFwd) > 1.25 && Math.sign(localFwd) === Math.sign(car.speed || 1);
  const sideSign = localX >= 0 ? 1 : -1;
  const severity = Math.max(0.25, Math.min(1.5, carSpeed / 14));

  if (isHoodScoop) {
    // Launch primarily forward with slight lateral deflection off the curved fender
    const deflect = (localX / Math.max(0.6, CAR_HALF_W)) * Math.min(3.8, carSpeed * 0.25);
    const fwdThrow = Math.max(4.8, carSpeed * 0.96);
    return {
      vx: carDirX * fwdThrow + rightX * deflect,
      vy: Math.max(4.6, 3.2 + carSpeed * 0.28),
      vz: carDirZ * fwdThrow + rightZ * deflect,
      impactSeverity: severity,
      isHoodScoop: true,
    };
  }

  // Side-swipe pushes radially outward while retaining car velocity momentum
  const outSpd = Math.max(4.2, carSpeed * 0.65);
  return {
    vx: rightX * sideSign * outSpd + carVx * 0.42,
    vy: Math.max(3.6, 2.2 + carSpeed * 0.18),
    vz: rightZ * sideSign * outSpd + carVz * 0.42,
    impactSeverity: severity * 0.88,
    isHoodScoop: false,
  };
}

export function triggerPlayerRagdoll(
  ragdoll: PlayerRagdollState,
  player: PlayerState,
  reason: RagdollTriggerReason,
  impulseVx: number,
  impulseVy: number,
  impulseVz: number
): void {
  const horizSpd = Math.hypot(impulseVx, impulseVz);
  const cosY = Math.cos(player.yaw);
  const sinY = Math.sin(player.yaw);
  const localLat = impulseVx * cosY - impulseVz * sinY;
  const localFwd = impulseVx * -sinY + impulseVz * -cosY;
  const dirSign = localLat >= 0 ? 1 : -1;
  const fwdSign = localFwd >= 0 ? -1 : 1; // hit from behind pitches forward; hit from front pitches back

  ragdoll.phase = 'tumbling';
  ragdoll.reason = reason;
  ragdoll.timer = 0;
  ragdoll.settleTimer = 0;
  ragdoll.getUpDuration = reason === 'explosion' ? 0.46 : reason === 'vehicle' ? 0.44 : 0.38;

  ragdoll.x = player.x;
  ragdoll.y = Math.max(player.y + (reason === 'fall' ? 0.32 : 0.56), RAGDOLL_FLOOR_OFFSET);
  ragdoll.z = player.z;
  ragdoll.vx = impulseVx;
  ragdoll.vy = impulseVy;
  ragdoll.vz = impulseVz;

  ragdoll.bodyYaw = player.yaw;
  ragdoll.bodyPitch = fwdSign * (reason === 'fall' ? 0.46 : reason === 'explosion' ? 0.88 : 0.78);
  ragdoll.bodyRoll = dirSign * (reason === 'fall' ? 0.36 : reason === 'explosion' ? 0.72 : 0.62);

  // Velocity-aligned tumble angular rates scale realistically with knockback speed
  const spdScale = Math.max(0.7, Math.min(1.85, horizSpd / 7.5));
  ragdoll.angPitch = fwdSign * (reason === 'explosion' ? 7.8 : reason === 'vehicle' ? 7.0 : 4.4) * spdScale;
  ragdoll.angRoll = dirSign * (reason === 'explosion' ? 6.6 : reason === 'vehicle' ? 5.8 : 3.4) * spdScale;
  ragdoll.angYaw = dirSign * (reason === 'explosion' ? 3.8 : reason === 'vehicle' ? 2.8 : 1.2) * spdScale;

  ragdoll.eyeX = ragdoll.x;
  ragdoll.eyeY = Math.max(ragdoll.y + 0.22, player.y + (reason === 'fall' ? 0.68 : 1.12));
  ragdoll.eyeZ = ragdoll.z;
  ragdoll.camPitch = player.pitch;
  ragdoll.camRoll = ragdoll.bodyRoll * 0.38;
  ragdoll.camYawOffset = 0;
  ragdoll.impactPulse = 1.0;

  player.isClimbing = false;
  player.grounded = false;
}

export function stepPlayerRagdoll(
  ragdoll: PlayerRagdollState,
  player: PlayerState,
  boxes: StaticBox[],
  solidCars: CarState[],
  dt: number
): RagdollStepResult {
  let bounced = false;
  let bounceIntensity = 0;
  let stoodUpNow = false;

  if (ragdoll.phase === 'none') {
    return { bounced, bounceIntensity, stoodUpNow };
  }

  ragdoll.timer += dt;
  ragdoll.impactPulse = Math.max(0, ragdoll.impactPulse - dt * 2.1);

  if (ragdoll.phase === 'tumbling') {
    ragdoll.vy = Math.max(-28, ragdoll.vy - GRAVITY * dt);
    ragdoll.x += ragdoll.vx * dt;
    ragdoll.y += ragdoll.vy * dt;
    ragdoll.z += ragdoll.vz * dt;

    ragdoll.bodyPitch += ragdoll.angPitch * dt;
    ragdoll.bodyRoll += ragdoll.angRoll * dt;
    ragdoll.bodyYaw += ragdoll.angYaw * dt;

    // Wider sprawl limits give dynamic tumbling/rolling feel without disorienting endless spins
    ragdoll.bodyPitch = Math.max(-1.82, Math.min(1.62, ragdoll.bodyPitch));
    ragdoll.bodyRoll = Math.max(-1.68, Math.min(1.68, ragdoll.bodyRoll));

    // World bounds inelastic bounce with rolling torque
    const pad = RAGDOLL_BODY_RADIUS + 0.5;
    if (ragdoll.x < WORLD_BOUNDS.minX + pad) {
      const imp = Math.abs(ragdoll.vx);
      ragdoll.x = WORLD_BOUNDS.minX + pad;
      ragdoll.vx = imp * 0.36;
      if (imp > 2.2) { bounced = true; bounceIntensity = Math.max(bounceIntensity, Math.min(1, imp / 12)); ragdoll.angRoll -= imp * 0.4; }
    }
    if (ragdoll.x > WORLD_BOUNDS.maxX - pad) {
      const imp = Math.abs(ragdoll.vx);
      ragdoll.x = WORLD_BOUNDS.maxX - pad;
      ragdoll.vx = -imp * 0.36;
      if (imp > 2.2) { bounced = true; bounceIntensity = Math.max(bounceIntensity, Math.min(1, imp / 12)); ragdoll.angRoll += imp * 0.4; }
    }
    if (ragdoll.z < WORLD_BOUNDS.minZ + pad) {
      const imp = Math.abs(ragdoll.vz);
      ragdoll.z = WORLD_BOUNDS.minZ + pad;
      ragdoll.vz = imp * 0.36;
      if (imp > 2.2) { bounced = true; bounceIntensity = Math.max(bounceIntensity, Math.min(1, imp / 12)); ragdoll.angPitch += imp * 0.4; }
    }
    if (ragdoll.z > WORLD_BOUNDS.maxZ - pad) {
      const imp = Math.abs(ragdoll.vz);
      ragdoll.z = WORLD_BOUNDS.maxZ - pad;
      ragdoll.vz = -imp * 0.36;
      if (imp > 2.2) { bounced = true; bounceIntensity = Math.max(bounceIntensity, Math.min(1, imp / 12)); ragdoll.angPitch -= imp * 0.4; }
    }

    let floorY = 0;
    for (const box of boxes) {
      const top = box.isRamp ? getSurfaceHeightOnBox(box, ragdoll.x, ragdoll.z) : box.maxY;
      const inXZ =
        ragdoll.x + RAGDOLL_BODY_RADIUS > box.minX &&
        ragdoll.x - RAGDOLL_BODY_RADIUS < box.maxX &&
        ragdoll.z + RAGDOLL_BODY_RADIUS > box.minZ &&
        ragdoll.z - RAGDOLL_BODY_RADIUS < box.maxZ;
      if (!inXZ) continue;

      if (ragdoll.y >= top - 0.35 && top > floorY) {
        floorY = top;
      } else if (ragdoll.y < top - 0.1 && ragdoll.y + 0.52 > box.minY) {
        const nearX = Math.max(box.minX, Math.min(box.maxX, ragdoll.x));
        const nearZ = Math.max(box.minZ, Math.min(box.maxZ, ragdoll.z));
        const dx = ragdoll.x - nearX;
        const dz = ragdoll.z - nearZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < RAGDOLL_BODY_RADIUS * RAGDOLL_BODY_RADIUS && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          ragdoll.x += nx * (RAGDOLL_BODY_RADIUS - d);
          ragdoll.z += nz * (RAGDOLL_BODY_RADIUS - d);
          const vn = ragdoll.vx * nx + ragdoll.vz * nz;
          if (vn < 0) {
            const wallImp = -vn;
            // Inelastic wall bounce + realistic glancing yaw spin
            ragdoll.vx -= 1.32 * vn * nx;
            ragdoll.vz -= 1.32 * vn * nz;
            const tx = -nz;
            const tz = nx;
            const vt = ragdoll.vx * tx + ragdoll.vz * tz;
            ragdoll.vx -= tx * vt * 0.25;
            ragdoll.vz -= tz * vt * 0.25;
            ragdoll.angYaw += Math.sign(vt || 1) * Math.min(4.2, wallImp * 0.45);
            ragdoll.impactPulse = Math.max(ragdoll.impactPulse, Math.min(1, wallImp / 10));
            if (wallImp > 2.4) {
              bounced = true;
              bounceIntensity = Math.max(bounceIntensity, Math.min(1, wallImp / 12));
            }
          }
        }
      }
    }

    // Bounce/roll naturally across car hoods, roofs, and doors (even when cars are tilted!)
    for (const c of solidCars) {
      if (ragdoll.y > c.y + 1.68 || ragdoll.y + 0.45 < c.y) continue;
      const fx = -Math.sin(c.yaw);
      const fz = -Math.cos(c.yaw);
      const rx = Math.cos(c.yaw);
      const rz = -Math.sin(c.yaw);
      const dx = ragdoll.x - c.x;
      const dz = ragdoll.z - c.z;
      const lf = dx * fx + dz * fz;
      const lr = dx * rx + dz * rz;
      const hx = CAR_HALF_W + RAGDOLL_BODY_RADIUS;
      const hz = CAR_HALF_L + RAGDOLL_BODY_RADIUS;
      if (Math.abs(lr) < hx && Math.abs(lf) < hz) {
        // Sloped hood/roof height profile: hood/trunk ~0.92m, center cabin roof ~1.35m
        const onRoofZone = Math.abs(lf) < 1.05;
        const hoodTop = c.y + (onRoofZone ? 1.38 - (c.roofCrush ?? 0) * 0.3 : 0.94);
        if (ragdoll.y > c.y + 0.84 && ragdoll.vy <= 1.2) {
          floorY = Math.max(floorY, hoodTop);
          // Carry slight horizontal momentum from moving car under body
          ragdoll.vx += (c.vx - ragdoll.vx) * Math.min(1, dt * 3.5);
          ragdoll.vz += (c.vz - ragdoll.vz) * Math.min(1, dt * 3.5);
        } else {
          const penR = hx - Math.abs(lr);
          const penF = hz - Math.abs(lf);
          const nx = penR < penF ? rx * (lr >= 0 ? 1 : -1) : fx * (lf >= 0 ? 1 : -1);
          const nz = penR < penF ? rz * (lr >= 0 ? 1 : -1) : fz * (lf >= 0 ? 1 : -1);
          const pen = Math.min(penR, penF);
          ragdoll.x += nx * pen;
          ragdoll.z += nz * pen;
          const relVx = ragdoll.vx - c.vx;
          const relVz = ragdoll.vz - c.vz;
          const vn = relVx * nx + relVz * nz;
          if (vn < 0) {
            ragdoll.vx -= 1.28 * vn * nx;
            ragdoll.vz -= 1.28 * vn * nz;
            if (-vn > 2.2) {
              ragdoll.vy = Math.max(ragdoll.vy, Math.min(4.0, -vn * 0.3));
              bounced = true;
              bounceIntensity = Math.max(bounceIntensity, Math.min(1, -vn / 11));
            }
          }
        }
      }
    }

    const groundTargetY = floorY + RAGDOLL_FLOOR_OFFSET;
    if (ragdoll.y <= groundTargetY) {
      ragdoll.y = groundTargetY;
      const horizSpd = Math.hypot(ragdoll.vx, ragdoll.vz);
      if (ragdoll.vy < -2.2) {
        const imp = -ragdoll.vy;
        bounced = true;
        bounceIntensity = Math.max(bounceIntensity, Math.min(1, imp / 12));
        ragdoll.vy = imp * 0.28;
        ragdoll.impactPulse = Math.max(ragdoll.impactPulse, Math.min(1, imp / 8.5));

        // Velocity-aligned ground rolling torque on bounce (tumbles in direction of slide!)
        const localFwd = ragdoll.vx * -Math.sin(ragdoll.bodyYaw) + ragdoll.vz * -Math.cos(ragdoll.bodyYaw);
        const localLat = ragdoll.vx * Math.cos(ragdoll.bodyYaw) + ragdoll.vz * -Math.sin(ragdoll.bodyYaw);
        ragdoll.angPitch = ragdoll.angPitch * 0.55 - localFwd * 0.42;
        ragdoll.angRoll = ragdoll.angRoll * 0.55 + localLat * 0.48;
      } else {
        ragdoll.vy = 0;
      }

      // Asphalt slide friction decays smoothly while keeping a crisp roll if moving fast
      const groundDamp = Math.exp(-(horizSpd > 3.5 ? 5.6 : 7.8) * dt);
      ragdoll.vx *= groundDamp;
      ragdoll.vz *= groundDamp;
      ragdoll.angPitch *= Math.exp(-8.2 * dt);
      ragdoll.angRoll *= Math.exp(-8.2 * dt);
      ragdoll.angYaw *= Math.exp(-8.6 * dt);

      // Gentle velocity-coupled settle toward realistic sprawled torso angle
      const targetSprawlPitch = ragdoll.bodyPitch < 0 ? -1.04 : 0.84;
      const targetSprawlRoll = ragdoll.bodyRoll >= 0 ? 0.52 : -0.52;
      ragdoll.bodyPitch += (targetSprawlPitch - ragdoll.bodyPitch) * (1 - Math.exp(-6.2 * dt));
      ragdoll.bodyRoll += (targetSprawlRoll - ragdoll.bodyRoll) * (1 - Math.exp(-6.2 * dt));
    } else {
      const airDamp = Math.exp(-0.38 * dt);
      ragdoll.vx *= airDamp;
      ragdoll.vz *= airDamp;
      ragdoll.angPitch *= Math.exp(-1.15 * dt);
      ragdoll.angRoll *= Math.exp(-1.15 * dt);
    }

    // Smooth, readable first-person camera tracking during tumbling (damped so horizon feels weighty, not sickening)
    const headHeightOffset = 0.22 + Math.max(0, Math.cos(ragdoll.bodyPitch) * 0.24);
    const desiredEyeY = ragdoll.y + headHeightOffset;
    const dampCam = 1 - Math.exp(-12.5 * dt);
    ragdoll.eyeX = ragdoll.x;
    ragdoll.eyeY += (desiredEyeY - ragdoll.eyeY) * dampCam;
    ragdoll.eyeZ = ragdoll.z;

    const targetCamPitch = Math.max(-0.92, Math.min(0.88, -ragdoll.bodyPitch * 0.48 + 0.14));
    const targetCamRoll = Math.max(-0.78, Math.min(0.78, ragdoll.bodyRoll * 0.56));
    const targetYawOff = Math.max(-0.72, Math.min(0.72, (ragdoll.bodyYaw - player.yaw) * 0.34));
    ragdoll.camPitch += (targetCamPitch - ragdoll.camPitch) * dampCam;
    ragdoll.camRoll += (targetCamRoll - ragdoll.camRoll) * dampCam;
    ragdoll.camYawOffset += (targetYawOff - ragdoll.camYawOffset) * dampCam;

    // Sync player physics coords with ragdoll body
    player.x = ragdoll.x;
    player.y = Math.max(floorY, ragdoll.y - RAGDOLL_FLOOR_OFFSET);
    player.z = ragdoll.z;
    player.vx = ragdoll.vx;
    player.vy = ragdoll.vy;
    player.vz = ragdoll.vz;

    // Settle & recover smoothly (capped at 1.18s tumbling + 0.46s get-up <= 1.64s total!)
    const speed = Math.hypot(ragdoll.vx, ragdoll.vz);
    const onSurface = ragdoll.y <= groundTargetY + 0.08;
    if (ragdoll.timer >= 0.44 && onSurface && speed < 1.6 && Math.abs(ragdoll.vy) < 0.9) {
      ragdoll.settleTimer += dt;
    } else {
      ragdoll.settleTimer = 0;
    }

    if (ragdoll.settleTimer >= 0.2 || ragdoll.timer >= 1.18) {
      ragdoll.phase = 'getting_up';
      ragdoll.timer = 0;
      ragdoll.startEyeY = ragdoll.eyeY;
      ragdoll.startCamPitch = ragdoll.camPitch;
      ragdoll.startCamRoll = ragdoll.camRoll;
      ragdoll.startCamYawOffset = ragdoll.camYawOffset;
      player.y = Math.max(0, floorY);
      player.vx = 0;
      player.vy = 0;
      player.vz = 0;
      player.grounded = true;
    }
  } else if (ragdoll.phase === 'getting_up') {
    const u = Math.min(1, ragdoll.timer / ragdoll.getUpDuration);
    // Quintic smootherstep with natural gentle push-off rise & head level-out
    const ease = u * u * u * (u * (u * 6 - 15) + 10);
    const dip = Math.sin(u * Math.PI) * 0.055;

    const padP = PLAYER_RADIUS + 0.5;
    player.x = Math.max(WORLD_BOUNDS.minX + padP, Math.min(WORLD_BOUNDS.maxX - padP, player.x));
    player.z = Math.max(WORLD_BOUNDS.minZ + padP, Math.min(WORLD_BOUNDS.maxZ - padP, player.z));

    const targetEyeY = player.y + PLAYER_EYE_HEIGHT;
    ragdoll.eyeX = player.x;
    ragdoll.eyeY = ragdoll.startEyeY + (targetEyeY - ragdoll.startEyeY) * ease - dip;
    ragdoll.eyeZ = player.z;

    ragdoll.camPitch = ragdoll.startCamPitch + (player.pitch - ragdoll.startCamPitch) * ease;
    ragdoll.camRoll = ragdoll.startCamRoll * (1 - ease);
    ragdoll.camYawOffset = ragdoll.startCamYawOffset * (1 - ease);

    if (u >= 1) {
      ragdoll.phase = 'none';
      ragdoll.timer = 0;
      ragdoll.camRoll = 0;
      ragdoll.camYawOffset = 0;
      ragdoll.camPitch = player.pitch;
      ragdoll.eyeY = targetEyeY;
      player.vx = 0;
      player.vy = 0;
      player.vz = 0;
      player.grounded = true;
      stoodUpNow = true;
    }
  }

  return { bounced, bounceIntensity, stoodUpNow };
}
