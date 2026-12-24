import * as THREE from 'three';
import {
  appendSplineLoft,
  computeFingerGripMorph,
  computeThumbGripMorph,
  createPartBuffer,
  evaluateFootSurfacePoint,
  evaluateHeadBasePoint,
  evaluateTorsoSurfacePoint,
  gauss,
  getArmBasisAndStations,
  getFootMetrics,
  getHeadMetrics,
  getLegSplineStations,
  getTorsoMetrics,
  SculptedPart,
  smoothstep,
  SplineStation,
  triangulateGrid,
} from './anatomy';
import { AtlasUVRect, CLOTHING_UV_RECTS, TRIM_UV } from './atlas';
import { getJointPositions, MeshPartTag } from './rig';
import {
  AccessoryId,
  ClothingLoadout,
  Gender,
  GlovesId,
  HatId,
  JacketId,
  MORPH_TARGET_NAMES,
  PantsId,
  ShirtId,
  ShoesId,
  SkirtId,
  VestId,
} from './types';

function pushMorphs(
  part: SculptedPart,
  slim: [number, number, number] = [0, 0, 0],
  robust: [number, number, number] = [0, 0, 0],
): void {
  for (const name of MORPH_TARGET_NAMES) {
    if (name === 'body_slim') part.morphDeltas[name].push(slim[0], slim[1], slim[2]);
    else if (name === 'body_robust') part.morphDeltas[name].push(robust[0], robust[1], robust[2]);
    else part.morphDeltas[name].push(0, 0, 0);
  }
}

function appendSculptedPart(dst: SculptedPart, src: SculptedPart): void {
  const vOff = dst.positions.length / 3;
  dst.positions.push(...src.positions);
  dst.uvs.push(...src.uvs);
  dst.partTags.push(...src.partTags);
  for (const name of MORPH_TARGET_NAMES) {
    dst.morphDeltas[name].push(...src.morphDeltas[name]);
  }
  for (let i = 0; i < src.indices.length; i++) {
    dst.indices.push(src.indices[i] + vOff);
  }
}

/**
 * Adds a sleek solid bevelled box/prism aligned to an arbitrary basis (used for badges, buckles, lenses, pockets, buttons).
 */
function appendBoxPrism(
  part: SculptedPart,
  center: THREE.Vector3,
  axisX: THREE.Vector3,
  axisY: THREE.Vector3,
  axisZ: THREE.Vector3,
  halfW: number,
  halfH: number,
  halfD: number,
  uvRect: AtlasUVRect,
  tag: MeshPartTag,
  slimDelta: [number, number, number] = [0, 0, 0],
  robustDelta: [number, number, number] = [0, 0, 0],
): void {
  const baseIdx = part.positions.length / 3;
  const uMid = (uvRect.uMin + uvRect.uMax) * 0.5;
  const vMid = (uvRect.vMin + uvRect.vMax) * 0.5;

  const corners: Array<[number, number, number]> = [
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
  ];

  for (const [cx, cy, cz] of corners) {
    const p = center
      .clone()
      .addScaledVector(axisX, cx * halfW)
      .addScaledVector(axisY, cy * halfH)
      .addScaledVector(axisZ, cz * halfD);
    part.positions.push(p.x, p.y, p.z);
    part.uvs.push(uMid, vMid);
    part.partTags.push(tag);
    pushMorphs(part, slimDelta, robustDelta);
  }

  // Outward CCW faces assuming (axisX x axisY = axisZ)
  const faces: Array<[number, number, number, number]> = [
    [0, 1, 2, 3], // +Z front
    [5, 4, 7, 6], // -Z back
    [4, 0, 3, 7], // -X left
    [1, 5, 6, 2], // +X right
    [3, 2, 6, 7], // +Y top
    [4, 5, 1, 0], // -Y bottom
  ];
  for (const [a, b, c, d] of faces) {
    part.indices.push(baseIdx + a, baseIdx + b, baseIdx + c);
    part.indices.push(baseIdx + a, baseIdx + c, baseIdx + d);
  }
}

function appendDiscButton(
  part: SculptedPart,
  pos: THREE.Vector3,
  normal: THREE.Vector3,
  radius: number,
  thickness: number,
  uvRect: AtlasUVRect,
  tag: MeshPartTag,
  slimDelta: [number, number, number] = [0, 0, 0],
  robustDelta: [number, number, number] = [0, 0, 0],
): void {
  const N = normal.clone().normalize();
  const p0 = pos.clone().addScaledVector(N, -thickness * 0.25);
  const p1 = pos.clone().addScaledVector(N, thickness);
  appendSplineLoft(
    part,
    [
      { pos: p0, rx: radius, ry: radius, slimScale: 0, robustScale: 0 },
      { pos: p1, rx: radius * 0.85, ry: radius * 0.85, slimScale: 0, robustScale: 0 },
    ],
    10,
    new THREE.Vector3(0, 1, 0),
    tag,
    uvRect,
    true,
    true,
  );
  // Propagate torso morph delta onto newly appended button vertices so buttons stay glued during slim/robust morphs
  const added = 2 * 11 + 2;
  const start = part.positions.length / 3 - added;
  for (let i = Math.max(0, start); i < part.positions.length / 3; i++) {
    part.morphDeltas.body_slim[i * 3] = slimDelta[0];
    part.morphDeltas.body_slim[i * 3 + 1] = slimDelta[1];
    part.morphDeltas.body_slim[i * 3 + 2] = slimDelta[2];
    part.morphDeltas.body_robust[i * 3] = robustDelta[0];
    part.morphDeltas.body_robust[i * 3 + 1] = robustDelta[1];
    part.morphDeltas.body_robust[i * 3 + 2] = robustDelta[2];
  }
}

/**
 * Evaluates a wrapped torso shell from tMin..tMax with optional front opening (e.g. blazer, vest, hawaiian shirt),
 * optional neck collar flare, hem thickness/bevel, and exact body_slim / body_robust morph tracking.
 */
function appendTorsoShell(
  part: SculptedPart,
  gender: Gender,
  opts: {
    tMin: number;
    tMax: number;
    rows?: number;
    cols?: number;
    offsetFn: (t: number, angle: number) => number;
    frontOpeningFn?: (t: number) => number; // half-angle (radians) open on front (+Z)
    neckScoopFn?: (angle: number) => number; // extra downward t drop on neckline
    hemDropFn?: (t: number, angle: number) => number; // extra y drop
    uvRect: AtlasUVRect;
    bridgeChestHollows?: boolean;
    capThickness?: number; // slight inner hem tuck for crisp 3D garment edge
    omitTopTuck?: boolean;
    clampTMinGeo?: number;
    tag?: MeshPartTag;
  },
): void {
  const rows = opts.rows ?? 22;
  const cols = opts.cols ?? 44;
  const tag = opts.tag ?? 'torso';
  const hasOpening = Boolean(opts.frontOpeningFn);
  const baseIdx = part.positions.length / 3;
  const { yStart, yTop } = getTorsoMetrics(gender);

  // Add inner rim tuck ring at bottom (r=0) and optionally top (r=rows+1)
  const tuck = opts.capThickness ?? 0.0025;
  const hasTopTuck = !opts.omitTopTuck;
  const totalRows = rows + 1 + (hasTopTuck ? 1 : 0);

  for (let r = 0; r < totalRows; r++) {
    const isBotTuck = r === 0;
    const isTopTuck = hasTopTuck && r === totalRows - 1;
    const rt = isBotTuck ? 0 : isTopTuck ? 1 : (r - 1) / (rows - 1);
    const v = THREE.MathUtils.lerp(opts.uvRect.vMin, opts.uvRect.vMax, rt);

    for (let c = 0; c <= cols; c++) {
      const cf = c / cols;
      let angle: number;
      if (!hasOpening) {
        angle = (cf * 2 - 1) * Math.PI;
      } else {
        const rawOpen = Math.max(0.02, opts.frontOpeningFn!(opts.tMin + (opts.tMax - opts.tMin) * rt));
        // Sweep from +rawOpen -> +PI -> 2PI - rawOpen (normalized to [-PI..PI] for surface evaluation)
        const sweep = THREE.MathUtils.lerp(rawOpen, Math.PI * 2 - rawOpen, cf);
        angle = sweep > Math.PI ? sweep - Math.PI * 2 : sweep;
      }

      const scoop = opts.neckScoopFn ? opts.neckScoopFn(angle) : 0;
      const tTop = Math.max(opts.tMin + 0.04, opts.tMax - scoop);
      const t = THREE.MathUtils.lerp(opts.tMin, tTop, rt);
      const tGeo = opts.clampTMinGeo !== undefined ? Math.max(opts.clampTMinGeo, t) : t;

      let offset = opts.offsetFn(t, angle);
      if (isBotTuck || isTopTuck) {
        offset = Math.max(0.0008, offset - tuck);
      }

      const pt = evaluateTorsoSurfacePoint(gender, tGeo, angle, offset, {
        bridgeChestHollows: opts.bridgeChestHollows ?? true,
      });

      const baseY = opts.clampTMinGeo !== undefined && t < opts.clampTMinGeo ? yStart + (yTop - yStart) * t : pt.y;
      const dy = (opts.hemDropFn ? opts.hemDropFn(t, angle) : 0) + (isBotTuck ? 0.002 : isTopTuck ? -0.002 : 0);
      part.positions.push(pt.x, baseY + dy, pt.z);
      part.uvs.push(THREE.MathUtils.lerp(opts.uvRect.uMin, opts.uvRect.uMax, cf), v);
      part.partTags.push(tag);
      pushMorphs(part, pt.slimDelta, pt.robustDelta);
    }
  }

  if (!hasOpening) {
    triangulateGrid(part.indices, baseIdx, totalRows, cols, true);
  } else {
    triangulateGrid(part.indices, baseIdx, totalRows, cols + 1, false);
  }
}

/**
 * Adds a smooth folded shirt/jacket collar around the base of the neck (t ~ 0.78..0.855).
 */
function appendFoldedCollar(
  part: SculptedPart,
  gender: Gender,
  uvRect: AtlasUVRect,
  opts: {
    baseT: number;
    collarHeight: number;
    radialOffset: number;
    frontGapRad: number;
    isStandCollar?: boolean;
  },
): void {
  const rows = 6;
  const cols = 34;
  const baseIdx = part.positions.length / 3;

  for (let r = 0; r < rows; r++) {
    const rt = r / (rows - 1);
    const v = THREE.MathUtils.lerp(uvRect.vMin, uvRect.vMax, rt);
    for (let c = 0; c <= cols; c++) {
      const cf = c / cols;
      const sweep = THREE.MathUtils.lerp(opts.frontGapRad, Math.PI * 2 - opts.frontGapRad, cf);
      const angle = sweep > Math.PI ? sweep - Math.PI * 2 : sweep;
      const cosA = Math.cos(angle);

      let t = opts.baseT;
      let offset = opts.radialOffset;
      let dy = 0;

      if (opts.isStandCollar) {
        t = opts.baseT + rt * 0.062;
        offset = opts.radialOffset + (1 - rt) * 0.002 + rt * 0.0045;
        dy = rt * opts.collarHeight * 0.50;
      } else {
        if (rt <= 0.45) {
          const u = rt / 0.45;
          t = opts.baseT + u * 0.048;
          offset = opts.radialOffset + u * 0.0035;
          dy = u * opts.collarHeight * 0.48;
        } else {
          const u = (rt - 0.45) / 0.55;
          const frontPoint = cosA > 0.25 ? cosA * 0.022 : 0;
          t = opts.baseT + 0.048 - u * (0.056 + frontPoint);
          offset = opts.radialOffset + 0.0055 + u * 0.0095;
          dy = (1 - u) * opts.collarHeight * 0.48 - u * 0.006;
        }
      }

      const pt = evaluateTorsoSurfacePoint(gender, t, angle, offset, { bridgeChestHollows: true });
      part.positions.push(pt.x, pt.y + dy, pt.z);
      part.uvs.push(THREE.MathUtils.lerp(uvRect.uMin, uvRect.uMax, cf), v);
      part.partTags.push('torso');
      pushMorphs(part, pt.slimDelta, pt.robustDelta);
    }
  }
  triangulateGrid(part.indices, baseIdx, rows, cols + 1, false);
}

/**
 * Adds a sleek tailored arm sleeve following exact armStations from shoulder cap to desired length (short / 3/4 / long).
 */
