import * as THREE from 'three';
import {
  appendSplineLoft,
  createPartBuffer,
  evaluateHeadBasePoint,
  gauss,
  getHeadMetrics,
  SculptedPart,
  smoothstep,
  SplineStation,
  triangulateGrid,
} from './anatomy';
import { BeardStyleId, Gender, HairStyleId, HatId, MORPH_TARGET_NAMES, MustacheStyleId } from './types';

// UV coordinates inside the dedicated Hair & Facial Hair UV Band in atlas.ts
const HAIR_UV_BOUNDS = {
  uMin: 0.03,
  uMax: 0.47,
  vMin: 0.466,
  vMax: 0.519,
};

function pushZeroMorphs(part: SculptedPart): void {
  for (const name of MORPH_TARGET_NAMES) {
    part.morphDeltas[name].push(0, 0, 0);
  }
}

/**
 * Evaluates a point offset outward along the radial skull vector from exact head surface.
 */
function sampleSkullOutward(
  gender: Gender,
  headT: number,
  angle: number,
  radialOffset: number,
): THREE.Vector3 {
  const pt = evaluateHeadBasePoint(gender, headT, angle);
  const { headCenterY } = getHeadMetrics(gender);
  const dir = new THREE.Vector3(pt.x, pt.y - 0.01, pt.z);
  if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
  else dir.normalize();
  return new THREE.Vector3(
    pt.x + dir.x * radialOffset,
    headCenterY + pt.y + dir.y * radialOffset,
    pt.z + dir.z * radialOffset,
  );
}

/**
 * Closed volumetric hair cap shell following a custom angle-dependent hairline.
 */
function appendHairCapShell(
  part: SculptedPart,
  gender: Gender,
  hairlineFn: (angle: number) => number,
  thicknessFn: (s: number, angle: number) => number,
  cols = 56,
  rings = 20,
  innerOffset = 0.001,
  hatStyle: HatId = 'none',
): void {
  const baseIdx = part.positions.length / 3;
  const totalRows = rings + 1;
  const isFullHat = hatStyle !== 'none' && hatStyle !== 'stewardess_cap';
  const isPillbox = hatStyle === 'stewardess_cap';

  for (let r = 0; r < totalRows; r++) {
    const isInner = r === 0;
    const s = isInner ? 0 : (r - 1) / (rings - 1);
    const v = THREE.MathUtils.lerp(HAIR_UV_BOUNDS.vMin, HAIR_UV_BOUNDS.vMax, isInner ? 0.0 : s);

    for (let c = 0; c <= cols; c++) {
      const frac = c / cols;
      const angle = (frac * 2 - 1) * Math.PI;
      const tStart = hairlineFn(angle);
      const headT = THREE.MathUtils.lerp(tStart, 0.996, s);
      let offset = isInner ? innerOffset : thicknessFn(s, angle);
      if (!isInner) {
        if (isFullHat && headT > 0.62) {
          const tuck = smoothstep(0.62, 0.70, headT);
          offset = THREE.MathUtils.lerp(offset, Math.min(offset, 0.0042), tuck);
        } else if (isPillbox && headT > 0.78) {
          const tuck = smoothstep(0.78, 0.86, headT);
          offset = THREE.MathUtils.lerp(offset, Math.min(offset, 0.0075), tuck);
        }
      }
      const p = sampleSkullOutward(gender, headT, angle, offset);

      part.positions.push(p.x, p.y, p.z);
      part.uvs.push(THREE.MathUtils.lerp(HAIR_UV_BOUNDS.uMin, HAIR_UV_BOUNDS.uMax, frac), v);
      part.partTags.push('hair_head');
      pushZeroMorphs(part);
    }
  }

  triangulateGrid(part.indices, baseIdx, totalRows, cols, true);
}

/**
 * Flat-ribbon or sculpted-lock loft whose profile hugs the head smoothly (no pipe-like spikes).
 */
function appendHairRibbon(
  part: SculptedPart,
  points: Array<{ pos: THREE.Vector3; rx: number; ry?: number }>,
  cols = 12,
  tag: 'hair_head' | 'hair_flow' = 'hair_head',
  refUp = new THREE.Vector3(0, 0, 1),
): void {
  const stations: SplineStation[] = points.map((pt) => ({
    pos: pt.pos,
    rx: pt.rx,
    ry: pt.ry ?? pt.rx * 0.42,
    slimScale: 0,
    robustScale: 0,
  }));
  appendSplineLoft(part, stations, cols, refUp, tag, HAIR_UV_BOUNDS, true, true);
}

/**
 * Continuous smooth draping hair sheet (for Female Bob & Long hair back/sides),
 * completely eliminating gaps and boxy shoulder corners.
 */
