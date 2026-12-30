import * as THREE from 'three';

export const TILE_PX = 32;
export const ATLAS_COLS = 32;
export const ATLAS_SIZE = TILE_PX * ATLAS_COLS; // 1024x1024 -> 1024 slots of 32x32

export const T = {};
let nextTile = 0;

export const atlasCanvas = document.createElement('canvas');
atlasCanvas.width = ATLAS_SIZE;
atlasCanvas.height = ATLAS_SIZE;
export const actx = atlasCanvas.getContext('2d', { willReadFrequently: true });
actx.imageSmoothingEnabled = false;

function pxHash(x, y, s = 1) {
  let h = (Math.imul(x + 17, 374761393) + Math.imul(y + 31, 668265263) + Math.imul(s + 7, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rgb(r, g, b, a = 1) {
  r = Math.max(0, Math.min(255, r | 0));
  g = Math.max(0, Math.min(255, g | 0));
  b = Math.max(0, Math.min(255, b | 0));
  return a < 1 ? `rgba(${r},${g},${b},${a})` : `rgb(${r},${g},${b})`;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function makeTile(name, drawFn) {
  const idx = nextTile++;
  T[name] = idx;
  const ox = (idx % ATLAS_COLS) * TILE_PX;
  const oy = Math.floor(idx / ATLAS_COLS) * TILE_PX;
  actx.clearRect(ox, oy, TILE_PX, TILE_PX);
  const px = (x, y, col) => {
    if (x < 0 || x >= 16 || y < 0 || y >= 16) return;
    actx.fillStyle = col;
    actx.fillRect(ox + x * 2, oy + y * 2, 2, 2);
  };
  const fill = (x, y, w, h, col) => {
    actx.fillStyle = col;
    actx.fillRect(ox + x * 2, oy + y * 2, w * 2, h * 2);
  };
  const noiseFill = (r, g, b, spread, seed, a = 1) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = (pxHash(x, y, seed) - 0.5) * spread * 2;
        px(x, y, rgb(r + d, g + d, b + d, a));
      }
    }
  };
  drawFn({ px, fill, noiseFill, ox, oy });
  return idx;
}

// ---------------------------------------------------------------------------
// Build Complete Authentic MCPE 16x16 Pixel-Art Atlas
// ---------------------------------------------------------------------------
function buildAtlas() {
  // Grass Top, Side, Snow Side, Dirt
  makeTile('grass_top', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 1);
      px(x, y, rgb(92 + (h - 0.5) * 24, 168 + (h - 0.5) * 36, 58 + (h - 0.5) * 18));
    }
  });
  makeTile('dirt', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 2);
      const d = (h - 0.5) * 34;
      if (h > 0.89) px(x, y, rgb(156, 114, 78));
      else if (h < 0.09) px(x, y, rgb(86, 58, 36));
      else px(x, y, rgb(134 + d, 96 + d * 0.85, 67 + d * 0.7));
    }
  });
  makeTile('grass_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 3);
      const ov = 3 + ((x * 5 + (x % 3)) % 3);
      const d = (h - 0.5) * 30;
      if (y < ov) px(x, y, rgb(88 + d * 0.6, 166 + d, 56 + d * 0.5));
      else px(x, y, rgb(134 + d, 96 + d * 0.85, 67 + d * 0.7));
    }
  });
  makeTile('snow_grass_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 103);
      const ov = 4 + ((x * 3 + (x % 2)) % 3);
      const d = (h - 0.5) * 28;
      if (y < ov) px(x, y, rgb(240 + h * 15, 246 + h * 9, 254));
      else px(x, y, rgb(134 + d, 96 + d * 0.85, 67 + d * 0.7));
    }
  });

  // Stone, Cobble, Mossy Cobble, Granite, Andesite, Bedrock
  makeTile('stone', ({ px }) => {
    for (let y = 0; y < 16; y++) {
      const band = (y % 4 === 0) ? -7 : ((y % 4 === 2) ? 5 : 0);
      for (let x = 0; x < 16; x++) {
        const v = 128 + band + (pxHash(x, y, 4) - 0.5) * 24;
        px(x, y, rgb(v, v, v + 2));
      }
    }
  });
  makeTile('cobble', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 5);
      const grout = (y === 0 || y === 5 || y === 10 || y === 15) ||
        (y < 5 && (x === 5 || x === 12)) ||
        (y >= 5 && y < 10 && (x === 2 || x === 9 || x === 15)) ||
        (y >= 10 && (x === 6 || x === 13));
      const v = grout ? 74 + (h - 0.5) * 16 : 132 + (h - 0.5) * 34;
      px(x, y, rgb(v, v, v));
    }
  });
  makeTile('mossy_cobble', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 6);
      const grout = (y % 5 === 0) || (y < 5 ? x === 5 || x === 12 : (y < 10 ? x === 2 || x === 9 : x === 6 || x === 13));
      if (pxHash(x, y, 60) > 0.65 || (grout && h > 0.35)) px(x, y, rgb(64 + h * 35, 118 + h * 45, 52 + h * 20));
      else { const v = grout ? 74 : 128 + (h - 0.5) * 30; px(x, y, rgb(v, v, v)); }
    }
  });
  makeTile('granite', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 104);
      const d = (h - 0.5) * 36;
      px(x, y, rgb(156 + d, 112 + d * 0.8, 96 + d * 0.7));
    }
  });
  makeTile('bedrock', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 13);
      const v = h < 0.35 ? 36 : (h < 0.7 ? 68 : 108);
      px(x, y, rgb(v, v, v));
    }
  });

  // Sand, Gravel, Sandstone, Clay, Snow, Ice
  makeTile('sand', ({ noiseFill }) => noiseFill(224, 212, 160, 12, 7));
  makeTile('gravel', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = 112 + (pxHash(x, y, 8) - 0.5) * 58;
      px(x, y, rgb(v + 5, v, v + 2));
    }
  });
  makeTile('sandstone_top', ({ noiseFill }) => noiseFill(224, 211, 158, 12, 9));
  makeTile('sandstone_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let d = (pxHash(x, y, 10) - 0.5) * 18;
      if (y < 4) d += (x % 4 === 0 ? -18 : 10);
      else if (y === 4 || y === 10) d -= 20;
      px(x, y, rgb(220 + d, 206 + d, 152 + d));
    }
  });
  makeTile('clay', ({ noiseFill }) => noiseFill(158, 164, 178, 14, 11));
  makeTile('snow', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 12);
      px(x, y, rgb(238 + h * 16, 245 + h * 10, 253));
    }
  });
  makeTile('ice', ({ px, fill }) => {
    fill(0, 0, 16, 16, 'rgba(136, 192, 248, 0.78)');
    for (let i = 0; i < 12; i++) {
      px(i + 2, i + 1, 'rgba(235, 248, 255, 0.85)');
      if (i < 7) px(i + 7, i + 2, 'rgba(235, 248, 255, 0.65)');
    }
    for (let x = 0; x < 16; x++) { px(x, 0, 'rgba(180,220,255,0.85)'); px(0, x, 'rgba(180,220,255,0.85)'); }
  });

  // Water & Lava (animated dynamically too!)
  makeTile('water', () => {});
  makeTile('lava', () => {});
  drawAnimatedLiquids(0);

  // Nether & Obsidian
  makeTile('netherrack', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 15);
      px(x, y, rgb(120 + (h - 0.5) * 52, 52 + (h - 0.5) * 26, 52 + (h - 0.5) * 24));
    }
  });
  makeTile('obsidian', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 16);
      if (h > 0.82) px(x, y, rgb(68, 46, 98));
      else px(x, y, rgb(22 + h * 20, 16 + h * 14, 34 + h * 26));
    }
  });
  makeTile('glowing_obsidian', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 17);
      if (h > 0.72) px(x, y, rgb(240, 72 + h * 60, 48));
      else px(x, y, rgb(42 + h * 28, 16, 22));
    }
  });
  makeTile('nether_brick', ({ px }) => {
    for (let y = 0; y < 16; y++) {
      const mh = (y % 4 === 0), row = Math.floor(y / 4);
      for (let x = 0; x < 16; x++) {
        const mv = ((x + (row % 2) * 4) % 8 === 0);
        const h = (pxHash(x, y, 119) - 0.5) * 16;
        if (mh || mv) px(x, y, rgb(28, 16, 20));
        else px(x, y, rgb(58 + h, 30 + h * 0.5, 36 + h * 0.5));
      }
    }
  });

  // Logs, Planks, Leaves
  makeTile('oak_log_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const st = (x % 3 === 0) ? -14 : (x % 3 === 1 ? 8 : 0);
      const h = (pxHash(x, y, 18) - 0.5) * 22;
      px(x, y, rgb(104 + st + h, 80 + st * 0.8 + h * 0.8, 50 + st * 0.5 + h * 0.5));
    }
  });
  makeTile('oak_log_top', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (ring > 6.4) px(x, y, rgb(92, 68, 42));
      else px(x, y, Math.floor(ring) % 2 === 0 ? rgb(186, 152, 98) : rgb(162, 128, 78));
    }
  });
  makeTile('birch_log_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 19);
      const k = (y % 4 === 1 && (x >= (y * 3) % 13 && x <= ((y * 3) % 13) + 2));
      if (k) px(x, y, rgb(50, 48, 46));
      else px(x, y, rgb(224 + (h - 0.5) * 18, 222 + (h - 0.5) * 18, 214 + (h - 0.5) * 18));
    }
  });
  makeTile('birch_log_top', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (ring > 6.4) px(x, y, rgb(216, 212, 204));
      else px(x, y, Math.floor(ring) % 2 === 0 ? rgb(212, 188, 134) : rgb(188, 162, 110));
    }
  });
  makeTile('spruce_log_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const st = (x % 3 === 0) ? -12 : 6;
      const h = (pxHash(x, y, 20) - 0.5) * 18;
      px(x, y, rgb(66 + st + h, 46 + st * 0.7 + h * 0.7, 30 + h * 0.5));
    }
  });

  const makePlanks = (name, r, g, b, seed) => makeTile(name, ({ px }) => {
    for (let y = 0; y < 16; y++) {
      const seam = (y % 4 === 0);
      for (let x = 0; x < 16; x++) {
        const h = (pxHash(x, y, seed) - 0.5) * 16;
        const vj = (y < 4 && x === 8) || (y >= 4 && y < 8 && x === 3) || (y >= 8 && y < 12 && x === 12) || (y >= 12 && x === 6);
        if (seam || vj) px(x, y, rgb(r - 48 + h * 0.5, g - 42 + h * 0.5, b - 30 + h * 0.5));
        else {
          const sh = (y % 4 === 1) ? 10 : (y % 4 === 3 ? -8 : 0);
          px(x, y, rgb(r + sh + h, g + sh * 0.8 + h * 0.8, b + sh * 0.5 + h * 0.5));
        }
      }
    }
  });
  makePlanks('planks', 174, 138, 84, 21);
  makePlanks('birch_planks', 206, 192, 136, 121);
  makePlanks('spruce_planks', 124, 88, 52, 122);

  makeTile('oak_leaves', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 22);
      if (h < 0.22 && (x + y) % 2 === 0) continue;
      px(x, y, rgb(48 + h * 34, 136 + (h - 0.3) * 62, 34 + h * 26));
    }
  });
  makeTile('birch_leaves', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 23);
      if (h < 0.22 && (x + y) % 2 === 1) continue;
      px(x, y, rgb(86 + h * 34, 162 + h * 46, 62 + h * 24));
    }
  });
  makeTile('spruce_leaves', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 123);
      if (h < 0.18 && (x + y) % 2 === 0) continue;
      px(x, y, rgb(34 + h * 24, 92 + h * 38, 48 + h * 24));
    }
  });

  // Cactus, Brick, Stone Bricks, Glass, Bookshelf, Crafting Table, Furnace, Chest, TNT, Glowstone, Nether Reactor
  makeTile('cactus_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const rib = (x % 4 === 0) ? -22 : (x % 4 === 2 ? 12 : 0);
      if ((x % 4 === 1) && (y % 5 === 2)) px(x, y, rgb(24, 34, 20));
      else px(x, y, rgb(56 + rib, 138 + rib, 48 + rib));
    }
  });
  makeTile('cactus_top', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      px(x, y, ring > 5.5 ? rgb(46, 120, 42) : rgb(104, 168, 78));
    }
  });
  makeTile('brick', ({ px }) => {
    for (let y = 0; y < 16; y++) {
      const mh = (y % 4 === 0), row = Math.floor(y / 4);
      for (let x = 0; x < 16; x++) {
        const mv = ((x + (row % 2) * 4) % 8 === 0);
        const h = (pxHash(x, y, 24) - 0.5) * 20;
        if (mh || mv) px(x, y, rgb(188 + h * 0.5, 184 + h * 0.5, 174 + h * 0.5));
        else px(x, y, rgb(158 + h, 72 + h * 0.6, 56 + h * 0.5));
      }
    }
  });
  makeTile('stone_bricks', ({ px }) => {
    for (let y = 0; y < 16; y++) {
      const mh = (y === 0 || y === 8);
      for (let x = 0; x < 16; x++) {
        const mv = (y < 8 ? x === 0 : x === 8);
        const h = (pxHash(x, y, 25) - 0.5) * 18;
        if (mh || mv) px(x, y, rgb(78, 78, 78));
        else if (y === 1 || y === 9) px(x, y, rgb(156 + h, 156 + h, 156 + h));
        else px(x, y, rgb(126 + h, 126 + h, 126 + h));
      }
    }
  });
  makeTile('glass', ({ px }) => {
    for (let i = 0; i < 16; i++) {
      px(i, 0, 'rgba(218,242,252,0.92)'); px(i, 15, 'rgba(180,218,236,0.92)');
      px(0, i, 'rgba(218,242,252,0.92)'); px(15, i, 'rgba(180,218,236,0.92)');
    }
    px(3, 4, 'rgba(255,255,255,0.85)'); px(4, 3, 'rgba(255,255,255,0.85)'); px(5, 2, 'rgba(255,255,255,0.75)');
    px(11, 12, 'rgba(255,255,255,0.8)'); px(12, 11, 'rgba(255,255,255,0.8)');
  });
  makeTile('bookshelf', ({ px, fill }) => {
    fill(0, 0, 16, 16, rgb(168, 132, 80));
    fill(0, 2, 16, 5, rgb(48, 36, 24)); fill(0, 9, 16, 5, rgb(48, 36, 24));
    const cols = ['#c23b3b', '#3b7dc2', '#4da348', '#d9b53f', '#9c4cc2', '#d46b34'];
    for (let s = 0; s < 2; s++) {
      const by = s === 0 ? 2 : 9;
      for (let x = 1; x < 15; x += 2) {
        fill(x, by + (x % 3 === 0 ? 1 : 0), 2, 5 - (x % 3 === 0 ? 1 : 0), cols[(x + s * 3) % cols.length]);
        px(x, by + 2, '#f5e7b2');
      }
    }
  });
  makeTile('craft_top', ({ px, fill }) => {
    fill(0, 0, 16, 16, rgb(156, 108, 62));
    for (let i = 0; i < 16; i++) {
      px(i, 0, rgb(92, 60, 32)); px(i, 15, rgb(92, 60, 32));
      px(0, i, rgb(92, 60, 32)); px(15, i, rgb(92, 60, 32));
    }
    for (let g = 5; g <= 10; g += 5) for (let i = 1; i < 15; i++) { px(i, g, rgb(76, 48, 24)); px(g, i, rgb(76, 48, 24)); }
  });
  makeTile('craft_side', ({ fill }) => {
    fill(0, 0, 16, 16, rgb(166, 128, 76));
    fill(0, 0, 16, 3, rgb(118, 80, 44));
    fill(3, 5, 3, 7, '#9ca3af'); fill(3, 4, 4, 2, '#6b3f1d');
    fill(10, 5, 2, 7, '#6b3f1d'); fill(9, 4, 4, 2, '#4b5563');
  });
  makeTile('furnace_top', ({ px, fill }) => {
    fill(0, 0, 16, 16, rgb(124, 124, 124));
    for (let i = 1; i < 15; i++) {
      px(i, 1, rgb(152, 152, 152)); px(1, i, rgb(152, 152, 152));
      px(i, 14, rgb(86, 86, 86)); px(14, i, rgb(86, 86, 86));
    }
  });
  makeTile('furnace_front', ({ fill }) => {
    fill(0, 0, 16, 16, rgb(122, 122, 122));
    fill(0, 0, 16, 2, rgb(92, 92, 92));
    fill(3, 3, 10, 5, rgb(28, 28, 28));
    fill(4, 10, 8, 4, rgb(34, 34, 34));
    fill(5, 11, 6, 2, rgb(76, 48, 36));
  });
  makeTile('chest_top', ({ fill }) => {
    fill(0, 0, 16, 16, rgb(164, 116, 52));
    fill(0, 0, 16, 2, rgb(92, 62, 24)); fill(0, 14, 16, 2, rgb(92, 62, 24));
    fill(0, 0, 2, 16, rgb(92, 62, 24)); fill(14, 0, 2, 16, rgb(92, 62, 24));
  });
  makeTile('chest_front', ({ fill }) => {
    fill(0, 0, 16, 16, rgb(164, 116, 52));
    fill(0, 0, 16, 2, rgb(82, 54, 20)); fill(0, 14, 16, 2, rgb(82, 54, 20));
    fill(0, 0, 2, 16, rgb(82, 54, 20)); fill(14, 0, 2, 16, rgb(82, 54, 20));
    fill(0, 6, 16, 2, rgb(42, 42, 42)); fill(6, 5, 4, 4, rgb(224, 198, 72));
  });
  makeTile('tnt_top', ({ fill, px }) => {
    fill(0, 0, 16, 16, rgb(186, 52, 42)); fill(3, 3, 10, 10, rgb(146, 38, 32));
    for (let y = 4; y < 12; y += 3) for (let x = 4; x < 12; x += 3) px(x, y, '#262626');
    fill(7, 7, 2, 2, '#f5e6c8');
  });
  makeTile('tnt_side', ({ fill, px }) => {
    for (let x = 0; x < 16; x++) fill(x, 0, 1, 16, (x % 2 === 0) ? rgb(198, 52, 42) : rgb(172, 42, 34));
    fill(0, 5, 16, 6, '#efefef');
    const drawT = (sx) => { fill(sx, 6, 3, 1, '#181818'); fill(sx + 1, 7, 1, 3, '#181818'); };
    drawT(2);
    fill(6, 6, 1, 4, '#181818'); px(7, 7, '#181818'); px(8, 8, '#181818'); fill(9, 6, 1, 4, '#181818');
    drawT(11);
  });
  makeTile('glowstone', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 26);
      px(x, y, h < 0.25 ? rgb(146, 104, 44) : h < 0.72 ? rgb(232, 188, 92) : rgb(255, 242, 168));
    }
  });
  makeTile('nether_reactor', ({ fill, px }) => {
    fill(0, 0, 16, 16, rgb(42, 68, 118));
    fill(0, 0, 16, 2, '#9ca3af'); fill(0, 14, 16, 2, '#6b7280');
    fill(0, 0, 2, 16, '#9ca3af'); fill(14, 0, 2, 16, '#6b7280');
    for (let i = 2; i < 14; i++) { px(i, i, '#d1d5db'); px(15 - i, i, '#d1d5db'); }
    fill(5, 5, 6, 6, '#38bdf8'); fill(6, 6, 4, 4, '#a5f3fc'); px(7, 7, '#ffffff'); px(8, 8, '#ffffff');
  });
  makeTile('slab_top', ({ px, fill }) => {
    fill(0, 0, 16, 16, rgb(164, 164, 164));
    for (let i = 0; i < 16; i++) {
      px(i, 0, rgb(196, 196, 196)); px(0, i, rgb(196, 196, 196));
      px(i, 15, rgb(118, 118, 118)); px(15, i, rgb(118, 118, 118));
    }
  });
  makeTile('slab_side', ({ fill }) => {
    fill(0, 0, 16, 16, rgb(156, 156, 156));
    fill(0, 0, 16, 2, rgb(192, 192, 192)); fill(0, 7, 16, 2, rgb(104, 104, 104)); fill(0, 14, 16, 2, rgb(104, 104, 104));
  });
  makeTile('pumpkin_top', ({ fill }) => { fill(0, 0, 16, 16, rgb(212, 122, 24)); fill(6, 6, 4, 4, rgb(112, 92, 42)); });
  makeTile('pumpkin_side', ({ fill }) => {
    for (let x = 0; x < 16; x++) {
      const s = (x % 4 === 0) ? -22 : (x % 4 === 2 ? 12 : 0);
      fill(x, 0, 1, 16, rgb(216 + s, 124 + s, 26 + s));
    }
  });
  makeTile('pumpkin_front', ({ fill }) => {
    for (let x = 0; x < 16; x++) {
      const s = (x % 4 === 0) ? -20 : 8;
      fill(x, 0, 1, 16, rgb(216 + s, 124 + s, 26 + s));
    }
    fill(3, 5, 3, 3, '#221406'); fill(10, 5, 3, 3, '#221406');
    fill(7, 8, 2, 2, '#221406'); fill(3, 11, 10, 2, '#221406');
  });
  makeTile('jack_front', ({ fill }) => {
    for (let x = 0; x < 16; x++) {
      const s = (x % 4 === 0) ? -20 : 8;
      fill(x, 0, 1, 16, rgb(216 + s, 124 + s, 26 + s));
    }
    fill(3, 5, 3, 3, '#fff066'); fill(10, 5, 3, 3, '#fff066');
    fill(7, 8, 2, 2, '#ffe033'); fill(3, 11, 10, 2, '#fff066');
  });
  makeTile('melon_top', ({ fill }) => { fill(0, 0, 16, 16, rgb(146, 178, 42)); fill(6, 6, 4, 4, rgb(92, 120, 28)); });
  makeTile('melon_side', ({ fill }) => {
    for (let x = 0; x < 16; x++) fill(x, 0, 1, 16, (x % 4 === 0) ? rgb(82, 118, 32) : rgb(156, 186, 46));
  });
  makeTile('hay_side', ({ fill, px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = (pxHash(x, y, 130) - 0.5) * 28;
      px(x, y, rgb(206 + h, 172 + h, 52 + h * 0.5));
    }
    fill(0, 4, 16, 2, '#b91c1c'); fill(0, 11, 16, 2, '#b91c1c');
  });
  makeTile('hay_top', ({ noiseFill }) => noiseFill(204, 168, 52, 18, 131));

  // Ores & Mineral Blocks
  const makeOre = (name, c1, c2, seed) => makeTile(name, ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = 128 + (pxHash(x, y, seed) - 0.5) * 22;
      px(x, y, rgb(v, v, v));
    }
    [[3,3],[4,3],[3,4],[10,4],[11,4],[11,5],[6,8],[7,8],[6,9],[12,11],[13,11],[4,12],[5,12],[5,13]]
      .forEach(([sx, sy], i) => px(sx, sy, i % 3 === 0 ? c2 : c1));
  });
  makeOre('coal_ore', '#262626', '#404040', 31);
  makeOre('iron_ore', '#d8af93', '#a67b5b', 32);
  makeOre('gold_ore', '#facc15', '#ca8a04', 33);
  makeOre('diamond_ore', '#38e8ff', '#0891b2', 34);
  makeOre('lapis_ore', '#1d4ed8', '#3b82f6', 35);
  makeOre('redstone_ore', '#ef4444', '#991b1b', 135);
  makeOre('emerald_ore', '#22c55e', '#15803d', 136);

  const makeMetal = (name, r, g, b) => makeTile(name, ({ px, fill }) => {
    fill(0, 0, 16, 16, rgb(r, g, b));
    for (let i = 0; i < 16; i++) {
      px(i, 0, rgb(r + 45, g + 45, b + 45)); px(0, i, rgb(r + 45, g + 45, b + 45));
      px(i, 15, rgb(r - 45, g - 45, b - 45)); px(15, i, rgb(r - 45, g - 45, b - 45));
    }
    for (let i = 2; i < 14; i++) { px(i, 2, rgb(r + 24, g + 24, b + 24)); px(2, i, rgb(r + 24, g + 24, b + 24)); }
  });
  makeMetal('iron_block', 216, 216, 216);
  makeMetal('gold_block', 246, 210, 48);
  makeMetal('diamond_block', 92, 226, 230);
  makeMetal('emerald_block', 62, 206, 98);
  makeTile('lapis_block', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 36);
      px(x, y, rgb(28 + h * 34, 66 + h * 46, 168 + h * 54));
    }
  });

  // 16 Classic Wool Colors
  [
    ['wool_white','#e8e8e8'],['wool_lgray','#a8a8a8'],['wool_dgray','#4c4c4c'],['wool_black','#202024'],
    ['wool_red','#b8322c'],['wool_orange','#df7828'],['wool_yellow','#e6cb34'],['wool_lime','#58c234'],
    ['wool_green','#366e28'],['wool_cyan','#2b8696'],['wool_lblue','#689ee0'],['wool_blue','#2c42a8'],
    ['wool_purple','#7d38b5'],['wool_magenta','#bd4cb8'],['wool_pink','#e588a8'],['wool_brown','#664428']
  ].forEach(([wname, whex], idx) => {
    const [wr, wg, wb] = hexToRgb(whex);
    makeTile(wname, ({ px }) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const w = ((x + y) % 2 === 0) ? 8 : -8;
        const h = (pxHash(x, y, 40 + idx) - 0.5) * 18;
        px(x, y, rgb(wr + w + h, wg + w + h, wb + w + h));
      }
    });
  });

  // Plants, Crops, Torch, Ladder, Fire
  makeTile('torch', ({ fill, px }) => {
    fill(7, 5, 2, 11, '#8c6239'); fill(7, 5, 1, 11, '#a87846');
    fill(6, 2, 4, 4, '#ff9900'); fill(7, 2, 2, 3, '#ffee55'); px(7, 1, '#fff8b0');
  });
  makeTile('ladder', ({ fill }) => {
    fill(2, 0, 2, 16, '#8c6239'); fill(12, 0, 2, 16, '#8c6239');
    fill(2, 2, 12, 2, '#a87846'); fill(2, 6, 12, 2, '#a87846');
    fill(2, 10, 12, 2, '#a87846'); fill(2, 14, 12, 2, '#a87846');
  });
  makeTile('flower_yellow', ({ fill, px }) => {
    fill(7, 9, 2, 7, '#3c8c2c'); px(6, 12, '#4ea638'); px(9, 11, '#4ea638');
    fill(6, 5, 4, 4, '#ffe629'); px(5, 6, '#facc15'); px(10, 6, '#facc15'); px(7, 4, '#fef08a'); px(7, 7, '#d97706');
  });
  makeTile('flower_cyan', ({ fill, px }) => {
    fill(7, 8, 2, 8, '#2f8226'); px(5, 12, '#3ea332'); px(9, 11, '#3ea332');
    fill(5, 4, 6, 4, '#22d3ee'); fill(6, 3, 4, 5, '#67e8f9'); px(7, 5, '#cffafe');
  });
  makeTile('flower_red', ({ fill, px }) => {
    fill(7, 8, 2, 8, '#2f8226'); px(5, 11, '#3ea332'); px(9, 12, '#3ea332');
    fill(6, 4, 4, 4, '#dc2626'); fill(5, 5, 6, 2, '#ef4444'); px(7, 4, '#fca5a5');
  });
  makeTile('tall_grass', ({ fill }) => {
    fill(3, 8, 2, 8, '#4ba832'); fill(6, 5, 2, 11, '#5cc23e'); fill(9, 7, 2, 9, '#3e9128'); fill(12, 9, 2, 7, '#4ba832');
  });
  makeTile('dead_bush', ({ fill, px }) => {
    fill(7, 8, 2, 8, '#7c5329'); fill(4, 5, 3, 2, '#7c5329'); fill(9, 6, 3, 2, '#7c5329');
    px(3, 4, '#9a6b39'); px(12, 5, '#9a6b39'); px(6, 4, '#7c5329');
  });
  makeTile('sapling', ({ fill }) => {
    fill(7, 9, 2, 7, '#7c5329'); fill(4, 3, 8, 6, '#3e9c2c'); fill(5, 2, 6, 4, '#56bf3e'); fill(3, 5, 10, 3, '#338524');
  });
  makeTile('mushroom_brown', ({ fill }) => {
    fill(7, 11, 2, 5, '#e5d4b7'); fill(4, 8, 8, 3, '#8c6239'); fill(5, 7, 6, 2, '#a67749');
  });
  makeTile('mushroom_red', ({ fill, px }) => {
    fill(7, 11, 2, 5, '#ede4d3'); fill(4, 8, 8, 3, '#cc2b2b'); fill(5, 7, 6, 2, '#e03a3a');
    px(6, 8, '#fff'); px(9, 9, '#fff'); px(8, 7, '#fff');
  });
  makeTile('sugar_cane', ({ fill }) => {
    for (const sx of [2, 6, 10, 13]) { fill(sx, 0, 2, 16, '#84cc44'); fill(sx, 4, 2, 1, '#589428'); fill(sx, 10, 2, 1, '#589428'); }
  });
  makeTile('wheat', ({ fill }) => {
    for (const sx of [2, 5, 8, 11, 13]) { fill(sx, 5, 2, 11, '#ca8a04'); fill(sx, 3, 2, 4, '#facc15'); }
  });
  makeTile('fire', ({ fill }) => {
    fill(2, 6, 12, 10, '#ea580c'); fill(4, 4, 8, 12, '#f97316'); fill(5, 7, 6, 9, '#fde047'); fill(7, 10, 2, 6, '#fef9c3');
  });

  // --- Tools, Weapons, Armor, Food & Resources (16x16 Pixel Art) ---
  const drawStick = (px) => { for (let i = 2; i <= 11; i++) { px(i, 15 - i, '#7c5329'); if (i < 11) px(i + 1, 15 - i, '#5e3d1d'); } };
  const makePick = (name, c1, c2) => makeTile(name, ({ px }) => {
    drawStick(px);
    [[5,2],[6,2],[7,2],[8,2],[9,2],[10,2],[11,3],[12,4],[12,5],[12,6],[12,7],[12,8],[10,3],[11,4]]
      .forEach(([x, y], i) => px(x, y, i % 2 === 0 ? c1 : c2));
  });
  const makeAxe = (name, c1, c2) => makeTile(name, ({ px, fill }) => {
    drawStick(px); fill(8, 2, 5, 3, c1); fill(10, 5, 4, 3, c2); px(13, 3, '#fff');
  });
  const makeShovel = (name, c1, c2) => makeTile(name, ({ px, fill }) => {
    drawStick(px); fill(10, 2, 4, 4, c1); px(13, 2, '#fff'); px(10, 5, c2);
  });
  const makeSword = (name, c1, c2) => makeTile(name, ({ px }) => {
    px(2, 13, '#7c5329'); px(3, 12, '#7c5329'); px(4, 11, '#5e3d1d');
    px(3, 9, '#92400e'); px(4, 10, '#d97706'); px(5, 11, '#d97706'); px(6, 12, '#92400e');
    for (let i = 5; i <= 13; i++) { px(i, 15 - i, c1); px(i - 1, 15 - i, c2); }
    px(13, 2, '#ffffff');
  });

  makePick('wood_pick', '#b6894b', '#876233');
  makePick('stone_pick', '#9ca3af', '#6b7280');
  makePick('iron_pick', '#e5e7eb', '#9ca3af');
  makePick('diamond_pick', '#5eead4', '#06b6d4');
  makeAxe('wood_axe', '#b6894b', '#876233');
  makeAxe('stone_axe', '#9ca3af', '#6b7280');
  makeAxe('iron_axe', '#e5e7eb', '#9ca3af');
  makeAxe('diamond_axe', '#5eead4', '#06b6d4');
  makeShovel('wood_shovel', '#b6894b', '#876233');
  makeShovel('stone_shovel', '#9ca3af', '#6b7280');
  makeShovel('iron_shovel', '#e5e7eb', '#9ca3af');
  makeShovel('diamond_shovel', '#5eead4', '#06b6d4');
  makeSword('wood_sword', '#b6894b', '#876233');
  makeSword('stone_sword', '#9ca3af', '#6b7280');
  makeSword('iron_sword', '#e5e7eb', '#9ca3af');
  makeSword('diamond_sword', '#5eead4', '#0891b2');

  makeTile('item_stick', ({ px }) => drawStick(px));
  makeTile('item_coal', ({ fill, px }) => { fill(4, 4, 8, 8, '#1f1f1f'); fill(5, 3, 6, 10, '#2e2e2e'); px(6, 5, '#4b5563'); });
  makeTile('item_iron_ingot', ({ fill }) => { fill(3, 6, 10, 5, '#d1d5db'); fill(4, 5, 8, 2, '#f3f4f6'); fill(3, 10, 10, 2, '#9ca3af'); });
  makeTile('item_gold_ingot', ({ fill }) => { fill(3, 6, 10, 5, '#facc15'); fill(4, 5, 8, 2, '#fef08a'); fill(3, 10, 10, 2, '#ca8a04'); });
  makeTile('item_diamond', ({ fill, px }) => { fill(5, 4, 6, 8, '#22d3ee'); fill(4, 6, 8, 4, '#67e8f9'); fill(6, 5, 3, 3, '#cffafe'); px(6, 5, '#fff'); });
  makeTile('item_shears', ({ fill, px }) => {
    fill(3, 9, 4, 4, '#b91c1c'); fill(8, 10, 4, 4, '#b91c1c');
    for (let i = 0; i < 6; i++) { px(6 + i, 8 - i, '#d1d5db'); px(8 + i, 9 - i, '#9ca3af'); }
  });
  makeTile('item_bow', ({ px }) => {
    [[4,2],[5,2],[6,3],[7,4],[8,5],[9,6],[10,7],[10,8],[9,9],[8,10],[7,11],[6,12],[5,13],[4,13]].forEach(([x,y]) => px(x,y,'#8c5828'));
    for (let y = 3; y <= 12; y++) px(4, y, '#e5e7eb');
  });
  makeTile('item_apple', ({ fill, px }) => {
    fill(7, 2, 2, 3, '#7c5329'); fill(9, 2, 2, 2, '#4ade80');
    fill(4, 5, 8, 7, '#dc2626'); fill(5, 4, 6, 9, '#ef4444'); px(6, 6, '#fca5a5');
  });
  makeTile('item_bread', ({ fill }) => {
    fill(2, 7, 12, 5, '#b45309'); fill(3, 6, 10, 4, '#d97706'); fill(5, 7, 2, 2, '#fbbf24'); fill(9, 7, 2, 2, '#fbbf24');
  });
  makeTile('item_porkchop', ({ fill }) => {
    fill(3, 5, 10, 6, '#f472b6'); fill(4, 6, 8, 4, '#fbcfe8'); fill(5, 7, 5, 2, '#ec4899');
  });
  makeTile('item_steak', ({ fill }) => {
    fill(3, 5, 10, 6, '#7c2d12'); fill(4, 6, 8, 4, '#9a3412'); fill(5, 7, 4, 2, '#d97706');
  });
  makeTile('item_rotten', ({ fill }) => { fill(4, 4, 8, 8, '#713f12'); fill(5, 5, 5, 5, '#84cc16'); });
  makeTile('item_bone', ({ fill }) => { fill(4, 4, 3, 3, '#f3f4f6'); fill(9, 9, 3, 3, '#f3f4f6'); fill(6, 6, 4, 4, '#e5e7eb'); });
  makeTile('item_gunpowder', ({ fill, px }) => { fill(4, 6, 8, 6, '#52525b'); fill(5, 5, 6, 5, '#71717a'); px(6, 7, '#a1a1aa'); });
  makeTile('item_compass', ({ fill, px }) => {
    fill(4, 3, 8, 10, '#9ca3af'); fill(3, 4, 10, 8, '#9ca3af');
    fill(5, 4, 6, 8, '#1f2937'); fill(7, 5, 2, 3, '#ef4444'); fill(7, 8, 2, 3, '#e5e7eb'); px(7, 7, '#facc15');
  });
  makeTile('item_clock', ({ fill, px }) => {
    fill(4, 3, 8, 10, '#eab308'); fill(3, 4, 10, 8, '#eab308');
    fill(5, 4, 6, 8, '#38bdf8'); fill(5, 8, 6, 4, '#1e3a8a'); fill(7, 5, 2, 2, '#fef08a'); px(7, 9, '#e5e7eb');
  });
  makeTile('item_bucket', ({ fill }) => {
    fill(4, 5, 8, 8, '#9ca3af'); fill(5, 6, 6, 6, '#d1d5db'); fill(5, 5, 6, 2, '#4b5563');
  });

  // Armor Icons (Iron & Diamond)
  const makeArmorSet = (prefix, c1, c2) => {
    makeTile(`${prefix}_helmet`, ({ fill }) => { fill(3, 4, 10, 7, c1); fill(4, 5, 8, 2, c2); fill(5, 8, 6, 3, 'rgba(0,0,0,0)'); });
    makeTile(`${prefix}_chest`, ({ fill }) => { fill(2, 3, 12, 4, c1); fill(4, 4, 8, 9, c1); fill(5, 5, 6, 2, c2); });
    makeTile(`${prefix}_legs`, ({ fill }) => { fill(4, 3, 8, 4, c1); fill(4, 7, 3, 6, c1); fill(9, 7, 3, 6, c1); fill(5, 4, 6, 2, c2); });
    makeTile(`${prefix}_boots`, ({ fill }) => { fill(3, 7, 4, 6, c1); fill(9, 7, 4, 6, c1); fill(2, 11, 5, 2, c2); fill(9, 11, 5, 2, c2); });
  };
  makeArmorSet('iron', '#d1d5db', '#ffffff');
  makeArmorSet('diamond', '#22d3ee', '#a5f3fc');
  makeArmorSet('leather', '#8c5530', '#b57445');
  makeArmorSet('gold', '#facc15', '#fef08a');
  makeArmorSet('chain', '#71717a', '#d4d4d8');

  // =========================================================================
  // BEDROCK 1.8.0 EXPANSION TILES (Update Aquatic, 6 Woods, Nether, End,
  // Redstone, Functional, Coral, Bamboo, Scaffolding, Trident, Elytra, Potions)
  // =========================================================================
  makeTile('diorite', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 201);
      px(x, y, h > 0.72 ? rgb(140, 140, 145) : rgb(212 + h * 30, 212 + h * 30, 216 + h * 28));
    }
  });
  makeTile('andesite', ({ noiseFill }) => noiseFill(134, 136, 138, 18, 202));
  makeTile('coarse_dirt', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 203);
      px(x, y, h > 0.8 ? rgb(110, 110, 108) : rgb(118 + h * 28, 84 + h * 22, 58 + h * 18));
    }
  });
  makeTile('podzol_top', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 204);
      px(x, y, h > 0.65 ? rgb(138, 84, 38) : rgb(98 + h * 28, 66 + h * 20, 34));
    }
  });
  makeTile('podzol_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 205);
      px(x, y, y < 4 ? rgb(124 + h * 24, 74 + h * 18, 34) : rgb(126 + h * 24, 90 + h * 20, 62));
    }
  });
  makeTile('mycelium_top', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 206);
      px(x, y, rgb(116 + h * 28, 100 + h * 24, 114 + h * 28));
    }
  });
  makeTile('mycelium_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 207);
      px(x, y, y < 4 ? rgb(122 + h * 20, 104 + h * 20, 118 + h * 20) : rgb(130 + h * 22, 92 + h * 18, 64));
    }
  });
  makeTile('red_sand', ({ noiseFill }) => noiseFill(192, 104, 52, 14, 208));
  makeTile('red_sandstone_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let d = (pxHash(x, y, 209) - 0.5) * 16;
      if (y === 4 || y === 10) d -= 20;
      px(x, y, rgb(184 + d, 96 + d * 0.7, 44 + d * 0.5));
    }
  });
  makeTile('packed_ice', ({ noiseFill }) => noiseFill(142, 184, 238, 14, 210));
  makeTile('blue_ice', ({ noiseFill }) => noiseFill(116, 168, 250, 14, 211));
  makeTile('soul_sand', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 212);
      const eye = ((x === 4 || x === 10) && y === 5) || (x === 7 && y === 11);
      px(x, y, eye ? rgb(42, 30, 24) : rgb(84 + h * 22, 64 + h * 18, 52 + h * 16));
    }
  });
  makeTile('end_stone', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 213);
      px(x, y, h > 0.78 ? rgb(194, 198, 142) : rgb(224 + (h - 0.5) * 26, 226 + (h - 0.5) * 26, 168 + (h - 0.5) * 22));
    }
  });
  makeTile('end_stone_bricks', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const m = y === 0 || y === 8 || (y < 8 ? x === 0 : x === 8);
      const h = (pxHash(x, y, 214) - 0.5) * 16;
      px(x, y, m ? rgb(172, 174, 128) : rgb(222 + h, 224 + h, 166 + h));
    }
  });
  makeTile('magma', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 215);
      if (h > 0.68) px(x, y, rgb(255, 168 + h * 60, 28));
      else if (h > 0.50) px(x, y, rgb(210, 68, 18));
      else px(x, y, rgb(56 + h * 24, 24, 22));
    }
  });
  makeTile('nether_quartz_ore', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 216);
      px(x, y, rgb(118 + (h - 0.5) * 40, 50 + (h - 0.5) * 20, 50 + (h - 0.5) * 20));
    }
    [[3,3],[4,3],[3,4],[11,4],[12,4],[6,8],[7,8],[8,9],[11,11],[12,12],[4,12]].forEach(([sx, sy]) => px(sx, sy, '#f3efe6'));
  });
  makeTile('quartz_block', ({ noiseFill, px }) => {
    noiseFill(236, 232, 224, 6, 217);
    for (let i = 0; i < 16; i++) { px(i, 15, '#c8c2b6'); px(15, i, '#c8c2b6'); }
  });
  makeTile('coal_block', ({ noiseFill }) => noiseFill(28, 28, 32, 10, 218));
  makeTile('redstone_block', ({ px, fill }) => {
    fill(0, 0, 16, 16, '#b91c1c');
    for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
      const h = pxHash(x, y, 219);
      px(x, y, rgb(186 + h * 58, 22 + h * 24, 22 + h * 20));
    }
  });
  makeTile('slime_block', ({ fill }) => {
    fill(0, 0, 16, 16, 'rgba(116, 208, 86, 0.78)');
    fill(3, 3, 10, 10, 'rgba(92, 184, 64, 0.90)');
    fill(5, 5, 2, 2, '#d9f99d');
  });

  // Extra 3 Wood Families (Jungle, Acacia, Dark Oak) + Stripped Log + Scaffolding + Door + Bed + Farmland
  makeTile('jungle_log_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 220);
      px(x, y, (y % 4 === 1 && h > 0.7) ? rgb(72, 106, 42) : rgb(94 + h * 22, 74 + h * 18, 42));
    }
  });
  makeTile('acacia_log_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const s = (x % 3 === 0) ? -14 : 6;
      px(x, y, rgb(104 + s, 98 + s, 92 + s));
    }
  });
  makeTile('dark_oak_log_side', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const s = (x % 3 === 0) ? -10 : 6;
      px(x, y, rgb(60 + s, 44 + s, 28 + s));
    }
  });
  makePlanks('jungle_planks', 168, 120, 86, 221);
  makePlanks('acacia_planks', 184, 98, 52, 222);
  makePlanks('dark_oak_planks', 74, 48, 28, 223);
  makeTile('jungle_leaves', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 224);
      if (h < 0.18 && (x + y) % 2 === 0) continue;
      px(x, y, rgb(42 + h * 28, 148 + h * 46, 28 + h * 20));
    }
  });
  makeTile('acacia_leaves', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 225);
      if (h < 0.22 && (x + y) % 2 === 0) continue;
      px(x, y, rgb(118 + h * 34, 144 + h * 38, 44 + h * 20));
    }
  });
  makeTile('dark_oak_leaves', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 226);
      if (h < 0.16 && (x + y) % 2 === 0) continue;
      px(x, y, rgb(32 + h * 22, 98 + h * 34, 24 + h * 18));
    }
  });
  makeTile('stripped_oak', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const s = (x % 3 === 0) ? -8 : 6;
      px(x, y, rgb(184 + s, 148 + s, 90 + s));
    }
  });
  makeTile('scaffolding_top', ({ fill }) => {
    fill(0, 0, 16, 16, '#c8a656');
    fill(2, 2, 12, 12, '#8a6830');
    for (let i = 3; i < 13; i += 3) { fill(i, 2, 1, 12, '#d8b86a'); fill(2, i, 12, 1, '#d8b86a'); }
  });
  makeTile('scaffolding_side', ({ fill }) => {
    fill(0, 0, 16, 3, '#c8a656');
    fill(0, 0, 2, 16, '#a6823c'); fill(14, 0, 2, 16, '#a6823c');
    fill(2, 7, 12, 2, '#b89448');
  });
  makeTile('oak_door', ({ fill }) => {
    fill(0, 0, 16, 16, '#9c7342');
    fill(2, 2, 5, 5, 'rgba(0,0,0,0)'); fill(9, 2, 5, 5, 'rgba(0,0,0,0)');
    fill(2, 9, 12, 5, '#7c582e'); fill(12, 8, 2, 2, '#2b2b2b');
  });
  makeTile('bed_top', ({ fill }) => {
    fill(0, 0, 16, 5, '#f3f4f6'); fill(0, 5, 16, 11, '#dc2626');
    fill(0, 5, 16, 2, '#fca5a5');
  });
  makeTile('farmland', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const furrow = (y % 4 === 1) ? -22 : 0;
      px(x, y, rgb(86 + furrow, 54 + furrow * 0.7, 32 + furrow * 0.5));
    }
  });

  // Update Aquatic Ocean Blocks (Prismarine, Sea Lantern, Conduit, Kelp, Coral, Sponge, Sea Pickle!)
  makeTile('prismarine', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 230);
      px(x, y, rgb(76 + h * 36, 148 + h * 44, 138 + h * 38));
    }
  });
  makeTile('prismarine_bricks', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const m = y % 4 === 0 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 0;
      const h = (pxHash(x, y, 231) - 0.5) * 16;
      px(x, y, m ? rgb(52, 108, 102) : rgb(86 + h, 168 + h, 154 + h));
    }
  });
  makeTile('dark_prismarine', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const m = (x % 4 === 0 || y % 4 === 0);
      px(x, y, m ? rgb(34, 68, 62) : rgb(52, 98, 88));
    }
  });
  makeTile('sea_lantern', ({ fill, px }) => {
    fill(0, 0, 16, 16, '#84b8b2');
    fill(2, 2, 12, 12, '#c8f5f0');
    fill(4, 4, 8, 8, '#ecfffe');
    px(7, 7, '#ffffff'); px(8, 8, '#ffffff');
  });
  makeTile('conduit', ({ fill }) => {
    fill(0, 0, 16, 16, '#a68262');
    fill(2, 2, 12, 12, '#e2c4a8');
    fill(5, 5, 6, 6, '#0891b2');
    fill(6, 6, 4, 4, '#67e8f9');
  });
  makeTile('dried_kelp_block', ({ fill, px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 232);
      px(x, y, rgb(34 + h * 24, 52 + h * 28, 28 + h * 18));
    }
    fill(0, 6, 16, 2, '#9c7844');
  });
  makeTile('kelp', ({ fill }) => {
    fill(5, 0, 3, 16, '#2d7a32'); fill(8, 2, 3, 14, '#3d9c40'); fill(6, 4, 4, 3, '#4cb84e');
  });
  makeTile('seagrass', ({ fill }) => {
    fill(3, 6, 2, 10, '#2e8a4c'); fill(7, 4, 2, 12, '#3ea85c'); fill(11, 7, 2, 9, '#2b7a44');
  });
  makeTile('sea_pickle', ({ fill }) => {
    fill(6, 7, 4, 9, '#4e7a34'); fill(7, 5, 2, 2, '#fef08a'); fill(6, 6, 4, 1, '#a3e635');
  });
  const makeCoral = (name, c1, c2, seed) => makeTile(name, ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, seed);
      px(x, y, h > 0.5 ? c1 : c2);
    }
  });
  makeCoral('coral_tube', '#2563eb', '#60a5fa', 235);
  makeCoral('coral_brain', '#db2777', '#f472b6', 236);
  makeCoral('coral_bubble', '#9333ea', '#c084fc', 237);
  makeCoral('coral_fire', '#dc2626', '#f87171', 238);
  makeCoral('coral_horn', '#ca8a04', '#facc15', 239);
  makeTile('sponge', ({ px, fill }) => {
    fill(0, 0, 16, 16, '#d9c644');
    [[3,3],[10,4],[6,8],[12,11],[4,12],[9,13]].forEach(([sx, sy]) => fill(sx, sy, 2, 2, '#9c8c26'));
  });
  makeTile('bamboo', ({ fill }) => {
    fill(6, 0, 4, 16, '#65a30d'); fill(6, 5, 4, 1, '#3f6212'); fill(6, 11, 4, 1, '#3f6212');
    fill(10, 3, 4, 2, '#4d7c0f'); fill(2, 9, 4, 2, '#4d7c0f');
  });
  makeTile('lily_pad', ({ fill }) => {
    fill(2, 2, 12, 12, '#2d7a32'); fill(4, 1, 8, 14, '#388e3c'); fill(8, 8, 6, 3, 'rgba(0,0,0,0)');
  });
  makeTile('chorus_plant', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 240);
      px(x, y, h > 0.6 ? rgb(104, 62, 118) : rgb(68, 38, 82));
    }
  });
  makeTile('chorus_flower', ({ fill }) => {
    fill(0, 0, 16, 16, '#7e4a8c'); fill(3, 3, 10, 10, '#d8b4fe'); fill(6, 6, 4, 4, '#ffffff');
  });
  makeTile('nether_wart_block', ({ fill }) => {
    fill(3, 8, 3, 8, '#991b1b'); fill(7, 6, 3, 10, '#b91c1c'); fill(11, 9, 3, 7, '#7f1d1d');
  });

  // Functional, Redstone & Portal Blocks
  makeTile('enchant_top', ({ fill }) => {
    fill(0, 0, 16, 16, '#261838'); fill(2, 2, 12, 12, '#b91c1c'); fill(5, 5, 6, 6, '#facc15');
  });
  makeTile('enchant_side', ({ fill }) => {
    fill(0, 0, 16, 16, '#1f142e'); fill(0, 0, 16, 4, '#b91c1c'); fill(2, 1, 3, 2, '#38bdf8'); fill(11, 1, 3, 2, '#38bdf8');
  });
  makeTile('brewing_stand', ({ fill }) => {
    fill(2, 13, 12, 3, '#52525b'); fill(7, 2, 2, 11, '#eab308');
    fill(3, 5, 4, 2, '#eab308'); fill(9, 5, 4, 2, '#eab308');
    fill(3, 8, 3, 4, '#93c5fd'); fill(10, 8, 3, 4, '#f472b6');
  });
  makeTile('anvil', ({ fill }) => {
    fill(2, 2, 12, 5, '#3f3f46'); fill(5, 7, 6, 5, '#27272a'); fill(2, 12, 12, 4, '#52525b');
  });
  makeTile('beacon', ({ fill }) => {
    fill(0, 0, 16, 16, 'rgba(186, 238, 252, 0.85)');
    fill(3, 3, 10, 10, '#67e8f9'); fill(5, 5, 6, 6, '#ffffff');
    fill(2, 12, 12, 3, '#1e1b2e');
  });
  makeTile('ender_chest', ({ fill }) => {
    fill(0, 0, 16, 16, '#133030'); fill(0, 0, 16, 2, '#0a1c1c'); fill(0, 14, 16, 2, '#0a1c1c');
    fill(6, 5, 4, 4, '#2dd4bf');
  });
  makeTile('jukebox_top', ({ fill }) => {
    fill(0, 0, 16, 16, '#6b3e26'); fill(4, 7, 8, 2, '#181818');
  });
  makeTile('redstone_dust', ({ fill }) => {
    fill(0, 7, 16, 2, '#dc2626'); fill(7, 0, 2, 16, '#dc2626'); fill(6, 6, 4, 4, '#ef4444');
  });
  makeTile('redstone_torch', ({ fill }) => {
    fill(7, 5, 2, 11, '#7c5329'); fill(6, 2, 4, 4, '#ef4444'); fill(7, 3, 2, 2, '#fca5a5');
  });
  makeTile('redstone_lamp_off', ({ fill }) => {
    fill(0, 0, 16, 16, '#5c3a21'); fill(2, 2, 12, 12, '#784e2d'); fill(5, 5, 6, 6, '#96653c');
  });
  makeTile('redstone_lamp_on', ({ fill }) => {
    fill(0, 0, 16, 16, '#b47832'); fill(2, 2, 12, 12, '#fcd34d'); fill(4, 4, 8, 8, '#fef9c3');
  });
  makeTile('lever', ({ fill }) => {
    fill(5, 11, 6, 5, '#6b7280'); fill(7, 3, 2, 9, '#8c6239'); fill(6, 2, 4, 2, '#ef4444');
  });
  makeTile('piston_top', ({ fill }) => {
    fill(0, 0, 16, 16, '#a6824c'); fill(0, 0, 16, 2, '#7c5d32'); fill(0, 14, 16, 2, '#7c5d32');
  });
  makeTile('piston_side', ({ fill }) => {
    fill(0, 0, 16, 4, '#a6824c'); fill(0, 4, 16, 2, '#3f3f46'); fill(0, 6, 16, 10, '#787878');
  });
  makeTile('nether_portal', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const sw = Math.sin((x - 8) * 0.6 + (y - 8) * 0.6);
      px(x, y, rgb(148 + sw * 55, 32 + sw * 20, 232 + sw * 20, 0.84));
    }
  });
  makeTile('end_portal_frame', ({ fill }) => {
    fill(0, 0, 16, 16, '#36685c'); fill(3, 3, 10, 10, '#dcdca2'); fill(5, 5, 6, 6, '#14b8a6');
  });
  makeTile('end_portal', ({ px }) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = pxHash(x, y, 244);
      px(x, y, h > 0.90 ? '#5eead4' : h > 0.84 ? '#c084fc' : '#05070e');
    }
  });
  makeTile('dragon_egg', ({ fill }) => {
    fill(4, 2, 8, 13, '#181020'); fill(3, 5, 10, 8, '#1e1428'); fill(5, 5, 2, 2, '#a855f7'); fill(9, 9, 2, 2, '#a855f7');
  });
  makeTile('command_block', ({ fill }) => {
    fill(0, 0, 16, 16, '#c28558'); fill(2, 2, 12, 12, '#8c5a36'); fill(5, 5, 6, 6, '#4ade80');
  });
  // Concrete & Stained Glass Highlights
  [['concrete_white','#e5e7eb'],['concrete_red','#b91c1c'],['concrete_blue','#1d4ed8'],['concrete_yellow','#eab308'],['concrete_lime','#65a30d'],['concrete_cyan','#0891b2'],['concrete_black','#18181b'],['terracotta','#9a5b42']]
    .forEach(([n, hex]) => makeTile(n, ({ fill }) => fill(0, 0, 16, 16, hex)));
  [['glass_red','rgba(220,38,38,0.55)'],['glass_blue','rgba(37,99,235,0.55)'],['glass_lime','rgba(101,163,13,0.55)'],['glass_cyan','rgba(6,182,212,0.55)'],['glass_purple','rgba(147,51,234,0.55)']]
    .forEach(([n, rgba]) => makeTile(n, ({ fill }) => { fill(0, 0, 16, 16, rgba); fill(0, 0, 16, 1, 'rgba(255,255,255,0.7)'); fill(0, 0, 1, 16, 'rgba(255,255,255,0.7)'); }));

  // Bedrock 1.8.0 Iconic Items (Trident, Elytra, Shield, Fishing Rod, Flint & Steel, Ender Pearl, Buckets, Potions, Discs!)
  makePick('gold_pick', '#facc15', '#ca8a04');
  makeAxe('gold_axe', '#facc15', '#ca8a04');
  makeShovel('gold_shovel', '#facc15', '#ca8a04');
  makeSword('gold_sword', '#facc15', '#ca8a04');
  const makeHoe = (name, c1) => makeTile(name, ({ px, fill }) => { drawStick(px); fill(7, 2, 6, 2, c1); fill(11, 4, 2, 2, c1); });
  makeHoe('wood_hoe', '#b6894b'); makeHoe('stone_hoe', '#9ca3af'); makeHoe('iron_hoe', '#e5e7eb'); makeHoe('diamond_hoe', '#5eead4');

  makeTile('item_trident', ({ px, fill }) => {
    for (let i = 2; i <= 12; i++) px(i, 15 - i, '#2dd4bf');
    fill(10, 2, 2, 4, '#5eead4'); fill(13, 2, 2, 4, '#5eead4'); fill(12, 1, 2, 4, '#99f6e4');
  });
  makeTile('item_elytra', ({ fill }) => {
    fill(3, 3, 4, 10, '#9ca3af'); fill(9, 3, 4, 10, '#9ca3af'); fill(4, 4, 2, 8, '#cbd5e1'); fill(10, 4, 2, 8, '#cbd5e1');
  });
  makeTile('item_shield', ({ fill }) => {
    fill(4, 2, 8, 12, '#8c6239'); fill(3, 2, 1, 12, '#9ca3af'); fill(12, 2, 1, 12, '#9ca3af'); fill(4, 2, 8, 1, '#9ca3af'); fill(4, 13, 8, 1, '#9ca3af');
  });
  makeTile('item_boat', ({ fill }) => { fill(2, 8, 12, 4, '#8c6239'); fill(4, 7, 8, 2, '#a87846'); });
  makeTile('item_fishing_rod', ({ px }) => {
    for (let i = 2; i <= 11; i++) px(i, 15 - i, '#8c6239');
    for (let y = 5; y <= 13; y++) px(12, y, '#e5e7eb');
    px(12, 13, '#ef4444');
  });
  makeTile('item_flint_steel', ({ fill }) => { fill(3, 4, 5, 7, '#d1d5db'); fill(9, 7, 4, 5, '#3f3f46'); fill(8, 5, 2, 2, '#f97316'); });
  makeTile('item_water_bucket', ({ fill }) => { fill(4, 5, 8, 8, '#9ca3af'); fill(5, 5, 6, 3, '#3b82f6'); });
  makeTile('item_lava_bucket', ({ fill }) => { fill(4, 5, 8, 8, '#9ca3af'); fill(5, 5, 6, 3, '#f97316'); });
  makeTile('item_milk_bucket', ({ fill }) => { fill(4, 5, 8, 8, '#9ca3af'); fill(5, 5, 6, 3, '#ffffff'); });
  makeTile('item_arrow', ({ px }) => { for (let i = 3; i <= 12; i++) px(i, 15 - i, '#8c6239'); px(12, 3, '#e5e7eb'); px(13, 2, '#e5e7eb'); px(3, 12, '#f3f4f6'); });
  makeTile('item_snowball', ({ fill }) => { fill(4, 4, 8, 8, '#f1f5f9'); fill(5, 5, 5, 5, '#ffffff'); });
  makeTile('item_ender_pearl', ({ fill }) => { fill(4, 4, 8, 8, '#0f766e'); fill(5, 5, 6, 6, '#14b8a6'); fill(6, 6, 2, 2, '#99f6e4'); });
  makeTile('item_eye_ender', ({ fill }) => { fill(4, 4, 8, 8, '#15803d'); fill(5, 5, 6, 6, '#4ade80'); fill(7, 5, 2, 6, '#111827'); });
  makeTile('item_firework', ({ fill }) => { fill(6, 3, 4, 10, '#dc2626'); fill(6, 6, 4, 2, '#ffffff'); fill(6, 10, 4, 2, '#ffffff'); });
  makeTile('item_turtle_shell', ({ fill }) => { fill(3, 5, 10, 7, '#15803d'); fill(4, 6, 8, 4, '#22c55e'); });
  makeTile('item_golden_apple', ({ fill }) => { fill(7, 2, 2, 3, '#7c5329'); fill(4, 5, 8, 7, '#eab308'); fill(5, 4, 6, 9, '#facc15'); fill(6, 6, 2, 2, '#fef9c3'); });
  makeTile('item_cod', ({ fill }) => { fill(3, 6, 9, 4, '#a69882'); fill(12, 5, 2, 6, '#8c7e68'); fill(5, 7, 1, 1, '#111'); });
  makeTile('item_carrot', ({ fill }) => { fill(4, 8, 7, 4, '#f97316'); fill(10, 5, 3, 4, '#22c55e'); });
  makeTile('item_emerald', ({ fill }) => { fill(5, 3, 6, 10, '#16a34a'); fill(6, 4, 4, 8, '#4ade80'); fill(6, 5, 2, 2, '#dcfce7'); });
  makeTile('item_redstone', ({ fill }) => { fill(4, 5, 8, 7, '#dc2626'); fill(6, 4, 4, 8, '#ef4444'); });
  makeTile('item_lapis', ({ fill }) => { fill(5, 4, 6, 8, '#1d4ed8'); fill(6, 5, 4, 5, '#60a5fa'); });
  makeTile('item_quartz', ({ fill }) => { fill(5, 4, 6, 8, '#e7e5e4'); fill(6, 5, 4, 5, '#ffffff'); });
  makeTile('item_blaze_rod', ({ px }) => { for (let i = 3; i <= 12; i++) { px(i, 15 - i, '#f59e0b'); px(i + 1, 15 - i, '#fef08a'); } });
  makeTile('item_heart_sea', ({ fill }) => { fill(4, 4, 8, 8, '#0284c7'); fill(5, 5, 6, 6, '#38bdf8'); fill(6, 6, 3, 3, '#e0f2fe'); });
  makeTile('item_nautilus', ({ fill }) => { fill(4, 4, 8, 8, '#e7d5c0'); fill(6, 6, 4, 4, '#a67c52'); });
  makeTile('item_nether_star', ({ fill }) => { fill(7, 2, 2, 12, '#ffffff'); fill(2, 7, 12, 2, '#ffffff'); fill(5, 5, 6, 6, '#fef08a'); });
  makeTile('item_bone_meal', ({ fill }) => { fill(4, 5, 8, 7, '#e5e7eb'); fill(5, 6, 6, 5, '#ffffff'); });
  makeTile('item_slimeball', ({ fill }) => { fill(4, 4, 8, 8, '#4ade80'); fill(5, 5, 4, 4, '#bbf7d0'); });
  makeTile('item_phantom_mem', ({ fill }) => { fill(3, 5, 10, 6, '#cbd5e1'); fill(5, 6, 6, 4, '#f1f5f9'); });
  makeTile('item_scute', ({ fill }) => { fill(4, 5, 8, 6, '#22c55e'); fill(5, 6, 6, 4, '#4ade80'); });
  makeTile('item_prismarine_shard', ({ fill }) => { fill(5, 4, 6, 8, '#2dd4bf'); fill(6, 5, 3, 5, '#99f6e4'); });
  makeTile('item_book', ({ fill }) => { fill(4, 3, 8, 10, '#8c5328'); fill(5, 4, 6, 8, '#fef3c7'); });
  makeTile('item_disc', ({ fill }) => { fill(3, 4, 10, 8, '#18181b'); fill(6, 6, 4, 4, '#4ade80'); });
  const makePotion = (name, col) => makeTile(name, ({ fill }) => {
    fill(6, 2, 4, 3, '#cbd5e1'); fill(4, 5, 8, 9, 'rgba(203,213,225,0.85)'); fill(5, 7, 6, 6, col);
  });
  makePotion('potion_water', '#38bdf8');
  makePotion('potion_speed', '#7dd3fc');
  makePotion('potion_heal', '#ef4444');
  makePotion('potion_strength', '#991b1b');
  makePotion('potion_fire', '#f97316');
  makePotion('potion_water_breath', '#2563eb');
  makePotion('potion_night', '#312e81');
  makePotion('potion_regen', '#ec4899');
  makePotion('potion_slowfall', '#e2e8f0');
}