function appendArmSleeve(
  part: SculptedPart,
  gender: Gender,
  side: 1 | -1,
  uvRect: AtlasUVRect,
  opts: {
    lengthMode: 'cap' | 'short' | 'threequarter' | 'long';
    radialOffset: number;
    cuffFlare?: number;
    accentCuffRect?: AtlasUVRect;
  },
): void {
  const tag: MeshPartTag = side > 0 ? 'armL' : 'armR';
  const { palmFaceTarget, armStations } = getArmBasisAndStations(gender, side);

  const maxIdx =
    opts.lengthMode === 'cap'
      ? 4
      : opts.lengthMode === 'short'
        ? 6
        : opts.lengthMode === 'threequarter'
          ? 8
          : armStations.length - 1;

  const sub: SplineStation[] = armStations.slice(0, maxIdx + 1).map((st, idx) => {
    const isCuff = idx === maxIdx;
    const isShoulderFlex = idx >= 0 && idx <= 3 ? 0.0028 : 0;
    const isElbowFlex = idx >= 5 && idx <= 8 ? 0.0026 : 0;
    const flare = isCuff ? (opts.cuffFlare ?? 0.0044) : idx === 0 ? 0.0018 : 0.0018;
    const extra = opts.radialOffset + flare + isShoulderFlex + isElbowFlex;
    return {
      pos: st.pos.clone(),
      rx: st.rx + extra,
      ry: st.ry + extra,
      slimScale: st.slimScale,
      robustScale: st.robustScale,
    };
  });

  // Pull sleeve hem cleanly behind the wrist so cuff trim never swallows the palm or knuckles
  if (opts.lengthMode === 'long' && sub.length >= 2) {
    const last = sub[sub.length - 1];
    const prev = sub[sub.length - 2];
    last.pos.lerpVectors(prev.pos, last.pos, 0.82);
  }

  appendSplineLoft(part, sub, 20, palmFaceTarget, tag, uvRect, true, true);

  // Crisp contrasting cuff band near sleeve hem (e.g., chef coat crimson cuff, pilot gold stripe, firefighter hi-vis band)
  if (opts.accentCuffRect && sub.length >= 2) {
    const endSt = sub[sub.length - 1];
    const prevSt = sub[sub.length - 2];
    const cuffStart = new THREE.Vector3().lerpVectors(prevSt.pos, endSt.pos, 0.70);
    const cuffMid = new THREE.Vector3().lerpVectors(prevSt.pos, endSt.pos, 0.88);
    appendSplineLoft(
      part,
      [
        { pos: cuffStart, rx: endSt.rx + 0.0022, ry: endSt.ry + 0.0022, slimScale: endSt.slimScale, robustScale: endSt.robustScale },
        { pos: cuffMid, rx: endSt.rx + 0.0024, ry: endSt.ry + 0.0024, slimScale: endSt.slimScale, robustScale: endSt.robustScale },
      ],
      20,
      palmFaceTarget,
      tag,
      opts.accentCuffRect,
      true,
      true,
    );
  }
}

// ===========================================================================
// 1. SHIRTS / TOPS
// ===========================================================================
export function buildShirtPart(gender: Gender, style: ShirtId, loadout: ClothingLoadout): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const isF = gender === 'female';
  const uv = CLOTHING_UV_RECTS.shirt;
  const hasPantsOrSkirt = loadout.pants.styleId !== 'none' || loadout.skirt.styleId !== 'none';
  const isUntucked = style === 'chef_coat' || style === 'hawaiian' || style === 'scrub_top' || style === 'prisoner_shirt';
  const tMin = isUntucked ? 0.165 : hasPantsOrSkirt ? 0.215 : 0.235;

  if (style === 'bikini_halter') {
    // Clean sculpted summer beach halter top (female sculpted cups + band; male open beach vest)
    appendTorsoShell(part, gender, {
      tMin: isF ? 0.505 : 0.52,
      tMax: isF ? 0.675 : 0.69,
      rows: 12,
      cols: 36,
      uvRect: uv,
      offsetFn: () => 0.0062,
      neckScoopFn: (a) => (Math.cos(a) > 0.2 ? Math.cos(a) * 0.032 : 0.025),
      bridgeChestHollows: false,
    });
    // Neck halter straps wrapping up to t = 0.84
    for (const s of [-1, 1] as const) {
      const p0 = evaluateTorsoSurfacePoint(gender, 0.65, s * 0.42, 0.0065);
      const p1 = evaluateTorsoSurfacePoint(gender, 0.78, s * 0.56, 0.0058);
      const p2 = evaluateTorsoSurfacePoint(gender, 0.85, s * 2.15, 0.0058);
      appendSplineLoft(
        part,
        [
          { pos: new THREE.Vector3(p0.x, p0.y, p0.z), rx: 0.0085, ry: 0.004, slimScale: 0, robustScale: 0 },
          { pos: new THREE.Vector3(p1.x, p1.y, p1.z), rx: 0.008, ry: 0.004, slimScale: 0, robustScale: 0 },
          { pos: new THREE.Vector3(p2.x, p2.y, p2.z), rx: 0.007, ry: 0.0035, slimScale: 0, robustScale: 0 },
        ],
        8,
        new THREE.Vector3(0, 1, 0),
        'torso',
        uv,
        true,
        true,
      );
    }
    return part;
  }

  const baseOffset = style === 'wetsuit_top' ? 0.0064 : 0.0074;
  const sleeveMode: 'cap' | 'short' | 'threequarter' | 'long' | 'none' =
    style === 'tank_top'
      ? 'none'
      : style === 'wetsuit_top' || style === 'chef_coat' || style === 'dress_shirt'
        ? 'long'
        : 'short';

  const frontOpen =
    style === 'hawaiian'
      ? (t: number) => (t > 0.62 ? (t - 0.62) * 0.95 + 0.06 : 0.05)
      : undefined;

  appendTorsoShell(part, gender, {
    tMin,
    tMax: style === 'chef_coat' || style === 'wetsuit_top' ? 0.835 : 0.818,
    rows: 22,
    cols: 44,
    uvRect: uv,
    frontOpeningFn: frontOpen,
    offsetFn: (t) => {
      const untuckFlare = isUntucked && t < 0.35 ? (0.35 - t) * 0.145 : 0;
      const waistBendEase = Math.exp(-Math.pow((t - 0.36) / 0.14, 2)) * 0.0022;
      const clavicleClear = t > 0.72 ? 0.0014 : 0;
      return baseOffset + untuckFlare + waistBendEase + clavicleClear;
    },
    neckScoopFn: (angle) => {
      const cosA = Math.cos(angle);
      if (cosA <= 0) return 0.010;
      if (style === 'scrub_top') return cosA * 0.098; // crisp V-neck
      if (style === 'tank_top') return cosA * 0.092;
      if (style === 'tshirt') return cosA * (isF ? 0.072 : 0.056);
      if (style === 'polo') return cosA * 0.042;
      if (style === 'dress_shirt') return cosA * 0.020;
      return cosA * 0.020;
    },
    capThickness: 0.001,
    omitTopTuck: true,
    bridgeChestHollows: style !== 'wetsuit_top',
  });

  // Tank-top / shirt sleeves (omitted when worn under a long-sleeved jacket to eliminate inter-layer clipping)
  if (loadout.jacket.styleId === 'none') {
    if (style === 'tank_top') {
      for (const s of [-1, 1] as const) {
        appendArmSleeve(part, gender, s, uv, {
          lengthMode: 'cap',
          radialOffset: 0.0072,
        });
      }
    } else if (sleeveMode !== 'none') {
      for (const s of [-1, 1] as const) {
        appendArmSleeve(part, gender, s, uv, {
          lengthMode: sleeveMode,
          radialOffset: style === 'chef_coat' ? 0.0096 : style === 'wetsuit_top' ? 0.0068 : 0.0078,
          cuffFlare: style === 'wetsuit_top' ? 0.0014 : 0.0044,
          accentCuffRect: style === 'chef_coat' ? TRIM_UV.crimson : undefined,
        });
      }
    }
  }

  // Collars & crisp uniform details
  if (style === 'dress_shirt' || style === 'polo' || style === 'hawaiian') {
    appendFoldedCollar(part, gender, uv, {
      baseT: 0.79,
      collarHeight: 0.038,
      radialOffset: 0.0080,
      frontGapRad: style === 'hawaiian' ? 0.22 : 0.012,
    });
  } else if (style === 'chef_coat') {
    appendFoldedCollar(part, gender, TRIM_UV.crimson, {
      baseT: 0.805,
      collarHeight: 0.032,
      radialOffset: 0.0074,
      frontGapRad: 0.012,
      isStandCollar: true,
    });
    for (let row = 0; row < 4; row++) {
      const bt = 0.44 + row * 0.085;
      for (const sideAng of [-0.15, 0.15]) {
        const bp = evaluateTorsoSurfacePoint(gender, bt, sideAng, 0.0096, { bridgeChestHollows: true });
        appendDiscButton(
          part,
          new THREE.Vector3(bp.x, bp.y, bp.z),
          new THREE.Vector3(bp.sinA * 0.5, 0, bp.cosA).normalize(),
          0.0055,
          0.0032,
          TRIM_UV.darkRubber,
          'torso',
          bp.slimDelta,
          bp.robustDelta,
        );
      }
    }
  }

  // Dress shirt chest pockets, front placket buttons & police shield badge (only when outermost layer)
  if (style === 'dress_shirt' && loadout.jacket.styleId === 'none' && loadout.vest.styleId === 'none') {
    for (const s of [-1, 1] as const) {
      const p = evaluateTorsoSurfacePoint(gender, 0.58, s * 0.42, 0.0098, { bridgeChestHollows: true });
      const fwd = new THREE.Vector3(p.sinA * 0.6, 0, p.cosA).normalize();
      const right = new THREE.Vector3(p.cosA, 0, -p.sinA * 0.6).normalize();
      const up = new THREE.Vector3().crossVectors(fwd, right).normalize();
      appendBoxPrism(
        part,
        new THREE.Vector3(p.x, p.y, p.z),
        right,
        up,
        fwd,
        0.020,
        0.024,
        0.0018,
        uv,
        'torso',
        p.slimDelta,
        p.robustDelta,
      );
    }
    for (const bt of [0.38, 0.50, 0.62, 0.73]) {
      const bp = evaluateTorsoSurfacePoint(gender, bt, 0, 0.0096, { bridgeChestHollows: true });
      appendDiscButton(
        part,
        new THREE.Vector3(bp.x, bp.y, bp.z),
        new THREE.Vector3(0, 0, 1),
        0.0038,
        0.0022,
        TRIM_UV.darkRubber,
        'torso',
        bp.slimDelta,
        bp.robustDelta,
      );
    }
    if (loadout.accessories.styleId === 'utility_belt') {
      const badgeP = evaluateTorsoSurfacePoint(gender, 0.635, 0.42, 0.0118, { bridgeChestHollows: true });
      appendDiscButton(
        part,
        new THREE.Vector3(badgeP.x, badgeP.y, badgeP.z),
        new THREE.Vector3(badgeP.sinA * 0.4, 0, badgeP.cosA).normalize(),
        0.0115,
        0.0035,
        TRIM_UV.silver,
        'torso',
        badgeP.slimDelta,
        badgeP.robustDelta,
      );
    }
  }

  return part;
}

