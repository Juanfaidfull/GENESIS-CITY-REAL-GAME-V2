import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HelicopterState, PoliceHeliVariant } from './helicopter';

export interface HelicopterModel {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  fallbackGroup: THREE.Group;
  glbGroup: THREE.Group;
  mainRotorPivot: THREE.Group;
  tailRotorPivot: THREE.Group;
  mainBlurMesh: THREE.Mesh;
  tailBlurMesh: THREE.Mesh;
  tailBeaconMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  /** Persistent bullet holes attached inside bodyPivot so they spin/tilt/crash with the chopper. */
  bulletHoles: THREE.Mesh[];
  /** Police red/blue strobe bar meshes (only visible on police helicopters). */
  policeRedLight?: THREE.Mesh;
  policeBlueLight?: THREE.Mesh;
  policeSearchlight?: THREE.Mesh;
  /** Cached references to materials that carry the livery paint so variants can swap cleanly. */
  paintMats: THREE.MeshStandardMaterial[];
  /** Active police variant applied (or null for civilian). */
  policeVariant: PoliceHeliVariant | null;
  loaded: boolean;
}

const TARGET_FUSELAGE_LENGTH_M = 9.2;
const BLADE_SPLIT_Z = 550;
const GLB_URL = '/assets/helicopters/low_poly_helicopter.glb';

// Cache loaded GLB scene so spawning multiple police helicopters is instantaneous!
let cachedGltfPromise: Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTF | null> | null = null;

function isPhone(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}

/** En teléfono las texturas de 1024px del helicóptero bajan a 512px: 4 veces menos memoria de video. */
function shrinkTextures(root: THREE.Object3D, maxSize: number): void {
  const done = new Set<THREE.Texture['source']>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const value of Object.values(mat)) {
        const tex = value as THREE.Texture | null;
        if (!tex?.isTexture || done.has(tex.source)) continue;
        done.add(tex.source);
        const img = tex.image as HTMLImageElement | ImageBitmap;
        const k = maxSize / Math.max(img.width, img.height);
        if (k >= 1) continue;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * k);
        canvas.height = Math.round(img.height * k);
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        if ('close' in img) img.close();
        tex.image = canvas;
        tex.needsUpdate = true;
      }
    }
  });
}

function loadSharedGltf(): Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTF | null> {
  if (!cachedGltfPromise) {
    const loader = new GLTFLoader();
    cachedGltfPromise = new Promise((resolve) => {
      loader.load(
        GLB_URL,
        (gltf) => {
          if (isPhone()) shrinkTextures(gltf.scene, 512);
          resolve(gltf);
        },
        undefined,
        () => resolve(null)
      );
    });
  }
  return cachedGltfPromise;
}

/** 4 sharp police livery palettes using the exact same low_poly_helicopter.glb geometry! */
export const POLICE_LIVERY_PALETTES: Record<
  PoliceHeliVariant,
  {
    name: string;
    primary: string;
    secondary: string;
    stripe: string;
    text: string;
    roughness: number;
    metalness: number;
  }
> = {
  // 1) Negro con blanco (classic patrol)
  bw: {
    name: 'Policía Negro/Blanco',
    primary: '#16191f',
    secondary: '#f1f5f9',
    stripe: '#e2e8f0',
    text: '#0b0e14',
    roughness: 0.42,
    metalness: 0.22,
  },
  // 2) Negro con azul (tactical unit)
  blue: {
    name: 'Policía Negro/Azul',
    primary: '#11151d',
    secondary: '#1d4ed8',
    stripe: '#3b82f6',
    text: '#f8fafc',
    roughness: 0.4,
    metalness: 0.26,
  },
  // 3) Negro entero (SWAT / stealth)
  black: {
    name: 'Policía Negro Stealth',
    primary: '#121418',
    secondary: '#1f232b',
    stripe: '#334155',
    text: '#94a3b8',
    roughness: 0.56,
    metalness: 0.18,
  },
  // 4) Blanco con azul y negro (air patrol)
  white_blue: {
    name: 'Policía Blanco/Azul',
    primary: '#eef2f6',
    secondary: '#1e3a8a',
    stripe: '#111827',
    text: '#f8fafc',
    roughness: 0.38,
    metalness: 0.2,
  },
};

const liveryTexCache = new Map<PoliceHeliVariant, THREE.CanvasTexture>();
let civilianLiveryTex: THREE.CanvasTexture | null = null;