export function drawAnimatedLiquids(frame) {
  // Animated Water tile (32x32)
  if (T.water !== undefined) {
    const ox = (T.water % ATLAS_COLS) * TILE_PX;
    const oy = Math.floor(T.water / ATLAS_COLS) * TILE_PX;
    actx.clearRect(ox, oy, 32, 32);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const sy = (y + frame) & 15;
        const wave = Math.sin((x * 0.7 + sy * 0.85)) * 16;
        const h = (pxHash(x, sy, 14) - 0.5) * 16;
        actx.fillStyle = rgb(36 + wave * 0.4, 108 + wave + h, 232 + h * 0.5, 0.76);
        actx.fillRect(ox + x * 2, oy + y * 2, 2, 2);
      }
    }
  }
  // Animated Lava tile (32x32)
  if (T.lava !== undefined) {
    const ox = (T.lava % ATLAS_COLS) * TILE_PX;
    const oy = Math.floor(T.lava / ATLAS_COLS) * TILE_PX;
    actx.clearRect(ox, oy, 32, 32);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const sy = (y + Math.floor(frame / 2)) & 15;
        const h = pxHash(x, sy, 99);
        const pulse = Math.sin(x * 0.6 + sy * 0.6 + frame * 0.35);
        if (h > 0.72 || pulse > 0.65) actx.fillStyle = rgb(252, 210 + h * 35, 58);
        else if (h > 0.3) actx.fillStyle = rgb(235, 102 + h * 45, 22);
        else actx.fillStyle = rgb(172, 42, 16);
        actx.fillRect(ox + x * 2, oy + y * 2, 2, 2);
      }
    }
  }
}

