import React, { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { WeatherCondition } from '../types/var';

export interface BroadcastEnvironmentProps {
  weather: WeatherCondition;
}

/**
 * Exact floodlight pylon head positions from StadiumEnvironment.tsx
 * ([-75, 38, -55], [75, 38, -55], [75, 38, 55], [-75, 38, 55]).
 */
const PYLON_HEAD_DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [-75, 38, -55],
  [75, 38, -55],
  [75, 38, 55],
  [-75, 38, 55],
];

interface WeatherIblProfile {
  envIntensity: number;
  pmremSigma: number;
  zenithColor: string;
  midSkyColor: string;
  horizonColor: string;
  cityGlowColor: string;
  bowlGlowColor: string;
  turfBounceColor: string;
  turfBounceDiscColor: string;
  turfBounceDiscIntensity: number;
  floodlightColor: string;
  floodlightIntensity: number;
  floodlightHaloIntensity: number;
  floodlightHaloScale: number;
  catwalkIntensity: number;
  ledRibbonIntensity: number;
  overcastRingIntensity: number;
}

const IBL_PROFILES: Record<WeatherCondition, WeatherIblProfile> = {
  clear: {
    envIntensity: 0.9,
    pmremSigma: 0.024,
    zenithColor: '#0a1428',
    midSkyColor: '#132645',
    horizonColor: '#1f3557',
    cityGlowColor: '#4c3244',
    bowlGlowColor: '#25354f',
    turfBounceColor: '#184225',
    turfBounceDiscColor: '#1e5830',
    turfBounceDiscIntensity: 0.72,
    floodlightColor: '#f4f9ff',
    floodlightIntensity: 9.2,
    floodlightHaloIntensity: 1.55,
    floodlightHaloScale: 1.0,
    catwalkIntensity: 1.65,
    ledRibbonIntensity: 1.05,
    overcastRingIntensity: 0.48,
  },
  drizzle: {
    envIntensity: 1.06,
    pmremSigma: 0.032,
    zenithColor: '#112036',
    midSkyColor: '#1d3452',
    horizonColor: '#284060',
    cityGlowColor: '#42364d',
    bowlGlowColor: '#28384e',
    turfBounceColor: '#1a4928',
    turfBounceDiscColor: '#226234',
    turfBounceDiscIntensity: 0.86,
    floodlightColor: '#e9f3ff',
    floodlightIntensity: 8.4,
    floodlightHaloIntensity: 2.15,
    floodlightHaloScale: 1.32,
    catwalkIntensity: 1.8,
    ledRibbonIntensity: 1.15,
    overcastRingIntensity: 0.72,
  },
  mist: {
    envIntensity: 0.9,
    pmremSigma: 0.052,
    zenithColor: '#182b44',
    midSkyColor: '#263f5e',
    horizonColor: '#365173',
    cityGlowColor: '#4a4760',
    bowlGlowColor: '#2e4157',
    turfBounceColor: '#194025',
    turfBounceDiscColor: '#1f532f',
    turfBounceDiscIntensity: 0.68,
    floodlightColor: '#dfeeff',
    floodlightIntensity: 6.8,
    floodlightHaloIntensity: 2.45,
    floodlightHaloScale: 1.55,
    catwalkIntensity: 1.45,
    ledRibbonIntensity: 0.88,
    overcastRingIntensity: 0.88,
  },
};

