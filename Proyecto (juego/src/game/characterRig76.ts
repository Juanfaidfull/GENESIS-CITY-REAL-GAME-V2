import * as THREE from 'three';
import {
  buildBaseCharacter,
  BuiltCharacter,
} from '../character/characterBuilder';
import {
  computeHandSkeletonKinematics,
  getJointPositions,
  HandSkeletonKinematics,
} from '../character/rig';
import {
  applyFacialExpressionToCharacter,
  applyHeadEyeLookAt,
  evaluateFacialExpressionWeights,
} from '../character/cinematics';
import {
  CharacterConfig,
  FacialExpressionId,
  HumanoidBoneName,
} from '../character/types';
import { computeHandFingerAngles, HandFingerAngles } from './handPose76';
import {
  computeCylinderExclusionPush,
  getLadderWristOffsetN,
  getLadderWristOffsetT,
  LADDER_GRIP_SKIN_PAD,
  LADDER_RUNG_RADIUS,
  PALM_MID_HALF_THICK_BASE,
} from './ladderGrip';
import {
  computeLadderBodySway,
  computeLadderLegPoses,
  LadderFootWorldTarget,
  LadderHandWorldTarget,
} from './ladder';
import type { FirstPersonHandState } from './models';
import type { WeaponAssetTemplate } from './assets';
import type { FirearmId, WeaponId } from './types';
import { cloneCharacterConfig, createDefaultHeroConfig } from './wardrobe';

/** Radianes del ciclo de marcha por metro de avance (un ciclo = dos pasos). Ver GAIT_CYCLE_M en engine.ts. */
export const GAIT_RAD_PER_M = 3.85;

export interface CharacterRig76UpdateParams {
  dt: number;
  timeSec: number;
  mode: 'first_person' | 'third_person_foot' | 'ragdoll' | 'hidden';
  camera: THREE.PerspectiveCamera;
  fpState: FirstPersonHandState;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  playerPitch: number;
  walkDist: number;
  speedRatio: number;
  isSprinting: boolean;
  grounded: boolean;
  airVelY: number;
  climbProgress: number;
  ladder?: {
    active: boolean;
    facingYaw?: number;
    phase: number;
    speed: number;
    mantling: boolean;
    mantleProgress: number;
    mountingDown?: boolean;
    mountDownProgress?: number;
    leftHandWorld?: LadderHandWorldTarget | null;
    rightHandWorld?: LadderHandWorldTarget | null;
    leftFootWorld?: LadderFootWorldTarget | null;
    rightFootWorld?: LadderFootWorldTarget | null;
  } | null;
  swimming?: {
    active: boolean;
    speedRatio: number;
    strokePhase: number;
    divingUp?: boolean;
  } | null;
  attackProgress: number;
  attackSide: number;
  reloadProgress: number;
  weapon: WeaponId;
  aiming: boolean;
  recoilKick: number;
  strafeInput: number;
  walkDir?: number;
  crouch?: number;
  /** 0..1: deslizándose (inclina hacia atrás y baja la cadera). */
  slide?: number;
  expression?: FacialExpressionId;
  deadPose?: {
    fallPitch: number;
    fallRoll: number;
    deadTimer?: number;
  };
  ragdoll?: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    bodyPitch: number;
    bodyRoll: number;
    impactPulse: number;
    speed: number;
    vy: number;
  };
}

export interface CharacterRig76Controller {
  root: THREE.Group;
  built: BuiltCharacter;
  getConfig: () => CharacterConfig;
  setConfig: (next: CharacterConfig) => void;
  setThirdPersonWeapons: (
    batProto: THREE.Group,
    crowbarProto: THREE.Group,
    firearms: Record<FirearmId, WeaponAssetTemplate>,
  ) => void;
  getMuzzleWorldPosition: (out?: THREE.Vector3) => THREE.Vector3 | null;
  update: (params: CharacterRig76UpdateParams) => void;
  dispose: () => void;
}

const DEFAULT_HERO_CONFIG: CharacterConfig = createDefaultHeroConfig();

// Scratch math objects to guarantee zero per-frame GC allocations
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vE = new THREE.Vector3();
const _vF = new THREE.Vector3();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qC = new THREE.Quaternion();
const _qD = new THREE.Quaternion();
const _qE = new THREE.Quaternion();
const _mA = new THREE.Matrix4();
const _mB = new THREE.Matrix4();
const _invRootQuat = new THREE.Quaternion();
const _invRootMat = new THREE.Matrix4();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const _xAxis = new THREE.Vector3(1, 0, 0);
/** Mano derecha en tercera persona al deslizarse con arma: abajo y hacia adelante (espacio del personaje). */
const _slideWristTgt = new THREE.Vector3(-0.12, 0.62, 0.42);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildHandAlignQuaternion(
  hk: HandSkeletonKinematics,
  charSide: 1 | -1,
): THREE.Quaternion {
  // Character hand rest basis (right-handed: B_right = cross(T, N_palm))
  _mA.makeBasis(hk.T, hk.N_palm, hk.B_right);
  _qA.setFromRotationMatrix(_mA);

  // Both hands have B_right = (-1, 0, 0) in wristPivot space:
  // Right (charSide=-1): B_right = +B_radial -> thumb at -X.
  // Left  (charSide=+1): B_right = -B_radial -> thumb at +X.
  void charSide;
  const targetB = _vA.set(-1, 0, 0);
  _vB.set(0, 0, -1); // T -> -Z
  _vC.set(0, -1, 0); // N_palm -> -Y
  _mB.makeBasis(_vB, _vC, targetB);
  _qB.setFromRotationMatrix(_mB);

  // qOffset maps character rest frame -> wristPivot frame: qOffset * qRest = qTarget
  return _qB.clone().multiply(_qA.clone().invert());
}

/**
 * Sets a bone's local orientation from a desired character-space rotation delta
 * around its rest identity frame, compensating for its parent's current rotation.
 */
function rotateBoneTowardLocalDir(
  bone: THREE.Bone,
  restDirChar: THREE.Vector3,
  targetDirChar: THREE.Vector3,
  parentWorldQuatChar: THREE.Quaternion,
  outWorldQuatChar: THREE.Quaternion,
): void {
  _vD.copy(targetDirChar).normalize();
  _qC.setFromUnitVectors(restDirChar, _vD); // char-space rotation taking restDir -> targetDir
  // local = parent^-1 * desiredChar
  _qD.copy(parentWorldQuatChar).invert().multiply(_qC);
  bone.quaternion.copy(_qD);
  outWorldQuatChar.copy(_qC);
}

/**
 * Analytical 2-bone limb IK solver operating in character-root space.
 * Drives UpperLimb -> LowerLimb cleanly toward `targetPosChar` with `poleDirChar` bend hint,
 * preserving natural limb lengths and keeping elbows/knees from ever flipping backward.
 */
function solveTwoBoneIKChar(
  upperBone: THREE.Bone,
  lowerBone: THREE.Bone,
  upperRestDir: THREE.Vector3,
  lowerRestDir: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
  parentWorldQuatChar: THREE.Quaternion,
  shoulderPosChar: THREE.Vector3,
  targetPosChar: THREE.Vector3,
  poleDirChar: THREE.Vector3,
  outLowerWorldQuatChar: THREE.Quaternion,
): void {
  const toTarget = _vE.subVectors(targetPosChar, shoulderPosChar);
  const maxReach = (upperLen + lowerLen) * 0.992;
  const minReach = Math.max(0.06, Math.abs(upperLen - lowerLen) + 0.04);
  const rawDist = toTarget.length();
  const dist = clamp(rawDist, minReach, maxReach);
  const dir = rawDist > 1e-5 ? toTarget.multiplyScalar(1 / rawDist) : _vE.set(0, -1, 0);

  // Law of cosines for upper-limb pitch away from target ray
  const cosAngle = clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist),
    -1,
    1,
  );
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  // Orthonormal bend direction perpendicular to `dir` leaning toward `poleDirChar`
  const poleProj = _vF.copy(poleDirChar).addScaledVector(dir, -poleDirChar.dot(dir));
  if (poleProj.lengthSq() < 1e-5) {
    poleProj.set(0, -1, 0).addScaledVector(dir, dir.y);
  }
  poleProj.normalize();

  // Elbow / knee position in character space
  const midX = shoulderPosChar.x + dir.x * (upperLen * cosAngle) + poleProj.x * (upperLen * sinAngle);
  const midY = shoulderPosChar.y + dir.y * (upperLen * cosAngle) + poleProj.y * (upperLen * sinAngle);
  const midZ = shoulderPosChar.z + dir.z * (upperLen * cosAngle) + poleProj.z * (upperLen * sinAngle);

  const upperDir = new THREE.Vector3(midX - shoulderPosChar.x, midY - shoulderPosChar.y, midZ - shoulderPosChar.z).normalize();
  const tgtX = shoulderPosChar.x + dir.x * dist;
  const tgtY = shoulderPosChar.y + dir.y * dist;
  const tgtZ = shoulderPosChar.z + dir.z * dist;
  const lowerDir = new THREE.Vector3(tgtX - midX, tgtY - midY, tgtZ - midZ).normalize();

  const upperWorldQuat = new THREE.Quaternion();
  rotateBoneTowardLocalDir(upperBone, upperRestDir, upperDir, parentWorldQuatChar, upperWorldQuat);

  // Compute lower limb rotation relative to rotated upperRestDir -> lowerDir
  const restLowerAfterUpper = _vC.copy(lowerRestDir).applyQuaternion(upperWorldQuat);
  _qC.setFromUnitVectors(restLowerAfterUpper, lowerDir).multiply(upperWorldQuat);
  lowerBone.quaternion.copy(_qD.copy(upperWorldQuat).invert().multiply(_qC));
  outLowerWorldQuatChar.copy(_qC);
}

/**
 * Helper to compute a bone's resting world direction toward its child bone.
 */
function getRestDir(parent: THREE.Bone, child: THREE.Bone): THREE.Vector3 {
  const dir = child.position.clone();
  if (dir.lengthSq() < 1e-8) return new THREE.Vector3(0, -1, 0);
  return dir.normalize();
}

