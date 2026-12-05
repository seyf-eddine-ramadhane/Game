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
    this.avgJitterMs = 0;
    this._lastSnapArrival = 0;
    this._lastSnapInterval = 33;
    this.simLatencyMs = 0;
    this.simLossPct = 0;
    this.reconnectToken = null;
    this._pingInterval = null;
    this._connectPromise = null;
    this._connectTimeout = null;
    this._connectReject = null;
    this._pendingSendQueue = [];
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
      if (msg.reconnectToken) {
        this.reconnectToken = msg.reconnectToken;
        try {
          sessionStorage.setItem(
            'rematch_reconnect',
            JSON.stringify({ code: msg.code, token: msg.reconnectToken })
          );
        } catch {
          // Ignore storage errors
        }
      }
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
      const now = performance.now();
      if (this._lastSnapArrival > 0) {
        const interval = now - this._lastSnapArrival;
        const delta = Math.abs(interval - this._lastSnapInterval);
        this.avgJitterMs = this.avgJitterMs * 0.85 + delta * 0.15;
        this._lastSnapInterval = interval;
      }
      this._lastSnapArrival = now;
      msg.receivedAt = now;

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

  _clearPing() {
    if (this._pingInterval) {
      clearInterval(this._pingInterval);
      this._pingInterval = null;
    }
  }

  _clearConnectTimeout() {
    if (this._connectTimeout) {
      clearTimeout(this._connectTimeout);
      this._connectTimeout = null;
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
    this._clearPing();
    this._clearConnectTimeout();
    this._pendingSendQueue.length = 0;
    const oldWs = this.ws;
    this.ws = null;
    if (this._connectReject) {
      const reject = this._connectReject;
      this._connectReject = null;
      this._connectPromise = null;
      reject(new Error('WebSocket connection aborted'));
    } else {
      this._connectPromise = null;
    }
    if (oldWs) {
      oldWs.onopen = null;
      oldWs.onerror = null;
      oldWs.onclose = null;
      oldWs.onmessage = null;
      if (oldWs.readyState === WebSocket.OPEN || oldWs.readyState === WebSocket.CONNECTING) {
        oldWs.close();
      }
    }
    this.connected = false;
  }

  connect(timeoutMs = 8000) {
    this._stopWorker();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this._connectPromise) {
      return this._connectPromise;
    }

    // Clean up any stale socket in CLOSING/CLOSED state
    if (this.ws) {
      this._stopWs();
    }

    const proto = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
    const host = window.location.host || 'localhost:8080';
    const url =
      import.meta.env?.VITE_WS_URL ||
      (import.meta.env?.DEV ? `ws://${window.location.hostname || 'localhost'}:8080` : `${proto}${host}`);

    this._connectPromise = new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(url);
      this.ws = ws;

      const finishResolve = () => {
        if (settled) return;
        settled = true;
        this._clearConnectTimeout();
        this._connectReject = null;
        this._connectPromise = null;
        resolve();
      };

      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        this._clearConnectTimeout();
        this._connectReject = null;
        this._connectPromise = null;
        this._pendingSendQueue.length = 0;
        reject(err);
      };

      this._connectReject = finishReject;

      this._connectTimeout = setTimeout(() => {
        if (this.ws !== ws) return;
        if (ws.readyState !== WebSocket.OPEN) {
          ws.onopen = null;
          ws.onerror = null;
          ws.onclose = null;
          ws.onmessage = null;
          try {
            ws.close();
          } catch {
            // Ignore close errors
          }
          if (this.ws === ws) this.ws = null;
          this.connected = false;
          finishReject(new Error('Connection timed out connecting to ' + url));
        }
      }, timeoutMs);

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.connected = true;
        this._clearPing();
        this._pingInterval = setInterval(() => {
          if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
            this._send({ type: 'ping', t: performance.now() });
          }
        }, 2000);
        if (this.onConnectionChange) this.onConnectionChange(true);
        finishResolve();
        // Flush any non-input messages queued while CONNECTING
        while (this._pendingSendQueue.length > 0 && this.ws === ws && ws.readyState === WebSocket.OPEN) {
          this._send(this._pendingSendQueue.shift());
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        if (!settled) {
          finishReject(new Error('Could not connect to game server at ' + url));
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this._clearPing();
        this._clearConnectTimeout();
        const wasConnected = this.connected;
        this.connected = false;
        this.ws = null;
        this.roomCode = null;
        if (!settled) {
          finishReject(new Error('WebSocket closed before opening (' + url + ')'));
        }
        if (wasConnected && this.onConnectionChange) {
          this.onConnectionChange(false);
        }
      };

      ws.onmessage = (event) => {
        if (this.ws !== ws) return;
        this._handleMessage(event.data);
      };
    });

    return this._connectPromise;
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
    if (!this.isSolo && this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      if (obj.type !== 'input' && obj.type !== 'ping' && this._pendingSendQueue.length < 32) {
        this._pendingSendQueue.push(obj);
      }
      return;
    }
    const deliver = () => {
      if (this.isSolo && this.worker) {
        this.worker.postMessage(obj);
      } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(obj));
      }
    };
    if (this.simLossPct > 0 && Math.random() * 100 < this.simLossPct) return;
    if (this.simLatencyMs > 0) {
      setTimeout(deliver, this.simLatencyMs);
    } else {
      deliver();
    }
  }

  dispose() {
    this._stopWs();
    this._stopWorker();
    this.snapshots.length = 0;
    this.latestSnapshot = null;
    this.onRoomState = null;
    this.onError = null;
    this.onQuickChat = null;
    this.onEvent = null;
    this.onConnectionChange = null;
  }

  async createRoom(preferredRole = null, playerName = null) {
    await this.connect();
    this._send({ type: 'create_room', preferredRole, playerName });
  }

  async joinRoom(code, preferredRole = null, playerName = null, reconnectToken = null) {
    await this.connect();
    let token = reconnectToken;
    if (!token) {
      try {
        const saved = JSON.parse(sessionStorage.getItem('rematch_reconnect') || 'null');
        if (saved && saved.code === code) token = saved.token;
      } catch {
        // Ignore
      }
    }
    this._send({ type: 'join_room', code, preferredRole, playerName, reconnectToken: token });
  }

  async joinSpectator(code, playerName = null) {
    await this.connect();
    this._send({ type: 'join_spectator', code, playerName });
  }

  setCosmetics(cosmetics) {
    this._send({ type: 'set_cosmetics', cosmetics });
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

  getInterpolatedPair(baseDelayMs = 45) {
    const adaptiveDelay = Math.max(45, Math.min(160, baseDelayMs + this.avgJitterMs * 1.5));
    if (this.snapshots.length === 0) return null;
    if (this.snapshots.length === 1) {
      return { a: this.snapshots[0], b: this.snapshots[0], alpha: 1 };
    }

    const renderTime = performance.now() - adaptiveDelay;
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
