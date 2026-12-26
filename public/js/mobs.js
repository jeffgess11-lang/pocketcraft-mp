import * as THREE from 'three';
import { ITEMS } from './blocks.js';
import { sound } from './audio.js';

function makeFaceTex(bg, drawFn) {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 8;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 8, 8);
  drawFn(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MOB_FACES = {
  pig: makeFaceTex('#f4a6b5', (ctx) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(1, 3, 2, 1); ctx.fillRect(5, 3, 2, 1);
    ctx.fillStyle = '#111'; ctx.fillRect(1, 3, 1, 1); ctx.fillRect(6, 3, 1, 1);
    ctx.fillStyle = '#e5869a'; ctx.fillRect(2, 5, 4, 2);
    ctx.fillStyle = '#8b4553'; ctx.fillRect(2, 5, 1, 1); ctx.fillRect(5, 5, 1, 1);
  }),
  cow: makeFaceTex('#4b382a', (ctx) => {
    ctx.fillStyle = '#e5e5e5'; ctx.fillRect(1, 0, 2, 2); ctx.fillRect(5, 5, 2, 2);
    ctx.fillStyle = '#111'; ctx.fillRect(1, 3, 1, 1); ctx.fillRect(6, 3, 1, 1);
    ctx.fillStyle = '#9ca3af'; ctx.fillRect(2, 5, 4, 2);
  }),
  sheep: makeFaceTex('#d6b89c', (ctx) => {
    ctx.fillStyle = '#f3f4f6'; ctx.fillRect(0, 0, 8, 2);
    ctx.fillStyle = '#fff'; ctx.fillRect(1, 3, 2, 1); ctx.fillRect(5, 3, 2, 1);
    ctx.fillStyle = '#111'; ctx.fillRect(2, 3, 1, 1); ctx.fillRect(5, 3, 1, 1);
    ctx.fillStyle = '#f4a6b5'; ctx.fillRect(3, 5, 2, 2);
  }),
  chicken: makeFaceTex('#f9fafb', (ctx) => {
    ctx.fillStyle = '#111'; ctx.fillRect(1, 3, 1, 1); ctx.fillRect(6, 3, 1, 1);
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(2, 4, 4, 2);
    ctx.fillStyle = '#dc2626'; ctx.fillRect(3, 6, 2, 2);
  }),
  villager: makeFaceTex('#c8926e', (ctx) => {
    ctx.fillStyle = '#5c3c24'; ctx.fillRect(1, 2, 6, 1);
    ctx.fillStyle = '#fff'; ctx.fillRect(1, 3, 2, 1); ctx.fillRect(5, 3, 2, 1);
    ctx.fillStyle = '#22c55e'; ctx.fillRect(2, 3, 1, 1); ctx.fillRect(5, 3, 1, 1);
    ctx.fillStyle = '#b37a57'; ctx.fillRect(3, 4, 2, 3);
  }),
  zombie: makeFaceTex('#4c7c3c', (ctx) => {
    ctx.fillStyle = '#182b12'; ctx.fillRect(1, 3, 2, 1); ctx.fillRect(5, 3, 2, 1);
    ctx.fillStyle = '#36592b'; ctx.fillRect(3, 4, 2, 1);
    ctx.fillStyle = '#233b1b'; ctx.fillRect(2, 6, 4, 1);
  }),
  skeleton: makeFaceTex('#d4d4d8', (ctx) => {
    ctx.fillStyle = '#27272a'; ctx.fillRect(1, 3, 2, 2); ctx.fillRect(5, 3, 2, 2);
    ctx.fillStyle = '#52525b'; ctx.fillRect(3, 5, 2, 1);
    ctx.fillStyle = '#27272a'; ctx.fillRect(1, 6, 6, 1);
  }),
  creeper: makeFaceTex('#4ea83b', (ctx) => {
    ctx.fillStyle = '#3c8c2c'; ctx.fillRect(0, 0, 2, 2); ctx.fillRect(6, 1, 2, 2); ctx.fillRect(1, 6, 2, 2);
    ctx.fillStyle = '#111111';
    ctx.fillRect(1, 2, 2, 2); ctx.fillRect(5, 2, 2, 2);
    ctx.fillRect(3, 4, 2, 2); ctx.fillRect(2, 5, 4, 2);
    ctx.fillRect(2, 6, 1, 2); ctx.fillRect(5, 6, 1, 2);
  }),
  spider: makeFaceTex('#2a2526', (ctx) => {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(1, 2, 2, 1); ctx.fillRect(5, 2, 2, 1);
    ctx.fillRect(2, 4, 1, 1); ctx.fillRect(5, 4, 1, 1);
    ctx.fillRect(1, 5, 1, 1); ctx.fillRect(6, 5, 1, 1);
  }),
  enderman: makeFaceTex('#141418', (ctx) => {
    ctx.fillStyle = '#d946ef'; ctx.fillRect(1, 4, 2, 1); ctx.fillRect(5, 4, 2, 1);
    ctx.fillStyle = '#f5d0fe'; ctx.fillRect(2, 4, 1, 1); ctx.fillRect(5, 4, 1, 1);
  })
};

