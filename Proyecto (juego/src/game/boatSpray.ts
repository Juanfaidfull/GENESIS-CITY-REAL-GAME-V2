import * as THREE from 'three';
import { sampleWaterSurface, type WaterSample } from './water';
import type { BoatState } from './boat';

/**
 * Agua de verdad detrás del barco, en coordenadas del mundo:
 *  - Rooster tail: chorro de gotas que sale del espejo de popa y cae al agua.
 *  - Rociado de quillas: gotas laterales de los chines al planear.
 *  - Estela: espuma que se deja en dos bandas en V, se expande y se disuelve.
 * Cada gota que toca el agua suelta un pequeño salpicón de espuma.
 */

const MAX_DROPLETS = 140;
const MAX_FOAM = 200;
const GRAVITY = 14.0;
const _s: WaterSample = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (460.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform float uSoft;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d = dot(c, c);
    if (d > 1.0) discard;
    float a = mix(smoothstep(1.0, 0.25, d), smoothstep(1.0, 0.0, d), uSoft) * vAlpha;
    gl_FragColor = vec4(vColor, a);
  }
`;

function makeLayer(capacity: number, soft: number): {
  points: THREE.Points;
  pos: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  color: Float32Array;
  geo: THREE.BufferGeometry;
} {
  const pos = new Float32Array(capacity * 3);
  const size = new Float32Array(capacity);
  const alpha = new Float32Array(capacity);
  const color = new Float32Array(capacity * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSoft: { value: soft } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return { points, pos, size, alpha, color, geo };
}

export interface BoatSpray {
  /** Objeto en la escena (se agrega una vez, en coordenadas del mundo). */
  object: THREE.Object3D;
  update: (boat: BoatState, timeSec: number) => void;
  dispose: () => void;
}

export function createBoatSpray(): BoatSpray {
  const group = new THREE.Group();
  group.name = 'boat_spray_fx';

  const drops = makeLayer(MAX_DROPLETS, 0.0);
  const foam = makeLayer(MAX_FOAM, 1.0);
  group.add(foam.points, drops.points);

  // Estado de partículas (mundo)
  const dVel = new Float32Array(MAX_DROPLETS * 3);
  const dLife = new Float32Array(MAX_DROPLETS);
  const dMax = new Float32Array(MAX_DROPLETS);
  const dSize = new Float32Array(MAX_DROPLETS);
  let dCursor = 0;

  const fVel = new Float32Array(MAX_FOAM * 3);
  const fLife = new Float32Array(MAX_FOAM);
  const fMax = new Float32Array(MAX_FOAM);
  const fSize0 = new Float32Array(MAX_FOAM);
  const fSize1 = new Float32Array(MAX_FOAM);
  let fCursor = 0;

  let lastT = -1;
  let emitAcc = 0;
  let foamAcc = 0;
  let chineAcc = 0;

  // Número pseudoaleatorio determinista y barato
  let seed = 1337;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const rr = (a: number, b: number): number => a + (b - a) * rnd();

  const addDrop = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number) => {
    const i = dCursor;
    dCursor = (dCursor + 1) % MAX_DROPLETS;
    drops.pos[i * 3] = x;
    drops.pos[i * 3 + 1] = y;
    drops.pos[i * 3 + 2] = z;
    dVel[i * 3] = vx;
    dVel[i * 3 + 1] = vy;
    dVel[i * 3 + 2] = vz;
    dLife[i] = life;
    dMax[i] = life;
    dSize[i] = size;
  };

  const addFoam = (x: number, y: number, z: number, vx: number, vz: number, life: number, s0: number, s1: number) => {
    const i = fCursor;
    fCursor = (fCursor + 1) % MAX_FOAM;
    foam.pos[i * 3] = x;
    foam.pos[i * 3 + 1] = y;
    foam.pos[i * 3 + 2] = z;
    fVel[i * 3] = vx;
    fVel[i * 3 + 1] = 0;
    fVel[i * 3 + 2] = vz;
    fLife[i] = life;
    fMax[i] = life;
    fSize0[i] = s0;
    fSize1[i] = s1;
  };

  const update = (boat: BoatState, timeSec: number): void => {
    const dtRaw = lastT < 0 ? 1 / 60 : timeSec - lastT;
    lastT = timeSec;
    const dt = Math.min(0.05, Math.max(0.0, dtRaw));

    const cosY = Math.cos(boat.yaw);
    const sinY = Math.sin(boat.yaw);
    // local (lx, lz) -> mundo. Proa = -Z local, popa = +Z local.
    const toWorldX = (lx: number, lz: number) => boat.x + cosY * lx + sinY * lz;
    const toWorldZ = (lx: number, lz: number) => boat.z - sinY * lx + cosY * lz;
    const speed = Math.abs(boat.forwardSpeed);
    // Solo sale chorro de popa cuando el barco va de verdad rápido (no al subir, ni al frenar o estar casi parado).
    const active = !boat.sunk && !boat.airborne && speed > 4.5;
    const intensity = active ? Math.min(1, (speed - 4.5) / 9) : 0;

    // ----- Emisión -----
    if (intensity > 0.02) {
      // Rooster tail: chorro desde el espejo de popa.
      emitAcc += dt * 42 * intensity;
      while (emitAcc >= 1) {
        emitAcc -= 1;
        const lx = rr(-0.55, 0.55);
        const lz = 3.05 + rr(-0.1, 0.12);
        const x = toWorldX(lx, lz);
        const z = toWorldZ(lx, lz);
        const back = 1.5 + speed * 0.22 + rr(0, 1.6);
        const up = 3.6 + speed * 0.16 + rr(0, 2.4);
        const lat = rr(-1.2, 1.2);
        // dirección "atrás" = +Z local -> mundo
        const bx = toWorldX(0, 1) - boat.x;
        const bz = toWorldZ(0, 1) - boat.z;
        const side = toWorldX(1, 0) - boat.x;
        const sideZ = toWorldZ(1, 0) - boat.z;
        const vx = bx * back + side * lat;
        const vz = bz * back + sideZ * lat;
        addDrop(x, boat.y + 0.15, z, vx, up, vz, 0.9 + rr(0, 0.7), 0.11 + rr(0, 0.12) + intensity * 0.06);
      }

      // Rociado de quillas (chines): gotas laterales al planear.
      if (speed > 6) {
        chineAcc += dt * 24 * intensity;
        while (chineAcc >= 1) {
          chineAcc -= 1;
          const side = rnd() < 0.5 ? -1 : 1;
          const lx = side * rr(0.95, 1.2);
          const lz = rr(0.0, 2.0);
          const x = toWorldX(lx, lz);
          const z = toWorldZ(lx, lz);
          const outX = toWorldX(side, 0) - boat.x;
          const outZ = toWorldZ(side, 0) - boat.z;
          const sp = rr(2.0, 4.2) * (0.6 + intensity * 0.6);
          const bx = toWorldX(0, 1) - boat.x;
          const bz = toWorldZ(0, 1) - boat.z;
          const back = speed * 0.18;
          addDrop(
            x,
            boat.y + 0.05,
            z,
            outX * sp + bx * back,
            rr(1.6, 3.6),
            outZ * sp + bz * back,
            0.6 + rr(0, 0.5),
            0.08 + rr(0, 0.08)
          );
        }
      }

      // Estela: espuma en dos bandas en V que quedan atrás y se expanden.
      foamAcc += dt * 36 * intensity;
      while (foamAcc >= 1) {
        foamAcc -= 1;
        const side = rnd() < 0.5 ? -1 : 1;
        const lx = side * rr(0.75, 1.0);
        const lz = 2.55 + rr(0, 0.25);
        const x = toWorldX(lx, lz);
        const z = toWorldZ(lx, lz);
        const outX = toWorldX(side, 0) - boat.x;
        const outZ = toWorldZ(side, 0) - boat.z;
        const spread = 0.75 + rr(0, 0.35);
        const life = 2.2 + rr(0, 1.4);
        addFoam(x, 0, z, outX * spread, outZ * spread, life, 0.5 + rr(0, 0.25), 2.1 + rr(0, 0.9));
      }
    }

    // ----- Simulación gotas -----
    const hitFoamSpots: Array<[number, number, number]> = [];
    for (let i = 0; i < MAX_DROPLETS; i++) {
      if (dLife[i] <= 0) {
        drops.alpha[i] = 0;
        drops.size[i] = 0;
        continue;
      }
      dLife[i] -= dt;
      dVel[i * 3 + 1] -= GRAVITY * dt;
      const x = (drops.pos[i * 3] += dVel[i * 3] * dt);
      const y = (drops.pos[i * 3 + 1] += dVel[i * 3 + 1] * dt);
      const z = (drops.pos[i * 3 + 2] += dVel[i * 3 + 2] * dt);
      sampleWaterSurface(x, z, timeSec, _s);
      if (y <= _s.y + 0.02 && dVel[i * 3 + 1] < 0) {
        // Impacto: la gota se disuelve y suelta un poco de espuma.
        hitFoamSpots.push([x, _s.y + 0.03, z]);
        dLife[i] = 0;
        drops.alpha[i] = 0;
        drops.size[i] = 0;
        continue;
      }
      const k = Math.max(0, dLife[i] / dMax[i]);
      drops.alpha[i] = Math.min(1, k * 1.6) * 0.9;
      drops.size[i] = dSize[i] * (0.7 + 0.3 * k);
      drops.color[i * 3] = 0.93;
      drops.color[i * 3 + 1] = 0.98;
      drops.color[i * 3 + 2] = 1.0;
    }
    for (const [sx, sy, sz] of hitFoamSpots) {
      for (let j = 0; j < 2; j++) {
        addFoam(sx, sy, sz, rr(-0.8, 0.8), rr(-0.8, 0.8), 0.9 + rr(0, 0.5), 0.35, 1.1 + rr(0, 0.5));
      }
    }

    // ----- Simulación espuma -----
    for (let i = 0; i < MAX_FOAM; i++) {
      if (fLife[i] <= 0) {
        foam.alpha[i] = 0;
        foam.size[i] = 0;
        continue;
      }
      fLife[i] -= dt;
      const x = (foam.pos[i * 3] += fVel[i * 3] * dt);
      const z = (foam.pos[i * 3 + 2] += fVel[i * 3 + 2] * dt);
      // La espuma se queda sobre el agua (sigue la ola).
      sampleWaterSurface(x, z, timeSec, _s);
      foam.pos[i * 3 + 1] = _s.y + 0.035;
      // frenado suave: la espuma se frena al expandirse
      fVel[i * 3] *= Math.exp(-1.6 * dt);
      fVel[i * 3 + 2] *= Math.exp(-1.6 * dt);
      const life01 = Math.max(0, fLife[i] / fMax[i]); // 1 -> 0
      const grow = 1 - life01; // 0 -> 1
      foam.size[i] = fSize0[i] + (fSize1[i] - fSize0[i]) * grow;
      foam.alpha[i] = Math.min(1, life01 * 1.4) * 0.55;
      foam.color[i * 3] = 0.95;
      foam.color[i * 3 + 1] = 0.98;
      foam.color[i * 3 + 2] = 1.0;
    }

    // Subir a la GPU
    drops.geo.attributes.position.needsUpdate = true;
    drops.geo.attributes.aSize.needsUpdate = true;
    drops.geo.attributes.aAlpha.needsUpdate = true;
    drops.geo.attributes.aColor.needsUpdate = true;
    foam.geo.attributes.position.needsUpdate = true;
    foam.geo.attributes.aSize.needsUpdate = true;
    foam.geo.attributes.aAlpha.needsUpdate = true;
    foam.geo.attributes.aColor.needsUpdate = true;
  };

  const dispose = (): void => {
    drops.geo.dispose();
    foam.geo.dispose();
    (drops.points.material as THREE.Material).dispose();
    (foam.points.material as THREE.Material).dispose();
  };

  return { object: group, update, dispose };
}
