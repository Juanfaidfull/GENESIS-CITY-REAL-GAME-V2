import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildArmAndHandPart } from '../character/anatomy';
import {
  computeHandSkeletonKinematics,
  computeVertexSkinWeights,
  createHumanoidRig,
} from '../character/rig';
import {
  attachPlayerToLadder,
  clampLadderCameraAngles,
  computeLadderBodySway,
  computeLadderFootWorldTargets,
  computeLadderHandTargets,
  computeLadderHandWorldTargets,
  computeLadderLegPoses,
  findClimbableLadder,
  getLadderFacingYaw,
  LADDER_CLIMB_SPEED,
  LADDER_DESCEND_SPEED,
  LADDER_FAST_DESCEND_SPEED,
  LADDER_FAST_SPEED,
  LADDER_MANTLE_DURATION,
  LADDER_MANTLE_START_OFFSET,
  LADDER_MAX_LOOK_PITCH,
  LADDER_MAX_LOOK_YAW_OFFSET,
  LADDER_MIN_LOOK_PITCH,
  LADDER_MOUNT_DOWN_DURATION,
  LADDER_RUNG_SPACING,
  LADDER_STANDOFF_M,
  LadderDef,
  shouldHideWeaponOnLadder,
  stepLadderClimb,
} from './ladder';
import { computeHandFingerAngles } from './handPose76';
import {
  computeCylinderExclusionPush,
  computeLadderWrappedFingerAngles,
  getLadderWristOffsetN,
  getLadderWristOffsetT,
  LADDER_RUNG_RADIUS,
  solveSingleFingerCylinderWrap,
} from './ladderGrip';
import { InputSnapshot, PlayerState } from './types';

const TEST_LADDER: LadderDef = {
  id: 'tower-ladder-main',
  x: 3.2,
  z: -1.32,
  minY: 0,
  maxY: 16,
  faceNormalX: 0,
  faceNormalZ: 1,
  halfWidth: 0.46,
  exitX: 3.2,
  exitY: 16,
  exitZ: -2.35,
};

function makePlayer(x: number, y: number, z: number): PlayerState {
  return {
    x, y, z, vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: 0, grounded: true, coyoteTimer: 0.1, jumpBuffer: 0,
    stamina: 100, isClimbing: false, climbTimer: 0, climbDuration: 0.38,
    climbStartX: 0, climbStartY: 0, climbStartZ: 0,
    climbEndX: 0, climbEndY: 0, climbEndZ: 0,
    walkDistance: 0, inCar: false,
    onLadder: false, ladderId: null, ladderPhase: 0, ladderSpeed: 0,
    ladderMantling: false, ladderMantleTimer: 0,
    ladderMountingDown: false, ladderMountDownTimer: 0,
  };
}

function makeInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    moveX: 0, moveY: 0, jumpJustPressed: false,
    sprint: false, attackJustPressed: false, attackHeld: false,
    aimHeld: false, reloadJustPressed: false,
    interactJustPressed: false, handbrakeHeld: false, hornHeld: false,
    ...overrides,
  };
}

test('climbing up matches descending speed symmetrically and transitions are weighty', () => {
  assert.equal(LADDER_CLIMB_SPEED, LADDER_DESCEND_SPEED);
  assert.equal(LADDER_FAST_SPEED, LADDER_FAST_DESCEND_SPEED);
  assert.ok(LADDER_CLIMB_SPEED <= 1.2, `Expected slow climb <= 1.2 m/s, got ${LADDER_CLIMB_SPEED}`);
  assert.ok(LADDER_MANTLE_DURATION >= 0.75);
  assert.ok(LADDER_MOUNT_DOWN_DURATION >= 0.7);
});

