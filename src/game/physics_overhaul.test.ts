import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createCarDamage,
  registerBlastDeformation,
  registerImpact,
  registerRoofCrush,
} from './damage';
import { applyDents, PS2CarModel } from './models';

function makeDeformable(mesh: THREE.Mesh) {
  const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
  return { mesh, base: new Float32Array(pos.array as ArrayLike<number>) };
}
import {
  computeCarBottomOffset,
  computeFlatTireSag,
  DebrisPieceState,
  DebrisScrapeEvent,
  getDebrisEffectiveHalfH,
  resolveCarPair,
  stepCarPhysics,
  stepDebrisPhysics,
  triggerCarExplosionLaunch,
  triggerTireBlowout,
} from './physics';
import {
  computeVehicleRagdollImpulse,
  createPlayerRagdollState,
  stepPlayerRagdoll,
  triggerPlayerRagdoll,
} from './ragdoll';
import { CarState, InputSnapshot, PlayerState, StaticBox } from './types';

function makeCar(overrides: Partial<CarState> = {}): CarState {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    grounded: true,
    airTime: 0,
    yaw: 0,
    speed: 0,
    driftAngle: 0,
    drifting: false,
    wasOnRamp: false,
    lastRampVy: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pitchTilt: 0,
    rollTilt: 0,
    airPitch: 0,
    suspensionOffset: 0,
    braking: false,
    headlightsOn: true,
    flatTires: 0,
    flatMask: [false, false, false, false],
    damageFactor: 0,
    ...overrides,
  };
}

const idleInput: InputSnapshot = {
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
};

test('applyDents deforms exterior, interior, and rotated sub-meshes coherently in 3D and applies roofCrush', () => {
  const root = new THREE.Group();
  const chassisPivot = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(chassisPivot);
  chassisPivot.add(bodyGroup);

  const exterior = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 4.0, 6, 4, 8), new THREE.MeshStandardMaterial());
  exterior.position.set(0, 0.95, 0);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.08, 2, 2, 1), new THREE.MeshStandardMaterial());
  badge.position.set(0, 1.48, 0.0);
  badge.rotation.x = Math.PI / 2; // rotated sub-mesh on roof!
  bodyGroup.add(exterior, badge);

  const model: PS2CarModel = {
    root,
    chassisPivot,
    bodyGroup,
    shadowPlane: new THREE.Mesh(),
    wheelFLPivot: new THREE.Group(),
    wheelFRPivot: new THREE.Group(),
    wheelSpinMeshes: [],
    brakeLights: [],
    headlights: [],
    deform: [makeDeformable(exterior), makeDeformable(badge)],
    tireBase: [],
  };

  const dmg = createCarDamage();
  const car = makeCar();
  registerImpact(dmg, car, 0, 1.4, -1.6, 0, -1, 16, 0.3);
  registerRoofCrush(dmg, 0.85, 0.15);
  registerBlastDeformation(dmg, 3, 1.0);

  applyDents(model, dmg.dents, dmg.roofCrush ?? 0);

  // Roof badge vertices must move DOWN in world Y when roof is crushed
  const badgePos = badge.geometry.attributes.position as THREE.BufferAttribute;
  const baseBadge = model.deform[1].base;
  let movedBadge = false;
  for (let i = 0; i < badgePos.count; i++) {
    const dx = badgePos.getX(i) - baseBadge[i * 3];
    const dy = badgePos.getY(i) - baseBadge[i * 3 + 1];
    const dz = badgePos.getZ(i) - baseBadge[i * 3 + 2];
    if (Math.hypot(dx, dy, dz) > 0.08) movedBadge = true;
  }
  assert.ok(movedBadge, 'rotated roof badge mesh should deform with roofCrush/dents');

  // Exterior top vertices must drop significantly under roofCrush
  const extPos = exterior.geometry.attributes.position as THREE.BufferAttribute;
  let maxDrop = 0;
  for (let i = 0; i < extPos.count; i++) {
    const by = model.deform[0].base[i * 3 + 1];
    if (by > 0.35) {
      maxDrop = Math.max(maxDrop, by - extPos.getY(i));
    }
  }
  assert.ok(maxDrop > 0.2, `expected dramatic roof drop > 0.2m, got ${maxDrop.toFixed(3)}`);
});

