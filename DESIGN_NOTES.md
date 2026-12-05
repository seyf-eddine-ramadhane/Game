# REMATCH BOX — Design & Architecture Notes

## (a) Architecture Map

### Root
- `index.html` — Entry HTML shell mounting `#app` and loading `/src/main.js`.
- `package.json` — Scripts (`dev`, `build`, `preview`, `server`) and dependencies (`three`, `ws`, `vite`).

### Shared Configuration
- `src/config.js` — Single source of truth for all tunable constants (`ARENA`, `GOAL`, `GOAL_ZONE`, `SHOT`, `PLAYER`, `BALL`, `BALL_VFX`, `KEEPER`, `CAMERA`, `GAMEPAD`, `COLORS`, `VISUALS`, `CELEBRATION`, `MATCH`, `PASS_CHAIN`, `FEEL`, `CALL_MARKER`, `QUICK_CHAT`). **Imported by both client and `server/` — must never reference browser APIs.**

### Authoritative Server (`server/`)
- `server/index.js` — Node.js `ws` WebSocket server (`PORT || 8080`), 4-character room code generator, room lifecycle (`create_room`, `join_room`), and message routing (`input`, `swap_role`, `start_match`, `quick_chat`, `debug_kick`).
- `server/room.js` — `Room` class: 3-slot roster (`att1`, `att2`, `gk`), automatic bot takeover on empty/disconnected slots, 60Hz simulation tick, 30Hz snapshot broadcast, match state machine (`LOBBY`, `COUNTDOWN`, `PLAYING`, `SAVE_FREEZE`, `NO_GOAL_FREEZE`, `GOAL_FREEZE`, `RESET`, `ROUND_END`), shooter↔keeper role rotation on `"save"`, per-player `goals`/`saves`/`assists` stats, and team `totalPasses`/`bestPassChain`.
- `server/physics.js` — Authoritative 3D physics & rules: attacker movement/stamina/burst/dribble, keeper movement/dive/slide/catch-vs-parry, cooperative bot teammate & bot keeper AI, semicircle `GOAL_ZONE` edge-sliding constraints, `passChain` tracking, `isShotOnTarget` trajectory prediction, `"save"` / `"goal"` / `"no_goal"` / `"post"` event emission, and ball-vs-arena/post collisions.

### Client (`src/`)
- `src/main.js` — Client entry point & game loop: coordinates input sampling, 60Hz capped input transmission (`NETWORK.inputSendHz`), client-side prediction & input-replay reconciliation, snapshot interpolation, replay playback, HUD sync, and `cleanupGame()`.
- `src/renderPipeline.js` — `RenderPipeline`: encapsulates `WebGLRenderer`, `EffectComposer` (`RenderPass`, `UnrealBloomPass`, `ImpactPass`, `OutputPass`), centralized `GRAPHICS_PRESETS` (dynamic DPR, shadow map sizing, bloom toggle), WebGL context loss/restoration, and `getStats()` (`renderer.info` + rolling FPS).
- `src/net.js` — `NetworkClient`: WebSocket connection with shared `_connectPromise`, timeout/stale-socket guards, room lifecycle, reconnect tokens, and `getInterpolatedPair(45)` snapshot buffer.
- `src/input.js` — `InputManager`: keyboard/mouse pointer-lock input (WASD, double-tap Shift burst, Ctrl dribble stance, Space dive/dribble move, LMB charge kick, F lob, RMB short pass, MMB call, E slide, V grab/throw, R ball cam, Tab role swap, 1–4 quick chat) and gamepad polling.
- `src/camera.js` — `ThirdPersonCamera`: low wide-FOV (`88°`) over-the-shoulder orbit camera, sprint FOV boost (`updateFov`), ball snap (`R`), and decaying camera shake (`addShake`).
- `src/arena.js` — `createArena`: painterly dark blue-purple pitch with mowing stripes, thick white lines, semicircle goal zone tint & arc, transparent glass boards with thin corner posts, thin white goal frames, and teal/orange nets (exposes `goalNetMat` and `goalFrameMat`).
- `src/themes.js` — `ThemeManager`: 3 selectable night-time arena backdrops (`volcano`, `forest`, `space`) using `InstancedMesh` for trees, stars, and stadium crowd, plus fog toggling.
- `src/character.js` — `LowPolyCharacter`: procedural articulated low-poly player/keeper rig with glowing neon shoes, sprint shoe trail, grass speed lines, and animation state machine (`IDLE`, `RUN`, `SPRINT`, `DRIBBLE`, `KICK`, `PASS`, `SLIDE`, `BICYCLE`, `DIVE`).
- `src/player.js` — `Player`: client-side predicted attacker movement, semicircle goal-zone clamping, distance-scaled floating name tag, `PASS!` call sprite, and `+1 PASS` popup sprite.
- `src/keeper.js` — `Goalkeeper`: client-side predicted human keeper movement/dive/slide/grab, semicircle goal-zone clamping, and distance-scaled `KEEPER` name tag.
- `src/ball.js` — `Ball`: crosshair raycast aim (`getCrosshairAimDirection` with zero auto-aim), green diamond marker (`depthTest: false`), speed-reactive white streak trail, and kick glow flash.
- `src/celebration.js` — `GoalCelebration`: cyan net glow boost, pooled instanced particle burst, additive light beams, rising crystal spikes behind the goal, and sky constellation hologram.
- `src/audio.js` — `SoundFX`: Web Audio API procedural synthesizer for kick, post clang, save, goal chord, countdown beeps, quick chat, pass chime, and no-goal buzz.
- `src/ui.js` & `src/style.css` — Lobby/room-code UI, theme & low-graphics toggles, centered crosshair & charge power bar, team scoreboard & timer, `"Passes: X / REQUIRED"` pill, per-player stats HUD, debug overlay, quick-chat feed, banners, and round-end results table.