function appendDrapingSheet(
  part: SculptedPart,
  gender: Gender,
  opts: {
    startAngle: number;
    endY: number;
    flareX: number;
    backZOffset: number;
    inwardTipCurve: number;
    thickness: number;
    rows?: number;
    cols?: number;
  },
): void {
  const halfRows = opts.rows ?? 14;
  const cols = opts.cols ?? 40;
  const { headCenterY } = getHeadMetrics(gender);
  const baseIdx = part.positions.length / 3;
  const totalRows = halfRows * 2;

  for (let r = 0; r < totalRows; r++) {
    const isOuter = r < halfRows;
    const rt = isOuter ? r / (halfRows - 1) : (totalRows - 1 - r) / (halfRows - 1);
    const v = THREE.MathUtils.lerp(HAIR_UV_BOUNDS.vMax, HAIR_UV_BOUNDS.vMin, rt);

    for (let c = 0; c <= cols; c++) {
      const cf = c / cols;
      // Sweep decreasing from (2PI - startAngle) through PI (back) to +startAngle so outward normals face out
      const angle = THREE.MathUtils.lerp(Math.PI * 2 - opts.startAngle, opts.startAngle, cf);
      const normAngle = angle > Math.PI ? angle - Math.PI * 2 : angle;
      const absA = Math.abs(normAngle);
      const backWeight = smoothstep(0.65, 2.5, absA);
      const edgeTaper = smoothstep(0.0, 0.10, cf) * (1 - smoothstep(0.90, 1.0, cf));
      const bottomTaper = 1 - smoothstep(0.84, 1.0, rt) * 0.55;

      const skullHeadT = THREE.MathUtils.lerp(0.76, 0.42, smoothstep(0.0, 0.35, rt));
      const skullP = sampleSkullOutward(gender, skullHeadT, normAngle, 0.007);

      const targetY = THREE.MathUtils.lerp(headCenterY + 0.02, opts.endY, smoothstep(0.12, 1.0, rt));
      const waveRidge = Math.sin(cf * Math.PI * 8) * 0.0026 * smoothstep(0.2, 0.9, rt) * edgeTaper;

      const xSign = Math.sign(Math.sin(normAngle) || 1);
      const flare =
        Math.sin(rt * Math.PI * 0.75) * opts.flareX * (1 - backWeight * 0.55) -
        smoothstep(0.70, 1.0, rt) * opts.inwardTipCurve;

      const earClearZ = THREE.MathUtils.lerp(0.010, -0.056, smoothstep(0.0, 0.42, rt));
      const targetZ = Math.min(skullP.z, earClearZ) - opts.backZOffset * backWeight + waveRidge;

      const px = skullP.x + xSign * flare + waveRidge * 0.35;
      const py = rt < 0.22 ? THREE.MathUtils.lerp(skullP.y, targetY, rt / 0.22) : targetY;
      const pz = rt < 0.14 ? THREE.MathUtils.lerp(skullP.z, targetZ, rt / 0.14) : targetZ;

      const thick = opts.thickness * edgeTaper * bottomTaper * smoothstep(0.0, 0.14, rt);
      const outDir = new THREE.Vector3(Math.sin(normAngle), 0, Math.cos(normAngle)).normalize();
      const radialPush = isOuter ? thick : 0.0005 * edgeTaper;

      part.positions.push(
        px + outDir.x * radialPush,
        py,
        pz + outDir.z * radialPush,
      );
      part.uvs.push(THREE.MathUtils.lerp(HAIR_UV_BOUNDS.uMin, HAIR_UV_BOUNDS.uMax, cf), v);
      part.partTags.push(rt > 0.45 ? 'hair_flow' : 'hair_head');
      pushZeroMorphs(part);
    }
  }

  triangulateGrid(part.indices, baseIdx, totalRows, cols + 1, false);
}

/**
 * Compact sculpted hair-tie ring.
 */
function appendHairTie(
  part: SculptedPart,
  center: THREE.Vector3,
  radius: number,
  tubeR: number,
): void {
  const rows = 9;
  const cols = 16;
  const baseIdx = part.positions.length / 3;
  for (let r = 0; r < rows; r++) {
    const phi = (r / (rows - 1)) * Math.PI * 2;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    for (let c = 0; c <= cols; c++) {
      const th = (c / cols) * Math.PI * 2;
      const rr = radius + cp * tubeR;
      part.positions.push(
        center.x + Math.cos(th) * rr,
        center.y + Math.sin(th) * rr,
        center.z + sp * tubeR,
      );
      part.uvs.push(
        THREE.MathUtils.lerp(HAIR_UV_BOUNDS.uMin, HAIR_UV_BOUNDS.uMax, c / cols),
        THREE.MathUtils.lerp(HAIR_UV_BOUNDS.vMin, HAIR_UV_BOUNDS.vMax, 0.15),
      );
      part.partTags.push('hair_head');
      pushZeroMorphs(part);
    }
  }
  triangulateGrid(part.indices, baseIdx, rows, cols, true);
}

/**
 * Soft oblate curl puff for cohesive curly hair masses.
 */
function appendCurlCluster(
  part: SculptedPart,
  center: THREE.Vector3,
  rx: number,
  ry: number,
  rz: number,
  tag: 'hair_head' | 'hair_flow' = 'hair_head',
): void {
  const rows = 8;
  const cols = 12;
  const baseIdx = part.positions.length / 3;

  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const phi = (t - 0.5) * Math.PI;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    for (let c = 0; c <= cols; c++) {
      const theta = ((c / cols) * 2 - 1) * Math.PI;
      const nx = cp * Math.sin(theta);
      const ny = sp;
      const nz = cp * Math.cos(theta);
      part.positions.push(center.x + nx * rx, center.y + ny * ry, center.z + nz * rz);
      part.uvs.push(
        THREE.MathUtils.lerp(HAIR_UV_BOUNDS.uMin, HAIR_UV_BOUNDS.uMax, c / cols),
        THREE.MathUtils.lerp(HAIR_UV_BOUNDS.vMin, HAIR_UV_BOUNDS.vMax, t),
      );
      part.partTags.push(tag);
      pushZeroMorphs(part);
    }
  }
  triangulateGrid(part.indices, baseIdx, rows, cols, true);
}

