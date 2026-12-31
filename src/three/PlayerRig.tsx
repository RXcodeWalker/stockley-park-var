import React, { MutableRefObject, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { evaluateActorPose } from '../engine/poseInterpolator';
import { PlaybackRefState } from '../types/ui';
import {
  ActorConfig,
  HairStyleName,
  KitStyle,
  StadiumVerdictState,
} from '../types/var';
import {
  BeardVariant,
  calibrateBroadcastKitColor,
  createAthleticTapeNormalMap,
  createBeardStubbleAlphaMap,
  createGoalkeeperGloveTexture,
  createHairFadeAlphaMap,
  createHairNormalMap,
  createHeadSkinAlbedoMap,
  createHeadSkinRoughnessMap,
  createJerseyNormalMap,
  createJerseyRoughnessMap,
  createJerseyTexture,
  createShortsNormalMap,
  createShortsNumberTexture,
  createSkinAlbedoMap,
  createSkinNormalMap,
  createSkinRoughnessMap,
  createSockKnitNormalMap,
} from './textures';

export interface PlayerRigProps {
  actor: ActorConfig;
  homeKit: KitStyle;
  awayKit: KitStyle;
  playbackRef: MutableRefObject<PlaybackRefState>;
  saotEnabled: boolean;
  showKeySubjectRing?: boolean;
  stadiumVerdict?: StadiumVerdictState | null;
}

interface RaycastTag {
  actorId: string;
  actorName: string;
  actorTeam: ActorConfig['team'];
  bodyPart: string;
}

const REFEREE_KIT: KitStyle = {
  primary: '#151a24',
  secondary: '#263042',
  shorts: '#0f131a',
  socks: '#151a24',
  accent: '#38bdf8',
  pattern: 'solid',
};

const HAIR_STYLES: readonly HairStyleName[] = [
  'short',
  'fade',
  'curly',
  'buzz',
  'slick',
  'ponytail',
];

const IRIS_COLORS: readonly string[] = [
  '#3b2618',
  '#4f321e',
  '#2d1d14',
  '#564026',
  '#485866',
  '#504830',
];

function hashActorId(id: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function resolveHairStyle(actor: ActorConfig): HairStyleName {
  if (actor.hairStyle) return actor.hairStyle;
  return HAIR_STYLES[hashActorId(actor.id) % HAIR_STYLES.length];
}

function resolveBeardVariant(actor: ActorConfig): BeardVariant {
  const bucket = hashActorId(`${actor.id}_beard`) % 20;
  if (bucket < 7) return 'none'; // 35%
  if (bucket < 12) return 'stubble'; // 25%
  if (bucket < 17) return 'beard'; // 25%
  return 'goatee'; // 15%
}

function resolveIrisColor(actor: ActorConfig): string {
  return IRIS_COLORS[hashActorId(`${actor.id}_iris`) % IRIS_COLORS.length];
}

function blendHex(hexA: string, hexB: string, t: number): string {
  const a = new THREE.Color(hexA);
  const b = new THREE.Color(hexB);
  a.lerp(b, t);
  return `#${a.getHexString()}`;
}

function deriveSkinSheenColor(skinTone: string): string {
  // Blend toward warm subdermal peach/amber so deeper skin never gets milky white rim bounce
  return blendHex(skinTone, '#e58e66', 0.42);
}

function deriveLipColor(skinTone: string): string {
  return blendHex(skinTone, '#6a3936', 0.48);
}

function deriveHairSheenColor(hairColor: string): string {
  const c = new THREE.Color(hairColor);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.l > 0.45) {
    return blendHex(hairColor, '#f0dfb4', 0.42); // Warm golden sheen for blonde/light hair
  }
  return blendHex(hairColor, '#6e6056', 0.36); // Natural warm espresso/slate sheen for dark hair
}

function calibrateKitStyle(kit: KitStyle): KitStyle {
  return {
    ...kit,
    primary: calibrateBroadcastKitColor(kit.primary),
    secondary: calibrateBroadcastKitColor(kit.secondary),
    shorts: calibrateBroadcastKitColor(kit.shorts),
    socks: calibrateBroadcastKitColor(kit.socks),
    accent: calibrateBroadcastKitColor(kit.accent),
  };
}

function resolveActorKit(actor: ActorConfig, homeKit: KitStyle, awayKit: KitStyle): KitStyle {
  if (actor.team === 'official') {
    return calibrateKitStyle(REFEREE_KIT);
  }
  const teamKit = actor.team === 'home' ? homeKit : awayKit;
  if (actor.role === 'goalkeeper') {
    const primaryLower = teamKit.primary.toLowerCase();
    const isGreenish =
      primaryLower.includes('16') ||
      primaryLower.includes('22') ||
      primaryLower.includes('84') ||
      primaryLower.includes('a3');
    const keeperPrimary = isGreenish ? '#f97316' : '#84cc16';
    return calibrateKitStyle({
      primary: keeperPrimary,
      secondary: '#0f172a',
      shorts: '#0f172a',
      socks: keeperPrimary,
      accent: actor.glovesColor ?? '#f1f5f9',
      pattern: 'sleeves',
    });
  }
  return calibrateKitStyle(teamKit);
}

function getSaotColor(actor: ActorConfig): string {
  if (actor.role === 'defender') return '#3b82f6';
  if (actor.role === 'attacker') return '#ff2e4c';
  if (actor.role === 'goalkeeper') return '#00e5ff';
  return '#f59e0b';
}

function smoothUnit(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ============================================================================
// Shared Sculpted Athletic Geometries (allocated once per module, zero leaks)
// ============================================================================

const JERSEY_NORMAL_SCALE = new THREE.Vector2(0.38, 0.38);
const SHORTS_NORMAL_SCALE = new THREE.Vector2(0.34, 0.34);
const SOCK_NORMAL_SCALE = new THREE.Vector2(0.42, 0.42);
const TAPE_NORMAL_SCALE = new THREE.Vector2(0.28, 0.28);
const SKIN_NORMAL_SCALE = new THREE.Vector2(0.16, 0.16);
const HEAD_SKIN_NORMAL_SCALE = new THREE.Vector2(0.14, 0.14);
const HAIR_NORMAL_SCALE = new THREE.Vector2(0.38, 0.38);

let sharedPelvisAOTex: THREE.CanvasTexture | null = null;
let sharedBootAOTex: THREE.CanvasTexture | null = null;

/**
 * Soft forest-tinted ambient occlusion pool beneath a player's torso/pelvis.
 * Dark olive-black core blends naturally into illuminated green turf without grey sticker halos.
 */
function getPlayerContactAOTexture(): THREE.CanvasTexture {
  if (sharedPelvisAOTex) return sharedPelvisAOTex;
  const size = 128;
  const half = size * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0.0, 'rgba(2, 10, 5, 0.72)');
    grad.addColorStop(0.28, 'rgba(2, 11, 5, 0.52)');
    grad.addColorStop(0.56, 'rgba(3, 12, 6, 0.24)');
    grad.addColorStop(0.8, 'rgba(3, 12, 6, 0.06)');
    grad.addColorStop(1.0, 'rgba(3, 12, 6, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedPelvisAOTex = tex;
  return tex;
}

/**
 * Crisp elongated elliptical soleplate contact AO for planted boots & stud pockets.
 */
function getBootContactAOTexture(): THREE.CanvasTexture {
  if (sharedBootAOTex) return sharedBootAOTex;
  const size = 128;
  const half = size * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    // Heel pocket occlusion
    const heelGrad = ctx.createRadialGradient(half * 0.62, half, 1, half * 0.62, half, half * 0.48);
    heelGrad.addColorStop(0.0, 'rgba(1, 8, 4, 0.85)');
    heelGrad.addColorStop(0.45, 'rgba(2, 10, 5, 0.42)');
    heelGrad.addColorStop(1.0, 'rgba(2, 10, 5, 0.0)');
    ctx.fillStyle = heelGrad;
    ctx.fillRect(0, 0, size, size);

    // Forefoot stud pocket occlusion (slightly stronger & wider)
    const foreGrad = ctx.createRadialGradient(half * 1.24, half, 2, half * 1.24, half, half * 0.62);
    foreGrad.addColorStop(0.0, 'rgba(1, 8, 4, 0.92)');
    foreGrad.addColorStop(0.38, 'rgba(2, 10, 5, 0.54)');
    foreGrad.addColorStop(0.75, 'rgba(2, 10, 5, 0.14)');
    foreGrad.addColorStop(1.0, 'rgba(2, 10, 5, 0.0)');
    ctx.fillStyle = foreGrad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedBootAOTex = tex;
  return tex;
}

let sharedTorsoGeo: THREE.BufferGeometry | null = null;
let sharedHeadGeo: THREE.BufferGeometry | null = null;
let sharedUpperArmGeo: THREE.BufferGeometry | null = null;
let sharedForearmGeo: THREE.BufferGeometry | null = null;
let sharedThighBareGeo: THREE.BufferGeometry | null = null;
let sharedCalfSockGeo: THREE.BufferGeometry | null = null;
let sharedBootUpperGeo: THREE.BufferGeometry | null = null;
let sharedSoleplateGeo: THREE.BufferGeometry | null = null;

/**
 * Anatomically sculpted cranium/face base preserving exact SphereGeometry UVs
 * (u=0.5 front +X, v=1 top crown, v=0 chin base). Subtle cheekbone/jaw taper,
 * brow-ridge contour, gentle orbital recesses, and smooth occipital profile.
 */
function getSculptedHeadGeometry(): THREE.BufferGeometry {
  if (sharedHeadGeo) return sharedHeadGeo;
  const geo = new THREE.SphereGeometry(0.105, 28, 22);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const u = uv.getX(i);
    const v = uv.getY(i);

    // Subtle lower-face jawline & cheek taper (preserving forehead width)
    const jawT = v < 0.48 ? (0.48 - v) / 0.48 : 0;
    const frontFactor = x > 0 ? Math.min(1, x / 0.105) : 0;
    z *= 1 - jawT * 0.16 * (0.45 + 0.55 * frontFactor);

    // Subtle temple flatten flanking the brow/forehead (u ~ 0.34 / 0.66)
    const templeEnv =
      (Math.exp(-Math.pow((u - 0.33) / 0.065, 2)) +
        Math.exp(-Math.pow((u - 0.67) / 0.065, 2))) *
      Math.exp(-Math.pow((v - 0.56) / 0.16, 2));
    z *= 1 - templeEnv * 0.055;

    // Gentle malar cheekbone swell flanking lower front face
    const cheekEnv =
      (Math.exp(-Math.pow((u - 0.415) / 0.048, 2)) +
        Math.exp(-Math.pow((u - 0.585) / 0.048, 2))) *
      Math.exp(-Math.pow((v - 0.445) / 0.055, 2));
    x += cheekEnv * 0.0042;
    z += Math.sign(z) * cheekEnv * 0.0038;

    // Subtle brow-ridge forward contour
    const browEnv =
      Math.exp(-Math.pow((u - 0.5) / 0.115, 2)) *
      Math.exp(-Math.pow((v - 0.555) / 0.036, 2));
    x += browEnv * 0.0048;

    // Softly recessed eye sockets around u ~ 0.448 / 0.552, v ~ 0.505
    const eyeSocketL =
      Math.exp(-Math.pow((u - 0.448) / 0.032, 2)) *
      Math.exp(-Math.pow((v - 0.505) / 0.032, 2));
    const eyeSocketR =
      Math.exp(-Math.pow((u - 0.552) / 0.032, 2)) *
      Math.exp(-Math.pow((v - 0.505) / 0.032, 2));
    x -= (eyeSocketL + eyeSocketR) * 0.0052;

    // Subtle occipital back-of-head fullness (u near 0 or 1)
    const backDist = Math.min(u, 1 - u);
    const occiputEnv =
      Math.exp(-Math.pow(backDist / 0.14, 2)) *
      Math.exp(-Math.pow((v - 0.54) / 0.18, 2));
    x -= occiputEnv * 0.0045;

    // Soft slight chin/front projection just below mouth plane
    const chinEnv =
      Math.exp(-Math.pow((u - 0.5) / 0.06, 2)) *
      Math.exp(-Math.pow((v - 0.34) / 0.06, 2));
    x += chinEnv * 0.0032;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  sharedHeadGeo = geo;
  return geo;
}

/**
 * V-taper athletic footballer torso preserving exact CylinderGeometry UVs
 * (u=0.25 front chest, u=0.75 back squad number).
 */
function getAthleticTorsoGeometry(): THREE.BufferGeometry {
  if (sharedTorsoGeo) return sharedTorsoGeo;
  const geo = new THREE.CylinderGeometry(1, 1, 0.46, 28, 12, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i); // sin(theta)
    const uy = pos.getY(i); // [-0.23 .. +0.23]
    const uz = pos.getZ(i); // cos(theta)
    const t = Math.max(0, Math.min(1, (uy + 0.23) / 0.46));

    // Lateral width (Z): athletic nipped waist flaring to broad lats/shoulders with soft trapezius roll
    const waistDip = Math.exp(-Math.pow((t - 0.24) / 0.2, 2)) * 0.018;
    const upperBroad = smoothUnit((t - 0.22) / 0.62) * 0.058;
    const shoulderRoll = t > 0.86 ? Math.pow((t - 0.86) / 0.14, 1.35) * 0.02 : 0;
    const rz = 0.154 - waistDip + upperBroad - shoulderRoll;

    // Front-back depth (X): chest/pec volume on +X, subtle abdominal taper, shoulder blade contour on -X
    const ribExpand = smoothUnit((t - 0.26) / 0.5) * 0.025;
    const topTaper = t > 0.85 ? Math.pow((t - 0.85) / 0.15, 1.3) * 0.022 : 0;
    const rxBase = 0.112 - waistDip * 0.58 + ribExpand - topTaper;
    const pecFactor = ux > 0 ? ux * Math.exp(-Math.pow((t - 0.72) / 0.17, 2)) * 0.02 : 0;
    const latBack = ux < 0 ? -ux * Math.exp(-Math.pow((t - 0.74) / 0.21, 2)) * 0.012 : 0;
    // Slight spine groove dip along mid-back (-X, z ~ 0)
    const spineDip =
      ux < -0.5 ? Math.exp(-Math.pow(uz / 0.35, 2)) * Math.exp(-Math.pow((t - 0.52) / 0.32, 2)) * 0.005 : 0;

    pos.setXYZ(i, ux * (rxBase + pecFactor + latBack - spineDip), uy, uz * rz);
  }
  geo.computeVertexNormals();
  sharedTorsoGeo = geo;
  return geo;
}

function getTaperedUpperArmGeometry(): THREE.BufferGeometry {
  if (sharedUpperArmGeo) return sharedUpperArmGeo;
  const geo = new THREE.CylinderGeometry(1, 1, 0.135, 16, 8, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (uy + 0.0675) / 0.135));
    const bicepSwell = Math.sin(t * Math.PI) * 0.006;
    const tricepBack = ux < 0 ? -ux * Math.sin(t * Math.PI) * 0.003 : 0;
    const r = mix(0.0385, 0.0465, t) + bicepSwell;
    pos.setXYZ(i, ux * (r * 1.05 + tricepBack), uy, uz * r * 0.94);
  }
  geo.computeVertexNormals();
  sharedUpperArmGeo = geo;
  return geo;
}

