import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BOAT_DECK_LIFT_M, BOAT_HALF_L, BOAT_KEEL_DRAFT_M, BoatLivery, BoatState } from './boat';
import { createBoatSpray, type BoatSpray } from './boatSpray';

/** Subida visual del casco sobre la línea de flotación (m). */
export { BOAT_DECK_LIFT_M };

export interface BoatModel {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  fallbackGroup: THREE.Group;
  glbGroup: THREE.Group;
  radarPivot: THREE.Group | null;
  steeringWheelPivot: THREE.Group | null;
  wakeGroup: THREE.Group;
  /** Gotas, rociado y espuma de estela (partículas reales, reemplaza las líneas blancas). */
  spray: BoatSpray;
  wakeLeftMesh: THREE.Mesh;
  wakeRightMesh: THREE.Mesh;
  roosterMesh: THREE.Mesh;
  policeRedDome?: THREE.Mesh;
  policeBlueDome?: THREE.Mesh;
  policeRedGlow?: THREE.Mesh;
  policeBlueGlow?: THREE.Mesh;
  paintMats: THREE.MeshStandardMaterial[];
  bulletHoles: THREE.Mesh[];
  livery: BoatLivery;
  loaded: boolean;
}

const BOAT_GLB_URL = '/assets/boats/lancha_policial.glb';
const TARGET_BOAT_LENGTH_M = BOAT_HALF_L * 2; // 7.10m sport cruiser length

let cachedBoatGltfPromise: Promise<GLTF | null> | null = null;
const liveryTexCache = new Map<string, THREE.CanvasTexture>();

function isPhone(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}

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
        if (!img?.width || !img?.height) continue;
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

function loadSharedBoatGltf(): Promise<GLTF | null> {
  if (!cachedBoatGltfPromise) {
    const loader = new GLTFLoader();
    cachedBoatGltfPromise = new Promise((resolve) => {
      loader.load(
        BOAT_GLB_URL,
        (gltf) => {
          if (isPhone()) shrinkTextures(gltf.scene, 512);
          resolve(gltf);
        },
        undefined,
        () => resolve(null)
      );
    });
  }
  return cachedBoatGltfPromise;
}

interface BoatPalette {
  hullPrimary: string;
  hullSecondary: string;
  stripe: string;
  bottom: string;
  cabinSide: string;
  cabinRoof: string;
  deck: string;
}

const BOAT_PALETTES: Record<BoatLivery, BoatPalette> = {
  civilian_sport: {
    hullPrimary: '#f1f5f9',
    hullSecondary: '#1e293b',
    stripe: '#f97316',
    bottom: '#182230',
    cabinSide: '#e2e8f0',
    cabinRoof: '#f8fafc',
    deck: '#eef2f6',
  },
  civilian_teal: {
    hullPrimary: '#1f2937',
    hullSecondary: '#0f172a',
    stripe: '#06b6d4',
    bottom: '#0b1320',
    cabinSide: '#334155',
    cabinRoof: '#e2e8f0',
    deck: '#dce3ec',
  },
  police_blue: {
    hullPrimary: '#1d4ed8',
    hullSecondary: '#172554',
    stripe: '#f8fafc',
    bottom: '#0b1736',
    cabinSide: '#1e40af',
    cabinRoof: '#1e3a8a',
    deck: '#cbd5e1',
  },
};

