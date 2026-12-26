import * as THREE from 'three';
import { ITEMS } from './blocks.js';
import { atlasTex, ATLAS_COLS } from './textures.js';

const CHUNK_SIZE = 16;
const WORLD_H = 128;

// ---------------------------------------------------------------------------
// Custom Lightweight Minecraft Chunk Shader (Day/Night + Torch Light + Fog!)
// Zero chunk re-meshing during sunrise, sunset, night, rain, or underwater!
// ---------------------------------------------------------------------------
export const chunkUniforms = {
  uAtlas:         { value: atlasTex },
  uSkyBrightness: { value: 1.0 },
  uSunTint:       { value: new THREE.Color(0xffffff) },
  uBlockTint:     { value: new THREE.Color(0xffd28a) },
  uFogColor:      { value: new THREE.Color(0x82b5ff) },
  uFogDensity:    { value: 0.011 }
};

const CHUNK_VERT = `
  attribute vec3 aLight; // x = skyLight (0..1), y = blockLight (0..1), z = faceShade * AO
  varying vec2 vUv;
  varying vec3 vLight;
  varying float vFogDist;

  void main() {
    vUv = uv;
    vLight = aLight;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vFogDist = length(mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CHUNK_FRAG = `
  uniform sampler2D uAtlas;
  uniform float uSkyBrightness;
  uniform vec3 uSunTint;
  uniform vec3 uBlockTint;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vUv;
  varying vec3 vLight;
  varying float vFogDist;

  void main() {
    vec4 tex = texture2D(uAtlas, vUv);
    if (tex.a < 0.08) discard;

    // Authentic Minecraft lightmap blend: sky light scaled by time-of-day + warm torch/lava block light
    vec3 skyCol = uSunTint * (vLight.x * uSkyBrightness);
    vec3 blkCol = uBlockTint * (vLight.y * 1.15);
    vec3 combined = max(skyCol, blkCol) + vec3(0.055, 0.06, 0.08);
    vec3 lit = tex.rgb * min(combined, vec3(1.12)) * vLight.z;

    // Exponential squared fog matching sky/underwater
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDist * vFogDist);
    vec3 finalCol = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));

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

  // 1. Top-down Sky Light column pass + collect light-emitting blocks
  for (let z = 0; z < CHUNK_SIZE; z++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      let sky = 15;
      for (let y = WORLD_H - 1; y >= 0; y--) {
        const idx = lIdx(x, y, z);
        const id = blocks[idx];
        const it = id ? ITEMS[id] : null;

        if (id === 0 || (it && it.transparent)) {
          if (id === 12 || id === 10 || id === 20 || id === 21 || id === 78) {
            sky = Math.max(0, sky - 2); // Water/leaves attenuate sunlight cleanly
          }
          skyLightBuf[idx] = sky;
          if (sky > 1) bfsQueue[qTail++] = idx;
        } else {
          sky = 0;
        }

        if (it && it.light > 0) {
          blkLightBuf[idx] = it.light;
        }
      }
    }
  }

  // 2. Fast Sky Light horizontal bleed into cave mouths & overhangs (capped steps for iPad speed)
  let steps = 0;
  while (qHead < qTail && steps < 48000) {
    const idx = bfsQueue[qHead++];
    steps++;
    const cur = skyLightBuf[idx];
    if (cur <= 1) continue;
    const nextL = cur - 1;
    const y = (idx / 256) | 0;
    const rem = idx & 255;
    const z = rem >> 4;
    const x = rem & 15;

    if (x > 0) { const ni = idx - 1; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (x < 15) { const ni = idx + 1; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (z > 0) { const ni = idx - 16; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (z < 15) { const ni = idx + 16; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (y > 0) { const ni = idx - 256; if (!isOpaqueCube(blocks[ni]) && skyLightBuf[ni] < nextL) { skyLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
  }

  // 3. Block Light BFS (Torches, Lava, Glowstone, Jack o'Lantern, Fire, Nether Reactor)
  qHead = 0; qTail = 0;
  for (let i = 0; i < VOL; i++) {
    if (blkLightBuf[i] > 1) bfsQueue[qTail++] = i;
  }
  while (qHead < qTail) {
    const idx = bfsQueue[qHead++];
    const cur = blkLightBuf[idx];
    if (cur <= 1) continue;
    const nextL = cur - 1;
    const y = (idx / 256) | 0;
    const rem = idx & 255;
    const z = rem >> 4;
    const x = rem & 15;

    if (x > 0) { const ni = idx - 1; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (x < 15) { const ni = idx + 1; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (z > 0) { const ni = idx - 16; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (z < 15) { const ni = idx + 16; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (y > 0) { const ni = idx - 256; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
    if (y < WORLD_H - 1) { const ni = idx + 256; if (!isOpaqueCube(blocks[ni]) && blkLightBuf[ni] < nextL) { blkLightBuf[ni] = nextL; bfsQueue[qTail++] = ni; } }
  }
}

// ---------------------------------------------------------------------------
// Face Definitions & Per-Vertex Voxel Ambient Occlusion
// ---------------------------------------------------------------------------
const FACE_DEFS = [
  // +Y Top
  { dir: [0, 1, 0], shade: 1.00, key: 'top',
    verts: [[0,1,1,0,1],[1,1,1,1,1],[1,1,0,1,0],[0,1,0,0,0]],
    aoAxes: [[[-1,1,0],[0,1,1],[-1,1,1]], [[1,1,0],[0,1,1],[1,1,1]], [[1,1,0],[0,1,-1],[1,1,-1]], [[-1,1,0],[0,1,-1],[-1,1,-1]]] },
  // -Y Bottom
  { dir: [0,-1, 0], shade: 0.54, key: 'bottom',
    verts: [[0,0,0,0,1],[1,0,0,1,1],[1,0,1,1,0],[0,0,1,0,0]],
    aoAxes: [[[-1,-1,0],[0,-1,-1],[-1,-1,-1]], [[1,-1,0],[0,-1,-1],[1,-1,-1]], [[1,-1,0],[0,-1,1],[1,-1,1]], [[-1,-1,0],[0,-1,1],[-1,-1,1]]] },
  // +Z South/Front
  { dir: [0, 0, 1], shade: 0.84, key: 'front',
    verts: [[0,0,1,0,0],[1,0,1,1,0],[1,1,1,1,1],[0,1,1,0,1]],
    aoAxes: [[[-1,0,1],[0,-1,1],[-1,-1,1]], [[1,0,1],[0,-1,1],[1,-1,1]], [[1,0,1],[0,1,1],[1,1,1]], [[-1,0,1],[0,1,1],[-1,1,1]]] },
  // -Z North
  { dir: [0, 0,-1], shade: 0.84, key: 'side',
    verts: [[1,0,0,0,0],[0,0,0,1,0],[0,1,0,1,1],[1,1,0,0,1]],
    aoAxes: [[[1,0,-1],[0,-1,-1],[1,-1,-1]], [[-1,0,-1],[0,-1,-1],[-1,-1,-1]], [[-1,0,-1],[0,1,-1],[-1,1,-1]], [[1,0,-1],[0,1,-1],[1,1,-1]]] },
  // +X East
  { dir: [1, 0, 0], shade: 0.72, key: 'side',
    verts: [[1,0,1,0,0],[1,0,0,1,0],[1,1,0,1,1],[1,1,1,0,1]],
    aoAxes: [[[1,-1,0],[1,0,1],[1,-1,1]], [[1,-1,0],[1,0,-1],[1,-1,-1]], [[1,1,0],[1,0,-1],[1,1,-1]], [[1,1,0],[1,0,1],[1,1,1]]] },
  // -X West
  { dir: [-1,0, 0], shade: 0.72, key: 'side',
    verts: [[0,0,0,0,0],[0,0,1,1,0],[0,1,1,1,1],[0,1,0,0,1]],
    aoAxes: [[[-1,-1,0],[-1,0,-1],[-1,-1,-1]], [[-1,-1,0],[-1,0,1],[-1,-1,1]], [[-1,1,0],[-1,0,1],[-1,1,1]], [[-1,1,0],[-1,0,-1],[-1,1,-1]]] }
];

const AO_CURVE = [1.0, 0.80, 0.65, 0.50];

export function buildChunkGeometry(world, chunk, smoothLighting = true) {
  const blocks = chunk.blocks;
  computeChunkLighting(blocks);

  const ox = chunk.cx * CHUNK_SIZE;
  const oz = chunk.cz * CHUNK_SIZE;

  const getB = (lx, y, lz) => {
    if (y < 0 || y >= WORLD_H) return 0;
    if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE) {
      return blocks[lIdx(lx, y, lz)];
    }
    return world.getBlock(ox + lx, y, oz + lz);
  };

  const getSky = (lx, y, lz) => {
    if (y < 0) return 0;
    if (y >= WORLD_H) return 15;
    const cx = Math.max(0, Math.min(15, lx));
    const cz = Math.max(0, Math.min(15, lz));
    return skyLightBuf[lIdx(cx, y, cz)];
  };

  const getBlk = (lx, y, lz) => {
    if (y < 0 || y >= WORLD_H) return 0;
    const cx = Math.max(0, Math.min(15, lx));
    const cz = Math.max(0, Math.min(15, lz));
    return blkLightBuf[lIdx(cx, y, cz)];
  };

  const oPos = [], oUv = [], oLight = [], oIdx = [];
  const tPos = [], tUv = [], tLight = [], tIdx = [];

  const step = 1 / ATLAS_COLS;
  const eps = 0.0008;

  const pushQuad = (isTrans, p0, p1, p2, p3, tileIdx, l0, l1, l2, l3, vScale = 1, flipDiag = false) => {
    const pos = isTrans ? tPos : oPos;
    const uv = isTrans ? tUv : oUv;
    const lt = isTrans ? tLight : oLight;
    const idx = isTrans ? tIdx : oIdx;

    const base = pos.length / 3;
    const tc = tileIdx % ATLAS_COLS;
    const tr = Math.floor(tileIdx / ATLAS_COLS);
    const u0 = tc * step + eps;
    const u1 = (tc + 1) * step - eps;
    const vTop = 1 - tr * step - eps;
    const vBot = 1 - (tr + vScale) * step + eps;

    pos.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    uv.push(
      p0[3] ? u1 : u0, p0[4] ? vTop : vBot,
      p1[3] ? u1 : u0, p1[4] ? vTop : vBot,
      p2[3] ? u1 : u0, p2[4] ? vTop : vBot,
      p3[3] ? u1 : u0, p3[4] ? vTop : vBot
    );
    lt.push(
      l0[0], l0[1], l0[2],
      l1[0], l1[1], l1[2],
      l2[0], l2[1], l2[2],
      l3[0], l3[1], l3[2]
    );

    if (flipDiag) {
      idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    } else {
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };

  for (let y = 0; y < WORLD_H; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const id = blocks[lIdx(lx, y, lz)];
        if (id === 0) continue;
        const item = ITEMS[id];
        if (!item || !item.isBlock) continue;

        const wx = ox + lx;
        const wz = oz + lz;

        if (item.shape === 'cross') {
          const sl = getSky(lx, y, lz) / 15;
          const bl = Math.max(getBlk(lx, y, lz), item.light) / 15;
          const lv = [sl, bl, 0.96];
          const t = item.faces.side;
          pushQuad(true,
            [wx + 0.15, y, wz + 0.15, 0, 0], [wx + 0.85, y, wz + 0.85, 1, 0],
            [wx + 0.85, y + 1, wz + 0.85, 1, 1], [wx + 0.15, y + 1, wz + 0.15, 0, 1],
            t, lv, lv, lv, lv);
          pushQuad(true,
            [wx + 0.15, y, wz + 0.85, 0, 0], [wx + 0.85, y, wz + 0.15, 1, 0],
            [wx + 0.85, y + 1, wz + 0.15, 1, 1], [wx + 0.15, y + 1, wz + 0.85, 0, 1],
            t, lv, lv, lv, lv);
          continue;
        }

        if (item.shape === 'torch') {
          const t = item.faces.side;
          const lv = [1.0, 1.0, 1.15];
          const a = 0.43, b = 0.57, h = 0.68;
          pushQuad(true, [wx+a,y,wz+b,0,0],[wx+b,y,wz+b,1,0],[wx+b,y+h,wz+b,1,1],[wx+a,y+h,wz+b,0,1], t, lv,lv,lv,lv);
          pushQuad(true, [wx+b,y,wz+a,0,0],[wx+a,y,wz+a,1,0],[wx+a,y+h,wz+a,1,1],[wx+b,y+h,wz+a,0,1], t, lv,lv,lv,lv);
          pushQuad(true, [wx+b,y,wz+b,0,0],[wx+b,y,wz+a,1,0],[wx+b,y+h,wz+a,1,1],[wx+b,y+h,wz+b,0,1], t, lv,lv,lv,lv);
          pushQuad(true, [wx+a,y,wz+a,0,0],[wx+a,y,wz+b,1,0],[wx+a,y+h,wz+b,1,1],[wx+a,y+h,wz+a,0,1], t, lv,lv,lv,lv);
          pushQuad(true, [wx+a,y+h,wz+b,0,1],[wx+b,y+h,wz+b,1,1],[wx+b,y+h,wz+a,1,0],[wx+a,y+h,wz+a,0,0], t, lv,lv,lv,lv);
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
            const lv = [sl, bl, fd.shade];
            const p = fd.verts.map(([vx, vy, vz, u, vt]) => [wx + vx, y + vy * h, wz + vz, u, vt]);
            pushQuad(!isLava, p[0], p[1], p[2], p[3], item.faces.top, lv, lv, lv, lv);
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
            const lv = [sl, bl, fd.shade];
            const p = fd.verts.map(([vx, vy, vz, u, vt]) => [wx + vx, y + vy * h, wz + vz, u, vt]);
            pushQuad(false, p[0], p[1], p[2], p[3], item.faces[fd.key], lv, lv, lv, lv, dy === 0 ? 0.5 : 1);
          }
          continue;
        }

        // Standard Full Cube or Cactus with 4-corner Smooth AO + Sky/Block Light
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
          } else if (dy !== 0 && isOpaqueCube(nb)) {
            continue;
          }

          const tile = item.faces[fd.key];
          const v = fd.verts;
          const p0 = [isCactus && dy === 0 ? wx + (v[0][0] ? 1 - inset : inset) : wx + v[0][0], y + v[0][1], isCactus && dy === 0 ? wz + (v[0][2] ? 1 - inset : inset) : wz + v[0][2], v[0][3], v[0][4]];
          const p1 = [isCactus && dy === 0 ? wx + (v[1][0] ? 1 - inset : inset) : wx + v[1][0], y + v[1][1], isCactus && dy === 0 ? wz + (v[1][2] ? 1 - inset : inset) : wz + v[1][2], v[1][3], v[1][4]];
          const p2 = [isCactus && dy === 0 ? wx + (v[2][0] ? 1 - inset : inset) : wx + v[2][0], y + v[2][1], isCactus && dy === 0 ? wz + (v[2][2] ? 1 - inset : inset) : wz + v[2][2], v[2][3], v[2][4]];
          const p3 = [isCactus && dy === 0 ? wx + (v[3][0] ? 1 - inset : inset) : wx + v[3][0], y + v[3][1], isCactus && dy === 0 ? wz + (v[3][2] ? 1 - inset : inset) : wz + v[3][2], v[3][3], v[3][4]];

          const baseSky = getSky(lx + dx, y + dy, lz + dz) / 15;
          const baseBlk = Math.max(getBlk(lx + dx, y + dy, lz + dz), item.light) / 15;

          if (!smoothLighting) {
            const lv = [baseSky, baseBlk, fd.shade];
            pushQuad(isTrans, p0, p1, p2, p3, tile, lv, lv, lv, lv);
          } else {
            const lVerts = [];
            const aoVals = [];
            for (let vi = 0; vi < 4; vi++) {
              const [s1, s2, cr] = fd.aoAxes[vi];
              const o1 = isOpaqueCube(getB(lx + s1[0], y + s1[1], lz + s1[2])) ? 1 : 0;
              const o2 = isOpaqueCube(getB(lx + s2[0], y + s2[1], lz + s2[2])) ? 1 : 0;
              const oc = (o1 && o2) ? 1 : (isOpaqueCube(getB(lx + cr[0], y + cr[1], lz + cr[2])) ? 1 : 0);
              const occ = o1 + o2 + oc;
              const ao = AO_CURVE[occ];
              aoVals.push(ao);
              lVerts.push([baseSky, baseBlk, fd.shade * ao]);
            }
            // Flip quad diagonal when needed to prevent Minecraft AO anisotropy artifacts!
            const flipDiag = (aoVals[0] + aoVals[2]) < (aoVals[1] + aoVals[3]);
            pushQuad(isTrans, p0, p1, p2, p3, tile, lVerts[0], lVerts[1], lVerts[2], lVerts[3], 1, flipDiag);
          }
        }
      }
    }
  }

  const makeMesh = (pos, uv, lt, idx, mat) => {
    if (idx.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aLight', new THREE.Float32BufferAttribute(lt, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    return new THREE.Mesh(geo, mat);
  };

  return {
    opaqueMesh: makeMesh(oPos, oUv, oLight, oIdx, opaqueChunkMat),
    transMesh: makeMesh(tPos, tUv, tLight, tIdx, transChunkMat)
  };
}
