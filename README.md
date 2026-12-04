# REMATCH BOX

A stylized neon-arcade 3-player co-op 18-yard box football arena built with **Three.js**, **Vite**, and an authoritative **Node.js + WebSocket** server.

## Core Rules
- **Pass-Before-Goal:** Two attackers must complete at least `PASS_CHAIN.requiredPasses` (default `1`) before a goal counts.
- **Role Rotation on Save:** When the goalkeeper saves an on-target shot, the shooter becomes the goalkeeper and the keeper rotates to the attacker slot.
- **Half-Circle Goal Zone:** Attackers cannot enter the 5.5m semicircle zone; the goalkeeper cannot leave it.

## Quick Start (Local)
```bash
npm install
npm run server   # Starts authoritative WebSocket + static HTTP server on :8080
npm run dev      # Starts Vite dev server on :5173
```
- **Play Solo:** Click **Play Solo** in the menu (runs `server/room.js` + `server/physics.js` inside a browser Web Worker—no server required).
- **Play Online (3P):** Click **Play with Friends → Create Room**, then share the 4-letter code or `?room=CODE` link.

## Controls
- **Attacker:** `WASD` Move, `Shift` / `2x Shift` Sprint / Burst, `Ctrl` Dribble Stance, `Space` Dribble Move, `Hold LMB` Charge Shot, `F + LMB` Lob, `RMB` Short Pass, `A/D` After-Touch Curve, `Q/C/X` Skill Moves, `MMB` Call for Ball, `R` Ball Cam, `Tab` Swap Role, `1-4` Quick Chat.
- **Goalkeeper:** `WASD` Move, `Space` Dive, `E` Slide Tackle, `V` Grab/Throw, `LMB` Kick, `Q` Punch, `X` Long Throw.

## Deployment (Render / Fly.io / Railway)
A single Node process (`npm run server`) serves both the built Vite frontend (`dist/`) and WebSocket (`ws://` / `wss://`), plus `GET /health`.

- **Docker (Any host):**
  ```bash
  docker build -t rematch-box .
  docker run -p 8080:8080 rematch-box
  ```
- **Render:** Create a **Web Service**, set Build Command to `npm ci && npm run build`, Start Command to `npm run server`, and Health Check Path to `/health`.
- **Fly.io:** Run `fly launch` (detects `Dockerfile`), ensure internal port `8080` is exposed with TLS enabled (`wss://` works automatically).
- **Railway:** Connect the repo, set Build Command `npm ci && npm run build`, Start Command `npm run server`, and expose port `8080`.