// ===========================================================================
// 2. JACKETS / COATS
// ===========================================================================
export function buildJacketPart(gender: Gender, style: JacketId): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const isF = gender === 'female';
  const uv = CLOTHING_UV_RECTS.jacket;

  const isLongCoat = style === 'lab_coat' || style === 'lab_coat_bloody' || style === 'priest_cassock';
  const isClosed = style === 'firefighter_coat' || style === 'military_jacket' || style === 'priest_cassock';
  const baseOffset = 0.0138;

  appendTorsoShell(part, gender, {
    tMin: isLongCoat ? 0.05 : 0.165,
    tMax: style === 'firefighter_coat' || style === 'priest_cassock' ? 0.832 : 0.818,
    rows: 24,
    cols: 44,
    uvRect: uv,
    frontOpeningFn: isClosed
      ? undefined
      : (t) => {
          if (isLongCoat) {
            return t > 0.56 ? THREE.MathUtils.lerp(0.055, 0.20, smoothstep(0.56, 0.80, t)) : 0.055;
          }
          if (t > 0.46) {
            return THREE.MathUtils.lerp(0.055, isF ? 0.25 : 0.23, smoothstep(0.46, 0.80, t));
          }
          return 0.055;
        },
    offsetFn: (t) => {
      const hipFlare = t < 0.28 ? (0.28 - t) * (isLongCoat ? 0.105 : 0.098) : 0;
      const waistEase = Math.exp(-Math.pow((t - 0.36) / 0.14, 2)) * 0.0022;
      return baseOffset + hipFlare + waistEase;
    },
    capThickness: 0.0014,
    omitTopTuck: true,
    clampTMinGeo: isLongCoat ? 0.145 : undefined,
    bridgeChestHollows: true,
    hemDropFn: (t) =>
      isLongCoat && t < 0.09
        ? (style === 'priest_cassock' ? -0.34 : -0.19) * (1 - t / 0.09)
        : 0,
  });

  // Tailored long sleeves with crisp uniform details
  for (const s of [-1, 1] as const) {
    appendArmSleeve(part, gender, s, uv, {
      lengthMode: 'long',
      radialOffset: 0.0145,
      cuffFlare: style === 'firefighter_coat' ? 0.0070 : 0.0042,
      accentCuffRect:
        style === 'firefighter_coat'
          ? TRIM_UV.hivisLime
          : style === 'pilot_jacket'
            ? TRIM_UV.gold
            : style === 'hitman_suit'
              ? TRIM_UV.crispWhite
              : undefined,
    });
  }

  // Collar / Notched Lapels
  if (style === 'firefighter_coat' || style === 'military_jacket' || style === 'priest_cassock') {
    appendFoldedCollar(part, gender, uv, {
      baseT: 0.802,
      collarHeight: 0.042,
      radialOffset: 0.0140,
      frontGapRad: 0.012,
      isStandCollar: true,
    });
    if (style === 'priest_cassock') {
      const cp = evaluateTorsoSurfacePoint(gender, 0.822, 0, baseOffset + 0.014, { bridgeChestHollows: true });
      appendBoxPrism(
        part,
        new THREE.Vector3(cp.x, cp.y, cp.z),
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, 1),
        0.018,
        0.014,
        0.0035,
        TRIM_UV.crispWhite,
        'torso',
        cp.slimDelta,
        cp.robustDelta,
      );
      for (const bt of [0.34, 0.44, 0.54, 0.64, 0.74]) {
        const bp = evaluateTorsoSurfacePoint(gender, bt, 0, baseOffset + 0.0035, { bridgeChestHollows: true });
        appendDiscButton(
          part,
          new THREE.Vector3(bp.x, bp.y, bp.z),
          new THREE.Vector3(0, 0, 1),
          0.0048,
          0.0025,
          TRIM_UV.darkRubber,
          'torso',
          bp.slimDelta,
          bp.robustDelta,
        );
      }
    }
  } else {
    appendFoldedCollar(part, gender, uv, {
      baseT: 0.79,
      collarHeight: 0.040,
      radialOffset: 0.0140,
      frontGapRad: 0.18,
    });
    // Sculpted V-neck folded lapels framing the shirt & tie cleanly on the jacket chest
    for (const sideSign of [-1, 1] as const) {
      const lapelStations: SplineStation[] = [0.78, 0.70, 0.60, 0.48].map((lt, idx) => {
        const edgeAng = sideSign * THREE.MathUtils.lerp(0.28, 0.115, idx / 3);
        const p = evaluateTorsoSurfacePoint(gender, lt, edgeAng, baseOffset + 0.0045, {
          bridgeChestHollows: true,
        });
        const widths = [0.015, 0.019, 0.016, 0.008];
        return {
          pos: new THREE.Vector3(p.x, p.y, p.z),
          rx: widths[idx],
          ry: 0.0035,
          slimScale: -0.04,
          robustScale: 0.06,
        };
      });
      appendSplineLoft(part, lapelStations, 8, new THREE.Vector3(0, 0, 1), 'torso', uv, true, true);
    }
  }

  // Jacket-specific signature 3D accents
  if (style === 'firefighter_coat') {
    for (const bandT of [0.27, 0.48]) {
      appendTorsoShell(part, gender, {
        tMin: bandT,
        tMax: bandT + 0.042,
        rows: 4,
        cols: 40,
        uvRect: TRIM_UV.hivisLime,
        offsetFn: () => baseOffset + 0.0045,
        bridgeChestHollows: true,
        capThickness: 0.001,
      });
    }
  } else if (style === 'blazer' || style === 'pilot_jacket' || style === 'hitman_suit') {
    const btnRect = style === 'pilot_jacket' ? TRIM_UV.gold : TRIM_UV.darkRubber;
    const colsBtn = style === 'pilot_jacket' ? [-0.14, 0.14] : [0.03];
    for (const bt of [0.33, 0.42]) {
      for (const a of colsBtn) {
        const bp = evaluateTorsoSurfacePoint(gender, bt, a, baseOffset + 0.003, { bridgeChestHollows: true });
        appendDiscButton(
          part,
          new THREE.Vector3(bp.x, bp.y, bp.z),
          new THREE.Vector3(bp.sinA * 0.4, 0, bp.cosA).normalize(),
          0.006,
          0.003,
          btnRect,
          'torso',
          bp.slimDelta,
          bp.robustDelta,
        );
      }
    }
    if (style === 'hitman_suit') {
      const hanker = evaluateTorsoSurfacePoint(gender, 0.62, -0.35, baseOffset + 0.005, { bridgeChestHollows: true });
      appendBoxPrism(
        part,
        new THREE.Vector3(hanker.x, hanker.y, hanker.z),
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, 1),
        0.018,
        0.008,
        0.0025,
        TRIM_UV.crimson,
        'torso',
        hanker.slimDelta,
        hanker.robustDelta,
      );
    }
    if (style === 'pilot_jacket') {
      // Gold captain chest wings & shoulder epaulettes
      const wp = evaluateTorsoSurfacePoint(gender, 0.64, -0.36, baseOffset + 0.004, { bridgeChestHollows: true });
      appendBoxPrism(
        part,
        new THREE.Vector3(wp.x, wp.y, wp.z),
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, 1),
        0.020,
        0.005,
        0.0025,
        TRIM_UV.gold,
        'torso',
        wp.slimDelta,
        wp.robustDelta,
      );
      for (const sideSign of [-1, 1] as const) {
        const ep = evaluateTorsoSurfacePoint(gender, 0.785, sideSign * 1.48, baseOffset + 0.005, { bridgeChestHollows: true });
        appendBoxPrism(
          part,
          new THREE.Vector3(ep.x, ep.y, ep.z),
          new THREE.Vector3(sideSign, 0.12, 0).normalize(),
          new THREE.Vector3(-sideSign * 0.12, 1, 0).normalize(),
          new THREE.Vector3(0, 0, 1),
          0.022,
          0.003,
          0.011,
          TRIM_UV.gold,
          'torso',
          ep.slimDelta,
          ep.robustDelta,
        );
      }
    }
  } else if (style === 'police_jacket' || style === 'military_jacket' || style === 'denim_jacket') {
    for (const s of [-1, 1] as const) {
      const p = evaluateTorsoSurfacePoint(gender, 0.59, s * 0.40, baseOffset + 0.0035, { bridgeChestHollows: true });
      const fwd = new THREE.Vector3(p.sinA * 0.6, 0, p.cosA).normalize();
      const right = new THREE.Vector3(p.cosA, 0, -p.sinA * 0.6).normalize();
      const up = new THREE.Vector3().crossVectors(fwd, right).normalize();
      appendBoxPrism(
        part,
        new THREE.Vector3(p.x, p.y, p.z),
        right,
        up,
        fwd,
        0.021,
        0.024,
        0.0022,
        uv,
        'torso',
        p.slimDelta,
        p.robustDelta,
      );
    }
    if (style === 'police_jacket') {
      const bp = evaluateTorsoSurfacePoint(gender, 0.63, 0.38, baseOffset + 0.0075, { bridgeChestHollows: true });
      appendDiscButton(
        part,
        new THREE.Vector3(bp.x, bp.y, bp.z),
        new THREE.Vector3(bp.sinA * 0.4, 0, bp.cosA).normalize(),
        0.011,
        0.0035,
        TRIM_UV.silver,
        'torso',
        bp.slimDelta,
        bp.robustDelta,
      );
    }
  }

  return part;
}

// ===========================================================================
// 3. VESTS / HARNESSES / OVERALLS BIB
// ===========================================================================
export function buildVestPart(gender: Gender, style: VestId, loadout: ClothingLoadout): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const uv = CLOTHING_UV_RECTS.vest;
  const hasJacket = loadout.jacket.styleId !== 'none';
  const baseOffset = hasJacket ? 0.0206 : 0.0124;

  if (style === 'overall_bib') {
    // Classic construction worker bib apron + twin over-shoulder straps (matches reference worker!)
    appendTorsoShell(part, gender, {
      tMin: 0.21,
      tMax: 0.62,
      rows: 14,
      cols: 36,
      uvRect: uv,
      offsetFn: () => baseOffset + 0.001,
      neckScoopFn: (a) => (Math.cos(a) < 0 ? 0.30 : 0),
      bridgeChestHollows: true,
    });
    for (const s of [-1, 1] as const) {
      const pts = [0.60, 0.72, 0.79, 0.68, 0.44].map((t, idx) => {
        const ang = idx < 2 ? s * 0.48 : idx === 2 ? s * 1.45 : s * 2.55;
        const p = evaluateTorsoSurfacePoint(gender, t, ang, baseOffset + 0.002, { bridgeChestHollows: true });
        return new THREE.Vector3(p.x, p.y, p.z);
      });
      appendSplineLoft(
        part,
        pts.map((pos) => ({ pos, rx: 0.015, ry: 0.0045, slimScale: -0.05, robustScale: 0.07 })),
        10,
        new THREE.Vector3(1, 0, 0),
        'torso',
        uv,
        true,
        true,
      );
      const bp = evaluateTorsoSurfacePoint(gender, 0.61, s * 0.46, baseOffset + 0.005, { bridgeChestHollows: true });
      appendDiscButton(
        part,
        new THREE.Vector3(bp.x, bp.y, bp.z),
        new THREE.Vector3(0, 0, 1),
        0.006,
        0.003,
        TRIM_UV.gold,
        'torso',
        bp.slimDelta,
        bp.robustDelta,
      );
    }
    return part;
  }

  appendTorsoShell(part, gender, {
    tMin: style === 'life_vest' ? 0.27 : 0.22,
    tMax: 0.77,
    rows: 18,
    cols: 40,
    uvRect: uv,
    frontOpeningFn:
      style === 'hivis_vest' || style === 'suit_vest'
        ? (t) => (t > 0.45 ? (t - 0.45) * 1.1 + 0.04 : 0.04)
        : undefined,
    offsetFn: (t) => baseOffset + (style === 'tactical_vest' || style === 'life_vest' ? 0.0048 : 0.001) + (t > 0.68 ? -0.001 : 0),
    neckScoopFn: (a) => (Math.cos(a) > 0 ? Math.cos(a) * 0.095 : 0.025),
    bridgeChestHollows: true,
  });

  if (style === 'hivis_vest') {
    // High-visibility twin horizontal yellow-lime/silver safety stripes
    for (const bandT of [0.29, 0.41]) {
      appendTorsoShell(part, gender, {
        tMin: bandT,
        tMax: bandT + 0.045,
        rows: 4,
        cols: 36,
        uvRect: TRIM_UV.hivisLime,
        frontOpeningFn: () => 0.05,
        offsetFn: () => baseOffset + 0.0035,
        bridgeChestHollows: true,
      });
    }
  } else if (style === 'tactical_vest') {
    // Front ammo/radio pouches + dark shoulder buckle straps
    for (const s of [-1, 1] as const) {
      for (const pxAng of [0.22, 0.48]) {
        const p = evaluateTorsoSurfacePoint(gender, 0.34, s * pxAng, baseOffset + 0.011, { bridgeChestHollows: true });
        const fwd = new THREE.Vector3(p.sinA * 0.4, 0, p.cosA).normalize();
        const right = new THREE.Vector3(p.cosA, 0, -p.sinA * 0.4).normalize();
        const up = new THREE.Vector3().crossVectors(fwd, right).normalize();
        appendBoxPrism(
          part,
          new THREE.Vector3(p.x, p.y, p.z),
          right,
          up,
          fwd,
          0.021,
          0.028,
          0.011,
          uv,
          'torso',
          p.slimDelta,
          p.robustDelta,
        );
      }
    }
  } else if (style === 'life_vest') {
    // Twin dark webbing buckle straps around chest & waist
    for (const bandT of [0.34, 0.49]) {
      appendTorsoShell(part, gender, {
        tMin: bandT,
        tMax: bandT + 0.032,
        rows: 3,
        cols: 36,
        uvRect: TRIM_UV.darkRubber,
        offsetFn: () => baseOffset + 0.0072,
        bridgeChestHollows: true,
      });
    }
  } else if (style === 'suit_vest') {
    for (const bt of [0.28, 0.36, 0.44]) {
      const bp = evaluateTorsoSurfacePoint(gender, bt, 0.02, baseOffset + 0.0035, { bridgeChestHollows: true });
      appendDiscButton(
        part,
        new THREE.Vector3(bp.x, bp.y, bp.z),
        new THREE.Vector3(0, 0, 1),
        0.0052,
        0.0025,
        TRIM_UV.darkRubber,
        'torso',
        bp.slimDelta,
        bp.robustDelta,
      );
    }
  }

  return part;
}