/** Sleek obsidian black civilian helicopter livery with subtle charcoal paneling & crisp silver/gold trim. */
function getCivilianLiveryTexture(): THREE.CanvasTexture {
  if (civilianLiveryTex) return civilianLiveryTex;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich obsidian-black metallic base with subtle vertical tonal gradient
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#14171d');
  grad.addColorStop(0.45, '#1a1f28');
  grad.addColorStop(0.7, '#11141a');
  grad.addColorStop(1, '#0d0f14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle satin gunmetal lower belly & upper intake band
  ctx.fillStyle = '#252b36';
  ctx.fillRect(0, size * 0.68, size, size * 0.12);
  ctx.fillRect(0, size * 0.08, size, size * 0.09);

  // Crisp metallic silver & muted amber-gold pinstripe accents
  ctx.fillStyle = '#9aa5b4';
  ctx.fillRect(0, size * 0.56, size, size * 0.022);
  ctx.fillStyle = '#d4a33b';
  ctx.fillRect(0, size * 0.59, size, size * 0.014);

  // Fine aviation panel seams & rivet lines so body reads sharp in sunlight
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (i * size) / 8);
    ctx.lineTo(size, (i * size) / 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo((i * size) / 8, 0);
    ctx.lineTo((i * size) / 8, size);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (i * size) / 8 + 2);
    ctx.lineTo(size, (i * size) / 8 + 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  civilianLiveryTex = tex;
  return tex;
}

function getPoliceLiveryTexture(variant: PoliceHeliVariant): THREE.CanvasTexture {
  const existing = liveryTexCache.get(variant);
  if (existing) return existing;

  const pal = POLICE_LIVERY_PALETTES[variant];
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Primary body base
  ctx.fillStyle = pal.primary;
  ctx.fillRect(0, 0, size, size);

  // Clean horizontal police banding & side door contrast panels
  ctx.fillStyle = pal.secondary;
  ctx.fillRect(0, size * 0.34, size, size * 0.28);
  ctx.fillRect(0, size * 0.72, size, size * 0.14);

  // Accent stripe
  ctx.fillStyle = pal.stripe;
  ctx.fillRect(0, size * 0.31, size, size * 0.03);
  ctx.fillRect(0, size * 0.62, size, size * 0.03);

  // Crisp subtle panel seams so it never looks flat
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (i * size) / 8);
    ctx.lineTo(size, (i * size) / 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo((i * size) / 8, 0);
    ctx.lineTo((i * size) / 8, size);
    ctx.stroke();
  }

  // Subtle repeated tactical insignia band
  ctx.fillStyle = pal.text;
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = variant === 'black' ? 0.45 : 0.88;
  ctx.fillText('POLICE', size * 0.25, size * 0.48);
  ctx.fillText('POLICE', size * 0.75, size * 0.48);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  liveryTexCache.set(variant, tex);
  return tex;
}

