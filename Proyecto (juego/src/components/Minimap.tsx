import React, { useEffect, useRef } from 'react';
import { HELIPAD } from '../game/baseplate';
import { SandboxEngine } from '../game/engine';
import { RadarSnapshot, StaticBox } from '../game/types';
import { Icon, StarGlyph } from './ui';

interface MinimapProps {
  engineRef: React.MutableRefObject<SandboxEngine | null>;
  active: boolean;
  /** true en pantallas táctiles: tamaño responsivo para no solapar el botón policial central. */
  compact: boolean;
  wantedLevel: number;
  wantedEvading?: boolean;
}

/** Refresco del radar táctico: 30 FPS para barrido suave y giros sin saltos. */
const RADAR_FPS = 30;
/** Alta resolución interna para nitidez total en pantallas Retina y móviles. */
const CANVAS_W = 460;
const CANVAS_H = 276;

const FRAME_WINDOW: React.CSSProperties = {
  left: '1.2%',
  top: '4%',
  width: '97.6%',
  height: '92%',
};

interface Pt2 {
  x: number;
  y: number;
  p: number; // factor de perspectiva (>1 cerca, <1 lejos)
  fwd: number; // distancia hacia adelante (m)
  right: number; // distancia lateral (m)
  visible: boolean;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Proyección 2.5D inclinada con perspectiva real (estilo GPS táctico GTA/Cyberpunk):
 * cámara elevada en ángulo suave para que el mapa llene toda la ventana sin cielo vacío,
 * con edificios, rampas y vehículos extruidos en 3D y helicópteros elevados sobre su sombra.
 */
function createProjector(snap: RadarSnapshot) {
  const cx = CANVAS_W * 0.5;
  const cy = CANVAS_H * 0.72;
  const baseScale = 4.35; // px/metro en el plano del jugador
  const camDist = 96; // distancia focal equilibrada (sin estiramientos detrás del jugador)
  const tiltY = 0.56; // achatamiento vertical del suelo
  const heightPx = 4.8; // altura extruida por metro real
  const cos = Math.cos(snap.playerYaw);
  const sin = Math.sin(snap.playerYaw);

  const worldToLocal = (wx: number, wz: number): { right: number; fwd: number } => {
    const dx = wx - snap.playerX;
    const dz = wz - snap.playerZ;
    // Dirección frontal del jugador es (-sin, -cos)
    const right = dx * cos - dz * sin;
    const fwd = -dx * sin - dz * cos;
    return { right, fwd };
  };

  const project = (wx: number, wy: number, wz: number): Pt2 => {
    const { right, fwd } = worldToLocal(wx, wz);
    const depth = camDist + fwd;
    const visible = depth > 18;
    const p = camDist / Math.max(18, depth);
    return {
      x: cx + right * baseScale * p,
      y: cy - fwd * baseScale * tiltY * p - wy * heightPx * p,
      p,
      fwd,
      right,
      visible,
    };
  };

  return {
    cx,
    cy,
    baseScale,
    tiltY,
    heightPx,
    camDist,
    playerYaw: snap.playerYaw,
    cos,
    sin,
    worldToLocal,
    project,
  };
}

type Projector = ReturnType<typeof createProjector>;

function poly(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function drawGroundEllipse(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  wx: number,
  wz: number,
  radius: number,
  segs = 48
): void {
  ctx.beginPath();
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const pt = proj.project(wx + Math.cos(a) * radius, 0, wz + Math.sin(a) * radius);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
}

function drawBox3D(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  box: StaticBox,
  now: number
): void {
  const minY = Math.max(0, box.minY);
  const maxY = Math.max(minY + 0.35, box.maxY);

  // Rampa 3D inclinada real con degradado luminoso y chevrón animado
  if (box.isRamp) {
    const hLow = box.rampLowY ?? minY;
    const hHigh = box.rampHighY ?? maxY;
    let y00 = hLow,
      y10 = hLow,
      y11 = hHigh,
      y01 = hHigh; // default z+
    if (box.rampAxis === 'z-') {
      y00 = hHigh;
      y10 = hHigh;
      y11 = hLow;
      y01 = hLow;
    } else if (box.rampAxis === 'x+') {
      y00 = hLow;
      y10 = hHigh;
      y11 = hHigh;
      y01 = hLow;
    } else if (box.rampAxis === 'x-') {
      y00 = hHigh;
      y10 = hLow;
      y11 = hLow;
      y01 = hHigh;
    }

    const b = [
      proj.project(box.minX, 0, box.minZ),
      proj.project(box.maxX, 0, box.minZ),
      proj.project(box.maxX, 0, box.maxZ),
      proj.project(box.minX, 0, box.maxZ),
    ];
    const t = [
      proj.project(box.minX, y00, box.minZ),
      proj.project(box.maxX, y10, box.minZ),
      proj.project(box.maxX, y11, box.maxZ),
      proj.project(box.minX, y01, box.maxZ),
    ];
    if (!b[0].visible && !b[1].visible && !b[2].visible && !b[3].visible) return;

    // Sombra bajo la rampa
    poly(ctx, [
      [b[0].x + 3, b[0].y + 4],
      [b[1].x + 3, b[1].y + 4],
      [b[2].x + 3, b[2].y + 4],
      [b[3].x + 3, b[3].y + 4],
    ]);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();

    // Caras laterales sombreadas ordenadas atrás -> adelante
    const rampFaces = [
      { i: 0, j: 1, col: '#9a3412', z: (b[0].fwd + b[1].fwd) * 0.5 },
      { i: 1, j: 2, col: '#7c2d12', z: (b[1].fwd + b[2].fwd) * 0.5 },
      { i: 2, j: 3, col: '#63240d', z: (b[2].fwd + b[3].fwd) * 0.5 },
      { i: 3, j: 0, col: '#c2410c', z: (b[3].fwd + b[0].fwd) * 0.5 },
    ];
    rampFaces.sort((a, c) => c.z - a.z);
    for (const f of rampFaces) {
      const p0 = b[f.i];
      const p1 = b[f.j];
      const q0 = t[f.i];
      const q1 = t[f.j];
      if (!p0.visible && !p1.visible) continue;
      poly(ctx, [
        [p0.x, p0.y],
        [p1.x, p1.y],
        [q1.x, q1.y],
        [q0.x, q0.y],
      ]);
      ctx.fillStyle = f.col;
      ctx.fill();
    }

    // Superficie inclinada luminosa
    const lowMid: [number, number] =
      box.rampAxis === 'z-'
        ? [(t[2].x + t[3].x) * 0.5, (t[2].y + t[3].y) * 0.5]
        : box.rampAxis === 'x+'
        ? [(t[0].x + t[3].x) * 0.5, (t[0].y + t[3].y) * 0.5]
        : box.rampAxis === 'x-'
        ? [(t[1].x + t[2].x) * 0.5, (t[1].y + t[2].y) * 0.5]
        : [(t[0].x + t[1].x) * 0.5, (t[0].y + t[1].y) * 0.5];
    const highMid: [number, number] =
      box.rampAxis === 'z-'
        ? [(t[0].x + t[1].x) * 0.5, (t[0].y + t[1].y) * 0.5]
        : box.rampAxis === 'x+'
        ? [(t[1].x + t[2].x) * 0.5, (t[1].y + t[2].y) * 0.5]
        : box.rampAxis === 'x-'
        ? [(t[0].x + t[3].x) * 0.5, (t[0].y + t[3].y) * 0.5]
        : [(t[2].x + t[3].x) * 0.5, (t[2].y + t[3].y) * 0.5];

    const g = ctx.createLinearGradient(lowMid[0], lowMid[1], highMid[0], highMid[1]);
    g.addColorStop(0, '#ea580c');
    g.addColorStop(0.55, '#f59e0b');
    g.addColorStop(1, '#fde047');
    poly(ctx, [
      [t[0].x, t[0].y],
      [t[1].x, t[1].y],
      [t[2].x, t[2].y],
      [t[3].x, t[3].y],
    ]);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 245, 200, 0.92)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Chevrón brillante animado en la dirección de subida
    const dx = highMid[0] - lowMid[0];
    const dy = highMid[1] - lowMid[1];
    const len = Math.hypot(dx, dy);
    if (len > 10) {
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;
      const pulse = 0.65 + 0.35 * Math.sin(now * 0.008);
      ctx.strokeStyle = `rgba(255, 255, 240, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.0;
      const tPos = 0.35 + ((now * 0.00055) % 0.35);
      const mx = lowMid[0] + dx * tPos;
      const my = lowMid[1] + dy * tPos;
      ctx.beginPath();
      ctx.moveTo(mx - ux * 4 + px * 5.2, my - uy * 4 + py * 5.2);
      ctx.lineTo(mx + ux * 4.5, my + uy * 4.5);
      ctx.lineTo(mx - ux * 4 - px * 5.2, my - uy * 4 - py * 5.2);
      ctx.stroke();
    }
    return;
  }

  const isPad = box.id === 'helipad';

  const b = [
    proj.project(box.minX, minY, box.minZ),
    proj.project(box.maxX, minY, box.minZ),
    proj.project(box.maxX, minY, box.maxZ),
    proj.project(box.minX, minY, box.maxZ),
  ];
  const t = [
    proj.project(box.minX, maxY, box.minZ),
    proj.project(box.maxX, maxY, box.minZ),
    proj.project(box.maxX, maxY, box.maxZ),
    proj.project(box.minX, maxY, box.maxZ),
  ];
  if (!b[0].visible && !b[1].visible && !b[2].visible && !b[3].visible) return;

  const h = maxY - minY;
  const distFade = Math.min(1, Math.max(0.32, b[0].p * 1.15));

  // Sombra proyectada en el suelo hacia la derecha-abajo
  if (!isPad && h > 0.6) {
    const sh = Math.min(18, h * 0.72) * b[0].p;
    poly(ctx, [
      [b[0].x + sh, b[0].y + sh * 0.42],
      [b[1].x + sh, b[1].y + sh * 0.42],
      [b[2].x + sh, b[2].y + sh * 0.42],
      [b[3].x + sh, b[3].y + sh * 0.42],
    ]);
    ctx.fillStyle = `rgba(2, 6, 14, ${(0.42 * distFade).toFixed(2)})`;
    ctx.fill();
  }

  // Paleta arquitectónica táctica diferenciada por tipo y altura
  let roofTop = '#445a78';
  let roofBot = '#28364d';
  let rimColor = '#7dd3fc';
  let wallCols = ['#203047', '#2b405c', '#182436', '#334b6b'];
  if (isPad) {
    roofTop = '#252f3d';
    roofBot = '#151c26';
    rimColor = '#94a3b8';
    wallCols = ['#121a26', '#1b2636', '#0d141e', '#233045'];
  } else if (box.climbable) {
    roofTop = '#4c679c';
    roofBot = '#2b3e66';
    rimColor = '#93c5fd';
    wallCols = ['#26395e', '#324a78', '#1e2c4a', '#3b578c'];
  } else if (h > 5.5) {
    roofTop = '#3e5473';
    roofBot = '#23324a';
    rimColor = '#38bdf8';
    wallCols = ['#1c2940', '#273854', '#162033', '#2f4364'];
  }

  // Caras visibles hacia la cámara ordenadas atrás -> adelante
  const faces = [
    { i: 0, j: 1, col: wallCols[0], z: (b[0].fwd + b[1].fwd) * 0.5 },
    { i: 1, j: 2, col: wallCols[1], z: (b[1].fwd + b[2].fwd) * 0.5 },
    { i: 2, j: 3, col: wallCols[2], z: (b[2].fwd + b[3].fwd) * 0.5 },
    { i: 3, j: 0, col: wallCols[3], z: (b[3].fwd + b[0].fwd) * 0.5 },
  ];
  faces.sort((a, c) => c.z - a.z);
  for (const f of faces) {
    const p0 = b[f.i];
    const p1 = b[f.j];
    const q0 = t[f.i];
    const q1 = t[f.j];
    if (!p0.visible && !p1.visible) continue;
    const cross = (p1.x - p0.x) * (q0.y - p0.y) - (p1.y - p0.y) * (q0.x - p0.x);
    if (cross > 0) continue;
    poly(ctx, [
      [p0.x, p0.y],
      [p1.x, p1.y],
      [q1.x, q1.y],
      [q0.x, q0.y],
    ]);
    ctx.fillStyle = f.col;
    ctx.fill();

    // Franja sutil de pisos en edificios altos para look arquitectónico real
    if (!isPad && h > 3.5) {
      const m0x = (p0.x + q0.x) * 0.5;
      const m0y = (p0.y + q0.y) * 0.5;
      const m1x = (p1.x + q1.x) * 0.5;
      const m1y = (p1.y + q1.y) * 0.5;
      ctx.strokeStyle = 'rgba(148, 210, 255, 0.16)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(m0x, m0y);
      ctx.lineTo(m1x, m1y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }

  // Azotea 3D iluminada con bisel luminoso
  poly(ctx, [
    [t[0].x, t[0].y],
    [t[1].x, t[1].y],
    [t[2].x, t[2].y],
    [t[3].x, t[3].y],
  ]);
  const rGrad = ctx.createLinearGradient(t[0].x, t[0].y, t[2].x, t[2].y);
  rGrad.addColorStop(0, roofTop);
  rGrad.addColorStop(1, roofBot);
  ctx.fillStyle = rGrad;
  ctx.fill();
  ctx.strokeStyle = rimColor;
  ctx.globalAlpha = 0.52 * distFade + 0.2;
  ctx.lineWidth = isPad ? 1.3 : 1.15;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Pintura táctica del helipuerto (anillo exterior blanco + amarillo + letra H en perspectiva)
  if (isPad) {
    drawGroundEllipse(ctx, proj, HELIPAD.x, HELIPAD.z, 6.2, 36);
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    drawGroundEllipse(ctx, proj, HELIPAD.x, HELIPAD.z, 5.0, 36);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const hCenter = proj.project(HELIPAD.x, HELIPAD.topY + 0.05, HELIPAD.z);
    if (hCenter.visible) {
      ctx.save();
      ctx.translate(hCenter.x, hCenter.y);
      ctx.scale(1, proj.tiltY);
      ctx.font = `900 ${Math.round(18 * hCenter.p)}px sans-serif`;
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', 0, 0);
      ctx.restore();
    }
  }
}

function drawVehicle3D(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  wx: number,
  wz: number,
  yaw: number,
  isPolice: boolean,
  isActive: boolean,
  now: number
): void {
  const center = proj.project(wx, 0, wz);
  if (!center.visible) return;
  const sc = center.p;
  if (sc < 0.28) return;

  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const fwdX = -sin;
  const fwdZ = -cos;
  const rightX = cos;
  const rightZ = -sin;
  const hw = 1.08;
  const hl = 2.2;

  const c = (rx: number, fz: number, h: number) =>
    proj.project(wx + rightX * rx + fwdX * fz, h, wz + rightZ * rx + fwdZ * fz);

  // Halo de sirena policial en el suelo
  if (isPolice) {
    const blue = Math.floor(now / 150) % 2 === 0;
    const rad = 22 * sc;
    const glow = ctx.createRadialGradient(center.x, center.y, 2, center.x, center.y, rad);
    glow.addColorStop(0, blue ? 'rgba(59, 130, 246, 0.92)' : 'rgba(239, 68, 68, 0.92)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, rad, rad * proj.tiltY, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sombra
  poly(ctx, [
    [c(-hw, -hl, 0).x + 2, c(-hw, -hl, 0).y + 2.5],
    [c(hw, -hl, 0).x + 2, c(hw, -hl, 0).y + 2.5],
    [c(hw, hl, 0).x + 2, c(hw, hl, 0).y + 2.5],
    [c(-hw, hl, 0).x + 2, c(-hw, hl, 0).y + 2.5],
  ]);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fill();

  // Carrocería 3D extruida
  const basePts = [c(-hw, -hl, 0), c(hw, -hl, 0), c(hw, hl, 0), c(-hw, hl, 0)];
  const topPts = [c(-hw, -hl, 1.05), c(hw, -hl, 1.05), c(hw, hl, 1.05), c(-hw, hl, 1.05)];
  const sideColor = isPolice ? '#1e3a8a' : isActive ? '#cbd5e1' : '#b45309';
  const topColor = isPolice ? '#f8fafc' : isActive ? '#ffffff' : '#facc15';

  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const cross =
      (basePts[j].x - basePts[i].x) * (topPts[i].y - basePts[i].y) -
      (basePts[j].y - basePts[i].y) * (topPts[i].x - basePts[i].x);
    if (cross > 0) continue;
    poly(ctx, [
      [basePts[i].x, basePts[i].y],
      [basePts[j].x, basePts[j].y],
      [topPts[j].x, topPts[j].y],
      [topPts[i].x, topPts[i].y],
    ]);
    ctx.fillStyle = sideColor;
    ctx.fill();
  }

  poly(ctx, [
    [topPts[0].x, topPts[0].y],
    [topPts[1].x, topPts[1].y],
    [topPts[2].x, topPts[2].y],
    [topPts[3].x, topPts[3].y],
  ]);
  ctx.fillStyle = topColor;
  ctx.fill();
  ctx.strokeStyle = isPolice ? '#0f172a' : '#1e293b';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // Cabina / parabrisas elevado
  const cab = [
    c(-hw * 0.78, -hl * 0.35, 1.55),
    c(hw * 0.78, -hl * 0.35, 1.55),
    c(hw * 0.78, hl * 0.48, 1.55),
    c(-hw * 0.78, hl * 0.48, 1.55),
  ];
  poly(ctx, [
    [cab[0].x, cab[0].y],
    [cab[1].x, cab[1].y],
    [cab[2].x, cab[2].y],
    [cab[3].x, cab[3].y],
  ]);
  ctx.fillStyle = isPolice ? '#0f172a' : '#1e293b';
  ctx.fill();

  // Barra de luz policial
  if (isPolice) {
    const blue = Math.floor(now / 150) % 2 === 0;
    const bar = c(0, 0.08, 1.78);
    ctx.fillStyle = blue ? '#3b82f6' : '#ef4444';
    ctx.beginPath();
    ctx.arc(bar.x - 2.6 * sc, bar.y, Math.max(2.2, 3.0 * sc), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = blue ? '#ef4444' : '#3b82f6';
    ctx.beginPath();
    ctx.arc(bar.x + 2.6 * sc, bar.y, Math.max(2.2, 3.0 * sc), 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Faros frontales
    const hlL = c(-0.7, hl, 0.7);
    const hlR = c(0.7, hl, 0.7);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(hlL.x, hlL.y, Math.max(1.2, 1.8 * sc), 0, Math.PI * 2);
    ctx.arc(hlR.x, hlR.y, Math.max(1.2, 1.8 * sc), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoat3D(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  wx: number,
  wz: number,
  yaw: number,
  isPolice: boolean,
  isActive: boolean,
  sunk: boolean,
  now: number
): void {
  const center = proj.project(wx, 0.4, wz);
  if (!center.visible) return;
  const sc = center.p;
  if (sc < 0.22) return;

  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const fwdX = -sin;
  const fwdZ = -cos;
  const rightX = cos;
  const rightZ = -sin;
  const hw = 1.24;
  const hl = 3.55;

  const p = (rx: number, fz: number, h: number) =>
    proj.project(wx + rightX * rx + fwdX * fz, h, wz + rightZ * rx + fwdZ * fz);

  if (isPolice && !sunk) {
    const blue = Math.floor(now / 150) % 2 === 0;
    const rad = 26 * sc;
    const glow = ctx.createRadialGradient(center.x, center.y, 2, center.x, center.y, rad);
    glow.addColorStop(0, blue ? 'rgba(37, 99, 235, 0.92)' : 'rgba(239, 68, 68, 0.92)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, rad, rad * proj.tiltY, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pointed hull deck polygon (bow at +hl along forward vector)
  const hull = [
    p(0, hl, 0.72),          // Bow tip
    p(hw, hl * 0.15, 0.68),  // Starboard chine
    p(hw * 0.92, -hl, 0.64), // Starboard stern
    p(-hw * 0.92, -hl, 0.64),// Port stern
    p(-hw, hl * 0.15, 0.68), // Port chine
  ];

  // Dark wake/hull shadow
  poly(ctx, hull.map((pt) => [pt.x + 2, pt.y + 3] as [number, number]));
  ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
  ctx.fill();

  poly(ctx, hull.map((pt) => [pt.x, pt.y] as [number, number]));
  ctx.fillStyle = sunk
    ? '#44403c'
    : isPolice
    ? '#1d4ed8'
    : isActive
    ? '#38bdf8'
    : '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = sunk ? '#1c1917' : isPolice ? '#f8fafc' : '#0f172a';
  ctx.lineWidth = 1.15;
  ctx.stroke();

  // Cabin block
  const cab = [
    p(-hw * 0.64, hl * 0.18, 1.38),
    p(hw * 0.64, hl * 0.18, 1.38),
    p(hw * 0.68, -hl * 0.48, 1.38),
    p(-hw * 0.68, -hl * 0.48, 1.38),
  ];
  poly(ctx, cab.map((pt) => [pt.x, pt.y] as [number, number]));
  ctx.fillStyle = sunk ? '#292524' : isPolice ? '#172554' : '#334155';
  ctx.fill();

  if (isPolice && !sunk) {
    const blue = Math.floor(now / 150) % 2 === 0;
    const sternP = p(-0.55, -hl * 0.62, 1.55);
    const sternS = p(0.55, -hl * 0.62, 1.55);
    ctx.fillStyle = blue ? '#60a5fa' : '#f87171';
    ctx.beginPath();
    ctx.arc(sternP.x, sternP.y, Math.max(2.1, 2.8 * sc), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = blue ? '#f87171' : '#60a5fa';
    ctx.beginPath();
    ctx.arc(sternS.x, sternS.y, Math.max(2.1, 2.8 * sc), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHelicopter3D(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  wx: number,
  wz: number,
  yaw: number,
  agl: number,
  rotorAngle: number,
  opts: { isPolice: boolean; active: boolean; exploded: boolean; now: number }
): void {
  const groundPt = proj.project(wx, 0, wz);
  const visualAlt = Math.min(18, Math.max(0.5, agl * 0.45));
  const airPt = proj.project(wx, visualAlt, wz);
  if (!groundPt.visible && !airPt.visible) return;
  const sc = Math.max(0.55, airPt.p);

  // Sombra proyectada en el suelo + haz de reflector policial en el suelo
  if (groundPt.visible) {
    if (opts.isPolice && !opts.exploded) {
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const spotPt = proj.project(wx - sin * 9, 0, wz - cos * 9);
      const beamG = ctx.createLinearGradient(airPt.x, airPt.y, spotPt.x, spotPt.y);
      beamG.addColorStop(0, 'rgba(254, 240, 138, 0.4)');
      beamG.addColorStop(1, 'rgba(254, 240, 138, 0.08)');
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(airPt.x - 2, airPt.y);
      ctx.lineTo(spotPt.x - 11 * sc, spotPt.y);
      ctx.lineTo(spotPt.x + 11 * sc, spotPt.y);
      ctx.lineTo(airPt.x + 2, airPt.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
      ctx.beginPath();
      ctx.ellipse(spotPt.x, spotPt.y, 10 * sc, 5.5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(groundPt.x, groundPt.y, 9.5 * sc, 5 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Línea de altitud conectando sombra -> helicóptero en el aire
    if (agl > 2.5) {
      ctx.strokeStyle = opts.isPolice ? 'rgba(96, 165, 250, 0.55)' : 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 1.15;
      ctx.setLineDash([2.5, 2.5]);
      ctx.beginPath();
      ctx.moveTo(groundPt.x, groundPt.y);
      ctx.lineTo(airPt.x, airPt.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.save();
  ctx.translate(airPt.x, airPt.y);

  // Halo sirena policial
  if (opts.isPolice && !opts.exploded) {
    const blue = Math.floor(opts.now / 150) % 2 === 0;
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * sc);
    g.addColorStop(0, blue ? 'rgba(59, 130, 246, 0.88)' : 'rgba(239, 68, 68, 0.88)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 24 * sc, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fuselaje rotado al rumbo relativo real (playerYaw - yaw)
  ctx.save();
  ctx.rotate(proj.playerYaw - yaw);
  ctx.fillStyle = opts.exploded
    ? '#44403c'
    : opts.isPolice
    ? '#0f172a'
    : opts.active
    ? '#facc15'
    : '#9aa080';
  ctx.strokeStyle = opts.exploded ? '#1c1917' : opts.isPolice ? '#f8fafc' : '#0f172a';
  ctx.lineWidth = 1.3;
  ctx.fillRect(-2.0 * sc, 2.8 * sc, 4.0 * sc, 9.5 * sc);
  ctx.fillRect(-5.0 * sc, 10.2 * sc, 10 * sc, 2.2 * sc);
  ctx.beginPath();
  ctx.ellipse(0, -1.2 * sc, 5.2 * sc, 7.6 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Disco translúcido + aspas giratorias en perspectiva
  if (!opts.exploded) {
    ctx.save();
    ctx.scale(1, 0.72);
    ctx.fillStyle = opts.isPolice ? 'rgba(147, 197, 253, 0.16)' : 'rgba(186, 230, 253, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 14 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(rotorAngle);
    ctx.strokeStyle = opts.isPolice ? 'rgba(241, 245, 249, 0.96)' : '#38bdf8';
    ctx.lineWidth = 2.2 * sc;
    ctx.beginPath();
    ctx.moveTo(-14 * sc, 0);
    ctx.lineTo(14 * sc, 0);
    ctx.moveTo(0, -14 * sc);
    ctx.lineTo(0, 14 * sc);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawEdgeBlip(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  wx: number,
  wz: number,
  color: string
): void {
  const { right, fwd } = proj.worldToLocal(wx, wz);
  const pt = proj.project(wx, 0, wz);
  const pad = 18;
  if (pt.visible && pt.x > pad && pt.x < CANVAS_W - pad && pt.y > 32 && pt.y < CANVAS_H - pad) {
    return;
  }
  const ang = Math.atan2(-fwd, right);
  const rx = CANVAS_W * 0.5 - 14;
  const ry = CANVAS_H * 0.5 - 18;
  const ex = CANVAS_W * 0.5 + Math.cos(ang) * rx;
  const ey = Math.max(34, Math.min(CANVAS_H - 14, CANVAS_H * 0.54 + Math.sin(ang) * ry));
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-6, -5.5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 5.5);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function renderRadar(ctx: CanvasRenderingContext2D, snap: RadarSnapshot, now: number): void {
  const proj = createProjector(snap);
  const { cx, cy } = proj;

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.save();
  roundRectPath(ctx, 2, 2, CANVAS_W - 4, CANVAS_H - 4, 24);
  ctx.clip();

  // 1. Base gris asfalto limpia de minimapa 2.5D (sin tono verde radar)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  skyGrad.addColorStop(0, '#14171c');
  skyGrad.addColorStop(0.35, '#1e222a');
  skyGrad.addColorStop(0.75, '#252a33');
  skyGrad.addColorStop(1, '#1a1e24');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 2. Cuadrícula urbana gris neutra en perspectiva 2.5D hasta el horizonte
  const minorStep = 8;
  const gridSpan = 136;
  const minX = Math.floor((snap.playerX - gridSpan) / minorStep) * minorStep;
  const maxX = Math.ceil((snap.playerX + gridSpan) / minorStep) * minorStep;
  const minZ = Math.floor((snap.playerZ - gridSpan) / minorStep) * minorStep;
  const maxZ = Math.ceil((snap.playerZ + gridSpan) / minorStep) * minorStep;

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.07)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let gx = minX; gx <= maxX; gx += minorStep) {
    if (Math.abs(gx) % 24 === 0) continue;
    const a = proj.project(gx, 0, minZ);
    const b = proj.project(gx, 0, maxZ);
    if (!a.visible && !b.visible) continue;
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  for (let gz = minZ; gz <= maxZ; gz += minorStep) {
    if (Math.abs(gz) % 24 === 0) continue;
    const a = proj.project(minX, 0, gz);
    const b = proj.project(maxX, 0, gz);
    if (!a.visible && !b.visible) continue;
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let gx = Math.floor(minX / 24) * 24; gx <= maxX; gx += 24) {
    const a = proj.project(gx, 0, minZ);
    const b = proj.project(gx, 0, maxZ);
    if (!a.visible && !b.visible) continue;
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  for (let gz = Math.floor(minZ / 24) * 24; gz <= maxZ; gz += 24) {
    const a = proj.project(minX, 0, gz);
    const b = proj.project(maxX, 0, gz);
    if (!a.visible && !b.visible) continue;
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();

  // Fundido suave hacia el horizonte gris oscuro
  const horizonFade = ctx.createLinearGradient(0, 0, 0, CANVAS_H * 0.44);
  horizonFade.addColorStop(0, '#14171c');
  horizonFade.addColorStop(0.55, 'rgba(20, 23, 28, 0.65)');
  horizonFade.addColorStop(1, 'rgba(20, 23, 28, 0)');
  ctx.fillStyle = horizonFade;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H * 0.44);

  // 4. Canal del Río del Puerto (azul turquesa low-poly sobre el plano 2.5D)
  {
    const c1 = proj.project(64, 0, -130);
    const c2 = proj.project(116, 0, -130);
    const c3 = proj.project(116, 0, 130);
    const c4 = proj.project(64, 0, 130);
    if (c1.visible || c2.visible || c3.visible || c4.visible) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(c3.x, c3.y);
      ctx.lineTo(c4.x, c4.y);
      ctx.closePath();
      const riverGrad = ctx.createLinearGradient(c1.x, c1.y, c2.x, c2.y);
      riverGrad.addColorStop(0, 'rgba(22, 163, 189, 0.72)');
      riverGrad.addColorStop(0.5, 'rgba(13, 94, 140, 0.80)');
      riverGrad.addColorStop(1, 'rgba(22, 163, 189, 0.72)');
      ctx.fillStyle = riverGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(186, 240, 252, 0.48)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. ZONA DE BÚSQUEDA POLICIAL en el suelo 2.5D (doble anillo + pulso sirena + diana)
  if (snap.policeSearchActive) {
    const blue = Math.floor(now / 320) % 2 === 0;
    const pulse = 0.24 + 0.1 * Math.sin(now * 0.0075);
    drawGroundEllipse(ctx, proj, snap.policeSearchX, snap.policeSearchZ, snap.policeSearchRadius, 56);
    ctx.fillStyle = blue
      ? `rgba(37, 99, 235, ${pulse.toFixed(2)})`
      : `rgba(220, 38, 38, ${pulse.toFixed(2)})`;
    ctx.fill();

    ctx.save();
    ctx.setLineDash([12, 7]);
    ctx.lineDashOffset = -(now * 0.042);
    ctx.strokeStyle = blue ? 'rgba(96, 165, 250, 0.96)' : 'rgba(255, 86, 108, 0.96)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    drawGroundEllipse(ctx, proj, snap.policeSearchX, snap.policeSearchZ, snap.policeSearchRadius * 0.52, 40);
    ctx.strokeStyle = blue ? 'rgba(147, 197, 253, 0.35)' : 'rgba(252, 165, 165, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // 6. Dibujar edificios, helipuerto, rampas y vehículos ordenados atrás -> adelante
  interface DrawItem {
    depth: number;
    draw: () => void;
  }
  const items: DrawItem[] = [];

  for (const box of snap.boxes) {
    const mx = (box.minX + box.maxX) * 0.5;
    const mz = (box.minZ + box.maxZ) * 0.5;
    const { right, fwd } = proj.worldToLocal(mx, mz);
    if (fwd < -40 || fwd > 110 || Math.abs(right) > 95) continue;
    const depth = box.id === 'helipad' ? 999 : fwd + (box.isRamp ? -2 : 0);
    items.push({ depth, draw: () => drawBox3D(ctx, proj, box, now) });
  }

  // Armario (camiseta dorada)
  {
    const wp = proj.project(snap.wardrobe.x, 1.4, snap.wardrobe.z);
    if (wp.visible && wp.fwd > -28 && wp.fwd < 95) {
      items.push({
        depth: wp.fwd,
        draw: () => {
          const s = Math.max(0.75, wp.p);
          ctx.save();
          ctx.translate(wp.x, wp.y);
          ctx.beginPath();
          ctx.moveTo(0, -8 * s);
          ctx.lineTo(8.5 * s, -1.5 * s);
          ctx.lineTo(4.5 * s, -1.5 * s);
          ctx.lineTo(4.5 * s, 6.5 * s);
          ctx.lineTo(-4.5 * s, 6.5 * s);
          ctx.lineTo(-4.5 * s, -1.5 * s);
          ctx.lineTo(-8.5 * s, -1.5 * s);
          ctx.closePath();
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#090e14';
          ctx.lineWidth = 1.6;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        },
      });
    }
  }

  // NPCs / objetivos activos
  for (const npc of snap.npcs) {
    const np = proj.project(npc.x, 0.8, npc.z);
    if (!np.visible || np.fwd < -24 || np.fwd > 95) continue;
    items.push({
      depth: np.fwd,
      draw: () => {
        ctx.fillStyle = '#34d399';
        ctx.strokeStyle = '#062019';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(np.x, np.y, Math.max(3.0, 4.8 * np.p), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      },
    });
  }

  // Vehículos civiles
  for (const car of snap.cars) {
    if (car.active) continue;
    const { right, fwd } = proj.worldToLocal(car.x, car.z);
    if (fwd < -30 || fwd > 95 || Math.abs(right) > 85) continue;
    items.push({
      depth: fwd,
      draw: () => drawVehicle3D(ctx, proj, car.x, car.z, car.yaw, false, false, now),
    });
  }

  // Lanchas civiles y lancha patrulla azul en el río
  for (const boat of snap.boats ?? []) {
    const { right, fwd } = proj.worldToLocal(boat.x, boat.z);
    if (fwd < -35 || fwd > 115 || Math.abs(right) > 95) continue;
    items.push({
      depth: fwd,
      draw: () => drawBoat3D(ctx, proj, boat.x, boat.z, boat.yaw, boat.isPolice, boat.active, boat.sunk, now),
    });
  }

  // Patrullas policiales terrestres (múltiples unidades)
  const policeCars = snap.policeCars.length > 0
    ? snap.policeCars
    : snap.policeActive
    ? [{ x: snap.policeX, z: snap.policeZ, yaw: snap.policeYaw, variant: 'car' as const }]
    : [];
  for (const pc of policeCars) {
    const { right, fwd } = proj.worldToLocal(pc.x, pc.z);
    if (fwd < -35 || fwd > 110 || Math.abs(right) > 95) continue;
    items.push({
      depth: fwd,
      draw: () => drawVehicle3D(ctx, proj, pc.x, pc.z, pc.yaw, true, false, now),
    });
  }

  // Agentes de policía a pie (sistema 76 huesos)
  for (const off of snap.policeOfficers) {
    const np = proj.project(off.x, 0.9, off.z);
    if (!np.visible || np.fwd < -20 || np.fwd > 95 || Math.abs(np.right) > 85) continue;
    const blue = Math.floor(now / 220) % 2 === 0;
    const r = Math.max(2.9, (off.crouched ? 3.9 : 4.6) * np.p);
    items.push({
      depth: np.fwd,
      draw: () => {
        ctx.fillStyle = blue ? 'rgba(59, 130, 246, 0.38)' : 'rgba(239, 68, 68, 0.38)';
        ctx.beginPath();
        ctx.arc(np.x, np.y, r + 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = blue ? '#60a5fa' : '#f87171';
        ctx.strokeStyle = '#09111c';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(np.x, np.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      },
    });
  }

  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) it.draw();

  // 7. Helicópteros flotando EN EL AIRE sobre su sombra (civil & escuadrón policial)
  if (!snap.heli.active) {
    drawHelicopter3D(
      ctx,
      proj,
      snap.heli.x,
      snap.heli.z,
      snap.heli.yaw,
      snap.heli.agl,
      snap.heli.rotorAngle,
      { isPolice: false, active: false, exploded: snap.heli.exploded, now }
    );
  }
  const policeHelis = snap.policeHelis.length > 0
    ? snap.policeHelis
    : snap.policeHeli && snap.policeHeli.active
    ? [snap.policeHeli]
    : [];
  for (const ph of policeHelis) {
    if (!ph.active) continue;
    drawHelicopter3D(
      ctx,
      proj,
      ph.x,
      ph.z,
      ph.yaw,
      ph.agl,
      ph.rotorAngle,
      { isPolice: true, active: false, exploded: false, now }
    );
  }

  // 8. Indicador del jugador (flecha 3D nítida con cono de visión)
  if (snap.heli.active) {
    drawHelicopter3D(
      ctx,
      proj,
      snap.playerX,
      snap.playerZ,
      snap.playerYaw,
      Math.min(12, snap.heli.agl),
      snap.heli.rotorAngle,
      { isPolice: false, active: true, exploded: snap.heli.exploded, now }
    );
  } else {
    ctx.save();
    ctx.translate(cx, cy);
    // Cono de visión hacia el frente
    const fovG = ctx.createLinearGradient(0, 0, 0, -58);
    fovG.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    fovG.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = fovG;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-36, -58);
    ctx.lineTo(36, -58);
    ctx.closePath();
    ctx.fill();

    // Sombra bajo flecha
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(11, 11);
    ctx.lineTo(0, 5.5);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.fill();

    // Flecha blanca nítida
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(9.5, 8.5);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-9.5, 8.5);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#09111c';
    ctx.lineWidth = 2.2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 9. Flechas de borde si patrullas, helicópteros o agentes están fuera del área visible
  for (let i = 0; i < policeCars.length; i++) {
    const pc = policeCars[i];
    const blue = (Math.floor(now / 180) + i) % 2 === 0;
    drawEdgeBlip(ctx, proj, pc.x, pc.z, blue ? '#3b82f6' : '#ef4444');
  }
  for (let i = 0; i < policeHelis.length; i++) {
    const ph = policeHelis[i];
    if (!ph.active) continue;
    const blue = (Math.floor(now / 180) + i) % 2 === 1;
    drawEdgeBlip(ctx, proj, ph.x, ph.z, blue ? '#60a5fa' : '#fb7185');
  }
  for (let i = 0; i < snap.policeOfficers.length; i++) {
    const off = snap.policeOfficers[i];
    const blue = (Math.floor(now / 220) + i) % 2 === 0;
    drawEdgeBlip(ctx, proj, off.x, off.z, blue ? '#93c5fd' : '#fca5a5');
  }
  for (const boat of snap.boats ?? []) {
    if (!boat.isPolice || boat.sunk) continue;
    const blue = Math.floor(now / 170) % 2 === 0;
    drawEdgeBlip(ctx, proj, boat.x, boat.z, blue ? '#2563eb' : '#ef4444');
  }

  // 10. Viñeta interior sutil para profundidad de pantalla GPS real
  const vig = ctx.createRadialGradient(cx, CANVAS_H * 0.52, CANVAS_W * 0.25, cx, CANVAS_H * 0.52, CANVAS_W * 0.65);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2, 6, 14, 0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 11. Barra de brújula superior desplazable dentro del marco (cero recortes)
  const pillX = 36;
  const pillY = 10;
  const pillW = CANVAS_W - 72;
  const pillH = 22;
  ctx.save();
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 10);
  ctx.fillStyle = 'rgba(5, 11, 20, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.clip();

  const headings: Array<[string, number, string]> = [
    ['N', 0, '#facc15'],
    ['NO', Math.PI * 0.25, '#94a3b8'],
    ['O', Math.PI * 0.5, '#e2e8f0'],
    ['SO', Math.PI * 0.75, '#94a3b8'],
    ['S', Math.PI, '#e2e8f0'],
    ['SE', -Math.PI * 0.75, '#94a3b8'],
    ['E', -Math.PI * 0.5, '#e2e8f0'],
    ['NE', -Math.PI * 0.25, '#94a3b8'],
  ];
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [label, ang, col] of headings) {
    let diff = ang - snap.playerYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 1.35) continue;
    const x = cx - diff * 138;
    ctx.fillStyle = '#020617';
    ctx.fillText(label, x + 1, pillY + pillH * 0.5 + 1);
    ctx.fillStyle = col;
    ctx.fillText(label, x, pillY + pillH * 0.5);
  }
  ctx.restore();

  // Triángulo indicador de rumbo actual en el centro de la brújula
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(cx, pillY + pillH + 1);
  ctx.lineTo(cx - 4, pillY + pillH + 6);
  ctx.lineTo(cx + 4, pillY + pillH + 6);
  ctx.closePath();
  ctx.fill();

  // Borde de alerta policial pulsante
  if (snap.policeSearchActive) {
    const blue = Math.floor(now / 260) % 2 === 0;
    ctx.strokeStyle = blue ? 'rgba(59, 130, 246, 0.9)' : 'rgba(239, 68, 68, 0.9)';
    ctx.lineWidth = 6;
    roundRectPath(ctx, 3, 3, CANVAS_W - 6, CANVAS_H - 6, 22);
    ctx.stroke();
  }

  ctx.restore();
}

export const Minimap: React.FC<MinimapProps> = ({
  engineRef,
  active,
  compact,
  wantedLevel,
  wantedEvading = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameStyle: React.CSSProperties = compact
    ? { width: 'min(186px, calc(50vw - 46px))', aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }
    : { width: 264, height: 158 };

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let raf = 0;
    let timer = 0;
    let last = 0;
    let cancelled = false;
    // En teléfono el radar es pequeño: con la mitad de refrescos y espera real gasta mucho menos batería
    const interval = 1000 / (compact ? RADAR_FPS / 2 : RADAR_FPS);

    const schedule = () => {
      if (cancelled) return;
      if (compact) {
        timer = window.setTimeout(() => {
          if (!cancelled) raf = requestAnimationFrame(draw);
        }, interval);
      } else {
        raf = requestAnimationFrame(draw);
      }
    };

    const draw = (now: number) => {
      if (cancelled) return;
      if (!compact && now - last < interval) {
        raf = requestAnimationFrame(draw);
        return;
      }
      last = now;
      if (!document.hidden) {
        const engine = engineRef.current;
        if (engine) renderRadar(ctx, engine.getRadarSnapshot(), now);
      }
      schedule();
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, [active, compact, engineRef]);

  return (
    <div className="fixed top-2 left-2 z-20 pointer-events-none select-none flex flex-col items-start gap-1">
      <div className="relative" style={frameStyle}>
        <div className="absolute overflow-hidden" style={FRAME_WINDOW}>
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            aria-hidden="true"
            className="block w-full h-full"
          />
        </div>
        <img
          src="/assets/icons/minimap_frame.png"
          alt=""
          draggable={false}
          className="absolute inset-0 w-full h-full object-fill pointer-events-none"
        />
      </div>

      {wantedLevel > 0 && (
        <div
          className={`lp cut-8 siren-split flex items-center gap-1 pl-1.5 pr-2 py-1 pointer-events-none ${
            wantedEvading ? 'animate-pulse opacity-85' : ''
          }`}
          aria-label={`Nivel de búsqueda ${wantedLevel} de 6${wantedEvading ? ' (evadiendo)' : ''}`}
        >
          <Icon name="car" w="1.2rem" h="0.82rem" />
          <span className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <StarGlyph key={i} on={i <= wantedLevel} className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            ))}
          </span>
        </div>
      )}
    </div>
  );
};
