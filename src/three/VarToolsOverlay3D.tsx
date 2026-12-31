import React, { useEffect, useMemo, useRef } from 'react';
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

const CURTAIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CURTAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uHeight;
  uniform float uTickStep;
  uniform float uDashed;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float h = vUv.y;

    // Smooth vertical glass gradient: luminous anchor near turf, feather out toward top
    float baseBoost = exp(-h * 5.2) * 0.85;
    float midBody = (1.0 - smoothstep(0.0, 0.98, h)) * 0.42;
    float topFade = 1.0 - smoothstep(0.76, 1.0, h);
    float bottomFeather = smoothstep(0.0, 0.015, h);

    // Subtle broadcast height calibration ticks (fine horizontal optical hairlines)
    float heightMeters = h * uHeight;
    float tickFrac = fract(heightMeters / max(0.05, uTickStep));
    float tickLine = 1.0 - smoothstep(0.0, 0.032, min(tickFrac, 1.0 - tickFrac));
    float tickFade = (1.0 - smoothstep(0.0, 0.96, h)) * smoothstep(0.04, 0.12, h);

    // Subtle horizontal optical scan weave (very restrained)
    float scanWave = 0.92 + 0.08 * sin(heightMeters * 28.0 - uTime * 1.4);

    // Optional dashed projection pattern along pitch width (world Z)
    float dashMask = 1.0;
    if (uDashed > 0.5) {
      float zSeg = fract((vWorldPos.z + 50.0) / 1.6);
      dashMask = mix(0.28, 1.0, smoothstep(0.06, 0.12, zSeg) * (1.0 - smoothstep(0.62, 0.68, zSeg)));
    }

    // Ultra-crisp optical edge hairlines at base seam & subtle top bound
    float baseSeam = (1.0 - smoothstep(0.0, 0.022, h)) * 0.9;
    float topRim = smoothstep(0.955, 0.985, h) * (1.0 - smoothstep(0.985, 1.0, h)) * 0.5;

    float alpha = (baseBoost + midBody + tickLine * 0.28 * tickFade + baseSeam + topRim) * topFade * bottomFeather * scanWave * dashMask * uOpacity;
    alpha = clamp(alpha, 0.0, 0.72);

    // Keep curtain color strictly under bloom threshold (1.22) so zero blown-out neon haze
    vec3 col = uColor * (0.86 + baseSeam * 0.34 + tickLine * 0.24 * tickFade);
    gl_FragColor = vec4(col, alpha);
  }
`;

const FOOTPRINT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FOOTPRINT_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    // Gaussian-like cross-axis falloff for realistic optical turf scatter
    float d = abs(vUv.x - 0.5) * 2.0;
    float falloff = exp(-d * d * 5.2);
    float edgeClamp = 1.0 - smoothstep(0.84, 1.0, d);
    float alpha = falloff * edgeClamp * uOpacity;
    // Stay below bloom threshold so the crisp laser core handles selective bloom
    gl_FragColor = vec4(uColor * 0.95, alpha);
  }
`;

const MARGIN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MARGIN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uStripeFreq;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    // Subtle diagonal broadcast hatch lines like real Premier League SAOT margin fills
    float diag = fract((vWorldPos.x + vWorldPos.z * 0.48) * uStripeFreq);
    float stripe = smoothstep(0.32, 0.38, diag) * (1.0 - smoothstep(0.58, 0.64, diag));
    // Soft emphasis near the two bounding lines (u = 0 and u = 1)
    float edgeDist = min(vUv.x, 1.0 - vUv.x);
    float edgeBoost = exp(-edgeDist * 10.0) * 0.55;
    float alpha = (0.48 + stripe * 0.42 + edgeBoost) * uOpacity;
    gl_FragColor = vec4(uColor * 0.92, clamp(alpha, 0.0, 0.45));
  }
`;

const DISC_GLOW_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DISC_GLOW_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    float glow = exp(-r * r * 4.0) * (1.0 - smoothstep(0.85, 1.0, r));
    gl_FragColor = vec4(uColor * 0.92, glow * uOpacity);
  }
`;

function createOpticalCurtainMaterial(
  colorHex: string,
  opacity: number,
  height: number,
  tickStep = 0.5,
  dashed = false
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: CURTAIN_VERTEX_SHADER,
    fragmentShader: CURTAIN_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uHeight: { value: height },
      uTickStep: { value: tickStep },
      uDashed: { value: dashed ? 1.0 : 0.0 },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
}

function createGroundFootprintMaterial(colorHex: string, opacity = 0.42): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FOOTPRINT_VERTEX_SHADER,
    fragmentShader: FOOTPRINT_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function createMarginStripMaterial(
  colorHex: string,
  opacity = 0.2,
  stripeFreq = 3.2
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: MARGIN_VERTEX_SHADER,
    fragmentShader: MARGIN_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uStripeFreq: { value: stripeFreq },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
}