/**
 * Smooth ellipsoid oriented along the braid's local (right, dir, fwd) basis
 * so cornrows over the crown and shoulder braids both hug the spline smoothly.
 */
function appendOrientedCurlCluster(
  part: SculptedPart,
  center: THREE.Vector3,
  rightAxis: THREE.Vector3,
  dirAxis: THREE.Vector3,
  fwdAxis: THREE.Vector3,
  rRight: number,
  rDir: number,
  rFwd: number,
  tag: 'hair_head' | 'hair_flow' = 'hair_head',
): void {
  const rows = 7;
  const cols = 10;
  const baseIdx = part.positions.length / 3;

  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const phi = (t - 0.5) * Math.PI;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    for (let c = 0; c <= cols; c++) {
      const theta = ((c / cols) * 2 - 1) * Math.PI;
      const nx = cp * Math.sin(theta) * rRight;
      const ny = sp * rDir;
      const nz = cp * Math.cos(theta) * rFwd;
      part.positions.push(
        center.x + rightAxis.x * nx + dirAxis.x * ny + fwdAxis.x * nz,
        center.y + rightAxis.y * nx + dirAxis.y * ny + fwdAxis.y * nz,
        center.z + rightAxis.z * nx + dirAxis.z * ny + fwdAxis.z * nz,
      );
      part.uvs.push(
        THREE.MathUtils.lerp(HAIR_UV_BOUNDS.uMin, HAIR_UV_BOUNDS.uMax, c / cols),
        THREE.MathUtils.lerp(HAIR_UV_BOUNDS.vMin, HAIR_UV_BOUNDS.vMax, t),
      );
      part.partTags.push(tag);
      pushZeroMorphs(part);
    }
  }
  triangulateGrid(part.indices, baseIdx, rows, cols, true);
}

/**
 * Smooth 3D interwoven braid chain along a smooth spine.
 */
function appendBraidChain(
  part: SculptedPart,
  spine: THREE.Vector3[],
  baseRadius: number,
  tag: 'hair_head' | 'hair_flow' = 'hair_flow',
): void {
  const links = spine.length - 1;
  for (let i = 0; i < links; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    const t = i / Math.max(1, links - 1);
    const taper = THREE.MathUtils.lerp(1.0, 0.62, Math.pow(t, 1.3));
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-5) continue;
    dir.normalize();
    const right = new THREE.Vector3(1, 0, 0);
    if (Math.abs(right.dot(dir)) > 0.9) right.set(0, 0, 1);
    right.addScaledVector(dir, -right.dot(dir)).normalize();
    const fwd = new THREE.Vector3().crossVectors(right, dir).normalize();

    const side = i % 2 === 0 ? 1 : -1;
    const mid = new THREE.Vector3()
      .lerpVectors(a, b, 0.5)
      .addScaledVector(right, side * baseRadius * 0.22 * taper)
      .addScaledVector(fwd, baseRadius * 0.04 * taper);
    const rad = baseRadius * 0.60 * taper;
    appendOrientedCurlCluster(part, mid, right, dir, fwd, rad, len * 0.52, rad * 0.54, tag);
  }
}