// ===========================================================================
// 4. PANTS / TROUSERS / SHORTS / SWIM TRUNKS
// ===========================================================================
export function buildPantsPart(gender: Gender, style: PantsId): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const isF = gender === 'female';
  const uv = CLOTHING_UV_RECTS.pants;

  const isShorts = style === 'shorts' || style === 'swim_trunks';
  const isBaggy = style === 'firefighter_pants' || style === 'cargo' || style === 'prisoner_pants';
  const isTight = style === 'wetsuit_legs';
  const legOffset = isTight ? 0.0066 : isBaggy ? 0.0132 : style === 'jeans' ? 0.0086 : 0.0098;

  // Smooth Waistband-to-Hip Pelvis Shell (never pinches inward at groin like underwear!)
  const pRows = 14;
  const pCols = 44;
  const pBase = part.positions.length / 3;
  const { yStart, yTop } = getTorsoMetrics(gender);

  for (let r = 0; r < pRows; r++) {
    const rt = r / (pRows - 1);
    const t = THREE.MathUtils.lerp(0.005, 0.248, rt);
    const v = THREE.MathUtils.lerp(uv.vMin, uv.vMax, rt);
    const waistOff = isTight ? 0.0068 : 0.0112;

    for (let c = 0; c <= pCols; c++) {
      const cf = c / pCols;
      const angle = (cf * 2 - 1) * Math.PI;
      const pt = evaluateTorsoSurfacePoint(gender, Math.max(0.01, t), angle, waistOff, {
        bridgeChestHollows: true,
      });

      const x = pt.x;
      let z = pt.z;
      let y = yStart + (yTop - yStart) * t;

      if (rt < 0.35) {
        const centerFactor = Math.max(0, Math.cos(angle));
        const lowerCover = 1 - rt / 0.35;
        z += centerFactor * lowerCover * 0.010;
        y -= lowerCover * 0.006;
      }

      part.positions.push(x, y, z);
      part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, cf), v);
      part.partTags.push('torso');
      pushMorphs(part, pt.slimDelta, pt.robustDelta);
    }
  }
  triangulateGrid(part.indices, pBase, pRows, pCols, true);

  // Left & Right Pant Legs following exact legSplineStations (seamless blend under pelvis shell + hip/knee flex ease)
  for (const side of [1, -1] as const) {
    const tag: MeshPartTag = side > 0 ? 'legL' : 'legR';
    const rawStations = getLegSplineStations(gender, side);

    let stations: SplineStation[];
    if (isShorts) {
      const s0 = rawStations[0];
      const s1 = rawStations[1];
      const s2 = rawStations[2];
      const hemPos = new THREE.Vector3().lerpVectors(s2.pos, rawStations[3].pos, 0.22);
      const hemRx = THREE.MathUtils.lerp(s2.rx, rawStations[3].rx, 0.22) + (style === 'swim_trunks' ? 0.0145 : 0.011);
      const hemRy = THREE.MathUtils.lerp(s2.ry, rawStations[3].ry, 0.22) + (style === 'swim_trunks' ? 0.0145 : 0.011);
      stations = [
        { pos: s0.pos.clone().add(new THREE.Vector3(-side * 0.006, 0.018, 0)), rx: s0.rx + 0.0075, ry: s0.ry + 0.0075, slimScale: s0.slimScale, robustScale: s0.robustScale },
        { pos: s1.pos.clone(), rx: s1.rx + 0.0105, ry: s1.ry + 0.0105, slimScale: s1.slimScale, robustScale: s1.robustScale },
        { pos: s2.pos.clone(), rx: s2.rx + 0.012, ry: s2.ry + 0.012, slimScale: s2.slimScale, robustScale: s2.robustScale },
        { pos: hemPos, rx: hemRx, ry: hemRy, slimScale: s2.slimScale, robustScale: s2.robustScale },
      ];
    } else {
      const maxIdx = rawStations.length - 1;
      stations = rawStations.slice(0, maxIdx).map((st, idx) => {
        const straightBonus = isBaggy && idx >= 4 ? 0.0095 : style === 'dress_pants' && idx >= 5 ? 0.0055 : 0;
        const flare = idx === maxIdx - 1 ? 0.0035 : 0;
        const hipCreaseEase = idx === 0 ? 0.0052 : idx === 1 ? 0.0038 : 0;
        const kneeEase = idx === 3 || idx === 4 ? 0.0028 : 0;
        const pos = st.pos.clone();
        if (idx === 0) {
          pos.y += 0.022;
          pos.x -= side * 0.007;
        }
        return {
          pos,
          rx: st.rx + legOffset + straightBonus + flare + hipCreaseEase + kneeEase,
          ry: st.ry + legOffset + straightBonus + flare + hipCreaseEase + kneeEase,
          slimScale: st.slimScale,
          robustScale: st.robustScale,
        };
      });
    }

    appendSplineLoft(part, stations, 20, new THREE.Vector3(0, 0, 1), tag, uv, true, true);

    // Firefighter pant ankle reflective stripe
    if (style === 'firefighter_pants' && stations.length >= 2) {
      const ankleSt = stations[stations.length - 1];
      const calfSt = stations[stations.length - 2];
      const p0 = new THREE.Vector3().lerpVectors(calfSt.pos, ankleSt.pos, 0.45);
      const p1 = new THREE.Vector3().lerpVectors(calfSt.pos, ankleSt.pos, 0.80);
      appendSplineLoft(
        part,
        [
          { pos: p0, rx: ankleSt.rx + 0.0025, ry: ankleSt.ry + 0.0025, slimScale: ankleSt.slimScale, robustScale: ankleSt.robustScale },
          { pos: p1, rx: ankleSt.rx + 0.0025, ry: ankleSt.ry + 0.0025, slimScale: ankleSt.slimScale, robustScale: ankleSt.robustScale },
        ],
        20,
        new THREE.Vector3(0, 0, 1),
        tag,
        TRIM_UV.hivisLime,
        true,
        true,
      );
    }

    // Cargo pant side thigh pockets
    if (style === 'cargo') {
      const thigh = rawStations[2];
      const pPos = thigh.pos.clone().add(new THREE.Vector3(side * (thigh.rx + legOffset + 0.006), 0.01, 0));
      appendBoxPrism(
        part,
        pPos,
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(side, 0, 0),
        0.026,
        0.036,
        0.007,
        uv,
        tag,
        [side * (isF ? -0.006 : -0.007), 0, 0],
        [side * 0.011, 0, 0],
      );
    }
  }

  return part;
}

// ===========================================================================
// 5. SKIRTS (Pencil, Pleated, Casual Mini, Beach Sarong)
// ===========================================================================
export function buildSkirtPart(gender: Gender, style: SkirtId): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const isF = gender === 'female';
  const j = getJointPositions(gender);
  const uv = CLOTHING_UV_RECTS.skirt;

  const waistPos = evaluateTorsoSurfacePoint(gender, 0.25, 0, 0.0115);
  const hipBase = evaluateTorsoSurfacePoint(gender, 0.14, 0, 0.0135);
  const waistY = waistPos.y;
  const hemY =
    style === 'pencil'
      ? j.kneeY + 0.035
      : style === 'pleated'
        ? j.kneeY + 0.10
        : style === 'sarong'
          ? j.kneeY + 0.02
          : j.hipY - 0.19;

  const rows = 18;
  const cols = style === 'pleated' ? 64 : 44;
  const baseIdx = part.positions.length / 3;

  // Double-layer outer + subtle underside hem tuck so skirt looks solid from every angle
  const totalRows = rows + 1;
  for (let r = 0; r < totalRows; r++) {
    const isUnderHem = r === 0;
    const rt = isUnderHem ? 0.0 : (r - 1) / (rows - 1); // 0 = hem (bottom), 1 = waist (top)
    const v = THREE.MathUtils.lerp(uv.vMin, uv.vMax, rt);

    for (let c = 0; c <= cols; c++) {
      const cf = c / cols;
      const angle = (cf * 2 - 1) * Math.PI;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);

      // Blend from exact upper-pelvis shape near waist (rt > 0.65) to wider skirt silhouette below
      const tTorso = THREE.MathUtils.lerp(0.08, 0.255, smoothstep(0.55, 1.0, rt));
      const tPt = evaluateTorsoSurfacePoint(gender, tTorso, angle, 0.0115, { bridgeChestHollows: true });

      const hipRx = (isF ? 0.178 : 0.166) + 0.0155;
      const hipRzF = (isF ? 0.114 : 0.112) + 0.0155;
      const hipRzB = (isF ? 0.132 : 0.122) + 0.0155;

      const flareRatio =
        style === 'pencil'
          ? THREE.MathUtils.lerp(0.98, 1.03, smoothstep(0.0, 0.68, rt))
          : style === 'pleated'
            ? THREE.MathUtils.lerp(1.26, 1.03, smoothstep(0.0, 0.78, rt))
            : style === 'sarong'
              ? THREE.MathUtils.lerp(1.09, 1.02, smoothstep(0.0, 0.72, rt))
              : THREE.MathUtils.lerp(1.16, 1.02, smoothstep(0.0, 0.75, rt));

      const pleatAmp =
        style === 'pleated'
          ? (1 - smoothstep(0.0, 0.88, rt)) * 0.011 * Math.cos(angle * 16)
          : 0;
      const sarongSlope =
        style === 'sarong' ? (1 - rt) * (0.045 * sinA + 0.025 * Math.max(0, cosA)) : 0;

      const skirtX = (hipRx * flareRatio + pleatAmp) * sinA;
      const skirtZ =
        ((cosA >= 0 ? hipRzF : hipRzB) * flareRatio + pleatAmp) * cosA + hipBase.prof.zOff;
      const skirtY = THREE.MathUtils.lerp(hemY + sarongSlope, waistY, rt);

      const torsoBlend = smoothstep(0.66, 1.0, rt);
      let x = THREE.MathUtils.lerp(skirtX, tPt.x, torsoBlend);
      let z = THREE.MathUtils.lerp(skirtZ, tPt.z, torsoBlend);
      const y = THREE.MathUtils.lerp(skirtY, tPt.y, torsoBlend);

      if (isUnderHem) {
        x *= 0.96;
        z = hipBase.prof.zOff + (z - hipBase.prof.zOff) * 0.96;
      }

      part.positions.push(x, y, z);
      part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, cf), v);
      part.partTags.push('skirt');

      const slimScale = -0.095;
      const robustScale = 0.16;
      pushMorphs(
        part,
        [x * slimScale, 0, (z - hipBase.prof.zOff) * slimScale * 0.85],
        [x * robustScale, 0, (z - hipBase.prof.zOff) * robustScale * 1.05],
      );
    }
  }

  triangulateGrid(part.indices, baseIdx, totalRows, cols, true);
  return part;
}

