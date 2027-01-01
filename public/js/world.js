import * as THREE from 'three';
import { buildChunkGeometry } from './mesher.js';

export const CHUNK_SIZE = 16;
export const WORLD_H = 160;
export const SEA_LEVEL = 62;

// ---------------------------------------------------------------------------
// Fast Deterministic 2D & 3D Value Noise + Ridged Multifractal Mountains
// ---------------------------------------------------------------------------
export function hash2(seed, x, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash3(seed, x, y, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 1274126177) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(seed, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(seed, xi, zi), b = hash2(seed, xi + 1, zi);
  const c = hash2(seed, xi, zi + 1), d = hash2(seed, xi + 1, zi + 1);
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}

function valueNoise3D(seed, x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const n000 = hash3(seed, xi, yi, zi),         n100 = hash3(seed, xi + 1, yi, zi);
  const n010 = hash3(seed, xi, yi + 1, zi),     n110 = hash3(seed, xi + 1, yi + 1, zi);
  const n001 = hash3(seed, xi, yi, zi + 1),     n101 = hash3(seed, xi + 1, yi, zi + 1);
  const n011 = hash3(seed, xi, yi + 1, zi + 1), n111 = hash3(seed, xi + 1, yi + 1, zi + 1);
  const x00 = n000 + (n100 - n000) * u, x10 = n010 + (n110 - n010) * u;
  const x01 = n001 + (n101 - n001) * u, x11 = n011 + (n111 - n011) * u;
  return (x00 + (x10 - x00) * v) + ((x01 + (x11 - x01) * v) - (x00 + (x10 - x00) * v)) * w;
}

function fbm2(seed, x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(seed + i * 97, x * freq, z * freq) * amp;
    norm += amp; amp *= 0.5; freq *= 2.02;
  }
  return val / norm;
}

function ridgedFbm2(seed, x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(seed + i * 131, x * freq, z * freq);
    const r = 1.0 - Math.abs(n * 2.0 - 1.0);
    val += (r * r) * amp; norm += amp; amp *= 0.52; freq *= 2.05;
  }
  return val / norm;
}

// ---------------------------------------------------------------------------
// Authentic Bedrock 1.8.0 Biome Classifier (Overworld + Nether + End)
// ---------------------------------------------------------------------------
export function getBiomeAt(seed, x, z, dim = 'overworld') {
  if (dim === 'nether') return 'nether_wastes';
  if (dim === 'end') return 'the_end';

  const cont = fbm2(seed + 11, x * 0.0055, z * 0.0055, 3);
  const lakeField = fbm2(seed + 317, x * 0.011, z * 0.011, 3);
  const ridge = ridgedFbm2(seed + 47, x * 0.0095, z * 0.0095, 4);
  const temp = fbm2(seed + 509, x * 0.0042, z * 0.0042, 3);
  const moist = fbm2(seed + 821, x * 0.0045, z * 0.0045, 3);
  const rare = fbm2(seed + 1423, x * 0.003, z * 0.003, 2);

  if (cont < 0.34 || lakeField < 0.30) {
    if (temp < 0.30) return 'frozen_ocean';
    if (temp > 0.62) return 'warm_ocean'; // Coral reefs & tropical fish!
    return 'deep_ocean';
  }
  if (rare > 0.84) return 'mushroom_island';
  if (ridge > 0.62 || cont > 0.64) return temp < 0.40 ? 'snow_mountains' : 'extreme_hills';
  if (temp > 0.70 && moist < 0.42) return 'desert';
  if (temp > 0.64 && moist > 0.62) return 'jungle'; // Bamboo & Pandas (1.8.0!)
  if (temp > 0.62) return 'savanna';
  if (temp < 0.28) return moist > 0.56 ? 'ice_spikes' : 'ice_plains';
  if (temp < 0.40) return moist > 0.58 ? 'mega_taiga' : 'taiga';
  if (moist > 0.70) return 'swampland';
  if (moist > 0.60) return rare < 0.38 ? 'dark_forest' : 'birch_forest';
  if (moist > 0.48) return 'forest';
  return rare > 0.62 ? 'flower_forest' : 'plains';
}