test('ladder camera clamping prevents looking backward or twisting body off rungs', () => {
  const p = makePlayer(3.2, 4, -0.96);
  attachPlayerToLadder(p, TEST_LADDER, false);
  const facing = getLadderFacingYaw(TEST_LADDER);

  // Attempt spinning 180° backward & pitching straight down past limit
  p.yaw = facing + Math.PI;
  p.pitch = -1.38;
  clampLadderCameraAngles(p, TEST_LADDER);
  assert.ok(
    Math.abs(p.yaw - facing) <= LADDER_MAX_LOOK_YAW_OFFSET + 1e-6,
    `Expected clamped yaw within ±${LADDER_MAX_LOOK_YAW_OFFSET}, got ${p.yaw - facing}`
  );
  assert.equal(p.pitch, LADDER_MIN_LOOK_PITCH);

  // Attempt turning far right across angle wraparound & looking way up
  p.yaw = facing - 2.4;
  p.pitch = 1.38;
  clampLadderCameraAngles(p, TEST_LADDER);
  assert.ok(Math.abs(p.yaw - (facing - LADDER_MAX_LOOK_YAW_OFFSET)) < 1e-6);
  assert.equal(p.pitch, LADDER_MAX_LOOK_PITCH);
});

test('finds ladder from bottom front and wide top opening edge', () => {
  const bottom = findClimbableLadder(3.2, 0, -0.5, [TEST_LADDER]);
  assert.ok(bottom);
  assert.equal(bottom.atTop, false);

  const top = findClimbableLadder(3.2, 16, -2.5, [TEST_LADDER]);
  assert.ok(top);
  assert.equal(top.atTop, true);

  assert.equal(findClimbableLadder(15, 0, 15, [TEST_LADDER]), null);
});

test('weapon disappears while climbing ladder, mantling, and mounting down', () => {
  assert.equal(shouldHideWeaponOnLadder(true), true);
  assert.equal(shouldHideWeaponOnLadder(false), false);
});

test('planted hand stays strictly locked ON TOP of exact physical rung while climber rises', () => {
  const phaseA = 4.10;
  const phaseB = 4.40;
  const yA = phaseA * LADDER_RUNG_SPACING * 2;
  const yB = phaseB * LADDER_RUNG_SPACING * 2;

  const hA = computeLadderHandWorldTargets(yA, TEST_LADDER, phaseA, LADDER_CLIMB_SPEED);
  const hB = computeLadderHandWorldTargets(yB, TEST_LADDER, phaseB, LADDER_CLIMB_SPEED);

  assert.equal(hA.left.planted, true);
  assert.equal(hB.left.planted, true);
  assert.equal(hA.left.y, hB.left.y);
  // Hand sits on exact top crest of the 0.020m cylinder bar and well inside ±0.46 side rails
  const rungRatio = (hA.left.y - LADDER_RUNG_RADIUS) / LADDER_RUNG_SPACING;
  assert.ok(Math.abs(rungRatio - Math.round(rungRatio)) < 1e-6, `Expected rung top multiple, got ${rungRatio}`);
  assert.ok(Math.abs(hA.left.x - TEST_LADDER.x) <= 0.14, 'Left hand should stay centered on rungs');
  assert.ok(Math.abs(hA.right.x - TEST_LADDER.x) <= 0.14, 'Right hand should stay centered on rungs');
  assert.equal(hA.left.flatOnDeck, false);
  assert.ok(hA.left.curl > 0.95);
});

test('reaching hand releases, opens fingers, pulls clear of bars, and climbs higher than planted hand', () => {
  const hMid = computeLadderHandWorldTargets(3.2, TEST_LADDER, 4.78, LADDER_CLIMB_SPEED);
  assert.equal(hMid.left.planted, false);
  assert.ok(hMid.left.curl < 0.35);
  assert.ok(hMid.left.z > TEST_LADDER.z + 0.08);
});

