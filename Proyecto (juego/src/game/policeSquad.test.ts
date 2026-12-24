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

// ===================== IA v2: coches tapan la visión, huida del fuego, persecución coherente =====================

test('cars block police line of sight: no more shooting through their own cruiser', () => {
  // Oficial detrás de su patrullero, jugador al otro lado: el casco TAPA la visión.
  const car: CoverCarObstacle = {
    id: 'police_car_0', x: 0, z: -10, yaw: Math.PI / 2, halfW: 1.05, halfL: 2.35, isPoliceCar: true,
  };
  // Rayo de (0,-14) a (0,0): el coche está en medio (rotado 90°, largo en X... yaw=PI/2 gira el eje)
  assert.equal(hasPoliceLineOfSight(0, 1.4, -14, 0, 1.1, 0, [], [car]), false);
  // Sin coches en medio: sí ve
  assert.equal(hasPoliceLineOfSight(0, 1.4, -14, 0, 1.1, 0, [], []), true);
  // Esquivando por el lateral (x=6): el rayo ya no cruza el casco
  assert.equal(hasPoliceLineOfSight(6, 1.4, -12, 6, 1.1, -2, [], [car]), true);
});

test('officer behind his own car does NOT fire through the hull: peeks to the corner to shoot', () => {
  // Coche aparcado de lado entre oficial y jugador; el oficial cubierto detrás (en el pasillo del casco).
  const car: CoverCarObstacle = {
    id: 'police_car_0', x: 0, z: -12, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true, slotIdx: 0,
  };
  const officer = createPoliceOfficer(1, 0, -13.4, 0, 3, 2, 0);
  officer.coverId = car.id;
  officer.coverX = 0; officer.coverZ = -13.4;
  // Peek lateral hasta la esquina (así lo calcula findBestCoverSpot para coche de lado)
  officer.peekOffsetX = 2.6; officer.peekOffsetZ = 0;
  officer.behavior = 'in_cover';
  officer.stateTimer = 0.01; // dispara el peek ya
  const peekBefore = { x: officer.x, z: officer.z };
  // Tras el casco (en el pasillo) NO puede tener línea de visión directa
  assert.equal(hasPoliceLineOfSight(officer.x, 1.4, officer.z, 0, 1.1, 0, [], [car]), false);
  let fired = false;
  let peekedFarEnough = false;
  for (let i = 0; i < 400; i++) {
    const res = stepPoliceOfficerAI(officer, 0, 0, 0, 0, true, 0, 0, [car], [], [], 0.05, () => 0.5);
    if (res.firedShot) fired = true;
    if (Math.hypot(officer.x - peekBefore.x, officer.z - peekBefore.z) > 1.8) peekedFarEnough = true;
  }
  assert.ok(peekedFarEnough, `debe asomarse hasta la esquina del coche (se movió ${(Math.hypot(officer.x - peekBefore.x, officer.z - peekBefore.z)).toFixed(2)} m)`);
  assert.ok(fired, 'debe poder disparar al asomarse por la esquina');
});

test('officer flees from burning cover instead of staying next to a car about to explode', () => {
  const car: CoverCarObstacle = {
    id: 'police_burn', x: 0, z: -10, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true, burning: true,
  };
  const officer = createPoliceOfficer(3, 0, -10, 0, 3, 4, 0);
  officer.fleeTimer = 1.4;
  officer.fleeFromX = 0;
  officer.fleeFromZ = -10;
  const startD = Math.hypot(officer.x - 0, officer.z - (-10));
  for (let i = 0; i < 40; i++) {
    stepPoliceOfficerAI(officer, 0, 0, 0, 0, true, 0, 0, [car], [], [], 0.05, () => 0.5);
  }
  const endD = Math.hypot(officer.x - 0, officer.z - (-10));
  assert.ok(endD > startD + 2, `debe correr lejos del coche en llamas: ${startD.toFixed(1)} -> ${endD.toFixed(1)}`);
});

test('findBestCoverSpot never picks a burning car and prefers the officer OWN cruiser', () => {
  const own: CoverCarObstacle = {
    id: 'own', x: 0, z: -18, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true, slotIdx: 2,
  };
  const other: CoverCarObstacle = {
    id: 'other', x: -3, z: -16, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true, slotIdx: 7,
  };
  const burning: CoverCarObstacle = {
    id: 'burn', x: 2, z: -15, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true, burning: true, slotIdx: 7,
  };
  const officer = createPoliceOfficer(9, 0, -19, 0, 2, 3, 2); // su patrullero: slot 2
  const cover = findBestCoverSpot(officer, 0, 0, [own, other, burning], [], []);
  assert.ok(cover, 'debe encontrar cobertura');
  assert.equal(cover!.coverId, 'own', `debe cubrirse detrás de SU patrullero, eligió ${cover!.coverId}`);

  // Sin su patrullero (solo el que arde): no se cubre detrás del fuego
  const officer2 = createPoliceOfficer(10, 0, -19, 0, 2, 5, 2);
  const cover2 = findBestCoverSpot(officer2, 0, 0, [burning], [], []);
  assert.equal(cover2, null, 'un coche ardiendo jamás sirve de cobertura');
});

test('officer abandons cover and RETURNS TO HIS CRUISER when the suspect flees out of bullet range', () => {
  const car: CoverCarObstacle = {
    id: 'police_car_0', x: 4, z: -12, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true, slotIdx: 0,
  };
  const officer = createPoliceOfficer(21, 4.9, -13.4, 0, 3, 2, 0);
  officer.hasCar = true;
  officer.carX = 4;
  officer.carZ = -12;
  officer.carYaw = 0;
  officer.behavior = 'in_cover';
  officer.coverId = car.id;

  // Jugador a ~67 m (las balas ya no llegan de ninguna manera): debe volver al coche
  stepPoliceOfficerAI(officer, 0, 0, -80, 0, true, 0, 0, [car], [], [], 0.05, () => 0.5);
  assert.equal(officer.behavior, 'returning_to_car', 'debe decidir volver a su patrullero');
  officer.coverId = null;

  // Camina hasta la puerta y pide subirse
  let boarded = false;
  for (let i = 0; i < 400 && !boarded; i++) {
    stepPoliceOfficerAI(officer, 0, 0, -80, 0, true, 0, 0, [car], [], [], 0.05, () => 0.5);
    if (officer.boardCarRequest && officer.behavior === 'in_car') boarded = true;
  }
  assert.ok(boarded, 'debe llegar a la puerta del patrullero y subirse');

  // Ya dentro del coche: no actúa ni dispara
  const res = stepPoliceOfficerAI(officer, 0, 0, -80, 0, true, 0, 0, [car], [], [], 0.05, () => 0.5);
  assert.equal(res.firedShot, false);
  assert.equal(officer.behavior, 'in_car');
});

test('officer in a vehicle-chase does not bail out while the player keeps driving', () => {
  const car: CoverCarObstacle = {
    id: 'police_car_0', x: 0, z: -12, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: true, slotIdx: 0,
  };
  const officer = createPoliceOfficer(31, 0, -13.4, 0, 3, 2, 0);
  officer.hasCar = true;
  officer.carX = 0; officer.carZ = -12; officer.carYaw = 0;
  officer.behavior = 'in_cover';
  officer.coverId = car.id;
  // Jugador en coche huyendo a 36 m: el oficial a pie debe volver a su patrullero
  stepPoliceOfficerAI(officer, 0, 0, -50, 18, true, 0, 0, [car], [], [], 0.05, () => 0.5, true);
  assert.equal(officer.behavior, 'returning_to_car', 'con el jugador huyendo en vehículo debe ir a por su coche');
});

test('in_cover officer leaves hideout when the player retreats beyond ~26 m', () => {
  const car: CoverCarObstacle = {
    id: 'police_car_0', x: 0, z: -14, yaw: Math.PI / 2, halfW: 1.05, halfL: 2.35, isPoliceCar: true, slotIdx: 0,
  };
  const officer = createPoliceOfficer(41, 0, -15.4, 0, 3, 2, 0);
  officer.behavior = 'in_cover';
  officer.coverId = car.id;
  officer.coverX = 0; officer.coverZ = -15.4;
  // Jugador a ~30 m (más allá del tope de 26 m de la cobertura, aún dentro del rango de balas)
  stepPoliceOfficerAI(officer, 0, 0, -45, 0, true, 0, 0, [car], [], [], 0.05, () => 0.5);
  assert.notEqual(officer.behavior, 'in_cover', 'debe salir de la cobertura y perseguir al sospechoso que se aleja');
});

// ============================================================================
// Regresión: comportamiento ida-y-vuelta con el patrullero (feedback usuario)
// ============================================================================

function makeCover(id: string, x: number, z: number, slotIdx?: number): CoverCarObstacle {
  return { id, x, z, yaw: 0, halfW: 1.05, halfL: 2.35, isPoliceCar: slotIdx !== undefined, slotIdx };
}

test('si el sospechoso se aleja CAMINANDO, el oficial no lo sigue a pie: vuelve a su patrullero y se sube', () => {
  const car = makeCover('police_car_0', 0, -12, 0);
  const officer = createPoliceOfficer(51, 0, -13.4, 0, 3, 2, 0);
  officer.hasCar = true;
  officer.carX = 0;
  officer.carZ = -12;
  officer.carYaw = 0;
  officer.behavior = 'in_cover';
  officer.coverId = car.id;
  officer.coverX = 0;
  officer.coverZ = -13.4;

  let boarded = false;
  let maxDistFromCar = 0;
  let sawReturning = false;
  let remountStep = -1;
  let pz = 0; // el jugador se aleja caminando a 2.2 m/s desde z = 0
  for (let i = 0; i < 460 && !boarded; i++) {
    pz -= 2.2 * 0.05;
    stepPoliceOfficerAI(officer, 0, 0, pz, 2.2, true, 0, pz, [car], [], [], 0.05, () => 0.5, false, 0, -2.2);
    const behav = officer.behavior as string;
    if (behav === 'returning_to_car') {
      sawReturning = true;
      if (remountStep < 0) remountStep = i;
    }
    maxDistFromCar = Math.max(maxDistFromCar, Math.hypot(officer.x - 0, officer.z - -12));
    if (officer.boardCarRequest && behav === 'in_car') boarded = true;
  }
  assert.ok(sawReturning || boarded, 'debe decidir volver a su patrullero (o subirse directo si ya está en la puerta)');
  assert.ok(boarded, 'debe montarse de nuevo en su patrullero y quedarse dentro para seguir en auto');
  assert.ok(remountStep < 300, `remonta demasiado tarde (paso ${remountStep} de 460)`);
  assert.ok(maxDistFromCar < 13, `no debe alejarse de su patrullero persiguiendo a pie (llegó a ${maxDistFromCar.toFixed(1)} m)`);
});

test('sospechoso que huye EN AUTO a 16 m: el oficial remonta de inmediato (ya no se queda plantado)', () => {
  const car = makeCover('police_car_0', 0, -12, 0);
  const officer = createPoliceOfficer(52, 0, -13.4, 0, 3, 2, 0);
  officer.hasCar = true;
  officer.carX = 0;
  officer.carZ = -12;
  officer.carYaw = 0;
  officer.behavior = 'in_cover';
  officer.coverId = car.id;
  // Jugador en vehículo a ~16 m escapando a 12 m/s
  stepPoliceOfficerAI(officer, 0, 0, -29.4, 12, true, 0, 0, [car], [], [], 0.05, () => 0.5, true);
  assert.equal(officer.behavior, 'returning_to_car', 'con el sospechoso huyendo en vehículo debe volver ya a su patrullero');
});

test('oficial que pierde de vista al sospechoso lejano vuelve al patrullero: NO se va a buscarlo a pie por el mapa', () => {
  const car = makeCover('police_car_0', 0, -12, 0);
  const officer = createPoliceOfficer(53, 0, -13.4, 0, 3, 2, 0);
  officer.hasCar = true;
  officer.carX = 0;
  officer.carZ = -12;
  officer.carYaw = 0;
  officer.behavior = 'in_cover';
  officer.coverId = car.id;
  // No avistado y a 40 m: el estado "searching" NO debe pisar la vuelta al patrullero
  stepPoliceOfficerAI(officer, 0, 0, -53.4, 0, false, 0, -53.4, [car], [], [], 0.05, () => 0.5, false);
  assert.equal(officer.behavior, 'returning_to_car', 'debe volver al patrullero, no caminar a buscar al sospechoso a pie');
});

test('bajo fuego dirigido el oficial en cobertura RESPONDE el fuego (no se queda 100% pasivo)', () => {
  const car = makeCover('police_car_0', 0, -12, 0);
  const officer = createPoliceOfficer(54, 0, -13.4, 0, 3, 2, 0);
  officer.coverId = car.id;
  officer.coverX = 0;
  officer.coverZ = -13.4;
  officer.peekOffsetX = 2.6;
  officer.peekOffsetZ = 0;
  officer.behavior = 'in_cover';
  officer.stateTimer = 0.01;
  let fired = 0;
  for (let i = 0; i < 480; i++) {
    // El jugador le dispara apuntándole cada 0.25 s (fuego dirigido sostenido)
    if (i % 5 === 0) officer.suppressedTimer = Math.max(officer.suppressedTimer, 0.8);
    const res = stepPoliceOfficerAI(officer, 0, 0, 0, 0, true, 0, 0, [car], [], [], 0.05, () => 0.5);
    if (res.firedShot) fired += 1;
  }
  assert.ok(fired >= 3, `debe devolver el fuego bajo supresión (disparos: ${fired})`);
});

test('con patrullero propio NO cruzan lejos a cubrirse detrás de coches ajenos (correa de cobertura)', () => {
  const own = makeCover('own', 0, -30, 4);
  const foreign = makeCover('foreign', 0, -15);
  const officer = createPoliceOfficer(55, 0, -28, 0, 3, 5, 4);
  officer.hasCar = true;
  officer.carX = 0;
  officer.carZ = -30;
  officer.carYaw = 0;
  const cover = findBestCoverSpot(officer, 0, 0, [own, foreign], [], []);
  assert.ok(
    cover === null || cover.coverId === 'own',
    `debe cubrirse junto a SU patrullero (o nada), eligió: ${cover ? cover.coverId : 'nada'}`,
  );
});
