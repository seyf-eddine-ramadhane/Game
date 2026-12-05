import * as THREE from 'three';
import { createArena } from './arena.js';
import { soundFX } from './audio.js';
import { Ball } from './ball.js';
import { ThirdPersonCamera } from './camera.js';
import { GoalCelebration } from './celebration.js';
import { BALL, BALL_VFX, CAMERA, CELEBRATION, COLORS, COSMETICS, FEEL, GOAL_ZONE, GRAPHICS_PRESETS, JUICE, KEEPER, MATCH, NETWORK, PASS_CHAIN, PLAYER, POSSESSION, VISUALS } from './config.js';
import { InputManager } from './input.js';
import { Goalkeeper } from './keeper.js';
import { NetworkClient } from './net.js';
import { Player } from './player.js';
import { ProgressionManager } from './progression.js';
import { RenderPipeline } from './renderPipeline.js';
import { ReplayManager } from './replay.js';
import { TutorialManager } from './tutorial.js';
import { createUI } from './ui.js';
import { VfxManager } from './vfx.js';

const app = document.getElementById('app');
const loadingEl = document.getElementById('loading-screen');
if (loadingEl) {
  loadingEl.style.opacity = '0';
  setTimeout(() => loadingEl.remove(), 260);
}

let soloPaused = false;
let cleanedUp = false;
let rafId = null;

const onVisibilityChange = () => {
  if (net.isSolo && document.hidden) {
    soloPaused = true;
    ui.showResumePrompt();
  } else if (!document.hidden) {
    soloPaused = false;
    timer.update(performance.now());
    timer.getDelta(); // Discard elapsed hidden time to avoid dt jump
    inputSendAccum = 0;
  }
};
document.addEventListener('visibilitychange', onVisibilityChange);

// Scene & Cameras
const scene = new THREE.Scene();
const getAspect = () => Math.max(0.1, window.innerWidth / window.innerHeight);
const cam = new THREE.PerspectiveCamera(CAMERA.fov, getAspect(), 0.1, 180);
const replayCam = new THREE.PerspectiveCamera(58, getAspect(), 0.1, 180);
const menuCam = new THREE.PerspectiveCamera(62, getAspect(), 0.1, 200);
let menuFlyAngle = 0;

// Render pipeline (WebGLRenderer + EffectComposer + Presets + Context Loss)
const renderPipeline = new RenderPipeline(app, scene, cam);
const renderer = renderPipeline.renderer;

// World, UI, Input & Network
const {
  arenaGroup,
  themeManager,
  sunLight,
  activeGoalGroup,
  goalNetMat,
  goalFrameMat,
  triggerNetRipple,
  update: updateArena,
  dispose: disposeArena,
} = createArena(scene);
const celebration = new GoalCelebration(scene, goalNetMat);
const vfx = new VfxManager(scene);
const raycastTargets = [arenaGroup];
const ui = createUI(app);
const progression = new ProgressionManager();
ui.updateProgression(progression.getSummary());
const replay = new ReplayManager(3500);
const tutorial = new TutorialManager();
const inputManager = new InputManager();
const net = new NetworkClient();
const camCtrl = new ThirdPersonCamera(cam, renderPipeline.domElement, { usePointerLock: true });

// Slim glowing cylinder beam connecting the two attackers (visible in all WebGL drivers)
const linkGeo = new THREE.CylinderGeometry(0.042, 0.042, 1, 8, 1, true);
const linkMat = new THREE.MeshBasicMaterial({
  color: COLORS.accentCyan,
  transparent: true,
  opacity: 0.35,
  depthWrite: false,
});
const attackerLinkLine = new THREE.Mesh(linkGeo, linkMat);
attackerLinkLine.frustumCulled = false;
scene.add(attackerLinkLine);
const _linkA = new THREE.Vector3();
const _linkB = new THREE.Vector3();
const _linkDir = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
let linkPulseTimer = 0;

// Entities
const entities = {
  att1: new Player(scene, { color: COLORS.p1Body, spawn: PLAYER.p1Spawn, label: 'Attacker 1' }),
  att2: new Player(scene, { color: COLORS.p2Body, spawn: PLAYER.p2Spawn, label: 'Attacker 2' }),
  gk: new Goalkeeper(scene),
};
entities.att2.character.setCosmetics({
  kitPattern: 'sash',
  headStyle: 'mohawk',
  bootGlow: COSMETICS.bootGlows[1],
  number: '9',
});
const ball = new Ball(scene, null, null);

// Debug visual overlay (toggled with 'P'): possession radius, pass target line, foot-contact marker
let debugEnabled = false;
const debugGroup = new THREE.Group();
debugGroup.visible = false;
scene.add(debugGroup);