buildAtlas();

export const atlasTex = new THREE.CanvasTexture(atlasCanvas);
atlasTex.magFilter = THREE.NearestFilter;
atlasTex.minFilter = THREE.NearestFilter;
atlasTex.generateMipmaps = false;
atlasTex.colorSpace = THREE.SRGBColorSpace;
atlasTex.needsUpdate = true;

// ---------------------------------------------------------------------------
// Procedural Normal Map Atlas (Sobel per 16x16 tile) & Packed PBR Atlas
// PBR RGBA: R = Roughness, G = Metallic, B = Emissive, A = Clearcoat
// ---------------------------------------------------------------------------
const normalCanvas = document.createElement('canvas');
normalCanvas.width = ATLAS_SIZE; normalCanvas.height = ATLAS_SIZE;
const nctx = normalCanvas.getContext('2d');

const pbrCanvas = document.createElement('canvas');
pbrCanvas.width = ATLAS_SIZE; pbrCanvas.height = ATLAS_SIZE;
const pctx = pbrCanvas.getContext('2d');

function buildNormalAndPBRAtlases() {
  const srcImg = actx.getImageData(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const src = srcImg.data;
  const nImg = nctx.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  const nd = nImg.data;
  const pImg = pctx.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  const pd = pImg.data;

  // Material lookup by tile index
  const metalTiles = new Set([T.iron_block, T.gold_block, T.diamond_block, T.emerald_block, T.nether_reactor]);
  const oreTiles = new Set([T.iron_ore, T.gold_ore, T.diamond_ore, T.lapis_ore, T.redstone_ore, T.emerald_ore]);
  const glossyTiles = new Set([T.water, T.ice, T.glass, T.diamond_block, T.gold_block, T.iron_block, T.emerald_block, T.lapis_block, T.obsidian]);
  const emissiveFull = new Set([T.lava, T.glowstone, T.fire, T.sea_lantern, T.beacon, T.redstone_lamp_on, T.nether_portal, T.end_portal]);
  const emissivePartial = new Set([T.torch, T.redstone_torch, T.jack_front, T.nether_reactor, T.glowing_obsidian, T.magma, T.conduit, T.sea_pickle]);
  const smoothTiles = new Set([T.water, T.ice, T.packed_ice, T.blue_ice, T.glass, T.snow, T.clay, T.slime_block]);
  const leafTiles = new Set([T.oak_leaves, T.birch_leaves, T.spruce_leaves, T.jungle_leaves, T.acacia_leaves, T.dark_oak_leaves, T.tall_grass, T.flower_yellow, T.flower_cyan, T.flower_red, T.sapling, T.sugar_cane, T.wheat, T.kelp, T.seagrass, T.bamboo]);

  const lumAt = (ox, oy, x, y) => {
    const wx = ox + ((x + TILE_PX) & (TILE_PX - 1));
    const wy = oy + ((y + TILE_PX) & (TILE_PX - 1));
    const i = (wy * ATLAS_SIZE + wx) * 4;
    return (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
  };

  for (let tileIdx = 0; tileIdx < nextTile; tileIdx++) {
    const ox = (tileIdx % ATLAS_COLS) * TILE_PX;
    const oy = Math.floor(tileIdx / ATLAS_COLS) * TILE_PX;
    const bumpStrength = smoothTiles.has(tileIdx) ? 0.6 : 2.35;

    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const idx = ((oy + y) * ATLAS_SIZE + (ox + x)) * 4;
        const r = src[idx], g = src[idx + 1], b = src[idx + 2], a = src[idx + 3];
        const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;

        // 3x3 Sobel normal inside tile bounds (zero neighbor bleed)
        const tl = lumAt(ox, oy, x - 1, y - 1), t = lumAt(ox, oy, x, y - 1), tr = lumAt(ox, oy, x + 1, y - 1);
        const l  = lumAt(ox, oy, x - 1, y),                                  ri = lumAt(ox, oy, x + 1, y);
        const bl = lumAt(ox, oy, x - 1, y + 1), bo = lumAt(ox, oy, x, y + 1), br = lumAt(ox, oy, x + 1, y + 1);
        const dx = ((tr + 2 * ri + br) - (tl + 2 * l + bl)) * bumpStrength;
        const dy = ((bl + 2 * bo + br) - (tl + 2 * t + tr)) * bumpStrength;
        let nx = -dx, ny = dy, nz = 1.0;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;

        nd[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
        nd[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        nd[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        nd[idx + 3] = 255;

        // PBR Material Packing (R=Roughness, G=Metallic, B=Emissive, A=Clearcoat/SSS)
        let rough = 0.84 - (lum - 0.5) * 0.18;
        let metal = 0.0;
        let emis = 0.0;
        let coat = 0.0;

        if (tileIdx === T.water) { rough = 0.06; coat = 1.0; }
        else if (tileIdx === T.ice || tileIdx === T.glass) { rough = 0.10; coat = 0.95; }
        else if (metalTiles.has(tileIdx)) { rough = 0.22 + (1 - lum) * 0.18; metal = 0.86; coat = 0.72; }
        else if (oreTiles.has(tileIdx)) {
          // Make shiny ore veins metallic & smooth while host stone stays rough!
          const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
          if (sat > 0.16) { rough = 0.22; metal = 0.78; coat = 0.65; }
          else { rough = 0.86; }
        } else if (glossyTiles.has(tileIdx)) { rough = 0.30; coat = 0.65; }
        else if (leafTiles.has(tileIdx)) { rough = 0.72; coat = 0.25; }

        if (emissiveFull.has(tileIdx)) {
          emis = tileIdx === T.lava ? (0.75 + lum * 0.25) : 0.92;
          rough = 0.35;
        } else if (emissivePartial.has(tileIdx)) {
          if (tileIdx === T.torch && y <= 11 && a > 128) emis = 1.0;
          else if (tileIdx === T.jack_front && r > 220 && g > 200) emis = 1.0;
          else if (tileIdx === T.nether_reactor && b > 200 && g > 170) emis = 0.95;
          else if (tileIdx === T.glowing_obsidian && r > 180) emis = 0.95;
        }

        pd[idx]     = Math.max(0, Math.min(255, Math.round(rough * 255)));
        pd[idx + 1] = Math.max(0, Math.min(255, Math.round(metal * 255)));
        pd[idx + 2] = Math.max(0, Math.min(255, Math.round(emis * 255)));
        pd[idx + 3] = Math.max(0, Math.min(255, Math.round(coat * 255)));
      }
    }
  }
  nctx.putImageData(nImg, 0, 0);
  pctx.putImageData(pImg, 0, 0);
}

buildNormalAndPBRAtlases();

export const normalAtlasTex = new THREE.CanvasTexture(normalCanvas);
normalAtlasTex.magFilter = THREE.NearestFilter;
normalAtlasTex.minFilter = THREE.NearestFilter;
normalAtlasTex.generateMipmaps = false;
normalAtlasTex.needsUpdate = true;

export const pbrAtlasTex = new THREE.CanvasTexture(pbrCanvas);
pbrAtlasTex.magFilter = THREE.NearestFilter;
pbrAtlasTex.minFilter = THREE.NearestFilter;
pbrAtlasTex.generateMipmaps = false;
pbrAtlasTex.needsUpdate = true;

// ---------------------------------------------------------------------------
// Load Faithful 32x Bedrock PNGs into Atlas & Regenerate Normal + PBR Maps!
// ---------------------------------------------------------------------------
const FAITHFUL_TILES = [
  'grass_top','grass_side','snow_grass_side','dirt','stone','cobble','mossy_cobble','granite','bedrock',
  'sand','gravel','sandstone_top','sandstone_side','clay','snow','ice','netherrack','obsidian','nether_brick',
  'oak_log_side','oak_log_top','birch_log_side','birch_log_top','spruce_log_side','planks','birch_planks','spruce_planks',
  'oak_leaves','birch_leaves','spruce_leaves','brick','stone_bricks','glass','bookshelf','craft_top','craft_side',
  'furnace_top','furnace_front','tnt_top','tnt_side','glowstone','nether_reactor','slab_top','slab_side',
  'pumpkin_top','pumpkin_side','pumpkin_front','jack_front','melon_top','melon_side','hay_side','hay_top',
  'coal_ore','iron_ore','gold_ore','diamond_ore','lapis_ore','redstone_ore','emerald_ore',
  'iron_block','gold_block','diamond_block','emerald_block','lapis_block',
  'wool_white','wool_lgray','wool_dgray','wool_black','wool_red','wool_orange','wool_yellow','wool_lime',
  'wool_green','wool_cyan','wool_lblue','wool_blue','wool_purple','wool_magenta','wool_pink','wool_brown',
  'torch','ladder','flower_yellow','flower_red','tall_grass','dead_bush','sapling','mushroom_brown','mushroom_red','wheat',
  'wood_pick','stone_pick','iron_pick','diamond_pick','wood_axe','stone_axe','iron_axe','diamond_axe',
  'wood_shovel','stone_shovel','iron_shovel','diamond_shovel','wood_sword','stone_sword','iron_sword','diamond_sword',
  'item_stick','item_coal','item_iron_ingot','item_gold_ingot','item_diamond','item_shears','item_bow',
  'item_apple','item_bread','item_porkchop','item_steak','item_rotten','item_bone','item_gunpowder','item_bucket',
  'iron_helmet','iron_chest','iron_legs','iron_boots','diamond_helmet','diamond_chest','diamond_legs','diamond_boots'
];

const FOLIAGE_TINTS = {
  oak_leaves:    [0.45, 0.84, 0.34],
  birch_leaves:  [0.54, 0.86, 0.42],
  spruce_leaves: [0.34, 0.64, 0.40]
};

export async function loadFaithfulTextures(onReady) {
  const scratch = document.createElement('canvas');
  scratch.width = TILE_PX; scratch.height = TILE_PX;
  const sctx = scratch.getContext('2d', { willReadFrequently: true });
  sctx.imageSmoothingEnabled = false;

  await Promise.all(FAITHFUL_TILES.map((name) => new Promise((resolve) => {
    const tileIdx = T[name];
    if (tileIdx === undefined) { resolve(); return; }
    const img = new Image();
    img.onload = () => {
      const ox = (tileIdx % ATLAS_COLS) * TILE_PX;
      const oy = Math.floor(tileIdx / ATLAS_COLS) * TILE_PX;
      sctx.clearRect(0, 0, TILE_PX, TILE_PX);
      sctx.drawImage(img, 0, 0, TILE_PX, TILE_PX);
      const tint = FOLIAGE_TINTS[name];
      if (tint) {
        const d = sctx.getImageData(0, 0, TILE_PX, TILE_PX);
        for (let i = 0; i < d.data.length; i += 4) {
          d.data[i]     = Math.min(255, Math.round(d.data[i] * tint[0]));
          d.data[i + 1] = Math.min(255, Math.round(d.data[i + 1] * tint[1]));
          d.data[i + 2] = Math.min(255, Math.round(d.data[i + 2] * tint[2]));
        }
        sctx.putImageData(d, 0, 0);
      }
      actx.clearRect(ox, oy, TILE_PX, TILE_PX);
      actx.drawImage(scratch, ox, oy);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = `/textures/faithful/${name}.png`;
  })));

  buildNormalAndPBRAtlases();
  atlasTex.needsUpdate = true;
  normalAtlasTex.needsUpdate = true;
  pbrAtlasTex.needsUpdate = true;
  if (onReady) onReady();
}

// ---------------------------------------------------------------------------
// 10-Stage Progressive Block-Breaking Crack Textures (destroy_stage_0..9)
// ---------------------------------------------------------------------------
export const crackTextures = [];
for (let stage = 0; stage < 10; stage++) {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 16;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 16, 16);
  const branches = 2 + stage * 2;
  ctx.fillStyle = 'rgba(10, 10, 10, 0.72)';
  let cx = 8, cy = 8;
  for (let b = 0; b < branches; b++) {
    let x = cx, y = cy;
    const steps = 2 + Math.floor(stage * 0.9);
    const angle = (b / branches) * Math.PI * 2 + (stage * 0.3);
    for (let s = 0; s < steps; s++) {
      x += Math.cos(angle + (pxHash(b, s, stage) - 0.5) * 1.1);
      y += Math.sin(angle + (pxHash(s, b, stage + 5) - 0.5) * 1.1);
      const ix = Math.max(0, Math.min(15, Math.round(x)));
      const iy = Math.max(0, Math.min(15, Math.round(y)));
      ctx.fillRect(ix, iy, 1, 1);
      if (stage > 6) ctx.fillRect(Math.min(15, ix + 1), iy, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  crackTextures.push(tex);
}

// ---------------------------------------------------------------------------
// Authentic MCPE HUD Pixel Icons (Hearts, Hunger, Armor, Bubbles, Dirt BG)
// ---------------------------------------------------------------------------
function makePixelDataUrl(size, drawFn) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx);
  return c.toDataURL();
}

function drawHeart(ctx, mode) {
  const shape = [
    '..XX.XX..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    'XXXXXXXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '...XXX...',
    '....X....'
  ];
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 9; x++) {
      if (shape[y][x] !== 'X') continue;
      const border = x === 0 || x === 8 || y === 0 || y === 8 ||
        (y > 0 && shape[y - 1][x] !== 'X') || (y < 8 && shape[y + 1][x] !== 'X') ||
        (x > 0 && shape[y][x - 1] !== 'X') || (x < 8 && shape[y][x + 1] !== 'X');
      if (border) ctx.fillStyle = '#181818';
      else if (mode === 'empty' || (mode === 'half' && x > 4)) ctx.fillStyle = '#3a2222';
      else ctx.fillStyle = (x === 2 && y === 2) ? '#ffb3b3' : '#e11d1d';
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawHunger(ctx, mode) {
  const shape = [
    '....XXXX.',
    '...XXXXXX',
    '..XXXXXXX',
    '..XXXXXX.',
    '..XXXXX..',
    '.XXXX....',
    'XXX......',
    'XX.......',
    '.........'
  ];
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    if (shape[y][x] !== 'X') continue;
    const isBone = x <= 2 && y >= 5;
    if (isBone) ctx.fillStyle = mode === 'empty' ? '#4a4a4a' : '#f3e5ab';
    else if (mode === 'empty' || (mode === 'half' && x > 5)) ctx.fillStyle = '#3b2c1d';
    else ctx.fillStyle = (x === 5 && y === 2) ? '#f59e0b' : '#b45309';
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawArmor(ctx, mode) {
  const shape = [
    'XXX...XXX',
    'XXXX.XXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '.XXXXXXX.',
    '.XXXXXXX.',
    '..XXXXX..',
    '...XXX...',
    '.........'
  ];
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    if (shape[y][x] !== 'X') continue;
    if (mode === 'empty' || (mode === 'half' && x > 4)) ctx.fillStyle = '#3f3f46';
    else ctx.fillStyle = (y <= 2) ? '#e5e7eb' : '#9ca3af';
    ctx.fillRect(x, y, 1, 1);
  }
}

export const HUD_ICONS = {
  heartFull:  makePixelDataUrl(9, (ctx) => drawHeart(ctx, 'full')),
  heartHalf:  makePixelDataUrl(9, (ctx) => drawHeart(ctx, 'half')),
  heartEmpty: makePixelDataUrl(9, (ctx) => drawHeart(ctx, 'empty')),
  foodFull:   makePixelDataUrl(9, (ctx) => drawHunger(ctx, 'full')),
  foodHalf:   makePixelDataUrl(9, (ctx) => drawHunger(ctx, 'half')),
  foodEmpty:  makePixelDataUrl(9, (ctx) => drawHunger(ctx, 'empty')),
  armorFull:  makePixelDataUrl(9, (ctx) => drawArmor(ctx, 'full')),
  armorHalf:  makePixelDataUrl(9, (ctx) => drawArmor(ctx, 'half')),
  armorEmpty: makePixelDataUrl(9, (ctx) => drawArmor(ctx, 'empty')),
  bubble: makePixelDataUrl(9, (ctx) => {
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(2, 1, 5, 7); ctx.fillRect(1, 2, 7, 5);
    ctx.fillStyle = '#bae6fd'; ctx.fillRect(2, 2, 2, 2);
  }),
  dirtBg: makePixelDataUrl(16, (ctx) => {
    const ox = (T.dirt % ATLAS_COLS) * TILE_PX;
    const oy = Math.floor(T.dirt / ATLAS_COLS) * TILE_PX;
    ctx.drawImage(atlasCanvas, ox, oy, 16, 16, 0, 0, 16, 16);
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.fillRect(0, 0, 16, 16);
  })
};

export const steveFaceTex = (function makeSteveFaceTex() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 8;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c6906b'; ctx.fillRect(0, 0, 8, 8);
  ctx.fillStyle = '#3b2416'; ctx.fillRect(0, 0, 8, 2);
  ctx.fillRect(0, 2, 1, 1); ctx.fillRect(7, 2, 1, 1);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(1, 4, 2, 1); ctx.fillRect(5, 4, 2, 1);
  ctx.fillStyle = '#312e81'; ctx.fillRect(2, 4, 1, 1); ctx.fillRect(5, 4, 1, 1);
  ctx.fillStyle = '#9c6644'; ctx.fillRect(3, 5, 2, 1);
  ctx.fillStyle = '#6b4228'; ctx.fillRect(2, 6, 4, 1);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

export function drawTileSlice(ctx, tileIdx, dx, dy, dw, dh) {
  const sx = (tileIdx % ATLAS_COLS) * TILE_PX;
  const sy = Math.floor(tileIdx / ATLAS_COLS) * TILE_PX;
  ctx.drawImage(atlasCanvas, sx, sy, TILE_PX, TILE_PX, dx, dy, dw, dh);
}