export function getSurfaceY(seed, worldType, x, z, dim = 'overworld') {
  if (dim === 'nether') return 64;
  if (dim === 'end') return 64;
  if (worldType === 'flat') return 4;

  const cont = fbm2(seed + 11, x * 0.0055, z * 0.0055, 3);
  const ridge = ridgedFbm2(seed + 47, x * 0.0095, z * 0.0095, 4);
  const hills = fbm2(seed + 73, x * 0.016, z * 0.016, 4);
  const detail = fbm2(seed + 193, x * 0.048, z * 0.048, 2);
  const lakeField = fbm2(seed + 317, x * 0.011, z * 0.011, 3);
  const river = Math.abs(fbm2(seed + 419, x * 0.0065, z * 0.0065, 3) - 0.5);

  let h = 65 + (hills - 0.45) * 20 + (detail - 0.5) * 4;
  const mtnMask = Math.max(0, (cont - 0.46) / 0.54);
  h += Math.pow(ridge, 1.55) * (26 + mtnMask * 72);

  if (cont < 0.34) { const ot = (0.34 - cont) / 0.34; h -= ot * ot * 44; }
  if (lakeField < 0.35) { const lt = (0.35 - lakeField) / 0.35; h -= lt * lt * 40; }
  if (river < 0.055) { const rt = 1 - river / 0.055; h -= rt * rt * 18; }

  const distSq = x * x + z * z;
  if (distSq < 196) {
    const t = Math.max(0, 1 - distSq / 196);
    h = h * (1 - t * 0.78) + 69 * (t * 0.78);
  }
  return Math.max(8, Math.min(WORLD_H - 12, Math.floor(h)));
}

