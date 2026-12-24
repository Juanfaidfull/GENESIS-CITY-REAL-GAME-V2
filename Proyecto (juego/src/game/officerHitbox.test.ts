import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createHumanoidRig } from '../character/rig';
import {
  OFFICER_FIREARM_HIT_PAD_M,
  OFFICER_HITBOX_SPECS,
  OFFICER_MOTION_HIT_PAD_MAX_M,
  officerHitPad,
  OfficerBoneResolver,
  raycastCapsule,
  raycastOfficerCapsules,
} from './officerHitbox';

const EPS = 1e-6;

test('raycastCapsule: impacto frontal en el cuerpo devuelve la distancia a la superficie', () => {
  // Cápsula vertical de radio 0.5 entre y=0 e y=1.
  const hit = raycastCapsule(-3, 0.5, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0.5, 100);
  assert.ok(hit);
  assert.ok(Math.abs(hit.t - 2.5) < EPS);
  assert.ok(Math.abs(hit.nx + 1) < EPS);
  assert.ok(Math.abs(hit.ny) < EPS && Math.abs(hit.nz) < EPS);
});

test('raycastCapsule: impacto en el casquete superior (esfera) usa la normal correcta', () => {
  const hit = raycastCapsule(0, 5, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0.5, 100);
  assert.ok(hit);
  assert.ok(Math.abs(hit.t - 3.5) < EPS);
  assert.ok(Math.abs(hit.ny - 1) < EPS);
});

test('raycastCapsule: rayo que pasa cerca del extremo redondeado acierta la esfera', () => {
  // Rayo a y=1.3 pasa por encima del cilindro (que llega a y=1) pero dentro del radio de la esfera en B.
  const hit = raycastCapsule(-3, 1.3, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0.5, 100);
  assert.ok(hit);
  assert.ok(Math.abs(hit.t - (3 - Math.sqrt(0.25 - 0.09))) < 1e-5);
});

test('raycastCapsule: rayo paralelo al eje y fuera del radio no acierta', () => {
  assert.equal(raycastCapsule(2, -3, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0.5, 100), null);
});

test('raycastCapsule: respeta maxDist', () => {
  assert.equal(raycastCapsule(-3, 0.5, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0.5, 2), null);
});

test('raycastCapsule: fuera del cuerpo por arriba no acierta', () => {
  assert.equal(raycastCapsule(-3, 1.6, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0.5, 100), null);
});

test('raycastCapsule: normaliza la dirección del rayo', () => {
  const hit = raycastCapsule(-3, 0.5, 0, 7, 0, 0, 0, 0, 0, 0, 1, 0, 0.5, 100);
  assert.ok(hit);
  assert.ok(Math.abs(hit.t - 2.5) < EPS);
});

test('officerHitPad: margen de disparo pequeño, sube con la velocidad y tiene tope', () => {
  assert.ok(Math.abs(officerHitPad(true, 0) - OFFICER_FIREARM_HIT_PAD_M) < EPS);
  assert.ok(officerHitPad(true, 3) > officerHitPad(true, 0));
  const maxPad = OFFICER_FIREARM_HIT_PAD_M + OFFICER_MOTION_HIT_PAD_MAX_M;
  assert.ok(Math.abs(officerHitPad(true, 50) - maxPad) < EPS);
});

// ---- Esqueleto humano real (mismos huesos y medidas que el rig de juego) ----

function buildOfficerSkeleton() {
  const parts = createHumanoidRig('male');
  const bones = parts.bonesByName as unknown as Record<string, THREE.Bone>;
  parts.rootBone.updateWorldMatrix(true, true);
  const resolve: OfficerBoneResolver = (name, off, out) => {
    const bone = bones[name];
    if (!bone) return false;
    const v = new THREE.Vector3(off[0], off[1], off[2]);
    bone.localToWorld(v);
    out.x = v.x;
    out.y = v.y;
    out.z = v.z;
    return true;
  };
  return { rootBone: parts.rootBone, bones, resolve };
}

