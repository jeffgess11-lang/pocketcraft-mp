import { ITEMS } from './blocks.js';

// Wildcard ingredient groups so any wood family planks or wool color works!
export const ANY_PLANK = -1;
export const ANY_WOOL = -2;
export const REQ_GROUPS = {
  [ANY_PLANK]: { label: 'Any Planks', ids: [19, 76, 77, 159, 160, 161] },
  [ANY_WOOL]:  { label: 'Any Wool',   ids: [47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62] }
};

export function getIngredientLabel(id) {
  if (REQ_GROUPS[id]) return REQ_GROUPS[id].label;
  return ITEMS[id]?.name || String(id);
}

// Authentic MCPE Crafting & Furnace Recipes
// ingredients: array of [itemId, count], needTable: requires 3x3 Crafting Table, furnace: smelting recipe
export const RECIPES = [
  // Basic 2x2 Survival Recipes (all 6 Bedrock 1.8.0 wood families!)
  { out: 19,  count: 4, req: [[16, 1]], needTable: false }, // Oak Log -> 4 Oak Planks
  { out: 76,  count: 4, req: [[17, 1]], needTable: false }, // Birch Log -> 4 Birch Planks
  { out: 77,  count: 4, req: [[18, 1]], needTable: false }, // Spruce Log -> 4 Spruce Planks
  { out: 159, count: 4, req: [[156, 1]], needTable: false }, // Jungle Log -> 4 Jungle Planks
  { out: 160, count: 4, req: [[157, 1]], needTable: false }, // Acacia Log -> 4 Acacia Planks
  { out: 161, count: 4, req: [[158, 1]], needTable: false }, // Dark Oak Log -> 4 Dark Oak Planks
  { out: 121, count: 4, req: [[ANY_PLANK, 2]], needTable: false }, // 2 Any Planks -> 4 Sticks
  { out: 27,  count: 1, req: [[ANY_PLANK, 4]], needTable: false }, // Crafting Table (any wood!)
  { out: 63,  count: 4, req: [[122, 1], [121, 1]], needTable: false }, // 4 Torches
  { out: 79,  count: 1, req: [[35, 1], [63, 1]], needTable: false },   // Jack o'Lantern
  { out: 7,   count: 1, req: [[5, 4]], needTable: false },   // Sandstone
  { out: 24,  count: 4, req: [[3, 4]], needTable: false },   // Stone Bricks

  // Utility Blocks (3x3 Table)
  { out: 28,  count: 1, req: [[4, 8]], needTable: true },    // Furnace
  { out: 29,  count: 1, req: [[ANY_PLANK, 8]], needTable: true },   // Chest (any wood!)
  { out: 33,  count: 6, req: [[3, 3]], needTable: true },    // Stone Slabs
  { out: 34,  count: 6, req: [[ANY_PLANK, 3]], needTable: true },   // Oak Slabs
  { out: 86,  count: 3, req: [[121, 7]], needTable: true },  // Ladders
  { out: 26,  count: 1, req: [[ANY_PLANK, 6], [71, 3]], needTable: true }, // Bookshelf
  { out: 30,  count: 1, req: [[129, 5], [5, 4]], needTable: true }, // TNT
  { out: 126, count: 1, req: [[123, 3]], needTable: true }, // Bucket
  { out: 117, count: 1, req: [[123, 2]], needTable: false },// Shears
  { out: 32,  count: 1, req: [[123, 6], [125, 3]], needTable: true }, // Nether Reactor Core!

  // Tools & Swords
  { out: 101, count: 1, req: [[ANY_PLANK, 3], [121, 2]], needTable: true }, // Wooden Pickaxe
  { out: 105, count: 1, req: [[ANY_PLANK, 3], [121, 2]], needTable: true }, // Wooden Axe
  { out: 109, count: 1, req: [[ANY_PLANK, 1], [121, 2]], needTable: true }, // Wooden Shovel
  { out: 113, count: 1, req: [[ANY_PLANK, 2], [121, 1]], needTable: true }, // Wooden Sword

  { out: 102, count: 1, req: [[4, 3], [121, 2]], needTable: true },  // Stone Pickaxe
  { out: 106, count: 1, req: [[4, 3], [121, 2]], needTable: true },  // Stone Axe
  { out: 110, count: 1, req: [[4, 1], [121, 2]], needTable: true },  // Stone Shovel
  { out: 114, count: 1, req: [[4, 2], [121, 1]], needTable: true },  // Stone Sword

  { out: 103, count: 1, req: [[123, 3], [121, 2]], needTable: true },// Iron Pickaxe
  { out: 107, count: 1, req: [[123, 3], [121, 2]], needTable: true },// Iron Axe
  { out: 111, count: 1, req: [[123, 1], [121, 2]], needTable: true },// Iron Shovel
  { out: 115, count: 1, req: [[123, 2], [121, 1]], needTable: true },// Iron Sword

  { out: 104, count: 1, req: [[125, 3], [121, 2]], needTable: true },// Diamond Pickaxe
  { out: 108, count: 1, req: [[125, 3], [121, 2]], needTable: true },// Diamond Axe
  { out: 112, count: 1, req: [[125, 1], [121, 2]], needTable: true },// Diamond Shovel
  { out: 116, count: 1, req: [[125, 2], [121, 1]], needTable: true },// Diamond Sword

  // Iron & Diamond Armor
  { out: 134, count: 1, req: [[123, 5]], needTable: true },
  { out: 135, count: 1, req: [[123, 8]], needTable: true },
  { out: 136, count: 1, req: [[123, 7]], needTable: true },
  { out: 137, count: 1, req: [[123, 4]], needTable: true },
  { out: 138, count: 1, req: [[125, 5]], needTable: true },
  { out: 139, count: 1, req: [[125, 8]], needTable: true },
  { out: 140, count: 1, req: [[125, 7]], needTable: true },
  { out: 141, count: 1, req: [[125, 4]], needTable: true },

  // Mineral Blocks & Back
  { out: 43, count: 1, req: [[123, 9]], needTable: true },
  { out: 44, count: 1, req: [[124, 9]], needTable: true },
  { out: 45, count: 1, req: [[125, 9]], needTable: true },
  { out: 123, count: 9, req: [[43, 1]], needTable: false },
  { out: 124, count: 9, req: [[44, 1]], needTable: false },
  { out: 125, count: 9, req: [[45, 1]], needTable: false },

  // Bedrock 1.8.0 Expansion Crafting (Update Aquatic, Redstone, Portals, Gear)
  { out: 166, count: 6, req: [[184, 6]], needTable: true },  // Scaffolding (1.8.0!)
  { out: 167, count: 3, req: [[ANY_PLANK, 6]], needTable: true },   // Oak Door
  { out: 168, count: 1, req: [[ANY_WOOL, 3], [ANY_PLANK, 3]], needTable: true }, // Red Bed (any wool & planks!)
  { out: 173, count: 1, req: [[300, 1], [301, 8]], needTable: true }, // Conduit (Update Aquatic!)
  { out: 172, count: 1, req: [[307, 9]], needTable: true },  // Sea Lantern
  { out: 169, count: 1, req: [[307, 4]], needTable: false }, // Prismarine
  { out: 174, count: 1, req: [[175, 9]], needTable: true },  // Dried Kelp Block
  { out: 278, count: 1, req: [[306, 5]], needTable: true },  // Turtle Shell
  { out: 189, count: 1, req: [[15, 4], [125, 2], [308, 1]], needTable: true }, // Enchanting Table
  { out: 190, count: 1, req: [[4, 3], [299, 1]], needTable: true },  // Brewing Stand
  { out: 191, count: 1, req: [[43, 3], [123, 4]], needTable: true }, // Anvil
  { out: 192, count: 1, req: [[25, 5], [15, 3], [302, 1]], needTable: true }, // Beacon
  { out: 193, count: 1, req: [[15, 8], [276, 1]], needTable: true }, // Ender Chest
  { out: 194, count: 1, req: [[ANY_PLANK, 8], [125, 1]], needTable: true }, // Jukebox
  { out: 196, count: 1, req: [[296, 1], [121, 1]], needTable: false }, // Redstone Torch
  { out: 197, count: 1, req: [[31, 1], [296, 4]], needTable: true },  // Redstone Lamp
  { out: 199, count: 1, req: [[4, 1], [121, 1]], needTable: false },  // Lever
  { out: 200, count: 1, req: [[ANY_PLANK, 3], [4, 4], [123, 1], [296, 1]], needTable: true }, // Piston
  { out: 151, count: 1, req: [[298, 4]], needTable: false },          // Quartz Block
  { out: 154, count: 1, req: [[304, 9]], needTable: true },           // Slime Block
  { out: 267, count: 1, req: [[ANY_PLANK, 5]], needTable: true },     // Oak Boat
  { out: 268, count: 1, req: [[121, 3]], needTable: true },           // Fishing Rod
  { out: 269, count: 1, req: [[123, 1], [6, 1]], needTable: false },  // Flint and Steel
  { out: 266, count: 1, req: [[ANY_PLANK, 6], [123, 1]], needTable: true },  // Shield
  { out: 273, count: 4, req: [[121, 1], [6, 1]], needTable: false },  // Arrows
  { out: 276, count: 1, req: [[275, 1], [299, 1]], needTable: false },// Eye of Ender
  { out: 277, count: 3, req: [[129, 1], [71, 1]], needTable: false }, // Firework Rocket
  { out: 291, count: 1, req: [[130, 1], [124, 8]], needTable: true }, // Golden Apple
  { out: 303, count: 3, req: [[128, 1]], needTable: false },          // Bone Meal
  { out: 310, count: 3, req: [[25, 3]], needTable: true },            // Water Bottles
  { out: 260, count: 1, req: [[ANY_PLANK, 2], [121, 2]], needTable: true },  // Wooden Hoe
  { out: 261, count: 1, req: [[4, 2], [121, 2]], needTable: true },          // Stone Hoe
  { out: 262, count: 1, req: [[123, 2], [121, 2]], needTable: true },        // Iron Hoe
  { out: 263, count: 1, req: [[125, 2], [121, 2]], needTable: true },        // Diamond Hoe
  { out: 256, count: 1, req: [[124, 3], [121, 2]], needTable: true },        // Golden Pickaxe
  { out: 257, count: 1, req: [[124, 3], [121, 2]], needTable: true },        // Golden Axe
  { out: 258, count: 1, req: [[124, 1], [121, 2]], needTable: true },        // Golden Shovel
  { out: 259, count: 1, req: [[124, 2], [121, 1]], needTable: true },        // Golden Sword

  // Furnace Smelting Recipes (available when opening a Furnace!)
  { out: 123, count: 1, req: [[39, 1], [122, 1]], furnace: true },
  { out: 124, count: 1, req: [[40, 1], [122, 1]], furnace: true },
  { out: 25,  count: 1, req: [[5, 1],  [122, 1]], furnace: true },
  { out: 3,   count: 1, req: [[4, 1],  [122, 1]], furnace: true },
  { out: 23,  count: 1, req: [[8, 1],  [122, 1]], furnace: true },
  { out: 133, count: 1, req: [[131, 1],[122, 1]], furnace: true },
  { out: 293, count: 1, req: [[292, 1],[122, 1]], furnace: true }, // Cooked Cod

  // Brewing Stand Potion Recipes (Bedrock 1.8.0!)
  { out: 311, count: 1, req: [[310, 1], [71, 1]], brewing: true },  // Swiftness
  { out: 312, count: 1, req: [[310, 1], [36, 1]], brewing: true },  // Healing
  { out: 313, count: 1, req: [[310, 1], [299, 1]], brewing: true }, // Strength
  { out: 314, count: 1, req: [[310, 1], [100, 1]], brewing: true }, // Fire Resistance
  { out: 315, count: 1, req: [[310, 1], [292, 1]], brewing: true }, // Water Breathing
  { out: 316, count: 1, req: [[310, 1], [294, 1]], brewing: true }, // Night Vision
  { out: 317, count: 1, req: [[310, 1], [188, 1]], brewing: true }, // Regeneration
  { out: 318, count: 1, req: [[310, 1], [305, 1]], brewing: true }  // Slow Falling (Phantom Membrane!)
];

