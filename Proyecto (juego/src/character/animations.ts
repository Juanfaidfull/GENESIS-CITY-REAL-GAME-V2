import * as THREE from 'three';
import { getArmBasisAndStations } from './anatomy';
import { computeHandSkeletonKinematics, getJointPositions, HandSkeletonKinematics } from './rig';
import { Gender, HandPropId, HUMANOID_BONE_NAMES, HumanoidBoneName } from './types';

export type AnimationPresetId =
  | 'a_pose'
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'sit'
  | 'drive'
  | 'talk'
  | 'aim'
  | 'crouch'
  | 'interact'
  | 'hit_react'
  | 'death'
  | 'shoot_pistol'
  | 'shoot_rifle'
  | 'reload'
  | 'wounded_walk'
  | 'kneel_wounded'
  | 'hands_up'
  | 'kneel_hands_behind'
  | 'death_fall_forward'
  | 'death_fall_back'
  | 'dead_lying'
  | 'cover_high'
  | 'cover_peek'
  | 'takedown_stealth'
  | 'takedown_victim'
  | 'punch'
  | 'grab_enemy'
  | 'drag_body'
  | 'carry_briefcase'
  | 'smoke'
  | 'drink'
  | 'eat'
  | 'throw_item'
  | 'look_around_alert'
  | 'cower'
  | 'pray'
  | 'sit_car_passenger'
  | 'enter_vehicle'
  | 'exit_vehicle'
  | 'hostage_hold'
  | 'wake_up_bed'
  | 'drive_drift_steer'
  | 'bridge_leap_dive'
  | 'falling_flail'
  | 'tread_water_swim'
  | 'run_and_shoot'
  | 'psycho_taunt'
  | 'explosion_knockback'
  | 'hostage_victim_struggle'
  | 'hostage_hold_sync'
  | 'parkour_wall_climb'
  | 'parkour_vault'
  | 'parkour_rooftop_leap'
  | 'parkour_landing_roll'
  | 'parkour_wall_run'
  | 'crouch_walk'
  | 'sprint_panic'
  | 'slide_cover'
  | 'combat_dodge'
  | 'kick_door'
  | 'knife_slash'
  | 'block_guard'
  | 'push_door'
  | 'heal_ally'
  | 'handcuff_arrest'
  | 'cuffed_walk'
  | 'phone_call'
  | 'lean_wall_chill'
  | 'sit_typing'
  | 'swim_forward'
  | 'climb_ladder'
  | 'car_crash_impact'
  | 'crawl_wounded'
  | 'cough_choke'
  | 'use_binoculars'
  | 'flashlight_search'
  | 'police_radio_talk'
  | 'phone_text_walk'
  | 'cover_low_peek'
  | 'drive_boat_stand'
  | 'carry_crate'
  | 'work_repair_crouch'
  | 'point_command'
  | 'salute_military'
  | 'beg_mercy'
  | 'stumble_dizzy'
  | 'dance_club';

export interface AnimationPresetSpec {
  id: AnimationPresetId;
  label: string;
  description: string;
  duration: number;
  loop: boolean;
  clampAtEnd: boolean;
  blendIn: number;
  blendOut: number;
  compatibleProps: ReadonlyArray<HandPropId> | 'any';
  moveSpeedMps?: number;
}

const ALL_PROPS: ReadonlyArray<HandPropId> = [
  'none',
  'flashlight',
  'tactical',
  'phone',
  'pistol',
  'rifle',
  'shotgun',
  'knife',
  'briefcase',
  'cigarette',
  'binoculars',
  'bottle',
];

const FIREARMS: ReadonlyArray<HandPropId> = ['pistol', 'tactical', 'rifle', 'shotgun'];
const LONG_GUNS: ReadonlyArray<HandPropId> = ['rifle', 'shotgun', 'tactical'];

export const ANIMATION_PRESETS: ReadonlyArray<AnimationPresetSpec> = [
  {
    id: 'a_pose',
    label: 'A-Pose',
    description: 'Pose neutra de rig y exportación',
    duration: 1.0,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.15,
    compatibleProps: 'any',
  },
  {
    id: 'idle',
    label: 'Idle',
    description: 'Respiración natural y balanceo suave',
    duration: 3.2,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'walk',
    label: 'Caminar',
    description: 'Ciclo bípedo equilibrado con balanceo de brazos',
    duration: 1.05,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ALL_PROPS,
    moveSpeedMps: 1.65,
  },
  {
    id: 'run',
    label: 'Correr',
    description: 'Zancada atlética inclinada con impulso de brazos',
    duration: 0.68,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.15,
    blendOut: 0.18,
    compatibleProps: ALL_PROPS,
    moveSpeedMps: 4.8,
  },
  {
    id: 'jump',
    label: 'Saltar',
    description: 'Impulso, suspensión en el aire y aterrizaje suave',
    duration: 1.25,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.15,
    blendOut: 0.18,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'sit',
    label: 'Sentado',
    description: 'Postura sentada con piernas a 90° y manos apoyadas',
    duration: 2.8,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['none', 'phone', 'cigarette', 'bottle', 'pistol'],
  },
  {
    id: 'drive',
    label: 'Conducir',
    description: 'Asiento de vehículo con manos al volante y pedales',
    duration: 2.6,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none'],
  },
  {
    id: 'talk',
    label: 'Hablar',
    description: 'Gestos expresivos de diálogo y cadencia corporal natural',
    duration: 2.6,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none', 'phone', 'flashlight', 'cigarette', 'bottle', 'briefcase', 'pistol'],
  },
  {
    id: 'aim',
    label: 'Apuntar',
    description: 'Postura táctica estable apuntando al frente con apoyo',
    duration: 2.2,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.15,
    blendOut: 0.18,
    compatibleProps: [...FIREARMS, 'flashlight', 'binoculars'],
  },
  {
    id: 'crouch',
    label: 'Agachado',
    description: 'Sigilo y cobertura baja con rodillas flexionadas',
    duration: 2.4,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ALL_PROPS,
    moveSpeedMps: 1.35,
  },
  {
    id: 'interact',
    label: 'Interactuar',
    description: 'Alcance frontal de mano derecha para activar o tomar objetos',
    duration: 1.8,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.16,
    blendOut: 0.18,
    compatibleProps: ['none', 'phone', 'flashlight', 'briefcase', 'knife'],
  },
  {
    id: 'hit_react',
    label: 'Impacto',
    description: 'Retroceso físico y torsión de torso tras recibir un disparo o herida',
    duration: 0.45,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.18,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'death',
    label: 'Muerte',
    description: 'Desplome y caída completa al suelo en estado abatido',
    duration: 0.95,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.16,
    blendOut: 0.22,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'shoot_pistol',
    label: 'Disparo Pistola',
    description: 'Retroceso seco de muñeca y hombro tras disparo de arma corta',
    duration: 0.35,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.16,
    compatibleProps: ['pistol', 'tactical', 'none'],
  },
  {
    id: 'shoot_rifle',
    label: 'Disparo Rifle',
    description: 'Retroceso a dos manos en culata para rifle o escopeta',
    duration: 0.30,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.16,
    compatibleProps: LONG_GUNS,
  },
  {
    id: 'reload',
    label: 'Recargar',
    description: 'Cambio de cargador coordinado con mano izquierda y cerrojo',
    duration: 1.6,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: FIREARMS,
  },
  {
    id: 'wounded_walk',
    label: 'Caminar Herido',
    description: 'Cojera asimétrica sujetando herida costal o abdominal',
    duration: 1.35,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['none', 'pistol', 'knife', 'phone'],
    moveSpeedMps: 1.2,
  },
  {
    id: 'kneel_wounded',
    label: 'Arrodillado Herido',
    description: 'Rodilla en tierra sujetando herida con respiración agitada',
    duration: 2.2,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['none', 'pistol', 'knife'],
  },
  {
    id: 'hands_up',
    label: 'Manos Arriba',
    description: 'Rendición con brazos elevados y tensión corporal',
    duration: 2.4,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none'],
  },
  {
    id: 'kneel_hands_behind',
    label: 'Rehén Arrodillado',
    description: 'De rodillas con manos tras la nuca en estado de captura',
    duration: 2.6,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['none'],
  },
  {
    id: 'death_fall_forward',
    label: 'Caída Frontal',
    description: 'Desplome hacia adelante boca abajo hasta quedar inmóvil',
    duration: 1.4,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.16,
    blendOut: 0.24,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'death_fall_back',
    label: 'Caída Espaldas',
    description: 'Retroceso letal y caída de espaldas sobre el pavimento',
    duration: 1.5,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.16,
    blendOut: 0.24,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'dead_lying',
    label: 'Cadáver en Suelo',
    description: 'Cuerpo inerte tendido sobre el suelo persistente entre planos',
    duration: 2.0,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['none', 'pistol', 'knife'],
  },
  {
    id: 'cover_high',
    label: 'Cobertura Alta',
    description: 'Pegado a muro o columna en guardia táctica vertical',
    duration: 2.4,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: [...FIREARMS, 'flashlight', 'none'],
  },
  {
    id: 'cover_peek',
    label: 'Asomar Cobertura',
    description: 'Inclinación lateral desde cobertura para apuntar y regresar',
    duration: 1.0,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.16,
    compatibleProps: [...FIREARMS, 'binoculars', 'none'],
  },
  {
    id: 'takedown_stealth',
    label: 'Neutralizar Sigilo',
    description: 'Ejecución sigilosa sincronizada desde la espalda del objetivo',
    duration: 2.2,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.16,
    blendOut: 0.20,
    compatibleProps: ['none', 'knife', 'pistol'],
  },
  {
    id: 'takedown_victim',
    label: 'Víctima Sigilo',
    description: 'Reacción sincronizada de víctima neutralizada por la espalda',
    duration: 2.2,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.16,
    blendOut: 0.22,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'punch',
    label: 'Golpe Cuerpo',
    description: 'Combo 1-2 de puñetazos rectos al frente con guardia alterna y rotación de cadera',
    duration: 1.15,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.16,
    compatibleProps: ['none', 'knife', 'pistol'],
  },
  {
    id: 'grab_enemy',
    label: 'Agarrar Enemigo',
    description: 'Sujeción frontal de cuello o solapas para intimidar',
    duration: 1.0,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.16,
    blendOut: 0.18,
    compatibleProps: ['none', 'pistol', 'knife'],
  },
  {
    id: 'drag_body',
    label: 'Arrastrar Cuerpo',
    description: 'Desplazamiento lento hacia atrás arrastrando un peso',
    duration: 1.2,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none'],
    moveSpeedMps: 1.4,
  },
  {
    id: 'carry_briefcase',
    label: 'Llevar Maletín',
    description: 'Marcha firme sosteniendo maletín junto al costado',
    duration: 1.1,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['briefcase', 'none'],
    moveSpeedMps: 1.5,
  },
  {
    id: 'smoke',
    label: 'Fumar',
    description: 'Calada pausada llevando el cigarrillo al rostro y exhalación',
    duration: 3.0,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['cigarette', 'none'],
  },
  {
    id: 'drink',
    label: 'Beber',
    description: 'Trago inclinando botella hacia atrás y retorno',
    duration: 2.5,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['bottle', 'none'],
  },
  {
    id: 'eat',
    label: 'Comer',
    description: 'Llevar ambas manos a la boca como sosteniendo comida',
    duration: 2.5,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none', 'cigarette', 'bottle'],
  },
  {
    id: 'throw_item',
    label: 'Lanzar Objeto',
    description: 'Impulso amplio de brazo derecho para arrojar granada o botella',
    duration: 0.7,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.18,
    compatibleProps: ['bottle', 'knife', 'none', 'phone'],
  },
  {
    id: 'look_around_alert',
    label: 'Vigilar Alerta',
    description: 'Escaneo tenso izquierda-derecha buscando amenazas',
    duration: 2.0,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'cower',
    label: 'Acobardarse',
    description: 'Cobertura baja protegiendo rostro y cabeza con miedo',
    duration: 2.0,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none', 'phone'],
  },
  {
    id: 'pray',
    label: 'Rezar',
    description: 'Manos juntas frente al pecho con cabeza inclinada',
    duration: 2.8,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['none'],
  },
  {
    id: 'sit_car_passenger',
    label: 'Pasajero Auto',
    description: 'Sentado como copiloto con brazos relajados',
    duration: 2.6,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none', 'phone', 'pistol', 'rifle', 'briefcase', 'cigarette'],
  },
  {
    id: 'enter_vehicle',
    label: 'Subir Vehículo',
    description: 'Paso lateral, flexión de acceso y acomodo en asiento',
    duration: 1.2,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'exit_vehicle',
    label: 'Bajar Vehículo',
    description: 'Giro desde asiento y puesta en pie junto a puerta',
    duration: 1.2,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'hostage_hold',
    label: 'Tomar Rehén',
    description: 'Sujeción de rehén como escudo humano apuntando con arma corta',
    duration: 2.6,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['pistol', 'tactical', 'knife', 'none'],
  },
  {
    id: 'wake_up_bed',
    label: 'Despertar en Cama',
    description: 'Despertar tendido en colchón a 0.50m, giro lateral, incorporación y puesta en pie neutra',
    duration: 4.25,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['none', 'phone'],
  },
  {
    id: 'drive_drift_steer',
    label: 'Conducción Derrape',
    description: 'Giro brusco de volante en contravolante e inclinación corporal por fuerza G en derrape',
    duration: 2.2,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.16,
    blendOut: 0.18,
    compatibleProps: ['none'],
  },
  {
    id: 'bridge_leap_dive',
    label: 'Salto del Puente',
    description: 'Retroceso desde rendición, impulso sobre baranda y clavado hacia el vacío sobre el agua',
    duration: 1.85,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.18,
    compatibleProps: ['none'],
  },
  {
    id: 'falling_flail',
    label: 'Caída al Vacío',
    description: 'Descenso en caída libre agitando brazos y piernas antes de impactar el agua',
    duration: 1.4,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.16,
    blendOut: 0.18,
    compatibleProps: ['none'],
  },
  {
    id: 'tread_water_swim',
    label: 'Nado en Agua',
    description: 'Braceo y patada constante en superficie tras caer al agua',
    duration: 1.6,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none'],
  },
  {
    id: 'run_and_shoot',
    label: 'Correr y Disparar',
    description: 'Carrera atlética a máxima velocidad manteniendo el arma apuntando al objetivo',
    duration: 0.68,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.14,
    blendOut: 0.16,
    compatibleProps: [...FIREARMS, 'flashlight', 'none'],
    moveSpeedMps: 4.4,
  },
  {
    id: 'psycho_taunt',
    label: 'Burla Psicópata',
    description: 'Pose desquiciada con brazos abiertos y cabeza atrás riendo en medio del caos',
    duration: 2.4,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none', 'pistol', 'knife', 'rifle'],
  },
  {
    id: 'explosion_knockback',
    label: 'Onda Expansiva',
    description: 'Proyección violenta hacia atrás por explosión vehicular hasta quedar abatido en el suelo',
    duration: 1.5,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.12,
    blendOut: 0.22,
    compatibleProps: ALL_PROPS,
  },
  {
    id: 'hostage_victim_struggle',
    label: 'Rehén Forcejeando',
    description: 'Víctima de pie sujeta del cuello intentando apartar el brazo del captor con pánico',
    duration: 2.4,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none'],
  },
  {
    id: 'hostage_hold_sync',
    label: 'Tomar Rehén (Sinc.)',
    description: 'Sujeción sincronizada al cuello de la víctima femenina mientras apunta al frente',
    duration: 2.6,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['pistol', 'tactical', 'knife', 'none'],
  },
  {
    id: 'parkour_wall_climb',
    label: 'Escalar Muro',
    description: 'Impulso vertical contra pared, agarre de cornisa, tracción y subida sobre el techo',
    duration: 1.75,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.14,
    blendOut: 0.16,
    compatibleProps: ['none'],
  },
  {
    id: 'parkour_vault',
    label: 'Salto de Obstáculo',
    description: 'Paso veloz apoyando una mano sobre murete o baranda con recogida lateral de piernas',
    duration: 1.1,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.12,
    blendOut: 0.15,
    compatibleProps: ['none'],
  },
  {
    id: 'parkour_rooftop_leap',
    label: 'Salto Entre Techos',
    description: 'Impulso largo horizontal en el aire cruzando un vacío entre azoteas',
    duration: 1.3,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.12,
    blendOut: 0.15,
    compatibleProps: ['none'],
  },
  {
    id: 'parkour_landing_roll',
    label: 'Rodada Aterrizaje',
    description: 'Voltereta de amortiguación sobre el hombro al caer desde altura para enlazar carrera',
    duration: 1.15,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.12,
    blendOut: 0.15,
    compatibleProps: ['none'],
  },
  {
    id: 'parkour_wall_run',
    label: 'Correr por Pared',
    description: 'Carrera lateral inclinada apoyando zancadas sobre muro vertical',
    duration: 1.4,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.14,
    blendOut: 0.16,
    compatibleProps: ['none'],
    moveSpeedMps: 5.0,
  },
  {
    id: 'crouch_walk',
    label: 'Sigilo Agachado',
    description: 'Avance sigiloso en cuclillas manteniendo perfil bajo y paso fluido',
    duration: 1.15,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.16,
    blendOut: 0.16,
    compatibleProps: ALL_PROPS,
    moveSpeedMps: 1.55,
  },
  {
    id: 'sprint_panic',
    label: 'Huir en Pánico',
    description: 'Carrera desesperada mirando hacia atrás con hombros tensos',
    duration: 0.58,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.14,
    blendOut: 0.16,
    compatibleProps: ['none', 'phone', 'flashlight', 'pistol', 'knife'],
    moveSpeedMps: 5.4,
  },
  {
    id: 'slide_cover',
    label: 'Deslizar Cobertura',
    description: 'Deslizamiento rasante tipo béisbol hacia cobertura baja con pierna recogida',
    duration: 1.15,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.14,
    blendOut: 0.16,
    compatibleProps: [...FIREARMS, 'flashlight', 'none'],
    moveSpeedMps: 3.5,
  },
  {
    id: 'combat_dodge',
    label: 'Esquive Táctico',
    description: 'Desplazamiento lateral explosivo para evadir fuego o golpes',
    duration: 0.72,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.12,
    blendOut: 0.15,
    compatibleProps: [...FIREARMS, 'knife', 'flashlight', 'none'],
    moveSpeedMps: 4.2,
  },
  {
    id: 'kick_door',
    label: 'Patada Puerta',
    description: 'Patada frontal de irrupción con cámara de rodilla e impulso de cadera',
    duration: 0.95,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.12,
    blendOut: 0.16,
    compatibleProps: [...FIREARMS, 'flashlight', 'none'],
  },
  {
    id: 'knife_slash',
    label: 'Corte Cuchillo',
    description: 'Tajo diagonal frontal con rotación de torso y guardia izquierda',
    duration: 0.85,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.12,
    blendOut: 0.16,
    compatibleProps: ['knife', 'none'],
  },
  {
    id: 'block_guard',
    label: 'Guardia Bloqueo',
    description: 'Guardia cerrada cubriendo rostro y costillas con balanceo defensivo',
    duration: 1.80,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.16,
    blendOut: 0.16,
    compatibleProps: ['none', 'knife'],
  },
  {
    id: 'push_door',
    label: 'Empujar Puerta',
    description: 'Empuje pesado a dos manos apoyando todo el peso corporal al frente',
    duration: 1.25,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.14,
    blendOut: 0.18,
    compatibleProps: ['none'],
  },
  {
    id: 'heal_ally',
    label: 'Curar Aliado',
    description: 'Arrodillado vendando y asistiendo a un compañero herido en el suelo',
    duration: 2.60,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none'],
  },
  {
    id: 'handcuff_arrest',
    label: 'Esposar Detenido',
    description: 'Inclinación policial sujetando y cerrando esposas al frente',
    duration: 1.60,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.16,
    blendOut: 0.18,
    compatibleProps: ['none'],
  },
  {
    id: 'cuffed_walk',
    label: 'Caminar Esposado',
    description: 'Paso corto restringido con ambas muñecas sujetas detrás de la espalda',
    duration: 1.25,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none'],
    moveSpeedMps: 1.15,
  },
  {
    id: 'phone_call',
    label: 'Llamada Móvil',
    description: 'Conversación de pie sosteniendo el teléfono pegado al oído derecho',
    duration: 3.00,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['phone', 'none'],
  },
  {
    id: 'lean_wall_chill',
    label: 'Recostado Pared',
    description: 'Postura relajada recostada en muro o vehículo con brazos cruzados',
    duration: 3.20,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.22,
    blendOut: 0.22,
    compatibleProps: ['none', 'cigarette', 'phone', 'bottle'],
  },
  {
    id: 'sit_typing',
    label: 'Sentado Escribiendo',
    description: 'Sentado en escritorio tecleando con ambas manos en consola',
    duration: 2.20,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none'],
  },
  {
    id: 'swim_forward',
    label: 'Nadar Avanzando',
    description: 'Nado estilo crol boca abajo con brazada alterna, respiración lateral y patada',
    duration: 1.30,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none'],
    moveSpeedMps: 1.8,
  },
  {
    id: 'climb_ladder',
    label: 'Subir Escalera',
    description: 'Ascenso vertical peldaño a peldaño alternando brazos y rodillas',
    duration: 1.20,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.16,
    blendOut: 0.18,
    compatibleProps: ['none'],
    moveSpeedMps: 1.4,
  },
  {
    id: 'car_crash_impact',
    label: 'Impacto Vehicular',
    description: 'Latigazo cervical violento sentado al sufrir colisión frontal en vehículo',
    duration: 1.10,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.12,
    blendOut: 0.20,
    compatibleProps: ['none'],
  },
  {
    id: 'crawl_wounded',
    label: 'Arrastrarse Herido',
    description: 'Arrastre boca abajo herido avanzando con codos y tirón asimétrico de pierna',
    duration: 1.40,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none', 'pistol'],
    moveSpeedMps: 0.75,
  },
  {
    id: 'cough_choke',
    label: 'Toser / Asfixia',
    description: 'Espasmos de tos cubriendo boca por humo, gas o asfixia',
    duration: 1.80,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none'],
  },
  {
    id: 'use_binoculars',
    label: 'Usar Binoculares',
    description: 'Observación a dos manos al nivel de los ojos con paneo horizontal estable',
    duration: 2.60,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['binoculars', 'none'],
  },
  {
    id: 'flashlight_search',
    label: 'Buscar Linterna',
    description: 'Barrido táctico en penumbra alzando la linterna y escaneando el entorno',
    duration: 2.40,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['flashlight', 'pistol', 'none'],
  },
  {
    id: 'police_radio_talk',
    label: 'Radio Policial',
    description: 'Mano izquierda al micrófono de solapa comunicando por frecuencia policial',
    duration: 2.40,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none', 'pistol', 'flashlight'],
  },
  {
    id: 'phone_text_walk',
    label: 'Caminar Texteo',
    description: 'Caminata urbana mirando y escribiendo en la pantalla del teléfono',
    duration: 1.15,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['phone', 'none'],
    moveSpeedMps: 1.25,
  },
  {
    id: 'cover_low_peek',
    label: 'Asomar Bajo Muro',
    description: 'Agachado tras barrera baja que se incorpora verticalmente para apuntar y cubre',
    duration: 1.60,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.16,
    compatibleProps: [...FIREARMS, 'binoculars', 'none'],
  },
  {
    id: 'drive_boat_stand',
    label: 'Pilotar Lancha',
    description: 'De pie al timón absorbiendo cabeceo y balanceo de oleaje marino',
    duration: 2.20,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none'],
  },
  {
    id: 'carry_crate',
    label: 'Cargar Caja',
    description: 'Marcha pesada cargando caja al frente con ambas manos y contrapeso lumbar',
    duration: 1.15,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none'],
    moveSpeedMps: 1.3,
  },
  {
    id: 'work_repair_crouch',
    label: 'Reparar Agachado',
    description: 'Mecánico u obrero agachado ajustando panel o motor con herramientas',
    duration: 2.20,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none', 'flashlight'],
  },
  {
    id: 'point_command',
    label: 'Señalar Orden',
    description: 'Gesto táctico extendiendo brazo izquierdo al frente para marcar objetivo',
    duration: 1.10,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.14,
    blendOut: 0.16,
    compatibleProps: [...FIREARMS, 'flashlight', 'none'],
  },
  {
    id: 'salute_military',
    label: 'Saludo Militar',
    description: 'Cuadrarse firme llevando mano derecha a la sien en saludo marcial',
    duration: 1.50,
    loop: false,
    clampAtEnd: true,
    blendIn: 0.15,
    blendOut: 0.18,
    compatibleProps: ['none', 'pistol'],
  },
  {
    id: 'beg_mercy',
    label: 'Suplicar Piedad',
    description: 'De rodillas implorando clemencia con palmas juntas frente al pecho',
    duration: 2.20,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.20,
    blendOut: 0.20,
    compatibleProps: ['none'],
  },
  {
    id: 'stumble_dizzy',
    label: 'Tambalear Mareado',
    description: 'Paso errático y desorientado tras explosión, golpe o embriaguez',
    duration: 1.60,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none', 'bottle'],
    moveSpeedMps: 0.9,
  },
  {
    id: 'dance_club',
    label: 'Baile Club',
    description: 'Movimiento rítmico de hombros, cadera y brazos al compás musical',
    duration: 1.60,
    loop: true,
    clampAtEnd: false,
    blendIn: 0.18,
    blendOut: 0.18,
    compatibleProps: ['none', 'bottle', 'phone'],
  },
];

export const ANIMATION_PRESET_MAP: Record<AnimationPresetId, AnimationPresetSpec> =
  ANIMATION_PRESETS.reduce(
    (acc, spec) => {
      acc[spec.id] = spec;
      return acc;
    },
    {} as Record<AnimationPresetId, AnimationPresetSpec>,
  );

export function isDeathAnimation(animId: AnimationPresetId): boolean {
  return (
    animId === 'death' ||
    animId === 'death_fall_forward' ||
    animId === 'death_fall_back' ||
    animId === 'dead_lying'
  );
}

export interface EvaluatedBonePose {
  hipsOffset: [number, number, number];
  rotations: Partial<Record<HumanoidBoneName, [number, number, number]>>;
  axialRolls?: Partial<Record<'LeftLowerArm' | 'RightLowerArm' | 'LeftHand' | 'RightHand', number>>;
  axialTwists?: Partial<Record<
    | 'LeftUpperArmTwist'
    | 'RightUpperArmTwist'
    | 'LeftLowerArmTwist'
    | 'RightLowerArmTwist'
    | 'LeftUpperLegTwist'
    | 'RightUpperLegTwist'
    | 'LeftLowerLegTwist'
    | 'RightLowerLegTwist',
    number
  >>;
  quaternionOverrides?: Partial<Record<HumanoidBoneName, [number, number, number, number]>>;
}

type AxialRollBoneName = 'LeftLowerArm' | 'RightLowerArm' | 'LeftHand' | 'RightHand';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export type WeaponReloadClass = 'handgun' | 'rifle' | 'shotgun';

export function classifyWeaponPropForReload(propId: HandPropId): WeaponReloadClass {
  if (propId === 'rifle') return 'rifle';
  if (propId === 'shotgun') return 'shotgun';
  return 'handgun';
}

interface WakeKeyframeRaw {
  t: number;
  hipsOffset: [number, number, number];
  hipsQuat: THREE.Quaternion;
  euler: Partial<Record<HumanoidBoneName, [number, number, number]>>;
  axialRolls?: Partial<Record<AxialRollBoneName, number>>;
}

const WAKE_BONE_KEYS: ReadonlyArray<HumanoidBoneName> = [
  'Hips',
  'Spine',
  'Chest',
  'UpperChest',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftUpperArm',
  'LeftLowerArm',
  'LeftHand',
  'RightShoulder',
  'RightUpperArm',
  'RightLowerArm',
  'RightHand',
  'LeftUpperLeg',
  'LeftLowerLeg',
  'LeftFoot',
  'LeftToes',
  'RightUpperLeg',
  'RightLowerLeg',
  'RightFoot',
  'RightToes',
];

function makeWorldBedHipsQuat(
  yawWorldY: number,
  sideRollWorldZ: number,
  pitchFromVerticalX: number,
): THREE.Quaternion {
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawWorldY);
  const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sideRollWorldZ);
  const qPitch = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    pitchFromVerticalX,
  );
  return qYaw.multiply(qRoll).multiply(qPitch).normalize();
}

function quatLogUnit(q: THREE.Quaternion): THREE.Vector3 {
  const wClamped = Math.max(-1, Math.min(1, q.w));
  const sinHalf = Math.hypot(q.x, q.y, q.z);
  if (sinHalf < 1e-7) {
    return new THREE.Vector3(q.x, q.y, q.z);
  }
  const halfAngle = Math.atan2(sinHalf, wClamped);
  const s = halfAngle / sinHalf;
  return new THREE.Vector3(q.x * s, q.y * s, q.z * s);
}

function quatExpVec(v: THREE.Vector3): THREE.Quaternion {
  const halfAngle = v.length();
  if (halfAngle < 1e-7) {
    return new THREE.Quaternion(v.x, v.y, v.z, 1).normalize();
  }
  const s = Math.sin(halfAngle) / halfAngle;
  return new THREE.Quaternion(v.x * s, v.y * s, v.z * s, Math.cos(halfAngle)).normalize();
}

function monotoneScalarSlope(
  vPrev: number,
  vNext: number,
  hPrev: number,
  hNext: number,
): number {
  if (vPrev * vNext <= 0 || Math.abs(vPrev) < 1e-9 || Math.abs(vNext) < 1e-9) {
    return 0;
  }
  const w1 = 2 * hNext + hPrev;
  const w2 = hNext + 2 * hPrev;
  return (w1 + w2) / (w1 / vPrev + w2 / vNext);
}

function buildWakeKeyframes(gender: Gender): {
  frames: WakeKeyframeRaw[];
  quats: Array<Record<HumanoidBoneName, THREE.Quaternion>>;
  quatTangents: Array<Record<HumanoidBoneName, THREE.Vector3>>;
  hipsTangents: Array<[number, number, number]>;
} {
  const isF = gender === 'female';
  const j = getJointPositions(gender);
  const armIdle = isF ? 0.45 : 0.42;
  const armSit = isF ? 0.48 : 0.44;
  const stanceOut = isF ? 0.025 : 0.045;
  const bedHipY = 0.628 - j.hipY;
  const sitHipY = 0.585 - j.hipY;
  const weightShiftHipY = 0.560 - j.hipY;
  const standPrepHipY = 0.618 - j.hipY;

  const idleRef = evaluateAnimationPose(gender, 'idle', 0, 'none');
  const idleHipsQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(...(idleRef.rotations.Hips ?? [0, 0, 0]), 'YXZ'),
  );

  // Leg FK grounding helper for standing phases (t >= 2.86) so feet plant accurately at y = +0.002 m
  const computeGroundedHipOffset = (
    hipsQ: THREE.Quaternion,
    upperEuler: [number, number, number],
    lowerEuler: [number, number, number],
    footEuler: [number, number, number],
  ): [number, number] => {
    const qU = new THREE.Quaternion().setFromEuler(new THREE.Euler(...upperEuler, 'YXZ'));
    const qL = new THREE.Quaternion().setFromEuler(new THREE.Euler(...lowerEuler, 'YXZ'));
    const qF = new THREE.Quaternion().setFromEuler(new THREE.Euler(...footEuler, 'YXZ'));
    const mH = new THREE.Matrix4().compose(new THREE.Vector3(0, j.hipY, 0), hipsQ, new THREE.Vector3(1, 1, 1));
    const mU = new THREE.Matrix4().multiplyMatrices(
      mH,
      new THREE.Matrix4().compose(new THREE.Vector3(j.hipX, -0.02, 0), qU, new THREE.Vector3(1, 1, 1)),
    );
    const mL = new THREE.Matrix4().multiplyMatrices(
      mU,
      new THREE.Matrix4().compose(
        new THREE.Vector3(j.kneeX - j.hipX, j.kneeY - (j.hipY - 0.02), j.kneeZ),
        qL,
        new THREE.Vector3(1, 1, 1),
      ),
    );
    const mF = new THREE.Matrix4().multiplyMatrices(
      mL,
      new THREE.Matrix4().compose(
        new THREE.Vector3(j.ankleX - j.kneeX, j.ankleY - j.kneeY, j.ankleZ - j.kneeZ),
        qF,
        new THREE.Vector3(1, 1, 1),
      ),
    );
    const heel = new THREE.Vector3(0, -j.ankleY + 0.002, -0.028).applyMatrix4(mF);
    const ball = new THREE.Vector3(0, -j.ankleY + 0.002, 0.085).applyMatrix4(mF);
    const ankle = new THREE.Vector3(0, 0, 0).applyMatrix4(mF);
    const minY = Math.min(heel.y, ball.y);
    return [0.0025 - minY, -0.006 - ankle.z];
  };

  const touchDownHips286 = makeWorldBedHipsQuat(0.02, 0.0, 0.14);
  const [dy286, dz286] = computeGroundedHipOffset(
    touchDownHips286,
    [-1.22, 0.03, stanceOut],
    [1.32, 0, 0],
    [-0.24, 0, 0],
  );
  const sitStandHips320 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, 0, 0, 'YXZ'));
  const [dy320, dz320] = computeGroundedHipOffset(
    sitStandHips320,
    [-1.08, 0.03, stanceOut],
    [1.26, 0, 0],
    [-0.42, 0, 0],
  );
  const sitStandHips355 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0, 0, 'YXZ'));
  const [dy355, dz355] = computeGroundedHipOffset(
    sitStandHips355,
    [-0.48, 0.03, stanceOut],
    [0.68, 0, 0],
    [-0.32, 0, 0],
  );
  const sitStandHips390 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03, 0, 0, 'YXZ'));
  const [dy390, dz390] = computeGroundedHipOffset(
    sitStandHips390,
    [-0.07, 0.03, stanceOut],
    [0.12, 0, 0],
    [-0.08, 0, 0],
  );
  const settleHips408 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.01, 0, 0, 'YXZ'));
  const [dy408, dz408] = computeGroundedHipOffset(
    settleHips408,
    [-0.025, 0.035, stanceOut],
    [0.05, 0, 0],
    [-0.03, 0, 0],
  );

  const frames: WakeKeyframeRaw[] = [
    // t = 0.00: Fase 1 Despertar start — supine on 0.50m mattress, head on pillow, arms resting flat beside ribs
    {
      t: 0.0,
      hipsOffset: [-0.36, bedHipY, -0.22],
      hipsQuat: makeWorldBedHipsQuat(0.0, 0.0, -1.53),
      euler: {
        Spine: [0.03, 0.0, 0.0],
        Chest: [0.02, 0.0, 0.0],
        UpperChest: [0.01, 0.0, 0.0],
        Neck: [0.10, 0.0, 0.0],
        Head: [0.12, 0.0, 0.0],
        LeftShoulder: [0, 0, -0.04],
        RightShoulder: [0, 0, 0.04],
        LeftUpperArm: [0.08, 0.02, -(armIdle - 0.10)],
        RightUpperArm: [0.08, -0.02, armIdle - 0.10],
        LeftLowerArm: [-0.14, 0, 0],
        RightLowerArm: [-0.14, 0, 0],
        LeftHand: [0.04, 0, 0],
        RightHand: [0.04, 0, 0],
        LeftUpperLeg: [0.02, 0.02, 0.04],
        RightUpperLeg: [0.02, -0.02, -0.04],
        LeftLowerLeg: [0.06, 0, 0],
        RightLowerLeg: [0.06, 0, 0],
        LeftFoot: [0.22, 0, 0],
        RightFoot: [0.22, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.30, RightLowerArm: 0.30, LeftHand: 0.12, RightHand: 0.12 },
    },
    // t = 0.42: Fase 1 Despertar peak — gentle inhale, head turns ~12 deg toward exit (+X), soft natural arm stir
    {
      t: 0.42,
      hipsOffset: [-0.36, bedHipY, -0.22],
      hipsQuat: makeWorldBedHipsQuat(0.02, -0.04, -1.53),
      euler: {
        Spine: [0.01, 0.02, 0.0],
        Chest: [-0.035, 0.025, 0.0],
        UpperChest: [-0.035, 0.025, 0.0],
        Neck: [0.08, 0.09, -0.02],
        Head: [0.10, 0.14, -0.03],
        LeftShoulder: [0, 0.02, -0.03],
        RightShoulder: [0, 0, 0.04],
        LeftUpperArm: [-0.04, 0.07, -(armIdle + 0.08)],
        RightUpperArm: [0.06, -0.02, armIdle - 0.10],
        LeftLowerArm: [-0.40, -0.09, 0],
        RightLowerArm: [-0.16, 0.02, 0],
        LeftHand: [-0.02, 0, 0],
        RightHand: [0.04, 0, 0],
        LeftUpperLeg: [0.0, 0.02, 0.04],
        RightUpperLeg: [-0.04, -0.02, -0.03],
        LeftLowerLeg: [0.07, 0, 0],
        RightLowerLeg: [0.12, 0, 0],
        LeftFoot: [0.20, 0, 0],
        RightFoot: [0.20, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.34, RightLowerArm: 0.30, LeftHand: 0.14, RightHand: 0.12 },
    },
    // t = 0.80: Fase 1 end / Fase 2 Giro initiation — exhale, right leg bends first, right arm reaches across toward mattress
    {
      t: 0.80,
      hipsOffset: [-0.34, bedHipY + 0.008, -0.20],
      hipsQuat: makeWorldBedHipsQuat(0.10, -0.24, -1.48),
      euler: {
        Spine: [0.05, 0.06, 0.02],
        Chest: [0.04, 0.05, 0.02],
        UpperChest: [0.02, 0.04, 0.01],
        Neck: [0.09, 0.11, -0.03],
        Head: [0.11, 0.15, -0.04],
        LeftShoulder: [0, 0.04, -0.04],
        RightShoulder: [0, 0.10, 0.04],
        LeftUpperArm: [-0.06, -0.04, -(armIdle - 0.08)],
        RightUpperArm: [-0.26, 0.14, armIdle + 0.14],
        LeftLowerArm: [-0.46, -0.10, 0],
        RightLowerArm: [-0.42, 0.12, 0],
        LeftHand: [0.08, 0, 0],
        RightHand: [0.08, 0.04, 0],
        LeftUpperLeg: [-0.14, 0.02, 0.04],
        RightUpperLeg: [-0.28, 0.03, 0.0],
        LeftLowerLeg: [0.28, 0, 0],
        RightLowerLeg: [0.46, 0, 0],
        LeftFoot: [0.16, 0, 0],
        RightFoot: [0.14, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.46, RightLowerArm: 0.44, LeftHand: 0.18, RightHand: 0.18 },
    },
    // t = 1.24: Fase 2 Giro mid — lying on left hip/shoulder on mattress, knees resting together on bed, left forearm & right palm planted
    {
      t: 1.24,
      hipsOffset: [-0.26, bedHipY + 0.062, -0.16],
      hipsQuat: makeWorldBedHipsQuat(0.30, -0.96, -1.30),
      euler: {
        Spine: [0.08, 0.12, 0.04],
        Chest: [0.08, 0.14, 0.04],
        UpperChest: [0.05, 0.10, 0.03],
        Neck: [0.10, 0.10, -0.04],
        Head: [0.12, 0.12, -0.05],
        LeftShoulder: [0, 0.04, 0.02],
        RightShoulder: [0, 0.18, 0.06],
        LeftUpperArm: [-0.54, -0.18, -(armSit - 0.04)],
        RightUpperArm: [-0.68, 0.22, 0.96],
        LeftLowerArm: [-0.90, -0.20, 0],
        RightLowerArm: [-0.56, 0.16, 0],
        LeftHand: [0.18, -0.06, 0],
        RightHand: [0.22, 0.08, 0],
        LeftUpperLeg: [-0.62, 0.04, 0.04],
        RightUpperLeg: [-0.66, 0.04, 0.0],
        LeftLowerLeg: [0.94, 0, 0],
        RightLowerLeg: [1.00, 0, 0],
        LeftFoot: [0.12, 0, 0],
        RightFoot: [0.12, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.66, RightLowerArm: 0.66, LeftHand: 0.24, RightHand: 0.24 },
    },
    // t = 1.60: Fase 2 end / Fase 3 start — arms braced firmly on mattress, thighs stay horizontal on bed (-0.98 + -0.60 = -1.58 rad) as shins clear edge
    {
      t: 1.60,
      hipsOffset: [-0.19, bedHipY + 0.026, -0.12],
      hipsQuat: makeWorldBedHipsQuat(0.32, -0.62, -0.98),
      euler: {
        Spine: [0.10, 0.10, 0.03],
        Chest: [0.10, 0.10, 0.03],
        UpperChest: [0.06, 0.08, 0.02],
        Neck: [0.10, 0.06, -0.04],
        Head: [0.12, 0.08, -0.04],
        LeftShoulder: [0, 0.04, -0.05],
        RightShoulder: [0, 0.16, 0.06],
        LeftUpperArm: [-0.38, -0.16, -(armSit - 0.14)],
        RightUpperArm: [-0.56, 0.18, 0.90],
        LeftLowerArm: [-0.94, -0.22, 0],
        RightLowerArm: [-0.60, 0.18, 0],
        LeftHand: [0.22, -0.06, 0],
        RightHand: [0.24, 0.08, 0],
        LeftUpperLeg: [-0.60, 0.04, 0.04],
        RightUpperLeg: [-0.62, 0.02, -0.01],
        LeftLowerLeg: [1.14, 0, 0],
        RightLowerLeg: [1.16, 0, 0],
        LeftFoot: [0.10, 0, 0],
        RightFoot: [0.10, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.70, RightLowerArm: 0.68, LeftHand: 0.26, RightHand: 0.24 },
    },
    // t = 1.78: Fase 3 Anticipación — subtle sink into left forearm & right palm before push-off, thighs resting along mattress
    {
      t: 1.78,
      hipsOffset: [-0.17, bedHipY + 0.020, -0.13],
      hipsQuat: makeWorldBedHipsQuat(0.28, -0.52, -1.04),
      euler: {
        Spine: [0.08, 0.08, 0.02],
        Chest: [0.08, 0.08, 0.02],
        UpperChest: [0.05, 0.06, 0.02],
        Neck: [0.11, 0.04, -0.03],
        Head: [0.14, 0.05, -0.03],
        LeftShoulder: [0, 0.04, -0.05],
        RightShoulder: [0, 0.16, 0.06],
        LeftUpperArm: [-0.34, -0.14, -(armSit - 0.14)],
        RightUpperArm: [-0.52, 0.18, 0.86],
        LeftLowerArm: [-1.04, -0.22, 0],
        RightLowerArm: [-0.70, 0.18, 0],
        LeftHand: [0.24, -0.06, 0],
        RightHand: [0.26, 0.08, 0],
        LeftUpperLeg: [-0.52, 0.04, 0.04],
        RightUpperLeg: [-0.54, 0.01, -0.02],
        LeftLowerLeg: [1.22, 0, 0],
        RightLowerLeg: [1.22, 0, 0],
        LeftFoot: [0.10, 0, 0],
        RightFoot: [0.10, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.70, RightLowerArm: 0.68, LeftHand: 0.26, RightHand: 0.24 },
    },
    // t = 2.08: Fase 3 Incorporación mid — torso pushes halfway upright while thighs remain horizontal on mattress & calves hang down off edge
    {
      t: 2.08,
      hipsOffset: [-0.11, sitHipY + 0.012, -0.10],
      hipsQuat: makeWorldBedHipsQuat(0.16, -0.20, -0.52),
      euler: {
        Spine: [0.06, 0.05, 0.01],
        Chest: [0.06, 0.05, 0.01],
        UpperChest: [0.04, 0.04, 0.01],
        Neck: [0.11, 0.05, -0.02],
        Head: [0.14, 0.06, -0.02],
        LeftShoulder: [0, 0.02, -0.04],
        RightShoulder: [0, 0.08, 0.05],
        LeftUpperArm: [-0.26, -0.10, -(armSit - 0.06)],
        RightUpperArm: [-0.36, 0.12, armSit + 0.18],
        LeftLowerArm: [-0.74, -0.18, 0],
        RightLowerArm: [-0.56, 0.16, 0],
        LeftHand: [0.16, -0.05, 0],
        RightHand: [0.18, 0.06, 0],
        LeftUpperLeg: [-1.02, 0.03, stanceOut - 0.005],
        RightUpperLeg: [-1.02, -0.02, -(stanceOut - 0.005)],
        LeftLowerLeg: [1.32, 0, 0],
        RightLowerLeg: [1.32, 0, 0],
        LeftFoot: [0.12, 0, 0],
        RightFoot: [0.12, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.62, RightLowerArm: 0.62, LeftHand: 0.22, RightHand: 0.22 },
    },
    // t = 2.38: Fase 3 Incorporación end — torso upright on bed edge, hands resting naturally on thighs/bed edge, slight head follow-through (~0.10s lag)
    {
      t: 2.38,
      hipsOffset: [-0.07, sitHipY, -0.08],
      hipsQuat: makeWorldBedHipsQuat(0.06, 0.0, -0.04),
      euler: {
        Spine: [0.04, 0.03, 0],
        Chest: [0.03, 0.02, 0],
        UpperChest: [0.02, 0.01, 0],
        Neck: [0.08, 0.03, -0.01],
        Head: [0.11, 0.04, -0.02],
        LeftShoulder: [0, 0, -0.04],
        RightShoulder: [0, 0, 0.04],
        LeftUpperArm: [-0.14, -0.06, -(armSit - 0.02)],
        RightUpperArm: [-0.16, 0.06, armSit - 0.02],
        LeftLowerArm: [-0.46, -0.14, 0],
        RightLowerArm: [-0.46, 0.14, 0],
        LeftHand: [0.10, -0.04, 0],
        RightHand: [0.10, 0.04, 0],
        LeftUpperLeg: [-1.50, 0.03, stanceOut],
        RightUpperLeg: [-1.50, -0.03, -stanceOut],
        LeftLowerLeg: [1.38, 0, 0],
        RightLowerLeg: [1.38, 0, 0],
        LeftFoot: [0.16, 0, 0],
        RightFoot: [0.16, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.56, RightLowerArm: 0.56, LeftHand: 0.20, RightHand: 0.20 },
    },
    // t = 2.50: Head finishes rising level (~0.12s after torso upright) as feet begin lowering toward floor
    {
      t: 2.50,
      hipsOffset: [-0.06, sitHipY - 0.008, -0.08],
      hipsQuat: makeWorldBedHipsQuat(0.05, 0.0, 0.01),
      euler: {
        Spine: [0.05, 0.02, 0],
        Chest: [0.04, 0.01, 0],
        UpperChest: [0.02, 0, 0],
        Neck: [-0.02, 0, 0],
        Head: [-0.03, 0, 0],
        LeftShoulder: [0, 0, -0.04],
        RightShoulder: [0, 0, 0.04],
        LeftUpperArm: [-0.16, -0.06, -(armSit - 0.02)],
        RightUpperArm: [-0.16, 0.06, armSit - 0.02],
        LeftLowerArm: [-0.46, -0.14, 0],
        RightLowerArm: [-0.46, 0.14, 0],
        LeftHand: [0.08, -0.04, 0],
        RightHand: [0.08, 0.04, 0],
        LeftUpperLeg: [-1.42, 0.03, stanceOut],
        RightUpperLeg: [-1.42, -0.03, -stanceOut],
        LeftLowerLeg: [1.36, 0, 0],
        RightLowerLeg: [1.36, 0, 0],
        LeftFoot: [0.06, 0, 0],
        RightFoot: [0.06, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.54, RightLowerArm: 0.54, LeftHand: 0.18, RightHand: 0.18 },
    },
    // t = 2.86: Fase 4 mid — heels/soles make gentle grounded contact at z = -0.006m, hands slide smoothly along thighs
    {
      t: 2.86,
      hipsOffset: [-0.015, Math.max(weightShiftHipY, dy286), dz286],
      hipsQuat: touchDownHips286.clone(),
      euler: {
        Spine: [0.12, 0.01, 0],
        Chest: [0.10, 0, 0],
        UpperChest: [0.05, 0, 0],
        Neck: [-0.10, 0, 0],
        Head: [-0.12, 0, 0],
        LeftShoulder: [0, 0.02, -0.04],
        RightShoulder: [0, -0.02, 0.04],
        LeftUpperArm: [-0.28, -0.08, -(armSit - 0.04)],
        RightUpperArm: [-0.28, 0.08, armSit - 0.04],
        LeftLowerArm: [-0.52, -0.12, 0],
        RightLowerArm: [-0.52, 0.12, 0],
        LeftHand: [0.08, -0.04, 0],
        RightHand: [0.08, 0.04, 0],
        LeftUpperLeg: [-1.22, 0.03, stanceOut],
        RightUpperLeg: [-1.22, -0.03, -stanceOut],
        LeftLowerLeg: [1.32, 0, 0],
        RightLowerLeg: [1.32, 0, 0],
        LeftFoot: [-0.24, 0, 0],
        RightFoot: [-0.24, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.50, RightLowerArm: 0.50, LeftHand: 0.16, RightHand: 0.16 },
    },
    // t = 3.20: Fase 4 Pies al suelo end — feet anchored squarely on floor, torso leaned forward, hands resting on knees
    {
      t: 3.20,
      hipsOffset: [0, Math.max(standPrepHipY, dy320), dz320],
      hipsQuat: sitStandHips320.clone(),
      euler: {
        Spine: [0.16, 0, 0],
        Chest: [0.12, 0, 0],
        UpperChest: [0.06, 0, 0],
        Neck: [-0.16, 0, 0],
        Head: [-0.16, 0, 0],
        LeftShoulder: [0, 0.03, -0.04],
        RightShoulder: [0, -0.03, 0.04],
        LeftUpperArm: [-0.42, -0.10, -(armSit - 0.06)],
        RightUpperArm: [-0.42, 0.10, armSit - 0.06],
        LeftLowerArm: [-0.50, -0.10, 0],
        RightLowerArm: [-0.50, 0.10, 0],
        LeftHand: [0.10, -0.04, 0],
        RightHand: [0.10, 0.04, 0],
        LeftUpperLeg: [-1.08, 0.03, stanceOut],
        RightUpperLeg: [-1.08, -0.03, -stanceOut],
        LeftLowerLeg: [1.26, 0, 0],
        RightLowerLeg: [1.26, 0, 0],
        LeftFoot: [-0.42, 0, 0],
        RightFoot: [-0.42, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.48, RightLowerArm: 0.48, LeftHand: 0.16, RightHand: 0.16 },
    },
    // t = 3.55: Fase 5 Ponerse de pie mid — rising smoothly over planted feet, left arm swings back softly as counterbalance
    {
      t: 3.55,
      hipsOffset: [0, dy355, dz355],
      hipsQuat: sitStandHips355.clone(),
      euler: {
        Spine: [0.08, 0, 0],
        Chest: [0.06, 0, 0],
        UpperChest: [0.03, 0, 0],
        Neck: [-0.08, 0, 0],
        Head: [-0.08, 0, 0],
        LeftShoulder: [0, 0, -0.04],
        RightShoulder: [0, 0, 0.04],
        LeftUpperArm: [0.06, 0.02, -(armIdle + 0.03)],
        RightUpperArm: [-0.14, -0.02, armIdle + 0.02],
        LeftLowerArm: [-0.28, -0.04, 0],
        RightLowerArm: [-0.32, 0.04, 0],
        LeftHand: [0.04, 0, 0],
        RightHand: [0.04, 0, 0],
        LeftUpperLeg: [-0.48, 0.03, stanceOut],
        RightUpperLeg: [-0.48, -0.03, -stanceOut],
        LeftLowerLeg: [0.68, 0, 0],
        RightLowerLeg: [0.68, 0, 0],
        LeftFoot: [-0.32, 0, 0],
        RightFoot: [-0.32, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.40, RightLowerArm: 0.40, LeftHand: 0.15, RightHand: 0.15 },
    },
    // t = 3.90: Fase 5 end / Fase 6 start — upright stance achieved smoothly
    {
      t: 3.90,
      hipsOffset: [0, dy390, dz390],
      hipsQuat: sitStandHips390.clone(),
      euler: {
        Spine: [0.01, 0, 0],
        Chest: [0.01, 0, 0],
        UpperChest: [0.01, 0, 0],
        Neck: [0.0, 0, 0],
        Head: [-0.015, 0, 0],
        LeftShoulder: [0, 0, -0.04],
        RightShoulder: [0, 0, 0.04],
        LeftUpperArm: [0.01, 0.02, -armIdle],
        RightUpperArm: [0.01, -0.02, armIdle],
        LeftLowerArm: [-0.20, 0, -0.02],
        RightLowerArm: [-0.20, 0, 0.02],
        LeftHand: [0, 0, -0.02],
        RightHand: [0, 0, 0.02],
        LeftUpperLeg: [-0.07, 0.03, stanceOut],
        RightUpperLeg: [-0.07, -0.03, -stanceOut],
        LeftLowerLeg: [0.12, 0, 0],
        RightLowerLeg: [0.12, 0, 0],
        LeftFoot: [-0.08, 0, 0],
        RightFoot: [-0.08, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.36, RightLowerArm: 0.36, LeftHand: 0.14, RightHand: 0.14 },
    },
    // t = 4.08: Fase 6 Asentamiento mid — damped gentle breath settle (~1 deg)
    {
      t: 4.08,
      hipsOffset: [0, dy408, dz408],
      hipsQuat: settleHips408.clone(),
      euler: {
        Spine: [-0.012, 0, 0],
        Chest: [-0.022, 0, 0],
        UpperChest: [-0.005, 0, 0],
        Neck: [0.012, 0, 0],
        Head: [-0.008, 0, 0],
        LeftShoulder: [0, 0, -0.04],
        RightShoulder: [0, 0, 0.04],
        LeftUpperArm: [-0.05, 0.02, -armIdle],
        RightUpperArm: [-0.05, -0.02, armIdle],
        LeftLowerArm: [-0.19, 0, -0.02],
        RightLowerArm: [-0.19, 0, 0.02],
        LeftHand: [0, 0, -0.02],
        RightHand: [0, 0, 0.02],
        LeftUpperLeg: [-0.025, 0.035, stanceOut],
        RightUpperLeg: [-0.025, -0.035, -stanceOut],
        LeftLowerLeg: [0.05, 0, 0],
        RightLowerLeg: [0.05, 0, 0],
        LeftFoot: [-0.03, 0, 0],
        RightFoot: [-0.03, 0, 0],
      },
      axialRolls: { LeftLowerArm: 0.36, RightLowerArm: 0.36, LeftHand: 0.14, RightHand: 0.14 },
    },
    // t = 4.25: Final frame — EXACT match to 'idle' at t = 0.00 (0.0000 deg & 0.00000 m Hips diff across all 76 bones)
    {
      t: 4.25,
      hipsOffset: [...idleRef.hipsOffset],
      hipsQuat: idleHipsQuat.clone(),
      euler: {
        Spine: idleRef.rotations.Spine ?? [0, 0, 0],
        Spine1: idleRef.rotations.Spine1 ?? [0, 0, 0],
        Chest: idleRef.rotations.Chest ?? [0, 0, 0],
        UpperChest: idleRef.rotations.UpperChest ?? [0, 0, 0],
        Neck: idleRef.rotations.Neck ?? [0, 0, 0],
        NeckUpper: idleRef.rotations.NeckUpper ?? [0, 0, 0],
        Head: idleRef.rotations.Head ?? [0, 0, 0],
        LeftPec: idleRef.rotations.LeftPec ?? [0, 0, 0],
        RightPec: idleRef.rotations.RightPec ?? [0, 0, 0],
        LeftShoulder: idleRef.rotations.LeftShoulder ?? [0, 0, 0],
        RightShoulder: idleRef.rotations.RightShoulder ?? [0, 0, 0],
        LeftUpperArm: idleRef.rotations.LeftUpperArm ?? [0, 0, 0],
        RightUpperArm: idleRef.rotations.RightUpperArm ?? [0, 0, 0],
        LeftLowerArm: idleRef.rotations.LeftLowerArm ?? [0, 0, 0],
        RightLowerArm: idleRef.rotations.RightLowerArm ?? [0, 0, 0],
        LeftHand: idleRef.rotations.LeftHand ?? [0, 0, 0],
        RightHand: idleRef.rotations.RightHand ?? [0, 0, 0],
        LeftUpperLeg: idleRef.rotations.LeftUpperLeg ?? [0, 0, 0],
        RightUpperLeg: idleRef.rotations.RightUpperLeg ?? [0, 0, 0],
        LeftLowerLeg: idleRef.rotations.LeftLowerLeg ?? [0, 0, 0],
        RightLowerLeg: idleRef.rotations.RightLowerLeg ?? [0, 0, 0],
        LeftFoot: idleRef.rotations.LeftFoot ?? [0, 0, 0],
        LeftToes: idleRef.rotations.LeftToes ?? [0, 0, 0],
        RightFoot: idleRef.rotations.RightFoot ?? [0, 0, 0],
        RightToes: idleRef.rotations.RightToes ?? [0, 0, 0],
      },
      axialRolls: {
        LeftLowerArm: idleRef.axialRolls?.LeftLowerArm ?? 0.36,
        RightLowerArm: idleRef.axialRolls?.RightLowerArm ?? 0.36,
        LeftHand: idleRef.axialRolls?.LeftHand ?? 0.14,
        RightHand: idleRef.axialRolls?.RightHand ?? 0.14,
      },
    },
  ];

  const foreAxisL = getForearmAxis(gender, 1);
  const foreAxisR = getForearmAxis(gender, -1);
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpAxisQuat = new THREE.Quaternion();
  const quats: Array<Record<HumanoidBoneName, THREE.Quaternion>> = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const qMap = {} as Record<HumanoidBoneName, THREE.Quaternion>;
    const isFinalIdleFrame = i === frames.length - 1;
    for (const bName of HUMANOID_BONE_NAMES) {
      const q = new THREE.Quaternion();
      const idleOv = isFinalIdleFrame ? idleRef.quaternionOverrides?.[bName] : undefined;
      if (idleOv) {
        q.set(idleOv[0], idleOv[1], idleOv[2], idleOv[3]).normalize();
      } else if (bName === 'Hips') {
        q.copy(f.hipsQuat).normalize();
      } else {
        const isArmRoll =
          bName === 'LeftLowerArm' ||
          bName === 'RightLowerArm' ||
          bName === 'LeftHand' ||
          bName === 'RightHand';
        const side: 1 | -1 = bName.startsWith('Right') ? -1 : 1;
        const roll = isArmRoll ? f.axialRolls?.[bName as AxialRollBoneName] : undefined;
        const foreAxis = isArmRoll ? (side > 0 ? foreAxisL : foreAxisR) : null;
        setPoseBoneQuaternion(q, f.euler[bName], roll, foreAxis, side, tmpEuler, tmpAxisQuat);
      }
      if (i > 0 && q.dot(quats[i - 1][bName]) < 0) {
        q.set(-q.x, -q.y, -q.z, -q.w);
      }
      qMap[bName] = q;
    }
    quats.push(qMap);
  }

  // Build C1-continuous Fritsch-Carlson Hermite tangents for quaternions (log space) & hipsOffset
  const quatTangents: Array<Record<HumanoidBoneName, THREE.Vector3>> = frames.map(
    () => ({}) as Record<HumanoidBoneName, THREE.Vector3>,
  );
  const hipsTangents: Array<[number, number, number]> = frames.map(() => [0, 0, 0]);
  const qInv = new THREE.Quaternion();
  const qRel = new THREE.Quaternion();

  for (const bName of HUMANOID_BONE_NAMES) {
    quatTangents[0][bName] = new THREE.Vector3(0, 0, 0);
    quatTangents[frames.length - 1][bName] = new THREE.Vector3(0, 0, 0);
    for (let i = 1; i < frames.length - 1; i++) {
      const hPrev = Math.max(1e-4, frames[i].t - frames[i - 1].t);
      const hNext = Math.max(1e-4, frames[i + 1].t - frames[i].t);
      qInv.copy(quats[i - 1][bName]).invert();
      qRel.multiplyQuaternions(qInv, quats[i][bName]).normalize();
      if (qRel.w < 0) qRel.set(-qRel.x, -qRel.y, -qRel.z, -qRel.w);
      const vPrev = quatLogUnit(qRel).divideScalar(hPrev);

      qInv.copy(quats[i][bName]).invert();
      qRel.multiplyQuaternions(qInv, quats[i + 1][bName]).normalize();
      if (qRel.w < 0) qRel.set(-qRel.x, -qRel.y, -qRel.z, -qRel.w);
      const vNext = quatLogUnit(qRel).divideScalar(hNext);

      quatTangents[i][bName] = new THREE.Vector3(
        monotoneScalarSlope(vPrev.x, vNext.x, hPrev, hNext),
        monotoneScalarSlope(vPrev.y, vNext.y, hPrev, hNext),
        monotoneScalarSlope(vPrev.z, vNext.z, hPrev, hNext),
      );
    }
  }

  for (let i = 1; i < frames.length - 1; i++) {
    const hPrev = Math.max(1e-4, frames[i].t - frames[i - 1].t);
    const hNext = Math.max(1e-4, frames[i + 1].t - frames[i].t);
    for (let axis = 0; axis < 3; axis++) {
      const vPrev = (frames[i].hipsOffset[axis] - frames[i - 1].hipsOffset[axis]) / hPrev;
      const vNext = (frames[i + 1].hipsOffset[axis] - frames[i].hipsOffset[axis]) / hNext;
      hipsTangents[i][axis] = monotoneScalarSlope(vPrev, vNext, hPrev, hNext);
    }
  }

  return { frames, quats, quatTangents, hipsTangents };
}

const WAKE_KEYFRAME_CACHE: Partial<
  Record<
    Gender,
    {
      frames: WakeKeyframeRaw[];
      quats: Array<Record<HumanoidBoneName, THREE.Quaternion>>;
      quatTangents: Array<Record<HumanoidBoneName, THREE.Vector3>>;
      hipsTangents: Array<[number, number, number]>;
    }
  >
> = {};

function getWakeKeyframes(gender: Gender) {
  if (!WAKE_KEYFRAME_CACHE[gender]) {
    WAKE_KEYFRAME_CACHE[gender] = buildWakeKeyframes(gender);
  }
  return WAKE_KEYFRAME_CACHE[gender]!;
}

function sampleWakeBoneQuaternion(
  frames: WakeKeyframeRaw[],
  quats: Array<Record<HumanoidBoneName, THREE.Quaternion>>,
  tangents: Array<Record<HumanoidBoneName, THREE.Vector3>>,
  boneName: HumanoidBoneName,
  tSample: number,
  outQuat: THREE.Quaternion,
): void {
  const tClamped = Math.max(0, Math.min(4.25, tSample));
  if (tClamped <= frames[0].t) {
    outQuat.copy(quats[0][boneName]);
    return;
  }
  const lastIdx = frames.length - 1;
  if (tClamped >= frames[lastIdx].t) {
    outQuat.copy(quats[lastIdx][boneName]);
    return;
  }
  let idx = 0;
  for (let i = 0; i < lastIdx; i++) {
    if (tClamped >= frames[i].t && tClamped <= frames[i + 1].t) {
      idx = i;
      break;
    }
  }
  const a = frames[idx];
  const b = frames[idx + 1];
  const h = Math.max(1e-4, b.t - a.t);
  const s = clamp01((tClamped - a.t) / h);
  const s2 = s * s;
  const s3 = s2 * s;
  const h01 = 3 * s2 - 2 * s3;
  const h10 = s3 - 2 * s2 + s;
  const h11 = s3 - s2;

  const qA = quats[idx][boneName];
  const qB = quats[idx + 1][boneName];
  const qRel = new THREE.Quaternion().copy(qA).invert().multiply(qB).normalize();
  if (qRel.w < 0) qRel.set(-qRel.x, -qRel.y, -qRel.z, -qRel.w);
  const deltaLog = quatLogUnit(qRel);
  const mA = tangents[idx][boneName];
  const mB = tangents[idx + 1][boneName];

  const tangentStep = new THREE.Vector3(
    h01 * deltaLog.x + h10 * (mA.x * h) + h11 * (mB.x * h),
    h01 * deltaLog.y + h10 * (mA.y * h) + h11 * (mB.y * h),
    h01 * deltaLog.z + h10 * (mA.z * h) + h11 * (mB.z * h),
  );
  outQuat.copy(qA).multiply(quatExpVec(tangentStep)).normalize();
}

function evaluateWakeUpBedPose(
  gender: Gender,
  timeSec: number,
  propId: HandPropId,
): EvaluatedBonePose {
  const { frames, quats, quatTangents, hipsTangents } = getWakeKeyframes(gender);
  const t = Math.max(0, Math.min(4.25, timeSec));

  // Sample root hipsOffset with C1-continuous Fritsch-Carlson Cubic Hermite
  let seg = 0;
  for (let i = 0; i < frames.length - 1; i++) {
    if (t >= frames[i].t && t <= frames[i + 1].t) {
      seg = i;
      break;
    }
  }
  const fa = frames[seg];
  const fb = frames[Math.min(seg + 1, frames.length - 1)];
  const h = Math.max(1e-4, fb.t - fa.t);
  const s = fa.t === fb.t ? 1 : clamp01((t - fa.t) / h);
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  const ma = hipsTangents[seg];
  const mb = hipsTangents[Math.min(seg + 1, frames.length - 1)];
  const hipsOffset: [number, number, number] = [
    h00 * fa.hipsOffset[0] + h10 * (ma[0] * h) + h01 * fb.hipsOffset[0] + h11 * (mb[0] * h),
    h00 * fa.hipsOffset[1] + h10 * (ma[1] * h) + h01 * fb.hipsOffset[1] + h11 * (mb[1] * h),
    h00 * fa.hipsOffset[2] + h10 * (ma[2] * h) + h01 * fb.hipsOffset[2] + h11 * (mb[2] * h),
  ];

  const qMap = {} as Record<HumanoidBoneName, THREE.Quaternion>;
  const quaternionOverrides: Partial<Record<HumanoidBoneName, [number, number, number, number]>> = {};
  const rotations: Partial<Record<HumanoidBoneName, [number, number, number]>> = {};
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  for (const bName of HUMANOID_BONE_NAMES) {
    const q = new THREE.Quaternion();
    sampleWakeBoneQuaternion(frames, quats, quatTangents, bName, t, q);
    qMap[bName] = q;
  }

  // Optional 'phone' check during wake-up (0.18s -> 1.05s) cleanly before rolling to push off mattress
  if (propId === 'phone') {
    const phoneGlance = smoothstep(0.18, 0.44, t) * (1 - smoothstep(0.76, 1.08, t));
    if (phoneGlance > 0.001) {
      const qDeltaU = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-0.46 * phoneGlance, 0.16 * phoneGlance, -0.14 * phoneGlance, 'YXZ'),
      );
      const qDeltaL = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-0.90 * phoneGlance, 0.14 * phoneGlance, 0, 'YXZ'),
      );
      const qDeltaH = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-0.18 * phoneGlance, 0.08 * phoneGlance, 0, 'YXZ'),
      );
      qMap.RightUpperArm.multiply(qDeltaU).normalize();
      qMap.RightLowerArm.multiply(qDeltaL).normalize();
      qMap.RightHand.multiply(qDeltaH).normalize();
    }
  }

  // Gentle one-sided floor guard only if a sole ever dips below y = 0.000m (never fights upright pose)
  if (t >= 2.20 && t < 4.24) {
    const j = getJointPositions(gender);
    const vHip = new THREE.Vector3(hipsOffset[0], j.hipY + hipsOffset[1], hipsOffset[2]);
    const matHips = new THREE.Matrix4().compose(vHip, qMap.Hips, new THREE.Vector3(1, 1, 1));
    let minSoleY = Infinity;
    for (const side of [1, -1] as const) {
      const uName: HumanoidBoneName = side > 0 ? 'LeftUpperLeg' : 'RightUpperLeg';
      const lName: HumanoidBoneName = side > 0 ? 'LeftLowerLeg' : 'RightLowerLeg';
      const fName: HumanoidBoneName = side > 0 ? 'LeftFoot' : 'RightFoot';
      const tName: HumanoidBoneName = side > 0 ? 'LeftToes' : 'RightToes';

      const mU = new THREE.Matrix4().multiplyMatrices(
        matHips,
        new THREE.Matrix4().compose(
          new THREE.Vector3(side * j.hipX, -0.02, 0),
          qMap[uName],
          new THREE.Vector3(1, 1, 1),
        ),
      );
      const mL = new THREE.Matrix4().multiplyMatrices(
        mU,
        new THREE.Matrix4().compose(
          new THREE.Vector3(side * (j.kneeX - j.hipX), j.kneeY - (j.hipY - 0.02), j.kneeZ),
          qMap[lName],
          new THREE.Vector3(1, 1, 1),
        ),
      );
      const mF = new THREE.Matrix4().multiplyMatrices(
        mL,
        new THREE.Matrix4().compose(
          new THREE.Vector3(side * (j.ankleX - j.kneeX), j.ankleY - j.kneeY, j.ankleZ - j.kneeZ),
          qMap[fName],
          new THREE.Vector3(1, 1, 1),
        ),
      );
      const mT = new THREE.Matrix4().multiplyMatrices(
        mF,
        new THREE.Matrix4().compose(
          new THREE.Vector3(side * (j.toeX - j.ankleX), j.toeY - j.ankleY, j.toeZ - j.ankleZ),
          qMap[tName],
          new THREE.Vector3(1, 1, 1),
        ),
      );

      const heelPos = new THREE.Vector3(0, -j.ankleY + 0.002, -0.028).applyMatrix4(mF);
      const ballPos = new THREE.Vector3(0, -j.toeY + 0.002, -0.015).applyMatrix4(mT);
      const tipPos = new THREE.Vector3(0, -j.toeY + 0.002, 0.045).applyMatrix4(mT);
      minSoleY = Math.min(minSoleY, heelPos.y, ballPos.y, tipPos.y);
    }

    if (Number.isFinite(minSoleY) && minSoleY < 0.0005) {
      const fadeEnd = 1 - smootherstep(4.05, 4.24, t);
      hipsOffset[1] += (0.0005 - minSoleY) * fadeEnd;
    }
  }

  for (const bName of HUMANOID_BONE_NAMES) {
    const q = qMap[bName];
    quaternionOverrides[bName] = [q.x, q.y, q.z, q.w];
    if (WAKE_BONE_KEYS.includes(bName)) {
      tmpEuler.setFromQuaternion(q, 'YXZ');
      rotations[bName] = [tmpEuler.x, tmpEuler.y, tmpEuler.z];
    }
  }

  return {
    hipsOffset,
    rotations,
    quaternionOverrides,
  };
}

interface PoseSpineTransforms {
  chestMatrix: THREE.Matrix4;
  upperChestMatrix: THREE.Matrix4;
  headMatrix: THREE.Matrix4;
  headPos: THREE.Vector3;
}

/**
 * Asymmetric periodic gait curve (exact 2*PI period, C-infinity smooth):
 * swings briskly through mid-stride and lingers organically at peak extension/stance.
 */
function asymWave(w: number, skew = 0.24): number {
  return Math.sin(w + skew * Math.sin(w));
}

/**
 * Natural inhalation/exhalation curve (exact 2*PI period):
 * slightly faster chest expansion and softer settle at the bottom of the breath.
 */
function organicBreath(w: number): number {
  return 0.68 * Math.sin(w) - 0.20 * Math.sin(w * 2 - 0.35) + 0.14 * Math.cos(w - 0.6);
}

/**
 * Double-frequency bipedal CoM bounce with crisp impact drop and buoyant mid-stance rise.
 */
function gaitBounce(w: number, lead = 0.24): number {
  return 0.78 * Math.cos(w * 2 - lead) - 0.16 * Math.sin(w * 2 - lead) + 0.10 * Math.cos(w * 4 - lead);
}

/**
 * Segmented 4-bone spine + 3-bone neck/head anatomical wave with true phase lag.
 * Prevents robotic torso locking by cascading pitch, yaw counter-twist, and lateral list
 * sequentially across Spine -> Spine1 -> Chest -> UpperChest -> Neck -> NeckUpper -> Head.
 */
function setSegmentedSpineWave(
  rot: Partial<Record<HumanoidBoneName, [number, number, number]>>,
  opts: {
    pitchBase: number;
    pitchOsc?: number;
    yawBase?: number;
    yawOsc?: number;
    rollBase?: number;
    rollOsc?: number;
    neckPitch?: number;
    headPitch?: number;
    headYaw?: number;
    headRoll?: number;
    phaseW?: number;
    lagRad?: number;
  },
): void {
  const {
    pitchBase,
    pitchOsc = 0,
    yawBase = 0,
    yawOsc = 0,
    rollBase = 0,
    rollOsc = 0,
    neckPitch = 0,
    headPitch = 0,
    headYaw = 0,
    headRoll = 0,
    phaseW = 0,
    lagRad = 0.36,
  } = opts;

  // Compute subtle traveling phase-lag S-curve coupling whenever motion is active,
  // preserving exact 2*PI loop periodicity and zero drift on static frames.
  const dynPitchMag = Math.abs(pitchOsc);
  const dynYawMag = Math.abs(yawOsc);
  const dynRollMag = Math.abs(rollOsc);
  const s0 = Math.sin(phaseW);
  const s1 = Math.sin(phaseW - lagRad * 0.7);
  const s2 = Math.sin(phaseW - lagRad * 1.4);
  const s3 = Math.sin(phaseW - lagRad * 2.1);

  const pitchLead = dynPitchMag > 1e-4 ? Math.min(0.025, dynPitchMag * 0.32) : 0;
  const yawLead = dynYawMag > 1e-4 ? Math.min(0.035, dynYawMag * 0.25) : 0;
  const rollLead = dynRollMag > 1e-4 ? Math.min(0.025, dynRollMag * 0.28) : 0;

  rot.Spine = [
    pitchBase * 0.30 + pitchOsc * 0.26 + pitchLead * (s0 - s1),
    yawBase * 0.28 + yawOsc * 0.26 + yawLead * (s0 - s1),
    rollBase * 0.32 + rollOsc * 0.30 + rollLead * (s0 - s1),
  ];
  rot.Spine1 = [
    pitchBase * 0.28 + pitchOsc * 0.30 + pitchLead * (s1 - s0) * 0.6,
    yawBase * 0.28 + yawOsc * 0.30 + yawLead * (s1 - s0) * 0.6,
    rollBase * 0.28 + rollOsc * 0.28 + rollLead * (s1 - s0) * 0.6,
  ];
  rot.Chest = [
    pitchBase * 0.26 + pitchOsc * 0.28 + pitchLead * (s2 - s1),
    yawBase * 0.28 + yawOsc * 0.28 + yawLead * (s2 - s1),
    rollBase * 0.26 + rollOsc * 0.26 + rollLead * (s2 - s1),
  ];
  rot.UpperChest = [
    pitchBase * 0.16 + pitchOsc * 0.16 + pitchLead * (s3 - s2),
    yawBase * 0.16 + yawOsc * 0.16 + yawLead * (s3 - s2),
    rollBase * 0.14 + rollOsc * 0.16 + rollLead * (s3 - s2),
  ];

  rot.Neck = [
    neckPitch * 0.54,
    headYaw * 0.14,
    headRoll * 0.16,
  ];
  rot.NeckUpper = [
    neckPitch * 0.46 + headPitch * 0.18,
    headYaw * 0.22,
    headRoll * 0.22,
  ];
  rot.Head = [
    headPitch * 0.82,
    headYaw * 0.64,
    headRoll * 0.62,
  ];
}

function distributeSpineAndNeckRotations(
  rot: Partial<Record<HumanoidBoneName, [number, number, number]>>,
): void {
  if (!rot.Spine1 && (rot.Spine || rot.Chest)) {
    const sp = rot.Spine ?? [0, 0, 0];
    const ch = rot.Chest ?? [0, 0, 0];
    const totalX = sp[0] + ch[0];
    const totalY = sp[1] + ch[1];
    const totalZ = sp[2] + ch[2];
    rot.Spine = [totalX * 0.30, totalY * 0.28, totalZ * 0.32];
    rot.Spine1 = [totalX * 0.28, totalY * 0.28, totalZ * 0.28];
    rot.Chest = [totalX * 0.26, totalY * 0.28, totalZ * 0.26];
    if (!rot.UpperChest) {
      rot.UpperChest = [totalX * 0.16, totalY * 0.16, totalZ * 0.14];
    }
  }
  if (!rot.NeckUpper && (rot.Neck || rot.Head)) {
    const nk = rot.Neck ?? [0, 0, 0];
    const hd = rot.Head ?? [0, 0, 0];
    rot.Neck = [nk[0] * 0.54, nk[1] * 0.54, nk[2] * 0.54];
    rot.NeckUpper = [
      nk[0] * 0.46 + hd[0] * 0.18,
      nk[1] * 0.46 + hd[1] * 0.18,
      nk[2] * 0.46 + hd[2] * 0.18,
    ];
    rot.Head = [hd[0] * 0.82, hd[1] * 0.82, hd[2] * 0.82];
  }
}

function computePoseSpineTransforms(
  gender: Gender,
  hipsOffset: [number, number, number],
  rot: Partial<Record<HumanoidBoneName, [number, number, number]>>,
): PoseSpineTransforms {
  distributeSpineAndNeckRotations(rot);
  const j = getJointPositions(gender);
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);

  const mulBone = (
    parent: THREE.Matrix4,
    px: number,
    py: number,
    pz: number,
    r?: [number, number, number],
  ): THREE.Matrix4 => {
    if (r) {
      e.set(r[0], r[1], r[2], 'YXZ');
      q.setFromEuler(e);
    } else {
      q.identity();
    }
    return new THREE.Matrix4().multiplyMatrices(
      parent,
      new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), q, s),
    );
  };

  if (rot.Hips) {
    e.set(rot.Hips[0], rot.Hips[1], rot.Hips[2], 'YXZ');
    q.setFromEuler(e);
  } else {
    q.identity();
  }
  const mHips = new THREE.Matrix4().compose(
    new THREE.Vector3(hipsOffset[0], j.hipY + hipsOffset[1], hipsOffset[2]),
    q,
    s,
  );
  const mSpine = mulBone(mHips, 0, j.spineY - j.hipY, -0.01, rot.Spine);
  const mSpine1 = mulBone(mSpine, 0, j.spine1Y - j.spineY, -0.003, rot.Spine1);
  const chestMatrix = mulBone(mSpine1, 0, j.chestY - j.spine1Y, -0.002, rot.Chest);
  const upperChestMatrix = mulBone(chestMatrix, 0, j.upperChestY - j.chestY, 0.005, rot.UpperChest);
  const mNeck = mulBone(upperChestMatrix, 0, j.neckY - j.upperChestY, 0.005, rot.Neck);
  const mNeckUpper = mulBone(mNeck, 0, j.neckUpperY - j.neckY, 0.005, rot.NeckUpper);
  const headMatrix = mulBone(mNeckUpper, 0, j.headY - j.neckUpperY, 0.005, rot.Head);
  const headPos = new THREE.Vector3().setFromMatrixPosition(headMatrix);

  return { chestMatrix, upperChestMatrix, headMatrix, headPos };
}

function solveArmIKQuaternionsForPose(
  gender: Gender,
  side: 1 | -1,
  upperChestMatrix: THREE.Matrix4,
  shoulderRot: [number, number, number] | undefined,
  targetWristWorld: THREE.Vector3,
  poleDirWorld: THREE.Vector3,
  forearmTwistRad = 0,
  upperTwistRad = 0,
  maxBendDeg = 148,
): { qUpper: THREE.Quaternion; qLower: THREE.Quaternion } {
  const j = getJointPositions(gender);
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const qSh = new THREE.Quaternion();
  if (shoulderRot) {
    e.set(shoulderRot[0], shoulderRot[1], shoulderRot[2], 'YXZ');
    qSh.setFromEuler(e);
  }
  const mSh = new THREE.Matrix4().multiplyMatrices(
    upperChestMatrix,
    new THREE.Matrix4().compose(
      new THREE.Vector3(side * j.shoulderX * 0.45, j.shoulderY - 0.015 - j.upperChestY, j.shoulderZ + 0.01),
      qSh,
      new THREE.Vector3(1, 1, 1),
    ),
  );
  const shWorldQuat = new THREE.Quaternion().setFromRotationMatrix(mSh);
  const mUpperBase = new THREE.Matrix4().multiplyMatrices(
    mSh,
    new THREE.Matrix4().makeTranslation(side * j.shoulderX * 0.55, 0.015, 0),
  );
  const shoulderPosWorld = new THREE.Vector3().setFromMatrixPosition(mUpperBase);

  const uRestLocal = new THREE.Vector3(
    side * (j.elbowX - j.shoulderX),
    j.elbowY - j.shoulderY,
    j.elbowZ - j.shoulderZ,
  );
  const lRestLocal = new THREE.Vector3(
    side * (j.wristX - j.elbowX),
    j.wristY - j.elbowY,
    j.wristZ - j.elbowZ,
  );
  const len1 = uRestLocal.length();
  const len2 = lRestLocal.length();
  const uRestDir = uRestLocal.clone().normalize();
  const lRestDir = lRestLocal.clone().normalize();

  const fwdZ = new THREE.Vector3(0, 0, 1);
  const nU0 = new THREE.Vector3().crossVectors(fwdZ, uRestDir).normalize();
  const bU0 = new THREE.Vector3().crossVectors(nU0, uRestDir).normalize();
  const mU0Inv = new THREE.Matrix4().makeBasis(uRestDir, bU0, nU0).transpose();

  const nL0 = new THREE.Vector3().crossVectors(fwdZ, lRestDir).normalize();
  const bL0 = new THREE.Vector3().crossVectors(nL0, lRestDir).normalize();
  const mL0Inv = new THREE.Matrix4().makeBasis(lRestDir, bL0, nL0).transpose();

  const toTarget = targetWristWorld.clone().sub(shoulderPosWorld);
  const rawDist = toTarget.length();
  const d = THREE.MathUtils.clamp(rawDist, Math.abs(len1 - len2) + 0.035, (len1 + len2) * 0.992);
  const dirWorld = rawDist > 1e-4 ? toTarget.multiplyScalar(1 / rawDist) : new THREE.Vector3(0, -1, 0);

  const poleOrtho = poleDirWorld.clone().addScaledVector(dirWorld, -poleDirWorld.dot(dirWorld));
  if (poleOrtho.lengthSq() < 1e-5) {
    poleOrtho.set(side * 0.5, -0.85, -0.15).normalize();
  } else {
    poleOrtho.normalize();
  }

  const cosAlpha = THREE.MathUtils.clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));
  const elbowWorld = shoulderPosWorld
    .clone()
    .addScaledVector(dirWorld, len1 * cosAlpha)
    .addScaledVector(poleOrtho, len1 * sinAlpha);

  const upperDirWorld = elbowWorld.clone().sub(shoulderPosWorld).normalize();
  const foreDirWorld = shoulderPosWorld
    .clone()
    .addScaledVector(dirWorld, d)
    .sub(elbowWorld)
    .normalize();

  const nWorld = new THREE.Vector3().crossVectors(dirWorld, poleOrtho).normalize();
  const dotUF = THREE.MathUtils.clamp(upperDirWorld.dot(foreDirWorld), -1, 1);
  const maxBendRad = (maxBendDeg * Math.PI) / 180;
  const safeForeDirWorld = foreDirWorld.clone();
  if (Math.acos(dotUF) > maxBendRad) {
    safeForeDirWorld.copy(upperDirWorld).applyAxisAngle(nWorld, -maxBendRad).normalize();
  }

  const bU1 = new THREE.Vector3().crossVectors(nWorld, upperDirWorld).normalize();
  const mU1 = new THREE.Matrix4().makeBasis(upperDirWorld, bU1, nWorld);
  const qUpperWorld = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().multiplyMatrices(mU1, mU0Inv),
  );
  const qUpperTwist = new THREE.Quaternion().setFromAxisAngle(uRestDir, upperTwistRad);
  const qUpper = shWorldQuat.clone().invert().multiply(qUpperWorld).multiply(qUpperTwist).normalize();

  const bL1 = new THREE.Vector3().crossVectors(nWorld, safeForeDirWorld).normalize();
  const mL1 = new THREE.Matrix4().makeBasis(safeForeDirWorld, bL1, nWorld);
  const qLowerWorld = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().multiplyMatrices(mL1, mL0Inv),
  );
  const upperWorldActual = shWorldQuat.clone().multiply(qUpper);
  const qLowerTwist = new THREE.Quaternion().setFromAxisAngle(lRestDir, forearmTwistRad);
  const qLower = upperWorldActual
    .invert()
    .multiply(qLowerWorld)
    .multiply(qLowerTwist)
    .normalize();

  return { qUpper, qLower };
}

function evaluateCoreAnimationPose(
  gender: Gender,
  animId: AnimationPresetId,
  timeSec: number,
  propId: HandPropId = 'none',
): EvaluatedBonePose {
  const isF = gender === 'female';
  const spec = ANIMATION_PRESET_MAP[animId] ?? ANIMATION_PRESETS[0];
  const phase =
    spec.duration <= 0
      ? 0
      : spec.loop
        ? (((timeSec % spec.duration) + spec.duration) % spec.duration) / spec.duration
        : clamp01(timeSec / spec.duration);
  const tau = Math.PI * 2;
  const rot: Partial<Record<HumanoidBoneName, [number, number, number]>> = {};
  const armDown = isF ? 0.48 : 0.45;
  const j = getJointPositions(gender);

  if (animId === 'a_pose') {
    return { hipsOffset: [0, 0, 0], rotations: rot };
  }

  if (animId === 'idle') {
    const w = phase * tau;
    const breath = organicBreath(w * 2);
    const breathLag = organicBreath(w * 2 - 0.42);
    const sway = Math.sin(w);
    const swayLag = Math.sin(w - 0.36);
    const glance = Math.sin(w) * 0.085 + Math.sin(w * 2 - 0.5) * 0.025;
    const armIdle = isF ? 0.45 : 0.42;
    const stanceOut = isF ? 0.028 : 0.048;
    const shiftL = Math.max(0, sway);
    const shiftR = Math.max(0, -sway);

    rot.Hips = [0.015, sway * 0.055, sway * 0.036];
    rot.Spine = [-0.008 + breath * 0.006, -sway * 0.024, -sway * 0.022];
    rot.Spine1 = [-0.010 + breath * 0.014, -swayLag * 0.022, -swayLag * 0.016];
    rot.Chest = [-0.016 + breath * 0.024, -swayLag * 0.020, -swayLag * 0.010];
    rot.UpperChest = [breathLag * 0.028, -swayLag * 0.012, 0];
    rot.Neck = [0.012 - breathLag * 0.014, -sway * 0.018 + glance * 0.36, -sway * 0.012];
    rot.NeckUpper = [0.008 - breathLag * 0.010, glance * 0.42, swayLag * 0.018];
    rot.Head = [-0.016 + breathLag * 0.018, glance * 0.52, swayLag * 0.024];

    rot.LeftShoulder = [breathLag * 0.015, -swayLag * 0.025, -0.045 - breath * 0.032];
    rot.RightShoulder = [breathLag * 0.015, swayLag * 0.025, 0.045 + breath * 0.032];
    rot.LeftUpperArm = [-0.04 + breathLag * 0.026 + sway * 0.028, 0.025 + swayLag * 0.018, -(armIdle + breath * 0.026)];
    rot.RightUpperArm = [-0.04 + breathLag * 0.026 - sway * 0.028, -0.025 + swayLag * 0.018, armIdle + breath * 0.026];
    rot.LeftLowerArm = [-0.19 - breathLag * 0.032 + shiftR * 0.02, -0.02, -0.02];
    rot.RightLowerArm = [-0.19 - breathLag * 0.032 + shiftL * 0.02, 0.02, 0.02];
    rot.LeftHand = [breathLag * 0.032 - swayLag * 0.022, -0.01, -0.02];
    rot.RightHand = [breathLag * 0.032 + swayLag * 0.022, 0.01, 0.02];

    rot.LeftUpperLeg = [-0.025 - sway * 0.024, 0.042 + shiftL * 0.02, stanceOut - sway * 0.022];
    rot.RightUpperLeg = [-0.025 + sway * 0.024, -0.042 - shiftR * 0.02, -stanceOut - sway * 0.022];
    rot.LeftLowerLeg = [0.045 + shiftL * 0.075, 0, 0];
    rot.RightLowerLeg = [0.045 + shiftR * 0.075, 0, 0];
    rot.LeftFoot = [-0.022 - shiftL * 0.038, 0, 0];
    rot.RightFoot = [-0.022 - shiftR * 0.038, 0, 0];
    rot.LeftHeel = [shiftR * 0.045, 0, 0];
    rot.RightHeel = [shiftL * 0.045, 0, 0];
    rot.LeftToes = [-shiftL * 0.035, 0, 0];
    rot.RightToes = [-shiftR * 0.035, 0, 0];

    return {
      hipsOffset: [sway * 0.020, -0.005 + breath * 0.0035, 0],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.36 + breathLag * 0.04,
        RightLowerArm: 0.36 + breathLag * 0.04,
        LeftHand: 0.14 + swayLag * 0.02,
        RightHand: 0.14 - swayLag * 0.02,
      },
      axialTwists: {
        LeftUpperArmTwist: swayLag * 0.05,
        RightUpperArmTwist: -swayLag * 0.05,
        LeftLowerArmTwist: 0.14 + breathLag * 0.05,
        RightLowerArmTwist: -0.14 - breathLag * 0.05,
        LeftUpperLegTwist: shiftL * 0.04,
        RightUpperLegTwist: -shiftR * 0.04,
      },
    };
  }

  if (animId === 'walk') {
    const w = phase * tau;
    const stride = isF ? 0.48 : 0.52;
    const armSwing = isF ? 0.40 : 0.45;
    const armWalk = isF ? 0.46 : 0.44;

    // Asymmetric gait curves: rapid forward swing + cushioned heel-strike knee absorption + toe-off push
    const gaitWave = asymWave(w, 0.24);
    const legL = -gaitWave * stride - 0.03;
    const legR = gaitWave * stride - 0.03;
    const swingL = Math.max(0, asymWave(w + 0.55, 0.20));
    const swingR = Math.max(0, -asymWave(w + 0.55, 0.20));
    const absorbL = Math.max(0, Math.cos(w - 0.32)) * 0.16;
    const absorbR = Math.max(0, -Math.cos(w - 0.32)) * 0.16;
    const kneeL = 0.06 + swingL * 0.72 + absorbL;
    const kneeR = 0.06 + swingR * 0.72 + absorbR;

    // True heel-strike -> flat stance -> heel-lift -> toe-off peel
    const heelStrikeL = Math.max(0, Math.cos(w - 0.65)) * 0.18;
    const heelStrikeR = Math.max(0, -Math.cos(w - 0.65)) * 0.18;
    const pushOffL = Math.max(0, Math.cos(w + 0.38));
    const pushOffR = Math.max(0, -Math.cos(w + 0.38));
    const footL = -0.16 * Math.cos(w) + swingL * 0.22 + heelStrikeL - pushOffL * 0.28 - legL * 0.22;
    const footR = 0.16 * Math.cos(w) + swingR * 0.22 + heelStrikeR - pushOffR * 0.28 - legR * 0.22;

    const bob = -0.026 + gaitBounce(w, 0.25) * 0.025;
    const hipTwist = gaitWave * (isF ? 0.125 : 0.090);
    const hipSway = Math.cos(w) * (isF ? 0.044 : 0.028);

    // Phase-delayed S-curve spinal counter-rotation up through UpperChest & cervical stabilization
    const sp0 = asymWave(w - 0.14, 0.20);
    const sp1 = asymWave(w - 0.28, 0.20);
    const sp2 = asymWave(w - 0.42, 0.20);
    const sp3 = asymWave(w - 0.56, 0.20);
    const counterScale = isF ? 0.115 : 0.090;

    rot.Hips = [0.048 + Math.cos(w * 2) * 0.014, hipTwist, hipSway];
    rot.Spine = [0.015, -sp0 * counterScale * 0.36, -hipSway * 0.42];
    rot.Spine1 = [0.018, -sp1 * counterScale * 0.44, -hipSway * 0.36];
    rot.Chest = [0.022 + Math.cos(w * 2 - 0.3) * 0.012, -sp2 * counterScale * 0.48, -hipSway * 0.26];
    rot.UpperChest = [0.018, -sp3 * counterScale * 0.34, -hipSway * 0.12];
    rot.Neck = [-0.018, sp2 * counterScale * 0.34, hipSway * 0.16];
    rot.NeckUpper = [-0.014, sp3 * counterScale * 0.32, hipSway * 0.12];
    rot.Head = [-0.016 + gaitBounce(w, 0.4) * 0.016, sp3 * counterScale * 0.32, -hipSway * 0.28];

    // Active clavicles protract forward and elevate on swing
    rot.LeftShoulder = [sp2 * 0.085, -sp3 * 0.065, -0.05 + Math.cos(w) * 0.032];
    rot.RightShoulder = [-sp2 * 0.085, -sp3 * 0.065, 0.05 + Math.cos(w) * 0.032];

    const armL = asymWave(w - 0.18, 0.22) * armSwing - 0.04;
    const armR = -asymWave(w - 0.18, 0.22) * armSwing - 0.04;
    rot.LeftUpperArm = [armL, 0.02 + sp3 * 0.04, -armWalk];
    rot.RightUpperArm = [armR, -0.02 + sp3 * 0.04, armWalk];
    // Elbow lag & sharp flexion on forward swing, relaxed extension behind hip
    rot.LeftLowerArm = [-0.22 - Math.max(0, -armL) * 0.46 - Math.max(0, Math.cos(w - 0.25)) * 0.10, -0.03, -0.01];
    rot.RightLowerArm = [-0.22 - Math.max(0, -armR) * 0.46 - Math.max(0, -Math.cos(w - 0.25)) * 0.10, 0.03, 0.01];
    // Wrist follow-through drag (keeps palm inward: palm.y < 0.10)
    const wristLagL = Math.cos(w - 0.48) * 0.14;
    const wristLagR = -Math.cos(w - 0.48) * 0.14;
    rot.LeftHand = [wristLagL, -0.02, -0.02];
    rot.RightHand = [wristLagR, 0.02, 0.02];

    const legIn = isF ? 0.038 : 0.016;
    rot.LeftUpperLeg = [legL, 0.042 * gaitWave, legIn - hipSway * 0.48];
    rot.RightUpperLeg = [legR, -0.042 * gaitWave, -legIn - hipSway * 0.48];
    rot.LeftLowerLeg = [kneeL, 0, 0];
    rot.RightLowerLeg = [kneeR, 0, 0];
    rot.LeftFoot = [footL, 0.025 * gaitWave, 0];
    rot.RightFoot = [footR, -0.025 * gaitWave, 0];
    rot.LeftHeel = [heelStrikeL * 1.15 - pushOffL * 0.12, 0, 0];
    rot.RightHeel = [heelStrikeR * 1.15 - pushOffR * 0.12, 0, 0];
    rot.LeftToes = [-pushOffL * 0.44 + swingL * 0.12, 0, 0];
    rot.RightToes = [-pushOffR * 0.44 + swingR * 0.12, 0, 0];

    return {
      hipsOffset: [Math.cos(w) * 0.022, bob, 0],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.46 + asymWave(w - 0.28, 0.15) * 0.12,
        RightLowerArm: 0.46 - asymWave(w - 0.28, 0.15) * 0.12,
        LeftHand: 0.18 + wristLagL * 0.25,
        RightHand: 0.18 + wristLagR * 0.25,
      },
      axialTwists: {
        LeftUpperArmTwist: -armL * 0.22,
        RightUpperArmTwist: -armR * 0.22,
        LeftLowerArmTwist: 0.16 + asymWave(w - 0.30) * 0.14,
        RightLowerArmTwist: -0.16 + asymWave(w - 0.30) * 0.14,
        LeftUpperLegTwist: gaitWave * 0.12,
        RightUpperLegTwist: -gaitWave * 0.12,
        LeftLowerLegTwist: -gaitWave * 0.09,
        RightLowerLegTwist: gaitWave * 0.09,
      },
    };
  }

  if (animId === 'run') {
    const w = phase * tau;
    const stride = isF ? 0.82 : 0.88;
    const armSwing = 0.64;
    const armRun = isF ? 0.56 : 0.54;
    const gaitWave = asymWave(w, 0.26);

    const legL = -gaitWave * stride - 0.09;
    const legR = gaitWave * stride - 0.09;
    const kickL = Math.max(0, asymWave(w + 0.72, 0.22));
    const kickR = Math.max(0, -asymWave(w + 0.72, 0.22));
    const absorbL = Math.max(0, Math.cos(w - 0.28)) * 0.18;
    const absorbR = Math.max(0, -Math.cos(w - 0.28)) * 0.18;
    const kneeL = 0.18 + kickL * 1.26 + absorbL;
    const kneeR = 0.18 + kickR * 1.26 + absorbR;

    const pushL = Math.max(0, Math.cos(w + 0.25));
    const pushR = Math.max(0, -Math.cos(w + 0.25));
    const heelStrikeL = Math.max(0, Math.cos(w - 0.55)) * 0.18;
    const heelStrikeR = Math.max(0, -Math.cos(w - 0.55)) * 0.18;
    const footL = -0.22 * Math.cos(w) + kickL * 0.32 - pushL * 0.24;
    const footR = 0.22 * Math.cos(w) + kickR * 0.32 - pushR * 0.24;

    const bounce = -0.058 + Math.abs(Math.sin(w - 0.15)) * 0.088;
    const hipTwist = gaitWave * 0.16;
    const sp1 = asymWave(w - 0.18, 0.22);
    const sp2 = asymWave(w - 0.32, 0.22);
    const sp3 = asymWave(w - 0.46, 0.22);

    rot.Hips = [0.15 + Math.cos(w * 2) * 0.02, hipTwist, Math.cos(w) * 0.034];
    rot.Spine = [0.065, -sp1 * 0.065, -Math.cos(w) * 0.024];
    rot.Spine1 = [0.060, -sp2 * 0.068, -Math.cos(w) * 0.016];
    rot.Chest = [0.055 + Math.cos(w * 2 - 0.3) * 0.018, -sp2 * 0.072, 0];
    rot.UpperChest = [0.042, -sp3 * 0.052, 0];
    rot.Neck = [-0.075, sp2 * 0.045, 0];
    rot.NeckUpper = [-0.055, sp3 * 0.042, 0];
    rot.Head = [-0.11 + gaitBounce(w, 0.35) * 0.025, sp3 * 0.048, -Math.cos(w) * 0.018];

    rot.LeftShoulder = [sp2 * 0.11, -sp3 * 0.07, -0.05 + Math.cos(w) * 0.036];
    rot.RightShoulder = [-sp2 * 0.11, -sp3 * 0.07, 0.05 + Math.cos(w) * 0.036];
    const armFwdL = Math.max(0, -asymWave(w - 0.12, 0.20));
    const armFwdR = Math.max(0, asymWave(w - 0.12, 0.20));
    const armSwL = asymWave(w - 0.12, 0.20) * armSwing - 0.04;
    const armSwR = -asymWave(w - 0.12, 0.20) * armSwing - 0.04;
    rot.LeftUpperArm = [armSwL, -armFwdL * 0.14, -armRun];
    rot.RightUpperArm = [armSwR, armFwdR * 0.14, armRun];
    rot.LeftLowerArm = [-1.18 - armFwdL * 0.28, -0.34 - armFwdL * 0.14, 0];
    rot.RightLowerArm = [-1.18 - armFwdR * 0.28, 0.34 + armFwdR * 0.14, 0];
    // Preserve runner wrist neutrality (palm inward, thumb up) with snappy sagittal flick
    rot.LeftHand = [0.04 + Math.cos(w - 0.2) * 0.07, -0.07, 0];
    rot.RightHand = [0.04 - Math.cos(w - 0.2) * 0.07, 0.07, 0];

    rot.LeftUpperLeg = [legL, 0.048 * gaitWave, 0.022];
    rot.RightUpperLeg = [legR, -0.048 * gaitWave, -0.022];
    rot.LeftLowerLeg = [kneeL, 0, 0];
    rot.RightLowerLeg = [kneeR, 0, 0];
    rot.LeftFoot = [footL, 0.03 * gaitWave, 0];
    rot.RightFoot = [footR, -0.03 * gaitWave, 0];
    rot.LeftHeel = [heelStrikeL * 1.1 - pushL * 0.14, 0, 0];
    rot.RightHeel = [heelStrikeR * 1.1 - pushR * 0.14, 0, 0];
    rot.LeftToes = [-pushL * 0.46 + kickL * 0.14, 0, 0];
    rot.RightToes = [-pushR * 0.46 + kickR * 0.14, 0, 0];

    return {
      hipsOffset: [Math.cos(w) * 0.014, bounce, 0],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.80 + asymWave(w - 0.2) * 0.06,
        RightLowerArm: 0.80 - asymWave(w - 0.2) * 0.06,
        LeftHand: 0.34,
        RightHand: 0.34,
      },
      axialTwists: {
        LeftUpperArmTwist: -armSwL * 0.22,
        RightUpperArmTwist: -armSwR * 0.22,
        LeftLowerArmTwist: 0.28 + armFwdL * 0.12,
        RightLowerArmTwist: -0.28 - armFwdR * 0.12,
        LeftUpperLegTwist: gaitWave * 0.14,
        RightUpperLegTwist: -gaitWave * 0.14,
        LeftLowerLegTwist: -gaitWave * 0.10,
        RightLowerLegTwist: gaitWave * 0.10,
      },
    };
  }

  if (animId === 'jump') {
    let crouch = 0;
    let air = 0;
    let land = 0;
    if (phase < 0.24) {
      crouch = Math.sin((phase / 0.24) * Math.PI);
    } else if (phase < 0.72) {
      const u = (phase - 0.24) / 0.48;
      air = Math.sin(u * Math.PI);
    } else {
      const u = (phase - 0.72) / 0.28;
      land = Math.sin(u * Math.PI);
      crouch = land * 0.90;
    }

    const airAsym = Math.sin(clamp01((phase - 0.24) / 0.48) * Math.PI * 2) * 0.14 * air;
    const hipDy = air * 0.38 - crouch * 0.17;
    const armUp = air * 0.94 - crouch * 0.56;
    const legBend = crouch * 0.70 + air * 0.52;
    const kneeBend = crouch * 1.20 + air * 0.96;

    // Sequential spinal coil -> mid-air arch -> cushioned landing wave
    rot.Hips = [crouch * 0.18 - air * 0.07, airAsym * 0.4, 0];
    rot.Spine = [crouch * 0.10 - air * 0.06 + land * 0.05, 0, 0];
    rot.Spine1 = [crouch * 0.09 - air * 0.05 + land * 0.06, -airAsym * 0.3, 0];
    rot.Chest = [crouch * 0.08 - air * 0.05 + land * 0.05, -airAsym * 0.3, 0];
    rot.UpperChest = [crouch * 0.04 - air * 0.04 + land * 0.03, 0, 0];
    rot.Neck = [-crouch * 0.11 + air * 0.04, 0, 0];
    rot.NeckUpper = [-crouch * 0.09 + air * 0.03, 0, 0];
    rot.Head = [-crouch * 0.12 + air * 0.06 - land * 0.04, 0, 0];

    rot.LeftShoulder = [-crouch * 0.08 + air * 0.06, 0, -0.05 + air * 0.14];
    rot.RightShoulder = [-crouch * 0.08 + air * 0.06, 0, 0.05 - air * 0.14];
    rot.LeftUpperArm = [-0.25 - armUp + airAsym, 0, -0.44 + air * 0.18];
    rot.RightUpperArm = [-0.25 - armUp - airAsym, 0, 0.44 - air * 0.18];
    rot.LeftLowerArm = [-0.45 - air * 0.52 - land * 0.22, -0.14, 0];
    rot.RightLowerArm = [-0.45 - air * 0.52 - land * 0.22, 0.14, 0];
    // Wrist follow-through drag keeping palms facing inward (palm.y < 0.05)
    rot.LeftHand = [-0.14 * air + 0.16 * land, -0.04, -0.03];
    rot.RightHand = [-0.14 * air + 0.16 * land, 0.04, 0.03];

    rot.LeftUpperLeg = [-legBend - airAsym * 0.9, 0.02, 0.04];
    rot.RightUpperLeg = [-legBend * 0.92 + airAsym * 0.9, -0.02, -0.04];
    rot.LeftLowerLeg = [kneeBend + airAsym * 0.5, 0, 0];
    rot.RightLowerLeg = [kneeBend * 0.94 - airAsym * 0.5, 0, 0];
    rot.LeftFoot = [-crouch * 0.48 + air * 0.42, 0, 0];
    rot.RightFoot = [-crouch * 0.48 + air * 0.42, 0, 0];
    rot.LeftHeel = [land * 0.18, 0, 0];
    rot.RightHeel = [land * 0.18, 0, 0];
    rot.LeftToes = [-crouch * 0.30 + air * 0.24, 0, 0];
    rot.RightToes = [-crouch * 0.30 + air * 0.24, 0, 0];

    return {
      hipsOffset: [0, hipDy, 0],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.72 + air * 0.10,
        RightLowerArm: 0.72 + air * 0.10,
        LeftHand: 0.28,
        RightHand: 0.28,
      },
      axialTwists: {
        LeftUpperArmTwist: armUp * 0.16,
        RightUpperArmTwist: armUp * 0.16,
        LeftLowerArmTwist: 0.24,
        RightLowerArmTwist: -0.24,
      },
    };
  }

  if (animId === 'sit' || animId === 'sit_car_passenger') {
    const isPassenger = animId === 'sit_car_passenger';
    const w = phase * tau;
    const breath = organicBreath(w * 2);
    const breathLag = organicBreath(w * 2 - 0.35);
    const look = Math.sin(w);
    const hipDrop = -(j.hipY - j.kneeY) * (isPassenger ? 0.96 : 0.94);
    const armSit = isF ? 0.58 : 0.56;

    rot.Hips = [isPassenger ? -0.12 : -0.04, look * 0.02, 0];
    rot.Spine = [isPassenger ? 0.04 : 0.025, 0, 0];
    rot.Spine1 = [0.025 + breath * 0.012, isPassenger ? -0.015 : 0, 0];
    rot.Chest = [0.020 + breath * 0.018, isPassenger ? -0.02 : -look * 0.02, 0];
    rot.UpperChest = [breathLag * 0.016, look * 0.018, 0];
    rot.Neck = [-0.02 - breathLag * 0.008, look * (isPassenger ? 0.05 : 0.03), 0];
    rot.NeckUpper = [-0.015, look * (isPassenger ? 0.06 : 0.04), look * 0.012];
    rot.Head = [-0.015 + breathLag * 0.010, look * (isPassenger ? 0.08 : 0.04), look * 0.015];

    rot.LeftShoulder = [0, 0, -0.05 - breath * 0.018];
    rot.RightShoulder = [0, 0, 0.05 + breath * 0.018];
    rot.LeftUpperArm = [isPassenger ? -0.22 : -0.14, -0.08, -armSit - breath * 0.014];
    rot.RightUpperArm = [isPassenger ? -0.20 : -0.14, 0.08, armSit + breath * 0.014];
    rot.LeftLowerArm = [isPassenger ? -0.92 : -0.84 - breathLag * 0.02, -0.34, 0];
    rot.RightLowerArm = [isPassenger ? -0.88 : -0.84 - breathLag * 0.02, 0.34, 0];
    rot.LeftHand = [-0.06 + breathLag * 0.022, 0, 0];
    rot.RightHand = [-0.06 + breathLag * 0.022, 0, 0];

    const thighSpread = isF ? 0.02 : 0.07;
    rot.LeftUpperLeg = [isPassenger ? -1.36 : -1.46, 0.03, thighSpread];
    rot.RightUpperLeg = [isPassenger ? -1.36 : -1.46, -0.03, -thighSpread];
    rot.LeftLowerLeg = [isPassenger ? 1.24 : 1.46, 0, 0];
    rot.RightLowerLeg = [isPassenger ? 1.24 : 1.46, 0, 0];
    rot.LeftFoot = [0.08 + Math.sin(w) * 0.02, 0, 0];
    rot.RightFoot = [0.08 - Math.sin(w) * 0.02, 0, 0];
    rot.LeftToes = [-Math.max(0, Math.sin(w)) * 0.04, 0, 0];
    rot.RightToes = [-Math.max(0, -Math.sin(w)) * 0.04, 0, 0];

    return {
      hipsOffset: [0, hipDrop + breath * 0.0025, isPassenger ? -0.05 : -0.04],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 1.05,
        RightLowerArm: 1.05,
        LeftHand: 0.45,
        RightHand: 0.45,
      },
    };
  }

  if (animId === 'drive') {
    const w = phase * tau;
    const steer = Math.sin(w) * 0.14;
    const steerLag = Math.sin(w - 0.25) * 0.14;
    const breath = organicBreath(w * 2);
    const roadVib = Math.sin(w * 3) * 0.004;
    const hipDrop = -(j.hipY - j.kneeY) * 0.96;

    rot.Hips = [-0.14, 0, steer * 0.14];
    rot.Spine = [0.03, -steer * 0.10, -steer * 0.10];
    rot.Spine1 = [0.03 + breath * 0.008, steer * 0.08, -steerLag * 0.08];
    rot.Chest = [0.03 + breath * 0.014, steer * 0.14, 0];
    rot.UpperChest = [0.02 + breath * 0.010, steerLag * 0.10, 0];
    rot.Neck = [0.02, steer * 0.18, -steer * 0.06];
    rot.NeckUpper = [0.02, steerLag * 0.18, -steerLag * 0.06];
    rot.Head = [0.02, steerLag * 0.32, -steer * 0.12];

    rot.LeftShoulder = [-steer * 0.16, 0.03, -0.05];
    rot.RightShoulder = [steer * 0.16, -0.03, 0.05];
    rot.LeftUpperArm = [-0.88 + steer * 0.42, -0.04, -0.48];
    rot.RightUpperArm = [-0.88 - steer * 0.42, 0.04, 0.48];
    rot.LeftLowerArm = [-0.70 - steer * 0.16, -0.22, 0];
    rot.RightLowerArm = [-0.70 + steer * 0.16, 0.22, 0];
    rot.LeftHand = [0.06 + steerLag * 0.06, -0.10, 0];
    rot.RightHand = [0.06 - steerLag * 0.06, 0.10, 0];

    const pedal = Math.sin(w * 2) * 0.07;
    rot.LeftUpperLeg = [-1.22, 0.02, 0.05];
    rot.RightUpperLeg = [-1.18, -0.02, -0.05];
    rot.LeftLowerLeg = [1.05, 0, 0];
    rot.RightLowerLeg = [0.96, 0, 0];
    rot.LeftFoot = [0.12, 0, 0];
    rot.RightFoot = [0.22 + pedal, 0, 0];
    rot.LeftHeel = [0.04, 0, 0];
    rot.RightHeel = [0.06 + pedal * 0.5, 0, 0];
    rot.RightToes = [-pedal * 0.7, 0, 0];

    return {
      hipsOffset: [0, hipDrop + roadVib, -0.06],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.72 + steer * 0.10,
        RightLowerArm: 0.72 - steer * 0.10,
        LeftHand: 0.28,
        RightHand: 0.28,
      },
      axialTwists: {
        LeftLowerArmTwist: 0.28 + steer * 0.16,
        RightLowerArmTwist: -0.28 + steer * 0.16,
      },
    };
  }

  if (animId === 'talk') {
    const w = phase * tau;
    const g1 = asymWave(w, 0.20);
    const g2 = Math.sin(w * 2 + 0.45);
    const g3 = Math.sin(w - 0.38);
    const g4 = Math.sin(w - 0.62);
    const armTalk = isF ? 0.50 : 0.48;
    const shiftL = Math.max(0, g1);
    const shiftR = Math.max(0, -g1);
    const leftRaise = Math.max(0, Math.sin(w));
    const rightRaise = Math.max(0, -Math.sin(w));

    rot.Hips = [0.02, 0.04 + g1 * 0.055, 0.015 + g1 * 0.026];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.02,
      pitchOsc: Math.sin(w * 2) * 0.015,
      yawBase: 0,
      yawOsc: g1 * 0.12,
      rollBase: 0,
      rollOsc: g3 * 0.04,
      neckPitch: 0.04,
      headPitch: 0.08 + g2 * 0.03,
      headYaw: g3 * 0.16,
      headRoll: g4 * 0.04,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [g3 * 0.02, -g3 * 0.02, -0.042 - g2 * 0.022];
    rot.RightShoulder = [g1 * 0.045 + rightRaise * 0.05, g3 * 0.05, 0.045 + g2 * 0.036 + rightRaise * 0.04];
    rot.LeftUpperArm = [-0.05 + g1 * 0.055, 0.02, -(armTalk - 0.05)];
    rot.RightUpperArm = [-0.38 - rightRaise * 0.52, 0.09 + g3 * 0.08, armTalk + g2 * 0.04 - rightRaise * 0.10];
    rot.LeftLowerArm = [-0.20 - Math.max(0, g2) * 0.09, -0.04, 0];
    rot.RightLowerArm = [-0.78 - rightRaise * 0.38 + g2 * 0.24, 0.22 + g3 * 0.10, 0];
    rot.LeftHand = [0.02 + g3 * 0.06, -0.02, -0.02];
    rot.RightHand = [0.02 + rightRaise * 0.16 - g4 * 0.18, 0.05 + g2 * 0.08, g4 * 0.04];

    rot.LeftUpperLeg = [-0.04 - shiftL * 0.02, 0.04, 0.042];
    rot.RightUpperLeg = [0.02 - shiftR * 0.02, -0.04, -0.042];
    rot.LeftLowerLeg = [0.08 + shiftL * 0.04, 0, 0];
    rot.RightLowerLeg = [0.04 + shiftR * 0.04, 0, 0];
    rot.LeftFoot = [-0.04 - shiftL * 0.02, 0, 0];
    rot.RightFoot = [-0.02 - shiftR * 0.02, 0, 0];
    rot.LeftHeel = [shiftR * 0.04, 0, 0];
    rot.RightHeel = [shiftL * 0.04, 0, 0];

    return {
      hipsOffset: [g1 * 0.018, -0.002 + Math.abs(g2) * 0.003, 0],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.68 + leftRaise * 0.22,
        RightLowerArm: 0.68 + rightRaise * 0.22,
        LeftHand: 0.24 + leftRaise * 0.12,
        RightHand: 0.24 + rightRaise * 0.12,
      },
      axialTwists: {
        LeftLowerArmTwist: 0.24 + leftRaise * 0.16,
        RightLowerArmTwist: -0.24 - rightRaise * 0.16,
      },
    };
  }

  if (animId === 'aim' || animId === 'shoot_pistol' || animId === 'shoot_rifle') {
    const w = phase * tau;
    const breath = organicBreath(w);
    const breathLag = organicBreath(w - 0.35);
    const armAim = isF ? 0.56 : 0.54;
    const recoil =
      animId === 'aim'
        ? 0
        : smoothstep(0.0, 0.14, phase) * (1 - smootherstep(0.18, 0.94, phase));
    const recoilLag =
      animId === 'aim'
        ? 0
        : smoothstep(0.04, 0.22, phase) * (1 - smootherstep(0.24, 0.98, phase));
    const heavyKick = animId === 'shoot_rifle' ? 1.42 : 0.98;

    rot.Hips = [0.06 - 0.05 * recoil, 0.22, 0];
    rot.Spine = [0.025 - 0.04 * recoil * heavyKick, -0.05, 0];
    rot.Spine1 = [0.025 - 0.05 * recoil * heavyKick + breath * 0.008, -0.05, 0];
    rot.Chest = [0.025 - 0.06 * recoilLag * heavyKick + breath * 0.012, -0.06, 0];
    rot.UpperChest = [0.02 - 0.05 * recoilLag, -0.04, 0];
    rot.Neck = [-0.025 + 0.03 * recoilLag, -0.015, 0];
    rot.NeckUpper = [-0.020 + 0.03 * recoilLag, -0.015, 0];
    rot.Head = [-0.02 + 0.045 * recoilLag - breathLag * 0.005, -0.035, 0.02];

    rot.LeftShoulder = [-0.03 * recoilLag, 0.18, -0.05];
    rot.RightShoulder = [0.04 * recoil, -0.06 - 0.05 * recoil, 0.05];
    rot.RightUpperArm = [
      -1.42 - 0.26 * recoil * heavyKick + breath * 0.016,
      0.10,
      armAim - 0.12,
    ];
    rot.RightLowerArm = [-0.14 - 0.20 * recoil, 0.08, 0];
    rot.RightHand = [-0.25 * recoil + 0.04, 0.04, 0];

    rot.LeftUpperArm = [
      -1.24 - 0.18 * recoil * heavyKick + breath * 0.016,
      -0.68,
      -(armAim - 0.14),
    ];
    rot.LeftLowerArm = [-0.62 - 0.14 * recoil, -0.24, 0];
    rot.LeftHand = [0.04 - 0.08 * recoil, -0.08, 0];

    rot.LeftUpperLeg = [-0.24 - 0.02 * recoil, 0.04, 0.07];
    rot.RightUpperLeg = [0.16, -0.08, -0.07];
    rot.LeftLowerLeg = [0.32 + 0.04 * recoil, 0, 0];
    rot.RightLowerLeg = [0.14 + 0.02 * recoil, 0, 0];
    rot.LeftFoot = [-0.10 - 0.02 * recoil, 0, 0];
    rot.RightFoot = [-0.22, 0, 0];
    rot.RightHeel = [0.14, 0, 0];
    rot.RightToes = [-0.18, 0, 0];

    return {
      hipsOffset: [0, -0.032 + breath * 0.0025 - 0.006 * recoil, -0.04 * recoil * heavyKick],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.92,
        RightLowerArm: 0.72,
        LeftHand: 0.32,
        RightHand: 0.22,
      },
      axialTwists: {
        LeftLowerArmTwist: 0.34,
        RightLowerArmTwist: -0.28 - 0.12 * recoil,
      },
    };
  }

  if (animId === 'wake_up_bed') {
    const clampedSec = clamp01(timeSec / spec.duration) * spec.duration;
    return evaluateWakeUpBedPose(gender, clampedSec, propId);
  }

  if (animId === 'reload') {
    const wepClass = classifyWeaponPropForReload(propId);
    const lerp = THREE.MathUtils.lerp;
    const armAim = isF ? 0.56 : 0.54;
    const breath = organicBreath(phase * tau);

    // 5 smooth biomechanical reload stages tailored per firearm geometry class
    const cantWorkspace = smootherstep(0.0, 0.18, phase) * (1 - smootherstep(0.84, 1.0, phase));

    if (wepClass === 'rifle') {
      const dropOldMag = smootherstep(0.14, 0.30, phase) * (1 - smootherstep(0.32, 0.44, phase));
      const reachPouch = smootherstep(0.32, 0.46, phase) * (1 - smootherstep(0.48, 0.62, phase));
      const insertMag = smootherstep(0.50, 0.64, phase) * (1 - smootherstep(0.68, 0.80, phase));
      const tapMag = Math.sin(clamp01((phase - 0.62) / 0.10) * Math.PI);
      const rackBolt = smootherstep(0.72, 0.82, phase) * (1 - smootherstep(0.84, 0.96, phase));

      rot.Hips = [0.08 + 0.03 * reachPouch, 0.24 - 0.05 * reachPouch, -0.02 * cantWorkspace];
      rot.Spine = [0.05 + 0.05 * cantWorkspace, -0.09, -0.04 * cantWorkspace];
      rot.Spine1 = [0.02 + 0.02 * cantWorkspace + breath * 0.008, -0.04, -0.02 * cantWorkspace];
      rot.Chest = [0.05 + 0.05 * cantWorkspace, -0.09, -0.04 * cantWorkspace];
      rot.UpperChest = [0.02 + 0.03 * cantWorkspace, -0.04 - 0.03 * rackBolt, 0];
      rot.Neck = [0.04 * cantWorkspace, -0.02, 0];
      rot.NeckUpper = [0.03 * cantWorkspace, -0.02, 0.02 * cantWorkspace];
      rot.Head = [0.10 * cantWorkspace - 0.02 + 0.04 * tapMag, -0.04, 0.04 * cantWorkspace];

      rot.LeftShoulder = [0, lerp(0.24, 0.10, reachPouch) + 0.08 * rackBolt, -0.05 - 0.05 * reachPouch];
      rot.RightShoulder = [0.02 * rackBolt, lerp(0.16, 0.22, cantWorkspace), 0.04];

      // Right hand seats rifle stock firmly at shoulder pocket and cants receiver smoothly for mag access
      rot.RightUpperArm = [
        lerp(-0.56, -0.52, cantWorkspace) - 0.05 * tapMag - 0.05 * rackBolt,
        lerp(0.78, 0.84, cantWorkspace),
        lerp(0.96, 0.98, cantWorkspace),
      ];
      rot.RightLowerArm = [lerp(-1.68, -1.72, cantWorkspace) + 0.08 * rackBolt, 0.36, 0];
      rot.RightHand = [lerp(-0.20, -0.10, cantWorkspace), lerp(0.44, 0.48, cantWorkspace), lerp(-0.46, -0.64, cantWorkspace)];

      // Left arm smoothly drives from handguard -> magwell -> pouch -> magwell -> charging handle -> handguard
      rot.LeftUpperArm = [
        -0.78 + 0.44 * reachPouch - 0.06 * rackBolt,
        -0.44 + 0.26 * reachPouch - 0.10 * dropOldMag,
        -(armAim - 0.16),
      ];
      rot.LeftLowerArm = [
        -0.98 - 0.24 * dropOldMag - 0.22 * insertMag - 0.26 * rackBolt + 0.24 * reachPouch,
        -0.24,
        0,
      ];
      rot.LeftHand = [0.06 * insertMag + 0.05 * rackBolt, -0.08, -0.06 * reachPouch];

      rot.LeftUpperLeg = [-0.22 - 0.04 * cantWorkspace, 0.04, 0.07];
      rot.RightUpperLeg = [0.16, -0.06, -0.07];
      rot.LeftLowerLeg = [0.30 + 0.06 * cantWorkspace, 0, 0];
      rot.RightLowerLeg = [0.14 + 0.04 * rackBolt, 0, 0];
      rot.LeftFoot = [-0.08 - 0.02 * cantWorkspace, 0, 0];
      rot.RightFoot = [-0.20, 0, 0];
      rot.RightHeel = [0.14, 0, 0];
      rot.RightToes = [-0.16, 0, 0];

      return {
        hipsOffset: [0.012 * reachPouch, -0.032 - 0.010 * cantWorkspace, -0.016 * rackBolt],
        rotations: rot,
        axialRolls: {
          LeftLowerArm: lerp(0.84, 0.68, reachPouch),
          RightLowerArm: lerp(0.74, 0.88, cantWorkspace),
          LeftHand: 0.26,
          RightHand: 0.24,
        },
        axialTwists: {
          LeftUpperArmTwist: -0.18 * reachPouch,
          LeftLowerArmTwist: 0.30 - 0.18 * reachPouch,
          RightLowerArmTwist: -0.32 - 0.10 * cantWorkspace,
        },
      };
    }

    if (wepClass === 'shotgun') {
      const shell1Reach = smootherstep(0.12, 0.24, phase) * (1 - smootherstep(0.26, 0.38, phase));
      const shell1Feed = smootherstep(0.26, 0.38, phase) * (1 - smootherstep(0.40, 0.50, phase));
      const shell2Reach = smootherstep(0.42, 0.52, phase) * (1 - smootherstep(0.54, 0.64, phase));
      const shell2Feed = smootherstep(0.54, 0.66, phase) * (1 - smootherstep(0.66, 0.76, phase));
      const reachCycle = Math.max(shell1Reach, shell2Reach);
      const feedCycle = Math.max(shell1Feed, shell2Feed);
      const pumpPull = smootherstep(0.76, 0.85, phase) * (1 - smootherstep(0.86, 0.96, phase));

      rot.Hips = [0.08 + 0.02 * reachCycle, 0.22 - 0.04 * reachCycle, -0.02 * cantWorkspace];
      rot.Spine = [0.05 + 0.06 * cantWorkspace, -0.08, -0.05 * cantWorkspace];
      rot.Spine1 = [0.02 + 0.03 * cantWorkspace + breath * 0.008, -0.04, -0.02 * cantWorkspace];
      rot.Chest = [0.05 + 0.06 * cantWorkspace, -0.08, -0.04 * cantWorkspace];
      rot.UpperChest = [0.02 + 0.03 * cantWorkspace, -0.03 - 0.03 * pumpPull, 0];
      rot.Neck = [0.04 * cantWorkspace, -0.02, 0];
      rot.NeckUpper = [0.03 * cantWorkspace, -0.02, 0.02 * cantWorkspace];
      rot.Head = [0.11 * cantWorkspace - 0.02, -0.03, 0.04 * cantWorkspace];

      rot.LeftShoulder = [0, 0.24 - 0.08 * reachCycle, -0.05 - 0.05 * reachCycle];
      rot.RightShoulder = [0.02 * pumpPull, lerp(0.16, 0.22, cantWorkspace), 0.04];

      // Right hand seats shotgun stock firmly at shoulder and rolls loading port open smoothly
      rot.RightUpperArm = [
        lerp(-0.56, -0.52, cantWorkspace) - 0.06 * pumpPull,
        lerp(0.78, 0.84, cantWorkspace),
        lerp(0.96, 0.98, cantWorkspace),
      ];
      rot.RightLowerArm = [lerp(-1.68, -1.72, cantWorkspace) + 0.08 * pumpPull, 0.36, 0];
      rot.RightHand = [lerp(-0.20, -0.10, cantWorkspace), lerp(0.44, 0.48, cantWorkspace), lerp(-0.46, -0.72, cantWorkspace)];

      rot.LeftUpperArm = [
        -0.78 + 0.42 * reachCycle - 0.12 * feedCycle,
        -0.44 + 0.26 * reachCycle - 0.10 * feedCycle,
        -(armAim - 0.16),
      ];
      rot.LeftLowerArm = [-0.96 + 0.24 * reachCycle - 0.28 * feedCycle - 0.24 * pumpPull, -0.24, 0];
      rot.LeftHand = [0.08 * feedCycle, -0.08, -0.06 * reachCycle];

      rot.LeftUpperLeg = [-0.22 - 0.04 * cantWorkspace, 0.04, 0.07];
      rot.RightUpperLeg = [0.16, -0.06, -0.07];
      rot.LeftLowerLeg = [0.30 + 0.05 * cantWorkspace, 0, 0];
      rot.RightLowerLeg = [0.14 + 0.03 * pumpPull, 0, 0];
      rot.LeftFoot = [-0.08, 0, 0];
      rot.RightFoot = [-0.20, 0, 0];
      rot.RightHeel = [0.14, 0, 0];
      rot.RightToes = [-0.16, 0, 0];

      return {
        hipsOffset: [0.010 * reachCycle, -0.032 - 0.010 * cantWorkspace, -0.02 * pumpPull],
        rotations: rot,
        axialRolls: {
          LeftLowerArm: lerp(0.84, 0.66, reachCycle),
          RightLowerArm: lerp(0.76, 0.90, cantWorkspace),
          LeftHand: 0.26,
          RightHand: 0.26,
        },
        axialTwists: {
          LeftUpperArmTwist: -0.16 * reachCycle,
          LeftLowerArmTwist: 0.28 - 0.16 * reachCycle,
          RightLowerArmTwist: -0.34 - 0.12 * cantWorkspace,
        },
      };
    }

    // Handgun ('pistol' / 'tactical' / default): inward chest-workspace cant -> belt mag -> magwell insert -> slide rack -> ready
    const reachBelt = smootherstep(0.14, 0.34, phase) * (1 - smootherstep(0.36, 0.52, phase));
    const insertMag = smootherstep(0.42, 0.64, phase) * (1 - smootherstep(0.68, 0.78, phase));
    const seatTap = Math.sin(clamp01((phase - 0.62) / 0.10) * Math.PI);
    const rackSlide = smootherstep(0.74, 0.85, phase) * (1 - smootherstep(0.86, 0.96, phase));

    rot.Hips = [0.07 + 0.02 * reachBelt, 0.20 - 0.04 * reachBelt, -0.02 * cantWorkspace];
    rot.Spine = [0.04 + 0.05 * cantWorkspace, -0.08, 0];
    rot.Spine1 = [0.02 + 0.02 * cantWorkspace + breath * 0.008, -0.04, 0];
    rot.Chest = [0.04 + 0.05 * cantWorkspace, -0.08, 0];
    rot.UpperChest = [0.02 + 0.02 * cantWorkspace, -0.04 - 0.03 * rackSlide, 0];
    rot.Neck = [0.04 * cantWorkspace, -0.02, 0];
    rot.NeckUpper = [0.03 * cantWorkspace, -0.02, 0];
    rot.Head = [0.10 * cantWorkspace - 0.02 + 0.04 * seatTap, -0.04, 0];

    rot.LeftShoulder = [0, lerp(0.22, 0.08, reachBelt) + 0.10 * rackSlide, -0.05 - 0.05 * reachBelt];
    rot.RightShoulder = [0.02 * rackSlide, lerp(0.14, 0.22, cantWorkspace), 0.04];

    // Right hand brings handgun smoothly in front of sternum so magwell & slide sit inside left-arm reach
    rot.RightUpperArm = [
      lerp(-1.26, -0.84, cantWorkspace) - 0.12 * rackSlide - 0.06 * seatTap,
      lerp(0.32, 0.48, cantWorkspace),
      armAim - 0.16,
    ];
    rot.RightLowerArm = [lerp(-0.46, -1.12, cantWorkspace) + 0.22 * rackSlide, 0.24, 0];
    rot.RightHand = [0.06 * cantWorkspace - 0.06 * rackSlide, 0.10 * cantWorkspace, 0.28 * cantWorkspace];

    // Left arm keyframe pose (smoothly guides belt draw between IK phases)
    rot.LeftUpperArm = [
      lerp(-0.98, -0.32, reachBelt) - 0.06 * insertMag - 0.10 * rackSlide,
      lerp(-0.42, -0.10, reachBelt) - 0.08 * insertMag,
      -(armAim - 0.16),
    ];
    rot.LeftLowerArm = [
      lerp(-0.74, -0.44, reachBelt) - 0.56 * insertMag - 0.44 * rackSlide,
      -0.24,
      0,
    ];
    rot.LeftHand = [0.08 * insertMag + 0.04 + 0.05 * rackSlide, -0.08, -0.05 * reachBelt];

    rot.LeftUpperLeg = [-0.22 - 0.03 * cantWorkspace, 0.04, 0.07];
    rot.RightUpperLeg = [0.16, -0.06, -0.07];
    rot.LeftLowerLeg = [0.30 + 0.04 * cantWorkspace, 0, 0];
    rot.RightLowerLeg = [0.14 + 0.03 * rackSlide, 0, 0];
    rot.LeftFoot = [-0.08, 0, 0];
    rot.RightFoot = [-0.20, 0, 0];
    rot.RightHeel = [0.14, 0, 0];
    rot.RightToes = [-0.16, 0, 0];

    return {
      hipsOffset: [0.010 * reachBelt, -0.030 - 0.010 * cantWorkspace, -0.015 * rackSlide],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: lerp(0.92, 0.62, reachBelt),
        RightLowerArm: lerp(0.74, 0.90, cantWorkspace),
        LeftHand: 0.28,
        RightHand: 0.24,
      },
      axialTwists: {
        LeftUpperArmTwist: -0.16 * reachBelt,
        LeftLowerArmTwist: 0.30 - 0.16 * reachBelt,
        RightLowerArmTwist: -0.30 - 0.12 * cantWorkspace,
      },
    };
  }

  if (animId === 'crouch') {
    const w = phase * tau;
    const breath = organicBreath(w);
    const breathLag = organicBreath(w - 0.45);
    const glance = Math.sin(w) * 0.06 + Math.sin(w * 2) * 0.025;
    const shift = Math.sin(w) * 0.012;
    const hipDrop = -(j.hipY - j.kneeY) * 0.62;
    const armCrouch = isF ? 0.52 : 0.50;
    const isTacticalHold =
      propId === 'pistol' ||
      propId === 'tactical' ||
      propId === 'rifle' ||
      propId === 'shotgun' ||
      propId === 'binoculars';

    rot.Hips = [0.22, 0.08 + glance * 0.18, shift * 0.8];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.22,
      pitchOsc: breath * 0.024,
      yawBase: -0.08,
      yawOsc: glance * 0.22,
      rollBase: 0,
      rollOsc: -shift * 0.6,
      neckPitch: -0.16,
      headPitch: -0.16 + breathLag * 0.016,
      headYaw: glance * 0.85,
      headRoll: glance * 0.22,
      phaseW: w,
      lagRad: 0.42,
    });

    rot.LeftShoulder = [breath * 0.012, 0, -0.04 - breath * 0.014];
    rot.RightShoulder = [breath * 0.012, 0, 0.04 + breath * 0.014];
    if (isTacticalHold) {
      rot.LeftUpperArm = [-0.52 + breath * 0.018, -0.08, -armCrouch];
      rot.RightUpperArm = [-0.60 + breath * 0.018, 0.08, armCrouch];
      rot.LeftLowerArm = [-0.88 - breathLag * 0.022, -0.28, 0];
      rot.RightLowerArm = [-0.95 - breathLag * 0.022, 0.28, 0];
    } else {
      rot.LeftUpperArm = [-0.16 + breath * 0.016, -0.03, -armCrouch];
      rot.RightUpperArm = [-0.18 + breath * 0.016, 0.03, armCrouch];
      rot.LeftLowerArm = [-0.40 - breathLag * 0.022, -0.08, 0];
      rot.RightLowerArm = [-0.42 - breathLag * 0.022, 0.08, 0];
    }
    rot.LeftHand = [0.04 + breathLag * 0.02, -0.04, 0];
    rot.RightHand = [0.04 + breathLag * 0.02, 0.04, 0];

    rot.LeftUpperLeg = [-1.05 + breath * 0.01, 0.06, 0.09];
    rot.RightUpperLeg = [-0.86 + breath * 0.01, -0.06, -0.09];
    rot.LeftLowerLeg = [1.52, 0, 0];
    rot.RightLowerLeg = [1.38, 0, 0];
    rot.LeftFoot = [-0.55, 0, 0];
    rot.RightFoot = [-0.58, 0, 0];
    rot.RightHeel = [0.16, 0, 0];
    rot.RightToes = [-0.26, 0, 0];

    return {
      hipsOffset: [shift, hipDrop + breath * 0.004, -0.05],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.88 + breath * 0.02,
        RightLowerArm: 0.88 + breath * 0.02,
        LeftHand: 0.36,
        RightHand: 0.36,
      },
      axialTwists: {
        LeftLowerArmTwist: 0.30,
        RightLowerArmTwist: -0.30,
      },
    };
  }

  if (animId === 'wounded_walk') {
    const w = phase * tau;
    const limpSwing = asymWave(w, 0.36);
    const limpLegL = -limpSwing * 0.44;
    const limpLegR = asymWave(w + Math.PI, 0.22) * 0.24 - 0.08;
    const dip = -0.075 - Math.max(0, Math.sin(w)) * 0.048;
    const list = -0.08 + Math.sin(w) * 0.055;
    const swingL = Math.max(0, Math.sin(w + 0.55));
    const swingR = Math.max(0, -Math.sin(w + 0.55));

    rot.Hips = [0.16 + Math.cos(w) * 0.02, Math.sin(w) * 0.065, list];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.38,
      pitchOsc: Math.sin(w) * 0.04,
      yawBase: 0.14,
      yawOsc: -Math.sin(w) * 0.06,
      rollBase: 0.11,
      rollOsc: -Math.sin(w) * 0.045,
      neckPitch: -0.14,
      headPitch: -0.08 + Math.sin(w * 2) * 0.035,
      headYaw: Math.sin(w) * 0.05,
      headRoll: 0.06,
      phaseW: w,
      lagRad: 0.45,
    });

    rot.LeftShoulder = [0.06, 0.12, -0.08];
    rot.RightShoulder = [-0.02 + Math.sin(w) * 0.03, 0, 0.04 + Math.cos(w) * 0.02];
    // Left hand clutches lower chest/ribs wound; right arm hangs/balances heavily with lag
    rot.LeftUpperArm = [-0.34 + Math.sin(w) * 0.03, -0.22, -armDown + 0.08];
    rot.LeftLowerArm = [-1.18 - Math.cos(w) * 0.04, -0.36, 0];
    rot.LeftHand = [0.10, -0.10, 0];
    rot.RightUpperArm = [-0.08 - Math.sin(w) * 0.16, 0.02, armDown + 0.04];
    rot.RightLowerArm = [-0.22 - Math.max(0, -Math.sin(w - 0.3)) * 0.14, 0.06, 0];
    rot.RightHand = [0.04 - Math.sin(w - 0.55) * 0.08, 0.04, 0];

    rot.LeftUpperLeg = [limpLegL, 0, 0.04];
    rot.RightUpperLeg = [limpLegR, 0, -0.05];
    rot.LeftLowerLeg = [0.24 + swingL * 0.48, 0, 0];
    rot.RightLowerLeg = [0.36 + swingR * 0.18, 0, 0];
    rot.LeftFoot = [-0.12 - Math.cos(w) * 0.08 + swingL * 0.10, 0, 0];
    rot.RightFoot = [-0.08 + Math.cos(w) * 0.06, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.25)) * 0.12, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.25)) * 0.10, 0, 0];
    rot.LeftToes = [-swingL * 0.20, 0, 0];
    rot.RightToes = [-swingR * 0.16, 0, 0];

    return {
      hipsOffset: [Math.sin(w) * 0.028, dip, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.9, RightLowerArm: 0.45, LeftHand: 0.35, RightHand: 0.18 },
      axialTwists: { LeftLowerArmTwist: 0.32, RightLowerArmTwist: -0.14 - Math.sin(w) * 0.08 },
    };
  }

  if (animId === 'kneel_wounded') {
    const w = phase * tau;
    const breath = organicBreath(w);
    const breathLag = organicBreath(w - 0.45);
    const hipDrop = -(j.hipY - j.kneeY) * 0.88;

    rot.Hips = [0.24, 0.12, -0.05 + breath * 0.015];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.48,
      pitchOsc: breath * 0.055,
      yawBase: -0.10,
      yawOsc: Math.sin(w) * 0.025,
      rollBase: 0.06,
      rollOsc: breath * 0.018,
      neckPitch: -0.14,
      headPitch: -0.06 + breathLag * 0.05,
      headYaw: 0.05 + Math.sin(w) * 0.03,
      headRoll: 0.06,
      phaseW: w,
      lagRad: 0.45,
    });

    rot.LeftShoulder = [0.06 + breath * 0.02, 0.10, -0.08];
    rot.RightShoulder = [breath * 0.02, 0, 0.04 + breath * 0.02];
    rot.LeftUpperArm = [-0.36 + breath * 0.02, -0.24, -armDown + 0.08];
    rot.LeftLowerArm = [-1.20 - breathLag * 0.03, -0.36, 0];
    rot.LeftHand = [0.08, -0.08, 0];
    rot.RightUpperArm = [-0.14 + breath * 0.02, 0.04, armDown + 0.04];
    rot.RightLowerArm = [-0.28 - breathLag * 0.03, 0.06, 0];
    rot.RightHand = [0.04 + breathLag * 0.04, 0.04, 0];

    rot.LeftUpperLeg = [-1.22, 0.04, 0.08];
    rot.LeftLowerLeg = [1.34, 0, 0];
    rot.LeftFoot = [-0.15, 0, 0];
    rot.RightUpperLeg = [0.10, -0.04, -0.08];
    rot.RightLowerLeg = [1.56, 0, 0];
    rot.RightFoot = [0.38, 0, 0];
    rot.RightToes = [-0.30, 0, 0];

    return {
      hipsOffset: [0, hipDrop + breath * 0.007, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.95, RightLowerArm: 0.70, LeftHand: 0.32, RightHand: 0.24 },
      axialTwists: { LeftLowerArmTwist: 0.34, RightLowerArmTwist: -0.22 },
    };
  }

  if (animId === 'hands_up') {
    const w = phase * tau;
    const tremble = Math.sin(w * 2) * 0.022;
    const breath = organicBreath(w);
    const glance = Math.sin(w) * 0.075;
    const shift = Math.sin(w) * 0.010;

    rot.Hips = [-0.02, glance * 0.16, shift * 0.7];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.08,
      pitchOsc: breath * 0.026,
      yawBase: 0,
      yawOsc: glance * 0.24,
      rollBase: 0,
      rollOsc: -shift * 0.5,
      neckPitch: 0.01,
      headPitch: 0.02 + breath * 0.018,
      headYaw: glance * 0.90,
      headRoll: glance * 0.16,
      phaseW: w,
      lagRad: 0.40,
    });

    rot.LeftShoulder = [0, 0, 0.16 + breath * 0.02];
    rot.RightShoulder = [0, 0, -0.16 - breath * 0.02];
    rot.LeftUpperArm = [-1.52 + tremble, -0.12, 0.18 + breath * 0.02];
    rot.RightUpperArm = [-1.52 - tremble, 0.12, -0.18 - breath * 0.02];
    rot.LeftLowerArm = [-1.18 + breath * 0.045, -0.14, 0];
    rot.RightLowerArm = [-1.18 + breath * 0.045, 0.14, 0];
    rot.LeftHand = [0.12 + tremble * 0.8, 0, 0];
    rot.RightHand = [0.12 - tremble * 0.8, 0, 0];

    rot.LeftUpperLeg = [-0.04, 0.05, 0.07];
    rot.RightUpperLeg = [-0.04, -0.05, -0.07];
    rot.LeftLowerLeg = [0.08, 0, 0];
    rot.RightLowerLeg = [0.08, 0, 0];
    rot.LeftHeel = [Math.max(0, shift * 4), 0, 0];
    rot.RightHeel = [Math.max(0, -shift * 4), 0, 0];

    return {
      hipsOffset: [shift, -0.01 + breath * 0.002, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.25, RightLowerArm: 0.25, LeftHand: 0.1, RightHand: 0.1 },
      axialTwists: { LeftLowerArmTwist: 0.10, RightLowerArmTwist: -0.10 },
    };
  }

  if (animId === 'kneel_hands_behind') {
    const w = phase * tau;
    const breath = organicBreath(w);
    const glance = Math.sin(w) * 0.055;
    const hipDrop = -(j.hipY - j.kneeY) * 0.92;

    rot.Hips = [0.08, 0, Math.sin(w) * 0.012];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.12,
      pitchOsc: breath * 0.028,
      yawBase: 0,
      yawOsc: glance * 0.2,
      rollBase: 0,
      rollOsc: -Math.sin(w) * 0.01,
      neckPitch: 0.10,
      headPitch: 0.18 + breath * 0.022,
      headYaw: glance,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.42,
    });

    rot.LeftShoulder = [0, -0.06, 0.10 + breath * 0.018];
    rot.RightShoulder = [0, 0.06, -0.10 - breath * 0.018];
    rot.LeftUpperArm = [-1.42 + breath * 0.02, 0.36, 0.22];
    rot.RightUpperArm = [-1.42 + breath * 0.02, -0.36, -0.22];
    rot.LeftLowerArm = [-1.92 - breath * 0.02, -0.34, 0];
    rot.RightLowerArm = [-1.92 - breath * 0.02, 0.34, 0];

    rot.LeftUpperLeg = [0.05, 0.04, 0.08];
    rot.RightUpperLeg = [0.05, -0.04, -0.08];
    rot.LeftLowerLeg = [1.65, 0, 0];
    rot.RightLowerLeg = [1.65, 0, 0];
    rot.LeftFoot = [0.45, 0, 0];
    rot.RightFoot = [0.45, 0, 0];
    rot.LeftToes = [-0.32, 0, 0];
    rot.RightToes = [-0.32, 0, 0];

    return {
      hipsOffset: [0, hipDrop + breath * 0.002, -0.04],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.45, RightLowerArm: 0.45, LeftHand: 0.2, RightHand: 0.2 },
      axialTwists: { LeftUpperArmTwist: 0.16, RightUpperArmTwist: -0.16 },
    };
  }

  if (animId === 'hit_react') {
    const hitUp = smoothstep(0.0, 0.22, phase);
    const hitDown = 1 - smoothstep(0.26, 1.0, phase);
    const recoil = hitUp * hitDown;
    const lagSpine = smoothstep(0.04, 0.26, phase) * (1 - smoothstep(0.32, 1.0, phase));
    const lagNeck = smoothstep(0.08, 0.32, phase) * (1 - smoothstep(0.38, 1.0, phase));

    rot.Hips = [-0.14 * recoil + 0.03, 0.26 * recoil, -0.06 * recoil];
    rot.Spine = [-0.22 * recoil, -0.10 * recoil, 0.04 * recoil];
    rot.Spine1 = [-0.18 * lagSpine, -0.08 * lagSpine, 0.03 * lagSpine];
    rot.Chest = [-0.24 * lagSpine, -0.10 * lagSpine, 0.03 * lagSpine];
    rot.UpperChest = [-0.18 * lagNeck, -0.04 * lagNeck, 0];
    rot.Neck = [-0.18 * lagNeck, 0.10 * lagNeck, 0];
    rot.NeckUpper = [-0.16 * lagNeck, 0.08 * lagNeck, -0.04 * lagNeck];
    rot.Head = [-0.28 * lagNeck, 0.16 * lagNeck, -0.08 * lagNeck];

    rot.LeftShoulder = [-0.04 * recoil, -0.05 * recoil, -0.06 - 0.06 * recoil];
    rot.RightShoulder = [-0.04 * recoil, -0.05 * recoil, 0.06 + 0.06 * recoil];
    rot.LeftUpperArm = [-0.35 * recoil - 0.12, -0.22 * recoil, -(armDown + 0.28 * recoil)];
    rot.RightUpperArm = [-0.25 * recoil - 0.12, 0.24 * recoil, armDown + 0.34 * recoil];
    rot.LeftLowerArm = [-0.45 - 0.25 * lagSpine, -0.16, 0];
    rot.RightLowerArm = [-0.50 - 0.20 * lagSpine, 0.18, 0];
    rot.LeftHand = [-0.16 * lagNeck, -0.06, -0.08 * lagNeck];
    rot.RightHand = [-0.16 * lagNeck, 0.06, 0.08 * lagNeck];

    rot.LeftUpperLeg = [-0.22 * recoil - 0.04, 0.05, 0.07];
    rot.RightUpperLeg = [0.16 * recoil + 0.02, -0.06, -0.07];
    rot.LeftLowerLeg = [0.38 * recoil + 0.08, 0, 0];
    rot.RightLowerLeg = [0.18 * recoil + 0.06, 0, 0];
    rot.LeftFoot = [-0.14 * recoil, 0, 0];
    rot.RightFoot = [-0.12 * recoil, 0, 0];
    rot.RightHeel = [0.14 * recoil, 0, 0];
    rot.RightToes = [-0.16 * recoil, 0, 0];

    return {
      hipsOffset: [0, -0.075 * recoil, -0.14 * recoil],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.45, RightLowerArm: 0.48, LeftHand: 0.18, RightHand: 0.18 },
      axialTwists: {
        LeftUpperArmTwist: -0.18 * recoil,
        RightUpperArmTwist: 0.18 * recoil,
      },
    };
  }

  if (animId === 'death' || animId === 'death_fall_back' || animId === 'dead_lying') {
    const isLyingStatic = animId === 'dead_lying';
    const buckle = isLyingStatic ? 0 : smoothstep(0.0, 0.36, phase);
    const fall = isLyingStatic ? 1 : smoothstep(0.24, 0.92, phase);
    const settle = isLyingStatic ? 1 : smoothstep(0.75, 1.0, phase);
    const floorHipY = 0.145;
    const totalDrop = -(j.hipY - floorHipY);
    const hipDrop = isLyingStatic ? totalDrop : buckle * -0.32 + fall * (totalDrop + 0.32);

    rot.Hips = [-1.49 * fall + 0.18 * buckle * (1 - fall), 0.12 * fall, 0.11 * fall];
    rot.Spine = [0.06 * fall - 0.18 * buckle * (1 - fall), -0.06 * fall, 0.04 * fall];
    rot.Spine1 = [0.03 * fall - 0.08 * buckle * (1 - fall), -0.03 * fall, 0.02 * fall];
    rot.Chest = [0.04 * fall - 0.16 * buckle * (1 - fall), -0.04 * fall, 0];
    rot.UpperChest = [0.02 * fall, 0, 0];
    rot.Neck = [0.14 * fall, 0.16 * fall, 0.08 * fall];
    rot.NeckUpper = [0.10 * fall - 0.04 * settle, 0.12 * fall, 0.06 * fall];
    rot.Head = [0.18 * fall - 0.12 * settle, 0.22 * fall, 0.14 * fall];

    rot.LeftShoulder = [0, 0, -0.04 + 0.10 * fall];
    rot.RightShoulder = [0, 0, 0.04 - 0.10 * fall];
    rot.LeftUpperArm = [-0.22 * buckle * (1 - fall) + 0.06 * fall, -0.10 * fall, -(armDown - 0.58 * fall)];
    rot.RightUpperArm = [-0.16 * buckle * (1 - fall) + 0.08 * fall, 0.12 * fall, armDown - 0.68 * fall];
    rot.LeftLowerArm = [-0.24 * (1 - fall) - 0.04 * fall, -0.06 * fall, -0.10 * fall];
    rot.RightLowerArm = [-0.20 * (1 - fall) - 0.05 * fall, 0.06 * fall, 0.12 * fall];
    rot.LeftHand = [0.04 * fall, 0, 0];
    rot.RightHand = [0.04 * fall, 0, 0];

    rot.LeftUpperLeg = [-0.62 * buckle * (1 - 0.78 * fall) - 0.08 * fall, 0.08 * fall, 0.14 * fall];
    rot.RightUpperLeg = [-0.48 * buckle * (1 - 0.88 * fall) - 0.04 * fall, -0.08 * fall, -0.18 * fall];
    rot.LeftLowerLeg = [1.10 * buckle * (1 - 0.86 * fall) + 0.12 * fall, 0, 0];
    rot.RightLowerLeg = [0.92 * buckle * (1 - 0.90 * fall) + 0.06 * fall, 0, 0];
    rot.LeftFoot = [0.24 * fall, 0, 0];
    rot.RightFoot = [0.28 * fall, 0, 0];

    return {
      hipsOffset: [0.02 * fall, hipDrop, -0.18 * fall],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.24, RightLowerArm: 0.26, LeftHand: 0.10, RightHand: 0.10 },
      axialTwists: { LeftLowerArmTwist: 0.10, RightLowerArmTwist: -0.12 },
    };
  }

  if (animId === 'death_fall_forward') {
    const buckle = smoothstep(0.0, 0.34, phase);
    const fall = smoothstep(0.22, 0.92, phase);
    const floorHipY = 0.145;
    const totalDrop = -(j.hipY - floorHipY);
    const hipDrop = buckle * -0.34 + fall * (totalDrop + 0.34);

    // Rotate +1.48 rad forward onto chest/stomach (+Z floor direction)
    rot.Hips = [1.48 * fall + 0.24 * buckle * (1 - fall), -0.08 * fall, -0.08 * fall];
    rot.Spine = [0.08 * fall + 0.22 * buckle * (1 - fall), 0.05 * fall, 0];
    rot.Spine1 = [0.04 * fall + 0.10 * buckle * (1 - fall), 0.02 * fall, 0];
    rot.Chest = [0.04 * fall + 0.16 * buckle * (1 - fall), 0, 0];
    rot.UpperChest = [0.02 * fall, 0, 0];
    rot.Neck = [-0.14 * fall, 0.28 * fall, 0];
    rot.NeckUpper = [-0.10 * fall, 0.18 * fall, 0.06 * fall];
    rot.Head = [-0.18 * fall, 0.42 * fall, 0.16 * fall];

    rot.LeftShoulder = [0, 0.05 * fall, -0.05];
    rot.RightShoulder = [0, 0.05 * fall, 0.05];
    rot.LeftUpperArm = [-0.45 * fall, -0.12 * fall, -(armDown - 0.54 * fall)];
    rot.RightUpperArm = [-0.35 * fall, 0.14 * fall, armDown - 0.62 * fall];
    rot.LeftLowerArm = [-0.55 * fall, -0.12 * fall, 0];
    rot.RightLowerArm = [-0.62 * fall, 0.12 * fall, 0];

    rot.LeftUpperLeg = [-0.48 * buckle * (1 - 0.85 * fall), 0.05 * fall, 0.12 * fall];
    rot.RightUpperLeg = [-0.36 * buckle * (1 - 0.9 * fall), -0.05 * fall, -0.14 * fall];
    rot.LeftLowerLeg = [0.95 * buckle * (1 - 0.88 * fall) + 0.08 * fall, 0, 0];
    rot.RightLowerLeg = [0.85 * buckle * (1 - 0.90 * fall) + 0.05 * fall, 0, 0];
    rot.LeftFoot = [0.35 * fall, 0, 0];
    rot.RightFoot = [0.35 * fall, 0, 0];

    return {
      hipsOffset: [0, hipDrop, 0.24 * fall],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.4, RightLowerArm: 0.4, LeftHand: 0.15, RightHand: 0.15 },
      axialTwists: { LeftLowerArmTwist: 0.16, RightLowerArmTwist: -0.16 },
    };
  }

  if (animId === 'cover_high' || animId === 'cover_peek') {
    const w = phase * tau;
    const breath = organicBreath(w);
    const peek =
      animId === 'cover_peek'
        ? smoothstep(0.08, 0.34, phase) * (1 - smoothstep(0.68, 0.95, phase))
        : 0;
    const peekLag =
      animId === 'cover_peek'
        ? smoothstep(0.12, 0.38, phase) * (1 - smoothstep(0.66, 0.94, phase))
        : 0;

    rot.Hips = [0.06, -0.42 + 0.56 * peek, 0.06 * peek];
    rot.Spine = [0.05, 0.14 - 0.18 * peek, 0.08 * peek];
    rot.Spine1 = [0.02 + breath * 0.008, 0.06 - 0.08 * peekLag, 0.03 * peekLag];
    rot.Chest = [0.04 + breath * 0.015, 0.12 - 0.18 * peek, 0.06 * peek];
    rot.UpperChest = [0.02 + breath * 0.010, 0.06 - 0.08 * peekLag, 0.03 * peekLag];
    rot.Neck = [-0.02, 0.08 - 0.10 * peekLag, 0];
    rot.NeckUpper = [-0.02, 0.08 - 0.10 * peekLag, 0];
    rot.Head = [-0.04, 0.18 - 0.22 * peek, 0];

    rot.LeftShoulder = [0, 0.06 * peek, -0.05];
    rot.RightShoulder = [0, 0.08 * peek, 0.05];
    rot.RightUpperArm = [-0.68 - 0.72 * peek, 0.22 - 0.12 * peek, armDown - 0.10];
    rot.RightLowerArm = [-1.42 + 1.24 * peek, 0.18, 0];
    rot.RightHand = [0.04 - 0.08 * peekLag, 0.04, 0];
    rot.LeftUpperArm = [-0.62 - 0.62 * peek, -0.24 - 0.42 * peek, -(armDown - 0.12)];
    rot.LeftLowerArm = [-1.22 + 0.58 * peek, -0.22, 0];
    rot.LeftHand = [0.04, -0.04, 0];

    rot.LeftUpperLeg = [-0.18, 0.06, 0.08];
    rot.RightUpperLeg = [0.06, -0.06, -0.08];
    rot.LeftLowerLeg = [0.24, 0, 0];
    rot.RightLowerLeg = [0.14, 0, 0];
    rot.RightHeel = [0.10 * (1 - peek), 0, 0];

    return {
      hipsOffset: [0.18 * peek, -0.025 + breath * 0.002, 0.04 * peek],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.85, RightLowerArm: 0.76, LeftHand: 0.28, RightHand: 0.24 },
      axialTwists: { LeftLowerArmTwist: 0.30, RightLowerArmTwist: -0.28 },
    };
  }

  if (animId === 'takedown_stealth') {
    // Synchronized 2.2s stealth takedown (attacker): approach -> lock/strike -> lower -> crouch ready
    const lock = smoothstep(0.05, 0.30, phase);
    const strike = smoothstep(0.32, 0.55, phase) * (1 - smoothstep(0.60, 0.85, phase));
    const finish = smoothstep(0.68, 1.0, phase);

    rot.Hips = [0.16 + 0.12 * strike, -0.18 * strike, 0];
    rot.Spine = [0.14 + 0.16 * strike, 0.18 * strike, 0];
    rot.Spine1 = [0.06 + 0.08 * strike, 0.08 * strike, 0];
    rot.Chest = [0.12 + 0.12 * strike, 0.20 * strike, 0];
    rot.UpperChest = [0.05 + 0.06 * strike, 0.10 * strike, 0];
    rot.Neck = [-0.06, -0.06 * strike, 0];
    rot.NeckUpper = [-0.06, -0.06 * strike, 0];
    rot.Head = [-0.14, -0.12 * strike, 0];

    rot.LeftShoulder = [0, 0.12 * lock, -0.05];
    rot.RightShoulder = [0, 0.14 * strike, 0.05];
    rot.LeftUpperArm = [-1.18 * lock + 0.35 * finish, -0.45 * lock, -(armDown - 0.15)];
    rot.LeftLowerArm = [-1.10 * lock + 0.40 * finish, -0.24, 0];
    rot.RightUpperArm = [-0.85 * lock - 0.65 * strike + 0.45 * finish, 0.35 * strike, armDown - 0.14];
    rot.RightLowerArm = [-1.15 * lock + 0.45 * strike, 0.22, 0];
    rot.LeftHand = [0.06 * lock, -0.08, 0];
    rot.RightHand = [0.12 * strike, 0.08, 0];

    rot.LeftUpperLeg = [-0.68, 0.05, 0.08];
    rot.RightUpperLeg = [0.26 - 0.45 * finish, -0.05, -0.08];
    rot.LeftLowerLeg = [0.95, 0, 0];
    rot.RightLowerLeg = [0.55 + 0.45 * finish, 0, 0];
    rot.RightHeel = [0.18 * (1 - finish), 0, 0];
    rot.RightToes = [-0.22 * (1 - finish), 0, 0];

    return {
      hipsOffset: [0, -0.16 - 0.08 * strike, 0.18 * lock - 0.06 * finish],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.88, RightLowerArm: 0.92, LeftHand: 0.35, RightHand: 0.35 },
      axialTwists: { LeftLowerArmTwist: 0.32, RightLowerArmTwist: -0.34 },
    };
  }

  if (animId === 'takedown_victim') {
    // Synchronized 2.2s stealth victim: jerked -> struggle clutching throat -> collapses supine to floor
    const jerk = smoothstep(0.10, 0.35, phase) * (1 - smoothstep(0.62, 0.82, phase));
    const fall = smoothstep(0.56, 0.95, phase);
    const floorHipY = 0.145;
    const totalDrop = -(j.hipY - floorHipY);
    const hipDrop = -0.10 * jerk + fall * (totalDrop + 0.10);

    rot.Hips = [-0.22 * jerk * (1 - fall) - 1.48 * fall, 0.10 * fall, 0.08 * fall];
    rot.Spine = [-0.26 * jerk * (1 - fall) + 0.06 * fall, 0.18 * Math.sin(phase * 18) * jerk, 0];
    rot.Spine1 = [-0.14 * jerk * (1 - fall) + 0.04 * fall, 0.08 * Math.sin(phase * 18) * jerk, 0];
    rot.Chest = [-0.22 * jerk * (1 - fall) + 0.04 * fall, 0, 0];
    rot.UpperChest = [-0.10 * jerk * (1 - fall) + 0.02 * fall, 0, 0];
    rot.Neck = [-0.25 * jerk * (1 - fall) + 0.14 * fall, 0.14 * fall, 0];
    rot.NeckUpper = [-0.14 * jerk * (1 - fall) + 0.10 * fall, 0.10 * fall, 0];
    rot.Head = [-0.30 * jerk * (1 - fall) + 0.16 * fall, 0.22 * fall, 0.10 * fall];

    rot.LeftShoulder = [0, 0, 0.08 * jerk + 0.06 * fall];
    rot.RightShoulder = [0, 0, -0.08 * jerk - 0.06 * fall];
    rot.LeftUpperArm = [-1.15 * jerk * (1 - fall) + 0.06 * fall, -0.32 * jerk, -(armDown - 0.56 * fall)];
    rot.LeftLowerArm = [-1.45 * jerk * (1 - fall) - 0.06 * fall, -0.25, 0];
    rot.RightUpperArm = [-1.15 * jerk * (1 - fall) + 0.08 * fall, 0.32 * jerk, armDown - 0.64 * fall];
    rot.RightLowerArm = [-1.45 * jerk * (1 - fall) - 0.06 * fall, 0.25, 0];

    rot.LeftUpperLeg = [-0.32 * jerk * (1 - fall) - 0.08 * fall, 0.06 * fall, 0.12 * fall];
    rot.RightUpperLeg = [0.16 * jerk * (1 - fall) - 0.04 * fall, -0.06 * fall, -0.14 * fall];
    rot.LeftLowerLeg = [0.55 * jerk * (1 - fall) + 0.14 * fall, 0, 0];
    rot.RightLowerLeg = [0.35 * jerk * (1 - fall) + 0.08 * fall, 0, 0];

    return {
      hipsOffset: [0, hipDrop, -0.16 * fall],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.5, RightLowerArm: 0.5, LeftHand: 0.2, RightHand: 0.2 },
      axialTwists: { LeftLowerArmTwist: 0.18, RightLowerArmTwist: -0.18 },
    };
  }

  if (animId === 'punch') {
    // Deliberate 1-2 boxing combo (duration 1.15s): guard -> straight right cross -> guard -> straight left cross -> guard
    const p1 = smoothstep(0.08, 0.24, phase) * (1 - smootherstep(0.32, 0.48, phase));
    const p2 = smoothstep(0.52, 0.68, phase) * (1 - smootherstep(0.76, 0.96, phase));
    const lerp = THREE.MathUtils.lerp;

    const torsoYaw = 0.24 * p1 - 0.24 * p2;
    const pivot = p1 - p2;
    rot.Hips = [0.04, torsoYaw, -0.03 * pivot];
    rot.Spine = [0.04, 0.18 * pivot, 0.02 * pivot];
    rot.Spine1 = [0.02, 0.09 * pivot, 0.015 * pivot];
    rot.Chest = [0.04, 0.20 * pivot, 0.02 * pivot];
    rot.UpperChest = [0.02, 0.10 * pivot, 0];
    rot.Neck = [-0.02, -0.18 * pivot, 0];
    rot.NeckUpper = [-0.01, -0.10 * pivot, 0];
    rot.Head = [-0.02, -0.38 * pivot, -0.04 * pivot];

    // Right arm blends between tight boxing guard (p1=0) and straight forward right cross (p1=1)
    rot.RightShoulder = [0, lerp(0.14, 0.194, p1) - 0.12 * p2, lerp(-0.08, -0.064, p1)];
    rot.RightUpperArm = [lerp(-0.665, -1.418, p1), lerp(0.50, -0.486, p1), lerp(0.235, 0.45, p1)];
    rot.RightLowerArm = [lerp(-2.00, -0.19, p1), lerp(0.60, 0.347, p1), lerp(0.25, 0, p1)];
    rot.RightHand = [lerp(-0.42, 0.15, p1), lerp(0.33, -0.15, p1), lerp(-0.15, 0.15, p1)];

    // Left arm blends between tight boxing guard (p2=0) and straight forward left cross (p2=1)
    rot.LeftShoulder = [0, -lerp(0.14, 0.194, p2) + 0.12 * p1, -lerp(-0.08, -0.064, p2)];
    rot.LeftUpperArm = [lerp(-0.665, -1.418, p2), -lerp(0.50, -0.486, p2), -lerp(0.235, 0.45, p2)];
    rot.LeftLowerArm = [lerp(-2.00, -0.19, p2), -lerp(0.60, 0.347, p2), -lerp(0.25, 0, p2)];
    rot.LeftHand = [lerp(-0.42, 0.15, p2), -lerp(0.33, -0.15, p2), -lerp(-0.15, 0.15, p2)];

    rot.LeftUpperLeg = [-0.22 - 0.04 * p2, 0.05 - 0.12 * p2, 0.07];
    rot.RightUpperLeg = [0.18 + 0.04 * p1, -0.05 + 0.14 * p1, -0.07];
    rot.LeftLowerLeg = [0.28 + 0.06 * p2, 0, 0];
    rot.RightLowerLeg = [0.16 + 0.06 * p1, 0, 0];
    rot.RightHeel = [0.16 * p1 + 0.04, 0, 0];
    rot.RightToes = [-0.22 * p1, 0, 0];
    rot.LeftHeel = [0.10 * p2, 0, 0];
    rot.LeftToes = [-0.14 * p2, 0, 0];

    return {
      hipsOffset: [0, -0.025 - 0.008 * Math.abs(pivot), 0.08 * p1 + 0.08 * p2],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: lerp(0.38, 1.13, p2),
        RightLowerArm: lerp(0.38, 1.13, p1),
        LeftHand: 0.20,
        RightHand: 0.20,
      },
      axialTwists: {
        LeftUpperArmTwist: 0.22 * p2,
        LeftLowerArmTwist: lerp(0.14, 0.46, p2),
        RightUpperArmTwist: -0.22 * p1,
        RightLowerArmTwist: -lerp(0.14, 0.46, p1),
      },
    };
  }

  if (animId === 'grab_enemy') {
    const pre = smoothstep(0.0, 0.14, phase) * (1 - smoothstep(0.14, 0.34, phase));
    const grab = smoothstep(0.08, 0.38, phase) * (1 - smoothstep(0.75, 1.0, phase));
    const tug = Math.sin(clamp01((phase - 0.38) / 0.36) * Math.PI * 2) * 0.06 * grab;

    rot.Hips = [0.08 * grab - 0.04 * pre, 0.06 - 0.06 * tug, 0];
    rot.Spine = [0.10 * grab - 0.06 * pre, -0.04, 0];
    rot.Spine1 = [0.05 * grab, -0.02, 0];
    rot.Chest = [0.08 * grab - 0.04 * pre, -0.04, 0];
    rot.UpperChest = [0.04 * grab, 0, 0];
    rot.Neck = [-0.04 * grab, 0, 0];
    rot.Head = [-0.04 * grab, 0, 0];

    rot.LeftShoulder = [0.04 * grab, 0.14 * grab, -0.05];
    rot.RightShoulder = [0.04 * grab, 0.14 * grab, 0.05];
    rot.LeftUpperArm = [-1.22 * grab - 0.2 + tug, -0.24 * grab, -(armDown - 0.16)];
    rot.RightUpperArm = [-1.26 * grab - 0.2 - tug, 0.24 * grab, armDown - 0.16];
    rot.LeftLowerArm = [-0.64 - 0.18 * grab, -0.18, 0];
    rot.RightLowerArm = [-0.64 - 0.18 * grab, 0.18, 0];
    rot.LeftHand = [0.12 * grab, -0.08, 0];
    rot.RightHand = [0.12 * grab, 0.08, 0];

    rot.LeftUpperLeg = [-0.22 - 0.08 * grab, 0.05, 0.06];
    rot.RightUpperLeg = [0.16 + 0.06 * grab, -0.05, -0.06];
    rot.LeftLowerLeg = [0.28 + 0.10 * grab, 0, 0];
    rot.RightLowerLeg = [0.16, 0, 0];
    rot.RightHeel = [0.12 * grab, 0, 0];

    return {
      hipsOffset: [0, -0.03 * grab, 0.08 * grab - 0.03 * pre],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.65, RightLowerArm: 0.65, LeftHand: 0.25, RightHand: 0.25 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'drag_body') {
    const w = phase * tau;
    const alt = asymWave(w, 0.16);
    const legL = alt * 0.36 - 0.12;
    const legR = -alt * 0.36 - 0.12;
    const swingL = Math.max(0, -Math.sin(w - 0.2));
    const swingR = Math.max(0, Math.sin(w - 0.2));

    rot.Hips = [-0.10, alt * 0.08, Math.cos(w) * 0.025];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.34,
      pitchOsc: Math.cos(w * 2) * 0.025,
      yawBase: 0,
      yawOsc: -alt * 0.09,
      rollBase: 0,
      rollOsc: -Math.cos(w) * 0.022,
      neckPitch: -0.06,
      headPitch: -0.14,
      headYaw: -alt * 0.05,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.35,
    });

    rot.LeftShoulder = [-0.04, -0.10, -0.06];
    rot.RightShoulder = [-0.04, 0.10, 0.06];
    rot.LeftUpperArm = [0.35 + alt * 0.06, 0.10, -(armDown - 0.06)];
    rot.RightUpperArm = [0.35 - alt * 0.06, -0.10, armDown - 0.06];
    rot.LeftLowerArm = [-0.36 - Math.abs(alt) * 0.08, 0, 0];
    rot.RightLowerArm = [-0.36 - Math.abs(alt) * 0.08, 0, 0];
    rot.LeftHand = [-0.08, 0, 0];
    rot.RightHand = [-0.08, 0, 0];

    rot.LeftUpperLeg = [legL, 0, 0.05];
    rot.RightUpperLeg = [legR, 0, -0.05];
    rot.LeftLowerLeg = [0.34 + swingL * 0.35, 0, 0];
    rot.RightLowerLeg = [0.34 + swingR * 0.35, 0, 0];
    rot.LeftFoot = [-0.16 - swingL * 0.12, 0, 0];
    rot.RightFoot = [-0.16 - swingR * 0.12, 0, 0];
    rot.LeftHeel = [swingL * 0.12, 0, 0];
    rot.RightHeel = [swingR * 0.12, 0, 0];

    return {
      hipsOffset: [Math.cos(w) * 0.016, -0.055 + gaitBounce(w, 0.25) * 0.016, -0.04],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.25, RightLowerArm: 0.25, LeftHand: 0.1, RightHand: 0.1 },
      axialTwists: { LeftLowerArmTwist: 0.10, RightLowerArmTwist: -0.10 },
    };
  }

  if (animId === 'carry_briefcase') {
    const w = phase * tau;
    const stride = isF ? 0.42 : 0.46;
    const alt = asymWave(w, 0.16);
    const legL = -alt * stride;
    const legR = asymWave(w + Math.PI, 0.16) * stride;
    const swingL = Math.max(0, Math.sin(w + 0.55));
    const swingR = Math.max(0, -Math.sin(w + 0.55));
    const armLag = Math.sin(w - 0.32);

    rot.Hips = [0.04, alt * 0.065, -0.02 + Math.cos(w) * 0.02];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.04,
      pitchOsc: Math.cos(w * 2) * 0.014,
      yawBase: 0,
      yawOsc: -alt * 0.085,
      rollBase: 0.05,
      rollOsc: -Math.cos(w) * 0.02,
      neckPitch: 0,
      headPitch: -0.02,
      headYaw: -alt * 0.02,
      headRoll: -0.02,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [alt * 0.025, 0, -0.03];
    rot.RightShoulder = [0, 0, 0.06];
    rot.LeftUpperArm = [alt * 0.34 - 0.04, 0.02, -armDown];
    rot.LeftLowerArm = [-0.26 - Math.max(0, armLag) * 0.16, 0, -0.02];
    rot.LeftHand = [0.02 - Math.sin(w - 0.55) * 0.07, 0, 0];
    // Right arm carries briefcase cleanly clear of hip with subtle weight pendulation
    rot.RightUpperArm = [-0.05 + Math.cos(w) * 0.03, 0, armDown - 0.10];
    rot.RightLowerArm = [-0.14, 0, 0.02];
    rot.RightHand = [0, 0, 0];

    rot.LeftUpperLeg = [legL, 0, 0.02];
    rot.RightUpperLeg = [legR, 0, -0.02];
    rot.LeftLowerLeg = [0.08 + swingL * 0.58, 0, 0];
    rot.RightLowerLeg = [0.08 + swingR * 0.58, 0, 0];
    rot.LeftFoot = [-0.08 * Math.cos(w) + swingL * 0.14, 0, 0];
    rot.RightFoot = [0.08 * Math.cos(w) + swingR * 0.14, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.25)) * 0.12, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.25)) * 0.12, 0, 0];
    rot.LeftToes = [-swingL * 0.22, 0, 0];
    rot.RightToes = [-swingR * 0.22, 0, 0];

    return {
      hipsOffset: [Math.cos(w) * 0.014, -0.02 + gaitBounce(w, 0.2) * 0.024, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.45 + armLag * 0.08, RightLowerArm: 0.18, LeftHand: 0.18, RightHand: 0.08 },
      axialTwists: { LeftLowerArmTwist: 0.18 + armLag * 0.08, RightLowerArmTwist: -0.08 },
    };
  }

  if (animId === 'smoke') {
    const raise = smoothstep(0.06, 0.34, phase) * (1 - smoothstep(0.60, 0.92, phase));
    const exhale = smoothstep(0.56, 0.78, phase) * (1 - smoothstep(0.80, 0.98, phase));
    const breath = organicBreath(phase * tau);
    const lerp = THREE.MathUtils.lerp;

    rot.Hips = [0.01, -0.02, -0.015 * raise];
    rot.Spine = [-0.01 * raise, 0.01, 0];
    rot.Spine1 = [-0.01 * raise + breath * 0.008, 0.01 * raise, 0];
    rot.Chest = [-0.02 * raise - 0.02 * exhale, 0.02 * raise, 0];
    rot.UpperChest = [-0.02 * exhale, 0.01 * raise, 0];
    rot.Neck = [-0.02 * exhale, 0.02 * raise, 0];
    rot.Head = [-0.06 * raise - 0.08 * exhale, 0.04 * raise + 0.06 * exhale, 0];

    rot.LeftShoulder = [0, 0, -0.03 - breath * 0.01];
    rot.LeftUpperArm = [-0.04 + breath * 0.015, 0.02, -(armDown - 0.02)];
    rot.LeftLowerArm = [-0.18 - breath * 0.02, -0.04, 0];
    rot.LeftHand = [0.02 + breath * 0.02, 0, 0];

    // Solved IK hand-to-mouth puff: brings index+middle fingers & cigarette filter directly to lips
    rot.RightShoulder = [0, lerp(0.02, 0.09, raise), lerp(0.02, -0.08, raise)];
    rot.RightUpperArm = [lerp(-0.24, -1.13, raise), lerp(0.10, 0.30, raise), lerp(armDown - 0.04, 0.29, raise)];
    rot.RightLowerArm = [lerp(-0.78, -1.75, raise), lerp(0.18, 1.00, raise), lerp(0.0, 0.32, raise)];
    rot.RightHand = [lerp(0.04, -0.19, raise), lerp(0.05, 0.03, raise), lerp(0.0, 0.12, raise)];

    rot.LeftUpperLeg = [-0.02, 0.04, 0.04];
    rot.RightUpperLeg = [-0.02, -0.04, -0.04];
    rot.LeftLowerLeg = [0.04, 0, 0];
    rot.RightLowerLeg = [0.04, 0, 0];

    return {
      hipsOffset: [0, -0.005 + breath * 0.002, 0],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.42,
        RightLowerArm: lerp(0.45, 0.67, raise),
        LeftHand: 0.18,
        RightHand: lerp(0.18, 0.35, raise),
      },
      axialTwists: {
        LeftLowerArmTwist: 0.16,
        RightLowerArmTwist: -lerp(0.16, 0.28, raise),
      },
    };
  }

  if (animId === 'drink') {
    const raise = smoothstep(0.06, 0.34, phase) * (1 - smoothstep(0.62, 0.94, phase));
    const tilt = smoothstep(0.24, 0.52, phase) * (1 - smoothstep(0.62, 0.92, phase));
    const breath = organicBreath(phase * tau);
    const lerp = THREE.MathUtils.lerp;

    rot.Hips = [0.01, -0.02, -0.015 * raise];
    rot.Spine = [-0.03 * tilt, 0.01, 0];
    rot.Spine1 = [-0.015 * tilt + breath * 0.008, 0.01 * raise, 0];
    rot.Chest = [-0.04 * tilt, 0.02 * raise, 0];
    rot.UpperChest = [-0.02 * tilt, 0.01 * raise, 0];
    rot.Neck = [-0.03 * tilt, 0.01 * raise, 0];
    rot.Head = [-0.22 * tilt, 0.04 * raise, 0];

    rot.LeftShoulder = [0, 0, -0.03 - breath * 0.01];
    rot.LeftUpperArm = [-0.04 + breath * 0.015, 0.02, -(armDown - 0.02)];
    rot.LeftLowerArm = [-0.18 - breath * 0.02, -0.04, 0];
    rot.LeftHand = [0.02 + breath * 0.02, 0, 0];

    // Solved IK hand-to-mouth sip: brings cupped hand & bottle rim straight to mouth with natural head tilt
    rot.RightShoulder = [0, lerp(0.03, 0.22, raise), lerp(0.02, -0.02, raise)];
    rot.RightUpperArm = [lerp(-0.28, -1.29, raise), lerp(0.10, 0.49, raise), lerp(armDown - 0.04, 0.06, raise)];
    rot.RightLowerArm = [lerp(-0.62, -1.67, raise), lerp(0.15, 0.84, raise), lerp(0.0, 0.25, raise)];
    rot.RightHand = [lerp(0.06, 0.33, raise), lerp(0.08, 0.44, raise), lerp(0.0, -0.04, raise)];

    rot.LeftUpperLeg = [-0.02, 0.04, 0.04];
    rot.RightUpperLeg = [-0.02, -0.04, -0.04];
    rot.LeftLowerLeg = [0.04, 0, 0];
    rot.RightLowerLeg = [0.04, 0, 0];

    return {
      hipsOffset: [0, -0.005 + breath * 0.002, 0],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: 0.42,
        RightLowerArm: lerp(0.45, 0.67, raise),
        LeftHand: 0.18,
        RightHand: lerp(0.18, 0.30, raise),
      },
      axialTwists: {
        LeftLowerArmTwist: 0.16,
        RightLowerArmTwist: -lerp(0.16, 0.28, raise),
      },
    };
  }

  if (animId === 'eat') {
    const raise = smoothstep(0.06, 0.32, phase) * (1 - smoothstep(0.64, 0.94, phase));
    const biteDip = Math.sin(THREE.MathUtils.clamp((phase - 0.32) / 0.28, 0, 1) * Math.PI);
    const chew = phase > 0.46 ? Math.sin((phase - 0.46) * Math.PI * 6) * 0.04 * (1 - smoothstep(0.84, 0.98, phase)) : 0;
    const lerp = THREE.MathUtils.lerp;

    rot.Hips = [0.01, 0, 0];
    rot.Spine = [0.02 * raise, 0, 0];
    rot.Chest = [0.04 * raise, 0, 0];
    rot.Neck = [0.03 * raise, 0, 0];
    rot.Head = [0.08 * raise + 0.06 * biteDip + chew, 0, 0];

    // Both hands raised symmetrically to mouth as if cradling a burger/food item
    rot.RightShoulder = [0, lerp(0.02, 0.055, raise), lerp(0.02, -0.13, raise)];
    rot.RightUpperArm = [lerp(-0.26, -0.80, raise), lerp(0.12, 0.70, raise), lerp(armDown - 0.04, 0.195, raise)];
    rot.RightLowerArm = [lerp(-0.74, -2.12, raise), lerp(0.20, 0.96, raise), 0];
    rot.RightHand = [lerp(0.04, -0.40, raise) + 0.08 * biteDip, lerp(0.06, 0.58, raise), lerp(0.0, 0.22, raise)];

    rot.LeftShoulder = [0, -lerp(0.02, 0.055, raise), -lerp(0.02, -0.13, raise)];
    rot.LeftUpperArm = [lerp(-0.26, -0.80, raise), -lerp(0.12, 0.70, raise), -lerp(armDown - 0.04, 0.195, raise)];
    rot.LeftLowerArm = [lerp(-0.74, -2.12, raise), -lerp(0.20, 0.96, raise), 0];
    rot.LeftHand = [lerp(0.04, -0.40, raise) + 0.08 * biteDip, -lerp(0.06, 0.58, raise), -lerp(0.0, 0.22, raise)];

    rot.LeftUpperLeg = [-0.02, 0.04, 0.04];
    rot.RightUpperLeg = [-0.02, -0.04, -0.04];
    rot.LeftLowerLeg = [0.04, 0, 0];
    rot.RightLowerLeg = [0.04, 0, 0];

    return {
      hipsOffset: [0, -0.005, 0],
      rotations: rot,
      axialRolls: {
        LeftLowerArm: lerp(0.45, 0.96, raise),
        RightLowerArm: lerp(0.45, 0.96, raise),
        LeftHand: lerp(0.20, 0.54, raise),
        RightHand: lerp(0.20, 0.54, raise),
      },
      axialTwists: {
        LeftLowerArmTwist: lerp(0.18, 0.36, raise),
        RightLowerArmTwist: -lerp(0.18, 0.36, raise),
      },
    };
  }

  if (animId === 'hostage_hold' || animId === 'hostage_hold_sync') {
    const isSync = animId === 'hostage_hold_sync';
    const w = phase * tau;
    const breath = organicBreath(w);
    const sway = Math.sin(w);
    const swayLag = Math.sin(w - 0.38);
    rot.Hips = [0.04, -0.10 + (isSync ? sway * 0.03 : 0), sway * 0.012];
    rot.Spine = [0.05, 0.05, 0];
    rot.Spine1 = [0.02 + breath * 0.008, 0.02, 0];
    rot.Chest = [0.04 + breath * 0.015, 0.05, 0];
    rot.UpperChest = [0.02 + breath * 0.008, 0.02, 0];
    rot.Neck = [-0.03, -0.08 + (isSync ? sway * 0.04 : 0), 0];
    rot.NeckUpper = [-0.02, -0.04 + (isSync ? swayLag * 0.03 : 0), 0];
    rot.Head = [-0.02, -0.10 + (isSync ? sway * 0.06 : 0), 0];

    // Left arm wraps cleanly across front chest/neck to hold human shield
    rot.LeftShoulder = [0, isSync ? -0.19 : -0.175, isSync ? 0.08 : 0.10];
    rot.LeftUpperArm = [isSync ? -0.92 : -0.85, isSync ? -0.72 : -0.675, isSync ? -0.10 : -0.125];
    rot.LeftLowerArm = [isSync ? -1.42 : -1.35, isSync ? -0.68 : -0.655, -0.10];
    rot.LeftHand = [0.08, -0.18, 0];

    // Right arm aims weapon forward beside hostage shoulder/head
    rot.RightShoulder = [0, 0.08, 0.04];
    rot.RightUpperArm = [-1.24 + breath * 0.012, 0.16, 0.44];
    rot.RightLowerArm = [-0.46, 0.12, 0];
    rot.RightHand = [-0.08, 0.04, 0];

    rot.LeftUpperLeg = [-0.16, 0.05, 0.06];
    rot.RightUpperLeg = [0.08, -0.05, -0.06];
    rot.LeftLowerLeg = [0.28, 0, 0];
    rot.RightLowerLeg = [0.18, 0, 0];
    rot.RightHeel = [0.12, 0, 0];
    rot.RightToes = [-0.14, 0, 0];

    return {
      hipsOffset: [0, (isSync ? -0.04 : -0.03) + breath * 0.002, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.85, RightLowerArm: 0.72, LeftHand: 0.30, RightHand: 0.32 },
      axialTwists: { LeftLowerArmTwist: 0.32, RightLowerArmTwist: -0.28 },
    };
  }

  if (animId === 'hostage_victim_struggle') {
    const w = phase * tau;
    const panic = Math.sin(w * 2);
    const tug = Math.sin(w);
    const tugLag = Math.sin(w - 0.38);
    const breath = organicBreath(w);

    rot.Hips = [-0.06, 0.05 + tug * 0.045, tug * 0.028];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.14,
      pitchOsc: breath * 0.025,
      yawBase: -0.09,
      yawOsc: -tug * 0.05,
      rollBase: 0,
      rollOsc: -tug * 0.04,
      neckPitch: -0.08,
      headPitch: -0.14 + Math.abs(panic) * 0.03,
      headYaw: 0.18 + panic * 0.08,
      headRoll: 0.06 + tugLag * 0.04,
      phaseW: w,
      lagRad: 0.38,
    });

    // Both hands raised tight to throat/collar prying against captor's forearm
    rot.LeftShoulder = [0.03, -0.06, 0.12 + tug * 0.03];
    rot.RightShoulder = [0.03, 0.06, -0.12 - tug * 0.03];
    rot.LeftUpperArm = [-0.74 + tug * 0.06, -0.62, -0.24];
    rot.RightUpperArm = [-0.72 - tug * 0.06, 0.62, 0.24];
    rot.LeftLowerArm = [-2.02 - tugLag * 0.08, -0.88, 0];
    rot.RightLowerArm = [-2.00 + tugLag * 0.08, 0.88, 0];
    rot.LeftHand = [-0.28 + tug * 0.06, -0.45, -0.18];
    rot.RightHand = [-0.28 - tug * 0.06, 0.45, 0.18];

    rot.LeftUpperLeg = [-0.14, 0.04, 0.05];
    rot.RightUpperLeg = [0.06, -0.04, -0.05];
    rot.LeftLowerLeg = [0.24, 0, 0];
    rot.RightLowerLeg = [0.14, 0, 0];
    rot.RightHeel = [0.08, 0, 0];

    return {
      hipsOffset: [0, -0.032 + Math.abs(tug) * 0.006, 0.02],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.75, RightLowerArm: 0.75, LeftHand: 0.32, RightHand: 0.32 },
      axialTwists: { LeftLowerArmTwist: 0.30, RightLowerArmTwist: -0.30 },
    };
  }

  if (animId === 'drive_drift_steer') {
    const w = phase * tau;
    const steer = Math.sin(w) * 0.46 + Math.sin(w * 2) * 0.12;
    const steerLag = Math.sin(w - 0.32) * 0.42;
    const gLean = Math.sin(w) * 0.14;
    const hipDrop = -(j.hipY - j.kneeY) * 0.96;

    rot.Hips = [-0.15, steer * 0.05, gLean * 0.35];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.16,
      pitchOsc: Math.abs(steer) * 0.03,
      yawBase: 0,
      yawOsc: steer * 0.18,
      rollBase: 0,
      rollOsc: -gLean * 1.35,
      neckPitch: 0.04,
      headPitch: 0.02,
      headYaw: steerLag * 0.85,
      headRoll: gLean * 0.32,
      phaseW: w,
      lagRad: 0.35,
    });

    rot.LeftShoulder = [0, 0.04 + steer * 0.05, -0.05 - steer * 0.04];
    rot.RightShoulder = [0, -0.04 - steer * 0.05, 0.05 - steer * 0.04];
    rot.LeftUpperArm = [-0.90 + steer * 0.55, -0.08, -0.50 + gLean * 0.2];
    rot.RightUpperArm = [-0.90 - steer * 0.55, 0.08, 0.50 + gLean * 0.2];
    rot.LeftLowerArm = [-0.74 - Math.max(0, -steer) * 0.25, -0.24, 0];
    rot.RightLowerArm = [-0.74 - Math.max(0, steer) * 0.25, 0.24, 0];
    rot.LeftHand = [0.08, -0.14, steer * 0.28];
    rot.RightHand = [0.08, 0.14, steer * 0.28];

    rot.LeftUpperLeg = [-1.22, 0.02, 0.05];
    rot.RightUpperLeg = [-1.18, -0.02, -0.05];
    rot.LeftLowerLeg = [1.05, 0, 0];
    rot.RightLowerLeg = [0.96, 0, 0];
    rot.LeftFoot = [0.10, 0, 0];
    rot.RightFoot = [0.24 + Math.sin(w * 2) * 0.10, 0, 0];
    rot.RightToes = [-0.14 + Math.sin(w * 2) * 0.12, 0, 0];

    return {
      hipsOffset: [gLean * 0.04, hipDrop, -0.06],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.76, RightLowerArm: 0.76, LeftHand: 0.30, RightHand: 0.30 },
      axialTwists: {
        LeftLowerArmTwist: 0.28 + steer * 0.14,
        RightLowerArmTwist: -0.28 + steer * 0.14,
      },
    };
  }

  if (animId === 'bridge_leap_dive') {
    const load = smoothstep(0.0, 0.24, phase) * (1 - smoothstep(0.24, 0.42, phase));
    const launch = smoothstep(0.22, 0.56, phase);
    const dive = smoothstep(0.45, 0.96, phase);
    const arcY = Math.sin(clamp01((phase - 0.22) / 0.58) * Math.PI) * 0.46 - load * 0.18 - smoothstep(0.74, 1.0, phase) * 0.48;

    rot.Hips = [0.20 * load + 1.32 * dive, -0.14 * load, 0];
    rot.Spine = [0.16 * load - 0.10 * launch + 0.12 * dive, 0, 0];
    rot.Spine1 = [0.10 * load - 0.08 * launch + 0.08 * dive, 0, 0];
    rot.Chest = [0.14 * load - 0.12 * launch + 0.10 * dive, 0, 0];
    rot.UpperChest = [0.06 * load - 0.06 * launch + 0.05 * dive, 0, 0];
    rot.Neck = [-0.14 * load - 0.14 * dive, 0.14 * load, 0];
    rot.NeckUpper = [-0.08 * load - 0.10 * dive, 0.08 * load, 0];
    rot.Head = [-0.18 * load - 0.26 * dive, 0.22 * load, 0];

    rot.LeftShoulder = [0, 0, 0.16 * launch];
    rot.RightShoulder = [0, 0, -0.16 * launch];
    rot.LeftUpperArm = [-1.45 * (1 - load) - 2.35 * launch, 0.12 * (1 - dive), 0.16 * launch];
    rot.RightUpperArm = [-1.45 * (1 - load) - 2.35 * launch, -0.12 * (1 - dive), -0.16 * launch];
    rot.LeftLowerArm = [-0.95 * (1 - launch) - 0.18 * dive, -0.14, 0];
    rot.RightLowerArm = [-0.95 * (1 - launch) - 0.18 * dive, 0.14, 0];
    rot.LeftHand = [0.14 * launch, 0, 0];
    rot.RightHand = [0.14 * launch, 0, 0];

    rot.LeftUpperLeg = [-0.62 * load + 0.22 * dive, 0.04, 0.06];
    rot.RightUpperLeg = [-0.52 * load + 0.28 * dive, -0.04, -0.06];
    rot.LeftLowerLeg = [1.05 * load + 0.22 * dive, 0, 0];
    rot.RightLowerLeg = [0.95 * load + 0.26 * dive, 0, 0];
    rot.LeftFoot = [-0.32 * load + 0.42 * dive, 0, 0];
    rot.RightFoot = [-0.28 * load + 0.42 * dive, 0, 0];
    rot.LeftHeel = [0.22 * launch * (1 - dive), 0, 0];
    rot.RightHeel = [0.22 * launch * (1 - dive), 0, 0];
    rot.LeftToes = [-0.26 * load + 0.28 * dive, 0, 0];
    rot.RightToes = [-0.26 * load + 0.28 * dive, 0, 0];

    return {
      hipsOffset: [0, arcY, 0.26 * dive],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.45, RightLowerArm: 0.45, LeftHand: 0.18, RightHand: 0.18 },
      axialTwists: { LeftLowerArmTwist: 0.18, RightLowerArmTwist: -0.18 },
    };
  }

  if (animId === 'falling_flail') {
    const w = phase * tau;
    const flailL = Math.sin(w * 2);
    const flailR = Math.cos(w * 2);
    const flailLagL = Math.sin(w * 2 - 0.45);
    const flailLagR = Math.cos(w * 2 - 0.45);

    rot.Hips = [0.42 + Math.sin(w) * 0.12, Math.sin(w) * 0.14, Math.cos(w) * 0.08];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.28,
      pitchOsc: Math.sin(w * 2) * 0.08,
      yawBase: 0,
      yawOsc: Math.cos(w) * 0.20,
      rollBase: 0,
      rollOsc: Math.sin(w) * 0.10,
      neckPitch: 0.16,
      headPitch: 0.22 + Math.sin(w) * 0.08,
      headYaw: Math.sin(w) * 0.16,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.42,
    });

    rot.LeftShoulder = [flailL * 0.08, 0, 0.14 + flailL * 0.08];
    rot.RightShoulder = [flailR * 0.08, 0, -0.14 - flailR * 0.08];
    rot.LeftUpperArm = [-1.65 + flailL * 0.55, 0.26 + flailR * 0.20, 0.44 + flailL * 0.24];
    rot.RightUpperArm = [-1.65 + flailR * 0.55, -0.26 - flailL * 0.20, -0.44 - flailR * 0.24];
    rot.LeftLowerArm = [-0.52 - Math.max(0, flailLagL) * 0.45, -0.18, 0];
    rot.RightLowerArm = [-0.52 - Math.max(0, flailLagR) * 0.45, 0.18, 0];
    rot.LeftHand = [flailLagL * 0.28, -0.10, flailLagL * 0.14];
    rot.RightHand = [flailLagR * 0.28, 0.10, -flailLagR * 0.14];

    rot.LeftUpperLeg = [-0.45 + flailL * 0.42, 0.06, 0.12];
    rot.RightUpperLeg = [-0.45 - flailL * 0.42, -0.06, -0.12];
    rot.LeftLowerLeg = [0.68 + Math.max(0, -flailLagL) * 0.55, 0, 0];
    rot.RightLowerLeg = [0.68 + Math.max(0, flailLagL) * 0.55, 0, 0];
    rot.LeftFoot = [0.22 + flailL * 0.22, 0, 0];
    rot.RightFoot = [0.22 - flailL * 0.22, 0, 0];

    return {
      hipsOffset: [Math.sin(w) * 0.04, 0.22 + Math.cos(w) * 0.05, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.45 + flailLagL * 0.2, RightLowerArm: 0.45 + flailLagR * 0.2, LeftHand: 0.2, RightHand: 0.2 },
      axialTwists: {
        LeftUpperArmTwist: flailL * 0.24,
        RightUpperArmTwist: -flailR * 0.24,
        LeftLowerArmTwist: 0.18 + flailLagL * 0.16,
        RightLowerArmTwist: -0.18 - flailLagR * 0.16,
      },
    };
  }

  if (animId === 'tread_water_swim') {
    const w = phase * tau;
    const strokeL = Math.sin(w);
    const strokeR = -Math.sin(w);
    const strokeLagL = Math.sin(w - 0.38);
    const strokeLagR = -Math.sin(w - 0.38);
    const kick = Math.sin(w * 2);

    rot.Hips = [0.26, Math.sin(w) * 0.12, Math.cos(w) * 0.04];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.18,
      pitchOsc: Math.sin(w * 2) * 0.03,
      yawBase: 0,
      yawOsc: -Math.sin(w) * 0.16,
      rollBase: 0,
      rollOsc: -Math.cos(w) * 0.04,
      neckPitch: -0.22,
      headPitch: -0.26 + Math.sin(w * 2) * 0.03,
      headYaw: Math.sin(w) * 0.08,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.35,
    });

    rot.LeftShoulder = [0, 0.04, -0.04 + strokeL * 0.06];
    rot.RightShoulder = [0, 0.04, 0.04 - strokeR * 0.06];
    rot.LeftUpperArm = [-1.15 - strokeL * 0.55, -0.25, -0.58 - Math.cos(w) * 0.25];
    rot.RightUpperArm = [-1.15 - strokeR * 0.55, 0.25, 0.58 + Math.cos(w) * 0.25];
    rot.LeftLowerArm = [-0.72 - Math.max(0, -strokeLagL) * 0.45, -0.20, 0];
    rot.RightLowerArm = [-0.72 - Math.max(0, -strokeLagR) * 0.45, 0.20, 0];
    rot.LeftHand = [0.16 + Math.cos(w - 0.35) * 0.22, -0.06, 0];
    rot.RightHand = [0.16 - Math.cos(w - 0.35) * 0.22, 0.06, 0];

    rot.LeftUpperLeg = [-0.42 + kick * 0.34, 0.04, 0.08];
    rot.RightUpperLeg = [-0.42 - kick * 0.34, -0.04, -0.08];
    rot.LeftLowerLeg = [0.64 + Math.max(0, -kick) * 0.42, 0, 0];
    rot.RightLowerLeg = [0.64 + Math.max(0, kick) * 0.42, 0, 0];
    rot.LeftFoot = [0.35 + kick * 0.14, 0, 0];
    rot.RightFoot = [0.35 - kick * 0.14, 0, 0];
    rot.LeftToes = [0.18 + kick * 0.12, 0, 0];
    rot.RightToes = [0.18 - kick * 0.12, 0, 0];

    return {
      hipsOffset: [0, -0.18 + Math.sin(w * 2) * 0.035, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.65 + strokeLagL * 0.15, RightLowerArm: 0.65 + strokeLagR * 0.15, LeftHand: 0.24, RightHand: 0.24 },
      axialTwists: {
        LeftLowerArmTwist: 0.26 + strokeLagL * 0.14,
        RightLowerArmTwist: -0.26 - strokeLagR * 0.14,
      },
    };
  }

  if (animId === 'run_and_shoot') {
    const w = phase * tau;
    const stride = isF ? 0.74 : 0.80;
    const armAim = isF ? 0.54 : 0.52;
    const legAlt = asymWave(w, 0.20);
    const kickL = Math.max(0, Math.sin(w + 0.75));
    const kickR = Math.max(0, -Math.sin(w + 0.75));
    const recoilPulse = Math.max(0, Math.sin(w * 2)) * 0.14;
    const bounce = -0.05 + gaitBounce(w, 0.2) * 0.068;
    const hipTwist = legAlt * 0.11;

    rot.Hips = [0.12, hipTwist + 0.14, Math.cos(w) * 0.025];
    rot.Spine = [0.06, -hipTwist * 0.55 - 0.06, 0];
    rot.Spine1 = [0.03, -hipTwist * 0.35 - 0.03, 0];
    rot.Chest = [0.05, -hipTwist * 0.55 - 0.06, 0];
    rot.UpperChest = [0.02, -0.04, 0];
    rot.Neck = [-0.08, 0.02, 0];
    rot.NeckUpper = [-0.04, 0.01, 0];
    rot.Head = [-0.08, -0.02, 0];

    rot.LeftShoulder = [legAlt * 0.06, 0.12, -0.05];
    rot.RightShoulder = [0.02 * recoilPulse, -0.06, 0.05];
    rot.RightUpperArm = [-1.40 - recoilPulse, 0.10, armAim - 0.12];
    rot.RightLowerArm = [-0.18 - recoilPulse * 0.7, 0.08, 0];
    rot.RightHand = [-0.12 * recoilPulse + 0.04, 0.04, 0];

    rot.LeftUpperArm = [legAlt * 0.46 - 0.22, -0.12, -armAim];
    rot.LeftLowerArm = [-1.05 - Math.max(0, Math.sin(w - 0.32)) * 0.26, -0.26, 0];
    rot.LeftHand = [0.04 - Math.sin(w - 0.55) * 0.08, -0.06, 0];

    rot.LeftUpperLeg = [-legAlt * stride - 0.08, 0, 0.02];
    rot.RightUpperLeg = [asymWave(w + Math.PI, 0.20) * stride - 0.08, 0, -0.02];
    rot.LeftLowerLeg = [0.18 + kickL * 1.12, 0, 0];
    rot.RightLowerLeg = [0.18 + kickR * 1.12, 0, 0];
    rot.LeftFoot = [-0.16 * Math.cos(w) + kickL * 0.25, 0, 0];
    rot.RightFoot = [0.16 * Math.cos(w) + kickR * 0.25, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.2)) * 0.18, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.2)) * 0.18, 0, 0];
    rot.LeftToes = [-kickL * 0.30, 0, 0];
    rot.RightToes = [-kickR * 0.30, 0, 0];

    return {
      hipsOffset: [0, bounce, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.80, RightLowerArm: 0.72, LeftHand: 0.30, RightHand: 0.22 },
      axialTwists: {
        LeftLowerArmTwist: 0.30,
        RightLowerArmTwist: -0.28 - 0.12 * recoilPulse,
      },
    };
  }

  if (animId === 'psycho_taunt') {
    const w = phase * tau;
    const laugh = Math.sin(w * 4);
    const sway = Math.sin(w);
    const swayLag = Math.sin(w - 0.35);

    rot.Hips = [-0.08, sway * 0.14, sway * 0.055];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.34,
      pitchOsc: laugh * 0.08,
      yawBase: 0,
      yawOsc: sway * 0.18,
      rollBase: 0,
      rollOsc: -sway * 0.07,
      neckPitch: -0.16 + laugh * 0.04,
      headPitch: -0.26 + laugh * 0.075,
      headYaw: swayLag * 0.14,
      headRoll: swayLag * 0.09,
      phaseW: w,
      lagRad: 0.32,
    });

    rot.LeftShoulder = [0, -0.06, 0.16 + laugh * 0.04];
    rot.RightShoulder = [0, 0.06, -0.16 - laugh * 0.04];
    rot.LeftUpperArm = [-0.26 + laugh * 0.06, 0.28, 0.46];
    rot.RightUpperArm = [-0.26 - laugh * 0.06, -0.28, -0.46];
    rot.LeftLowerArm = [-0.42 - laugh * 0.06, 0.12, 0];
    rot.RightLowerArm = [-0.42 + laugh * 0.06, -0.12, 0];
    rot.LeftHand = [0.14 - laugh * 0.08, -0.12, 0];
    rot.RightHand = [0.14 + laugh * 0.08, 0.12, 0];

    rot.LeftUpperLeg = [-0.10, 0.08, 0.11];
    rot.RightUpperLeg = [0.06, -0.08, -0.11];
    rot.LeftLowerLeg = [0.18, 0, 0];
    rot.RightLowerLeg = [0.12, 0, 0];
    rot.LeftHeel = [Math.max(0, sway) * 0.06, 0, 0];
    rot.RightHeel = [Math.max(0, -sway) * 0.06, 0, 0];

    return {
      hipsOffset: [sway * 0.025, -0.02 + Math.abs(laugh) * 0.012, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.42, RightLowerArm: 0.42, LeftHand: 0.16, RightHand: 0.16 },
      axialTwists: {
        LeftUpperArmTwist: 0.18,
        RightUpperArmTwist: -0.18,
        LeftLowerArmTwist: 0.16,
        RightLowerArmTwist: -0.16,
      },
    };
  }

  if (animId === 'explosion_knockback') {
    const blast = smoothstep(0.0, 0.22, phase);
    const air = smoothstep(0.16, 0.68, phase);
    const fall = smoothstep(0.45, 0.94, phase);
    const floorHipY = 0.145;
    const totalDrop = -(j.hipY - floorHipY);
    const arcY = Math.sin(clamp01((phase - 0.05) / 0.65) * Math.PI) * 0.34;
    const hipY = arcY * (1 - fall) + totalDrop * fall;

    rot.Hips = [-0.34 * blast * (1 - fall) - 1.49 * fall, 0.16 * fall, -0.12 * fall];
    rot.Spine = [-0.26 * blast * (1 - fall) + 0.05 * fall, -0.06 * fall, 0.04 * fall];
    rot.Spine1 = [-0.20 * air * (1 - fall) + 0.04 * fall, -0.04 * fall, 0.03 * fall];
    rot.Chest = [-0.24 * air * (1 - fall) + 0.05 * fall, -0.06 * fall, 0];
    rot.UpperChest = [-0.14 * air * (1 - fall) + 0.02 * fall, 0, 0];
    rot.Neck = [-0.22 * blast * (1 - fall) + 0.12 * fall, 0.14 * fall, 0];
    rot.NeckUpper = [-0.16 * air * (1 - fall) + 0.10 * fall, 0.10 * fall, -0.06 * fall];
    rot.Head = [-0.32 * air * (1 - fall) + 0.18 * fall, 0.22 * fall, -0.12 * fall];

    rot.LeftShoulder = [0, 0, 0.12 * air - 0.06 * fall];
    rot.RightShoulder = [0, 0, -0.12 * air + 0.06 * fall];
    rot.LeftUpperArm = [-1.15 * air * (1 - fall) + 0.06 * fall, -0.40 * air, -(armDown + 0.55 * air - 0.58 * fall)];
    rot.RightUpperArm = [-1.20 * air * (1 - fall) + 0.08 * fall, 0.40 * air, armDown + 0.55 * air - 0.68 * fall];
    rot.LeftLowerArm = [-0.52 * (1 - fall) - 0.06 * fall, -0.15 * fall, -0.10 * fall];
    rot.RightLowerArm = [-0.56 * (1 - fall) - 0.06 * fall, 0.15 * fall, 0.12 * fall];

    rot.LeftUpperLeg = [-0.85 * air * (1 - fall) - 0.08 * fall, 0.10 * fall, 0.16 * fall];
    rot.RightUpperLeg = [-0.70 * air * (1 - fall) - 0.04 * fall, -0.10 * fall, -0.18 * fall];
    rot.LeftLowerLeg = [0.92 * air * (1 - fall) + 0.14 * fall, 0, 0];
    rot.RightLowerLeg = [0.76 * air * (1 - fall) + 0.08 * fall, 0, 0];
    rot.LeftFoot = [0.22 * air, 0, 0];
    rot.RightFoot = [0.24 * air, 0, 0];

    return {
      hipsOffset: [0, hipY, -0.46 * air],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.35, RightLowerArm: 0.35, LeftHand: 0.15, RightHand: 0.15 },
      axialTwists: { LeftLowerArmTwist: 0.15, RightLowerArmTwist: -0.15 },
    };
  }

  if (animId === 'parkour_wall_climb') {
    const leap = smoothstep(0.0, 0.28, phase) * (1 - smoothstep(0.32, 0.54, phase));
    const pull = smoothstep(0.24, 0.64, phase);
    const mantle = smoothstep(0.56, 0.88, phase);
    const stand = smoothstep(0.84, 1.0, phase);
    const lerp = THREE.MathUtils.lerp;

    const climbY = lerp(0, 0.78, pull) + 0.10 * leap - 0.04 * stand;
    const climbZ = lerp(0, 0.32, mantle);

    rot.Hips = [lerp(0.18, 0.38, mantle * (1 - stand)), 0, 0];
    rot.Spine = [0.12 * leap + 0.16 * mantle * (1 - stand), 0, 0];
    rot.Spine1 = [0.08 * leap + 0.10 * mantle * (1 - stand), 0, 0];
    rot.Chest = [0.12 * leap + 0.16 * mantle * (1 - stand), 0, 0];
    rot.UpperChest = [0.06 * leap + 0.08 * mantle * (1 - stand), 0, 0];
    rot.Neck = [-0.14 * (1 - stand), 0, 0];
    rot.NeckUpper = [-0.10 * (1 - stand), 0, 0];
    rot.Head = [-0.26 * (1 - stand), 0, 0];

    const reachUp = smoothstep(0.06, 0.36, phase) * (1 - smoothstep(0.58, 0.92, phase));
    rot.LeftShoulder = [0, 0.08 * pull, 0.14 * reachUp];
    rot.RightShoulder = [0, 0.08 * pull, -0.14 * reachUp];
    rot.LeftUpperArm = [lerp(-0.18, -2.42, reachUp) - 0.24 * mantle * (1 - stand), -0.10, -(armDown * (1 - reachUp * 0.7))];
    rot.RightUpperArm = [lerp(-0.18, -2.42, reachUp) - 0.24 * mantle * (1 - stand), 0.10, armDown * (1 - reachUp * 0.7)];
    rot.LeftLowerArm = [-0.36 - 1.38 * pull * (1 - mantle), -0.16, 0];
    rot.RightLowerArm = [-0.36 - 1.38 * pull * (1 - mantle), 0.16, 0];
    rot.LeftHand = [-0.14 * mantle, -0.06, 0];
    rot.RightHand = [-0.14 * mantle, 0.06, 0];

    const scramble = Math.sin(clamp01((phase - 0.15) / 0.55) * Math.PI * 2);
    const kneeHook = smoothstep(0.54, 0.82, phase) * (1 - stand);
    rot.LeftUpperLeg = [-0.72 * leap - 0.45 * Math.max(0, scramble) * (1 - stand) - 1.15 * kneeHook, 0.04, 0.06];
    rot.RightUpperLeg = [-0.35 * leap - 0.45 * Math.max(0, -scramble) * (1 - stand) - 0.45 * kneeHook, -0.04, -0.06];
    rot.LeftLowerLeg = [0.95 * leap + 1.35 * kneeHook, 0, 0];
    rot.RightLowerLeg = [0.65 * leap + 0.75 * kneeHook, 0, 0];
    rot.LeftFoot = [-0.22 * kneeHook, 0, 0];
    rot.RightFoot = [0.22 * (1 - stand), 0, 0];
    rot.LeftToes = [-0.24 * kneeHook, 0, 0];
    rot.RightToes = [-0.22 * (1 - stand), 0, 0];

    return {
      hipsOffset: [0, climbY, climbZ],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.52, RightLowerArm: 0.52, LeftHand: 0.20, RightHand: 0.20 },
      axialTwists: { LeftLowerArmTwist: 0.22, RightLowerArmTwist: -0.22 },
    };
  }

  if (animId === 'parkour_vault') {
    const plant = smoothstep(0.0, 0.26, phase) * (1 - smoothstep(0.55, 0.85, phase));
    const clear = smoothstep(0.18, 0.52, phase) * (1 - smoothstep(0.64, 0.96, phase));
    const arcY = Math.sin(clamp01((phase - 0.14) / 0.72) * Math.PI) * 0.46;

    rot.Hips = [0.28 * clear + 0.10, -0.26 * clear, 0.36 * clear];
    rot.Spine = [0.16 * clear, 0.10 * clear, -0.12 * clear];
    rot.Spine1 = [0.10 * clear, 0.06 * clear, -0.08 * clear];
    rot.Chest = [0.14 * clear, 0.10 * clear, -0.10 * clear];
    rot.UpperChest = [0.06 * clear, 0.06 * clear, -0.06 * clear];
    rot.Neck = [-0.12 * clear, -0.04 * clear, -0.06 * clear];
    rot.NeckUpper = [-0.10 * clear, -0.04 * clear, -0.04 * clear];
    rot.Head = [-0.22 * clear, -0.08 * clear, -0.10 * clear];

    // Left hand plants firmly on obstacle; right arm balances dynamically
    rot.LeftShoulder = [0, 0.10 * plant, 0.10 * plant];
    rot.RightShoulder = [0, -0.06 * clear, 0.08 * clear];
    rot.LeftUpperArm = [-1.28 * plant - 0.35 * (1 - plant), -0.18, -(armDown - 0.14)];
    rot.LeftLowerArm = [-0.22 * plant - 0.45 * (1 - plant), -0.14, 0];
    rot.LeftHand = [-0.42 * plant, -0.08, 0];
    rot.RightUpperArm = [0.35 * clear - 0.25, 0.18 * clear, armDown + 0.35 * clear];
    rot.RightLowerArm = [-0.88, 0.24, 0];
    rot.RightHand = [0.12 * clear, 0.06, 0];

    rot.LeftUpperLeg = [-1.28 * clear - 0.12, 0.08, 0.16 * clear];
    rot.RightUpperLeg = [-1.18 * clear + 0.08, -0.08, -0.06];
    rot.LeftLowerLeg = [1.55 * clear + 0.18, 0, 0];
    rot.RightLowerLeg = [1.45 * clear + 0.12, 0, 0];
    rot.LeftFoot = [0.18 * clear, 0, 0];
    rot.RightFoot = [0.18 * clear, 0, 0];
    rot.LeftToes = [-0.22 * (1 - clear), 0, 0];
    rot.RightToes = [-0.22 * (1 - clear), 0, 0];

    return {
      hipsOffset: [0.10 * clear, arcY - 0.04, 0.22 * clear],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.65, RightLowerArm: 0.72, LeftHand: 0.25, RightHand: 0.25 },
      axialTwists: { LeftLowerArmTwist: 0.28, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'parkour_rooftop_leap') {
    const takeOff = smoothstep(0.0, 0.22, phase) * (1 - smoothstep(0.22, 0.38, phase));
    const air = smoothstep(0.16, 0.48, phase) * (1 - smoothstep(0.70, 0.96, phase));
    const land = smoothstep(0.74, 1.0, phase);
    const arcY = Math.sin(clamp01((phase - 0.16) / 0.64) * Math.PI) * 0.54 - takeOff * 0.12 - land * 0.14;

    rot.Hips = [0.22 * air + 0.16 * land, -0.08 * air, 0];
    rot.Spine = [0.12 * air + 0.14 * land, 0.04 * air, 0];
    rot.Spine1 = [0.08 * air + 0.08 * land, 0.03 * air, 0];
    rot.Chest = [0.10 * air + 0.10 * land, 0.03 * air, 0];
    rot.UpperChest = [0.06 * air + 0.06 * land, 0, 0];
    rot.Neck = [-0.08 * air - 0.08 * land, 0, 0];
    rot.NeckUpper = [-0.06 * air - 0.06 * land, 0, 0];
    rot.Head = [-0.14 * air, 0, 0];

    rot.LeftShoulder = [-0.06 * air, 0.06 * air, 0.10 * air];
    rot.RightShoulder = [0.04 * air, 0.04 * air, -0.08 * air];
    rot.LeftUpperArm = [-1.62 * air - 0.35 * (1 - air), -0.18, -(armDown + 0.22 * air)];
    rot.RightUpperArm = [-1.18 * air - 0.35 * (1 - air), 0.18, armDown + 0.28 * air];
    rot.LeftLowerArm = [-0.55 - 0.35 * air, -0.18, 0];
    rot.RightLowerArm = [-0.65 - 0.25 * air, 0.18, 0];
    rot.LeftHand = [0.12 * air, -0.06, 0];
    rot.RightHand = [0.12 * air, 0.06, 0];

    // Split aerial stride: left knee driven high forward, right leg extended trailing
    rot.LeftUpperLeg = [-1.15 * air - 0.48 * land, 0.04, 0.05];
    rot.RightUpperLeg = [0.58 * air - 0.38 * land, -0.04, -0.05];
    rot.LeftLowerLeg = [1.05 * air + 0.95 * land, 0, 0];
    rot.RightLowerLeg = [0.42 * air + 0.85 * land, 0, 0];
    rot.LeftFoot = [0.28 * air - 0.38 * land, 0, 0];
    rot.RightFoot = [0.35 * air - 0.32 * land, 0, 0];
    rot.LeftHeel = [0.16 * land, 0, 0];
    rot.RightHeel = [0.20 * takeOff + 0.14 * land, 0, 0];
    rot.LeftToes = [-0.26 * land, 0, 0];
    rot.RightToes = [-0.24 * land, 0, 0];

    return {
      hipsOffset: [0, arcY, 0.28 * air],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.60, RightLowerArm: 0.60, LeftHand: 0.22, RightHand: 0.22 },
      axialTwists: { LeftLowerArmTwist: 0.24, RightLowerArmTwist: -0.24 },
    };
  }

  if (animId === 'parkour_landing_roll') {
    const rollU = clamp01((phase - 0.16) / 0.62);
    const tuck = smoothstep(0.04, 0.24, phase) * (1 - smoothstep(0.70, 0.96, phase));
    const pitch = rollU * Math.PI * 2;
    const dropY = -0.58 * tuck - 0.05 * (1 - tuck);

    rot.Hips = [pitch + 0.12 * (1 - tuck), 0.14 * tuck, 0.18 * tuck];
    rot.Spine = [0.32 * tuck, 0, 0.08 * tuck];
    rot.Spine1 = [0.22 * tuck, 0, 0.05 * tuck];
    rot.Chest = [0.30 * tuck, 0, 0.08 * tuck];
    rot.UpperChest = [0.16 * tuck, 0, 0.04 * tuck];
    rot.Neck = [0.24 * tuck, 0, 0];
    rot.NeckUpper = [0.18 * tuck, -0.06 * tuck, 0];
    rot.Head = [0.44 * tuck, -0.18 * tuck, 0];

    rot.LeftShoulder = [0, 0.12 * tuck, -0.05];
    rot.RightShoulder = [0, 0.12 * tuck, 0.05];
    rot.LeftUpperArm = [-1.15 * tuck - 0.22, -0.26 * tuck, -(armDown - 0.10)];
    rot.RightUpperArm = [-1.25 * tuck - 0.22, 0.26 * tuck, armDown - 0.10];
    rot.LeftLowerArm = [-1.62 * tuck - 0.28, -0.24, 0];
    rot.RightLowerArm = [-1.62 * tuck - 0.28, 0.24, 0];
    rot.LeftHand = [0.16 * tuck, -0.06, 0];
    rot.RightHand = [0.16 * tuck, 0.06, 0];

    rot.LeftUpperLeg = [-1.62 * tuck - 0.08, 0.06, 0.08];
    rot.RightUpperLeg = [-1.54 * tuck - 0.04, -0.06, -0.08];
    rot.LeftLowerLeg = [2.04 * tuck + 0.12, 0, 0];
    rot.RightLowerLeg = [1.96 * tuck + 0.10, 0, 0];
    rot.LeftToes = [-0.24 * (1 - tuck), 0, 0];
    rot.RightToes = [-0.24 * (1 - tuck), 0, 0];

    return {
      hipsOffset: [0, dropY, 0.16 * Math.sin(rollU * Math.PI)],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.65, RightLowerArm: 0.65, LeftHand: 0.24, RightHand: 0.24 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'parkour_wall_run') {
    const w = phase * tau;
    const stride = isF ? 0.72 : 0.78;
    const legAlt = asymWave(w, 0.20);
    const kickL = Math.max(0, Math.sin(w + 0.75));
    const kickR = Math.max(0, -Math.sin(w + 0.75));
    const bounce = -0.04 + gaitBounce(w, 0.2) * 0.07;

    // Dramatic sideways lean as runner sprints along a vertical wall
    rot.Hips = [0.14, legAlt * 0.11, -0.44];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.16,
      pitchOsc: Math.sin(w * 2) * 0.03,
      yawBase: 0,
      yawOsc: -legAlt * 0.14,
      rollBase: 0.26,
      rollOsc: Math.cos(w) * 0.03,
      neckPitch: -0.08,
      headPitch: -0.10,
      headYaw: 0.10,
      headRoll: 0.12,
      phaseW: w,
      lagRad: 0.35,
    });

    rot.LeftShoulder = [legAlt * 0.08, 0.04, -0.04];
    rot.RightShoulder = [-legAlt * 0.08, 0.04, 0.04];
    rot.LeftUpperArm = [legAlt * 0.58 - 0.16, -0.12, -(armDown + 0.34)];
    rot.RightUpperArm = [-legAlt * 0.58 - 0.12, 0.12, armDown + 0.18];
    rot.LeftLowerArm = [-1.10 - Math.max(0, -Math.sin(w - 0.3)) * 0.20, -0.24, 0];
    rot.RightLowerArm = [-1.18 - Math.max(0, Math.sin(w - 0.3)) * 0.20, 0.24, 0];
    rot.LeftHand = [0.06 - Math.sin(w - 0.55) * 0.08, -0.04, 0];
    rot.RightHand = [0.06 + Math.sin(w - 0.55) * 0.08, 0.04, 0];

    rot.LeftUpperLeg = [-legAlt * stride - 0.10, 0, 0.06];
    rot.RightUpperLeg = [asymWave(w + Math.PI, 0.20) * stride - 0.10, 0, -0.06];
    rot.LeftLowerLeg = [0.22 + kickL * 1.15, 0, 0];
    rot.RightLowerLeg = [0.22 + kickR * 1.15, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.2)) * 0.16, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.2)) * 0.16, 0, 0];
    rot.LeftToes = [-kickL * 0.28, 0, 0];
    rot.RightToes = [-kickR * 0.28, 0, 0];

    return {
      hipsOffset: [0.08, bounce, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.76, RightLowerArm: 0.76, LeftHand: 0.30, RightHand: 0.30 },
      axialTwists: { LeftLowerArmTwist: 0.28, RightLowerArmTwist: -0.28 },
    };
  }

  if (animId === 'throw_item') {
    const windup = smoothstep(0.0, 0.32, phase) * (1 - smoothstep(0.34, 0.50, phase));
    const whip = smoothstep(0.30, 0.58, phase) * (1 - smoothstep(0.64, 1.0, phase));
    const follow = smoothstep(0.42, 0.68, phase) * (1 - smoothstep(0.72, 1.0, phase));

    rot.Hips = [0.06, -0.45 * windup + 0.38 * whip, -0.06 * windup + 0.06 * whip];
    rot.Spine = [-0.06 * windup + 0.12 * whip, -0.18 * windup + 0.22 * whip, 0];
    rot.Spine1 = [-0.04 * windup + 0.08 * follow, -0.12 * windup + 0.16 * follow, 0];
    rot.Chest = [-0.08 * windup + 0.14 * whip, -0.20 * windup + 0.24 * whip, 0];
    rot.UpperChest = [-0.04 * windup + 0.08 * follow, -0.10 * windup + 0.14 * follow, 0];
    rot.Neck = [0.02, 0.12 * windup - 0.10 * whip, 0];
    rot.NeckUpper = [0.02, 0.10 * windup - 0.08 * follow, 0];
    rot.Head = [0.04, 0.22 * windup - 0.18 * whip, 0];

    rot.LeftShoulder = [0, 0.10 * windup, -0.05];
    rot.RightShoulder = [-0.08 * windup + 0.10 * whip, -0.16 * windup + 0.18 * whip, 0.10 * windup];
    rot.LeftUpperArm = [-0.72 * windup - 0.25 * whip, -0.20, -(armDown - 0.15)];
    rot.LeftLowerArm = [-0.55 * windup - 0.45 * whip - 0.2, -0.14, 0];
    rot.RightUpperArm = [-2.25 * windup - 1.35 * whip + 0.35 * whip, 0.22 * windup, armDown + 0.15 * windup];
    rot.RightLowerArm = [-1.40 * windup - 0.12 * whip, 0.12, 0];
    rot.RightHand = [-0.22 * windup + 0.48 * follow, 0.06, -0.12 * follow];

    rot.LeftUpperLeg = [-0.28 - 0.08 * whip, 0.06, 0.07];
    rot.RightUpperLeg = [0.24 + 0.08 * whip, -0.06, -0.07];
    rot.LeftLowerLeg = [0.36 + 0.08 * whip, 0, 0];
    rot.RightLowerLeg = [0.20 + 0.08 * whip, 0, 0];
    rot.RightHeel = [0.22 * whip, 0, 0];
    rot.RightToes = [-0.28 * whip, 0, 0];

    return {
      hipsOffset: [0, -0.04 - 0.015 * whip, 0.08 * whip],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.5, RightLowerArm: 0.6 + 0.35 * follow, LeftHand: 0.2, RightHand: 0.2 + 0.22 * follow },
      axialTwists: {
        RightUpperArmTwist: -0.24 * windup + 0.28 * follow,
        RightLowerArmTwist: -0.20 - 0.26 * follow,
      },
    };
  }

  if (animId === 'look_around_alert') {
    const w = phase * tau;
    const scan = Math.sin(w);
    const scanLag = Math.sin(w - 0.42);
    const breath = organicBreath(w * 2);
    const isTacticalHold =
      propId === 'pistol' ||
      propId === 'tactical' ||
      propId === 'rifle' ||
      propId === 'shotgun' ||
      propId === 'binoculars';

    rot.Hips = [0.08, scan * 0.14, scan * 0.025];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.11,
      pitchOsc: breath * 0.018,
      yawBase: 0,
      yawOsc: scan * 0.36,
      rollBase: 0,
      rollOsc: scan * 0.025,
      neckPitch: -0.04,
      headPitch: -0.04 + breath * 0.014,
      headYaw: scanLag * 0.38,
      headRoll: scanLag * 0.065,
      phaseW: w,
      lagRad: 0.42,
    });

    rot.LeftShoulder = [breath * 0.012, 0, -0.04 - breath * 0.012];
    rot.RightShoulder = [breath * 0.012, 0, 0.04 + breath * 0.012];
    if (isTacticalHold) {
      rot.LeftUpperArm = [-0.42, -0.14, -(armDown - 0.08)];
      rot.RightUpperArm = [-0.52, 0.14, armDown - 0.08];
      rot.LeftLowerArm = [-0.84, -0.24, 0];
      rot.RightLowerArm = [-0.90, 0.24, 0];
    } else {
      rot.LeftUpperArm = [-0.04 + scan * 0.03, -0.02, -(armDown - 0.02)];
      rot.RightUpperArm = [-0.05 - scan * 0.03, 0.02, armDown - 0.02];
      rot.LeftLowerArm = [-0.18 - Math.abs(scanLag) * 0.04, -0.04, 0];
      rot.RightLowerArm = [-0.20 - Math.abs(scanLag) * 0.04, 0.04, 0];
      rot.LeftHand = [0.02 + scanLag * 0.04, -0.02, 0];
      rot.RightHand = [0.02 - scanLag * 0.04, 0.02, 0];
    }

    rot.LeftUpperLeg = [-0.18, 0.05, 0.07];
    rot.RightUpperLeg = [-0.10, -0.05, -0.07];
    rot.LeftLowerLeg = [0.28, 0, 0];
    rot.RightLowerLeg = [0.22, 0, 0];
    rot.LeftHeel = [Math.max(0, scan) * 0.05, 0, 0];
    rot.RightHeel = [Math.max(0, -scan) * 0.05, 0, 0];

    return {
      hipsOffset: [scan * 0.012, -0.035 + breath * 0.002, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.72, RightLowerArm: 0.72, LeftHand: 0.26, RightHand: 0.26 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'cower') {
    const w = phase * tau;
    const shiver = Math.sin(w * 4) * 0.026;
    const breath = organicBreath(w * 2);
    const hipDrop = -(j.hipY - j.kneeY) * 0.72;
    rot.Hips = [0.28, 0.06, Math.sin(w) * 0.02];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.52,
      pitchOsc: breath * 0.035,
      yawBase: 0,
      yawOsc: Math.sin(w) * 0.04,
      rollBase: 0,
      rollOsc: shiver,
      neckPitch: 0.16,
      headPitch: 0.22 + breath * 0.02,
      headYaw: shiver * 1.5,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.35,
    });

    rot.LeftShoulder = [0.05, 0.10, -0.04 + shiver * 0.8];
    rot.RightShoulder = [0.05, 0.10, 0.04 - shiver * 0.8];
    rot.LeftUpperArm = [-1.42 + shiver, -0.34, -0.25];
    rot.RightUpperArm = [-1.42 - shiver, 0.34, 0.25];
    rot.LeftLowerArm = [-1.62, -0.28, 0];
    rot.RightLowerArm = [-1.62, 0.28, 0];
    rot.LeftHand = [-0.14 + shiver, -0.10, 0];
    rot.RightHand = [-0.14 - shiver, 0.10, 0];

    rot.LeftUpperLeg = [-1.18, 0.05, 0.09];
    rot.RightUpperLeg = [-1.06, -0.05, -0.09];
    rot.LeftLowerLeg = [1.62, 0, 0];
    rot.RightLowerLeg = [1.54, 0, 0];
    rot.LeftFoot = [-0.52, 0, 0];
    rot.RightFoot = [-0.52, 0, 0];
    rot.LeftToes = [-0.28, 0, 0];
    rot.RightToes = [-0.28, 0, 0];

    return {
      hipsOffset: [0, hipDrop + breath * 0.004, -0.05],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.7, RightLowerArm: 0.7, LeftHand: 0.25, RightHand: 0.25 },
      axialTwists: { LeftLowerArmTwist: 0.28, RightLowerArmTwist: -0.28 },
    };
  }

  if (animId === 'pray') {
    const w = phase * tau;
    const breath = organicBreath(w);
    const breathLag = organicBreath(w - 0.42);
    rot.Hips = [0.02, 0, 0];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.14,
      pitchOsc: breath * 0.024,
      yawBase: 0,
      yawOsc: 0,
      rollBase: 0,
      rollOsc: 0,
      neckPitch: 0.12,
      headPitch: 0.18 + breathLag * 0.026,
      headYaw: Math.sin(w) * 0.02,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.42,
    });

    rot.LeftShoulder = [0, 0.06, -0.04 - breath * 0.012];
    rot.RightShoulder = [0, 0.06, 0.04 + breath * 0.012];
    rot.LeftUpperArm = [-0.54 + breath * 0.015, -0.34, -(armDown - 0.12)];
    rot.RightUpperArm = [-0.54 + breath * 0.015, 0.34, armDown - 0.12];
    rot.LeftLowerArm = [-1.32 - breathLag * 0.02, -0.44, 0];
    rot.RightLowerArm = [-1.32 - breathLag * 0.02, 0.44, 0];
    rot.LeftHand = [0.06 + breathLag * 0.02, -0.24, 0];
    rot.RightHand = [0.06 + breathLag * 0.02, 0.24, 0];

    rot.LeftUpperLeg = [-0.03, 0.03, 0.04];
    rot.RightUpperLeg = [-0.03, -0.03, -0.04];
    rot.LeftLowerLeg = [0.06, 0, 0];
    rot.RightLowerLeg = [0.06, 0, 0];

    return {
      hipsOffset: [0, -0.008 + breath * 0.002, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.9, RightLowerArm: 0.9, LeftHand: 0.4, RightHand: 0.4 },
      axialTwists: { LeftLowerArmTwist: 0.34, RightLowerArmTwist: -0.34 },
    };
  }

  if (animId === 'enter_vehicle' || animId === 'exit_vehicle') {
    const tSeat =
      animId === 'enter_vehicle'
        ? smoothstep(0.18, 0.95, phase)
        : 1 - smoothstep(0.05, 0.85, phase);
    const duck = Math.sin(phase * Math.PI);
    const hipDrop = -(j.hipY - j.kneeY) * 0.94 * tSeat;

    rot.Hips = [-0.10 * tSeat + 0.06 * duck, 0.48 * (1 - tSeat), -0.05 * duck];
    rot.Spine = [0.10 * duck + 0.03 * tSeat, -0.06 * duck, 0];
    rot.Spine1 = [0.08 * duck + 0.02 * tSeat, -0.04 * duck, 0];
    rot.Chest = [0.09 * duck + 0.03 * tSeat, -0.05 * duck, 0];
    rot.UpperChest = [0.05 * duck, 0, 0];
    rot.Neck = [0.06 * duck, -0.08 * duck, 0];
    rot.NeckUpper = [0.04 * duck, -0.06 * duck, 0];
    rot.Head = [0.10 * duck, -0.18 * duck, 0];

    rot.LeftShoulder = [0, 0.06 * tSeat, -0.04];
    rot.RightShoulder = [0, 0.06 * tSeat, 0.04];
    rot.LeftUpperArm = [-0.32 - 0.48 * tSeat, -0.08, -armDown];
    rot.RightUpperArm = [-0.32 - 0.48 * tSeat, 0.08, armDown];
    rot.LeftLowerArm = [-0.62 - 0.12 * tSeat, -0.22, 0];
    rot.RightLowerArm = [-0.62 - 0.12 * tSeat, 0.22, 0];
    rot.LeftHand = [0.06 * tSeat, -0.06, 0];
    rot.RightHand = [0.06 * tSeat, 0.06, 0];

    rot.LeftUpperLeg = [-1.24 * tSeat - 0.22 * duck, 0.04, 0.06];
    rot.RightUpperLeg = [-1.20 * tSeat - 0.14 * duck, -0.04, -0.06];
    rot.LeftLowerLeg = [1.14 * tSeat + 0.34 * duck, 0, 0];
    rot.RightLowerLeg = [1.08 * tSeat + 0.24 * duck, 0, 0];
    rot.LeftFoot = [0.08 * tSeat, 0, 0];
    rot.RightFoot = [0.08 * tSeat, 0, 0];

    return {
      hipsOffset: [-0.14 * (1 - tSeat), hipDrop - 0.05 * duck, -0.05 * tSeat],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.72, RightLowerArm: 0.72, LeftHand: 0.28, RightHand: 0.28 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'crouch_walk') {
    const w = phase * tau;
    const stride = isF ? 0.34 : 0.38;
    const legAlt = asymWave(w, 0.18);
    const hipDrop = -(j.hipY - j.kneeY) * 0.56 + gaitBounce(w, 0.2) * 0.018;
    const swingL = Math.max(0, Math.sin(w + 0.5));
    const swingR = Math.max(0, -Math.sin(w + 0.5));
    const hipTwist = legAlt * 0.095;
    const legL = -1.00 - legAlt * stride;
    const legR = -1.00 + asymWave(w + Math.PI, 0.18) * stride;
    const kneeL = 1.38 + swingL * 0.42;
    const kneeR = 1.38 + swingR * 0.42;
    const armLag = Math.sin(w - 0.34);

    rot.Hips = [0.22, hipTwist, Math.cos(w) * 0.028];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.31,
      pitchOsc: Math.cos(w * 2) * 0.018,
      yawBase: 0,
      yawOsc: -hipTwist * 1.4,
      rollBase: 0,
      rollOsc: -Math.cos(w) * 0.02,
      neckPitch: -0.14,
      headPitch: -0.18,
      headYaw: hipTwist * 0.25,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [legAlt * 0.03, -hipTwist * 0.25, -0.04];
    rot.RightShoulder = [-legAlt * 0.03, -hipTwist * 0.25, 0.04];
    const isTacticalHold =
      propId === 'pistol' ||
      propId === 'tactical' ||
      propId === 'rifle' ||
      propId === 'shotgun' ||
      propId === 'binoculars';
    if (isTacticalHold) {
      rot.LeftUpperArm = [-0.46 + legAlt * 0.16, -0.10, -(armDown + 0.04)];
      rot.RightUpperArm = [-0.52 - legAlt * 0.16, 0.10, armDown + 0.04];
      rot.LeftLowerArm = [-0.94 - Math.max(0, -armLag) * 0.14, -0.24, 0];
      rot.RightLowerArm = [-0.98 - Math.max(0, armLag) * 0.14, 0.24, 0];
    } else {
      rot.LeftUpperArm = [-0.10 + legAlt * 0.22, -0.04, -(armDown + 0.02)];
      rot.RightUpperArm = [-0.12 - legAlt * 0.22, 0.04, armDown + 0.02];
      rot.LeftLowerArm = [-0.34 - Math.max(0, -armLag) * 0.14, -0.08, 0];
      rot.RightLowerArm = [-0.36 - Math.max(0, armLag) * 0.14, 0.08, 0];
    }
    rot.LeftHand = [0.03 - Math.sin(w - 0.55) * 0.06, -0.04, 0];
    rot.RightHand = [0.03 + Math.sin(w - 0.55) * 0.06, 0.04, 0];

    rot.LeftUpperLeg = [legL, 0.04, 0.08];
    rot.RightUpperLeg = [legR, -0.04, -0.08];
    rot.LeftLowerLeg = [kneeL, 0, 0];
    rot.RightLowerLeg = [kneeR, 0, 0];
    rot.LeftFoot = [-0.36 - Math.cos(w) * 0.14 + swingL * 0.16, 0, 0];
    rot.RightFoot = [-0.36 + Math.cos(w) * 0.14 + swingR * 0.16, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.2)) * 0.12, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.2)) * 0.12, 0, 0];
    rot.LeftToes = [-Math.max(0, Math.cos(w)) * 0.24, 0, 0];
    rot.RightToes = [-Math.max(0, -Math.cos(w)) * 0.24, 0, 0];

    return {
      hipsOffset: [Math.cos(w) * 0.016, hipDrop, -0.04],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.78 + armLag * 0.10, RightLowerArm: 0.78 - armLag * 0.10, LeftHand: 0.30, RightHand: 0.30 },
      axialTwists: {
        LeftLowerArmTwist: 0.28 + armLag * 0.10,
        RightLowerArmTwist: -0.28 + armLag * 0.10,
      },
    };
  }

  if (animId === 'sprint_panic') {
    const w = phase * tau;
    const stride = isF ? 0.86 : 0.92;
    const legAlt = asymWave(w, 0.22);
    const kickL = Math.max(0, Math.sin(w + 0.75));
    const kickR = Math.max(0, -Math.sin(w + 0.75));
    // Integer harmonic w so look-back wraps seamlessly without seam jump at phase=0/1
    const lookBack = Math.max(0, Math.sin(w));
    const lookBackLag = Math.max(0, Math.sin(w - 0.35));
    const hipTwist = legAlt * 0.16;
    const bounce = -0.058 + gaitBounce(w, 0.22) * 0.082;
    const armLag = Math.sin(w - 0.34);

    rot.Hips = [0.18, hipTwist, Math.cos(w) * 0.038];
    rot.Spine = [0.08, -hipTwist * 0.38 - lookBack * 0.08, -Math.cos(w) * 0.02];
    rot.Spine1 = [0.05, -hipTwist * 0.32 - lookBackLag * 0.08, 0];
    rot.Chest = [0.06, -hipTwist * 0.42 - lookBackLag * 0.10, 0];
    rot.UpperChest = [0.04, -lookBackLag * 0.12, 0];
    rot.Neck = [-0.08, -lookBackLag * 0.24, 0];
    rot.NeckUpper = [-0.04, -lookBackLag * 0.20, 0];
    rot.Head = [-0.08, -lookBackLag * 0.56, lookBackLag * 0.08];

    rot.LeftShoulder = [0.04 + legAlt * 0.08, 0.05, 0.02];
    rot.RightShoulder = [0.04 - legAlt * 0.08, 0.05, -0.02];
    rot.LeftUpperArm = [legAlt * 0.68 - 0.18, -0.14, -(armDown + 0.14)];
    rot.RightUpperArm = [-legAlt * 0.68 - 0.18, 0.14, armDown + 0.14];
    rot.LeftLowerArm = [-1.42 - Math.max(0, -armLag) * 0.28, -0.34, 0];
    rot.RightLowerArm = [-1.42 - Math.max(0, armLag) * 0.28, 0.34, 0];
    rot.LeftHand = [0.08 - Math.sin(w - 0.55) * 0.10, -0.10, 0];
    rot.RightHand = [0.08 + Math.sin(w - 0.55) * 0.10, 0.10, 0];

    rot.LeftUpperLeg = [-legAlt * stride - 0.10, 0, 0.03];
    rot.RightUpperLeg = [asymWave(w + Math.PI, 0.22) * stride - 0.10, 0, -0.03];
    rot.LeftLowerLeg = [0.22 + kickL * 1.24, 0, 0];
    rot.RightLowerLeg = [0.22 + kickR * 1.24, 0, 0];
    rot.LeftFoot = [-0.18 * Math.cos(w) + kickL * 0.28, 0, 0];
    rot.RightFoot = [0.18 * Math.cos(w) + kickR * 0.28, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.2)) * 0.18, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.2)) * 0.18, 0, 0];
    rot.LeftToes = [-kickL * 0.32, 0, 0];
    rot.RightToes = [-kickR * 0.32, 0, 0];

    return {
      hipsOffset: [0, bounce, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.78 + armLag * 0.14, RightLowerArm: 0.78 - armLag * 0.14, LeftHand: 0.30, RightHand: 0.30 },
      axialTwists: {
        LeftUpperArmTwist: armLag * 0.20,
        RightUpperArmTwist: armLag * 0.20,
        LeftLowerArmTwist: 0.30 + armLag * 0.12,
        RightLowerArmTwist: -0.30 + armLag * 0.12,
      },
    };
  }

  if (animId === 'slide_cover') {
    const enter = smootherstep(0.0, 0.20, phase);
    const slide = enter * (1 - smootherstep(0.74, 1.0, phase));
    const recover = smootherstep(0.72, 1.0, phase);
    const hipDrop = -(j.hipY - 0.17) * slide - (j.hipY - j.kneeY) * 0.52 * recover;

    rot.Hips = [-0.56 * slide + 0.20 * recover, -0.20 * slide, -0.24 * slide];
    rot.Spine = [0.16 * slide + 0.10 * recover, 0.06 * slide, 0.10 * slide];
    rot.Spine1 = [0.10 * slide + 0.06 * recover, 0.05 * slide, 0.06 * slide];
    rot.Chest = [0.14 * slide + 0.08 * recover, 0.06 * slide, 0.08 * slide];
    rot.UpperChest = [0.08 * slide, 0.06 * slide, 0];
    rot.Neck = [0.10 * slide - 0.06 * recover, -0.08 * slide, 0];
    rot.NeckUpper = [0.06 * slide - 0.04 * recover, -0.06 * slide, 0];
    rot.Head = [0.16 * slide - 0.12 * recover, -0.10 * slide, 0.08 * slide];

    rot.LeftShoulder = [0, -0.08 * slide, -0.04];
    rot.RightShoulder = [0, 0.10 * slide, 0.04];
    rot.LeftUpperArm = [0.36 * slide - 0.42 * recover, -0.20 * slide, -(armDown + 0.30 * slide)];
    rot.RightUpperArm = [-0.92 * slide - 0.58 * recover, 0.28, armDown];
    rot.LeftLowerArm = [-0.28 * slide - 0.85 * recover, -0.18, 0];
    rot.RightLowerArm = [-1.05 * slide - 0.85 * recover, 0.24, 0];
    rot.LeftHand = [-0.32 * slide, 0, 0];
    rot.RightHand = [0.06, 0.08, 0];

    rot.LeftUpperLeg = [-1.14 * slide - 0.94 * recover, 0.04, 0.08];
    rot.RightUpperLeg = [-1.34 * slide - 0.86 * recover, -0.20 * slide, -0.28 * slide - 0.08 * recover];
    rot.LeftLowerLeg = [0.18 + 1.24 * recover, 0, 0];
    rot.RightLowerLeg = [1.68 * slide + 1.32 * recover, 0, 0];
    rot.LeftFoot = [0.24 * slide - 0.46 * recover, 0, 0];
    rot.RightFoot = [0.12 * slide - 0.50 * recover, 0, 0];
    rot.RightToes = [-0.24 * recover, 0, 0];

    return {
      hipsOffset: [0, hipDrop, 0.22 * Math.sin(phase * Math.PI) * slide],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.70, RightLowerArm: 0.82, LeftHand: 0.28, RightHand: 0.30 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.30 },
    };
  }

  if (animId === 'combat_dodge') {
    const dash = Math.sin(phase * Math.PI);
    const duck = Math.sin(smootherstep(0.08, 0.88, phase) * Math.PI);
    const snap = smoothstep(0.05, 0.42, phase) * (1 - smoothstep(0.55, 1.0, phase));
    const snapLag = smoothstep(0.10, 0.48, phase) * (1 - smoothstep(0.58, 1.0, phase));
    const hipDrop = -0.16 * duck;

    rot.Hips = [0.24 * duck, -0.16 * snap, -0.22 * snap];
    rot.Spine = [0.12 * duck, 0.06 * snap, 0.10 * snap];
    rot.Spine1 = [0.08 * duck, 0.04 * snapLag, 0.08 * snapLag];
    rot.Chest = [0.10 * duck, 0.06 * snapLag, 0.08 * snapLag];
    rot.UpperChest = [0.06 * duck, 0.06 * snapLag, 0.06 * snapLag];
    rot.Neck = [-0.10 * duck, 0.04 * snapLag, -0.06 * snapLag];
    rot.NeckUpper = [-0.08 * duck, 0.02 * snapLag, -0.06 * snapLag];
    rot.Head = [-0.16 * duck, -0.06 * snapLag, -0.12 * snapLag];

    rot.LeftShoulder = [0, 0.06 * duck, -0.05];
    rot.RightShoulder = [0, 0.06 * duck, 0.05];
    rot.LeftUpperArm = [-0.34 * duck - 0.08, -0.10, -(armDown + 0.14 * snap)];
    rot.RightUpperArm = [-0.38 * duck - 0.08, 0.10, armDown + 0.12 * snap];
    rot.LeftLowerArm = [-0.56 - 0.18 * snapLag, -0.14, 0];
    rot.RightLowerArm = [-0.54 - 0.18 * snapLag, 0.14, 0];
    rot.LeftHand = [0.04 + 0.08 * snapLag, -0.04, 0];
    rot.RightHand = [0.04 + 0.08 * snapLag, 0.04, 0];

    rot.LeftUpperLeg = [-0.42 * duck, 0.05, 0.22 * dash + 0.06];
    rot.RightUpperLeg = [-0.68 * duck, -0.08, -0.26 * dash - 0.06];
    rot.LeftLowerLeg = [0.64 * duck + 0.08, 0, 0];
    rot.RightLowerLeg = [0.96 * duck + 0.08, 0, 0];
    rot.LeftFoot = [-0.22 * duck, 0, -0.12 * dash];
    rot.RightFoot = [-0.28 * duck, 0, 0.10 * dash];
    rot.RightHeel = [0.16 * dash, 0, 0];
    rot.RightToes = [-0.18 * dash, 0, 0];

    return {
      hipsOffset: [0.24 * dash, hipDrop, 0.04 * duck],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.78, RightLowerArm: 0.78, LeftHand: 0.30, RightHand: 0.30 },
      axialTwists: { LeftLowerArmTwist: 0.28, RightLowerArmTwist: -0.28 },
    };
  }

  if (animId === 'kick_door') {
    const chamber = smootherstep(0.0, 0.28, phase) * (1 - smootherstep(0.32, 0.56, phase));
    const extend = smootherstep(0.24, 0.44, phase) * (1 - smootherstep(0.56, 0.88, phase));
    const strikeLift = Math.max(chamber * 0.75, extend);

    rot.Hips = [-0.22 * extend + 0.04 * chamber, -0.20 * extend + 0.16 * chamber, 0.08 * extend];
    rot.Spine = [-0.10 * extend + 0.04 * chamber, 0.08 * extend, -0.03 * extend];
    rot.Spine1 = [-0.06 * extend + 0.03 * chamber, 0.06 * extend, -0.02 * extend];
    rot.Chest = [-0.08 * extend + 0.03 * chamber, 0.08 * extend, -0.03 * extend];
    rot.UpperChest = [-0.04 * extend, 0.06 * extend, 0];
    rot.Neck = [0.08 * extend, -0.04 * extend, 0];
    rot.NeckUpper = [0.06 * extend, -0.04 * extend, 0];
    rot.Head = [0.14 * extend, -0.10 * extend, 0];

    rot.LeftShoulder = [0, 0.04 * strikeLift, -0.05];
    rot.RightShoulder = [0, -0.06 * extend, 0.05];
    rot.LeftUpperArm = [-0.22 - 0.24 * extend, -0.10, -(armDown + 0.18 * extend)];
    rot.RightUpperArm = [-0.18 + 0.36 * extend, 0.08, armDown + 0.16 * extend];
    rot.LeftLowerArm = [-0.62, -0.16, 0];
    rot.RightLowerArm = [-0.52 + 0.18 * extend, 0.14, 0];
    rot.LeftHand = [0.08 * extend, -0.04, 0];
    rot.RightHand = [0.08 * extend, 0.04, 0];

    rot.LeftUpperLeg = [-0.14 * strikeLift, 0.04, 0.06];
    rot.RightUpperLeg = [-1.42 * chamber - 1.82 * extend + 1.56 * chamber * extend, -0.06, -0.07];
    rot.LeftLowerLeg = [0.22 * strikeLift + 0.04, 0, 0];
    rot.RightLowerLeg = [1.72 * chamber + 0.14 * extend, 0, 0];
    rot.LeftFoot = [-0.08 * strikeLift, 0, 0];
    rot.RightFoot = [0.26 * chamber - 0.12 * extend, 0, 0];
    rot.LeftHeel = [0.08 * strikeLift, 0, 0];
    rot.RightToes = [0.18 * chamber, 0, 0];

    return {
      hipsOffset: [0, -0.045 * strikeLift, 0.08 * extend],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.72, RightLowerArm: 0.72, LeftHand: 0.28, RightHand: 0.28 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'knife_slash') {
    const wind = smootherstep(0.0, 0.30, phase) * (1 - smootherstep(0.32, 0.48, phase));
    const slash = smootherstep(0.28, 0.56, phase) * (1 - smootherstep(0.66, 1.0, phase));
    const follow = smootherstep(0.34, 0.62, phase) * (1 - smootherstep(0.68, 1.0, phase));

    rot.Hips = [0.08, -0.34 * wind + 0.42 * slash, 0];
    rot.Spine = [0.04 + 0.10 * slash, -0.14 * wind + 0.20 * slash, 0.05 * slash];
    rot.Spine1 = [0.03 + 0.06 * slash, -0.10 * wind + 0.14 * follow, 0.03 * follow];
    rot.Chest = [0.04 + 0.10 * slash, -0.16 * wind + 0.22 * follow, 0.05 * follow];
    rot.UpperChest = [0.04 * follow, -0.14 * wind + 0.18 * follow, 0];
    rot.Neck = [-0.03, 0.12 * wind - 0.14 * follow, 0];
    rot.NeckUpper = [-0.02, 0.08 * wind - 0.10 * follow, 0];
    rot.Head = [-0.04, 0.22 * wind - 0.24 * follow, 0];

    rot.LeftShoulder = [0, 0.06 * slash, -0.05];
    rot.RightShoulder = [0, -0.12 * wind + 0.16 * slash, 0.06];
    rot.LeftUpperArm = [-0.28 - 0.16 * slash, -0.14, -(armDown + 0.04)];
    rot.RightUpperArm = [-1.42 * wind - 0.62 * slash - 0.28, -0.38 * wind + 0.62 * slash, armDown + 0.28 * wind - 0.14 * slash];
    rot.LeftLowerArm = [-0.58, -0.16, 0];
    rot.RightLowerArm = [-1.18 * wind - 0.32 * follow - 0.36, 0.22, 0];
    rot.RightHand = [0.14 * follow - 0.06 * wind, 0.14 * follow, -0.20 * follow];

    rot.LeftUpperLeg = [-0.32 - 0.16 * slash, 0.05, 0.08];
    rot.RightUpperLeg = [0.22 - 0.08 * slash, -0.06, -0.08];
    rot.LeftLowerLeg = [0.44 + 0.18 * slash, 0, 0];
    rot.RightLowerLeg = [0.24, 0, 0];
    rot.LeftFoot = [-0.14, 0, 0];
    rot.RightFoot = [-0.16, 0, 0];
    rot.RightHeel = [0.18 * slash, 0, 0];
    rot.RightToes = [-0.22 * slash, 0, 0];

    return {
      hipsOffset: [0, -0.045 - 0.03 * slash, 0.09 * slash],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.78, RightLowerArm: 0.72 + 0.26 * follow, LeftHand: 0.28, RightHand: 0.32 },
      axialTwists: {
        RightUpperArmTwist: -0.22 * wind + 0.26 * follow,
        RightLowerArmTwist: -0.28 - 0.20 * follow,
      },
    };
  }

  if (animId === 'block_guard') {
    const w = phase * tau;
    const weave = Math.sin(w);
    const weaveLag = Math.sin(w - 0.38);
    const bob = Math.abs(Math.sin(w * 2)) * 0.018;

    rot.Hips = [0.12, 0.32 + weave * 0.06, weave * 0.04];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.28,
      pitchOsc: bob * 1.2,
      yawBase: -0.22,
      yawOsc: -weave * 0.06,
      rollBase: 0,
      rollOsc: -weave * 0.09,
      neckPitch: 0.12,
      headPitch: 0.16,
      headYaw: -0.08,
      headRoll: 0.05 + weaveLag * 0.03,
      phaseW: w,
      lagRad: 0.36,
    });

    rot.LeftShoulder = [0.04, 0.10, -0.04 + weave * 0.02];
    rot.RightShoulder = [0.04, -0.10, 0.04 - weave * 0.02];
    rot.LeftUpperArm = [-0.66, -0.554, -0.101];
    rot.RightUpperArm = [-0.66, 0.554, 0.101];
    rot.LeftLowerArm = [-0.841, -2.243, 1.530];
    rot.RightLowerArm = [-0.841, 2.243, -1.530];
    rot.LeftHand = [0.10, -0.10, 0];
    rot.RightHand = [0.10, 0.10, 0];

    rot.LeftUpperLeg = [-0.36, 0.08, 0.09];
    rot.RightUpperLeg = [0.22, -0.10, -0.09];
    rot.LeftLowerLeg = [0.54, 0, 0];
    rot.RightLowerLeg = [0.38, 0, 0];
    rot.LeftFoot = [-0.18, 0, 0];
    rot.RightFoot = [-0.30, 0, 0];
    rot.RightHeel = [0.14, 0, 0];
    rot.RightToes = [-0.18, 0, 0];

    return {
      hipsOffset: [weave * 0.024, -0.055 - bob, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.72, RightLowerArm: 0.72, LeftHand: 0.26, RightHand: 0.26 },
      axialTwists: { LeftLowerArmTwist: 0.28, RightLowerArmTwist: -0.28 },
    };
  }

  if (animId === 'push_door') {
    const brace = smootherstep(0.0, 0.24, phase) * (1 - smootherstep(0.28, 0.50, phase));
    const push = smootherstep(0.18, 0.46, phase) * (1 - smootherstep(0.70, 1.0, phase));
    const strain = Math.sin(clamp01((phase - 0.30) / 0.42) * Math.PI * 2) * 0.03 * push;

    rot.Hips = [0.24 * push + 0.06 * brace, 0, 0];
    rot.Spine = [0.12 * push + 0.04 * brace, strain, 0];
    rot.Spine1 = [0.08 * push + 0.02 * brace, -strain, 0];
    rot.Chest = [0.10 * push + 0.04 * brace, 0, 0];
    rot.UpperChest = [0.08 * push, 0, 0];
    rot.Neck = [-0.08 * push, 0, 0];
    rot.NeckUpper = [-0.06 * push, 0, 0];
    rot.Head = [-0.14 * push, 0, 0];

    rot.LeftShoulder = [0, 0.14 * push, -0.04];
    rot.RightShoulder = [0, 0.14 * push, 0.04];
    rot.LeftUpperArm = [-0.74 * brace - 1.38 * push - 0.14, -0.18, -(armDown - 0.10)];
    rot.RightUpperArm = [-0.74 * brace - 1.38 * push - 0.14, 0.18, armDown - 0.10];
    rot.LeftLowerArm = [-1.42 * brace - 0.18 * push - 0.24, -0.14, 0];
    rot.RightLowerArm = [-1.42 * brace - 0.18 * push - 0.24, 0.14, 0];
    rot.LeftHand = [-0.78 * push, 0, 0];
    rot.RightHand = [-0.78 * push, 0, 0];

    rot.LeftUpperLeg = [-0.46 * push - 0.14, 0.04, 0.08];
    rot.RightUpperLeg = [0.34 * push + 0.06, -0.04, -0.08];
    rot.LeftLowerLeg = [0.66 * push + 0.20, 0, 0];
    rot.RightLowerLeg = [0.22 * push + 0.12, 0, 0];
    rot.LeftFoot = [-0.24 * push, 0, 0];
    rot.RightFoot = [-0.42 * push, 0, 0];
    rot.RightHeel = [0.22 * push, 0, 0];
    rot.RightToes = [-0.28 * push, 0, 0];

    return {
      hipsOffset: [0, -0.075 * push - 0.02 * brace, 0.14 * push],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.96, RightLowerArm: 0.96, LeftHand: 0.36, RightHand: 0.36 },
      axialTwists: { LeftLowerArmTwist: 0.34, RightLowerArmTwist: -0.34 },
    };
  }

  if (animId === 'heal_ally') {
    const w = phase * tau;
    const work = Math.sin(w);
    const workLag = Math.sin(w - 0.38);
    const hipDrop = -(j.hipY - j.kneeY) * 0.90;

    rot.Hips = [0.24, 0.06, 0];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.50,
      pitchOsc: Math.sin(w * 2) * 0.024,
      yawBase: 0,
      yawOsc: work * 0.055,
      rollBase: 0,
      rollOsc: work * 0.035,
      neckPitch: 0.12,
      headPitch: 0.16,
      headYaw: workLag * 0.065,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [work * 0.02, 0.08, -0.04];
    rot.RightShoulder = [-work * 0.02, 0.08, 0.04];
    rot.LeftUpperArm = [-0.88 + work * 0.10, -0.24, -(armDown - 0.08)];
    rot.RightUpperArm = [-0.92 - work * 0.10, 0.24, armDown - 0.08];
    rot.LeftLowerArm = [-0.88 - Math.cos(w - 0.32) * 0.12, -0.24, 0];
    rot.RightLowerArm = [-0.84 + Math.cos(w - 0.32) * 0.12, 0.24, 0];
    rot.LeftHand = [0.16 + workLag * 0.08, -0.08, 0];
    rot.RightHand = [0.16 - workLag * 0.08, 0.08, 0];

    rot.LeftUpperLeg = [-1.18, 0.05, 0.08];
    rot.LeftLowerLeg = [1.34, 0, 0];
    rot.LeftFoot = [-0.18, 0, 0];
    rot.RightUpperLeg = [0.12, -0.05, -0.08];
    rot.RightLowerLeg = [1.62, 0, 0];
    rot.RightFoot = [0.40, 0, 0];
    rot.RightToes = [-0.30, 0, 0];

    return {
      hipsOffset: [0, hipDrop + Math.sin(w * 2) * 0.004, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.90, RightLowerArm: 0.90, LeftHand: 0.34, RightHand: 0.34 },
      axialTwists: { LeftLowerArmTwist: 0.32, RightLowerArmTwist: -0.32 },
    };
  }

  if (animId === 'handcuff_arrest') {
    const reach = smootherstep(0.08, 0.42, phase) * (1 - smootherstep(0.76, 1.0, phase));
    const clampSnap = Math.sin(clamp01((phase - 0.34) / 0.34) * Math.PI * 2) * 0.08 * reach;

    rot.Hips = [0.16 * reach, -0.06 * reach, 0];
    rot.Spine = [0.12 * reach, 0.03 * reach, 0];
    rot.Spine1 = [0.08 * reach, 0.02 * reach, 0];
    rot.Chest = [0.10 * reach, 0.03 * reach, 0];
    rot.UpperChest = [0.05 * reach, 0.02 * reach, 0];
    rot.Neck = [0.06 * reach, 0, 0];
    rot.NeckUpper = [0.04 * reach, 0, 0];
    rot.Head = [0.14 * reach, 0, 0];

    rot.LeftShoulder = [0, 0.14 * reach, -0.04];
    rot.RightShoulder = [0, 0.14 * reach, 0.04];
    rot.LeftUpperArm = [-0.78 * reach - 0.12 + clampSnap, -0.34 * reach, -(armDown - 0.10)];
    rot.RightUpperArm = [-0.82 * reach - 0.12 - clampSnap, 0.34 * reach, armDown - 0.10];
    rot.LeftLowerArm = [-0.94 * reach - 0.24, -0.24, 0];
    rot.RightLowerArm = [-0.94 * reach - 0.24, 0.24, 0];
    rot.LeftHand = [0.10 * reach + clampSnap * 0.6, -0.14 * reach, 0];
    rot.RightHand = [0.10 * reach - clampSnap * 0.6, 0.14 * reach, 0];

    rot.LeftUpperLeg = [-0.30 * reach, 0.04, 0.07];
    rot.RightUpperLeg = [0.22 * reach, -0.04, -0.07];
    rot.LeftLowerLeg = [0.44 * reach + 0.04, 0, 0];
    rot.RightLowerLeg = [0.22 * reach + 0.04, 0, 0];
    rot.LeftFoot = [-0.14 * reach, 0, 0];
    rot.RightFoot = [-0.20 * reach, 0, 0];
    rot.RightHeel = [0.14 * reach, 0, 0];

    return {
      hipsOffset: [0, -0.045 * reach, 0.04 * reach],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.88, RightLowerArm: 0.88, LeftHand: 0.34, RightHand: 0.34 },
      axialTwists: { LeftLowerArmTwist: 0.32, RightLowerArmTwist: -0.32 },
    };
  }

  if (animId === 'cuffed_walk') {
    const w = phase * tau;
    const stride = isF ? 0.30 : 0.34;
    const legAlt = asymWave(w, 0.18);
    const swingL = Math.max(0, Math.sin(w + 0.55));
    const swingR = Math.max(0, -Math.sin(w + 0.55));
    const hipTwist = legAlt * 0.055;

    rot.Hips = [0.06, hipTwist, Math.cos(w) * 0.025];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.16,
      pitchOsc: Math.cos(w * 2) * 0.015,
      yawBase: 0,
      yawOsc: -hipTwist * 1.4,
      rollBase: 0,
      rollOsc: -Math.cos(w) * 0.022,
      neckPitch: 0.06,
      headPitch: 0.14,
      headYaw: Math.sin(w) * 0.10,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [0, 0.18, -0.04];
    rot.RightShoulder = [0, -0.18, 0.04];
    rot.LeftUpperArm = [0.296, -0.766, -1.071];
    rot.RightUpperArm = [0.296, 0.766, 1.071];
    rot.LeftLowerArm = [-0.331, -0.243, 0.076];
    rot.RightLowerArm = [-0.331, 0.243, -0.076];
    rot.LeftHand = [0.10, 0.22, 0];
    rot.RightHand = [0.10, -0.22, 0];

    rot.LeftUpperLeg = [-legAlt * stride, 0.02, 0.03];
    rot.RightUpperLeg = [asymWave(w + Math.PI, 0.18) * stride, -0.02, -0.03];
    rot.LeftLowerLeg = [0.08 + swingL * 0.48, 0, 0];
    rot.RightLowerLeg = [0.08 + swingR * 0.48, 0, 0];
    rot.LeftFoot = [-0.08 * Math.cos(w) + swingL * 0.14, 0, 0];
    rot.RightFoot = [0.08 * Math.cos(w) + swingR * 0.14, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.25)) * 0.10, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.25)) * 0.10, 0, 0];
    rot.LeftToes = [-swingL * 0.20, 0, 0];
    rot.RightToes = [-swingR * 0.20, 0, 0];

    return {
      hipsOffset: [Math.cos(w) * 0.012, -0.020 + gaitBounce(w, 0.2) * 0.018, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: -0.25, RightLowerArm: -0.25, LeftHand: -0.12, RightHand: -0.12 },
      axialTwists: { LeftUpperArmTwist: 0.14, RightUpperArmTwist: -0.14 },
    };
  }

  if (animId === 'phone_call') {
    const w = phase * tau;
    const gesture = asymWave(w, 0.16) * 0.12;
    const gestureLag = asymWave(w - 0.36, 0.16) * 0.12;
    const breath = organicBreath(w * 2);
    const weightShift = Math.sin(w) * 0.012;
    const hipsOffset: [number, number, number] = [0.015 + weightShift, -0.008 + breath * 0.002, 0];

    rot.Hips = [0.02, 0.04 + breath * 0.016, -0.025 - weightShift * 0.8];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.01,
      pitchOsc: breath * 0.016,
      yawBase: 0.01,
      yawOsc: breath * 0.014,
      rollBase: 0.02,
      rollOsc: weightShift * 0.4,
      neckPitch: 0.03,
      headPitch: 0.04 + Math.sin(w) * 0.025,
      headYaw: 0.06 + breath * 0.025,
      headRoll: -0.10,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [breath * 0.01, 0, -0.04 - breath * 0.01];
    rot.RightShoulder = [0.02 + breath * 0.01, 0.04, 0.04 + breath * 0.01];
    rot.LeftUpperArm = [-0.04 + gesture * 0.30, 0.02, -(armDown + 0.01)];
    rot.RightUpperArm = [-0.04, 0, armDown];
    rot.LeftLowerArm = [-0.18 - Math.abs(gestureLag) * 0.10, -0.04, 0];
    rot.RightLowerArm = [-0.14, 0, 0];
    rot.LeftHand = [0.02 + gestureLag * 0.12, -0.03 + gesture * 0.20, -0.02];
    rot.RightHand = [0.08, 0.10, -0.04];

    rot.LeftUpperLeg = [-0.04, 0.04, 0.05];
    rot.RightUpperLeg = [0.02, -0.04, -0.04];
    rot.LeftLowerLeg = [0.08, 0, 0];
    rot.RightLowerLeg = [0.04, 0, 0];
    rot.LeftFoot = [-0.04, 0, 0];
    rot.RightFoot = [-0.04, 0, 0];
    rot.LeftHeel = [Math.max(0, weightShift * 3.0) * 0.04, 0, 0];
    rot.RightHeel = [Math.max(0, -weightShift * 3.0) * 0.04, 0, 0];

    const spine = computePoseSpineTransforms(gender, hipsOffset, rot);
    const headQ = new THREE.Quaternion().setFromRotationMatrix(spine.headMatrix);
    const earWristLocal = isF
      ? new THREE.Vector3(-0.156, -0.018, 0.038 + breath * 0.004)
      : new THREE.Vector3(-0.170, -0.018, 0.042 + breath * 0.004);
    const targetWristWorld = earWristLocal.applyMatrix4(spine.headMatrix);
    const poleDirWorld = new THREE.Vector3(-0.74, -0.58, 0.34).normalize().applyQuaternion(headQ);

    const rightIK = solveArmIKQuaternionsForPose(
      gender,
      -1,
      spine.upperChestMatrix,
      rot.RightShoulder,
      targetWristWorld,
      poleDirWorld,
      0.24,
      -0.18,
    );

    return {
      hipsOffset,
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.36 + gesture * 0.25, LeftHand: 0.14 + gestureLag * 0.15, RightHand: 0.18 },
      axialTwists: {
        LeftLowerArmTwist: 0.14 + gesture * 0.18,
        RightLowerArmTwist: -0.26,
      },
      quaternionOverrides: {
        RightUpperArm: [rightIK.qUpper.x, rightIK.qUpper.y, rightIK.qUpper.z, rightIK.qUpper.w],
        RightLowerArm: [rightIK.qLower.x, rightIK.qLower.y, rightIK.qLower.z, rightIK.qLower.w],
      },
    };
  }

  if (animId === 'lean_wall_chill') {
    const w = phase * tau;
    const scan = Math.sin(w);
    const scanLag = Math.sin(w - 0.38);
    const breath = organicBreath(w * 2);
    const toeTap = Math.max(0, Math.sin(w * 2)) * 0.06;
    const hipsOffset: [number, number, number] = [scan * 0.006, -0.042 + breath * 0.002, -0.08];

    rot.Hips = [-0.10, 0.10 + scan * 0.02, 0.02];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.12,
      pitchOsc: breath * 0.014,
      yawBase: -0.04,
      yawOsc: scan * 0.03,
      rollBase: 0,
      rollOsc: scan * 0.01,
      neckPitch: 0.08 - breath * 0.008,
      headPitch: 0.10 + Math.sin(w * 2) * 0.014,
      headYaw: -0.12 + scanLag * 0.16,
      headRoll: 0.03 - scanLag * 0.02,
      phaseW: w,
      lagRad: 0.40,
    });

    rot.LeftUpperLeg = [-0.36, 0.06, 0.08];
    rot.RightUpperLeg = [-0.16, -0.04, -0.05];
    rot.LeftLowerLeg = [0.92, 0, 0];
    rot.RightLowerLeg = [0.10, 0, 0];
    rot.LeftFoot = [0.42, 0, 0];
    rot.RightFoot = [0.06 - toeTap, 0, 0];
    rot.LeftHeel = [0.14, 0, 0];
    rot.RightToes = [toeTap * 1.4, 0, 0];

    if (isF) {
      rot.LeftShoulder = [0, 0, -0.03 - breath * 0.008];
      rot.RightShoulder = [0, 0, 0.03 + breath * 0.008];
      rot.LeftUpperArm = [0.08 + breath * 0.012, 0.03, -(armDown - 0.03)];
      rot.RightUpperArm = [0.08 + breath * 0.012, -0.03, armDown - 0.03];
      rot.LeftLowerArm = [-0.16 - breath * 0.015, 0, -0.02];
      rot.RightLowerArm = [-0.16 - breath * 0.015, 0, 0.02];
      rot.LeftHand = [breath * 0.02, 0, -0.02];
      rot.RightHand = [breath * 0.02, 0, 0.02];

      return {
        hipsOffset,
        rotations: rot,
        axialRolls: { LeftLowerArm: 0.34, RightLowerArm: 0.34, LeftHand: 0.14, RightHand: 0.14 },
        axialTwists: { LeftLowerArmTwist: 0.12, RightLowerArmTwist: -0.12 },
      };
    }

    rot.LeftShoulder = [0.02, 0.10, -0.03 - breath * 0.008];
    rot.RightShoulder = [0.02, 0.10, 0.03 + breath * 0.008];
    rot.LeftHand = [-0.08, -0.16, 0];
    rot.RightHand = [-0.08, 0.16, 0];

    const spine = computePoseSpineTransforms(gender, hipsOffset, rot);
    const chestQ = new THREE.Quaternion().setFromRotationMatrix(spine.chestMatrix);
    const toWorld = (lx: number, ly: number, lz: number) =>
      new THREE.Vector3(lx, ly, lz).applyMatrix4(spine.chestMatrix);
    const dirToWorld = (lx: number, ly: number, lz: number) =>
      new THREE.Vector3(lx, ly, lz).normalize().applyQuaternion(chestQ);

    const leftIK = solveArmIKQuaternionsForPose(
      gender,
      1,
      spine.upperChestMatrix,
      rot.LeftShoulder,
      toWorld(-0.045, -0.005 + breath * 0.005, 0.215),
      dirToWorld(0.92, -0.32, 0.18),
      0.85,
      0.15,
    );
    const rightIK = solveArmIKQuaternionsForPose(
      gender,
      -1,
      spine.upperChestMatrix,
      rot.RightShoulder,
      toWorld(0.045, 0.030 + breath * 0.005, 0.242),
      dirToWorld(-0.92, -0.30, 0.20),
      -0.85,
      -0.15,
    );

    return {
      hipsOffset,
      rotations: rot,
      axialRolls: { LeftHand: 0.24, RightHand: 0.24 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
      quaternionOverrides: {
        LeftUpperArm: [leftIK.qUpper.x, leftIK.qUpper.y, leftIK.qUpper.z, leftIK.qUpper.w],
        LeftLowerArm: [leftIK.qLower.x, leftIK.qLower.y, leftIK.qLower.z, leftIK.qLower.w],
        RightUpperArm: [rightIK.qUpper.x, rightIK.qUpper.y, rightIK.qUpper.z, rightIK.qUpper.w],
        RightLowerArm: [rightIK.qLower.x, rightIK.qLower.y, rightIK.qLower.z, rightIK.qLower.w],
      },
    };
  }

  if (animId === 'sit_typing') {
    const w = phase * tau;
    const typeL = Math.sin(w * 6) * 0.05;
    const typeR = Math.cos(w * 6) * 0.05;
    const scan = Math.sin(w);
    const hipDrop = -(j.hipY - j.kneeY) * 0.94;
    const armSit = isF ? 0.58 : 0.56;

    rot.Hips = [-0.02, 0, 0];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.22,
      pitchOsc: organicBreath(w * 2) * 0.012,
      yawBase: 0,
      yawOsc: scan * 0.035,
      rollBase: 0,
      rollOsc: 0,
      neckPitch: 0.06,
      headPitch: 0.12 + Math.sin(w * 2) * 0.016,
      headYaw: scan * 0.065,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.36,
    });

    rot.LeftShoulder = [typeL * 0.25, 0.06, -0.04];
    rot.RightShoulder = [typeR * 0.25, 0.06, 0.04];
    rot.LeftUpperArm = [-0.74 + typeL * 0.2, -0.14, -(armSit - 0.04)];
    rot.RightUpperArm = [-0.74 + typeR * 0.2, 0.14, armSit - 0.04];
    rot.LeftLowerArm = [-1.05 + typeL, -0.18, 0];
    rot.RightLowerArm = [-1.05 + typeR, 0.18, 0];
    rot.LeftHand = [0.12 - typeL * 1.4, -0.06, 0];
    rot.RightHand = [0.12 - typeR * 1.4, 0.06, 0];

    const thighSpread = isF ? 0.02 : 0.07;
    rot.LeftUpperLeg = [-1.46, 0.03, thighSpread];
    rot.RightUpperLeg = [-1.46, -0.03, -thighSpread];
    rot.LeftLowerLeg = [1.46, 0, 0];
    rot.RightLowerLeg = [1.46, 0, 0];
    rot.LeftFoot = [0.08, 0, 0];
    rot.RightFoot = [0.08, 0, 0];
    rot.RightToes = [-Math.max(0, Math.sin(w * 2)) * 0.08, 0, 0];

    return {
      hipsOffset: [0, hipDrop, -0.04],
      rotations: rot,
      axialRolls: { LeftLowerArm: 1.06, RightLowerArm: 1.06, LeftHand: 0.42, RightHand: 0.42 },
      axialTwists: { LeftLowerArmTwist: 0.34, RightLowerArmTwist: -0.34 },
    };
  }

  if (animId === 'swim_forward') {
    const w = phase * tau;
    const strokeL = asymWave(w, 0.22);
    const strokeR = asymWave(w + Math.PI, 0.22);
    const breathTurn = Math.max(0, Math.sin(w - 0.4));
    const kick = Math.sin(w * 2);

    rot.Hips = [1.46, Math.sin(w) * 0.14, Math.sin(w) * 0.12];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.24,
      pitchOsc: kick * 0.025,
      yawBase: 0,
      yawOsc: -Math.sin(w) * 0.22,
      rollBase: 0,
      rollOsc: -Math.sin(w) * 0.08,
      neckPitch: -0.26,
      headPitch: -0.42,
      headYaw: -breathTurn * 0.42,
      headRoll: breathTurn * 0.14,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [0, 0.06 + Math.max(0, strokeL) * 0.08, Math.max(0, -strokeL) * 0.14];
    rot.RightShoulder = [0, 0.06 + Math.max(0, strokeR) * 0.08, -Math.max(0, -strokeR) * 0.14];
    rot.LeftUpperArm = [-1.25 - strokeL * 1.05, -0.14, -(armDown + 0.26 + Math.max(0, strokeL) * 0.34)];
    rot.RightUpperArm = [-1.25 - strokeR * 1.05, 0.14, armDown + 0.26 + Math.max(0, strokeR) * 0.34];
    rot.LeftLowerArm = [-0.34 - Math.max(0, -strokeL) * 0.65, -0.14, 0];
    rot.RightLowerArm = [-0.34 - Math.max(0, -strokeR) * 0.65, 0.14, 0];
    rot.LeftHand = [0.16 - strokeL * 0.22, 0, 0];
    rot.RightHand = [0.16 - strokeR * 0.22, 0, 0];

    rot.LeftUpperLeg = [kick * 0.34, 0, 0.05];
    rot.RightUpperLeg = [-kick * 0.34, 0, -0.05];
    rot.LeftLowerLeg = [0.28 + Math.max(0, -kick) * 0.32, 0, 0];
    rot.RightLowerLeg = [0.28 + Math.max(0, kick) * 0.32, 0, 0];
    rot.LeftFoot = [0.52 + kick * 0.12, 0, 0];
    rot.RightFoot = [0.52 - kick * 0.12, 0, 0];
    rot.LeftToes = [0.22 + kick * 0.14, 0, 0];
    rot.RightToes = [0.22 - kick * 0.14, 0, 0];

    return {
      hipsOffset: [0, -0.12 + Math.sin(w * 2) * 0.025, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.72, RightLowerArm: 0.72, LeftHand: 0.28, RightHand: 0.28 },
      axialTwists: {
        LeftUpperArmTwist: strokeL * 0.24,
        RightUpperArmTwist: -strokeR * 0.24,
        LeftLowerArmTwist: 0.26,
        RightLowerArmTwist: -0.26,
      },
    };
  }

  if (animId === 'climb_ladder') {
    const w = phase * tau;
    const alt = asymWave(w, 0.22);
    const hipTwist = alt * 0.095;

    rot.Hips = [0.10, hipTwist, alt * 0.03];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.12,
      pitchOsc: Math.cos(w * 2) * 0.018,
      yawBase: 0,
      yawOsc: -hipTwist * 1.1,
      rollBase: 0,
      rollOsc: -alt * 0.04,
      neckPitch: -0.14,
      headPitch: -0.26,
      headYaw: alt * 0.05,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.35,
    });

    rot.LeftShoulder = [0, 0.04, -0.06 - Math.max(0, -alt) * 0.14];
    rot.RightShoulder = [0, 0.04, 0.06 + Math.max(0, alt) * 0.14];
    rot.LeftUpperArm = [-1.72 + alt * 0.68, -0.14, -(armDown + 0.06)];
    rot.RightUpperArm = [-1.72 - alt * 0.68, 0.14, armDown + 0.06];
    rot.LeftLowerArm = [-0.66 - Math.max(0, alt) * 0.78, -0.14, 0];
    rot.RightLowerArm = [-0.66 - Math.max(0, -alt) * 0.78, 0.14, 0];
    rot.LeftHand = [0.10 - alt * 0.10, -0.05, 0];
    rot.RightHand = [0.10 + alt * 0.10, 0.05, 0];

    rot.LeftUpperLeg = [-0.66 - alt * 0.52, 0.04, 0.09];
    rot.RightUpperLeg = [-0.66 + alt * 0.52, -0.04, -0.09];
    rot.LeftLowerLeg = [0.96 + Math.max(0, alt) * 0.48, 0, 0];
    rot.RightLowerLeg = [0.96 + Math.max(0, -alt) * 0.48, 0, 0];
    rot.LeftFoot = [-0.24 - alt * 0.08, 0, 0];
    rot.RightFoot = [-0.24 + alt * 0.08, 0, 0];
    rot.LeftToes = [-Math.max(0, -alt) * 0.24, 0, 0];
    rot.RightToes = [-Math.max(0, alt) * 0.24, 0, 0];

    return {
      hipsOffset: [0, -0.05 + Math.cos(w * 2) * 0.025, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.76, RightLowerArm: 0.76, LeftHand: 0.28, RightHand: 0.28 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'car_crash_impact') {
    const fwd = smootherstep(0.0, 0.24, phase) * (1 - smootherstep(0.26, 0.48, phase));
    const rebound = smootherstep(0.28, 0.54, phase) * (1 - smootherstep(0.58, 0.88, phase));
    const neckWhip = smootherstep(0.06, 0.30, phase) * (1 - smootherstep(0.32, 0.54, phase));
    const slump = smootherstep(0.60, 1.0, phase);
    const hipDrop = -(j.hipY - j.kneeY) * 0.96;

    rot.Hips = [-0.14 + 0.16 * fwd - 0.12 * rebound, 0.08 * fwd, 0.08 * slump];
    rot.Spine = [0.03 + 0.30 * fwd - 0.16 * rebound + 0.14 * slump, 0, 0.03 * slump];
    rot.Spine1 = [0.03 + 0.28 * fwd - 0.14 * rebound + 0.12 * slump, 0, 0.03 * slump];
    rot.Chest = [0.03 + 0.28 * fwd - 0.14 * rebound + 0.12 * slump, 0, 0];
    rot.UpperChest = [0.01 + 0.16 * fwd - 0.10 * rebound + 0.08 * slump, 0, 0];
    rot.Neck = [0.18 * neckWhip - 0.18 * rebound + 0.09 * slump, 0, 0];
    rot.NeckUpper = [0.18 * neckWhip - 0.16 * rebound + 0.08 * slump, 0, 0];
    rot.Head = [0.44 * neckWhip - 0.40 * rebound + 0.27 * slump, 0.14 * slump, 0.12 * slump];

    rot.LeftShoulder = [0.08 * fwd - 0.06 * rebound, 0.08 * fwd, -0.04];
    rot.RightShoulder = [0.08 * fwd - 0.06 * rebound, 0.08 * fwd, 0.04];
    rot.LeftUpperArm = [-0.88 - 0.54 * fwd + 0.34 * slump, -0.18, -0.48];
    rot.RightUpperArm = [-0.88 - 0.54 * fwd + 0.34 * slump, 0.18, 0.48];
    rot.LeftLowerArm = [-0.70 - 0.65 * fwd + 0.10 * slump, -0.22, 0];
    rot.RightLowerArm = [-0.70 - 0.65 * fwd + 0.10 * slump, 0.22, 0];
    rot.LeftHand = [0.18 * fwd, -0.08, 0];
    rot.RightHand = [0.18 * fwd, 0.08, 0];

    rot.LeftUpperLeg = [-1.22 + 0.14 * fwd, 0.04, 0.06];
    rot.RightUpperLeg = [-1.18 + 0.14 * fwd, -0.04, -0.06];
    rot.LeftLowerLeg = [1.05, 0, 0];
    rot.RightLowerLeg = [0.96, 0, 0];
    rot.LeftFoot = [0.12, 0, 0];
    rot.RightFoot = [0.22, 0, 0];

    return {
      hipsOffset: [0, hipDrop, -0.06 + 0.12 * fwd - 0.06 * rebound],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.72, RightLowerArm: 0.72, LeftHand: 0.28, RightHand: 0.28 },
      axialTwists: { LeftLowerArmTwist: 0.24, RightLowerArmTwist: -0.24 },
    };
  }

  if (animId === 'crawl_wounded') {
    const w = phase * tau;
    const reach = asymWave(w, 0.24);
    const hipDrop = -(j.hipY - 0.22);

    rot.Hips = [1.52, reach * 0.16, 0.05 * reach];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.28,
      pitchOsc: Math.cos(w * 2) * 0.02,
      yawBase: 0,
      yawOsc: -reach * 0.26,
      rollBase: 0,
      rollOsc: -reach * 0.03,
      neckPitch: -0.22,
      headPitch: -0.42,
      headYaw: reach * 0.10,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.42,
    });

    rot.LeftShoulder = [0, 0.08 - reach * 0.06, -0.05];
    rot.RightShoulder = [0, 0.08 + reach * 0.06, 0.05];
    rot.LeftUpperArm = [-1.75 - reach * 0.52, -0.22, -(armDown + 0.16)];
    rot.RightUpperArm = [-1.75 + reach * 0.52, 0.22, armDown + 0.16];
    rot.LeftLowerArm = [-1.42 + Math.max(0, -reach) * 0.45, -0.22, 0];
    rot.RightLowerArm = [-1.42 + Math.max(0, reach) * 0.45, 0.22, 0];
    rot.LeftHand = [0.32, -0.12, 0];
    rot.RightHand = [0.32, 0.12, 0];

    rot.LeftUpperLeg = [-0.14 - Math.max(0, reach) * 0.48, 0.04, 0.10];
    rot.RightUpperLeg = [0.12, -0.04, -0.10];
    rot.LeftLowerLeg = [0.34 + Math.max(0, reach) * 0.92, 0, 0];
    rot.RightLowerLeg = [0.24, 0, 0];
    rot.LeftFoot = [0.54, 0, 0];
    rot.RightFoot = [0.54, 0, 0];
    rot.LeftToes = [-0.34 * Math.max(0, reach), 0, 0];
    rot.RightToes = [0.22, 0, 0];

    return {
      hipsOffset: [reach * 0.02, hipDrop, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.98, RightLowerArm: 0.98, LeftHand: 0.42, RightHand: 0.42 },
      axialTwists: { LeftLowerArmTwist: 0.38, RightLowerArmTwist: -0.38 },
    };
  }

  if (animId === 'cough_choke') {
    const w = phase * tau;
    const spasm = Math.pow(Math.max(0, Math.sin(w * 2)), 2);
    const spasmLag = Math.pow(Math.max(0, Math.sin(w * 2 - 0.36)), 2);

    rot.Hips = [0.14 + spasm * 0.08, 0, 0];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.68,
      pitchOsc: spasm * 0.42,
      yawBase: 0,
      yawOsc: Math.sin(w) * 0.03,
      rollBase: 0,
      rollOsc: 0,
      neckPitch: 0.14 + spasmLag * 0.08,
      headPitch: 0.22 + spasmLag * 0.16,
      headYaw: Math.sin(w) * 0.06,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.36,
    });

    rot.LeftShoulder = [spasm * 0.03, 0.04, -0.04 - spasm * 0.03];
    rot.RightShoulder = [spasm * 0.04, 0.14, 0.04 + spasm * 0.03];
    rot.LeftUpperArm = [-0.14, -0.05, -(armDown + 0.02)];
    rot.RightUpperArm = [-1.06 - spasm * 0.08, 0.44, armDown - 0.18];
    rot.LeftLowerArm = [-0.30, -0.06, 0];
    rot.RightLowerArm = [-1.88 - spasmLag * 0.08, 0.38, 0];
    rot.RightHand = [0.10 + spasmLag * 0.08, 0.12, 0];

    rot.LeftUpperLeg = [-0.26 - spasm * 0.08, 0.04, 0.07];
    rot.RightUpperLeg = [-0.20 - spasm * 0.08, -0.04, -0.07];
    rot.LeftLowerLeg = [0.40 + spasm * 0.14, 0, 0];
    rot.RightLowerLeg = [0.32 + spasm * 0.14, 0, 0];
    rot.LeftFoot = [-0.14, 0, 0];
    rot.RightFoot = [-0.12, 0, 0];
    rot.LeftHeel = [spasm * 0.06, 0, 0];

    return {
      hipsOffset: [0, -0.065 - spasm * 0.03, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.85, RightLowerArm: 0.72, LeftHand: 0.32, RightHand: 0.28 },
      axialTwists: { LeftLowerArmTwist: 0.28, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'use_binoculars') {
    const w = phase * tau;
    const scan = Math.sin(w);
    const breath = organicBreath(w * 2);

    rot.Hips = [0.04, scan * 0.12, 0];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.06,
      pitchOsc: breath * 0.01,
      yawBase: 0,
      yawOsc: scan * 0.36,
      rollBase: 0,
      rollOsc: 0,
      neckPitch: -0.02,
      headPitch: -0.04,
      headYaw: scan * 0.14,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.36,
    });

    rot.LeftShoulder = [0.04, 0.12, -0.04];
    rot.RightShoulder = [0.04, -0.12, 0.04];
    rot.LeftUpperArm = [-1.05, -1.215, 0.318];
    rot.RightUpperArm = [-1.05, 1.215, -0.318];
    rot.LeftLowerArm = [-0.887, -2.107, 1.426];
    rot.RightLowerArm = [-0.887, 2.107, -1.426];
    rot.LeftHand = [0.06, -0.10, 0];
    rot.RightHand = [0.06, 0.10, 0];

    rot.LeftUpperLeg = [-0.14, 0.04, 0.07];
    rot.RightUpperLeg = [0.08, -0.04, -0.07];
    rot.LeftLowerLeg = [0.22, 0, 0];
    rot.RightLowerLeg = [0.14, 0, 0];
    rot.LeftFoot = [-0.08, 0, 0];
    rot.RightFoot = [-0.14, 0, 0];
    rot.RightHeel = [0.08, 0, 0];

    return {
      hipsOffset: [0, -0.020, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.64, RightLowerArm: 0.64, LeftHand: 0.24, RightHand: 0.24 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'flashlight_search') {
    const w = phase * tau;
    const sweep = Math.sin(w);
    const sweepLag = Math.sin(w - 0.38);
    const bob = Math.sin(w * 2) * 0.06;

    rot.Hips = [0.08, sweep * 0.14, 0];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.11,
      pitchOsc: organicBreath(w * 2) * 0.012,
      yawBase: 0,
      yawOsc: sweep * 0.32,
      rollBase: 0,
      rollOsc: sweep * 0.02,
      neckPitch: -0.03,
      headPitch: -0.04,
      headYaw: sweepLag * 0.22,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.40,
    });

    rot.LeftShoulder = [0, 0, -0.04];
    rot.RightShoulder = [0.04, 0.08 - sweep * 0.04, 0.06];
    rot.LeftUpperArm = [-0.05, 0.02, -(armDown - 0.02)];
    rot.RightUpperArm = [-1.18 + bob, -sweep * 0.34 + 0.12, armDown - 0.08];
    rot.LeftLowerArm = [-0.20, -0.04, 0];
    rot.RightLowerArm = [-0.72 + bob * 0.5, 0.18, 0];
    rot.RightHand = [0.08 + bob * 0.35, 0.06 - sweepLag * 0.08, 0];

    rot.LeftUpperLeg = [-0.18, 0.04, 0.07];
    rot.RightUpperLeg = [0.10, -0.04, -0.07];
    rot.LeftLowerLeg = [0.28, 0, 0];
    rot.RightLowerLeg = [0.18, 0, 0];
    rot.LeftFoot = [-0.10, 0, 0];
    rot.RightFoot = [-0.18, 0, 0];
    rot.RightHeel = [0.10, 0, 0];

    return {
      hipsOffset: [0, -0.035, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.36, RightLowerArm: 0.72, LeftHand: 0.14, RightHand: 0.28 },
      axialTwists: { LeftLowerArmTwist: 0.12, RightLowerArmTwist: -0.28 - sweepLag * 0.14 },
    };
  }

  if (animId === 'police_radio_talk') {
    const w = phase * tau;
    const breath = organicBreath(w);
    const nod = Math.sin(w * 2) * 0.022;

    rot.Hips = [0.02, -0.04, 0.02];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.04,
      pitchOsc: breath * 0.015,
      yawBase: -0.04,
      yawOsc: Math.sin(w) * 0.02,
      rollBase: 0,
      rollOsc: 0,
      neckPitch: 0.08,
      headPitch: 0.12 + nod,
      headYaw: -0.22,
      headRoll: 0.12,
      phaseW: w,
      lagRad: 0.36,
    });

    rot.LeftShoulder = [0.04, 0.08, -0.02 - breath * 0.01];
    rot.RightShoulder = [0, 0, 0.04 + breath * 0.01];
    rot.LeftUpperArm = [-0.240, -0.787, -0.167];
    rot.RightUpperArm = [-0.04, -0.02, armDown + 0.02];
    rot.LeftLowerArm = [-0.567, -2.679, 1.818];
    rot.RightLowerArm = [-0.18, 0.04, 0];
    rot.LeftHand = [0.14 + nod * 0.5, -0.12, 0];
    rot.RightHand = [0.02, 0.02, 0.02];

    rot.LeftUpperLeg = [-0.06, 0.04, 0.05];
    rot.RightUpperLeg = [0.02, -0.04, -0.05];
    rot.LeftLowerLeg = [0.12, 0, 0];
    rot.RightLowerLeg = [0.06, 0, 0];
    rot.LeftFoot = [-0.06, 0, 0];
    rot.RightFoot = [-0.06, 0, 0];

    return {
      hipsOffset: [0.012, -0.012 + breath * 0.002, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.68, RightLowerArm: 0.34, LeftHand: 0.26, RightHand: 0.14 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.12 },
    };
  }

  if (animId === 'phone_text_walk') {
    const w = phase * tau;
    const stride = isF ? 0.34 : 0.38;
    const legAlt = asymWave(w, 0.20);
    const swingL = Math.max(0, Math.sin(w + 0.55));
    const swingR = Math.max(0, -Math.sin(w + 0.55));
    const hipTwist = legAlt * (isF ? 0.075 : 0.055);
    const thumbTap = Math.sin(w * 4) * 0.03;

    rot.Hips = [0.04, hipTwist, Math.cos(w) * 0.02];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.08,
      pitchOsc: Math.cos(w * 2) * 0.014,
      yawBase: 0,
      yawOsc: -hipTwist * 1.05,
      rollBase: 0,
      rollOsc: -Math.cos(w) * 0.018,
      neckPitch: 0.16,
      headPitch: 0.28 + Math.cos(w * 2) * 0.012,
      headYaw: hipTwist * 0.3,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.36,
    });

    rot.LeftShoulder = [legAlt * 0.04, 0, -0.04];
    rot.RightShoulder = [0, 0.06, 0.04];
    rot.LeftUpperArm = [legAlt * 0.28 - 0.04, 0.02, -(armDown + 0.01)];
    rot.RightUpperArm = [-0.58, 0.24, armDown - 0.06];
    rot.LeftLowerArm = [-0.28 - Math.max(0, -Math.sin(w - 0.25)) * 0.24, 0, -0.01];
    rot.RightLowerArm = [-1.42 + thumbTap, 0.26, 0];
    rot.LeftHand = [0.04 - Math.sin(w - 0.50) * 0.06, -0.03, 0];
    rot.RightHand = [-0.18 + thumbTap, 0.14, 0];

    rot.LeftUpperLeg = [-legAlt * stride, 0, 0.02];
    rot.RightUpperLeg = [asymWave(w + Math.PI, 0.20) * stride, 0, -0.02];
    rot.LeftLowerLeg = [0.08 + swingL * 0.54, 0, 0];
    rot.RightLowerLeg = [0.08 + swingR * 0.54, 0, 0];
    rot.LeftFoot = [-0.08 * Math.cos(w) + swingL * 0.14, 0, 0];
    rot.RightFoot = [0.08 * Math.cos(w) + swingR * 0.14, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.25)) * 0.12, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.25)) * 0.12, 0, 0];
    rot.LeftToes = [-swingL * 0.22, 0, 0];
    rot.RightToes = [-swingR * 0.22, 0, 0];

    return {
      hipsOffset: [Math.cos(w) * 0.012, -0.020 + gaitBounce(w, 0.22) * 0.018, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.45, RightLowerArm: 0.46, LeftHand: 0.18, RightHand: 0.22 },
      axialTwists: { LeftLowerArmTwist: 0.16, RightLowerArmTwist: -0.22 },
    };
  }

  if (animId === 'cover_low_peek') {
    const peek = smootherstep(0.18, 0.48, phase) * (1 - smootherstep(0.72, 1.0, phase));
    const crouchWeight = 1 - peek * 0.72;
    const hipDrop = -(j.hipY - j.kneeY) * (0.76 * (1 - peek) + 0.22 * peek);

    rot.Hips = [0.22 * crouchWeight + 0.08 * peek, 0.10, 0];
    rot.Spine = [0.09 * crouchWeight + 0.03 * peek, -0.02, 0];
    rot.Spine1 = [0.07 * crouchWeight + 0.03 * peek, -0.02, 0];
    rot.Chest = [0.07 * crouchWeight + 0.02 * peek, -0.02, 0];
    rot.UpperChest = [0.05 * crouchWeight + 0.02 * peek, -0.02, 0];
    rot.Neck = [-0.09 * crouchWeight, 0, 0];
    rot.NeckUpper = [-0.07 * crouchWeight, 0, 0];
    rot.Head = [-0.16 * crouchWeight, 0, 0];

    rot.LeftShoulder = [0, 0.12 * peek, -0.04];
    rot.RightShoulder = [0, 0.12 * peek, 0.04];
    rot.LeftUpperArm = [-0.54 - 0.66 * peek, -0.10 - 0.52 * peek, -(armDown + 0.02)];
    rot.RightUpperArm = [-0.62 - 0.62 * peek, 0.10 + 0.34 * peek, armDown + 0.02];
    rot.LeftLowerArm = [-0.94 + 0.26 * peek, -0.26, 0];
    rot.RightLowerArm = [-0.98 + 0.44 * peek, 0.24, 0];

    rot.LeftUpperLeg = [-1.18 * (1 - peek) - 0.58 * peek, 0.06, 0.09];
    rot.RightUpperLeg = [-1.02 * (1 - peek) - 0.34 * peek, -0.06, -0.09];
    rot.LeftLowerLeg = [1.68 * (1 - peek) + 0.88 * peek, 0, 0];
    rot.RightLowerLeg = [1.56 * (1 - peek) + 0.64 * peek, 0, 0];
    rot.LeftFoot = [-0.58 * (1 - peek) - 0.28 * peek, 0, 0];
    rot.RightFoot = [-0.60 * (1 - peek) - 0.30 * peek, 0, 0];
    rot.RightHeel = [0.16 * (1 - peek), 0, 0];
    rot.RightToes = [-0.22 * (1 - peek), 0, 0];

    return {
      hipsOffset: [0, hipDrop, -0.04 + 0.06 * peek],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.86, RightLowerArm: 0.78, LeftHand: 0.32, RightHand: 0.28 },
      axialTwists: { LeftLowerArmTwist: 0.30, RightLowerArmTwist: -0.28 },
    };
  }

  if (animId === 'drive_boat_stand') {
    const w = phase * tau;
    const wave = Math.sin(w);
    const roll = Math.cos(w);

    rot.Hips = [0.06 + wave * 0.05, 0, roll * 0.05];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.10,
      pitchOsc: -wave * 0.025,
      yawBase: 0,
      yawOsc: wave * 0.04,
      rollBase: 0,
      rollOsc: -roll * 0.07,
      neckPitch: -0.04,
      headPitch: -0.04,
      headYaw: wave * 0.10,
      headRoll: -roll * 0.03,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [0, 0.04, -0.04 - roll * 0.03];
    rot.RightShoulder = [0, 0.04, 0.04 + roll * 0.03];
    rot.LeftUpperArm = [-0.94 + roll * 0.14, -0.08, -(armDown + 0.04)];
    rot.RightUpperArm = [-0.94 - roll * 0.14, 0.08, armDown + 0.04];
    rot.LeftLowerArm = [-0.58 - roll * 0.08, -0.20, 0];
    rot.RightLowerArm = [-0.58 + roll * 0.08, 0.20, 0];
    rot.LeftHand = [0.06, -0.08, 0];
    rot.RightHand = [0.06, 0.08, 0];

    rot.LeftUpperLeg = [-0.18 + wave * 0.04, 0.06, 0.13];
    rot.RightUpperLeg = [-0.18 + wave * 0.04, -0.06, -0.13];
    rot.LeftLowerLeg = [0.32 - wave * 0.05, 0, 0];
    rot.RightLowerLeg = [0.32 - wave * 0.05, 0, 0];
    rot.LeftFoot = [-0.14, 0, 0];
    rot.RightFoot = [-0.14, 0, 0];
    rot.LeftHeel = [Math.max(0, -roll) * 0.06, 0, 0];
    rot.RightHeel = [Math.max(0, roll) * 0.06, 0, 0];

    return {
      hipsOffset: [roll * 0.015, -0.032 + wave * 0.022, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.72, RightLowerArm: 0.72, LeftHand: 0.28, RightHand: 0.28 },
      axialTwists: { LeftLowerArmTwist: 0.26, RightLowerArmTwist: -0.26 },
    };
  }

  if (animId === 'carry_crate') {
    const w = phase * tau;
    const stride = isF ? 0.30 : 0.34;
    const legAlt = asymWave(w, 0.20);
    const swingL = Math.max(0, Math.sin(w + 0.5));
    const swingR = Math.max(0, -Math.sin(w + 0.5));
    const hipTwist = legAlt * 0.06;

    rot.Hips = [-0.04, hipTwist, Math.cos(w) * 0.02];
    setSegmentedSpineWave(rot, {
      pitchBase: -0.12,
      pitchOsc: Math.cos(w * 2) * 0.015,
      yawBase: 0,
      yawOsc: -hipTwist * 1.1,
      rollBase: 0,
      rollOsc: -Math.cos(w) * 0.018,
      neckPitch: 0.06,
      headPitch: 0.08,
      headYaw: hipTwist * 0.35,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [0.02, 0.08, -0.04];
    rot.RightShoulder = [0.02, 0.08, 0.04];
    rot.LeftUpperArm = [-0.34, -0.10, -(armDown + 0.06)];
    rot.RightUpperArm = [-0.34, 0.10, armDown + 0.06];
    rot.LeftLowerArm = [-1.18, -0.24, 0];
    rot.RightLowerArm = [-1.18, 0.24, 0];
    rot.LeftHand = [-0.18, -0.14, 0];
    rot.RightHand = [-0.18, 0.14, 0];

    rot.LeftUpperLeg = [-legAlt * stride - 0.08, 0.03, 0.06];
    rot.RightUpperLeg = [asymWave(w + Math.PI, 0.20) * stride - 0.08, -0.03, -0.06];
    rot.LeftLowerLeg = [0.22 + swingL * 0.52, 0, 0];
    rot.RightLowerLeg = [0.22 + swingR * 0.52, 0, 0];
    rot.LeftFoot = [-0.12 * Math.cos(w) + swingL * 0.14, 0, 0];
    rot.RightFoot = [0.12 * Math.cos(w) + swingR * 0.14, 0, 0];
    rot.LeftHeel = [Math.max(0, Math.cos(w - 0.25)) * 0.12, 0, 0];
    rot.RightHeel = [Math.max(0, -Math.cos(w - 0.25)) * 0.12, 0, 0];
    rot.LeftToes = [-swingL * 0.22, 0, 0];
    rot.RightToes = [-swingR * 0.22, 0, 0];

    return {
      hipsOffset: [Math.cos(w) * 0.012, -0.035 + gaitBounce(w, 0.2) * 0.020, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.24, RightLowerArm: 0.24, LeftHand: 0.12, RightHand: 0.12 },
      axialTwists: { LeftLowerArmTwist: 0.14, RightLowerArmTwist: -0.14 },
    };
  }

  if (animId === 'work_repair_crouch') {
    const w = phase * tau;
    const wrench = Math.sin(w * 2) * 0.14;
    const wrenchLag = Math.sin(w * 2 - 0.35) * 0.14;
    const hipDrop = -(j.hipY - j.kneeY) * 0.72;

    rot.Hips = [0.22, 0.10, 0];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.40,
      pitchOsc: Math.sin(w) * 0.018,
      yawBase: -0.12,
      yawOsc: wrench * 0.22,
      rollBase: 0,
      rollOsc: wrench * 0.08,
      neckPitch: 0.06,
      headPitch: 0.14,
      headYaw: -0.04,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.36,
    });

    rot.LeftShoulder = [0, 0.04, -0.04];
    rot.RightShoulder = [wrench * 0.12, 0.08 + wrench * 0.14, 0.04];
    rot.LeftUpperArm = [-0.72, -0.16, -(armDown - 0.04)];
    rot.RightUpperArm = [-0.94 + wrench * 0.8, 0.22, armDown - 0.06];
    rot.LeftLowerArm = [-0.96, -0.22, 0];
    rot.RightLowerArm = [-0.88 - wrench * 1.1, 0.24, 0];
    rot.RightHand = [wrenchLag * 0.65, 0.08, 0];

    rot.LeftUpperLeg = [-1.14, 0.05, 0.08];
    rot.RightUpperLeg = [-0.94, -0.05, -0.08];
    rot.LeftLowerLeg = [1.56, 0, 0];
    rot.RightLowerLeg = [1.44, 0, 0];
    rot.LeftFoot = [-0.48, 0, 0];
    rot.RightFoot = [-0.54, 0, 0];
    rot.RightHeel = [0.16, 0, 0];
    rot.RightToes = [-0.22, 0, 0];

    return {
      hipsOffset: [0, hipDrop + Math.sin(w) * 0.004, -0.04],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.84, RightLowerArm: 0.86 + wrench * 0.5, LeftHand: 0.30, RightHand: 0.32 },
      axialTwists: { LeftLowerArmTwist: 0.30, RightLowerArmTwist: -0.32 - wrench * 0.24 },
    };
  }

  if (animId === 'point_command') {
    const point = smootherstep(0.08, 0.34, phase) * (1 - smootherstep(0.72, 1.0, phase));
    const snap = Math.sin(clamp01((phase - 0.24) / 0.28) * Math.PI) * 0.06 * point;

    rot.Hips = [0.04, 0.14 * point, 0];
    rot.Spine = [0.02 * point, -0.04 * point, 0];
    rot.Spine1 = [0.02 * point, -0.05 * point, 0];
    rot.Chest = [0.02 * point, -0.05 * point, 0];
    rot.UpperChest = [0.02 * point, -0.04 * point, 0];
    rot.Neck = [-0.01 * point, -0.04 * point, 0];
    rot.NeckUpper = [-0.01 * point, -0.04 * point, 0];
    rot.Head = [-0.02 * point, -0.10 * point, 0];

    rot.LeftShoulder = [0, 0.14 * point, -0.04 - snap];
    rot.RightShoulder = [0, 0, 0.04];
    rot.LeftUpperArm = [-1.42 * point - 0.08 - snap * 0.6, -0.08 * point, -(armDown - 0.10 * point)];
    rot.RightUpperArm = [-0.04 + 0.04 * point, -0.02, armDown];
    rot.LeftLowerArm = [-0.14 - 0.16 * (1 - point), -0.06, 0];
    rot.RightLowerArm = [-0.18, 0.04, 0];
    rot.LeftHand = [0.04 * point + snap * 0.8, 0, 0];

    rot.LeftUpperLeg = [-0.16 * point, 0.04, 0.06];
    rot.RightUpperLeg = [0.12 * point, -0.04, -0.06];
    rot.LeftLowerLeg = [0.22 * point + 0.04, 0, 0];
    rot.RightLowerLeg = [0.14 * point + 0.04, 0, 0];
    rot.LeftFoot = [-0.08 * point, 0, 0];
    rot.RightFoot = [-0.14 * point, 0, 0];
    rot.RightHeel = [0.12 * point, 0, 0];
    rot.RightToes = [-0.16 * point, 0, 0];

    return {
      hipsOffset: [0, -0.022 * point, 0.03 * point],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.72, RightLowerArm: 0.34, LeftHand: 0.28, RightHand: 0.14 },
      axialTwists: { LeftLowerArmTwist: 0.28, RightLowerArmTwist: -0.12 },
    };
  }

  if (animId === 'salute_military') {
    const salute = smootherstep(0.08, 0.34, phase) * (1 - smootherstep(0.74, 1.0, phase));
    const snapFeet = smootherstep(0.0, 0.22, phase) * (1 - smootherstep(0.80, 1.0, phase));
    const hipsOffset: [number, number, number] = [0, -0.002, 0];

    rot.Hips = [-0.01, 0, 0];
    rot.Spine = [-0.03 * snapFeet, 0, 0];
    rot.Chest = [-0.05 * snapFeet, 0, 0];
    rot.UpperChest = [-0.02 * snapFeet, 0, 0];
    rot.Head = [-0.02 * snapFeet, 0, 0];

    rot.LeftShoulder = [0, 0, -0.04];
    rot.RightShoulder = [0.02 * salute, 0.02 * salute, 0.06 * salute];
    rot.LeftUpperArm = [0.02, 0.02, -(armDown - 0.02 * snapFeet)];
    rot.RightUpperArm = [-0.04, 0, armDown];
    rot.LeftLowerArm = [-0.12, 0, -0.01];
    rot.RightLowerArm = [-0.14, 0, 0];
    rot.RightHand = [-0.02 * salute, 0.06 * salute, -0.02 * salute];

    rot.LeftUpperLeg = [-0.01, 0.02, 0.035 - 0.018 * snapFeet];
    rot.RightUpperLeg = [-0.01, -0.02, -(0.035 - 0.018 * snapFeet)];
    rot.LeftLowerLeg = [0.02, 0, 0];
    rot.RightLowerLeg = [0.02, 0, 0];
    rot.LeftHeel = [0.06 * snapFeet, 0, 0];
    rot.RightHeel = [0.06 * snapFeet, 0, 0];

    const spine = computePoseSpineTransforms(gender, hipsOffset, rot);
    const headQ = new THREE.Quaternion().setFromRotationMatrix(spine.headMatrix);
    const wristOffsetHeadLocal = isF
      ? new THREE.Vector3(-0.222, 0.028, 0.140)
      : new THREE.Vector3(-0.244, 0.036, 0.150);
    const targetWristWorld = wristOffsetHeadLocal.applyMatrix4(spine.headMatrix);
    const poleDirWorld = new THREE.Vector3(-0.94, -0.22, 0.12).normalize().applyQuaternion(headQ);

    const rightIK = solveArmIKQuaternionsForPose(
      gender,
      -1,
      spine.upperChestMatrix,
      rot.RightShoulder,
      targetWristWorld,
      poleDirWorld,
      0.30,
      -0.25,
      152,
    );

    const qRestU = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.04, 0, armDown, 'YXZ'));
    if (qRestU.dot(rightIK.qUpper) < 0) {
      rightIK.qUpper.set(-rightIK.qUpper.x, -rightIK.qUpper.y, -rightIK.qUpper.z, -rightIK.qUpper.w);
    }
    const qCurU = new THREE.Quaternion().slerpQuaternions(qRestU, rightIK.qUpper, salute).normalize();

    const qRestL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0, 0, 'YXZ'));
    if (qRestL.dot(rightIK.qLower) < 0) {
      rightIK.qLower.set(-rightIK.qLower.x, -rightIK.qLower.y, -rightIK.qLower.z, -rightIK.qLower.w);
    }
    const qCurL = new THREE.Quaternion().slerpQuaternions(qRestL, rightIK.qLower, salute).normalize();

    return {
      hipsOffset,
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.34, LeftHand: 0.14, RightHand: 0.12 * (1 - salute) },
      axialTwists: { RightLowerArmTwist: -0.28 * salute },
      quaternionOverrides: {
        RightUpperArm: [qCurU.x, qCurU.y, qCurU.z, qCurU.w],
        RightLowerArm: [qCurL.x, qCurL.y, qCurL.z, qCurL.w],
      },
    };
  }

  if (animId === 'beg_mercy') {
    const w = phase * tau;
    const tremble = Math.sin(w * 2) * 0.035;
    const sway = Math.sin(w);
    const hipDrop = -(j.hipY - j.kneeY) * 0.92;

    rot.Hips = [0.08, 0, 0];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.22,
      pitchOsc: tremble,
      yawBase: 0,
      yawOsc: sway * 0.04,
      rollBase: 0,
      rollOsc: sway * 0.06,
      neckPitch: -0.14,
      headPitch: -0.24 + tremble,
      headYaw: sway * 0.08,
      headRoll: 0,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [0, 0.08, -0.04 - tremble * 0.4];
    rot.RightShoulder = [0, -0.08, 0.04 + tremble * 0.4];
    rot.LeftUpperArm = [-0.42 + sway * 0.04, -0.800, -0.289];
    rot.RightUpperArm = [-0.42 + sway * 0.04, 0.800, 0.289];
    rot.LeftLowerArm = [-0.960 - tremble, -1.553, 0.980];
    rot.RightLowerArm = [-0.960 - tremble, 1.553, -0.980];
    rot.LeftHand = [0.06, -0.24, 0];
    rot.RightHand = [0.06, 0.24, 0];

    rot.LeftUpperLeg = [0.12, 0.05, 0.08];
    rot.RightUpperLeg = [0.12, -0.05, -0.08];
    rot.LeftLowerLeg = [1.62, 0, 0];
    rot.RightLowerLeg = [1.62, 0, 0];
    rot.LeftFoot = [0.40, 0, 0];
    rot.RightFoot = [0.40, 0, 0];
    rot.LeftToes = [-0.30, 0, 0];
    rot.RightToes = [-0.30, 0, 0];

    return {
      hipsOffset: [0, hipDrop + Math.sin(w) * 0.005, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.92, RightLowerArm: 0.92, LeftHand: 0.40, RightHand: 0.40 },
      axialTwists: { LeftLowerArmTwist: 0.34, RightLowerArmTwist: -0.34 },
    };
  }

  if (animId === 'stumble_dizzy') {
    const w = phase * tau;
    const swayX = Math.sin(w);
    const lurchZ = Math.cos(w);
    const stepL = Math.max(0, Math.sin(w + 0.4));
    const stepR = Math.max(0, -Math.sin(w + 0.4));

    rot.Hips = [0.12 + lurchZ * 0.06, swayX * 0.20, swayX * 0.14];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.18,
      pitchOsc: lurchZ * 0.05,
      yawBase: 0,
      yawOsc: -swayX * 0.36,
      rollBase: 0,
      rollOsc: -swayX * 0.26,
      neckPitch: 0.08,
      headPitch: 0.16,
      headYaw: Math.sin(w + 0.8) * 0.26,
      headRoll: -swayX * 0.18,
      phaseW: w,
      lagRad: 0.44,
    });

    rot.LeftShoulder = [0, 0, -0.06 - Math.max(0, -swayX) * 0.08];
    rot.RightShoulder = [0, 0, 0.06 + Math.max(0, swayX) * 0.08];
    rot.LeftUpperArm = [-0.14 + swayX * 0.28, -0.06, -(armDown + 0.14 + Math.max(0, -swayX) * 0.22)];
    rot.RightUpperArm = [-0.14 - swayX * 0.28, 0.06, armDown + 0.14 + Math.max(0, swayX) * 0.22];
    rot.LeftLowerArm = [-0.42 - Math.cos(w) * 0.14, -0.10, 0];
    rot.RightLowerArm = [-0.46 + Math.cos(w) * 0.14, 0.10, 0];
    rot.LeftHand = [Math.sin(w - 0.5) * 0.14, -0.06, 0];
    rot.RightHand = [-Math.sin(w - 0.5) * 0.14, 0.06, 0];

    rot.LeftUpperLeg = [-Math.sin(w) * 0.32 - 0.10, 0.06, 0.10 + Math.max(0, swayX) * 0.10];
    rot.RightUpperLeg = [Math.sin(w) * 0.32 - 0.10, -0.06, -0.10 - Math.max(0, -swayX) * 0.10];
    rot.LeftLowerLeg = [0.18 + stepL * 0.62, 0, 0];
    rot.RightLowerLeg = [0.18 + stepR * 0.62, 0, 0];
    rot.LeftFoot = [-0.10 + stepL * 0.10, 0, 0];
    rot.RightFoot = [-0.10 + stepR * 0.10, 0, 0];
    rot.LeftHeel = [stepL * 0.14, 0, 0];
    rot.RightHeel = [stepR * 0.14, 0, 0];

    return {
      hipsOffset: [swayX * 0.10, -0.048 - Math.abs(lurchZ) * 0.036, lurchZ * 0.04],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.50, RightLowerArm: 0.50, LeftHand: 0.18, RightHand: 0.18 },
      axialTwists: { LeftLowerArmTwist: 0.20, RightLowerArmTwist: -0.20 },
    };
  }

  if (animId === 'dance_club') {
    const w = phase * tau;
    const beat = Math.sin(w * 2);
    const beatLag = Math.sin(w * 2 - 0.38);
    const bounce = -0.02 - Math.abs(beat) * 0.06;
    const groove = asymWave(w, 0.20);
    const grooveLag = asymWave(w - 0.36, 0.20);
    const stepAlt = Math.sin(w);

    rot.Hips = [0.06, groove * 0.22, groove * 0.12];
    setSegmentedSpineWave(rot, {
      pitchBase: 0.08,
      pitchOsc: beat * 0.085,
      yawBase: 0,
      yawOsc: -groove * 0.32,
      rollBase: 0,
      rollOsc: -groove * 0.16,
      neckPitch: 0.04,
      headPitch: 0.08 + Math.max(0, beatLag) * 0.14,
      headYaw: grooveLag * 0.22,
      headRoll: grooveLag * 0.10,
      phaseW: w,
      lagRad: 0.38,
    });

    rot.LeftShoulder = [beat * 0.04, groove * 0.08, -0.08 + beat * 0.06];
    rot.RightShoulder = [-beat * 0.04, -groove * 0.08, 0.08 - beat * 0.06];
    rot.LeftUpperArm = [-0.62 + groove * 0.42, -0.16, -(armDown + 0.16)];
    rot.RightUpperArm = [-0.62 - groove * 0.42, 0.16, armDown + 0.16];
    rot.LeftLowerArm = [-0.88 - beatLag * 0.32, -0.22, 0];
    rot.RightLowerArm = [-0.88 + beatLag * 0.32, 0.22, 0];
    rot.LeftHand = [0.12 - beatLag * 0.18, -0.12 + grooveLag * 0.12, 0];
    rot.RightHand = [0.12 + beatLag * 0.18, 0.12 - grooveLag * 0.12, 0];

    const weightL = Math.max(0, stepAlt);
    const weightR = Math.max(0, -stepAlt);
    rot.LeftUpperLeg = [-0.18 - weightL * 0.14, 0.06, 0.08];
    rot.RightUpperLeg = [-0.18 - weightR * 0.14, -0.06, -0.08];
    rot.LeftLowerLeg = [0.32 + weightL * 0.28, 0, 0];
    rot.RightLowerLeg = [0.32 + weightR * 0.28, 0, 0];
    rot.LeftFoot = [-0.12 - weightL * 0.14, 0, 0];
    rot.RightFoot = [-0.12 - weightR * 0.14, 0, 0];
    rot.LeftHeel = [weightR * 0.14, 0, 0];
    rot.RightHeel = [weightL * 0.14, 0, 0];
    rot.LeftToes = [-weightL * 0.22, 0, 0];
    rot.RightToes = [-weightR * 0.22, 0, 0];

    return {
      hipsOffset: [groove * 0.06, bounce, 0],
      rotations: rot,
      axialRolls: { LeftLowerArm: 0.78, RightLowerArm: 0.78, LeftHand: 0.28, RightHand: 0.28 },
      axialTwists: {
        LeftUpperArmTwist: groove * 0.22,
        RightUpperArmTwist: -groove * 0.22,
        LeftLowerArmTwist: 0.32 + beatLag * 0.14,
        RightLowerArmTwist: -0.32 - beatLag * 0.14,
      },
    };
  }

  // 'interact': reaching forward with right hand toward panel / door / item
  const reach = smoothstep(0.05, 0.5, phase) * (1 - smoothstep(0.55, 0.96, phase));
  const follow = smoothstep(0.18, 0.56, phase) * (1 - smootherstep(0.62, 0.98, phase));
  const armInteract = isF ? 0.50 : 0.48;

  rot.Hips = [0.08 * reach + 0.03, -0.08 * reach, 0];
  rot.Spine = [0.05 * reach + 0.01, 0.03 * reach, 0];
  rot.Spine1 = [0.04 * follow + 0.01, 0.03 * follow, 0];
  rot.Chest = [0.04 * reach + 0.01, 0.04 * reach, 0];
  rot.UpperChest = [0.03 * follow + 0.01, 0.02 * follow, 0];
  rot.Neck = [-0.02 * reach, -0.02 * reach, 0];
  rot.NeckUpper = [-0.02 * follow, -0.02 * follow, 0];
  rot.Head = [0.02 * reach, -0.04 * reach, 0];

  rot.LeftShoulder = [0, 0, -0.04];
  rot.RightShoulder = [0.04 * follow, -0.10 * reach, 0.04];
  rot.LeftUpperArm = [-0.04 + 0.04 * reach, 0.02, -armInteract];
  rot.RightUpperArm = [-0.36 - 0.96 * reach, 0.08 * reach, armInteract - 0.14 * reach];
  rot.LeftLowerArm = [-0.20, -0.04, 0];
  rot.RightLowerArm = [-0.72 + 0.46 * reach, 0.22 * (1 - 0.4 * reach), 0];
  rot.LeftHand = [0, 0, 0];
  rot.RightHand = [0.14 * follow, 0.06, 0];

  rot.LeftUpperLeg = [-0.14 * reach - 0.02, 0.03, 0.04];
  rot.RightUpperLeg = [0.10 * reach - 0.02, -0.03, -0.04];
  rot.LeftLowerLeg = [0.22 * reach + 0.04, 0, 0];
  rot.RightLowerLeg = [0.14 * reach + 0.04, 0, 0];
  rot.LeftFoot = [-0.08 * reach - 0.02, 0, 0];
  rot.RightFoot = [-0.14 * reach - 0.02, 0, 0];
  rot.RightHeel = [0.14 * reach, 0, 0];
  rot.RightToes = [-0.18 * reach, 0, 0];

  return {
    hipsOffset: [0, -0.025 * reach - 0.005, 0.04 * reach],
    rotations: rot,
    axialRolls: {
      LeftLowerArm: 0.56,
      RightLowerArm: 0.78 + 0.18 * reach,
      LeftHand: 0.22,
      RightHand: 0.34,
    },
    axialTwists: {
      LeftLowerArmTwist: 0.18,
      RightLowerArmTwist: -0.28 - 0.14 * reach,
    },
  };
}

// ===========================================================================
// 76-BONE BIOMECHANICAL ARTICULATION LAYER (TWISTS, HEEL ROLL, PECS, FINGERS)
// ===========================================================================

type FingerTriple = [number, number, number];
interface HandCurlProfile {
  index: FingerTriple;
  middle: FingerTriple;
  ring: FingerTriple;
  pinky: FingerTriple;
  thumb: FingerTriple;
  splay: number;
}

const HAND_KINEMATICS_CACHE = new Map<string, HandSkeletonKinematics>();
function getCachedHandKinematics(gender: Gender, side: 1 | -1): HandSkeletonKinematics {
  const key = `${gender}_${side}`;
  let cached = HAND_KINEMATICS_CACHE.get(key);
  if (!cached) {
    cached = computeHandSkeletonKinematics(gender, side);
    HAND_KINEMATICS_CACHE.set(key, cached);
  }
  return cached;
}

interface LimbLongitudinalAxes {
  upperArmL: THREE.Vector3;
  upperArmR: THREE.Vector3;
  lowerArmL: THREE.Vector3;
  lowerArmR: THREE.Vector3;
  upperLegL: THREE.Vector3;
  upperLegR: THREE.Vector3;
  lowerLegL: THREE.Vector3;
  lowerLegR: THREE.Vector3;
}

const LIMB_AXES_CACHE: Partial<Record<Gender, LimbLongitudinalAxes>> = {};
function getLimbLongitudinalAxes(gender: Gender): LimbLongitudinalAxes {
  let cached = LIMB_AXES_CACHE[gender];
  if (!cached) {
    const j = getJointPositions(gender);
    const mk = (side: 1 | -1) => ({
      ua: new THREE.Vector3(
        side * (j.elbowX - j.shoulderX),
        j.elbowY - j.shoulderY,
        j.elbowZ - j.shoulderZ,
      ).normalize(),
      la: new THREE.Vector3(
        side * (j.wristX - j.elbowX),
        j.wristY - j.elbowY,
        j.wristZ - j.elbowZ,
      ).normalize(),
      ul: new THREE.Vector3(
        side * (j.kneeX - j.hipX),
        j.kneeY - (j.hipY - 0.02),
        j.kneeZ,
      ).normalize(),
      ll: new THREE.Vector3(
        side * (j.ankleX - j.kneeX),
        j.ankleY - j.kneeY,
        j.ankleZ - j.kneeZ,
      ).normalize(),
    });
    const L = mk(1);
    const R = mk(-1);
    cached = {
      upperArmL: L.ua,
      upperArmR: R.ua,
      lowerArmL: L.la,
      lowerArmR: R.la,
      upperLegL: L.ul,
      upperLegR: R.ul,
      lowerLegL: L.ll,
      lowerLegR: R.ll,
    };
    LIMB_AXES_CACHE[gender] = cached;
  }
  return cached;
}

function resolveHandCurlProfile(
  animId: AnimationPresetId,
  timeSec: number,
  propId: HandPropId,
  side: 1 | -1,
): HandCurlProfile {
  const spec = ANIMATION_PRESET_MAP[animId] ?? ANIMATION_PRESETS[0];
  const phase =
    spec.duration <= 0
      ? 0
      : spec.loop
        ? (((timeSec % spec.duration) + spec.duration) % spec.duration) / spec.duration
        : clamp01(timeSec / spec.duration);
  const w = phase * Math.PI * 2;
  const breath = organicBreath(w) * 0.04;
  const sideShift = side > 0 ? 0 : Math.PI;
  const swingWave = Math.sin(w - 0.35 + sideShift);

  // Natural relaxed resting hand cascade (baseline with gentle breathing ripple)
  let profile: HandCurlProfile = {
    index: [0.22 + breath * 0.65, 0.26 + breath * 0.55, 0.16 + breath * 0.3],
    middle: [0.30 + breath * 0.75, 0.34 + breath * 0.60, 0.22 + breath * 0.35],
    ring: [0.40 + breath * 0.85, 0.44 + breath * 0.65, 0.28 + breath * 0.4],
    pinky: [0.50 + breath * 0.90, 0.54 + breath * 0.70, 0.34 + breath * 0.4],
    thumb: [0.22 + breath * 0.3, 0.16, 0.10],
    splay: 0.02,
  };

  if (side === -1) {
    // Right hand prop & action grips
    if (propId === 'pistol' || propId === 'tactical') {
      const firing =
        animId === 'shoot_pistol'
          ? smoothstep(0.0, 0.16, phase) * (1 - smootherstep(0.20, 0.55, phase)) * 0.42
          : 0;
      const onTrigger = animId === 'aim' || animId === 'shoot_pistol' || animId === 'run_and_shoot' || animId === 'cover_peek' || animId === 'cover_low_peek';
      profile = {
        index: onTrigger ? [0.48 + firing, 0.64 + firing * 0.8, 0.42 + firing * 0.5] : [0.24, 0.34, 0.22],
        middle: [1.18, 1.32, 0.92],
        ring: [1.26, 1.38, 0.98],
        pinky: [1.30, 1.40, 1.00],
        thumb: [0.52, 0.42, 0.34],
        splay: 0,
      };
      return profile;
    }
    if (propId === 'rifle' || propId === 'shotgun') {
      const firing =
        animId === 'shoot_rifle'
          ? smoothstep(0.0, 0.16, phase) * (1 - smootherstep(0.20, 0.55, phase)) * 0.38
          : 0;
      profile = {
        index: [0.54 + firing, 0.72 + firing * 0.7, 0.48],
        middle: [1.22, 1.34, 0.94],
        ring: [1.28, 1.38, 0.98],
        pinky: [1.32, 1.40, 1.00],
        thumb: [0.56, 0.46, 0.36],
        splay: 0,
      };
      return profile;
    }
    if (propId === 'cigarette') {
      // V-pinch cigarette between index & middle while ring/pinky fold cleanly
      profile = {
        index: [0.24, 0.28, 0.18],
        middle: [0.28, 0.32, 0.20],
        ring: [1.08, 1.18, 0.86],
        pinky: [1.18, 1.24, 0.92],
        thumb: [0.44, 0.34, 0.24],
        splay: 0.04,
      };
      return profile;
    }
    if (propId === 'phone') {
      const thumbTap = animId === 'phone_text_walk' ? Math.sin(w * 4) * 0.18 : 0;
      profile = {
        index: [0.76, 0.94, 0.62],
        middle: [0.80, 0.98, 0.66],
        ring: [0.84, 1.02, 0.68],
        pinky: [0.88, 1.06, 0.72],
        thumb: [0.34 + thumbTap, 0.28 + thumbTap * 0.5, 0.20],
        splay: 0.01,
      };
      return profile;
    }
    if (propId === 'bottle') {
      profile = {
        index: [0.78, 0.92, 0.60],
        middle: [0.82, 0.96, 0.64],
        ring: [0.86, 0.98, 0.66],
        pinky: [0.90, 1.02, 0.70],
        thumb: [0.48, 0.38, 0.26],
        splay: 0.01,
      };
      return profile;
    }
    if (propId === 'knife' || propId === 'flashlight' || propId === 'briefcase' || propId === 'binoculars') {
      profile = {
        index: [1.16, 1.28, 0.90],
        middle: [1.22, 1.32, 0.94],
        ring: [1.26, 1.36, 0.98],
        pinky: [1.30, 1.38, 1.00],
        thumb: [0.64, 0.52, 0.40],
        splay: 0,
      };
      return profile;
    }
    if (animId === 'salute_military') {
      const salute = smootherstep(0.08, 0.34, phase) * (1 - smootherstep(0.74, 1.0, phase));
      return {
        index: [THREE.MathUtils.lerp(0.22, 0.04, salute), THREE.MathUtils.lerp(0.26, 0.05, salute), THREE.MathUtils.lerp(0.16, 0.03, salute)],
        middle: [THREE.MathUtils.lerp(0.30, 0.05, salute), THREE.MathUtils.lerp(0.34, 0.06, salute), THREE.MathUtils.lerp(0.22, 0.04, salute)],
        ring: [THREE.MathUtils.lerp(0.40, 0.06, salute), THREE.MathUtils.lerp(0.44, 0.07, salute), THREE.MathUtils.lerp(0.28, 0.04, salute)],
        pinky: [THREE.MathUtils.lerp(0.50, 0.08, salute), THREE.MathUtils.lerp(0.54, 0.08, salute), THREE.MathUtils.lerp(0.34, 0.05, salute)],
        thumb: [0.22, 0.14, 0.08],
        splay: 0,
      };
    }
    if (animId === 'interact') {
      const reach = smoothstep(0.05, 0.5, phase) * (1 - smoothstep(0.55, 0.96, phase));
      const pinch = smoothstep(0.35, 0.58, phase) * (1 - smootherstep(0.72, 0.95, phase));
      return {
        index: [0.22 - 0.10 * reach + 0.38 * pinch, 0.26 - 0.12 * reach + 0.44 * pinch, 0.16 + 0.28 * pinch],
        middle: [0.30 - 0.14 * reach + 0.42 * pinch, 0.34 - 0.14 * reach + 0.48 * pinch, 0.22 + 0.30 * pinch],
        ring: [0.40 - 0.16 * reach + 0.46 * pinch, 0.44 - 0.16 * reach + 0.50 * pinch, 0.28 + 0.32 * pinch],
        pinky: [0.50 - 0.18 * reach + 0.48 * pinch, 0.54 - 0.18 * reach + 0.52 * pinch, 0.34 + 0.34 * pinch],
        thumb: [0.20 + 0.26 * pinch, 0.16 + 0.22 * pinch, 0.12 + 0.14 * pinch],
        splay: 0.06 * reach * (1 - pinch),
      };
    }
    if (animId === 'smoke' || animId === 'drink' || animId === 'eat') {
      return {
        index: [0.48, 0.58, 0.36],
        middle: [0.54, 0.64, 0.40],
        ring: [0.92, 1.02, 0.72],
        pinky: [1.02, 1.12, 0.80],
        thumb: [0.46, 0.36, 0.26],
        splay: 0.01,
      };
    }
  } else {
    // Left hand weapon & tactical support grips
    const isAimLike =
      animId === 'aim' ||
      animId === 'run_and_shoot' ||
      animId === 'shoot_rifle' ||
      animId === 'shoot_pistol' ||
      animId === 'cover_peek' ||
      animId === 'cover_low_peek' ||
      animId === 'use_binoculars' ||
      animId === 'look_around_alert' ||
      animId === 'crouch' ||
      animId === 'crouch_walk';

    if (propId === 'rifle' || propId === 'shotgun') {
      return {
        index: [0.82, 0.94, 0.64],
        middle: [0.88, 1.00, 0.70],
        ring: [0.94, 1.06, 0.74],
        pinky: [0.98, 1.10, 0.78],
        thumb: [0.46, 0.32, 0.22],
        splay: 0,
      };
    }
    if ((propId === 'pistol' || propId === 'tactical') && isAimLike) {
      return {
        index: [0.92, 1.02, 0.74],
        middle: [0.98, 1.08, 0.78],
        ring: [1.04, 1.14, 0.84],
        pinky: [1.08, 1.18, 0.86],
        thumb: [0.48, 0.36, 0.28],
        splay: 0,
      };
    }
    if (animId === 'point_command') {
      const point = smootherstep(0.06, 0.28, phase) * (1 - smootherstep(0.72, 1.0, phase));
      return {
        index: [THREE.MathUtils.lerp(0.24, 0.03, point), THREE.MathUtils.lerp(0.28, 0.04, point), 0.03],
        middle: [THREE.MathUtils.lerp(0.32, 1.24, point), THREE.MathUtils.lerp(0.36, 1.34, point), 0.92 * point + 0.20 * (1 - point)],
        ring: [THREE.MathUtils.lerp(0.42, 1.30, point), THREE.MathUtils.lerp(0.46, 1.38, point), 0.96 * point + 0.26 * (1 - point)],
        pinky: [THREE.MathUtils.lerp(0.52, 1.34, point), THREE.MathUtils.lerp(0.56, 1.40, point), 1.00 * point + 0.32 * (1 - point)],
        thumb: [0.58 * point + 0.22 * (1 - point), 0.44 * point + 0.16 * (1 - point), 0.32],
        splay: 0,
      };
    }
  }

  // Bilateral dynamic non-prop finger choreography across all motion categories
  if (
    animId === 'punch' ||
    animId === 'grab_enemy' ||
    animId === 'block_guard' ||
    animId === 'carry_crate' ||
    animId === 'takedown_stealth'
  ) {
    const clench =
      animId === 'punch'
        ? 0.72 +
          0.28 * smootherstep(0.06, 0.22, phase) -
          0.18 * smootherstep(0.80, 1.0, phase)
        : 0.78 + 0.22 * Math.sin(phase * Math.PI);
    return {
      index: [1.04 + clench * 0.32, 1.12 + clench * 0.32, 0.78 + clench * 0.24],
      middle: [1.08 + clench * 0.32, 1.16 + clench * 0.32, 0.82 + clench * 0.24],
      ring: [1.10 + clench * 0.32, 1.16 + clench * 0.32, 0.84 + clench * 0.24],
      pinky: [1.12 + clench * 0.32, 1.18 + clench * 0.32, 0.86 + clench * 0.24],
      thumb: [0.58 + clench * 0.22, 0.48 + clench * 0.20, 0.38 + clench * 0.14],
      splay: (1 - clench) * 0.02,
    };
  }

  if (animId === 'parkour_wall_climb' || animId === 'climb_ladder') {
    const grab = clamp01(0.5 + 0.5 * Math.sin(w + sideShift));
    return {
      index: [0.35 + grab * 0.98, 0.40 + grab * 1.02, 0.25 + grab * 0.78],
      middle: [0.40 + grab * 0.98, 0.44 + grab * 1.02, 0.28 + grab * 0.78],
      ring: [0.46 + grab * 0.95, 0.50 + grab * 0.98, 0.32 + grab * 0.76],
      pinky: [0.52 + grab * 0.90, 0.56 + grab * 0.94, 0.36 + grab * 0.74],
      thumb: [0.24 + grab * 0.52, 0.18 + grab * 0.46, 0.14 + grab * 0.36],
      splay: (1 - grab) * 0.06,
    };
  }

  if (animId === 'throw_item') {
    const grip = 1 - smootherstep(0.45, 0.68, phase);
    const releaseSplay = smootherstep(0.42, 0.65, phase) * (1 - smootherstep(0.75, 1.0, phase));
    const amt = side === -1 ? grip : 0.45;
    return {
      index: [0.24 + amt * 0.85, 0.28 + amt * 0.95, 0.18 + amt * 0.68],
      middle: [0.30 + amt * 0.88, 0.34 + amt * 0.98, 0.22 + amt * 0.70],
      ring: [0.38 + amt * 0.86, 0.42 + amt * 0.94, 0.26 + amt * 0.68],
      pinky: [0.46 + amt * 0.84, 0.50 + amt * 0.90, 0.30 + amt * 0.66],
      thumb: [0.22 + amt * 0.42, 0.16 + amt * 0.34, 0.10 + amt * 0.24],
      splay: side === -1 ? releaseSplay * 0.10 : 0.03,
    };
  }

  if (animId === 'push_door') {
    const press = smootherstep(0.16, 0.42, phase) * (1 - smootherstep(0.72, 1.0, phase));
    return {
      index: [0.24 - 0.16 * press, 0.28 - 0.18 * press, 0.16 - 0.10 * press],
      middle: [0.30 - 0.20 * press, 0.34 - 0.22 * press, 0.20 - 0.12 * press],
      ring: [0.38 - 0.24 * press, 0.42 - 0.26 * press, 0.24 - 0.14 * press],
      pinky: [0.46 - 0.28 * press, 0.50 - 0.30 * press, 0.28 - 0.16 * press],
      thumb: [0.18 - 0.08 * press, 0.14, 0.08],
      splay: 0.02 + 0.08 * press,
    };
  }

  if (animId === 'sit_typing') {
    const typeTap = Math.max(0, side === -1 ? Math.sin(w * 6) : Math.cos(w * 6)) * 0.26;
    return {
      index: [0.46 + typeTap, 0.52 + typeTap, 0.34],
      middle: [0.54 + (0.26 - typeTap), 0.58, 0.38],
      ring: [0.58 + typeTap * 0.4, 0.62, 0.42],
      pinky: [0.64, 0.66, 0.46],
      thumb: [0.26, 0.18, 0.12],
      splay: 0.04,
    };
  }

  if (
    animId === 'walk' ||
    animId === 'run' ||
    animId === 'sprint_panic' ||
    animId === 'crouch_walk' ||
    animId === 'phone_text_walk' ||
    animId === 'wounded_walk' ||
    animId === 'cuffed_walk'
  ) {
    const tight = animId === 'run' || animId === 'sprint_panic' ? 0.56 : animId === 'cuffed_walk' ? 0.44 : 0.14;
    const dyn = swingWave * (animId === 'run' || animId === 'sprint_panic' ? 0.18 : 0.10);
    return {
      index: [0.24 + tight + dyn * 0.8, 0.28 + tight * 1.1 + dyn * 0.9, 0.18 + tight * 0.7],
      middle: [0.32 + tight + dyn * 0.9, 0.36 + tight * 1.1 + dyn, 0.24 + tight * 0.75],
      ring: [0.42 + tight + dyn, 0.46 + tight * 1.1 + dyn, 0.30 + tight * 0.8],
      pinky: [0.52 + tight + dyn, 0.56 + tight * 1.1 + dyn, 0.36 + tight * 0.85],
      thumb: [0.24 + tight * 0.55, 0.18 + tight * 0.45, 0.12 + tight * 0.30],
      splay: animId === 'sprint_panic' ? 0.06 : 0.015,
    };
  }

  if (animId === 'swim_forward' || animId === 'tread_water_swim') {
    const pull = clamp01(0.5 + 0.5 * Math.sin(w + sideShift));
    return {
      index: [0.10 + pull * 0.18, 0.12 + pull * 0.20, 0.08 + pull * 0.12],
      middle: [0.12 + pull * 0.20, 0.14 + pull * 0.22, 0.09 + pull * 0.14],
      ring: [0.14 + pull * 0.22, 0.16 + pull * 0.24, 0.10 + pull * 0.15],
      pinky: [0.16 + pull * 0.24, 0.18 + pull * 0.26, 0.12 + pull * 0.16],
      thumb: [0.14 + pull * 0.12, 0.10, 0.08],
      splay: 0.015 + (1 - pull) * 0.045,
    };
  }

  if (
    animId === 'jump' ||
    animId === 'parkour_vault' ||
    animId === 'parkour_rooftop_leap' ||
    animId === 'parkour_landing_roll' ||
    animId === 'parkour_wall_run' ||
    animId === 'bridge_leap_dive' ||
    animId === 'falling_flail'
  ) {
    const air = animId === 'falling_flail' ? 0.5 + 0.5 * Math.sin(w * 2 + sideShift) : Math.sin(phase * Math.PI);
    const tuck = animId === 'parkour_landing_roll' ? smootherstep(0.2, 0.5, phase) * (1 - smootherstep(0.6, 0.9, phase)) : 0;
    return {
      index: [0.14 + tuck * 0.85 + air * 0.08, 0.18 + tuck * 0.92, 0.12 + tuck * 0.62],
      middle: [0.20 + tuck * 0.90 + air * 0.10, 0.24 + tuck * 0.96, 0.15 + tuck * 0.66],
      ring: [0.26 + tuck * 0.92 + air * 0.12, 0.30 + tuck * 0.98, 0.20 + tuck * 0.68],
      pinky: [0.34 + tuck * 0.90 + air * 0.14, 0.38 + tuck * 0.96, 0.24 + tuck * 0.70],
      thumb: [0.18 + tuck * 0.45, 0.14 + tuck * 0.35, 0.10],
      splay: (1 - tuck) * (0.04 + air * 0.06),
    };
  }

  if (
    animId === 'talk' ||
    animId === 'psycho_taunt' ||
    animId === 'hands_up' ||
    animId === 'dance_club' ||
    animId === 'lean_wall_chill'
  ) {
    const f0 = 0.5 + 0.5 * Math.sin(w * 2 + sideShift * 0.35);
    const f1 = 0.5 + 0.5 * Math.sin(w * 2 - 0.28 + sideShift * 0.35);
    const f2 = 0.5 + 0.5 * Math.sin(w * 2 - 0.56 + sideShift * 0.35);
    const f3 = 0.5 + 0.5 * Math.sin(w * 2 - 0.84 + sideShift * 0.35);
    return {
      index: [0.14 + f0 * 0.24, 0.16 + f0 * 0.26, 0.10 + f0 * 0.16],
      middle: [0.18 + f1 * 0.26, 0.22 + f1 * 0.28, 0.14 + f1 * 0.18],
      ring: [0.26 + f2 * 0.28, 0.30 + f2 * 0.30, 0.18 + f2 * 0.20],
      pinky: [0.34 + f3 * 0.30, 0.38 + f3 * 0.32, 0.24 + f3 * 0.22],
      thumb: [0.16 + f0 * 0.08, 0.12, 0.08],
      splay: animId === 'psycho_taunt' || animId === 'hands_up' ? 0.075 : 0.055,
    };
  }

  if (animId === 'pray' || animId === 'beg_mercy') {
    const plead = animId === 'beg_mercy' ? Math.sin(w * 2) * 0.06 : 0;
    return {
      index: [0.06 + plead, 0.08 + plead, 0.05],
      middle: [0.07 + plead, 0.09 + plead, 0.06],
      ring: [0.09 + plead, 0.11 + plead, 0.07],
      pinky: [0.12 + plead, 0.14 + plead, 0.09],
      thumb: [0.14, 0.10, 0.06],
      splay: animId === 'beg_mercy' ? 0.035 : 0.005,
    };
  }

  if (animId === 'crawl_wounded') {
    const claw = clamp01(0.5 + 0.5 * Math.sin(w + sideShift));
    return {
      index: [0.32 + claw * 0.65, 0.38 + claw * 0.72, 0.24 + claw * 0.48],
      middle: [0.38 + claw * 0.68, 0.44 + claw * 0.74, 0.28 + claw * 0.50],
      ring: [0.46 + claw * 0.70, 0.52 + claw * 0.74, 0.34 + claw * 0.50],
      pinky: [0.54 + claw * 0.70, 0.60 + claw * 0.74, 0.38 + claw * 0.50],
      thumb: [0.28 + claw * 0.36, 0.22 + claw * 0.28, 0.14],
      splay: 0.05 * (1 - claw),
    };
  }

  if (animId === 'cower' || animId === 'cough_choke' || animId === 'hit_react' || animId === 'car_crash_impact' || animId === 'explosion_knockback') {
    const recoilPulse =
      animId === 'hit_react' || animId === 'car_crash_impact' || animId === 'explosion_knockback'
        ? Math.sin(phase * Math.PI) * 0.28
        : Math.sin(w * 2) * 0.08;
    const tense = (animId === 'cower' ? 0.52 : 0.28) + recoilPulse;
    return {
      index: [0.34 + tense, 0.40 + tense, 0.26 + tense * 0.6],
      middle: [0.42 + tense, 0.48 + tense, 0.32 + tense * 0.6],
      ring: [0.50 + tense, 0.56 + tense, 0.38 + tense * 0.6],
      pinky: [0.58 + tense, 0.64 + tense, 0.44 + tense * 0.6],
      thumb: [0.30 + tense * 0.4, 0.22 + tense * 0.3, 0.16],
      splay: 0.025 + Math.max(0, recoilPulse) * 0.14,
    };
  }

  if (isDeathAnimation(animId)) {
    return {
      index: [0.36, 0.42, 0.26],
      middle: [0.44, 0.50, 0.32],
      ring: [0.54, 0.60, 0.38],
      pinky: [0.62, 0.68, 0.44],
      thumb: [0.28, 0.20, 0.12],
      splay: 0.03,
    };
  }

  return profile;
}

function writeHandFingerQuaternions(
  gender: Gender,
  side: 1 | -1,
  profile: HandCurlProfile,
  outOverrides: Partial<Record<HumanoidBoneName, [number, number, number, number]>>,
): void {
  const hk = getCachedHandKinematics(gender, side);
  const pfx = side > 0 ? 'Left' : 'Right';
  const q1 = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const q3 = new THREE.Quaternion();
  const qSplay = new THREE.Quaternion();

  const fingerNames = ['Index', 'Middle', 'Ring', 'Pinky'] as const;
  const triples = [profile.index, profile.middle, profile.ring, profile.pinky] as const;
  const splayWeights = [1.0, 0.25, -0.35, -1.0];

  for (let fi = 0; fi < 4; fi++) {
    const fName = fingerNames[fi];
    const [a1, a2, a3] = triples[fi];
    q1.setFromAxisAngle(hk.B_right, a1);
    if (Math.abs(profile.splay) > 1e-4) {
      qSplay.setFromAxisAngle(hk.N_palm, side * profile.splay * splayWeights[fi]);
      q1.premultiply(qSplay).normalize();
    }
    q2.setFromAxisAngle(hk.B_right, a2);
    q3.setFromAxisAngle(hk.B_right, a3);

    outOverrides[`${pfx}${fName}1` as HumanoidBoneName] = [q1.x, q1.y, q1.z, q1.w];
    outOverrides[`${pfx}${fName}2` as HumanoidBoneName] = [q2.x, q2.y, q2.z, q2.w];
    outOverrides[`${pfx}${fName}3` as HumanoidBoneName] = [q3.x, q3.y, q3.z, q3.w];
  }

  const [t1, t2, t3] = profile.thumb;
  q1.setFromAxisAngle(hk.thumb.hingeAxis1, t1);
  q2.setFromAxisAngle(hk.thumb.hingeAxis2, t2);
  q3.setFromAxisAngle(hk.thumb.hingeAxis2, t3);
  outOverrides[`${pfx}Thumb1` as HumanoidBoneName] = [q1.x, q1.y, q1.z, q1.w];
  outOverrides[`${pfx}Thumb2` as HumanoidBoneName] = [q2.x, q2.y, q2.z, q2.w];
  outOverrides[`${pfx}Thumb3` as HumanoidBoneName] = [q3.x, q3.y, q3.z, q3.w];
}

function enhanceEvaluatedPoseTo76Bones(
  gender: Gender,
  animId: AnimationPresetId,
  timeSec: number,
  propId: HandPropId,
  base: EvaluatedBonePose,
): EvaluatedBonePose {
  // Ensure wake_up_bed blends seamlessly into exact idle(0) at t=4.25
  const effectiveAnim: AnimationPresetId =
    animId === 'wake_up_bed' && timeSec >= 4.24 ? 'idle' : animId;
  const effectiveTime = animId === 'wake_up_bed' && timeSec >= 4.24 ? 0 : timeSec;
  const effectiveProp: HandPropId = propId;

  const rot = base.rotations;
  const overrides: Partial<Record<HumanoidBoneName, [number, number, number, number]>> = {
    ...(base.quaternionOverrides ?? {}),
  };

  // 1. Distribute spine & neck curvature across Spine->Spine1->Chest->UpperChest & Neck->NeckUpper->Head
  if (effectiveAnim !== 'wake_up_bed') {
    distributeSpineAndNeckRotations(rot);
  }

  // 2. Period phase w = phase * 2*PI for exact loop continuity
  const spec = ANIMATION_PRESET_MAP[effectiveAnim] ?? ANIMATION_PRESETS[0];
  const phase =
    spec.duration <= 0
      ? 0
      : spec.loop
        ? (((effectiveTime % spec.duration) + spec.duration) % spec.duration) / spec.duration
        : clamp01(effectiveTime / spec.duration);
  const w = phase * Math.PI * 2;
  const breathWave = organicBreath(w);

  // 3. Subtle automatic clavicle fallback if clip did not explicitly drive Left/RightShoulder
  if (effectiveAnim !== 'wake_up_bed' && !isDeathAnimation(effectiveAnim)) {
    const liftL = Math.max(0, -(rot.LeftUpperArm?.[0] ?? 0));
    const liftR = Math.max(0, -(rot.RightUpperArm?.[0] ?? 0));
    if (!rot.LeftShoulder) {
      rot.LeftShoulder = [breathWave * 0.010, liftL * 0.06, -0.04 - breathWave * 0.012 - liftL * 0.04];
    }
    if (!rot.RightShoulder) {
      rot.RightShoulder = [breathWave * 0.010, liftR * 0.06, 0.04 + breathWave * 0.012 + liftR * 0.04];
    }
  }

  // 4. Twist bones along exact anatomical longitudinal axes (merging base.axialTwists + kinematic coupling)
  const axes = getLimbLongitudinalAxes(gender);
  const qTwist = new THREE.Quaternion();
  const addTwist = (boneName: HumanoidBoneName, axis: THREE.Vector3, angleRad: number) => {
    if (overrides[boneName]) return;
    if (Math.abs(angleRad) < 1e-4) return;
    qTwist.setFromAxisAngle(axis, angleRad);
    overrides[boneName] = [qTwist.x, qTwist.y, qTwist.z, qTwist.w];
  };

  const tw = base.axialTwists ?? {};
  const rollL = base.axialRolls?.LeftLowerArm ?? 0;
  const rollR = base.axialRolls?.RightLowerArm ?? 0;
  const handYawL = rot.LeftHand?.[1] ?? 0;
  const handYawR = rot.RightHand?.[1] ?? 0;
  const uYawL = rot.LeftUpperArm?.[1] ?? 0;
  const uYawR = rot.RightUpperArm?.[1] ?? 0;
  const ulYawL = rot.LeftUpperLeg?.[1] ?? 0;
  const ulYawR = rot.RightUpperLeg?.[1] ?? 0;
  const llPitchL = rot.LeftLowerLeg?.[0] ?? 0;
  const llPitchR = rot.RightLowerLeg?.[0] ?? 0;

  addTwist('LeftLowerArmTwist', axes.lowerArmL, tw.LeftLowerArmTwist ?? rollL * 0.42 + handYawL * 0.30);
  addTwist('RightLowerArmTwist', axes.lowerArmR, tw.RightLowerArmTwist ?? -rollR * 0.42 + handYawR * 0.30);
  addTwist('LeftUpperArmTwist', axes.upperArmL, tw.LeftUpperArmTwist ?? uYawL * 0.35);
  addTwist('RightUpperArmTwist', axes.upperArmR, tw.RightUpperArmTwist ?? uYawR * 0.35);
  addTwist('LeftUpperLegTwist', axes.upperLegL, tw.LeftUpperLegTwist ?? ulYawL * 0.38);
  addTwist('RightUpperLegTwist', axes.upperLegR, tw.RightUpperLegTwist ?? ulYawR * 0.38);
  addTwist('LeftLowerLegTwist', axes.lowerLegL, tw.LeftLowerLegTwist ?? (rot.LeftFoot?.[1] ?? 0) * 0.35 + llPitchL * 0.04);
  addTwist('RightLowerLegTwist', axes.lowerLegR, tw.RightLowerLegTwist ?? (rot.RightFoot?.[1] ?? 0) * 0.35 - llPitchR * 0.04);

  // 5. Heel & Toe subtle biomechanical articulation fallback on gait, crouch, & stance poses
  if (effectiveAnim !== 'wake_up_bed' && !isDeathAnimation(effectiveAnim)) {
    const isLoco =
      effectiveAnim === 'walk' ||
      effectiveAnim === 'run' ||
      effectiveAnim === 'crouch_walk' ||
      effectiveAnim === 'sprint_panic' ||
      effectiveAnim === 'phone_text_walk' ||
      effectiveAnim === 'wounded_walk' ||
      effectiveAnim === 'cuffed_walk' ||
      effectiveAnim === 'carry_crate' ||
      effectiveAnim === 'parkour_wall_run';
    if (isLoco) {
      const heelStrikeL = Math.max(0, Math.cos(w - 0.5)) * 0.14;
      const heelStrikeR = Math.max(0, -Math.cos(w - 0.5)) * 0.14;
      if (!rot.LeftHeel) rot.LeftHeel = [heelStrikeL, 0, 0];
      if (!rot.RightHeel) rot.RightHeel = [heelStrikeR, 0, 0];
      if (!rot.LeftToes) rot.LeftToes = [-Math.max(0, Math.sin(w + 0.55)) * 0.22, 0, 0];
      if (!rot.RightToes) rot.RightToes = [-Math.max(0, -Math.sin(w + 0.55)) * 0.22, 0, 0];
    } else {
      const footL = rot.LeftFoot?.[0] ?? 0;
      const footR = rot.RightFoot?.[0] ?? 0;
      if (!rot.LeftToes && Math.abs(footL) > 0.18) {
        rot.LeftToes = [-footL * 0.38, 0, 0];
      }
      if (!rot.RightToes && Math.abs(footR) > 0.18) {
        rot.RightToes = [-footR * 0.38, 0, 0];
      }
    }
  }

  // 6. Pectoral breathing & arm-reach flexion
  if (!isDeathAnimation(effectiveAnim)) {
    const breathAmp =
      effectiveAnim === 'run' || effectiveAnim === 'sprint_panic' || effectiveAnim === 'cough_choke'
        ? 0.055
        : 0.025;
    const armLiftL = -(rot.LeftUpperArm?.[0] ?? 0) * 0.045;
    const armLiftR = -(rot.RightUpperArm?.[0] ?? 0) * 0.045;
    if (!rot.LeftPec) rot.LeftPec = [breathWave * breathAmp - armLiftL, breathWave * 0.015, -breathWave * 0.015];
    if (!rot.RightPec) rot.RightPec = [breathWave * breathAmp - armLiftR, -breathWave * 0.015, breathWave * 0.015];
  }

  // 7. Subtle Facial Bone Micro-Life (exact 2π-periodic Jaw / Brows / Eyelids)
  if (isDeathAnimation(effectiveAnim)) {
    if (!rot.LeftEyelid) rot.LeftEyelid = [0.22, 0, 0];
    if (!rot.RightEyelid) rot.RightEyelid = [0.22, 0, 0];
  } else {
    const isSpeaking =
      effectiveAnim === 'talk' ||
      effectiveAnim === 'phone_call' ||
      effectiveAnim === 'police_radio_talk' ||
      effectiveAnim === 'psycho_taunt' ||
      effectiveAnim === 'cough_choke';
    if (isSpeaking && !rot.Jaw) {
      const talkOsc = Math.max(0, 0.55 * Math.sin(w * 4) + 0.35 * Math.sin(w * 7 - 0.5));
      rot.Jaw = [talkOsc * 0.06, 0, 0];
    }
    if (
      (effectiveAnim === 'aim' ||
        effectiveAnim === 'shoot_pistol' ||
        effectiveAnim === 'shoot_rifle' ||
        effectiveAnim === 'punch' ||
        effectiveAnim === 'kick_door' ||
        effectiveAnim === 'knife_slash') &&
      !rot.LeftBrow
    ) {
      rot.LeftBrow = [0.04, 0, -0.04];
      rot.RightBrow = [0.04, 0, 0.04];
    } else if (
      (effectiveAnim === 'cower' ||
        effectiveAnim === 'beg_mercy' ||
        effectiveAnim === 'wounded_walk' ||
        effectiveAnim === 'kneel_wounded' ||
        effectiveAnim === 'hit_react') &&
      !rot.LeftBrow
    ) {
      rot.LeftBrow = [-0.04, 0, 0.05];
      rot.RightBrow = [-0.04, 0, -0.05];
    }
  }

  // 8. All 30 Real Finger & Thumb Phalanx Bones
  const leftFingers = resolveHandCurlProfile(effectiveAnim, effectiveTime, effectiveProp, 1);
  const rightFingers = resolveHandCurlProfile(effectiveAnim, effectiveTime, effectiveProp, -1);
  writeHandFingerQuaternions(gender, 1, leftFingers, overrides);
  writeHandFingerQuaternions(gender, -1, rightFingers, overrides);

  return {
    hipsOffset: base.hipsOffset,
    rotations: rot,
    axialRolls: base.axialRolls,
    axialTwists: base.axialTwists,
    quaternionOverrides: overrides,
  };
}

export function evaluateAnimationPose(
  gender: Gender,
  animId: AnimationPresetId,
  timeSec: number,
  propId: HandPropId = 'none',
): EvaluatedBonePose {
  const base = evaluateCoreAnimationPose(gender, animId, timeSec, propId);
  if (animId === 'a_pose') {
    return base;
  }
  return enhanceEvaluatedPoseTo76Bones(gender, animId, timeSec, propId, base);
}

function getForearmAxis(gender: Gender, side: 1 | -1): THREE.Vector3 {
  const j = getJointPositions(gender);
  return new THREE.Vector3(
    side * (j.wristX - j.elbowX),
    j.wristY - j.elbowY,
    j.wristZ - j.elbowZ,
  ).normalize();
}

function setPoseBoneQuaternion(
  target: THREE.Quaternion,
  eulerVals: [number, number, number] | undefined,
  axialRoll: number | undefined,
  foreAxis: THREE.Vector3 | null,
  side: 1 | -1,
  tmpEuler: THREE.Euler,
  tmpAxisQuat: THREE.Quaternion,
): void {
  if (eulerVals) {
    tmpEuler.set(eulerVals[0], eulerVals[1], eulerVals[2], 'YXZ');
    target.setFromEuler(tmpEuler);
  } else {
    target.identity();
  }
  if (axialRoll && foreAxis) {
    tmpAxisQuat.setFromAxisAngle(foreAxis, side * axialRoll);
    target.multiply(tmpAxisQuat);
  }
}

export interface RigPoseSnapshot {
  hipsPos: THREE.Vector3;
  quats: THREE.Quaternion[];
}

export function captureRigPoseSnapshot(skeleton: THREE.Skeleton): RigPoseSnapshot {
  const hipsBone = skeleton.bones.find((b) => b.name === 'Hips') ?? skeleton.bones[0];
  return {
    hipsPos: hipsBone ? hipsBone.position.clone() : new THREE.Vector3(),
    quats: skeleton.bones.map((b) => b.quaternion.clone()),
  };
}

function computeWeaponPointWorld(
  skeleton: THREE.Skeleton,
  gender: Gender,
  rightHand: THREE.Object3D | undefined,
  localWeaponOffset: THREE.Vector3,
): THREE.Vector3 {
  if (!rightHand) return localWeaponOffset.clone();
  skeleton.bones[0]?.updateMatrixWorld(true);
  const basis = getArmBasisAndStations(gender, -1);
  const basisMat = new THREE.Matrix4().makeBasis(basis.N_palm, basis.B_radial, basis.T);
  const gripQuat = new THREE.Quaternion().setFromRotationMatrix(basisMat);
  const palmCenter = new THREE.Vector3()
    .addScaledVector(basis.T, 0.063 * basis.scaleM)
    .addScaledVector(basis.N_palm, 0.025 * basis.scaleM);
  const handLocalPt = localWeaponOffset.clone().applyQuaternion(gripQuat).add(palmCenter);
  return handLocalPt.applyMatrix4(rightHand.matrixWorld);
}

/**
 * Twist-free analytical 2-bone left arm IK solver using orthonormal basis frames
 * so LeftUpperArm and LeftLowerArm never exhibit setFromUnitVectors twist jumps.
 */
function solveLeftArmToWorldTarget(
  skeleton: THREE.Skeleton,
  gender: Gender,
  targetSocketWorld: THREE.Vector3,
  blendWeight: number,
  forearmPronationRad = 0.75,
  palmRollEuler?: [number, number, number],
): void {
  if (blendWeight <= 0.001) return;
  const chest = skeleton.bones.find((b) => b.name === 'Chest');
  const leftShoulder = skeleton.bones.find((b) => b.name === 'LeftShoulder');
  const leftUpper = skeleton.bones.find((b) => b.name === 'LeftUpperArm');
  const leftLower = skeleton.bones.find((b) => b.name === 'LeftLowerArm');
  const leftHand = skeleton.bones.find((b) => b.name === 'LeftHand');
  if (!leftUpper || !leftLower || !leftHand) return;

  const j = getJointPositions(gender);
  const uRestLocal = new THREE.Vector3(
    j.elbowX - j.shoulderX,
    j.elbowY - j.shoulderY,
    j.elbowZ - j.shoulderZ,
  );
  const lRestLocal = new THREE.Vector3(
    j.wristX - j.elbowX,
    j.wristY - j.elbowY,
    j.wristZ - j.elbowZ,
  );
  const uRestDir = uRestLocal.clone().normalize();
  const lRestDir = lRestLocal.clone().normalize();
  const len1 = uRestLocal.length();
  const len2 = lRestLocal.length();

  // Fixed rest orthonormal bases (zero twist in A-pose)
  const fwdZ = new THREE.Vector3(0, 0, 1);
  const nU0 = new THREE.Vector3().crossVectors(fwdZ, uRestDir).normalize();
  const bU0 = new THREE.Vector3().crossVectors(nU0, uRestDir).normalize();
  const mU0Inv = new THREE.Matrix4().makeBasis(uRestDir, bU0, nU0).transpose();

  const nL0 = new THREE.Vector3().crossVectors(fwdZ, lRestDir).normalize();
  const bL0 = new THREE.Vector3().crossVectors(nL0, lRestDir).normalize();
  const mL0Inv = new THREE.Matrix4().makeBasis(lRestDir, bL0, nL0).transpose();

  const qOrigUpper = leftUpper.quaternion.clone();
  const qOrigLower = leftLower.quaternion.clone();
  const qOrigHand = leftHand.quaternion.clone();

  const qPalmOffset = palmRollEuler
    ? new THREE.Quaternion().setFromEuler(new THREE.Euler(palmRollEuler[0], palmRollEuler[1], palmRollEuler[2], 'YXZ'))
    : new THREE.Quaternion();
  const qPronate = new THREE.Quaternion().setFromAxisAngle(lRestDir, forearmPronationRad);

  const solvePass = () => {
    skeleton.bones[0]?.updateMatrixWorld(true);
    const handWorldQ = leftHand.getWorldQuaternion(new THREE.Quaternion());
    const handOffsetWorld = new THREE.Vector3(0.025, -0.052, 0.014).applyQuaternion(handWorldQ);
    const targetWristWorld = targetSocketWorld.clone().sub(handOffsetWorld);

    const shoulderPosWorld = new THREE.Vector3().setFromMatrixPosition(leftUpper.matrixWorld);
    const toTargetWorld = targetWristWorld.clone().sub(shoulderPosWorld);
    const rawDist = toTargetWorld.length();
    if (rawDist < 1e-4) return;
    const d = THREE.MathUtils.clamp(rawDist, Math.abs(len1 - len2) + 0.04, (len1 + len2) * 0.992);
    const dirWorld = toTargetWorld.normalize();

    const chestQuat = new THREE.Quaternion();
    if (chest) chest.getWorldQuaternion(chestQuat);
    const poleDir = new THREE.Vector3(0.46, -0.85, -0.24).normalize().applyQuaternion(chestQuat);
    const poleOrtho = poleDir.clone().addScaledVector(dirWorld, -poleDir.dot(dirWorld));
    if (poleOrtho.lengthSq() < 1e-5) {
      poleOrtho.set(0.4, -0.9, 0).normalize();
    } else {
      poleOrtho.normalize();
    }

    const cosAlpha = THREE.MathUtils.clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
    const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));
    const elbowWorld = shoulderPosWorld
      .clone()
      .addScaledVector(dirWorld, len1 * cosAlpha)
      .addScaledVector(poleOrtho, len1 * sinAlpha);

    const upperDirWorld = elbowWorld.clone().sub(shoulderPosWorld).normalize();
    const foreDirWorld = shoulderPosWorld
      .clone()
      .addScaledVector(dirWorld, d)
      .sub(elbowWorld)
      .normalize();

    // Smooth, singularity-free hinge normal: always unit length & perpendicular to both arm segments
    const nWorld = new THREE.Vector3().crossVectors(dirWorld, poleOrtho).normalize();

    // Clamp elbow bend angle below 148 deg so forearm never hyper-folds
    const dotUF = THREE.MathUtils.clamp(upperDirWorld.dot(foreDirWorld), -1, 1);
    const bendRad = Math.acos(dotUF);
    const safeForeDirWorld = foreDirWorld.clone();
    if (bendRad > (148 * Math.PI) / 180) {
      safeForeDirWorld
        .copy(upperDirWorld)
        .applyAxisAngle(nWorld, -(148 * Math.PI) / 180)
        .normalize();
    }

    // Upper arm twist-locked rotation: M1 * M0^T
    const bU1 = new THREE.Vector3().crossVectors(nWorld, upperDirWorld).normalize();
    const mU1 = new THREE.Matrix4().makeBasis(upperDirWorld, bU1, nWorld);
    const qUpperWorld = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().multiplyMatrices(mU1, mU0Inv),
    );
    const parentQuat = new THREE.Quaternion();
    if (leftShoulder) leftShoulder.getWorldQuaternion(parentQuat);
    const qUpperTarget = parentQuat.clone().invert().multiply(qUpperWorld).normalize();
    if (qOrigUpper.dot(qUpperTarget) < 0) {
      qUpperTarget.set(-qUpperTarget.x, -qUpperTarget.y, -qUpperTarget.z, -qUpperTarget.w);
    }
    leftUpper.quaternion.slerpQuaternions(qOrigUpper, qUpperTarget, blendWeight).normalize();
    leftUpper.updateMatrixWorld(true);

    // Lower arm twist-locked rotation + explicit pronation roll around forearm axis
    const bL1 = new THREE.Vector3().crossVectors(nWorld, safeForeDirWorld).normalize();
    const mL1 = new THREE.Matrix4().makeBasis(safeForeDirWorld, bL1, nWorld);
    const qLowerWorld = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().multiplyMatrices(mL1, mL0Inv),
    );
    const upperWorldQuat = leftUpper.getWorldQuaternion(new THREE.Quaternion());
    const qLowerTarget = upperWorldQuat
      .clone()
      .invert()
      .multiply(qLowerWorld)
      .multiply(qPronate)
      .normalize();
    if (qOrigLower.dot(qLowerTarget) < 0) {
      qLowerTarget.set(-qLowerTarget.x, -qLowerTarget.y, -qLowerTarget.z, -qLowerTarget.w);
    }
    leftLower.quaternion.slerpQuaternions(qOrigLower, qLowerTarget, blendWeight).normalize();
    leftLower.updateMatrixWorld(true);

    // Keep LeftHand wrist crisp relative to pronated forearm
    const qHandTarget = qOrigHand.clone().slerp(qPalmOffset, blendWeight * 0.65).normalize();
    if (qOrigHand.dot(qHandTarget) < 0) {
      qHandTarget.set(-qHandTarget.x, -qHandTarget.y, -qHandTarget.z, -qHandTarget.w);
    }
    leftHand.quaternion.slerpQuaternions(qOrigHand, qHandTarget, blendWeight).normalize();
  };

  leftHand.quaternion.copy(qOrigHand);
  solvePass();
  solvePass();
}

/**
 * Adjusts Left arm / Socket_Hand_L support posture when holding or reloading weapons or binoculars.
 * Automatically adapts hand placement to handgun vs rifle vs shotgun geometry in world space.
 */
export function applyTwoHandedWeaponSupport(
  skeleton: THREE.Skeleton,
  gender: Gender,
  propId: HandPropId,
  animId: AnimationPresetId,
  animTimeSec = 0,
): void {
  if (
    isDeathAnimation(animId) ||
    animId === 'a_pose' ||
    animId === 'wake_up_bed' ||
    animId === 'hands_up' ||
    animId === 'kneel_hands_behind' ||
    animId === 'pray' ||
    animId === 'hostage_hold' ||
    animId === 'hostage_hold_sync' ||
    animId === 'hostage_victim_struggle' ||
    animId === 'drive_drift_steer' ||
    animId === 'bridge_leap_dive' ||
    animId === 'falling_flail' ||
    animId === 'tread_water_swim' ||
    animId === 'psycho_taunt' ||
    animId === 'explosion_knockback' ||
    animId === 'parkour_wall_climb' ||
    animId === 'parkour_vault' ||
    animId === 'parkour_rooftop_leap' ||
    animId === 'parkour_landing_roll' ||
    animId === 'parkour_wall_run' ||
    animId === 'eat' ||
    animId === 'punch' ||
    animId === 'sprint_panic' ||
    animId === 'knife_slash' ||
    animId === 'block_guard' ||
    animId === 'push_door' ||
    animId === 'heal_ally' ||
    animId === 'handcuff_arrest' ||
    animId === 'cuffed_walk' ||
    animId === 'phone_call' ||
    animId === 'lean_wall_chill' ||
    animId === 'sit_typing' ||
    animId === 'swim_forward' ||
    animId === 'climb_ladder' ||
    animId === 'car_crash_impact' ||
    animId === 'crawl_wounded' ||
    animId === 'cough_choke' ||
    animId === 'police_radio_talk' ||
    animId === 'phone_text_walk' ||
    animId === 'drive_boat_stand' ||
    animId === 'carry_crate' ||
    animId === 'work_repair_crouch' ||
    animId === 'point_command' ||
    animId === 'salute_military' ||
    animId === 'beg_mercy' ||
    animId === 'stumble_dizzy' ||
    animId === 'dance_club' ||
    (animId === 'crouch_walk' && !FIREARMS.includes(propId) && propId !== 'binoculars')
  ) {
    return;
  }

  const isAimLike =
    animId === 'aim' ||
    animId === 'run_and_shoot' ||
    animId === 'shoot_rifle' ||
    animId === 'shoot_pistol' ||
    animId === 'cover_peek' ||
    animId === 'cover_low_peek' ||
    animId === 'use_binoculars' ||
    animId === 'look_around_alert' ||
    animId === 'crouch' ||
    animId === 'crouch_walk';

  const leftShoulder = skeleton.bones.find((b) => b.name === 'LeftShoulder');
  const leftUpper = skeleton.bones.find((b) => b.name === 'LeftUpperArm');
  const leftLower = skeleton.bones.find((b) => b.name === 'LeftLowerArm');
  const rightShoulder = skeleton.bones.find((b) => b.name === 'RightShoulder');
  const rightHand = skeleton.bones.find((b) => b.name === 'RightHand');
  const rightUpper = skeleton.bones.find((b) => b.name === 'RightUpperArm');
  const rightLower = skeleton.bones.find((b) => b.name === 'RightLowerArm');

  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const qTarget = new THREE.Quaternion();
  const armDown = gender === 'female' ? 0.52 : 0.50;

  if (propId === 'binoculars' && isAimLike) {
    if (leftUpper) {
      e.set(-1.05, -1.215, 0.318, 'YXZ');
      qTarget.setFromEuler(e);
      leftUpper.quaternion.slerp(qTarget, 0.90);
    }
    if (leftLower) {
      e.set(-0.887, -2.107, 1.426, 'YXZ');
      qTarget.setFromEuler(e);
      leftLower.quaternion.slerp(qTarget, 0.90);
    }
    if (rightUpper) {
      e.set(-1.05, 1.215, -0.318, 'YXZ');
      qTarget.setFromEuler(e);
      rightUpper.quaternion.slerp(qTarget, 0.90);
    }
    if (rightLower) {
      e.set(-0.887, 2.107, -1.426, 'YXZ');
      qTarget.setFromEuler(e);
      rightLower.quaternion.slerp(qTarget, 0.90);
    }
    skeleton.bones[0]?.updateMatrixWorld(true);
    return;
  }

  // Continuous, non-jumping reload IK tracking onto real weapon magwell, slide, charging handle, or pump!
  if (animId === 'reload') {
    const spec = ANIMATION_PRESET_MAP.reload;
    const phase = spec && spec.duration > 0 ? clamp01(animTimeSec / spec.duration) : 0.5;
    const wepClass = classifyWeaponPropForReload(propId);

    if (wepClass === 'rifle') {
      const pullDown = smootherstep(0.22, 0.36, phase) * 0.065;
      const pGuard = new THREE.Vector3(0, 0.022, 0.245);
      const pMagStrip = new THREE.Vector3(0, -0.072 - pullDown, 0.105);
      const pMagInsert = new THREE.Vector3(0, -0.088 + smootherstep(0.56, 0.68, phase) * 0.025, 0.105);
      const pCharging = new THREE.Vector3(0.020, 0.056, 0.015 - smootherstep(0.75, 0.85, phase) * 0.050);

      const targetLocal = pGuard.clone();
      targetLocal.lerp(pMagStrip, smootherstep(0.08, 0.24, phase) * (1 - smootherstep(0.32, 0.44, phase)));
      targetLocal.lerp(pMagInsert, smootherstep(0.44, 0.58, phase) * (1 - smootherstep(0.66, 0.78, phase)));
      targetLocal.lerp(pCharging, smootherstep(0.68, 0.78, phase) * (1 - smootherstep(0.84, 0.98, phase)));

      const pouchMask = 1 - smootherstep(0.26, 0.38, phase) * (1 - smootherstep(0.46, 0.58, phase));
      const ikWeight = clamp01(pouchMask);

      solveLeftArmToWorldTarget(
        skeleton,
        gender,
        computeWeaponPointWorld(skeleton, gender, rightHand, targetLocal),
        ikWeight,
        0.72,
        [0.06, -0.14, 0],
      );
      skeleton.bones[0]?.updateMatrixWorld(true);
      return;
    }

    if (wepClass === 'shotgun') {
      const pPumpReady = new THREE.Vector3(
        0,
        0.014,
        0.265 - 0.070 * Math.sin(clamp01((phase - 0.76) / 0.18) * Math.PI),
      );
      const pPort = new THREE.Vector3(0.008, 0.010, 0.065);
      const feedBlend = Math.max(
        smootherstep(0.18, 0.34, phase) * (1 - smootherstep(0.36, 0.50, phase)),
        smootherstep(0.48, 0.62, phase) * (1 - smootherstep(0.66, 0.80, phase)),
      );
      const targetLocal = pPumpReady.clone().lerp(pPort, feedBlend);
      const reachOut1 = smootherstep(0.06, 0.20, phase) * (1 - smootherstep(0.24, 0.38, phase));
      const reachOut2 = smootherstep(0.36, 0.48, phase) * (1 - smootherstep(0.50, 0.64, phase));
      const ikWeight = clamp01(1 - Math.max(reachOut1, reachOut2) * 0.88);

      solveLeftArmToWorldTarget(
        skeleton,
        gender,
        computeWeaponPointWorld(skeleton, gender, rightHand, targetLocal),
        ikWeight,
        0.74,
        [0.08, -0.14, 0],
      );
      skeleton.bones[0]?.updateMatrixWorld(true);
      return;
    }

    // Handgun ('pistol' / 'tactical' / 'none') reload IK
    const pCup = new THREE.Vector3(0.016, -0.012, 0.008);
    const pMagwell = new THREE.Vector3(0, -0.062 + smootherstep(0.50, 0.64, phase) * 0.022, -0.004);
    const pSlide = new THREE.Vector3(0, 0.044, 0.036 - smootherstep(0.75, 0.85, phase) * 0.038);

    const targetLocal = pCup.clone();
    targetLocal.lerp(pMagwell, smootherstep(0.36, 0.52, phase) * (1 - smootherstep(0.62, 0.76, phase)));
    targetLocal.lerp(pSlide, smootherstep(0.66, 0.78, phase) * (1 - smootherstep(0.84, 0.98, phase)));

    const reachBelt = smootherstep(0.08, 0.26, phase) * (1 - smootherstep(0.36, 0.52, phase));
    const ikWeight = clamp01(1 - reachBelt * 0.92);

    solveLeftArmToWorldTarget(
      skeleton,
      gender,
      computeWeaponPointWorld(skeleton, gender, rightHand, targetLocal),
      ikWeight,
      0.68,
      [0.06, -0.10, 0],
    );
    skeleton.bones[0]?.updateMatrixWorld(true);
    return;
  }

  // Standard live two-handed weapon support for rifles, shotguns, and aiming handguns:
  // seats stock at shoulder or cups pistol forward-center so Socket_Hand_L reaches cleanly (< 2 cm gap)
  if (propId === 'rifle' || propId === 'shotgun') {
    if (rightShoulder) {
      e.set(0, isAimLike ? 0.18 : 0.08, 0.04, 'YXZ');
      qTarget.setFromEuler(e);
      rightShoulder.quaternion.slerp(qTarget, isAimLike ? 0.96 : 0.65);
    }
    if (rightUpper) {
      e.set(-0.55, isAimLike ? 0.82 : 0.52, isAimLike ? 1.02 : 0.66, 'YXZ');
      qTarget.setFromEuler(e);
      rightUpper.quaternion.slerp(qTarget, isAimLike ? 0.98 : 0.72);
    }
    if (rightLower) {
      e.set(isAimLike ? -1.65 : -1.25, 0.40, 0, 'YXZ');
      qTarget.setFromEuler(e);
      rightLower.quaternion.slerp(qTarget, isAimLike ? 0.98 : 0.72);
    }
    if (rightHand) {
      e.set(-0.20, 0.45, -0.50, 'YXZ');
      qTarget.setFromEuler(e);
      rightHand.quaternion.slerp(qTarget, isAimLike ? 0.95 : 0.65);
    }
    if (leftShoulder) {
      e.set(0, isAimLike ? 0.26 : 0.18, -0.05, 'YXZ');
      qTarget.setFromEuler(e);
      leftShoulder.quaternion.slerp(qTarget, isAimLike ? 0.95 : 0.68);
    }
    const targetLocal =
      propId === 'rifle'
        ? new THREE.Vector3(0, 0.022, 0.245)
        : new THREE.Vector3(0, 0.014, 0.265);
    const blend = isAimLike ? 0.99 : 0.92;
    solveLeftArmToWorldTarget(
      skeleton,
      gender,
      computeWeaponPointWorld(skeleton, gender, rightHand, targetLocal),
      blend,
      0.74,
      [0.06, -0.14, 0],
    );
    const axes = getLimbLongitudinalAxes(gender);
    const lTwist = skeleton.bones.find((b) => b.name === 'LeftLowerArmTwist');
    const rTwist = skeleton.bones.find((b) => b.name === 'RightLowerArmTwist');
    if (lTwist) lTwist.quaternion.setFromAxisAngle(axes.lowerArmL, 0.36 * blend);
    if (rTwist) rTwist.quaternion.setFromAxisAngle(axes.lowerArmR, -0.34 * (isAimLike ? 0.98 : 0.72));
    skeleton.bones[0]?.updateMatrixWorld(true);
    return;
  }

  if ((propId === 'pistol' || propId === 'tactical') && isAimLike) {
    if (rightShoulder) {
      e.set(0, 0.18, 0.04, 'YXZ');
      qTarget.setFromEuler(e);
      rightShoulder.quaternion.slerp(qTarget, 0.92);
    }
    if (rightUpper) {
      e.set(-1.24, 0.44, armDown - 0.18, 'YXZ');
      qTarget.setFromEuler(e);
      rightUpper.quaternion.slerp(qTarget, 0.96);
    }
    if (rightLower) {
      e.set(-0.62, 0.24, 0, 'YXZ');
      qTarget.setFromEuler(e);
      rightLower.quaternion.slerp(qTarget, 0.96);
    }
    if (leftShoulder) {
      e.set(0, 0.26, -0.05, 'YXZ');
      qTarget.setFromEuler(e);
      leftShoulder.quaternion.slerp(qTarget, 0.92);
    }
    solveLeftArmToWorldTarget(
      skeleton,
      gender,
      computeWeaponPointWorld(skeleton, gender, rightHand, new THREE.Vector3(0.016, -0.012, 0.008)),
      0.99,
      0.66,
      [0.04, -0.10, 0],
    );
    const axes = getLimbLongitudinalAxes(gender);
    const lTwist = skeleton.bones.find((b) => b.name === 'LeftLowerArmTwist');
    const rTwist = skeleton.bones.find((b) => b.name === 'RightLowerArmTwist');
    if (lTwist) lTwist.quaternion.setFromAxisAngle(axes.lowerArmL, 0.32);
    if (rTwist) rTwist.quaternion.setFromAxisAngle(axes.lowerArmR, -0.30);
    skeleton.bones[0]?.updateMatrixWorld(true);
  }
}

export function applyAnimationPoseToRig(
  skeleton: THREE.Skeleton,
  gender: Gender,
  animId: AnimationPresetId,
  timeSec: number,
  propId: HandPropId = 'none',
): void {
  const pose = evaluateAnimationPose(gender, animId, timeSec, propId);
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const axisQuat = new THREE.Quaternion();
  const foreAxisL = getForearmAxis(gender, 1);
  const foreAxisR = getForearmAxis(gender, -1);

  for (let i = 0; i < skeleton.bones.length; i++) {
    const bone = skeleton.bones[i];
    const name = bone.name as HumanoidBoneName;
    if (name === 'Hips') {
      bone.position.set(
        pose.hipsOffset[0],
        j_hipY(gender) + pose.hipsOffset[1],
        pose.hipsOffset[2],
      );
    }
    const qOverride = pose.quaternionOverrides?.[name];
    if (qOverride) {
      bone.quaternion.set(qOverride[0], qOverride[1], qOverride[2], qOverride[3]).normalize();
      continue;
    }
    const isArmRoll =
      name === 'LeftLowerArm' ||
      name === 'RightLowerArm' ||
      name === 'LeftHand' ||
      name === 'RightHand';
    const side: 1 | -1 = name.startsWith('Right') ? -1 : 1;
    const roll = isArmRoll ? pose.axialRolls?.[name as AxialRollBoneName] : undefined;
    const foreAxis = isArmRoll ? (side > 0 ? foreAxisL : foreAxisR) : null;

    setPoseBoneQuaternion(
      bone.quaternion,
      pose.rotations[name],
      roll,
      foreAxis,
      side,
      euler,
      axisQuat,
    );
  }
  applyTwoHandedWeaponSupport(skeleton, gender, propId, animId, timeSec);
  skeleton.bones[0]?.updateMatrixWorld(true);
}

function j_hipY(gender: Gender): number {
  return getJointPositions(gender).hipY;
}

export function applyBlendedAnimationPoseToRig(
  skeleton: THREE.Skeleton,
  gender: Gender,
  fromSnapshot: RigPoseSnapshot,
  toAnimId: AnimationPresetId,
  toTimeSec: number,
  blendAlpha: number,
  propId: HandPropId = 'none',
): void {
  const t = smoothstep(0, 1, blendAlpha);
  if (t >= 0.999) {
    applyAnimationPoseToRig(skeleton, gender, toAnimId, toTimeSec, propId);
    return;
  }

  const j = getJointPositions(gender);
  const targetPose = evaluateAnimationPose(gender, toAnimId, toTimeSec, propId);
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const axisQuat = new THREE.Quaternion();
  const targetQuat = new THREE.Quaternion();
  const targetHipsPos = new THREE.Vector3(
    targetPose.hipsOffset[0],
    j.hipY + targetPose.hipsOffset[1],
    targetPose.hipsOffset[2],
  );
  const foreAxisL = getForearmAxis(gender, 1);
  const foreAxisR = getForearmAxis(gender, -1);

  for (let i = 0; i < skeleton.bones.length; i++) {
    const bone = skeleton.bones[i];
    const name = bone.name as HumanoidBoneName;
    if (name === 'Hips') {
      bone.position.lerpVectors(fromSnapshot.hipsPos, targetHipsPos, t);
    }

    const qOverride = targetPose.quaternionOverrides?.[name];
    if (qOverride) {
      targetQuat.set(qOverride[0], qOverride[1], qOverride[2], qOverride[3]).normalize();
    } else {
      const isArmRoll =
        name === 'LeftLowerArm' ||
        name === 'RightLowerArm' ||
        name === 'LeftHand' ||
        name === 'RightHand';
      const side: 1 | -1 = name.startsWith('Right') ? -1 : 1;
      const roll = isArmRoll ? targetPose.axialRolls?.[name as AxialRollBoneName] : undefined;
      const foreAxis = isArmRoll ? (side > 0 ? foreAxisL : foreAxisR) : null;

      setPoseBoneQuaternion(
        targetQuat,
        targetPose.rotations[name],
        roll,
        foreAxis,
        side,
        euler,
        axisQuat,
      );
    }

    const fromQuat = fromSnapshot.quats[i];
    if (fromQuat) {
      bone.quaternion.slerpQuaternions(fromQuat, targetQuat, t);
    } else {
      bone.quaternion.copy(targetQuat);
    }
  }
  applyTwoHandedWeaponSupport(skeleton, gender, propId, toAnimId, toTimeSec);
  skeleton.bones[0]?.updateMatrixWorld(true);
}

export function buildHumanoidAnimationClips(
  gender: Gender,
  sampleFps = 24,
): THREE.AnimationClip[] {
  const j = getJointPositions(gender);
  const animatedPresets = ANIMATION_PRESETS.filter((p) => p.id !== 'a_pose');
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quat = new THREE.Quaternion();
  const axisQuat = new THREE.Quaternion();
  const foreAxisL = getForearmAxis(gender, 1);
  const foreAxisR = getForearmAxis(gender, -1);

  return animatedPresets.map((spec) => {
    const steps = Math.max(8, Math.round(spec.duration * sampleFps));
    const times: number[] = [];
    const hipsPos: number[] = [];
    const boneQuats: Record<HumanoidBoneName, number[]> = {} as Record<HumanoidBoneName, number[]>;
    for (const bName of HUMANOID_BONE_NAMES) {
      boneQuats[bName] = [];
    }

    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * spec.duration;
      times.push(Number(t.toFixed(4)));
      const pose = evaluateAnimationPose(gender, spec.id, t);

      hipsPos.push(
        pose.hipsOffset[0],
        j.hipY + pose.hipsOffset[1],
        pose.hipsOffset[2],
      );

      for (const bName of HUMANOID_BONE_NAMES) {
        const qOverride = pose.quaternionOverrides?.[bName];
        if (qOverride) {
          quat.set(qOverride[0], qOverride[1], qOverride[2], qOverride[3]).normalize();
        } else {
          const isArmRoll =
            bName === 'LeftLowerArm' ||
            bName === 'RightLowerArm' ||
            bName === 'LeftHand' ||
            bName === 'RightHand';
          const side: 1 | -1 = bName.startsWith('Right') ? -1 : 1;
          const roll = isArmRoll ? pose.axialRolls?.[bName as AxialRollBoneName] : undefined;
          const foreAxis = isArmRoll ? (side > 0 ? foreAxisL : foreAxisR) : null;

          setPoseBoneQuaternion(
            quat,
            pose.rotations[bName],
            roll,
            foreAxis,
            side,
            euler,
            axisQuat,
          );
        }
        boneQuats[bName].push(quat.x, quat.y, quat.z, quat.w);
      }
    }

    const tracks: THREE.KeyframeTrack[] = [
      new THREE.VectorKeyframeTrack('Hips.position', times, hipsPos),
    ];

    for (const bName of HUMANOID_BONE_NAMES) {
      const vals = boneQuats[bName];
      let nonIdentity = bName === 'Hips';
      if (!nonIdentity) {
        for (let k = 0; k < vals.length; k += 4) {
          if (
            Math.abs(vals[k]) > 1e-4 ||
            Math.abs(vals[k + 1]) > 1e-4 ||
            Math.abs(vals[k + 2]) > 1e-4 ||
            Math.abs(vals[k + 3] - 1) > 1e-4
          ) {
            nonIdentity = true;
            break;
          }
        }
      }
      if (nonIdentity) {
        tracks.push(new THREE.QuaternionKeyframeTrack(`${bName}.quaternion`, times, vals));
      }
    }

    return new THREE.AnimationClip(spec.id, spec.duration, tracks);
  });
}

export { smoothstep };