const ENV_DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ENV_DOME_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMidSky;
  uniform vec3 uHorizon;
  uniform vec3 uCityGlow;
  uniform vec3 uBowlGlow;
  uniform vec3 uTurfBounce;
  uniform float uOvercastRing;

  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    float y = d.y;
    vec3 col;

    if (y >= 0.0) {
      float elev = clamp(y, 0.0, 1.0);
      // Night-sky zenith -> cool slate mid-sky -> distant illuminated horizon
      if (elev < 0.28) {
        col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, elev));
      } else {
        col = mix(uMidSky, uZenith, smoothstep(0.28, 0.88, elev));
      }

      // Soft warm urban horizon city glow with subtle azimuthal undulation
      float az = atan(d.z, d.x);
      float cityWave = 0.68 + 0.18 * sin(az * 3.0 + 0.8) + 0.14 * sin(az * 7.0 - 1.3);
      float cityBand = exp(-elev * 10.5) * cityWave;
      col += uCityGlow * cityBand * 0.58;

      // Subtle stadium bowl / crowd tier ambient glow right above pitch level (0..18 deg)
      float bowlBand = exp(-pow((elev - 0.11) / 0.12, 2.0));
      col += uBowlGlow * bowlBand * 0.72;

      // Overcast mid-sky floodlight bounce ring
      float skyRing = exp(-pow((elev - 0.36) / 0.22, 2.0));
      col += uMidSky * skyRing * uOvercastRing;
    } else {
      // Smooth blend from horizon through bowl apron into deep olive-green turf bounce
      float down = clamp(-y, 0.0, 1.0);
      col = mix(uHorizon * 0.45, uTurfBounce, smoothstep(0.0, 0.24, down));
      // Slight brightening directly nadir for natural underside bounce on boots/ball/crossbar
      col *= mix(0.88, 1.24, smoothstep(0.1, 0.9, down));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

function buildStadiumEnvScene(weather: WeatherCondition): {
  envScene: THREE.Scene;
  dispose: () => void;
} {
  const profile = IBL_PROFILES[weather];
  const envScene = new THREE.Scene();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const track = <G extends THREE.BufferGeometry, M extends THREE.Material>(
    geo: G,
    mat: M
  ): THREE.Mesh<G, M> => {
    geometries.push(geo);
    materials.push(mat);
    return new THREE.Mesh(geo, mat);
  };

  const makeHdrMat = (hexOrColor: string, intensity: number): THREE.MeshBasicMaterial => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hexOrColor).multiplyScalar(intensity),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    return mat;
  };

  // 1. Inside-out HDR sky, horizon city-glow & turf bounce dome
  const domeGeo = new THREE.SphereGeometry(60, 32, 20);
  const domeMat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color(profile.zenithColor) },
      uMidSky: { value: new THREE.Color(profile.midSkyColor) },
      uHorizon: { value: new THREE.Color(profile.horizonColor) },
      uCityGlow: { value: new THREE.Color(profile.cityGlowColor) },
      uBowlGlow: { value: new THREE.Color(profile.bowlGlowColor) },
      uTurfBounce: { value: new THREE.Color(profile.turfBounceColor) },
      uOvercastRing: { value: profile.overcastRingIntensity },
    },
    vertexShader: ENV_DOME_VERT,
    fragmentShader: ENV_DOME_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  });
  envScene.add(track(domeGeo, domeMat));

  // 2. Four intense cool-white floodlight banks aligned with real stadium pylons
  const origin = new THREE.Vector3(0, 0, 0);
  const bankCoreGeo = new THREE.PlaneGeometry(4.2, 2.2);
  const bankCoreMat = makeHdrMat(profile.floodlightColor, profile.floodlightIntensity);
  const bankHaloGeo = new THREE.PlaneGeometry(
    18.0 * profile.floodlightHaloScale,
    10.5 * profile.floodlightHaloScale
  );
  const bankHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#c8e2ff').multiplyScalar(profile.floodlightHaloIntensity),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    toneMapped: false,
  });
  geometries.push(bankCoreGeo, bankHaloGeo);
  materials.push(bankCoreMat, bankHaloMat);

  for (const [px, py, pz] of PYLON_HEAD_DIRS) {
    const dir = new THREE.Vector3(px, py, pz).normalize();
    const bankGroup = new THREE.Group();
    bankGroup.position.copy(dir).multiplyScalar(32);
    bankGroup.lookAt(origin);

    // Wide atmospheric glare halo directly behind the lamp rack
    const halo = new THREE.Mesh(bankHaloGeo, bankHaloMat);
    halo.position.z = -1.2;
    bankGroup.add(halo);

    // Realistic 2x2 modular lamp-rack panels so clearcoat ball & goalposts catch crisp stadium reflections
    const offsets: ReadonlyArray<readonly [number, number]> = [
      [-2.45, 1.38],
      [2.45, 1.38],
      [-2.45, -1.38],
      [2.45, -1.38],
    ];
    for (const [ox, oy] of offsets) {
      const panel = new THREE.Mesh(bankCoreGeo, bankCoreMat);
      panel.position.set(ox, oy, 0);
      bankGroup.add(panel);
    }

    envScene.add(bankGroup);
  }

  // 3. Subtle overhead stadium canopy / catwalk LED ring reflector
  const catwalkGeo = new THREE.TorusGeometry(26, 0.48, 8, 64);
  const catwalkMat = makeHdrMat('#d8eeff', profile.catwalkIntensity);
  const catwalkMesh = track(catwalkGeo, catwalkMat);
  catwalkMesh.position.set(0, 14.5, 0);
  catwalkMesh.rotation.x = Math.PI * 0.5;
  envScene.add(catwalkMesh);

  // Secondary high zenith softbox fill so clearcoat crowns (ball/hair/shoulders) never clip to black
  const zenithGeo = new THREE.RingGeometry(4, 15, 32);
  const zenithMat = makeHdrMat('#7ea4d6', weather === 'clear' ? 0.55 : 0.78);
  const zenithMesh = track(zenithGeo, zenithMat);
  zenithMesh.position.set(0, 29, 0);
  zenithMesh.rotation.x = Math.PI * 0.5;
  envScene.add(zenithMesh);

  // 4. Perimeter LED ribbon board reflectors around pitch level (subtle broadcast color glints)
  const ribbonSegments: ReadonlyArray<{
    pos: readonly [number, number, number];
    rotY: number;
    w: number;
    h: number;
    color: string;
    boost: number;
  }> = [
    // North touchline (-Z)
    { pos: [-16, 1.5, -24], rotY: 0, w: 12, h: 1.4, color: '#0ea5e9', boost: 0.95 },
    { pos: [-2, 1.5, -24], rotY: 0, w: 10, h: 1.4, color: '#e2f4ff', boost: 0.85 },
    { pos: [12, 1.5, -24], rotY: 0, w: 12, h: 1.4, color: '#10b981', boost: 0.92 },
    // South touchline (+Z)
    { pos: [-14, 1.5, 24], rotY: Math.PI, w: 13, h: 1.4, color: '#f59e0b', boost: 0.82 },
    { pos: [2, 1.5, 24], rotY: Math.PI, w: 12, h: 1.4, color: '#00d8f5', boost: 0.9 },
    { pos: [16, 1.5, 24], rotY: Math.PI, w: 11, h: 1.4, color: '#ef4444', boost: 0.82 },
    // West goal-end (-X)
    { pos: [-30, 1.4, -8], rotY: Math.PI * 0.5, w: 12, h: 1.3, color: '#e2f4ff', boost: 0.82 },
    { pos: [-30, 1.4, 8], rotY: Math.PI * 0.5, w: 12, h: 1.3, color: '#10b981', boost: 0.85 },
    // East goal-end (+X)
    { pos: [30, 1.4, -8], rotY: -Math.PI * 0.5, w: 12, h: 1.3, color: '#0ea5e9', boost: 0.88 },
    { pos: [30, 1.4, 8], rotY: -Math.PI * 0.5, w: 12, h: 1.3, color: '#f59e0b', boost: 0.78 },
  ];

  for (const seg of ribbonSegments) {
    const geo = new THREE.PlaneGeometry(seg.w, seg.h);
    const mat = makeHdrMat(seg.color, profile.ledRibbonIntensity * seg.boost);
    const mesh = track(geo, mat);
    mesh.position.set(seg.pos[0], seg.pos[1], seg.pos[2]);
    mesh.rotation.y = seg.rotY;
    envScene.add(mesh);
  }

  // Warm distant horizon rim strips peeking above the upper stands
  const horizonGlowDefs: ReadonlyArray<{
    pos: readonly [number, number, number];
    rotY: number;
    w: number;
    h: number;
    color: string;
  }> = [
    { pos: [0, 7.5, -42], rotY: 0, w: 36, h: 4.5, color: '#5c3d4a' },
    { pos: [0, 7.5, 42], rotY: Math.PI, w: 36, h: 4.5, color: '#453b56' },
    { pos: [-46, 7.0, 0], rotY: Math.PI * 0.5, w: 28, h: 4.0, color: '#4a435a' },
    { pos: [46, 7.0, 0], rotY: -Math.PI * 0.5, w: 28, h: 4.0, color: '#52404d' },
  ];
  for (const hg of horizonGlowDefs) {
    const geo = new THREE.PlaneGeometry(hg.w, hg.h);
    const mat = makeHdrMat(hg.color, weather === 'mist' ? 0.85 : 0.62);
    const mesh = track(geo, mat);
    mesh.position.set(hg.pos[0], hg.pos[1], hg.pos[2]);
    mesh.rotation.y = hg.rotY;
    envScene.add(mesh);
  }

  // 5. Olive-green turf bounce floor reflector underneath (natural underside reflections)
  const turfFloorGeo = new THREE.CircleGeometry(42, 48);
  const turfFloorMat = makeHdrMat(profile.turfBounceDiscColor, profile.turfBounceDiscIntensity);
  const turfFloorMesh = track(turfFloorGeo, turfFloorMat);
  turfFloorMesh.position.set(0, -5.5, 0);
  turfFloorMesh.rotation.x = -Math.PI * 0.5;
  envScene.add(turfFloorMesh);

  return {
    envScene,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

/**
 * Procedural weather-reactive Stadium IBL environment baked once per weather mode
 * via Three.js PMREMGenerator. Preserves and restores full WebGL render target,
 * viewport, scissor, toneMapping, and shadow state so Single/Dual/Quad multi-view
 * rendering stays spotless with zero per-frame overhead.
 */
export const BroadcastEnvironment: React.FC<BroadcastEnvironmentProps> = React.memo(
  ({ weather }) => {
    const { gl, scene } = useThree();
    const viewportScratchRef = useRef<THREE.Vector4 | null>(null);
    const scissorScratchRef = useRef<THREE.Vector4 | null>(null);

    useEffect(() => {
      const profile = IBL_PROFILES[weather];
      const pmrem = new THREE.PMREMGenerator(gl);
      pmrem.compileCubemapShader();

      const { envScene, dispose: disposeEnvScene } = buildStadiumEnvScene(weather);

      const prevEnv = scene.environment;
      const prevEnvIntensity = scene.environmentIntensity;
      const prevTarget = gl.getRenderTarget();
      const prevCubeFace = gl.getActiveCubeFace();
      const prevMipmapLevel = gl.getActiveMipmapLevel();
      const prevScissorTest = gl.getScissorTest();
      const prevAutoClear = gl.autoClear;
      const prevShadowAutoUpdate = gl.shadowMap.autoUpdate;
      const prevToneMapping = gl.toneMapping;
      const prevToneMappingExposure = gl.toneMappingExposure;

      const prevViewport = viewportScratchRef.current ?? new THREE.Vector4();
      const prevScissor = scissorScratchRef.current ?? new THREE.Vector4();
      viewportScratchRef.current = prevViewport;
      scissorScratchRef.current = prevScissor;
      gl.getViewport(prevViewport);
      gl.getScissor(prevScissor);

      let envRT: THREE.WebGLRenderTarget | null = null;
      try {
        gl.setScissorTest(false);
        gl.autoClear = true;
        gl.shadowMap.autoUpdate = false;
        // Bake linear HDR values directly into PMREM without premature tone mapping
        gl.toneMapping = THREE.NoToneMapping;
        gl.toneMappingExposure = 1.0;

        envRT = pmrem.fromScene(envScene, profile.pmremSigma, 0.5, 120);
        scene.environment = envRT.texture;
        scene.environmentIntensity = profile.envIntensity;
      } finally {
        if (prevTarget) {
          gl.setRenderTarget(prevTarget, prevCubeFace, prevMipmapLevel);
        } else {
          gl.setRenderTarget(null);
        }
        gl.setViewport(prevViewport.x, prevViewport.y, prevViewport.z, prevViewport.w);
        gl.setScissor(prevScissor.x, prevScissor.y, prevScissor.z, prevScissor.w);
        gl.setScissorTest(prevScissorTest);
        gl.autoClear = prevAutoClear;
        gl.shadowMap.autoUpdate = prevShadowAutoUpdate;
        gl.toneMapping = prevToneMapping;
        gl.toneMappingExposure = prevToneMappingExposure;

        disposeEnvScene();
        pmrem.dispose();
      }

      return () => {
        if (scene.environment === envRT?.texture) {
          scene.environment = prevEnv;
          scene.environmentIntensity = prevEnvIntensity;
        }
        envRT?.dispose();
      };
    }, [gl, scene, weather]);

    return null;
  }
);
BroadcastEnvironment.displayName = 'BroadcastEnvironment';
