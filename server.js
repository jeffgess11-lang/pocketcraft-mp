'use strict';

const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');

// ---------------------------------------------------------------------------
// Minecraft Bedrock Edition 1.8.0 Authoritative Multiplayer Server
// Supports Overworld, Nether & End dimensions, Infinite Chunks & 1.8 Commands
// ---------------------------------------------------------------------------
const PORT = parseInt(process.env.PORT || '3000', 10);
const CHUNK_SIZE = 16;
const WORLD_H = 160;
const SEA_LEVEL = 62;
const MAX_BLOCK_ID = 250;
const MAX_REACH = 7.6;
const TICK_HZ = 15;
const EMPTY_ROOM_TTL_MS = 5 * 60 * 1000;
const MAX_ROOMS = 40;
const HEARTBEAT_MS = 25000;
const DAY_LENGTH_TICKS = 24000;

const VALID_MODES = new Set(['survival', 'creative', 'adventure']);
const VALID_DIFFS = new Set(['peaceful', 'easy', 'normal', 'hard']);
const VALID_TYPES = new Set(['infinite', 'flat', 'old']);
const VALID_WEATHERS = new Set(['clear', 'rain', 'thunder']);
const VALID_DIMS = new Set(['overworld', 'nether', 'end']);

// ---------------------------------------------------------------------------
// Deterministic Surface Spawn Estimator (matches public/js/world.js)
// ---------------------------------------------------------------------------
function hash2(seed, x, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(seed, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(seed, xi, zi), b = hash2(seed, xi + 1, zi);
  const c = hash2(seed, xi, zi + 1), d = hash2(seed, xi + 1, zi + 1);
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}

function fbm2(seed, x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(seed + i * 97, x * freq, z * freq) * amp;
    norm += amp; amp *= 0.5; freq *= 2.02;
  }
  return val / norm;
}

function ridgedFbm2(seed, x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(seed + i * 131, x * freq, z * freq);
    const r = 1.0 - Math.abs(n * 2.0 - 1.0);
    val += (r * r) * amp; norm += amp; amp *= 0.52; freq *= 2.05;
  }
  return val / norm;
}

function estimateSurfaceY(seed, worldType, dim, x, z) {
  if (dim === 'nether') return 64;
  if (dim === 'end') return 64;
  if (worldType === 'flat') return 4;
  const cont = fbm2(seed + 11, x * 0.0055, z * 0.0055, 3);
  const ridge = ridgedFbm2(seed + 47, x * 0.0095, z * 0.0095, 4);
  const hills = fbm2(seed + 73, x * 0.016, z * 0.016, 4);
  const detail = fbm2(seed + 193, x * 0.048, z * 0.048, 2);
  const lakeField = fbm2(seed + 317, x * 0.011, z * 0.011, 3);
  const river = Math.abs(fbm2(seed + 419, x * 0.0065, z * 0.0065, 3) - 0.5);

  let h = 65 + (hills - 0.45) * 20 + (detail - 0.5) * 4;
  const mtnMask = Math.max(0, (cont - 0.46) / 0.54);
  h += Math.pow(ridge, 1.55) * (26 + mtnMask * 72);
  if (cont < 0.34) { const ot = (0.34 - cont) / 0.34; h -= ot * ot * 44; }
  if (lakeField < 0.35) { const lt = (0.35 - lakeField) / 0.35; h -= lt * lt * 40; }
  if (river < 0.055) { const rt = 1 - river / 0.055; h -= rt * rt * 18; }

  const distSq = x * x + z * z;
  if (distSq < 196) {
    const t = Math.max(0, 1 - distSq / 196);
    h = h * (1 - t * 0.78) + 69 * (t * 0.78);
  }
  return Math.max(8, Math.min(WORLD_H - 12, Math.floor(h)));
}