const MOB_SPECS = {
  pig:      { hostile: false, hp: 10, speed: 1.7, drop: 131, bodyCol: 0xf4a6b5, h: 0.9,  r: 0.42 },
  cow:      { hostile: false, hp: 10, speed: 1.5, drop: 133, bodyCol: 0x4b382a, h: 1.35, r: 0.45 },
  sheep:    { hostile: false, hp: 8,  speed: 1.6, drop: 47,  bodyCol: 0xededed, h: 1.25, r: 0.45 },
  chicken:  { hostile: false, hp: 4,  speed: 2.1, drop: 131, bodyCol: 0xfafafa, h: 0.72, r: 0.28 },
  villager: { hostile: false, hp: 20, speed: 1.5, drop: 132, bodyCol: 0x7c4a26, h: 1.85, r: 0.35 },
  zombie:   { hostile: true,  hp: 20, speed: 2.3, drop: 127, bodyCol: 0x3b8280, h: 1.85, r: 0.35, dmg: 3, burnDay: true },
  skeleton: { hostile: true,  hp: 20, speed: 2.2, drop: 128, bodyCol: 0xd4d4d8, h: 1.85, r: 0.35, dmg: 3, burnDay: true },
  creeper:  { hostile: true,  hp: 20, speed: 2.1, drop: 129, bodyCol: 0x4ea83b, h: 1.68, r: 0.35, dmg: 8, creeper: true },
  spider:   { hostile: true,  hp: 16, speed: 3.0, drop: 129, bodyCol: 0x2a2526, h: 0.85, r: 0.55, dmg: 2 },
  enderman: { hostile: true,  hp: 30, speed: 3.1, drop: 125, bodyCol: 0x16161a, h: 2.75, r: 0.35, dmg: 5 }
};

// Shared low-poly box helper for articulated models
function part(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

// Soft Contact Shadow radial texture shared by all mobs (zero shadow-map overhead!)
const contactShadowMat = (function makeContactShadowMat() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  g.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
})();
const contactShadowGeo = new THREE.PlaneGeometry(1, 1);

