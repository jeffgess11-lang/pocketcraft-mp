import * as THREE from 'three';
import { ITEMS } from './blocks.js';
import { sound } from './audio.js';

function makeFaceTex(bg, drawFn) {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 8;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 8, 8);
  if (drawFn) drawFn(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MOB_FACES = {
  pig: makeFaceTex('#f4a6b5', (c) => { c.fillStyle='#fff'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillStyle='#e5869a'; c.fillRect(2,5,4,2); }),
  cow: makeFaceTex('#4b382a', (c) => { c.fillStyle='#e5e5e5'; c.fillRect(1,0,2,2); c.fillRect(5,5,2,2); c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillStyle='#9ca3af'; c.fillRect(2,5,4,2); }),
  sheep: makeFaceTex('#d6b89c', (c) => { c.fillStyle='#f3f4f6'; c.fillRect(0,0,8,2); c.fillStyle='#111'; c.fillRect(2,3,1,1); c.fillRect(5,3,1,1); c.fillStyle='#f4a6b5'; c.fillRect(3,5,2,2); }),
  chicken: makeFaceTex('#f9fafb', (c) => { c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillStyle='#f59e0b'; c.fillRect(2,4,4,2); c.fillStyle='#dc2626'; c.fillRect(3,6,2,2); }),
  rabbit: makeFaceTex('#c4a484', (c) => { c.fillStyle='#111'; c.fillRect(2,3,1,1); c.fillRect(5,3,1,1); c.fillStyle='#f472b6'; c.fillRect(3,5,2,1); }),
  horse: makeFaceTex('#7c4a26', (c) => { c.fillStyle='#fff'; c.fillRect(3,1,2,4); c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); }),
  llama: makeFaceTex('#e5d5b5', (c) => { c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillStyle='#a68a64'; c.fillRect(2,5,4,2); }),
  panda: makeFaceTex('#f8fafc', (c) => { c.fillStyle='#18181b'; c.fillRect(0,0,2,2); c.fillRect(6,0,2,2); c.fillRect(1,3,2,2); c.fillRect(5,3,2,2); c.fillRect(3,5,2,1); c.fillStyle='#fff'; c.fillRect(2,3,1,1); c.fillRect(5,3,1,1); }),
  cat: makeFaceTex('#f59e0b', (c) => { c.fillStyle='#22c55e'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillStyle='#111'; c.fillRect(2,3,1,1); c.fillRect(5,3,1,1); c.fillStyle='#fda4af'; c.fillRect(3,5,2,1); }),
  wolf: makeFaceTex('#d4d4d8', (c) => { c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillStyle='#52525b'; c.fillRect(2,5,4,2); }),
  polar_bear: makeFaceTex('#f1f5f9', (c) => { c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillRect(3,5,2,1); }),
  turtle: makeFaceTex('#22c55e', (c) => { c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillStyle='#15803d'; c.fillRect(2,5,4,1); }),
  dolphin: makeFaceTex('#94a3b8', (c) => { c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillStyle='#e2e8f0'; c.fillRect(0,6,8,2); }),
  cod: makeFaceTex('#b8a484', (c) => { c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); }),
  salmon: makeFaceTex('#b94a48', (c) => { c.fillStyle='#22c55e'; c.fillRect(0,0,8,2); c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); }),
  tropical_fish: makeFaceTex('#f97316', (c) => { c.fillStyle='#ffffff'; c.fillRect(3,0,2,8); c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); }),
  squid: makeFaceTex('#1e3a5f', (c) => { c.fillStyle='#fff'; c.fillRect(1,3,2,2); c.fillRect(5,3,2,2); c.fillStyle='#111'; c.fillRect(2,4,1,1); c.fillRect(5,4,1,1); }),
  villager: makeFaceTex('#c8926e', (c) => { c.fillStyle='#5c3c24'; c.fillRect(1,2,6,1); c.fillStyle='#22c55e'; c.fillRect(2,3,1,1); c.fillRect(5,3,1,1); c.fillStyle='#b37a57'; c.fillRect(3,4,2,3); }),
  iron_golem: makeFaceTex('#d4d4d8', (c) => { c.fillStyle='#dc2626'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); c.fillStyle='#a1a1aa'; c.fillRect(3,4,2,3); }),
  snow_golem: makeFaceTex('#ea580c', (c) => { c.fillStyle='#111'; c.fillRect(1,3,2,2); c.fillRect(5,3,2,2); c.fillRect(2,6,4,1); }),
  zombie: makeFaceTex('#4c7c3c', (c) => { c.fillStyle='#182b12'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillRect(2,6,4,1); }),
  husk: makeFaceTex('#b89c6a', (c) => { c.fillStyle='#3b2f1c'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillRect(2,6,4,1); }),
  drowned: makeFaceTex('#3f8f82', (c) => { c.fillStyle='#67e8f9'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillStyle='#1f4e48'; c.fillRect(2,6,4,1); }),
  skeleton: makeFaceTex('#d4d4d8', (c) => { c.fillStyle='#27272a'; c.fillRect(1,3,2,2); c.fillRect(5,3,2,2); c.fillRect(1,6,6,1); }),
  stray: makeFaceTex('#cbd5e1', (c) => { c.fillStyle='#38bdf8'; c.fillRect(1,3,2,2); c.fillRect(5,3,2,2); c.fillStyle='#475569'; c.fillRect(1,6,6,1); }),
  wither_skeleton: makeFaceTex('#27272a', (c) => { c.fillStyle='#52525b'; c.fillRect(1,3,2,2); c.fillRect(5,3,2,2); c.fillRect(1,6,6,1); }),
  zombie_pigman: makeFaceTex('#f4a6b5', (c) => { c.fillStyle='#4c7c3c'; c.fillRect(4,0,4,5); c.fillStyle='#111'; c.fillRect(1,3,1,1); c.fillRect(6,3,1,1); }),
  creeper: makeFaceTex('#4ea83b', (c) => { c.fillStyle='#111'; c.fillRect(1,2,2,2); c.fillRect(5,2,2,2); c.fillRect(3,4,2,2); c.fillRect(2,5,4,2); }),
  spider: makeFaceTex('#2a2526', (c) => { c.fillStyle='#ef4444'; c.fillRect(1,2,2,1); c.fillRect(5,2,2,1); c.fillRect(2,4,1,1); c.fillRect(5,4,1,1); }),
  enderman: makeFaceTex('#141418', (c) => { c.fillStyle='#d946ef'; c.fillRect(1,4,2,1); c.fillRect(5,4,2,1); }),
  witch: makeFaceTex('#c8926e', (c) => { c.fillStyle='#3b0764'; c.fillRect(0,0,8,2); c.fillStyle='#7e22ce'; c.fillRect(2,3,1,1); c.fillRect(5,3,1,1); }),
  slime: makeFaceTex('#65a30d', (c) => { c.fillStyle='#14532d'; c.fillRect(1,2,2,2); c.fillRect(5,2,2,2); c.fillRect(3,5,2,1); }),
  phantom: makeFaceTex('#3b4e7a', (c) => { c.fillStyle='#4ade80'; c.fillRect(1,3,2,2); c.fillRect(5,3,2,2); }),
  blaze: makeFaceTex('#f59e0b', (c) => { c.fillStyle='#fef08a'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillStyle='#7c2d12'; c.fillRect(2,6,4,1); }),
  ghast: makeFaceTex('#f8fafc', (c) => { c.fillStyle='#3f3f46'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillRect(3,5,2,2); }),
  guardian: makeFaceTex('#2dd4bf', (c) => { c.fillStyle='#f8fafc'; c.fillRect(2,2,4,4); c.fillStyle='#dc2626'; c.fillRect(3,3,2,2); }),
  ender_dragon: makeFaceTex('#18181b', (c) => { c.fillStyle='#d946ef'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillStyle='#f5d0fe'; c.fillRect(2,3,1,1); c.fillRect(5,3,1,1); }),
  wither: makeFaceTex('#18181b', (c) => { c.fillStyle='#e5e7eb'; c.fillRect(1,3,2,1); c.fillRect(5,3,2,1); c.fillRect(2,5,4,1); })
};

