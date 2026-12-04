import { Room } from '../server/room.js';

let room = null;

const mockWs = {
  readyState: 1,
  send(data) {
    self.postMessage(data);
  },
};

self.onmessage = (event) => {
  let msg;
  try {
    msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
  } catch {
    return;
  }

  if (msg.type === 'create_room') {
    if (room) room.dispose();
    room = new Room('SOLO', null);
    if (msg.difficulty) room.setDifficulty(msg.difficulty);
    if (msg.drill) room.setDrill(msg.drill);
    if (msg.mode) room.setGameMode(msg.mode);
    if (msg.modifiers) room.setModifiers(msg.modifiers);
    room.addClient(mockWs, 1, msg.preferredRole || 'att1');
    return;
  }

  if (!room) return;
  const client = Object.values(room.slots).find((c) => c && c.ws === mockWs);
  if (!client) return;

  if (msg.type === 'input') {
    room.handleInput(client, msg.payload || {});
  } else if (msg.type === 'swap_role') {
    room.swapRole(client, msg.targetRole || null);
  } else if (msg.type === 'start_match') {
    if (msg.difficulty) room.setDifficulty(msg.difficulty);
    if (msg.drill !== undefined) room.setDrill(msg.drill);
    if (msg.mode) room.setGameMode(msg.mode);
    if (msg.modifiers) room.setModifiers(msg.modifiers);
    room.startMatch();
  } else if (msg.type === 'set_mode') {
    room.setGameMode(msg.mode);
  } else if (msg.type === 'set_modifiers') {
    room.setModifiers(msg.modifiers);
  } else if (msg.type === 'set_difficulty') {
    room.setDifficulty(msg.difficulty);
  } else if (msg.type === 'set_drill') {
    room.setDrill(msg.drill);
  } else if (msg.type === 'quick_chat') {
    room.broadcastChat(client.role, String(msg.message || '').slice(0, 60));
  } else if (msg.type === 'debug_kick') {
    room.triggerDebugKick();
  }
};
