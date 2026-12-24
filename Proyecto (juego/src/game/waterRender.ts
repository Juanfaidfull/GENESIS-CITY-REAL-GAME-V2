import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TextureBundle } from './textures';
import type { StaticBox } from './types';
import {
  GERSTNER_WAVES,
  MAX_WATER_RIPPLES,
  RIVER_BOUNDS,
  WATER_RIPPLE_LIFETIME,
  WATER_RIPPLE_SPEED,
  createWaterRipplePool,
  getRiverBedY,
  getRiverTideOffset,
  pushWaterRipple,
  resolveBuoyPair,
  sampleWaterSurface,
  stepBuoyantBody,
  stepWaterRipples,
  type BuoyancySamplePoint,
  type BuoyantBodyState,
  type WaterRipple,
  type WaterSample,
} from './water';

export interface HarborBuoyEntry {
  mesh: THREE.Group;
  beaconMat?: THREE.MeshBasicMaterial;
  beaconPhase: number;
  body: BuoyantBodyState;
  probes: readonly BuoyancySamplePoint[];
}

export interface HarborBuildResult {
  staticBoxes: StaticBox[];
  ripples: WaterRipple[];
  buoys: HarborBuoyEntry[];
  /** Call every frame with simulation dt and cumulative vfxTime. */
  update: (dt: number, timeSec: number) => void;
  /** Spawns expanding ripple + white/aqua splash droplet plume on the water surface. */
  spawnSplash: (x: number, z: number, strength?: number, dropletCount?: number) => void;
  dispose: () => void;
}

interface SplashDrop {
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
  isAqua: boolean;
}

const MAX_SPLASH_DROPS = 112;

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _waterSample: WaterSample = { y: 0, nx: 0, ny: 1, nz: 0, foam: 0 };

/**
 * Generates a perfectly seamless 256×256 tileable tangent-space water normal map
 * using periodic multi-octave directional ripples (zero external downloads, ultra fast).
 */
function createWaterNormalMapTexture(): THREE.DataTexture {
  const size = 256;
  const heights = new Float32Array(size * size);

  const octaves: Array<[number, number, number, number]> = [
    [2, 1, 0.45, 0.2],
    [-1, 3, 0.36, 1.1],
    [3, 2, 0.28, 2.4],
    [-4, 2, 0.22, 0.7],
    [2, -5, 0.18, 1.9],
    [5, 4, 0.14, 3.1],
    [-6, -3, 0.11, 0.4],
    [4, -7, 0.09, 2.6],
    [7, 6, 0.075, 1.3],
    [-8, 5, 0.06, 4.0],
    [9, -8, 0.048, 0.9],
    [-11, 9, 0.036, 2.2],
    [13, 10, 0.028, 3.5],
    [-14, -12, 0.022, 1.7],
  ];

  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0;
      for (let k = 0; k < octaves.length; k++) {
        const [fx, fy, amp, phase] = octaves[k];
        const a = twoPi * (u * fx + v * fy) + phase;
        h += Math.sin(a) * amp;
        // Subtle sharp capillary ridge harmonic for authentic sunlight sparkle
        h += Math.cos(a * 2.0 + phase * 0.5) * amp * 0.2;
      }
      heights[y * size + x] = h;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 5.2;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round((nx * invLen * 0.5 + 0.5) * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * invLen * 0.5 + 0.5) * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * invLen * 0.5 + 0.5) * 255)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a seamless 256×256 tileable Voronoi cellular foam & underwater caustics map.
 * R = crisp lacy foam web, G = bright caustic light filaments, B = soft foam patch noise.
 */