function createRotorBlurTexture(isTail: boolean): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.49);
  grad.addColorStop(0.0, 'rgba(30, 34, 42, 0.0)');
  grad.addColorStop(0.18, 'rgba(30, 34, 42, 0.24)');
  grad.addColorStop(0.75, 'rgba(22, 26, 34, 0.34)');
  grad.addColorStop(0.92, isTail ? 'rgba(220, 65, 55, 0.42)' : 'rgba(245, 208, 66, 0.36)');
  grad.addColorStop(1.0, 'rgba(20, 22, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  const streaks = 4;
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < streaks; i++) {
    ctx.rotate((Math.PI * 2) / streaks);
    const sGrad = ctx.createLinearGradient(0, -size * 0.09, 0, size * 0.09);
    sGrad.addColorStop(0, 'rgba(18, 22, 28, 0.0)');
    sGrad.addColorStop(0.5, 'rgba(18, 22, 28, 0.52)');
    sGrad.addColorStop(1, 'rgba(18, 22, 28, 0.0)');
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.moveTo(size * 0.06, -size * 0.02);
    ctx.lineTo(size * 0.48, -size * 0.085);
    ctx.lineTo(size * 0.48, size * 0.085);
    ctx.lineTo(size * 0.06, size * 0.02);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function splitBladeGeometryByZ(
  src: THREE.BufferGeometry,
  splitZ: number
): { mainGeo: THREE.BufferGeometry; tailGeo: THREE.BufferGeometry } {
  const posAttr = src.attributes.position as THREE.BufferAttribute;
  const normAttr = src.attributes.normal as THREE.BufferAttribute | undefined;
  const uvAttr = src.attributes.uv as THREE.BufferAttribute | undefined;
  const indexAttr = src.index;

  const mainPos: number[] = [];
  const mainNorm: number[] = [];
  const mainUv: number[] = [];
  const tailPos: number[] = [];
  const tailNorm: number[] = [];
  const tailUv: number[] = [];

  const triCount = indexAttr ? indexAttr.count / 3 : posAttr.count / 3;
  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    const avgZ = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3;
    const isMain = avgZ < splitZ;
    const outP = isMain ? mainPos : tailPos;
    const outN = isMain ? mainNorm : tailNorm;
    const outU = isMain ? mainUv : tailUv;
    const verts = [i0, i1, i2];
    for (let k = 0; k < 3; k++) {
      const vi = verts[k];
      outP.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
      if (normAttr) {
        outN.push(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi));
      }
      if (uvAttr) {
        outU.push(uvAttr.getX(vi), uvAttr.getY(vi));
      }
    }
  }

  const makeGeo = (p: number[], n: number[], u: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (n.length === p.length) {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    } else {
      g.computeVertexNormals();
    }
    if (u.length === (p.length / 3) * 2) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  };

  return {
    mainGeo: makeGeo(mainPos, mainNorm, mainUv),
    tailGeo: makeGeo(tailPos, tailNorm, tailUv),
  };
}

function buildFallbackGroup(
  mainRotorPivot: THREE.Group,
  tailRotorPivot: THREE.Group,
  policeVariant: PoliceHeliVariant | null
): THREE.Group {
  const group = new THREE.Group();
  const bodyHex = policeVariant
    ? POLICE_LIVERY_PALETTES[policeVariant].primary
    : '#15181f';
  const accentHex = policeVariant
    ? POLICE_LIVERY_PALETTES[policeVariant].secondary
    : '#d4a33b';

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.36, metalness: 0.4 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.35, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x262c35, roughness: 0.48, metalness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.12, metalness: 0.65 });

  for (const sx of [-1.05, 1.05]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 3.6), darkMat);
    skid.position.set(sx, 0.07, -0.35);
    group.add(skid);
    for (const sz of [-1.35, 0.55]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 0.14), darkMat);
      strut.position.set(sx * 0.85, 0.45, sz);
      strut.rotation.z = sx > 0 ? 0.28 : -0.28;
      group.add(strut);
    }
  }

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 3.4), bodyMat);
  cabin.position.set(0, 1.48, -0.55);
  group.add(cabin);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.82, 1.5), glassMat);
  canopy.position.set(0, 1.68, -1.75);
  canopy.rotation.x = 0.25;
  group.add(canopy);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.2, 3.2), accentMat);
  stripe.position.set(0, 1.15, -0.5);
  group.add(stripe);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 4.2), bodyMat);
  boom.position.set(0, 1.95, 2.85);
  group.add(boom);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.9), accentMat);
  fin.position.set(0, 2.45, 4.8);
  fin.rotation.x = -0.2;
  group.add(fin);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.75, 10), darkMat);
  mast.position.set(0, 2.58, -0.35);
  group.add(mast);

  mainRotorPivot.position.set(0, 2.98, -0.35);
  tailRotorPivot.position.set(-0.24, 2.48, 4.9);

  const fbMain = new THREE.Group();
  fbMain.name = 'fallback_main_blades';
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.05, 0.34), darkMat);
    blade.rotation.y = (i * Math.PI) / 2;
    fbMain.add(blade);
  }
  mainRotorPivot.add(fbMain);

  const fbTail = new THREE.Group();
  fbTail.name = 'fallback_tail_blades';
  for (let i = 0; i < 2; i++) {
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.45, 0.16), accentMat);
    tb.rotation.x = (i * Math.PI) / 2;
    fbTail.add(tb);
  }
  tailRotorPivot.add(fbTail);

  return group;
}