export const MOB_SPECS = {
  // Passive Land & 1.8.0 Mobs
  pig:          { hostile: false, hp: 10, speed: 1.7, drop: 131, bodyCol: 0xf4a6b5, h: 0.9,  r: 0.42, shape: 'quad' },
  cow:          { hostile: false, hp: 10, speed: 1.5, drop: 133, bodyCol: 0x4b382a, h: 1.35, r: 0.45, shape: 'quad' },
  sheep:        { hostile: false, hp: 8,  speed: 1.6, drop: 47,  bodyCol: 0xededed, h: 1.25, r: 0.45, shape: 'quad' },
  chicken:      { hostile: false, hp: 4,  speed: 2.1, drop: 131, bodyCol: 0xfafafa, h: 0.72, r: 0.28, shape: 'bird' },
  rabbit:       { hostile: false, hp: 3,  speed: 2.8, drop: 131, bodyCol: 0xc4a484, h: 0.52, r: 0.26, shape: 'bird' },
  horse:        { hostile: false, hp: 22, speed: 3.4, drop: 133, bodyCol: 0x7c4a26, h: 1.60, r: 0.55, shape: 'quad' },
  llama:        { hostile: false, hp: 18, speed: 2.0, drop: 47,  bodyCol: 0xe5d5b5, h: 1.80, r: 0.48, shape: 'quad' },
  panda:        { hostile: false, hp: 20, speed: 1.5, drop: 184, bodyCol: 0xf8fafc, h: 1.25, r: 0.55, shape: 'quad' }, // 1.8.0!
  cat:          { hostile: false, hp: 10, speed: 2.6, drop: 121, bodyCol: 0xf59e0b, h: 0.65, r: 0.30, shape: 'quad' }, // 1.8.0!
  wolf:         { hostile: false, hp: 12, speed: 2.6, drop: 128, bodyCol: 0xd4d4d8, h: 0.85, r: 0.36, shape: 'quad' },
  polar_bear:   { hostile: false, hp: 30, speed: 1.9, drop: 292, bodyCol: 0xf1f5f9, h: 1.40, r: 0.58, shape: 'quad' },
  villager:     { hostile: false, hp: 20, speed: 1.5, drop: 295, bodyCol: 0x7c4a26, h: 1.85, r: 0.35, shape: 'human', interactive: 'trade' },
  iron_golem:   { hostile: false, hp: 80, speed: 1.5, drop: 123, bodyCol: 0xd4d4d8, h: 2.60, r: 0.65, shape: 'golem' },
  snow_golem:   { hostile: false, hp: 8,  speed: 1.6, drop: 274, bodyCol: 0xf8fafc, h: 1.85, r: 0.35, shape: 'human' },
  // Update Aquatic Mobs (Swim!)
  turtle:       { hostile: false, hp: 24, speed: 1.3, drop: 306, bodyCol: 0x15803d, h: 0.45, r: 0.52, shape: 'fish', aquatic: true },
  dolphin:      { hostile: false, hp: 10, speed: 4.0, drop: 292, bodyCol: 0x94a3b8, h: 0.65, r: 0.48, shape: 'fish', aquatic: true, grace: true },
  cod:          { hostile: false, hp: 3,  speed: 2.4, drop: 292, bodyCol: 0xb8a484, h: 0.35, r: 0.25, shape: 'fish', aquatic: true },
  salmon:       { hostile: false, hp: 3,  speed: 2.6, drop: 292, bodyCol: 0xb94a48, h: 0.38, r: 0.28, shape: 'fish', aquatic: true },
  tropical_fish:{ hostile: false, hp: 3,  speed: 2.3, drop: 292, bodyCol: 0xf97316, h: 0.32, r: 0.22, shape: 'fish', aquatic: true },
  squid:        { hostile: false, hp: 10, speed: 1.8, drop: 297, bodyCol: 0x1e3a5f, h: 0.78, r: 0.38, shape: 'fish', aquatic: true },
  // Hostile Overworld, Aquatic & Nether Mobs
  zombie:       { hostile: true, hp: 20, speed: 2.3, drop: 127, bodyCol: 0x3b8280, h: 1.85, r: 0.35, dmg: 3, burnDay: true, shape: 'human' },
  husk:         { hostile: true, hp: 20, speed: 2.3, drop: 127, bodyCol: 0xb89c6a, h: 1.85, r: 0.35, dmg: 3, shape: 'human' },
  drowned:      { hostile: true, hp: 20, speed: 2.4, drop: 301, bodyCol: 0x2d6a62, h: 1.85, r: 0.35, dmg: 4, aquatic: true, shape: 'human' },
  skeleton:     { hostile: true, hp: 20, speed: 2.2, drop: 128, bodyCol: 0xd4d4d8, h: 1.85, r: 0.35, dmg: 3, burnDay: true, shape: 'human' },
  stray:        { hostile: true, hp: 20, speed: 2.2, drop: 273, bodyCol: 0x64748b, h: 1.85, r: 0.35, dmg: 3, burnDay: true, shape: 'human' },
  wither_skeleton:{ hostile: true, hp: 24, speed: 2.6, drop: 122, bodyCol: 0x27272a, h: 2.3, r: 0.38, dmg: 5, shape: 'human' },
  zombie_pigman:{ hostile: false, hp: 20, speed: 2.4, drop: 124, bodyCol: 0x9c6b74, h: 1.85, r: 0.35, dmg: 4, shape: 'human' },
  creeper:      { hostile: true, hp: 20, speed: 2.1, drop: 129, bodyCol: 0x4ea83b, h: 1.68, r: 0.35, dmg: 8, creeper: true, shape: 'creeper' },
  spider:       { hostile: true, hp: 16, speed: 3.0, drop: 129, bodyCol: 0x2a2526, h: 0.85, r: 0.55, dmg: 2, shape: 'spider' },
  enderman:     { hostile: true, hp: 40, speed: 3.1, drop: 275, bodyCol: 0x16161a, h: 2.75, r: 0.35, dmg: 5, shape: 'tall' },
  witch:        { hostile: true, hp: 26, speed: 2.1, drop: 312, bodyCol: 0x4c1d95, h: 1.90, r: 0.35, dmg: 4, shape: 'human' },
  slime:        { hostile: true, hp: 14, speed: 2.0, drop: 304, bodyCol: 0x65a30d, h: 1.05, r: 0.52, dmg: 2, shape: 'slime' },
  phantom:      { hostile: true, hp: 20, speed: 4.5, drop: 305, bodyCol: 0x3b4e7a, h: 0.70, r: 0.55, dmg: 3, flying: true, burnDay: true, shape: 'flyer' },
  blaze:        { hostile: true, hp: 20, speed: 2.6, drop: 299, bodyCol: 0xf59e0b, h: 1.60, r: 0.40, dmg: 5, flying: true, shape: 'flyer' },
  ghast:        { hostile: true, hp: 16, speed: 1.8, drop: 129, bodyCol: 0xf8fafc, h: 2.60, r: 1.20, dmg: 6, flying: true, shape: 'slime' },
  guardian:     { hostile: true, hp: 30, speed: 2.8, drop: 307, bodyCol: 0x2dd4bf, h: 0.90, r: 0.50, dmg: 4, aquatic: true, shape: 'fish' },
  // Bosses!
  ender_dragon: { hostile: true, boss: true, title: 'Ender Dragon', hp: 160, speed: 7.5, drop: 204, bodyCol: 0x18181b, h: 2.8, r: 1.8, dmg: 7, flying: true, shape: 'dragon' },
  wither:       { hostile: true, boss: true, title: 'Wither',       hp: 150, speed: 4.5, drop: 302, bodyCol: 0x18181b, h: 2.6, r: 1.0, dmg: 7, flying: true, shape: 'wither' }
};