const debugRadiusRing = new THREE.Mesh(
  new THREE.RingGeometry(POSSESSION.controlRadius - 0.04, POSSESSION.controlRadius, 48),
  new THREE.MeshBasicMaterial({ color: 0x00ffff, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
);
debugRadiusRing.rotation.x = -Math.PI / 2;
debugGroup.add(debugRadiusRing);

const debugPassPositions = new Float32Array(6);
const debugPassGeo = new THREE.BufferGeometry();
debugPassGeo.setAttribute('position', new THREE.BufferAttribute(debugPassPositions, 3));
const debugPassLine = new THREE.Line(
  debugPassGeo,
  new THREE.LineBasicMaterial({ color: 0xffff00, transparent: true, opacity: 0.9 })
);
debugGroup.add(debugPassLine);

const debugFootMarker = new THREE.Mesh(
  new THREE.SphereGeometry(0.08, 8, 8),
  new THREE.MeshBasicMaterial({ color: 0xff3366 })
);
debugGroup.add(debugFootMarker);
const _debugFootPos = new THREE.Vector3();

const onDebugToggleKeyDown = (e) => {
  if (e.code === 'KeyP' && !e.repeat && document.activeElement?.tagName !== 'INPUT') {
    debugEnabled = !debugEnabled;
    debugGroup.visible = debugEnabled;
  }
};
window.addEventListener('keydown', onDebugToggleKeyDown);

let lowGraphics = false;
let graphicsQuality = 'high'; // 'low' | 'medium' | 'high'
let reduceMotion = false;
let chromaticAmount = 0;
let footstepDustTimer = 0;
let serverMatchState = 'LOBBY';
let prevMatchState = 'LOBBY';
let lastCountdownInt = -1;
let hitStopTimer = 0;
let inputSeq = 0;
const pendingInputs = [];
let lastReconciledSnapAt = 0;
let keybindListening = false;
let _replayYaw = 0;
const _replayFwd = new THREE.Vector3();
const _replayRight = new THREE.Vector3();
const replayCamCtrl = {
  getForwardXZ(out = _replayFwd) {
    return out.set(-Math.sin(_replayYaw), 0, -Math.cos(_replayYaw)).normalize();
  },
  getRightXZ(out = _replayRight) {
    return out.set(Math.cos(_replayYaw), 0, -Math.sin(_replayYaw)).normalize();
  },
};

function mergeInputs(kb, gp) {
  if (!inputManager.p2Connected) return kb;
  const moveX = THREE.MathUtils.clamp(kb.moveX + gp.moveX, -1, 1);
  const moveZ = THREE.MathUtils.clamp(kb.moveZ + gp.moveZ, -1, 1);
  const kickCharging = kb.kickCharging || gp.kickCharging;
  const kickChargeRatio = kb.kickCharging ? kb.kickChargeRatio : gp.kickChargeRatio;
  const kickReleaseRatio = kb.kickReleaseRatio !== null ? kb.kickReleaseRatio : gp.kickReleaseRatio;
  return {
    moveX,
    moveZ,
    sprint: kb.sprint || gp.sprint,
    burstTriggered: kb.burstTriggered || gp.burstTriggered,
    dribbleStance: kb.dribbleStance || gp.dribbleStance,
    dribbleMoveTriggered: kb.dribbleMoveTriggered || gp.dribbleMoveTriggered,
    kickCharging,
    kickChargeRatio,
    kickReleaseRatio,
    lobModifier: kb.lobModifier || gp.lobModifier,
    shortPassTriggered: kb.shortPassTriggered || gp.shortPassTriggered,
    callTriggered: kb.callTriggered || gp.callTriggered,
    slideTriggered: kb.slideTriggered || gp.slideTriggered,
    grabThrowTriggered: kb.grabThrowTriggered || gp.grabThrowTriggered,
    roleSwapTriggered: kb.roleSwapTriggered || gp.roleSwapTriggered,
    skillTriggered: kb.skillTriggered || gp.skillTriggered,
    quickChatMessage: kb.quickChatMessage || gp.quickChatMessage,
    snapTriggered: kb.snapTriggered || gp.snapTriggered,
    debugKickTriggered: kb.debugKickTriggered,
  };
}

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

// Network callbacks & disconnect recovery
let lastOnlineRoomCode = null;
let reconnectTimer = null;
let reconnectAttempt = 0;
let isReconnecting = false;

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

async function attemptAutoReconnect() {
  if (cleanedUp || net.isSolo || !lastOnlineRoomCode) return;
  reconnectAttempt += 1;
  if (reconnectAttempt > 3) {
    isReconnecting = false;
    ui.showReconnectOverlay('Unable to reconnect. The room may have closed.', { showRetry: true, showLobby: true });
    return;
  }
  ui.showReconnectOverlay(`Reconnecting to room ${lastOnlineRoomCode}... (Attempt ${reconnectAttempt}/3)`, { showRetry: false, showLobby: true });
  try {
    await net.joinRoom(lastOnlineRoomCode, null, ui.getPlayerName(), net.reconnectToken);
    isReconnecting = false;
    reconnectAttempt = 0;
    ui.hideReconnectOverlay();
  } catch {
    reconnectTimer = setTimeout(attemptAutoReconnect, 1500);
  }
}

net.onError = (msg, code) => {
  if (isReconnecting && code === 'ROOM_NOT_FOUND') {
    clearReconnectTimer();
    isReconnecting = false;
    lastOnlineRoomCode = null;
    ui.showReconnectOverlay('Room is no longer available.', { showRetry: false, showLobby: true });
    return;
  }
  ui.setError(msg);
};

net.onConnectionChange = (connected) => {
  if (connected) {
    clearReconnectTimer();
    if (isReconnecting) {
      isReconnecting = false;
      reconnectAttempt = 0;
      ui.hideReconnectOverlay();
    }
  } else if (!cleanedUp && !net.isSolo && lastOnlineRoomCode && serverMatchState !== 'LOBBY') {
    isReconnecting = true;
    reconnectAttempt = 0;
    clearReconnectTimer();
    reconnectTimer = setTimeout(attemptAutoReconnect, 600);
    ui.showReconnectOverlay(`Connection lost. Reconnecting to room ${lastOnlineRoomCode}...`, { showRetry: false, showLobby: true });
  }
};

let lastCosmeticsKey = '';
let currentThemeName = 'volcano';
let spectatorCamMode = 0; // 0: Follow Ball, 1: Wide Sideline, 2: Behind Goal

function applyServerCosmetics(cosmeticsMap) {
  if (!cosmeticsMap) return;
  const key = JSON.stringify(cosmeticsMap);
  if (key === lastCosmeticsKey) return;
  lastCosmeticsKey = key;
  for (const role of ['att1', 'att2', 'gk']) {
    if (cosmeticsMap[role] && entities[role]?.character?.setCosmetics) {
      entities[role].character.setCosmetics(cosmeticsMap[role]);
    }
  }
}

net.onRoomState = (msg) => {
  if (!net.isSolo && msg.code) {
    lastOnlineRoomCode = msg.code;
  }
  ui.setRoomState(msg);
  if (msg.cosmetics) applyServerCosmetics(msg.cosmetics);
  if (!msg.isSpectator && msg.yourRole && entities[msg.yourRole]) {
    net.setCosmetics(progression.getEquippedCosmetics());
  }
  const myEnt = entities[msg.yourRole];
  if (myEnt) {
    camCtrl.snapToBall(myEnt.position, ball.position, true);
  }
};

net.onQuickChat = (role, message) => {
  const label = role === 'gk' ? 'GK' : role === 'att1' ? 'ATT1' : 'ATT2';
  ui.addQuickChat(label, message);
  soundFX.playChat();
};

let lastSnapshotEvents = [];

net.onEvent = (ev) => {
  lastSnapshotEvents.push(ev);
  if (ev.type === 'kick') {
    const power = ev.power || 0.5;
    const localRole = net.yourRole || 'att1';
    if (ev.role && ev.role !== localRole && entities[ev.role]?.character) {
      const anim = ev.kickType === 'ground' ? 'PASS' : ev.kickType === 'lob' ? 'LOB' : 'KICK';
      entities[ev.role].character.triggerAction(anim, 0.34);
    }
    soundFX.playKick(power, ev.kickType || 'driven', ev.pos || null);
    ball.triggerKickFlash(power);
    camCtrl.triggerReleaseSnap();
    if (ev.isPerfect) {
      ui.showCallout('PERFECT SHOT!', 'gold');
    }
    if (ev.pos && power >= 0.3) {
      vfx.spawnSparks(ev.pos, Math.round(6 + power * JUICE.sparkCount));
      vfx.spawnRing(ev.pos, { color: 0xfff0a8, maxScale: 1.8 + power * 2.2, duration: JUICE.shockwaveDuration });
    }
    if (power >= FEEL.hitStopPowerThreshold) {
      hitStopTimer = FEEL.hitStopDuration;
      camCtrl.addShake(FEEL.shotShakeIntensity * power, 0.22);
      if (!reduceMotion) chromaticAmount = Math.max(chromaticAmount, JUICE.chromaticMax * power);
    }
  } else if (ev.type === 'turf') {
    soundFX.playTurf(ev.speed || 4, ev.pos || null);
    ball.triggerSquash(0.18);
    if (ev.pos) {
      vfx.spawnDust(ev.pos, 5);
      if ((ev.speed || 0) > 5.5 && !lowGraphics) {
        const themeRingCol = currentThemeName === 'volcano' ? 0xff7b3d : currentThemeName === 'forest' ? 0x39ff88 : 0x38bdf8;
        vfx.spawnRing(ev.pos, { color: themeRingCol, maxScale: 1.4, duration: 0.28 });
      }
    }
  } else if (ev.type === 'glass') {
    soundFX.playGlass(ev.pos || null);
    ball.triggerSquash(0.24);
    if (ev.pos) vfx.spawnGlassRipple(ev.pos);
  } else if (ev.type === 'post') {
    soundFX.playPost(ev.pos || null);
    ball.triggerSquash(0.32);
    if (ev.pos) vfx.spawnSparks(ev.pos, 18);
    ui.triggerImpactFlash('post');
    camCtrl.addShake(FEEL.postShakeIntensity, 0.25, ev.pos ? { x: ev.pos.x - cam.position.x, z: ev.pos.z - cam.position.z } : null);
    if (!reduceMotion) chromaticAmount = JUICE.chromaticMax;
  } else if (ev.type === 'near_miss') {
    soundFX.groanCrowd();
    ui.showCallout('NEAR MISS!', 'amber');
  } else if (ev.type === 'skill') {
    const map = { stepover: 'STEPOVER', roulette: 'ROULETTE', nutmeg: 'NUTMEG', punch: 'PUNCH' };
    const ent = entities[ev.role];
    if (ent && map[ev.skill]) {
      ent.character.triggerAction(map[ev.skill], 0.42);
    }
  } else if (ev.type === 'pass_complete') {
    soundFX.playPass(ev.count || 1);
    progression.recordPass(ev.count || 1);
    ui.updateProgression(progression.getSummary());
    if (ev.perfectPass) {
      ui.showCallout(ev.comboTier ? `PERFECT PASS • ${ev.comboTier}` : 'PERFECT PASS!', 'green');
    } else if (ev.comboTier) {
      ui.showCallout(ev.comboTier, 'cyan');
    }
    linkPulseTimer = 0.45;
    if (ev.receiverRole && entities[ev.receiverRole]?.triggerPassPopup) {
      entities[ev.receiverRole].triggerPassPopup();
      vfx.spawnRing(entities[ev.receiverRole].position, { color: 0x39ff88, maxScale: 3.6, duration: 0.42 });
    }
  } else if (ev.type === 'no_goal') {
    soundFX.playNoGoal();
    ui.showNoGoalBanner();
    ui.triggerImpactFlash('nogoal');
    camCtrl.addShake(0.22, 0.25);
  } else if (ev.type === 'save') {
    soundFX.playSave(Boolean(ev.isCatch), ev.pos || null);
    progression.recordSave();
    ui.updateProgression(progression.getSummary());
    ball.triggerSquash(0.28);
    ui.triggerImpactFlash('save');
    camCtrl.addShake(FEEL.shotShakeIntensity * 1.2, 0.22, ev.pos ? { x: ev.pos.x - cam.position.x, z: ev.pos.z - cam.position.z } : null);
    if (!reduceMotion) chromaticAmount = Math.max(chromaticAmount, JUICE.chromaticMax * 0.85);
    if (ev.isCatch) {
      entities.gk.character.triggerAction('CATCH', 0.35);
      ui.showCallout('CLEAN CATCH!', 'gold');
    } else {
      entities.gk.character.triggerAction('PARRY', 0.35);
      ui.showCallout('GREAT PARRY!', 'gold');
    }
    camCtrl.triggerReleaseSnap();
    ui.showSaveBanner(`SAVE! ${ev.shooterId || 'Attacker'} is now the keeper`);
  } else if (ev.type === 'goal') {
    soundFX.playGoal(ev.pos || null);
    progression.recordGoal({
      timeElapsed: Math.round(MATCH.roundDurationSeconds - (net.latestSnapshot?.roundTimeLeft ?? 0)),
      shotDist: ev.shotDist || 0,
    });
    ui.updateProgression(progression.getSummary());
    triggerNetRipple();
    const poses = ['CELEBRATE_1', 'CELEBRATE_2', 'CELEBRATE_3'];
    entities.att1.character.triggerAction(poses[Math.floor(Math.random() * poses.length)], 1.4);
    entities.att2.character.triggerAction(poses[Math.floor(Math.random() * poses.length)], 1.4);
    const msg = ev.assistId
      ? `Goal! ${ev.assistId} to ${ev.scorerId || 'Teammate'}${ev.isCombo ? ' (COMBO! +1)' : ''}`
      : `Goal! ${ev.scorerId || 'Team'}`;
    ui.showGoalBanner(msg);
    camCtrl.addShake(FEEL.goalShakeIntensity, 0.45);
    if (!reduceMotion) chromaticAmount = JUICE.chromaticMax;
    celebration.trigger(!lowGraphics);
    if (replay.startGoalReplay(ev.replayFrames)) {
      ui.setReplayVisible(true, replay.getCameraLabel());
    }
  }
};

const initialFeelPrefs = ui.getFeelPrefs();
reduceMotion = initialFeelPrefs.reduceMotion;
camCtrl.setShakeEnabled(initialFeelPrefs.screenShake && !reduceMotion);
camCtrl.sensitivityScale = initialFeelPrefs.sensitivity ?? 1.0;
camCtrl.invertY = Boolean(initialFeelPrefs.invertY);
inputManager.setKeybinds(ui.getKeybinds());
ui.updateCosmeticsUI(progression.data.unlocks, progression.getEquippedCosmetics());

// UI handlers
ui.setHandlers({
  onPlaySolo: ({ difficulty, drill, mode, modifiers }) => {
    const preferredRole = drill === 'keeper' ? 'gk' : 'att1';
    tutorial.stop(false);
    ui.updateTutorial(null);
    camCtrl.requestLock();
    net.startSolo({ difficulty, drill, mode, modifiers, preferredRole });
    ui.hideOverlay();
  },
  onModeChange: (mode) => {
    if (net.roomCode) net.setMode(mode);
  },
  onModifiersChange: (mods) => {
    if (net.roomCode) net.setModifiers(mods);
  },
  onDifficultyChange: (diff) => {
    if (net.isSolo) net.setDifficulty(diff);
  },
  onStartTutorial: () => {
    tutorial.start();
    ui.updateTutorial(tutorial.getCurrentStep());
    camCtrl.requestLock();
    net.startSolo({ difficulty: 'rookie', drill: null, preferredRole: 'att1' });
    ui.hideOverlay();
  },
  onSkipTutorial: () => {
    tutorial.stop(true);
    ui.updateTutorial(null);
  },
  onSkipReplay: () => {
    replay.stop();
    ui.setReplayVisible(false);
  },
  onCreateRoom: async (playerName) => {
    try {
      ui.setConnectionStatus('Connecting to server...');
      await net.createRoom(null, playerName);
    } catch (err) {
      ui.setConnectionStatus('Connection Failed');
      ui.setError(err.message);
    }
  },
  onJoinRoom: async (code, playerName) => {
    try {
      ui.setConnectionStatus(`Joining room ${code}...`);
      await net.joinRoom(code, null, playerName);
    } catch (err) {
      ui.setConnectionStatus('Could not join room');
      ui.setError(err.message);
    }
  },
  onSpectateRoom: async (code, playerName) => {
    try {
      ui.setConnectionStatus(`Spectating room ${code}...`);
      await net.joinSpectator(code, playerName);
      ui.hideOverlay();
    } catch (err) {
      ui.setConnectionStatus('Could not spectate room');
      ui.setError(err.message);
    }
  },
  onCosmeticsChange: (cos) => {
    const saved = progression.setEquippedCosmetics(cos);
    ui.updateCosmeticsUI(progression.data.unlocks, saved);
    if (net.roomCode && net.yourRole && net.yourRole !== 'spectator') {
      net.setCosmetics(saved);
      entities[net.yourRole]?.character?.setCosmetics?.(saved);
    }
  },
  onToggleReady: () => {
    net.toggleReady();
  },
  onInvertYChange: (val) => {
    camCtrl.invertY = val;
  },
  onSensitivityChange: (val) => {
    camCtrl.sensitivityScale = val;
  },
  onKeybindsChange: (binds) => {
    inputManager.setKeybinds(binds);
  },
  onKeybindListeningChange: (listening) => {
    keybindListening = listening;
    inputManager.setGameplayBlocked(listening || ui.isOverlayVisible());
  },
  onOverlayChange: (visible) => {
    inputManager.setGameplayBlocked(visible || keybindListening);
  },
  onSwapRole: (targetRole) => {
    net.swapRole(targetRole);
  },
  onStartMatch: () => {
    camCtrl.requestLock();
    if (serverMatchState === 'LOBBY' || serverMatchState === 'ROUND_END') {
      net.startMatch();
    }
    ui.hideOverlay();
  },
  onResume: async () => {
    soloPaused = false;
    ui.hideOverlay();
    const locked = await camCtrl.requestLock();
    if (!locked && (serverMatchState === 'PLAYING' || serverMatchState === 'COUNTDOWN')) {
      ui.showResumePrompt('Pointer lock blocked — click Resume Match');
    }
  },
  onRetryReconnect: () => {
    if (!lastOnlineRoomCode) return;
    reconnectAttempt = 0;
    isReconnecting = true;
    clearReconnectTimer();
    attemptAutoReconnect();
  },
  onReturnToLobby: () => {
    clearReconnectTimer();
    isReconnecting = false;
    lastOnlineRoomCode = null;
    net._stopWs();
    serverMatchState = 'LOBBY';
    ui.hideReconnectOverlay();
    ui.showLobby?.();
  },
  onThemeChange: (themeName) => {
    currentThemeName = themeName;
    themeManager.applyTheme(themeName);
    soundFX.setMusicTheme(themeName);
  },
  onLowGraphicsChange: (enabled) => {
    lowGraphics = enabled;
    graphicsQuality = enabled ? 'low' : 'high';
    renderPipeline.applyPreset(graphicsQuality, { sunLight, themeManager, vfx });
  },
  onQualityChange: (q) => {
    graphicsQuality = q in GRAPHICS_PRESETS ? q : 'high';
    lowGraphics = graphicsQuality === 'low';
    renderPipeline.applyPreset(graphicsQuality, { sunLight, themeManager, vfx });
  },
  onShakeChange: (enabled) => {
    camCtrl.setShakeEnabled(enabled && !reduceMotion);
  },
  onReduceMotionChange: (enabled) => {
    reduceMotion = enabled;
    camCtrl.setShakeEnabled(ui.getFeelPrefs().screenShake && !enabled);
    if (enabled) chromaticAmount = 0;
  },
});

camCtrl.onLockChange = (locked) => {
  ui.setPointerLocked(locked);
  if (!locked && (serverMatchState === 'PLAYING' || serverMatchState === 'COUNTDOWN')) {
    ui.showResumePrompt();
  }
};

camCtrl.onLockError = () => {
  if (serverMatchState === 'PLAYING' || serverMatchState === 'COUNTDOWN') {
    ui.showResumePrompt('Pointer lock unavailable — click Resume Match');
  }
};

inputManager.setGameplayBlocked(ui.isOverlayVisible());

const onGlobalKeyDown = (e) => {
  if (e.code === 'F3' && !e.repeat && !keybindListening) {
    e.preventDefault();
    ui.toggleDebugVisible();
  }
  if (e.code === 'Backspace' && tutorial.active) {
    tutorial.stop(true);
    ui.updateTutorial(null);
  }
  if (e.code === 'Space' && replay.active && !replay.isPotmLoop) {
    replay.stop();
    ui.setReplayVisible(false);
  }
  if (e.code === 'KeyC' && !e.repeat && !keybindListening) {
    if (replay.active) {
      const lbl = replay.cycleCameraMode();
      ui.setReplayVisible(true, lbl);
    } else if (net.yourRole === 'spectator') {
      spectatorCamMode = (spectatorCamMode + 1) % 3;
    }
  }
};
window.addEventListener('keydown', onGlobalKeyDown);

const onResize = () => {
  const aspect = getAspect();
  cam.aspect = aspect;
  cam.updateProjectionMatrix();
  replayCam.aspect = aspect;
  replayCam.updateProjectionMatrix();
  menuCam.aspect = aspect;
  menuCam.updateProjectionMatrix();
  renderPipeline.resize(window.innerWidth, window.innerHeight);
};
window.addEventListener('resize', onResize);

renderPipeline.onContextLost = () => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  clearReconnectTimer();
  ui.setError('Graphics context lost — waiting for GPU recovery...');
};

renderPipeline.onContextRestored = (err) => {
  if (err) {
    ui.setError(`Graphics recovery failed: ${err?.message || err}`);
    return;
  }
  onResize();
  renderPipeline.applyPreset(graphicsQuality, { sunLight, themeManager, vfx });
  ui.setError('');
  if (!cleanedUp && rafId === null) {
    rafId = requestAnimationFrame(animate);
  }
};

const timer = new THREE.Timer();
timer.connect(document);
const _rollAxis = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const INPUT_SEND_INTERVAL = 1 / NETWORK.inputSendHz;
let inputSendAccum = 0;
let queuedInputMerge = {
  burstTriggered: false,
  dribbleMoveTriggered: false,
  shortPassTriggered: false,
  callTriggered: false,
  slideTriggered: false,
  grabThrowTriggered: false,
  skillTriggered: null,
  kickReleaseRatio: null,
  lobModifier: false,
};

function animate(timestamp) {
  if (cleanedUp || renderPipeline.contextLost) {
    rafId = null;
    return;
  }
  rafId = requestAnimationFrame(animate);
  if (soloPaused) return;
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 0.05);

  const gpNav = inputManager.pollGamepadMenuNav();
  if (gpNav) ui.handleGamepadNav(gpNav);

  ui.setPing(net.isSolo ? 0 : net.pingMs);
  ui.setInputDevice(inputManager.p2Connected);

  const kbInput = inputManager.getP1Input();
  const gpInput = inputManager.getP2Input();
  const p1Input = mergeInputs(kbInput, gpInput);
  if (
    inputManager.p2Connected &&
    (gpInput.lookX !== 0 || gpInput.lookY !== 0) &&
    (serverMatchState === 'PLAYING' || serverMatchState === 'COUNTDOWN')
  ) {
    camCtrl.applyStickLook(gpInput.lookX, gpInput.lookY, dt);
  }
  const snap = net.latestSnapshot;

  if (p1Input.quickChatMessage && net.roomCode) {
    net.sendQuickChat(p1Input.quickChatMessage);
  }
  if (p1Input.roleSwapTriggered && net.roomCode) {
    net.swapRole();
  }
  if (p1Input.debugKickTriggered && net.roomCode) {
    net.sendDebugKick();
  }

  const myRole = net.yourRole || 'att1';
  const myEnt = entities[myRole];

  if (p1Input.snapTriggered && myEnt) {
    camCtrl.snapToBall(myEnt.position, ball.position);
  }

  if (snap) {
    serverMatchState = snap.matchState;
    if (snap.cosmetics) applyServerCosmetics(snap.cosmetics);
    ui.setScore(snap.goals, snap.saves);
    ui.setTimer(snap.roundTimeLeft);
    if (snap.stats) {
      ui.updateStatsHud(snap.stats, net.yourPlayerId);
    }
    ui.updateDebug(
      snap.ball?.shot,
      `Zone: (${GOAL_ZONE.centerX}, ${GOAL_ZONE.centerZ}) R=${GOAL_ZONE.radius}m`,
      renderPipeline.getStats()
    );

    const passCount = snap.ball?.passChain?.count || 0;
    const reqPasses = snap.requiredPasses ?? PASS_CHAIN.requiredPasses;
    const goalUnlocked = passCount >= reqPasses;
    ui.updatePassChain(passCount, reqPasses);
    goalFrameMat.emissive.setHex(goalUnlocked ? 0x22ff88 : 0x882233);
    goalFrameMat.emissiveIntensity = goalUnlocked ? 1.35 : 0.45;

    if (serverMatchState === 'COUNTDOWN') {
      replay.stop();
      replay.clearBuffer();
      celebration.stop();
      ui.setReplayVisible(false);
      const ceilVal = Math.ceil(snap.countdownTimer);
      if (ceilVal !== lastCountdownInt && ceilVal >= 0) {
        lastCountdownInt = ceilVal;
        if (ceilVal > 0) {
          ui.showCountdown(String(ceilVal));
          soundFX.playCountdown(false);
        } else {
          ui.showCountdown('PLAY!');
          soundFX.playCountdown(true);
        }
      }
      if (prevMatchState !== 'COUNTDOWN') {
        ui.hideOverlay();
      }
    } else {
      lastCountdownInt = -1;
      ui.showCountdown(null);
    }

    if (serverMatchState !== 'GOAL_FREEZE' && serverMatchState !== 'ROUND_END' && replay.active) {
      replay.stop();
      celebration.stop();
      ui.setReplayVisible(false);
    }

    if (serverMatchState === 'RESET' && prevMatchState !== 'RESET' && myEnt) {
      camCtrl.snapToBall(myEnt.position, ball.position);
    }

    if (serverMatchState === 'ROUND_END' && prevMatchState !== 'ROUND_END') {
      if (document.pointerLockElement) document.exitPointerLock();
      replay.startPlayOfTheMatch();
      ui.showRoundEnd(
        snap.goals,
        snap.saves,
        snap.stats || [],
        snap.totalPasses || 0,
        snap.bestPassChain || 0,
        snap.goalTimeline || []
      );
    }

    prevMatchState = serverMatchState;
  }

  // Trigger local character kick / bicycle animations on shoot
  if (myEnt && serverMatchState === 'PLAYING') {
    if (p1Input.kickReleaseRatio !== null) {
      const distToBall = Math.hypot(ball.position.x - myEnt.position.x, ball.position.z - myEnt.position.z);
      if (myRole === 'gk' && snap?.entities?.gk?.holdingBall) {
        myEnt.character.triggerAction('KICK', 0.36);
      } else if (distToBall <= BALL.kickRange && ball.position.y >= BALL_VFX.bicycleMinHeight && myRole !== 'gk') {
        myEnt.character.triggerAction('BICYCLE', 0.52);
      } else if (p1Input.lobModifier) {
        myEnt.character.triggerAction('LOB', 0.36);
      } else if (p1Input.kickReleaseRatio < BALL.quickTapThreshold) {
        myEnt.character.triggerAction('PASS', 0.28);
      } else if (Math.abs(p1Input.moveX) > 0.1) {
        myEnt.character.triggerAction('CURVE_KICK', 0.36);
      } else {
        myEnt.character.triggerAction('KICK', 0.36);
      }
    } else if (p1Input.shortPassTriggered) {
      myEnt.character.triggerAction('PASS', 0.28);
    } else if (myRole === 'gk' && p1Input.grabThrowTriggered && snap?.entities?.gk?.holdingBall) {
      myEnt.character.triggerAction('ROLL_OUT', 0.36);
    }
  }

  // Send inputs to authoritative server at capped 60Hz (or immediately on one-shot actions)
  if (net.roomCode && net.yourRole !== 'spectator' && (serverMatchState === 'PLAYING' || serverMatchState === 'COUNTDOWN')) {
    queuedInputMerge.burstTriggered = queuedInputMerge.burstTriggered || p1Input.burstTriggered;
    queuedInputMerge.dribbleMoveTriggered = queuedInputMerge.dribbleMoveTriggered || p1Input.dribbleMoveTriggered;
    queuedInputMerge.shortPassTriggered = queuedInputMerge.shortPassTriggered || p1Input.shortPassTriggered;
    queuedInputMerge.callTriggered = queuedInputMerge.callTriggered || p1Input.callTriggered;
    queuedInputMerge.slideTriggered = queuedInputMerge.slideTriggered || p1Input.slideTriggered;
    queuedInputMerge.grabThrowTriggered = queuedInputMerge.grabThrowTriggered || p1Input.grabThrowTriggered;
    if (p1Input.skillTriggered) queuedInputMerge.skillTriggered = p1Input.skillTriggered;
    if (p1Input.kickReleaseRatio !== null) {
      queuedInputMerge.kickReleaseRatio = p1Input.kickReleaseRatio;
      queuedInputMerge.lobModifier = p1Input.lobModifier;
    }

    const hasOneShot =
      queuedInputMerge.kickReleaseRatio !== null ||
      queuedInputMerge.shortPassTriggered ||
      queuedInputMerge.grabThrowTriggered ||
      queuedInputMerge.burstTriggered ||
      queuedInputMerge.dribbleMoveTriggered ||
      queuedInputMerge.slideTriggered ||
      queuedInputMerge.callTriggered ||
      Boolean(queuedInputMerge.skillTriggered);

    inputSendAccum += dt;
    if (hasOneShot || inputSendAccum >= INPUT_SEND_INTERVAL) {
      const sendDt = Math.min(0.05, Math.max(dt, inputSendAccum));
      inputSendAccum = 0;

      const needsAim =
        queuedInputMerge.kickReleaseRatio !== null ||
        queuedInputMerge.shortPassTriggered ||
        queuedInputMerge.grabThrowTriggered;

      let aimDir = null;
      if (needsAim) {
        const dir = ball.getCrosshairAimDirection(camCtrl, raycastTargets);
        aimDir = { x: dir.x, y: dir.y, z: dir.z };
      }

      inputSeq += 1;
      pendingInputs.push({
        seq: inputSeq,
        dt: sendDt,
        yaw: camCtrl.yaw,
        moveX: p1Input.moveX,
        moveZ: p1Input.moveZ,
        sprint: p1Input.sprint,
        burstTriggered: queuedInputMerge.burstTriggered,
        dribbleStance: p1Input.dribbleStance,
        dribbleMoveTriggered: queuedInputMerge.dribbleMoveTriggered,
        slideTriggered: queuedInputMerge.slideTriggered,
        kickReleaseRatio: null,
        shortPassTriggered: false,
        grabThrowTriggered: false,
      });
      if (pendingInputs.length > 60) pendingInputs.shift();
      net.sendInput({
        seq: inputSeq,
        yaw: camCtrl.yaw,
        moveX: p1Input.moveX,
        moveZ: p1Input.moveZ,
        sprint: p1Input.sprint,
        burstTriggered: queuedInputMerge.burstTriggered,
        dribbleStance: p1Input.dribbleStance,
        dribbleMoveTriggered: queuedInputMerge.dribbleMoveTriggered,
        kickReleaseRatio: queuedInputMerge.kickReleaseRatio,
        lobModifier: queuedInputMerge.kickReleaseRatio !== null ? queuedInputMerge.lobModifier : p1Input.lobModifier,
        shortPassTriggered: queuedInputMerge.shortPassTriggered,
        callTriggered: queuedInputMerge.callTriggered,
        slideTriggered: queuedInputMerge.slideTriggered,
        grabThrowTriggered: queuedInputMerge.grabThrowTriggered,
        skillTriggered: queuedInputMerge.skillTriggered,
        aimDir,
      });

      queuedInputMerge.burstTriggered = false;
      queuedInputMerge.dribbleMoveTriggered = false;
      queuedInputMerge.shortPassTriggered = false;
      queuedInputMerge.callTriggered = false;
      queuedInputMerge.slideTriggered = false;
      queuedInputMerge.grabThrowTriggered = false;
      queuedInputMerge.skillTriggered = null;
      queuedInputMerge.kickReleaseRatio = null;
      queuedInputMerge.lobModifier = false;
    }
  }

  // Brief client-side slow-motion when an on-target shot nears the goal
  const nearGoalShot =
    !reduceMotion &&
    serverMatchState === 'PLAYING' &&
    snap?.ball?.shot?.active &&
    snap.ball.shot.onTarget &&
    ball.position.z < JUICE.nearGoalSlowMoZ;
  const visDt = nearGoalShot ? dt * JUICE.nearGoalSlowMoScale : dt;

  celebration.update(visDt);
  vfx.update(visDt);

  const curGoals = snap?.goals || 0;
  const curSaves = snap?.saves || 0;
  const curTime = snap?.roundTimeLeft ?? MATCH.roundDurationSeconds;
  const curPassCount = snap?.ball?.passChain?.count || 0;
  const curReqPasses = snap?.requiredPasses ?? PASS_CHAIN.requiredPasses;
  const mins = Math.floor(Math.max(0, Math.ceil(curTime)) / 60);
  const secs = Math.max(0, Math.ceil(curTime)) % 60;
  const timerStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const intensity = Math.max(curGoals / Math.max(1, MATCH.goalsToWin), curTime <= 15 ? 1 : 0);

  updateArena(visDt, {
    intensity,
    goalUnlocked: curPassCount >= curReqPasses,
    celebrating: replay.active,
    goals: curGoals,
    saves: curSaves,
    timerStr,
    banner: replay.active ? 'GOAL!' : snap?.freezeBanner || '',
  });

  if (replay.active && (serverMatchState === 'GOAL_FREEZE' || serverMatchState === 'ROUND_END')) {
    const stillPlaying = replay.update(dt, ball, entities, replayCam);
    ball.updateTrail();
    if (!stillPlaying) {
      ui.setReplayVisible(false);
    }
  } else {
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - dt);
    } else if (snap) {
      if (serverMatchState === 'PLAYING' && myEnt) {
        if (myRole === 'gk') {
          entities.gk.updateHuman(p1Input, camCtrl, ball, raycastTargets, dt);
        } else {
          myEnt.update(p1Input, camCtrl, dt);
        }

        const auth = snap.entities[myRole];
        if (auth && snap.receivedAt !== lastReconciledSnapAt) {
          lastReconciledSnapAt = snap.receivedAt;
          while (pendingInputs.length > 0 && pendingInputs[0].seq <= (auth.lastSeq || 0)) {
            pendingInputs.shift();
          }
          const prevX = myEnt.position.x;
          const prevY = myEnt.position.y;
          const prevZ = myEnt.position.z;

          myEnt.position.set(auth.x, auth.y, auth.z);
          myEnt.velocity.set(auth.vx || 0, myEnt.velocity.y, auth.vz || 0);
          myEnt.mesh.rotation.y = auth.rotY;
          myEnt.stamina = auth.stamina ?? myEnt.stamina;
          myEnt.burstTimer = auth.burstTimer || 0;
          myEnt.dribbleStance = Boolean(auth.dribbleStance);
          if (myRole === 'gk') {
            myEnt.holdingBall = Boolean(auth.holdingBall);
            myEnt.diveTimer = auth.diveTimer || 0;
            myEnt.diveCooldown = auth.diveCooldown || 0;
            myEnt.slideTimer = auth.slideTimer || 0;
          }

          for (let i = 0; i < pendingInputs.length; i++) {
            const pi = pendingInputs[i];
            _replayYaw = pi.yaw;
            if (myRole === 'gk') {
              entities.gk.updateHuman(pi, replayCamCtrl, ball, raycastTargets, pi.dt);
            } else {
              myEnt.update(pi, replayCamCtrl, pi.dt);
            }
          }

          const err = Math.hypot(myEnt.position.x - prevX, myEnt.position.z - prevZ);
          if (err <= 0.04) {
            myEnt.position.set(prevX, prevY, prevZ);
          } else if (err <= 1.8) {
            myEnt.position.x = THREE.MathUtils.lerp(prevX, myEnt.position.x, 0.45);
            myEnt.position.y = THREE.MathUtils.lerp(prevY, myEnt.position.y, 0.55);
            myEnt.position.z = THREE.MathUtils.lerp(prevZ, myEnt.position.z, 0.45);
          }
        }
      } else if (myEnt && snap.entities[myRole]) {
        pendingInputs.length = 0;
        const auth = snap.entities[myRole];
        myEnt.position.set(auth.x, auth.y, auth.z);
        myEnt.mesh.rotation.y = auth.rotY;
      }

      const pair = net.getInterpolatedPair(55);
      if (pair) {
        const { a, b, alpha } = pair;
        for (const role of ['att1', 'att2', 'gk']) {
          const ent = entities[role];
          const sa = a.entities[role];
          const sb = b.entities[role];
          if (!sa || !sb) continue;

          if (role !== myRole) {
            ent.position.set(
              THREE.MathUtils.lerp(sa.x, sb.x, alpha),
              THREE.MathUtils.lerp(sa.y, sb.y, alpha),
              THREE.MathUtils.lerp(sa.z, sb.z, alpha)
            );
            ent.mesh.rotation.y = lerpAngle(sa.rotY, sb.rotY, alpha);
          }

          const speed = Math.hypot(sb.vx || 0, sb.vz || 0);
          let aimYawOffset = 0;
          if (role === myRole && serverMatchState === 'PLAYING') {
            aimYawOffset = camCtrl.yaw - ent.mesh.rotation.y;
            while (aimYawOffset > Math.PI) aimYawOffset -= Math.PI * 2;
            while (aimYawOffset < -Math.PI) aimYawOffset += Math.PI * 2;
          }
          ent.character.updateAnimation(
            speed,
            {
              isSprinting: speed > 9.5 || (sb.burstTimer || 0) > 0,
              isDribbling: Boolean(sb.dribbleStance),
              isSliding: (sb.slideTimer || 0) > 0,
              isDiving: (sb.diveTimer || 0) > 0,
              isLateral: role === 'gk' && Math.abs(sb.vx || 0) > Math.abs(sb.vz || 0) * 1.15 && speed > 0.4,
              isHoldingBall: role === 'gk' && Boolean(sb.holdingBall),
              aimYawOffset,
              chargeRatio: role === myRole && p1Input.kickCharging ? p1Input.kickChargeRatio : 0,
              particlesEnabled: !lowGraphics,
            },
            visDt
          );

          if (role === 'gk') {
            const diving = (sb.diveTimer || 0) > 0;
            const elapsed = sb.diveElapsed || 0;
            const inCatchWindow = diving && elapsed >= KEEPER.catchWindowStart && elapsed <= KEEPER.catchWindowEnd;
            const parryOnly = diving && !inCatchWindow;
            if (diving && elapsed < 0.04) soundFX.playDive();
            entities.gk.setCatchWindowState(inCatchWindow, parryOnly);
            entities.gk.character.setGloveHighlight(inCatchWindow, parryOnly);
          }

          if (ent.callSprite) {
            ent.callSprite.visible = sb.callTimer > 0;
          }
        }

        const ba = a.ball;
        const bb = b.ball;
        ball.setAfterTouchDir(bb.afterTouchDir || 0);
        if (b.entities?.gk?.holdingBall) {
          entities.gk.character.getHandWorldPosition('right', ball.position);
        } else {
          ball.position.set(
            THREE.MathUtils.lerp(ba.x, bb.x, alpha),
            THREE.MathUtils.lerp(ba.y, bb.y, alpha),
            THREE.MathUtils.lerp(ba.z, bb.z, alpha)
          );
        }
        const speedXZ = Math.hypot(bb.vx, bb.vz);
        if (speedXZ > 0.05) {
          _rollAxis.set(bb.vz, 0, -bb.vx).normalize();
          ball.mesh.rotateOnWorldAxis(_rollAxis, (speedXZ * dt) / BALL.radius);
        }
        ball.updateTrail();
      }

      if (serverMatchState === 'PLAYING') {
        replay.record(ball, entities);
      }
    }
  }

  // Camera follow, sprint FOV, charge pullback, footstep dust, & edge speed lines
  if (myEnt) {
    const chargeVal =
      !reduceMotion && p1Input.kickCharging && (myRole !== 'gk' || snap?.entities?.gk?.holdingBall)
        ? p1Input.kickChargeRatio
        : 0;
    camCtrl.update(myEnt.position, visDt, chargeVal);

    const isMoving = Math.abs(p1Input.moveX) > 0.1 || Math.abs(p1Input.moveZ) > 0.1;
    const isBursting = (snap?.entities?.[myRole]?.burstTimer || 0) > 0;
    const isSprinting = serverMatchState === 'PLAYING' && (p1Input.sprint || isBursting) && isMoving;

    camCtrl.updateFov(isSprinting, visDt, chargeVal, isBursting, reduceMotion);
    ui.setSpeedLines(isSprinting && !reduceMotion && !lowGraphics);

    if (isSprinting && !lowGraphics) {
      footstepDustTimer -= dt;
      if (footstepDustTimer <= 0) {
        vfx.spawnDust(myEnt.position, 2);
        footstepDustTimer = 0.09;
      }
    }
  } else if (net.yourRole === 'spectator' && serverMatchState !== 'LOBBY') {
    if (spectatorCamMode === 1) {
      cam.position.lerp(_camRight.set(13.5, 7.5, ball.position.z * 0.4 + 4), Math.min(1, 5 * dt));
    } else if (spectatorCamMode === 2) {
      cam.position.lerp(_camRight.set(ball.position.x * 0.35, 3.2, -19.2), Math.min(1, 5 * dt));
    } else {
      cam.position.lerp(_camRight.set(ball.position.x * 0.65, 5.2, ball.position.z + 9.5), Math.min(1, 5 * dt));
    }
    cam.lookAt(ball.position);
  }

  // Chromatic aberration decay
  if (chromaticAmount > 0.0001) {
    chromaticAmount = Math.max(0, chromaticAmount - JUICE.chromaticDecay * 0.002 * dt);
  }
  renderPipeline.setChromatic(reduceMotion ? 0 : chromaticAmount);

  // Update spatial audio listener & adaptive crowd/music state (zero allocations)
  camCtrl.getRightXZ(_camRight);
  soundFX.setListener(cam.position, _camRight);
  const goalProximity = THREE.MathUtils.clamp((-ball.position.z - 2) / 15, 0, 1);
  const chargeTension = p1Input.kickCharging ? p1Input.kickChargeRatio : 0;
  soundFX.updateState({
    tension: Math.max(goalProximity, chargeTension),
    goals: snap?.goals || 0,
    goalsToWin: MATCH.goalsToWin,
    timeLeft: snap?.roundTimeLeft ?? MATCH.roundDurationSeconds,
    isPlaying: serverMatchState === 'PLAYING',
  });

  const ballSpeed = snap ? Math.hypot(snap.ball.vx, snap.ball.vy, snap.ball.vz) : 0;
  ball.updateVFX(cam.position, ballSpeed, dt);

  // Modifier visuals: Golden Ball & Shrinking/Moving Goal
  if (snap?.modifiers?.golden_ball) {
    ball.mesh.material.color.setHex(0xffd166);
    ball.auraMat.color.setHex(0xffd166);
  } else {
    ball.mesh.material.color.setHex(0xffffff);
    ball.auraMat.color.setHex(0x39ff88);
  }
  if (snap?.activeGoalWidth) {
    activeGoalGroup.scale.x = snap.activeGoalWidth / 7.4;
    activeGoalGroup.position.x = snap.activeGoalOffsetX || 0;
  }

  for (const role of ['att1', 'att2', 'gk']) {
    entities[role].updateNameTag(cam.position, role !== myRole);
    if (entities[role].updatePopups) {
      entities[role].updatePopups(dt);
    }
  }

  // Update glowing beam between the two attackers
  _linkA.set(entities.att1.position.x, entities.att1.position.y + 0.25, entities.att1.position.z);
  _linkB.set(entities.att2.position.x, entities.att2.position.y + 0.25, entities.att2.position.z);
  _linkDir.subVectors(_linkB, _linkA);
  const linkDist = _linkDir.length();
  if (linkDist > 0.05) {
    attackerLinkLine.visible = true;
    attackerLinkLine.position.copy(_linkA).addScaledVector(_linkDir, 0.5);
    attackerLinkLine.scale.set(1, linkDist, 1);
    attackerLinkLine.quaternion.setFromUnitVectors(_upVec, _linkDir.divideScalar(linkDist));
  } else {
    attackerLinkLine.visible = false;
  }

  if (linkPulseTimer > 0) {
    linkPulseTimer = Math.max(0, linkPulseTimer - dt);
    linkMat.color.setHex(0x39ff88);
    linkMat.opacity = 0.95;
  } else {
    linkMat.color.setHex(COLORS.accentCyan);
    linkMat.opacity = 0.32;
  }

  if (debugEnabled && myEnt) {
    debugRadiusRing.position.set(myEnt.position.x, 0.03, myEnt.position.z);
    if (typeof myEnt.character?.getFootWorldPosition === 'function') {
      myEnt.character.getFootWorldPosition('right', _debugFootPos);
      debugFootMarker.position.copy(_debugFootPos);
      debugFootMarker.visible = true;
    } else {
      debugFootMarker.visible = false;
    }
    const targetRole =
      snap?.ball?.intendedReceiverRole && entities[snap.ball.intendedReceiverRole]
        ? snap.ball.intendedReceiverRole
        : myRole === 'att1'
        ? 'att2'
        : myRole === 'att2'
        ? 'att1'
        : null;
    if (targetRole && entities[targetRole]) {
      const targetEnt = entities[targetRole];
      debugPassPositions[0] = myEnt.position.x;
      debugPassPositions[1] = myEnt.position.y + 0.25;
      debugPassPositions[2] = myEnt.position.z;
      debugPassPositions[3] = targetEnt.position.x;
      debugPassPositions[4] = targetEnt.position.y + 0.25;
      debugPassPositions[5] = targetEnt.position.z;
      debugPassGeo.attributes.position.needsUpdate = true;
      debugPassLine.visible = true;
    } else {
      debugPassLine.visible = false;
    }
  }

  if (snap && snap.entities[myRole]) {
    const auth = snap.entities[myRole];
    const barRatio =
      myRole === 'gk'
        ? 1 - auth.diveCooldown / KEEPER.diveCooldown
        : auth.stamina / PLAYER.maxStamina;
    ui.updateStamina(barRatio);
  }

  ui.updatePower(
    p1Input.kickCharging && (myRole !== 'gk' || (snap?.entities?.gk?.holdingBall ?? false)),
    p1Input.kickChargeRatio,
    myRole !== 'gk' && p1Input.lobModifier
  );

  if (tutorial.active && serverMatchState === 'PLAYING') {
    tutorial.update(p1Input, myRole, lastSnapshotEvents, dt);
    ui.updateTutorial(tutorial.getCurrentStep());
  }
  lastSnapshotEvents = [];

  // Render (with soft bloom unless low graphics is enabled)
  const activeCam =
    serverMatchState === 'LOBBY'
      ? menuCam
      : replay.active && (serverMatchState === 'GOAL_FREEZE' || serverMatchState === 'ROUND_END')
      ? replayCam
      : cam;
  if (activeCam === menuCam) {
    menuFlyAngle += dt * 0.22;
    menuCam.position.set(Math.cos(menuFlyAngle) * 19, 8.2, Math.sin(menuFlyAngle) * 21);
    menuCam.lookAt(0, 1.0, -4);
  }
  renderPipeline.render(activeCam, dt);
}