export function createCharacterRig76(opts: {
  isMobile: boolean;
  anisotropy: number;
  atlasSize?: number;
  initialConfig?: CharacterConfig;
}): CharacterRig76Controller {
  const atlasSize = opts.atlasSize ?? (opts.isMobile ? 512 : 1024);
  let currentConfig: CharacterConfig = cloneCharacterConfig(
    opts.initialConfig ?? DEFAULT_HERO_CONFIG,
  );
  const root = new THREE.Group();
  root.name = 'HeroRig76Root';

  const setMeshFlags = (obj: THREE.Object3D | null) => {
    if (!obj) return;
    obj.frustumCulled = false;
    if (obj instanceof THREE.SkinnedMesh) {
      obj.castShadow = !opts.isMobile;
      obj.receiveShadow = true;
    }
  };

  const computeThumbAxes = (hk: HandSkeletonKinematics, underBar = false) => {
    const d1 = new THREE.Vector3().subVectors(hk.thumb.mcp, hk.thumb.root).normalize();
    const d2 = new THREE.Vector3().subVectors(hk.thumb.ip, hk.thumb.mcp).normalize();
    const acrossFingers = underBar
      ? hk.N_palm.clone().multiplyScalar(0.94).addScaledVector(hk.B_radial, -0.34).normalize()
      : hk.N_palm.clone().multiplyScalar(0.42).addScaledVector(hk.B_radial, -0.90).normalize();
    return {
      axis1: new THREE.Vector3().crossVectors(d1, acrossFingers).normalize(),
      axis2: new THREE.Vector3().crossVectors(d2, acrossFingers).normalize(),
    };
  };

  const buildRigParts = (cfg: CharacterConfig) => {
    const b = buildBaseCharacter(cfg, opts.anisotropy, atlasSize);
    b.material.envMapIntensity = 0.62;
    b.material.bumpScale = 0.0022;
    setMeshFlags(b.skinnedMesh);
    Object.values(b.modularMeshes).forEach((m) => setMeshFlags(m));
    const boneMap = {} as Record<HumanoidBoneName, THREE.Bone>;
    for (const bone of b.skeleton.bones) {
      boneMap[bone.name as HumanoidBoneName] = bone;
    }
    const joints = getJointPositions(cfg.gender);
    const lhk = computeHandSkeletonKinematics(cfg.gender, 1);
    const rhk = computeHandSkeletonKinematics(cfg.gender, -1);
    const fL = new THREE.Vector3().crossVectors(lhk.T, lhk.N_palm).normalize();
    const fR = new THREE.Vector3().crossVectors(rhk.T, rhk.N_palm).normalize();
    const taL = computeThumbAxes(lhk, false);
    const taR = computeThumbAxes(rhk, false);
    const taLadderL = computeThumbAxes(lhk, true);
    const taLadderR = computeThumbAxes(rhk, true);
    const hOffL = buildHandAlignQuaternion(lhk, 1);
    const hOffR = buildHandAlignQuaternion(rhk, -1);
    _mA.makeBasis(lhk.T, lhk.N_palm, lhk.B_right);
    const qRHLInv = new THREE.Quaternion().setFromRotationMatrix(_mA).invert();

    const qMG = hOffR.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(_zAxis, 1.04));
    const gOff = new THREE.Vector3(-0.033, 0.002, -0.012)
      .applyQuaternion(qMG)
      .sub(boneMap.WeaponGripR.position);

    const mY = new THREE.Vector3().addScaledVector(rhk.B_radial, 0.80).addScaledVector(rhk.T, 0.60).normalize();
    const mX = new THREE.Vector3().crossVectors(mY, rhk.T.clone().negate()).normalize();
    const mZ = new THREE.Vector3().crossVectors(mX, mY).normalize();
    _mA.makeBasis(mX, mY, mZ);
    const qMM = new THREE.Quaternion().setFromRotationMatrix(_mA);
    const mOff = new THREE.Vector3()
      .addScaledVector(rhk.B_radial, -0.004)
      .addScaledVector(rhk.N_palm, 0.010);

    const uaRL = getRestDir(boneMap.LeftUpperArm, boneMap.LeftLowerArm);
    const laRL = getRestDir(boneMap.LeftLowerArm, boneMap.LeftHand);
    const uaRR = getRestDir(boneMap.RightUpperArm, boneMap.RightLowerArm);
    const laRR = getRestDir(boneMap.RightLowerArm, boneMap.RightHand);
    const uaLL = boneMap.LeftLowerArm.position.length();
    const laLL = boneMap.LeftHand.position.length();
    const uaLR = boneMap.RightLowerArm.position.length();
    const laLR = boneMap.RightHand.position.length();
    const ulRL = getRestDir(boneMap.LeftUpperLeg, boneMap.LeftLowerLeg);
    const llRL = getRestDir(boneMap.LeftLowerLeg, boneMap.LeftFoot);
    const ulRR = getRestDir(boneMap.RightUpperLeg, boneMap.RightLowerLeg);
    const llRR = getRestDir(boneMap.RightLowerLeg, boneMap.RightFoot);
    const ulLL = boneMap.LeftLowerLeg.position.length();
    const llLL = boneMap.LeftFoot.position.length();
    const ulLR = boneMap.RightLowerLeg.position.length();
    const llLR = boneMap.RightFoot.position.length();
    const flare = Math.atan2(Math.abs(uaRL.x), Math.max(0.05, -uaRL.y));
    return {
      built: b,
      bones: boneMap,
      j: joints,
      hkL: lhk,
      hkR: rhk,
      flexAxisL: fL,
      flexAxisR: fR,
      thumbAxesL: taL,
      thumbAxesR: taR,
      thumbLadderAxesL: taLadderL,
      thumbLadderAxesR: taLadderR,
      handOffsetL: hOffL,
      handOffsetR: hOffR,
      qRestHandLInv: qRHLInv,
      qMountGun: qMG,
      qMountGunInv: qMG.clone().invert(),
      gunSeatOffset: gOff,
      qMountMelee: qMM,
      qMountMeleeInv: qMM.clone().invert(),
      meleeSeatOffset: mOff,
      upperArmRestL: uaRL,
      lowerArmRestL: laRL,
      upperArmRestR: uaRR,
      lowerArmRestR: laRR,
      upperArmLenL: uaLL,
      lowerArmLenL: laLL,
      upperArmLenR: uaLR,
      lowerArmLenR: laLR,
      upperLegRestL: ulRL,
      lowerLegRestL: llRL,
      upperLegRestR: ulRR,
      lowerLegRestR: llRR,
      upperLegLenL: ulLL,
      lowerLegLenL: llLL,
      upperLegLenR: ulLR,
      lowerLegLenR: llLR,
      naturalHangAdduct: Math.max(0.28, flare - 0.14),
    };
  };

  let parts = buildRigParts(currentConfig);
  let built = parts.built;
  let bones = parts.bones;
  let j = parts.j;
  let hkL = parts.hkL;
  let hkR = parts.hkR;
  let flexAxisL = parts.flexAxisL;
  let flexAxisR = parts.flexAxisR;
  let thumbAxesL = parts.thumbAxesL;
  let thumbAxesR = parts.thumbAxesR;
  let thumbLadderAxesL = parts.thumbLadderAxesL;
  let thumbLadderAxesR = parts.thumbLadderAxesR;
  let handOffsetL = parts.handOffsetL;
  let handOffsetR = parts.handOffsetR;
  let qRestHandLInv = parts.qRestHandLInv;
  let qMountGun = parts.qMountGun;
  let qMountGunInv = parts.qMountGunInv;
  let gunSeatOffset = parts.gunSeatOffset;
  let qMountMelee = parts.qMountMelee;
  let qMountMeleeInv = parts.qMountMeleeInv;
  let meleeSeatOffset = parts.meleeSeatOffset;
  let upperArmRestL = parts.upperArmRestL;
  let lowerArmRestL = parts.lowerArmRestL;
  let upperArmRestR = parts.upperArmRestR;
  let lowerArmRestR = parts.lowerArmRestR;
  let upperArmLenL = parts.upperArmLenL;
  let lowerArmLenL = parts.lowerArmLenL;
  let upperArmLenR = parts.upperArmLenR;
  let lowerArmLenR = parts.lowerArmLenR;
  let upperLegRestL = parts.upperLegRestL;
  let lowerLegRestL = parts.lowerLegRestL;
  let upperLegRestR = parts.upperLegRestR;
  let lowerLegRestR = parts.lowerLegRestR;
  let upperLegLenL = parts.upperLegLenL;
  let lowerLegLenL = parts.lowerLegLenL;
  let upperLegLenR = parts.upperLegLenR;
  let lowerLegLenR = parts.lowerLegLenR;
  let naturalHangAdduct = parts.naturalHangAdduct;
  root.add(built.group);

  // Third-person weapon grip holder (mounted on WeaponGripR bone)
  const tpWeaponHolder = new THREE.Group();
  tpWeaponHolder.name = 'TPWeaponHolder';
  bones.WeaponGripR.add(tpWeaponHolder);
  const tpWeaponMeshes: Partial<Record<WeaponId, THREE.Group>> = {};
  const tpForendSockets: Partial<Record<FirearmId, THREE.Object3D>> = {};
  const tpMuzzleSockets: Partial<Record<FirearmId, THREE.Object3D>> = {};
  let activeThirdPersonWeapon: WeaponId = 'fists';
  const TP_FOREND_BASE_POS: Record<FirearmId, [number, number, number]> = {
    pistol: [-0.018, -0.026, -0.016],
    revolver: [-0.014, -0.030, -0.010],
    smg: [-0.006, -0.034, -0.172],
    shotgun: [-0.008, -0.044, -0.258],
    rifle: [-0.004, -0.026, -0.246],
    sniper: [-0.008, -0.032, -0.238],
  };

  const setThirdPersonWeapons: CharacterRig76Controller['setThirdPersonWeapons'] = (
    batProto,
    crowbarProto,
    firearms,
  ) => {
    while (tpWeaponHolder.children.length > 0) {
      tpWeaponHolder.remove(tpWeaponHolder.children[0]);
    }
    Object.keys(tpForendSockets).forEach((k) => {
      delete tpForendSockets[k as FirearmId];
    });
    Object.keys(tpMuzzleSockets).forEach((k) => {
      delete tpMuzzleSockets[k as FirearmId];
    });

    const batWrap = new THREE.Group();
    batWrap.visible = false;
    batWrap.quaternion.copy(qMountMelee);
    batWrap.position.copy(meleeSeatOffset);
    const batClone = batProto.clone();
    batClone.visible = true;
    batClone.rotation.set(0, 0, 0);
    batClone.position.set(0, 0, 0);
    batWrap.add(batClone);
    tpWeaponHolder.add(batWrap);
    tpWeaponMeshes.bat = batWrap;

    const crowWrap = new THREE.Group();
    crowWrap.visible = false;
    crowWrap.quaternion.copy(qMountMelee);
    crowWrap.position.copy(meleeSeatOffset);
    const crowClone = crowbarProto.clone();
    crowClone.visible = true;
    crowClone.rotation.set(0, 0, 0);
    crowClone.position.set(0, 0, 0);
    crowWrap.add(crowClone);
    tpWeaponHolder.add(crowWrap);
    tpWeaponMeshes.crowbar = crowWrap;

    (Object.keys(firearms) as FirearmId[]).forEach((id) => {
      const gunWrap = new THREE.Group();
      gunWrap.visible = false;
      gunWrap.quaternion.copy(qMountGun);
      gunWrap.position.copy(gunSeatOffset);
      const clone = firearms[id].group.clone();
      clone.visible = true;
      clone.rotation.set(0, 0, 0);
      clone.position.set(0, 0, 0);
      const sock = new THREE.Object3D();
      sock.name = `TPForend_${id}`;
      const bp = TP_FOREND_BASE_POS[id];
      sock.position.set(bp[0], bp[1], bp[2]);
      clone.add(sock);
      tpForendSockets[id] = sock;

      const muz = new THREE.Object3D();
      muz.name = `TPMuzzle_${id}`;
      muz.position.copy(firearms[id].muzzleLocal);
      clone.add(muz);
      tpMuzzleSockets[id] = muz;

      gunWrap.add(clone);
      tpWeaponHolder.add(gunWrap);
      tpWeaponMeshes[id] = gunWrap;
    });
  };

  // Smooth spring/state tracking for organic 3P landing cushion and mode transitions
  let wasGrounded = true;
  let landDip = 0;
  let prevMode: CharacterRig76UpdateParams['mode'] = 'hidden';

  const applyFingerAngles = (
    side: 'left' | 'right',
    angles: HandFingerAngles,
    onLadderBar = false,
  ) => {
    const pfx = side === 'left' ? 'Left' : 'Right';
    const charSide = side === 'left' ? 1 : -1;
    const hk = side === 'left' ? hkL : hkR;
    const flexAxis = side === 'left' ? flexAxisL : flexAxisR;

    const fingerList: ReadonlyArray<{ name: 'Index' | 'Middle' | 'Ring' | 'Pinky'; idx: number; values: [number, number, number] }> = [
      { name: 'Index', idx: 0, values: angles.index },
      { name: 'Middle', idx: 1, values: angles.middle },
      { name: 'Ring', idx: 2, values: angles.ring },
      { name: 'Pinky', idx: 3, values: angles.pinky },
    ];

    // Splay spread distribution across the 4 fingers (Index spreads toward thumb, Pinky outward)
    const splayWeights = [0.75, 0.15, -0.35, -0.95];

    for (const f of fingerList) {
      const b1 = bones[`${pfx}${f.name}1` as HumanoidBoneName];
      const b2 = bones[`${pfx}${f.name}2` as HumanoidBoneName];
      const b3 = bones[`${pfx}${f.name}3` as HumanoidBoneName];

      // MCP: flexion around flexAxis + subtle splay around palm normal
      _qA.setFromAxisAngle(flexAxis, f.values[0]);
      const splayRad = charSide * angles.splay * splayWeights[f.idx];
      _qB.setFromAxisAngle(hk.N_palm, splayRad);
      b1.quaternion.copy(_qB.multiply(_qA));

      // PIP & DIP: clean uniaxial flexion curling fingertips snugly around target
      b2.quaternion.setFromAxisAngle(flexAxis, f.values[1]);
      b3.quaternion.setFromAxisAngle(flexAxis, f.values[2]);
    }

    // Thumb: oppose downward under the steel bar on ladders, or across palm knuckles on weapons/fists
    const thumbAxes = onLadderBar
      ? side === 'left'
        ? thumbLadderAxesL
        : thumbLadderAxesR
      : side === 'left'
      ? thumbAxesL
      : thumbAxesR;
    const t1 = bones[`${pfx}Thumb1` as HumanoidBoneName];
    const t2 = bones[`${pfx}Thumb2` as HumanoidBoneName];
    const t3 = bones[`${pfx}Thumb3` as HumanoidBoneName];
    t1.quaternion.setFromAxisAngle(thumbAxes.axis1, angles.thumb[0]);
    t2.quaternion.setFromAxisAngle(thumbAxes.axis2, angles.thumb[1]);
    t3.quaternion.setFromAxisAngle(thumbAxes.axis2, angles.thumb[2]);

    // Leave morph target hand_grip_r at 0 because all 30 real finger bones drive exact flexion
    const dict = built.skinnedMesh.morphTargetDictionary;
    const inf = built.skinnedMesh.morphTargetInfluences;
    if (dict && inf && dict.hand_grip_r !== undefined) {
      inf[dict.hand_grip_r] = 0;
    }
  };

  let baseLeftShoulderPos = bones.LeftShoulder.position.clone();
  let baseRightShoulderPos = bones.RightShoulder.position.clone();
  const baseArmBonePositions = {
    LeftUpperArmTwist: bones.LeftUpperArmTwist.position.clone(),
    LeftLowerArm: bones.LeftLowerArm.position.clone(),
    LeftLowerArmTwist: bones.LeftLowerArmTwist.position.clone(),
    LeftHand: bones.LeftHand.position.clone(),
    RightUpperArmTwist: bones.RightUpperArmTwist.position.clone(),
    RightLowerArm: bones.RightLowerArm.position.clone(),
    RightLowerArmTwist: bones.RightLowerArmTwist.position.clone(),
    RightHand: bones.RightHand.position.clone(),
  };

  const resetAllBonesToRest = () => {
    for (const b of built.skeleton.bones) {
      b.quaternion.identity();
      b.scale.setScalar(1);
    }
    bones.Hips.position.set(0, j.hipY, 0);
    bones.LeftShoulder.position.copy(baseLeftShoulderPos);
    bones.RightShoulder.position.copy(baseRightShoulderPos);
    bones.LeftUpperArmTwist.position.copy(baseArmBonePositions.LeftUpperArmTwist);
    bones.LeftLowerArm.position.copy(baseArmBonePositions.LeftLowerArm);
    bones.LeftLowerArmTwist.position.copy(baseArmBonePositions.LeftLowerArmTwist);
    bones.LeftHand.position.copy(baseArmBonePositions.LeftHand);
    bones.RightUpperArmTwist.position.copy(baseArmBonePositions.RightUpperArmTwist);
    bones.RightLowerArm.position.copy(baseArmBonePositions.RightLowerArm);
    bones.RightLowerArmTwist.position.copy(baseArmBonePositions.RightLowerArmTwist);
    bones.RightHand.position.copy(baseArmBonePositions.RightHand);
  };

  const setHeadVisible = (visible: boolean) => {
    const hair = built.modularMeshes.hair;
    const beard = built.modularMeshes.beard;
    const mustache = built.modularMeshes.mustache;
    const hat = built.modularMeshes.hat;
    if (hair) hair.visible = visible;
    if (beard) beard.visible = visible;
    if (mustache) mustache.visible = visible;
    if (hat) hat.visible = visible;
    bones.Neck.scale.setScalar(visible ? 1 : 0.0001);
    bones.Head.scale.setScalar(visible ? 1 : 0.0001);
  };

  const updateFirstPerson = (p: CharacterRig76UpdateParams) => {
    setHeadVisible(false);
    tpWeaponHolder.visible = false;
    p.camera.updateMatrixWorld(true);

    // Landing cushion impulse so legs absorb jumps smoothly
    if (p.grounded && !wasGrounded) {
      landDip = Math.min(0.16, Math.abs(p.airVelY) * 0.016 + 0.05);
    }
    wasGrounded = p.grounded;
    landDip *= Math.exp(-p.dt * 12);

    // Ground the full 76-bone body upright at the player's real feet facing playerYaw,
    // positioned ~18.8 cm behind the eye line so looking down clearly frames
    // jacket/shirt chest, waist, pants, knees & shoes while keeping the upper collar rim below the bottom edge.
    const isOnLadderNow = Boolean(p.ladder?.active);
    const isLadderEdgeTransition = Boolean(
      isOnLadderNow && (p.ladder?.mantling || p.ladder?.mountingDown)
    );
    const backDist = isOnLadderNow
      ? isLadderEdgeTransition
        ? 0.28
        : 0.24
      : 0.188;
    const bodyYaw =
      isOnLadderNow && p.ladder?.facingYaw !== undefined && !p.ladder.mountingDown
        ? p.ladder.facingYaw
        : p.playerYaw;
    root.position.set(
      p.playerX + Math.sin(bodyYaw) * backDist,
      p.playerY,
      p.playerZ + Math.cos(bodyYaw) * backDist,
    );
    root.rotation.set(0, bodyYaw + Math.PI, 0);
    root.updateMatrixWorld(true);

    resetAllBonesToRest();
    bones.Neck.scale.setScalar(0.0001);
    bones.Head.scale.setScalar(0.0001);
    // Deslizando: no se ve el torso ni el pecho; caderas, piernas y pies sí.
    const hideTorso = clamp(p.slide ?? 0, 0, 1) > 0.5;
    bones.Spine.scale.setScalar(hideTorso ? 0.0001 : 1);
    bones.UpperChest.scale.setScalar(hideTorso ? 0.0001 : 1);

    const move = clamp(p.speedRatio, 0, 1);
    const sprint = p.isSprinting ? move : 0;
    const slide = clamp(p.slide ?? 0, 0, 1);
    const phase = p.walkDist * GAIT_RAD_PER_M;
    const idleWave = p.timeSec * 1.85;
    const isOnLadder = Boolean(p.ladder?.active);
    const ladderMantling = Boolean(isOnLadder && p.ladder?.mantling);
    const ladderMantleP = p.ladder?.mantleProgress ?? 0;
    const ladderMountingDown = Boolean(isOnLadder && p.ladder?.mountingDown);
    const ladderMountDownP = p.ladder?.mountDownProgress ?? 0;
    const isClimbing = p.climbProgress >= 0 && p.climbProgress <= 1;
    const ladderSway = isOnLadder
      ? computeLadderBodySway(p.ladder!.phase, p.ladder!.speed, ladderMantling, ladderMantleP, ladderMountingDown, ladderMountDownP)
      : null;
    const ladderLegs = isOnLadder
      ? computeLadderLegPoses(p.ladder!.phase, p.ladder!.speed, ladderMantling, ladderMantleP, ladderMountingDown, ladderMountDownP)
      : null;

    const walkBob = Math.abs(Math.sin(phase)) * 0.028 * move + Math.pow(Math.sin(phase), 2) * 0.012 * sprint;
    const idleBob = Math.sin(idleWave) * 0.005 * (1 - move);
    const hipSwayX = ladderSway ? ladderSway.hipX : Math.sin(phase) * 0.015 * move;
    const hipRoll = ladderSway ? ladderSway.hipRoll : Math.sin(phase) * 0.028 * move;

    if (ladderSway) {
      if (ladderMantling || ladderMountingDown) {
        bones.Hips.position.set(hipSwayX, j.hipY + ladderSway.hipY, -0.02);
        _euler.set(ladderMantling ? 0.09 : 0.04, ladderSway.hipYaw, hipRoll);
        bones.Hips.quaternion.setFromEuler(_euler);

        _euler.set(ladderSway.chestPitch * 0.55, ladderSway.chestYaw * 0.5, ladderSway.chestRoll * 0.6);
        bones.Spine.quaternion.setFromEuler(_euler);
        _euler.set(ladderSway.chestPitch * 0.45, ladderSway.chestYaw * 0.5, ladderSway.chestRoll * 0.4);
        bones.UpperChest.quaternion.setFromEuler(_euler);
      } else {
        // Tuck hips snugly toward yellow rungs so boots stand right on the bars,
        // while keeping chest/shoulders safely BEHIND camera even when looking straight UP!
        bones.Hips.position.set(hipSwayX, j.hipY - 0.04 + ladderSway.hipY, 0.06);
        _euler.set(0.02, ladderSway.hipYaw, hipRoll);
        bones.Hips.quaternion.setFromEuler(_euler);

        const lookUpClear = clamp(p.playerPitch, 0, 1.2) * 0.14;
        const torsoBackLean = -0.18 - lookUpClear + (ladderSway.chestPitch - 0.08) * 0.30;
        _euler.set(torsoBackLean * 0.55, ladderSway.chestYaw * 0.5, ladderSway.chestRoll * 0.6);
        bones.Spine.quaternion.setFromEuler(_euler);
        _euler.set(torsoBackLean * 0.45, ladderSway.chestYaw * 0.5, ladderSway.chestRoll * 0.4);
        bones.UpperChest.quaternion.setFromEuler(_euler);
      }
    } else {
      bones.Hips.position.set(hipSwayX, j.hipY + idleBob + walkBob - landDip - slide * 0.5, 0);
      _euler.set(0, -Math.sin(phase) * 0.065 * move, hipRoll);
      bones.Hips.quaternion.setFromEuler(_euler);

      // Subtle upper-chest posture keeps shoulders broad and torso framed naturally in downward look
      const chestFwdPitch = 0.03;
      _euler.set(0.03 + 0.05 * move + 0.04 * sprint - slide * 0.5, 0, -hipRoll * 0.65);
      bones.Spine.quaternion.setFromEuler(_euler);
      _euler.set(chestFwdPitch + Math.sin(idleWave) * 0.01, 0, 0);
      bones.UpperChest.quaternion.setFromEuler(_euler);
    }

    // Animate real 1P legs (standing stance, walk/sprint strides, jump tuck, ladder rungs, climb vault)
    const swingL = Math.sin(phase);
    const swingR = -swingL;
    const apply1PLeg = (side: 1 | -1, swing: number) => {
      const pfx = side === 1 ? 'Left' : 'Right';
      const uLeg = bones[`${pfx}UpperLeg` as HumanoidBoneName];
      const lLeg = bones[`${pfx}LowerLeg` as HumanoidBoneName];
      const foot = bones[`${pfx}Foot` as HumanoidBoneName];
      const toes = bones[`${pfx}Toes` as HumanoidBoneName];
      let hipX = 0;
      let kneeX = 0;
      let ankleX = 0;
      let toeX = 0;
      if (ladderLegs) {
        const leg = side === 1 ? ladderLegs.left : ladderLegs.right;
        hipX = leg.hipX;
        kneeX = leg.kneeX;
        ankleX = leg.ankleX;
        toeX = leg.toeX;
      } else if (isClimbing) {
        const c = p.climbProgress;
        const lead = side === 1 ? smoothstep(0.1, 0.65, c) : smoothstep(0.25, 0.85, c);
        hipX = -1.05 * lead + 0.14 * (1 - lead);
        kneeX = 1.25 * lead + 0.22 * (1 - lead);
        ankleX = -0.22 * lead;
      } else if (p.swimming?.active) {
        // Gentle buoyant floating flutter-kick of thighs, knees, ankles & toes while in water
        const sp = p.swimming.strokePhase * 1.15;
        const spd = clamp(p.swimming.speedRatio, 0, 1);
        const kickAmp = 0.22 + spd * 0.24 + (p.swimming.divingUp ? 0.14 : 0);
        const phase = sp + (side === 1 ? 0 : Math.PI);
        const kWave = Math.sin(phase);
        const kLag = Math.sin(phase - 0.85);
        hipX = -0.18 + kWave * kickAmp * 0.72;
        kneeX = 0.28 + Math.max(0, -kLag) * (kickAmp * 1.15 + 0.12);
        ankleX = 0.26 + kLag * (0.22 + spd * 0.16);
        toeX = 0.14 + kLag * 0.14;
      } else if (!p.grounded) {
        const tuck = side === 1 ? 0.5 : -0.22;
        hipX = -0.38 - tuck * 0.4;
        kneeX = side === 1 ? 0.78 : 0.36;
        ankleX = -0.2;
      } else if (move > 0.03) {
        const stride = (0.48 + 0.28 * sprint) * move;
        hipX = -swing * stride;
        kneeX = Math.max(0.06, -swing * 0.18 + Math.pow(Math.max(0, -swing), 1.35) * (0.58 + 0.34 * sprint) * move);
        ankleX = swing * 0.16 * move - kneeX * 0.20;
        if (landDip > 0.01) {
          hipX -= landDip * 1.1;
          kneeX += landDip * 2.1;
          ankleX -= landDip * 0.9;
        }
      } else {
        hipX = side === 1 ? -0.05 : 0.04;
        kneeX = side === 1 ? 0.07 : 0.04;
        ankleX = -0.04;
        if (landDip > 0.01) {
          hipX -= landDip * 1.2;
          kneeX += landDip * 2.3;
          ankleX -= landDip * 1.0;
        }
      }
      if (slide > 0.01 && !ladderLegs && !isClimbing && !p.swimming?.active) {
        // Deslizarse: la pierna de adelante va estirada casi plana, el pie apoyado; la de atrás doblada bajo el cuerpo.
        const tx = -1.42; // las dos piernas van hacia adelante
        const tk = side === 1 ? 0.06 : 0.2;
        const ta = 0.55;
        hipX += (tx - hipX) * slide;
        kneeX += (tk - kneeX) * slide;
        ankleX += (ta - ankleX) * slide;
        toeX *= 1 - slide;
      }
      if (slide > 0.01) {
        // Las dos piernas juntas, separadas un poco de lado para que se vean ambos pies.
        _euler.set(hipX, 0, side * 0.14 * slide); // cada pierna se separa hacia su lado (sin cruzarse)
        uLeg.quaternion.setFromEuler(_euler);
      } else {
        uLeg.quaternion.setFromAxisAngle(_xAxis, hipX);
      }
      lLeg.quaternion.setFromAxisAngle(_xAxis, kneeX);
      foot.quaternion.setFromAxisAngle(_xAxis, ankleX);
      if (toes) {
        toes.quaternion.setFromAxisAngle(_xAxis, toeX);
      }
    };
    apply1PLeg(1, swingL);
    apply1PLeg(-1, swingR);
    root.updateMatrixWorld(true);

    // Dedicated non-aliased inverse transforms (never overwritten by applyFingerAngles scratch vars)
    _invRootQuat.copy(root.quaternion).invert();
    _invRootMat.copy(root.matrixWorld).invert();

    // Real 2-bone leg IK onto the exact yellow steel ladder rungs so boots NEVER float in mid-air!
    if (
      isOnLadder &&
      !ladderMantling &&
      !ladderMountingDown &&
      p.ladder?.leftFootWorld &&
      p.ladder?.rightFootWorld
    ) {
      const hipsQuatWorld = new THREE.Quaternion();
      bones.Hips.getWorldQuaternion(hipsQuatWorld);
      const hipsQuatChar = _invRootQuat.clone().multiply(hipsQuatWorld);

      const solve1PLadderLeg = (side: 1 | -1, tgt: LadderFootWorldTarget) => {
        const isLeft = side === 1;
        const uLeg = isLeft ? bones.LeftUpperLeg : bones.RightUpperLeg;
        const lLeg = isLeft ? bones.LeftLowerLeg : bones.RightLowerLeg;
        const foot = isLeft ? bones.LeftFoot : bones.RightFoot;
        const toes = isLeft ? bones.LeftToes : bones.RightToes;
        const uRest = isLeft ? upperLegRestL : upperLegRestR;
        const lRest = isLeft ? lowerLegRestL : lowerLegRestR;
        const uLen = isLeft ? upperLegLenL : upperLegLenR;
        const lLen = isLeft ? lowerLegLenL : lowerLegLenR;

        const hipPosWorld = new THREE.Vector3();
        uLeg.getWorldPosition(hipPosWorld);
        const hipPosChar = hipPosWorld.applyMatrix4(_invRootMat);
        const anklePosChar = new THREE.Vector3(tgt.x, tgt.y, tgt.z).applyMatrix4(_invRootMat);
        // Never allow an ankle target to fold above mid-thigh toward the camera!
        anklePosChar.y = Math.min(anklePosChar.y, hipPosChar.y - 0.36);
        const kneePoleChar = new THREE.Vector3(side * 0.15, 0.18, 0.95).normalize();
        const lowerLegWorldQuatChar = new THREE.Quaternion();

        solveTwoBoneIKChar(
          uLeg,
          lLeg,
          uRest,
          lRest,
          uLen,
          lLen,
          hipsQuatChar,
          hipPosChar,
          anklePosChar,
          kneePoleChar,
          lowerLegWorldQuatChar,
        );

        // Keep shoe sole level on top of the yellow steel bar regardless of knee flexion
        const desiredFootChar = new THREE.Quaternion().setFromAxisAngle(_xAxis, tgt.footPitch);
        foot.quaternion.copy(lowerLegWorldQuatChar.clone().invert().multiply(desiredFootChar));
        if (toes) {
          toes.quaternion.setFromAxisAngle(_xAxis, tgt.toePitch);
        }
      };

      solve1PLadderLeg(1, p.ladder.leftFootWorld);
      solve1PLadderLeg(-1, p.ladder.rightFootWorld);
      root.updateMatrixWorld(true);
    }

    // Update target sockets world matrices from FirstPersonRig
    p.fpState.leftWrist.updateWorldMatrix(true, false);
    p.fpState.rightWrist.updateWorldMatrix(true, false);

    // Solve both arms to hit V23's exact wrist positions & ergonomic weapon grip orientations
    const solve1PArm = (
      side: 'left' | 'right',
      wristObj: THREE.Object3D,
      baseCurl: number,
    ) => {
      const isLeft = side === 'left';
      const charSide: 1 | -1 = isLeft ? 1 : -1;
      const shoulderBone = isLeft ? bones.LeftShoulder : bones.RightShoulder;
      const upperBone = isLeft ? bones.LeftUpperArm : bones.RightUpperArm;
      const upperTwist = isLeft ? bones.LeftUpperArmTwist : bones.RightUpperArmTwist;
      const lowerBone = isLeft ? bones.LeftLowerArm : bones.RightLowerArm;
      const lowerTwist = isLeft ? bones.LeftLowerArmTwist : bones.RightLowerArmTwist;
      const handBone = isLeft ? bones.LeftHand : bones.RightHand;
      const upperRestDir = isLeft ? upperArmRestL : upperArmRestR;
      const lowerRestDir = isLeft ? lowerArmRestL : lowerArmRestR;
      const upperLen = isLeft ? upperArmLenL : upperArmLenR;
      const lowerLen = isLeft ? lowerArmLenL : lowerArmLenR;
      const handOffset = isLeft ? handOffsetL : handOffsetR;

      // Convert wrist target position into character-root local space
      const handOnLadder = Boolean(p.fpState.onLadder || p.ladder?.active);
      const directHandWorld = handOnLadder
        ? isLeft
          ? p.ladder?.leftHandWorld ?? null
          : p.ladder?.rightHandWorld ?? null
        : null;
      const effectiveCurl = directHandWorld ? directHandWorld.curl : baseCurl;
      const tgtWorldPos = new THREE.Vector3();
      const tgtWorldQuat = new THREE.Quaternion();
      if (directHandWorld) {
        // Bypass fpRig wrist spring lag & camera-pitch clamp so palms stay welded to exact yellow bars!
        tgtWorldPos.set(directHandWorld.x, directHandWorld.y, directHandWorld.z);
        tgtWorldQuat.identity();
      } else {
        wristObj.getWorldPosition(tgtWorldPos);
        wristObj.getWorldQuaternion(tgtWorldQuat);
      }

      // Rotate right palm cleanly inward (-X, thumb +Y up) whenever holding a weapon (NEVER on ladder!)
      const wp = p.fpState.weapon;
      let gripRollZ = 0;
      if (!handOnLadder && !isLeft && wp !== 'fists') {
        if (wp === 'bat' || wp === 'crowbar') {
          gripRollZ = -1.16;
          _vB.set(0.026, 0.011, 0.012).applyQuaternion(tgtWorldQuat);
          tgtWorldPos.add(_vB);
        } else if (wp === 'pistol' || wp === 'rifle' || wp === 'sniper' || wp === 'shotgun' || wp === 'smg' || wp === 'revolver') {
          // Precision seat for all upgraded firearms: seat palm behind grip backstrap & outside right flank
          gripRollZ = -1.04;
          _vB.set(0.033, -0.002, 0.012).applyQuaternion(tgtWorldQuat);
          tgtWorldPos.add(_vB);
        } else {
          gripRollZ = -1.10;
          _vB.set(0.025, 0.020, 0.006).applyQuaternion(tgtWorldQuat);
          tgtWorldPos.add(_vB);
        }
      } else if (!handOnLadder && isLeft && !p.fpState.isClimbing && !p.fpState.isReloading && (wp === 'pistol' || wp === 'smg' || wp === 'shotgun' || wp === 'rifle' || wp === 'sniper')) {
        // Seat left support palm cleanly under handguard / Weaver grip / ribbed pump without piercing into barrel/receiver
        if (wp === 'pistol') {
          _vB.set(-0.014, -0.016, 0.004).applyQuaternion(tgtWorldQuat);
        } else if (wp === 'shotgun') {
          _vB.set(-0.004, -0.040, 0.010).applyQuaternion(tgtWorldQuat);
        } else if (wp === 'smg') {
          _vB.set(-0.003, -0.030, 0.008).applyQuaternion(tgtWorldQuat);
        } else if (wp === 'sniper') {
          _vB.set(-0.002, -0.032, 0.008).applyQuaternion(tgtWorldQuat);
        } else if (wp === 'rifle') {
          _vB.set(0.002, -0.032, 0.008).applyQuaternion(tgtWorldQuat);
        } else {
          _vB.set(0.005, -0.010, 0.011).applyQuaternion(tgtWorldQuat);
        }
        tgtWorldPos.add(_vB);
      }

      const flatOnDeck =
        handOnLadder &&
        Boolean(
          directHandWorld
            ? directHandWorld.flatOnDeck
            : isLeft
            ? p.fpState.ladderLeftFlat
            : p.fpState.ladderRightFlat
        );

      // On ladder rung climbing (not edge mantle/mount-down), tuck shoulders behind camera
      // so ONLY clean forearms & hands appear on screen without tearing cuffs!
      const extendOnLadder = handOnLadder && !flatOnDeck && !ladderMantling && !ladderMountingDown;
      if (extendOnLadder) {
        shoulderBone.position.x += charSide * 0.036;
        shoulderBone.position.y -= 0.062;
        shoulderBone.position.z -= 0.048;
        shoulderBone.quaternion.setFromEuler(_euler.set(0.08, -charSide * 0.05, -charSide * 0.10));
        shoulderBone.updateMatrixWorld(true);
      }

      let tgtPosChar = tgtWorldPos.clone().applyMatrix4(_invRootMat);
      const shoulderPosWorld = new THREE.Vector3();
      upperBone.getWorldPosition(shoulderPosWorld);
      const shoulderPosChar = shoulderPosWorld.applyMatrix4(_invRootMat);

      // Desired anatomical palm basis directly in character space (+Z forward toward wall, +Y up, +X left)
      const desiredLadderT = new THREE.Vector3();
      const desiredLadderN = new THREE.Vector3();
      const desiredLadderB = new THREE.Vector3(1, 0, 0); // thumbs point inward toward each other!
      if (handOnLadder) {
        const hk = isLeft ? hkL : hkR;
        if (flatOnDeck) {
          // Flat palm pressing squarely DOWN onto the horizontal concrete deck (mantle / mount-down)
          desiredLadderT.set(0, -0.05, 0.999).normalize();
          desiredLadderN.set(0, -0.999, -0.05).normalize();
          desiredLadderB.crossVectors(desiredLadderT, desiredLadderN).normalize();
          tgtPosChar.addScaledVector(desiredLadderT, -0.056);
          tgtPosChar.addScaledVector(desiredLadderN, -0.018);
        } else {
          // Exact bar-center coordinates (tgtWorldPos is top crest = rungCenterY + LADDER_RUNG_RADIUS)
          const barCenterY = tgtPosChar.y - LADDER_RUNG_RADIUS;
          const barCenterZ = tgtPosChar.z;
          if (effectiveCurl >= 0.45) {
            // Dynamic ergonomic wrist tilt around the exact cylinder center:
            // higher rungs tilt slightly upward so knuckles sit cleanly on top; lower rungs stay level/relaxed!
            const elevPitch = THREE.MathUtils.clamp((barCenterY - shoulderPosChar.y) * 0.38, -0.14, 0.16);
            const tPitch = -0.06 + elevPitch;
            const ct = Math.cos(tPitch);
            const st = Math.sin(tPitch);
            desiredLadderT.set(0, st, ct).normalize();
            desiredLadderN.set(0, -ct, st).normalize();
          } else {
            // Reaching up/down between rungs: fingers open cleanly clear of the bars
            desiredLadderT.set(0, 0.14, 0.990).normalize();
            desiredLadderN.set(0, -0.990, 0.14).normalize();
          }
          desiredLadderB.crossVectors(desiredLadderT, desiredLadderN).normalize();
          // Place wrist at EXACT analytic distance from cylinder center matching solveSingleFingerCylinderWrap()!
          tgtPosChar.set(tgtPosChar.x, barCenterY, barCenterZ);
          tgtPosChar.addScaledVector(desiredLadderT, -getLadderWristOffsetT(hk.scaleM));
          tgtPosChar.addScaledVector(desiredLadderN, -getLadderWristOffsetN(hk.scaleM));

          if (effectiveCurl >= 0.45) {
            const minWristR = LADDER_RUNG_RADIUS + PALM_MID_HALF_THICK_BASE * hk.scaleM + LADDER_GRIP_SKIN_PAD;
            const push = computeCylinderExclusionPush(
              tgtPosChar.y,
              tgtPosChar.z,
              barCenterY,
              barCenterZ,
              minWristR,
            );
            if (push.inside) {
              tgtPosChar.y += push.dy;
              tgtPosChar.z += push.dz;
            }
          }
        }
      }

      // Dynamically size per-arm telescoping extension ONLY while climbing rungs so BOTH lower and upper
      // rungs are ALWAYS strictly reachable with 0mm yank-off (never pulling fingers back into the yellow bar!).
      const neededLadderDist = extendOnLadder ? shoulderPosChar.distanceTo(tgtPosChar) : 0;
      const armSegExt = extendOnLadder
        ? clamp(Math.max(0.068, (neededLadderDist / 0.96 - (upperLen + lowerLen)) * 0.5), 0.068, 0.28)
        : 0;
      const effUpperLen = upperLen + armSegExt;
      const effLowerLen = lowerLen + armSegExt;
      if (extendOnLadder) {
        upperTwist.position.addScaledVector(upperRestDir, armSegExt * 0.5);
        lowerBone.position.addScaledVector(upperRestDir, armSegExt);
        lowerTwist.position.addScaledVector(lowerRestDir, armSegExt * 0.5);
        handBone.position.addScaledVector(lowerRestDir, armSegExt);
        shoulderBone.updateMatrixWorld(true);
      }

      if (handOnLadder && flatOnDeck) {
        const safeMaxReach = (effUpperLen + effLowerLen) * 0.995;
        const delta = _vD.subVectors(tgtPosChar, shoulderPosChar);
        const dist = delta.length();
        if (dist > safeMaxReach && dist > 1e-4) {
          tgtPosChar.copy(shoulderPosChar).addScaledVector(delta, safeMaxReach / dist);
        }
      }

      // Dynamic shoulder protraction & forward reach (DISABLED lunge on ladder so sleeves NEVER clip camera!)
      const isPunchingThisHand =
        !handOnLadder &&
        wp === 'fists' &&
        p.fpState.isAttacking &&
        p.fpState.attackSide === side;
      const isMeleeStrikeRight =
        !handOnLadder &&
        !isLeft &&
        !p.fpState.isClimbing &&
        (wp === 'bat' || wp === 'crowbar') &&
        p.fpState.isAttacking;
      const isSupportGunHand =
        !handOnLadder &&
        isLeft &&
        !p.fpState.isClimbing &&
        (wp === 'pistol' || wp === 'smg' || wp === 'shotgun' || wp === 'rifle' || wp === 'sniper');
      const isRightGunReach =
        !handOnLadder &&
        !isLeft &&
        !p.fpState.isClimbing &&
        (wp === 'pistol' || wp === 'revolver' || wp === 'smg' || wp === 'shotgun' || wp === 'rifle' || wp === 'sniper') &&
        (p.fpState.aiming || shoulderPosChar.distanceTo(tgtPosChar) > (upperLen + lowerLen) * 0.96);
      const isClimbingReach =
        !handOnLadder && p.fpState.isClimbing && (isLeft || wp === 'fists');
      if (isPunchingThisHand || isMeleeStrikeRight || isSupportGunHand || isRightGunReach || isClimbingReach) {
        const reachWeight = isPunchingThisHand || isMeleeStrikeRight
          ? Math.sin(clamp(p.fpState.attackProgress / 0.42, 0, 1) * Math.PI * 0.5) *
            (1 - smoothstep(0.45, 0.95, p.fpState.attackProgress))
          : isClimbingReach
          ? 1.0
          : isRightGunReach
          ? 0.55
          : 0.85;
        shoulderBone.quaternion.setFromAxisAngle(_yAxis, -charSide * 0.28 * reachWeight);
        shoulderBone.updateMatrixWorld(true);
        upperBone.getWorldPosition(shoulderPosWorld);
        shoulderPosChar.copy(shoulderPosWorld).applyMatrix4(_invRootMat);

        const maxArmReach = (upperLen + lowerLen) * (isClimbingReach ? 0.99 : 0.96);
        const neededDist = shoulderPosChar.distanceTo(tgtPosChar);
        if (neededDist > maxArmReach) {
          const lunge = Math.min(isClimbingReach ? 0.58 : 0.48, neededDist - maxArmReach);
          const lungeDir = _vD.subVectors(tgtPosChar, shoulderPosChar).normalize();
          shoulderBone.position.addScaledVector(lungeDir, lunge);
          shoulderBone.updateMatrixWorld(true);
          upperBone.getWorldPosition(shoulderPosWorld);
          shoulderPosChar.copy(shoulderPosWorld).applyMatrix4(_invRootMat);
        }
      } else if (handOnLadder && !extendOnLadder) {
        // Gentle torso-anchored shoulder swing only during mantle / mount-down — zero forward displacement!
        shoulderBone.quaternion.setFromAxisAngle(_yAxis, -charSide * 0.08);
        shoulderBone.updateMatrixWorld(true);
        upperBone.getWorldPosition(shoulderPosWorld);
        shoulderPosChar.copy(shoulderPosWorld).applyMatrix4(_invRootMat);
      }

      // Parent world quat in character space
      const parentQuatWorld = new THREE.Quaternion();
      shoulderBone.getWorldQuaternion(parentQuatWorld);
      const parentQuatChar = _invRootQuat.clone().multiply(parentQuatWorld);

      // Natural outward-downward elbow pole vector in character space (+Z is forward!)
      const poleChar = handOnLadder
        ? new THREE.Vector3(charSide * 0.92, -0.85, -0.25).normalize()
        : new THREE.Vector3(charSide * 0.85, -0.78, -0.10).normalize();

      const lowerWorldQuatChar = new THREE.Quaternion();
      solveTwoBoneIKChar(
        upperBone,
        lowerBone,
        upperRestDir,
        lowerRestDir,
        effUpperLen,
        effLowerLen,
        parentQuatChar,
        shoulderPosChar,
        tgtPosChar,
        poleChar,
        lowerWorldQuatChar,
      );

      if (handOnLadder) {
        // Orient hand directly from exact anatomical climbing basis (palms down, thumbs inward!)
        const hk = isLeft ? hkL : hkR;
        _mA.makeBasis(hk.T, hk.N_palm, hk.B_right);
        const qRest = _qB.setFromRotationMatrix(_mA);
        _mB.makeBasis(desiredLadderT, desiredLadderN, desiredLadderB);
        const qTgt = _qC.setFromRotationMatrix(_mB);
        const desiredHandChar = _qD.copy(qTgt).multiply(qRest.invert());
        handBone.quaternion.copy(lowerWorldQuatChar.clone().invert().multiply(desiredHandChar));
      } else {
        // Orient 76-bone Hand bone to match V23 wristPivot orientation (+ ergonomic palm roll)
        const tgtQuatChar = _invRootQuat.clone().multiply(tgtWorldQuat);
        if (gripRollZ !== 0) {
          _qA.setFromAxisAngle(_zAxis, gripRollZ);
          tgtQuatChar.multiply(_qA);
        }
        const desiredHandChar = tgtQuatChar.multiply(handOffset);
        handBone.quaternion.copy(lowerWorldQuatChar.clone().invert().multiply(desiredHandChar));
      }

      // Distribute pure axial forearm pronation/supination twist smoothly without bending leaf cuff vertices sideways
      upperTwist.quaternion.identity();
      if (handOnLadder) {
        const dot =
          handBone.quaternion.x * lowerRestDir.x +
          handBone.quaternion.y * lowerRestDir.y +
          handBone.quaternion.z * lowerRestDir.z;
        _qD.set(lowerRestDir.x * dot, lowerRestDir.y * dot, lowerRestDir.z * dot, handBone.quaternion.w);
        if (_qD.lengthSq() > 1e-6) {
          _qD.normalize();
          lowerTwist.quaternion.slerpQuaternions(_qE.identity(), _qD, 0.35);
        } else {
          lowerTwist.quaternion.identity();
        }
      } else {
        lowerTwist.quaternion.slerpQuaternions(
          _qE.identity(),
          handBone.quaternion,
          gripRollZ !== 0 ? 0.44 : 0.38,
        );
      }

      // Animate all 15 finger bones on this hand!
      const hkCur = isLeft ? hkL : hkR;
      const angles = computeHandFingerAngles({
        side,
        weaponId: handOnLadder ? 'fists' : p.fpState.weapon,
        baseCurl: effectiveCurl,
        isAttacking: handOnLadder ? false : p.fpState.isAttacking,
        attackProgress: p.fpState.attackProgress,
        attackSide: p.fpState.attackSide,
        recoilKick: handOnLadder ? 0 : p.fpState.recoilKick,
        isClimbing: p.fpState.isClimbing,
        onLadder: handOnLadder,
        ladderMantling: Boolean(p.fpState.ladderMantling || p.ladder?.mantling || p.ladder?.mountingDown),
        ladderFlatOnDeck: flatOnDeck,
        ladderHandScale: hkCur.scaleM,
        isReloading: handOnLadder ? false : p.fpState.isReloading,
        reloadProgress: p.fpState.reloadProgress,
        time: p.timeSec,
        moveSpeed: p.fpState.speedRatio,
      });
      applyFingerAngles(side, angles, handOnLadder && !flatOnDeck);
    };

    solve1PArm('left', p.fpState.leftWrist, p.fpState.leftCurl);
    solve1PArm('right', p.fpState.rightWrist, p.fpState.rightCurl);
    root.updateMatrixWorld(true);
  };

  const updateThirdPerson = (p: CharacterRig76UpdateParams) => {
    setHeadVisible(true);
    activeThirdPersonWeapon = p.weapon;

    if (p.deadPose) {
      tpWeaponHolder.visible = false;
      (Object.keys(tpWeaponMeshes) as WeaponId[]).forEach((k) => {
        const m = tpWeaponMeshes[k];
        if (m) m.visible = false;
      });

      const tFall = clamp((p.deadPose.deadTimer ?? 0.55) / 0.95, 0, 1);
      const ease = 1 - Math.pow(1 - tFall, 2.35);
      const bounce =
        tFall > 0.72 ? Math.sin(((tFall - 0.72) / 0.28) * Math.PI) * 0.032 * (1 - tFall) : 0;
      const isSupine = p.deadPose.fallPitch < 0;
      const hipsPitch = (isSupine ? -1.52 : 1.52) * ease;
      const hipsRoll = clamp(p.deadPose.fallRoll, -0.34, 0.34) * ease;
      const sideBias = p.deadPose.fallRoll >= 0 ? 1 : -1;

      root.position.set(p.playerX, p.playerY, p.playerZ);
      root.rotation.order = 'YXZ';
      root.rotation.set(0, p.playerYaw + Math.PI, 0);
      resetAllBonesToRest();

      // Drop pelvis smoothly from standing height down to ground contact (y=0.135m)
      bones.Hips.position.set(0, j.hipY * (1 - ease) + 0.135 * ease + bounce, 0);
      _euler.set(hipsPitch, 0, hipsRoll);
      bones.Hips.quaternion.setFromEuler(_euler);

      _euler.set(0.05 * ease, hipsRoll * 0.2, hipsRoll * 0.12);
      bones.Spine.quaternion.setFromEuler(_euler);
      _euler.set(0.04 * ease, -hipsRoll * 0.15, 0);
      bones.UpperChest.quaternion.setFromEuler(_euler);
      _euler.set((isSupine ? 0.10 : -0.14) * ease, sideBias * 0.44 * ease, hipsRoll * 0.2);
      bones.Head.quaternion.setFromEuler(_euler);

      // Early crumple knee bend -> relaxed natural spread flat on asphalt
      const crumple = Math.sin(tFall * Math.PI) * 0.65;
      if (isSupine) {
        _euler.set(-0.18 * ease - crumple * 0.4, 0, -0.14 * ease);
        bones.LeftUpperLeg.quaternion.setFromEuler(_euler);
        _euler.set(0.32 * ease + crumple * 0.75, 0, 0);
        bones.LeftLowerLeg.quaternion.setFromEuler(_euler);
        _euler.set(0.24 * ease, 0, 0);
        bones.LeftFoot.quaternion.setFromEuler(_euler);

        _euler.set(-0.07 * ease - crumple * 0.25, 0, 0.11 * ease);
        bones.RightUpperLeg.quaternion.setFromEuler(_euler);
        _euler.set(0.14 * ease + crumple * 0.45, 0, 0);
        bones.RightLowerLeg.quaternion.setFromEuler(_euler);
        _euler.set(0.22 * ease, 0, 0);
        bones.RightFoot.quaternion.setFromEuler(_euler);

        // Supine arms: POSITIVE pitchX drops shoulders downward toward ground (-Z in tilted pelvis), NEVER up in the air!
        _euler.set(0.11 * ease, 0.08 * ease, -0.34 * ease);
        bones.LeftUpperArm.quaternion.setFromEuler(_euler);
        _euler.set(-0.22 * ease, 0, 0.12 * ease);
        bones.LeftLowerArm.quaternion.setFromEuler(_euler);

        _euler.set(0.13 * ease, -0.10 * ease, 0.42 * ease);
        bones.RightUpperArm.quaternion.setFromEuler(_euler);
        _euler.set(-0.28 * ease, 0, -0.10 * ease);
        bones.RightLowerArm.quaternion.setFromEuler(_euler);
      } else {
        _euler.set(-0.12 * ease - crumple * 0.35, 0, -0.12 * ease);
        bones.LeftUpperLeg.quaternion.setFromEuler(_euler);
        _euler.set(0.24 * ease + crumple * 0.65, 0, 0);
        bones.LeftLowerLeg.quaternion.setFromEuler(_euler);
        _euler.set(0.45 * ease, 0, 0);
        bones.LeftFoot.quaternion.setFromEuler(_euler);

        _euler.set(-0.05 * ease - crumple * 0.2, 0, 0.10 * ease);
        bones.RightUpperLeg.quaternion.setFromEuler(_euler);
        _euler.set(0.12 * ease + crumple * 0.4, 0, 0);
        bones.RightLowerLeg.quaternion.setFromEuler(_euler);
        _euler.set(0.42 * ease, 0, 0);
        bones.RightFoot.quaternion.setFromEuler(_euler);

        // Prone arms: relaxed along sides/chest on asphalt without lifting upward
        _euler.set(-0.06 * ease, -0.08 * ease, -0.36 * ease);
        bones.LeftUpperArm.quaternion.setFromEuler(_euler);
        _euler.set(-0.32 * ease, 0, -0.14 * ease);
        bones.LeftLowerArm.quaternion.setFromEuler(_euler);

        _euler.set(-0.08 * ease, 0.10 * ease, 0.44 * ease);
        bones.RightUpperArm.quaternion.setFromEuler(_euler);
        _euler.set(-0.38 * ease, 0, 0.14 * ease);
        bones.RightLowerArm.quaternion.setFromEuler(_euler);
      }

      // Softly relaxed dead fingers (no stiff flat zombie hands!)
      const relaxedDeadAngles: HandFingerAngles = {
        index: [0.45, 0.55, 0.38],
        middle: [0.55, 0.64, 0.44],
        ring: [0.62, 0.70, 0.48],
        pinky: [0.68, 0.75, 0.52],
        thumb: [0.32, 0.26, 0.18],
        splay: 0.02,
        grip: 0.44,
      };
      applyFingerAngles('left', relaxedDeadAngles);
      applyFingerAngles('right', relaxedDeadAngles);

      const deadWeights = evaluateFacialExpressionWeights('dead', p.timeSec, 1.0, false);
      applyFacialExpressionToCharacter(built, deadWeights);
      root.updateMatrixWorld(true);
      return;
    }

    tpWeaponHolder.visible = true;

    // Show active weapon clone on right hand
    (Object.keys(tpWeaponMeshes) as WeaponId[]).forEach((k) => {
      const m = tpWeaponMeshes[k];
      if (m) m.visible = k === p.weapon;
    });

    // Landing cushion impulse
    if (p.grounded && !wasGrounded) {
      landDip = Math.min(0.18, Math.abs(p.airVelY) * 0.018 + 0.06);
    }
    wasGrounded = p.grounded;
    landDip *= Math.exp(-p.dt * 12);

    // Place grounded character at player coordinates facing yaw (+Z is character front)
    root.position.set(p.playerX, p.playerY, p.playerZ);
    root.rotation.order = 'YXZ';
    root.rotation.set(0, p.playerYaw + Math.PI, 0);

    resetAllBonesToRest();

    const move = clamp(p.speedRatio, 0, 1);
    const sprint = p.isSprinting ? move : 0;
    const slide = clamp(p.slide ?? 0, 0, 1);
    const crouch = Math.max(clamp(p.crouch ?? 0, 0, 1), slide);
    const walkSign = p.walkDir !== undefined && p.walkDir < 0 ? -1 : 1;
    const strafeVal = clamp(p.strafeInput ?? 0, -1, 1);
    const phase = p.walkDist * GAIT_RAD_PER_M * walkSign;
    const idleWave = p.timeSec * 1.9;
    const isClimbing = p.climbProgress >= 0 && p.climbProgress <= 1;
    const isAttacking = p.attackProgress >= 0 && p.attackProgress <= 1;
    const isReloading = p.reloadProgress >= 0 && p.reloadProgress <= 1;
    const reloadP = isReloading ? clamp(p.reloadProgress, 0, 1) : 0;
    const attackHand: 'left' | 'right' | null = isAttacking ? (p.attackSide === 0 ? 'left' : 'right') : null;
    const isGun =
      p.weapon === 'pistol' ||
      p.weapon === 'revolver' ||
      p.weapon === 'smg' ||
      p.weapon === 'shotgun' ||
      p.weapon === 'rifle' ||
      p.weapon === 'sniper';
    const isMelee = p.weapon === 'bat' || p.weapon === 'crowbar';

    // Update shotgun pump slide socket in sync with fire/pump cycle
    const shotgunSock = tpForendSockets.shotgun;
    if (shotgunSock) {
      const pumpSlide =
        p.weapon === 'shotgun' && isAttacking && p.attackProgress >= 0.22 && p.attackProgress <= 0.82
          ? Math.sin(((p.attackProgress - 0.22) / 0.6) * Math.PI) * 0.078
          : 0;
      shotgunSock.position.set(-0.018, -0.038, -0.256 + pumpSlide);
    }

    // Vertical & lateral hip bob, lean, deep planchado crouch, and contrapposto sway
    const idleBob = Math.sin(idleWave) * 0.008 * (1 - move);
    const walkBob = Math.abs(Math.sin(phase)) * 0.048 * move + Math.pow(Math.sin(phase), 2) * 0.020 * sprint;
    const hipSwayX = Math.sin(phase) * 0.024 * move + 0.012 * (1 - move);
    const hipYaw = -Math.sin(phase) * 0.16 * move;
    const hipRoll = Math.sin(phase) * 0.06 * move - 0.02 * (1 - move);

    const crouchDrop = move > 0.18 ? crouch * 0.30 : crouch * 0.42;
    let hipYOffset = idleBob + walkBob - landDip - crouchDrop - slide * 0.25;
    let spinePitch = 0.04 + 0.13 * move * walkSign + 0.10 * sprint + crouch * 0.28 - slide * 0.75;
    let spineYaw = Math.sin(phase) * 0.17 * move;
    let spineRoll = -hipRoll * 0.7;

    // Apply punch full-body kinetic chain (hip snap -> torso twist -> shoulder drive!)
    let punchReachL = 0;
    let punchReachR = 0;
    if (p.weapon === 'fists' && isAttacking) {
      const pr = p.attackProgress;
      const snap =
        pr < 0.16
          ? -0.35 * smoothstep(0, 0.16, pr) // coil back
          : pr < 0.42
            ? -0.35 + 1.35 * smoothstep(0.16, 0.36, pr) // explosive cross/jab!
            : 1.0 - smoothstep(0.42, 1.0, pr); // retract
      const sideSign = attackHand === 'left' ? 1 : -1;
      spineYaw += sideSign * -0.44 * snap;
      spinePitch += 0.14 * Math.max(0, snap);
      if (attackHand === 'left') punchReachL = snap;
      else punchReachR = snap;
    } else if (isMelee && isAttacking) {
      // Torso winds right then whips left through melee cleave!
      const pr = p.attackProgress;
      const wind = pr < 0.22 ? smoothstep(0, 0.22, pr) : 1 - smoothstep(0.22, 0.45, pr);
      const cleave = pr < 0.22 ? 0 : pr < 0.56 ? smoothstep(0.22, 0.46, pr) : 1 - smoothstep(0.56, 1.0, pr);
      spineYaw = spineYaw * 0.3 - 0.32 * wind + 0.44 * cleave;
      spinePitch += 0.16 * cleave;
    } else if (isGun && (p.aiming || move < 0.3)) {
      // Subtle bladed firing stance aligns right shoulder cleanly behind sightline
      spineYaw -= 0.14;
    }

    // Parkour climb / vault full-body pose
    if (isClimbing) {
      const c = p.climbProgress;
      const arch = Math.sin(c * Math.PI);
      hipYOffset = -0.10 * arch;
      spinePitch = 0.38 * arch;
      spineYaw = 0;
    }

    bones.Hips.position.set(hipSwayX, j.hipY + hipYOffset, 0);
    _euler.set(0, hipYaw, hipRoll);
    bones.Hips.quaternion.setFromEuler(_euler);

    _euler.set(spinePitch * 0.45, spineYaw * 0.5, spineRoll);
    bones.Spine.quaternion.setFromEuler(_euler);
    _euler.set(spinePitch * 0.55 + Math.sin(idleWave) * 0.015, spineYaw * 0.5, 0);
    bones.UpperChest.quaternion.setFromEuler(_euler);

    // Subtle head pitch following player look
    const headPitch = clamp(-p.playerPitch * 0.45, -0.42, 0.42);
    _euler.set(headPitch, -spineYaw * 0.45, 0);
    bones.Head.quaternion.setFromEuler(_euler);

    // Legs: grounded forward/reverse/strafe gait + real one-knee-down "planchado" tactical crouch
    const swingL = Math.sin(phase);
    const swingR = -swingL;
    const walkWeight = move > 0.03 ? clamp((move - 0.03) / 0.18, 0, 1) : 0;

    const applyLeg = (side: 1 | -1, swing: number) => {
      const pfx = side === 1 ? 'Left' : 'Right';
      const uLeg = bones[`${pfx}UpperLeg` as HumanoidBoneName];
      const lLeg = bones[`${pfx}LowerLeg` as HumanoidBoneName];
      const foot = bones[`${pfx}Foot` as HumanoidBoneName];

      let hipX = 0;
      let hipY = 0;
      let hipZ = 0;
      let kneeX = 0;
      let ankleX = 0;

      if (isClimbing) {
        const c = p.climbProgress;
        const lead = side === 1 ? smoothstep(0.1, 0.65, c) : smoothstep(0.25, 0.85, c);
        hipX = -1.15 * lead + 0.15 * (1 - lead);
        kneeX = 1.35 * lead + 0.25 * (1 - lead);
        ankleX = -0.25 * lead;
      } else if (p.swimming?.active) {
        const sp = p.swimming.strokePhase * 1.15;
        const spd = clamp(p.swimming.speedRatio, 0, 1);
        const kickAmp = 0.22 + spd * 0.24 + (p.swimming.divingUp ? 0.14 : 0);
        const phase = sp + (side === 1 ? 0 : Math.PI);
        const kWave = Math.sin(phase);
        const kLag = Math.sin(phase - 0.85);
        hipX = -0.14 + kWave * kickAmp * 0.72;
        hipZ = side * 0.05;
        kneeX = 0.26 + Math.max(0, -kLag) * (kickAmp * 1.15 + 0.12);
        ankleX = 0.24 + kLag * (0.20 + spd * 0.16);
      } else if (!p.grounded) {
        const tuck = side === 1 ? 0.55 : -0.25;
        hipX = -0.42 - tuck * 0.45;
        kneeX = side === 1 ? 0.85 : 0.42;
        ankleX = -0.25;
      } else if (move > 0.03) {
        const strideStrength = 0.42 + 0.58 * move;
        const amp = (0.64 * strideStrength + 0.28 * sprint) * (1 - crouch * 0.35);
        hipX = -swing * amp - landDip * 2.2;
        const swingLift = Math.max(0, swing * walkSign);
        kneeX = 0.18 * strideStrength + swingLift * (0.86 * strideStrength + 0.42 * sprint) + landDip * 3.8;
        ankleX = clamp(-hipX * 0.28 - kneeX * 0.35 + (swing * walkSign < 0 ? 0.22 * strideStrength : -0.12 * strideStrength), -0.55, 0.55);
        // Lateral hip abduction when tactical strafing
        hipZ = -side * (Math.max(0, swing * strafeVal * side) * 0.28 + Math.abs(strafeVal) * 0.06);
      } else {
        hipX = side === 1 ? -0.06 : 0.04;
        kneeX = side === 1 ? 0.10 : 0.05;
        hipX -= landDip * 2.2;
        kneeX += landDip * 3.8;
      }

      if (crouch > 0.01) {
        // Stationary / low-speed: authentic one-foot-forward, one-knee-down "planchado" crouch!
        const kneelMix = crouch * (1 - walkWeight * 0.72);
        const prowlMix = crouch * walkWeight * 0.72;
        if (side === 1) {
          // Left leg: front lead foot planted flat forward
          hipX = hipX * (1 - kneelMix) + (-1.32) * kneelMix - prowlMix * 0.62;
          hipY = 0.12 * kneelMix;
          hipZ -= 0.06 * kneelMix;
          kneeX = kneeX * (1 - kneelMix) + 1.42 * kneelMix + prowlMix * 1.12;
          ankleX = ankleX * (1 - kneelMix) + (-0.10) * kneelMix - prowlMix * 0.35;
        } else {
          // Right leg: rear knee dropped down low near ground, rear boot planted behind
          hipX = hipX * (1 - kneelMix) + 0.24 * kneelMix - prowlMix * 0.62;
          hipZ += 0.08 * kneelMix;
          kneeX = kneeX * (1 - kneelMix) + 1.34 * kneelMix + prowlMix * 1.12;
          ankleX = ankleX * (1 - kneelMix) + (-0.60) * kneelMix - prowlMix * 0.35;
        }
      }

      if (slide > 0.01) {
        // Deslizarse: pierna de adelante estirada en el piso, pierna de atrás doblada.
        const tx = side === 1 ? -1.25 : 0.35;
        const tk = side === 1 ? 0.05 : 1.55;
        const ta = side === 1 ? 0.5 : -0.3;
        hipX += (tx - hipX) * slide;
        kneeX += (tk - kneeX) * slide;
        ankleX += (ta - ankleX) * slide;
        hipZ *= 1 - slide;
      }

      _euler.set(hipX, hipY, hipZ);
      uLeg.quaternion.setFromEuler(_euler);
      lLeg.quaternion.setFromAxisAngle(_xAxis, kneeX);
      foot.quaternion.setFromAxisAngle(_xAxis, ankleX);
    };

    applyLeg(1, swingL);
    applyLeg(-1, swingR);

    // Helper: solves 3P arm IK in character-root space to exact wrist target + desired Hand bone quaternion
    const solve3PArmIK = (
      side: 1 | -1,
      targetPosChar: THREE.Vector3,
      desiredHandChar: THREE.Quaternion,
      poleChar: THREE.Vector3,
    ) => {
      const isLeft = side === 1;
      const shoulderBone = isLeft ? bones.LeftShoulder : bones.RightShoulder;
      const upperBone = isLeft ? bones.LeftUpperArm : bones.RightUpperArm;
      const upperTwist = isLeft ? bones.LeftUpperArmTwist : bones.RightUpperArmTwist;
      const lowerBone = isLeft ? bones.LeftLowerArm : bones.RightLowerArm;
      const lowerTwist = isLeft ? bones.LeftLowerArmTwist : bones.RightLowerArmTwist;
      const handBone = isLeft ? bones.LeftHand : bones.RightHand;
      const upperRestDir = isLeft ? upperArmRestL : upperArmRestR;
      const lowerRestDir = isLeft ? lowerArmRestL : lowerArmRestR;
      const upperLen = isLeft ? upperArmLenL : upperArmLenR;
      const lowerLen = isLeft ? lowerArmLenL : lowerArmLenR;

      root.updateMatrixWorld(true);
      _invRootQuat.copy(root.quaternion).invert();
      _invRootMat.copy(root.matrixWorld).invert();

      const shoulderPosWorld = new THREE.Vector3();
      upperBone.getWorldPosition(shoulderPosWorld);
      const shoulderPosChar = shoulderPosWorld.applyMatrix4(_invRootMat);

      const parentQuatWorld = new THREE.Quaternion();
      shoulderBone.getWorldQuaternion(parentQuatWorld);
      const parentQuatChar = _invRootQuat.clone().multiply(parentQuatWorld);

      const lowerWorldQuatChar = new THREE.Quaternion();
      solveTwoBoneIKChar(
        upperBone,
        lowerBone,
        upperRestDir,
        lowerRestDir,
        upperLen,
        lowerLen,
        parentQuatChar,
        shoulderPosChar,
        targetPosChar,
        poleChar,
        lowerWorldQuatChar,
      );

      handBone.quaternion.copy(lowerWorldQuatChar.clone().invert().multiply(desiredHandChar));
      upperTwist.quaternion.identity();
      lowerTwist.quaternion.slerpQuaternions(_qE.identity(), handBone.quaternion, 0.40);
    };

    const apply3PFingers = (side: 1 | -1) => {
      const sideName: 'left' | 'right' = side === 1 ? 'left' : 'right';
      const angles = computeHandFingerAngles({
        side: sideName,
        weaponId: p.weapon,
        baseCurl: isGun ? 0.92 : p.weapon === 'fists' && (isAttacking || p.aiming) ? 0.96 : 0.48,
        isAttacking,
        attackProgress: isAttacking ? p.attackProgress : 0,
        attackSide: attackHand,
        recoilKick: p.recoilKick,
        isClimbing,
        isReloading,
        reloadProgress: reloadP,
        time: p.timeSec,
        moveSpeed: move,
      });
      applyFingerAngles(sideName, angles);
    };

    // Standard Euler fallback arm solver (climbing, fists walk/sprint/guard, revolver/melee offhand)
    const applyTPEulerArm = (side: 1 | -1) => {
      const pfx = side === 1 ? 'Left' : 'Right';
      const uArm = bones[`${pfx}UpperArm` as HumanoidBoneName];
      const lArm = bones[`${pfx}LowerArm` as HumanoidBoneName];
      const hand = bones[`${pfx}Hand` as HumanoidBoneName];
      const punchReach = side === 1 ? punchReachL : punchReachR;

      const baseAdductZ = -side * naturalHangAdduct;
      let pitchX = 0.04;
      let yawY = 0;
      let rollZ = baseAdductZ;
      let elbowX = -0.20;

      if (isClimbing) {
        const c = p.climbProgress;
        const reachUp = c < 0.24 ? smoothstep(0, 0.24, c) : 1 - smoothstep(0.65, 1.0, c);
        const pull = smoothstep(0.24, 0.78, c);
        pitchX = -2.35 * reachUp + pull * 1.15 - 0.35 * (1 - reachUp);
        elbowX = -0.35 - 0.95 * pull;
        rollZ = -side * 0.18;
      } else if (p.weapon === 'fists' && (isAttacking || p.aiming)) {
        pitchX = -1.02 - 0.14 * (isAttacking ? 1 : 0);
        yawY = side * 0.22;
        rollZ = -side * 0.28;
        elbowX = -1.68;
        if (punchReach !== 0) {
          const ext = Math.max(0, punchReach);
          pitchX = -1.02 - 0.54 * ext + 0.26 * Math.max(0, -punchReach);
          elbowX = -1.68 * (1 - ext * 0.94);
          yawY = side * (0.22 * (1 - ext));
          rollZ = -side * (0.28 - 0.12 * ext);
          hand.quaternion.setFromAxisAngle(_yAxis, -side * 0.42 * ext);
        }
      } else if (side === 1 && p.weapon === 'revolver') {
        // Ready offhand at belt/side for single-hand duelist revolver
        pitchX = -0.18 + swingR * 0.28 * move;
        yawY = 0.12;
        rollZ = baseAdductZ;
        elbowX = -0.45 - Math.abs(swingR) * 0.18 * move;
      } else if (side === 1 && isMelee) {
        const oppSw = isAttacking ? Math.sin(p.attackProgress * Math.PI) * 0.28 : 0;
        pitchX = -0.42 - oppSw + swingR * 0.34 * move;
        yawY = 0.18;
        rollZ = baseAdductZ + 0.08;
        elbowX = -0.58 - Math.abs(swingR) * 0.2 * move;
      } else {
        const oppSwing = side === 1 ? swingR : swingL;
        pitchX = -oppSwing * (0.44 * move + 0.38 * sprint) + 0.04 * Math.sin(idleWave + side);
        elbowX = -0.16 - Math.max(0, oppSwing) * (0.38 * move + 0.52 * sprint) - 0.10 * sprint;
        rollZ = baseAdductZ + side * (0.04 * move);
      }

      _euler.set(pitchX, yawY, rollZ);
      uArm.quaternion.setFromEuler(_euler);
      _euler.set(elbowX, 0, 0);
      lArm.quaternion.setFromEuler(_euler);
    };

    if (!isClimbing && isGun) {
      // Exact 3P Firearm Aiming & Reloading via IK + exact WeaponGripR basis!
      const isLongGun = p.weapon === 'smg' || p.weapon === 'shotgun' || p.weapon === 'rifle' || p.weapon === 'sniper';
      const recoil = clamp(p.recoilKick, 0, 1);
      const aimElev = clamp(p.playerPitch, -0.92, 0.92);
      const aimPitchOffset = Math.sin(aimElev);
      const aimHorizLen = Math.cos(aimElev);
      const sprintDrop = p.isSprinting && !p.aiming && !isReloading ? 0.08 * move : 0;

      // Compute exact right wrist anchor in character space (+Z forward, +Y up, -X right)
      const rightWristTgt = new THREE.Vector3(
        isLongGun ? (p.aiming ? -0.145 : -0.178) : (p.aiming ? -0.088 : -0.165),
        (isLongGun ? (p.aiming ? 1.35 : 1.29) : (p.aiming ? 1.36 : 1.27)) +
          aimPitchOffset * 0.28 +
          recoil * 0.025 -
          sprintDrop -
          crouchDrop,
        (isLongGun ? (p.aiming ? 0.36 : 0.35) : (p.aiming ? 0.44 : 0.38)) - recoil * 0.045,
      );

      // Deslizarse: la mano derecha baja el arma hacia adelante
      if (slide > 0.005) rightWristTgt.lerp(_slideWristTgt, slide);

      // Desired firearm aim direction in character space (+Z forward, -X right, +Y up)
      let cantRoll = 0;
      let yawOffset = isLongGun ? (p.aiming ? 0.04 : 0.12) : (p.aiming ? 0.01 : 0.06);
      let barrelPitchUp = aimElev + recoil * (isLongGun ? 0.16 : 0.24);

      if (isReloading) {
        const cantEnv = Math.sin(clamp(reloadP / 0.9, 0, 1) * Math.PI);
        rightWristTgt.set(-0.145, 1.30 + cantEnv * 0.04 - crouchDrop, 0.32);
        yawOffset = 0.28 * cantEnv;
        barrelPitchUp = 0.36 * cantEnv;
        cantRoll = 0.52 * cantEnv;
      } else if (sprintDrop > 0.02) {
        yawOffset = 0.48 * move;
        barrelPitchUp = -0.22 * move;
      }

      const bFwdX = -Math.sin(yawOffset) * aimHorizLen;
      const bFwdY = Math.sin(barrelPitchUp);
      const bFwdZ = Math.cos(yawOffset) * aimHorizLen;
      const desGunZ = _vA.set(-bFwdX, -bFwdY, -bFwdZ).normalize();
      const upRef = _vB.set(Math.sin(cantRoll), Math.cos(cantRoll), 0);
      const desGunX = _vC.crossVectors(upRef, desGunZ).normalize();
      const desGunY = _vD.crossVectors(desGunZ, desGunX).normalize();
      _mA.makeBasis(desGunX, desGunY, desGunZ);
      const desGunQuat = new THREE.Quaternion().setFromRotationMatrix(_mA);
      const desRightHandChar = desGunQuat.clone().multiply(qMountGunInv);

      solve3PArmIK(
        -1,
        rightWristTgt,
        desRightHandChar,
        new THREE.Vector3(-0.90, -0.66, -0.22).normalize(),
      );
      bones.UpperChest.updateMatrixWorld(true);

      // Left arm in 3P: multi-phase reload OR exact forend/Weaver IK (or duelist offhand for revolver)
      if (isReloading) {
        const beltPos = new THREE.Vector3(0.18, 1.03 - crouchDrop, 0.16);
        const sock = tpForendSockets[p.weapon as FirearmId];
        const magPos = new THREE.Vector3(0.0, 1.24 - crouchDrop, 0.30);
        const slidePos = new THREE.Vector3(-0.02, 1.37 - crouchDrop, 0.28);
        if (sock) {
          root.updateMatrixWorld(true);
          _invRootMat.copy(root.matrixWorld).invert();
          sock.getWorldPosition(magPos).applyMatrix4(_invRootMat);
          slidePos.copy(magPos).add(new THREE.Vector3(0.04, 0.06, -0.02));
          magPos.add(new THREE.Vector3(0.03, -0.08, 0.06));
        }
        const leftTarget = new THREE.Vector3();
        if (reloadP < 0.24) {
          leftTarget.lerpVectors(magPos, beltPos, smoothstep(0, 0.24, reloadP));
        } else if (reloadP < 0.60) {
          leftTarget.lerpVectors(beltPos, magPos, smoothstep(0.24, 0.56, reloadP));
        } else if (reloadP < 0.86) {
          const rackK = Math.sin(smoothstep(0.60, 0.86, reloadP) * Math.PI);
          leftTarget.lerpVectors(magPos, slidePos, smoothstep(0.60, 0.72, reloadP));
          leftTarget.z -= rackK * 0.07;
        } else {
          leftTarget.lerpVectors(slidePos, magPos, smoothstep(0.86, 1.0, reloadP));
        }

        const relT = new THREE.Vector3(-0.70, 0.28, 0.65).normalize();
        const relN = new THREE.Vector3(-0.72, 0.55, -0.42).normalize();
        const relB = new THREE.Vector3().crossVectors(relT, relN).normalize();
        relN.crossVectors(relB, relT).normalize();
        _mA.makeBasis(relT, relN, relB);
        const desLeftHandChar = new THREE.Quaternion().setFromRotationMatrix(_mA).multiply(qRestHandLInv);
        const leftWristTgt = leftTarget.addScaledVector(relT, -0.056).addScaledVector(relN, -0.018);

        solve3PArmIK(
          1,
          leftWristTgt,
          desLeftHandChar,
          new THREE.Vector3(0.75, -0.82, -0.25).normalize(),
        );
      } else if (p.weapon !== 'revolver' && tpForendSockets[p.weapon as FirearmId]) {
        const sock = tpForendSockets[p.weapon as FirearmId]!;
        root.updateMatrixWorld(true);
        _invRootMat.copy(root.matrixWorld).invert();
        const forendChar = new THREE.Vector3();
        sock.getWorldPosition(forendChar).applyMatrix4(_invRootMat);

        // Build ergonomic left hand wrap basis around pistol Weaver grip (wrapping across -X) vs long-gun cradle
        const supT =
          p.weapon === 'pistol'
            ? new THREE.Vector3(-0.78, 0.10, 0.61).normalize()
            : new THREE.Vector3(-0.56, 0.16, 0.81).normalize();
        const supN =
          p.weapon === 'pistol'
            ? new THREE.Vector3(-0.58, 0.16, -0.80).normalize()
            : new THREE.Vector3(-0.42, 0.88, -0.22).normalize();
        const supB = new THREE.Vector3().crossVectors(supT, supN).normalize();
        supN.crossVectors(supB, supT).normalize();
        _mA.makeBasis(supT, supN, supB);
        const desLeftHandChar = new THREE.Quaternion().setFromRotationMatrix(_mA).multiply(qRestHandLInv);

        // Shift wrist target backward from palm center along supT + supN so palm seats snugly on forend/grip
        const leftWristTgt = forendChar
          .clone()
          .addScaledVector(supT, -0.056)
          .addScaledVector(supN, -0.018);

        solve3PArmIK(
          1,
          leftWristTgt,
          desLeftHandChar,
          new THREE.Vector3(0.84, -0.74, -0.22).normalize(),
        );
      } else {
        applyTPEulerArm(1);
      }
    } else if (!isClimbing && isMelee) {
      // Exact 3P Melee Carry & Explosive Forward-Center Strike IK for Bat & Crowbar!
      const idleMeleePos = new THREE.Vector3(-0.26, 1.18 + Math.abs(Math.sin(phase)) * 0.025 * move, 0.30);
      const idleShaft = new THREE.Vector3(-0.22, 0.68, 0.70).normalize();
      const idleBladeFwd = new THREE.Vector3(-0.20, -0.35, 0.91).normalize();

      const meleePos = idleMeleePos.clone();
      const shaftAxis = idleShaft.clone();
      const bladeFwd = idleBladeFwd.clone();

      if (isAttacking) {
        const pr = p.attackProgress;
        const windPos = new THREE.Vector3(-0.34, 1.24, 0.24);
        const windShaft = new THREE.Vector3(-0.52, 0.62, 0.58).normalize();
        const windBladeFwd = new THREE.Vector3(-0.18, -0.25, 0.95).normalize();

        const apexPos = new THREE.Vector3(-0.04, 1.22, 0.46);
        const apexShaft = new THREE.Vector3(0.38, 0.04, 0.92).normalize();
        const apexBladeFwd = new THREE.Vector3(0.28, -0.42, 0.86).normalize();

        if (pr < 0.20) {
          const k = smoothstep(0, 0.20, pr);
          meleePos.lerpVectors(idleMeleePos, windPos, k);
          shaftAxis.lerpVectors(idleShaft, windShaft, k).normalize();
          bladeFwd.lerpVectors(idleBladeFwd, windBladeFwd, k).normalize();
        } else if (pr < 0.48) {
          const k = smoothstep(0.20, 0.44, pr);
          meleePos.lerpVectors(windPos, apexPos, k);
          shaftAxis.lerpVectors(windShaft, apexShaft, k).normalize();
          bladeFwd.lerpVectors(windBladeFwd, apexBladeFwd, k).normalize();
        } else {
          const k = smoothstep(0.48, 1.0, pr);
          meleePos.lerpVectors(apexPos, idleMeleePos, k);
          shaftAxis.lerpVectors(apexShaft, idleShaft, k).normalize();
          bladeFwd.lerpVectors(apexBladeFwd, idleBladeFwd, k).normalize();
        }
      }

      const mY = shaftAxis;
      const mX = _vC.crossVectors(mY, _vB.copy(bladeFwd).negate()).normalize();
      const mZ = _vD.crossVectors(mX, mY).normalize();
      _mA.makeBasis(mX, mY, mZ);
      const desRightHandChar = new THREE.Quaternion().setFromRotationMatrix(_mA).multiply(qMountMeleeInv);

      solve3PArmIK(
        -1,
        meleePos,
        desRightHandChar,
        new THREE.Vector3(-0.85, -0.75, -0.22).normalize(),
      );
      applyTPEulerArm(1);
    } else {
      applyTPEulerArm(1);
      applyTPEulerArm(-1);
    }

    apply3PFingers(1);
    apply3PFingers(-1);
    if (p.expression) {
      const weights = evaluateFacialExpressionWeights(p.expression, p.timeSec, 1.0, true);
      applyFacialExpressionToCharacter(built, weights);
      applyHeadEyeLookAt(built.skeleton, 0, clamp(p.playerPitch * 0.5, -1, 1));
    }
    root.updateMatrixWorld(true);
  };

  const updateRagdoll = (p: CharacterRig76UpdateParams) => {
    const rd = p.ragdoll;
    if (!rd) return;
    setHeadVisible(false);
    tpWeaponHolder.visible = false;
    p.camera.updateMatrixWorld(true);
    resetAllBonesToRest();
    bones.Neck.scale.setScalar(0.0001);
    bones.Head.scale.setScalar(0.0001);

    // Anchor the character directly at the camera's neck socket (exact same backDist=0.188
    // framing as standing updateFirstPerson) and pivot gently around the neck joint — NOT
    // around the soles of the feet — so the chest, jacket, arms, legs & shoes stay 100%
    // seamlessly attached to first-person view during any high fall or tumble!
    const backDist = 0.188;
    const neckDropFromEye = Math.max(0.068, 1.58 - j.neckY);
    const camEuler = _euler.setFromQuaternion(p.camera.quaternion, 'YXZ');
    const viewYaw = camEuler.y;
    const sinY = Math.sin(viewYaw);
    const cosY = Math.cos(viewYaw);

    // Subtle body swing around the neck socket so it matches standing 1P framing tightly
    const bodyPitch = clamp(rd.bodyPitch * 0.08, -0.14, 0.14);
    const bodyRoll = clamp(rd.bodyRoll * 0.08, -0.14, 0.14);
    root.rotation.order = 'YXZ';
    root.rotation.set(bodyPitch, viewYaw + Math.PI, bodyRoll);

    // Exact neck socket offset in character-root local space -> rotated into world space
    _vA.set(0, j.neckY, 0).applyEuler(root.rotation);
    const neckWorldX = p.camera.position.x + sinY * backDist;
    const neckWorldY = p.camera.position.y - neckDropFromEye;
    const neckWorldZ = p.camera.position.z + cosY * backDist;
    root.position.set(
      neckWorldX - _vA.x,
      neckWorldY - _vA.y,
      neckWorldZ - _vA.z,
    );

    const energy = clamp(rd.speed / 10 + Math.abs(rd.vy) / 14 + rd.impactPulse * 0.65, 0, 1);
    const flailL = Math.sin(p.timeSec * (5.6 + energy * 3.8)) * (0.04 + energy * 0.14);
    const flailR = Math.cos(p.timeSec * (5.1 + energy * 3.4)) * (0.04 + energy * 0.13);
    // Tuck legs forward cleanly when falling or lying close to the ground so knees/shoes stay visible above asphalt
    const groundTuck = clamp((1.35 - p.camera.position.y) * 0.78, 0, 0.95);
    const airTuck = clamp(-rd.vy * 0.022, 0, 0.34);
    const hipBend = 0.08 + airTuck + groundTuck * 0.9;

    bones.Hips.position.set(0, j.hipY, 0);
    _euler.set(0.04 + groundTuck * 0.25, 0, bodyRoll * 0.2);
    bones.Hips.quaternion.setFromEuler(_euler);

    _euler.set(0.04 + airTuck * 0.12, 0, 0);
    bones.Spine.quaternion.setFromEuler(_euler);
    _euler.set(0.03, 0, 0);
    bones.UpperChest.quaternion.setFromEuler(_euler);

    // Legs & shoes naturally slightly bent beneath you, never detaching or disappearing underground
    _euler.set(-hipBend - flailL, -0.05, -0.05 - energy * 0.05);
    bones.LeftUpperLeg.quaternion.setFromEuler(_euler);
    _euler.set(0.18 + hipBend * 0.72 + Math.abs(flailL) * 0.35, 0, 0);
    bones.LeftLowerLeg.quaternion.setFromEuler(_euler);
    _euler.set(-0.1, 0, 0);
    bones.LeftFoot.quaternion.setFromEuler(_euler);

    _euler.set(-hipBend * 0.92 + flailR, 0.05, 0.05 + energy * 0.05);
    bones.RightUpperLeg.quaternion.setFromEuler(_euler);
    _euler.set(0.15 + hipBend * 0.68 + Math.abs(flailR) * 0.35, 0, 0);
    bones.RightLowerLeg.quaternion.setFromEuler(_euler);
    _euler.set(-0.1, 0, 0);
    bones.RightFoot.quaternion.setFromEuler(_euler);

    // Arms visible naturally at sides of chest for balance as you fall
    _euler.set(-0.46 - flailR * 0.38, 0.08, -0.34 - energy * 0.22);
    bones.LeftUpperArm.quaternion.setFromEuler(_euler);
    _euler.set(-0.56, 0, 0);
    bones.LeftLowerArm.quaternion.setFromEuler(_euler);

    _euler.set(-0.44 + flailL * 0.38, -0.08, 0.34 + energy * 0.22);
    bones.RightUpperArm.quaternion.setFromEuler(_euler);
    _euler.set(-0.56, 0, 0);
    bones.RightLowerArm.quaternion.setFromEuler(_euler);

    root.updateMatrixWorld(true);
  };

  const update: CharacterRig76Controller['update'] = (params) => {
    if (params.mode === 'hidden') {
      root.visible = false;
      prevMode = 'hidden';
      return;
    }

    root.visible = true;
    if (params.mode === 'first_person') {
      updateFirstPerson(params);
    } else if (params.mode === 'ragdoll') {
      updateRagdoll(params);
    } else {
      updateThirdPerson(params);
    }
    if (prevMode !== params.mode) {
      prevMode = params.mode;
    }
  };

  const setConfig = (next: CharacterConfig) => {
    currentConfig = cloneCharacterConfig(next);
    const oldBuilt = built;
    if (tpWeaponHolder.parent) {
      tpWeaponHolder.parent.remove(tpWeaponHolder);
    }
    root.remove(oldBuilt.group);
    oldBuilt.dispose();

    parts = buildRigParts(currentConfig);
    built = parts.built;
    bones = parts.bones;
    j = parts.j;
    hkL = parts.hkL;
    hkR = parts.hkR;
    flexAxisL = parts.flexAxisL;
    flexAxisR = parts.flexAxisR;
    thumbAxesL = parts.thumbAxesL;
    thumbAxesR = parts.thumbAxesR;
    thumbLadderAxesL = parts.thumbLadderAxesL;
    thumbLadderAxesR = parts.thumbLadderAxesR;
    handOffsetL = parts.handOffsetL;
    handOffsetR = parts.handOffsetR;
    qRestHandLInv = parts.qRestHandLInv;
    qMountGun = parts.qMountGun;
    qMountGunInv = parts.qMountGunInv;
    gunSeatOffset = parts.gunSeatOffset;
    qMountMelee = parts.qMountMelee;
    qMountMeleeInv = parts.qMountMeleeInv;
    meleeSeatOffset = parts.meleeSeatOffset;
    upperArmRestL = parts.upperArmRestL;
    lowerArmRestL = parts.lowerArmRestL;
    upperArmRestR = parts.upperArmRestR;
    lowerArmRestR = parts.lowerArmRestR;
    upperArmLenL = parts.upperArmLenL;
    lowerArmLenL = parts.lowerArmLenL;
    upperArmLenR = parts.upperArmLenR;
    lowerArmLenR = parts.lowerArmLenR;
    naturalHangAdduct = parts.naturalHangAdduct;
    baseLeftShoulderPos = bones.LeftShoulder.position.clone();
    baseRightShoulderPos = bones.RightShoulder.position.clone();
    bones.WeaponGripR.add(tpWeaponHolder);
    root.add(built.group);
  };

  const getMuzzleWorldPosition = (out = new THREE.Vector3()): THREE.Vector3 | null => {
    const muz = tpMuzzleSockets[activeThirdPersonWeapon as FirearmId];
    if (!muz) return null;
    root.updateMatrixWorld(true);
    return muz.getWorldPosition(out);
  };

  const getConfig = (): CharacterConfig => cloneCharacterConfig(currentConfig);

  const dispose = () => {
    built.dispose();
  };

  return {
    root,
    get built() {
      return built;
    },
    getConfig,
    setConfig,
    setThirdPersonWeapons,
    getMuzzleWorldPosition,
    update,
    dispose,
  };
}