export function createHelicopterShell(
  shadowTex: THREE.Texture,
  policeVariant: PoliceHeliVariant | null = null
): HelicopterModel {
  const root = new THREE.Group();
  root.name = policeVariant ? `genesis_police_heli_${policeVariant}` : 'genesis_helicopter_root';

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'helicopter_body_pivot';
  bodyPivot.rotation.order = 'YXZ';
  root.add(bodyPivot);

  const mainRotorPivot = new THREE.Group();
  mainRotorPivot.name = 'helicopter_main_rotor_pivot';
  const tailRotorPivot = new THREE.Group();
  tailRotorPivot.name = 'helicopter_tail_rotor_pivot';

  const fallbackGroup = buildFallbackGroup(mainRotorPivot, tailRotorPivot, policeVariant);
  const glbGroup = new THREE.Group();
  glbGroup.name = 'helicopter_glb_body';
  glbGroup.visible = false;

  bodyPivot.add(fallbackGroup);
  bodyPivot.add(glbGroup);
  bodyPivot.add(mainRotorPivot);
  bodyPivot.add(tailRotorPivot);

  const mainBlurTex = createRotorBlurTexture(false);
  const mainBlurMat = new THREE.MeshBasicMaterial({
    map: mainBlurTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mainBlurMesh = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4), mainBlurMat);
  mainBlurMesh.rotation.x = -Math.PI / 2;
  mainBlurMesh.position.y = 0.02;
  mainBlurMesh.renderOrder = 6;
  mainRotorPivot.add(mainBlurMesh);

  const tailBlurTex = createRotorBlurTexture(true);
  const tailBlurMat = new THREE.MeshBasicMaterial({
    map: tailBlurTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tailBlurMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), tailBlurMat);
  tailBlurMesh.rotation.y = Math.PI / 2;
  tailBlurMesh.renderOrder = 6;
  tailRotorPivot.add(tailBlurMesh);

  const redLightMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });

  const leftNav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), redLightMat);
  leftNav.position.set(-1.35, 1.05, -0.75);
  bodyPivot.add(leftNav);

  const rightNav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), greenLightMat);
  rightNav.position.set(1.35, 1.05, -0.75);
  bodyPivot.add(rightNav);

  const tailBeaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), beaconMat);
  tailBeaconMesh.position.set(0, 3.35, 5.1);
  bodyPivot.add(tailBeaconMesh);

  // Police flashing red/blue rooftop strobe lights + nose volumetric searchlight cone
  let policeRedLight: THREE.Mesh | undefined;
  let policeBlueLight: THREE.Mesh | undefined;
  let policeSearchlight: THREE.Mesh | undefined;
  if (policeVariant) {
    const barRedMat = new THREE.MeshBasicMaterial({ color: 0xff2640 });
    const barBlueMat = new THREE.MeshBasicMaterial({ color: 0x2570ff });
    policeRedLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), barRedMat);
    policeRedLight.position.set(-0.32, 0.96, -1.9);
    bodyPivot.add(policeRedLight);

    policeBlueLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), barBlueMat);
    policeBlueLight.position.set(0.32, 0.96, -1.9);
    bodyPivot.add(policeBlueLight);

    const coneGeo = new THREE.ConeGeometry(4.2, 22, 16, 1, true);
    coneGeo.translate(0, -11, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    policeSearchlight = new THREE.Mesh(coneGeo, coneMat);
    policeSearchlight.position.set(0, 0.72, -2.15);
    policeSearchlight.rotation.x = 0.42;
    bodyPivot.add(policeSearchlight);
  }

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 10.6), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, 0.03, 0.5);
  root.add(shadowMesh);

  return {
    root,
    bodyPivot,
    fallbackGroup,
    glbGroup,
    mainRotorPivot,
    tailRotorPivot,
    mainBlurMesh,
    tailBlurMesh,
    tailBeaconMesh,
    shadowMesh,
    bulletHoles: [],
    policeRedLight,
    policeBlueLight,
    policeSearchlight,
    paintMats: [],
    policeVariant,
    loaded: false,
  };
}

/** Dynamically swaps livery palette onto an already-loaded helicopter model. */
export function applyPoliceLivery(
  model: HelicopterModel,
  variant: PoliceHeliVariant | null
): void {
  model.policeVariant = variant;
  if (!variant) return;
  const pal = POLICE_LIVERY_PALETTES[variant];
  const tex = getPoliceLiveryTexture(variant);
  for (const mat of model.paintMats) {
    mat.map = tex;
    mat.color.set('#ffffff');
    mat.roughness = pal.roughness;
    mat.metalness = pal.metalness;
    mat.needsUpdate = true;
  }
}

