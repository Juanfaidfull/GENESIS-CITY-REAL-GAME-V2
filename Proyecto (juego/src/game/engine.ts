import * as THREE from 'three';
import { LightPool } from './lightPool';
import { applyWreckFade, wreckAlphaForAge, WRECK_FADE_SECONDS, WRECK_TOTAL_SECONDS } from './wreckFade';
import { buildGunShop, hangWeapons, isNearShop, SHOP_ORDER, SHOP_POS } from './gunShop';
import { createVendor } from './shopVendor';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  CAR_SPECS,
  GameAssetBundle,
  hydrateCarModel,
  loadGameAssets,
} from './assets';
import { SoundEngine } from './audio';
import { buildPrototypeBaseplate, getBaseplateZoneName, HELIPAD, PropMeshEntry } from './baseplate';
import {
  CAR_FLOOD_DEPTH,
  RIVER_BOUNDS,
  WaterSample,
  getRiverBedY,
  isPointInWater,
  resolveActorVsBuoy,
  sampleWaterSurface,
  stepCarWaterPhysics,
  stepPlayerWaterPhysics,
} from './water';
import { buildHarborAndRiver, HarborBuildResult } from './waterRender';
import {
  BOAT_HALF_L,
  BOAT_HALF_W,
  BoatInput,
  BoatLivery,
  BoatState,
  IDLE_BOAT_INPUT,
  applyBoatDamage,
  createBoatState,
  findPoliceBoatSpawn,
  isPlayerNearBoat,
  releaseBoatMooring,
  resolveBoatPair,
  shouldPursueWithPoliceBoat,
  stepBoatPhysics,
  stepPoliceBoatAI,
} from './boat';
import {
  BoatModel,
  applyBoatPose,
  clearBoatBulletHoles,
  createBoatShell,
  loadBoatGlb,
} from './boatModel';
import { CharacterRig76Controller, createCharacterRig76, GAIT_RAD_PER_M } from './characterRig76';
import type { CharacterConfig } from '../character/types';
import { isNearWardrobe, loadSavedHeroConfig, saveHeroConfig, WARDROBE_POS } from './wardrobe';
import {
  GROUND_BLOOD_POOL_COLOR,
  GROUND_BLOOD_POOL_LIFE_SEC,
  GROUND_BLOOD_POOL_MAX_OPACITY,
  MAX_GROUND_BLOOD_POOLS,
  MAX_MOBILE_GROUND_BLOOD_POOLS,
  MAX_MOBILE_POLICE_OFFICERS,
  OFFICER_CAR_HIT_BLOOD_PARTICLES,
  OFFICER_EXPLOSION_BLOOD_PARTICLES,
  OFFICER_HIT_BLOOD_PARTICLES,
  OFFICER_LETHAL_BLOOD_PARTICLES,
  OfficerHitZone,
  computeBloodPoolCluster,
  computeFallPitchSign,
  computeGroundBloodPoolOpacity,
  computeGroundBloodPoolScale,
  computeOfficerHitDamage,
  isBloodPoolAnimationSettled,
  isInstantKillZone,
  resolveDefaultMaxFps,
  shouldEmitWreckFire,
  shouldEmitWreckSmoke,
  shouldFreezeDeadOfficerRig,
  shouldMoveCorpse,
  shouldSpawnBloodPoolOnOfficerHit,
} from './goreRules';
import {
  OfficerCapsuleHit,
  officerHitPad,
  raycastOfficerCapsules,
} from './officerHitbox';
import {
  abandonHelicopter,
  applyHelicopterDamage,
  computePoliceHeliInput,
  computeTightHeliCollisionBox,
  createHelicopterState,
  HelicopterHitZone,
  HelicopterInput,
  HelicopterState,
  IDLE_HELI_INPUT,
  isPlayerNearHelicopter,
  POLICE_HELI_VARIANTS,
  stepHelicopterPhysics,
} from './helicopter';
import {
  applyHelicopterPose,
  applyPoliceLivery,
  clearHelicopterBulletHoles,
  createHelicopterShell,
  HelicopterModel,
  loadHelicopterGlb,
} from './helicopterModel';
import {
  attachPlayerToLadder,
  clampLadderCameraAngles,
  computeLadderFootWorldTargets,
  computeLadderHandWorldTargets,
  findClimbableLadder,
  getLadderFacingYaw,
  LADDER_MANTLE_DURATION,
  LADDER_MOUNT_DOWN_DURATION,
  LadderDef,
  stepLadderClimb,
} from './ladder';
import {
  BODY_SHOTS_TO_EXPLODE,
  BURN_FUSE,
  CAR_MAX_HEALTH,
  CarDamage,
  carDamageFactor,
  createCarDamage,
  flatCount,
  localDirXZ,
  localFromWorld,
  registerBlastDeformation,
  registerImpact,
  registerRoofCrush,
  ROOF_BURN_DELAY,
  tickCarDamage,
  TIRE_SHOTS_TO_POP,
} from './damage';
import {
  BulletImpactSystem,
  classifyPropSurface,
  classifyStaticBoxSurface,
  ImpactSurfaceType,
} from './impacts';
import {
  applyDents,
  applyTireState,
  ClimbGrip,
  createCarShell,
  createFirstPersonRagdollBody,
  createFirstPersonRig,
  FirstPersonRagdollBody,
  FirstPersonRig,
  PS2CarModel,
  worldToCameraLocal,
} from './models';
import {
  applyExplosionImpulse,
  applyImpulseToProp,
  CAR_HALF_L,
  CAR_HALF_W,
  CarContact,
  computeCarBottomOffset,
  computeFlatTireSag,
  DebrisPartKind,
  DebrisPieceState,
  DebrisScrapeEvent,
  findClimbableTarget,
  getPropEffectiveHalfH,
  initiateCarBurnMotion,
  isPlayerAtDriverDoor,
  PLAYER_EYE_HEIGHT,
  raycastAABB,
  raycastGround,
  resolveCarPair,
  SHELL_CASING_LIFETIME,
  ShellCasingState,
  stepCarPhysics,
  stepDebrisPhysics,
  stepDynamicProps,
  stepPlayerPhysics,
  stepShellCasingPhysics,
  triggerCarExplosionLaunch,
  triggerTireBlowout,
} from './physics';
import {
  computePoliceInput,
  createPoliceBrain,
  createPoliceCarState,
  findPoliceSpawn,
  PoliceBrain,
} from './police';
import {
  applyCopKillHeat,
  CoverCarObstacle,
  createPoliceOfficer,
  getSquadTargetsForLevel,
  hasPoliceLineOfSight,
  heatToWantedLevel,
  MAX_POLICE_HEAT,
  PoliceOfficerState,
  PoliceUniformTier,
  resolveOfficerCarCollision,
  stepPoliceOfficerAI,
  stepWantedEvasion,
  WANTED_THRESHOLDS,
} from './policeSquad';
import {
  computeExplosionPlayerImpulse,
  computeVehicleRagdollImpulse,
  createPlayerRagdollState,
  PlayerRagdollState,
  RAGDOLL_FALL_THRESHOLD,
  stepPlayerRagdoll,
  triggerPlayerRagdoll,
} from './ragdoll';
import {
  createGlassBulletHoleTexture,
  createMetalBulletHoleTexture,
  createShockwaveTexture,
  createSoftFlameTexture,
  createSoftSmokeTexture,
  DebrisGeometryCache,
} from './vfx';
import {
  DeadEyeState,
  createDeadEyeState,
  activateDeadEye,
  stepDeadEye,
} from './deadeye';
import { createPS2TextureBundle, TextureBundle } from './textures';
import {
  CarKind,
  CarState,
  FirearmId,
  GamePhase,
  HudSnapshot,
  InputSnapshot,
  isFirearmWeapon,
  PhysicsPropState,
  PlayerState,
  PoliceVariant,
  PoliceWeaponId,
  RadarSnapshot,
  StaticBox,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
  FIREARM_IDS,
} from './types';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
  gravityScale: number;
}

interface WorldCarSlot {
  id: string;
  kind: CarKind;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  state: CarState;
  model: PS2CarModel;
  damage: CarDamage;
  respawnTimer: number;
}

interface PoliceCarUnit {
  id: string;
  slotIdx: number;
  /** Un auto suelta a sus oficiales una sola vez; después se queda vacío */
  dismountedOnce: boolean;
  car: CarState;
  brain: PoliceBrain;
  damage: CarDamage;
  variant: PoliceVariant;
  dismounted: boolean;
  dismountCooldown: number;
}

interface PoliceHeliUnit {
  state: HelicopterState;
  model: HelicopterModel;
}

interface WorldBoatSlot {
  id: string;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  livery: BoatLivery;
  displayName: string;
  boat: BoatState;
  model: BoatModel;
  respawnTimer: number;
}

interface PoliceBoatUnit {
  boat: BoatState;
  model: BoatModel;
  fireCooldown: number;
  burstLeft: number;
  burstTimer: number;
}

const CIVILIAN_BOAT_SPAWNS: ReadonlyArray<{
  id: string;
  x: number;
  z: number;
  yaw: number;
  livery: BoatLivery;
  displayName: string;
}> = [
  {
    id: 'boat-pier-sport',
    x: 83.9,
    z: 28.0,
    yaw: Math.PI,
    livery: 'civilian_sport',
    displayName: 'Lancha Deportiva',
  },
  {
    id: 'boat-ramp-offshore',
    x: 83.5,
    z: -3.0,
    yaw: 0,
    livery: 'civilian_teal',
    displayName: 'Lancha Offshore',
  },
];

interface PoliceOfficerSlot {
  state: PoliceOfficerState | null;
  rig: CharacterRig76Controller | null;
  builtTier?: PoliceUniformTier;
  /** Segundos hasta que cae un oficial herido de bala en el cuerpo (0 = no pendiente) */
  deathDelay?: number;
}

interface BloodPoolSlot {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  target: number;
  delaySec: number;
  spreadSec: number;
}

interface DroppedWeaponSlot {
  active: boolean;
  weapon: PoliceWeaponId | null;
  root: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  vYaw: number;
  bounced: boolean;
  age: number;
}

interface OfficerRayHit {
  slotIdx: number;
  officer: PoliceOfficerState;
  dist: number;
  pointX: number;
  pointY: number;
  pointZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  isHeadshot: boolean;
  hitZone: OfficerHitZone;
  /** Dirección horizontal del disparo (para el empujón físico al oficial). */
  dirX: number;
  dirZ: number;
}

interface BulletTracerSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  speed: number;
  life: number;
  maxLife: number;
}

// Velocidad máxima por modelo, en km/h tal como los muestra el HUD (×3.8).
const CAR_TOP_SPEED_KMH: Record<CarKind, number> = {
  tristar: 101, // deportivo
  beatall: 85, // camaro
  hilux: 90, // guagua toyota
  landyroamer: 92, // 4x4 con goma de repuesto
  police_car: 101,
  police_pickup: 101,
};
const hudKmhToMs = (kmh: number): number => kmh / 3.8;

const CIVILIAN_SPAWNS: Array<{ kind: CarKind; x: number; z: number; yaw: number }> = [
  { kind: 'tristar', x: 5.8, z: 16.5, yaw: 0.14 },
  { kind: 'hilux', x: -4.8, z: 22.0, yaw: -0.3 },
  { kind: 'landyroamer', x: 10.6, z: 25.5, yaw: 0.42 },
  { kind: 'beatall', x: 6.2, z: 33.5, yaw: -0.2 },
  { kind: 'landyroamer', x: 74.0, z: -65.0, yaw: 0.0 },
  { kind: 'hilux', x: 74.0, z: -85.0, yaw: 0.0 },
  { kind: 'tristar', x: -90.0, z: -30.0, yaw: -1.57 },
  { kind: 'beatall', x: -90.0, z: 5.0, yaw: -1.57 },
];

const CAR_DEBRIS_PAINT_FALLBACK: Record<CarKind, number> = {
  tristar: 0x2c66c4,
  beatall: 0xd4962a,
  landyroamer: 0x9b8054,
  hilux: 0xb92b27,
  police_car: 0x162447,
  police_pickup: 0x1a263e,
};

const WHEEL_CENTERS: Array<[number, number]> = [
  [-0.96, -1.36],
  [0.96, -1.36],
  [-0.96, 1.36],
  [0.96, 1.36],
];

const IDLE_CAR_INPUT: InputSnapshot = {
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

interface CarRayHit {
  who: 'civil' | 'police';
  slotIndex: number;
  car: CarState;
  kind: 'body' | 'wheel';
  index: number;
  dist: number;
  pointX: number;
  pointY: number;
  pointZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  isGlass?: boolean;
}

const MAX_PARTICLES = 140;
const MAX_FIRE = 120;
const NO_WATER_STATE = {
  inWater: false,
  swimming: false,
  depth: 0,
  enteredNow: false,
  splashedNow: false,
  splashStrength: 0,
  surfaceY: 0,
  tideOffset: 0,
  waveNormalX: 0,
  waveNormalZ: 0,
};
const MAX_SMOKE = 100;
const MAX_CASINGS = 40;
const MAX_TRACERS = 28;
const MAX_POLICE_CARS = 5;
const BODY_DESPAWN_SEC = 90;
const BODY_FORCE_DESPAWN_SEC = 180;
const MAX_POLICE_HELIS = 2;
const MAX_POLICE_OFFICERS = 10;
const MAX_DROPPED_WEAPONS = 8;
const FIRE_LIGHT_COUNT = 3;

interface FlameSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  sizeStart: number;
  sizeEnd: number;
  rot: number;
  rotSpeed: number;
  hot: number; // 0 = deep orange/red, 1 = white-yellow core
}

interface SmokeSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  sizeStart: number;
  sizeEnd: number;
  rot: number;
  rotSpeed: number;
  shade: number; // 0.08 = dark soot, 0.65 = steam/light gray
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _wheelWorldPos = new THREE.Vector3();
const _carPivotCenter = new THREE.Vector3(0, 0.72, 0);
const _carPivotRot = new THREE.Vector3();
const _carRotQuat = new THREE.Quaternion();
const _carRotEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _bodyPivotCenter = new THREE.Vector3(0, 0.42, 0);
const _bodyPivotRot = new THREE.Vector3();
const _bodyRotQuat = new THREE.Quaternion();
const _bodyRotEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _strutAnchorLocal = new THREE.Vector3();
const _strutDir = new THREE.Vector3();
const _upAxisY = new THREE.Vector3(0, 1, 0);
const MAX_FPS_KEY = 'genesis.maxFps';

function readSavedMaxFps(isMobile: boolean): 30 | 60 {
  try {
    return resolveDefaultMaxFps(localStorage.getItem(MAX_FPS_KEY), isMobile);
  } catch {
    return resolveDefaultMaxFps(null, isMobile);
  }
}

const _shadowFlatQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const _fireColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createParkedCarState(x: number, z: number, yaw: number, topSpeed: number): CarState {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vz: 0,
    vy: 0,
    grounded: true,
    airTime: 0,
    yaw,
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
    pitchAngle: 0,
    rollAngle: 0,
    pitchRate: 0,
    rollRate: 0,
    yawRate: 0,
    onRoof: false,
    roofCrush: 0,
    burnActive: false,
    burnRollAngle: 0,
    burnRollTarget: 0,
    burnRollRate: 0,
    burnPitchTarget: 0,
    flipCount: 0,
    topSpeed,
  };
}

/** Largo de un ciclo completo de marcha (dos pasos) al caminar y al correr, en metros. */
const WALK_CYCLE_M = 3.4;
const RUN_CYCLE_M = 5.4;
/** Un ciclo de piernas equivale a 2π/GAIT_RAD_PER_M unidades de gaitDist. */
const GAIT_UNITS_PER_CYCLE = (Math.PI * 2) / GAIT_RAD_PER_M;

export class SandboxEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private lastHud: HudSnapshot | null = null;
  private lightPool!: LightPool;
  private staticLights: THREE.PointLight[] = [];
  private maxFps = 60;
  private owned = new Set<WeaponId>(['fists']);
  private gunShop!: THREE.Group;
  private vendor!: ReturnType<typeof createVendor>;
  public onOpenShop?: () => void;
  /** Puestos de las armas en la armería (se llena al cargar el mundo). */
  private shopSlots: Array<{ id: WeaponId; slot: THREE.Group }> = [];
  /** -1 = la cámara sigue al jugador; >=0 = la vista de armería está activa en ese arma. */
  private shopView = -1;
  private shopExiting = false;
  /** Pose de la cámara del jugador justo antes de entrar a la armería (para volver a ella al salir). */
  private shopSavedPose: { p: THREE.Vector3; q: THREE.Quaternion; fov: number } | null = null;
  /** Transición de cámara (entrar, cambiar de arma o salir). Curva fija: sin mezclar interpolaciones. */
  private shopTween: {
    fromP: THREE.Vector3;
    fromQ: THREE.Quaternion;
    fromFov: number;
    toP: THREE.Vector3;
    toQ: THREE.Quaternion;
    toFov: number;
    t: number;
    dur: number;
    exit: boolean;
  } | null = null;

  /** Pose fija frente a un arma: cámara un poco abajo del puesto y mirando recto al arma. */
  private shopPoseFor(index: number): { p: THREE.Vector3; q: THREE.Quaternion; fov: number } {
    const entry = this.shopSlots[index];
    this.gunShop.updateMatrixWorld(true);
    const target = new THREE.Vector3();
    entry.slot.getWorldPosition(target);
    const p = new THREE.Vector3(target.x, target.y - 0.02, target.z + 0.95);
    const probe = new THREE.PerspectiveCamera();
    probe.position.copy(p);
    probe.lookAt(target);
    return { p, q: probe.quaternion.clone(), fov: 40 };
  }

  private startShopTween(toP: THREE.Vector3, toQ: THREE.Quaternion, toFov: number, dur: number, exit: boolean): void {
    this.shopTween = {
      fromP: this.camera.position.clone(),
      fromQ: this.camera.quaternion.clone(),
      fromFov: this.camera.fov,
      toP,
      toQ,
      toFov,
      t: 0,
      dur,
      exit,
    };
  }

  /** La UI de la armería elige el arma (índice en SHOP_ORDER), o -1 para salir. */
  public setShopView(index: number): void {
    if (index < 0) {
      // Salir: la cámara vuelve a la pose del jugador y recién ahí se libera el control.
      if (this.shopView < 0 || this.shopExiting) return;
      this.shopExiting = true;
      const back = this.shopSavedPose ?? {
        p: this.camera.position.clone(),
        q: this.camera.quaternion.clone(),
        fov: this.camera.fov,
      };
      this.startShopTween(back.p, back.q, back.fov, 0.42, true);
      this.resetTouchInput();
      return;
    }
    if (this.shopSlots.length === 0 || this.shopExiting) return;
    const next = Math.max(0, Math.min(this.shopSlots.length - 1, index));
    const pose = this.shopPoseFor(next);
    if (this.shopView < 0) {
      // Entrar: guardar la pose del jugador y ocultar vendedor y manos.
      this.shopSavedPose = {
        p: this.camera.position.clone(),
        q: this.camera.quaternion.clone(),
        fov: this.camera.fov,
      };
      this.vendor.group.visible = false;
      this.fpRig.root.visible = false;
      this.shopView = next;
      this.startShopTween(pose.p, pose.q, pose.fov, 0.55, false);
    } else if (next !== this.shopView) {
      // Cambiar de arma: viaje corto y suave hacia el nuevo puesto.
      this.shopView = next;
      this.startShopTween(pose.p, pose.q, pose.fov, 0.38, false);
    }
    this.resetTouchInput();
  }

  private restoreShopScene(): void {
    this.vendor.group.visible = true;
    this.fpRig.root.visible = !this.player.inCar;
    this.shopView = -1;
    this.shopExiting = false;
    this.shopTween = null;
  }

  /** Dentro de la armería no se ven las manos ni el cuerpo del personaje; el mundo sigue igual. */
  private applyShopIsolation(): void {
    this.fpRig.root.visible = false;
    this.characterRig76.root.visible = false;
  }

  private updateShopCamera(dt: number): void {
    const tw = this.shopTween;
    if (tw) {
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      // easeInOutCubic: arranca suave, frena suave.
      const e = tw.t < 0.5 ? 4 * tw.t * tw.t * tw.t : 1 - Math.pow(-2 * tw.t + 2, 3) / 2;
      this.camera.position.lerpVectors(tw.fromP, tw.toP, e);
      this.camera.quaternion.slerpQuaternions(tw.fromQ, tw.toQ, e);
      this.camera.fov = tw.fromFov + (tw.toFov - tw.fromFov) * e;
      this.camera.updateProjectionMatrix();
      if (tw.t >= 1) {
        this.shopTween = null;
        if (tw.exit) this.restoreShopScene();
      }
      return;
    }
    if (this.shopView < 0) return;
    // Quieta frente al arma: pose exacta, sin interpolaciones que vibren.
    const pose = this.shopPoseFor(this.shopView);
    this.camera.position.copy(pose.p);
    this.camera.quaternion.copy(pose.q);
    if (Math.abs(this.camera.fov - pose.fov) > 0.01) {
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
    }
  }
  private nextFrameAt = 0;
  private onToggleWeaponWheel?: () => void;
  private onToggleWardrobe?: () => void;
  private wheelOpen = false;
  private wheelCloseGraceUntil = 0;
  private wardrobeOpen = false;
  private wardrobeCloseGraceUntil = 0;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private envTexture: THREE.Texture | null = null;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureBundle;
  private assetBundle: GameAssetBundle | null = null;
  private assetsLoaded = false;
  private sound: SoundEngine;

  private fpRig: FirstPersonRig;
  private characterRig76: CharacterRig76Controller;
  private fpRagdollBody: FirstPersonRagdollBody;
  private ragdoll: PlayerRagdollState = createPlayerRagdollState();
  private ragdollTime = 0;
  private worldCars: WorldCarSlot[] = [];
  private activeCarIndex = 0;

  private policeCarShells: Array<{ carModel: PS2CarModel; pickupModel: PS2CarModel }> = [];
  private policeCarUnits: PoliceCarUnit[] = [];
  private policeOfficerSlots: PoliceOfficerSlot[] = [];
  private droppedWeapons: DroppedWeaponSlot[] = [];
  private droppedWeaponCursor = 0;
  private policeSpawnCounter = 0;
  private nextOfficerId = 1;
  private policeHeat = 0;
  private lastCrimeAt = 0;
  private killFlashCount = 0;
  private carHitAt = new WeakMap<object, number>();
  /** Tamaño local del cuerpo del helicóptero (sin hélices) y su caja de colisión en el mundo */
  private heliLocal: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number } | null = null;
  private heliCollider: StaticBox | null = null;
  private heliProxy: CarState | null = null;
  private bloodPools: BloodPoolSlot[] = [];
  private bloodPoolCursor = 0;
  private bloodPoolTex: THREE.CanvasTexture | null = null;
  private officerMuzzleScratch = new THREE.Vector3();
  private lastPlayerActionAt = -1e9;
  /** Parpadeo gris solo si el jugador acaba de disparar, pegar o explotar algo */
  private lastFlashAt = -1e9;
  private flashIfPlayer(): void {
    const now = performance.now();
    if (now - this.lastPlayerActionAt > 1500) return;
    if (now - this.lastFlashAt < 900) return; // nunca dos parpadeos seguidos
    this.lastFlashAt = now;
    this.killFlashCount += 1;
  }
  private policeDispatchTimer = -1;
  private officerReinforceTimer = 0;
  private policeKnockCd = 0;
  private policeLightTime = 0;
  private wantedEvadeTimer = 0;
  private wantedEvading = false;
  private playerDamageFlash = 0;
  private playerHitStreak = 0;
  private playerHitResetTimer = 0;
  private maxAniso = 2;

  private debris: Array<{
    obj: THREE.Object3D;
    state: DebrisPieceState;
    wreckId: number;
  }> = [];
  private nextWreckId = 1;
  private wreckGroups = new Map<
    number,
    { mats: THREE.MeshStandardMaterial[]; life: number; maxLife: number; fadeDuration: number; isFading: boolean }
  >();
  private bulletHoleGeo = new THREE.PlaneGeometry(1, 1);
  private metalHoleTex: THREE.CanvasTexture;
  private glassHoleTex: THREE.CanvasTexture;
  private metalHoleMat: THREE.MeshBasicMaterial;
  private glassHoleMat: THREE.MeshBasicMaterial;
  private carRaycaster = new THREE.Raycaster();
  private officerBoneScratch = new THREE.Vector3();
  private aimDirScratch = new THREE.Vector3();
  private muzzleScratch = new THREE.Vector3();
  private lastRayOrigin = new THREE.Vector3();
  private lastRayDir = new THREE.Vector3();
  private staticBoxes: StaticBox[] = [];
  private harbor!: HarborBuildResult;
  private playerInWater = false;
  private playerSwimming = false;
  private playerSwimPhase = 0;
  private playerSwimRippleTimer = 0;
  private swimWaveNormX = 0;
  private swimWaveNormZ = 0;
  private swimJumpingUp = false;
  private carWaterSplashTimer = 0;
  private buoyHitCooldown = 0;
  private ladders: LadderDef[] = [];
  private dynamicProps: PhysicsPropState[] = [];
  private propMeshes = new Map<string, PropMeshEntry>();
  private texturesLoaded = false;
  private deadEyeState: DeadEyeState = createDeadEyeState();

  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private hadActiveParticles = false;

  private fireMesh: THREE.InstancedMesh;
  private fireTex: THREE.CanvasTexture;
  private flames: FlameSlot[] = [];
  private fireCursor = 0;
  private hadActiveFire = false;

  private smokeMesh: THREE.InstancedMesh;
  private smokeTex: THREE.CanvasTexture;
  private smokePuffs: SmokeSlot[] = [];
  private smokeCursor = 0;
  private hadActiveSmoke = false;

  private shockwaveMesh: THREE.Mesh;
  private shockwaveTex: THREE.CanvasTexture;
  private shockwaveTimer = 0;
  private shockwaveDuration = 0.42;

  private casingMesh: THREE.InstancedMesh;
  private shellCasings: ShellCasingState[] = [];
  private casingCursor = 0;
  private hadActiveCasings = false;

  private tracerMesh: THREE.InstancedMesh;
  private tracers: BulletTracerSlot[] = [];
  private tracerCursor = 0;
  private hadActiveTracers = false;

  private impactSystem: BulletImpactSystem;
  private solidCarsScratch: CarState[] = [];
  private extraCarsScratch: CarState[] = [];
  private debrisStatesScratch: DebrisPieceState[] = [];
  private debrisScrapesScratch: DebrisScrapeEvent[] = [];
  private carRayCandsScratch: Array<{ who: 'civil' | 'police'; slotIndex: number; car: CarState }> = [];
  private sharedDebrisGeo = new THREE.BoxGeometry(1, 1, 1);
  private sharedDebrisMats = new Map<number, THREE.MeshStandardMaterial>();
  private debrisCache = new DebrisGeometryCache();
  private sharedGlassMat = new THREE.MeshStandardMaterial({
    color: 0x8fb8d0,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.62,
  });

  private carEntryTimer = 0;
  private carEntryDuration = 0.42;
  private carEntryStartPos = new THREE.Vector3();
  private carEntryStartLook = new THREE.Vector3();

  private heliState: HelicopterState = createHelicopterState(HELIPAD.x, HELIPAD.topY, HELIPAD.z, Math.PI);
  private heliModel!: HelicopterModel;
  private policeHeliModels: HelicopterModel[] = [];
  private policeHeliUnits: PoliceHeliUnit[] = [];
  private policeHeliVariantIdx = 0;
  private policeSearchX = 0;
  private policeSearchZ = 0;
  private policeSearchRadius = 40;
  private heliAlarmPlayed = false;
  private inHeli = false;
  private heliLookYawOffset = 0;
  private heliLookPitchOffset = 0;
  private heliEntryTimer = 0;
  private heliEntryDuration = 0.5;
  private heliEntryStartPos = new THREE.Vector3();
  private heliEntryStartLook = new THREE.Vector3();

  private worldBoats: WorldBoatSlot[] = [];
  private activeBoatIndex = 0;
  private inBoat = false;
  private boatLookYawOffset = 0;
  private boatLookPitchOffset = 0;
  private boatEntryTimer = 0;
  private boatEntryDuration = 0.45;
  private boatEntryStartPos = new THREE.Vector3();
  private boatEntryStartLook = new THREE.Vector3();
  private boatWakeSplashTimer = 0;
  private policeBoatModel!: BoatModel;
  private policeBoatUnit: PoliceBoatUnit | null = null;
  private policeBoatPursuitGrace = 0;
  private policeBoatRespawnTimer = 0;
  private boatWaterScratch: WaterSample = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };

  private muzzleLight: THREE.PointLight;
  private explosionLight: THREE.PointLight;
  private explosionLightTimer = 0;
  private explosionLightDuration = 0.42;
  private fireLights: THREE.PointLight[] = [];
  private vfxTime = 0;
  private roofScrapeSoundCd = 0;

  private phase: GamePhase = 'title';
  private weaponId: WeaponId = 'fists';
  private ammoByWeapon: Record<FirearmId, number> = {
    pistol: WEAPONS.pistol.magSize,
    revolver: WEAPONS.revolver.magSize,
    smg: WEAPONS.smg.magSize,
    shotgun: WEAPONS.shotgun.magSize,
    rifle: WEAPONS.rifle.magSize,
    sniper: WEAPONS.sniper.magSize,
  };
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.15;
  private attackCooldown = 0;
  private attackAnimTimer = -1;
  private attackAnimDuration = 0.3;
  private attackHitTriggered = false;
  private attackSide = 0;
  private recoilKick = 0;
  private muzzleTimer = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private hitsCount = 0;
  private explosionsCount = 0;
  private footstepDistAccum = 0;
  /** Fase de marcha: avanza según el largo de paso real, así piernas, cabeza y pasos van a la misma velocidad. */
  private gaitDist = 0;
  /** 0..1 suavizado del deslizamiento (cámara y cuerpo). */
  private slideBlend = 0;
  /** Enfriamiento al cambiar de arma: la animación de equipar tarda ~0.24 s; no se puede acelerar con spam. */
  private weaponSwitchTimer = 0;
  /** Impulsos suaves de cámara al empezar (hundimiento) y al terminar (rebote). Sin temblor. */
  private slideKick = 0;
  private slideRecover = 0;
  private lastGaitWalkDist = 0;
  private tourAngle = 0;
  private swayX = 0;
  private swayY = 0;

  private player: PlayerState;

  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseDown = false;
  private rightMouseDown = false;
  private mouseJustPressed = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private pointerLocked = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchHeld = new Set<string>();
  private touchJustPressed = new Set<string>();
  private carLookYawOffset = 0;
  private lastIsSprinting = false;
  private lastIsAiming = false;
  private aimToggled = false;
  private pointerLockGraceUntil = 0;

  private frameId = 0;
  private isTimeoutId = false;
  private disposed = false;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private renderCount = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    autostart = false,
    onToggleWeaponWheel?: () => void,
    onToggleWardrobe?: () => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onToggleWeaponWheel = onToggleWeaponWheel;
    this.onToggleWardrobe = onToggleWardrobe;
    this.sound = new SoundEngine();

    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || /Mobi|Android|iPhone/i.test(navigator.userAgent));
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile,
      powerPreference: this.isMobile ? 'low-power' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(
      this.isSoftwareGl || this.isMobile ? 1 : Math.min(window.devicePixelRatio, 1.5)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isMobile;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xcad7e3);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xcad7e3, 0.0036);

    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.06, 360);
    this.scene.add(this.camera);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envTexture;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xdff0ff, 0x454a54, 0.68);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d9, 1.38);
    sun.position.set(48, 62, 34);
    if (!this.isSoftwareGl && !this.isMobile) {
      sun.castShadow = true;
      const shadowSize = 512;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      const d = 68;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.camera.near = 4;
      sun.shadow.camera.far = 180;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xc2dcff, 0.32);
    rim.position.set(-42, 24, -36);
    this.scene.add(rim);

    const rawAniso = this.renderer.capabilities.getMaxAnisotropy();
    const maxAniso = this.isSoftwareGl ? 1 : this.isMobile ? Math.min(2, rawAniso) : Math.min(4, rawAniso);
    this.maxAniso = maxAniso;
    this.textures = createPS2TextureBundle(maxAniso);
    this.textures.readyPromise.then(() => {
      this.texturesLoaded = true;
    });

    const world = buildPrototypeBaseplate(this.scene, this.textures);
    this.staticBoxes = world.staticBoxes;
    this.ladders = world.ladders;
    this.dynamicProps = world.dynamicProps;
    this.propMeshes = world.propMeshes;
    this.harbor = buildHarborAndRiver(this.scene, this.textures, this.isMobile);
    for (const hb of this.harbor.staticBoxes) this.staticBoxes.push(hb);
    this.gunShop = buildGunShop(this.scene, this.staticBoxes);
    this.vendor = createVendor();
    this.vendor.place(-1.17); // pies en el piso, espalda contra la pared
    this.gunShop.add(this.vendor.group);

    this.fpRig = createFirstPersonRig();
    this.fpRig.setArmMeshesVisible(false);
    this.camera.add(this.fpRig.root);
    this.characterRig76 = createCharacterRig76({
      isMobile: this.isMobile,
      anisotropy: maxAniso,
      initialConfig: loadSavedHeroConfig(),
    });
    this.characterRig76.root.visible = false;
    this.scene.add(this.characterRig76.root);
    this.fpRagdollBody = createFirstPersonRagdollBody();
    this.scene.add(this.fpRagdollBody.root);

    // Spawn all civilian car shells & up to 3 police vehicle shell pairs
    this.worldCars = CIVILIAN_SPAWNS.map((sp, idx) => {
      const shell = createCarShell(this.textures.contactShadow);
      shell.root.visible = false;
      this.scene.add(shell.root);
      return {
        id: `car-${sp.kind}-${idx}`,
        kind: sp.kind,
        spawnX: sp.x,
        spawnZ: sp.z,
        spawnYaw: sp.yaw,
        state: createParkedCarState(sp.x, sp.z, sp.yaw, hudKmhToMs(CAR_TOP_SPEED_KMH[sp.kind])),
        model: shell,
        damage: createCarDamage(),
        respawnTimer: 0,
      };
    });

    for (let i = 0; i < MAX_POLICE_CARS; i++) {
      const carModel = createCarShell(this.textures.contactShadow);
      carModel.root.visible = false;
      this.scene.add(carModel.root);
      const pickupModel = createCarShell(this.textures.contactShadow);
      pickupModel.root.visible = false;
      this.scene.add(pickupModel.root);
      this.policeCarShells.push({ carModel, pickupModel });
    }

    const officerCap = this.isMobile ? MAX_MOBILE_POLICE_OFFICERS : MAX_POLICE_OFFICERS;
    for (let i = 0; i < officerCap; i++) {
      this.policeOfficerSlots.push({ state: null, rig: null });
    }
    this.initBloodPools();
    for (let i = 0; i < MAX_DROPPED_WEAPONS; i++) {
      const root = new THREE.Group();
      root.visible = false;
      this.scene.add(root);
      this.droppedWeapons.push({
        active: false,
        weapon: null,
        root,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: 0,
        pitch: 0,
        roll: Math.PI * 0.5,
        vYaw: 0,
        bounced: false,
        age: 0,
      });
    }

    // Spawn parked helicopter on the helipad and load its GLB model asynchronously
    this.heliModel = createHelicopterShell(this.textures.contactShadow);
    applyHelicopterPose(this.heliModel, this.heliState, 0);
    this.scene.add(this.heliModel.root);
    loadHelicopterGlb(this.heliModel).then(() => {
      if (this.disposed) return;
      applyHelicopterPose(this.heliModel, this.heliState, this.vfxTime);
      // Medir el cuerpo del helicóptero (sin hélices) para su caja de colisión
      const r = this.heliModel.root;
      const savedPos = r.position.clone();
      const savedRot = r.rotation.clone();
      r.position.set(0, 0, 0);
      r.rotation.set(0, 0, 0);
      r.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(this.heliModel.glbGroup);
      r.position.copy(savedPos);
      r.rotation.copy(savedRot);
      r.updateMatrixWorld(true);
      if (Number.isFinite(b.min.x) && Number.isFinite(b.max.x)) {
        this.heliLocal = computeTightHeliCollisionBox({
          minX: b.min.x,
          maxX: b.max.x,
          minY: b.min.y,
          maxY: b.max.y,
          minZ: b.min.z,
          maxZ: b.max.z,
        });
        this.heliCollider = { id: 'player-heli', minX: 0, maxX: 0, minY: -100, maxY: -99, minZ: 0, maxZ: 0, climbable: false };
        this.staticBoxes.push(this.heliCollider);
      }
    });

    // Up to 2 police helicopter shells (4 liveries swapped dynamically on spawn)
    for (let i = 0; i < MAX_POLICE_HELIS; i++) {
      const hm = createHelicopterShell(this.textures.contactShadow, i === 0 ? 'bw' : 'blue');
      hm.root.visible = false;
      this.scene.add(hm.root);
      this.policeHeliModels.push(hm);
      loadHelicopterGlb(hm).then(() => {
        if (this.disposed) return;
        const unit = this.policeHeliUnits.find((u) => u.model === hm);
        if (unit) {
          applyPoliceLivery(hm, unit.state.policeVariant ?? 'bw');
          applyHelicopterPose(hm, unit.state, this.vfxTime);
        }
      });
    }

    // Spawn civilian boats docked at the Harbor Pier & Boat Launch Ramp + preload Blue Police Pursuit Boat
    this.worldBoats = CIVILIAN_BOAT_SPAWNS.map((sp) => {
      const boat = createBoatState(sp.id, sp.x, sp.z, sp.yaw, {
        livery: sp.livery,
        displayName: sp.displayName,
        isPolice: false,
        moored: true,
      });
      const model = createBoatShell(sp.livery);
      applyBoatPose(model, boat, 0);
      this.scene.add(model.root);
      loadBoatGlb(model).then(() => {
        if (!this.disposed) {
          applyBoatPose(model, boat, this.vfxTime);
        }
      });
      return {
        id: sp.id,
        spawnX: sp.x,
        spawnZ: sp.z,
        spawnYaw: sp.yaw,
        livery: sp.livery,
        displayName: sp.displayName,
        boat,
        model,
        respawnTimer: 0,
      };
    });

    this.policeBoatModel = createBoatShell('police_blue');
    this.policeBoatModel.root.visible = false;
    this.scene.add(this.policeBoatModel.root);
    loadBoatGlb(this.policeBoatModel).then(() => {
      if (!this.disposed && this.policeBoatUnit) {
        applyBoatPose(this.policeBoatModel, this.policeBoatUnit.boat, this.vfxTime);
      }
    });

    // Load 3D OBJ/FBX weapon and car assets
    loadGameAssets()
      .then((bundle) => {
        if (this.disposed) return;
        this.assetBundle = bundle;
        this.fpRig.setFirearmTemplates(bundle.weapons);
        this.characterRig76.setThirdPersonWeapons(
          this.fpRig.batMesh,
          this.fpRig.crowbarMesh,
          bundle.weapons
        );
        for (const slot of this.policeOfficerSlots) {
          if (slot.rig) {
            slot.rig.setThirdPersonWeapons(
              this.fpRig.batMesh,
              this.fpRig.crowbarMesh,
              bundle.weapons
            );
          }
        }
        this.fpRig.setActiveWeapon(this.weaponId);
        {
          const shopMeshes: Record<string, THREE.Object3D> = {
            bat: this.fpRig.batMesh,
            crowbar: this.fpRig.crowbarMesh,
          };
          for (const fid of FIREARM_IDS) shopMeshes[fid] = bundle.weapons[fid].group;
          const slots = hangWeapons(this.gunShop, SHOP_ORDER.map((id) => shopMeshes[id]));
          this.shopSlots = SHOP_ORDER.map((id, i) => ({ id, slot: slots[i] }));
        }

        for (const slot of this.worldCars) {
          hydrateCarModel(slot.model, bundle, slot.kind);
          this.syncCarModelMetrics(slot.model, slot.state);
          slot.model.root.visible = !slot.damage.destroyed;
          this.applyCarPose(slot.model, slot.state, slot.damage.flat);
        }

        for (const pair of this.policeCarShells) {
          hydrateCarModel(pair.carModel, bundle, 'police_car');
          hydrateCarModel(pair.pickupModel, bundle, 'police_pickup');
        }
        this.assetsLoaded = true;
        // Compila los shaders de autos y policía ahora, no en mitad de la partida
        if (!this.isSoftwareGl) {
          this.updateRenderBudget();
          this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
        }
      })
      .catch(() => {
        this.assetsLoaded = true;
      });

    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 6);
    this.muzzleLight.position.set(0.15, -0.1, -0.5);
    this.camera.add(this.muzzleLight);

    this.explosionLight = new THREE.PointLight(0xff8a2b, 0, 28, 1.5);
    this.scene.add(this.explosionLight);

    for (let i = 0; i < FIRE_LIGHT_COUNT; i++) {
      const fl = new THREE.PointLight(0xff6b1a, 0, 15, 1.6);
      fl.visible = false;
      this.scene.add(fl);
      this.fireLights.push(fl);
    }

    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0, y: -50, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
        size: 0.01,
        r: 1, g: 1, b: 1,
        gravityScale: 1,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setRGB(1, 1, 1));
    }
    this.particleMesh.computeBoundingSphere();
    this.particleMesh.visible = false;
    this.scene.add(this.particleMesh);

    // Volumetric soft billboard fire pool (additive glow for intense live flames & fireballs)
    this.fireTex = createSoftFlameTexture();
    const fireGeo = new THREE.PlaneGeometry(1, 1);
    const fireMat = new THREE.MeshBasicMaterial({
      map: this.fireTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      opacity: 0.94,
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.fireMesh = new THREE.InstancedMesh(fireGeo, fireMat, MAX_FIRE);
    this.fireMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fireMesh.frustumCulled = false;
    this.fireMesh.renderOrder = 12;
    for (let i = 0; i < MAX_FIRE; i++) {
      this.flames.push({
        active: false,
        x: 0, y: -50, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
        sizeStart: 0.5, sizeEnd: 1,
        rot: 0, rotSpeed: 0,
        hot: 0.5,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.fireMesh.setMatrixAt(i, _dummy.matrix);
      this.fireMesh.setColorAt(i, _color.setRGB(1, 0.5, 0.1));
    }
    this.fireMesh.computeBoundingSphere();
    this.fireMesh.visible = false;
    this.scene.add(this.fireMesh);

    // Billowing soot smoke pool (alpha blended soft puffs)
    this.smokeTex = createSoftSmokeTexture();
    const smokeGeo = new THREE.PlaneGeometry(1, 1);
    const smokeMat = new THREE.MeshBasicMaterial({
      map: this.smokeTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
    this.smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.renderOrder = 10;
    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokePuffs.push({
        active: false,
        x: 0, y: -50, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
        sizeStart: 0.6, sizeEnd: 2.0,
        rot: 0, rotSpeed: 0,
        shade: 0.18,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
      this.smokeMesh.setColorAt(i, _color.setRGB(0.18, 0.18, 0.2));
    }
    this.smokeMesh.computeBoundingSphere();
    this.smokeMesh.visible = false;
    this.scene.add(this.smokeMesh);

    this.metalHoleTex = createMetalBulletHoleTexture();
    this.glassHoleTex = createGlassBulletHoleTexture();
    this.metalHoleMat = new THREE.MeshBasicMaterial({
      map: this.metalHoleTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    this.glassHoleMat = new THREE.MeshBasicMaterial({
      map: this.glassHoleTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });

    // Expanding ground blast shockwave ring
    this.shockwaveTex = createShockwaveTexture();
    this.shockwaveMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: this.shockwaveTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    this.shockwaveMesh.rotation.x = -Math.PI / 2;
    this.shockwaveMesh.visible = false;
    this.shockwaveMesh.renderOrder = 11;
    this.scene.add(this.shockwaveMesh);

    const casingGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 6);
    const casingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.72,
    });
    this.casingMesh = new THREE.InstancedMesh(casingGeo, casingMat, MAX_CASINGS);
    this.casingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.casingMesh.frustumCulled = false;
    for (let i = 0; i < MAX_CASINGS; i++) {
      this.shellCasings.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        sx: 0,
        sy: 0,
        sz: 0,
        life: 0,
        isShotgunHull: false,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.casingMesh.setMatrixAt(i, _dummy.matrix);
      this.casingMesh.setColorAt(i, _color.setHex(0xe2b144));
    }
    this.casingMesh.computeBoundingSphere();
    this.casingMesh.visible = false;
    this.scene.add(this.casingMesh);

    const tracerGeo = new THREE.BoxGeometry(0.032, 0.032, 1.85);
    const tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffe27a,
      transparent: true,
      opacity: 0.92,
    });
    this.tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, MAX_TRACERS);
    this.tracerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tracerMesh.frustumCulled = false;
    for (let i = 0; i < MAX_TRACERS; i++) {
      this.tracers.push({
        active: false,
        x: 0, y: -50, z: 0,
        dx: 0, dy: 0, dz: -1,
        speed: 110,
        life: 0,
        maxLife: 0.35,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.tracerMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.tracerMesh.computeBoundingSphere();
    this.tracerMesh.visible = false;
    this.scene.add(this.tracerMesh);

    this.impactSystem = new BulletImpactSystem(this.scene);

    // Luces fijas del escenario (p. ej. el foco del armario) + pool de tamaño constante
    this.scene.traverse((o) => {
      const l = o as THREE.PointLight;
      if (l.isPointLight && l !== this.explosionLight && l !== this.muzzleLight && !this.fireLights.includes(l)) {
        this.staticLights.push(l);
      }
    });
    this.lightPool = new LightPool(this.scene, this.isMobile || this.isSoftwareGl ? 2 : 4);
    this.maxFps = readSavedMaxFps(this.isMobile);

    this.player = this.createInitialPlayer();
    this.syncAllCarMeshes();

    if (autostart) {
      this.startGame();
    } else {
      this.phase = 'title';
      this.fpRig.root.visible = false;
      this.characterRig76.root.visible = false;
      document.body.dataset.state = 'title';
    }

    this.updateRenderBudget();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.emitHud();
    this.scheduleNextFrame();
  }

  private get activeCarSlot(): WorldCarSlot {
    return this.worldCars[this.activeCarIndex] ?? this.worldCars[0];
  }

  private get activeCar(): CarState {
    return this.activeCarSlot.state;
  }

  private get activeBoatSlot(): WorldBoatSlot {
    return this.worldBoats[this.activeBoatIndex] ?? this.worldBoats[0];
  }

  private get activeBoat(): BoatState {
    return this.activeBoatSlot.boat;
  }

  private getPoliceCarModel(unit: PoliceCarUnit): PS2CarModel {
    const pair = this.policeCarShells[unit.slotIdx] ?? this.policeCarShells[0];
    return unit.variant === 'pickup' ? pair.pickupModel : pair.carModel;
  }

  private createInitialPlayer(): PlayerState {
    const spawnMode =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('spawn')
        : null;
    const atPier = spawnMode === 'pier';
    return {
      x: atPier ? 79.8 : 0,
      y: atPier ? 1.45 : 0,
      z: atPier ? 28.0 : 24,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: atPier ? -Math.PI * 0.5 : 0,
      pitch: atPier ? -0.14 : -0.04,
      grounded: true,
      coyoteTimer: 0.1,
      jumpBuffer: 0,
      stamina: 100,
      isClimbing: false,
      climbTimer: 0,
      climbDuration: 0.38,
      climbStartX: 0,
      climbStartY: 0,
      climbStartZ: 0,
      climbEndX: 0,
      climbEndY: 0,
      climbEndZ: 0,
      walkDistance: 0,
      inCar: false,
      onLadder: false,
      ladderId: null,
      ladderPhase: 0,
      ladderSpeed: 0,
      ladderMantling: false,
      ladderMantleTimer: 0,
      ladderMountingDown: false,
      ladderMountDownTimer: 0,
    };
  }

  public startGame(): void {
    this.sound.unlock();
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.fpRig.root.visible = !this.player.inCar;
    this.keys.clear();
    this.justPressed.clear();
    this.mouseDown = false;
    this.mouseJustPressed = false;
    this.camera.position.set(this.player.x, this.player.y + PLAYER_EYE_HEIGHT, this.player.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.player.pitch, this.player.yaw, 0);
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      document.body.dataset.state = 'paused';
      this.keys.clear();
      this.mouseDown = false;
      this.wheelOpen = false;
      this.wardrobeOpen = false;
      this.sound.updateCarEngine(false, 0);
      this.sound.updateCarDrift(false, 0);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
      this.keys.clear();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.resetWorld();
    this.phase = 'title';
    document.body.dataset.state = 'title';
    this.fpRig.root.visible = false;
    this.characterRig76.root.visible = false;
    this.wheelOpen = false;
    this.wardrobeOpen = false;
    this.sound.updateCarEngine(false, 0);
    this.sound.updateCarDrift(false, 0);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public resetWorld(): void {
    this.player = this.createInitialPlayer();
    this.ragdoll = createPlayerRagdollState();
    this.fpRagdollBody.root.visible = false;
    this.activeCarIndex = 0;
    this.ammoByWeapon = {
      pistol: WEAPONS.pistol.magSize,
      revolver: WEAPONS.revolver.magSize,
      smg: WEAPONS.smg.magSize,
      shotgun: WEAPONS.shotgun.magSize,
      rifle: WEAPONS.rifle.magSize,
      sniper: WEAPONS.sniper.magSize,
    };
    this.reloading = false;
    this.reloadTimer = 0;
    this.aimToggled = false;
    this.hitsCount = 0;
    this.explosionsCount = 0;
    this.killFlashCount = 0;
    this.carLookYawOffset = 0;
    this.fpRig.root.visible = this.phase === 'playing';
    for (const p of this.dynamicProps) {
      p.exploded = false;
      p.hp = p.maxHp;
      p.x = p.spawnX;
      p.y = p.spawnY;
      p.z = p.spawnZ;
      p.vx = p.vy = p.vz = 0;
      p.rx = p.ry = p.rz = 0;
      p.avx = p.avy = p.avz = 0;
      p.hitFlash = 0;
      if (p.ragdoll) {
        p.ragdoll.headPitch = 0;
        p.ragdoll.headRoll = 0;
        p.ragdoll.torsoTwist = 0;
        p.ragdoll.armLPitch = 0;
        p.ragdoll.armLRoll = 0;
        p.ragdoll.armRPitch = 0;
        p.ragdoll.armRRoll = 0;
        p.ragdoll.legLPitch = 0;
        p.ragdoll.legRPitch = 0;
      }
    }
    this.despawnPolice(true);
    this.clearDroppedWeapons();
    this.clearDebris();
    this.clearShellCasings();
    this.clearTracers();
    this.impactSystem.clear();
    this.carEntryTimer = 0;
    this.inHeli = false;
    this.heliEntryTimer = 0;
    this.heliLookYawOffset = 0;
    this.heliLookPitchOffset = 0;
    this.heliAlarmPlayed = false;
    this.heliState = createHelicopterState(HELIPAD.x, HELIPAD.topY, HELIPAD.z, Math.PI);
    clearHelicopterBulletHoles(this.heliModel);
    applyHelicopterPose(this.heliModel, this.heliState, this.vfxTime);
    this.sound.updateHelicopter(0, 0, 0);
    this.inBoat = false;
    this.activeBoatIndex = 0;
    this.boatEntryTimer = 0;
    this.boatLookYawOffset = 0;
    this.boatLookPitchOffset = 0;
    this.policeBoatUnit = null;
    this.policeBoatPursuitGrace = 0;
    this.policeBoatRespawnTimer = 0;
    this.policeBoatModel.root.visible = false;
    clearBoatBulletHoles(this.policeBoatModel);
    for (const slot of this.worldBoats) {
      slot.boat = createBoatState(slot.id, slot.spawnX, slot.spawnZ, slot.spawnYaw, {
        livery: slot.livery,
        displayName: slot.displayName,
        isPolice: false,
        moored: true,
      });
      slot.respawnTimer = 0;
      clearBoatBulletHoles(slot.model);
      slot.model.root.visible = true;
      applyBoatPose(slot.model, slot.boat, this.vfxTime);
    }
    for (const slot of this.worldCars) {
      slot.state = createParkedCarState(slot.spawnX, slot.spawnZ, slot.spawnYaw, hudKmhToMs(CAR_TOP_SPEED_KMH[slot.kind]));
      this.syncCarModelMetrics(slot.model, slot.state);
      slot.damage = createCarDamage();
      slot.respawnTimer = 0;
      if (this.assetBundle) {
        this.clearCarBulletHoles(slot.model);
        applyDents(slot.model, []);
        applyTireState(slot.model, slot.damage.flat);
        slot.model.root.visible = true;
      }
    }
    this.syncAllCarMeshes();
    this.emitHud();
  }

  public setWheelOpen(open: boolean): void {
    this.resetTouchInput();
    this.wheelOpen = open;
    this.mouseDown = false;
    this.mouseJustPressed = false;
    this.rightMouseDown = false;
    this.draggingLook = false;
    this.touchHeld.delete('attack');
    this.touchJustPressed.delete('attack');
    if (open) {
      this.touchHeld.clear();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else {
      // Block synthetic click/mousedown/touchend events leaked right after closing the weapon wheel
      this.wheelCloseGraceUntil = performance.now() + 320;
    }
  }

  /**
   * Lightweight read-only snapshot for the HUD minimap.
   * Called ~20 FPS from a canvas loop, never from a React render, so it only
   * copies small primitive arrays and reuses the static box list by reference.
   */
  public getRadarSnapshot(): RadarSnapshot {
    const p = this.player;
    const inCar = p.inCar;
    const car = this.activeCar;
    const npcs: Array<{ x: number; z: number }> = [];
    for (const prop of this.dynamicProps) {
      if (prop.kind === 'mannequin') npcs.push({ x: prop.x, z: prop.z });
    }
    const wantedLevel = this.getWantedLevel();
    const firstCar = this.policeCarUnits[0] ?? null;
    const firstHeli = this.policeHeliUnits[0]?.state ?? null;
    const policeSearchActive =
      wantedLevel > 0 ||
      this.policeCarUnits.length > 0 ||
      this.policeHeliUnits.length > 0 ||
      this.policeBoatUnit !== null;
    const policeOfficers = this.policeOfficerSlots
      .filter((s) => s.state && s.state.behavior !== 'dead' && s.state.behavior !== 'in_car')
      .map((s) => ({
        x: s.state!.x,
        z: s.state!.z,
        crouched: s.state!.crouch > 0.45,
      }));
    const policeHelis = this.policeHeliUnits.map((u) => ({
      active: !u.state.exploded,
      x: u.state.x,
      z: u.state.z,
      yaw: u.state.yaw,
      agl: Math.max(0, u.state.agl),
      rotorAngle: u.state.mainRotorAngle,
      variant: u.state.policeVariant,
    }));
    const activeBoat = this.worldBoats[this.activeBoatIndex]?.boat ?? null;
    const boats = this.worldBoats.map((slot, idx) => ({
      x: slot.boat.x,
      z: slot.boat.z,
      yaw: slot.boat.yaw,
      isPolice: false,
      active: this.inBoat && idx === this.activeBoatIndex,
      sunk: slot.boat.sunk,
    }));
    if (this.policeBoatUnit) {
      boats.push({
        x: this.policeBoatUnit.boat.x,
        z: this.policeBoatUnit.boat.z,
        yaw: this.policeBoatUnit.boat.yaw,
        isPolice: true,
        active: true,
        sunk: this.policeBoatUnit.boat.sunk,
      });
    }
    return {
      playerX: this.inHeli
        ? this.heliState.x
        : this.inBoat && activeBoat
        ? activeBoat.x
        : inCar
        ? car.x
        : p.x,
      playerZ: this.inHeli
        ? this.heliState.z
        : this.inBoat && activeBoat
        ? activeBoat.z
        : inCar
        ? car.z
        : p.z,
      playerYaw: this.inHeli
        ? this.heliState.yaw
        : this.inBoat && activeBoat
        ? activeBoat.yaw
        : inCar
        ? car.yaw
        : p.yaw,
      inCar: inCar || this.inHeli || this.inBoat,
      cars: this.worldCars.map((slot) => ({
        x: slot.state.x,
        z: slot.state.z,
        yaw: slot.state.yaw,
        active: !this.inHeli && !this.inBoat && slot === this.activeCarSlot,
      })),
      boats,
      policeActive: firstCar !== null,
      policeX: firstCar?.car.x ?? 0,
      policeZ: firstCar?.car.z ?? 0,
      policeYaw: firstCar?.car.yaw ?? 0,
      policeCars: this.policeCarUnits.map((u) => ({
        x: u.car.x,
        z: u.car.z,
        yaw: u.car.yaw,
        variant: u.variant,
      })),
      policeOfficers,
      wantedLevel,
      wantedEvading: this.wantedEvading,
      policeSearchActive,
      policeSearchX: this.policeSearchX,
      policeSearchZ: this.policeSearchZ,
      policeSearchRadius: this.policeSearchRadius,
      policeHeli: firstHeli
        ? {
            active: !firstHeli.exploded,
            x: firstHeli.x,
            z: firstHeli.z,
            yaw: firstHeli.yaw,
            agl: Math.max(0, firstHeli.agl),
            rotorAngle: firstHeli.mainRotorAngle,
            variant: firstHeli.policeVariant,
          }
        : null,
      policeHelis,
      npcs,
      wardrobe: { x: WARDROBE_POS.x, z: WARDROBE_POS.z },
      heli: {
        x: this.heliState.x,
        z: this.heliState.z,
        yaw: this.heliState.yaw,
        agl: Math.max(0, this.heliState.agl),
        rotorAngle: this.heliState.mainRotorAngle,
        exploded: this.heliState.exploded,
        active: this.inHeli,
      },
      boxes: this.staticBoxes,
    };
  }

  public getHeroConfig(): CharacterConfig {
    return this.characterRig76.getConfig();
  }

  public setHeroConfig(cfg: CharacterConfig): void {
    this.characterRig76.setConfig(cfg);
    saveHeroConfig(cfg);
  }

  public setWardrobeOpen(open: boolean): void {
    this.resetTouchInput();
    this.wardrobeOpen = open;
    this.keys.clear();
    this.justPressed.clear();
    this.mouseDown = false;
    this.mouseJustPressed = false;
    this.rightMouseDown = false;
    this.draggingLook = false;
    this.touchHeld.clear();
    this.touchJustPressed.clear();
    if (open) {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else {
      this.wardrobeCloseGraceUntil = performance.now() + 320;
    }
  }

  public takeWeapon(id: WeaponId): void {
    this.owned.add(id);
    if (isFirearmWeapon(id)) this.ammoByWeapon[id] = WEAPONS[id].magSize;
    this.selectWeapon(id, true);
    this.emitHud();
  }

  public selectWeapon(id: WeaponId, force = false): void {
    if (!this.owned.has(id)) return;
    if (!force && this.weaponSwitchTimer > 0) return;
    this.resetTouchInput();
    this.mouseDown = false;
    this.mouseJustPressed = false;
    this.touchHeld.delete('attack');
    this.touchJustPressed.delete('attack');
    if (this.wheelOpen) {
      this.wheelCloseGraceUntil = performance.now() + 320;
    }
    if (this.weaponId === id) return;
    this.weaponId = id;
    this.weaponSwitchTimer = 0.3;
    this.reloading = false;
    this.reloadTimer = 0;
    this.aimToggled = false;
    this.lastIsAiming = false;
    this.attackCooldown = 0.22;
    this.attackAnimTimer = -1;
    this.fpRig.setActiveWeapon(id);
    this.emitHud();
  }

  public cycleWeapon(dir = 1): void {
    const list = WEAPON_ORDER.filter((w) => this.owned.has(w));
    const next = list[(list.indexOf(this.weaponId) + dir + list.length) % list.length];
    this.selectWeapon(next);
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
    this.emitHud();
  }

  public requestPointerLock(): void {
    if (this.phase === 'playing' && !this.player.inCar && !this.inHeli && !this.inBoat) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Fallback drag look remains active
      }
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  public addTouchLook(dx: number, dy: number): void {
    const isGun = isFirearmWeapon(this.weaponId);
    const aimScale =
      this.lastIsAiming && isGun
        ? this.weaponId === 'sniper'
          ? 0.28
          : 0.55
        : 1.0;
    const sens = 0.0052 * aimScale;
    if (this.inHeli) {
      this.heliLookYawOffset = Math.max(-1.8, Math.min(1.8, this.heliLookYawOffset - dx * sens));
      this.heliLookPitchOffset = Math.max(-0.45, Math.min(0.65, this.heliLookPitchOffset + dy * sens * 0.6));
    } else if (this.inBoat) {
      this.boatLookYawOffset = Math.max(-1.8, Math.min(1.8, this.boatLookYawOffset - dx * sens));
      this.boatLookPitchOffset = Math.max(-0.35, Math.min(0.55, this.boatLookPitchOffset + dy * sens * 0.55));
    } else if (this.player.inCar) {
      this.carLookYawOffset = Math.max(-1.6, Math.min(1.6, this.carLookYawOffset - dx * sens));
    } else {
      this.player.yaw -= dx * sens;
      this.player.pitch = Math.max(-1.35, Math.min(1.35, this.player.pitch - dy * sens));
      if (this.player.onLadder) {
        const lad = this.ladders.find((l) => l.id === this.player.ladderId);
        if (lad) clampLadderCameraAngles(this.player, lad);
      }
      this.swayX = Math.max(-0.03, Math.min(0.03, this.swayX - dx * 0.0004));
      this.swayY = Math.max(-0.03, Math.min(0.03, this.swayY + dy * 0.0004));
    }
  }

  public triggerTouchAction(action: 'attack' | 'jump' | 'interact' | 'reload' | 'horn' | 'police' | 'wardrobe' | 'slide'): void {
    this.sound.unlock();
    if (
      action === 'attack' &&
      (this.wheelOpen || this.wardrobeOpen || performance.now() < this.wheelCloseGraceUntil || performance.now() < this.wardrobeCloseGraceUntil)
    ) {
      return;
    }
    if (action === 'wardrobe') {
      if (!this.player.inCar && !this.inHeli && !this.inBoat && this.ragdoll.phase === 'none' && isNearWardrobe(this.player.x, this.player.z)) {
        this.onToggleWardrobe?.();
      }
      return;
    }
    this.touchJustPressed.add(action);
  }

  public setTouchHeld(
    action:
      | 'attack'
      | 'sprint'
      | 'aim'
      | 'brake'
      | 'gas'
      | 'reverse'
      | 'steerLeft'
      | 'steerRight'
      | 'horn'
      | 'heliUp'
      | 'heliDown'
      | 'heliLeft'
      | 'heliRight',
    held: boolean
  ): void {
    if (
      action === 'attack' &&
      held &&
      (this.wheelOpen || this.wardrobeOpen || performance.now() < this.wheelCloseGraceUntil || performance.now() < this.wardrobeCloseGraceUntil)
    ) {
      this.touchHeld.delete('attack');
      return;
    }
    if (action === 'aim' && !isFirearmWeapon(this.weaponId)) {
      this.touchHeld.delete('aim');
      return;
    }
    if (held) this.touchHeld.add(action);
    else this.touchHeld.delete(action);
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.sound.unlock();
    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (this.wardrobeOpen) {
        if (e.code === 'Escape') this.onToggleWardrobe?.();
        return;
      }
      if (this.wheelOpen) {
        this.onToggleWeaponWheel?.();
        return;
      }
      this.togglePause();
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.wardrobeOpen) {
      if (e.code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        this.onToggleWardrobe?.();
      }
      return;
    }

    if ((e.code === 'Tab' || e.code === 'KeyQ') && !this.player.inCar && !this.inHeli && !this.inBoat) {
      e.preventDefault();
      if (!e.repeat) {
        this.onToggleWeaponWheel?.();
      }
      return;
    }

    if (!this.keys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.keys.add(e.code);

    const digitMatch = /^Digit([1-9])$/.exec(e.code);
    if (digitMatch && !this.inHeli && !this.inBoat) {
      const idx = Number(digitMatch[1]) - 1;
      if (WEAPON_ORDER[idx]) this.selectWeapon(WEAPON_ORDER[idx]);
    }
    if (e.code === 'KeyG' && !e.repeat) {
      this.callPolice();
    }
    if (e.code === 'KeyZ' && !e.repeat && !this.inHeli && !this.inBoat) {
      activateDeadEye(this.deadEyeState);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing' || this.player.inCar || this.inHeli || this.inBoat) return;
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLockGraceUntil = performance.now() + 180;
    this.emitHud();
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onMouseDown = (e: MouseEvent): void => {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.wheelOpen || this.wardrobeOpen) return;
    if (e.target !== this.renderer.domElement) return;
    if (
      e.button === 0 &&
      (performance.now() < this.wheelCloseGraceUntil || performance.now() < this.wardrobeCloseGraceUntil)
    ) {
      return;
    }

    if (e.button === 0) {
      this.mouseDown = true;
      this.mouseJustPressed = true;
      this.draggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      if (!this.player.inCar && !this.inHeli && !this.inBoat && !this.pointerLocked && !window.matchMedia('(pointer: coarse)').matches) {
        this.requestPointerLock();
      }
    } else if (e.button === 2) {
      this.rightMouseDown = true;
      this.draggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDown = false;
    if (e.button === 2) this.rightMouseDown = false;
    if (!this.mouseDown && !this.rightMouseDown) {
      this.draggingLook = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.wheelOpen || this.wardrobeOpen) return;
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      if (performance.now() < this.pointerLockGraceUntil) return;
      dx = e.movementX;
      dy = e.movementY;
      if (Math.hypot(dx, dy) > 140) return;
    } else if (this.draggingLook) {
      dx = e.clientX - this.lastDragX;
      dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    } else {
      return;
    }

    const isGun = isFirearmWeapon(this.weaponId);
    const aimScale =
      this.lastIsAiming && isGun
        ? this.weaponId === 'sniper'
          ? 0.28
          : 0.55
        : 1.0;
    const sens = 0.0026 * aimScale;
    if (this.inHeli) {
      this.heliLookYawOffset = Math.max(-1.8, Math.min(1.8, this.heliLookYawOffset - dx * sens));
      this.heliLookPitchOffset = Math.max(-0.45, Math.min(0.65, this.heliLookPitchOffset + dy * sens * 0.6));
    } else if (this.inBoat) {
      this.boatLookYawOffset = Math.max(-1.8, Math.min(1.8, this.boatLookYawOffset - dx * sens));
      this.boatLookPitchOffset = Math.max(-0.35, Math.min(0.55, this.boatLookPitchOffset + dy * sens * 0.55));
    } else if (this.player.inCar) {
      this.carLookYawOffset = Math.max(-1.6, Math.min(1.6, this.carLookYawOffset - dx * sens));
    } else {
      this.player.yaw -= dx * sens;
      this.player.pitch = Math.max(-1.38, Math.min(1.38, this.player.pitch - dy * sens));
      if (this.player.onLadder) {
        const lad = this.ladders.find((l) => l.id === this.player.ladderId);
        if (lad) clampLadderCameraAngles(this.player, lad);
      }
      this.swayX = Math.max(-0.028, Math.min(0.028, this.swayX - dx * 0.00025));
      this.swayY = Math.max(-0.028, Math.min(0.028, this.swayY + dy * 0.00025));
    }
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.justPressed.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.draggingLook = false;
    this.touchHeld.clear();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  private collectInput(): InputSnapshot {
    let moveX = this.touchMoveX;
    let moveY = this.touchMoveY;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY -= 1;
    // Los botones de gas y dirección solo cuentan dentro de un vehículo: así un botón que quedó marcado
    // al bajarte no hace avanzar al personaje nadando.
    const driving = this.player.inCar || this.inBoat || this.inHeli;
    if (driving && this.touchHeld.has('steerLeft')) moveX -= 1;
    if (driving && this.touchHeld.has('steerRight')) moveX += 1;
    if (driving && this.touchHeld.has('gas')) moveY += 1;
    if (driving && this.touchHeld.has('reverse')) moveY -= 1;

    moveX = Math.max(-1, Math.min(1, moveX));
    moveY = Math.max(-1, Math.min(1, moveY));

    const stickAutoSprint = !this.player.inCar && !this.inBoat && Math.hypot(this.touchMoveX, this.touchMoveY) > 0.84;
    const isGun = isFirearmWeapon(this.weaponId);

    const uiOpen = this.wheelOpen || this.wardrobeOpen;
    // Sin puñetazos mientras deslizas; sin disparar ni pegar durante el cambio de arma.
    const blockFistSlide = this.player.slideActive === true && this.weaponId === 'fists';
    const blockAttack =
      uiOpen ||
      this.weaponSwitchTimer > 0 ||
      performance.now() < this.wheelCloseGraceUntil ||
      performance.now() < this.wardrobeCloseGraceUntil;
    const snap: InputSnapshot = {
      moveX: this.wardrobeOpen ? 0 : moveX,
      moveY: this.wardrobeOpen ? 0 : moveY,
      sprint:
        !this.wardrobeOpen &&
        (this.keys.has('ShiftLeft') ||
          this.keys.has('ShiftRight') ||
          this.touchHeld.has('sprint') ||
          stickAutoSprint),
      aimHeld:
        !uiOpen &&
        isGun &&
        (this.rightMouseDown || this.touchHeld.has('aim') || this.aimToggled),
      jumpJustPressed: !uiOpen && (this.justPressed.has('Space') || this.touchJustPressed.has('jump')),
      attackHeld: !blockAttack && !blockFistSlide && (this.mouseDown || this.touchHeld.has('attack')),
      attackJustPressed: !blockAttack && !blockFistSlide && (this.mouseJustPressed || this.touchJustPressed.has('attack')),
      reloadJustPressed: !uiOpen && (this.justPressed.has('KeyR') || this.touchJustPressed.has('reload')),
      interactJustPressed:
        !uiOpen &&
        (this.justPressed.has('KeyE') ||
          this.justPressed.has('KeyF') ||
          this.touchJustPressed.has('interact')),
      slideJustPressed:
        !uiOpen &&
        !this.player.inCar &&
        !this.inHeli &&
        !this.inBoat &&
        (this.justPressed.has('KeyC') || this.touchJustPressed.has('slide')),
      hornHeld: !this.wardrobeOpen && (this.keys.has('KeyH') || this.touchHeld.has('horn') || this.touchJustPressed.has('horn')),
      handbrakeHeld: !this.wardrobeOpen && (this.keys.has('Space') || (driving && this.touchHeld.has('brake'))),
    };

    this.justPressed.clear();
    this.touchJustPressed.clear();
    this.mouseJustPressed = false;
    return snap;
  }

  private beginReload(): void {
    if (this.player.onLadder) return;
    if (this.playerSwimming) return; // no se recarga nadando en agua honda
    if (!isFirearmWeapon(this.weaponId)) return;
    const spec = WEAPONS[this.weaponId];
    if (this.reloading || this.ammoByWeapon[this.weaponId] >= spec.magSize) return;
    this.reloading = true;
    this.reloadDuration = spec.reloadDuration;
    this.reloadTimer = spec.reloadDuration;
    this.aimToggled = false;
    this.sound.playReload(this.weaponId);
    this.emitHud();
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    colorHex: number,
    size = 0.08,
    gravityScale = 1
  ): void {
    _color.setHex(colorHex);
    this.particleMesh.visible = true;
    this.hadActiveParticles = true;
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      const theta = Math.random() * Math.PI * 2;
      const up = 0.3 + Math.random() * 0.9;
      const mag = speed * (0.45 + Math.random() * 0.75);
      slot.vx = Math.cos(theta) * mag;
      slot.vy = up * mag;
      slot.vz = Math.sin(theta) * mag;
      slot.maxLife = 0.25 + Math.random() * 0.45;
      slot.life = slot.maxLife;
      slot.size = size * (0.7 + Math.random() * 0.7);
      slot.r = _color.r;
      slot.g = _color.g;
      slot.b = _color.b;
      slot.gravityScale = gravityScale;
    }
  }

  private spawnImpactParticles(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    count: number,
    speed: number,
    hex1: number,
    hex2: number,
    size = 0.055,
    gravityScale = 1
  ): void {
    this.particleMesh.visible = true;
    this.hadActiveParticles = true;
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      _color.setHex(i % 2 === 0 ? hex1 : hex2);
      slot.active = true;
      slot.x = x + nx * 0.025;
      slot.y = y + ny * 0.025;
      slot.z = z + nz * 0.025;

      const spread = 0.65;
      let vx = nx + (Math.random() - 0.5) * spread;
      let vy = ny + 0.18 + Math.random() * 0.48;
      let vz = nz + (Math.random() - 0.5) * spread;
      const inv = 1 / (Math.hypot(vx, vy, vz) || 1);
      const mag = speed * (0.42 + Math.random() * 0.68);
      slot.vx = vx * inv * mag;
      slot.vy = vy * inv * mag;
      slot.vz = vz * inv * mag;
      slot.maxLife = 0.16 + Math.random() * 0.28;
      slot.life = slot.maxLife;
      slot.size = size * (0.65 + Math.random() * 0.7);
      slot.r = _color.r;
      slot.g = _color.g;
      slot.b = _color.b;
      slot.gravityScale = gravityScale;
    }
  }

  private spawnFlame(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    sizeStart: number,
    sizeEnd: number,
    life: number,
    hot = 0.65
  ): void {
    const slot = this.flames[this.fireCursor];
    this.fireCursor = (this.fireCursor + 1) % MAX_FIRE;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.maxLife = life;
    slot.life = life;
    slot.sizeStart = sizeStart;
    slot.sizeEnd = sizeEnd;
    slot.rot = Math.random() * Math.PI * 2;
    slot.rotSpeed = (Math.random() - 0.5) * 4.5;
    slot.hot = hot;
    this.fireMesh.visible = true;
    this.hadActiveFire = true;
  }

  private spawnSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    sizeStart: number,
    sizeEnd: number,
    life: number,
    shade = 0.14
  ): void {
    const slot = this.smokePuffs[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.maxLife = life;
    slot.life = life;
    slot.sizeStart = sizeStart;
    slot.sizeEnd = sizeEnd;
    slot.rot = Math.random() * Math.PI * 2;
    slot.rotSpeed = (Math.random() - 0.5) * 1.4;
    slot.shade = shade;
    this.smokeMesh.visible = true;
    this.hadActiveSmoke = true;
  }

  private spawnSparkBurst(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    count: number,
    speed: number
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.25;
      slot.y = y + Math.random() * 0.12;
      slot.z = z + (Math.random() - 0.5) * 0.25;
      slot.vx = dirX * (0.4 + Math.random() * 0.7) + (Math.random() - 0.5) * speed;
      slot.vy = 1.6 + Math.random() * (speed * 0.65);
      slot.vz = dirZ * (0.4 + Math.random() * 0.7) + (Math.random() - 0.5) * speed;
      slot.maxLife = 0.18 + Math.random() * 0.26;
      slot.life = slot.maxLife;
      slot.size = 0.055 + Math.random() * 0.045;
      const bright = Math.random();
      _color.setHex(bright > 0.55 ? 0xfff0a6 : bright > 0.2 ? 0xffaa2b : 0xff5a14);
      slot.r = _color.r;
      slot.g = _color.g;
      slot.b = _color.b;
      slot.gravityScale = 0.9;
    }
    this.particleMesh.visible = true;
    this.hadActiveParticles = true;
  }

  private triggerExplosionAt(originX: number, originY: number, originZ: number, sourceId: string): void {
    this.explosionsCount += 1;
    this.sound.playExplosion();
    this.addHeat(6, false); // cada explosión cuenta como delito aunque nadie te busque
    this.trauma = Math.min(1, this.trauma + 0.85);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.06);
    this.explosionLight.position.set(originX, originY + 1.35, originZ);
    this.explosionLight.color.setHex(0xffae4a);
    this.explosionLight.intensity = 18;
    this.explosionLightTimer = this.explosionLightDuration;

    // Expanding ground shockwave ring
    this.shockwaveMesh.position.set(originX, Math.max(0.08, originY - 0.42), originZ);
    this.shockwaveMesh.scale.setScalar(1.2);
    this.shockwaveMesh.visible = true;
    this.shockwaveTimer = this.shockwaveDuration;

    // White-yellow blinding fireball core + billowing orange/red tongues
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
      const r = Math.random() * 1.1;
      const out = 2.4 + Math.random() * 5.8;
      this.spawnFlame(
        originX + Math.cos(ang) * r,
        originY + 0.25 + Math.random() * 0.9,
        originZ + Math.sin(ang) * r,
        Math.cos(ang) * out,
        2.5 + Math.random() * 6.5,
        Math.sin(ang) * out,
        1.1 + Math.random() * 0.8,
        3.2 + Math.random() * 1.8,
        0.34 + Math.random() * 0.36,
        i < 5 ? 1.0 : 0.62
      );
    }
    // Persistent rising fiery embers / sparks
    this.spawnSparkBurst(originX, originY + 0.4, originZ, 0, 0, 26, 13.5);
    this.spawnParticles(originX, originY + 0.5, originZ, 16, 11.5, 0xff9b29, 0.16, 0.5);

    // Dense black soot mushroom plume
    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const out = 1.2 + Math.random() * 4.2;
      this.spawnSmoke(
        originX + Math.cos(ang) * 0.7,
        originY + 0.5 + Math.random() * 1.1,
        originZ + Math.sin(ang) * 0.7,
        Math.cos(ang) * out,
        3.2 + Math.random() * 4.8,
        Math.sin(ang) * out,
        1.4 + Math.random() * 0.8,
        4.6 + Math.random() * 2.2,
        1.4 + Math.random() * 1.4,
        0.09 + Math.random() * 0.08
      );
    }

    const imp = !this.player.inCar
      ? computeExplosionPlayerImpulse(
          this.player.x,
          this.player.y,
          this.player.z,
          this.player.yaw,
          originX,
          originY,
          originZ
        )
      : null;

    if (imp && imp.intensity > 0) {
      if (imp.shouldRagdoll) {
        if (this.ragdoll.phase === 'none') {
          this.reloading = false;
          this.reloadTimer = 0;
          this.attackAnimTimer = -1;
          this.aimToggled = false;
          triggerPlayerRagdoll(
            this.ragdoll,
            this.player,
            'explosion',
            imp.pushVx,
            imp.pushVy,
            imp.pushVz
          );
          this.sound.playBodyFallImpact(Math.max(0.75, imp.intensity));
          this.policeKnockCd = Math.max(this.policeKnockCd, 0.8);
          this.emitHud();
        } else {
          this.ragdoll.vx += imp.pushVx * 0.65;
          this.ragdoll.vy = Math.max(this.ragdoll.vy, imp.pushVy * 0.85);
          this.ragdoll.vz += imp.pushVz * 0.65;
          this.ragdoll.impactPulse = 1.0;
          this.ragdoll.timer = Math.min(this.ragdoll.timer, 0.22);
        }
      } else {
        this.player.vx += imp.pushVx;
        this.player.vz += imp.pushVz;
        this.player.vy = Math.max(this.player.vy, imp.pushVy);
      }
    }

    this.knockCarsNear(originX, originZ, 8.8, 12.2);
    for (const slot of this.policeOfficerSlots) {
      const st = slot.state;
      if (!st || st.behavior === 'dead') continue;
      const d = Math.hypot(st.x - originX, st.y + 0.9 - originY, st.z - originZ);
      if (d < 8.5) {
        const falloff = 1 - d / 8.5;
        st.hp -= 160 * falloff;
        st.hitFlash = 0.25;
        st.painTimer = 0.65;
        st.suppressedTimer = Math.max(st.suppressedTimer, 1.6);
        this.spawnParticles(
          st.x,
          st.y + 1.0,
          st.z,
          OFFICER_EXPLOSION_BLOOD_PARTICLES.count,
          OFFICER_EXPLOSION_BLOOD_PARTICLES.speed,
          OFFICER_EXPLOSION_BLOOD_PARTICLES.color,
          OFFICER_EXPLOSION_BLOOD_PARTICLES.size,
          OFFICER_EXPLOSION_BLOOD_PARTICLES.gravityScale
        );
        if (st.hp <= 0) {
          this.killOfficer(slot, true);
        }
      }
    }
    // Blast damage also hits nearby civilian & police helicopters!
    if (!this.heliState.exploded && this.heliState.id !== sourceId) {
      const dH = Math.hypot(
        this.heliState.x - originX,
        this.heliState.y + 1.3 - originY,
        this.heliState.z - originZ
      );
      if (dH < 10.5) {
        const falloff = 1 - dH / 10.5;
        const dmgRes = applyHelicopterDamage(
          this.heliState,
          260 * falloff,
          'fuselage',
          (this.heliState.x - originX) / (dH || 1),
          0.35,
          (this.heliState.z - originZ) / (dH || 1)
        );
        if (dmgRes.triggeredExplosion) {
          this.handleHeliExplosion(this.heliState, this.heliModel);
        }
      }
    }
    for (const hu of this.policeHeliUnits) {
      if (hu.state.exploded || hu.state.id === sourceId) continue;
      const dH = Math.hypot(
        hu.state.x - originX,
        hu.state.y + 1.3 - originY,
        hu.state.z - originZ
      );
      if (dH < 10.5) {
        const falloff = 1 - dH / 10.5;
        const dmgRes = applyHelicopterDamage(
          hu.state,
          260 * falloff,
          'fuselage',
          (hu.state.x - originX) / (dH || 1),
          0.35,
          (hu.state.z - originZ) / (dH || 1)
        );
        if (dmgRes.triggeredExplosion) {
          this.handleHeliExplosion(hu.state, hu.model);
        }
      }
    }
    const allBlastBoats: BoatState[] = this.worldBoats.map((s) => s.boat);
    if (this.policeBoatUnit && !this.policeBoatUnit.boat.sunk) {
      allBlastBoats.push(this.policeBoatUnit.boat);
    }
    for (const b of allBlastBoats) {
      if (b.sunk) continue;
      const dB = Math.hypot(b.x - originX, b.y + 0.45 - originY, b.z - originZ);
      if (dB < 10.5) {
        const falloff = 1 - dB / 10.5;
        releaseBoatMooring(b);
        const nx = (b.x - originX) / (dB || 1);
        const nz = (b.z - originZ) / (dB || 1);
        b.vx += nx * 10.5 * falloff;
        b.vy += 3.4 * falloff;
        b.vz += nz * 10.5 * falloff;
        b.angVelZ += (Math.random() - 0.5) * 3.0 * falloff;
        applyBoatDamage(b, 220 * falloff);
      }
    }
    const chained = applyExplosionImpulse(originX, originY, originZ, 8.5, 28, this.dynamicProps, sourceId);
    for (const cid of chained) {
      const cp = this.dynamicProps.find((p) => p.id === cid);
      if (cp) {
        this.triggerExplosionAt(cp.x, cp.y + 0.5, cp.z, cp.id);
      }
    }
  }

  private performAttackHit(): void {
    this.lastPlayerActionAt = performance.now();
    const spec = WEAPONS[this.weaponId];
    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;

    // El rayo sale EXACTAMENTE hacia donde apunta la mira (centro de pantalla = eje de la cámara
    // que ves). Antes usaba solo player.yaw/pitch y no incluía el retroceso ni la inclinación del
    // slide, así que al disparar en movimiento (siempre sin apuntar) la bala caía debajo de la mira.
    this.camera.getWorldDirection(this.aimDirScratch);
    const baseDx = this.aimDirScratch.x;
    const baseDy = this.aimDirScratch.y;
    const baseDz = this.aimDirScratch.z;

    const pellets = spec.pellets ?? 1;
    const spread = spec.spread ?? 0;

    for (let p = 0; p < pellets; p++) {
      let dx = baseDx;
      let dy = baseDy;
      let dz = baseDz;
      if (spread > 0) {
        const sMult = this.lastIsAiming ? 0.5 : 1.0;
        dx += (Math.random() - 0.5) * spread * sMult;
        dy += (Math.random() - 0.5) * spread * sMult;
        dz += (Math.random() - 0.5) * spread * sMult;
        const n = Math.hypot(dx, dy, dz) || 1;
        dx /= n;
        dy /= n;
        dz /= n;
      }
      this.castSingleRay(ox, oy, oz, dx, dy, dz, spec);
    }
  }

  private castSingleRay(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    spec: (typeof WEAPONS)[WeaponId]
  ): void {
    let bestDist = spec.range;
    let hitProp: PhysicsPropState | null = null;
    let hitBox: StaticBox | null = null;
    let hitGround = false;
    let hitNormalX = 0;
    let hitNormalY = 1;
    let hitNormalZ = 0;
    let hitPoint = { x: ox + dx * bestDist, y: oy + dy * bestDist, z: oz + dz * bestDist };

    for (const box of this.staticBoxes) {
      // Never let the civilian heli bounding box block bullets from hitting the real heli mesh!
      if (box.id === 'player-heli') continue;
      const res = raycastAABB(
        ox, oy, oz, dx, dy, dz,
        box.minX, box.minY, box.minZ,
        box.maxX, box.maxY, box.maxZ,
        bestDist
      );
      if (res && res.distance < bestDist) {
        bestDist = res.distance;
        hitPoint = { x: res.pointX, y: res.pointY, z: res.pointZ };
        hitNormalX = res.normalX;
        hitNormalY = res.normalY;
        hitNormalZ = res.normalZ;
        hitProp = null;
        hitBox = box;
        hitGround = false;
      }
    }

    const groundHit = raycastGround(ox, oy, oz, dx, dy, dz, bestDist);
    if (groundHit && groundHit.distance < bestDist) {
      bestDist = groundHit.distance;
      hitPoint = { x: groundHit.pointX, y: groundHit.pointY, z: groundHit.pointZ };
      hitNormalX = groundHit.normalX;
      hitNormalY = groundHit.normalY;
      hitNormalZ = groundHit.normalZ;
      hitProp = null;
      hitBox = null;
      hitGround = true;
    }

    for (const prop of this.dynamicProps) {
      if (prop.exploded) continue;
      const pad = spec.isFirearm ? 0.06 : 0.25;
      const effHalfH = getPropEffectiveHalfH(prop);
      const tiltBoost =
        Math.abs(prop.rx) > 0.35 || Math.abs(prop.rz) > 0.35
          ? Math.max(prop.halfW, prop.halfH, prop.halfD) * 0.45
          : 0;
      const res = raycastAABB(
        ox, oy, oz, dx, dy, dz,
        prop.x - prop.halfW - pad - tiltBoost,
        prop.y - 0.05,
        prop.z - prop.halfD - pad - tiltBoost,
        prop.x + prop.halfW + pad + tiltBoost,
        prop.y + effHalfH * 2 + 0.05,
        prop.z + prop.halfD + pad + tiltBoost,
        bestDist
      );
      if (res && res.distance < bestDist) {
        bestDist = res.distance;
        hitPoint = { x: res.pointX, y: res.pointY, z: res.pointZ };
        hitNormalX = res.normalX;
        hitNormalY = res.normalY;
        hitNormalZ = res.normalZ;
        hitProp = prop;
        hitBox = null;
        hitGround = false;
      }
    }

    const carHit = this.carRayHit(ox, oy, oz, dx, dy, dz, bestDist);
    const maxBeforeHeli = carHit ? Math.min(bestDist, carHit.dist) : bestDist;
    const heliHit = this.heliRayHit(ox, oy, oz, dx, dy, dz, maxBeforeHeli);
    const maxBeforeBoat = heliHit ? Math.min(maxBeforeHeli, heliHit.dist) : maxBeforeHeli;
    const boatHit = this.boatRayHit(ox, oy, oz, dx, dy, dz, maxBeforeBoat);
    const maxBeforeOfficer = boatHit ? Math.min(maxBeforeBoat, boatHit.dist) : maxBeforeBoat;
    const officerHit = this.policeOfficerRayHit(ox, oy, oz, dx, dy, dz, maxBeforeOfficer, spec.isFirearm);
    // Trazo visible del disparo del jugador: sale de la boca del arma y llega al punto donde
    // impacta el rayo de la mira (el más cercano de todos los objetivos).
    if (spec.isFirearm) {
      const shotDist = Math.min(
        bestDist,
        carHit?.dist ?? Infinity,
        heliHit?.dist ?? Infinity,
        boatHit?.dist ?? Infinity,
        officerHit?.dist ?? Infinity
      );
      this.spawnPlayerShotTracer(ox, oy, oz, dx, dy, dz, shotDist);
    }
    if (officerHit) {
      this.onOfficerHit(officerHit, spec.isFirearm, spec.damage, spec.pellets ?? 1);
      return;
    }
    if (boatHit) {
      this.onBoatHit(boatHit, spec.isFirearm, spec.damage, dx, dy, dz);
      return;
    }
    if (heliHit) {
      this.onHeliHit(heliHit, spec.isFirearm, spec.damage, dx, dy, dz);
      return;
    }
    if (carHit) {
      this.onCarHit(
        carHit,
        spec.isFirearm,
        spec.damage,
        dx,
        dz,
        carHit.pointX,
        carHit.pointY,
        carHit.pointZ
      );
      return;
    }


    if (hitProp) {
      this.hitsCount += 1;
      const surface = classifyPropSurface(hitProp.kind);
      const matType =
        surface === 'metal' ? 'metal' : surface === 'soft' ? 'soft' : 'wood';
      this.sound.playImpact(matType);
      if (spec.isFirearm) {
        this.sound.playBulletSurfaceImpact(surface);
      }

      if (!spec.isFirearm) {
        this.hitstopTimer = Math.max(this.hitstopTimer, this.weaponId === 'fists' ? 0.03 : 0.048);
        this.trauma = Math.min(1, this.trauma + (this.weaponId === 'fists' ? 0.16 : 0.28));
      } else {
        this.trauma = Math.min(1, this.trauma + 0.08);
      }

      const profile = this.impactSystem.spawnStaticImpact(
        hitPoint.x,
        hitPoint.y,
        hitPoint.z,
        hitNormalX,
        hitNormalY,
        hitNormalZ,
        surface,
        false
      );
      this.spawnImpactParticles(
        hitPoint.x,
        hitPoint.y,
        hitPoint.z,
        hitNormalX,
        hitNormalY,
        hitNormalZ,
        profile.particleCount,
        profile.particleSpeed,
        profile.particleHex,
        profile.secondaryParticleHex,
        0.062,
        profile.gravityScale
      );

      const res = applyImpulseToProp(hitProp, dx, dy, dz, spec.impulse, spec.damage);
      if (res.explodedNow) {
        this.triggerExplosionAt(hitProp.x, hitProp.y + 0.5, hitProp.z, hitProp.id);
      }
      this.emitHud();
    } else if ((hitBox || hitGround) && bestDist < spec.range) {
      // Check if shot entered the river channel before hitting the riverbed/ground
      if (hitGround && dy < -0.001 && oy > RIVER_BOUNDS.surfaceY) {
        const wt = (RIVER_BOUNDS.surfaceY - oy) / dy;
        if (wt > 0 && wt < bestDist) {
          const wx = ox + dx * wt;
          const wz = oz + dz * wt;
          if (
            wx >= RIVER_BOUNDS.minX &&
            wx <= RIVER_BOUNDS.maxX &&
            wz >= RIVER_BOUNDS.minZ &&
            wz <= RIVER_BOUNDS.maxZ
          ) {
            this.harbor.spawnSplash(wx, wz, spec.isFirearm ? 1.15 : 0.85, spec.isFirearm ? 14 : 8);
            this.sound.playImpact('soft');
            return;
          }
        }
      }

      const surface: ImpactSurfaceType = hitBox
        ? classifyStaticBoxSurface(hitBox.id)
        : Math.abs(hitPoint.x) < 48 && Math.abs(hitPoint.z) < 110
        ? 'asphalt'
        : 'concrete';

      if (spec.isFirearm) {
        const profile = this.impactSystem.spawnStaticImpact(
          hitPoint.x,
          hitPoint.y,
          hitPoint.z,
          hitNormalX,
          hitNormalY,
          hitNormalZ,
          surface,
          true
        );
        this.spawnImpactParticles(
          hitPoint.x,
          hitPoint.y,
          hitPoint.z,
          hitNormalX,
          hitNormalY,
          hitNormalZ,
          profile.particleCount,
          profile.particleSpeed,
          profile.particleHex,
          profile.secondaryParticleHex,
          0.054,
          profile.gravityScale
        );
        this.sound.playBulletSurfaceImpact(surface);
      } else {
        this.spawnImpactParticles(
          hitPoint.x,
          hitPoint.y,
          hitPoint.z,
          hitNormalX,
          hitNormalY,
          hitNormalZ,
          5,
          3.8,
          0xd4d0c5,
          0x8f949c,
          0.055,
          1
        );
        this.sound.playImpact(surface === 'metal' ? 'metal' : 'wood');
        this.trauma = Math.min(1, this.trauma + 0.12);
      }
    }
  }

  // ---------------- Police: 6-star heat, tactical squad, evasion ----------------

  private policeOfficerRayHit(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    isFirearm: boolean
  ): OfficerRayHit | null {
    let best: OfficerRayHit | null = null;
    let bestRange = maxDist;
    const meleePad = isFirearm ? 0 : 0.14;

    for (let i = 0; i < this.policeOfficerSlots.length; i++) {
      const st = this.policeOfficerSlots[i].state;
      // Los que van dentro del patrullero no se pueden tocar: el casco del coche absorbe las balas
      if (!st || st.behavior === 'dead' || st.behavior === 'in_car') continue;

      // Hitbox de cápsulas atadas a los huesos reales del rig (sigue la carrera, el agachado y los brazos).
      const officerRig = this.policeOfficerSlots[i].rig;
      if (officerRig && officerRig.built.skeleton.getBoneByName('Hips')) {
        const capHit = this.officerCapsuleRayHit(officerRig, st, ox, oy, oz, dx, dy, dz, bestRange, isFirearm);
        if (capHit && capHit.t < bestRange) {
          bestRange = capHit.t;
          best = {
            slotIdx: i,
            officer: st,
            dist: capHit.t,
            pointX: ox + dx * capHit.t,
            pointY: oy + dy * capHit.t,
            pointZ: oz + dz * capHit.t,
            normalX: capHit.nx,
            normalY: capHit.ny,
            normalZ: capHit.nz,
            isHeadshot: capHit.zone === 'head',
            hitZone: capHit.zone,
            dirX: dx,
            dirZ: dz,
          };
        }
        continue;
      }

      // Fallback (sin esqueleto): cajas fijas, como antes.
      // Transform ray into officer's local yaw frame so head/chest/arms/legs align accurately
      const cosY = Math.cos(st.yaw);
      const sinY = Math.sin(st.yaw);
      const rx = ox - st.x;
      const ry = oy - st.y;
      const rz = oz - st.z;
      const lox = rx * cosY - rz * sinY;
      const loz = rx * sinY + rz * cosY;
      const ldx = dx * cosY - dz * sinY;
      const ldz = dx * sinY + dz * cosY;

      const crouchDrop = st.crouch * 0.42;
      const hipY = Math.max(0.46, 0.78 - st.crouch * 0.24);
      const neckY = 1.40 - crouchDrop;
      const headTop = 1.78 - crouchDrop;

      const zones: Array<{
        zone: OfficerHitZone;
        minX: number; maxX: number;
        minY: number; maxY: number;
        minZ: number; maxZ: number;
      }> = [
        { zone: 'head', minX: -0.21 - meleePad, maxX: 0.21 + meleePad, minY: neckY, maxY: headTop + meleePad * 0.5, minZ: -0.21 - meleePad, maxZ: 0.21 + meleePad },
        { zone: 'chest', minX: -0.23 - meleePad * 0.6, maxX: 0.23 + meleePad * 0.6, minY: hipY, maxY: neckY + 0.02, minZ: -0.21 - meleePad, maxZ: 0.21 + meleePad },
        { zone: 'arm', minX: -0.47 - meleePad, maxX: -0.22, minY: hipY + 0.02, maxY: neckY - 0.02, minZ: -0.20 - meleePad, maxZ: 0.20 + meleePad },
        { zone: 'arm', minX: 0.22, maxX: 0.47 + meleePad, minY: hipY + 0.02, maxY: neckY - 0.02, minZ: -0.20 - meleePad, maxZ: 0.20 + meleePad },
        { zone: 'leg', minX: -0.25 - meleePad * 0.6, maxX: 0.25 + meleePad * 0.6, minY: 0, maxY: hipY + 0.02, minZ: -0.21 - meleePad, maxZ: 0.21 + meleePad },
      ];

      for (const z of zones) {
        const res = raycastAABB(
          lox, ry, loz, ldx, dy, ldz,
          z.minX, z.minY, z.minZ,
          z.maxX, z.maxY, z.maxZ,
          bestRange
        );
        if (res && res.distance < bestRange) {
          bestRange = res.distance;
          const wnX = res.normalX * cosY + res.normalZ * sinY;
          const wnZ = -res.normalX * sinY + res.normalZ * cosY;
          best = {
            slotIdx: i,
            officer: st,
            dist: res.distance,
            pointX: ox + dx * res.distance,
            pointY: oy + dy * res.distance,
            pointZ: oz + dz * res.distance,
            normalX: wnX,
            normalY: res.normalY,
            normalZ: wnZ,
            isHeadshot: z.zone === 'head',
            hitZone: z.zone,
            dirX: dx,
            dirZ: dz,
          };
        }
      }
    }
    return best;
  }

  /**
   * Prueba el disparo contra las cápsulas del oficial, usando la pose actual de sus huesos.
   * Antes de probar, alinea el rig con la posición y el yaw del oficial de este frame
   * (el rig se actualiza en el bucle de policía, que puede ir después del disparo).
   */
  private officerCapsuleRayHit(
    rig: CharacterRig76Controller,
    st: PoliceOfficerState,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    isFirearm: boolean,
  ): OfficerCapsuleHit | null {
    const skel = rig.built.skeleton;
    const hips = skel.getBoneByName('Hips');
    if (!hips) return null;
    rig.root.position.set(st.x, st.y, st.z);
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.set(0, st.yaw + Math.PI, 0);
    rig.root.updateWorldMatrix(true, false);
    hips.updateWorldMatrix(true, true);
    const pad = officerHitPad(isFirearm, Math.hypot(st.vx, st.vz));
    const scratch = this.officerBoneScratch;
    return raycastOfficerCapsules(
      ox, oy, oz, dx, dy, dz, maxDist, pad,
      (boneName, offset, out) => {
        const bone = skel.getBoneByName(boneName);
        if (!bone) return false;
        scratch.set(offset[0], offset[1], offset[2]);
        bone.localToWorld(scratch);
        out.x = scratch.x;
        out.y = scratch.y;
        out.z = scratch.z;
        return true;
      },
    );
  }

  private onOfficerHit(hit: OfficerRayHit, isFirearm: boolean, damage: number, pellets = 1): void {
    this.hitsCount += 1;
    const st = hit.officer;
    const zone = hit.hitZone;
    const dmg = computeOfficerHitDamage(st.maxHp, zone, isFirearm, damage, pellets);
    st.hp -= dmg;
    st.hitFlash = 0.22;
    st.painTimer = 0.48;
    st.suppressedTimer = Math.max(st.suppressedTimer, 1.45);
    // Impacto físico: el oficial retrocede en la dirección del disparo. Su velocidad se
    // suaviza sola hacia la velocidad de la IA, así que se tambalea y recupera sin romper la persecución.
    if (st.hp > 0 && st.behavior !== 'dead') {
      const hz = Math.hypot(hit.dirX, hit.dirZ);
      if (hz > 1e-6) {
        const kick = isFirearm ? (pellets > 1 ? 0.5 : 1.6) : 1.0;
        const zoneScale = hit.hitZone === 'leg' ? 0.6 : 1;
        st.vx += (hit.dirX / hz) * kick * zoneScale;
        st.vz += (hit.dirZ / hz) * kick * zoneScale;
      }
    }
    this.sound.playImpact('soft');
    this.spawnImpactParticles(
      hit.pointX,
      hit.pointY,
      hit.pointZ,
      hit.normalX,
      hit.normalY,
      hit.normalZ,
      OFFICER_HIT_BLOOD_PARTICLES.count,
      OFFICER_HIT_BLOOD_PARTICLES.speed,
      OFFICER_HIT_BLOOD_PARTICLES.color1,
      OFFICER_HIT_BLOOD_PARTICLES.color2,
      OFFICER_HIT_BLOOD_PARTICLES.size,
      OFFICER_HIT_BLOOD_PARTICLES.gravityScale
    );
    if (!isFirearm) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
      this.trauma = Math.min(1, this.trauma + 0.22);
    }

    const hitSlot = this.policeOfficerSlots[hit.slotIdx];
    const instantKill = isFirearm && isInstantKillZone(zone);
    if (instantKill && st.behavior !== 'dead') {
      st.hp = Math.min(st.hp, 0);
    }
    if (st.hp <= 0 && st.behavior !== 'dead' && hitSlot) {
      // Muerte inmediata al llegar a 0 de vida: sin pausa de "leer la barra y decidir caer".
      // El golpe letal se siente: micro-hitstop, sacudón de cámara, chorro de sangre y
      // el cuerpo cae en la dirección en que viajaba la bala.
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
      this.trauma = Math.min(1, this.trauma + 0.28);
      this.spawnImpactParticles(
        hit.pointX,
        hit.pointY,
        hit.pointZ,
        hit.normalX,
        hit.normalY,
        hit.normalZ,
        OFFICER_LETHAL_BLOOD_PARTICLES.count,
        OFFICER_LETHAL_BLOOD_PARTICLES.speed,
        OFFICER_LETHAL_BLOOD_PARTICLES.color1,
        OFFICER_LETHAL_BLOOD_PARTICLES.color2,
        OFFICER_LETHAL_BLOOD_PARTICLES.size,
        OFFICER_LETHAL_BLOOD_PARTICLES.gravityScale
      );
      this.finishOfficerKill(hitSlot, hit.dirX, hit.dirZ);
    } else {
      this.addHeat(2);
    }
    this.emitHud();
  }

  private addHeat(amount: number, minOneStar = true): void {
    const prevLevel = this.getWantedLevel();
    this.lastCrimeAt = performance.now();
    // Agredir a la policía da como mínimo 1 estrella; los delitos suman poco a poco
    const floor = minOneStar ? WANTED_THRESHOLDS[1] : 0;
    this.policeHeat = Math.min(MAX_POLICE_HEAT, Math.max(this.policeHeat + amount, floor));
    this.wantedEvadeTimer = 0;
    this.wantedEvading = false;
    const nextLevel = this.getWantedLevel();
    if (nextLevel > 0) {
      const t = this.chaseTarget();
      this.policeSearchX = t.x;
      this.policeSearchZ = t.z;
      this.policeSearchRadius = 38 + nextLevel * 7;
      const hasAnyLiving =
        this.policeCarUnits.length > 0 ||
        this.policeOfficerSlots.some((s) => s.state && s.state.behavior !== 'dead');
      if (nextLevel > prevLevel || !hasAnyLiving) {
        this.syncSquadToWantedLevel();
      }
    }
    if (nextLevel !== prevLevel) {
      this.emitHud();
    }
  }

  private callPolice(): void {
    if (this.phase !== 'playing') return;
    const cur = this.getWantedLevel();
    if (cur === 0) {
      // Starts cleanly at 1 star (foot patrol only, never instant jump to 3+)
      this.policeHeat = WANTED_THRESHOLDS[1] + 4;
    } else {
      return; // ya te buscan: llamar otra vez no sube estrellas
    }
    this.wantedEvadeTimer = 0;
    this.wantedEvading = false;
    const t = this.chaseTarget();
    this.policeSearchX = t.x;
    this.policeSearchZ = t.z;
    this.policeSearchRadius = 38 + this.getWantedLevel() * 7;
    this.syncSquadToWantedLevel();
    this.emitHud();
  }

  private getWantedLevel(): number {
    return heatToWantedLevel(this.policeHeat);
  }

  private chaseTarget(): { x: number; z: number; yaw: number; inCar: boolean } {
    const inCar = this.player.inCar;
    const car = this.activeCar;
    const boat = this.activeBoat;
    return {
      x: inCar ? car.x : this.inHeli ? this.heliState.x : this.inBoat ? boat.x : this.player.x,
      z: inCar ? car.z : this.inHeli ? this.heliState.z : this.inBoat ? boat.z : this.player.z,
      yaw: inCar ? car.yaw : this.inHeli ? this.heliState.yaw : this.inBoat ? boat.yaw : this.player.yaw,
      inCar,
    };
  }

  private countLivingOfficers(): number {
    let n = 0;
    for (const s of this.policeOfficerSlots) {
      if (s.state && s.state.behavior !== 'dead') n += 1;
    }
    return n;
  }

  private syncSquadToWantedLevel(): void {
    const lvl = this.getWantedLevel();
    if (lvl <= 0) return;
    const targets = getSquadTargetsForLevel(lvl);
    const t = this.chaseTarget();

    // 1) Police cars up to targets.cars (0 at 1★, 1 at 2★, 2 at 3★, 3 at 4★-6★)
    while (this.activeChasePoliceCars() < targets.cars) {
      let freeSlot = -1;
      for (let idx = 0; idx < MAX_POLICE_CARS; idx++) {
        if (!this.policeCarUnits.some((u) => u.slotIdx === idx)) {
          freeSlot = idx;
          break;
        }
      }
      if (freeSlot < 0) freeSlot = this.recycleAbandonedPoliceCar();
      if (freeSlot < 0) break;
      if (!this.spawnPoliceCarUnit(freeSlot)) break;
    }

    // 2) Police helicopters up to targets.helis (0 at 1★-4★, 1 at 5★, 2 at 6★)
    while (this.policeHeliUnits.length < targets.helis) {
      let freeModelIdx = -1;
      for (let idx = 0; idx < MAX_POLICE_HELIS; idx++) {
        const m = this.policeHeliModels[idx];
        if (m && !this.policeHeliUnits.some((u) => u.model === m)) {
          freeModelIdx = idx;
          break;
        }
      }
      if (freeModelIdx < 0) break;
      this.spawnPoliceHeliUnit(freeModelIdx);
    }

    // 3) Foot officers: at 1★ spawn on foot immediately (1 initially, up to 2 gradually);
    //    at 2★+ officers dismount from arriving cruisers (or spawn nearby if no cruiser yet)
    const living = this.countLivingOfficers();
    if (living < targets.initialFootOfficers && (targets.cars === 0 || this.activeChasePoliceCars() === 0)) {
      const spot = this.findHiddenPoliceSpawn(t.yaw + Math.PI + (Math.random() - 0.5) * 1.1, 21);
      if (spot) this.spawnFootOfficer(spot.x, spot.z, spot.yaw, lvl, -1);
    }

    if (this.policeSearchRadius < 38 + lvl * 7) {
      this.policeSearchRadius = 38 + lvl * 7;
    }
  }

  private spawnPoliceCarUnit(slotIdx: number): boolean {
    const t = this.chaseTarget();
    const angleOff = (slotIdx - 1) * 0.8 + (Math.random() - 0.5) * 0.4;
    const spot = this.findHiddenPoliceSpawn(t.yaw + Math.PI + angleOff, 36 + slotIdx * 7);
    if (!spot) return false;
    const car = createPoliceCarState(spot.x, spot.z, spot.yaw);
    const brain = createPoliceBrain();
    const damage = createCarDamage();
    this.policeDispatchTimer = -1;

    this.policeSpawnCounter += 1;
    const variant: PoliceVariant = this.policeSpawnCounter % 2 === 1 ? 'pickup' : 'car';
    const unit: PoliceCarUnit = {
      id: `car-police-${slotIdx}`,
      slotIdx,
      car,
      brain,
      damage,
      variant,
      dismounted: false,
      dismountedOnce: false,
      dismountCooldown: 0,
    };
    this.policeCarUnits.push(unit);

    const pair = this.policeCarShells[slotIdx];
    const activeModel = this.getPoliceCarModel(unit);
    const inactiveModel = variant === 'pickup' ? pair.carModel : pair.pickupModel;
    inactiveModel.root.visible = false;
    activeModel.root.visible = this.assetsLoaded;
    this.syncCarModelMetrics(activeModel, car);
    this.applyCarPose(activeModel, car, damage.flat);
    if (this.assetsLoaded) {
      this.clearCarBulletHoles(pair.carModel);
      this.clearCarBulletHoles(pair.pickupModel);
      applyDents(activeModel, []);
      applyTireState(activeModel, damage.flat);
    }
    return true;
  }

  private spawnPoliceHeliUnit(modelIdx: number): void {
    const t = this.chaseTarget();
    const variant = POLICE_HELI_VARIANTS[this.policeHeliVariantIdx % POLICE_HELI_VARIANTS.length];
    this.policeHeliVariantIdx += 1;
    const ang = t.yaw + Math.PI * 0.6 + modelIdx * Math.PI * 0.85 + (Math.random() - 0.5) * 0.55;
    const spawnDist = 48 + modelIdx * 12;
    const alt = 26 + modelIdx * 5;
    const sx = t.x + Math.sin(ang) * spawnDist;
    const sz = t.z + Math.cos(ang) * spawnDist;
    const ph = createHelicopterState(sx, alt, sz, Math.atan2(sx - t.x, sz - t.z), {
      isPolice: true,
      policeVariant: variant,
    });
    ph.engineOn = true;
    ph.rotorRpm = 0.88;
    ph.rotorBlur = 0.92;
    ph.grounded = false;
    ph.agl = alt;

    const model = this.policeHeliModels[modelIdx];
    clearHelicopterBulletHoles(model);
    applyPoliceLivery(model, variant);
    model.root.visible = true;
    applyHelicopterPose(model, ph, this.vfxTime);
    this.policeHeliUnits.push({ state: ph, model });
  }

  private spawnFootOfficer(
    x: number,
    z: number,
    yaw: number,
    wantedLevel: number,
    carSlotIndex: number
  ): void {
    let slot = this.policeOfficerSlots.find((s) => !s.state);
    if (!slot) {
      let hiddenDead: PoliceOfficerSlot | null = null;
      let oldestDead: PoliceOfficerSlot | null = null;
      for (const s of this.policeOfficerSlots) {
        if (s.state?.behavior !== 'dead') continue;
        if (!oldestDead || s.state.deadTimer > oldestDead.state!.deadTimer) {
          oldestDead = s;
        }
        if (
          !this.isSpotVisibleToPlayer(s.state.x, s.state.z) &&
          (!hiddenDead || s.state.deadTimer > hiddenDead.state!.deadTimer)
        ) {
          hiddenDead = s;
        }
      }
      slot = hiddenDead ?? oldestDead ?? undefined;
    }
    if (!slot) return;

    const seed = this.nextOfficerId * 7919 + Math.floor(Math.random() * 997);
    const officer = createPoliceOfficer(
      this.nextOfficerId++,
      x,
      z,
      yaw,
      wantedLevel,
      seed,
      carSlotIndex
    );

    if (!slot.rig) {
      slot.rig = createCharacterRig76({
        isMobile: this.isMobile,
        anisotropy: this.maxAniso,
        atlasSize: this.isMobile ? 256 : 512,
        initialConfig: officer.config,
      });
      slot.builtTier = officer.uniformTier;
      this.scene.add(slot.rig.root);
      if (this.assetBundle) {
        slot.rig.setThirdPersonWeapons(
          this.fpRig.batMesh,
          this.fpRig.crowbarMesh,
          this.assetBundle.weapons
        );
      }
    } else if (slot.builtTier !== officer.uniformTier) {
      slot.rig.setConfig(officer.config);
      slot.builtTier = officer.uniformTier;
      if (this.assetBundle) {
        slot.rig.setThirdPersonWeapons(
          this.fpRig.batMesh,
          this.fpRig.crowbarMesh,
          this.assetBundle.weapons
        );
      }
    } else {
      // Reuse existing 76-bone SkinnedMesh & texture atlas in zero ms so mid-combat respawns never lag
      officer.config = slot.rig.getConfig();
    }

    slot.state = officer;
    slot.deathDelay = 0;
    slot.rig.root.visible = true;
  }

  /** Autos que todavía persiguen: no han soltado a su oficial ni están quemándose */
  private activeChasePoliceCars(): number {
    let n = 0;
    for (const u of this.policeCarUnits) {
      if (!u.dismountedOnce && !u.damage.burning) n++;
    }
    return n;
  }

  /** Sin ranura libre: retira un auto abandonado (prefiere el que ya no tiene oficiales vivos) y libera su ranura */
  private recycleAbandonedPoliceCar(): number {
    const pt = this.chaseTarget();
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < this.policeCarUnits.length; i++) {
      const u = this.policeCarUnits[i];
      if (!u.dismountedOnce || this.isSpotVisibleToPlayer(u.car.x, u.car.z)) continue;
      const hasLiving = this.policeOfficerSlots.some(
        (s) => s.state && s.state.behavior !== 'dead' && s.state.carSlotIndex === u.slotIdx
      );
      const score = (hasLiving ? 0 : 100000) + Math.hypot(u.car.x - pt.x, u.car.z - pt.z);
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) return -1;
    const u = this.policeCarUnits[best];
    this.policeCarUnits.splice(best, 1);
    const pair = this.policeCarShells[u.slotIdx];
    if (pair) {
      pair.carModel.root.visible = false;
      pair.pickupModel.root.visible = false;
    }
    return u.slotIdx;
  }

  /** Oficiales a pie (los que van dentro del patrullero no cuentan para el cupo) */
  private countFootOfficers(): number {
    let n = 0;
    for (const s of this.policeOfficerSlots) {
      if (s.state && s.state.behavior !== 'dead' && s.state.behavior !== 'in_car') n += 1;
    }
    return n;
  }

  /** Punto de salida junto al casco: el costado más lejos del jugador, a lo largo de la carrocería */
  private pickOfficerExitSpot(unit: PoliceCarUnit): { sx: number; sz: number } {
    const car = unit.car;
    const t = this.chaseTarget();
    const rightX = Math.cos(car.yaw);
    const rightZ = -Math.sin(car.yaw);
    const backX = Math.sin(car.yaw);
    const backZ = Math.cos(car.yaw);
    const halfW = car.bodyHalfW ?? CAR_HALF_W;
    const awayDot = rightX * (car.x - t.x) + rightZ * (car.z - t.z);
    const awaySide = awayDot >= 0 ? 1 : -1;
    let best = { sx: car.x + rightX * (awaySide * (halfW + 0.92)), sz: car.z + rightZ * (awaySide * (halfW + 0.92)) };
    let bestD = -1;
    for (const longOff of [-0.55, 0.95, -1.5]) {
      const sx = car.x + rightX * (awaySide * (halfW + 0.92)) + backX * longOff;
      const sz = car.z + rightZ * (awaySide * (halfW + 0.92)) + backZ * longOff;
      const d = Math.hypot(sx - t.x, sz - t.z);
      if (d > bestD) {
        bestD = d;
        best = { sx, sz };
      }
    }
    return best;
  }

  private dismountOfficersFromCar(unit: PoliceCarUnit, wantedLevel: number, emergency = false): void {
    if (unit.dismountedOnce) return; // este auto ya soltó a su oficial: no vuelve a spawnear dentro
    const targets = getSquadTargetsForLevel(wantedLevel);
    const car = unit.car;
    const t = this.chaseTarget();

    const carBox: CoverCarObstacle = {
      id: unit.id,
      x: car.x,
      z: car.z,
      yaw: car.yaw,
      halfW: car.bodyHalfW ?? CAR_HALF_W,
      halfL: car.bodyHalfL ?? CAR_HALF_L,
      isPoliceCar: true,
    };

    // 1) ¿Su oficial volvió a subirse y el auto llegó cerca del sospechoso?
    //    Se baja ÉL MISMO (no se spawnea otro): siempre, sin importar el cupo.
    const boardedSlot = this.policeOfficerSlots.find(
      (s) => s.state && s.state.behavior === 'in_car' && s.state.carSlotIndex === unit.slotIdx
    );
    if (boardedSlot?.state && boardedSlot.rig) {
      const ost = boardedSlot.state;
      const exit = this.pickOfficerExitSpot(unit);
      ost.behavior = 'advancing';
      ost.stateTimer = 0.45;
      // Gracia: recién bajado, no vuelve a subirse en el acto (evita bailar bajar/subir)
      ost.remountGraceTimer = 4.2;
      ost.x = exit.sx;
      ost.z = exit.sz;
      ost.vx = 0;
      ost.vz = 0;
      ost.hasCar = true;
      ost.carX = car.x;
      ost.carZ = car.z;
      ost.carYaw = car.yaw;
      if (emergency) {
        ost.fleeTimer = 1.5;
        ost.fleeFromX = car.x;
        ost.fleeFromZ = car.z;
      }
      resolveOfficerCarCollision(ost, [carBox], 0.52);
      boardedSlot.rig.root.visible = true;
      unit.dismountedOnce = true;
      unit.dismounted = true;
      unit.dismountCooldown = 9.0;
      this.sound.playCarDoor(false);
      return;
    }

    // 2) Sin cupo a pie: el auto se frena y queda como cobertura, sin oficial
    if (!emergency && this.countFootOfficers() >= targets.maxFootOfficers) {
      unit.dismountedOnce = true;
      unit.dismounted = true;
      unit.dismountCooldown = 9.0;
      return;
    }

    // 3) Spawn del oficial al costado del casco, mirando al sospechoso.
    //    Se baja apenas el auto estaciona: YA NO espera a que el jugador mire lejos.
    const exit = this.pickOfficerExitSpot(unit);
    unit.dismountedOnce = true;
    unit.dismounted = true;
    unit.dismountCooldown = 9.0;
    const yaw = Math.atan2(-(t.x - exit.sx), -(t.z - exit.sz));
    this.spawnFootOfficer(exit.sx, exit.sz, yaw, wantedLevel, unit.slotIdx);
    const spawned = this.policeOfficerSlots.find(
      (sl) => sl.state && Math.hypot(sl.state.x - exit.sx, sl.state.z - exit.sz) < 0.2
    );
    if (spawned?.state) {
      resolveOfficerCarCollision(spawned.state, [carBox], 0.52);
      spawned.state.hasCar = true;
      spawned.state.remountGraceTimer = 4.2;
      spawned.state.carX = car.x;
      spawned.state.carZ = car.z;
      spawned.state.carYaw = car.yaw;
      if (emergency) {
        // Salta del auto incendiado y corre lejos del fuego
        spawned.state.fleeTimer = 1.5;
        spawned.state.fleeFromX = car.x;
        spawned.state.fleeFromZ = car.z;
      }
    }
    this.sound.playCarDoor(false);
  }

  private killOfficer(
    slot: PoliceOfficerSlot | undefined,
    applyKillHeat: boolean,
    hitDirX?: number,
    hitDirZ?: number
  ): void {
    const st = slot?.state;
    if (!slot || !st || st.behavior === 'dead') return;
    this.flashIfPlayer();
    const dropPos = slot.rig ? slot.rig.getMuzzleWorldPosition(new THREE.Vector3()) : null;
    const dx = dropPos ? dropPos.x : st.x - Math.sin(st.yaw) * 0.32;
    const dy = dropPos ? dropPos.y : st.y + 0.95 - st.crouch * 0.35;
    const dz = dropPos ? dropPos.z : st.z - Math.cos(st.yaw) * 0.32;
    this.spawnDroppedWeapon(st.weapon, dx, dy, dz, st.yaw);

    st.behavior = 'dead';
    st.deadTimer = 0;
    st.aiming = false;
    // Si murió dentro del patrullero (p. ej. le explotó encima), el cuerpo vuelve a verse
    if (slot.rig) slot.rig.root.visible = true;
    st.fallPitch = computeFallPitchSign(st.yaw, hitDirX, hitDirZ) * Math.PI * 0.48;
    st.fallRoll = (Math.random() - 0.5) * 0.55;
    st.expression = 'dead';
    if (shouldSpawnBloodPoolOnOfficerHit(true)) {
      this.spawnBloodPoolCluster(st.x, st.z);
    }
    if (applyKillHeat) {
      this.policeHeat = applyCopKillHeat(this.policeHeat);
      this.syncSquadToWantedLevel();
    }
  }

  private spawnDroppedWeapon(
    weapon: PoliceWeaponId,
    x: number,
    y: number,
    z: number,
    officerYaw: number
  ): void {
    const tpl = this.assetBundle?.weapons?.[weapon];
    if (!tpl || this.droppedWeapons.length === 0) return;

    let slot = this.droppedWeapons.find((d) => !d.active);
    if (!slot) {
      slot = this.droppedWeapons[this.droppedWeaponCursor % this.droppedWeapons.length];
      this.droppedWeaponCursor = (this.droppedWeaponCursor + 1) % this.droppedWeapons.length;
    }

    if (slot.weapon !== weapon || slot.root.children.length === 0) {
      while (slot.root.children.length > 0) {
        slot.root.remove(slot.root.children[0]);
      }
      const clone = tpl.group.clone();
      clone.visible = true;
      clone.position.set(0, 0, 0);
      clone.rotation.set(0, 0, 0);
      slot.root.add(clone);
      slot.weapon = weapon;
    }

    const sideX = Math.cos(officerYaw);
    const sideZ = -Math.sin(officerYaw);
    slot.active = true;
    slot.x = x + sideX * 0.22 + (Math.random() - 0.5) * 0.16;
    slot.y = Math.max(0.28, y);
    slot.z = z + sideZ * 0.22 + (Math.random() - 0.5) * 0.16;
    slot.vx = sideX * (0.8 + Math.random() * 1.1) + (Math.random() - 0.5) * 1.1;
    slot.vy = 1.4 + Math.random() * 1.1;
    slot.vz = sideZ * (0.8 + Math.random() * 1.1) + (Math.random() - 0.5) * 1.1;
    slot.yaw = officerYaw + (Math.random() - 0.5) * 1.3;
    slot.pitch = (Math.random() - 0.5) * 0.45;
    slot.roll = (Math.random() < 0.5 ? 1 : -1) * Math.PI * 0.5;
    slot.vYaw = (Math.random() - 0.5) * 5.2;
    slot.bounced = false;
    slot.age = 0;

    slot.root.position.set(slot.x, slot.y, slot.z);
    slot.root.rotation.order = 'YXZ';
    slot.root.rotation.set(slot.pitch, slot.yaw, slot.roll);
    slot.root.visible = true;
  }

  private updateDroppedWeapons(dt: number): void {
    const floorY = 0.036;
    for (const d of this.droppedWeapons) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age > 18) {
        d.active = false;
        d.root.visible = false;
        continue;
      }

      if (d.y > floorY || d.vy > 0.05) {
        d.vy -= 22 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.yaw += d.vYaw * dt;
        if (d.y <= floorY) {
          d.y = floorY;
          if (!d.bounced && Math.abs(d.vy) > 1.2) {
            d.vy = Math.abs(d.vy) * 0.34;
            d.vx *= 0.45;
            d.vz *= 0.45;
            d.vYaw *= 0.35;
            d.bounced = true;
          } else {
            d.vy = 0;
          }
        }
      } else {
        d.x += d.vx * dt;
        d.z += d.vz * dt;
        const slideDecay = Math.exp(-12 * dt);
        d.vx *= slideDecay;
        d.vz *= slideDecay;
        d.vYaw *= slideDecay;
        d.pitch *= Math.exp(-10 * dt);
      }

      d.root.position.set(d.x, d.y, d.z);
      d.root.rotation.set(d.pitch, d.yaw, d.roll);
    }
  }

  private clearDroppedWeapons(): void {
    for (const d of this.droppedWeapons) {
      d.active = false;
      d.root.visible = false;
    }
  }

  private teleportPoliceUnit(unit: PoliceCarUnit): void {
    const p = unit.car;
    const t = this.chaseTarget();
    const spot = this.findHiddenPoliceSpawn(t.yaw + (Math.random() - 0.5) * 1.4, 38 + unit.slotIdx * 6);
    if (!spot) return;
    p.x = spot.x;
    p.z = spot.z;
    p.y = 0;
    p.yaw = spot.yaw;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.speed = 0;
    p.grounded = true;
    p.airTime = 0;
    p.pitchAngle = 0;
    p.rollAngle = 0;
    p.pitchRate = 0;
    p.rollRate = 0;
    p.yawRate = 0;
    p.pitchTilt = 0;
    p.rollTilt = 0;
    p.airPitch = 0;
    p.suspensionOffset = 0;
    p.onRoof = false;
    p.burnRollAngle = 0;
    p.burnRollRate = 0;
    p.burnRollTarget = 0;
    p.burnPitchTarget = 0;
    p.tireBlowoutTimer = 0;
    unit.brain = createPoliceBrain();
  }

  private despawnPolice(clearBodies = false): void {
    this.policeCarUnits.length = 0;
    for (const pair of this.policeCarShells) {
      pair.carModel.root.visible = false;
      pair.pickupModel.root.visible = false;
      this.clearCarBulletHoles(pair.carModel);
      this.clearCarBulletHoles(pair.pickupModel);
    }
    this.policeHeliUnits.length = 0;
    for (const hm of this.policeHeliModels) {
      hm.root.visible = false;
      clearHelicopterBulletHoles(hm);
    }
    this.policeBoatUnit = null;
    this.policeBoatPursuitGrace = 0;
    this.policeBoatRespawnTimer = 0;
    this.policeBoatModel.root.visible = false;
    clearBoatBulletHoles(this.policeBoatModel);
    for (const slot of this.policeOfficerSlots) {
      if (!clearBodies && slot.state?.behavior === 'dead') {
        continue;
      }
      slot.state = null;
      slot.deathDelay = 0;
      if (slot.rig) slot.rig.root.visible = false;
    }
    if (clearBodies) {
      for (const p of this.bloodPools) {
        p.active = false;
        p.life = 0;
        p.mesh.visible = false;
      }
    }
    this.clearDroppedWeapons();
    this.policeHeat = 0;
    this.policeDispatchTimer = -1;
    this.officerReinforceTimer = 0;
    this.policeKnockCd = 0;
    this.wantedEvadeTimer = 0;
    this.wantedEvading = false;
    this.sound.updateSiren(false, 0);
  }

  private clearTracers(): void {
    for (let i = 0; i < MAX_TRACERS; i++) {
      this.tracers[i].active = false;
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.tracerMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.tracerMesh.instanceMatrix.needsUpdate = true;
    this.tracerMesh.visible = false;
    this.hadActiveTracers = false;
  }

  /** Trazo desde la boca del arma (punto fijo de la cámara) hasta el impacto de la mira. */
  private spawnPlayerShotTracer(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    dist: number
  ): void {
    if (!Number.isFinite(dist) || dist <= 0) return;
    this.camera.updateWorldMatrix(true, false);
    const m = this.muzzleScratch.set(0.15, -0.1, -0.5);
    this.camera.localToWorld(m);
    const vx = ox + dx * dist - m.x;
    const vy = oy + dy * dist - m.y;
    const vz = oz + dz * dist - m.z;
    const len = Math.hypot(vx, vy, vz);
    if (len < 0.05) return;
    this.spawnTracer(m.x, m.y, m.z, vx / len, vy / len, vz / len, len);
  }

  private spawnTracer(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): void {
    const slot = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    const speed = 118;
    const maxLife = Math.min(0.45, Math.max(0.04, maxDist / speed));
    slot.active = true;
    slot.x = ox + dx * 0.9;
    slot.y = oy + dy * 0.9;
    slot.z = oz + dz * 0.9;
    slot.dx = dx;
    slot.dy = dy;
    slot.dz = dz;
    slot.speed = speed;
    slot.maxLife = maxLife;
    slot.life = maxLife;
    this.tracerMesh.visible = true;
    this.hadActiveTracers = true;
  }

  private updateTracers(dt: number): void {
    if (!this.hadActiveTracers) return;
    let dirty = false;
    let anyAlive = false;
    const targetPt = new THREE.Vector3();
    for (let i = 0; i < MAX_TRACERS; i++) {
      const tr = this.tracers[i];
      if (!tr.active) continue;
      dirty = true;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.tracerMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anyAlive = true;
      tr.x += tr.dx * tr.speed * dt;
      tr.y += tr.dy * tr.speed * dt;
      tr.z += tr.dz * tr.speed * dt;
      _dummy.position.set(tr.x, tr.y, tr.z);
      targetPt.set(tr.x + tr.dx, tr.y + tr.dy, tr.z + tr.dz);
      _dummy.lookAt(targetPt);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.tracerMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirty) this.tracerMesh.instanceMatrix.needsUpdate = true;
    if (!anyAlive) {
      this.tracerMesh.visible = false;
      this.hadActiveTracers = false;
    }
  }

  private createBloodPoolTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const c = size * 0.5;
      ctx.clearRect(0, 0, size, size);
      // Organic irregular dark core + soft feathered seepage edge
      const grad = ctx.createRadialGradient(c, c, size * 0.08, c, c, size * 0.46);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.58, 'rgba(230, 230, 230, 0.94)');
      grad.addColorStop(0.84, 'rgba(180, 180, 180, 0.42)');
      grad.addColorStop(1, 'rgba(140, 140, 140, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wob =
          0.84 +
          0.09 * Math.sin(a * 3 + 0.7) +
          0.06 * Math.cos(a * 5 - 1.1) +
          0.04 * Math.sin(a * 7 + 2.2);
        const r = size * 0.44 * wob;
        const px = c + Math.cos(a) * r;
        const py = c + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private initBloodPools(): void {
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    this.bloodPoolTex = this.createBloodPoolTexture();
    const poolCap = this.isMobile ? MAX_MOBILE_GROUND_BLOOD_POOLS : MAX_GROUND_BLOOD_POOLS;
    for (let i = 0; i < poolCap; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: GROUND_BLOOD_POOL_COLOR,
        map: this.bloodPoolTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.bloodPools.push({
        mesh,
        active: false,
        life: 0,
        target: 0.4,
        delaySec: 0,
        spreadSec: 8.0,
      });
    }
  }

  /** Acumulación orgánica y lenta de sangre en el suelo bajo el oficial caído */
  private spawnBloodPoolCluster(x: number, z: number): void {
    if (this.bloodPools.length === 0) return;
    const lobes = computeBloodPoolCluster(x, z);
    for (const lobe of lobes) {
      const idx = this.bloodPoolCursor;
      this.bloodPoolCursor = (idx + 1) % this.bloodPools.length;
      const slot = this.bloodPools[idx];
      slot.active = true;
      slot.life = 0;
      slot.target = lobe.targetRadius;
      slot.delaySec = lobe.delaySec;
      slot.spreadSec = lobe.spreadSec;
      slot.mesh.position.set(lobe.offsetX, 0.012 + idx * 0.00035, lobe.offsetZ);
      slot.mesh.rotation.y = lobe.rotation;
      const initScale = computeGroundBloodPoolScale(lobe.targetRadius, 0, lobe.delaySec, lobe.spreadSec);
      slot.mesh.scale.set(Math.max(0.001, initScale), 1, Math.max(0.001, initScale));
      (slot.mesh.material as THREE.MeshBasicMaterial).opacity = computeGroundBloodPoolOpacity(0, lobe.delaySec);
      slot.mesh.visible = initScale > 0;
    }
  }

  /** Pose del jugador desde la que se mira: a pie (1ª persona), en auto, helicóptero o lancha (3ª persona) */
  private viewerPose(): { x: number; z: number; yaw: number; thirdPerson: boolean } {
    if (this.inHeli) {
      return { x: this.heliState.x, z: this.heliState.z, yaw: this.heliState.yaw + this.heliLookYawOffset, thirdPerson: true };
    }
    if (this.inBoat) {
      const b = this.activeBoat;
      return { x: b.x, z: b.z, yaw: b.yaw + this.boatLookYawOffset, thirdPerson: true };
    }
    if (this.player.inCar) {
      return { x: this.activeCar.x, z: this.activeCar.z, yaw: this.activeCar.yaw + this.carLookYawOffset, thirdPerson: true };
    }
    return { x: this.player.x, z: this.player.z, yaw: this.player.yaw + this.ragdoll.camYawOffset, thirdPerson: false };
  }

  /** true si un punto podría verse en pantalla: muy cerca, o delante del jugador dentro de su campo visual */
  private isSpotVisibleToPlayer(x: number, z: number): boolean {
    const v = this.viewerPose();
    const dx = x - v.x;
    const dz = z - v.z;
    const d = Math.hypot(dx, dz);
    if (d < 8) return true;
    if (v.thirdPerson && d < 26) return true;
    if (d > 120) return false;
    const fx = -Math.sin(v.yaw);
    const fz = -Math.cos(v.yaw);
    return (dx * fx + dz * fz) / d > 0.2;
  }

  /** En la cara del jugador: muy cerca, o a poca distancia justo delante de él */
  private isSpotInFace(x: number, z: number): boolean {
    const v = this.viewerPose();
    const dx = x - v.x;
    const dz = z - v.z;
    const d = Math.hypot(dx, dz);
    if (d < 9) return true;
    if (d > 18) return false;
    const fx = -Math.sin(v.yaw);
    const fz = -Math.cos(v.yaw);
    return (dx * fx + dz * fz) / d > 0.5;
  }

  /** Busca un punto de aparición fuera de la vista del jugador; null si no hay ninguno ahora */
  private findHiddenPoliceSpawn(baseAngle: number, minDist: number): { x: number; z: number; yaw: number } | null {
    const t = this.chaseTarget();
    const offs = [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.2, -2.2, Math.PI];
    for (const o of offs) {
      const spot = findPoliceSpawn({ x: t.x, z: t.z }, this.staticBoxes, baseAngle + o, minDist);
      if (!this.isSpotVisibleToPlayer(spot.x, spot.z)) return spot;
    }
    return null;
  }

  private finishOfficerKill(slot: PoliceOfficerSlot, hitDirX?: number, hitDirZ?: number): void {
    this.killOfficer(slot, true, hitDirX, hitDirZ);
    this.wantedEvadeTimer = 0;
    this.wantedEvading = false;
    this.emitHud();
  }

  /** Acumulación lenta de sangre en el suelo y cuerpos fijos que terminan de caer aunque bajes las estrellas */
  private updateBodiesAndBlood(dt: number): void {
    for (const p of this.bloodPools) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= GROUND_BLOOD_POOL_LIFE_SEC) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      if (isBloodPoolAnimationSettled(p.life - dt, p.delaySec, p.spreadSec)) {
        continue;
      }
      const sc = computeGroundBloodPoolScale(p.target, p.life, p.delaySec, p.spreadSec);
      const op = computeGroundBloodPoolOpacity(p.life, p.delaySec);
      if (sc <= 0.001 || op <= 0.001) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      p.mesh.scale.set(sc, 1, sc);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = op;
    }

    const policeIdle =
      this.getWantedLevel() <= 0 &&
      this.policeCarUnits.length === 0 &&
      this.policeHeliUnits.length === 0 &&
      this.policeBoatUnit === null &&
      this.countLivingOfficers() === 0;

    for (let i = 0; i < this.policeOfficerSlots.length; i++) {
      const slot = this.policeOfficerSlots[i];
      const st = slot.state;
      if (!st) continue;
      if (st.behavior !== 'dead') {
        if (slot.deathDelay !== undefined && slot.deathDelay > 0) {
          slot.deathDelay -= dt;
          if (slot.deathDelay <= 0) {
            slot.deathDelay = 0;
            this.finishOfficerKill(slot);
          }
        }
        continue;
      }

      if (policeIdle) {
        st.deadTimer += dt;
        if (slot.rig && !shouldFreezeDeadOfficerRig(st.deadTimer)) {
          slot.rig.update({
            dt,
            timeSec: this.vfxTime + st.id * 0.71,
            mode: 'third_person_foot',
            camera: this.camera,
            fpState: this.fpRig.getHandState(),
            playerX: st.x,
            playerY: st.y,
            playerZ: st.z,
            playerYaw: st.yaw,
            playerPitch: st.aimPitch,
            walkDist: st.walkDist,
            speedRatio: 0,
            isSprinting: false,
            grounded: true,
            airVelY: 0,
            climbProgress: -1,
            attackProgress: -1,
            attackSide: 0,
            reloadProgress: -1,
            weapon: st.weapon,
            aiming: false,
            recoilKick: 0,
            strafeInput: 0,
            walkDir: 1,
            crouch: st.crouch,
            expression: 'dead',
            deadPose: { fallPitch: st.fallPitch, fallRoll: st.fallRoll, deadTimer: st.deadTimer },
          });
        }
        if (
          st.deadTimer > BODY_FORCE_DESPAWN_SEC ||
          (st.deadTimer > BODY_DESPAWN_SEC && !this.isSpotVisibleToPlayer(st.x, st.z))
        ) {
          slot.state = null;
          slot.deathDelay = 0;
          if (slot.rig) slot.rig.root.visible = false;
        }
      }

      if (!shouldMoveCorpse()) {
        continue;
      }
    }
  }

  private updatePoliceSquad(dt: number, subSteps: number, subDt: number): void {
    this.policeKnockCd = Math.max(0, this.policeKnockCd - dt);
    const wantedLevel = this.getWantedLevel();
    if (
      wantedLevel <= 0 &&
      this.policeCarUnits.length === 0 &&
      this.policeHeliUnits.length === 0 &&
      this.policeBoatUnit === null &&
      this.countLivingOfficers() === 0
    ) {
      return;
    }

    if (this.policeDispatchTimer >= 0) {
      this.policeDispatchTimer -= dt;
      if (this.policeDispatchTimer <= 0) {
        this.policeDispatchTimer = -1;
        this.syncSquadToWantedLevel();
      }
    }

    const inCar = this.player.inCar;
    const pCar = this.activeCar;
    const pBoat = this.activeBoat;
    const t = this.chaseTarget();
    const targetY = this.inHeli ? this.heliState.y : this.inBoat ? pBoat.y : inCar ? pCar.y : this.player.y;
    const tvx = this.inHeli ? this.heliState.vx : this.inBoat ? pBoat.vx : inCar ? pCar.vx : this.player.vx;
    const tvz = this.inHeli ? this.heliState.vz : this.inBoat ? pBoat.vz : inCar ? pCar.vz : this.player.vz;
    const targetSpeed = Math.hypot(tvx, tvz);

    // 1) Step police cars & dismount foot officers on arrival
    for (let uIdx = 0; uIdx < this.policeCarUnits.length; uIdx++) {
      const unit = this.policeCarUnits[uIdx];
      const police = unit.car;
      unit.dismountCooldown = Math.max(0, unit.dismountCooldown - dt);
      const dist = Math.hypot(t.x - police.x, t.z - police.z);

      if (unit.damage.burning) {
        // El patrullero prendió fuego ANTES de soltar a su oficial: ¡bajan de emergencia
        // y corren lejos del auto que está por explotar, en vez de morir dentro!
        if (wantedLevel > 0 && !unit.dismountedOnce) {
          this.dismountOfficersFromCar(unit, wantedLevel, true);
        }
        for (let s = 0; s < subSteps; s++) {
          const pInRiver = isPointInWater(police.x, police.z, 0.35);
          const res = stepCarPhysics(police, IDLE_CAR_INPUT, this.staticBoxes, subDt, {
            baseFloorY: pInRiver ? getRiverBedY(police.x, police.z) : 0,
            disableDrive: Boolean(police.flooded),
          });
          if (pInRiver || police.flooded) {
            const pWater = stepCarWaterPhysics(police, this.vfxTime, subDt, this.harbor.ripples);
            if (pWater.splashStrength > 0.35 && this.carWaterSplashTimer <= 0) {
              this.harbor.spawnSplash(police.x, police.z, pWater.splashStrength, 10);
              this.carWaterSplashTimer = 0.22;
            }
          }
          this.registerWallImpact(unit.damage, police, res);
          for (const slot of this.worldCars) {
            if (slot.damage.destroyed) continue;
            const pair = resolveCarPair(slot.state, police, 1, unit.variant === 'pickup' ? 1.8 : 1.6);
            if (pair.collided && pair.contact && pair.impact > 2.5) {
              this.onCarCrash(slot.state, slot.damage, police, unit.damage, pair.contact);
            }
          }
        }
        continue;
      }

      // Allow cruiser to complete its perpendicular broadside turn before locking handbrake as cover wall
      const fwdDotToTarget =
        ((t.x - police.x) * -Math.sin(police.yaw) + (t.z - police.z) * -Math.cos(police.yaw)) /
        Math.max(0.1, dist);
      // Si SU oficial sigue a pie (peleando o volviendo), el patrullero lo espera frenado:
      // jamás arranca la persecución él solo dejándolo tirado lejos. Cuando el oficial se
      // sube, el auto reanuda la caza. Solo persigue vacío si ya no queda ningún oficial
      // vivo de este auto (y el sospechoso va en vehículo).
      const hasFootOfficer = this.policeOfficerSlots.some(
        (s) =>
          s.state &&
          s.state.behavior !== 'dead' &&
          s.state.behavior !== 'in_car' &&
          s.state.carSlotIndex === unit.slotIdx
      );
      const holdAsCover =
        unit.dismounted && (hasFootOfficer || (!inCar && !this.inHeli && !this.inBoat));
      const parkBroadside = !inCar && !this.inHeli && !this.inBoat;

      for (let s = 0; s < subSteps; s++) {
        const pInRiver = isPointInWater(police.x, police.z, 0.35);
        const pin =
          holdAsCover || police.flooded
            ? { ...IDLE_CAR_INPUT, handbrakeHeld: !police.flooded && Math.abs(police.speed) > 0.65 }
            : computePoliceInput(
                police,
                unit.brain,
                { x: t.x, z: t.z, vx: tvx, vz: tvz, inCar: t.inCar },
                this.staticBoxes,
                subDt,
                parkBroadside
              );
        const polRes = stepCarPhysics(police, pin, this.staticBoxes, subDt, {
          baseFloorY: pInRiver ? getRiverBedY(police.x, police.z) : 0,
          disableDrive: Boolean(police.flooded),
        });
        if (pInRiver || police.flooded) {
          const pWater = stepCarWaterPhysics(police, this.vfxTime, subDt, this.harbor.ripples);
          if (pWater.splashStrength > 0.35 && this.carWaterSplashTimer <= 0) {
            this.harbor.spawnSplash(police.x, police.z, pWater.splashStrength, 10);
            this.carWaterSplashTimer = 0.22;
          }
          if (pWater.inWater) {
            for (const b of this.harbor.buoys) {
              const hit = resolveActorVsBuoy(police, 1.85, 0.9, b.body, 0.85, 1.65, 0.04);
              if (hit.collided && hit.impactSpeed > 1.2 && this.buoyHitCooldown <= 0) {
                this.harbor.spawnSplash(hit.hitX, hit.hitZ, Math.min(1.5, hit.impactSpeed * 0.25), 8);
                this.buoyHitCooldown = 0.16;
              }
            }
          }
        }
        this.registerWallImpact(unit.damage, police, polRes);
        this.resolveCarVsHelicopters(police);

        for (const slot of this.worldCars) {
          if (slot.damage.destroyed) continue;
          const pair = resolveCarPair(slot.state, police, 1, unit.variant === 'pickup' ? 1.8 : 1.6);
          if (pair.collided && pair.contact && pair.impact > 2.5) {
            this.onCarCrash(slot.state, slot.damage, police, unit.damage, pair.contact);
          }
        }

        for (let j = uIdx + 1; j < this.policeCarUnits.length; j++) {
          const other = this.policeCarUnits[j];
          if (other.damage.destroyed) continue;
          const pair = resolveCarPair(police, other.car, 1.6, 1.6);
          if (pair.collided && pair.contact && pair.impact > 2.5) {
            this.onCarCrash(police, unit.damage, other.car, other.damage, pair.contact);
          }
        }

        if (!inCar && !this.inHeli && !this.inBoat) {
          const dxp = this.player.x - police.x;
          const dzp = this.player.z - police.z;
          const cosY = Math.cos(police.yaw);
          const sinY = Math.sin(police.yaw);
          const localX = dxp * cosY - dzp * sinY;
          const localZ = dxp * sinY + dzp * cosY;
          const pSpeed = Math.abs(police.speed);
          if (
            Math.abs(localX) < 1.38 &&
            Math.abs(localZ) < 2.55 &&
            Math.abs(this.player.y - police.y) < 1.65 &&
            pSpeed > 2.8 &&
            this.policeKnockCd <= 0 &&
            this.ragdoll.phase === 'none'
          ) {
            const hitImp = computeVehicleRagdollImpulse(this.player, police);
            this.reloading = false;
            this.reloadTimer = 0;
            this.attackAnimTimer = -1;
            this.aimToggled = false;
            triggerPlayerRagdoll(this.ragdoll, this.player, 'vehicle', hitImp.vx, hitImp.vy, hitImp.vz);
            this.trauma = Math.min(1, this.trauma + Math.min(0.85, 0.45 + hitImp.impactSeverity * 0.35));
            this.sound.playImpact('metal');
            this.sound.playBodyFallImpact(Math.max(0.75, hitImp.impactSeverity));
            police.speed *= 0.992;
            police.vx *= 0.992;
            police.vz *= 0.992;
            this.policeKnockCd = 1.1;
            this.emitHud();
          }
        }

        // Fast cruiser can also knock living officers out of the way if accidentally hit at speed
        for (const oSlot of this.policeOfficerSlots) {
          const ost = oSlot.state;
          if (!ost || ost.behavior === 'dead' || ost.behavior === 'in_car') continue;
          if (Math.abs(police.speed) > 6.5 && Math.hypot(ost.x - police.x, ost.z - police.z) < 2.15) {
            ost.hp -= 45;
            ost.painTimer = 0.5;
            if (ost.hp <= 0) {
              this.killOfficer(oSlot, false);
            }
          }
        }
      }

      if ((unit.brain.teleportRequest || police.y < -5 || dist > 115) && wantedLevel > 0) {
        this.teleportPoliceUnit(unit);
      }

      if (
        wantedLevel > 0 &&
        !unit.dismounted &&
        !inCar &&
        !this.inHeli &&
        !this.inBoat &&
        Math.abs(police.speed) < 2.2 &&
        (dist < 20.5 || (dist < 24 && Math.abs(fwdDotToTarget) < 0.55))
      ) {
        this.dismountOfficersFromCar(unit, wantedLevel);
      }
    }

    // 2) Step police helicopters
    for (let hIdx = 0; hIdx < this.policeHeliUnits.length; hIdx++) {
      const hu = this.policeHeliUnits[hIdx];
      const ph = hu.state;
      let phExplodedNow = false;
      for (let s = 0; s < subSteps; s++) {
        const pInput =
          ph.damageState === 'burning' || ph.exploded
            ? IDLE_HELI_INPUT
            : computePoliceHeliInput(
                ph,
                t.x + (hIdx === 1 ? 16 : -10),
                targetY + hIdx * 4,
                t.z + (hIdx === 1 ? -14 : 8),
                tvx,
                tvz,
                subDt
              );
        const phRes = stepHelicopterPhysics(ph, pInput, this.staticBoxes, subDt);
        if (phRes.explodedNow) phExplodedNow = true;
      }
      if (phExplodedNow) {
        this.handleHeliExplosion(ph, hu.model);
      }
      this.emitHeliDamageVfx(ph, dt);
      applyHelicopterPose(hu.model, ph, this.vfxTime);
      hu.model.root.visible = true;

      if (ph.exploded && ph.respawnTimer > 11 && wantedLevel >= 5) {
        const variant = POLICE_HELI_VARIANTS[this.policeHeliVariantIdx % POLICE_HELI_VARIANTS.length];
        this.policeHeliVariantIdx += 1;
        const ang = t.yaw + Math.PI * 0.65 + (Math.random() - 0.5) * 1.1;
        const sx = t.x + Math.sin(ang) * 52;
        const sz = t.z + Math.cos(ang) * 52;
        const fresh = createHelicopterState(sx, 26 + hIdx * 5, sz, Math.atan2(sx - t.x, sz - t.z), {
          isPolice: true,
          policeVariant: variant,
        });
        fresh.engineOn = true;
        fresh.rotorRpm = 0.88;
        fresh.rotorBlur = 0.92;
        fresh.grounded = false;
        fresh.agl = 26 + hIdx * 5;
        hu.state = fresh;
        clearHelicopterBulletHoles(hu.model);
        applyPoliceLivery(hu.model, variant);
        applyHelicopterPose(hu.model, fresh, this.vfxTime);
      }
    }

    // 2b) Quitar autos vacíos (ya soltaron a todos sus oficiales y están lejos): después salen autos nuevos
    {
      const pt = this.chaseTarget();
      for (let i = this.policeCarUnits.length - 1; i >= 0; i--) {
        const u = this.policeCarUnits[i];
        if (!u.dismountedOnce) continue;
        const alive = this.policeOfficerSlots.some(
          (s) => s.state && s.state.behavior !== 'dead' && s.state.carSlotIndex === u.slotIdx
        );
        if (alive || Math.hypot(u.car.x - pt.x, u.car.z - pt.z) < 45 || this.isSpotVisibleToPlayer(u.car.x, u.car.z)) continue;
        this.policeCarUnits.splice(i, 1);
        const pair = this.policeCarShells[u.slotIdx];
        if (pair) {
          pair.carModel.root.visible = false;
          pair.pickupModel.root.visible = false;
        }
      }
    }

    // 2c) Blue Police Pursuit Boat — strictly deploys & pursues ONLY when wanted >= 1 AND player is escaping by boat
    {
      const pursueByWater = shouldPursueWithPoliceBoat(wantedLevel, this.inBoat);
      if (pursueByWater) {
        this.policeBoatPursuitGrace = 3.5;
        if (!this.policeBoatUnit) {
          this.policeBoatRespawnTimer = Math.max(0, this.policeBoatRespawnTimer - dt);
          if (this.policeBoatRespawnTimer <= 0) {
            const sp = findPoliceBoatSpawn(t.x, t.z, t.yaw);
            const pb = createBoatState('police-boat', sp.x, sp.z, sp.yaw, {
              livery: 'police_blue',
              displayName: 'Lancha Policial',
              isPolice: true,
              moored: false,
            });
            pb.vx = -Math.sin(sp.yaw) * 6.5;
            pb.vz = -Math.cos(sp.yaw) * 6.5;
            clearBoatBulletHoles(this.policeBoatModel);
            applyBoatPose(this.policeBoatModel, pb, this.vfxTime);
            this.policeBoatModel.root.visible = true;
            this.policeBoatUnit = {
              boat: pb,
              model: this.policeBoatModel,
              fireCooldown: 0.7,
              burstLeft: 0,
              burstTimer: 0,
            };
          }
        }
      } else if (this.policeBoatUnit) {
        this.policeBoatPursuitGrace -= dt;
        const pb = this.policeBoatUnit.boat;
        const dFromTarget = Math.hypot(pb.x - t.x, pb.z - t.z);
        if (
          wantedLevel <= 0 ||
          this.policeBoatPursuitGrace <= -5.5 ||
          (this.policeBoatPursuitGrace <= 0 && (!this.isSpotVisibleToPlayer(pb.x, pb.z) || dFromTarget > 72))
        ) {
          this.policeBoatUnit = null;
          this.policeBoatModel.root.visible = false;
          clearBoatBulletHoles(this.policeBoatModel);
        }
      }

      if (this.policeBoatUnit) {
        const pb = this.policeBoatUnit.boat;
        let pbSlam = 0;
        let pbSlamX = pb.x;
        let pbSlamZ = pb.z;
        let pbWallImpact = 0;

        for (let s = 0; s < subSteps; s++) {
          const aiIn = pursueByWater
            ? stepPoliceBoatAI(pb, t.x, t.z, tvx, tvz, wantedLevel, subDt)
            : IDLE_BOAT_INPUT;
          const bRes = stepBoatPhysics(pb, aiIn, this.staticBoxes, this.vfxTime, subDt, this.harbor.ripples);
          if (bRes.slamSpeed > pbSlam) {
            pbSlam = bRes.slamSpeed;
            pbSlamX = bRes.splashX;
            pbSlamZ = bRes.splashZ;
          }
          if (bRes.wallImpactSpeed > pbWallImpact) {
            pbWallImpact = bRes.wallImpactSpeed;
          }
          if (bRes.inWater) {
            for (const buoy of this.harbor.buoys) {
              const hit = resolveActorVsBuoy(pb, 1.55, 0.75, buoy.body, 0.85, 1.75, 0.05);
              if (hit.collided && hit.impactSpeed > 1.2 && this.buoyHitCooldown <= 0) {
                this.harbor.spawnSplash(hit.hitX, hit.hitZ, Math.min(1.6, 0.4 + hit.impactSpeed * 0.2), 8);
                this.buoyHitCooldown = 0.16;
              }
            }
          }
          for (let bIdx = 0; bIdx < this.worldBoats.length; bIdx++) {
            const civ = this.worldBoats[bIdx].boat;
            const pair = resolveBoatPair(pb, civ);
            if (pair.collided && pair.impactSpeed > 2.2) {
              this.harbor.spawnSplash(pair.hitX, pair.hitZ, Math.min(1.8, 0.5 + pair.impactSpeed * 0.14), 10);
              this.sound.playImpact('metal');
              if (this.inBoat && bIdx === this.activeBoatIndex) {
                this.trauma = Math.min(1, this.trauma + Math.min(0.65, pair.impactSpeed * 0.055));
                this.emitHud();
              }
            }
          }
        }

        if (pbSlam > 2.0) {
          this.harbor.spawnSplash(pbSlamX, pbSlamZ, Math.min(2.0, pbSlam * 0.28), 12);
        }
        if (pbWallImpact > 4.2) {
          this.sound.playImpact('metal');
        }
        if (!pb.sunk && !pb.airborne && Math.abs(pb.forwardSpeed) > 6.5 && Math.random() < dt * 9) {
          const sx = pb.x + Math.sin(pb.yaw) * 3.1;
          const sz = pb.z + Math.cos(pb.yaw) * 3.1;
          this.harbor.spawnSplash(sx, sz, Math.min(1.1, 0.3 + Math.abs(pb.forwardSpeed) * 0.03), 4);
        }
        this.emitBoatDamageVfx(pb, dt);
        applyBoatPose(this.policeBoatUnit.model, pb, this.vfxTime);
        this.policeBoatUnit.model.root.visible = true;

        // Tactical deck gunfire when closing on fleeing wanted boat
        if (pursueByWater && !pb.sunk && pb.damageState !== 'burning') {
          const dBoat = Math.hypot(t.x - pb.x, t.z - pb.z);
          if (dBoat < 64 && dBoat > 3.5) {
            pb.fireCooldown -= dt;
            if (pb.fireCooldown <= 0) {
              pb.fireCooldown = wantedLevel >= 4 ? 0.24 : wantedLevel >= 2 ? 0.36 : 0.62;
              const ox = pb.x - Math.sin(pb.yaw) * 0.4;
              const oy = pb.y + 1.65;
              const oz = pb.z - Math.cos(pb.yaw) * 0.4;
              if (hasPoliceLineOfSight(ox, oy, oz, t.x, targetY + 0.9, t.z, this.staticBoxes)) {
                let sdx = t.x - ox + (Math.random() - 0.5) * 1.9;
                let sdy = targetY + 0.85 - oy + (Math.random() - 0.5) * 0.8;
                let sdz = t.z - oz + (Math.random() - 0.5) * 1.9;
                const slen = Math.hypot(sdx, sdy, sdz) || 1;
                sdx /= slen;
                sdy /= slen;
                sdz /= slen;
                const vol = Math.max(0.18, Math.min(0.8, 1 - dBoat / 75));
                this.sound.playGunshot('smg', vol);
                this.resolvePoliceShot(ox, oy, oz, sdx, sdy, sdz, 'smg');
              }
            }
          }
        }

        if (pb.sunk && pb.respawnTimer > 8.5 && pursueByWater) {
          this.policeBoatUnit = null;
          this.policeBoatModel.root.visible = false;
          this.policeBoatRespawnTimer = wantedLevel >= 4 ? 4.0 : 7.5;
        }
      }
    }

    // 3) Step gradual 1★ reinforcement & replacement foot officers
    if (wantedLevel > 0) {
      const targets = getSquadTargetsForLevel(wantedLevel);
      const living = this.countLivingOfficers();
      if (living < targets.maxFootOfficers) {
        this.officerReinforceTimer += dt;
        const interval = wantedLevel === 1 ? 8.5 : 10.5;
        if (this.officerReinforceTimer >= interval) {
          this.officerReinforceTimer = 0;
          if (targets.cars === 0 || this.activeChasePoliceCars() === 0) {
            const spot = this.findHiddenPoliceSpawn(t.yaw + (Math.random() - 0.5) * 1.8, 25);
            if (spot) this.spawnFootOfficer(spot.x, spot.z, spot.yaw, wantedLevel, -1);
          } else {
            // Refuerzo desde un patrullero que aún no soltó oficial; si su oficial ya
            // volvió a subirse, ese auto no cuenta (¡ya lleva gente!).
            const standbyCar = this.policeCarUnits.find(
              (u) =>
                !u.damage.burning &&
                !u.dismountedOnce &&
                u.dismountCooldown <= 0 &&
                !this.policeOfficerSlots.some(
                  (s2) => s2.state && s2.state.behavior === 'in_car' && s2.state.carSlotIndex === u.slotIdx
                )
            );
            if (standbyCar) {
              standbyCar.dismounted = false;
              this.dismountOfficersFromCar(standbyCar, wantedLevel);
            }
          }
        }
      } else {
        this.officerReinforceTimer = 0;
      }
    }

    // 4) Build cover obstacles (all police + civilian cars) & step 76-bone police officers
    const coverCars: CoverCarObstacle[] = [];
    for (const u of this.policeCarUnits) {
      if (!u.damage.destroyed) {
        coverCars.push({
          id: u.id,
          x: u.car.x,
          z: u.car.z,
          yaw: u.car.yaw,
          halfW: u.car.bodyHalfW ?? CAR_HALF_W,
          halfL: u.car.bodyHalfL ?? CAR_HALF_L,
          isPoliceCar: true,
          burning: u.damage.burning,
          slotIdx: u.slotIdx,
        });
      }
    }
    for (const slot of this.worldCars) {
      if (!slot.damage.destroyed && !(inCar && slot === this.activeCarSlot)) {
        coverCars.push({
          id: slot.id,
          x: slot.state.x,
          z: slot.state.z,
          yaw: slot.state.yaw,
          halfW: slot.state.bodyHalfW ?? CAR_HALF_W,
          halfL: slot.state.bodyHalfL ?? CAR_HALF_L,
          isPoliceCar: false,
          burning: slot.damage.burning,
        });
      }
    }

    const activeStates: PoliceOfficerState[] = [];
    for (const s of this.policeOfficerSlots) {
      if (s.state) activeStates.push(s.state);
    }

    let anyOfficerSpotted = false;
    const muzVec = this.officerMuzzleScratch;

    for (const slot of this.policeOfficerSlots) {
      const st = slot.state;
      const rig = slot.rig;
      if (!st || !rig) continue;

      if (st.behavior === 'dead') {
        st.deadTimer += dt;
        if (!shouldFreezeDeadOfficerRig(st.deadTimer)) {
          rig.update({
            dt,
            timeSec: this.vfxTime + st.id * 0.71,
            mode: 'third_person_foot',
            camera: this.camera,
            fpState: this.fpRig.getHandState(),
            playerX: st.x,
            playerY: st.y,
            playerZ: st.z,
            playerYaw: st.yaw,
            playerPitch: st.aimPitch,
            walkDist: st.walkDist,
            speedRatio: 0,
            isSprinting: false,
            grounded: true,
            airVelY: 0,
            climbProgress: -1,
            attackProgress: -1,
            attackSide: 0,
            reloadProgress: -1,
            weapon: st.weapon,
            aiming: false,
            recoilKick: 0,
            strafeInput: 0,
            walkDir: st.walkDir,
            crouch: st.crouch,
            expression: 'dead',
            deadPose: { fallPitch: st.fallPitch, fallRoll: st.fallRoll, deadTimer: st.deadTimer },
          });
        }
        if (
          st.deadTimer > BODY_FORCE_DESPAWN_SEC ||
          (st.deadTimer > BODY_DESPAWN_SEC && !this.isSpotVisibleToPlayer(st.x, st.z))
        ) {
          slot.state = null;
          slot.deathDelay = 0;
          rig.root.visible = false;
        }
        continue;
      }

      // Oficial viajando DENTRO de su patrullero: sigue al auto, oculto e intocable
      if (st.behavior === 'in_car') {
        const cu = this.policeCarUnits.find((u) => u.slotIdx === st.carSlotIndex);
        if (!cu || cu.damage.destroyed) {
          // Perdió el auto (destruido/reciclado): queda a pie
          st.behavior = 'advancing';
          st.stateTimer = 0.3;
          st.hasCar = false;
          rig.root.visible = true;
        } else if (cu.damage.burning) {
          // ¡El patrullero arde con él dentro! Se baja de emergencia y huye del fuego
          const sideX = Math.cos(cu.car.yaw) * 2.6;
          const sideZ = -Math.sin(cu.car.yaw) * 2.6;
          st.x = cu.car.x + sideX;
          st.z = cu.car.z + sideZ;
          st.y = cu.car.y;
          st.behavior = 'advancing';
          st.stateTimer = 0.3;
          st.hasCar = false;
          st.fleeTimer = 1.5;
          st.fleeFromX = cu.car.x;
          st.fleeFromZ = cu.car.z;
          rig.root.visible = true;
          this.sound.playCarDoor(false);
        } else {
          st.x = cu.car.x;
          st.z = cu.car.z;
          st.y = cu.car.y;
          st.vx = 0;
          st.vz = 0;
          rig.root.visible = false;
          continue;
        }
      }

      // Sincroniza "mi patrullero": a dónde volver a subirse si el sospechoso huye lejos
      st.hasCar = false;
      if (st.carSlotIndex >= 0) {
        const myUnit = this.policeCarUnits.find(
          (u) => u.slotIdx === st.carSlotIndex && !u.damage.burning && !u.damage.destroyed
        );
        if (myUnit) {
          st.hasCar = true;
          st.carX = myUnit.car.x;
          st.carZ = myUnit.car.z;
          st.carYaw = myUnit.car.yaw;
        }
      }

      // Coches ardiendo cerca (a punto de explotar): huyen aunque estén cubiertos tras ellos
      for (const cc of coverCars) {
        if (!cc.burning) continue;
        const dBurn = Math.hypot(st.x - cc.x, st.z - cc.z);
        if (dBurn < 7.5) {
          st.fleeTimer = 1.45;
          st.fleeFromX = cc.x;
          st.fleeFromZ = cc.z;
          if (st.coverId === cc.id) {
            st.coverId = null;
            st.behavior = 'advancing';
            st.stateTimer = 0.25;
          }
        }
      }

      const dOfficer = Math.hypot(t.x - st.x, t.z - st.z);
      const officerSpotted =
        dOfficer < 46 &&
        hasPoliceLineOfSight(st.x, st.y + 1.45, st.z, t.x, targetY + 1.1, t.z, this.staticBoxes, coverCars);
      if (officerSpotted) anyOfficerSpotted = true;

      const stepRes = stepPoliceOfficerAI(
        st,
        t.x,
        targetY,
        t.z,
        targetSpeed,
        officerSpotted,
        this.policeSearchX,
        this.policeSearchZ,
        coverCars,
        this.staticBoxes,
        activeStates,
        dt,
        Math.random,
        inCar || this.inHeli || this.inBoat,
        tvx,
        tvz
      );

      // Llegó a la puerta de su patrullero: se sube y el auto reanuda la persecución
      if (st.boardCarRequest) {
        st.boardCarRequest = false;
        const bu = this.policeCarUnits.find((u) => u.slotIdx === st.carSlotIndex);
        const alreadyBoarded = this.policeOfficerSlots.some(
          (s2) =>
            s2.state &&
            s2.state !== st &&
            s2.state.behavior === 'in_car' &&
            s2.state.carSlotIndex === st.carSlotIndex
        );
        if (bu && !bu.damage.burning && !bu.damage.destroyed && !alreadyBoarded) {
          bu.dismounted = false;
          bu.dismountedOnce = false;
          rig.root.visible = false;
          this.sound.playCarDoor(true);
        } else {
          // El auto ya no está (o ya lleva a otro): se queda a pie
          st.hasCar = false;
          st.behavior = 'advancing';
          st.stateTimer = 0.4;
          rig.root.visible = true;
        }
      }

      // Update 76-bone skeletal pose + tactical weapon + crouch + facial expression
      rig.update({
        dt,
        timeSec: this.vfxTime + st.id * 0.71,
        mode: 'third_person_foot',
        camera: this.camera,
        fpState: this.fpRig.getHandState(),
        playerX: st.x,
        playerY: st.y,
        playerZ: st.z,
        playerYaw: st.yaw,
        playerPitch: st.aimPitch,
        walkDist: st.walkDist,
        speedRatio: st.speedRatio,
        isSprinting: st.speedRatio > 0.85,
        grounded: true,
        airVelY: 0,
        climbProgress: -1,
        attackProgress: -1,
        attackSide: 0,
        reloadProgress: st.behavior === 'reloading' ? 1 - Math.max(0, st.reloadTimer / st.reloadDuration) : -1,
        weapon: st.weapon,
        aiming: st.aiming,
        recoilKick: st.recoilKick,
        strafeInput: st.strafeRatio,
        walkDir: st.walkDir,
        crouch: st.crouch,
        expression: st.expression,
      });

      if (stepRes.firedShot) {
        const muzPos = rig.getMuzzleWorldPosition(muzVec);
        const sx = muzPos ? muzPos.x : stepRes.shotOriginX;
        const sy = muzPos ? muzPos.y : stepRes.shotOriginY;
        const sz = muzPos ? muzPos.z : stepRes.shotOriginZ;
        const vol = Math.max(0.14, Math.min(0.82, 1 - dOfficer / 55));
        this.sound.playGunshot(stepRes.weapon, vol);
        this.resolvePoliceShot(sx, sy, sz, stepRes.shotDirX, stepRes.shotDirY, stepRes.shotDirZ, stepRes.weapon);
      }
    }

    // 5) Check overall police line-of-sight (officers + cruisers + helicopters) & radar evasion decay
    let anyCarSpotted = false;
    for (const u of this.policeCarUnits) {
      if (u.damage.burning) continue;
      const d = Math.hypot(t.x - u.car.x, t.z - u.car.z);
      if (d < 44 && hasPoliceLineOfSight(u.car.x, u.car.y + 1.25, u.car.z, t.x, targetY + 1.0, t.z, this.staticBoxes)) {
        anyCarSpotted = true;
        break;
      }
    }
    let anyHeliSpotted = false;
    for (const hu of this.policeHeliUnits) {
      if (hu.state.exploded) continue;
      const d = Math.hypot(t.x - hu.state.x, t.z - hu.state.z);
      if (d < 78) {
        anyHeliSpotted = true;
        break;
      }
    }
    const anyBoatSpotted =
      this.policeBoatUnit !== null &&
      !this.policeBoatUnit.boat.sunk &&
      this.policeBoatUnit.boat.damageState !== 'burning' &&
      Math.hypot(t.x - this.policeBoatUnit.boat.x, t.z - this.policeBoatUnit.boat.z) < 72 &&
      hasPoliceLineOfSight(
        this.policeBoatUnit.boat.x,
        this.policeBoatUnit.boat.y + 1.6,
        this.policeBoatUnit.boat.z,
        t.x,
        targetY + 1.0,
        t.z,
        this.staticBoxes
      );

    const spotted = anyOfficerSpotted || anyCarSpotted || anyHeliSpotted || anyBoatSpotted;
    if (spotted) {
      const searchFollow = 1 - Math.exp(-1.6 * dt);
      this.policeSearchX += (t.x - this.policeSearchX) * searchFollow;
      this.policeSearchZ += (t.z - this.policeSearchZ) * searchFollow;
    }
    this.policeSearchRadius = 38 + wantedLevel * 7;

    if (wantedLevel > 0) {
      const ev = stepWantedEvasion({
        heat: this.policeHeat,
        wantedLevel,
        evadeTimer: this.wantedEvadeTimer,
        playerX: t.x,
        playerZ: t.z,
        searchX: this.policeSearchX,
        searchZ: this.policeSearchZ,
        searchRadius: this.policeSearchRadius,
        spotted,
        dt,
      });
      this.policeHeat = ev.heat;
      this.wantedEvadeTimer = ev.evadeTimer;
      this.wantedEvading = ev.evading;

      if (ev.starDropped) {
        const newLvl = this.getWantedLevel();
        if (newLvl <= 0) {
          this.despawnPolice();
        }
        this.emitHud();
      }
    } else {
      // Sin nadie buscándote, el calor de los delitos se enfría si no sigues cometiéndolos
      if (this.policeHeat > 0 && performance.now() - this.lastCrimeAt > 6000) {
        this.policeHeat = Math.max(0, this.policeHeat - 2 * dt);
      }
      this.wantedEvading = false;
      this.wantedEvadeTimer = 0;
    }
  }

  private resolvePoliceShot(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    weapon: FirearmId
  ): void {
    const spec = WEAPONS[weapon];
    let bestDist = 62;
    let hitGround = false;
    let hitPointX = ox + dx * bestDist;
    let hitPointY = oy + dy * bestDist;
    let hitPointZ = oz + dz * bestDist;
    let hitNX = -dx;
    let hitNY = -dy;
    let hitNZ = -dz;
    let hitBox: StaticBox | null = null;

    for (const box of this.staticBoxes) {
      const res = raycastAABB(
        ox, oy, oz, dx, dy, dz,
        box.minX, box.minY, box.minZ,
        box.maxX, box.maxY, box.maxZ,
        bestDist
      );
      if (res && res.distance < bestDist) {
        bestDist = res.distance;
        hitPointX = res.pointX;
        hitPointY = res.pointY;
        hitPointZ = res.pointZ;
        hitNX = res.normalX;
        hitNY = res.normalY;
        hitNZ = res.normalZ;
        hitBox = box;
        hitGround = false;
      }
    }

    const gHit = raycastGround(ox, oy, oz, dx, dy, dz, bestDist);
    if (gHit && gHit.distance < bestDist) {
      bestDist = gHit.distance;
      hitPointX = gHit.pointX;
      hitPointY = gHit.pointY;
      hitPointZ = gHit.pointZ;
      hitNX = gHit.normalX;
      hitNY = gHit.normalY;
      hitNZ = gHit.normalZ;
      hitBox = null;
      hitGround = true;
    }

    // Check player car/heli or player body AABB
    if (this.inHeli) {
      const h = this.heliState;
      const toX = h.x - ox;
      const toY = h.y + 1.5 - oy;
      const toZ = h.z - oz;
      const proj = toX * dx + toY * dy + toZ * dz;
      if (proj > 0 && proj < bestDist) {
        const perp = Math.hypot(toX - dx * proj, toY - dy * proj, toZ - dz * proj);
        if (perp < 2.2) {
          this.spawnTracer(ox, oy, oz, dx, dy, dz, proj);
          this.sound.playImpact('metal');
          const dmgRes = applyHelicopterDamage(h, spec.damage * 0.45, 'fuselage', dx, dy, dz);
          if (dmgRes.triggeredExplosion) this.handleHeliExplosion(h, this.heliModel);
          this.emitHud();
          return;
        }
      }
    } else if (this.player.inCar) {
      const car = this.activeCar;
      const o = localFromWorld(car, ox, oy, oz);
      const dl = localDirXZ(car, dx, dz);
      const cHit = raycastAABB(
        o.x, o.y, o.z, dl.x, dy, dl.z,
        -CAR_HALF_W, 0.1, -CAR_HALF_L,
        CAR_HALF_W, 1.6, CAR_HALF_L,
        bestDist
      );
      if (cHit && cHit.distance < bestDist) {
        this.spawnTracer(ox, oy, oz, dx, dy, dz, cHit.distance);
        this.sound.playBulletSurfaceImpact('car_metal');
        this.spawnSparkBurst(
          ox + dx * cHit.distance,
          oy + dy * cHit.distance,
          oz + dz * cHit.distance,
          -dx * 2,
          -dz * 2,
          4,
          4.5
        );
        const slot = this.activeCarSlot;
        slot.damage.health = Math.max(0, slot.damage.health - spec.damage * 0.55);
        slot.damage.dirty = true;
        return;
      }
    } else if (this.inBoat) {
      const b = this.activeBoat;
      const toX = b.x - ox;
      const toY = b.y + 0.65 - oy;
      const toZ = b.z - oz;
      const proj = toX * dx + toY * dy + toZ * dz;
      if (proj > 0 && proj < bestDist) {
        const perp = Math.hypot(toX - dx * proj, toY - dy * proj, toZ - dz * proj);
        if (perp < 1.95) {
          this.spawnTracer(ox, oy, oz, dx, dy, dz, proj);
          this.sound.playImpact('metal');
          this.spawnSparkBurst(ox + dx * proj, oy + dy * proj, oz + dz * proj, -dx * 2, -dz * 2, 4, 4.5);
          const dmgRes = applyBoatDamage(b, spec.damage * 0.42);
          if (dmgRes.destroyedNow) {
            this.sound.playExplosion();
            this.trauma = Math.min(1, this.trauma + 0.65);
          }
          this.emitHud();
          return;
        }
      }
    } else {
      const pHit = raycastAABB(
        ox, oy, oz, dx, dy, dz,
        this.player.x - 0.36, this.player.y + 0.05, this.player.z - 0.36,
        this.player.x + 0.36, this.player.y + 1.75, this.player.z + 0.36,
        bestDist
      );
      if (pHit && pHit.distance < bestDist) {
        this.spawnTracer(ox, oy, oz, dx, dy, dz, pHit.distance);
        this.playerDamageFlash = 1.0;
        this.trauma = Math.min(1, this.trauma + 0.24);
        this.sound.playImpact('soft');
        this.playerHitStreak += 1;
        this.playerHitResetTimer = 2.6;
        if (this.playerHitStreak >= 4 && this.ragdoll.phase === 'none') {
          this.playerHitStreak = 0;
          triggerPlayerRagdoll(this.ragdoll, this.player, 'explosion', dx * 4.2, 2.2, dz * 4.2);
          this.sound.playBodyFallImpact(0.7);
        }
        this.emitHud();
        return;
      }
    }

    this.spawnTracer(ox, oy, oz, dx, dy, dz, bestDist);

    if (hitBox || hitGround) {
      const surface: ImpactSurfaceType = hitBox ? classifyStaticBoxSurface(hitBox.id) : 'asphalt';
      this.impactSystem.spawnStaticImpact(hitPointX, hitPointY, hitPointZ, hitNX, hitNY, hitNZ, surface, true);
      this.spawnImpactParticles(hitPointX, hitPointY, hitPointZ, hitNX, hitNY, hitNZ, 4, 4.2, 0xe8d9b0, 0x7c828d, 0.045, 1);
    }
  }

  private updatePoliceVisuals(dt: number): void {
    for (let i = 0; i < MAX_POLICE_CARS; i++) {
      const pair = this.policeCarShells[i];
      const unit = this.policeCarUnits.find((u) => u.slotIdx === i);
      if (!unit) {
        pair.carModel.root.visible = false;
        pair.pickupModel.root.visible = false;
        continue;
      }
      pair.carModel.root.visible = unit.variant === 'car' && this.assetsLoaded;
      pair.pickupModel.root.visible = unit.variant === 'pickup' && this.assetsLoaded;
      const m = this.getPoliceCarModel(unit);
      this.applyCarPose(m, unit.car, unit.damage.flat);
    }

    const hasActivePoliceBoat =
      this.policeBoatUnit !== null &&
      !this.policeBoatUnit.boat.sunk &&
      this.policeBoatUnit.boat.damageState !== 'burning';

    if (this.policeCarUnits.length === 0 && !hasActivePoliceBoat) {
      this.sound.updateSiren(false, 0);
      return;
    }

    const t = this.chaseTarget();
    let minDist = Infinity;
    let anySiren = false;
    for (const unit of this.policeCarUnits) {
      if (!unit.damage.burning) {
        anySiren = true;
        const d = Math.hypot(unit.car.x - t.x, unit.car.z - t.z);
        if (d < minDist) minDist = d;
      }
    }
    if (hasActivePoliceBoat && this.policeBoatUnit) {
      anySiren = true;
      const dBoat = Math.hypot(this.policeBoatUnit.boat.x - t.x, this.policeBoatUnit.boat.z - t.z);
      if (dBoat < minDist) minDist = dBoat;
    }
    const playing = this.phase === 'playing' && anySiren;
    this.sound.updateSiren(playing, Number.isFinite(minDist) ? minDist : 60);
    if (playing) this.policeLightTime += dt;

    const flash = Math.sin(this.policeLightTime * Math.PI * 2 * 2.6);
    const blueOn = flash > 0;
    const redOn = flash < 0;
    for (const unit of this.policeCarUnits) {
      const m = this.getPoliceCarModel(unit);
      const unitPlaying = playing && !unit.damage.burning;
      if (m.lightBlueMat) m.lightBlueMat.emissiveIntensity = unitPlaying && blueOn ? 3.2 : 0.25;
      if (m.lightRedMat) m.lightRedMat.emissiveIntensity = unitPlaying && redOn ? 3.2 : 0.25;
      if (m.blueLight) m.blueLight.intensity = unitPlaying && blueOn ? 9 : 0;
      if (m.redLight) m.redLight.intensity = unitPlaying && redOn ? 9 : 0;
    }
  }

  private computeClimbGrip(): ClimbGrip {
    const p = this.player;
    const fx = -Math.sin(p.yaw);
    const fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw);
    const rz = -Math.sin(p.yaw);
    // Exact top corner rim on the column/wall; pull wrist slightly back so palm + fingers press flush ON TOP
    const gx = (p.climbEdgeX ?? ((p.climbGrabX ?? p.x) + fx * 0.48)) - fx * 0.045;
    const gz = (p.climbEdgeZ ?? ((p.climbGrabZ ?? p.z) + fz * 0.48)) - fz * 0.045;
    const gy = (p.climbEdgeY ?? p.climbEndY) + 0.015;
    const cx = p.x;
    const cy = p.y + PLAYER_EYE_HEIGHT;
    const cz = p.z;
    const clampGrip = (pt: { x: number; y: number; z: number }) => {
      // Preserve full upward/forward direction onto tall column tops within anatomical arm reach
      const len = Math.hypot(pt.x, pt.y, pt.z);
      const maxReach = 0.78;
      const scale = len > maxReach ? maxReach / len : 1;
      return {
        x: pt.x * scale,
        y: Math.max(-0.55, Math.min(0.68, pt.y * scale)),
        z: Math.max(-0.78, Math.min(-0.12, pt.z * scale)),
      };
    };
    return {
      left: clampGrip(this.worldToCamLocal(gx - rx * 0.19, gy, gz - rz * 0.19, cx, cy, cz, p.yaw, p.pitch)),
      right: clampGrip(this.worldToCamLocal(gx + rx * 0.19, gy, gz + rz * 0.19, cx, cy, cz, p.yaw, p.pitch)),
    };
  }

  private worldToCamLocal(
    wx: number,
    wy: number,
    wz: number,
    cx: number,
    cy: number,
    cz: number,
    yaw: number,
    pitch: number
  ): { x: number; y: number; z: number } {
    return worldToCameraLocal(wx, wy, wz, cx, cy, cz, yaw, pitch);
  }

  // ---------------- Car damage, tires & burning motion ----------------

  private solidCarsForPlayer(): CarState[] {
    const list = this.solidCarsScratch;
    list.length = 0;
    for (const slot of this.worldCars) {
      if (!slot.damage.destroyed) list.push(slot.state);
    }
    for (const u of this.policeCarUnits) {
      if (!u.damage.destroyed) list.push(u.car);
    }
    return list;
  }

  private syncFlatOnCar(car: CarState, d: CarDamage): void {
    car.flatTires = flatCount(d);
    car.flatMask = [d.flat[0], d.flat[1], d.flat[2], d.flat[3]];
    car.damageFactor = carDamageFactor(d);
    d.dirty = true;
  }

  private registerWallImpact(
    d: CarDamage,
    car: CarState,
    res: {
      wallImpactSpeed: number;
      wallNX: number;
      wallNZ: number;
      wallPointX?: number;
      wallPointZ?: number;
      roofContact?: boolean;
      roofImpactSpeed?: number;
      scrapeIntensity?: number;
    }
  ): void {
    if (res.roofContact && (res.roofImpactSpeed ?? 0) > 2.2) {
      const sideBias = Math.sin(car.rollAngle ?? 0) * 0.5;
      registerRoofCrush(d, Math.min(1, (res.roofImpactSpeed ?? 0) / 11), sideBias);
      car.damageFactor = carDamageFactor(d);
      this.spawnSparkBurst(car.x, car.y + 0.25, car.z, -car.vx * 0.35, -car.vz * 0.35, 8, 6.5);
      if (this.roofScrapeSoundCd <= 0) {
        this.sound.playImpact('metal');
        this.roofScrapeSoundCd = 0.22;
      }
      this.trauma = Math.min(1, this.trauma + Math.min(0.4, (res.roofImpactSpeed ?? 0) * 0.035));
    }
    if ((res.scrapeIntensity ?? 0) > 0.12 && Math.random() < (res.scrapeIntensity ?? 0) * 0.65) {
      this.spawnSparkBurst(
        car.x + (Math.random() - 0.5) * 1.1,
        car.y + 0.14,
        car.z + (Math.random() - 0.5) * 1.4,
        -car.vx * 0.45,
        -car.vz * 0.45,
        2,
        5.8
      );
    }

    if (res.wallImpactSpeed < 2.6) return;
    const px = res.wallPointX ?? (car.x - res.wallNX * 1.9);
    const pz = res.wallPointZ ?? (car.z - res.wallNZ * 1.9);
    const loss = registerImpact(d, car, px, car.y + 0.65, pz, -res.wallNX, -res.wallNZ, res.wallImpactSpeed, 0.08);
    car.damageFactor = carDamageFactor(d);
    if (loss > 0 || res.wallImpactSpeed > 3.6) {
      this.sound.playImpact('metal');
      this.trauma = Math.min(1, this.trauma + Math.min(0.45, res.wallImpactSpeed * 0.024));
      this.spawnSparkBurst(px, car.y + 0.55, pz, res.wallNX * 4, res.wallNZ * 4, res.wallImpactSpeed > 11 ? 10 : 5, 6.8);
      if (res.wallImpactSpeed > 6.5) {
        this.spawnSmoke(px, car.y + 0.72, pz, res.wallNX * 1.2, 1.4, res.wallNZ * 1.2, 0.32, 1.05, 0.6, 0.58);
      }
    }
  }

  private onCarCrash(a: CarState, dA: CarDamage, b: CarState, dB: CarDamage, c: CarContact): void {
    if (c.impact < 2.6) return;
    const midX = (c.pax + c.pbx) * 0.5;
    const midZ = (c.paz + c.pbz) * 0.5;
    registerImpact(dA, a, c.pax, a.y + 0.62, c.paz, c.nx, c.nz, c.impact, 0.05);
    registerImpact(dB, b, c.pbx, b.y + 0.62, c.pbz, -c.nx, -c.nz, c.impact, 0.05);
    a.damageFactor = carDamageFactor(dA);
    b.damageFactor = carDamageFactor(dB);
    this.sound.playImpact('metal');
    if (c.impact > 4.2) {
      this.trauma = Math.min(1, this.trauma + Math.min(0.46, c.impact * 0.028));
      this.hitstopTimer = Math.max(this.hitstopTimer, Math.min(0.032, c.impact * 0.0018));
    }
    this.spawnSparkBurst(midX, Math.max(a.y, b.y) + 0.55, midZ, -c.nx * 3.5, -c.nz * 3.5, c.impact > 11 ? 12 : 5, 7.2);
    if (c.impact > 6.5) {
      this.spawnSmoke(midX, Math.max(a.y, b.y) + 0.75, midZ, 0, 1.6, 0, 0.36, 1.15, 0.75, 0.52);
    }
  }

  private clearCarBulletHoles(model: PS2CarModel): void {
    if (!model.bulletHoles) return;
    for (const h of model.bulletHoles) {
      model.chassisPivot.remove(h);
    }
    model.bulletHoles.length = 0;
  }

  private isGlassIntersection(obj: THREE.Object3D): boolean {
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const nameStr = (mesh.name || '').toLowerCase();
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      const mName = (std?.name || '').toLowerCase();
      if (
        (std?.transparent && (std.opacity ?? 1) < 0.88) ||
        /glass|window|windshield|vidrio|cristal|pane/.test(nameStr) ||
        /glass|window|windshield|vidrio|cristal|pane/.test(mName)
      ) {
        return true;
      }
    }
    return false;
  }

  private addBulletHoleToCar(
    model: PS2CarModel,
    px: number,
    py: number,
    pz: number,
    nx: number,
    ny: number,
    nz: number,
    isGlass = false
  ): void {
    model.root.updateMatrixWorld(true);
    const hitPoint = new THREE.Vector3(px, py, pz);
    const hitNormal = new THREE.Vector3(nx, ny, nz).normalize();

    // Convert exact 3D mesh hit point & normal into chassisPivot local space so holes ride & tilt flush with the car
    const invPivot = new THREE.Matrix4().copy(model.chassisPivot.matrixWorld).invert();
    const localPt = hitPoint.applyMatrix4(invPivot);
    const localNormal = hitNormal.transformDirection(invPivot).normalize();

    const holeMat = isGlass ? this.glassHoleMat : this.metalHoleMat;
    const hole = new THREE.Mesh(this.bulletHoleGeo, holeMat);
    const holeSize = isGlass ? 0.2 + Math.random() * 0.08 : 0.115 + Math.random() * 0.045;
    hole.scale.set(holeSize, holeSize, 1);
    hole.position.copy(localPt).addScaledVector(localNormal, 0.006);
    const zAxis = new THREE.Vector3(0, 0, 1);
    hole.quaternion.setFromUnitVectors(zAxis, localNormal);
    hole.rotateZ(Math.random() * Math.PI * 2);
    hole.renderOrder = 3;
    model.chassisPivot.add(hole);

    if (!model.bulletHoles) model.bulletHoles = [];
    model.bulletHoles.push(hole);
    if (model.bulletHoles.length > 36) {
      const oldest = model.bulletHoles.shift()!;
      model.chassisPivot.remove(oldest);
    }
  }

  private addBulletHoleToHeli(
    model: HelicopterModel,
    px: number,
    py: number,
    pz: number,
    nx: number,
    ny: number,
    nz: number,
    isGlass = false
  ): void {
    model.root.updateMatrixWorld(true);
    const hitPoint = new THREE.Vector3(px, py, pz);
    const hitNormal = new THREE.Vector3(nx, ny, nz).normalize();
    const invPivot = new THREE.Matrix4().copy(model.bodyPivot.matrixWorld).invert();
    const localPt = hitPoint.applyMatrix4(invPivot);
    const localNormal = hitNormal.transformDirection(invPivot).normalize();

    const holeMat = isGlass ? this.glassHoleMat : this.metalHoleMat;
    const hole = new THREE.Mesh(this.bulletHoleGeo, holeMat);
    const holeSize = isGlass ? 0.2 + Math.random() * 0.08 : 0.12 + Math.random() * 0.05;
    hole.scale.set(holeSize, holeSize, 1);
    hole.position.copy(localPt).addScaledVector(localNormal, 0.012);
    const zAxis = new THREE.Vector3(0, 0, 1);
    hole.quaternion.setFromUnitVectors(zAxis, localNormal);
    hole.rotateZ(Math.random() * Math.PI * 2);
    hole.renderOrder = 3;
    model.bodyPivot.add(hole);

    model.bulletHoles.push(hole);
    if (model.bulletHoles.length > 42) {
      const oldest = model.bulletHoles.shift()!;
      model.bodyPivot.remove(oldest);
    }
  }

  private heliRayHit(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): {
    heli: HelicopterState;
    model: HelicopterModel;
    dist: number;
    pointX: number;
    pointY: number;
    pointZ: number;
    normalX: number;
    normalY: number;
    normalZ: number;
    isGlass: boolean;
    hitZone: HelicopterHitZone;
  } | null {
    const candidates: Array<{ heli: HelicopterState; model: HelicopterModel }> = [];
    if (!this.inHeli) {
      candidates.push({ heli: this.heliState, model: this.heliModel });
    }
    for (const u of this.policeHeliUnits) {
      if (u.model.root.visible) {
        candidates.push({ heli: u.state, model: u.model });
      }
    }

    this.lastRayOrigin.set(ox, oy, oz);
    this.lastRayDir.set(dx, dy, dz);
    let best: ReturnType<SandboxEngine['heliRayHit']> = null;
    let bestRange = maxDist;

    for (const c of candidates) {
      const h = c.heli;
      const m = c.model;
      // Quick bounding sphere broadphase around helicopter center
      const toX = h.x - ox;
      const toY = h.y + 1.5 - oy;
      const toZ = h.z - oz;
      const proj = toX * dx + toY * dy + toZ * dz;
      if (proj < -6.5 || proj > bestRange + 6.5) continue;
      const perpSq = toX * toX + toY * toY + toZ * toZ - proj * proj;
      if (perpSq > 6.5 * 6.5) continue;

      m.root.updateMatrixWorld(true);
      this.carRaycaster.set(this.lastRayOrigin, this.lastRayDir);
      this.carRaycaster.near = 0.1;
      this.carRaycaster.far = bestRange;

      const meshTargets: THREE.Object3D[] = [m.glbGroup.visible ? m.glbGroup : m.fallbackGroup];
      if (!h.exploded) {
        meshTargets.push(m.mainRotorPivot);
        if (!h.tailRotorLost) meshTargets.push(m.tailRotorPivot);
      }
      const hits = this.carRaycaster.intersectObjects(meshTargets, true);
      for (const mh of hits) {
        if (!mh.object.visible) continue;
        let nx = -dx;
        let ny = -dy;
        let nz = -dz;
        if (mh.face) {
          const nm = new THREE.Matrix3().getNormalMatrix(mh.object.matrixWorld);
          const wn = mh.face.normal.clone().applyMatrix3(nm).normalize();
          if (wn.dot(this.lastRayDir) > 0) wn.negate();
          nx = wn.x;
          ny = wn.y;
          nz = wn.z;
        }
        const isGlass = this.isGlassIntersection(mh.object);
        // Classify hit zone in bodyPivot local coordinates
        const invPivot = new THREE.Matrix4().copy(m.bodyPivot.matrixWorld).invert();
        const lp = mh.point.clone().applyMatrix4(invPivot);
        let hitZone: HelicopterHitZone = 'fuselage';
        if (mh.object.parent === m.mainRotorPivot || mh.object.parent === m.tailRotorPivot) {
          hitZone = mh.object.parent === m.tailRotorPivot ? 'tail' : 'rotor';
        } else if (lp.z > 2.2) {
          hitZone = 'tail';
        } else if (isGlass) {
          hitZone = 'glass';
        } else if (lp.y > 1.7 && lp.z > -0.8 && lp.z < 1.2) {
          hitZone = 'engine';
        }

        if (mh.distance < bestRange) {
          bestRange = mh.distance;
          best = {
            heli: h,
            model: m,
            dist: mh.distance,
            pointX: mh.point.x,
            pointY: mh.point.y,
            pointZ: mh.point.z,
            normalX: nx,
            normalY: ny,
            normalZ: nz,
            isGlass,
            hitZone,
          };
        }
        break;
      }
    }
    return best;
  }

  private onHeliHit(
    hit: NonNullable<ReturnType<SandboxEngine['heliRayHit']>>,
    isFirearm: boolean,
    damage: number,
    dx: number,
    dy: number,
    dz: number
  ): void {
    this.hitsCount += 1;
    if (hit.heli.isPolice) {
      this.addHeat(2);
    }
    if (isFirearm && hit.hitZone !== 'rotor') {
      this.addBulletHoleToHeli(
        hit.model,
        hit.pointX,
        hit.pointY,
        hit.pointZ,
        hit.normalX,
        hit.normalY,
        hit.normalZ,
        hit.isGlass
      );
    }
    const surface: ImpactSurfaceType = hit.isGlass ? 'concrete' : 'car_metal';
    this.sound.playImpact(hit.isGlass ? 'soft' : 'metal');
    if (isFirearm) {
      this.sound.playBulletSurfaceImpact(surface);
    }
    this.spawnImpactParticles(
      hit.pointX,
      hit.pointY,
      hit.pointZ,
      hit.normalX,
      hit.normalY,
      hit.normalZ,
      hit.isGlass ? 10 : 8,
      hit.isGlass ? 5.5 : 8.5,
      hit.isGlass ? 0xbfeaff : 0xffdf7a,
      hit.isGlass ? 0xffffff : 0xff6b22,
      0.06,
      hit.isGlass ? 0.85 : 0.65
    );
    const dmgRes = applyHelicopterDamage(hit.heli, damage, hit.hitZone, dx, dy, dz);
    if (dmgRes.triggeredTailLoss) {
      this.sound.playImpact('metal');
      this.spawnSparkBurst(hit.pointX, hit.pointY, hit.pointZ, -dx, -dz, 18, 12);
    }
    if (dmgRes.triggeredExplosion) {
      this.handleHeliExplosion(hit.heli, hit.model);
    }
    this.emitHud();
  }

  private handleHeliExplosion(h: HelicopterState, model: HelicopterModel): void {
    this.flashIfPlayer();
    this.triggerExplosionAt(h.x, h.y + 1.35, h.z, h.id);
    this.trauma = Math.min(1, this.trauma + 0.9);
    this.spawnHeliDebris(h);
    this.spawnSparkBurst(h.x, h.y + 1.4, h.z, 0, 0, 28, 14);
    for (let i = 0; i < 6; i++) {
      this.spawnFlame(
        h.x + (Math.random() - 0.5) * 2.4,
        h.y + 0.8 + Math.random() * 1.4,
        h.z + (Math.random() - 0.5) * 2.4,
        h.vx * 0.3 + (Math.random() - 0.5) * 4,
        2.5 + Math.random() * 4.5,
        h.vz * 0.3 + (Math.random() - 0.5) * 4,
        1.1,
        2.8,
        0.7 + Math.random() * 0.45,
        0.95
      );
    }
    applyHelicopterPose(model, h, this.vfxTime);
    if (!h.isPolice && this.inHeli) {
      this.ejectPlayerFromHeli(true);
    }
  }

  private addBulletHoleToBoat(
    model: BoatModel,
    px: number,
    py: number,
    pz: number,
    nx: number,
    ny: number,
    nz: number,
    isGlass = false
  ): void {
    model.root.updateMatrixWorld(true);
    const hitPoint = new THREE.Vector3(px, py, pz);
    const hitNormal = new THREE.Vector3(nx, ny, nz).normalize();
    const invPivot = new THREE.Matrix4().copy(model.bodyPivot.matrixWorld).invert();
    const localPt = hitPoint.applyMatrix4(invPivot);
    const localNormal = hitNormal.transformDirection(invPivot).normalize();

    const holeMat = isGlass ? this.glassHoleMat : this.metalHoleMat;
    const hole = new THREE.Mesh(this.bulletHoleGeo, holeMat);
    const holeSize = isGlass ? 0.18 + Math.random() * 0.06 : 0.11 + Math.random() * 0.05;
    hole.scale.set(holeSize, holeSize, 1);
    hole.position.copy(localPt).addScaledVector(localNormal, 0.012);
    const zAxis = new THREE.Vector3(0, 0, 1);
    hole.quaternion.setFromUnitVectors(zAxis, localNormal);
    hole.rotateZ(Math.random() * Math.PI * 2);
    hole.renderOrder = 3;
    model.bodyPivot.add(hole);

    model.bulletHoles.push(hole);
    if (model.bulletHoles.length > 36) {
      const oldest = model.bulletHoles.shift()!;
      model.bodyPivot.remove(oldest);
    }
  }

  private boatRayHit(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): {
    boat: BoatState;
    model: BoatModel;
    dist: number;
    pointX: number;
    pointY: number;
    pointZ: number;
    normalX: number;
    normalY: number;
    normalZ: number;
    isGlass: boolean;
  } | null {
    const candidates: Array<{ boat: BoatState; model: BoatModel }> = [];
    for (let i = 0; i < this.worldBoats.length; i++) {
      if (this.inBoat && i === this.activeBoatIndex) continue;
      const s = this.worldBoats[i];
      if (!s.boat.sunk) candidates.push({ boat: s.boat, model: s.model });
    }
    if (this.policeBoatUnit && this.policeBoatUnit.model.root.visible && !this.policeBoatUnit.boat.sunk) {
      candidates.push({ boat: this.policeBoatUnit.boat, model: this.policeBoatUnit.model });
    }
    if (candidates.length === 0) return null;

    this.lastRayOrigin.set(ox, oy, oz);
    this.lastRayDir.set(dx, dy, dz);
    let best: ReturnType<SandboxEngine['boatRayHit']> = null;
    let bestRange = maxDist;

    for (const c of candidates) {
      const b = c.boat;
      const m = c.model;
      const toX = b.x - ox;
      const toY = b.y + 0.55 - oy;
      const toZ = b.z - oz;
      const proj = toX * dx + toY * dy + toZ * dz;
      if (proj < -5.5 || proj > bestRange + 5.5) continue;
      const perpSq = toX * toX + toY * toY + toZ * toZ - proj * proj;
      if (perpSq > 5.2 * 5.2) continue;

      m.root.updateMatrixWorld(true);
      this.carRaycaster.set(this.lastRayOrigin, this.lastRayDir);
      this.carRaycaster.near = 0.1;
      this.carRaycaster.far = bestRange;

      const meshTarget = m.glbGroup.visible ? m.glbGroup : m.fallbackGroup;
      const hits = this.carRaycaster.intersectObject(meshTarget, true);
      for (const mh of hits) {
        if (!mh.object.visible) continue;
        let nx = -dx;
        let ny = -dy;
        let nz = -dz;
        if (mh.face) {
          const nm = new THREE.Matrix3().getNormalMatrix(mh.object.matrixWorld);
          const wn = mh.face.normal.clone().applyMatrix3(nm).normalize();
          if (wn.dot(this.lastRayDir) > 0) wn.negate();
          nx = wn.x;
          ny = wn.y;
          nz = wn.z;
        }
        const isGlass = this.isGlassIntersection(mh.object);
        if (mh.distance < bestRange) {
          bestRange = mh.distance;
          best = {
            boat: b,
            model: m,
            dist: mh.distance,
            pointX: mh.point.x,
            pointY: mh.point.y,
            pointZ: mh.point.z,
            normalX: nx,
            normalY: ny,
            normalZ: nz,
            isGlass,
          };
        }
        break;
      }
    }
    return best;
  }

  private onBoatHit(
    hit: NonNullable<ReturnType<SandboxEngine['boatRayHit']>>,
    isFirearm: boolean,
    damage: number,
    dx: number,
    _dy: number,
    dz: number
  ): void {
    this.hitsCount += 1;
    releaseBoatMooring(hit.boat);
    if (hit.boat.isPolice) {
      this.addHeat(2);
    }
    if (isFirearm) {
      this.addBulletHoleToBoat(
        hit.model,
        hit.pointX,
        hit.pointY,
        hit.pointZ,
        hit.normalX,
        hit.normalY,
        hit.normalZ,
        hit.isGlass
      );
    }
    const surface: ImpactSurfaceType = hit.isGlass ? 'concrete' : 'car_metal';
    this.sound.playImpact(hit.isGlass ? 'soft' : 'metal');
    if (isFirearm) {
      this.sound.playBulletSurfaceImpact(surface);
    }
    this.spawnImpactParticles(
      hit.pointX,
      hit.pointY,
      hit.pointZ,
      hit.normalX,
      hit.normalY,
      hit.normalZ,
      8,
      hit.isGlass ? 5.5 : 8.0,
      hit.isGlass ? 0xbfeaff : 0xf1f5f9,
      hit.isGlass ? 0xffffff : 0xff7b29,
      0.055,
      0.7
    );
    const hitForce = isFirearm ? 0.55 : 1.1;
    hit.boat.vx += dx * hitForce;
    hit.boat.vz += dz * hitForce;
    const dmgRes = applyBoatDamage(hit.boat, damage);
    if (dmgRes.destroyedNow) {
      this.sound.playExplosion();
      this.spawnSparkBurst(hit.boat.x, hit.boat.y + 0.8, hit.boat.z, 0, 0, 20, 11);
      this.harbor.spawnSplash(hit.boat.x, hit.boat.z, 1.8, 14);
    }
    this.emitHud();
  }

  private emitBoatDamageVfx(b: BoatState, dt: number): void {
    if (b.damageState === 'ok' || b.sunk) return;
    const vfxScale = this.isMobile ? 0.45 : 1;
    if (b.damageState === 'smoking' || b.damageState === 'critical') {
      const rate = (b.damageState === 'critical' ? 5.5 : 2.2) * vfxScale;
      if (Math.random() < dt * rate) {
        const shade = b.damageState === 'critical' ? 0.26 : 0.46;
        this.spawnSmoke(
          b.x + Math.sin(b.yaw) * 2.2 + (Math.random() - 0.5) * 0.7,
          b.y + 0.65 + Math.random() * 0.3,
          b.z + Math.cos(b.yaw) * 2.2 + (Math.random() - 0.5) * 0.7,
          b.vx * 0.15 + (Math.random() - 0.5) * 0.9,
          1.4 + Math.random() * 0.8,
          b.vz * 0.15 + (Math.random() - 0.5) * 0.9,
          0.22,
          0.85,
          0.7 + Math.random() * 0.3,
          shade
        );
      }
    }
    if (b.damageState === 'burning') {
      if (Math.random() < dt * 8 * vfxScale) {
        this.spawnSmoke(
          b.x + (Math.random() - 0.5) * 1.2,
          b.y + 0.8 + Math.random() * 0.5,
          b.z + (Math.random() - 0.5) * 1.2,
          b.vx * 0.12 + (Math.random() - 0.5) * 1.5,
          2.0 + Math.random() * 1.2,
          b.vz * 0.12 + (Math.random() - 0.5) * 1.5,
          0.3,
          1.3,
          0.9 + Math.random() * 0.3,
          0.18
        );
      }
      if (Math.random() < dt * 24 * vfxScale) {
        this.spawnFlame(
          b.x + (Math.random() - 0.5) * 1.2,
          b.y + 0.65 + Math.random() * 0.45,
          b.z + (Math.random() - 0.5) * 1.2,
          b.vx * 0.16 + (Math.random() - 0.5) * 1.6,
          2.2 + Math.random() * 2.0,
          b.vz * 0.16 + (Math.random() - 0.5) * 1.6,
          0.6,
          1.5,
          0.35 + Math.random() * 0.22,
          0.95
        );
      }
    }
  }

  /**
   * Spawns authentic helicopter wreckage debris (broken rotor blades, tail boom & fin,
   * curved landing skid tubes, rotor mast hub, fuselage armor plates, canopy glass shards)
   * with zero car/pickup wheels or doors.
   */
  private spawnHeliDebris(h: HelicopterState): void {
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const wreckId = this.nextWreckId++;
    const SHARED_LIFE = WRECK_TOTAL_SECONDS;
    const FADE_DURATION = WRECK_FADE_SECONDS;
    const wreckMats: THREE.MeshStandardMaterial[] = [];
    const regMat = (hex: number, roughness = 0.62, metalness = 0.26, opacity = 1.0) => {
      const m = new THREE.MeshStandardMaterial({
        color: hex,
        roughness,
        metalness,
        transparent: opacity < 1.0,
        opacity,
      });
      m.userData.baseOpacity = opacity;
      wreckMats.push(m);
      return m;
    };
    this.wreckGroups.set(wreckId, {
      mats: wreckMats,
      life: SHARED_LIFE,
      maxLife: SHARED_LIFE,
      fadeDuration: FADE_DURATION,
      isFading: false,
    });

    // Sampled directly from low_poly_helicopter.glb Base1 texture (olive-sage & light grey — zero red!)
    const paintHex = !h.isPolice
      ? 0x878b6b
      : h.policeVariant === 'blue'
      ? 0x1d4ed8
      : h.policeVariant === 'white_blue'
      ? 0xdce3ec
      : h.policeVariant === 'bw'
      ? 0xd4dae2
      : 0x1d222c;
    const accentHex = !h.isPolice
      ? 0xcbd0c8
      : h.policeVariant === 'white_blue'
      ? 0x1e3a8a
      : h.policeVariant === 'blue'
      ? 0x11151d
      : 0x2b313d;
    const darkHex = h.isPolice ? 0x141923 : 0x303330;
    const paintMat = regMat(paintHex, 0.56, 0.24);
    const accentMat = regMat(accentHex, 0.54, 0.22);
    const scorchedMat = regMat(0x232220, 0.88, 0.16);
    const bladeMat = regMat(0x1b1e22, 0.54, 0.32);
    const steelMat = regMat(0x525a66, 0.42, 0.72);
    const glassMat = regMat(0x88b4cf, 0.15, 0.2, 0.55);

    const addPiece = (
      obj: THREE.Object3D,
      ox: number,
      oy: number,
      oz: number,
      halfW: number,
      halfH: number,
      halfD: number,
      opts: {
        vx?: number;
        vy?: number;
        vz?: number;
        mass?: number;
        airDrag?: number;
        bounciness?: number;
        smoking?: boolean;
        burning?: boolean;
      } = {}
    ) => {
      const ang = Math.random() * Math.PI * 2;
      const spd = rnd(4.5, 10.5);
      const state: DebrisPieceState = {
        x: h.x + ox,
        y: Math.max(0.25, h.y + oy),
        z: h.z + oz,
        vx: opts.vx ?? h.vx * 0.65 + Math.cos(ang) * spd,
        vy: opts.vy ?? Math.max(3.8, h.vy * 0.55 + rnd(5.0, 11.0)),
        vz: opts.vz ?? h.vz * 0.65 + Math.sin(ang) * spd,
        rx: h.pitch + rnd(-0.6, 0.6),
        ry: h.yaw + rnd(-0.8, 0.8),
        rz: h.roll + rnd(-0.6, 0.6),
        sx: rnd(-11, 11),
        sy: rnd(-9, 9),
        sz: rnd(-10, 10),
        halfW,
        halfH,
        halfD,
        radius: Math.max(halfW, halfH, halfD) * 0.65,
        isWheel: false,
        mass: opts.mass ?? 0.9,
        airDrag: opts.airDrag ?? 0.42,
        groundFriction: 4.5,
        kind: 'roof',
        bounciness: opts.bounciness ?? 0.26,
        life: SHARED_LIFE,
        wreckId,
        fadeDuration: FADE_DURATION,
        flatResting: true,
        smoking: opts.smoking,
        burning: opts.burning,
      };
      obj.position.set(state.x, state.y, state.z);
      obj.rotation.set(state.rx, state.ry, state.rz);
      this.scene.add(obj);
      this.debris.push({ obj, state, wreckId });
    };

    // 1. Three broken long main rotor blades spinning wildly outward
    for (let i = 0; i < 3; i++) {
      const a = h.yaw + (i / 3) * Math.PI * 2;
      const bladeWrap = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 2.35), bladeMat);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.042, 0.28), i === 0 ? paintMat : steelMat);
      tip.position.z = 1.04;
      bladeWrap.add(blade, tip);
      addPiece(
        bladeWrap,
        Math.cos(a) * 1.1,
        2.3,
        Math.sin(a) * 1.1,
        0.14,
        0.05,
        1.18,
        {
          vx: h.vx * 0.5 + Math.cos(a) * rnd(9, 14),
          vy: Math.max(5.5, h.vy * 0.5 + rnd(6.5, 11.5)),
          vz: h.vz * 0.5 + Math.sin(a) * rnd(9, 14),
          mass: 0.7,
          airDrag: 0.55,
          smoking: i === 0,
        }
      );
    }

    // 2. Twisted tail boom + vertical stabilizer fin
    const tailWrap = new THREE.Group();
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 2.2), scorchedMat);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.72), paintMat);
    fin.position.set(0, 0.55, 0.85);
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.34), regMat(darkHex, 0.65, 0.28));
    hStab.position.set(0, 0.05, 0.7);
    tailWrap.add(boom, fin, hStab);
    addPiece(tailWrap, Math.sin(h.yaw) * 2.2, 1.25, Math.cos(h.yaw) * 2.2, 0.65, 0.5, 1.15, {
      mass: 1.9,
      airDrag: 0.36,
      smoking: true,
      burning: true,
    });

    // 3. Two bent landing skid tubes with cross-struts
    for (const side of [-1, 1]) {
      const skidWrap = new THREE.Group();
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.9, 8), regMat(darkHex, 0.58, 0.52));
      tube.rotation.x = Math.PI / 2;
      const strutF = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.65, 0.08), steelMat);
      strutF.position.set(-side * 0.14, 0.3, -0.75);
      strutF.rotation.z = side * 0.45;
      const strutR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.65, 0.08), steelMat);
      strutR.position.set(-side * 0.14, 0.3, 0.65);
      strutR.rotation.z = side * 0.45;
      skidWrap.add(tube, strutF, strutR);
      addPiece(skidWrap, side * 0.95, 0.32, 0, 0.2, 0.35, 1.45, {
        mass: 1.25,
        airDrag: 0.32,
        bounciness: 0.32,
      });
    }

    // 4. Heavy steel main rotor mast & turbine hub
    const hubWrap = new THREE.Group();
    const hubCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.58, 10), steelMat);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.95, 8), scorchedMat);
    mast.position.y = 0.25;
    hubWrap.add(hubCyl, mast);
    addPiece(hubWrap, 0, 2.15, 0, 0.35, 0.45, 0.35, {
      mass: 2.8,
      airDrag: 0.16,
      bounciness: 0.22,
      smoking: true,
      burning: true,
    });

    // 5. Four thin painted fuselage/cowling armor plates matching real helicopter colors
    for (let p = 0; p < 4; p++) {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(rnd(0.55, 1.05), 0.06, rnd(0.65, 1.2)),
        p === 0 ? paintMat : p === 1 ? accentMat : scorchedMat
      );
      addPiece(panel, rnd(-0.85, 0.85), rnd(0.9, 1.7), rnd(-1.1, 1.0), 0.42, 0.04, 0.48, {
        mass: 0.65,
        airDrag: 0.6,
        smoking: p === 0,
      });
    }

    // 6. Shattered tinted cockpit canopy glass shards
    for (let g = 0; g < 3; g++) {
      const shard = new THREE.Mesh(new THREE.BoxGeometry(rnd(0.35, 0.65), 0.04, rnd(0.35, 0.7)), glassMat);
      addPiece(shard, rnd(-0.5, 0.5), rnd(1.0, 1.5), -1.35, 0.25, 0.03, 0.28, {
        mass: 0.22,
        airDrag: 0.72,
        bounciness: 0.18,
      });
    }
  }

  private emitHeliDamageVfx(h: HelicopterState, dt: number): void {
    if (h.damageState === 'ok') return;
    const vfxScale = this.isMobile ? 0.45 : 1;
    if (h.damageState === 'smoking' || h.damageState === 'critical') {
      const rate = (h.damageState === 'critical' ? 24 : 11) * vfxScale;
      if (Math.random() < dt * rate) {
        const shade = h.damageState === 'critical' ? 0.14 : 0.34;
        this.spawnSmoke(
          h.x + (Math.random() - 0.5) * 0.9,
          h.y + 1.85 + Math.random() * 0.4,
          h.z + (Math.random() - 0.5) * 0.9,
          h.vx * 0.15 + (Math.random() - 0.5) * 1.2,
          2.1 + Math.random() * 1.5,
          h.vz * 0.15 + (Math.random() - 0.5) * 1.2,
          0.42,
          h.damageState === 'critical' ? 2.1 : 1.5,
          1.05 + Math.random() * 0.45,
          shade
        );
      }
    }
    if (h.damageState === 'burning') {
      if (Math.random() < dt * 36 * vfxScale) {
        this.spawnSmoke(
          h.x + (Math.random() - 0.5) * 1.2,
          h.y + 1.7 + Math.random() * 0.6,
          h.z + (Math.random() - 0.5) * 1.2,
          h.vx * 0.12 + (Math.random() - 0.5) * 1.8,
          2.8 + Math.random() * 2.0,
          h.vz * 0.12 + (Math.random() - 0.5) * 1.8,
          0.55,
          2.9,
          1.35 + Math.random() * 0.6,
          0.08
        );
      }
      if (Math.random() < dt * 30 * vfxScale) {
        this.spawnFlame(
          h.x + (Math.random() - 0.5) * 1.4,
          h.y + 1.3 + Math.random() * 0.7,
          h.z + (Math.random() - 0.5) * 1.4,
          h.vx * 0.18 + (Math.random() - 0.5) * 2.0,
          2.4 + Math.random() * 2.4,
          h.vz * 0.18 + (Math.random() - 0.5) * 2.0,
          0.65,
          1.75,
          0.4 + Math.random() * 0.25,
          0.95
        );
      }
    } else if (
      h.exploded &&
      h.respawnTimer < WRECK_TOTAL_SECONDS &&
      shouldEmitWreckSmoke(h.respawnTimer) &&
      Math.random() < dt * 16 * vfxScale
    ) {
      this.spawnSmoke(
        h.x + (Math.random() - 0.5) * 1.8,
        h.y + 0.8 + Math.random() * 0.8,
        h.z + (Math.random() - 0.5) * 1.8,
        (Math.random() - 0.5) * 0.8,
        2.2 + Math.random() * 1.8,
        (Math.random() - 0.5) * 0.8,
        0.55,
        2.6,
        1.4 + Math.random() * 0.6,
        0.09
      );
      if (shouldEmitWreckFire(h.respawnTimer) && h.respawnTimer < 7 && Math.random() < dt * 14 * vfxScale) {
        this.spawnFlame(
          h.x + (Math.random() - 0.5) * 1.6,
          h.y + 0.6 + Math.random() * 0.6,
          h.z + (Math.random() - 0.5) * 1.6,
          (Math.random() - 0.5) * 0.8,
          1.6 + Math.random() * 1.8,
          (Math.random() - 0.5) * 0.8,
          0.55,
          1.2,
          0.42,
          0.85
        );
      }
    }
  }

  private ejectPlayerFromHeli(fromExplosion: boolean): void {
    const h = this.heliState;
    this.inHeli = false;
    this.heliEntryTimer = 0;
    if (!h.exploded) {
      // Immediately cut engine and drop out of the sky (no autopilot hover!)
      abandonHelicopter(h);
    }
    const exitX = h.x - Math.cos(h.yaw) * 2.8;
    const exitZ = h.z + Math.sin(h.yaw) * 2.8;
    this.player.x = exitX;
    this.player.y = Math.max(h.groundY + 0.25, h.y + (fromExplosion ? 1.4 : 0.3));
    this.player.z = exitZ;
    this.player.vx = h.vx * 0.55 + (fromExplosion ? -Math.cos(h.yaw) * 7 : 0);
    this.player.vy = fromExplosion ? 9.5 : h.vy * 0.35 + 1.8;
    this.player.vz = h.vz * 0.55 + (fromExplosion ? Math.sin(h.yaw) * 7 : 0);
    this.player.yaw = h.yaw;
    this.player.grounded = false;
    this.fpRig.root.visible = true;
    if (fromExplosion || h.agl > 3.8 || h.damageState === 'burning') {
      triggerPlayerRagdoll(
        this.ragdoll,
        this.player,
        fromExplosion ? 'explosion' : 'fall',
        this.player.vx,
        this.player.vy,
        this.player.vz
      );
    }
    this.emitHud();
  }

  private carRayHit(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): CarRayHit | null {
    const cands = this.carRayCandsScratch;
    cands.length = 0;
    for (let idx = 0; idx < this.worldCars.length; idx++) {
      const slot = this.worldCars[idx];
      const playerInsideThis = this.player.inCar && this.activeCarIndex === idx;
      if (!slot.damage.destroyed && !playerInsideThis) {
        cands.push({ who: 'civil', slotIndex: idx, car: slot.state });
      }
    }
    for (let uIdx = 0; uIdx < this.policeCarUnits.length; uIdx++) {
      const unit = this.policeCarUnits[uIdx];
      if (!unit.damage.destroyed) {
        cands.push({ who: 'police', slotIndex: uIdx, car: unit.car });
      }
    }

    this.lastRayOrigin.set(ox, oy, oz);
    this.lastRayDir.set(dx, dy, dz);

    let best: CarRayHit | null = null;
    let bestRange = maxDist;
    for (const c of cands) {
      const car = c.car;
      const o = localFromWorld(car, ox, oy, oz);
      const dl = localDirXZ(car, dx, dz);

      // Generous broadphase AABB filter so rolled/pitched cars are still considered, then refine via exact 3D meshes!
      const broadphase = raycastAABB(
        o.x, o.y, o.z, dl.x, dy, dl.z,
        -CAR_HALF_W - 0.55, -0.25, -CAR_HALF_L - 0.45,
        CAR_HALF_W + 0.55, 2.35, CAR_HALF_L + 0.45,
        bestRange
      );
      if (!broadphase) continue;

      let candidate: CarRayHit | null = null;

      // 1) Exact 3D visual body mesh raycast (eliminates invisible OBB walls above hoods / beds!)
      const model =
        c.who === 'civil'
          ? this.worldCars[c.slotIndex].model
          : this.getPoliceCarModel(this.policeCarUnits[c.slotIndex]);
      if (model) {
        model.root.updateMatrixWorld(true);
        this.carRaycaster.set(this.lastRayOrigin, this.lastRayDir);
        this.carRaycaster.near = 0.1;
        this.carRaycaster.far = bestRange;
        const meshHits = this.carRaycaster.intersectObject(model.bodyGroup, true);
        for (const mh of meshHits) {
          if (!mh.object.visible) continue;
          let nx = -dx;
          let ny = -dy;
          let nz = -dz;
          if (mh.face) {
            const nm = new THREE.Matrix3().getNormalMatrix(mh.object.matrixWorld);
            const wn = mh.face.normal.clone().applyMatrix3(nm).normalize();
            if (wn.dot(this.lastRayDir) > 0) wn.negate();
            nx = wn.x;
            ny = wn.y;
            nz = wn.z;
          }
          candidate = {
            who: c.who,
            slotIndex: c.slotIndex,
            car,
            kind: 'body',
            index: -1,
            dist: mh.distance,
            pointX: mh.point.x,
            pointY: mh.point.y,
            pointZ: mh.point.z,
            normalX: nx,
            normalY: ny,
            normalZ: nz,
            isGlass: this.isGlassIntersection(mh.object),
          };
          break;
        }
      } else {
        const body = raycastAABB(
          o.x, o.y, o.z, dl.x, dy, dl.z,
          -CAR_HALF_W, 0.05, -CAR_HALF_L - 0.05,
          CAR_HALF_W, 1.55, CAR_HALF_L + 0.05,
          bestRange
        );
        if (body) {
          const cy = Math.cos(car.yaw);
          const sy = Math.sin(car.yaw);
          candidate = {
            who: c.who,
            slotIndex: c.slotIndex,
            car,
            kind: 'body',
            index: -1,
            dist: body.distance,
            pointX: ox + dx * body.distance,
            pointY: oy + dy * body.distance,
            pointZ: oz + dz * body.distance,
            normalX: cy * body.normalX + sy * body.normalZ,
            normalY: body.normalY,
            normalZ: -sy * body.normalX + cy * body.normalZ,
          };
        }
      }

      // 2) Wheel / tire cylinder check (also trims corner air from wheel AABB)
      for (let w = 0; w < WHEEL_CENTERS.length; w++) {
        const [cx, cz] = WHEEL_CENTERS[w];
        const hit = raycastAABB(
          o.x, o.y, o.z, dl.x, dy, dl.z,
          cx - 0.21, 0.02, cz - 0.40,
          cx + 0.21, 0.78, cz + 0.40,
          candidate ? Math.min(bestRange, candidate.dist) : bestRange
        );
        if (hit) {
          const ly = o.y + dy * hit.distance;
          const lz = o.z + dl.z * hit.distance;
          if ((ly - 0.39) * (ly - 0.39) + (lz - cz) * (lz - cz) <= 0.42 * 0.42) {
            const cy = Math.cos(car.yaw);
            const sy = Math.sin(car.yaw);
            candidate = {
              who: c.who,
              slotIndex: c.slotIndex,
              car,
              kind: 'wheel',
              index: w,
              dist: hit.distance,
              pointX: ox + dx * hit.distance,
              pointY: oy + dy * hit.distance,
              pointZ: oz + dz * hit.distance,
              normalX: cy * hit.normalX + sy * hit.normalZ,
              normalY: hit.normalY,
              normalZ: -sy * hit.normalX + cy * hit.normalZ,
            };
          }
        }
      }

      if (candidate && (!best || candidate.dist < best.dist)) {
        best = candidate;
        bestRange = candidate.dist;
      }
    }
    return best;
  }

  private onCarHit(
    hit: CarRayHit,
    firearm: boolean,
    damageAmount: number,
    dirX: number,
    dirZ: number,
    px: number,
    py: number,
    pz: number
  ): void {
    const d =
      hit.who === 'civil'
        ? this.worldCars[hit.slotIndex].damage
        : this.policeCarUnits[hit.slotIndex]?.damage ?? createCarDamage();

    if (hit.kind === 'wheel') {
      if (firearm) {
        const profile = this.impactSystem.spawnStaticImpact(
          px, py, pz, hit.normalX, hit.normalY, hit.normalZ, 'rubber', false
        );
        this.sound.playBulletSurfaceImpact('rubber');
        if (!d.flat[hit.index]) {
          d.tireShots[hit.index] += this.weaponId === 'sniper' ? TIRE_SHOTS_TO_POP : 1;
          if (d.tireShots[hit.index] >= TIRE_SHOTS_TO_POP) {
            d.flat[hit.index] = true;
            this.sound.playTirePop();
            this.trauma = Math.min(1, this.trauma + 0.22);
            this.spawnParticles(px, py, pz, 12, 4.5, 0x2f3238, 0.1, 0.4);
            this.syncFlatOnCar(hit.car, d);
            triggerTireBlowout(hit.car, hit.index);
          } else {
            this.spawnImpactParticles(
              px, py, pz, hit.normalX, hit.normalY, hit.normalZ,
              profile.particleCount, profile.particleSpeed, profile.particleHex, profile.secondaryParticleHex, 0.05, profile.gravityScale
            );
          }
          d.dirty = true;
        }
      }
      return;
    }

    this.hitsCount += 1;
    if (d.burning) {
      d.fuse -= firearm ? (damageAmount >= 65 ? 1.45 : 0.85) : 0.7;
      hit.car.vy = Math.max(hit.car.vy, 1.3);
      if (hit.car.vy > 0.4) hit.car.grounded = false;
      this.sound.playImpact('metal');
      this.spawnParticles(px, py, pz, 10, 6.2, 0xff8b24, 0.09, 0.7);
      this.trauma = Math.min(1, this.trauma + 0.14);
      return;
    }

    if (firearm) {
      // Punchy realistic firearm lethality (3-4 shotgun blasts, ~3 sniper shots, ~14 rifle hits, ~7 revolver hits)
      // while keeping car-to-car / wall crash durability strong!
      let shotWeight = 1.0;
      let gunCarDmg = damageAmount * 1.15;
      if (this.weaponId === 'sniper') {
        shotWeight = 2.6;
        gunCarDmg = 210; // ~3 heavy .338 AP shots
      } else if (this.weaponId === 'shotgun') {
        shotWeight = 0.62;
        gunCarDmg = 28; // 6 pellets * 28 = 168 dmg -> ~3.7 solid blasts
      } else if (this.weaponId === 'revolver') {
        shotWeight = 2.0;
        gunCarDmg = 90; // ~7 shots
      } else if (this.weaponId === 'rifle') {
        shotWeight = 1.0;
        gunCarDmg = 46; // ~14 hits
      } else if (this.weaponId === 'smg') {
        shotWeight = 0.76;
        gunCarDmg = 34; // ~18 hits
      } else if (this.weaponId === 'pistol') {
        shotWeight = 0.95;
        gunCarDmg = 42; // ~15 hits
      }
      d.bodyShots += shotWeight;
      d.health = Math.max(0, d.health - gunCarDmg);
      this.sound.playImpact('metal');
      this.sound.playBulletSurfaceImpact('car_metal');
      const model =
        hit.who === 'civil'
          ? this.worldCars[hit.slotIndex].model
          : this.getPoliceCarModel(this.policeCarUnits[hit.slotIndex]);
      // Attach real bullet-hole decal directly onto the exact car mesh polygon hit
      this.addBulletHoleToCar(model, px, py, pz, hit.normalX, hit.normalY, hit.normalZ, hit.isGlass ?? false);
      this.spawnSparkBurst(px, py, pz, hit.normalX * 3.2, hit.normalZ * 3.2, 7, 6.2);
      this.spawnSmoke(px, py, pz, hit.normalX * 0.8, 1.1, hit.normalZ * 0.8, 0.14, 0.42, 0.38, 0.55);
    } else if (this.weaponId === 'fists') {
      // Puños: solo golpe y rayoncitos de chispa. Sin abolladuras, huecos ni daño de vida
      // (las abolladuras de puño recreaban la geometría del auto y congelaban el juego).
      this.sound.playImpact('metal');
      this.trauma = Math.min(1, this.trauma + 0.05);
      this.spawnSparkBurst(px, py, pz, -dirX * 0.35, -dirZ * 0.35, 3, 3.2);
    } else {
      const len = Math.hypot(dirX, dirZ) || 1;
      registerImpact(d, hit.car, px, py, pz, -dirX / len, -dirZ / len, 5.5);
      this.sound.playImpact('metal');
      this.trauma = Math.min(1, this.trauma + 0.18);
      this.spawnParticles(px, py, pz, 8, 5, 0xffcf56, 0.07, 1);
    }
    hit.car.damageFactor = carDamageFactor(d);
  }

  private knockCarsNear(ox: number, oz: number, radius: number, strength: number): void {
    const list: CarState[] = [];
    for (const slot of this.worldCars) {
      if (!slot.damage.destroyed) list.push(slot.state);
    }
    for (const u of this.policeCarUnits) {
      if (!u.damage.destroyed) list.push(u.car);
    }
    for (const c of list) {
      const dx = c.x - ox;
      const dz = c.z - oz;
      const d = Math.hypot(dx, dz);
      if (d > radius || d < 0.01) continue;
      const falloff = 1 - d / radius;
      const f = falloff * strength;
      c.vx += (dx / d) * f;
      c.vz += (dz / d) * f;
      c.speed = c.vx * -Math.sin(c.yaw) + c.vz * -Math.cos(c.yaw);
      if (d < radius * 0.62) {
        triggerCarExplosionLaunch(c, dx / d, dz / d);
      } else {
        c.vy = Math.max(c.vy, falloff * 3.8);
        c.grounded = false;
        c.rollRate = (c.rollRate ?? 0) + (dx >= 0 ? -1 : 1) * falloff * 2.8;
      }
    }
  }

  private startBurningCar(car: CarState, d: CarDamage, isActivePlayerCar: boolean): void {
    if (d.burning || d.destroyed) return;
    d.burning = true;
    d.fuse = BURN_FUSE;

    if (isActivePlayerCar && this.player.inCar) {
      // Bail out cleanly while car keeps its forward momentum!
      this.tryToggleCar();
    }
    this.resetTouchInput();

    // Keep moving, swerve, and possibly roll over instead of stopping at zero velocity!
    initiateCarBurnMotion(car, Math.random());
    registerBlastDeformation(d, 4, 0.92);
    // Ignition flash burst from engine bay
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    this.spawnFlame(car.x + fx * 1.15, car.y + 0.95, car.z + fz * 1.15, car.vx * 0.3, 3.2, car.vz * 0.3, 0.95, 2.2, 0.48, 0.95);
    this.spawnSparkBurst(car.x + fx * 1.15, car.y + 0.95, car.z + fz * 1.15, fx * 2, fz * 2, 10, 7.5);
    this.sound.playImpact('metal');
    this.trauma = Math.min(1, this.trauma + 0.42);
    this.emitHud();
  }

  private resolveCarDebrisPaintHex(model: PS2CarModel | undefined, fallbackHex: number): number {
    if (!model) return fallbackHex;
    let bestHex = fallbackHex;
    let bestScore = 0;
    const hsl = { h: 0, s: 0, l: 0 };
    for (const dm of model.deform) {
      const mat = dm.mesh.material;
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std?.color) continue;
        std.color.getHSL(hsl);
        const score = hsl.s * 1.4 + (hsl.l > 0.16 && hsl.l < 0.82 ? 0.5 : 0);
        if (hsl.s > 0.16 && score > bestScore) {
          bestScore = score;
          bestHex = std.color.getHex();
        }
      }
    }
    return bestHex;
  }

  private triggerBurningPop(car: CarState, d: CarDamage): void {
    this.sound.playExplosion();
    this.trauma = Math.min(1, this.trauma + 0.42);
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    const ex = car.x + fx * 0.8;
    const ez = car.z + fz * 0.8;
    for (let i = 0; i < 8; i++) {
      this.spawnFlame(
        ex + (Math.random() - 0.5) * 0.9,
        car.y + 0.85 + Math.random() * 0.4,
        ez + (Math.random() - 0.5) * 0.9,
        car.vx * 0.4 + (Math.random() - 0.5) * 4.5,
        2.8 + Math.random() * 4.8,
        car.vz * 0.4 + (Math.random() - 0.5) * 4.5,
        0.95, 2.5, 0.36 + Math.random() * 0.22,
        i < 3 ? 0.98 : 0.65
      );
    }
    this.spawnSmoke(ex, car.y + 1.2, ez, car.vx * 0.2, 3.2, car.vz * 0.2, 1.0, 3.1, 1.5, 0.12);
    this.spawnSparkBurst(ex, car.y + 0.9, ez, 0, 0, 14, 10.5);
    registerBlastDeformation(d, 3, 1.05);
    // Moderate secondary pop/rock while burning (save full sky-flip launch for the main detonation)
    car.vy = Math.max(car.vy, 1.45);
    car.pitchRate = (car.pitchRate ?? 0) + (Math.random() - 0.5) * 1.4;
    car.rollRate = (car.rollRate ?? 0) + (Math.random() - 0.5) * 2.1;
    car.vx += (Math.random() - 0.5) * 2.4;
    car.vz += (Math.random() - 0.5) * 2.4;
    const chained = applyExplosionImpulse(car.x, car.y + 0.5, car.z, 5.5, 14, this.dynamicProps, '');
    for (const cid of chained) {
      const cp = this.dynamicProps.find((p) => p.id === cid);
      if (cp) this.triggerExplosionAt(cp.x, cp.y + 0.5, cp.z, cp.id);
    }
    d.dirty = true;
  }

  private explodeCivilCar(slot: WorldCarSlot): void {
    this.flashIfPlayer();
    const car = slot.state;
    const { x, y, z, yaw } = car;
    const pitch = car.pitchAngle ?? car.airPitch ?? 0;
    const roll = car.rollAngle ?? car.rollTilt ?? 0;
    const paintHex = this.resolveCarDebrisPaintHex(slot.model, CAR_DEBRIS_PAINT_FALLBACK[slot.kind]);
    this.spawnDebris(x, y, z, yaw, paintHex, slot.model, car.vx, car.vy, car.vz, pitch, roll);
    this.clearCarBulletHoles(slot.model);
    slot.damage.burning = false;
    slot.damage.destroyed = true;
    slot.respawnTimer = 45;
    slot.model.root.visible = false;
    car.x = 9999;
    car.z = 9999;
    car.vx = 0;
    car.vy = 0;
    car.vz = 0;
    car.speed = 0;
    car.flatTires = 0;
    car.burnActive = false;
    car.burnRollAngle = 0;
    car.burnRollRate = 0;
    car.burnRollTarget = 0;
    car.pitchAngle = 0;
    car.pitchRate = 0;
    car.rollAngle = 0;
    car.rollRate = 0;
    car.yawRate = 0;
    car.onRoof = false;
    car.roofCrush = 0;
    car.flipCount = 0;
    this.triggerExplosionAt(x, y + 0.65, z, slot.id);
    this.emitHud();
  }

  private explodePoliceCar(unit: PoliceCarUnit): void {
    this.flashIfPlayer();
    const car = unit.car;
    const { x, y, z, yaw } = car;
    const pitch = car.pitchAngle ?? car.airPitch ?? 0;
    const roll = car.rollAngle ?? car.rollTilt ?? 0;
    const activeModel = this.getPoliceCarModel(unit);
    const paintHex = this.resolveCarDebrisPaintHex(
      activeModel,
      unit.variant === 'pickup' ? CAR_DEBRIS_PAINT_FALLBACK.police_pickup : CAR_DEBRIS_PAINT_FALLBACK.police_car
    );
    this.spawnDebris(x, y, z, yaw, paintHex, activeModel, car.vx, car.vy, car.vz, pitch, roll);
    const pair = this.policeCarShells[unit.slotIdx];
    if (pair) {
      this.clearCarBulletHoles(pair.carModel);
      this.clearCarBulletHoles(pair.pickupModel);
      pair.carModel.root.visible = false;
      pair.pickupModel.root.visible = false;
    }
    this.policeCarUnits = this.policeCarUnits.filter((u) => u !== unit);
    if (this.getWantedLevel() > 0) this.policeDispatchTimer = Math.max(this.policeDispatchTimer, 4.5);
    this.triggerExplosionAt(x, y + 0.65, z, unit.id);
    this.emitHud();
  }

  private checkCarWrecks(dt: number): void {
    this.worldCars.forEach((slot, idx) => {
      const d = slot.damage;
      const c = slot.state;
      if (d.destroyed || d.burning) return;
      // Only burn after sustained upside-down time AND significant damage (never explode just for flipping briefly!)
      if (c.onRoof && d.health < CAR_MAX_HEALTH * 0.45) {
        d.roofBurnTimer = (d.roofBurnTimer ?? 0) + dt;
      } else {
        d.roofBurnTimer = Math.max(0, (d.roofBurnTimer ?? 0) - dt * 0.5);
      }
      const roofFire = (d.roofBurnTimer ?? 0) >= ROOF_BURN_DELAY;
      if (d.health <= 0 || d.bodyShots >= BODY_SHOTS_TO_EXPLODE || roofFire) {
        this.startBurningCar(c, d, this.player.inCar && this.activeCarIndex === idx);
      }
    });
    for (const unit of this.policeCarUnits) {
      const od = unit.damage;
      if (od.destroyed || od.burning) continue;
      const pc = unit.car;
      if (pc.onRoof && od.health < CAR_MAX_HEALTH * 0.45) {
        od.roofBurnTimer = (od.roofBurnTimer ?? 0) + dt;
      } else {
        od.roofBurnTimer = Math.max(0, (od.roofBurnTimer ?? 0) - dt * 0.5);
      }
      const roofFire = (od.roofBurnTimer ?? 0) >= ROOF_BURN_DELAY;
      if (od.health <= 0 || od.bodyShots >= BODY_SHOTS_TO_EXPLODE || roofFire) {
        this.startBurningCar(pc, od, false);
      }
    }
  }

  private respawnCivilCar(slot: WorldCarSlot): void {
    slot.damage = createCarDamage();
    slot.respawnTimer = 0;
    slot.state = createParkedCarState(slot.spawnX, slot.spawnZ, slot.spawnYaw, hudKmhToMs(CAR_TOP_SPEED_KMH[slot.kind]));
    this.syncCarModelMetrics(slot.model, slot.state);
    if (this.assetsLoaded) {
      this.clearCarBulletHoles(slot.model);
      applyDents(slot.model, [], 0);
      applyTireState(slot.model, slot.damage.flat);
      slot.model.root.visible = true;
    }
    this.applyCarPose(slot.model, slot.state, slot.damage.flat);
    this.emitHud();
  }

  private emitBurningCarVfx(car: CarState, heat: number, dt: number): void {
    const vfxScale = this.isMobile ? 0.45 : 1;
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    const rx = Math.cos(car.yaw);
    const rz = -Math.sin(car.yaw);
    const engX = car.x + fx * 1.1;
    const engZ = car.z + fz * 1.1;

    // Turbulent multi-zone animated flames with organic wind curl & flickering incandescent cores
    const windX = Math.sin(this.vfxTime * 2.1 + car.x * 0.3) * 0.65;
    const windZ = Math.cos(this.vfxTime * 1.7 + car.z * 0.3) * 0.55;
    if (Math.random() < dt * (34 + heat * 48) * vfxScale) {
      const zone = Math.random();
      let sx = engX;
      let sz = engZ;
      let sy = car.y + 0.88;
      if (zone > 0.6 && heat > 0.18) {
        // Cabin flames surging out through windows
        sx = car.x + (Math.random() - 0.5) * 0.95;
        sz = car.z + (Math.random() - 0.5) * 0.95;
        sy = car.y + 1.02;
      } else if (zone > 0.38 && heat > 0.42) {
        // Underbody / fender fuel spill flames
        sx = car.x + rx * (Math.random() - 0.5) * 1.35;
        sz = car.z + rz * (Math.random() - 0.5) * 1.35;
        sy = car.y + 0.32;
      } else {
        sx += (Math.random() - 0.5) * 0.85;
        sz += (Math.random() - 0.5) * 0.72;
      }
      const isCore = Math.random() < 0.38;
      this.spawnFlame(
        sx, sy, sz,
        car.vx * 0.4 + windX + (Math.random() - 0.5) * 0.95,
        (isCore ? 2.1 : 2.8) + heat * 2.4 + Math.random() * 1.4,
        car.vz * 0.4 + windZ + (Math.random() - 0.5) * 0.95,
        isCore ? 0.36 + heat * 0.24 : 0.48 + heat * 0.32,
        isCore ? 0.58 + heat * 0.42 : 0.88 + heat * 0.64,
        isCore ? 0.18 + Math.random() * 0.12 : 0.28 + Math.random() * 0.22,
        isCore ? 0.96 : Math.min(0.88, 0.45 + heat * 0.38 + Math.random() * 0.18)
      );
    }

    // Thick billowing black soot smoke curling smoothly above flame tips
    if (Math.random() < dt * (16 + heat * 20) * vfxScale) {
      this.spawnSmoke(
        engX + (Math.random() - 0.5) * 1.0,
        car.y + 1.32,
        engZ + (Math.random() - 0.5) * 1.0,
        car.vx * 0.18 + windX * 0.9 + (Math.random() - 0.5) * 0.7,
        2.6 + heat * 1.6,
        car.vz * 0.18 + windZ * 0.9 + (Math.random() - 0.5) * 0.7,
        0.72 + heat * 0.28,
        2.6 + heat * 1.25,
        1.55 + Math.random() * 0.85,
        0.08 + (1 - heat) * 0.08
      );
    }

    // Crackling embers/sparks & escalating heat shudder
    if (Math.random() < dt * (14 + heat * 32) * vfxScale) {
      this.spawnSparkBurst(engX, car.y + 0.98, engZ, car.vx * 0.2 + windX, car.vz * 0.2 + windZ, 2, 5.4 + heat * 3.8);
    }
    if (heat > 0.72) {
      car.suspensionOffset += (Math.random() - 0.5) * 0.025 * (heat - 0.65);
    }
  }

  private updateCarDamage(dt: number): void {
    for (const slot of this.worldCars) {
      tickCarDamage(slot.damage, dt);
      if (slot.damage.destroyed) {
        slot.respawnTimer -= dt;
        if (slot.respawnTimer <= 0 && !this.isSpotVisibleToPlayer(slot.spawnX, slot.spawnZ)) this.respawnCivilCar(slot);
      }
    }
    for (const unit of this.policeCarUnits) {
      tickCarDamage(unit.damage, dt);
    }
    this.checkCarWrecks(dt);

    for (const slot of this.worldCars) {
      const d = slot.damage;
      const car = slot.state;
      if (!d.destroyed && d.burning) {
        d.fuse -= dt;
        const heat = Math.max(0, Math.min(1, 1 - Math.max(0, d.fuse) / BURN_FUSE));
        const stage = d.popStage ?? 0;
        if (heat >= 0.34 && stage < 1) {
          d.popStage = 1;
          this.triggerBurningPop(car, d);
        } else if (heat >= 0.72 && stage < 2) {
          d.popStage = 2;
          this.triggerBurningPop(car, d);
        }
        this.emitBurningCarVfx(car, heat, dt);
        if (d.fuse <= 0) this.explodeCivilCar(slot);
      } else if (!d.destroyed && !d.burning && d.health < CAR_MAX_HEALTH * 0.48 && Math.random() < dt * 9) {
        const fx = -Math.sin(car.yaw);
        const fz = -Math.cos(car.yaw);
        const shade = d.health < CAR_MAX_HEALTH * 0.24 ? 0.2 : 0.52;
        this.spawnSmoke(
          car.x + fx * 1.15, car.y + 1.0, car.z + fz * 1.15,
          car.vx * 0.2, 1.8, car.vz * 0.2,
          0.42, 1.35, 1.1, shade
        );
      }

      if (d.dirty && this.assetsLoaded) {
        applyDents(slot.model, d.dents, Math.max(d.roofCrush ?? 0, car.roofCrush ?? 0));
        applyTireState(slot.model, d.flat);
        d.dirty = false;
      }
    }

    for (const unit of [...this.policeCarUnits]) {
      const pd = unit.damage;
      const pc = unit.car;
      if (pd.burning) {
        pd.fuse -= dt;
        const heat = Math.max(0, Math.min(1, 1 - Math.max(0, pd.fuse) / BURN_FUSE));
        const stage = pd.popStage ?? 0;
        if (heat >= 0.34 && stage < 1) {
          pd.popStage = 1;
          this.triggerBurningPop(pc, pd);
        } else if (heat >= 0.72 && stage < 2) {
          pd.popStage = 2;
          this.triggerBurningPop(pc, pd);
        }
        this.emitBurningCarVfx(pc, heat, dt);
        if (pd.fuse <= 0) {
          this.explodePoliceCar(unit);
          continue;
        }
      } else if (pd.health < CAR_MAX_HEALTH * 0.48 && Math.random() < dt * 9) {
        const fx = -Math.sin(pc.yaw);
        const fz = -Math.cos(pc.yaw);
        this.spawnSmoke(
          pc.x + fx * 1.15, pc.y + 1.0, pc.z + fz * 1.15,
          pc.vx * 0.2, 1.8, pc.vz * 0.2,
          0.42, 1.35, 1.1, pd.health < CAR_MAX_HEALTH * 0.24 ? 0.2 : 0.52
        );
      }
      if (pd.dirty && this.assetsLoaded) {
        const activeModel = this.getPoliceCarModel(unit);
        applyDents(activeModel, pd.dents, Math.max(pd.roofCrush ?? 0, pc.roofCrush ?? 0));
        applyTireState(activeModel, pd.flat);
        pd.dirty = false;
      }
    }

    this.updateDebris(dt);
    this.updateWreckFades();
  }

  /**
   * Helicópteros y barcos destruidos se quedan en escena: a los 12 s empiezan a desvanecerse
   * (3 s) y desaparecen. Al reaparecer un vehículo nuevo, el modelo vuelve a ser opaco.
   */
  private updateWreckFades(): void {
    if (this.heliModel) {
      const h = this.heliState;
      applyWreckFade(this.heliModel.root, h.exploded ? wreckAlphaForAge(h.respawnTimer) : 1);
    }
    for (const u of this.policeHeliUnits) {
      applyWreckFade(u.model.root, u.state.exploded ? wreckAlphaForAge(u.state.respawnTimer) : 1);
    }
    for (const slot of this.worldBoats) {
      applyWreckFade(slot.model.root, slot.boat.sunk ? wreckAlphaForAge(slot.boat.respawnTimer) : 1);
    }
    if (this.policeBoatUnit) {
      const pb = this.policeBoatUnit.boat;
      applyWreckFade(this.policeBoatUnit.model.root, pb.sunk ? wreckAlphaForAge(pb.respawnTimer) : 1);
    }
  }

  private spawnRisingPuff(
    x: number,
    y: number,
    z: number,
    size: number,
    life: number,
    rise: number,
    colorHex: number,
    gravityScale: number
  ): void {
    _color.setHex(colorHex);
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 0.45;
    slot.y = y;
    slot.z = z + (Math.random() - 0.5) * 0.45;
    slot.vx = (Math.random() - 0.5) * 0.9;
    slot.vy = rise * (0.8 + Math.random() * 0.4);
    slot.vz = (Math.random() - 0.5) * 0.9;
    slot.maxLife = life * (0.8 + Math.random() * 0.4);
    slot.life = slot.maxLife;
    slot.size = size * (0.85 + Math.random() * 0.3);
    slot.r = _color.r;
    slot.g = _color.g;
    slot.b = _color.b;
    slot.gravityScale = gravityScale;
  }

  private getDebrisMaterial(hex: number, roughness = 0.48, metalness = 0.32): THREE.MeshStandardMaterial {
    let mat = this.sharedDebrisMats.get(hex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
      this.sharedDebrisMats.set(hex, mat);
    }
    return mat;
  }

  private spawnDebris(
    x: number,
    y: number,
    z: number,
    yaw: number,
    paintHex: number,
    model?: PS2CarModel,
    baseVx = 0,
    baseVy = 0,
    baseVz = 0,
    basePitch = 0,
    baseRoll = 0
  ): void {
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    if (model) {
      model.root.updateMatrixWorld(true);
    }

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const carSpeed = Math.hypot(baseVx, baseVz);

    // Shared wreck group: EVERY piece + charred car body dissolves together smoothly at the exact same moment!
    const wreckId = this.nextWreckId++;
    const SHARED_LIFE = WRECK_TOTAL_SECONDS;
    const FADE_DURATION = WRECK_FADE_SECONDS;
    const wreckMats: THREE.MeshStandardMaterial[] = [];
    const registerMat = (hex: number, roughness = 0.52, metalness = 0.3, opacity = 1.0) => {
      const m = new THREE.MeshStandardMaterial({
        color: hex,
        roughness,
        metalness,
        transparent: opacity < 1.0,
        opacity,
      });
      m.userData.baseOpacity = opacity;
      wreckMats.push(m);
      return m;
    };
    this.wreckGroups.set(wreckId, {
      mats: wreckMats,
      life: SHARED_LIFE,
      maxLife: SHARED_LIFE,
      fadeDuration: FADE_DURATION,
      isFading: false,
    });

    const wheelMat = registerMat(0x1b1d22, 0.9, 0.08);
    const paintMat = registerMat(paintHex, 0.52, 0.32);
    const scorchedPaint = new THREE.Color(paintHex).multiplyScalar(0.42).getHex();
    const scorchedMat = registerMat(scorchedPaint, 0.78, 0.22);
    const trimMat = registerMat(0x16191f, 0.74, 0.34);
    const engineMat = registerMat(0x2b303a, 0.54, 0.72);
    const chassisMat = registerMat(0x17181c, 0.92, 0.18);
    const hulkCharMat = registerMat(0x191a1e, 0.96, 0.12);
    const glassMat = registerMat(0x8fb8d0, 0.14, 0.25, 0.62);

    // 1. Detach all 4 real car wheels as physical ragdoll pieces
    const wheelCount = Math.max(4, model?.wheelSpinMeshes.length ?? 0);
    for (let i = 0; i < Math.min(4, wheelCount); i++) {
      const spinGroup = model?.wheelSpinMeshes[i];
      let wheelObj: THREE.Object3D;
      let startX = x + (i % 2 === 0 ? -0.95 : 0.95);
      let startY = y + 0.36;
      let startZ = z + (i < 2 ? -1.35 : 1.35);

      if (spinGroup && spinGroup.children.length > 0) {
        spinGroup.getWorldPosition(_wheelWorldPos);
        startX = _wheelWorldPos.x;
        startY = Math.max(y + 0.36, _wheelWorldPos.y);
        startZ = _wheelWorldPos.z;
        const cloneWrap = new THREE.Group();
        for (const ch of spinGroup.children) {
          if ((ch as THREE.Mesh).isMesh) {
            const src = ch as THREE.Mesh;
            const cloneOneMat = (orig: THREE.Material): THREE.MeshStandardMaterial => {
              const std = orig as THREE.MeshStandardMaterial;
              const cloned = std.clone() as THREE.MeshStandardMaterial;
              // Preserve tire/rim texture maps instead of stripping to pure white base color
              if (cloned.map) {
                cloned.color.multiplyScalar(0.72);
              } else {
                cloned.color.multiplyScalar(0.62);
              }
              cloned.roughness = Math.min(0.96, Math.max(0.72, cloned.roughness ?? 0.85));
              cloned.metalness = Math.min(0.28, cloned.metalness ?? 0.15);
              cloned.userData.baseOpacity = typeof cloned.opacity === 'number' ? cloned.opacity : 1.0;
              wreckMats.push(cloned);
              return cloned;
            };
            const nextMat = Array.isArray(src.material)
              ? src.material.map(cloneOneMat)
              : cloneOneMat(src.material);
            const m = new THREE.Mesh(src.geometry, nextMat);
            m.castShadow = false;
            m.position.copy(src.position);
            m.quaternion.copy(src.quaternion);
            m.scale.copy(src.scale);
            cloneWrap.add(m);
          }
        }
        wheelObj = cloneWrap;
      } else {
        const geo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 10);
        geo.rotateZ(Math.PI / 2);
        wheelObj = new THREE.Mesh(geo, wheelMat);
      }

      const outSide = i % 2 === 0 ? -1 : 1;
      const outFwd = i < 2 ? 1 : -1;
      const outSpeed = rnd(5.2, 9.2);

      const state: DebrisPieceState = {
        x: startX,
        y: startY,
        z: startZ,
        vx: baseVx * 0.94 + rightX * outSide * outSpeed + fwdX * outFwd * rnd(2.0, 4.8) + rnd(-0.9, 0.9),
        vy: Math.max(4.0, baseVy * 0.78 + rnd(5.6, 9.8)),
        vz: baseVz * 0.94 + rightZ * outSide * outSpeed + fwdZ * outFwd * rnd(2.0, 4.8) + rnd(-0.9, 0.9),
        rx: basePitch + rnd(-0.5, 0.5),
        ry: yaw + rnd(-0.5, 0.5),
        rz: baseRoll + rnd(-0.4, 0.4),
        sx: rnd(-12, 12),
        sy: rnd(-8, 8),
        sz: rnd(-7, 7),
        halfW: 0.14,
        halfH: 0.14,
        halfD: 0.35,
        radius: 0.35,
        isWheel: true,
        mass: 1.25,
        airDrag: 0.16,
        groundFriction: 2.1,
        kind: 'wheel',
        bounciness: 0.45,
        life: SHARED_LIFE,
        wreckId,
        fadeDuration: FADE_DURATION,
        smoking: i % 2 === 0,
        burning: i === 0,
      };
      wheelObj.position.set(state.x, state.y, state.z);
      wheelObj.rotation.set(state.rx, state.ry, state.rz);
      this.scene.add(wheelObj);
      this.debris.push({ obj: wheelObj, state, wreckId });
    }

    // 2. Persistent charred car body shell ("carrocería") cloned from the real crushed vehicle model!
    let hulkObj: THREE.Object3D;
    let hulkHalfH = 0.52;
    if (model && model.bodyGroup.children.length > 0) {
      const hull = new THREE.Group();
      model.bodyGroup.traverse((child) => {
        const src = child as THREE.Mesh;
        if (!src.isMesh || !src.geometry) return;
        const srcMat = Array.isArray(src.material) ? src.material[0] : src.material;
        if ((srcMat as THREE.MeshStandardMaterial)?.transparent && ((srcMat as THREE.MeshStandardMaterial).opacity ?? 1) < 0.7) {
          return; // Skip intact clear windows on the burned-out husk
        }
        const m = new THREE.Mesh(src.geometry, hulkCharMat);
        m.castShadow = false;
        m.receiveShadow = true;
        // Preserve local transform relative to bodyGroup
        m.position.copy(src.position);
        m.quaternion.copy(src.quaternion);
        m.scale.copy(src.scale);
        let parent = src.parent;
        while (parent && parent !== model.bodyGroup) {
          m.position.multiply(parent.scale).applyQuaternion(parent.quaternion).add(parent.position);
          m.quaternion.premultiply(parent.quaternion);
          m.scale.multiply(parent.scale);
          parent = parent.parent;
        }
        hull.add(m);
      });
      // Center geometry vertically around its resting midpoint so it settles cleanly onto asphalt y=0
      const box = new THREE.Box3().setFromObject(hull);
      if (!box.isEmpty()) {
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);
        for (const ch of hull.children) {
          ch.position.y -= center.y;
        }
        hulkHalfH = Math.max(0.28, Math.min(0.85, size.y * 0.44));
      }
      hulkObj = hull;
    } else {
      hulkObj = this.debrisCache.buildPart('chassis', hulkCharMat, trimMat, engineMat, chassisMat, glassMat, 1);
      hulkHalfH = 0.28;
    }

    const hulkState: DebrisPieceState = {
      x,
      y: Math.max(y + hulkHalfH, hulkHalfH),
      z,
      vx: baseVx * 0.96,
      vy: Math.max(2.6, baseVy * 0.7 + 4.4 + Math.min(2.6, carSpeed * 0.14)),
      vz: baseVz * 0.96,
      rx: basePitch,
      ry: yaw,
      rz: baseRoll,
      sx: carSpeed > 4 ? -Math.min(4.2, carSpeed * 0.22) : rnd(-1.4, 1.4),
      sy: rnd(-1.2, 1.2),
      sz: rnd(-1.6, 1.6),
      halfW: 0.92,
      halfH: hulkHalfH,
      halfD: 2.05,
      radius: 1.45,
      isWheel: false,
      mass: 11.0,
      airDrag: 0.22,
      groundFriction: 4.0,
      kind: 'chassis',
      bounciness: 0.14,
      life: SHARED_LIFE,
      wreckId,
      fadeDuration: FADE_DURATION,
      flatResting: true,
      smoking: true,
      burning: true,
    };
    hulkObj.position.set(hulkState.x, hulkState.y, hulkState.z);
    hulkObj.rotation.set(hulkState.rx, hulkState.ry, hulkState.rz);
    this.scene.add(hulkObj);
    this.debris.push({ obj: hulkObj, state: hulkState, wreckId });

    // 3. Recognizable blown-off composite car panels sharing the exact same wreckId & lifetime
    const parts: Array<{
      kind: DebrisPartKind;
      dims: [number, number, number];
      mat: THREE.MeshStandardMaterial;
      localX: number;
      localY: number;
      localZ: number;
      fwdPush: number;
      sidePush: number;
      upMin: number;
      upMax: number;
      velKeep: number;
      mass: number;
      airDrag: number;
      groundFriction: number;
      bounciness: number;
      side?: number;
      smoking?: boolean;
      burning?: boolean;
      secondaryBlast?: boolean;
    }> = [
      { kind: 'hood', dims: [1.38, 0.08, 1.06], mat: paintMat, localX: 0, localY: 0.95, localZ: -1.3, fwdPush: rnd(3.8, 7.6), sidePush: rnd(-2.4, 2.4), upMin: 8.2, upMax: 12.6, velKeep: 0.94, mass: 0.9, airDrag: 0.58, groundFriction: 4.8, bounciness: 0.24, smoking: true, burning: true },
      { kind: 'trunk', dims: [1.3, 0.08, 0.82], mat: scorchedMat, localX: 0, localY: 0.95, localZ: 1.35, fwdPush: rnd(-7.4, -3.6), sidePush: rnd(-2.4, 2.4), upMin: 7.0, upMax: 11.4, velKeep: 0.93, mass: 0.8, airDrag: 0.56, groundFriction: 4.8, bounciness: 0.24 },
      { kind: 'door', dims: [0.09, 0.72, 0.98], mat: paintMat, localX: -0.98, localY: 0.72, localZ: 0.0, fwdPush: rnd(-2.2, 2.2), sidePush: rnd(-9.2, -5.2), upMin: 5.5, upMax: 9.6, velKeep: 0.94, mass: 1.1, airDrag: 0.62, groundFriction: 5.0, bounciness: 0.22, side: -1 },
      { kind: 'door', dims: [0.09, 0.72, 0.98], mat: paintMat, localX: 0.98, localY: 0.72, localZ: 0.0, fwdPush: rnd(-2.2, 2.2), sidePush: rnd(5.2, 9.2), upMin: 5.5, upMax: 9.6, velKeep: 0.94, mass: 1.1, airDrag: 0.62, groundFriction: 5.0, bounciness: 0.22, side: 1 },
      { kind: 'roof', dims: [1.34, 0.1, 1.36], mat: scorchedMat, localX: 0, localY: 1.48, localZ: 0.1, fwdPush: rnd(-2.0, 2.0), sidePush: rnd(-2.8, 2.8), upMin: 9.4, upMax: 13.8, velKeep: 0.92, mass: 1.4, airDrag: 0.64, groundFriction: 4.8, bounciness: 0.2, smoking: true },
      { kind: 'bumper', dims: [1.56, 0.2, 0.4], mat: trimMat, localX: 0, localY: 0.38, localZ: -2.0, fwdPush: rnd(5.4, 9.2), sidePush: rnd(-2.2, 2.2), upMin: 5.0, upMax: 8.8, velKeep: 0.95, mass: 0.65, airDrag: 0.42, groundFriction: 5.2, bounciness: 0.28 },
      { kind: 'bumper', dims: [1.56, 0.2, 0.4], mat: trimMat, localX: 0, localY: 0.38, localZ: 2.0, fwdPush: rnd(-9.2, -5.4), sidePush: rnd(-2.2, 2.2), upMin: 5.0, upMax: 8.8, velKeep: 0.95, mass: 0.65, airDrag: 0.42, groundFriction: 5.2, bounciness: 0.28 },
      { kind: 'engine', dims: [0.62, 0.5, 0.68], mat: engineMat, localX: 0, localY: 0.72, localZ: -1.15, fwdPush: rnd(2.8, 5.8), sidePush: rnd(-2.8, 2.8), upMin: 8.4, upMax: 12.8, velKeep: 0.96, mass: 3.4, airDrag: 0.14, groundFriction: 4.2, bounciness: 0.26, smoking: true, burning: true, secondaryBlast: true },
    ];

    for (const part of parts) {
      const obj = this.debrisCache.buildPart(
        part.kind,
        part.mat,
        trimMat,
        engineMat,
        chassisMat,
        glassMat,
        part.side ?? 1
      );
      const sxWorld = x + rightX * part.localX - fwdX * part.localZ;
      const szWorld = z + rightZ * part.localX - fwdZ * part.localZ;
      const state: DebrisPieceState = {
        x: sxWorld,
        y: y + part.localY,
        z: szWorld,
        vx: baseVx * part.velKeep + fwdX * part.fwdPush + rightX * part.sidePush + rnd(-0.9, 0.9),
        vy: Math.max(3.4, baseVy * 0.8 + rnd(part.upMin, part.upMax)),
        vz: baseVz * part.velKeep + fwdZ * part.fwdPush + rightZ * part.sidePush + rnd(-0.9, 0.9),
        rx: basePitch + rnd(-0.45, 0.45),
        ry: yaw + rnd(-0.35, 0.35),
        rz: baseRoll + rnd(-0.45, 0.45),
        sx: rnd(-10, 10),
        sy: rnd(-8, 8),
        sz: rnd(-9, 9),
        halfW: part.dims[0] * 0.5,
        halfH: part.dims[1] * 0.5,
        halfD: part.dims[2] * 0.5,
        radius: Math.max(part.dims[0], part.dims[2]) * 0.42,
        isWheel: false,
        mass: part.mass,
        airDrag: part.airDrag,
        groundFriction: part.groundFriction,
        kind: part.kind,
        bounciness: part.bounciness,
        life: SHARED_LIFE,
        wreckId,
        fadeDuration: FADE_DURATION,
        flatResting: true,
        smoking: part.smoking,
        burning: part.burning,
        secondaryBlast: part.secondaryBlast,
      };
      obj.position.set(state.x, state.y, state.z);
      obj.rotation.set(state.rx, state.ry, state.rz);
      this.scene.add(obj);
      this.debris.push({ obj, state, wreckId });
    }

    // 4. Jagged tinted glass shards sharing the same wreckId so all debris fades out together
    for (let g = 0; g < 6; g++) {
      const shard = this.debrisCache.buildPart('glass', paintMat, trimMat, engineMat, chassisMat, glassMat);
      const ang = (g / 6) * Math.PI * 2 + Math.random() * 0.5;
      const spd = rnd(4.2, 8.8);
      const state: DebrisPieceState = {
        x: x + Math.cos(ang) * 0.7,
        y: y + 1.15 + rnd(-0.15, 0.25),
        z: z + Math.sin(ang) * 0.7,
        vx: baseVx * 0.88 + Math.cos(ang) * spd,
        vy: Math.max(2.8, baseVy * 0.68 + rnd(3.8, 8.4)),
        vz: baseVz * 0.88 + Math.sin(ang) * spd,
        rx: rnd(0, 6.28),
        ry: rnd(0, 6.28),
        rz: rnd(0, 6.28),
        sx: rnd(-16, 16),
        sy: rnd(-12, 12),
        sz: rnd(-16, 16),
        halfW: 0.16,
        halfH: 0.015,
        halfD: 0.18,
        radius: 0.18,
        isWheel: false,
        mass: 0.12,
        airDrag: 0.9,
        groundFriction: 5.8,
        kind: 'glass',
        bounciness: 0.18,
        life: SHARED_LIFE,
        wreckId,
        fadeDuration: FADE_DURATION,
        flatResting: true,
      };
      shard.position.set(state.x, state.y, state.z);
      shard.rotation.set(state.rx, state.ry, state.rz);
      this.scene.add(shard);
      this.debris.push({ obj: shard, state, wreckId });
    }
  }

  private disposeDebrisObject(obj: THREE.Object3D): void {
    this.scene.remove(obj);
  }

  private updateDebris(dt: number): void {
    if (this.debris.length === 0 && this.wreckGroups.size === 0) return;

    // Advance shared wreck timers & apply synchronized smooth fade-dissolve across all parts of each wreck
    const expiredWrecks: number[] = [];
    this.wreckGroups.forEach((grp, id) => {
      grp.life -= dt;
      if (grp.life <= 0) {
        expiredWrecks.push(id);
      } else if (grp.life <= grp.fadeDuration) {
        if (!grp.isFading) {
          grp.isFading = true;
          for (const m of grp.mats) {
            m.transparent = true;
            m.depthWrite = false;
            m.needsUpdate = true;
          }
        }
        const t = Math.max(0, Math.min(1, grp.life / grp.fadeDuration));
        const smoothAlpha = t * t * (3 - 2 * t);
        for (const m of grp.mats) {
          const baseOp = typeof m.userData.baseOpacity === 'number' ? m.userData.baseOpacity : 1.0;
          m.opacity = baseOp * smoothAlpha;
        }
      }
    });

    const states = this.debrisStatesScratch;
    states.length = 0;
    for (let i = 0; i < this.debris.length; i++) {
      states.push(this.debris[i].state);
    }
    const scrapes = this.debrisScrapesScratch;
    scrapes.length = 0;
    const blasts = stepDebrisPhysics(states, this.staticBoxes, dt, this.dynamicProps, scrapes);
    for (const b of blasts) {
      this.sound.playExplosion();
      this.trauma = Math.min(1, this.trauma + 0.44);
      for (let k = 0; k < 10; k++) {
        this.spawnFlame(
          b.x + (Math.random() - 0.5) * 0.6,
          b.y + 0.25,
          b.z + (Math.random() - 0.5) * 0.6,
          (Math.random() - 0.5) * 5.2,
          3.0 + Math.random() * 5.2,
          (Math.random() - 0.5) * 5.2,
          0.65, 1.85, 0.34 + Math.random() * 0.2,
          k < 4 ? 1.0 : 0.68
        );
      }
      this.spawnSparkBurst(b.x, b.y + 0.2, b.z, 0, 0, 16, 11.5);
      this.spawnSmoke(b.x, b.y + 0.6, b.z, 0, 3.6, 0, 1.0, 3.2, 1.5, 0.1);
      const chained = applyExplosionImpulse(b.x, b.y, b.z, 6.2, 18, this.dynamicProps, '');
      for (const cid of chained) {
        const cp = this.dynamicProps.find((p) => p.id === cid);
        if (cp) this.triggerExplosionAt(cp.x, cp.y + 0.5, cp.z, cp.id);
      }
    }
    for (const sc of scrapes) {
      this.spawnSparkBurst(sc.x, sc.y, sc.z, -sc.vx * 0.28, -sc.vz * 0.28, sc.intensity > 0.6 ? 5 : 2, 5.5 + sc.intensity * 3.5);
    }

    const expiredSet = expiredWrecks.length > 0 ? new Set(expiredWrecks) : null;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const entry = this.debris[i];
      const st = entry.state;
      const grp = this.wreckGroups.get(entry.wreckId);
      if (expiredSet?.has(entry.wreckId)) {
        this.disposeDebrisObject(entry.obj);
        this.debris.splice(i, 1);
        continue;
      }
      entry.obj.position.set(st.x, st.y, st.z);
      entry.obj.rotation.set(st.rx, st.ry, st.rz);
      // Keep charred wreck meshes visible for the full duration, but extinguish fire/smoke early to save mobile GPU fill-rate
      const elapsed = grp ? grp.maxLife - grp.life : 0;
      const vfxScale = this.isMobile ? 0.45 : 1;
      if (st.burning && shouldEmitWreckFire(elapsed) && Math.random() < dt * (st.kind === 'chassis' ? 24 : 10) * vfxScale) {
        const flameSize = st.kind === 'chassis' ? 0.52 : 0.34;
        this.spawnFlame(
          st.x + (Math.random() - 0.5) * (st.kind === 'chassis' ? 1.3 : 0.36),
          st.y + (st.kind === 'chassis' ? 0.26 : 0.14),
          st.z + (Math.random() - 0.5) * (st.kind === 'chassis' ? 1.8 : 0.36),
          st.vx * 0.32 + Math.sin(this.vfxTime * 2.2) * 0.4 + (Math.random() - 0.5) * 0.7,
          2.0 + Math.random() * 1.6,
          st.vz * 0.32 + Math.cos(this.vfxTime * 1.8) * 0.4 + (Math.random() - 0.5) * 0.7,
          flameSize,
          flameSize * 1.7,
          0.24 + Math.random() * 0.2,
          0.62 + Math.random() * 0.3
        );
      }
      if (st.smoking && shouldEmitWreckSmoke(elapsed) && Math.random() < dt * (st.kind === 'chassis' ? 11 : 5) * vfxScale) {
        this.spawnSmoke(
          st.x + (Math.random() - 0.5) * 0.45,
          st.y + (st.kind === 'chassis' ? 0.36 : 0.2),
          st.z + (Math.random() - 0.5) * 0.45,
          st.vx * 0.12 + (Math.random() - 0.5) * 0.6,
          1.9 + Math.random() * 1.1,
          st.vz * 0.12 + (Math.random() - 0.5) * 0.6,
          st.kind === 'chassis' ? 0.7 : 0.38,
          st.kind === 'chassis' ? 2.2 : 1.25,
          1.25 + Math.random() * 0.7,
          0.11 + Math.random() * 0.08
        );
      }
    }

    for (const id of expiredWrecks) {
      const grp = this.wreckGroups.get(id);
      if (grp) {
        for (const m of grp.mats) m.dispose();
        this.wreckGroups.delete(id);
      }
    }
  }

  private clearDebris(): void {
    for (const d of this.debris) {
      this.disposeDebrisObject(d.obj);
    }
    this.debris = [];
    this.wreckGroups.forEach((grp) => {
      for (const m of grp.mats) m.dispose();
    });
    this.wreckGroups.clear();
  }

  private spawnShellCasing(weapon: FirearmId): void {
    const slot = this.shellCasings[this.casingCursor];
    this.casingCursor = (this.casingCursor + 1) % MAX_CASINGS;

    const rightX = Math.cos(this.player.yaw);
    const rightZ = -Math.sin(this.player.yaw);
    const fwdX = -Math.sin(this.player.yaw);
    const fwdZ = -Math.cos(this.player.yaw);

    const aimScale = this.lastIsAiming ? 0.45 : 1.0;
    slot.active = true;
    slot.life = SHELL_CASING_LIFETIME;
    slot.isShotgunHull = weapon === 'shotgun';

    slot.x = this.camera.position.x + rightX * (0.14 * aimScale) + fwdX * 0.32;
    slot.y = this.camera.position.y - 0.14;
    slot.z = this.camera.position.z + rightZ * (0.14 * aimScale) + fwdZ * 0.32;

    const ejectSpeed = weapon === 'shotgun' ? 2.4 : 2.9 + Math.random() * 1.1;
    slot.vx = this.player.vx * 0.45 + rightX * ejectSpeed - fwdX * (0.35 + Math.random() * 0.55);
    slot.vy = 1.9 + Math.random() * 1.1;
    slot.vz = this.player.vz * 0.45 + rightZ * ejectSpeed - fwdZ * (0.35 + Math.random() * 0.55);

    this.casingMesh.visible = true;
    this.hadActiveCasings = true;
    slot.rx = Math.random() * Math.PI;
    slot.ry = this.player.yaw + Math.random() * Math.PI;
    slot.rz = Math.PI * 0.45;
    slot.sx = (Math.random() - 0.5) * 26;
    slot.sy = (Math.random() - 0.5) * 20;
    slot.sz = (Math.random() - 0.5) * 26;
  }

  private updateShellCasings(dt: number): void {
    if (!this.hadActiveCasings) return;
    const bounces = stepShellCasingPhysics(this.shellCasings, dt, this.staticBoxes);
    for (let b = 0; b < Math.min(3, bounces.length); b++) {
      this.sound.playShellCasingBounce(bounces[b].isShotgunHull, bounces[b].intensity);
    }

    let anyActive = false;
    for (let i = 0; i < MAX_CASINGS; i++) {
      const c = this.shellCasings[i];
      if (!c.active) {
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.casingMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anyActive = true;
      _dummy.position.set(c.x, c.y, c.z);
      _dummy.rotation.set(c.rx, c.ry, c.rz);
      if (c.isShotgunHull) {
        _dummy.scale.set(0.022, 0.056, 0.022);
        _color.setHex(0xc9251e);
      } else {
        _dummy.scale.set(0.011, 0.028, 0.011);
        _color.setHex(0xe5b842);
      }
      _dummy.updateMatrix();
      this.casingMesh.setMatrixAt(i, _dummy.matrix);
      this.casingMesh.setColorAt(i, _color);
    }
    this.casingMesh.instanceMatrix.needsUpdate = true;
    if (anyActive && this.casingMesh.instanceColor) {
      this.casingMesh.instanceColor.needsUpdate = true;
    }
    if (!anyActive) {
      this.casingMesh.visible = false;
      this.hadActiveCasings = false;
    }
  }

  private clearShellCasings(): void {
    for (let i = 0; i < MAX_CASINGS; i++) {
      this.shellCasings[i].active = false;
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.casingMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.casingMesh.instanceMatrix.needsUpdate = true;
    this.casingMesh.visible = false;
    this.hadActiveCasings = false;
  }

  /** La UI táctil se engancha aquí para soltar también el joystick y los botones (V18.1: al subir/bajar del vehículo). */
  public onTouchReset: (() => void) | null = null;

  public resetTouchInput(): void {
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchHeld.clear();
    this.touchJustPressed.clear();
    this.onTouchReset?.();
  }

  private isCarSubmergedOrFlooded(car: CarState): boolean {
    if (car.flooded) return true;
    if (!isPointInWater(car.x, car.z, 0.35)) return false;
    return RIVER_BOUNDS.surfaceY - car.y >= CAR_FLOOD_DEPTH - 0.16;
  }

  private ejectPlayerFromFloodedCar(car: CarState, surfY: number): void {
    this.resetTouchInput(); // suelta gas, dirección y freno que quedaron marcados
    const sideX = -Math.cos(car.yaw) * 2.25;
    const sideZ = Math.sin(car.yaw) * 2.25;
    let ex = car.x + sideX;
    let ez = car.z + sideZ;
    ex = Math.max(RIVER_BOUNDS.minX + 0.9, Math.min(RIVER_BOUNDS.maxX - 0.9, ex));
    ez = Math.max(RIVER_BOUNDS.minZ + 0.9, Math.min(RIVER_BOUNDS.maxZ - 0.9, ez));
    const bedY = getRiverBedY(ex, ez);

    this.player.inCar = false;
    this.carEntryTimer = 0;
    this.player.x = ex;
    this.player.z = ez;
    this.player.y = Math.max(bedY + 0.25, surfY - 0.92);
    this.player.vx = sideX * 0.6;
    this.player.vy = 1.4;
    this.player.vz = sideZ * 0.6;
    this.player.yaw = car.yaw;
    this.player.pitch = -0.06;
    this.player.grounded = false;
    this.playerInWater = true;
    this.playerSwimming = true;
    this.fpRig.root.visible = true;
    this.trauma = Math.min(1, this.trauma + 0.26);
    this.sound.playCarDoor(false);
    this.sound.playImpact('soft');
    this.sound.updateCarEngine(false, 0);
    this.sound.updateCarDrift(false, 0);
    this.harbor.spawnSplash(car.x, car.z, 1.9, 22);
    this.harbor.spawnSplash(ex, ez, 1.35, 14);
    this.emitHud();
  }

  private findNearestEnterableCarIndex(): number {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.worldCars.length; i++) {
      const slot = this.worldCars[i];
      if (slot.damage.destroyed || slot.damage.burning) continue;
      if (this.isCarSubmergedOrFlooded(slot.state)) continue;
      if (!isPlayerAtDriverDoor(this.player, slot.state)) continue;
      const d = Math.hypot(this.player.x - slot.state.x, this.player.z - slot.state.z);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private tryToggleCar(): void {
    this.resetTouchInput();
    if (this.player.inCar) {
      const car = this.activeCar;
      const sideX = -Math.cos(car.yaw) * 1.9;
      const sideZ = Math.sin(car.yaw) * 1.9;
      this.player.inCar = false;
      this.carEntryTimer = 0;
      this.player.x = car.x + sideX;
      this.player.y = car.y;
      this.player.z = car.z + sideZ;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.vz = 0;
      this.player.yaw = car.yaw;
      this.player.pitch = -0.04;
      car.suspensionOffset = -0.05;
      car.rollTilt = -0.035;
      this.fpRig.root.visible = true;
      this.sound.playCarDoor(false);
      this.sound.updateCarEngine(false, 0);
      this.sound.updateCarDrift(false, 0);
      this.emitHud();
      return;
    }

    const nearestIdx = this.findNearestEnterableCarIndex();
    if (nearestIdx >= 0) {
      this.activeCarIndex = nearestIdx;
      const car = this.activeCar;
      this.carEntryStartPos.copy(this.camera.position);
      this.carEntryStartLook.set(
        this.camera.position.x - Math.sin(this.player.yaw) * 3.5,
        this.camera.position.y + Math.sin(this.player.pitch) * 3.5,
        this.camera.position.z - Math.cos(this.player.yaw) * 3.5
      );
      this.carEntryDuration = 0.42;
      this.carEntryTimer = this.carEntryDuration;
      // Suspension dip & driver-side lean when stepping into cabin
      car.suspensionOffset = -0.11;
      car.rollTilt = -0.075;

      this.player.inCar = true;
      this.player.isClimbing = false;
      this.player.onLadder = false;
      this.player.ladderId = null;
      this.player.ladderSpeed = 0;
      this.player.ladderMantling = false;
      this.player.ladderMantleTimer = 0;
      this.player.ladderMountingDown = false;
      this.player.ladderMountDownTimer = 0;
      this.aimToggled = false;
      this.wheelOpen = false;
      this.carLookYawOffset = 0;
      this.fpRig.root.visible = false;
      this.sound.playCarDoor(true);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.emitHud();
    }
  }

  private collectHelicopterInput(): HelicopterInput {
    let pitch = this.touchMoveY;
    let yaw = this.touchMoveX;
    let strafe = 0;
    let collective = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pitch += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pitch -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) yaw -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) yaw += 1;
    if (this.keys.has('KeyQ') || this.touchHeld.has('heliLeft')) strafe -= 1;
    if (this.keys.has('KeyZ') || this.touchHeld.has('heliRight')) strafe += 1;
    if (this.keys.has('Space') || this.touchHeld.has('heliUp')) collective += 1;
    if (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('ControlLeft') ||
      this.keys.has('KeyC') ||
      this.touchHeld.has('heliDown')
    ) {
      collective -= 1;
    }

    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      yaw: Math.max(-1, Math.min(1, yaw)),
      strafe: Math.max(-1, Math.min(1, strafe)),
      collective: Math.max(-1, Math.min(1, collective)),
    };
  }

  private tryToggleHelicopter(): void {
    this.resetTouchInput();
    if (this.inHeli) {
      const h = this.heliState;
      if (h.agl > 3.2 || h.damageState === 'burning') {
        this.ejectPlayerFromHeli(false);
        this.sound.playCarDoor(false);
        return;
      }
      this.inHeli = false;
      this.heliEntryTimer = 0;
      this.heliState.engineOn = false;
      // Place player safely beside the left skid at ground/deck elevation
      const exitX = h.x - Math.cos(h.yaw) * 2.4;
      const exitZ = h.z + Math.sin(h.yaw) * 2.4;
      this.player.x = exitX;
      this.player.y = h.y + 0.05;
      this.player.z = exitZ;
      this.player.vx = h.vx * 0.25;
      this.player.vy = 0;
      this.player.vz = h.vz * 0.25;
      this.player.yaw = h.yaw;
      this.player.pitch = -0.05;
      this.fpRig.root.visible = true;
      this.sound.playCarDoor(false);
      this.emitHud();
      return;
    }

    if (isPlayerNearHelicopter(this.player.x, this.player.y, this.player.z, this.heliState)) {
      this.heliEntryStartPos.copy(this.camera.position);
      this.heliEntryStartLook.set(
        this.camera.position.x - Math.sin(this.player.yaw) * 4,
        this.camera.position.y + Math.sin(this.player.pitch) * 4,
        this.camera.position.z - Math.cos(this.player.yaw) * 4
      );
      this.heliEntryTimer = this.heliEntryDuration;
      this.heliLookYawOffset = 0;
      this.heliLookPitchOffset = 0;
      this.player.inCar = false;
      this.player.isClimbing = false;
      this.player.onLadder = false;
      this.player.ladderId = null;
      this.player.ladderSpeed = 0;
      this.player.ladderMantling = false;
      this.player.ladderMantleTimer = 0;
      this.player.ladderMountingDown = false;
      this.player.ladderMountDownTimer = 0;
      this.aimToggled = false;
      this.wheelOpen = false;
      this.inHeli = true;
      this.heliState.engineOn = true;
      this.fpRig.root.visible = false;
      this.sound.playCarDoor(true);
      this.sound.updateCarEngine(false, 0);
      this.sound.updateCarDrift(false, 0);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.emitHud();
    }
  }

  private collectBoatInput(): BoatInput {
    let throttle = this.touchMoveY;
    let steer = this.touchMoveX;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchHeld.has('gas')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchHeld.has('reverse')) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchHeld.has('steerLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchHeld.has('steerRight')) steer += 1;

    return {
      throttle: Math.max(-1, Math.min(1, throttle)),
      steer: Math.max(-1, Math.min(1, steer)),
      brake: this.keys.has('Space') || this.touchHeld.has('brake'),
    };
  }

  private findNearestEnterableBoatIndex(): number {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.worldBoats.length; i++) {
      const b = this.worldBoats[i].boat;
      if (!isPlayerNearBoat(this.player.x, this.player.y, this.player.z, b)) continue;
      const d = Math.hypot(this.player.x - b.x, this.player.z - b.z);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private tryToggleBoat(): void {
    this.resetTouchInput();
    if (this.inBoat) {
      const b = this.activeBoat;
      this.inBoat = false;
      this.boatEntryTimer = 0;
      const exitX = b.x - Math.cos(b.yaw) * 2.05;
      const exitZ = b.z + Math.sin(b.yaw) * 2.05;
      const onPier = exitX >= 63.8 && exitX <= 82.6 && exitZ >= 8.8 && exitZ <= 40.2;
      let exitY = b.y + 0.15;
      if (onPier) {
        exitY = 1.48;
      } else if (isPointInWater(exitX, exitZ, 1)) {
        const ws = sampleWaterSurface(exitX, exitZ, this.vfxTime, this.boatWaterScratch, this.harbor.ripples);
        exitY = Math.max(ws.y - 0.82, b.y - 0.15);
      }
      this.player.x = exitX;
      this.player.y = exitY;
      this.player.z = exitZ;
      this.player.vx = b.vx * 0.25;
      this.player.vy = 0;
      this.player.vz = b.vz * 0.25;
      this.player.yaw = b.yaw;
      this.player.pitch = -0.04;
      this.fpRig.root.visible = true;
      this.sound.playCarDoor(false);
      this.sound.updateCarEngine(false, 0);
      this.sound.updateCarDrift(false, 0);
      this.emitHud();
      return;
    }

    const nearestIdx = this.findNearestEnterableBoatIndex();
    if (nearestIdx >= 0) {
      this.activeBoatIndex = nearestIdx;
      const b = this.activeBoat;
      releaseBoatMooring(b);
      this.boatEntryStartPos.copy(this.camera.position);
      this.boatEntryStartLook.set(
        this.camera.position.x - Math.sin(this.player.yaw) * 3.5,
        this.camera.position.y + Math.sin(this.player.pitch) * 3.5,
        this.camera.position.z - Math.cos(this.player.yaw) * 3.5
      );
      this.boatEntryTimer = this.boatEntryDuration;
      this.boatLookYawOffset = 0;
      this.boatLookPitchOffset = 0;
      this.player.inCar = false;
      this.inHeli = false;
      this.player.isClimbing = false;
      this.player.onLadder = false;
      this.player.ladderId = null;
      this.player.ladderSpeed = 0;
      this.player.ladderMantling = false;
      this.player.ladderMantleTimer = 0;
      this.player.ladderMountingDown = false;
      this.player.ladderMountDownTimer = 0;
      this.playerSwimming = false;
      this.aimToggled = false;
      this.wheelOpen = false;
      this.inBoat = true;
      b.angVelZ -= 0.42;
      this.fpRig.root.visible = false;
      this.sound.playCarDoor(true);
      this.sound.updateCarDrift(false, 0);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.emitHud();
    }
  }

  private ejectPlayerFromBoat(b: BoatState): void {
    this.resetTouchInput();
    this.inBoat = false;
    this.boatEntryTimer = 0;
    const exitX = b.x - Math.cos(b.yaw) * 2.2;
    const exitZ = b.z + Math.sin(b.yaw) * 2.2;
    this.player.x = exitX;
    this.player.y = Math.max(b.y + 0.35, RIVER_BOUNDS.surfaceY - 0.5);
    this.player.z = exitZ;
    this.player.vx = b.vx * 0.4 - Math.cos(b.yaw) * 2.6;
    this.player.vy = 2.6;
    this.player.vz = b.vz * 0.4 + Math.sin(b.yaw) * 2.6;
    this.player.yaw = b.yaw;
    this.player.grounded = false;
    this.fpRig.root.visible = true;
    this.sound.updateCarEngine(false, 0);
    this.emitHud();
  }

  private resolvePlayerVsBoats(): void {
    const boats: BoatState[] = this.worldBoats.map((s) => s.boat);
    if (this.policeBoatUnit && !this.policeBoatUnit.boat.sunk) {
      boats.push(this.policeBoatUnit.boat);
    }
    const playerRadius = 0.42;
    const maxW = BOAT_HALF_W + playerRadius;
    const maxL = BOAT_HALF_L + playerRadius;

    for (const b of boats) {
      if (b.sunk) continue;
      if (this.player.y > b.y + 1.85 || this.player.y + 1.75 < b.y - 0.45) continue;
      const dx = this.player.x - b.x;
      const dz = this.player.z - b.z;
      const cosY = Math.cos(b.yaw);
      const sinY = Math.sin(b.yaw);
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      if (Math.abs(lx) >= maxW || Math.abs(lz) >= maxL) continue;

      // Allow climbing/standing onto cockpit deck if stepping onto gunwale height
      if (this.player.y >= b.y + 0.44 && Math.abs(lx) < BOAT_HALF_W && Math.abs(lz) < BOAT_HALF_L - 0.25) {
        this.player.y = b.y + 0.56;
        if (this.player.vy < 0) this.player.vy = 0;
        this.player.grounded = true;
        continue;
      }

      const penX = maxW - Math.abs(lx);
      const penZ = maxL - Math.abs(lz);
      let pushLx = 0;
      let pushLz = 0;
      if (penX < penZ) {
        pushLx = (lx >= 0 ? 1 : -1) * penX;
      } else {
        pushLz = (lz >= 0 ? 1 : -1) * penZ;
      }
      const wx = pushLx * cosY + pushLz * sinY;
      const wz = -pushLx * sinY + pushLz * cosY;
      this.player.x += wx;
      this.player.z += wz;
      b.angVelZ -= (pushLx >= 0 ? 0.08 : -0.08);
    }
  }

  private resolveCarVsBoats(car: CarState): void {
    const boats: BoatState[] = this.worldBoats.map((s) => s.boat);
    if (this.policeBoatUnit && !this.policeBoatUnit.boat.sunk) {
      boats.push(this.policeBoatUnit.boat);
    }
    const carH = (car.bodyHalfH ?? 0.72) * 2;
    for (const b of boats) {
      if (b.sunk) continue;
      if (car.y + carH < b.y - 0.5 || car.y > b.y + 1.9) continue;
      const dx = car.x - b.x;
      const dz = car.z - b.z;
      if (dx * dx + dz * dz > 36) continue;
      const cosY = Math.cos(b.yaw);
      const sinY = Math.sin(b.yaw);
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      const radW = BOAT_HALF_W + (car.bodyHalfW ?? 0.95);
      const radL = BOAT_HALF_L + (car.bodyHalfL ?? 2.05) * 0.75;
      if (Math.abs(lx) >= radW || Math.abs(lz) >= radL) continue;

      const penX = radW - Math.abs(lx);
      const penZ = radL - Math.abs(lz);
      const pLx = penX < penZ ? (lx >= 0 ? 1 : -1) * penX : 0;
      const pLz = penX < penZ ? 0 : (lz >= 0 ? 1 : -1) * penZ;
      const wx = pLx * cosY + pLz * sinY;
      const wz = -pLx * sinY + pLz * cosY;

      releaseBoatMooring(b);
      car.x += wx * 0.45;
      car.z += wz * 0.45;
      b.x -= wx * 0.55;
      b.z -= wz * 0.55;

      const pLen = Math.hypot(wx, wz) || 1;
      const nx = wx / pLen;
      const nz = wz / pLen;
      const relVn = (car.vx - b.vx) * nx + (car.vz - b.vz) * nz;
      if (relVn < 0) {
        const j = -relVn * 0.75;
        car.vx += nx * j * 0.45;
        car.vz += nz * j * 0.45;
        b.vx -= nx * j * 0.55;
        b.vz -= nz * j * 0.55;
        car.speed = car.vx * (-Math.sin(car.yaw)) + car.vz * (-Math.cos(car.yaw));
        if (j > 2.2) {
          this.sound.playImpact('metal');
          this.harbor.spawnSplash(b.x, b.z, Math.min(1.8, j * 0.2), 10);
          applyBoatDamage(b, j * 2.2);
        }
      }
    }
  }

  private syncAllCarMeshes(): void {
    for (const slot of this.worldCars) {
      this.applyCarPose(slot.model, slot.state, slot.damage.flat);
    }
  }

  private syncCarModelMetrics(model: PS2CarModel, car: CarState): void {
    if (model.wheelHalfW) car.wheelHalfW = model.wheelHalfW;
    if (model.wheelHalfL) car.wheelHalfL = model.wheelHalfL;
    if (model.wheelRadius) car.wheelRadius = model.wheelRadius;
    if (model.wheelTireHalfW) car.wheelTireHalfW = model.wheelTireHalfW;
    if (model.wheelLocals && model.wheelLocals.length >= 4) {
      car.wheelLocals = model.wheelLocals.map(([x, z]) => [x, z]);
    }
    if (model.wheelYs) car.wheelYs = [...model.wheelYs];
    if (model.bodyHalfW) car.bodyHalfW = model.bodyHalfW;
    if (model.bodyHalfL) car.bodyHalfL = model.bodyHalfL;
    if (model.bodyHalfH) car.bodyHalfH = model.bodyHalfH;
  }

  private applyCarPose(model: PS2CarModel, car: CarState, flat?: boolean[]): void {
    model.root.position.set(car.x, car.y, car.z);
    model.root.rotation.y = car.yaw;

    // Realistic corner sag/lean toward any punctured tire(s), plus subtle driving rim-thump wobble
    const sag = computeFlatTireSag(flat ?? car.flatMask);
    const hasFlat = sag.dropY < -0.001;
    const speedMag = Math.abs(car.speed);
    const wobble = hasFlat && speedMag > 1.2 && car.grounded
      ? Math.sin(car.tireOscPhase ?? 0) * Math.min(0.022, speedMag * 0.0016)
      : 0;

    // 1. Physical ground/ramp/rollover orientation goes on chassisPivot (which carries all 4 wheels!).
    // Visual suspension body roll & pitch NEVER rotate chassisPivot, so all 4 wheels stay firmly planted on the road.
    const rawPitch = car.pitchAngle ?? car.airPitch ?? 0;
    const rawRoll = car.rollAngle ?? car.rollTilt ?? 0;
    const steepness = Math.max(Math.abs(rawPitch), Math.abs(rawRoll));
    const uprightBlend = car.onRoof ? 0 : Math.max(0, Math.min(1, 1 - (steepness - 0.18) / 0.34));
    const surfaceY = car.groundY ?? 0;
    const heightAboveSurface = Math.max(0, car.y - surfaceY);
    const gPitch = car.grounded ? (car.groundPitch ?? 0) : 0;
    const gRoll = car.grounded ? (car.groundRoll ?? 0) : 0;

    const bodyHalfH = car.bodyHalfH ?? model.bodyHalfH ?? 0.72;
    const bodyHalfW = (car.bodyHalfW ?? model.bodyHalfW ?? 1.02) * 0.92;
    const bodyHalfL = (car.bodyHalfL ?? model.bodyHalfL ?? 2.2) * 0.88;
    const rollCenterY = model.bodyRollCenterY ?? Math.max(0.32, Math.min(0.54, bodyHalfH * 0.62));

    // Measure chassis bottom clearance relative to ground/ramp plane from PHYSICAL rotation ONLY
    const { bottomOffset: rawBottomOffset } = computeCarBottomOffset(
      rawPitch - gPitch,
      rawRoll - gRoll,
      car.roofCrush ?? 0,
      bodyHalfH,
      bodyHalfW,
      bodyHalfL
    );
    const bottomOffset = car.grounded
      ? rawBottomOffset
      : Math.max(0, rawBottomOffset - heightAboveSurface);

    _carPivotCenter.set(0, bodyHalfH, 0);
    _carRotEuler.set(rawPitch, 0, rawRoll);
    _carRotQuat.setFromEuler(_carRotEuler);
    _carPivotRot.copy(_carPivotCenter).applyQuaternion(_carRotQuat);

    model.chassisPivot.rotation.order = 'XYZ';
    model.chassisPivot.rotation.set(rawPitch, 0, rawRoll);
    model.chassisPivot.position.set(
      _carPivotCenter.x - _carPivotRot.x,
      _carPivotCenter.y - _carPivotRot.y + bottomOffset,
      _carPivotCenter.z - _carPivotRot.z
    );

    // 2. Sprung body suspension (body roll, accel squat, brake dive, bump compression, flat-tire lean)
    // Applied ONLY to model.bodyGroup around the low roll center so wheels NEVER lift off the asphalt when turning!
    const bodyPitch = (car.pitchTilt + sag.pitchSag) * uprightBlend;
    const bodyRoll = (car.rollTilt + sag.rollSag + wobble) * uprightBlend;
    const bodyBounce = car.grounded && !car.onRoof
      ? Math.max(-0.18, Math.min(0.08, car.suspensionOffset))
      : 0;
    const sagOffset = sag.dropY * uprightBlend;

    _bodyPivotCenter.set(0, rollCenterY, 0);
    _bodyRotEuler.set(bodyPitch, 0, bodyRoll);
    _bodyRotQuat.setFromEuler(_bodyRotEuler);
    _bodyPivotRot.copy(_bodyPivotCenter).applyQuaternion(_bodyRotQuat);

    model.bodyGroup.rotation.order = 'XYZ';
    model.bodyGroup.rotation.set(bodyPitch, 0, bodyRoll);
    model.bodyGroup.position.set(
      _bodyPivotCenter.x - _bodyPivotRot.x,
      _bodyPivotCenter.y - _bodyPivotRot.y + bodyBounce + sagOffset,
      _bodyPivotCenter.z - _bodyPivotRot.z
    );

    model.shadowPlane.position.y = Math.max(-heightAboveSurface + 0.025, -4.5);
    _carRotEuler.set(gPitch, 0, gRoll);
    model.shadowPlane.quaternion.setFromEuler(_carRotEuler).multiply(_shadowFlatQuat);
    const shadowMat = model.shadowPlane.material as THREE.MeshBasicMaterial;
    shadowMat.opacity = Math.max(0.16, 0.65 - heightAboveSurface * 0.14);

    // 3. Independent 4-wheel suspension travel (purely road-following / slope / drop-off droop + flat tire drop)
    const wOff = car.wheelOffsets;
    const flatDrops = model.tireFlatDrop;
    const liveWheelY: [number, number, number, number] = [0.36, 0.36, 0.36, 0.36];
    if (model.tireBase.length >= 4) {
      for (let wi = 0; wi < 4; wi++) {
        const clampedLocal = Math.max(-0.24, Math.min(0.22, wOff?.[wi] ?? 0));
        liveWheelY[wi] = model.tireBase[wi].y + clampedLocal + (flatDrops?.[wi] ?? 0);
      }
      model.wheelFLPivot.position.y = liveWheelY[0];
      model.wheelFRPivot.position.y = liveWheelY[1];
      if (model.wheelSpinMeshes[2]) model.wheelSpinMeshes[2].position.y = liveWheelY[2];
      if (model.wheelSpinMeshes[3]) model.wheelSpinMeshes[3].position.y = liveWheelY[3];
    }

    // 4. Articulate real telescopic coilover shock absorbers from each wheel hub to its MOVING upper mount on bodyGroup
    if (model.wheelStruts && model.wheelStruts.length === 4) {
      for (let wi = 0; wi < 4; wi++) {
        const st = model.wheelStruts[wi];
        const hy = liveWheelY[wi];
        _strutAnchorLocal.set(st.anchorX, st.anchorY, st.anchorZ)
          .applyQuaternion(_bodyRotQuat)
          .add(model.bodyGroup.position);
        const dx = _strutAnchorLocal.x - st.hubX;
        const dy = _strutAnchorLocal.y - hy;
        const dz = _strutAnchorLocal.z - st.hubZ;
        const len = Math.max(0.12, Math.hypot(dx, dy, dz));
        _strutDir.set(dx / len, dy / len, dz / len);
        st.group.position.set(st.hubX, hy, st.hubZ);
        st.group.quaternion.setFromUnitVectors(_upAxisY, _strutDir);

        // Chrome lower piston slides into the outer upper damper sleeve as the body compresses!
        const pistonLen = len * 0.62;
        const damperLen = Math.max(0.11, len * 0.56);
        st.piston.position.set(0, pistonLen * 0.5, 0);
        st.piston.scale.set(1, pistonLen, 1);
        st.damper.position.set(0, len - damperLen * 0.5, 0);
        st.damper.scale.set(1, damperLen, 1);
        const coilLen = Math.max(0.1, len * 0.64);
        st.coil.position.set(0, len * 0.52, 0);
        st.coil.scale.set(1, coilLen / 0.72, 1);
      }
    }
    if (model.axleBeams) {
      for (const ab of model.axleBeams) {
        const ly = liveWheelY[ab.leftIdx];
        const ry = liveWheelY[ab.rightIdx];
        const dx = ab.rightX - ab.leftX;
        const dy = ry - ly;
        const len = Math.max(0.2, Math.hypot(dx, dy));
        ab.mesh.position.set((ab.leftX + ab.rightX) * 0.5, (ly + ry) * 0.5, ab.z);
        ab.mesh.scale.set(len, 1, 1);
        ab.mesh.rotation.set(0, 0, Math.atan2(dy, dx));
      }
    }

    model.wheelFLPivot.rotation.y = car.steerAngle;
    model.wheelFRPivot.rotation.y = car.steerAngle;
    for (const w of model.wheelSpinMeshes) {
      w.rotation.x = -car.wheelSpin;
    }
    for (const tl of model.brakeLights) {
      const m = tl.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = car.braking ? 2.4 : 0.45;
    }
  }

  private updateParticles(dt: number): void {
    if (!this.hadActiveParticles) return;
    let dirty = false;
    let anyAlive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anyAlive = true;
      p.vy -= 18 * p.gravityScale * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.04) {
        p.y = 0.04;
        p.vy = Math.abs(p.vy) * 0.35;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      const t = p.life / p.maxLife;
      const scale = p.size * (p.gravityScale < 0 ? 0.4 + (1 - t) * 1.3 : t);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.setScalar(Math.max(0.01, scale));
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(p.r, p.g, p.b);
      this.particleMesh.setColorAt(i, _color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
    if (!anyAlive) {
      this.particleMesh.visible = false;
      this.hadActiveParticles = false;
    }
  }

  private updateFireAndSmoke(dt: number): void {
    const camQ = this.camera.quaternion;

    // 1. Live additive flames
    if (this.hadActiveFire) {
      let dirty = false;
      let anyAlive = false;
      for (let i = 0; i < MAX_FIRE; i++) {
        const f = this.flames[i];
        if (!f.active) continue;
        dirty = true;
        f.life -= dt;
        if (f.life <= 0) {
          f.active = false;
          _dummy.position.set(0, -50, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          this.fireMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        anyAlive = true;
        f.vy += 4.2 * dt; // buoyancy lift
        f.vx *= Math.exp(-1.4 * dt);
        f.vz *= Math.exp(-1.4 * dt);
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.z += f.vz * dt;
        f.rot += f.rotSpeed * dt;

        const lifeT = 1 - f.life / f.maxLife;
        const grow = f.sizeStart + (f.sizeEnd - f.sizeStart) * Math.pow(lifeT, 0.65);
        // Taper tongues cleanly to zero at end of life so fire licks vanish smoothly
        const taper = lifeT < 0.18 ? 0.65 + (lifeT / 0.18) * 0.35 : Math.max(0.1, 1 - Math.pow((lifeT - 0.18) / 0.82, 1.35));
        const size = grow * taper;
        _dummy.position.set(f.x, f.y, f.z);
        _dummy.quaternion.copy(camQ);
        // Slight organic sway around upright axis so tongues always lick upward
        _dummy.rotateZ(Math.sin(this.vfxTime * 11 + f.rot) * 0.28);
        _dummy.scale.set(
          size * (0.76 + 0.14 * Math.sin(this.vfxTime * 22 + i)),
          size * (1.28 + lifeT * 0.22),
          1
        );
        _dummy.updateMatrix();
        this.fireMesh.setMatrixAt(i, _dummy.matrix);

        // Bright luminous daylight fire colors (no muddy brown fade)
        const heat = Math.max(0, f.hot * (1 - lifeT * 0.82));
        _fireColor.setRGB(
          1.0,
          Math.min(1, 0.46 + heat * 0.52),
          Math.min(1, 0.08 + heat * heat * 0.64)
        );
        this.fireMesh.setColorAt(i, _fireColor);
      }
      if (dirty) {
        this.fireMesh.instanceMatrix.needsUpdate = true;
        if (this.fireMesh.instanceColor) this.fireMesh.instanceColor.needsUpdate = true;
      }
      if (!anyAlive) {
        this.fireMesh.visible = false;
        this.hadActiveFire = false;
      }
    }

    // 2. Billowing soot & gray smoke puffs
    if (this.hadActiveSmoke) {
      let dirty = false;
      let anyAlive = false;
      for (let i = 0; i < MAX_SMOKE; i++) {
        const s = this.smokePuffs[i];
        if (!s.active) continue;
        dirty = true;
        s.life -= dt;
        if (s.life <= 0) {
          s.active = false;
          _dummy.position.set(0, -50, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          this.smokeMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        anyAlive = true;
        s.vy += 0.9 * dt;
        s.vx *= Math.exp(-1.1 * dt);
        s.vz *= Math.exp(-1.1 * dt);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.rot += s.rotSpeed * dt;

        const lifeT = 1 - s.life / s.maxLife;
        const size = (s.sizeStart + (s.sizeEnd - s.sizeStart) * Math.pow(lifeT, 0.75)) * (lifeT > 0.72 ? Math.max(0.05, 1 - (lifeT - 0.72) / 0.28) : 1);
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.quaternion.copy(camQ);
        _dummy.rotateZ(s.rot);
        _dummy.scale.set(size, size, 1);
        _dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, _dummy.matrix);
        const shade = s.shade * (1 + lifeT * 0.35);
        _fireColor.setRGB(shade, shade * 0.98, shade * 1.02);
        this.smokeMesh.setColorAt(i, _fireColor);
      }
      if (dirty) {
        this.smokeMesh.instanceMatrix.needsUpdate = true;
        if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
      }
      if (!anyAlive) {
        this.smokeMesh.visible = false;
        this.hadActiveSmoke = false;
      }
    }

    // 3. Expanding shockwave ring on detonation
    if (this.shockwaveTimer > 0) {
      this.shockwaveTimer = Math.max(0, this.shockwaveTimer - dt);
      const u = 1 - this.shockwaveTimer / this.shockwaveDuration;
      const scale = 1.4 + u * 16.5;
      this.shockwaveMesh.scale.setScalar(scale);
      const mat = this.shockwaveMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - u) * (1 - u) * 0.95);
      if (this.shockwaveTimer <= 0) {
        this.shockwaveMesh.visible = false;
      }
    }
  }

  private updateFireLights(): void {
    // Gather top 3 active burning cars / burning chassis debris closest to camera
    const cands: Array<{ x: number; y: number; z: number; heat: number; distSq: number }> = [];
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;

    for (const slot of this.worldCars) {
      if (!slot.damage.destroyed && slot.damage.burning) {
        const c = slot.state;
        const heat = 1 - Math.max(0, slot.damage.fuse) / BURN_FUSE;
        const dSq = (c.x - camX) ** 2 + (c.z - camZ) ** 2;
        cands.push({ x: c.x, y: c.y + 1.35, z: c.z, heat: 0.7 + heat * 0.85, distSq: dSq });
      }
    }
    for (const unit of this.policeCarUnits) {
      if (unit.damage.burning) {
        const c = unit.car;
        const heat = 1 - Math.max(0, unit.damage.fuse) / BURN_FUSE;
        const dSq = (c.x - camX) ** 2 + (c.z - camZ) ** 2;
        cands.push({ x: c.x, y: c.y + 1.35, z: c.z, heat: 0.7 + heat * 0.85, distSq: dSq });
      }
    }
    for (const d of this.debris) {
      const st = d.state;
      if (st.burning && st.kind === 'chassis' && st.life > 4.2) {
        const dSq = (st.x - camX) ** 2 + (st.z - camZ) ** 2;
        cands.push({ x: st.x, y: st.y + 0.95, z: st.z, heat: Math.min(0.9, (st.life - 4) / 8), distSq: dSq });
      }
    }
    cands.sort((a, b) => a.distSq - b.distSq);

    for (let i = 0; i < this.fireLights.length; i++) {
      const light = this.fireLights[i];
      const src = cands[i];
      if (!src) {
        light.visible = false;
        light.intensity = 0;
        continue;
      }
      light.visible = true;
      const flicker =
        0.78 +
        0.22 * Math.sin(this.vfxTime * 27 + i * 3.1) +
        0.16 * Math.cos(this.vfxTime * 43 + i * 1.7);
      light.position.set(src.x, src.y, src.z);
      light.intensity = (6.5 + src.heat * 8.5) * flicker;
      light.color.setHex(flicker > 1.0 ? 0xffa83b : 0xff6214);
    }
  }

  /** Convierte la distancia recorrida en fase de marcha usando el largo de paso de caminar o correr. */
  /** Al empezar un deslizamiento: polvo, sonido. */
  private onSlideStart(): void {
    this.slideKick = 1;
    this.sound.playFootstep(true);
    this.spawnParticles(this.player.x, this.player.y + 0.08, this.player.z, 12, 2.6, 0xb8b0a6, 0.09, 0.45);
  }

  private advanceGait(): void {
    const dWalk = Math.max(0, this.player.walkDistance - this.lastGaitWalkDist);
    this.lastGaitWalkDist = this.player.walkDistance;
    const cycle = this.lastIsSprinting ? RUN_CYCLE_M : WALK_CYCLE_M;
    this.gaitDist += dWalk * (GAIT_UNITS_PER_CYCLE / cycle);
  }

  private updateCamera(dt: number): void {
    if (this.shopView >= 0 && this.phase === 'playing') {
      this.updateShopCamera(dt);
      return;
    }
    if (this.phase === 'title') {
      this.fpRagdollBody.root.visible = false;
      this.tourAngle += dt * 0.14;
      const r = 42;
      this.camera.position.set(
        2 + Math.sin(this.tourAngle) * r,
        14.5 + Math.sin(this.tourAngle * 0.6) * 2.5,
        -6 + Math.cos(this.tourAngle) * r
      );
      this.camera.lookAt(0, 2.2, -10);
      return;
    }

    const shake = this.trauma * this.trauma;
    const shakeX = (Math.random() * 2 - 1) * 0.045 * shake;
    const shakeY = (Math.random() * 2 - 1) * 0.045 * shake;

    if (this.inHeli) {
      this.fpRagdollBody.root.visible = false;
      const h = this.heliState;
      if (!this.draggingLook) {
        this.heliLookYawOffset *= Math.exp(-2.8 * dt);
        this.heliLookPitchOffset *= Math.exp(-2.2 * dt);
      }

      const camYaw = h.yaw + this.heliLookYawOffset;
      const speedPull = Math.min(3.4, h.horizSpeed * 0.1);
      const distBack = 11.4 + speedPull;
      const heightUp = 4.6 + Math.min(1.6, h.horizSpeed * 0.04) + this.heliLookPitchOffset * 5.0;
      const anchorX = h.x;
      const anchorY = h.y + 1.9;
      const anchorZ = h.z;

      let desiredX = anchorX + Math.sin(camYaw) * distBack;
      let desiredY = Math.max(h.groundY + 1.2, h.y + heightUp);
      let desiredZ = anchorZ + Math.cos(camYaw) * distBack;

      const rdx = desiredX - anchorX;
      const rdy = desiredY - anchorY;
      const rdz = desiredZ - anchorZ;
      const rayLen = Math.hypot(rdx, rdy, rdz);
      if (rayLen > 0.2) {
        const ndx = rdx / rayLen;
        const ndy = rdy / rayLen;
        const ndz = rdz / rayLen;
        let hitDist = rayLen;
        for (const box of this.staticBoxes) {
          if (box.isRamp || box.maxY < 2.2) continue;
          const res = raycastAABB(
            anchorX, anchorY, anchorZ, ndx, ndy, ndz,
            box.minX, box.minY, box.minZ, box.maxX, box.maxY, box.maxZ, hitDist
          );
          if (res && res.distance > 0.8 && res.distance < hitDist) {
            hitDist = res.distance - 0.5;
          }
        }
        if (hitDist < rayLen) {
          const safeDist = Math.max(4.5, hitDist);
          desiredX = anchorX + ndx * safeDist;
          desiredY = anchorY + ndy * safeDist;
          desiredZ = anchorZ + ndz * safeDist;
        }
      }

      _camTargetPos.set(desiredX, desiredY, desiredZ);
      const lookAheadX = h.x - Math.sin(h.yaw) * 4.5 + h.vx * 0.14;
      const lookAheadZ = h.z - Math.cos(h.yaw) * 4.5 + h.vz * 0.14;
      _camLookTarget.set(lookAheadX + shakeX, h.y + 1.75 + shakeY, lookAheadZ);

      if (this.heliEntryTimer > 0) {
        this.heliEntryTimer = Math.max(0, this.heliEntryTimer - dt);
        const u = 1 - this.heliEntryTimer / this.heliEntryDuration;
        const ease = u * u * (3 - 2 * u);
        this.camera.position.lerpVectors(this.heliEntryStartPos, _camTargetPos, ease);
        const curLook = this.heliEntryStartLook.clone().lerp(_camLookTarget, ease);
        this.camera.lookAt(curLook);
      } else {
        const damp = 1 - Math.exp(-6.5 * dt);
        this.camera.position.lerp(_camTargetPos, damp);
        this.camera.lookAt(_camLookTarget);
      }

      const targetFov = 70 + Math.min(12, h.horizSpeed * 0.34);
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.inBoat) {
      this.fpRagdollBody.root.visible = false;
      const b = this.activeBoat;
      const spd = Math.hypot(b.vx, b.vz);
      if (!this.draggingLook && spd > 1.8) {
        this.boatLookYawOffset *= Math.exp(-2.8 * dt);
        this.boatLookPitchOffset *= Math.exp(-2.4 * dt);
      }

      const camYaw = b.yaw + this.boatLookYawOffset;
      const airPull = b.airborne ? Math.min(1.2, b.airTime * 0.9) : 0;
      const distBack = 6.9 + Math.min(1.85, spd * 0.065) + airPull;
      const heightUp = 2.6 + Math.min(0.65, spd * 0.025) + this.boatLookPitchOffset * 3.8;
      const anchorX = b.x;
      const anchorY = b.y + 1.05;
      const anchorZ = b.z;

      let desiredX = anchorX + Math.sin(camYaw) * distBack;
      let desiredY = b.y + heightUp;
      let desiredZ = anchorZ + Math.cos(camYaw) * distBack;

      if (isPointInWater(desiredX, desiredZ, 2)) {
        const ws = sampleWaterSurface(desiredX, desiredZ, this.vfxTime, this.boatWaterScratch, this.harbor.ripples);
        if (desiredY < ws.y + 0.72) desiredY = ws.y + 0.72;
      }

      const rdx = desiredX - anchorX;
      const rdy = desiredY - anchorY;
      const rdz = desiredZ - anchorZ;
      const rayLen = Math.hypot(rdx, rdy, rdz);
      if (rayLen > 0.2) {
        const ndx = rdx / rayLen;
        const ndy = rdy / rayLen;
        const ndz = rdz / rayLen;
        let hitDist = rayLen;
        for (const box of this.staticBoxes) {
          if (box.isRamp || box.maxY < 2.2) continue;
          const res = raycastAABB(
            anchorX, anchorY, anchorZ, ndx, ndy, ndz,
            box.minX, box.minY, box.minZ, box.maxX, box.maxY, box.maxZ, hitDist
          );
          if (res && res.distance > 0.8 && res.distance < hitDist) {
            hitDist = res.distance - 0.45;
          }
        }
        if (hitDist < rayLen) {
          const safeDist = Math.max(3.6, hitDist);
          desiredX = anchorX + ndx * safeDist;
          desiredY = Math.max(b.y + 1.15, anchorY + ndy * safeDist);
          desiredZ = anchorZ + ndz * safeDist;
        }
      }

      _camTargetPos.set(desiredX, desiredY, desiredZ);
      const lookFwdX = b.x - Math.sin(b.yaw) * 4.5 + b.vx * 0.1;
      const lookFwdZ = b.z - Math.cos(b.yaw) * 4.5 + b.vz * 0.1;
      _camLookTarget.set(lookFwdX + shakeX, b.y + 0.92 + shakeY, lookFwdZ);

      if (this.boatEntryTimer > 0) {
        this.boatEntryTimer = Math.max(0, this.boatEntryTimer - dt);
        const u = 1 - this.boatEntryTimer / this.boatEntryDuration;
        const ease = u * u * (3 - 2 * u);
        this.camera.position.lerpVectors(this.boatEntryStartPos, _camTargetPos, ease);
        const curLook = this.boatEntryStartLook.clone().lerp(_camLookTarget, ease);
        this.camera.lookAt(curLook);
      } else {
        const damp = 1 - Math.exp(-8.2 * dt);
        this.camera.position.lerp(_camTargetPos, damp);
        this.camera.lookAt(_camLookTarget);
      }

      const targetFov = 72 + Math.min(12, spd * 0.42 + (b.airborne ? 3 : 0));
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5.5 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.player.inCar) {
      this.fpRagdollBody.root.visible = false;
      const car = this.activeCar;
      if (!this.draggingLook && Math.abs(car.speed) > 1.8) {
        this.carLookYawOffset *= Math.exp(-2.6 * dt);
      }

      const camYaw = car.yaw + this.carLookYawOffset;
      const airLift = car.grounded ? 0 : Math.min(1.1, car.airTime * 0.65);
      const distBack = 4.1 + Math.min(0.35, Math.abs(car.speed) * 0.012) + airLift * 0.25;
      const anchorX = car.x;
      const anchorY = car.y + 1.5;
      const anchorZ = car.z;

      let desiredX = anchorX + Math.sin(camYaw) * distBack;
      let desiredY = car.y + 2.85 + airLift * 0.55;
      let desiredZ = anchorZ + Math.cos(camYaw) * distBack;

      const rdx = desiredX - anchorX;
      const rdy = desiredY - anchorY;
      const rdz = desiredZ - anchorZ;
      const rayLen = Math.hypot(rdx, rdy, rdz);
      if (rayLen > 0.1) {
        const ndx = rdx / rayLen;
        const ndy = rdy / rayLen;
        const ndz = rdz / rayLen;
        let hitDist = rayLen;
        for (const box of this.staticBoxes) {
          if (box.isRamp || box.maxY < 1.8) continue;
          const res = raycastAABB(
            anchorX, anchorY, anchorZ, ndx, ndy, ndz,
            box.minX, box.minY, box.minZ, box.maxX, box.maxY, box.maxZ, hitDist
          );
          if (res && res.distance > 0.6 && res.distance < hitDist) {
            hitDist = res.distance - 0.35;
          }
        }
        if (hitDist < rayLen) {
          const safeDist = Math.max(1.8, hitDist);
          desiredX = anchorX + ndx * safeDist;
          desiredY = anchorY + ndy * safeDist;
          desiredZ = anchorZ + ndz * safeDist;
        }
      }

      _camTargetPos.set(desiredX, desiredY, desiredZ);
      const lookFwdX = car.x - Math.sin(car.yaw) * 3.5;
      const lookFwdZ = car.z - Math.cos(car.yaw) * 3.5;
      _camLookTarget.set(lookFwdX + shakeX, car.y + 1.22 + shakeY, lookFwdZ);

      if (this.carEntryTimer > 0) {
        this.carEntryTimer = Math.max(0, this.carEntryTimer - dt);
        const u = 1 - this.carEntryTimer / this.carEntryDuration;
        const ease = u * u * (3 - 2 * u);
        this.camera.position.lerpVectors(this.carEntryStartPos, _camTargetPos, ease);
        const curLook = this.carEntryStartLook.clone().lerp(_camLookTarget, ease);
        this.camera.lookAt(curLook);
      } else {
        const damp = 1 - Math.exp(-9.0 * dt);
        this.camera.position.lerp(_camTargetPos, damp);
        this.camera.lookAt(_camLookTarget);
      }

      const targetFov = 72 + Math.min(11, Math.abs(car.speed) * 0.42 + (car.grounded ? 0 : 3));
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    const spec = WEAPONS[this.weaponId];
    const isGun = spec.isFirearm;
    const isRagdoll = this.ragdoll.phase !== 'none';
    const targetFov =
      isRagdoll
        ? 78
        : isGun && this.lastIsAiming && !this.reloading
        ? spec.adsFov
        : this.player.slideActive
        ? 76
        : this.lastIsSprinting
        ? 73.5
        : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-11 * dt));
      this.camera.updateProjectionMatrix();
    }

    if (isRagdoll) {
      this.camera.position.set(
        this.ragdoll.eyeX + shakeX,
        this.ragdoll.eyeY + shakeY,
        this.ragdoll.eyeZ
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(
        this.ragdoll.camPitch,
        this.player.yaw + this.ragdoll.camYawOffset,
        this.ragdoll.camRoll
      );
      this.fpRagdollBody.root.visible = false;
      return;
    }

    this.fpRagdollBody.root.visible = false;

    // Balanceo suave de cabeza: un ciclo por paso y muy leve, sin temblor.
    const slideTarget = this.player.slideActive ? 1 : 0;
    this.slideBlend += (slideTarget - this.slideBlend) * (1 - Math.exp(-(slideTarget ? 14 : 9) * dt));
    this.slideKick *= Math.exp(-9 * dt);
    this.slideRecover *= Math.exp(-6 * dt);
    const bobAmp = isGun && this.lastIsAiming ? 0.006 : this.lastIsSprinting ? 0.016 : 0.009;
    const headBobY =
      this.player.grounded && !this.player.isClimbing && !this.player.slideActive
        ? Math.pow(Math.sin(this.gaitDist * GAIT_RAD_PER_M), 2) *
          bobAmp *
          Math.min(1, Math.hypot(this.player.vx, this.player.vz) / 2.4)
        : 0;

    const climbT = this.player.isClimbing
      ? Math.min(1, this.player.climbTimer / Math.max(0.01, this.player.climbDuration))
      : 0;
    const climbPitch = this.player.isClimbing ? -0.22 * Math.sin(climbT * Math.PI) : 0;
    const climbRoll =
      this.player.isClimbing && this.weaponId !== 'fists'
        ? -0.045 * Math.sin(climbT * Math.PI)
        : 0;

    const onLadderNow = Boolean(this.player.onLadder);
    const ladderMantlingNow = onLadderNow && Boolean(this.player.ladderMantling);
    const ladderMountingDownNow = onLadderNow && Boolean(this.player.ladderMountingDown);
    const mantleT = ladderMantlingNow
      ? Math.min(1, (this.player.ladderMantleTimer ?? 0) / LADDER_MANTLE_DURATION)
      : 0;
    const mountDownT = ladderMountingDownNow
      ? Math.min(1, (this.player.ladderMountDownTimer ?? 0) / LADDER_MOUNT_DOWN_DURATION)
      : 0;
    const ladderMoving =
      onLadderNow && !ladderMantlingNow && !ladderMountingDownNow && Math.abs(this.player.ladderSpeed ?? 0) > 0.1;
    const ladderAng = (this.player.ladderPhase ?? 0) * Math.PI * 2;
    const ladderBobY = ladderMoving ? Math.sin(ladderAng * 2) * 0.036 : 0;
    const ladderSwayX = ladderMoving ? Math.sin(ladderAng) * 0.024 : 0;
    // Heavy wall-climb mantle head dip as player catches lip, pushes up, then levels off on the deck
    const mantlePitch = ladderMantlingNow
      ? mantleT < 0.28
        ? -0.14 * Math.sin((mantleT / 0.28) * Math.PI * 0.5)
        : mantleT < 0.72
        ? -0.28 * Math.sin(((mantleT - 0.28) / 0.44) * Math.PI)
        : 0.04 * (1 - (mantleT - 0.72) / 0.28)
      : ladderMountingDownNow
      ? -0.34 * Math.sin(Math.min(1, mountDownT / 0.85) * Math.PI)
      : 0;
    const mantleRoll = ladderMantlingNow
      ? Math.sin(mantleT * Math.PI * 2) * 0.022
      : ladderMountingDownNow
      ? Math.sin(mountDownT * Math.PI) * 0.02
      : 0;
    const climbEffortPitch = ladderMoving ? Math.abs(Math.sin(ladderAng)) * 0.02 : 0;

    const activeLadderCam = onLadderNow
      ? this.ladders.find((l) => l.id === this.player.ladderId) ?? null
      : null;
    const swayYaw = activeLadderCam ? getLadderFacingYaw(activeLadderCam) : this.player.yaw;

    const swimBobRoll = this.playerSwimming
      ? (Math.cos(this.player.yaw) * this.swimWaveNormX - Math.sin(this.player.yaw) * this.swimWaveNormZ) * 0.14 +
        Math.sin(this.playerSwimPhase * 0.8) * 0.022
      : 0;
    const swimBobPitch = this.playerSwimming
      ? (-Math.sin(this.player.yaw) * this.swimWaveNormX - Math.cos(this.player.yaw) * this.swimWaveNormZ) * 0.10 +
        Math.cos(this.playerSwimPhase) * 0.015
      : 0;

    this.camera.position.set(
      this.player.x + shakeX + Math.cos(swayYaw) * ladderSwayX,
      this.player.y + PLAYER_EYE_HEIGHT + headBobY + ladderBobY - this.slideBlend * 0.6 - this.slideKick * 0.07 + this.slideRecover * 0.05 + shakeY,
      this.player.z - Math.sin(swayYaw) * ladderSwayX
    );
    this.camera.rotation.order = 'YXZ';
    // Mientras deslizas CON el arma en la mano apuntando o disparando, la vista NO se inclina sola:
    // la mira se queda exactamente donde la apuntas y la bala sale justo hacia ahí.
    // El quirófano cinematográfico del slide (inclinación -0.2 rad) solo aplica sin apuntar.
    const slideCombat = this.lastIsAiming || this.mouseDown || this.touchHeld.has('attack');
    const slidePitchDip = slideCombat ? 0 : this.slideBlend * 0.2;
    this.camera.rotation.set(
      this.player.pitch + climbPitch + mantlePitch + climbEffortPitch + swimBobPitch - slidePitchDip + this.recoilKick * (1 - 0.65 * this.slideBlend) * (this.lastIsAiming ? 0.055 : 0.1),
      this.player.yaw,
      climbRoll + mantleRoll + swimBobRoll + this.slideBlend * 0.1 + (ladderMoving ? Math.sin(ladderAng) * 0.024 : 0)
    );
  }

  private emitHud(): void {
    const isRagdoll = !this.player.inCar && !this.inHeli && !this.inBoat && this.ragdoll.phase !== 'none';
    const nearestIdx = !this.player.inCar && !this.inHeli && !this.inBoat && !isRagdoll ? this.findNearestEnterableCarIndex() : -1;
    const canEnterCar = nearestIdx >= 0;
    const canEnterHeli =
      !this.player.inCar &&
      !this.inHeli &&
      !this.inBoat &&
      !isRagdoll &&
      isPlayerNearHelicopter(this.player.x, this.player.y, this.player.z, this.heliState);
    const nearestBoatIdx =
      !this.player.inCar && !this.inHeli && !this.inBoat && !isRagdoll ? this.findNearestEnterableBoatIndex() : -1;
    const canEnterBoat = nearestBoatIdx >= 0;
    const nearLadder =
      !this.player.inCar && !this.inHeli && !this.inBoat && !isRagdoll && !this.player.onLadder
        ? findClimbableLadder(this.player.x, this.player.y, this.player.z, this.ladders)
        : null;
    const climbTarget = !this.player.inCar && !this.inHeli && !this.inBoat && !isRagdoll && !this.player.onLadder ? findClimbableTarget(this.player, this.staticBoxes) : null;
    const weaponId = this.weaponId;
    const isGun = isFirearmWeapon(weaponId);
    const aimingNow = !isRagdoll && !this.inHeli && !this.inBoat && isGun && this.lastIsAiming && !this.reloading;
    const spec = WEAPONS[weaponId];
    const currentAmmo = isGun ? this.ammoByWeapon[weaponId] : 0;

    const targetCarSlot = this.player.inCar
      ? this.activeCarSlot
      : nearestIdx >= 0
      ? this.worldCars[nearestIdx]
      : this.activeCarSlot;
    const targetCarName = CAR_SPECS[targetCarSlot.kind].displayName;
    const targetBoatSlot = this.inBoat
      ? this.activeBoatSlot
      : nearestBoatIdx >= 0
      ? this.worldBoats[nearestBoatIdx]
      : this.activeBoatSlot;
    const targetBoatName = targetBoatSlot?.displayName ?? 'Lancha Deportiva';
    const actBoat = this.activeBoat;

    const wantedLevel = this.getWantedLevel();
    const activePoliceCount = this.countLivingOfficers();
    const firstCar = this.policeCarUnits[0] ?? null;

    const activeCamMode = this.inHeli
      ? 'third_person_heli'
      : this.inBoat
      ? 'third_person_boat'
      : this.player.inCar
      ? 'third_person_car'
      : 'first_person';
    document.body.dataset.mode = activeCamMode;
    document.body.dataset.pos = `${this.player.x.toFixed(1)},${this.player.y.toFixed(1)},${this.player.z.toFixed(1)}`;
    document.body.dataset.aiming = aimingNow ? '1' : '0';
    document.body.dataset.weapon = this.weaponId;
    document.body.dataset.policeVariant = firstCar?.variant ?? 'none';
    document.body.dataset.wantedLevel = String(wantedLevel);
    document.body.dataset.policeOfficers = String(activePoliceCount);
    document.body.dataset.policeBoat = this.policeBoatUnit && !this.policeBoatUnit.boat.sunk ? '1' : '0';
    document.body.dataset.boatsCount = String(this.worldBoats.length);
    document.body.dataset.ragdoll = this.player.inCar || this.inHeli || this.inBoat ? 'none' : this.ragdoll.phase;

    const nearWardrobe =
      !this.player.inCar && !this.inHeli && !this.inBoat && this.ragdoll.phase === 'none' && isNearWardrobe(this.player.x, this.player.z);

    const nearShop = !this.player.inCar && !this.inHeli && !this.inBoat && !isRagdoll && isNearShop(this.player.x, this.player.z);
    let contextPrompt: string | null = null;
    if (this.inHeli) {
      contextPrompt = 'E · Salir del Helicóptero';
    } else if (this.inBoat) {
      contextPrompt = 'E · Bajar de la lancha';
    } else if (this.player.inCar) {
      contextPrompt = 'E · Salir del Auto';
    } else if (canEnterHeli) {
      contextPrompt = 'E · Pilotar Helicóptero';
    } else if (canEnterBoat) {
      contextPrompt = `E · Subir (${targetBoatName})`;
    } else if (canEnterCar) {
      contextPrompt = `E · Subir (${targetCarName})`;
    } else if (nearShop) {
      contextPrompt = 'E · Hablar con el armero';
    } else if (nearWardrobe) {
      contextPrompt = 'E · Armario';
    } else if (this.player.onLadder) {
      contextPrompt = 'W/S · Escalar · ESPACIO · Soltar';
    } else if (nearLadder) {
      contextPrompt = nearLadder.atTop ? 'E · Bajar escalera' : 'E / W · Subir escalera';
    } else if (climbTarget) {
      contextPrompt = 'ESPACIO · Escalar';
    }

    const car = this.activeCar;
    const activeX = this.inHeli ? this.heliState.x : this.inBoat ? actBoat.x : this.player.inCar ? car.x : this.player.x;
    const activeZ = this.inHeli ? this.heliState.z : this.inBoat ? actBoat.z : this.player.inCar ? car.z : this.player.z;

    this.publishHud({
      phase: this.phase,
      cameraMode: activeCamMode,
      weaponId: this.weaponId,
      ammo: currentAmmo,
      magSize: spec.magSize,
      reloading: this.reloading,
      aiming: aimingNow,
      stamina: Math.round(this.player.stamina),
      carSpeedKmh: Math.round(Math.abs(car.speed) * 3.8),
      carAirborne: !car.grounded,
      canEnterCar,
      canEnterHeli,
      canEnterBoat,
      boatSpeedKmh: Math.round(Math.abs(actBoat.forwardSpeed) * 3.6),
      boatAirborne: actBoat.airborne,
      boatHpPct: Math.round((actBoat.hp / Math.max(1, actBoat.maxHp)) * 100),
      boatDamageState: actBoat.damageState,
      activeBoatName: targetBoatName,
      heliSpeedKmh: Math.round(this.heliState.horizSpeed * 3.6),
      heliAltitudeM: Math.max(0, Math.round(this.heliState.agl)),
      heliRpmPct: Math.round(this.heliState.rotorRpm * 100),
      heliEngineOn: this.heliState.engineOn,
      heliHpPct: Math.round((this.heliState.hp / Math.max(1, this.heliState.maxHp)) * 100),
      heliDamageState: this.heliState.damageState,
      nearWardrobe,
      nearShop,
      owned: [...this.owned].join(','),
      swimming: this.playerSwimming,
      canClimb: Boolean(climbTarget),
      wantedLevel,
      wantedEvading: this.wantedEvading,
      policeActive: this.policeCarUnits.length > 0 || this.policeBoatUnit !== null,
      policeVariant: firstCar?.variant ?? null,
      activePoliceCount,
      playerDamageFlash: Number(this.playerDamageFlash.toFixed(2)),
      activeCarName: targetCarName,
      contextPrompt,
      zoneName: getBaseplateZoneName(activeX, activeZ),
      hitsCount: this.hitsCount,
      killFlash: this.killFlashCount,
      explosionsCount: this.explosionsCount,
      muted: this.sound.isMuted(),
      pointerLocked: this.pointerLocked,
      playerElevation: Number((this.inHeli ? this.heliState.y : this.inBoat ? actBoat.y : this.player.inCar ? car.y : this.player.y).toFixed(1)),
    });
  }

  /** Solo avisa a React cuando algo cambió de verdad (evita redibujar la interfaz 10 veces por segundo). */
  private publishHud(next: HudSnapshot): void {
    const prev = this.lastHud;
    if (prev && (Object.keys(next) as Array<keyof HudSnapshot>).every((k) => prev[k] === next[k])) return;
    this.lastHud = next;
    this.onHudUpdate(next);
  }

  public getMaxFps(): number {
    return this.maxFps;
  }

  public setMaxFps(fps: 30 | 60): void {
    this.maxFps = fps;
    try {
      localStorage.setItem(MAX_FPS_KEY, String(fps));
    } catch {
      /* sin almacenamiento: solo dura esta sesión */
    }
  }

  /** Ajustes previos a dibujar: luces constantes y piezas de suspensión solo de cerca. */
  private updateRenderBudget(): void {
    const cam = this.camera.position;
    const detail = (model: PS2CarModel) => {
      const p = model.root.position;
      const near = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2 < 22 * 22;
      for (const s of model.wheelStruts ?? []) s.group.visible = near;
      for (const a of model.axleBeams ?? []) a.mesh.visible = near;
    };
    const pool = this.lightPool;
    pool.begin(this.camera);
    pool.offer(this.muzzleLight, 20);
    pool.offer(this.explosionLight, 2);
    for (const l of this.fireLights) pool.offer(l);
    for (const l of this.staticLights) pool.offer(l);
    for (const slot of this.worldCars) detail(slot.model);
    for (const pair of this.policeCarShells) {
      for (const model of [pair.carModel, pair.pickupModel]) {
        detail(model);
        pool.offer(model.blueLight);
        pool.offer(model.redLight);
      }
    }
  }

  /** Un auto no atraviesa un helicóptero (civil o policía): se resuelve como choque contra un cuerpo muy pesado */
  private resolveCarVsHelicopters(car: CarState): boolean {
    const L = this.heliLocal;
    if (!L) return false;
    const helis: HelicopterState[] = [];
    if (!this.inHeli && !this.heliState.exploded) helis.push(this.heliState);
    for (const u of this.policeHeliUnits) {
      if (!u.state.exploded) helis.push(u.state);
    }
    if (helis.length === 0) return false;

    const carH = (car.bodyHalfH ?? 0.72) * 2;
    const cx = (L.minX + L.maxX) * 0.5;
    const cz = (L.minZ + L.maxZ) * 0.5;
    const hx = (L.maxX - L.minX) * 0.5;
    const hz = (L.maxZ - L.minZ) * 0.5;
    let hit = false;
    for (const h of helis) {
      // Solo hay choque si el auto y el cuerpo del helicóptero se cruzan en altura
      if (car.y + carH < h.y + L.minY || car.y > h.y + L.maxY) continue;
      const c = Math.cos(h.yaw);
      const sn = Math.sin(h.yaw);
      // Caja orientada del cuerpo en mundo (misma transformación que el colisionador estático)
      const proxy = this.heliProxy ?? (this.heliProxy = createPoliceCarState(0, 0, 0));
      proxy.x = h.x + cx * c + cz * sn;
      proxy.z = h.z - cx * sn + cz * c;
      proxy.y = car.y; // misma altura: la comprobación vertical ya se hizo arriba
      proxy.yaw = h.yaw;
      proxy.vx = 0;
      proxy.vz = 0;
      proxy.vy = 0;
      proxy.speed = 0;
      proxy.yawRate = 0;
      proxy.bodyHalfW = hx;
      proxy.bodyHalfL = hz;
      const pair = resolveCarPair(car, proxy, 1, 1000);
      if (pair.collided) {
        hit = true;
        if (pair.impact > 2.5) {
          this.sound.playImpact('metal');
          if (car === this.activeCar && this.player.inCar) {
            this.trauma = Math.min(1, this.trauma + 0.2);
          }
        }
      }
    }
    return hit;
  }

  /** Mueve la caja de colisión con el helicóptero (rotada con su yaw). Fuera de servicio mientras lo pilotas. */
  private updateHeliCollider(): void {
    const box = this.heliCollider;
    const L = this.heliLocal;
    if (!box || !L) return;
    const h = this.heliState;
    if (this.inHeli || h.exploded) {
      box.minY = -100; box.maxY = -99; box.minX = box.maxX = box.minZ = box.maxZ = 0;
      return;
    }
    const c = Math.cos(h.yaw);
    const sn = Math.sin(h.yaw);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const x of [L.minX, L.maxX]) {
      for (const z of [L.minZ, L.maxZ]) {
        const wx = h.x + x * c + z * sn;
        const wz = h.z - x * sn + z * c;
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
      }
    }
    box.minX = minX; box.maxX = maxX; box.minZ = minZ; box.maxZ = maxZ;
    box.minY = h.y + L.minY;
    box.maxY = h.y + L.maxY;
  }

  private tick = (): void => {
    if (this.disposed) return;

    if (typeof document !== 'undefined' && document.hidden) {
      this.lastTime = performance.now();
      this.scheduleNextFrame();
      return;
    }

    const now = performance.now();
    // Límite de FPS para no calentar el teléfono: menos aún en pausa y menú principal
    if (this.isMobile && !this.isSoftwareGl) {
      const fps = this.phase === 'paused' ? 10 : this.phase === 'title' ? 30 : this.maxFps;
      if (now < this.nextFrameAt - 2) {
        this.scheduleNextFrame();
        return;
      }
      const step = 1000 / fps;
      this.nextFrameAt = Math.max(this.nextFrameAt + step, now + step * 0.5);
    }
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const baseDt = Math.min(this.isSoftwareGl ? 0.18 : 0.05, Math.max(0.001, rawDt));

    this.updateHeliCollider();
    stepDeadEye(this.deadEyeState, baseDt);
    const dt = this.deadEyeState.active ? baseDt * 0.32 : baseDt;

    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.recoilKick *= Math.exp(-16 * dt);
    this.swayX *= Math.exp(-10 * dt);
    this.swayY *= Math.exp(-10 * dt);

    this.vfxTime += dt;
    this.roofScrapeSoundCd = Math.max(0, this.roofScrapeSoundCd - dt);
    this.playerDamageFlash = Math.max(0, this.playerDamageFlash - dt * 2.2);
    if (this.playerHitResetTimer > 0) {
      this.playerHitResetTimer -= dt;
      if (this.playerHitResetTimer <= 0) this.playerHitStreak = 0;
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      this.muzzleLight.intensity = this.muzzleTimer > 0 ? 5.5 : 0;
    } else {
      this.muzzleLight.intensity = 0;
    }

    if (this.explosionLightTimer > 0) {
      this.explosionLightTimer = Math.max(0, this.explosionLightTimer - dt);
      const u = this.explosionLightTimer / this.explosionLightDuration;
      this.explosionLight.intensity = u * u * 18;
    } else {
      this.explosionLight.intensity = 0;
    }

    if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        if (this.touchJustPressed.has('police')) {
          this.touchJustPressed.delete('police');
          this.callPolice();
        }
        const input = this.collectInput();

        if (input.interactJustPressed && (this.inHeli || this.inBoat || this.player.inCar || this.ragdoll.phase === 'none')) {
          if (this.player.onLadder) {
            if (!this.player.ladderMantling && !this.player.ladderMountingDown) {
              this.player.onLadder = false;
              this.player.ladderId = null;
              this.player.ladderSpeed = 0;
              this.player.ladderMantling = false;
              this.player.ladderMantleTimer = 0;
              this.player.ladderMountingDown = false;
              this.player.ladderMountDownTimer = 0;
              this.emitHud();
            }
          } else if (!this.inHeli && !this.inBoat && !this.player.inCar && isNearShop(this.player.x, this.player.z)) {
            this.onOpenShop?.();
          } else if (this.inHeli) {
            this.tryToggleHelicopter();
          } else if (this.inBoat) {
            this.tryToggleBoat();
          } else if (this.player.inCar) {
            this.tryToggleCar();
          } else if (isPlayerNearHelicopter(this.player.x, this.player.y, this.player.z, this.heliState)) {
            this.tryToggleHelicopter();
          } else if (this.findNearestEnterableBoatIndex() >= 0) {
            this.tryToggleBoat();
          } else if (
            this.findNearestEnterableCarIndex() < 0 &&
            isNearWardrobe(this.player.x, this.player.z)
          ) {
            this.onToggleWardrobe?.();
          } else {
            const ladderHit =
              this.findNearestEnterableCarIndex() < 0
                ? findClimbableLadder(this.player.x, this.player.y, this.player.z, this.ladders)
                : null;
            if (ladderHit) {
              this.reloading = false;
              this.reloadTimer = 0;
              this.attackAnimTimer = -1;
              this.aimToggled = false;
              this.lastIsAiming = false;
              attachPlayerToLadder(this.player, ladderHit.ladder, ladderHit.atTop);
              this.emitHud();
            } else {
              this.tryToggleCar();
            }
          }
        }

        const subSteps = Math.max(1, Math.ceil(dt / 0.035));
        const subDt = dt / subSteps;

        // Always step civilian boats so docked hulls ride Gerstner waves & drifting/rammed hulls obey hydrodynamics
        this.boatWakeSplashTimer = Math.max(0, this.boatWakeSplashTimer - dt);
        const activeBoatInput = this.inBoat ? this.collectBoatInput() : IDLE_BOAT_INPUT;
        for (let bIdx = 0; bIdx < this.worldBoats.length; bIdx++) {
          const bSlot = this.worldBoats[bIdx];
          const b = bSlot.boat;
          const isDriven = this.inBoat && bIdx === this.activeBoatIndex;
          const bIn = isDriven ? activeBoatInput : IDLE_BOAT_INPUT;
          let maxSlam = 0;
          let slamX = b.x;
          let slamZ = b.z;
          let maxWallImpact = 0;
          let sunkNow = false;

          for (let s = 0; s < subSteps; s++) {
            const bRes = stepBoatPhysics(b, bIn, this.staticBoxes, this.vfxTime, subDt, this.harbor.ripples);
            if (bRes.slamSpeed > maxSlam) {
              maxSlam = bRes.slamSpeed;
              slamX = bRes.splashX;
              slamZ = bRes.splashZ;
            }
            if (bRes.wallImpactSpeed > maxWallImpact) {
              maxWallImpact = bRes.wallImpactSpeed;
            }
            if (bRes.sunkNow) sunkNow = true;

            if (bRes.inWater) {
              for (const buoy of this.harbor.buoys) {
                const hit = resolveActorVsBuoy(b, 1.55, 0.75, buoy.body, 0.85, 1.75, 0.05);
                if (hit.collided && hit.impactSpeed > 1.0 && this.buoyHitCooldown <= 0) {
                  this.harbor.spawnSplash(hit.hitX, hit.hitZ, Math.min(1.7, 0.45 + hit.impactSpeed * 0.22), 9);
                  this.sound.playImpact('soft');
                  this.buoyHitCooldown = 0.16;
                }
              }
            }
          }

          if (sunkNow || (b.sunk && isDriven)) {
            this.sound.playExplosion();
            this.harbor.spawnSplash(b.x, b.z, 2.0, 16);
            if (isDriven) this.ejectPlayerFromBoat(b);
          }
          if (maxSlam > 1.9) {
            this.harbor.spawnSplash(slamX, slamZ, Math.min(2.1, maxSlam * 0.28), 14);
            this.sound.playImpact('soft');
            if (isDriven) {
              this.trauma = Math.min(1, this.trauma + Math.min(0.45, maxSlam * 0.045));
            }
          }
          if (maxWallImpact > 3.6) {
            this.sound.playImpact('metal');
            if (isDriven) {
              this.trauma = Math.min(1, this.trauma + Math.min(0.48, maxWallImpact * 0.04));
            }
          }
          if (isDriven && !b.sunk && !b.airborne && (Math.abs(b.forwardSpeed) > 4.2 || Math.abs(b.throttle) > 0.25) && this.boatWakeSplashTimer <= 0) {
            const sx = b.x + Math.sin(b.yaw) * 3.1;
            const sz = b.z + Math.cos(b.yaw) * 3.1;
            this.harbor.spawnSplash(sx, sz, Math.min(1.25, 0.35 + Math.abs(b.forwardSpeed) * 0.032), 5);
            this.boatWakeSplashTimer = 0.14;
          }

          this.emitBoatDamageVfx(b, dt);
          applyBoatPose(bSlot.model, b, this.vfxTime);

          // Respawn sunk civilian boat safely back at its harbor mooring after lingering
          if (b.sunk && (b.respawnTimer > 18 || (b.respawnTimer > 10 && !this.isSpotVisibleToPlayer(b.x, b.z)))) {
            bSlot.boat = createBoatState(bSlot.id, bSlot.spawnX, bSlot.spawnZ, bSlot.spawnYaw, {
              livery: bSlot.livery,
              displayName: bSlot.displayName,
              isPolice: false,
              moored: true,
            });
            clearBoatBulletHoles(bSlot.model);
            applyBoatPose(bSlot.model, bSlot.boat, this.vfxTime);
          }
        }

        // Solid hull-to-hull collisions among civilian boats
        for (let i = 0; i < this.worldBoats.length; i++) {
          for (let j = i + 1; j < this.worldBoats.length; j++) {
            const pair = resolveBoatPair(this.worldBoats[i].boat, this.worldBoats[j].boat);
            if (pair.collided && pair.impactSpeed > 1.8) {
              this.harbor.spawnSplash(pair.hitX, pair.hitZ, Math.min(1.6, 0.4 + pair.impactSpeed * 0.15), 8);
              this.sound.playImpact('metal');
              if (this.inBoat && (i === this.activeBoatIndex || j === this.activeBoatIndex)) {
                this.trauma = Math.min(1, this.trauma + Math.min(0.45, pair.impactSpeed * 0.04));
              }
            }
          }
        }

        // Always step civilian helicopter physics so rotors spool down & wrecks crash realistically
        const heliInput = this.inHeli ? this.collectHelicopterInput() : IDLE_HELI_INPUT;
        let heliLanded = false;
        let heliLandImpact = 0;
        let heliWallImpact = 0;
        let heliExplodedNow = false;
        let heliCrashStartedNow = false;
        for (let s = 0; s < subSteps; s++) {
          const hRes = stepHelicopterPhysics(this.heliState, heliInput, this.staticBoxes, subDt);
          if (hRes.landedNow && hRes.impactSpeed > heliLandImpact) {
            heliLanded = true;
            heliLandImpact = hRes.impactSpeed;
          }
          if (hRes.wallImpactSpeed > heliWallImpact) {
            heliWallImpact = hRes.wallImpactSpeed;
          }
          if (hRes.explodedNow) heliExplodedNow = true;
          if (hRes.crashStartedNow) heliCrashStartedNow = true;
        }
        if (heliCrashStartedNow && this.inHeli && !this.heliAlarmPlayed) {
          this.heliAlarmPlayed = true;
          this.sound.playHelicopterAlarm();
        }
        if (heliExplodedNow) {
          this.handleHeliExplosion(this.heliState, this.heliModel);
        }
        this.emitHeliDamageVfx(this.heliState, dt);
        applyHelicopterPose(this.heliModel, this.heliState, this.vfxTime);

        // Respawn civilian helicopter on helipad only after wreck lingers & player isn't looking at it
        if (
          this.heliState.exploded &&
          (this.heliState.respawnTimer > 75 ||
            (this.heliState.respawnTimer > 45 && !this.isSpotVisibleToPlayer(this.heliState.x, this.heliState.z)))
        ) {
          this.heliAlarmPlayed = false;
          this.heliState = createHelicopterState(HELIPAD.x, HELIPAD.topY, HELIPAD.z, Math.PI);
          clearHelicopterBulletHoles(this.heliModel);
          applyHelicopterPose(this.heliModel, this.heliState, this.vfxTime);
        }

        // Play loudest/closest helicopter rotor sound across civilian & police helicopters
        const heliDist = this.inHeli
          ? 0
          : Math.hypot(
              this.player.x - this.heliState.x,
              this.player.y - this.heliState.y,
              this.player.z - this.heliState.z
            );
        let bestRpm = this.heliState.exploded ? 0 : this.heliState.rotorRpm;
        let bestLoad = this.heliState.liftLoad;
        let bestDist = heliDist;
        let bestScore = bestRpm * Math.max(0, 1 - bestDist / 135);
        for (const hu of this.policeHeliUnits) {
          if (hu.state.exploded) continue;
          const pDist = Math.hypot(
            this.player.x - hu.state.x,
            this.player.y - hu.state.y,
            this.player.z - hu.state.z
          );
          const pScore = hu.state.rotorRpm * Math.max(0, 1 - pDist / 135);
          if (pScore > bestScore) {
            bestScore = pScore;
            bestRpm = hu.state.rotorRpm;
            bestLoad = hu.state.liftLoad;
            bestDist = pDist;
          }
        }
        this.sound.updateHelicopter(bestRpm, bestLoad, bestDist);

        if (this.heliState.downwash > 0.16 && Math.random() < dt * (10 + this.heliState.downwash * 16)) {
          const ang = Math.random() * Math.PI * 2;
          const r = 1.1 + Math.random() * 2.2;
          const dx = Math.cos(ang);
          const dz = Math.sin(ang);
          this.spawnSmoke(
            this.heliState.x + dx * r,
            this.heliState.groundY + 0.12,
            this.heliState.z + dz * r,
            dx * (2.5 + this.heliState.downwash * 4.5),
            0.35 + Math.random() * 0.45,
            dz * (2.5 + this.heliState.downwash * 4.5),
            0.22,
            0.65,
            0.28 * this.heliState.downwash,
            0.55
          );
        }
        if (heliLanded && heliLandImpact > 1.8) {
          this.sound.playCarLand(Math.min(1.0, heliLandImpact / 8));
          if (this.inHeli) {
            this.trauma = Math.min(1, this.trauma + Math.min(0.42, heliLandImpact * 0.04));
          }
        }
        if (heliWallImpact > 3.0) {
          this.sound.playImpact('metal');
          if (this.inHeli) {
            this.trauma = Math.min(1, this.trauma + Math.min(0.45, heliWallImpact * 0.03));
          }
        }

        if (this.inHeli) {
          this.lastIsSprinting = false;
          this.lastIsAiming = false;
          this.sound.updateCarEngine(false, 0);
          this.sound.updateCarDrift(false, 0);
          this.player.x = this.heliState.x;
          this.player.y = this.heliState.y;
          this.player.z = this.heliState.z;
          this.player.yaw = this.heliState.yaw;
        } else if (this.inBoat) {
          this.lastIsSprinting = false;
          this.lastIsAiming = false;
          const b = this.activeBoat;
          this.player.x = b.x;
          this.player.y = b.y + 0.55;
          this.player.z = b.z;
          this.player.yaw = b.yaw;
          this.player.vx = b.vx;
          this.player.vz = b.vz;
          this.sound.updateCarDrift(false, 0);
          this.sound.updateCarEngine(!b.sunk, Math.max(Math.abs(b.throttle) * 10, Math.abs(b.forwardSpeed) * 0.92));
        } else if (this.player.inCar) {
          this.lastIsSprinting = false;
          this.lastIsAiming = false;
          const car = this.activeCar;
          const slot = this.activeCarSlot;
          const prevCarSpeed = Math.abs(car.speed);
          let anyCollided = false;
          let maxLandedIntensity = 0;
          let ejectedForFlood = false;
          this.carWaterSplashTimer = Math.max(0, this.carWaterSplashTimer - dt);
          this.buoyHitCooldown = Math.max(0, this.buoyHitCooldown - dt);

          for (let s = 0; s < subSteps; s++) {
            const cInRiver = isPointInWater(car.x, car.z, 0.35);
            const carRes = stepCarPhysics(car, input, this.staticBoxes, subDt, {
              baseFloorY: cInRiver ? getRiverBedY(car.x, car.z) : 0,
              disableDrive: Boolean(car.flooded),
            });
            if (carRes.collided) anyCollided = true;
            this.registerWallImpact(slot.damage, car, carRes);
            if (carRes.landedIntensity > maxLandedIntensity) {
              maxLandedIntensity = carRes.landedIntensity;
            }
            if (cInRiver || car.flooded) {
              const carWater = stepCarWaterPhysics(car, this.vfxTime, subDt, this.harbor.ripples);
              if (carWater.splashStrength > 0.25 && this.carWaterSplashTimer <= 0) {
                this.harbor.spawnSplash(car.x, car.z, carWater.splashStrength, carWater.deep ? 14 : 8);
                this.carWaterSplashTimer = carWater.deep ? 0.16 : 0.22;
              }
              if (carWater.inWater) {
                for (const b of this.harbor.buoys) {
                  const hit = resolveActorVsBuoy(car, 1.9, 0.9, b.body, 0.85, 1.75, 0.03);
                  if (hit.collided && hit.impactSpeed > 0.7 && this.buoyHitCooldown <= 0) {
                    this.harbor.spawnSplash(hit.hitX, hit.hitZ, Math.min(1.6, 0.45 + hit.impactSpeed * 0.22), 9);
                    this.sound.playImpact('soft');
                    this.buoyHitCooldown = 0.15;
                  }
                }
              }
              if (carWater.ejectPlayer) {
                this.ejectPlayerFromFloodedCar(car, carWater.surfaceY);
                ejectedForFlood = true;
                break;
              }
            }
            this.resolveCarVsBoats(car);
          }

          if (!ejectedForFlood) {
            if (anyCollided && prevCarSpeed > 4) {
              this.sound.playImpact('metal');
              this.trauma = Math.min(1, this.trauma + 0.35);
            }
            if (maxLandedIntensity > 0.25) {
              this.sound.playCarLand(maxLandedIntensity);
              this.trauma = Math.min(1, this.trauma + Math.min(0.45, maxLandedIntensity * 0.25));
              this.spawnParticles(car.x, car.y + 0.18, car.z, 10, 4.5, 0x8f8a7d, 0.14, 0.45);
            }
            if (input.hornHeld && !car.flooded) {
              if (Math.random() < dt * 5.5) this.sound.playHorn();
            }
            if (
              !car.flooded &&
              car.drifting &&
              (Math.abs(car.driftAngle) > 0.19 || input.handbrakeHeld) &&
              Math.abs(car.speed) > 4.5
            ) {
              const rearX = car.x + Math.sin(car.yaw) * 1.42;
              const rearZ = car.z + Math.cos(car.yaw) * 1.42;
              const sideOffX = Math.cos(car.yaw) * 0.78;
              const sideOffZ = -Math.sin(car.yaw) * 0.78;
              if (Math.random() < dt * 18) {
                const sv = Math.min(1.8, Math.abs(car.driftAngle) * 2.2 + 0.4);
                this.spawnSmoke(
                  rearX - sideOffX,
                  car.y + 0.14,
                  rearZ - sideOffZ,
                  (Math.random() - 0.5) * 0.45,
                  0.55 + Math.random() * 0.3,
                  (Math.random() - 0.5) * 0.45,
                  0.24,
                  0.68 + sv * 0.25,
                  0.58,
                  0.76
                );
                this.spawnSmoke(
                  rearX + sideOffX,
                  car.y + 0.14,
                  rearZ + sideOffZ,
                  (Math.random() - 0.5) * 0.45,
                  0.55 + Math.random() * 0.3,
                  (Math.random() - 0.5) * 0.45,
                  0.24,
                  0.68 + sv * 0.25,
                  0.58,
                  0.76
                );
              }
            }
            this.sound.updateCarEngine(!car.flooded, car.flooded ? 0 : Math.abs(car.speed));
            this.sound.updateCarDrift(!car.flooded && car.drifting, Math.abs(car.driftAngle) * 2.4);
            this.player.x = car.x;
            this.player.y = car.y;
            this.player.z = car.z;
          }
        } else {
          this.sound.updateCarEngine(false, 0);
          this.sound.updateCarDrift(false, 0);
          this.ragdollTime += dt;

          if (this.ragdoll.phase !== 'none') {
            this.player.onLadder = false;
            this.player.ladderId = null;
            this.player.ladderSpeed = 0;
            this.player.ladderMantling = false;
            this.player.ladderMantleTimer = 0;
            this.player.ladderMountingDown = false;
            this.player.ladderMountDownTimer = 0;
            this.reloading = false;
            this.reloadTimer = 0;
            this.attackAnimTimer = -1;
            this.aimToggled = false;
            this.lastIsSprinting = false;
            this.lastIsAiming = false;

            const solidCars = this.solidCarsForPlayer();
            for (let s = 0; s < subSteps; s++) {
              const ragRes = stepPlayerRagdoll(
                this.ragdoll,
                this.player,
                this.staticBoxes,
                solidCars,
                subDt
              );
              if (ragRes.bounced) {
                this.sound.playBodyFallImpact(ragRes.bounceIntensity);
                this.trauma = Math.min(1, this.trauma + ragRes.bounceIntensity * 0.45);
                this.spawnParticles(this.ragdoll.x, this.ragdoll.y + 0.08, this.ragdoll.z, 6, 3.0, 0x9ca3af, 0.08, 0.3);
              }
              if (ragRes.stoodUpNow) {
                this.policeKnockCd = Math.max(this.policeKnockCd, 0.75);
                this.emitHud();
                break;
              }
            }
          } else {
            const horizMove = Math.hypot(input.moveX, input.moveY);
            const wantsSprint = input.sprint && horizMove > 0.15;
            const isGun = isFirearmWeapon(this.weaponId);

            if (!isGun) {
              this.aimToggled = false;
              this.touchHeld.delete('aim');
            }
            if (wantsSprint && !this.rightMouseDown && !this.touchHeld.has('aim')) {
              this.aimToggled = false;
            }
            const activeAimInput = isGun && (this.rightMouseDown || this.touchHeld.has('aim') || this.aimToggled);
            this.lastIsSprinting = wantsSprint && (!isGun || (!this.rightMouseDown && !this.touchHeld.has('aim')));
            this.lastIsAiming = activeAimInput && !this.lastIsSprinting;

            let activeLadder = this.player.onLadder
              ? this.ladders.find((l) => l.id === this.player.ladderId) ?? null
              : null;
            if (this.player.onLadder && !activeLadder) {
              this.player.onLadder = false;
              this.player.ladderId = null;
              this.player.ladderSpeed = 0;
              this.player.ladderMantling = false;
              this.player.ladderMantleTimer = 0;
              this.player.ladderMountingDown = false;
              this.player.ladderMountDownTimer = 0;
            }
            if (!activeLadder && !this.player.isClimbing && this.player.grounded) {
              const nearLad = findClimbableLadder(this.player.x, this.player.y, this.player.z, this.ladders);
              if (nearLad && !nearLad.atTop && input.moveY > 0.5) {
                const fwdDot =
                  -Math.sin(this.player.yaw) * -nearLad.ladder.faceNormalX +
                  -Math.cos(this.player.yaw) * -nearLad.ladder.faceNormalZ;
                if (fwdDot > 0.35) {
                  this.reloading = false;
                  this.reloadTimer = 0;
                  this.attackAnimTimer = -1;
                  this.aimToggled = false;
                  this.lastIsAiming = false;
                  attachPlayerToLadder(this.player, nearLad.ladder, false);
                  activeLadder = nearLad.ladder;
                  this.emitHud();
                }
              } else if (nearLad && nearLad.atTop) {
                // Auto-catch when walking directly onto the top ladder opening lip so player smoothly turns & climbs down instead of falling off!
                const l = nearLad.ladder;
                const outDist = (this.player.x - l.x) * l.faceNormalX + (this.player.z - l.z) * l.faceNormalZ;
                const latDist = Math.abs((this.player.x - l.x) * -l.faceNormalZ + (this.player.z - l.z) * l.faceNormalX);
                const moveWorldX = -Math.sin(this.player.yaw) * input.moveY + Math.cos(this.player.yaw) * input.moveX;
                const moveWorldZ = -Math.cos(this.player.yaw) * input.moveY - Math.sin(this.player.yaw) * input.moveX;
                const movingOut = moveWorldX * l.faceNormalX + moveWorldZ * l.faceNormalZ;
                if (latDist <= l.halfWidth + 0.5 && outDist >= -0.78 && outDist <= 0.1 && movingOut > 0.35) {
                  this.reloading = false;
                  this.reloadTimer = 0;
                  this.attackAnimTimer = -1;
                  this.aimToggled = false;
                  this.lastIsAiming = false;
                  attachPlayerToLadder(this.player, l, true);
                  activeLadder = l;
                  this.emitHud();
                }
              }
            }

            if (activeLadder) {
              this.aimToggled = false;
              this.lastIsAiming = false;
              this.lastIsSprinting = false;
              for (let s = 0; s < subSteps; s++) {
                const stepInput = s === 0 ? input : { ...input, jumpJustPressed: false, slideJustPressed: false };
                const lRes = stepLadderClimb(this.player, activeLadder, stepInput, subDt);
                if (lRes.rungTick) this.sound.playLadderRung(lRes.tickKind ?? 'rung');
                if (lRes.startedMantle) {
                  this.sound.playLadderRung('ledge');
                  this.trauma = Math.min(1, this.trauma + 0.06);
                }
                if (lRes.jumpedOff) {
                  this.sound.playJump();
                  this.emitHud();
                  break;
                }
                if (lRes.exitedTop) {
                  this.sound.playFootstep(true);
                  this.trauma = Math.min(1, this.trauma + 0.12);
                  this.spawnParticles(this.player.x, this.player.y + 0.08, this.player.z, 5, 2.2, 0x9ca3af, 0.07, 0.28);
                  this.emitHud();
                  break;
                }
                if (lRes.exitedBottom) {
                  this.sound.playFootstep(false);
                  this.emitHud();
                  break;
                }
              }
            } else {
              for (let s = 0; s < subSteps; s++) {
                const stepInput = s === 0 ? input : { ...input, jumpJustPressed: false, slideJustPressed: false };
                const inRiverNow = isPointInWater(this.player.x, this.player.z);
                const riverBedFloor = inRiverNow ? getRiverBedY(this.player.x, this.player.z) : 0;
                const wasSliding = this.player.slideActive === true;
                const pRes = stepPlayerPhysics(
                  this.player,
                  stepInput,
                  this.staticBoxes,
                  subDt,
                  this.dynamicProps,
                  this.solidCarsForPlayer(),
                  { baseFloorY: riverBedFloor, skipGravity: this.playerSwimming }
                );
                if (!wasSliding && this.player.slideActive) this.onSlideStart();
                if (wasSliding && !this.player.slideActive) this.slideRecover = 1;
                if (pRes.climbedNow) {
                  this.sound.playClimb();
                  this.trauma = Math.min(1, this.trauma + 0.12);
                }
                if (pRes.jumpedNow && !this.playerSwimming) this.sound.playJump();
                if (pRes.landedNow && !this.playerSwimming) {
                  if (pRes.impactSpeed >= RAGDOLL_FALL_THRESHOLD) {
                    const impInt = Math.min(1.2, pRes.impactSpeed / 14);
                    this.reloading = false;
                    this.reloadTimer = 0;
                    this.attackAnimTimer = -1;
                    this.aimToggled = false;
                    triggerPlayerRagdoll(
                      this.ragdoll,
                      this.player,
                      'fall',
                      this.player.vx * 0.7,
                      Math.max(1.8, pRes.impactSpeed * 0.18),
                      this.player.vz * 0.7
                    );
                    this.sound.playBodyFallImpact(impInt);
                    this.trauma = Math.min(1, this.trauma + 0.58);
                    this.spawnParticles(this.player.x, this.player.y + 0.1, this.player.z, 8, 3.8, 0x8f8a7d, 0.09, 0.35);
                    this.emitHud();
                    break;
                  } else {
                    this.sound.playFootstep(true);
                  }
                }
                const jumpHeldNow =
                  this.keys.has('Space') || this.touchHeld.has('jump') || input.jumpJustPressed;
                this.swimJumpingUp = jumpHeldNow;
                const waterRes = this.player.isClimbing ? NO_WATER_STATE : stepPlayerWaterPhysics(
                  this.player,
                  this.vfxTime,
                  subDt,
                  jumpHeldNow,
                  this.playerInWater,
                  this.harbor.ripples
                );
                this.playerInWater = waterRes.inWater;
                this.playerSwimming = waterRes.swimming;
                this.swimWaveNormX += (waterRes.waveNormalX - this.swimWaveNormX) * Math.min(1, subDt * 8);
                this.swimWaveNormZ += (waterRes.waveNormalZ - this.swimWaveNormZ) * Math.min(1, subDt * 8);
                if (waterRes.splashedNow) {
                  this.harbor.spawnSplash(this.player.x, this.player.z, waterRes.splashStrength, waterRes.enteredNow ? 20 : 8);
                  if (waterRes.enteredNow) {
                    this.sound.playImpact('soft');
                    this.trauma = Math.min(1, this.trauma + 0.14);
                  }
                }
                // Solid pushable collision between player (swimming/walking) and floating buoys/crate/barrel
                if (this.playerInWater || isPointInWater(this.player.x, this.player.z, 2.0)) {
                  for (const b of this.harbor.buoys) {
                    const hit = resolveActorVsBuoy(this.player, 0.50, 0.85, b.body, 0.72, 1.45, 0.26);
                    if (hit.collided && hit.impactSpeed > 0.65 && this.buoyHitCooldown <= 0) {
                      this.harbor.spawnSplash(hit.hitX, hit.hitZ, Math.min(1.0, 0.35 + hit.impactSpeed * 0.18), 5);
                      this.sound.playImpact('soft');
                      this.buoyHitCooldown = 0.2;
                    }
                  }
                }
              }
              this.resolvePlayerVsBoats();
              if (this.playerSwimming) {
                const swimSpd = Math.min(1, Math.hypot(this.player.vx, this.player.vz) / 4.2);
                this.playerSwimPhase += dt * (3.1 + swimSpd * 3.8);
                this.playerSwimRippleTimer -= dt;
                if (this.playerSwimRippleTimer <= 0) {
                  this.playerSwimRippleTimer = swimSpd > 0.3 ? 0.38 : 0.68;
                  const side = Math.sin(this.playerSwimPhase) >= 0 ? 1 : -1;
                  const rx = Math.cos(this.player.yaw) * side * 0.65 - Math.sin(this.player.yaw) * 0.88;
                  const rz = -Math.sin(this.player.yaw) * side * 0.65 - Math.cos(this.player.yaw) * 0.88;
                  this.harbor.spawnSplash(this.player.x + rx, this.player.z + rz, 0.34 + swimSpd * 0.32, 4);
                }
              } else {
                this.playerSwimRippleTimer = 0.2;
              }
            }

            if (this.ragdoll.phase === 'none') {
              const stepLen = (this.lastIsSprinting ? RUN_CYCLE_M : WALK_CYCLE_M) / 2;
              if (this.player.walkDistance - this.footstepDistAccum > stepLen) {
                this.footstepDistAccum = this.player.walkDistance;
                this.sound.playFootstep(this.lastIsSprinting);
              }

              if (this.reloading && isFirearmWeapon(this.weaponId)) {
                this.reloadTimer -= dt;
                if (this.reloadTimer <= 0) {
                  this.reloading = false;
                  this.ammoByWeapon[this.weaponId] = WEAPONS[this.weaponId].magSize;
                  this.emitHud();
                }
              }

              this.attackCooldown = Math.max(0, this.attackCooldown - dt);
              const spec = WEAPONS[this.weaponId];
              const wantsAttack =
                spec.isFirearm && !spec.automatic
                  ? input.attackJustPressed
                  : input.attackJustPressed || input.attackHeld;

              // En agua honda (nadando) no se ataca ni dispara: la munición no se gasta.
              if (wantsAttack && this.attackCooldown <= 0 && !this.reloading && !this.player.isClimbing && !this.player.onLadder && !this.playerSwimming) {
                if (isFirearmWeapon(this.weaponId) && this.ammoByWeapon[this.weaponId] <= 0) {
                  this.beginReload();
                } else {
                  this.attackCooldown = spec.cooldown;
                  this.attackAnimTimer = 0;
                  this.attackAnimDuration = Math.max(0.08, spec.cooldown * 0.92);
                  this.attackHitTriggered = false;
                  this.attackSide = 1 - this.attackSide;

                  if (isFirearmWeapon(this.weaponId)) {
                    this.ammoByWeapon[this.weaponId] -= 1;
                    // Fuego de supresión: los agentes a los que apuntas se agachan
                    for (const s of this.policeOfficerSlots) {
                      const o = s.state;
                      if (!o || o.behavior === 'dead') continue;
                      const ox = o.x - this.player.x;
                      const oz = o.z - this.player.z;
                      const od = Math.hypot(ox, oz);
                      if (od < 35 && (-Math.sin(this.player.yaw) * ox - Math.cos(this.player.yaw) * oz) / (od || 1) > 0.94) {
                        o.suppressedTimer = Math.max(o.suppressedTimer, 0.8);
                      }
                    }
                    const kickHeavy =
                      this.weaponId === 'sniper'
                        ? 1.55
                        : this.weaponId === 'shotgun' || this.weaponId === 'revolver'
                        ? 1.25
                        : 0.9;
                    this.recoilKick = (this.lastIsAiming ? 0.58 : 0.95) * kickHeavy;
                    this.muzzleTimer = 0.055;
                    if (this.weaponId === 'sniper') {
                      this.trauma = Math.min(1, this.trauma + 0.24);
                    }
                    this.sound.playGunshot(this.weaponId);
                    this.lastPlayerActionAt = performance.now();
                    this.addHeat(0.5, false); // disparar llama la atención poco a poco
                    this.spawnShellCasing(this.weaponId);
                    this.performAttackHit();
                    this.attackHitTriggered = true;
                    if (this.ammoByWeapon[this.weaponId] === 0) {
                      this.beginReload();
                    } else {
                      this.emitHud();
                    }
                  } else {
                    this.sound.playMeleeSwing(this.weaponId !== 'fists');
                  }
                }
              }

              if (input.reloadJustPressed) {
                this.beginReload();
              }

              if (this.attackAnimTimer >= 0) {
                this.attackAnimTimer += dt;
                const prog = this.attackAnimTimer / this.attackAnimDuration;
                if (!this.attackHitTriggered && prog >= 0.34) {
                  this.attackHitTriggered = true;
                  this.performAttackHit();
                }
                if (prog >= 1) {
                  this.attackAnimTimer = -1;
                }
              }
            }
          }
        }

        // Step unmanned / burning / coasting / sinking civilian cars so flooded cars finish sinking to the riverbed!
        this.carWaterSplashTimer = Math.max(0, this.carWaterSplashTimer - dt);
        this.buoyHitCooldown = Math.max(0, this.buoyHitCooldown - dt);
        for (let i = 0; i < this.worldCars.length; i++) {
          const slot = this.worldCars[i];
          if (slot.damage.destroyed) continue;
          if (this.player.inCar && i === this.activeCarIndex) continue;
          const c = slot.state;
          const cInRiver = isPointInWater(c.x, c.z, 0.35);
          const cBedY = cInRiver ? getRiverBedY(c.x, c.z) : 0;
          const needsWaterSink = cInRiver && (c.y < RIVER_BOUNDS.surfaceY + 0.45 && (!c.grounded || c.y > cBedY + 0.08));
          if (
            slot.damage.burning ||
            needsWaterSink ||
            (c.flooded && c.y > cBedY + 0.08) ||
            Math.hypot(c.vx, c.vz) > 0.05 ||
            !c.grounded ||
            Math.abs(c.vy) > 0.05 ||
            c.y > cBedY + 0.01 ||
            Math.abs(c.groundRoll ?? 0) > 0.02 ||
            Math.abs(c.groundPitch ?? 0) > 0.02 ||
            Math.abs(c.rollRate ?? 0) > 0.04 ||
            Math.abs(c.pitchRate ?? 0) > 0.04
          ) {
            for (let s = 0; s < subSteps; s++) {
              const res = stepCarPhysics(c, IDLE_CAR_INPUT, this.staticBoxes, subDt, {
                baseFloorY: cBedY,
                disableDrive: Boolean(c.flooded),
              });
              if (cInRiver || c.flooded) {
                const cWater = stepCarWaterPhysics(c, this.vfxTime, subDt, this.harbor.ripples);
                if (cWater.splashStrength > 0.35 && this.carWaterSplashTimer <= 0) {
                  this.harbor.spawnSplash(c.x, c.z, cWater.splashStrength, 10);
                  this.carWaterSplashTimer = 0.24;
                }
                if (cWater.inWater) {
                  for (const b of this.harbor.buoys) {
                    resolveActorVsBuoy(c, 1.85, 0.9, b.body, 0.85, 1.55, 0.03);
                  }
                }
              }
              this.registerWallImpact(slot.damage, c, res);
            }
            if (!this.player.inCar && this.ragdoll.phase === 'none' && this.policeKnockCd <= 0) {
              const spd = Math.abs(c.speed);
              const dxp = this.player.x - c.x;
              const dzp = this.player.z - c.z;
              const cosY = Math.cos(c.yaw);
              const sinY = Math.sin(c.yaw);
              const localX = dxp * cosY - dzp * sinY;
              const localZ = dxp * sinY + dzp * cosY;
              const dPlayer = Math.hypot(dxp, dzp);
              if (
                spd > 3.8 &&
                Math.abs(localX) < 1.38 &&
                Math.abs(localZ) < 2.55 &&
                Math.abs(this.player.y - c.y) < 1.65
              ) {
                const hitImp = computeVehicleRagdollImpulse(this.player, c);
                this.reloading = false;
                this.attackAnimTimer = -1;
                this.aimToggled = false;
                triggerPlayerRagdoll(
                  this.ragdoll,
                  this.player,
                  'vehicle',
                  hitImp.vx,
                  hitImp.vy,
                  hitImp.vz
                );
                this.trauma = Math.min(1, this.trauma + Math.min(0.85, 0.42 + hitImp.impactSeverity * 0.35));
                this.sound.playImpact('metal');
                this.sound.playBodyFallImpact(Math.max(0.75, hitImp.impactSeverity));
                // Heavy car hitting lightweight player: tiny brush only, no car damage or spin-out
                c.speed *= 0.992;
                c.vx *= 0.992;
                c.vz *= 0.992;
                this.policeKnockCd = 1.0;
                this.emitHud();
              }
            }
          }
        }

        // Autos (jugador y civiles) contra helicópteros y lanchas: no los atraviesan
        for (const slot of this.worldCars) {
          if (slot.damage.destroyed) continue;
          this.resolveCarVsHelicopters(slot.state);
          if (!(this.player.inCar && slot === this.activeCarSlot)) {
            this.resolveCarVsBoats(slot.state);
          }
        }

        // Pairwise collisions among all civilian cars
        for (let i = 0; i < this.worldCars.length; i++) {
          const a = this.worldCars[i];
          if (a.damage.destroyed) continue;
          for (let j = i + 1; j < this.worldCars.length; j++) {
            const b = this.worldCars[j];
            if (b.damage.destroyed) continue;
            const pair = resolveCarPair(a.state, b.state, 1, 1);
            if (pair.collided && pair.contact && pair.impact > 2.5) {
              this.onCarCrash(a.state, a.damage, b.state, b.damage, pair.contact);
            }
          }
        }

        // Autos contra policías: solo cuenta el auto que manejas, y cada policía recibe un golpe por vez
        for (const wc of this.worldCars) {
          if (wc.damage.destroyed) continue;
          if (wc.state === this.activeCar && !this.player.inCar) continue; // ya te bajaste: el auto no te cuenta
          const spd = Math.abs(wc.state.speed);
          if (spd < 11) continue; // solo autos rápidos
          for (const oSlot of this.policeOfficerSlots) {
            const ost = oSlot.state;
            if (!ost || ost.behavior === 'dead') continue;
            if (Math.hypot(ost.x - wc.state.x, ost.z - wc.state.z) < 2.15 && Math.abs(ost.y - wc.state.y) < 1.6) {
              const last = this.carHitAt.get(ost) ?? -1e9;
              if (performance.now() - last < 700) continue;
              this.carHitAt.set(ost, performance.now());
              ost.hp -= 60;
              ost.painTimer = 0.5;
              this.spawnParticles(
                ost.x,
                ost.y + 1.0,
                ost.z,
                OFFICER_CAR_HIT_BLOOD_PARTICLES.count,
                OFFICER_CAR_HIT_BLOOD_PARTICLES.speed,
                OFFICER_CAR_HIT_BLOOD_PARTICLES.color,
                OFFICER_CAR_HIT_BLOOD_PARTICLES.size,
                OFFICER_CAR_HIT_BLOOD_PARTICLES.gravityScale
              );
              if (ost.hp <= 0) {
                this.killOfficer(oSlot, true);
              }
            }
          }
        }

        // 6-star multi-unit police squad AI (cars, helis, 76-bone tactical officers, evasion)
        this.updateBodiesAndBlood(dt);
        this.updatePoliceSquad(dt, subSteps, subDt);

        // Dynamic physics props step
        let anyCarHit = false;
        const extraCars = this.extraCarsScratch;
        extraCars.length = 0;
        for (let i = 0; i < this.worldCars.length; i++) {
          if (i !== this.activeCarIndex && !this.worldCars[i].damage.destroyed) {
            extraCars.push(this.worldCars[i].state);
          }
        }
        for (const u of this.policeCarUnits) extraCars.push(u.car);

        for (let s = 0; s < subSteps; s++) {
          const dynRes = stepDynamicProps(
            this.dynamicProps,
            this.staticBoxes,
            this.activeCar,
            subDt,
            extraCars
          );
          if (dynRes.carHitProp) anyCarHit = true;
        }
        if (anyCarHit && Math.abs(this.activeCar.speed) > 2.5) {
          this.sound.playImpact('wood');
          this.trauma = Math.min(1, this.trauma + 0.18);
        }
      }


      for (const p of this.dynamicProps) {
        const entry = this.propMeshes.get(p.id);
        if (!entry) continue;
        entry.group.visible = !p.exploded;
        entry.shadow.visible = !p.exploded;
        if (!p.exploded) {
          const effHalfH = getPropEffectiveHalfH(p);
          entry.group.position.set(p.x, p.y + effHalfH, p.z);
          entry.group.rotation.set(p.rx, p.ry, p.rz);
          entry.shadow.position.set(p.x, 0.015, p.z);
          entry.flashMesh.visible = p.hitFlash > 0;
          if (entry.mannequinRig && p.ragdoll) {
            entry.mannequinRig.torsoPivot.rotation.y = p.ragdoll.torsoTwist;
            entry.mannequinRig.headPivot.rotation.set(p.ragdoll.headPitch, 0, p.ragdoll.headRoll);
            entry.mannequinRig.armLPivot.rotation.set(p.ragdoll.armLPitch, 0, p.ragdoll.armLRoll);
            entry.mannequinRig.armRPivot.rotation.set(p.ragdoll.armRPitch, 0, p.ragdoll.armRRoll);
            entry.mannequinRig.legLPivot.rotation.x = p.ragdoll.legLPitch;
            entry.mannequinRig.legRPivot.rotation.x = p.ragdoll.legRPitch;
          }
        } else {
          entry.flashMesh.visible = false;
        }
      }

      this.syncAllCarMeshes();
      this.harbor.update(dt, this.vfxTime);
      this.updateParticles(dt);
      this.updateFireAndSmoke(dt);
      this.updateShellCasings(dt);
      this.updateTracers(dt);
      this.updateDroppedWeapons(dt);
      this.impactSystem.update(dt);

      if (!this.player.inCar && !this.inHeli && !this.inBoat) {
        const horizSpeed = Math.hypot(this.player.vx, this.player.vz);
        const reloadProg =
          this.reloading && this.reloadDuration > 0
            ? Math.max(0, Math.min(1, 1 - this.reloadTimer / this.reloadDuration))
            : -1;
        const climbProg = this.player.isClimbing
          ? Math.min(1, this.player.climbTimer / this.player.climbDuration)
          : -1;
        const atkProg =
          this.attackAnimTimer >= 0
            ? Math.min(1, this.attackAnimTimer / this.attackAnimDuration)
            : -1;

        this.fpRig.updateAnimation({
          weapon: this.weaponId,
          walkDist: this.gaitDist,
          slide: this.slideBlend,
          speedRatio: Math.min(1, horizSpeed / 9.0) * (1 - 0.8 * this.slideBlend),
          isSprinting: this.lastIsSprinting,
          aiming: this.lastIsAiming,
          grounded: this.player.grounded,
          airVelY: this.player.vy,
          attackProgress: atkProg,
          attackSide: this.attackSide,
          reloadProgress: reloadProg,
          climbProgress: climbProg,
          climbGrip: this.player.isClimbing ? this.computeClimbGrip() : null,
          ladderState: (() => {
            if (!this.player.onLadder) return null;
            const lad = this.ladders.find((l) => l.id === this.player.ladderId);
            const mantling = Boolean(this.player.ladderMantling);
            const mountingDown = Boolean(this.player.ladderMountingDown);
            const mantleProgress = mantling
              ? Math.min(1, (this.player.ladderMantleTimer ?? 0) / LADDER_MANTLE_DURATION)
              : 0;
            const mountDownProgress = mountingDown
              ? Math.min(1, (this.player.ladderMountDownTimer ?? 0) / LADDER_MOUNT_DOWN_DURATION)
              : 0;
            if (!lad) {
              return {
                active: true,
                phase: this.player.ladderPhase ?? 0,
                speed: this.player.ladderSpeed ?? 0,
                mantling,
                mantleProgress,
                mountingDown,
                mountDownProgress,
              };
            }
            const wt = computeLadderHandWorldTargets(
              this.player.y,
              lad,
              this.player.ladderPhase ?? 0,
              this.player.ladderSpeed ?? 0,
              mantling,
              mantleProgress,
              mountingDown,
              mountDownProgress
            );
            const cx = this.player.x;
            const cy = this.player.y + PLAYER_EYE_HEIGHT;
            const cz = this.player.z;
            const clampHand = (
              pt: { x: number; y: number; z: number; curl: number; flatOnDeck?: boolean; wristPitch: number; wristRoll: number }
            ) => {
              const local = this.worldToCamLocal(pt.x, pt.y, pt.z, cx, cy, cz, this.player.yaw, this.player.pitch);
              const len = Math.hypot(local.x, local.y, local.z);
              const maxR = 0.68;
              const s = len > maxR ? maxR / len : 1;
              return {
                x: local.x * s,
                y: Math.max(-0.54, Math.min(0.56, local.y * s)),
                z: Math.max(-0.68, Math.min(-0.18, local.z * s)),
                curl: pt.curl,
                flatOnDeck: Boolean(pt.flatOnDeck),
                wristPitch: pt.wristPitch,
                wristRoll: pt.wristRoll,
              };
            };
            return {
              active: true,
              phase: this.player.ladderPhase ?? 0,
              speed: this.player.ladderSpeed ?? 0,
              mantling,
              mantleProgress,
              mountingDown,
              mountDownProgress,
              leftTarget: clampHand(wt.left),
              rightTarget: clampHand(wt.right),
            };
          })(),
          swimState: this.playerSwimming
            ? {
                active: true,
                speedRatio: Math.min(1, horizSpeed / 4.2),
                strokePhase: this.playerSwimPhase,
                divingUp: this.swimJumpingUp,
              }
            : null,
          ragdoll:
            this.ragdoll.phase !== 'none'
              ? {
                  phase: this.ragdoll.phase,
                  progress:
                    this.ragdoll.phase === 'getting_up'
                      ? Math.min(1, this.ragdoll.timer / this.ragdoll.getUpDuration)
                      : 0,
                  bodyPitch: this.ragdoll.bodyPitch,
                  bodyRoll: this.ragdoll.bodyRoll,
                  impactPulse: this.ragdoll.impactPulse,
                  velY: this.ragdoll.vy,
                }
              : null,
          recoilKick: this.recoilKick * (1 - 0.65 * this.slideBlend),
          swayX: this.swayX,
          swayY: this.swayY,
          muzzleTimer: this.muzzleTimer,
          dt,
          cameraAspect: this.camera.aspect,
        });
      }

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.1) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    }

    if (this.phase === 'playing') this.updateCarDamage(dt);
    this.advanceGait();
    this.weaponSwitchTimer = Math.max(0, this.weaponSwitchTimer - dt);
    this.updateFireLights();
    const shopDist = Math.hypot(this.camera.position.x - SHOP_POS.x, this.camera.position.z - SHOP_POS.z);
    this.gunShop.visible = shopDist < 110;
    this.vendor.update(dt, shopDist);
    this.updatePoliceVisuals(dt);
    this.updateCamera(dt);

    const isSniperScoped =
      this.weaponId === 'sniper' &&
      this.lastIsAiming &&
      !this.reloading &&
      !this.player.inCar &&
      !this.inHeli &&
      !this.inBoat &&
      this.ragdoll.phase === 'none' &&
      this.phase === 'playing';
    // Sync 76-bone rigged character AFTER camera update so 1P hands and falling ragdoll use the real customized body
    const isRagdollNow = this.ragdoll.phase !== 'none';
    const charMode =
      this.phase === 'title' || this.player.inCar || this.inHeli || this.inBoat || isSniperScoped
        ? 'hidden'
        : isRagdollNow
        ? 'ragdoll'
        : 'first_person';
    this.fpRig.root.visible = charMode === 'first_person';
    const horizSpd = Math.hypot(this.player.vx, this.player.vz);
    const climbP = this.player.isClimbing
      ? Math.min(1, this.player.climbTimer / this.player.climbDuration)
      : -1;
    const atkP =
      this.attackAnimTimer >= 0
        ? Math.min(1, this.attackAnimTimer / this.attackAnimDuration)
        : -1;
    const reloadP =
      this.reloading && this.reloadDuration > 0
        ? Math.max(0, Math.min(1, 1 - this.reloadTimer / this.reloadDuration))
        : -1;
    const strafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    this.characterRig76.update({
      dt,
      timeSec: this.ragdollTime + performance.now() * 0.001,
      mode: charMode,
      camera: this.camera,
      fpState: this.fpRig.getHandState(),
      playerX: this.player.x,
      playerY: this.player.y,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      playerPitch: this.player.pitch,
      walkDist: this.gaitDist,
      slide: this.slideBlend,
      speedRatio: Math.min(1, horizSpd / 9.0),
      isSprinting: this.lastIsSprinting,
      grounded: this.player.grounded,
      airVelY: this.player.vy,
      climbProgress: climbP,
      ladder: this.player.onLadder
        ? (() => {
            const lad = this.ladders.find((l) => l.id === this.player.ladderId);
            const mantling = Boolean(this.player.ladderMantling);
            const mountingDown = Boolean(this.player.ladderMountingDown);
            const mantleProgress = mantling
              ? Math.min(1, (this.player.ladderMantleTimer ?? 0) / LADDER_MANTLE_DURATION)
              : 0;
            const mountDownProgress = mountingDown
              ? Math.min(1, (this.player.ladderMountDownTimer ?? 0) / LADDER_MOUNT_DOWN_DURATION)
              : 0;
            const lPhase = this.player.ladderPhase ?? 0;
            const lSpeed = this.player.ladderSpeed ?? 0;
            const handsWorld = lad
              ? computeLadderHandWorldTargets(
                  this.player.y,
                  lad,
                  lPhase,
                  lSpeed,
                  mantling,
                  mantleProgress,
                  mountingDown,
                  mountDownProgress
                )
              : null;
            const feetWorld = lad
              ? computeLadderFootWorldTargets(
                  this.player.y,
                  lad,
                  lPhase,
                  lSpeed,
                  mantling,
                  mountingDown
                )
              : null;
            return {
              active: true,
              facingYaw: lad ? getLadderFacingYaw(lad) : undefined,
              phase: lPhase,
              speed: lSpeed,
              mantling,
              mantleProgress,
              mountingDown,
              mountDownProgress,
              leftHandWorld: handsWorld?.left ?? null,
              rightHandWorld: handsWorld?.right ?? null,
              leftFootWorld: feetWorld?.left ?? null,
              rightFootWorld: feetWorld?.right ?? null,
            };
          })()
        : null,
      swimming: this.playerSwimming
        ? {
            active: true,
            speedRatio: Math.min(1, horizSpd / 4.2),
            strokePhase: this.playerSwimPhase,
            divingUp: this.swimJumpingUp,
          }
        : null,
      attackProgress: atkP,
      attackSide: this.attackSide,
      reloadProgress: reloadP,
      weapon: this.weaponId,
      aiming: this.lastIsAiming,
      recoilKick: this.recoilKick * (1 - 0.65 * this.slideBlend),
      strafeInput: strafe,
      ragdoll: isRagdollNow
        ? {
            x: this.ragdoll.x,
            y: this.ragdoll.eyeY,
            z: this.ragdoll.z,
            yaw: this.player.yaw + this.ragdoll.camYawOffset,
            bodyPitch: this.ragdoll.bodyPitch,
            bodyRoll: this.ragdoll.bodyRoll,
            impactPulse: this.ragdoll.impactPulse,
            speed: Math.hypot(this.ragdoll.vx, this.ragdoll.vz),
            vy: this.ragdoll.vy,
          }
        : undefined,
    });

    if (this.shopView >= 0) this.applyShopIsolation();
    this.updateRenderBudget();
    this.renderer.render(this.scene, this.camera);
    this.renderCount += 1;
    if (this.renderCount >= 2 && this.texturesLoaded && this.assetsLoaded && document.body.dataset.rendered !== '1') {
      document.body.dataset.rendered = '1';
    }
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
      return;
    }
    if (this.isMobile) {
      const waitMs = Math.max(0, this.nextFrameAt - performance.now());
      if (waitMs > 6) {
        this.isTimeoutId = true;
        this.frameId = window.setTimeout(() => {
          if (this.disposed) return;
          this.isTimeoutId = false;
          this.frameId = requestAnimationFrame(this.tick);
        }, Math.floor(waitMs - 4));
        return;
      }
    }
    this.isTimeoutId = false;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.isTimeoutId = true;
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.isTimeoutId = true;
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.isTimeoutId = true;
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.isTimeoutId = true;
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimeoutId) {
      clearTimeout(this.frameId);
    } else {
      cancelAnimationFrame(this.frameId);
    }
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);

    this.characterRig76.dispose();
    for (const slot of this.policeOfficerSlots) {
      slot.rig?.dispose();
    }
    this.impactSystem.dispose();
    this.sharedDebrisGeo.dispose();
    this.sharedGlassMat.dispose();
    this.bulletHoleGeo.dispose();
    this.metalHoleTex.dispose();
    this.glassHoleTex.dispose();
    this.metalHoleMat.dispose();
    this.glassHoleMat.dispose();
    this.debrisCache.dispose();
    this.sharedDebrisMats.forEach((m) => m.dispose());
    this.wreckGroups.forEach((grp) => {
      for (const m of grp.mats) m.dispose();
    });
    this.wreckGroups.clear();
    this.fireTex.dispose();
    this.smokeTex.dispose();
    this.shockwaveTex.dispose();
    this.bloodPoolTex?.dispose();
    this.fireMesh.geometry.dispose();
    (this.fireMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.tracerMesh.geometry.dispose();
    (this.tracerMesh.material as THREE.Material).dispose();
    this.shockwaveMesh.geometry.dispose();
    (this.shockwaveMesh.material as THREE.Material).dispose();
    this.envTexture?.dispose();
    this.harbor.dispose();
    this.sound.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
