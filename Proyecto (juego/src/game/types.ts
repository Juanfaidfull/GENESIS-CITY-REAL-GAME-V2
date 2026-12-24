export type WeaponId =
  | 'fists'
  | 'bat'
  | 'crowbar'
  | 'pistol'
  | 'revolver'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'sniper';

export type FirearmId = 'pistol' | 'revolver' | 'smg' | 'shotgun' | 'rifle' | 'sniper';

export type GamePhase = 'title' | 'playing' | 'paused';

export type CameraMode =
  | 'first_person'
  | 'third_person_car'
  | 'third_person_plane'
  | 'third_person_heli'
  | 'third_person_boat';

export type VehicleMode = 'foot' | 'car' | 'plane' | 'heli' | 'boat';

export type TouchMode = 'auto' | 'always' | 'off';

export type CarKind =
  | 'tristar'
  | 'beatall'
  | 'landyroamer'
  | 'hilux'
  | 'police_car'
  | 'police_pickup';

export type AircraftKind =
  | 'light_plane'
  | 'eagle_plane'
  | 'com_plane_1'
  | 'com_plane_2'
  | 'com_plane_3'
  | 'heli_1'
  | 'heli_2';

export type BoatKind =
  | 'jetski'
  | 'speed_boat'
  | 'scout_boat'
  | 'fisher_boat'
  | 'wood_boat_1'
  | 'wood_boat_2'
  | 'kayak_1'
  | 'kayak_2';

export type PoliceVariant = 'car' | 'pickup';

export interface WeaponSpec {
  id: WeaponId;
  slot: number;
  name: string;
  shortLabel: string;
  role: string;
  range: number;
  damage: number;
  impulse: number;
  cooldown: number;
  isFirearm: boolean;
  automatic: boolean;
  magSize: number;
  reloadDuration: number;
  adsFov: number;
  pellets?: number;
  spread?: number;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  fists: {
    id: 'fists',
    slot: 1,
    name: 'Puños',
    shortLabel: 'PUÑOS',
    role: 'Golpe rápido · Empuje ligero',
    range: 2.3,
    damage: 22,
    impulse: 6.5,
    cooldown: 0.34,
    isFirearm: false,
    automatic: false,
    magSize: 0,
    reloadDuration: 0,
    adsFov: 72,
  },
  bat: {
    id: 'bat',
    slot: 2,
    name: 'Bate',
    shortLabel: 'BATE',
    role: 'Alcance medio · Alto impacto',
    range: 2.9,
    damage: 45,
    impulse: 13.5,
    cooldown: 0.56,
    isFirearm: false,
    automatic: false,
    magSize: 0,
    reloadDuration: 0,
    adsFov: 72,
  },
  crowbar: {
    id: 'crowbar',
    slot: 3,
    name: 'Palanca',
    shortLabel: 'PALANCA',
    role: 'Herramienta pesada · Demolición',
    range: 2.75,
    damage: 58,
    impulse: 15.0,
    cooldown: 0.62,
    isFirearm: false,
    automatic: false,
    magSize: 0,
    reloadDuration: 0,
    adsFov: 72,
  },
  pistol: {
    id: 'pistol',
    slot: 4,
    name: 'Pistola 9mm',
    shortLabel: 'PISTOLA',
    role: 'Semiautomática · Precisa',
    range: 85,
    damage: 38,
    impulse: 9.0,
    cooldown: 0.22,
    isFirearm: true,
    automatic: false,
    magSize: 15,
    reloadDuration: 1.15,
    adsFov: 56,
  },
  revolver: {
    id: 'revolver',
    slot: 5,
    name: 'Revólver .357',
    shortLabel: 'REVÓLVER',
    role: 'Alto calibre · Gran impacto',
    range: 92,
    damage: 74,
    impulse: 16.0,
    cooldown: 0.44,
    isFirearm: true,
    automatic: false,
    magSize: 6,
    reloadDuration: 1.35,
    adsFov: 54,
  },
  smg: {
    id: 'smg',
    slot: 6,
    name: 'Subfusil MP',
    shortLabel: 'SUBFUSIL',
    role: 'Ráfaga automática · Rápida',
    range: 70,
    damage: 22,
    impulse: 6.2,
    cooldown: 0.095,
    isFirearm: true,
    automatic: true,
    magSize: 28,
    reloadDuration: 1.3,
    adsFov: 58,
    spread: 0.016,
  },
  shotgun: {
    id: 'shotgun',
    slot: 7,
    name: 'Escopeta',
    shortLabel: 'ESCOPETA',
    role: 'Perdigones · Destroza carros',
    range: 48,
    damage: 20,
    impulse: 5.5,
    cooldown: 0.72,
    isFirearm: true,
    automatic: false,
    magSize: 6,
    reloadDuration: 1.45,
    adsFov: 60,
    pellets: 6,
    spread: 0.055,
  },
  rifle: {
    id: 'rifle',
    slot: 8,
    name: 'Rifle Asalto',
    shortLabel: 'RIFLE',
    role: 'Automático · Largo alcance',
    range: 115,
    damage: 34,
    impulse: 10.5,
    cooldown: 0.13,
    isFirearm: true,
    automatic: true,
    magSize: 24,
    reloadDuration: 1.35,
    adsFov: 49,
    spread: 0.008,
  },
  sniper: {
    id: 'sniper',
    slot: 9,
    name: 'Rifle Francotirador',
    shortLabel: 'FRANCOTIRADOR',
    role: 'Cerrojo .338 · Mira telescópica',
    range: 240,
    damage: 145,
    impulse: 28.0,
    cooldown: 1.05,
    isFirearm: true,
    automatic: false,
    magSize: 5,
    reloadDuration: 1.85,
    adsFov: 20,
    spread: 0.0008,
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'fists',
  'bat',
  'crowbar',
  'pistol',
  'revolver',
  'smg',
  'shotgun',
  'rifle',
  'sniper',
];

export const FIREARM_IDS: FirearmId[] = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper'];

export function isFirearmWeapon(id: WeaponId): id is FirearmId {
  return WEAPONS[id].isFirearm;
}

export interface StaticBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  climbable: boolean;
  isRamp?: boolean;
  rampAxis?: 'z+' | 'z-' | 'x+' | 'x-';
  rampLowY?: number;
  rampHighY?: number;
}

export type PropKind = 'barrel' | 'cardboard' | 'crate' | 'cone' | 'trashcan' | 'target' | 'mannequin';

export interface MannequinRagdollState {
  headPitch: number;
  headRoll: number;
  torsoTwist: number;
  armLPitch: number;
  armLRoll: number;
  armRPitch: number;
  armRRoll: number;
  legLPitch: number;
  legRPitch: number;
}

export interface PhysicsPropState {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  avx: number;
  avy: number;
  avz: number;
  halfW: number;
  halfH: number;
  halfD: number;
  mass: number;
  hp: number;
  maxHp: number;
  exploded: boolean;
  respawnTimer: number;
  hitFlash: number;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  ragdoll?: MannequinRagdollState;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBuffer: number;
  stamina: number;
  isClimbing: boolean;
  climbHangY?: number;
  climbGrabX?: number;
  climbGrabZ?: number;
  climbEdgeX?: number;
  climbEdgeY?: number;
  climbEdgeZ?: number;
  /** Colgado del borde: el cuerpo espera en el lip hasta empujar, saltar o soltarse. */
  climbHold?: boolean;
  climbHoldTime?: number;
  /** Tiempo (s) antes de poder volver a agarrar tras soltarse. */
  climbCooldown?: number;
  climbTimer: number;
  climbDuration: number;
  climbStartX: number;
  climbStartY: number;
  climbStartZ: number;
  climbEndX: number;
  climbEndY: number;
  climbEndZ: number;
  walkDistance: number;
  inCar: boolean;
  /** Deslizarse: estado del slide (opcional para que los tests viejos sigan compilando). */
  slideActive?: boolean;
  slideTimer?: number;
  slideSpeed?: number;
  slideDirX?: number;
  slideDirZ?: number;
  slideCooldown?: number;
  onLadder?: boolean;
  ladderId?: string | null;
  ladderPhase?: number;
  ladderSpeed?: number;
  ladderMantling?: boolean;
  ladderMantleTimer?: number;
  ladderMountingDown?: boolean;
  ladderMountDownTimer?: number;
}

export interface CarState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  grounded: boolean;
  airTime: number;
  yaw: number;
  speed: number;
  driftAngle: number;
  drifting: boolean;
  wasOnRamp: boolean;
  lastRampVy: number;
  steerAngle: number;
  wheelSpin: number;
  pitchTilt: number;
  rollTilt: number;
  airPitch: number;
  suspensionOffset: number;
  braking: boolean;
  headlightsOn: boolean;
  flatTires?: number; // 0..4 popped tires
  flatMask?: [boolean, boolean, boolean, boolean]; // [FL, FR, RL, RR]
  damageFactor?: number; // 0 (clean) .. 1 (heavily wrecked -> slower)
  tireBlowoutTimer?: number; // active blowout skid timer
  tireBlowoutDir?: number; // -1 left pull, +1 right pull
  burnActive?: boolean; // rolling/skidding/overturning while on fire
  burnSteer?: number; // erratic steering while burning in motion
  burnRollAngle?: number; // current chassis overturn roll (rad)
  burnRollRate?: number; // angular roll velocity while burning/flipping
  burnRollTarget?: number; // target roll angle if flipping over
  // Full 3D rigid-body rollover & collision angular dynamics
  yawRate?: number; // angular velocity around Y (rad/s) for PIT spins / corner clips
  pitchAngle?: number; // full 3D pitch angle (rad, uncapped for forward flips / endos)
  pitchRate?: number; // pitch angular velocity (rad/s)
  rollAngle?: number; // full 3D roll angle (rad, uncapped for barrel rolls)
  rollRate?: number; // roll angular velocity (rad/s)
  burnPitchTarget?: number; // target pitch angle if flipping end-over-end
  onRoof?: boolean; // true while inverted on roof/hood
  roofCrush?: number; // 0..1 accumulated vertical roof/pillar collapse from rollovers
  roofScrapeIntensity?: number; // 0..1 metal-on-asphalt scrape sparks this frame
  tireOscPhase?: number; // rhythmic thump phase from flat tire(s)
  flipCount?: number; // number of half-flips completed
  // Fitted 4-wheel ground support plane (eliminates floating on ramps & sloped edges)
  groundY?: number;
  groundPitch?: number;
  groundRoll?: number;
  // Per-vehicle physical footprint & independent 4-wheel suspension travel [FL, FR, RL, RR]
  wheelHalfW?: number;
  wheelHalfL?: number;
  wheelRadius?: number;
  bodyHalfW?: number;
  bodyHalfL?: number;
  bodyHalfH?: number;
  wheelOffsets?: [number, number, number, number];
  wheelLocals?: Array<[number, number]>;
  wheelYs?: [number, number, number, number];
  wheelTireHalfW?: number;
  // Driver: SF simcade driving state (continuous drift blend & critically-damped visual suspension)
  driftBlend?: number;
  pitchTiltVel?: number;
  rollTiltVel?: number;
  prevForwardVel?: number;
  /** Límite de velocidad propio del vehículo (m/s). Si falta, usa VEHICLE_TUNING.maxSpeed. */
  topSpeed?: number;
  /** 0..1 water fill ratio inside engine/cabin when submerged in deep water. */
  floodLevel?: number;
  /** True once engine has stalled/drowned in deep water (cannot drive or board). */
  flooded?: boolean;
}