test('resolveCarPair transfers realistic PIT yaw spin and stays inelastic on head-on crashes', () => {
  // PIT maneuver: striker hits rear-right corner of target car
  const target = makeCar({ x: 0, z: 0, vx: 0, vz: -12, speed: 12, yaw: 0 });
  const striker = makeCar({ x: 1.5, z: 1.6, vx: -4.5, vz: -14, speed: 14, yaw: 0.25 });
  const pit = resolveCarPair(target, striker, 1.0, 1.2);
  assert.ok(pit.collided, 'PIT setup should collide');
  assert.ok(Math.abs(target.yawRate ?? 0) > 0.4, `PIT should induce real yawRate, got ${target.yawRate}`);

  // High-speed head-on crash should crumple (lose most relative speed, not bounce like rubber)
  const a = makeCar({ x: 0, z: 0, vx: 0, vz: -16, speed: 16, yaw: 0 });
  const b = makeCar({ x: 0, z: -3.8, vx: 0, vz: 16, speed: 16, yaw: Math.PI });
  const relBefore = Math.abs(a.vz - b.vz);
  const headOn = resolveCarPair(a, b, 1.0, 1.0);
  assert.ok(headOn.collided);
  const relAfter = Math.abs(a.vz - b.vz);
  assert.ok(relAfter < relBefore * 0.25, `hard crash should be inelastic: ${relBefore} -> ${relAfter}`);
});

test('double front tire blowout at speed flips car forward (pitch endo) & computeCarBottomOffset is exact', () => {
  const car = makeCar({
    vx: 0,
    vz: -18,
    speed: 18,
    flatTires: 2,
    flatMask: [true, true, false, false],
  });
  triggerTireBlowout(car, 0);
  triggerTireBlowout(car, 1);

  let maxAbsPitch = 0;
  let maxAbsRoll = 0;
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, idleInput, [], 1 / 60);
    maxAbsPitch = Math.max(maxAbsPitch, Math.abs(car.pitchAngle ?? 0));
    maxAbsRoll = Math.max(maxAbsRoll, Math.abs(car.rollAngle ?? 0));
  }
  assert.ok(maxAbsPitch > 1.2 || maxAbsRoll > 1.2, `double front blowout should induce full 3D flip (pitch=${maxAbsPitch.toFixed(2)}, roll=${maxAbsRoll.toFixed(2)})`);

  // Exact bottom offsets for upright, inverted, and crushed inverted poses
  const upright = computeCarBottomOffset(0, 0, 0);
  assert.equal(upright.isInverted, false);
  assert.ok(Math.abs(upright.bottomOffset) < 0.001);

  const inverted = computeCarBottomOffset(Math.PI, 0, 0);
  assert.equal(inverted.isInverted, true);
  assert.ok(Math.abs(inverted.bottomOffset) < 0.001);

  const crushed = computeCarBottomOffset(Math.PI, 0, 0.8);
  assert.equal(crushed.isInverted, true);
  assert.ok(crushed.bottomOffset < -0.1, `crushed inverted roof should drop flush: got ${crushed.bottomOffset}`);
});

test('moving explosion launch flips car into air while preserving momentum and debris emits scrape sparks', () => {
  const car = makeCar({ vx: 0, vz: -15, speed: 15 });
  triggerCarExplosionLaunch(car, 0.4, -1.0);
  assert.ok(car.vy > 5, 'explosion launch should throw car violently upward');
  assert.ok(Math.abs(car.pitchRate ?? 0) > 2.5, 'explosion launch should pitch car for somersault');

  const debris: DebrisPieceState[] = [
    {
      x: 0,
      y: 0.4,
      z: 0,
      vx: 14,
      vy: -6,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      sx: 0,
      sy: 0,
      sz: 0,
      halfW: 0.7,
      halfH: 0.2,
      halfD: 1.2,
      radius: 0.8,
      isWheel: false,
      mass: 8.5,
      airDrag: 0.16,
      groundFriction: 2.9,
      kind: 'chassis',
      bounciness: 0.25,
      life: 10,
      smoking: true,
      burning: true,
    },
  ];
  const scrapes: DebrisScrapeEvent[] = [];
  stepDebrisPhysics(debris, [], 0.05, [], scrapes);
  assert.ok(scrapes.length > 0, 'fast metal chassis hitting asphalt should emit scrape spark events');
  assert.ok(debris[0].vx > 9.5, 'heavy chassis should keep most horizontal momentum on bounce');
});

