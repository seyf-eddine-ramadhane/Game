export const ARENA = {
  width: 26, // Short side (X: -13 to +13)
  depth: 34, // Long side (Z: -17 to +17)
  halfWidth: 13,
  halfDepth: 17,
  boardHeight: 1.35,
  glassHeight: 3.4,
  wallTotalHeight: 4.75,
};

export const GOAL = {
  width: 7.4,
  height: 2.5,
  depth: 2.2,
  postRadius: 0.09,
  zLine: -17,
  resetDelayMs: 1500,
};

export const GOAL_ZONE = {
  centerX: 0,
  centerZ: -17,
  radius: 5.5,
  tintColor: 0x2ef2d0,
  tintOpacity: 0.14,
  lineColor: 0xd9fff8,
};

export const SHOT = {
  minPowerThreshold: 0.35, // Kick charge ratio above this counts as a shot
  minBallSpeed: 13.5, // Or ball speed above this counts as a shot
};

export const PLAYER = {
  radius: 0.42,
  bodyHeight: 0.95, // Cylinder section; total height = bodyHeight + 2 * radius
  walkSpeed: 8.0,
  sprintSpeed: 12.2,
  burstSpeed: 16.8,
  dribbleStanceSpeed: 5.6,
  acceleration: 38.0,
  damping: 13.5,
  turnSpeed: 13.5,
  doubleTapWindowMs: 280,
  burstDuration: 0.42,
  maxStamina: 100,
  sprintStaminaDrain: 17.0,
  burstStaminaCost: 26.0,
  staminaRegen: 23.0,
  dribbleMoveCooldown: 0.45,
  dribbleMoveRange: 1.75,
  dribbleMoveSpeed: 11.4,
  dribbleMoveLift: 1.4,
  dribbleStanceRange: 1.35,
  dribbleStanceHoldDist: 0.86,
  dribbleStancePull: 16.0,
  skillCooldown: 1.1,
  p1Spawn: { x: -3.0, y: 0, z: 8.0 },
  p2Spawn: { x: 3.0, y: 0, z: 8.0 },
};

export const BALL = {
  radius: 0.26,
  gravity: 22.0,
  groundFriction: 0.986,
  airDrag: 0.997,
  wallRestitution: 0.78,
  postRestitution: 0.82,
  groundRestitution: 0.58,
  bodyNudgeFactor: 1.05,
  kickRange: 1.75,
  maxChargeTime: 0.75, // Seconds to reach 100% power
  quickTapThreshold: 0.14, // Below this ratio = ground pass
  minKickSpeed: 12.5,
  maxKickSpeed: 28.0,
  minKickLift: 0.4,
  maxKickLift: 6.8,
  lobSpeedScale: 0.84,
  lobMinLift: 8.5,
  lobMaxLift: 13.8,
  shortPassSpeed: 11.2,
  shortPassLift: 0.35,
  raycastMaxDist: 65.0,
  debugKickSpeed: 23.0,
  debugKickLift: 7.2,
  afterTouchDuration: 0.9, // Seconds after kick where A/D (or stick) bends the shot
  afterTouchAccel: 18.5, // Sideways acceleration (m/s^2) relative to camera
  spawnPosition: { x: 0, y: 0.76, z: 0 },
};

export const CALL_MARKER = {
  duration: 2.2,
  heightOffset: 2.35,
  bobSpeed: 5.5,
  bobAmount: 0.14,
};

export const KEEPER = {
  radius: 0.44,
  bodyHeight: 0.98,
  spawn: { x: 0, y: 0, z: -15.6 },
  moveSpeed: 7.4,
  acceleration: 34.0,
  damping: 14.0,
  diveSpeed: 13.5,
  diveLift: 3.4,
  diveDuration: 0.48,
  diveCooldown: 1.15,
  catchWindowStart: 0.05, // Seconds into dive where catch is possible
  catchWindowEnd: 0.28,
  parrySpeedMin: 9.0,
  parryRestitution: 0.72,
  slideSpeed: 13.0,
  slideDuration: 0.42,
  slideCooldown: 0.9,
  slideBlockRadius: 0.95,
  grabRange: 1.65,
  throwSpeed: 15.5,
  throwLift: 4.5,
  kickSpeed: 24.0,
  kickLift: 7.5,
  botMoveSpeed: 5.4,
  botReactionDelay: 0.24,
  botShotSpeedThreshold: 5.0,
  botHoldReleaseDelay: 0.85,
};