---

## (b) Hard Rules for All Future Work

1. **`server/` imports `src/config.js`**, so `src/config.js` must **never** use browser APIs (`window`, `document`, `navigator`, WebGL, etc.).
2. **Physics is authoritative in `server/physics.js`.** Any change to movement, kick, or keeper behavior must be mirrored in client prediction (`src/player.js`, `src/keeper.js`, `src/ball.js`) to avoid rubber-banding.
3. **Keep the core hook:** two attackers must pass before a goal counts (`PASS_CHAIN.requiredPasses`), and a save turns the shooter into the keeper.
4. **Stylized neon-arcade look, not photorealism.** No copyrighted assets, club names, or logos. Prefer procedural generation; any downloaded asset must be CC0 and listed in `CREDITS.md`.
5. **Never break low-graphics mode.** Target **60fps** on a mid-range laptop.

---

## (c) Status of the 15 Documented Weaknesses

1. **Client Prediction vs. Server Reconciliation Uses Input Replay (`src/main.js`)** — *Resolved*: Unacknowledged inputs (`pendingInputs` with `yaw`, movement, sprint/burst, slide/dive) are replayed on top of authoritative `snap.entities[myRole]` state.
2. **Gamepad Support in Online Client Loop (`src/input.js`, `src/main.js`)** — *Resolved*: `getP2Input()` is polled and merged cleanly with keyboard/mouse input (`mergeInputs`) plus right-stick camera look.
3. **Bot Teammate Passing (`server/physics.js`)** — *Resolved*: Bot attackers lead sprinting teammates by dynamic flight time, clamp targets outside `GOAL_ZONE`, and lob over keeper-obstructed passing lanes.
4. **Bot Goalkeeper Curved-Shot Prediction (`server/physics.js`)** — *Resolved*: `stepKeeper` anticipates `ball.afterTouchSteerX` scaled by difficulty (`rookie: 0.25`, `pro: 0.65`, `legend: 0.92`).
5. **Keeper Catch Timing Indicator (`src/keeper.js`, `src/characterRig.js`, `src/main.js`)** — *Resolved*: Cyan catch-ring + glove emissive flash during `[catchWindowStart, catchWindowEnd]` vs. amber parry-only indicator.
6. **Pointer-Lock Resume UX (`src/ui.js`, `src/camera.js`, `src/main.js`)** — *Resolved*: Dedicated `#btn-resume` + overlay backdrop click restores pointer lock in-place without restarting the match.
7. **Goal Celebration Replay Accuracy (`server/room.js`, `src/replay.js`, `src/main.js`)** — *Resolved*: `server/room.js` records a 30Hz authoritative `_replayBuffer` (~3s) and attaches `ev.replayFrames` to `goal` events for `ReplayManager.startGoalReplay()`.
8. **Attacker-to-Attacker Link Beam (`src/main.js`)** — *Resolved*: Replaced 1px `THREE.Line` with a reusable cylinder beam mesh (`CylinderGeometry`) oriented between `att1` and `att2`.
9. **Ball Tapered Ribbon Trail (`src/ball.js`)** — *Resolved*: Replaced 1px `THREE.Line` ball streak with a pre-allocated tapered triangle-strip ribbon mesh (`trailMesh`); sprint shoe puffs remain particle-based.
10. **Character Procedural Posing (`src/characterRig.js`, `src/main.js`)** — *Resolved*: Added torso/head aim look-at (`aimYawOffset`) and keeper ball-cradling arm pose (`isHoldingBall`).
11. **Ambient Stadium Audio (`src/audio.js`)** — *Resolved*: Filtered crowd noise bed, tension swells, near-miss groans, save/goal crowd reactions, turf/glass/post impacts, and adaptive music layers.
12. **After-Touch Curve Feedback (`src/ball.js`, `server/physics.js`, `server/room.js`, `src/main.js`)** — *Resolved*: Directional curve arrow (`curveArrow`) and trail tint driven by `afterTouchDir`.
13. **HUD Density & Responsiveness (`src/ui.js`, `src/style.css`, `src/main.js`)** — *Resolved*: `debugOverlay` hidden by default and toggleable via `F3`; contextual keyboard/gamepad hints; `@media (max-width: 1366px)` scaling for `1280×720`.
14. **Opposite-End Decorative Goal (`src/arena.js`)** — *Resolved*: Dimmed `+Z` backdrop frame placed behind the `+Z` glass so only the `-Z` goal reads as playable.
15. **Reconnect & In-Match Disconnect Recovery UI (`src/ui.js`, `src/main.js`, `src/net.js`)** — *Resolved*: Auto-reconnect overlay (3 attempts) using `reconnectToken` with manual Retry and Return to Lobby actions.

---

## (d) Bugs / Console Errors Observed

- **Live Browser Playtest Status (Step 1):** `npm run server` (`ws://localhost:8080`) and `npm run dev` (`http://localhost:5173/`) both started cleanly. However, the Chrome DevTools MCP connection could not attach because `C:\Users\Micro-Tech\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` was not found (Chrome remote debugging is not enabled). As a result, live browser screenshots and runtime DevTools console logs could not be captured in this pass.
- **Port 8080 Check Note:** Earlier during automated smoke testing, port `8080` was briefly occupied by an existing local process (`EADDRINUSE` when a second server instance was started); `npm run server` itself is running as a daemon now.
