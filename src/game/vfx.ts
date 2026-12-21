import * as THREE from 'three';
import { DebrisPartKind } from './physics';

export function createSoftFlameTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const drawLick = (
    cx: number,
    baseY: number,
    halfW: number,
    height: number,
    leanX: number,
    c0: string,
    c1: string,
    c2: string
  ) => {
    const grad = ctx.createRadialGradient(
      cx + leanX * 0.25,
      baseY - height * 0.25,
      halfW * 0.06,
      cx + leanX * 0.45,
      baseY - height * 0.44,
      Math.max(halfW * 1.18, height * 0.62)
    );
    grad.addColorStop(0.0, c0);
    grad.addColorStop(0.38, c1);
    grad.addColorStop(0.76, c2);
    grad.addColorStop(1.0, 'rgba(255, 70, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx + leanX, baseY - height);
    ctx.bezierCurveTo(
      cx + halfW * 1.05 + leanX * 0.45,
      baseY - height * 0.58,
      cx + halfW * 1.24,
      baseY - height * 0.08,
      cx,
      baseY
    );
    ctx.bezierCurveTo(
      cx - halfW * 1.24,
      baseY - height * 0.08,
      cx - halfW * 0.96 + leanX * 0.35,
      baseY - height * 0.52,
      cx + leanX,
      baseY - height
    );
    ctx.closePath();
    ctx.fill();
  };

  // Back billowing orange outer tongues with slight asymmetric curl
  drawLick(size * 0.35, size * 0.85, size * 0.2, size * 0.58, -size * 0.05, 'rgba(255, 224, 90, 0.9)', 'rgba(255, 118, 8, 0.8)', 'rgba(220, 42, 4, 0.22)');
  drawLick(size * 0.66, size * 0.85, size * 0.19, size * 0.55, size * 0.06, 'rgba(255, 220, 82, 0.88)', 'rgba(255, 112, 8, 0.78)', 'rgba(215, 38, 4, 0.2)');
  drawLick(size * 0.47, size * 0.86, size * 0.25, size * 0.75, size * 0.04, 'rgba(255, 252, 200, 0.98)', 'rgba(255, 190, 32, 0.92)', 'rgba(255, 76, 4, 0.28)');
  drawLick(size * 0.55, size * 0.84, size * 0.18, size * 0.66, -size * 0.04, 'rgba(255, 255, 232, 0.96)', 'rgba(255, 212, 58, 0.88)', 'rgba(255, 92, 8, 0.25)');

  // Incandescent white-gold base pocket
  const core = ctx.createRadialGradient(size * 0.5, size * 0.69, 1, size * 0.5, size * 0.66, size * 0.22);
  core.addColorStop(0.0, 'rgba(255, 255, 250, 1.0)');
  core.addColorStop(0.55, 'rgba(255, 230, 102, 0.78)');
  core.addColorStop(1.0, 'rgba(255, 140, 20, 0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Strict circular fade mask prevents any hard quad edge
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(size * 0.5, size * 0.52, size * 0.22, size * 0.5, size * 0.52, size * 0.46);
  mask.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  mask.addColorStop(0.7, 'rgba(255, 255, 255, 0.92)');
  mask.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createMetalBulletHoleTexture(): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  // Outer paint chip / radial soot scorch ring
  const soot = ctx.createRadialGradient(c, c, size * 0.14, c, c, size * 0.46);
  soot.addColorStop(0.0, 'rgba(18, 18, 22, 0.86)');
  soot.addColorStop(0.45, 'rgba(32, 30, 32, 0.52)');
  soot.addColorStop(1.0, 'rgba(15, 15, 18, 0.0)');
  ctx.fillStyle = soot;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.46, 0, Math.PI * 2);
  ctx.fill();

  // Bent bare-metal steel lip ring around puncture
  ctx.save();
  ctx.translate(c, c);
  ctx.beginPath();
  const spikes = 12;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2;
    const r = size * (i % 2 === 0 ? 0.25 : 0.19);
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const metalGrad = ctx.createRadialGradient(-size * 0.04, -size * 0.04, size * 0.06, 0, 0, size * 0.26);
  metalGrad.addColorStop(0.0, 'rgba(220, 225, 232, 0.96)');
  metalGrad.addColorStop(0.65, 'rgba(128, 134, 144, 0.94)');
  metalGrad.addColorStop(1.0, 'rgba(42, 46, 54, 0.85)');
  ctx.fillStyle = metalGrad;
  ctx.fill();

  // Tiny radial paint tear streaks
  ctx.strokeStyle = 'rgba(210, 214, 220, 0.58)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * size * 0.18, Math.sin(a) * size * 0.18);
    ctx.lineTo(Math.cos(a) * size * 0.34, Math.sin(a) * size * 0.34);
    ctx.stroke();
  }

  // Deep pitch-black inward puncture cavity
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.135, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6, 7, 10, 0.99)';
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createGlassBulletHoleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  // Subtle milky shattered halo
  const halo = ctx.createRadialGradient(c, c, size * 0.04, c, c, size * 0.44);
  halo.addColorStop(0.0, 'rgba(235, 248, 255, 0.85)');
  halo.addColorStop(0.35, 'rgba(195, 228, 245, 0.38)');
  halo.addColorStop(1.0, 'rgba(180, 220, 240, 0.0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.44, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(c, c);
  // Radial spiderweb crack lines
  ctx.strokeStyle = 'rgba(242, 250, 255, 0.92)';
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + ((i * 37) % 10) * 0.03;
    const len = size * (0.28 + ((i * 19) % 10) * 0.017);
    ctx.lineWidth = i % 2 === 0 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a + 0.08) * len * 0.45, Math.sin(a + 0.08) * len * 0.45);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  // Concentric fracture rings
  for (const r of [0.14, 0.24]) {
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(225, 244, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(0, 0, size * r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Dark puncture dot at center
  ctx.fillStyle = 'rgba(12, 18, 26, 0.95)';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.068, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSoftSmokeTexture(): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 0.5, y: 0.5, r: 0.42, a: 0.58 },
    { x: 0.36, y: 0.46, r: 0.32, a: 0.42 },
    { x: 0.64, y: 0.48, r: 0.31, a: 0.4 },
    { x: 0.48, y: 0.36, r: 0.29, a: 0.38 },
    { x: 0.52, y: 0.62, r: 0.28, a: 0.34 },
  ];
  for (const p of puffs) {
    const g = ctx.createRadialGradient(size * p.x, size * p.y, 2, size * p.x, size * p.y, size * p.r);
    g.addColorStop(0.0, `rgba(255, 255, 255, ${p.a})`);
    g.addColorStop(0.52, `rgba(215, 215, 220, ${p.a * 0.58})`);
    g.addColorStop(1.0, 'rgba(180, 180, 188, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(size * p.x, size * p.y, size * p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createShockwaveTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const c = size * 0.5;
  const g = ctx.createRadialGradient(c, c, size * 0.12, c, c, size * 0.5);
  g.addColorStop(0.0, 'rgba(255, 230, 160, 0.0)');
  g.addColorStop(0.52, 'rgba(255, 195, 105, 0.0)');
  g.addColorStop(0.72, 'rgba(255, 170, 75, 0.58)');
  g.addColorStop(0.84, 'rgba(255, 240, 195, 0.92)');
  g.addColorStop(0.92, 'rgba(255, 120, 35, 0.48)');
  g.addColorStop(1.0, 'rgba(255, 60, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class DebrisGeometryCache {
  private unitBox = new THREE.BoxGeometry(1, 1, 1);
  private cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  private glassShardGeo: THREE.BufferGeometry;
  private creasedHoodGeo: THREE.BufferGeometry;

  constructor() {
    // Jagged triangle glass shard
    const shard = new THREE.BufferGeometry();
    const verts = new Float32Array([
      -0.18, 0, -0.22,
       0.21, 0, -0.05,
      -0.04, 0,  0.24,
      -0.18, 0.025, -0.22,
       0.21, 0.025, -0.05,
      -0.04, 0.025,  0.24,
    ]);
    shard.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    shard.setIndex([0, 1, 2, 5, 4, 3, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]);
    shard.computeVertexNormals();
    this.glassShardGeo = shard;

    // Buckled hood slab (subdivided so center creases upward like a crash-bent hood)
    const hood = new THREE.BoxGeometry(1.38, 0.065, 1.06, 6, 1, 6);
    const pos = hood.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // Slight dome + crash buckle across the middle
      const arch = (1 - Math.min(1, (x / 0.72) ** 2)) * 0.045;
      const buckle = Math.sin((z + 0.53) * Math.PI / 1.06) * 0.085 - Math.abs(x) * 0.03;
      const lip = z < -0.35 ? -0.05 : 0;
      pos.setY(i, y + arch + buckle + lip);
    }
    pos.needsUpdate = true;
    hood.computeVertexNormals();
    this.creasedHoodGeo = hood;
  }

  private addBox(
    g: THREE.Group,
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.unitBox, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = false;
    g.add(m);
    return m;
  }

  buildPart(
    kind: DebrisPartKind,
    paintMat: THREE.Material,
    trimMat: THREE.Material,
    engineMat: THREE.Material,
    chassisMat: THREE.Material,
    glassMat: THREE.Material,
    side = 1
  ): THREE.Object3D {
    const g = new THREE.Group();

    if (kind === 'chassis') {
      // Floorpan + twin frame rails + rockers + slim bent pillar stubs + rear differential/axle
      this.addBox(g, chassisMat, 1.38, 0.1, 2.38, 0, -0.04, 0);
      this.addBox(g, trimMat, 0.11, 0.16, 2.48, -0.52, -0.06, 0, 0, 0.03, 0);
      this.addBox(g, trimMat, 0.11, 0.16, 2.48, 0.52, -0.06, 0, 0, -0.02, 0);
      // Twisted side rocker sills
      this.addBox(g, paintMat, 0.14, 0.13, 1.68, -0.72, 0.02, 0.02, 0.03, 0.04, 0.1);
      this.addBox(g, paintMat, 0.14, 0.13, 1.68, 0.72, 0.02, 0.02, -0.03, -0.04, -0.09);
      // Rear axle & differential pumpkin
      const axle = new THREE.Mesh(this.cylGeo, engineMat);
      axle.scale.set(0.1, 1.54, 0.1);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, -0.1, 0.92);
      g.add(axle);
      this.addBox(g, engineMat, 0.22, 0.18, 0.22, 0, -0.1, 0.92);
      // Slimmer bent A/C pillar stumps protruding upward so hulk reads immediately as a wrecked car shell
      this.addBox(g, chassisMat, 0.06, 0.34, 0.06, -0.65, 0.17, -0.58, -0.3, 0, 0.16);
      this.addBox(g, chassisMat, 0.06, 0.3, 0.06, 0.65, 0.15, -0.58, -0.38, 0, -0.2);
      this.addBox(g, chassisMat, 0.07, 0.28, 0.08, -0.63, 0.14, 0.66, 0.26, 0, 0.12);
      this.addBox(g, chassisMat, 0.07, 0.24, 0.08, 0.63, 0.12, 0.66, 0.2, 0, -0.16);
      // Front firewall bulkhead
      this.addBox(g, trimMat, 1.3, 0.3, 0.08, 0, 0.13, -0.66, -0.12, 0, 0);
      return g;
    }

    if (kind === 'hood') {
      const top = new THREE.Mesh(this.creasedHoodGeo, paintMat);
      top.castShadow = false;
      g.add(top);
      // Raised underside cross-braces & bent nose latch strip
      this.addBox(g, trimMat, 1.18, 0.04, 0.08, 0, -0.025, -0.34);
      this.addBox(g, trimMat, 1.18, 0.04, 0.08, 0, -0.02, 0.28);
      this.addBox(g, trimMat, 0.08, 0.04, 0.72, -0.38, -0.02, -0.03);
      this.addBox(g, trimMat, 0.08, 0.04, 0.72, 0.38, -0.02, -0.03);
      return g;
    }

    if (kind === 'trunk') {
      this.addBox(g, paintMat, 1.3, 0.065, 0.8, 0, 0, 0, 0.06, 0, 0.04);
      // Rear spoiler lip edge + underside stiffening rib
      this.addBox(g, trimMat, 1.28, 0.1, 0.08, 0, 0.045, 0.38, -0.22, 0, 0);
      this.addBox(g, trimMat, 1.05, 0.04, 0.09, 0, -0.035, 0);
      return g;
    }

    if (kind === 'door') {
      // Lower painted door skin + inner trim recess + beltline seal
      this.addBox(g, paintMat, 0.065, 0.46, 0.98, 0, -0.1, 0, 0, 0, 0.04 * side);
      this.addBox(g, trimMat, 0.035, 0.38, 0.88, -0.038 * side, -0.09, 0);
      this.addBox(g, trimMat, 0.075, 0.04, 0.96, 0, 0.125, 0);
      // Sleek continuous upper window frame connected directly into the beltline
      this.addBox(g, paintMat, 0.045, 0.045, 0.76, 0.02 * side, 0.37, 0.05);
      this.addBox(g, paintMat, 0.045, 0.28, 0.045, 0.01 * side, 0.245, -0.37, -0.28, 0, 0);
      this.addBox(g, paintMat, 0.045, 0.26, 0.045, 0.01 * side, 0.245, 0.44, 0.06, 0, 0);
      // Remaining cracked glass sliver seated inside frame
      this.addBox(g, glassMat, 0.016, 0.16, 0.32, 0.008 * side, 0.21, 0.24, 0.04, 0, 0);
      // Door handle & side mirror stub
      this.addBox(g, trimMat, 0.04, 0.035, 0.15, 0.048 * side, 0.02, 0.26);
      this.addBox(g, trimMat, 0.12, 0.075, 0.095, 0.085 * side, 0.145, -0.33);
      return g;
    }

    if (kind === 'roof') {
      // Curved roof skin with bent pillar stubs hanging off corners
      this.addBox(g, paintMat, 1.34, 0.065, 1.36, 0, 0.02, 0, 0.03, 0, -0.05);
      this.addBox(g, trimMat, 1.24, 0.04, 1.24, 0, -0.02, 0);
      this.addBox(g, paintMat, 0.065, 0.26, 0.065, -0.62, -0.12, -0.62, 0.3, 0, 0.22);
      this.addBox(g, paintMat, 0.065, 0.24, 0.065, 0.62, -0.11, -0.62, 0.24, 0, -0.26);
      this.addBox(g, paintMat, 0.075, 0.22, 0.075, -0.62, -0.1, 0.62, -0.28, 0, 0.18);
      this.addBox(g, paintMat, 0.075, 0.2, 0.075, 0.62, -0.09, 0.62, -0.2, 0, -0.24);
      return g;
    }

    if (kind === 'bumper') {
      // Wrap-around bumper bar with bent corner wings + air intake grille slot
      this.addBox(g, trimMat, 1.48, 0.22, 0.14, 0, 0, 0, 0.08, 0, 0.05);
      this.addBox(g, paintMat, 1.52, 0.1, 0.16, 0, 0.09, 0.01);
      this.addBox(g, trimMat, 0.16, 0.2, 0.42, -0.78, 0, 0.19, 0, -0.18, 0);
      this.addBox(g, trimMat, 0.16, 0.2, 0.42, 0.78, 0, 0.19, 0, 0.16, 0);
      return g;
    }

    if (kind === 'engine') {
      // Cast engine block + angled V-valve covers + intake plenum + pulley + exhaust headers
      this.addBox(g, engineMat, 0.46, 0.34, 0.62, 0, -0.02, 0);
      this.addBox(g, engineMat, 0.38, 0.14, 0.56, 0, -0.2, 0); // oil pan
      this.addBox(g, chassisMat, 0.18, 0.16, 0.58, -0.22, 0.14, 0, 0, 0, 0.58);
      this.addBox(g, chassisMat, 0.18, 0.16, 0.58, 0.22, 0.14, 0, 0, 0, -0.58);
      this.addBox(g, trimMat, 0.28, 0.11, 0.52, 0, 0.22, 0); // intake manifold
      const pulley = new THREE.Mesh(this.cylGeo, trimMat);
      pulley.scale.set(0.22, 0.06, 0.22);
      pulley.rotation.x = Math.PI / 2;
      pulley.position.set(0, -0.04, -0.34);
      g.add(pulley);
      return g;
    }

    // glass shard
    const shard = new THREE.Mesh(this.glassShardGeo, glassMat);
    shard.castShadow = false;
    g.add(shard);
    return g;
  }

  dispose(): void {
    this.unitBox.dispose();
    this.cylGeo.dispose();
    this.glassShardGeo.dispose();
    this.creasedHoodGeo.dispose();
  }
}