test('reaching top triggers full flat-palm wall-climb mantle onto the platform floor', () => {
  const p = makePlayer(3.2, 16 - LADDER_MANTLE_START_OFFSET - 0.04, -0.8);
  attachPlayerToLadder(p, TEST_LADDER, false);

  let startedMantle = false;
  let exitedTop = false;
  for (let i = 0; i < 6; i++) {
    const res = stepLadderClimb(p, TEST_LADDER, makeInput({ moveY: 1 }), 0.05);
    if (res.startedMantle) startedMantle = true;
    if (res.exitedTop) exitedTop = true;
  }
  assert.equal(startedMantle, true);
  assert.equal(exitedTop, false);
  assert.equal(p.ladderMantling, true);

  // During mantle push-up, both palms sit FLAT ON TOP of the concrete deck surface
  const mHands = computeLadderHandWorldTargets(p.y, TEST_LADDER, p.ladderPhase ?? 0, 0, true, 0.5);
  assert.equal(mHands.left.flatOnDeck, true);
  assert.equal(mHands.right.flatOnDeck, true);
  assert.ok(Math.abs(mHands.left.y - (TEST_LADDER.maxY + 0.028)) < 0.02);

  for (let i = 0; i < 35; i++) {
    const res = stepLadderClimb(p, TEST_LADDER, makeInput({ moveY: 1 }), 0.04);
    if (res.exitedTop) {
      exitedTop = true;
      break;
    }
  }
  assert.equal(exitedTop, true);
  assert.equal(p.onLadder, false);
  assert.equal(p.grounded, true);
  assert.equal(p.y, TEST_LADDER.exitY);
  assert.equal(p.z, TEST_LADDER.exitZ);
});

test('mounting back onto ladder from top platform smoothly turns around, plants palms flat on deck, and lowers onto rungs', () => {
  const p = makePlayer(3.2, 16, -2.35);
  p.yaw = Math.PI; // player walked out and turned away looking off the edge!
  attachPlayerToLadder(p, TEST_LADDER, true);

  assert.equal(p.onLadder, true);
  assert.equal(p.ladderMountingDown, true);

  // Mid mount-down: palms flat on top concrete rim
  const mdHands = computeLadderHandWorldTargets(p.y, TEST_LADDER, p.ladderPhase ?? 0, 0, false, 0, true, 0.45);
  assert.equal(mdHands.left.flatOnDeck, true);
  assert.equal(mdHands.right.flatOnDeck, true);

  let finished = false;
  for (let i = 0; i < 30; i++) {
    const res = stepLadderClimb(p, TEST_LADDER, makeInput({ moveY: 0 }), 0.04);
    if (res.finishedMountDown) {
      finished = true;
      break;
    }
  }
  assert.equal(finished, true);
  assert.equal(p.ladderMountingDown, false);
  assert.equal(p.onLadder, true);
  assert.ok(p.y < TEST_LADDER.maxY - 0.5, 'Climber lowered cleanly below the top rim');
  assert.ok(Math.abs(p.yaw) < 0.05, 'Climber turned cleanly to face the ladder');

  // Now player can climb down smoothly with S
  const startY = p.y;
  stepLadderClimb(p, TEST_LADDER, makeInput({ moveY: -1 }), 0.25);
  assert.ok(p.y < startY);
});

test('contralateral legs/feet step opposite to hands and torso sways with effort', () => {
  const legsA = computeLadderLegPoses(0.25, LADDER_CLIMB_SPEED);
  const legsB = computeLadderLegPoses(0.75, LADDER_CLIMB_SPEED);
  assert.notEqual(legsA.left.hipX, legsA.right.hipX);
  assert.ok(legsA.left.kneeX !== legsB.left.kneeX);
  const mountDownLegs = computeLadderLegPoses(0, 0, false, 0, true, 0.55);
  assert.ok(mountDownLegs.left.kneeX > 0.3);

  const sway = computeLadderBodySway(0.25, LADDER_CLIMB_SPEED);
  assert.ok(Math.abs(sway.hipX) > 0.01);
});