function getBoatHullTexture(livery: BoatLivery, part: 'hull' | 'cabin' | 'deck'): THREE.CanvasTexture {
  const key = `${livery}:${part}`;
  const cached = liveryTexCache.get(key);
  if (cached) return cached;

  const pal = BOAT_PALETTES[livery];
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (part === 'hull') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, pal.hullPrimary);
    grad.addColorStop(0.58, pal.hullPrimary);
    grad.addColorStop(0.62, pal.stripe);
    grad.addColorStop(0.70, pal.stripe);
    grad.addColorStop(0.74, pal.hullSecondary);
    grad.addColorStop(1, pal.bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle fiberglass sheen & waterline ribs
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, size * 0.14, size, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, size * 0.75, size, 4);
  } else if (part === 'cabin') {
    ctx.fillStyle = pal.cabinSide;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = pal.stripe;
    ctx.fillRect(0, size * 0.74, size, size * 0.08);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 1; i < 4; i++) {
      ctx.fillRect((size * i) / 4, 0, 2, size);
    }
  } else {
    ctx.fillStyle = pal.deck;
    ctx.fillRect(0, 0, size, size);
    // Subtle marine non-skid diamond grit lines
    ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
    for (let y = 0; y < size; y += 16) {
      ctx.fillRect(0, y, size, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  liveryTexCache.set(key, tex);
  return tex;
}

function createWakeTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.28, 'rgba(224, 248, 255, 0.74)');
  grad.addColorStop(0.7, 'rgba(165, 243, 252, 0.34)');
  grad.addColorStop(1.0, 'rgba(165, 243, 252, 0.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(w * 0.32, 0);
  ctx.lineTo(w * 0.68, 0);
  ctx.lineTo(w * 0.95, h);
  ctx.lineTo(w * 0.05, h);
  ctx.closePath();
  ctx.fill();

  // Frothy bubbly streak filaments
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  for (let i = 0; i < 16; i++) {
    const sx = w * (0.18 + ((i * 37) % 64) / 100);
    const sy = h * ((i * 19) % 80) / 100;
    const sw = 4 + (i % 4) * 3;
    const sh = 14 + (i % 5) * 8;
    ctx.fillRect(sx, sy, sw, sh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildFallbackBoat(livery: BoatLivery): THREE.Group {
  const pal = BOAT_PALETTES[livery];
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: pal.hullPrimary, roughness: 0.35, metalness: 0.15 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: pal.stripe, roughness: 0.38 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: pal.cabinSide, roughness: 0.42 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x162436, transparent: true, opacity: 0.55 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.88, 6.4), hullMat);
  hull.position.set(0, 0.08, 0.15);
  g.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.18, 1.85, 4), hullMat);
  bow.rotation.y = Math.PI / 4;
  bow.rotation.x = -Math.PI / 2;
  bow.scale.set(1, 1, 0.48);
  bow.position.set(0, 0.14, -3.55);
  g.add(bow);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.16, 6.3), stripeMat);
  stripe.position.set(0, 0.32, 0.15);
  g.add(stripe);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.92, 2.2), cabinMat);
  cabin.position.set(0, 0.92, -0.35);
  g.add(cabin);

  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.48, 0.72), glassMat);
  shield.position.set(0, 1.05, -1.25);
  shield.rotation.x = 0.28;
  g.add(shield);

  return g;
}

/**
 * Re-parents a node into a freshly centered pivot so rotating the pivot spins around
 * the sub-part's true geometric centroid (e.g. roof radar bar or helm steering wheel).
 */
function wrapNodeInCentroidPivot(node: THREE.Object3D, name: string): THREE.Group {
  node.updateMatrixWorld(true);
  const parent = node.parent;
  const box = new THREE.Box3().setFromObject(node);
  const centerWorld = box.getCenter(new THREE.Vector3());

  const pivot = new THREE.Group();
  pivot.name = name;

  if (parent) {
    parent.updateMatrixWorld(true);
    const centerLocal = parent.worldToLocal(centerWorld.clone());
    pivot.position.copy(centerLocal);
    parent.add(pivot);
    pivot.attach(node);
  }
  return pivot;
}

function getAncestryNames(obj: THREE.Object3D): string {
  let out = obj.name || '';
  let p = obj.parent;
  while (p) {
    if (p.name) out += ' ' + p.name;
    p = p.parent;
  }
  return out;
}

