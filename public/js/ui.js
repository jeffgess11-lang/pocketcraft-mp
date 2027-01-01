import { ITEMS, ITEM_LIST, getItemIconCanvas } from './blocks.js';
import { HUD_ICONS, steveFaceTex, drawTileSlice, T } from './textures.js';
import { countInventoryItems, canCraftRecipe, getAvailableRecipes, consumeIngredients, addItemToSlots, canFitItemAfterConsume, getIngredientLabel } from './crafting.js';
import { ENCHANTMENTS, applyEnchantToSlot, VILLAGER_TRADES } from './systems.js';
import { sound } from './audio.js';

export const AVATAR_COLORS = [
  '#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#a855f7',
  '#ec4899', '#06b6d4', '#f97316', '#84cc16', '#e2e8f0'
];

const SPLASHES = [
  'Infinite Chunks!', 'Pocket Edition!', 'Now with Caves & Biomes!',
  'Multiplayer Live!', 'Watch out for Creepers!', 'Authentic D-Pad!',
  'Optimized for iPad!', 'Craft & Survive!'
];

export const DEFAULT_SETTINGS = {
  renderDist: 4,
  fov: 72,
  fancyClouds: true,
  smoothLighting: true,
  pixelRatioCap: 1.5,
  perspective: 0,       // 0 = 1st, 1 = 3rd back, 2 = 3rd front
  showCoords: true,
  masterVol: 0.8,
  sfxVol: 0.85,
  musicVol: 0.4,
  controlStyle: 'dpad', // 'dpad' | 'joystick'
  touchSens: 1.0,
  btnScale: 1.0,
  invertY: false,
  autoJump: true,
  mouseSens: 1.0,
  hudOpacity: 1.0,
  hideHud: false,
  shaderQuality: 2,     // 0=Classic Fast, 1=High PBR, 2=Ultra PBR
  hdrBloom: true,
  volumetricLight: true,
  waterReflections: true,
  gpuParticles: true
};

export function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem('pc_pe_settings') || '{}');
    return { ...DEFAULT_SETTINGS, ...raw };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s) {
  localStorage.setItem('pc_pe_settings', JSON.stringify(s));
}

// Local Singleplayer Worlds persistence
export function loadLocalWorlds() {
  try { return JSON.parse(localStorage.getItem('pc_pe_local_worlds') || '[]'); }
  catch { return []; }
}

export function saveLocalWorlds(list) {
  localStorage.setItem('pc_pe_local_worlds', JSON.stringify(list));
}

function makeWorldThumb(seed, worldType) {
  const c = document.createElement('canvas');
  c.width = 36; c.height = 24;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#78a7ff'; ctx.fillRect(0, 0, 36, 24);
  ctx.fillStyle = '#fff9c4'; ctx.fillRect(28, 3, 4, 4);
  const s = Math.abs(seed | 0) || 42;
  for (let x = 0; x < 36; x++) {
    const h = worldType === 'flat' ? 16 : Math.floor(12 + Math.sin(x * 0.25 + s) * 3 + Math.cos(x * 0.12 + s * 0.5) * 2);
    ctx.fillStyle = (s % 5 === 0) ? '#e0d4a0' : (s % 7 === 0 ? '#eef6ff' : '#58a836');
    ctx.fillRect(x, h, 1, 2);
    ctx.fillStyle = '#866043'; ctx.fillRect(x, h + 2, 1, 3);
    ctx.fillStyle = '#7c7c7c'; ctx.fillRect(x, h + 5, 1, 24 - h);
  }
  return c;
}

export class MCPEUI {
  constructor(app) {
    this.app = app;
    this.settingsTab = 'video';
    this.playTab = 'multiplayer';
    this.settingsReturnTo = 'main';
    this.pickedSlot = null; // { group: 'inv'|'armor', idx }
    this.invMode = 'inventory'; // 'inventory' | 'table' | 'furnace'
    this.creativeCat = 'all';
    this.toastTimer = null;
    this.itemToastTimer = null;

    this._applyDirtBackgrounds();
    this._paintStaticIcons();
    this._initMainMenu();
    this._initPlayAndCreate();
    this._initPauseAndDeath();
    this._initInventoryUI();
    this._initSettingsNav();
  }

  _applyDirtBackgrounds() {
    document.querySelectorAll('.screen-overlay').forEach((el) => {
      el.style.backgroundImage = `url(${HUD_ICONS.dirtBg})`;
    });
    document.getElementById('mc-splash').textContent = SPLASHES[Math.floor(Math.random() * SPLASHES.length)];
  }

  _paintStaticIcons() {
    const bc = document.getElementById('icon-break');
    const bctx = bc.getContext('2d');
    bctx.clearRect(0, 0, 16, 16);
    bctx.imageSmoothingEnabled = false;
    drawTileSlice(bctx, T.iron_pick, 0, 0, 16, 16);
  }

  refreshTexturesUI() {
    this._paintStaticIcons();
    this.renderHotbar();
  }