// ===========================================================================
// GENDER-TAILORED HAIRSTYLE GENERATORS (Smooth Stylized Game-Ready Volumes)
// ===========================================================================
export function buildHairPart(
  gender: Gender,
  style: HairStyleId,
  hatStyle: HatId = 'none',
): SculptedPart | null {
  if (style === 'bald') return null;

  const part = createPartBuffer();
  const isF = gender === 'female';
  const isFullHat = hatStyle !== 'none' && hatStyle !== 'stewardess_cap';
  const { headCenterY, headH } = getHeadMetrics(gender);

  const shortHairline = (angle: number) => {
    const absA = Math.abs(angle);
    const cosA = Math.cos(angle);
    if (cosA > 0.35) {
      const templeDip = gauss(absA - 0.85, 0, 0.25, 1) * 0.035;
      // Gentle asymmetrical side-part wave on forehead hairline
      const wave = Math.sin(angle * 2.2 + 0.4) * 0.010;
      return (isF ? 0.625 : 0.640) - templeDip + wave;
    }
    if (absA < 1.85) {
      const sideburn = gauss(absA - 1.12, 0, 0.15, 1) * 0.11;
      const earArch = gauss(absA - 1.54, 0, 0.24, 1) * 0.06;
      return 0.545 + earArch - sideburn;
    }
    return THREE.MathUtils.lerp(0.54, isF ? 0.34 : 0.31, smoothstep(1.80, 2.55, absA));
  };

  if (style === 'short') {
    if (!isF) {
      // MALE CORTO: Clean layered executive/hero cut with smooth sculpted crown & integrated side-sweep bangs
      appendHairCapShell(part, gender, shortHairline, (s, angle) => {
        const cosA = Math.cos(angle);
        const topVolume = smoothstep(0.12, 0.78, s) * (cosA > -0.15 ? 0.015 : 0.009);
        const frontWave = gauss(s - 0.28, angle + 0.15, 0.22, 0.65) * 0.006;
        const partGroove = gauss(angle + 0.58, s - 0.52, 0.14, 0.30) * 0.004;
        return 0.0045 + smoothstep(0, 0.4, s) * 0.005 + topVolume + frontWave - partGroove;
      }, 56, 20, 0.001, hatStyle);

      if (!isFullHat) {
        // Flat wide cohesive front sweep ribbons embedded smoothly into cap (zero finger gaps)
        for (let i = 0; i < 4; i++) {
          const u = i / 3;
          const a0 = THREE.MathUtils.lerp(-0.55, 0.45, u);
          const a1 = a0 + 0.32;
          const p0 = sampleSkullOutward(gender, 0.85, a0 - 0.2, 0.006);
          const p1 = sampleSkullOutward(gender, 0.73, a0 * 0.7 + 0.12, 0.016);
          const p2 = sampleSkullOutward(gender, 0.635, a1, 0.012);
          const p3 = sampleSkullOutward(gender, 0.60, a1 + 0.14, 0.004);
          appendHairRibbon(part, [
            { pos: p0, rx: 0.022, ry: 0.008 },
            { pos: p1, rx: 0.024, ry: 0.009 },
            { pos: p2, rx: 0.018, ry: 0.007 },
            { pos: p3, rx: 0.007, ry: 0.003 },
          ]);
        }
      }
    } else {
      // FEMALE PIXIE: Clean soft pixie silhouette with delicate side-swept bangs
      appendHairCapShell(part, gender, shortHairline, (s, angle) => {
        const topLift = smoothstep(0.18, 0.85, s) * 0.012;
        const sideSoft = gauss(Math.abs(angle) - 1.15, s - 0.3, 0.55, 0.35) * 0.005;
        return 0.0042 + topLift + sideSoft;
      }, 56, 20, 0.001, hatStyle);

      if (!isFullHat) {
        for (let i = 0; i < 4; i++) {
          const u = i / 3;
          const aStart = THREE.MathUtils.lerp(-0.42, 0.22, u);
          const aEnd = THREE.MathUtils.lerp(0.22, 0.86, u);
          const p0 = sampleSkullOutward(gender, 0.84, aStart, 0.005);
          const p1 = sampleSkullOutward(gender, 0.70, THREE.MathUtils.lerp(aStart, aEnd, 0.55), 0.013);
          const p2 = sampleSkullOutward(gender, 0.595 + u * 0.014, aEnd, 0.010);
          const p3 = sampleSkullOutward(gender, 0.55, aEnd + 0.14, 0.003);
          appendHairRibbon(part, [
            { pos: p0, rx: 0.019, ry: 0.007 },
            { pos: p1, rx: 0.020, ry: 0.007 },
            { pos: p2, rx: 0.014, ry: 0.005 },
            { pos: p3, rx: 0.006, ry: 0.0025 },
          ]);
        }
      }
    }
    return part;
  }

  if (style === 'medium') {
    if (!isF) {
      // MALE TUPÉ (Pompadour / Quiff): Sleek unified volumetric shell with sculpted wave ridge (zero bar seams!)
      appendHairCapShell(
        part,
        gender,
        shortHairline,
        (s, angle) => {
          const cosA = Math.cos(angle);
          const frontMask = smoothstep(-0.20, 0.72, cosA);
          const quiffArch = Math.sin(Math.pow(s, 0.72) * Math.PI * 0.92) * frontMask * 0.025;
          const asymmWave = gauss(angle + 0.22, s - 0.42, 0.48, 0.35) * 0.008;
          const strandFlute = Math.sin(angle * 12 + s * 2.5) * 0.0016 * frontMask * Math.sin(s * Math.PI);
          const crownSmooth = smoothstep(0.22, 0.92, s) * 0.011;
          return 0.0042 + smoothstep(0, 0.42, s) * 0.005 + crownSmooth + quiffArch + asymmWave + strandFlute;
        },
        64,
        24,
        0.001,
        hatStyle,
      );
    } else {
      // FEMALE BOB: Smooth enveloping shell framing jawline behind cheeks (100% clear eyes/face!)
      const bobCap = (angle: number) => {
        const cosA = Math.cos(angle);
        if (cosA > 0.45) return 0.625;
        return THREE.MathUtils.lerp(0.56, 0.32, smoothstep(0.45, -0.70, cosA));
      };
      appendHairCapShell(part, gender, bobCap, (s, angle) => {
        const partGroove = gauss(angle + 0.16, 0, 0.12, 1) * (1 - s * 0.35) * 0.003;
        return 0.0065 + smoothstep(0, 0.65, s) * 0.011 - partGroove;
      }, 56, 20, 0.001, hatStyle);

      appendDrapingSheet(part, gender, {
        startAngle: 1.08,
        endY: headCenterY - headH * 0.74,
        flareX: 0.016,
        backZOffset: 0.010,
        inwardTipCurve: 0.012,
        thickness: 0.010,
        rows: 16,
        cols: 42,
      });
    }
    return part;
  }

  if (style === 'long') {
    const longCap = (angle: number) => {
      const cosA = Math.cos(angle);
      if (cosA > 0.38) return isF ? 0.625 : 0.640;
      return THREE.MathUtils.lerp(0.56, 0.30, smoothstep(0.38, -0.75, cosA));
    };
    appendHairCapShell(part, gender, longCap, (s, angle) => {
      const partDip = gauss(angle, 0, 0.12, 1) * 0.003;
      return 0.0065 + smoothstep(0, 0.72, s) * (isF ? 0.012 : 0.010) - partDip;
    }, 56, 20, 0.001, hatStyle);

    // Smooth wide continuous back/shoulder cape strictly behind ears & neck
    appendDrapingSheet(part, gender, {
      startAngle: isF ? 1.12 : 1.18,
      endY: isF ? 1.24 : 1.42,
      flareX: isF ? 0.022 : 0.020,
      backZOffset: 0.036,
      inwardTipCurve: 0.004,
      thickness: isF ? 0.012 : 0.010,
      rows: 18,
      cols: 44,
    });

    // Smooth lateral shoulder framing locks blending directly out of the draping sheet
    for (const side of [-1, 1] as const) {
      const p0 = sampleSkullOutward(gender, 0.58, side * 1.20, 0.002);
      const p1 = sampleSkullOutward(gender, 0.44, side * 1.28, 0.009);
      const p2 = new THREE.Vector3(
        side * (isF ? 0.098 : 0.112),
        headCenterY - headH * 1.08,
        isF ? 0.016 : -0.022,
      );
      const p3 = new THREE.Vector3(
        side * (isF ? 0.096 : 0.110),
        isF ? 1.27 : 1.42,
        isF ? 0.044 : -0.046,
      );
      appendHairRibbon(
        part,
        [
          { pos: p0, rx: 0.010, ry: 0.0045 },
          { pos: p1, rx: 0.017, ry: 0.007 },
          { pos: p2, rx: 0.018, ry: 0.0075 },
          { pos: p3, rx: 0.009, ry: 0.004 },
        ],
        12,
        'hair_flow',
      );
    }
    return part;
  }

  if (style === 'curly') {
    if (!isF) {
      appendHairCapShell(part, gender, shortHairline, (s) => 0.0055 + smoothstep(0, 0.45, s) * 0.011, 56, 20, 0.001, hatStyle);

      const ringsSpec = [
        { headT: 0.67, count: 12, aMin: -1.45, aMax: 1.45, r: 0.015 },
        { headT: 0.77, count: 14, aMin: -2.55, aMax: 2.55, r: 0.017 },
        { headT: 0.88, count: 10, aMin: -2.65, aMax: 2.65, r: 0.017 },
        { headT: 0.96, count: 5, aMin: -2.2, aMax: 2.2, r: 0.017 },
      ];
      ringsSpec.forEach((ring, rIdx) => {
        if (isFullHat && ring.headT > 0.66) return;
        for (let i = 0; i < ring.count; i++) {
          const u = ring.count === 1 ? 0.5 : i / (ring.count - 1);
          const a = THREE.MathUtils.lerp(ring.aMin, ring.aMax, u) + (rIdx % 2) * 0.11;
          const pos = sampleSkullOutward(gender, ring.headT, a, ring.r * 0.62);
          appendCurlCluster(part, pos, ring.r, ring.r * 0.85, ring.r * 0.92, 'hair_head');
        }
      });
    } else {
      // FEMALE RIZADO: Cohesive sculpted curly crown + lush wavy draping mane (zero isolated spheres!)
      const curlyCap = (angle: number) => {
        const cosA = Math.cos(angle);
        if (cosA > 0.35) {
          const partArch = (1 - smoothstep(0.0, 0.65, Math.abs(angle))) * 0.025;
          return 0.635 + partArch;
        }
        return THREE.MathUtils.lerp(0.56, 0.30, smoothstep(0.35, -0.75, cosA));
      };
      appendHairCapShell(
        part,
        gender,
        curlyCap,
        (s, angle) => {
          const baseThick = 0.011 + smoothstep(0, 0.55, s) * 0.014;
          const wave1 = Math.sin(angle * 10 + s * 6) * 0.0030;
          const wave2 = Math.cos(angle * 6 - s * 10) * 0.0022;
          return baseThick + (wave1 + wave2) * smoothstep(0.08, 0.35, s);
        },
        60,
        22,
        0.001,
        hatStyle,
      );

      appendDrapingSheet(part, gender, {
        startAngle: 1.10,
        endY: headCenterY - headH * 0.88,
        flareX: 0.022,
        backZOffset: 0.020,
        inwardTipCurve: 0.008,
        thickness: 0.016,
        rows: 16,
        cols: 40,
      });

      // Tightly overlapping elliptical curl ridges nestled cleanly along the draping bob/mane (zero neck balls!)
      const curlTiers = [
        { headT: 0.78, count: 18, aMin: 1.05, aMax: 2.85, out: 0.011, r: 0.017, drop: 0.0 },
        { headT: 0.60, count: 20, aMin: 1.10, aMax: 2.95, out: 0.012, r: 0.018, drop: 0.008 },
        { headT: 0.45, count: 18, aMin: 1.15, aMax: 2.95, out: 0.013, r: 0.017, drop: 0.018 },
      ];
      curlTiers.forEach((tier, tIdx) => {
        if (isFullHat && tier.headT > 0.64) return;
        for (let i = 0; i < tier.count; i++) {
          const u = i / (tier.count - 1);
          const sideSign = u < 0.5 ? -1 : 1;
          const frac = u < 0.5 ? 1 - u * 2 : (u - 0.5) * 2;
          const a = sideSign * THREE.MathUtils.lerp(tier.aMin, tier.aMax, frac) + (tIdx % 2) * 0.05 * sideSign;
          const pos = sampleSkullOutward(gender, tier.headT, a, tier.out);
          pos.y -= tier.drop;
          if (tier.drop > 0.01 && Math.cos(a) < 0) pos.z -= 0.012;
          appendCurlCluster(
            part,
            pos,
            tier.r * 0.92,
            tier.r * 1.24,
            tier.r * 0.82,
            tier.drop > 0.012 ? 'hair_flow' : 'hair_head',
          );
        }
      });
    }
    return part;
  }

  if (style === 'braids') {
    if (!isF) {
      // MALE TRENZAS: Sleek cornrow braids smoothly hugging the skull (zero top horns!)
      const cornCap = (angle: number) =>
        Math.cos(angle) > 0.25 ? 0.645 : THREE.MathUtils.lerp(0.56, 0.30, smoothstep(0.25, -0.8, Math.cos(angle)));
      appendHairCapShell(part, gender, cornCap, () => 0.0026, 56, 20, 0.001, hatStyle);

      const rowOffsets = [-0.74, -0.49, -0.24, 0, 0.24, 0.49, 0.74];
      for (const aOff of rowOffsets) {
        const spine: THREE.Vector3[] = [];
        const segs = 16;
        for (let k = 0; k <= segs; k++) {
          const t = k / segs;
          const ht =
            t <= 0.5
              ? THREE.MathUtils.lerp(0.65, 0.96, smoothstep(0.0, 0.5, t))
              : THREE.MathUtils.lerp(0.96, 0.30, (t - 0.5) / 0.5);
          const angle =
            t <= 0.48
              ? aOff * (1 - (t / 0.48) * 0.52)
              : Math.sign(aOff || 1) *
                THREE.MathUtils.lerp(
                  Math.abs(aOff) * 0.48,
                  Math.PI - Math.abs(aOff) * 0.44,
                  smoothstep(0.48, 0.62, t),
                );
          const crownFlush =
            isFullHat && ht > 0.63
              ? 0.0005
              : THREE.MathUtils.lerp(0.0022, 0.0010, gauss(t - 0.5, 0, 0.25, 1));
          spine.push(sampleSkullOutward(gender, ht, angle, crownFlush));
        }
        appendBraidChain(part, spine, isFullHat ? 0.0036 : 0.0056, 'hair_head');
      }
    } else {
      // FEMALE TRENZAS: Natural center-parted hairline + fuller twin interwoven shoulder braids
      const fBraidCap = (angle: number) => {
        const cosA = Math.cos(angle);
        if (cosA > 0.28) {
          const centerPart = (1 - smoothstep(0.0, 0.72, Math.abs(angle))) * 0.055;
          return 0.640 + centerPart;
        }
        return THREE.MathUtils.lerp(0.56, 0.32, smoothstep(0.28, -0.75, cosA));
      };
      appendHairCapShell(part, gender, fBraidCap, (s, angle) => {
        const partGroove = gauss(angle, 0, 0.12, 1) * 0.0038;
        return 0.0065 + smoothstep(0, 0.65, s) * 0.009 - partGroove;
      }, 56, 20, 0.001, hatStyle);

      for (const side of [-1, 1] as const) {
        const pRoot = sampleSkullOutward(gender, 0.72, side * 0.75, 0.004);
        const pTemple = sampleSkullOutward(gender, 0.56, side * 1.22, 0.011);
        const pEar = sampleSkullOutward(gender, 0.38, side * 1.96, 0.012);
        const pNeck = new THREE.Vector3(side * 0.078, headCenterY - headH * 1.02, -0.020);
        appendHairRibbon(part, [
          { pos: pRoot, rx: 0.014, ry: 0.006 },
          { pos: pTemple, rx: 0.020, ry: 0.0075 },
          { pos: pEar, rx: 0.019, ry: 0.008 },
          { pos: pNeck, rx: 0.015, ry: 0.009 },
        ]);

        const spine: THREE.Vector3[] = [
          pNeck.clone(),
          new THREE.Vector3(side * 0.094, 1.396, 0.042),
          new THREE.Vector3(side * 0.098, 1.356, 0.088),
          new THREE.Vector3(side * 0.098, 1.314, 0.114),
          new THREE.Vector3(side * 0.096, 1.272, 0.122),
          new THREE.Vector3(side * 0.094, 1.232, 0.120),
          new THREE.Vector3(side * 0.092, 1.192, 0.114),
          new THREE.Vector3(side * 0.090, 1.154, 0.106),
        ];
        appendBraidChain(part, spine, 0.0175, 'hair_flow');

        appendHairRibbon(
          part,
          [
            { pos: new THREE.Vector3(side * 0.090, 1.158, 0.106), rx: 0.010, ry: 0.007 },
            { pos: new THREE.Vector3(side * 0.088, 1.116, 0.102), rx: 0.0035, ry: 0.0028 },
          ],
          8,
          'hair_flow',
        );
      }
    }
    return part;
  }

  // PONYTAIL ('ponytail'): Sleek pulled-back cap + sculpted hair-tie + single cohesive tapered tail (ZERO horns!)
  appendHairCapShell(part, gender, shortHairline, (s) => 0.0046 + smoothstep(0, 0.72, s) * 0.0070, 56, 20, 0.001, hatStyle);

  if (!isF) {
    const tieCenter = sampleSkullOutward(gender, isFullHat ? 0.52 : 0.65, Math.PI, 0.010);
    appendHairTie(part, tieCenter, 0.014, 0.004);
    appendHairRibbon(
      part,
      [
        { pos: tieCenter.clone().add(new THREE.Vector3(0, 0, 0.006)), rx: 0.011, ry: 0.011 },
        { pos: new THREE.Vector3(0, tieCenter.y - 0.022, tieCenter.z - 0.024), rx: 0.017, ry: 0.014 },
        { pos: new THREE.Vector3(0, tieCenter.y - 0.065, tieCenter.z - 0.030), rx: 0.014, ry: 0.011 },
        { pos: new THREE.Vector3(0, tieCenter.y - 0.105, tieCenter.z - 0.022), rx: 0.004, ry: 0.0035 },
      ],
      12,
      'hair_head',
      new THREE.Vector3(0, 0, 1),
    );
  } else {
    const tieCenter = sampleSkullOutward(gender, isFullHat ? 0.54 : 0.72, Math.PI, 0.010);
    appendHairTie(part, tieCenter, 0.016, 0.0045);

    // Main cohesive sculpted high ponytail + two soft side layer wisps starting strictly inside the tie
    const layers = [
      { dx: 0, dz: 0, rxScale: 1.0, len: 0.27 },
      { dx: -0.010, dz: -0.004, rxScale: 0.68, len: 0.23 },
      { dx: 0.010, dz: -0.004, rxScale: 0.68, len: 0.23 },
    ];
    for (const l of layers) {
      appendHairRibbon(
        part,
        [
          { pos: tieCenter.clone().add(new THREE.Vector3(0, 0, 0.006)), rx: 0.012 * l.rxScale, ry: 0.011 * l.rxScale },
          { pos: new THREE.Vector3(l.dx * 0.6, tieCenter.y - 0.005, tieCenter.z - 0.036), rx: 0.022 * l.rxScale, ry: 0.016 * l.rxScale },
          { pos: new THREE.Vector3(l.dx, tieCenter.y - 0.065, tieCenter.z - 0.060 + l.dz), rx: 0.024 * l.rxScale, ry: 0.017 * l.rxScale },
          { pos: new THREE.Vector3(l.dx, tieCenter.y - l.len * 0.65, tieCenter.z - 0.056 + l.dz), rx: 0.017 * l.rxScale, ry: 0.012 * l.rxScale },
          { pos: new THREE.Vector3(l.dx * 0.7, tieCenter.y - l.len, tieCenter.z - 0.044 + l.dz), rx: 0.005, ry: 0.004 },
        ],
        14,
        'hair_flow',
        new THREE.Vector3(0, 0, 1),
      );
    }
  }
  return part;
}

