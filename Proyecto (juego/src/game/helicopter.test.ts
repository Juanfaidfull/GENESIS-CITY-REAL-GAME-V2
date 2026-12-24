import assert from 'node:assert/strict';
import test from 'node:test';
import {
  abandonHelicopter,
  applyHelicopterDamage,
  computePoliceHeliInput,
  createHelicopterState,
  HELI_TUNING,
  IDLE_HELI_INPUT,
  isPlayerNearHelicopter,
  POLICE_HELI_MAX_HP,
  POLICE_HELI_VARIANTS,
  sampleHeliGroundY,
  selectCrashMode,
  stepHelicopterPhysics,
} from './helicopter';
import { StaticBox } from './types';

const HELIPAD_BOX: StaticBox = {
  id: 'helipad',
  minX: -8,
  maxX: 8,
  minY: 0,
  maxY: 0.35,
  minZ: 40,
  maxZ: 56,
  climbable: false,
};

function runSteps(
  heli: ReturnType<typeof createHelicopterState>,
  input: typeof IDLE_HELI_INPUT,
  boxes: StaticBox[],
  seconds: number,
  dt = 1 / 60
) {
  const n = Math.ceil(seconds / dt);
  let last = { collided: false, landedNow: false, impactSpeed: 0, wallImpactSpeed: 0 };
  for (let i = 0; i < n; i++) {
    last = stepHelicopterPhysics(heli, input, boxes, dt);
  }
  return last;
}

test('parked helicopter rests flush on helipad with stopped rotors', () => {
  const heli = createHelicopterState(0, 0.35, 48, Math.PI);
  runSteps(heli, IDLE_HELI_INPUT, [HELIPAD_BOX], 2.0);
  assert.equal(heli.grounded, true);
  assert.equal(heli.y, 0.35);
  assert.equal(heli.rotorRpm, 0);
  assert.equal(heli.rotorBlur, 0);
  assert.equal(heli.mainRotorAngle, 0);
  assert.equal(heli.tailRotorAngle, 0);
});

test('progressive spool-up delays liftoff until RPM crosses threshold and spins both rotors', () => {
  const heli = createHelicopterState(0, 0.35, 48, Math.PI);
  heli.engineOn = true;

  // After 0.35s, RPM is building smoothly but helicopter has not rocketed skyward yet
  runSteps(heli, { ...IDLE_HELI_INPUT, collective: 1 }, [HELIPAD_BOX], 0.35);
  assert.ok(heli.rotorRpm > 0.1 && heli.rotorRpm < HELI_TUNING.liftRpmThreshold + 0.1);
  assert.ok(heli.mainRotorAngle > 0.5);
  assert.ok(heli.tailRotorAngle > heli.mainRotorAngle);
  assert.ok(heli.y < 0.8);

  // After another 2.5s of full collective, RPM is near max, blur is full, and heli climbed cleanly
  runSteps(heli, { ...IDLE_HELI_INPUT, collective: 1 }, [HELIPAD_BOX], 2.5);
  assert.ok(heli.rotorRpm > 0.85);
  assert.ok(heli.rotorBlur > 0.9);
  assert.ok(heli.y > 10.0);
  assert.equal(heli.grounded, false);
});

test('neutral collective holds a stable hover in mid-air without sinking or drifting away', () => {
  const heli = createHelicopterState(0, 0.35, 48, Math.PI);
  heli.engineOn = true;
  runSteps(heli, { ...IDLE_HELI_INPUT, collective: 1 }, [HELIPAD_BOX], 2.8);
  const hoverY = heli.y;
  runSteps(heli, IDLE_HELI_INPUT, [HELIPAD_BOX], 2.5);
  assert.ok(Math.abs(heli.vy) < 1.2, `Expected near-zero vy in hover, got ${heli.vy}`);
  assert.ok(Math.abs(heli.y - hoverY) < 6.0, `Expected stable altitude near ${hoverY}, got ${heli.y}`);
  assert.ok(Math.abs(heli.pitch) < 0.05);
  assert.ok(Math.abs(heli.roll) < 0.05);
});

test('forward cyclic tilts nose down and accelerates along facing direction', () => {
  const heli = createHelicopterState(0, 15, 0, 0); // facing -Z
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.idleRpm;
  heli.grounded = false;

  runSteps(heli, { ...IDLE_HELI_INPUT, pitch: 1 }, [], 1.6);
  assert.ok(heli.pitch < -0.2, `Expected nose-down pitch, got ${heli.pitch}`);
  assert.ok(heli.vz < -10, `Expected forward (-Z) velocity, got ${heli.vz}`);
  assert.ok(heli.horizSpeed > 10);
});

test('coordinated yaw turns heading and banks automatically at forward speed', () => {
  const heli = createHelicopterState(0, 18, 0, 0);
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.idleRpm;
  heli.grounded = false;
  heli.vz = -18;

  const startYaw = heli.yaw;
  runSteps(heli, { ...IDLE_HELI_INPUT, pitch: 0.6, yaw: 1 }, [], 0.9);
  assert.ok(heli.yaw < startYaw - 0.5, 'Pressing right yaw should decrease heading');
  assert.ok(Math.abs(heli.roll) > 0.06, 'Turning at speed should bank into the turn');
});

test('pure lateral cyclic strafes sideways without changing heading', () => {
  const heli = createHelicopterState(0, 15, 0, 0); // facing -Z, right is +X
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.idleRpm;
  heli.grounded = false;

  runSteps(heli, { ...IDLE_HELI_INPUT, strafe: 1 }, [], 1.2);
  assert.ok(heli.vx > 5, `Expected rightward (+X) strafe velocity, got ${heli.vx}`);
  assert.ok(Math.abs(heli.yaw) < 0.02);
  assert.ok(heli.roll < -0.15, `Expected right bank roll < 0, got ${heli.roll}`);
});

test('lands flush on helipad and elevated rooftops without sinking', () => {
  const rooftop: StaticBox = {
    id: 'roof',
    minX: -10,
    maxX: 10,
    minY: 0,
    maxY: 12,
    minZ: -10,
    maxZ: 10,
    climbable: false,
  };
  const heli = createHelicopterState(0, 18, 0, 0);
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.idleRpm;
  heli.grounded = false;

  let landed = false;
  for (let i = 0; i < 360; i++) {
    const r = stepHelicopterPhysics(heli, { ...IDLE_HELI_INPUT, collective: -1 }, [rooftop], 1 / 60);
    if (r.landedNow) landed = true;
  }
  assert.equal(landed, true);
  assert.equal(heli.grounded, true);
  assert.equal(heli.y, 12);
});

test('wall collision pushes helicopter back and registers impact', () => {
  const wall: StaticBox = {
    id: 'wall',
    minX: -10,
    maxX: 10,
    minY: 0,
    maxY: 30,
    minZ: -25,
    maxZ: -20,
    climbable: false,
  };
  const heli = createHelicopterState(0, 10, -16, 0);
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.idleRpm;
  heli.grounded = false;
  heli.vz = -16;

  let hitWall = false;
  for (let i = 0; i < 60; i++) {
    const r = stepHelicopterPhysics(heli, { ...IDLE_HELI_INPUT, pitch: 1 }, [wall], 1 / 60);
    if (r.collided) hitWall = true;
  }
  assert.equal(hitWall, true);
  assert.ok(heli.z >= wall.maxZ + HELI_TUNING.bodyRadius - 0.05);
});

test('engine shutdown spools rotors down gracefully to zero', () => {
  const heli = createHelicopterState(0, 0.35, 48, 0);
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.idleRpm;
  heli.engineOn = false;

  runSteps(heli, IDLE_HELI_INPUT, [HELIPAD_BOX], 1.0);
  assert.ok(heli.rotorRpm > 0.25 && heli.rotorRpm < HELI_TUNING.idleRpm, 'Should spin down smoothly');

  runSteps(heli, IDLE_HELI_INPUT, [HELIPAD_BOX], 8.0);
  assert.equal(heli.rotorRpm, 0);
  assert.equal(heli.rotorBlur, 0);
});

test('altitude ceiling and world bounds clamp cleanly', () => {
  const heli = createHelicopterState(0, HELI_TUNING.maxAltitude - 2, 0, 0);
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.maxRpm;
  heli.grounded = false;

  runSteps(heli, { ...IDLE_HELI_INPUT, collective: 1 }, [], 3.0);
  assert.ok(heli.y <= HELI_TUNING.maxAltitude + 0.01);

  heli.x = HELI_TUNING.maxX - 1;
  heli.vx = 30;
  runSteps(heli, IDLE_HELI_INPUT, [], 1.0);
  assert.ok(heli.x <= HELI_TUNING.maxX + 0.01);
});

test('isPlayerNearHelicopter respects horizontal radius and vertical clearance', () => {
  const heli = createHelicopterState(0, 0.35, 48, Math.PI);
  assert.equal(isPlayerNearHelicopter(2.5, 0.35, 48, heli), true);
  assert.equal(isPlayerNearHelicopter(12, 0.35, 48, heli), false);
  assert.equal(isPlayerNearHelicopter(0, 8, 48, heli), false);
});

test('tail rotor damage triggers uncontrolled yaw spin-out crash in mid-air', () => {
  const heli = createHelicopterState(0, 22, 0, 0);
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.idleRpm;
  heli.grounded = false;

  // Heavy damage directly on tail triggers tail rotor loss & spin-out
  const dmg1 = applyHelicopterDamage(heli, 450, 'tail', 1, 0, 0, 0.25);
  assert.equal(dmg1.triggeredTailLoss, true);
  assert.equal(dmg1.crashMode, 'tail_rotor_spin');
  assert.equal(heli.damageState, 'burning');

  const yawStart = heli.yaw;
  runSteps(heli, IDLE_HELI_INPUT, [], 0.8);
  assert.ok(Math.abs(heli.yaw - yawStart) > 2.0, 'Tail rotor loss must spin the helicopter rapidly');
  assert.ok(heli.vy < 0, 'Crashing helicopter must descend');
});

test('high-speed crashes choose nose_dive or barrel_roll and explode on ground impact', () => {
  const heli = createHelicopterState(0, 14, 0, 0);
  heli.engineOn = true;
  heli.rotorRpm = HELI_TUNING.idleRpm;
  heli.grounded = false;
  heli.vz = -28;
  heli.horizSpeed = 28;

  const modeA = selectCrashMode(heli, 'fuselage', 0.1);
  const modeB = selectCrashMode(heli, 'fuselage', 0.9);
  assert.equal(modeA, 'nose_dive');
  assert.equal(modeB, 'barrel_roll');

  applyHelicopterDamage(heli, heli.maxHp + 50, 'fuselage', 0, 0, 1, 0.1);
  assert.equal(heli.damageState, 'burning');

  let exploded = false;
  for (let i = 0; i < 400; i++) {
    const r = stepHelicopterPhysics(heli, IDLE_HELI_INPUT, [], 1 / 60);
    if (r.explodedNow) { exploded = true; break; }
  }
  assert.equal(exploded, true, 'Crashing helicopter should detonate on impact');
  assert.equal(heli.exploded, true);
});

test('police helicopter AI orbits above player, has armored HP, and 4 distinct liveries', () => {
  assert.equal(POLICE_HELI_VARIANTS.length, 4);
  assert.ok(POLICE_HELI_MAX_HP >= 800, 'Police helicopter must resist sustained gunfire');
  const police = createHelicopterState(30, 20, 30, 0, { isPolice: true, policeVariant: 'bw' });
  police.engineOn = true;
  police.rotorRpm = HELI_TUNING.idleRpm;
  police.grounded = false;

  // 7 rifle shots (238 dmg) should NOT destroy a police helicopter!
  applyHelicopterDamage(police, 238, 'fuselage', 0, 0, 1);
  assert.equal(police.exploded, false);
  assert.notEqual(police.damageState, 'burning');

  const inp = computePoliceHeliInput(police, 0, 0, 0, 0, 0, 0.016);
  assert.ok(Number.isFinite(inp.pitch) && Number.isFinite(inp.yaw) && Number.isFinite(inp.collective));
  assert.ok(Math.abs(inp.pitch) <= 1 && Math.abs(inp.yaw) <= 1 && Math.abs(inp.collective) <= 1);
});

test('abandoning a helicopter in mid-air drops immediately under gravity and crashes (no autopilot hover)', () => {
  const heli = createHelicopterState(0, 28, 0, 0);
  heli.engineOn = true;
  heli.rotorRpm = 0.85;
  heli.grounded = false;
  heli.agl = 28;
  heli.vz = -12;

  abandonHelicopter(heli, 0.3);
  assert.equal(heli.abandoned, true);
  assert.equal(heli.engineOn, false);

  runSteps(heli, IDLE_HELI_INPUT, [], 0.5);
  assert.ok(heli.vy < -5, `Expected rapid drop without autopilot hover, got vy=${heli.vy}`);
  assert.ok(heli.y < 26.5, `Expected altitude to fall immediately, got y=${heli.y}`);

  let crashed = false;
  for (let i = 0; i < 400; i++) {
    const r = stepHelicopterPhysics(heli, IDLE_HELI_INPUT, [], 1 / 60);
    if (r.explodedNow) { crashed = true; break; }
  }
  assert.equal(crashed, true, 'Abandoned airborne helicopter must crash and explode on ground impact');
});

test('grounded civilian helicopter explodes immediately at 0 HP even if tail rotor was lost', () => {
  const heli = createHelicopterState(0, 0, 0, 0);
  heli.grounded = true;
  heli.agl = 0;
  heli.tailRotorLost = true;

  const res = applyHelicopterDamage(heli, heli.maxHp, 'tail', 0, 0, 1);
  assert.equal(res.triggeredExplosion, true);
  assert.equal(heli.exploded, true);
});

test('leaving a helicopter parked on a rooftop or hovering low keeps it safely parked', () => {
  const roof: StaticBox = { id: 'roof', minX: -6, maxX: 6, minY: 0, maxY: 8, minZ: -6, maxZ: 6, climbable: false };
  const ramp: StaticBox = {
    id: 'ramp', minX: 10, maxX: 20, minY: 0, maxY: 6, minZ: -5, maxZ: 5,
    climbable: false, isRamp: true, rampAxis: 'x+', rampLowY: 0, rampHighY: 6,
  };
  const selfBox: StaticBox = { id: 'player-heli', minX: -2, maxX: 2, minY: 8, maxY: 11, minZ: -3, maxZ: 3, climbable: false };

  // Ignores self-collider so it stands on the rooftop (8), not on top of itself (11)
  assert.equal(sampleHeliGroundY(0, 8, 0, [roof, selfBox]), 8);
  // Supports ramps properly
  assert.equal(sampleHeliGroundY(15, 3, 0, [ramp]), 3);

  const heli = createHelicopterState(0, 8, 0, 0);
  heli.grounded = true;
  heli.agl = 0;
  heli.engineOn = true;
  abandonHelicopter(heli);
  assert.equal(heli.abandoned, false);
  assert.equal(heli.engineOn, false);
  assert.equal(heli.exploded, false);

  // Even jumping out 3.8m above a roof cuts engine without tumbling/crashing it
  heli.grounded = false;
  heli.y = 11.8;
  heli.agl = 3.8;
  heli.engineOn = true;
  abandonHelicopter(heli);
  assert.equal(heli.abandoned, false);
  assert.equal(heli.engineOn, false);
});

