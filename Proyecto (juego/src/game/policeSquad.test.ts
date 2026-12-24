import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCopKillHeat,
  computePoliceShotRay,
  CoverCarObstacle,
  createPoliceOfficer,
  EVADE_INITIAL_HOLD_SEC,
  EVADE_STAR_STEP_SEC,
  findBestCoverSpot,
  generatePoliceCharacterConfig,
  getSquadTargetsForLevel,
  getUniformTierForLevel,
  hasPoliceLineOfSight,
  heatToWantedLevel,
  pickPoliceWeaponForLevel,
  resolveOfficerCarCollision,
  stepPoliceOfficerAI,
  stepWantedEvasion,
  WANTED_THRESHOLDS,
} from './policeSquad';
import { computePoliceInput, createPoliceBrain, createPoliceCarState } from './police';
import { StaticBox } from './types';

test('wanted level climbs progressively from 1 to 6 stars without skipping', () => {
  assert.equal(heatToWantedLevel(0), 0);
  assert.equal(heatToWantedLevel(5), 0);
  assert.equal(heatToWantedLevel(WANTED_THRESHOLDS[1]), 1);
  assert.equal(heatToWantedLevel(WANTED_THRESHOLDS[2]), 2);
  assert.equal(heatToWantedLevel(WANTED_THRESHOLDS[3]), 3);
  assert.equal(heatToWantedLevel(WANTED_THRESHOLDS[4]), 4);
  assert.equal(heatToWantedLevel(WANTED_THRESHOLDS[5]), 5);
  assert.equal(heatToWantedLevel(WANTED_THRESHOLDS[6]), 6);

  // Firing once or calling police at low heat gives 1 star, never jumping straight to 3
  assert.equal(heatToWantedLevel(12), 1);
});

test('killing a police officer raises wanted level to at least 2 stars', () => {
  const afterKillFromZero = applyCopKillHeat(0);
  assert.ok(heatToWantedLevel(afterKillFromZero) >= 2);

  const afterKillFromOne = applyCopKillHeat(WANTED_THRESHOLDS[1]);
  assert.ok(heatToWantedLevel(afterKillFromOne) >= 2);
});

test('squad targets follow exact 1★..6★ escalation rules', () => {
  const l1 = getSquadTargetsForLevel(1);
  assert.equal(l1.cars, 0);
  assert.equal(l1.helis, 0);
  assert.equal(l1.initialFootOfficers, 1);
  assert.equal(l1.maxFootOfficers, 1);

  const l2 = getSquadTargetsForLevel(2);
  assert.equal(l2.cars, 1);
  assert.equal(l2.helis, 0);
  assert.equal(l2.maxFootOfficers, 2);

  const l3 = getSquadTargetsForLevel(3);
  assert.equal(l3.cars, 1);
  assert.equal(l3.helis, 0);
  assert.equal(l3.maxFootOfficers, 2);

  const l4 = getSquadTargetsForLevel(4);
  assert.equal(l4.cars, 2);
  assert.equal(l4.helis, 0);
  assert.equal(l4.maxFootOfficers, 3);

  const l5 = getSquadTargetsForLevel(5);
  assert.equal(l5.cars, 2);
  assert.equal(l5.helis, 1);
  assert.equal(l5.maxFootOfficers, 3);

  const l6 = getSquadTargetsForLevel(6);
  assert.equal(l6.cars, 2);
  assert.equal(l6.helis, 2);
  assert.equal(l6.maxFootOfficers, 3);
});

test('police weapons scale with wanted level and NEVER include sniper', () => {
  for (let level = 1; level <= 6; level++) {
    for (let seed = 0; seed < 40; seed++) {
      const w = pickPoliceWeaponForLevel(level, seed);
      assert.notEqual(w as string, 'sniper');
      if (level === 1) {
        assert.equal(w, 'pistol');
      }
    }
  }
});

test('police character configs cover all 3 body builds and tiered police uniforms', () => {
  const seenBuilds = new Set<string>();
  for (let seed = 0; seed < 12; seed++) {
    const cfg = generatePoliceCharacterConfig('patrol', seed);
    seenBuilds.add(cfg.morphs.bodyType);
    assert.equal(cfg.clothing?.shirt.styleId, 'dress_shirt');
    assert.equal(cfg.clothing?.hat.styleId, 'police_cap');
  }
  assert.deepEqual([...seenBuilds].sort(), ['athletic', 'robust', 'slim']);

  assert.equal(getUniformTierForLevel(1), 'patrol');
  assert.equal(getUniformTierForLevel(3), 'veteran');
  assert.equal(getUniformTierForLevel(4), 'swat');
  assert.equal(getUniformTierForLevel(6), 'swat');

  const vet = generatePoliceCharacterConfig('veteran', 3);
  assert.equal(vet.clothing?.jacket.styleId, 'police_jacket');

  const swat = generatePoliceCharacterConfig('swat', 5);
  assert.equal(swat.clothing?.hat.styleId, 'tactical_helmet');
  assert.equal(swat.clothing?.vest.styleId, 'tactical_vest');
});

