import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBoatDamage,
  BOAT_DECK_LIFT_M,
  BOAT_HALF_L,
  createBoatState,
  findPoliceBoatSpawn,
  IDLE_BOAT_INPUT,
  isPlayerNearBoat,
  resolveBoatPair,
  shouldPursueWithPoliceBoat,
  stepBoatPhysics,
  stepPoliceBoatAI,
} from './boat';
import type { StaticBox } from './types';
import { RIVER_BOUNDS, createWaterRipplePool, isPointInWater, sampleWaterSurface } from './water';

const TEST_BOXES: StaticBox[] = [
  // Timber Pier & T-head matching harbor layout
  { id: 'harbor-pier-main', minX: 64, maxX: 78, minY: 1.19, maxY: 1.45, minZ: 10, maxZ: 36, climbable: true },
  { id: 'harbor-pier-thead', minX: 77.2, maxX: 81.8, minY: 1.19, maxY: 1.45, minZ: 23, maxZ: 39, climbable: true },
  // North breakwater
  { id: 'harbor-breakwater-n', minX: 64, maxX: 86, minY: -3.9, maxY: 1.32, minZ: -62, maxZ: -56, climbable: true },
  // Concrete boat launch ramp
  {
    id: 'harbor-boat-launch-ramp',
    minX: 60,
    maxX: 78,
    minY: -0.55,
    maxY: 1.45,
    minZ: -6,
    maxZ: 4,
    climbable: false,
    isRamp: true,
    rampAxis: 'x-',
    rampLowY: -0.55,
    rampHighY: 1.45,
  },
];