export interface InputSnapshot {
  moveX: number; // -1 left, +1 right
  moveY: number; // +1 forward, -1 backward
  sprint: boolean;
  aimHeld: boolean;
  jumpJustPressed: boolean;
  slideJustPressed?: boolean;
  attackHeld: boolean;
  attackJustPressed: boolean;
  reloadJustPressed: boolean;
  interactJustPressed: boolean;
  hornHeld: boolean;
  handbrakeHeld: boolean;
}

export type PoliceWeaponId = 'pistol' | 'revolver' | 'smg' | 'shotgun' | 'rifle';

export interface RadarCarBlip {
  x: number;
  z: number;
  yaw: number;
  active: boolean;
}

export interface RadarPoliceCarBlip {
  x: number;
  z: number;
  yaw: number;
  variant: PoliceVariant;
}

export interface RadarPoliceOfficerBlip {
  x: number;
  z: number;
  crouched: boolean;
}

export interface RadarPoliceHeliBlip {
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  agl: number;
  rotorAngle: number;
  variant: 'bw' | 'blue' | 'black' | 'white_blue' | null;
}

export interface RadarBoatBlip {
  x: number;
  z: number;
  yaw: number;
  isPolice: boolean;
  active: boolean;
  sunk: boolean;
}

/** Lightweight read-only snapshot consumed by the HUD minimap (~20 FPS, never React state). */
export interface RadarSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  inCar: boolean;
  cars: RadarCarBlip[];
  boats: RadarBoatBlip[];
  policeActive: boolean;
  policeX: number;
  policeZ: number;
  policeYaw: number;
  policeCars: RadarPoliceCarBlip[];
  policeOfficers: RadarPoliceOfficerBlip[];
  wantedLevel: number;
  wantedEvading: boolean;
  policeSearchActive: boolean;
  policeSearchX: number;
  policeSearchZ: number;
  policeSearchRadius: number;
  policeHeli: RadarPoliceHeliBlip | null;
  policeHelis: RadarPoliceHeliBlip[];
  npcs: Array<{ x: number; z: number }>;
  wardrobe: { x: number; z: number };
  heli: { x: number; z: number; yaw: number; agl: number; rotorAngle: number; exploded: boolean; active: boolean };
  boxes: ReadonlyArray<StaticBox>;
}

