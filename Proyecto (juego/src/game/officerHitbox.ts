import type { OfficerHitZone } from './goreRules';

/**
 * Hitbox de oficiales de policía basada en CÁPSULAS atadas a los huesos del rig.
 *
 * Por qué: la versión anterior usaba cajas fijas en espacio local del oficial. Al correr,
 * el rig se inclina, rebota y balancea los brazos hacia delante/atrás, así que la caja
 * no seguía al cuerpo: los brazos salían de la caja y el disparo "pasaba" aunque se viera
 * el impacto. Ahora cada segmento (cráneo, cuello, torso, brazo, pierna) es una cápsula
 * cuyos extremos viven en los huesos animados, así que se mueve con el cuerpo real y
 * respeta el agachado y la pose de cada frame.
 *
 * Este módulo no depende de three.js: recibe un `resolve` que convierte (hueso, offset local)
 * a coordenadas de mundo. Así la geometría se prueba en Node sin navegador.
 */

export type LocalOffset = readonly [number, number, number];

export interface OfficerCapsuleSpec {
  zone: OfficerHitZone;
  boneA: string;
  offsetA: LocalOffset;
  boneB: string;
  offsetB: LocalOffset;
  /** Radio base en metros, sin el margen de puntería (ver `officerHitPad`). */
  radius: number;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Resuelve un punto en espacio local de hueso a espacio de mundo. Devuelve false si el hueso no existe. */
export type OfficerBoneResolver = (boneName: string, offset: LocalOffset, out: Vec3Like) => boolean;

export interface OfficerCapsuleHit {
  t: number;
  nx: number;
  ny: number;
  nz: number;
  zone: OfficerHitZone;
  boneName: string;
}

const ZERO: LocalOffset = [0, 0, 0];

// Margen de puntería: pequeño a propósito para que el cuerpo visible no se "salga" de la hitbox.
export const OFFICER_FIREARM_HIT_PAD_M = 0.03;
export const OFFICER_MELEE_HIT_PAD_M = 0.12;
// Tolerancia extra para blancos en movimiento (sprint): crece con la velocidad, con tope.
export const OFFICER_MOTION_HIT_PAD_PER_MPS = 0.008;
export const OFFICER_MOTION_HIT_PAD_MAX_M = 0.04;

function capsule(
  zone: OfficerHitZone,
  boneA: string,
  boneB: string,
  radius: number,
  offsetA: LocalOffset = ZERO,
  offsetB: LocalOffset = ZERO,
): OfficerCapsuleSpec {
  return { zone, boneA, offsetA, boneB, offsetB, radius };
}

function limbSpecs(side: 'Left' | 'Right'): OfficerCapsuleSpec[] {
  const p = side;
  return [
    // Brazo (hombro, bíceps, antebrazo, mano)
    capsule('arm', `${p}Shoulder`, `${p}UpperArm`, 0.075),
    capsule('arm', `${p}UpperArm`, `${p}LowerArm`, 0.07),
    capsule('arm', `${p}LowerArm`, `${p}Hand`, 0.056),
    capsule('arm', `${p}Hand`, `${p}Hand`, 0.06),
    // Pierna (cadera, muslo, pantorrilla, pie)
    capsule('leg', 'Hips', `${p}UpperLeg`, 0.11),
    capsule('leg', `${p}UpperLeg`, `${p}LowerLeg`, 0.095),
    capsule('leg', `${p}LowerLeg`, `${p}Foot`, 0.068),
    capsule('leg', `${p}Foot`, `${p}Toes`, 0.05),
  ];
}

/**
 * Lista de cápsulas del oficial. Los extremos de torso y limbos están en las articulaciones
 * (origen de cada hueso); el cráneo usa offsets en el hueso Head para cubrir hasta la coronilla.
 * Los offsets Z pequeños en el torso desplazan el volumen hacia el pecho, que es donde
 * el jugador apunta casi siempre.
 */
export const OFFICER_HITBOX_SPECS: readonly OfficerCapsuleSpec[] = [
  // Cabeza: cráneo + cuello (cuello cuenta como cabeza, igual que antes)
  capsule('head', 'Head', 'Head', 0.115, [0, 0.04, 0], [0, 0.16, 0]),
  capsule('head', 'Neck', 'NeckUpper', 0.058),
  capsule('head', 'NeckUpper', 'Head', 0.06),
  // Torso
  capsule('chest', 'Hips', 'Spine', 0.14),
  capsule('chest', 'Spine', 'Spine1', 0.145, [0, 0, 0.02], [0, 0, 0.02]),
  capsule('chest', 'Spine1', 'Chest', 0.15, [0, 0, 0.02], [0, 0, 0.02]),
  capsule('chest', 'Chest', 'UpperChest', 0.155, [0, 0, 0.02], [0, 0, 0.02]),
  capsule('chest', 'UpperChest', 'Neck', 0.15, [0, 0, 0.01], ZERO),
  // Extremidades
  ...limbSpecs('Left'),
  ...limbSpecs('Right'),
];

/** Margen total de puntería para un disparo o golpe contra un oficial que se mueve a `speedMps`. */
export function officerHitPad(isFirearm: boolean, speedMps: number): number {
  const base = isFirearm ? OFFICER_FIREARM_HIT_PAD_M : OFFICER_MELEE_HIT_PAD_M;
  const motion = Math.min(
    OFFICER_MOTION_HIT_PAD_MAX_M,
    Math.max(0, speedMps) * OFFICER_MOTION_HIT_PAD_PER_MPS,
  );
  return base + motion;
}

function raySphere(
  ox: number, oy: number, oz: number,
  ux: number, uy: number, uz: number,
  cx: number, cy: number, cz: number,
  r: number,
): number | null {
  const ocx = ox - cx;
  const ocy = oy - cy;
  const ocz = oz - cz;
  const b = ocx * ux + ocy * uy + ocz * uz;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}

/**
 * Intersección rayo–cápsula (segmento A→B con radio r). Devuelve la primera entrada con t ≥ 0
 * y la normal en el punto de impacto. El rayo se normaliza internamente.
 *
 * La cápsula es la unión de: el cilindro finito (dos raíces válidas dentro de la franja del
 * segmento) y dos esferas en los extremos. La entrada real es el mínimo de esos candidatos.
 */
export function raycastCapsule(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  r: number,
  maxDist: number,
): { t: number; nx: number; ny: number; nz: number } | null {
  const dl = Math.hypot(dx, dy, dz);
  if (dl < 1e-12 || r <= 0) return null;
  const ux = dx / dl;
  const uy = dy / dl;
  const uz = dz / dl;

  let best = Infinity;

  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const baba = bax * bax + bay * bay + baz * baz;

  if (baba > 1e-12) {
    const oax = ox - ax;
    const oay = oy - ay;
    const oaz = oz - az;
    const bard = bax * ux + bay * uy + baz * uz;
    const baoa = bax * oax + bay * oay + baz * oaz;
    const rdoa = ux * oax + uy * oay + uz * oaz;
    const oaoa = oax * oax + oay * oay + oaz * oaz;

    const qa = baba - bard * bard;
    const qb = baba * rdoa - baoa * bard;
    const qc = baba * oaoa - baoa * baoa - r * r * baba;
    const h = qb * qb - qa * qc;
    if (h >= 0 && qa > 1e-12) {
      const sq = Math.sqrt(h);
      const t1 = (-qb - sq) / qa;
      const t2 = (-qb + sq) / qa;
      for (const tt of [t1, t2]) {
        if (tt < 0) continue;
        const y = baoa + tt * bard;
        if (y > 0 && y < baba && tt < best) best = tt;
      }
    }
  }

  const tA = raySphere(ox, oy, oz, ux, uy, uz, ax, ay, az, r);
  if (tA !== null && tA < best) best = tA;
  const tB = raySphere(ox, oy, oz, ux, uy, uz, bx, by, bz, r);
  if (tB !== null && tB < best) best = tB;

  if (!Number.isFinite(best) || best > maxDist) return null;

  // Normal: desde el punto más cercano del segmento hacia el punto de impacto.
  const px = ox + ux * best;
  const py = oy + uy * best;
  const pz = oz + uz * best;
  let qx = ax;
  let qy = ay;
  let qz = az;
  if (baba > 1e-12) {
    const k = Math.min(1, Math.max(0,
      ((px - ax) * bax + (py - ay) * bay + (pz - az) * baz) / baba));
    qx = ax + bax * k;
    qy = ay + bay * k;
    qz = az + baz * k;
  }
  let nx = px - qx;
  let ny = py - qy;
  let nz = pz - qz;
  const nl = Math.hypot(nx, ny, nz);
  if (nl < 1e-9) {
    nx = -ux;
    ny = -uy;
    nz = -uz;
  } else {
    nx /= nl;
    ny /= nl;
    nz /= nl;
  }
  return { t: best, nx, ny, nz };
}

/**
 * Prueba un rayo de mundo contra todas las cápsulas de un oficial y devuelve el impacto más cercano.
 * `pad` se suma al radio de cada cápsula (ver `officerHitPad`).
 */
export function raycastOfficerCapsules(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  maxDist: number,
  pad: number,
  resolve: OfficerBoneResolver,
  specs: readonly OfficerCapsuleSpec[] = OFFICER_HITBOX_SPECS,
): OfficerCapsuleHit | null {
  let best: OfficerCapsuleHit | null = null;
  let bestT = maxDist;
  const pa: Vec3Like = { x: 0, y: 0, z: 0 };
  const pb: Vec3Like = { x: 0, y: 0, z: 0 };

  for (const spec of specs) {
    if (!resolve(spec.boneA, spec.offsetA, pa)) continue;
    if (!resolve(spec.boneB, spec.offsetB, pb)) continue;
    const hit = raycastCapsule(
      ox, oy, oz, dx, dy, dz,
      pa.x, pa.y, pa.z, pb.x, pb.y, pb.z,
      spec.radius + pad,
      bestT,
    );
    if (hit && hit.t < bestT) {
      bestT = hit.t;
      best = {
        t: hit.t,
        nx: hit.nx,
        ny: hit.ny,
        nz: hit.nz,
        zone: spec.zone,
        boneName: spec.boneA,
      };
    }
  }
  return best;
}
