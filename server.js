'use strict';

const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');

// ---------------------------------------------------------------------------
// Configuration & Infinite World Constants
// ---------------------------------------------------------------------------
const PORT = parseInt(process.env.PORT || '3000', 10);
const CHUNK_SIZE = 16;
const WORLD_H = 160;
const SEA_LEVEL = 62;
const MAX_BLOCK_ID = 100; // 0 = air, 1..100 = placeable blocks
const MAX_REACH = 7.4;    // Authoritative interaction reach (generous for latency)
const TICK_HZ = 15;
const EMPTY_ROOM_TTL_MS = 5 * 60 * 1000;
const MAX_ROOMS = 40;
const HEARTBEAT_MS = 25000;
const DAY_LENGTH_TICKS = 24000;

const VALID_MODES = new Set(['survival', 'creative']);
const VALID_DIFFS = new Set(['peaceful', 'easy', 'normal', 'hard']);
const VALID_TYPES = new Set(['infinite', 'flat', 'old']);
const VALID_WEATHERS = new Set(['clear', 'rain', 'thunder']);

// ---------------------------------------------------------------------------
// Deterministic Spawn Height Helper (matches public/js/world.js)
// ---------------------------------------------------------------------------
function hash2(seed, x, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(seed, x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(seed, xi, zi);
  const b = hash2(seed, xi + 1, zi);
  const c = hash2(seed, xi, zi + 1);
  const d = hash2(seed, xi + 1, zi + 1);
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}

function fbm2(seed, x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(seed + i * 97, x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

function ridgedFbm2(seed, x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(seed + i * 131, x * freq, z * freq);
    const r = 1.0 - Math.abs(n * 2.0 - 1.0);
    val += (r * r) * amp;
    norm += amp;
    amp *= 0.52;
    freq *= 2.05;
  }
  return val / norm;
}

function estimateSurfaceY(seed, worldType, x, z) {
  if (worldType === 'flat') return 4;
  const cont = fbm2(seed + 11, x * 0.0055, z * 0.0055, 3);
  const ridge = ridgedFbm2(seed + 47, x * 0.0095, z * 0.0095, 4);
  const hills = fbm2(seed + 73, x * 0.016, z * 0.016, 4);
  const detail = fbm2(seed + 193, x * 0.048, z * 0.048, 2);
  const lakeField = fbm2(seed + 317, x * 0.011, z * 0.011, 3);
  const river = Math.abs(fbm2(seed + 419, x * 0.0065, z * 0.0065, 3) - 0.5);

  // Massive soaring ridged mountains + dramatic valleys
  let h = 65 + (hills - 0.45) * 20 + (detail - 0.5) * 4;

  // Massive alpine mountain ranges (up to y ~ 142!)
  const mtnMask = Math.max(0, (cont - 0.46) / 0.54);
  const peakBoost = Math.pow(ridge, 1.55) * (26 + mtnMask * 72);
  h += peakBoost;

  // Deep crystal ocean basins & dramatic alpine lakes / fjords (down to y ~ 24!)
  if (cont < 0.34) {
    const ot = (0.34 - cont) / 0.34;
    h -= ot * ot * 44;
  }
  if (lakeField < 0.35) {
    const lt = (0.35 - lakeField) / 0.35;
    h -= lt * lt * 40;
  }
  if (river < 0.055) {
    const rt = 1 - river / 0.055;
    h -= rt * rt * 18;
  }

  // Scenic spawn overlook at (0, 0) dry & elevated overlooking peaks and lakes
  const distSq = x * x + z * z;
  if (distSq < 196) {
    const t = Math.max(0, 1 - distSq / 196);
    const target = 69;
    h = h * (1 - t * 0.78) + target * (t * 0.78);
  }
  return Math.max(8, Math.min(WORLD_H - 12, Math.floor(h)));
}

function getRoomSpawn(room) {
  const sx = 0;
  const sz = 0;
  const baseY = Math.max(estimateSurfaceY(room.seed, room.worldType, sx, sz), room.worldType === 'flat' ? 4 : SEA_LEVEL + 1);
  return { x: sx + 0.5, y: baseY + 2.2, z: sz + 0.5 };
}

// ---------------------------------------------------------------------------
// Sanitizers & Helpers
// ---------------------------------------------------------------------------
function sanitizeDisplayName(raw) {
  const cleaned = String(raw || '')
    .replace(/[^\w\- ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'Steve' + Math.floor(100 + Math.random() * 900);
}

function sanitizeRoomName(raw) {
  const cleaned = String(raw || '')
    .replace(/[^\w\- !#&'.]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
  return cleaned.length >= 2 ? cleaned : `My World ${Math.floor(10 + Math.random() * 90)}`;
}

function sanitizeColor(raw) {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  return '#3b82f6';
}

function sanitizeChat(raw) {
  return String(raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 180);
}

function parseSeed(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return Math.floor(10000 + Math.random() * 9000000);
  }
  const n = Number(raw);
  if (Number.isInteger(n) && Math.abs(n) < 2147483647) return n;
  // Hash string seed identically to Minecraft Java/Bedrock string seeds
  const str = String(raw);
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h || 133701;
}

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function safeSend(ws, payload) {
  if (ws.readyState === 1) ws.send(JSON.stringify(payload));
}

function chunkCoordsOf(x, z) {
  const cx = Math.floor(x / CHUNK_SIZE);
  const cz = Math.floor(z / CHUNK_SIZE);
  const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  return { cx, cz, lx, lz, key: `${cx},${cz}` };
}

// ---------------------------------------------------------------------------
// Room State Management (Infinite Chunk-Indexed Deltas)
// ---------------------------------------------------------------------------
const rooms = new Map();
const lobbyClients = new Set();

function createRoom({
  id,
  name,
  maxPlayers = 12,
  seed,
  gameMode = 'survival',
  difficulty = 'normal',
  worldType = 'infinite',
  cheats = true,
  bonusChest = false,
  isDefault = false
}) {
  const roomId = id || crypto.randomBytes(4).toString('hex');
  const room = {
    id: roomId,
    name: isDefault ? name : sanitizeRoomName(name),
    maxPlayers: clamp(parseInt(maxPlayers, 10) || 12, 2, 24),
    seed: parseSeed(seed),
    gameMode: VALID_MODES.has(gameMode) ? gameMode : 'survival',
    difficulty: VALID_DIFFS.has(difficulty) ? difficulty : 'normal',
    worldType: VALID_TYPES.has(worldType) ? worldType : 'infinite',
    cheats: Boolean(cheats),
    bonusChest: Boolean(bonusChest),
    isDefault: Boolean(isDefault),
    worldTime: 1800, // Bright crisp morning!
    weather: 'clear',
    weatherTicks: 6000 + Math.floor(Math.random() * 8000),
    players: new Map(),     // clientId -> playerState
    chunkDeltas: new Map(), // "cx,cz" -> Map<"lx,y,lz", blockId>
    cleanupTimer: null,
    createdAt: Date.now()
  };
  rooms.set(roomId, room);
  return room;
}

// Persistent default public HUB (Infinite Creative) + Survival Realm
createRoom({
  id: 'hub',
  name: 'HUB',
  maxPlayers: 12,
  seed: 133701,
  gameMode: 'creative',
  difficulty: 'normal',
  worldType: 'infinite',
  cheats: true,
  isDefault: true
});

createRoom({
  id: 'survival-hub',
  name: 'Survival Realm',
  maxPlayers: 12,
  seed: 424242,
  gameMode: 'survival',
  difficulty: 'normal',
  worldType: 'infinite',
  cheats: false,
  bonusChest: true,
  isDefault: true
});

function serializeRoomList() {
  const list = [];
  for (const room of rooms.values()) {
    const names = [];
    for (const p of room.players.values()) names.push(p.name);
    list.push({
      id: room.id,
      name: room.name,
      playerCount: room.players.size,
      maxPlayers: room.maxPlayers,
      players: names,
      isDefault: room.isDefault,
      gameMode: room.gameMode,
      difficulty: room.difficulty,
      worldType: room.worldType,
      seed: room.seed
    });
  }
  list.sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (b.playerCount !== a.playerCount) return b.playerCount - a.playerCount;
    return a.name.localeCompare(b.name);
  });
  return list;
}

function broadcastRoomList() {
  if (lobbyClients.size === 0) return;
  const payload = JSON.stringify({ type: 'room_list', rooms: serializeRoomList() });
  for (const ws of lobbyClients) {
    if (ws.readyState === 1) ws.send(payload);
  }
}

function broadcastToRoom(room, obj, excludeId = null) {
  const raw = JSON.stringify(obj);
  for (const player of room.players.values()) {
    if (excludeId && player.id === excludeId) continue;
    if (player.ws.readyState === 1) player.ws.send(raw);
  }
}

function scheduleRoomCleanup(room) {
  if (room.isDefault) return;
  if (room.cleanupTimer) {
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;
  }
  if (room.players.size === 0) {
    room.cleanupTimer = setTimeout(() => {
      if (room.players.size === 0 && !room.isDefault) {
        rooms.delete(room.id);
        broadcastRoomList();
      }
    }, EMPTY_ROOM_TTL_MS);
  }
}

function cancelRoomCleanup(room) {
  if (room.cleanupTimer) {
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;
  }
}

function setRoomBlock(room, x, y, z, blockId) {
  const { key, lx, lz } = chunkCoordsOf(x, z);
  let map = room.chunkDeltas.get(key);
  if (!map) {
    map = new Map();
    room.chunkDeltas.set(key, map);
  }
  map.set(`${lx},${y},${lz}`, blockId);
}

function getChunkDeltasPayload(room, chunkList) {
  const result = {};
  if (!Array.isArray(chunkList)) return result;
  const limit = Math.min(chunkList.length, 64);
  for (let i = 0; i < limit; i++) {
    const pair = chunkList[i];
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const cx = pair[0] | 0;
    const cz = pair[1] | 0;
    const key = `${cx},${cz}`;
    const map = room.chunkDeltas.get(key);
    if (!map || map.size === 0) continue;
    const arr = [];
    for (const [k, bid] of map.entries()) {
      const p = k.split(',');
      arr.push([parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10), bid]);
    }
    result[key] = arr;
  }
  return result;
}

function leaveCurrentRoom(client, { silent = false } = {}) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  client.roomId = null;

  if (room && room.players.has(client.id)) {
    const leaving = room.players.get(client.id);
    room.players.delete(client.id);
    broadcastToRoom(room, { type: 'chat', system: true, text: `${leaving.name} left the game` });
    broadcastToRoom(room, { type: 'player_leave', id: client.id });
    scheduleRoomCleanup(room);
    broadcastRoomList();
  }

  if (!silent && client.ws.readyState === 1) {
    lobbyClients.add(client.ws);
    safeSend(client.ws, { type: 'left_room' });
    safeSend(client.ws, { type: 'room_list', rooms: serializeRoomList() });
  }
}

function joinRoom(client, roomId) {
  const room = rooms.get(roomId);
  if (!room) {
    safeSend(client.ws, { type: 'error', message: 'World no longer exists.' });
    safeSend(client.ws, { type: 'room_list', rooms: serializeRoomList() });
    return;
  }
  if (client.roomId === room.id) return;
  if (room.players.size >= room.maxPlayers) {
    safeSend(client.ws, { type: 'error', message: `World "${room.name}" is full (${room.maxPlayers}/${room.maxPlayers}).` });
    return;
  }

  if (client.roomId) leaveCurrentRoom(client, { silent: true });

  lobbyClients.delete(client.ws);
  cancelRoomCleanup(room);

  const spawn = getRoomSpawn(room);
  const player = {
    id: client.id,
    ws: client.ws,
    name: client.name,
    color: client.color,
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    yaw: 0,
    pitch: 0,
    held: 1,
    swing: 0,
    sneak: 0,
    health: 20
  };
  room.players.set(client.id, player);
  client.roomId = room.id;

  // Send initial nearby chunk deltas (radius 4 around spawn chunk 0,0)
  const initialChunks = [];
  for (let cz = -4; cz <= 4; cz++) {
    for (let cx = -4; cx <= 4; cx++) initialChunks.push([cx, cz]);
  }
  const chunkDeltas = getChunkDeltasPayload(room, initialChunks);

  // Also include flat deltas array for backwards compatibility
  const deltas = [];
  for (const [ckey, list] of Object.entries(chunkDeltas)) {
    const [cx, cz] = ckey.split(',').map(Number);
    for (const d of list) {
      deltas.push([cx * CHUNK_SIZE + d[0], d[1], cz * CHUNK_SIZE + d[2], d[3]]);
    }
  }

  const playersSnapshot = [];
  for (const p of room.players.values()) {
    playersSnapshot.push({
      id: p.id, name: p.name, color: p.color,
      x: round2(p.x), y: round2(p.y), z: round2(p.z),
      yaw: round2(p.yaw), pitch: round2(p.pitch),
      held: p.held, swing: 0, sneak: p.sneak, health: p.health
    });
  }

  safeSend(client.ws, {
    type: 'room_joined',
    selfId: client.id,
    room: {
      id: room.id,
      name: room.name,
      seed: room.seed,
      maxPlayers: room.maxPlayers,
      isDefault: room.isDefault,
      gameMode: room.gameMode,
      difficulty: room.difficulty,
      worldType: room.worldType,
      cheats: room.cheats,
      bonusChest: room.bonusChest,
      worldTime: Math.floor(room.worldTime),
      weather: room.weather
    },
    spawn,
    players: playersSnapshot,
    chunkDeltas,
    deltas
  });

  broadcastToRoom(room, { type: 'chat', system: true, text: `${player.name} joined the game` });
  broadcastRoomList();
}

// ---------------------------------------------------------------------------
// Authoritative Block Validation & Commands
// ---------------------------------------------------------------------------
function handleBlockSet(client, msg) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  if (!room) return;
  const player = room.players.get(client.id);
  if (!player) return;

  const { x, y, z, blockId } = msg;
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !Number.isInteger(blockId)) return;

  if (y < 0 || y >= WORLD_H || Math.abs(x) > 1000000 || Math.abs(z) > 1000000) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Out of world bounds' });
    return;
  }

  if (room.worldType === 'old' && (x < -128 || x >= 128 || z < -128 || z >= 128)) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Old world border reached' });
    return;
  }

  if (y === 0 && blockId === 0) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Bedrock is unbreakable' });
    return;
  }

  if (blockId < 0 || blockId > MAX_BLOCK_ID) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Invalid block ID' });
    return;
  }

  // Authoritative reach distance check
  const dx = (x + 0.5) - player.x;
  const dy = (y + 0.5) - (player.y + 1.55);
  const dz = (z + 0.5) - player.z;
  if (dx * dx + dy * dy + dz * dz > MAX_REACH * MAX_REACH) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Too far away' });
    return;
  }

  setRoomBlock(room, x, y, z, blockId);
  player.swing = Date.now();

  broadcastToRoom(room, {
    type: 'block_update',
    x, y, z, blockId,
    by: player.id
  });
}