function createDiscGlowMaterial(colorHex: string, opacity = 0.35): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: DISC_GLOW_VERTEX_SHADER,
    fragmentShader: DISC_GLOW_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

const CardinalReticleTicks: React.FC<{
  innerRadius: number;
  length: number;
  thickness?: number;
  color: string;
  emissiveIntensity?: number;
  y?: number;
}> = ({ innerRadius, length, thickness = 0.012, color, emissiveIntensity = 1.48, y = 0.02 }) => {
  const mid = innerRadius + length * 0.5;
  return (
    <group position={[0, y, 0]}>
      <mesh position={[mid, 0, 0]}>
        <boxGeometry args={[length, 0.004, thickness]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={emissiveIntensity}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[-mid, 0, 0]}>
        <boxGeometry args={[length, 0.004, thickness]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={emissiveIntensity}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0, mid]}>
        <boxGeometry args={[thickness, 0.004, length]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={emissiveIntensity}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0, -mid]}>
        <boxGeometry args={[thickness, 0.004, length]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={emissiveIntensity}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

const OffsideLineAssembly: React.FC<{
  lineX: number;
  point: [number, number, number] | null;
  color: string;
}> = ({ lineX, point, color }) => {
  const dropY = point ? Math.max(0.02, point[1]) : 0;
  const dropZ = point ? point[2] : 0;

  const { footprintMat, curtainMat, discGlowMat } = useMemo(() => {
    return {
      footprintMat: createGroundFootprintMaterial(color, 0.44),
      curtainMat: createOpticalCurtainMaterial(color, 0.24, 1.9, 0.5, false),
      discGlowMat: createDiscGlowMaterial(color, 0.34),
    };
  }, [color]);

  useEffect(() => {
    return () => {
      footprintMat.dispose();
      curtainMat.dispose();
      discGlowMat.dispose();
    };
  }, [footprintMat, curtainMat, discGlowMat]);

  useFrame(({ clock }) => {
    curtainMat.uniforms.uTime.value = clock.getElapsedTime();
  });

  return (
    <group>
      {/* Feathered Additive Ground Optical Footprint */}
      <mesh position={[lineX, 0.012, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
        <planeGeometry args={[0.32, PITCH.WIDTH]} />
        <primitive object={footprintMat} attach="material" />
      </mesh>

      {/* Razor-Crisp Laser Core Line Across Full Pitch Width (tuned for selective bloom threshold 1.22) */}
      <mesh position={[lineX, 0.016, 0]}>
        <boxGeometry args={[0.022, 0.006, PITCH.WIDTH]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive={color}
          emissiveIntensity={1.58}
          toneMapped={false}
        />
      </mesh>

      {/* Subtle Feathered Optical Vertical Projection Curtain */}
      <mesh position={[lineX, 0.95, 0]} rotation={[0, Math.PI * 0.5, 0]}>
        <planeGeometry args={[PITCH.WIDTH, 1.9]} />
        <primitive object={curtainMat} attach="material" />
      </mesh>

      {/* Vertical Plumb Drop Assembly & Optical Caliper Marker from Snapped Body Part */}
      {point && (
        <group position={[lineX, 0, dropZ]}>
          {/* Outer Soft Plumb Sleeve */}
          <mesh position={[0, dropY * 0.5 + 0.015, 0]}>
            <cylinderGeometry args={[0.024, 0.024, Math.max(0.02, dropY), 12]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          {/* Razor Plumb Core */}
          <mesh position={[0, dropY * 0.5 + 0.015, 0]}>
            <cylinderGeometry args={[0.008, 0.008, Math.max(0.02, dropY), 10]} />
            <meshStandardMaterial
              color="#f8fafc"
              emissive={color}
              emissiveIntensity={1.65}
              toneMapped={false}
            />
          </mesh>

          {/* Optical Body-Part Calibration Cursor (micro-core + caliper ring) */}
          <group position={[0, dropY, 0]}>
            <mesh>
              <sphereGeometry args={[0.028, 16, 16]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive={color}
                emissiveIntensity={1.72}
                toneMapped={false}
              />
            </mesh>
            <mesh rotation={[0, Math.PI * 0.5, 0]}>
              <torusGeometry args={[0.068, 0.0045, 10, 32]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={1.45}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* Turf Optical Footprint Disc */}
          <mesh position={[0, 0.015, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <planeGeometry args={[0.42, 0.42]} />
            <primitive object={discGlowMat} attach="material" />
          </mesh>
          {/* Concentric Turf Plumb Target Rings */}
          <mesh position={[0, 0.019, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <ringGeometry args={[0.072, 0.098, 32]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={1.52}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 0.018, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <ringGeometry args={[0.135, 0.148, 32]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={0.5}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <CardinalReticleTicks
            innerRadius={0.105}
            length={0.075}
            thickness={0.01}
            color={color}
            emissiveIntensity={1.45}
            y={0.02}
          />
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

  useEffect(() => {
    return () => {
      badgeTexture.dispose();
    };
  }, [badgeTexture]);

  const r = PITCH.BALL_RADIUS; // 0.11m
  const [bx, by, bz] = glt.ballCenterPos;
  const gx = glt.goalLineX;
  const accent = glt.isGoal ? '#10b981' : '#ff2e4c';
  const dropY = Math.max(0.03, by);

  const { goalCurtainMat, goalFootprintMat, spanFootprintMat } = useMemo(() => {
    return {
      goalCurtainMat: createOpticalCurtainMaterial(accent, 0.34, PITCH.GOAL_HEIGHT, 0.4, false),
      goalFootprintMat: createGroundFootprintMaterial('#00e5ff', 0.42),
      spanFootprintMat: createGroundFootprintMaterial(accent, 0.38),
    };
  }, [accent]);

  useEffect(() => {
    return () => {
      goalCurtainMat.dispose();
      goalFootprintMat.dispose();
      spanFootprintMat.dispose();
    };
  }, [goalCurtainMat, goalFootprintMat, spanFootprintMat]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    goalCurtainMat.uniforms.uTime.value = t;
    if (pulseRef.current) {
      const s = 1 + Math.sin(t * 4.0) * 0.06;
      pulseRef.current.scale.set(s, s, 1);
    }
  });

  const dxFromGoalLine = Math.abs(bx - gx);
  const intersectsGoalPlane = dxFromGoalLine < r;
  const sliceRadius = intersectsGoalPlane
    ? Math.sqrt(Math.max(0.0001, r * r - dxFromGoalLine * dxFromGoalLine))
    : 0;

  const overhangStart = bx - r;
  const overhangEnd = bx + r;
  const spanMin = Math.min(overhangStart, gx);
  const spanMax = Math.max(overhangEnd, gx);
  const spanLen = Math.max(0.02, spanMax - spanMin);
  const spanMid = (spanMin + spanMax) * 0.5;

  return (
    <group name="glt_hawkeye_replay_3d">
      {/* Feathered Goal-Line Optical Turf Footprint */}
      <mesh position={[gx, 0.013, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
        <planeGeometry args={[0.26, PITCH.GOAL_HALF_WIDTH * 2 + 2.6]} />
        <primitive object={goalFootprintMat} attach="material" />
      </mesh>
      {/* Crisp Goal-Line Calibration Laser at x = gltTruth.goalLineX */}
      <mesh position={[gx, 0.018, 0]}>
        <boxGeometry args={[0.016, 0.008, PITCH.GOAL_HALF_WIDTH * 2 + 2.4]} />
        <meshStandardMaterial
          color="#e0f2fe"
          emissive="#00e5ff"
          emissiveIntensity={1.65}
          toneMapped={false}
        />
      </mesh>
      {/* Volumetric Feathered Goal-Line Optical Plane */}
      <mesh position={[gx, PITCH.GOAL_HEIGHT * 0.5, 0]} rotation={[0, Math.PI * 0.5, 0]}>
        <planeGeometry args={[PITCH.GOAL_HALF_WIDTH * 2 + 0.8, PITCH.GOAL_HEIGHT]} />
        <primitive object={goalCurtainMat} attach="material" />
      </mesh>
      <mesh position={[gx, PITCH.GOAL_HEIGHT + 0.015, 0]}>
        <boxGeometry args={[0.012, 0.006, PITCH.GOAL_HALF_WIDTH * 2 + 0.8]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.42}
          toneMapped={false}
        />
      </mesh>

      {/* Millimeter Cross-Section Torus Ring Projected onto Goal-Line Plane (x = gx) */}
      <mesh position={[gx, by, bz]} rotation={[0, Math.PI * 0.5, 0]}>
        <torusGeometry args={[r + 0.004, 0.0038, 12, 56]} />
        <meshStandardMaterial
          color="#e0f2fe"
          emissive="#00e5ff"
          emissiveIntensity={1.6}
          toneMapped={false}
        />
      </mesh>

      {/* Exact Goal-Plane Intersection Slice Torus When Ball Overlaps Line */}
      {intersectsGoalPlane && sliceRadius > 0.006 && (
        <mesh position={[gx, by, bz]} rotation={[0, Math.PI * 0.5, 0]}>
          <torusGeometry args={[sliceRadius, 0.0048, 12, 56]} />
          <meshStandardMaterial
            color="#fef3c7"
            emissive="#f59e0b"
            emissiveIntensity={1.72}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Translucent Optical Hawk-Eye Calibration Sphere at gltTruth.ballCenterPos */}
      <group position={[bx, by, bz]}>
        <mesh>
          <sphereGeometry args={[r, 32, 24]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.15}
            transparent
            opacity={0.38}
            roughness={0.2}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        {/* Geodesic Hawk-Eye Wireframe Cage */}
        <mesh>
          <icosahedronGeometry args={[r * 1.006, 2]} />
          <meshBasicMaterial
            color="#f8fafc"
            wireframe
            transparent
            opacity={0.36}
            depthWrite={false}
          />
        </mesh>
        {/* Equator & Meridian Calibration Torus Rings Around Sphere */}
        <mesh>
          <torusGeometry args={[r + 0.003, 0.0032, 10, 56]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.55}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[r + 0.003, 0.0028, 10, 56]} />
          <meshStandardMaterial
            color="#00e5ff"
            emissive="#00e5ff"
            emissiveIntensity={1.48}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Turf Plumb Line + Overhang Measurement Bar + Target Ring */}
      <group position={[0, 0, bz]}>
        {/* Vertical Plumb Drop Pillar */}
        <mesh position={[bx, dropY * 0.5 + 0.015, 0]}>
          <cylinderGeometry args={[0.006, 0.006, dropY, 10]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.5}
            toneMapped={false}
          />
        </mesh>
        {/* Soft Clearance Foot Glow */}
        <mesh position={[spanMid, 0.014, 0]} rotation={[-Math.PI * 0.5, 0, Math.PI * 0.5]}>
          <planeGeometry args={[0.18, spanLen]} />
          <primitive object={spanFootprintMat} attach="material" />
        </mesh>
        {/* Turf Millimeter Clearance Span Strip */}
        <mesh position={[spanMid, 0.019, 0]}>
          <boxGeometry args={[spanLen, 0.006, 0.026]} />
          <meshStandardMaterial
            color="#f8fafc"
            emissive={accent}
            emissiveIntensity={1.52}
            toneMapped={false}
          />
        </mesh>
        {/* Ball Turf Shadow Projection Ring */}
        <mesh
          ref={pulseRef}
          position={[bx, 0.02, 0]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <ringGeometry args={[r - 0.006, r + 0.016, 40]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.56}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        {/* Trailing & Leading Ball Tangent Ticks */}
        <mesh position={[bx - r, 0.022, 0]}>
          <boxGeometry args={[0.006, 0.008, 0.34]} />
          <meshStandardMaterial
            color="#fef3c7"
            emissive="#f59e0b"
            emissiveIntensity={1.58}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[bx + r, 0.022, 0]}>
          <boxGeometry args={[0.006, 0.008, 0.34]} />
          <meshStandardMaterial
            color="#fef3c7"
            emissive="#f59e0b"
            emissiveIntensity={1.58}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Telemetry Leader Line + Floating Hawk-Eye GLT Readout Billboard */}
      <mesh position={[bx, by + r + 0.14, bz]}>
        <cylinderGeometry args={[0.004, 0.004, 0.26, 8]} />
        <meshStandardMaterial
          color="#00e5ff"
          emissive="#00e5ff"
          emissiveIntensity={1.45}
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

  // Cached, properly disposed optical projection ShaderMaterials
  const materials = useMemo(() => {
    return {
      saotDefCurtain: createOpticalCurtainMaterial('#3b82f6', 0.44, 2.2, 0.5, false),
      saotAttCurtain: createOpticalCurtainMaterial('#ff2e4c', 0.44, 2.2, 0.5, false),
      saotDefFootprint: createGroundFootprintMaterial('#3b82f6', 0.48),
      saotAttFootprint: createGroundFootprintMaterial('#ff2e4c', 0.48),
      saotMarginOffside: createMarginStripMaterial('#ff2e4c', 0.22, 3.5),
      saotMarginOnside: createMarginStripMaterial('#10b981', 0.2, 3.5),
      manualMarginOffside: createMarginStripMaterial('#ff2e4c', 0.2, 3.8),
      manualMarginOnside: createMarginStripMaterial('#10b981', 0.18, 3.8),
      toleranceFootprint: createGroundFootprintMaterial('#00e5ff', 0.34),
      gtDefCurtain: createOpticalCurtainMaterial('#10b981', 0.4, 2.1, 0.5, true),
      gtAttCurtain: createOpticalCurtainMaterial('#fbbf24', 0.4, 2.1, 0.5, true),
      gtMarginOffside: createMarginStripMaterial('#fbbf24', 0.22, 3.2),
      gtMarginOnside: createMarginStripMaterial('#10b981', 0.2, 3.2),
      gtSpatialGlow: createDiscGlowMaterial('#10b981', 0.36),
      boundaryCyanCurtain: createOpticalCurtainMaterial('#00e5ff', 0.3, 1.1, 0.25, false),
      boundaryCyanFootprint: createGroundFootprintMaterial('#00e5ff', 0.42),
      boundaryAmberFootprint: createGroundFootprintMaterial('#f59e0b', 0.44),
      boundaryGoalCurtain: createOpticalCurtainMaterial('#00e5ff', 0.34, PITCH.GOAL_HEIGHT, 0.4, false),
      pinGlow: createDiscGlowMaterial('#f59e0b', 0.34),
      hoverLineDef: createGroundFootprintMaterial('#3b82f6', 0.52),
      hoverLineAtt: createGroundFootprintMaterial('#ff2e4c', 0.52),
      hoverDiscDef: createDiscGlowMaterial('#3b82f6', 0.32),
      hoverDiscAtt: createDiscGlowMaterial('#ff2e4c', 0.32),
      hoverDiscPin: createDiscGlowMaterial('#f59e0b', 0.36),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    materials.saotDefCurtain.uniforms.uTime.value = t;
    materials.saotAttCurtain.uniforms.uTime.value = t;
    materials.gtDefCurtain.uniforms.uTime.value = t;
    materials.gtAttCurtain.uniforms.uTime.value = t;
    materials.boundaryCyanCurtain.uniforms.uTime.value = t;
    materials.boundaryGoalCurtain.uniforms.uTime.value = t;

    const s = 1 + Math.sin(t * 4.5) * 0.12;
    if (pulseGroupRef.current) {
      for (let i = 0; i < pulseGroupRef.current.children.length; i++) {
        const marker = pulseGroupRef.current.children[i];
        const ring = marker.getObjectByName('pin_ring');
        if (ring) ring.scale.set(s, s, 1);
      }
    }
    if (hoverRingRef.current) {
      const hs = 1 + Math.sin(t * 6.0) * 0.08;
      hoverRingRef.current.scale.set(hs, hs, 1);
    }
    if (gtRingRef.current) {
      const gs = 1 + Math.sin(t * 3.6) * 0.1;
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

  const hoverDiscMat =
    activeTool === 'offside_defender'
      ? materials.hoverDiscDef
      : activeTool === 'offside_attacker'
        ? materials.hoverDiscAtt
        : materials.hoverDiscPin;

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
            <primitive
              object={isManualOffside ? materials.manualMarginOffside : materials.manualMarginOnside}
              attach="material"
            />
          </mesh>
          {/* 5cm Tolerance Optical Band Immediately Forward of Defender Line */}
          <mesh position={[defX + 0.025, 0.013, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <planeGeometry args={[0.09, PITCH.WIDTH]} />
            <primitive object={materials.toleranceFootprint} attach="material" />
          </mesh>
        </group>
      )}

      {/* SAOT 3D Volumetric Optical Projection Curtain Walls */}
      {saotTruth && (
        <group name="saot_curtain_walls">
          {/* Defender SAOT Curtain (Blue) */}
          <group position={[saotTruth.defenderLineX, 0, 0]}>
            <mesh position={[0, 1.1, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <planeGeometry args={[PITCH.WIDTH, 2.2]} />
              <primitive object={materials.saotDefCurtain} attach="material" />
            </mesh>
            <mesh position={[0, 0.012, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
              <planeGeometry args={[0.36, PITCH.WIDTH]} />
              <primitive object={materials.saotDefFootprint} attach="material" />
            </mesh>
            <mesh position={[0, 0.017, 0]}>
              <boxGeometry args={[0.02, 0.006, PITCH.WIDTH]} />
              <meshStandardMaterial
                color="#dbeafe"
                emissive="#3b82f6"
                emissiveIntensity={1.55}
                toneMapped={false}
              />
            </mesh>
            {/* Ultra-fine feathered top optical rail */}
            <mesh position={[0, 2.18, 0]}>
              <boxGeometry args={[0.01, 0.005, PITCH.WIDTH]} />
              <meshBasicMaterial color="#93c5fd" transparent opacity={0.35} depthWrite={false} />
            </mesh>
          </group>

          {/* Attacker SAOT Curtain (Red) */}
          <group position={[saotTruth.attackerLineX, 0, 0]}>
            <mesh position={[0, 1.1, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <planeGeometry args={[PITCH.WIDTH, 2.2]} />
              <primitive object={materials.saotAttCurtain} attach="material" />
            </mesh>
            <mesh position={[0, 0.012, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
              <planeGeometry args={[0.36, PITCH.WIDTH]} />
              <primitive object={materials.saotAttFootprint} attach="material" />
            </mesh>
            <mesh position={[0, 0.017, 0]}>
              <boxGeometry args={[0.02, 0.006, PITCH.WIDTH]} />
              <meshStandardMaterial
                color="#ffe4e6"
                emissive="#ff2e4c"
                emissiveIntensity={1.55}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 2.18, 0]}>
              <boxGeometry args={[0.01, 0.005, PITCH.WIDTH]} />
              <meshBasicMaterial color="#fda4af" transparent opacity={0.35} depthWrite={false} />
            </mesh>
          </group>

          {/* SAOT Hatched Ground Margin Fill */}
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
            <primitive
              object={saotTruth.isOffside ? materials.saotMarginOffside : materials.saotMarginOnside}
              attach="material"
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
              <primitive object={materials.gtDefCurtain} attach="material" />
            </mesh>
            {dashedZOffsets.map((z) => (
              <mesh key={`gt_def_${z}`} position={[0, 0.022, z]}>
                <boxGeometry args={[0.032, 0.007, 0.92]} />
                <meshStandardMaterial
                  color="#d1fae5"
                  emissive="#10b981"
                  emissiveIntensity={1.62}
                  toneMapped={false}
                />
              </mesh>
            ))}
            <mesh position={[0, 2.08, 0]}>
              <boxGeometry args={[0.012, 0.006, PITCH.WIDTH]} />
              <meshBasicMaterial color="#6ee7b7" transparent opacity={0.4} depthWrite={false} />
            </mesh>
          </group>

          {/* Official Attacker Line (Gold) */}
          <group position={[officialOffsideTruth.attackerLineX, 0, 0]}>
            <mesh position={[0, 1.05, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <planeGeometry args={[PITCH.WIDTH, 2.1]} />
              <primitive object={materials.gtAttCurtain} attach="material" />
            </mesh>
            {dashedZOffsets.map((z) => (
              <mesh key={`gt_att_${z}`} position={[0, 0.022, z]}>
                <boxGeometry args={[0.032, 0.007, 0.92]} />
                <meshStandardMaterial
                  color="#fef9c3"
                  emissive="#f59e0b"
                  emissiveIntensity={1.62}
                  toneMapped={false}
                />
              </mesh>
            ))}
            <mesh position={[0, 2.08, 0]}>
              <boxGeometry args={[0.012, 0.006, PITCH.WIDTH]} />
              <meshBasicMaterial color="#fde68a" transparent opacity={0.4} depthWrite={false} />
            </mesh>
          </group>

          {/* Official Margin Hatched Ground Strip */}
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
            <primitive
              object={officialOffsideTruth.isOffside ? materials.gtMarginOffside : materials.gtMarginOnside}
              attach="material"
            />
          </mesh>
        </group>
      )}

      {/* Official Ground-Truth Spatial / Contact Focus Marker (Proof Mode Only) */}
      {officialSpatialTruth?.focusPoint && (
        <group name="official_ground_truth_spatial" position={officialSpatialTruth.focusPoint}>
          <mesh>
            <sphereGeometry args={[0.048, 16, 16]} />
            <meshStandardMaterial
              color="#ecfdf5"
              emissive="#10b981"
              emissiveIntensity={1.7}
              toneMapped={false}
            />
          </mesh>
          <mesh rotation={[Math.PI * 0.5, 0, 0]}>
            <torusGeometry args={[0.095, 0.005, 10, 32]} />
            <meshStandardMaterial
              color="#34d399"
              emissive="#10b981"
              emissiveIntensity={1.48}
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
                0.009,
                0.009,
                Math.max(0.35, 1.35 - officialSpatialTruth.focusPoint[1]),
                10,
              ]}
            />
            <meshStandardMaterial
              color="#34d399"
              emissive="#10b981"
              emissiveIntensity={1.48}
              toneMapped={false}
            />
          </mesh>
          <mesh
            position={[0, -officialSpatialTruth.focusPoint[1] + 0.017, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <planeGeometry args={[0.92, 0.92]} />
            <primitive object={materials.gtSpatialGlow} attach="material" />
          </mesh>
          <mesh
            ref={gtRingRef}
            position={[0, -officialSpatialTruth.focusPoint[1] + 0.024, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <ringGeometry args={[0.24, 0.285, 40]} />
            <meshStandardMaterial
              color="#10b981"
              emissive="#10b981"
              emissiveIntensity={1.58}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh
            position={[0, -officialSpatialTruth.focusPoint[1] + 0.022, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <ringGeometry args={[0.41, 0.435, 40]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={1.46}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <group position={[0, -officialSpatialTruth.focusPoint[1], 0]}>
            <CardinalReticleTicks
              innerRadius={0.295}
              length={0.11}
              thickness={0.012}
              color="#10b981"
              emissiveIntensity={1.46}
              y={0.024}
            />
          </group>
        </group>
      )}

      {/* Boundary Line Calibration Lasers */}
      {calibration.lineLaserEnabled && (
        <group name="boundary_line_lasers">
          {lineType === '18_yard' && (
            <>
              <mesh position={[PITCH.RIGHT_BOX_LINE_X, 0.012, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
                <planeGeometry args={[0.24, PITCH.RIGHT_BOX_HALF_Z * 2 + 8]} />
                <primitive object={materials.boundaryCyanFootprint} attach="material" />
              </mesh>
              <mesh position={[PITCH.RIGHT_BOX_LINE_X, 0.015, 0]}>
                <boxGeometry args={[0.015, 0.006, PITCH.RIGHT_BOX_HALF_Z * 2 + 8]} />
                <meshStandardMaterial
                  color="#e0f2fe"
                  emissive="#00e5ff"
                  emissiveIntensity={1.45}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[PITCH.RIGHT_BOX_LINE_X - 0.06, 0.013, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
                <planeGeometry args={[0.26, PITCH.RIGHT_BOX_HALF_Z * 2 + 10]} />
                <primitive object={materials.boundaryAmberFootprint} attach="material" />
              </mesh>
              <mesh position={[PITCH.RIGHT_BOX_LINE_X - 0.06, 0.017, 0]}>
                <boxGeometry args={[0.018, 0.007, PITCH.RIGHT_BOX_HALF_Z * 2 + 10]} />
                <meshStandardMaterial
                  color="#fef3c7"
                  emissive="#f59e0b"
                  emissiveIntensity={1.58}
                  toneMapped={false}
                />
              </mesh>
              {/* Feathered Optical Vertical Plane at Outer 18-Yard Edge */}
              <mesh
                position={[PITCH.RIGHT_BOX_LINE_X - 0.06, 0.55, 0]}
                rotation={[0, Math.PI * 0.5, 0]}
              >
                <planeGeometry args={[PITCH.RIGHT_BOX_HALF_Z * 2 + 6, 1.1]} />
                <primitive object={materials.boundaryCyanCurtain} attach="material" />
              </mesh>
              {/* Side Penalty Box Boundary Extensions (z = ±20.16) */}
              {([-PITCH.RIGHT_BOX_HALF_Z, PITCH.RIGHT_BOX_HALF_Z] as const).map((bz) => (
                <mesh key={`box_z_${bz}`} position={[44.25, 0.016, bz]}>
                  <boxGeometry args={[16.5, 0.006, 0.018]} />
                  <meshStandardMaterial
                    color="#00e5ff"
                    emissive="#00e5ff"
                    emissiveIntensity={1.42}
                    toneMapped={false}
                  />
                </mesh>
              ))}
            </>
          )}

          {lineType === 'goal_line' && (
            <>
              <mesh position={[PITCH.RIGHT_GOAL_LINE_X, 0.013, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
                <planeGeometry args={[0.28, PITCH.GOAL_HALF_WIDTH * 2 + 4]} />
                <primitive object={materials.boundaryCyanFootprint} attach="material" />
              </mesh>
              <mesh position={[PITCH.RIGHT_GOAL_LINE_X, 0.018, 0]}>
                <boxGeometry args={[0.018, 0.007, PITCH.GOAL_HALF_WIDTH * 2 + 4]} />
                <meshStandardMaterial
                  color="#e0f2fe"
                  emissive="#00e5ff"
                  emissiveIntensity={1.6}
                  toneMapped={false}
                />
              </mesh>
              <mesh
                position={[PITCH.RIGHT_GOAL_LINE_X, PITCH.GOAL_HEIGHT * 0.5, 0]}
                rotation={[0, Math.PI * 0.5, 0]}
              >
                <planeGeometry args={[PITCH.GOAL_HALF_WIDTH * 2 + 1.5, PITCH.GOAL_HEIGHT]} />
                <primitive object={materials.boundaryGoalCurtain} attach="material" />
              </mesh>
              <mesh position={[PITCH.RIGHT_GOAL_LINE_X, PITCH.GOAL_HEIGHT + 0.02, 0]}>
                <boxGeometry args={[0.012, 0.006, PITCH.GOAL_HALF_WIDTH * 2 + 1.5]} />
                <meshStandardMaterial
                  color="#fde68a"
                  emissive="#f59e0b"
                  emissiveIntensity={1.44}
                  toneMapped={false}
                />
              </mesh>
            </>
          )}

          {(lineType === 'byline' || lineType === 'offside_plane' || !lineType) && (
            <>
              <mesh
                position={[
                  lineType === 'byline' ? PITCH.RIGHT_GOAL_LINE_X : incident.focusCenter[0],
                  0.013,
                  0,
                ]}
                rotation={[-Math.PI * 0.5, 0, 0]}
              >
                <planeGeometry args={[0.28, PITCH.WIDTH]} />
                <primitive object={materials.boundaryCyanFootprint} attach="material" />
              </mesh>
              <mesh position={[lineType === 'byline' ? PITCH.RIGHT_GOAL_LINE_X : incident.focusCenter[0], 0.018, 0]}>
                <boxGeometry args={[0.018, 0.007, PITCH.WIDTH]} />
                <meshStandardMaterial
                  color="#e0f2fe"
                  emissive="#00e5ff"
                  emissiveIntensity={1.55}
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
                <primitive object={materials.boundaryCyanCurtain} attach="material" />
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
              <sphereGeometry args={[0.036, 16, 16]} />
              <meshStandardMaterial
                color="#fffbeb"
                emissive="#f59e0b"
                emissiveIntensity={1.62}
                toneMapped={false}
              />
            </mesh>
            <mesh rotation={[Math.PI * 0.5, 0, 0]}>
              <torusGeometry args={[0.072, 0.0042, 10, 28]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={1.45}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.007, 0.007, 0.5, 8]} />
              <meshStandardMaterial
                color="#f59e0b"
                emissive="#f59e0b"
                emissiveIntensity={1.44}
                toneMapped={false}
              />
            </mesh>
            <mesh
              position={[0, -pin.pos[1] + 0.014, 0]}
              rotation={[-Math.PI * 0.5, 0, 0]}
            >
              <planeGeometry args={[0.56, 0.56]} />
              <primitive object={materials.pinGlow} attach="material" />
            </mesh>
            <mesh
              name="pin_ring"
              position={[0, -pin.pos[1] + 0.018, 0]}
              rotation={[-Math.PI * 0.5, 0, 0]}
            >
              <ringGeometry args={[0.15, 0.195, 36]} />
              <meshStandardMaterial
                color="#f59e0b"
                emissive="#f59e0b"
                emissiveIntensity={1.5}
                side={THREE.DoubleSide}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <group position={[0, -pin.pos[1], 0]}>
              <CardinalReticleTicks
                innerRadius={0.2}
                length={0.08}
                thickness={0.01}
                color="#f59e0b"
                emissiveIntensity={1.42}
                y={0.019}
              />
            </group>
          </group>
        ))}
      </group>

      {/* Live Hover Calibration Optical Reticle */}
      {activeTool !== 'inspect' && hoverWorldPos && (
        <group position={[hoverWorldPos[0], 0, hoverWorldPos[2]]}>
          {/* Vertical Drop Preview */}
          <mesh position={[0, Math.max(0.02, hoverWorldPos[1]) * 0.5 + 0.015, 0]}>
            <cylinderGeometry
              args={[0.006, 0.006, Math.max(0.03, hoverWorldPos[1]), 8]}
            />
            <meshStandardMaterial
              color={hoverColor}
              emissive={hoverColor}
              emissiveIntensity={1.52}
              toneMapped={false}
            />
          </mesh>
          {hoverWorldPos[1] > 0.02 && (
            <group position={[0, hoverWorldPos[1], 0]}>
              <mesh>
                <sphereGeometry args={[0.022, 14, 14]} />
                <meshStandardMaterial
                  color="#ffffff"
                  emissive={hoverColor}
                  emissiveIntensity={1.65}
                  toneMapped={false}
                />
              </mesh>
              <mesh rotation={[0, Math.PI * 0.5, 0]}>
                <torusGeometry args={[0.056, 0.0038, 10, 28]} />
                <meshStandardMaterial
                  color={hoverColor}
                  emissive={hoverColor}
                  emissiveIntensity={1.42}
                  toneMapped={false}
                />
              </mesh>
            </group>
          )}
          {/* Feathered Ground Optical Footprint Disc */}
          <mesh position={[0, 0.015, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <planeGeometry args={[0.48, 0.48]} />
            <primitive object={hoverDiscMat} attach="material" />
          </mesh>
          {/* Ground Crosshair Caliper Ring */}
          <mesh
            ref={hoverRingRef}
            position={[0, 0.019, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
          >
            <ringGeometry args={[0.135, 0.165, 36]} />
            <meshStandardMaterial
              color={hoverColor}
              emissive={hoverColor}
              emissiveIntensity={1.5}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <CardinalReticleTicks
            innerRadius={0.172}
            length={0.085}
            thickness={0.009}
            color={hoverColor}
            emissiveIntensity={1.42}
            y={0.02}
          />
          {/* Preview Feathered Laser Line Along Pitch Width for Offside Tools */}
          {(activeTool === 'offside_defender' || activeTool === 'offside_attacker') && (
            <>
              <mesh position={[0, 0.013, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
                <planeGeometry args={[0.22, PITCH.WIDTH]} />
                <primitive
                  object={activeTool === 'offside_defender' ? materials.hoverLineDef : materials.hoverLineAtt}
                  attach="material"
                />
              </mesh>
              <mesh position={[0, 0.016, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
                <planeGeometry args={[0.016, PITCH.WIDTH]} />
                <meshStandardMaterial
                  color="#f8fafc"
                  emissive={hoverColor}
                  emissiveIntensity={1.48}
                  toneMapped={false}
                />
              </mesh>
            </>
          )}
        </group>
      )}
    </group>
  );
};
