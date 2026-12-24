import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { StaticBox, WeaponId } from './types';

export const SHOP_POS = { x: -9, z: 20 };
export const isNearShop = (x: number, z: number) => Math.hypot(x - SHOP_POS.x, z - (SHOP_POS.z + 0.9)) < 2.6;

/** Puesto de armería: pared, mostrador, toldo y rótulo. */
export function buildGunShop(scene: THREE.Scene, boxes: StaticBox[]): THREE.Group {
  const shop = new THREE.Group();
  shop.position.set(SHOP_POS.x, 0, SHOP_POS.z);
  // Las piezas fijas se agrupan por color: un solo dibujo por material
  const parts = new Map<number, THREE.BufferGeometry[]>();
  const glow = new Set([0xffd27a]);
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateX(rx);
    g.translate(x, y, z);
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color)!.push(g);
  };
  const WOOD = [0x6b4a30, 0x5c3f29], STEEL = 0x23262d, BRASS = 0xc9a24a, OLIVE = 0x4f5b34;
  for (let i = 0; i < 16; i++) box(0.29, 3, 0.14, WOOD[i % 2], -2.175 + i * 0.29, 1.5, -1.3); // tablones
  box(4.3, 1.62, 0.04, 0x2f343c, 0, 2.2, -1.21); // panel de armas
  for (const y of [2.49, 2.01, 1.53]) box(4.2, 0.035, 0.08, STEEL, 0, y, -1.17);
  for (const s of [-1, 1]) {
    box(0.16, 3.2, 0.16, STEEL, s * 2.32, 1.6, -1.25);
    box(0.1, 2.75, 0.1, STEEL, s * 2.32, 1.375, 0.55); // postes del toldo
    box(0.05, 1.62, 0.05, BRASS, s * 2.17, 2.2, -1.17);
    box(0.14, 0.2, 0.14, 0xffd27a, s * 1.95, 2.55, 0.5); // faroles
  }
  for (let i = 0; i < 12; i++) {
    const c = i % 2 ? 0xe8dcc0 : 0x9e2b25;
    box(0.4, 0.06, 2.05, c, -2.2 + i * 0.4, 2.92, -0.35, 0.16); // toldo
    box(0.4, 0.2, 0.04, c, -2.2 + i * 0.4, 2.66, 0.67);
  }
  box(3.4, 0.9, 0.5, WOOD[1], 0, 0.45, 0.5); // mostrador
  for (let i = 0; i < 4; i++) box(0.74, 0.64, 0.04, WOOD[0], -1.23 + i * 0.82, 0.46, 0.76);
  box(3.56, 0.08, 0.72, STEEL, 0, 0.95, 0.5);
  box(3.56, 0.035, 0.03, BRASS, 0, 0.95, 0.87);
  box(3.45, 0.09, 0.56, STEEL, 0, 0.045, 0.5);
  for (const [x, y, z] of [[-2, 0.2, 0.3], [-2, 0.6, 0.3], [2, 0.2, 0.3]]) {
    box(0.48, 0.38, 0.42, OLIVE, x, y, z); // cajas de munición
    box(0.5, 0.05, 0.44, STEEL, x, y + 0.1, z);
  }
  for (let i = 0; i < 5; i++) box(0.05, 0.11, 0.05, BRASS, 0.95 + i * 0.09, 1.045, 0.55); // balas
  box(0.42, 0.16, 0.28, OLIVE, -1.2, 1.07, 0.5);
  box(2.6, 0.02, 1.3, 0x3a2020, 0, 0.011, 1.5); // tapete
  box(2.85, 0.62, 0.08, BRASS, 0, 3.4, 0.6); // marco del rótulo
  for (const [color, list] of parts) {
    const material = glow.has(color)
      ? new THREE.MeshBasicMaterial({ color })
      : new THREE.MeshStandardMaterial({ color, roughness: color === BRASS ? 0.4 : 0.8, metalness: color === BRASS ? 0.6 : 0 });
    shop.add(new THREE.Mesh(mergeGeometries(list), material));
    list.forEach((g) => g.dispose());
  }

  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 48;
    const g = c.getContext('2d')!;
    g.fillStyle = '#15133d';
    g.fillRect(0, 0, 256, 48);
    g.fillStyle = '#ffd23a';
    g.font = '900 34px Impact, sans-serif';
    g.textAlign = 'center';
    g.fillText('ARMERÍA', 128, 37);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.48), new THREE.MeshBasicMaterial({ map }));
    sign.position.set(0, 3.4, 0.645);
    shop.add(sign);
  }
  scene.add(shop);
  const solid = (id: string, z0: number, z1: number, w: number, h: number) =>
    boxes.push({ id, minX: SHOP_POS.x - w, maxX: SHOP_POS.x + w, minY: 0, maxY: h, minZ: SHOP_POS.z + z0, maxZ: SHOP_POS.z + z1, climbable: false });
  solid('shop-wall', -1.4, -1.2, 2.3, 3);
  solid('shop-counter', 0.2, 0.85, 1.75, 1);
  for (const s of [-1, 1]) boxes.push({ id: `shop-post${s}`, minX: SHOP_POS.x + s * 2.32 - 0.08, maxX: SHOP_POS.x + s * 2.32 + 0.08, minY: 0, maxY: 2.75, minZ: SHOP_POS.z + 0.47, maxZ: SHOP_POS.z + 0.63, climbable: false });
  return shop;
}

/** Cuelga en la pared copias de los modelos reales de las armas del juego. */
/** Orden fijo de las armas en la armería (la cámara y las flechas lo usan). */
export const SHOP_ORDER: WeaponId[] = ['bat', 'crowbar', 'pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper'];

export function hangWeapons(shop: THREE.Group, models: THREE.Object3D[]): THREE.Group[] {
  const slots: THREE.Group[] = [];
  models.forEach((model, i) => {
    const copy = model.clone(true);
    copy.traverse((o) => (o.visible = true));
    copy.position.set(0, 0, 0);
    copy.rotation.set(0, Math.PI / 2, 0); // de perfil contra la pared
    copy.scale.setScalar(1);
    const bounds = new THREE.Box3().setFromObject(copy);
    const size = bounds.getSize(new THREE.Vector3());
    const holder = new THREE.Group();
    // Las armas largas en vertical se acuestan
    if (size.y > size.x) holder.rotation.z = Math.PI / 2;
    const k = 0.92 / Math.max(size.x, size.y, 0.01);
    holder.scale.setScalar(Math.min(k, 1.6));
    copy.position.sub(bounds.getCenter(new THREE.Vector3()));
    holder.add(copy);
    const slot = new THREE.Group();
    slot.position.set(((i % 4) - 1.5) * 1.1, 2.7 - Math.floor(i / 4) * 0.48, -1.1);
    slot.add(holder);
    shop.add(slot);
    slots.push(slot);
  });
  return slots;
}