export function countInventoryItems(slots) {
  const counts = new Map();
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s || !s.id || s.count <= 0) continue;
    counts.set(s.id, (counts.get(s.id) || 0) + s.count);
  }
  return counts;
}

function matchesReqId(slotId, reqId) {
  const grp = REQ_GROUPS[reqId];
  if (grp) return grp.ids.includes(slotId);
  return slotId === reqId;
}

export function canCraftRecipe(recipe, counts) {
  for (let i = 0; i < recipe.req.length; i++) {
    const [id, need] = recipe.req[i];
    const grp = REQ_GROUPS[id];
    if (grp) {
      let have = 0;
      for (const gid of grp.ids) have += (counts.get(gid) || 0);
      if (have < need) return false;
    } else if ((counts.get(id) || 0) < need) {
      return false;
    }
  }
  return true;
}

export function getAvailableRecipes(mode = 'inventory') {
  return RECIPES.filter((r) => {
    if (mode === 'furnace') return Boolean(r.furnace);
    if (mode === 'brewing') return Boolean(r.brewing);
    if (r.furnace || r.brewing) return false;
    if (mode === 'table') return true;
    return !r.needTable;
  });
}

export function consumeIngredients(slots, req) {
  for (const [id, needTotal] of req) {
    let rem = needTotal;
    for (let i = 0; i < slots.length && rem > 0; i++) {
      const s = slots[i];
      if (!s || !matchesReqId(s.id, id)) continue;
      const take = Math.min(s.count, rem);
      s.count -= take;
      rem -= take;
      if (s.count <= 0) slots[i] = null;
    }
  }
}

