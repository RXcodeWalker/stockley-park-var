import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ActiveVarTool, CalibrationState, GltTruth, PITCH, VarIncident } from '../types/var';
import { createGltBadgeTexture } from './textures';

export interface VarToolsOverlay3DProps {
  incident: VarIncident;
  calibration: CalibrationState;
  activeTool: ActiveVarTool;
  hoverWorldPos: [number, number, number] | null;
  gltReplayActive?: boolean;
  showGroundTruth?: boolean;
}

const OffsideLineAssembly: React.FC<{
  lineX: number;
  point: [number, number, number] | null;
  color: string;
}> = ({ lineX, point, color }) => {
  const dropY = point ? Math.max(0.02, point[1]) : 0;
  const dropZ = point ? point[2] : 0;

  return (
    <group>
      {/* Razor-crisp Glowing Ground Laser Line Across Full Pitch Width */}
      <mesh position={[lineX, 0.016, 0]}>
        <boxGeometry args={[0.032, 0.008, PITCH.WIDTH]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={2.1}
          toneMapped={false}
        />
      </mesh>
      {/* Subtle Outer Ground Glow Halo */}
      <mesh position={[lineX, 0.012, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
        <planeGeometry args={[0.14, PITCH.WIDTH]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.22}
          depthWrite={false}
        />
      </mesh>

      {/* Vertical Plumb Drop Pillar from Snapped Body Part Straight Down to Turf */}
      {point && (
        <group position={[lineX, 0, dropZ]}>
          <mesh position={[0, dropY * 0.5 + 0.015, 0]}>
            <cylinderGeometry args={[0.012, 0.012, Math.max(0.02, dropY), 10]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={2.2}
              toneMapped={false}
            />
          </mesh>
          {/* Glowing Body-Part Calibration Cursor */}
          <mesh position={[0, dropY, 0]}>
            <sphereGeometry args={[0.04, 14, 14]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={color}
              emissiveIntensity={2.4}
              toneMapped={false}
            />
          </mesh>
          {/* Turf Plumb Target Ring */}
          <mesh position={[0, 0.019, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <ringGeometry args={[0.08, 0.13, 28]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={2.0}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};

const GltHawkeyeOverlay: React.FC<{
  glt: GltTruth;
}> = ({ glt }) => {
  const pulseRef = useRef<THREE.Mesh>(null);
  const badgeTexture = useMemo(
    () => createGltBadgeTexture(glt.headline, glt.isGoal),
    [glt.headline, glt.isGoal]
  );

  useFrame(({ clock }) => {
    if (pulseRef.current) {
      const s = 1 + Math.sin(clock.getElapsedTime() * 4.2) * 0.08;
      pulseRef.current.scale.set(s, s, 1);
    }
  });

  const r = PITCH.BALL_RADIUS; // 0.11m
  const [bx, by, bz] = glt.ballCenterPos;
  const gx = glt.goalLineX;
  const accent = glt.isGoal ? '#10b981' : '#ff2e4c';
  const dropY = Math.max(0.03, by);

  const dxFromGoalLine = Math.abs(bx - gx);
  const intersectsGoalPlane = dxFromGoalLine < r;
  const sliceRadius = intersectsGoalPlane
    ? Math.sqrt(Math.max(0.0001, r * r - dxFromGoalLine * dxFromGoalLine))
    : 0;

  // Inner trailing edge or leading edge vs goal line
  const overhangStart = bx - r;
  const overhangEnd = bx + r;
  const spanMin = Math.min(overhangStart, gx);
  const spanMax = Math.max(overhangEnd, gx);
  const spanLen = Math.max(0.02, spanMax - spanMin);
  const spanMid = (spanMin + spanMax) * 0.5;

  return (
    <group name="glt_hawkeye_replay_3d">
      {/* Glowing Goal-Line Calibration Plane at x = gltTruth.goalLineX */}
      <mesh position={[gx, 0.018, 0]}>
        <boxGeometry args={[0.02, 0.012, PITCH.GOAL_HALF_WIDTH * 2 + 2.4]} />
        <meshStandardMaterial
          color="#00e5ff"
          emissive="#00e5ff"
          emissiveIntensity={2.35}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[gx, PITCH.GOAL_HEIGHT * 0.5, 0]} rotation={[0, Math.PI * 0.5, 0]}>
        <planeGeometry args={[PITCH.GOAL_HALF_WIDTH * 2 + 0.8, PITCH.GOAL_HEIGHT]} />
        <meshBasicMaterial
          color={accent}
          transparent
          opacity={0.14}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[gx, PITCH.GOAL_HEIGHT + 0.015, 0]}>
        <boxGeometry args={[0.018, 0.01, PITCH.GOAL_HALF_WIDTH * 2 + 0.8]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={2.0}
          toneMapped={false}
        />
      </mesh>

      {/* Millimeter Cross-Section Torus Ring Projected onto Goal-Line Plane (x = gx) */}
      <mesh position={[gx, by, bz]} rotation={[0, Math.PI * 0.5, 0]}>
        <torusGeometry args={[r + 0.004, 0.0042, 12, 48]} />
        <meshStandardMaterial
          color="#00e5ff"
          emissive="#00e5ff"
          emissiveIntensity={2.2}
          toneMapped={false}
        />
      </mesh>

      {/* Exact Goal-Plane Intersection Slice Torus When Ball Overlaps Line */}
      {intersectsGoalPlane && sliceRadius > 0.006 && (
        <mesh position={[gx, by, bz]} rotation={[0, Math.PI * 0.5, 0]}>
          <torusGeometry args={[sliceRadius, 0.0055, 12, 48]} />
          <meshStandardMaterial
            color="#f59e0b"
            emissive="#f59e0b"
            emissiveIntensity={2.45}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Translucent Glowing Hawk-Eye Calibration Sphere at gltTruth.ballCenterPos */}
      <group position={[bx, by, bz]}>
        <mesh>
          <sphereGeometry args={[r, 32, 24]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.55}
            transparent
            opacity={0.44}
            roughness={0.18}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        {/* Geodesic Hawk-Eye Wireframe Cage */}
        <mesh>
          <icosahedronGeometry args={[r * 1.006, 2]} />
          <meshBasicMaterial
            color="#ffffff"
            wireframe
            transparent
            opacity={0.42}
            depthWrite={false}
          />
        </mesh>
        {/* Equator & Meridian Calibration Torus Rings Around Sphere */}
        <mesh>
          <torusGeometry args={[r + 0.003, 0.0035, 10, 48]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[r + 0.003, 0.003, 10, 48]} />
          <meshStandardMaterial
            color="#00e5ff"
            emissive="#00e5ff"
            emissiveIntensity={2.0}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Turf Plumb Line + Overhang Measurement Bar + Target Ring */}
      <group position={[0, 0, bz]}>
        {/* Vertical Plumb Drop Pillar */}
        <mesh position={[bx, dropY * 0.5 + 0.015, 0]}>
          <cylinderGeometry args={[0.008, 0.008, dropY, 10]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={2.1}
            toneMapped={false}
          />
        </mesh>
        {/* Turf Millimeter Clearance Span Strip */}
        <mesh position={[spanMid, 0.019, 0]}>
          <boxGeometry args={[spanLen, 0.008, 0.036]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={2.0}
            toneMapped={false}
          />
        </mesh>
        {/* Ball Turf Shadow Projection Ring */}
        <mesh
          ref={pulseRef}
          position={[bx, 0.02, 0]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <ringGeometry args={[r - 0.006, r + 0.02, 36]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={2.15}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        {/* Trailing & Leading Ball Tangent Ticks */}
        <mesh position={[bx - r, 0.022, 0]}>
          <boxGeometry args={[0.007, 0.01, 0.34]} />
          <meshStandardMaterial
            color="#f59e0b"
            emissive="#f59e0b"
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[bx + r, 0.022, 0]}>
          <boxGeometry args={[0.007, 0.01, 0.34]} />
          <meshStandardMaterial
            color="#f59e0b"
            emissive="#f59e0b"
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Telemetry Leader Line + Floating Hawk-Eye GLT Readout Billboard */}
      <mesh position={[bx, by + r + 0.14, bz]}>
        <cylinderGeometry args={[0.005, 0.005, 0.26, 8]} />
        <meshStandardMaterial
          color="#00e5ff"
          emissive="#00e5ff"
          emissiveIntensity={1.9}
          toneMapped={false}
        />
      </mesh>
      <sprite position={[bx, by + 0.58, bz]} scale={[1.55, 0.48, 1]} renderOrder={20}>
        <spriteMaterial
          map={badgeTexture}
          transparent
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
};

export const VarToolsOverlay3D: React.FC<VarToolsOverlay3DProps> = ({
  incident,
  calibration,
  activeTool,
  hoverWorldPos,
  gltReplayActive = false,
  showGroundTruth = false,
}) => {
  const pulseGroupRef = useRef<THREE.Group>(null);
  const hoverRingRef = useRef<THREE.Mesh>(null);
  const gtRingRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const s = 1 + Math.sin(t * 4.5) * 0.14;
    if (pulseGroupRef.current) {
      for (let i = 0; i < pulseGroupRef.current.children.length; i++) {
        const marker = pulseGroupRef.current.children[i];
        const ring = marker.getObjectByName('pin_ring');
        if (ring) ring.scale.set(s, s, 1);
      }
    }
    if (hoverRingRef.current) {
      const hs = 1 + Math.sin(t * 6.0) * 0.1;
      hoverRingRef.current.scale.set(hs, hs, 1);
    }
    if (gtRingRef.current) {
      const gs = 1 + Math.sin(t * 3.6) * 0.12;
      gtRingRef.current.scale.set(gs, gs, 1);
    }
  });

  const defX = calibration.defenderLineX;
  const attX = calibration.attackerLineX;
  const hasBothManualLines = defX !== null && attX !== null;
  const manualMarginWidth = hasBothManualLines ? Math.abs(attX - defX) : 0;
  const manualMarginMidX = hasBothManualLines ? (attX + defX) * 0.5 : 0;
  const isManualOffside = hasBothManualLines ? attX > defX : false;

  const saotTruth = calibration.saotEnabled ? incident.groundTruth.offsideTruth : undefined;
  const officialOffsideTruth = showGroundTruth ? incident.groundTruth.offsideTruth : undefined;
  const officialSpatialTruth = showGroundTruth ? incident.groundTruth.spatialTruth : undefined;
  const gltTruth =
    gltReplayActive || calibration.gltReplayActive || showGroundTruth
      ? incident.groundTruth.gltTruth
      : undefined;

  const dashedZOffsets = useMemo(() => {
    const segments: number[] = [];
    const step = 1.6;
    const halfW = PITCH.WIDTH * 0.5;
    for (let z = -halfW + 0.8; z <= halfW - 0.8; z += step) {
      segments.push(z);
    }
    return segments;
  }, []);

  const hoverColor =
    activeTool === 'offside_defender'
      ? '#3b82f6'
      : activeTool === 'offside_attacker'
        ? '#ff2e4c'
        : activeTool === 'pin_contact'
          ? '#f59e0b'
          : '#00e5ff';

  const lineType = incident.lineOverlayType;

  return (
    <group name="var_tools_overlay_3d">
      {/* Manual Defender Offside Laser (Blue) */}
      {defX !== null && (
        <OffsideLineAssembly
          lineX={defX}
          point={calibration.defenderPoint}
          color="#3b82f6"
        />
      )}

      {/* Manual Attacker Offside Laser (Red) */}
      {attX !== null && (
        <OffsideLineAssembly
          lineX={attX}
          point={calibration.attackerPoint}
          color="#ff2e4c"
        />
      )}

      {/* Offside Margin Floor Zone + 5cm Premier League Tolerance Strip */}
      {hasBothManualLines && (
        <group>
          <mesh position={[manualMarginMidX, 0.01, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <planeGeometry args={[Math.max(0.02, manualMarginWidth), PITCH.WIDTH]} />
            <meshBasicMaterial
              color={isManualOffside ? '#ff2e4c' : '#10b981'}
              transparent
              opacity={0.22}
              depthWrite={false}
            />
          </mesh>
          {/* 5cm Tolerance Band Immediately Forward of Defender Line */}
          <mesh position={[defX + 0.025, 0.013, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <planeGeometry args={[0.05, PITCH.WIDTH]} />
            <meshBasicMaterial
              color="#00e5ff"
              transparent
              opacity={0.32}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* SAOT 3D Vertical Glass Curtain Walls */}
      {saotTruth && (
        <group name="saot_curtain_walls">
          {/* Defender SAOT Curtain (Blue) */}
          <group position={[saotTruth.defenderLineX, 0, 0]}>
            <mesh position={[0, 1.1, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <planeGeometry args={[PITCH.WIDTH, 2.2]} />
              <meshBasicMaterial
                color="#3b82f6"
                transparent
                opacity={0.14}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 0.018, 0]}>
              <boxGeometry args={[0.028, 0.008, PITCH.WIDTH]} />
              <meshStandardMaterial
                color="#3b82f6"
                emissive="#3b82f6"
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 2.2, 0]}>
              <boxGeometry args={[0.022, 0.012, PITCH.WIDTH]} />
              <meshStandardMaterial
                color="#60a5fa"
                emissive="#3b82f6"
                emissiveIntensity={1.8}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* Attacker SAOT Curtain (Red) */}
          <group position={[saotTruth.attackerLineX, 0, 0]}>
            <mesh position={[0, 1.1, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <planeGeometry args={[PITCH.WIDTH, 2.2]} />
              <meshBasicMaterial
                color="#ff2e4c"
                transparent
                opacity={0.14}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 0.018, 0]}>
              <boxGeometry args={[0.028, 0.008, PITCH.WIDTH]} />
              <meshStandardMaterial
                color="#ff2e4c"
                emissive="#ff2e4c"
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 2.2, 0]}>
              <boxGeometry args={[0.022, 0.012, PITCH.WIDTH]} />
              <meshStandardMaterial
                color="#fb7185"
                emissive="#ff2e4c"
                emissiveIntensity={1.8}
                toneMapped={false}
              />
            </mesh>
          </group>

      {/* SAOT Ground Margin Fill */}
          <mesh
            position={[(saotTruth.defenderLineX + saotTruth.attackerLineX) * 0.5, 0.011, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <planeGeometry
              args={[
                Math.max(0.02, Math.abs(saotTruth.attackerLineX - saotTruth.defenderLineX)),
                PITCH.WIDTH,
              ]}
            />
            <meshBasicMaterial
              color={saotTruth.isOffside ? '#ff2e4c' : '#10b981'}
              transparent
              opacity={0.18}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Official Ground-Truth Offside Lines (Proof Mode Only — Emerald DEF / Gold ATT Dashed) */}
      {officialOffsideTruth && (
        <group name="official_ground_truth_offside">
          {/* Official Defender Line (Emerald) */}
          <group position={[officialOffsideTruth.defenderLineX, 0, 0]}>
            <mesh position={[0, 1.05, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <planeGeometry args={[PITCH.WIDTH, 2.1]} />
              <meshBasicMaterial
                color="#10b981"
                transparent
                opacity={0.11}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            {dashedZOffsets.map((z) => (
              <mesh key={`gt_def_${z}`} position={[0, 0.022, z]}>
                <boxGeometry args={[0.042, 0.01, 0.92]} />
                <meshStandardMaterial
                  color="#34d399"
                  emissive="#10b981"
                  emissiveIntensity={2.35}
                  toneMapped={false}
                />
              </mesh>
            ))}
            <mesh position={[0, 2.1, 0]}>
              <boxGeometry args={[0.026, 0.014, PITCH.WIDTH]} />
              <meshStandardMaterial
                color="#34d399"
                emissive="#10b981"
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* Official Attacker Line (Gold) */}
          <group position={[officialOffsideTruth.attackerLineX, 0, 0]}>
            <mesh position={[0, 1.05, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <planeGeometry args={[PITCH.WIDTH, 2.1]} />
              <meshBasicMaterial
                color="#fbbf24"
                transparent
                opacity={0.11}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            {dashedZOffsets.map((z) => (
              <mesh key={`gt_att_${z}`} position={[0, 0.022, z]}>
                <boxGeometry args={[0.042, 0.01, 0.92]} />
                <meshStandardMaterial
                  color="#fde047"
                  emissive="#f59e0b"
                  emissiveIntensity={2.35}
                  toneMapped={false}
                />
              </mesh>
            ))}
            <mesh position={[0, 2.1, 0]}>
              <boxGeometry args={[0.026, 0.014, PITCH.WIDTH]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#f59e0b"
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* Official Margin Ground Strip */}
          <mesh
            position={[
              (officialOffsideTruth.defenderLineX + officialOffsideTruth.attackerLineX) * 0.5,
              0.015,
              0,
            ]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <planeGeometry
              args={[
                Math.max(
                  0.02,
                  Math.abs(
                    officialOffsideTruth.attackerLineX - officialOffsideTruth.defenderLineX
                  )
                ),
                PITCH.WIDTH,
              ]}
            />
            <meshBasicMaterial
              color={officialOffsideTruth.isOffside ? '#fbbf24' : '#10b981'}
              transparent
              opacity={0.22}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Official Ground-Truth Spatial / Contact Focus Marker (Proof Mode Only) */}
      {officialSpatialTruth?.focusPoint && (
        <group name="official_ground_truth_spatial" position={officialSpatialTruth.focusPoint}>
          <mesh>
            <sphereGeometry args={[0.072, 16, 16]} />
            <meshStandardMaterial
              color="#ecfdf5"
              emissive="#10b981"
              emissiveIntensity={2.5}
              toneMapped={false}
            />
          </mesh>
          <mesh
            position={[
              0,
              Math.max(0.02, 1.35 - officialSpatialTruth.focusPoint[1]) * 0.5,
              0,
            ]}
          >
            <cylinderGeometry
              args={[
                0.014,
                0.014,
                Math.max(0.35, 1.35 - officialSpatialTruth.focusPoint[1]),
                10,
              ]}
            />
            <meshStandardMaterial
              color="#34d399"
              emissive="#10b981"
              emissiveIntensity={2.1}
              toneMapped={false}
            />
          </mesh>
          <mesh
            ref={gtRingRef}
            position={[0, -officialSpatialTruth.focusPoint[1] + 0.024, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <ringGeometry args={[0.24, 0.34, 36]} />
            <meshStandardMaterial
              color="#10b981"
              emissive="#10b981"
              emissiveIntensity={2.2}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh
            position={[0, -officialSpatialTruth.focusPoint[1] + 0.022, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <ringGeometry args={[0.42, 0.47, 36]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={1.9}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}

      {/* Boundary Line Calibration Lasers */}
      {calibration.lineLaserEnabled && (
        <group name="boundary_line_lasers">
          {lineType === '18_yard' && (
            <>
              {/* 18-Yard Box Center Line (x = 36.0) & Outer Boundary Edge (x = 35.94) */}
              <mesh position={[PITCH.RIGHT_BOX_LINE_X, 0.015, 0]}>
                <boxGeometry args={[0.02, 0.008, PITCH.RIGHT_BOX_HALF_Z * 2 + 8]} />
                <meshStandardMaterial
                  color="#00e5ff"
                  emissive="#00e5ff"
                  emissiveIntensity={1.9}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[PITCH.RIGHT_BOX_LINE_X - 0.06, 0.017, 0]}>
                <boxGeometry args={[0.024, 0.01, PITCH.RIGHT_BOX_HALF_Z * 2 + 10]} />
                <meshStandardMaterial
                  color="#f59e0b"
                  emissive="#f59e0b"
                  emissiveIntensity={2.2}
                  toneMapped={false}
                />
              </mesh>
              {/* Vertical Plane Projection at Outer 18-Yard Edge (x = 35.94) */}
              <mesh
                position={[PITCH.RIGHT_BOX_LINE_X - 0.06, 0.55, 0]}
                rotation={[0, Math.PI * 0.5, 0]}
              >
                <planeGeometry args={[PITCH.RIGHT_BOX_HALF_Z * 2 + 6, 1.1]} />
                <meshBasicMaterial
                  color="#00e5ff"
                  transparent
                  opacity={0.12}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              {/* Side Penalty Box Boundary Extensions (z = ±20.16) */}
              {([-PITCH.RIGHT_BOX_HALF_Z, PITCH.RIGHT_BOX_HALF_Z] as const).map((bz) => (
                <mesh key={`box_z_${bz}`} position={[44.25, 0.016, bz]}>
                  <boxGeometry args={[16.5, 0.008, 0.024]} />
                  <meshStandardMaterial
                    color="#00e5ff"
                    emissive="#00e5ff"
                    emissiveIntensity={1.8}
                    toneMapped={false}
                  />
                </mesh>
              ))}
            </>
          )}

          {lineType === 'goal_line' && (
            <>
              {/* Exact Outer Goal Line Plane at x = +52.50 */}
              <mesh position={[PITCH.RIGHT_GOAL_LINE_X, 0.018, 0]}>
                <boxGeometry args={[0.022, 0.012, PITCH.GOAL_HALF_WIDTH * 2 + 4]} />
                <meshStandardMaterial
                  color="#00e5ff"
                  emissive="#00e5ff"
                  emissiveIntensity={2.3}
                  toneMapped={false}
                />
              </mesh>
              <mesh
                position={[PITCH.RIGHT_GOAL_LINE_X, PITCH.GOAL_HEIGHT * 0.5, 0]}
                rotation={[0, Math.PI * 0.5, 0]}
              >
                <planeGeometry args={[PITCH.GOAL_HALF_WIDTH * 2 + 1.5, PITCH.GOAL_HEIGHT]} />
                <meshBasicMaterial
                  color="#00e5ff"
                  transparent
                  opacity={0.14}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[PITCH.RIGHT_GOAL_LINE_X, PITCH.GOAL_HEIGHT + 0.02, 0]}>
                <boxGeometry args={[0.02, 0.01, PITCH.GOAL_HALF_WIDTH * 2 + 1.5]} />
                <meshStandardMaterial
                  color="#f59e0b"
                  emissive="#f59e0b"
                  emissiveIntensity={2.0}
                  toneMapped={false}
                />
              </mesh>
            </>
          )}

          {(lineType === 'byline' || lineType === 'offside_plane' || !lineType) && (
            <>
              <mesh position={[lineType === 'byline' ? PITCH.RIGHT_GOAL_LINE_X : incident.focusCenter[0], 0.018, 0]}>
                <boxGeometry args={[0.024, 0.01, PITCH.WIDTH]} />
                <meshStandardMaterial
                  color="#00e5ff"
                  emissive="#00e5ff"
                  emissiveIntensity={2.1}
                  toneMapped={false}
                />
              </mesh>
              <mesh
                position={[
                  lineType === 'byline' ? PITCH.RIGHT_GOAL_LINE_X : incident.focusCenter[0],
                  0.55,
                  0,
                ]}
                rotation={[0, Math.PI * 0.5, 0]}
              >
                <planeGeometry args={[PITCH.WIDTH, 1.1]} />
                <meshBasicMaterial
                  color="#00e5ff"
                  transparent
                  opacity={0.11}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
            </>
          )}
        </group>
      )}

      {/* Goal-Line Technology (GLT) 3D Hawk-Eye Sphere Replay */}
      {gltTruth && <GltHawkeyeOverlay glt={gltTruth} />}

      {/* Pinned Contact Markers */}
      <group ref={pulseGroupRef}>
        {calibration.pinnedContacts.map((pin, idx) => (
          <group key={`pin_${idx}_${pin.frame}`} position={pin.pos}>
            <mesh>
              <sphereGeometry args={[0.055, 14, 14]} />
              <meshStandardMaterial
                color="#fffbeb"
                emissive="#f59e0b"
                emissiveIntensity={2.2}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.01, 0.01, 0.5, 8]} />
              <meshStandardMaterial
                color="#f59e0b"
                emissive="#f59e0b"
                emissiveIntensity={1.9}
                toneMapped={false}
              />
            </mesh>
            <mesh
              name="pin_ring"
              position={[0, -pin.pos[1] + 0.016, 0]}
              rotation={[-Math.PI * 0.5, 0, 0]}
            >
              <ringGeometry args={[0.16, 0.23, 28]} />
              <meshStandardMaterial
                color="#f59e0b"
                emissive="#f59e0b"
                emissiveIntensity={1.9}
                side={THREE.DoubleSide}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Live Hover Calibration Reticle */}
      {activeTool !== 'inspect' && hoverWorldPos && (
        <group position={[hoverWorldPos[0], 0, hoverWorldPos[2]]}>
          {/* Vertical Drop Preview */}
          <mesh position={[0, Math.max(0.02, hoverWorldPos[1]) * 0.5 + 0.015, 0]}>
            <cylinderGeometry
              args={[0.009, 0.009, Math.max(0.03, hoverWorldPos[1]), 8]}
            />
            <meshStandardMaterial
              color={hoverColor}
              emissive={hoverColor}
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
          {hoverWorldPos[1] > 0.02 && (
            <mesh position={[0, hoverWorldPos[1], 0]}>
              <sphereGeometry args={[0.032, 12, 12]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive={hoverColor}
                emissiveIntensity={2.2}
                toneMapped={false}
              />
            </mesh>
          )}
          {/* Ground Crosshair Ring */}
          <mesh
            ref={hoverRingRef}
            position={[0, 0.019, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <ringGeometry args={[0.14, 0.19, 32]} />
            <meshStandardMaterial
              color={hoverColor}
              emissive={hoverColor}
              emissiveIntensity={1.9}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          {/* Preview Dashed/Thin Line Along X for Offside Tools */}
          {(activeTool === 'offside_defender' || activeTool === 'offside_attacker') && (
            <mesh position={[0, 0.014, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
              <planeGeometry args={[0.024, PITCH.WIDTH]} />
              <meshBasicMaterial
                color={hoverColor}
                transparent
                opacity={0.45}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
};