  showToast(msg) {
    const el = document.getElementById('global-toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2800);
  }

  showItemToast(name) {
    const el = document.getElementById('item-toast');
    el.textContent = name;
    el.classList.add('show');
    clearTimeout(this.itemToastTimer);
    this.itemToastTimer = setTimeout(() => el.classList.remove('show'), 1400);
  }

  // -------------------------------------------------------------------------
  // Main Menu & Profile
  // -------------------------------------------------------------------------
  _initMainMenu() {
    const nameInput = document.getElementById('profile-name-input');
    nameInput.value = this.app.playerName;
    nameInput.addEventListener('input', () => {
      this.app.playerName = nameInput.value.trim().slice(0, 16);
      localStorage.setItem('pc_name', this.app.playerName);
    });
    nameInput.addEventListener('blur', () => {
      if (this.app.playerName.length < 2) {
        this.app.playerName = 'Steve' + Math.floor(100 + Math.random() * 900);
        nameInput.value = this.app.playerName;
        localStorage.setItem('pc_name', this.app.playerName);
      }
      this.app.sendHello();
    });

    this.renderProfileDots();
    this.drawAvatarPreview();

    document.getElementById('btn-menu-play').addEventListener('click', () => {
      sound.unlock(); sound.playClick();
      this.showScreen('play');
    });
    document.getElementById('btn-menu-settings').addEventListener('click', () => {
      sound.unlock(); sound.playClick();
      this.settingsReturnTo = 'main';
      this.showScreen('settings');
    });
    document.getElementById('btn-menu-howto').addEventListener('click', () => {
      sound.unlock(); sound.playClick();
      document.getElementById('howto-modal').classList.remove('hidden');
    });
    document.getElementById('btn-howto-close').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('howto-modal').classList.add('hidden');
    });
  }

  renderProfileDots() {
    const el = document.getElementById('profile-color-dots');
    el.innerHTML = '';
    AVATAR_COLORS.forEach((col) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'color-dot' + (col === this.app.playerColor ? ' selected' : '');
      b.style.background = col;
      b.addEventListener('click', () => {
        sound.unlock(); sound.playClick();
        this.app.playerColor = col;
        localStorage.setItem('pc_color', col);
        this.renderProfileDots();
        this.drawAvatarPreview();
        this.app.sendHello();
      });
      el.appendChild(b);
    });
  }

  drawAvatarPreview() {
    const c = document.getElementById('menu-avatar-canvas');
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#78a7ff'; ctx.fillRect(0, 0, 24, 24);
    ctx.drawImage(steveFaceTex.image, 0, 0, 8, 8, 8, 3, 8, 8);
    ctx.fillStyle = this.app.playerColor; ctx.fillRect(6, 11, 12, 9);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(6, 11, 2, 9); ctx.fillRect(16, 11, 2, 9);
    ctx.fillStyle = '#3b3f7a'; ctx.fillRect(8, 20, 8, 4);
  }

  showScreen(name) {
    document.getElementById('main-menu').classList.toggle('hidden', name !== 'main');
    document.getElementById('play-screen').classList.toggle('hidden', name !== 'play');
    document.getElementById('create-screen').classList.toggle('hidden', name !== 'create');
    document.getElementById('settings-screen').classList.toggle('hidden', name !== 'settings');
    document.getElementById('hud').classList.toggle('hidden', name !== 'game');
    if (name === 'play') this.renderWorldsList();
    if (name === 'settings') this.renderSettingsPane();
  }

  // -------------------------------------------------------------------------
  // Play Screen (Online Multiplayer Rooms + Local Worlds) & Create Screen
  // -------------------------------------------------------------------------
  _initPlayAndCreate() {
    document.getElementById('btn-play-back').addEventListener('click', () => {
      sound.playClick(); this.showScreen('main');
    });
    document.getElementById('tab-multiplayer').addEventListener('click', () => {
      sound.playClick(); this.playTab = 'multiplayer'; this._updatePlayTabs(); this.renderWorldsList();
    });
    document.getElementById('tab-local').addEventListener('click', () => {
      sound.playClick(); this.playTab = 'local'; this._updatePlayTabs(); this.renderWorldsList();
    });
    document.getElementById('btn-open-create-world').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('cw-name').value = '';
      document.getElementById('cw-seed').value = '';
      document.getElementById('cw-host').value = this.playTab === 'local' ? 'local' : 'multiplayer';
      document.getElementById('cw-max-row').classList.toggle('hidden', this.playTab === 'local');
      this.showScreen('create');
    });
    document.getElementById('cw-host').addEventListener('change', (e) => {
      document.getElementById('cw-max-row').classList.toggle('hidden', e.target.value === 'local');
    });
    document.getElementById('btn-create-back').addEventListener('click', () => {
      sound.playClick(); this.showScreen('play');
    });
    document.getElementById('btn-create-launch').addEventListener('click', () => {
      sound.unlock(); sound.playClick();
      const cfg = {
        name: document.getElementById('cw-name').value.trim() || `${this.app.playerName}'s World`,
        gameMode: document.getElementById('cw-mode').value,
        difficulty: document.getElementById('cw-diff').value,
        worldType: document.getElementById('cw-type').value,
        seed: document.getElementById('cw-seed').value.trim(),
        cheats: document.getElementById('cw-cheats').checked,
        bonusChest: document.getElementById('cw-bonus').checked,
        maxPlayers: parseInt(document.getElementById('cw-max').value, 10) || 12
      };
      if (document.getElementById('cw-host').value === 'local') {
        this.app.createAndPlayLocalWorld(cfg);
      } else {
        this.app.createOnlineRoom(cfg);
      }
    });
  }

  _updatePlayTabs() {
    document.getElementById('tab-multiplayer').classList.toggle('active', this.playTab === 'multiplayer');
    document.getElementById('tab-local').classList.toggle('active', this.playTab === 'local');
  }

  renderWorldsList() {
    const listEl = document.getElementById('worlds-list');
    listEl.innerHTML = '';

    if (this.playTab === 'multiplayer') {
      const rooms = this.app.onlineRooms || [];
      if (rooms.length === 0) {
        listEl.innerHTML = '<div class="mc-panel dark" style="padding:18px; text-align:center;">Connecting to multiplayer lobby...</div>';
        return;
      }
      rooms.forEach((r) => {
        const isFull = r.playerCount >= r.maxPlayers;
        const row = document.createElement('div');
        row.className = 'world-row' + (r.isDefault ? ' is-default' : '');
        const thumb = makeWorldThumb(r.seed || 1337, r.worldType || 'infinite');
        thumb.className = 'world-thumb';

        const info = document.createElement('div');
        info.className = 'world-info';
        const playersStr = r.players?.length ? `Online: ${r.players.join(', ')}` : 'Empty — Tap Join to explore!';
        info.innerHTML = `
          <div class="world-name">
            <span>${this._esc(r.name)}</span>
            ${r.isDefault ? '<span class="badge green">OFFICIAL</span>' : ''}
            <span class="badge ${r.gameMode === 'creative' ? 'blue' : 'amber'}">${this._esc(r.gameMode || 'survival')}</span>
            <span class="badge">${this._esc(r.worldType || 'infinite')}</span>
            <span class="badge">${r.playerCount}/${r.maxPlayers}</span>
          </div>
          <div class="world-sub">${this._esc(playersStr)}</div>
        `;

        const acts = document.createElement('div');
        acts.className = 'world-actions';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mc-btn green';
        btn.textContent = isFull ? 'Full' : 'Join';
        btn.disabled = isFull || !this.app.wsConnected;
        btn.addEventListener('click', () => {
          sound.unlock(); sound.playClick();
          this.app.joinOnlineRoom(r.id);
        });
        acts.appendChild(btn);
        row.append(thumb, info, acts);
        listEl.appendChild(row);
      });
    } else {
      const worlds = loadLocalWorlds();
      if (worlds.length === 0) {
        listEl.innerHTML = '<div class="mc-panel dark" style="padding:20px; text-align:center;">No local worlds yet. Tap <b>+ Create New</b> above to create an Infinite Survival or Creative world!</div>';
        return;
      }
      worlds.forEach((w, idx) => {
        const row = document.createElement('div');
        row.className = 'world-row';
        const thumb = makeWorldThumb(w.seed, w.worldType);
        thumb.className = 'world-thumb';

        const info = document.createElement('div');
        info.className = 'world-info';
        info.innerHTML = `
          <div class="world-name">
            <span>${this._esc(w.name)}</span>
            <span class="badge ${w.gameMode === 'creative' ? 'blue' : 'amber'}">${this._esc(w.gameMode)}</span>
            <span class="badge">${this._esc(w.worldType)}</span>
          </div>
          <div class="world-sub">Seed: ${w.seed} • Difficulty: ${this._esc(w.difficulty)} • Edits: ${Object.keys(w.edits || {}).length}</div>
        `;

        const acts = document.createElement('div');
        acts.className = 'world-actions';

        const playBtn = document.createElement('button');
        playBtn.type = 'button'; playBtn.className = 'mc-btn green'; playBtn.textContent = 'Play';
        playBtn.addEventListener('click', () => { sound.unlock(); sound.playClick(); this.app.startLocalWorld(w); });

        const dupBtn = document.createElement('button');
        dupBtn.type = 'button'; dupBtn.className = 'mc-btn dark'; dupBtn.textContent = 'Copy';
        dupBtn.addEventListener('click', () => {
          sound.playClick();
          const all = loadLocalWorlds();
          all.unshift({ ...w, id: 'loc_' + Date.now(), name: w.name + ' (Copy)' });
          saveLocalWorlds(all);
          this.renderWorldsList();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.className = 'mc-btn red'; delBtn.textContent = 'Del';
        delBtn.addEventListener('click', () => {
          sound.playClick();
          if (!confirm(`Delete world "${w.name}" permanently?`)) return;
          const all = loadLocalWorlds();
          all.splice(idx, 1);
          saveLocalWorlds(all);
          this.renderWorldsList();
        });

        acts.append(playBtn, dupBtn, delBtn);
        row.append(thumb, info, acts);
        listEl.appendChild(row);
      });
    }
  }

  // -------------------------------------------------------------------------
  // HUD Rendering (Hearts, Armor, Hunger, Bubbles, XP, Hotbar)
  // -------------------------------------------------------------------------
  updateSurvivalHUD({ gameMode, health, hunger, armor, air, xp, level, showCoords, x, y, z, biome, dimension, effects, boss }) {
    const isSurv = (gameMode === 'survival' || gameMode === 'adventure');
    const heartsEl = document.getElementById('hud-hearts-row');
    const hungerEl = document.getElementById('hud-hunger-row');
    const armorEl = document.getElementById('hud-armor-row');
    const bubblesEl = document.getElementById('hud-bubbles-row');
    const xpWrap = document.getElementById('xp-wrap');

    heartsEl.classList.toggle('hidden', !isSurv);
    hungerEl.classList.toggle('hidden', !isSurv);
    xpWrap.classList.toggle('hidden', !isSurv);
    armorEl.classList.toggle('hidden', !isSurv || armor <= 0);
    bubblesEl.classList.toggle('hidden', !isSurv || air >= 10);

    if (isSurv) {
      let hHtml = '';
      for (let i = 0; i < 10; i++) {
        const val = health - i * 2;
        const src = val >= 2 ? HUD_ICONS.heartFull : val === 1 ? HUD_ICONS.heartHalf : HUD_ICONS.heartEmpty;
        hHtml += `<img class="stat-icon" src="${src}" alt="">`;
      }
      heartsEl.innerHTML = hHtml;

      let fHtml = '';
      for (let i = 0; i < 10; i++) {
        const val = hunger - i * 2;
        const src = val >= 2 ? HUD_ICONS.foodFull : val === 1 ? HUD_ICONS.foodHalf : HUD_ICONS.foodEmpty;
        fHtml += `<img class="stat-icon" src="${src}" alt="">`;
      }
      hungerEl.innerHTML = fHtml;

      if (armor > 0) {
        let aHtml = '';
        for (let i = 0; i < 10; i++) {
          const val = armor - i * 2;
          const src = val >= 2 ? HUD_ICONS.armorFull : val === 1 ? HUD_ICONS.armorHalf : HUD_ICONS.armorEmpty;
          aHtml += `<img class="stat-icon" src="${src}" alt="">`;
        }
        armorEl.innerHTML = aHtml;
      }

      if (air < 10) {
        let bHtml = '';
        for (let i = 0; i < Math.ceil(air); i++) bHtml += `<img class="stat-icon" src="${HUD_ICONS.bubble}" alt="">`;
        bubblesEl.innerHTML = bHtml;
      }

      document.getElementById('xp-fill').style.width = `${Math.min(100, Math.round(xp * 100))}%`;
      document.getElementById('xp-level').textContent = level > 0 ? String(level) : '';
    }

    const coordsBox = document.getElementById('hud-coords-box');
    coordsBox.classList.toggle('hidden', !showCoords);
    if (showCoords) {
      const dimTag = dimension && dimension !== 'overworld' ? ` [${dimension.toUpperCase()}]` : '';
      coordsBox.textContent = `Position: ${Math.floor(x)}, ${Math.floor(y)}, ${Math.floor(z)} (${biome})${dimTag}`;
    }

    // Active Status Effects
    const effCol = document.getElementById('hud-effects-col');
    if (effCol) {
      effCol.innerHTML = (effects || []).map((e) => `<div class="effect-pill" style="color:${e.color}">${e.icon} ${e.label} ${e.amp > 1 ? e.amp : ''} (${e.dur}s)</div>`).join('');
    }

    // Boss Health Bar (Ender Dragon / Wither)
    const bossWrap = document.getElementById('boss-bar-wrap');
    if (bossWrap) {
      bossWrap.classList.toggle('hidden', !boss);
      if (boss) {
        document.getElementById('boss-bar-name').textContent = boss.spec.title || 'Boss';
        document.getElementById('boss-bar-fill').style.width = `${Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100))}%`;
      }
    }
  }

  renderHotbar() {
    const hb = document.getElementById('hotbar');
    hb.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const s = this.app.inventory[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hotbar-slot' + (i === this.app.selectedSlot ? ' selected' : '') + (s?.enchants ? ' enchanted' : '');
      if (s && s.id && s.count > 0) {
        const ic = getItemIconCanvas(s.id);
        const clone = document.createElement('canvas');
        clone.width = 32; clone.height = 32;
        clone.getContext('2d').drawImage(ic, 0, 0);
        btn.appendChild(clone);
        btn.title = s.customName || ITEMS[s.id]?.name || '';
        if (this.app.gameMode === 'survival' && s.count > 1) {
          const cnt = document.createElement('span');
          cnt.className = 'slot-count';
          cnt.textContent = String(s.count);
          btn.appendChild(cnt);
        }
      }
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.app.selectHotbarSlot(i);
      });
      hb.appendChild(btn);
    }

    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'hotbar-more';
    more.textContent = '...';
    more.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.openInventory('inventory');
    });
    hb.appendChild(more);

    // Update Use/Place button icon
    const active = this.app.inventory[this.app.selectedSlot];
    const pc = document.getElementById('icon-place');
    const pctx = pc.getContext('2d');
    pctx.clearRect(0, 0, 32, 32);
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(getItemIconCanvas(active?.id || 1), 0, 0, 32, 32);
  }

  addChatLine(msg) {
    const feed = document.getElementById('chat-feed');
    const line = document.createElement('div');
    line.className = 'chat-line' + (msg.system ? ' system' : '');
    if (msg.system) line.textContent = msg.text;
    else {
      const who = document.createElement('span');
      who.style.color = msg.color || '#93c5fd';
      who.style.fontWeight = '800';
      who.textContent = `<${msg.from}> `;
      line.append(who, document.createTextNode(msg.text));
    }
    feed.appendChild(line);
    while (feed.children.length > 7) feed.removeChild(feed.firstChild);
  }

  // -------------------------------------------------------------------------
  // Pause & Death Modals
  // -------------------------------------------------------------------------
  _initPauseAndDeath() {
    document.getElementById('btn-hud-pause').addEventListener('click', () => {
      sound.playClick(); this.openPause();
    });
    document.getElementById('btn-pause-resume').addEventListener('click', () => {
      sound.playClick(); document.getElementById('pause-modal').classList.add('hidden');
    });
    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('pause-modal').classList.add('hidden');
      this.settingsReturnTo = 'game';
      this.showScreen('settings');
    });
    document.getElementById('btn-pause-spawn').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('pause-modal').classList.add('hidden');
      this.app.teleportToSpawn();
    });
    document.getElementById('btn-pause-exit').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('pause-modal').classList.add('hidden');
      this.app.leaveWorldToLobby();
    });
    document.getElementById('btn-respawn-now').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('death-modal').classList.add('hidden');
      this.app.respawnPlayer();
    });
    document.getElementById('btn-death-quit').addEventListener('click', () => {
      sound.playClick();
      document.getElementById('death-modal').classList.add('hidden');
      this.app.leaveWorldToLobby();
    });
  }

  openPause() {
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('pause-world-meta').textContent = `${this.app.worldName} (${this.app.gameMode})`;
    document.getElementById('pause-modal').classList.remove('hidden');
  }

  // -------------------------------------------------------------------------
  // Authentic MCPE Inventory & Crafting / Furnace UI
  // -------------------------------------------------------------------------
  _initInventoryUI() {
    document.getElementById('btn-inv-close').addEventListener('click', () => this.closeInventory());
    document.getElementById('btn-inv-split').addEventListener('click', () => {
      if (!this.pickedSlot || this.pickedSlot.group !== 'inv') return;
      const src = this.app.inventory[this.pickedSlot.idx];
      if (!src || src.count < 2) return;
      const half = Math.floor(src.count / 2);
      const emptyIdx = this.app.inventory.findIndex((s) => !s);
      if (emptyIdx < 0) return;
      src.count -= half;
      this.app.inventory[emptyIdx] = { id: src.id, count: half };
      this.pickedSlot = null;
      sound.playClick();
      this.renderInventoryModal();
      this.renderHotbar();
    });
    document.getElementById('btn-inv-drop').addEventListener('click', () => {
      if (!this.pickedSlot || this.pickedSlot.group !== 'inv') return;
      const src = this.app.inventory[this.pickedSlot.idx];
      if (!src) return;
      this.app.dropItemFromPlayer(src.id, src.count);
      this.app.inventory[this.pickedSlot.idx] = null;
      this.pickedSlot = null;
      sound.playClick();
      this.renderInventoryModal();
      this.renderHotbar();
    });
    document.getElementById('creative-search').addEventListener('input', () => this.renderCreativeGrid());
  }

  openInventory(mode = 'inventory') {
    if (document.pointerLockElement) document.exitPointerLock();
    this.invMode = mode;
    this.pickedSlot = null;
    sound.playClick();
    document.getElementById('inv-modal').classList.remove('hidden');
    this.renderInventoryModal();
  }

  closeInventory() {
    this.pickedSlot = null;
    if (this.invMode === 'chest' || this.invMode === 'ender_chest') {
      this.app.syncActiveChest();
      this.app.closeActiveChest();
    }
    sound.playClick();
    document.getElementById('inv-modal').classList.add('hidden');
    this.renderHotbar();
  }

  renderInventoryModal() {
    const isCreative = this.app.gameMode === 'creative' && this.invMode === 'inventory';
    document.getElementById('inv-survival-view').classList.toggle('hidden', isCreative);
    document.getElementById('inv-survival-view').classList.toggle('wide-panel', this.invMode === 'chest' || this.invMode === 'ender_chest');
    document.getElementById('inv-creative-view').classList.toggle('hidden', !isCreative);
    document.getElementById('btn-inv-split').classList.toggle('hidden', isCreative);
    document.getElementById('btn-inv-drop').classList.toggle('hidden', isCreative);
    document.getElementById('inv-title').textContent =
      isCreative ? 'Creative Inventory (Bedrock 1.8.0)' :
      this.invMode === 'table' ? 'Crafting Table (3x3)' :
      this.invMode === 'furnace' ? 'Furnace Smelting' :
      this.invMode === 'chest' ? 'Chest Storage (27 Slots)' :
      this.invMode === 'ender_chest' ? 'Ender Chest (Personal)' :
      this.invMode === 'anvil' ? 'Anvil — Rename & Repair' :
      this.invMode === 'brewing' ? 'Brewing Stand (Potions)' :
      this.invMode === 'enchant' ? 'Enchanting Table' :
      this.invMode === 'trade' ? 'Villager Trading' : 'Survival Inventory & Crafting';

    if (isCreative) {
      this.renderCreativeGrid();
      return;
    }

    // Armor Slots (head, chest, legs, feet)
    const armorRow = document.getElementById('inv-armor-row');
    armorRow.innerHTML = '';
    const armorKeys = ['head', 'chest', 'legs', 'feet'];
    const armorLabels = ['Head', 'Chest', 'Legs', 'Feet'];
    armorKeys.forEach((ak, i) => {
      const slot = document.createElement('div');
      slot.className = 'inv-slot armor-slot' + (this.pickedSlot?.group === 'armor' && this.pickedSlot.idx === ak ? ' picked' : '');
      const itemObj = this.app.armor[ak];
      if (itemObj) {
        const clone = document.createElement('canvas');
        clone.width = 32; clone.height = 32;
        clone.getContext('2d').drawImage(getItemIconCanvas(itemObj.id), 0, 0);
        slot.appendChild(clone);
      } else {
        slot.innerHTML = `<span style="font-size:9px; color:#333; font-weight:800;">${armorLabels[i]}</span>`;
      }
      slot.addEventListener('click', () => this._onArmorSlotTap(ak));
      armorRow.appendChild(slot);
    });

    // Main 27 Inventory Slots (indices 9..35)
    const mainGrid = document.getElementById('inv-main-grid');
    mainGrid.innerHTML = '';
    for (let i = 9; i < 36; i++) mainGrid.appendChild(this._makeInvSlotEl(i));

    // Hotbar 9 Slots (indices 0..8)
    const hbGrid = document.getElementById('inv-hotbar-grid');
    hbGrid.innerHTML = '';
    for (let i = 0; i < 9; i++) hbGrid.appendChild(this._makeInvSlotEl(i));

    // Right Panel: Chest, Ender Chest, Anvil, Enchanting Table, Villager Trading, Brewing Stand, Furnace, or Crafting
    const craftPanel = document.getElementById('inv-craft-panel');
    const counts = countInventoryItems(this.app.inventory);

    if (this.invMode === 'chest' || this.invMode === 'ender_chest') {
      const chestSlots = this.app.getActiveChestSlots();
      const hdr = document.createElement('div');
      hdr.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;';
      hdr.innerHTML = `<span style="font-size:12px; font-weight:900; color:#1c1c1c;">${this.invMode === 'ender_chest' ? 'ENDER CHEST' : 'CHEST'} (Tap to swap/move)</span>`;
      const btnBar = document.createElement('div');
      btnBar.style.cssText = 'display:flex; gap:4px;';
      const storeBtn = document.createElement('button');
      storeBtn.type = 'button'; storeBtn.className = 'mc-btn dark';
      storeBtn.style.cssText = 'padding:5px 10px; font-size:11px; line-height:1.1; text-shadow:1px 1px 0 #1e1e1e; white-space:nowrap;';
      storeBtn.textContent = 'Store All';
      storeBtn.addEventListener('click', () => {
        sound.playClick();
        let moved = 0;
        for (let i = 9; i < 36; i++) {
          const s = this.app.inventory[i];
          if (!s) continue;
          const added = addItemToSlots(chestSlots, s.id, s.count, s);
          if (added > 0) {
            moved += added;
            s.count -= added;
            if (s.count <= 0) this.app.inventory[i] = null;
          }
        }
        if (moved > 0) { this.app.syncActiveChest(); sound.playPickup(); }
        this.renderInventoryModal(); this.renderHotbar();
      });
      const takeBtn = document.createElement('button');
      takeBtn.type = 'button'; takeBtn.className = 'mc-btn green';
      takeBtn.style.cssText = 'padding:5px 10px; font-size:11px; line-height:1.1; text-shadow:1px 1px 0 #16330c; white-space:nowrap;';
      takeBtn.textContent = 'Take All';
      takeBtn.addEventListener('click', () => {
        sound.playClick();
        let moved = 0;
        for (let i = 0; i < 27; i++) {
          const s = chestSlots[i];
          if (!s) continue;
          const added = addItemToSlots(this.app.inventory, s.id, s.count, s);
          if (added > 0) {
            moved += added;
            s.count -= added;
            if (s.count <= 0) chestSlots[i] = null;
          }
        }
        if (moved > 0) { this.app.syncActiveChest(); sound.playPickup(); }
        this.renderInventoryModal(); this.renderHotbar();
      });
      btnBar.append(storeBtn, takeBtn);
      hdr.appendChild(btnBar);
      craftPanel.innerHTML = '';
      craftPanel.appendChild(hdr);

      const grid = document.createElement('div');
      grid.className = 'chest-slot-grid';
      for (let i = 0; i < 27; i++) {
        const slot = document.createElement('div');
        const s = chestSlots[i];
        slot.className = 'inv-slot' + (this.pickedSlot?.group === 'chest' && this.pickedSlot.idx === i ? ' picked' : '') + (s?.enchants ? ' enchanted' : '');
        if (s && s.id && s.count > 0) {
          const clone = document.createElement('canvas');
          clone.width = 32; clone.height = 32;
          clone.getContext('2d').drawImage(getItemIconCanvas(s.id), 0, 0);
          slot.appendChild(clone);
          const enchTxt = s.enchants ? ' [' + Object.entries(s.enchants).map(([k, v]) => `${k} ${v}`).join(', ') + ']' : '';
          slot.title = (s.customName || ITEMS[s.id]?.name || '') + enchTxt;
          if (s.count > 1) {
            const cnt = document.createElement('span');
            cnt.className = 'slot-count';
            cnt.textContent = String(s.count);
            slot.appendChild(cnt);
          }
        }
        slot.addEventListener('click', () => this._onChestSlotTap(i));
        grid.appendChild(slot);
      }
      craftPanel.appendChild(grid);
      const tip = document.createElement('div');
      tip.style.cssText = 'font-size:10px; color:#2b2b2b; line-height:1.35;';
      tip.textContent = this.invMode === 'ender_chest'
        ? 'Items inside your Ender Chest are private and follow you across worlds & dimensions.'
        : 'Chest contents save automatically and sync live with other players in multiplayer.';
      craftPanel.appendChild(tip);
      return;
    }

    if (this.invMode === 'anvil') {
      const held = this.app.inventory[this.app.selectedSlot];
      const hDef = held ? ITEMS[held.id] : null;
      craftPanel.innerHTML = `<div style="font-size:12px; font-weight:900; color:#1c1c1c;">ANVIL: ${hDef ? (held.customName || hDef.name) : 'Hold an item in hotbar'} (XP Lvl: ${this.app.player.level})</div>`;
      if (!held || !hDef) {
        const msg = document.createElement('div');
        msg.style.cssText = 'font-size:12px; color:#333; padding:8px 0;';
        msg.textContent = 'Select any tool, weapon, armor, or item on your hotbar, then reopen the Anvil to rename or upgrade it.';
        craftPanel.appendChild(msg);
        return;
      }
      const renameRow = document.createElement('div');
      renameRow.style.cssText = 'display:flex; gap:6px; align-items:center;';
      const nameInp = document.createElement('input');
      nameInp.className = 'mc-input';
      nameInp.maxLength = 24;
      nameInp.value = held.customName || hDef.name;
      nameInp.placeholder = 'Custom item name';
      const renBtn = document.createElement('button');
      renBtn.type = 'button'; renBtn.className = 'mc-btn green';
      renBtn.style.cssText = 'padding:7px 10px; font-size:11px; white-space:nowrap;';
      renBtn.textContent = this.app.gameMode === 'creative' ? 'Rename' : 'Rename (1 Lvl)';
      renBtn.addEventListener('click', () => {
        const nextName = nameInp.value.trim().slice(0, 24);
        if (!nextName) return;
        if (this.app.gameMode !== 'creative' && this.app.player.level < 1) {
          this.showToast('Need 1 XP level to rename!'); return;
        }
        if (this.app.gameMode !== 'creative') this.app.player.level -= 1;
        held.customName = nextName;
        sound.playPickup();
        this.showToast(`Renamed to "${nextName}"!`);
        this.renderInventoryModal(); this.renderHotbar();
      });
      renameRow.append(nameInp, renBtn);
      craftPanel.appendChild(renameRow);

      // Upgrade existing enchantments or add Unbreaking
      const upgradeTitle = document.createElement('div');
      upgradeTitle.style.cssText = 'font-size:11px; font-weight:900; color:#1c1c1c; margin-top:6px;';
      upgradeTitle.textContent = 'UPGRADE ENCHANTMENTS';
      craftPanel.appendChild(upgradeTitle);
      const enchList = ENCHANTMENTS.filter((e) => (held.enchants && held.enchants[e.id]) || e.id === 'unbreaking' || e.id === 'mending');
      enchList.forEach((enc) => {
        const cur = (held.enchants && held.enchants[enc.id]) || 0;
        const maxed = cur >= enc.max;
        const cost = enc.cost + cur;
        const ok = !maxed && (this.app.gameMode === 'creative' || this.app.player.level >= cost);
        const row = document.createElement('div');
        row.className = 'recipe-row ' + (ok ? 'can-craft' : 'locked');
        row.innerHTML = `<div style="flex:1;"><div style="font-size:12px; font-weight:900;">${enc.name} ${cur > 0 ? `${cur} → ` : ''}${maxed ? 'MAX' : cur + 1}</div><div style="font-size:10px; color:#333;">${maxed ? 'Max level reached' : `Cost: ${cost} XP Levels`}</div></div>`;
        if (ok) {
          row.addEventListener('click', () => {
            if (this.app.gameMode !== 'creative') this.app.player.level -= cost;
            applyEnchantToSlot(held, enc.id, cur + 1);
            sound.playPickup();
            this.showToast(`Upgraded ${enc.name} to level ${cur + 1}!`);
            this.renderInventoryModal(); this.renderHotbar();
          });
        }
        craftPanel.appendChild(row);
      });
      return;
    }

    if (this.invMode === 'enchant') {
      const held = this.app.inventory[this.app.selectedSlot];
      const hDef = held ? ITEMS[held.id] : null;
      craftPanel.innerHTML = `<div style="font-size:12px; font-weight:900; color:#1c1c1c;">ENCHANT: ${hDef ? (held.customName || hDef.name) : 'Hold a Tool/Weapon/Armor'} (XP Lvl: ${this.app.player.level})</div>`;
      if (held && hDef) {
        ENCHANTMENTS.forEach((enc) => {
          const canAfford = this.app.gameMode === 'creative' || this.app.player.level >= enc.cost;
          const row = document.createElement('div');
          row.className = 'recipe-row ' + (canAfford ? 'can-craft' : 'locked');
          row.innerHTML = `<div style="flex:1;"><div style="font-size:12px; font-weight:900;">${enc.name} (Max ${enc.max})</div><div style="font-size:10px; color:#333;">Cost: ${enc.cost} XP Levels</div></div>`;
          if (canAfford) {
            row.addEventListener('click', () => {
              if (this.app.gameMode !== 'creative') this.app.player.level -= enc.cost;
              const cur = (held.enchants && held.enchants[enc.id]) || 0;
              applyEnchantToSlot(held, enc.id, Math.min(enc.max, cur + 1));
              sound.playPickup();
              this.showToast(`Enchanted ${hDef.name} with ${enc.name}!`);
              this.renderInventoryModal(); this.renderHotbar();
            });
          }
          craftPanel.appendChild(row);
        });
      }
      return;
    }

    if (this.invMode === 'trade') {
      craftPanel.innerHTML = `<div style="font-size:12px; font-weight:900; color:#1c1c1c;">VILLAGER TRADES (Emeralds: ${counts.get(295) || 0})</div>`;
      VILLAGER_TRADES.forEach((tr) => {
        const ok = (counts.get(tr.buy[0]) || 0) >= tr.buy[1];
        const row = document.createElement('div');
        row.className = 'recipe-row ' + (ok ? 'can-craft' : 'locked');
        const clone = document.createElement('canvas'); clone.width = 32; clone.height = 32;
        clone.getContext('2d').drawImage(getItemIconCanvas(tr.sell[0]), 0, 0);
        const txt = document.createElement('div'); txt.style.flex = '1';
        txt.innerHTML = `<div style="font-size:12px; font-weight:900;">[${tr.role}] ${tr.label}</div>`;
        row.append(clone, txt);
        if (ok) {
          row.addEventListener('click', () => {
            if (!canFitItemAfterConsume(this.app.inventory, tr.sell[0], tr.sell[1], [tr.buy])) {
              this.showToast('Inventory is full!'); return;
            }
            consumeIngredients(this.app.inventory, [tr.buy]);
            addItemToSlots(this.app.inventory, tr.sell[0], tr.sell[1]);
            sound.playPickup();
            this.renderInventoryModal(); this.renderHotbar();
          });
        }
        craftPanel.appendChild(row);
      });
      return;
    }

    craftPanel.innerHTML = `<div style="font-size:12px; font-weight:900; color:#1c1c1c;">${
      this.invMode === 'brewing' ? 'BREWING STAND (Tap to Brew)' :
      this.invMode === 'furnace' ? 'FURNACE RECIPES (Tap to Smelt)' :
      this.invMode === 'table' ? 'CRAFTING TABLE (Tap to Craft)' : 'CRAFTING 2x2 (Tap to Craft)'
    }</div>`;
    const recipes = getAvailableRecipes(this.invMode).slice().sort((a, b) => {
      const ca = canCraftRecipe(a, counts) ? 0 : 1;
      const cb = canCraftRecipe(b, counts) ? 0 : 1;
      return ca - cb;
    });

    recipes.forEach((rec) => {
      const ok = canCraftRecipe(rec, counts);
      const outItem = ITEMS[rec.out];
      if (!outItem) return;
      const row = document.createElement('div');
      row.className = 'recipe-row ' + (ok ? 'can-craft' : 'locked');
      const clone = document.createElement('canvas');
      clone.width = 32; clone.height = 32;
      clone.getContext('2d').drawImage(getItemIconCanvas(rec.out), 0, 0);
      const reqStr = rec.req.map(([id, n]) => `${n}x ${getIngredientLabel(id)}`).join(' + ');
      const txt = document.createElement('div');
      txt.style.flex = '1';
      txt.innerHTML = `<div style="font-size:12px; font-weight:900;">${outItem.name} ${rec.count > 1 ? `x${rec.count}` : ''}</div><div style="font-size:10px; color:#333;">${reqStr}</div>`;
      row.append(clone, txt);
      if (ok) {
        row.addEventListener('click', () => {
          if (!canFitItemAfterConsume(this.app.inventory, rec.out, rec.count, rec.req)) {
            this.showToast('Inventory is full!'); return;
          }
          consumeIngredients(this.app.inventory, rec.req);
          addItemToSlots(this.app.inventory, rec.out, rec.count);
          sound.playPickup();
          this.renderInventoryModal();
          this.renderHotbar();
        });
      }
      craftPanel.appendChild(row);
    });
  }

  _makeInvSlotEl(idx) {
    const slot = document.createElement('div');
    const s = this.app.inventory[idx];
    slot.className = 'inv-slot' + (this.pickedSlot?.group === 'inv' && this.pickedSlot.idx === idx ? ' picked' : '') + (s?.enchants ? ' enchanted' : '');
    if (s && s.id && s.count > 0) {
      const clone = document.createElement('canvas');
      clone.width = 32; clone.height = 32;
      clone.getContext('2d').drawImage(getItemIconCanvas(s.id), 0, 0);
      slot.appendChild(clone);
      const enchTxt = s.enchants ? ' [' + Object.entries(s.enchants).map(([k, v]) => `${k} ${v}`).join(', ') + ']' : '';
      slot.title = (s.customName || ITEMS[s.id]?.name || '') + enchTxt;
      if (s.count > 1) {
        const cnt = document.createElement('span');
        cnt.className = 'slot-count';
        cnt.textContent = String(s.count);
        slot.appendChild(cnt);
      }
    }
    slot.addEventListener('click', () => this._onInvSlotTap(idx));
    return slot;
  }

  _onChestSlotTap(idx) {
    const chestSlots = this.app.getActiveChestSlots();
    sound.playClick();
    if (!this.pickedSlot) {
      if (chestSlots[idx]) this.pickedSlot = { group: 'chest', idx };
      this.renderInventoryModal();
      return;
    }
    const { group, idx: from } = this.pickedSlot;
    if (group === 'chest') {
      if (from === idx) { this.pickedSlot = null; this.renderInventoryModal(); return; }
      const a = chestSlots[from], b = chestSlots[idx];
      if (a && b && a.id === b.id && !a.enchants && !b.enchants && !a.customName && !b.customName) {
        const max = ITEMS[a.id]?.stackSize || 64;
        const move = Math.min(max - b.count, a.count);
        b.count += move; a.count -= move;
        if (a.count <= 0) chestSlots[from] = null;
      } else {
        chestSlots[idx] = a; chestSlots[from] = b;
      }
    } else if (group === 'inv') {
      const a = this.app.inventory[from], b = chestSlots[idx];
      if (a && b && a.id === b.id && !a.enchants && !b.enchants && !a.customName && !b.customName) {
        const max = ITEMS[a.id]?.stackSize || 64;
        const move = Math.min(max - b.count, a.count);
        b.count += move; a.count -= move;
        if (a.count <= 0) this.app.inventory[from] = null;
      } else {
        chestSlots[idx] = a; this.app.inventory[from] = b;
      }
    }
    this.pickedSlot = null;
    this.app.syncActiveChest();
    this.renderInventoryModal();
    this.renderHotbar();
  }

  _onInvSlotTap(idx) {
    sound.playClick();
    if (!this.pickedSlot) {
      if (this.app.inventory[idx]) this.pickedSlot = { group: 'inv', idx };
      this.renderInventoryModal();
      return;
    }
    if (this.pickedSlot.group === 'inv') {
      const from = this.pickedSlot.idx;
      if (from === idx) { this.pickedSlot = null; this.renderInventoryModal(); return; }
      const a = this.app.inventory[from];
      const b = this.app.inventory[idx];
      if (a && b && a.id === b.id && !a.enchants && !b.enchants && !a.customName && !b.customName) {
        const max = ITEMS[a.id]?.stackSize || 64;
        const move = Math.min(max - b.count, a.count);
        b.count += move; a.count -= move;
        if (a.count <= 0) this.app.inventory[from] = null;
      } else {
        this.app.inventory[idx] = a;
        this.app.inventory[from] = b;
      }
    } else if (this.pickedSlot.group === 'chest') {
      const chestSlots = this.app.getActiveChestSlots();
      const from = this.pickedSlot.idx;
      const a = chestSlots[from], b = this.app.inventory[idx];
      if (a && b && a.id === b.id && !a.enchants && !b.enchants && !a.customName && !b.customName) {
        const max = ITEMS[a.id]?.stackSize || 64;
        const move = Math.min(max - b.count, a.count);
        b.count += move; a.count -= move;
        if (a.count <= 0) chestSlots[from] = null;
      } else {
        this.app.inventory[idx] = a;
        chestSlots[from] = b;
      }
      this.app.syncActiveChest();
    } else if (this.pickedSlot.group === 'armor') {
      const ak = this.pickedSlot.idx;
      const cur = this.app.armor[ak];
      if (!this.app.inventory[idx] && cur) {
        this.app.inventory[idx] = cur;
        this.app.armor[ak] = null;
      }
    }
    this.pickedSlot = null;
    this.renderInventoryModal();
    this.renderHotbar();
  }

  _onArmorSlotTap(ak) {
    sound.playClick();
    if (this.pickedSlot?.group === 'inv') {
      const itemObj = this.app.inventory[this.pickedSlot.idx];
      const def = itemObj ? ITEMS[itemObj.id] : null;
      if (def && def.armorSlot === ak) {
        const prev = this.app.armor[ak];
        this.app.armor[ak] = { ...itemObj, count: 1 };
        this.app.inventory[this.pickedSlot.idx] = prev || null;
        this.pickedSlot = null;
        this.renderInventoryModal();
        this.renderHotbar();
      }
    } else if (this.app.armor[ak]) {
      this.pickedSlot = { group: 'armor', idx: ak };
      this.renderInventoryModal();
    }
  }

  renderCreativeGrid() {
    const catsEl = document.getElementById('creative-cats');
    catsEl.innerHTML = '';
    [
      ['all', 'All'], ['construction', 'Construction'], ['nature', 'Nature'],
      ['equipment', 'Equipment'], ['items', 'Items']
    ].forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mc-btn' + (this.creativeCat === id ? ' active' : '');
      b.style.padding = '5px 9px'; b.style.fontSize = '12px';
      b.textContent = label;
      b.addEventListener('click', () => { this.creativeCat = id; this.renderCreativeGrid(); });
      catsEl.appendChild(b);
    });

    const q = document.getElementById('creative-search').value.trim().toLowerCase();
    const grid = document.getElementById('creative-grid');
    grid.innerHTML = '';
    ITEM_LIST.forEach((item) => {
      if (this.creativeCat !== 'all' && item.cat !== this.creativeCat) return;
      if (q && !item.name.toLowerCase().includes(q)) return;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'creative-cell';
      const clone = document.createElement('canvas');
      clone.width = 32; clone.height = 32;
      clone.getContext('2d').drawImage(getItemIconCanvas(item.id), 0, 0);
      const lbl = document.createElement('span');
      lbl.textContent = item.name;
      cell.append(clone, lbl);
      cell.addEventListener('click', () => {
        this.app.inventory[this.app.selectedSlot] = { id: item.id, count: item.stackSize || 64 };
        this.app.selectHotbarSlot(this.app.selectedSlot);
        sound.playPickup();
        this.closeInventory();
      });
      grid.appendChild(cell);
    });
  }

  // -------------------------------------------------------------------------
  // Working Settings Screen (7 Authentic MCPE Categories)
  // -------------------------------------------------------------------------
  _initSettingsNav() {
    document.getElementById('btn-settings-back').addEventListener('click', () => {
      sound.playClick();
      this.showScreen(this.settingsReturnTo === 'game' ? 'game' : 'main');
    });
  }

  renderSettingsPane() {
    const nav = document.getElementById('settings-nav');
    nav.innerHTML = '';
    const cats = [
      ['video', 'Video'],
      ['audio', 'Audio'],
      ['touch', 'Touch'],
      ['kbm', 'Keyboard & Mouse'],
      ['gameplay', 'Gameplay'],
      ['interface', 'Interface']
    ];
    cats.forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mc-btn dark' + (this.settingsTab === id ? ' active' : '');
      b.textContent = label;
      b.addEventListener('click', () => { sound.playClick(); this.settingsTab = id; this.renderSettingsPane(); });
      nav.appendChild(b);
    });

    const pane = document.getElementById('settings-pane');
    pane.innerHTML = '';
    const s = this.app.settings;

    const addRange = (label, key, min, max, step, fmt) => {
      const row = document.createElement('div');
      row.className = 'setting-item';
      const valSpan = document.createElement('strong');
      valSpan.textContent = fmt(s[key]);
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = s[key];
      inp.addEventListener('input', () => {
        s[key] = parseFloat(inp.value);
        valSpan.textContent = fmt(s[key]);
        this.app.applySettings();
      });
      const left = document.createElement('span'); left.textContent = label;
      const right = document.createElement('div'); right.style.display = 'flex'; right.style.gap = '10px'; right.style.alignItems = 'center';
      right.append(inp, valSpan);
      row.append(left, right);
      pane.appendChild(row);
    };

    const addToggle = (label, key) => {
      const row = document.createElement('div');
      row.className = 'setting-item';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mc-btn ' + (s[key] ? 'green' : 'dark');
      btn.textContent = s[key] ? 'ON' : 'OFF';
      btn.style.minWidth = '76px';
      btn.addEventListener('click', () => {
        sound.playClick();
        s[key] = !s[key];
        this.app.applySettings();
        this.renderSettingsPane();
      });
      row.append(Object.assign(document.createElement('span'), { textContent: label }), btn);
      pane.appendChild(row);
    };

    const addChoice = (label, key, options) => {
      const row = document.createElement('div');
      row.className = 'setting-item';
      const grp = document.createElement('div');
      grp.style.display = 'flex'; grp.style.gap = '6px';
      options.forEach(([val, text]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mc-btn ' + (s[key] === val ? 'green' : 'dark');
        b.style.padding = '6px 10px'; b.style.fontSize = '12px';
        b.textContent = text;
        b.addEventListener('click', () => {
          sound.playClick(); s[key] = val; this.app.applySettings(); this.renderSettingsPane();
        });
        grp.appendChild(b);
      });
      row.append(Object.assign(document.createElement('span'), { textContent: label }), grp);
      pane.appendChild(row);
    };

    if (this.settingsTab === 'video') {
      addChoice('Graphics Shaders', 'shaderQuality', [[2, 'Ultra PBR'], [1, 'High PBR'], [0, 'Classic Fast']]);
      addToggle('HDR Bloom (Emissive Glow)', 'hdrBloom');
      addToggle('Volumetric Light & Fog', 'volumetricLight');
      addToggle('Planar Water Reflections', 'waterReflections');
      addToggle('GPU Ambient Particles', 'gpuParticles');
      addRange('Render Distance (Chunks)', 'renderDist', 2, 6, 1, (v) => `${v} Chunks`);
      addRange('Field of View (FOV)', 'fov', 60, 100, 2, (v) => `${v}°`);
      addChoice('Camera Perspective', 'perspective', [[0, '1st Person'], [1, '3rd Back'], [2, '3rd Front']]);
      addToggle('Fancy 3D Clouds', 'fancyClouds');
      addToggle('Smooth Lighting (Voxel AO)', 'smoothLighting');
      addChoice('iPad Resolution Cap', 'pixelRatioCap', [[1, '1.0x Fast'], [1.25, '1.25x'], [1.5, '1.5x Sharp']]);
      addToggle('Show Coordinates', 'showCoords');
    } else if (this.settingsTab === 'audio') {
      addRange('Master Volume', 'masterVol', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
      addRange('Sound Effects', 'sfxVol', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
      addRange('Ambient Piano Music', 'musicVol', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
    } else if (this.settingsTab === 'touch') {
      addChoice('Movement Controls', 'controlStyle', [['dpad', 'Classic MCPE D-Pad'], ['joystick', 'Virtual Joystick']]);
      addRange('Touch Look Sensitivity', 'touchSens', 0.4, 2.0, 0.1, (v) => `${Math.round(v * 100)}%`);
      addRange('Button Scale', 'btnScale', 0.8, 1.25, 0.05, (v) => `${Math.round(v * 100)}%`);
      addToggle('Auto-Jump', 'autoJump');
      addToggle('Invert Y-Axis', 'invertY');
    } else if (this.settingsTab === 'kbm') {
      addRange('Mouse Sensitivity', 'mouseSens', 0.4, 2.0, 0.1, (v) => `${Math.round(v * 100)}%`);
      addToggle('Invert Y-Axis', 'invertY');
      const info = document.createElement('div');
      info.style.fontSize = '12px'; info.style.color = '#ccc'; info.style.lineHeight = '1.6';
      info.innerHTML = '<b>Controls:</b> WASD Move • Space Jump / Double-Tap Fly • Shift Sneak • Left Click Hold Mine / Attack • Right Click Place / Use / Eat • 1-9 Hotbar • E Inventory • F5 Camera • T Chat • Esc Pause';
      pane.appendChild(info);
    } else if (this.settingsTab === 'gameplay') {
      const gmRow = document.createElement('div');
      gmRow.className = 'setting-item';
      gmRow.innerHTML = '<span>Current Game Mode</span>';
      const gmGrp = document.createElement('div'); gmGrp.style.display = 'flex'; gmGrp.style.gap = '6px';
      ['survival', 'creative', 'adventure'].forEach((m) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mc-btn ' + (this.app.gameMode === m ? 'green' : 'dark');
        b.textContent = m.toUpperCase();
        b.disabled = !this.app.inWorld || !this.app.cheatsEnabled;
        b.addEventListener('click', () => { sound.playClick(); this.app.setGameMode(m); this.renderSettingsPane(); });
        gmGrp.appendChild(b);
      });
      gmRow.appendChild(gmGrp);
      pane.appendChild(gmRow);

      // Dimension Travel Quick Controls (Overworld / The Nether / The End)
      const dimRow = document.createElement('div');
      dimRow.className = 'setting-item';
      dimRow.innerHTML = '<span>Dimension Travel (Bedrock 1.8.0)</span>';
      const dimGrp = document.createElement('div'); dimGrp.style.display = 'flex'; dimGrp.style.gap = '6px';
      [['overworld', 'Overworld'], ['nether', 'The Nether'], ['end', 'The End']].forEach(([d, lbl]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'mc-btn ' + (this.app.dimension === d ? 'green' : 'dark');
        b.style.padding = '5px 9px'; b.style.fontSize = '12px';
        b.textContent = lbl;
        b.disabled = !this.app.inWorld || !this.app.cheatsEnabled;
        b.addEventListener('click', () => { sound.playClick(); this.app.travelToDimension(d); this.renderSettingsPane(); });
        dimGrp.appendChild(b);
      });
      dimRow.appendChild(dimGrp);
      pane.appendChild(dimRow);

      const envRow = document.createElement('div');
      envRow.className = 'setting-item';
      envRow.innerHTML = '<span>Quick Cheats (Time & Weather)</span>';
      const envGrp = document.createElement('div'); envGrp.style.display = 'flex'; envGrp.style.gap = '5px'; envGrp.style.flexWrap = 'wrap';
      [['Day', '/time set day'], ['Sunset', '/time set sunset'], ['Night', '/time set night'], ['Clear', '/weather clear'], ['Rain', '/weather rain'], ['Storm', '/weather thunder']].forEach(([lbl, cmd]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'mc-btn dark'; b.style.padding = '5px 9px'; b.style.fontSize = '12px';
        b.textContent = lbl;
        b.disabled = !this.app.inWorld || !this.app.cheatsEnabled;
        b.addEventListener('click', () => { sound.playClick(); this.app.runCommand(cmd); });
        envGrp.appendChild(b);
      });
      envRow.appendChild(envGrp);
      pane.appendChild(envRow);
    } else if (this.settingsTab === 'interface') {
      addRange('HUD Opacity', 'hudOpacity', 0.35, 1.0, 0.05, (v) => `${Math.round(v * 100)}%`);
      addToggle('Hide HUD (Screenshot Mode)', 'hideHud');
      addToggle('Show Coordinates', 'showCoords');
    }
  }

  _esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);
  }
}