test('findBestCoverSpot selects opposite side of cruiser from player at safe standoff', () => {
  const officer = createPoliceOfficer(1, 0, -20, 0, 2, 7, 0);
  const cars: CoverCarObstacle[] = [
    { id: 'police_car_0', x: 0, z: -15, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true },
  ];
  const cover = findBestCoverSpot(officer, 0, 0, cars, [], []);
  assert.ok(cover !== null);
  // Player is at z=0, car at z=-15 -> cover must be farther away (z < -15)
  assert.ok(cover!.z < -15, `expected cover behind car z < -15, got ${cover!.z}`);
  assert.ok(Math.hypot(cover!.x - 0, cover!.z - 0) >= 8.0);
});

test('officer AI takes cover, crouches, peeks to shoot inaccurately, reloads crouched, and stops rushing face', () => {
  const officer = createPoliceOfficer(1, 0, -18, 0, 3, 2, 0);
  const cars: CoverCarObstacle[] = [
    { id: 'police_car_0', x: 0, z: -14, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true },
  ];
  const boxes: StaticBox[] = [];

  // Step until officer acquires cover and reaches 'in_cover' or 'peeking'
  let sawCover = false;
  let sawCrouch = false;
  let sawShot = false;
  for (let i = 0; i < 160; i++) {
    const res = stepPoliceOfficerAI(
      officer,
      0,
      0,
      0,
      0,
      true,
      0,
      0,
      cars,
      boxes,
      [],
      0.05,
      () => 0.5,
    );
    if (officer.behavior === 'in_cover' || officer.behavior === 'moving_to_cover') sawCover = true;
    if (officer.crouch > 0.6) sawCrouch = true;
    if (res.firedShot) sawShot = true;
  }
  assert.ok(sawCover, 'expected officer to take cover behind police car');
  assert.ok(sawCrouch, 'expected officer to crouch in cover');
  assert.ok(sawShot, 'expected officer to peek and fire at player');

  // Verify backpedal when spawned uncomfortably close (< 8m)
  const closeOfficer = createPoliceOfficer(2, 0, -4.5, 0, 1, 1);
  const startDist = Math.hypot(closeOfficer.x, closeOfficer.z);
  for (let i = 0; i < 20; i++) {
    stepPoliceOfficerAI(closeOfficer, 0, 0, 0, 0, true, 0, 0, [], [], [], 0.05, () => 0.5);
  }
  const endDist = Math.hypot(closeOfficer.x, closeOfficer.z);
  assert.ok(endDist > startDist, `expected officer to keep combat distance instead of rushing face`);

  // Verify intentional spread on police shots
  const rayA = computePoliceShotRay(0, 1.4, -15, 0, 1.1, 0, 0, 'pistol', 0.05, 0.9);
  const rayB = computePoliceShotRay(0, 1.4, -15, 0, 1.1, 0, 0, 'pistol', 0.95, 0.1);
  const dot = rayA.dx * rayB.dx + rayA.dy * rayB.dy + rayA.dz * rayB.dz;
  assert.ok(dot < 0.995, 'expected noticeable spread so police do not have aimbot accuracy');
});

test('line of sight checks block vision behind solid cover walls', () => {
  const wall: StaticBox[] = [
    { id: 'wall', minX: -3, maxX: 3, minY: 0, maxY: 2.5, minZ: -8, maxZ: -6, climbable: false },
  ];
  assert.equal(hasPoliceLineOfSight(0, 1.4, -15, 0, 1.1, 0, wall), false);
  assert.equal(hasPoliceLineOfSight(0, 1.4, -15, 0, 1.1, 0, []), true);
});