export function createBoatShell(livery: BoatLivery): BoatModel {
  const root = new THREE.Group();
  root.name = `genesis_boat_${livery}`;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'boat_body_pivot';
  bodyPivot.rotation.order = 'YXZ';
  root.add(bodyPivot);

  const fallbackGroup = buildFallbackBoat(livery);
  const glbGroup = new THREE.Group();
  glbGroup.name = 'boat_glb_group';
  glbGroup.visible = false;
  bodyPivot.add(fallbackGroup);
  bodyPivot.add(glbGroup);

  const wakeTex = createWakeTexture();
  const wakeMat = new THREE.MeshBasicMaterial({
    map: wakeTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const wakeGroup = new THREE.Group();
  wakeGroup.name = 'boat_wake_vfx';
  const wakeGeo = new THREE.PlaneGeometry(1.15, 7.6);
  wakeGeo.rotateX(-Math.PI / 2);
  wakeGeo.translate(0, 0, 3.8);

  const wakeLeftMesh = new THREE.Mesh(wakeGeo, wakeMat.clone());
  wakeLeftMesh.position.set(-0.98, -0.22, 1.45);
  wakeLeftMesh.rotation.y = -0.26;
  wakeLeftMesh.renderOrder = 4;

  const wakeRightMesh = new THREE.Mesh(wakeGeo, wakeMat.clone());
  wakeRightMesh.position.set(0.98, -0.22, 1.45);
  wakeRightMesh.rotation.y = 0.26;
  wakeRightMesh.renderOrder = 4;

  const roosterGeo = new THREE.PlaneGeometry(1.35, 5.2);
  roosterGeo.rotateX(-Math.PI / 2 + 0.14);
  roosterGeo.translate(0, 0.08, 2.6);
  const roosterMesh = new THREE.Mesh(roosterGeo, wakeMat.clone());
  roosterMesh.position.set(0, -0.18, 3.2);
  roosterMesh.renderOrder = 4;

  wakeGroup.add(wakeLeftMesh, wakeRightMesh, roosterMesh);
  wakeGroup.visible = false;
  root.add(wakeGroup);

  return {
    root,
    spray: createBoatSpray(),
    bodyPivot,
    fallbackGroup,
    glbGroup,
    radarPivot: null,
    steeringWheelPivot: null,
    wakeGroup,
    wakeLeftMesh,
    wakeRightMesh,
    roosterMesh,
    paintMats: [],
    bulletHoles: [],
    livery,
    loaded: false,
  };
}

export async function loadBoatGlb(model: BoatModel): Promise<boolean> {
  const gltf = await loadSharedBoatGltf();
  if (!gltf) return false;

  try {
    const clone = gltf.scene.clone(true);
    // Original GLB faces bow along +Z. Rotate PI around Y so bow aligns with Three.js -Z forward!
    const orientWrap = new THREE.Group();
    orientWrap.name = 'boat_orient_wrap';
    orientWrap.rotation.y = Math.PI;
    orientWrap.add(clone);
    orientWrap.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(orientWrap);
    const size = rawBox.getSize(new THREE.Vector3());
    const center = rawBox.getCenter(new THREE.Vector3());
    const scale = TARGET_BOAT_LENGTH_M / Math.max(1, size.z);

    orientWrap.scale.setScalar(scale);
    // Keel ~0.12m below waterline y=0. The cockpit floor must sit ABOVE the water surface,
    // otherwise the transparent sea is drawn over it and the interior looks flooded.
    orientWrap.position.set(
      -center.x * scale,
      -rawBox.min.y * scale - BOAT_KEEL_DRAFT_M,
      -center.z * scale
    );
    orientWrap.updateMatrixWorld(true);

    while (model.glbGroup.children.length > 0) {
      model.glbGroup.remove(model.glbGroup.children[0]);
    }
    model.paintMats.length = 0;

    const isPolice = model.livery === 'police_blue';
    const pal = BOAT_PALETTES[model.livery];
    const hullTex = getBoatHullTexture(model.livery, 'hull');
    const cabinTex = getBoatHullTexture(model.livery, 'cabin');
    const deckTex = getBoatHullTexture(model.livery, 'deck');

    let radarNode: THREE.Object3D | null = null;
    let wheelNode: THREE.Object3D | null = null;
    let redDomeMesh: THREE.Mesh | null = null;
    let blueDomeMesh: THREE.Mesh | null = null;

    clone.traverse((obj) => {
      if (obj.name.includes('Radar_ScannerBar')) {
        radarNode = obj;
      } else if (obj.name === '_81') {
        wheelNode = obj;
      }

      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;

      const ancestry = getAncestryNames(mesh);

      // Hide POLICE decals on all civilian boats!
      if (ancestry.includes('POLICE_Decal')) {
        mesh.visible = isPolice;
        if (!isPolice) return;
      }

      // Hide or configure Stern Police Strobes (_125 Red Port, _128 Blue Starboard)
      if (ancestry.includes('Beacon_')) {
        if (!isPolice) {
          mesh.visible = false;
          return;
        }
        mesh.visible = true;
        if (ancestry.includes('Beacon_Dome_Red')) {
          redDomeMesh = mesh;
          return;
        }
        if (ancestry.includes('Beacon_Dome_Blue')) {
          blueDomeMesh = mesh;
          return;
        }
      }

      const origMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      if (!origMat) return;
      const mat = origMat.clone();
      const matName = origMat.name || '';

      if (matName === 'material_8') {
        // Marine windshield glass
        mat.color.set(isPolice ? '#102138' : '#18324a');
        mat.transparent = true;
        mat.opacity = 0.42;
        mat.roughness = 0.08;
        mat.metalness = 0.45;
      } else if (ancestry.includes('Hull_Side_') || ancestry.includes('Hull_Transom_')) {
        // Main hull sides & transom -> sharp painted livery!
        mat.map = hullTex;
        mat.color.set('#ffffff');
        mat.roughness = 0.34;
        mat.metalness = 0.16;
        model.paintMats.push(mat);
      } else if (ancestry.includes('Hull_Bottom_')) {
        mat.map = null;
        mat.color.set(pal.bottom);
        mat.roughness = 0.46;
        mat.metalness = 0.14;
      } else if (ancestry.includes('Cabin_LowerSide_') || ancestry.includes('Cabin_FrontApron_')) {
        mat.map = cabinTex;
        mat.color.set('#ffffff');
        mat.roughness = 0.38;
        mat.metalness = 0.14;
        model.paintMats.push(mat);
      } else if (ancestry.includes('Cabin_Roof_')) {
        mat.map = null;
        mat.color.set(pal.cabinRoof);
        mat.roughness = 0.38;
        mat.metalness = 0.12;
        model.paintMats.push(mat);
      } else if (
        ancestry.includes('Forward_Deck_') ||
        ancestry.includes('Bow_RaisedDeck_') ||
        ancestry.includes('Side_GunwaleDeck_') ||
        ancestry.includes('Stern_DeckCap_') ||
        ancestry.includes('Cockpit_InnerWall_') ||
        ancestry.includes('Cabin_APillar_') ||
        ancestry.includes('Cabin_CPillar_')
      ) {
        mat.map = deckTex;
        mat.color.set('#ffffff');
        mat.roughness = 0.52;
        mat.metalness = 0.08;
      } else if (matName === 'material_11' || matName === 'material_12') {
        if (!isPolice) {
          mat.color.set('#334155');
          mat.emissive.set('#000000');
        }
      }

      mat.needsUpdate = true;
      mesh.material = mat;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
    });

    if (redDomeMesh) {
      const rm = redDomeMesh as THREE.Mesh;
      rm.material = new THREE.MeshBasicMaterial({ color: 0xff2442 });
      model.policeRedDome = rm;
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 6),
        new THREE.MeshBasicMaterial({
          color: 0xff2442,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      rm.add(halo);
      model.policeRedGlow = halo;
    }

    if (blueDomeMesh) {
      const bm = blueDomeMesh as THREE.Mesh;
      bm.material = new THREE.MeshBasicMaterial({ color: 0x2578ff });
      model.policeBlueDome = bm;
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 6),
        new THREE.MeshBasicMaterial({
          color: 0x2578ff,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      bm.add(halo);
      model.policeBlueGlow = halo;
    }

    if (radarNode) {
      model.radarPivot = wrapNodeInCentroidPivot(radarNode, 'boat_radar_pivot');
    }
    if (wheelNode) {
      model.steeringWheelPivot = wrapNodeInCentroidPivot(wheelNode, 'boat_wheel_pivot');
    }

    model.glbGroup.add(orientWrap);
    model.fallbackGroup.visible = false;
    model.glbGroup.visible = true;
    model.loaded = true;
    return true;
  } catch (err) {
    console.warn('Failed to prepare boat GLB:', err);
    return false;
  }
}

export function clearBoatBulletHoles(model: BoatModel): void {
  for (const h of model.bulletHoles) {
    model.bodyPivot.remove(h);
  }
  model.bulletHoles.length = 0;
}

export function applyBoatPose(model: BoatModel, boat: BoatState, timeSec: number): void {
  model.root.position.set(boat.x, boat.y, boat.z);
  model.root.rotation.y = boat.yaw;
  model.bodyPivot.rotation.set(boat.pitch, 0, boat.roll, 'YXZ');
  // Cubierta un poco más alta que el agua: solo visual, la física del barco no cambia.
  model.bodyPivot.position.y = BOAT_DECK_LIFT_M;

  if (model.radarPivot) {
    model.radarPivot.rotation.y = boat.radarAngle;
  }
  if (model.steeringWheelPivot) {
    model.steeringWheelPivot.rotation.z = -boat.steerAngle * 0.72;
  }

  // Damage scorching tint
  for (const mat of model.paintMats) {
    if (boat.sunk) {
      mat.color.set('#262423');
    } else if (boat.damageState === 'burning') {
      mat.color.set('#6e5546');
    } else {
      mat.color.set('#ffffff');
    }
  }

  // Police flashing red/blue stern beacons
  if (model.policeRedDome && model.policeBlueDome) {
    const alive = !boat.sunk && boat.damageState !== 'burning';
    const flash = Math.sin(timeSec * Math.PI * 2 * 4.2);
    const redOn = alive && flash > 0;
    const blueOn = alive && flash <= 0;
    (model.policeRedDome.material as THREE.MeshBasicMaterial).color.setHex(
      redOn ? 0xff2846 : 0x3b0c12
    );
    (model.policeBlueDome.material as THREE.MeshBasicMaterial).color.setHex(
      blueOn ? 0x2a7bff : 0x0b1f45
    );
    if (model.policeRedGlow) model.policeRedGlow.visible = redOn;
    if (model.policeBlueGlow) model.policeBlueGlow.visible = blueOn;
  }

  // Estela: partículas de agua reales (gotas de popa, rociado y espuma en V).
  // Las antiguas líneas blancas (wakeLeft/wakeRight/rooster) quedan ocultas.
  model.wakeGroup.visible = false;
  const sprayObj = model.spray.object;
  if (!sprayObj.parent && model.root.parent) {
    model.root.parent.add(sprayObj); // en el espacio del mundo, no sigue al barco
  }
  model.spray.update(boat, timeSec);
}
