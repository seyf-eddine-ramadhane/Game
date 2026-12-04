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
- `src/main.js` — Client entry point: Three.js `WebGLRenderer`, `EffectComposer` + `UnrealBloomPass` (bypassed in Low Graphics mode), client-side prediction & reconciliation for the local player, snapshot interpolation for remote players/bots and ball, replay ring buffer & slow-mo replay camera, attacker link line, green/red goal frame glow, and event-driven audio/shake/hit-stop.
- `src/net.js` — `NetworkClient`: WebSocket connection, room create/join/role-swap/start/chat senders, and `getInterpolatedPair(55)` snapshot buffer.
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

## (c) 15 Most Noticeable Weaknesses (Ranked by Player Impact)

1. **Client Prediction vs. Server Reconciliation Uses Position Lerp Only (No Input Replay)** — *Netcode / Game Feel*
   - `src/main.js` reconciles by lerping `position` toward `snap.entities[myRole]` without replaying unacknowledged `inputSeq` inputs. Under >80ms ping, sprinting or diving feels slightly mushy or snaps back after `2.0m` error.
2. **No Gamepad Support in Online Client Loop** — *UX / Controls*
   - `src/main.js` only calls `inputManager.getP1Input()` and never reads `getP2Input()`, so a player wanting to play online with an Xbox/PlayStation controller cannot use it.
3. **Bot Teammate Passing Can Feel Telegraphed & Doesn't Lead Sprinting Targets Well** — *Bots*
   - In `server/physics.js`, the bot attacker passes with `teammate.x + teammate.vx * 0.25`, ignores whether the keeper is blocking the lane, and occasionally kicks into the goal-zone edge when positioned near `z = -9`.
4. **Bot Goalkeeper Predicts Only Linear X (Ignores After-Touch Curve)** — *Bots*
   - `stepKeeper` predicts `xPred` linearly at `botReactionDelay`; while beatable, the bot doesn't adjust laterally once a shot curves mid-air, making curved shots almost guaranteed goals against the bot.
5. **No Visual Indicator for Keeper Catch Timing Window** — *Game Feel / UX*
   - Catching requires colliding during `[catchWindowStart, catchWindowEnd]` (`0.05s–0.28s`), but there is no visual cue (e.g., glove flash or dive-ring pulse) showing the player when the catch window is active vs. parry-only.
6. **Pointer Lock Escapes Open the Pause Overlay Without Letting Player Re-Lock on Canvas Click** — *UX*
   - Pressing `Esc` shows `CLICK TO RESUME`, and clicking anywhere on the overlay *except* `#overlay-card` doesn't resume because `btnStart` is the only resume trigger, which confuses players used to clicking the viewport.
7. **Goal Celebration Replay Records Local Predicted/Interpolated Transforms Instead of Server Buffer** — *Netcode / Visuals*
   - During `GOAL_FREEZE`, `replayFrames` plays back locally recorded frames, which can have slight interpolation stutter or miss the exact frame the ball crossed the line if a snapshot arrived late.
8. **Attacker-to-Attacker Link Line Is a 1px WebGL Line** — *Visuals*
   - `THREE.LineBasicMaterial` (`linewidth` is clamped to `1px` in WebGL on Windows/ANGLE), so the glowing line between attackers is very thin and hard to notice during fast play compared to a slim ribbon/cylinder beam.
9. **Ball Trail & Sprint Shoe Trail Use 1px `THREE.Line` Instead of Tapered Ribbons** — *Visuals*
   - For the same WebGL `1px` line limitation, the white ball streak and neon shoe trail lack thickness and taper, reducing the sense of speed on powerful shots.
10. **Low-Poly Character Missing Procedural Arm/Head Aiming & Ball-Hold Pose** — *Visuals / Animation*
    - When the keeper holds the ball (`holdingBall = true`), the ball floats at `0.72m` in front without the keeper raising arms/gloves to cradle it; attackers also don't turn their torso/head toward the crosshair aim.
11. **Web Audio SFX Lack Ambient Stadium Hum, Crowd Reaction, and Grass/Glass Impacts** — *Audio*
    - `src/audio.js` covers kick, post, save, goal, pass, no-goal, countdown, and chat, but silent board/glass bounces and no subtle crowd/ambient bed make rallies feel quiet between kicks.
12. **No Visual Feedback on After-Touch Curve Direction** — *Game Feel*
    - Holding `A` or `D` after a kick curves the ball, but there's no spin-arrow, curve arc preview, or ball glow color shift to confirm after-touch is actively bending the shot.
13. **HUD Density in Bottom-Left & Top-Right Corners** — *UX*
    - With `statsHud`, `debugOverlay`, `controlsHint`, `stamina`, `roomBadge`, `roleBadge`, and `passChainPill` all visible simultaneously, smaller laptop screens (`1280×720`) can feel crowded; `debugOverlay` should be toggleable (`F3` or button).
14. **Opposite-End Visual Goal Frame (+Z) Can Confuse New Players** — *Visuals / UX*
    - Having an orange decorative goal frame behind the `+Z` glass (added for visual symmetry) can momentarily mislead a player into thinking they can score at both ends.
15. **No Reconnect / In-Match Disconnect Recovery UI** — *Netcode / UX*
    - If the WebSocket drops mid-match (`ws.onclose`), `roomBadge` simply stops updating and the player is stuck in the scene without a "Disconnected — Reconnect" prompt.

---

## (d) Bugs / Console Errors Observed

- **Live Browser Playtest Status (Step 1):** `npm run server` (`ws://localhost:8080`) and `npm run dev` (`http://localhost:5173/`) both started cleanly. However, the Chrome DevTools MCP connection could not attach because `C:\Users\Micro-Tech\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` was not found (Chrome remote debugging is not enabled). As a result, live browser screenshots and runtime DevTools console logs could not be captured in this pass.
- **Port 8080 Check Note:** Earlier during automated smoke testing, port `8080` was briefly occupied by an existing local process (`EADDRINUSE` when a second server instance was started); `npm run server` itself is running as a daemon now.