test('wanted evasion decays stars one by one only when unspotted outside search radius', () => {
  const searchRadius = 60;

  // Inside search circle: never decays even if unspotted
  const inside = stepWantedEvasion({
    heat: WANTED_THRESHOLDS[3] + 4,
    wantedLevel: 3,
    evadeTimer: 0,
    playerX: 10,
    playerZ: 0,
    searchX: 0,
    searchZ: 0,
    searchRadius,
    spotted: false,
    dt: 10,
  });
  assert.equal(inside.evading, false);
  assert.equal(inside.starDropped, false);
  assert.equal(heatToWantedLevel(inside.heat), 3);

  // Spotted outside search circle: resets timer
  const spotted = stepWantedEvasion({
    heat: WANTED_THRESHOLDS[3] + 4,
    wantedLevel: 3,
    evadeTimer: 5,
    playerX: 90,
    playerZ: 0,
    searchX: 0,
    searchZ: 0,
    searchRadius,
    spotted: true,
    dt: 1,
  });
  assert.equal(spotted.evading, false);
  assert.equal(spotted.evadeTimer, 0);

  // Unspotted outside search circle for initial hold + 1 star step drops 3★ -> 2★
  let heat = WANTED_THRESHOLDS[3] + 4;
  let timer = 0;
  let droppedCount = 0;
  const stepDt = 0.5;
  const steps = Math.ceil((EVADE_INITIAL_HOLD_SEC + EVADE_STAR_STEP_SEC + 0.5) / stepDt);
  for (let i = 0; i < steps; i++) {
    const r = stepWantedEvasion({
      heat,
      wantedLevel: heatToWantedLevel(heat),
      evadeTimer: timer,
      playerX: 95,
      playerZ: 0,
      searchX: 0,
      searchZ: 0,
      searchRadius,
      spotted: false,
      dt: stepDt,
    });
    heat = r.heat;
    timer = r.evadeTimer;
    if (r.starDropped) droppedCount++;
  }
  assert.equal(droppedCount, 1);
  assert.equal(heatToWantedLevel(heat), 2);

  // Continue dropping from 6★ all the way to 0★ one star at a time
  let fullHeat = WANTED_THRESHOLDS[6] + 5;
  let fullTimer = 0;
  const levelsSeen: number[] = [heatToWantedLevel(fullHeat)];
  for (let i = 0; i < 200 && heatToWantedLevel(fullHeat) > 0; i++) {
    const r = stepWantedEvasion({
      heat: fullHeat,
      wantedLevel: heatToWantedLevel(fullHeat),
      evadeTimer: fullTimer,
      playerX: 120,
      playerZ: 0,
      searchX: 0,
      searchZ: 0,
      searchRadius,
      spotted: false,
      dt: 0.5,
    });
    fullHeat = r.heat;
    fullTimer = r.evadeTimer;
    const lvl = heatToWantedLevel(fullHeat);
    if (lvl !== levelsSeen[levelsSeen.length - 1]) levelsSeen.push(lvl);
  }
  assert.deepEqual(levelsSeen, [6, 5, 4, 3, 2, 1, 0]);
});

test('resolveOfficerCarCollision pushes officer cleanly outside rotated vehicle hull', () => {
  const car: CoverCarObstacle = {
    id: 'police_car_rot',
    x: 10,
    z: 10,
    yaw: Math.PI / 4,
    halfW: 1.05,
    halfL: 2.35,
    isPoliceCar: true,
  };
  const officer = createPoliceOfficer(10, 10.2, 10.1, 0, 2, 1, 0);
  resolveOfficerCarCollision(officer, [car], 0.48);

  const dx = officer.x - car.x;
  const dz = officer.z - car.z;
  const cy = Math.cos(car.yaw);
  const sy = Math.sin(car.yaw);
  const lx = Math.abs(dx * cy - dz * sy);
  const lz = Math.abs(dx * sy + dz * cy);
  assert.ok(lx >= car.halfW + 0.47 || lz >= car.halfL + 0.47, 'officer must be pushed outside vehicle OBB');
});

test('officer at close combat standoff drops into low kneeling crouch instead of awkward backpedal', () => {
  const officer = createPoliceOfficer(11, 0, -7.0, 0, 2, 2, -1);
  for (let i = 0; i < 30; i++) {
    stepPoliceOfficerAI(officer, 0, 0, 0, 0, true, 0, 0, [], [], [], 0.05, () => 0.5);
  }
  assert.ok(officer.crouch >= 0.72, `expected low kneeling crouch >= 0.72, got ${officer.crouch}`);
  assert.equal(officer.walkDir, 1);
});

test('police car with parkBroadside=true angles perpendicular to target to create a cover wall', () => {
  const police = createPoliceCarState(0, -18, Math.PI); // facing +Z straight at origin
  police.speed = 9;
  police.vx = 0;
  police.vz = 9;
  const brain = createPoliceBrain();

  const input = computePoliceInput(
    police,
    brain,
    { x: 0, z: 0, vx: 0, vz: 0, inCar: false },
    [],
    0.05,
    true
  );
  // Cruiser heading nose-on within 23m must turn hard laterally to swing broadside
  assert.ok(Math.abs(input.moveX) > 0.35, `expected strong steering to angle broadside, got ${input.moveX}`);
});
