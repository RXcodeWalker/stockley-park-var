import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PITCH, VarIncident } from '../types/var';
import {
  createGoalNetTexture,
  createLedBoardTexture,
  createPitchDiffuseTexture,
  createPitchRoughnessTexture,
} from './textures';

export interface StadiumEnvironmentProps {
  incident: VarIncident;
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
}> = React.memo(({ position, aimAt }) => {
  const [px, , pz] = position;
  const towerHeight = 35;
  const headPos = useMemo(() => new THREE.Vector3(px, towerHeight, pz), [px, pz]);
  const targetVec = useMemo(() => new THREE.Vector3(...aimAt), [aimAt]);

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

export const StadiumEnvironment: React.FC<StadiumEnvironmentProps> = ({ incident }) => {
  const pitchDiffuse = useMemo(() => createPitchDiffuseTexture(), []);
  const pitchRoughness = useMemo(() => createPitchRoughnessTexture(), []);
  const netTexture = useMemo(() => createGoalNetTexture(), []);
  const ledTexture = useMemo(
    () => createLedBoardTexture(incident.homeTeam.code, incident.awayTeam.code),
    [incident.homeTeam.code, incident.awayTeam.code]
  );
  const skyDomeGeo = useMemo(() => createSkyDomeGeometry(), []);

  const crowdRef = useRef<THREE.InstancedMesh>(null);
  const flagRefs = useRef<Array<THREE.Mesh | null>>([]);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);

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

    // North & South Stands (along Z = ±(43..65), X in [-50..50]) -> ~1,000 each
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

    // East & West Stands (behind goals X = ±(61..79), Z in [-32..32]) -> ~620 each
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

  // Animate crowd sway & corner flags smoothly without per-frame allocations
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const mesh = crowdRef.current;
    if (mesh) {
      const arr = mesh.instanceMatrix.array as Float32Array;
      for (let i = 0; i < crowdSeats.length; i++) {
        const s = crowdSeats[i];
        arr[i * 16 + 13] = s.baseY + Math.sin(t * s.speed + s.phase) * 0.065;
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < flagRefs.current.length; i++) {
      const flag = flagRefs.current[i];
      if (flag) {
        flag.rotation.y = Math.sin(t * 3.1 + i * 1.4) * 0.28 + 0.3;
      }
    }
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

  return (
    <group name="stadium_environment">
      {/* Night Sky & Atmospheric Stadium Mist */}
      <color attach="background" args={['#050811']} />
      <fogExp2 attach="fog" args={['#060b16', 0.0036]} />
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
        <meshStandardMaterial color="#131b26" roughness={0.92} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.006, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[124, 84]} />
        <meshStandardMaterial color="#1b542a" roughness={0.86} metalness={0.02} />
      </mesh>

      {/* Regulation 105m x 68m FIFA Pitch Plane at y = 0 */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
        <planeGeometry args={[PITCH.LENGTH, PITCH.WIDTH]} />
        <meshStandardMaterial
          map={pitchDiffuse}
          roughnessMap={pitchRoughness}
          roughness={1.0}
          metalness={0.02}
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

      {/* InstancedMesh Animated 3D Crowd (~3,200 Spectators) */}
      <instancedMesh
        ref={crowdRef}
        args={[undefined, undefined, crowdSeats.length]}
        frustumCulled={false}
      >
        <capsuleGeometry args={[0.24, 0.55, 4, 6]} />
        <meshStandardMaterial roughness={0.78} metalness={0.05} />
      </instancedMesh>

      {/* 4 Corner Floodlight Pylons + Volumetric Cones */}
      {floodlightPositions.map((pos, idx) => (
        <FloodlightPylon key={`pylon_${idx}`} position={pos} aimAt={[0, 0, 0]} />
      ))}
    </group>
  );
};
