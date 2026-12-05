import { COSMETICS, GAME_MODES, GOAL, MATCH, PASS_CHAIN } from '../src/config.js';
import {
  createBallState,
  createEntityState,
  resetEntities,
  resolveAttackerVsAttacker,
  stepAttacker,
  stepBall,
  stepKeeper,
} from './physics.js';

const ROLES = ['att1', 'att2', 'gk'];
const r2 = (n) => Math.round(n * 100) / 100;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export class Room {
  constructor(code, onEmpty) {
    this.code = code;
    this.onEmpty = onEmpty;

    this.slots = { att1: null, att2: null, gk: null };
    this.spectators = new Set();
    this.cosmetics = {
      att1: { kitPattern: 'solid', headStyle: 'spiky', bootGlow: COSMETICS.bootGlows[0] },
      att2: { kitPattern: 'sash', headStyle: 'mohawk', bootGlow: COSMETICS.bootGlows[1] },
      gk: { kitPattern: 'solid', headStyle: 'helmet', bootGlow: COSMETICS.bootGlows[2] },
    };
    this.reservedTokens = new Map(); // token -> { role, playerId, timer }
    this.inputs = { att1: null, att2: null, gk: null };
    this.playerStats = new Map(); // playerId -> { playerId, goals, saves, assists }
    this.playerNumberSeq = 1;

    this.entities = {
      att1: createEntityState('att1'),
      att2: createEntityState('att2'),
      gk: createEntityState('gk'),
    };
    this.ball = createBallState();

    // State machine: LOBBY | COUNTDOWN | PLAYING | SAVE_FREEZE | GOAL_FREEZE | RESET | ROUND_END
    this.matchState = 'LOBBY';
    this.difficulty = 'pro';
    this.drill = null; // null | 'shooting' | 'passing' | 'keeper'
    this.gameMode = 'classic'; // 'classic' | 'survival' | 'time_attack' | 'skills'
    this.modifiers = {}; // { golden_ball, shrinking_goal, moving_goal, low_gravity, fast_ball }
    this.goals = 0;
    this.saves = 0;
    this.totalPasses = 0;
    this.bestPassChain = 0;
    this.goalTimeline = [];
    this.roundTimeLeft = MATCH.roundDurationSeconds;
    this.elapsedSimTime = 0;
    this.countdownTimer = 0;
    this.freezeTimer = 0;
    this.pendingSaveRotation = null;
    this.freezeBanner = '';

    this._pendingEvents = [];
    this._replayBuffer = [];
    this._tickCount = 0;
    this._disposed = false;
    this._schedulerTimer = null;
    this._prevStepTime = performance.now();
    this._accumulator = 0;
    this._perf = {
      ticks: 0,
      totalTickMs: 0,
      maxTickMs: 0,
      catchUpSteps: 0,
      snapshotsSent: 0,
    };
    this._startScheduler();
  }

  _startScheduler() {
    if (this._disposed || this._schedulerTimer) return;
    const STEP = 1 / 60;
    const MAX_CATCHUP = 3;
    this._prevStepTime = performance.now();
    this._accumulator = 0;
    this._schedulerTimer = setInterval(() => {
      if (this._disposed) return;
      const now = performance.now();
      const frameTime = Math.min((now - this._prevStepTime) / 1000, 0.1);
      this._prevStepTime = now;
      this._accumulator += frameTime;

      let steps = 0;
      while (this._accumulator >= STEP && steps < MAX_CATCHUP) {
        const t0 = performance.now();
        this.tick(STEP);
        const dtMs = performance.now() - t0;
        this._perf.ticks += 1;
        this._perf.totalTickMs += dtMs;
        if (dtMs > this._perf.maxTickMs) this._perf.maxTickMs = dtMs;
        this._accumulator -= STEP;
        steps += 1;
      }
      if (steps > 1) this._perf.catchUpSteps += steps - 1;
      if (this._accumulator > STEP * MAX_CATCHUP) {
        this._accumulator = 0;
      }
    }, 1000 / 60);
  }

  getPerfStats() {
    const t = this._perf.ticks || 1;
    return {
      ticks: this._perf.ticks,
      avgTickMs: Number((this._perf.totalTickMs / t).toFixed(4)),
      maxTickMs: Number(this._perf.maxTickMs.toFixed(4)),
      catchUpSteps: this._perf.catchUpSteps,
      snapshotsSent: this._perf.snapshotsSent,
    };
  }

  _ensureStats(playerId) {
    if (!this.playerStats.has(playerId)) {
      this.playerStats.set(playerId, {
        playerId,
        goals: 0,
        saves: 0,
        assists: 0,
      });
    }
    return this.playerStats.get(playerId);
  }

  _syncEntityPlayerIds() {
    for (const role of ROLES) {
      const client = this.slots[role];
      const pid = client ? client.playerId : `Bot (${role.toUpperCase()})`;
      this.entities[role].playerId = pid;
      this._ensureStats(pid);
    }
  }

  addClient(ws, clientId, preferredRole = null, playerName = null, reconnectToken = null) {
    if (reconnectToken && this.reservedTokens.has(reconnectToken)) {
      const res = this.reservedTokens.get(reconnectToken);
      clearTimeout(res.timer);
      this.reservedTokens.delete(reconnectToken);
      if (!this.slots[res.role]) {
        const client = {
          ws,
          id: clientId,
          playerId: res.playerId,
          role: res.role,
          ready: false,
          token: reconnectToken,
        };
        this.slots[res.role] = client;
        this._syncEntityPlayerIds();
        this.broadcastRoomState();
        return client;
      }
    }

    let assigned = null;
    if (preferredRole && ROLES.includes(preferredRole) && !this.slots[preferredRole]) {
      assigned = preferredRole;
    } else {
      assigned = ROLES.find((r) => !this.slots[r]) || null;
    }

    if (!assigned) return null;

    const num = this.playerNumberSeq++;
    const cleanName = String(playerName || '').trim().slice(0, 16);
    const playerId = cleanName || `Player ${num}`;
    const token = `${this.code}-${clientId}-${Math.random().toString(36).slice(2, 8)}`;
    const client = { ws, id: clientId, playerId, role: assigned, ready: false, token };
    this.slots[assigned] = client;
    this.inputs[assigned] = null;
    this._syncEntityPlayerIds();
    this.broadcastRoomState();
    return client;
  }

  toggleReady(client) {
    if (!client) return;
    client.ready = !client.ready;
    this.broadcastRoomState();
  }

  addSpectator(ws, clientId, playerName = null) {
    const cleanName = String(playerName || '').trim().slice(0, 16);
    const spec = {
      ws,
      id: clientId,
      playerId: cleanName || `Spectator ${clientId.slice(0, 4)}`,
      role: 'spectator',
      isSpectator: true,
    };
    this.spectators.add(spec);
    if (ws && ws.readyState === 1) {
      ws.send(
        JSON.stringify({
          type: 'room_state',
          code: this.code,
          yourRole: 'spectator',
          yourPlayerId: spec.playerId,
          isSpectator: true,
          roster: {
            att1: this.slots.att1 ? 'human' : 'bot',
            att2: this.slots.att2 ? 'human' : 'bot',
            gk: this.slots.gk ? 'human' : 'bot',
          },
          names: {
            att1: this.entities.att1.playerId,
            att2: this.entities.att2.playerId,
            gk: this.entities.gk.playerId,
          },
          ready: {
            att1: this.slots.att1 ? this.slots.att1.ready : true,
            att2: this.slots.att2 ? this.slots.att2.ready : true,
            gk: this.slots.gk ? this.slots.gk.ready : true,
          },
          cosmetics: this.cosmetics,
          matchState: this.matchState,
        })
      );
    }
    return spec;
  }

  setCosmetics(client, raw = {}) {
    if (!client || client.isSpectator || !ROLES.includes(client.role)) return;
    const cur = this.cosmetics[client.role] || {};
    const next = { ...cur };
    if (raw.kitPattern && COSMETICS.kitPatterns.includes(raw.kitPattern)) {
      next.kitPattern = raw.kitPattern;
    }
    if (raw.headStyle && COSMETICS.headStyles.includes(raw.headStyle)) {
      next.headStyle = raw.headStyle;
    }
    if (raw.bootGlow !== undefined && COSMETICS.bootGlows.includes(Number(raw.bootGlow))) {
      next.bootGlow = Number(raw.bootGlow);
    }
    this.cosmetics[client.role] = next;
    this.broadcastRoomState();
  }

  removeClient(client) {
    if (!client) return;
    if (client.isSpectator) {
      this.spectators.delete(client);
      return;
    }
    if (this.slots[client.role] === client) {
      this.slots[client.role] = null;
      this.inputs[client.role] = null;
      if (client.token) {
        const timer = setTimeout(() => this.reservedTokens.delete(client.token), 15000);
        this.reservedTokens.set(client.token, {
          role: client.role,
          playerId: client.playerId,
          timer,
        });
      }
    }

    const humanCount = ROLES.filter((r) => this.slots[r] !== null).length;
    if (humanCount === 0) {
      this.dispose();
      if (this.onEmpty) this.onEmpty(this.code);
    } else {
      this._syncEntityPlayerIds();
      this.broadcastRoomState();
    }
  }

  swapRole(client, targetRole = null) {
    const oldRole = client.role;
    const nextRole =
      targetRole && ROLES.includes(targetRole)
        ? targetRole
        : ROLES[(ROLES.indexOf(oldRole) + 1) % ROLES.length];

    if (nextRole === oldRole) return;

    const otherClient = this.slots[nextRole];
    this.slots[nextRole] = client;
    client.role = nextRole;

    if (otherClient) {
      this.slots[oldRole] = otherClient;
      otherClient.role = oldRole;
    } else {
      this.slots[oldRole] = null;
    }

    this.inputs[oldRole] = null;
    this.inputs[nextRole] = null;
    this._syncEntityPlayerIds();
    this.broadcastRoomState();
  }

  _rotateShooterAndKeeper(shooterRole) {
    if (shooterRole !== 'att1' && shooterRole !== 'att2') return;
    const shooterClient = this.slots[shooterRole];
    const keeperClient = this.slots.gk;

    this.slots.gk = shooterClient;
    if (shooterClient) shooterClient.role = 'gk';

    this.slots[shooterRole] = keeperClient;
    if (keeperClient) keeperClient.role = shooterRole;

    this.inputs.gk = null;
    this.inputs[shooterRole] = null;
    this._syncEntityPlayerIds();
    this.broadcastRoomState();
  }

  handleInput(client, payload) {
    if (!payload || typeof payload !== 'object') return;
    const role = client.role;
    const prev = this.inputs[role] || {};

    // Validate & clamp every client input on the server
    const yaw = Number.isFinite(payload.yaw) ? clamp(payload.yaw, -100, 100) : prev.yaw ?? 0;
    const moveX = Number.isFinite(payload.moveX) ? clamp(payload.moveX, -1, 1) : 0;
    const moveZ = Number.isFinite(payload.moveZ) ? clamp(payload.moveZ, -1, 1) : 0;
    let aimDir = null;
    if (payload.aimDir && typeof payload.aimDir === 'object') {
      const ax = Number(payload.aimDir.x) || 0;
      const ay = Number(payload.aimDir.y) || 0;
      const az = Number(payload.aimDir.z) || -1;
      const len = Math.hypot(ax, ay, az) || 1;
      aimDir = { x: ax / len, y: ay / len, z: az / len };
    }

    const kickRatio =
      payload.kickReleaseRatio !== null && payload.kickReleaseRatio !== undefined && Number.isFinite(payload.kickReleaseRatio)
        ? clamp(payload.kickReleaseRatio, 0, 1)
        : prev.kickReleaseRatio ?? null;

    this.inputs[role] = {
      seq: Number.isFinite(payload.seq) ? payload.seq : prev.seq ?? 0,
      yaw,
      moveX,
      moveZ,
      sprint: Boolean(payload.sprint),
      dribbleStance: Boolean(payload.dribbleStance),
      lobModifier: Boolean(payload.lobModifier),
      skillTriggered: typeof payload.skillTriggered === 'string' ? payload.skillTriggered : null,
      aimDir,
      burstTriggered: Boolean(prev.burstTriggered || payload.burstTriggered),
      dribbleMoveTriggered: Boolean(prev.dribbleMoveTriggered || payload.dribbleMoveTriggered),
      shortPassTriggered: Boolean(prev.shortPassTriggered || payload.shortPassTriggered),
      callTriggered: Boolean(prev.callTriggered || payload.callTriggered),
      slideTriggered: Boolean(prev.slideTriggered || payload.slideTriggered),
      grabThrowTriggered: Boolean(prev.grabThrowTriggered || payload.grabThrowTriggered),
      kickReleaseRatio: kickRatio,
    };
  }

  setDifficulty(diff) {
    if (diff === 'rookie' || diff === 'pro' || diff === 'legend') {
      this.difficulty = diff;
    }
  }

  setDrill(drill) {
    this.drill = drill || null;
  }

  setGameMode(mode) {
    if (GAME_MODES[mode]) {
      this.gameMode = mode;
      this.broadcastRoomState();
    }
  }

  setModifiers(mods) {
    this.modifiers = { ...(mods || {}) };
    this.broadcastRoomState();
  }

  _getRequiredPasses() {
    if (this.drill === 'passing') return 2;
    if (this.drill === 'shooting') return 0;
    return PASS_CHAIN.requiredPasses;
  }

  startMatch() {
    const modeCfg = GAME_MODES[this.gameMode] || GAME_MODES.classic;
    this.goals = 0;
    this.saves = 0;
    this.totalPasses = 0;
    this.bestPassChain = 0;
    this.goalTimeline = [];
    this.elapsedSimTime = 0;
    this.roundTimeLeft = modeCfg.duration;
    this.playerStats.clear();
    this._syncEntityPlayerIds();
    resetEntities(this.entities, this.ball, this.drill);
    this.matchState = 'COUNTDOWN';
    this.countdownTimer = MATCH.countdownSeconds;
    this.pendingSaveRotation = null;
    this.freezeBanner = '';
    this.broadcastRoomState();
  }

  triggerDebugKick() {
    if (this.matchState !== 'PLAYING') return;
    const cornerX = (Math.random() - 0.5) * (GOAL.width - 1.4);
    const dx = cornerX - this.ball.x;
    const dy = 1.1 - this.ball.y;
    const dz = GOAL.zLine - this.ball.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    this.ball.vx = (dx / len) * 22.0;
    this.ball.vy = 2.2;
    this.ball.vz = (dz / len) * 22.0;
    this.ball.shot = {
      active: true,
      shooterRole: 'att1',
      shooterId: this.entities.att1.playerId,
      onTarget: true,
      saved: false,
    };
    this._pendingEvents.push({ type: 'kick', power: 0.85 });
  }

  tick(dt) {
    if (this.matchState === 'COUNTDOWN') {
      this.countdownTimer -= dt;
      if (this.countdownTimer <= -0.45) {
        this.matchState = 'PLAYING';
      }
    } else if (this.matchState === 'PLAYING') {
      this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
      if (this.roundTimeLeft <= 0) {
        this.matchState = 'ROUND_END';
        this.broadcastRoomState();
      } else {
        this.elapsedSimTime += dt;
        const events = [];
        const reqPasses = this._getRequiredPasses();
        const goalWidth = this.modifiers.shrinking_goal
          ? Math.max(4.4, GOAL.width - this.goals * 0.45)
          : GOAL.width;
        const goalOffsetX = this.modifiers.moving_goal
          ? Math.sin(this.elapsedSimTime * 1.35) * 3.2
          : 0;

        for (const role of ['att1', 'att2']) {
          const isBot = !this.slots[role];
          const inp = this.inputs[role];
          const teammate = role === 'att1' ? this.entities.att2 : this.entities.att1;
          if (inp && inp.seq) this.entities[role].lastSeq = inp.seq;
          stepAttacker(
            this.entities[role],
            inp,
            isBot,
            this.ball,
            events,
            dt,
            teammate,
            this.entities.gk,
            this.difficulty,
            reqPasses,
            this.modifiers
          );
        }

        const gkIsBot = !this.slots.gk;
        const gkInp = this.inputs.gk;
        if (gkInp && gkInp.seq) this.entities.gk.lastSeq = gkInp.seq;
        stepKeeper(this.entities.gk, gkInp, gkIsBot, this.ball, events, dt, this.difficulty);

        resolveAttackerVsAttacker(this.entities.att1, this.entities.att2);
        stepBall(this.ball, this.entities, this.inputs, events, dt, reqPasses, this.modifiers, goalWidth, goalOffsetX);

        if (this._tickCount % 2 === 0) {
          this._replayBuffer.push({
            t: r2(this.elapsedSimTime),
            b: [r2(this.ball.x), r2(this.ball.y), r2(this.ball.z)],
            e: {
              att1: [r2(this.entities.att1.x), r2(this.entities.att1.y), r2(this.entities.att1.z), r2(this.entities.att1.rotY)],
              att2: [r2(this.entities.att2.x), r2(this.entities.att2.y), r2(this.entities.att2.z), r2(this.entities.att2.rotY)],
              gk: [r2(this.entities.gk.x), r2(this.entities.gk.y), r2(this.entities.gk.z), r2(this.entities.gk.rotY)],
            },
          });
          if (this._replayBuffer.length > 90) this._replayBuffer.shift();
        }

        for (const role of ROLES) {
          if (this.inputs[role]) {
            this.inputs[role].burstTriggered = false;
            this.inputs[role].dribbleMoveTriggered = false;
            this.inputs[role].shortPassTriggered = false;
            this.inputs[role].callTriggered = false;
            this.inputs[role].slideTriggered = false;
            this.inputs[role].grabThrowTriggered = false;
            this.inputs[role].kickReleaseRatio = null;
          }
        }

        for (const ev of events) {
          if (ev.type === 'pass_complete') {
            this.totalPasses += 1;
            if (ev.count > this.bestPassChain) {
              this.bestPassChain = ev.count;
            }
          } else if (ev.type === 'save' && this.matchState === 'PLAYING') {
            this.saves += 1;
            const gkStats = this._ensureStats(ev.keeperId || this.entities.gk.playerId);
            gkStats.saves += 1;
            const shooterLabel = ev.shooterId || 'Attacker';
            this.freezeBanner = `SAVE! ${shooterLabel} is now the keeper`;
            this.pendingSaveRotation = ev.shooterRole;
            this.matchState = 'SAVE_FREEZE';
            this.freezeTimer = MATCH.saveFreezeSeconds;
          } else if (ev.type === 'no_goal' && this.matchState === 'PLAYING') {
            this.freezeBanner = 'NO GOAL - pass to your teammate first';
            this.matchState = 'NO_GOAL_FREEZE';
            this.freezeTimer = PASS_CHAIN.noGoalFreezeSeconds;
          } else if (ev.type === 'goal' && this.matchState === 'PLAYING') {
            ev.replayFrames = this._replayBuffer.slice();
            const modeCfg = GAME_MODES[this.gameMode] || GAME_MODES.classic;
            let points = this.modifiers.golden_ball ? 2 : 1;
            const comboActive = PASS_CHAIN.comboEnabled || this.gameMode === 'skills';
            if (comboActive && ev.passCount >= PASS_CHAIN.comboMinPasses) {
              points += PASS_CHAIN.comboBonusPoints;
              ev.isCombo = true;
            }
            if (this.gameMode === 'skills') {
              if (ev.isBicycle) points += 1;
              if ((ev.shotDist || 0) >= 14) points += 1;
            }
            this.goals += points;
            if (modeCfg.timePerGoal > 0) {
              this.roundTimeLeft += modeCfg.timePerGoal;
            }
            if (ev.scorerId) {
              this._ensureStats(ev.scorerId).goals += 1;
            }
            if (ev.assistId) {
              this._ensureStats(ev.assistId).assists += 1;
            }
            this.goalTimeline.push({
              timeElapsed: Math.round(this.elapsedSimTime),
              scorerId: ev.scorerId || 'Team',
              assistId: ev.assistId || null,
              passCount: ev.passCount || 0,
            });
            this.freezeBanner = '';
            this.matchState = 'GOAL_FREEZE';
            this.freezeTimer = MATCH.goalFreezeSeconds;
          }
          this._pendingEvents.push(ev);
        }
      }
    } else if (this.matchState === 'NO_GOAL_FREEZE') {
      this.freezeTimer -= dt;
      if (this.freezeTimer <= 0) {
        this.freezeBanner = '';
        this.matchState = 'RESET';
      }
    } else if (this.matchState === 'SAVE_FREEZE') {
      this.freezeTimer -= dt;
      if (this.freezeTimer <= 0) {
        if (this.pendingSaveRotation) {
          this._rotateShooterAndKeeper(this.pendingSaveRotation);
          this.pendingSaveRotation = null;
        }
        this.freezeBanner = '';
        this.matchState = 'RESET';
      }
    } else if (this.matchState === 'GOAL_FREEZE') {
      this.freezeTimer -= dt;
      if (this.freezeTimer <= 0) {
        const modeCfg = GAME_MODES[this.gameMode] || GAME_MODES.classic;
        if (this.goals >= modeCfg.goalsToWin) {
          this.matchState = 'ROUND_END';
          this.broadcastRoomState();
        } else {
          this.matchState = 'RESET';
        }
      }
    } else if (this.matchState === 'RESET') {
      resetEntities(this.entities, this.ball, this.drill);
      this.matchState = 'PLAYING';
    }

    this._tickCount += 1;
    if (this._tickCount % 2 === 0) {
      this.broadcastSnapshot();
    }
  }

  getStatsSnapshot() {
    return ROLES.map((role) => {
      const pid = this.entities[role].playerId;
      const st = this._ensureStats(pid);
      return {
        role,
        playerId: pid,
        isHuman: Boolean(this.slots[role]),
        goals: st.goals,
        saves: st.saves,
        assists: st.assists,
      };
    });
  }

  broadcastRoomState() {
    const roster = {
      att1: this.slots.att1 ? 'human' : 'bot',
      att2: this.slots.att2 ? 'human' : 'bot',
      gk: this.slots.gk ? 'human' : 'bot',
    };
    const names = {
      att1: this.entities.att1.playerId,
      att2: this.entities.att2.playerId,
      gk: this.entities.gk.playerId,
    };
    const ready = {
      att1: this.slots.att1 ? this.slots.att1.ready : true,
      att2: this.slots.att2 ? this.slots.att2.ready : true,
      gk: this.slots.gk ? this.slots.gk.ready : true,
    };

    for (const role of ROLES) {
      const client = this.slots[role];
      if (client && client.ws.readyState === 1) {
        client.ws.send(
          JSON.stringify({
            type: 'room_state',
            code: this.code,
            yourRole: role,
            yourPlayerId: client.playerId,
            reconnectToken: client.token,
            roster,
            names,
            ready,
            cosmetics: this.cosmetics,
            matchState: this.matchState,
          })
        );
      }
    }
    for (const spec of this.spectators) {
      if (spec.ws && spec.ws.readyState === 1) {
        spec.ws.send(
          JSON.stringify({
            type: 'room_state',
            code: this.code,
            yourRole: 'spectator',
            yourPlayerId: spec.playerId,
            isSpectator: true,
            roster,
            names,
            ready,
            cosmetics: this.cosmetics,
            matchState: this.matchState,
          })
        );
      }
    }
  }

  broadcastSnapshot() {
    const events = this._pendingEvents;
    this._pendingEvents = [];

    // Compact rounded entity & ball fields to minimize bandwidth
    const compactEntities = {};
    for (const role of ROLES) {
      const e = this.entities[role];
      compactEntities[role] = {
        x: r2(e.x),
        y: r2(e.y),
        z: r2(e.z),
        vx: r2(e.vx),
        vz: r2(e.vz),
        rotY: r2(e.rotY),
        stamina: Math.round(e.stamina),
        burstTimer: r2(e.burstTimer),
        dribbleStance: e.dribbleStance,
        callTimer: r2(e.callTimer),
        lastSeq: e.lastSeq,
        ...(role === 'gk'
          ? {
              holdingBall: e.holdingBall,
              diveTimer: r2(e.diveTimer),
              diveElapsed: r2(e.diveElapsed),
              diveCooldown: r2(e.diveCooldown),
              slideTimer: r2(e.slideTimer),
            }
          : {}),
      };
    }

    const b = this.ball;
    const compactBall = {
      x: r2(b.x),
      y: r2(b.y),
      z: r2(b.z),
      vx: r2(b.vx),
      vy: r2(b.vy),
      vz: r2(b.vz),
      ownerRole: b.ownerRole,
      intendedReceiverRole: b.intendedReceiverRole,
      afterTouchDir: b.afterTouchDir || 0,
      passChain: { count: b.passChain.count },
      shot: b.shot,
    };

    const payload = JSON.stringify({
      type: 'snapshot',
      t: Date.now(),
      matchState: this.matchState,
      gameMode: this.gameMode,
      modifiers: this.modifiers,
      activeGoalWidth: r2(
        this.modifiers.shrinking_goal ? Math.max(4.4, GOAL.width - this.goals * 0.45) : GOAL.width
      ),
      activeGoalOffsetX: r2(
        this.modifiers.moving_goal ? Math.sin(this.elapsedSimTime * 1.35) * 3.2 : 0
      ),
      difficulty: this.difficulty,
      drill: this.drill,
      requiredPasses: this._getRequiredPasses(),
      countdownTimer: r2(this.countdownTimer),
      roundTimeLeft: r2(this.roundTimeLeft),
      goals: this.goals,
      saves: this.saves,
      totalPasses: this.totalPasses,
      bestPassChain: this.bestPassChain,
      goalTimeline: this.goalTimeline,
      freezeBanner: this.freezeBanner,
      stats: this.getStatsSnapshot(),
      entities: compactEntities,
      ball: compactBall,
      cosmetics: this.cosmetics,
      events,
    });

    this._perf.snapshotsSent += 1;
    for (const role of ROLES) {
      const client = this.slots[role];
      if (client && client.ws.readyState === 1) {
        client.ws.send(payload);
      }
    }
    for (const spec of this.spectators) {
      if (spec.ws && spec.ws.readyState === 1) {
        spec.ws.send(payload);
      }
    }
  }

  broadcastChat(role, message) {
    const payload = JSON.stringify({
      type: 'quick_chat',
      role,
      message,
    });
    for (const r of ROLES) {
      const client = this.slots[r];
      if (client && client.ws.readyState === 1) {
        client.ws.send(payload);
      }
    }
    for (const spec of this.spectators) {
      if (spec.ws && spec.ws.readyState === 1) {
        spec.ws.send(payload);
      }
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._schedulerTimer) {
      clearInterval(this._schedulerTimer);
      this._schedulerTimer = null;
    }
  }
}