function getTaperedForearmGeometry(): THREE.BufferGeometry {
  if (sharedForearmGeo) return sharedForearmGeo;
  const geo = new THREE.CylinderGeometry(1, 1, 0.24, 16, 8, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (uy + 0.12) / 0.24));
    const muscle = t > 0.42 ? Math.sin(((t - 0.42) / 0.58) * Math.PI) * 0.0048 : 0;
    const r = mix(0.0265, 0.0425, Math.pow(t, 0.8)) + muscle;
    pos.setXYZ(i, ux * r * 1.05, uy, uz * r * 0.9);
  }
  geo.computeVertexNormals();
  sharedForearmGeo = geo;
  return geo;
}

function getSculptedThighGeometry(): THREE.BufferGeometry {
  if (sharedThighBareGeo) return sharedThighBareGeo;
  const geo = new THREE.CylinderGeometry(1, 1, 0.22, 18, 8, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (uy + 0.11) / 0.22));
    const quadBulge = ux > 0 ? ux * Math.sin(t * Math.PI) * 0.011 : 0;
    const hamstring = ux < 0 ? -ux * Math.exp(-Math.pow((t - 0.62) / 0.34, 2)) * 0.005 : 0;
    const r = mix(0.055, 0.075, Math.pow(t, 0.84));
    pos.setXYZ(i, ux * (r * 1.04 + quadBulge + hamstring), uy, uz * r * 0.96);
  }
  geo.computeVertexNormals();
  sharedThighBareGeo = geo;
  return geo;
}

function getSculptedCalfGeometry(): THREE.BufferGeometry {
  if (sharedCalfSockGeo) return sharedCalfSockGeo;
  const geo = new THREE.CylinderGeometry(1, 1, 0.3, 18, 10, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (uy + 0.15) / 0.3)); // 0=ankle, 1=upper calf
    // Anatomical gastrocnemius calf fullness posteriorly (-X) and slim Achilles taper near ankle
    const calfCurve = Math.exp(-Math.pow((t - 0.68) / 0.21, 2));
    const achillesTaper = t < 0.28 ? (1 - t / 0.28) * 0.004 : 0;
    const backBulge = ux < 0 ? -ux * calfCurve * 0.017 : 0;
    const r = mix(0.037, 0.055, smoothUnit(t * 1.15)) + calfCurve * 0.0065 - achillesTaper;
    pos.setXYZ(i, ux * (r * 1.02 + backBulge), uy, uz * r * 0.93);
  }
  geo.computeVertexNormals();
  sharedCalfSockGeo = geo;
  return geo;
}

function bootHalfWidth(tX: number): number {
  if (tX < 0.35) {
    return mix(0.035, 0.0335, tX / 0.35);
  } else if (tX < 0.72) {
    return mix(0.0335, 0.0445, smoothUnit((tX - 0.35) / 0.37));
  }
  return mix(0.0445, 0.019, smoothUnit((tX - 0.72) / 0.28));
}

function bootEndRound(tX: number): number {
  if (tX > 0.82) return Math.sqrt(Math.max(0.08, 1 - Math.pow((tX - 0.82) / 0.18, 2)));
  if (tX < 0.1) return Math.sqrt(Math.max(0.18, 1 - Math.pow((0.1 - tX) / 0.1, 2)));
  return 1;
}

function getCurvedBootGeometry(): THREE.BufferGeometry {
  if (sharedBootUpperGeo) return sharedBootUpperGeo;
  const geo = new THREE.BoxGeometry(1, 1, 1, 18, 6, 8);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i); // [-0.5 .. +0.5]
    const v = pos.getY(i); // [-0.5 .. +0.5]
    const w = pos.getZ(i); // [-0.5 .. +0.5]

    const tX = u + 0.5; // 0 = heel back, 1 = toe tip
    const tY = v + 0.5; // 0 = sole bottom, 1 = upper crest
    const wNorm = w * 2; // [-1 .. +1]

    const halfW = bootHalfWidth(tX);
    const endRound = bootEndRound(tX);

    // Dorsal arch curve from collar down along vamp to low aerodynamic toe box
    let topY = 0.004;
    if (tX < 0.22) {
      topY = mix(0.007, -0.008, tX / 0.22);
    } else if (tX < 0.42) {
      topY = mix(-0.008, 0.002, smoothUnit((tX - 0.22) / 0.2));
    } else {
      topY = mix(0.002, -0.039, Math.pow((tX - 0.42) / 0.58, 1.12));
    }

    const toeSpring = tX > 0.74 ? Math.pow((tX - 0.74) / 0.26, 2) * 0.0085 : 0;
    const botY = -0.064 + toeSpring;

    // Cross-sectional bevel rounding along upper instep
    const domeFactor = tY > 0.32 ? Math.sqrt(Math.max(0.14, 1 - Math.pow(wNorm, 2) * 0.58)) : 1;
    const widthTaperTop = tY > 0.48 ? mix(1.0, 0.72, (tY - 0.48) * 1.92) : 1.0;

    const outX = mix(-0.048, 0.186, tX);
    const outY = mix(botY, topY, tY) - (1 - domeFactor) * 0.0125 * tY;
    const outZ = wNorm * halfW * endRound * widthTaperTop;

    pos.setXYZ(i, outX, outY, outZ);
  }
  geo.computeVertexNormals();
  sharedBootUpperGeo = geo;
  return geo;
}

/**
 * Contoured TPU soleplate matching the exact curved boot footprint & toe spring.
 */
function getContouredSoleplateGeometry(): THREE.BufferGeometry {
  if (sharedSoleplateGeo) return sharedSoleplateGeo;
  const geo = new THREE.BoxGeometry(1, 1, 1, 16, 2, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const tX = pos.getX(i) + 0.5;
    const tY = pos.getY(i) + 0.5;
    const wNorm = pos.getZ(i) * 2;

    const halfW = bootHalfWidth(tX) * 1.02;
    const endRound = bootEndRound(tX);
    const toeSpring = tX > 0.74 ? Math.pow((tX - 0.74) / 0.26, 2) * 0.0085 : 0;
    // Slight midfoot arch narrowing / bevel for realistic speed-boot plate
    const archPinch = tX > 0.32 && tX < 0.58 ? 1 - Math.sin(((tX - 0.32) / 0.26) * Math.PI) * 0.16 : 1;

    const outX = mix(-0.046, 0.182, tX);
    const outY = mix(-0.072 + toeSpring, -0.061 + toeSpring, tY);
    const outZ = wNorm * halfW * endRound * archPinch;

    pos.setXYZ(i, outX, outY, outZ);
  }
  geo.computeVertexNormals();
  sharedSoleplateGeo = geo;
  return geo;
}

const CURL_OFFSETS: ReadonlyArray<[number, number, number, number]> = [
  [0.0, 0.212, 0.0, 0.052],
  [0.042, 0.195, -0.036, 0.046],
  [0.042, 0.195, 0.036, 0.046],
  [-0.038, 0.198, -0.042, 0.048],
  [-0.038, 0.198, 0.042, 0.048],
  [-0.068, 0.168, 0.0, 0.047],
  [0.015, 0.205, -0.062, 0.042],
  [0.015, 0.205, 0.062, 0.042],
];

const HAIR_FADE_CAP_SCALE: [number, number, number] = [1.065, 1.072, 0.942];
const HAIR_CAP_POS: [number, number, number] = [-0.0065, 0.1195, 0];