function handleChat(client, msg) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  if (!room) return;
  const player = room.players.get(client.id);
  if (!player) return;

  const text = sanitizeChat(msg.text);
  if (!text) return;

  if (text.startsWith('/')) {
    const parts = text.slice(1).trim().split(/\s+/);
    const cmd = (parts[0] || '').toLowerCase();

    if (cmd === 'spawn') {
      const sp = getRoomSpawn(room);
      player.x = sp.x; player.y = sp.y; player.z = sp.z;
      safeSend(client.ws, { type: 'teleport', x: sp.x, y: sp.y, z: sp.z });
      safeSend(client.ws, { type: 'chat', system: true, text: 'Teleported to world spawn.' });
      return;
    }

    if (cmd === 'tp') {
      if (parts.length === 4 && parts.slice(1).every((v) => Number.isFinite(Number(v)))) {
        const tx = clamp(Number(parts[1]), -999999, 999999);
        const ty = clamp(Number(parts[2]), 1, WORLD_H + 10);
        const tz = clamp(Number(parts[3]), -999999, 999999);
        player.x = tx; player.y = ty; player.z = tz;
        safeSend(client.ws, { type: 'teleport', x: tx, y: ty, z: tz });
        safeSend(client.ws, { type: 'chat', system: true, text: `Teleported to ${tx}, ${ty}, ${tz}.` });
        return;
      }
      const targetQuery = parts.slice(1).join(' ').trim().toLowerCase();
      if (!targetQuery) {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /tp <name> or /tp <x> <y> <z>' });
        return;
      }
      let target = null;
      for (const p of room.players.values()) {
        if (p.id !== player.id && p.name.toLowerCase() === targetQuery) { target = p; break; }
      }
      if (!target) {
        for (const p of room.players.values()) {
          if (p.id !== player.id && p.name.toLowerCase().startsWith(targetQuery)) { target = p; break; }
        }
      }
      if (!target) {
        safeSend(client.ws, { type: 'chat', system: true, text: `Player "${parts.slice(1).join(' ')}" not found.` });
        return;
      }
      player.x = target.x; player.y = target.y + 0.2; player.z = target.z;
      safeSend(client.ws, { type: 'teleport', x: player.x, y: player.y, z: player.z });
      safeSend(client.ws, { type: 'chat', system: true, text: `Teleported to ${target.name}.` });
      return;
    }

    if (cmd === 'time') {
      if (!room.cheats) {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Cheats are disabled in this world.' });
        return;
      }
      const sub = (parts[1] || '').toLowerCase();
      const val = (parts[2] || sub).toLowerCase();
      const presets = { day: 1000, noon: 6000, sunset: 12000, night: 14000, midnight: 18000, sunrise: 23000 };
      let nextTime = presets[val];
      if (nextTime === undefined && Number.isFinite(Number(val))) {
        nextTime = ((Number(val) % DAY_LENGTH_TICKS) + DAY_LENGTH_TICKS) % DAY_LENGTH_TICKS;
      }
      if (nextTime === undefined) {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /time set day|noon|sunset|night|midnight|<ticks>' });
        return;
      }
      room.worldTime = nextTime;
      broadcastToRoom(room, { type: 'env_sync', worldTime: Math.floor(room.worldTime), weather: room.weather });
      broadcastToRoom(room, { type: 'chat', system: true, text: `Set the time to ${Math.floor(room.worldTime)}` });
      return;
    }

    if (cmd === 'weather') {
      if (!room.cheats) {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Cheats are disabled in this world.' });
        return;
      }
      const w = (parts[1] || '').toLowerCase();
      if (!VALID_WEATHERS.has(w)) {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /weather clear|rain|thunder' });
        return;
      }
      room.weather = w;
      room.weatherTicks = 6000;
      broadcastToRoom(room, { type: 'env_sync', worldTime: Math.floor(room.worldTime), weather: room.weather });
      broadcastToRoom(room, { type: 'chat', system: true, text: `Changing to ${w} weather` });
      return;
    }

    if (cmd === 'gamemode' || cmd === 'gm') {
      if (!room.cheats) {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Cheats are disabled in this world.' });
        return;
      }
      const m = (parts[1] || '').toLowerCase();
      const mode = (m === 'c' || m === '1' || m === 'creative') ? 'creative' : (m === 's' || m === '0' || m === 'survival') ? 'survival' : null;
      if (!mode) {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /gamemode creative|survival' });
        return;
      }
      safeSend(client.ws, { type: 'gamemode', gameMode: mode });
      safeSend(client.ws, { type: 'chat', system: true, text: `Your game mode has been updated to ${mode}` });
      return;
    }

    if (cmd === 'players' || cmd === 'list') {
      const names = Array.from(room.players.values()).map((p) => p.name);
      safeSend(client.ws, { type: 'chat', system: true, text: `Players (${names.length}/${room.maxPlayers}): ${names.join(', ')}` });
      return;
    }

    if (cmd === 'help') {
      safeSend(client.ws, {
        type: 'chat',
        system: true,
        text: 'Commands: /tp <name|x y z>, /spawn, /time set <day|night>, /weather <clear|rain|thunder>, /gamemode <c|s>, /players'
      });
      return;
    }

    safeSend(client.ws, { type: 'chat', system: true, text: `Unknown command "/${cmd}". Try /help.` });
    return;
  }

  broadcastToRoom(room, { type: 'chat', from: player.name, color: player.color, text });
}

