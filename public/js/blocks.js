import { T, drawTileSlice } from './textures.js';

export const ITEMS = {};
export const ITEM_LIST = [];

function regBlock(id, name, cat, faces, opts = {}) {
  const f = typeof faces === 'number'
    ? { top: faces, bottom: faces, side: faces, front: faces }
    : {
        top: faces.top,
        bottom: faces.bottom ?? faces.top,
        side: faces.side ?? faces.top,
        front: faces.front ?? faces.side ?? faces.top
      };
  const entry = {
    id, name, cat,
    isBlock: true,
    faces: f,
    shape: opts.shape || 'cube',       // cube | slab | cross | torch | cactus | water | lava | ladder
    transparent: Boolean(opts.transparent),
    solid: opts.solid !== undefined ? opts.solid : true,
    light: opts.light || 0,            // 0..15 block light emission
    hardness: opts.hardness !== undefined ? opts.hardness : 1.0,
    toolType: opts.toolType || 'pickaxe',
    minTier: opts.minTier || 0,
    dropId: opts.dropId !== undefined ? opts.dropId : id,
    dropCount: opts.dropCount || 1,
    stackSize: opts.stackSize || 64,
    sound: opts.sound || 'stone',
    interactive: opts.interactive || null // 'crafting' | 'furnace' | 'chest'
  };
  ITEMS[id] = entry;
  ITEM_LIST.push(entry);
}

function regItem(id, name, cat, tile, opts = {}) {
  const entry = {
    id, name, cat,
    isBlock: false,
    tile,
    shape: 'item',
    stackSize: opts.stackSize || 64,
    toolType: opts.toolType || 'none',
    tier: opts.tier || 0,
    speed: opts.speed || 1,
    damage: opts.damage || 1,
    food: opts.food || 0,
    armorSlot: opts.armorSlot || null, // 'head' | 'chest' | 'legs' | 'feet'
    armorPts: opts.armorPts || 0,
    sound: 'wood'
  };
  ITEMS[id] = entry;
  ITEM_LIST.push(entry);
}

