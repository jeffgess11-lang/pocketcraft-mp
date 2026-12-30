// Minecraft Bedrock Edition 1.8.0 Gameplay Systems:
// Status Effects, Enchantments, Villager Trading, Redstone & Portal Ignition

export const EFFECT_DEFS = {
  speed:           { label: 'Speed',           color: '#7dd3fc', icon: '⚡' },
  slowness:        { label: 'Slowness',        color: '#94a3b8', icon: '🐢' },
  haste:           { label: 'Haste',           color: '#fde047', icon: '⛏' },
  strength:        { label: 'Strength',        color: '#ef4444', icon: '⚔' },
  jump_boost:      { label: 'Jump Boost',      color: '#4ade80', icon: '⬆' },
  regeneration:    { label: 'Regeneration',    color: '#f472b6', icon: '♥' },
  resistance:      { label: 'Resistance',      color: '#a78bfa', icon: '🛡' },
  fire_resistance: { label: 'Fire Resistance', color: '#fb923c', icon: '🔥' },
  water_breathing: { label: 'Water Breathing', color: '#38bdf8', icon: '🫧' },
  night_vision:    { label: 'Night Vision',    color: '#818cf8', icon: '👁' },
  invisibility:    { label: 'Invisibility',    color: '#e2e8f0', icon: '👻' },
  poison:          { label: 'Poison',          color: '#84cc16', icon: '☠' },
  wither:          { label: 'Wither',          color: '#52525b', icon: '💀' },
  absorption:      { label: 'Absorption',      color: '#facc15', icon: '💛' },
  slow_falling:    { label: 'Slow Falling',    color: '#f1f5f9', icon: '🪶' },
  conduit_power:   { label: 'Conduit Power',   color: '#22d3ee', icon: '🌀' },
  dolphins_grace:  { label: "Dolphin's Grace", color: '#60a5fa', icon: '🐬' }
};

export class StatusEffectManager {
  constructor() {
    this.active = new Map(); // name -> { dur, amp, tickAcc }
  }

  add(name, dur = 30, amp = 1) {
    const key = String(name || '').toLowerCase().replace(/\s+/g, '_');
    if (key === 'healing' || key === 'instant_health') return 'instant_heal';
    if (!EFFECT_DEFS[key]) return null;
    this.active.set(key, { dur: Math.max(1, dur), amp: Math.max(1, Math.min(5, amp)), tickAcc: 0 });
    return key;
  }

  clear() {
    this.active.clear();
  }

  has(name) {
    return this.active.has(name);
  }

  level(name) {
    return this.active.get(name)?.amp || 0;
  }

  update(dt, player, onTickDamage) {
    for (const [k, st] of this.active.entries()) {
      st.dur -= dt;
      if (st.dur <= 0) { this.active.delete(k); continue; }
      st.tickAcc += dt;
      if (k === 'regeneration' && st.tickAcc >= Math.max(0.5, 2.0 / st.amp)) {
        st.tickAcc = 0;
        if (player.health < 20) player.health = Math.min(20, player.health + 1);
      } else if (k === 'poison' && st.tickAcc >= 1.2) {
        st.tickAcc = 0;
        if (player.health > 1 && onTickDamage) onTickDamage(1, 'You were poisoned.');
      } else if (k === 'wither' && st.tickAcc >= 1.5) {
        st.tickAcc = 0;
        if (onTickDamage) onTickDamage(1, 'You withered away.');
      }
    }
  }

