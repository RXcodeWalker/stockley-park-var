import React, { MutableRefObject, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { evaluateBallState } from '../engine/poseInterpolator';
import { PlaybackRefState } from '../types/ui';
import { BallKeyframe, PITCH } from '../types/var';
import { createFootballTexture } from './textures';

export interface BallMeshProps {
  ballKeyframes: BallKeyframe[];
  playbackRef: MutableRefObject<PlaybackRefState>;
  showBylineTangent?: boolean;
}

export const BallMesh: React.FC<BallMeshProps> = ({
  ballKeyframes,
  playbackRef,
  showBylineTangent = false,
}) => {
  const ballTexture = useMemo(() => createFootballTexture(), []);
  const ballMeshRef = useRef<THREE.Mesh>(null);
  const tangentGroupRef = useRef<THREE.Group>(null);
  const projCylinderRef = useRef<THREE.Mesh>(null);
  const equatorRingRef = useRef<THREE.Mesh>(null);
  const spinAxisVec = useMemo(() => new THREE.Vector3(0, 0, 1), []);

  useFrame(() => {
    const state = evaluateBallState(ballKeyframes, playbackRef.current.timeSec);
    const [bx, by, bz] = state.pos;

    if (ballMeshRef.current) {
      ballMeshRef.current.position.set(bx, by, bz);
      spinAxisVec.set(state.spinAxis[0], state.spinAxis[1], state.spinAxis[2]);
      if (spinAxisVec.lengthSq() < 1e-6) {
        spinAxisVec.set(0, 0, 1);
      } else {
        spinAxisVec.normalize();
      }
      ballMeshRef.current.quaternion.setFromAxisAngle(spinAxisVec, state.spinAngle);
    }

    if (showBylineTangent && tangentGroupRef.current) {
      tangentGroupRef.current.position.set(bx, 0, bz);
      const dropH = Math.max(0.02, by);
      if (projCylinderRef.current) {
        projCylinderRef.current.position.set(0, dropH * 0.5 + 0.004, 0);
        projCylinderRef.current.scale.set(1, dropH, 1);
      }
      if (equatorRingRef.current) {
        equatorRingRef.current.position.set(0, by, 0);
      }
    }
  });

  const r = PITCH.BALL_RADIUS; // 0.11m

  return (
    <group name="match_ball_group">
      {/* Match Football */}
      <mesh ref={ballMeshRef} castShadow receiveShadow>
        <sphereGeometry args={[r, 32, 24]} />
        <meshStandardMaterial
          map={ballTexture}
          roughness={0.34}
          metalness={0.05}
        />
      </mesh>

      {/* Millimeter Overhang Vertical Tangent Projection for Byline / Goal-Line Calls */}
      {showBylineTangent && (
        <group ref={tangentGroupRef}>
          {/* Translucent Vertical Cylinder Projecting Ball Equator Straight to Turf */}
          <mesh ref={projCylinderRef} position={[0, r * 0.5, 0]}>
            <cylinderGeometry args={[r, r, 1, 36, 1, true]} />
            <meshBasicMaterial
              color="#00e5ff"
              transparent
              opacity={0.26}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>

          {/* Outer Vertical Tangent Ring (X-Y Plane Around Ball Diameter) */}
          <mesh ref={equatorRingRef} position={[0, r, 0]}>
            <torusGeometry args={[r + 0.003, 0.0045, 10, 48]} />
            <meshStandardMaterial
              color="#00e5ff"
              emissive="#00e5ff"
              emissiveIntensity={2.1}
              toneMapped={false}
            />
          </mesh>

          {/* Horizontal Equator Halo Ring */}
          <mesh position={[0, 0.009, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <ringGeometry args={[r - 0.006, r + 0.014, 48]} />
            <meshStandardMaterial
              color="#00e5ff"
              emissive="#00e5ff"
              emissiveIntensity={1.9}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>

          {/* Exact Leading & Trailing Tangent Laser Ticks (x = ±0.11m) */}
          <mesh position={[-r, 0.011, 0]}>
            <boxGeometry args={[0.008, 0.006, 0.45]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#f59e0b"
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[r, 0.011, 0]}>
            <boxGeometry args={[0.008, 0.006, 0.45]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#f59e0b"
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