function getRoomSpawn(room, dim = 'overworld') {
  const sx = room.worldSpawn?.x ?? 0;
  const sz = room.worldSpawn?.z ?? 0;
  if (dim === 'nether') return { x: 0.5, y: 66, z: 0.5 };
  if (dim === 'end') return { x: 0.5, y: 72, z: 0.5 };
  const baseY = Math.max(estimateSurfaceY(room.seed, room.worldType, dim, sx, sz), room.worldType === 'flat' ? 4 : SEA_LEVEL + 1);
  return { x: sx + 0.5, y: baseY + 2.2, z: sz + 0.5 };
}

// ---------------------------------------------------------------------------
// Sanitizers & Helpers
// ---------------------------------------------------------------------------
function sanitizeDisplayName(raw) {
  const cleaned = String(raw || '').replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'Steve' + Math.floor(100 + Math.random() * 900);
}
function sanitizeRoomName(raw) {
  const cleaned = String(raw || '').replace(/[^\w\- !#&'.]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 28);
  return cleaned.length >= 2 ? cleaned : `Bedrock World ${Math.floor(10 + Math.random() * 90)}`;
}
function sanitizeColor(raw) {
  return (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) ? raw.toLowerCase() : '#3b82f6';
}
function sanitizeChat(raw) {
  return String(raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 220);
}
function parseSeed(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return Math.floor(10000 + Math.random() * 9000000);
  const n = Number(raw);
  if (Number.isInteger(n) && Math.abs(n) < 2147483647) return n;
  let h = 0;
  for (const ch of String(raw)) h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0;
  return h || 133701;
}
function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }
function round2(v) { return Math.round(v * 100) / 100; }
function safeSend(ws, payload) { if (ws.readyState === 1) ws.send(JSON.stringify(payload)); }

function chunkKeyOf(dim, x, z) {
  const cx = Math.floor(x / CHUNK_SIZE);
  const cz = Math.floor(z / CHUNK_SIZE);
  const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  return { cx, cz, lx, lz, key: `${dim}:${cx},${cz}` };
}

// ---------------------------------------------------------------------------
// Room Management (Dimension-Aware Infinite Chunk Deltas)
// ---------------------------------------------------------------------------
const rooms = new Map();
const lobbyClients = new Set();

function createRoom({
  id, name, maxPlayers = 12, seed,
  gameMode = 'survival', difficulty = 'normal', worldType = 'infinite',
  cheats = true, bonusChest = false, isDefault = false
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
    worldSpawn: { x: 0, z: 0 },
    gamerules: { keepInventory: false, doDaylightCycle: true, mobGriefing: true },
    worldTime: 1800,
    weather: 'clear',
    weatherTicks: 6000 + Math.floor(Math.random() * 8000),
    players: new Map(),
    chunkDeltas: new Map(), // "dim:cx,cz" -> Map<"lx,y,lz", blockId>
    chests: new Map(),      // "dim:x,y,z" -> Array(27) of {id,count,enchants?,customName?}|null
    cleanupTimer: null,
    createdAt: Date.now()
  };
  rooms.set(roomId, room);
  return room;
}

createRoom({ id: 'hub', name: 'HUB', maxPlayers: 12, seed: 133701, gameMode: 'creative', difficulty: 'normal', worldType: 'infinite', cheats: true, isDefault: true });
createRoom({ id: 'survival-hub', name: 'Survival Realm', maxPlayers: 12, seed: 424242, gameMode: 'survival', difficulty: 'normal', worldType: 'infinite', cheats: true, bonusChest: true, isDefault: true });

function serializeRoomList() {
  const list = [];
  for (const room of rooms.values()) {
    const names = [];
    for (const p of room.players.values()) names.push(p.name);
    list.push({
      id: room.id, name: room.name, playerCount: room.players.size, maxPlayers: room.maxPlayers,
      players: names, isDefault: room.isDefault, gameMode: room.gameMode,
      difficulty: room.difficulty, worldType: room.worldType, seed: room.seed
    });
  }
  list.sort((a, b) => (a.isDefault !== b.isDefault ? (a.isDefault ? -1 : 1) : b.playerCount - a.playerCount || a.name.localeCompare(b.name)));
  return list;
}

function broadcastRoomList() {
  if (lobbyClients.size === 0) return;
  const payload = JSON.stringify({ type: 'room_list', rooms: serializeRoomList() });
  for (const ws of lobbyClients) if (ws.readyState === 1) ws.send(payload);
}

function broadcastToRoom(room, obj, excludeId = null, dimFilter = null) {
  const raw = JSON.stringify(obj);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (dimFilter && p.dim !== dimFilter) continue;
    if (p.ws.readyState === 1) p.ws.send(raw);
  }
}

