import React, { MutableRefObject, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  evaluateActorPose,
  evaluateBallState,
  getBodyLandmarkWorldPos,
} from '../engine/poseInterpolator';
import { PlaybackRefState } from '../types/ui';
import {
  ActorConfig,
  BallKeyframe,
  JumbotronStatus,
  KitStyle,
  PITCH,
  StadiumVerdictState,
  TimelineEvent,
  VarIncident,
  WeatherCondition,
} from '../types/var';
import {
  createAnamorphicFlareTexture,
  createArchitecturalConcreteNormalTexture,
  createArchitecturalConcreteRoughnessTexture,
  createArchitecturalConcreteTexture,
  createCameraFlashSpriteTexture,
  createConcreteApronTexture,
  createDrainageGrateTexture,
  createGalvanizedSteelNormalTexture,
  createGalvanizedSteelRoughnessTexture,
  createGalvanizedSteelTexture,
  createGoalNetTexture,
  createJumbotronTexture,
  createLedBoardTexture,
  createPitchDiffuseTexture,
  createPitchNormalTexture,
  createPitchRoughnessTexture,
  createRraMonitorTexture,
  createRunoffTurfRoughnessTexture,
  createRunoffTurfTexture,
  createSoftGlowSpriteTexture,
  createTechnicalApronTexture,
  createTierBannerTexture,
  createTunnelHeaderSignTexture,
  createTunnelSponsorWallTexture,
  getHospitalitySuiteTextures,
} from './textures';
import {
  BANNER_FRAGMENT_SHADER,
  BANNER_VERTEX_SHADER,
  CROWD_FRAGMENT_SHADER,
  CROWD_VERTEX_SHADER,
  LED_BOARD_FRAGMENT_SHADER,
  LED_BOARD_VERTEX_SHADER,
  SUPPORTER_FLAG_FRAGMENT_SHADER,
  SUPPORTER_FLAG_VERTEX_SHADER,
  createEmptySeatGeometry,
  createSpectatorArmsGeometry,
  createSpectatorHeadGeometry,
  createSpectatorTorsoGeometry,
} from './stadiumCrowd';

export interface StadiumEnvironmentProps {
  incident: VarIncident;
  stadiumVerdict?: StadiumVerdictState | null;
  timelineEvents?: TimelineEvent[];
  playbackRef?: MutableRefObject<PlaybackRefState>;
}

interface CrowdSeat {
  x: number;
  baseY: number;
  z: number;
  rotY: number;
  scaleX: number;
  scaleY: number;
  phase: number;
  speed: number;
  cheerWeight: number;
  armsBias: number;
  color: THREE.Color;
  headColor: THREE.Color;
}

interface EmptySeat {
  x: number;
  baseY: number;
  z: number;
  rotY: number;
  color: THREE.Color;
}

interface FlashNode {
  x: number;
  y: number;
  z: number;
  phase: number;
  period: number;
  burstPeriod: number;
}

interface NetMeshBufferData {
  geometry: THREE.PlaneGeometry;
  basePos: Float32Array;
  pinMask: Float32Array;
}

interface CornerFlagBufferData {
  geometry: THREE.BufferGeometry;
  baseX: Float32Array;
  baseY: Float32Array;
  uFactor: Float32Array;
}

const FLASH_COUNT = 148;
const MIST_MAX_COUNT = 400;
const LOW_MIST_COUNT = 96;
const RAIN_STREAK_COUNT = 640;
const GRASS_TUFT_COUNT = 16000;

// Bowl geometry constants — straight stands + 4 seamless 90° corner quadrants
const BOWL_CORNER_X = 46.5;
const BOWL_CORNER_Z = 26.5;
const BOWL_INNER_RADIUS = 15.5;
// Inner perimeter wall lies at |z| = 42.0 (N/S), |x| = 62.0 (E/W)
const CORNER_SEGMENTS = 14;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createSkyDomeGeometry(): THREE.BufferGeometry {
  return new THREE.SphereGeometry(280, 36, 24);
}

const SKY_DOME_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_DOME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uCityGlowColor;
  uniform float uCloudDensity;
  uniform float uStarVisibility;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm3(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      v += amp * valueNoise(p);
      p = rot * p * 2.05 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elev = clamp(dir.y, 0.0, 1.0);

    // Base night/dusk vertical gradient
    vec3 col;
    if (elev < 0.24) {
      col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, elev));
    } else {
      col = mix(uMidColor, uZenithColor, smoothstep(0.24, 0.88, elev));
    }

    // Subtle distant urban city glow / light pollution hugging the horizon outside the bowl
    float az = atan(dir.z, dir.x);
    float cityWave = 0.62 + 0.22 * sin(az * 3.0 + 0.9) + 0.16 * sin(az * 7.0 - 1.4);
    float cityBand = exp(-elev * 9.5) * cityWave;
    col += uCityGlowColor * cityBand * 0.42;

    // Stadium floodlight sky-bounce bloom hovering gently over the bowl center
    float bowlGlow = smoothstep(0.04, 0.45, elev) * exp(-max(0.0, elev - 0.18) * 3.8);
    col += vec3(0.035, 0.068, 0.115) * bowlGlow * (0.6 + uCloudDensity * 0.9);

    // High-altitude drifting clouds projected onto a curved sky plane
    if (dir.y > 0.02) {
      vec2 skyUv = dir.xz / (dir.y + 0.22);
      vec2 drift = vec2(uTime * 0.0085, uTime * 0.0032);
      float c1 = fbm3(skyUv * 0.85 + drift);
      float c2 = fbm3(skyUv * 1.9 - drift * 0.6 + vec2(4.2, -1.7));
      float cloud = smoothstep(0.38, 0.82, c1 * 0.72 + c2 * 0.28);
      float horizonFade = smoothstep(0.02, 0.20, dir.y);
      vec3 cloudLit = mix(uHorizonColor * 1.35, vec3(0.11, 0.17, 0.28), 0.55);
      cloudLit += uCityGlowColor * exp(-elev * 6.0) * 0.35;
      col = mix(col, cloudLit, cloud * horizonFade * uCloudDensity);
    }

    // Subtle crisp stars at higher elevation on clear nights
    if (uStarVisibility > 0.01 && dir.y > 0.18) {
      vec2 starGrid = floor((dir.xz / (dir.y + 0.35)) * 180.0);
      float sHash = hash21(starGrid);
      if (sHash > 0.9965) {
        float twinkle = 0.7 + 0.3 * sin(uTime * 1.8 + sHash * 240.0);
        float starMask = smoothstep(0.18, 0.55, dir.y) * uStarVisibility;
        col += vec3(0.75, 0.86, 1.0) * twinkle * starMask * 0.55;
      }
    }

    // Darken below horizon
    float belowMask = smoothstep(-0.08, 0.02, dir.y);
    col *= mix(0.28, 1.0, belowMask);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const VOLUMETRIC_CONE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    vViewNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const VOLUMETRIC_CONE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uPower;
  uniform float uDustStrength;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;

  void main() {
    // Soft Fresnel edge falloff melts cone sides cleanly into night air
    float ndotv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
    float edgeSoft = pow(clamp(ndotv, 0.0, 1.0), uPower);

    // Axial fade: strongest near the lamp rack (vUv.y == 1.0), softly dissolving toward pitch
    float topFade = 1.0 - smoothstep(0.92, 1.0, vUv.y);
    float bottomFade = smoothstep(0.0, 0.34, vUv.y);
    float axialDecay = mix(0.18, 1.0, pow(clamp(vUv.y, 0.0, 1.0), 1.35));

    // Subtle volumetric haze striations drifting slowly through the beam
    float ray1 = 0.84 + 0.16 * sin(vUv.x * 37.699 + uTime * 0.25 + vWorldPos.y * 0.08);
    float ray2 = 0.88 + 0.12 * cos(vWorldPos.x * 0.17 - vWorldPos.z * 0.13 + uTime * 0.42);
    float hazeMod = mix(1.0, ray1 * ray2, uDustStrength);

    float alpha = edgeSoft * topFade * bottomFade * axialDecay * hazeMod * uOpacity;
    gl_FragColor = vec4(uColor * alpha, alpha);
  }