// ===========================================================================
// MODULAR FACIAL HAIR GENERATORS (Mustache & Beard - separate swappable pieces)
// ===========================================================================
export function buildMustachePart(gender: Gender, style: MustacheStyleId): SculptedPart | null {
  if (style === 'none') return null;

  const part = createPartBuffer();
  const { headCenterY, headH, headW } = getHeadMetrics(gender);

  const sampleLipSurface = (fxTarget: number, fyTarget: number, zOut: number) => {
    const angle = fxTarget * 0.96;
    const headT = 0.5 + Math.asin(Math.max(-0.98, Math.min(0.98, fyTarget))) / Math.PI;
    const base = evaluateHeadBasePoint(gender, headT, angle);
    return new THREE.Vector3(
      base.x + fxTarget * headW * 0.14,
      headCenterY + fyTarget * headH,
      base.z + zOut,
    );
  };

  if (style === 'classic') {
    const stations: SplineStation[] = [];
    const steps = 9;
    for (let i = 0; i < steps; i++) {
      const u = (i / (steps - 1)) * 2 - 1;
      const absU = Math.abs(u);
      const fx = u * 0.30;
      const fy = -0.272 - absU * 0.052;
      const r = THREE.MathUtils.lerp(0.0078, 0.0032, Math.pow(absU, 1.4));
      stations.push({
        pos: sampleLipSurface(fx, fy, 0.0072),
        rx: r,
        ry: r * 0.80,
        slimScale: 0,
        robustScale: 0,
      });
    }
    appendSplineLoft(part, stations, 10, new THREE.Vector3(0, 1, 0), 'beard_jaw', HAIR_UV_BOUNDS, true, true);
  } else {
    const stations: SplineStation[] = [];
    const steps = 13;
    for (let i = 0; i < steps; i++) {
      const u = (i / (steps - 1)) * 2 - 1;
      const absU = Math.abs(u);
      const fx = u * 0.38;
      const curlUp = absU > 0.72 ? Math.pow((absU - 0.72) / 0.28, 1.5) * 0.062 : 0;
      const fy = -0.258 - absU * 0.055 + curlUp;
      const r = THREE.MathUtils.lerp(0.0078, 0.0024, Math.pow(absU, 1.4));
      stations.push({
        pos: sampleLipSurface(fx, fy, 0.0062),
        rx: r,
        ry: r * 0.80,
        slimScale: 0,
        robustScale: 0,
      });
    }
    appendSplineLoft(part, stations, 10, new THREE.Vector3(0, 1, 0), 'beard_jaw', HAIR_UV_BOUNDS, true, true);
  }

  return part;
}

