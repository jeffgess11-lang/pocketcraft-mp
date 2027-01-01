import * as THREE from 'three';
import { atlasTex, ATLAS_COLS, crackTextures, drawAnimatedLiquids, steveFaceTex, actx, TILE_PX, loadFaithfulTextures } from './textures.js';
import { ITEMS, getBreakDuration, clearIconCache, findItemByQuery } from './blocks.js';
import { addItemToSlots } from './crafting.js';
import { InfiniteWorld, CHUNK_SIZE, WORLD_H, SEA_LEVEL, getSurfaceY, getBiomeAt } from './world.js';
import { chunkUniforms } from './mesher.js';
import { SkyWeatherSystem } from './sky.js';
import { EntityManager, MOB_SPECS } from './mobs.js';
import { PostFXPipeline, GPUAmbientParticles } from './postfx.js';
import { StatusEffectManager, applyEnchantToSlot, getSlotEnchant, pulseRedstoneAround, tryIgniteNetherPortal } from './systems.js';
import { sound } from './audio.js';
import { MCPEUI, AVATAR_COLORS, loadSettings, saveSettings, loadLocalWorlds, saveLocalWorlds } from './ui.js';

const PLAYER_RADIUS = 0.28;
const PLAYER_HEIGHT = 1.74;
const EYE_STAND = 1.56;
const EYE_SNEAK = 1.28;
const MAX_REACH = 6.0;
const MAX_PITCH = (85 * Math.PI) / 180;

// Pre-allocated scratch math objects (zero GC stutters on iPadOS)
const _raycaster = new THREE.Raycaster();
const _lookDir = new THREE.Vector3();
const _moveFwd = new THREE.Vector3();
const _moveRight = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');

// ---------------------------------------------------------------------------
// Shared Articulated Steve Avatar Factory (used for Multiplayer + 3rd Person)
// ---------------------------------------------------------------------------
const avatarGeos = {
  head: new THREE.BoxGeometry(0.46, 0.46, 0.46),
  torso: new THREE.BoxGeometry(0.46, 0.64, 0.24),
  limb: new THREE.BoxGeometry(0.20, 0.62, 0.20)
};
const steveSkinMat = new THREE.MeshLambertMaterial({ color: 0xc6906b });
const steveHairMat = new THREE.MeshLambertMaterial({ color: 0x3b2416 });
const steveFaceMat = new THREE.MeshLambertMaterial({ map: steveFaceTex });
const stevePantsMat = new THREE.MeshLambertMaterial({ color: 0x3b3f7a });

function makeNameSprite(name) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 48;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 26px ui-monospace, Courier New, monospace';
  const tw = Math.min(238, ctx.measureText(name).width + 24);
  ctx.fillStyle = 'rgba(0,0,0,0.56)';
  ctx.fillRect((256 - tw) / 2, 6, tw, 36);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 25);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.6, 0.30, 1);
  sp.position.set(0, 2.08, 0);
  return sp;
}

function createSteveAvatar(name, color, showLabel = true) {
  const root = new THREE.Group();
  const shirtMat = new THREE.MeshLambertMaterial({ color: color || '#3b82f6' });

  const legL = new THREE.Group(); legL.position.set(-0.12, 0.62, 0);
  const legLM = new THREE.Mesh(avatarGeos.limb, stevePantsMat); legLM.position.y = -0.31; legL.add(legLM);
  const legR = new THREE.Group(); legR.position.set(0.12, 0.62, 0);
  const legRM = new THREE.Mesh(avatarGeos.limb, stevePantsMat); legRM.position.y = -0.31; legR.add(legRM);

  const torso = new THREE.Mesh(avatarGeos.torso, shirtMat); torso.position.y = 0.94;

  const armL = new THREE.Group(); armL.position.set(-0.34, 1.24, 0);
  const armLM = new THREE.Mesh(avatarGeos.limb, shirtMat); armLM.position.y = -0.28; armL.add(armLM);
  const armR = new THREE.Group(); armR.position.set(0.34, 1.24, 0);
  const armRM = new THREE.Mesh(avatarGeos.limb, shirtMat); armRM.position.y = -0.28; armR.add(armRM);

  const head = new THREE.Mesh(avatarGeos.head, [steveSkinMat, steveSkinMat, steveHairMat, steveSkinMat, steveHairMat, steveFaceMat]);
  head.position.y = 1.49;

  root.add(legL, legR, torso, armL, armR, head);
  let label = null;
  if (showLabel) {
    label = makeNameSprite(name);
    root.add(label);
  }
  return { root, head, legL, legR, armL, armR, shirtMat, label, walkPhase: 0, swing: 0 };
}

// ---------------------------------------------------------------------------
// Main PocketCraft PE Application
// ---------------------------------------------------------------------------
class PocketCraftApp {
  constructor() {
    this.settings = loadSettings();
    this.playerName = localStorage.getItem('pc_name') || ('Steve' + Math.floor(100 + Math.random() * 900));
    this.playerColor = localStorage.getItem('pc_color') || AVATAR_COLORS[0];

    this.ws = null;
    this.wsConnected = false;
    this.selfId = null;
    this.onlineRooms = [];

    this.inWorld = false;
    this.isMultiplayer = false;
    this.currentLocalWorld = null;
    this.worldName = 'HUB';
    this.worldSeed = 133701;
    this.worldType = 'infinite';
    this.dimension = 'overworld';
    this.gameMode = 'creative';
    this.difficulty = 'normal';
    this.cheatsEnabled = true;
    this.effects = new StatusEffectManager();
    this.portalCooldown = 0;
    this.leverStates = new Map();
    this.openDoors = new Set();
    this.chests = new Map(); // "dim:x,y,z" -> Array(27)
    this.activeChestKey = null;
    this.activeChestPos = null;
    this.isEnderChestOpen = false;
    this.enderChest = this._loadEnderChest();
    this.customSpawn = null;

    // 36-slot Survival/Creative Inventory (0..8 = Hotbar, 9..35 = Backpack)
    this.inventory = new Array(36).fill(null);
    this.armor = { head: null, chest: null, legs: null, feet: null };
    this.selectedSlot = 0;

    // Player physical & survival state
    this.player = {
      x: 0.5, y: 74, z: 0.5,
      vx: 0, vy: 0, vz: 0,
      yaw: 0, pitch: -0.15,
      onGround: false, inWater: false, inLava: false,
      flying: false, sneaking: false,
      walkDist: 0, stepAccum: 0, swingAnim: 0,
      fallPeakY: 74,
      health: 20, hunger: 20, air: 10, xp: 0, level: 0,
      regenTimer: 0, hungerTimer: 0, lavaCd: 0, hurtCd: 0
    };

    this.targetHit = { hit: false, bx: 0, by: 0, bz: 0, nx: 0, ny: 0, nz: 0 };
    this.mining = { active: false, bx: 0, by: 0, bz: 0, progress: 0, tickSound: 0 };
    this.remotePlayers = new Map();

    this._initRenderer();
    this._initSceneObjects();
    this.world = new InfiniteWorld(this.scene);
    this.world.onRequestChunkSub = (chunks) => {
      if (this.isMultiplayer && this.inWorld) this.wsSend({ type: 'chunk_sub', dim: this.dimension, chunks });
    };
    this.sky = new SkyWeatherSystem(this.scene, this.hemiLight, this.sunLight);
    this.entities = new EntityManager(this.scene, this.world);
    this.postfx = new PostFXPipeline(this.renderer);
    this.gpuParticles = new GPUAmbientParticles(this.scene, 220);
    this.ui = new MCPEUI(this);

    this._initInputControls();
    this.applySettings();

    // Load live 3D panorama terrain behind the Main Menu!
    this._setupPanoramaMenuWorld();

    this._connectWebSocket();
    this._fetchRoomsFallback();

    // Load Faithful 32x Bedrock textures into the 512x512 atlas + regenerate Normal/PBR maps!
    loadFaithfulTextures(() => {
      clearIconCache();
      this.ui.refreshTexturesUI();
    });

    this.lastTime = performance.now();
    this.lastNetSend = 0;
    this.lastHudSync = 0;
    this.lastLiquidFrame = 0;
    this.autoSaveTimer = 0;
    requestAnimationFrame((t) => this._loop(t));
  }

