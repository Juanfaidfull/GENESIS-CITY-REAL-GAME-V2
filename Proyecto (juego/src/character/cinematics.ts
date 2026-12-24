import * as THREE from 'three';
import { getArmBasisAndStations } from './anatomy';
import type { BuiltCharacter, ModularCharacterMeshes } from './characterBuilder';
import { ActorVisualState, FacialExpressionId, HandPropId } from './types';

export interface ExpressionMorphWeights {
  expr_smile: number;
  expr_blink: number;
  expr_jaw_open: number;
  expr_brow_furrow: number;
  expr_brow_raise: number;
  expr_mouth_sad: number;
}

const CLOTHING_SLOTS: ReadonlyArray<keyof ModularCharacterMeshes> = [
  'shirt',
  'jacket',
  'vest',
  'pants',
  'skirt',
  'shoes',
  'gloves',
  'hat',
  'accessories',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function evaluateAutoBlink(timeSec: number): number {
  const period = 3.6;
  const cycle = ((timeSec % period) + period) % period;
  const blinkStart = 2.85;
  const blinkDur = 0.17;
  if (cycle >= blinkStart && cycle <= blinkStart + blinkDur) {
    const u = (cycle - blinkStart) / blinkDur;
    return Math.pow(Math.sin(u * Math.PI), 0.78);
  }
  return 0;
}

export function evaluateFacialExpressionWeights(
  exprId: FacialExpressionId,
  timeSec: number,
  intensity = 1.0,
  autoBlink = true,
): ExpressionMorphWeights {
  const k = clamp(intensity, 0, 1.2);
  const blink = autoBlink ? evaluateAutoBlink(timeSec) : 0;

  const out: ExpressionMorphWeights = {
    expr_smile: 0,
    expr_blink: blink,
    expr_jaw_open: 0,
    expr_brow_furrow: 0,
    expr_brow_raise: 0,
    expr_mouth_sad: 0,
  };

  switch (exprId) {
    case 'happy':
      out.expr_smile = clamp(0.92 * k, 0, 1);
      out.expr_brow_raise = clamp(0.20 * k, 0, 1);
      break;
    case 'angry':
      out.expr_brow_furrow = clamp(0.96 * k, 0, 1);
      out.expr_mouth_sad = clamp(0.36 * k, 0, 1);
      out.expr_jaw_open = clamp(0.12 * k, 0, 1);
      break;
    case 'surprised':
      out.expr_brow_raise = clamp(0.96 * k, 0, 1);
      out.expr_jaw_open = clamp(0.56 * k, 0, 1);
      break;
    case 'sad':
      out.expr_mouth_sad = clamp(0.90 * k, 0, 1);
      out.expr_brow_raise = clamp(0.22 * k, 0, 1);
      break;
    case 'talking': {
      const syll = Math.max(
        0,
        Math.sin(timeSec * 11.8) * 0.45 +
          Math.sin(timeSec * 18.4 + 0.7) * 0.30 +
          Math.sin(timeSec * 5.2 + 0.3) * 0.25,
      );
      const breathPause = Math.sin(timeSec * 1.85) > -0.78 ? 1 : 0.22;
      out.expr_jaw_open = clamp((0.26 + syll * 0.72) * breathPause * k, 0, 1);
      out.expr_smile = clamp(0.18 * k, 0, 1);
      out.expr_brow_raise = clamp(Math.max(0, Math.sin(timeSec * 2.9)) * 0.32 * k, 0, 1);
      break;
    }
    case 'pain':
      out.expr_brow_furrow = clamp(0.86 * k, 0, 1);
      out.expr_blink = clamp(Math.max(blink, 0.46 * k), 0, 1);
      out.expr_mouth_sad = clamp(0.68 * k, 0, 1);
      out.expr_jaw_open = clamp(0.32 * k, 0, 1);
      break;
    case 'fear':
      out.expr_brow_raise = clamp(0.94 * k, 0, 1);
      out.expr_mouth_sad = clamp(0.52 * k, 0, 1);
      out.expr_jaw_open = clamp(0.38 * k, 0, 1);
      out.expr_blink = Math.min(blink, 0.25);
      break;
    case 'smug':
      out.expr_smile = clamp(0.48 * k, 0, 1);
      out.expr_brow_furrow = clamp(0.24 * k, 0, 1);
      out.expr_brow_raise = clamp(0.14 * k, 0, 1);
      break;
    case 'crying':
      out.expr_mouth_sad = clamp(0.96 * k, 0, 1);
      out.expr_brow_raise = clamp(0.56 * k, 0, 1);
      out.expr_blink = clamp(Math.max(blink, 0.35 * k), 0, 1);
      out.expr_jaw_open = clamp(0.18 * k, 0, 1);
      break;
    case 'rage':
      out.expr_brow_furrow = clamp(1.0 * k, 0, 1);
      out.expr_mouth_sad = clamp(0.58 * k, 0, 1);
      out.expr_jaw_open = clamp(0.72 * k, 0, 1);
      break;
    case 'dead':
      out.expr_blink = 1.0;
      out.expr_jaw_open = 0;
      out.expr_mouth_sad = 0.14;
      break;
    case 'neutral':
    default:
      break;
  }

  return out;
}

export function applyDialogueLipSyncToWeights(
  exprId: FacialExpressionId,
  weights: ExpressionMorphWeights,
  mouthOpen: number,
): void {
  if (exprId === 'dead') {
    weights.expr_blink = 1.0;
    weights.expr_jaw_open = 0;
    return;
  }
  if (mouthOpen > 0.01) {
    weights.expr_jaw_open = clamp(Math.max(weights.expr_jaw_open, mouthOpen), 0, 1);
  }
}

export function applyFacialExpressionToCharacter(
  target: Pick<BuiltCharacter, 'skinnedMesh' | 'wireframeOverlay'> & {
    modularMeshes?: ModularCharacterMeshes;
  },
  weights: ExpressionMorphWeights,
  baseSmileOverride = 0,
): void {
  const smileVal = clamp(Math.max(weights.expr_smile, baseSmileOverride), 0, 1);

  const setWeights = (mesh: THREE.Mesh | THREE.SkinnedMesh | null | undefined) => {
    if (!mesh) return;
    const dict = mesh.morphTargetDictionary;
    const inf = mesh.morphTargetInfluences;
    if (!dict || !inf) return;

    if (dict.expr_smile !== undefined) inf[dict.expr_smile] = smileVal;
    if (dict.expr_blink !== undefined) inf[dict.expr_blink] = weights.expr_blink;
    if (dict.expr_jaw_open !== undefined) inf[dict.expr_jaw_open] = weights.expr_jaw_open;
    if (dict.expr_brow_furrow !== undefined) inf[dict.expr_brow_furrow] = weights.expr_brow_furrow;
    if (dict.expr_brow_raise !== undefined) inf[dict.expr_brow_raise] = weights.expr_brow_raise;
    if (dict.expr_mouth_sad !== undefined) inf[dict.expr_mouth_sad] = weights.expr_mouth_sad;
  };

  setWeights(target.skinnedMesh);
  setWeights(target.modularMeshes?.hair);
  setWeights(target.modularMeshes?.beard);
  setWeights(target.modularMeshes?.mustache);

  if (target.modularMeshes) {
    for (const slot of CLOTHING_SLOTS) {
      setWeights(target.modularMeshes[slot]);
    }
  }

  for (const child of target.wireframeOverlay.children) {
    if (child instanceof THREE.Mesh) {
      setWeights(child);
    }
  }
}

export function applyHeadEyeLookAt(
  skeleton: THREE.Skeleton,
  yawNorm: number,
  pitchNorm: number,
): void {
  const yN = clamp(yawNorm, -1, 1);
  const pN = clamp(pitchNorm, -1, 1);
  if (Math.abs(yN) < 1e-4 && Math.abs(pN) < 1e-4) return;

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const deltaQuat = new THREE.Quaternion();

  const distribute: ReadonlyArray<{
    boneName: 'Neck' | 'NeckUpper' | 'Head' | 'LeftEye' | 'RightEye';
    yawRad: number;
    pitchRad: number;
  }> = [
    { boneName: 'Neck', yawRad: yN * 0.09, pitchRad: -pN * 0.05 },
    { boneName: 'NeckUpper', yawRad: yN * 0.09, pitchRad: -pN * 0.05 },
    { boneName: 'Head', yawRad: yN * 0.28, pitchRad: -pN * 0.18 },
    { boneName: 'LeftEye', yawRad: yN * 0.15, pitchRad: -pN * 0.09 },
    { boneName: 'RightEye', yawRad: yN * 0.15, pitchRad: -pN * 0.09 },
  ];

  for (const d of distribute) {
    const bone = skeleton.bones.find((b) => b.name === d.boneName);
    if (!bone) continue;
    euler.set(d.pitchRad, d.yawRad, 0, 'YXZ');
    deltaQuat.setFromEuler(euler);
    bone.quaternion.multiply(deltaQuat);
  }

  skeleton.bones[0]?.updateMatrixWorld(true);
}

export function computeCameraLookAtNorm(
  built: BuiltCharacter,
  camera: THREE.Camera,
): { yawNorm: number; pitchNorm: number } {
  const headBone = built.skeleton.bones.find((b) => b.name === 'Head');
  const chestBone =
    built.skeleton.bones.find((b) => b.name === 'UpperChest') ??
    built.skeleton.bones.find((b) => b.name === 'Hips');
  if (!headBone || !chestBone) return { yawNorm: 0, pitchNorm: 0 };

  built.group.updateMatrixWorld(true);
  const headPos = new THREE.Vector3();
  headBone.getWorldPosition(headPos);

  const chestQuat = new THREE.Quaternion();
  chestBone.getWorldQuaternion(chestQuat);

  const toCam = camera.position.clone().sub(headPos);
  toCam.applyQuaternion(chestQuat.invert());

  const frontFactor = toCam.z >= -0.05 ? 1.0 : clamp(1 + (toCam.z + 0.05) * 0.9, 0.25, 1.0);
  const yawRad = Math.atan2(toCam.x, Math.max(0.18, toCam.z));
  const horiz = Math.hypot(toCam.x, toCam.z);
  const pitchRad = Math.atan2(toCam.y, Math.max(0.25, horiz));

  return {
    yawNorm: clamp((yawRad / 0.62) * frontFactor, -1, 1),
    pitchNorm: clamp((pitchRad / 0.38) * frontFactor, -1, 1),
  };
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

function findSocketByName(built: BuiltCharacter, socketName: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  built.group.traverse((obj) => {
    if (obj.name === socketName) found = obj;
  });
  return found;
}

export function getPropMuzzleWorldPosition(built: BuiltCharacter, out = new THREE.Vector3()): boolean {
  let muzzle: THREE.Object3D | null = null;
  built.group.traverse((obj) => {
    if (obj.name === 'MuzzlePoint') muzzle = obj;
  });
  if (!muzzle) return false;
  built.group.updateMatrixWorld(true);
  (muzzle as THREE.Object3D).getWorldPosition(out);
  return true;
}

export function handGripWeightForProp(propId: HandPropId): number {
  if (propId === 'none') return 0;
  if (propId === 'cigarette') return 0.18;
  if (propId === 'bottle') return 0.56;
  if (propId === 'phone') return 0.62;
  if (propId === 'briefcase') return 0.94;
  return 1.0;
}

export function handGripWeightForAnimation(animId: string, propId: HandPropId): number {
  if (propId !== 'none') return handGripWeightForProp(propId);
  if (
    animId === 'punch' ||
    animId === 'grab_enemy' ||
    animId === 'takedown_stealth' ||
    animId === 'hostage_hold' ||
    animId === 'hostage_hold_sync' ||
    animId === 'parkour_wall_climb' ||
    animId === 'drive_drift_steer' ||
    animId === 'knife_slash' ||
    animId === 'block_guard' ||
    animId === 'carry_crate' ||
    animId === 'climb_ladder' ||
    animId === 'drive_boat_stand' ||
    animId === 'use_binoculars' ||
    animId === 'flashlight_search' ||
    animId === 'work_repair_crouch' ||
    animId === 'handcuff_arrest'
  ) {
    return 1.0;
  }
  if (animId === 'hostage_victim_struggle' || animId === 'police_radio_talk' || animId === 'heal_ally') {
    return 0.85;
  }
  if (animId === 'beg_mercy') {
    return 0.45;
  }
  return 0;
}

export function applyHandGripToCharacter(
  target: Pick<BuiltCharacter, 'skinnedMesh' | 'wireframeOverlay'> & {
    modularMeshes?: ModularCharacterMeshes;
  },
  gripWeight: number,
): void {
  const w = clamp(gripWeight, 0, 1);
  const setGrip = (mesh: THREE.Mesh | THREE.SkinnedMesh | null | undefined) => {
    if (!mesh) return;
    const dict = mesh.morphTargetDictionary;
    const inf = mesh.morphTargetInfluences;
    if (!dict || !inf || dict.hand_grip_r === undefined) return;
    inf[dict.hand_grip_r] = w;
  };
  setGrip(target.skinnedMesh);
  setGrip(target.modularMeshes?.gloves);
  for (const child of target.wireframeOverlay.children) {
    if (child instanceof THREE.Mesh) setGrip(child);
  }
}

export function disposeCharacterHandProps(built: BuiltCharacter): void {
  for (const sName of ['Socket_Hand_R', 'Socket_Hand_L']) {
    const socket = findSocketByName(built, sName);
    if (!socket) continue;
    const propsToRemove = socket.children.filter(
      (c) => c.userData.isPreviewProp === true && c.userData.isVisualStateOverlay !== true,
    );
    for (const p of propsToRemove) {
      socket.remove(p);
      disposeObjectTree(p);
    }
  }
  applyHandGripToCharacter(built, 0);
}

function addMuzzleMarker(parent: THREE.Object3D, x: number, y: number, z: number): void {
  const m = new THREE.Object3D();
  m.name = 'MuzzlePoint';
  m.userData.isPreviewProp = true;
  m.position.set(x, y, z);
  parent.add(m);
}

export function syncCharacterHandProp(built: BuiltCharacter, propId: HandPropId): void {
  disposeCharacterHandProps(built);
  if (propId === 'none') return;

  applyHandGripToCharacter(built, handGripWeightForProp(propId));

  const socket = findSocketByName(built, 'Socket_Hand_R');
  if (!socket) return;

  const basis = getArmBasisAndStations(built.gender, -1);
  const basisMat = new THREE.Matrix4().makeBasis(basis.N_palm, basis.B_radial, basis.T);
  const gripQuat = new THREE.Quaternion().setFromRotationMatrix(basisMat);

  const socketOff = new THREE.Vector3(-0.025, -0.052, 0.014);
  const palmCenter = new THREE.Vector3()
    .addScaledVector(basis.T, 0.063 * basis.scaleM)
    .addScaledVector(basis.N_palm, 0.025 * basis.scaleM);

  const propGroup = new THREE.Group();
  propGroup.name = `PreviewProp_${propId}`;
  propGroup.userData.isPreviewProp = true;
  propGroup.position.copy(palmCenter).sub(socketOff);
  propGroup.quaternion.copy(gripQuat);

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    roughness: 0.42,
    metalness: 0.72,
  });
  const accentRubber = new THREE.MeshStandardMaterial({
    color: 0x353b47,
    roughness: 0.78,
    metalness: 0.15,
  });
  const steelAccent = new THREE.MeshStandardMaterial({
    color: 0x454d5c,
    roughness: 0.34,
    metalness: 0.80,
  });
  const walnutWood = new THREE.MeshStandardMaterial({
    color: 0x4f301b,
    roughness: 0.65,
    metalness: 0.08,
  });

  if (propId === 'flashlight') {
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xfff6dc,
      emissive: 0xffe49c,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.1,
    });
    const pivot = new THREE.Group();
    pivot.rotation.x = 0.44;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0126, 0.0118, 0.140, 14), darkMetal);
    body.position.y = 0.008;
    pivot.add(body);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0210, 0.0150, 0.040, 14), darkMetal);
    head.position.y = 0.090;
    pivot.add(head);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.006, 14), lensMat);
    lens.position.y = 0.111;
    pivot.add(lens);
    const gripRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0138, 0.0138, 0.068, 14), accentRubber);
    pivot.add(gripRing);
    propGroup.add(pivot);
  } else if (propId === 'tactical' || propId === 'pistol') {
    const isTactical = propId === 'tactical';
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.088, 0.028), accentRubber);
    grip.position.set(0, -0.008, 0.001);
    grip.rotation.x = 0.14;
    propGroup.add(grip);

    const slide = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.030, isTactical ? 0.176 : 0.155),
      isTactical ? darkMetal : steelAccent,
    );
    slide.position.set(0, 0.038, isTactical ? 0.048 : 0.040);
    propGroup.add(slide);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.014, 0.026), steelAccent);
    guard.position.set(0, 0.015, 0.024);
    propGroup.add(guard);

    if (isTactical) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.014, 0.105), steelAccent);
      rail.position.set(0, 0.018, 0.066);
      propGroup.add(rail);
      const sight = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.010, 0.024), steelAccent);
      sight.position.set(0, 0.058, 0.025);
      propGroup.add(sight);
    }
    addMuzzleMarker(propGroup, 0, 0.040, isTactical ? 0.140 : 0.122);
  } else if (propId === 'rifle') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.092, 0.028), accentRubber);
    grip.position.set(0, -0.010, -0.002);
    grip.rotation.x = 0.18;
    propGroup.add(grip);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.056, 0.220), darkMetal);
    receiver.position.set(0, 0.044, 0.065);
    propGroup.add(receiver);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.042, 0.235), accentRubber);
    handguard.position.set(0, 0.044, 0.275);
    propGroup.add(handguard);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0095, 0.21, 10), steelAccent);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.046, 0.455);
    propGroup.add(barrel);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.068, 0.195), accentRubber);
    stock.position.set(0, 0.034, -0.135);
    propGroup.add(stock);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.125, 0.045), steelAccent);
    mag.position.set(0, -0.028, 0.105);
    mag.rotation.x = -0.18;
    propGroup.add(mag);

    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.026, 0.092), darkMetal);
    optic.position.set(0, 0.086, 0.065);
    propGroup.add(optic);

    addMuzzleMarker(propGroup, 0, 0.046, 0.565);
  } else if (propId === 'shotgun') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.078, 0.036), walnutWood);
    grip.position.set(0, -0.002, -0.015);
    grip.rotation.x = 0.24;
    propGroup.add(grip);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.064, 0.21), walnutWood);
    stock.position.set(0, 0.022, -0.135);
    propGroup.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.052, 0.195), darkMetal);
    receiver.position.set(0, 0.042, 0.065);
    propGroup.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.012, 0.42, 10), steelAccent);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.052, 0.365);
    propGroup.add(barrel);

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.34, 10), darkMetal);
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, 0.030, 0.325);
    propGroup.add(tube);

    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.036, 0.135), walnutWood);
    pump.position.set(0, 0.028, 0.275);
    propGroup.add(pump);

    addMuzzleMarker(propGroup, 0, 0.052, 0.580);
  } else if (propId === 'knife') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.105, 10), accentRubber);
    propGroup.add(handle);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 0.036), steelAccent);
    guard.position.set(0, 0.054, 0);
    propGroup.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.135, 0.022), steelAccent);
    blade.position.set(0, 0.125, 0.004);
    propGroup.add(blade);
  } else if (propId === 'briefcase') {
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x1d1b1f,
      roughness: 0.48,
      metalness: 0.18,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9b24c,
      roughness: 0.3,
      metalness: 0.85,
    });
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.095), leatherMat);
    propGroup.add(handle);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.29, 0.40), leatherMat);
    body.position.set(0, -0.165, 0);
    propGroup.add(body);
    for (const zOff of [-0.11, 0.11]) {
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.100, 0.024, 0.024), brassMat);
      clasp.position.set(0, -0.024, zOff);
      propGroup.add(clasp);
    }
  } else if (propId === 'cigarette') {
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf4f2eb, roughness: 0.9 });
    const filterMat = new THREE.MeshStandardMaterial({ color: 0xc97b3e, roughness: 0.85 });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff4c1a,
      emissive: 0xff3b08,
      emissiveIntensity: 1.4,
    });
    // Seat cigarette cleanly between index and middle fingers so filter reaches lips when smoking
    const cigFingerPos = new THREE.Vector3()
      .addScaledVector(basis.T, 0.114 * basis.scaleM)
      .addScaledVector(basis.B_radial, 0.019 * basis.scaleM)
      .addScaledVector(basis.N_palm, 0.002 * basis.scaleM);
    propGroup.position.copy(cigFingerPos).sub(socketOff);

    const cig = new THREE.Group();
    cig.rotation.set(-1.604, -0.734, 0.712);
    const cigDir = new THREE.Vector3(0, 1, 0).applyEuler(cig.rotation);
    cig.position.copy(cigDir).multiplyScalar(0.022);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.058, 8), paperMat);
    stick.position.y = 0.022;
    cig.add(stick);
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.020, 8), filterMat);
    filter.position.y = -0.016;
    cig.add(filter);
    const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.0041, 0.0041, 0.005, 8), emberMat);
    ember.position.y = 0.052;
    cig.add(ember);
    propGroup.add(cig);
  } else if (propId === 'binoculars') {
    for (const s of [-0.028, 0.028]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.125, 12), darkMetal);
      tube.rotation.x = Math.PI * 0.5;
      tube.position.set(s, 0.025, 0.035);
      propGroup.add(tube);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.016, 0.032), accentRubber);
    bridge.position.set(0, 0.025, 0.030);
    propGroup.add(bridge);
  } else if (propId === 'bottle') {
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x336e3b,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.9,
    });
    const labelMat = new THREE.MeshStandardMaterial({ color: 0xe6d6b0, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.135, 14), glassMat);
    body.position.y = -0.035;
    propGroup.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.026, 0.072, 12), glassMat);
    neck.position.y = 0.068;
    propGroup.add(neck);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.065, 14), labelMat);
    label.position.y = -0.035;
    propGroup.add(label);
  } else if (propId === 'phone') {
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x162238,
      emissive: 0x4b89dc,
      emissiveIntensity: 0.52,
      roughness: 0.18,
      metalness: 0.15,
    });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.132, 0.064), darkMetal);
    chassis.position.set(0.002, 0.012, 0.008);
    chassis.rotation.y = 0.12;
    propGroup.add(chassis);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.118, 0.054), screenMat);
    screen.position.set(0.0055, 0.012, 0.008);
    screen.rotation.y = 0.12;
    propGroup.add(screen);
  }

  propGroup.traverse((obj) => {
    obj.userData.isPreviewProp = true;
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    }
  });

  socket.add(propGroup);

  // Add subtle left-hand grip strap/anchor inside Socket_Hand_L when wielding two-handed firearms
  if (propId === 'rifle' || propId === 'shotgun') {
    const leftSocket = findSocketByName(built, 'Socket_Hand_L');
    if (leftSocket) {
      const supportMarker = new THREE.Group();
      supportMarker.name = `SupportGrip_${propId}`;
      supportMarker.userData.isPreviewProp = true;
      const glovePad = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.028), accentRubber);
      glovePad.userData.isPreviewProp = true;
      supportMarker.add(glovePad);
      leftSocket.add(supportMarker);
    }
  }
}