export async function loadHelicopterGlb(model: HelicopterModel): Promise<boolean> {
  const gltf = await loadSharedGltf();
  if (!gltf) return false;

  try {
    const staticMeshes: Array<{ name: string; mesh: THREE.Mesh }> = [];
    let bladesMesh: THREE.Mesh | null = null;

    gltf.scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.Mesh;
      const matName = Array.isArray(m.material)
        ? m.material.map((x) => x.name).join(',')
        : m.material?.name ?? '';
      if (m.name.includes('Blades3') || matName.includes('Blades3')) {
        bladesMesh = m;
      } else {
        staticMeshes.push({ name: m.name, mesh: m });
      }
    });

    if (staticMeshes.length === 0) return false;

    const baseEntry = staticMeshes.find((e) => e.name.includes('Base1')) ?? staticMeshes[0];
    const legsEntry = staticMeshes.find((e) => e.name.includes('Legs2'));
    const propCentreEntry = staticMeshes.find((e) => e.name.includes('Propeller_Centre2'));

    baseEntry.mesh.geometry.computeBoundingBox();
    const baseBox = baseEntry.mesh.geometry.boundingBox!;
    const bodyCenterX = (baseBox.min.x + baseBox.max.x) / 2;
    const bodyLengthZ = Math.max(1, baseBox.max.z - baseBox.min.z);

    let skidMinY = baseBox.min.y;
    if (legsEntry) {
      legsEntry.mesh.geometry.computeBoundingBox();
      skidMinY = legsEntry.mesh.geometry.boundingBox!.min.y;
    }

    const scale = TARGET_FUSELAGE_LENGTH_M / bodyLengthZ;
    const bodyCenterZ = (baseBox.min.z + baseBox.max.z) / 2;
    const shiftX = -bodyCenterX;
    const shiftY = -skidMinY;
    const shiftZ = -bodyCenterZ * 0.25;

    while (model.glbGroup.children.length > 0) {
      model.glbGroup.remove(model.glbGroup.children[0]);
    }
    model.paintMats.length = 0;

    for (const entry of staticMeshes) {
      const geo = entry.mesh.geometry.clone();
      geo.translate(shiftX, shiftY, shiftZ);

      const srcMat = entry.mesh.material as THREE.MeshStandardMaterial;
      const mat = srcMat.clone();
      if (entry.name.includes('Window')) {
        mat.map = null;
        mat.color.set(model.policeVariant ? '#182436' : '#0f1c2e');
        mat.roughness = 0.1;
        mat.metalness = 0.68;
        mat.transparent = true;
        mat.opacity = model.policeVariant ? 0.84 : 0.88;
      } else if (entry.name.includes('Base1')) {
        if (!model.policeVariant) {
          mat.map = getCivilianLiveryTexture();
          mat.color.set('#ffffff');
          mat.roughness = 0.34;
          mat.metalness = 0.42;
        } else {
          mat.roughness = Math.max(0.4, mat.roughness ?? 0.62);
          mat.metalness = 0.16;
        }
        model.paintMats.push(mat);
      } else if (entry.name.includes('Legs2')) {
        mat.map = null;
        mat.color.set(model.policeVariant ? '#222730' : '#2a303a');
        mat.roughness = 0.44;
        mat.metalness = 0.58;
      } else if (entry.name.includes('Steps1')) {
        mat.map = null;
        mat.color.set(model.policeVariant ? '#374151' : '#586374');
        mat.roughness = 0.36;
        mat.metalness = 0.74;
      } else if (entry.name.includes('Propeller_Centre2')) {
        mat.map = null;
        mat.color.set('#222731');
        mat.roughness = 0.34;
        mat.metalness = 0.72;
      } else if (entry.name.includes('Exhasts2')) {
        mat.map = null;
        mat.color.set('#443934');
        mat.roughness = 0.4;
        mat.metalness = 0.78;
      } else if (entry.name.includes('lambert16')) {
        mat.map = null;
        mat.color.set('#202630');
        mat.roughness = 0.62;
        mat.metalness = 0.25;
      } else {
        mat.roughness = Math.max(0.42, mat.roughness ?? 0.65);
        mat.metalness = 0.2;
      }
      mat.needsUpdate = true;

      const m = new THREE.Mesh(geo, mat);
      m.name = entry.name;
      m.castShadow = false;
      m.receiveShadow = false;
      m.scale.setScalar(scale);
      model.glbGroup.add(m);
    }

    if (model.policeVariant) {
      applyPoliceLivery(model, model.policeVariant);
    }

    const mastTopRaw = new THREE.Vector3(0, 347.74, -37.34 + shiftZ);
    if (propCentreEntry) {
      propCentreEntry.mesh.geometry.computeBoundingBox();
      const pb = propCentreEntry.mesh.geometry.boundingBox!;
      mastTopRaw.set(
        (pb.min.x + pb.max.x) / 2 + shiftX,
        pb.max.y + shiftY - 1.5,
        (pb.min.z + pb.max.z) / 2 + shiftZ
      );
    }

    if (bladesMesh) {
      const { mainGeo, tailGeo } = splitBladeGeometryByZ(
        (bladesMesh as THREE.Mesh).geometry,
        BLADE_SPLIT_Z
      );

      const mainBox = mainGeo.boundingBox!;
      const tailBox = tailGeo.boundingBox!;
      const mainCenter = mainBox.getCenter(new THREE.Vector3());
      const tailCenter = tailBox.getCenter(new THREE.Vector3());

      const bladeToBody = new THREE.Vector3().subVectors(mastTopRaw, mainCenter);
      const tailMountRaw = new THREE.Vector3().addVectors(tailCenter, bladeToBody);

      mainGeo.translate(-mainCenter.x, -mainCenter.y, -mainCenter.z);
      tailGeo.translate(-tailCenter.x, -tailCenter.y, -tailCenter.z);

      const srcBladeMat = (bladesMesh as THREE.Mesh).material as THREE.MeshStandardMaterial;
      const bladeMat = srcBladeMat.clone();
      bladeMat.map = null;
      bladeMat.side = THREE.DoubleSide;
      bladeMat.roughness = 0.36;
      bladeMat.metalness = 0.38;
      bladeMat.color.set(model.policeVariant ? '#2b313a' : '#1b1f26');
      bladeMat.needsUpdate = true;

      const fbMain = model.mainRotorPivot.getObjectByName('fallback_main_blades');
      if (fbMain) model.mainRotorPivot.remove(fbMain);
      const fbTail = model.tailRotorPivot.getObjectByName('fallback_tail_blades');
      if (fbTail) model.tailRotorPivot.remove(fbTail);

      const mainMesh = new THREE.Mesh(mainGeo, bladeMat);
      mainMesh.name = 'glb_main_rotor_blades';
      mainMesh.scale.setScalar(scale);
      model.mainRotorPivot.position.copy(mastTopRaw).multiplyScalar(scale);
      model.mainRotorPivot.add(mainMesh);

      const tailMesh = new THREE.Mesh(tailGeo, bladeMat);
      tailMesh.name = 'glb_tail_rotor_blades';
      tailMesh.scale.setScalar(scale);
      model.tailRotorPivot.position.copy(tailMountRaw).multiplyScalar(scale);
      model.tailRotorPivot.add(tailMesh);

      const mainSpan = Math.max(
        mainBox.max.x - mainBox.min.x,
        mainBox.max.z - mainBox.min.z
      ) * scale;
      const tailSpan = Math.max(
        tailBox.max.y - tailBox.min.y,
        tailBox.max.z - tailBox.min.z
      ) * scale;
      model.mainBlurMesh.geometry.dispose();
      model.mainBlurMesh.geometry = new THREE.PlaneGeometry(mainSpan * 1.02, mainSpan * 1.02);
      model.tailBlurMesh.geometry.dispose();
      model.tailBlurMesh.geometry = new THREE.PlaneGeometry(tailSpan * 1.06, tailSpan * 1.06);

      const finTopY = (baseBox.max.y + shiftY) * scale;
      const finBackZ = (baseBox.max.z + shiftZ) * scale;
      model.tailBeaconMesh.position.set(0, finTopY + 0.03, finBackZ - 0.52);

      const cabinHalfW = ((baseBox.max.x - baseBox.min.x) / 2) * scale;
      const navY = (baseBox.min.y + 115 + shiftY) * scale;
      const navZ = (-165 + shiftZ) * scale;
      model.bodyPivot.children.forEach((child) => {
        if (
          child === model.tailBeaconMesh ||
          child === model.policeRedLight ||
          child === model.policeBlueLight ||
          child === model.policeSearchlight
        ) {
          return;
        }
        if ((child as THREE.Mesh).isMesh) {
          const cm = child as THREE.Mesh;
          if (cm.position.x < -0.5) cm.position.set(-cabinHalfW - 0.03, navY, navZ);
          else if (cm.position.x > 0.5) cm.position.set(cabinHalfW + 0.03, navY, navZ);
        }
      });

      // Align police strobe bars cleanly on the lower front fuselage/skid brow
      if (model.policeRedLight && model.policeBlueLight) {
        model.policeRedLight.position.set(-cabinHalfW * 0.65, 0.72, -1.95);
        model.policeBlueLight.position.set(cabinHalfW * 0.65, 0.72, -1.95);
      }
      if (model.policeSearchlight) {
        model.policeSearchlight.position.set(0, 0.68, -2.2);
      }
    }

    model.fallbackGroup.visible = false;
    model.glbGroup.visible = true;
    model.loaded = true;
    return true;
  } catch (err) {
    console.warn('Failed to prepare helicopter GLB:', err);
    return false;
  }
}