function part(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

const contactShadowMat = (function () {
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  g.addColorStop(0, 'rgba(0,0,0,0.48)'); g.addColorStop(0.65, 'rgba(0,0,0,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
})();
const contactShadowGeo = new THREE.PlaneGeometry(1, 1);

function buildMobModel(type) {
  const spec = MOB_SPECS[type];
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: spec.bodyCol });
  const legMat = new THREE.MeshLambertMaterial({ color: type === 'panda' ? 0x18181b : (type === 'zombie' ? 0x3b3f7a : spec.bodyCol) });
  const faceTex = MOB_FACES[type] || MOB_FACES.zombie;
  const faceMat = new THREE.MeshLambertMaterial({ map: faceTex });
  const headMats = [bodyMat, bodyMat, bodyMat, bodyMat, faceMat, bodyMat];
  const limbs = [];
  let head;

  if (spec.shape === 'quad') {
    const scale = spec.h / 1.25;
    const bh = 0.56 * scale, bl = 0.96 * scale, legH = 0.48 * scale;
    root.add(part(0.58 * scale, bh, bl, bodyMat, 0, legH + bh / 2, 0));
    head = part(0.46 * scale, 0.46 * scale, 0.46 * scale, headMats, 0, legH + bh * 0.78, bl / 2 + 0.18 * scale);
    root.add(head);
    const lx = 0.19 * scale, lz = bl / 2 - 0.16 * scale;
    for (const [sx, sz] of [[-lx, lz], [lx, lz], [-lx, -lz], [lx, -lz]]) {
      const g = new THREE.Group(); g.position.set(sx, legH, sz);
      g.add(part(0.18 * scale, legH, 0.18 * scale, legMat, 0, -legH / 2, 0));
      root.add(g); limbs.push(g);
    }
  } else if (spec.shape === 'fish') {
    const s = spec.r * 1.8;
    root.add(part(s * 0.7, s * 0.65, s * 1.4, bodyMat, 0, s * 0.4, 0));
    head = part(s * 0.6, s * 0.55, s * 0.5, headMats, 0, s * 0.42, s * 0.8);
    root.add(head);
    const tail = new THREE.Group(); tail.position.set(0, s * 0.4, -s * 0.72);
    tail.add(part(s * 0.14, s * 0.55, s * 0.55, legMat, 0, 0, -s * 0.25));
    root.add(tail); limbs.push(tail);
  } else if (spec.shape === 'flyer' || spec.shape === 'dragon') {
    const sc = spec.shape === 'dragon' ? 2.4 : 0.85;
    root.add(part(0.6 * sc, 0.45 * sc, 1.5 * sc, bodyMat, 0, 0.6 * sc, 0));
    head = part(0.55 * sc, 0.45 * sc, 0.7 * sc, headMats, 0, 0.7 * sc, 1.0 * sc);
    root.add(head);
    for (const side of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(side * 0.32 * sc, 0.72 * sc, 0.1 * sc);
      w.add(part(1.8 * sc, 0.08 * sc, 0.9 * sc, legMat, side * 0.9 * sc, 0, 0));
      root.add(w); limbs.push(w);
    }
  } else if (spec.shape === 'wither') {
    root.add(part(0.45, 1.35, 0.3, bodyMat, 0, 1.1, 0));
    root.add(part(1.5, 0.28, 0.28, bodyMat, 0, 1.75, 0));
    head = part(0.52, 0.52, 0.52, headMats, 0, 2.15, 0);
    root.add(head, part(0.42, 0.42, 0.42, headMats, -0.7, 2.02, 0), part(0.42, 0.42, 0.42, headMats, 0.7, 2.02, 0));
  } else if (spec.shape === 'slime') {
    const s = spec.h;
    head = part(s, s, s, headMats, 0, s / 2, 0);
    root.add(head);
  } else if (spec.shape === 'bird') {
    root.add(part(0.36, 0.34, 0.44, bodyMat, 0, 0.40, 0));
    head = part(0.26, 0.28, 0.26, headMats, 0, 0.62, 0.22);
    root.add(head);
  } else if (spec.shape === 'spider') {
    root.add(part(0.65, 0.42, 0.78, bodyMat, 0, 0.42, -0.25));
    head = part(0.46, 0.42, 0.46, headMats, 0, 0.40, 0.35);
    root.add(head);
    for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(side * 0.32, 0.36, -0.28 + i * 0.22);
      const leg = part(0.72, 0.1, 0.1, legMat, side * 0.32, -0.14, 0); leg.rotation.z = side * -0.45;
      g.add(leg); root.add(g); limbs.push(g);
    }
  } else if (spec.shape === 'creeper') {
    root.add(part(0.44, 0.78, 0.28, bodyMat, 0, 0.76, 0));
    head = part(0.48, 0.48, 0.48, headMats, 0, 1.38, 0); root.add(head);
    for (const [sx, sz] of [[-0.14,0.16],[0.14,0.16],[-0.14,-0.16],[0.14,-0.16]]) {
      const g = new THREE.Group(); g.position.set(sx, 0.38, sz); g.add(part(0.2, 0.38, 0.2, legMat, 0, -0.19, 0)); root.add(g); limbs.push(g);
    }
  } else {
    // Humanoid / Tall Enderman / Iron Golem
    const sc = spec.shape === 'golem' ? 1.4 : 1.0;
    const legH = spec.shape === 'tall' ? 1.4 : 0.68 * sc;
    const torsoH = (spec.shape === 'tall' ? 0.76 : 0.66) * sc;
    const w = (type === 'skeleton' || type === 'stray') ? 0.12 : (spec.shape === 'tall' ? 0.14 : 0.21 * sc);
    root.add(part(0.48 * sc, torsoH, 0.26 * sc, bodyMat, 0, legH + torsoH / 2, 0));
    head = part(0.46 * sc, 0.46 * sc, 0.46 * sc, headMats, 0, legH + torsoH + 0.24 * sc, 0);
    root.add(head);
    for (const sx of [-0.13 * sc, 0.13 * sc]) {
      const g = new THREE.Group(); g.position.set(sx, legH, 0); g.add(part(w, legH, w, legMat, 0, -legH / 2, 0)); root.add(g); limbs.push(g);
    }
    for (const sx of [-0.34 * sc, 0.34 * sc]) {
      const g = new THREE.Group(); g.position.set(sx, legH + torsoH - 0.06, 0); g.add(part(w, spec.shape === 'tall' ? 1.3 : 0.62 * sc, w, bodyMat, 0, -0.28 * sc, 0));
      if (type === 'zombie' || type === 'husk' || type === 'drowned' || type === 'skeleton') g.rotation.x = -Math.PI / 2.2;
      root.add(g); limbs.push(g);
    }
  }

  if (!spec.flying && !spec.aquatic) {
    const sh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    sh.rotation.x = -Math.PI / 2; sh.scale.set(spec.r * 2.35, spec.r * 2.35, 1); sh.position.y = 0.03;
    root.add(sh);
  }
  return { root, head, limbs, materials: [bodyMat, legMat, faceMat] };
}

