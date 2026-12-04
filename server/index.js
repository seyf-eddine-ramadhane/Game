import { WebSocketServer } from 'ws';
import { Room } from './room.js';

const PORT = Number(process.env.PORT) || 8080;
const wss = new WebSocketServer({ port: PORT });

const rooms = new Map();
let nextClientId = 1;

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

wss.on('connection', (ws) => {
  const clientId = nextClientId++;
  let currentRoom = null;
  let currentClient = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'create_room') {
      if (currentRoom) currentRoom.removeClient(currentClient);
      const code = generateRoomCode();
      const room = new Room(code, (emptyCode) => rooms.delete(emptyCode));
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
      const client = room.addClient(ws, clientId, msg.preferredRole, msg.playerName);
      if (!client) {
        ws.send(JSON.stringify({ type: 'error', code: 'ROOM_FULL', message: `Room "${code}" is full (3/3).` }));
        return;
      }
      currentRoom = room;
      currentClient = client;
      return;
    }

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', t: msg.t }));
      return;
    }

    if (!currentRoom || !currentClient) return;

    if (msg.type === 'input') {
      currentRoom.handleInput(currentClient, msg.payload || {});
    } else if (msg.type === 'swap_role') {
      currentRoom.swapRole(currentClient, msg.targetRole || null);
    } else if (msg.type === 'toggle_ready') {
      currentRoom.toggleReady(currentClient);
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

console.log(`REMATCH BOX WebSocket server listening on ws://localhost:${PORT}`);
