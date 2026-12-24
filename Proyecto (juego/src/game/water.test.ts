import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GERSTNER_WAVES,
  RIVER_BOUNDS,
  WATER_CURRENT,
  createWaterRipplePool,
  getRiverBedY,
  getRiverTideOffset,
  getWaterDepth,
  isPointInWater,
  pushWaterRipple,
  sampleWaterSurface,
  stepBuoyantBody,
  stepPlayerWaterPhysics,
  stepWaterRipples,
  type BuoyancySamplePoint,
  type BuoyantBodyState,
  type WaterSample,
} from './water.ts';

function makeBuoy(x = 90, z = 0): BuoyantBodyState {
  return {
    x,
    y: RIVER_BOUNDS.surfaceY,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    angVelX: 0,
    angVelY: 0,
    angVelZ: 0,
    mass: 110,
    inertiaX: 85,
    inertiaZ: 85,
    buoyancyForce: 110 * 18.5 * 1.9,
    linearDrag: 28,
    angularDrag: 2.2,
    rightingTorque: 260,
    boundRadius: 0.75,
    submergedRatio: 0.5,
    lastSplashTimer: 0,
  };
}

const BUOY_PROBES: BuoyancySamplePoint[] = [
  { x: 0, y: -0.25, z: -0.45, radius: 0.45, weight: 0.25 },
  { x: 0, y: -0.25, z: 0.45, radius: 0.45, weight: 0.25 },
  { x: -0.45, y: -0.25, z: 0, radius: 0.45, weight: 0.25 },
  { x: 0.45, y: -0.25, z: 0, radius: 0.45, weight: 0.25 },
];

test('wave superposition produces dramatic swells with valid unit normals', () => {
  const out: WaterSample = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };
  let minY = Infinity;
  let maxY = -Infinity;
  let maxFoam = 0;

  for (let i = 0; i < 400; i++) {
    const t = i * 0.08;
    const x = 80 + (i % 10) * 2.5;
    const z = -40 + Math.floor(i / 10) * 2.0;
    sampleWaterSurface(x, z, t, out);
    assert.ok(Number.isFinite(out.y), 'wave height must be finite');
    const nLen = Math.hypot(out.nx, out.ny, out.nz);
    assert.ok(Math.abs(nLen - 1) < 0.01, `normal must be unit length, got ${nLen}`);
    assert.ok(out.ny > 0.2, 'wave normal must point upward');
    if (out.y < minY) minY = out.y;
    if (out.y > maxY) maxY = out.y;
    if (out.foam > maxFoam) maxFoam = out.foam;
  }

  const peakToTrough = maxY - minY;
  assert.ok(peakToTrough >= 0.75, `expected dramatic swells >= 0.75m, got ${peakToTrough.toFixed(2)}m`);
  assert.ok(maxFoam > 0.25, `expected whitecap foam on steep crests, got ${maxFoam.toFixed(2)}`);
  assert.ok(GERSTNER_WAVES.length === 4, 'expected 4 Gerstner waves synced with shader');
});

test('river trench is genuinely deep with sloped banks and oscillating tide', () => {
  const shoreBed = getRiverBedY(65, 0);
  const centerBed = getRiverBedY(90, 0);
  assert.ok(shoreBed > centerBed, 'shore shelf should be shallower than deep center trench');
  assert.ok(getWaterDepth(90, 0, 0) > 4.0, 'center river depth should exceed 4.0m');

  let minTide = Infinity;
  let maxTide = -Infinity;
  for (let i = 0; i < 100; i++) {
    const td = getRiverTideOffset(i * 0.3);
    minTide = Math.min(minTide, td);
    maxTide = Math.max(maxTide, td);
  }
  assert.ok(maxTide - minTide > 0.3, `expected noticeable tide range, got ${(maxTide - minTide).toFixed(2)}m`);
});

test('buoyant body rides waves without sinking and drifts with river current', () => {
  const buoy = makeBuoy(90, 10);
  buoy.y = RIVER_BOUNDS.surfaceY - 0.6;
  let minY = Infinity;
  let maxY = -Infinity;
  const startZ = buoy.z;

  for (let i = 0; i < 240; i++) {
    const t = i * 0.025;
    stepBuoyantBody(buoy, BUOY_PROBES, t, 0.025);
    minY = Math.min(minY, buoy.y);
    maxY = Math.max(maxY, buoy.y);
  }

  assert.ok(minY > RIVER_BOUNDS.bedY + 0.15, `buoy must not sink to bed, minY=${minY.toFixed(2)}`);
  assert.ok(maxY - minY > 0.15, `buoy should visibly heave on waves, span=${(maxY - minY).toFixed(2)}`);
  assert.ok(
    Math.sign(buoy.z - startZ) === Math.sign(WATER_CURRENT.z),
    `buoy should drift North with current (${startZ} -> ${buoy.z.toFixed(2)})`
  );
});

