# REMATCH BOX — Development Progress

## Phase 1: Characters and Animation
- Upgraded `src/character.js` with rounded `CapsuleGeometry` limbs, torso, shorts, socks, boots with glowing soles, and 4 head styles (`spiky`, `helmet`, `mohawk`, `headband`).
- Added procedural numbered jersey textures with 6 kit patterns (`solid`, `stripes`, `sash`, `hoops`, `chevron`, `split`) and 3 boot-glow colors in `src/config.js` (`COSMETICS`).
- Implemented layered animations: idle breathing, turn lean, dribble touches, kick wind-up/follow-through, pass, bicycle kick, slide, keeper dive, catch, throw, and 3 goal celebration poses.
- Added soft radial contact blob shadows (active in low-graphics mode) and subtle jersey emissive rim highlight.
- Verified with `npm run build` (0 errors). Live browser screenshots pending Chrome remote debugging (`DevToolsActivePort` unavailable).

## Phase 2: Arena and Atmosphere
- Added tiered stadium ring with instanced animated crowd (1 draw call), 4 floodlight towers with light cones, generic neon LED boards, and live jumbotron (`src/arena.js`).
- Added turf wear patches near goal/center, pulsing goal zone when pass chain unlocks, and physically rippling goal net vertices (`triggerNetRipple()`).
- Upgraded `src/themes.js` with volcano embers & beat-pulsing lava, frozen forest falling snow & aurora ribbon, and space nebula shader & rotating ringed planet, with full geometry + material disposal on theme switch.
- Added Low / Medium / High quality selector alongside Low Graphics toggle.
- Verified with `npm run build` (0 errors).

## Phase 3: Goal Moments, Replay, Results
- Replaced frame-capped replay with time-based `ReplayManager` (`src/replay.js`) recording a 3.5-second window with smooth frame interpolation, slow-motion on the strike, 3 broadcast camera angles, and a skip option (`Space` / click).
- Added team-colored confetti particles in `src/celebration.js` and Play-of-the-Match background auto-replay on the results screen.
- Added `goalTimeline`, MVP calculation, and prominent `REMATCH` button in `server/room.js` and `src/ui.js`.
- Verified with `npm run build` (0 errors) and 5 consecutive goal/freeze/reset/rematch loops (`5_LOOPS_OK`).

## Phase 4: UI and Menus
- Redesigned `src/ui.js` and `src/style.css` with tabbed Main Menu (`Play`, `Play with Friends`, `Settings`), player name persistence, animated `menuCam` arena fly-around background, and responsive `@media (max-width: 900px)` rules.
- Added Lobby ready states, kit color swatches, `Copy Link` (`?room=CODE` auto-join), ping indicator (`ping`/`pong` RTT), and designed error/connection states (`ROOM_NOT_FOUND`, `ROOM_FULL`, reconnecting).
- Upgraded HUD with SVG circular stamina meter, contextual control hints that fade after 10s, and Settings for mouse sensitivity, Invert-Y, key rebinding, colorblind-safe palette, larger HUD, and gamepad menu navigation.
- Verified with `npm run build` (0 errors).

## Phase 5: Depth and Replay Value
- Added 4 game modes (`classic`, `survival` +18s/goal, `time_attack` 120s, `skills` with combo/bicycle/long-range bonuses) and 5 server-authoritative lobby modifiers (`golden_ball`, `shrinking_goal`, `moving_goal`, `low_gravity`, `fast_ball`).
- Created `src/progression.js` (`localStorage` XP/levels, daily challenges, personal records, achievements, unlockable kits/boots).
- Added 3 attacker skill moves (`Q` Stepover, `C` Roulette, `X` Nutmeg) + Keeper Punch (`Q`) and Long Throw (`X`), mirrored in `server/physics.js` and `src/character.js`.
- **Balance Report**: Bumped `PLAYER.walkSpeed` (`7.8 → 8.0`), `sprintSpeed` (`11.8 → 12.2`), `burstSpeed` (`16.4 → 16.8`), and `staminaRegen` (`22 → 23`) while lowering `sprintStaminaDrain` (`18 → 17`) and `burstStaminaCost` (`28 → 26`) so attackers can chain passes and still have burst stamina to attack the open corner against Pro/Legend keepers.
- Verified with `npm run build` (0 errors) and server mode/modifier test (`MODES_OK`).

## Phase 6: Netcode and Deployment
- Reduced snapshot bandwidth in `server/room.js` by sending compact rounded (`r2`) fields only.
- Added adaptive jitter-based interpolation delay in `src/net.js`, sequence-number (`lastSeq`) reconciliation in `src/main.js`, and simulated latency/packet-loss debug options (`simLatencyMs`, `simLossPct`).
- Added 15-second role-preserving reconnect tokens (`reconnectToken`), `4096` byte `maxPayload`, per-socket rate limiting (90 msg/s), per-IP room cap (3), and input validation/clamping.
- Unified HTTP + WebSocket server in `server/index.js` (serving `dist/`, `/health` endpoint, `ws://`/`wss://` support) and added `Dockerfile`.
- Verified with `npm run build`, `/health` (`ok`), 3-client 100ms/200ms join, and `reconnectToken` role restoration (`RECONNECT_OK att1 P1`).
