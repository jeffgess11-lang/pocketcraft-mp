import * as THREE from 'three';
import { ITEMS } from './blocks.js';
import { atlasTex, normalAtlasTex, pbrAtlasTex, ATLAS_COLS } from './textures.js';

const CHUNK_SIZE = 16;
const WORLD_H = 160;

// ---------------------------------------------------------------------------
// Vibrant Visuals PBR + Normal Mapping + SSS + Caustics + Planar Water +
// Interior Mapping + Clearcoat + IBL + Fresnel Rim + Volumetric Scattering
// ---------------------------------------------------------------------------
export const chunkUniforms = {
  uAtlas:         { value: atlasTex },
  uNormalAtlas:   { value: normalAtlasTex },
  uPbrAtlas:      { value: pbrAtlasTex },
  uTime:          { value: 0.0 },
  uSunDir:        { value: new THREE.Vector3(0.5, 0.78, -0.35).normalize() },
  uSkyBrightness: { value: 1.0 },
  uSunTint:       { value: new THREE.Color(0xffffff) },
  uSkyTopCol:     { value: new THREE.Color(0x4b86f2) },
  uSkyHorizCol:   { value: new THREE.Color(0x9fc6ff) },
  uBlockTint:     { value: new THREE.Color(0xffbe6b) },
  uFogColor:      { value: new THREE.Color(0x82b5ff) },
  uFogDensity:    { value: 0.011 },
  uRainAmount:    { value: 0.0 },
  uSeaLevel:      { value: 62.0 },
  uShaderQuality: { value: 2.0 }, // 0=Classic, 1=High, 2=Ultra
  uVolumetricOn:  { value: 1.0 },
  uWaterReflOn:   { value: 1.0 }
};

