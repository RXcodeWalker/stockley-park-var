import React, { MutableRefObject, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PlaybackRefState } from '../types/ui';
import {
  JumbotronStatus,
  PITCH,
  StadiumVerdictState,
  TimelineEvent,
  VarIncident,
  WeatherCondition,
} from '../types/var';
import {
  createAnamorphicFlareTexture,
  createCameraFlashSpriteTexture,
  createGoalNetTexture,
  createJumbotronTexture,
  createLedBoardTexture,
  createPitchDiffuseTexture,
  createPitchNormalTexture,
  createPitchRoughnessTexture,
  createRraMonitorTexture,
  createSoftGlowSpriteTexture,
} from './textures';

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

const FLASH_COUNT = 128;
const MIST_MAX_COUNT = 400;
const RAIN_STREAK_COUNT = 460;

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createSkyDomeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(280, 32, 20);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color('#03060d');
  const midSky = new THREE.Color('#091326');
  const horizon = new THREE.Color('#13243f');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const h = Math.max(0, Math.min(1, y / 220));
    if (h < 0.25) {
      tmp.lerpColors(horizon, midSky, h / 0.25);
    } else {
      tmp.lerpColors(midSky, zenith, (h - 0.25) / 0.75);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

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

const GoalStructure: React.FC<{
  side: 1 | -1;
  netTexture: THREE.CanvasTexture;
}> = React.memo(({ side, netTexture }) => {
  const xLine = side * PITCH.HALF_LENGTH; // ±52.5
  const xBack = side * (PITCH.HALF_LENGTH + 2.2); // ±54.7
  const xMid = (xLine + xBack) * 0.5;
  const hw = PITCH.GOAL_HALF_WIDTH; // 3.66
  const h = PITCH.GOAL_HEIGHT; // 2.44
  const postRadius = 0.06;
  const depth = 2.2;
  const dirToBack = side; // +1 for right goal, -1 for left goal

  return (
    <group name={side === 1 ? 'goal_right' : 'goal_left'}>
      {/* Left & Right Goalposts */}
      <mesh position={[xLine, h * 0.5, -hw]} castShadow receiveShadow>
        <cylinderGeometry args={[postRadius, postRadius, h, 18]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.45} roughness={0.22} />
      </mesh>
      <mesh position={[xLine, h * 0.5, hw]} castShadow receiveShadow>
        <cylinderGeometry args={[postRadius, postRadius, h, 18]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.45} roughness={0.22} />
      </mesh>

      {/* Crossbar */}
      <mesh position={[xLine, h, 0]} rotation={[Math.PI * 0.5, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[postRadius, postRadius, hw * 2, 18]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.45} roughness={0.22} />
      </mesh>

      {/* Seamless Corner Caps */}
      <mesh position={[xLine, h, -hw]} castShadow>
        <sphereGeometry args={[postRadius, 14, 14]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.45} roughness={0.22} />
      </mesh>
      <mesh position={[xLine, h, hw]} castShadow>
        <sphereGeometry args={[postRadius, 14, 14]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.45} roughness={0.22} />
      </mesh>

      {/* Rear Net Ground Frame */}
      <mesh position={[xBack, 0.03, 0]} rotation={[Math.PI * 0.5, 0, 0]} receiveShadow>
        <cylinderGeometry args={[0.03, 0.03, hw * 2, 12]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.35} />
      </mesh>
      {([-hw, hw] as const).map((zPos) => (
        <group key={zPos}>
          {/* Side base bar */}
          <mesh position={[xMid, 0.03, zPos]} rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.028, 0.028, depth, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.35} />
          </mesh>
          {/* Top roof support bar */}
          <mesh position={[xMid, h - 0.06, zPos]} rotation={[0, 0, Math.PI * 0.5 + dirToBack * 0.05]}>
            <cylinderGeometry args={[0.028, 0.028, depth, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.35} />
          </mesh>
          {/* Rear vertical stanchion */}
          <mesh position={[xBack, (h - 0.12) * 0.5, zPos]}>
            <cylinderGeometry args={[0.028, 0.028, h - 0.12, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Back Net */}
      <mesh position={[xBack, h * 0.5, 0]} rotation={[0, Math.PI * 0.5, 0]}>
        <planeGeometry args={[hw * 2, h]} />
        <meshStandardMaterial
          map={netTexture}
          transparent
          opacity={0.78}
          alphaTest={0.08}
          side={THREE.DoubleSide}
          depthWrite={false}
          roughness={0.7}
        />
      </mesh>

      {/* Top Roof Net */}
      <mesh position={[xMid, h - 0.04, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
        <planeGeometry args={[depth, hw * 2]} />
        <meshStandardMaterial
          map={netTexture}
          transparent
          opacity={0.72}
          alphaTest={0.08}
          side={THREE.DoubleSide}
          depthWrite={false}
          roughness={0.7}
        />
      </mesh>

      {/* Side Nets */}
      {([-hw, hw] as const).map((zPos) => (
        <mesh key={`net_${zPos}`} position={[xMid, h * 0.5, zPos]}>
          <planeGeometry args={[depth, h]} />
          <meshStandardMaterial
            map={netTexture}
            transparent
            opacity={0.72}
            alphaTest={0.08}
            side={THREE.DoubleSide}
            depthWrite={false}
            roughness={0.7}
          />
        </mesh>
      ))}
    </group>
  );
});
GoalStructure.displayName = 'GoalStructure';

const FloodlightPylon: React.FC<{
  position: [number, number, number];
  aimAt: [number, number, number];
  flareTexture: THREE.CanvasTexture;
}> = React.memo(({ position, aimAt, flareTexture }) => {
  const [px, , pz] = position;
  const towerHeight = 35;
  const headPos = useMemo(() => new THREE.Vector3(px, towerHeight, pz), [px, pz]);
  const targetVec = useMemo(() => new THREE.Vector3(...aimAt), [aimAt]);
  const outerFlareColor = useMemo(() => new THREE.Color().setRGB(0.85, 1.85, 2.8), []);
  const coreFlareColor = useMemo(() => new THREE.Color().setRGB(1.8, 2.5, 3.4), []);

  const { yawAngle, pitchAngle, coneLength, conePos, coneQuat } = useMemo(() => {
    const dir = targetVec.clone().sub(headPos);
    const len = dir.length();
    const yaw = Math.atan2(-pz, -px);
    const horizontalDist = Math.hypot(dir.x, dir.z);
    const pitch = Math.atan2(-dir.y, horizontalDist);

    const coneLen = Math.min(len * 0.85, 58);
    const dirNorm = dir.clone().normalize();
    const mid = headPos.clone().addScaledVector(dirNorm, coneLen * 0.5);

    // Default ConeGeometry points apex at +Y and base at -Y; orient -Y along dirNorm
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
    };
  }, [headPos, targetVec, px, pz]);

  return (
    <group>
      {/* Tower Mast */}
      <mesh position={[px, towerHeight * 0.5, pz]}>
        <cylinderGeometry args={[0.45, 0.95, towerHeight, 10]} />
        <meshStandardMaterial color="#1f2937" metalness={0.6} roughness={0.45} />
      </mesh>

      {/* Floodlight Head Rack */}
      <group position={[px, towerHeight, pz]} rotation={[0, -yawAngle, 0]}>
        <group rotation={[0, 0, -pitchAngle]}>
          <mesh position={[0.4, 0, 0]}>
            <boxGeometry args={[0.9, 3.6, 6.8]} />
            <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.3} />
          </mesh>
          {/* Emissive LED Floodlight Bank */}
          <mesh position={[0.9, 0, 0]} rotation={[0, Math.PI * 0.5, 0]}>
            <planeGeometry args={[6.2, 3.1]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#e8f3ff"
              emissiveIntensity={2.8}
              roughness={0.1}
            />
          </mesh>
          {/* Anamorphic Horizontal Broadcast Lens Glare Strips */}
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

      {/* Volumetric Translucent Light Cone */}
      <mesh position={conePos} quaternion={coneQuat}>
        <coneGeometry args={[14.5, coneLength, 24, 1, true]} />
        <meshBasicMaterial
          color="#cfe4ff"
          transparent
          opacity={0.042}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
});
FloodlightPylon.displayName = 'FloodlightPylon';

const StadiumJumbotron: React.FC<{
  position: [number, number, number];
  rotationY: number;
  texture: THREE.CanvasTexture;
  accentColor: string;
}> = React.memo(({ position, rotationY, texture, accentColor }) => {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Twin Steel Truss Mounting Legs Anchored to Roof */}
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

      {/* Main Illuminated LED Cabinet Centered Cleanly Above Roof */}
      <group position={[0, 5.4, 0]}>
        <mesh position={[0, 0, -0.35]}>
          <boxGeometry args={[22.8, 10.6, 0.85]} />
          <meshStandardMaterial color="#0b111e" metalness={0.6} roughness={0.35} />
        </mesh>

        {/* Top & Bottom Illuminated Bezel Bars */}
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

        {/* Live LED Scoreboard Screen */}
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
      {/* Painted Technical RRA Ground Box Outline on Apron */}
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

      {/* Weighted Pedestal Base */}
      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.74, 0.06, 0.54]} />
        <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.4} />
      </mesh>

      {/* Vertical Stanchion */}
      <mesh position={[0, 0.72, -0.08]} castShadow>
        <cylinderGeometry args={[0.048, 0.058, 1.38, 12]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
      </mesh>

      {/* Broadcast Monitor Hood & Screen Head */}
      <group position={[0, 1.45, 0.02]} rotation={[-0.14, 0, 0]}>
        {/* Rear Housing */}
        <mesh position={[0, 0, -0.09]} castShadow>
          <boxGeometry args={[1.34, 0.82, 0.16]} />
          <meshStandardMaterial color="#0b1220" metalness={0.55} roughness={0.38} />
        </mesh>

        {/* Sun Hood Flanges */}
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

        {/* Glowing Status Trim Strip */}
        <mesh position={[0, 0.43, 0.02]}>
          <boxGeometry args={[1.3, 0.035, 0.06]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={isOfrActive ? 2.6 : 1.75}
            toneMapped={false}
          />
        </mesh>

        {/* Live RRA Screen Facing Pitch */}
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

  // Pre-allocated angled rain streaks when weather === 'drizzle'
  const rainSeeds = useMemo(() => {
    const rng = seededRandom(55109);
    const list: Array<{ ox: number; oy: number; oz: number; speed: number; len: number }> = [];
    for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
      list.push({
        ox: (rng() - 0.5) * 78,
        oy: rng() * 26,
        oz: (rng() - 0.5) * 66,
        speed: 18 + rng() * 8,
        len: 0.62 + rng() * 0.35,
      });
    }
    return list;
  }, []);

  const rainGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(RAIN_STREAK_COUNT * 2 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  const [fx, , fz] = focusCenter;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    // Update atmospheric mist / floodlight dust motes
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

    // Update angled rain streaks if drizzle
    if (isDrizzle) {
      const rainPosAttr = rainGeo.attributes.position as THREE.BufferAttribute;
      const rainArr = rainPosAttr.array as Float32Array;
      const windX = -0.18;
      const windZ = 0.07;

      for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
        const r = rainSeeds[i];
        const fallDist = t * r.speed;
        const yTop = (((r.oy - fallDist) % 26) + 26) % 26;
        const xTop = fx + ((((r.ox + fallDist * windX + 39) % 78) + 78) % 78 - 39);
        const zTop = fz + ((((r.oz + fallDist * windZ + 33) % 66) + 66) % 66 - 33);

        const baseIdx = i * 6;
        rainArr[baseIdx] = xTop;
        rainArr[baseIdx + 1] = yTop;
        rainArr[baseIdx + 2] = zTop;
        rainArr[baseIdx + 3] = xTop + windX * r.len;
        rainArr[baseIdx + 4] = yTop - r.len;
        rainArr[baseIdx + 5] = zTop + windZ * r.len;
      }
      rainPosAttr.needsUpdate = true;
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

      {isDrizzle && (
        <lineSegments geometry={rainGeo} frustumCulled={false}>
          <lineBasicMaterial
            color="#c2e0ff"
            transparent
            opacity={0.34}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </lineSegments>
      )}
    </group>
  );
});
StadiumAtmosphereParticles.displayName = 'StadiumAtmosphereParticles';

export const StadiumEnvironment: React.FC<StadiumEnvironmentProps> = ({
  incident,
  stadiumVerdict = null,
  timelineEvents = [],
  playbackRef,
}) => {
  const weather: WeatherCondition = incident.weather ?? 'clear';
  const isDrizzle = weather === 'drizzle';
  const isMist = weather === 'mist';

  const pitchDiffuse = useMemo(() => createPitchDiffuseTexture(), []);
  const pitchRoughness = useMemo(() => createPitchRoughnessTexture(), []);
  const pitchNormal = useMemo(() => createPitchNormalTexture(), []);
  const pitchNormalScale = useMemo(
    () => new THREE.Vector2(isDrizzle ? 0.56 : 0.44, isDrizzle ? 0.56 : 0.44),
    [isDrizzle]
  );

  const netTexture = useMemo(() => createGoalNetTexture(), []);
  const flareTexture = useMemo(() => createAnamorphicFlareTexture(), []);
  const flashSpriteTexture = useMemo(() => createCameraFlashSpriteTexture(), []);
  const ledTexture = useMemo(
    () => createLedBoardTexture(incident.homeTeam.code, incident.awayTeam.code),
    [incident.homeTeam.code, incident.awayTeam.code]
  );
  const skyDomeGeo = useMemo(() => createSkyDomeGeometry(), []);

  const jumbotronStatus: JumbotronStatus = stadiumVerdict
    ? stadiumVerdict.status
    : 'VAR_CHECKING';
  const jumbotronHeadline = stadiumVerdict
    ? stadiumVerdict.headline
    : incident.onFieldCall.decision;
  const statusAccentHex = getStatusAccentHex(jumbotronStatus);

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

  const crowdRef = useRef<THREE.InstancedMesh>(null);
  const flagRefs = useRef<Array<THREE.Mesh | null>>([]);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);

  // Smooth crowd bounce envelope state (zero allocations in useFrame)
  const crowdAmpRef = useRef(0.065);
  const crowdSpeedMulRef = useRef(1.0);
  const crowdPhaseRef = useRef(0);

  const [fx, , fz] = incident.focusCenter;
  const keyLightTarget = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    keyLightTarget.position.set(fx, 0, fz);
    keyLightTarget.updateMatrixWorld();
    if (keyLightRef.current) {
      keyLightRef.current.target = keyLightTarget;
    }
  }, [fx, fz, keyLightTarget]);

  // Deterministic ~3,200 spectator crowd across all 4 stadium stands
  const crowdSeats = useMemo<CrowdSeat[]>(() => {
    const rng = seededRandom(40219);
    const seats: CrowdSeat[] = [];
    const homePrimary = new THREE.Color(incident.homeTeam.kit.primary);
    const homeSecondary = new THREE.Color(incident.homeTeam.kit.secondary);
    const awayPrimary = new THREE.Color(incident.awayTeam.kit.primary);
    const neutralDark = [
      new THREE.Color('#1e293b'),
      new THREE.Color('#334155'),
      new THREE.Color('#0f172a'),
      new THREE.Color('#475569'),
    ];

    const pickColor = (isAwaySection: boolean): THREE.Color => {
      const r = rng();
      if (isAwaySection) {
        if (r < 0.72) return awayPrimary.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.08);
        return neutralDark[Math.floor(rng() * neutralDark.length)].clone();
      }
      if (r < 0.52) return homePrimary.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.08);
      if (r < 0.68) return homeSecondary.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.06);
      if (r < 0.82) return awayPrimary.clone().multiplyScalar(0.85);
      return neutralDark[Math.floor(rng() * neutralDark.length)].clone();
    };

    // North & South Stands (along Z = ±(43..65), X in [-50..50])
    for (const sideZ of [-1, 1] as const) {
      const rows = 14;
      const cols = 72;
      for (let r = 0; r < rows; r++) {
        const yBase = 2.0 + r * 0.92;
        const zBase = sideZ * (42.5 + r * 1.45);
        for (let c = 0; c < cols; c++) {
          if (rng() < 0.04) continue;
          const x = -50 + (c / (cols - 1)) * 100 + (rng() - 0.5) * 0.45;
          const isAway = sideZ === 1 && x > 22;
          seats.push({
            x,
            baseY: yBase,
            z: zBase + (rng() - 0.5) * 0.25,
            rotY: sideZ === -1 ? 0 : Math.PI,
            scaleX: 0.88 + rng() * 0.24,
            scaleY: 0.88 + rng() * 0.26,
            phase: rng() * Math.PI * 2,
            speed: 1.6 + rng() * 1.8,
            color: pickColor(isAway),
          });
        }
      }
    }

    // East & West Stands (behind goals X = ±(61..79), Z in [-32..32])
    for (const sideX of [-1, 1] as const) {
      const rows = 13;
      const cols = 48;
      for (let r = 0; r < rows; r++) {
        const yBase = 2.1 + r * 0.92;
        const xBase = sideX * (61.5 + r * 1.45);
        for (let c = 0; c < cols; c++) {
          if (rng() < 0.05) continue;
          const z = -32 + (c / (cols - 1)) * 64 + (rng() - 0.5) * 0.45;
          const isAway = sideX === 1;
          seats.push({
            x: xBase + (rng() - 0.5) * 0.25,
            baseY: yBase,
            z,
            rotY: sideX === -1 ? Math.PI * 0.5 : -Math.PI * 0.5,
            scaleX: 0.88 + rng() * 0.24,
            scaleY: 0.88 + rng() * 0.26,
            phase: rng() * Math.PI * 2,
            speed: 1.6 + rng() * 1.8,
            color: pickColor(isAway),
          });
        }
      }
    }

    return seats;
  }, [incident.homeTeam.kit.primary, incident.homeTeam.kit.secondary, incident.awayTeam.kit.primary]);

  // Populate static InstancedMesh transforms & colors on mount/team change
  useEffect(() => {
    const mesh = crowdRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < crowdSeats.length; i++) {
      const s = crowdSeats[i];
      dummy.position.set(s.x, s.baseY, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scaleX, s.scaleY, s.scaleX);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, s.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [crowdSeats]);

  // ~128 Camera Flashes distributed across all 4 stadium seating tiers
  const flashNodes = useMemo<FlashNode[]>(() => {
    const rng = seededRandom(99213);
    const nodes: FlashNode[] = [];
    for (let i = 0; i < FLASH_COUNT; i++) {
      const stand = i % 4;
      const tier = rng() < 0.55 ? 0 : 1;
      let x = 0;
      let y = 0;
      let z = 0;

      if (stand === 0 || stand === 1) {
        const sideZ = stand === 0 ? -1 : 1;
        x = (rng() - 0.5) * 98;
        if (tier === 0) {
          y = 3.2 + rng() * 8.5;
          z = sideZ * (43.5 + rng() * 14.5);
        } else {
          y = 13.5 + rng() * 6.5;
          z = sideZ * (58.0 + rng() * 9.5);
        }
      } else {
        const sideX = stand === 2 ? -1 : 1;
        z = (rng() - 0.5) * 62;
        if (tier === 0) {
          y = 3.2 + rng() * 8.5;
          x = sideX * (62.5 + rng() * 13.5);
        } else {
          y = 13.5 + rng() * 6.5;
          x = sideX * (76.0 + rng() * 9.5);
        }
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

  // Precompute goal & flash-triggering event timestamps in seconds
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

  // Animate crowd bounce, corner flags & stadium camera flashes without per-frame allocations
  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const pbTime = playbackRef?.current.timeSec ?? -1;
    const isPlaying = playbackRef?.current.isPlaying ?? false;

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

    // Target crowd bounce amplitude & frequency
    let targetAmp = 0.065;
    let targetSpeedMul = 1.0;

    if (nearGoal) {
      targetAmp = 0.24;
      targetSpeedMul = 2.35;
    }

    if (stadiumVerdict) {
      if (stadiumVerdict.isPositiveCall) {
        targetAmp = 0.34;
        targetSpeedMul = 2.85;
      } else {
        targetAmp = 0.17;
        targetSpeedMul = 1.9;
      }
    }

    const damp = 1 - Math.exp(-dt * 4.5);
    crowdAmpRef.current += (targetAmp - crowdAmpRef.current) * damp;
    crowdSpeedMulRef.current += (targetSpeedMul - crowdSpeedMulRef.current) * damp;
    crowdPhaseRef.current += dt * crowdSpeedMulRef.current;

    const mesh = crowdRef.current;
    if (mesh) {
      const arr = mesh.instanceMatrix.array as Float32Array;
      const amp = crowdAmpRef.current;
      const phaseAcc = crowdPhaseRef.current;
      for (let i = 0; i < crowdSeats.length; i++) {
        const s = crowdSeats[i];
        arr[i * 16 + 13] = s.baseY + Math.sin(phaseAcc * s.speed + s.phase) * amp;
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    // Corner Flags
    for (let i = 0; i < flagRefs.current.length; i++) {
      const flag = flagRefs.current[i];
      if (flag) {
        flag.rotation.y = Math.sin(t * 3.1 + i * 1.4) * 0.28 + 0.3;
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
        // Sharp flash spike & fast decay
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

  const floodlightPositions: Array<[number, number, number]> = [
    [-66, 0, -46],
    [66, 0, -46],
    [66, 0, 46],
    [-66, 0, 46],
  ];

  const rraPosX = Math.min(34, Math.max(-34, fx));
  const fogDensity = isMist ? 0.0062 : isDrizzle ? 0.0046 : 0.0036;
  const fogColor = isMist ? '#081120' : '#060b16';

  return (
    <group name="stadium_environment">
      {/* Night Sky & Atmospheric Stadium Mist */}
      <color attach="background" args={['#050811']} />
      <fogExp2 attach="fog" args={[fogColor, fogDensity]} />
      <mesh geometry={skyDomeGeo}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} />
      </mesh>

      {/* Stadium Broadcast Lighting */}
      <ambientLight intensity={0.34} color="#9db8e2" />
      <hemisphereLight args={['#c2d8ff', '#163820', 0.56]} />

      {/* Primary Shadow-Casting Key Floodlight Tightly Focused on Incident Zone */}
      <primitive object={keyLightTarget} />
      <directionalLight
        ref={keyLightRef}
        position={[fx - 22, 36, fz - 18]}
        intensity={2.15}
        color="#f5f9ff"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={5}
        shadow-camera-far={95}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-bias={-0.00035}
        shadow-normalBias={0.018}
      />

      {/* Secondary Counter-Fill Lights for 360-Degree Camera Clarity */}
      <directionalLight position={[fx + 28, 30, fz + 24]} intensity={0.9} color="#dbeafe" />
      <directionalLight position={[fx - 15, 22, fz + 32]} intensity={0.45} color="#cbd5e1" />

      {/* Outer Stadium Track & Turf Runoff Apron */}
      <mesh position={[0, -0.014, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[146, 102]} />
        <meshStandardMaterial
          color="#131b26"
          roughness={isDrizzle ? 0.68 : 0.92}
          metalness={isDrizzle ? 0.08 : 0.05}
        />
      </mesh>
      <mesh position={[0, -0.006, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[124, 84]} />
        <meshStandardMaterial
          color="#1b542a"
          roughness={isDrizzle ? 0.58 : 0.86}
          metalness={isDrizzle ? 0.07 : 0.02}
        />
      </mesh>

      {/* Regulation 105m x 68m FIFA Pitch Plane at y = 0 */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[PITCH.LENGTH, PITCH.WIDTH]} />
        <meshStandardMaterial
          map={pitchDiffuse}
          normalMap={pitchNormal}
          normalScale={pitchNormalScale}
          roughnessMap={pitchRoughness}
          roughness={isDrizzle ? 0.62 : 0.96}
          metalness={isDrizzle ? 0.08 : 0.02}
        />
      </mesh>

      {/* Regulation Goals at x = -52.5 and x = +52.5 */}
      <GoalStructure side={-1} netTexture={netTexture} />
      <GoalStructure side={1} netTexture={netTexture} />

      {/* Corner Flags at All 4 Corners */}
      {corners.map(([cx, cz], idx) => (
        <group key={`corner_${idx}`} position={[cx, 0, cz]}>
          <mesh position={[0, 0.78, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.022, 1.56, 8]} />
            <meshStandardMaterial color="#facc15" roughness={0.35} />
          </mesh>
          <mesh
            ref={(el) => {
              flagRefs.current[idx] = el;
            }}
            position={[0.16, 1.38, 0]}
            castShadow
          >
            <boxGeometry args={[0.32, 0.22, 0.015]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? incident.homeTeam.kit.primary : '#f97316'}
              roughness={0.6}
            />
          </mesh>
        </group>
      ))}

      {/* Pitchside Referee Review Area (RRA) Monitor & Stand */}
      <PitchsideRraMonitor
        position={[rraPosX, 0, 35.3]}
        texture={rraMonitorTexture}
        accentColor={statusAccentHex}
        isOfrActive={jumbotronStatus === 'OFR_REVIEW'}
      />

      {/* Illuminated Perimeter LED Ad Boards */}
      {([-36.8, 36.8] as const).map((zBoard, idx) => (
        <mesh
          key={`led_touch_${idx}`}
          position={[0, 0.52, zBoard]}
          rotation={[0, zBoard < 0 ? 0 : Math.PI, 0]}
        >
          <boxGeometry args={[109, 1.04, 0.22]} />
          <meshStandardMaterial
            map={ledTexture}
            emissive="#ffffff"
            emissiveMap={ledTexture}
            emissiveIntensity={0.48}
            roughness={0.3}
          />
        </mesh>
      ))}
      {([-57.8, 57.8] as const).map((xBoard, idx) => (
        <mesh
          key={`led_goal_${idx}`}
          position={[xBoard, 0.46, 0]}
          rotation={[0, xBoard < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0]}
        >
          <boxGeometry args={[73, 0.92, 0.22]} />
          <meshStandardMaterial
            map={ledTexture}
            emissive="#ffffff"
            emissiveMap={ledTexture}
            emissiveIntensity={0.45}
            roughness={0.3}
          />
        </mesh>
      ))}

      {/* Multi-Tiered Stadium Grandstands (4 Sides) */}
      {([-1, 1] as const).map((sideZ) => (
        <group key={`stand_z_${sideZ}`}>
          {/* Lower Seating Bowl */}
          <mesh
            position={[0, 5.2, sideZ * 52]}
            rotation={[sideZ * 0.48, 0, 0]}
            receiveShadow
          >
            <boxGeometry args={[112, 1.5, 22]} />
            <meshStandardMaterial color="#182030" roughness={0.85} />
          </mesh>
          {/* Upper Tier Bowl */}
          <mesh
            position={[0, 14.5, sideZ * 62.5]}
            rotation={[sideZ * 0.52, 0, 0]}
          >
            <boxGeometry args={[116, 1.4, 16]} />
            <meshStandardMaterial color="#141c2b" roughness={0.85} />
          </mesh>
          {/* Illuminated Tier Fascia Ribbon */}
          <mesh position={[0, 10.6, sideZ * 56.2]}>
            <boxGeometry args={[110, 0.75, 0.4]} />
            <meshStandardMaterial
              color={incident.homeTeam.kit.primary}
              emissive={incident.homeTeam.kit.primary}
              emissiveIntensity={0.55}
            />
          </mesh>
          {/* Cantilever Roof */}
          <mesh position={[0, 24.5, sideZ * 58.5]} rotation={[-sideZ * 0.08, 0, 0]}>
            <boxGeometry args={[120, 0.9, 26]} />
            <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.6} />
          </mesh>
        </group>
      ))}

      {([-1, 1] as const).map((sideX) => (
        <group key={`stand_x_${sideX}`}>
          {/* Lower Seating Bowl */}
          <mesh
            position={[sideX * 70, 5.2, 0]}
            rotation={[0, 0, -sideX * 0.48]}
            receiveShadow
          >
            <boxGeometry args={[21, 1.5, 76]} />
            <meshStandardMaterial color="#182030" roughness={0.85} />
          </mesh>
          {/* Upper Tier Bowl */}
          <mesh
            position={[sideX * 80.5, 14.5, 0]}
            rotation={[0, 0, -sideX * 0.52]}
          >
            <boxGeometry args={[15, 1.4, 80]} />
            <meshStandardMaterial color="#141c2b" roughness={0.85} />
          </mesh>
          {/* Fascia Ribbon */}
          <mesh position={[sideX * 74, 10.6, 0]}>
            <boxGeometry args={[0.4, 0.75, 74]} />
            <meshStandardMaterial
              color={sideX === 1 ? incident.awayTeam.kit.primary : incident.homeTeam.kit.primary}
              emissive={sideX === 1 ? incident.awayTeam.kit.primary : incident.homeTeam.kit.primary}
              emissiveIntensity={0.55}
            />
          </mesh>
          {/* Roof */}
          <mesh position={[sideX * 76.5, 24.5, 0]} rotation={[0, 0, sideX * 0.08]}>
            <boxGeometry args={[24, 0.9, 86]} />
            <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.6} />
          </mesh>
        </group>
      ))}

      {/* Dual Live Stadium Jumbotrons (East Goal Roof & North Stand Roof) */}
      <StadiumJumbotron
        position={[64, 24.5, 0]}
        rotationY={-Math.PI * 0.5}
        texture={jumbotronTexture}
        accentColor={statusAccentHex}
      />
      <StadiumJumbotron
        position={[0, 24.5, -55]}
        rotationY={0}
        texture={jumbotronTexture}
        accentColor={statusAccentHex}
      />

      {/* InstancedMesh Animated 3D Crowd (~3,200 Spectators) */}
      <instancedMesh
        ref={crowdRef}
        args={[undefined, undefined, crowdSeats.length]}
        frustumCulled={false}
      >
        <capsuleGeometry args={[0.24, 0.55, 4, 6]} />
        <meshStandardMaterial roughness={0.78} metalness={0.05} />
      </instancedMesh>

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

      {/* 4 Corner Floodlight Pylons + Volumetric Cones + Anamorphic Glare */}
      {floodlightPositions.map((pos, idx) => (
        <FloodlightPylon
          key={`pylon_${idx}`}
          position={pos}
          aimAt={[0, 0, 0]}
          flareTexture={flareTexture}
        />
      ))}
    </group>
  );
};
