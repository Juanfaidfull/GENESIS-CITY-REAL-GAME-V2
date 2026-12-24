import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveCarPair } from './physics';
import { createPoliceCarState } from './police';
import { computeTightHeliCollisionBox } from './helicopter';

// Separación SAT entre dos cajas orientadas (mismas convenciones que carAxes: f=(-sin,-cos), r=(cos,-sin))
function overlapsSAT(ax: number, az: number, ayaw: number, ahw: number, ahl: number,
                     bx: number, bz: number, byaw: number, bhw: number, bhl: number): boolean {
  const axes = [
    [-Math.sin(ayaw), -Math.cos(ayaw)], [Math.cos(ayaw), -Math.sin(ayaw)],
    [-Math.sin(byaw), -Math.cos(byaw)], [Math.cos(byaw), -Math.sin(byaw)],
  ];
  const dx = bx - ax, dz = bz - az;
  for (const [nx, nz] of axes) {
    const ra = ahl * Math.abs(-Math.sin(ayaw) * nx + -Math.cos(ayaw) * nz) + ahw * Math.abs(Math.cos(ayaw) * nx + -Math.sin(ayaw) * nz);
    const rb = bhl * Math.abs(-Math.sin(byaw) * nx + -Math.cos(byaw) * nz) + bhw * Math.abs(Math.cos(byaw) * nx + -Math.sin(byaw) * nz);
    if (Math.abs(dx * nx + dz * nz) >= ra + rb - 1e-3) return false; // eje separador
  }
  return true;
}

test('car bumping a helicopter ends outside its body for many headings', () => {
  for (const heliYaw of [0, 0.7, 1.6, 2.5, 3.14]) {
    for (let ang = 0; ang < 360; ang += 30) {
      const hX = 10, hZ = -5;
      const proxy = createPoliceCarState(hX, hZ, heliYaw);
      proxy.y = 0; proxy.bodyHalfW = 1.2; proxy.bodyHalfL = 3.0;
      const a = (ang * Math.PI) / 180;
      const car = createPoliceCarState(hX + 4 * Math.cos(a), hZ + 4 * Math.sin(a), 0);
      car.vx = -15 * Math.cos(a); car.vz = -15 * Math.sin(a);
      resolveCarPair(car, proxy, 1, 1000);
      const ov = overlapsSAT(car.x, car.z, car.yaw, 1.02, 2.2, proxy.x, proxy.z, heliYaw, 1.2, 3.0);
      assert.equal(ov, false, `still overlapping heliYaw=${heliYaw} ang=${ang} carYaw=${car.yaw}`);
    }
  }
});

test('tight helicopter collision box trims elevated tail boom and wide flare so cars can pull close', () => {
  // Matches real low_poly_helicopter.glb scaled bounds (~2.76m wide, 9.2m long)
  const raw = { minX: -1.38, maxX: 1.38, minY: 0, maxY: 3.4, minZ: -3.6, maxZ: 5.6 };
  const tight = computeTightHeliCollisionBox(raw);
  const tightW = tight.maxX - tight.minX;
  const tightL = tight.maxZ - tight.minZ;
  assert.ok(tightW < 2.2, `Expected tight cabin width < 2.2m, got ${tightW}`);
  assert.ok(tightL < 4.3, `Expected tight cabin length < 4.3m (trimming tail), got ${tightL}`);
  assert.ok(tight.minZ > raw.minZ && tight.maxZ < raw.maxZ - 4.0);
});
