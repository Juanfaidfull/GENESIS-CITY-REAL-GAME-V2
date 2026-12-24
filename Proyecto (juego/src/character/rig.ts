import * as THREE from 'three';
import { Gender, HUMANOID_BONE_NAMES, HumanoidBoneName, MODULAR_SOCKET_SPECS } from './types';

export interface HumanoidRigResult {
  skeleton: THREE.Skeleton;
  rootBone: THREE.Bone;
  bonesByName: Record<HumanoidBoneName, THREE.Bone>;
  sockets: THREE.Object3D[];
}

export interface BoneSegment {
  boneIndex: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  radius: number;
}

export interface FingerJointWorldData {
  mcp: THREE.Vector3;
  pip: THREE.Vector3;
  dip: THREE.Vector3;
  tip: THREE.Vector3;
}

export interface HandSkeletonKinematics {
  scaleM: number;
  wr: THREE.Vector3;
  T: THREE.Vector3;
  N_palm: THREE.Vector3;
  B_right: THREE.Vector3;
  B_radial: THREE.Vector3;
  fingers: [
    FingerJointWorldData,
    FingerJointWorldData,
    FingerJointWorldData,
    FingerJointWorldData,
  ];
  thumb: {
    root: THREE.Vector3;
    mcp: THREE.Vector3;
    ip: THREE.Vector3;
    tip: THREE.Vector3;
    hingeAxis1: THREE.Vector3;
    hingeAxis2: THREE.Vector3;
  };
}

/**
 * Joint world positions in A-pose (meters, feet on y = 0, facing +Z).
 * Character's Left is +X, Character's Right is -X (standard Unity/glTF/Three.js).
 */
export function getJointPositions(gender: Gender) {
  const isF = gender === 'female';
  const s = isF ? 0.945 : 1.0;

  const hipY = isF ? 0.875 : 0.915;
  const hipX = isF ? 0.092 : 0.090;
  const shoulderX = isF ? 0.162 : 0.198;
  const shoulderY = isF ? 1.355 : 1.418;
  const shoulderZ = -0.008;

  // Natural relaxed A-pose (~35 deg outward) matching stylized semi-realistic reference
  const armAngle = (35 * Math.PI) / 180;
  const upperArmLen = isF ? 0.262 : 0.280;
  const lowerArmLen = isF ? 0.225 : 0.242;

  const elbowX = shoulderX + Math.sin(armAngle) * upperArmLen;
  const elbowY = shoulderY - Math.cos(armAngle) * upperArmLen;
  const elbowZ = shoulderZ + 0.004;

  const foreAngle = (33 * Math.PI) / 180;
  const wristX = elbowX + Math.sin(foreAngle) * lowerArmLen;
  const wristY = elbowY - Math.cos(foreAngle) * lowerArmLen;
  const wristZ = elbowZ + 0.022;

  const handEndX = wristX + Math.sin(foreAngle) * 0.145;
  const handEndY = wristY - Math.cos(foreAngle) * 0.145;
  const handEndZ = wristZ + 0.012;

  const kneeX = isF ? 0.084 : 0.090;
  const kneeY = isF ? 0.455 : 0.478;
  const kneeZ = 0.008;

  const ankleX = isF ? 0.082 : 0.090;
  const ankleY = isF ? 0.072 : 0.076;
  const ankleZ = -0.006;

  const toeX = ankleX * 1.02;
  const toeY = 0.018;
  const toeZ = 0.110;

  const spineY = hipY + 0.105 * s;
  const chestY = hipY + 0.265 * s;
  const spine1Y = (spineY + chestY) * 0.5;
  const upperChestY = hipY + 0.405 * s;
  const neckY = isF ? 1.440 : 1.512;
  const headY = isF ? 1.476 : 1.546;
  const neckUpperY = (neckY + headY) * 0.5;
  const headTopY = isF ? 1.678 : 1.762;

  return {
    hipY,
    hipX,
    spineY,
    spine1Y,
    chestY,
    upperChestY,
    neckY,
    neckUpperY,
    headY,
    headTopY,
    eyeY: isF ? 1.578 : 1.655,
    eyeX: isF ? 0.0325 : 0.0354,
    eyeZ: isF ? 0.0645 : 0.0695,
    shoulderX,
    shoulderY,
    shoulderZ,
    elbowX,
    elbowY,
    elbowZ,
    wristX,
    wristY,
    wristZ,
    handEndX,
    handEndY,
    handEndZ,
    kneeX,
    kneeY,
    kneeZ,
    ankleX,
    ankleY,
    ankleZ,
    toeX,
    toeY,
    toeZ,
  };
}

/**
 * Exact A-pose anatomical palm, finger phalanx, and thumb joint positions + flexion axes.
 * Shared by createHumanoidRig (76 bones), computeVertexSkinWeights, and finger kinematics.
 */
export function computeHandSkeletonKinematics(
  gender: Gender,
  side: 1 | -1,
): HandSkeletonKinematics {
  const isF = gender === 'female';
  const j = getJointPositions(gender);
  const el = new THREE.Vector3(side * j.elbowX, j.elbowY, j.elbowZ);
  const wr = new THREE.Vector3(side * j.wristX, j.wristY, j.wristZ);
  const T = new THREE.Vector3().subVectors(wr, el).normalize();
  const palmFaceTarget = new THREE.Vector3(-side * 0.88, -0.26, 0.39).normalize();
  const N_palm = palmFaceTarget.clone().addScaledVector(T, -palmFaceTarget.dot(T)).normalize();
  const B_right = new THREE.Vector3().crossVectors(T, N_palm).normalize();
  const B_radial = B_right.z >= 0 ? B_right.clone() : B_right.clone().negate();
  const scaleM = isF ? 0.88 : 1.0;

  const specs = [
    { bOff: 0.029 * scaleM, tOff: 0.002 * scaleM, len: 0.072 * scaleM, splay: 0.055, curl: 0.18 },
    { bOff: 0.010 * scaleM, tOff: 0.005 * scaleM, len: 0.080 * scaleM, splay: 0.005, curl: 0.24 },
    { bOff: -0.010 * scaleM, tOff: 0.001 * scaleM, len: 0.074 * scaleM, splay: -0.040, curl: 0.30 },
    { bOff: -0.028 * scaleM, tOff: -0.007 * scaleM, len: 0.058 * scaleM, splay: -0.095, curl: 0.37 },
  ];

  const fingers = specs.map((f) => {
    const fDir = T.clone().addScaledVector(B_radial, f.splay).normalize();
    const mcp = wr
      .clone()
      .addScaledVector(T, 0.082 * scaleM + f.tOff)
      .addScaledVector(B_radial, f.bOff)
      .addScaledVector(N_palm, -0.001 * scaleM);
    const pip = mcp.clone().addScaledVector(fDir, f.len * 0.45).addScaledVector(N_palm, f.len * f.curl * 0.24);
    const dip = pip.clone().addScaledVector(fDir, f.len * 0.32).addScaledVector(N_palm, f.len * f.curl * 0.44);
    const tip = dip.clone().addScaledVector(fDir, f.len * 0.23).addScaledVector(N_palm, f.len * f.curl * 0.44);
    return { mcp, pip, dip, tip };
  }) as HandSkeletonKinematics['fingers'];

  const thumbRoot = wr
    .clone()
    .addScaledVector(T, 0.018 * scaleM)
    .addScaledVector(B_radial, 0.023 * scaleM)
    .addScaledVector(N_palm, 0.006 * scaleM);
  const thumbDir1 = T.clone().multiplyScalar(0.74).addScaledVector(B_radial, 0.58).addScaledVector(N_palm, 0.33).normalize();
  const thumbDir2 = T.clone().multiplyScalar(0.88).addScaledVector(B_radial, 0.28).addScaledVector(N_palm, 0.38).normalize();
  const thumbMcp = thumbRoot.clone().addScaledVector(thumbDir1, 0.031 * scaleM);
  const thumbIp = thumbMcp.clone().addScaledVector(thumbDir1, 0.024 * scaleM).addScaledVector(thumbDir2, 0.007 * scaleM);
  const thumbTip = thumbIp.clone().addScaledVector(thumbDir2, 0.026 * scaleM);

  // Axis that swings thumb inward across palm (+N_palm and -B_radial)
  const thumbOpposeDir = N_palm.clone().multiplyScalar(0.78).addScaledVector(B_radial, -0.62).normalize();
  const hingeAxis1 = new THREE.Vector3().crossVectors(thumbDir1, thumbOpposeDir).normalize();
  const hingeAxis2 = new THREE.Vector3().crossVectors(thumbDir2, thumbOpposeDir).normalize();

  return {
    scaleM,
    wr,
    T,
    N_palm,
    B_right,
    B_radial,
    fingers,
    thumb: {
      root: thumbRoot,
      mcp: thumbMcp,
      ip: thumbIp,
      tip: thumbTip,
      hingeAxis1,
      hingeAxis2,
    },
  };
}

/**
 * Builds the full 76-bone Humanoid Skeleton in A-pose:
 * - Segmented spine (Hips -> Spine -> Spine1 -> Chest -> UpperChest) & 2-bone neck
 * - Clavicles, leaf twist bones on upper/lower arms and thighs/shins
 * - 30 real finger bones (3 phalanges x 5 fingers x 2 hands)
 * - Heel/toe roll, pectoral breathing, facial expression bones & weapon grip sockets
 */
export function createHumanoidRig(gender: Gender): HumanoidRigResult {
  const j = getJointPositions(gender);
  const isF = gender === 'female';
  const bonesByName = {} as Record<HumanoidBoneName, THREE.Bone>;

  const makeBone = (
    name: HumanoidBoneName,
    parent: THREE.Bone | null,
    worldPos: [number, number, number],
  ): THREE.Bone => {
    const bone = new THREE.Bone();
    bone.name = name;
    if (parent) {
      const parentWorld = new THREE.Vector3();
      parent.updateMatrixWorld(true);
      parent.getWorldPosition(parentWorld);
      bone.position.set(
        worldPos[0] - parentWorld.x,
        worldPos[1] - parentWorld.y,
        worldPos[2] - parentWorld.z,
      );
      parent.add(bone);
    } else {
      bone.position.set(worldPos[0], worldPos[1], worldPos[2]);
    }
    bone.updateMatrixWorld(true);
    bonesByName[name] = bone;
    return bone;
  };

  // Axial Spine, Neck & Head/Face (15)
  const hips = makeBone('Hips', null, [0, j.hipY, 0]);
  const spine = makeBone('Spine', hips, [0, j.spineY, -0.01]);
  const spine1 = makeBone('Spine1', spine, [0, j.spine1Y, -0.013]);
  const chest = makeBone('Chest', spine1, [0, j.chestY, -0.015]);
  const upperChest = makeBone('UpperChest', chest, [0, j.upperChestY, -0.01]);
  const neck = makeBone('Neck', upperChest, [0, j.neckY, -0.005]);
  const neckUpper = makeBone('NeckUpper', neck, [0, j.neckUpperY, 0.0]);
  const head = makeBone('Head', neckUpper, [0, j.headY, 0.005]);
  makeBone('Jaw', head, [0, j.headY + (isF ? 0.032 : 0.036), 0.025]);
  makeBone('LeftEye', head, [j.eyeX, j.eyeY, j.eyeZ]);
  makeBone('RightEye', head, [-j.eyeX, j.eyeY, j.eyeZ]);
  makeBone('LeftBrow', head, [j.eyeX * 1.02, j.eyeY + 0.022, j.eyeZ + 0.012]);
  makeBone('RightBrow', head, [-j.eyeX * 1.02, j.eyeY + 0.022, j.eyeZ + 0.012]);
  makeBone('LeftEyelid', head, [j.eyeX, j.eyeY + 0.008, j.eyeZ + 0.010]);
  makeBone('RightEyelid', head, [-j.eyeX, j.eyeY + 0.008, j.eyeZ + 0.010]);

  // Pectoral secondary & back holster socket (3)
  makeBone('LeftPec', upperChest, [isF ? 0.068 : 0.078, j.chestY + 0.055, 0.085]);
  makeBone('RightPec', upperChest, [-(isF ? 0.068 : 0.078), j.chestY + 0.055, 0.085]);
  makeBone('BackRigSocket', upperChest, [0, j.chestY + 0.04, -0.105]);

  // Left & Right Arms + Leaf Twist Bones + Grip Sockets + 30 Finger Bones
  const buildArm = (side: 1 | -1) => {
    const pfx = side > 0 ? 'Left' : 'Right';
    const sx = side * j.shoulderX;
    const ex = side * j.elbowX;
    const wx = side * j.wristX;

    const shoulder = makeBone(`${pfx}Shoulder` as HumanoidBoneName, upperChest, [
      sx * 0.45,
      j.shoulderY - 0.015,
      j.shoulderZ,
    ]);
    const upperArm = makeBone(`${pfx}UpperArm` as HumanoidBoneName, shoulder, [
      sx,
      j.shoulderY,
      j.shoulderZ,
    ]);
    // Leaf twist bone at 52% along upper arm (does not offset elbow!)
    makeBone(`${pfx}UpperArmTwist` as HumanoidBoneName, upperArm, [
      THREE.MathUtils.lerp(sx, ex, 0.52),
      THREE.MathUtils.lerp(j.shoulderY, j.elbowY, 0.52),
      THREE.MathUtils.lerp(j.shoulderZ, j.elbowZ, 0.52),
    ]);
    const lowerArm = makeBone(`${pfx}LowerArm` as HumanoidBoneName, upperArm, [
      ex,
      j.elbowY,
      j.elbowZ,
    ]);
    // Leaf twist bone at 58% along forearm (does not offset wrist!)
    makeBone(`${pfx}LowerArmTwist` as HumanoidBoneName, lowerArm, [
      THREE.MathUtils.lerp(ex, wx, 0.58),
      THREE.MathUtils.lerp(j.elbowY, j.wristY, 0.58),
      THREE.MathUtils.lerp(j.elbowZ, j.wristZ, 0.58),
    ]);
    const hand = makeBone(`${pfx}Hand` as HumanoidBoneName, lowerArm, [
      wx,
      j.wristY,
      j.wristZ,
    ]);

    const hk = computeHandSkeletonKinematics(gender, side);
    const palmCenter = hk.wr
      .clone()
      .addScaledVector(hk.T, 0.056 * hk.scaleM)
      .addScaledVector(hk.N_palm, 0.020 * hk.scaleM);
    makeBone(side > 0 ? 'WeaponGripL' : 'WeaponGripR', hand, [
      palmCenter.x,
      palmCenter.y,
      palmCenter.z,
    ]);

    // Thumb (3 phalanges)
    const t1 = makeBone(`${pfx}Thumb1` as HumanoidBoneName, hand, [
      hk.thumb.root.x,
      hk.thumb.root.y,
      hk.thumb.root.z,
    ]);
    const t2 = makeBone(`${pfx}Thumb2` as HumanoidBoneName, t1, [
      hk.thumb.mcp.x,
      hk.thumb.mcp.y,
      hk.thumb.mcp.z,
    ]);
    makeBone(`${pfx}Thumb3` as HumanoidBoneName, t2, [
      hk.thumb.ip.x,
      hk.thumb.ip.y,
      hk.thumb.ip.z,
    ]);

    // Index, Middle, Ring, Pinky (3 phalanges each)
    const fingerNames = ['Index', 'Middle', 'Ring', 'Pinky'] as const;
    fingerNames.forEach((fName, fi) => {
      const f = hk.fingers[fi];
      const b1 = makeBone(`${pfx}${fName}1` as HumanoidBoneName, hand, [f.mcp.x, f.mcp.y, f.mcp.z]);
      const b2 = makeBone(`${pfx}${fName}2` as HumanoidBoneName, b1, [f.pip.x, f.pip.y, f.pip.z]);
      makeBone(`${pfx}${fName}3` as HumanoidBoneName, b2, [f.dip.x, f.dip.y, f.dip.z]);
    });
  };

  buildArm(1);
  buildArm(-1);

  // Left & Right Legs + Leaf Twist Bones + Heel/Toes
  const buildLeg = (side: 1 | -1) => {
    const pfx = side > 0 ? 'Left' : 'Right';
    const hx = side * j.hipX;
    const kx = side * j.kneeX;
    const ax = side * j.ankleX;
    const tx = side * j.toeX;

    const upperLeg = makeBone(`${pfx}UpperLeg` as HumanoidBoneName, hips, [hx, j.hipY - 0.02, 0]);
    makeBone(`${pfx}UpperLegTwist` as HumanoidBoneName, upperLeg, [
      THREE.MathUtils.lerp(hx, kx, 0.52),
      THREE.MathUtils.lerp(j.hipY - 0.02, j.kneeY, 0.52),
      THREE.MathUtils.lerp(0, j.kneeZ, 0.52),
    ]);
    const lowerLeg = makeBone(`${pfx}LowerLeg` as HumanoidBoneName, upperLeg, [kx, j.kneeY, j.kneeZ]);
    makeBone(`${pfx}LowerLegTwist` as HumanoidBoneName, lowerLeg, [
      THREE.MathUtils.lerp(kx, ax, 0.55),
      THREE.MathUtils.lerp(j.kneeY, j.ankleY, 0.55),
      THREE.MathUtils.lerp(j.kneeZ, j.ankleZ, 0.55),
    ]);
    const foot = makeBone(`${pfx}Foot` as HumanoidBoneName, lowerLeg, [ax, j.ankleY, j.ankleZ]);
    makeBone(`${pfx}Heel` as HumanoidBoneName, foot, [ax, 0.014, j.ankleZ - 0.036]);
    makeBone(`${pfx}Toes` as HumanoidBoneName, foot, [tx, j.toeY, j.toeZ]);
  };

  buildLeg(1);
  buildLeg(-1);

  hips.updateMatrixWorld(true);
  const bones = HUMANOID_BONE_NAMES.map((name) => bonesByName[name]);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();

  const sockets: THREE.Object3D[] = MODULAR_SOCKET_SPECS.map((spec) => {
    const socket = new THREE.Group();
    socket.name = spec.name;
    socket.position.set(spec.offset[0], spec.offset[1], spec.offset[2]);
    socket.userData.modularSocket = true;
    bonesByName[spec.bone].add(socket);
    return socket;
  });

  return { skeleton, rootBone: hips, bonesByName, sockets };
}

function distToSegmentSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-8) {
    const dx = px - ax;
    const dy = py - ay;
    const dz = pz - az;
    return dx * dx + dy * dy + dz * dz;
  }
  let t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