function scheduleRoomCleanup(room) {
  if (room.isDefault) return;
  if (room.cleanupTimer) { clearTimeout(room.cleanupTimer); room.cleanupTimer = null; }
  if (room.players.size === 0) {
    room.cleanupTimer = setTimeout(() => {
      if (room.players.size === 0 && !room.isDefault) { rooms.delete(room.id); broadcastRoomList(); }
    }, EMPTY_ROOM_TTL_MS);
  }
}

function sanitizeChestSlots(raw) {
  const out = new Array(27).fill(null);
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < 27; i++) {
    const s = raw[i];
    if (!s || typeof s !== 'object') continue;
    const id = s.id | 0;
    const count = clamp(s.count | 0, 1, 64);
    if (id <= 0 || id > 400) continue;
    const clean = { id, count };
    if (s.enchants && typeof s.enchants === 'object') {
      const eClean = {};
      for (const [k, v] of Object.entries(s.enchants)) {
        if (/^[a-z_]{2,24}$/.test(k) && Number.isFinite(Number(v))) eClean[k] = clamp(parseInt(v, 10), 1, 5);
      }
      if (Object.keys(eClean).length > 0) clean.enchants = eClean;
    }
    if (typeof s.customName === 'string' && s.customName.trim()) {
      clean.customName = s.customName.replace(/[\r\n\t<>]+/g, '').trim().slice(0, 28);
    }
    out[i] = clean;
  }
  return out;
}

function setRoomBlock(room, dim, x, y, z, blockId) {
  const { key, lx, lz } = chunkKeyOf(dim, x, z);
  let map = room.chunkDeltas.get(key);
  if (!map) { map = new Map(); room.chunkDeltas.set(key, map); }
  map.set(`${lx},${y},${lz}`, blockId);
  if (blockId === 0) room.chests.delete(`${dim}:${x},${y},${z}`);
}