// =========================================================================
// BLOCKS (1..90)
// =========================================================================
// Nature & Terrain
regBlock(1,  'Grass Block',      'nature', { top: T.grass_top, side: T.grass_side, bottom: T.dirt }, { hardness: 0.6, toolType: 'shovel', dropId: 2, sound: 'grass' });
regBlock(2,  'Dirt',             'nature', T.dirt, { hardness: 0.5, toolType: 'shovel', sound: 'grass' });
regBlock(3,  'Stone',            'construction', T.stone, { hardness: 1.5, toolType: 'pickaxe', minTier: 1, dropId: 4, sound: 'stone' });
regBlock(4,  'Cobblestone',      'construction', T.cobble, { hardness: 2.0, toolType: 'pickaxe', minTier: 1, sound: 'stone' });
regBlock(5,  'Sand',             'nature', T.sand, { hardness: 0.5, toolType: 'shovel', sound: 'sand' });
regBlock(6,  'Gravel',           'nature', T.gravel, { hardness: 0.6, toolType: 'shovel', sound: 'sand' });
regBlock(7,  'Sandstone',        'construction', { top: T.sandstone_top, side: T.sandstone_side, bottom: T.sandstone_top }, { hardness: 0.8, toolType: 'pickaxe', minTier: 1 });
regBlock(8,  'Clay Block',       'nature', T.clay, { hardness: 0.6, toolType: 'shovel', sound: 'grass' });
regBlock(9,  'Snow Block',       'nature', T.snow, { hardness: 0.35, toolType: 'shovel', sound: 'sand' });
regBlock(10, 'Ice',              'nature', T.ice, { transparent: true, hardness: 0.5, toolType: 'pickaxe', sound: 'glass' });
regBlock(11, 'Bedrock',          'nature', T.bedrock, { hardness: -1, sound: 'stone' });
regBlock(12, 'Water',            'nature', T.water, { shape: 'water', transparent: true, solid: false, hardness: -1, sound: 'water' });
regBlock(13, 'Mossy Cobble',     'construction', T.mossy_cobble, { hardness: 2.0, toolType: 'pickaxe', minTier: 1 });
regBlock(14, 'Netherrack',       'nature', T.netherrack, { hardness: 0.4, toolType: 'pickaxe', minTier: 1 });
regBlock(15, 'Obsidian',         'construction', T.obsidian, { hardness: 10.0, toolType: 'pickaxe', minTier: 4 });
regBlock(72, 'Lava',             'nature', T.lava, { shape: 'lava', transparent: false, solid: false, light: 15, hardness: -1, sound: 'lava' });
regBlock(73, 'Snowy Grass',      'nature', { top: T.snow, side: T.snow_grass_side, bottom: T.dirt }, { hardness: 0.6, toolType: 'shovel', dropId: 2, sound: 'grass' });
regBlock(74, 'Granite',          'nature', T.granite, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(75, 'Nether Bricks',    'construction', T.nether_brick, { hardness: 2.0, toolType: 'pickaxe', minTier: 1 });

// Wood & Foliage
regBlock(16, 'Oak Log',          'nature', { top: T.oak_log_top, side: T.oak_log_side, bottom: T.oak_log_top }, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(17, 'Birch Log',        'nature', { top: T.birch_log_top, side: T.birch_log_side, bottom: T.birch_log_top }, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(18, 'Spruce Log',       'nature', { top: T.oak_log_top, side: T.spruce_log_side, bottom: T.oak_log_top }, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(19, 'Oak Planks',       'construction', T.planks, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(76, 'Birch Planks',     'construction', T.birch_planks, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(77, 'Spruce Planks',    'construction', T.spruce_planks, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(20, 'Oak Leaves',       'nature', T.oak_leaves, { transparent: true, hardness: 0.2, toolType: 'shears', dropId: 0, sound: 'grass' });
regBlock(21, 'Birch Leaves',     'nature', T.birch_leaves, { transparent: true, hardness: 0.2, toolType: 'shears', dropId: 0, sound: 'grass' });
regBlock(78, 'Spruce Leaves',    'nature', T.spruce_leaves, { transparent: true, hardness: 0.2, toolType: 'shears', dropId: 0, sound: 'grass' });
regBlock(22, 'Cactus',           'nature', { top: T.cactus_top, side: T.cactus_side, bottom: T.cactus_top }, { shape: 'cactus', transparent: true, hardness: 0.4, sound: 'grass' });

// Building & Interactive Utility
regBlock(23, 'Brick Block',      'construction', T.brick, { hardness: 2.0, toolType: 'pickaxe', minTier: 1 });
regBlock(24, 'Stone Bricks',     'construction', T.stone_bricks, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(25, 'Glass',            'construction', T.glass, { transparent: true, hardness: 0.3, dropId: 0, sound: 'glass' });
regBlock(26, 'Bookshelf',        'construction', { top: T.planks, side: T.bookshelf, bottom: T.planks }, { hardness: 1.5, toolType: 'axe', sound: 'wood' });
regBlock(27, 'Crafting Table',   'items', { top: T.craft_top, side: T.craft_side, bottom: T.planks }, { hardness: 2.5, toolType: 'axe', sound: 'wood', interactive: 'crafting' });
regBlock(28, 'Furnace',          'items', { top: T.furnace_top, side: T.furnace_top, front: T.furnace_front, bottom: T.furnace_top }, { hardness: 3.0, toolType: 'pickaxe', minTier: 1, interactive: 'furnace' });
regBlock(29, 'Chest',            'items', { top: T.chest_top, side: T.chest_top, front: T.chest_front, bottom: T.chest_top }, { hardness: 2.5, toolType: 'axe', sound: 'wood', interactive: 'chest' });
regBlock(30, 'TNT',              'items', { top: T.tnt_top, side: T.tnt_side, bottom: T.tnt_top }, { hardness: 0.1, sound: 'grass' });
regBlock(31, 'Glowstone',        'construction', T.glowstone, { light: 15, hardness: 0.3, sound: 'glass' });
regBlock(32, 'Nether Reactor',   'items', T.nether_reactor, { light: 12, hardness: 3.0, toolType: 'pickaxe', minTier: 2 });
regBlock(33, 'Stone Slab',       'construction', { top: T.slab_top, side: T.slab_side, bottom: T.slab_top }, { shape: 'slab', transparent: true, hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(34, 'Oak Slab',         'construction', T.planks, { shape: 'slab', transparent: true, hardness: 1.5, toolType: 'axe', sound: 'wood' });
regBlock(35, 'Pumpkin',          'nature', { top: T.pumpkin_top, side: T.pumpkin_side, front: T.pumpkin_front, bottom: T.pumpkin_top }, { hardness: 1.0, toolType: 'axe', sound: 'wood' });
regBlock(79, "Jack o'Lantern",   'items', { top: T.pumpkin_top, side: T.pumpkin_side, front: T.jack_front, bottom: T.pumpkin_top }, { light: 15, hardness: 1.0, toolType: 'axe', sound: 'wood' });
regBlock(36, 'Melon',            'nature', { top: T.melon_top, side: T.melon_side, bottom: T.melon_top }, { hardness: 1.0, toolType: 'axe', sound: 'wood' });
regBlock(37, 'Glowing Obsidian', 'construction', T.glowing_obsidian, { light: 12, hardness: 5.0, toolType: 'pickaxe', minTier: 3 });
regBlock(80, 'Hay Bale',         'construction', { top: T.hay_top, side: T.hay_side, bottom: T.hay_top }, { hardness: 0.5, sound: 'grass' });

// Ores & Mineral Blocks
regBlock(38, 'Coal Ore',         'nature', T.coal_ore,     { hardness: 2.5, toolType: 'pickaxe', minTier: 1, dropId: 122 });
regBlock(39, 'Iron Ore',         'nature', T.iron_ore,     { hardness: 3.0, toolType: 'pickaxe', minTier: 2 });
regBlock(40, 'Gold Ore',         'nature', T.gold_ore,     { hardness: 3.0, toolType: 'pickaxe', minTier: 3 });
regBlock(41, 'Diamond Ore',      'nature', T.diamond_ore,  { hardness: 3.5, toolType: 'pickaxe', minTier: 3, dropId: 125 });
regBlock(42, 'Lapis Ore',        'nature', T.lapis_ore,    { hardness: 2.8, toolType: 'pickaxe', minTier: 2 });
regBlock(81, 'Redstone Ore',     'nature', T.redstone_ore, { hardness: 2.8, toolType: 'pickaxe', minTier: 3 });
regBlock(82, 'Emerald Ore',      'nature', T.emerald_ore,  { hardness: 3.2, toolType: 'pickaxe', minTier: 3 });
regBlock(43, 'Iron Block',       'construction', T.iron_block,    { hardness: 3.5, toolType: 'pickaxe', minTier: 2 });
regBlock(44, 'Gold Block',       'construction', T.gold_block,    { hardness: 3.0, toolType: 'pickaxe', minTier: 3 });
regBlock(45, 'Diamond Block',    'construction', T.diamond_block, { hardness: 4.0, toolType: 'pickaxe', minTier: 3 });
regBlock(46, 'Lapis Block',      'construction', T.lapis_block,   { hardness: 3.0, toolType: 'pickaxe', minTier: 2 });
regBlock(83, 'Emerald Block',    'construction', T.emerald_block, { hardness: 3.5, toolType: 'pickaxe', minTier: 3 });

// 16 Classic Wool Colors (47..62)
[
  [47,'White Wool',T.wool_white],[48,'Light Gray Wool',T.wool_lgray],[49,'Dark Gray Wool',T.wool_dgray],[50,'Black Wool',T.wool_black],
  [51,'Red Wool',T.wool_red],[52,'Orange Wool',T.wool_orange],[53,'Yellow Wool',T.wool_yellow],[54,'Lime Wool',T.wool_lime],
  [55,'Green Wool',T.wool_green],[56,'Cyan Wool',T.wool_cyan],[57,'Light Blue Wool',T.wool_lblue],[58,'Blue Wool',T.wool_blue],
  [59,'Purple Wool',T.wool_purple],[60,'Magenta Wool',T.wool_magenta],[61,'Pink Wool',T.wool_pink],[62,'Brown Wool',T.wool_brown]
].forEach(([id, name, tile]) => regBlock(id, name, 'construction', tile, { hardness: 0.7, toolType: 'shears', sound: 'grass' }));

// Decor, Lights, Plants & Crops (63..71, 84..87)
regBlock(63, 'Torch',            'items',  T.torch,          { shape: 'torch', transparent: true, solid: false, light: 14, hardness: 0.05, sound: 'wood' });
regBlock(64, 'Dandelion',        'nature', T.flower_yellow,  { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });
regBlock(65, 'Cyan Flower',      'nature', T.flower_cyan,    { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });
regBlock(66, 'Poppy',            'nature', T.flower_red,     { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });
regBlock(67, 'Tall Grass',       'nature', T.tall_grass,     { shape: 'cross', transparent: true, solid: false, hardness: 0.05, dropId: 0, sound: 'grass' });
regBlock(68, 'Oak Sapling',      'nature', T.sapling,        { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });
regBlock(69, 'Brown Mushroom',   'nature', T.mushroom_brown, { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });
regBlock(70, 'Red Mushroom',     'nature', T.mushroom_red,   { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });
regBlock(71, 'Sugar Cane',       'nature', T.sugar_cane,     { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });
regBlock(84, 'Dead Bush',        'nature', T.dead_bush,      { shape: 'cross', transparent: true, solid: false, hardness: 0.05, dropId: 121, sound: 'grass' });
regBlock(85, 'Wheat Crop',       'nature', T.wheat,          { shape: 'cross', transparent: true, solid: false, hardness: 0.05, dropId: 132, sound: 'grass' });
regBlock(86, 'Ladder',           'items',  T.ladder,         { shape: 'cross', transparent: true, solid: false, hardness: 0.4, toolType: 'axe', sound: 'wood' });
regBlock(87, 'Fire',             'items',  T.fire,           { shape: 'cross', transparent: true, solid: false, light: 15, hardness: 0.05, dropId: 0, sound: 'grass' });

// =========================================================================
// ITEMS, TOOLS, WEAPONS, ARMOR & FOOD (101..145)
// =========================================================================
regItem(101, 'Wooden Pickaxe',   'equipment', T.wood_pick,      { stackSize: 1, toolType: 'pickaxe', tier: 1, speed: 2.2, damage: 2 });
regItem(102, 'Stone Pickaxe',    'equipment', T.stone_pick,     { stackSize: 1, toolType: 'pickaxe', tier: 2, speed: 4.0, damage: 3 });
regItem(103, 'Iron Pickaxe',     'equipment', T.iron_pick,      { stackSize: 1, toolType: 'pickaxe', tier: 3, speed: 6.0, damage: 4 });
regItem(104, 'Diamond Pickaxe',  'equipment', T.diamond_pick,   { stackSize: 1, toolType: 'pickaxe', tier: 4, speed: 8.5, damage: 5 });

regItem(105, 'Wooden Axe',       'equipment', T.wood_axe,       { stackSize: 1, toolType: 'axe', tier: 1, speed: 2.2, damage: 3 });
regItem(106, 'Stone Axe',        'equipment', T.stone_axe,      { stackSize: 1, toolType: 'axe', tier: 2, speed: 4.0, damage: 4 });
regItem(107, 'Iron Axe',         'equipment', T.iron_axe,       { stackSize: 1, toolType: 'axe', tier: 3, speed: 6.0, damage: 5 });
regItem(108, 'Diamond Axe',      'equipment', T.diamond_axe,    { stackSize: 1, toolType: 'axe', tier: 4, speed: 8.0, damage: 6 });

regItem(109, 'Wooden Shovel',    'equipment', T.wood_shovel,    { stackSize: 1, toolType: 'shovel', tier: 1, speed: 2.5, damage: 1 });
regItem(110, 'Stone Shovel',     'equipment', T.stone_shovel,   { stackSize: 1, toolType: 'shovel', tier: 2, speed: 4.5, damage: 2 });
regItem(111, 'Iron Shovel',      'equipment', T.iron_shovel,    { stackSize: 1, toolType: 'shovel', tier: 3, speed: 6.5, damage: 3 });
regItem(112, 'Diamond Shovel',   'equipment', T.diamond_shovel, { stackSize: 1, toolType: 'shovel', tier: 4, speed: 8.5, damage: 4 });

regItem(113, 'Wooden Sword',     'equipment', T.wood_sword,     { stackSize: 1, toolType: 'sword', tier: 1, speed: 1.5, damage: 4 });
regItem(114, 'Stone Sword',      'equipment', T.stone_sword,    { stackSize: 1, toolType: 'sword', tier: 2, speed: 1.5, damage: 5 });
regItem(115, 'Iron Sword',       'equipment', T.iron_sword,     { stackSize: 1, toolType: 'sword', tier: 3, speed: 1.5, damage: 6 });
regItem(116, 'Diamond Sword',    'equipment', T.diamond_sword,  { stackSize: 1, toolType: 'sword', tier: 4, speed: 1.5, damage: 8 });

regItem(117, 'Shears',           'equipment', T.item_shears,    { stackSize: 1, toolType: 'shears', tier: 2, speed: 5.0 });
regItem(118, 'Bow',              'equipment', T.item_bow,       { stackSize: 1, damage: 5 });
regItem(119, 'Compass',          'items',     T.item_compass,   { stackSize: 64 });
regItem(120, 'Clock',            'items',     T.item_clock,     { stackSize: 64 });

// Resources & Drops
regItem(121, 'Stick',            'items',     T.item_stick);
regItem(122, 'Coal',             'items',     T.item_coal);
regItem(123, 'Iron Ingot',       'items',     T.item_iron_ingot);
regItem(124, 'Gold Ingot',       'items',     T.item_gold_ingot);
regItem(125, 'Diamond',          'items',     T.item_diamond);
regItem(126, 'Bucket',           'items',     T.item_bucket,    { stackSize: 16 });
regItem(127, 'Rotten Flesh',     'items',     T.item_rotten,    { food: 3 });
regItem(128, 'Bone',             'items',     T.item_bone);
regItem(129, 'Gunpowder',        'items',     T.item_gunpowder);

// Food
regItem(130, 'Apple',            'items',     T.item_apple,     { food: 4 });
regItem(131, 'Raw Porkchop',     'items',     T.item_porkchop,  { food: 3 });
regItem(132, 'Bread',            'items',     T.item_bread,     { food: 5 });
regItem(133, 'Cooked Steak',     'items',     T.item_steak,     { food: 8 });

// Equippable Armor (Iron & Diamond)
regItem(134, 'Iron Helmet',        'equipment', T.iron_helmet,    { stackSize: 1, armorSlot: 'head',  armorPts: 2 });
regItem(135, 'Iron Chestplate',    'equipment', T.iron_chest,     { stackSize: 1, armorSlot: 'chest', armorPts: 6 });
regItem(136, 'Iron Leggings',      'equipment', T.iron_legs,      { stackSize: 1, armorSlot: 'legs',  armorPts: 5 });
regItem(137, 'Iron Boots',         'equipment', T.iron_boots,     { stackSize: 1, armorSlot: 'feet',  armorPts: 2 });
regItem(138, 'Diamond Helmet',     'equipment', T.diamond_helmet, { stackSize: 1, armorSlot: 'head',  armorPts: 3 });
regItem(139, 'Diamond Chestplate', 'equipment', T.diamond_chest,  { stackSize: 1, armorSlot: 'chest', armorPts: 8 });
regItem(140, 'Diamond Leggings',   'equipment', T.diamond_legs,   { stackSize: 1, armorSlot: 'legs',  armorPts: 6 });
regItem(141, 'Diamond Boots',      'equipment', T.diamond_boots,  { stackSize: 1, armorSlot: 'feet',  armorPts: 3 });

// Compute authentic Survival block break duration in seconds
export function getBreakDuration(blockId, heldItemId, gameMode) {
  if (gameMode === 'creative') return 0.05;
  const b = ITEMS[blockId];
  if (!b || b.hardness < 0) return Infinity;
  if (b.hardness <= 0.08) return 0.08;
  const tool = ITEMS[heldItemId];
  let speed = 1.0;
  let canHarvest = (b.minTier === 0);
  if (tool && tool.toolType === b.toolType) {
    speed = tool.speed || 1.0;
    if (tool.tier >= b.minTier) canHarvest = true;
  }
  const mult = canHarvest ? 1.5 : 4.2;
  return Math.max(0.12, (b.hardness * mult) / speed);
}

// ---------------------------------------------------------------------------
// Crisp Isometric 3D Block & Pixel Sprite Icon Cache
// ---------------------------------------------------------------------------
const iconCache = new Map();

export function clearIconCache() {
  iconCache.clear();
}

export function getItemIconCanvas(id) {
  if (iconCache.has(id)) return iconCache.get(id);
  const item = ITEMS[id];
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (!item) return c;

  if (!item.isBlock || item.shape === 'cross' || item.shape === 'torch') {
    const tileIdx = item.isBlock ? item.faces.side : item.tile;
    drawTileSlice(ctx, tileIdx, 2, 2, 28, 28);
  } else {
    const hScale = item.shape === 'slab' ? 0.5 : 1.0;
    const topY = item.shape === 'slab' ? 12 : 5;

    ctx.save();
    ctx.translate(16, topY);
    ctx.transform(0.86, 0.44, -0.86, 0.44, 0, 0);
    drawTileSlice(ctx, item.faces.top, 0, 0, 14, 14);
    ctx.restore();

    ctx.save();
    ctx.translate(4, topY + 6);
    ctx.transform(0.86, 0.44, 0, hScale, 0, 0);
    drawTileSlice(ctx, item.faces.front, 0, 0, 14, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, 0, 14, 14);
    ctx.restore();

    ctx.save();
    ctx.translate(16, topY + 12);
    ctx.transform(0.86, -0.44, 0, hScale, 0, 0);
    drawTileSlice(ctx, item.faces.side, 0, 0, 14, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(0, 0, 14, 14);
    ctx.restore();
  }
  iconCache.set(id, c);
  return c;
}
