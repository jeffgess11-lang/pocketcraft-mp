'use strict';

const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');

// ---------------------------------------------------------------------------
// Configuration & World Constants
// ---------------------------------------------------------------------------
const PORT = parseInt(process.env.PORT || '3000', 10);
const WORLD_W = 48;
const WORLD_H = 24;
const WORLD_D = 48;
const SEA_LEVEL = 7;
const MAX_BLOCK_ID = 71; // 0 = air, 1..71 = classic MCPE blocks
const MAX_REACH = 6.8;   // Authoritative block interaction reach (blocks)
const TICK_HZ = 15;
const EMPTY_ROOM_TTL_MS = 5 * 60 * 1000; // 5 minutes for empty custom rooms
const MAX_ROOMS = 40;
const HEARTBEAT_MS = 25000;

const VALID_COLORS = new Set([
  '#3b82f6', '#ef4444', '#22c55e', '#f59e0b',
  '#a855f7', '#ec4899', '#06b6d4', '#f97316',
  '#84cc16', '#e2e8f0'
]);

// ---------------------------------------------------------------------------
// Deterministic Terrain Height (matches client generator for /spawn)
// ---------------------------------------------------------------------------
function hash2D(seed, x, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(seed, x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2D(seed, xi, zi);
  const b = hash2D(seed, xi + 1, zi);
  const c = hash2D(seed, xi, zi + 1);
  const d = hash2D(seed, xi + 1, zi + 1);
  return (a + (b - a) * u) + ((c - a) + (a - b - c + d) * u) * v;
}

function getTerrainHeight(seed, x, z) {
  const n1 = smoothNoise(seed, x * 0.085, z * 0.085);
  const n2 = smoothNoise(seed + 101, x * 0.19, z * 0.19) * 0.45;
  const n3 = smoothNoise(seed + 211, x * 0.04, z * 0.04) * 0.7;
  let h = 5.2 + (n1 * 5.2 + n2 * 2.5 + n3 * 3.0);

  // Keep central spawn plateau gentle & dry
  const dx = x - 24;
  const dz = z - 24;
  const distSq = dx * dx + dz * dz;
  if (distSq < 36) {
    const t = Math.max(0, 1 - distSq / 36);
    h = h * (1 - t * 0.65) + 9.5 * (t * 0.65);
  }
  return Math.max(3, Math.min(WORLD_H - 6, Math.floor(h)));
}

function getRoomSpawn(room) {
  const sx = 24;
  const sz = 24;
  let baseY = Math.max(getTerrainHeight(room.seed, sx, sz), SEA_LEVEL);

  // Respect modified blocks directly at spawn column so players don't spawn inside blocks
  for (let y = WORLD_H - 3; y >= 1; y--) {
    const mod = room.blocks.get(`${sx},${y},${sz}`);
    if (mod !== undefined) {
      if (mod !== 0) {
        return { x: sx + 0.5, y: Math.min(WORLD_H - 2, y + 1.1), z: sz + 0.5 };
      }
    } else if (y <= baseY) {
      return { x: sx + 0.5, y: y + 1.1, z: sz + 0.5 };
    }
  }
  return { x: sx + 0.5, y: baseY + 1.1, z: sz + 0.5 };
}

// ---------------------------------------------------------------------------
// Input Sanitization Helpers
// ---------------------------------------------------------------------------
function sanitizeDisplayName(raw) {
  const cleaned = String(raw || '')
    .replace(/[^\w\- ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  if (cleaned.length < 2) {
    return 'Steve' + Math.floor(100 + Math.random() * 900);
  }
  return cleaned;
}

function sanitizeRoomName(raw) {
  const cleaned = String(raw || '')
    .replace(/[^\w\- !#&'.]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : `World ${Math.floor(100 + Math.random() * 900)}`;
}

function sanitizeColor(raw) {
  if (typeof raw === 'string' && VALID_COLORS.has(raw.toLowerCase())) {
    return raw.toLowerCase();
  }
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toLowerCase();
  }
  return '#3b82f6';
}

function sanitizeChat(raw) {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 160);
}

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function safeSend(ws, payload) {
  if (ws.readyState === 1) { // WebSocket.OPEN
    ws.send(JSON.stringify(payload));
  }
}

// ---------------------------------------------------------------------------
// Room State Management
// ---------------------------------------------------------------------------
const rooms = new Map();        // roomId -> Room
const lobbyClients = new Set(); // ws clients currently viewing the lobby

function createRoom({ id, name, maxPlayers = 12, seed, isDefault = false }) {
  const roomId = id || crypto.randomBytes(4).toString('hex');
  const room = {
    id: roomId,
    name: isDefault ? name : sanitizeRoomName(name),
    maxPlayers: clamp(parseInt(maxPlayers, 10) || 12, 2, 24),
    seed: Number.isInteger(seed) ? seed : Math.floor(10000 + Math.random() * 900000),
    isDefault: Boolean(isDefault),
    players: new Map(), // clientId -> playerState
    blocks: new Map(),  // "x,y,z" -> blockId
    cleanupTimer: null,
    createdAt: Date.now()
  };
  rooms.set(roomId, room);
  return room;
}

// Persistent default public HUB room
createRoom({
  id: 'hub',
  name: 'HUB',
  maxPlayers: 12,
  seed: 133701,
  isDefault: true
});

function serializeRoomList() {
  const list = [];
  for (const room of rooms.values()) {
    const names = [];
    for (const p of room.players.values()) {
      names.push(p.name);
    }
    list.push({
      id: room.id,
      name: room.name,
      playerCount: room.players.size,
      maxPlayers: room.maxPlayers,
      players: names,
      isDefault: room.isDefault
    });
  }
  // Keep default HUB pinned first, then sort by playerCount desc, then newest
  list.sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (b.playerCount !== a.playerCount) return b.playerCount - a.playerCount;
    return a.name.localeCompare(b.name);
  });
  return list;
}

function broadcastRoomList() {
  if (lobbyClients.size === 0) return;
  const payload = JSON.stringify({
    type: 'room_list',
    rooms: serializeRoomList()
  });
  for (const ws of lobbyClients) {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  }
}

function broadcastToRoom(room, obj, excludeId = null) {
  const raw = JSON.stringify(obj);
  for (const player of room.players.values()) {
    if (excludeId && player.id === excludeId) continue;
    if (player.ws.readyState === 1) {
      player.ws.send(raw);
    }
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

function leaveCurrentRoom(client, { silent = false } = {}) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  client.roomId = null;

  if (room && room.players.has(client.id)) {
    const leaving = room.players.get(client.id);
    room.players.delete(client.id);

    broadcastToRoom(room, {
      type: 'chat',
      system: true,
      text: `${leaving.name} left the game`
    });
    broadcastToRoom(room, {
      type: 'player_leave',
      id: client.id
    });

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
    safeSend(client.ws, { type: 'error', message: 'Room no longer exists.' });
    safeSend(client.ws, { type: 'room_list', rooms: serializeRoomList() });
    return;
  }

  if (client.roomId === room.id) return;

  if (room.players.size >= room.maxPlayers) {
    safeSend(client.ws, { type: 'error', message: `Room "${room.name}" is full (${room.maxPlayers}/${room.maxPlayers}).` });
    return;
  }

  // Leave any prior room cleanly
  if (client.roomId) {
    leaveCurrentRoom(client, { silent: true });
  }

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
    swing: 0
  };

  room.players.set(client.id, player);
  client.roomId = room.id;

  // Serialize deltas as compact tuples [x, y, z, blockId]
  const deltas = [];
  for (const [key, blockId] of room.blocks.entries()) {
    const parts = key.split(',');
    deltas.push([
      parseInt(parts[0], 10),
      parseInt(parts[1], 10),
      parseInt(parts[2], 10),
      blockId
    ]);
  }

  const playersSnapshot = [];
  for (const p of room.players.values()) {
    playersSnapshot.push({
      id: p.id,
      name: p.name,
      color: p.color,
      x: round2(p.x),
      y: round2(p.y),
      z: round2(p.z),
      yaw: round2(p.yaw),
      pitch: round2(p.pitch),
      held: p.held,
      swing: p.swing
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
      isDefault: room.isDefault
    },
    spawn,
    players: playersSnapshot,
    deltas
  });

  broadcastToRoom(room, {
    type: 'chat',
    system: true,
    text: `${player.name} joined the game`
  });

  broadcastRoomList();
}

// ---------------------------------------------------------------------------
// Authoritative Block Validation & Chat Commands
// ---------------------------------------------------------------------------
function handleBlockSet(client, msg) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  if (!room) return;
  const player = room.players.get(client.id);
  if (!player) return;

  const x = msg.x;
  const y = msg.y;
  const z = msg.z;
  const blockId = msg.blockId;

  if (
    !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) ||
    !Number.isInteger(blockId)
  ) {
    return;
  }

  // Bounds check
  if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H || z < 0 || z >= WORLD_D) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Out of world bounds' });
    return;
  }

  // Protect bedrock layer
  if (y === 0 && blockId === 0) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Bedrock is unbreakable' });
    return;
  }

  // Valid block ID check
  if (blockId < 0 || blockId > MAX_BLOCK_ID) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Invalid block ID' });
    return;
  }

  // Authoritative reach distance check from player's eye position
  const eyeX = player.x;
  const eyeY = player.y + 1.55;
  const eyeZ = player.z;
  const dx = (x + 0.5) - eyeX;
  const dy = (y + 0.5) - eyeY;
  const dz = (z + 0.5) - eyeZ;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq > MAX_REACH * MAX_REACH) {
    safeSend(client.ws, { type: 'block_reject', x, y, z, reason: 'Too far away' });
    return;
  }

  const key = `${x},${y},${z}`;
  room.blocks.set(key, blockId);
  player.swing = Date.now();

  broadcastToRoom(room, {
    type: 'block_update',
    x,
    y,
    z,
    blockId,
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

  // Commands
  if (text.startsWith('/')) {
    const parts = text.slice(1).trim().split(/\s+/);
    const cmd = (parts[0] || '').toLowerCase();

    if (cmd === 'spawn') {
      const sp = getRoomSpawn(room);
      player.x = sp.x;
      player.y = sp.y;
      player.z = sp.z;
      safeSend(client.ws, { type: 'teleport', x: sp.x, y: sp.y, z: sp.z });
      safeSend(client.ws, { type: 'chat', system: true, text: 'Teleported to world spawn.' });
      return;
    }

    if (cmd === 'tp') {
      const targetQuery = parts.slice(1).join(' ').trim().toLowerCase();
      if (!targetQuery) {
        safeSend(client.ws, { type: 'chat', system: true, text: 'Usage: /tp <player name>' });
        return;
      }

      let target = null;
      // Prefer exact case-insensitive match, then prefix match
      for (const p of room.players.values()) {
        if (p.id === player.id) continue;
        if (p.name.toLowerCase() === targetQuery) {
          target = p;
          break;
        }
      }
      if (!target) {
        for (const p of room.players.values()) {
          if (p.id === player.id) continue;
          if (p.name.toLowerCase().startsWith(targetQuery)) {
            target = p;
            break;
          }
        }
      }

      if (!target) {
        safeSend(client.ws, { type: 'chat', system: true, text: `Player "${parts.slice(1).join(' ')}" not found in this room.` });
        return;
      }

      const tx = clamp(target.x, 0.5, WORLD_W - 0.5);
      const ty = clamp(target.y + 0.15, 1.1, WORLD_H - 1.5);
      const tz = clamp(target.z, 0.5, WORLD_D - 0.5);
      player.x = tx;
      player.y = ty;
      player.z = tz;
      safeSend(client.ws, { type: 'teleport', x: tx, y: ty, z: tz });
      safeSend(client.ws, { type: 'chat', system: true, text: `Teleported to ${target.name}.` });
      return;
    }

    if (cmd === 'players' || cmd === 'list') {
      const names = Array.from(room.players.values()).map((p) => p.name);
      safeSend(client.ws, {
        type: 'chat',
        system: true,
        text: `Players (${names.length}/${room.maxPlayers}): ${names.join(', ')}`
      });
      return;
    }

    if (cmd === 'help') {
      safeSend(client.ws, {
        type: 'chat',
        system: true,
        text: 'Commands: /tp <name>, /spawn, /players'
      });
      return;
    }

    safeSend(client.ws, {
      type: 'chat',
      system: true,
      text: `Unknown command "/${cmd}". Try /tp <name>, /spawn, or /players.`
    });
    return;
  }

  broadcastToRoom(room, {
    type: 'chat',
    from: player.name,
    color: player.color,
    text
  });
}

// ---------------------------------------------------------------------------
// Express HTTP Server & REST Endpoints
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
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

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
    try {
      msg = JSON.parse(rawData.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'hello': {
        client.name = sanitizeDisplayName(msg.name);
        client.color = sanitizeColor(msg.color);
        // Update live name/color if already in a room
        if (client.roomId) {
          const room = rooms.get(client.roomId);
          const p = room && room.players.get(client.id);
          if (p) {
            p.name = client.name;
            p.color = client.color;
            broadcastRoomList();
          }
        }
        safeSend(ws, {
          type: 'hello_ack',
          id: client.id,
          name: client.name,
          color: client.color
        });
        safeSend(ws, { type: 'room_list', rooms: serializeRoomList() });
        break;
      }

      case 'list_rooms': {
        safeSend(ws, { type: 'room_list', rooms: serializeRoomList() });
        break;
      }

      case 'create_room': {
        if (msg.playerName) client.name = sanitizeDisplayName(msg.playerName);
        if (msg.playerColor) client.color = sanitizeColor(msg.playerColor);

        if (rooms.size >= MAX_ROOMS) {
          safeSend(ws, { type: 'error', message: 'Server room limit reached. Please join an existing room.' });
          return;
        }
        const room = createRoom({
          name: msg.name,
          maxPlayers: msg.maxPlayers,
          isDefault: false
        });
        broadcastRoomList();
        joinRoom(client, room.id);
        break;
      }

      case 'join_room': {
        if (msg.playerName) client.name = sanitizeDisplayName(msg.playerName);
        if (msg.playerColor) client.color = sanitizeColor(msg.playerColor);
        if (typeof msg.roomId === 'string') {
          joinRoom(client, msg.roomId);
        }
        break;
      }

      case 'leave_room': {
        leaveCurrentRoom(client);
        break;
      }

      case 'move': {
        if (!client.roomId) return;
        const room = rooms.get(client.roomId);
        const p = room && room.players.get(client.id);
        if (!p) return;

        if (Number.isFinite(msg.x)) p.x = clamp(msg.x, 0.25, WORLD_W - 0.25);
        if (Number.isFinite(msg.y)) p.y = clamp(msg.y, 0.5, WORLD_H + 4);
        if (Number.isFinite(msg.z)) p.z = clamp(msg.z, 0.25, WORLD_D - 0.25);
        if (Number.isFinite(msg.yaw)) p.yaw = msg.yaw;
        if (Number.isFinite(msg.pitch)) p.pitch = clamp(msg.pitch, -1.5, 1.5);
        if (Number.isInteger(msg.held)) p.held = msg.held;
        if (msg.swing) p.swing = Date.now();
        break;
      }

      case 'block_set': {
        handleBlockSet(client, msg);
        break;
      }

      case 'chat': {
        handleChat(client, msg);
        break;
      }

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
// 15 Hz Authoritative Player Transform Broadcast Loop
// ---------------------------------------------------------------------------
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;

    const players = [];
    for (const p of room.players.values()) {
      players.push({
        id: p.id,
        name: p.name,
        color: p.color,
        x: round2(p.x),
        y: round2(p.y),
        z: round2(p.z),
        yaw: round2(p.yaw),
        pitch: round2(p.pitch),
        held: p.held,
        swing: (now - p.swing) < 220 ? 1 : 0
      });
    }

    broadcastToRoom(room, { type: 'state', players });
  }
}, Math.round(1000 / TICK_HZ));

// Heartbeat to prune dead Safari/mobile sockets
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, HEARTBEAT_MS);

server.listen(PORT, () => {
  console.log(`PocketCraft MP listening on http://localhost:${PORT}`);
});