function shootAt(
  resolve: OfficerBoneResolver,
  target: THREE.Vector3,
  from: THREE.Vector3,
  pad = OFFICER_FIREARM_HIT_PAD_M,
) {
  const dir = new THREE.Vector3().subVectors(target, from).normalize();
  return raycastOfficerCapsules(
    from.x, from.y, from.z,
    dir.x, dir.y, dir.z,
    20, pad, resolve, OFFICER_HITBOX_SPECS,
  );
}

test('officer en pie: cabeza, pecho y pierna se detectan en su zona', () => {
  const { resolve } = buildOfficerSkeleton();

  const head = shootAt(resolve, new THREE.Vector3(0, 1.62, 0), new THREE.Vector3(0, 1.62, 4));
  assert.ok(head);
  assert.equal(head.zone, 'head');

  const chest = shootAt(resolve, new THREE.Vector3(0, 1.15, 0), new THREE.Vector3(0, 1.15, 4));
  assert.ok(chest);
  assert.equal(chest.zone, 'chest');

  const leg = shootAt(resolve, new THREE.Vector3(0.09, 0.5, 0), new THREE.Vector3(0.09, 0.5, 4));
  assert.ok(leg);
  assert.equal(leg.zone, 'leg');
});

test('officer con brazo adelantado (carrera): el brazo se detecta donde está, no en la caja vieja', () => {
  const { bones, resolve } = buildOfficerSkeleton();
  // Balanceo de carrera: brazo izquierdo 0.9 rad hacia delante (+Z).
  bones.LeftUpperArm.rotation.x = 0.9;
  bones.LeftUpperArm.updateWorldMatrix(true, true);

  const lowerArm = new THREE.Vector3();
  bones.LeftLowerArm.getWorldPosition(lowerArm);
  // Disparo desde el frente, a la altura del antebrazo que se adelantó.
  const hit = shootAt(resolve, lowerArm, new THREE.Vector3(lowerArm.x, lowerArm.y, 4));
  assert.ok(hit, 'el antebrazo adelantado debe ser alcanzable');
  assert.equal(hit.zone, 'arm');
});

test('la hitbox sigue al cuerpo cuando se agacha (la cabeza baja con la cadera)', () => {
  const { bones, resolve } = buildOfficerSkeleton();
  bones.Hips.position.y -= 0.3;
  bones.Hips.updateWorldMatrix(true, true);

  // Centro de la cabeza (el origen del hueso Head está en la base del cráneo).
  const head = new THREE.Vector3();
  bones.Head.getWorldPosition(head);
  head.y += 0.1;
  const hit = shootAt(resolve, head, new THREE.Vector3(head.x, head.y, 4));
  assert.ok(hit);
  assert.equal(hit.zone, 'head');
});

test('un disparo al lado del cuerpo no acierta nada', () => {
  const { resolve } = buildOfficerSkeleton();
  assert.equal(shootAt(resolve, new THREE.Vector3(1.2, 1.0, 0), new THREE.Vector3(1.2, 1.0, 4)), null);
});

test('el margen de movimiento ayuda a acertar un blanco que se mueve, pero no lo agranda sin límite', () => {
  const { resolve } = buildOfficerSkeleton();
  // Punto justo fuera del torso (0.23 m del eje, cápsula de pecho radio 0.155 + margen).
  const outside = new THREE.Vector3(0.23, 1.15, 0);
  const from = new THREE.Vector3(0.23, 1.15, 4);
  assert.equal(shootAt(resolve, outside, from, OFFICER_FIREARM_HIT_PAD_M), null);
  const padded = shootAt(resolve, outside, from, officerHitPad(true, 6));
  assert.ok(padded, 'con margen de movimiento el torso debe aceptar el disparo');
  assert.ok(padded.zone === 'chest' || padded.zone === 'arm');
});
