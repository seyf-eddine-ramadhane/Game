import { soundFX } from './audio.js';
import { JUICE } from './config.js';

const ROLE_LABELS = {
  att1: 'Attacker 1 (Cyan)',
  att2: 'Attacker 2 (Orange)',
  gk: 'Goalkeeper (Gold)',
};

export function createUI(container) {
  const reticle = document.createElement('div');
  reticle.className = 'reticle center';

  const speedLinesOverlay = document.createElement('div');
  speedLinesOverlay.className = 'speed-lines-overlay';

  const impactFlash = document.createElement('div');
  impactFlash.className = 'impact-flash';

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
  `;

  const passChainPill = document.createElement('div');
  passChainPill.className = 'pass-chain-pill';
  passChainPill.textContent = 'Passes: 0 / 1';

  const replayBadge = document.createElement('div');
  replayBadge.className = 'replay-badge';
  replayBadge.textContent = '● GOAL REPLAY (Click / Space to Skip)';

  const countdownBanner = document.createElement('div');
  countdownBanner.className = 'countdown-banner';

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
  `;

  const p1Hud = document.createElement('div');
  p1Hud.className = 'player-hud p1';
  p1Hud.innerHTML = `
    <div class="stamina-wrap">
      <span id="bar-label">Stamina</span>
      <div class="stamina-bar"><div class="stamina-fill p1" id="stamina-fill"></div></div>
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
      <div class="overlay-tag" id="overlay-tag">3P Online • 18-Yard Arena</div>
      <div class="overlay-title" id="overlay-title">REMATCH BOX</div>
      <p class="overlay-desc" id="overlay-desc">
        Create a room or join with a 4-letter code. Empty slots are filled by bots automatically.
      </p>

      <div class="lobby-error" id="lobby-error"></div>

      <div class="round-stats" id="round-stats" style="display: none;">
        <div class="team-summary-row" id="team-summary">
          <div><div class="team-summary-val" id="sum-goals">0</div><div>Team</div></div>
          <div><div class="team-summary-val" id="sum-saves">0</div><div>Saves</div></div>
          <div><div class="team-summary-val" id="sum-passes">0</div><div>Passes</div></div>
          <div><div class="team-summary-val" id="sum-chain">0</div><div>Best Chain</div></div>
        </div>
        <div class="mvp-banner" id="mvp-banner" style="display: none;"></div>
        <table class="results-table">
          <thead>
            <tr>
              <th>Player</th>
              <th>Role</th>
              <th>G</th>
              <th>S</th>
              <th>A</th>
            </tr>
          </thead>
          <tbody id="results-tbody"></tbody>
        </table>
        <div class="goal-timeline" id="goal-timeline" style="display: none;"></div>
      </div>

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
          <label class="low-gfx-label">
            <input type="checkbox" id="chk-low-gfx" />
            <span>Low Graphics</span>
          </label>
          <label class="low-gfx-label">
            <input type="checkbox" id="chk-shake" checked />
            <span>Screen Shake</span>
          </label>
          <label class="low-gfx-label">
            <input type="checkbox" id="chk-reduce-motion" />
            <span>Reduce Motion</span>
          </label>
        </div>
      </div>

      <div class="audio-prefs">
        <div class="audio-header">
          <span>Audio</span>
          <button type="button" class="mute-btn" id="btn-mute">Mute</button>
        </div>
        <div class="audio-row">
          <span>Master</span>
          <input type="range" min="0" max="100" id="vol-master" />
          <span id="val-master">85%</span>
        </div>
        <div class="audio-row">
          <span>SFX</span>
          <input type="range" min="0" max="100" id="vol-sfx" />
          <span id="val-sfx">90%</span>
        </div>
        <div class="audio-row">
          <span>Crowd</span>
          <input type="range" min="0" max="100" id="vol-crowd" />
          <span id="val-crowd">45%</span>
        </div>
        <div class="audio-row">
          <span>Music</span>
          <input type="range" min="0" max="100" id="vol-music" />
          <span id="val-music">38%</span>
        </div>
      </div>

      <div class="solo-section" id="solo-panel">
        <div class="solo-row">
          <button type="button" class="pref-btn" data-diff="rookie">Rookie</button>
          <button type="button" class="pref-btn active" data-diff="pro">Pro</button>
          <button type="button" class="pref-btn" data-diff="legend">Legend</button>
        </div>
        <div class="solo-row">
          <button type="button" class="pref-btn active" data-drill="">Full Match</button>
          <button type="button" class="pref-btn" data-drill="shooting">Shooting Drill</button>
          <button type="button" class="pref-btn" data-drill="passing">Passing Drill</button>
          <button type="button" class="pref-btn" data-drill="keeper">Keeper Drill</button>
        </div>
        <div class="solo-row">
          <button type="button" class="ui-btn" id="btn-solo">Play Solo</button>
          <button type="button" class="ui-btn secondary" id="btn-tutorial">Tutorial</button>
        </div>
      </div>

      <div class="divider-label">Or Online 3P Co-op</div>

      <div class="lobby-actions" id="connect-panel">
        <button type="button" class="ui-btn" id="btn-create">Create Room</button>
        <div class="join-row">
          <input type="text" maxlength="4" class="room-input" id="room-code-input" placeholder="CODE" />
          <button type="button" class="ui-btn secondary" id="btn-join">Join</button>
        </div>
      </div>

      <div id="room-panel" style="display: none;">
        <div class="roster-grid" id="roster-grid">
          <div class="roster-slot" data-role="att1">
            <div class="roster-role">Attacker 1</div>
            <div class="roster-status" id="slot-att1">Bot</div>
          </div>
          <div class="roster-slot" data-role="att2">
            <div class="roster-role">Attacker 2</div>
            <div class="roster-status" id="slot-att2">Bot</div>
          </div>
          <div class="roster-slot" data-role="gk">
            <div class="roster-role">Goalkeeper</div>
            <div class="roster-status" id="slot-gk">Bot</div>
          </div>
        </div>
        <button type="button" class="ui-btn" id="btn-start">Start Match</button>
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
    tutorialCard,
    chatFeed,
    p1Hud,
    goalBanner,
    overlay
  );

  const scoreEl = hudTop.querySelector('#score-value');
  const savesEl = hudTop.querySelector('#saves-value');
  const timerEl = hudTop.querySelector('#timer-value');
  const barLabelEl = p1Hud.querySelector('#bar-label');
  const controlsHintEl = p1Hud.querySelector('#controls-hint');
  const staminaEl = p1Hud.querySelector('#stamina-fill');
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
  const connectPanel = overlay.querySelector('#connect-panel');
  const dbgShot = debugOverlay.querySelector('#dbg-shot');
  const dbgTarget = debugOverlay.querySelector('#dbg-target');
  const dbgSave = debugOverlay.querySelector('#dbg-save');
  const dbgZone = debugOverlay.querySelector('#dbg-zone');
  const roomPanel = overlay.querySelector('#room-panel');
  const soloPanel = overlay.querySelector('#solo-panel');
  const btnSolo = overlay.querySelector('#btn-solo');
  const btnTutorial = overlay.querySelector('#btn-tutorial');
  const diffBtns = overlay.querySelectorAll('.pref-btn[data-diff]');
  const drillBtns = overlay.querySelectorAll('.pref-btn[data-drill]');
  const tutTitle = tutorialCard.querySelector('#tut-title');
  const tutDesc = tutorialCard.querySelector('#tut-desc');
  const btnSkipTut = tutorialCard.querySelector('#btn-skip-tut');
  const btnCreate = overlay.querySelector('#btn-create');
  const btnJoin = overlay.querySelector('#btn-join');
  const roomInput = overlay.querySelector('#room-code-input');
  const btnStart = overlay.querySelector('#btn-start');
  const slotEls = overlay.querySelectorAll('.roster-slot');
  const themeBtns = overlay.querySelectorAll('.pref-btn[data-theme]');
  const qualityBtns = overlay.querySelectorAll('.pref-btn[data-quality]');
  const chkLowGfx = overlay.querySelector('#chk-low-gfx');
  const chkShake = overlay.querySelector('#chk-shake');
  const chkReduceMotion = overlay.querySelector('#chk-reduce-motion');
  const btnMute = overlay.querySelector('#btn-mute');

  let feelPrefs = { screenShake: true, reduceMotion: false };
  try {
    const saved = localStorage.getItem(JUICE.prefsStorageKey);
    if (saved) feelPrefs = { ...feelPrefs, ...JSON.parse(saved) };
  } catch {
    // Ignore storage errors
  }
  chkShake.checked = feelPrefs.screenShake;
  chkReduceMotion.checked = feelPrefs.reduceMotion;

  function saveFeelPrefs() {
    try {
      localStorage.setItem(JUICE.prefsStorageKey, JSON.stringify(feelPrefs));
    } catch {
      // Ignore storage errors
    }
  }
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
    soundFX.playClick();
  });

  for (const k of ['master', 'sfx', 'crowd', 'music']) {
    volSliders[k].addEventListener('input', () => {
      const val = Number(volSliders[k].value) / 100;
      volVals[k].textContent = `${volSliders[k].value}%`;
      soundFX.setSettings({ [k]: val });
    });
  }

  overlay.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('mouseenter', () => soundFX.playHover());
    btn.addEventListener('click', () => soundFX.playClick());
  });

  // Prevent overlay click from stealing focus on inputs/buttons
  overlay.querySelector('#overlay-card').addEventListener('click', (e) => {
    e.stopPropagation();
  });

  let bannerTimeout = null;
  let handlers = {};
  let selectedDifficulty = 'pro';
  let selectedDrill = '';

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
      });
    }
  });

  btnTutorial.addEventListener('click', () => {
    lobbyError.textContent = '';
    if (handlers.onStartTutorial) handlers.onStartTutorial();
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
    if (handlers.onCreateRoom) handlers.onCreateRoom();
  });

  btnJoin.addEventListener('click', () => {
    lobbyError.textContent = '';
    const code = roomInput.value.trim().toUpperCase();
    if (!code) {
      lobbyError.textContent = 'Enter a 4-letter room code.';
      return;
    }
    if (handlers.onJoinRoom) handlers.onJoinRoom(code);
  });

  btnStart.addEventListener('click', () => {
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

  function setRoleControls(role) {
    const isGK = role === 'gk';
    roleBadge.textContent = `ROLE: ${ROLE_LABELS[role] || '—'}`;
    barLabelEl.textContent = isGK ? 'GK Dive Ready' : 'Stamina';
    controlsHintEl.innerHTML = isGK
      ? `
        <span><kbd>WASD</kbd> Move</span>
        <span><kbd>Space</kbd> Dive</span>
        <span><kbd>E</kbd> Slide</span>
        <span><kbd>V</kbd> Grab/Throw</span>
        <span><kbd>LMB</kbd> Kick</span>
        <span><kbd>R</kbd> Ball Cam</span>
        <span><kbd>Tab</kbd> Swap Role</span>
        <span><kbd>1-4</kbd> Chat</span>
      `
      : `
        <span><kbd>WASD</kbd> Move</span>
        <span><kbd>Shift/2x</kbd> Sprint/Burst</span>
        <span><kbd>Ctrl</kbd> Dribble</span>
        <span><kbd>Space</kbd> Move</span>
        <span><kbd>LMB</kbd> Kick</span>
        <span><kbd>F</kbd> Lob</span>
        <span><kbd>RMB</kbd> Pass</span>
        <span><kbd>MMB</kbd> Call</span>
        <span><kbd>R</kbd> Ball Cam</span>
        <span><kbd>Tab</kbd> Swap Role</span>
        <span><kbd>1-4</kbd> Chat</span>
      `;
  }

  setRoleControls('att1');

  return {
    overlay,
    setHandlers(h) {
      handlers = h;
    },
    setError(msg) {
      lobbyError.textContent = msg || '';
    },
    setRoomState({ code, yourRole, roster, matchState }) {
      roomBadge.textContent = code ? `ROOM: ${code}` : 'OFFLINE';
      setRoleControls(yourRole);

      connectPanel.style.display = 'none';
      soloPanel.style.display = code === 'SOLO' ? 'block' : 'none';
      roomPanel.style.display = code === 'SOLO' ? 'none' : 'block';
      overlayTag.textContent =
        code === 'SOLO' ? 'Solo Mode (Web Worker)' : `Room ${code} • Click a slot to swap role`;

      slotEls.forEach((el) => {
        const r = el.dataset.role;
        el.classList.toggle('yours', r === yourRole);
        const statusEl = el.querySelector('.roster-status');
        if (r === yourRole) {
          statusEl.textContent = 'YOU';
        } else {
          statusEl.textContent = roster[r] === 'human' ? 'Player' : 'Bot';
        }
      });

      if (matchState === 'LOBBY') {
        overlayTitle.textContent = `ROOM ${code}`;
        overlayDesc.textContent = 'Share the room code with up to 2 friends. Click any slot to switch roles.';
        overlayDesc.style.display = 'block';
        roundStats.style.display = 'none';
        btnStart.textContent = 'Start Match';
        overlay.classList.remove('hidden');
      }
    },
    showResumePrompt() {
      overlayTag.textContent = 'Paused (Pointer Unlocked)';
      overlayTitle.textContent = 'CLICK TO RESUME';
      overlayDesc.style.display = 'none';
      roundStats.style.display = 'none';
      btnStart.textContent = 'Resume Match';
      overlay.classList.remove('hidden');
    },
    showRoundEnd(goals, saves, stats = [], totalPasses = 0, bestChain = 0, timeline = []) {
      overlayTag.textContent = `Full Time • Team Score: ${goals}`;
      overlayTitle.textContent = 'MATCH RESULTS';
      overlayDesc.style.display = 'none';
      roundStats.style.display = 'block';
      sumGoals.textContent = String(goals);
      sumSaves.textContent = String(saves);
      sumPasses.textContent = String(totalPasses);
      sumChain.textContent = String(bestChain);

      // Compute MVP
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
      btnStart.textContent = 'REMATCH';
      overlay.classList.remove('hidden');
    },
    updateStatsHud(stats = [], yourPlayerId = null) {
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
    updateDebug(shot, zoneBoundsText) {
      dbgShot.textContent = shot?.active ? `YES (${shot.shooterId || ''})` : 'NO';
      dbgTarget.textContent = shot?.onTarget ? 'YES' : 'NO';
      dbgSave.textContent = shot?.saved ? 'YES' : 'NO';
      if (zoneBoundsText) dbgZone.textContent = zoneBoundsText;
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
      const nextText = `Passes: ${count} / ${required}`;
      passChainPill.textContent = nextText;
      passChainPill.classList.toggle('unlocked', count >= required);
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
    hideOverlay() {
      overlay.classList.add('hidden');
    },
    setPointerLocked(locked) {
      reticle.classList.toggle('active', locked);
    },
    setScore(goals, saves = null) {
      scoreEl.textContent = String(goals);
      if (saves !== null) savesEl.textContent = String(saves);
    },
    setTimer(seconds) {
      const s = Math.max(0, Math.ceil(seconds));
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
    setReplayVisible(visible) {
      replayBadge.classList.toggle('visible', visible);
    },
    addQuickChat(sender, message) {
      const item = document.createElement('div');
      item.className = 'quick-chat-item';
      item.textContent = `${sender}: ${message}`;
      chatFeed.appendChild(item);
      if (chatFeed.children.length > 4) {
        chatFeed.removeChild(chatFeed.firstChild);
      }
      setTimeout(() => {
        item.remove();
      }, 2600);
    },
    updateStamina(ratio) {
      staminaEl.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
    },
    updatePower(charging, ratio, isLob) {
      powerWrap.classList.toggle('active', charging);
      powerWrap.classList.toggle('lob', isLob);
      powerFill.style.width = `${Math.round(ratio * 100)}%`;
      powerLabel.textContent = isLob ? 'LOB' : 'POWER';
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
  };
}
