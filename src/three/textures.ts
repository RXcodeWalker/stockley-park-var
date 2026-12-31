import * as THREE from 'three';
import { JumbotronStatus, KitStyle, PITCH } from '../types/var';

const textureCache = new Map<string, THREE.CanvasTexture>();

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function fastHash2d(ix: number, iy: number): number {
  let n = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2d(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = fastHash2d(ix, iy);
  const b = fastHash2d(ix + 1, iy);
  const c = fastHash2d(ix, iy + 1);
  const d = fastHash2d(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

let cachedChalkMask: Uint8Array | null = null;

/**
 * Generates and caches a 2048x1024 grayscale mask [0..255] of FIFA pitch chalk markings.
 * Used identically across diffuse, roughness, and normal maps for pixel-exact alignment.
 */
function getPitchChalkMask(): Uint8Array {
  if (cachedChalkMask) return cachedChalkMask;

  const W = 2048;
  const H = 1024;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const mask = new Uint8Array(W * H);
  if (!ctx) {
    cachedChalkMask = mask;
    return mask;
  }

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.scale(W / PITCH.LENGTH, H / PITCH.WIDTH);
  ctx.translate(PITCH.HALF_LENGTH, PITCH.HALF_WIDTH);

  const lw = PITCH.LINE_WIDTH; // 0.12m
  const halfLw = lw * 0.5;
  const maxLineX = PITCH.HALF_LENGTH - halfLw;
  const maxLineZ = PITCH.HALF_WIDTH - halfLw;

  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = lw;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';

  // Touchlines & Goal lines
  ctx.strokeRect(-maxLineX, -maxLineZ, maxLineX * 2, maxLineZ * 2);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(0, -maxLineZ);
  ctx.lineTo(0, maxLineZ);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(0, 0, 9.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 0.22, 0, Math.PI * 2);
  ctx.fill();

  const arcTheta = Math.acos((PITCH.RIGHT_PENALTY_SPOT_X - PITCH.RIGHT_BOX_LINE_X) / 9.15);

  for (const side of [-1, 1] as const) {
    const goalLineCenterX = side * maxLineX;
    const boxEdgeX = side * PITCH.RIGHT_BOX_LINE_X;
    const sixYardEdgeX = side * PITCH.RIGHT_SIX_YARD_X;
    const penSpotX = side * PITCH.RIGHT_PENALTY_SPOT_X;

    ctx.beginPath();
    ctx.moveTo(goalLineCenterX, -PITCH.RIGHT_BOX_HALF_Z);
    ctx.lineTo(boxEdgeX, -PITCH.RIGHT_BOX_HALF_Z);
    ctx.lineTo(boxEdgeX, PITCH.RIGHT_BOX_HALF_Z);
    ctx.lineTo(goalLineCenterX, PITCH.RIGHT_BOX_HALF_Z);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(goalLineCenterX, -PITCH.RIGHT_SIX_YARD_HALF_Z);
    ctx.lineTo(sixYardEdgeX, -PITCH.RIGHT_SIX_YARD_HALF_Z);
    ctx.lineTo(sixYardEdgeX, PITCH.RIGHT_SIX_YARD_HALF_Z);
    ctx.lineTo(goalLineCenterX, PITCH.RIGHT_SIX_YARD_HALF_Z);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(penSpotX, 0, 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    if (side === 1) {
      ctx.arc(penSpotX, 0, 9.15, Math.PI - arcTheta, Math.PI + arcTheta);
    } else {
      ctx.arc(penSpotX, 0, 9.15, -arcTheta, arcTheta);
    }
    ctx.stroke();
  }

  const cornerArcs: Array<[number, number, number, number]> = [
    [-maxLineX, -maxLineZ, 0, Math.PI * 0.5],
    [maxLineX, -maxLineZ, Math.PI * 0.5, Math.PI],
    [maxLineX, maxLineZ, Math.PI, Math.PI * 1.5],
    [-maxLineX, maxLineZ, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cz, startA, endA] of cornerArcs) {
    ctx.beginPath();
    ctx.arc(cx, cz, 1.0, startA, endA);
    ctx.stroke();
  }

  ctx.restore();

  const imgData = ctx.getImageData(0, 0, W, H).data;
  for (let i = 0; i < W * H; i++) {
    mask[i] = imgData[i * 4];
  }
  cachedChalkMask = mask;
  return mask;
}

interface PitchWearSample {
  wear: number;
  mud: number;
  scuffDepth: number;
}

/**
 * Returns subtle cylinder-mower roller overlap seam [0..1] and parallel wheel-track
 * compression [0..1] shared identically by diffuse, roughness, and normal maps.
 */
function sampleMowerTrack(stripeFrac: number): { rollerSeam: number; wheelTrack: number } {
  const edgeDist = Math.min(stripeFrac, 1 - stripeFrac);
  const rollerSeam = edgeDist < 0.022 ? (1 - edgeDist / 0.022) * 0.58 : 0;

  let wheelTrack = 0;
  const dOuter = Math.min(Math.abs(stripeFrac - 0.085), Math.abs(stripeFrac - 0.915));
  if (dOuter < 0.019) {
    const t = 1 - dOuter / 0.019;
    wheelTrack = Math.max(wheelTrack, t * t * 0.85);
  }
  const dInner = Math.min(Math.abs(stripeFrac - 0.465), Math.abs(stripeFrac - 0.535));
  if (dInner < 0.014) {
    const t = 1 - dInner / 0.014;
    wheelTrack = Math.max(wheelTrack, t * t * 0.52);
  }
  return { rollerSeam, wheelTrack };
}

/**
 * Evaluates penalty-box, 6-yard-box, goalmouth, corner-flag, spot, and directional
 * cleat/slide-tackle wear so diffuse, roughness, and normal maps share identical surface scuffs.
 */
function samplePitchWear(
  worldX: number,
  worldZ: number,
  nClump: number,
  nBroad: number
): PitchWearSample {
  const absX = Math.abs(worldX);
  const absZ = Math.abs(worldZ);
  let wear = 0;
  let mud = 0;
  let scuffDepth = 0;

  // Heavy goalmouth & keeper stance arc wear
  const goalMouthDist = Math.hypot((absX - 50.85) * 0.7, absZ * 0.42);
  const keeperArcDist = Math.hypot((absX - 51.62) * 0.84, absZ * 0.31);
  if (goalMouthDist < 3.9) {
    const falloff = 1 - goalMouthDist / 3.9;
    const mottle = 0.46 + nClump * 0.36 + nBroad * 0.28;
    wear = Math.max(wear, falloff * mottle * 0.86);
    scuffDepth = Math.max(scuffDepth, falloff * 0.62);
    if (keeperArcDist < 2.45) {
      const kf = 1 - keeperArcDist / 2.45;
      mud = Math.max(mud, kf * (0.45 + nClump * 0.44));
      scuffDepth = Math.max(scuffDepth, kf * 0.92);
    }
  }

  // Subtle traffic thinning across the 6-yard box
  if (absX > 46.8 && absX < 52.38 && absZ < 9.35) {
    const sixFade = Math.min(1, (absX - 46.8) / 3.0) * (1 - absZ / 11.4);
    wear = Math.max(wear, sixFade * (0.18 + nClump * 0.16));
  }

  // Penalty spot & center spot wear
  const penSpotDist = Math.hypot(absX - PITCH.RIGHT_PENALTY_SPOT_X, absZ);
  if (penSpotDist < 1.72) {
    const pf = 1 - penSpotDist / 1.72;
    wear = Math.max(wear, pf * (0.46 + nClump * 0.26));
    scuffDepth = Math.max(scuffDepth, pf * 0.54);
    if (penSpotDist < 0.68) {
      mud = Math.max(mud, (1 - penSpotDist / 0.68) * (0.52 + nClump * 0.22));
    }
  }

  const centerDist = Math.hypot(worldX, worldZ);
  if (centerDist < 1.95) {
    wear = Math.max(wear, (1 - centerDist / 1.95) * (0.28 + nClump * 0.18));
    if (centerDist < 0.48) {
      mud = Math.max(mud, (1 - centerDist / 0.48) * 0.26);
    }
  }

  // Corner-flag quadrant scuffs & set-piece pivot wear
  const cornerDist = Math.hypot(absX - 51.85, absZ - 33.35);
  if (cornerDist < 2.2) {
    const cf = 1 - cornerDist / 2.2;
    wear = Math.max(wear, cf * (0.38 + nClump * 0.28));
    scuffDepth = Math.max(scuffDepth, cf * 0.44);
    if (cornerDist < 0.95) {
      mud = Math.max(mud, (1 - cornerDist / 0.95) * (0.3 + nClump * 0.22));
    }
  }

  // Technical area & assistant-referee patrol track
  if (
    worldZ < -32.6 &&
    Math.abs(absX - 11.5) < 6.4 &&
    Math.abs(worldZ + 33.42) < 0.85
  ) {
    const edgeFade = 1 - Math.abs(worldZ + 33.42) / 0.85;
    wear = Math.max(wear, edgeFade * (0.34 + nClump * 0.22));
    if (edgeFade > 0.55) {
      mud = Math.max(mud, (edgeFade - 0.55) * 0.42);
    }
  }
  if (((worldX > 0 && worldZ > 32.8) || (worldX < 0 && worldZ < -32.8)) && absX < 51.8) {
    const trackDist = Math.abs(absZ - 33.52);
    if (trackDist < 0.62) {
      wear = Math.max(wear, (1 - trackDist / 0.62) * (0.26 + nClump * 0.18));
    }
  }

  // Directional elongated cleat scuffs & slide-tackle streaks inside both penalty boxes
  if (absX > 35.6 && absX < 52.35 && absZ < 19.8) {
    const cellX = Math.floor(worldX * 1.9);
    const cellZ = Math.floor(worldZ * 1.9);
    const cellRand = fastHash2d(cellX + 17, cellZ + 41);
    const inSixYard = absX > 46.8 && absZ < 9.3;
    const threshold = inSixYard ? 0.74 : 0.83;

    if (cellRand > threshold) {
      const ang = (fastHash2d(cellX - 31, cellZ + 89) - 0.5) * 1.8;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const lu = worldX * 1.9 - cellX - 0.5;
      const lv = worldZ * 1.9 - cellZ - 0.5;
      const ru = lu * ca - lv * sa;
      const rv = lu * sa + lv * ca;
      // Elongated skid mark profile
      const scuffDist = Math.hypot(ru * 0.92, rv * 3.0);
      if (scuffDist < 0.35) {
        const w = (1 - scuffDist / 0.35) * (inSixYard ? 0.5 : 0.36);
        wear = Math.max(wear, w);
        mud = Math.max(mud, w * (inSixYard ? 0.62 : 0.45));
        scuffDepth = Math.max(scuffDepth, w * 1.2);
      }
    }
  }

  return { wear, mud, scuffDepth };
}

/**
 * High-resolution 2048x1024 procedural FIFA pitch diffuse map.
 * PlaneGeometry(105, 68) rotated -PI/2 around X maps:
 * - canvas X [0..W] -> world X [-52.5..+52.5]
 * - canvas Y [0..H] -> world Z [-34.0..+34.0]
 */
export function createPitchDiffuseTexture(): THREE.CanvasTexture {
  const key = 'pitch_diffuse_2048x1024_v4';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 1024;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const chalkMask = getPitchChalkMask();
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const stripeCountX = 20; // 5.25m stripes -> exact split on halfway line
  const stripeCountZ = 14;

  for (let py = 0; py < H; py++) {
    const zNorm = py / H;
    const worldZ = (zNorm - 0.5) * PITCH.WIDTH;
    const zBand = Math.floor(zNorm * stripeCountZ) % 2;
    const rowOff = py * W;

    for (let px = 0; px < W; px++) {
      const xNorm = px / W;
      const worldX = (xNorm - 0.5) * PITCH.LENGTH;
      const stripePos = xNorm * stripeCountX;
      const xBand = Math.floor(stripePos) % 2;
      const stripeFrac = stripePos - Math.floor(stripePos);

      // Shared roller overlap seam and parallel mower wheel tracks
      const { rollerSeam, wheelTrack } = sampleMowerTrack(stripeFrac);

      // Natural Premier League desaturated ryegrass olive-green palette (#3d5c2b .. #4d6e35)
      // Believable directional contrast without cartoon neon checkerboard
      let r = xBand === 0 ? 59 : 77;
      let g = xBand === 0 ? 90 : 110;
      let b = xBand === 0 ? 42 : 53;

      if (rollerSeam > 0) {
        r -= rollerSeam * 8;
        g -= rollerSeam * 11;
        b -= rollerSeam * 6;
      }

      if (wheelTrack > 0) {
        r -= wheelTrack * 5.5;
        g -= wheelTrack * 7.2;
        b -= wheelTrack * 3.8;
      }

      // Very subtle cross-cut roller weave
      if (zBand === 1) {
        r += 2;
        g += 3.2;
        b += 1.4;
      }

      // Multi-frequency organic soil, drainage, clump & anisotropic blade micro-variation
      const nMacro = valueNoise2d(worldX * 0.085 - 4.1, worldZ * 0.085 + 9.2);
      const nBroad = valueNoise2d(worldX * 0.21, worldZ * 0.21);
      const nClump = valueNoise2d(worldX * 1.18 + 13.7, worldZ * 1.18 + 7.3);
      const nMicroClump = valueNoise2d(worldX * 3.2 - 5.4, worldZ * 3.2 + 11.8);
      const nBlade = fastHash2d(px, py >> 1);
      const nFine = fastHash2d(px + 511, py + 239);
      const nLoamSpeck = fastHash2d(px * 3 + 19, py * 3 + 73);
      const nFlake = fastHash2d(px * 2 + 107, py * 2 + 313);

      // Subtle cool damp shadow tint in broad troughs vs warm fescue sun-like lift
      if (nMacro < 0.42) {
        const damp = (0.42 - nMacro) / 0.42;
        r -= damp * 5.5;
        g -= damp * 4.0;
        b += damp * 2.5;
      } else if (nMacro > 0.62) {
        const dry = (nMacro - 0.62) / 0.38;
        r += dry * 6.5;
        g += dry * 3.5;
        b -= dry * 2.5;
      }

      const macroShift = (nBroad - 0.5) * 14 + (nClump - 0.5) * 13 + (nMicroClump - 0.5) * 9;
      const grain = (nFine - 0.5) * 20 + (nBlade - 0.5) * 14;
      r += macroShift * 0.62 + grain * 0.56;
      g += macroShift * 0.84 + grain * 0.78;
      b += macroShift * 0.40 + grain * 0.34;

      // Subtle warm straw/fescue clumps & tiny natural loam soil peeking between blades
      if (nClump > 0.69) {
        const w = (nClump - 0.69) * 0.68;
        r += w * 24;
        g += w * 14;
        b -= w * 5;
      }
      if (nLoamSpeck < 0.055) {
        const loamMix = 0.24 + nClump * 0.26;
        r = r * (1 - loamMix) + 64 * loamMix;
        g = g * (1 - loamMix) + 52 * loamMix;
        b = b * (1 - loamMix) + 34 * loamMix;
      }

      const { wear, mud } = samplePitchWear(worldX, worldZ, nClump, nBroad);
      if (wear > 0) {
        // Worn dry straw-olive turf tint
        const wearW = Math.min(1, wear);
        r = r * (1 - wearW) + 114 * wearW;
        g = g * (1 - wearW) + 101 * wearW;
        b = b * (1 - wearW) + 62 * wearW;
      }
      if (mud > 0) {
        // Soft natural damp brown loam peeking around heavy footfall areas
        const mudW = Math.min(1, mud);
        const loamR = 66 + (nMicroClump - 0.5) * 14;
        const loamG = 52 + (nMicroClump - 0.5) * 10;
        const loamB = 34 + (nMicroClump - 0.5) * 8;
        r = r * (1 - mudW) + loamR * mudW;
        g = g * (1 - mudW) + loamG * mudW;
        b = b * (1 - mudW) + loamB * mudW;
      }

      // Realistic chalk lines with slight paint flaking, organic blade poke-through & traffic grime
      const chalkRaw = chalkMask[rowOff + px] / 255;
      if (chalkRaw > 0.01) {
        const bladePoke = nFine * 0.25 + (nMicroClump - 0.5) * 0.22;
        const edgeBreak = chalkRaw < 0.9 ? Math.max(0, chalkRaw - bladePoke * 0.72) : chalkRaw;
        const flakeDip = nFlake < 0.13 ? 0.68 + nFine * 0.16 : 1.0;
        const trafficChip = wear > 0.35 && nFlake < wear * 0.42 ? 0.55 : 1.0;
        const chalkAlpha = Math.max(0, Math.min(1, edgeBreak * flakeDip * trafficChip * (0.9 + nBlade * 0.1)));

        const wearTint = 1 - Math.min(0.45, wear * 0.24 + mud * 0.34);
        const cr = (228 + (nFine - 0.5) * 12) * wearTint + 102 * (1 - wearTint);
        const cg = (232 + (nFine - 0.5) * 12) * wearTint + 96 * (1 - wearTint);
        const cb = (224 + (nFine - 0.5) * 11) * wearTint + 74 * (1 - wearTint);
        r = r * (1 - chalkAlpha) + cr * chalkAlpha;
        g = g * (1 - chalkAlpha) + cg * chalkAlpha;
        b = b * (1 - chalkAlpha) + cb * chalkAlpha;
      }

      const idx = (rowOff + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 16);
  textureCache.set(key, tex);
  return tex;
}

/**
 * High-resolution 2048x1024 dewy grass roughness map matching mowed stripes,
 * mower wheel tracks, matte chalk markings with flaking variation, and footfall wear.
 */
export function createPitchRoughnessTexture(): THREE.CanvasTexture {
  const key = 'pitch_roughness_2048x1024_v4';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 1024;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const chalkMask = getPitchChalkMask();
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const stripeCountX = 20;

  for (let py = 0; py < H; py++) {
    const worldZ = (py / H - 0.5) * PITCH.WIDTH;
    const rowOff = py * W;

    for (let px = 0; px < W; px++) {
      const xNorm = px / W;
      const worldX = (xNorm - 0.5) * PITCH.LENGTH;
      const stripePos = xNorm * stripeCountX;
      const xBand = Math.floor(stripePos) % 2;
      const stripeFrac = stripePos - Math.floor(stripePos);

      const { rollerSeam, wheelTrack } = sampleMowerTrack(stripeFrac);

      // Believable mowed grass sheen contrast (less plastic than extreme swing)
      let rough = xBand === 0 ? 146 : 186;
      // Compressed roller seams & wheel tracks lay flat -> subtly tighter specular sheen
      rough -= rollerSeam * 14 + wheelTrack * 18;

      const nMacro = valueNoise2d(worldX * 0.085 - 4.1, worldZ * 0.085 + 9.2);
      const nBroad = valueNoise2d(worldX * 0.21, worldZ * 0.21);
      const nClump = valueNoise2d(worldX * 1.18 + 13.7, worldZ * 1.18 + 7.3);
      const nMicroClump = valueNoise2d(worldX * 3.2 - 5.4, worldZ * 3.2 + 11.8);
      const nBlade = fastHash2d(px, py >> 1);
      const nFine = fastHash2d(px + 511, py + 239);
      const nFlake = fastHash2d(px * 2 + 107, py * 2 + 313);

      // Broad damp patches slightly glossier under floodlights
      if (nMacro < 0.42) {
        rough -= ((0.42 - nMacro) / 0.42) * 18;
      }

      rough +=
        (nFine - 0.5) * 32 +
        (nBlade - 0.5) * 18 +
        (nMicroClump - 0.5) * 16 +
        (nClump - 0.5) * 20 +
        (nBroad - 0.5) * 14;

      const { wear, mud } = samplePitchWear(worldX, worldZ, nClump, nBroad);
      if (wear > 0) {
        // Worn dry straw turf is duller/rougher
        rough = rough * (1 - wear * 0.72) + 232 * (wear * 0.72);
      }
      if (mud > 0) {
        // Damp compressed loam catches slightly tighter wet specular streaks
        rough = rough * (1 - mud * 0.62) + 124 * (mud * 0.62);
      }

      // Painted chalk lines are matte & gritty with flaking variation
      const chalkRaw = chalkMask[rowOff + px] / 255;
      if (chalkRaw > 0.05) {
        const flakeMask = nFlake < 0.13 ? 0.58 : 1.0;
        const chalkRough = 234 + (nFine - 0.5) * 22 + (nMicroClump - 0.5) * 14;
        const mixAmt = chalkRaw * flakeMask;
        rough = rough * (1 - mixAmt) + chalkRough * mixAmt;
      }

      const v = Math.max(92, Math.min(252, Math.round(rough)));
      const idx = (rowOff + px) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 16);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Modern 32-panel match football texture with dark/neon aerodynamic seams and micro-grain.
 */
function drawFootballPanelPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sides: number,
  rx: number,
  ry: number,
  rotOffset: number
): void {
  ctx.beginPath();
  for (let s = 0; s < sides; s++) {
    const a = (s / sides) * Math.PI * 2 + rotOffset;
    const vx = cx + Math.cos(a) * rx;
    const vy = cy + Math.sin(a) * ry;
    if (s === 0) {
      ctx.moveTo(vx, vy);
    } else {
      const prevA = ((s - 1) / sides) * Math.PI * 2 + rotOffset;
      const midA = (prevA + a) * 0.5;
      const ctrlR = 1.045;
      const qx = cx + Math.cos(midA) * rx * ctrlR;
      const qy = cy + Math.sin(midA) * ry * ctrlR;
      ctx.quadraticCurveTo(qx, qy, vx, vy);
    }
  }
  ctx.closePath();
}

interface FootballPanelCenter {
  x: number;
  y: number;
  sides: number;
  rx: number;
  ry: number;
  rot: number;
  dark: boolean;
  accent?: string;
}

function getFootballPanelCenters(W: number, H: number): FootballPanelCenter[] {
  const centers: FootballPanelCenter[] = [];
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const cols = r === 0 || r === 3 ? 6 : 8;
    const cy = ((r + 0.5) / rows) * H;
    for (let c = 0; c < cols; c++) {
      const shift = r % 2 === 1 ? 0.5 : 0;
      const cx = (((c + shift) / cols) * W) % W;
      const isDark = (r + c) % 3 === 0 && (r === 1 || r === 2 ? c % 2 === 0 : true);
      centers.push({
        x: cx,
        y: cy,
        sides: isDark ? 5 : 6,
        rx: (isDark ? 114 : 126) * (W / 2048),
        ry: (isDark ? 92 : 102) * (H / 1024),
        rot: -Math.PI * 0.5 + (r % 2 === 0 ? 0.08 : -0.08),
        dark: isDark,
        accent: (r + c) % 4 === 1 ? '#00d8f5' : (r + c) % 4 === 3 ? '#f43f5e' : undefined,
      });
    }
  }
  return centers;
}

/**
 * High-resolution 2048x1024 modern match football texture with thermal-bonded
 * aerodynamic panels, micro-dimple grain, tracking chevrons, and subtle match scuffs.
 */
export function createFootballTexture(): THREE.CanvasTexture {
  const key = 'football_32panel_2048x1024_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 1024;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Pearlescent match-ball base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, '#e8eef6');
  baseGrad.addColorStop(0.28, '#f8fafc');
  baseGrad.addColorStop(0.5, '#ffffff');
  baseGrad.addColorStop(0.72, '#f5f8fc');
  baseGrad.addColorStop(1, '#e4ebf4');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle embossed micro-dimple pattern for close-up VAR frames
  ctx.fillStyle = 'rgba(148, 163, 184, 0.13)';
  for (let y = 6; y < H; y += 12) {
    const offset = ((y / 12) | 0) % 2 === 0 ? 0 : 6;
    for (let x = offset; x < W; x += 12) {
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const centers = getFootballPanelCenters(W, H);

  // Draw thermal-bonded curved panels with soft edge shading
  for (let i = 0; i < centers.length; i++) {
    const p = centers[i];

    for (const wrapOffset of [-W, 0, W]) {
      const cx = p.x + wrapOffset;
      if (cx < -180 || cx > W + 180) continue;

      drawFootballPanelPath(ctx, cx, p.y, p.sides, p.rx, p.ry, p.rot);

      if (p.dark) {
        const panelGrad = ctx.createRadialGradient(
          cx - p.rx * 0.2,
          p.y - p.ry * 0.2,
          8,
          cx,
          p.y,
          p.rx * 1.1
        );
        panelGrad.addColorStop(0, '#1e293b');
        panelGrad.addColorStop(0.65, '#0f172a');
        panelGrad.addColorStop(1, '#070d18');
        ctx.fillStyle = panelGrad;
        ctx.fill();

        // Subtle inner glossy graphic pinstripe
        drawFootballPanelPath(ctx, cx, p.y, p.sides, p.rx * 0.78, p.ry * 0.78, p.rot);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      } else {
        // Light pearlescent panel bevel sheen
        const lightGrad = ctx.createRadialGradient(
          cx - p.rx * 0.15,
          p.y - p.ry * 0.2,
          12,
          cx,
          p.y,
          p.rx * 1.12
        );
        lightGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
        lightGrad.addColorStop(0.75, 'rgba(236, 242, 249, 0.45)');
        lightGrad.addColorStop(1, 'rgba(203, 213, 225, 0.35)');
        ctx.fillStyle = lightGrad;
        ctx.fill();

        if (p.accent) {
          drawFootballPanelPath(ctx, cx, p.y, p.sides, p.rx * 0.86, p.ry * 0.86, p.rot);
          ctx.strokeStyle = p.accent;
          ctx.lineWidth = 6.5;
          ctx.stroke();
        }
      }

      // Outer bevel groove shadow + dark bonded seam
      drawFootballPanelPath(ctx, cx, p.y, p.sides, p.rx, p.ry, p.rot);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.26)';
      ctx.lineWidth = 11;
      ctx.stroke();

      ctx.strokeStyle = '#182235';
      ctx.lineWidth = 5.5;
      ctx.stroke();
    }
  }

  // Sweeping modern aerodynamic swoosh bands around equator for crisp spin readability
  for (let i = 0; i < 6; i++) {
    const cx = (i / 6) * W + 168;
    const isCyan = i % 2 === 0;
    const color = isCyan ? '#00d8f5' : '#f43f5e';

    ctx.strokeStyle = color;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 58, H * 0.435);
    ctx.lineTo(cx, H * 0.5);
    ctx.lineTo(cx - 58, H * 0.565);
    ctx.stroke();

    // Secondary crisp navy trim echo
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 84, H * 0.455);
    ctx.lineTo(cx - 38, H * 0.5);
    ctx.lineTo(cx - 84, H * 0.545);
    ctx.stroke();
  }

  // Subtle match-worn dirt & grass-scuff patches for broadcast realism
  for (let i = 0; i < 48; i++) {
    const sx = fastHash2d(i * 19 + 7, 31) * W;
    const sy = (0.14 + fastHash2d(i * 37 + 13, 59) * 0.72) * H;
    const sr = 18 + fastHash2d(i * 11 + 5, 83) * 44;
    const isGrass = i % 3 === 0;
    const scuffGrad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    if (isGrass) {
      scuffGrad.addColorStop(0, 'rgba(65, 92, 46, 0.14)');
      scuffGrad.addColorStop(1, 'rgba(65, 92, 46, 0)');
    } else {
      scuffGrad.addColorStop(0, 'rgba(72, 58, 44, 0.12)');
      scuffGrad.addColorStop(1, 'rgba(72, 58, 44, 0)');
    }
    ctx.fillStyle = scuffGrad;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * 1.4, sr * 0.7, fastHash2d(i, 97) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Polar caps
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, 42);
  ctx.fillRect(0, H - 42, W, 42);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Matching 2048x1024 bump map for the match football with embossed thermal-bonded
 * panel seams and tactile micro-dimple grip texture.
 */
export function createFootballBumpTexture(): THREE.CanvasTexture {
  const key = 'football_bump_2048x1024_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 1024;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Neutral raised panel height
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, W, H);

  // Subtle dimple grip relief
  ctx.fillStyle = '#9c9c9c';
  for (let y = 6; y < H; y += 12) {
    const offset = ((y / 12) | 0) % 2 === 0 ? 0 : 6;
    for (let x = offset; x < W; x += 12) {
      ctx.fillRect(x, y, 4, 4);
    }
  }

  const centers = getFootballPanelCenters(W, H);
  for (let i = 0; i < centers.length; i++) {
    const p = centers[i];
    for (const wrapOffset of [-W, 0, W]) {
      const cx = p.x + wrapOffset;
      if (cx < -180 || cx > W + 180) continue;

      drawFootballPanelPath(ctx, cx, p.y, p.sides, p.rx, p.ry, p.rot);
      // Soft beveled depression around panel border
      ctx.strokeStyle = '#6c6c6c';
      ctx.lineWidth = 14;
      ctx.stroke();
      // Deep crisp thermal-bonded seam groove
      ctx.strokeStyle = '#181818';
      ctx.lineWidth = 6;
      ctx.stroke();

      if (p.dark) {
        drawFootballPanelPath(ctx, cx, p.y, p.sides, p.rx * 0.78, p.ry * 0.78, p.rot);
        ctx.strokeStyle = '#909090';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }
  }

  // Slight polar seam groove
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 39, W, 6);
  ctx.fillRect(0, H - 45, W, 6);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Matching 2048x1024 roughness map for the match football: glossy clearcoat panels,
 * matte recessed seams, and subtly rougher scuff patches.
 */
export function createFootballRoughnessTexture(): THREE.CanvasTexture {
  const key = 'football_roughness_2048x1024_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 1024;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Glossy synthetic polyurethane panel base (~0.26)
  ctx.fillStyle = '#424242';
  ctx.fillRect(0, 0, W, H);

  const centers = getFootballPanelCenters(W, H);
  for (let i = 0; i < centers.length; i++) {
    const p = centers[i];
    for (const wrapOffset of [-W, 0, W]) {
      const cx = p.x + wrapOffset;
      if (cx < -180 || cx > W + 180) continue;

      drawFootballPanelPath(ctx, cx, p.y, p.sides, p.rx, p.ry, p.rot);
      if (p.dark) {
        // Dark graphic panels slightly satin (~0.32)
        ctx.fillStyle = '#525252';
        ctx.fill();
      }
      // Matte recessed thermal-bonded seams (~0.74)
      ctx.strokeStyle = '#bcbcbc';
      ctx.lineWidth = 10;
      ctx.stroke();
    }
  }

  // Matching scuff roughness patches (~0.56)
  for (let i = 0; i < 48; i++) {
    const sx = fastHash2d(i * 19 + 7, 31) * W;
    const sy = (0.14 + fastHash2d(i * 37 + 13, 59) * 0.72) * H;
    const sr = 18 + fastHash2d(i * 11 + 5, 83) * 44;
    const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    grad.addColorStop(0, 'rgba(155, 155, 155, 0.55)');
    grad.addColorStop(1, 'rgba(155, 155, 155, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * 1.4, sr * 0.7, fastHash2d(i, 97) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates a CylinderGeometry-aligned torso jersey texture.
 * CylinderGeometry UVs (thetaStart=0):
 * - u = 0.00 / 1.00 -> +Z (Player Right)
 * - u = 0.25 -> +X (Front Chest)
 * - u = 0.50 -> -Z (Player Left)
 * - u = 0.75 -> -X (Back Squad Number)
 */
export function createJerseyTexture(
  kit: KitStyle,
  number: number,
  isKeeper = false
): THREE.CanvasTexture {
  const key = `jersey_${kit.primary}_${kit.secondary}_${kit.accent}_${kit.pattern}_${number}_${isKeeper ? 1 : 0}_v3`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 1024;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const isLightBg = getRelativeLuminance(kit.primary) > 0.55;

  // Base primary fabric with subtle vertical tonal drape gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, kit.primary);
  baseGrad.addColorStop(0.5, kit.primary);
  baseGrad.addColorStop(1, kit.primary);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Pattern rendering
  if (kit.pattern === 'stripes') {
    const stripeCount = 8;
    const sw = W / stripeCount;
    ctx.fillStyle = kit.secondary;
    for (let i = 0; i < stripeCount; i += 2) {
      ctx.fillRect(i * sw, 0, sw, H);
    }
    // Solid back panel behind squad number for authentic Premier League legibility
    if (number > 0) {
      ctx.fillStyle = kit.primary;
      ctx.fillRect(W * 0.75 - 156, 172, 312, 580);
      ctx.strokeStyle = kit.accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(W * 0.75 - 156, 172, 312, 580);
    }
  } else if (kit.pattern === 'hoops') {
    const hoopCount = 6;
    const hh = H / hoopCount;
    ctx.fillStyle = kit.secondary;
    for (let i = 0; i < hoopCount; i += 2) {
      ctx.fillRect(0, i * hh, W, hh);
    }
    if (number > 0) {
      ctx.fillStyle = kit.primary;
      ctx.fillRect(W * 0.75 - 148, 192, 296, 520);
    }
  } else if (kit.pattern === 'sash') {
    ctx.save();
    ctx.fillStyle = kit.secondary;
    // Front sash across u = 0.25 (x = 256)
    ctx.beginPath();
    ctx.moveTo(90, 0);
    ctx.lineTo(210, 0);
    ctx.lineTo(440, H);
    ctx.lineTo(320, H);
    ctx.closePath();
    ctx.fill();
    // Back sash across u = 0.75 (x = 768)
    ctx.beginPath();
    ctx.moveTo(600, 0);
    ctx.lineTo(720, 0);
    ctx.lineTo(950, H);
    ctx.lineTo(830, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (kit.pattern === 'sleeves') {
    // Contrasting shoulder yoke & breathable side mesh panels
    ctx.fillStyle = kit.secondary;
    ctx.fillRect(0, 0, W, 124);
    ctx.fillRect(0, 0, 52, H);
    ctx.fillRect(W * 0.5 - 52, 0, 104, H);
    ctx.fillRect(W - 52, 0, 52, H);
  }

  // Subtle diagonal athletic jacquard micro-weave across entire shirt
  ctx.fillStyle = isLightBg ? 'rgba(15, 23, 42, 0.045)' : 'rgba(0, 0, 0, 0.095)';
  for (let y = 0; y < H; y += 8) {
    ctx.fillRect(0, y, W, 2);
  }
  ctx.fillStyle = isLightBg ? 'rgba(255, 255, 255, 0.07)' : 'rgba(255, 255, 255, 0.035)';
  for (let x = 0; x < W; x += 12) {
    ctx.fillRect(x, 0, 2, H);
  }

  // Breathable mesh micro-perforation side vents (u = 0/1 and u = 0.5)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  for (const panelX of [0, W * 0.5 - 38, W - 38]) {
    for (let y = 160; y < H - 70; y += 16) {
      const off = ((y / 16) % 2) * 6;
      for (let dx = 6; dx < 36; dx += 12) {
        ctx.fillRect(panelX + dx + (off % 6), y, 3, 4);
      }
    }
  }

  // Match-worn moisture-darkened sweat patches (upper back spine, chest center, underarms)
  const addSweatPatch = (cx: number, cy: number, rx: number, ry: number, alpha: number, seed: number) => {
    const drawLobe = (ox: number, oy: number, lrx: number, lry: number, la: number) => {
      ctx.save();
      ctx.translate(cx + ox, cy + oy);
      ctx.scale(1, lry / lrx);
      const g = ctx.createRadialGradient(0, 0, lrx * 0.06, 0, 0, lrx);
      g.addColorStop(0, `rgba(6, 10, 18, ${la})`);
      g.addColorStop(0.52, `rgba(6, 10, 18, ${la * 0.42})`);
      g.addColorStop(1, 'rgba(6, 10, 18, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, lrx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawLobe(0, 0, rx, ry, alpha);
    // Feathered secondary lobes break up elliptical symmetry like real fabric wicking
    for (let k = 0; k < 4; k++) {
      const a = fastHash2d(seed + k * 7, 13) * Math.PI * 2;
      const dist = 0.25 + fastHash2d(seed + k * 11, 29) * 0.3;
      const ox = Math.cos(a) * rx * dist;
      const oy = Math.sin(a) * ry * dist;
      const scale = 0.42 + fastHash2d(seed + k * 19, 43) * 0.26;
      drawLobe(ox, oy, rx * scale, ry * scale, alpha * 0.48);
    }
  };
  const sweatAlpha = isLightBg ? 0.15 : 0.22;
  addSweatPatch(W * 0.25, 392, 126, 174, sweatAlpha * 0.72, 11); // Chest center
  addSweatPatch(W * 0.75, 355, 162, 224, sweatAlpha * 0.96, 23); // Upper back spine
  addSweatPatch(W * 0.5, 255, 86, 172, sweatAlpha * 0.88, 37); // Left underarm
  addSweatPatch(0, 255, 86, 172, sweatAlpha * 0.88, 53); // Right underarm
  addSweatPatch(W, 255, 86, 172, sweatAlpha * 0.88, 53); // Right underarm wrap
  addSweatPatch(W * 0.25, 760, 112, 86, sweatAlpha * 0.36, 71); // Lower front waist moisture
  addSweatPatch(W * 0.75, 770, 124, 92, sweatAlpha * 0.42, 89); // Lower back waist moisture

  // Stitched seams: side vertical flatlock seams & shoulder yoke seam
  ctx.save();
  ctx.strokeStyle = isLightBg ? 'rgba(15,23,42,0.2)' : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  for (const sx of [44, W * 0.5 - 44, W * 0.5 + 44, W - 44]) {
    ctx.beginPath();
    ctx.moveTo(sx, 118);
    ctx.lineTo(sx, H - 30);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 118);
  ctx.lineTo(W, 118);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, H - 40);
  ctx.lineTo(W, H - 40);
  ctx.stroke();
  ctx.restore();

  // Collar trim at top (v = 1 -> canvasY = 0)
  ctx.fillStyle = kit.accent;
  ctx.fillRect(0, 0, W, 68);
  ctx.fillStyle = kit.secondary;
  ctx.fillRect(0, 68, W, 18);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 86, W, 6);

  // Subtle bottom waist hem trim + fold shadow
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(0, H - 34, W, 6);
  ctx.fillStyle = kit.accent;
  ctx.fillRect(0, H - 28, W, 28);

  // Front Chest Details (centered at x = 256)
  const frontX = W * 0.25;

  // Sculpted shield team crest on left chest (player's left = toward u=0.5 -> +X in canvas)
  const crestX = frontX + 74;
  const crestY = 262;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(crestX, crestY - 38);
  ctx.lineTo(crestX + 32, crestY - 26);
  ctx.lineTo(crestX + 28, crestY + 12);
  ctx.quadraticCurveTo(crestX + 18, crestY + 34, crestX, crestY + 42);
  ctx.quadraticCurveTo(crestX - 18, crestY + 34, crestX - 28, crestY + 12);
  ctx.lineTo(crestX - 32, crestY - 26);
  ctx.closePath();
  ctx.fillStyle = kit.secondary;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = kit.accent;
  ctx.stroke();
  // Inner shield chevron & gold star
  ctx.fillStyle = kit.accent;
  ctx.beginPath();
  ctx.moveTo(crestX - 18, crestY - 12);
  ctx.lineTo(crestX, crestY + 10);
  ctx.lineTo(crestX + 18, crestY - 12);
  ctx.lineTo(crestX + 18, crestY + 2);
  ctx.lineTo(crestX, crestY + 22);
  ctx.lineTo(crestX - 18, crestY + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(crestX, crestY - 14, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle kit-maker geometric mark on right chest
  const makerX = frontX - 74;
  const makerY = 260;
  ctx.save();
  ctx.fillStyle = isLightBg ? 'rgba(15, 23, 42, 0.85)' : 'rgba(248, 250, 252, 0.9)';
  ctx.beginPath();
  ctx.moveTo(makerX - 24, makerY + 12);
  ctx.lineTo(makerX - 8, makerY - 12);
  ctx.lineTo(makerX + 6, makerY - 12);
  ctx.lineTo(makerX - 10, makerY + 12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(makerX + 4, makerY + 12);
  ctx.lineTo(makerX + 20, makerY - 12);
  ctx.lineTo(makerX + 30, makerY - 12);
  ctx.lineTo(makerX + 14, makerY + 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Official / Keeper chest badge or crisp sponsor wordmark
  if (number <= 0) {
    // Match official chest pocket & embroidered referee badge
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(frontX - 84, 228, 68, 84);
    ctx.strokeStyle = kit.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(frontX - 84, 228, 68, 84);
    ctx.fillStyle = kit.accent;
    ctx.font = '800 18px "Consolas", "Roboto Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VAR', frontX - 50, 270);
  } else {
    // Crisp broadcast-style sponsor mark on front chest
    const chestTone = isLightBg ? 'rgba(15, 23, 42, 0.86)' : 'rgba(255, 255, 255, 0.92)';
    const subTone = isLightBg ? 'rgba(15, 23, 42, 0.56)' : 'rgba(255, 255, 255, 0.65)';
    ctx.save();
    ctx.fillStyle = chestTone;
    ctx.font = '900 54px "Inter", "Arial Narrow", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isKeeper ? 'GLOVEX' : 'APEX', frontX, 426);
    ctx.fillStyle = subTone;
    ctx.fillRect(frontX - 96, 464, 192, 6);
    if (isKeeper) {
      ctx.fillStyle = kit.accent;
      ctx.fillRect(frontX - 78, 478, 156, 12);
    }
    ctx.restore();
  }

  // Subtle nape tab below back collar
  const backX = W * 0.75;
  ctx.fillStyle = kit.accent;
  ctx.fillRect(backX - 38, 94, 76, 14);

  // Back Squad Number (centered at x = 768)
  if (number > 0) {
    const numColor = isLightBg
      ? '#0f172a'
      : getRelativeLuminance(kit.accent) > 0.45
        ? '#ffffff'
        : '#f8fafc';
    const outlineColor = isLightBg ? '#ffffff' : '#090d16';

    ctx.save();
    // Subtle drop shadow for depth under stadium floodlights
    ctx.font = '900 370px "Arial Narrow", "Roboto Condensed", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 28;
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.strokeText(String(number), backX + 4, 488);

    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 24;
    ctx.strokeText(String(number), backX, 480);
    ctx.fillStyle = numColor;
    ctx.fillText(String(number), backX, 480);

    // Subtle Premier League name bar above number
    ctx.fillStyle = numColor;
    ctx.fillRect(backX - 112, 206, 224, 30);
    ctx.fillStyle = isLightBg ? 'rgba(255,255,255,0.55)' : 'rgba(15,23,42,0.45)';
    ctx.fillRect(backX - 96, 217, 192, 8);
    ctx.restore();
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Shared procedural 512x512 woven athletic polyester normal map for jersey close-ups.
 */
export function createJerseyNormalMap(): THREE.CanvasTexture {
  const key = 'jersey_woven_normal_512_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Build smooth wrapping cloth-fold heightfield (armpits, waist bunching, shoulder blades)
  const sampleFoldHeight = (u: number, v: number): number => {
    const distWrap = (a: number, b: number) => {
      let d = Math.abs(a - b);
      if (d > 0.5) d = 1 - d;
      return d;
    };
    let h = 0;

    // Armpit radiating diagonal tension creases (left u=0.5, right u=0/1)
    for (const ax of [0.0, 0.5]) {
      const du = distWrap(u, ax);
      if (du < 0.22 && v > 0.08 && v < 0.62) {
        const dv = v - 0.24;
        const env = Math.exp(-Math.pow(du / 0.13, 2)) * Math.exp(-Math.pow(dv / 0.17, 2));
        const angle = Math.atan2(dv, du + 0.02);
        h += Math.sin(angle * 7.5 + du * 18.0) * env * 0.42;
      }
    }

    // Subtle waist tuck / bunching creases near lower hem (v ~ 0.68..0.96)
    if (v > 0.64) {
      const wEnv = Math.exp(-Math.pow((v - 0.84) / 0.14, 2));
      const waveA = Math.sin(v * 52.0 + Math.sin(u * Math.PI * 6.0) * 1.45);
      const waveB = Math.sin(v * 34.0 - u * Math.PI * 8.0) * 0.45;
      h += (waveA + waveB) * wEnv * 0.24;
    }

    // Subtle shoulder-blade & chest tension ripples
    const backDist = distWrap(u, 0.75);
    const frontDist = distWrap(u, 0.25);
    const shoulderEnv =
      (Math.exp(-Math.pow((backDist - 0.075) / 0.065, 2)) +
        Math.exp(-Math.pow((frontDist - 0.07) / 0.065, 2)) * 0.55) *
      Math.exp(-Math.pow((v - 0.26) / 0.14, 2));
    h += Math.sin(u * Math.PI * 16.0 + v * 28.0) * shoulderEnv * 0.2;

    // Gentle vertical drape ripples down mid-torso
    const midEnv = Math.exp(-Math.pow((v - 0.54) / 0.26, 2));
    h += (valueNoise2d(u * 12.0, v * 8.0) - 0.5) * midEnv * 0.34;

    return h;
  };

  const heights = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      heights[y * S + x] = sampleFoldHeight(x / S, v);
    }
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;

  for (let y = 0; y < S; y++) {
    const yUp = Math.max(0, y - 1);
    const yDn = Math.min(S - 1, y + 1);
    for (let x = 0; x < S; x++) {
      const xLt = (x - 1 + S) % S;
      const xRt = (x + 1) % S;

      // Finite-difference slope from cloth crease heightfield
      const dfx = (heights[y * S + xRt] - heights[y * S + xLt]) * 2.15;
      const dfy = (heights[yDn * S + x] - heights[yUp * S + x]) * 2.15;

      // Interlocking knit / pique micro-weave pattern
      const wx = Math.sin(x * 1.15) * Math.cos((y + (x & 3)) * 1.15);
      const rib = Math.sin(y * 0.78) * 0.25;
      // Subtle stitched horizontal seam ridges near collar & waist hem
      const seamH =
        y < 46 || y > S - 22
          ? Math.sin(y * 2.2) * 0.5
          : Math.abs(y - 60) < 2 || Math.abs(y - (S - 20)) < 2
            ? 0.9
            : 0;
      const seamV =
        Math.abs(x - 22) < 2 ||
        Math.abs(x - (S - 22)) < 2 ||
        Math.abs(x - (S * 0.5 - 22)) < 2 ||
        Math.abs(x - (S * 0.5 + 22)) < 2
          ? 0.75
          : 0;

      const nx = wx * 0.28 + seamV * 0.48 - dfx;
      const ny = rib * 0.28 + seamH * 0.52 - dfy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;

      const idx = (y * S + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Shared 512x512 jersey roughness map with subtle match-worn sweat sheen variation.
 */
export function createJerseyRoughnessMap(): THREE.CanvasTexture {
  const key = 'jersey_roughness_512_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Base matte athletic polyester (~0.82 roughness)
  ctx.fillStyle = 'rgb(209, 209, 209)';
  ctx.fillRect(0, 0, S, S);

  // Subtle weave roughness micro-contrast
  ctx.fillStyle = 'rgba(235, 235, 235, 0.35)';
  for (let y = 0; y < S; y += 4) {
    ctx.fillRect(0, y, S, 1);
  }

  // Damp sweat zones catch tighter floodlight specular highlights
  const paintWetSpot = (cx: number, cy: number, rx: number, ry: number, darkness: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    g.addColorStop(0, `rgba(115, 115, 115, ${darkness})`);
    g.addColorStop(0.6, `rgba(145, 145, 145, ${darkness * 0.45})`);
    g.addColorStop(1, 'rgba(209, 209, 209, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  paintWetSpot(S * 0.25, 195, 68, 92, 0.65); // Chest center
  paintWetSpot(S * 0.75, 180, 86, 112, 0.8); // Upper back spine
  paintWetSpot(S * 0.5, 130, 44, 88, 0.7); // Left underarm
  paintWetSpot(0, 130, 44, 88, 0.7); // Right underarm
  paintWetSpot(S, 130, 44, 88, 0.7); // Right underarm wrap
  paintWetSpot(S * 0.25, 380, 56, 44, 0.34); // Lower front waist moisture
  paintWetSpot(S * 0.75, 385, 62, 46, 0.4); // Lower back waist moisture

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * High-grip dimpled latex goalkeeper glove texture (256x256).
 */
export function createGoalkeeperGloveTexture(
  gloveColor: string,
  accentColor: string
): THREE.CanvasTexture {
  const key = `gk_glove_${gloveColor}_${accentColor}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.fillStyle = gloveColor;
  ctx.fillRect(0, 0, S, S);

  // Embossed micro-hex / dot latex grip texture
  const isLight = getRelativeLuminance(gloveColor) > 0.5;
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.12)';
  for (let y = 8; y < S; y += 12) {
    const off = ((y / 12) % 2) * 6;
    for (let x = 8; x < S; x += 12) {
      ctx.beginPath();
      ctx.arc(x + off, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Ergonomic palm flex creases
  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.25)' : 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(20, S * 0.42);
  ctx.quadraticCurveTo(S * 0.5, S * 0.5, S - 20, S * 0.42);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(26, S * 0.68);
  ctx.quadraticCurveTo(S * 0.5, S * 0.62, S - 26, S * 0.68);
  ctx.stroke();

  // Wrist strap & accent trim
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, S - 36, S, 18);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, S - 20, S - 20);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 4);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Illuminated perimeter LED stadium ad board graphic.
 */
export function createLedBoardTexture(homeCode: string, awayCode: string): THREE.CanvasTexture {
  const key = `led_board_${homeCode}_${awayCode}_v2`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 128;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Deep high-contrast LED cabinet gradient
  const bg = ctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0, '#040914');
  bg.addColorStop(0.18, '#0b1e3d');
  bg.addColorStop(0.36, '#051022');
  bg.addColorStop(0.55, '#0e1938');
  bg.addColorStop(0.75, '#06182c');
  bg.addColorStop(0.9, '#121b36');
  bg.addColorStop(1, '#040914');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Diagonal broadcast energy chevrons across the full ribbon
  for (let x = -40; x < W + 80; x += 128) {
    ctx.fillStyle = x % 256 === 0 ? 'rgba(0, 229, 255, 0.18)' : 'rgba(16, 185, 129, 0.12)';
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + 34, 8);
    ctx.lineTo(x + 4, H - 8);
    ctx.lineTo(x - 30, H - 8);
    ctx.closePath();
    ctx.fill();
  }

  // Top & bottom crisp LED border rails
  ctx.fillStyle = '#00e5ff';
  ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, H - 6, W, 6);

  // Bright panel divider accents
  const drawDivider = (dx: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(dx, 14, 6, H - 28);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(dx + 10, 28, 2, H - 56);
  };

  ctx.textBaseline = 'middle';

  // Panel 1: Matchup Callout
  ctx.font = '900 44px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(homeCode, 54, H * 0.52);
  ctx.font = '700 26px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('VS', 176, H * 0.52);
  ctx.font = '900 44px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(awayCode, 234, H * 0.52);

  drawDivider(390, '#00e5ff');

  // Panel 2: Stockley Park VAR Brand
  ctx.fillStyle = 'rgba(0, 229, 255, 0.14)';
  ctx.fillRect(422, 18, 492, H - 36);
  ctx.font = '900 38px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#00e5ff';
  ctx.fillText('STOCKLEY PARK  //  VAR', 452, H * 0.52);

  drawDivider(944, '#f59e0b');

  // Panel 3: Premier Broadcast Graphics
  ctx.font = '800 34px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('MATCHDAY LIVE', 986, H * 0.52);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(1284, 48, 12, 32);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(1304, 38, 12, 52);
  ctx.fillStyle = '#00e5ff';
  ctx.fillRect(1324, 54, 12, 20);

  drawDivider(1372, '#10b981');

  // Panel 4: SAOT / GLT Precision Badge
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.fillRect(1404, 18, 594, H - 36);
  ctx.font = '800 36px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#34d399';
  ctx.fillText('SAOT 3D  ·  50 FPS  ·  GLT', 1442, H * 0.52);

  // Subtle horizontal LED diode scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  for (let y = 0; y < H; y += 4) {
    ctx.fillRect(0, y, W, 1);
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Supporter hanging tier banner texture draped along the mid-tier fascia lip.
 */
export function createTierBannerTexture(
  label: string,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `tier_banner_${label}_${primaryHex}_${secondaryHex}_${accentHex}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 128;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Main cloth fill
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, W, H);

  // Bold vertical/diagonal supporter stripes on the edges
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, 0, 56, H);
  ctx.fillRect(W - 56, 0, 56, H);
  ctx.fillRect(0, 0, W, 14);
  ctx.fillRect(0, H - 14, W, 14);

  // Accent diamond chevrons
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(72, H * 0.5);
  ctx.lineTo(94, H * 0.28);
  ctx.lineTo(116, H * 0.5);
  ctx.lineTo(94, H * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W - 72, H * 0.5);
  ctx.lineTo(W - 94, H * 0.28);
  ctx.lineTo(W - 116, H * 0.5);
  ctx.lineTo(W - 94, H * 0.72);
  ctx.closePath();
  ctx.fill();

  // Crisp banner slogan typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 34px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = secondaryHex === primaryHex ? '#ffffff' : '#f8fafc';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.fillText(label.toUpperCase(), W * 0.5, H * 0.52);

  // Subtle fabric weave grain
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let y = 0; y < H; y += 3) {
    ctx.fillRect(0, y, W, 1);
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 4);
  textureCache.set(key, tex);
  return tex;
}

/**
 * High-resolution 512x512 repeatable diamond-mesh goal net texture with braided twine
 * shading, knotted intersections, and crisp alpha transparency.
 */
export function createGoalNetTexture(): THREE.CanvasTexture {
  const key = 'goal_net_diamond_512_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.clearRect(0, 0, S, S);
  const step = 64;

  // Soft dark backing cord shadow for depth against bright pitch & floodlights
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.lineWidth = 10.5;
  for (let i = -S; i <= S * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, S);
    ctx.lineTo(i + S, 0);
    ctx.stroke();
  }

  // Primary braided polypropylene twine body
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.94)';
  ctx.lineWidth = 7.2;
  for (let i = -S; i <= S * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, S);
    ctx.lineTo(i + S, 0);
    ctx.stroke();
  }

  // Subtle braided highlight twist along diagonal strands
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 2.8;
  ctx.setLineDash([7, 5]);
  for (let i = -S; i <= S * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, -1);
    ctx.lineTo(i + S, S - 1);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, S - 1);
    ctx.lineTo(i + S, -1);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Knotted diamond intersections where cords cross
  const halfStep = step * 0.5;
  for (let y = 0; y <= S; y += halfStep) {
    const isOffsetRow = (Math.round(y / halfStep) & 1) === 1;
    const xStart = isOffsetRow ? halfStep : 0;
    for (let x = xStart; x <= S; x += step) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y + 1, 6.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(248, 250, 252, 0.98)';
      ctx.beginPath();
      ctx.arc(x, y, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 3.6);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tangent-space normal map (2048x1024, NoColorSpace) with crisp mowed stripe
 * directionality, grass blade/clump micro-ridges, cleat scuff depressions,
 * and subtly compressed chalk markings.
 */
export function createPitchNormalTexture(): THREE.CanvasTexture {
  const key = 'pitch_normal_2048x1024_v4';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 1024;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const chalkMask = getPitchChalkMask();
  const heights = new Float32Array(W * H);
  const stripeCountX = 20;

  for (let py = 0; py < H; py++) {
    const rowOff = py * W;
    const worldZ = (py / H - 0.5) * PITCH.WIDTH;

    for (let px = 0; px < W; px++) {
      const xNorm = px / W;
      const worldX = (xNorm - 0.5) * PITCH.LENGTH;
      const stripePos = xNorm * stripeCountX;
      const stripeFrac = stripePos - Math.floor(stripePos);

      const nBroad = valueNoise2d(worldX * 0.21, worldZ * 0.21);
      const nClump = valueNoise2d(worldX * 1.18 + 13.7, worldZ * 1.18 + 7.3);
      const nMicroClump = valueNoise2d(worldX * 3.2 - 5.4, worldZ * 3.2 + 11.8);
      const nBlade = fastHash2d(px, py >> 1);
      const nFine = fastHash2d(px + 511, py + 239);
      const nFlake = fastHash2d(px * 2 + 107, py * 2 + 313);

      const bladeRidge =
        Math.sin(px * 1.28 + nClump * 4.6) * 0.38 +
        Math.cos(py * 1.52 + nFine * 2.4) * 0.32;

      let h =
        nFine * 0.54 +
        nBlade * 0.30 +
        nMicroClump * 0.26 +
        nClump * 0.38 +
        bladeRidge * 0.44;

      // Subtle mower roller overlap seam & parallel wheel-track depressions
      const { rollerSeam, wheelTrack } = sampleMowerTrack(stripeFrac);
      if (rollerSeam > 0) {
        h -= rollerSeam * 0.28;
      }
      if (wheelTrack > 0) {
        h -= wheelTrack * 0.34;
      }

      const { scuffDepth } = samplePitchWear(worldX, worldZ, nClump, nBroad);
      if (scuffDepth > 0) {
        h -= scuffDepth * 0.88;
      }

      // Painted chalk sits slightly flattened on top of turf blades with gritty flaking pits
      const chalkRaw = chalkMask[rowOff + px] / 255;
      if (chalkRaw > 0.05) {
        const flakePit = nFlake < 0.13 ? -0.18 : 0.0;
        const chalkH = 0.66 + (nFine - 0.5) * 0.26 + flakePit;
        h = h * (1 - chalkRaw * 0.54) + chalkH * (chalkRaw * 0.54);
      }

      heights[rowOff + px] = h;
    }
  }

  const img = ctx.createImageData(W, H);
  const data = img.data;
  const stripeCountZ = 14;
  const microStrength = 1.32;

  for (let py = 0; py < H; py++) {
    const zNorm = py / H;
    const worldZ = (zNorm - 0.5) * PITCH.WIDTH;
    const absZ = Math.abs(worldZ);
    const zBand = Math.floor(zNorm * stripeCountZ) % 2;
    const rowOff = py * W;
    const pyUp = py > 0 ? py - 1 : py;
    const pyDn = py < H - 1 ? py + 1 : py;

    for (let px = 0; px < W; px++) {
      const xNorm = px / W;
      const worldX = (xNorm - 0.5) * PITCH.LENGTH;
      const absX = Math.abs(worldX);
      const stripePos = xNorm * stripeCountX;
      const xBand = Math.floor(stripePos) % 2;
      const stripeFrac = stripePos - Math.floor(stripePos);

      const pxL = px > 0 ? px - 1 : px;
      const pxR = px < W - 1 ? px + 1 : px;

      const hL = heights[rowOff + pxL];
      const hR = heights[rowOff + pxR];
      const hUp = heights[pyUp * W + px];
      const hDn = heights[pyDn * W + px];

      // Flatten grass blade relief inside heavily worn goalmouth, penalty spot & corner regions
      const goalMouthDist = Math.hypot((absX - 50.85) * 0.7, absZ * 0.42);
      const penSpotDist = Math.hypot(absX - PITCH.RIGHT_PENALTY_SPOT_X, absZ);
      const cornerDist = Math.hypot(absX - 51.85, absZ - 33.35);
      let wearFlatten = goalMouthDist < 3.6 ? 1 - (1 - goalMouthDist / 3.6) * 0.5 : 1.0;
      if (penSpotDist < 1.45) {
        wearFlatten = Math.min(wearFlatten, 1 - (1 - penSpotDist / 1.45) * 0.36);
      }
      if (cornerDist < 1.7) {
        wearFlatten = Math.min(wearFlatten, 1 - (1 - cornerDist / 1.7) * 0.28);
      }

      // Smoothly transition roller lean across stripe boundary
      const edgeBlend = Math.min(1, Math.min(stripeFrac, 1 - stripeFrac) / 0.028);
      const dirSign = xBand === 0 ? 1 : -1;
      const mowBiasX = dirSign * 0.22 * edgeBlend * wearFlatten;
      const mowBiasY = (zBand === 0 ? 0.06 : -0.06) * wearFlatten;

      let nx = (hL - hR) * microStrength * wearFlatten + mowBiasX;
      let ny = (hDn - hUp) * microStrength * wearFlatten + mowBiasY;
      let nz = 1.0;

      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (rowOff + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 16);
  textureCache.set(key, tex);
  return tex;
}

interface JumbotronStatusStyle {
  label: string;
  bgStart: string;
  bgEnd: string;
  border: string;
  text: string;
}

function getJumbotronStatusStyle(status: JumbotronStatus): JumbotronStatusStyle {
  switch (status) {
    case 'VAR_CHECKING':
      return {
        label: 'VAR CHECKING...',
        bgStart: '#3b0764',
        bgEnd: '#0e7490',
        border: '#00e5ff',
        text: '#ffffff',
      };
    case 'OFR_REVIEW':
      return {
        label: 'ON-FIELD REVIEW',
        bgStart: '#b45309',
        bgEnd: '#f59e0b',
        border: '#fde047',
        text: '#06080d',
      };
    case 'GOAL_AWARDED':
      return {
        label: 'GOAL AWARDED',
        bgStart: '#047857',
        bgEnd: '#10b981',
        border: '#6ee7b7',
        text: '#04120c',
      };
    case 'GOAL_DISALLOWED':
      return {
        label: 'GOAL DISALLOWED',
        bgStart: '#9f1239',
        bgEnd: '#ff2e4c',
        border: '#fda4af',
        text: '#ffffff',
      };
    case 'PENALTY':
      return {
        label: 'PENALTY',
        bgStart: '#c2410c',
        bgEnd: '#ff2e4c',
        border: '#ffb300',
        text: '#ffffff',
      };
    case 'NO_PENALTY':
      return {
        label: 'NO PENALTY',
        bgStart: '#0369a1',
        bgEnd: '#00e5ff',
        border: '#bae6fd',
        text: '#04101c',
      };
    case 'RED_CARD':
      return {
        label: 'RED CARD',
        bgStart: '#7f1d1d',
        bgEnd: '#dc2626',
        border: '#fca5a5',
        text: '#ffffff',
      };
    case 'YELLOW_CARD':
      return {
        label: 'YELLOW CARD',
        bgStart: '#a16207',
        bgEnd: '#facc15',
        border: '#fef08a',
        text: '#090d16',
      };
  }
}

/**
 * Live illuminated Stadium Jumbotron LED scoreboard texture (1024x512).
 */
export function createJumbotronTexture(
  homeCode: string,
  awayCode: string,
  homeScore: number,
  awayScore: number,
  minute: string,
  status: JumbotronStatus,
  headline: string,
  homeColor = '#00e5ff',
  awayColor = '#ff2e4c'
): THREE.CanvasTexture {
  const key = `jumbotron_${homeCode}_${awayCode}_${homeScore}_${awayScore}_${minute}_${status}_${headline}_${homeColor}_${awayColor}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 512;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const style = getJumbotronStatusStyle(status);

  // LED cabinet deep backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#050811');
  bg.addColorStop(0.5, '#0b1324');
  bg.addColorStop(1, '#060913');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Outer perimeter accent frame
  ctx.strokeStyle = style.border;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Top Scoreboard Header Bar
  ctx.fillStyle = '#0d1527';
  ctx.fillRect(24, 24, W - 48, 152);
  ctx.strokeStyle = '#1f2b3e';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, W - 48, 152);

  // Home color swatch & code
  ctx.fillStyle = homeColor;
  ctx.fillRect(36, 36, 20, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 84px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(homeCode.toUpperCase(), 76, 102);

  // Away color swatch & code
  ctx.fillStyle = awayColor;
  ctx.fillRect(W - 56, 36, 20, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'right';
  ctx.fillText(awayCode.toUpperCase(), W - 76, 102);

  // Center Score & Minute Module
  ctx.fillStyle = '#06080d';
  ctx.fillRect(W * 0.5 - 160, 34, 320, 132);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(W * 0.5 - 160, 34, 320, 132);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 88px "Consolas", "Roboto Mono", monospace';
  ctx.fillText(`${homeScore} - ${awayScore}`, W * 0.5, 92);

  ctx.fillStyle = '#00e5ff';
  ctx.font = '800 32px "Consolas", "Roboto Mono", monospace';
  ctx.fillText(`${minute}  •  LIVE VOR`, W * 0.5, 146);

  // Center Hero Status Banner
  const bannerY = 198;
  const bannerH = 166;
  const bannerGrad = ctx.createLinearGradient(32, bannerY, W - 32, bannerY + bannerH);
  bannerGrad.addColorStop(0, style.bgStart);
  bannerGrad.addColorStop(0.5, style.bgEnd);
  bannerGrad.addColorStop(1, style.bgStart);
  ctx.fillStyle = bannerGrad;
  ctx.fillRect(24, bannerY, W - 48, bannerH);

  // Diagonal broadcast energy chevrons inside banner
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let x = 24; x < W - 48; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, bannerY);
    ctx.lineTo(x + 36, bannerY);
    ctx.lineTo(x - 10, bannerY + bannerH);
    ctx.lineTo(x - 46, bannerY + bannerH);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = style.border;
  ctx.lineWidth = 5;
  ctx.strokeRect(24, bannerY, W - 48, bannerH);

  ctx.fillStyle = style.text;
  ctx.font = '900 74px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(style.label, W * 0.5, bannerY + bannerH * 0.52);

  // Bottom Headline Ticker Strip
  ctx.fillStyle = '#070b15';
  ctx.fillRect(24, 384, W - 48, 102);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 384, W - 48, 102);

  ctx.fillStyle = '#00e5ff';
  ctx.fillRect(36, 400, 178, 70);
  ctx.fillStyle = '#06080d';
  ctx.font = '900 26px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText('STOCKLEY VAR', 125, 436);

  const cleanHeadline = headline.trim().toUpperCase();
  const clippedHeadline =
    cleanHeadline.length > 44 ? `${cleanHeadline.slice(0, 41)}...` : cleanHeadline;
  const headlineSize = clippedHeadline.length > 30 ? 28 : 34;
  ctx.fillStyle = '#f1f5f9';
  ctx.textAlign = 'left';
  ctx.font = `800 ${headlineSize}px "Inter", "Segoe UI", Arial, sans-serif`;
  ctx.fillText(clippedHeadline, 236, 436);

  // Subtle LED matrix scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let y = 0; y < H; y += 4) {
    ctx.fillRect(0, y, W, 1);
  }
  for (let x = 0; x < W; x += 6) {
    ctx.fillRect(x, 0, 1, H);
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Pitchside RRA (Referee Review Area) Monitor Screen texture (512x288).
 */
export function createRraMonitorTexture(
  status: JumbotronStatus,
  homeCode: string,
  awayCode: string
): THREE.CanvasTexture {
  const key = `rra_monitor_${status}_${homeCode}_${awayCode}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 288;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const style = getJumbotronStatusStyle(status);

  ctx.fillStyle = '#050811';
  ctx.fillRect(0, 0, W, H);

  // Broadcast viewfinder corner brackets
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 4;
  const bLen = 28;
  const pad = 14;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(pad, pad + bLen);
  ctx.lineTo(pad, pad);
  ctx.lineTo(pad + bLen, pad);
  ctx.stroke();
  // Top-right
  ctx.beginPath();
  ctx.moveTo(W - pad - bLen, pad);
  ctx.lineTo(W - pad, pad);
  ctx.lineTo(W - pad, pad + bLen);
  ctx.stroke();
  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(pad, H - pad - bLen);
  ctx.lineTo(pad, H - pad);
  ctx.lineTo(pad + bLen, H - pad);
  ctx.stroke();
  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(W - pad - bLen, H - pad);
  ctx.lineTo(W - pad, H - pad);
  ctx.lineTo(W - pad, H - pad - bLen);
  ctx.stroke();

  // Header
  ctx.fillStyle = '#0d1527';
  ctx.fillRect(24, 24, W - 48, 46);
  ctx.fillStyle = '#00e5ff';
  ctx.font = '900 22px "Consolas", "Roboto Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('RRA MONITOR', 38, 48);
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'right';
  ctx.fillText(`${homeCode} v ${awayCode}`, W - 38, 48);

  // Status Box
  ctx.fillStyle = style.bgEnd;
  ctx.fillRect(28, 92, W - 56, 114);
  ctx.strokeStyle = style.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 92, W - 56, 114);

  ctx.fillStyle = style.text;
  ctx.textAlign = 'center';
  ctx.font = '900 38px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(style.label, W * 0.5, 150);

  // Footer
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 18px "Consolas", "Roboto Mono", monospace';
  ctx.fillText('REFEREE REVIEW AREA // VOR LIVE', W * 0.5, 244);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 4);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Crisp front-right shorts squad number badge texture (128x128).
 */
export function createShortsNumberTexture(
  shortsColor: string,
  accentColor: string,
  number: number
): THREE.CanvasTexture {
  const key = `shorts_num_${shortsColor}_${accentColor}_${number}_v2`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.fillStyle = shortsColor;
  ctx.fillRect(0, 0, S, S);

  const isLight = getRelativeLuminance(shortsColor) > 0.52;

  // Subtle woven athletic fabric grain
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(0, 0, 0, 0.1)';
  for (let y = 0; y < S; y += 8) {
    ctx.fillRect(0, y, S, 2);
  }
  ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.04)';
  for (let x = 0; x < S; x += 10) {
    ctx.fillRect(x, 0, 2, S);
  }

  // Shorts hem accent trim & double-stitched seam
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, S - 28, S, 28);
  ctx.save();
  ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(0, S - 36);
  ctx.lineTo(S, S - 36);
  ctx.stroke();
  ctx.restore();

  if (number > 0) {
    const fill = isLight ? '#0f172a' : '#f8fafc';
    const stroke = isLight ? '#ffffff' : '#090d16';

    ctx.font = '900 136px "Arial Narrow", "Roboto Condensed", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = stroke;
    ctx.strokeText(String(number), S * 0.5, S * 0.45);
    ctx.fillStyle = fill;
    ctx.fillText(String(number), S * 0.5, S * 0.45);
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 4);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Soft radial mist/dust mote sprite texture (64x64).
 */
export function createSoftGlowSpriteTexture(): THREE.CanvasTexture {
  const key = 'soft_glow_sprite_64_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 64;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const grad = ctx.createRadialGradient(S * 0.5, S * 0.5, 1, S * 0.5, S * 0.5, S * 0.5);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(220, 238, 255, 0.55)');
  grad.addColorStop(1, 'rgba(200, 225, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 2);
  textureCache.set(key, tex);
  return tex;
}

/**
 * 4-point starburst DSLR camera flash sprite texture (128x128).
 */
export function createCameraFlashSpriteTexture(): THREE.CanvasTexture {
  const key = 'camera_flash_sprite_128_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 128;
  const C = S * 0.5;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.clearRect(0, 0, S, S);

  // Core halo
  const halo = ctx.createRadialGradient(C, C, 1, C, C, C);
  halo.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  halo.addColorStop(0.22, 'rgba(224, 242, 254, 0.85)');
  halo.addColorStop(0.55, 'rgba(186, 230, 253, 0.22)');
  halo.addColorStop(1, 'rgba(186, 230, 253, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, S, S);

  // Horizontal & vertical lens star spikes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  const hGrad = ctx.createLinearGradient(0, C, S, C);
  hGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
  hGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, C - 3, S, 6);

  const vGrad = ctx.createLinearGradient(C, 0, C, S);
  vGrad.addColorStop(0, 'rgba(255,255,255,0)');
  vGrad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
  vGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(C - 3, 0, 6, S);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 2);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Horizontal anamorphic lens flare gradient bar (256x64) for stadium floodlights.
 */
export function createAnamorphicFlareTexture(): THREE.CanvasTexture {
  const key = 'anamorphic_flare_256x64_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 64;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.clearRect(0, 0, W, H);
  const img = ctx.createImageData(W, H);
  const data = img.data;

  for (let py = 0; py < H; py++) {
    const dy = (py / (H - 1)) * 2 - 1; // -1..1
    const vFalloff = Math.exp(-dy * dy * 4.5);
    for (let px = 0; px < W; px++) {
      const dx = (px / (W - 1)) * 2 - 1; // -1..1
      const hFalloff = Math.exp(-dx * dx * 3.8);
      const core = Math.exp(-(dx * dx * 18 + dy * dy * 10));
      const alpha = Math.min(1, vFalloff * hFalloff * 0.85 + core * 0.7);
      const idx = (py * W + px) * 4;
      data[idx] = Math.round(140 + core * 115);
      data[idx + 1] = Math.round(220 + core * 35);
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 2);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Soft dark radial contact shadow disc (128x128) for player boots & root grounding.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact_shadow_128_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 128;
  const C = S * 0.5;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 2);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.clearRect(0, 0, S, S);
  const grad = ctx.createRadialGradient(C, C, 2, C, C, C);
  grad.addColorStop(0.0, 'rgba(4, 7, 13, 0.78)');
  grad.addColorStop(0.32, 'rgba(4, 7, 13, 0.56)');
  grad.addColorStop(0.68, 'rgba(4, 7, 13, 0.22)');
  grad.addColorStop(1.0, 'rgba(4, 7, 13, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 2);
  textureCache.set(key, tex);
  return tex;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Crisp Hawk-Eye Goal-Line Technology (GLT) 3D floating readout badge (512x160).
 * Displays e.g. "NO GOAL · -2.8 mm" or "GOAL · +1.6 mm".
 */
export function createGltBadgeTexture(
  headline: string,
  isGoal: boolean
): THREE.CanvasTexture {
  const key = `glt_badge_${headline}_${isGoal ? 1 : 0}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 160;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.clearRect(0, 0, W, H);

  const accent = isGoal ? '#10b981' : '#ff2e4c';
  const accentSoft = isGoal ? 'rgba(16, 185, 129, 0.22)' : 'rgba(255, 46, 76, 0.24)';
  const tagText = isGoal ? 'HAWK-EYE GLT // BALL CROSSED' : 'HAWK-EYE GLT // NOT CROSSED';

  // Outer card background
  ctx.save();
  drawRoundedRectPath(ctx, 6, 6, W - 12, H - 12, 18);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, 'rgba(6, 10, 20, 0.96)');
  bg.addColorStop(1, 'rgba(11, 20, 38, 0.96)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.clip();

  // Left vertical accent pill
  ctx.fillStyle = accent;
  ctx.fillRect(6, 6, 12, H - 12);

  // Subtle top header glow bar
  ctx.fillStyle = accentSoft;
  ctx.fillRect(18, 6, W - 24, 48);

  // Mini Hawk-Eye ball vs goal-line diagram inside left medallion
  const diaCx = 68;
  const diaCy = 86;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
  ctx.beginPath();
  ctx.arc(diaCx, diaCy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Vertical goal line inside diagram
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(diaCx - 6, diaCy - 26);
  ctx.lineTo(diaCx - 6, diaCy + 26);
  ctx.stroke();

  // Ball sphere relative to goal line
  const ballOffset = isGoal ? 11 : -4;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(diaCx + ballOffset, diaCy, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top telemetry tag
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#00e5ff';
  ctx.font = '800 18px "Consolas", "Roboto Mono", monospace';
  ctx.fillText(tagText, 118, 32);

  // Main headline ("NO GOAL · -2.8 mm" / "GOAL · +1.6 mm")
  const text = headline.trim() || (isGoal ? 'GOAL' : 'NO GOAL');
  let fontSize = 40;
  if (text.length > 22) fontSize = 28;
  else if (text.length > 16) fontSize = 33;

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${fontSize}px "Inter", "Segoe UI", Arial, sans-serif`;
  ctx.fillText(text, 118, 96);

  // Bottom verification subline
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 15px "Consolas", "Roboto Mono", monospace';
  ctx.fillText('3D MILLIMETRE CALIBRATION VERIFIED', 118, 134);

  ctx.restore();

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 4);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Seamless 512x512 dark cooler artificial 3G/4G perimeter run-off turf texture.
 * Distinct shorter pile and rubber crumb infill speckle so it separates cleanly from
 * the natural ryegrass playing surface.
 */
export function createRunoffTurfTexture(): THREE.CanvasTexture {
  const key = 'runoff_turf_512_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;

  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      // Seamless periodic noise via trigonometric wrap coordinates
      const u = (px / S) * Math.PI * 2;
      const v = (py / S) * Math.PI * 2;
      const nMacro =
        Math.sin(u * 2 + Math.cos(v * 2)) * 0.25 +
        Math.cos(v * 3 - Math.sin(u * 2)) * 0.2 +
        0.5;
      const nFine = fastHash2d(px + 97, py + 211);
      const nCrumb = fastHash2d(px * 3 + 17, py * 3 + 53);

      // Cooler, slightly darker synthetic olive-slate turf (#263a26 .. #324930)
      let r = 40 + (nMacro - 0.5) * 8 + (nFine - 0.5) * 16;
      let g = 61 + (nMacro - 0.5) * 11 + (nFine - 0.5) * 18;
      let b = 39 + (nMacro - 0.5) * 7 + (nFine - 0.5) * 13;

      // Subtle black rubber infill crumb specks typical of artificial perimeter turf
      if (nCrumb < 0.085) {
        r *= 0.62;
        g *= 0.64;
        b *= 0.66;
      }

      // Faint synthetic seam stitch every 256px
      if (px % 256 === 0 || px % 256 === 1) {
        r -= 6;
        g -= 8;
        b -= 5;
      }

      const idx = (py * S + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 11);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Matching 512x512 roughness map for synthetic run-off turf (uniformly shorter matte pile).
 */
export function createRunoffTurfRoughnessTexture(): THREE.CanvasTexture {
  const key = 'runoff_turf_rough_512_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const nFine = fastHash2d(px + 97, py + 211);
      const nCrumb = fastHash2d(px * 3 + 17, py * 3 + 53);
      let rough = 204 + (nFine - 0.5) * 32;
      if (nCrumb < 0.085) rough -= 28;
      const v = Math.max(145, Math.min(246, Math.round(rough)));
      const idx = (py * S + px) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 11);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Seamless 512x512 weathered stadium perimeter concrete/tarmac apron texture.
 */
export function createConcreteApronTexture(): THREE.CanvasTexture {
  const key = 'concrete_apron_512_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const u = (px / S) * Math.PI * 2;
      const v = (py / S) * Math.PI * 2;
      const nBroad = Math.sin(u * 2 + 0.6) * Math.cos(v * 2 - 0.4) * 0.5 + 0.5;
      const nGrain = fastHash2d(px + 313, py + 79);
      const nSpeck = fastHash2d(px * 2 + 11, py * 2 + 43);

      let lum = 28 + (nBroad - 0.5) * 9 + (nGrain - 0.5) * 11;
      if (nSpeck > 0.94) lum += 7;
      if (nSpeck < 0.05) lum -= 6;

      // Subtle concrete expansion joint lines
      if (px < 2 || py < 2 || px === 256 || py === 256) {
        lum -= 10;
      }

      const idx = (py * S + px) * 4;
      data[idx] = Math.max(8, Math.min(80, Math.round(lum * 0.92)));
      data[idx + 1] = Math.max(10, Math.min(86, Math.round(lum * 0.98)));
      data[idx + 2] = Math.max(14, Math.min(96, Math.round(lum * 1.12)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 14);
  textureCache.set(key, tex);
  return tex;
}

/**
 * 512x128 recessed concrete drainage channel & slotted cast-iron gutter grate texture.
 */
export function createDrainageGrateTexture(repeatX: number): THREE.CanvasTexture {
  const key = `drainage_grate_512x128_v1_${repeatX}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 128;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Outer weathered concrete curb lips (top & bottom bands)
  ctx.fillStyle = '#474f57';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#3b424a';
  ctx.fillRect(0, 0, W, 24);
  ctx.fillRect(0, H - 24, W, 24);

  // Subtle concrete noise flecks on lips
  for (let i = 0; i < 650; i++) {
    const x = fastHash2d(i * 13, 19) * W;
    const y = fastHash2d(i * 7, 41) < 0.5 ? fastHash2d(i, 23) * 22 : H - fastHash2d(i, 29) * 22;
    const shade = 52 + Math.floor(fastHash2d(i, 61) * 34);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Recessed shadow bevel along curb edges
  ctx.fillStyle = '#181e24';
  ctx.fillRect(0, 22, W, 6);
  ctx.fillRect(0, H - 28, W, 6);

  // Metallic grate deck
  ctx.fillStyle = '#2d353e';
  ctx.fillRect(0, 28, W, H - 56);

  // Crisp slotted drainage openings (two parallel slot banks + center spine)
  const slotWidth = 10;
  const slotPitch = 20;
  for (let x = 6; x < W; x += slotPitch) {
    ctx.fillStyle = '#070a0d';
    ctx.fillRect(x, 34, slotWidth, 24);
    ctx.fillRect(x, 70, slotWidth, 24);

    // Subtle metallic lip catchlight
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(x, 33, slotWidth, 1.5);
    ctx.fillRect(x, 69, slotWidth, 1.5);
  }

  // Section joint seam every 256px
  ctx.fillStyle = '#11161c';
  ctx.fillRect(0, 0, 3, H);
  ctx.fillRect(256, 0, 3, H);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  textureCache.set(key, tex);
  return tex;
}

/**
 * 512x256 woven blue/charcoal synthetic technical area apron texture with crisp
 * off-white/grey border markings and subtle coaches' footfall scuffing.
 */
export function createTechnicalApronTexture(): THREE.CanvasTexture {
  const key = 'technical_apron_512x256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Deep woven charcoal-navy synthetic track base
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1f2d3e');
  grad.addColorStop(0.16, '#233447');
  grad.addColorStop(0.84, '#1d2b3b');
  grad.addColorStop(1, '#182330');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Fine woven diamond/knit tread grain
  ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
  for (let y = 0; y < H; y += 6) {
    const off = (y / 6) % 2 === 0 ? 0 : 3;
    for (let x = off; x < W; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.fillStyle = 'rgba(10, 15, 24, 0.22)';
  for (let y = 2; y < H; y += 6) {
    const off = (y / 6) % 2 === 0 ? 3 : 0;
    for (let x = off; x < W; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Subtle boot scuff wear down the middle pacing lane
  for (let i = 0; i < 28; i++) {
    const sx = 64 + fastHash2d(i * 17, 5) * (W - 128);
    const sy = 56 + fastHash2d(i * 29, 11) * (H - 112);
    const sr = 18 + fastHash2d(i, 47) * 34;
    const scuff = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    scuff.addColorStop(0, 'rgba(148, 163, 184, 0.09)');
    scuff.addColorStop(1, 'rgba(148, 163, 184, 0)');
    ctx.fillStyle = scuff;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * 1.4, sr * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle grey/white outer trim border & dashed pacing ticks
  ctx.strokeStyle = 'rgba(218, 224, 232, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.moveTo(26, H - 28);
  ctx.lineTo(W - 26, H - 28);
  ctx.stroke();
  ctx.setLineDash([]);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// Broadcast Character PBR Maps (Skin, Face, Hair, Stubble, Shorts, Socks, Tape)
// ============================================================================

/**
 * Gently calibrates overly saturated neon, pure-white, or pure-black kit dyes so
 * shirts, shorts, and socks hold fold shading and respond naturally under ACES
 * filmic grading and stadium floodlights.
 */
export function calibrateBroadcastKitColor(hex: string): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);

  // Softly compress ultra-vivid neon saturation toward authentic woven dye range
  if (hsl.s > 0.68) {
    hsl.s = 0.68 + (hsl.s - 0.68) * 0.32;
  }
  // Soften pure blinding whites (~0.90 cap) & pitch blacks (~0.065 floor)
  if (hsl.l > 0.88) {
    hsl.l = 0.88 + (hsl.l - 0.88) * 0.28;
  } else if (hsl.l < 0.065) {
    hsl.l = 0.065 + hsl.l * 0.25;
  }

  // Slight mid-high luminance control so bright reds/yellows/oranges don't clip
  if (hsl.s > 0.52 && hsl.l > 0.48 && hsl.l < 0.8) {
    hsl.l -= (hsl.l - 0.48) * 0.14;
  }

  c.setHSL(hsl.h, Math.min(1, hsl.s), Math.max(0, Math.min(1, hsl.l)));
  return `#${c.getHexString()}`;
}

/**
 * Neutral tintable 256x256 human body skin albedo modulation map (multiplies cleanly
 * onto any player's skinTone hex without grey or orange color cast).
 */
export function createSkinAlbedoMap(): THREE.CanvasTexture {
  const key = 'skin_albedo_mod_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nBroad = valueNoise2d(x * 0.045, y * 0.045) - 0.5;
      const nMid = valueNoise2d(x * 0.14 + 17.3, y * 0.14 + 9.1) - 0.5;
      const nPore = fastHash2d(x + 131, y + 293) - 0.5;
      const poreDim = nPore < -0.4 ? -7.5 : 0;

      // Centered slightly below 255 so highlights stay grounded and pores read clearly
      const luma = 245 + nBroad * 14 + nMid * 9 + nPore * 7 + poreDim;
      // Ultra-gentle capillary micro-warmth (zero color shift across skin tones)
      const warmth = nBroad * 4.5 + nMid * 2.5;
      const idx = (y * S + x) * 4;
      data[idx] = Math.max(204, Math.min(255, Math.round(luma + warmth * 0.6)));
      data[idx + 1] = Math.max(200, Math.min(255, Math.round(luma - warmth * 0.12)));
      data[idx + 2] = Math.max(198, Math.min(255, Math.round(luma - warmth * 0.32)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Neutral tintable 256x256 facial/head skin albedo modulation map tuned to Three.js
 * SphereGeometry UVs (u=0.5 faces +X front face; v=1 top crown, v=0 under chin).
 * Adds soft under-jaw/temple AO darkening and gentle cheek/nose capillary warmth.
 */
export function createHeadSkinAlbedoMap(): THREE.CanvasTexture {
  const key = 'head_skin_albedo_mod_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    const v = 1 - y / S; // Three.js SphereGeometry UV v: 1=top, 0=bottom
    for (let x = 0; x < S; x++) {
      const u = x / S; // u=0.5 -> +X front face
      const nBroad = valueNoise2d(x * 0.055 + 3.2, y * 0.055 + 7.7) - 0.5;
      const nPore = fastHash2d(x + 71, y + 193) - 0.5;

      let luma = 247 + nBroad * 10 + nPore * 6;
      let warm = 0;

      // Soft under-jaw & lower-neck ambient occlusion
      if (v < 0.34) {
        const t = (0.34 - v) / 0.34;
        luma -= t * t * 28;
      }
      // Subtle hairline / crown edge AO darkening
      if (v > 0.68) {
        const t = (v - 0.68) / 0.32;
        luma -= t * 18;
      }
      // Gentle temple side AO darkening flanking the face (u ~ 0.34 and 0.66)
      const templeL = Math.exp(-Math.pow((u - 0.34) / 0.06, 2)) * Math.exp(-Math.pow((v - 0.52) / 0.14, 2));
      const templeR = Math.exp(-Math.pow((u - 0.66) / 0.06, 2)) * Math.exp(-Math.pow((v - 0.52) / 0.14, 2));
      luma -= (templeL + templeR) * 16;

      // Very subtle cheek & nose-bridge dermal blush/warmth (neutral tint safe)
      const cheekL = Math.exp(-Math.pow((u - 0.43) / 0.055, 2)) * Math.exp(-Math.pow((v - 0.45) / 0.065, 2));
      const cheekR = Math.exp(-Math.pow((u - 0.57) / 0.055, 2)) * Math.exp(-Math.pow((v - 0.45) / 0.065, 2));
      const noseW = Math.exp(-Math.pow((u - 0.5) / 0.025, 2)) * Math.exp(-Math.pow((v - 0.48) / 0.06, 2));
      warm = (cheekL + cheekR) * 8.5 + noseW * 6.5;

      // Soft recessed orbital shading around eyes (u ~ 0.445 / 0.555, v ~ 0.505)
      const eyeL = Math.exp(-Math.pow((u - 0.448) / 0.028, 2)) * Math.exp(-Math.pow((v - 0.505) / 0.032, 2));
      const eyeR = Math.exp(-Math.pow((u - 0.552) / 0.028, 2)) * Math.exp(-Math.pow((v - 0.505) / 0.032, 2));
      luma -= (eyeL + eyeR) * 32;

      const idx = (y * S + x) * 4;
      data[idx] = Math.max(182, Math.min(255, Math.round(luma + warm * 0.65)));
      data[idx + 1] = Math.max(176, Math.min(255, Math.round(luma - warm * 0.35)));
      data[idx + 2] = Math.max(172, Math.min(255, Math.round(luma - warm * 0.55)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Body skin roughness/sweat map (256x256 NoColorSpace).
 * Use with roughness=1.0 so matte skin (~0.65) and subtle floodlight sweat sheen (~0.46)
 * respond accurately without waxy plastic highlights.
 */
export function createSkinRoughnessMap(): THREE.CanvasTexture {
  const key = 'skin_roughness_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nSweat = valueNoise2d(x * 0.038 + 5.1, y * 0.038 + 11.4);
      const nMid = valueNoise2d(x * 0.14, y * 0.14) - 0.5;
      const nPore = fastHash2d(x + 211, y + 67) - 0.5;

      // Base athletic matte-satin skin (~0.65 = 166), subtle damp sheen patches (~0.45 = 115)
      let rough = 166 + nMid * 20 + nPore * 16;
      if (nSweat > 0.56) {
        const sheenT = (nSweat - 0.56) / 0.44;
        rough -= sheenT * 46;
      }

      const v = Math.max(108, Math.min(205, Math.round(rough)));
      const idx = (y * S + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Facial skin roughness/sweat map tuned to SphereGeometry UVs (u=0.5 front +X):
 * matte cheeks/temples/neck (~0.67) with slightly shinier forehead, nose bridge,
 * and upper cheekbones (~0.42..0.48) catching realistic stadium floodlight bounce.
 */
export function createHeadSkinRoughnessMap(): THREE.CanvasTexture {
  const key = 'head_skin_roughness_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    const v = 1 - y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const nPore = fastHash2d(x + 317, y + 89) - 0.5;
      const nSweat = valueNoise2d(x * 0.08 + 2.4, y * 0.08 + 6.8) - 0.5;

      // Matte cheeks & temples baseline (~0.67 = 171)
      let rough = 171 + nPore * 16 + nSweat * 18;

      // Sweaty forehead shine (u ~ 0.5, v ~ 0.62)
      const forehead = Math.exp(-Math.pow((u - 0.5) / 0.11, 2)) * Math.exp(-Math.pow((v - 0.62) / 0.09, 2));
      // Nose bridge specular highlight (u ~ 0.5, v ~ 0.49)
      const nose = Math.exp(-Math.pow((u - 0.5) / 0.025, 2)) * Math.exp(-Math.pow((v - 0.49) / 0.075, 2));
      // Subtle cheekbone sheen
      const malarL = Math.exp(-Math.pow((u - 0.425) / 0.045, 2)) * Math.exp(-Math.pow((v - 0.46) / 0.045, 2));
      const malarR = Math.exp(-Math.pow((u - 0.575) / 0.045, 2)) * Math.exp(-Math.pow((v - 0.46) / 0.045, 2));
      // Chin tip slight sheen
      const chin = Math.exp(-Math.pow((u - 0.5) / 0.04, 2)) * Math.exp(-Math.pow((v - 0.34) / 0.04, 2));

      rough -= forehead * 52 + nose * 62 + (malarL + malarR) * 34 + chin * 30;

      const rv = Math.max(96, Math.min(208, Math.round(rough)));
      const idx = (y * S + x) * 4;
      data[idx] = rv;
      data[idx + 1] = rv;
      data[idx + 2] = rv;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tileable 256x256 micro-pore skin normal map for close-up loupe realism.
 */
export function createSkinNormalMap(): THREE.CanvasTexture {
  const key = 'skin_pores_normal_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Fine isotropic skin pore pits + subtle micro tension grain
      const cell = fastHash2d(x, y);
      const pit = cell < 0.22 ? -0.65 * (0.22 - cell) / 0.22 : (cell - 0.5) * 0.18;
      const tension = (valueNoise2d(x * 0.18, y * 0.34) - 0.5) * 0.32;
      h[y * S + x] = pit + tension;
    }
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    const yU = (y - 1 + S) % S;
    const yD = (y + 1) % S;
    for (let x = 0; x < S; x++) {
      const xL = (x - 1 + S) % S;
      const xR = (x + 1) % S;
      const nx = (h[y * S + xL] - h[y * S + xR]) * 1.45;
      const ny = (h[yU * S + x] - h[yD * S + x]) * 1.45;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * S + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tileable 256x256 longitudinal hair-strand normal map giving anisotropic-like fiber
 * break-up across hairstyles under stadium floodlights.
 */
export function createHairNormalMap(): THREE.CanvasTexture {
  const key = 'hair_strands_normal_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Fine parallel strand ridges running crown-to-rim (along Y) with gentle wave
      const wave = Math.sin(y * 0.08 + valueNoise2d(x * 0.09, y * 0.04) * 3.0) * 1.4;
      const sx = x + wave;
      const strandA = Math.sin(sx * 1.85);
      const strandB = Math.sin(sx * 4.1 + fastHash2d(Math.floor(x * 0.5), 19) * 6.28) * 0.45;
      const grain = (fastHash2d(x, y >> 2) - 0.5) * 0.25;

      const nx = (strandA * 0.48 + strandB * 0.28 + grain);
      const ny = Math.sin(y * 0.35 + sx * 0.2) * 0.14;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * S + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Hairline / skin-fade alpha gradient texture (256x256 NoColorSpace) for partial
 * sphere hair caps (v=1 top crown opaque -> v=0 bottom rim feathered transparently).
 * Includes fine follicle break-up and natural temple/nape taper so fade/buzz/short
 * styles blend into scalp instead of terminating like painted helmets.
 */
export function createHairFadeAlphaMap(): THREE.CanvasTexture {
  const key = 'hair_fade_alpha_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    const v = 1 - y / S; // 1 = top crown, 0 = bottom temple/nape rim
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const nFollicle = fastHash2d(x * 2 + 13, y * 2 + 29);
      const nCluster = valueNoise2d(x * 0.14, y * 0.11);

      // Slightly higher fade curve around ears/temples (u ~ 0.30, 0.70), lower at back nape (u ~ 0/1)
      const templeLift =
        (Math.exp(-Math.pow((u - 0.31) / 0.1, 2)) + Math.exp(-Math.pow((u - 0.69) / 0.1, 2))) * 0.16;
      // Soft slight forehead widow's peak break-up around u=0.5
      const foreheadCurve = Math.exp(-Math.pow((u - 0.5) / 0.12, 2)) * 0.08;
      const startV = 0.06 + templeLift + foreheadCurve;
      const fullV = startV + 0.34;

      let alpha = (v - startV) / Math.max(0.01, fullV - startV);
      alpha = Math.max(0, Math.min(1, alpha));
      // Smooth ease curve + organic follicle stipple breakup
      alpha = alpha * alpha * (3 - 2 * alpha);
      const stipple = (nFollicle * 0.55 + nCluster * 0.45);
      alpha *= 0.68 + stipple * 0.44;
      if (v > 0.62) alpha = Math.max(alpha, 0.94);

      const av = Math.max(0, Math.min(255, Math.round(alpha * 255)));
      const idx = (y * S + x) * 4;
      data[idx] = av;
      data[idx + 1] = av;
      data[idx + 2] = av;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

export type BeardVariant = 'none' | 'stubble' | 'beard' | 'goatee';

/**
 * Feathered follicle alpha map (256x256 NoColorSpace) wrapped onto the lower jawline
 * cap for realistic stubble, trimmed beard, and goatee variation without harsh edges.
 */
export function createBeardStubbleAlphaMap(
  variant: Exclude<BeardVariant, 'none'>
): THREE.CanvasTexture {
  const key = `beard_alpha_${variant}_256_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    const v = 1 - y / S; // 1 = top of jaw sphere, 0 = bottom under-chin
    for (let x = 0; x < S; x++) {
      const u = x / S; // 0.5 = front chin (+X)
      const duFront = Math.abs(u - 0.5);
      const nFollicle = fastHash2d(x * 2 + 57, y * 2 + 17);
      const nPatch = valueNoise2d(x * 0.16 + 3.1, y * 0.16 + 8.7);

      let mask = 0;
      if (variant === 'stubble') {
        const horiz = Math.max(0, 1 - Math.pow(duFront / 0.24, 2.2));
        const vert = v < 0.72 ? Math.max(0, Math.min(1, (0.72 - v) / 0.28)) : 0;
        mask = horiz * vert * 0.44;
      } else if (variant === 'beard') {
        const horiz = Math.max(0, 1 - Math.pow(duFront / 0.25, 2.6));
        const vert = v < 0.76 ? Math.max(0, Math.min(1, (0.76 - v) / 0.24)) : 0;
        mask = horiz * vert * 0.82;
      } else {
        // Goatee / chinstrap focus right around the chin & mouth perimeter
        const horiz = Math.max(0, 1 - Math.pow(duFront / 0.115, 2.4));
        const vert = v < 0.68 ? Math.max(0, Math.min(1, (0.68 - v) / 0.24)) : 0;
        mask = horiz * vert * 0.68;
      }

      // Soft lower neck fade so beard blends cleanly above throat
      if (v < 0.18) {
        mask *= v / 0.18;
      }

      const grain = 0.52 + nFollicle * 0.36 + nPatch * 0.26;
      const av = Math.max(0, Math.min(255, Math.round(mask * grain * 255)));
      const idx = (y * S + x) * 4;
      data[idx] = av;
      data[idx + 1] = av;
      data[idx + 2] = av;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Shared 256x256 woven stretch-twill shorts normal map with soft stride/hem tension folds.
 */
export function createShortsNormalMap(): THREE.CanvasTexture {
  const key = 'shorts_weave_normal_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      // Subtle diagonal stride creases & lower-hem bunching
      const foldA = Math.sin(u * Math.PI * 10.0 + v * 12.0) * Math.exp(-Math.pow((v - 0.58) / 0.34, 2)) * 0.26;
      const foldB = Math.sin(v * 34.0 + Math.cos(u * Math.PI * 6.0)) * Math.exp(-Math.pow((v - 0.86) / 0.14, 2)) * 0.22;
      const noise = (valueNoise2d(u * 10.0, v * 8.0) - 0.5) * 0.24;
      h[y * S + x] = foldA + foldB + noise;
    }
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    const yU = Math.max(0, y - 1);
    const yD = Math.min(S - 1, y + 1);
    for (let x = 0; x < S; x++) {
      const xL = (x - 1 + S) % S;
      const xR = (x + 1) % S;
      const dfx = (h[y * S + xR] - h[y * S + xL]) * 2.0;
      const dfy = (h[yD * S + x] - h[yU * S + x]) * 2.0;

      // Diagonal twill micro-weave + double-stitched hem ridge
      const twill = Math.sin((x + y) * 1.45) * 0.24;
      const seamH = Math.abs(y - (S - 24)) < 2 ? 0.8 : 0;

      const nx = twill * 0.65 - dfx;
      const ny = twill * 0.55 + seamH * 0.55 - dfy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * S + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Shared 256x256 vertical ribbed knit compression sock normal map with reinforced
 * ankle/cuff bands and subtle shin-pad stretch relief.
 */
export function createSockKnitNormalMap(): THREE.CanvasTexture {
  const key = 'sock_rib_knit_normal_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    // Stronger ribbing near top fold-over cuff (v < 0.22) and ankle zone (v > 0.72)
    const ribStrength = v < 0.22 || v > 0.72 ? 0.58 : 0.4;
    const bandSeam =
      Math.abs(y - 52) < 2 || Math.abs(y - 186) < 2 ? 0.72 : 0;
    for (let x = 0; x < S; x++) {
      // Fine vertical compression ribs + interlock horizontal loops
      const rib = Math.sin(x * 1.18) * ribStrength;
      const knitLoop = Math.sin(y * 1.9 + (x & 3) * 0.7) * 0.18;
      // Subtle ankle crease ripples near bottom
      const ankleCrease = v > 0.78 ? Math.sin(y * 0.92 + Math.sin(x * 0.08) * 1.2) * 0.26 : 0;

      const nx = rib;
      const ny = knitLoop + bandSeam + ankleCrease;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * S + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Shared 128x128 cloth athletic ankle-tape normal map (subtle overlapping wrap ridges).
 */
export function createAthleticTapeNormalMap(): THREE.CanvasTexture {
  const key = 'athletic_tape_normal_128_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 128;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Spiral wrap overlap ridges + cotton mesh cross-hatch
      const wrap = Math.sin(y * 0.42 + x * 0.05) * 0.36;
      const weaveX = Math.sin(x * 2.1) * 0.14;
      const weaveY = Math.sin(y * 2.1) * 0.14;

      const nx = weaveX;
      const ny = wrap + weaveY;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * S + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// Architectural Stadium Bowl PBR Maps (Concrete, Steel, Hospitality, Tunnel)
// ============================================================================

/**
 * Tileable 512x512 cast architectural concrete albedo map for stadium stands,
 * risers, vomitory portals, and retaining walls: formwork panel seams, recessed
 * tie-holes, subtle vertical rain runoff staining, and lower-edge AO grime.
 */
export function createArchitecturalConcreteTexture(): THREE.CanvasTexture {
  const key = 'arch_concrete_albedo_512_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 8);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  const panelW = 128;
  const panelH = 128;

  for (let py = 0; py < S; py++) {
    const panelY = Math.floor(py / panelH);
    const ly = py % panelH;
    // Lower edge ambient grime accumulation along each poured course
    const edgeGrime = Math.pow(Math.max(0, 1 - ly / 26), 2.0) * 14 +
      Math.pow(Math.max(0, (ly - (panelH - 18)) / 18), 2.0) * 8;
    const isHSeam = ly <= 1 || ly >= panelH - 1;

    for (let px = 0; px < S; px++) {
      const panelX = Math.floor(px / panelW);
      const lx = px % panelW;
      const isVSeam = lx <= 1 || lx >= panelW - 1;

      const panelTone = (fastHash2d(panelX + 17, panelY + 53) - 0.5) * 9;
      const nMacro = (valueNoise2d(px * 0.025, py * 0.025) - 0.5) * 12;
      const nMed = (valueNoise2d(px * 0.08 + 7.3, py * 0.08 + 3.1) - 0.5) * 8;
      const nGrain = (fastHash2d(px + 227, py + 419) - 0.5) * 9;

      // Vertical rain runoff staining driven by column noise + top-down fade
      const rainCol = valueNoise2d(px * 0.055 + 11.2, panelY * 1.9);
      const rainStreak =
        rainCol > 0.58
          ? ((rainCol - 0.58) / 0.42) *
            (0.45 + 0.55 * (1 - ly / panelH)) *
            (0.65 + 0.35 * valueNoise2d(px * 0.24, py * 0.03))
          : 0;

      // Subtle dark mineral base around horizontal formwork tie-holes (2 per row)
      let tieDark = 0;
      let tieWeep = 0;
      const tieX1 = 30;
      const tieX2 = panelW - 30;
      const tieY = 64;
      for (const tx of [tieX1, tieX2]) {
        const dx = lx - tx;
        const dy = ly - tieY;
        const d = Math.hypot(dx, dy);
        if (d < 4.2) {
          tieDark = Math.max(tieDark, (1 - d / 4.2) * 28);
        }
        if (dy > 2 && dy < 38 && Math.abs(dx) < 3.5) {
          const w = (1 - Math.abs(dx) / 3.5) * (1 - (dy - 2) / 36);
          tieWeep = Math.max(tieWeep, w * 8.5);
        }
      }

      // Cool dark slate cast-concrete base calibrated for stadium night lighting
      let lum = 46 + panelTone + nMacro + nMed + nGrain - edgeGrime - rainStreak * 13 - tieDark - tieWeep;
      if (isHSeam || isVSeam) {
        lum -= 16;
      }

      // Slight cool blue-slate bias on rain streaks & warm rust hint in tie weeps
      const r = lum * 0.90 + tieWeep * 0.35;
      const g = lum * 0.95 + tieWeep * 0.1;
      const b = lum * 1.07 + rainStreak * 2.5 - tieWeep * 0.2;

      const idx = (py * S + px) * 4;
      data[idx] = Math.max(8, Math.min(120, Math.round(r)));
      data[idx + 1] = Math.max(10, Math.min(126, Math.round(g)));
      data[idx + 2] = Math.max(13, Math.min(138, Math.round(b)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tileable 512x512 roughness map matching architectural concrete formwork,
 * matte aggregate, recessed seams, and damp vertical rain runoff streaks.
 */
export function createArchitecturalConcreteRoughnessTexture(): THREE.CanvasTexture {
  const key = 'arch_concrete_rough_512_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 8);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  const panelW = 128;
  const panelH = 128;

  for (let py = 0; py < S; py++) {
    const panelY = Math.floor(py / panelH);
    const ly = py % panelH;
    const isHSeam = ly <= 1 || ly >= panelH - 1;

    for (let px = 0; px < S; px++) {
      const lx = px % panelW;
      const isVSeam = lx <= 1 || lx >= panelW - 1;

      const nMed = (valueNoise2d(px * 0.07 + 3.2, py * 0.07 + 9.4) - 0.5) * 24;
      const nGrain = (fastHash2d(px + 91, py + 317) - 0.5) * 18;
      const rainCol = valueNoise2d(px * 0.055 + 11.2, panelY * 1.9);
      const rainStreak =
        rainCol > 0.58
          ? ((rainCol - 0.58) / 0.42) * (0.45 + 0.55 * (1 - ly / panelH))
          : 0;

      // Base rough matte concrete (~0.87 = 222), damp streaks slightly tighter (~0.66 = 168)
      let rough = 222 + nMed + nGrain - rainStreak * 50;
      if (isHSeam || isVSeam) rough = 246;

      const v = Math.max(132, Math.min(252, Math.round(rough)));
      const idx = (py * S + px) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tileable 512x512 normal map for architectural concrete formwork seams, tie-holes,
 * subtle horizontal pour lines, and coarse surface aggregate.
 */
export function createArchitecturalConcreteNormalTexture(): THREE.CanvasTexture {
  const key = 'arch_concrete_normal_512_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 512;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 8);
    textureCache.set(key, fallback);
    return fallback;
  }

  const panelW = 128;
  const panelH = 128;
  const height = new Float32Array(S * S);

  for (let py = 0; py < S; py++) {
    const ly = py % panelH;
    const isHSeam = ly <= 1 || ly >= panelH - 1;
    const boardRipple = Math.sin(py * 0.42) * 0.08;
    for (let px = 0; px < S; px++) {
      const lx = px % panelW;
      const isVSeam = lx <= 1 || lx >= panelW - 1;
      const grit = (fastHash2d(px + 17, py + 71) - 0.5) * 0.24;
      const bump = (valueNoise2d(px * 0.09, py * 0.09) - 0.5) * 0.3;
      let hVal = grit + bump + boardRipple;
      if (isHSeam || isVSeam) hVal -= 1.15;

      for (const tx of [30, panelW - 30]) {
        const d = Math.hypot(lx - tx, ly - 64);
        if (d < 4.5) hVal -= (1 - d / 4.5) * 1.4;
      }
      height[py * S + px] = hVal;
    }
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let py = 0; py < S; py++) {
    const yU = (py - 1 + S) % S;
    const yD = (py + 1) % S;
    for (let px = 0; px < S; px++) {
      const xL = (px - 1 + S) % S;
      const xR = (px + 1) % S;
      const nx = (height[py * S + xL] - height[py * S + xR]) * 1.65;
      const ny = (height[yU * S + px] - height[yD * S + px]) * 1.65;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (py * S + px) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tileable 256x256 brushed galvanized steel albedo map for roof trusses, girders,
 * and cantilevered rafters catching stadium IBL specular sheen.
 */
export function createGalvanizedSteelTexture(): THREE.CanvasTexture {
  const key = 'galv_steel_albedo_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 8);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let py = 0; py < S; py++) {
    const streakRow = (fastHash2d(3, py) - 0.5) * 14;
    const isJoint = py === 0 || py === 128;
    for (let px = 0; px < S; px++) {
      // Anisotropic zinc spangle + longitudinal brush streaks
      const brush = (valueNoise2d(px * 0.04, py * 0.45) - 0.5) * 16;
      const spangle = (valueNoise2d(Math.floor(px / 10) * 1.3, Math.floor(py / 8) * 1.7) - 0.5) * 11;
      const fine = (fastHash2d(px + 61, py + 157) - 0.5) * 6;
      let lum = 74 + streakRow + brush + spangle + fine;
      if (isJoint) lum -= 24;

      const idx = (py * S + px) * 4;
      data[idx] = Math.max(24, Math.min(165, Math.round(lum * 0.88)));
      data[idx + 1] = Math.max(28, Math.min(176, Math.round(lum * 0.96)));
      data[idx + 2] = Math.max(36, Math.min(194, Math.round(lum * 1.12)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle gusset plate bolts near seam lines
  ctx.fillStyle = 'rgba(20, 28, 40, 0.7)';
  for (const sy of [10, 118, 138, 246]) {
    for (let bx = 18; bx < S; bx += 36) {
      ctx.beginPath();
      ctx.arc(bx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(180, 200, 224, 0.35)';
      ctx.beginPath();
      ctx.arc(bx - 1, sy - 1, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(20, 28, 40, 0.7)';
    }
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tileable 256x256 brushed galvanized steel roughness map (0.28..0.52 range).
 */
export function createGalvanizedSteelRoughnessTexture(): THREE.CanvasTexture {
  const key = 'galv_steel_rough_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 8);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let py = 0; py < S; py++) {
    const isJoint = py <= 2 || Math.abs(py - 128) <= 2;
    for (let px = 0; px < S; px++) {
      const brush = (valueNoise2d(px * 0.05, py * 0.5) - 0.5) * 44;
      const ox = (valueNoise2d(px * 0.06 + 8.1, py * 0.06 + 2.7) - 0.5) * 26;
      let rough = 96 + brush + ox;
      if (isJoint) rough += 54;
      const v = Math.max(66, Math.min(188, Math.round(rough)));
      const idx = (py * S + px) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tileable 256x256 brushed galvanized steel normal map with fine brush ridges & rivets.
 */
export function createGalvanizedSteelNormalTexture(): THREE.CanvasTexture {
  const key = 'galv_steel_normal_256_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 256;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace, 8);
    textureCache.set(key, fallback);
    return fallback;
  }

  const height = new Float32Array(S * S);
  for (let py = 0; py < S; py++) {
    const isJoint = py <= 1 || Math.abs(py - 128) <= 1;
    const brushRow = (fastHash2d(7, py) - 0.5) * 0.16;
    for (let px = 0; px < S; px++) {
      let h = brushRow + (valueNoise2d(px * 0.06, py * 0.48) - 0.5) * 0.18;
      if (isJoint) h -= 0.7;
      for (const sy of [10, 118, 138, 246]) {
        const bx = ((Math.round((px - 18) / 36)) * 36 + 18 + S) % S;
        const d = Math.hypot(px - bx, py - sy);
        if (d < 3.4) {
          h += (1 - d / 3.4) * 0.9;
        }
      }
      height[py * S + px] = h;
    }
  }

  const img = ctx.createImageData(S, S);
  const data = img.data;
  for (let py = 0; py < S; py++) {
    const yU = (py - 1 + S) % S;
    const yD = (py + 1) % S;
    for (let px = 0; px < S; px++) {
      const xL = (px - 1 + S) % S;
      const xR = (px + 1) % S;
      const nx = (height[py * S + xL] - height[py * S + xR]) * 1.4;
      const ny = (height[yU * S + px] - height[yD * S + px]) * 1.4;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (py * S + px) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Paired 1024x128 executive hospitality suite / press box ribbon textures:
 * - albedo: warm interior walls, vertical aluminum mullions, soft glass sheen, silhouettes
 * - emissive: warm tungsten suite glow (masked crisp by mullions & spectator silhouettes)
 */
function buildHospitalitySuiteCanvases(): {
  albedo: HTMLCanvasElement;
  emissive: HTMLCanvasElement;
} {
  const W = 1024;
  const H = 128;
  const albedo = createCanvas(W, H);
  const emissive = createCanvas(W, H);
  const aCtx = albedo.getContext('2d');
  const eCtx = emissive.getContext('2d');
  if (!aCtx || !eCtx) return { albedo, emissive };

  aCtx.fillStyle = '#0c1320';
  aCtx.fillRect(0, 0, W, H);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, W, H);

  const bays = 8;
  const bayW = W / bays;

  for (let b = 0; b < bays; b++) {
    const x0 = b * bayW;
    const hSeed = fastHash2d(b * 13 + 5, 29);
    const isDimmed = hSeed < 0.16;
    const isPressBox = b === 3;
    const isBrightWarm = hSeed > 0.42 && !isPressBox;

    // Warm interior suite backdrop gradient
    const bgGrad = aCtx.createLinearGradient(0, 8, 0, H - 8);
    const emGrad = eCtx.createLinearGradient(0, 8, 0, H - 8);

    if (isDimmed) {
      bgGrad.addColorStop(0, '#2a221d');
      bgGrad.addColorStop(0.55, '#191618');
      bgGrad.addColorStop(1, '#0e1118');
      emGrad.addColorStop(0, '#362313');
      emGrad.addColorStop(0.55, '#1d130b');
      emGrad.addColorStop(1, '#050404');
    } else if (isPressBox) {
      // Slightly cooler neutral studio/monitor light for press & analyst box
      bgGrad.addColorStop(0, '#d8e6f7');
      bgGrad.addColorStop(0.35, '#89a3bd');
      bgGrad.addColorStop(1, '#263447');
      emGrad.addColorStop(0, '#c6dcf6');
      emGrad.addColorStop(0.45, '#597490');
      emGrad.addColorStop(1, '#182433');
    } else if (isBrightWarm) {
      bgGrad.addColorStop(0, '#ffdeb0');
      bgGrad.addColorStop(0.42, '#d18e47');
      bgGrad.addColorStop(0.82, '#69401f');
      bgGrad.addColorStop(1, '#2c1c12');
      emGrad.addColorStop(0, '#ffd494');
      emGrad.addColorStop(0.45, '#b67131');
      emGrad.addColorStop(0.85, '#472811');
      emGrad.addColorStop(1, '#1a0e07');
    } else {
      bgGrad.addColorStop(0, '#ecc38d');
      bgGrad.addColorStop(0.48, '#9d6a36');
      bgGrad.addColorStop(1, '#2e1e12');
      emGrad.addColorStop(0, '#e3ad6d');
      emGrad.addColorStop(0.5, '#7e4e23');
      emGrad.addColorStop(1, '#1b1109');
    }

    aCtx.fillStyle = bgGrad;
    aCtx.fillRect(x0 + 5, 10, bayW - 10, H - 20);
    eCtx.fillStyle = emGrad;
    eCtx.fillRect(x0 + 5, 10, bayW - 10, H - 20);

    // Recessed ceiling tungsten downlight pools
    for (let s = 0; s < 3; s++) {
      const sx = x0 + 24 + s * ((bayW - 48) / 2);
      const rg = aCtx.createRadialGradient(sx, 14, 2, sx, 20, 26);
      rg.addColorStop(0, isPressBox ? 'rgba(225,242,255,0.85)' : 'rgba(255,235,195,0.9)');
      rg.addColorStop(1, 'rgba(255,215,150,0)');
      aCtx.fillStyle = rg;
      aCtx.fillRect(sx - 28, 6, 56, 40);

      const erg = eCtx.createRadialGradient(sx, 14, 2, sx, 18, 22);
      erg.addColorStop(0, isPressBox ? 'rgba(215,235,255,0.92)' : 'rgba(255,222,165,0.92)');
      erg.addColorStop(1, 'rgba(0,0,0,0)');
      eCtx.fillStyle = erg;
      eCtx.fillRect(sx - 26, 6, 52, 36);
    }

    // Subtle interior wall-mounted broadcast TV monitor inside select suites
    if (!isDimmed && fastHash2d(b * 19, 77) > 0.35) {
      const tvX = x0 + bayW * 0.62;
      const tvY = 34;
      aCtx.fillStyle = '#0e1624';
      aCtx.fillRect(tvX - 16, tvY - 9, 32, 18);
      aCtx.fillStyle = '#6db6f2';
      aCtx.fillRect(tvX - 14, tvY - 7, 28, 14);
      eCtx.fillStyle = '#4f9be0';
      eCtx.fillRect(tvX - 14, tvY - 7, 28, 14);
    }

    // Softly blurred dark spectator silhouettes standing/leaning behind glass bar
    const peopleCount = isDimmed ? 1 : 2 + Math.floor(fastHash2d(b * 7 + 3, 41) * 4);
    for (let p = 0; p < peopleCount; p++) {
      const px = x0 + 18 + fastHash2d(b * 31 + p * 7, 17) * (bayW - 36);
      const headY = 58 + fastHash2d(b * 11 + p, 61) * 14;
      const scale = 0.85 + fastHash2d(p * 17, b + 9) * 0.3;

      for (const targetCtx of [aCtx, eCtx]) {
        targetCtx.fillStyle = 'rgba(10, 12, 18, 0.82)';
        // Blurred head silhouette
        targetCtx.beginPath();
        targetCtx.ellipse(px, headY, 6.2 * scale, 7.6 * scale, 0, 0, Math.PI * 2);
        targetCtx.fill();
        // Shoulders & torso leaning at rail
        targetCtx.beginPath();
        targetCtx.ellipse(px, headY + 26 * scale, 13.5 * scale, 22 * scale, 0, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }

    // Lower parapet counter/bar rail inside glass
    aCtx.fillStyle = 'rgba(16, 22, 32, 0.78)';
    aCtx.fillRect(x0 + 4, H - 30, bayW - 8, 22);
    eCtx.fillStyle = 'rgba(8, 10, 14, 0.9)';
    eCtx.fillRect(x0 + 4, H - 30, bayW - 8, 22);

    // Subtle cool diagonal floodlight reflection streaks across glass pane
    aCtx.save();
    aCtx.beginPath();
    aCtx.rect(x0 + 5, 10, bayW - 10, H - 20);
    aCtx.clip();
    aCtx.fillStyle = 'rgba(182, 214, 248, 0.14)';
    aCtx.beginPath();
    aCtx.moveTo(x0 + bayW * 0.12, 10);
    aCtx.lineTo(x0 + bayW * 0.28, 10);
    aCtx.lineTo(x0 + bayW * 0.08, H - 10);
    aCtx.lineTo(x0 - bayW * 0.04, H - 10);
    aCtx.closePath();
    aCtx.fill();
    aCtx.restore();

    // Vertical structural bay divider & slim mid aluminum mullion
    aCtx.fillStyle = '#151c27';
    aCtx.fillRect(x0, 0, 6, H);
    aCtx.fillRect(x0 + bayW - 4, 0, 4, H);
    aCtx.fillRect(x0 + bayW * 0.5 - 1.5, 8, 3, H - 16);

    eCtx.fillStyle = '#000000';
    eCtx.fillRect(x0, 0, 6, H);
    eCtx.fillRect(x0 + bayW - 4, 0, 4, H);
    eCtx.fillRect(x0 + bayW * 0.5 - 1.5, 8, 3, H - 16);
  }

  // Continuous top & bottom dark anodized aluminum window frame transoms
  aCtx.fillStyle = '#111722';
  aCtx.fillRect(0, 0, W, 10);
  aCtx.fillRect(0, H - 10, W, 10);
  aCtx.fillStyle = 'rgba(148, 163, 184, 0.22)';
  aCtx.fillRect(0, 10, W, 1.5);
  aCtx.fillRect(0, H - 11.5, W, 1.5);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, W, 10);
  eCtx.fillRect(0, H - 10, W, 10);

  return { albedo, emissive };
}

let cachedSuiteTextures: {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} | null = null;

export function getHospitalitySuiteTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  if (cachedSuiteTextures) return cachedSuiteTextures;
  const { albedo, emissive } = buildHospitalitySuiteCanvases();
  const map = configureTexture(albedo, THREE.SRGBColorSpace, 8);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  const emissiveMap = configureTexture(emissive, THREE.SRGBColorSpace, 8);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  cachedSuiteTextures = { map, emissiveMap };
  return cachedSuiteTextures;
}

/**
 * Recessed players' tunnel sponsor step-and-repeat interior wall texture (512x256).
 */
export function createTunnelSponsorWallTexture(
  homeCode: string,
  awayCode: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `tunnel_sponsor_512x256_v1_${homeCode}_${awayCode}_${accentHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0f1622');
  grad.addColorStop(0.55, '#172132');
  grad.addColorStop(1, '#0b1019');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical acoustic slat ribs
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let x = 0; x < W; x += 24) {
    ctx.fillRect(x, 0, 2, H);
  }

  // Accent pinstripe top & bottom
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(0, 18, W, 4);
  ctx.fillRect(0, H - 22, W, 4);
  ctx.globalAlpha = 1;

  // Step-and-repeat understated club/league crests & labels
  const labels = ['STOCKLEY PARK', `${homeCode} v ${awayCode}`, 'MATCHDAY LIVE', 'PREMIER VAR'];
  ctx.font = '700 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let row = 0; row < 3; row++) {
    const ry = 66 + row * 62;
    const shift = row % 2 === 1 ? 64 : 0;
    for (let col = -1; col < 4; col++) {
      const rx = col * 170 + shift;
      const text = labels[(row + col + 4) % labels.length];
      ctx.fillStyle = 'rgba(226, 232, 240, 0.56)';
      ctx.fillText(text, rx, ry);
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(rx - 44, ry + 14, 88, 2);
      ctx.globalAlpha = 1;
    }
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Overhead illuminated players' tunnel archway sign texture (512x96).
 */
export function createTunnelHeaderSignTexture(accentHex: string): THREE.CanvasTexture {
  const key = `tunnel_header_512x96_v1_${accentHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 96;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace, 4);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, W, 6);
  ctx.fillRect(0, H - 6, W, 6);

  // Subtle side chevrons
  ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.fillRect(26, 46, 36, 4);
  ctx.fillRect(W - 62, 46, 36, 4);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText("PLAYERS' TUNNEL", W * 0.5, H * 0.44);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px Inter, system-ui, sans-serif';
  ctx.fillText('STOCKLEY PARK ARENA', W * 0.5, H * 0.76);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  textureCache.set(key, tex);
  return tex;
}