export function canFitItemAfterConsume(slots, outId, outCount, req = null) {
  const def = ITEMS[outId];
  if (!def || outCount <= 0) return false;
  const maxStack = def.stackSize || 64;
  // Clone lightweight slot descriptors so we never mutate real inventory during check
  const sim = slots.map((s) => (s ? { id: s.id, count: s.count, enchants: s.enchants, customName: s.customName } : null));
  if (req) consumeIngredients(sim, req);
  let rem = outCount;
  if (maxStack > 1) {
    for (let i = 0; i < sim.length && rem > 0; i++) {
      const s = sim[i];
      if (s && s.id === outId && !s.enchants && !s.customName && s.count < maxStack) {
        rem -= Math.min(maxStack - s.count, rem);
      }
    }
  }
  for (let i = 0; i < sim.length && rem > 0; i++) {
    if (!sim[i]) rem -= Math.min(maxStack, rem);
  }
  return rem <= 0;
}

export function addItemToSlots(slots, id, count, meta = null) {
  const def = ITEMS[id];
  if (!def || count <= 0) return 0;
  const maxStack = def.stackSize || 64;
  let rem = count;
  const hasMeta = Boolean(meta && (meta.enchants || meta.customName));

  // Stack onto existing partial stacks first (only if no enchants/customName)
  if (maxStack > 1 && !hasMeta) {
    for (let i = 0; i < slots.length && rem > 0; i++) {
      const s = slots[i];
      if (s && s.id === id && !s.enchants && !s.customName && s.count < maxStack) {
        const add = Math.min(maxStack - s.count, rem);
        s.count += add;
        rem -= add;
      }
    }
  }
  // Fill empty slots
  for (let i = 0; i < slots.length && rem > 0; i++) {
    if (!slots[i]) {
      const add = Math.min(maxStack, rem);
      const item = { id, count: add };
      if (meta?.enchants) item.enchants = { ...meta.enchants };
      if (meta?.customName) item.customName = meta.customName;
      slots[i] = item;
      rem -= add;
    }
  }
  return count - rem;
}