// ---------------------------------------------------------------------------
// Express HTTP Server & REST API
// ---------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/rooms', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(serializeRoomList());
});

app.get('/health', (_req, res) => {
  let totalPlayers = 0;
  for (const r of rooms.values()) totalPlayers += r.players.size;
  res.json({ ok: true, rooms: rooms.size, players: totalPlayers });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, maxPayload: 32 * 1024 });

// ---------------------------------------------------------------------------
// WebSocket Connections
// ---------------------------------------------------------------------------
let nextClientNum = 1;

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  const client = {
    id: `p${nextClientNum++}`,
    ws,
    name: `Steve${Math.floor(100 + Math.random() * 900)}`,
    color: '#3b82f6',
    roomId: null
  };

  lobbyClients.add(ws);
  safeSend(ws, { type: 'room_list', rooms: serializeRoomList() });

  ws.on('message', (rawData) => {
    let msg;
    try { msg = JSON.parse(rawData.toString()); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'hello': {
        client.name = sanitizeDisplayName(msg.name);
        client.color = sanitizeColor(msg.color);
        if (client.roomId) {
          const room = rooms.get(client.roomId);
          const p = room && room.players.get(client.id);
          if (p) {
            p.name = client.name;
            p.color = client.color;
            broadcastRoomList();
          }
        }
        safeSend(ws, { type: 'hello_ack', id: client.id, name: client.name, color: client.color });
        safeSend(ws, { type: 'room_list', rooms: serializeRoomList() });
        break;
      }

      case 'list_rooms':
        safeSend(ws, { type: 'room_list', rooms: serializeRoomList() });
        break;

      case 'create_room': {
        if (msg.playerName) client.name = sanitizeDisplayName(msg.playerName);
        if (msg.playerColor) client.color = sanitizeColor(msg.playerColor);
        if (rooms.size >= MAX_ROOMS) {
          safeSend(ws, { type: 'error', message: 'Server room limit reached.' });
          return;
        }
        const room = createRoom({
          name: msg.name,
          maxPlayers: msg.maxPlayers,
          seed: msg.seed,
          gameMode: msg.gameMode,
          difficulty: msg.difficulty,
          worldType: msg.worldType,
          cheats: msg.cheats !== undefined ? msg.cheats : true,
          bonusChest: Boolean(msg.bonusChest),
          isDefault: false
        });
        broadcastRoomList();
        joinRoom(client, room.id);
        break;
      }

      case 'join_room': {
        if (msg.playerName) client.name = sanitizeDisplayName(msg.playerName);
        if (msg.playerColor) client.color = sanitizeColor(msg.playerColor);
        if (typeof msg.roomId === 'string') joinRoom(client, msg.roomId);
        break;
      }

      case 'leave_room':
        leaveCurrentRoom(client);
        break;

      case 'chunk_sub': {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        if (!room) return;
        const data = getChunkDeltasPayload(room, msg.chunks);
        if (Object.keys(data).length > 0) {
          safeSend(ws, { type: 'chunk_deltas', chunks: data });
        }
        break;
      }

      case 'move': {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const p = room && room.players.get(client.id);
        if (!p) return;
        if (Number.isFinite(msg.x)) p.x = clamp(msg.x, -1000000, 1000000);
        if (Number.isFinite(msg.y)) p.y = clamp(msg.y, -10, WORLD_H + 30);
        if (Number.isFinite(msg.z)) p.z = clamp(msg.z, -1000000, 1000000);
        if (Number.isFinite(msg.yaw)) p.yaw = msg.yaw;
        if (Number.isFinite(msg.pitch)) p.pitch = clamp(msg.pitch, -1.55, 1.55);
        if (Number.isInteger(msg.held)) p.held = msg.held;
        if (msg.swing) p.swing = Date.now();
        p.sneak = msg.sneak ? 1 : 0;
        if (Number.isFinite(msg.health)) p.health = clamp(msg.health, 0, 20);
        break;
      }

      case 'block_set':
        handleBlockSet(client, msg);
        break;

      case 'chat':
        handleChat(client, msg);
        break;

      default:
        break;
    }
  });

  ws.on('close', () => {
    lobbyClients.delete(ws);
    leaveCurrentRoom(client, { silent: true });
  });

  ws.on('error', () => {
    lobbyClients.delete(ws);
    leaveCurrentRoom(client, { silent: true });
  });
});