  _initRenderer() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x78a7ff);
    this.scene.fog = new THREE.FogExp2(0x78a7ff, 0.011);

    this.camera = new THREE.PerspectiveCamera(this.settings.fov, window.innerWidth / window.innerHeight, 0.08, 280);
    this.scene.add(this.camera);

    this.hemiLight = new THREE.HemisphereLight(0xe8f3ff, 0x6f7466, 0.85);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xfffbe8, 0.72);
    this.scene.add(this.sunLight);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.settings.pixelRatioCap));
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      if (this.postfx) this.postfx.resize(window.innerWidth, window.innerHeight);
    });
  }

  _initSceneObjects() {
    // Crisp black wireframe block selection box
    this.selectBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.008, 1.008, 1.008)),
      new THREE.LineBasicMaterial({ color: 0x111111 })
    );
    this.selectBox.visible = false;
    this.scene.add(this.selectBox);

    // 10-Stage Progressive Block Cracking Overlay Cube!
    this.crackMat = new THREE.MeshBasicMaterial({
      map: crackTextures[0],
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    this.crackBox = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), this.crackMat);
    this.crackBox.visible = false;
    this.scene.add(this.crackBox);

    // First-Person Hand / Held Block / Held Tool Group
    this.handGroup = new THREE.Group();
    this.handGroup.position.set(0.42, -0.36, -0.62);
    this.camera.add(this.handGroup);

    this.handCubeGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    this.handCubeMesh = new THREE.Mesh(this.handCubeGeo, new THREE.MeshLambertMaterial({ map: atlasTex, transparent: true, alphaTest: 0.1 }));
    this.handCubeMesh.rotation.set(0.22, -0.65, 0.08);
    this.handGroup.add(this.handCubeMesh);

    this.handSpriteGeo = new THREE.PlaneGeometry(0.36, 0.36);
    this.handSpriteMesh = new THREE.Mesh(this.handSpriteGeo, new THREE.MeshBasicMaterial({ map: atlasTex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }));
    this.handSpriteMesh.rotation.set(0.05, -0.45, 0.15);
    this.handGroup.add(this.handSpriteMesh);

    this.handArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), steveSkinMat);
    this.handArmMesh.position.set(0.06, -0.1, 0.06);
    this.handArmMesh.rotation.set(-0.55, -0.3, 0.2);
    this.handGroup.add(this.handArmMesh);

    // Local Player 3rd-Person Avatar
    this.localAvatar = createSteveAvatar(this.playerName, this.playerColor, false);
    this.localAvatar.root.visible = false;
    this.scene.add(this.localAvatar.root);

    // Zero-GC Break Particle Pool
    this.particles = [];
    const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.visible = false;
      this.scene.add(m);
      this.particles.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }
  }

  _setupPanoramaMenuWorld() {
    this.world.reset({ seed: 133701, worldType: 'infinite', bonusChest: false });
    for (let cz = -2; cz <= 2; cz++) for (let cx = -2; cx <= 2; cx++) {
      this.world.generateChunk(cx, cz);
    }
    this.world.updateStreaming(0, 0, 2, 100);
    this.sky.worldTime = 2400;
    this.sky.weather = 'clear';
  }

  applySettings() {
    const s = this.settings;
    saveSettings(s);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, s.pixelRatioCap));
    if (this.postfx) {
      this.postfx.resize(window.innerWidth, window.innerHeight);
      this.postfx.enabled = (s.shaderQuality > 0) && (s.hdrBloom || s.volumetricLight);
      this.postfx.bloomStrength = s.hdrBloom ? (s.shaderQuality >= 2 ? 0.65 : 0.45) : 0.0;
      this.postfx.volumetricStrength = s.volumetricLight ? 0.85 : 0.0;
    }
    chunkUniforms.uShaderQuality.value = s.shaderQuality;
    chunkUniforms.uVolumetricOn.value = s.volumetricLight ? 1.0 : 0.0;
    chunkUniforms.uWaterReflOn.value = s.waterReflections ? 1.0 : 0.0;
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    this.sky.fancyClouds = s.fancyClouds;

    if (this.world.smoothLighting !== s.smoothLighting) {
      this.world.smoothLighting = s.smoothLighting;
      this.world.markAllDirty();
    }

    sound.masterVol = s.masterVol;
    sound.sfxVol = s.sfxVol;
    sound.musicVol = s.musicVol;

    document.documentElement.style.setProperty('--hud-opacity', s.hideHud ? '0.02' : String(s.hudOpacity));
    document.documentElement.style.setProperty('--btn-scale', String(s.btnScale));
    document.getElementById('dpad-wrap').classList.toggle('hidden', s.controlStyle !== 'dpad');
    document.getElementById('joystick-base').classList.toggle('hidden', s.controlStyle !== 'joystick');
  }

  // -------------------------------------------------------------------------
  // Inventory Initialization & Held Mesh Update
  // -------------------------------------------------------------------------
  _initStarterInventory(mode) {
    this.inventory.fill(null);
    this.armor = { head: null, chest: null, legs: null, feet: null };
    if (mode === 'creative') {
      [1, 4, 19, 23, 25, 16, 63, 27, 104].forEach((id, i) => {
        this.inventory[i] = { id, count: ITEMS[id]?.stackSize || 64 };
      });
    } else {
      // Authentic Survival starter kit (empty-ish with map/wooden pickaxe if bonus chest, or clean hand + starter tools)
      this.inventory[0] = { id: 101, count: 1 }; // Wooden Pickaxe
      this.inventory[1] = { id: 105, count: 1 }; // Wooden Axe
      this.inventory[2] = { id: 63, count: 8 };  // 8 Torches
      this.inventory[3] = { id: 130, count: 4 }; // 4 Apples
    }
    this.selectedSlot = 0;
    this.ui.renderHotbar();
    this._updateHeldMesh();
  }

  selectHotbarSlot(idx) {
    this.selectedSlot = ((idx % 9) + 9) % 9;
    this.ui.renderHotbar();
    this._updateHeldMesh();
    const s = this.inventory[this.selectedSlot];
    if (s && ITEMS[s.id]) this.ui.showItemToast(s.customName || ITEMS[s.id].name);
  }

  _loadEnderChest() {
    const empty = new Array(27).fill(null);
    try {
      const raw = JSON.parse(localStorage.getItem('pc_ender_chest_' + this.playerName.toLowerCase()) || 'null');
      if (!Array.isArray(raw)) return empty;
      for (let i = 0; i < 27; i++) empty[i] = raw[i] && raw[i].id ? raw[i] : null;
      return empty;
    } catch { return empty; }
  }

  _saveEnderChest() {
    try {
      localStorage.setItem('pc_ender_chest_' + this.playerName.toLowerCase(), JSON.stringify(this.enderChest));
    } catch {}
  }

  _makeInitialChestLoot(bx, by, bz) {
    const slots = new Array(27).fill(null);
    // Authentic Starter Bonus Chest at (2, y, 2) in Overworld!
    if (this.currentBonusChest && this.dimension === 'overworld' && bx === 2 && bz === 2) {
      const loot = [[16, 4], [19, 8], [121, 8], [101, 1], [105, 1], [130, 4], [132, 3], [63, 4], [5, 4]];
      loot.forEach(([id, count], i) => { slots[i] = { id, count }; });
      return slots;
    }
    // Check if near generated structure coordinates (chunk center 8,8 -> desert temple / shipwreck)
    const lx = ((bx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((bz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    if (this.dimension === 'overworld' && ((lx === 8 && lz === 8 && by > SEA_LEVEL) || (lx === 8 && lz === 6 && by < SEA_LEVEL))) {
      const seedLoot = [[123, 3], [124, 2], [125, 1], [295, 2], [132, 5], [128, 4], [63, 6]];
      seedLoot.forEach(([id, count], i) => { slots[i * 2] = { id, count }; });
    }
    return slots;
  }

  getActiveChestSlots() {
    if (this.isEnderChestOpen) return this.enderChest;
    if (!this.activeChestKey) return new Array(27).fill(null);
    if (!this.chests.has(this.activeChestKey)) this.chests.set(this.activeChestKey, new Array(27).fill(null));
    return this.chests.get(this.activeChestKey);
  }

  syncActiveChest() {
    if (this.isEnderChestOpen) {
      this._saveEnderChest();
      return;
    }
    if (!this.activeChestKey || !this.activeChestPos) return;
    const slots = this.chests.get(this.activeChestKey) || new Array(27).fill(null);
    if (this.isMultiplayer) {
      this.wsSend({
        type: 'chest_update',
        dim: this.activeChestPos.dim,
        x: this.activeChestPos.x,
        y: this.activeChestPos.y,
        z: this.activeChestPos.z,
        slots
      });
    } else {
      this._saveCurrentLocalWorld();
    }
  }

  closeActiveChest() {
    this.activeChestKey = null;
    this.activeChestPos = null;
    this.isEnderChestOpen = false;
  }

  _updateHeldMesh() {
    const s = this.inventory[this.selectedSlot];
    const item = s ? ITEMS[s.id] : null;
    if (!item) {
      this.handCubeMesh.visible = false;
      this.handSpriteMesh.visible = false;
      this.handArmMesh.visible = true;
      return;
    }
    this.handArmMesh.visible = false;
    const step = 1 / ATLAS_COLS, eps = 0.001;
    if (item.isBlock && item.shape !== 'cross' && item.shape !== 'torch') {
      this.handCubeMesh.visible = true;
      this.handSpriteMesh.visible = false;
      this.handCubeMesh.scale.set(1, item.shape === 'slab' ? 0.5 : 1, 1);
      const uv = this.handCubeGeo.attributes.uv;
      const order = [item.faces.side, item.faces.side, item.faces.top, item.faces.bottom, item.faces.front, item.faces.side];
      for (let f = 0; f < 6; f++) {
        const t = order[f], col = t % ATLAS_COLS, row = Math.floor(t / ATLAS_COLS);
        const u0 = col * step + eps, u1 = (col + 1) * step - eps;
        const v1 = 1 - row * step - eps, v0 = 1 - (row + 1) * step + eps;
        const b = f * 4;
        uv.setXY(b, u0, v1); uv.setXY(b + 1, u1, v1); uv.setXY(b + 2, u0, v0); uv.setXY(b + 3, u1, v0);
      }
      uv.needsUpdate = true;
    } else {
      this.handCubeMesh.visible = false;
      this.handSpriteMesh.visible = true;
      const t = item.isBlock ? item.faces.side : item.tile;
      const uv = this.handSpriteGeo.attributes.uv;
      const col = t % ATLAS_COLS, row = Math.floor(t / ATLAS_COLS);
      const u0 = col * step + eps, u1 = (col + 1) * step - eps;
      const v1 = 1 - row * step - eps, v0 = 1 - (row + 1) * step + eps;
      uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
      uv.needsUpdate = true;
    }
  }

  getTotalArmorPoints() {
    let pts = 0;
    for (const k of ['head', 'chest', 'legs', 'feet']) {
      const s = this.armor[k];
      if (s && ITEMS[s.id]) pts += ITEMS[s.id].armorPts || 0;
    }
    return Math.min(20, pts);
  }

  // -------------------------------------------------------------------------
  // WebSocket Multiplayer & Local Singleplayer World Lifecycle
  // -------------------------------------------------------------------------
  _connectWebSocket() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.ws = new WebSocket(`${proto}//${location.host}`);

    this.ws.addEventListener('open', () => {
      this.wsConnected = true;
      document.getElementById('menu-ws-status').textContent = 'Multiplayer: Online';
      this.sendHello();
    });

    this.ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      this._handleWSMessage(msg);
    });

    this.ws.addEventListener('close', () => {
      this.wsConnected = false;
      document.getElementById('menu-ws-status').textContent = 'Multiplayer: Reconnecting...';
      if (this.inWorld && this.isMultiplayer) {
        this.ui.showToast('Disconnected from server');
        this.leaveWorldToLobby();
      }
      setTimeout(() => this._connectWebSocket(), 2000);
    });
  }

  async _fetchRoomsFallback() {
    try {
      const res = await fetch('/api/rooms', { cache: 'no-store' });
      if (res.ok) {
        this.onlineRooms = await res.json();
        this.ui.renderWorldsList();
      }
    } catch {}
  }

  wsSend(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  sendHello() {
    this.wsSend({ type: 'hello', name: this.playerName, color: this.playerColor });
    this.localAvatar.shirtMat.color.set(this.playerColor);
  }

  createOnlineRoom(cfg) {
    if (!this.wsConnected) { this.ui.showToast('Not connected to multiplayer server'); return; }
    this.wsSend({
      type: 'create_room',
      name: cfg.name,
      maxPlayers: cfg.maxPlayers,
      seed: cfg.seed,
      gameMode: cfg.gameMode,
      difficulty: cfg.difficulty,
      worldType: cfg.worldType,
      cheats: cfg.cheats,
      bonusChest: cfg.bonusChest,
      playerName: this.playerName,
      playerColor: this.playerColor
    });
  }

  joinOnlineRoom(roomId) {
    this.wsSend({ type: 'join_room', roomId, playerName: this.playerName, playerColor: this.playerColor });
  }

  createAndPlayLocalWorld(cfg) {
    const seed = cfg.seed ? (Number.isInteger(Number(cfg.seed)) ? Number(cfg.seed) : [...cfg.seed].reduce((a, c) => (Math.imul(31, a) + c.charCodeAt(0)) | 0, 0)) : Math.floor(10000 + Math.random() * 9000000);
    const w = {
      id: 'loc_' + Date.now(),
      name: cfg.name,
      seed,
      gameMode: cfg.gameMode,
      difficulty: cfg.difficulty,
      worldType: cfg.worldType,
      cheats: cfg.cheats,
      bonusChest: cfg.bonusChest,
      worldTime: 1800,
      weather: 'clear',
      edits: {}
    };
    const all = loadLocalWorlds();
    all.unshift(w);
    saveLocalWorlds(all);
    this.startLocalWorld(w);
  }

  startLocalWorld(w) {
    this.isMultiplayer = false;
    this.currentLocalWorld = w;
    const savedPlayer = w.player;
    const startDim = (savedPlayer && ['overworld', 'nether', 'end'].includes(savedPlayer.dim)) ? savedPlayer.dim : 'overworld';
    const defaultSpawn = { x: 0.5, y: Math.max(getSurfaceY(w.seed, w.worldType, 0, 0, startDim), w.worldType === 'flat' ? 4 : SEA_LEVEL) + 2.2, z: 0.5 };
    this._enterWorldCommon({
      name: w.name,
      seed: w.seed,
      gameMode: w.gameMode,
      difficulty: w.difficulty,
      worldType: w.worldType,
      cheats: w.cheats,
      bonusChest: w.bonusChest,
      worldTime: w.worldTime || 1800,
      weather: w.weather || 'clear',
      spawn: savedPlayer ? { x: savedPlayer.x, y: savedPlayer.y, z: savedPlayer.z } : defaultSpawn,
      dimension: startDim
    });
    // Restore local block edits safely (supports both "dim:x,y,z" and legacy "x,y,z")
    if (w.edits) {
      for (const [k, bid] of Object.entries(w.edits)) {
        let editDim = 'overworld';
        let coordStr = k;
        const colonIdx = k.indexOf(':');
        if (colonIdx !== -1) {
          editDim = k.slice(0, colonIdx);
          coordStr = k.slice(colonIdx + 1);
        }
        const parts = coordStr.split(',').map(Number);
        if (parts.length !== 3 || !parts.every(Number.isFinite)) continue;
        const [x, y, z] = parts;
        const keyFull = `${editDim}:${x},${y},${z}`;
        this.world.localEdits.set(keyFull, bid);
        if (editDim === this.dimension) {
          this.world.setBlock(x, y, z, bid, false);
        }
      }
    }
    // Restore saved chest contents
    if (w.chests && typeof w.chests === 'object') {
      for (const [ck, slots] of Object.entries(w.chests)) {
        if (Array.isArray(slots)) {
          const clean = new Array(27).fill(null);
          for (let i = 0; i < 27; i++) clean[i] = slots[i] && slots[i].id ? slots[i] : null;
          this.chests.set(ck, clean);
        }
      }
    }
    // Restore saved inventory, armor, vitals & spawnpoint
    if (Array.isArray(w.inventory) && w.inventory.length === 36) {
      this.inventory = w.inventory.map((s) => (s && s.id ? { ...s } : null));
      this.ui.renderHotbar();
      this._updateHeldMesh();
    }
    if (w.armor && typeof w.armor === 'object') {
      for (const ak of ['head', 'chest', 'legs', 'feet']) {
        this.armor[ak] = w.armor[ak] && w.armor[ak].id ? { ...w.armor[ak] } : null;
      }
    }
    if (savedPlayer) {
      this.player.yaw = savedPlayer.yaw || 0;
      this.player.pitch = savedPlayer.pitch || -0.12;
      this.player.health = Number.isFinite(savedPlayer.health) ? savedPlayer.health : 20;
      this.player.hunger = Number.isFinite(savedPlayer.hunger) ? savedPlayer.hunger : 20;
      this.player.air = Number.isFinite(savedPlayer.air) ? savedPlayer.air : 10;
      this.player.xp = Number.isFinite(savedPlayer.xp) ? savedPlayer.xp : 0;
      this.player.level = Number.isFinite(savedPlayer.level) ? savedPlayer.level : 0;
    }
    if (w.customSpawn && Number.isFinite(w.customSpawn.x)) this.customSpawn = { ...w.customSpawn };
    this.world.updateStreaming(this.player.x, this.player.z, this.settings.renderDist, 80);
  }

  _saveCurrentLocalWorld() {
    if (this.isMultiplayer || !this.currentLocalWorld) return;
    const all = loadLocalWorlds();
    const idx = all.findIndex((w) => w.id === this.currentLocalWorld.id);
    if (idx >= 0) {
      const editsObj = {};
      for (const [k, v] of this.world.localEdits.entries()) editsObj[k] = v;
      const chestsObj = {};
      for (const [k, v] of this.chests.entries()) chestsObj[k] = v;
      all[idx].edits = editsObj;
      all[idx].chests = chestsObj;
      all[idx].inventory = this.inventory.map((s) => (s ? { ...s } : null));
      all[idx].armor = { ...this.armor };
      all[idx].customSpawn = this.customSpawn ? { ...this.customSpawn } : null;
      all[idx].player = {
        x: Math.round(this.player.x * 100) / 100,
        y: Math.round(this.player.y * 100) / 100,
        z: Math.round(this.player.z * 100) / 100,
        yaw: Math.round(this.player.yaw * 1000) / 1000,
        pitch: Math.round(this.player.pitch * 1000) / 1000,
        dim: this.dimension,
        health: this.player.health,
        hunger: this.player.hunger,
        air: Math.round(this.player.air * 10) / 10,
        xp: this.player.xp,
        level: this.player.level
      };
      all[idx].worldTime = Math.floor(this.sky.worldTime);
      all[idx].weather = this.sky.weather;
      all[idx].gameMode = this.gameMode;
      this.currentLocalWorld = all[idx];
      saveLocalWorlds(all);
    }
  }

  _enterWorldCommon({ name, seed, gameMode, difficulty, worldType, cheats, bonusChest, worldTime, weather, spawn, dimension = 'overworld' }) {
    this._clearRemotePlayers();
    this.entities.clear();

    this.inWorld = true;
    this.worldName = name;
    this.worldSeed = seed;
    this.worldType = worldType || 'infinite';
    this.dimension = dimension || 'overworld';
    this.gameMode = gameMode || 'survival';
    this.difficulty = difficulty || 'normal';
    this.cheatsEnabled = cheats !== undefined ? cheats : true;
    this.currentBonusChest = Boolean(bonusChest);
    this.effects.clear();
    this.portalCooldown = 0;
    this.leverStates.clear();
    this.openDoors.clear();
    this.chests.clear();
    this.closeActiveChest();
    this.enderChest = this._loadEnderChest();
    this.customSpawn = null;

    this.world.reset({ seed, worldType: this.worldType, dimension: this.dimension, bonusChest });
    this.sky.worldTime = worldTime || 1800;
    this.sky.weather = weather || 'clear';

    const p = this.player;
    p.x = spawn.x; p.y = spawn.y; p.z = spawn.z;
    p.vx = 0; p.vy = 0; p.vz = 0;
    p.yaw = 0; p.pitch = -0.12;
    p.flying = false; p.sneaking = false;
    p.health = 20; p.hunger = 20; p.air = 10; p.xp = 0; p.level = 0;
    p.fallPeakY = spawn.y;

    this._initStarterInventory(this.gameMode);
    this.world.updateStreaming(p.x, p.z, Math.min(3, this.settings.renderDist), 70);

    document.getElementById('hud-room-badge').textContent = `${name} (${this.isMultiplayer ? 'Online' : 'Solo'})`;
    document.getElementById('chat-feed').innerHTML = '';
    this.ui.addChatLine({ system: true, text: `Entered "${name}" • ${this.gameMode.toUpperCase()} • Seed ${seed}` });
    this.ui.showScreen('game');
    this._updateFlyControlsUI();
  }

  leaveWorldToLobby() {
    if (!this.isMultiplayer) this._saveCurrentLocalWorld();
    else this.wsSend({ type: 'leave_room' });

    this.inWorld = false;
    this.isMultiplayer = false;
    this.currentLocalWorld = null;
    if (document.pointerLockElement) document.exitPointerLock();
    this._clearRemotePlayers();
    this.entities.clear();
    this.selectBox.visible = false;
    this.crackBox.visible = false;
    this.localAvatar.root.visible = false;
    document.getElementById('underwater-tint').classList.add('hidden');
    this._resetTouchState();
    this._setupPanoramaMenuWorld();
    this.ui.showScreen('play');
  }

  setGameMode(mode) {
    this.gameMode = mode;
    if (mode !== 'creative') { this.player.flying = false; this._updateFlyControlsUI(); }
    this.ui.renderHotbar();
    this.ui.showToast(`Game mode set to ${mode}`);
  }

  travelToDimension(dim) {
    if (!['overworld', 'nether', 'end'].includes(dim) || dim === this.dimension) return;
    this.portalCooldown = 4.0;
    if (this.isMultiplayer) {
      this.wsSend({ type: 'dim_change', dim });
      return;
    }
    this._applyDimensionSwitch(dim, null);
  }

  _applyDimensionSwitch(dim, spawnPos) {
    this.dimension = dim;
    this.entities.clear();
    this._clearRemotePlayers();
    this.world.switchDimension(dim);
    const sp = spawnPos || (dim === 'nether' ? { x: 0.5, y: 66, z: 0.5 }
      : dim === 'end' ? { x: 0.5, y: 72, z: 0.5 }
      : { x: 0.5, y: Math.max(getSurfaceY(this.worldSeed, this.worldType, 0, 0, 'overworld'), SEA_LEVEL) + 2.2, z: 0.5 });
    this.player.x = sp.x; this.player.y = sp.y; this.player.z = sp.z;
    this.player.vx = 0; this.player.vy = 0; this.player.vz = 0;
    this.player.fallPeakY = sp.y;
    this.world.updateStreaming(sp.x, sp.z, Math.min(3, this.settings.renderDist), 80);
    sound.playPickup();
    const label = dim === 'nether' ? 'The Nether' : dim === 'end' ? 'The End' : 'The Overworld';
    this.ui.showToast(`Entered ${label}`);
    this.ui.addChatLine({ system: true, text: `Travelled to ${label}.` });
  }

  teleportToSpawn() {
    if (this.isMultiplayer) {
      this.wsSend({ type: 'chat', text: '/spawn' });
    } else if (this.customSpawn) {
      this.player.x = this.customSpawn.x; this.player.y = this.customSpawn.y; this.player.z = this.customSpawn.z;
      this.player.vx = 0; this.player.vy = 0; this.player.vz = 0; this.player.fallPeakY = this.player.y;
    } else {
      const sy = Math.max(getSurfaceY(this.worldSeed, this.worldType, 0, 0, this.dimension), this.worldType === 'flat' ? 4 : SEA_LEVEL) + 2.2;
      this.player.x = 0.5; this.player.y = sy; this.player.z = 0.5;
      this.player.vx = 0; this.player.vy = 0; this.player.vz = 0;
      this.player.fallPeakY = sy;
    }
  }

  respawnPlayer() {
    this.player.health = 20;
    this.player.hunger = 20;
    this.player.air = 10;
    this.effects.clear();
    this.teleportToSpawn();
  }

  _setBlockUnified(x, y, z, id, force = false) {
    if (this.isMultiplayer) this.wsSend({ type: 'block_set', dim: this.dimension, x, y, z, blockId: id, force });
    else this.world.setBlock(x, y, z, id, true);
  }

  _igniteTNT(tx, ty, tz) {
    sound.playMob('creeper_hiss');
    this.ui.showToast('TNT ignited!');
    setTimeout(() => {
      if (!this.inWorld) return;
      sound.playMob('explode');
      for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy + dz * dz > 5) continue;
        const bx = tx + dx, by = ty + dy, bz = tz + dz;
        if (by > 1 && this.world.getBlock(bx, by, bz) !== 11) this._setBlockUnified(bx, by, bz, 0, true);
      }
    }, 1800);
  }

  runCommand(text) {
    if (this.isMultiplayer) {
      this.wsSend({ type: 'chat', text });
      return;
    }
    this._executeLocalCommand(text);
  }

  _executeLocalCommand(text) {
    const parts = text.slice(1).trim().split(/\s+/);
    const cmd = (parts[0] || '').toLowerCase();

    if (cmd === 'spawn') { this.teleportToSpawn(); this.ui.addChatLine({ system: true, text: 'Teleported to spawn.' }); }
    else if (cmd === 'spawnpoint') {
      this.customSpawn = { x: this.player.x, y: this.player.y, z: this.player.z };
      this.ui.addChatLine({ system: true, text: `Set spawnpoint to ${Math.floor(this.player.x)}, ${Math.floor(this.player.y)}, ${Math.floor(this.player.z)}` });
    } else if (cmd === 'tp' || cmd === 'teleport') {
      if (parts.length === 4 && parts.slice(1).every((v) => Number.isFinite(Number(v)))) {
        this.player.x = Number(parts[1]); this.player.y = Number(parts[2]); this.player.z = Number(parts[3]);
        this.player.fallPeakY = this.player.y;
        this.ui.addChatLine({ system: true, text: `Teleported to ${this.player.x}, ${this.player.y}, ${this.player.z}` });
      }
    } else if (cmd === 'dimension' || cmd === 'dim') {
      this.travelToDimension((parts[1] || '').toLowerCase());
    } else if (cmd === 'time') {
      const presets = { day: 1000, noon: 6000, sunset: 12000, night: 14000, midnight: 18000 };
      const v = presets[(parts[2] || parts[1] || '').toLowerCase()];
      if (v !== undefined) { this.sky.worldTime = v; this.ui.addChatLine({ system: true, text: `Set time to ${v}` }); }
    } else if (cmd === 'weather') {
      const w = (parts[1] || '').toLowerCase();
      if (['clear', 'rain', 'thunder'].includes(w)) { this.sky.weather = w; this.ui.addChatLine({ system: true, text: `Weather set to ${w}` }); }
    } else if (cmd === 'gamemode' || cmd === 'gm') {
      const m = (parts[1] || '').toLowerCase();
      this.setGameMode((m === 'c' || m === 'creative' || m === '1') ? 'creative' : (m === 'a' || m === 'adventure' || m === '2') ? 'adventure' : 'survival');
    } else if (cmd === 'difficulty') {
      const d = (parts[1] || '').toLowerCase();
      if (['peaceful', 'easy', 'normal', 'hard'].includes(d)) { this.difficulty = d; this.ui.addChatLine({ system: true, text: `Difficulty set to ${d}` }); }
    } else if (cmd === 'give') {
      const count = Number.isInteger(Number(parts[parts.length - 1])) && parts.length > 2 ? Math.min(64, Math.max(1, Number(parts.pop()))) : 1;
      const item = findItemByQuery(parts.slice(1).join(' '));
      if (!item) { this.ui.addChatLine({ system: true, text: `Unknown item "${parts.slice(1).join(' ')}"` }); return; }
      const added = addItemToSlots(this.inventory, item.id, count);
      if (added <= 0) { this.ui.addChatLine({ system: true, text: 'Inventory is full!' }); return; }
      this.ui.renderHotbar(); this._updateHeldMesh();
      this.ui.addChatLine({ system: true, text: `Gave ${added}x ${item.name}` });
    } else if (cmd === 'summon') {
      const mType = (parts[1] || '').toLowerCase();
      const spawned = this.entities.spawnMob(mType, this.player.x + 2, this.player.y + 1, this.player.z + 2);
      this.ui.addChatLine({ system: true, text: spawned ? `Summoned ${mType}!` : `Unknown mob. Try: panda, cat, dolphin, turtle, drowned, phantom, wither, ender_dragon, villager, iron_golem` });
    } else if (cmd === 'effect') {
      const eff = (parts[1] || '').toLowerCase();
      if (eff === 'clear') { this.effects.clear(); this.ui.addChatLine({ system: true, text: 'Cleared all status effects.' }); return; }
      const dur = parseInt(parts[2], 10) || 60;
      const amp = parseInt(parts[3], 10) || 1;
      const ok = this.effects.add(eff, dur, amp);
      if (ok === 'instant_heal') { this.player.health = 20; this.ui.addChatLine({ system: true, text: 'Applied Instant Health!' }); }
      else this.ui.addChatLine({ system: true, text: ok ? `Applied ${eff} (${dur}s)` : 'Unknown effect. Try: speed, strength, night_vision, water_breathing, slow_falling, regeneration, fire_resistance, conduit_power' });
    } else if (cmd === 'enchant') {
      const enc = (parts[1] || '').toLowerCase();
      const lvl = parseInt(parts[2], 10) || 1;
      const held = this.inventory[this.selectedSlot];
      const ok = held && applyEnchantToSlot(held, enc, lvl);
      this.ui.addChatLine({ system: true, text: ok ? `Enchanted held item with ${enc} ${lvl}!` : 'Hold an item & use e.g. /enchant sharpness 5' });
    } else if (cmd === 'setblock' && parts.length >= 5) {
      const x = Math.floor(Number(parts[1])), y = Math.floor(Number(parts[2])), z = Math.floor(Number(parts[3]));
      const item = findItemByQuery(parts.slice(4).join(' '));
      if (item && item.isBlock) { this._setBlockUnified(x, y, z, item.id, true); this.ui.addChatLine({ system: true, text: `Placed ${item.name} at ${x}, ${y}, ${z}` }); }
    } else if (cmd === 'fill' && parts.length >= 8) {
      const [x1, y1, z1, x2, y2, z2] = parts.slice(1, 7).map((n) => Math.floor(Number(n)));
      const item = findItemByQuery(parts.slice(7).join(' '));
      if (item && item.isBlock) {
        let n = 0;
        for (let x = Math.min(x1, x2); x <= Math.max(x1, x2) && n < 512; x++)
          for (let y = Math.min(y1, y2); y <= Math.max(y1, y2) && n < 512; y++)
            for (let z = Math.min(z1, z2); z <= Math.max(z1, z2) && n < 512; z++) { this._setBlockUnified(x, y, z, item.id, true); n++; }
        this.ui.addChatLine({ system: true, text: `Filled ${n} blocks with ${item.name}` });
      }
    } else if (cmd === 'clear') {
      this.inventory.fill(null); this.ui.renderHotbar(); this._updateHeldMesh();
      this.ui.addChatLine({ system: true, text: 'Cleared inventory.' });
    } else if (cmd === 'kill') {
      this._damagePlayer(999, 0, 0, 'Killed by command.');
    } else if (cmd === 'locate') {
      const cx = Math.floor(this.player.x / 16) + 3, cz = Math.floor(this.player.z / 16) + 2;
      this.ui.addChatLine({ system: true, text: `Nearest ${parts[1] || 'structure'} is around (${cx * 16}, ~70, ${cz * 16})` });
    } else {
      this.ui.addChatLine({ system: true, text: 'Bedrock 1.8 Commands: /give, /summon, /effect, /enchant, /fill, /setblock, /dimension <overworld|nether|end>, /time, /weather, /gamemode, /difficulty, /tp, /spawn, /clear, /kill' });
    }
  }

  _handleWSMessage(msg) {
    switch (msg.type) {
      case 'hello_ack':
        this.selfId = msg.id;
        break;
      case 'room_list':
        this.onlineRooms = msg.rooms || [];
        if (!document.getElementById('play-screen').classList.contains('hidden')) this.ui.renderWorldsList();
        break;
      case 'room_joined':
        this.selfId = msg.selfId;
        this.isMultiplayer = true;
        this._enterWorldCommon({
          name: msg.room.name,
          seed: msg.room.seed,
          gameMode: msg.room.gameMode,
          difficulty: msg.room.difficulty,
          worldType: msg.room.worldType,
          cheats: msg.room.cheats,
          bonusChest: msg.room.bonusChest,
          worldTime: msg.room.worldTime,
          weather: msg.room.weather,
          spawn: msg.spawn
        });
        if (msg.chunkDeltas) this.world.applyChunkDeltas(msg.chunkDeltas);
        if (Array.isArray(msg.players)) {
          msg.players.forEach((p) => { if (p.id !== this.selfId) this._upsertRemotePlayer(p); });
        }
        break;
      case 'chunk_deltas':
        if (this.inWorld && this.isMultiplayer) this.world.applyChunkDeltas(msg.chunks);
        break;
      case 'env_sync':
        if (this.inWorld && this.isMultiplayer) {
          this.sky.worldTime = msg.worldTime;
          this.sky.weather = msg.weather;
        }
        break;
      case 'gamemode':
        this.setGameMode(msg.gameMode);
        break;
      case 'difficulty':
        this.difficulty = msg.difficulty;
        break;
      case 'client_cmd':
        this._executeLocalCommand(msg.text);
        break;
      case 'state': {
        if (!this.inWorld || !this.isMultiplayer) break;
        const seen = new Set();
        const list = msg.players || [];
        document.getElementById('hud-room-badge').textContent = `${this.worldName} (${list.length} online)`;
        for (const p of list) {
          if (p.id === this.selfId || (p.dim && p.dim !== this.dimension)) continue;
          seen.add(p.id);
          this._upsertRemotePlayer(p);
        }
        for (const [id, av] of this.remotePlayers.entries()) {
          if (!seen.has(id)) { this._disposeRemote(av); this.remotePlayers.delete(id); }
        }
        break;
      }
      case 'player_leave': {
        const av = this.remotePlayers.get(msg.id);
        if (av) { this._disposeRemote(av); this.remotePlayers.delete(msg.id); }
        break;
      }
      case 'block_update': {
        if (!this.inWorld) break;
        if (msg.dim && msg.dim !== this.dimension) break;
        const prev = this.world.getBlock(msg.x, msg.y, msg.z);
        this.world.setBlock(msg.x, msg.y, msg.z, msg.blockId, false);
        if (msg.blockId === 0) {
          this.chests.delete(`${this.dimension}:${msg.x},${msg.y},${msg.z}`);
          this.openDoors.delete(`${this.dimension}:${msg.x},${msg.y},${msg.z}`);
        }
        if (msg.blockId === 0 && prev !== 0) {
          this._spawnBreakBurst(msg.x, msg.y, msg.z, prev);
          if (msg.by === this.selfId) sound.playBlock(ITEMS[prev]?.sound || 'stone', true);
        } else if (msg.blockId !== 0 && msg.by === this.selfId) {
          sound.playBlock(ITEMS[msg.blockId]?.sound || 'stone', false);
        }
        break;
      }
      case 'chest_data': {
        if (!this.inWorld || !Array.isArray(msg.slots)) break;
        const ck = `${msg.dim || this.dimension}:${msg.x},${msg.y},${msg.z}`;
        this.chests.set(ck, msg.slots.map((s) => (s && s.id ? s : null)));
        if (this.activeChestKey === ck && !this.isEnderChestOpen && !document.getElementById('inv-modal').classList.contains('hidden')) {
          this.ui.renderInventoryModal();
        }
        break;
      }
      case 'block_reject':
        this.ui.showToast(msg.reason || 'Action rejected');
        break;
      case 'teleport':
        if (msg.dim && msg.dim !== this.dimension) {
          this._applyDimensionSwitch(msg.dim, { x: msg.x, y: msg.y, z: msg.z });
        } else {
          this.player.x = msg.x; this.player.y = msg.y; this.player.z = msg.z;
          this.player.vx = 0; this.player.vy = 0; this.player.vz = 0;
          this.player.fallPeakY = msg.y;
        }
        break;
      case 'chat':
        this.ui.addChatLine(msg);
        break;
      case 'error':
        this.ui.showToast(msg.message || 'Server error');
        break;
    }
  }

  _upsertRemotePlayer(p) {
    let av = this.remotePlayers.get(p.id);
    if (!av) {
      av = createSteveAvatar(p.name, p.color, true);
      av.root.position.set(p.x, p.y, p.z);
      av.tx = p.x; av.ty = p.y; av.tz = p.z; av.tyaw = p.yaw || 0; av.tpitch = p.pitch || 0;
      this.scene.add(av.root);
      this.remotePlayers.set(p.id, av);
    } else {
      av.tx = p.x; av.ty = p.y; av.tz = p.z;
      av.tyaw = p.yaw || 0; av.tpitch = p.pitch || 0;
      if (p.swing) av.swing = 1.0;
    }
  }

  _disposeRemote(av) {
    this.scene.remove(av.root);
    av.shirtMat.dispose();
    if (av.label) { av.label.material.map.dispose(); av.label.material.dispose(); }
  }

  _clearRemotePlayers() {
    for (const av of this.remotePlayers.values()) this._disposeRemote(av);
    this.remotePlayers.clear();
  }

  // -------------------------------------------------------------------------
  // Block Breaking (Progressive Cracks), Placing, Eating & Interaction
  // -------------------------------------------------------------------------
  _spawnBreakBurst(bx, by, bz, blockId) {
    const it = ITEMS[blockId];
    let hex = 0xaaaaaa;
    if (it?.isBlock) {
      const t = it.faces.side;
      const d = actx.getImageData((t % ATLAS_COLS) * TILE_PX + 16, Math.floor(t / ATLAS_COLS) * TILE_PX + 16, 1, 1).data;
      if (d[3] > 20) hex = (d[0] << 16) | (d[1] << 8) | d[2];
    }
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.mesh.material.color.setHex(hex);
      p.mesh.position.set(bx + 0.25 + Math.random() * 0.5, by + 0.25 + Math.random() * 0.5, bz + 0.25 + Math.random() * 0.5);
      p.vx = (Math.random() - 0.5) * 3.6; p.vy = 1.8 + Math.random() * 2.5; p.vz = (Math.random() - 0.5) * 3.6;
      p.life = 0.28 + Math.random() * 0.18;
      p.mesh.visible = true;
    }
  }

  _finishBreakBlock(bx, by, bz) {
    if (by === 0) { this.ui.showToast('Bedrock is unbreakable!'); return; }
    const oldId = this.world.getBlock(bx, by, bz);
    if (oldId === 0) return;
    const def = ITEMS[oldId];
    const bkey = `${this.dimension}:${bx},${by},${bz}`;

    // Drop any stored Chest contents before removing the chest
    if (oldId === 29 && this.chests.has(bkey)) {
      const slots = this.chests.get(bkey);
      if (this.gameMode === 'survival' && Array.isArray(slots)) {
        slots.forEach((s) => { if (s && s.id && s.count > 0) this.entities.spawnDrop(s.id, s.count, bx + 0.5, by + 0.4, bz + 0.5); });
      }
      this.chests.delete(bkey);
      if (this.activeChestKey === bkey) this.closeActiveChest();
    }
    this.openDoors.delete(bkey);

    if (this.isMultiplayer) {
      this.wsSend({ type: 'block_set', dim: this.dimension, x: bx, y: by, z: bz, blockId: 0 });
    } else {
      this.world.setBlock(bx, by, bz, 0, true);
      this._spawnBreakBurst(bx, by, bz, oldId);
      sound.playBlock(def?.sound || 'stone', true);
    }

    // Drop item + XP in Survival!
    if (this.gameMode === 'survival' && def && def.dropId > 0) {
      this.entities.spawnDrop(def.dropId, def.dropCount || 1, bx + 0.5, by + 0.3, bz + 0.5);
      if (oldId >= 38 && oldId <= 42) this._addXP(0.25);
    }
  }

  _addXP(amount) {
    this.player.xp += amount;
    while (this.player.xp >= 1) {
      this.player.xp -= 1;
      this.player.level += 1;
      sound.playPickup();
    }
  }

  dropItemFromPlayer(id, count) {
    _lookDir.set(0, 0, -1).applyEuler(_camEuler).normalize();
    this.entities.spawnDrop(id, count, this.player.x + _lookDir.x * 1.4, this.player.y + 1.1, this.player.z + _lookDir.z * 1.4);
  }

  startMiningOrAttack() {
    if (!this.inWorld || this.player.health <= 0) return;
    sound.unlock();
    this.player.swingAnim = 1.0;

    // 1. Check mob melee attack first (with Sharpness / Strength / Knockback enchantments!)
    _lookDir.set(0, 0, -1).applyEuler(_camEuler).normalize();
    const heldSlot = this.inventory[this.selectedSlot];
    const baseDmg = (heldSlot && ITEMS[heldSlot.id]?.damage) || 2;
    const enchDmg = getSlotEnchant(heldSlot, 'sharpness') * 1.5 + getSlotEnchant(heldSlot, 'impaling') * 2 + this.effects.level('strength') * 3;
    const knock = 1 + getSlotEnchant(heldSlot, 'knockback') * 0.7;
    const res = this.entities.tryAttackMob(this.player.x, this.player.y + EYE_STAND, this.player.z, _lookDir.x, _lookDir.y, _lookDir.z, baseDmg + enchDmg, knock);
    if (res) {
      if (res === 'boss_killed') { this._addXP(10.0); this.ui.showToast('Boss Defeated! +10 Levels!'); }
      else if (res === 'killed') this._addXP(0.35);
      return;
    }

    // Adventure mode restricts breaking blocks
    if (this.gameMode === 'adventure') { this.ui.showToast('Adventure Mode: Cannot break blocks'); return; }

    // 2. Start mining targeted block
    this.mining.active = true;
    if (this.gameMode === 'creative' && this.targetHit.hit) {
      this._finishBreakBlock(this.targetHit.bx, this.targetHit.by, this.targetHit.bz);
      this.mining.progress = 0;
    }
  }

  stopMining() {
    this.mining.active = false;
    this.mining.progress = 0;
    this.crackBox.visible = false;
  }

  doUseOrPlace() {
    if (!this.inWorld || this.player.health <= 0) return;
    sound.unlock();
    this.player.swingAnim = 1.0;

    _lookDir.set(0, 0, -1).applyEuler(_camEuler).normalize();

    // 1. Check Villager Trading interaction!
    const interactMob = this.entities.findInteractMob(this.player.x, this.player.y + EYE_STAND, this.player.z, _lookDir.x, _lookDir.y, _lookDir.z);
    if (interactMob && interactMob.spec.interactive === 'trade') {
      this.ui.openInventory('trade');
      return;
    }

    const slot = this.inventory[this.selectedSlot];
    const item = slot ? ITEMS[slot.id] : null;

    // 2. Check interactive block (Crafting, Furnace, Chest, Ender Chest, Anvil, Brewing, Enchanting, Door, Bed, Lever, Lamp, Beacon, Jukebox)
    if (this.targetHit.hit && (!this.player.sneaking || !item?.isBlock)) {
      const { bx, by, bz } = this.targetHit;
      const hitId = this.world.getBlock(bx, by, bz);
      const hitBlock = ITEMS[hitId];
      if (hitBlock?.interactive === 'crafting') { this.ui.openInventory('table'); return; }
      if (hitBlock?.interactive === 'furnace') { this.ui.openInventory('furnace'); return; }
      if (hitBlock?.interactive === 'brewing') { this.ui.openInventory('brewing'); return; }
      if (hitBlock?.interactive === 'enchant') { this.ui.openInventory('enchant'); return; }
      if (hitBlock?.interactive === 'anvil') { this.ui.openInventory('anvil'); return; }
      if (hitBlock?.interactive === 'chest') {
        const ck = `${this.dimension}:${bx},${by},${bz}`;
        this.isEnderChestOpen = false;
        this.activeChestKey = ck;
        this.activeChestPos = { dim: this.dimension, x: bx, y: by, z: bz };
        if (!this.chests.has(ck)) {
          const initSlots = this._makeInitialChestLoot(bx, by, bz);
          this.chests.set(ck, initSlots);
          if (this.isMultiplayer) this.wsSend({ type: 'chest_open', dim: this.dimension, x: bx, y: by, z: bz, initSlots });
        } else if (this.isMultiplayer) {
          this.wsSend({ type: 'chest_open', dim: this.dimension, x: bx, y: by, z: bz });
        }
        sound.playBlock('wood', false);
        this.ui.openInventory('chest');
        return;
      }
      if (hitBlock?.interactive === 'ender_chest') {
        this.isEnderChestOpen = true;
        this.activeChestKey = 'ender';
        this.activeChestPos = null;
        this.enderChest = this._loadEnderChest();
        sound.playBlock('stone', false);
        this.ui.openInventory('ender_chest');
        return;
      }
      if (hitBlock?.interactive === 'door') {
        const dk = `${this.dimension}:${bx},${by},${bz}`;
        const nowOpen = !this.openDoors.has(dk);
        if (nowOpen) this.openDoors.add(dk);
        else this.openDoors.delete(dk);
        sound.playBlock('wood', !nowOpen);
        this.ui.showItemToast(nowOpen ? 'Door Opened' : 'Door Closed');
        return;
      }
      if (hitBlock?.interactive === 'bed') {
        this.customSpawn = { x: bx + 0.5, y: by + 1.2, z: bz + 0.5 };
        if (this.isMultiplayer) this.wsSend({ type: 'chat', text: '/spawnpoint' });
        if (this.sky.worldTime > 12000) {
          if (this.isMultiplayer) this.wsSend({ type: 'chat', text: '/time set day' });
          else this.sky.worldTime = 1000;
          this.ui.showToast('Slept through the night! Spawnpoint set.');
        } else {
          this.ui.showToast('Respawn point set!');
        }
        return;
      }
      if (hitBlock?.interactive === 'lever') {
        const lk = `${bx},${by},${bz}`;
        const nextOn = !this.leverStates.get(lk);
        this.leverStates.set(lk, nextOn);
        sound.playClick();
        pulseRedstoneAround(this.world, bx, by, bz, nextOn, (x, y, z, id) => this._setBlockUnified(x, y, z, id, true), (tx, ty, tz) => this._igniteTNT(tx, ty, tz));
        this.ui.showToast(nextOn ? 'Redstone: ON' : 'Redstone: OFF');
        return;
      }
      if (hitBlock?.interactive === 'lamp') {
        this._setBlockUnified(bx, by, bz, hitId === 197 ? 198 : 197);
        sound.playClick(); return;
      }
      if (hitBlock?.interactive === 'beacon') {
        this.effects.add('speed', 120, 2); this.effects.add('haste', 120, 2); this.effects.add('regeneration', 60, 1);
        sound.playPickup(); this.ui.showToast('Beacon Power Activated!'); return;
      }
      if (hitBlock?.interactive === 'jukebox') {
        sound.playPickup(); this.ui.showToast('Now Playing: C418 - Cat'); return;
      }
      // Flint & Steel on TNT ignites TNT!
      if (hitId === 30 && item?.specialUse === 'flint_steel') {
        this._igniteTNT(bx, by, bz); return;
      }
    }

    if (!item) return;

    // 3. Drink Potions / Eat Food (with Status Effects!)
    if (item.potion) {
      const res = this.effects.add(item.potion.effect, item.potion.dur, item.potion.amp);
      if (res === 'instant_heal') this.player.health = Math.min(20, this.player.health + 8);
      if (item.food) this.player.hunger = Math.min(20, this.player.hunger + item.food);
      sound.playEat();
      this.ui.showToast(`Used ${item.name}!`);
      if (this.gameMode === 'survival') { slot.count -= 1; if (slot.count <= 0) this.inventory[this.selectedSlot] = null; this.ui.renderHotbar(); this._updateHeldMesh(); }
      return;
    }
    if (item.specialUse === 'milk') {
      this.effects.clear(); sound.playEat(); this.ui.showToast('Cleared all status effects'); return;
    }
    if (item.food > 0 && this.gameMode === 'survival' && (this.player.hunger < 20 || this.player.health < 20)) {
      this.player.hunger = Math.min(20, this.player.hunger + item.food);
      this.player.health = Math.min(20, this.player.health + Math.ceil(item.food / 2));
      slot.count -= 1; if (slot.count <= 0) this.inventory[this.selectedSlot] = null;
      sound.playEat(); this.ui.renderHotbar(); this._updateHeldMesh(); return;
    }

    // 4. Special Bedrock 1.8.0 Tools & Projectiles (Trident, Bow, Pearl, Snowball, Firework, Flint & Steel, Hoe, Buckets, Fishing Rod!)
    if (item.projectile || item.id === 118) {
      const kind = item.id === 118 ? 'arrow' : item.projectile;
      if (kind === 'firework' && this.armor.chest?.id === 265 && !this.player.onGround) {
        // Elytra Firework Rocket Boost!
        this.player.vx = _lookDir.x * 19; this.player.vy = _lookDir.y * 14 + 3; this.player.vz = _lookDir.z * 19;
        sound.playMob('creeper_hiss');
      }
      const speed = kind === 'trident' ? 24 : kind === 'arrow' ? 28 : 19;
      const dmg = kind === 'trident' ? 9 + getSlotEnchant(slot, 'impaling') * 2 : kind === 'arrow' ? 6 : 1;
      const loyalty = kind === 'trident' ? Math.max(1, getSlotEnchant(slot, 'loyalty')) : 0;
      this.entities.spawnProjectile(kind, this.player.x, this.player.y + EYE_STAND, this.player.z, _lookDir.x * speed, _lookDir.y * speed + 2, _lookDir.z * speed, { damage: dmg, loyalty });
      sound.playClick();
      if (this.gameMode === 'survival' && kind !== 'trident' && item.id !== 118) {
        slot.count -= 1; if (slot.count <= 0) this.inventory[this.selectedSlot] = null;
        this.ui.renderHotbar(); this._updateHeldMesh();
      }
      return;
    }
    if (item.specialUse === 'fishing') {
      sound.playSplash();
      const catchRoll = Math.random();
      const loot = catchRoll > 0.92 ? 300 : catchRoll > 0.72 ? 301 : 292;
      addItemToSlots(this.inventory, loot, 1);
      this.ui.renderHotbar(); this.ui.showToast(`Caught ${ITEMS[loot].name}!`);
      return;
    }
    if (item.specialUse === 'hoe' && this.targetHit.hit) {
      const b = this.world.getBlock(this.targetHit.bx, this.targetHit.by, this.targetHit.bz);
      if (b === 1 || b === 2) { this._setBlockUnified(this.targetHit.bx, this.targetHit.by, this.targetHit.bz, 155); sound.playBlock('grass', true); return; }
    }
    if (item.specialUse === 'flint_steel' && this.targetHit.hit) {
      const px = this.targetHit.bx + this.targetHit.nx, py = this.targetHit.by + this.targetHit.ny, pz = this.targetHit.bz + this.targetHit.nz;
      const litPortal = tryIgniteNetherPortal(this.world, px, py, pz, (x, y, z, id) => this._setBlockUnified(x, y, z, id, true));
      if (litPortal) { sound.playPickup(); this.ui.showToast('Nether Portal Ignited!'); return; }
      this._setBlockUnified(px, py, pz, 87); sound.playClick(); return;
    }
    if ((item.specialUse === 'water_bucket' || item.specialUse === 'lava_bucket') && this.targetHit.hit) {
      const px = this.targetHit.bx + this.targetHit.nx, py = this.targetHit.by + this.targetHit.ny, pz = this.targetHit.bz + this.targetHit.nz;
      this._setBlockUnified(px, py, pz, item.specialUse === 'water_bucket' ? 12 : 72);
      sound.playSplash(); return;
    }

    // 5. Equip Armor / Elytra / Turtle Shell directly on USE!
    if (item.armorSlot) {
      const prev = this.armor[item.armorSlot];
      this.armor[item.armorSlot] = { id: item.id, count: 1, enchants: slot.enchants };
      this.inventory[this.selectedSlot] = prev || null;
      sound.playClick(); this.ui.renderHotbar(); this._updateHeldMesh();
      this.ui.showItemToast(`Equipped ${item.name}`);
      return;
    }

    // 6. Place Block
    if (!item.isBlock || !this.targetHit.hit) return;
    const px = this.targetHit.bx + this.targetHit.nx, py = this.targetHit.by + this.targetHit.ny, pz = this.targetHit.bz + this.targetHit.nz;
    if (py < 0 || py >= WORLD_H) return;
    if (item.solid) {
      const ox = (this.player.x + PLAYER_RADIUS > px) && (this.player.x - PLAYER_RADIUS < px + 1);
      const oz = (this.player.z + PLAYER_RADIUS > pz) && (this.player.z - PLAYER_RADIUS < pz + 1);
      const oy = (this.player.y + PLAYER_HEIGHT > py) && (this.player.y < py + (item.shape === 'slab' ? 0.5 : 1));
      if (ox && oy && oz) return;
    }
    this._setBlockUnified(px, py, pz, item.id);
    if (!this.isMultiplayer) sound.playBlock(item.sound || 'stone', false);
    if (item.id === 196 || item.id === 153) {
      pulseRedstoneAround(this.world, px, py, pz, true, (x, y, z, id) => this._setBlockUnified(x, y, z, id, true), (tx, ty, tz) => this._igniteTNT(tx, ty, tz));
    }
    if (this.gameMode === 'survival') {
      slot.count -= 1; if (slot.count <= 0) this.inventory[this.selectedSlot] = null;
      this.ui.renderHotbar(); this._updateHeldMesh();
    }
  }

  _damagePlayer(rawDmg, knockX = 0, knockZ = 0, reason = 'You were defeated.') {
    if (this.gameMode !== 'survival' || this.player.hurtCd > 0 || this.player.health <= 0) return;
    const armor = this.getTotalArmorPoints();
    const dmg = Math.max(1, Math.round(rawDmg * (1 - armor * 0.035)));
    this.player.health = Math.max(0, this.player.health - dmg);
    this.player.hurtCd = 0.55;
    sound.playHurt();

    const kl = Math.hypot(knockX, knockZ);
    if (kl > 0.01) {
      this.player.vx += (knockX / kl) * 5.2;
      this.player.vz += (knockZ / kl) * 5.2;
      this.player.vy = Math.max(this.player.vy, 4.2);
    }

    const vig = document.getElementById('damage-vignette');
    vig.style.opacity = '1';
    setTimeout(() => { vig.style.opacity = '0'; }, 180);

    if (this.player.health <= 0) {
      this.stopMining();
      if (document.pointerLockElement) document.exitPointerLock();
      document.getElementById('death-reason').textContent = reason;
      document.getElementById('death-modal').classList.remove('hidden');
    }
  }

  // -------------------------------------------------------------------------
  // Authentic MCPE Multi-Touch Controls (D-Pad + Joystick) & Desktop Controls
  // -------------------------------------------------------------------------
  _initInputControls() {
    this.keys = Object.create(null);
    this.touch = {
      dpad: { up: false, down: false, left: false, right: false },
      joyId: null, joyOx: 0, joyOy: 0, joyX: 0, joyY: 0,
      lookId: null, lookX: 0, lookY: 0,
      jumpHeld: false, downHeld: false, lastJumpTap: 0
    };

    // Classic MCPE D-Pad buttons
    document.querySelectorAll('.dpad-btn').forEach((btn) => {
      const dir = btn.dataset.dir;
      if (dir === 'sneak') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault(); e.stopPropagation();
          this.player.sneaking = !this.player.sneaking;
          btn.classList.toggle('active', this.player.sneaking);
        });
        return;
      }
      const setDir = (on) => { this.touch.dpad[dir] = on; btn.classList.toggle('active', on); };
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sound.unlock(); setDir(true); });
      btn.addEventListener('pointerup', () => setDir(false));
      btn.addEventListener('pointercancel', () => setDir(false));
      btn.addEventListener('pointerleave', () => setDir(false));
    });

    // Optional Virtual Joystick (Left Touch Zone when joystick mode selected)
    const leftZone = document.getElementById('touch-left-zone');
    const rightZone = document.getElementById('touch-right-zone');
    const joyBase = document.getElementById('joystick-base');
    const joyKnob = document.getElementById('joystick-knob');

    const updateJoy = (dx, dy) => {
      const maxR = 42, len = Math.hypot(dx, dy), cl = Math.min(len, maxR), ang = Math.atan2(dy, dx);
      const kx = len > 0 ? Math.cos(ang) * cl : 0, ky = len > 0 ? Math.sin(ang) * cl : 0;
      joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
      this.touch.joyX = kx / maxR; this.touch.joyY = ky / maxR;
    };

    leftZone.addEventListener('touchstart', (e) => {
      if (!this.inWorld || this.settings.controlStyle !== 'joystick') return;
      e.preventDefault(); sound.unlock();
      if (this.touch.joyId !== null) return;
      const t = e.changedTouches[0];
      this.touch.joyId = t.identifier;
      const r = joyBase.getBoundingClientRect();
      this.touch.joyOx = r.left + r.width / 2;
      this.touch.joyOy = r.top + r.height / 2;
      updateJoy(t.clientX - this.touch.joyOx, t.clientY - this.touch.joyOy);
    }, { passive: false });

    leftZone.addEventListener('touchmove', (e) => {
      if (this.touch.joyId === null) return;
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.touch.joyId) { updateJoy(t.clientX - this.touch.joyOx, t.clientY - this.touch.joyOy); break; }
      }
    }, { passive: false });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.touch.joyId) {
          this.touch.joyId = null; this.touch.joyX = 0; this.touch.joyY = 0;
          joyKnob.style.transform = 'translate(0,0)';
        }
      }
    };
    leftZone.addEventListener('touchend', endJoy, { passive: false });
    leftZone.addEventListener('touchcancel', endJoy, { passive: false });

    // Right Zone: Look around (multi-touch safe!)
    rightZone.addEventListener('touchstart', (e) => {
      if (!this.inWorld) return;
      e.preventDefault(); sound.unlock();
      if (this.touch.lookId !== null) return;
      const t = e.changedTouches[0];
      this.touch.lookId = t.identifier; this.touch.lookX = t.clientX; this.touch.lookY = t.clientY;
    }, { passive: false });

    rightZone.addEventListener('touchmove', (e) => {
      if (this.touch.lookId === null) return;
      e.preventDefault();
      const sens = 0.0052 * this.settings.touchSens;
      for (const t of e.changedTouches) {
        if (t.identifier === this.touch.lookId) {
          const dx = t.clientX - this.touch.lookX, dy = t.clientY - this.touch.lookY;
          this.touch.lookX = t.clientX; this.touch.lookY = t.clientY;
          this.player.yaw -= dx * sens;
          this.player.pitch += (this.settings.invertY ? 1 : -1) * dy * sens;
          this.player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.player.pitch));
          break;
        }
      }
    }, { passive: false });

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.touch.lookId) this.touch.lookId = null;
      }
    };
    rightZone.addEventListener('touchend', endLook, { passive: false });
    rightZone.addEventListener('touchcancel', endLook, { passive: false });

    // Right Thumb Action Buttons
    const btnJump = document.getElementById('btn-jump');
    const btnDown = document.getElementById('btn-fly-down');
    const btnBreak = document.getElementById('btn-break');
    const btnPlace = document.getElementById('btn-place');

    btnJump.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); sound.unlock();
      const now = performance.now();
      if (this.gameMode === 'creative' && now - this.touch.lastJumpTap < 280) {
        this.player.flying = !this.player.flying;
        this.player.vy = 0;
        this._updateFlyControlsUI();
        this.ui.showItemToast(this.player.flying ? 'Flying: ON' : 'Flying: OFF');
      }
      this.touch.lastJumpTap = now;
      this.touch.jumpHeld = true; btnJump.classList.add('pressed');
    });
    const endJump = () => { this.touch.jumpHeld = false; btnJump.classList.remove('pressed'); };
    btnJump.addEventListener('pointerup', endJump); btnJump.addEventListener('pointercancel', endJump); btnJump.addEventListener('pointerleave', endJump);

    btnDown.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.touch.downHeld = true; btnDown.classList.add('pressed'); });
    const endDown = () => { this.touch.downHeld = false; btnDown.classList.remove('pressed'); };
    btnDown.addEventListener('pointerup', endDown); btnDown.addEventListener('pointercancel', endDown); btnDown.addEventListener('pointerleave', endDown);

    btnBreak.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); btnBreak.classList.add('pressed'); this.startMiningOrAttack(); });
    const endBreak = () => { btnBreak.classList.remove('pressed'); this.stopMining(); };
    btnBreak.addEventListener('pointerup', endBreak); btnBreak.addEventListener('pointercancel', endBreak); btnBreak.addEventListener('pointerleave', endBreak);

    btnPlace.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); btnPlace.classList.add('pressed'); this.doUseOrPlace(); });
    const endPlace = () => btnPlace.classList.remove('pressed');
    btnPlace.addEventListener('pointerup', endPlace); btnPlace.addEventListener('pointercancel', endPlace); btnPlace.addEventListener('pointerleave', endPlace);

    // Top Center HUD Buttons (Chat & Camera Perspective Toggle)
    const chatBar = document.getElementById('chat-bar');
    const chatInput = document.getElementById('chat-input');
    document.getElementById('btn-hud-chat').addEventListener('click', () => {
      sound.playClick();
      if (document.pointerLockElement) document.exitPointerLock();
      chatBar.classList.toggle('hidden');
      if (!chatBar.classList.contains('hidden')) setTimeout(() => chatInput.focus(), 40);
    });
    document.getElementById('btn-chat-close').addEventListener('click', () => chatBar.classList.add('hidden'));
    chatBar.addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = chatInput.value.trim();
      if (txt) {
        if (txt.startsWith('/')) this.runCommand(txt);
        else if (this.isMultiplayer) this.wsSend({ type: 'chat', text: txt });
        else this.ui.addChatLine({ from: this.playerName, color: this.playerColor, text: txt });
      }
      chatInput.value = '';
      chatBar.classList.add('hidden');
    });

    document.getElementById('btn-hud-cam').addEventListener('click', () => {
      sound.playClick();
      this.settings.perspective = (this.settings.perspective + 1) % 3;
      this.applySettings();
      this.ui.showItemToast(['First Person', 'Third Person Back', 'Third Person Front'][this.settings.perspective]);
    });

    // Desktop Keyboard & Pointer Lock
    window.addEventListener('keydown', (e) => {
      if (!this.inWorld) return;
      if (document.activeElement === chatInput) { if (e.key === 'Escape') chatBar.classList.add('hidden'); return; }
      const invOpen = !document.getElementById('inv-modal').classList.contains('hidden');
      if (invOpen) { if (e.key === 'Escape' || e.key.toLowerCase() === 'e') this.ui.closeInventory(); return; }

      const k = e.key.toLowerCase();
      if (k === ' ' && !this.keys[' '] && this.gameMode === 'creative') {
        const now = performance.now();
        if (now - this.touch.lastJumpTap < 280) {
          this.player.flying = !this.player.flying; this.player.vy = 0; this._updateFlyControlsUI();
        }
        this.touch.lastJumpTap = now;
      }
      this.keys[k] = true;

      if (k === 't' || k === 'enter') { e.preventDefault(); chatBar.classList.remove('hidden'); setTimeout(() => chatInput.focus(), 30); }
      else if (k === 'e') { e.preventDefault(); this.ui.openInventory('inventory'); }
      else if (k === 'f5') { e.preventDefault(); this.settings.perspective = (this.settings.perspective + 1) % 3; this.applySettings(); }
      else if (k === 'escape') { this.ui.openPause(); }
      else if (k >= '1' && k <= '9') { this.selectHotbarSlot(parseInt(k, 10) - 1); }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });

    const tryPointerLock = () => {
      try {
        const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {}
    };
    const lockDesk = (e) => {
      if (!this.inWorld || e.button !== 0) return;
      sound.unlock();
      if (!document.pointerLockElement) tryPointerLock();
    };
    leftZone.addEventListener('mousedown', lockDesk);
    rightZone.addEventListener('mousedown', lockDesk);
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.inWorld) return;
      sound.unlock();
      if (!document.pointerLockElement) { if (e.button === 0) tryPointerLock(); return; }
      if (e.button === 0) this.startMiningOrAttack();
      else if (e.button === 2) this.doUseOrPlace();
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.stopMining(); });
    window.addEventListener('contextmenu', (e) => { if (this.inWorld) e.preventDefault(); });
    window.addEventListener('mousemove', (e) => {
      if (!this.inWorld || document.pointerLockElement !== this.canvas) return;
      const sens = 0.0023 * this.settings.mouseSens;
      this.player.yaw -= e.movementX * sens;
      this.player.pitch += (this.settings.invertY ? 1 : -1) * e.movementY * sens;
      this.player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.player.pitch));
    });
    window.addEventListener('wheel', (e) => {
      if (!this.inWorld || !document.getElementById('inv-modal').classList.contains('hidden')) return;
      this.selectHotbarSlot(this.selectedSlot + (e.deltaY > 0 ? 1 : -1));
    }, { passive: true });
    document.addEventListener('gesturestart', (e) => { if (this.inWorld) e.preventDefault(); }, { passive: false });
  }

  _updateFlyControlsUI() {
    document.getElementById('btn-fly-down').classList.toggle('hidden', !this.player.flying);
  }

  _resetTouchState() {
    this.touch.dpad = { up: false, down: false, left: false, right: false };
    this.touch.joyId = null; this.touch.joyX = 0; this.touch.joyY = 0;
    this.touch.lookId = null; this.touch.jumpHeld = false; this.touch.downHeld = false;
    this.stopMining();
  }

  // -------------------------------------------------------------------------
  // Physics, Collision, Raycast & Survival Loop
  // -------------------------------------------------------------------------
  _isSolid(x, y, z) {
    const id = this.world.getBlock(x, y, z);
    if (id === 0) return false;
    if (id === 167 && this.openDoors.has(`${this.dimension}:${x},${y},${z}`)) return false;
    return Boolean(ITEMS[id]?.solid);
  }

  _topY(x, y, z) {
    const it = ITEMS[this.world.getBlock(x, y, z)];
    return y + (it?.shape === 'slab' ? 0.5 : 1.0);
  }

  _collides(px, py, pz) {
    const minX = Math.floor(px - PLAYER_RADIUS), maxX = Math.floor(px + PLAYER_RADIUS);
    const minY = Math.floor(py), maxY = Math.floor(py + PLAYER_HEIGHT - 0.02);
    const minZ = Math.floor(pz - PLAYER_RADIUS), maxZ = Math.floor(pz + PLAYER_RADIUS);
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (!this._isSolid(x, y, z)) continue;
          if (py < this._topY(x, y, z) - 0.001 && py + PLAYER_HEIGHT > y + 0.001) return true;
        }
      }
    }
    return false;
  }

  _voxelRaycast() {
    const eyeH = this.player.sneaking ? EYE_SNEAK : EYE_STAND;
    _lookDir.set(0, 0, -1).applyEuler(_camEuler).normalize();
    _raycaster.set(_tmpVec.set(this.player.x, this.player.y + eyeH, this.player.z), _lookDir);

    const ox = this.player.x, oy = this.player.y + eyeH, oz = this.player.z;
    const dx = _lookDir.x, dy = _lookDir.y, dz = _lookDir.z;
    let bx = Math.floor(ox), by = Math.floor(oy), bz = Math.floor(oz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx === 0 ? 1e9 : Math.abs(1 / dx);
    const tdy = dy === 0 ? 1e9 : Math.abs(1 / dy);
    const tdz = dz === 0 ? 1e9 : Math.abs(1 / dz);
    let tmx = dx === 0 ? 1e9 : ((dx > 0 ? bx + 1 - ox : ox - bx) * tdx);
    let tmy = dy === 0 ? 1e9 : ((dy > 0 ? by + 1 - oy : oy - by) * tdy);
    let tmz = dz === 0 ? 1e9 : ((dz > 0 ? bz + 1 - oz : oz - bz) * tdz);

    let nx = 0, ny = 0, nz = 0, dist = 0;
    this.targetHit.hit = false;
    for (let i = 0; i < 30; i++) {
      if (dist > MAX_REACH) break;
      const id = this.world.getBlock(bx, by, bz);
      if (id !== 0 && id !== 12 && id !== 72) {
        this.targetHit.hit = true;
        this.targetHit.bx = bx; this.targetHit.by = by; this.targetHit.bz = bz;
        this.targetHit.nx = nx; this.targetHit.ny = ny; this.targetHit.nz = nz;
        return;
      }
      if (tmx < tmy) {
        if (tmx < tmz) { dist = tmx; bx += sx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
        else { dist = tmz; bz += sz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
      } else {
        if (tmy < tmz) { dist = tmy; by += sy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
        else { dist = tmz; bz += sz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
      }
    }
  }

  _stepPhysics(dt) {
    const p = this.player;
    if (p.health <= 0) return;

    p.hurtCd = Math.max(0, p.hurtCd - dt);
    p.lavaCd = Math.max(0, p.lavaCd - dt);

    const sneak = p.sneaking || Boolean(this.keys['shift']);
    let moveX = this.touch.joyX, moveZ = this.touch.joyY;
    if (this.touch.dpad.up || this.keys['w'] || this.keys['arrowup']) moveZ -= 1;
    if (this.touch.dpad.down || this.keys['s'] || this.keys['arrowdown']) moveZ += 1;
    if (this.touch.dpad.left || this.keys['a'] || this.keys['arrowleft']) moveX -= 1;
    if (this.touch.dpad.right || this.keys['d'] || this.keys['arrowright']) moveX += 1;
    const mLen = Math.hypot(moveX, moveZ);
    if (mLen > 1) { moveX /= mLen; moveZ /= mLen; }

    const sinY = Math.sin(p.yaw), cosY = Math.cos(p.yaw);
    _moveFwd.set(-sinY, 0, -cosY);
    _moveRight.set(cosY, 0, -sinY);

    const feetB = this.world.getBlock(Math.floor(p.x), Math.floor(p.y + 0.25), Math.floor(p.z));
    const headB = this.world.getBlock(Math.floor(p.x), Math.floor(p.y + EYE_STAND), Math.floor(p.z));
    const wasInWater = p.inWater;
    p.inWater = (feetB === 12 || headB === 12);
    p.inLava = (feetB === 72 || headB === 72);
    if (p.inWater && !wasInWater) sound.playSplash();

    // Status effects speed / jump / elytra / scaffolding / portal travel!
    this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    this.effects.update(dt, p, (dmg, reason) => this._damagePlayer(dmg, 0, 0, reason));
    if (this.armor.head?.id === 278 && !p.inWater) this.effects.add('water_breathing', 10, 1); // Turtle Shell!

    const effSpeed = 1 + this.effects.level('speed') * 0.25 - this.effects.level('slowness') * 0.2 + (p.inWater && (this.effects.has('dolphins_grace') || this.effects.has('conduit_power')) ? 0.65 : 0);
    const inScaff = (feetB === 166 || feetB === 86);
    const baseSpd = (p.flying ? 9.5 : (p.inWater ? 3.4 : (sneak ? 2.1 : 5.1))) * Math.max(0.4, effSpeed);
    const wishVx = (_moveRight.x * moveX - _moveFwd.x * moveZ) * baseSpd;
    const wishVz = (_moveRight.z * moveX - _moveFwd.z * moveZ) * baseSpd;
    const blend = Math.min(1, (p.onGround || p.flying ? 16 : 6) * dt);
    p.vx += (wishVx - p.vx) * blend;
    p.vz += (wishVz - p.vz) * blend;

    const jumpHeld = this.touch.jumpHeld || Boolean(this.keys[' ']);
    const downHeld = this.touch.downHeld || Boolean(this.keys['shift']);
    const wearingElytra = (this.armor.chest?.id === 265);

    if (p.flying) {
      const targetVy = jumpHeld ? 7.0 : (downHeld ? -7.0 : 0);
      p.vy += (targetVy - p.vy) * Math.min(1, 14 * dt);
      p.fallPeakY = p.y;
    } else if (inScaff) {
      p.vy = jumpHeld ? 4.5 : (sneak ? 0 : -1.8);
      p.fallPeakY = p.y;
    } else if (wearingElytra && !p.onGround && jumpHeld && p.vy < 0) {
      // Smooth Elytra Gliding!
      p.vy = Math.max(p.vy - 3.5 * dt, -2.2);
      p.vx += _moveFwd.x * 11 * dt; p.vz += _moveFwd.z * 11 * dt;
      p.fallPeakY = p.y;
    } else if (p.inWater || p.inLava) {
      p.vy -= 5.8 * dt;
      if (jumpHeld) p.vy = 3.6;
      if (p.vy < -3.2) p.vy = -3.2;
      p.fallPeakY = p.y;
    } else {
      const grav = this.effects.has('slow_falling') ? 4.2 : 22.5;
      p.vy -= grav * dt;
      if (p.vy < (this.effects.has('slow_falling') ? -2.8 : -28)) p.vy = this.effects.has('slow_falling') ? -2.8 : -28;
      if (jumpHeld && p.onGround) {
        p.vy = 7.9 + this.effects.level('jump_boost') * 1.6;
        p.onGround = false;
      }
    }

    // Dimension Portal Teleport (Nether Portal 201 / End Portal 203)!
    if (this.portalCooldown <= 0) {
      if (feetB === 201 || headB === 201) {
        this.travelToDimension(this.dimension === 'nether' ? 'overworld' : 'nether');
        return;
      }
      if (feetB === 203 || headB === 203) {
        this.travelToDimension(this.dimension === 'end' ? 'overworld' : 'end');
        return;
      }
    }

    // X sweep + Authentic MCPE Auto-Jump & Sneak Edge Guard!
    const oldX = p.x, oldZ = p.z;
    let nextX = p.x + p.vx * dt;
    if (this.worldType === 'old') nextX = Math.max(-127.5, Math.min(127.5, nextX));
    if (!this._collides(nextX, p.y, p.z)) {
      if (!(sneak && p.onGround && !this._collides(nextX, p.y - 0.6, p.z))) p.x = nextX;
      else p.vx = 0;
    } else if (!p.flying && p.onGround && !this._collides(nextX, p.y + 0.55, p.z)) {
      p.x = nextX; p.y += 0.52; // Smooth slab step
    } else if (!p.flying && p.onGround && this.settings.autoJump && !sneak && !this._collides(nextX, p.y + 1.05, p.z)) {
      p.vy = 7.9; p.onGround = false; // Authentic MCPE Auto-Jump!
    } else { p.vx = 0; }

    let nextZ = p.z + p.vz * dt;
    if (this.worldType === 'old') nextZ = Math.max(-127.5, Math.min(127.5, nextZ));
    if (!this._collides(p.x, p.y, nextZ)) {
      if (!(sneak && p.onGround && !this._collides(p.x, p.y - 0.6, nextZ))) p.z = nextZ;
      else p.vz = 0;
    } else if (!p.flying && p.onGround && !this._collides(p.x, p.y + 0.55, nextZ)) {
      p.z = nextZ; p.y += 0.52;
    } else if (!p.flying && p.onGround && this.settings.autoJump && !sneak && !this._collides(p.x, p.y + 1.05, nextZ)) {
      p.vy = 7.9; p.onGround = false;
    } else { p.vz = 0; }

    // Y sweep + Fall Damage
    const nextY = p.y + p.vy * dt;
    if (!this._collides(p.x, nextY, p.z)) {
      p.y = Math.max(1.0, Math.min(WORLD_H + 24, nextY));
      if (p.y > p.fallPeakY) p.fallPeakY = p.y;
      p.onGround = false;
    } else {
      if (p.vy < 0) {
        const fallDist = p.fallPeakY - p.y;
        const footY = Math.floor(nextY);
        let bestTop = Math.floor(p.y);
        for (let z = Math.floor(p.z - PLAYER_RADIUS); z <= Math.floor(p.z + PLAYER_RADIUS); z++) {
          for (let x = Math.floor(p.x - PLAYER_RADIUS); x <= Math.floor(p.x + PLAYER_RADIUS); x++) {
            if (this._isSolid(x, footY, z)) bestTop = Math.max(bestTop, this._topY(x, footY, z));
          }
        }
        p.y = bestTop;
        p.onGround = true;
        const underLand = this.world.getBlock(Math.floor(p.x), Math.floor(p.y - 0.2), Math.floor(p.z));
        if (underLand === 154 && !sneak && fallDist > 0.6) {
          // Bouncy Slime Block!
          p.vy = Math.min(14, Math.sqrt(fallDist * 28)); p.onGround = false; p.fallPeakY = p.y;
        } else if (fallDist > 3.5 && !p.inWater && !this.effects.has('slow_falling') && this.gameMode === 'survival') {
          const ff = getSlotEnchant(this.armor.feet, 'feather_falling');
          const fd = Math.max(0, Math.floor(fallDist - 3 - ff * 1.2));
          if (fd > 0) this._damagePlayer(fd, 0, 0, 'You fell from a high place.');
        } else if (fallDist > 1.2) {
          sound.playLand();
        }
        p.fallPeakY = p.y;
      }
      p.vy = 0;
    }

    // Footstep sound & view bobbing
    const moved = Math.hypot(p.x - oldX, p.z - oldZ);
    if (p.onGround && moved > 0.002) {
      p.walkDist += moved * 2.1;
      p.stepAccum += moved;
      if (p.stepAccum >= 1.9) {
        p.stepAccum = 0;
        const under = this.world.getBlock(Math.floor(p.x), Math.floor(p.y - 0.2), Math.floor(p.z));
        sound.playStep(ITEMS[under]?.sound || 'grass');
      }
    }

    // Survival vitals (Lava, Magma Block, Drowning, Hunger & Regeneration)
    if (this.gameMode === 'survival') {
      if (p.inLava && p.lavaCd <= 0 && !this.effects.has('fire_resistance')) {
        p.lavaCd = 0.65;
        this._damagePlayer(4, 0, 0, 'You tried to swim in lava.');
      }
      const standingOn = this.world.getBlock(Math.floor(p.x), Math.floor(p.y - 0.15), Math.floor(p.z));
      if (standingOn === 100 && p.onGround && !sneak && p.lavaCd <= 0 && !this.effects.has('fire_resistance')) {
        p.lavaCd = 0.75;
        this._damagePlayer(1, 0, 0, 'The floor was lava.');
      }
      if (headB === 12 && !this.effects.has('water_breathing') && !this.effects.has('conduit_power')) {
        p.air = Math.max(0, p.air - dt * 0.85);
        if (p.air <= 0 && p.hurtCd <= 0) this._damagePlayer(2, 0, 0, 'You drowned.');
      } else {
        p.air = Math.min(10, p.air + dt * 3.5);
      }

      p.hungerTimer += dt * (moved > 0.01 ? 1.8 : 0.35);
      if (p.hungerTimer > 38) {
        p.hungerTimer = 0;
        if (p.hunger > 0 && this.difficulty !== 'peaceful') p.hunger -= 1;
      }

      if ((p.hunger >= 18 || this.difficulty === 'peaceful') && p.health < 20) {
        p.regenTimer += dt;
        if (p.regenTimer >= 3.5) { p.regenTimer = 0; p.health = Math.min(20, p.health + 1); }
      }
    }
  }

  _stepMining(dt) {
    if (!this.mining.active || !this.targetHit.hit) {
      this.crackBox.visible = false;
      this.mining.progress = 0;
      return;
    }
    const { bx, by, bz } = this.targetHit;
    if (bx !== this.mining.bx || by !== this.mining.by || bz !== this.mining.bz) {
      this.mining.bx = bx; this.mining.by = by; this.mining.bz = bz;
      this.mining.progress = 0;
    }
    const blockId = this.world.getBlock(bx, by, bz);
    const heldId = this.inventory[this.selectedSlot]?.id || 0;
    const dur = getBreakDuration(blockId, heldId, this.gameMode);
    if (!Number.isFinite(dur)) { this.crackBox.visible = false; return; }

    this.player.swingAnim = (this.player.swingAnim > 0.1) ? this.player.swingAnim : 0.95;
    this.mining.progress += dt / dur;
    this.mining.tickSound += dt;
    if (this.mining.tickSound >= 0.22) {
      this.mining.tickSound = 0;
      sound.playMineTick(ITEMS[blockId]?.sound || 'stone');
    }

    const stage = Math.min(9, Math.floor(this.mining.progress * 10));
    this.crackMat.map = crackTextures[stage];
    this.crackBox.position.set(bx + 0.5, by + 0.5, bz + 0.5);
    this.crackBox.visible = this.gameMode === 'survival' && this.mining.progress > 0.04;

    if (this.mining.progress >= 1.0) {
      this._finishBreakBlock(bx, by, bz);
      this.mining.progress = 0;
      this.crackBox.visible = false;
    }
  }

  _updateCameraAndAvatars(dt) {
    const p = this.player;
    const eyeH = p.sneaking ? EYE_SNEAK : EYE_STAND;
    _camEuler.set(p.pitch, p.yaw, 0, 'YXZ');

    const persp = this.settings.perspective;
    const bobY = (p.onGround && persp === 0) ? Math.sin(p.walkDist * 2) * 0.032 : 0;

    if (persp === 0) {
      // First Person
      this.camera.quaternion.setFromEuler(_camEuler);
      this.camera.position.set(p.x, p.y + eyeH + bobY, p.z);
      this.handGroup.visible = true;
      this.localAvatar.root.visible = false;
    } else {
      // Third Person Back (1) or Front (2) with wall-collision pullback!
      this.handGroup.visible = false;
      this.localAvatar.root.visible = true;
      this.localAvatar.root.position.set(p.x, p.y, p.z);
      this.localAvatar.root.rotation.y = p.yaw;
      this.localAvatar.head.rotation.x = p.pitch;
      const sw = p.onGround ? Math.sin(p.walkDist * 2.2) * 0.65 : 0;
      this.localAvatar.legL.rotation.x = sw; this.localAvatar.legR.rotation.x = -sw;
      this.localAvatar.armL.rotation.x = -sw * 0.7; this.localAvatar.armR.rotation.x = sw * 0.7;

      const sign = persp === 1 ? 1 : -1;
      _lookDir.set(0, 0, sign).applyEuler(_camEuler).normalize();
      let camDist = 3.8;
      for (let d = 0.4; d <= 3.8; d += 0.25) {
        if (this._isSolid(Math.floor(p.x + _lookDir.x * d), Math.floor(p.y + eyeH + _lookDir.y * d), Math.floor(p.z + _lookDir.z * d))) {
          camDist = Math.max(0.5, d - 0.35);
          break;
        }
      }
      this.camera.position.set(p.x + _lookDir.x * camDist, p.y + eyeH + _lookDir.y * camDist, p.z + _lookDir.z * camDist);
      this.camera.lookAt(p.x, p.y + eyeH, p.z);
    }

    // First-person held item swing
    if (p.swingAnim > 0) p.swingAnim = Math.max(0, p.swingAnim - dt * 5.2);
    const sw = Math.sin(p.swingAnim * Math.PI);
    this.handGroup.position.set(
      0.42 + Math.cos(p.walkDist) * 0.015 - sw * 0.12,
      -0.36 + Math.abs(Math.sin(p.walkDist)) * 0.02 - sw * 0.08,
      -0.62 - sw * 0.12
    );
    this.handGroup.rotation.set(-sw * 0.85, sw * 0.25, sw * 0.25);

    // Smoothly interpolate Multiplayer peers
    const k = Math.min(1, dt * 12);
    for (const av of this.remotePlayers.values()) {
      const dx = av.tx - av.root.position.x, dz = av.tz - av.root.position.z;
      const spd = Math.hypot(dx, dz) / Math.max(dt, 0.016);
      av.root.position.x += dx * k;
      av.root.position.y += (av.ty - av.root.position.y) * k;
      av.root.position.z += dz * k;
      let diff = av.tyaw - av.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      av.root.rotation.y += diff * k;
      av.head.rotation.x += (av.tpitch - av.head.rotation.x) * k;
      if (spd > 0.3) {
        av.walkPhase += dt * 10;
        const s = Math.sin(av.walkPhase) * 0.65;
        av.legL.rotation.x = s; av.legR.rotation.x = -s; av.armL.rotation.x = -s * 0.7;
        if (av.swing <= 0) av.armR.rotation.x = s * 0.7;
      }
      if (av.swing > 0) {
        av.swing = Math.max(0, av.swing - dt * 5);
        av.armR.rotation.x = -Math.sin(av.swing * Math.PI) * 1.45;
      }
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    // Animated Water & Lava texture refresh (~8 FPS)
    const liqFrame = Math.floor(now / 130) & 15;
    if (liqFrame !== this.lastLiquidFrame) {
      this.lastLiquidFrame = liqFrame;
      drawAnimatedLiquids(liqFrame);
      atlasTex.needsUpdate = true;
    }

    const timeSec = now * 0.001;
    chunkUniforms.uTime.value = timeSec;

    if (!this.inWorld) {
      // Live Rotating 3D Panorama behind Main Menu with PBR + Bloom + GPU Particles!
      this.handGroup.visible = false;
      const ang = now * 0.00014;
      this.camera.position.set(Math.cos(ang) * 14, 78, Math.sin(ang) * 14);
      this.camera.lookAt(0, 68, 0);
      this.sky.update(dt, 0, 74, 0, { underwater: false, biome: 'plains', renderDist: 3 });
      this.gpuParticles.update(timeSec, 0, 72, 0, { isNight: false, underwater: false, enabled: this.settings.gpuParticles && this.settings.shaderQuality > 0 });
      this.postfx.render(this.scene, this.camera, {
        sunWorldPos: this.sky.sunWorldPos,
        sunVisibility: this.sky.sunVisibility,
        sunColor: this.sky.sunColor
      });
      return;
    }

    // Advance solo world time & weather
    if (!this.isMultiplayer) {
      this.sky.worldTime = (this.sky.worldTime + dt * 32) % 24000;
      this.autoSaveTimer += dt;
      if (this.autoSaveTimer > 12) { this.autoSaveTimer = 0; this._saveCurrentLocalWorld(); }
    }

    // Time-budgeted Infinite Chunk Streaming (smooth 60 FPS on iPad 9!)
    this.world.updateStreaming(this.player.x, this.player.z, this.settings.renderDist, 5.5);

    this._stepPhysics(dt);
    this._updateCameraAndAvatars(dt);
    this._voxelRaycast();
    this._stepMining(dt);

    // Block Selection Wireframe + Contextual USE Button Label
    const placeLbl = document.querySelector('#btn-place span');
    if (this.targetHit.hit) {
      this.selectBox.visible = true;
      const hi = ITEMS[this.world.getBlock(this.targetHit.bx, this.targetHit.by, this.targetHit.bz)];
      if (hi?.shape === 'slab') {
        this.selectBox.scale.set(1, 0.5, 1);
        this.selectBox.position.set(this.targetHit.bx + 0.5, this.targetHit.by + 0.25, this.targetHit.bz + 0.5);
      } else {
        this.selectBox.scale.set(1, 1, 1);
        this.selectBox.position.set(this.targetHit.bx + 0.5, this.targetHit.by + 0.5, this.targetHit.bz + 0.5);
      }
      if (placeLbl) {
        const held = this.inventory[this.selectedSlot];
        const hDef = held ? ITEMS[held.id] : null;
        const inter = hi?.interactive;
        placeLbl.textContent =
          (inter && (!this.player.sneaking || !hDef?.isBlock)) ? (
            inter === 'crafting' ? 'CRAFT' :
            inter === 'furnace' ? 'SMELT' :
            inter === 'chest' || inter === 'ender_chest' ? 'OPEN' :
            inter === 'brewing' ? 'BREW' :
            inter === 'enchant' ? 'ENCH' :
            inter === 'anvil' ? 'ANVIL' :
            inter === 'bed' ? 'SLEEP' :
            inter === 'door' ? 'DOOR' :
            inter === 'lever' || inter === 'lamp' ? 'FLIP' : 'USE'
          ) : (hDef?.food > 0 || hDef?.potion) ? 'EAT' : hDef?.isBlock ? 'PLACE' : 'USE';
      }
    } else {
      this.selectBox.visible = false;
      if (placeLbl) {
        const held = this.inventory[this.selectedSlot];
        const hDef = held ? ITEMS[held.id] : null;
        placeLbl.textContent = (hDef?.food > 0 || hDef?.potion) ? 'EAT' : 'USE';
      }
    }

    // Update Mobs, Bosses, Projectiles & Drops
    const biome = getBiomeAt(this.worldSeed, Math.floor(this.player.x), Math.floor(this.player.z), this.dimension);
    this.entities.update(dt, this.player, {
      difficulty: this.difficulty,
      gameMode: this.gameMode,
      worldTime: this.sky.worldTime,
      dimension: this.dimension,
      biome,
      onPlayerDamage: (dmg, dx, dz) => this._damagePlayer(dmg, dx, dz, 'You were slain by a mob.'),
      onEffect: (name, dur, amp) => this.effects.add(name, dur, amp),
      onPearlLand: (tx, ty, tz) => { this.player.x = tx; this.player.y = ty; this.player.z = tz; this.player.fallPeakY = ty; sound.playPickup(); },
      onPickup: (id, count) => {
        const added = addItemToSlots(this.inventory, id, count);
        if (added > 0) { this.ui.renderHotbar(); this._updateHeldMesh(); return true; }
        return false;
      },
      onExplode: (ex, ey, ez) => {
        for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const bx = Math.floor(ex + dx), by = Math.floor(ey + dy), bz = Math.floor(ez + dz);
          if (by > 1 && this.world.getBlock(bx, by, bz) !== 11) this._setBlockUnified(bx, by, bz, 0, true);
        }
      }
    });

    // Update Break Particles
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (pt.life <= 0) continue;
      pt.life -= dt;
      if (pt.life <= 0) { pt.mesh.visible = false; continue; }
      pt.vy -= 14 * dt;
      pt.mesh.position.x += pt.vx * dt; pt.mesh.position.y += pt.vy * dt; pt.mesh.position.z += pt.vz * dt;
    }

    // Update Dimension-Aware Sky, Sun, Moon, Stars, Aurora, Clouds, Rain/Snow & Underwater Tint
    const headBlock = this.world.getBlock(Math.floor(this.player.x), Math.floor(this.player.y + EYE_STAND), Math.floor(this.player.z));
    const underwater = (headBlock === 12);
    document.getElementById('underwater-tint').classList.toggle('hidden', !underwater);
    this.sky.update(dt, this.player.x, this.player.y, this.player.z, {
      underwater, biome, renderDist: this.settings.renderDist,
      dimension: this.dimension,
      nightVision: this.effects.has('night_vision'),
      onThunder: () => sound.playThunder()
    });

    // 15 Hz Multiplayer Transform Sync
    if (this.isMultiplayer && now - this.lastNetSend >= 66) {
      this.lastNetSend = now;
      this.wsSend({
        type: 'move',
        x: this.player.x, y: this.player.y, z: this.player.z,
        yaw: this.player.yaw, pitch: this.player.pitch,
        held: this.inventory[this.selectedSlot]?.id || 0,
        swing: this.player.swingAnim > 0.5 ? 1 : 0,
        sneak: this.player.sneaking ? 1 : 0,
        health: this.player.health
      });
    }

    // HUD Status Refresh (~8 Hz)
    if (now - this.lastHudSync >= 120) {
      this.lastHudSync = now;
      this.ui.updateSurvivalHUD({
        gameMode: this.gameMode,
        health: this.player.health,
        hunger: this.player.hunger,
        armor: this.getTotalArmorPoints(),
        air: this.player.air,
        xp: this.player.xp,
        level: this.player.level,
        showCoords: this.settings.showCoords,
        x: this.player.x, y: this.player.y, z: this.player.z,
        biome,
        dimension: this.dimension,
        effects: this.effects.getList(),
        boss: this.entities.getActiveBoss()
      });
    }

    // Update GPU Ambient Particles (Sunlit Dust Motes / Night Fireflies / Underwater Bubbles)
    const isNight = (this.sky.worldTime > 12500 && this.sky.worldTime < 23200);
    this.gpuParticles.update(timeSec, this.player.x, this.player.y, this.player.z, {
      isNight, underwater, enabled: this.settings.gpuParticles && this.settings.shaderQuality > 0
    });

    this.postfx.render(this.scene, this.camera, {
      sunWorldPos: this.sky.sunWorldPos,
      sunVisibility: this.sky.sunVisibility,
      sunColor: this.sky.sunColor
    });
  }
}

new PocketCraftApp();