// ---------------------------------------------------------------------------
// Multi-Dimension Infinite Chunked World Manager (Overworld, Nether, End)
// ---------------------------------------------------------------------------
export class InfiniteWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.seed = 133701;
    this.worldType = 'infinite';
    this.dimension = 'overworld';
    this.bonusChest = false;
    this.chunks = new Map();
    this.pendingDeltas = new Map();
    this.localEdits = new Map();
    this.subbedChunks = new Set();
    this.dirtyChunks = new Set();
    this.onRequestChunkSub = null;
    this.smoothLighting = true;
  }

  reset({ seed, worldType = 'infinite', dimension = 'overworld', bonusChest = false }) {
    for (const ch of this.chunks.values()) this._disposeChunkMeshes(ch);
    this.chunks.clear();
    this.pendingDeltas.clear();
    this.localEdits.clear();
    this.subbedChunks.clear();
    this.dirtyChunks.clear();
    this.seed = seed | 0;
    this.worldType = worldType;
    this.dimension = dimension;
    this.bonusChest = Boolean(bonusChest);
  }

  switchDimension(dim) {
    for (const ch of this.chunks.values()) this._disposeChunkMeshes(ch);
    this.chunks.clear();
    this.pendingDeltas.clear();
    this.subbedChunks.clear();
    this.dirtyChunks.clear();
    this.dimension = dim;
    // Re-apply local singleplayer edits for the target dimension!
    const prefix = `${dim}:`;
    for (const [k, bid] of this.localEdits.entries()) {
      if (!k.startsWith(prefix)) continue;
      const parts = k.slice(prefix.length).split(',').map(Number);
      if (parts.length !== 3 || !parts.every(Number.isFinite)) continue;
      const [x, y, z] = parts;
      const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
      const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const key = `${cx},${cz}`;
      let dm = this.pendingDeltas.get(key);
      if (!dm) { dm = new Map(); this.pendingDeltas.set(key, dm); }
      dm.set(`${lx},${y},${lz}`, bid);
    }
  }

  _disposeChunkMeshes(ch) {
    if (ch.opaqueMesh) { this.group.remove(ch.opaqueMesh); ch.opaqueMesh.geometry.dispose(); ch.opaqueMesh = null; }
    if (ch.transMesh) { this.group.remove(ch.transMesh); ch.transMesh.geometry.dispose(); ch.transMesh = null; }
  }

  getBlock(x, y, z) {
    if (y < 0 || y >= WORLD_H) return 0;
    const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
    const ch = this.chunks.get(`${cx},${cz}`);
    if (!ch) return 0;
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return ch.blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
  }

  setBlock(x, y, z, id, recordLocal = false) {
    if (y < 0 || y >= WORLD_H) return;
    const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const key = `${cx},${cz}`;
    if (recordLocal) this.localEdits.set(`${this.dimension}:${x},${y},${z}`, id);

    let deltaMap = this.pendingDeltas.get(key);
    if (!deltaMap) { deltaMap = new Map(); this.pendingDeltas.set(key, deltaMap); }
    deltaMap.set(`${lx},${y},${lz}`, id);

    const ch = this.chunks.get(key);
    if (!ch) return;
    ch.blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] = id;
    this.dirtyChunks.add(key);
    if (lx === 0) this.dirtyChunks.add(`${cx - 1},${cz}`);
    if (lx === CHUNK_SIZE - 1) this.dirtyChunks.add(`${cx + 1},${cz}`);
    if (lz === 0) this.dirtyChunks.add(`${cx},${cz - 1}`);
    if (lz === CHUNK_SIZE - 1) this.dirtyChunks.add(`${cx},${cz + 1}`);
  }

  applyChunkDeltas(chunkDeltasObj) {
    if (!chunkDeltasObj) return;
    for (const [key, list] of Object.entries(chunkDeltasObj)) {
      let deltaMap = this.pendingDeltas.get(key);
      if (!deltaMap) { deltaMap = new Map(); this.pendingDeltas.set(key, deltaMap); }
      const ch = this.chunks.get(key);
      for (let i = 0; i < list.length; i++) {
        const [lx, y, lz, bid] = list[i];
        deltaMap.set(`${lx},${y},${lz}`, bid);
        if (ch && y >= 0 && y < WORLD_H) ch.blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] = bid;
      }
      if (ch) this.dirtyChunks.add(key);
    }
  }

  // -------------------------------------------------------------------------
  // Dimension Generators: Overworld (1.8.0), The Nether, The End
  // -------------------------------------------------------------------------
  generateChunk(cx, cz) {
    const key = `${cx},${cz}`;
    if (this.chunks.has(key)) return this.chunks.get(key);

    const blocks = new Uint8Array(CHUNK_SIZE * WORLD_H * CHUNK_SIZE);
    const setL = (lx, y, lz, id) => {
      if (lx < 0 || lx >= CHUNK_SIZE || y < 0 || y >= WORLD_H || lz < 0 || lz >= CHUNK_SIZE) return;
      blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] = id;
    };
    const getL = (lx, y, lz) => {
      if (lx < 0 || lx >= CHUNK_SIZE || y < 0 || y >= WORLD_H || lz < 0 || lz >= CHUNK_SIZE) return 0;
      return blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
    };
    const ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE;

    if (this.dimension === 'nether') {
      this._genNetherChunk(cx, cz, ox, oz, setL, getL);
    } else if (this.dimension === 'end') {
      this._genEndChunk(cx, cz, ox, oz, setL, getL);
    } else if (this.worldType === 'flat') {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        setL(lx, 0, lz, 11); setL(lx, 1, lz, 2); setL(lx, 2, lz, 2); setL(lx, 3, lz, 2); setL(lx, 4, lz, 1);
      }
    } else {
      this._genOverworldChunk(cx, cz, ox, oz, setL, getL);
    }

    const deltaMap = this.pendingDeltas.get(key);
    if (deltaMap) {
      for (const [k, bid] of deltaMap.entries()) {
        const p = k.split(',');
        setL(parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10), bid);
      }
    }
    const record = { cx, cz, key, blocks, opaqueMesh: null, transMesh: null, meshed: false };
    this.chunks.set(key, record);
    this.dirtyChunks.add(key);
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nk = `${cx + dx},${cz + dz}`;
      if (this.chunks.has(nk)) this.dirtyChunks.add(nk);
    }
    return record;
  }

  _genNetherChunk(cx, cz, ox, oz, setL, getL) {
    const LAVA_SEA = 32;
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = ox + lx, wz = oz + lz;
        setL(lx, 0, lz, 11);
        setL(lx, 120, lz, 11);

        const floorH = Math.floor(26 + fbm2(this.seed + 301, wx * 0.03, wz * 0.03, 3) * 32);
        const ceilH = Math.floor(88 + fbm2(this.seed + 601, wx * 0.03, wz * 0.03, 3) * 26);
        const isSoul = fbm2(this.seed + 888, wx * 0.05, wz * 0.05, 2) > 0.64;

        for (let y = 1; y < 120; y++) {
          const isSpawnSafe = (Math.abs(wx) <= 5 && Math.abs(wz) <= 5 && y >= 64 && y <= 70);
          if (isSpawnSafe) continue;
          if (Math.abs(wx) <= 4 && Math.abs(wz) <= 4 && y === 63) { setL(lx, y, lz, 14); continue; }

          if (y <= floorH) {
            if (y === floorH && isSoul && y <= LAVA_SEA + 5) setL(lx, y, lz, 97); // Soul Sand
            else if (y === floorH && y >= LAVA_SEA - 1 && y <= LAVA_SEA + 2 && hash2(this.seed, wx, wz) > 0.72) setL(lx, y, lz, 100); // Magma Block!
            else setL(lx, y, lz, hash3(this.seed + 77, wx, y, wz) > 0.94 ? 150 : 14); // Quartz Ore / Netherrack
          } else if (y >= ceilH) {
            setL(lx, y, lz, hash3(this.seed + 88, wx, y, wz) > 0.95 ? 150 : 14);
          } else if (y <= LAVA_SEA) {
            setL(lx, y, lz, 72); // Glowing Nether Lava Ocean!
          }
        }
        // Hanging Glowstone clusters under Nether ceiling!
        if (hash2(this.seed + 777, wx, wz) > 0.978) {
          for (let gy = ceilH - 1; gy >= ceilH - 4; gy--) setL(lx, gy, lz, 31);
        }
      }
    }
    // Nether Fortress Bridge along Z-axis every 4 chunks!
    if ((cx & 3) === 1) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 5; lx <= 10; lx++) {
          setL(lx, 56, lz, 75); // Nether Bricks walkway
          if (lx === 5 || lx === 10) setL(lx, 57, lz, 75);
          for (let py = 57; py <= 61; py++) if (lx > 5 && lx < 10) setL(lx, py, lz, 0);
        }
        if (lz === 8) {
          for (let py = 32; py < 56; py++) { setL(5, py, lz, 75); setL(10, py, lz, 75); }
          setL(7, 57, lz, 97); setL(7, 58, lz, 188); // Nether Wart garden!
        }
      }
    }
    // Return Nether Portal right beside spawn in Nether (0,0)
    if (cx === 0 && cz === 0) {
      for (let y = 64; y <= 68; y++) { setL(3, y, 2, 15); setL(6, y, 2, 15); }
      for (let x = 3; x <= 6; x++) { setL(x, 64, 2, 15); setL(x, 68, 2, 15); }
      for (let y = 65; y <= 67; y++) { setL(4, y, 2, 201); setL(5, y, 2, 201); }
    }
  }

  _genEndChunk(cx, cz, ox, oz, setL) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = ox + lx, wz = oz + lz;
        const r = Math.hypot(wx, wz);
        if (r < 36) {
          // Main End Island!
          const top = Math.floor(64 + (1 - r / 36) * 5 + Math.sin(wx * 0.15) * 1.2);
          const bot = Math.floor(54 + (r / 36) * 9);
          for (let y = bot; y <= top; y++) setL(lx, y, lz, 98); // End Stone
        } else if (r > 64) {
          // Outer End Islands with Chorus Plants!
          const isl = fbm2(this.seed + 999, wx * 0.025, wz * 0.025, 3);
          if (isl > 0.62) {
            const thick = Math.floor((isl - 0.62) * 32);
            for (let y = 60 - thick; y <= 64 + Math.floor(thick * 0.4); y++) setL(lx, y, lz, 98);
            const ty = 64 + Math.floor(thick * 0.4);
            if (hash2(this.seed + 555, wx, wz) > 0.985) {
              for (let cy = 1; cy <= 5; cy++) setL(lx, ty + cy, lz, 186);
              setL(lx, ty + 6, lz, 187); // Chorus Flower
            }
          }
        }
      }
    }
    // 6 Towering Obsidian Pillars around main End Island!
    const pillars = [[18, 0, 16], [-18, 0, 19], [0, 18, 22], [0, -18, 17], [13, 13, 24], [-13, -13, 20]];
    for (const [px, pz, ph] of pillars) {
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const lx = px + dx - ox, lz = pz + dz - oz;
        if (lx >= 0 && lx < 16 && lz >= 0 && lz < 16) {
          for (let y = 62; y <= 64 + ph; y++) setL(lx, y, lz, 15);
          if (dx === 0 && dz === 0) { setL(lx, 65 + ph, lz, 11); setL(lx, 66 + ph, lz, 87); } // Glowing Crystal Fire!
        }
      }
    }
    // Central Exit End Portal Fountain + Dragon Egg!
    if (cx === 0 && cz === 0) {
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
        setL(8 + dx, 68, 8 + dz, edge ? 11 : 203);
      }
      setL(8, 69, 8, 11); setL(8, 70, 8, 11); setL(8, 71, 8, 204); // Dragon Egg!
    }
  }

  _genOverworldChunk(cx, cz, ox, oz, setL, getL) {
    const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
    const biomes = new Array(CHUNK_SIZE * CHUNK_SIZE);

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = ox + lx, wz = oz + lz;
        const topY = getSurfaceY(this.seed, this.worldType, wx, wz, 'overworld');
        const biome = getBiomeAt(this.seed, wx, wz, 'overworld');
        heights[lz * CHUNK_SIZE + lx] = topY;
        biomes[lz * CHUNK_SIZE + lx] = biome;

        setL(lx, 0, lz, 11);
        if (hash2(this.seed + 3, wx, wz) > 0.55) setL(lx, 1, lz, 11);

        for (let y = 1; y <= topY; y++) {
          if (getL(lx, y, lz) === 11) continue;
          if (y >= 6 && y <= topY - 4 && y <= 58) {
            const c1 = valueNoise3D(this.seed + 401, wx * 0.068, y * 0.085, wz * 0.068);
            const c2 = valueNoise3D(this.seed + 709, wx * 0.095, y * 0.11, wz * 0.095);
            if (c1 > 0.67 && c2 > 0.54) { setL(lx, y, lz, y <= 10 ? 72 : 0); continue; }
          }
          if (y < topY - 3) {
            const r = hash3(this.seed + 613, wx, y, wz);
            if (y <= 15 && r > 0.992) setL(lx, y, lz, 41);
            else if (y <= 16 && r > 0.980) setL(lx, y, lz, 81);
            else if (y <= 30 && r > 0.985) setL(lx, y, lz, 40);
            else if (y <= 32 && r > 0.984) setL(lx, y, lz, 42);
            else if ((biome === 'extreme_hills' || biome === 'snow_mountains') && y <= 36 && r > 0.988) setL(lx, y, lz, 82);
            else if (y <= 60 && r > 0.968) setL(lx, y, lz, 39);
            else if (r > 0.950) setL(lx, y, lz, 38);
            else if (r < 0.025) setL(lx, y, lz, 6);
            else if (r < 0.045) setL(lx, y, lz, 74);  // Granite
            else if (r < 0.065) setL(lx, y, lz, 88);  // Diorite
            else if (r < 0.085) setL(lx, y, lz, 89);  // Andesite
            else setL(lx, y, lz, 3);
          } else if (y < topY) {
            if (topY <= SEA_LEVEL) setL(lx, y, lz, 5);
            else if (biome === 'desert') setL(lx, y, lz, y === topY - 1 ? 5 : 7);
            else if (topY > 86) setL(lx, y, lz, 3);
            else setL(lx, y, lz, 2);
          } else {
            if (topY < SEA_LEVEL) {
              const bed = hash2(this.seed + 77, wx, wz);
              setL(lx, y, lz, bed > 0.85 ? 8 : bed < 0.25 ? 6 : 5);
            } else if (topY <= SEA_LEVEL + 1 || biome === 'desert') setL(lx, y, lz, 5);
            else if (biome === 'mushroom_island') setL(lx, y, lz, 92); // Mycelium!
            else if (biome === 'mega_taiga' && hash2(this.seed + 19, wx, wz) > 0.4) setL(lx, y, lz, 91); // Podzol!
            else if (topY >= 104 || (topY >= 95 && (biome === 'ice_plains' || biome === 'snow_mountains' || biome === 'ice_spikes'))) setL(lx, y, lz, 9);
            else if (topY >= 86) setL(lx, y, lz, topY >= 98 ? 73 : (hash2(this.seed + 143, wx, wz) > 0.72 ? 74 : 3));
            else if (biome === 'ice_plains' || biome === 'ice_spikes' || biome === 'snow_mountains') setL(lx, y, lz, 73);
            else setL(lx, y, lz, 1);
          }
        }

        // 3D Cliff Overhangs on massive peaks
        if (topY > 82 && topY < WORLD_H - 16) {
          for (let oy = topY + 2; oy <= Math.min(WORLD_H - 6, topY + 11); oy++) {
            if (valueNoise3D(this.seed + 1237, wx * 0.055, oy * 0.08, wz * 0.055) > 0.79) setL(lx, oy, lz, oy > 102 ? 9 : 3);
          }
        }

        // Update Aquatic Ocean Fill + Coral Reefs + Kelp + Seagrass + Sea Pickles + Frozen Icebergs!
        for (let y = topY + 1; y <= SEA_LEVEL; y++) {
          const freeze = (y === SEA_LEVEL && (biome === 'frozen_ocean' || biome === 'ice_plains' || biome === 'ice_spikes'));
          setL(lx, y, lz, freeze ? 10 : 12);
        }
        if (topY < SEA_LEVEL - 2) {
          const uRoll = hash2(this.seed + 441, wx, wz);
          if (biome === 'warm_ocean' && uRoll > 0.88) {
            const coralId = 178 + Math.floor(hash2(this.seed + 449, wx, wz) * 5);
            const ch = 1 + Math.floor(hash2(this.seed + 457, wx, wz) * 3);
            for (let cy = 1; cy <= ch && topY + cy < SEA_LEVEL - 1; cy++) setL(lx, topY + cy, lz, coralId);
            if (uRoll > 0.96 && topY + ch + 1 < SEA_LEVEL) setL(lx, topY + ch + 1, lz, 177); // Sea Pickle!
          } else if (uRoll > 0.93) {
            const kh = 2 + Math.floor(hash2(this.seed + 463, wx, wz) * 5);
            for (let ky = 1; ky <= kh && topY + ky < SEA_LEVEL; ky++) setL(lx, topY + ky, lz, 175); // Kelp!
          } else if (uRoll < 0.14) {
            setL(lx, topY + 1, lz, 176); // Seagrass
          }
        }
        // Ice Spikes Biome Spires!
        if (biome === 'ice_spikes' && topY > SEA_LEVEL + 1 && hash2(this.seed + 809, wx, wz) > 0.984) {
          const spH = 8 + Math.floor(hash2(this.seed + 811, wx, wz) * 14);
          for (let sy = 1; sy <= spH; sy++) setL(lx, topY + sy, lz, sy > spH - 3 ? 96 : 95);
        }
      }
    }

    // Mountain Waterfalls
    if (hash2(this.seed + 2441, cx, cz) > 0.65) {
      let bestX = -1, bestZ = -1, bestH = 88;
      for (let lz = 2; lz < 14; lz++) for (let lx = 2; lx < 14; lx++) {
        const h = heights[lz * 16 + lx];
        if (h > bestH && h < 128) { bestH = h; bestX = lx; bestZ = lz; }
      }
      if (bestX >= 0) for (let wy = bestH; wy >= SEA_LEVEL; wy--) if (getL(bestX, wy, bestZ) === 0 || wy >= bestH - 2) setL(bestX, wy, bestZ, 12);
    }

    // Authentic Bedrock 1.8.0 Structures: Village Cabins, Desert Temples, Shipwrecks, Ocean Monuments, Witch Huts
    const sRoll = hash2(this.seed + 1999, cx, cz);
    const cBiome = biomes[8 * 16 + 8], cH = heights[8 * 16 + 8];
    if (sRoll > 0.93 && (cx !== 0 || cz !== 0)) {
      if ((cBiome === 'warm_ocean' || cBiome === 'deep_ocean') && cH < SEA_LEVEL - 4) {
        if (sRoll > 0.97) {
          // Ocean Monument (Prismarine + Sea Lanterns!)
          for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
            setL(8 + dx, cH, 8 + dz, 169);
            if (Math.abs(dx) === 4 || Math.abs(dz) === 4) { setL(8 + dx, cH + 1, 8 + dz, 170); setL(8 + dx, cH + 2, 8 + dz, 171); }
          }
          setL(8, cH + 3, 8, 172); setL(8, cH + 1, 8, 44); // Gold core & Sea Lantern!
        } else {
          // Update Aquatic Shipwreck!
          for (let dz = -3; dz <= 3; dz++) for (let dx = -1; dx <= 1; dx++) {
            setL(8 + dx, cH + 1, 8 + dz, 19);
            if (Math.abs(dx) === 1 || Math.abs(dz) === 3) setL(8 + dx, cH + 2, 8 + dz, 16);
          }
          for (let my = 2; my <= 7; my++) setL(8, cH + my, 8, 16); // Mast
          setL(8, cH + 2, 6, 29); // Treasure Chest!
        }
      } else if (cBiome === 'desert' && cH > SEA_LEVEL + 2 && cH < 86) {
        // Desert Pyramid Temple!
        for (let tier = 0; tier < 5; tier++) {
          const rad = 5 - tier;
          for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
            const edge = Math.abs(dx) === rad || Math.abs(dz) === rad || tier === 4;
            setL(8 + dx, cH + tier, 8 + dz, edge ? (tier === 2 && (dx === 0 || dz === 0) ? 94 : 7) : 0);
          }
        }
        setL(8, cH, 8, 29); setL(8, cH + 1, 8, 63);
      } else if (cH > SEA_LEVEL + 1 && cH < 84) {
        // Village House (with Bed, Crafting Table, Furnace, Chest, Enchanting/Torch)
        const y0 = cH;
        const logId = cBiome === 'savanna' ? 157 : cBiome === 'jungle' ? 156 : (cBiome === 'taiga' || cBiome === 'ice_plains') ? 18 : 16;
        const plkId = cBiome === 'savanna' ? 160 : cBiome === 'jungle' ? 159 : 19;
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
          setL(8 + dx, y0 - 1, 8 + dz, 4); setL(8 + dx, y0, 8 + dz, 4);
          const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
          const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
          for (let py = 1; py <= 3; py++) {
            if (corner) setL(8 + dx, y0 + py, 8 + dz, logId);
            else if (edge) setL(8 + dx, y0 + py, 8 + dz, (dz === 2 && dx === 0 && py <= 2) ? 0 : (py === 2 && (dx === 0 || dz === 0)) ? 25 : plkId);
            else setL(8 + dx, y0 + py, 8 + dz, 0);
          }
          setL(8 + dx, y0 + 4, 8 + dz, logId);
        }
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) setL(8 + dx, y0 + 5, 8 + dz, plkId);
        setL(7, y0 + 1, 7, 27); setL(9, y0 + 1, 7, 28); setL(7, y0 + 1, 9, 168); setL(8, y0 + 2, 7, 63);
      }
    }

    if (this.bonusChest && cx === 0 && cz === 0) {
      const sy = heights[2 * 16 + 2];
      setL(2, sy + 1, 2, 29); setL(3, sy + 1, 2, 63); setL(1, sy + 1, 2, 63);
    }

    // Trees (all 6 wood families!), Bamboo (1.8.0!), Flowers, Giant Mushrooms, Lily Pads, Cacti
    for (let lz = 2; lz < 14; lz++) for (let lx = 2; lx < 14; lx++) {
      const wx = ox + lx, wz = oz + lz;
      const topY = heights[lz * 16 + lx], biome = biomes[lz * 16 + lx], surf = getL(lx, topY, lz);
      if (topY >= WORLD_H - 12 || getL(lx, topY + 1, lz) !== 0) continue;
      if (Math.abs(wx) <= 3 && Math.abs(wz) <= 3) continue;
      const r = hash2(this.seed + 901, wx, wz);

      if (surf === 12 && biome === 'swampland' && topY === SEA_LEVEL - 1 && r > 0.94) {
        setL(lx, SEA_LEVEL + 1, lz, 185); // Lily Pad!
        continue;
      }

      if (surf === 1 || surf === 73 || surf === 91 || surf === 92) {
        if (biome === 'mushroom_island' && r > 0.975) {
          // Giant Red Mushroom!
          for (let my = 1; my <= 4; my++) setL(lx, topY + my, lz, 47);
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) setL(lx + dx, topY + 5, lz + dz, 51);
          continue;
        }
        if (biome === 'jungle' && r > 0.92 && r < 0.96) {
          // Bedrock 1.8.0 Bamboo Forest!
          const bh = 4 + Math.floor(hash2(this.seed + 912, wx, wz) * 6);
          for (let by = 1; by <= bh; by++) setL(lx, topY + by, lz, 184);
          continue;
        }
        const treeThresh = (biome === 'forest' || biome === 'birch_forest' || biome === 'dark_forest' || biome === 'jungle') ? 0.955
          : (biome === 'taiga' || biome === 'mega_taiga' ? 0.968 : 0.988);
        if (r > treeThresh && (lx & 1) === 0 && (lz & 1) === 0) {
          if (biome === 'taiga' || biome === 'mega_taiga' || biome === 'ice_plains' || biome === 'snow_mountains') {
            const th = 5 + (hash2(this.seed + 929, wx, wz) > 0.5 ? 2 : 0);
            for (let ty = 1; ty <= th; ty++) setL(lx, topY + ty, lz, 18);
            for (let ly = 2; ly <= th + 1; ly++) {
              const rad = ly >= th ? 0 : (ly >= th - 1 ? 1 : 2);
              for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
                if (Math.abs(dx) + Math.abs(dz) <= rad + 1 && getL(lx + dx, topY + ly, lz + dz) === 0) setL(lx + dx, topY + ly, lz + dz, 78);
              }
            }
          } else {
            const logId = biome === 'birch_forest' ? 17 : biome === 'dark_forest' ? 158 : biome === 'savanna' ? 157 : biome === 'jungle' ? 156 : 16;
            const leafId = biome === 'birch_forest' ? 21 : biome === 'dark_forest' ? 164 : biome === 'savanna' ? 163 : biome === 'jungle' ? 162 : 20;
            const th = biome === 'jungle' ? 7 : 4 + (hash2(this.seed + 929, wx, wz) > 0.5 ? 1 : 0);
            for (let ty = 1; ty <= th; ty++) setL(lx, topY + ty, lz, logId);
            for (let ly = th - 1; ly <= th + 1; ly++) {
              const rad = ly === th + 1 ? 1 : 2;
              for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
                if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && ly === th) continue;
                if (getL(lx + dx, topY + ly, lz + dz) === 0) setL(lx + dx, topY + ly, lz + dz, leafId);
              }
            }
          }
        } else if (surf === 1 && r < (biome === 'flower_forest' ? 0.24 : 0.14)) {
          const f = hash2(this.seed + 977, wx, wz);
          setL(lx, topY + 1, lz, f < 0.54 ? 67 : f < 0.72 ? 64 : f < 0.86 ? 65 : 66);
        }
      } else if (surf === 5 && topY === SEA_LEVEL && r > 0.94) {
        if (getL(lx + 1, topY, lz) === 12 || getL(lx - 1, topY, lz) === 12 || getL(lx, topY, lz + 1) === 12 || getL(lx, topY, lz - 1) === 12) {
          for (let sy = 1; sy <= 3; sy++) setL(lx, topY + sy, lz, 71);
        }
      } else if (surf === 5 && biome === 'desert' && topY > SEA_LEVEL + 1) {
        if (r > 0.989) { setL(lx, topY + 1, lz, 22); setL(lx, topY + 2, lz, 22); }
        else if (r < 0.015) setL(lx, topY + 1, lz, 84);
      }
    }
  }

  updateStreaming(playerX, playerZ, renderDist = 4, budgetMs = 6.5) {
    const pcx = Math.floor(playerX / CHUNK_SIZE), pcz = Math.floor(playerZ / CHUNK_SIZE);
    const t0 = performance.now();

    const unloadDist = renderDist + 2;
    for (const [key, ch] of this.chunks.entries()) {
      if (Math.abs(ch.cx - pcx) > unloadDist || Math.abs(ch.cz - pcz) > unloadDist) {
        this._disposeChunkMeshes(ch);
        this.chunks.delete(key);
        this.dirtyChunks.delete(key);
      }
    }

    const needed = [], newSubs = [];
    for (let dz = -renderDist; dz <= renderDist; dz++) {
      for (let dx = -renderDist; dx <= renderDist; dx++) {
        if (dx * dx + dz * dz > renderDist * renderDist + 1) continue;
        const cx = pcx + dx, cz = pcz + dz;
        if (this.worldType === 'old' && this.dimension === 'overworld' && (cx < -8 || cx >= 8 || cz < -8 || cz >= 8)) continue;
        const key = `${cx},${cz}`;
        if (!this.subbedChunks.has(key)) { this.subbedChunks.add(key); newSubs.push([cx, cz]); }
        if (!this.chunks.has(key)) needed.push({ cx, cz, dist: dx * dx + dz * dz });
      }
    }
    if (newSubs.length > 0 && this.onRequestChunkSub) this.onRequestChunkSub(newSubs);

    needed.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < needed.length; i++) {
      this.generateChunk(needed[i].cx, needed[i].cz);
      if (performance.now() - t0 > budgetMs * 0.55) break;
    }

    if (this.dirtyChunks.size > 0) {
      const dirtyList = [];
      for (const key of this.dirtyChunks) {
        const ch = this.chunks.get(key);
        if (!ch) { this.dirtyChunks.delete(key); continue; }
        dirtyList.push({ ch, d: (ch.cx - pcx) * (ch.cx - pcx) + (ch.cz - pcz) * (ch.cz - pcz) });
      }
      dirtyList.sort((a, b) => a.d - b.d);
      for (let i = 0; i < dirtyList.length; i++) {
        const ch = dirtyList[i].ch;
        this._disposeChunkMeshes(ch);
        const { opaqueMesh, transMesh } = buildChunkGeometry(this, ch, this.smoothLighting);
        ch.opaqueMesh = opaqueMesh; ch.transMesh = transMesh;
        if (opaqueMesh) this.group.add(opaqueMesh);
        if (transMesh) this.group.add(transMesh);
        ch.meshed = true;
        this.dirtyChunks.delete(ch.key);
        if (performance.now() - t0 > budgetMs) break;
      }
    }
  }

  markAllDirty() { for (const key of this.chunks.keys()) this.dirtyChunks.add(key); }
}