function createFoamCausticsTexture(): THREE.DataTexture {
  const size = 256;
  const cells = 6; // wrapping Voronoi grid
  const pts: Array<[number, number]> = [];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      pts.push([cx + 0.14 + rand() * 0.72, cy + 0.14 + rand() * 0.72]);
    }
  }

  // Secondary finer cell layer for lacy breakup
  const fineCells = 11;
  const finePts: Array<[number, number]> = [];
  for (let cy = 0; cy < fineCells; cy++) {
    for (let cx = 0; cx < fineCells; cx++) {
      finePts.push([cx + 0.15 + rand() * 0.7, cy + 0.15 + rand() * 0.7]);
    }
  }

  const voronoiEdge = (u: number, v: number, grid: number, list: Array<[number, number]>): number => {
    const gx = u * grid;
    const gy = v * grid;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    let d1 = 99;
    let d2 = 99;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const cx = ((ix + ox) % grid + grid) % grid;
        const cy = ((iy + oy) % grid + grid) % grid;
        const p = list[cy * grid + cx];
        const px = p[0] + (ix + ox - cx);
        const py = p[1] + (iy + oy - cy);
        const dx = px - gx;
        const dy = py - gy;
        const d = Math.hypot(dx, dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    return d2 - d1;
  };

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const e1 = voronoiEdge(u, v, cells, pts);
      const e2 = voronoiEdge(u + 0.37, v + 0.61, fineCells, finePts);

      // Crisp lacy foam edge along cell boundaries
      const lace1 = Math.max(0, 1 - e1 / 0.18);
      const lace2 = Math.max(0, 1 - e2 / 0.24);
      const foamWeb = Math.min(1, Math.pow(lace1, 1.35) * 0.8 + Math.pow(lace2, 1.6) * 0.55);

      // Caustics: sharp luminous web on riverbed
      const caust = Math.min(1, Math.pow(Math.max(0, 1 - e1 / 0.14), 2.2) + Math.pow(Math.max(0, 1 - e2 / 0.19), 2.5) * 0.45);

      // Soft organic breakup noise
      const patch =
        0.5 +
        0.28 * Math.sin(Math.PI * 2 * (u * 3 + v * 2)) +
        0.22 * Math.cos(Math.PI * 2 * (u * -4 + v * 5 + 0.3));

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(foamWeb * 255);
      data[idx + 1] = Math.round(caust * 255);
      data[idx + 2] = Math.round(Math.max(0, Math.min(1, patch)) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Natural sandy pebble riverbed texture visible clearly through the transparent shallow water. */
function createRiverbedTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3c5556';
  ctx.fillRect(0, 0, size, size);

  let seed = 4201;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Sandy silt patches
  for (let i = 0; i < 65; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 14 + rand() * 34;
    const tone = rand();
    ctx.fillStyle = tone > 0.55 ? 'rgba(130, 128, 98, 0.25)' : 'rgba(22, 48, 56, 0.30)';
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // Scattered smooth river pebbles
  for (let i = 0; i < 180; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rw = 2 + rand() * 5.5;
    const rh = 1.6 + rand() * 4.2;
    const shade = 52 + Math.floor(rand() * 72);
    ctx.fillStyle = `rgb(${shade + 10}, ${shade + 8}, ${shade - 4})`;
    ctx.beginPath();
    ctx.ellipse(px, py, rw, rh, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 26);
  tex.needsUpdate = true;
  return tex;
}

function createPuertoSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f2738';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.fillStyle = '#0ea5c6';
  ctx.fillRect(14, 96, 484, 18);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PUERTO • RÍO', 256, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeWoodPlankTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#755336';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const rowH = 256 / rows;
  for (let i = 0; i < rows; i++) {
    const shade = (i % 3) * 10 - 10;
    const r = Math.max(0, Math.min(255, 118 + shade + Math.sin(i * 2.1) * 8));
    const g = Math.max(0, Math.min(255, 84 + shade * 0.7 + Math.cos(i * 1.4) * 5));
    const b = Math.max(0, Math.min(255, 56 + shade * 0.5));
    ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    ctx.fillRect(0, i * rowH + 2, 256, rowH - 3);
    ctx.fillStyle = '#332216';
    ctx.fillRect(0, i * rowH, 256, 2.5);
    ctx.fillStyle = 'rgba(42,26,14,0.22)';
    ctx.fillRect(0, i * rowH + rowH * 0.35, 256, 2);
    ctx.fillRect(0, i * rowH + rowH * 0.68, 256, 1.5);
    ctx.fillStyle = '#2e2e33';
    const nx = i % 2 === 0 ? 18 : 138;
    ctx.fillRect(nx, i * rowH + rowH * 0.3, 3, 3);
    ctx.fillRect(nx, i * rowH + rowH * 0.7, 3, 3);
    ctx.fillRect(nx + 108, i * rowH + rowH * 0.3, 3, 3);
    ctx.fillRect(nx + 108, i * rowH + rowH * 0.7, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.needsUpdate = true;
  return tex;
}

function makeLaunchRampTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8e98a1';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = '#6c757e';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = '#aeb8c0';
    ctx.fillRect(0, y + 4, 256, 2);
  }
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(18, 56, 58, 0.62)');
  grad.addColorStop(0.55, 'rgba(20, 52, 58, 0.14)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#e5a41e';
  ctx.fillRect(0, 120, 256, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function mergeStaticGroup(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  const toLocal = group.matrixWorld.clone().invert();
  const buckets = new Map<string, THREE.Mesh[]>();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || (m.material as THREE.Material).transparent) return;
    const key = `${(m.material as THREE.Material).uuid}|${m.castShadow}|${m.receiveShadow}`;
    const list = buckets.get(key);
    if (list) list.push(m);
    else buckets.set(key, [m]);
  });
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => {
      const g = m.geometry.clone();
      g.applyMatrix4(toLocal.clone().multiply(m.matrixWorld));
      return g.index ? g.toNonIndexed() : g;
    });
    const hasUv = geos.every((g) => Boolean(g.getAttribute('uv')));
    if (!hasUv) {
      geos.forEach((g) => {
        if (g.getAttribute('uv')) g.deleteAttribute('uv');
      });
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mat = list[0].material;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    for (const m of list) m.removeFromParent();
    group.add(mesh);
  }
}

/**
 * Truly transparent, textured, depth-absorbing animated river water shader.
 * Replaces flat opaque gelatin facets with:
 *   - Smooth analytical Gerstner wave normals (zero stair-step aliasing!)
 *   - Dual scrolling procedural tangent-space micro-ripple normal maps
 *   - Analytical Beer-Lambert optical water depth transparency (shows deep riverbed, pilings & ramp!)
 *   - Lacy procedural Voronoi seafoam on shores, crests, and splash ripples
 *   - Crisp Fresnel sky reflection & sparkling sunlit glints
 */
function buildWaterShaderMaterial(
  ripplesUniform: THREE.Vector4[],
  normalMapTex: THREE.DataTexture,
  foamCausticsTex: THREE.DataTexture,
  fogColor: THREE.Color,
  fogDensity: number
): THREE.ShaderMaterial {
  const waveDirs = GERSTNER_WAVES.map((w) => new THREE.Vector2(w.dirX, w.dirZ));
  const waveParams = GERSTNER_WAVES.map(
    (w) => new THREE.Vector4(w.amplitude, w.wavelength, w.steepness, w.speed)
  );

  const vertexShader = /* glsl */ `
    uniform float uTime;
    uniform float uTide;
    uniform vec2 uWaveDirs[4];
    uniform vec4 uWaveParams[4];
    uniform vec4 uRipples[${MAX_WATER_RIPPLES}];
    uniform vec4 uBounds; // minX, maxX, minZ, maxZ
    uniform float uSurfaceY;
    uniform float uRippleLife;
    uniform float uRippleSpeed;

    varying vec3 vWorldPos;
    varying vec3 vSmoothNormal;
    varying float vWaveHeight;
    varying float vFoam;
    varying float vEdgeDist;
    varying float vRippleFoam;
    varying float vFogDepth;

    void main() {
      vec4 worldBase = modelMatrix * vec4(position, 1.0);
      float x = worldBase.x;
      float z = worldBase.z;

      float dxEdge = min(x - uBounds.x, uBounds.y - x);
      float dzEdge = min(z - uBounds.z, uBounds.w - z);
      float edgeDist = max(0.0, min(dxEdge, dzEdge));
      float edgeFactor = mix(0.32, 1.0, smoothstep(0.0, 3.6, edgeDist));

      // Gently calm swell directly under the timber pier footprint so crests stay beneath planks
      float pdx = max(0.0, max(64.0 - x, x - 82.0));
      float pdz = max(0.0, max(9.8 - z, z - 39.2));
      float pDist = length(vec2(pdx, pdz));
      float pierCalm = mix(0.28, 1.0, smoothstep(0.0, 3.5, pDist));
      edgeFactor = min(edgeFactor, pierCalm);

      vec3 disp = vec3(0.0);
      float dxd = 0.0;
      float dzd = 0.0;
      float foam = 0.0;

      for (int i = 0; i < 4; i++) {
        vec2 dir = uWaveDirs[i];
        float amp = uWaveParams[i].x * edgeFactor;
        float wl = uWaveParams[i].y;
        float steep = uWaveParams[i].z;
        float spd = uWaveParams[i].w;
        float k = 6.2831853 / wl;
        float phase = k * (dir.x * x + dir.y * z) - spd * uTime * k * 1.45;
        float s = sin(phase);
        float c = cos(phase);
        float horiz = steep * amp * 0.72;
        disp.x += dir.x * horiz * c;
        disp.z += dir.y * horiz * c;
        disp.y += amp * s;
        float slope = k * amp * c;
        dxd += dir.x * slope;
        dzd += dir.y * slope;
        if (s > 0.30) {
          foam += (s - 0.30) * (uWaveParams[i].x / 0.25);
        }
      }

      // Dynamic expanding splash/wake ripple rings
      float ripSum = 0.0;
      float ripSlope = 0.0;
      for (int i = 0; i < ${MAX_WATER_RIPPLES}; i++) {
        vec4 rp = uRipples[i];
        float age = rp.z;
        float strength = rp.w;
        if (strength > 0.001 && age < uRippleLife) {
          float dist = length(vec2(x, z) - rp.xy);
          if (dist < 15.0) {
            float front = age * uRippleSpeed;
            float delta = dist - front;
            float env = exp(-(delta * delta) * 0.95);
            float lifeFade = max(0.0, 1.0 - age / uRippleLife);
            ripSum += sin(delta * 4.4) * env * lifeFade * strength * 0.17;
            ripSlope += abs(cos(delta * 4.4)) * env * lifeFade * strength;
          }
        }
      }
      disp.y += ripSum * edgeFactor;

      vec3 worldPos = vec3(x + disp.x, uSurfaceY + uTide + disp.y, z + disp.z);
      vWorldPos = worldPos;
      vSmoothNormal = normalize(vec3(-dxd, 1.0, -dzd));
      vWaveHeight = disp.y;
      vFoam = clamp(foam * 0.58, 0.0, 1.0);
      vRippleFoam = clamp(ripSlope * 0.85, 0.0, 1.0);
      vEdgeDist = edgeDist;

      vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
      vFogDepth = -mvPos.z;
      gl_Position = projectionMatrix * mvPos;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform sampler2D uNormalMap;
    uniform sampler2D uFoamTex;
    uniform vec3 uSunDir;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    uniform vec4 uBounds;
    uniform float uBedY;

    varying vec3 vWorldPos;
    varying vec3 vSmoothNormal;
    varying float vWaveHeight;
    varying float vFoam;
    varying float vEdgeDist;
    varying float vRippleFoam;
    varying float vFogDepth;

    // Matches CPU getRiverBedY(x, z) so optical depth & transparency match the real bottom
    float sampleBedDepth(float x, float z) {
      float t = clamp(vEdgeDist / 10.5, 0.0, 1.0);
      float s = t * t * (3.0 - 2.0 * t);
      float bed = mix(-1.25, uBedY, s);
      // Boat launch ramp shallow zone (x=60..78, z=-6..+4)
      if (z > -6.5 && z < 4.5 && x < 79.0) {
        float rt = clamp((x - 60.0) / 18.0, 0.0, 1.0);
        float rampY = mix(1.45, -0.55, rt);
        bed = max(bed, rampY);
      }
      return max(0.02, vWorldPos.y - bed);
    }

    void main() {
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 L = normalize(uSunDir);

      // Two crossed scrolling micro-ripple normal layers moving North with the river current
      vec2 uv1 = vWorldPos.xz * 0.095 + vec2(0.0, uTime * 0.145);
      vec2 uv2 = vWorldPos.xz * 0.165 + vec2(uTime * 0.055, uTime * 0.215);
      vec2 uv3 = vWorldPos.xz * 0.048 + vec2(-uTime * 0.022, uTime * 0.088);

      vec3 n1 = texture2D(uNormalMap, uv1).rgb * 2.0 - 1.0;
      vec3 n2 = texture2D(uNormalMap, uv2).rgb * 2.0 - 1.0;
      vec3 n3 = texture2D(uNormalMap, uv3).rgb * 2.0 - 1.0;

      // Blend macro wave slope with fine crisp rolling ripples (kills smooth gelatin completely!)
      float distFade = 1.0 - smoothstep(35.0, 145.0, vFogDepth);
      float ripWeight = mix(0.24, 0.58, distFade);
      vec2 detailXZ = (n1.xy * 0.48 + n2.xy * 0.34 + n3.xy * 0.36) * ripWeight;
      vec3 N = normalize(vec3(vSmoothNormal.x + detailXZ.x, vSmoothNormal.y, vSmoothNormal.z + detailXZ.y));

      // Analytical Beer-Lambert optical water depth -> genuine shallow clarity & deep ocean mood!
      float depth = sampleBedDepth(vWorldPos.x, vWorldPos.z);
      float shallowT = clamp(depth / 1.4, 0.0, 1.0);
      float deepT = clamp((depth - 0.6) / 3.9, 0.0, 1.0);

      vec3 shallowCol = vec3(0.14, 0.69, 0.72); // crystal tropical aqua on ramp/sandbar
      vec3 midCol     = vec3(0.06, 0.44, 0.58); // rich emerald-teal river body
      vec3 deepCol    = vec3(0.03, 0.19, 0.36); // deep moody cobalt canyon center
      vec3 crestGlow  = vec3(0.20, 0.84, 0.82); // sunlit subsurface glow through wave crests
      vec3 skyRefl    = vec3(0.76, 0.85, 0.93);
      vec3 foamCol    = vec3(0.94, 0.98, 1.00);

      vec3 waterCol = mix(shallowCol, midCol, smoothstep(0.0, 1.0, shallowT));
      waterCol = mix(waterCol, deepCol, smoothstep(0.0, 1.0, deepT));

      float ndl = max(dot(N, L), 0.0);
      waterCol *= 0.60 + 0.52 * ndl;

      // Subsurface turquoise transmission right through raised wave peaks
      float crestSub = smoothstep(0.06, 0.46, vWaveHeight) * (0.35 + 0.65 * (1.0 - max(dot(V, L), 0.0)));
      waterCol = mix(waterCol, crestGlow, crestSub * 0.48);

      // Fresnel sky reflection + subtle ripple glint
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
      fresnel = clamp(0.08 + fresnel * 0.72, 0.0, 0.78);
      vec3 col = mix(waterCol, skyRefl, fresnel * 0.64);

      // Dual-lobe sun specular sparkle (broad sheen + razor crisp glistening sun flecks!)
      vec3 H = normalize(L + V);
      float ndh = max(dot(N, H), 0.0);
      float specBroad = pow(ndh, 36.0) * 0.38;
      float specSparkle = pow(ndh, 240.0) * 1.45;
      col += vec3(1.0, 0.96, 0.85) * (specBroad + specSparkle);

      // Lacy procedural Voronoi seafoam (zero blurry blobs!)
      vec2 fuv1 = vWorldPos.xz * 0.22 + vec2(0.0, uTime * 0.11);
      vec2 fuv2 = vWorldPos.xz * 0.13 + vec2(uTime * 0.04, uTime * 0.17);
      vec3 ft1 = texture2D(uFoamTex, fuv1).rgb;
      vec3 ft2 = texture2D(uFoamTex, fuv2).rgb;
      float lace = clamp(ft1.r * 0.68 + ft2.r * 0.48, 0.0, 1.0);
      float breakup = smoothstep(0.28, 0.82, ft1.b * 0.6 + ft2.b * 0.5);

      // Shoreline foam lapping against seawalls & boat ramp shallow lip
      float shoreBand = 1.0 - smoothstep(0.08, 1.9 + 0.5 * sin(uTime * 2.4 + vWorldPos.z * 0.55), min(vEdgeDist, depth * 1.4));
      float shoreFoam = shoreBand * (0.35 + 0.75 * lace) * 0.9;

      // Wind-blown whitecap foam on steep crests + expanding ripple rings
      float crestFoam = smoothstep(0.22, 0.70, vFoam + vRippleFoam * 0.7) * (0.3 + 0.85 * lace) * breakup * 0.92;

      // Subtle drifting foam threads pulled along the North river current
      float threadMask = smoothstep(0.76, 0.95, sin(vWorldPos.x * 0.85 + n3.x * 2.4)) * smoothstep(0.2, 0.85, ft2.r);
      float currentFoam = threadMask * 0.20 * smoothstep(0.4, 2.2, depth);

      float totalFoam = clamp(max(shoreFoam, crestFoam) + currentFoam, 0.0, 0.95);
      col = mix(col, foamCol, totalFoam);

      // True depth-based transparency! Crystal clear in shallows, rich moody translucent blue in deep trench
      float baseAlpha = mix(0.28, 0.82, smoothstep(0.05, 3.6, depth));
      // Grazing Fresnel reflections and whitecap foam turn naturally more opaque like real water
      float alpha = clamp(max(baseAlpha, totalFoam * 0.94) + fresnel * 0.16, 0.26, 0.94);

      // Exponential squared fog matching scene.fog
      float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

      gl_FragColor = vec4(col, alpha);
    }
  `;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTide: { value: 0 },
      uNormalMap: { value: normalMapTex },
      uFoamTex: { value: foamCausticsTex },
      uWaveDirs: { value: waveDirs },
      uWaveParams: { value: waveParams },
      uRipples: { value: ripplesUniform },
      uBounds: {
        value: new THREE.Vector4(
          RIVER_BOUNDS.minX,
          RIVER_BOUNDS.maxX,
          RIVER_BOUNDS.minZ,
          RIVER_BOUNDS.maxZ
        ),
      },
      uSurfaceY: { value: RIVER_BOUNDS.surfaceY },
      uBedY: { value: RIVER_BOUNDS.bedY },
      uRippleLife: { value: WATER_RIPPLE_LIFETIME },
      uRippleSpeed: { value: WATER_RIPPLE_SPEED },
      uSunDir: { value: new THREE.Vector3(48, 62, 34).normalize() },
      uFogColor: { value: fogColor.clone() },
      uFogDensity: { value: fogDensity },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function createChannelBuoyMesh(colorHex: number): { group: THREE.Group; beaconMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.45,
    metalness: 0.25,
    flatShading: true,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.55,
    metalness: 0.1,
    flatShading: true,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.72,
    metalness: 0.6,
    flatShading: true,
  });

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 0.46, 8), bodyMat);
  collar.position.y = 0.02;
  group.add(collar);

  const bumper = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.11, 8), steelMat);
  bumper.position.y = 0.06;
  group.add(bumper);

  // Subtle submerged keel skirt visible right through the transparent water!
  const keel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.22, 0.9, 6), steelMat);
  keel.position.y = -0.62;
  group.add(keel);

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.5, 1.35, 6), bodyMat);
  tower.position.y = 0.88;
  group.add(tower);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.41, 0.24, 6), whiteMat);
  stripe.position.y = 0.72;
  group.add(stripe);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 6), steelMat);
  cap.position.y = 1.62;
  group.add(cap);

  const beaconMat = new THREE.MeshBasicMaterial({ color: colorHex });
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), beaconMat);
  beacon.position.y = 1.82;
  group.add(beacon);

  return { group, beaconMat };
}