  getList() {
    const out = [];
    for (const [k, st] of this.active.entries()) {
      out.push({ id: k, ...EFFECT_DEFS[k], dur: Math.ceil(st.dur), amp: st.amp });
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// Bedrock 1.8.0 Enchantments Catalog
// ---------------------------------------------------------------------------
export const ENCHANTMENTS = [
  { id: 'sharpness',       name: 'Sharpness',       max: 5, types: ['sword', 'axe'], cost: 2 },
  { id: 'smite',           name: 'Smite',           max: 5, types: ['sword', 'axe'], cost: 2 },
  { id: 'knockback',       name: 'Knockback',       max: 2, types: ['sword'], cost: 2 },
  { id: 'fire_aspect',     name: 'Fire Aspect',     max: 2, types: ['sword'], cost: 3 },
  { id: 'efficiency',      name: 'Efficiency',      max: 5, types: ['pickaxe', 'axe', 'shovel'], cost: 2 },
  { id: 'fortune',         name: 'Fortune',         max: 3, types: ['pickaxe'], cost: 3 },
  { id: 'unbreaking',      name: 'Unbreaking',      max: 3, types: ['sword', 'pickaxe', 'axe', 'shovel', 'trident', 'armor'], cost: 1 },
  { id: 'mending',         name: 'Mending',         max: 1, types: ['sword', 'pickaxe', 'axe', 'shovel', 'trident', 'armor'], cost: 4 },
  { id: 'protection',      name: 'Protection',      max: 4, types: ['armor'], cost: 2 },
  { id: 'feather_falling', name: 'Feather Falling', max: 4, types: ['armor'], cost: 2 },
  { id: 'respiration',     name: 'Respiration',     max: 3, types: ['armor'], cost: 2 },
  { id: 'depth_strider',   name: 'Depth Strider',   max: 3, types: ['armor'], cost: 2 },
  { id: 'loyalty',         name: 'Loyalty',         max: 3, types: ['trident'], cost: 3 },
  { id: 'impaling',        name: 'Impaling',        max: 5, types: ['trident'], cost: 2 },
  { id: 'riptide',         name: 'Riptide',         max: 3, types: ['trident'], cost: 3 },
  { id: 'channeling',      name: 'Channeling',      max: 1, types: ['trident'], cost: 4 }
];

export function applyEnchantToSlot(slot, enchId, level = 1) {
  if (!slot) return false;
  if (!slot.enchants) slot.enchants = {};
  const def = ENCHANTMENTS.find((e) => e.id === enchId);
  if (!def) return false;
  slot.enchants[enchId] = Math.max(1, Math.min(def.max, level));
  return true;
}

export function getSlotEnchant(slot, enchId) {
  return (slot && slot.enchants && slot.enchants[enchId]) || 0;
}

// ---------------------------------------------------------------------------
// Bedrock 1.8.0 Villager Trading Table (Emeralds = 295)
// ---------------------------------------------------------------------------
export const VILLAGER_TRADES = [
  { role: 'Farmer',      buy: [122, 12], sell: [295, 1], label: '12 Coal -> 1 Emerald' },
  { role: 'Farmer',      buy: [295, 1],  sell: [132, 6], label: '1 Emerald -> 6 Bread' },
  { role: 'Farmer',      buy: [295, 2],  sell: [291, 1], label: '2 Emeralds -> 1 Golden Apple' },
  { role: 'Librarian',   buy: [295, 4],  sell: [308, 3], label: '4 Emeralds -> 3 Books' },
  { role: 'Librarian',   buy: [295, 3],  sell: [297, 8], label: '3 Emeralds -> 8 Lapis Lazuli' },
  { role: 'Fisherman',   buy: [295, 4],  sell: [301, 2], label: '4 Emeralds -> 2 Nautilus Shells' },
  { role: 'Fisherman',   buy: [295, 8],  sell: [300, 1], label: '8 Emeralds -> 1 Heart of the Sea' },
  { role: 'Weaponsmith', buy: [295, 6],  sell: [115, 1], label: '6 Emeralds -> Iron Sword' },
  { role: 'Weaponsmith', buy: [295, 12], sell: [264, 1], label: '12 Emeralds -> Trident!' },
  { role: 'Armorer',     buy: [295, 9],  sell: [139, 1], label: '9 Emeralds -> Diamond Chestplate' },
  { role: 'Cleric',      buy: [295, 5],  sell: [275, 2], label: '5 Emeralds -> 2 Ender Pearls' },
  { role: 'Cleric',      buy: [295, 4],  sell: [299, 2], label: '4 Emeralds -> 2 Blaze Rods' },
  { role: 'Explorer',    buy: [295, 14], sell: [265, 1], label: '14 Emeralds -> Elytra Wings!' }
];

// ---------------------------------------------------------------------------
// Redstone Signal Propagation & Nether Portal Frame Ignition
// ---------------------------------------------------------------------------
export function pulseRedstoneAround(world, sx, sy, sz, powerOn, setBlockFn, onIgniteTNT) {
  const visited = new Set();
  const queue = [[sx, sy, sz, 10]];
  visited.add(`${sx},${sy},${sz}`);

  while (queue.length > 0) {
    const [x, y, z, rem] = queue.shift();
    if (rem <= 0) continue;
    for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      const k = `${nx},${ny},${nz}`;
      if (visited.has(k)) continue;
      visited.add(k);
      const id = world.getBlock(nx, ny, nz);
      if (id === 195) { // Redstone Dust wire
        queue.push([nx, ny, nz, rem - 1]);
      } else if (id === 197 && powerOn) {
        setBlockFn(nx, ny, nz, 198); // Turn Redstone Lamp ON!
      } else if (id === 198 && !powerOn) {
        setBlockFn(nx, ny, nz, 197); // Turn Redstone Lamp OFF!
      } else if (id === 30 && powerOn && onIgniteTNT) {
        onIgniteTNT(nx, ny, nz);
      } else if (id === 200 && powerOn) {
        // Simple Piston push upward
        const above = world.getBlock(nx, ny + 1, nz);
        if (above !== 0 && above !== 11 && above !== 15 && world.getBlock(nx, ny + 2, nz) === 0) {
          setBlockFn(nx, ny + 2, nz, above);
          setBlockFn(nx, ny + 1, nz, 0);
        }
      }
    }
  }
}

// Detect a valid Obsidian (15) Nether Portal frame and fill interior with Nether Portal (201)!
export function tryIgniteNetherPortal(world, x, y, z, setBlockFn) {
  for (const axis of ['x', 'z']) {
    const dx = axis === 'x' ? 1 : 0;
    const dz = axis === 'z' ? 1 : 0;

    // Scan for bottom obsidian floor right below (x,y,z)
    let by = y;
    while (by > y - 5 && world.getBlock(x, by - 1, z) !== 15) by--;
    if (world.getBlock(x, by - 1, z) !== 15) continue;

    // Find left & right obsidian pillars (width 2..5)
    let minS = 0, maxS = 0;
    while (minS > -5 && world.getBlock(x + (minS - 1) * dx, by, z + (minS - 1) * dz) !== 15) minS--;
    while (maxS < 5 && world.getBlock(x + (maxS + 1) * dx, by, z + (maxS + 1) * dz) !== 15) maxS++;
    const width = maxS - minS + 1;
    if (width < 2 || width > 5) continue;

    // Find top obsidian bar (height 3..6)
    let topY = by;
    while (topY < by + 6 && world.getBlock(x, topY, z) !== 15) topY++;
    const height = topY - by;
    if (height < 3 || height > 6) continue;

    // Verify full obsidian border
    let valid = true;
    for (let s = minS; s <= maxS; s++) {
      if (world.getBlock(x + s * dx, by - 1, z + s * dz) !== 15) valid = false;
      if (world.getBlock(x + s * dx, topY, z + s * dz) !== 15) valid = false;
    }
    for (let py = by; py < topY; py++) {
      if (world.getBlock(x + (minS - 1) * dx, py, z + (minS - 1) * dz) !== 15) valid = false;
      if (world.getBlock(x + (maxS + 1) * dx, py, z + (maxS + 1) * dz) !== 15) valid = false;
    }
    if (!valid) continue;

    // Fill interior with swirling Nether Portal blocks (201)!
    for (let py = by; py < topY; py++) {
      for (let s = minS; s <= maxS; s++) {
        setBlockFn(x + s * dx, py, z + s * dz, 201);
      }
    }
    return true;
  }
  return false;
}