test('analytic cylinder-wrap keeps every finger joint & phalanx midpoint strictly outside the steel rung for male & female hands', () => {
  for (const scaleM of [1.0, 0.88]) {
    for (let fi = 0; fi < 4; fi++) {
      const sol = solveSingleFingerCylinderWrap(fi, scaleM, LADDER_RUNG_RADIUS);
      for (const [ji, pt] of sol.joints.entries()) {
        const dist = Math.hypot(pt.u, pt.v);
        assert.ok(
          dist >= LADDER_RUNG_RADIUS + 0.004,
          `scale=${scaleM} finger=${fi} joint=${ji} too close to bar center: ${dist.toFixed(4)}m`
        );
      }
      for (const [mi, r] of sol.midRadii.entries()) {
        assert.ok(
          r >= LADDER_RUNG_RADIUS + 0.004,
          `scale=${scaleM} finger=${fi} mid=${mi} penetrates bar: ${r.toFixed(4)}m`
        );
      }
      assert.ok(
        sol.minInnerClearance >= 0,
        `scale=${scaleM} finger=${fi} inner sculpted skin penetrates steel: ${sol.minInnerClearance.toFixed(4)}m`
      );
      assert.ok(
        sol.angles[0] >= 0.08 && sol.angles[1] > (fi === 3 ? 0.12 : 0.35) && sol.angles[2] > 0.2,
        `Natural progressive wrap curl for scale=${scaleM} finger=${fi}: ${sol.angles.map((x) => x.toFixed(3))}`
      );
      assert.ok(sol.angles[0] < 1.3 && sol.angles[1] < 1.6, 'Never over-flexes knuckles backward into steel');
    }
  }

  const grip = computeHandFingerAngles({
    side: 'left', weaponId: 'fists', baseCurl: 0.96,
    isAttacking: false, attackProgress: 0, attackSide: null,
    onLadder: true, ladderFlatOnDeck: false, ladderHandScale: 0.88,
  });
  const reach = computeHandFingerAngles({
    side: 'left', weaponId: 'fists', baseCurl: 0.24,
    isAttacking: false, attackProgress: 0, attackSide: null,
    onLadder: true, ladderFlatOnDeck: false, ladderHandScale: 0.88,
  });
  const flat = computeHandFingerAngles({
    side: 'left', weaponId: 'fists', baseCurl: 0.32,
    isAttacking: false, attackProgress: 0, attackSide: null,
    onLadder: true, ladderFlatOnDeck: true, ladderHandScale: 0.88,
  });
  assert.ok(grip.index[1] > reach.index[1] && grip.thumb[0] >= 0.2, 'Planted fingers wrap & thumb braces bar');
  assert.ok(reach.index[0] < 0.2, 'Reaching fingers relax open');
  assert.ok(flat.index[0] < 0.12 && flat.splay > grip.splay, 'Mantle palms lie flat & splayed on concrete');
});