function createFloatingCrateMesh(): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xa47148,
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const core = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.92, 1.12), woodMat);
  group.add(core);
  const railGeo = new THREE.BoxGeometry(1.18, 0.12, 1.18);
  const topRail = new THREE.Mesh(railGeo, trimMat);
  topRail.position.y = 0.42;
  const botRail = new THREE.Mesh(railGeo, trimMat);
  botRail.position.y = -0.42;
  group.add(topRail, botRail);
  return group;
}

function createFloatingBarrelMesh(): THREE.Group {
  const group = new THREE.Group();
  const drumMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.45,
    metalness: 0.35,
    flatShading: true,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
    metalness: 0.15,
    flatShading: true,
  });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.05, 8), drumMat);
  drum.rotation.z = Math.PI * 0.5;
  group.add(drum);
  for (const sx of [-0.28, 0.28]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 8), bandMat);
    band.rotation.z = Math.PI * 0.5;
    band.position.x = sx;
    group.add(band);
  }
  return group;
}

/**
 * Builds the deep 4.7m Harbor & River (`Puerto` / `Río del Puerto`) with sculpted
 * sloped sandy riverbed, dancing underwater caustics, submerged boulders & pier pilings,
 * extended boat launch ramp, live buoyant buoys, crisp textured transparent water,
 * and pooled splash droplets.
 */