test('buoyant body recovers upright after strong pitch and roll disturbance', () => {
  const buoy = makeBuoy(92, 0);
  buoy.pitch = 0.65;
  buoy.roll = -0.6;
  for (let i = 0; i < 220; i++) {
    stepBuoyantBody(buoy, BUOY_PROBES, i * 0.02, 0.02);
  }
  assert.ok(Math.abs(buoy.pitch) < 0.45, `pitch should recover, got ${buoy.pitch.toFixed(2)}`);
  assert.ok(Math.abs(buoy.roll) < 0.45, `roll should recover, got ${buoy.roll.toFixed(2)}`);
});

test('anchored buoy stays near station while rocking and slamming produces splash event', () => {
  const buoy = makeBuoy(88, 0);
  buoy.y = RIVER_BOUNDS.surfaceY + 2.4;
  buoy.vy = -5.5;
  buoy.anchorX = 88;
  buoy.anchorZ = 0;
  buoy.anchorRadius = 0.9;
  buoy.submergedRatio = 0;

  let sawSplash = false;
  for (let i = 0; i < 200; i++) {
    const res = stepBuoyantBody(buoy, BUOY_PROBES, i * 0.02, 0.02);
    if (res.slamSpeed > 1.0) sawSplash = true;
  }

  assert.equal(sawSplash, true, 'dropping buoy into water must emit a splash slam impulse');
  assert.ok(Math.hypot(buoy.x - 88, buoy.z - 0) < 3.5, 'anchored buoy must remain near its mooring point');
});

test('ripple ring buffer displaces surface height and expires cleanly', () => {
  const pool = createWaterRipplePool();
  pushWaterRipple(pool, 90, 0, 1.5);
  assert.equal(pool[0].active, true);

  for (let i = 0; i < 25; i++) stepWaterRipples(pool, 0.02);
  const baseSample: WaterSample = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };
  const ripSample: WaterSample = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };
  sampleWaterSurface(92.4, 0, 1.0, baseSample);
  sampleWaterSurface(92.4, 0, 1.0, ripSample, pool);
  assert.ok(Math.abs(ripSample.y - baseSample.y) > 0.005, 'active ripple must perturb water height');

  for (let i = 0; i < 150; i++) stepWaterRipples(pool, 0.02);
  assert.equal(pool[0].active, false, 'ripple must deactivate after lifetime');
});

test('player water physics floats dynamically with waves, tide, and current in deep water', () => {
  assert.equal(isPointInWater(90, 0), true);
  assert.equal(isPointInWater(0, 0), false);

  const dryPlayer = { x: 70, y: 1.45, z: 20, vx: 0, vy: 0, vz: 0, grounded: true };
  const dryRes = stepPlayerWaterPhysics(dryPlayer, 0, 0.02, false, false);
  assert.equal(dryRes.inWater, false, 'standing on pier above waves must stay dry');

  const swimmer = { x: 90, y: -0.2, z: 10, vx: 0, vy: 0, vz: 0, grounded: false };
  const enterRes = stepPlayerWaterPhysics(swimmer, 0, 0.02, false, false);
  assert.equal(enterRes.enteredNow, true);
  assert.equal(enterRes.swimming, true);

  // Let swimmer float completely idle for 5 seconds: must bob up/down & drift North with current!
  const startZ = swimmer.z;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < 250; i++) {
    stepPlayerWaterPhysics(swimmer, i * 0.02, 0.02, false, true);
    swimmer.x += swimmer.vx * 0.02;
    swimmer.z += swimmer.vz * 0.02;
    minY = Math.min(minY, swimmer.y);
    maxY = Math.max(maxY, swimmer.y);
  }
  assert.ok(maxY - minY > 0.25, `swimmer should visibly float & bob on waves, span=${(maxY - minY).toFixed(2)}`);
  assert.ok(swimmer.z < startZ - 1.0, `swimmer should drift North with current, ${startZ} -> ${swimmer.z.toFixed(2)}`);
  assert.ok(swimmer.y > getRiverBedY(swimmer.x, swimmer.z), 'swimmer must stay well above deep riverbed');

  const jumpRes = stepPlayerWaterPhysics(swimmer, 5.1, 0.02, true, true);
  assert.equal(jumpRes.splashedNow, true);
  assert.ok(swimmer.vy >= 5.5, 'holding jump in water should produce upward swim stroke');
});

