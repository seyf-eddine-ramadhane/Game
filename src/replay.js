import * as THREE from 'three';

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class ReplayManager {
  constructor(windowMs = 3500) {
    this.windowMs = windowMs;
    this.frames = [];
    this.active = false;
    this.playbackFrames = [];
    this.bestGoalFrames = [];
    this.cursorMs = 0;
    this.durationMs = 0;
    this.isPotmLoop = false;
    this.camMode = 0; // 0: Auto, 1: Sideline, 2: Striker, 3: Goal Line
  }

  cycleCameraMode() {
    this.camMode = (this.camMode + 1) % 4;
    return this.getCameraLabel();
  }

  getCameraLabel() {
    return ['Auto', 'Sideline', 'Striker', 'Goal Line'][this.camMode] || 'Auto';
  }

  record(ball, entities) {
    const now = performance.now();
    this.frames.push({
      t: now,
      ballPos: ball.position.clone(),
      ballQuat: ball.mesh.quaternion.clone(),
      att1Pos: entities.att1.position.clone(),
      att1RotY: entities.att1.mesh.rotation.y,
      att2Pos: entities.att2.position.clone(),
      att2RotY: entities.att2.mesh.rotation.y,
      gkPos: entities.gk.position.clone(),
      gkRotY: entities.gk.mesh.rotation.y,
    });

    const cutoff = now - this.windowMs;
    while (this.frames.length > 2 && this.frames[0].t < cutoff) {
      this.frames.shift();
    }
  }

  clearBuffer() {
    this.frames = [];
  }

  startGoalReplay(serverFrames = null) {
    if (Array.isArray(serverFrames) && serverFrames.length >= 2) {
      const baseT = serverFrames[0].t;
      const q = new THREE.Quaternion();
      this.playbackFrames = serverFrames.map((f) => ({
        t: (f.t - baseT) * 1000,
        ballPos: new THREE.Vector3(f.b[0], f.b[1], f.b[2]),
        ballQuat: q.clone(),
        att1Pos: new THREE.Vector3(f.e.att1[0], f.e.att1[1], f.e.att1[2]),
        att1RotY: f.e.att1[3],
        att2Pos: new THREE.Vector3(f.e.att2[0], f.e.att2[1], f.e.att2[2]),
        att2RotY: f.e.att2[3],
        gkPos: new THREE.Vector3(f.e.gk[0], f.e.gk[1], f.e.gk[2]),
        gkRotY: f.e.gk[3],
      }));
    } else {
      if (this.frames.length < 2) return false;
      const baseT = this.frames[0].t;
      this.playbackFrames = this.frames.map((f) => ({
        t: f.t - baseT,
        ballPos: f.ballPos.clone(),
        ballQuat: f.ballQuat.clone(),
        att1Pos: f.att1Pos.clone(),
        att1RotY: f.att1RotY,
        att2Pos: f.att2Pos.clone(),
        att2RotY: f.att2RotY,
        gkPos: f.gkPos.clone(),
        gkRotY: f.gkRotY,
      }));
    }
    this.bestGoalFrames = this.playbackFrames;
    this.durationMs = this.playbackFrames[this.playbackFrames.length - 1].t;
    this.cursorMs = 0;
    this.active = true;
    this.isPotmLoop = false;
    return true;
  }

  startPlayOfTheMatch() {
    if (this.bestGoalFrames.length < 2) return false;
    this.playbackFrames = this.bestGoalFrames;
    this.durationMs = this.playbackFrames[this.playbackFrames.length - 1].t;
    this.cursorMs = 0;
    this.active = true;
    this.isPotmLoop = true;
    return true;
  }

  stop() {
    this.active = false;
    this.isPotmLoop = false;
  }

  update(dt, ball, entities, replayCam) {
    if (!this.active || this.playbackFrames.length < 2) return false;

    const progress = this.durationMs > 0 ? this.cursorMs / this.durationMs : 1;
    // Slow-motion on the strike (final 35% of the replay)
    const speedScale = progress > 0.65 ? 0.45 : 0.85;
    this.cursorMs += dt * 1000 * speedScale;

    if (this.cursorMs >= this.durationMs) {
      if (this.isPotmLoop) {
        this.cursorMs = 0;
      } else {
        this.active = false;
        return false;
      }
    }

    // Binary/linear search for surrounding frames
    let idx = 0;
    while (idx < this.playbackFrames.length - 2 && this.playbackFrames[idx + 1].t < this.cursorMs) {
      idx++;
    }
    const a = this.playbackFrames[idx];
    const b = this.playbackFrames[idx + 1];
    const span = Math.max(1, b.t - a.t);
    const alpha = THREE.MathUtils.clamp((this.cursorMs - a.t) / span, 0, 1);

    ball.position.lerpVectors(a.ballPos, b.ballPos, alpha);
    ball.mesh.quaternion.slerpQuaternions(a.ballQuat, b.ballQuat, alpha);
    entities.att1.position.lerpVectors(a.att1Pos, b.att1Pos, alpha);
    entities.att1.mesh.rotation.y = lerpAngle(a.att1RotY, b.att1RotY, alpha);
    entities.att2.position.lerpVectors(a.att2Pos, b.att2Pos, alpha);
    entities.att2.mesh.rotation.y = lerpAngle(a.att2RotY, b.att2RotY, alpha);
    entities.gk.position.lerpVectors(a.gkPos, b.gkPos, alpha);
    entities.gk.mesh.rotation.y = lerpAngle(a.gkRotY, b.gkRotY, alpha);

    // 3 broadcast camera angles (auto-cycled or manually selected via 'C')
    const mode =
      this.camMode === 0
        ? progress < 0.4
          ? 1
          : progress < 0.75
          ? 2
          : 3
        : this.camMode;
    if (mode === 1) {
      // Angle 1: Wide sideline broadcast
      replayCam.position.set(10.5, 5.2, ball.position.z + 6.5);
    } else if (mode === 2) {
      // Angle 2: Striker follow angle
      replayCam.position.set(
        THREE.MathUtils.clamp(ball.position.x - 4.2, -11, 11),
        2.8,
        ball.position.z + 5.8
      );
    } else {
      // Angle 3: Low behind-the-goal angle
      replayCam.position.set(ball.position.x * 0.4, 2.2, -19.5);
    }
    replayCam.lookAt(ball.position);
    return true;
  }
}