`;

function getStatusAccentHex(status: JumbotronStatus): string {
  switch (status) {
    case 'VAR_CHECKING':
      return '#00e5ff';
    case 'OFR_REVIEW':
      return '#ffb300';
    case 'GOAL_AWARDED':
      return '#10b981';
    case 'GOAL_DISALLOWED':
    case 'PENALTY':
    case 'RED_CARD':
      return '#ff2e4c';
    case 'NO_PENALTY':
      return '#00e5ff';
    case 'YELLOW_CARD':
      return '#facc15';
  }
}

// ============================================================================
// Parametric Swept Stadium Bowl Builder (Zero Gaps Across All 4 Stands + Corners)
// ============================================================================

type Profile2D = ReadonlyArray<readonly [number, number]>;

function pushOrientedQuad(
  positions: number[],
  normals: number[],
  uvs: number[],
  p00: THREE.Vector3,
  p10: THREE.Vector3,
  p11: THREE.Vector3,
  p01: THREE.Vector3,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  expectedNormal: THREE.Vector3
): void {
  const e1 = p10.clone().sub(p00);
  const e2 = p01.clone().sub(p00);
  const cross = e1.cross(e2);
  const dot = cross.dot(expectedNormal);
  const n = expectedNormal.clone().normalize();

  if (dot >= 0) {
    positions.push(
      p00.x, p00.y, p00.z,
      p10.x, p10.y, p10.z,
      p11.x, p11.y, p11.z,
      p00.x, p00.y, p00.z,
      p11.x, p11.y, p11.z,
      p01.x, p01.y, p01.z
    );
    uvs.push(
      u0, v0,
      u1, v0,
      u1, v1,
      u0, v0,
      u1, v1,
      u0, v1
    );
  } else {
    positions.push(
      p00.x, p00.y, p00.z,
      p11.x, p11.y, p11.z,
      p10.x, p10.y, p10.z,
      p00.x, p00.y, p00.z,
      p01.x, p01.y, p01.z,
      p11.x, p11.y, p11.z
    );
    uvs.push(
      u0, v0,
      u1, v1,
      u1, v0,
      u0, v0,
      u0, v1,
      u1, v1
    );
  }

  for (let i = 0; i < 6; i++) {
    normals.push(n.x, n.y, n.z);
  }
}

/**
 * Sweeps a 2D cross-section profile [(d, y), ...] continuously around the entire
 * stadium perimeter: 4 straight stands + 4 corner 90-degree quadrants.
 * `d` is radial distance outward from the inner bowl boundary.
 * Generates continuous world-arc-length UVs so PBR concrete & suite textures wrap seamlessly.
 */
function buildFullStadiumRingGeometry(
  profile: Profile2D,
  uScale = 0.085,
  vScale = 0.14,
  normalizeV = false
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const corners: Array<{
    cx: number;
    cz: number;
    thetaStart: number;
    thetaEnd: number;
  }> = [
    { cx: BOWL_CORNER_X, cz: BOWL_CORNER_Z, thetaStart: 0, thetaEnd: Math.PI * 0.5 },
    { cx: -BOWL_CORNER_X, cz: BOWL_CORNER_Z, thetaStart: Math.PI * 0.5, thetaEnd: Math.PI },
    { cx: -BOWL_CORNER_X, cz: -BOWL_CORNER_Z, thetaStart: Math.PI, thetaEnd: Math.PI * 1.5 },
    { cx: BOWL_CORNER_X, cz: -BOWL_CORNER_Z, thetaStart: Math.PI * 1.5, thetaEnd: Math.PI * 2 },
  ];

  // Ordered ring of spine slices (each slice has origin (ox, oz) and outward unit normal (nx, nz))
  interface RingSlice {
    ox: number;
    oz: number;
    nx: number;
    nz: number;
  }

  const slices: RingSlice[] = [];

  // East straight (+X): z from -BOWL_CORNER_Z to +BOWL_CORNER_Z
  slices.push({ ox: BOWL_CORNER_X + BOWL_INNER_RADIUS, oz: -BOWL_CORNER_Z, nx: 1, nz: 0 });
  slices.push({ ox: BOWL_CORNER_X + BOWL_INNER_RADIUS, oz: BOWL_CORNER_Z, nx: 1, nz: 0 });

  // SE Corner (0 -> PI/2)
  for (let i = 1; i <= CORNER_SEGMENTS; i++) {
    const theta = corners[0].thetaStart + (i / CORNER_SEGMENTS) * (corners[0].thetaEnd - corners[0].thetaStart);
    const nx = Math.cos(theta);
    const nz = Math.sin(theta);
    slices.push({
      ox: corners[0].cx + BOWL_INNER_RADIUS * nx,
      oz: corners[0].cz + BOWL_INNER_RADIUS * nz,
      nx,
      nz,
    });
  }

  // South straight (+Z): x from +BOWL_CORNER_X to -BOWL_CORNER_X
  slices.push({ ox: -BOWL_CORNER_X, oz: BOWL_CORNER_Z + BOWL_INNER_RADIUS, nx: 0, nz: 1 });

  // SW Corner (PI/2 -> PI)
  for (let i = 1; i <= CORNER_SEGMENTS; i++) {
    const theta = corners[1].thetaStart + (i / CORNER_SEGMENTS) * (corners[1].thetaEnd - corners[1].thetaStart);
    const nx = Math.cos(theta);
    const nz = Math.sin(theta);
    slices.push({
      ox: corners[1].cx + BOWL_INNER_RADIUS * nx,
      oz: corners[1].cz + BOWL_INNER_RADIUS * nz,
      nx,
      nz,
    });
  }

  // West straight (-X): z from +BOWL_CORNER_Z to -BOWL_CORNER_Z
  slices.push({ ox: -(BOWL_CORNER_X + BOWL_INNER_RADIUS), oz: -BOWL_CORNER_Z, nx: -1, nz: 0 });

  // NW Corner (PI -> 3PI/2)
  for (let i = 1; i <= CORNER_SEGMENTS; i++) {
    const theta = corners[2].thetaStart + (i / CORNER_SEGMENTS) * (corners[2].thetaEnd - corners[2].thetaStart);
    const nx = Math.cos(theta);
    const nz = Math.sin(theta);
    slices.push({
      ox: corners[2].cx + BOWL_INNER_RADIUS * nx,
      oz: corners[2].cz + BOWL_INNER_RADIUS * nz,
      nx,
      nz,
    });
  }

  // North straight (-Z): x from -BOWL_CORNER_X to +BOWL_CORNER_X
  slices.push({ ox: BOWL_CORNER_X, oz: -(BOWL_CORNER_Z + BOWL_INNER_RADIUS), nx: 0, nz: -1 });

  // NE Corner (3PI/2 -> 2PI)
  for (let i = 1; i <= CORNER_SEGMENTS; i++) {
    const theta = corners[3].thetaStart + (i / CORNER_SEGMENTS) * (corners[3].thetaEnd - corners[3].thetaStart);
    const nx = Math.cos(theta);
    const nz = Math.sin(theta);
    slices.push({
      ox: corners[3].cx + BOWL_INNER_RADIUS * nx,
      oz: corners[3].cz + BOWL_INNER_RADIUS * nz,
      nx,
      nz,
    });
  }

  // Precompute cumulative profile arc length for crisp vertical UV mapping
  const profArc: number[] = [0];
  for (let p = 0; p < profile.length - 1; p++) {
    const dr = profile[p + 1][0] - profile[p][0];
    const dy = profile[p + 1][1] - profile[p][1];
    profArc.push(profArc[p] + Math.hypot(dr, dy));
  }
  const totalProfArc = Math.max(1e-5, profArc[profArc.length - 1]);

  const p00 = new THREE.Vector3();
  const p10 = new THREE.Vector3();
  const p11 = new THREE.Vector3();
  const p01 = new THREE.Vector3();
  const expectedN = new THREE.Vector3();

  let cumPerimeter = 0;
  for (let s = 0; s < slices.length - 1; s++) {
    const a = slices[s];
    const b = slices[s + 1];
    const segLen = Math.hypot(b.ox - a.ox, b.oz - a.oz);
    // Skip zero-length seam slices
    if (segLen < 1e-4 && Math.hypot(b.nx - a.nx, b.nz - a.nz) < 1e-4) {
      continue;
    }

    const u0 = cumPerimeter * uScale;
    cumPerimeter += segLen;
    const u1 = cumPerimeter * uScale;

    const midNx = (a.nx + b.nx) * 0.5;
    const midNz = (a.nz + b.nz) * 0.5;
    const invLen = 1 / Math.max(1e-5, Math.hypot(midNx, midNz));
    const avgNx = midNx * invLen;
    const avgNz = midNz * invLen;

    for (let p = 0; p < profile.length - 1; p++) {
      const [d0, y0] = profile[p];
      const [d1, y1] = profile[p + 1];
      const dr = d1 - d0;
      const dy = y1 - y0;
      if (Math.hypot(dr, dy) < 1e-5) continue;

      // 2D tangent (dr, dy) -> inward/upward normal (-dy, dr)
      const nr = -dy;
      const ny = dr;

      p00.set(a.ox + a.nx * d0, y0, a.oz + a.nz * d0);
      p10.set(b.ox + b.nx * d0, y0, b.oz + b.nz * d0);
      p11.set(b.ox + b.nx * d1, y1, b.oz + b.nz * d1);
      p01.set(a.ox + a.nx * d1, y1, a.oz + a.nz * d1);

      const v0 = normalizeV ? profArc[p] / totalProfArc : profArc[p] * vScale;
      const v1 = normalizeV ? profArc[p + 1] / totalProfArc : profArc[p + 1] * vScale;

      expectedN.set(avgNx * nr, ny, avgNz * nr);
      pushOrientedQuad(positions, normals, uvs, p00, p10, p11, p01, u0, u1, v0, v1, expectedN);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

function createBowlConcreteGeometry(): THREE.BufferGeometry {
  const profile: Array<[number, number]> = [[0, 0], [0, 1.78], [0.45, 1.78]];

  // Lower Seating Tier: 9 terraced concrete steps (d: 0.45 -> 10.35, y: 1.78 -> 8.62)
  let d = 0.45;
  let y = 1.78;
  for (let i = 0; i < 9; i++) {
    y += 0.76;
    profile.push([d, y]);
    d += 1.1;
    profile.push([d, y]);
  }

  // Mid Concourse Hospitality Gallery Recess & Upper Tier Cantilever Lip (d: 10.35 -> 11.8 -> 10.8)
  profile.push([11.8, 8.62], [11.8, 10.42], [10.8, 10.42], [10.8, 10.95]);

  // Upper Seating Tier: 9 steeper terraced steps (d: 10.8 -> 21.6, y: 10.95 -> 19.95)
  d = 10.8;
  y = 10.95;
  for (let i = 0; i < 9; i++) {
    y += 1.0;
    profile.push([d, y]);
    d += 1.2;
    profile.push([d, y]);
  }

  // Upper Concourse + Rear Perimeter Wall + Exterior Facade Enclosure Down to Ground
  profile.push([23.3, 19.95], [23.3, 25.55], [23.75, 25.55], [23.75, 0]);
  return buildFullStadiumRingGeometry(profile, 0.085, 0.14);
}

function createRoofCanopyGeometry(): THREE.BufferGeometry {
  // Swept canopy deck: underside soffit -> inner lip -> top deck -> outer fascia
  const profile: Profile2D = [
    [23.9, 25.65],
    [3.8, 23.62],
    [3.8, 24.08],
    [24.0, 26.25],
    [23.9, 25.65],
  ];
  return buildFullStadiumRingGeometry(profile, 0.06, 0.08);
}

function createRoofPolycarbonateLipGeometry(): THREE.BufferGeometry {
  // Translucent polycarbonate inner leading roof lip catching floodlight bounce
  const profile: Profile2D = [
    [3.85, 23.66],
    [2.55, 23.5],
    [2.55, 23.64],
    [3.85, 23.82],
  ];
  return buildFullStadiumRingGeometry(profile, 0.08, 0.35);
}

function createHospitalitySuiteRibbonGeometry(): THREE.BufferGeometry {
  // Continuous recessed interior box gallery wall running cleanly under upper-tier cantilever lip
  const profile: Profile2D = [
    [11.42, 8.66],
    [11.42, 10.38],
  ];
  return buildFullStadiumRingGeometry(profile, 0.032, 1.0, true);
}

function createHospitalitySuiteGlassGeometry(): THREE.BufferGeometry {
  // Subtle angled reflective outer glazing slightly ahead of interior suites
  const profile: Profile2D = [
    [11.34, 8.66],
    [11.34, 10.38],
  ];
  return buildFullStadiumRingGeometry(profile, 0.04, 1.0, true);
}

function createFasciaRibbonGeometry(): THREE.BufferGeometry {
  const profile: Profile2D = [
    [10.75, 10.4],
    [10.75, 10.94],
    [11.05, 10.94],
    [11.05, 10.4],
  ];
  return buildFullStadiumRingGeometry(profile, 0.08, 0.5);
}

function createCatwalkBeamGeometry(): THREE.BufferGeometry {
  // Suspended structural walkway beam hanging beneath roof cantilever
  const profile: Profile2D = [
    [4.85, 22.02],
    [4.85, 22.38],
    [6.02, 22.38],
    [6.02, 22.02],
    [4.85, 22.02],
  ];
  return buildFullStadiumRingGeometry(profile, 0.12, 0.35);
}

function createCatwalkLedStripGeometry(): THREE.BufferGeometry {
  const profile: Profile2D = [
    [4.77, 22.06],
    [4.77, 22.28],
    [4.87, 22.28],
    [4.87, 22.06],
    [4.77, 22.06],
  ];
  return buildFullStadiumRingGeometry(profile, 0.1, 0.5);
}

function buildRoofTrussMatrices(): THREE.Matrix4[] {
  const matrices: THREE.Matrix4[] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  const addBeam = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    w: number,
    h: number
  ): void => {
    pA.set(ax, ay, az);
    pB.set(bx, by, bz);
    dir.subVectors(pB, pA);
    const len = dir.length();
    if (len < 1e-4) return;
    dir.multiplyScalar(1 / len);
    mid.addVectors(pA, pB).multiplyScalar(0.5);
    quat.setFromUnitVectors(Y_AXIS, dir);
    scale.set(w, len, h);
    const m = new THREE.Matrix4().compose(mid, quat, scale);
    matrices.push(m);
  };

  interface TrussAnchor {
    ox: number;
    oz: number;
    nx: number;
    nz: number;
  }

  const anchors: TrussAnchor[] = [];
  const dInner = 4.05;
  const dOuter = 23.45;
  const topYInner = 23.58;
  const topYOuter = 25.56;
  const botYInner = 23.22;
  const botYOuter = 22.42;
  const bays = 6;

  // North & South straight trusses (x = -40..+40 every 10m)
  for (const sideZ of [-1, 1] as const) {
    for (let x = -40; x <= 40; x += 10) {
      anchors.push({
        ox: x,
        oz: sideZ * (BOWL_CORNER_Z + BOWL_INNER_RADIUS),
        nx: 0,
        nz: sideZ,
      });
    }
  }

  // East & West straight trusses (z = -20..+20 every 10m)
  for (const sideX of [-1, 1] as const) {
    for (let z = -20; z <= 20; z += 10) {
      anchors.push({
        ox: sideX * (BOWL_CORNER_X + BOWL_INNER_RADIUS),
        oz: z,
        nx: sideX,
        nz: 0,
      });
    }
  }

  // 4 Corner radial trusses (3 per quadrant: 22.5°, 45°, 67.5°)
  const cornerDefs = [
    { cx: BOWL_CORNER_X, cz: BOWL_CORNER_Z, start: 0 },
    { cx: -BOWL_CORNER_X, cz: BOWL_CORNER_Z, start: Math.PI * 0.5 },
    { cx: -BOWL_CORNER_X, cz: -BOWL_CORNER_Z, start: Math.PI },
    { cx: BOWL_CORNER_X, cz: -BOWL_CORNER_Z, start: Math.PI * 1.5 },
  ];
  for (const c of cornerDefs) {
    for (let k = 1; k <= 3; k++) {
      const th = c.start + (k / 4) * (Math.PI * 0.5);
      const nx = Math.cos(th);
      const nz = Math.sin(th);
      anchors.push({
        ox: c.cx + BOWL_INNER_RADIUS * nx,
        oz: c.cz + BOWL_INNER_RADIUS * nz,
        nx,
        nz,
      });
    }
  }

  for (const a of anchors) {
    // Top chord
    const tx0 = a.ox + a.nx * dInner;
    const tz0 = a.oz + a.nz * dInner;
    const tx1 = a.ox + a.nx * dOuter;
    const tz1 = a.oz + a.nz * dOuter;
    addBeam(tx0, topYInner, tz0, tx1, topYOuter, tz1, 0.34, 0.34);

    // Bottom tapered chord
    addBeam(tx0, botYInner, tz0, tx1, botYOuter, tz1, 0.3, 0.3);

    // Rear structural steel pylon anchor column
    const rx = a.ox + a.nx * 23.0;
    const rz = a.oz + a.nz * 23.0;
    addBeam(rx, 19.6, rz, rx, 25.55, rz, 0.44, 0.44);

    // Catwalk vertical suspension hanger rod at d = 5.4
    const hx = a.ox + a.nx * 5.4;
    const hz = a.oz + a.nz * 5.4;
    addBeam(hx, 22.34, hz, hx, 23.38, hz, 0.11, 0.11);

    // Warren diagonal web struts + vertical posts
    for (let b = 0; b < bays; b++) {
      const f0 = b / bays;
      const f1 = (b + 1) / bays;
      const d0 = dInner + (dOuter - dInner) * f0;
      const d1 = dInner + (dOuter - dInner) * f1;
      const ty0 = topYInner + (topYOuter - topYInner) * f0;
      const ty1 = topYInner + (topYOuter - topYInner) * f1;
      const by0 = botYInner + (botYOuter - botYInner) * f0;
      const by1 = botYInner + (botYOuter - botYInner) * f1;

      const x0 = a.ox + a.nx * d0;
      const z0 = a.oz + a.nz * d0;
      const x1 = a.ox + a.nx * d1;
      const z1 = a.oz + a.nz * d1;

      if (b % 2 === 0) {
        addBeam(x0, by0, z0, x1, ty1, z1, 0.16, 0.16);
      } else {
        addBeam(x0, ty0, z0, x1, by1, z1, 0.16, 0.16);
      }
      addBeam(x1, by1, z1, x1, ty1, z1, 0.14, 0.14);
    }
  }

  // Perimeter ring purlin trusses (inner ring d=4.2, mid ring d=13.6, outer ring d=23.1)
  const ringSpine: Array<{ ox: number; oz: number; nx: number; nz: number }> = [];
  ringSpine.push({ ox: BOWL_CORNER_X + BOWL_INNER_RADIUS, oz: -BOWL_CORNER_Z, nx: 1, nz: 0 });
  ringSpine.push({ ox: BOWL_CORNER_X + BOWL_INNER_RADIUS, oz: BOWL_CORNER_Z, nx: 1, nz: 0 });
  for (let i = 1; i <= 8; i++) {
    const th = (i / 8) * Math.PI * 0.5;
    ringSpine.push({
      ox: BOWL_CORNER_X + BOWL_INNER_RADIUS * Math.cos(th),
      oz: BOWL_CORNER_Z + BOWL_INNER_RADIUS * Math.sin(th),
      nx: Math.cos(th),
      nz: Math.sin(th),
    });
  }
  ringSpine.push({ ox: -BOWL_CORNER_X, oz: BOWL_CORNER_Z + BOWL_INNER_RADIUS, nx: 0, nz: 1 });
  for (let i = 1; i <= 8; i++) {
    const th = Math.PI * 0.5 + (i / 8) * Math.PI * 0.5;
    ringSpine.push({
      ox: -BOWL_CORNER_X + BOWL_INNER_RADIUS * Math.cos(th),
      oz: BOWL_CORNER_Z + BOWL_INNER_RADIUS * Math.sin(th),
      nx: Math.cos(th),
      nz: Math.sin(th),
    });
  }
  ringSpine.push({ ox: -(BOWL_CORNER_X + BOWL_INNER_RADIUS), oz: -BOWL_CORNER_Z, nx: -1, nz: 0 });
  for (let i = 1; i <= 8; i++) {
    const th = Math.PI + (i / 8) * Math.PI * 0.5;
    ringSpine.push({
      ox: -BOWL_CORNER_X + BOWL_INNER_RADIUS * Math.cos(th),
      oz: -BOWL_CORNER_Z + BOWL_INNER_RADIUS * Math.sin(th),
      nx: Math.cos(th),
      nz: Math.sin(th),
    });
  }
  ringSpine.push({ ox: BOWL_CORNER_X, oz: -(BOWL_CORNER_Z + BOWL_INNER_RADIUS), nx: 0, nz: -1 });
  for (let i = 1; i <= 8; i++) {
    const th = Math.PI * 1.5 + (i / 8) * Math.PI * 0.5;
    ringSpine.push({
      ox: BOWL_CORNER_X + BOWL_INNER_RADIUS * Math.cos(th),
      oz: -BOWL_CORNER_Z + BOWL_INNER_RADIUS * Math.sin(th),
      nx: Math.cos(th),
      nz: Math.sin(th),
    });
  }

  const ringChords: Array<[number, number, number]> = [
    [4.15, 23.35, 0.28],
    [8.9, 23.76, 0.18],
    [13.6, 24.15, 0.24],
    [18.3, 24.64, 0.18],
    [23.0, 25.15, 0.28],
  ];

  for (const [rd, ry, thick] of ringChords) {
    for (let i = 0; i < ringSpine.length - 1; i++) {
      const s0 = ringSpine[i];
      const s1 = ringSpine[i + 1];
      addBeam(
        s0.ox + s0.nx * rd,
        ry,
        s0.oz + s0.nz * rd,
        s1.ox + s1.nx * rd,
        ry,
        s1.oz + s1.nz * rd,
        thick,
        thick
      );
    }
  }

  // Diagonal cross-bracing tension X-rods between adjacent straight trusses (mid & outer bays)
  const braceBays: Array<[number, number]> = [
    [4.6, 12.8],
    [12.8, 21.8],
  ];
  for (const sideZ of [-1, 1] as const) {
    const zBase = sideZ * (BOWL_CORNER_Z + BOWL_INNER_RADIUS);
    for (let x = -40; x < 40; x += 10) {
      for (const [d0, d1] of braceBays) {
        const y0 = botYInner + (botYOuter - botYInner) * ((d0 - dInner) / (dOuter - dInner));
        const y1 = botYInner + (botYOuter - botYInner) * ((d1 - dInner) / (dOuter - dInner));
        const z0 = zBase + sideZ * d0;
        const z1 = zBase + sideZ * d1;
        addBeam(x, y0, z0, x + 10, y1, z1, 0.055, 0.055);
        addBeam(x + 10, y0, z0, x, y1, z1, 0.055, 0.055);
      }
    }
  }
  for (const sideX of [-1, 1] as const) {
    const xBase = sideX * (BOWL_CORNER_X + BOWL_INNER_RADIUS);
    for (let z = -20; z < 20; z += 10) {
      for (const [d0, d1] of braceBays) {
        const y0 = botYInner + (botYOuter - botYInner) * ((d0 - dInner) / (dOuter - dInner));
        const y1 = botYInner + (botYOuter - botYInner) * ((d1 - dInner) / (dOuter - dInner));
        const x0 = xBase + sideX * d0;
        const x1 = xBase + sideX * d1;
        addBeam(x0, y0, z, x1, y1, z + 10, 0.055, 0.055);
        addBeam(x0, y0, z + 10, x1, y1, z, 0.055, 0.055);
      }
    }
  }

  return matrices;
}

// ============================================================================
// Curved Multi-Blade 3D Grass Tuft Geometry (Custom ShaderMaterial, GPU Wind)
// ============================================================================

function createGrassTuftGeometry(): THREE.BufferGeometry {
  // 3 fanned curved tapered blades per tuft (5 verts, 3 tris per blade = 15 verts, 9 tris / tuft)
  const bladeConfigs = [
    { yaw: 0.0, offsetR: 0.014, width: 0.013, height: 0.072, arch: 0.022, seed: 0.13 },
    { yaw: 2.094, offsetR: 0.016, width: 0.012, height: 0.062, arch: 0.026, seed: 0.57 },
    { yaw: 4.189, offsetR: 0.013, width: 0.014, height: 0.081, arch: 0.019, seed: 0.89 },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const bladeHeights: number[] = [];
  const bladeSeeds: number[] = [];
  const indices: number[] = [];

  const tmp = new THREE.Vector3();

  bladeConfigs.forEach((cfg, bIdx) => {
    const cy = Math.cos(cfg.yaw);
    const sy = Math.sin(cfg.yaw);
    const ox = sy * cfg.offsetR;
    const oz = cy * cfg.offsetR;
    const hw = cfg.width * 0.5;
    const midW = hw * 0.62;
    const midH = cfg.height * 0.48;
    const midArch = cfg.arch * 0.28;

    // Local blade points: base L, base R, mid R, mid L, tip
    const localVerts: Array<[number, number, number, number]> = [
      [-hw, 0.0, 0.0, 0.0],
      [hw, 0.0, 0.0, 0.0],
      [midW, midH, midArch, 0.48],
      [-midW, midH, midArch, 0.48],
      [0.0, cfg.height, cfg.arch, 1.0],
    ];

    const localNorms: Array<[number, number, number]> = [
      [0.0, 0.25, 0.97],
      [0.0, 0.25, 0.97],
      [0.0, 0.42, 0.91],
      [0.0, 0.42, 0.91],
      [0.0, 0.62, 0.78],
    ];

    const baseVertIndex = bIdx * 5;
    for (let v = 0; v < 5; v++) {
      const [lx, ly, lz, hNorm] = localVerts[v];
      // Rotate blade around Y axis
      const wx = ox + lx * cy + lz * sy;
      const wz = oz - lx * sy + lz * cy;
      positions.push(wx, ly, wz);

      const [lnx, lny, lnz] = localNorms[v];
      tmp.set(lnx * cy + lnz * sy, lny, -lnx * sy + lnz * cy).normalize();
      normals.push(tmp.x, tmp.y, tmp.z);

      bladeHeights.push(hNorm);
      bladeSeeds.push(cfg.seed);
    }

    indices.push(
      baseVertIndex + 0, baseVertIndex + 1, baseVertIndex + 2,
      baseVertIndex + 0, baseVertIndex + 2, baseVertIndex + 3,
      baseVertIndex + 3, baseVertIndex + 2, baseVertIndex + 4
    );
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aBladeH', new THREE.Float32BufferAttribute(bladeHeights, 1));
  geo.setAttribute('aBladeSeed', new THREE.Float32BufferAttribute(bladeSeeds, 1));
  geo.setIndex(indices);
  return geo;
}

const GRASS_TUFT_VERTEX_SHADER = /* glsl */ `
  attribute float aBladeH;
  attribute float aBladeSeed;
  attribute vec4 aTuftData; // x: mowStripe (0/1), y: wear (0..1), z: phase, w: heightScale
  attribute vec3 aTuftTint;

  uniform float uTime;
  uniform float uWetness;
  uniform vec3 uFocusCenter;
  uniform float uFadeNear;
  uniform float uFadeFar;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vBladeH;
  varying float vMowStripe;
  varying float vWear;
  varying vec3 vTint;
  varying float vBladeSeed;
  varying float vTuftPhase;
  varying float vDistFade;

  void main() {
    vec3 instRoot = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
    float distToFocus = length(instRoot.xz - uFocusCenter.xz);
    float distFade = 1.0 - smoothstep(uFadeNear, uFadeFar, distToFocus);

    vec3 localPos = position;
    // Scale blade height smoothly to 0 in outer ring so tufts dissolve seamlessly into PBR pitch
    localPos.y *= max(0.0, aTuftData.w * distFade);
    localPos.xz *= mix(0.65, 1.0, distFade);

    vec4 worldPosition = instanceMatrix * vec4(localPos, 1.0);

    // Layered GPU wind sway (roots stay pinned at y = 0)
    float hBend = aBladeH * aBladeH * distFade;
    float gustWave = sin(uTime * 1.9 + instRoot.x * 0.28 + instRoot.z * 0.22 + aTuftData.z * 0.6);
    float flutter = sin(uTime * 4.4 + instRoot.x * 1.15 - instRoot.z * 0.85 + aBladeSeed * 6.2831);
    float crossWave = cos(uTime * 1.45 + instRoot.z * 0.36 - instRoot.x * 0.18 + aTuftData.z);
    float windAmp = mix(0.017, 0.026, uWetness * 0.5);

    worldPosition.x += (gustWave * 0.68 + flutter * 0.32) * windAmp * hBend;
    worldPosition.z += crossWave * (windAmp * 0.65) * hBend;

    vec3 worldN = normalize(mat3(instanceMatrix) * normal);
    // Subtle directional mow lean matching pitch plane normal map
    float mowDir = aTuftData.x > 0.5 ? 0.16 : -0.16;
    worldN = normalize(worldN + vec3(mowDir * 0.42, 0.36, 0.0));

    vWorldPos = worldPosition.xyz;
    vWorldNormal = worldN;
    vBladeH = aBladeH;
    vMowStripe = aTuftData.x;
    vWear = aTuftData.y;
    vTint = aTuftTint;
    vBladeSeed = aBladeSeed;
    vTuftPhase = aTuftData.z;
    vDistFade = distFade;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const GRASS_TUFT_FRAGMENT_SHADER = /* glsl */ `
  uniform float uWetness;
  uniform vec3 uKeyLightDir;
  uniform vec3 uFillLightDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vBladeH;
  varying float vMowStripe;
  varying float vWear;
  varying vec3 vTint;
  varying float vBladeSeed;
  varying float vTuftPhase;
  varying float vDistFade;

  void main() {
    if (vDistFade <= 0.01) discard;

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;

    // Two-tone natural desaturated ryegrass olive base matched to 2048x1024 diffuse map (linear space)
    vec3 darkMowBase = vec3(0.044, 0.098, 0.024);
    vec3 lightMowBase = vec3(0.071, 0.146, 0.035);
    vec3 baseGrass = mix(darkMowBase, lightMowBase, vMowStripe);

    // Subtle per-tuft & per-blade hue/value variation with soft natural clumping
    float clumpTone = 0.92 + 0.16 * sin(vWorldPos.x * 0.85 + vWorldPos.z * 0.72);
    baseGrass *= mix(0.86, 1.14, vBladeSeed) * vTint * clumpTone;

    // ~8% golden-brown dry dead-blade variance per individual blade for biological realism
    float deadRoll = fract(sin(dot(vec2(vTuftPhase * 13.7, vBladeSeed * 41.9), vec2(12.9898, 78.233))) * 43758.5453);
    float deadBlend = smoothstep(0.915, 0.945, deadRoll);
    vec3 deadBladeColor = vec3(0.205, 0.155, 0.056) * mix(0.85, 1.18, fract(deadRoll * 17.3));
    baseGrass = mix(baseGrass, deadBladeColor, deadBlend * 0.88);

    // Cooler, slightly darker damp turf response when wet under drizzle/mist
    baseGrass = mix(baseGrass, baseGrass * vec3(0.80, 0.84, 0.88), uWetness);

    // Blend worn penalty-box / goalmouth / corner-flag tufts toward warm straw-olive
    vec3 wornStraw = vec3(0.158, 0.128, 0.052);
    baseGrass = mix(baseGrass, wornStraw, clamp(vWear * 0.84, 0.0, 0.80));

    // Tip brightening + subtle warm-loam root occlusion & cool sky bounce at tips
    vec3 rootShadow = mix(vec3(0.040, 0.032, 0.018), baseGrass, 0.62);
    vec3 tipTint = baseGrass * vec3(1.18, 1.24, 0.92);
    vec3 albedo = mix(rootShadow, baseGrass, smoothstep(0.0, 0.35, vBladeH));
    albedo = mix(albedo, tipTint, smoothstep(0.28, 1.0, vBladeH));
    float rootAo = mix(0.28, 1.0, pow(clamp(vBladeH, 0.0, 1.0), 0.78));
    float clumpAo = mix(0.88, 1.06, clamp(clumpTone - 0.5, 0.0, 1.0));
    float ao = rootAo * clumpAo;

    // Broadcast floodlight diffuse lighting + cool sky / olive turf hemisphere ambient
    float ndlKey = max(dot(N, uKeyLightDir), 0.0);
    float ndlFill = max(dot(N, uFillLightDir), 0.0);
    float upFill = N.y * 0.5 + 0.5;
    vec3 ambient = albedo * mix(vec3(0.24, 0.28, 0.22), vec3(0.42, 0.49, 0.52), upFill);
    vec3 diffuse = albedo * (vec3(0.96, 0.98, 0.98) * ndlKey * 1.12 + vec3(0.76, 0.85, 0.98) * ndlFill * 0.48);

    // Warm ryegrass-olive backlit subsurface sheen (not neon emerald)
    float backKey = pow(max(dot(-V, uKeyLightDir), 0.0), 3.0);
    float backFill = pow(max(dot(-V, uFillLightDir), 0.0), 3.0);
    float translucencyMask = pow(clamp(vBladeH, 0.0, 1.0), 1.35) * (1.0 - vWear * 0.6) * (1.0 - deadBlend * 0.55);
    vec3 sssColor = mix(vec3(0.28, 0.42, 0.14), vec3(0.32, 0.24, 0.08), deadBlend)
      * (backKey * 0.65 + backFill * 0.30) * translucencyMask;

    // Directional floodlight specular & grazing-angle Fresnel micro-sheen on wet/night grass
    vec3 HKey = normalize(uKeyLightDir + V);
    vec3 HFill = normalize(uFillLightDir + V);
    float specExp = mix(24.0, 62.0, uWetness);
    float specStrength = mix(0.055, 0.32, uWetness) * smoothstep(0.22, 1.0, vBladeH);
    float mowSpecBias = mix(0.84, 1.14, vMowStripe);
    float spec = (pow(max(dot(N, HKey), 0.0), specExp) + pow(max(dot(N, HFill), 0.0), specExp) * 0.52)
      * specStrength * mowSpecBias;

    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.2);
    float grazeSheen = fresnel * smoothstep(0.32, 1.0, vBladeH) * mix(0.045, 0.18, uWetness) * mowSpecBias;
    vec3 specular = vec3(0.84, 0.90, 0.96) * spec + vec3(0.76, 0.85, 0.94) * grazeSheen;

    vec3 color = (ambient + diffuse + sssColor) * ao + specular;

    // Exponential scene fog matching StadiumEnvironment FogExp2
    float camDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function sampleGrassWearAt(x: number, z: number): number {
  const absX = Math.abs(x);
  const absZ = Math.abs(z);
  let wear = 0;
  const goalMouthDist = Math.hypot((absX - 50.85) * 0.7, absZ * 0.42);
  if (goalMouthDist < 3.9) {
    wear = Math.max(wear, (1 - goalMouthDist / 3.9) * 0.86);
  }
  const penSpotDist = Math.hypot(absX - PITCH.RIGHT_PENALTY_SPOT_X, absZ);
  if (penSpotDist < 1.72) {
    wear = Math.max(wear, (1 - penSpotDist / 1.72) * 0.58);
  }
  const centerDist = Math.hypot(x, z);
  if (centerDist < 1.95) {
    wear = Math.max(wear, (1 - centerDist / 1.95) * 0.30);
  }
  const cornerDist = Math.hypot(absX - 51.85, absZ - 33.35);
  if (cornerDist < 2.2) {
    wear = Math.max(wear, (1 - cornerDist / 2.2) * 0.46);
  }
  return wear;
}

function isNearPitchWhiteLine(x: number, z: number): boolean {
  const absX = Math.abs(x);
  const absZ = Math.abs(z);
  // Touchlines, goal lines & halfway line
  if (absX > PITCH.HALF_LENGTH - 0.24 || absZ > PITCH.HALF_WIDTH - 0.24) return true;
  if (absX < 0.24) return true;
  // Center circle & spot
  const distCenter = Math.hypot(x, z);
  if (Math.abs(distCenter - 9.15) < 0.24 || distCenter < 0.45) return true;
  // Penalty areas & 6-yard boxes
  if (Math.abs(absX - PITCH.RIGHT_BOX_LINE_X) < 0.24 && absZ < PITCH.RIGHT_BOX_HALF_Z + 0.24) {
    return true;
  }
  if (absX > PITCH.RIGHT_BOX_LINE_X - 0.2 && Math.abs(absZ - PITCH.RIGHT_BOX_HALF_Z) < 0.24) {
    return true;
  }
  if (Math.abs(absX - PITCH.RIGHT_SIX_YARD_X) < 0.24 && absZ < PITCH.RIGHT_SIX_YARD_HALF_Z + 0.24) {
    return true;
  }
  if (absX > PITCH.RIGHT_SIX_YARD_X - 0.2 && Math.abs(absZ - PITCH.RIGHT_SIX_YARD_HALF_Z) < 0.24) {
    return true;
  }
  // Penalty spots
  if (Math.hypot(absX - PITCH.RIGHT_PENALTY_SPOT_X, absZ) < 0.45) return true;
  // Worn goalmouth mud patch
  if (Math.hypot((absX - 51.3) * 0.8, absZ * 0.42) < 1.9) return true;
  return false;
}

/**
 * Builds a segmented triangular cloth corner flag pinned along x = 0 (hoist)
 * and tapering smoothly to a waving pennant tip at x = 0.44m.
 */
function createCornerFlagBuffer(): CornerFlagBufferData {
  const segX = 10;
  const segY = 4;
  const length = 0.44;
  const hoistHalfH = 0.145;

  const vertCount = (segX + 1) * (segY + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const baseX = new Float32Array(vertCount);
  const baseY = new Float32Array(vertCount);
  const uFactor = new Float32Array(vertCount);
  const indices: number[] = [];

  let ptr = 0;
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 bottom .. 1 top
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0 pole .. 1 tip
      const halfH = hoistHalfH * (1 - u * 0.94); // keep tiny tip width to avoid degenerate normals
      const x = u * length;
      const y = (v - 0.5) * 2 * halfH;
      positions[ptr * 3 + 0] = x;
      positions[ptr * 3 + 1] = y;
      positions[ptr * 3 + 2] = 0;
      uvs[ptr * 2 + 0] = u;
      uvs[ptr * 2 + 1] = v;
      baseX[ptr] = x;
      baseY[ptr] = y;
      uFactor[ptr] = u;
      ptr++;
    }
  }

  const rowStride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, baseX, baseY, uFactor };
}

// ============================================================================
// Deformable 3D Goal Structure (24x12 Back Net, 12x12 Side/Top Nets)
// ============================================================================

function buildNetMeshBuffer(w: number, h: number, segW: number, segH: number): NetMeshBufferData {
  const geometry = new THREE.PlaneGeometry(w, h, segW, segH);
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const basePos = new Float32Array(posAttr.array as Float32Array);
  const pinMask = new Float32Array(posAttr.count);

  for (let i = 0; i < posAttr.count; i++) {
    const x = basePos[i * 3];
    const y = basePos[i * 3 + 1];
    const u = Math.max(0, Math.min(1, (x + w * 0.5) / w));
    const v = Math.max(0, Math.min(1, (y + h * 0.5) / h));
    const mask = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
    pinMask[i] = Math.pow(Math.max(0, mask), 0.65);
  }

  return { geometry, basePos, pinMask };
}

const GoalStructure: React.FC<{
  side: 1 | -1;
  netTexture: THREE.CanvasTexture;
  ballKeyframes: BallKeyframe[];
  playbackRef?: MutableRefObject<PlaybackRefState>;
  weather?: WeatherCondition;
}> = React.memo(({ side, netTexture, ballKeyframes, playbackRef, weather = 'clear' }) => {
  const xLine = side * PITCH.HALF_LENGTH; // ±52.5
  const xBack = side * (PITCH.HALF_LENGTH + 2.2); // ±54.7
  const xMid = (xLine + xBack) * 0.5; // ±53.6
  const hw = PITCH.GOAL_HALF_WIDTH; // 3.66
  const h = PITCH.GOAL_HEIGHT; // 2.44
  const postRadius = 0.06;
  const depth = 2.2;
  const dirToBack = side;

  const backBuf = useMemo(() => buildNetMeshBuffer(hw * 2, h, 32, 16), [hw, h]);
  const topBuf = useMemo(() => buildNetMeshBuffer(depth, hw * 2, 16, 16), [depth, hw]);
  const sideNegBuf = useMemo(() => buildNetMeshBuffer(depth, h, 16, 14), [depth, h]);
  const sidePosBuf = useMemo(() => buildNetMeshBuffer(depth, h, 16, 14), [depth, h]);

  // Subtle rear diagonal net-tensioning cables connecting upper stanchion corners to ground pegs
  const tensionCableGeo = useMemo(() => {
    const start = new THREE.Vector3(xBack, h - 0.08, 0);
    const end = new THREE.Vector3(xBack + side * 0.85, 0.04, 0);
    const mid = start.clone().lerp(end, 0.5);
    const len = start.distanceTo(end);
    const dir = end.clone().sub(start).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir);
    return { mid, len, quat };
  }, [xBack, h, side]);

  useEffect(() => {
    return () => {
      backBuf.geometry.dispose();
      topBuf.geometry.dispose();
      sideNegBuf.geometry.dispose();
      sidePosBuf.geometry.dispose();
    };
  }, [backBuf, topBuf, sideNegBuf, sidePosBuf]);

  const windScale = weather === 'drizzle' ? 0.022 : weather === 'mist' ? 0.015 : 0.009;

  const netStateRef = useRef({
    amp: 0,
    backProx: 0,
    topProx: 0,
    sideNegProx: 0,
    sidePosProx: 0,
    impactX: xBack,
    impactY: 1.1,
    impactZ: 0,
    wavePhase: 0,
    windPhase: side === 1 ? 0 : 1.7,
    windTick: 0,
  });

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const pbTime = playbackRef?.current.timeSec ?? -1;
    const ns = netStateRef.current;
    ns.windPhase += dt * (weather === 'drizzle' ? 2.4 : 1.65);

    let inThisGoalNet = false;
    let bx = 0;
    let by = 0;
    let bz = 0;

    if (pbTime >= 0 && ballKeyframes.length > 0) {
      const ball = evaluateBallState(ballKeyframes, pbTime);
      bx = ball.pos[0];
      by = ball.pos[1];
      bz = ball.pos[2];
      const sideMatch = side === 1 ? bx > PITCH.HALF_LENGTH : bx < -PITCH.HALF_LENGTH;
      if (sideMatch && Math.abs(bz) <= 3.7 && by <= 2.46) {
        inThisGoalNet = true;
      }
    }

    if (inThisGoalNet) {
      const penDepth = Math.abs(bx) - PITCH.HALF_LENGTH;
      const curBackProx = THREE.MathUtils.clamp((penDepth - 0.25) / 1.45, 0.32, 1.0);
      const curTopProx = by > 1.55 ? THREE.MathUtils.clamp((by - 1.55) / 0.89, 0, 1) : 0;
      const curSideNegProx = bz < -2.35 ? THREE.MathUtils.clamp((Math.abs(bz) - 2.35) / 1.35, 0, 1) : 0;
      const curSidePosProx = bz > 2.35 ? THREE.MathUtils.clamp((Math.abs(bz) - 2.35) / 1.35, 0, 1) : 0;

      ns.impactX = bx;
      ns.impactY = by;
      ns.impactZ = bz;
      ns.backProx += (curBackProx - ns.backProx) * 0.35;
      ns.topProx += (curTopProx - ns.topProx) * 0.35;
      ns.sideNegProx += (curSideNegProx - ns.sideNegProx) * 0.35;
      ns.sidePosProx += (curSidePosProx - ns.sidePosProx) * 0.35;
      const targetAmp = 0.42 + curBackProx * 0.58;
      ns.amp += (targetAmp - ns.amp) * 0.42;
      ns.wavePhase = pbTime * 19.0;
    } else {
      const decay = Math.exp(-dt * 3.4);
      ns.amp *= decay;
      ns.backProx *= decay;
      ns.topProx *= decay;
      ns.sideNegProx *= decay;
      ns.sidePosProx *= decay;
      ns.wavePhase += dt * 15.0;
    }

    const hasImpact = ns.amp >= 0.002;
    ns.windTick++;
    // Throttle ambient-only wind wave updates to every 2nd frame for ultra-low overhead
    if (!hasImpact && (ns.windTick & 1) === 1) {
      return;
    }

    const amp = hasImpact ? ns.amp : 0;
    const phase = ns.wavePhase;
    const wp = ns.windPhase;
    const ix = ns.impactX;
    const iy = ns.impactY;
    const iz = ns.impactZ;

    // 1. Deform Back Net (local +X -> -Z, local +Y -> +Y, local +Z -> +X)
    {
      const posAttr = backBuf.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = backBuf.basePos;
      const pin = backBuf.pinMask;
      const count = posAttr.count;
      const backStrength = ns.backProx;

      for (let i = 0; i < count; i++) {
        const lx = base[i * 3];
        const ly = base[i * 3 + 1];
        const worldZ = -lx;
        const worldY = h * 0.5 + ly;
        const wind =
          (Math.sin(lx * 1.15 + wp) * 0.65 + Math.cos(ly * 1.85 - wp * 1.35) * 0.35) * windScale;
        let disp = wind;
        if (hasImpact) {
          const dist = Math.hypot(worldZ - iz, worldY - iy);
          const pocket = Math.exp(-dist * dist * 1.45) * 0.39 * backStrength;
          const ripple = Math.sin(dist * 5.8 - phase) * Math.exp(-dist * 0.72) * 0.125 * amp;
          disp += pocket + ripple;
        }
        arr[i * 3 + 2] = side * pin[i] * disp;
      }
      posAttr.needsUpdate = true;
      if (hasImpact) backBuf.geometry.computeVertexNormals();
    }

    // 2. Deform Top Roof Net (local +X -> +X, local +Y -> +Z, local +Z -> -Y)
    {
      const posAttr = topBuf.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = topBuf.basePos;
      const pin = topBuf.pinMask;
      const count = posAttr.count;
      const topStrength = ns.topProx;

      for (let i = 0; i < count; i++) {
        const lx = base[i * 3];
        const ly = base[i * 3 + 1];
        const worldX = xMid + lx;
        const worldZ = ly;
        const wind =
          (Math.sin(ly * 1.2 + wp * 1.1) * 0.6 + Math.cos(lx * 2.1 - wp) * 0.4) * windScale * 0.7;
        let disp = wind;
        if (hasImpact) {
          const dist = Math.hypot(worldX - ix, worldZ - iz);
          const pocket = Math.exp(-dist * dist * 1.6) * 0.26 * topStrength;
          const ripple =
            Math.sin(dist * 6.0 - phase) *
            Math.exp(-dist * 0.8) *
            0.085 *
            amp *
            (0.35 + 0.65 * topStrength);
          disp += pocket + ripple;
        }
        arr[i * 3 + 2] = -pin[i] * disp;
      }
      posAttr.needsUpdate = true;
      if (hasImpact) topBuf.geometry.computeVertexNormals();
    }

    // 3. Deform Negative-Z Side Net (local +X -> +X, local +Y -> +Y, local +Z -> +Z)
    {
      const posAttr = sideNegBuf.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = sideNegBuf.basePos;
      const pin = sideNegBuf.pinMask;
      const count = posAttr.count;
      const sStrength = ns.sideNegProx;

      for (let i = 0; i < count; i++) {
        const lx = base[i * 3];
        const ly = base[i * 3 + 1];
        const worldX = xMid + lx;
        const worldY = h * 0.5 + ly;
        const wind =
          (Math.sin(lx * 1.8 + wp * 0.9) * 0.55 + Math.sin(ly * 1.6 + wp * 1.3) * 0.45) *
          windScale *
          0.75;
        let disp = wind;
        if (hasImpact) {
          const dist = Math.hypot(worldX - ix, worldY - iy);
          const pocket = Math.exp(-dist * dist * 1.6) * 0.26 * sStrength;
          const ripple =
            Math.sin(dist * 6.0 - phase) *
            Math.exp(-dist * 0.8) *
            0.09 *
            amp *
            (0.3 + 0.7 * sStrength);
          disp += pocket + ripple;
        }
        arr[i * 3 + 2] = -pin[i] * disp;
      }
      posAttr.needsUpdate = true;
      if (hasImpact) sideNegBuf.geometry.computeVertexNormals();
    }

    // 4. Deform Positive-Z Side Net (local +X -> +X, local +Y -> +Y, local +Z -> +Z)
    {
      const posAttr = sidePosBuf.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = sidePosBuf.basePos;
      const pin = sidePosBuf.pinMask;
      const count = posAttr.count;
      const sStrength = ns.sidePosProx;

      for (let i = 0; i < count; i++) {
        const lx = base[i * 3];
        const ly = base[i * 3 + 1];
        const worldX = xMid + lx;
        const worldY = h * 0.5 + ly;
        const wind =
          (Math.sin(lx * 1.8 + wp * 0.9 + 0.7) * 0.55 +
            Math.sin(ly * 1.6 + wp * 1.3 + 0.4) * 0.45) *
          windScale *
          0.75;
        let disp = wind;
        if (hasImpact) {
          const dist = Math.hypot(worldX - ix, worldY - iy);
          const pocket = Math.exp(-dist * dist * 1.6) * 0.26 * sStrength;
          const ripple =
            Math.sin(dist * 6.0 - phase) *
            Math.exp(-dist * 0.8) *
            0.09 *
            amp *
            (0.3 + 0.7 * sStrength);
          disp += pocket + ripple;
        }
        arr[i * 3 + 2] = pin[i] * disp;
      }
      posAttr.needsUpdate = true;
      if (hasImpact) sidePosBuf.geometry.computeVertexNormals();
    }
  });

  return (
    <group name={side === 1 ? 'goal_right' : 'goal_left'}>
      {/* Left & Right Goalposts (Glossy White Enamel with Clearcoat) */}
      <mesh position={[xLine, h * 0.5, -hw]} castShadow receiveShadow>
        <cylinderGeometry args={[postRadius, postRadius, h, 20]} />
        <meshPhysicalMaterial
          color="#f8fafc"
          metalness={0.34}
          roughness={0.2}
          clearcoat={0.72}
          clearcoatRoughness={0.14}
        />
      </mesh>
      <mesh position={[xLine, h * 0.5, hw]} castShadow receiveShadow>
        <cylinderGeometry args={[postRadius, postRadius, h, 20]} />
        <meshPhysicalMaterial
          color="#f8fafc"
          metalness={0.34}
          roughness={0.2}
          clearcoat={0.72}
          clearcoatRoughness={0.14}
        />
      </mesh>

      {/* Crisp Goalpost Ground-Socket Base Sleeves & Turf Collar Plates */}
      {([-hw, hw] as const).map((zPos) => (
        <group key={`sleeve_${zPos}`} position={[xLine, 0, zPos]}>
          {/* Ground Anchor Collar Plate */}
          <mesh position={[0, 0.008, 0]} receiveShadow>
            <cylinderGeometry args={[postRadius + 0.055, postRadius + 0.072, 0.016, 20]} />
            <meshStandardMaterial color="#1e293b" metalness={0.62} roughness={0.38} />
          </mesh>
          {/* Protective Rubber/Anodized Base Sleeve */}
          <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[postRadius + 0.012, postRadius + 0.018, 0.11, 20]} />
            <meshStandardMaterial color="#0f172a" metalness={0.28} roughness={0.52} />
          </mesh>
          {/* Machined Brushed Trim Ring */}
          <mesh position={[0, 0.118, 0]}>
            <cylinderGeometry args={[postRadius + 0.013, postRadius + 0.013, 0.01, 20]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Crossbar */}
      <mesh position={[xLine, h, 0]} rotation={[Math.PI * 0.5, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[postRadius, postRadius, hw * 2, 20]} />
        <meshPhysicalMaterial
          color="#f8fafc"
          metalness={0.34}
          roughness={0.2}
          clearcoat={0.72}
          clearcoatRoughness={0.14}
        />
      </mesh>

      {/* Seamless Corner Caps */}
      <mesh position={[xLine, h, -hw]} castShadow>
        <sphereGeometry args={[postRadius, 16, 16]} />
        <meshPhysicalMaterial
          color="#f8fafc"
          metalness={0.34}
          roughness={0.2}
          clearcoat={0.72}
          clearcoatRoughness={0.14}
        />
      </mesh>
      <mesh position={[xLine, h, hw]} castShadow>
        <sphereGeometry args={[postRadius, 16, 16]} />
        <meshPhysicalMaterial
          color="#f8fafc"
          metalness={0.34}
          roughness={0.2}
          clearcoat={0.72}
          clearcoatRoughness={0.14}
        />
      </mesh>

      {/* Rear Net Ground Frame & Metallic Brushed Stanchions */}
      <mesh position={[xBack, 0.03, 0]} rotation={[Math.PI * 0.5, 0, 0]} receiveShadow>
        <cylinderGeometry args={[0.03, 0.03, hw * 2, 14]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.2} />
      </mesh>
      {([-hw, hw] as const).map((zPos) => (
        <group key={zPos}>
          <mesh position={[xMid, 0.03, zPos]} rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.028, 0.028, depth, 12]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.2} />
          </mesh>
          <mesh
            position={[xMid, h - 0.06, zPos]}
            rotation={[0, 0, Math.PI * 0.5 + dirToBack * 0.05]}
          >
            <cylinderGeometry args={[0.028, 0.028, depth, 12]} />
            <meshStandardMaterial color="#d8e1ec" metalness={0.82} roughness={0.18} />
          </mesh>
          <mesh position={[xBack, (h - 0.12) * 0.5, zPos]}>
            <cylinderGeometry args={[0.028, 0.028, h - 0.12, 12]} />
            <meshStandardMaterial color="#d8e1ec" metalness={0.82} roughness={0.18} />
          </mesh>
          {/* Rear Stanchion Corner Joint Collar */}
          <mesh position={[xBack, h - 0.11, zPos]}>
            <sphereGeometry args={[0.04, 10, 10]} />
            <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.22} />
          </mesh>
          {/* Diagonal Net-Tensioning Guy Cable & Turf Anchor Peg */}
          <mesh
            position={[tensionCableGeo.mid.x, tensionCableGeo.mid.y, zPos]}
            quaternion={tensionCableGeo.quat}
          >
            <cylinderGeometry args={[0.0045, 0.0045, tensionCableGeo.len, 6]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.86} roughness={0.24} />
          </mesh>
          <mesh position={[xBack + side * 0.85, 0.03, zPos]}>
            <cylinderGeometry args={[0.022, 0.028, 0.06, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.42} />
          </mesh>
        </group>
      ))}

      {/* Deformable Subdivided Back Net (32x16) */}
      <mesh
        geometry={backBuf.geometry}
        position={[xBack, h * 0.5, 0]}
        rotation={[0, Math.PI * 0.5, 0]}
      >
        <meshStandardMaterial
          map={netTexture}
          transparent
          opacity={0.86}
          alphaTest={0.06}
          side={THREE.DoubleSide}
          depthWrite={false}
          roughness={0.56}
          metalness={0.08}
        />
      </mesh>

      {/* Deformable Subdivided Top Roof Net (16x16) */}
      <mesh
        geometry={topBuf.geometry}
        position={[xMid, h - 0.04, 0]}
        rotation={[Math.PI * 0.5, 0, 0]}
      >
        <meshStandardMaterial
          map={netTexture}
          transparent
          opacity={0.8}
          alphaTest={0.06}
          side={THREE.DoubleSide}
          depthWrite={false}
          roughness={0.56}
          metalness={0.08}
        />
      </mesh>

      {/* Deformable Subdivided Side Nets (16x14) */}
      <mesh geometry={sideNegBuf.geometry} position={[xMid, h * 0.5, -hw]}>
        <meshStandardMaterial
          map={netTexture}
          transparent
          opacity={0.8}
          alphaTest={0.06}
          side={THREE.DoubleSide}
          depthWrite={false}
          roughness={0.56}
          metalness={0.08}
        />
      </mesh>
      <mesh geometry={sidePosBuf.geometry} position={[xMid, h * 0.5, hw]}>
        <meshStandardMaterial
          map={netTexture}
          transparent
          opacity={0.8}
          alphaTest={0.06}
          side={THREE.DoubleSide}
          depthWrite={false}
          roughness={0.56}
          metalness={0.08}
        />
      </mesh>
    </group>
  );
});
GoalStructure.displayName = 'GoalStructure';

// ============================================================================
// Camera-Angle-Responsive Floodlight Pylon
// ============================================================================

const FloodlightPylon: React.FC<{
  position: [number, number, number];
  aimAt: [number, number, number];
  flareTexture: THREE.CanvasTexture;
  weather: WeatherCondition;
}> = React.memo(({ position, aimAt, flareTexture, weather }) => {
  const [px, , pz] = position;
  const towerHeight = 38;
  const isMist = weather === 'mist';
  const isDrizzle = weather === 'drizzle';

  const headPos = useMemo(() => new THREE.Vector3(px, towerHeight, pz), [px, pz]);
  const targetVec = useMemo(() => new THREE.Vector3(...aimAt), [aimAt]);
  const scratchToCam = useMemo(() => new THREE.Vector3(), []);
  const outerFlareColor = useMemo(() => new THREE.Color().setRGB(0.85, 1.85, 2.95), []);
  const coreFlareColor = useMemo(() => new THREE.Color().setRGB(1.85, 2.6, 3.6), []);

  const outerConeUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#c8e1ff') },
      uOpacity: { value: 0.065 },
      uPower: { value: 2.1 },
      uDustStrength: { value: 0.55 },
    }),
    []
  );

  const innerConeUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#e6f2ff') },
      uOpacity: { value: 0.05 },
      uPower: { value: 2.6 },
      uDustStrength: { value: 0.35 },
    }),
    []
  );

  useEffect(() => {
    if (isMist) {
      outerConeUniforms.uColor.value.set('#d4e7ff');
      innerConeUniforms.uColor.value.set('#eff6ff');
      outerConeUniforms.uDustStrength.value = 0.72;
    } else if (isDrizzle) {
      outerConeUniforms.uColor.value.set('#bcd9ff');
      innerConeUniforms.uColor.value.set('#e2eeff');
      outerConeUniforms.uDustStrength.value = 0.85;
    } else {
      outerConeUniforms.uColor.value.set('#c4dfff');
      innerConeUniforms.uColor.value.set('#eaf3ff');
      outerConeUniforms.uDustStrength.value = 0.42;
    }
  }, [isMist, isDrizzle, outerConeUniforms, innerConeUniforms]);

  const { yawAngle, pitchAngle, coneLength, conePos, coneQuat, coneAxis } = useMemo(() => {
    const dir = targetVec.clone().sub(headPos);
    const len = dir.length();
    const yaw = Math.atan2(-pz, -px);
    const horizontalDist = Math.hypot(dir.x, dir.z);
    const pitch = Math.atan2(-dir.y, horizontalDist);

    const coneLen = Math.min(len * 0.86, 66);
    const dirNorm = dir.clone().normalize();
    const mid = headPos.clone().addScaledVector(dirNorm, coneLen * 0.5);

    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, -1, 0),
      dirNorm
    );

    return {
      yawAngle: yaw,
      pitchAngle: pitch,
      coneLength: coneLen,
      conePos: [mid.x, mid.y, mid.z] as [number, number, number],
      coneQuat: quat,
      coneAxis: dirNorm,
    };
  }, [headPos, targetVec, px, pz]);

  const outerConeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VOLUMETRIC_CONE_VERTEX_SHADER,
        fragmentShader: VOLUMETRIC_CONE_FRAGMENT_SHADER,
        uniforms: outerConeUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [outerConeUniforms]
  );

  const innerConeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VOLUMETRIC_CONE_VERTEX_SHADER,
        fragmentShader: VOLUMETRIC_CONE_FRAGMENT_SHADER,
        uniforms: innerConeUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [innerConeUniforms]
  );

  useEffect(() => {
    return () => {
      outerConeMat.dispose();
      innerConeMat.dispose();
    };
  }, [outerConeMat, innerConeMat]);

  useFrame(({ camera, clock }) => {
    const t = clock.getElapsedTime();
    outerConeUniforms.uTime.value = isDrizzle ? t * 1.4 : t;
    innerConeUniforms.uTime.value = isDrizzle ? t * 1.4 : t;

    scratchToCam.subVectors(camera.position, headPos).normalize();
    const dot = scratchToCam.dot(coneAxis);
    const absDot = Math.abs(dot);
    // Natural forward Mie scatter modulated by weather haze density
    const forwardScatter = THREE.MathUtils.smoothstep(dot, -0.35, 0.85);
    const axialFade = 1 - Math.pow(absDot, 2.2) * 0.4;
    const baseOuter = isMist ? 0.105 : isDrizzle ? 0.088 : 0.052;
    const baseInner = isMist ? 0.072 : isDrizzle ? 0.062 : 0.036;
    const scatterBoost = 1 + 0.55 * forwardScatter + 0.25 * (1 - absDot);

    outerConeUniforms.uOpacity.value = baseOuter * scatterBoost * axialFade;
    innerConeUniforms.uOpacity.value = baseInner * scatterBoost * axialFade;
  });

  return (
    <group>
      {/* Tower Mast */}
      <mesh position={[px, towerHeight * 0.5, pz]}>
        <cylinderGeometry args={[0.45, 0.98, towerHeight, 10]} />
        <meshStandardMaterial color="#1f2937" metalness={0.65} roughness={0.42} />
      </mesh>

      {/* Floodlight Head Rack */}
      <group position={[px, towerHeight, pz]} rotation={[0, -yawAngle, 0]}>
        <group rotation={[0, 0, -pitchAngle]}>
          <mesh position={[0.4, 0, 0]}>
            <boxGeometry args={[0.9, 3.6, 6.8]} />
            <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0.9, 0, 0]} rotation={[0, Math.PI * 0.5, 0]}>
            <planeGeometry args={[6.2, 3.1]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#e8f3ff"
              emissiveIntensity={3.2}
              roughness={0.1}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0.94, 0, 0]} rotation={[0, Math.PI * 0.5, 0]}>
            <planeGeometry args={[36, 1.3]} />
            <meshBasicMaterial
              map={flareTexture}
              color={outerFlareColor}
              transparent
              opacity={0.42}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0.96, 0, 0]} rotation={[0, Math.PI * 0.5, 0]}>
            <planeGeometry args={[20, 0.42]} />
            <meshBasicMaterial
              map={flareTexture}
              color={coreFlareColor}
              transparent
              opacity={0.62}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>

      {/* Outer Soft Volumetric Haze Shaft (Fresnel edge falloff) */}
      <mesh position={conePos} quaternion={coneQuat} material={outerConeMat}>
        <cylinderGeometry args={[2.1, 17.5, coneLength, 28, 1, true]} />
      </mesh>

      {/* Inner Core Floodlight Beam */}
      <mesh position={conePos} quaternion={coneQuat} material={innerConeMat}>
        <cylinderGeometry args={[1.15, 9.2, coneLength, 22, 1, true]} />
      </mesh>
    </group>
  );
});
FloodlightPylon.displayName = 'FloodlightPylon';

// ============================================================================
// Dugouts, Technical Areas & Central Players' Tunnel (z = -35.8..-39.5)
// ============================================================================

const BENCH_SEAT_OFFSETS = [-3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3] as const;

const TeamDugoutAssembly: React.FC<{
  centerX: number;
  kit: KitStyle;
  label: string;
  technicalApronTex: THREE.CanvasTexture;
}> = React.memo(({ centerX, kit, label, technicalApronTex }) => {
  const bottleSide = label === 'home' ? 1 : -1;
  return (
    <group name={`dugout_${label}`} position={[centerX, 0, 0]}>
      {/* Woven-Track Blue/Charcoal Synthetic Technical Area Apron (z = -35.42 .. -37.24) */}
      <mesh position={[0, 0.001, -36.33]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[9.4, 1.82]} />
        <meshStandardMaterial
          map={technicalApronTex}
          roughness={0.82}
          metalness={0.05}
        />
      </mesh>

      {/* Subtle Anti-Slip Charcoal Transition Mat Linking Apron to Dugout Plinth */}
      <mesh position={[0, 0.003, -37.18]} receiveShadow>
        <boxGeometry args={[9.1, 0.008, 0.16]} />
        <meshStandardMaterial color="#1e293b" roughness={0.88} metalness={0.1} />
      </mesh>

      {/* Matte Off-White/Grey Technical Area Boundary Markings */}
      <mesh position={[0, 0.004, -35.56]} receiveShadow>
        <boxGeometry args={[8.6, 0.004, 0.06]} />
        <meshStandardMaterial color="#cfd7df" roughness={0.92} metalness={0.0} />
      </mesh>
      <mesh position={[0, 0.004, -36.88]} receiveShadow>
        <boxGeometry args={[8.6, 0.004, 0.06]} />
        <meshStandardMaterial color="#cfd7df" roughness={0.92} metalness={0.0} />
      </mesh>
      <mesh position={[-4.27, 0.004, -36.22]} receiveShadow>
        <boxGeometry args={[0.06, 0.004, 1.34]} />
        <meshStandardMaterial color="#cfd7df" roughness={0.92} metalness={0.0} />
      </mesh>
      <mesh position={[4.27, 0.004, -36.22]} receiveShadow>
        <boxGeometry args={[0.06, 0.004, 1.34]} />
        <meshStandardMaterial color="#cfd7df" roughness={0.92} metalness={0.0} />
      </mesh>
      {/* Subtle Grey Coaches' Outer Stand-Off Ticks */}
      {([-2.8, 0, 2.8] as const).map((tx) => (
        <mesh key={`tick_${tx}`} position={[tx, 0.004, -35.42]} receiveShadow>
          <boxGeometry args={[0.05, 0.004, 0.18]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.9} />
        </mesh>
      ))}

      {/* Dugout Rubberized Deck Plinth (z = -37.2 .. -39.45) */}
      <mesh position={[0, 0.035, -38.35]} receiveShadow>
        <boxGeometry args={[8.9, 0.07, 2.28]} />
        <meshStandardMaterial color="#101622" roughness={0.76} metalness={0.2} />
      </mesh>
      {/* Recessed Aluminum Step Nosing & Subtle Warm-Up Bench Edge LED Lighting Strip */}
      <mesh position={[0, 0.072, -37.24]}>
        <boxGeometry args={[8.86, 0.016, 0.06]} />
        <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.068, -37.21]}>
        <boxGeometry args={[8.72, 0.014, 0.025]} />
        <meshStandardMaterial
          color={kit.primary}
          emissive={kit.primary}
          emissiveIntensity={0.85}
          toneMapped={false}
        />
      </mesh>
      {/* Warm under-lip downward courtesy illumination strip along front bench riser */}
      <mesh position={[0, 0.024, -37.205]}>
        <boxGeometry args={[8.2, 0.01, 0.018]} />
        <meshStandardMaterial
          color="#ffe4b5"
          emissive="#fbbf24"
          emissiveIntensity={0.62}
        />
      </mesh>

      {/* Rear Bench Steel Frame Beam & Side Glazed Arch Ribs */}
      <mesh position={[0, 0.42, -38.92]}>
        <boxGeometry args={[8.25, 0.12, 0.14]} />
        <meshStandardMaterial color="#243144" metalness={0.78} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.14, -39.26]}>
        <boxGeometry args={[8.75, 0.16, 0.14]} />
        <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.38} />
      </mesh>
      {([-4.36, -2.18, 0, 2.18, 4.36] as const).map((rx) => (
        <mesh
          key={`rib_${rx}`}
          position={[rx, 1.12, -38.35]}
          rotation={[0, 0, Math.PI * 0.5]}
          castShadow
        >
          <torusGeometry args={[1.08, Math.abs(rx) > 4 ? 0.044 : 0.026, 8, 22, Math.PI]} />
          <meshStandardMaterial color="#3b495e" metalness={0.84} roughness={0.26} />
        </mesh>
      ))}
      {/* Tinted Smoked Polycarbonate Side Windscreen Glazing */}
      {([-4.36, 4.36] as const).map((sx) => (
        <mesh key={`wind_${sx}`} position={[sx, 1.1, -38.38]} rotation={[0, Math.PI * 0.5, 0]}>
          <circleGeometry args={[1.04, 18, 0, Math.PI]} />
          <meshPhysicalMaterial
            color="#6f90b5"
            transparent
            opacity={0.26}
            roughness={0.08}
            metalness={0.14}
            clearcoat={1.0}
            clearcoatRoughness={0.06}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* 7 Sculpted Padded Racing-Style Bucket Seats with Headrest Bolsters & Metal Armrests */}
      {BENCH_SEAT_OFFSETS.map((sx) => (
        <group key={`seat_${sx}`} position={[sx, 0, -38.42]}>
          {/* Pedestal post & bolted floor flange */}
          <mesh position={[0, 0.075, 0]}>
            <cylinderGeometry args={[0.11, 0.125, 0.03, 10]} />
            <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.34} />
          </mesh>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.032, 0.04, 0.4, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.32} />
          </mesh>
          {/* Base cushion + raised thigh side bolsters */}
          <mesh position={[0, 0.47, 0.1]} castShadow>
            <boxGeometry args={[0.5, 0.085, 0.45]} />
            <meshStandardMaterial color="#121826" roughness={0.56} metalness={0.08} />
          </mesh>
          <mesh position={[-0.22, 0.5, 0.11]}>
            <boxGeometry args={[0.075, 0.095, 0.44]} />
            <meshStandardMaterial color="#1c2536" roughness={0.52} metalness={0.06} />
          </mesh>
          <mesh position={[0.22, 0.5, 0.11]}>
            <boxGeometry args={[0.075, 0.095, 0.44]} />
            <meshStandardMaterial color="#1c2536" roughness={0.52} metalness={0.06} />
          </mesh>
          {/* Brushed metal armrest frames & padded tops */}
          {([-0.285, 0.285] as const).map((ax) => (
            <group key={`arm_${ax}`} position={[ax, 0, 0.06]}>
              <mesh position={[0, 0.56, -0.06]}>
                <boxGeometry args={[0.025, 0.22, 0.04]} />
                <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.28} />
              </mesh>
              <mesh position={[0, 0.66, 0.04]}>
                <boxGeometry args={[0.048, 0.032, 0.28]} />
                <meshStandardMaterial color="#0f172a" roughness={0.62} />
              </mesh>
            </group>
          ))}
          {/* Sculpted reclining racing backrest shell */}
          <mesh position={[0, 0.82, -0.1]} rotation={[-0.14, 0, 0]} castShadow>
            <boxGeometry args={[0.48, 0.64, 0.085]} />
            <meshStandardMaterial color="#101622" roughness={0.52} metalness={0.12} />
          </mesh>
          {/* Lumbar ribbed cushion pad */}
          <mesh position={[0, 0.68, -0.048]} rotation={[-0.14, 0, 0]}>
            <boxGeometry args={[0.34, 0.22, 0.036]} />
            <meshStandardMaterial color="#1d2638" roughness={0.64} />
          </mesh>
          {/* Club color upper headrest pillow & sculpted racing wing bolsters */}
          <mesh position={[0, 1.15, -0.14]} rotation={[-0.14, 0, 0]}>
            <boxGeometry args={[0.34, 0.19, 0.095]} />
            <meshStandardMaterial color={kit.primary} roughness={0.46} />
          </mesh>
          <mesh position={[-0.23, 0.82, -0.035]} rotation={[-0.14, 0.22, 0]}>
            <boxGeometry args={[0.075, 0.56, 0.13]} />
            <meshStandardMaterial color={kit.secondary} roughness={0.48} />
          </mesh>
          <mesh position={[0.23, 0.82, -0.035]} rotation={[-0.14, -0.22, 0]}>
            <boxGeometry args={[0.075, 0.56, 0.13]} />
            <meshStandardMaterial color={kit.secondary} roughness={0.48} />
          </mesh>
          {/* Tiny twin harness pass-through eyelets */}
          {([-0.085, 0.085] as const).map((ex) => (
            <mesh key={`eye_${ex}`} position={[ex, 1.03, -0.082]} rotation={[-0.14, 0, 0]}>
              <boxGeometry args={[0.065, 0.045, 0.025]} />
              <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.32} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Hydration Water Bottle Crate Tucked Beside Each Bench */}
      <group position={[bottleSide * 3.92, 0.07, -37.82]}>
        <mesh position={[0, 0.085, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.17, 0.3]} />
          <meshStandardMaterial color="#1e293b" roughness={0.62} metalness={0.22} />
        </mesh>
        {([-0.11, 0, 0.11] as const).map((bx) =>
          ([-0.065, 0.065] as const).map((bz) => (
            <group key={`bot_${bx}_${bz}`} position={[bx, 0.19, bz]}>
              <mesh>
                <cylinderGeometry args={[0.032, 0.034, 0.19, 8]} />
                <meshPhysicalMaterial
                  color="#bae6fd"
                  transparent
                  opacity={0.62}
                  roughness={0.14}
                  clearcoat={0.8}
                />
              </mesh>
              <mesh position={[0, 0.11, 0]}>
                <cylinderGeometry args={[0.016, 0.024, 0.036, 8]} />
                <meshStandardMaterial color={kit.primary} roughness={0.45} />
              </mesh>
            </group>
          ))
        )}
      </group>

      {/* Curved Tinted Polycarbonate Rain Hood Catching Stadium IBL */}
      <mesh
        position={[0, 1.12, -38.35]}
        rotation={[0, 0, Math.PI * 0.5]}
      >
        <cylinderGeometry args={[1.08, 1.08, 8.76, 22, 1, true, -Math.PI * 0.45, Math.PI * 0.92]} />
        <meshPhysicalMaterial
          color="#9ec5ea"
          transparent
          opacity={0.3}
          roughness={0.08}
          metalness={0.16}
          clearcoat={1.0}
          clearcoatRoughness={0.06}
          reflectivity={0.92}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Dugout Front Header Fascia Trim */}
      <mesh position={[0, 2.04, -37.42]}>
        <boxGeometry args={[8.76, 0.075, 0.08]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.78}
          roughness={0.28}
        />
      </mesh>
      <mesh position={[0, 2.025, -37.375]}>
        <boxGeometry args={[8.68, 0.032, 0.02]} />
        <meshStandardMaterial
          color={kit.primary}
          emissive={kit.primary}
          emissiveIntensity={0.88}
        />
      </mesh>
    </group>
  );
});
TeamDugoutAssembly.displayName = 'TeamDugoutAssembly';

const PlayersTunnelPortal: React.FC<{
  homeAccent: string;
  statusAccent: string;
  concreteTex: THREE.CanvasTexture;
  concreteRoughTex: THREE.CanvasTexture;
  concreteNormalTex: THREE.CanvasTexture;
  sponsorWallTex: THREE.CanvasTexture;
  headerSignTex: THREE.CanvasTexture;
}> = React.memo(
  ({
    homeAccent,
    statusAccent,
    concreteTex,
    concreteRoughTex,
    concreteNormalTex,
    sponsorWallTex,
    headerSignTex,
  }) => {
    return (
      <group name="players_tunnel_portal">
        {/* Rubberized Matchday Tunnel Runway Carpet (z = -35.8 .. -43.2) */}
        <mesh position={[0, 0.004, -39.5]} receiveShadow>
          <boxGeometry args={[4.4, 0.008, 7.4]} />
          <meshStandardMaterial color="#101622" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.009, -39.5]}>
          <boxGeometry args={[2.35, 0.006, 7.2]} />
          <meshStandardMaterial color={homeAccent} roughness={0.74} />
        </mesh>
        {/* Warm Interior Tungsten Light Spill Pool on Pitchside Runway */}
        <mesh position={[0, 0.011, -38.85]} rotation={[-Math.PI * 0.5, 0, 0]}>
          <planeGeometry args={[3.9, 3.8]} />
          <meshBasicMaterial
            color="#ffcb80"
            transparent
            opacity={0.14}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Subtle Localized Warm Interior Point Light Spilling onto Concrete Framing & Carpet */}
        <pointLight
          position={[0, 2.25, -40.35]}
          color="#ffd08f"
          intensity={5.5}
          distance={9.5}
          decay={2}
        />

        {/* Sleek Brushed Steel Pitchside Safety Railings Flanking Tunnel Exit */}
        {([-2.22, 2.22] as const).map((rx) => (
          <group key={`trail_${rx}`} position={[rx, 0, -37.6]}>
            {/* Top horizontal handrail */}
            <mesh position={[0, 0.96, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
              <cylinderGeometry args={[0.028, 0.028, 3.55, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.24} />
            </mesh>
            {/* Mid safety bar */}
            <mesh position={[0, 0.52, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 3.55, 8]} />
              <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.3} />
            </mesh>
            {/* Vertical stanchion posts */}
            {([-1.65, -0.55, 0.55, 1.65] as const).map((pz) => (
              <mesh key={`post_${pz}`} position={[0, 0.48, pz]} castShadow>
                <cylinderGeometry args={[0.026, 0.032, 0.96, 8]} />
                <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.28} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Weathered Concrete Tunnel Vestibule Framing Extending Deeper Into Stand */}
        <mesh position={[-2.48, 1.54, -41.35]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 3.08, 3.95]} />
          <meshStandardMaterial
            map={concreteTex}
            roughnessMap={concreteRoughTex}
            normalMap={concreteNormalTex}
            normalScale={new THREE.Vector2(0.75, 0.75)}
            color="#8a96a8"
            roughness={0.92}
            metalness={0.05}
          />
        </mesh>
        <mesh position={[2.48, 1.54, -41.35]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 3.08, 3.95]} />
          <meshStandardMaterial
            map={concreteTex}
            roughnessMap={concreteRoughTex}
            normalMap={concreteNormalTex}
            normalScale={new THREE.Vector2(0.75, 0.75)}
            color="#8a96a8"
            roughness={0.92}
            metalness={0.05}
          />
        </mesh>
        <mesh position={[0, 3.0, -41.35]} castShadow receiveShadow>
          <boxGeometry args={[5.58, 0.62, 3.95]} />
          <meshStandardMaterial
            map={concreteTex}
            roughnessMap={concreteRoughTex}
            normalMap={concreteNormalTex}
            normalScale={new THREE.Vector2(0.75, 0.75)}
            color="#7d899a"
            roughness={0.92}
            metalness={0.05}
          />
        </mesh>

        {/* Overhead Illuminated Tunnel Archway Signage Mounted on Lintel */}
        <mesh position={[0, 3.02, -39.34]}>
          <boxGeometry args={[4.45, 0.72, 0.08]} />
          <meshStandardMaterial color="#0b111d" metalness={0.68} roughness={0.35} />
        </mesh>
        <mesh position={[0, 3.02, -39.295]}>
          <planeGeometry args={[4.28, 0.64]} />
          <meshStandardMaterial
            map={headerSignTex}
            emissive="#ffffff"
            emissiveMap={headerSignTex}
            emissiveIntensity={0.85}
            roughness={0.22}
          />
        </mesh>

        {/* Deeper Recessed Sponsor-Lit Interior Corridor Walls */}
        <mesh position={[0, 1.38, -43.2]}>
          <planeGeometry args={[4.38, 2.76]} />
          <meshBasicMaterial color="#06080d" />
        </mesh>
        <mesh position={[-2.14, 1.38, -41.3]} rotation={[0, Math.PI * 0.5, 0]}>
          <planeGeometry args={[3.75, 2.68]} />
          <meshStandardMaterial
            map={sponsorWallTex}
            emissive="#ffdfa8"
            emissiveMap={sponsorWallTex}
            emissiveIntensity={0.28}
            roughness={0.68}
          />
        </mesh>
        <mesh position={[2.14, 1.38, -41.3]} rotation={[0, -Math.PI * 0.5, 0]}>
          <planeGeometry args={[3.75, 2.68]} />
          <meshStandardMaterial
            map={sponsorWallTex}
            emissive="#ffdfa8"
            emissiveMap={sponsorWallTex}
            emissiveIntensity={0.28}
            roughness={0.68}
          />
        </mesh>

        {/* Warm Interior Tunnel Ceiling Downlight Slats */}
        {([-39.85, -40.75, -41.65, -42.55] as const).map((tz, i) => (
          <mesh key={`t_light_${i}`} position={[0, 2.66, tz]}>
            <boxGeometry args={[2.75, 0.045, 0.16]} />
            <meshStandardMaterial
              color="#fff4db"
              emissive="#ffd28a"
              emissiveIntensity={i < 2 ? 1.85 : 1.15}
              toneMapped={false}
            />
          </mesh>
        ))}

        {/* Glowing Tunnel LED Arch Frame Right at [0, 0, -39.4] */}
        <mesh position={[-2.16, 1.38, -39.38]}>
          <boxGeometry args={[0.09, 2.76, 0.11]} />
          <meshStandardMaterial
            color={statusAccent}
            emissive={statusAccent}
            emissiveIntensity={1.7}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[2.16, 1.38, -39.38]}>
          <boxGeometry args={[0.09, 2.76, 0.11]} />
          <meshStandardMaterial
            color={statusAccent}
            emissive={statusAccent}
            emissiveIntensity={1.7}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 2.7, -39.38]}>
          <boxGeometry args={[4.42, 0.095, 0.12]} />
          <meshStandardMaterial
            color={statusAccent}
            emissive={statusAccent}
            emissiveIntensity={1.8}
            toneMapped={false}
          />
        </mesh>

        {/* Retractable Tinted Accordion Canopy Over Tunnel Mouth */}
        <mesh position={[0, 1.48, -38.78]} rotation={[Math.PI * 0.5, 0, 0]}>
          <cylinderGeometry args={[2.14, 2.14, 1.24, 18, 1, true, -Math.PI * 0.5, Math.PI]} />
          <meshPhysicalMaterial
            color="#c3d4e8"
            transparent
            opacity={0.28}
            roughness={0.14}
            clearcoat={0.75}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>
    );
  }
);
PlayersTunnelPortal.displayName = 'PlayersTunnelPortal';

/**
 * Subtle overhead diagonal Spider-Cam tension cable rig with a small gliding gimbal pod.
 * Strictly anchored at y = 23.0m and gliding at y = 18.6..20.2m so zero broadcast camera sightline occlusion.
 */
const OverheadSpiderCamRig: React.FC = React.memo(() => {
  const podRef = useRef<THREE.Group>(null);
  const cableRefs = useRef<Array<THREE.Mesh | null>>([]);
  const anchors = useMemo<Array<THREE.Vector3>>(
    () => [
      new THREE.Vector3(-58, 22.9, -37),
      new THREE.Vector3(58, 22.9, -37),
      new THREE.Vector3(58, 22.9, 37),
      new THREE.Vector3(-58, 22.9, 37),
    ],
    []
  );
  const tmpPod = useMemo(() => new THREE.Vector3(), []);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const tmpMid = useMemo(() => new THREE.Vector3(), []);
  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() * 0.14;
    // Gentle diagonal figure-eight high above the midfield/far side (strictly y >= 18.6m)
    const px = Math.sin(t) * 20.0;
    const pz = Math.sin(t * 2.0) * 10.5 - 3.0;
    const py = 19.35 + Math.cos(t * 1.5) * 0.75;
    tmpPod.set(px, py, pz);

    if (podRef.current) {
      podRef.current.position.copy(tmpPod);
      podRef.current.rotation.y = Math.atan2(-px, -pz) * 0.15;
    }

    for (let i = 0; i < 4; i++) {
      const cable = cableRefs.current[i];
      if (!cable) continue;
      const anchor = anchors[i];
      tmpDir.subVectors(anchor, tmpPod);
      const len = tmpDir.length();
      if (len < 0.1) continue;
      tmpMid.addVectors(tmpPod, anchor).multiplyScalar(0.5);
      tmpDir.multiplyScalar(1 / len);
      tmpQuat.setFromUnitVectors(Y_AXIS, tmpDir);
      cable.position.copy(tmpMid);
      cable.quaternion.copy(tmpQuat);
      cable.scale.set(1, len, 1);
    }
  });

  return (
    <group name="spider_cam_overhead_rig">
      {anchors.map((_, idx) => (
        <mesh
          key={`scable_${idx}`}
          ref={(el) => {
            cableRefs.current[idx] = el;
          }}
          frustumCulled={false}
        >
          <cylinderGeometry args={[0.018, 0.018, 1, 5]} />
          <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.35} />
        </mesh>
      ))}
      <group ref={podRef} position={[0, 19.35, -3]}>
        {/* Outer carbon stabilizing hoop */}
        <mesh rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[0.52, 0.032, 6, 16]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.32} />
        </mesh>
        {/* Central camera dolly housing */}
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[0.42, 0.24, 0.42]} />
          <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.38} />
        </mesh>
        {/* Suspended gyro-stabilized camera head */}
        <mesh position={[0, -0.18, 0]}>
          <sphereGeometry args={[0.14, 8, 8]} />
          <meshStandardMaterial color="#111827" metalness={0.72} roughness={0.28} />
        </mesh>
        {/* Subtle live tally indicator */}
        <mesh position={[0, -0.18, 0.145]}>
          <sphereGeometry args={[0.025, 6, 6]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
      </group>
    </group>
  );
});
OverheadSpiderCamRig.displayName = 'OverheadSpiderCamRig';

/**
 * Architectural bowl micro-detail:
 * - Recessed concrete vomitory entry portals with safety handrails & warm concourse glow
 * - Vertical structural exterior facade ribs ringing the upper bowl perimeter
 */
const BowlArchitecturalAccents: React.FC<{
  concreteTex: THREE.CanvasTexture;
  concreteRoughTex: THREE.CanvasTexture;
}> = React.memo(({ concreteTex, concreteRoughTex }) => {
  const vomitories = useMemo<Array<{ x: number; y: number; z: number; rotY: number }>>(() => {
    const list: Array<{ x: number; y: number; z: number; rotY: number }> = [];
    // Lower tier & upper tier portals aligned exactly with North & South stair aisles
    for (const sideZ of [-1, 1] as const) {
      for (const x of [-27.7, -8.0, 9.8, 29.4]) {
        list.push({
          x,
          y: 5.55,
          z: sideZ * (BOWL_CORNER_Z + BOWL_INNER_RADIUS + 5.1),
          rotY: sideZ === -1 ? 0 : Math.PI,
        });
        list.push({
          x,
          y: 14.95,
          z: sideZ * (BOWL_CORNER_Z + BOWL_INNER_RADIUS + 15.85),
          rotY: sideZ === -1 ? 0 : Math.PI,
        });
      }
    }
    // Lower & upper tier portals aligned exactly with East & West stair aisles
    for (const sideX of [-1, 1] as const) {
      for (const z of [-9.7, 9.7]) {
        list.push({
          x: sideX * (BOWL_CORNER_X + BOWL_INNER_RADIUS + 5.1),
          y: 5.55,
          z,
          rotY: sideX === -1 ? Math.PI * 0.5 : -Math.PI * 0.5,
        });
        list.push({
          x: sideX * (BOWL_CORNER_X + BOWL_INNER_RADIUS + 15.85),
          y: 14.95,
          z,
          rotY: sideX === -1 ? Math.PI * 0.5 : -Math.PI * 0.5,
        });
      }
    }
    return list;
  }, []);

  const ribs = useMemo<THREE.Matrix4[]>(() => {
    const mats: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    const dOut = 23.62;
    for (const sideZ of [-1, 1] as const) {
      for (let x = -40; x <= 40; x += 10) {
        dummy.position.set(x, 12.8, sideZ * (BOWL_CORNER_Z + BOWL_INNER_RADIUS + dOut));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.62, 25.4, 0.72);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
    }
    for (const sideX of [-1, 1] as const) {
      for (let z = -20; z <= 20; z += 10) {
        dummy.position.set(sideX * (BOWL_CORNER_X + BOWL_INNER_RADIUS + dOut), 12.8, z);
        dummy.rotation.set(0, Math.PI * 0.5, 0);
        dummy.scale.set(0.62, 25.4, 0.72);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
    }
    return mats;
  }, []);

  const ribRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ribRef.current;
    if (!mesh) return;
    for (let i = 0; i < ribs.length; i++) {
      mesh.setMatrixAt(i, ribs[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [ribs]);

  return (
    <group name="bowl_architectural_accents">
      {/* Recessed Concourse Vomitory Entry Portals */}
      {vomitories.map((v, idx) => (
        <group key={`vom_${idx}`} position={[v.x, v.y, v.z]} rotation={[0, v.rotY, 0]}>
          {/* Dark recessed tunnel mouth */}
          <mesh position={[0, 0.55, 0.28]}>
            <planeGeometry args={[2.55, 1.85]} />
            <meshBasicMaterial color="#05080f" />
          </mesh>
          {/* Subtle warm concourse interior light spill glow */}
          <mesh position={[0, 0.95, 0.295]}>
            <planeGeometry args={[2.1, 0.34]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.18} />
          </mesh>
          {/* Concrete side lintels & brow */}
          <mesh position={[-1.38, 0.55, 0.44]}>
            <boxGeometry args={[0.24, 1.98, 0.42]} />
            <meshStandardMaterial map={concreteTex} roughnessMap={concreteRoughTex} color="#7c8799" roughness={0.92} />
          </mesh>
          <mesh position={[1.38, 0.55, 0.44]}>
            <boxGeometry args={[0.24, 1.98, 0.42]} />
            <meshStandardMaterial map={concreteTex} roughnessMap={concreteRoughTex} color="#7c8799" roughness={0.92} />
          </mesh>
          <mesh position={[0, 1.56, 0.46]}>
            <boxGeometry args={[3.0, 0.24, 0.46]} />
            <meshStandardMaterial map={concreteTex} roughnessMap={concreteRoughTex} color="#737f91" roughness={0.92} />
          </mesh>
          {/* Steel center safety divider rail */}
          <mesh position={[0, 0.15, 0.58]}>
            <boxGeometry args={[2.5, 0.05, 0.05]} />
            <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Exterior Vertical Concrete Buttress Ribs */}
      <instancedMesh ref={ribRef} args={[undefined, undefined, ribs.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={concreteTex}
          roughnessMap={concreteRoughTex}
          color="#556070"
          roughness={0.92}
          metalness={0.08}
        />
      </instancedMesh>
    </group>
  );
});
BowlArchitecturalAccents.displayName = 'BowlArchitecturalAccents';

// ============================================================================
// Stadium Jumbotron & Pitchside RRA Monitor
// ============================================================================

const StadiumJumbotron: React.FC<{
  position: [number, number, number];
  rotationY: number;
  texture: THREE.CanvasTexture;
  accentColor: string;
}> = React.memo(({ position, rotationY, texture, accentColor }) => {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {([-7.2, 7.2] as const).map((lx) => (
        <mesh key={`leg_${lx}`} position={[lx, 1.2, -0.25]}>
          <boxGeometry args={[0.75, 2.8, 0.75]} />
          <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, 1.3, -0.25]}>
        <boxGeometry args={[16.4, 0.45, 0.55]} />
        <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.4} />
      </mesh>

      <group position={[0, 5.4, 0]}>
        <mesh position={[0, 0, -0.35]}>
          <boxGeometry args={[22.8, 10.6, 0.85]} />
          <meshStandardMaterial color="#0b111e" metalness={0.6} roughness={0.35} />
        </mesh>

        <mesh position={[0, 5.38, 0.04]}>
          <boxGeometry args={[22.9, 0.22, 0.35]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={1.65}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, -5.38, 0.04]}>
          <boxGeometry args={[22.9, 0.22, 0.35]} />
          <meshStandardMaterial
            color="#00e5ff"
            emissive="#00e5ff"
            emissiveIntensity={1.4}
            toneMapped={false}
          />
        </mesh>

        <mesh position={[0, 0, 0.12]}>
          <planeGeometry args={[21.8, 9.6]} />
          <meshStandardMaterial
            map={texture}
            emissive="#ffffff"
            emissiveMap={texture}
            emissiveIntensity={0.86}
            roughness={0.22}
            metalness={0.05}
          />
        </mesh>
      </group>
    </group>
  );
});
StadiumJumbotron.displayName = 'StadiumJumbotron';

const PitchsideRraMonitor: React.FC<{
  position: [number, number, number];
  texture: THREE.CanvasTexture;
  accentColor: string;
  isOfrActive: boolean;
}> = React.memo(({ position, texture, accentColor, isOfrActive }) => {
  return (
    <group name="pitchside_rra_monitor" position={position} rotation={[0, Math.PI, 0]}>
      <mesh position={[0, -0.003, 0.68]}>
        <boxGeometry args={[1.6, 0.004, 0.04]} />
        <meshBasicMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[-0.78, -0.003, 0.34]}>
        <boxGeometry args={[0.04, 0.004, 0.68]} />
        <meshBasicMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[0.78, -0.003, 0.34]}>
        <boxGeometry args={[0.04, 0.004, 0.68]} />
        <meshBasicMaterial color="#e2e8f0" />
      </mesh>

      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.74, 0.06, 0.54]} />
        <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.4} />
      </mesh>

      <mesh position={[0, 0.72, -0.08]} castShadow>
        <cylinderGeometry args={[0.048, 0.058, 1.38, 12]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
      </mesh>

      <group position={[0, 1.45, 0.02]} rotation={[-0.14, 0, 0]}>
        <mesh position={[0, 0, -0.09]} castShadow>
          <boxGeometry args={[1.34, 0.82, 0.16]} />
          <meshStandardMaterial color="#0b1220" metalness={0.55} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.4, 0.06]}>
          <boxGeometry args={[1.34, 0.04, 0.22]} />
          <meshStandardMaterial color="#090d16" roughness={0.55} />
        </mesh>
        <mesh position={[-0.65, 0, 0.06]}>
          <boxGeometry args={[0.04, 0.82, 0.22]} />
          <meshStandardMaterial color="#090d16" roughness={0.55} />
        </mesh>
        <mesh position={[0.65, 0, 0.06]}>
          <boxGeometry args={[0.04, 0.82, 0.22]} />
          <meshStandardMaterial color="#090d16" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.43, 0.02]}>
          <boxGeometry args={[1.3, 0.035, 0.06]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={isOfrActive ? 2.6 : 1.75}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0, 0.005]}>
          <planeGeometry args={[1.2, 0.68]} />
          <meshStandardMaterial
            map={texture}
            emissive="#ffffff"
            emissiveMap={texture}
            emissiveIntensity={0.95}
            roughness={0.2}
          />
        </mesh>
      </group>
    </group>
  );
});
PitchsideRraMonitor.displayName = 'PitchsideRraMonitor';

const StadiumAtmosphereParticles: React.FC<{
  weather: WeatherCondition;
  focusCenter: [number, number, number];
}> = React.memo(({ weather, focusCenter }) => {
  const mistSprite = useMemo(() => createSoftGlowSpriteTexture(), []);
  const isDrizzle = weather === 'drizzle';
  const isMist = weather === 'mist';
  const activeMistCount = isMist ? MIST_MAX_COUNT : 200;

  const mistSeeds = useMemo(() => {
    const rng = seededRandom(77319);
    const data: Array<{
      x: number;
      y: number;
      z: number;
      driftX: number;
      driftZ: number;
      bobPhase: number;
      bobSpeed: number;
    }> = [];
    for (let i = 0; i < MIST_MAX_COUNT; i++) {
      data.push({
        x: (rng() - 0.5) * 114,
        y: 0.25 + rng() * 14,
        z: (rng() - 0.5) * 74,
        driftX: (rng() - 0.5) * 0.7,
        driftZ: (rng() - 0.5) * 0.55,
        bobPhase: rng() * Math.PI * 2,
        bobSpeed: 0.45 + rng() * 0.85,
      });
    }
    return data;
  }, []);

  const mistGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(MIST_MAX_COUNT * 3);
    for (let i = 0; i < MIST_MAX_COUNT; i++) {
      positions[i * 3] = mistSeeds[i].x;
      positions[i * 3 + 1] = mistSeeds[i].y;
      positions[i * 3 + 2] = mistSeeds[i].z;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [mistSeeds]);

  useEffect(() => {
    mistGeo.setDrawRange(0, activeMistCount);
  }, [mistGeo, activeMistCount]);

  // Low-lying pitch-hugging mist bank wisps drifting across the penalty box
  const lowMistSeeds = useMemo(() => {
    const rng = seededRandom(31907);
    const list: Array<{
      ox: number;
      oy: number;
      oz: number;
      driftX: number;
      driftZ: number;
      phase: number;
      speed: number;
    }> = [];
    for (let i = 0; i < LOW_MIST_COUNT; i++) {
      list.push({
        ox: (rng() - 0.5) * 72,
        oy: 0.22 + rng() * 1.45,
        oz: (rng() - 0.5) * 52,
        driftX: 0.35 + rng() * 0.55,
        driftZ: (rng() - 0.5) * 0.38,
        phase: rng() * Math.PI * 2,
        speed: 0.28 + rng() * 0.42,
      });
    }
    return list;
  }, []);

  const lowMistGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(LOW_MIST_COUNT * 3);
    for (let i = 0; i < LOW_MIST_COUNT; i++) {
      positions[i * 3] = lowMistSeeds[i].ox;
      positions[i * 3 + 1] = lowMistSeeds[i].oy;
      positions[i * 3 + 2] = lowMistSeeds[i].oz;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [lowMistSeeds]);

  const rainSeeds = useMemo(() => {
    const rng = seededRandom(55109);
    const list: Array<{
      ox: number;
      oy: number;
      oz: number;
      speed: number;
      len: number;
      glint: number;
    }> = [];
    for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
      list.push({
        ox: (rng() - 0.5) * 76,
        oy: rng() * 26,
        oz: (rng() - 0.5) * 64,
        speed: 20 + rng() * 10,
        len: 0.78 + rng() * 0.58,
        glint: 0.55 + rng() * 0.45,
      });
    }
    return list;
  }, []);

  // Vertex-colored rain streaks: dim trailing tail -> bright floodlight-lit leading head
  const rainGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(RAIN_STREAK_COUNT * 2 * 3);
    const colors = new Float32Array(RAIN_STREAK_COUNT * 2 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, []);

  const [fx, , fz] = focusCenter;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    const mistPosAttr = mistGeo.attributes.position as THREE.BufferAttribute;
    const mistArr = mistPosAttr.array as Float32Array;
    const heightCeiling = isMist ? 7.5 : 15.0;
    const yScale = isMist ? 0.52 : 1.0;

    for (let i = 0; i < activeMistCount; i++) {
      const s = mistSeeds[i];
      const wrappedX = (((s.x + t * s.driftX + 57) % 114) + 114) % 114 - 57;
      const wrappedZ = (((s.z + t * s.driftZ + 37) % 74) + 74) % 74 - 37;
      const baseY = Math.min(heightCeiling, s.y * yScale);
      const bob = Math.sin(t * s.bobSpeed + s.bobPhase) * 0.35;
      mistArr[i * 3] = wrappedX;
      mistArr[i * 3 + 1] = Math.max(0.15, baseY + bob);
      mistArr[i * 3 + 2] = wrappedZ;
    }
    mistPosAttr.needsUpdate = true;

    const lowPosAttr = lowMistGeo.attributes.position as THREE.BufferAttribute;
    const lowArr = lowPosAttr.array as Float32Array;
    for (let i = 0; i < LOW_MIST_COUNT; i++) {
      const lm = lowMistSeeds[i];
      const wx = fx + ((((lm.ox + t * lm.driftX + 36) % 72) + 72) % 72 - 36);
      const wz = fz + ((((lm.oz + t * lm.driftZ + 26) % 52) + 52) % 52 - 26);
      const wy = Math.max(0.18, lm.oy + Math.sin(t * lm.speed + lm.phase) * 0.16);
      lowArr[i * 3] = wx;
      lowArr[i * 3 + 1] = wy;
      lowArr[i * 3 + 2] = wz;
    }
    lowPosAttr.needsUpdate = true;

    if (isDrizzle) {
      const rainPosAttr = rainGeo.attributes.position as THREE.BufferAttribute;
      const rainColAttr = rainGeo.attributes.color as THREE.BufferAttribute;
      const rainArr = rainPosAttr.array as Float32Array;
      const colArr = rainColAttr.array as Float32Array;
      const windX = -0.22 + Math.sin(t * 0.45) * 0.04;
      const windZ = 0.09;

      for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
        const r = rainSeeds[i];
        const fallDist = t * r.speed;
        const yTop = (((r.oy - fallDist) % 26) + 26) % 26;
        const xTop = fx + ((((r.ox + fallDist * windX + 38) % 76) + 76) % 76 - 38);
        const zTop = fz + ((((r.oz + fallDist * windZ + 32) % 64) + 64) % 64 - 32);

        const baseIdx = i * 6;
        // Trailing tail (upper) -> Leading head (lower)
        rainArr[baseIdx] = xTop;
        rainArr[baseIdx + 1] = yTop;
        rainArr[baseIdx + 2] = zTop;
        rainArr[baseIdx + 3] = xTop + windX * r.len;
        rainArr[baseIdx + 4] = yTop - r.len;
        rainArr[baseIdx + 5] = zTop + windZ * r.len;

        // Subtle floodlight scatter: streaks catch brighter cool-white sheen higher & toward pitch corners
        const elevBoost = 0.65 + (yTop / 26) * 0.65;
        const shimmer = (0.78 + 0.22 * Math.sin(t * 6.5 + i * 1.37)) * r.glint * elevBoost;

        // Faint motion-blurred tail
        colArr[baseIdx] = 0.14 * shimmer;
        colArr[baseIdx + 1] = 0.2 * shimmer;
        colArr[baseIdx + 2] = 0.28 * shimmer;

        // Bright floodlight-lit droplet head
        colArr[baseIdx + 3] = 0.84 * shimmer;
        colArr[baseIdx + 4] = 0.94 * shimmer;
        colArr[baseIdx + 5] = 1.0 * shimmer;
      }
      rainPosAttr.needsUpdate = true;
      rainColAttr.needsUpdate = true;
    }
  });

  return (
    <group name="stadium_atmosphere_particles">
      <points geometry={mistGeo} frustumCulled={false}>
        <pointsMaterial
          map={mistSprite}
          color={isMist ? '#d6e7ff' : '#bcd6f5'}
          size={isMist ? 1.45 : 0.72}
          sizeAttenuation
          transparent
          opacity={isMist ? 0.28 : 0.16}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {/* Subtle Low-Lying Pitch Mist Drift */}
      <points geometry={lowMistGeo} frustumCulled={false}>
        <pointsMaterial
          map={mistSprite}
          color={isMist ? '#d8ebff' : isDrizzle ? '#cfe4ff' : '#b7d2f2'}
          size={isMist ? 3.8 : isDrizzle ? 2.8 : 2.1}
          sizeAttenuation
          transparent
          opacity={isMist ? 0.16 : isDrizzle ? 0.085 : 0.04}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {isDrizzle && (
        <lineSegments geometry={rainGeo} frustumCulled={false}>
          <lineBasicMaterial
            vertexColors
            transparent
            opacity={0.44}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </lineSegments>
      )}
    </group>
  );
});
StadiumAtmosphereParticles.displayName = 'StadiumAtmosphereParticles';

const BREATH_PUFF_COUNT = 24;

/**
 * Subtle translucent breath vapor puffs rising from players' mouths on cold night matches.
 */
const PlayerBreathPuffs: React.FC<{
  actors: ActorConfig[];
  playbackRef?: MutableRefObject<PlaybackRefState>;
  weather: WeatherCondition;
}> = React.memo(({ actors, playbackRef, weather }) => {
  const mistSprite = useMemo(() => createSoftGlowSpriteTexture(), []);
  const activeCount = Math.min(actors.length, BREATH_PUFF_COUNT);

  const puffGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(BREATH_PUFF_COUNT * 3);
    const colors = new Float32Array(BREATH_PUFF_COUNT * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setDrawRange(0, activeCount);
    return geo;
  }, [activeCount]);

  useEffect(() => {
    return () => {
      puffGeo.dispose();
    };
  }, [puffGeo]);

  useFrame(({ clock }) => {
    const pbTime = playbackRef?.current.timeSec ?? 0;
    const wallTime = clock.getElapsedTime();
    const posAttr = puffGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = puffGeo.attributes.color as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const colArr = colAttr.array as Float32Array;

    const cycleSec = 3.4;
    const exhaleWindow = 1.35;
    const weatherGain = weather === 'mist' ? 1.0 : weather === 'drizzle' ? 0.78 : 0.62;

    for (let i = 0; i < activeCount; i++) {
      const actor = actors[i];
      const phaseOffset = i * 0.71;
      const localPhase = ((wallTime + phaseOffset) % cycleSec) / exhaleWindow;

      if (localPhase > 1.0) {
        posArr[i * 3] = 0;
        posArr[i * 3 + 1] = -20;
        posArr[i * 3 + 2] = 0;
        colArr[i * 3] = 0;
        colArr[i * 3 + 1] = 0;
        colArr[i * 3 + 2] = 0;
        continue;
      }

      const pose = evaluateActorPose(actor, pbTime);
      const head = getBodyLandmarkWorldPos(pose, 'head');
      const fx = Math.cos(pose.yaw);
      const fz = Math.sin(pose.yaw);

      const drift = localPhase * 0.34;
      const rise = localPhase * 0.24;
      const fade = Math.sin(localPhase * Math.PI) * weatherGain;

      posArr[i * 3] = head[0] + fx * (0.14 + drift);
      posArr[i * 3 + 1] = head[1] - 0.04 + rise;
      posArr[i * 3 + 2] = head[2] + fz * (0.14 + drift);

      colArr[i * 3] = 0.8 * fade;
      colArr[i * 3 + 1] = 0.89 * fade;
      colArr[i * 3 + 2] = 1.0 * fade;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  });

  if (activeCount === 0) return null;

  return (
    <points geometry={puffGeo} frustumCulled={false}>
      <pointsMaterial
        map={mistSprite}
        size={0.46}
        sizeAttenuation
        vertexColors
        transparent
        opacity={weather === 'mist' ? 0.16 : weather === 'drizzle' ? 0.12 : 0.09}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
});
PlayerBreathPuffs.displayName = 'PlayerBreathPuffs';

// ============================================================================
// Waving Supporter Flags, Hanging Tier Banners, Stewards, Photographers & LED
// ============================================================================

interface SupporterFlagSpec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  width: number;
  height: number;
  poleHeight: number;
  pattern: number;
  isAway: boolean;
  phase: number;
}

const SupporterFlagItem: React.FC<{
  spec: SupporterFlagSpec;
  primary: string;
  secondary: string;
  excitementRef: MutableRefObject<number>;
}> = React.memo(({ spec, primary, secondary, excitementRef }) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(spec.width, spec.height, 10, 4);
    // Anchor left edge at x = 0 so flagpole pinning is exact
    g.translate(spec.width * 0.5, 0, 0);
    const count = g.attributes.position.count;
    const phases = new Float32Array(count).fill(spec.phase);
    g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    return g;
  }, [spec.width, spec.height, spec.phase]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWindStrength: { value: 0.35 },
      uPrimary: { value: new THREE.Color(primary) },
      uSecondary: { value: new THREE.Color(secondary) },
      uPattern: { value: spec.pattern },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spec.pattern]
  );

  useEffect(() => {
    uniforms.uPrimary.value.set(primary);
    uniforms.uSecondary.value.set(secondary);
  }, [uniforms, primary, secondary]);

  useEffect(() => () => geo.dispose(), [geo]);

  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.getElapsedTime();
    uniforms.uWindStrength.value = 0.32 + excitementRef.current * 0.88;
  });

  return (
    <group position={[spec.x, spec.y, spec.z]} rotation={[0, spec.rotY, 0]}>
      {/* Angled carbon/aluminum supporter flagpole */}
      <mesh position={[0, spec.poleHeight * 0.5, 0]} rotation={[0.12, 0, 0]}>
        <cylinderGeometry args={[0.025, 0.036, spec.poleHeight, 6]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.55} roughness={0.35} />
      </mesh>
      {/* Waving flag cloth */}
      <mesh
        geometry={geo}
        position={[0, spec.poleHeight - spec.height * 0.45, spec.poleHeight * 0.06]}
        rotation={[0.08, 0.12, 0]}
      >
        <shaderMaterial
          vertexShader={SUPPORTER_FLAG_VERTEX_SHADER}
          fragmentShader={SUPPORTER_FLAG_FRAGMENT_SHADER}
          uniforms={uniforms}
          side={THREE.DoubleSide}
          toneMapped
        />
      </mesh>
    </group>
  );
});
SupporterFlagItem.displayName = 'SupporterFlagItem';

const SupporterFlagsLayer: React.FC<{
  homeKit: KitStyle;
  awayKit: KitStyle;
  excitementRef: MutableRefObject<number>;
}> = React.memo(({ homeKit, awayKit, excitementRef }) => {
  const flags = useMemo<SupporterFlagSpec[]>(() => {
    const rng = seededRandom(88421);
    const list: SupporterFlagSpec[] = [];

    const addFlag = (x: number, y: number, z: number, rotY: number, isAway: boolean) => {
      list.push({
        x,
        y,
        z,
        rotY,
        width: 1.85 + rng() * 0.95,
        height: 1.15 + rng() * 0.55,
        poleHeight: 3.1 + rng() * 1.1,
        pattern: Math.floor(rng() * 4),
        isAway,
        phase: rng() * Math.PI * 2,
      });
    };

    // West Home End (-X) — dense passionate supporter flags
    for (let i = 0; i < 9; i++) {
      const tier = i % 2;
      const d = tier === 0 ? 3.2 + rng() * 5.2 : 13.5 + rng() * 5.8;
      const y = tier === 0 ? 4.5 + (d / 9) * 3.8 : 13.8 + ((d - 12) / 8) * 5.6;
      const z = -22 + (i / 8) * 44 + (rng() - 0.5) * 3.5;
      addFlag(-(BOWL_CORNER_X + BOWL_INNER_RADIUS + d), y, z, Math.PI * 0.5 + (rng() - 0.5) * 0.4, false);
    }

    // East Away End (+X)
    for (let i = 0; i < 7; i++) {
      const tier = i % 2;
      const d = tier === 0 ? 3.4 + rng() * 4.8 : 13.8 + rng() * 5.2;
      const y = tier === 0 ? 4.5 + (d / 9) * 3.8 : 13.8 + ((d - 12) / 8) * 5.6;
      const z = -20 + (i / 6) * 40 + (rng() - 0.5) * 3.2;
      addFlag(BOWL_CORNER_X + BOWL_INNER_RADIUS + d, y, z, -Math.PI * 0.5 + (rng() - 0.5) * 0.4, true);
    }

    // North & South Straight Stand Accent Flags
    for (const sideZ of [-1, 1] as const) {
      for (let i = 0; i < 6; i++) {
        const tier = i % 2;
        const d = tier === 0 ? 4.2 + rng() * 4.0 : 14.5 + rng() * 4.8;
        const y = tier === 0 ? 5.2 + (d / 9) * 3.4 : 14.2 + ((d - 12) / 8) * 5.2;
        const x = -34 + (i / 5) * 68 + (rng() - 0.5) * 4.0;
        const isAway = sideZ === 1 && x > 20;
        addFlag(x, y, sideZ * (BOWL_CORNER_Z + BOWL_INNER_RADIUS + d), sideZ === -1 ? 0 : Math.PI, isAway);
      }
    }

    // 4 Corner Quadrant Flags
    const cDefs = [
      { cx: BOWL_CORNER_X, cz: BOWL_CORNER_Z, th: Math.PI * 0.25, isAway: true },
      { cx: -BOWL_CORNER_X, cz: BOWL_CORNER_Z, th: Math.PI * 0.75, isAway: false },
      { cx: -BOWL_CORNER_X, cz: -BOWL_CORNER_Z, th: Math.PI * 1.25, isAway: false },
      { cx: BOWL_CORNER_X, cz: -BOWL_CORNER_Z, th: Math.PI * 1.75, isAway: true },
    ];
    for (const c of cDefs) {
      const rad = BOWL_INNER_RADIUS + 6.2;
      addFlag(
        c.cx + rad * Math.cos(c.th),
        7.2,
        c.cz + rad * Math.sin(c.th),
        Math.atan2(-Math.cos(c.th), -Math.sin(c.th)),
        c.isAway
      );
    }

    return list;
  }, []);

  return (
    <group name="supporter_flags">
      {flags.map((spec, idx) => (
        <SupporterFlagItem
          key={`sflag_${idx}`}
          spec={spec}
          primary={spec.isAway ? awayKit.primary : homeKit.primary}
          secondary={spec.isAway ? awayKit.secondary : homeKit.secondary}
          excitementRef={excitementRef}
        />
      ))}
    </group>
  );
});
SupporterFlagsLayer.displayName = 'SupporterFlagsLayer';

interface TierBannerSpec {
  position: [number, number, number];
  rotationY: number;
  width: number;
  label: string;
  isAway: boolean;
  phase: number;
}

const HangingBannerMesh: React.FC<{
  spec: TierBannerSpec;
  texture: THREE.CanvasTexture;
}> = React.memo(({ spec, texture }) => {
  const geo = useMemo(() => new THREE.PlaneGeometry(spec.width, 1.04, 16, 4), [spec.width]);
  const uniforms = useMemo(
    () => ({
      uMap: { value: texture },
      uTime: { value: 0 },
      uPhase: { value: spec.phase },
    }),
    [texture, spec.phase]
  );

  useEffect(() => {
    uniforms.uMap.value = texture;
  }, [uniforms, texture]);

  useEffect(() => () => geo.dispose(), [geo]);

  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.getElapsedTime();
  });

  return (
    <mesh geometry={geo} position={spec.position} rotation={[0, spec.rotationY, 0]}>
      <shaderMaterial
        vertexShader={BANNER_VERTEX_SHADER}
        fragmentShader={BANNER_FRAGMENT_SHADER}
        uniforms={uniforms}
        side={THREE.DoubleSide}
        toneMapped
      />
    </mesh>
  );
});
HangingBannerMesh.displayName = 'HangingBannerMesh';

const HangingTierBanners: React.FC<{
  homeCode: string;
  awayCode: string;
  homeKit: KitStyle;
  awayKit: KitStyle;
}> = React.memo(({ homeCode, awayCode, homeKit, awayKit }) => {
  const fasciaZ = BOWL_CORNER_Z + BOWL_INNER_RADIUS + 10.62;
  const fasciaX = BOWL_CORNER_X + BOWL_INNER_RADIUS + 10.62;

  const specs = useMemo<TierBannerSpec[]>(
    () => [
      // North Stand (-Z)
      { position: [-28, 10.66, -fasciaZ], rotationY: 0, width: 10.5, label: `${homeCode} FAITHFUL`, isAway: false, phase: 0.4 },
      { position: [0, 10.66, -fasciaZ], rotationY: 0, width: 11.2, label: 'STOCKLEY PARK', isAway: false, phase: 1.5 },
      { position: [28, 10.66, -fasciaZ], rotationY: 0, width: 10.5, label: 'NORTH STAND', isAway: false, phase: 2.7 },
      // South Stand (+Z)
      { position: [-24, 10.66, fasciaZ], rotationY: Math.PI, width: 10.2, label: `COME ON ${homeCode}`, isAway: false, phase: 3.1 },
      { position: [4, 10.66, fasciaZ], rotationY: Math.PI, width: 9.8, label: 'SOUTH TIER', isAway: false, phase: 4.3 },
      { position: [30, 10.66, fasciaZ], rotationY: Math.PI, width: 9.6, label: `${awayCode} AWAY`, isAway: true, phase: 5.0 },
      // West Home End (-X)
      { position: [-fasciaX, 10.66, -11], rotationY: Math.PI * 0.5, width: 10.2, label: `PRIDE OF ${homeCode}`, isAway: false, phase: 0.9 },
      { position: [-fasciaX, 10.66, 11], rotationY: Math.PI * 0.5, width: 10.2, label: 'HOME END', isAway: false, phase: 2.2 },
      // East Away End (+X)
      { position: [fasciaX, 10.66, -11], rotationY: -Math.PI * 0.5, width: 10.2, label: `${awayCode} ON TOUR`, isAway: true, phase: 1.8 },
      { position: [fasciaX, 10.66, 11], rotationY: -Math.PI * 0.5, width: 10.2, label: 'AWAY END', isAway: true, phase: 3.9 },
    ],
    [fasciaX, fasciaZ, homeCode, awayCode]
  );

  const textures = useMemo(
    () =>
      specs.map((s) =>
        createTierBannerTexture(
          s.label,
          s.isAway ? awayKit.primary : homeKit.primary,
          s.isAway ? awayKit.secondary : homeKit.secondary,
          s.isAway ? '#facc15' : '#00e5ff'
        )
      ),
    [specs, homeKit.primary, homeKit.secondary, awayKit.primary, awayKit.secondary]
  );

  return (
    <group name="hanging_tier_banners">
      {specs.map((s, idx) => (
        <HangingBannerMesh key={`banner_${idx}`} spec={s} texture={textures[idx]} />
      ))}
    </group>
  );
});
HangingTierBanners.displayName = 'HangingTierBanners';

const PitchsidePersonnel: React.FC = React.memo(() => {
  // Hi-vis stewards stationed facing the crowd along the perimeter wall
  const stewards = useMemo<Array<{ x: number; z: number; rotY: number; orange: boolean }>>(() => {
    const list: Array<{ x: number; z: number; rotY: number; orange: boolean }> = [];
    // South touchline (z = +38.2)
    for (let x = -44; x <= 44; x += 14) {
      list.push({ x, z: 38.2, rotY: 0, orange: x === 40 || x === 26 });
    }
    // North touchline (outside technical/tunnel gap)
    for (const x of [-46, -32, -20, 20, 32, 46]) {
      list.push({ x, z: -38.2, rotY: Math.PI, orange: false });
    }
    // Behind West goal (-X)
    for (const z of [-24, -12, 12, 24]) {
      list.push({ x: -59.1, z, rotY: -Math.PI * 0.5, orange: false });
    }
    // Behind East goal (+X, away end — orange steward supervisors)
    for (const z of [-24, -12, 12, 24]) {
      list.push({ x: 59.1, z, rotY: Math.PI * 0.5, orange: true });
    }
    return list;
  }, []);

  // Pitchside photographers seated behind both goal lines aimed toward the penalty box
  const photographers = useMemo<Array<{ x: number; z: number; rotY: number }>>(() => {
    const list: Array<{ x: number; z: number; rotY: number }> = [];
    for (const side of [-1, 1] as const) {
      for (const z of [-15.5, -12.2, -9.0, 9.0, 12.2, 15.5]) {
        list.push({
          x: side * 56.2,
          z,
          rotY: Math.atan2(-side * 12, -z * 0.35),
        });
      }
    }
    return list;
  }, []);

  return (
    <group name="pitchside_personnel">
      {/* Hi-Vis Matchday Stewards */}
      {stewards.map((st, idx) => (
        <group key={`steward_${idx}`} position={[st.x, 0, st.z]} rotation={[0, st.rotY, 0]}>
          {/* Dark trousers/legs */}
          <mesh position={[-0.1, 0.42, 0]}>
            <cylinderGeometry args={[0.075, 0.068, 0.84, 6]} />
            <meshStandardMaterial color="#0f172a" roughness={0.85} />
          </mesh>
          <mesh position={[0.1, 0.42, 0]}>
            <cylinderGeometry args={[0.075, 0.068, 0.84, 6]} />
            <meshStandardMaterial color="#0f172a" roughness={0.85} />
          </mesh>
          {/* High-visibility jacket torso */}
          <mesh position={[0, 1.15, 0]} castShadow>
            <boxGeometry args={[0.42, 0.64, 0.24]} />
            <meshStandardMaterial
              color={st.orange ? '#f97316' : '#eab308'}
              roughness={0.55}
              metalness={0.05}
            />
          </mesh>
          {/* Reflective silver safety band */}
          <mesh position={[0, 1.08, 0]}>
            <boxGeometry args={[0.435, 0.06, 0.25]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.28} metalness={0.65} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 1.61, 0]}>
            <sphereGeometry args={[0.12, 7, 6]} />
            <meshStandardMaterial color="#c69c72" roughness={0.78} />
          </mesh>
        </group>
      ))}

      {/* Pitchside Photographers with Tripods & Telephoto Lenses */}
      {photographers.map((ph, idx) => (
        <group key={`photo_${idx}`} position={[ph.x, 0, ph.z]} rotation={[0, ph.rotY, 0]}>
          {/* Low folding stool */}
          <mesh position={[0, 0.22, -0.05]}>
            <cylinderGeometry args={[0.18, 0.2, 0.44, 6]} />
            <meshStandardMaterial color="#1e293b" roughness={0.75} />
          </mesh>
          {/* Seated dark weatherproof jacket torso */}
          <mesh position={[0, 0.68, -0.06]} rotation={[0.14, 0, 0]} castShadow>
            <boxGeometry args={[0.4, 0.56, 0.26]} />
            <meshStandardMaterial color={idx % 2 === 0 ? '#111827' : '#1f2937'} roughness={0.82} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 1.08, 0.04]}>
            <sphereGeometry args={[0.115, 7, 6]} />
            <meshStandardMaterial color="#b88962" roughness={0.76} />
          </mesh>
          {/* Camera body + iconic white telephoto lens hood */}
          <mesh position={[0.04, 0.96, 0.22]}>
            <boxGeometry args={[0.14, 0.11, 0.12]} />
            <meshStandardMaterial color="#090d16" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh position={[0.04, 0.96, 0.46]} rotation={[Math.PI * 0.5, 0, 0]}>
            <cylinderGeometry args={[0.058, 0.048, 0.42, 8]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.32} metalness={0.22} />
          </mesh>
          {/* Monopod support */}
          <mesh position={[0.04, 0.46, 0.34]}>
            <cylinderGeometry args={[0.015, 0.018, 0.92, 6]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
});
PitchsidePersonnel.displayName = 'PitchsidePersonnel';

/**
 * Low-profile broadcast pitchside micro-props carefully tucked outside every VAR camera sightline:
 * - Coiled broadcast camera cables & low-profile corner cable ramps/junction boxes
 * - Parabolic field microphones on compact tripods (clear of goal-line & touchline sightlines)
 * - Behind-board cooling fan racks & low-profile TV LED/arc fill pods
 */
const PitchsideBroadcastProps: React.FC = React.memo(() => {
  const parabolicDishGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const r = t * 0.21;
      const y = t * t * 0.085;
      pts.push(new THREE.Vector2(r, y));
    }
    const geo = new THREE.LatheGeometry(pts, 16);
    geo.rotateX(Math.PI * 0.5);
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      parabolicDishGeo.dispose();
    };
  }, [parabolicDishGeo]);

  // Coiled broadcast camera cable locations (flat against runoff & behind boards)
  const cableCoils = useMemo<Array<{ x: number; z: number; scale: number; rotY: number }>>(
    () => [
      { x: -55.4, z: -22.5, scale: 1.0, rotY: 0.4 },
      { x: -55.4, z: 22.8, scale: 0.92, rotY: 1.2 },
      { x: 55.4, z: -22.6, scale: 0.96, rotY: 2.1 },
      { x: 55.4, z: 22.4, scale: 1.08, rotY: 0.8 },
      { x: -58.6, z: -13.5, scale: 0.85, rotY: 0.2 },
      { x: 58.6, z: 13.8, scale: 0.88, rotY: 1.9 },
      { x: -29.0, z: 37.55, scale: 0.95, rotY: 0.5 },
      { x: 29.5, z: 37.55, scale: 0.9, rotY: 1.4 },
      { x: -26.5, z: -37.55, scale: 0.85, rotY: 2.6 },
      { x: 26.8, z: -37.55, scale: 0.85, rotY: 0.3 },
    ],
    []
  );

  // Low-profile parabolic field microphones (height <= 0.58m, well clear of cam3/cam4/cam7)
  const fieldMics = useMemo<Array<{ x: number; z: number; rotY: number }>>(() => {
    const list: Array<{ x: number; z: number; rotY: number }> = [];
    for (const side of [-1, 1] as const) {
      for (const z of [-19.2, -11.4, -5.6, 5.6, 11.4, 19.2]) {
        list.push({
          x: side * 56.15,
          z,
          rotY: Math.atan2(-side * 12, -z * 0.25),
        });
      }
    }
    // Touchline mics tucked right in front of the perimeter boards (away from RRA/dugouts)
    for (const x of [-32, -16, 16, 32]) {
      list.push({ x, z: 35.85, rotY: Math.PI });
    }
    for (const x of [-34, -22, 22, 34]) {
      list.push({ x, z: -35.85, rotY: 0 });
    }
    return list;
  }, []);

  // Low-profile TV LED/arc fill pods & cooling fan units tucked strictly behind perimeter LED boards
  const behindBoardUnits = useMemo<
    Array<{ x: number; z: number; rotY: number; isFan: boolean }>
  >(() => {
    const list: Array<{ x: number; z: number; rotY: number; isFan: boolean }> = [];
    for (const x of [-42, -26, -10, 10, 26, 42]) {
      list.push({ x, z: 37.68, rotY: 0, isFan: Math.abs(x) === 26 });
    }
    for (const x of [-44, -30, 30, 44]) {
      list.push({ x, z: -37.68, rotY: Math.PI, isFan: Math.abs(x) === 30 });
    }
    for (const side of [-1, 1] as const) {
      for (const z of [-22, -10, 10, 22]) {
        list.push({
          x: side * 58.65,
          z,
          rotY: side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
          isFan: Math.abs(z) === 10,
        });
      }
    }
    return list;
  }, []);

  // Corner broadcast cable junction boxes & low-profile ramps
  const cornerBoxes: Array<[number, number, number]> = [
    [-56.2, -35.65, 0.35],
    [56.2, -35.65, -0.35],
    [56.2, 35.65, Math.PI + 0.35],
    [-56.2, 35.65, Math.PI - 0.35],
  ];

  return (
    <group name="pitchside_broadcast_props">
      {/* Coiled Matte-Rubber Broadcast Camera Cables */}
      {cableCoils.map((c, idx) => (
        <group
          key={`cable_coil_${idx}`}
          position={[c.x, 0, c.z]}
          rotation={[0, c.rotY, 0]}
          scale={[c.scale, 1, c.scale]}
        >
          <mesh position={[0, 0.018, 0]} rotation={[Math.PI * 0.5, 0, 0]} receiveShadow>
            <torusGeometry args={[0.28, 0.022, 6, 18]} />
            <meshStandardMaterial color="#12161c" roughness={0.78} metalness={0.12} />
          </mesh>
          <mesh position={[0.02, 0.036, -0.01]} rotation={[Math.PI * 0.5, 0, 0]} receiveShadow>
            <torusGeometry args={[0.23, 0.02, 6, 18]} />
            <meshStandardMaterial color="#181d25" roughness={0.72} metalness={0.14} />
          </mesh>
          <mesh position={[-0.01, 0.052, 0.01]} rotation={[Math.PI * 0.5, 0, 0]}>
            <torusGeometry args={[0.19, 0.017, 6, 16]} />
            <meshStandardMaterial color="#11151b" roughness={0.8} metalness={0.1} />
          </mesh>
        </group>
      ))}

      {/* Low-Profile Parabolic Field Microphones on Compact Tripods */}
      {fieldMics.map((m, idx) => (
        <group key={`field_mic_${idx}`} position={[m.x, 0, m.z]} rotation={[0, m.rotY, 0]}>
          {/* Low splayed tripod legs */}
          {([0, 2.094, 4.189] as const).map((a, li) => (
            <mesh
              key={`leg_${li}`}
              position={[Math.sin(a) * 0.11, 0.15, Math.cos(a) * 0.11]}
              rotation={[Math.cos(a) * 0.48, 0, -Math.sin(a) * 0.48]}
            >
              <cylinderGeometry args={[0.008, 0.01, 0.34, 6]} />
              <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.38} />
            </mesh>
          ))}
          {/* Short central vertical stem */}
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.012, 0.014, 0.24, 6]} />
            <meshStandardMaterial color="#0f172a" metalness={0.68} roughness={0.4} />
          </mesh>
          {/* Clear polycarbonate parabolic reflector dish aimed slightly upward */}
          <group position={[0, 0.42, 0]} rotation={[-0.14, 0, 0]}>
            <mesh geometry={parabolicDishGeo}>
              <meshStandardMaterial
                color="#cbd5e1"
                transparent
                opacity={0.38}
                roughness={0.16}
                metalness={0.18}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            {/* Rim ring */}
            <mesh position={[0, 0, 0.085]}>
              <torusGeometry args={[0.21, 0.008, 6, 18]} />
              <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
            </mesh>
            {/* Central microphone capsule & foam windscreen */}
            <mesh position={[0, 0, 0.105]} rotation={[Math.PI * 0.5, 0, 0]}>
              <cylinderGeometry args={[0.022, 0.022, 0.09, 8]} />
              <meshStandardMaterial color="#0b0f16" roughness={0.92} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Compact Cooling Fan Racks & Low-Profile TV Fill Pods Behind LED Ad Boards */}
      {behindBoardUnits.map((u, idx) => (
        <group key={`board_unit_${idx}`} position={[u.x, 0, u.z]} rotation={[0, u.rotY, 0]}>
          {u.isFan ? (
            <>
              <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.56, 0.48, 0.34]} />
                <meshStandardMaterial color="#181f2a" roughness={0.62} metalness={0.48} />
              </mesh>
              <mesh position={[0, 0.26, 0.175]} rotation={[Math.PI * 0.5, 0, 0]}>
                <cylinderGeometry args={[0.17, 0.17, 0.02, 12]} />
                <meshStandardMaterial color="#090d14" roughness={0.5} metalness={0.65} />
              </mesh>
              <mesh position={[0.18, 0.4, 0.176]}>
                <sphereGeometry args={[0.015, 6, 6]} />
                <meshBasicMaterial color="#38bdf8" />
              </mesh>
            </>
          ) : (
            <>
              <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.64, 0.36, 0.28]} />
                <meshStandardMaterial color="#141a24" roughness={0.55} metalness={0.58} />
              </mesh>
              <mesh position={[0, 0.21, 0.145]}>
                <boxGeometry args={[0.52, 0.16, 0.02]} />
                <meshStandardMaterial
                  color="#94a3b8"
                  emissive="#bae6fd"
                  emissiveIntensity={0.25}
                  roughness={0.3}
                />
              </mesh>
            </>
          )}
        </group>
      ))}

      {/* Corner Broadcast Cable Junction Boxes & Low Anti-Trip Ramps */}
      {cornerBoxes.map(([cx, cz, ry], idx) => (
        <group key={`corner_box_${idx}`} position={[cx, 0, cz]} rotation={[0, ry, 0]}>
          <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.58, 0.32, 0.36]} />
            <meshStandardMaterial color="#1c2430" roughness={0.68} metalness={0.42} />
          </mesh>
          {/* Status indicator strip */}
          <mesh position={[0.2, 0.26, 0.182]}>
            <boxGeometry args={[0.06, 0.025, 0.01]} />
            <meshBasicMaterial color="#22c55e" />
          </mesh>
          {/* Low rubber yellow-black cable protector ramp */}
          <mesh position={[0.72, 0.022, 0]} receiveShadow>
            <boxGeometry args={[0.92, 0.044, 0.26]} />
            <meshStandardMaterial color="#11161d" roughness={0.84} />
          </mesh>
          <mesh position={[0.72, 0.046, 0]}>
            <boxGeometry args={[0.84, 0.008, 0.11]} />
            <meshStandardMaterial color="#ca8a04" roughness={0.68} />
          </mesh>
        </group>
      ))}
    </group>
  );
});
PitchsideBroadcastProps.displayName = 'PitchsideBroadcastProps';

const ScrollingLedBoard: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  width: number;
  height: number;
  repeatX: number;
  texture: THREE.CanvasTexture;
  verdictAccent: string;
  verdictActive: boolean;
}> = React.memo(
  ({ position, rotationY = 0, width, height, repeatX, texture, verdictAccent, verdictActive }) => {
    const uniforms = useMemo(
      () => ({
        uMap: { value: texture },
        uTime: { value: 0 },
        uRepeatX: { value: repeatX },
        uScrollSpeed: { value: 0.065 },
        uVerdictAccent: { value: new THREE.Color(verdictAccent) },
        uVerdictActive: { value: verdictActive ? 1.0 : 0.0 },
      }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [repeatX]
    );

    useEffect(() => {
      uniforms.uMap.value = texture;
      uniforms.uVerdictAccent.value.set(verdictAccent);
      uniforms.uVerdictActive.value = verdictActive ? 1.0 : 0.0;
    }, [uniforms, texture, verdictAccent, verdictActive]);

    useFrame(({ clock }) => {
      uniforms.uTime.value = clock.getElapsedTime();
    });

    return (
      <group position={position} rotation={[0, rotationY, 0]}>
        {/* Dark LED cabinet backing */}
        <mesh position={[0, 0, -0.06]}>
          <boxGeometry args={[width, height, 0.16]} />
          <meshStandardMaterial color="#0b111d" roughness={0.65} metalness={0.45} />
        </mesh>
        {/* Front glowing scrolling LED face */}
        <mesh position={[0, 0, 0.025]}>
          <planeGeometry args={[width, height]} />
          <shaderMaterial
            vertexShader={LED_BOARD_VERTEX_SHADER}
            fragmentShader={LED_BOARD_FRAGMENT_SHADER}
            uniforms={uniforms}
            toneMapped
          />
        </mesh>
      </group>
    );
  }
);
ScrollingLedBoard.displayName = 'ScrollingLedBoard';

// ============================================================================
// Main StadiumEnvironment Component
// ============================================================================

export const StadiumEnvironment: React.FC<StadiumEnvironmentProps> = ({
  incident,
  stadiumVerdict = null,
  timelineEvents = [],
  playbackRef,
}) => {
  const { scene } = useThree();
  const weather: WeatherCondition = incident.weather ?? 'clear';
  const isDrizzle = weather === 'drizzle';
  const isMist = weather === 'mist';

  useEffect(() => {
    const fogColor = isMist ? '#081120' : '#060b16';
    const fogDensity = isMist ? 0.0062 : isDrizzle ? 0.0046 : 0.0036;
    scene.background = new THREE.Color('#050811');
    scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    return () => {
      scene.fog = null;
    };
  }, [scene, isMist, isDrizzle]);

  const pitchDiffuse = useMemo(() => createPitchDiffuseTexture(), []);
  const pitchRoughness = useMemo(() => createPitchRoughnessTexture(), []);
  const pitchNormal = useMemo(() => createPitchNormalTexture(), []);
  const pitchNormalScale = useMemo(
    () =>
      new THREE.Vector2(
        isDrizzle ? 0.98 : isMist ? 0.86 : 0.78,
        isDrizzle ? 0.98 : isMist ? 0.86 : 0.78
      ),
    [isDrizzle, isMist]
  );

  const runoffTurfTex = useMemo(() => createRunoffTurfTexture(), []);
  const runoffRoughTex = useMemo(() => createRunoffTurfRoughnessTexture(), []);
  const concreteApronTex = useMemo(() => createConcreteApronTexture(), []);
  const archConcreteTex = useMemo(() => createArchitecturalConcreteTexture(), []);
  const archConcreteRoughTex = useMemo(() => createArchitecturalConcreteRoughnessTexture(), []);
  const archConcreteNormalTex = useMemo(() => createArchitecturalConcreteNormalTexture(), []);
  const galvSteelTex = useMemo(() => createGalvanizedSteelTexture(), []);
  const galvSteelRoughTex = useMemo(() => createGalvanizedSteelRoughnessTexture(), []);
  const galvSteelNormalTex = useMemo(() => createGalvanizedSteelNormalTexture(), []);
  const hospitalitySuiteTextures = useMemo(() => getHospitalitySuiteTextures(), []);
  const drainageGrateXTex = useMemo(() => createDrainageGrateTexture(42), []);
  const drainageGrateZTex = useMemo(() => createDrainageGrateTexture(28), []);
  const technicalApronTex = useMemo(() => createTechnicalApronTexture(), []);

  const tunnelSponsorTex = useMemo(
    () =>
      createTunnelSponsorWallTexture(
        incident.homeTeam.code,
        incident.awayTeam.code,
        incident.homeTeam.kit.primary
      ),
    [incident.homeTeam.code, incident.awayTeam.code, incident.homeTeam.kit.primary]
  );
  const tunnelHeaderTex = useMemo(
    () => createTunnelHeaderSignTexture(incident.homeTeam.kit.primary),
    [incident.homeTeam.kit.primary]
  );

  const netTexture = useMemo(() => createGoalNetTexture(), []);
  const flareTexture = useMemo(() => createAnamorphicFlareTexture(), []);
  const flashSpriteTexture = useMemo(() => createCameraFlashSpriteTexture(), []);
  const ledTexture = useMemo(
    () => createLedBoardTexture(incident.homeTeam.code, incident.awayTeam.code),
    [incident.homeTeam.code, incident.awayTeam.code]
  );
  const skyDomeGeo = useMemo(() => createSkyDomeGeometry(), []);
  const skyDomeUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uZenithColor: { value: new THREE.Color('#02050b') },
      uMidColor: { value: new THREE.Color('#081326') },
      uHorizonColor: { value: new THREE.Color('#142542') },
      uCityGlowColor: { value: new THREE.Color('#2c2438') },
      uCloudDensity: { value: 0.34 },
      uStarVisibility: { value: 0.72 },
    }),
    []
  );
  const skyDomeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_DOME_VERTEX_SHADER,
        fragmentShader: SKY_DOME_FRAGMENT_SHADER,
        uniforms: skyDomeUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [skyDomeUniforms]
  );

  useEffect(() => {
    if (isMist) {
      skyDomeUniforms.uZenithColor.value.set('#050a14');
      skyDomeUniforms.uMidColor.value.set('#0c1a30');
      skyDomeUniforms.uHorizonColor.value.set('#1c3252');
      skyDomeUniforms.uCityGlowColor.value.set('#30354b');
      skyDomeUniforms.uCloudDensity.value = 0.78;
      skyDomeUniforms.uStarVisibility.value = 0.0;
    } else if (isDrizzle) {
      skyDomeUniforms.uZenithColor.value.set('#040810');
      skyDomeUniforms.uMidColor.value.set('#091324');
      skyDomeUniforms.uHorizonColor.value.set('#15243d');
      skyDomeUniforms.uCityGlowColor.value.set('#28253a');
      skyDomeUniforms.uCloudDensity.value = 0.86;
      skyDomeUniforms.uStarVisibility.value = 0.0;
    } else {
      skyDomeUniforms.uZenithColor.value.set('#02050b');
      skyDomeUniforms.uMidColor.value.set('#081326');
      skyDomeUniforms.uHorizonColor.value.set('#142542');
      skyDomeUniforms.uCityGlowColor.value.set('#36293f');
      skyDomeUniforms.uCloudDensity.value = 0.36;
      skyDomeUniforms.uStarVisibility.value = 0.85;
    }
  }, [isMist, isDrizzle, skyDomeUniforms]);

  // Multi-tiered seamless bowl geometries (allocated once)
  const bowlConcreteGeo = useMemo(() => createBowlConcreteGeometry(), []);
  const roofCanopyGeo = useMemo(() => createRoofCanopyGeometry(), []);
  const roofPolyLipGeo = useMemo(() => createRoofPolycarbonateLipGeometry(), []);
  const hospitalitySuiteGeo = useMemo(() => createHospitalitySuiteRibbonGeometry(), []);
  const hospitalityGlassGeo = useMemo(() => createHospitalitySuiteGlassGeometry(), []);
  const fasciaRibbonGeo = useMemo(() => createFasciaRibbonGeometry(), []);
  const catwalkBeamGeo = useMemo(() => createCatwalkBeamGeometry(), []);
  const catwalkLedGeo = useMemo(() => createCatwalkLedStripGeometry(), []);
  const roofTrussMatrices = useMemo(() => buildRoofTrussMatrices(), []);
  const grassTuftGeo = useMemo(() => createGrassTuftGeometry(), []);

  const grassUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWetness: { value: 0.18 },
      uFocusCenter: { value: new THREE.Vector3(0, 0, 0) },
      uKeyLightDir: { value: new THREE.Vector3(-22, 36, -18).normalize() },
      uFillLightDir: { value: new THREE.Vector3(28, 30, 24).normalize() },
      uFogColor: { value: new THREE.Color('#060b16') },
      uFogDensity: { value: 0.0036 },
      uFadeNear: { value: 22.0 },
      uFadeFar: { value: 58.0 },
    }),
    []
  );

  const grassMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: GRASS_TUFT_VERTEX_SHADER,
      fragmentShader: GRASS_TUFT_FRAGMENT_SHADER,
      uniforms: grassUniforms,
      side: THREE.DoubleSide,
      toneMapped: true,
    });
  }, [grassUniforms]);

  useEffect(() => {
    grassUniforms.uWetness.value = isDrizzle ? 1.0 : isMist ? 0.45 : 0.18;
    grassUniforms.uFogColor.value.set(isMist ? '#081120' : '#060b16');
    grassUniforms.uFogDensity.value = isMist ? 0.0062 : isDrizzle ? 0.0046 : 0.0036;
  }, [grassUniforms, isDrizzle, isMist]);

  // Segmented triangular cloth corner flag geometries (4 independent buffers)
  const cornerFlagBuffers = useMemo<CornerFlagBufferData[]>(
    () => [0, 1, 2, 3].map(() => createCornerFlagBuffer()),
    []
  );

  const jumbotronStatus: JumbotronStatus = stadiumVerdict
    ? stadiumVerdict.status
    : 'VAR_CHECKING';
  const jumbotronHeadline = stadiumVerdict
    ? stadiumVerdict.headline
    : incident.onFieldCall.decision;
  const statusAccentHex = getStatusAccentHex(jumbotronStatus);
  const catwalkLedHex = stadiumVerdict ? statusAccentHex : '#38bdf8';

  const jumbotronTexture = useMemo(
    () =>
      createJumbotronTexture(
        incident.homeTeam.code,
        incident.awayTeam.code,
        incident.homeTeam.score,
        incident.awayTeam.score,
        incident.minute,
        jumbotronStatus,
        jumbotronHeadline,
        incident.homeTeam.kit.primary,
        incident.awayTeam.kit.primary
      ),
    [
      incident.homeTeam.code,
      incident.awayTeam.code,
      incident.homeTeam.score,
      incident.awayTeam.score,
      incident.minute,
      jumbotronStatus,
      jumbotronHeadline,
      incident.homeTeam.kit.primary,
      incident.awayTeam.kit.primary,
    ]
  );

  const rraMonitorTexture = useMemo(
    () =>
      createRraMonitorTexture(
        jumbotronStatus,
        incident.homeTeam.code,
        incident.awayTeam.code
      ),
    [jumbotronStatus, incident.homeTeam.code, incident.awayTeam.code]
  );

  const trussRef = useRef<THREE.InstancedMesh>(null);
  const crowdTorsoRef = useRef<THREE.InstancedMesh>(null);
  const crowdHeadRef = useRef<THREE.InstancedMesh>(null);
  const crowdArmsRef = useRef<THREE.InstancedMesh>(null);
  const emptySeatsRef = useRef<THREE.InstancedMesh>(null);
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const flagRefs = useRef<Array<THREE.Group | null>>([]);
  const flagPoleRefs = useRef<Array<THREE.Group | null>>([]);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);

  // Smooth crowd excitement envelope state (zero allocations in useFrame)
  const crowdExcitementRef = useRef(0.12);
  const crowdVerdictPulseRef = useRef(0);
  const envAnimAccumRef = useRef(0.05);

  // Multi-part spectator geometries & shared GPU shader materials
  const crowdTorsoGeo = useMemo(() => createSpectatorTorsoGeometry(), []);
  const crowdHeadGeo = useMemo(() => createSpectatorHeadGeometry(), []);
  const crowdArmsGeo = useMemo(() => createSpectatorArmsGeometry(), []);
  const emptySeatGeo = useMemo(() => createEmptySeatGeometry(), []);

  const crowdBaseUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uCrowdExcitement: { value: 0.12 },
      uBallPos: { value: new THREE.Vector3(0, 0, 0) },
      uBallBoxFactor: { value: 0 },
      uVerdictPulse: { value: 0 },
      uKeyLightDir: { value: new THREE.Vector3(-22, 36, -18).normalize() },
      uFillLightDir: { value: new THREE.Vector3(28, 30, 24).normalize() },
      uFogColor: { value: new THREE.Color('#060b16') },
      uFogDensity: { value: 0.0036 },
    }),
    []
  );

  const crowdTorsoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CROWD_VERTEX_SHADER,
        fragmentShader: CROWD_FRAGMENT_SHADER,
        uniforms: { ...crowdBaseUniforms, uPartType: { value: 0.0 } },
        toneMapped: true,
      }),
    [crowdBaseUniforms]
  );

  const crowdHeadMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CROWD_VERTEX_SHADER,
        fragmentShader: CROWD_FRAGMENT_SHADER,
        uniforms: { ...crowdBaseUniforms, uPartType: { value: 1.0 } },
        toneMapped: true,
      }),
    [crowdBaseUniforms]
  );

  const crowdArmsMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CROWD_VERTEX_SHADER,
        fragmentShader: CROWD_FRAGMENT_SHADER,
        uniforms: { ...crowdBaseUniforms, uPartType: { value: 2.0 } },
        toneMapped: true,
      }),
    [crowdBaseUniforms]
  );

  useEffect(() => {
    crowdBaseUniforms.uFogColor.value.set(isMist ? '#081120' : '#060b16');
    crowdBaseUniforms.uFogDensity.value = isMist ? 0.0062 : isDrizzle ? 0.0046 : 0.0036;
  }, [crowdBaseUniforms, isMist, isDrizzle]);

  const [fx, , fz] = incident.focusCenter;
  const keyLightTarget = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    keyLightTarget.position.set(fx, 0, fz);
    keyLightTarget.updateMatrixWorld();
    if (keyLightRef.current) {
      keyLightRef.current.target = keyLightTarget;
    }
  }, [fx, fz, keyLightTarget]);

  // Populate static structural roof trusses & perimeter cantilevers
  useEffect(() => {
    const mesh = trussRef.current;
    if (!mesh) return;
    for (let i = 0; i < roofTrussMatrices.length; i++) {
      mesh.setMatrixAt(i, roofTrussMatrices[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [roofTrussMatrices]);

  // Populate 16,000 curved multi-blade grass tufts (48,000 blades) concentrated in action zone & penalty boxes
  useEffect(() => {
    const mesh = grassRef.current;
    if (!mesh) return;

    grassUniforms.uFocusCenter.value.set(fx, 0, fz);

    const rng = seededRandom(Math.round((fx + 60) * 131 + (fz + 40) * 977));
    const dummy = new THREE.Object3D();
    const tuftDataArray = new Float32Array(GRASS_TUFT_COUNT * 4);
    const tuftTintArray = new Float32Array(GRASS_TUFT_COUNT * 3);

    const activeBoxSide = fx >= 0 ? 1 : -1;
    let placed = 0;
    let attempts = 0;
    const maxAttempts = GRASS_TUFT_COUNT * 4;

    let lastGx = fx;
    let lastGz = fz;
    let hasAnchor = false;

    while (placed < GRASS_TUFT_COUNT && attempts < maxAttempts) {
      attempts++;
      const zonePick = rng();
      let gx = 0;
      let gz = 0;

      if (hasAnchor && rng() < 0.32) {
        // Organic micro-clumping: cluster companion tufts tightly around neighbors
        const cr = 0.04 + rng() * 0.28;
        const ca = rng() * Math.PI * 2;
        gx = lastGx + Math.cos(ca) * cr;
        gz = lastGz + Math.sin(ca) * cr;
        hasAnchor = false;
      } else if (zonePick < 0.34) {
        // Ultra-dense inner action carpet for close-up offside & tackle replays
        const r = Math.pow(rng(), 0.72) * 8.5;
        const a = rng() * Math.PI * 2;
        gx = fx + Math.cos(a) * r;
        gz = fz + Math.sin(a) * r;
        hasAnchor = true;
      } else if (zonePick < 0.62) {
        // Wide focusCenter ring
        const r = 4.0 + Math.pow(rng(), 0.85) * 14.5;
        const a = rng() * Math.PI * 2;
        gx = fx + Math.cos(a) * r;
        gz = fz + Math.sin(a) * r;
        hasAnchor = true;
      } else if (zonePick < 0.84) {
        // Active penalty box & 6-yard box concentration
        gx = activeBoxSide * (35.4 + rng() * 17.0);
        gz = (rng() - 0.5) * 40.4;
        hasAnchor = true;
      } else if (zonePick < 0.92) {
        // Opposite penalty box accent
        gx = -activeBoxSide * (35.8 + rng() * 16.5);
        gz = (rng() - 0.5) * 39.0;
        hasAnchor = false;
      } else {
        // Wider pitch scatter fading smoothly into PBR mowing plane
        gx = (rng() - 0.5) * 102;
        gz = (rng() - 0.5) * 65;
        hasAnchor = false;
      }

      if (Math.abs(gx) > PITCH.HALF_LENGTH - 0.25 || Math.abs(gz) > PITCH.HALF_WIDTH - 0.25) {
        hasAnchor = false;
        continue;
      }
      if (isNearPitchWhiteLine(gx, gz)) {
        hasAnchor = false;
        continue;
      }

      const wear = sampleGrassWearAt(gx, gz);
      // Thin out lush blades inside heavily muddied goalmouth spots
      if (wear > 0.68 && rng() < (wear - 0.4) * 0.85) continue;

      lastGx = gx;
      lastGz = gz;

      const xNorm = (gx + PITCH.HALF_LENGTH) / PITCH.LENGTH;
      const xBand = Math.floor(xNorm * 20) % 2;

      const hScale = (0.74 + rng() * 0.56) * (1 - wear * 0.45);
      const wScale = 0.86 + rng() * 0.48;
      const yaw = rng() * Math.PI * 2;
      const lean = (rng() - 0.5) * 0.24;

      dummy.position.set(gx, 0.0, gz);
      dummy.rotation.set(lean, yaw, lean * 0.5);
      dummy.scale.set(wScale, 1, wScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);

      const dIdx = placed * 4;
      tuftDataArray[dIdx + 0] = xBand;
      tuftDataArray[dIdx + 1] = wear;
      tuftDataArray[dIdx + 2] = rng() * Math.PI * 2;
      tuftDataArray[dIdx + 3] = hScale;

      const tIdx = placed * 3;
      const brightness = 0.88 + rng() * 0.24;
      const warmShift = (rng() - 0.46) * 0.16;
      tuftTintArray[tIdx + 0] = brightness * (1 + warmShift * 0.85);
      tuftTintArray[tIdx + 1] = brightness * (1 + warmShift * 0.22);
      tuftTintArray[tIdx + 2] = brightness * (1 - warmShift * 0.52);

      placed++;
    }

    grassTuftGeo.setAttribute(
      'aTuftData',
      new THREE.InstancedBufferAttribute(tuftDataArray, 4)
    );
    grassTuftGeo.setAttribute(
      'aTuftTint',
      new THREE.InstancedBufferAttribute(tuftTintArray, 3)
    );

    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
  }, [fx, fz, grassTuftGeo, grassUniforms]);

  // Deterministic ~3,800 multi-part spectator crowd with stair aisles, home/away segregation & empty seats
  const { crowdSeats, emptySeats } = useMemo<{
    crowdSeats: CrowdSeat[];
    emptySeats: EmptySeat[];
  }>(() => {
    const rng = seededRandom(40219);
    const seats: CrowdSeat[] = [];
    const empties: EmptySeat[] = [];

    const homePrimary = new THREE.Color(incident.homeTeam.kit.primary);
    const homeSecondary = new THREE.Color(incident.homeTeam.kit.secondary);
    const awayPrimary = new THREE.Color(incident.awayTeam.kit.primary);
    const awaySecondary = new THREE.Color(incident.awayTeam.kit.secondary);

    const muteClubColor = (c: THREE.Color, satScale = 0.68, lightScale = 0.86): THREE.Color => {
      const out = c.clone();
      const hsl = { h: 0, s: 0, l: 0 };
      out.getHSL(hsl);
      out.setHSL(hsl.h, Math.min(0.62, hsl.s * satScale), Math.max(0.08, Math.min(0.68, hsl.l * lightScale)));
      return out;
    };

    const homePrimaryMuted = muteClubColor(homePrimary, 0.72, 0.86);
    const homeSecondaryMuted = muteClubColor(homeSecondary, 0.64, 0.8);
    const awayPrimaryMuted = muteClubColor(awayPrimary, 0.72, 0.86);
    const awaySecondaryMuted = muteClubColor(awaySecondary, 0.64, 0.8);

    const neutralJackets = [
      new THREE.Color('#161e2c'), // dark navy parka
      new THREE.Color('#262f3b'), // charcoal wool coat
      new THREE.Color('#0d121a'), // black winter jacket
      new THREE.Color('#39434f'), // muted slate grey
      new THREE.Color('#252f28'), // dark olive jacket
      new THREE.Color('#38282b'), // muted burgundy-brown coat
      new THREE.Color('#2d2520'), // dark espresso parka
      new THREE.Color('#1d242e'), // midnight puffa
    ];
    const headTones = [
      new THREE.Color('#d2aa8b'),
      new THREE.Color('#ba8e6b'),
      new THREE.Color('#916847'),
      new THREE.Color('#664530'),
      new THREE.Color('#0f141c'), // dark beanie/cap
      new THREE.Color('#29323e'), // grey beanie
      new THREE.Color('#1f2622'), // dark olive cap
    ];
    const hiVisYellow = new THREE.Color('#a68b24');

    const pickTorsoColor = (isAwaySection: boolean, isScarfOrSteward: number): THREE.Color => {
      if (isScarfOrSteward === 2) return hiVisYellow.clone();
      const r = rng();
      // ~50% dark winter outerwear, ~50% muted segregated club colors
      if (isAwaySection) {
        if (r < 0.34) return awayPrimaryMuted.clone().offsetHSL(0, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.08);
        if (r < 0.46) return awaySecondaryMuted.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.06);
        if (r < 0.51) return awayPrimaryMuted.clone().lerp(awaySecondaryMuted, 0.45);
        return neutralJackets[Math.floor(rng() * neutralJackets.length)].clone().offsetHSL(0, 0, (rng() - 0.5) * 0.04);
      }
      if (r < 0.31) return homePrimaryMuted.clone().offsetHSL(0, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.08);
      if (r < 0.43) return homeSecondaryMuted.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.06);
      if (r < 0.50) return homePrimaryMuted.clone().lerp(homeSecondaryMuted, 0.45); // scarf blend
      return neutralJackets[Math.floor(rng() * neutralJackets.length)].clone().offsetHSL(0, 0, (rng() - 0.5) * 0.04);
    };

    const pickHeadColor = (isAwaySection: boolean): THREE.Color => {
      if (rng() < 0.14) {
        return isAwaySection
          ? awayPrimaryMuted.clone().multiplyScalar(0.72)
          : homePrimaryMuted.clone().multiplyScalar(0.72);
      }
      return headTones[Math.floor(rng() * headTones.length)].clone();
    };

    const pickEmptySeatColor = (isAwaySection: boolean): THREE.Color => {
      const base = isAwaySection ? awayPrimaryMuted : homePrimaryMuted;
      return base.clone().lerp(new THREE.Color('#131b26'), 0.58);
    };

    const lowerStepY = (row: number) => 2.15 + (row + 1) * 0.76;
    const lowerStepD = (row: number) => 0.95 + row * 1.1;
    const upperStepY = (row: number) => 11.25 + (row + 1) * 1.0;
    const upperStepD = (row: number) => 11.4 + row * 1.2;

    const pushSeatOrEmpty = (
      x: number,
      baseY: number,
      z: number,
      rotY: number,
      isAway: boolean,
      isAisle: boolean,
      isLowerFrontRow: boolean
    ) => {
      if (isAisle) return;
      if (rng() < 0.07) {
        empties.push({
          x,
          baseY,
          z,
          rotY,
          color: pickEmptySeatColor(isAway),
        });
        return;
      }
      const isSteward = isLowerFrontRow && rng() < 0.06;
      seats.push({
        x,
        baseY,
        z,
        rotY: rotY + (rng() - 0.5) * 0.22,
        scaleX: 0.84 + rng() * 0.3,
        scaleY: 0.86 + rng() * 0.28,
        phase: rng() * Math.PI * 2,
        speed: 1.1 + rng() * 1.4,
        cheerWeight: isAway ? 0.55 + rng() * 0.45 : 0.35 + rng() * 0.65,
        armsBias: rng() < 0.22 ? 0.55 : rng() * 0.28,
        color: pickTorsoColor(isAway, isSteward ? 2 : 0),
        headColor: pickHeadColor(isAway),
      });
    };

    // 1. North & South Straight Stands
    for (const sideZ of [-1, 1] as const) {
      const cols = 52;
      for (let tier = 0; tier < 2; tier++) {
        const rows = 8;
        for (let r = 0; r < rows; r++) {
          const yBase = tier === 0 ? lowerStepY(r) : upperStepY(r);
          const zBase =
            sideZ * (BOWL_CORNER_Z + BOWL_INNER_RADIUS + (tier === 0 ? lowerStepD(r) : upperStepD(r)));
          for (let c = 0; c < cols; c++) {
            const isAisle = c === 10 || c === 21 || c === 31 || c === 42;
            const x =
              -BOWL_CORNER_X +
              1.0 +
              (c / (cols - 1)) * (BOWL_CORNER_X * 2 - 2.0) +
              (rng() - 0.5) * 0.28;
            const isAway = sideZ === 1 && x > 22;
            pushSeatOrEmpty(
              x,
              yBase,
              zBase + (rng() - 0.5) * 0.16,
              sideZ === -1 ? 0 : Math.PI,
              isAway,
              isAisle,
              tier === 0 && r === 0
            );
          }
        }
      }
    }

    // 2. East (Away End) & West (Home End) Straight Stands
    for (const sideX of [-1, 1] as const) {
      const cols = 30;
      for (let tier = 0; tier < 2; tier++) {
        const rows = 8;
        for (let r = 0; r < rows; r++) {
          const yBase = tier === 0 ? lowerStepY(r) : upperStepY(r);
          const xBase =
            sideX * (BOWL_CORNER_X + BOWL_INNER_RADIUS + (tier === 0 ? lowerStepD(r) : upperStepD(r)));
          for (let c = 0; c < cols; c++) {
            const isAisle = c === 9 || c === 20;
            const z =
              -BOWL_CORNER_Z +
              1.0 +
              (c / (cols - 1)) * (BOWL_CORNER_Z * 2 - 2.0) +
              (rng() - 0.5) * 0.28;
            const isAway = sideX === 1;
            pushSeatOrEmpty(
              xBase + (rng() - 0.5) * 0.16,
              yBase,
              z,
              sideX === -1 ? Math.PI * 0.5 : -Math.PI * 0.5,
              isAway,
              isAisle,
              tier === 0 && r === 0
            );
          }
        }
      }
    }

    // 3. 4 Curved Corner Bowl Quadrants
    const cornerSpecs = [
      { cx: BOWL_CORNER_X, cz: BOWL_CORNER_Z, thetaStart: 0, isAway: true },
      { cx: -BOWL_CORNER_X, cz: BOWL_CORNER_Z, thetaStart: Math.PI * 0.5, isAway: false },
      { cx: -BOWL_CORNER_X, cz: -BOWL_CORNER_Z, thetaStart: Math.PI, isAway: false },
      { cx: BOWL_CORNER_X, cz: -BOWL_CORNER_Z, thetaStart: Math.PI * 1.5, isAway: true },
    ];

    for (const cSpec of cornerSpecs) {
      for (let tier = 0; tier < 2; tier++) {
        const rows = 8;
        const arcCols = tier === 0 ? 13 : 17;
        for (let r = 0; r < rows; r++) {
          const yBase = tier === 0 ? lowerStepY(r) : upperStepY(r);
          const rad = BOWL_INNER_RADIUS + (tier === 0 ? lowerStepD(r) : upperStepD(r));
          for (let c = 0; c < arcCols; c++) {
            const isAisle = c === Math.floor(arcCols / 2);
            const frac = (c + 0.5) / arcCols;
            const th = cSpec.thetaStart + frac * (Math.PI * 0.5) + (rng() - 0.5) * 0.022;
            const sx = cSpec.cx + rad * Math.cos(th);
            const sz = cSpec.cz + rad * Math.sin(th);
            pushSeatOrEmpty(
              sx,
              yBase,
              sz,
              Math.atan2(-Math.cos(th), -Math.sin(th)),
              cSpec.isAway && frac < 0.68,
              isAisle,
              tier === 0 && r === 0
            );
          }
        }
      }
    }

    return { crowdSeats: seats, emptySeats: empties };
  }, [
    incident.homeTeam.kit.primary,
    incident.homeTeam.kit.secondary,
    incident.awayTeam.kit.primary,
    incident.awayTeam.kit.secondary,
  ]);

  // Populate multi-part InstancedMeshes + GPU vertex shader attributes on mount/team change
  useEffect(() => {
    const torsoMesh = crowdTorsoRef.current;
    const headMesh = crowdHeadRef.current;
    const armsMesh = crowdArmsRef.current;
    const emptyMesh = emptySeatsRef.current;
    if (!torsoMesh || !headMesh || !armsMesh) return;

    const count = crowdSeats.length;
    const dummy = new THREE.Object3D();
    const metaArray = new Float32Array(count * 4);
    const torsoColorArray = new Float32Array(count * 3);
    const headColorArray = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const s = crowdSeats[i];
      dummy.position.set(s.x, s.baseY, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scaleX, s.scaleY, s.scaleX);
      dummy.updateMatrix();

      torsoMesh.setMatrixAt(i, dummy.matrix);
      headMesh.setMatrixAt(i, dummy.matrix);
      armsMesh.setMatrixAt(i, dummy.matrix);

      const mIdx = i * 4;
      metaArray[mIdx + 0] = s.phase;
      metaArray[mIdx + 1] = s.speed;
      metaArray[mIdx + 2] = s.cheerWeight;
      metaArray[mIdx + 3] = s.armsBias;

      const cIdx = i * 3;
      torsoColorArray[cIdx + 0] = s.color.r;
      torsoColorArray[cIdx + 1] = s.color.g;
      torsoColorArray[cIdx + 2] = s.color.b;

      headColorArray[cIdx + 0] = s.headColor.r;
      headColorArray[cIdx + 1] = s.headColor.g;
      headColorArray[cIdx + 2] = s.headColor.b;
    }

    const metaAttr = new THREE.InstancedBufferAttribute(metaArray, 4);
    const torsoColAttr = new THREE.InstancedBufferAttribute(torsoColorArray, 3);
    const headColAttr = new THREE.InstancedBufferAttribute(headColorArray, 3);

    crowdTorsoGeo.setAttribute('aSeatMeta', metaAttr);
    crowdTorsoGeo.setAttribute('aPartColor', torsoColAttr);
    crowdHeadGeo.setAttribute('aSeatMeta', metaAttr);
    crowdHeadGeo.setAttribute('aPartColor', headColAttr);
    crowdArmsGeo.setAttribute('aSeatMeta', metaAttr);
    crowdArmsGeo.setAttribute('aPartColor', torsoColAttr);

    torsoMesh.count = count;
    headMesh.count = count;
    armsMesh.count = count;
    torsoMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    armsMesh.instanceMatrix.needsUpdate = true;

    if (emptyMesh) {
      for (let i = 0; i < emptySeats.length; i++) {
        const e = emptySeats[i];
        dummy.position.set(e.x, e.baseY, e.z);
        dummy.rotation.set(0, e.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        emptyMesh.setMatrixAt(i, dummy.matrix);
        emptyMesh.setColorAt(i, e.color);
      }
      emptyMesh.count = emptySeats.length;
      emptyMesh.instanceMatrix.needsUpdate = true;
      if (emptyMesh.instanceColor) emptyMesh.instanceColor.needsUpdate = true;
    }
  }, [crowdSeats, emptySeats, crowdTorsoGeo, crowdHeadGeo, crowdArmsGeo]);

  // ~148 Camera Flashes distributed across all 4 straight stands + 4 corner quadrants
  const flashNodes = useMemo<FlashNode[]>(() => {
    const rng = seededRandom(99213);
    const nodes: FlashNode[] = [];
    for (let i = 0; i < FLASH_COUNT; i++) {
      const section = i % 8; // 0..3 straight stands, 4..7 corner quadrants
      const tier = rng() < 0.52 ? 0 : 1;
      const d = tier === 0 ? 1.5 + rng() * 8.2 : 12.0 + rng() * 8.5;
      const y = tier === 0 ? 3.0 + (d / 9.7) * 5.6 : 12.2 + ((d - 12.0) / 8.5) * 7.5;
      let x = 0;
      let z = 0;

      if (section === 0 || section === 1) {
        const sideZ = section === 0 ? -1 : 1;
        x = (rng() - 0.5) * (BOWL_CORNER_X * 1.9);
        z = sideZ * (BOWL_CORNER_Z + BOWL_INNER_RADIUS + d);
      } else if (section === 2 || section === 3) {
        const sideX = section === 2 ? -1 : 1;
        z = (rng() - 0.5) * (BOWL_CORNER_Z * 1.9);
        x = sideX * (BOWL_CORNER_X + BOWL_INNER_RADIUS + d);
      } else {
        const cIdx = section - 4;
        const cx = cIdx === 0 || cIdx === 3 ? BOWL_CORNER_X : -BOWL_CORNER_X;
        const cz = cIdx < 2 ? BOWL_CORNER_Z : -BOWL_CORNER_Z;
        const th = cIdx * Math.PI * 0.5 + (0.1 + rng() * 0.8) * (Math.PI * 0.5);
        const rad = BOWL_INNER_RADIUS + d;
        x = cx + rad * Math.cos(th);
        z = cz + rad * Math.sin(th);
      }

      nodes.push({
        x,
        y,
        z,
        phase: rng() * 100,
        period: 5.5 + rng() * 7.5,
        burstPeriod: 0.48 + rng() * 0.72,
      });
    }
    return nodes;
  }, []);

  const flashGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(FLASH_COUNT * 3);
    const colors = new Float32Array(FLASH_COUNT * 3);

    for (let i = 0; i < FLASH_COUNT; i++) {
      const n = flashNodes[i];
      positions[i * 3] = n.x;
      positions[i * 3 + 1] = n.y;
      positions[i * 3 + 2] = n.z;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [flashNodes]);

  useEffect(() => {
    return () => {
      grassMaterial.dispose();
      crowdTorsoGeo.dispose();
      crowdHeadGeo.dispose();
      crowdArmsGeo.dispose();
      emptySeatGeo.dispose();
      crowdTorsoMat.dispose();
      crowdHeadMat.dispose();
      crowdArmsMat.dispose();
      bowlConcreteGeo.dispose();
      roofCanopyGeo.dispose();
      roofPolyLipGeo.dispose();
      hospitalitySuiteGeo.dispose();
      hospitalityGlassGeo.dispose();
      fasciaRibbonGeo.dispose();
      catwalkBeamGeo.dispose();
      catwalkLedGeo.dispose();
      grassTuftGeo.dispose();
      skyDomeGeo.dispose();
      skyDomeMat.dispose();
      flashGeo.dispose();
      for (const buf of cornerFlagBuffers) {
        buf.geometry.dispose();
      }
    };
  }, [
    grassMaterial,
    crowdTorsoGeo,
    crowdHeadGeo,
    crowdArmsGeo,
    emptySeatGeo,
    crowdTorsoMat,
    crowdHeadMat,
    crowdArmsMat,
    bowlConcreteGeo,
    roofCanopyGeo,
    roofPolyLipGeo,
    hospitalitySuiteGeo,
    hospitalityGlassGeo,
    fasciaRibbonGeo,
    catwalkBeamGeo,
    catwalkLedGeo,
    grassTuftGeo,
    skyDomeGeo,
    skyDomeMat,
    flashGeo,
    cornerFlagBuffers,
  ]);

  const eventTimes = useMemo(() => {
    const fps = incident.fps || 50;
    const goalTimes: number[] = [];
    const flashTimes: number[] = [];
    for (let i = 0; i < timelineEvents.length; i++) {
      const ev = timelineEvents[i];
      const tSec = ev.frame / fps;
      if (ev.type === 'goal') {
        goalTimes.push(tSec);
        flashTimes.push(tSec);
      } else if (ev.type === 'impact') {
        flashTimes.push(tSec);
      }
    }
    return { goalTimes, flashTimes };
  }, [incident.fps, timelineEvents]);

  // Animate crowd bounce, cloth corner flags, grass wind uniform & stadium camera flashes
  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const pbTime = playbackRef?.current.timeSec ?? -1;
    const isPlaying = playbackRef?.current.isPlaying ?? false;

    grassUniforms.uTime.value = t;
    skyDomeUniforms.uTime.value = t;

    let nearGoal = false;
    let nearFlashEvent = false;
    if (pbTime >= 0) {
      for (let i = 0; i < eventTimes.goalTimes.length; i++) {
        const diff = pbTime - eventTimes.goalTimes[i];
        if (diff >= -0.15 && diff <= 2.2) {
          nearGoal = true;
          break;
        }
      }
      if (isPlaying) {
        for (let i = 0; i < eventTimes.flashTimes.length; i++) {
          const diff = pbTime - eventTimes.flashTimes[i];
          if (diff >= -0.1 && diff <= 1.2) {
            nearFlashEvent = true;
            break;
          }
        }
      }
    }

    let verdictAgeSec = 999;
    if (stadiumVerdict) {
      verdictAgeSec = Math.max(0, (performance.now() - stadiumVerdict.triggeredAtMs) / 1000);
    }

    let targetExcitement = 0.12;
    let targetVerdictPulse = 0.0;
    let ballBoxFactor = 0.0;

    if (pbTime >= 0 && incident.ballKeyframes.length > 0) {
      const ball = evaluateBallState(incident.ballKeyframes, pbTime);
      const bx = ball.pos[0];
      const by = ball.pos[1];
      const bz = ball.pos[2];
      crowdBaseUniforms.uBallPos.value.set(bx, by, bz);

      // Smooth anticipation ramp as the ball enters either final third / penalty box
      const absX = Math.abs(bx);
      if (absX > 26 && Math.abs(bz) < 28) {
        ballBoxFactor = THREE.MathUtils.clamp((absX - 26) / 20, 0, 1);
      }
    } else {
      crowdBaseUniforms.uBallPos.value.set(fx, 0, fz);
    }

    if (nearGoal) {
      targetExcitement = 0.85;
    } else if (ballBoxFactor > 0.1) {
      targetExcitement = Math.max(targetExcitement, 0.2 + ballBoxFactor * 0.45);
    }

    if (stadiumVerdict) {
      if (stadiumVerdict.isPositiveCall) {
        targetExcitement = 1.0;
        targetVerdictPulse = verdictAgeSec < 4.5 ? Math.max(0.35, 1.0 - verdictAgeSec / 4.5) : 0.35;
      } else {
        targetExcitement = 0.52;
        targetVerdictPulse = verdictAgeSec < 3.5 ? Math.max(0.15, 0.6 - verdictAgeSec / 6.0) : 0.15;
      }
    }

    const damp = 1 - Math.exp(-dt * 4.5);
    crowdExcitementRef.current += (targetExcitement - crowdExcitementRef.current) * damp;
    crowdVerdictPulseRef.current += (targetVerdictPulse - crowdVerdictPulseRef.current) * damp;

    // Upload GPU crowd uniforms (zero CPU matrix loop over 3,800+ spectators)
    crowdBaseUniforms.uTime.value = t;
    crowdBaseUniforms.uCrowdExcitement.value = crowdExcitementRef.current;
    crowdBaseUniforms.uBallBoxFactor.value = ballBoxFactor;
    crowdBaseUniforms.uVerdictPulse.value = crowdVerdictPulseRef.current;

    // Upload distant corner flag geometry updates at ~24Hz to save CPU/GPU upload bandwidth
    envAnimAccumRef.current += dt;
    const shouldUploadEnvAnim = envAnimAccumRef.current >= 0.041;
    if (shouldUploadEnvAnim) {
      envAnimAccumRef.current = 0;
    }

    // Segmented Triangular Cloth Corner Flags & Gently Flexing Fiberglass Poles
    if (shouldUploadEnvAnim) {
      for (let i = 0; i < cornerFlagBuffers.length; i++) {
        const poleGroup = flagPoleRefs.current[i];
        if (poleGroup) {
          poleGroup.rotation.z = Math.sin(t * 2.4 + i * 1.3) * 0.022 + 0.018;
          poleGroup.rotation.x = Math.cos(t * 1.9 + i * 0.8) * 0.014;
        }
        const flagMesh = flagRefs.current[i];
        if (flagMesh) {
          flagMesh.rotation.y = Math.sin(t * 2.0 + i * 1.4) * 0.24 + 0.36;
        }
        const buf = cornerFlagBuffers[i];
        const posAttr = buf.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const bX = buf.baseX;
        const bY = buf.baseY;
        const uArr = buf.uFactor;
        const count = posAttr.count;

        for (let v = 0; v < count; v++) {
          const vx = bX[v];
          const vy = bY[v];
          const u = uArr[v];
          const env = u * u * 0.072 + u * 0.018;
          const w1 = Math.sin(t * 7.4 - u * 5.6 + vy * 3.8 + i * 1.7);
          const w2 = Math.sin(t * 12.1 - u * 9.0 - vy * 2.4 + i * 0.9) * 0.34;
          const zDisp = (w1 + w2) * env;
          const xPull = -u * u * 0.022 * (0.5 + 0.5 * Math.cos(t * 6.8 + i));
          const yDrop = -u * 0.018 + Math.sin(t * 5.2 - u * 4.4 + i) * u * 0.012;
          arr[v * 3] = vx + xPull;
          arr[v * 3 + 1] = vy + yDrop;
          arr[v * 3 + 2] = zDisp;
        }
        posAttr.needsUpdate = true;
        buf.geometry.computeVertexNormals();
      }
    }

    // Camera Flashes in Stands
    const verdictBurst = stadiumVerdict !== null && verdictAgeSec <= 2.5;
    const isBurst = verdictBurst || nearFlashEvent;
    const colorAttr = flashGeo.attributes.color as THREE.BufferAttribute;
    const colorArr = colorAttr.array as Float32Array;

    for (let i = 0; i < FLASH_COUNT; i++) {
      const n = flashNodes[i];
      const period = isBurst ? n.burstPeriod : n.period;
      const pulseWindow = isBurst ? 0.14 : 0.095;
      const localCycle = (t + n.phase) % period;
      let brightness = 0;

      if (localCycle < pulseWindow) {
        const p = localCycle / pulseWindow;
        brightness = Math.sin(p * Math.PI) * (isBurst ? 3.2 : 1.7);
      }

      const idx = i * 3;
      colorArr[idx] = brightness * 0.92;
      colorArr[idx + 1] = brightness * 0.97;
      colorArr[idx + 2] = brightness * 1.05;
    }
    colorAttr.needsUpdate = true;
  });

  const corners: Array<[number, number]> = [
    [-PITCH.HALF_LENGTH, -PITCH.HALF_WIDTH],
    [PITCH.HALF_LENGTH, -PITCH.HALF_WIDTH],
    [PITCH.HALF_LENGTH, PITCH.HALF_WIDTH],
    [-PITCH.HALF_LENGTH, PITCH.HALF_WIDTH],
  ];

  // Positioned cleanly behind the 4 corner bowl roofs
  const floodlightPositions: Array<[number, number, number]> = [
    [-75, 0, -55],
    [75, 0, -55],
    [75, 0, 55],
    [-75, 0, 55],
  ];

  const rraPosX = Math.min(34, Math.max(-34, fx));

  return (
    <group name="stadium_environment">
      {/* Atmospheric Night/Dusk Sky Dome with City Glow & Drifting Clouds */}
      <mesh geometry={skyDomeGeo} material={skyDomeMat} />

      {/* Stadium Broadcast Lighting (Calibrated Key / Fill / Rim Contrast) */}
      <ambientLight intensity={isMist ? 0.30 : isDrizzle ? 0.28 : 0.26} color="#9ab6e0" />
      <hemisphereLight args={['#b8d4ff', '#24331d', isMist ? 0.56 : 0.50]} />

      {/* Primary Shadow-Casting Key Floodlight Tightly Focused on Incident Zone */}
      <primitive object={keyLightTarget} />
      <directionalLight
        ref={keyLightRef}
        position={[fx - 22, 36, fz - 18]}
        intensity={isMist ? 2.05 : isDrizzle ? 1.95 : 2.38}
        color={isDrizzle ? '#eef5ff' : '#f6faff'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={8}
        shadow-camera-far={88}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.00022}
        shadow-normalBias={0.015}
        shadow-radius={2.4}
      />

      {/* Secondary Counter-Fill & Cool-Cyan Rim Backlight for TV Separation */}
      <directionalLight
        position={[fx + 28, 30, fz + 24]}
        intensity={isMist ? 0.85 : isDrizzle ? 0.82 : 0.76}
        color="#cfe3ff"
      />
      <directionalLight
        position={[fx - 12, 20, fz + 34]}
        intensity={isMist ? 0.52 : 0.58}
        color="#bae6fd"
      />

      {/* Outer Weathered Concrete Stadium Track & Textured Artificial Runoff Turf */}
      <mesh position={[0, -0.014, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[174, 134]} />
        <meshStandardMaterial
          map={concreteApronTex}
          color={isDrizzle ? '#c8d2dc' : '#dce2e8'}
          roughness={isDrizzle ? 0.56 : isMist ? 0.76 : 0.90}
          metalness={isDrizzle ? 0.12 : 0.05}
        />
      </mesh>
      <mesh position={[0, -0.006, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[124, 84]} />
        <meshStandardMaterial
          map={runoffTurfTex}
          roughnessMap={runoffRoughTex}
          color={isDrizzle ? '#ced8d0' : '#eef2ec'}
          roughness={isDrizzle ? 0.56 : isMist ? 0.76 : 0.92}
          metalness={isDrizzle ? 0.08 : 0.02}
        />
      </mesh>

      {/* Subtle Concrete Perimeter Edging Curb Framing Artificial Runoff Against Outer Track */}
      {([-42.08, 42.08] as const).map((cz) => (
        <mesh key={`curb_z_${cz}`} position={[0, 0.004, cz]} receiveShadow>
          <boxGeometry args={[124.4, 0.022, 0.18]} />
          <meshStandardMaterial color="#3c444c" roughness={0.86} metalness={0.08} />
        </mesh>
      ))}
      {([-62.08, 62.08] as const).map((cx) => (
        <mesh key={`curb_x_${cx}`} position={[cx, 0.004, 0]} receiveShadow>
          <boxGeometry args={[0.18, 0.022, 84.4]} />
          <meshStandardMaterial color="#3c444c" roughness={0.86} metalness={0.08} />
        </mesh>
      ))}

      {/* Recessed Concrete Drainage Channels & Slotted Cast-Iron Gutter Grates (All 4 Sides) */}
      {([-34.92, 34.92] as const).map((gz) => (
        <mesh
          key={`drain_z_${gz}`}
          position={[0, -0.002, gz]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[107.2, 0.36]} />
          <meshStandardMaterial
            map={drainageGrateXTex}
            roughness={isDrizzle ? 0.36 : 0.62}
            metalness={0.42}
          />
        </mesh>
      ))}
      {([-53.42, 53.42] as const).map((gx) => (
        <mesh
          key={`drain_x_${gx}`}
          position={[gx, -0.002, 0]}
          rotation={[-Math.PI * 0.5, 0, Math.PI * 0.5]}
          receiveShadow
        >
          <planeGeometry args={[70.2, 0.36]} />
          <meshStandardMaterial
            map={drainageGrateZTex}
            roughness={isDrizzle ? 0.36 : 0.62}
            metalness={0.42}
          />
        </mesh>
      ))}

      {/* Regulation 105m x 68m FIFA Pitch Plane at y = 0 with Dynamic Dew/Rain Wet Sheen */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[PITCH.LENGTH, PITCH.WIDTH]} />
        <meshPhysicalMaterial
          color={isDrizzle ? '#d5dfd8' : isMist ? '#e8ede9' : '#ffffff'}
          map={pitchDiffuse}
          normalMap={pitchNormal}
          normalScale={pitchNormalScale}
          roughnessMap={pitchRoughness}
          roughness={isDrizzle ? 0.54 : isMist ? 0.74 : 0.86}
          metalness={isDrizzle ? 0.08 : isMist ? 0.04 : 0.02}
          clearcoat={isDrizzle ? 0.4 : isMist ? 0.16 : 0.08}
          clearcoatRoughness={isDrizzle ? 0.24 : isMist ? 0.36 : 0.44}
        />
      </mesh>

      {/* 16,000 Instanced Curved 3D Grass Tufts (48,000 Blades, Custom ShaderMaterial) */}
      <instancedMesh
        ref={grassRef}
        args={[grassTuftGeo, grassMaterial, GRASS_TUFT_COUNT]}
        frustumCulled={false}
      />

      {/* Regulation Goals with Deformable Subdivided 3D Nets */}
      <GoalStructure
        side={-1}
        netTexture={netTexture}
        ballKeyframes={incident.ballKeyframes}
        playbackRef={playbackRef}
        weather={weather}
      />
      <GoalStructure
        side={1}
        netTexture={netTexture}
        ballKeyframes={incident.ballKeyframes}
        playbackRef={playbackRef}
        weather={weather}
      />

      {/* Detailed Corner Flags: Weighted Base Sleeve, Flexing Fiberglass Pole & Triangular Waving Cloth */}
      {corners.map(([cx, cz], idx) => {
        const flagColor = idx % 2 === 0 ? incident.homeTeam.kit.primary : '#ea580c';
        return (
          <group key={`corner_${idx}`} position={[cx, 0, cz]}>
            {/* Weighted Rubber Turf Ground Sleeve & Spring Cup Collar */}
            <mesh position={[0, 0.018, 0]} receiveShadow>
              <cylinderGeometry args={[0.068, 0.078, 0.036, 12]} />
              <meshStandardMaterial color="#181f27" roughness={0.86} metalness={0.08} />
            </mesh>
            <mesh position={[0, 0.056, 0]} castShadow>
              <cylinderGeometry args={[0.028, 0.038, 0.075, 10]} />
              <meshStandardMaterial color="#27313d" roughness={0.62} metalness={0.35} />
            </mesh>

            {/* Flexing Fiberglass Pole & Animated Triangular Cloth Pennant */}
            <group
              ref={(el) => {
                flagPoleRefs.current[idx] = el;
              }}
              position={[0, 0.05, 0]}
            >
              <mesh position={[0, 0.76, 0]} castShadow>
                <cylinderGeometry args={[0.016, 0.021, 1.52, 10]} />
                <meshStandardMaterial color="#ecc93a" roughness={0.36} metalness={0.08} />
              </mesh>
              {/* Pole top safety cap */}
              <mesh position={[0, 1.525, 0]}>
                <sphereGeometry args={[0.022, 8, 6]} />
                <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.25} />
              </mesh>
              {/* Flag group rotating gently around pole axis */}
              <group
                ref={(el) => {
                  flagRefs.current[idx] = el;
                }}
                position={[0, 1.36, 0]}
              >
                {/* Sewn hoist fabric sleeve gripping the pole */}
                <mesh>
                  <cylinderGeometry args={[0.023, 0.023, 0.3, 8]} />
                  <meshStandardMaterial color={flagColor} roughness={0.8} />
                </mesh>
                {/* Animated triangular waving cloth pennant pinned at x = 0 */}
                <mesh
                  geometry={cornerFlagBuffers[idx].geometry}
                  position={[0.014, 0, 0]}
                  castShadow
                >
                  <meshStandardMaterial
                    color={flagColor}
                    roughness={0.78}
                    metalness={0.02}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
            </group>
          </group>
        );
      })}

      {/* Pitchside Referee Review Area (RRA) Monitor & Stand at z = +35.3 */}
      <PitchsideRraMonitor
        position={[rraPosX, 0, 35.3]}
        texture={rraMonitorTexture}
        accentColor={statusAccentHex}
        isOfrActive={jumbotronStatus === 'OFR_REVIEW'}
      />

      {/* Far-Touchline Technical Areas, Team Dugouts & Central Players' Tunnel (z = -35.8..-39.5) */}
      <TeamDugoutAssembly
        centerX={-11.5}
        kit={incident.homeTeam.kit}
        label="home"
        technicalApronTex={technicalApronTex}
      />
      <TeamDugoutAssembly
        centerX={11.5}
        kit={incident.awayTeam.kit}
        label="away"
        technicalApronTex={technicalApronTex}
      />
      <PlayersTunnelPortal
        homeAccent={incident.homeTeam.kit.primary}
        statusAccent={statusAccentHex}
        concreteTex={archConcreteTex}
        concreteRoughTex={archConcreteRoughTex}
        concreteNormalTex={archConcreteNormalTex}
        sponsorWallTex={tunnelSponsorTex}
        headerSignTex={tunnelHeaderTex}
      />

      {/* Animated Scrolling Perimeter LED Ribbon Boards (North Split Around Technical & Tunnel Zone) */}
      {([-36.5, 36.5] as const).map((xSeg, idx) => (
        <ScrollingLedBoard
          key={`led_north_${idx}`}
          position={[xSeg, 0.52, -36.8]}
          width={36}
          height={1.04}
          repeatX={2}
          texture={ledTexture}
          verdictAccent={statusAccentHex}
          verdictActive={stadiumVerdict !== null}
        />
      ))}
      <ScrollingLedBoard
        position={[0, 0.52, 36.8]}
        rotationY={Math.PI}
        width={109}
        height={1.04}
        repeatX={5}
        texture={ledTexture}
        verdictAccent={statusAccentHex}
        verdictActive={stadiumVerdict !== null}
      />
      {([-57.8, 57.8] as const).map((xBoard, idx) => (
        <ScrollingLedBoard
          key={`led_goal_${idx}`}
          position={[xBoard, 0.46, 0]}
          rotationY={xBoard < 0 ? Math.PI * 0.5 : -Math.PI * 0.5}
          width={70}
          height={0.92}
          repeatX={3.5}
          texture={ledTexture}
          verdictAccent={statusAccentHex}
          verdictActive={stadiumVerdict !== null}
        />
      ))}

      {/* Matchday Stewards (Facing Crowd) & Goal-Line Photographers with Telephoto Lenses */}
      <PitchsidePersonnel />

      {/* Broadcast Pitchside Micro-Props (Coiled Cables, Field Mics, Corner Boxes & Behind-Board Gear) */}
      <PitchsideBroadcastProps />

      {/* Seamless 360-Degree Multi-Tiered Weathered Architectural Concrete Bowl */}
      <mesh geometry={bowlConcreteGeo} receiveShadow>
        <meshStandardMaterial
          map={archConcreteTex}
          roughnessMap={archConcreteRoughTex}
          normalMap={archConcreteNormalTex}
          normalScale={new THREE.Vector2(0.85, 0.85)}
          color="#7f8c9f"
          roughness={0.94}
          metalness={0.05}
        />
      </mesh>

      {/* Recessed Vomitory Entry Portals & Exterior Architectural Facade Buttress Ribs */}
      <BowlArchitecturalAccents
        concreteTex={archConcreteTex}
        concreteRoughTex={archConcreteRoughTex}
      />

      {/* Continuous 360° Executive Hospitality Suites / Press Boxes Ribbon + Reflective Glazing */}
      <mesh geometry={hospitalitySuiteGeo}>
        <meshStandardMaterial
          map={hospitalitySuiteTextures.map}
          emissive="#ffdfa8"
          emissiveMap={hospitalitySuiteTextures.emissiveMap}
          emissiveIntensity={0.82}
          roughness={0.42}
          metalness={0.18}
        />
      </mesh>
      <mesh geometry={hospitalityGlassGeo}>
        <meshPhysicalMaterial
          color="#9dbad8"
          transparent
          opacity={0.16}
          roughness={0.08}
          metalness={0.22}
          clearcoat={1.0}
          clearcoatRoughness={0.05}
          reflectivity={0.92}
          depthWrite={false}
        />
      </mesh>

      {/* Continuous Illuminated Tier Fascia Ribbon */}
      <mesh geometry={fasciaRibbonGeo}>
        <meshStandardMaterial
          color={incident.homeTeam.kit.primary}
          emissive={incident.homeTeam.kit.primary}
          emissiveIntensity={0.58}
        />
      </mesh>

      {/* Continuous Cantilever Roof Canopy Deck (Weathered Corrugated-Tone Metal) */}
      <mesh geometry={roofCanopyGeo}>
        <meshStandardMaterial
          map={galvSteelTex}
          roughnessMap={galvSteelRoughTex}
          color="#324156"
          metalness={0.58}
          roughness={0.62}
        />
      </mesh>

      {/* Translucent Polycarbonate Leading Roof Lip Catching Floodlight Glow */}
      <mesh geometry={roofPolyLipGeo}>
        <meshPhysicalMaterial
          color="#bcd8f6"
          emissive="#8ab4e8"
          emissiveIntensity={0.18}
          transparent
          opacity={0.42}
          roughness={0.22}
          metalness={0.14}
          clearcoat={0.9}
          clearcoatRoughness={0.12}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Brushed Galvanized Steel Roof Cantilever Trusses, Cross-Bracing Rods & Purlins */}
      <instancedMesh
        ref={trussRef}
        args={[undefined, undefined, roofTrussMatrices.length]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={galvSteelTex}
          roughnessMap={galvSteelRoughTex}
          normalMap={galvSteelNormalTex}
          normalScale={new THREE.Vector2(0.55, 0.55)}
          color="#8fa1b8"
          metalness={0.86}
          roughness={0.42}
        />
      </instancedMesh>

      {/* Illuminated Stadium Ring Catwalk (Suspended Galvanized Steel Beam + Glowing LED Strip) */}
      <mesh geometry={catwalkBeamGeo}>
        <meshStandardMaterial
          map={galvSteelTex}
          roughnessMap={galvSteelRoughTex}
          color="#5b6d82"
          metalness={0.82}
          roughness={0.38}
        />
      </mesh>
      <mesh geometry={catwalkLedGeo}>
        <meshStandardMaterial
          color={catwalkLedHex}
          emissive={catwalkLedHex}
          emissiveIntensity={1.38}
          toneMapped={false}
        />
      </mesh>

      {/* High Overhead Diagonal Spider-Cam Cable Rig (Strictly y >= 18.6m) */}
      <OverheadSpiderCamRig />

      {/* Dual Live Stadium Jumbotrons (East Goal Roof & North Stand Roof) */}
      <StadiumJumbotron
        position={[69.5, 24.55, 0]}
        rotationY={-Math.PI * 0.5}
        texture={jumbotronTexture}
        accentColor={statusAccentHex}
      />
      <StadiumJumbotron
        position={[0, 24.95, -55]}
        rotationY={0}
        texture={jumbotronTexture}
        accentColor={statusAccentHex}
      />

      {/* Hanging Supporter Tier Banners Draped Across Mid-Tier Fascia Lip */}
      <HangingTierBanners
        homeCode={incident.homeTeam.code}
        awayCode={incident.awayTeam.code}
        homeKit={incident.homeTeam.kit}
        awayKit={incident.awayTeam.kit}
      />

      {/* Waving Supporter Flags Across Home End, Away End & Corners */}
      <SupporterFlagsLayer
        homeKit={incident.homeTeam.kit}
        awayKit={incident.awayTeam.kit}
        excitementRef={crowdExcitementRef}
      />

      {/* Multi-Part GPU-Animated 3D Crowd (Torso/Hoodie, Head/Cap, Cheering Arms) */}
      <instancedMesh
        ref={crowdTorsoRef}
        args={[crowdTorsoGeo, crowdTorsoMat, crowdSeats.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={crowdHeadRef}
        args={[crowdHeadGeo, crowdHeadMat, crowdSeats.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={crowdArmsRef}
        args={[crowdArmsGeo, crowdArmsMat, crowdSeats.length]}
        frustumCulled={false}
      />

      {/* Empty Plastic Stadium Seats Filling Skipped Gaps */}
      {emptySeats.length > 0 && (
        <instancedMesh
          ref={emptySeatsRef}
          args={[emptySeatGeo, undefined, emptySeats.length]}
          frustumCulled={false}
        >
          <meshStandardMaterial roughness={0.62} metalness={0.08} />
        </instancedMesh>
      )}

      {/* Stadium DSLR Camera Flashes Across Seating Tiers */}
      <points geometry={flashGeo} frustumCulled={false}>
        <pointsMaterial
          map={flashSpriteTexture}
          size={2.35}
          sizeAttenuation
          vertexColors
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>

      {/* Atmospheric Mist / Drizzle Motes & Floodlight Rain Streaks */}
      <StadiumAtmosphereParticles weather={weather} focusCenter={incident.focusCenter} />

      {/* Subtle Player Breath Vapor Puffs on Cold Night Matches */}
      <PlayerBreathPuffs
        actors={incident.actors}
        playbackRef={playbackRef}
        weather={weather}
      />

      {/* 4 Corner Floodlight Pylons + Weather-Responsive Volumetric Haze Shafts */}
      {floodlightPositions.map((pos, idx) => (
        <FloodlightPylon
          key={`pylon_${idx}`}
          position={pos}
          aimAt={[0, 0, 0]}
          flareTexture={flareTexture}
          weather={weather}
        />
      ))}
    </group>
  );
};