function getChunkDeltasPayload(room, dim, chunkList) {
  const result = {};
  if (!Array.isArray(chunkList)) return result;
  const limit = Math.min(chunkList.length, 64);
  for (let i = 0; i < limit; i++) {
    const pair = chunkList[i];
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const cx = pair[0] | 0, cz = pair[1] | 0;
    const map = room.chunkDeltas.get(`${dim}:${cx},${cz}`);
    if (!map || map.size === 0) continue;
    const arr = [];
    for (const [k, bid] of map.entries()) {
      const p = k.split(',');
      arr.push([parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10), bid]);
    }
    result[`${cx},${cz}`] = arr;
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
  if (!room) { safeSend(client.ws, { type: 'error', message: 'World no longer exists.' }); safeSend(client.ws, { type: 'room_list', rooms: serializeRoomList() }); return; }
  if (client.roomId === room.id) return;
  if (room.players.size >= room.maxPlayers) { safeSend(client.ws, { type: 'error', message: `World "${room.name}" is full.` }); return; }
  if (client.roomId) leaveCurrentRoom(client, { silent: true });

  lobbyClients.delete(client.ws);
  if (room.cleanupTimer) { clearTimeout(room.cleanupTimer); room.cleanupTimer = null; }

  const spawn = getRoomSpawn(room, 'overworld');
  const player = {
    id: client.id, ws: client.ws, name: client.name, color: client.color,
    dim: 'overworld', x: spawn.x, y: spawn.y, z: spawn.z,
    yaw: 0, pitch: 0, held: 1, swing: 0, sneak: 0, health: 20,
    spawnpoint: null
  };
  room.players.set(client.id, player);
  client.roomId = room.id;

  const initChunks = [];
  for (let cz = -4; cz <= 4; cz++) for (let cx = -4; cx <= 4; cx++) initChunks.push([cx, cz]);
  const chunkDeltas = getChunkDeltasPayload(room, 'overworld', initChunks);

  const playersSnapshot = [];
  for (const p of room.players.values()) {
    if (p.dim !== 'overworld') continue;
    playersSnapshot.push({
      id: p.id, name: p.name, color: p.color, dim: p.dim,
      x: round2(p.x), y: round2(p.y), z: round2(p.z),
      yaw: round2(p.yaw), pitch: round2(p.pitch),
      held: p.held, swing: 0, sneak: p.sneak, health: p.health
    });
  }

  safeSend(client.ws, {
    type: 'room_joined',
    selfId: client.id,
    room: {
      id: room.id, name: room.name, seed: room.seed, maxPlayers: room.maxPlayers,
      isDefault: room.isDefault, gameMode: room.gameMode, difficulty: room.difficulty,
      worldType: room.worldType, cheats: room.cheats, bonusChest: room.bonusChest,
      worldTime: Math.floor(room.worldTime), weather: room.weather, gamerules: room.gamerules
    },
    spawn,
    players: playersSnapshot,
    chunkDeltas
  });

  broadcastToRoom(room, { type: 'chat', system: true, text: `${player.name} joined the game` });
  broadcastRoomList();
}

// ---------------------------------------------------------------------------
// Authoritative Block Validation & Bedrock 1.8.0 Command Suite
// ---------------------------------------------------------------------------
function handleBlockSet(client, msg) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  const player = room && room.players.get(client.id);
  if (!player) return;

  const { x, y, z, blockId } = msg;
  const dim = VALID_DIMS.has(msg.dim) ? msg.dim : player.dim;
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !Number.isInteger(blockId)) return;
  if (y < 0 || y >= WORLD_H || Math.abs(x) > 1000000 || Math.abs(z) > 1000000) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Out of world bounds' }); return;
  }
  if (y === 0 && blockId === 0) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Bedrock is unbreakable' }); return;
  }
  if (blockId < 0 || blockId > MAX_BLOCK_ID) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Invalid block ID' }); return;
  }
  const dx = (x + 0.5) - player.x, dy = (y + 0.5) - (player.y + 1.55), dz = (z + 0.5) - player.z;
  if (!msg.force && dx * dx + dy * dy + dz * dz > MAX_REACH * MAX_REACH) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Too far away' }); return;
  }

  setRoomBlock(room, dim, x, y, z, blockId);
  player.swing = Date.now();
  broadcastToRoom(room, { type: 'block_update', dim, x, y, z, blockId, by: player.id }, null, dim);
}