// ===========================================================================
// 6. SHOES (Sneakers, Dress Shoes, Boots, Heels, Sandals, Dive Boots)
// ===========================================================================
export function buildShoesPart(gender: Gender, style: ShoesId): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const uv = CLOTHING_UV_RECTS.shoes;

  for (const side of [1, -1] as const) {
    const tag: MeshPartTag = side > 0 ? 'legL' : 'legR';
    const { ax, ankleY, footLen, zHeel, footW, toeYaw } = getFootMetrics(gender, side);
    const legStations = getLegSplineStations(gender, side);

    if (style === 'sandals') {
      // Clean flat leather sole plate at y=0.000..0.011 + twin toe & midfoot straps
      const rows = 9;
      const cols = 18;
      const sBase = part.positions.length / 3;
      for (let r = 0; r < rows; r++) {
        const ft = r / (rows - 1);
        for (let c = 0; c <= cols; c++) {
          const theta = ((c / cols) * 2 - 1) * Math.PI;
          const fp = evaluateFootSurfacePoint(gender, side, ft, theta, 0.003);
          const yS = fp.cosT >= 0 ? 0.011 : 0.0;
          part.positions.push(fp.x, yS, fp.z);
          part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, c / cols), THREE.MathUtils.lerp(uv.vMin, uv.vMax, ft));
          part.partTags.push(tag);
          pushMorphs(part, [-fp.lx * 0.05, 0, 0], [fp.lx * 0.07, 0, 0]);
        }
      }
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols; c++) {
          const i00 = sBase + r * (cols + 1) + c;
          const i01 = sBase + r * (cols + 1) + c + 1;
          const i10 = sBase + (r + 1) * (cols + 1) + c;
          const i11 = sBase + (r + 1) * (cols + 1) + c + 1;
          part.indices.push(i00, i10, i01, i01, i10, i11);
        }
      }
      // Arch strap across forefoot (ft=0.58)
      const strapPts: SplineStation[] = [];
      for (let k = 0; k <= 6; k++) {
        const th = THREE.MathUtils.lerp(-Math.PI * 0.48, Math.PI * 0.48, k / 6);
        const fp = evaluateFootSurfacePoint(gender, side, 0.56, th, 0.0035);
        strapPts.push({ pos: new THREE.Vector3(fp.x, Math.max(0.011, fp.y), fp.z), rx: 0.009, ry: 0.0035, slimScale: 0, robustScale: 0 });
      }
      appendSplineLoft(part, strapPts, 8, new THREE.Vector3(0, 0, 1), tag, uv, true, true);
      continue;
    }

    // Closed-toe shoe upper wrapping exact foot contour cleanly (uniform shoe UV, zero cross-tile bleed!)
    const footCols = 20;
    const footLenSteps = 10;
    const fBase = part.positions.length / 3;
    const upperOffset = style === 'boots' ? 0.0058 : 0.0046;
    const isSneaker = style === 'sneakers';

    for (let r = 0; r < footLenSteps; r++) {
      const ft = r / (footLenSteps - 1);
      for (let c = 0; c <= footCols; c++) {
        const theta = ((c / footCols) * 2 - 1) * Math.PI;
        const fp = evaluateFootSurfacePoint(gender, side, ft, theta, upperOffset);
        part.positions.push(fp.x, Math.max(0.002, fp.y), fp.z);
        part.uvs.push(
          THREE.MathUtils.lerp(uv.uMin, uv.uMax, c / footCols),
          THREE.MathUtils.lerp(uv.vMin, uv.vMax, ft),
        );
        part.partTags.push(tag);
        pushMorphs(part, [-fp.lx * 0.05, 0, 0], [fp.lx * 0.07, 0, 0]);
      }
    }

    for (let r = 0; r < footLenSteps - 1; r++) {
      for (let c = 0; c < footCols; c++) {
        const i00 = fBase + r * (footCols + 1) + c;
        const i01 = fBase + r * (footCols + 1) + c + 1;
        const i10 = fBase + (r + 1) * (footCols + 1) + c;
        const i11 = fBase + (r + 1) * (footCols + 1) + c + 1;
        part.indices.push(i00, i10, i01, i01, i10, i11);
      }
    }

    // Separate grounded rubber sole / welt strip (crisp white on sneakers, dark rubber on boots/dress shoes)
    const soleUv = isSneaker ? TRIM_UV.crispWhite : TRIM_UV.darkRubber;
    const soleCols = 20;
    const soleBase = part.positions.length / 3;
    for (let ring = 0; ring < 2; ring++) {
      const ySole = ring === 0 ? 0.000 : 0.011;
      for (let c = 0; c <= soleCols; c++) {
        const ftSide = -(c / soleCols) * Math.PI * 2;
        const ft = 0.5 - 0.5 * Math.cos(ftSide);
        const theta = Math.sin(ftSide) * (Math.PI * 0.5);
        const fp = evaluateFootSurfacePoint(gender, side, ft, theta, upperOffset + 0.0014);
        part.positions.push(fp.x, ySole, fp.z);
        part.uvs.push(
          THREE.MathUtils.lerp(soleUv.uMin, soleUv.uMax, c / soleCols),
          THREE.MathUtils.lerp(soleUv.vMin, soleUv.vMax, ring),
        );
        part.partTags.push(tag);
        pushMorphs(part, [-fp.lx * 0.05, 0, 0], [fp.lx * 0.07, 0, 0]);
      }
    }
    triangulateGrid(part.indices, soleBase, 2, soleCols, true);

    // Heel & toe caps
    const heelC = new THREE.Vector3(ax, 0.025, zHeel - upperOffset * 0.6);
    const toeC = new THREE.Vector3(ax + (zHeel + footLen) * Math.sin(toeYaw), 0.012, zHeel + footLen + upperOffset * 0.6);
    const addShoeCap = (ringStart: number, cPos: THREE.Vector3, flip: boolean) => {
      const ci = part.positions.length / 3;
      part.positions.push(cPos.x, cPos.y, cPos.z);
      part.uvs.push((uv.uMin + uv.uMax) * 0.5, (uv.vMin + uv.vMax) * 0.5);
      part.partTags.push(tag);
      pushMorphs(part);
      for (let c = 0; c < footCols; c++) {
        if (flip) part.indices.push(ci, ringStart + c + 1, ringStart + c);
        else part.indices.push(ci, ringStart + c, ringStart + c + 1);
      }
    };
    addShoeCap(fBase, heelC, false);
    addShoeCap(fBase + (footLenSteps - 1) * (footCols + 1), toeC, true);

    // Ankle cuff / Boot shaft
    if (style === 'boots' || style === 'dive_boots') {
      const sCalf = legStations[6];
      const sAnk = legStations[7];
      const sBase = legStations[8];
      const bootStations: SplineStation[] =
        style === 'boots'
          ? [
              { pos: sBase.pos.clone(), rx: sBase.rx + 0.005, ry: sBase.ry + 0.005, slimScale: sBase.slimScale, robustScale: sBase.robustScale },
              { pos: sAnk.pos.clone(), rx: sAnk.rx + 0.006, ry: sAnk.ry + 0.006, slimScale: sAnk.slimScale, robustScale: sAnk.robustScale },
              { pos: new THREE.Vector3().lerpVectors(sAnk.pos, sCalf.pos, 0.65), rx: THREE.MathUtils.lerp(sAnk.rx, sCalf.rx, 0.65) + 0.006, ry: THREE.MathUtils.lerp(sAnk.ry, sCalf.ry, 0.65) + 0.006, slimScale: sAnk.slimScale, robustScale: sAnk.robustScale },
            ]
          : [
              { pos: sBase.pos.clone(), rx: sBase.rx + 0.0032, ry: sBase.ry + 0.0032, slimScale: sBase.slimScale, robustScale: sBase.robustScale },
              { pos: sAnk.pos.clone(), rx: sAnk.rx + 0.0034, ry: sAnk.ry + 0.0034, slimScale: sAnk.slimScale, robustScale: sAnk.robustScale },
            ];
      appendSplineLoft(part, bootStations, 18, new THREE.Vector3(0, 0, 1), tag, uv, true, true);
    } else if (style === 'heels') {
      // Grounded block heel under calcaneus + clean collar trim around ankle
      const hPos = new THREE.Vector3(ax + zHeel * 0.4 * Math.sin(toeYaw), 0.016, zHeel * 0.45);
      appendBoxPrism(
        part,
        hPos,
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, 1),
        footW * 0.48,
        0.016,
        0.020,
        TRIM_UV.darkRubber,
        tag,
      );
    } else {
      // Low ankle cuff collar around ankleY
      const c0 = new THREE.Vector3(ax, ankleY - 0.036, -0.004);
      const c1 = new THREE.Vector3(ax, ankleY - 0.008, -0.006);
      appendSplineLoft(
        part,
        [
          { pos: c0, rx: footW * 0.86, ry: footW * 0.84, slimScale: -0.04, robustScale: 0.07 },
          { pos: c1, rx: footW * 0.82, ry: footW * 0.80, slimScale: -0.04, robustScale: 0.07 },
        ],
        16,
        new THREE.Vector3(0, 0, 1),
        tag,
        uv,
        true,
        true,
      );
    }
  }

  return part;
}

// ===========================================================================
// 7. GLOVES (Tactical, Work, Firefighter Gauntlets, Dress)
// ===========================================================================
export function buildGlovesPart(gender: Gender, style: GlovesId): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const uv = CLOTHING_UV_RECTS.gloves;
  const gOff = style === 'firefighter_gloves' || style === 'work_gloves' ? 0.0040 : 0.0028;

  for (const side of [1, -1] as const) {
    const tag: MeshPartTag = side > 0 ? 'armL' : 'armR';
    const {
      scaleM,
      el,
      wr,
      T,
      palmFaceTarget,
      N_palm,
      B_right,
      B_radial,
      fingerSpecs,
    } = getArmBasisAndStations(gender, side);

    // Wrist gauntlet cuff (taller protective cuff for firefighter & work gloves)
    const cuffStart = new THREE.Vector3().lerpVectors(wr, el, style === 'firefighter_gloves' ? 0.34 : 0.16);
    appendSplineLoft(
      part,
      [
        { pos: cuffStart, rx: 0.026 * scaleM + gOff, ry: 0.034 * scaleM + gOff, slimScale: -0.05, robustScale: 0.08 },
        { pos: wr.clone().addScaledVector(T, 0.005), rx: 0.021 * scaleM + gOff, ry: 0.029 * scaleM + gOff, slimScale: -0.05, robustScale: 0.08 },
      ],
      16,
      palmFaceTarget,
      tag,
      uv,
      true,
      true,
    );

    // Palm shell matching exact squircle palm offset outward by gOff
    const palmRows = 10;
    const palmCols = 18;
    const palmBaseIdx = part.positions.length / 3;
    const radialSign = B_right.z >= 0 ? 1 : -1;
    for (let r = 0; r < palmRows; r++) {
      const pt = r / (palmRows - 1);
      const along = (-0.006 + pt * 0.096) * scaleM;
      const halfW =
        (pt < 0.78
          ? THREE.MathUtils.lerp(0.028, 0.041, smoothstep(0.0, 0.78, pt))
          : THREE.MathUtils.lerp(0.041, 0.038, smoothstep(0.78, 1.0, pt))) *
          scaleM +
        gOff;
      const halfThick =
        (pt < 0.35
          ? THREE.MathUtils.lerp(0.019, 0.0165, pt / 0.35)
          : THREE.MathUtils.lerp(0.0165, 0.0120, smoothstep(0.35, 1.0, pt))) *
          scaleM +
        gOff;

      for (let c = 0; c <= palmCols; c++) {
        const frac = c / palmCols;
        const theta = frac * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const wNorm = sinT * radialSign;
        const sq = Math.pow(Math.abs(cosT), 1.35) + Math.pow(Math.abs(sinT), 1.35);
        const squircle = sq > 1e-4 ? 1 / Math.pow(sq, 0.25) : 1.0;

        let nOff = cosT * halfThick * squircle;
        const bOff = sinT * halfW * squircle;
        if (cosT > 0.1) {
          // Sin bulto en el lado del pulgar: el guante sigue la piel alisada.
          const thenar = 0;
          nOff += thenar * cosT;
        }
        const archExtend =
          pt > 0.45
            ? smoothstep(0.45, 1.0, pt) * (0.005 * wNorm - 0.006 * Math.max(0, -wNorm)) * scaleM
            : 0;
        const p = wr
          .clone()
          .addScaledVector(T, along + archExtend)
          .addScaledVector(N_palm, nOff)
          .addScaledVector(B_right, bOff);

        part.positions.push(p.x, p.y, p.z);
        part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, frac), THREE.MathUtils.lerp(uv.vMin, uv.vMax, pt));
        part.partTags.push(tag);
        pushMorphs(part);
      }
    }
    triangulateGrid(part.indices, palmBaseIdx, palmRows, palmCols, true);

    // 4 gloved fingers + thumb
    const armBasis = getArmBasisAndStations(gender, side);
    for (let fi = 0; fi < fingerSpecs.length; fi++) {
      const f = fingerSpecs[fi];
      const fDir = T.clone().addScaledVector(B_radial, f.splay).normalize();
      const mcp = wr
        .clone()
        .addScaledVector(T, 0.082 * scaleM + f.tOff)
        .addScaledVector(B_radial, f.bOff)
        .addScaledVector(N_palm, -0.001 * scaleM);
      const pip = mcp.clone().addScaledVector(fDir, f.len * 0.45).addScaledVector(N_palm, f.len * f.curl * 0.24);
      const dip = pip.clone().addScaledVector(fDir, f.len * 0.32).addScaledVector(N_palm, f.len * f.curl * 0.44);
      const tip = dip.clone().addScaledVector(fDir, f.len * 0.24).addScaledVector(N_palm, f.len * f.curl * 0.44);

      const gMorph = side === -1
        ? (() => {
            const full = computeFingerGripMorph(armBasis, fi);
            return { hand_grip_r: [full[0], full[2], full[4], full[6]] };
          })()
        : undefined;

      const fingerTag = (side > 0 ? `fingerL_${fi}` : `fingerR_${fi}`) as MeshPartTag;

      appendSplineLoft(
        part,
        [
          { pos: mcp, rx: f.r * 1.04 + gOff, ry: f.r * 1.02 + gOff, slimScale: 0, robustScale: 0 },
          { pos: pip, rx: f.r * 0.98 + gOff, ry: f.r * 0.96 + gOff, slimScale: 0, robustScale: 0 },
          { pos: dip, rx: f.r * 0.88 + gOff, ry: f.r * 0.87 + gOff, slimScale: 0, robustScale: 0 },
          { pos: tip, rx: f.r * 0.56 + gOff, ry: f.r * 0.60 + gOff, slimScale: 0, robustScale: 0 },
        ],
        10,
        palmFaceTarget,
        fingerTag,
        uv,
        true,
        true,
        gMorph,
      );
    }

    const thumbRoot = wr
      .clone()
      .addScaledVector(T, 0.018 * scaleM)
      .addScaledVector(B_radial, 0.023 * scaleM)
      .addScaledVector(N_palm, 0.006 * scaleM);
    const thumbDir1 = T.clone().multiplyScalar(0.74).addScaledVector(B_radial, 0.58).addScaledVector(N_palm, 0.33).normalize();
    const thumbDir2 = T.clone().multiplyScalar(0.88).addScaledVector(B_radial, 0.28).addScaledVector(N_palm, 0.38).normalize();
    // Membrana del guante entre pulgar y palma (mismo grosor que el guante).
    const gWebA = wr.clone().addScaledVector(T, 0.058 * scaleM).addScaledVector(B_radial, 0.026 * scaleM).addScaledVector(N_palm, 0.001 * scaleM);
    const gWebB = new THREE.Vector3().lerpVectors(gWebA, thumbRoot, 0.5).addScaledVector(N_palm, 0.0015 * scaleM);
    appendSplineLoft(
      part,
      [
        { pos: gWebA, rx: 0.0105 * scaleM + gOff, ry: 0.0095 * scaleM + gOff, slimScale: 0, robustScale: 0 },
        { pos: gWebB, rx: 0.0125 * scaleM + gOff, ry: 0.0115 * scaleM + gOff, slimScale: 0, robustScale: 0 },
        { pos: thumbRoot, rx: 0.0130 * scaleM + gOff, ry: 0.0125 * scaleM + gOff, slimScale: 0, robustScale: 0 },
      ],
      8,
      palmFaceTarget,
      tag,
      uv,
      true,
      true,
    );

    const thumbMcp = thumbRoot.clone().addScaledVector(thumbDir1, 0.031 * scaleM);
    const thumbIp = thumbMcp.clone().addScaledVector(thumbDir1, 0.024 * scaleM).addScaledVector(thumbDir2, 0.007 * scaleM);
    const thumbTip = thumbIp.clone().addScaledVector(thumbDir2, 0.027 * scaleM);

    const tGrip = side === -1
      ? (() => {
          const full = computeThumbGripMorph(armBasis);
          return { hand_grip_r: [full[0], full[1], full[2], full[4]] };
        })()
      : undefined;

    const thumbTag = (side > 0 ? 'fingerL_4' : 'fingerR_4') as MeshPartTag;

    appendSplineLoft(
      part,
      [
        { pos: thumbRoot, rx: 0.0138 * scaleM + gOff, ry: 0.0132 * scaleM + gOff, slimScale: 0, robustScale: 0 },
        { pos: thumbMcp, rx: 0.0112 * scaleM + gOff, ry: 0.0110 * scaleM + gOff, slimScale: 0, robustScale: 0 },
        { pos: thumbIp, rx: 0.0098 * scaleM + gOff, ry: 0.0098 * scaleM + gOff, slimScale: 0, robustScale: 0 },
        { pos: thumbTip, rx: 0.0065 * scaleM + gOff, ry: 0.0070 * scaleM + gOff, slimScale: 0, robustScale: 0 },
      ],
      10,
      palmFaceTarget,
      thumbTag,
      uv,
      true,
      true,
      tGrip,
    );
  }

  return part;
}