const ActorHairMesh: React.FC<{
  style: HairStyleName;
  hairColor: string;
  accentColor: string;
  hairNormalMap: THREE.CanvasTexture;
  hairFadeAlphaMap: THREE.CanvasTexture;
  hairSheenColor: string;
  headTag: RaycastTag;
}> = React.memo(
  ({
    style,
    hairColor,
    accentColor,
    hairNormalMap,
    hairFadeAlphaMap,
    hairSheenColor,
    headTag,
  }) => {
    switch (style) {
      case 'buzz':
        return (
          <group>
            {/* Feathered hairline fade cap tightly hugging cranium */}
            <mesh
              position={HAIR_CAP_POS}
              scale={HAIR_FADE_CAP_SCALE}
              renderOrder={1}
              userData={headTag}
            >
              <sphereGeometry args={[0.105, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
              <meshPhysicalMaterial
                color={hairColor}
                alphaMap={hairFadeAlphaMap}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                transparent
                depthWrite={false}
                roughness={0.93}
                sheen={0.18}
                sheenRoughness={0.82}
                sheenColor={hairSheenColor}
              />
            </mesh>
            {/* Soft crown clipper density */}
            <mesh
              position={[-0.004, 0.194, 0]}
              scale={[0.92, 0.34, 0.8]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.088, 18, 14]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.92}
                sheen={0.22}
                sheenRoughness={0.8}
                sheenColor={hairSheenColor}
              />
            </mesh>
          </group>
        );

      case 'fade':
        return (
          <group>
            {/* Skin-to-hair fade gradient at temples & nape */}
            <mesh
              position={HAIR_CAP_POS}
              scale={HAIR_FADE_CAP_SCALE}
              renderOrder={1}
              userData={headTag}
            >
              <sphereGeometry args={[0.105, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
              <meshPhysicalMaterial
                color={hairColor}
                alphaMap={hairFadeAlphaMap}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                transparent
                depthWrite={false}
                roughness={0.88}
                sheen={0.26}
                sheenRoughness={0.72}
                sheenColor={hairSheenColor}
              />
            </mesh>
            {/* Multi-lobe tapered crop crown */}
            <mesh
              position={[0.001, 0.2, 0]}
              scale={[1.05, 0.46, 0.82]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.083, 20, 14]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.78}
                clearcoat={0.08}
                clearcoatRoughness={0.58}
                sheen={0.36}
                sheenRoughness={0.6}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[0.029, 0.197, 0]}
              rotation={[0, 0, -0.14]}
              scale={[0.92, 0.36, 0.78]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.068, 16, 12]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.76}
                clearcoat={0.1}
                clearcoatRoughness={0.55}
                sheen={0.38}
                sheenRoughness={0.56}
                sheenColor={hairSheenColor}
              />
            </mesh>
            {/* Subtle occipital taper blend */}
            <mesh
              position={[-0.036, 0.184, 0]}
              rotation={[0, 0, 0.34]}
              scale={[0.85, 0.32, 0.74]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.068, 16, 12]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.82}
                sheen={0.3}
                sheenRoughness={0.66}
                sheenColor={hairSheenColor}
              />
            </mesh>
          </group>
        );

      case 'curly':
        return (
          <group>
            {/* Soft tapered hairline perimeter under curl clusters */}
            <mesh
              position={HAIR_CAP_POS}
              scale={HAIR_FADE_CAP_SCALE}
              renderOrder={1}
              userData={headTag}
            >
              <sphereGeometry args={[0.105, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
              <meshPhysicalMaterial
                color={hairColor}
                alphaMap={hairFadeAlphaMap}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                transparent
                depthWrite={false}
                roughness={0.92}
                sheen={0.22}
                sheenRoughness={0.82}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[-0.008, 0.185, 0]}
              scale={[0.98, 0.54, 0.88]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.088, 18, 14]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.9}
                sheen={0.26}
                sheenRoughness={0.78}
                sheenColor={hairSheenColor}
              />
            </mesh>
            {CURL_OFFSETS.map(([cx, cy, cz, cr], idx) => (
              <mesh
                key={`curl_${idx}`}
                position={[cx, cy, cz]}
                scale={[1.04, 0.9, 0.96]}
                castShadow
                userData={headTag}
              >
                <sphereGeometry args={[cr * 0.96, 12, 10]} />
                <meshPhysicalMaterial
                  color={hairColor}
                  normalMap={hairNormalMap}
                  normalScale={HAIR_NORMAL_SCALE}
                  roughness={0.88}
                  clearcoat={0.04}
                  clearcoatRoughness={0.72}
                  sheen={0.28}
                  sheenRoughness={0.76}
                  sheenColor={hairSheenColor}
                />
              </mesh>
            ))}
          </group>
        );

      case 'slick':
        return (
          <group>
            {/* Tapered temple/nape fade base */}
            <mesh
              position={HAIR_CAP_POS}
              scale={HAIR_FADE_CAP_SCALE}
              renderOrder={1}
              userData={headTag}
            >
              <sphereGeometry args={[0.105, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
              <meshPhysicalMaterial
                color={hairColor}
                alphaMap={hairFadeAlphaMap}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                transparent
                depthWrite={false}
                roughness={0.44}
                clearcoat={0.22}
                clearcoatRoughness={0.38}
                sheen={0.4}
                sheenRoughness={0.5}
                sheenColor={hairSheenColor}
              />
            </mesh>
            {/* Layered swept-back pompadour wave lobes */}
            <mesh
              position={[0.01, 0.2, 0]}
              rotation={[0, 0, 0.16]}
              scale={[1.26, 0.44, 0.74]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.072, 18, 14]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.38}
                clearcoat={0.28}
                clearcoatRoughness={0.32}
                sheen={0.46}
                sheenRoughness={0.44}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[-0.036, 0.19, 0]}
              rotation={[0, 0, 0.4]}
              scale={[1.04, 0.38, 0.7]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.068, 16, 12]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.4}
                clearcoat={0.26}
                clearcoatRoughness={0.34}
                sheen={0.44}
                sheenRoughness={0.46}
                sheenColor={hairSheenColor}
              />
            </mesh>
            {/* Subtle side-sweep layering */}
            {([-1, 1] as const).map((side) => (
              <mesh
                key={`slick_side_${side}`}
                position={[-0.008, 0.184, side * 0.044]}
                rotation={[side * 0.22, 0, 0.24]}
                scale={[1.08, 0.26, 0.42]}
                castShadow
                userData={headTag}
              >
                <sphereGeometry args={[0.062, 14, 10]} />
                <meshPhysicalMaterial
                  color={hairColor}
                  normalMap={hairNormalMap}
                  normalScale={HAIR_NORMAL_SCALE}
                  roughness={0.38}
                  clearcoat={0.28}
                  clearcoatRoughness={0.32}
                  sheen={0.44}
                  sheenRoughness={0.44}
                  sheenColor={hairSheenColor}
                />
              </mesh>
            ))}
          </group>
        );

      case 'ponytail':
        return (
          <group>
            <mesh
              position={HAIR_CAP_POS}
              scale={HAIR_FADE_CAP_SCALE}
              renderOrder={1}
              userData={headTag}
            >
              <sphereGeometry args={[0.105, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
              <meshPhysicalMaterial
                color={hairColor}
                alphaMap={hairFadeAlphaMap}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                transparent
                depthWrite={false}
                roughness={0.56}
                clearcoat={0.14}
                clearcoatRoughness={0.48}
                sheen={0.42}
                sheenRoughness={0.52}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[-0.012, 0.194, 0]}
              scale={[1.0, 0.42, 0.84]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.082, 18, 14]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.54}
                clearcoat={0.16}
                clearcoatRoughness={0.46}
                sheen={0.44}
                sheenRoughness={0.5}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[-0.106, 0.142, 0]}
              rotation={[0, 0, 0.65]}
              castShadow
              userData={headTag}
            >
              <torusGeometry args={[0.025, 0.008, 8, 14]} />
              <meshStandardMaterial color={accentColor} roughness={0.48} />
            </mesh>
            <mesh
              position={[-0.138, 0.116, 0]}
              rotation={[0, 0, 0.72]}
              castShadow
              userData={headTag}
            >
              <capsuleGeometry args={[0.027, 0.072, 8, 12]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.56}
                clearcoat={0.12}
                clearcoatRoughness={0.5}
                sheen={0.4}
                sheenRoughness={0.52}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[-0.168, 0.078, 0]}
              rotation={[0, 0, 0.85]}
              castShadow
              userData={headTag}
            >
              <coneGeometry args={[0.024, 0.055, 10]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.62}
                sheen={0.38}
                sheenRoughness={0.58}
                sheenColor={hairSheenColor}
              />
            </mesh>
          </group>
        );

      case 'short':
      default:
        return (
          <group>
            {/* Feathered temple & nape taper cap */}
            <mesh
              position={HAIR_CAP_POS}
              scale={HAIR_FADE_CAP_SCALE}
              renderOrder={1}
              userData={headTag}
            >
              <sphereGeometry args={[0.105, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
              <meshPhysicalMaterial
                color={hairColor}
                alphaMap={hairFadeAlphaMap}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                transparent
                depthWrite={false}
                roughness={0.82}
                clearcoat={0.06}
                clearcoatRoughness={0.62}
                sheen={0.32}
                sheenRoughness={0.64}
                sheenColor={hairSheenColor}
              />
            </mesh>
            {/* Sculpted multi-lobe crown & front fringe volume */}
            <mesh
              position={[-0.008, 0.194, 0]}
              scale={[1.04, 0.4, 0.84]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.082, 18, 14]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.78}
                clearcoat={0.08}
                clearcoatRoughness={0.58}
                sheen={0.34}
                sheenRoughness={0.6}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[0.024, 0.194, 0.008]}
              rotation={[0.08, 0.12, -0.18]}
              scale={[0.96, 0.32, 0.78]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.072, 16, 12]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.76}
                clearcoat={0.08}
                clearcoatRoughness={0.56}
                sheen={0.36}
                sheenRoughness={0.58}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[-0.036, 0.182, 0]}
              rotation={[0, 0, 0.32]}
              scale={[0.88, 0.34, 0.76]}
              castShadow
              userData={headTag}
            >
              <sphereGeometry args={[0.07, 14, 12]} />
              <meshPhysicalMaterial
                color={hairColor}
                normalMap={hairNormalMap}
                normalScale={HAIR_NORMAL_SCALE}
                roughness={0.82}
                sheen={0.3}
                sheenRoughness={0.66}
                sheenColor={hairSheenColor}
              />
            </mesh>
          </group>
        );
    }
  }
);
ActorHairMesh.displayName = 'ActorHairMesh';

const FOREFOOT_STUD_POSITIONS: ReadonlyArray<[number, number, number]> = [
  [0.088, -0.076, -0.026],
  [0.088, -0.076, 0.026],
  [0.122, -0.075, -0.027],
  [0.122, -0.075, 0.027],
  [0.156, -0.071, -0.019],
  [0.156, -0.071, 0.019],
];

const HEEL_STUD_POSITIONS: ReadonlyArray<[number, number, number]> = [
  [-0.032, -0.078, -0.022],
  [-0.032, -0.078, 0.022],
  [0.008, -0.078, -0.024],
  [0.008, -0.078, 0.024],
];