function handleChat(client, msg) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  const player = room && room.players.get(client.id);
  if (!player) return;

  const text = sanitizeChat(msg.text);
  if (!text) return;

  if (text.startsWith('/')) {
    const parts = text.slice(1).trim().split(/\s+/);
    const cmd = (parts[0] || '').toLowerCase();

    if (cmd === 'spawn') {
      const sp = player.spawnpoint || getRoomSpawn(room, player.dim);
      player.x = sp.x; player.y = sp.y; player.z = sp.z;
      safeSend(client.ws, { type: 'teleport', x: sp.x, y: sp.y, z: sp.z, dim: player.dim });
      safeSend(client.ws, { type: 'chat', system: true, text: 'Teleported to spawn.' });
      return;
    }

    if (cmd === 'spawnpoint') {
      player.spawnpoint = { x: round2(player.x), y: round2(player.y), z: round2(player.z) };
      safeSend(client.ws, { type: 'chat', system: true, text: `Set ${player.name}'s spawn point to (${Math.floor(player.x)}, ${Math.floor(player.y)}, ${Math.floor(player.z)})` });
      return;
    }

    if (cmd === 'setworldspawn') {
      room.worldSpawn = { x: Math.floor(player.x), z: Math.floor(player.z) };
      broadcastToRoom(room, { type: 'chat', system: true, text: `Set world spawn to ${room.worldSpawn.x}, ${Math.floor(player.y)}, ${room.worldSpawn.z}` });
      return;
    }

    if (cmd === 'tp' || cmd === 'teleport') {
      if (parts.length === 4 && parts.slice(1).every((v) => Number.isFinite(Number(v)))) {
        player.x = clamp(Number(parts[1]), -999999, 999999);
        player.y = clamp(Number(parts[2]), 1, WORLD_H + 20);
        player.z = clamp(Number(parts[3]), -999999, 999999);
        safeSend(client.ws, { type: 'teleport', x: player.x, y: player.y, z: player.z, dim: player.dim });
        safeSend(client.ws, { type: 'chat', system: true, text: `Teleported to ${player.x}, ${player.y}, ${player.z}.` });
        return;
      }
      const q = parts.slice(1).join(' ').trim().toLowerCase();
      let target = null;
      for (const p of room.players.values()) if (p.id !== player.id && p.name.toLowerCase() === q) { target = p; break; }
      if (!target) for (const p of room.players.values()) if (p.id !== player.id && p.name.toLowerCase().startsWith(q)) { target = p; break; }
      if (!target) { safeSend(client.ws, { type: 'chat', system: true, text: `Player "${q}" not found.` }); return; }
      player.dim = target.dim; player.x = target.x; player.y = target.y + 0.2; player.z = target.z;
      safeSend(client.ws, { type: 'teleport', x: player.x, y: player.y, z: player.z, dim: player.dim });
      safeSend(client.ws, { type: 'chat', system: true, text: `Teleported to ${target.name}.` });
      return;
    }

    if (cmd === 'dimension' || cmd === 'dim') {
      const targetDim = (parts[1] || '').toLowerCase();
      if (!VALID_DIMS.has(targetDim)) { safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /dimension overworld|nether|end' }); return; }
      player.dim = targetDim;
      const sp = getRoomSpawn(room, targetDim);
      player.x = sp.x; player.y = sp.y; player.z = sp.z;
      safeSend(client.ws, { type: 'teleport', x: sp.x, y: sp.y, z: sp.z, dim: targetDim });
      return;
    }

    if (cmd === 'time') {
      if (!room.cheats) { safeSend(client.ws, { type: 'chat', system: true, text: 'Cheats are disabled.' }); return; }
      const val = (parts[2] || parts[1] || '').toLowerCase();
      const presets = { day: 1000, noon: 6000, sunset: 12000, night: 14000, midnight: 18000, sunrise: 23000 };
      let nextTime = presets[val];
      if (nextTime === undefined && Number.isFinite(Number(val))) nextTime = ((Number(val) % DAY_LENGTH_TICKS) + DAY_LENGTH_TICKS) % DAY_LENGTH_TICKS;
      if (nextTime === undefined) { safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /time set day|noon|sunset|night|midnight|<ticks>' }); return; }
      room.worldTime = nextTime;
      broadcastToRoom(room, { type: 'env_sync', worldTime: Math.floor(room.worldTime), weather: room.weather });
      broadcastToRoom(room, { type: 'chat', system: true, text: `Set the time to ${Math.floor(room.worldTime)}` });
      return;
    }

    if (cmd === 'weather') {
      if (!room.cheats) { safeSend(client.ws, { type: 'chat', system: true, text: 'Cheats are disabled.' }); return; }
      const w = (parts[1] || '').toLowerCase();
      if (!VALID_WEATHERS.has(w)) { safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /weather clear|rain|thunder' }); return; }
      room.weather = w; room.weatherTicks = 6000;
      broadcastToRoom(room, { type: 'env_sync', worldTime: Math.floor(room.worldTime), weather: room.weather });
      broadcastToRoom(room, { type: 'chat', system: true, text: `Changing to ${w} weather` });
      return;
    }

    if (cmd === 'gamemode' || cmd === 'gm') {
      if (!room.cheats) { safeSend(client.ws, { type: 'chat', system: true, text: 'Cheats are disabled.' }); return; }
      const m = (parts[1] || '').toLowerCase();
      const mode = (m === 'c' || m === '1' || m === 'creative') ? 'creative'
        : (m === 's' || m === '0' || m === 'survival') ? 'survival'
        : (m === 'a' || m === '2' || m === 'adventure') ? 'adventure' : null;
      if (!mode) { safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /gamemode survival|creative|adventure' }); return; }
      safeSend(client.ws, { type: 'gamemode', gameMode: mode });
      safeSend(client.ws, { type: 'chat', system: true, text: `Your game mode has been updated to ${mode}` });
      return;
    }

    if (cmd === 'difficulty') {
      const d = (parts[1] || '').toLowerCase();
      const map = { p: 'peaceful', '0': 'peaceful', peaceful: 'peaceful', e: 'easy', '1': 'easy', easy: 'easy', n: 'normal', '2': 'normal', normal: 'normal', h: 'hard', '3': 'hard', hard: 'hard' };
      if (!map[d]) { safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /difficulty peaceful|easy|normal|hard' }); return; }
      room.difficulty = map[d];
      broadcastToRoom(room, { type: 'difficulty', difficulty: room.difficulty });
      broadcastToRoom(room, { type: 'chat', system: true, text: `Difficulty set to ${room.difficulty}` });
      return;
    }

    if (cmd === 'gamerule') {
      const rule = parts[1];
      const val = (parts[2] || '').toLowerCase();
      if (rule in room.gamerules && (val === 'true' || val === 'false')) {
        room.gamerules[rule] = (val === 'true');
        broadcastToRoom(room, { type: 'gamerules', gamerules: room.gamerules });
        broadcastToRoom(room, { type: 'chat', system: true, text: `Game rule ${rule} has been updated to ${val}` });
        return;
      }
      safeSend(client.ws, { type: 'chat', system: true, text: 'Rules: keepInventory, doDaylightCycle, mobGriefing (true/false)' });
      return;
    }

    if (cmd === 'setblock' || cmd === 'fill') {
      if (!room.cheats) { safeSend(client.ws, { type: 'chat', system: true, text: 'Cheats are disabled.' }); return; }
      safeSend(client.ws, { type: 'client_cmd', text });
      return;
    }

    if (['give', 'summon', 'effect', 'enchant', 'kill', 'clear', 'locate', 'title'].includes(cmd)) {
      if (!room.cheats && cmd !== 'kill' && cmd !== 'locate') {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Cheats are disabled.' }); return;
      }
      safeSend(client.ws, { type: 'client_cmd', text });
      return;
    }

    if (cmd === 'say') {
      const sayText = parts.slice(1).join(' ');
      if (sayText) broadcastToRoom(room, { type: 'chat', system: true, text: `[${player.name}] ${sayText}` });
      return;
    }

    if (cmd === 'players' || cmd === 'list') {
      const names = Array.from(room.players.values()).map((p) => `${p.name} (${p.dim})`);
      safeSend(client.ws, { type: 'chat', system: true, text: `Players (${names.length}/${room.maxPlayers}): ${names.join(', ')}` });
      return;
    }

    if (cmd === 'help') {
      safeSend(client.ws, {
        type: 'chat', system: true,
        text: 'Bedrock 1.8 Commands: /give, /summon, /effect, /enchant, /fill, /setblock, /tp, /spawn, /spawnpoint, /time, /weather, /gamemode, /difficulty, /dimension <overworld|nether|end>, /locate, /kill, /clear, /gamerule'
      });
      return;
    }

    safeSend(client.ws, { type: 'chat', system: true, text: `Unknown command "/${cmd}". Try /help.` });
    return;
  }

  broadcastToRoom(room, { type: 'chat', from: player.name, color: player.color, text });
}

// ---------------------------------------------------------------------------
// Express HTTP Server & WebSocket Hub
// ---------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/rooms', (_req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json(serializeRoomList()); });
app.get('/health', (_req, res) => {
  let totalPlayers = 0; for (const r of rooms.values()) totalPlayers += r.players.size;
  res.json({ ok: true, version: 'bedrock-1.8.0', rooms: rooms.size, players: totalPlayers });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, maxPayload: 32 * 1024 });

let nextClientNum = 1;
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  const client = { id: `p${nextClientNum++}`, ws, name: `Steve${Math.floor(100 + Math.random() * 900)}`, color: '#3b82f6', roomId: null };
  lobbyClients.add(ws);
  safeSend(ws, { type: 'room_list', rooms: serializeRoomList() });

  ws.on('message', (rawData) => {
    let msg; try { msg = JSON.parse(rawData.toString()); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;
    switch (msg.type) {
      case 'hello': {
        client.name = sanitizeDisplayName(msg.name);
        client.color = sanitizeColor(msg.color);
        if (client.roomId) {
          const room = rooms.get(client.roomId);
          const p = room && room.players.get(client.id);
          if (p) { p.name = client.name; p.color = client.color; broadcastRoomList(); }
        }
        safeSend(ws, { type: 'hello_ack', id: client.id, name: client.name, color: client.color });
        safeSend(ws, { type: 'room_list', rooms: serializeRoomList() });
        break;
      }
      case 'list_rooms': safeSend(ws, { type: 'room_list', rooms: serializeRoomList() }); break;
      case 'create_room': {
        if (msg.playerName) client.name = sanitizeDisplayName(msg.playerName);
        if (msg.playerColor) client.color = sanitizeColor(msg.playerColor);
        if (rooms.size >= MAX_ROOMS) { safeSend(ws, { type: 'error', message: 'Server room limit reached.' }); return; }
        const room = createRoom({
          name: msg.name, maxPlayers: msg.maxPlayers, seed: msg.seed,
          gameMode: msg.gameMode, difficulty: msg.difficulty, worldType: msg.worldType,
          cheats: msg.cheats !== undefined ? msg.cheats : true, bonusChest: Boolean(msg.bonusChest)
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
      case 'leave_room': leaveCurrentRoom(client); break;
      case 'chunk_sub': {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const p = room && room.players.get(client.id);
        if (!p) return;
        const dim = VALID_DIMS.has(msg.dim) ? msg.dim : p.dim;
        const data = getChunkDeltasPayload(room, dim, msg.chunks);
        if (Object.keys(data).length > 0) safeSend(ws, { type: 'chunk_deltas', dim, chunks: data });
        break;
      }
      case 'dim_change': {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const p = room && room.players.get(client.id);
        if (!p || !VALID_DIMS.has(msg.dim)) return;
        p.dim = msg.dim;
        const sp = getRoomSpawn(room, msg.dim);
        p.x = sp.x; p.y = sp.y; p.z = sp.z;
        safeSend(ws, { type: 'teleport', x: sp.x, y: sp.y, z: sp.z, dim: p.dim });
        break;
      }
      case 'move': {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const p = room && room.players.get(client.id);
        if (!p) return;
        if (Number.isFinite(msg.x)) p.x = clamp(msg.x, -1000000, 1000000);
        if (Number.isFinite(msg.y)) p.y = clamp(msg.y, -20, WORLD_H + 60);
        if (Number.isFinite(msg.z)) p.z = clamp(msg.z, -1000000, 1000000);
        if (Number.isFinite(msg.yaw)) p.yaw = msg.yaw;
        if (Number.isFinite(msg.pitch)) p.pitch = clamp(msg.pitch, -1.55, 1.55);
        if (Number.isInteger(msg.held)) p.held = msg.held;
        if (msg.swing) p.swing = Date.now();
        p.sneak = msg.sneak ? 1 : 0;
        if (Number.isFinite(msg.health)) p.health = clamp(msg.health, 0, 20);
        break;
      }
      case 'block_set': handleBlockSet(client, msg); break;
      case 'chest_open': {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const p = room && room.players.get(client.id);
        if (!p) return;
        const { x, y, z } = msg;
        const dim = VALID_DIMS.has(msg.dim) ? msg.dim : p.dim;
        if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) return;
        const ck = `${dim}:${x},${y},${z}`;
        if (!room.chests.has(ck) && Array.isArray(msg.initSlots)) {
          room.chests.set(ck, sanitizeChestSlots(msg.initSlots));
        }
        const slots = room.chests.get(ck) || new Array(27).fill(null);
        safeSend(ws, { type: 'chest_data', dim, x, y, z, slots });
        break;
      }
      case 'chest_update': {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const p = room && room.players.get(client.id);
        if (!p) return;
        const { x, y, z } = msg;
        const dim = VALID_DIMS.has(msg.dim) ? msg.dim : p.dim;
        if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) return;
        const dx = (x + 0.5) - p.x, dy = (y + 0.5) - (p.y + 1.55), dz = (z + 0.5) - p.z;
        if (dx * dx + dy * dy + dz * dz > (MAX_REACH + 2) * (MAX_REACH + 2)) return;
        const slots = sanitizeChestSlots(msg.slots);
        room.chests.set(`${dim}:${x},${y},${z}`, slots);
        broadcastToRoom(room, { type: 'chest_data', dim, x, y, z, slots, by: client.id }, client.id, dim);
        break;
      }
      case 'chat': handleChat(client, msg); break;
    }
  });

  ws.on('close', () => { lobbyClients.delete(ws); leaveCurrentRoom(client, { silent: true }); });
  ws.on('error', () => { lobbyClients.delete(ws); leaveCurrentRoom(client, { silent: true }); });
});

// 15 Hz Authoritative State & Environment Sync
let tickCount = 0;
setInterval(() => {
  const now = Date.now();
  tickCount++;
  const shouldSyncEnv = (tickCount % (TICK_HZ * 4)) === 0;

  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;
    if (room.gamerules.doDaylightCycle) room.worldTime = (room.worldTime + 2.2) % DAY_LENGTH_TICKS;
    room.weatherTicks -= 1;
    if (room.weatherTicks <= 0) {
      room.weather = room.weather === 'clear' ? (Math.random() < 0.78 ? 'rain' : 'thunder') : 'clear';
      room.weatherTicks = room.weather === 'clear' ? (7000 + Math.floor(Math.random() * 9000)) : (2500 + Math.floor(Math.random() * 3500));
      broadcastToRoom(room, { type: 'env_sync', worldTime: Math.floor(room.worldTime), weather: room.weather });
    } else if (shouldSyncEnv) {
      broadcastToRoom(room, { type: 'env_sync', worldTime: Math.floor(room.worldTime), weather: room.weather });
    }

    const players = [];
    for (const p of room.players.values()) {
      players.push({
        id: p.id, name: p.name, color: p.color, dim: p.dim,
        x: round2(p.x), y: round2(p.y), z: round2(p.z),
        yaw: round2(p.yaw), pitch: round2(p.pitch),
        held: p.held, swing: (now - p.swing) < 220 ? 1 : 0, sneak: p.sneak, health: p.health
      });
    }
    broadcastToRoom(room, { type: 'state', players });
  }
}, Math.round(1000 / TICK_HZ));

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, HEARTBEAT_MS);

server.listen(PORT, () => console.log(`PocketCraft Bedrock 1.8.0 Server listening on http://localhost:${PORT}`));
