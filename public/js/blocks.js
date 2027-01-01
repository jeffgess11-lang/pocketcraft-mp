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
    potion: opts.potion || null,       // { effect, dur, amp }
    projectile: opts.projectile || null, // 'trident' | 'arrow' | 'snowball' | 'pearl' | 'firework'
    specialUse: opts.specialUse || null, // 'flint_steel' | 'water_bucket' | 'lava_bucket' | 'milk' | 'hoe' | 'bone_meal' | 'fishing' | 'boat' | 'elytra' | 'eye_ender'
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
// BEDROCK 1.8.0 EXPANSION BLOCKS (88..170 — fits cleanly in Uint8Array!)
// =========================================================================
// Terrain, Nether & End
regBlock(88, 'Diorite',          'nature', T.diorite, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(89, 'Andesite',         'nature', T.andesite, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(90, 'Coarse Dirt',      'nature', T.coarse_dirt, { hardness: 0.5, toolType: 'shovel', sound: 'grass' });
regBlock(91, 'Podzol',           'nature', { top: T.podzol_top, side: T.podzol_side, bottom: T.dirt }, { hardness: 0.5, toolType: 'shovel', dropId: 2, sound: 'grass' });
regBlock(92, 'Mycelium',         'nature', { top: T.mycelium_top, side: T.mycelium_side, bottom: T.dirt }, { hardness: 0.6, toolType: 'shovel', dropId: 2, sound: 'grass' });
regBlock(93, 'Red Sand',         'nature', T.red_sand, { hardness: 0.5, toolType: 'shovel', sound: 'sand' });
regBlock(94, 'Red Sandstone',    'construction', T.red_sandstone_side, { hardness: 0.8, toolType: 'pickaxe', minTier: 1 });
regBlock(95, 'Packed Ice',       'nature', T.packed_ice, { hardness: 0.5, toolType: 'pickaxe', sound: 'glass' });
regBlock(96, 'Blue Ice',         'nature', T.blue_ice, { hardness: 2.0, toolType: 'pickaxe', sound: 'glass' });
regBlock(97, 'Soul Sand',        'nature', T.soul_sand, { hardness: 0.5, toolType: 'shovel', sound: 'sand' });
regBlock(98, 'End Stone',        'nature', T.end_stone, { hardness: 3.0, toolType: 'pickaxe', minTier: 1 });
regBlock(99, 'End Stone Bricks', 'construction', T.end_stone_bricks, { hardness: 3.0, toolType: 'pickaxe', minTier: 1 });
regBlock(100,'Magma Block',      'nature', T.magma, { light: 6, hardness: 0.6, toolType: 'pickaxe', minTier: 1 });
regBlock(150,'Nether Quartz Ore','nature', T.nether_quartz_ore, { hardness: 3.0, toolType: 'pickaxe', minTier: 1, dropId: 298 });
regBlock(151,'Quartz Block',     'construction', T.quartz_block, { hardness: 0.8, toolType: 'pickaxe', minTier: 1 });
regBlock(152,'Coal Block',       'construction', T.coal_block, { hardness: 4.0, toolType: 'pickaxe', minTier: 1 });
regBlock(153,'Redstone Block',   'items', T.redstone_block, { hardness: 4.0, toolType: 'pickaxe', minTier: 1, light: 4 });
regBlock(154,'Slime Block',      'items', T.slime_block, { transparent: true, hardness: 0.1, sound: 'grass' });
regBlock(155,'Farmland',         'nature', { top: T.farmland, side: T.dirt, bottom: T.dirt }, { hardness: 0.6, toolType: 'shovel', dropId: 2, sound: 'grass' });

// Remaining 3 Wood Families (Jungle, Acacia, Dark Oak) + Stripped + Door + Bed + Scaffolding (1.8.0!)
regBlock(156,'Jungle Log',       'nature', { top: T.oak_log_top, side: T.jungle_log_side, bottom: T.oak_log_top }, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(157,'Acacia Log',       'nature', { top: T.oak_log_top, side: T.acacia_log_side, bottom: T.oak_log_top }, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(158,'Dark Oak Log',     'nature', { top: T.oak_log_top, side: T.dark_oak_log_side, bottom: T.oak_log_top }, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(159,'Jungle Planks',    'construction', T.jungle_planks, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(160,'Acacia Planks',    'construction', T.acacia_planks, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(161,'Dark Oak Planks',  'construction', T.dark_oak_planks, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(162,'Jungle Leaves',    'nature', T.jungle_leaves, { transparent: true, hardness: 0.2, toolType: 'shears', dropId: 0, sound: 'grass' });
regBlock(163,'Acacia Leaves',    'nature', T.acacia_leaves, { transparent: true, hardness: 0.2, toolType: 'shears', dropId: 0, sound: 'grass' });
regBlock(164,'Dark Oak Leaves',  'nature', T.dark_oak_leaves, { transparent: true, hardness: 0.2, toolType: 'shears', dropId: 0, sound: 'grass' });
regBlock(165,'Stripped Oak Log', 'construction', { top: T.oak_log_top, side: T.stripped_oak, bottom: T.oak_log_top }, { hardness: 2.0, toolType: 'axe', sound: 'wood' });
regBlock(166,'Scaffolding',      'items', { top: T.scaffolding_top, side: T.scaffolding_side, bottom: T.scaffolding_top }, { transparent: true, solid: false, hardness: 0.1, sound: 'wood' });
regBlock(167,'Oak Door',         'items', T.oak_door, { transparent: true, hardness: 2.0, toolType: 'axe', sound: 'wood', interactive: 'door' });
regBlock(168,'Red Bed',          'items', { top: T.bed_top, side: T.planks, bottom: T.planks }, { shape: 'slab', transparent: true, hardness: 0.3, sound: 'wood', interactive: 'bed' });

// Update Aquatic Ocean Blocks (Prismarine, Sea Lantern, Conduit, Coral, Kelp, Seagrass, Sea Pickle, Sponge)
regBlock(169,'Prismarine',       'construction', T.prismarine, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(170,'Prismarine Bricks','construction', T.prismarine_bricks, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(171,'Dark Prismarine',  'construction', T.dark_prismarine, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(172,'Sea Lantern',      'items', T.sea_lantern, { light: 15, hardness: 0.3, sound: 'glass' });
regBlock(173,'Conduit',          'items', T.conduit, { light: 15, hardness: 3.0, sound: 'glass' });
regBlock(174,'Dried Kelp Block', 'construction', T.dried_kelp_block, { hardness: 0.5, sound: 'grass' });
regBlock(175,'Kelp',             'nature', T.kelp, { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'water' });
regBlock(176,'Seagrass',         'nature', T.seagrass, { shape: 'cross', transparent: true, solid: false, hardness: 0.05, dropId: 0, sound: 'water' });
regBlock(177,'Sea Pickle',       'nature', T.sea_pickle, { shape: 'cross', transparent: true, solid: false, light: 12, hardness: 0.05, sound: 'water' });
regBlock(178,'Tube Coral Block', 'nature', T.coral_tube, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(179,'Brain Coral Block','nature', T.coral_brain, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(180,'Bubble Coral Block','nature', T.coral_bubble, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(181,'Fire Coral Block', 'nature', T.coral_fire, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(182,'Horn Coral Block', 'nature', T.coral_horn, { hardness: 1.5, toolType: 'pickaxe', minTier: 1 });
regBlock(183,'Sponge',           'items', T.sponge, { hardness: 0.6, sound: 'grass' });

// Bedrock 1.8.0 Plants, Bamboo, End Flora
regBlock(184,'Bamboo',           'nature', T.bamboo, { shape: 'cross', transparent: true, solid: false, hardness: 0.5, toolType: 'axe', sound: 'wood' });
regBlock(185,'Lily Pad',         'nature', T.lily_pad, { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });
regBlock(186,'Chorus Plant',     'nature', T.chorus_plant, { hardness: 0.4, toolType: 'axe', sound: 'wood' });
regBlock(187,'Chorus Flower',    'nature', T.chorus_flower, { hardness: 0.4, toolType: 'axe', sound: 'wood' });
regBlock(188,'Nether Wart',      'nature', T.nether_wart_block, { shape: 'cross', transparent: true, solid: false, hardness: 0.05, sound: 'grass' });

// Functional, Redstone & Dimension Portal Blocks
regBlock(189,'Enchanting Table', 'items', { top: T.enchant_top, side: T.enchant_side, bottom: T.obsidian }, { shape: 'slab', transparent: true, hardness: 5.0, toolType: 'pickaxe', minTier: 4, interactive: 'enchant' });
regBlock(190,'Brewing Stand',    'items', T.brewing_stand, { shape: 'cross', transparent: true, solid: false, hardness: 0.5, toolType: 'pickaxe', minTier: 1, interactive: 'brewing' });
regBlock(191,'Anvil',            'items', T.anvil, { hardness: 5.0, toolType: 'pickaxe', minTier: 1, interactive: 'anvil' });
regBlock(192,'Beacon',           'items', T.beacon, { light: 15, transparent: true, hardness: 3.0, sound: 'glass', interactive: 'beacon' });
regBlock(193,'Ender Chest',      'items', T.ender_chest, { hardness: 6.0, toolType: 'pickaxe', minTier: 1, light: 7, interactive: 'ender_chest' });
regBlock(194,'Jukebox',          'items', { top: T.jukebox_top, side: T.planks, bottom: T.planks }, { hardness: 2.0, toolType: 'axe', sound: 'wood', interactive: 'jukebox' });
regBlock(195,'Redstone Dust',    'items', T.redstone_dust, { shape: 'cross', transparent: true, solid: false, hardness: 0.05 });
regBlock(196,'Redstone Torch',   'items', T.redstone_torch, { shape: 'torch', transparent: true, solid: false, light: 8, hardness: 0.05, sound: 'wood' });
regBlock(197,'Redstone Lamp',    'items', T.redstone_lamp_off, { hardness: 0.3, sound: 'glass', interactive: 'lamp' });
regBlock(198,'Redstone Lamp (Lit)','items', T.redstone_lamp_on, { light: 15, hardness: 0.3, dropId: 197, sound: 'glass', interactive: 'lamp' });
regBlock(199,'Lever',            'items', T.lever, { shape: 'cross', transparent: true, solid: false, hardness: 0.3, interactive: 'lever' });
regBlock(200,'Piston',           'items', { top: T.piston_top, side: T.piston_side, bottom: T.cobble }, { hardness: 1.5, toolType: 'pickaxe' });
regBlock(201,'Nether Portal',    'items', T.nether_portal, { transparent: true, solid: false, light: 12, hardness: -1, sound: 'glass' });
regBlock(202,'End Portal Frame', 'items', T.end_portal_frame, { hardness: -1, light: 4 });
regBlock(203,'End Portal',       'items', T.end_portal, { transparent: true, solid: false, light: 15, hardness: -1 });
regBlock(204,'Dragon Egg',       'items', T.dragon_egg, { shape: 'cross', transparent: true, hardness: 3.0 });
regBlock(205,'Command Block',    'items', T.command_block, { hardness: -1 });

// Concrete, Terracotta & Stained Glass (206..218)
regBlock(206,'White Concrete',   'construction', T.concrete_white,  { hardness: 1.8, toolType: 'pickaxe', minTier: 1 });
regBlock(207,'Red Concrete',     'construction', T.concrete_red,    { hardness: 1.8, toolType: 'pickaxe', minTier: 1 });
regBlock(208,'Blue Concrete',    'construction', T.concrete_blue,   { hardness: 1.8, toolType: 'pickaxe', minTier: 1 });
regBlock(209,'Yellow Concrete',  'construction', T.concrete_yellow, { hardness: 1.8, toolType: 'pickaxe', minTier: 1 });
regBlock(210,'Lime Concrete',    'construction', T.concrete_lime,   { hardness: 1.8, toolType: 'pickaxe', minTier: 1 });
regBlock(211,'Cyan Concrete',    'construction', T.concrete_cyan,   { hardness: 1.8, toolType: 'pickaxe', minTier: 1 });
regBlock(212,'Black Concrete',   'construction', T.concrete_black,  { hardness: 1.8, toolType: 'pickaxe', minTier: 1 });
regBlock(213,'Terracotta',       'construction', T.terracotta,      { hardness: 1.25, toolType: 'pickaxe', minTier: 1 });
regBlock(214,'Red Stained Glass','construction', T.glass_red,       { transparent: true, hardness: 0.3, dropId: 0, sound: 'glass' });
regBlock(215,'Blue Stained Glass','construction',T.glass_blue,      { transparent: true, hardness: 0.3, dropId: 0, sound: 'glass' });
regBlock(216,'Lime Stained Glass','construction',T.glass_lime,      { transparent: true, hardness: 0.3, dropId: 0, sound: 'glass' });
regBlock(217,'Cyan Stained Glass','construction',T.glass_cyan,      { transparent: true, hardness: 0.3, dropId: 0, sound: 'glass' });
regBlock(218,'Purple Stained Glass','construction',T.glass_purple,  { transparent: true, hardness: 0.3, dropId: 0, sound: 'glass' });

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

// =========================================================================
// BEDROCK 1.8.0 EXPANSION ITEMS (256+ — non-block items, never stored in chunk)
// =========================================================================
// Golden Tools, Hoes, Iconic 1.8.0 Gear (Trident, Elytra, Shield, Fishing Rod, Flint & Steel, Buckets)
regItem(256, 'Golden Pickaxe',    'equipment', T.gold_pick,       { stackSize: 1, toolType: 'pickaxe', tier: 2, speed: 10.0, damage: 2 });
regItem(257, 'Golden Axe',        'equipment', T.gold_axe,        { stackSize: 1, toolType: 'axe',     tier: 2, speed: 10.0, damage: 3 });
regItem(258, 'Golden Shovel',     'equipment', T.gold_shovel,     { stackSize: 1, toolType: 'shovel',  tier: 2, speed: 10.0, damage: 1 });
regItem(259, 'Golden Sword',      'equipment', T.gold_sword,      { stackSize: 1, toolType: 'sword',   tier: 2, speed: 1.5, damage: 4 });
regItem(260, 'Wooden Hoe',        'equipment', T.wood_hoe,        { stackSize: 1, specialUse: 'hoe' });
regItem(261, 'Stone Hoe',         'equipment', T.stone_hoe,       { stackSize: 1, specialUse: 'hoe' });
regItem(262, 'Iron Hoe',          'equipment', T.iron_hoe,        { stackSize: 1, specialUse: 'hoe' });
regItem(263, 'Diamond Hoe',       'equipment', T.diamond_hoe,     { stackSize: 1, specialUse: 'hoe' });

regItem(264, 'Trident',           'equipment', T.item_trident,    { stackSize: 1, toolType: 'trident', tier: 4, damage: 9, projectile: 'trident' });
regItem(265, 'Elytra',            'equipment', T.item_elytra,     { stackSize: 1, armorSlot: 'chest', armorPts: 1, specialUse: 'elytra' });
regItem(266, 'Shield',            'equipment', T.item_shield,     { stackSize: 1, armorPts: 2 });
regItem(267, 'Oak Boat',          'items',     T.item_boat,       { stackSize: 1, specialUse: 'boat' });
regItem(268, 'Fishing Rod',       'equipment', T.item_fishing_rod,{ stackSize: 1, specialUse: 'fishing' });
regItem(269, 'Flint and Steel',   'equipment', T.item_flint_steel,{ stackSize: 1, specialUse: 'flint_steel' });
regItem(270, 'Water Bucket',      'items',     T.item_water_bucket,{ stackSize: 1, specialUse: 'water_bucket' });
regItem(271, 'Lava Bucket',       'items',     T.item_lava_bucket,{ stackSize: 1, specialUse: 'lava_bucket' });
regItem(272, 'Milk Bucket',       'items',     T.item_milk_bucket,{ stackSize: 1, specialUse: 'milk' });
regItem(273, 'Arrow',             'equipment', T.item_arrow,      { stackSize: 64, projectile: 'arrow' });
regItem(274, 'Snowball',          'items',     T.item_snowball,   { stackSize: 16, projectile: 'snowball' });
regItem(275, 'Ender Pearl',       'items',     T.item_ender_pearl,{ stackSize: 16, projectile: 'pearl' });
regItem(276, 'Eye of Ender',      'items',     T.item_eye_ender,  { stackSize: 64, specialUse: 'eye_ender' });
regItem(277, 'Firework Rocket',   'items',     T.item_firework,   { stackSize: 64, projectile: 'firework' });

// Leather, Chainmail, Golden Armor & Update Aquatic Turtle Shell!
regItem(278, 'Turtle Shell',      'equipment', T.item_turtle_shell,{ stackSize: 1, armorSlot: 'head', armorPts: 2 });
regItem(279, 'Leather Cap',       'equipment', T.leather_helmet,  { stackSize: 1, armorSlot: 'head',  armorPts: 1 });
regItem(280, 'Leather Tunic',     'equipment', T.leather_chest,   { stackSize: 1, armorSlot: 'chest', armorPts: 3 });
regItem(281, 'Leather Pants',     'equipment', T.leather_legs,    { stackSize: 1, armorSlot: 'legs',  armorPts: 2 });
regItem(282, 'Leather Boots',     'equipment', T.leather_boots,   { stackSize: 1, armorSlot: 'feet',  armorPts: 1 });
regItem(283, 'Chainmail Helmet',  'equipment', T.chain_helmet,    { stackSize: 1, armorSlot: 'head',  armorPts: 2 });
regItem(284, 'Chainmail Chestplate','equipment',T.chain_chest,    { stackSize: 1, armorSlot: 'chest', armorPts: 5 });
regItem(285, 'Chainmail Leggings','equipment', T.chain_legs,      { stackSize: 1, armorSlot: 'legs',  armorPts: 4 });
regItem(286, 'Chainmail Boots',   'equipment', T.chain_boots,     { stackSize: 1, armorSlot: 'feet',  armorPts: 1 });
regItem(287, 'Golden Helmet',     'equipment', T.gold_helmet,     { stackSize: 1, armorSlot: 'head',  armorPts: 2 });
regItem(288, 'Golden Chestplate', 'equipment', T.gold_chest,      { stackSize: 1, armorSlot: 'chest', armorPts: 5 });
regItem(289, 'Golden Leggings',   'equipment', T.gold_legs,       { stackSize: 1, armorSlot: 'legs',  armorPts: 3 });
regItem(290, 'Golden Boots',      'equipment', T.gold_boots,      { stackSize: 1, armorSlot: 'feet',  armorPts: 1 });

// Food & Materials
regItem(291, 'Golden Apple',      'items',     T.item_golden_apple,{ food: 6, potion: { effect: 'regeneration', dur: 10, amp: 2 } });
regItem(292, 'Raw Cod',           'items',     T.item_cod,        { food: 2 });
regItem(293, 'Cooked Cod',        'items',     T.item_cod,        { food: 5 });
regItem(294, 'Carrot',            'items',     T.item_carrot,     { food: 3 });
regItem(295, 'Emerald',           'items',     T.item_emerald);
regItem(296, 'Redstone',          'items',     T.item_redstone);
regItem(297, 'Lapis Lazuli',      'items',     T.item_lapis);
regItem(298, 'Nether Quartz',     'items',     T.item_quartz);
regItem(299, 'Blaze Rod',         'items',     T.item_blaze_rod);
regItem(300, 'Heart of the Sea',  'items',     T.item_heart_sea);
regItem(301, 'Nautilus Shell',    'items',     T.item_nautilus);
regItem(302, 'Nether Star',       'items',     T.item_nether_star);
regItem(303, 'Bone Meal',         'items',     T.item_bone_meal,  { specialUse: 'bone_meal' });
regItem(304, 'Slimeball',         'items',     T.item_slimeball);
regItem(305, 'Phantom Membrane',  'items',     T.item_phantom_mem);
regItem(306, 'Scute',             'items',     T.item_scute);
regItem(307, 'Prismarine Shard',  'items',     T.item_prismarine_shard);
regItem(308, 'Book',              'items',     T.item_book);
regItem(309, 'Music Disc (Cat)',  'items',     T.item_disc,       { stackSize: 1 });

// Drinkable Bedrock Potions!
regItem(310, 'Water Bottle',             'items', T.potion_water,       { stackSize: 1, food: 1 });
regItem(311, 'Potion of Swiftness',      'items', T.potion_speed,       { stackSize: 1, potion: { effect: 'speed', dur: 180, amp: 1 } });
regItem(312, 'Potion of Healing',        'items', T.potion_heal,        { stackSize: 1, potion: { effect: 'healing', dur: 1, amp: 2 } });
regItem(313, 'Potion of Strength',       'items', T.potion_strength,    { stackSize: 1, potion: { effect: 'strength', dur: 180, amp: 1 } });
regItem(314, 'Potion of Fire Resistance','items', T.potion_fire,        { stackSize: 1, potion: { effect: 'fire_resistance', dur: 180, amp: 1 } });
regItem(315, 'Potion of Water Breathing','items', T.potion_water_breath,{ stackSize: 1, potion: { effect: 'water_breathing', dur: 180, amp: 1 } });
regItem(316, 'Potion of Night Vision',   'items', T.potion_night,       { stackSize: 1, potion: { effect: 'night_vision', dur: 180, amp: 1 } });
regItem(317, 'Potion of Regeneration',   'items', T.potion_regen,       { stackSize: 1, potion: { effect: 'regeneration', dur: 45, amp: 1 } });
regItem(318, 'Potion of Slow Falling',   'items', T.potion_slowfall,    { stackSize: 1, potion: { effect: 'slow_falling', dur: 90, amp: 1 } });

// Lookup helper for /give and /setblock commands
export function findItemByQuery(query) {
  const q = String(query || '').toLowerCase().replace(/^minecraft:/, '').replace(/_/g, ' ').trim();
  const num = Number(q);
  if (Number.isInteger(num) && ITEMS[num]) return ITEMS[num];
  return ITEM_LIST.find((it) => it.name.toLowerCase() === q)
    || ITEM_LIST.find((it) => it.name.toLowerCase().includes(q))
    || null;
}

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