const BootMeshAssembly: React.FC<{
  sideLabel: 'Left Boot' | 'Right Boot';
  bootColor: string;
  sockColor: string;
  accentColor: string;
  sockKnitNormalMap: THREE.CanvasTexture;
  tapeNormalMap: THREE.CanvasTexture;
  showAnkleTape: boolean;
  bootGeo: THREE.BufferGeometry;
  soleplateGeo: THREE.BufferGeometry;
  makeTag: (part: string) => RaycastTag;
}> = React.memo(
  ({
    sideLabel,
    bootColor,
    sockColor,
    accentColor,
    sockKnitNormalMap,
    tapeNormalMap,
    showAnkleTape,
    bootGeo,
    soleplateGeo,
    makeTag,
  }) => {
    const bootTag = useMemo(() => makeTag(sideLabel), [makeTag, sideLabel]);
    return (
      <group>
        {/* Ribbed Knit Grip-Sock Ankle Collar */}
        <mesh castShadow userData={bootTag}>
          <sphereGeometry args={[0.041, 14, 12]} />
          <meshPhysicalMaterial
            color={sockColor}
            normalMap={sockKnitNormalMap}
            normalScale={SOCK_NORMAL_SCALE}
            roughness={0.86}
            sheen={0.28}
            sheenRoughness={0.76}
            sheenColor={sockColor}
          />
        </mesh>
        {/* Clean Cloth Ankle Tape Wrap / Grip-Sock Transition */}
        {showAnkleTape && (
          <mesh position={[0.002, 0.022, 0]} castShadow userData={bootTag}>
            <cylinderGeometry args={[0.04, 0.042, 0.026, 16]} />
            <meshPhysicalMaterial
              color="#ebeae4"
              normalMap={tapeNormalMap}
              normalScale={TAPE_NORMAL_SCALE}
              roughness={0.78}
              sheen={0.14}
              sheenRoughness={0.85}
              sheenColor="#f5f4ef"
            />
          </mesh>
        )}
        {/* Padded Knit Boot Ankle Collar Rim */}
        <mesh position={[0.008, -0.006, 0]} rotation={[0.1, 0, -0.18]} userData={bootTag}>
          <torusGeometry args={[0.038, 0.0105, 10, 20]} />
          <meshPhysicalMaterial
            color={accentColor}
            normalMap={sockKnitNormalMap}
            normalScale={TAPE_NORMAL_SCALE}
            roughness={0.62}
            sheen={0.22}
            sheenRoughness={0.72}
            sheenColor={accentColor}
          />
        </mesh>
        {/* Curved Sculpted Vamp / Heel Counter / Toe Box */}
        <mesh geometry={bootGeo} castShadow receiveShadow userData={bootTag}>
          <meshPhysicalMaterial
            color={bootColor}
            roughness={0.32}
            metalness={0.14}
            clearcoat={0.28}
            clearcoatRoughness={0.35}
          />
        </mesh>
        {/* Heel Counter Reinforcement Cup + Dual Stabilizer Ribs */}
        <mesh position={[-0.028, -0.032, 0]} scale={[0.82, 1.0, 0.96]} castShadow userData={bootTag}>
          <cylinderGeometry args={[0.033, 0.037, 0.056, 14, 1, false, Math.PI * 0.5, Math.PI]} />
          <meshStandardMaterial color={accentColor} roughness={0.36} metalness={0.22} />
        </mesh>
        <mesh position={[-0.044, -0.034, 0]} castShadow userData={bootTag}>
          <boxGeometry args={[0.012, 0.048, 0.01]} />
          <meshStandardMaterial color="#0f172a" roughness={0.38} metalness={0.3} />
        </mesh>
        {/* Sculpted Boot Tongue */}
        <mesh position={[0.038, -0.006, 0]} rotation={[0, 0, -0.56]} castShadow userData={bootTag}>
          <boxGeometry args={[0.058, 0.011, 0.042]} />
          <meshStandardMaterial color={bootColor} roughness={0.42} />
        </mesh>
        {/* Instep Lace Bars (visible in 4x loupe close-ups) */}
        {([0, 1, 2, 3] as const).map((li) => {
          const lx = 0.046 + li * 0.014;
          const ly = -0.006 - li * 0.0068;
          return (
            <mesh
              key={`${sideLabel}_lace_${li}`}
              position={[lx, ly, 0]}
              rotation={[0, 0, -0.45]}
              userData={bootTag}
            >
              <boxGeometry args={[0.0045, 0.0045, 0.032 - li * 0.002]} />
              <meshStandardMaterial color={accentColor} roughness={0.62} />
            </mesh>
          );
        })}
        {/* Sculpted Contoured TPU Soleplate */}
        <mesh geometry={soleplateGeo} castShadow receiveShadow userData={bootTag}>
          <meshStandardMaterial color="#0f172a" roughness={0.34} metalness={0.42} />
        </mesh>
        {/* Subtle metallic midfoot torsion spine */}
        <mesh position={[0.058, -0.068, 0]} userData={bootTag}>
          <boxGeometry args={[0.072, 0.006, 0.022]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.72} />
        </mesh>
        {/* 10-Stud Mixed Traction Layout (4 Heel + 6 Forefoot: Molded Collar + Metallic Tip) */}
        {HEEL_STUD_POSITIONS.map(([sx, sy, sz], sIdx) => (
          <group key={`${sideLabel}_hstud_${sIdx}`} position={[sx, sy, sz]} userData={bootTag}>
            <mesh position={[0, 0.003, 0]}>
              <cylinderGeometry args={[0.0078, 0.0065, 0.008, 8]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.2} />
            </mesh>
            <mesh position={[0, -0.0045, 0]}>
              <cylinderGeometry args={[0.0062, 0.0042, 0.011, 8]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.86} roughness={0.18} />
            </mesh>
          </group>
        ))}
        {FOREFOOT_STUD_POSITIONS.map(([sx, sy, sz], sIdx) => (
          <group key={`${sideLabel}_fstud_${sIdx}`} position={[sx, sy, sz]} userData={bootTag}>
            <mesh position={[0, 0.0025, 0]}>
              <cylinderGeometry args={[0.0072, 0.006, 0.007, 8]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.2} />
            </mesh>
            <mesh position={[0, -0.004, 0]}>
              <cylinderGeometry args={[0.0056, 0.0038, 0.01, 8]} />
              <meshStandardMaterial color="#f1f5f9" metalness={0.86} roughness={0.18} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }
);
BootMeshAssembly.displayName = 'BootMeshAssembly';

const HandAssembly: React.FC<{
  side: 'left' | 'right';
  isKeeper: boolean;
  skinTone: string;
  skinSheenColor: string;
  skinAlbedoMap: THREE.CanvasTexture;
  skinRoughnessMap: THREE.CanvasTexture;
  skinNormalMap: THREE.CanvasTexture;
  gloveColor: string;
  accentColor: string;
  gloveTexture: THREE.CanvasTexture;
  handTag: RaycastTag;
}> = React.memo(
  ({
    side,
    isKeeper,
    skinTone,
    skinSheenColor,
    skinAlbedoMap,
    skinRoughnessMap,
    skinNormalMap,
    gloveColor,
    accentColor,
    gloveTexture,
    handTag,
  }) => {
    const thumbSign = side === 'left' ? 1 : -1;
    if (isKeeper) {
      return (
        <group>
          {/* Keeper Glove Elastic Wrist Cuff + Wrap Strap */}
          <mesh position={[0.004, -0.214, 0]} castShadow userData={handTag}>
            <cylinderGeometry args={[0.036, 0.039, 0.038, 14]} />
            <meshStandardMaterial color={accentColor} roughness={0.56} />
          </mesh>
          <mesh position={[0.005, -0.222, 0]} userData={handTag}>
            <cylinderGeometry args={[0.04, 0.04, 0.016, 14]} />
            <meshStandardMaterial color="#0f172a" roughness={0.44} />
          </mesh>
          {/* Textured High-Grip Padded Latex Palm */}
          <mesh position={[0.012, -0.256, 0]} castShadow receiveShadow userData={handTag}>
            <boxGeometry args={[0.082, 0.068, 0.046]} />
            <meshStandardMaterial
              map={gloveTexture}
              roughness={0.48}
              metalness={0.04}
            />
          </mesh>
          {/* Articulated Padded Finger Segments (4 sculpted tips) */}
          {([-0.028, -0.009, 0.01, 0.028] as const).map((fz, fi) => {
            const fingerLen = fi === 1 || fi === 2 ? 0.05 : fi === 0 ? 0.044 : 0.038;
            return (
              <mesh
                key={`gk_finger_${side}_${fi}`}
                position={[0.018 + fz, -0.286 - fingerLen * 0.34, 0]}
                rotation={[0, 0, 0.1 + (fi - 1.5) * 0.03]}
                castShadow
                userData={handTag}
              >
                <capsuleGeometry args={[0.0105, fingerLen * 0.55, 5, 8]} />
                <meshStandardMaterial map={gloveTexture} roughness={0.48} />
              </mesh>
            );
          })}
          {/* Padded Roll-Finger Thumb Wrap */}
          <mesh
            position={[0.054, -0.256, thumbSign * 0.015]}
            rotation={[0, 0, -0.46]}
            castShadow
            userData={handTag}
          >
            <capsuleGeometry args={[0.0135, 0.034, 5, 8]} />
            <meshStandardMaterial color={gloveColor} roughness={0.48} />
          </mesh>
        </group>
      );
    }

    return (
      <group>
        {/* Wrist Transition */}
        <mesh position={[0.004, -0.228, 0]} castShadow userData={handTag}>
          <sphereGeometry args={[0.0245, 10, 10]} />
          <meshPhysicalMaterial
            color={skinTone}
            map={skinAlbedoMap}
            roughnessMap={skinRoughnessMap}
            roughness={1.0}
            normalMap={skinNormalMap}
            normalScale={SKIN_NORMAL_SCALE}
            sheen={0.28}
            sheenRoughness={0.62}
            sheenColor={skinSheenColor}
          />
        </mesh>
        {/* Sculpted Palm */}
        <mesh position={[0.008, -0.252, 0]} scale={[1.15, 1, 0.72]} castShadow userData={handTag}>
          <boxGeometry args={[0.048, 0.048, 0.048]} />
          <meshPhysicalMaterial
            color={skinTone}
            map={skinAlbedoMap}
            roughnessMap={skinRoughnessMap}
            roughness={1.0}
            normalMap={skinNormalMap}
            normalScale={SKIN_NORMAL_SCALE}
            sheen={0.28}
            sheenRoughness={0.62}
            sheenColor={skinSheenColor}
          />
        </mesh>
        {/* Tapered Finger Block */}
        <mesh
          position={[0.012, -0.288, 0]}
          rotation={[0, 0, 0.12]}
          scale={[1.05, 1, 0.65]}
          castShadow
          userData={handTag}
        >
          <boxGeometry args={[0.046, 0.042, 0.046]} />
          <meshPhysicalMaterial
            color={skinTone}
            map={skinAlbedoMap}
            roughnessMap={skinRoughnessMap}
            roughness={1.0}
            normalMap={skinNormalMap}
            normalScale={SKIN_NORMAL_SCALE}
            sheen={0.28}
            sheenRoughness={0.62}
            sheenColor={skinSheenColor}
          />
        </mesh>
        {/* Articulated Thumb Silhouette */}
        <mesh
          position={[0.038, -0.255, thumbSign * 0.012]}
          rotation={[0, 0, -0.52]}
          castShadow
          userData={handTag}
        >
          <capsuleGeometry args={[0.009, 0.024, 5, 8]} />
          <meshPhysicalMaterial
            color={skinTone}
            map={skinAlbedoMap}
            roughnessMap={skinRoughnessMap}
            roughness={1.0}
            normalMap={skinNormalMap}
            normalScale={SKIN_NORMAL_SCALE}
            sheen={0.28}
            sheenRoughness={0.62}
            sheenColor={skinSheenColor}
          />
        </mesh>
      </group>
    );
  }
);
HandAssembly.displayName = 'HandAssembly';

export const PlayerRig: React.FC<PlayerRigProps> = ({
  actor,
  homeKit,
  awayKit,
  playbackRef,
  saotEnabled,
  showKeySubjectRing = false,
  stadiumVerdict = null,
}) => {
  const isOfficial = actor.role === 'referee' || actor.role === 'assistant';
  const isKeeper = actor.role === 'goalkeeper';
  const isAssistant = actor.role === 'assistant';
  const isReferee = actor.role === 'referee';

  const effectiveKit = useMemo(
    () => resolveActorKit(actor, homeKit, awayKit),
    [actor, homeKit, awayKit]
  );

  const gloveColor = actor.glovesColor ?? '#bef264';

  const jerseyTexture = useMemo(
    () => createJerseyTexture(effectiveKit, isOfficial ? 0 : actor.number, isKeeper),
    [effectiveKit, isOfficial, actor.number, isKeeper]
  );

  const jerseyNormalMap = useMemo(() => createJerseyNormalMap(), []);
  const jerseyRoughnessMap = useMemo(() => createJerseyRoughnessMap(), []);
  const shortsNormalMap = useMemo(() => createShortsNormalMap(), []);
  const sockKnitNormalMap = useMemo(() => createSockKnitNormalMap(), []);
  const tapeNormalMap = useMemo(() => createAthleticTapeNormalMap(), []);
  const skinAlbedoMap = useMemo(() => createSkinAlbedoMap(), []);
  const headSkinAlbedoMap = useMemo(() => createHeadSkinAlbedoMap(), []);
  const skinRoughnessMap = useMemo(() => createSkinRoughnessMap(), []);
  const headSkinRoughnessMap = useMemo(() => createHeadSkinRoughnessMap(), []);
  const skinNormalMap = useMemo(() => createSkinNormalMap(), []);
  const hairNormalMap = useMemo(() => createHairNormalMap(), []);
  const hairFadeAlphaMap = useMemo(() => createHairFadeAlphaMap(), []);

  const gloveTexture = useMemo(
    () => createGoalkeeperGloveTexture(gloveColor, effectiveKit.accent),
    [gloveColor, effectiveKit.accent]
  );

  const shortsNumberTexture = useMemo(
    () =>
      !isOfficial && actor.number > 0
        ? createShortsNumberTexture(effectiveKit.shorts, effectiveKit.accent, actor.number)
        : null,
    [isOfficial, actor.number, effectiveKit.shorts, effectiveKit.accent]
  );

  const pelvisAOTex = useMemo(() => getPlayerContactAOTexture(), []);
  const bootAOTex = useMemo(() => getBootContactAOTexture(), []);

  const torsoGeo = useMemo(() => getAthleticTorsoGeometry(), []);
  const headGeo = useMemo(() => getSculptedHeadGeometry(), []);
  const upperArmGeo = useMemo(() => getTaperedUpperArmGeometry(), []);
  const forearmGeo = useMemo(() => getTaperedForearmGeometry(), []);
  const thighGeo = useMemo(() => getSculptedThighGeometry(), []);
  const calfGeo = useMemo(() => getSculptedCalfGeometry(), []);
  const bootGeo = useMemo(() => getCurvedBootGeometry(), []);
  const soleplateGeo = useMemo(() => getContouredSoleplateGeometry(), []);

  const hairStyle = useMemo(() => resolveHairStyle(actor), [actor]);
  const beardVariant = useMemo(() => resolveBeardVariant(actor), [actor]);
  const beardAlphaMap = useMemo(
    () => (beardVariant !== 'none' ? createBeardStubbleAlphaMap(beardVariant) : null),
    [beardVariant]
  );
  const irisColor = useMemo(() => resolveIrisColor(actor), [actor]);
  const skinSheenColor = useMemo(() => deriveSkinSheenColor(actor.skinTone), [actor.skinTone]);
  const lipColor = useMemo(() => deriveLipColor(actor.skinTone), [actor.skinTone]);
  const innerEarColor = useMemo(
    () => blendHex(actor.skinTone, '#2c1814', 0.42),
    [actor.skinTone]
  );
  const eyelidColor = useMemo(
    () => blendHex(actor.skinTone, '#452822', 0.24),
    [actor.skinTone]
  );
  const hairSheenColor = useMemo(() => deriveHairSheenColor(actor.hairColor), [actor.hairColor]);
  const breathPhase = useMemo(() => (hashActorId(`${actor.id}_breath`) % 628) / 100, [actor.id]);

  const showShinPads = actor.hasShinPads !== false && !isOfficial;

  const sleeveColor =
    effectiveKit.pattern === 'sleeves' ? effectiveKit.secondary : effectiveKit.primary;

  const saotVisible = saotEnabled && Boolean(actor.isKeySubject);
  const saotColor = getSaotColor(actor);

  // Refs for zero-re-render 60fps articulation inside useFrame
  const rootRef = useRef<THREE.Group>(null);
  const pelvisRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const torsoMeshRef = useRef<THREE.Mesh>(null);
  const headRef = useRef<THREE.Group>(null);

  const leftShoulderRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);

  const leftHipRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const leftAnkleRef = useRef<THREE.Group>(null);

  const rightHipRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const rightAnkleRef = useRef<THREE.Group>(null);

  const rootShadowRef = useRef<THREE.Mesh>(null);
  const rootShadowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const leftBootShadowRef = useRef<THREE.Mesh>(null);
  const leftBootShadowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rightBootShadowRef = useRef<THREE.Mesh>(null);
  const rightBootShadowMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const ringRef = useRef<THREE.Mesh>(null);
  const refCardRef = useRef<THREE.Mesh>(null);

  // Scratch kinematic math buffers for boot contact-shadow grounding (zero allocs)
  const scratchEuler = useMemo(() => new THREE.Euler(), []);
  const scratchQuatHip = useMemo(() => new THREE.Quaternion(), []);
  const scratchQuatKnee = useMemo(() => new THREE.Quaternion(), []);
  const scratchQuatAnkle = useMemo(() => new THREE.Quaternion(), []);
  const scratchVecThigh = useMemo(() => new THREE.Vector3(), []);
  const scratchVecShin = useMemo(() => new THREE.Vector3(), []);
  const scratchVecFoot = useMemo(() => new THREE.Vector3(), []);
  const scratchFootFwd = useMemo(() => new THREE.Vector3(), []);
  const scratchLeftFoot = useMemo(() => ({ x: 0, z: -0.11 }), []);
  const scratchRightFoot = useMemo(() => ({ x: 0, z: 0.11 }), []);

  const actorLabel = isOfficial ? actor.name : `#${actor.number} ${actor.name}`;
  const makeTag = useMemo(
    () =>
      (bodyPart: string): RaycastTag => ({
        actorId: actor.id,
        actorName: actorLabel,
        actorTeam: actor.team,
        bodyPart,
      }),
    [actor.id, actorLabel, actor.team]
  );

  const headTag = useMemo(() => makeTag('Head'), [makeTag]);
  const ignoreTag = useMemo(() => ({ ignoreCalibrationRaycast: true }), []);

  useFrame(({ clock }) => {
    const pose = evaluateActorPose(actor, playbackRef.current.timeSec);
    const j = pose.joints;

    let leftShoulderPitch = j.leftShoulderPitch;
    let leftShoulderRoll = j.leftShoulderRoll;
    let leftElbowPitch = j.leftElbowPitch;
    let rightShoulderPitch = j.rightShoulderPitch;
    let rightShoulderRoll = j.rightShoulderRoll;
    let rightElbowPitch = j.rightElbowPitch;

    // Referee OFR TV-rectangle & Yellow/Red Card-Raising Animation
    if (isReferee) {
      if (stadiumVerdict) {
        const ageSec = Math.max(0, (performance.now() - stadiumVerdict.triggeredAtMs) / 1000);
        const hasCard =
          stadiumVerdict.cardToShow === 'yellow' || stadiumVerdict.cardToShow === 'red';

        if (stadiumVerdict.actionType === 'RECOMMEND_OFR') {
          if (ageSec < 0.8) {
            const blendIn = smoothUnit(ageSec / 0.25);
            leftShoulderPitch = mix(leftShoulderPitch, 1.6, blendIn);
            leftShoulderRoll = mix(leftShoulderRoll, 0.28, blendIn);
            leftElbowPitch = mix(leftElbowPitch, -1.45, blendIn);
            rightShoulderPitch = mix(rightShoulderPitch, 1.6, blendIn);
            rightShoulderRoll = mix(rightShoulderRoll, -0.28, blendIn);
            rightElbowPitch = mix(rightElbowPitch, -1.45, blendIn);
          } else {
            const blendOut = smoothUnit((ageSec - 0.8) / 0.35);
            if (hasCard) {
              leftShoulderPitch = mix(1.6, 0.12, blendOut);
              leftShoulderRoll = mix(0.28, 0.18, blendOut);
              leftElbowPitch = mix(-1.45, -0.35, blendOut);
              rightShoulderPitch = mix(1.6, 2.68, blendOut);
              rightShoulderRoll = mix(-0.28, -0.1, blendOut);
              rightElbowPitch = mix(-1.45, -0.15, blendOut);
            } else {
              leftShoulderPitch = mix(1.6, -0.15, blendOut);
              leftShoulderRoll = mix(0.28, 0.24, blendOut);
              leftElbowPitch = mix(-1.45, -0.32, blendOut);
              rightShoulderPitch = mix(1.6, 1.38, blendOut);
              rightShoulderRoll = mix(-0.28, -0.1, blendOut);
              rightElbowPitch = mix(-1.45, -0.08, blendOut);
            }
          }
          if (refCardRef.current) {
            refCardRef.current.visible = hasCard && ageSec >= 0.72;
          }
        } else if (hasCard) {
          const blendIn = smoothUnit(ageSec / 0.32);
          leftShoulderPitch = mix(leftShoulderPitch, 0.12, blendIn);
          leftShoulderRoll = mix(leftShoulderRoll, 0.18, blendIn);
          leftElbowPitch = mix(leftElbowPitch, -0.35, blendIn);
          rightShoulderPitch = mix(rightShoulderPitch, 2.68, blendIn);
          rightShoulderRoll = mix(rightShoulderRoll, -0.1, blendIn);
          rightElbowPitch = mix(rightElbowPitch, -0.15, blendIn);
          if (refCardRef.current) {
            refCardRef.current.visible = true;
          }
        } else if (stadiumVerdict.actionType === 'FACTUAL_OVERTURN') {
          const blendIn = smoothUnit(ageSec / 0.35);
          leftShoulderPitch = mix(leftShoulderPitch, -0.15, blendIn);
          leftShoulderRoll = mix(leftShoulderRoll, 0.24, blendIn);
          leftElbowPitch = mix(leftElbowPitch, -0.32, blendIn);
          rightShoulderPitch = mix(rightShoulderPitch, 1.38, blendIn);
          rightShoulderRoll = mix(rightShoulderRoll, -0.1, blendIn);
          rightElbowPitch = mix(rightElbowPitch, -0.08, blendIn);
          if (refCardRef.current) {
            refCardRef.current.visible = false;
          }
        } else if (refCardRef.current) {
          refCardRef.current.visible = false;
        }
      } else if (refCardRef.current) {
        refCardRef.current.visible = false;
      }
    }

    if (rootRef.current) {
      rootRef.current.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
      rootRef.current.rotation.y = -pose.yaw;
    }

    const hipY = Math.max(0.22, 0.92 - pose.hipsDrop);
    if (pelvisRef.current) {
      pelvisRef.current.position.set(0, hipY, 0);
    }

    if (torsoRef.current) {
      torsoRef.current.rotation.order = 'ZXY';
      torsoRef.current.rotation.set(j.torsoRoll, j.torsoYaw, -j.torsoPitch);
    }

    // Subtle local chest breathing during active playback ONLY.
    // Strictly reset to exact neutral scale when paused so VAR contact/offside checks remain 100% deterministic.
    // Applied solely on the torso shell mesh so head/shoulder/elbow/hip/knee/foot joint coords NEVER shift.
    if (torsoMeshRef.current) {
      if (playbackRef.current.isPlaying) {
        const breath = Math.sin(playbackRef.current.timeSec * 2.15 + breathPhase) * 0.5 + 0.5;
        torsoMeshRef.current.scale.set(
          1 + breath * 0.016,
          1 + breath * 0.005,
          1 + breath * 0.012
        );
      } else {
        torsoMeshRef.current.scale.set(1, 1, 1);
      }
    }

    if (headRef.current) {
      headRef.current.rotation.order = 'ZXY';
      headRef.current.rotation.set(0, j.headYaw, -j.headPitch);
    }

    // Left Arm (-Z)
    if (leftShoulderRef.current) {
      leftShoulderRef.current.rotation.order = 'ZXY';
      leftShoulderRef.current.rotation.set(leftShoulderRoll, 0, leftShoulderPitch);
    }
    if (leftElbowRef.current) {
      leftElbowRef.current.rotation.set(0, 0, -leftElbowPitch);
    }

    // Right Arm (+Z)
    if (rightShoulderRef.current) {
      rightShoulderRef.current.rotation.order = 'ZXY';
      rightShoulderRef.current.rotation.set(rightShoulderRoll, 0, rightShoulderPitch);
    }
    if (rightElbowRef.current) {
      rightElbowRef.current.rotation.set(0, 0, -rightElbowPitch);
    }

    // Left Leg (-Z)
    if (leftHipRef.current) {
      leftHipRef.current.rotation.order = 'ZXY';
      leftHipRef.current.rotation.set(j.leftHipRoll, 0, j.leftHipPitch);
    }
    if (leftKneeRef.current) {
      leftKneeRef.current.rotation.set(0, 0, -j.leftKneePitch);
    }
    if (leftAnkleRef.current) {
      leftAnkleRef.current.rotation.set(0, 0, -j.leftAnklePitch);
    }

    // Right Leg (+Z)
    if (rightHipRef.current) {
      rightHipRef.current.rotation.order = 'ZXY';
      rightHipRef.current.rotation.set(j.rightHipRoll, 0, j.rightHipPitch);
    }
    if (rightKneeRef.current) {
      rightKneeRef.current.rotation.set(0, 0, -j.rightKneePitch);
    }
    if (rightAnkleRef.current) {
      rightAnkleRef.current.rotation.set(0, 0, -j.rightAnklePitch);
    }

    // Grounded Soft Contact AO (Root pelvis pool + Left/Right projected soleplate decals)
    const rootPosY = pose.pos[1];

    const updateBootShadow = (
      shadowMesh: THREE.Mesh | null,
      shadowMat: THREE.MeshBasicMaterial | null,
      outPos: { x: number; z: number },
      sideZ: number,
      hipRoll: number,
      hipPitch: number,
      kneePitch: number,
      anklePitch: number
    ) => {
      scratchEuler.set(hipRoll, 0, hipPitch, 'ZXY');
      scratchQuatHip.setFromEuler(scratchEuler);
      scratchVecThigh.set(0, -0.42, 0).applyQuaternion(scratchQuatHip);

      scratchEuler.set(0, 0, -kneePitch, 'XYZ');
      scratchQuatKnee.setFromEuler(scratchEuler).premultiply(scratchQuatHip);
      scratchVecShin.set(0, -0.42, 0).applyQuaternion(scratchQuatKnee);

      scratchEuler.set(0, 0, -anklePitch, 'XYZ');
      scratchQuatAnkle.setFromEuler(scratchEuler).premultiply(scratchQuatKnee);
      scratchVecFoot.set(0.068, -0.056, 0).applyQuaternion(scratchQuatAnkle);
      scratchFootFwd.set(1, 0, 0).applyQuaternion(scratchQuatAnkle);

      const fx = scratchVecThigh.x + scratchVecShin.x + scratchVecFoot.x;
      const fy = hipY + scratchVecThigh.y + scratchVecShin.y + scratchVecFoot.y;
      const fz = sideZ + scratchVecThigh.z + scratchVecShin.z + scratchVecFoot.z;
      outPos.x = fx;
      outPos.z = fz;

      if (!shadowMesh || !shadowMat) return;
      const clearance = Math.max(0, rootPosY + fy - 0.02);
      const horizLen = Math.hypot(scratchFootFwd.x, scratchFootFwd.z);
      const flatness = Math.max(0.45, Math.min(1.0, horizLen));
      const yawZ = horizLen > 0.05 ? -Math.atan2(scratchFootFwd.z, scratchFootFwd.x) : 0;

      // Crisp tight soleplate anchor when planted; smooth spread & fade as foot clears turf
      const spread = 1 + clearance * 0.56;
      shadowMesh.position.set(fx, -rootPosY + 0.0055, fz);
      shadowMesh.rotation.set(-Math.PI * 0.5, 0, yawZ);
      shadowMesh.scale.set(
        (0.2 + 0.2 * flatness) * spread,
        0.21 * (1 + clearance * 0.48),
        1
      );
      const contactTightBoost = clearance < 0.045 ? 1.0 + (0.045 - clearance) * 2.8 : 1.0;
      shadowMat.opacity = Math.min(0.84, 0.72 * contactTightBoost * Math.exp(-clearance * 2.85));
    };

    updateBootShadow(
      leftBootShadowRef.current,
      leftBootShadowMatRef.current,
      scratchLeftFoot,
      -0.11,
      j.leftHipRoll,
      j.leftHipPitch,
      j.leftKneePitch,
      j.leftAnklePitch
    );
    updateBootShadow(
      rightBootShadowRef.current,
      rightBootShadowMatRef.current,
      scratchRightFoot,
      0.11,
      j.rightHipRoll,
      j.rightHipPitch,
      j.rightKneePitch,
      j.rightAnklePitch
    );

    if (rootShadowRef.current && rootShadowMatRef.current) {
      const jumpH = Math.max(0, rootPosY);
      const crouchFactor = Math.max(0, Math.min(1, (0.92 - hipY) / 0.55));
      const midFootX = (scratchLeftFoot.x + scratchRightFoot.x) * 0.5;
      const midFootZ = (scratchLeftFoot.z + scratchRightFoot.z) * 0.5;
      // Blend pelvis projection with foot midpoint & torso lean for lunges, headers & dives
      const comX = midFootX * 0.42 + Math.sin(j.torsoPitch) * 0.22;
      const comZ = midFootZ * 0.42 + Math.sin(j.torsoRoll) * 0.2;
      const spreadX = (0.72 + crouchFactor * 0.14) * (1 + jumpH * 0.42);
      const spreadZ = (0.58 + crouchFactor * 0.1) * (1 + jumpH * 0.42);
      rootShadowRef.current.position.set(comX, -rootPosY + 0.004, comZ);
      rootShadowRef.current.scale.set(spreadX, spreadZ, 1);
      const crouchOcclusion = 1 + crouchFactor * 0.38;
      rootShadowMatRef.current.opacity = Math.min(
        0.58,
        0.38 * crouchOcclusion * Math.exp(-jumpH * 1.55)
      );
    }

    if (ringRef.current && ringRef.current.visible) {
      const pulse = 1 + Math.sin(clock.getElapsedTime() * 3.5) * 0.05;
      ringRef.current.scale.set(pulse, pulse, 1);
    }
  });

  const refCardColor = stadiumVerdict?.cardToShow === 'red' ? '#ff2e4c' : '#facc15';
  const armbandColor =
    effectiveKit.primary.toLowerCase() === '#facc15' ? '#00e5ff' : '#facc15';
  const armbandStripeColor = armbandColor === '#00e5ff' ? '#0f172a' : '#00e5ff';

  return (
    <group ref={rootRef} name={`actor_${actor.id}`}>
      {/* Grounded Soft Turf Contact AO (Root Pelvis Pool + Elongated Left/Right Boot Decals) */}
      <mesh
        ref={rootShadowRef}
        position={[0, 0.004, 0]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        renderOrder={1}
        userData={ignoreTag}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          ref={rootShadowMatRef}
          map={pelvisAOTex}
          transparent
          opacity={0.38}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh
        ref={leftBootShadowRef}
        position={[0.06, 0.0055, -0.11]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        renderOrder={2}
        userData={ignoreTag}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          ref={leftBootShadowMatRef}
          map={bootAOTex}
          transparent
          opacity={0.72}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-4}
        />
      </mesh>
      <mesh
        ref={rightBootShadowRef}
        position={[0.06, 0.0055, 0.11]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        renderOrder={2}
        userData={ignoreTag}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          ref={rightBootShadowMatRef}
          map={bootAOTex}
          transparent
          opacity={0.72}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-4}
        />
      </mesh>

      {/* Subtle Ground Focus Halo for Key Subjects when SAOT or Ring active */}
      {(saotVisible || (showKeySubjectRing && actor.isKeySubject)) && (
        <mesh
          ref={ringRef}
          position={[0, 0.013, 0]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          userData={ignoreTag}
        >
          <ringGeometry args={[0.38, 0.46, 32]} />
          <meshBasicMaterial
            color={saotVisible ? saotColor : '#00e5ff'}
            transparent
            opacity={saotVisible ? 0.85 : 0.45}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Pelvis Root */}
      <group ref={pelvisRef} position={[0, 0.92, 0]}>
        {/* Sculpted Shorts Waistband / Pelvis */}
        <mesh
          position={[0, 0.012, 0]}
          scale={[0.82, 1, 1.04]}
          castShadow
          receiveShadow
          userData={makeTag('Pelvis')}
        >
          <cylinderGeometry args={[0.156, 0.148, 0.16, 18]} />
          <meshPhysicalMaterial
            color={effectiveKit.shorts}
            normalMap={shortsNormalMap}
            normalScale={SHORTS_NORMAL_SCALE}
            roughness={0.82}
            sheen={0.32}
            sheenRoughness={0.72}
            sheenColor={effectiveKit.shorts}
          />
        </mesh>
        {/* Drawstring Waistband Trim */}
        <mesh position={[0, 0.068, 0]} scale={[0.82, 1, 1.04]} userData={makeTag('Pelvis')}>
          <cylinderGeometry args={[0.154, 0.157, 0.026, 18]} />
          <meshPhysicalMaterial
            color={effectiveKit.accent}
            normalMap={shortsNormalMap}
            normalScale={TAPE_NORMAL_SCALE}
            roughness={0.72}
            sheen={0.28}
            sheenRoughness={0.68}
            sheenColor={effectiveKit.accent}
          />
        </mesh>

        {/* SAOT Pelvis Node */}
        {saotVisible && (
          <mesh userData={ignoreTag}>
            <sphereGeometry args={[0.042, 12, 12]} />
            <meshStandardMaterial
              color={saotColor}
              emissive={saotColor}
              emissiveIntensity={1.65}
              transparent
              opacity={0.92}
            />
          </mesh>
        )}

        {/* Articulated Torso */}
        <group ref={torsoRef} position={[0, 0.04, 0]}>
          {/* V-Taper Sculpted Athletic Jersey Torso with Crease/Weave Normal, Sweat Roughness & Fabric Sheen */}
          <mesh
            ref={torsoMeshRef}
            geometry={torsoGeo}
            position={[0, 0.23, 0]}
            castShadow
            receiveShadow
            userData={makeTag('Torso')}
          >
            <meshPhysicalMaterial
              map={jerseyTexture}
              normalMap={jerseyNormalMap}
              normalScale={JERSEY_NORMAL_SCALE}
              roughnessMap={jerseyRoughnessMap}
              roughness={0.96}
              metalness={0.02}
              sheen={0.42}
              sheenRoughness={0.68}
              sheenColor={effectiveKit.primary}
            />
          </mesh>

          {/* Layered 3D Kit Collar (Outer Ribbed Collar + Inner Trim + V-Neck Notch) */}
          <group position={[0, 0.456, 0]} userData={makeTag('Torso')}>
            <mesh castShadow>
              <cylinderGeometry args={[0.086, 0.116, 0.04, 22]} />
              <meshPhysicalMaterial
                color={effectiveKit.accent}
                normalMap={sockKnitNormalMap}
                normalScale={TAPE_NORMAL_SCALE}
                roughness={0.76}
                sheen={0.35}
                sheenRoughness={0.68}
                sheenColor={effectiveKit.accent}
              />
            </mesh>
            <mesh position={[0, 0.017, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
              <torusGeometry args={[0.076, 0.012, 10, 22]} />
              <meshPhysicalMaterial
                color={effectiveKit.secondary}
                normalMap={sockKnitNormalMap}
                normalScale={TAPE_NORMAL_SCALE}
                roughness={0.74}
                sheen={0.28}
                sheenRoughness={0.68}
                sheenColor={effectiveKit.secondary}
              />
            </mesh>
            {/* Front V-Neck Collar Overlap */}
            <mesh position={[0.084, -0.012, 0]} rotation={[0, 0, -0.45]}>
              <boxGeometry args={[0.026, 0.036, 0.048]} />
              <meshStandardMaterial color={effectiveKit.accent} roughness={0.68} />
            </mesh>
            {/* Subtle Back Collar Nape Seam Tab */}
            <mesh position={[-0.086, 0.008, 0]}>
              <boxGeometry args={[0.012, 0.026, 0.034]} />
              <meshStandardMaterial color={effectiveKit.secondary} roughness={0.62} />
            </mesh>
          </group>

          {/* Referee Card Pocket & Whistle Detail */}
          {isReferee && (
            <group position={[0.145, 0.31, 0]} userData={makeTag('Torso')}>
              <mesh position={[0, 0, -0.06]} castShadow>
                <boxGeometry args={[0.02, 0.055, 0.04]} />
                <meshStandardMaterial color="#eab308" roughness={0.44} />
              </mesh>
              <mesh position={[0, 0.01, 0.05]} castShadow>
                <cylinderGeometry args={[0.012, 0.012, 0.03, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
              </mesh>
            </group>
          )}

          {/* Tapered Neck + Soft Trapezius Collar Transition */}
          <mesh position={[0, 0.498, 0]} castShadow userData={headTag}>
            <cylinderGeometry args={[0.049, 0.069, 0.098, 18]} />
            <meshPhysicalMaterial
              color={actor.skinTone}
              map={skinAlbedoMap}
              roughnessMap={skinRoughnessMap}
              roughness={1.0}
              normalMap={skinNormalMap}
              normalScale={SKIN_NORMAL_SCALE}
              sheen={0.32}
              sheenRoughness={0.58}
              sheenColor={skinSheenColor}
            />
          </mesh>
          <mesh position={[0, 0.468, 0]} scale={[0.92, 0.55, 1.12]} castShadow userData={headTag}>
            <sphereGeometry args={[0.072, 16, 12]} />
            <meshPhysicalMaterial
              color={actor.skinTone}
              map={skinAlbedoMap}
              roughnessMap={skinRoughnessMap}
              roughness={1.0}
              normalMap={skinNormalMap}
              normalScale={SKIN_NORMAL_SCALE}
              sheen={0.3}
              sheenRoughness={0.6}
              sheenColor={skinSheenColor}
            />
          </mesh>

          {/* SAOT Spine Rod & Shoulder Crossbar */}
          {saotVisible && (
            <group userData={ignoreTag}>
              <mesh position={[0, 0.24, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 0.48, 8]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.6}
                />
              </mesh>
              <mesh position={[0, 0.45, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.42, 8]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.6}
                />
              </mesh>
            </group>
          )}

          {/* Head Group with Sculpted Jawline, Cheekbones, Brow Ridge, Recessed Eyes, Lips, Ears & Stubble */}
          <group ref={headRef} position={[0, 0.55, 0]}>
            {/* Sculpted Cranium with Facial Albedo AO, Sweat Roughness & Micro-Pore Normal */}
            <mesh
              geometry={headGeo}
              position={[-0.004, 0.118, 0]}
              scale={[1.02, 1.06, 0.92]}
              castShadow
              receiveShadow
              userData={headTag}
            >
              <meshPhysicalMaterial
                color={actor.skinTone}
                map={headSkinAlbedoMap}
                roughnessMap={headSkinRoughnessMap}
                roughness={1.0}
                normalMap={skinNormalMap}
                normalScale={HEAD_SKIN_NORMAL_SCALE}
                sheen={0.34}
                sheenRoughness={0.56}
                sheenColor={skinSheenColor}
              />
            </mesh>
            {/* Tapered Jawline & Chin Mandible + Deterministic Stubble/Beard Overlay */}
            <group position={[0.031, 0.056, 0]} rotation={[0, 0, -0.21]}>
              <mesh scale={[0.9, 0.84, 0.72]} castShadow receiveShadow userData={headTag}>
                <sphereGeometry args={[0.072, 18, 16]} />
                <meshPhysicalMaterial
                  color={actor.skinTone}
                  map={skinAlbedoMap}
                  roughnessMap={skinRoughnessMap}
                  roughness={1.0}
                  normalMap={skinNormalMap}
                  normalScale={HEAD_SKIN_NORMAL_SCALE}
                  sheen={0.3}
                  sheenRoughness={0.58}
                  sheenColor={skinSheenColor}
                />
              </mesh>
              {beardAlphaMap && (
                <mesh scale={[0.924, 0.862, 0.742]} renderOrder={1} userData={headTag}>
                  <sphereGeometry args={[0.072, 18, 16]} />
                  <meshPhysicalMaterial
                    color={actor.hairColor}
                    alphaMap={beardAlphaMap}
                    normalMap={hairNormalMap}
                    normalScale={SKIN_NORMAL_SCALE}
                    transparent
                    depthWrite={false}
                    roughness={0.9}
                    sheen={0.22}
                    sheenRoughness={0.76}
                    sheenColor={hairSheenColor}
                  />
                </mesh>
              )}
            </group>
            {/* Deterministic / Configured Layered Hairstyle with Skin-Fade Taper */}
            <ActorHairMesh
              style={hairStyle}
              hairColor={actor.hairColor}
              accentColor={effectiveKit.accent}
              hairNormalMap={hairNormalMap}
              hairFadeAlphaMap={hairFadeAlphaMap}
              hairSheenColor={hairSheenColor}
              headTag={headTag}
            />
            {/* Soft Brow Ridge Contour */}
            <mesh
              position={[0.088, 0.133, 0]}
              scale={[0.52, 0.34, 1.0]}
              castShadow
              userData={headTag}
            >
              <capsuleGeometry args={[0.018, 0.068, 6, 12]} />
              <meshPhysicalMaterial
                color={actor.skinTone}
                map={skinAlbedoMap}
                roughnessMap={skinRoughnessMap}
                roughness={1.0}
                normalMap={skinNormalMap}
                normalScale={HEAD_SKIN_NORMAL_SCALE}
                sheen={0.28}
                sheenRoughness={0.58}
                sheenColor={skinSheenColor}
              />
            </mesh>
            {/* Subtle Tapered Eyebrows */}
            <mesh
              position={[0.097, 0.1355, -0.032]}
              rotation={[0.08, -0.1, 0]}
              userData={headTag}
            >
              <boxGeometry args={[0.013, 0.0068, 0.032]} />
              <meshPhysicalMaterial
                color={actor.hairColor}
                normalMap={hairNormalMap}
                normalScale={SKIN_NORMAL_SCALE}
                roughness={0.82}
                sheen={0.2}
                sheenColor={hairSheenColor}
              />
            </mesh>
            <mesh
              position={[0.097, 0.1355, 0.032]}
              rotation={[-0.08, 0.1, 0]}
              userData={headTag}
            >
              <boxGeometry args={[0.013, 0.0068, 0.032]} />
              <meshPhysicalMaterial
                color={actor.hairColor}
                normalMap={hairNormalMap}
                normalScale={SKIN_NORMAL_SCALE}
                roughness={0.82}
                sheen={0.2}
                sheenColor={hairSheenColor}
              />
            </mesh>
            {/* Recessed Eyes: Soft Eyelid Rims, Off-White Sclera, Deterministic Iris, Pupil & Cornea Glint */}
            {([-0.031, 0.031] as const).map((ez) => (
              <group key={`eye_${ez}`} position={[0.091, 0.118, ez]} userData={headTag}>
                {/* Off-white natural sclera */}
                <mesh>
                  <sphereGeometry args={[0.0108, 12, 12]} />
                  <meshStandardMaterial color="#ebe8e2" roughness={0.26} />
                </mesh>
                {/* Iris with glossy cornea clearcoat */}
                <mesh position={[0.0062, 0, 0]}>
                  <sphereGeometry args={[0.006, 12, 10]} />
                  <meshPhysicalMaterial
                    color={irisColor}
                    roughness={0.14}
                    clearcoat={0.95}
                    clearcoatRoughness={0.08}
                  />
                </mesh>
                {/* Deep pupil center for crisp gaze tracking */}
                <mesh position={[0.0104, 0, 0]}>
                  <sphereGeometry args={[0.0029, 10, 8]} />
                  <meshPhysicalMaterial
                    color="#090b10"
                    roughness={0.08}
                    clearcoat={1.0}
                    clearcoatRoughness={0.05}
                  />
                </mesh>
                {/* Soft Upper Eyelid Rim */}
                <mesh position={[0.0018, 0.0015, 0]} rotation={[0, Math.PI * 0.5, -0.22]}>
                  <torusGeometry args={[0.0112, 0.0028, 6, 12, Math.PI]} />
                  <meshPhysicalMaterial
                    color={eyelidColor}
                    roughness={0.72}
                    sheen={0.24}
                    sheenColor={skinSheenColor}
                  />
                </mesh>
                {/* Soft Lower Eyelid Rim */}
                <mesh position={[0.0014, -0.0012, 0]} rotation={[Math.PI, Math.PI * 0.5, 0.22]}>
                  <torusGeometry args={[0.011, 0.0021, 6, 12, Math.PI]} />
                  <meshPhysicalMaterial
                    color={eyelidColor}
                    roughness={0.74}
                    sheen={0.2}
                    sheenColor={skinSheenColor}
                  />
                </mesh>
              </group>
            ))}
            {/* Sculpted Nose Bridge & Soft Rounded Tip */}
            <mesh
              position={[0.103, 0.103, 0]}
              rotation={[0, 0, -0.24]}
              castShadow
              userData={headTag}
            >
              <coneGeometry args={[0.0135, 0.036, 10]} />
              <meshPhysicalMaterial
                color={actor.skinTone}
                map={skinAlbedoMap}
                roughnessMap={skinRoughnessMap}
                roughness={1.0}
                normalMap={skinNormalMap}
                normalScale={HEAD_SKIN_NORMAL_SCALE}
                sheen={0.32}
                sheenRoughness={0.54}
                sheenColor={skinSheenColor}
              />
            </mesh>
            <mesh position={[0.108, 0.088, 0]} scale={[1.05, 0.78, 1.1]} userData={headTag}>
              <sphereGeometry args={[0.0085, 10, 8]} />
              <meshPhysicalMaterial
                color={actor.skinTone}
                map={skinAlbedoMap}
                roughnessMap={skinRoughnessMap}
                roughness={1.0}
                sheen={0.34}
                sheenRoughness={0.52}
                sheenColor={skinSheenColor}
              />
            </mesh>
            {/* Natural Rounded Upper & Lower Lips (skin-tone derived) */}
            <group position={[0.091, 0.068, 0]} rotation={[0, 0, -0.06]} userData={headTag}>
              <mesh position={[0.001, 0.0022, 0]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.9, 1, 0.65]}>
                <capsuleGeometry args={[0.0042, 0.022, 5, 10]} />
                <meshPhysicalMaterial
                  color={lipColor}
                  roughness={0.54}
                  sheen={0.22}
                  sheenRoughness={0.62}
                  sheenColor={skinSheenColor}
                />
              </mesh>
              <mesh position={[0, -0.0026, 0]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.95, 1, 0.7]}>
                <capsuleGeometry args={[0.0044, 0.02, 5, 10]} />
                <meshPhysicalMaterial
                  color={lipColor}
                  roughness={0.5}
                  sheen={0.22}
                  sheenRoughness={0.58}
                  sheenColor={skinSheenColor}
                />
              </mesh>
            </group>
            {/* Ears with Natural Placement & Skin-Matched Shaded Inner Concha */}
            {([-1, 1] as const).map((side) => (
              <group
                key={`ear_${side}`}
                position={[-0.008, 0.106, side * 0.094]}
                rotation={[0, side * -0.14, 0.06]}
                userData={headTag}
              >
                <mesh scale={[0.74, 1.16, 0.58]} castShadow>
                  <sphereGeometry args={[0.021, 12, 10]} />
                  <meshPhysicalMaterial
                    color={actor.skinTone}
                    map={skinAlbedoMap}
                    roughnessMap={skinRoughnessMap}
                    roughness={1.0}
                    normalMap={skinNormalMap}
                    normalScale={HEAD_SKIN_NORMAL_SCALE}
                    sheen={0.34}
                    sheenRoughness={0.56}
                    sheenColor={skinSheenColor}
                  />
                </mesh>
                <mesh position={[0.003, -0.001, side * 0.0065]} scale={[0.48, 0.7, 0.34]}>
                  <sphereGeometry args={[0.0135, 8, 8]} />
                  <meshStandardMaterial color={innerEarColor} roughness={0.82} />
                </mesh>
              </group>
            ))}

            {saotVisible && (
              <mesh position={[0, 0.12, 0]} userData={ignoreTag}>
                <sphereGeometry args={[0.045, 12, 12]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.75}
                />
              </mesh>
            )}
          </group>

          {/* Left Arm (-Z) */}
          <group ref={leftShoulderRef} position={[0, 0.44, -0.21]}>
            {/* Sculpted Deltoid Shoulder Cap */}
            <mesh
              scale={[0.92, 1.12, 0.94]}
              castShadow
              userData={makeTag('Left Shoulder')}
            >
              <sphereGeometry args={[0.064, 14, 12]} />
              <meshPhysicalMaterial
                color={sleeveColor}
                normalMap={jerseyNormalMap}
                normalScale={TAPE_NORMAL_SCALE}
                roughness={0.84}
                sheen={0.36}
                sheenRoughness={0.68}
                sheenColor={sleeveColor}
              />
            </mesh>
            {/* Tapered Kit Sleeve + Hem Cuff */}
            <mesh position={[0, -0.08, 0]} castShadow userData={makeTag('Left Arm')}>
              <cylinderGeometry args={[0.056, 0.049, 0.155, 14]} />
              <meshPhysicalMaterial
                color={sleeveColor}
                normalMap={jerseyNormalMap}
                normalScale={TAPE_NORMAL_SCALE}
                roughness={0.84}
                sheen={0.36}
                sheenRoughness={0.68}
                sheenColor={sleeveColor}
              />
            </mesh>
            <mesh position={[0, -0.155, 0]} castShadow userData={makeTag('Left Arm')}>
              <cylinderGeometry args={[0.051, 0.05, 0.018, 14]} />
              <meshPhysicalMaterial
                color={effectiveKit.accent}
                normalMap={sockKnitNormalMap}
                normalScale={TAPE_NORMAL_SCALE}
                roughness={0.72}
                sheen={0.28}
                sheenColor={effectiveKit.accent}
              />
            </mesh>
            {/* Sculpted Upper Arm (Bicep/Tricep Taper) */}
            <mesh
              geometry={upperArmGeo}
              position={[0, -0.21, 0]}
              castShadow
              userData={makeTag('Left Arm')}
            >
              {isKeeper ? (
                <meshPhysicalMaterial
                  color={sleeveColor}
                  normalMap={jerseyNormalMap}
                  normalScale={TAPE_NORMAL_SCALE}
                  roughness={0.84}
                  sheen={0.36}
                  sheenRoughness={0.68}
                  sheenColor={sleeveColor}
                />
              ) : (
                <meshPhysicalMaterial
                  color={actor.skinTone}
                  map={skinAlbedoMap}
                  roughnessMap={skinRoughnessMap}
                  roughness={1.0}
                  normalMap={skinNormalMap}
                  normalScale={SKIN_NORMAL_SCALE}
                  sheen={0.3}
                  sheenRoughness={0.6}
                  sheenColor={skinSheenColor}
                />
              )}
            </mesh>

            {/* Captain Armband Around Left Upper Arm */}
            {actor.isCaptain && !isOfficial && (
              <group position={[0, -0.178, 0]} userData={makeTag('Left Arm')}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.049, 0.048, 0.052, 14]} />
                  <meshStandardMaterial color={armbandColor} roughness={0.48} />
                </mesh>
                <mesh>
                  <cylinderGeometry args={[0.05, 0.049, 0.014, 14]} />
                  <meshStandardMaterial color={armbandStripeColor} roughness={0.4} />
                </mesh>
                <mesh position={[0, 0, -0.049]}>
                  <boxGeometry args={[0.022, 0.032, 0.008]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.4} />
                </mesh>
              </group>
            )}

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.036, 10, 10]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.7}
                  />
                </mesh>
                <mesh position={[0, -0.14, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.28, 8]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.55}
                  />
                </mesh>
              </group>
            )}

            {/* Left Elbow, Tapered Forearm & Articulated Hand/Glove */}
            <group ref={leftElbowRef} position={[0, -0.28, 0]}>
              <mesh castShadow userData={makeTag('Left Arm')}>
                <sphereGeometry args={[0.04, 10, 10]} />
                {isKeeper ? (
                  <meshPhysicalMaterial
                    color={sleeveColor}
                    normalMap={jerseyNormalMap}
                    normalScale={TAPE_NORMAL_SCALE}
                    roughness={0.84}
                    sheen={0.36}
                    sheenRoughness={0.68}
                    sheenColor={sleeveColor}
                  />
                ) : (
                  <meshPhysicalMaterial
                    color={actor.skinTone}
                    map={skinAlbedoMap}
                    roughnessMap={skinRoughnessMap}
                    roughness={1.0}
                    normalMap={skinNormalMap}
                    normalScale={SKIN_NORMAL_SCALE}
                    sheen={0.3}
                    sheenRoughness={0.6}
                    sheenColor={skinSheenColor}
                  />
                )}
              </mesh>
              <mesh
                geometry={forearmGeo}
                position={[0, -0.12, 0]}
                castShadow
                userData={makeTag('Left Forearm')}
              >
                {isKeeper ? (
                  <meshPhysicalMaterial
                    color={sleeveColor}
                    normalMap={jerseyNormalMap}
                    normalScale={TAPE_NORMAL_SCALE}
                    roughness={0.84}
                    sheen={0.36}
                    sheenRoughness={0.68}
                    sheenColor={sleeveColor}
                  />
                ) : (
                  <meshPhysicalMaterial
                    color={actor.skinTone}
                    map={skinAlbedoMap}
                    roughnessMap={skinRoughnessMap}
                    roughness={1.0}
                    normalMap={skinNormalMap}
                    normalScale={SKIN_NORMAL_SCALE}
                    sheen={0.3}
                    sheenRoughness={0.6}
                    sheenColor={skinSheenColor}
                  />
                )}
              </mesh>
              <HandAssembly
                side="left"
                isKeeper={isKeeper}
                skinTone={actor.skinTone}
                skinSheenColor={skinSheenColor}
                skinAlbedoMap={skinAlbedoMap}
                skinRoughnessMap={skinRoughnessMap}
                skinNormalMap={skinNormalMap}
                gloveColor={gloveColor}
                accentColor={effectiveKit.accent}
                gloveTexture={gloveTexture}
                handTag={makeTag('Left Hand')}
              />

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.6}
                    />
                  </mesh>
                  <mesh position={[0, -0.13, 0]}>
                    <cylinderGeometry args={[0.011, 0.011, 0.26, 8]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.5}
                    />
                  </mesh>
                  <mesh position={[0, -0.26, 0]}>
                    <sphereGeometry args={[0.028, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.6}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>

          {/* Right Arm (+Z) */}
          <group ref={rightShoulderRef} position={[0, 0.44, 0.21]}>
            {/* Sculpted Deltoid Shoulder Cap */}
            <mesh
              scale={[0.92, 1.12, 0.94]}
              castShadow
              userData={makeTag('Right Shoulder')}
            >
              <sphereGeometry args={[0.064, 14, 12]} />
              <meshPhysicalMaterial
                color={sleeveColor}
                normalMap={jerseyNormalMap}
                normalScale={TAPE_NORMAL_SCALE}
                roughness={0.84}
                sheen={0.36}
                sheenRoughness={0.68}
                sheenColor={sleeveColor}
              />
            </mesh>
            {/* Tapered Kit Sleeve + Hem Cuff */}
            <mesh position={[0, -0.08, 0]} castShadow userData={makeTag('Right Arm')}>
              <cylinderGeometry args={[0.056, 0.049, 0.155, 14]} />
              <meshPhysicalMaterial
                color={sleeveColor}
                normalMap={jerseyNormalMap}
                normalScale={TAPE_NORMAL_SCALE}
                roughness={0.84}
                sheen={0.36}
                sheenRoughness={0.68}
                sheenColor={sleeveColor}
              />
            </mesh>
            <mesh position={[0, -0.155, 0]} castShadow userData={makeTag('Right Arm')}>
              <cylinderGeometry args={[0.051, 0.05, 0.018, 14]} />
              <meshPhysicalMaterial
                color={effectiveKit.accent}
                normalMap={sockKnitNormalMap}
                normalScale={TAPE_NORMAL_SCALE}
                roughness={0.72}
                sheen={0.28}
                sheenColor={effectiveKit.accent}
              />
            </mesh>
            {/* Sculpted Upper Arm */}
            <mesh
              geometry={upperArmGeo}
              position={[0, -0.21, 0]}
              castShadow
              userData={makeTag('Right Arm')}
            >
              {isKeeper ? (
                <meshPhysicalMaterial
                  color={sleeveColor}
                  normalMap={jerseyNormalMap}
                  normalScale={TAPE_NORMAL_SCALE}
                  roughness={0.84}
                  sheen={0.36}
                  sheenRoughness={0.68}
                  sheenColor={sleeveColor}
                />
              ) : (
                <meshPhysicalMaterial
                  color={actor.skinTone}
                  map={skinAlbedoMap}
                  roughnessMap={skinRoughnessMap}
                  roughness={1.0}
                  normalMap={skinNormalMap}
                  normalScale={SKIN_NORMAL_SCALE}
                  sheen={0.3}
                  sheenRoughness={0.6}
                  sheenColor={skinSheenColor}
                />
              )}
            </mesh>

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.036, 10, 10]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.7}
                  />
                </mesh>
                <mesh position={[0, -0.14, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.28, 8]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.55}
                  />
                </mesh>
              </group>
            )}

            {/* Right Elbow, Tapered Forearm & Articulated Hand/Glove */}
            <group ref={rightElbowRef} position={[0, -0.28, 0]}>
              <mesh castShadow userData={makeTag('Right Arm')}>
                <sphereGeometry args={[0.04, 10, 10]} />
                {isKeeper ? (
                  <meshPhysicalMaterial
                    color={sleeveColor}
                    normalMap={jerseyNormalMap}
                    normalScale={TAPE_NORMAL_SCALE}
                    roughness={0.84}
                    sheen={0.36}
                    sheenRoughness={0.68}
                    sheenColor={sleeveColor}
                  />
                ) : (
                  <meshPhysicalMaterial
                    color={actor.skinTone}
                    map={skinAlbedoMap}
                    roughnessMap={skinRoughnessMap}
                    roughness={1.0}
                    normalMap={skinNormalMap}
                    normalScale={SKIN_NORMAL_SCALE}
                    sheen={0.3}
                    sheenRoughness={0.6}
                    sheenColor={skinSheenColor}
                  />
                )}
              </mesh>
              <mesh
                geometry={forearmGeo}
                position={[0, -0.12, 0]}
                castShadow
                userData={makeTag('Right Forearm')}
              >
                {isKeeper ? (
                  <meshPhysicalMaterial
                    color={sleeveColor}
                    normalMap={jerseyNormalMap}
                    normalScale={TAPE_NORMAL_SCALE}
                    roughness={0.84}
                    sheen={0.36}
                    sheenRoughness={0.68}
                    sheenColor={sleeveColor}
                  />
                ) : (
                  <meshPhysicalMaterial
                    color={actor.skinTone}
                    map={skinAlbedoMap}
                    roughnessMap={skinRoughnessMap}
                    roughness={1.0}
                    normalMap={skinNormalMap}
                    normalScale={SKIN_NORMAL_SCALE}
                    sheen={0.3}
                    sheenRoughness={0.6}
                    sheenColor={skinSheenColor}
                  />
                )}
              </mesh>
              <HandAssembly
                side="right"
                isKeeper={isKeeper}
                skinTone={actor.skinTone}
                skinSheenColor={skinSheenColor}
                skinAlbedoMap={skinAlbedoMap}
                skinRoughnessMap={skinRoughnessMap}
                skinNormalMap={skinNormalMap}
                gloveColor={gloveColor}
                accentColor={effectiveKit.accent}
                gloveTexture={gloveTexture}
                handTag={makeTag('Right Hand')}
              />

              {/* Referee Disciplinary Yellow / Red Card Held in Right Hand */}
              {isReferee && (
                <mesh
                  ref={refCardRef}
                  visible={false}
                  position={[0.012, -0.34, 0]}
                  rotation={[0, Math.PI * 0.25, 0]}
                  castShadow
                  userData={ignoreTag}
                >
                  <boxGeometry args={[0.09, 0.128, 0.01]} />
                  <meshStandardMaterial
                    color={refCardColor}
                    emissive={refCardColor}
                    emissiveIntensity={0.42}
                    roughness={0.32}
                  />
                </mesh>
              )}

              {/* Assistant Referee Flag */}
              {isAssistant && (
                <group position={[0.03, -0.28, 0]} rotation={[0, 0, Math.PI * 0.45]}>
                  <mesh position={[0, -0.22, 0]} castShadow>
                    <cylinderGeometry args={[0.01, 0.01, 0.46, 8]} />
                    <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
                  </mesh>
                  <mesh position={[0.14, -0.35, 0]} castShadow>
                    <boxGeometry args={[0.28, 0.24, 0.012]} />
                    <meshStandardMaterial
                      color="#facc15"
                      emissive="#f59e0b"
                      emissiveIntensity={0.2}
                    />
                  </mesh>
                  <mesh position={[0.21, -0.41, 0]} castShadow>
                    <boxGeometry args={[0.14, 0.12, 0.014]} />
                    <meshStandardMaterial color="#ef4444" />
                  </mesh>
                </group>
              )}

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.6}
                    />
                  </mesh>
                  <mesh position={[0, -0.13, 0]}>
                    <cylinderGeometry args={[0.011, 0.011, 0.26, 8]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.5}
                    />
                  </mesh>
                  <mesh position={[0, -0.26, 0]}>
                    <sphereGeometry args={[0.028, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.6}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Left Leg (-Z) */}
        <group ref={leftHipRef} position={[0, 0, -0.11]}>
          {/* Shorts Leg + Hem Cuff */}
          <mesh
            position={[0, -0.105, 0]}
            castShadow
            receiveShadow
            userData={makeTag('Left Thigh')}
          >
            <cylinderGeometry args={[0.096, 0.084, 0.215, 18]} />
            <meshPhysicalMaterial
              color={effectiveKit.shorts}
              normalMap={shortsNormalMap}
              normalScale={SHORTS_NORMAL_SCALE}
              roughness={0.82}
              sheen={0.32}
              sheenRoughness={0.72}
              sheenColor={effectiveKit.shorts}
            />
          </mesh>
          <mesh position={[0, -0.216, 0]} castShadow userData={makeTag('Left Thigh')}>
            <cylinderGeometry args={[0.086, 0.088, 0.022, 18]} />
            <meshPhysicalMaterial
              color={effectiveKit.accent}
              normalMap={shortsNormalMap}
              normalScale={TAPE_NORMAL_SCALE}
              roughness={0.74}
              sheen={0.28}
              sheenRoughness={0.68}
              sheenColor={effectiveKit.accent}
            />
          </mesh>
          {/* Sculpted Quad Thigh */}
          <mesh
            geometry={thighGeo}
            position={[0, -0.31, 0]}
            castShadow
            receiveShadow
            userData={makeTag('Left Thigh')}
          >
            <meshPhysicalMaterial
              color={actor.skinTone}
              map={skinAlbedoMap}
              roughnessMap={skinRoughnessMap}
              roughness={1.0}
              normalMap={skinNormalMap}
              normalScale={SKIN_NORMAL_SCALE}
              sheen={0.3}
              sheenRoughness={0.6}
              sheenColor={skinSheenColor}
            />
          </mesh>

          {saotVisible && (
            <group userData={ignoreTag}>
              <mesh>
                <sphereGeometry args={[0.036, 10, 10]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.65}
                />
              </mesh>
              <mesh position={[0, -0.21, 0]}>
                <cylinderGeometry args={[0.013, 0.013, 0.42, 8]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.55}
                />
              </mesh>
            </group>
          )}

          {/* Left Knee, Tapered Calf & Shin */}
          <group ref={leftKneeRef} position={[0, -0.42, 0]}>
            <mesh castShadow userData={makeTag('Left Knee')}>
              <sphereGeometry args={[0.056, 12, 12]} />
              <meshPhysicalMaterial
                color={actor.skinTone}
                map={skinAlbedoMap}
                roughnessMap={skinRoughnessMap}
                roughness={1.0}
                normalMap={skinNormalMap}
                normalScale={SKIN_NORMAL_SCALE}
                sheen={0.3}
                sheenRoughness={0.6}
                sheenColor={skinSheenColor}
              />
            </mesh>
            {/* Upper Calf Skin */}
            <mesh position={[0, -0.04, 0]} castShadow userData={makeTag('Left Shin')}>
              <cylinderGeometry args={[0.054, 0.055, 0.08, 16]} />
              <meshPhysicalMaterial
                color={actor.skinTone}
                map={skinAlbedoMap}
                roughnessMap={skinRoughnessMap}
                roughness={1.0}
                normalMap={skinNormalMap}
                normalScale={SKIN_NORMAL_SCALE}
                sheen={0.3}
                sheenRoughness={0.6}
                sheenColor={skinSheenColor}
              />
            </mesh>
            {/* Ribbed Knit Sock Folded Cuff */}
            <mesh position={[0, -0.09, 0]} castShadow userData={makeTag('Left Shin')}>
              <cylinderGeometry args={[0.059, 0.057, 0.045, 18]} />
              <meshPhysicalMaterial
                color={effectiveKit.accent}
                normalMap={sockKnitNormalMap}
                normalScale={SOCK_NORMAL_SCALE}
                roughness={0.86}
                sheen={0.28}
                sheenRoughness={0.76}
                sheenColor={effectiveKit.accent}
              />
            </mesh>
            {/* Tapered Calf Ribbed Knit Team Sock */}
            <mesh
              geometry={calfGeo}
              position={[0, -0.25, 0]}
              castShadow
              receiveShadow
              userData={makeTag('Left Shin')}
            >
              <meshPhysicalMaterial
                color={effectiveKit.socks}
                normalMap={sockKnitNormalMap}
                normalScale={SOCK_NORMAL_SCALE}
                roughness={0.86}
                sheen={0.28}
                sheenRoughness={0.76}
                sheenColor={effectiveKit.socks}
              />
            </mesh>

            {/* Curved Molded Shin-Pad Contour & Cloth Sock Tape Bands */}
            {showShinPads && (
              <group userData={makeTag('Left Shin')}>
                <mesh
                  position={[0.024, -0.23, 0]}
                  scale={[0.58, 1, 0.85]}
                  castShadow
                  receiveShadow
                >
                  <cylinderGeometry args={[0.043, 0.033, 0.2, 14]} />
                  <meshPhysicalMaterial
                    color={effectiveKit.socks}
                    normalMap={sockKnitNormalMap}
                    normalScale={SOCK_NORMAL_SCALE}
                    roughness={0.78}
                    sheen={0.24}
                    sheenRoughness={0.74}
                    sheenColor={effectiveKit.socks}
                  />
                </mesh>
                <mesh position={[0, -0.135, 0]}>
                  <cylinderGeometry args={[0.057, 0.055, 0.02, 16]} />
                  <meshPhysicalMaterial
                    color="#ebeae4"
                    normalMap={tapeNormalMap}
                    normalScale={TAPE_NORMAL_SCALE}
                    roughness={0.78}
                    sheen={0.14}
                    sheenRoughness={0.85}
                    sheenColor="#f5f4ef"
                  />
                </mesh>
                <mesh position={[0, -0.365, 0]}>
                  <cylinderGeometry args={[0.045, 0.043, 0.022, 16]} />
                  <meshPhysicalMaterial
                    color="#ebeae4"
                    normalMap={tapeNormalMap}
                    normalScale={TAPE_NORMAL_SCALE}
                    roughness={0.78}
                    sheen={0.14}
                    sheenRoughness={0.85}
                    sheenColor="#f5f4ef"
                  />
                </mesh>
              </group>
            )}

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.034, 10, 10]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.65}
                  />
                </mesh>
                <mesh position={[0, -0.21, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.55}
                  />
                </mesh>
              </group>
            )}

            {/* Left Ankle & Curved Football Boot */}
            <group ref={leftAnkleRef} position={[0, -0.42, 0]}>
              <BootMeshAssembly
                sideLabel="Left Boot"
                bootColor={actor.bootColor}
                sockColor={effectiveKit.socks}
                accentColor={effectiveKit.accent}
                sockKnitNormalMap={sockKnitNormalMap}
                tapeNormalMap={tapeNormalMap}
                showAnkleTape={showShinPads}
                bootGeo={bootGeo}
                soleplateGeo={soleplateGeo}
                makeTag={makeTag}
              />

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.65}
                    />
                  </mesh>
                  <mesh position={[0.14, -0.04, 0]}>
                    <sphereGeometry args={[0.032, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.85}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Right Leg (+Z) */}
        <group ref={rightHipRef} position={[0, 0, 0.11]}>
          <mesh
            position={[0, -0.105, 0]}
            castShadow
            receiveShadow
            userData={makeTag('Right Thigh')}
          >
            <cylinderGeometry args={[0.096, 0.084, 0.215, 18]} />
            <meshPhysicalMaterial
              color={effectiveKit.shorts}
              normalMap={shortsNormalMap}
              normalScale={SHORTS_NORMAL_SCALE}
              roughness={0.82}
              sheen={0.32}
              sheenRoughness={0.72}
              sheenColor={effectiveKit.shorts}
            />
          </mesh>
          <mesh position={[0, -0.216, 0]} castShadow userData={makeTag('Right Thigh')}>
            <cylinderGeometry args={[0.086, 0.088, 0.022, 18]} />
            <meshPhysicalMaterial
              color={effectiveKit.accent}
              normalMap={shortsNormalMap}
              normalScale={TAPE_NORMAL_SCALE}
              roughness={0.74}
              sheen={0.28}
              sheenRoughness={0.68}
              sheenColor={effectiveKit.accent}
            />
          </mesh>

          {/* Dynamic Printed Shorts Number Badge on Front-Right Thigh */}
          {shortsNumberTexture && (
            <group position={[0.087, -0.148, 0.025]} rotation={[0, Math.PI * 0.5 - 0.28, 0]}>
              <mesh rotation={[-0.056, 0, 0]} userData={makeTag('Right Thigh')}>
                <planeGeometry args={[0.068, 0.068]} />
                <meshPhysicalMaterial
                  map={shortsNumberTexture}
                  normalMap={shortsNormalMap}
                  normalScale={TAPE_NORMAL_SCALE}
                  roughness={0.76}
                  sheen={0.2}
                  sheenRoughness={0.74}
                  sheenColor={effectiveKit.shorts}
                  polygonOffset
                  polygonOffsetFactor={-1}
                />
              </mesh>
            </group>
          )}

          {/* Sculpted Quad Thigh */}
          <mesh
            geometry={thighGeo}
            position={[0, -0.31, 0]}
            castShadow
            receiveShadow
            userData={makeTag('Right Thigh')}
          >
            <meshPhysicalMaterial
              color={actor.skinTone}
              map={skinAlbedoMap}
              roughnessMap={skinRoughnessMap}
              roughness={1.0}
              normalMap={skinNormalMap}
              normalScale={SKIN_NORMAL_SCALE}
              sheen={0.3}
              sheenRoughness={0.6}
              sheenColor={skinSheenColor}
            />
          </mesh>

          {saotVisible && (
            <group userData={ignoreTag}>
              <mesh>
                <sphereGeometry args={[0.036, 10, 10]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.65}
                />
              </mesh>
              <mesh position={[0, -0.21, 0]}>
                <cylinderGeometry args={[0.013, 0.013, 0.42, 8]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.55}
                />
              </mesh>
            </group>
          )}

          {/* Right Knee, Tapered Calf & Shin */}
          <group ref={rightKneeRef} position={[0, -0.42, 0]}>
            <mesh castShadow userData={makeTag('Right Knee')}>
              <sphereGeometry args={[0.056, 12, 12]} />
              <meshPhysicalMaterial
                color={actor.skinTone}
                map={skinAlbedoMap}
                roughnessMap={skinRoughnessMap}
                roughness={1.0}
                normalMap={skinNormalMap}
                normalScale={SKIN_NORMAL_SCALE}
                sheen={0.3}
                sheenRoughness={0.6}
                sheenColor={skinSheenColor}
              />
            </mesh>
            <mesh position={[0, -0.04, 0]} castShadow userData={makeTag('Right Shin')}>
              <cylinderGeometry args={[0.054, 0.055, 0.08, 16]} />
              <meshPhysicalMaterial
                color={actor.skinTone}
                map={skinAlbedoMap}
                roughnessMap={skinRoughnessMap}
                roughness={1.0}
                normalMap={skinNormalMap}
                normalScale={SKIN_NORMAL_SCALE}
                sheen={0.3}
                sheenRoughness={0.6}
                sheenColor={skinSheenColor}
              />
            </mesh>
            <mesh position={[0, -0.09, 0]} castShadow userData={makeTag('Right Shin')}>
              <cylinderGeometry args={[0.059, 0.057, 0.045, 18]} />
              <meshPhysicalMaterial
                color={effectiveKit.accent}
                normalMap={sockKnitNormalMap}
                normalScale={SOCK_NORMAL_SCALE}
                roughness={0.86}
                sheen={0.28}
                sheenRoughness={0.76}
                sheenColor={effectiveKit.accent}
              />
            </mesh>
            <mesh
              geometry={calfGeo}
              position={[0, -0.25, 0]}
              castShadow
              receiveShadow
              userData={makeTag('Right Shin')}
            >
              <meshPhysicalMaterial
                color={effectiveKit.socks}
                normalMap={sockKnitNormalMap}
                normalScale={SOCK_NORMAL_SCALE}
                roughness={0.86}
                sheen={0.28}
                sheenRoughness={0.76}
                sheenColor={effectiveKit.socks}
              />
            </mesh>

            {/* Curved Molded Shin-Pad Contour & Cloth Sock Tape Bands */}
            {showShinPads && (
              <group userData={makeTag('Right Shin')}>
                <mesh
                  position={[0.024, -0.23, 0]}
                  scale={[0.58, 1, 0.85]}
                  castShadow
                  receiveShadow
                >
                  <cylinderGeometry args={[0.043, 0.033, 0.2, 14]} />
                  <meshPhysicalMaterial
                    color={effectiveKit.socks}
                    normalMap={sockKnitNormalMap}
                    normalScale={SOCK_NORMAL_SCALE}
                    roughness={0.78}
                    sheen={0.24}
                    sheenRoughness={0.74}
                    sheenColor={effectiveKit.socks}
                  />
                </mesh>
                <mesh position={[0, -0.135, 0]}>
                  <cylinderGeometry args={[0.057, 0.055, 0.02, 16]} />
                  <meshPhysicalMaterial
                    color="#ebeae4"
                    normalMap={tapeNormalMap}
                    normalScale={TAPE_NORMAL_SCALE}
                    roughness={0.78}
                    sheen={0.14}
                    sheenRoughness={0.85}
                    sheenColor="#f5f4ef"
                  />
                </mesh>
                <mesh position={[0, -0.365, 0]}>
                  <cylinderGeometry args={[0.045, 0.043, 0.022, 16]} />
                  <meshPhysicalMaterial
                    color="#ebeae4"
                    normalMap={tapeNormalMap}
                    normalScale={TAPE_NORMAL_SCALE}
                    roughness={0.78}
                    sheen={0.14}
                    sheenRoughness={0.85}
                    sheenColor="#f5f4ef"
                  />
                </mesh>
              </group>
            )}

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.034, 10, 10]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.65}
                  />
                </mesh>
                <mesh position={[0, -0.21, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.55}
                  />
                </mesh>
              </group>
            )}

            {/* Right Ankle & Curved Football Boot */}
            <group ref={rightAnkleRef} position={[0, -0.42, 0]}>
              <BootMeshAssembly
                sideLabel="Right Boot"
                bootColor={actor.bootColor}
                sockColor={effectiveKit.socks}
                accentColor={effectiveKit.accent}
                sockKnitNormalMap={sockKnitNormalMap}
                tapeNormalMap={tapeNormalMap}
                showAnkleTape={showShinPads}
                bootGeo={bootGeo}
                soleplateGeo={soleplateGeo}
                makeTag={makeTag}
              />

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.65}
                    />
                  </mesh>
                  <mesh position={[0.14, -0.04, 0]}>
                    <sphereGeometry args={[0.032, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.85}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};