export function buildBeardPart(gender: Gender, style: BeardStyleId): SculptedPart | null {
  if (style === 'none') return null;

  const part = createPartBuffer();
  const { headCenterY, headH, headW, chinBottomY, isF } = getHeadMetrics(gender);

  const sampleChinBump = (fx: number, fy: number) =>
    Math.exp(-Math.pow(Math.abs(fx) / (isF ? 0.195 : 0.285), isF ? 2.2 : 3.4)) *
    gauss(0, fy + 0.645, 1, 0.095) *
    (isF ? 0.0072 : 0.0112);

  if (style === 'stubble' || style === 'full') {
    const isFull = style === 'full';
    const rows = 24;
    const cols = 44;
    const baseIdx = part.positions.length / 3;
    const aMax = isFull ? 1.42 : 1.36;

    for (let r = 0; r < rows; r++) {
      const rt = r / (rows - 1);
      const v = THREE.MathUtils.lerp(HAIR_UV_BOUNDS.vMin, HAIR_UV_BOUNDS.vMax, rt);

      for (let c = 0; c <= cols; c++) {
        const cf = c / cols;
        const angle = (cf * 2 - 1) * aMax;
        const absA = Math.abs(angle);

        const upperHeadT = isFull
          ? absA < 0.34
            ? 0.345
            : THREE.MathUtils.lerp(0.355, 0.540, smoothstep(0.34, 1.25, absA))
          : absA < 0.36
            ? 0.315
            : THREE.MathUtils.lerp(0.320, 0.455, smoothstep(0.36, 1.20, absA));
        const lowerHeadT = isFull ? 0.195 : 0.212;
        const headT = THREE.MathUtils.lerp(lowerHeadT, upperHeadT, rt);

        const base = evaluateHeadBasePoint(gender, headT, angle);
        const fx = base.x / headW;
        const fy = base.y / headH;
        const chinOffset = sampleChinBump(fx, fy);

        const edgeFade =
          smoothstep(0.0, 0.18, rt) *
          (1 - smoothstep(0.84, 1.0, rt)) *
          (1 - smoothstep(aMax * 0.78, aMax, absA));

        const chinCenterPad = isFull ? gauss(fx, fy + 0.58, 0.34, 0.24) * 0.0045 : 0.0005;
        const chinBulk = isFull
          ? (0.0095 + gauss(fx, fy + 0.65, 0.38, 0.25) * 0.0115 + chinCenterPad) * edgeFade
          : (0.0014 + chinCenterPad) * edgeFade;

        const outward = new THREE.Vector3(base.x, 0, Math.max(0.01, base.z)).normalize();
        const dropY = isFull ? (1 - rt) * gauss(fx, 0, 0.42, 1) * 0.014 : 0;

        const jawCorner = gauss(Math.abs(fx) - 0.58, fy + 0.42, 0.22, 0.18);
        const dJawX = Math.sign(base.x || 1) * jawCorner * 0.0085;
        const dJawZ = gauss(fx, fy + 0.64, 0.32, 0.14) * 0.0045;

        const px = base.x + outward.x * chinBulk;
        const py = headCenterY + Math.max(chinBottomY - 0.022, base.y - dropY);
        const pz = base.z + chinOffset + outward.z * chinBulk + (isFull ? 0.0055 * edgeFade : 0.0007 * edgeFade);

        const jawOpenMask =
          smoothstep(-0.34, -0.44, fy) * (1 - smoothstep(0.45, 0.85, Math.abs(fx))) * (1 - rt * 0.35);
        const dOpenY = -jawOpenMask * 0.017;
        const dOpenZ = -jawOpenMask * 0.005;

        part.positions.push(px, py, pz);
        part.uvs.push(THREE.MathUtils.lerp(HAIR_UV_BOUNDS.uMin, HAIR_UV_BOUNDS.uMax, cf), v);
        part.partTags.push('beard_jaw');
        for (const name of MORPH_TARGET_NAMES) {
          if (name === 'face_jaw') part.morphDeltas[name].push(dJawX, 0, dJawZ);
          else if (name === 'expr_jaw_open') part.morphDeltas[name].push(0, dOpenY, dOpenZ);
          else part.morphDeltas[name].push(0, 0, 0);
        }
      }
    }
    triangulateGrid(part.indices, baseIdx, rows, cols + 1, false);
  } else {
    const rows = 14;
    const cols = 22;
    const baseIdx = part.positions.length / 3;
    const aMax = 0.40;

    for (let r = 0; r < rows; r++) {
      const rt = r / (rows - 1);
      const v = THREE.MathUtils.lerp(HAIR_UV_BOUNDS.vMin, HAIR_UV_BOUNDS.vMax, rt);
      for (let c = 0; c <= cols; c++) {
        const cf = c / cols;
        const angle = (cf * 2 - 1) * aMax;
        const headT = THREE.MathUtils.lerp(0.13, 0.34, rt);
        const base = evaluateHeadBasePoint(gender, headT, angle);
        const fx = base.x / headW;
        const fy = base.y / headH;
        const chinOffset = sampleChinBump(fx, fy);
        const edgeFade =
          smoothstep(0.0, 0.22, rt) *
          (1 - smoothstep(0.82, 1.0, rt)) *
          (1 - smoothstep(aMax * 0.72, aMax, Math.abs(angle)));
        const proj = 0.0055 * edgeFade;
        const dropY = (1 - rt) * 0.008 * edgeFade;
        const dOpenY = -smoothstep(-0.34, -0.44, fy) * 0.017;
        const dOpenZ = -smoothstep(-0.34, -0.44, fy) * 0.005;

        part.positions.push(
          base.x * (1 + proj * 2.5),
          headCenterY + base.y - dropY,
          base.z + chinOffset + proj + 0.003 * edgeFade,
        );
        part.uvs.push(THREE.MathUtils.lerp(HAIR_UV_BOUNDS.uMin, HAIR_UV_BOUNDS.uMax, cf), v);
        part.partTags.push('beard_jaw');
        for (const name of MORPH_TARGET_NAMES) {
          if (name === 'expr_jaw_open') part.morphDeltas[name].push(0, dOpenY, dOpenZ);
          else part.morphDeltas[name].push(0, 0, 0);
        }
      }
    }
    triangulateGrid(part.indices, baseIdx, rows, cols + 1, false);
  }

  return part;
}