export const MATCH = {
  roundDurationSeconds: 90,
  goalsToWin: 5,
  countdownSeconds: 3,
  saveFreezeSeconds: 1.5,
  goalFreezeSeconds: 3.2,
  replayDurationSeconds: 3.5,
  replaySlowMo: 0.65,
  ballInFrontOffsetZ: -1.15,
};

export const PASS_CHAIN = {
  requiredPasses: 1, // Minimum completed passes between attackers before a goal counts
  idleResetSeconds: 6.0, // Ball idle time before pass chain resets to 0
  idleSpeedThreshold: 0.35,
  noGoalFreezeSeconds: 1.5,
  comboEnabled: false, // Teamwork challenge: bonus point for 3+ pass chain
  comboMinPasses: 3,
  comboBonusPoints: 1,
};

export const FEEL = {
  hitStopDuration: 0.05,
  hitStopPowerThreshold: 0.55,
  shotShakeIntensity: 0.16,
  goalShakeIntensity: 0.34,
  postShakeIntensity: 0.2,
  trailLength: 22,
};

export const QUICK_CHAT = {
  Digit1: 'We got this!',
  Digit2: 'Good job!',
  Digit3: 'Sorry!',
  Digit4: 'Thanks!',
};

export const AUDIO = {
  storageKey: 'rematch_box_audio_v1',
  defaultMaster: 0.85,
  defaultSfx: 0.9,
  defaultCrowd: 0.45,
  defaultMusic: 0.38,
  spatialDistFactor: 0.045,
  minSpatialGain: 0.18,
  musicBpm: 126,
  duckLevel: 0.28,
  duckDuration: 2.2,
  lastSecondsUrgency: 15,
};

export const JUICE = {
  prefsStorageKey: 'rematch_box_feel_v1',
  chargePullback: 0.55,
  chargeFovBonus: 6.0,
  chargeSnapOffset: 0.35,
  shockwaveDuration: 0.3,
  sparkCount: 16,
  dustCount: 12,
  ballSquashAmount: 0.3,
  ballSquashRecover: 14.0,
  nearGoalSlowMoScale: 0.72,
  nearGoalSlowMoZ: -9.5,
  vignetteStrength: 0.38,
  chromaticMax: 0.0055,
  chromaticDecay: 4.5,
  glassRippleDuration: 0.36,
};

export const BOT_DIFFICULTIES = {
  rookie: {
    label: 'Rookie',
    speedScale: 0.78,
    reactionDelay: 0.38,
    aimError: 1.35,
    passCooldown: 1.8,
    gkOffLineDist: 0.6,
    gkParryChance: 0.65,
  },
  pro: {
    label: 'Pro',
    speedScale: 1.0,
    reactionDelay: 0.22,
    aimError: 0.55,
    passCooldown: 1.25,
    gkOffLineDist: 2.2,
    gkParryChance: 0.4,
  },
  legend: {
    label: 'Legend',
    speedScale: 1.12,
    reactionDelay: 0.13,
    aimError: 0.2,
    passCooldown: 0.9,
    gkOffLineDist: 3.4,
    gkParryChance: 0.25,
  },
};

export const TUTORIAL = {
  storageKey: 'rematch_box_tutorial_done_v1',
};

export const COSMETICS = {
  kitPatterns: ['solid', 'stripes', 'sash', 'hoops', 'chevron', 'split'],
  headStyles: ['spiky', 'helmet', 'mohawk', 'headband'],
  bootGlows: [0x45ffdf, 0xff4df0, 0xffd166],
};

export const RIG = {
  strideLength: 1.55, // Meters per full 2-step stride cycle
  attackerScale: 1.0, // ~1.75m
  keeperScale: 1.04,  // ~1.82m
  maxForwardLean: 0.28,
  decelBackwardLean: 0.14,
  turnBankMax: 0.26,
  blendSpeed: 16.0,
};

export const POSSESSION = {
  controlRadius: 1.25,
  maxBallHeight: 0.62, // Below knee height
  maxRelSpeed: 11.5,
  baseOffset: 0.62,
  sprintOffset: 1.12,
  maxDistance: 1.3,
  touchIntervalRad: Math.PI, // 1 touch per step (~2 per full stride)
  springStrength: 16.0,
  reacquireLockout: 0.25,
};

export const PASSING = {
  coneAngleDeg: 42,
  maxRange: 26.0,
  minSpeed: 7.5,
  maxSpeed: 19.5,
  arrivalSpeed: 3.2,
  lobFlightTimeMin: 0.55,
  lobFlightTimeMax: 1.0,
  receiverTagExpiryMargin: 0.45,
};

export const TIMINGS = {
  passContactDelay: 0.075,
  shotContactDelay: 0.115,
  lobContactDelay: 0.095,
  kickReachMargin: 0.35,
};

