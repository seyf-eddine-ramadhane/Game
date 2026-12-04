import { TUTORIAL } from './config.js';

const STEPS = [
  {
    id: 'move',
    title: '1/7 • Movement',
    desc: 'Use W, A, S, D to move relative to your camera.',
  },
  {
    id: 'sprint',
    title: '2/7 • Sprint & Extra-Effort Burst',
    desc: 'Hold Shift to sprint, or double-tap Shift for a stamina burst.',
  },
  {
    id: 'short_pass',
    title: '3/7 • Precision Short Pass',
    desc: 'Aim your crosshair at your teammate and Right-Click to pass.',
  },
  {
    id: 'charge_aftertouch',
    title: '4/7 • Charge Kick & After-Touch',
    desc: 'Hold Left-Click to charge power, release to shoot, and hold A/D in flight to curve.',
  },
  {
    id: 'lob',
    title: '5/7 • Lob Shot',
    desc: 'Hold F while releasing Left-Click to loft a lob over the keeper.',
  },
  {
    id: 'pass_goal',
    title: '6/7 • Pass-Before-Goal Rule',
    desc: 'Complete a pass to your teammate (Passes: 1/1) so the goal glows green, then score!',
  },
  {
    id: 'keeper',
    title: '7/7 • Goalkeeper Controls',
    desc: 'Press Tab to swap to Keeper. Move with WASD, Space to Dive, E to Slide, V to Grab/Throw.',
  },
];

export class TutorialManager {
  constructor() {
    this.active = false;
    this.stepIndex = 0;
    this.moveAccum = 0;
    this.keeperActionDone = false;
  }

  shouldAutoStart() {
    try {
      return !localStorage.getItem(TUTORIAL.storageKey);
    } catch {
      return false;
    }
  }

  markDone() {
    try {
      localStorage.setItem(TUTORIAL.storageKey, '1');
    } catch {
      // Ignore storage errors
    }
  }

  start() {
    this.active = true;
    this.stepIndex = 0;
    this.moveAccum = 0;
    this.keeperActionDone = false;
  }

  stop(markComplete = true) {
    this.active = false;
    if (markComplete) this.markDone();
  }

  getCurrentStep() {
    if (!this.active || this.stepIndex >= STEPS.length) return null;
    return STEPS[this.stepIndex];
  }

  advance() {
    this.stepIndex += 1;
    if (this.stepIndex >= STEPS.length) {
      this.stop(true);
      return true;
    }
    return false;
  }

  update(input, myRole, events, dt) {
    if (!this.active) return false;
    const step = this.getCurrentStep();
    if (!step) return false;

    if (step.id === 'move') {
      if (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveZ) > 0.1) {
        this.moveAccum += dt;
        if (this.moveAccum >= 1.2) return this.advance();
      }
    } else if (step.id === 'sprint') {
      if (input.burstTriggered || (input.sprint && (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveZ) > 0.1))) {
        this.moveAccum += dt;
        if (input.burstTriggered || this.moveAccum >= 1.2) return this.advance();
      }
    } else if (step.id === 'short_pass') {
      if (input.shortPassTriggered) return this.advance();
    } else if (step.id === 'charge_aftertouch') {
      if (input.kickReleaseRatio !== null && !input.lobModifier) return this.advance();
    } else if (step.id === 'lob') {
      if (input.kickReleaseRatio !== null && input.lobModifier) return this.advance();
    } else if (step.id === 'pass_goal') {
      if (events.some((e) => e.type === 'goal' || e.type === 'pass_complete')) {
        if (events.some((e) => e.type === 'goal')) return this.advance();
      }
    } else if (step.id === 'keeper') {
      if (myRole === 'gk' && (input.dribbleMoveTriggered || input.slideTriggered || input.grabThrowTriggered)) {
        return this.advance();
      }
    }
    return false;
  }
}
