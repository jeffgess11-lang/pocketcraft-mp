import { ITEMS } from './blocks.js';

// Authentic MCPE Crafting & Furnace Recipes
// ingredients: array of [itemId, count], needTable: requires 3x3 Crafting Table, furnace: smelting recipe
export const RECIPES = [
  // Basic 2x2 Survival Recipes
  { out: 19, count: 4, req: [[16, 1]], needTable: false }, // Oak Log -> 4 Oak Planks
  { out: 76, count: 4, req: [[17, 1]], needTable: false }, // Birch Log -> 4 Birch Planks
  { out: 77, count: 4, req: [[18, 1]], needTable: false }, // Spruce Log -> 4 Spruce Planks
  { out: 121, count: 4, req: [[19, 2]], needTable: false }, // 2 Planks -> 4 Sticks
  { out: 121, count: 4, req: [[76, 2]], needTable: false },
  { out: 121, count: 4, req: [[77, 2]], needTable: false },
  { out: 27, count: 1, req: [[19, 4]], needTable: false },  // Crafting Table
  { out: 63, count: 4, req: [[122, 1], [121, 1]], needTable: false }, // 4 Torches
  { out: 79, count: 1, req: [[35, 1], [63, 1]], needTable: false },   // Jack o'Lantern
  { out: 7,  count: 1, req: [[5, 4]], needTable: false },   // Sandstone
  { out: 24, count: 4, req: [[3, 4]], needTable: false },   // Stone Bricks

  // Utility Blocks (3x3 Table)
  { out: 28, count: 1, req: [[4, 8]], needTable: true },    // Furnace
  { out: 29, count: 1, req: [[19, 8]], needTable: true },   // Chest
  { out: 33, count: 6, req: [[3, 3]], needTable: true },    // Stone Slabs
  { out: 34, count: 6, req: [[19, 3]], needTable: true },   // Oak Slabs
  { out: 86, count: 3, req: [[121, 7]], needTable: true },  // Ladders
  { out: 26, count: 1, req: [[19, 6], [71, 3]], needTable: true }, // Bookshelf
  { out: 30, count: 1, req: [[129, 5], [5, 4]], needTable: true }, // TNT
  { out: 126, count: 1, req: [[123, 3]], needTable: true }, // Bucket
  { out: 117, count: 1, req: [[123, 2]], needTable: false },// Shears
  { out: 32, count: 1, req: [[123, 6], [125, 3]], needTable: true }, // Nether Reactor Core!

  // Tools & Swords
  { out: 101, count: 1, req: [[19, 3], [121, 2]], needTable: true }, // Wooden Pickaxe
  { out: 105, count: 1, req: [[19, 3], [121, 2]], needTable: true }, // Wooden Axe
  { out: 109, count: 1, req: [[19, 1], [121, 2]], needTable: true }, // Wooden Shovel
  { out: 113, count: 1, req: [[19, 2], [121, 1]], needTable: true }, // Wooden Sword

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

  // Furnace Smelting Recipes (available when opening a Furnace!)
  { out: 123, count: 1, req: [[39, 1], [122, 1]], furnace: true }, // Iron Ore + Coal -> Iron Ingot
  { out: 124, count: 1, req: [[40, 1], [122, 1]], furnace: true }, // Gold Ore + Coal -> Gold Ingot
  { out: 25,  count: 1, req: [[5, 1],  [122, 1]], furnace: true }, // Sand + Coal -> Glass
  { out: 3,   count: 1, req: [[4, 1],  [122, 1]], furnace: true }, // Cobble + Coal -> Stone
  { out: 23,  count: 1, req: [[8, 1],  [122, 1]], furnace: true }, // Clay + Coal -> Brick Block
  { out: 133, count: 1, req: [[131, 1],[122, 1]], furnace: true }  // Raw Meat + Coal -> Cooked Steak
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

export function canCraftRecipe(recipe, counts) {
  for (let i = 0; i < recipe.req.length; i++) {
    const [id, need] = recipe.req[i];
    if ((counts.get(id) || 0) < need) return false;
  }
  return true;
}

export function getAvailableRecipes(mode = 'inventory') {
  return RECIPES.filter((r) => {
    if (mode === 'furnace') return Boolean(r.furnace);
    if (r.furnace) return false;
    if (mode === 'table') return true;
    return !r.needTable;
  });
}

export function consumeIngredients(slots, req) {
  for (const [id, needTotal] of req) {
    let rem = needTotal;
    for (let i = 0; i < slots.length && rem > 0; i++) {
      const s = slots[i];
      if (!s || s.id !== id) continue;
      const take = Math.min(s.count, rem);
      s.count -= take;
      rem -= take;
      if (s.count <= 0) slots[i] = null;
    }
  }
}

export function addItemToSlots(slots, id, count) {
  const def = ITEMS[id];
  if (!def || count <= 0) return 0;
  const maxStack = def.stackSize || 64;
  let rem = count;

  // Stack onto existing partial stacks first
  if (maxStack > 1) {
    for (let i = 0; i < slots.length && rem > 0; i++) {
      const s = slots[i];
      if (s && s.id === id && s.count < maxStack) {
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
      slots[i] = { id, count: add };
      rem -= add;
    }
  }
  return count - rem;
}