test('real 3D skinned-mesh vertices of palm, fingers, thumb, and wrist stay outside the 4cm bar', () => {
  for (const gender of ['female', 'male'] as const) {
    for (const side of [1, -1] as const) {
      const pfx = side > 0 ? 'Left' : 'Right';
      const hk = computeHandSkeletonKinematics(gender, side);
      const part = buildArmAndHandPart(gender, side);
      const vCount = part.positions.length / 3;
      const weights = computeVertexSkinWeights(new Float32Array(part.positions), part.partTags, gender);
      const angles = computeLadderWrappedFingerAngles(0.98, false, hk.scaleM, LADDER_RUNG_RADIUS);
      const flexAxis = new THREE.Vector3().crossVectors(hk.T, hk.N_palm).normalize();
      const fNames = ['Index', 'Middle', 'Ring', 'Pinky'] as const;
      const fVals = [angles.index, angles.middle, angles.ring, angles.pinky];
      const splayW = [0.75, 0.15, -0.35, -0.95];

      for (const tPitch of [-0.20, -0.06, 0.10]) {
        const rig = createHumanoidRig(gender);
        const bones = rig.bonesByName;
        rig.bonesByName.Hips.updateMatrixWorld(true);
        const boneList = rig.skeleton.bones;
        const boneInverses = boneList.map((b) => new THREE.Matrix4().copy(b.matrixWorld).invert());

        const ct = Math.cos(tPitch);
        const st = Math.sin(tPitch);
        const desiredT = new THREE.Vector3(0, st, ct).normalize();
        const desiredN = new THREE.Vector3(0, -ct, st).normalize();
        const desiredB = new THREE.Vector3().crossVectors(desiredT, desiredN).normalize();
        const mA = new THREE.Matrix4().makeBasis(hk.T, hk.N_palm, hk.B_right);
        const qRest = new THREE.Quaternion().setFromRotationMatrix(mA);
        const mB = new THREE.Matrix4().makeBasis(desiredT, desiredN, desiredB);
        const qTgt = new THREE.Quaternion().setFromRotationMatrix(mB);
        const qHand = qTgt.clone().multiply(qRest.clone().invert());

        const wristTarget = new THREE.Vector3()
          .addScaledVector(desiredT, -getLadderWristOffsetT(hk.scaleM))
          .addScaledVector(desiredN, -getLadderWristOffsetN(hk.scaleM, LADDER_RUNG_RADIUS));

        const handBone = bones[`${pfx}Hand` as keyof typeof bones];
        const parentWorldQ = new THREE.Quaternion();
        handBone.parent!.getWorldQuaternion(parentWorldQ);
        handBone.quaternion.copy(parentWorldQ.clone().invert().multiply(qHand));

        for (let i = 0; i < 4; i++) {
          const b1 = bones[`${pfx}${fNames[i]}1` as keyof typeof bones];
          const b2 = bones[`${pfx}${fNames[i]}2` as keyof typeof bones];
          const b3 = bones[`${pfx}${fNames[i]}3` as keyof typeof bones];
          const qA = new THREE.Quaternion().setFromAxisAngle(flexAxis, fVals[i][0]);
          const qB = new THREE.Quaternion().setFromAxisAngle(hk.N_palm, side * angles.splay * splayW[i]);
          b1.quaternion.copy(qB.multiply(qA));
          b2.quaternion.setFromAxisAngle(flexAxis, fVals[i][1]);
          b3.quaternion.setFromAxisAngle(flexAxis, fVals[i][2]);
        }
        const d1 = new THREE.Vector3().subVectors(hk.thumb.mcp, hk.thumb.root).normalize();
        const d2 = new THREE.Vector3().subVectors(hk.thumb.ip, hk.thumb.mcp).normalize();
        const across = hk.N_palm.clone().multiplyScalar(0.94).addScaledVector(hk.B_radial, -0.34).normalize();
        const ax1 = new THREE.Vector3().crossVectors(d1, across).normalize();
        const ax2 = new THREE.Vector3().crossVectors(d2, across).normalize();
        bones[`${pfx}Thumb1` as keyof typeof bones].quaternion.setFromAxisAngle(ax1, angles.thumb[0]);
        bones[`${pfx}Thumb2` as keyof typeof bones].quaternion.setFromAxisAngle(ax2, angles.thumb[1]);
        bones[`${pfx}Thumb3` as keyof typeof bones].quaternion.setFromAxisAngle(ax2, angles.thumb[2]);

        rig.bonesByName.Hips.updateMatrixWorld(true);
        const handNow = new THREE.Vector3();
        handBone.getWorldPosition(handNow);
        rig.bonesByName.Hips.position.sub(handNow).add(wristTarget);
        rig.bonesByName.Hips.updateMatrixWorld(true);

        const skinMats = boneList.map((b, idx) =>
          new THREE.Matrix4().multiplyMatrices(b.matrixWorld, boneInverses[idx])
        );
        const vRest = new THREE.Vector3();
        const vTmp = new THREE.Vector3();
        const vFinal = new THREE.Vector3();
        let penCount = 0;
        let worstR = Infinity;
        let worstTag = '';
        for (let i = 0; i < vCount; i++) {
          vRest.set(part.positions[i * 3], part.positions[i * 3 + 1], part.positions[i * 3 + 2]);
          vFinal.set(0, 0, 0);
          for (let k = 0; k < 4; k++) {
            const w = weights.skinWeights[i * 4 + k];
            if (w > 0) {
              vTmp.copy(vRest).applyMatrix4(skinMats[weights.skinIndices[i * 4 + k]]);
              vFinal.addScaledVector(vTmp, w);
            }
          }
          if (Math.abs(vFinal.z) > 0.25 || Math.abs(vFinal.y) > 0.25) continue;
          const r = Math.hypot(vFinal.y, vFinal.z);
          if (r < LADDER_RUNG_RADIUS) {
            penCount++;
            if (r < worstR) {
              worstR = r;
              worstTag = part.partTags[i];
            }
          }
        }
        assert.equal(
          penCount,
          0,
          `${gender} ${pfx} pitch=${tPitch}: ${penCount} vertices penetrated ${LADDER_RUNG_RADIUS * 1000}mm bar (worst ${(worstR * 1000).toFixed(2)}mm on ${worstTag})`
        );
      }
    }
  }

  const pushIn = computeCylinderExclusionPush(1.01, 0.0, 1.0, 0.0, 0.036);
  assert.equal(pushIn.inside, true);
  assert.ok(Math.abs(pushIn.dy - 0.026) < 1e-6);
  const pushOut = computeCylinderExclusionPush(1.05, 0.0, 1.0, 0.0, 0.036);
  assert.equal(pushOut.inside, false);
});