const CHUNK_VERT = `
  attribute vec4 aLight; // x=skyLight, y=blockLight, z=faceShade*AO, w=matFlag (0=std,1=water,2=foliage,3=glass)
  uniform float uTime;
  uniform float uShaderQuality;

  varying vec2 vUv;
  varying vec4 vLight;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vFogDist;

  void main() {
    vUv = uv;
    vLight = aLight;
    vNormal = normal;

    vec3 pos = position;
    // Subtle living wind sway on foliage & crops + gentle water wave ripple
    if (uShaderQuality > 0.5) {
      if (aLight.w > 1.5 && aLight.w < 2.5) {
        float sway = sin(uTime * 2.1 + pos.x * 0.7 + pos.z * 0.5) * 0.045;
        pos.x += sway;
        pos.z += sway * 0.6;
      } else if (aLight.w > 0.5 && aLight.w < 1.5 && normal.y > 0.5) {
        pos.y += sin(uTime * 2.4 + pos.x * 1.1 + pos.z * 0.9) * 0.032;
      }
    }

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vec4 mvPos = viewMatrix * worldPos;
    vFogDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CHUNK_FRAG = `
  precision highp float;

  uniform sampler2D uAtlas;
  uniform sampler2D uNormalAtlas;
  uniform sampler2D uPbrAtlas;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform float uSkyBrightness;
  uniform vec3 uSunTint;
  uniform vec3 uSkyTopCol;
  uniform vec3 uSkyHorizCol;
  uniform vec3 uBlockTint;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uRainAmount;
  uniform float uSeaLevel;
  uniform float uShaderQuality;
  uniform float uVolumetricOn;
  uniform float uWaterReflOn;

  varying vec2 vUv;
  varying vec4 vLight;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vFogDist;

  // Fast procedural world-space micro-noise to break up flat color surfaces
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  // Animated shimmering water caustics pattern
  float waterCaustics(vec2 p, float t) {
    vec2 a = p * 1.65 + vec2(t * 0.42, -t * 0.31);
    vec2 b = p * 2.15 + vec2(-t * 0.36, t * 0.48);
    float c1 = sin(a.x + sin(a.y * 1.4)) * cos(a.y + cos(a.x * 1.3));
    float c2 = sin(b.x - cos(b.y * 1.2)) * cos(b.y + sin(b.x * 1.5));
    return pow(clamp(0.5 + 0.5 * (c1 * 0.55 + c2 * 0.45), 0.0, 1.0), 3.2);
  }

  // Procedural Image-Based Lighting (IBL) environment reflection dome
  vec3 sampleIBL(vec3 R, vec3 sunDir) {
    float up = clamp(R.y, -1.0, 1.0);
    vec3 sky = mix(uSkyHorizCol, uSkyTopCol, pow(max(up, 0.0), 0.55));
    vec3 ground = mix(uSkyHorizCol * 0.45, vec3(0.14, 0.16, 0.12), pow(max(-up, 0.0), 0.6));
    vec3 env = up >= 0.0 ? sky : ground;
    // Soft sun disc + corona in reflection
    float sunDot = max(dot(R, sunDir), 0.0);
    env += uSunTint * (pow(sunDot, 22.0) * 0.55 + pow(sunDot, 180.0) * 2.6) * uSkyBrightness;
    // Soft cloud reflection bands in upper hemisphere
    if (up > 0.08) {
      vec2 cp = R.xz / (up + 0.12) * 0.45 + vec2(uTime * 0.015, 0.0);
      float cloud = smoothstep(0.55, 0.85, sin(cp.x * 3.1) * cos(cp.y * 2.7) * 0.5 + 0.5);
      env = mix(env, vec3(0.95, 0.97, 1.0) * max(0.25, uSkyBrightness), cloud * 0.32 * smoothstep(0.08, 0.35, up));
    }
    return env;
  }

  // GGX Microfacet specular approximation
  float ggxSpec(vec3 N, vec3 V, vec3 L, float rough) {
    vec3 H = normalize(V + L);
    float NoH = max(dot(N, H), 0.0);
    float a = max(0.04, rough * rough);
    float a2 = a * a;
    float d = (NoH * NoH) * (a2 - 1.0) + 1.0;
    return a2 / (3.14159 * d * d + 0.0001);
  }

  // Parallax Interior Mapping for Glass / Windows (subtle virtual room depth!)
  vec3 interiorMapping(vec3 V, vec3 N, vec3 wp) {
    vec3 localP = fract(wp) - 0.5;
    vec3 rd = -V;
    vec3 invR = 1.0 / (abs(rd) + 0.001);
    vec3 tMax = (0.5 - sign(rd) * localP) * invR;
    float tHit = min(min(tMax.x, tMax.y), tMax.z);
    vec3 hitP = localP + rd * tHit;
    float wallShade = 0.45 + 0.35 * step(0.47, abs(hitP.y)) + 0.2 * sin(hitP.x * 9.0) * sin(hitP.z * 9.0);
    vec3 warmRoom = vec3(0.55, 0.48, 0.38) * wallShade * (0.35 + 0.65 * uSkyBrightness);
    return warmRoom;
  }

  void main() {
    vec4 tex = texture2D(uAtlas, vUv);
    if (tex.a < 0.08) discard;

    float skyL = vLight.x;
    float blkL = vLight.y;
    float aoShade = vLight.z;
    float matFlag = vLight.w;

    // Fast Classic Mode bypass
    if (uShaderQuality < 0.5) {
      vec3 skyCol = uSunTint * (skyL * uSkyBrightness);
      vec3 blkCol = uBlockTint * (blkL * 1.15);
      vec3 combined = max(skyCol, blkCol) + vec3(0.055, 0.06, 0.08);
      vec3 lit = tex.rgb * min(combined, vec3(1.12)) * aoShade;
      float ff = 1.0 - exp(-uFogDensity * uFogDensity * vFogDist * vFogDist);
      gl_FragColor = vec4(mix(lit, uFogColor, clamp(ff, 0.0, 1.0)), tex.a);
      return;
    }

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 gN = normalize(vNormal);
    vec3 L = normalize(uSunDir);

    // 1. Tangent-space Normal Mapping from voxel face normal
    vec3 T = abs(gN.y) > 0.5 ? vec3(1.0, 0.0, 0.0) : (abs(gN.x) > 0.5 ? vec3(0.0, 0.0, -sign(gN.x)) : vec3(sign(gN.z), 0.0, 0.0));
    vec3 B = normalize(cross(gN, T));
    vec3 mapN = texture2D(uNormalAtlas, vUv).xyz * 2.0 - 1.0;
    vec3 N = normalize(T * mapN.x + B * mapN.y + gN * mapN.z);

    // 2. Sample Packed PBR Material Map (R=Rough, G=Metal, B=Emissive, A=Clearcoat)
    vec4 pbr = texture2D(uPbrAtlas, vUv);
    float roughness = pbr.r;
    float metallic = pbr.g;
    float emissive = pbr.b;
    float clearcoat = pbr.a;

    // Procedural micro-noise breaks up flat voxel surfaces subtly
    float micro = (hash31(floor(vWorldPos * 16.0)) - 0.5) * 0.06;
    vec3 albedo = clamp(tex.rgb + micro, 0.0, 1.0);

    // Rain wetness makes exposed upper faces glossy with clearcoat puddles!
    if (uRainAmount > 0.05 && gN.y > 0.6 && skyL > 0.7) {
      float wet = uRainAmount * 0.85;
      roughness = mix(roughness, 0.14, wet);
      clearcoat = max(clearcoat, wet * 0.85);
      albedo *= mix(1.0, 0.84, wet);
    }

    // 3. Soft Directional Sun Lighting + Contact Shadow AO
    float NdotL = max(dot(N, L), 0.0);
    float contactShadow = smoothstep(0.32, 0.96, aoShade);
    float sunVis = smoothstep(0.45, 0.92, skyL) * uSkyBrightness;
    float diffSun = (0.35 + 0.65 * NdotL) * sunVis * contactShadow;

    // Image-Based Lighting (IBL) ambient + reflection
    vec3 R = reflect(-V, N);
    vec3 iblEnv = sampleIBL(R, L);
    vec3 hemiAmb = mix(uSkyHorizCol * 0.32, uSkyTopCol * 0.52, N.y * 0.5 + 0.5) * (0.28 + 0.72 * skyL) * uSkyBrightness;

    // Warm torch/lava point-like block light
    vec3 blkLight = uBlockTint * (blkL * 1.25);
    vec3 F0 = mix(vec3(0.04), albedo, metallic);
    float NoV = max(dot(N, V), 0.0);
    vec3 fresnel = F0 + (1.0 - F0) * pow(1.0 - NoV, 4.0);

    // Direct PBR Diffuse + GGX Specular + Quadratic-Roughness IBL Reflection
    vec3 kD = (1.0 - fresnel) * (1.0 - metallic);
    float spec = ggxSpec(N, V, L, roughness) * NdotL * sunVis * 0.32 * (1.0 - roughness * 0.7);
    vec3 direct = (kD * albedo * (uSunTint * diffSun + hemiAmb + blkLight)) + (uSunTint * fresnel * spec);
    float reflMask = (1.0 - roughness) * (1.0 - roughness);
    vec3 iblRefl = iblEnv * fresnel * reflMask * (0.22 + 0.78 * skyL);

    vec3 color = direct + iblRefl * 0.65 + albedo * vec3(0.095, 0.105, 0.125) * aoShade;

    // 4. Clearcoat Specular Lobe (Ice, Glass, Gems, Wet Stone)
    if (uShaderQuality > 1.5 && clearcoat > 0.15) {
      float ccSpec = ggxSpec(gN, V, L, 0.08) * max(dot(gN, L), 0.0) * sunVis * 0.42;
      float ccFres = 0.04 + 0.96 * pow(1.0 - max(dot(gN, V), 0.0), 5.0);
      color += (uSunTint * ccSpec + iblEnv * ccFres * 0.35) * clearcoat;
    }

    // 5. Subsurface Scattering (SSS) glowing through Leaves, Grass, Flowers!
    if (uShaderQuality > 1.5 && matFlag > 1.5 && matFlag < 2.5) {
      float backLight = pow(clamp(dot(V, -L), 0.0, 1.0), 2.8);
      color += albedo * uSunTint * (0.35 + backLight * 0.95) * sunVis * 0.52;
    }

    // 6. Planar Water Reflections + Animated Ripple Normals + Sun Sparkle
    if (matFlag > 0.5 && matFlag < 1.5) {
      vec2 wp = vWorldPos.xz;
      float waveFade = smoothstep(46.0, 6.0, vFogDist);
      float r1 = sin(wp.x * 2.1 + uTime * 2.1) * cos(wp.y * 1.9 - uTime * 1.6);
      float r2 = sin(wp.x * 3.7 - uTime * 2.6 + wp.y * 2.7) * 0.5;
      vec3 wN = normalize(vec3((r1 + r2) * 0.065 * waveFade, 1.0, (r1 - r2) * 0.065 * waveFade));
      vec3 wR = reflect(-V, wN);
      wR.y = abs(wR.y) + 0.02; // Pure sky/sun reflection — prevents dark ground-dip spots!
      float wFres = clamp(0.14 + 0.86 * pow(1.0 - max(dot(wN, V), 0.0), 4.0), 0.0, 1.0);
      vec3 planarRefl = sampleIBL(wR, L);
      float sunSparkle = ggxSpec(wN, V, L, 0.05) * sunVis * 0.65;
      vec3 deepCol = mix(vec3(0.06, 0.24, 0.46), vec3(0.12, 0.45, 0.68), skyL) * max(0.25, uSkyBrightness);
      color = mix(deepCol, planarRefl, wFres * uWaterReflOn) + uSunTint * sunSparkle;
      tex.a = mix(0.66, 0.94, wFres);
    }

    // 7. Glass Interior Mapping Parallax Depth + Crisp Reflection
    if (uShaderQuality > 1.5 && matFlag > 2.5) {
      vec3 roomCol = interiorMapping(V, gN, vWorldPos);
      float gFres = 0.12 + 0.88 * pow(1.0 - max(dot(gN, V), 0.0), 3.5);
      color = mix(color * 0.5 + roomCol * 0.5, iblEnv, gFres * 0.65);
      tex.a = max(tex.a, 0.34 + gFres * 0.45);
    }

    // 8. Animated Water Caustics projected onto underwater terrain!
    if (vWorldPos.y < uSeaLevel - 0.15 && matFlag < 0.5 && gN.y > 0.1) {
      float depthFade = clamp(1.0 - (uSeaLevel - vWorldPos.y) / 18.0, 0.15, 1.0);
      float caust = waterCaustics(vWorldPos.xz, uTime) * depthFade * uSkyBrightness;
      color = mix(color, color * vec3(0.55, 0.82, 1.05), 0.35);
      color += vec3(0.45, 0.82, 1.0) * caust * 0.55;
    }

    // 9. Atmospheric Fresnel Rim Light (stronger on smooth/glossy surfaces, subtle on matte terrain)
    if (uShaderQuality > 1.5 && matFlag < 0.5) {
      float rim = pow(1.0 - NoV, 4.0) * sunVis * 0.18 * (1.0 - roughness * 0.75);
      color += uSunTint * rim;
    }

    // 10. Emissive HDR Boost (drives HDR Bloom halo on Lava, Torches, Glowstone, Reactor!)
    if (emissive > 0.05) {
      color += albedo * emissive * 1.45;
    }

    // 11. Volumetric Fog & Golden Sun-Shaft Forward Scattering
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDist * vFogDist);
    vec3 fogCol = uFogColor;
    if (uVolumetricOn > 0.5) {
      float sunScatter = pow(max(dot(-V, L), 0.0), 5.0) * uSkyBrightness * (1.0 - uRainAmount * 0.6);
      fogCol += uSunTint * vec3(1.0, 0.82, 0.52) * sunScatter * 0.58;
      // Subtle low-altitude volumetric mist near water/valleys
      float valleyMist = clamp((uSeaLevel + 6.0 - vWorldPos.y) / 22.0, 0.0, 0.35) * smoothstep(8.0, 42.0, vFogDist);
      fogFactor = clamp(fogFactor + valleyMist * 0.42, 0.0, 1.0);
    }

    vec3 finalCol = mix(color, fogCol, clamp(fogFactor, 0.0, 1.0));
    gl_FragColor = vec4(finalCol, tex.a);
  }