export type MeshPartTag =
  | 'torso'
  | 'head'
  | 'eyeL'
  | 'eyeR'
  | 'armL'
  | 'armR'
  | 'fingerL_0'
  | 'fingerL_1'
  | 'fingerL_2'
  | 'fingerL_3'
  | 'fingerL_4'
  | 'fingerR_0'
  | 'fingerR_1'
  | 'fingerR_2'
  | 'fingerR_3'
  | 'fingerR_4'
  | 'legL'
  | 'legR'
  | 'skirt'
  | 'hair_head'
  | 'hair_flow'
  | 'beard_jaw';

/**
 * Computes smooth, normalized 4-influence skinning weights for every vertex
 * across the 76-bone rig with finger-isolated weights and twist-bone blending.
 */
export function computeVertexSkinWeights(
  positions: Float32Array,
  partTags: MeshPartTag[],
  gender: Gender,
): { skinIndices: Uint16Array; skinWeights: Float32Array } {
  const vCount = positions.length / 3;
  const skinIndices = new Uint16Array(vCount * 4);
  const skinWeights = new Float32Array(vCount * 4);
  const j = getJointPositions(gender);
  const isF = gender === 'female';

  const idx = (name: HumanoidBoneName) => HUMANOID_BONE_NAMES.indexOf(name);

  const torsoCaps: BoneSegment[] = [
    { boneIndex: idx('Hips'), ax: 0, ay: j.hipY - 0.06, az: 0, bx: 0, by: j.spineY, bz: 0, radius: 0.135 },
    { boneIndex: idx('Spine'), ax: 0, ay: j.spineY, az: -0.01, bx: 0, by: j.spine1Y, bz: -0.013, radius: 0.12 },
    { boneIndex: idx('Spine1'), ax: 0, ay: j.spine1Y, az: -0.013, bx: 0, by: j.chestY, bz: -0.015, radius: 0.12 },
    { boneIndex: idx('Chest'), ax: 0, ay: j.chestY, az: -0.015, bx: 0, by: j.upperChestY, bz: -0.01, radius: 0.13 },
    { boneIndex: idx('UpperChest'), ax: 0, ay: j.upperChestY, az: -0.01, bx: 0, by: j.neckY, bz: -0.005, radius: 0.115 },
    { boneIndex: idx('LeftPec'), ax: 0.045, ay: j.chestY + 0.055, az: 0.082, bx: isF ? 0.095 : 0.11, by: j.chestY + 0.06, bz: 0.075, radius: 0.075 },
    { boneIndex: idx('RightPec'), ax: -0.045, ay: j.chestY + 0.055, az: 0.082, bx: -(isF ? 0.095 : 0.11), by: j.chestY + 0.06, bz: 0.075, radius: 0.075 },
    { boneIndex: idx('Neck'), ax: 0, ay: j.neckY, az: -0.005, bx: 0, by: j.neckUpperY, bz: 0.0, radius: 0.055 },
  ];

  const headCaps: BoneSegment[] = [
    { boneIndex: idx('Neck'), ax: 0, ay: j.neckY, az: -0.005, bx: 0, by: j.neckUpperY, bz: 0.0, radius: 0.05 },
    { boneIndex: idx('NeckUpper'), ax: 0, ay: j.neckUpperY, az: 0.0, bx: 0, by: j.headY - 0.005, bz: 0.005, radius: 0.052 },
    { boneIndex: idx('Head'), ax: 0, ay: j.headY, az: 0.005, bx: 0, by: j.headTopY, bz: 0.0, radius: 0.125 },
  ];

  const hairFlowCaps: BoneSegment[] = [
    { boneIndex: idx('Head'), ax: 0, ay: j.headY + 0.02, az: 0.005, bx: 0, by: j.headTopY, bz: 0.0, radius: 0.14 },
    { boneIndex: idx('NeckUpper'), ax: 0, ay: j.neckUpperY, az: -0.015, bx: 0, by: j.headY, bz: -0.008, radius: 0.075 },
    { boneIndex: idx('Neck'), ax: 0, ay: j.neckY, az: -0.02, bx: 0, by: j.neckUpperY, bz: -0.015, radius: 0.075 },
    { boneIndex: idx('UpperChest'), ax: 0, ay: j.upperChestY - 0.06, az: -0.02, bx: 0, by: j.neckY, bz: -0.02, radius: 0.14 },
  ];

  const makeArmCaps = (side: 1 | -1): BoneSegment[] => {
    const pfx = side > 0 ? 'Left' : 'Right';
    const sx = side * j.shoulderX;
    const ex = side * j.elbowX;
    const wx = side * j.wristX;
    const hx = side * j.handEndX;
    const midUx = THREE.MathUtils.lerp(sx, ex, 0.52);
    const midUy = THREE.MathUtils.lerp(j.shoulderY, j.elbowY, 0.52);
    const midUz = THREE.MathUtils.lerp(j.shoulderZ, j.elbowZ, 0.52);
    const midLx = THREE.MathUtils.lerp(ex, wx, 0.55);
    const midLy = THREE.MathUtils.lerp(j.elbowY, j.wristY, 0.55);
    const midLz = THREE.MathUtils.lerp(j.elbowZ, j.wristZ, 0.55);

    return [
      {
        boneIndex: idx(`${pfx}Shoulder` as HumanoidBoneName),
        ax: sx * 0.45,
        ay: j.shoulderY - 0.015,
        az: j.shoulderZ,
        bx: sx,
        by: j.shoulderY,
        bz: j.shoulderZ,
        radius: 0.068,
      },
      {
        boneIndex: idx(`${pfx}UpperArm` as HumanoidBoneName),
        ax: sx,
        ay: j.shoulderY,
        az: j.shoulderZ,
        bx: midUx,
        by: midUy,
        bz: midUz,
        radius: 0.052,
      },
      {
        boneIndex: idx(`${pfx}UpperArmTwist` as HumanoidBoneName),
        ax: midUx,
        ay: midUy,
        az: midUz,
        bx: ex,
        by: j.elbowY,
        bz: j.elbowZ,
        radius: 0.050,
      },
      {
        boneIndex: idx(`${pfx}LowerArm` as HumanoidBoneName),
        ax: ex,
        ay: j.elbowY,
        az: j.elbowZ,
        bx: midLx,
        by: midLy,
        bz: midLz,
        radius: 0.044,
      },
      {
        boneIndex: idx(`${pfx}LowerArmTwist` as HumanoidBoneName),
        ax: midLx,
        ay: midLy,
        az: midLz,
        bx: wx,
        by: j.wristY,
        bz: j.wristZ,
        radius: 0.038,
      },
      {
        boneIndex: idx(`${pfx}Hand` as HumanoidBoneName),
        ax: wx,
        ay: j.wristY,
        az: j.wristZ,
        bx: THREE.MathUtils.lerp(wx, hx, 0.65),
        by: THREE.MathUtils.lerp(j.wristY, j.handEndY, 0.65),
        bz: THREE.MathUtils.lerp(j.wristZ, j.handEndZ, 0.65),
        radius: 0.045,
      },
    ];
  };

  const makeFingerCapsMap = (side: 1 | -1): Record<0 | 1 | 2 | 3 | 4, BoneSegment[]> => {
    const pfx = side > 0 ? 'Left' : 'Right';
    const hk = computeHandSkeletonKinematics(gender, side);
    const handIdx = idx(`${pfx}Hand` as HumanoidBoneName);
    const palmAnchor = hk.wr.clone().addScaledVector(hk.T, 0.05 * hk.scaleM);
    const names = ['Index', 'Middle', 'Ring', 'Pinky'] as const;

    const map = {} as Record<0 | 1 | 2 | 3 | 4, BoneSegment[]>;
    for (let fi = 0; fi < 4; fi++) {
      const f = hk.fingers[fi];
      const fName = names[fi];
      map[fi as 0 | 1 | 2 | 3] = [
        {
          boneIndex: handIdx,
          ax: palmAnchor.x,
          ay: palmAnchor.y,
          az: palmAnchor.z,
          bx: f.mcp.x,
          by: f.mcp.y,
          bz: f.mcp.z,
          radius: 0.012,
        },
        {
          boneIndex: idx(`${pfx}${fName}1` as HumanoidBoneName),
          ax: f.mcp.x,
          ay: f.mcp.y,
          az: f.mcp.z,
          bx: f.pip.x,
          by: f.pip.y,
          bz: f.pip.z,
          radius: 0.011,
        },
        {
          boneIndex: idx(`${pfx}${fName}2` as HumanoidBoneName),
          ax: f.pip.x,
          ay: f.pip.y,
          az: f.pip.z,
          bx: f.dip.x,
          by: f.dip.y,
          bz: f.dip.z,
          radius: 0.010,
        },
        {
          boneIndex: idx(`${pfx}${fName}3` as HumanoidBoneName),
          ax: f.dip.x,
          ay: f.dip.y,
          az: f.dip.z,
          bx: f.tip.x,
          by: f.tip.y,
          bz: f.tip.z,
          radius: 0.009,
        },
      ];
    }

    map[4] = [
      {
        boneIndex: handIdx,
        ax: hk.wr.x,
        ay: hk.wr.y,
        az: hk.wr.z,
        bx: hk.thumb.root.x,
        by: hk.thumb.root.y,
        bz: hk.thumb.root.z,
        radius: 0.014,
      },
      {
        boneIndex: idx(`${pfx}Thumb1` as HumanoidBoneName),
        ax: hk.thumb.root.x,
        ay: hk.thumb.root.y,
        az: hk.thumb.root.z,
        bx: hk.thumb.mcp.x,
        by: hk.thumb.mcp.y,
        bz: hk.thumb.mcp.z,
        radius: 0.013,
      },
      {
        boneIndex: idx(`${pfx}Thumb2` as HumanoidBoneName),
        ax: hk.thumb.mcp.x,
        ay: hk.thumb.mcp.y,
        az: hk.thumb.mcp.z,
        bx: hk.thumb.ip.x,
        by: hk.thumb.ip.y,
        bz: hk.thumb.ip.z,
        radius: 0.012,
      },
      {
        boneIndex: idx(`${pfx}Thumb3` as HumanoidBoneName),
        ax: hk.thumb.ip.x,
        ay: hk.thumb.ip.y,
        az: hk.thumb.ip.z,
        bx: hk.thumb.tip.x,
        by: hk.thumb.tip.y,
        bz: hk.thumb.tip.z,
        radius: 0.011,
      },
    ];
    return map;
  };

  const makeLegCaps = (side: 1 | -1): BoneSegment[] => {
    const pfx = side > 0 ? 'Left' : 'Right';
    const hx = side * j.hipX;
    const kx = side * j.kneeX;
    const ax = side * j.ankleX;
    const tx = side * j.toeX;
    const midTx = THREE.MathUtils.lerp(hx, kx, 0.52);
    const midTy = THREE.MathUtils.lerp(j.hipY - 0.02, j.kneeY, 0.52);
    const midTz = THREE.MathUtils.lerp(0, j.kneeZ, 0.52);
    const midSx = THREE.MathUtils.lerp(kx, ax, 0.55);
    const midSy = THREE.MathUtils.lerp(j.kneeY, j.ankleY, 0.55);
    const midSz = THREE.MathUtils.lerp(j.kneeZ, j.ankleZ, 0.55);

    return [
      {
        boneIndex: idx('Hips'),
        ax: 0,
        ay: j.hipY - 0.04,
        az: 0,
        bx: hx * 0.75,
        by: j.hipY - 0.02,
        bz: 0,
        radius: 0.1,
      },
      {
        boneIndex: idx(`${pfx}UpperLeg` as HumanoidBoneName),
        ax: hx,
        ay: j.hipY - 0.02,
        az: 0,
        bx: midTx,
        by: midTy,
        bz: midTz,
        radius: 0.075,
      },
      {
        boneIndex: idx(`${pfx}UpperLegTwist` as HumanoidBoneName),
        ax: midTx,
        ay: midTy,
        az: midTz,
        bx: kx,
        by: j.kneeY,
        bz: j.kneeZ,
        radius: 0.070,
      },
      {
        boneIndex: idx(`${pfx}LowerLeg` as HumanoidBoneName),
        ax: kx,
        ay: j.kneeY,
        az: j.kneeZ,
        bx: midSx,
        by: midSy,
        bz: midSz,
        radius: 0.056,
      },
      {
        boneIndex: idx(`${pfx}LowerLegTwist` as HumanoidBoneName),
        ax: midSx,
        ay: midSy,
        az: midSz,
        bx: ax,
        by: j.ankleY,
        bz: j.ankleZ,
        radius: 0.050,
      },
      {
        boneIndex: idx(`${pfx}Heel` as HumanoidBoneName),
        ax: ax,
        ay: 0.015,
        az: j.ankleZ - 0.048,
        bx: ax,
        by: 0.025,
        bz: j.ankleZ - 0.010,
        radius: 0.036,
      },
      {
        boneIndex: idx(`${pfx}Foot` as HumanoidBoneName),
        ax: ax,
        ay: j.ankleY,
        az: j.ankleZ,
        bx: tx,
        by: j.toeY,
        bz: j.toeZ * 0.65,
        radius: 0.048,
      },
      {
        boneIndex: idx(`${pfx}Toes` as HumanoidBoneName),
        ax: tx,
        ay: j.toeY,
        az: j.toeZ * 0.78,
        bx: tx,
        by: j.toeY,
        bz: j.toeZ * 1.48,
        radius: 0.04,
      },
    ];
  };

  const armLCaps = makeArmCaps(1);
  const armRCaps = makeArmCaps(-1);
  const fingerLCaps = makeFingerCapsMap(1);
  const fingerRCaps = makeFingerCapsMap(-1);
  const legLCaps = makeLegCaps(1);
  const legRCaps = makeLegCaps(-1);

  for (let i = 0; i < vCount; i++) {
    const px = positions[i * 3];
    const py = positions[i * 3 + 1];
    const pz = positions[i * 3 + 2];
    const tag = partTags[i];

    if (tag === 'eyeL' || tag === 'eyeR') {
      skinIndices[i * 4] = idx(tag === 'eyeL' ? 'LeftEye' : 'RightEye');
      skinWeights[i * 4] = 1.0;
      continue;
    }

    if (tag === 'hair_head' || tag === 'beard_jaw') {
      skinIndices[i * 4] = idx('Head');
      skinWeights[i * 4] = 1.0;
      continue;
    }

    if (tag === 'skirt') {
      const dropSpan = 0.10;
      const dropRaw = Math.max(0, Math.min(1, (j.hipY + 0.015 - py) / dropSpan));
      const drop = dropRaw * dropRaw * (3 - 2 * dropRaw);
      const legShare = drop * 0.98;
      const hipsShare = 1.0 - legShare;
      const sx = Math.max(0, Math.min(1, (px + 0.045) / 0.09));
      const leftFrac = sx * sx * (3 - 2 * sx);
      const rightFrac = 1.0 - leftFrac;

      skinIndices[i * 4] = idx('Hips');
      skinWeights[i * 4] = hipsShare;
      skinIndices[i * 4 + 1] = idx('LeftUpperLeg');
      skinWeights[i * 4 + 1] = legShare * leftFrac;
      skinIndices[i * 4 + 2] = idx('RightUpperLeg');
      skinWeights[i * 4 + 2] = legShare * rightFrac;
      skinIndices[i * 4 + 3] = idx('Spine');
      skinWeights[i * 4 + 3] = 0;
      continue;
    }

    let candidates: BoneSegment[];
    if (tag === 'torso') candidates = torsoCaps;
    else if (tag === 'head') candidates = headCaps;
    else if (tag === 'hair_flow') candidates = hairFlowCaps;
    else if (tag === 'armL') candidates = armLCaps;
    else if (tag === 'armR') candidates = armRCaps;
    else if (tag === 'fingerL_0') candidates = fingerLCaps[0];
    else if (tag === 'fingerL_1') candidates = fingerLCaps[1];
    else if (tag === 'fingerL_2') candidates = fingerLCaps[2];
    else if (tag === 'fingerL_3') candidates = fingerLCaps[3];
    else if (tag === 'fingerL_4') candidates = fingerLCaps[4];
    else if (tag === 'fingerR_0') candidates = fingerRCaps[0];
    else if (tag === 'fingerR_1') candidates = fingerRCaps[1];
    else if (tag === 'fingerR_2') candidates = fingerRCaps[2];
    else if (tag === 'fingerR_3') candidates = fingerRCaps[3];
    else if (tag === 'fingerR_4') candidates = fingerRCaps[4];
    else if (tag === 'legL') candidates = legLCaps;
    else candidates = legRCaps;

    const falloffPow = tag.startsWith('finger') ? 3.2 : 2.2;
    const scored = candidates
      .map((seg) => {
        const dSq = distToSegmentSq(px, py, pz, seg.ax, seg.ay, seg.az, seg.bx, seg.by, seg.bz);
        const normD = Math.sqrt(dSq) / seg.radius;
        const w = Math.exp(-normD * normD * falloffPow);
        return { boneIndex: seg.boneIndex, weight: w };
      })
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4);

    let sum = 0;
    for (const item of scored) sum += item.weight;
    if (sum < 1e-8) {
      skinIndices[i * 4] = candidates[0].boneIndex;
      skinWeights[i * 4] = 1.0;
    } else {
      for (let k = 0; k < scored.length; k++) {
        skinIndices[i * 4 + k] = scored[k].boneIndex;
        skinWeights[i * 4 + k] = scored[k].weight / sum;
      }
    }
  }

  return { skinIndices, skinWeights };
}