test('computeVehicleRagdollImpulse distinguishes hood-scoop from side-swipe and recovers smoothly', () => {
  const car = makeCar({ x: 0, z: 0, vx: 0, vz: -16, speed: 16, yaw: 0 });
  const frontPlayer: PlayerState = {
    x: 0.2, y: 0, z: -2.2, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
    grounded: true, coyoteTimer: 0, jumpBuffer: 0, isClimbing: false,
    climbTimer: 0, climbDuration: 0.8, climbStartX: 0, climbStartY: 0, climbStartZ: 0,
    climbEndX: 0, climbEndY: 0, climbEndZ: 0, inCar: false, stamina: 100, walkDistance: 0,
  };
  const scoop = computeVehicleRagdollImpulse(frontPlayer, car);
  assert.equal(scoop.isHoodScoop, true);
  assert.ok(scoop.vz < -10 && scoop.vy > 5, `hood scoop should launch player along car forward & up: ${JSON.stringify(scoop)}`);

  const sidePlayer: PlayerState = { ...frontPlayer, x: 1.3, z: 0.1 };
  const swipe = computeVehicleRagdollImpulse(sidePlayer, car);
  assert.equal(swipe.isHoodScoop, false);
  assert.ok(swipe.vx > 4, `side swipe should push outward: ${JSON.stringify(swipe)}`);

  const ragdoll = createPlayerRagdollState();
  const wall: StaticBox = { id: 'w', minX: -2, maxX: 2, minY: 0, maxY: 3, minZ: -7, maxZ: -6, climbable: false };
  triggerPlayerRagdoll(ragdoll, frontPlayer, 'vehicle', scoop.vx, scoop.vy, scoop.vz);
  let bouncedWall = false;
  let stoodUp = false;
  for (let i = 0; i < 110; i++) {
    const res = stepPlayerRagdoll(ragdoll, frontPlayer, [wall], [], 0.02);
    if (res.bounced) bouncedWall = true;
    if (res.stoodUpNow) { stoodUp = true; break; }
  }
  assert.ok(bouncedWall, 'ragdoll hitting wall/ground should emit bounce');
  assert.ok(stoodUp, 'ragdoll should complete smooth recovery within 2.2s');
});

test('computeFlatTireSag lowers and tilts the body toward punctured wheel(s)', () => {
  const none = computeFlatTireSag([false, false, false, false]);
  assert.equal(none.pitchSag, 0);
  assert.equal(none.rollSag, 0);
  assert.equal(none.dropY, 0);

  // Front-left flat: drops front nose (pitchSag < 0), leans left (rollSag > 0), lowers Y
  const fl = computeFlatTireSag([true, false, false, false]);
  assert.ok(fl.pitchSag < -0.02, `FL flat should drop nose, got pitchSag=${fl.pitchSag}`);
  assert.ok(fl.rollSag > 0.04, `FL flat should lean left, got rollSag=${fl.rollSag}`);
  assert.ok(fl.dropY < -0.02, `FL flat should drop ride height, got dropY=${fl.dropY}`);

  // All 4 flats: balanced drop with zero net lean
  const all = computeFlatTireSag([true, true, true, true]);
  assert.ok(Math.abs(all.pitchSag) < 1e-6);
  assert.ok(Math.abs(all.rollSag) < 1e-6);
  assert.ok(all.dropY < fl.dropY * 2.5, `all 4 flats should sit noticeably lower, got ${all.dropY}`);
});

test('resolveCarPair keeps cars grounded and calm on moderate collisions', () => {
  const a = makeCar({ x: 0, z: 0, vx: 0, vz: -6, speed: 6, yaw: 0 });
  const b = makeCar({ x: 0.4, z: -3.8, vx: 0, vz: 6, speed: 6, yaw: Math.PI });
  const res = resolveCarPair(a, b, 1.0, 1.0);
  assert.ok(res.collided);
  assert.equal(a.vy, 0, 'moderate collision must not launch car A airborne');
  assert.equal(b.vy, 0, 'moderate collision must not launch car B airborne');
  assert.ok(Math.abs(a.yawRate ?? 0) <= 3.01, `yawRate should be clamped, got ${a.yawRate}`);
  assert.ok(Math.abs(b.yawRate ?? 0) <= 3.01, `yawRate should be clamped, got ${b.yawRate}`);
});

