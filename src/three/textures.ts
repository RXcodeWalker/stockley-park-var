import * as THREE from 'three';
import { JumbotronStatus, KitStyle, PITCH } from '../types/var';

const textureCache = new Map<string, THREE.CanvasTexture>();

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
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

/**
 * High-resolution 2048x1024 procedural FIFA pitch diffuse map.
 * PlaneGeometry(105, 68) rotated -PI/2 around X maps:
 * - canvas X [0..W] -> world X [-52.5..+52.5]
 * - canvas Y [0..H] -> world Z [-34.0..+34.0]
 */
export function createPitchDiffuseTexture(): THREE.CanvasTexture {
  const key = 'pitch_diffuse_2048x1024_v2';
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

  // 1. Procedural mowed stripe base + sharp anisotropic grass blade micro-contrast + wear decals
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const stripeCountX = 20; // 5.25m stripes -> exact split on halfway line
  const stripeCountZ = 14;

  for (let py = 0; py < H; py++) {
    const zNorm = py / H;
    const worldZ = (zNorm - 0.5) * PITCH.WIDTH;
    const absZ = Math.abs(worldZ);
    const zBand = Math.floor(zNorm * stripeCountZ) % 2;

    for (let px = 0; px < W; px++) {
      const xNorm = px / W;
      const worldX = (xNorm - 0.5) * PITCH.LENGTH;
      const absX = Math.abs(worldX);
      const xBand = Math.floor(xNorm * stripeCountX) % 2;

      // Rich Premier League turf greens (two-tone directional mow)
      let r = xBand === 0 ? 29 : 39;
      let g = xBand === 0 ? 104 : 128;
      let b = xBand === 0 ? 43 : 53;

      // Subtle cross-cut weave
      if (zBand === 1) {
        r += 2;
        g += 5;
        b += 2;
      }

      // Sharper anisotropic grass blade streaks & micro-tuft contrast
      const nFine = hash2d(px * 0.91, py * 0.91);
      const nBlade = hash2d(px * 1.37, Math.floor(py * 0.45));
      const nTuft = hash2d(Math.floor(px * 0.22), Math.floor(py * 0.22));
      const nBroad = hash2d(Math.floor(px * 0.06), Math.floor(py * 0.06));
      const grain = (nFine - 0.5) * 18 + (nBlade - 0.5) * 14 + (nTuft - 0.5) * 9 + (nBroad - 0.5) * 6;
      r += grain * 0.42;
      g += grain * 1.05;
      b += grain * 0.36;

      // Goalmouth keeper stance & six-yard mud / worn turf patches (x = ±50.5..52.2)
      const goalMouthDist = Math.hypot((absX - 50.8) * 0.72, absZ * 0.48);
      const keeperArcDist = Math.hypot((absX - 51.6) * 0.9, absZ * 0.36);
      const penSpotDist = Math.hypot(absX - PITCH.RIGHT_PENALTY_SPOT_X, absZ);
      const centerDist = Math.hypot(worldX, worldZ);

      // Technical area & assistant-referee patrol track wear along touchlines
      const isNorthTechZone =
        worldZ < -32.6 &&
        Math.abs(absX - 11.5) < 6.0 &&
        Math.abs(worldZ + 33.45) < 0.75;
      const isLinesmanTrack =
        ((worldX > 0 && worldZ > 32.85) || (worldX < 0 && worldZ < -32.85)) &&
        absX < 51.8;

      let wear = 0;
      let mudFactor = 0;

      if (goalMouthDist < 3.1) {
        const falloff = 1 - goalMouthDist / 3.1;
        const mottle = 0.55 + nTuft * 0.32 + nBroad * 0.25;
        wear = Math.max(wear, falloff * mottle * 0.72);
        if (keeperArcDist < 1.9) {
          mudFactor = Math.max(mudFactor, (1 - keeperArcDist / 1.9) * (0.45 + nTuft * 0.35));
        }
      }
      if (penSpotDist < 1.35) {
        const pf = 1 - penSpotDist / 1.35;
        wear = Math.max(wear, pf * (0.34 + nTuft * 0.2));
        if (penSpotDist < 0.48) {
          mudFactor = Math.max(mudFactor, (1 - penSpotDist / 0.48) * 0.38);
        }
      }
      if (centerDist < 1.55) {
        wear = Math.max(wear, (1 - centerDist / 1.55) * (0.2 + nTuft * 0.14));
      }
      if (isNorthTechZone) {
        const edgeFade = 1 - Math.abs(worldZ + 33.45) / 0.75;
        wear = Math.max(wear, edgeFade * (0.26 + nTuft * 0.18));
      }
      if (isLinesmanTrack) {
        const trackDist = Math.abs(absZ - 33.55);
        if (trackDist < 0.55) {
          wear = Math.max(wear, (1 - trackDist / 0.55) * (0.18 + nTuft * 0.14));
        }
      }

      // Organic box cleat scuff marks inside penalty boxes
      if (absX > 36.2 && absX < 52.2 && absZ < 17.5) {
        const cellX = Math.floor(worldX * 2.3);
        const cellZ = Math.floor(worldZ * 2.3);
        const cellRand = hash2d(cellX + 17.3, cellZ + 41.9);
        if (cellRand > 0.87) {
          const localU = (worldX * 2.3 - cellX) - 0.5;
          const localV = (worldZ * 2.3 - cellZ) - 0.5;
          const scuffDist = Math.hypot(localU * 1.4, localV * 0.7);
          if (scuffDist < 0.28) {
            const scuffW = (1 - scuffDist / 0.28) * 0.34;
            wear = Math.max(wear, scuffW);
            mudFactor = Math.max(mudFactor, scuffW * 0.45);
          }
        }
      }

      if (wear > 0) {
        // Worn dry straw-olive grass tint
        r = r * (1 - wear) + 94 * wear;
        g = g * (1 - wear) + 88 * wear;
        b = b * (1 - wear) + 52 * wear;
      }
      if (mudFactor > 0) {
        // Rich dark loam/mud & cleat tear
        r = r * (1 - mudFactor) + 66 * mudFactor;
        g = g * (1 - mudFactor) + 51 * mudFactor;
        b = b * (1 - mudFactor) + 33 * mudFactor;
      }

      const idx = (py * W + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // 2. Crisp FIFA White Pitch Markings in true meter coordinates
  ctx.save();
  ctx.scale(W / PITCH.LENGTH, H / PITCH.WIDTH);
  ctx.translate(PITCH.HALF_LENGTH, PITCH.HALF_WIDTH);

  const lw = PITCH.LINE_WIDTH; // 0.12m
  const halfLw = lw * 0.5;
  const maxLineX = PITCH.HALF_LENGTH - halfLw; // 52.44 -> outer edge exact 52.50
  const maxLineZ = PITCH.HALF_WIDTH - halfLw; // 33.94 -> outer edge exact 34.00

  ctx.strokeStyle = '#f3f7f4';
  ctx.fillStyle = '#f3f7f4';
  ctx.lineWidth = lw;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';

  // Touchlines & Goal lines (full perimeter inside 105x68 plane)
  ctx.strokeRect(-maxLineX, -maxLineZ, maxLineX * 2, maxLineZ * 2);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(0, -maxLineZ);
  ctx.lineTo(0, maxLineZ);
  ctx.stroke();

  // Center circle (r = 9.15m) & Center spot
  ctx.beginPath();
  ctx.arc(0, 0, 9.15, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 0.22, 0, Math.PI * 2);
  ctx.fill();

  const arcTheta = Math.acos((PITCH.RIGHT_PENALTY_SPOT_X - PITCH.RIGHT_BOX_LINE_X) / 9.15);

  // Draw symmetric penalty boxes, 6-yard boxes, spots, and D-arcs
  for (const side of [-1, 1] as const) {
    const goalLineCenterX = side * maxLineX;
    const boxEdgeX = side * PITCH.RIGHT_BOX_LINE_X; // ±36.0 (spans 35.94..36.06)
    const sixYardEdgeX = side * PITCH.RIGHT_SIX_YARD_X; // ±47.0
    const penSpotX = side * PITCH.RIGHT_PENALTY_SPOT_X; // ±41.5

    // 18-yard penalty area
    ctx.beginPath();
    ctx.moveTo(goalLineCenterX, -PITCH.RIGHT_BOX_HALF_Z);
    ctx.lineTo(boxEdgeX, -PITCH.RIGHT_BOX_HALF_Z);
    ctx.lineTo(boxEdgeX, PITCH.RIGHT_BOX_HALF_Z);
    ctx.lineTo(goalLineCenterX, PITCH.RIGHT_BOX_HALF_Z);
    ctx.stroke();

    // 6-yard goal area
    ctx.beginPath();
    ctx.moveTo(goalLineCenterX, -PITCH.RIGHT_SIX_YARD_HALF_Z);
    ctx.lineTo(sixYardEdgeX, -PITCH.RIGHT_SIX_YARD_HALF_Z);
    ctx.lineTo(sixYardEdgeX, PITCH.RIGHT_SIX_YARD_HALF_Z);
    ctx.lineTo(goalLineCenterX, PITCH.RIGHT_SIX_YARD_HALF_Z);
    ctx.stroke();

    // Penalty spot
    ctx.beginPath();
    ctx.arc(penSpotX, 0, 0.22, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arc (D) outside 18-yard line
    ctx.beginPath();
    if (side === 1) {
      ctx.arc(penSpotX, 0, 9.15, Math.PI - arcTheta, Math.PI + arcTheta);
    } else {
      ctx.arc(penSpotX, 0, 9.15, -arcTheta, arcTheta);
    }
    ctx.stroke();
  }

  // 4 Corner arcs (r = 1.0m from corner intersection)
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

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 16);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Dewy grass roughness map matching the mowed stripes and goalmouth wear.
 */
export function createPitchRoughnessTexture(): THREE.CanvasTexture {
  const key = 'pitch_roughness_1024x512_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 512;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  const img = ctx.createImageData(W, H);
  const data = img.data;
  const stripeCountX = 20;

  for (let py = 0; py < H; py++) {
    const worldZ = (py / H - 0.5) * PITCH.WIDTH;
    const absZ = Math.abs(worldZ);
    for (let px = 0; px < W; px++) {
      const xNorm = px / W;
      const worldX = (xNorm - 0.5) * PITCH.LENGTH;
      const absX = Math.abs(worldX);
      const xBand = Math.floor(xNorm * stripeCountX) % 2;

      // Directional mowed grass sheen difference
      let rough = xBand === 0 ? 142 : 174; // sharper specular contrast between mow bands
      const n = hash2d(px * 0.91, py * 0.91);
      const tuft = hash2d(Math.floor(px * 0.28), Math.floor(py * 0.28));
      rough += (n - 0.5) * 32 + (tuft - 0.5) * 14;

      // Worn patches & goalmouth scuffs are duller / rougher
      const goalMouthDist = Math.hypot((absX - 50.8) * 0.72, absZ * 0.48);
      const penSpotDist = Math.hypot(absX - PITCH.RIGHT_PENALTY_SPOT_X, absZ);
      const isNorthTechZone =
        worldZ < -32.6 &&
        Math.abs(absX - 11.5) < 6.0 &&
        Math.abs(worldZ + 33.45) < 0.75;

      if (goalMouthDist < 3.1) {
        const w = 1 - goalMouthDist / 3.1;
        rough = rough * (1 - w * 0.72) + 234 * (w * 0.72);
      } else if (penSpotDist < 1.35) {
        const w = (1 - penSpotDist / 1.35) * 0.55;
        rough = rough * (1 - w) + 228 * w;
      } else if (isNorthTechZone) {
        rough = rough * 0.65 + 222 * 0.35;
      }

      // Box cleat scuffs
      if (absX > 36.2 && absX < 52.2 && absZ < 17.5) {
        const cellX = Math.floor(worldX * 2.3);
        const cellZ = Math.floor(worldZ * 2.3);
        if (hash2d(cellX + 17.3, cellZ + 41.9) > 0.87) {
          rough = Math.max(rough, 224);
        }
      }

      const v = Math.max(96, Math.min(246, Math.round(rough)));
      const idx = (py * W + px) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Modern 32-panel match football texture with dark/neon aerodynamic seams and micro-grain.
 */
export function createFootballTexture(): THREE.CanvasTexture {
  const key = 'football_32panel_1024x512_v1';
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

  // Pearlescent base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, '#f4f7fb');
  baseGrad.addColorStop(0.5, '#ffffff');
  baseGrad.addColorStop(1, '#eef2f7');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle dimple / micro-grain dots
  ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
  for (let y = 4; y < H; y += 8) {
    const offset = (y / 8) % 2 === 0 ? 0 : 4;
    for (let x = offset; x < W; x += 8) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Geometric Voronoi-like 32-panel pentagon/hexagon seam grid across equirectangular UV
  const centers: Array<{ x: number; y: number; dark: boolean; accent?: string }> = [];
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const cols = r === 0 || r === 3 ? 6 : 8;
    const cy = ((r + 0.5) / rows) * H;
    for (let c = 0; c < cols; c++) {
      const shift = r % 2 === 1 ? 0.5 : 0;
      const cx = (((c + shift) / cols) * W) % W;
      const isDark = (r + c) % 2 === 0 && (r === 1 || r === 2 ? c % 2 === 0 : true);
      centers.push({
        x: cx,
        y: cy,
        dark: isDark && (r + c) % 3 === 0,
        accent: (r + c) % 4 === 1 ? '#00e5ff' : (r + c) % 4 === 3 ? '#ff2e4c' : undefined,
      });
    }
  }

  // Draw crisp geometric star/pentagon panels & seam outlines
  for (let i = 0; i < centers.length; i++) {
    const p = centers[i];
    const sides = p.dark ? 5 : 6;
    const radius = p.dark ? 54 : 62;

    for (const wrapOffset of [-W, 0, W]) {
      const cx = p.x + wrapOffset;
      if (cx < -100 || cx > W + 100) continue;

      ctx.beginPath();
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 - Math.PI / 2;
        const vx = cx + Math.cos(a) * radius * 1.12;
        const vy = p.y + Math.sin(a) * radius * 0.88;
        if (s === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();

      if (p.dark) {
        const panelGrad = ctx.createRadialGradient(cx, p.y, 4, cx, p.y, radius);
        panelGrad.addColorStop(0, '#1e293b');
        panelGrad.addColorStop(1, '#0b1220');
        ctx.fillStyle = panelGrad;
        ctx.fill();
      } else if (p.accent) {
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      // Thermal bonded dark panel seam
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
  }

  // High-visibility match ball velocity chevrons around equator
  for (let i = 0; i < 6; i++) {
    const cx = (i / 6) * W + 85;
    ctx.strokeStyle = i % 2 === 0 ? '#00e5ff' : '#ff2e4c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 28, H * 0.44);
    ctx.lineTo(cx, H * 0.5);
    ctx.lineTo(cx - 28, H * 0.56);
    ctx.stroke();
  }

  // Polar caps
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, 24);
  ctx.fillRect(0, H - 24, W, 24);

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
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
  const key = `jersey_${kit.primary}_${kit.secondary}_${kit.accent}_${kit.pattern}_${number}_${isKeeper ? 1 : 0}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 512;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Base primary fabric
  ctx.fillStyle = kit.primary;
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
      ctx.fillRect(W * 0.75 - 78, 86, 156, 290);
      ctx.strokeStyle = kit.accent;
      ctx.lineWidth = 4;
      ctx.strokeRect(W * 0.75 - 78, 86, 156, 290);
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
      ctx.fillRect(W * 0.75 - 74, 96, 148, 260);
    }
  } else if (kit.pattern === 'sash') {
    ctx.save();
    ctx.fillStyle = kit.secondary;
    // Front sash across u = 0.25 (x = 128)
    ctx.beginPath();
    ctx.moveTo(45, 0);
    ctx.lineTo(105, 0);
    ctx.lineTo(220, H);
    ctx.lineTo(160, H);
    ctx.closePath();
    ctx.fill();
    // Back sash across u = 0.75 (x = 384)
    ctx.beginPath();
    ctx.moveTo(300, 0);
    ctx.lineTo(360, 0);
    ctx.lineTo(475, H);
    ctx.lineTo(415, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (kit.pattern === 'sleeves') {
    // Contrasting shoulder yoke & side mesh panels
    ctx.fillStyle = kit.secondary;
    ctx.fillRect(0, 0, W, 62);
    ctx.fillRect(0, 0, 26, H);
    ctx.fillRect(W * 0.5 - 26, 0, 52, H);
    ctx.fillRect(W - 26, 0, 26, H);
  }

  // Subtle athletic side vents & mesh texture lines
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < H; y += 6) {
    ctx.fillRect(0, y, W, 1);
  }

  // Collar trim at top (v = 1 -> canvasY = 0)
  ctx.fillStyle = kit.accent;
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = kit.secondary;
  ctx.fillRect(0, 34, W, 10);

  // Subtle bottom waist hem trim
  ctx.fillStyle = kit.accent;
  ctx.fillRect(0, H - 14, W, 14);

  // Front Chest Details (centered at x = 128)
  const frontX = W * 0.25;
  // Team crest on left chest (player's left = toward u=0.5 -> +X in canvas)
  ctx.fillStyle = kit.accent;
  ctx.beginPath();
  ctx.arc(frontX + 36, 130, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Official / Keeper chest badge or subtle front sponsor bar
  if (number <= 0) {
    // Match official chest pocket & badge
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(frontX - 42, 114, 34, 42);
    ctx.strokeStyle = kit.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(frontX - 42, 114, 34, 42);
  } else {
    // Subtle athletic sponsor stripe on chest
    const chestTone = getRelativeLuminance(kit.primary) > 0.55 ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.82)';
    ctx.fillStyle = chestTone;
    ctx.fillRect(frontX - 54, 210, 108, 22);
    if (isKeeper) {
      ctx.fillStyle = kit.accent;
      ctx.fillRect(frontX - 40, 240, 80, 7);
    }
  }

  // Back Squad Number (centered at x = 384)
  if (number > 0) {
    const backX = W * 0.75;
    const isLightBg = getRelativeLuminance(kit.primary) > 0.55;
    const numColor =
      isLightBg
        ? '#0f172a'
        : getRelativeLuminance(kit.accent) > 0.45
          ? '#ffffff'
          : '#f8fafc';
    const outlineColor = isLightBg ? '#ffffff' : '#090d16';

    ctx.save();
    ctx.font = '900 185px "Arial Narrow", "Roboto Condensed", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14;
    ctx.strokeStyle = outlineColor;
    ctx.strokeText(String(number), backX, 240);
    ctx.fillStyle = numColor;
    ctx.fillText(String(number), backX, 240);

    // Subtle Premier League name bar above number
    ctx.fillStyle = numColor;
    ctx.fillRect(backX - 56, 104, 112, 16);
    ctx.restore();
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Illuminated perimeter LED stadium ad board graphic.
 */
export function createLedBoardTexture(homeCode: string, awayCode: string): THREE.CanvasTexture {
  const key = `led_board_${homeCode}_${awayCode}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 128;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Deep LED cabinet background
  const bg = ctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0, '#070c18');
  bg.addColorStop(0.25, '#0d1b36');
  bg.addColorStop(0.5, '#071224');
  bg.addColorStop(0.75, '#111d3a');
  bg.addColorStop(1, '#070c18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Top & bottom neon LED accent strips
  ctx.fillStyle = '#00e5ff';
  ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, H - 6, W, 6);

  // Diagonal broadcast chevron blocks
  ctx.fillStyle = 'rgba(0, 229, 255, 0.16)';
  for (let x = 30; x < W; x += 256) {
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x + 28, 6);
    ctx.lineTo(x + 6, H - 6);
    ctx.lineTo(x - 22, H - 6);
    ctx.closePath();
    ctx.fill();
  }

  ctx.textBaseline = 'middle';
  ctx.font = '800 36px "Inter", "Segoe UI", Arial, sans-serif';

  // Segment 1: Matchup
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${homeCode}  vs  ${awayCode}`, 64, H * 0.52);

  // Segment 2: Stockley Park VOR
  ctx.fillStyle = '#00e5ff';
  ctx.fillText('STOCKLEY PARK  //  VAR', 345, H * 0.52);

  // Segment 3: SAOT / GLT
  ctx.fillStyle = '#10b981';
  ctx.fillText('SAOT 3D CALIBRATION', 720, H * 0.52);

  // Subtle LED pixel matrix scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  for (let y = 0; y < H; y += 4) {
    ctx.fillRect(0, y, W, 1);
  }

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Repeatable diamond-mesh goal net texture with alpha transparency.
 */
export function createGoalNetTexture(): THREE.CanvasTexture {
  const key = 'goal_net_diamond_256_v1';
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

  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.lineWidth = 4.5;

  const step = 32;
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

  const tex = configureTexture(canvas, THREE.SRGBColorSpace, 4);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 4);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Tangent-space normal map (1024x512, NoColorSpace) with mowed stripe
 * directionality and high-frequency grass blade micro-ridges.
 */
export function createPitchNormalTexture(): THREE.CanvasTexture {
  const key = 'pitch_normal_1024x512_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 512;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.NoColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  // Precompute scalar turf blade height-field so central differences are crisp and sharp
  const heights = new Float32Array(W * H);
  for (let py = 0; py < H; py++) {
    const rowOffset = py * W;
    const worldZ = (py / H - 0.5) * PITCH.WIDTH;
    const absZ = Math.abs(worldZ);
    for (let px = 0; px < W; px++) {
      const worldX = (px / W - 0.5) * PITCH.LENGTH;
      const absX = Math.abs(worldX);

      const fine = hash2d(px * 0.97, py * 0.97);
      const blade = hash2d(px * 1.43, Math.floor(py * 0.45));
      const tuft = hash2d(Math.floor(px * 0.32), Math.floor(py * 0.32));
      const bladeWave =
        Math.sin(px * 1.38 + tuft * 4.2) * 0.48 +
        Math.cos(py * 1.52 + fine * 2.5) * 0.36;
      let h = fine * 0.55 + blade * 0.25 + tuft * 0.2 + bladeWave * 0.42;

      // Subtle cleat scuff groove depressions inside penalty boxes & goalmouths
      if (absX > 36.2 && absX < 52.2 && absZ < 17.5) {
        const cellX = Math.floor(worldX * 2.3);
        const cellZ = Math.floor(worldZ * 2.3);
        if (hash2d(cellX + 17.3, cellZ + 41.9) > 0.87) {
          const localU = (worldX * 2.3 - cellX) - 0.5;
          const localV = (worldZ * 2.3 - cellZ) - 0.5;
          const scuffDist = Math.hypot(localU * 1.4, localV * 0.7);
          if (scuffDist < 0.28) {
            h -= (1 - scuffDist / 0.28) * 0.65;
          }
        }
      }

      heights[rowOffset + px] = h;
    }
  }

  const img = ctx.createImageData(W, H);
  const data = img.data;
  const stripeCountX = 20;
  const stripeCountZ = 14;
  const microStrength = 0.72;

  for (let py = 0; py < H; py++) {
    const zNorm = py / H;
    const worldZ = (zNorm - 0.5) * PITCH.WIDTH;
    const absZ = Math.abs(worldZ);
    const zBand = Math.floor(zNorm * stripeCountZ) % 2;
    const pyUp = py > 0 ? py - 1 : py;
    const pyDn = py < H - 1 ? py + 1 : py;

    for (let px = 0; px < W; px++) {
      const xNorm = px / W;
      const worldX = (xNorm - 0.5) * PITCH.LENGTH;
      const absX = Math.abs(worldX);
      const xBand = Math.floor(xNorm * stripeCountX) % 2;
      const pxL = px > 0 ? px - 1 : px;
      const pxR = px < W - 1 ? px + 1 : px;

      const hL = heights[py * W + pxL];
      const hR = heights[py * W + pxR];
      const hUp = heights[pyUp * W + px];
      const hDn = heights[pyDn * W + px];

      // Flatten grass blade relief inside muddy/worn goalmouth & penalty spot regions
      const goalMouthDist = Math.hypot((absX - 50.8) * 0.72, absZ * 0.48);
      const penSpotDist = Math.hypot(absX - PITCH.RIGHT_PENALTY_SPOT_X, absZ);
      let wearFlatten = goalMouthDist < 3.1 ? 1 - (1 - goalMouthDist / 3.1) * 0.58 : 1.0;
      if (penSpotDist < 1.1) {
        wearFlatten = Math.min(wearFlatten, 1 - (1 - penSpotDist / 1.1) * 0.42);
      }

      // Tangent slopes + directional roller lean per mowed stripe
      const mowBiasX = (xBand === 0 ? 0.16 : -0.16) * wearFlatten;
      const mowBiasY = (zBand === 0 ? 0.05 : -0.05) * wearFlatten;

      let nx = (hL - hR) * microStrength * wearFlatten + mowBiasX;
      let ny = (hDn - hUp) * microStrength * wearFlatten + mowBiasY;
      let nz = 1.0;

      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (py * W + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(canvas, THREE.NoColorSpace, 8);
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
  const key = `shorts_num_${shortsColor}_${accentColor}_${number}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const S = 128;
  const canvas = createCanvas(S, S);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = configureTexture(canvas, THREE.SRGBColorSpace);
    textureCache.set(key, fallback);
    return fallback;
  }

  ctx.fillStyle = shortsColor;
  ctx.fillRect(0, 0, S, S);

  // Subtle fabric texture
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  for (let y = 0; y < S; y += 6) {
    ctx.fillRect(0, y, S, 1);
  }

  // Shorts hem accent trim
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, S - 14, S, 14);

  if (number > 0) {
    const isLight = getRelativeLuminance(shortsColor) > 0.52;
    const fill = isLight ? '#0f172a' : '#f8fafc';
    const stroke = isLight ? '#ffffff' : '#090d16';

    ctx.font = '900 68px "Arial Narrow", "Roboto Condensed", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = stroke;
    ctx.strokeText(String(number), S * 0.5, S * 0.48);
    ctx.fillStyle = fill;
    ctx.fillText(String(number), S * 0.5, S * 0.48);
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