export const DEFAULT_KEYBINDS = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  dribbleStance: 'ControlLeft',
  dribbleOrDive: 'Space',
  lob: 'KeyF',
  slide: 'KeyE',
  grabThrow: 'KeyV',
  snapBall: 'KeyR',
  roleSwap: 'Tab',
  skillStepover: 'KeyQ',
  skillRoulette: 'KeyC',
  skillNutmeg: 'KeyX',
};

export const GAME_MODES = {
  classic: { label: 'Classic', duration: 90, goalsToWin: 5, timePerGoal: 0 },
  survival: { label: 'Survival', duration: 45, goalsToWin: 99, timePerGoal: 18 },
  time_attack: { label: 'Time Attack', duration: 120, goalsToWin: 99, timePerGoal: 0 },
  skills: { label: 'Skills Challenge', duration: 90, goalsToWin: 8, timePerGoal: 0 },
};

export const MODIFIERS = {
  golden_ball: 'Golden Ball (2x)',
  shrinking_goal: 'Shrinking Goal',
  moving_goal: 'Moving Goal',
  low_gravity: 'Low Gravity',
  fast_ball: 'Fast Ball',
};

export const CAMERA = {
  fov: 88, // Wide third-person FOV (85-95)
  sprintFovBonus: 8,
  fovLerpSpeed: 7.5,
  distance: 4.15,
  shoulderOffset: 0.72,
  pivotHeight: 1.32, // Low behind shoulder so horizon is visible
  defaultPitch: 0.12,
  sensitivity: 0.0022,
  gamepadLookSpeed: 2.5, // Radians per second at full stick deflection
  minPitch: -0.22,
  maxPitch: 1.05,
  smoothFollow: 14.0,
};

export const GAMEPAD = {
  moveDeadzone: 0.16,
  lookDeadzone: 0.14,
  triggerThreshold: 0.35,
};

export const COLORS = {
  skyTop: 0x0b0d24,
  pitchDark: 0x161438,
  pitchLight: 0x1f1c4d,
  pitchLine: 0xf7fbff,
  accentCyan: 0x2ef2d0,
  accentOrange: 0xff7b3d,
  boardBase: 0x13172e,
  boardTrim: 0x2ef2d0,
  glassTint: 0x9be8ff,
  goalFrame: 0xf8fbff,
  p1Body: 0x2ef2d0,
  p2Body: 0xff7b3d,
  gkBody: 0xfbbf24,
  playerAccent: 0x0e1828,
  shoeGlow: 0x45ffdf,
};

export const VISUALS = {
  defaultTheme: 'volcano', // 'volcano' | 'forest' | 'space'
  bloomStrength: 0.48,
  bloomRadius: 0.55,
  bloomThreshold: 0.72,
  fogDensity: 0.011,
  nameTagBaseScale: 1.45,
  nameTagMinScale: 0.55,
  nameTagMaxScale: 1.55,
  nameTagDistFactor: 0.045,
};

export const BALL_VFX = {
  markerColor: 0x39ff88,
  markerHeightOffset: 0.62,
  streakMinSpeed: 10.5,
  streakMaxSpeed: 28.0,
  streakLength: 26,
  flashDuration: 0.22,
  bicycleMinHeight: 0.85,
};

export const CELEBRATION = {
  particleCount: 70,
  beamCount: 6,
  crystalCount: 10,
  crystalMaxHeight: 4.8,
  netGlowIntensity: 2.2,
  replayPushInDist: 5.5,
};


export const GRAPHICS_PRESETS = {
  low: {
    pixelRatio: 1.0,
    shadows: false,
    shadowMapSize: 512,
    bloom: false,
    bloomStrength: 0,
    fog: false,
    particles: false,
  },
  medium: {
    pixelRatio: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    bloom: true,
    bloomStrength: 0.34,
    fog: true,
    particles: true,
  },
  high: {
    pixelRatio: 1.75,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    bloomStrength: 0.48,
    fog: true,
    particles: true,
  },
  ultra: {
    pixelRatio: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    bloomStrength: 0.52,
    fog: true,
    particles: true,
  },
};

export const NETWORK = {
  inputSendHz: 60, // Cap client->server input rate (well under 90 msg/s server limit)
};

export const SKILL_REWARDS = {
  perfectPassMinDist: 5.5,
  perfectPassCooldown: 2.5,
  perfectShotMinPower: 0.72,
  perfectShotCornerRatio: 0.25,
  nearMissMaxMarginX: 1.25,
  nearMissMaxY: 3.5,
};