describe('boat physics & police pursuit boat AI', () => {
  it('rides waves buoyantly and accelerates forward on throttle with planing trim', () => {
    const boat = createBoatState('civ-1', 94, 0, 0, { moored: true });
    assert.equal(boat.isPolice, false);
    assert.equal(boat.moored, true);

    // Moored idle settles gently on waves without drifting away
    for (let i = 0; i < 60; i++) {
      stepBoatPhysics(boat, IDLE_BOAT_INPUT, TEST_BOXES, i * 0.03, 0.03);
    }
    assert.ok(Math.abs(boat.x - 94) < 1.2);
    assert.ok(Math.abs(boat.z) < 1.2);

    // Full forward throttle breaks mooring and accelerates smoothly onto plane facing -Z
    let pitchSum = 0;
    let pitchCount = 0;
    for (let i = 0; i < 120; i++) {
      stepBoatPhysics(boat, { throttle: 1, steer: 0, brake: false }, TEST_BOXES, 2 + i * 0.025, 0.025);
      if (i >= 60) {
        pitchSum += boat.pitch;
        pitchCount += 1;
      }
    }
    const avgPlaningPitch = pitchSum / Math.max(1, pitchCount);
    assert.equal(boat.moored, false);
    assert.ok(boat.forwardSpeed > 18, `expected fast planing speed, got ${boat.forwardSpeed}`);
    assert.ok(boat.z < -30, `expected boat to travel North (-Z), z=${boat.z}`);
    assert.ok(boat.planingRatio > 0.5);
    assert.ok(boat.y < 1.65, `expected boat hull seated in water while planing, got y=${boat.y}`);
    assert.ok(avgPlaningPitch > 0.025, `expected positive average planing bow-up trim, got ${avgPlaningPitch}`);
  });

  it('banks cleanly into turns and generates wake ripples on wave slams', () => {
    const boat = createBoatState('civ-turn', 96, 40, 0);
    const ripples = createWaterRipplePool();
    for (let i = 0; i < 70; i++) {
      stepBoatPhysics(boat, { throttle: 1, steer: 0, brake: false }, TEST_BOXES, i * 0.025, 0.025, ripples);
    }
    // Turn left (steer = -1, A): yaw increases and hull banks inward (+roll)
    const startYaw = boat.yaw;
    for (let i = 0; i < 35; i++) {
      stepBoatPhysics(boat, { throttle: 1, steer: -1, brake: false }, TEST_BOXES, 2 + i * 0.025, 0.025, ripples);
    }
    assert.ok(boat.yaw > startYaw + 0.35, `expected left turn yaw increase, got ${boat.yaw - startYaw}`);
    assert.ok(boat.roll > 0.03, `expected inward left bank (+roll), got ${boat.roll}`);
  });

  it('blocks penetration against timber pier and seawalls', () => {
    const boat = createBoatState('civ-wall', 84.5, 28, Math.PI * 0.5); // pointed straight West (-X) into T-head pier!
    for (let i = 0; i < 90; i++) {
      stepBoatPhysics(boat, { throttle: 1, steer: 0, brake: false }, TEST_BOXES, i * 0.025, 0.025);
    }
    // T-head pier right edge is x=81.8; boat center must never enter inside pier footprint!
    assert.ok(boat.x >= 81.2, `boat penetrated pier at x=${boat.x}`);
    assert.ok(boat.x >= RIVER_BOUNDS.minX);
    assert.ok(boat.x <= RIVER_BOUNDS.maxX);
  });

  it('enforces strict police boat pursuit condition: ONLY when wanted AND in a boat', () => {
    assert.equal(shouldPursueWithPoliceBoat(0, true), false);
    assert.equal(shouldPursueWithPoliceBoat(3, false), false);
    assert.equal(shouldPursueWithPoliceBoat(0, false), false);
    assert.equal(shouldPursueWithPoliceBoat(1, true), true);
    assert.equal(shouldPursueWithPoliceBoat(4, true), true);
  });

  it('spawns blue police pursuit boat in clear deep channel and navigates around pier toward target', () => {
    const spawn = findPoliceBoatSpawn(85, 28, 0);
    assert.ok(isPointInWater(spawn.x, spawn.z));
    assert.ok(spawn.x >= 88 && spawn.x <= 108);
    // Should NOT spawn overlapping the pier or breakwater
    assert.ok(!(spawn.x < 83.5 && spawn.z > 8 && spawn.z < 41));
    assert.ok(!(spawn.x < 87.5 && spawn.z > -64 && spawn.z < -54));

    const policeBoat = createBoatState('police-boat-0', spawn.x, spawn.z, spawn.yaw, {
      isPolice: true,
      livery: 'police_blue',
    });
    assert.equal(policeBoat.livery, 'police_blue');
    const startDist = Math.hypot(88 - policeBoat.x, 28 - policeBoat.z);
    for (let i = 0; i < 140; i++) {
      const ai = stepPoliceBoatAI(policeBoat, 88, 28, 0, -4, 3, 0.025);
      stepBoatPhysics(policeBoat, ai, TEST_BOXES, i * 0.025, 0.025);
    }
    const endDist = Math.hypot(88 - policeBoat.x, (28 - 4 * 3.5) - policeBoat.z);
    assert.ok(endDist < startDist - 12, `police boat failed to close distance: ${startDist} -> ${endDist}`);
  });

  it('detects boarding proximity, boat-vs-boat collision, and burning/sinking damage', () => {
    const a = createBoatState('civ', 92, 0, 0);
    const b = createBoatState('pol', 92, 1.8, Math.PI, { isPolice: true });
    a.vz = -10;
    b.vz = 10;
    const col = resolveBoatPair(a, b);
    assert.equal(col.collided, true);
    assert.ok(col.impactSpeed > 15);
    assert.ok(a.hp < a.maxHp);

    assert.equal(isPlayerNearBoat(92, 1.45, 0, a), true);
    assert.equal(isPlayerNearBoat(50, 1.45, 0, a), false);

    const dmg = applyBoatDamage(a, 999);
    assert.equal(dmg.destroyedNow, true);
    assert.equal(dmg.damageState, 'burning');
  });
});

describe('boat stern stays out of the water', () => {
  it('transom keeps a freeboard while idling on waves (not wet at the back)', () => {
    const boat = createBoatState('civ-stern', 96, 40, 0);
    const ripples = createWaterRipplePool();
    const sternZ = BOAT_HALF_L - 0.5;
    const probe = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };
    let underSteps = 0;
    let total = 0;
    for (let i = 0; i < 320; i++) {
      const t = i * 0.025;
      stepBoatPhysics(boat, IDLE_BOAT_INPUT, TEST_BOXES, t, 0.025, ripples);
      if (i < 40) continue;
      const sx = boat.x + Math.sin(boat.yaw) * sternZ;
      const sz = boat.z + Math.cos(boat.yaw) * sternZ;
      const surf = sampleWaterSurface(sx, sz, t, probe, ripples).y;
      const deck = boat.y + BOAT_DECK_LIFT_M - sternZ * Math.sin(boat.pitch);
      total += 1;
      if (deck < surf) underSteps += 1;
    }
    const pct = (100 * underSteps) / total;
    assert.ok(pct < 5, `transom under water ${pct.toFixed(1)}% of idle time`);
  });
});