// ===========================================================================
// 8. HATS & HELMETS (Seated cleanly on skull above brow ridge)
// ===========================================================================
export function buildHatPart(gender: Gender, style: HatId): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const uv = CLOTHING_UV_RECTS.hat;
  const { headCenterY, headH, headW, headD } = getHeadMetrics(gender);

  const sampleSkull = (headT: number, angle: number, off: number) => {
    const pt = evaluateHeadBasePoint(gender, headT, angle);
    const dir = new THREE.Vector3(pt.x, Math.max(0.01, pt.y), pt.z).normalize();
    return new THREE.Vector3(pt.x + dir.x * off, headCenterY + pt.y + dir.y * off, pt.z + dir.z * off);
  };

  if (style === 'chef_hat') {
    const rows = 18;
    const cols = 36;
    const baseIdx = part.positions.length / 3;
    const rimPt = evaluateHeadBasePoint(gender, 0.65, 0);
    const rimY = headCenterY + rimPt.y;
    for (let r = 0; r < rows; r++) {
      const rt = r / (rows - 1);
      const y = rimY + rt * 0.175;
      const bandRatio = rt < 0.28 ? 1.0 : 1.0 + Math.sin(((rt - 0.28) / 0.72) * Math.PI * 0.85) * 0.36;
      for (let c = 0; c <= cols; c++) {
        const cf = c / cols;
        const angle = (cf * 2 - 1) * Math.PI;
        const flute = rt > 0.26 ? Math.sin(angle * 12) * 0.004 * Math.sin(((rt - 0.26) / 0.74) * Math.PI) : 0;
        const rx = (headW * 1.06 + 0.012) * bandRatio + flute;
        const rz = (headD * 1.04 + 0.012) * bandRatio + flute;
        const topDome = rt > 0.85 ? (1 - (rt - 0.85) / 0.15) * 0.28 + 0.72 : 1.0;
        part.positions.push(Math.sin(angle) * rx * topDome, y, Math.cos(angle) * rz * topDome - 0.004);
        part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, cf), THREE.MathUtils.lerp(uv.vMin, uv.vMax, rt));
        part.partTags.push('hair_head');
        pushMorphs(part);
      }
    }
    triangulateGrid(part.indices, baseIdx, rows, cols, true);
    const topCi = part.positions.length / 3;
    part.positions.push(0, rimY + 0.182, -0.004);
    part.uvs.push((uv.uMin + uv.uMax) * 0.5, uv.vMax);
    part.partTags.push('hair_head');
    pushMorphs(part);
    const topRing = baseIdx + (rows - 1) * (cols + 1);
    for (let c = 0; c < cols; c++) part.indices.push(topCi, topRing + c, topRing + c + 1);
    return part;
  }

  if (style === 'stewardess_cap') {
    const rows = 10;
    const cols = 30;
    const baseIdx = part.positions.length / 3;
    for (let r = 0; r < rows; r++) {
      const rt = r / (rows - 1);
      for (let c = 0; c <= cols; c++) {
        const cf = c / cols;
        const angle = (cf * 2 - 1) * Math.PI;
        const capR = (1 - smoothstep(0.65, 1.0, rt) * 0.85) * 0.072;
        const yLocal = headCenterY + headH * 0.79 + rt * 0.052;
        const x = Math.sin(angle) * capR + 0.014;
        const z = Math.cos(angle) * capR * 1.18 + 0.008;
        part.positions.push(x, yLocal - x * 0.16, z);
        part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, cf), THREE.MathUtils.lerp(uv.vMin, uv.vMax, rt));
        part.partTags.push('hair_head');
        pushMorphs(part);
      }
    }
    triangulateGrid(part.indices, baseIdx, rows, cols, true);
    return part;
  }

  const rows = 15;
  const cols = 38;
  const baseIdx = part.positions.length / 3;
  const isHelmet = style === 'hard_hat' || style === 'fire_helmet' || style === 'tactical_helmet';
  const isPeaked = style === 'police_cap' || style === 'pilot_cap';
  const isBeret = style === 'military_beret';
  const isSunHat = style === 'sun_hat';

  for (let r = 0; r < rows; r++) {
    const rt = r / (rows - 1);
    const v = THREE.MathUtils.lerp(uv.vMin, uv.vMax, rt);
    for (let c = 0; c <= cols; c++) {
      const cf = c / cols;
      const angle = (cf * 2 - 1) * Math.PI;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      const headT = THREE.MathUtils.lerp(
        style === 'tactical_helmet' ? 0.565 : isBeret ? 0.635 : 0.630,
        0.996,
        rt,
      );

      const outOff =
        style === 'tactical_helmet'
          ? 0.024
          : isHelmet
            ? 0.022
            : isPeaked
              ? 0.017
              : isSunHat
                ? 0.016
                : 0.015;
      const p = sampleSkull(headT, angle, outOff);

      if (isPeaked) {
        const crownFlare = smoothstep(0.22, 0.86, rt) * (cosA > 0 ? 0.036 : 0.024);
        p.x += sinA * crownFlare;
        p.z += cosA * crownFlare;
        p.y += smoothstep(0.18, 0.92, rt) * (cosA > 0 ? 0.034 : 0.016);
      } else if (isHelmet && style === 'hard_hat') {
        const topRib = gauss(sinA, 0, 0.14, 1) * smoothstep(0.15, 0.95, rt) * 0.013;
        p.y += topRib + 0.008 * rt;
      } else if (isHelmet && style === 'fire_helmet') {
        const topRib = gauss(sinA, 0, 0.15, 1) * smoothstep(0.1, 0.95, rt) * 0.017;
        p.y += topRib + 0.012 * rt;
      } else if (style === 'tactical_helmet') {
        // Ballistic ear-cut shell + rear neck nape flare
        if (cosA < -0.2) {
          p.z -= 0.008 * (-cosA) * (1 - rt * 0.6);
        }
        p.y += 0.006 * rt;
      } else if (isBeret) {
        const slant = smoothstep(0.15, 0.95, rt) * 0.026;
        p.x += slant * 0.9 + sinA * smoothstep(0.2, 0.8, rt) * 0.018;
        p.y -= slant * 0.35;
      }

      part.positions.push(p.x, p.y, p.z);
      part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, cf), v);
      part.partTags.push('hair_head');
      pushMorphs(part);
    }
  }
  triangulateGrid(part.indices, baseIdx, rows, cols, true);

  // Separate crisp dark hatband around peaked caps (avoids cross-tile UV streaks)
  if (isPeaked) {
    const bandBase = part.positions.length / 3;
    for (let r = 0; r < 3; r++) {
      const ht = THREE.MathUtils.lerp(0.628, 0.70, r / 2);
      for (let c = 0; c <= cols; c++) {
        const cf = c / cols;
        const angle = (cf * 2 - 1) * Math.PI;
        const p = sampleSkull(ht, angle, 0.0195);
        part.positions.push(p.x, p.y, p.z);
        part.uvs.push(
          THREE.MathUtils.lerp(TRIM_UV.darkRubber.uMin, TRIM_UV.darkRubber.uMax, cf),
          THREE.MathUtils.lerp(TRIM_UV.darkRubber.vMin, TRIM_UV.darkRubber.vMax, r / 2),
        );
        part.partTags.push('hair_head');
        pushMorphs(part);
      }
    }
    triangulateGrid(part.indices, bandBase, 3, cols, true);
  }

  // Double-sided thick curved visor helper (reads crisply from Front, Side, and Low camera angles)
  const appendThickVisor = (visorLen: number, dropAmt: number, visorUv: AtlasUVRect, spanRad = 1.12) => {
    const vCols = 18;
    const vBase = part.positions.length / 3;
    const thick = 0.0045;
    // 4-row loop around thickness: [0]=root bottom, [1]=tip bottom, [2]=tip top, [3]=root top
    const profile: Array<{ vt: number; yOff: number }> = [
      { vt: 0, yOff: -thick },
      { vt: 1, yOff: -thick * 0.5 },
      { vt: 1, yOff: thick * 0.5 },
      { vt: 0, yOff: 0 },
    ];
    for (let r = 0; r < profile.length; r++) {
      const { vt, yOff } = profile[r];
      for (let c = 0; c <= vCols; c++) {
        const cf = c / vCols;
        const a = THREE.MathUtils.lerp(-spanRad, spanRad, cf);
        const root = sampleSkull(0.635, a, 0.016);
        const reach = Math.cos(a * 0.85) * visorLen * vt;
        const drop = vt * (dropAmt + 0.008 * (1 - Math.cos(a * 1.05)));
        part.positions.push(root.x + Math.sin(a) * reach * 0.26, root.y - drop + yOff, root.z + reach);
        part.uvs.push(THREE.MathUtils.lerp(visorUv.uMin, visorUv.uMax, cf), THREE.MathUtils.lerp(visorUv.vMin, visorUv.vMax, vt));
        part.partTags.push('hair_head');
        pushMorphs(part);
      }
    }
    triangulateGrid(part.indices, vBase, profile.length, vCols + 1, false);
  };

  if (style === 'police_cap' || style === 'pilot_cap' || style === 'baseball_cap') {
    appendThickVisor(
      style === 'baseball_cap' ? 0.074 : 0.064,
      style === 'baseball_cap' ? 0.020 : 0.022,
      isPeaked ? TRIM_UV.darkRubber : uv,
    );
  }

  if (isPeaked) {
    const badgePos = sampleSkull(0.76, 0, 0.026);
    appendDiscButton(
      part,
      badgePos.add(new THREE.Vector3(0, 0.015, 0.022)),
      new THREE.Vector3(0, 0.15, 1),
      0.015,
      0.0045,
      style === 'pilot_cap' ? TRIM_UV.gold : TRIM_UV.silver,
      'hair_head',
    );
  } else if (style === 'fire_helmet') {
    const bRows = 5;
    const bCols = 28;
    const bBase = part.positions.length / 3;
    for (let r = 0; r < bRows; r++) {
      const bt = r / (bRows - 1);
      for (let c = 0; c <= bCols; c++) {
        const cf = c / bCols;
        const angle = (cf * 2 - 1) * Math.PI;
        const root = sampleSkull(0.63, angle, 0.021);
        const backExtra = Math.cos(angle) < 0 ? (-Math.cos(angle)) * 0.048 : 0.030;
        const reach = bt * backExtra;
        part.positions.push(
          root.x + Math.sin(angle) * reach,
          root.y - bt * (Math.cos(angle) < 0 ? 0.028 : 0.014),
          root.z + Math.cos(angle) * reach,
        );
        part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, cf), THREE.MathUtils.lerp(uv.vMin, uv.vMax, bt));
        part.partTags.push('hair_head');
        pushMorphs(part);
      }
    }
    triangulateGrid(part.indices, bBase, bRows, bCols, true);

    const shieldP = sampleSkull(0.76, 0, 0.026);
    appendBoxPrism(
      part,
      shieldP,
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
      0.019,
      0.022,
      0.0045,
      TRIM_UV.gold,
      'hair_head',
    );
  } else if (style === 'hard_hat') {
    appendThickVisor(0.046, 0.012, uv, 1.15);
  } else if (style === 'sun_hat') {
    const bRows = 6;
    const bCols = 38;
    const bBase = part.positions.length / 3;
    for (let r = 0; r < bRows; r++) {
      const bt = r / (bRows - 1);
      for (let c = 0; c <= bCols; c++) {
        const cf = c / bCols;
        const angle = (cf * 2 - 1) * Math.PI;
        const root = sampleSkull(0.635, angle, 0.015);
        const reach = bt * 0.098;
        const wave = Math.sin(angle * 2) * 0.007 * bt;
        part.positions.push(
          root.x + Math.sin(angle) * reach,
          root.y - bt * 0.022 + wave,
          root.z + Math.cos(angle) * reach,
        );
        part.uvs.push(THREE.MathUtils.lerp(uv.uMin, uv.uMax, cf), THREE.MathUtils.lerp(uv.vMin, uv.vMax, bt));
        part.partTags.push('hair_head');
        pushMorphs(part);
      }
    }
    triangulateGrid(part.indices, bBase, bRows, bCols, true);

    const bandBase = part.positions.length / 3;
    for (let r = 0; r < 3; r++) {
      const ht = THREE.MathUtils.lerp(0.64, 0.71, r / 2);
      for (let c = 0; c <= bCols; c++) {
        const cf = c / bCols;
        const angle = (cf * 2 - 1) * Math.PI;
        const p = sampleSkull(ht, angle, 0.018);
        part.positions.push(p.x, p.y, p.z);
        part.uvs.push(TRIM_UV.darkRubber.uMin, TRIM_UV.darkRubber.vMin);
        part.partTags.push('hair_head');
        pushMorphs(part);
      }
    }
    triangulateGrid(part.indices, bandBase, 3, bCols, true);
  } else if (style === 'tactical_helmet') {
    // Front NVG mount shroud + side ARC accessory rails + chin strap
    const shroudP = sampleSkull(0.71, 0, 0.028);
    appendBoxPrism(
      part,
      shroudP,
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
      0.016,
      0.019,
      0.006,
      TRIM_UV.darkRubber,
      'hair_head',
    );
    for (const s of [-1, 1] as const) {
      const railP = sampleSkull(0.65, s * 1.48, 0.026);
      appendBoxPrism(
        part,
        railP,
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(s, 0, 0),
        0.042,
        0.009,
        0.0045,
        TRIM_UV.darkRubber,
        'hair_head',
      );
    }
  }

  return part;
}