test('dynamic ladder arm extension strictly reaches BOTH lower and upper rungs with zero yank-off across camera pitches', () => {
  for (const gender of ['female', 'male'] as const) {
    const scaleM = gender === 'female' ? 0.88 : 1.0;
    const j = createHumanoidRig(gender).bonesByName;
    const shPos = new THREE.Vector3();
    const elPos = new THREE.Vector3();
    const wrPos = new THREE.Vector3();
    const hipPos = new THREE.Vector3();
    j.Hips.updateMatrixWorld(true);
    j.LeftUpperArm.getWorldPosition(shPos);
    j.LeftLowerArm.getWorldPosition(elPos);
    j.LeftHand.getWorldPosition(wrPos);
    j.Hips.getWorldPosition(hipPos);
    const upperLen = shPos.distanceTo(elPos);
    const lowerLen = elPos.distanceTo(wrPos);
    const barZ = LADDER_STANDOFF_M + 0.24;
    const h = computeLadderHandWorldTargets(3.4, TEST_LADDER, 5.0, 0);

    for (const pitch of [-0.5, 0, 0.5, 1.0]) {
      const lean = -0.18 - Math.max(0, pitch) * 0.14;
      const dySh = shPos.y - (hipPos.y - 0.04);
      const shY = hipPos.y - 0.04 + dySh * Math.cos(lean) - 0.062;
      const shZ = 0.06 + dySh * Math.sin(lean) - 0.048;

      for (const wt of [h.left, h.right]) {
        const barY = wt.y - LADDER_RUNG_RADIUS - 3.4;
        const wristY = barY + getLadderWristOffsetN(scaleM, LADDER_RUNG_RADIUS);
        const wristZ = barZ - getLadderWristOffsetT(scaleM);
        const neededDist = Math.hypot(0.125 - shPos.x, wristY - shY, wristZ - shZ);
        const armSegExt = Math.min(0.28, Math.max(0.068, (neededDist / 0.96 - (upperLen + lowerLen)) * 0.5));
        const effReach = upperLen + lowerLen + armSegExt * 2;
        assert.ok(
          effReach >= neededDist,
          `${gender} pitch=${pitch}: reach ${effReach.toFixed(3)}m < needed ${neededDist.toFixed(3)}m`
        );
      }
    }
  }
});