export function buildHarborAndRiver(
  scene: THREE.Scene,
  tex: TextureBundle,
  isMobile: boolean
): HarborBuildResult {
  const staticBoxes: StaticBox[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const harborGroup = new THREE.Group();
  harborGroup.name = 'harbor-and-river';

  const ripples = createWaterRipplePool(MAX_WATER_RIPPLES);
  const ripplesUniform: THREE.Vector4[] = ripples.map(() => new THREE.Vector4(0, -9999, 99, 0));

  const fogObj = scene.fog as THREE.FogExp2 | null;
  const fogColor = fogObj ? fogObj.color : new THREE.Color(0xcad7e3);
  const fogDensity = fogObj ? fogObj.density : 0.0036;

  // Procedural seamless water maps (zero downloads, ultra lightweight!)
  const normalMapTex = createWaterNormalMapTexture();
  const foamCausticsTex = createFoamCausticsTexture();
  const riverbedTex = createRiverbedTexture();
  disposableTex.push(normalMapTex, foamCausticsTex, riverbedTex);

  // Materials
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xc2c8ce,
    map: tex.kenney.lightGrid,
    roughness: 0.88,
    metalness: 0.04,
  });
  const wetStoneMat = new THREE.MeshStandardMaterial({
    color: 0x35474e,
    roughness: 0.72,
    metalness: 0.08,
    flatShading: true,
  });
  const underwaterWallMat = new THREE.MeshStandardMaterial({
    color: 0x1b3740,
    roughness: 0.9,
    metalness: 0.02,
  });
  const curbYellowMat = new THREE.MeshStandardMaterial({
    color: 0xdca019,
    roughness: 0.72,
    metalness: 0.1,
    flatShading: true,
  });
  const riverbedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: riverbedTex,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
  });
  const woodTex = makeWoodPlankTexture();
  disposableTex.push(woodTex);
  const pierDeckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const pilingMat = new THREE.MeshStandardMaterial({
    color: 0x4b3625,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a3138,
    roughness: 0.62,
    metalness: 0.72,
    flatShading: true,
  });
  const redRingMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.45,
    metalness: 0.08,
    flatShading: true,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
    metalness: 0.05,
    flatShading: true,
  });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
  const signTex = createPuertoSignTexture();
  disposableTex.push(signTex);
  const signFaceMat = new THREE.MeshBasicMaterial({ map: signTex });
  const launchTex = makeLaunchRampTexture();
  disposableTex.push(launchTex);
  const launchRampMat = new THREE.MeshStandardMaterial({
    map: launchTex,
    roughness: 0.85,
    metalness: 0.04,
  });
  const cargoCrateMat = new THREE.MeshStandardMaterial({
    color: 0x9a673e,
    roughness: 0.88,
    metalness: 0.03,
    flatShading: true,
  });
  const drumBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.48,
    metalness: 0.35,
    flatShading: true,
  });
  const drumRedMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.48,
    metalness: 0.35,
    flatShading: true,
  });

  disposableMats.push(
    concreteMat,
    wetStoneMat,
    underwaterWallMat,
    curbYellowMat,
    riverbedMat,
    pierDeckMat,
    pilingMat,
    ironMat,
    redRingMat,
    whiteMat,
    lampGlowMat,
    signFaceMat,
    launchRampMat,
    cargoCrateMat,
    drumBlueMat,
    drumRedMat
  );

  const addBox = (
    id: string | null,
    cx: number,
    baseY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    climbable = true,
    castShadow = false
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, baseY + h / 2, cz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    harborGroup.add(mesh);
    if (id) {
      staticBoxes.push({
        id,
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minY: baseY,
        maxY: baseY + h,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        climbable,
      });
    }
  };

  const addRamp = (
    id: string,
    cx: number,
    cz: number,
    lengthX: number,
    widthZ: number,
    lowY: number,
    highY: number,
    axis: 'x+' | 'x-',
    mat: THREE.Material
  ) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, lowY);
    shape.lineTo(lengthX, lowY);
    shape.lineTo(lengthX, highY);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: widthZ, bevelEnabled: false });
    if (axis === 'x+') {
      geo.translate(-lengthX / 2, 0, -widthZ / 2);
    } else {
      geo.rotateY(Math.PI);
      geo.translate(lengthX / 2, 0, widthZ / 2);
    }
    geo.computeVertexNormals();
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const ux = (pos.getX(i) + lengthX / 2) / lengthX;
      const uz = (pos.getZ(i) + widthZ / 2) / widthZ;
      uv.setXY(i, ux, uz);
    }
    uv.needsUpdate = true;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    harborGroup.add(mesh);

    staticBoxes.push({
      id,
      minX: cx - lengthX / 2,
      maxX: cx + lengthX / 2,
      minY: lowY,
      maxY: highY,
      minZ: cz - widthZ / 2,
      maxZ: cz + widthZ / 2,
      climbable: false,
      isRamp: true,
      rampAxis: axis,
      rampLowY: lowY,
      rampHighY: highY,
    });
  };

  // -------------------------------------------------------------------------
  // 1. Real Sculpted Deep 4.7m Sloped Riverbed + Underwater Caustic Light Web
  // -------------------------------------------------------------------------
  const bedW = RIVER_BOUNDS.maxX - RIVER_BOUNDS.minX + 1.0;
  const bedL = RIVER_BOUNDS.maxZ - RIVER_BOUNDS.minZ + 1.0;
  const bedGeo = new THREE.PlaneGeometry(bedW, bedL, 22, 48);
  bedGeo.rotateX(-Math.PI / 2);
  const bedPos = bedGeo.attributes.position;
  const bedColors = new Float32Array(bedPos.count * 3);
  const centerX = (RIVER_BOUNDS.minX + RIVER_BOUNDS.maxX) / 2;
  const centerZ = (RIVER_BOUNDS.minZ + RIVER_BOUNDS.maxZ) / 2;
  for (let i = 0; i < bedPos.count; i++) {
    const wx = bedPos.getX(i) + centerX;
    const wz = bedPos.getZ(i) + centerZ;
    const by = getRiverBedY(wx, wz);
    bedPos.setY(i, by);
    // Warm sandy edges -> deep mossy stone blue-teal center trench
    const t = Math.max(0, Math.min(1, (by - RIVER_BOUNDS.bedY) / (-1.25 - RIVER_BOUNDS.bedY)));
    bedColors[i * 3] = 0.24 + t * 0.56;
    bedColors[i * 3 + 1] = 0.42 + t * 0.42;
    bedColors[i * 3 + 2] = 0.46 + t * 0.22;
  }
  bedGeo.setAttribute('color', new THREE.BufferAttribute(bedColors, 3));
  bedGeo.computeVertexNormals();
  const bedMesh = new THREE.Mesh(bedGeo, riverbedMat);
  bedMesh.position.set(centerX, 0, centerZ);
  bedMesh.receiveShadow = true;
  disposableGeos.push(bedGeo);
  scene.add(bedMesh);

  // Shimmering animated underwater caustics overlay right on the sloped seabed
  const causticsGeo = bedGeo.clone();
  const causticsMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFoamTex: { value: foamCausticsTex },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += 0.08;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uFoamTex;
      varying vec3 vWorldPos;
      void main() {
        vec2 u1 = vWorldPos.xz * 0.14 + vec2(uTime * 0.03, uTime * 0.06);
        vec2 u2 = vWorldPos.xz * 0.19 + vec2(-uTime * 0.04, uTime * 0.09);
        float c = texture2D(uFoamTex, u1).g * 0.65 + texture2D(uFoamTex, u2).g * 0.55;
        float depthFade = smoothstep(-4.1, -1.2, vWorldPos.y);
        float intensity = smoothstep(0.32, 0.92, c) * (0.28 + 0.42 * depthFade);
        gl_FragColor = vec4(vec3(0.45, 0.92, 0.90) * intensity, intensity * 0.72);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const causticsMesh = new THREE.Mesh(causticsGeo, causticsMat);
  causticsMesh.position.set(centerX, 0, centerZ);
  causticsMesh.renderOrder = 1;
  disposableGeos.push(causticsGeo);
  disposableMats.push(causticsMat);
  scene.add(causticsMesh);

  // -------------------------------------------------------------------------
  // 2. West Quay Seawall Deck & Deep Underwater Retaining Walls
  // -------------------------------------------------------------------------
  // Deep concrete canyon skirt dropping down to y = -3.95m (split cleanly around boat launch slip z=-6..+4!)
  addBox(null, 63.6, -3.95, -68, 0.85, 5.4, 124, underwaterWallMat);
  addBox(null, 63.6, -3.95, 67, 0.85, 5.4, 126, underwaterWallMat);
  addBox(null, 116.4, -3.95, 0, 0.85, 5.4, 260, underwaterWallMat);
  addBox(null, 90, -3.95, -130.4, 54, 5.5, 0.9, underwaterWallMat);
  addBox(null, 90, -3.95, 130.4, 54, 5.5, 0.9, underwaterWallMat);

  // North Quay section (z = -130..-6)
  addBox('harbor-quay-n', 60, 0, -68, 8, 1.45, 124, concreteMat, true, false);
  addBox(null, 64.02, -1.5, -68, 0.18, 2.58, 124, wetStoneMat);
  addBox(null, 63.72, 1.45, -96, 0.45, 0.14, 68, curbYellowMat);
  addBox(null, 63.72, 1.45, -31, 0.45, 0.14, 50, curbYellowMat);

  // South Quay section (z = +4..+130)
  addBox('harbor-quay-s', 60, 0, 67, 8, 1.45, 126, concreteMat, true, false);
  addBox(null, 64.02, -1.5, 67, 0.18, 2.58, 126, wetStoneMat);
  addBox(null, 63.72, 1.45, 7, 0.45, 0.14, 6, curbYellowMat);
  addBox(null, 63.72, 1.45, 83, 0.45, 0.14, 94, curbYellowMat);

  // Transition apron & extended submerged Boat Launch Ramp dipping cleanly into clear water!
  addBox('harbor-quay-slip-apron', 58, 0, -1, 4, 1.45, 10, concreteMat, true);
  addRamp('harbor-boat-launch-ramp', 69, -1, 18, 10, -0.55, 1.45, 'x-', launchRampMat);
  // Concrete support skirt beneath boat launch ramp
  addBox(null, 69, -2.5, -1, 18, 2.0, 10, underwaterWallMat);
  // Yellow concrete safety curbs flanking the boat launch ramp
  addBox('harbor-launch-curb-n', 64.0, -0.2, -6.2, 8.2, 1.80, 0.42, curbYellowMat, false);
  addBox('harbor-launch-curb-s', 64.0, -0.2, 4.2, 8.2, 1.80, 0.42, curbYellowMat, false);

  // -------------------------------------------------------------------------
  // 3. Three Wide Sloped Concrete Access Ramps (Baseplate y=0 -> West Quay y=1.45)
  // -------------------------------------------------------------------------
  for (const [id, rz] of [
    ['harbor-access-ramp-n', -52],
    ['harbor-access-ramp-main', 8],
    ['harbor-access-ramp-s', 48],
  ] as const) {
    addRamp(id, 52.5, rz, 7, 10, 0, 1.45, 'x+', concreteMat);
    addBox(null, 52.5, 0, rz - 5.2, 7, 0.45, 0.35, curbYellowMat);
    addBox(null, 52.5, 0, rz + 5.2, 7, 0.45, 0.35, curbYellowMat);
  }

  // Iconic "PUERTO • RÍO" Harbor Arch Gate mounted cleanly ABOVE crossbar
  addBox('harbor-arch-post-n', 56.4, 1.45, 2.6, 0.42, 4.0, 0.42, ironMat, false, true);
  addBox('harbor-arch-post-s', 56.4, 1.45, 13.4, 0.42, 4.0, 0.42, ironMat, false, true);
  addBox(null, 56.4, 5.15, 8.0, 0.46, 0.38, 11.4, ironMat);
  addBox(null, 56.4, 5.45, 5.8, 0.24, 0.35, 0.24, ironMat);
  addBox(null, 56.4, 5.45, 10.2, 0.24, 0.35, 0.24, ironMat);
  const signPanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.62, 6.4), ironMat);
  signPanel.position.set(56.4, 6.38, 8.0);
  harborGroup.add(signPanel);
  for (const dir of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(6.16, 1.44), signFaceMat);
    face.position.set(56.4 + dir * 0.16, 6.38, 8.0);
    face.rotation.y = dir === -1 ? -Math.PI / 2 : Math.PI / 2;
    harborGroup.add(face);
  }

  // -------------------------------------------------------------------------
  // 4. Main Composite Timber Pier (+10..+36) with DEEP pilings visible underwater!
  // -------------------------------------------------------------------------
  addBox('harbor-pier-main', 71, 1.19, 23, 14, 0.26, 26, pierDeckMat, true, false);
  addBox('harbor-pier-thead', 79.5, 1.19, 31, 4.6, 0.26, 16, pierDeckMat, true, false);

  for (let pz = 11.5; pz <= 34.5; pz += 5.75) {
    addBox(null, 71, 0.94, pz, 13.6, 0.25, 0.34, pilingMat);
  }

  // Tall wooden pilings extending from above deck ALL THE WAY down into deep riverbed (-3.9m)!
  const pilingGeo = new THREE.CylinderGeometry(0.24, 0.29, 6.45, 7);
  disposableGeos.push(pilingGeo);
  const pilingCoords: Array<[number, number]> = [
    [65.5, 10.1], [71.5, 10.1], [77.9, 10.1],
    [77.9, 17.5],
    [65.5, 35.9], [71.5, 35.9], [77.9, 35.9],
    [81.8, 23.2], [81.8, 31.0], [81.8, 38.8],
  ];
  for (const [px, pz] of pilingCoords) {
    const pile = new THREE.Mesh(pilingGeo, pilingMat);
    pile.position.set(px, -0.7, pz); // top at +2.52m, base planted in deep riverbed at -3.92m
    harborGroup.add(pile);
  }

  // Iron mooring cleat bollards
  const bollardBaseGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.38, 6);
  const bollardCapGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.08, 6);
  disposableGeos.push(bollardBaseGeo, bollardCapGeo);
  const bollardCoords: Array<[number, number]> = [
    [68, 10.6], [74, 10.6], [77, 15.5], [77, 21.5], [81.2, 25.5], [81.2, 36.5], [63.2, 42], [63.2, -12],
  ];
  for (const [bx, bz] of bollardCoords) {
    const b = new THREE.Mesh(bollardBaseGeo, ironMat);
    b.position.set(bx, 1.45 + 0.19, bz);
    const cap = new THREE.Mesh(bollardCapGeo, ironMat);
    cap.position.set(bx, 1.45 + 0.39, bz);
    harborGroup.add(b, cap);
  }

  // Red & white lifebuoy rings
  const ringGeo = new THREE.TorusGeometry(0.32, 0.09, 6, 10);
  disposableGeos.push(ringGeo);
  for (const [lx, lz] of [[74.5, 11.1], [81.1, 31.0], [63.2, -20.0]] as Array<[number, number]>) {
    addBox(null, lx, 1.45, lz, 0.12, 1.25, 0.12, whiteMat);
    const ring = new THREE.Mesh(ringGeo, redRingMat);
    ring.position.set(lx, 1.45 + 0.92, lz + 0.12);
    harborGroup.add(ring);
  }

  // Stacked dock crates & harbor drums
  addBox('harbor-crate-1', 67.2, 1.45, 29.8, 1.25, 1.0, 1.25, cargoCrateMat, true);
  addBox('harbor-crate-2', 68.5, 1.45, 30.2, 0.95, 0.85, 0.95, cargoCrateMat, true);
  addBox('harbor-crate-3', 67.3, 2.45, 29.9, 0.82, 0.72, 0.82, cargoCrateMat, true);
  addBox('harbor-crate-q', 59.2, 1.45, 22.0, 1.4, 1.1, 1.4, cargoCrateMat, true);

  const drumGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.94, 8);
  disposableGeos.push(drumGeo);
  for (const [dx, dz, dm] of [
    [66.2, 12.6, drumBlueMat],
    [66.95, 12.9, drumRedMat],
    [59.0, 23.6, drumBlueMat],
    [59.6, 24.3, drumRedMat],
    [58.8, -16.5, drumBlueMat],
  ] as Array<[number, number, THREE.Material]>) {
    const d = new THREE.Mesh(drumGeo, dm);
    d.position.set(dx, 1.45 + 0.47, dz);
    harborGroup.add(d);
  }

  // Harbor Lantern Lamp Posts
  const lampCoords: Array<[number, number, number]> = [
    [63.2, 1.45, 10.6],
    [77.2, 1.45, 12.2],
    [80.8, 1.45, 37.6],
    [63.2, 1.45, -14.0],
    [63.2, 1.45, 56.0],
  ];
  for (const [lx, baseY, lz] of lampCoords) {
    addBox(null, lx, baseY, lz, 0.14, 3.6, 0.14, ironMat);
    addBox(null, lx + 0.25, baseY + 3.45, lz, 0.62, 0.1, 0.1, ironMat);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.32), lampGlowMat);
    lantern.position.set(lx + 0.52, baseY + 3.25, lz);
    harborGroup.add(lantern);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 4), ironMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(lx + 0.52, baseY + 3.52, lz);
    harborGroup.add(cap);
  }

  // -------------------------------------------------------------------------
  // 5. North Breakwater Pier + Lighthouse Beacon Tower (deep foundation!)
  // -------------------------------------------------------------------------
  addBox('harbor-breakwater-n', 75, -3.9, -59, 22, 5.22, 6.0, concreteMat, true);
  addBox(null, 75, -1.5, -55.94, 22, 2.45, 0.18, wetStoneMat);
  addBox(null, 75, -1.5, -62.06, 22, 2.45, 0.18, wetStoneMat);
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 2.2, 8), whiteMat);
  lhBase.position.set(84.2, 1.32 + 1.1, -59);
  const lhMid = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.1, 1.8, 8), redRingMat);
  lhMid.position.set(84.2, 1.32 + 3.1, -59);
  const lhTop = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.92, 1.4, 8), whiteMat);
  lhTop.position.set(84.2, 1.32 + 4.7, -59);
  const lhLight = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.8, 8), lampGlowMat);
  lhLight.position.set(84.2, 1.32 + 5.8, -59);
  const lhRoof = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.95, 8), redRingMat);
  lhRoof.position.set(84.2, 1.32 + 6.68, -59);
  harborGroup.add(lhBase, lhMid, lhTop, lhLight, lhRoof);
  staticBoxes.push({
    id: 'harbor-lighthouse-n',
    minX: 82.9,
    maxX: 85.5,
    minY: 1.32,
    maxY: 8.4,
    minZ: -60.3,
    maxZ: -57.7,
    climbable: false,
  });

  // -------------------------------------------------------------------------
  // 6. East Bank Seawall & North/South River Headwalls
  // -------------------------------------------------------------------------
  addBox('harbor-east-bank', 121, 0, 0, 10, 1.45, 260, concreteMat, true);
  addBox(null, 115.92, -1.5, 0, 0.18, 2.58, 260, wetStoneMat);
  addBox(null, 116.28, 1.45, 0, 0.45, 0.14, 260, curbYellowMat);
  addBox('harbor-headwall-n', 90, 0, -132, 68, 1.55, 4, concreteMat, false);
  addBox('harbor-headwall-s', 90, 0, 132, 68, 1.55, 4, concreteMat, false);

  mergeStaticGroup(harborGroup);
  scene.add(harborGroup);

  // -------------------------------------------------------------------------
  // 7. Instanced Coastal Rocks + Submerged Underwater Riverbed Boulders
  // -------------------------------------------------------------------------
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });
  disposableGeos.push(rockGeo);
  disposableMats.push(rockMat);
  const rockCount = 58; // 34 coastal + 24 sunken underwater cobbles visible through water!
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.receiveShadow = true;
  let rIdx = 0;
  for (let i = 0; i < 24; i++) {
    const z = -122 + i * 10.6 + Math.sin(i * 1.9) * 2.2;
    const x = 117.2 + (i % 3) * 2.2 + Math.cos(i * 2.7) * 0.9;
    const sx = 1.05 + (i % 4) * 0.45;
    const sy = 0.65 + (i % 3) * 0.35;
    const sz = 1.0 + ((i + 1) % 4) * 0.38;
    const ry = 1.35 + sy * 0.2;
    _dummy.position.set(x, ry, z);
    _dummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
    _dummy.scale.set(sx, sy, sz);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(rIdx, _dummy.matrix);
    const tint = 0.8 + (i % 4) * 0.07;
    rockInst.setColorAt(rIdx, _color.setRGB(tint * 0.96, tint, tint * 1.04));
    // Solid coastal rock collider slightly inset to match dodecahedron silhouette
    staticBoxes.push({
      id: `harbor-rock-e-${i}`,
      minX: x - sx * 0.78,
      maxX: x + sx * 0.78,
      minY: ry - sy * 0.85,
      maxY: ry + sy * 0.78,
      minZ: z - sz * 0.78,
      maxZ: z + sz * 0.78,
      climbable: false,
    });
    rIdx++;
  }
  for (let i = 0; i < 10; i++) {
    const isNorth = i < 5;
    const rx = 74 + (i % 5) * 9.5;
    const rz = isNorth ? -128.5 : 128.5;
    const s = 1.2 + (i % 3) * 0.45;
    const sx = s * 1.2;
    const sy = s * 0.65;
    const sz = s;
    const ry = 1.15;
    _dummy.position.set(rx, ry, rz);
    _dummy.rotation.set(i * 0.7, i * 0.9, 0.2);
    _dummy.scale.set(sx, sy, sz);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(rIdx, _dummy.matrix);
    rockInst.setColorAt(rIdx, _color.setRGB(0.75, 0.78, 0.82));
    staticBoxes.push({
      id: `harbor-rock-end-${i}`,
      minX: rx - sx * 0.78,
      maxX: rx + sx * 0.78,
      minY: ry - sy * 0.9,
      maxY: ry + sy * 0.78,
      minZ: rz - sz * 0.78,
      maxZ: rz + sz * 0.78,
      climbable: false,
    });
    rIdx++;
  }
  // 24 sunken riverbed boulders along shallow shelves & trench floor (clearly visible through transparent water!)
  for (let i = 0; i < 24; i++) {
    const side = i % 2 === 0 ? 68 + (i % 5) * 2.1 : 111 - (i % 4) * 2.4;
    const rz = -95 + i * 8.4 + Math.sin(i * 2.3) * 3.1;
    const by = getRiverBedY(side, rz);
    const sx = 0.75 + (i % 4) * 0.35;
    const sy = 0.45 + (i % 3) * 0.22;
    const sz = 0.7 + ((i + 2) % 4) * 0.32;
    const ry = by + sy * 0.35;
    _dummy.position.set(side, ry, rz);
    _dummy.rotation.set(i * 0.6, i * 1.3, i * 0.2);
    _dummy.scale.set(sx, sy, sz);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(rIdx, _dummy.matrix);
    rockInst.setColorAt(rIdx, _color.setRGB(0.32 + (i % 3) * 0.08, 0.44 + (i % 3) * 0.07, 0.46));
    staticBoxes.push({
      id: `harbor-rock-bed-${i}`,
      minX: side - sx * 0.72,
      maxX: side + sx * 0.72,
      minY: by - 0.15,
      maxY: ry + sy * 0.72,
      minZ: rz - sz * 0.72,
      maxZ: rz + sz * 0.72,
      climbable: false,
    });
    rIdx++;
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  scene.add(rockInst);

  // -------------------------------------------------------------------------
  // 8. Transparent, Textured, Rolling River Water Surface (1 draw call!)
  // -------------------------------------------------------------------------
  const waterW = RIVER_BOUNDS.maxX - RIVER_BOUNDS.minX;
  const waterL = RIVER_BOUNDS.maxZ - RIVER_BOUNDS.minZ;
  const segX = isMobile ? 28 : 36;
  const segZ = isMobile ? 92 : 120;
  const waterGeo = new THREE.PlaneGeometry(waterW, waterL, segX, segZ);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = buildWaterShaderMaterial(
    ripplesUniform,
    normalMapTex,
    foamCausticsTex,
    fogColor,
    fogDensity
  );
  disposableGeos.push(waterGeo);
  disposableMats.push(waterMat);

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(centerX, 0, centerZ);
  waterMesh.renderOrder = 3;
  waterMesh.frustumCulled = false;
  scene.add(waterMesh);

  // -------------------------------------------------------------------------
  // 9. Six Live Wave-Riding Buoyant Props
  // -------------------------------------------------------------------------
  const BUOY_PROBES: BuoyancySamplePoint[] = [
    { x: 0, y: -0.22, z: -0.52, radius: 0.48, weight: 0.25 },
    { x: 0, y: -0.22, z: 0.52, radius: 0.48, weight: 0.25 },
    { x: -0.52, y: -0.22, z: 0, radius: 0.48, weight: 0.25 },
    { x: 0.52, y: -0.22, z: 0, radius: 0.48, weight: 0.25 },
  ];
  const CRATE_PROBES: BuoyancySamplePoint[] = [
    { x: -0.45, y: -0.25, z: -0.45, radius: 0.42, weight: 0.25 },
    { x: 0.45, y: -0.25, z: -0.45, radius: 0.42, weight: 0.25 },
    { x: -0.45, y: -0.25, z: 0.45, radius: 0.42, weight: 0.25 },
    { x: 0.45, y: -0.25, z: 0.45, radius: 0.42, weight: 0.25 },
  ];

  const buoys: HarborBuoyEntry[] = [];
  const channelBuoySpecs: Array<{ x: number; z: number; color: number; phase: number }> = [
    { x: 86, z: 18, color: 0xef4444, phase: 0.0 },
    { x: 102, z: -12, color: 0x22c55e, phase: 1.7 },
    { x: 86, z: -42, color: 0xef4444, phase: 3.1 },
    { x: 100, z: 54, color: 0x22c55e, phase: 4.5 },
  ];

  for (const spec of channelBuoySpecs) {
    const { group, beaconMat } = createChannelBuoyMesh(spec.color);
    group.rotation.order = 'YXZ';
    scene.add(group);
    buoys.push({
      mesh: group,
      beaconMat,
      beaconPhase: spec.phase,
      probes: BUOY_PROBES,
      body: {
        x: spec.x,
        y: RIVER_BOUNDS.surfaceY,
        z: spec.z,
        vx: 0, vy: 0, vz: 0,
        yaw: spec.phase * 0.4,
        pitch: 0, roll: 0,
        angVelX: 0, angVelY: 0, angVelZ: 0,
        mass: 115,
        inertiaX: 88,
        inertiaZ: 88,
        buoyancyForce: 115 * 18.5 * 2.05,
        linearDrag: 26,
        angularDrag: 2.1,
        rightingTorque: 270,
        anchorX: spec.x,
        anchorZ: spec.z,
        anchorRadius: 1.35,
        anchorStiffness: 420,
        boundRadius: 0.9,
        submergedRatio: 0.5,
        lastSplashTimer: 0.4,
      },
    });
  }

  const crateMesh = createFloatingCrateMesh();
  crateMesh.rotation.order = 'YXZ';
  scene.add(crateMesh);
  buoys.push({
    mesh: crateMesh,
    beaconPhase: 0,
    probes: CRATE_PROBES,
    body: {
      x: 84.5,
      y: RIVER_BOUNDS.surfaceY,
      z: 36.5,
      vx: 0, vy: 0, vz: 0,
      yaw: 0.65,
      pitch: 0, roll: 0,
      angVelX: 0, angVelY: 0, angVelZ: 0,
      mass: 65,
      inertiaX: 38,
      inertiaZ: 38,
      buoyancyForce: 65 * 18.5 * 2.2,
      linearDrag: 20,
      angularDrag: 1.8,
      rightingTorque: 120,
      anchorX: 84.5,
      anchorZ: 36.5,
      anchorRadius: 3.2,
      anchorStiffness: 180,
      boundRadius: 0.72,
      submergedRatio: 0.5,
      lastSplashTimer: 0.4,
    },
  });

  const floatBarrel = createFloatingBarrelMesh();
  floatBarrel.rotation.order = 'YXZ';
  scene.add(floatBarrel);
  buoys.push({
    mesh: floatBarrel,
    beaconPhase: 0,
    probes: CRATE_PROBES,
    body: {
      x: 78.2,
      y: RIVER_BOUNDS.surfaceY,
      z: 2.4,
      vx: 0, vy: 0, vz: 0,
      yaw: 1.1,
      pitch: 0, roll: 0,
      angVelX: 0, angVelY: 0, angVelZ: 0,
      mass: 42,
      inertiaX: 20,
      inertiaZ: 20,
      buoyancyForce: 42 * 18.5 * 2.35,
      linearDrag: 18,
      angularDrag: 1.6,
      rightingTorque: 85,
      anchorX: 78.2,
      anchorZ: 2.4,
      anchorRadius: 2.8,
      anchorStiffness: 140,
      boundRadius: 0.62,
      submergedRatio: 0.5,
      lastSplashTimer: 0.4,
    },
  });

  // -------------------------------------------------------------------------
  // 10. Pooled InstancedMesh Water Splash Droplets
  // -------------------------------------------------------------------------
  const dropGeo = new THREE.BoxGeometry(1, 1, 1);
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposableGeos.push(dropGeo);
  disposableMats.push(dropMat);
  const dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, MAX_SPLASH_DROPS);
  dropMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dropMesh.frustumCulled = false;
  dropMesh.visible = false;
  dropMesh.renderOrder = 4;

  const drops: SplashDrop[] = [];
  for (let i = 0; i < MAX_SPLASH_DROPS; i++) {
    drops.push({
      active: false,
      x: 0, y: -50, z: 0,
      vx: 0, vy: 0, vz: 0,
      life: 0, maxLife: 0.5,
      size: 0.08,
      isAqua: false,
    });
    _dummy.position.set(0, -50, 0);
    _dummy.scale.setScalar(0.001);
    _dummy.updateMatrix();
    dropMesh.setMatrixAt(i, _dummy.matrix);
    dropMesh.setColorAt(i, _color.setRGB(1, 1, 1));
  }
  scene.add(dropMesh);
  let dropCursor = 0;

  const spawnSplash = (x: number, z: number, strength = 1.0, dropletCount = 12): void => {
    pushWaterRipple(ripples, x, z, strength);
    sampleWaterSurface(x, z, waterMat.uniforms.uTime.value, _waterSample, ripples);
    const baseY = _waterSample.y + 0.05;
    const count = Math.min(28, Math.max(4, Math.round(dropletCount * Math.min(1.8, strength))));
    for (let i = 0; i < count; i++) {
      const d = drops[dropCursor];
      dropCursor = (dropCursor + 1) % MAX_SPLASH_DROPS;
      const angle = Math.random() * Math.PI * 2;
      const horiz = (1.1 + Math.random() * 2.8) * Math.min(1.6, 0.7 + strength * 0.5);
      d.active = true;
      d.x = x + Math.cos(angle) * 0.18;
      d.y = baseY;
      d.z = z + Math.sin(angle) * 0.18;
      d.vx = Math.cos(angle) * horiz;
      d.vy = (3.4 + Math.random() * 4.2) * Math.min(1.65, 0.65 + strength * 0.55);
      d.vz = Math.sin(angle) * horiz;
      d.life = 0;
      d.maxLife = 0.34 + Math.random() * 0.38;
      d.size = (0.042 + Math.random() * 0.055) * Math.min(1.4, 0.8 + strength * 0.3);
      d.isAqua = i % 3 === 0;
    }
  };

  let ambientSprayTimer = 0.45;

  const update = (dt: number, timeSec: number): void => {
    waterMat.uniforms.uTime.value = timeSec;
    waterMat.uniforms.uTide.value = getRiverTideOffset(timeSec);
    causticsMat.uniforms.uTime.value = timeSec;
    stepWaterRipples(ripples, dt);

    for (let i = 0; i < MAX_WATER_RIPPLES; i++) {
      const r = ripples[i];
      ripplesUniform[i].set(r.x, r.z, r.age, r.active ? r.strength : 0);
    }

    for (let i = 0; i < buoys.length; i++) {
      const b = buoys[i];
      const res = stepBuoyantBody(b.body, b.probes, timeSec, dt, ripples);
      b.mesh.position.set(b.body.x, b.body.y, b.body.z);
      b.mesh.rotation.set(b.body.pitch, b.body.yaw, b.body.roll, 'YXZ');

      if (res.slamSpeed > 1.35) {
        spawnSplash(res.splashX, res.splashZ, Math.min(1.4, res.slamSpeed * 0.35), 8);
      }

      if (b.beaconMat) {
        const blink = Math.sin(timeSec * 3.4 + b.beaconPhase) > 0.45;
        const isRed = i % 2 === 0;
        if (blink) {
          b.beaconMat.color.setHex(isRed ? 0xff7b7b : 0x86efac);
        } else {
          b.beaconMat.color.setHex(isRed ? 0x7f1d1d : 0x14532d);
        }
      }
    }

    // Separate pushed buoys from one another so they bump cleanly across the waves
    for (let i = 0; i < buoys.length; i++) {
      for (let j = i + 1; j < buoys.length; j++) {
        resolveBuoyPair(buoys[i].body, buoys[j].body);
      }
    }

    ambientSprayTimer -= dt;
    if (ambientSprayTimer <= 0) {
      ambientSprayTimer = isMobile ? 0.9 : 0.45;
      const sx = RIVER_BOUNDS.minX + 6 + Math.random() * (waterW - 12);
      const sz = -65 + Math.random() * 130;
      sampleWaterSurface(sx, sz, timeSec, _waterSample, ripples);
      if (_waterSample.foam > 0.32) {
        spawnSplash(sx, sz, 0.55, 5);
      }
    }

    let anyActive = false;
    for (let i = 0; i < MAX_SPLASH_DROPS; i++) {
      const d = drops[i];
      if (!d.active) {
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        dropMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anyActive = true;
      d.life += dt;
      d.vy -= 14.5 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      if (d.life >= d.maxLife || d.y < RIVER_BOUNDS.surfaceY - 0.55) {
        d.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
      } else {
        const s = d.size * (1 - d.life / d.maxLife);
        _dummy.position.set(d.x, d.y, d.z);
        _dummy.rotation.set(d.life * 6, d.life * 4, 0);
        _dummy.scale.setScalar(Math.max(0.01, s));
      }
      _dummy.updateMatrix();
      dropMesh.setMatrixAt(i, _dummy.matrix);
      dropMesh.setColorAt(i, d.isAqua ? _color.setHex(0x67e8f9) : _color.setHex(0xf8fafc));
    }
    dropMesh.visible = anyActive;
    if (anyActive) {
      dropMesh.instanceMatrix.needsUpdate = true;
      if (dropMesh.instanceColor) dropMesh.instanceColor.needsUpdate = true;
    }
  };

  const dispose = (): void => {
    scene.remove(harborGroup);
    scene.remove(bedMesh);
    scene.remove(causticsMesh);
    scene.remove(rockInst);
    scene.remove(waterMesh);
    scene.remove(dropMesh);
    harborGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) m.geometry.dispose();
    });
    for (const b of buoys) {
      scene.remove(b.mesh);
      b.mesh.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });
    }
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTex.forEach((t) => t.dispose());
  };

  return {
    staticBoxes,
    ripples,
    buoys,
    update,
    spawnSplash,
    dispose,
  };
}