export function cleanupGame() {
  if (cleanedUp) return;
  cleanedUp = true;

  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  clearReconnectTimer();

  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('keydown', onDebugToggleKeyDown);
  window.removeEventListener('keydown', onGlobalKeyDown);
  window.removeEventListener('resize', onResize);
  window.removeEventListener('beforeunload', cleanupGame);

  inputManager.dispose();
  camCtrl.dispose();
  timer.dispose?.();
  net.dispose();
  soundFX.dispose();
  ui.dispose();

  entities.att1.dispose();
  entities.att2.dispose();
  entities.gk.dispose();
  ball.dispose();
  vfx.dispose();
  celebration.dispose();
  disposeArena();

  linkGeo.dispose();
  linkMat.dispose();
  scene.remove(attackerLinkLine);

  debugRadiusRing.geometry.dispose();
  debugRadiusRing.material.dispose();
  debugPassGeo.dispose();
  debugPassLine.material.dispose();
  debugFootMarker.geometry.dispose();
  debugFootMarker.material.dispose();
  scene.remove(debugGroup);

  renderPipeline.dispose();
}

window.addEventListener('beforeunload', cleanupGame);
if (typeof window !== 'undefined') {
  window.__rematchCleanup = cleanupGame;
}

const urlRoom = new URLSearchParams(window.location.search).get('room');
if (urlRoom) {
  ui.switchToFriendsTab();
  net.joinRoom(urlRoom.toUpperCase(), null, ui.getPlayerName()).catch((err) => {
    ui.setError(err.message);
  });
} else if (tutorial.shouldAutoStart()) {
  tutorial.start();
  ui.updateTutorial(tutorial.getCurrentStep());
  net.startSolo({ difficulty: 'rookie', drill: null, preferredRole: 'att1' });
  ui.hideOverlay();
}

animate();