`;

export const opaqueChunkMat = new THREE.ShaderMaterial({
  uniforms: chunkUniforms,
  vertexShader: CHUNK_VERT,
  fragmentShader: CHUNK_FRAG,
  transparent: false
});

export const transChunkMat = new THREE.ShaderMaterial({
  uniforms: chunkUniforms,
  vertexShader: CHUNK_VERT,
  fragmentShader: CHUNK_FRAG,
  transparent: true,
  side: THREE.DoubleSide
});

// ---------------------------------------------------------------------------
// Fast Typed-Array Sky Light + Block Light Flood Fill (Reusable Buffers!)
// ---------------------------------------------------------------------------
const VOL = CHUNK_SIZE * WORLD_H * CHUNK_SIZE;
const skyLightBuf = new Uint8Array(VOL);
const blkLightBuf = new Uint8Array(VOL);
const bfsQueue = new Int32Array(VOL * 2);

function lIdx(x, y, z) {
  return (y * CHUNK_SIZE + z) * CHUNK_SIZE + x;
}

function isOpaqueCube(id) {
  if (id === 0) return false;
  const it = ITEMS[id];
  return Boolean(it && it.isBlock && !it.transparent && it.shape === 'cube');
}

function computeChunkLighting(blocks) {
  skyLightBuf.fill(0);
  blkLightBuf.fill(0);
  let qHead = 0, qTail = 0;

  for (let z = 0; z < CHUNK_SIZE; z++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      let sky = 15;
      for (let y = WORLD_H - 1; y >= 0; y--) {
        const idx = lIdx(x, y, z);
        const id = blocks[idx];
        const it = id ? ITEMS[id] : null;
        if (id === 0 || (it && it.transparent)) {
          if (id === 12 || id === 10 || id === 20 || id === 21 || id === 78) sky = Math.max(0, sky - 2);
          skyLightBuf[idx] = sky;
          if (sky > 1) bfsQueue[qTail++] = idx;
        } else {
          sky = 0;
        }
        if (it && it.light > 0) blkLightBuf[idx] = it.light;
      }
    }
  }

  let steps = 0;
  while (qHead < qTail && steps < 48000) {
    const idx = bfsQueue[qHead++]; steps++;
    const cur = skyLightBuf[idx];
    if (cur <= 1) continue;
    const nextL = cur - 1;
    const y = (idx / 256) | 0, rem = idx & 255, z = rem >> 4, x = rem & 15;
    if (x > 0) { const ni = idx - 1; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (x < 15) { const ni = idx + 1; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (z > 0) { const ni = idx - 16; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (z < 15) { const ni = idx + 16; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (y > 0) { const ni = idx - 256; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
  }

  qHead = 0; qTail = 0;
  for (let i = 0; i < VOL; i++) if (blkLightBuf[i] > 1) bfsQueue[qTail++] = i;
  while (qHead < qTail) {
    const idx = bfsQueue[qHead++];
    const cur = blkLightBuf[idx];
    if (cur <= 1) continue;
    const nextL = cur - 1;
    const y = (idx / 256) | 0, rem = idx & 255, z = rem >> 4, x = rem & 15;
    if (x > 0) { const ni = idx - 1; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (x < 15) { const ni = idx + 1; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (z > 0) { const ni = idx - 16; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (z < 15) { const ni = idx + 16; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (y > 0) { const ni = idx - 256; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (y < WORLD_H - 1) { const ni = idx + 256; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
  }
}

const FACE_DEFS = [
  { dir: [0, 1, 0], shade: 1.00, key: 'top',
    verts: [[0,1,1,0,1],[1,1,1,1,1],[1,1,0,1,0],[0,1,0,0,0]],
    aoAxes: [[[-1,1,0],[0,1,1],[-1,1,1]], [[1,1,0],[0,1,1],[1,1,1]], [[1,1,0],[0,1,-1],[1,1,-1]], [[-1,1,0],[0,1,-1],[-1,1,-1]]] },
  { dir: [0,-1, 0], shade: 0.54, key: 'bottom',
    verts: [[0,0,0,0,1],[1,0,0,1,1],[1,0,1,1,0],[0,0,1,0,0]],
    aoAxes: [[[-1,-1,0],[0,-1,-1],[-1,-1,-1]], [[1,-1,0],[0,-1,-1],[1,-1,-1]], [[1,-1,0],[0,-1,1],[1,-1,1]], [[-1,-1,0],[0,-1,1],[-1,-1,1]]] },
  { dir: [0, 0, 1], shade: 0.84, key: 'front',
    verts: [[0,0,1,0,0],[1,0,1,1,0],[1,1,1,1,1],[0,1,1,0,1]],
    aoAxes: [[[-1,0,1],[0,-1,1],[-1,-1,1]], [[1,0,1],[0,-1,1],[1,-1,1]], [[1,0,1],[0,1,1],[1,1,1]], [[-1,0,1],[0,1,1],[-1,1,1]]] },
  { dir: [0, 0,-1], shade: 0.84, key: 'side',
    verts: [[1,0,0,0,0],[0,0,0,1,0],[0,1,0,1,1],[1,1,0,0,1]],
    aoAxes: [[[1,0,-1],[0,-1,-1],[1,-1,-1]], [[-1,0,-1],[0,-1,-1],[-1,-1,-1]], [[-1,0,-1],[0,1,-1],[-1,1,-1]], [[1,0,-1],[0,1,-1],[1,1,-1]]] },
  { dir: [1, 0, 0], shade: 0.72, key: 'side',
    verts: [[1,0,1,0,0],[1,0,0,1,0],[1,1,0,1,1],[1,1,1,0,1]],
    aoAxes: [[[1,-1,0],[1,0,1],[1,-1,1]], [[1,-1,0],[1,0,-1],[1,-1,-1]], [[1,1,0],[1,0,-1],[1,1,-1]], [[1,1,0],[1,0,1],[1,1,1]]] },
  { dir: [-1,0, 0], shade: 0.72, key: 'side',
    verts: [[0,0,0,0,0],[0,0,1,1,0],[0,1,1,1,1],[0,1,0,0,1]],
    aoAxes: [[[-1,-1,0],[-1,0,-1],[-1,-1,-1]], [[-1,-1,0],[-1,0,1],[-1,-1,1]], [[-1,1,0],[-1,0,1],[-1,1,1]], [[-1,1,0],[-1,0,-1],[-1,1,-1]]] }
];

const AO_CURVE = [1.0, 0.78, 0.60, 0.44];

export function buildChunkGeometry(world, chunk, smoothLighting = true) {
  const blocks = chunk.blocks;
  computeChunkLighting(blocks);

  const ox = chunk.cx * CHUNK_SIZE;
  const oz = chunk.cz * CHUNK_SIZE;

  const getB = (lx, y, lz) => {
    if (y < 0 || y >= WORLD_H) return 0;
    if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE) return blocks[lIdx(lx, y, lz)];
    return world.getBlock(ox + lx, y, oz + lz);
  };
  const getSky = (lx, y, lz) => (y < 0 ? 0 : y >= WORLD_H ? 15 : skyLightBuf[lIdx(Math.max(0, Math.min(15, lx)), y, Math.max(0, Math.min(15, lz)))]);
  const getBlk = (lx, y, lz) => (y < 0 || y >= WORLD_H ? 0 : blkLightBuf[lIdx(Math.max(0, Math.min(15, lx)), y, Math.max(0, Math.min(15, lz)))]);

  const oPos = [], oNorm = [], oUv = [], oLight = [], oIdx = [];
  const tPos = [], tNorm = [], tUv = [], tLight = [], tIdx = [];

  const step = 1 / ATLAS_COLS;
  const eps = 0.0008;

  const pushQuad = (isTrans, p0, p1, p2, p3, nx, ny, nz, tileIdx, l0, l1, l2, l3, vScale = 1, flipDiag = false) => {
    const pos = isTrans ? tPos : oPos;
    const norm = isTrans ? tNorm : oNorm;
    const uv = isTrans ? tUv : oUv;
    const lt = isTrans ? tLight : oLight;
    const idx = isTrans ? tIdx : oIdx;

    const base = pos.length / 3;
    const tc = tileIdx % ATLAS_COLS, tr = Math.floor(tileIdx / ATLAS_COLS);
    const u0 = tc * step + eps, u1 = (tc + 1) * step - eps;
    const vTop = 1 - tr * step - eps, vBot = 1 - (tr + vScale) * step + eps;

    pos.push(p0[0],p0[1],p0[2], p1[0],p1[1],p1[2], p2[0],p2[1],p2[2], p3[0],p3[1],p3[2]);
    norm.push(nx,ny,nz, nx,ny,nz, nx,ny,nz, nx,ny,nz);
    uv.push(
      p0[3] ? u1 : u0, p0[4] ? vTop : vBot,
      p1[3] ? u1 : u0, p1[4] ? vTop : vBot,
      p2[3] ? u1 : u0, p2[4] ? vTop : vBot,
      p3[3] ? u1 : u0, p3[4] ? vTop : vBot
    );
    lt.push(
      l0[0],l0[1],l0[2],l0[3],
      l1[0],l1[1],l1[2],l1[3],
      l2[0],l2[1],l2[2],l2[3],
      l3[0],l3[1],l3[2],l3[3]
    );
    if (flipDiag) idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    else idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let y = 0; y < WORLD_H; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const id = blocks[lIdx(lx, y, lz)];
        if (id === 0) continue;
        const item = ITEMS[id];
        if (!item || !item.isBlock) continue;

        const wx = ox + lx, wz = oz + lz;
        const isFoliage = (id === 20 || id === 21 || id === 78 || item.shape === 'cross');
        const isGlass = (id === 25);
        const matFlag = (item.shape === 'water') ? 1.0 : (isFoliage ? 2.0 : (isGlass ? 3.0 : 0.0));

        if (item.shape === 'cross') {
          const sl = getSky(lx, y, lz) / 15;
          const bl = Math.max(getBlk(lx, y, lz), item.light) / 15;
          const lv = [sl, bl, 0.96, matFlag];
          const t = item.faces.side;
          pushQuad(true,
            [wx+0.15,y,wz+0.15,0,0],[wx+0.85,y,wz+0.85,1,0],[wx+0.85,y+1,wz+0.85,1,1],[wx+0.15,y+1,wz+0.15,0,1],
            0, 1, 0, t, lv, lv, lv, lv);
          pushQuad(true,
            [wx+0.15,y,wz+0.85,0,0],[wx+0.85,y,wz+0.15,1,0],[wx+0.85,y+1,wz+0.15,1,1],[wx+0.15,y+1,wz+0.85,0,1],
            0, 1, 0, t, lv, lv, lv, lv);
          continue;
        }

        if (item.shape === 'torch') {
          const t = item.faces.side;
          const lv = [1.0, 1.0, 1.15, 0.0];
          const a = 0.43, b = 0.57, h = 0.68;
          pushQuad(true, [wx+a,y,wz+b,0,0],[wx+b,y,wz+b,1,0],[wx+b,y+h,wz+b,1,1],[wx+a,y+h,wz+b,0,1], 0,0,1, t, lv,lv,lv,lv);
          pushQuad(true, [wx+b,y,wz+a,0,0],[wx+a,y,wz+a,1,0],[wx+a,y+h,wz+a,1,1],[wx+b,y+h,wz+a,0,1], 0,0,-1, t, lv,lv,lv,lv);
          pushQuad(true, [wx+b,y,wz+b,0,0],[wx+b,y,wz+a,1,0],[wx+b,y+h,wz+a,1,1],[wx+b,y+h,wz+b,0,1], 1,0,0, t, lv,lv,lv,lv);
          pushQuad(true, [wx+a,y,wz+a,0,0],[wx+a,y,wz+b,1,0],[wx+a,y+h,wz+b,1,1],[wx+a,y+h,wz+a,0,1], -1,0,0, t, lv,lv,lv,lv);
          pushQuad(true, [wx+a,y+h,wz+b,0,1],[wx+b,y+h,wz+b,1,1],[wx+b,y+h,wz+a,1,0],[wx+a,y+h,wz+a,0,0], 0,1,0, t, lv,lv,lv,lv);
          continue;
        }

        if (item.shape === 'water' || item.shape === 'lava') {
          const isLava = item.shape === 'lava';
          const topAir = getB(lx, y + 1, lz) !== id;
          const h = topAir ? 0.88 : 1.0;
          for (let f = 0; f < 6; f++) {
            const fd = FACE_DEFS[f];
            const [dx, dy, dz] = fd.dir;
            const nb = getB(lx + dx, y + dy, lz + dz);
            if (nb === id || isOpaqueCube(nb)) continue;
            const sl = isLava ? 0.5 : getSky(lx + dx, y + dy, lz + dz) / 15;
            const bl = isLava ? 1.0 : getBlk(lx + dx, y + dy, lz + dz) / 15;
            const lv = [sl, bl, fd.shade, isLava ? 0.0 : 1.0];
            const p = fd.verts.map(([vx, vy, vz, u, vt]) => [wx + vx, y + vy * h, wz + vz, u, vt]);
            pushQuad(!isLava, p[0], p[1], p[2], p[3], dx, dy, dz, item.faces.top, lv, lv, lv, lv);
          }
          continue;
        }

        if (item.shape === 'slab') {
          const h = 0.5;
          for (let f = 0; f < 6; f++) {
            const fd = FACE_DEFS[f];
            const [dx, dy, dz] = fd.dir;
            if (dy === -1 && isOpaqueCube(getB(lx, y - 1, lz))) continue;
            const sl = getSky(lx + dx, y + dy, lz + dz) / 15;
            const bl = getBlk(lx + dx, y + dy, lz + dz) / 15;
            const lv = [sl, bl, fd.shade, 0.0];
            const p = fd.verts.map(([vx, vy, vz, u, vt]) => [wx + vx, y + vy * h, wz + vz, u, vt]);
            pushQuad(false, p[0], p[1], p[2], p[3], dx, dy, dz, item.faces[fd.key], lv, lv, lv, lv, dy === 0 ? 0.5 : 1);
          }
          continue;
        }

        const isCactus = item.shape === 'cactus';
        const inset = isCactus ? 0.0625 : 0;
        const isTrans = item.transparent && !isCactus;

        for (let f = 0; f < 6; f++) {
          const fd = FACE_DEFS[f];
          const [dx, dy, dz] = fd.dir;
          const nb = getB(lx + dx, y + dy, lz + dz);

          if (!isCactus) {
            if (isOpaqueCube(nb)) continue;
            if (isTrans && nb === id && id !== 20 && id !== 21 && id !== 78) continue;
          } else if (dy !== 0 && isOpaqueCube(nb)) continue;

          const tile = item.faces[fd.key];
          const v = fd.verts;
          const p0 = [isCactus && dy === 0 ? wx + (v[0][0] ? 1 - inset : inset) : wx + v[0][0], y + v[0][1], isCactus && dy === 0 ? wz + (v[0][2] ? 1 - inset : inset) : wz + v[0][2], v[0][3], v[0][4]];
          const p1 = [isCactus && dy === 0 ? wx + (v[1][0] ? 1 - inset : inset) : wx + v[1][0], y + v[1][1], isCactus && dy === 0 ? wz + (v[1][2] ? 1 - inset : inset) : wz + v[1][2], v[1][3], v[1][4]];
          const p2 = [isCactus && dy === 0 ? wx + (v[2][0] ? 1 - inset : inset) : wx + v[2][0], y + v[2][1], isCactus && dy === 0 ? wz + (v[2][2] ? 1 - inset : inset) : wz + v[2][2], v[2][3], v[2][4]];
          const p3 = [isCactus && dy === 0 ? wx + (v[3][0] ? 1 - inset : inset) : wx + v[3][0], y + v[3][1], isCactus && dy === 0 ? wz + (v[3][2] ? 1 - inset : inset) : wz + v[3][2], v[3][3], v[3][4]];

          const baseSky = getSky(lx + dx, y + dy, lz + dz) / 15;
          const baseBlk = Math.max(getBlk(lx + dx, y + dy, lz + dz), item.light) / 15;

          if (!smoothLighting) {
            const lv = [baseSky, baseBlk, fd.shade, matFlag];
            pushQuad(isTrans, p0, p1, p2, p3, dx, dy, dz, tile, lv, lv, lv, lv);
          } else {
            const lVerts = [], aoVals = [];
            for (let vi = 0; vi < 4; vi++) {
              const [s1, s2, cr] = fd.aoAxes[vi];
              const o1 = isOpaqueCube(getB(lx + s1[0], y + s1[1], lz + s1[2])) ? 1 : 0;
              const o2 = isOpaqueCube(getB(lx + s2[0], y + s2[1], lz + s2[2])) ? 1 : 0;
              const oc = (o1 && o2) ? 1 : (isOpaqueCube(getB(lx + cr[0], y + cr[1], lz + cr[2])) ? 1 : 0);
              const ao = AO_CURVE[o1 + o2 + oc];
              aoVals.push(ao);
              lVerts.push([baseSky, baseBlk, fd.shade * ao, matFlag]);
            }
            const flipDiag = (aoVals[0] + aoVals[2]) < (aoVals[1] + aoVals[3]);
            pushQuad(isTrans, p0, p1, p2, p3, dx, dy, dz, tile, lVerts[0], lVerts[1], lVerts[2], lVerts[3], 1, flipDiag);
          }
        }
      }
    }
  }

  const makeMesh = (pos, norm, uv, lt, idx, mat) => {
    if (idx.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aLight', new THREE.Float32BufferAttribute(lt, 4));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    return new THREE.Mesh(geo, mat);
  };

  return {
    opaqueMesh: makeMesh(oPos, oNorm, oUv, oLight, oIdx, opaqueChunkMat),
    transMesh: makeMesh(tPos, tNorm, tUv, tLight, tIdx, transChunkMat)
  };
}