export function clearHelicopterBulletHoles(model: HelicopterModel): void {
  for (const h of model.bulletHoles) {
    model.bodyPivot.remove(h);
  }
  model.bulletHoles.length = 0;
}

export function applyHelicopterPose(
  model: HelicopterModel,
  heli: HelicopterState,
  timeSec: number
): void {
  model.root.position.set(heli.x, heli.y, heli.z);
  model.root.rotation.y = heli.yaw;

  const flexY = -heli.skidCompression * 0.14;
  model.bodyPivot.position.y = Math.max(-0.08, flexY);
  model.bodyPivot.rotation.set(heli.pitch, 0, heli.roll);

  model.mainRotorPivot.rotation.y = heli.mainRotorAngle;
  model.tailRotorPivot.rotation.x = heli.tailRotorAngle;
  model.tailRotorPivot.visible = !heli.tailRotorLost && !heli.exploded;

  const mainMat = model.mainBlurMesh.material as THREE.MeshBasicMaterial;
  const tailMat = model.tailBlurMesh.material as THREE.MeshBasicMaterial;
  mainMat.opacity = heli.exploded ? 0 : heli.rotorBlur * 0.82;
  tailMat.opacity = heli.exploded || heli.tailRotorLost ? 0 : heli.rotorBlur * 0.52;
  model.mainBlurMesh.visible = !heli.exploded && heli.rotorBlur > 0.02;
  model.tailBlurMesh.visible = !heli.exploded && !heli.tailRotorLost && heli.rotorBlur > 0.02;

  // Darken paint progressively after fiery wreck explosion; restore on respawn
  for (const mat of model.paintMats) {
    if (heli.exploded) {
      mat.color.set('#1f1d1b');
    } else if (heli.damageState === 'burning') {
      mat.color.set('#6e5546');
    } else {
      mat.color.set('#ffffff');
    }
  }

  const blinkFreq = heli.engineOn ? 2.2 : 0.75;
  const blinkOn = Math.sin(timeSec * Math.PI * 2 * blinkFreq) > 0.35;
  (model.tailBeaconMesh.material as THREE.MeshBasicMaterial).color.setHex(
    heli.exploded ? 0x1a0909 : blinkOn ? 0xff2a2a : 0x450d0d
  );

  // Police strobe bar flashing red/blue + searchlight cone
  if (model.policeRedLight && model.policeBlueLight) {
    const alive = !heli.exploded && heli.damageState !== 'crashed';
    const flash = Math.sin(timeSec * Math.PI * 2 * 3.8);
    (model.policeRedLight.material as THREE.MeshBasicMaterial).color.setHex(
      alive && flash > 0 ? 0xff2442 : 0x3b0c12
    );
    (model.policeBlueLight.material as THREE.MeshBasicMaterial).color.setHex(
      alive && flash <= 0 ? 0x2578ff : 0x0b1f45
    );
    if (model.policeSearchlight) {
      model.policeSearchlight.visible = alive && !heli.grounded && heli.agl > 4;
    }
  }

  const agl = Math.max(0, heli.agl);
  model.shadowMesh.position.set(0, -agl + 0.04, 0.3);
  const shScale = 1 + Math.min(1.15, agl * 0.032);
  model.shadowMesh.scale.set(shScale, shScale, 1);
  const shMat = model.shadowMesh.material as THREE.MeshBasicMaterial;
  shMat.opacity = Math.max(0.06, 0.46 * Math.exp(-agl * 0.045));
}