test('debris does not hover past box edges and flat panels settle broad-side down', () => {
  const box: StaticBox = { id: 'ledge', minX: -2, maxX: 2, minY: 0, maxY: 2.0, minZ: -2, maxZ: 2, climbable: false };
  // Place a hood slightly past the right edge of the box (x = 2.15 > maxX = 2.0)
  const hood: DebrisPieceState = {
    x: 2.15, y: 2.3, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0.35, ry: 0.2, rz: 0.4, sx: 0, sy: 0, sz: 0,
    halfW: 0.72, halfH: 0.06, halfD: 0.65, radius: 0.72,
    isWheel: false, kind: 'hood', bounciness: 0.2, life: 15, fadeDuration: 3.2, flatResting: true,
  };
  const door: DebrisPieceState = {
    x: 6.0, y: 1.5, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0.1, ry: 0, rz: 0.25, sx: 0, sy: 0, sz: 0,
    halfW: 0.07, halfH: 0.42, halfD: 0.65, radius: 0.65,
    isWheel: false, kind: 'door', bounciness: 0.18, life: 15, fadeDuration: 3.2,
  };
  for (let i = 0; i < 200; i++) {
    stepDebrisPhysics([hood, door], [box], 0.02);
  }
  assert.ok(hood.y < 0.3, `hood past box edge must fall to ground instead of hovering at box top, got y=${hood.y.toFixed(3)}`);
  assert.ok(Math.abs(hood.y - getDebrisEffectiveHalfH(hood)) < 0.03, `hood must rest flush on asphalt, y=${hood.y.toFixed(3)}`);
  assert.ok(Math.abs(Math.abs(door.rz) - Math.PI / 2) < 0.2, `door should fall flat on its side, rz=${door.rz.toFixed(3)}`);
});

test('high-speed head-on wall crash dips nose down slightly, stays grounded upright, and projects dent onto front bumper', () => {
  const wall: StaticBox = { id: 'wall', minX: -10, maxX: 10, minY: 0, maxY: 6, minZ: -12, maxZ: -10, climbable: false };
  const car = makeCar({ x: 0, y: 0, z: -8.65, vx: 0, vz: -19, speed: 19, yaw: 0 });
  const res = stepCarPhysics(car, idleInput, [wall], 1 / 60);
  assert.equal(res.collided, true);
  assert.equal(car.grounded, true, 'flat wall crash must NOT launch car into the air');
  assert.equal(Boolean(car.onRoof), false, 'flat wall crash must NOT flip car onto its roof');
  assert.ok((car.pitchRate ?? 0) <= 0, `head-on wall hit must dip nose down (<=0), NOT up! got pitchRate=${car.pitchRate}`);
  assert.ok((res.wallPointZ ?? 0) < car.z - 1.9, `wall dent contact should sit on actual front bumper, got ${res.wallPointZ} vs car.z=${car.z}`);
});

test('low-speed scrape dents visibly without draining car health, while upside-down car rests rock-solid without jitter', () => {
  const dmg = createCarDamage();
  const c = makeCar();
  const hpLoss = registerImpact(dmg, c, 0, 0.6, -2.0, 0, -1, 3.2);
  assert.equal(dmg.dents.length, 1, '3.2 m/s scrape must leave a visible dent');
  assert.equal(hpLoss, 0, 'gentle scrape must keep full structural health');

  // Inverted car sitting on roof with residual spin must settle monotonically with zero bounce/jitter
  const inv = makeCar({
    y: 0, vy: 0, vx: 0, vz: 0, speed: 0, grounded: true, onRoof: true,
    rollAngle: Math.PI + 0.08, rollRate: 2.5, pitchAngle: 0.05, pitchRate: -1.8,
  });
  let maxVy = 0;
  for (let i = 0; i < 60; i++) {
    stepCarPhysics(inv, idleInput, [], 1 / 60);
    maxVy = Math.max(maxVy, inv.vy);
  }
  assert.equal(maxVy, 0, `settled upside-down car must not bounce/jitter vertically, maxVy=${maxVy}`);
  assert.ok(Math.abs((inv.rollAngle ?? 0) - Math.PI) < 0.03, `inverted roll must settle cleanly to PI, got ${inv.rollAngle}`);
  assert.ok(Math.abs(inv.pitchAngle ?? 0) < 0.03, `inverted pitch must settle cleanly to 0, got ${inv.pitchAngle}`);
});