export class EntityManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.mobs = [];
    this.drops = [];
    this.projectiles = [];
    this.spawnTimer = 2.0;
    this.maxMobs = 18;
    this.dropGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    this.projGeo = new THREE.BoxGeometry(0.16, 0.16, 0.55);
  }

  clear() {
    for (const m of this.mobs) this._disposeMob(m);
    this.mobs.length = 0;
    for (const d of this.drops) { this.scene.remove(d.mesh); d.mesh.material.dispose(); }
    this.drops.length = 0;
    for (const p of this.projectiles) { this.scene.remove(p.mesh); p.mesh.material.dispose(); }
    this.projectiles.length = 0;
  }

  _disposeMob(m) {
    this.scene.remove(m.model.root);
    m.model.root.traverse((o) => { if (o.geometry && o.geometry !== contactShadowGeo) o.geometry.dispose(); });
    m.model.materials.forEach((mat) => mat.dispose());
  }

  spawnMob(type, x, y, z) {
    const key = String(type || '').toLowerCase().replace(/\s+/g, '_');
    const spec = MOB_SPECS[key];
    if (!spec) return null;
    const model = buildMobModel(key);
    model.root.position.set(x, y, z);
    this.scene.add(model.root);
    const mob = {
      type: key, spec, model, x, y, z, vx: 0, vy: 0, vz: 0,
      yaw: Math.random() * Math.PI * 2, hp: spec.hp, maxHp: spec.hp,
      hurtFlash: 0, aiTimer: 1 + Math.random() * 3, soundTimer: 4 + Math.random() * 9,
      attackCd: 0, fuse: 0, walkPhase: 0, fleeTimer: 0
    };
    this.mobs.push(mob);
    return mob;
  }

  spawnProjectile(kind, x, y, z, vx, vy, vz, opts = {}) {
    const col = kind === 'trident' ? 0x2dd4bf : kind === 'pearl' ? 0x14b8a6 : kind === 'snowball' ? 0xffffff : kind === 'firework' ? 0xef4444 : 0xd6b89c;
    const mesh = new THREE.Mesh(this.projGeo, new THREE.MeshBasicMaterial({ color: col }));
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.projectiles.push({ kind, mesh, x, y, z, vx, vy, vz, age: 0, damage: opts.damage || 6, loyalty: opts.loyalty || 0 });
  }

  spawnDrop(itemId, count, x, y, z) {
    if (!itemId || !ITEMS[itemId] || count <= 0) return;
    if (this.drops.length > 48) { const old = this.drops.shift(); this.scene.remove(old.mesh); old.mesh.material.dispose(); }
    const mesh = new THREE.Mesh(this.dropGeo, new THREE.MeshLambertMaterial({ color: 0xd4d4d8 }));
    mesh.position.set(x, y + 0.35, z);
    this.scene.add(mesh);
    this.drops.push({ id: itemId, count, mesh, x, y: y + 0.35, z, vx: (Math.random() - 0.5) * 2.2, vy: 3.2, vz: (Math.random() - 0.5) * 2.2, age: 0 });
  }

  getActiveBoss() {
    return this.mobs.find((m) => m.spec.boss) || null;
  }

  findInteractMob(px, py, pz, dx, dy, dz) {
    for (const m of this.mobs) {
      if (!m.spec.interactive) continue;
      const vx = m.x - px, vy = (m.y + m.spec.h * 0.5) - py, vz = m.z - pz;
      const dist = Math.hypot(vx, vy, vz);
      if (dist < 4.5 && (vx * dx + vy * dy + vz * dz) / Math.max(0.01, dist) > 0.85) return m;
    }
    return null;
  }

  tryAttackMob(px, py, pz, dirX, dirY, dirZ, damage, knockMult = 1.0) {
    let best = null, bestDist = 4.4;
    for (const m of this.mobs) {
      const dx = m.x - px, dy = (m.y + m.spec.h * 0.55) - py, dz = m.z - pz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > bestDist + m.spec.r) continue;
      if ((dx * dirX + dy * dirY + dz * dirZ) / Math.max(0.01, dist) > 0.84) { best = m; bestDist = dist; }
    }
    if (!best) return false;
    return this._hitMob(best, damage, dirX * 5.2 * knockMult, dirZ * 5.2 * knockMult);
  }

  _hitMob(mob, damage, kx, kz) {
    mob.hp -= damage;
    mob.hurtFlash = 0.25;
    mob.vx = kx; mob.vy = 4.0; mob.vz = kz;
    if (!mob.spec.hostile) mob.fleeTimer = 4.0;
    sound.playHurt();
    if (mob.hp <= 0) {
      sound.playMob(mob.type);
      this.spawnDrop(mob.spec.drop, 1, mob.x, mob.y + 0.3, mob.z);
      this._disposeMob(mob);
      const idx = this.mobs.indexOf(mob);
      if (idx >= 0) this.mobs.splice(idx, 1);
      return mob.spec.boss ? 'boss_killed' : 'killed';
    }
    return 'hit';
  }

  update(dt, player, { difficulty = 'normal', gameMode = 'survival', worldTime = 1800, dimension = 'overworld', biome = 'plains', onPlayerDamage, onPickup, onExplode, onPearlLand, onEffect }) {
    const isNight = (dimension === 'overworld' && worldTime > 12500 && worldTime < 23200);

    // Ensure Ender Dragon spawns in The End!
    if (dimension === 'end' && !this.mobs.some((m) => m.type === 'ender_dragon')) {
      this.spawnMob('ender_dragon', 0, 82, -16);
    }

    // Biome & Dimension-Authentic Spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.mobs.length < this.maxMobs) {
      this.spawnTimer = 2.4;
      const ang = Math.random() * Math.PI * 2, dist = 14 + Math.random() * 18;
      const sx = Math.floor(player.x + Math.cos(ang) * dist), sz = Math.floor(player.z + Math.sin(ang) * dist);

      if (dimension === 'nether') {
        const pool = difficulty === 'peaceful' ? ['zombie_pigman'] : ['zombie_pigman', 'blaze', 'ghast', 'wither_skeleton'];
        this.spawnMob(pool[Math.floor(Math.random() * pool.length)], sx + 0.5, player.y + 2, sz + 0.5);
      } else if (dimension === 'end') {
        if (difficulty !== 'peaceful') this.spawnMob('enderman', sx + 0.5, 67, sz + 0.5);
      } else {
        // Check water vs land spawn!
        let sy = -1, inWater = false;
        for (let y = 140; y >= 45; y--) {
          const b = this.world.getBlock(sx, y, sz);
          if (b === 12) { sy = y - 1; inWater = true; break; }
          if (b !== 0 && ITEMS[b]?.solid && this.world.getBlock(sx, y + 1, sz) === 0) { sy = y + 1; break; }
        }
        if (sy > 0) {
          let pool;
          if (inWater) {
            pool = (difficulty !== 'peaceful' && isNight) ? ['drowned', 'guardian', 'squid', 'dolphin'] : ['dolphin', 'turtle', 'cod', 'salmon', 'tropical_fish', 'squid'];
          } else if (difficulty !== 'peaceful' && isNight) {
            pool = biome === 'desert' ? ['husk', 'creeper', 'spider', 'phantom']
              : (biome === 'ice_plains' || biome === 'ice_spikes') ? ['stray', 'creeper', 'phantom']
              : ['zombie', 'skeleton', 'creeper', 'spider', 'enderman', 'witch', 'slime', 'phantom'];
          } else {
            pool = biome === 'jungle' ? ['panda', 'cat', 'chicken']
              : (biome === 'ice_plains' || biome === 'ice_spikes') ? ['polar_bear', 'rabbit']
              : biome === 'savanna' ? ['horse', 'llama', 'cow']
              : ['pig', 'cow', 'sheep', 'chicken', 'rabbit', 'horse', 'wolf', 'cat', 'villager'];
          }
          const pick = pool[Math.floor(Math.random() * pool.length)];
          this.spawnMob(pick, sx + 0.5, pick === 'phantom' ? sy + 12 : sy, sz + 0.5);
        }
      }
    }

    // Update Mobs
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const dxP = player.x - m.x, dzP = player.z - m.z, distP = Math.hypot(dxP, dzP);
      if (!m.spec.boss && (distP > 58 || (difficulty === 'peaceful' && m.spec.hostile))) {
        this._disposeMob(m); this.mobs.splice(i, 1); continue;
      }

      // Dolphin's Grace aura when swimming near a Dolphin!
      if (m.spec.grace && distP < 8 && player.inWater && onEffect) onEffect('dolphins_grace', 5, 1);

      if (m.hurtFlash > 0) {
        m.hurtFlash = Math.max(0, m.hurtFlash - dt);
        m.model.materials.forEach((mat) => mat.emissive && mat.emissive.setHex(m.hurtFlash > 0 ? 0x661111 : 0x000000));
      }

      m.soundTimer -= dt;
      if (m.soundTimer <= 0 && distP < 18) { m.soundTimer = 7 + Math.random() * 10; sound.playMob(m.type); }

      let moveSpeed = 0;
      if (m.spec.flying) {
        // Boss / Phantom / Blaze / Ghast 3D flight AI
        if (m.type === 'ender_dragon') {
          m.walkPhase += dt * 0.65;
          m.x = Math.cos(m.walkPhase) * 20;
          m.z = Math.sin(m.walkPhase) * 20;
          m.y = 82 + Math.sin(m.walkPhase * 2) * 5;
          m.yaw = Math.atan2(-Math.sin(m.walkPhase), Math.cos(m.walkPhase));
        } else {
          m.yaw = Math.atan2(dxP, dzP);
          const targetY = player.y + (m.type === 'ghast' ? 8 : 3.5);
          m.x += Math.sin(m.yaw) * m.spec.speed * dt * (distP > 3 ? 1 : -0.4);
          m.z += Math.cos(m.yaw) * m.spec.speed * dt * (distP > 3 ? 1 : -0.4);
          m.y += (targetY - m.y) * Math.min(1, dt * 1.5);
          if (distP < 3.5 && gameMode === 'survival') {
            m.attackCd -= dt;
            if (m.attackCd <= 0 && onPlayerDamage) { m.attackCd = 1.4; onPlayerDamage(m.spec.dmg || 3, dxP, dzP); }
          }
        }
        m.model.root.position.set(m.x, m.y, m.z);
        m.model.root.rotation.y = m.yaw;
        m.walkPhase += dt * 7;
        m.model.limbs.forEach((l, idx) => { l.rotation.z = Math.sin(m.walkPhase) * (idx % 2 === 0 ? 0.55 : -0.55); });
        continue;
      }

      if (m.spec.hostile && gameMode === 'survival' && distP < 16) {
        m.yaw = Math.atan2(dxP, dzP);
        if (m.spec.creeper && distP < 3.0) {
          if (m.fuse === 0) sound.playMob('creeper_hiss');
          m.fuse += dt;
          const flash = Math.sin(m.fuse * 26) > 0;
          m.model.materials.forEach((mat) => mat.emissive && mat.emissive.setHex(flash ? 0xffffff : 0x000000));
          if (m.fuse >= 1.45) {
            sound.playMob('explode');
            if (onExplode) onExplode(m.x, m.y, m.z);
            if (distP < 5.0 && onPlayerDamage) onPlayerDamage(Math.round((5 - distP) * 2.2), dxP, dzP);
            this._disposeMob(m); this.mobs.splice(i, 1); continue;
          }
        } else {
          m.fuse = Math.max(0, m.fuse - dt);
          moveSpeed = m.spec.speed;
          m.attackCd = Math.max(0, m.attackCd - dt);
          if (distP < 1.9 && Math.abs(player.y - m.y) < 1.8 && m.attackCd <= 0) {
            m.attackCd = 1.1;
            if (onPlayerDamage) onPlayerDamage(m.spec.dmg || 2, dxP, dzP);
          }
        }
      } else if (m.fleeTimer > 0) {
        m.fleeTimer -= dt; m.yaw = Math.atan2(-dxP, -dzP); moveSpeed = m.spec.speed * 1.45;
      } else {
        m.aiTimer -= dt;
        if (m.aiTimer <= 0) { m.aiTimer = 2 + Math.random() * 3.5; m.yaw += (Math.random() - 0.5) * 2.6; m.wandering = Math.random() < 0.7; }
        if (m.wandering) moveSpeed = m.spec.speed * 0.65;
      }

      m.vx += (Math.sin(m.yaw) * moveSpeed - m.vx) * Math.min(1, dt * 8);
      m.vz += (Math.cos(m.yaw) * moveSpeed - m.vz) * Math.min(1, dt * 8);
      const inW = this.world.getBlock(Math.floor(m.x), Math.floor(m.y + 0.3), Math.floor(m.z)) === 12;
      if (m.spec.aquatic && inW) {
        m.vy = Math.sin(performance.now() * 0.002 + i) * 0.7;
      } else {
        m.vy += (inW ? 3.5 : -19.5) * dt;
        if (m.vy < -16) m.vy = -16;
      }

      const nx = m.x + m.vx * dt, nz = m.z + m.vz * dt;
      const frontB = this.world.getBlock(Math.floor(nx), Math.floor(m.y + 0.2), Math.floor(nz));
      const headB = this.world.getBlock(Math.floor(nx), Math.floor(m.y + 1.2), Math.floor(nz));
      if (frontB === 0 || !ITEMS[frontB]?.solid) { m.x = nx; m.z = nz; }
      else if (headB === 0 || !ITEMS[headB]?.solid) m.vy = 6.2;
      else m.yaw += 1.5;

      const ny = m.y + m.vy * dt;
      const footB = this.world.getBlock(Math.floor(m.x), Math.floor(ny), Math.floor(m.z));
      if (footB !== 0 && ITEMS[footB]?.solid && m.vy <= 0) {
        m.y = Math.floor(ny) + (ITEMS[footB].shape === 'slab' ? 0.5 : 1.0); m.vy = 0;
      } else {
        m.y = Math.max(1, ny);
      }

      m.model.root.position.set(m.x, m.y, m.z);
      m.model.root.rotation.y = m.yaw;
      const spd = Math.hypot(m.vx, m.vz);
      if (spd > 0.18) {
        m.walkPhase += dt * spd * 4.5;
        const sw = Math.sin(m.walkPhase) * 0.65;
        for (let li = 0; li < Math.min(4, m.model.limbs.length); li++) {
          if (m.spec.shape === 'fish') m.model.limbs[li].rotation.y = sw;
          else m.model.limbs[li].rotation.x = (li % 2 === 0) ? sw : -sw;
        }
      }
    }

    // Update 3D Projectiles (Trident, Arrow, Snowball, Ender Pearl, Firework!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.age += dt;
      if (pr.kind !== 'firework') pr.vy -= 14.5 * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      pr.mesh.lookAt(pr.x + pr.vx, pr.y + pr.vy, pr.z + pr.vz);

      // Hit mob check
      let hit = false;
      for (const m of this.mobs) {
        if (Math.hypot(m.x - pr.x, (m.y + m.spec.h * 0.5) - pr.y, m.z - pr.z) < m.spec.r + 0.55) {
          this._hitMob(m, pr.damage, pr.vx * 0.3, pr.vz * 0.3);
          hit = true; break;
        }
      }
      // Hit block check
      const b = this.world.getBlock(Math.floor(pr.x), Math.floor(pr.y), Math.floor(pr.z));
      if (!hit && b !== 0 && ITEMS[b]?.solid) hit = true;

      if (hit || pr.age > 4.5) {
        if (pr.kind === 'pearl' && onPearlLand) onPearlLand(pr.x, pr.y + 0.5, pr.z);
        if (pr.kind === 'trident' && pr.loyalty > 0 && onPickup) onPickup(264, 1);
        this.scene.remove(pr.mesh); pr.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // Update Drops
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      if (d.age > 90) { this.scene.remove(d.mesh); d.mesh.material.dispose(); this.drops.splice(i, 1); continue; }
      d.vy -= 14 * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.vx *= 0.9; d.vz *= 0.9;
      const ny = d.y + d.vy * dt;
      const below = this.world.getBlock(Math.floor(d.x), Math.floor(ny - 0.14), Math.floor(d.z));
      if (below !== 0 && ITEMS[below]?.solid && d.vy <= 0) { d.y = Math.floor(ny - 0.14) + 1.16; d.vy = 0; }
      else d.y = ny;
      d.mesh.position.set(d.x, d.y + Math.sin(d.age * 4) * 0.08, d.z);
      d.mesh.rotation.y += dt * 2.4;
      if (d.age > 0.35 && Math.hypot(player.x - d.x, (player.y + 0.8) - d.y, player.z - d.z) < 1.65) {
        if (onPickup && onPickup(d.id, d.count)) {
          sound.playPickup();
          this.scene.remove(d.mesh); d.mesh.material.dispose();
          this.drops.splice(i, 1);
        }
      }
    }
  }
}
