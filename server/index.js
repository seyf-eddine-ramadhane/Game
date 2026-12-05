import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT) || 8080;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};

const rooms = new Map();
const roomsPerIp = new Map();
let nextClientId = 1;

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', rooms: rooms.size }));
    return;
  }

  if (fs.existsSync(distDir)) {
    const urlPath = (req.url || '/').split('?')[0];
    const filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
    if (filePath.startsWith(distDir) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    const indexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(indexPath).pipe(res);
      return;
    }
  }

  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('REMATCH BOX WebSocket Server');
});

const wss = new WebSocketServer({ server, maxPayload: 4096 });

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

wss.on('connection', (ws, req) => {
  const ip = req.socket.remoteAddress || 'unknown';
  const clientId = nextClientId++;
  let currentRoom = null;
  let currentClient = null;
  let msgCount = 0;
  let msgWindowStart = Date.now();

  ws.on('message', (raw) => {
    const now = Date.now();
    if (now - msgWindowStart > 1000) {
      msgWindowStart = now;
      msgCount = 0;
    }
    if (++msgCount > 90) return; // Rate limit per socket

    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'create_room') {
      const count = roomsPerIp.get(ip) || 0;
      if (count >= 3) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room limit reached for this IP.' }));
        return;
      }
      if (currentRoom) currentRoom.removeClient(currentClient);
      const code = generateRoomCode();
      roomsPerIp.set(ip, count + 1);
      const room = new Room(code, (emptyCode) => {
        rooms.delete(emptyCode);
        roomsPerIp.set(ip, Math.max(0, (roomsPerIp.get(ip) || 1) - 1));
      });
      rooms.set(code, room);
      currentRoom = room;
      currentClient = room.addClient(ws, clientId, msg.preferredRole, msg.playerName);
      return;
    }

    if (msg.type === 'join_room') {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', code: 'ROOM_NOT_FOUND', message: `Room "${code}" not found.` }));
        return;
      }
      if (currentRoom) currentRoom.removeClient(currentClient);
      const client = room.addClient(ws, clientId, msg.preferredRole, msg.playerName, msg.reconnectToken);
      if (!client) {
        ws.send(JSON.stringify({ type: 'error', code: 'ROOM_FULL', message: `Room "${code}" is full (3/3).` }));
        return;
      }
      currentRoom = room;
      currentClient = client;
      return;
    }

    if (msg.type === 'join_spectator') {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', code: 'ROOM_NOT_FOUND', message: `Room "${code}" not found.` }));
        return;
      }
      if (currentRoom && currentClient) currentRoom.removeClient(currentClient);
      currentRoom = room;
      currentClient = room.addSpectator(ws, clientId, msg.playerName);
      return;
    }

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', t: msg.t }));
      return;
    }

    if (!currentRoom || !currentClient) return;
    if (currentClient.isSpectator) return;

    if (msg.type === 'input') {
      currentRoom.handleInput(currentClient, msg.payload || {});
    } else if (msg.type === 'swap_role') {
      currentRoom.swapRole(currentClient, msg.targetRole || null);
    } else if (msg.type === 'toggle_ready') {
      currentRoom.toggleReady(currentClient);
    } else if (msg.type === 'set_cosmetics') {
      currentRoom.setCosmetics(currentClient, msg.cosmetics || {});
    } else if (msg.type === 'set_mode') {
      currentRoom.setGameMode(msg.mode);
    } else if (msg.type === 'set_modifiers') {
      currentRoom.setModifiers(msg.modifiers);
    } else if (msg.type === 'start_match') {
      currentRoom.startMatch();
    } else if (msg.type === 'quick_chat') {
      currentRoom.broadcastChat(currentClient.role, String(msg.message || '').slice(0, 60));
    } else if (msg.type === 'debug_kick') {
      currentRoom.triggerDebugKick();
    }
  });

  ws.on('close', () => {
    if (currentRoom && currentClient) {
      currentRoom.removeClient(currentClient);
    }
  });
});

server.listen(PORT, () => {
  console.log(`REMATCH BOX server listening on http://localhost:${PORT} (ws/wss ready)`);
});