test('car parked straight on ramp sits flush with matched groundPitch and zero relative bottomOffset', () => {
  const ramp: StaticBox = {
    id: 'ramp-test',
    minX: -3.2,
    maxX: 3.2,
    minY: 0,
    maxY: 2.35,
    minZ: -18.5,
    maxZ: -9.5,
    climbable: false,
    isRamp: true,
    rampAxis: 'z-',
    rampLowY: 0,
    rampHighY: 2.35,
  };
  const car = makeCar({ x: 0, y: 1.15, z: -14, yaw: 0, grounded: true });
  for (let i = 0; i < 45; i++) {
    stepCarPhysics(car, idleInput, [ramp], 1 / 60);
  }
  const expectedPitch = Math.atan(2.35 / 9.0);
  assert.ok(
    Math.abs((car.groundPitch ?? 0) - expectedPitch) < 0.03,
    `groundPitch must match ramp slope ${expectedPitch.toFixed(3)}, got ${car.groundPitch}`
  );
  assert.ok(
    Math.abs((car.pitchAngle ?? 0) - expectedPitch) < 0.04,
    `car pitchAngle must match ramp slope ${expectedPitch.toFixed(3)}, got ${car.pitchAngle}`
  );
  const relOffset = computeCarBottomOffset((car.pitchAngle ?? 0) - (car.groundPitch ?? 0), (car.rollAngle ?? 0) - (car.groundRoll ?? 0), 0);
  assert.ok(
    Math.abs(relOffset.bottomOffset) < 0.03,
    `car tires must sit flush on ramp (zero floating lift!), got bottomOffset=${relOffset.bottomOffset.toFixed(3)}`
  );
});

test('car straddling ramp side edge rolls sideways naturally onto slope instead of floating flat', () => {
  const ramp: StaticBox = {
    id: 'ramp-edge',
    minX: -3.2,
    maxX: 3.2,
    minY: 0,
    maxY: 2.35,
    minZ: -18.5,
    maxZ: -9.5,
    climbable: false,
    isRamp: true,
    rampAxis: 'z-',
    rampLowY: 0,
    rampHighY: 2.35,
  };
  // Car sits at x = -3.2 (left wheels on flat asphalt y=0, right wheels on ramp surface ~1.17m)
  const car = makeCar({ x: -3.2, y: 0.6, z: -14, yaw: 0, grounded: true });
  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, idleInput, [ramp], 1 / 60);
  }
  assert.ok(
    (car.groundRoll ?? 0) > 0.35,
    `right wheels elevated on ramp must produce positive groundRoll, got ${car.groundRoll}`
  );
  assert.ok(
    (car.rollAngle ?? 0) > 0.3,
    `car body must roll sideways instead of hovering horizontally flat, got ${car.rollAngle}`
  );
  assert.ok(
    car.y > 0.35 && car.y < 0.9,
    `straddling car center Y must rest between asphalt (0) and ramp (~1.17), got ${car.y}`
  );
});