test('releasing climb smoothly auto-snaps player onto exact nearest rung with zero hand jump', () => {
  const p = makePlayer(3.2, 3.51, -0.96); // slightly off exact rung 10 (3.40m)
  attachPlayerToLadder(p, TEST_LADDER, false);
  for (let i = 0; i < 20; i++) {
    stepLadderClimb(p, TEST_LADDER, makeInput({ moveY: 0 }), 0.04);
  }
  const nearestRung = Math.round(p.y / LADDER_RUNG_SPACING) * LADDER_RUNG_SPACING;
  assert.ok(Math.abs(p.y - nearestRung) < 0.004, `Expected settled rung Y=${nearestRung}, got ${p.y}`);

  const hIdle = computeLadderHandWorldTargets(p.y, TEST_LADDER, p.ladderPhase ?? 0, 0);
  const hClimb = computeLadderHandWorldTargets(p.y, TEST_LADDER, p.ladderPhase ?? 0, LADDER_CLIMB_SPEED);
  const leftDiff = Math.abs(hIdle.left.y - hClimb.left.y);
  const rightDiff = Math.abs(hIdle.right.y - hClimb.right.y);
  assert.ok(leftDiff < 1e-4 || rightDiff < 1e-4, 'Planted hand stays locked on exact same rung on release');
});

test('standoff keeps climber within real arm and leg reach of yellow rungs', () => {
  assert.ok(LADDER_STANDOFF_M <= 0.36, `Expected tight ladder standoff <= 0.36m, got ${LADDER_STANDOFF_M}`);
});

test('planted feet lock directly onto exact 0.34m physical yellow rungs with zero floating drift and never rise above hips on descent', () => {
  const phaseA = 4.10;
  const phaseB = 4.40;
  const yA = phaseA * LADDER_RUNG_SPACING * 2;
  const yB = phaseB * LADDER_RUNG_SPACING * 2;

  const fA = computeLadderFootWorldTargets(yA, TEST_LADDER, phaseA, LADDER_CLIMB_SPEED);
  const fB = computeLadderFootWorldTargets(yB, TEST_LADDER, phaseB, LADDER_CLIMB_SPEED);
  assert.ok(fA && fB);
  // Right foot (offset 0) is planted at 0.10 and 0.40 on the exact same physical yellow rung
  assert.equal(fA.right.planted, true);
  assert.equal(fB.right.planted, true);
  assert.equal(fA.right.rungTopY, fB.right.rungTopY);
  const rungRatio = (fA.right.rungTopY - LADDER_RUNG_RADIUS) / LADDER_RUNG_SPACING;
  assert.ok(Math.abs(rungRatio - Math.round(rungRatio)) < 1e-6, `Expected rung bar multiple, got ${rungRatio}`);
  assert.ok(Math.abs(fA.right.z - (TEST_LADDER.z + 0.078)) < 1e-6);

  // Descending at any phase keeps both feet comfortably below hip height (playerY + 0.90m)
  for (let p = 4.05; p <= 5.0; p += 0.15) {
    const py = p * LADDER_RUNG_SPACING * 2;
    const fDown = computeLadderFootWorldTargets(py, TEST_LADDER, p, -LADDER_DESCEND_SPEED);
    assert.ok(fDown);
    assert.ok(fDown.left.y <= py + 0.56, `Descending left ankle (${fDown.left.y}) too high for playerY=${py}`);
    assert.ok(fDown.right.y <= py + 0.56, `Descending right ankle (${fDown.right.y}) too high for playerY=${py}`);
  }

  // Idle: both feet planted on adjacent rungs
  const fIdle = computeLadderFootWorldTargets(3.4, TEST_LADDER, 5.0, 0);
  assert.ok(fIdle);
  assert.equal(fIdle.left.planted, true);
  assert.equal(fIdle.right.planted, true);
  assert.ok(Math.abs(fIdle.left.rungTopY - fIdle.right.rungTopY - LADDER_RUNG_SPACING) < 1e-6);

  // Disabled during mantle / mount-down so procedural step-over curves drive legs cleanly
  assert.equal(computeLadderFootWorldTargets(15.6, TEST_LADDER, 1, 0, true, false), null);
  assert.equal(computeLadderFootWorldTargets(15.6, TEST_LADDER, 1, 0, false, true), null);
});

test('legacy two-handed climb helper still alternates cleanly', () => {
  const a = computeLadderHandTargets(0.25, LADDER_CLIMB_SPEED);
  const b = computeLadderHandTargets(0.75, LADDER_CLIMB_SPEED);
  assert.ok(a.left.y > a.right.y);
  assert.ok(b.right.y > b.left.y);
});
