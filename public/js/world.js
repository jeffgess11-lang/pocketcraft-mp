import * as THREE from 'three';
import { ITEMS } from './blocks.js';
import { buildChunkGeometry } from './mesher.js';

export const CHUNK_SIZE = 16;
export const WORLD_H = 160;
export const SEA_LEVEL = 62;

// ---------------------------------------------------------------------------
// Fast Deterministic 2D & 3D Value Noise (matches server.js surface math!)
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
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(seed, xi, zi);
  const b = hash2(seed, xi + 1, zi);
  const c = hash2(seed, xi, zi + 1);
  const d = hash2(seed, xi + 1, zi + 1);
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}

function valueNoise3D(seed, x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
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
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

function ridgedFbm2(seed, x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(seed + i * 131, x * freq, z * freq);
    const r = 1.0 - Math.abs(n * 2.0 - 1.0);
    val += (r * r) * amp;
    norm += amp;
    amp *= 0.52;
    freq *= 2.05;
  }
  return val / norm;
}

export function getBiomeAt(seed, x, z) {
  const cont = fbm2(seed + 11, x * 0.0055, z * 0.0055, 3);
  const lakeField = fbm2(seed + 317, x * 0.011, z * 0.011, 3);
  const ridge = ridgedFbm2(seed + 47, x * 0.0095, z * 0.0095, 4);
  if (cont < 0.34 || lakeField < 0.30) return 'deep_lake';
  const temp = fbm2(seed + 509, x * 0.0042, z * 0.0042, 3);
  const moist = fbm2(seed + 821, x * 0.0045, z * 0.0045, 3);
  if (ridge > 0.62 || cont > 0.64) return temp < 0.42 ? 'snow_mountains' : 'mountains';
  if (temp > 0.68 && moist < 0.46) return 'desert';
  if (temp < 0.34) return 'snow';
  if (moist > 0.56) return temp > 0.50 ? 'birch_forest' : 'forest';
  return 'plains';
}

export function getSurfaceY(seed, worldType, x, z) {
  if (worldType === 'flat') return 4;
  const cont = fbm2(seed + 11, x * 0.0055, z * 0.0055, 3);
  const ridge = ridgedFbm2(seed + 47, x * 0.0095, z * 0.0095, 4);
  const hills = fbm2(seed + 73, x * 0.016, z * 0.016, 4);
  const detail = fbm2(seed + 193, x * 0.048, z * 0.048, 2);
  const lakeField = fbm2(seed + 317, x * 0.011, z * 0.011, 3);
  const river = Math.abs(fbm2(seed + 419, x * 0.0065, z * 0.0065, 3) - 0.5);

  // Massive soaring ridged mountains + lush rolling valleys
  let h = 65 + (hills - 0.45) * 20 + (detail - 0.5) * 4;

  const mtnMask = Math.max(0, (cont - 0.46) / 0.54);
  const peakBoost = Math.pow(ridge, 1.55) * (26 + mtnMask * 72);
  h += peakBoost;

  // Deep crystal lakes, fjords & oceans (plunging down to y ~ 24!)
  if (cont < 0.34) {
    const ot = (0.34 - cont) / 0.34;
    h -= ot * ot * 44;
  }
  if (lakeField < 0.35) {
    const lt = (0.35 - lakeField) / 0.35;
    h -= lt * lt * 40;
  }
  if (river < 0.055) {
    const rt = 1 - river / 0.055;
    h -= rt * rt * 18;
  }

  // Scenic spawn overlook plateau at (0, 0)
  const distSq = x * x + z * z;
  if (distSq < 196) {
    const t = Math.max(0, 1 - distSq / 196);
    const target = 69;
    h = h * (1 - t * 0.78) + target * (t * 0.78);
  }
  return Math.max(8, Math.min(WORLD_H - 12, Math.floor(h)));
}