test('car stopped on ramp top lip or platform corner tilts toward unsupported side without sinking or teleporting', () => {
  const ramp: StaticBox = {
    id: 'ramp-lip',
    minX: -3.2,
    maxX: 3.2,
    minY: 0,
    maxY: 2.35,
    minZ: -18.5,
    maxZ: -9.5,
    climbable: false,
    isRamp: true,
    rampAxis: 'z-',
    rampLowY: 0,
    rampHighY: 2.35,
  };
  // 1) Front nose hanging over ramp top lip (center at z=-17.5 -> rampH ~2.09, front wheels at -18.92 -> off edge!)
  const lipCar = makeCar({ x: 0, y: 2.09, z: -17.5, yaw: 0, grounded: true });
  for (let i = 0; i < 45; i++) {
    stepCarPhysics(lipCar, idleInput, [ramp], 1 / 60);
  }
  assert.ok(Math.abs(lipCar.x) < 0.02 && Math.abs(lipCar.z - (-17.5)) < 0.05, `car parked on ramp lip must NOT teleport horizontally: (${lipCar.x}, ${lipCar.z})`);
  assert.ok(lipCar.y > 1.9, `car parked on ramp lip must NOT sink into ramp, got y=${lipCar.y.toFixed(3)}`);
  assert.ok((lipCar.groundPitch ?? 0) < -0.05, `unsupported front nose must dip realistically downward, got groundPitch=${lipCar.groundPitch}`);

  // 2) Side edge near tall upper half of ramp (center 0.55m inside edge -> no horizontal TP or sink!)
  const sideCar = makeCar({ x: -2.65, y: 1.95, z: -17.0, yaw: 0, grounded: true });
  for (let i = 0; i < 45; i++) {
    stepCarPhysics(sideCar, idleInput, [ramp], 1 / 60);
  }
  assert.ok(Math.abs(sideCar.x - (-2.65)) < 0.03, `car near ramp side edge must NOT be teleported sideways, got x=${sideCar.x}`);
  assert.ok(sideCar.y > 1.72, `car with CG inside ramp must NOT sink into ramp, got y=${sideCar.y}`);

  // 3) Elevated flat deck with 1 corner overhanging: RR off corner -> weight dips toward RR (pitch>0, roll<0), FL off -> pitch<0, roll>0
  const deck: StaticBox = {
    id: 'deck',
    minX: -4,
    maxX: 4,
    minY: 0,
    maxY: 2.1,
    minZ: -4,
    maxZ: 4,
    climbable: true,
  };
  // Only RR wheel off deck (+X/+Z corner) at yaw=0.78 -> (4.59, 2.61) is off while FL, FR, RL, C are solidly on deck!
  const rrOver = makeCar({ x: 3.0, y: 2.1, z: 2.2, yaw: 0.78, grounded: true });
  for (let i = 0; i < 45; i++) {
    stepCarPhysics(rrOver, idleInput, [deck], 1 / 60);
  }
  assert.ok(Math.abs(rrOver.x - 3.0) < 0.03 && Math.abs(rrOver.z - 2.2) < 0.03, `corner overhang must NOT teleport car: (${rrOver.x}, ${rrOver.z})`);
  assert.ok(rrOver.y >= 2.02, `supported diagonal must keep car on deck without sinking, got y=${rrOver.y}`);
  assert.ok((rrOver.pitchAngle ?? 0) > 0.04 && (rrOver.rollAngle ?? 0) < -0.06, `weight must tilt toward overhanging RR corner, got pitch=${rrOver.pitchAngle}, roll=${rrOver.rollAngle}`);

  // Only FL wheel off deck (-X/-Z corner) at yaw=0.78 -> (-4.59, -2.61) is off while FR, RL, RR, C are solidly on deck!
  const flOver = makeCar({ x: -3.0, y: 2.1, z: -2.2, yaw: 0.78, grounded: true });
  for (let i = 0; i < 45; i++) {
    stepCarPhysics(flOver, idleInput, [deck], 1 / 60);
  }
  assert.ok(flOver.y >= 2.02, `supported diagonal must keep car on deck for FL overhang, got y=${flOver.y}`);
  assert.ok((flOver.pitchAngle ?? 0) < -0.04 && (flOver.rollAngle ?? 0) > 0.06, `weight must tilt toward overhanging FL corner, got pitch=${flOver.pitchAngle}, roll=${flOver.rollAngle}`);
});

test('high-speed ramp jump ascends smoothly to the lip with zero pre-lip dip or nose-down snap', () => {
  const ramp: StaticBox = {
    id: 'ramp-launch',
    minX: -3.2,
    maxX: 3.2,
    minY: 0,
    maxY: 2.35,
    minZ: -18.5,
    maxZ: -9.5,
    climbable: false,
    isRamp: true,
    rampAxis: 'z-',
    rampLowY: 0,
    rampHighY: 2.35,
  };
  const car = makeCar({ x: 0, y: 0, z: -4, vx: 0, vz: -18, speed: 18, yaw: 0, grounded: true });
  const throttleInput: InputSnapshot = { ...idleInput, moveY: 1 };
  let prevY = 0;
  let tookOff = false;
  let minPitchOnRamp = 1;
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, throttleInput, [ramp], 1 / 60);
    if (car.z >= -18.5 && car.z <= -9.5) {
      assert.ok(car.y >= prevY - 0.02, `car.y must climb monotonically on ramp without dipping, prev=${prevY.toFixed(3)}, cur=${car.y.toFixed(3)} at z=${car.z.toFixed(2)}`);
      if (car.z <= -13.0) {
        minPitchOnRamp = Math.min(minPitchOnRamp, car.pitchAngle ?? 0);
      }
      prevY = car.y;
    }
    if (car.z < -18.6 && !car.grounded && car.vy > 0) {
      tookOff = true;
      break;
    }
  }
  assert.ok(tookOff, 'high-speed car must transition smoothly into upward parabolic takeoff past ramp lip');
  assert.ok(minPitchOnRamp > 0.16, `car must hold positive uphill pitch across ramp crest without nose-down snap, minPitch=${minPitchOnRamp.toFixed(3)}`);
});