function buildMobModel(type) {
  const spec = MOB_SPECS[type];
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: spec.bodyCol });
  const legMat = new THREE.MeshLambertMaterial({
    color: type === 'zombie' ? 0x3b3f7a : type === 'cow' ? 0x36271d : spec.bodyCol
  });
  const headSide = new THREE.MeshLambertMaterial({ color: type === 'zombie' ? 0x4c7c3c : type === 'villager' ? 0xc8926e : spec.bodyCol });
  const faceMat = new THREE.MeshLambertMaterial({ map: MOB_FACES[type] });
  const headMats = [headSide, headSide, headSide, headSide, faceMat, headSide];

  const limbs = [];
  let head;

  if (type === 'pig' || type === 'cow' || type === 'sheep') {
    const isCow = type === 'cow', isPig = type === 'pig';
    const bh = isPig ? 0.48 : 0.62, bl = isPig ? 0.85 : 1.05, legH = isPig ? 0.34 : 0.55;
    root.add(part(isPig ? 0.54 : 0.64, bh, bl, bodyMat, 0, legH + bh / 2, 0));
    head = part(0.46, 0.46, 0.46, headMats, 0, legH + bh * 0.72, bl / 2 + 0.22);
    root.add(head);
    const lx = isPig ? 0.17 : 0.21, lz = bl / 2 - 0.16;
    for (const [sx, sz] of [[-lx, lz], [lx, lz], [-lx, -lz], [lx, -lz]]) {
      const g = new THREE.Group(); g.position.set(sx, legH, sz);
      g.add(part(0.18, legH, 0.18, legMat, 0, -legH / 2, 0));
      root.add(g); limbs.push(g);
    }
  } else if (type === 'chicken') {
    root.add(part(0.36, 0.34, 0.44, bodyMat, 0, 0.40, 0));
    head = part(0.24, 0.28, 0.24, headMats, 0, 0.62, 0.22);
    root.add(head);
    const footMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    for (const sx of [-0.1, 0.1]) {
      const g = new THREE.Group(); g.position.set(sx, 0.24, 0);
      g.add(part(0.08, 0.24, 0.08, footMat, 0, -0.12, 0));
      root.add(g); limbs.push(g);
    }
  } else if (type === 'spider') {
    root.add(part(0.65, 0.42, 0.78, bodyMat, 0, 0.42, -0.25));
    head = part(0.46, 0.42, 0.46, headMats, 0, 0.40, 0.35);
    root.add(head);
    for (let i = 0; i < 4; i++) {
      const z = -0.28 + i * 0.22;
      for (const side of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(side * 0.32, 0.36, z);
        const leg = part(0.72, 0.10, 0.10, legMat, side * 0.32, -0.14, 0);
        leg.rotation.z = side * -0.45;
        g.add(leg); root.add(g); limbs.push(g);
      }
    }
  } else if (type === 'creeper') {
    root.add(part(0.44, 0.78, 0.28, bodyMat, 0, 0.76, 0));
    head = part(0.48, 0.48, 0.48, headMats, 0, 1.38, 0);
    root.add(head);
    for (const [sx, sz] of [[-0.14, 0.16], [0.14, 0.16], [-0.14, -0.16], [0.14, -0.16]]) {
      const g = new THREE.Group(); g.position.set(sx, 0.38, sz);
      g.add(part(0.20, 0.38, 0.20, legMat, 0, -0.19, 0));
      root.add(g); limbs.push(g);
    }
  } else {
    // Humanoid: Zombie, Skeleton, Villager, Enderman
    const tall = type === 'enderman';
    const legH = tall ? 1.4 : 0.68;
    const torsoH = tall ? 0.76 : 0.66;
    const w = type === 'skeleton' ? 0.12 : (tall ? 0.14 : 0.21);
    root.add(part(0.46, torsoH, 0.24, bodyMat, 0, legH + torsoH / 2, 0));
    head = part(0.46, type === 'villager' ? 0.54 : 0.46, 0.46, headMats, 0, legH + torsoH + 0.24, 0);
    root.add(head);

    for (const sx of [-0.13, 0.13]) {
      const g = new THREE.Group(); g.position.set(sx, legH, 0);
      g.add(part(w, legH, w, legMat, 0, -legH / 2, 0));
      root.add(g); limbs.push(g);
    }
    const armMat = type === 'zombie' ? headSide : bodyMat;
    for (const sx of [-0.34, 0.34]) {
      const g = new THREE.Group(); g.position.set(sx, legH + torsoH - 0.06, 0);
      g.add(part(w, tall ? 1.3 : 0.62, w, armMat, 0, tall ? -0.62 : -0.28, 0));
      if (type === 'zombie' || type === 'skeleton') g.rotation.x = -Math.PI / 2.2;
      root.add(g); limbs.push(g);
    }
  }

  // Grounded soft Contact Shadow disc directly under mob feet
  const shadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  const sSize = spec.r * 2.35;
  shadow.scale.set(sSize, sSize, 1);
  shadow.position.y = 0.03;
  root.add(shadow);

  return { root, head, limbs, materials: [bodyMat, legMat, headSide, faceMat] };
}

