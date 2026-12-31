import * as THREE from 'three';

function mergeNonIndexedGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const normalized = parts.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    if (!ng.attributes.normal) {
      ng.computeVertexNormals();
    }
    totalVerts += ng.attributes.position.count;
    return ng;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const ng of normalized) {
    const posArr = ng.attributes.position.array as Float32Array;
    const normArr = ng.attributes.normal.array as Float32Array;
    positions.set(posArr, offset * 3);
    normals.set(normArr, offset * 3);
    offset += ng.attributes.position.count;
    ng.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Multi-part spectator torso silhouette:
 * - seated lower lap/hips base
 * - tapered hoodie/jacket torso
 * - rounded shoulder ridge
 * - slight hood/collar bulge behind neck
 */
export function createSpectatorTorsoGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Seated lap/base block
  const hips = new THREE.BoxGeometry(0.42, 0.24, 0.28);
  hips.translate(0, 0.12, 0.03);
  parts.push(hips);

  // Main upper torso / jacket (tapered wider at shoulders)
  const chest = new THREE.CylinderGeometry(0.22, 0.19, 0.48, 6, 1);
  chest.scale(1.12, 1.0, 0.72);
  chest.translate(0, 0.46, 0);
  parts.push(chest);

  // Rounded shoulders cap for crisp silhouette from broadcast angle
  const shoulders = new THREE.CylinderGeometry(0.11, 0.11, 0.46, 6, 1);
  shoulders.rotateZ(Math.PI * 0.5);
  shoulders.scale(1.0, 0.92, 1.08);
  shoulders.translate(0, 0.67, 0);
  parts.push(shoulders);

  // Hoodie / scarf collar bump
  const collar = new THREE.CylinderGeometry(0.13, 0.15, 0.1, 6, 1);
  collar.scale(1.05, 1.0, 0.95);
  collar.translate(0, 0.74, -0.015);
  parts.push(collar);

  const merged = mergeNonIndexedGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Spectator head silhouette slightly elongated with subtle hair/cap contour.
 */
export function createSpectatorHeadGeometry(): THREE.BufferGeometry {
  const head = new THREE.SphereGeometry(0.125, 7, 6);
  head.scale(0.92, 1.08, 0.96);
  head.translate(0, 0.91, 0.01);
  const nonIdx = head.toNonIndexed();
  head.dispose();
  return nonIdx;
}

/**
 * Raised/cheering arms pair anchored near the shoulders.
 * In vertex shader, uPartType == 2.0 smoothly pivots/lifts arms based on excitement.
 */
export function createSpectatorArmsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  for (const side of [-1, 1] as const) {
    // Upper arm angled slightly outward & upward
    const arm = new THREE.CylinderGeometry(0.055, 0.068, 0.46, 5, 1);
    arm.translate(0, 0.23, 0);
    arm.rotateZ(side * -0.28);
    arm.rotateX(0.12);
    arm.translate(side * 0.25, 0.62, 0.02);
    parts.push(arm);

    // Hand/forearm tip
    const fist = new THREE.SphereGeometry(0.055, 5, 4);
    fist.translate(side * 0.38, 1.05, 0.08);
    parts.push(fist);
  }

  const merged = mergeNonIndexedGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Simple empty plastic stadium seat geometry placed inside skipped seat gaps.
 */
export function createEmptySeatGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pan = new THREE.BoxGeometry(0.42, 0.08, 0.34);
  pan.translate(0, 0.04, 0.05);
  parts.push(pan);

  const back = new THREE.BoxGeometry(0.42, 0.42, 0.07);
  back.rotateX(-0.14);
  back.translate(0, 0.26, -0.14);
  parts.push(back);

  const merged = mergeNonIndexedGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

export const CROWD_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aSeatMeta; // x: phase, y: speed, z: cheerWeight, w: armsBias
  attribute vec3 aPartColor;

  uniform float uTime;
  uniform float uCrowdExcitement;
  uniform vec3 uBallPos;
  uniform float uBallBoxFactor;
  uniform float uVerdictPulse;
  uniform float uPartType; // 0 = torso, 1 = head, 2 = arms

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vColor;
  varying float vLocalY;
  varying float vTierShadow;

  void main() {
    float phase = aSeatMeta.x;
    float speed = aSeatMeta.y;
    float cheerWeight = aSeatMeta.z;
    float armsBias = aSeatMeta.w;

    vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
    float seatAngle = atan(instPos.z, instPos.x);

    // Distance from current ball so fans near the penalty box react first & strongest
    float distToBall = length(instPos.xz - uBallPos.xz);
    float ballProx = (1.0 - smoothstep(14.0, 58.0, distToBall)) * uBallBoxFactor;

    // Subtle stadium-wide ripple wave sweeping slowly around the bowl
    float waveSignal = max(0.0, sin(seatAngle * 1.5 - uTime * 0.72));
    float waveLift = pow(waveSignal, 6.0) * (0.18 + uCrowdExcitement * 0.55);

    // Combined excitement for this specific seat
    float localExcite = clamp(
      uCrowdExcitement * (0.55 + 0.45 * cheerWeight) +
      ballProx * (0.45 + 0.55 * cheerWeight) +
      uVerdictPulse * (0.5 + 0.5 * cheerWeight) +
      waveLift * 0.45,
      0.0,
      1.35
    );

    vec3 localPos = position;

    // Animate arms smoothly from resting position up to cheering pose
    if (uPartType > 1.5) {
      float raiseFactor = smoothstep(0.18, 0.85, localExcite + armsBias * 0.42);
      float clapOsc = sin(uTime * (4.2 + speed * 1.6) + phase * 2.0) * 0.08 * raiseFactor;
      // When resting, scale arms down into shoulders so silhouettes stay clean
      float pivotY = 0.62;
      localPos.y = pivotY + (localPos.y - pivotY) * mix(0.28, 1.0 + clapOsc, raiseFactor);
      localPos.x *= mix(0.76, 1.02 + clapOsc * 0.5, raiseFactor);
      localPos.z += mix(-0.08, 0.06 + sin(uTime * 5.0 + phase) * 0.05, raiseFactor);
    }

    // Subtle idle breathing / swaying + excited jumping bounce
    float sway = sin(uTime * (0.8 + speed * 0.28) + phase) * (0.025 + localExcite * 0.032);
    float jumpOsc = abs(sin(uTime * (2.6 + speed * 1.15) + phase));
    float jumpY = jumpOsc * (0.02 + localExcite * 0.26) + waveLift * 0.14;

    // Lean slightly forward when tense near the box
    float leanZ = ballProx * 0.09 + localExcite * 0.04;
    if (localPos.y > 0.25) {
      localPos.x += sway * smoothstep(0.25, 0.9, localPos.y);
      localPos.z += leanZ * smoothstep(0.25, 0.9, localPos.y);
    }

    vec4 worldPosition = instanceMatrix * vec4(localPos, 1.0);
    worldPosition.y += jumpY;

    vec3 worldN = normalize(mat3(instanceMatrix) * normal);

    // Ambient tier-shadow occlusion:
    // - Lower-tier back rows tucked under the mid-tier hospitality cantilever lip (y ~ 5.8..9.6)
    // - Upper-tier back rows receding beneath the roof canopy soffit (y ~ 15.0..20.6)
    float lowerOverhangOcc = 1.0 - smoothstep(5.4, 9.2, instPos.y) * (1.0 - smoothstep(9.5, 11.2, instPos.y)) * 0.34;
    float upperCanopyOcc = 1.0 - smoothstep(13.8, 20.4, instPos.y) * 0.44;
    float tierShadow = lowerOverhangOcc * upperCanopyOcc;

    vWorldPos = worldPosition.xyz;
    vWorldNormal = worldN;
    vColor = aPartColor;
    vLocalY = localPos.y;
    vTierShadow = tierShadow;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const CROWD_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uKeyLightDir;
  uniform vec3 uFillLightDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uPartType;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vColor;
  varying float vLocalY;
  varying float vTierShadow;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float camDist = length(cameraPosition - vWorldPos);

    // Natural telephoto broadcast desaturation so distant outerwear recedes softly
    float luma = dot(vColor, vec3(0.299, 0.587, 0.114));
    float distDesat = mix(0.22, 0.54, smoothstep(32.0, 108.0, camDist));
    vec3 baseCol = mix(vColor, vec3(luma), distDesat);

    // Slight AO darkening toward lower seated lap so tiers read with crisp depth
    float seatAo = mix(0.56, 1.06, clamp(vLocalY / 0.95, 0.0, 1.0));
    float ao = seatAo * vTierShadow;

    float ndlKey = max(dot(N, uKeyLightDir), 0.0);
    float ndlFill = max(dot(N, uFillLightDir), 0.0);

    // Crisp backlit overhead floodlight rim highlight on shoulders & heads
    float fresnel = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 2.25);
    float topMask = smoothstep(-0.12, 0.82, N.y) * smoothstep(0.42, 0.92, vLocalY);
    vec3 rimDir = normalize(vec3(-vWorldPos.x * 0.2, 1.0, -vWorldPos.z * 0.2));
    float overheadMask = mix(0.45, 1.0, max(dot(N, rimDir), 0.0));
    float rimWeight = fresnel * (0.16 + 0.28 * topMask) * overheadMask * mix(0.65, 1.0, vTierShadow);

    vec3 ambient = baseCol * mix(0.24, 0.40, N.y * 0.5 + 0.5);
    vec3 keyLit = baseCol * vec3(0.94, 0.96, 1.0) * ndlKey * 0.86;
    vec3 fillLit = baseCol * vec3(0.72, 0.82, 0.98) * ndlFill * 0.36;
    vec3 rimCol = vec3(0.70, 0.84, 1.0) * rimWeight * (uPartType > 0.5 ? 1.25 : 0.78);

    vec3 color = (ambient + keyLit + fillLit) * ao + rimCol;

    // Telephoto atmospheric depth haze (slightly amplified past 50m so stands melt softly)
    float effectiveDensity = uFogDensity * mix(1.0, 1.24, smoothstep(45.0, 115.0, camDist));
    float fogFactor = 1.0 - exp(-effectiveDensity * effectiveDensity * camDist * camDist);
    vec3 hazeTint = mix(uFogColor, uFogColor + vec3(0.015, 0.025, 0.045), smoothstep(48.0, 110.0, camDist));
    color = mix(color, hazeTint, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const SUPPORTER_FLAG_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWindStrength;
  attribute float aPhase;

  varying vec2 vUv;
  varying float vWaveShade;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // uv.x == 0 is pinned to the flagpole
    float flex = uv.x * uv.x;
    float w1 = sin(uTime * 5.2 - uv.x * 6.5 + uv.y * 2.4 + aPhase);
    float w2 = sin(uTime * 9.4 - uv.x * 11.2 - uv.y * 3.1 + aPhase * 1.7) * 0.35;
    float disp = (w1 + w2) * (0.14 + 0.22 * uWindStrength) * flex;

    pos.z += disp;
    pos.y -= uv.x * 0.06 * (1.0 - uWindStrength * 0.45);
    vWaveShade = 0.82 + 0.24 * w1 * flex;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SUPPORTER_FLAG_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform float uPattern; // 0 = horiz stripes, 1 = vert stripes, 2 = cross, 3 = diagonal sash

  varying vec2 vUv;
  varying float vWaveShade;

  void main() {
    vec3 col = uPrimary;
    if (uPattern < 0.5) {
      float band = step(0.5, fract(vUv.y * 3.0));
      col = mix(uPrimary, uSecondary, band);
    } else if (uPattern < 1.5) {
      float band = step(0.5, fract(vUv.x * 3.0));
      col = mix(uPrimary, uSecondary, band);
    } else if (uPattern < 2.5) {
      float h = step(0.38, vUv.y) * step(vUv.y, 0.62);
      float v = step(0.36, vUv.x) * step(vUv.x, 0.56);
      col = mix(uPrimary, uSecondary, max(h, v));
    } else {
      float d = abs((vUv.y - 0.5) - (vUv.x - 0.5) * 0.85);
      col = mix(uPrimary, uSecondary, 1.0 - smoothstep(0.16, 0.19, d));
    }

    // Subtle pole edge darkening
    col *= mix(0.72, 1.0, smoothstep(0.0, 0.14, vUv.x));
    col *= vWaveShade;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const BANNER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;

  varying vec2 vUv;
  varying float vRipple;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Pinned along the top rail (uv.y == 1.0), bottom gently breathes in night breeze
    float hang = 1.0 - uv.y;
    float wave = sin(uTime * 2.1 + pos.x * 0.65 + uPhase) * 0.055 * hang * hang;
    float ripple = sin(uTime * 3.8 - pos.x * 1.4 + uPhase * 0.7) * 0.022 * hang;
    pos.z += wave + ripple;
    vRipple = 0.88 + 0.16 * (wave + ripple) * 8.0;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const BANNER_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vRipple;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    vec3 col = tex.rgb * vRipple * 0.92;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const LED_BOARD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const LED_BOARD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uRepeatX;
  uniform float uScrollSpeed;
  uniform vec3 uVerdictAccent;
  uniform float uVerdictActive;

  varying vec2 vUv;

  void main() {
    vec2 uv = vec2(vUv.x * uRepeatX + uTime * uScrollSpeed, vUv.y);
    vec3 texCol = texture2D(uMap, uv).rgb;

    // Subtle traveling broadcast energy pulse
    float sweep = 0.5 + 0.5 * sin(uv.x * 6.2831 - uTime * 2.8);
    vec3 boost = mix(vec3(0.95), vec3(1.12) + uVerdictAccent * (0.28 * sweep), uVerdictActive);

    // Subtle pixel matrix shimmer
    float diode = 0.92 + 0.08 * sin(vUv.y * 96.0) * sin(vUv.x * uRepeatX * 320.0);

    vec3 col = texCol * boost * diode * 1.15;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