// ===========================================================================
// 9. ACCESSORIES (Tie, Bowtie, Utility Belt, Stethoscope, Sunglasses/Glasses, Scarf, Watch)
// ===========================================================================
export function buildAccessoryPart(
  gender: Gender,
  style: AccessoryId,
  loadout: ClothingLoadout,
): SculptedPart | null {
  if (style === 'none') return null;
  const part = createPartBuffer();
  const isF = gender === 'female';
  const uv = CLOTHING_UV_RECTS.accessories;
  const j = getJointPositions(gender);
  const chestOff = loadout.jacket.styleId !== 'none' ? 0.014 : 0.0108;

  if (style === 'tie') {
    const knot = evaluateTorsoSurfacePoint(gender, 0.79, 0, 0.0148, { bridgeChestHollows: true });
    appendBoxPrism(
      part,
      new THREE.Vector3(knot.x, knot.y, knot.z + 0.0055),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
      0.014,
      0.013,
      0.0075,
      uv,
      'torso',
      knot.slimDelta,
      knot.robustDelta,
    );
    const bladeStations = [0.76, 0.65, 0.54, 0.42, 0.34, 0.30].map((t, idx) => {
      const p = evaluateTorsoSurfacePoint(gender, t, 0, 0.0156, { bridgeChestHollows: true });
      const widths = [0.011, 0.018, 0.023, 0.027, 0.028, 0.004];
      return {
        pos: new THREE.Vector3(p.x, p.y, p.z + 0.0055),
        rx: widths[idx],
        ry: 0.0042,
        slimScale: 0,
        robustScale: 0,
      };
    });
    appendSplineLoft(part, bladeStations, 10, new THREE.Vector3(0, 0, 1), 'torso', uv, true, true);
    return part;
  }

  if (style === 'bowtie') {
    const knot = evaluateTorsoSurfacePoint(gender, 0.79, 0, 0.0140, { bridgeChestHollows: true });
    for (const s of [-1, 1] as const) {
      appendBoxPrism(
        part,
        new THREE.Vector3(knot.x + s * 0.019, knot.y, knot.z + 0.004),
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, 1),
        0.014,
        0.011,
        0.005,
        uv,
        'torso',
        knot.slimDelta,
        knot.robustDelta,
      );
    }
    return part;
  }

  if (style === 'utility_belt') {
    appendTorsoShell(part, gender, {
      tMin: 0.218,
      tMax: 0.258,
      rows: 5,
      cols: 40,
      uvRect: uv,
      offsetFn: () => 0.0145,
      bridgeChestHollows: true,
      capThickness: 0.002,
    });
    const buckleP = evaluateTorsoSurfacePoint(gender, 0.238, 0, 0.0175, { bridgeChestHollows: true });
    appendBoxPrism(
      part,
      new THREE.Vector3(buckleP.x, buckleP.y, buckleP.z),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
      0.020,
      0.016,
      0.005,
      TRIM_UV.silver,
      'torso',
      buckleP.slimDelta,
      buckleP.robustDelta,
    );
    for (const s of [-1, 1] as const) {
      const pp = evaluateTorsoSurfacePoint(gender, 0.232, s * 1.45, 0.019, { bridgeChestHollows: true });
      appendBoxPrism(
        part,
        new THREE.Vector3(pp.x, pp.y, pp.z),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(s, 0, 0),
        0.020,
        0.024,
        0.010,
        uv,
        'torso',
        pp.slimDelta,
        pp.robustDelta,
      );
    }
    return part;
  }

  if (style === 'stethoscope') {
    // Drapes vertically up right chest, tightly around collar/neck back, and down left chest (never clips shoulders!)
    const neckTubePts: SplineStation[] = [];
    const totalPts = 29;
    for (let i = 0; i < totalPts; i++) {
      const u = i / (totalPts - 1);
      let t: number;
      let normA: number;
      let extraOff = chestOff + 0.0085;
      if (u < 0.24) {
        const s = u / 0.24;
        t = THREE.MathUtils.lerp(0.57, 0.805, s);
        normA = THREE.MathUtils.lerp(0.24, 0.32, s);
        extraOff = chestOff + 0.010;
      } else if (u <= 0.76) {
        const s = (u - 0.24) / 0.52;
        const ang = THREE.MathUtils.lerp(0.32, Math.PI * 2 - 0.32, s);
        normA = ang > Math.PI ? ang - Math.PI * 2 : ang;
        t = THREE.MathUtils.lerp(0.805, 0.848, Math.sin(s * Math.PI));
        extraOff = 0.014;
      } else {
        const s = (u - 0.76) / 0.24;
        t = THREE.MathUtils.lerp(0.805, 0.57, s);
        normA = THREE.MathUtils.lerp(-0.32, -0.24, s);
        extraOff = chestOff + 0.010;
      }
      const p = evaluateTorsoSurfacePoint(gender, t, normA, extraOff, { bridgeChestHollows: true });
      neckTubePts.push({
        pos: new THREE.Vector3(p.x, p.y, p.z),
        rx: 0.0046,
        ry: 0.0046,
        slimScale: 0,
        robustScale: 0,
      });
    }
    appendSplineLoft(part, neckTubePts, 8, new THREE.Vector3(0, 1, 0), 'torso', uv, true, true);

    const chestP = evaluateTorsoSurfacePoint(gender, 0.56, 0.24, chestOff + 0.0115, { bridgeChestHollows: true });
    appendDiscButton(
      part,
      new THREE.Vector3(chestP.x, chestP.y, chestP.z),
      new THREE.Vector3(chestP.sinA * 0.4, 0, chestP.cosA).normalize(),
      0.015,
      0.005,
      TRIM_UV.silver,
      'torso',
      chestP.slimDelta,
      chestP.robustDelta,
    );
    return part;
  }

  if (style === 'neck_scarf') {
    appendTorsoShell(part, gender, {
      tMin: 0.805,
      tMax: 0.845,
      rows: 4,
      cols: 32,
      uvRect: uv,
      offsetFn: () => 0.0065,
      bridgeChestHollows: true,
    });
    const tailP = evaluateTorsoSurfacePoint(gender, 0.79, 0.12, 0.010, { bridgeChestHollows: true });
    appendBoxPrism(
      part,
      new THREE.Vector3(tailP.x, tailP.y - 0.018, tailP.z + 0.006),
      new THREE.Vector3(0.9, 0.2, 0).normalize(),
      new THREE.Vector3(-0.2, 0.9, 0).normalize(),
      new THREE.Vector3(0, 0, 1),
      0.012,
      0.032,
      0.005,
      uv,
      'torso',
      tailP.slimDelta,
      tailP.robustDelta,
    );
    return part;
  }

  if (style === 'watch') {
    const { wr, T, N_palm, scaleM } = getArmBasisAndStations(gender, 1);
    const w0 = wr.clone().addScaledVector(T, -0.016 * scaleM);
    const w1 = wr.clone().addScaledVector(T, 0.002 * scaleM);
    appendSplineLoft(
      part,
      [
        { pos: w0, rx: 0.022 * scaleM, ry: 0.030 * scaleM, slimScale: -0.04, robustScale: 0.07 },
        { pos: w1, rx: 0.022 * scaleM, ry: 0.030 * scaleM, slimScale: -0.04, robustScale: 0.07 },
      ],
      16,
      N_palm,
      'armL',
      uv,
      true,
      true,
    );
    const dialPos = wr.clone().addScaledVector(T, -0.007 * scaleM).addScaledVector(N_palm, -0.024 * scaleM);
    appendDiscButton(part, dialPos, N_palm.clone().negate(), 0.013 * scaleM, 0.005, TRIM_UV.silver, 'armL');
    return part;
  }

  if (style === 'gas_mask') {
    const faceZ = isF ? 0.122 : 0.129;
    const eyeY = j.eyeY;
    const eyeX = j.eyeX + 0.002;
    const noseY = eyeY - 0.030;
    const mouthY = eyeY - 0.058;

    // Central respirator snout/housing covering nose & mouth
    appendBoxPrism(
      part,
      new THREE.Vector3(0, (noseY + mouthY) * 0.5, faceZ - 0.002),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
      0.036,
      0.034,
      0.024,
      TRIM_UV.darkRubber,
      'hair_head',
    );
    // Front exhalation valve disc
    appendDiscButton(
      part,
      new THREE.Vector3(0, mouthY + 0.002, faceZ + 0.024),
      new THREE.Vector3(0, 0, 1),
      0.014,
      0.006,
      uv,
      'hair_head',
    );
    // Dual cheek filter canisters & goggle eye-pieces
    for (const s of [-1, 1] as const) {
      appendDiscButton(
        part,
        new THREE.Vector3(s * 0.044, mouthY - 0.006, faceZ + 0.008),
        new THREE.Vector3(s * 0.72, -0.15, 0.68).normalize(),
        0.020,
        0.022,
        TRIM_UV.darkRubber,
        'hair_head',
      );
      appendDiscButton(
        part,
        new THREE.Vector3(s * eyeX, eyeY, faceZ - 0.001),
        new THREE.Vector3(s * 0.12, 0, 1).normalize(),
        0.021,
        0.008,
        TRIM_UV.darkRubber,
        'hair_head',
      );
      appendDiscButton(
        part,
        new THREE.Vector3(s * eyeX, eyeY, faceZ + 0.006),
        new THREE.Vector3(s * 0.12, 0, 1).normalize(),
        0.016,
        0.004,
        TRIM_UV.sunglassLens,
        'hair_head',
      );
    }
    // Head harness band wrapping skull
    for (const s of [-1, 1] as const) {
      appendSplineLoft(
        part,
        [
          new THREE.Vector3(s * 0.05, eyeY, faceZ - 0.005),
          new THREE.Vector3(s * 0.088, eyeY + 0.005, 0.04),
          new THREE.Vector3(s * 0.072, eyeY - 0.005, -0.065),
          new THREE.Vector3(0, eyeY - 0.01, -0.095),
        ].map((pos) => ({ pos, rx: 0.0045, ry: 0.008, slimScale: 0, robustScale: 0 })),
        8,
        new THREE.Vector3(0, 1, 0),
        'hair_head',
        TRIM_UV.darkRubber,
        true,
        true,
      );
    }
    return part;
  }

  // GLASSES / SUNGLASSES (Zero-clip contoured closed rims, arched bridge, curved temples + morph sync)
  const isSun = style === 'sunglasses';
  const eyeY = j.eyeY - 0.0005;
  const eyeX = j.eyeX + 0.0015;
  const frameW = isF ? 0.0205 : 0.0225;
  const frameH = isF ? 0.0124 : 0.0132;
  const frontCenterZ = isF ? 0.1190 : 0.1265;
  const wrapZ = (absX: number) =>
    frontCenterZ - Math.pow(absX / (isF ? 0.062 : 0.068), 2) * 0.0085;

  const pushEyewearMorphs = (px: number, pz: number, sideSign: number, isBridge = false) => {
    const craniumAtten = 0.98;
    for (const name of MORPH_TARGET_NAMES) {
      if (name === 'body_slim') {
        part.morphDeltas[name].push(-px * 0.055 * craniumAtten, 0, -pz * 0.032 * craniumAtten);
      } else if (name === 'body_robust') {
        part.morphDeltas[name].push(px * 0.082 * craniumAtten, 0, pz * 0.068 * craniumAtten);
      } else if (name === 'face_eyes') {
        const frontMask = smoothstep(0.04, 0.095, pz);
        part.morphDeltas[name].push(sideSign * 0.0014 * frontMask, 0, 0.0024 * frontMask);
      } else if (name === 'face_nose') {
        const noseMask = isBridge ? 1.0 : smoothstep(0.036, 0.015, Math.abs(px)) * smoothstep(0.08, 0.105, pz);
        part.morphDeltas[name].push(0, 0, 0.0048 * noseMask);
      } else if (name === 'face_cheekbones') {
        const outerMask = smoothstep(0.035, 0.085, Math.abs(px)) * smoothstep(0.0, 0.09, pz);
        part.morphDeltas[name].push(sideSign * 0.0032 * outerMask, 0.001 * outerMask, 0.0028 * outerMask);
      } else {
        part.morphDeltas[name].push(0, 0, 0);
      }
    }
  };

  const appendEyewearTube = (
    points: THREE.Vector3[],
    rx: number,
    ry: number,
    closedLoop: boolean,
    uvRect: AtlasUVRect,
    sideSign: number,
    isBridge = false,
  ) => {
    const n = points.length;
    const rows = closedLoop ? n + 1 : n;
    const tCols = 8;
    const baseIdx = part.positions.length / 3;
    const zRef = new THREE.Vector3(0, 0, 1);
    const yRef = new THREE.Vector3(0, 1, 0);

    for (let r = 0; r < rows; r++) {
      const idx = closedLoop ? r % n : r;
      const pCur = points[idx];
      const pPrev = closedLoop
        ? points[(idx - 1 + n) % n]
        : points[Math.max(0, idx - 1)];
      const pNext = closedLoop
        ? points[(idx + 1) % n]
        : points[Math.min(n - 1, idx + 1)];

      const T = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
      const ref = Math.abs(T.dot(zRef)) < 0.85 ? zRef : yRef;
      const N = new THREE.Vector3().crossVectors(T, ref).normalize();
      const B = new THREE.Vector3().crossVectors(T, N).normalize();

      const v = THREE.MathUtils.lerp(uvRect.vMin, uvRect.vMax, r / Math.max(1, rows - 1));
      for (let c = 0; c <= tCols; c++) {
        const frac = c / tCols;
        const phi = frac * Math.PI * 2;
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);
        const vx = pCur.x + N.x * (cosP * rx) + B.x * (sinP * ry);
        const vy = pCur.y + N.y * (cosP * rx) + B.y * (sinP * ry);
        const vz = pCur.z + N.z * (cosP * rx) + B.z * (sinP * ry);

        part.positions.push(vx, vy, vz);
        part.uvs.push(THREE.MathUtils.lerp(uvRect.uMin, uvRect.uMax, frac), v);
        part.partTags.push('hair_head');
        pushEyewearMorphs(vx, vz, sideSign, isBridge);
      }
    }
    triangulateGrid(part.indices, baseIdx, rows, tCols, true);

    if (!closedLoop && points.length >= 2) {
      const capAt = (ringBase: number, centerPos: THREE.Vector3, flip: boolean, vCap: number) => {
        const cIdx = part.positions.length / 3;
        part.positions.push(centerPos.x, centerPos.y, centerPos.z);
        part.uvs.push((uvRect.uMin + uvRect.uMax) * 0.5, vCap);
        part.partTags.push('hair_head');
        pushEyewearMorphs(centerPos.x, centerPos.z, sideSign, isBridge);
        for (let c = 0; c < tCols; c++) {
          const a = ringBase + c;
          const b = ringBase + c + 1;
          if (flip) part.indices.push(cIdx, b, a);
          else part.indices.push(cIdx, a, b);
        }
      };
      capAt(baseIdx, points[0], true, uvRect.vMin);
      capAt(baseIdx + (rows - 1) * (tCols + 1), points[n - 1], false, uvRect.vMax);
    }
  };

  // Arched Nose Bridge connecting left & right inner-upper rims
  const innerRimX = eyeX - frameW * 0.92;
  const bridgePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) {
    const f = i / 6;
    const bx = THREE.MathUtils.lerp(-innerRimX, innerRimX, f);
    const arch = Math.sin(f * Math.PI);
    const by = eyeY + frameH * 0.42 + arch * 0.0022;
    const bz = wrapZ(Math.abs(bx)) + arch * 0.0024;
    bridgePts.push(new THREE.Vector3(bx, by, bz));
  }
  appendEyewearTube(bridgePts, 0.0018, 0.0022, false, uv, 0, true);

  for (const s of [1, -1] as const) {
    const cx = s * eyeX;
    const rimCount = 24;
    const rimPts: THREE.Vector3[] = [];

    for (let i = 0; i < rimCount; i++) {
      const theta = (i / rimCount) * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const pExp = 2 / 3.4;
      const su = Math.sign(ct) * Math.pow(Math.abs(ct), pExp);
      const sv = Math.sign(st) * Math.pow(Math.abs(st), pExp);
      const rx = cx + su * frameW;
      const aviatorDrop = isSun ? 0.0015 * Math.max(0, -sv) * (0.4 + 0.6 * Math.max(0, s * su)) : 0;
      const ry = eyeY + sv * frameH - aviatorDrop;
      const rz = wrapZ(Math.abs(rx));
      rimPts.push(new THREE.Vector3(rx, ry, rz));
    }

    appendEyewearTube(rimPts, isSun ? 0.0022 : 0.0019, isSun ? 0.0025 : 0.0023, true, uv, s, false);

    // Sleek outer lug + curved temple arm sweeping cleanly outside temple and over ear crease
    const outerX = cx + s * frameW * 0.98;
    const outerY = eyeY + frameH * 0.36;
    const outerZ = wrapZ(Math.abs(outerX));
    const earTopY = eyeY + 0.013;
    const templePts = [
      new THREE.Vector3(outerX, outerY, outerZ),
      new THREE.Vector3(s * (isF ? 0.084 : 0.092), outerY + 0.001, outerZ - 0.004),
      new THREE.Vector3(s * (isF ? 0.094 : 0.103), outerY + 0.003, 0.056),
      new THREE.Vector3(s * (isF ? 0.095 : 0.104), outerY + 0.005, 0.020),
      new THREE.Vector3(s * (isF ? 0.092 : 0.101), earTopY + 0.002, -0.010),
      new THREE.Vector3(s * (isF ? 0.087 : 0.095), earTopY - 0.014, -0.025),
    ];
    appendEyewearTube(templePts, 0.0017, 0.0024, false, uv, s, false);

    // Contoured Sunglasses Tinted Lens matching exact rounded rim perimeter
    if (isSun) {
      const lScale = 0.94;
      const uMid = (TRIM_UV.sunglassLens.uMin + TRIM_UV.sunglassLens.uMax) * 0.5;
      const vMid = (TRIM_UV.sunglassLens.vMin + TRIM_UV.sunglassLens.vMax) * 0.5;

      for (const faceDir of [1, -1] as const) {
        const centerZ = wrapZ(Math.abs(cx)) + faceDir * 0.0012;
        const centerIdx = part.positions.length / 3;
        part.positions.push(cx, eyeY, centerZ);
        part.uvs.push(uMid, vMid);
        part.partTags.push('hair_head');
        pushEyewearMorphs(cx, centerZ, s, false);

        for (let i = 0; i <= rimCount; i++) {
          const p = rimPts[i % rimCount];
          const lx = THREE.MathUtils.lerp(cx, p.x, lScale);
          const ly = THREE.MathUtils.lerp(eyeY, p.y, lScale);
          const lz = wrapZ(Math.abs(lx)) + faceDir * 0.0011;
          part.positions.push(lx, ly, lz);
          part.uvs.push(uMid, vMid);
          part.partTags.push('hair_head');
          pushEyewearMorphs(lx, lz, s, false);
        }

        for (let i = 0; i < rimCount; i++) {
          const a = centerIdx + 1 + i;
          const b = centerIdx + 1 + i + 1;
          if (faceDir > 0) part.indices.push(centerIdx, a, b);
          else part.indices.push(centerIdx, b, a);
        }
      }
    }
  }

  return part;
}

export function buildAllClothingParts(
  gender: Gender,
  loadout: ClothingLoadout,
): Record<
  'shirt' | 'jacket' | 'vest' | 'pants' | 'skirt' | 'shoes' | 'gloves' | 'hat' | 'accessories',
  SculptedPart | null
> {
  return {
    shirt: buildShirtPart(gender, loadout.shirt.styleId, loadout),
    jacket: buildJacketPart(gender, loadout.jacket.styleId),
    vest: buildVestPart(gender, loadout.vest.styleId, loadout),
    pants: buildPantsPart(gender, loadout.pants.styleId),
    skirt: buildSkirtPart(gender, loadout.skirt.styleId),
    shoes: buildShoesPart(gender, loadout.shoes.styleId),
    gloves: buildGlovesPart(gender, loadout.gloves.styleId),
    hat: buildHatPart(gender, loadout.hat.styleId),
    accessories: buildAccessoryPart(gender, loadout.accessories.styleId, loadout),
  };
}

export { appendSculptedPart };