// ---------------------------------------------------------------------------
// Mob & Dropped Item Manager
// ---------------------------------------------------------------------------
export class EntityManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.mobs = [];
    this.drops = [];
    this.spawnTimer = 2.0;
    this.maxMobs = 14;
    this.dropGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
  }

  clear() {
    for (const m of this.mobs) this._disposeMob(m);
    this.mobs.length = 0;
    for (const d of this.drops) {
      this.scene.remove(d.mesh);
      d.mesh.material.dispose();
    }
    this.drops.length = 0;
  }

  _disposeMob(m) {
    this.scene.remove(m.model.root);
    m.model.root.traverse((o) => { if (o.geometry && o.geometry !== contactShadowGeo) o.geometry.dispose(); });
    m.model.materials.forEach((mat) => mat.dispose());
  }

  spawnMob(type, x, y, z) {
    const spec = MOB_SPECS[type];
    if (!spec) return null;
    const model = buildMobModel(type);
    model.root.position.set(x, y, z);
    this.scene.add(model.root);
    const mob = {
      type, spec, model,
      x, y, z, vx: 0, vy: 0, vz: 0,
      yaw: Math.random() * Math.PI * 2,
      hp: spec.hp,
      hurtFlash: 0,
      aiTimer: 1 + Math.random() * 3,
      soundTimer: 4 + Math.random() * 9,
      attackCd: 0,
      fuse: 0,
      walkPhase: 0,
      fleeTimer: 0
    };
    this.mobs.push(mob);
    return mob;
  }

  spawnDrop(itemId, count, x, y, z) {
    if (!itemId || !ITEMS[itemId] || count <= 0) return;
    if (this.drops.length > 48) {
      const old = this.drops.shift();
      this.scene.remove(old.mesh);
      old.mesh.material.dispose();
    }
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const ctx = c.getContext('2d');
    ctx.fillStyle = ITEMS[itemId].isBlock ? '#c4b59c' : '#93c5fd';
    ctx.fillRect(0, 0, 16, 16);
    const mat = new THREE.MeshLambertMaterial({ color: this._dropTint(itemId) });
    const mesh = new THREE.Mesh(this.dropGeo, mat);
    mesh.position.set(x, y + 0.35, z);
    this.scene.add(mesh);
    this.drops.push({
      id: itemId, count, mesh,
      x, y: y + 0.35, z,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 3.2,
      vz: (Math.random() - 0.5) * 2.2,
      age: 0
    });
  }

  _dropTint(id) {
    const map = { 1: 0x5ca83b, 2: 0x866043, 3: 0x808080, 4: 0x6e6e6e, 5: 0xe0d4a0, 16: 0x685032, 19: 0xae8a54, 47: 0xf3f4f6, 122: 0x222222, 125: 0x22d3ee, 127: 0x6b8e23, 128: 0xf4f4f5, 129: 0x52525b, 131: 0xf472b6, 133: 0x9a3412 };
    return map[id] || 0xd4d4d8;
  }

  // Player melee hit check against mobs in crosshair reach
  tryAttackMob(px, py, pz, dirX, dirY, dirZ, damage) {
    let best = null, bestDist = 4.2;
    for (const m of this.mobs) {
      const dx = m.x - px;
      const dy = (m.y + m.spec.h * 0.55) - py;
      const dz = m.z - pz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > bestDist) continue;
      const dot = (dx * dirX + dy * dirY + dz * dirZ) / Math.max(0.01, dist);
      if (dot > 0.86) { best = m; bestDist = dist; }
    }
    if (!best) return false;

    best.hp -= damage;
    best.hurtFlash = 0.25;
    best.vx = dirX * 5.2;
    best.vy = 4.2;
    best.vz = dirZ * 5.2;
    if (!best.spec.hostile) best.fleeTimer = 4.0;
    sound.playHurt();

    if (best.hp <= 0) {
      sound.playMob(best.type);
      this.spawnDrop(best.spec.drop, 1, best.x, best.y + 0.3, best.z);
      this._disposeMob(best);
      this.mobs.splice(this.mobs.indexOf(best), 1);
      return 'killed';
    }
    return 'hit';
  }

  update(dt, player, { difficulty = 'normal', gameMode = 'survival', worldTime = 1800, onPlayerDamage, onPickup, onExplode }) {
    const isNight = (worldTime > 12500 && worldTime < 23200);

    // 1. Natural Spawning around player
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.mobs.length < this.maxMobs) {
      this.spawnTimer = 2.6;
      const ang = Math.random() * Math.PI * 2;
      const dist = 14 + Math.random() * 18;
      const sx = Math.floor(player.x + Math.cos(ang) * dist);
      const sz = Math.floor(player.z + Math.sin(ang) * dist);
      let sy = -1;
      for (let y = 110; y >= 50; y--) {
        const b = this.world.getBlock(sx, y, sz);
        if (b !== 0 && ITEMS[b] && ITEMS[b].solid && this.world.getBlock(sx, y + 1, sz) === 0 && this.world.getBlock(sx, y + 2, sz) === 0) {
          sy = y + 1; break;
        }
      }
      if (sy > 0) {
        const allowHostile = difficulty !== 'peaceful' && isNight;
        const pool = allowHostile
          ? ['zombie', 'skeleton', 'creeper', 'spider', 'enderman']
          : ['pig', 'cow', 'sheep', 'chicken', 'villager'];
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        this.spawnMob(chosen, sx + 0.5, sy, sz + 0.5);
      }
    }

    // 2. Update Mobs
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const dxP = player.x - m.x;
      const dzP = player.z - m.z;
      const distP = Math.hypot(dxP, dzP);

      // Despawn very distant mobs (or peaceful hostiles)
      if (distP > 54 || (difficulty === 'peaceful' && m.spec.hostile)) {
        this._disposeMob(m);
        this.mobs.splice(i, 1);
        continue;
      }

      // Daylight burn for Zombies & Skeletons
      if (m.spec.burnDay && !isNight && Math.random() < dt * 0.9) {
        m.hp -= 2;
        m.hurtFlash = 0.2;
        if (m.hp <= 0) {
          this.spawnDrop(m.spec.drop, 1, m.x, m.y + 0.3, m.z);
          this._disposeMob(m);
          this.mobs.splice(i, 1);
          continue;
        }
      }

      // Hurt flash tint
      if (m.hurtFlash > 0) {
        m.hurtFlash = Math.max(0, m.hurtFlash - dt);
        m.model.materials.forEach((mat) => mat.emissive && mat.emissive.setHex(m.hurtFlash > 0 ? 0x661111 : 0x000000));
      }

      // Ambient mob vocalization
      m.soundTimer -= dt;
      if (m.soundTimer <= 0 && distP < 18) {
        m.soundTimer = 7 + Math.random() * 10;
        sound.playMob(m.type);
      }

      // AI Steering
      let moveSpeed = 0;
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
            this._disposeMob(m);
            this.mobs.splice(i, 1);
            continue;
          }
        } else {
          m.fuse = Math.max(0, m.fuse - dt);
          moveSpeed = m.spec.speed;
          m.attackCd = Math.max(0, m.attackCd - dt);
          if (distP < 1.85 && Math.abs(player.y - m.y) < 1.8 && m.attackCd <= 0) {
            m.attackCd = 1.1;
            const dmgScale = difficulty === 'easy' ? 0.7 : difficulty === 'hard' ? 1.4 : 1.0;
            if (onPlayerDamage) onPlayerDamage(Math.max(1, Math.round((m.spec.dmg || 2) * dmgScale)), dxP, dzP);
          }
        }
      } else if (m.fleeTimer > 0) {
        m.fleeTimer -= dt;
        m.yaw = Math.atan2(-dxP, -dzP);
        moveSpeed = m.spec.speed * 1.45;
      } else {
        m.aiTimer -= dt;
        if (m.aiTimer <= 0) {
          m.aiTimer = 2 + Math.random() * 3.5;
          m.yaw += (Math.random() - 0.5) * 2.6;
          m.wandering = Math.random() < 0.65;
        }
        if (m.wandering) moveSpeed = m.spec.speed * 0.65;
      }

      const wishVx = Math.sin(m.yaw) * moveSpeed;
      const wishVz = Math.cos(m.yaw) * moveSpeed;
      m.vx += (wishVx - m.vx) * Math.min(1, dt * 8);
      m.vz += (wishVz - m.vz) * Math.min(1, dt * 8);

      const inWater = this.world.getBlock(Math.floor(m.x), Math.floor(m.y + 0.3), Math.floor(m.z)) === 12;
      m.vy += (inWater ? 3.5 : -19.5) * dt;
      if (m.vy < -16) m.vy = -16;

      // Simple block step & collision
      const nx = m.x + m.vx * dt;
      const nz = m.z + m.vz * dt;
      const frontB = this.world.getBlock(Math.floor(nx), Math.floor(m.y + 0.2), Math.floor(nz));
      const headB = this.world.getBlock(Math.floor(nx), Math.floor(m.y + 1.2), Math.floor(nz));
      if (frontB === 0 || !ITEMS[frontB]?.solid) {
        m.x = nx; m.z = nz;
      } else if (headB === 0 || !ITEMS[headB]?.solid) {
        m.vy = 6.2; // Auto-jump 1-block ledges like real MC mobs!
      } else {
        m.yaw += 1.5;
      }

      const ny = m.y + m.vy * dt;
      const footB = this.world.getBlock(Math.floor(m.x), Math.floor(ny), Math.floor(m.z));
      if (footB !== 0 && ITEMS[footB]?.solid && m.vy <= 0) {
        m.y = Math.floor(ny) + (ITEMS[footB].shape === 'slab' ? 0.5 : 1.0);
        m.vy = 0;
      } else {
        m.y = Math.max(1, ny);
      }

      // Apply transform & limb animations
      m.model.root.position.set(m.x, m.y, m.z);
      m.model.root.rotation.y = m.yaw;
      const spd = Math.hypot(m.vx, m.vz);
      if (spd > 0.2) {
        m.walkPhase += dt * spd * 4.5;
        const sw = Math.sin(m.walkPhase) * 0.65;
        for (let li = 0; li < Math.min(4, m.model.limbs.length); li++) {
          m.model.limbs[li].rotation.x = (li % 2 === 0) ? sw : -sw;
        }
      }
    }

    // 3. Update Dropped Item Entities (bob, spin, magnetic pickup!)
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      if (d.age > 90) {
        this.scene.remove(d.mesh); d.mesh.material.dispose();
        this.drops.splice(i, 1);
        continue;
      }
      d.vy -= 14 * dt;
      d.x += d.vx * dt; d.z += d.vz * dt;
      d.vx *= 0.9; d.vz *= 0.9;
      const ny = d.y + d.vy * dt;
      const below = this.world.getBlock(Math.floor(d.x), Math.floor(ny - 0.14), Math.floor(d.z));
      if (below !== 0 && ITEMS[below]?.solid && d.vy <= 0) {
        d.y = Math.floor(ny - 0.14) + 1.16;
        d.vy = 0;
      } else {
        d.y = ny;
      }
      d.mesh.position.set(d.x, d.y + Math.sin(d.age * 4) * 0.08, d.z);
      d.mesh.rotation.y += dt * 2.4;

      if (d.age > 0.35) {
        const dist = Math.hypot(player.x - d.x, (player.y + 0.8) - d.y, player.z - d.z);
        if (dist < 1.65) {
          if (onPickup && onPickup(d.id, d.count)) {
            sound.playPickup();
            this.scene.remove(d.mesh); d.mesh.material.dispose();
            this.drops.splice(i, 1);
          }
        }
      }
    }
  }
}