export function disposeCharacterVisualState(built: BuiltCharacter): void {
  const toRemove: Array<{ parent: THREE.Object3D; child: THREE.Object3D }> = [];
  built.group.traverse((obj) => {
    if (obj.userData.isVisualStateOverlay === true && obj.parent) {
      toRemove.push({ parent: obj.parent, child: obj });
    }
  });
  for (const item of toRemove) {
    item.parent.remove(item.child);
    disposeObjectTree(item.child);
  }
}

/**
 * Fase 4: Attaches procedural bone-parented blood stains, bandages, and bruises
 * marked `isPreviewProp = true` so GLB export retains its 1-atlas / 1-material invariant.
 */
export function syncCharacterVisualState(
  built: BuiltCharacter,
  state?: ActorVisualState,
): void {
  disposeCharacterVisualState(built);
  if (!state) return;

  const bloodClothes = clamp(state.bloodClothes ?? 0, 0, 1);
  const bloodFace = clamp(state.bloodFace ?? 0, 0, 1);
  const bloodHands = clamp(state.bloodHands ?? 0, 0, 1);
  const hasBandages = Boolean(state.bandages);
  const hasBruises = Boolean(state.bruises);

  if (bloodClothes <= 0 && bloodFace <= 0 && bloodHands <= 0 && !hasBandages && !hasBruises) {
    return;
  }

  const bloodMat = new THREE.MeshStandardMaterial({
    color: 0x6f080d,
    roughness: 0.25,
    metalness: 0.08,
    transparent: true,
    opacity: 0.88,
  });

  const bruiseMat = new THREE.MeshStandardMaterial({
    color: 0x3b223d,
    roughness: 0.72,
    metalness: 0.0,
    transparent: true,
    opacity: 0.64,
  });

  const bandageMat = new THREE.MeshStandardMaterial({
    color: 0xeae5da,
    roughness: 0.85,
    metalness: 0.02,
  });

  const attachOverlay = (boneName: string, obj: THREE.Object3D) => {
    const bone = built.skeleton.bones.find((b) => b.name === boneName);
    if (!bone) return;
    obj.traverse((n) => {
      n.userData.isPreviewProp = true;
      n.userData.isVisualStateOverlay = true;
    });
    bone.add(obj);
  };

  if (bloodClothes > 0.05) {
    const g = new THREE.Group();
    const s = 0.65 + bloodClothes * 0.75;
    const chestStain = new THREE.Mesh(new THREE.SphereGeometry(0.055 * s, 10, 8), bloodMat);
    chestStain.scale.set(1.2, 1.4, 0.22);
    chestStain.position.set(0.04, 0.08, 0.112);
    g.add(chestStain);
    if (bloodClothes > 0.45) {
      const gutStain = new THREE.Mesh(new THREE.SphereGeometry(0.048 * s, 10, 8), bloodMat);
      gutStain.scale.set(1.3, 1.1, 0.22);
      gutStain.position.set(-0.045, -0.02, 0.112);
      g.add(gutStain);
    }
    attachOverlay('Chest', g);
  }

  if (bloodFace > 0.05 || hasBruises || hasBandages) {
    const g = new THREE.Group();
    if (bloodFace > 0.05) {
      const s = 0.7 + bloodFace * 0.65;
      const cheekBlood = new THREE.Mesh(new THREE.SphereGeometry(0.024 * s, 8, 6), bloodMat);
      cheekBlood.scale.set(1.0, 1.5, 0.24);
      cheekBlood.position.set(-0.042, 0.075, 0.108);
      g.add(cheekBlood);
      if (bloodFace > 0.5) {
        const browBlood = new THREE.Mesh(new THREE.SphereGeometry(0.020 * s, 8, 6), bloodMat);
        browBlood.scale.set(1.4, 0.7, 0.24);
        browBlood.position.set(0.032, 0.135, 0.110);
        g.add(browBlood);
      }
    }
    if (hasBruises) {
      const cheekBruise = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), bruiseMat);
      cheekBruise.scale.set(1.3, 0.9, 0.25);
      cheekBruise.position.set(0.048, 0.082, 0.105);
      g.add(cheekBruise);
    }
    if (hasBandages) {
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.015, 0.005), bandageMat);
      patch.position.set(0.036, 0.138, 0.114);
      patch.rotation.z = -0.18;
      g.add(patch);
    }
    attachOverlay('Head', g);
  }

  if (bloodHands > 0.05) {
    for (const hBone of ['LeftHand', 'RightHand'] as const) {
      const stain = new THREE.Mesh(
        new THREE.SphereGeometry(0.028 * (0.7 + bloodHands * 0.45), 8, 6),
        bloodMat,
      );
      stain.scale.set(0.95, 1.25, 0.55);
      stain.position.set(0, -0.04, 0.008);
      attachOverlay(hBone, stain);
    }
  }

  if (hasBandages) {
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.075, 12), bandageMat);
    wrap.position.set(0, -0.11, 0);
    attachOverlay('LeftLowerArm', wrap);

    const torsoWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.140, 0.085, 16), bandageMat);
    torsoWrap.scale.set(1.0, 1.0, 0.72);
    torsoWrap.position.set(0, 0.02, 0);
    attachOverlay('Spine', torsoWrap);
  }
}