// ---------------------------------------------------------------------------
// 15 Hz Authoritative Player Transform + Environment Sync Loop
// ---------------------------------------------------------------------------
let tickCount = 0;

setInterval(() => {
  const now = Date.now();
  tickCount++;
  const shouldSyncEnv = (tickCount % (TICK_HZ * 4)) === 0; // every 4 seconds

  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;

    // Advance Minecraft day/night cycle (~12 real minutes per full 24000-tick day)
    room.worldTime = (room.worldTime + 2.2) % DAY_LENGTH_TICKS;
    room.weatherTicks -= 1;
    if (room.weatherTicks <= 0) {
      if (room.weather === 'clear') {
        room.weather = Math.random() < 0.78 ? 'rain' : 'thunder';
        room.weatherTicks = 2500 + Math.floor(Math.random() * 3500);
      } else {
        room.weather = 'clear';
        room.weatherTicks = 7000 + Math.floor(Math.random() * 9000);
      }
      broadcastToRoom(room, { type: 'env_sync', worldTime: Math.floor(room.worldTime), weather: room.weather });
    } else if (shouldSyncEnv) {
      broadcastToRoom(room, { type: 'env_sync', worldTime: Math.floor(room.worldTime), weather: room.weather });
    }

    const players = [];
    for (const p of room.players.values()) {
      players.push({
        id: p.id, name: p.name, color: p.color,
        x: round2(p.x), y: round2(p.y), z: round2(p.z),
        yaw: round2(p.yaw), pitch: round2(p.pitch),
        held: p.held,
        swing: (now - p.swing) < 220 ? 1 : 0,
        sneak: p.sneak,
        health: p.health
      });
    }
    broadcastToRoom(room, { type: 'state', players });
  }
}, Math.round(1000 / TICK_HZ));

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, HEARTBEAT_MS);

server.listen(PORT, () => {
  console.log(`PocketCraft PE Server listening on http://localhost:${PORT}`);
});