// ---------------------------------------------------------------------------
// Infinite Chunked World Manager
// ---------------------------------------------------------------------------
export class InfiniteWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.seed = 133701;
    this.worldType = 'infinite';
    this.bonusChest = false;
    this.chunks = new Map();        // "cx,cz" -> ChunkRecord
    this.pendingDeltas = new Map(); // "cx,cz" -> Map<"lx,y,lz", blockId>
    this.localEdits = new Map();    // Persistent edits for local singleplayer saves
    this.subbedChunks = new Set();  // Already requested from server
    this.dirtyChunks = new Set();   // Needs re-meshing
    this.onRequestChunkSub = null;  // callback([[cx, cz], ...])
    this.smoothLighting = true;
  }

  reset({ seed, worldType = 'infinite', bonusChest = false }) {
    for (const ch of this.chunks.values()) this._disposeChunkMeshes(ch);
    this.chunks.clear();
    this.pendingDeltas.clear();
    this.localEdits.clear();
    this.subbedChunks.clear();
    this.dirtyChunks.clear();
    this.seed = seed | 0;
    this.worldType = worldType;
    this.bonusChest = Boolean(bonusChest);
  }

  _disposeChunkMeshes(ch) {
    if (ch.opaqueMesh) {
      this.group.remove(ch.opaqueMesh);
      ch.opaqueMesh.geometry.dispose();
      ch.opaqueMesh = null;
    }
    if (ch.transMesh) {
      this.group.remove(ch.transMesh);
      ch.transMesh.geometry.dispose();
      ch.transMesh = null;
    }
  }

  getChunk(cx, cz) {
    return this.chunks.get(`${cx},${cz}`) || null;
  }

  getBlock(x, y, z) {
    if (y < 0 || y >= WORLD_H) return 0;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const ch = this.chunks.get(`${cx},${cz}`);
    if (!ch) return 0;
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return ch.blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
  }

  setBlock(x, y, z, id, recordLocal = false) {
    if (y < 0 || y >= WORLD_H) return;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const key = `${cx},${cz}`;

    if (recordLocal) {
      this.localEdits.set(`${x},${y},${z}`, id);
    }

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
        if (ch && y >= 0 && y < WORLD_H) {
          ch.blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] = bid;
        }
      }
      if (ch) this.dirtyChunks.add(key);
    }
  }

  // Generate authentic Minecraft chunk (biomes, caves, ores, trees, cabins, desert wells)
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

    const ox = cx * CHUNK_SIZE;
    const oz = cz * CHUNK_SIZE;

    if (this.worldType === 'flat') {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          setL(lx, 0, lz, 11);
          setL(lx, 1, lz, 2);
          setL(lx, 2, lz, 2);
          setL(lx, 3, lz, 2);
          setL(lx, 4, lz, 1);
        }
      }
    } else {
      const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
      const biomes = new Array(CHUNK_SIZE * CHUNK_SIZE);

      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const wx = ox + lx;
          const wz = oz + lz;
          const topY = getSurfaceY(this.seed, this.worldType, wx, wz);
          const biome = getBiomeAt(this.seed, wx, wz);
          heights[lz * CHUNK_SIZE + lx] = topY;
          biomes[lz * CHUNK_SIZE + lx] = biome;

          setL(lx, 0, lz, 11); // Bedrock floor
          if (hash2(this.seed + 3, wx, wz) > 0.55) setL(lx, 1, lz, 11);

          for (let y = 1; y <= topY; y++) {
            if (getL(lx, y, lz) === 11) continue;

            // 3D Underground Cave Carver (spaghetti/cheese tunnels below surface)
            if (y >= 6 && y <= topY - 4 && y <= 58) {
              const c1 = valueNoise3D(this.seed + 401, wx * 0.068, y * 0.085, wz * 0.068);
              const c2 = valueNoise3D(this.seed + 709, wx * 0.095, y * 0.11, wz * 0.095);
              if (c1 > 0.67 && c2 > 0.54) {
                setL(lx, y, lz, y <= 10 ? 72 : 0); // Deep caves get glowing Lava lakes!
                continue;
              }
            }

            if (y < topY - 3) {
              // Authentic depth-stratified Ores & Granite pockets
              const r = hash3(this.seed + 613, wx, y, wz);
              if (y <= 15 && r > 0.992) setL(lx, y, lz, 41);          // Diamond Ore
              else if (y <= 16 && r > 0.980) setL(lx, y, lz, 81);     // Redstone Ore
              else if (y <= 30 && r > 0.985) setL(lx, y, lz, 40);     // Gold Ore
              else if (y <= 32 && r > 0.984) setL(lx, y, lz, 42);     // Lapis Ore
              else if ((biome === 'mountains' || biome === 'snow_mountains') && y <= 36 && r > 0.988) setL(lx, y, lz, 82); // Emerald
              else if (y <= 60 && r > 0.968) setL(lx, y, lz, 39);     // Iron Ore
              else if (r > 0.950) setL(lx, y, lz, 38);                // Coal Ore
              else if (r < 0.028) setL(lx, y, lz, 6);                 // Gravel
              else if (r < 0.055) setL(lx, y, lz, 74);                // Granite
              else setL(lx, y, lz, 3);                                // Stone
            } else if (y < topY) {
              if (topY <= SEA_LEVEL) setL(lx, y, lz, 5);
              else if (biome === 'desert') setL(lx, y, lz, y === topY - 1 ? 5 : 7);
              else if (topY > 86 && (biome === 'mountains' || biome === 'snow_mountains')) setL(lx, y, lz, 3);
              else setL(lx, y, lz, 2);
            } else {
              // Surface block (dramatic alpine stone cliffs & snow-capped summits!)
              if (topY < SEA_LEVEL) {
                const bed = hash2(this.seed + 77, wx, wz);
                setL(lx, y, lz, bed > 0.84 ? 8 : bed < 0.28 ? 6 : 5);
              } else if (topY <= SEA_LEVEL + 1 || biome === 'desert') {
                setL(lx, y, lz, 5); // Sand beach / Desert
              } else if (topY >= 104 || (topY >= 95 && (biome === 'snow' || biome === 'snow_mountains'))) {
                setL(lx, y, lz, 9); // Bright Snow-capped Alpine Peaks!
              } else if (topY >= 86) {
                // Steep dramatic exposed stone & granite cliffs with snow ledges
                const cliffRoll = hash2(this.seed + 143, wx, wz);
                setL(lx, y, lz, topY >= 98 ? 73 : (cliffRoll > 0.72 ? 74 : 3));
              } else if (biome === 'snow' || biome === 'snow_mountains') {
                setL(lx, y, lz, 73); // Snowy grass
              } else {
                setL(lx, y, lz, 1); // Lush Grass Block
              }
            }
          }

          // Dramatic 3D Mountain Cliff Overhangs & Floating Arches on tall peaks!
          if (topY > 82 && topY < WORLD_H - 16) {
            for (let oy = topY + 2; oy <= Math.min(WORLD_H - 6, topY + 12); oy++) {
              const arch = valueNoise3D(this.seed + 1237, wx * 0.055, oy * 0.08, wz * 0.055);
              if (arch > 0.79) {
                setL(lx, oy, lz, oy > 102 ? 9 : 3);
              }
            }
          }

          // Water fill up to SEA_LEVEL (deep crystal lakes & frozen alpine ponds!)
          for (let y = topY + 1; y <= SEA_LEVEL; y++) {
            setL(lx, y, lz, (y === SEA_LEVEL && (biome === 'snow' || biome === 'snow_mountains')) ? 10 : 12);
          }
        }
      }

      // Dramatic Mountain Waterfalls cascading down cliffs into valleys/lakes!
      if (hash2(this.seed + 2441, cx, cz) > 0.62) {
        let bestX = -1, bestZ = -1, bestH = 88;
        for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
          for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
            const h = heights[lz * CHUNK_SIZE + lx];
            if (h > bestH && h < 126) { bestH = h; bestX = lx; bestZ = lz; }
          }
        }
        if (bestX >= 0) {
          for (let wy = bestH; wy >= SEA_LEVEL; wy--) {
            if (getL(bestX, wy, bestZ) === 0 || wy >= bestH - 2) setL(bestX, wy, bestZ, 12);
          }
        }
      }

      // Deterministic Structures (Village Cabins & Desert Wells)
      const structRoll = hash2(this.seed + 1999, cx, cz);
      const centerBiome = biomes[8 * CHUNK_SIZE + 8];
      const centerH = heights[8 * CHUNK_SIZE + 8];

      if (structRoll > 0.94 && centerH > SEA_LEVEL + 2 && centerH < 82 && (cx !== 0 || cz !== 0)) {
        if (centerBiome === 'desert') {
          // Classic Desert Sandstone Well
          const y0 = centerH;
          for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) setL(8 + dx, y0, 8 + dz, 7);
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) setL(8 + dx, y0, 8 + dz, 12);
          for (const [px, pz] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
            for (let py = 1; py <= 3; py++) setL(8 + px, y0 + py, 8 + pz, 7);
          }
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) setL(8 + dx, y0 + 4, 8 + dz, 7);
        } else if (centerBiome === 'plains' || centerBiome === 'forest' || centerBiome === 'snow') {
          // Classic MCPE Village House / Cabin!
          const y0 = centerH;
          const logId = centerBiome === 'snow' ? 18 : 16;
          const plankId = centerBiome === 'snow' ? 77 : 19;
          for (let dz = -2; dz <= 2; dz++) {
            for (let dx = -2; dx <= 2; dx++) {
              setL(8 + dx, y0 - 1, 8 + dz, 4);
              setL(8 + dx, y0, 8 + dz, 4);
              const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
              const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
              for (let py = 1; py <= 3; py++) {
                if (corner) setL(8 + dx, y0 + py, 8 + dz, logId);
                else if (edge) {
                  if (dz === 2 && dx === 0 && py <= 2) setL(8 + dx, y0 + py, 8 + dz, 0); // Doorway
                  else if (py === 2 && (dx === 0 || dz === 0)) setL(8 + dx, y0 + py, 8 + dz, 25); // Glass window
                  else setL(8 + dx, y0 + py, 8 + dz, plankId);
                } else {
                  setL(8 + dx, y0 + py, 8 + dz, 0);
                }
              }
              setL(8 + dx, y0 + 4, 8 + dz, logId);
            }
          }
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) setL(8 + dx, y0 + 5, 8 + dz, plankId);
          setL(7, y0 + 1, 7, 27); // Crafting Table inside
          setL(9, y0 + 1, 7, 29); // Chest inside
          setL(8, y0 + 2, 7, 63); // Warm glowing Torch inside!
        }
      }

      // Bonus Chest at spawn (0, 0) chunk when enabled
      if (this.bonusChest && cx === 0 && cz === 0) {
        const sy = heights[2 * CHUNK_SIZE + 2];
        setL(2, sy + 1, 2, 29);
        setL(3, sy + 1, 2, 63);
        setL(1, sy + 1, 2, 63);
      }

      // Trees, Flowers, Tall Grass, Sugar Cane, Cacti
      for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
        for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
          const wx = ox + lx;
          const wz = oz + lz;
          const topY = heights[lz * CHUNK_SIZE + lx];
          const biome = biomes[lz * CHUNK_SIZE + lx];
          const surf = getL(lx, topY, lz);
          if (topY >= WORLD_H - 10 || getL(lx, topY + 1, lz) !== 0) continue;
          if (Math.abs(wx) <= 3 && Math.abs(wz) <= 3) continue; // Keep spawn clear

          const r = hash2(this.seed + 901, wx, wz);

          if (surf === 1 || surf === 73) {
            const treeThresh = (biome === 'forest' || biome === 'birch_forest') ? 0.955
              : (biome === 'snow' ? 0.972 : 0.989);
            if (r > treeThresh && (lx & 1) === 0 && (lz & 1) === 0) {
              if (biome === 'snow' || biome === 'snow_mountains') {
                // Classic Conical Spruce Tree
                const th = 5 + (hash2(this.seed + 929, wx, wz) > 0.5 ? 2 : 0);
                for (let ty = 1; ty <= th; ty++) setL(lx, topY + ty, lz, 18);
                for (let ly = 2; ly <= th + 1; ly++) {
                  const rad = ly >= th ? 0 : (ly >= th - 1 ? 1 : 2);
                  for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
                    if (Math.abs(dx) + Math.abs(dz) > rad + 1) continue;
                    if (getL(lx + dx, topY + ly, lz + dz) === 0) setL(lx + dx, topY + ly, lz + dz, 78);
                  }
                }
              } else {
                // Classic Oak or Birch Tree
                const isBirch = biome === 'birch_forest' || (biome === 'forest' && hash2(this.seed + 919, wx, wz) > 0.65);
                const logId = isBirch ? 17 : 16;
                const leafId = isBirch ? 21 : 20;
                const th = 4 + (hash2(this.seed + 929, wx, wz) > 0.5 ? 1 : 0);
                for (let ty = 1; ty <= th; ty++) setL(lx, topY + ty, lz, logId);
                for (let ly = th - 1; ly <= th + 1; ly++) {
                  const rad = ly === th + 1 ? 1 : 2;
                  for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
                    if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && ly === th) continue;
                    if (getL(lx + dx, topY + ly, lz + dz) === 0) setL(lx + dx, topY + ly, lz + dz, leafId);
                  }
                }
              }
            } else if (surf === 1 && r < 0.14) {
              const f = hash2(this.seed + 977, wx, wz);
              if (f < 0.58) setL(lx, topY + 1, lz, 67);      // Tall Grass
              else if (f < 0.74) setL(lx, topY + 1, lz, 64); // Dandelion
              else if (f < 0.88) setL(lx, topY + 1, lz, 65); // Iconic MCPE Cyan Flower
              else setL(lx, topY + 1, lz, 66);               // Poppy
            }
          } else if (surf === 5 && topY === SEA_LEVEL) {
            if (r > 0.94 && (getL(lx + 1, topY, lz) === 12 || getL(lx - 1, topY, lz) === 12 || getL(lx, topY, lz + 1) === 12 || getL(lx, topY, lz - 1) === 12)) {
              const sh = 2 + (hash2(this.seed + 997, wx, wz) > 0.5 ? 1 : 0);
              for (let sy = 1; sy <= sh; sy++) setL(lx, topY + sy, lz, 71);
            }
          } else if (surf === 5 && biome === 'desert' && topY > SEA_LEVEL + 1) {
            if (r > 0.989) {
              setL(lx, topY + 1, lz, 22);
              setL(lx, topY + 2, lz, 22);
              if (hash2(this.seed + 955, wx, wz) > 0.5) setL(lx, topY + 3, lz, 22);
            } else if (r < 0.015) {
              setL(lx, topY + 1, lz, 84); // Dead Bush
            }
          }
        }
      }
    }

    // Overlay any known server/local deltas for this chunk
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

    // Mark already-loaded neighbors dirty so seam faces cull cleanly
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nk = `${cx + dx},${cz + dz}`;
      if (this.chunks.has(nk)) this.dirtyChunks.add(nk);
    }
    return record;
  }

  // Time-budgeted streaming around player (keeps iPad 9 silky smooth!)
  updateStreaming(playerX, playerZ, renderDist = 4, budgetMs = 6.5) {
    const pcx = Math.floor(playerX / CHUNK_SIZE);
    const pcz = Math.floor(playerZ / CHUNK_SIZE);
    const t0 = performance.now();

    // 1. Unload distant chunks to keep RAM lean on 3GB iPad
    const unloadDist = renderDist + 2;
    for (const [key, ch] of this.chunks.entries()) {
      if (Math.abs(ch.cx - pcx) > unloadDist || Math.abs(ch.cz - pcz) > unloadDist) {
        this._disposeChunkMeshes(ch);
        this.chunks.delete(key);
        this.dirtyChunks.delete(key);
      }
    }

    // 2. Collect missing chunks sorted nearest-first
    const needed = [];
    const newSubs = [];
    for (let dz = -renderDist; dz <= renderDist; dz++) {
      for (let dx = -renderDist; dx <= renderDist; dx++) {
        if (dx * dx + dz * dz > renderDist * renderDist + 1) continue;
        const cx = pcx + dx;
        const cz = pcz + dz;
        if (this.worldType === 'old' && (cx < -8 || cx >= 8 || cz < -8 || cz >= 8)) continue;
        const key = `${cx},${cz}`;
        if (!this.subbedChunks.has(key)) {
          this.subbedChunks.add(key);
          newSubs.push([cx, cz]);
        }
        if (!this.chunks.has(key)) {
          needed.push({ cx, cz, dist: dx * dx + dz * dz });
        }
      }
    }
    if (newSubs.length > 0 && this.onRequestChunkSub) {
      this.onRequestChunkSub(newSubs);
    }

    needed.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < needed.length; i++) {
      this.generateChunk(needed[i].cx, needed[i].cz);
      if (performance.now() - t0 > budgetMs * 0.55) break;
    }

    // 3. Mesh dirty chunks nearest-first within remaining frame budget
    if (this.dirtyChunks.size > 0) {
      const dirtyList = [];
      for (const key of this.dirtyChunks) {
        const ch = this.chunks.get(key);
        if (!ch) { this.dirtyChunks.delete(key); continue; }
        const d = (ch.cx - pcx) * (ch.cx - pcx) + (ch.cz - pcz) * (ch.cz - pcz);
        dirtyList.push({ ch, d });
      }
      dirtyList.sort((a, b) => a.d - b.d);

      for (let i = 0; i < dirtyList.length; i++) {
        const ch = dirtyList[i].ch;
        this._disposeChunkMeshes(ch);
        const { opaqueMesh, transMesh } = buildChunkGeometry(this, ch, this.smoothLighting);
        ch.opaqueMesh = opaqueMesh;
        ch.transMesh = transMesh;
        if (opaqueMesh) this.group.add(opaqueMesh);
        if (transMesh) this.group.add(transMesh);
        ch.meshed = true;
        this.dirtyChunks.delete(ch.key);
        if (performance.now() - t0 > budgetMs) break;
      }
    }
  }

  markAllDirty() {
    for (const key of this.chunks.keys()) this.dirtyChunks.add(key);
  }
}
