import { soundFX } from './audio.js';
import { COSMETICS, DEFAULT_KEYBINDS, GAME_MODES, JUICE, MODIFIERS } from './config.js';

const ROLE_LABELS = {
  att1: 'Attacker 1 (Teal)',
  att2: 'Attacker 2 (Orange)',
  gk: 'Goalkeeper (Gold)',
};

const KIT_COLORS = {
  att1: '#2ef2d0',
  att2: '#ff7b3d',
  gk: '#fbbf24',
};

const PREFS_KEY = 'rematch_box_ui_prefs_v1';
const NAME_KEY = 'rematch_box_player_name_v1';
const BINDS_KEY = 'rematch_box_keybinds_v1';

export function createUI(container) {
  const speedLinesOverlay = document.createElement('div');
  speedLinesOverlay.className = 'speed-lines-overlay';

  const impactFlash = document.createElement('div');
  impactFlash.className = 'impact-flash';

  const reticle = document.createElement('div');
  reticle.className = 'reticle center';

  const powerWrap = document.createElement('div');
  powerWrap.className = 'power-bar-wrap center';
  powerWrap.innerHTML = `
    <div class="power-bar-track"><div class="power-bar-fill" id="power-fill"></div></div>
    <div class="power-bar-label" id="power-label">POWER</div>
  `;

  const roomBadge = document.createElement('div');
  roomBadge.className = 'room-badge';
  roomBadge.textContent = 'OFFLINE';

  const roleBadge = document.createElement('div');
  roleBadge.className = 'role-badge';
  roleBadge.textContent = 'ROLE: —';

  const hudTop = document.createElement('div');
  hudTop.className = 'hud-top';
  hudTop.innerHTML = `
    <span>Team</span>
    <span class="hud-score" id="score-value">0</span>
    <span class="hud-timer" id="timer-value">01:30</span>
    <span class="hud-saves" id="saves-value">0</span>
    <span>Saves</span>
    <span class="ping-badge" id="ping-value"></span>
  `;

  const passChainPill = document.createElement('div');
  passChainPill.className = 'pass-chain-pill';
  passChainPill.textContent = 'Passes: 0 / 1 • PASS FIRST';

  const replayBadge = document.createElement('div');
  replayBadge.className = 'replay-badge';
  replayBadge.textContent = '● GOAL REPLAY (Click / Space to Skip)';

  const countdownBanner = document.createElement('div');
  countdownBanner.className = 'countdown-banner';

  const calloutToast = document.createElement('div');
  calloutToast.className = 'callout-toast';
  let calloutTimer = null;

  const chatFeed = document.createElement('div');
  chatFeed.className = 'quick-chat-feed';

  const tutorialCard = document.createElement('div');
  tutorialCard.className = 'tutorial-card';
  tutorialCard.innerHTML = `
    <div class="tutorial-title" id="tut-title"></div>
    <div class="tutorial-desc" id="tut-desc"></div>
    <button type="button" class="tutorial-skip" id="btn-skip-tut">Skip Tutorial (Backspace)</button>
  `;

  const statsHud = document.createElement('div');
  statsHud.className = 'stats-hud';

  const debugOverlay = document.createElement('div');
  debugOverlay.className = 'debug-overlay';
  debugOverlay.innerHTML = `
    <div>Shot: <strong id="dbg-shot">NO</strong></div>
    <div>On Target: <strong id="dbg-target">NO</strong></div>
    <div>Save: <strong id="dbg-save">NO</strong></div>
    <div id="dbg-zone">Zone: (0, -17) R=5.5m</div>
    <div id="dbg-perf">FPS: 60 | Calls: 0 | Tris: 0</div>
  `;

  const circumference = 2 * Math.PI * 24;
  const p1Hud = document.createElement('div');
  p1Hud.className = 'player-hud p1';
  p1Hud.innerHTML = `
    <div class="stamina-ring-wrap">
      <svg width="58" height="58" viewBox="0 0 58 58">
        <circle cx="29" cy="29" r="24" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="5" />
        <circle id="stamina-ring" cx="29" cy="29" r="24" fill="none" stroke="#2ef2d0" stroke-width="5"
          stroke-dasharray="${circumference}" stroke-dashoffset="0" stroke-linecap="round" />
      </svg>
      <div class="stamina-ring-label" id="bar-label">100%</div>
    </div>
    <div class="hud-controls" id="controls-hint"></div>
  `;

  const goalBanner = document.createElement('div');
  goalBanner.className = 'goal-banner';
  goalBanner.textContent = 'GOAL!';

  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="overlay-card" id="overlay-card">
      <div class="overlay-tag" id="overlay-tag">3P Co-op Arena Football</div>
      <div class="overlay-title" id="overlay-title">REMATCH BOX</div>
      <p class="overlay-desc" id="overlay-desc">Pass to your teammate before scoring. A save swaps shooter &amp; keeper!</p>

      <div class="lobby-error" id="lobby-error"></div>

      <div class="solo-row" id="resume-panel" style="display: none; justify-content: center; margin-bottom: 10px;">
        <button type="button" class="ui-btn" id="btn-resume">Resume Match</button>
      </div>
      <div class="solo-row" id="reconnect-panel" style="display: none; flex-direction: column; align-items: center; gap: 10px; margin-bottom: 10px;">
        <div id="reconnect-status" style="font-size: 13px; color: #fbbf24;">Reconnecting to match...</div>
        <div class="solo-row" style="justify-content: center;">
          <button type="button" class="ui-btn" id="btn-retry-reconnect" style="display: none;">Retry</button>
          <button type="button" class="ui-btn secondary" id="btn-return-lobby">Return to Lobby</button>
        </div>
      </div>

      <div class="menu-nav-tabs" id="menu-tabs">
        <button type="button" class="pref-btn active" data-tab="play">Play</button>
        <button type="button" class="pref-btn" data-tab="friends">Play with Friends</button>
        <button type="button" class="pref-btn" data-tab="settings">Settings</button>
      </div>

      <!-- TAB: PLAY (SOLO / TUTORIAL) -->
      <div id="tab-play">
        <input type="text" maxlength="16" class="name-input" id="player-name-input" placeholder="Your Player Name" />
        <div id="prog-summary" style="font-size:11px; color:#94a3b8; margin-bottom:8px;"></div>
        <div class="solo-section" id="solo-panel">
          <div class="solo-row">
            <button type="button" class="pref-btn active" data-mode="classic">Classic</button>
            <button type="button" class="pref-btn" data-mode="survival">Survival</button>
            <button type="button" class="pref-btn" data-mode="time_attack">Time Attack</button>
            <button type="button" class="pref-btn" data-mode="skills">Skills</button>
          </div>
          <div class="solo-row">
            <button type="button" class="pref-btn" data-diff="rookie">Rookie</button>
            <button type="button" class="pref-btn active" data-diff="pro">Pro</button>
            <button type="button" class="pref-btn" data-diff="legend">Legend</button>
          </div>
          <div class="solo-row">
            <button type="button" class="pref-btn active" data-drill="">Full Match</button>
            <button type="button" class="pref-btn" data-drill="shooting">Shooting</button>
            <button type="button" class="pref-btn" data-drill="passing">Passing</button>
            <button type="button" class="pref-btn" data-drill="keeper">Keeper Saves</button>
          </div>
          <div class="solo-row" id="modifiers-row">
            <button type="button" class="pref-btn" data-mod="golden_ball">Golden Ball</button>
            <button type="button" class="pref-btn" data-mod="shrinking_goal">Shrinking Goal</button>
            <button type="button" class="pref-btn" data-mod="moving_goal">Moving Goal</button>
            <button type="button" class="pref-btn" data-mod="low_gravity">Low Gravity</button>
            <button type="button" class="pref-btn" data-mod="fast_ball">Fast Ball</button>
          </div>
          <div class="solo-row">
            <button type="button" class="ui-btn" id="btn-solo">Play Solo</button>
            <button type="button" class="ui-btn secondary" id="btn-tutorial">Tutorial</button>
          </div>
        </div>
      </div>

      <!-- TAB: PLAY WITH FRIENDS (ONLINE LOBBY) -->
      <div id="tab-friends" style="display: none;">
        <div class="lobby-actions" id="connect-panel">
          <button type="button" class="ui-btn" id="btn-create">Create Room</button>
          <div class="join-row">
            <input type="text" maxlength="4" class="room-input" id="room-code-input" placeholder="CODE" />
            <button type="button" class="ui-btn secondary" id="btn-join">Join</button>
            <button type="button" class="ui-btn secondary" id="btn-spectate">Spectate</button>
          </div>
        </div>

        <div id="room-panel" style="display: none;">
          <div class="roster-grid" id="roster-grid">
            <div class="roster-slot" data-role="att1">
              <div class="kit-swatch" style="background:${KIT_COLORS.att1}"></div>
              <div class="roster-role">Attacker 1</div>
              <div class="roster-status" id="slot-att1">Bot</div>
              <div class="ready-pill" id="ready-att1">Ready</div>
            </div>
            <div class="roster-slot" data-role="att2">
              <div class="kit-swatch" style="background:${KIT_COLORS.att2}"></div>
              <div class="roster-role">Attacker 2</div>
              <div class="roster-status" id="slot-att2">Bot</div>
              <div class="ready-pill" id="ready-att2">Ready</div>
            </div>
            <div class="roster-slot" data-role="gk">
              <div class="kit-swatch" style="background:${KIT_COLORS.gk}"></div>
              <div class="roster-role">Goalkeeper</div>
              <div class="roster-status" id="slot-gk">Bot</div>
              <div class="ready-pill" id="ready-gk">Ready</div>
            </div>
          </div>
          <div class="solo-row">
            <button type="button" class="ui-btn secondary" id="btn-ready">Ready</button>
            <button type="button" class="ui-btn secondary" id="btn-copy-link">Copy Link</button>
            <button type="button" class="ui-btn secondary" id="btn-swap-role">Swap Role</button>
            <button type="button" class="ui-btn" id="btn-start">Start Match</button>
          </div>
        </div>
      </div>

      <!-- TAB: SETTINGS -->
      <div id="tab-settings" style="display: none;">
        <div class="visual-prefs">
          <div class="theme-row">
            <button type="button" class="pref-btn active" data-theme="volcano">Volcano</button>
            <button type="button" class="pref-btn" data-theme="forest">Frozen Forest</button>
            <button type="button" class="pref-btn" data-theme="space">Space Nebula</button>
          </div>
          <div class="solo-row">
            <button type="button" class="pref-btn" data-quality="low">Low</button>
            <button type="button" class="pref-btn" data-quality="medium">Medium</button>
            <button type="button" class="pref-btn active" data-quality="high">High</button>
          </div>
          <div class="toggles-row">
            <label class="low-gfx-label"><input type="checkbox" id="chk-low-gfx" /><span>Low Graphics</span></label>
            <label class="low-gfx-label"><input type="checkbox" id="chk-shake" checked /><span>Screen Shake</span></label>
            <label class="low-gfx-label"><input type="checkbox" id="chk-reduce-motion" /><span>Reduce Motion</span></label>
            <label class="low-gfx-label"><input type="checkbox" id="chk-invert-y" /><span>Invert Y</span></label>
            <label class="low-gfx-label"><input type="checkbox" id="chk-colorblind" /><span>Colorblind</span></label>
            <label class="low-gfx-label"><input type="checkbox" id="chk-large-hud" /><span>Larger HUD</span></label>
          </div>
        </div>

        <div class="audio-prefs">
          <div class="audio-header">
            <span>Audio &amp; Camera</span>
            <button type="button" class="mute-btn" id="btn-mute">Mute</button>
          </div>
          <div class="audio-row"><span>Master</span><input type="range" min="0" max="100" id="vol-master" /><span id="val-master">85%</span></div>
          <div class="audio-row"><span>SFX</span><input type="range" min="0" max="100" id="vol-sfx" /><span id="val-sfx">90%</span></div>
          <div class="audio-row"><span>Crowd</span><input type="range" min="0" max="100" id="vol-crowd" /><span id="val-crowd">45%</span></div>
          <div class="audio-row"><span>Music</span><input type="range" min="0" max="100" id="vol-music" /><span id="val-music">38%</span></div>
          <div class="audio-row"><span>Sens</span><input type="range" min="30" max="250" id="cam-sens" /><span id="val-sens">1.0x</span></div>
        </div>

        <div class="solo-row" id="cosmetic-row" style="margin-top:8px; flex-wrap:wrap; gap:6px;">
          <button type="button" class="pref-btn" id="btn-cos-kit">Kit: stripes</button>
          <button type="button" class="pref-btn" id="btn-cos-head">Head: spiky</button>
          <button type="button" class="pref-btn" id="btn-cos-boot">Boot Glow</button>
        </div>

        <div class="keybind-grid" id="keybind-grid"></div>
      </div>

      <!-- ROUND RESULTS -->
      <div class="round-stats" id="round-stats" style="display: none;">
        <div class="team-summary-row" id="team-summary">
          <div><div class="team-summary-val" id="sum-goals">0</div><div>Team</div></div>
          <div><div class="team-summary-val" id="sum-saves">0</div><div>Saves</div></div>
          <div><div class="team-summary-val" id="sum-passes">0</div><div>Passes</div></div>
          <div><div class="team-summary-val" id="sum-chain">0</div><div>Best Chain</div></div>
        </div>
        <div class="mvp-banner" id="mvp-banner" style="display: none;"></div>
        <table class="results-table">
          <thead><tr><th>Player</th><th>Role</th><th>G</th><th>S</th><th>A</th></tr></thead>
          <tbody id="results-tbody"></tbody>
        </table>
        <div class="goal-timeline" id="goal-timeline" style="display: none;"></div>
        <button type="button" class="ui-btn" id="btn-rematch">REMATCH</button>
      </div>
    </div>
  `;

  container.append(
    speedLinesOverlay,
    impactFlash,
    reticle,
    powerWrap,
    roomBadge,
    roleBadge,
    statsHud,
    debugOverlay,
    hudTop,
    passChainPill,
    replayBadge,
    countdownBanner,
    calloutToast,
    tutorialCard,
    chatFeed,
    p1Hud,
    goalBanner,
    overlay
  );

  const scoreEl = hudTop.querySelector('#score-value');
  const savesEl = hudTop.querySelector('#saves-value');
  const timerEl = hudTop.querySelector('#timer-value');
  const pingEl = hudTop.querySelector('#ping-value');
  const barLabelEl = p1Hud.querySelector('#bar-label');
  const staminaRing = p1Hud.querySelector('#stamina-ring');
  const controlsHintEl = p1Hud.querySelector('#controls-hint');
  const powerFill = powerWrap.querySelector('#power-fill');
  const powerLabel = powerWrap.querySelector('#power-label');

  const overlayTag = overlay.querySelector('#overlay-tag');
  const overlayTitle = overlay.querySelector('#overlay-title');
  const overlayDesc = overlay.querySelector('#overlay-desc');
  const lobbyError = overlay.querySelector('#lobby-error');
  const roundStats = overlay.querySelector('#round-stats');
  const sumGoals = overlay.querySelector('#sum-goals');
  const sumSaves = overlay.querySelector('#sum-saves');
  const sumPasses = overlay.querySelector('#sum-passes');
  const sumChain = overlay.querySelector('#sum-chain');
  const resultsTbody = overlay.querySelector('#results-tbody');
  const mvpBanner = overlay.querySelector('#mvp-banner');
  const goalTimelineEl = overlay.querySelector('#goal-timeline');
  const btnRematch = overlay.querySelector('#btn-rematch');

  const tabBtns = overlay.querySelectorAll('.pref-btn[data-tab]');
  const tabPanels = {
    play: overlay.querySelector('#tab-play'),
    friends: overlay.querySelector('#tab-friends'),
    settings: overlay.querySelector('#tab-settings'),
  };

  const nameInput = overlay.querySelector('#player-name-input');
  const progSummary = overlay.querySelector('#prog-summary');
  const modeBtns = overlay.querySelectorAll('.pref-btn[data-mode]');
  const modBtns = overlay.querySelectorAll('.pref-btn[data-mod]');
  const connectPanel = overlay.querySelector('#connect-panel');
  const roomPanel = overlay.querySelector('#room-panel');
  const btnSolo = overlay.querySelector('#btn-solo');
  const btnTutorial = overlay.querySelector('#btn-tutorial');
  const diffBtns = overlay.querySelectorAll('.pref-btn[data-diff]');
  const drillBtns = overlay.querySelectorAll('.pref-btn[data-drill]');
  const tutTitle = tutorialCard.querySelector('#tut-title');
  const tutDesc = tutorialCard.querySelector('#tut-desc');
  const btnSkipTut = tutorialCard.querySelector('#btn-skip-tut');

  const btnCreate = overlay.querySelector('#btn-create');
  const btnJoin = overlay.querySelector('#btn-join');
  const btnSpectate = overlay.querySelector('#btn-spectate');
  const btnCosKit = overlay.querySelector('#btn-cos-kit');
  const btnCosHead = overlay.querySelector('#btn-cos-head');
  const btnCosBoot = overlay.querySelector('#btn-cos-boot');
  const roomInput = overlay.querySelector('#room-code-input');
  const btnReady = overlay.querySelector('#btn-ready');
  const btnCopyLink = overlay.querySelector('#btn-copy-link');
  const btnSwapRole = overlay.querySelector('#btn-swap-role');
  const btnStart = overlay.querySelector('#btn-start');
  const resumePanel = overlay.querySelector('#resume-panel');
  const btnResume = overlay.querySelector('#btn-resume');
  const reconnectPanel = overlay.querySelector('#reconnect-panel');
  const reconnectStatusEl = overlay.querySelector('#reconnect-status');
  const btnRetryReconnect = overlay.querySelector('#btn-retry-reconnect');
  const btnReturnLobby = overlay.querySelector('#btn-return-lobby');
  const slotEls = overlay.querySelectorAll('.roster-slot');

  const themeBtns = overlay.querySelectorAll('.pref-btn[data-theme]');
  const qualityBtns = overlay.querySelectorAll('.pref-btn[data-quality]');
  const chkLowGfx = overlay.querySelector('#chk-low-gfx');
  const chkShake = overlay.querySelector('#chk-shake');
  const chkReduceMotion = overlay.querySelector('#chk-reduce-motion');
  const chkInvertY = overlay.querySelector('#chk-invert-y');
  const chkColorblind = overlay.querySelector('#chk-colorblind');
  const chkLargeHud = overlay.querySelector('#chk-large-hud');
  const camSensSlider = overlay.querySelector('#cam-sens');
  const valSens = overlay.querySelector('#val-sens');
  const keybindGrid = overlay.querySelector('#keybind-grid');
  const btnMute = overlay.querySelector('#btn-mute');
  const volSliders = {
    master: overlay.querySelector('#vol-master'),
    sfx: overlay.querySelector('#vol-sfx'),
    crowd: overlay.querySelector('#vol-crowd'),
    music: overlay.querySelector('#vol-music'),
  };
  const volVals = {
    master: overlay.querySelector('#val-master'),
    sfx: overlay.querySelector('#val-sfx'),
    crowd: overlay.querySelector('#val-crowd'),
    music: overlay.querySelector('#val-music'),
  };

  const dbgShot = debugOverlay.querySelector('#dbg-shot');
  const dbgTarget = debugOverlay.querySelector('#dbg-target');
  const dbgSave = debugOverlay.querySelector('#dbg-save');
  const dbgZone = debugOverlay.querySelector('#dbg-zone');
  const dbgPerf = debugOverlay.querySelector('#dbg-perf');

  // Dirty-check caches to avoid redundant DOM writes every frame
  let _lastGoals = -1;
  let _lastSaves = -1;
  let _lastTimerSec = -1;
  let _lastStaminaPct = -1;
  let _lastPowerKey = '';
  let _lastStatsKey = '';
  let _lastDebugKey = '';
  let _lastPerfKey = '';

  // Load saved prefs, name, and keybinds
  let feelPrefs = {
    screenShake: true,
    reduceMotion: false,
    invertY: false,
    colorblind: false,
    largeHud: false,
    sensitivity: 1.0,
  };
  try {
    const saved = localStorage.getItem(JUICE.prefsStorageKey);
    if (saved) feelPrefs = { ...feelPrefs, ...JSON.parse(saved) };
    const savedName = localStorage.getItem(NAME_KEY);
    if (savedName) nameInput.value = savedName;
  } catch {
    // Ignore storage errors
  }

  let keybinds = { ...DEFAULT_KEYBINDS };
  try {
    const savedBinds = localStorage.getItem(BINDS_KEY);
    if (savedBinds) keybinds = { ...keybinds, ...JSON.parse(savedBinds) };
  } catch {
    // Ignore storage errors
  }

  chkShake.checked = feelPrefs.screenShake;
  chkReduceMotion.checked = feelPrefs.reduceMotion;
  chkInvertY.checked = feelPrefs.invertY;
  chkColorblind.checked = feelPrefs.colorblind;
  chkLargeHud.checked = feelPrefs.largeHud;
  camSensSlider.value = String(Math.round(feelPrefs.sensitivity * 100));
  valSens.textContent = `${feelPrefs.sensitivity.toFixed(1)}x`;
  document.body.classList.toggle('colorblind', feelPrefs.colorblind);
  document.body.classList.toggle('large-hud', feelPrefs.largeHud);

  function saveFeelPrefs() {
    try {
      localStorage.setItem(JUICE.prefsStorageKey, JSON.stringify(feelPrefs));
    } catch {
      // Ignore
    }
  }

  nameInput.addEventListener('input', () => {
    try {
      localStorage.setItem(NAME_KEY, nameInput.value.trim());
    } catch {
      // Ignore
    }
  });

  // Render keybind rebind buttons
  let listeningAction = null;
  function renderKeybinds() {
    keybindGrid.innerHTML = '';
    for (const [action, code] of Object.entries(keybinds)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `keybind-btn ${listeningAction === action ? 'listening' : ''}`;
      btn.innerHTML = `<span>${action}</span><strong>${listeningAction === action ? 'Press Key...' : code.replace('Key', '')}</strong>`;
      btn.addEventListener('click', () => {
        listeningAction = action;
        renderKeybinds();
        if (handlers.onKeybindListeningChange) handlers.onKeybindListeningChange(true);
      });
      keybindGrid.appendChild(btn);
    }
  }
  renderKeybinds();

  const onKeybindCapture = (e) => {
    if (!listeningAction) return;
    if (e.repeat) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.code === 'Escape') {
      listeningAction = null;
      renderKeybinds();
      if (handlers.onKeybindListeningChange) handlers.onKeybindListeningChange(false);
      return;
    }
    keybinds[listeningAction] = e.code;
    listeningAction = null;
    try {
      localStorage.setItem(BINDS_KEY, JSON.stringify(keybinds));
    } catch {
      // Ignore
    }
    renderKeybinds();
    if (handlers.onKeybindsChange) handlers.onKeybindsChange({ ...keybinds });
    if (handlers.onKeybindListeningChange) handlers.onKeybindListeningChange(false);
  };
  window.addEventListener('keydown', onKeybindCapture, true);

  function switchTab(name) {
    tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    for (const [k, el] of Object.entries(tabPanels)) {
      el.style.display = k === name ? 'block' : 'none';
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  function syncAudioUI() {
    const s = soundFX.getSettings();
    btnMute.classList.toggle('muted', s.muted);
    btnMute.textContent = s.muted ? 'Unmute' : 'Mute';
    for (const k of ['master', 'sfx', 'crowd', 'music']) {
      const pct = Math.round(s[k] * 100);
      volSliders[k].value = String(pct);
      volVals[k].textContent = `${pct}%`;
    }
  }
  syncAudioUI();

  btnMute.addEventListener('click', () => {
    const s = soundFX.getSettings();
    soundFX.setSettings({ muted: !s.muted });
    syncAudioUI();
  });

  for (const k of ['master', 'sfx', 'crowd', 'music']) {
    volSliders[k].addEventListener('input', () => {
      const val = Number(volSliders[k].value) / 100;
      volVals[k].textContent = `${volSliders[k].value}%`;
      soundFX.setSettings({ [k]: val });
    });
  }

  const onOverlayBackdropClick = () => {
    if (resumePanel.style.display !== 'none' && handlers.onResume) {
      handlers.onResume();
    }
  };
  overlay.addEventListener('click', onOverlayBackdropClick);
  overlay.querySelector('#overlay-card').addEventListener('click', (e) => e.stopPropagation());
  overlay.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('mouseenter', () => soundFX.playHover());
    btn.addEventListener('click', () => soundFX.playClick());
  });

  let bannerTimeout = null;
  let hintFadeTimer = null;
  let handlers = {};
  let selectedDifficulty = 'pro';
  let selectedDrill = '';
  let selectedMode = 'classic';
  let selectedModifiers = {};
  let currentRoomCode = '';
  let gpFocusIdx = 0;

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode;
      modeBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (handlers.onModeChange) handlers.onModeChange(selectedMode);
    });
  });

  modBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mod;
      selectedModifiers[m] = !selectedModifiers[m];
      btn.classList.toggle('active', selectedModifiers[m]);
      if (handlers.onModifiersChange) handlers.onModifiersChange({ ...selectedModifiers });
    });
  });

  diffBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedDifficulty = btn.dataset.diff;
      diffBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (handlers.onDifficultyChange) handlers.onDifficultyChange(selectedDifficulty);
    });
  });

  drillBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedDrill = btn.dataset.drill;
      drillBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  btnSolo.addEventListener('click', () => {
    lobbyError.textContent = '';
    if (handlers.onPlaySolo) {
      handlers.onPlaySolo({
        difficulty: selectedDifficulty,
        drill: selectedDrill || null,
        mode: selectedMode,
        modifiers: { ...selectedModifiers },
        playerName: nameInput.value.trim(),
      });
    }
  });

  btnTutorial.addEventListener('click', () => {
    lobbyError.textContent = '';
    if (handlers.onStartTutorial) handlers.onStartTutorial();
  });

  btnSpectate.addEventListener('click', () => {
    lobbyError.textContent = '';
    const code = roomInput.value.trim().toUpperCase();
    if (!code) {
      lobbyError.textContent = 'Enter a 4-letter room code to spectate.';
      return;
    }
    if (handlers.onSpectateRoom) handlers.onSpectateRoom(code, nameInput.value.trim());
  });

  let cosmeticUnlocks = { kits: ['solid', 'stripes', 'chevron'], boots: [0x45ffdf] };
  let equippedCosmetics = { kitPattern: 'stripes', headStyle: 'spiky', bootGlow: 0x45ffdf };
  function syncCosmeticButtons() {
    btnCosKit.textContent = `Kit: ${equippedCosmetics.kitPattern}`;
    btnCosHead.textContent = `Head: ${equippedCosmetics.headStyle}`;
    const hex = `#${Number(equippedCosmetics.bootGlow || 0x45ffdf).toString(16).padStart(6, '0')}`;
    btnCosBoot.style.borderColor = hex;
    btnCosBoot.textContent = `Boots: ${hex}`;
  }
  btnCosKit.addEventListener('click', () => {
    const kits = cosmeticUnlocks.kits && cosmeticUnlocks.kits.length > 0 ? cosmeticUnlocks.kits : ['solid'];
    const idx = (kits.indexOf(equippedCosmetics.kitPattern) + 1) % kits.length;
    equippedCosmetics.kitPattern = kits[idx];
    syncCosmeticButtons();
    if (handlers.onCosmeticsChange) handlers.onCosmeticsChange({ ...equippedCosmetics });
  });
  btnCosHead.addEventListener('click', () => {
    const heads = COSMETICS.headStyles;
    const idx = (heads.indexOf(equippedCosmetics.headStyle) + 1) % heads.length;
    equippedCosmetics.headStyle = heads[idx];
    syncCosmeticButtons();
    if (handlers.onCosmeticsChange) handlers.onCosmeticsChange({ ...equippedCosmetics });
  });
  btnCosBoot.addEventListener('click', () => {
    const boots = cosmeticUnlocks.boots && cosmeticUnlocks.boots.length > 0 ? cosmeticUnlocks.boots : [0x45ffdf];
    const idx = (boots.indexOf(equippedCosmetics.bootGlow) + 1) % boots.length;
    equippedCosmetics.bootGlow = boots[idx];
    syncCosmeticButtons();
    if (handlers.onCosmeticsChange) handlers.onCosmeticsChange({ ...equippedCosmetics });
  });

  btnSkipTut.addEventListener('click', (e) => {
    e.stopPropagation();
    if (handlers.onSkipTutorial) handlers.onSkipTutorial();
  });

  replayBadge.addEventListener('click', () => {
    if (handlers.onSkipReplay) handlers.onSkipReplay();
  });

  btnCreate.addEventListener('click', () => {
    lobbyError.textContent = '';
    if (handlers.onCreateRoom) handlers.onCreateRoom(nameInput.value.trim());
  });

  btnJoin.addEventListener('click', () => {
    lobbyError.textContent = '';
    const code = roomInput.value.trim().toUpperCase();
    if (!code) {
      lobbyError.textContent = 'Enter a 4-letter room code.';
      return;
    }
    if (handlers.onJoinRoom) handlers.onJoinRoom(code, nameInput.value.trim());
  });

  btnReady.addEventListener('click', () => {
    if (handlers.onToggleReady) handlers.onToggleReady();
  });

  btnCopyLink.addEventListener('click', async () => {
    if (!currentRoomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${currentRoomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      btnCopyLink.textContent = 'Copied!';
      setTimeout(() => (btnCopyLink.textContent = 'Copy Link'), 1500);
    } catch {
      lobbyError.textContent = `Share link: ${url}`;
    }
  });

  btnSwapRole.addEventListener('click', () => {
    if (handlers.onSwapRole) handlers.onSwapRole(null);
  });

  btnStart.addEventListener('click', () => {
    if (handlers.onStartMatch) handlers.onStartMatch();
  });

  btnResume.addEventListener('click', (e) => {
    e.stopPropagation();
    if (handlers.onResume) handlers.onResume();
  });

  btnRetryReconnect.addEventListener('click', (e) => {
    e.stopPropagation();
    if (handlers.onRetryReconnect) handlers.onRetryReconnect();
  });

  btnReturnLobby.addEventListener('click', (e) => {
    e.stopPropagation();
    if (handlers.onReturnToLobby) handlers.onReturnToLobby();
  });

  btnRematch.addEventListener('click', () => {
    if (handlers.onStartMatch) handlers.onStartMatch();
  });

  slotEls.forEach((el) => {
    el.addEventListener('click', () => {
      if (handlers.onSwapRole) handlers.onSwapRole(el.dataset.role);
    });
  });

  themeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const theme = btn.dataset.theme;
      themeBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (handlers.onThemeChange) handlers.onThemeChange(theme);
    });
  });

  qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.dataset.quality;
      qualityBtns.forEach((b) => b.classList.toggle('active', b === btn));
      chkLowGfx.checked = q === 'low';
      if (handlers.onQualityChange) handlers.onQualityChange(q);
    });
  });

  chkLowGfx.addEventListener('change', () => {
    if (handlers.onLowGraphicsChange) handlers.onLowGraphicsChange(chkLowGfx.checked);
  });
  chkShake.addEventListener('change', () => {
    feelPrefs.screenShake = chkShake.checked;
    saveFeelPrefs();
    if (handlers.onShakeChange) handlers.onShakeChange(feelPrefs.screenShake);
  });
  chkReduceMotion.addEventListener('change', () => {
    feelPrefs.reduceMotion = chkReduceMotion.checked;
    saveFeelPrefs();
    if (handlers.onReduceMotionChange) handlers.onReduceMotionChange(feelPrefs.reduceMotion);
  });
  chkInvertY.addEventListener('change', () => {
    feelPrefs.invertY = chkInvertY.checked;
    saveFeelPrefs();
    if (handlers.onInvertYChange) handlers.onInvertYChange(feelPrefs.invertY);
  });
  chkColorblind.addEventListener('change', () => {
    feelPrefs.colorblind = chkColorblind.checked;
    document.body.classList.toggle('colorblind', feelPrefs.colorblind);
    saveFeelPrefs();
  });
  chkLargeHud.addEventListener('change', () => {
    feelPrefs.largeHud = chkLargeHud.checked;
    document.body.classList.toggle('large-hud', feelPrefs.largeHud);
    saveFeelPrefs();
  });
  camSensSlider.addEventListener('input', () => {
    feelPrefs.sensitivity = Number(camSensSlider.value) / 100;
    valSens.textContent = `${feelPrefs.sensitivity.toFixed(1)}x`;
    saveFeelPrefs();
    if (handlers.onSensitivityChange) handlers.onSensitivityChange(feelPrefs.sensitivity);
  });

  let currentRole = 'att1';
  let currentGamepadMode = false;

  function setRoleControls(role, isGamepad = currentGamepadMode) {
    currentRole = role || currentRole;
    currentGamepadMode = Boolean(isGamepad);
    const isGK = currentRole === 'gk';
    roleBadge.textContent = `ROLE: ${ROLE_LABELS[currentRole] || '—'}`;
    controlsHintEl.classList.remove('faded');
    if (hintFadeTimer) clearTimeout(hintFadeTimer);
    hintFadeTimer = setTimeout(() => controlsHintEl.classList.add('faded'), 10000);

    if (currentGamepadMode) {
      controlsHintEl.innerHTML = isGK
        ? `
          <span><kbd>LS</kbd> Move</span>
          <span><kbd>A/✕</kbd> Dive</span>
          <span><kbd>D-Down</kbd> Slide</span>
          <span><kbd>D-Up</kbd> Grab/Throw</span>
          <span><kbd>RT</kbd> Kick</span>
          <span><kbd>View</kbd> Swap</span>
        `
        : `
          <span><kbd>LS</kbd> Move</span>
          <span><kbd>LB</kbd> Sprint</span>
          <span><kbd>LT</kbd> Dribble</span>
          <span><kbd>RT</kbd> Kick</span>
          <span><kbd>RB</kbd> Lob</span>
          <span><kbd>X/□</kbd> Pass</span>
          <span><kbd>B/○</kbd> Call</span>
        `;
    } else {
      controlsHintEl.innerHTML = isGK
        ? `
          <span><kbd>WASD</kbd> Move</span>
          <span><kbd>Space</kbd> Dive</span>
          <span><kbd>E</kbd> Slide</span>
          <span><kbd>V</kbd> Grab/Throw</span>
          <span><kbd>LMB</kbd> Kick</span>
          <span><kbd>Tab</kbd> Swap</span>
        `
        : `
          <span><kbd>WASD</kbd> Move</span>
          <span><kbd>Shift/2x</kbd> Sprint/Burst</span>
          <span><kbd>Ctrl</kbd> Dribble</span>
          <span><kbd>LMB</kbd> Kick</span>
          <span><kbd>F</kbd> Lob</span>
          <span><kbd>RMB</kbd> Pass</span>
          <span><kbd>MMB</kbd> Call</span>
        `;
    }
  }

  setRoleControls('att1');

  return {
    overlay,
    setHandlers(h) {
      handlers = h;
    },
    getKeybinds() {
      return { ...keybinds };
    },
    getPlayerName() {
      return nameInput.value.trim();
    },
    setError(msg) {
      lobbyError.textContent = msg || '';
    },
    updateProgression(summary) {
      if (!summary) return;
      const dailyTxt = summary.dailies.map((d) => `${d.label}: ${d.current}/${d.target}`).join(' • ');
      progSummary.textContent = `Lv.${summary.level} (${summary.xp} XP) • Best Chain: ${summary.records.bestChain} • ${dailyTxt}`;
    },
    setConnectionStatus(statusText) {
      overlayTag.textContent = statusText;
    },
    setPing(ms) {
      pingEl.textContent = ms > 0 ? `${ms}ms` : '';
    },
    switchToFriendsTab() {
      switchTab('friends');
    },
    handleGamepadNav(action) {
      if (overlay.classList.contains('hidden')) return;
      const visibleBtns = Array.from(overlay.querySelectorAll('button')).filter(
        (b) => b.offsetParent !== null
      );
      if (visibleBtns.length === 0) return;
      visibleBtns.forEach((b) => b.classList.remove('gp-focus'));
      if (action === 'down' || action === 'right') gpFocusIdx = (gpFocusIdx + 1) % visibleBtns.length;
      else if (action === 'up' || action === 'left') gpFocusIdx = (gpFocusIdx - 1 + visibleBtns.length) % visibleBtns.length;
      else if (action === 'confirm') {
        visibleBtns[gpFocusIdx]?.click();
        return;
      }
      visibleBtns[gpFocusIdx]?.classList.add('gp-focus');
    },
    setRoomState({ code, yourRole, roster, names = {}, ready = {}, matchState }) {
      currentRoomCode = code || '';
      roomBadge.textContent = code ? `ROOM: ${code}` : 'OFFLINE';
      setRoleControls(yourRole);

      if (code && code !== 'SOLO') {
        switchTab('friends');
        connectPanel.style.display = 'none';
        roomPanel.style.display = 'block';
      }

      slotEls.forEach((el) => {
        const r = el.dataset.role;
        el.classList.toggle('yours', r === yourRole);
        const statusEl = el.querySelector('.roster-status');
        const readyEl = el.querySelector('.ready-pill');
        statusEl.textContent = r === yourRole ? `${names[r] || 'YOU'} (YOU)` : names[r] || (roster[r] === 'human' ? 'Player' : 'Bot');
        const isReady = Boolean(ready[r]);
        readyEl.classList.toggle('ready', isReady);
        readyEl.textContent = isReady ? 'READY' : 'WAITING';
      });

      if (matchState === 'LOBBY') {
        overlayTag.textContent = `Room ${code} • Share link or swap roles`;
        overlayTitle.textContent = `ROOM ${code}`;
        overlayDesc.style.display = 'block';
        resumePanel.style.display = 'none';
        roundStats.style.display = 'none';
        overlay.classList.remove('hidden');
        if (handlers.onOverlayChange) handlers.onOverlayChange(true);
      }
    },
    showResumePrompt(customMsg = null) {
      overlayTag.textContent = customMsg || 'Paused (Pointer Unlocked)';
      overlayTitle.textContent = 'GAME PAUSED';
      overlayDesc.style.display = 'none';
      resumePanel.style.display = 'flex';
      roundStats.style.display = 'none';
      overlay.classList.remove('hidden');
      if (handlers.onOverlayChange) handlers.onOverlayChange(true);
    },
    isOverlayVisible() {
      return !overlay.classList.contains('hidden');
    },
    showRoundEnd(goals, saves, stats = [], totalPasses = 0, bestChain = 0, timeline = []) {
      const winnerText = goals > saves ? 'ATTACKERS WIN!' : goals < saves ? 'GOALKEEPER WINS!' : 'DRAW!';
      overlayTag.textContent = `Full Time • Team ${goals} — ${saves} Saves`;
      overlayTitle.textContent = winnerText;
      overlayDesc.style.display = 'none';
      resumePanel.style.display = 'none';
      roundStats.style.display = 'block';
      sumGoals.textContent = String(goals);
      sumSaves.textContent = String(saves);
      sumPasses.textContent = String(totalPasses);
      sumChain.textContent = String(bestChain);

      let mvp = null;
      let bestScore = -1;
      for (const s of stats) {
        const pts = s.goals * 3 + s.saves * 2 + s.assists * 2;
        if (pts > bestScore) {
          bestScore = pts;
          mvp = s;
        }
      }
      if (mvp && bestScore > 0) {
        mvpBanner.style.display = 'block';
        mvpBanner.textContent = `MVP: ${mvp.playerId} (${mvp.goals}G / ${mvp.saves}S / ${mvp.assists}A)`;
      } else {
        mvpBanner.style.display = 'none';
      }

      if (timeline && timeline.length > 0) {
        goalTimelineEl.style.display = 'block';
        goalTimelineEl.innerHTML = timeline
          .map(
            (g) =>
              `<div><strong>${g.timeElapsed}s</strong> — ${g.assistId ? `${g.assistId} → ` : ''}${g.scorerId} (${g.passCount} passes)</div>`
          )
          .join('');
      } else {
        goalTimelineEl.style.display = 'none';
      }

      resultsTbody.innerHTML = stats
        .map(
          (s) => `
          <tr>
            <td>${s.playerId}</td>
            <td>${s.role.toUpperCase()}</td>
            <td>${s.goals}</td>
            <td>${s.saves}</td>
            <td>${s.assists}</td>
          </tr>
        `
        )
        .join('');
      overlay.classList.remove('hidden');
      if (handlers.onOverlayChange) handlers.onOverlayChange(true);
    },
    showReconnectOverlay(statusText, { showRetry = false, showLobby = true } = {}) {
      overlayTag.textContent = 'Connection Interrupted';
      overlayTitle.textContent = 'DISCONNECTED';
      overlayDesc.style.display = 'none';
      resumePanel.style.display = 'none';
      roundStats.style.display = 'none';
      reconnectStatusEl.textContent = statusText;
      btnRetryReconnect.style.display = showRetry ? 'inline-flex' : 'none';
      btnReturnLobby.style.display = showLobby ? 'inline-flex' : 'none';
      reconnectPanel.style.display = 'flex';
      overlay.classList.remove('hidden');
      if (handlers.onOverlayChange) handlers.onOverlayChange(true);
    },
    hideReconnectOverlay() {
      reconnectPanel.style.display = 'none';
      overlay.classList.add('hidden');
      if (handlers.onOverlayChange) handlers.onOverlayChange(false);
    },
    showLobby() {
      overlayTag.textContent = '3P Co-op Arena Football';
      overlayTitle.textContent = 'REMATCH BOX';
      overlayDesc.style.display = 'block';
      resumePanel.style.display = 'none';
      reconnectPanel.style.display = 'none';
      roundStats.style.display = 'none';
      connectPanel.style.display = 'flex';
      roomPanel.style.display = 'none';
      switchTab('play');
      overlay.classList.remove('hidden');
      if (handlers.onOverlayChange) handlers.onOverlayChange(true);
    },
    setInputDevice(isGamepad) {
      if (Boolean(isGamepad) !== currentGamepadMode) {
        setRoleControls(currentRole, Boolean(isGamepad));
      }
    },
    toggleDebugVisible(force) {
      debugOverlay.classList.toggle('visible', force);
    },
    hideOverlay() {
      resumePanel.style.display = 'none';
      reconnectPanel.style.display = 'none';
      overlay.classList.add('hidden');
      if (handlers.onOverlayChange) handlers.onOverlayChange(false);
    },
    setPointerLocked(locked) {
      reticle.classList.toggle('active', locked);
    },
    setScore(goals, saves = null) {
      if (goals !== _lastGoals) {
        _lastGoals = goals;
        scoreEl.textContent = String(goals);
      }
      if (saves !== null && saves !== _lastSaves) {
        _lastSaves = saves;
        savesEl.textContent = String(saves);
      }
    },
    setTimer(seconds) {
      const s = Math.max(0, Math.ceil(seconds));
      if (s === _lastTimerSec) return;
      _lastTimerSec = s;
      const mins = Math.floor(s / 60);
      const secs = s % 60;
      timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    },
    showCountdown(text) {
      if (!text) {
        countdownBanner.classList.remove('visible');
      } else {
        countdownBanner.textContent = text;
        countdownBanner.classList.add('visible');
      }
    },
    setReplayVisible(visible, camLabel = 'Auto') {
      replayBadge.textContent = `● REPLAY [${camLabel}] (C: Angle • Space/Click: Skip)`;
      replayBadge.classList.toggle('visible', visible);
    },
    updateCosmeticsUI(unlocks, equipped) {
      if (unlocks) cosmeticUnlocks = unlocks;
      if (equipped) equippedCosmetics = { ...equippedCosmetics, ...equipped };
      syncCosmeticButtons();
    },
    addQuickChat(sender, message) {
      const item = document.createElement('div');
      item.className = 'quick-chat-item';
      item.textContent = `${sender}: ${message}`;
      chatFeed.appendChild(item);
      if (chatFeed.children.length > 4) {
        chatFeed.removeChild(chatFeed.firstChild);
      }
      setTimeout(() => item.remove(), 2600);
    },
    updateStamina(ratio) {
      const clamped = Math.max(0, Math.min(1, ratio));
      const pct = Math.round(clamped * 100);
      if (pct === _lastStaminaPct) return;
      _lastStaminaPct = pct;
      staminaRing.style.strokeDashoffset = String(circumference * (1 - clamped));
      staminaRing.classList.toggle('low', clamped <= 0.2);
      barLabelEl.textContent = `${pct}%`;
    },
    updatePower(charging, ratio, isLob) {
      const pct = Math.round(ratio * 100);
      const sweet = charging && ratio >= 0.72;
      const key = `${charging ? 1 : 0}|${pct}|${isLob ? 1 : 0}|${sweet ? 1 : 0}`;
      if (key === _lastPowerKey) return;
      _lastPowerKey = key;
      powerWrap.classList.toggle('active', charging);
      powerWrap.classList.toggle('lob', isLob);
      powerWrap.classList.toggle('sweet', sweet);
      powerFill.style.width = `${pct}%`;
      powerLabel.textContent = isLob ? 'LOB' : sweet ? 'MAX' : 'POWER';
    },
    showCallout(text, variant = 'cyan') {
      if (!text) return;
      calloutToast.textContent = text;
      calloutToast.className = `callout-toast ${variant} visible`;
      if (calloutTimer) clearTimeout(calloutTimer);
      calloutTimer = setTimeout(() => {
        calloutToast.classList.remove('visible');
      }, 1350);
    },
    updateStatsHud(stats = [], yourPlayerId = null) {
      let key = `${yourPlayerId || ''}:`;
      for (let i = 0; i < stats.length; i++) {
        const s = stats[i];
        key += `${s.playerId},${s.role},${s.goals},${s.saves};`;
      }
      if (key === _lastStatsKey) return;
      _lastStatsKey = key;
      statsHud.innerHTML = stats
        .map(
          (s) => `
          <div class="stats-row ${s.playerId === yourPlayerId ? 'you' : ''}">
            <span>${s.playerId}</span>
            <span class="stats-role-tag">${s.role}</span>
            <span>G:${s.goals}</span>
            <span>S:${s.saves}</span>
          </div>
        `
        )
        .join('');
    },
    updateDebug(shot, zoneBoundsText, perfStats = null) {
      if (!debugOverlay.classList.contains('visible')) return;
      const key = `${shot?.active ? shot.shooterId || 1 : 0}|${shot?.onTarget ? 1 : 0}|${shot?.saved ? 1 : 0}|${zoneBoundsText || ''}`;
      if (key !== _lastDebugKey) {
        _lastDebugKey = key;
        dbgShot.textContent = shot?.active ? `YES (${shot.shooterId || ''})` : 'NO';
        dbgTarget.textContent = shot?.onTarget ? 'YES' : 'NO';
        dbgSave.textContent = shot?.saved ? 'YES' : 'NO';
        if (zoneBoundsText) dbgZone.textContent = zoneBoundsText;
      }
      if (perfStats) {
        const pKey = `${perfStats.fps}|${perfStats.calls}|${perfStats.triangles}|${perfStats.geometries}|${perfStats.textures}`;
        if (pKey !== _lastPerfKey) {
          _lastPerfKey = pKey;
          dbgPerf.textContent = `FPS: ${perfStats.fps} (${perfStats.frameMs}ms) | Calls: ${perfStats.calls} | Tris: ${perfStats.triangles} | Geo: ${perfStats.geometries} | Tex: ${perfStats.textures}`;
        }
      }
    },
    updateTutorial(step) {
      if (!step) {
        tutorialCard.classList.remove('visible');
      } else {
        tutTitle.textContent = step.title;
        tutDesc.textContent = step.desc;
        tutorialCard.classList.add('visible');
      }
    },
    getFeelPrefs() {
      return { ...feelPrefs };
    },
    setSpeedLines(active) {
      speedLinesOverlay.classList.toggle('active', active);
    },
    triggerImpactFlash(type) {
      impactFlash.className = `impact-flash ${type}`;
      setTimeout(() => {
        impactFlash.className = 'impact-flash';
      }, 140);
    },
    updatePassChain(count, required) {
      const prevText = passChainPill.textContent;
      const unlocked = count >= required;
      const nextText = `Passes: ${count} / ${required} • ${unlocked ? 'UNLOCKED' : 'PASS FIRST'}`;
      passChainPill.textContent = nextText;
      passChainPill.classList.toggle('unlocked', unlocked);
      if (prevText !== nextText && count > 0) {
        passChainPill.classList.remove('punch');
        void passChainPill.offsetWidth;
        passChainPill.classList.add('punch');
      }
    },
    showSaveBanner(text) {
      goalBanner.textContent = text;
      goalBanner.classList.remove('nogoal', 'subtext');
      goalBanner.classList.add('save', 'visible');
      if (bannerTimeout) clearTimeout(bannerTimeout);
      bannerTimeout = setTimeout(() => {
        goalBanner.classList.remove('visible', 'save');
      }, 1500);
    },
    showNoGoalBanner() {
      goalBanner.textContent = 'NO GOAL - pass to your teammate first';
      goalBanner.classList.remove('save', 'subtext');
      goalBanner.classList.add('nogoal', 'visible');
      if (bannerTimeout) clearTimeout(bannerTimeout);
      bannerTimeout = setTimeout(() => {
        goalBanner.classList.remove('visible', 'nogoal');
      }, 1500);
    },
    showGoalBanner(text = 'GOAL!') {
      goalBanner.textContent = text;
      goalBanner.classList.remove('save', 'nogoal');
      goalBanner.classList.toggle('subtext', text !== 'GOAL!');
      goalBanner.classList.add('visible');
      if (bannerTimeout) clearTimeout(bannerTimeout);
      bannerTimeout = setTimeout(() => {
        goalBanner.classList.remove('visible', 'subtext');
      }, 1800);
    },
    dispose() {
      window.removeEventListener('keydown', onKeybindCapture, true);
      overlay.removeEventListener('click', onOverlayBackdropClick);
      if (bannerTimeout) {
        clearTimeout(bannerTimeout);
        bannerTimeout = null;
      }
    },
  };
}