test('car can ford shallow water but floods, stalls, tilts, and sinks in deep water', async () => {
  const { CAR_FLOOD_DEPTH, stepCarWaterPhysics } = await import('./water.ts');

  // Dry car on elevated pier stays completely unaffected
  const dryCar: {
    x: number; y: number; z: number; vx: number; vy: number; vz: number;
    yaw: number; speed: number; grounded: boolean; flooded?: boolean;
  } = { x: 71, y: 1.45, z: 22, vx: 8, vy: 0, vz: 0, yaw: 0, speed: 8, grounded: true };
  const dryRes = stepCarWaterPhysics(dryCar, 0, 0.02);
  assert.equal(dryRes.inWater, false);
  assert.equal(dryRes.ejectPlayer, false);
  assert.equal(dryCar.flooded, undefined);

  // Shallow water car stays drivable without stalling or ejecting
  const shallowCar: {
    x: number; y: number; z: number; vx: number; vy: number; vz: number;
    yaw: number; speed: number; grounded: boolean; flooded?: boolean;
  } = {
    x: 72,
    y: RIVER_BOUNDS.surfaceY - 0.35,
    z: -1,
    vx: 6,
    vy: 0,
    vz: 0,
    yaw: -Math.PI / 2,
    speed: 6,
    grounded: true,
  };
  const shallowRes = stepCarWaterPhysics(shallowCar, 0, 0.02);
  assert.equal(shallowRes.shallow, true);
  assert.equal(shallowRes.ejectPlayer, false);
  assert.equal(Boolean(shallowCar.flooded), false);

  // Deep water car floods, stalls, ejects player, pitches nose-down, and sinks all the way to riverbed
  const deepCar: {
    x: number; y: number; z: number; vx: number; vy: number; vz: number;
    yaw: number; speed: number; grounded: boolean;
    pitchAngle?: number; rollAngle?: number; floodLevel?: number; flooded?: boolean;
  } = {
    x: 90,
    y: RIVER_BOUNDS.surfaceY - CAR_FLOOD_DEPTH - 0.25,
    z: 0,
    vx: 10,
    vy: 0,
    vz: 0,
    yaw: 0,
    speed: 10,
    grounded: false,
  };
  const startY = deepCar.y;
  let ejected = false;
  for (let i = 0; i < 240; i++) {
    const res = stepCarWaterPhysics(deepCar, i * 0.025, 0.025);
    if (res.ejectPlayer) ejected = true;
  }
  assert.equal(ejected, true, 'deep water must eject driver from flooded car');
  assert.equal(deepCar.flooded, true, 'deep water must stall/flood the car engine');
  assert.ok(deepCar.y < startY - 2.0, `car must sink deeply toward riverbed, ${startY.toFixed(2)} -> ${deepCar.y.toFixed(2)}`);
  assert.ok(Math.abs(deepCar.y - getRiverBedY(deepCar.x, deepCar.z)) < 0.25, 'sunk car should settle on riverbed');
  assert.ok((deepCar.pitchAngle ?? 0) < -0.1, 'sinking car should tilt nose-down from engine weight');
});

test('floating buoys have pushable collision and separate cleanly from actors and each other', async () => {
  const { resolveActorVsBuoy, resolveBuoyPair } = await import('./water.ts');

  const buoy = makeBuoy(86, 18);
  const swimmer = { x: 85.2, y: RIVER_BOUNDS.surfaceY - 0.8, z: 18, vx: 4.5, vz: 0 };
  const hit = resolveActorVsBuoy(swimmer, 0.5, 0.85, buoy, 0.72, 1.4, 0.25);

  assert.equal(hit.collided, true, 'swimmer overlapping buoy must collide');
  assert.ok(buoy.vx > 2.0, `buoy should be pushed forward in +X, got vx=${buoy.vx.toFixed(2)}`);
  assert.ok(Math.abs(buoy.angVelZ) > 0.2, 'pushed buoy should realistically tilt/rock on impact');
  assert.ok(Math.hypot(buoy.x - swimmer.x, buoy.z - swimmer.z) >= 0.5 + buoy.boundRadius - 0.01);

  const b2 = makeBuoy(buoy.x + 0.5, buoy.z);
  const pairHit = resolveBuoyPair(buoy, b2);
  assert.equal(pairHit, true, 'overlapping buoys should separate from each other');
  assert.ok(Math.hypot(b2.x - buoy.x, b2.z - buoy.z) >= buoy.boundRadius + b2.boundRadius - 0.01);
});