export interface HudSnapshot {
  phase: GamePhase;
  /** Nadando en agua honda: se ocultan disparo, apuntar y recarga. */
  swimming: boolean;
  cameraMode: CameraMode;
  weaponId: WeaponId;
  ammo: number;
  magSize: number;
  reloading: boolean;
  aiming: boolean;
  stamina: number;
  carSpeedKmh: number;
  carAirborne: boolean;
  canEnterCar: boolean;
  canEnterHeli: boolean;
  canEnterBoat: boolean;
  boatSpeedKmh: number;
  boatAirborne: boolean;
  boatHpPct: number;
  boatDamageState: 'ok' | 'smoking' | 'critical' | 'burning' | 'sunk';
  activeBoatName: string;
  heliSpeedKmh: number;
  heliAltitudeM: number;
  heliRpmPct: number;
  heliEngineOn: boolean;
  heliHpPct: number;
  heliDamageState: 'ok' | 'smoking' | 'critical' | 'burning' | 'crashed';
  nearWardrobe: boolean;
  nearShop: boolean;
  owned: string;
  canClimb: boolean;
  wantedLevel: number;
  wantedEvading: boolean;
  policeActive: boolean;
  policeVariant: PoliceVariant | null;
  activePoliceCount: number;
  playerDamageFlash: number;
  activeCarName: string;
  contextPrompt: string | null;
  zoneName: string;
  hitsCount: number;
  explosionsCount: number;
  killFlash: number;
  muted: boolean;
  pointerLocked: boolean;
  playerElevation: number;
}
