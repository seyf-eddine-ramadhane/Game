import { BALL, DEFAULT_KEYBINDS, GAMEPAD, PLAYER, QUICK_CHAT } from './config.js';

function applyDeadzone(value, deadzone) {
  const abs = Math.abs(value);
  if (abs < deadzone) return 0;
  const normalized = (abs - deadzone) / (1 - deadzone);
  return Math.sign(value) * Math.min(1, normalized);
}

function isPressed(button, threshold = 0.5) {
  if (!button) return false;
  return button.pressed || button.value >= threshold;
}

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.binds = { ...DEFAULT_KEYBINDS };
    this._gpNavPrev = { up: false, down: false, left: false, right: false, confirm: false };

    // P1 edge-triggered queues & charge state
    this._p1LastShiftTap = 0;
    this._p1BurstQueued = false;
    this._p1DribbleMoveQueued = false;
    this._p1SnapQueued = false;
    this._p1DebugKickQueued = false;
    this._p1ShortPassQueued = false;
    this._p1CallQueued = false;
    this._p1SlideQueued = false;
    this._p1GrabThrowQueued = false;
    this._p1RoleSwapQueued = false;
    this._p1SkillQueued = null;
    this._p1QuickChatQueued = null;

    this._p1Charging = false;
    this._p1ChargeStart = 0;
    this._p1ReleasedChargeRatio = null;

    // P2 gamepad edge & charge tracking
    this._p2PrevSprint = false;
    this._p2LastSprintTap = 0;
    this._p2PrevDribbleMove = false;
    this._p2PrevShortPass = false;
    this._p2PrevCall = false;
    this._p2PrevSnap = false;
    this._p2Charging = false;
    this._p2ChargeStart = 0;
    this.p2Connected = false;

    this._onKeyDown = (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);

      if (e.code === this.binds.sprint || e.code === 'ShiftRight') {
        const now = performance.now();
        if (now - this._p1LastShiftTap <= PLAYER.doubleTapWindowMs) {
          this._p1BurstQueued = true;
          this._p1LastShiftTap = 0;
        } else {
          this._p1LastShiftTap = now;
        }
      }

      if (e.code === this.binds.dribbleOrDive) {
        e.preventDefault();
        this._p1DribbleMoveQueued = true;
      }

      if (e.code === this.binds.snapBall) {
        this._p1SnapQueued = true;
      }

      if (e.code === 'KeyK') {
        this._p1DebugKickQueued = true;
      }

      if (e.code === this.binds.slide) {
        this._p1SlideQueued = true;
      }

      if (e.code === this.binds.grabThrow) {
        this._p1GrabThrowQueued = true;
      }

      if (e.code === this.binds.roleSwap) {
        e.preventDefault();
        this._p1RoleSwapQueued = true;
      }

      if (e.code === this.binds.skillStepover) this._p1SkillQueued = 'stepover';
      if (e.code === this.binds.skillRoulette) this._p1SkillQueued = 'roulette';
      if (e.code === this.binds.skillNutmeg) this._p1SkillQueued = 'nutmeg';

      if (QUICK_CHAT[e.code]) {
        this._p1QuickChatQueued = QUICK_CHAT[e.code];
      }
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this._onMouseDown = (e) => {
      if (!document.pointerLockElement) return;

      if (e.button === 0) {
        this._p1Charging = true;
        this._p1ChargeStart = performance.now();
      } else if (e.button === 2) {
        this._p1ShortPassQueued = true;
      } else if (e.button === 1) {
        e.preventDefault();
        this._p1CallQueued = true;
      }
    };

    this._onMouseUp = (e) => {
      if (e.button === 0 && this._p1Charging) {
        const elapsed = (performance.now() - this._p1ChargeStart) / 1000;
        this._p1ReleasedChargeRatio = Math.min(1, elapsed / BALL.maxChargeTime);
        this._p1Charging = false;
      }
    };

    this._onContextMenu = (e) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('blur', () => {
      this.keys.clear();
      this._p1Charging = false;
    });
  }

  setKeybinds(newBinds) {
    this.binds = { ...DEFAULT_KEYBINDS, ...newBinds };
  }

  pollGamepadMenuNav() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = Array.from(pads).find((p) => p && p.connected);
    if (!pad) return null;

    const up = isPressed(pad.buttons[12]) || (pad.axes[1] ?? 0) < -0.6;
    const down = isPressed(pad.buttons[13]) || (pad.axes[1] ?? 0) > 0.6;
    const left = isPressed(pad.buttons[14]) || (pad.axes[0] ?? 0) < -0.6;
    const right = isPressed(pad.buttons[15]) || (pad.axes[0] ?? 0) > 0.6;
    const confirm = isPressed(pad.buttons[0]);

    let action = null;
    if (up && !this._gpNavPrev.up) action = 'up';
    else if (down && !this._gpNavPrev.down) action = 'down';
    else if (left && !this._gpNavPrev.left) action = 'left';
    else if (right && !this._gpNavPrev.right) action = 'right';
    else if (confirm && !this._gpNavPrev.confirm) action = 'confirm';

    this._gpNavPrev = { up, down, left, right, confirm };
    return action;
  }

  getP1Input() {
    const forward = this.keys.has(this.binds.forward) ? 1 : 0;
    const backward = this.keys.has(this.binds.backward) ? 1 : 0;
    const right = this.keys.has(this.binds.right) ? 1 : 0;
    const left = this.keys.has(this.binds.left) ? 1 : 0;

    const burstTriggered = this._p1BurstQueued;
    const dribbleMoveTriggered = this._p1DribbleMoveQueued;
    const snapTriggered = this._p1SnapQueued;
    const debugKickTriggered = this._p1DebugKickQueued;
    const shortPassTriggered = this._p1ShortPassQueued;
    const callTriggered = this._p1CallQueued;
    const slideTriggered = this._p1SlideQueued;
    const grabThrowTriggered = this._p1GrabThrowQueued;
    const roleSwapTriggered = this._p1RoleSwapQueued;
    const skillTriggered = this._p1SkillQueued;
    const quickChatMessage = this._p1QuickChatQueued;
    const kickReleaseRatio = this._p1ReleasedChargeRatio;

    this._p1BurstQueued = false;
    this._p1DribbleMoveQueued = false;
    this._p1SnapQueued = false;
    this._p1DebugKickQueued = false;
    this._p1ShortPassQueued = false;
    this._p1CallQueued = false;
    this._p1SlideQueued = false;
    this._p1GrabThrowQueued = false;
    this._p1RoleSwapQueued = false;
    this._p1SkillQueued = null;
    this._p1QuickChatQueued = null;
    this._p1ReleasedChargeRatio = null;

    let kickChargeRatio = 0;
    if (this._p1Charging) {
      const elapsed = (performance.now() - this._p1ChargeStart) / 1000;
      kickChargeRatio = Math.min(1, elapsed / BALL.maxChargeTime);
    }

    return {
      moveX: right - left,
      moveZ: forward - backward,
      sprint: this.keys.has(this.binds.sprint) || this.keys.has('ShiftRight'),
      burstTriggered,
      dribbleStance: this.keys.has(this.binds.dribbleStance) || this.keys.has('ControlRight'),
      dribbleMoveTriggered,
      kickCharging: this._p1Charging,
      kickChargeRatio,
      kickReleaseRatio,
      lobModifier: this.keys.has(this.binds.lob),
      shortPassTriggered,
      callTriggered,
      slideTriggered,
      grabThrowTriggered,
      roleSwapTriggered,
      skillTriggered,
      quickChatMessage,
      snapTriggered,
      debugKickTriggered,
    };
  }

  getP2Input() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = Array.from(pads).find((p) => p && p.connected) || null;
    this.p2Connected = Boolean(pad);

    if (!pad) {
      this._p2Charging = false;
      return {
        moveX: 0,
        moveZ: 0,
        lookX: 0,
        lookY: 0,
        sprint: false,
        burstTriggered: false,
        dribbleStance: false,
        dribbleMoveTriggered: false,
        kickCharging: false,
        kickChargeRatio: 0,
        kickReleaseRatio: null,
        lobModifier: false,
        shortPassTriggered: false,
        callTriggered: false,
        snapTriggered: false,
      };
    }

    const moveX = applyDeadzone(pad.axes[0] ?? 0, GAMEPAD.moveDeadzone);
    const moveZ = -applyDeadzone(pad.axes[1] ?? 0, GAMEPAD.moveDeadzone);
    const lookX = applyDeadzone(pad.axes[2] ?? 0, GAMEPAD.lookDeadzone);
    const lookY = applyDeadzone(pad.axes[3] ?? 0, GAMEPAD.lookDeadzone);

    // Sprint: LB/L1 (4) or L3 (10)
    const sprintPressed = isPressed(pad.buttons[4]) || isPressed(pad.buttons[10]);
    let burstTriggered = false;
    if (sprintPressed && !this._p2PrevSprint) {
      const now = performance.now();
      if (now - this._p2LastSprintTap <= PLAYER.doubleTapWindowMs) {
        burstTriggered = true;
        this._p2LastSprintTap = 0;
      } else {
        this._p2LastSprintTap = now;
      }
    }
    this._p2PrevSprint = sprintPressed;

    // Dribble stance: LT/L2 (6)
    const dribbleStance = isPressed(pad.buttons[6], GAMEPAD.triggerThreshold);

    // Dribble move: A/Cross (0)
    const dribbleMovePressed = isPressed(pad.buttons[0]);
    const dribbleMoveTriggered = dribbleMovePressed && !this._p2PrevDribbleMove;
    this._p2PrevDribbleMove = dribbleMovePressed;

    // Charged Kick: RT/R2 (7)
    const kickHeld = isPressed(pad.buttons[7], GAMEPAD.triggerThreshold);
    let kickReleaseRatio = null;
    if (kickHeld && !this._p2Charging) {
      this._p2Charging = true;
      this._p2ChargeStart = performance.now();
    } else if (!kickHeld && this._p2Charging) {
      const elapsed = (performance.now() - this._p2ChargeStart) / 1000;
      kickReleaseRatio = Math.min(1, elapsed / BALL.maxChargeTime);
      this._p2Charging = false;
    }

    let kickChargeRatio = 0;
    if (this._p2Charging) {
      const elapsed = (performance.now() - this._p2ChargeStart) / 1000;
      kickChargeRatio = Math.min(1, elapsed / BALL.maxChargeTime);
    }

    // Lob modifier: RB/R1 (5)
    const lobModifier = isPressed(pad.buttons[5]);

    // Soft short pass: X/Square (2)
    const shortPassPressed = isPressed(pad.buttons[2]);
    const shortPassTriggered = shortPassPressed && !this._p2PrevShortPass;
    this._p2PrevShortPass = shortPassPressed;

    // Call for ball: B/Circle (1)
    const callPressed = isPressed(pad.buttons[1]);
    const callTriggered = callPressed && !this._p2PrevCall;
    this._p2PrevCall = callPressed;

    // Snap camera to ball: Y/Triangle (3) or R3 (11)
    const snapPressed = isPressed(pad.buttons[3]) || isPressed(pad.buttons[11]);
    const snapTriggered = snapPressed && !this._p2PrevSnap;
    this._p2PrevSnap = snapPressed;

    return {
      moveX,
      moveZ,
      lookX,
      lookY,
      sprint: sprintPressed,
      burstTriggered,
      dribbleStance,
      dribbleMoveTriggered,
      kickCharging: this._p2Charging,
      kickChargeRatio,
      kickReleaseRatio,
      lobModifier,
      shortPassTriggered,
      callTriggered,
      slideTriggered,
      grabThrowTriggered,
      roleSwapTriggered,
      skillTriggered,
      quickChatMessage,
      snapTriggered,
    };
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('contextmenu', this._onContextMenu);
  }
}
