export class NetworkClient {
  constructor() {
    this.ws = null;
    this.worker = null;
    this.isSolo = false;
    this.connected = false;
    this.roomCode = null;
    this.yourRole = null;
    this.yourPlayerId = null;
    this.roster = { att1: 'bot', att2: 'bot', gk: 'bot' };
    this.names = { att1: 'Bot', att2: 'Bot', gk: 'Bot' };
    this.ready = { att1: true, att2: true, gk: true };
    this.pingMs = 0;
    this._pingInterval = null;
    this.snapshots = [];
    this.latestSnapshot = null;

    this.onRoomState = null;
    this.onError = null;
    this.onQuickChat = null;
    this.onEvent = null;
    this.onConnectionChange = null;
  }

  _handleMessage(raw) {
    let msg;
    try {
      msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return;
    }

    if (msg.type === 'room_state') {
      this.roomCode = msg.code;
      this.yourRole = msg.yourRole;
      this.yourPlayerId = msg.yourPlayerId;
      this.roster = msg.roster;
      if (msg.names) this.names = msg.names;
      if (msg.ready) this.ready = msg.ready;
      if (this.onRoomState) this.onRoomState(msg);
    } else if (msg.type === 'pong') {
      this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
    } else if (msg.type === 'error') {
      if (this.onError) this.onError(msg.message, msg.code || 'ERROR');
    } else if (msg.type === 'quick_chat') {
      if (this.onQuickChat) this.onQuickChat(msg.role, msg.message);
    } else if (msg.type === 'snapshot') {
      msg.receivedAt = performance.now();
      this.latestSnapshot = msg;
      this.snapshots.push(msg);
      if (this.snapshots.length > 20) this.snapshots.shift();

      if (msg.events && msg.events.length > 0 && this.onEvent) {
        for (const ev of msg.events) {
          this.onEvent(ev);
        }
      }
    }
  }

  _stopWorker() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.isSolo = false;
  }

  _stopWs() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }

  connect() {
    this._stopWorker();
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve();
    }

    const host = window.location.hostname || 'localhost';
    const url = import.meta.env.VITE_WS_URL || `ws://${host}:8080`;

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        if (this._pingInterval) clearInterval(this._pingInterval);
        this._pingInterval = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this._send({ type: 'ping', t: performance.now() });
          }
        }, 2000);
        if (this.onConnectionChange) this.onConnectionChange(true);
        resolve();
      };

      ws.onerror = () => {
        if (!this.connected) {
          reject(new Error('Could not connect to game server at ' + url));
        }
      };

      ws.onclose = () => {
        if (this._pingInterval) {
          clearInterval(this._pingInterval);
          this._pingInterval = null;
        }
        this.connected = false;
        this.roomCode = null;
        if (this.onConnectionChange) this.onConnectionChange(false);
      };

      ws.onmessage = (event) => this._handleMessage(event.data);
    });
  }

  startSolo({ difficulty = 'pro', drill = null, preferredRole = 'att1', mode = 'classic', modifiers = {} } = {}) {
    this._stopWs();
    this._stopWorker();
    this.snapshots = [];
    this.latestSnapshot = null;

    this.worker = new Worker(new URL('./soloWorker.js', import.meta.url), { type: 'module' });
    this.isSolo = true;
    this.connected = true;

    this.worker.onmessage = (e) => this._handleMessage(e.data);
    this._send({ type: 'create_room', preferredRole, difficulty, drill, mode, modifiers });
    this._send({ type: 'start_match', difficulty, drill, mode, modifiers });
  }

  _send(obj) {
    if (this.isSolo && this.worker) {
      this.worker.postMessage(obj);
    } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  async createRoom(preferredRole = null, playerName = null) {
    await this.connect();
    this._send({ type: 'create_room', preferredRole, playerName });
  }

  async joinRoom(code, preferredRole = null, playerName = null) {
    await this.connect();
    this._send({ type: 'join_room', code, preferredRole, playerName });
  }

  toggleReady() {
    this._send({ type: 'toggle_ready' });
  }

  swapRole(targetRole = null) {
    this._send({ type: 'swap_role', targetRole });
  }

  startMatch() {
    this._send({ type: 'start_match' });
  }

  setDifficulty(difficulty) {
    this._send({ type: 'set_difficulty', difficulty });
  }

  setMode(mode) {
    this._send({ type: 'set_mode', mode });
  }

  setModifiers(modifiers) {
    this._send({ type: 'set_modifiers', modifiers });
  }

  sendInput(payload) {
    this._send({ type: 'input', payload });
  }

  sendQuickChat(message) {
    this._send({ type: 'quick_chat', message });
  }

  sendDebugKick() {
    this._send({ type: 'debug_kick' });
  }

  getInterpolatedPair(interpDelayMs = 55) {
    if (this.snapshots.length === 0) return null;
    if (this.snapshots.length === 1) {
      return { a: this.snapshots[0], b: this.snapshots[0], alpha: 1 };
    }

    const renderTime = performance.now() - interpDelayMs;
    for (let i = this.snapshots.length - 1; i >= 1; i--) {
      const b = this.snapshots[i];
      const a = this.snapshots[i - 1];
      if (a.receivedAt <= renderTime) {
        const span = Math.max(1, b.receivedAt - a.receivedAt);
        const alpha = Math.max(0, Math.min(1, (renderTime - a.receivedAt) / span));
        return { a, b, alpha };
      }
    }

    const first = this.snapshots[0];
    return { a: first, b: first, alpha: 0 };
  }
}
