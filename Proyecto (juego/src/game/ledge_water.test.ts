import test from 'node:test';
import assert from 'node:assert/strict';
import { stepPlayerPhysics } from './physics';
import { createWaterRipplePool, sampleWaterSurface, stepPlayerWaterPhysics } from './water';
import type { InputSnapshot, PlayerState, StaticBox } from './types';

// Muelle del puerto: borde de agua en x=64, tope a 1.45 m (igual que harbor-quay-n).
const QUAY: StaticBox = {
  id: 'harbor-quay-test',
  minX: 56,
  maxX: 64,
  minY: 0,
  maxY: 1.45,
  minZ: -40,
  maxZ: 40,
  climbable: true,
};

function input(over: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    aimHeld: false,
    jumpJustPressed: false,
    attackHeld: false,
    attackJustPressed: false,
    reloadJustPressed: false,
    interactJustPressed: false,
    hornHeld: false,
    handbrakeHeld: false,
    ...over,
  } as InputSnapshot;
}

/** Replica el orden del motor: física de tierra/escalada y después física de agua (si no escalas). */
function runFrames(player: PlayerState, frames: number, first: Partial<InputSnapshot>, rest: Partial<InputSnapshot>) {
  const ripples = createWaterRipplePool();
  const dt = 1 / 60;
  let wasInWater = false;
  let climbedAt = -1;
  for (let f = 0; f < frames; f++) {
    const t = f * dt;
    const inp = input(f === 0 ? first : rest);
    const swimming = player.y < sampleWaterSurface(player.x, player.z, t, { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 }, ripples).y - 0.42;
    const res = stepPlayerPhysics(player, inp, [QUAY], dt, [], [], { skipGravity: swimming, baseFloorY: -1.25 });
    if (res.climbedNow && climbedAt < 0) climbedAt = f;
    if (!player.isClimbing) {
      const w = stepPlayerWaterPhysics(player, t, dt, Boolean(inp.jumpJustPressed), wasInWater, ripples);
      wasInWater = w.inWater;
    }
  }
  return { climbedAt };
}

function swimmerAtRiverEdge(): PlayerState {
  return {
    x: 64.8,
    y: -0.2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI / 2, // mirando hacia -X: hacia el muelle
    pitch: 0,
    grounded: false,
    coyoteTimer: 0,
    jumpBuffer: 0,
    isClimbing: false,
    climbTimer: 0,
    climbDuration: 0.38,
    climbStartX: 0,
    climbStartY: 0,
    climbStartZ: 0,
    climbEndX: 0,
    climbEndY: 0,
    climbEndZ: 0,
  } as unknown as PlayerState;
}

test('swimmer pressing jump toward the quay climbs out of the water onto the quay', () => {
  const p = swimmerAtRiverEdge();
  const { climbedAt } = runFrames(p, 260, { jumpJustPressed: true, moveY: 1 }, {});
  assert.ok(climbedAt >= 0, 'expected a climb to start from the water');
  assert.equal(p.isClimbing, false, 'climb should have finished');
  assert.ok(p.y >= 1.39, `expected to end on top of the quay, got y=${p.y}`);
  assert.ok(p.x < 64, `expected to end on the quay (x<64), got x=${p.x}`);
});

test('swimmer tapping jump at the quay without pushing forward hangs from the lip', () => {
  const p = swimmerAtRiverEdge();
  runFrames(p, 120, { jumpJustPressed: true }, {});
  assert.equal(p.isClimbing, true, 'should be hanging from the quay lip');
  assert.equal(p.climbHold, true);
  assert.ok(p.y < 1.2, `hang should keep the body below the lip, got y=${p.y}`);
});
