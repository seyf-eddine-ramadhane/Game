import * as THREE from 'three';
import { CharacterRig } from './characterRig.js';
import { ARENA, BALL, COLORS, GOAL, GOAL_ZONE, KEEPER, VISUALS } from './config.js';

function createKeeperTag() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(11, 14, 30, 0.78)';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(16, 8, 224, 48, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KEEPER', 128, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.position.set(0, 2.15, 0);
  return sprite;
}

export class Goalkeeper {
  constructor(scene, onSave = null) {
    this.onSave = onSave;
    this.character = new CharacterRig(scene, COLORS.gkBody, { isKeeper: true });
    this.mesh = this.character.root;
    this.position = this.mesh.position;
    this.velocity = new THREE.Vector3();

    this.bodyPivot = this.character.bodyPivot;

    // Ground ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(KEEPER.radius * 0.95, KEEPER.radius * 1.2, 28),
      new THREE.MeshBasicMaterial({
        color: COLORS.gkBody,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    this.mesh.add(ring);

    this.nameTag = createKeeperTag();
    this.mesh.add(this.nameTag);

    this.mode = 'bot'; // 'bot' | 'human'
    this.holdingBall = false;
    this.diveTimer = 0;
    this.diveElapsed = 0;
    this.diveCooldown = 0;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.regrabLockTimer = 0;

    // Bot AI state
    this.botReactionTimer = 0;
    this.botHoldTimer = 0;

    this._moveDir = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._facing = new THREE.Vector3();
    this._actionDir = new THREE.Vector3();

    // Catch-window visual indicator ring (cyan during catch window, amber on parry-only)
    this.catchRingMat = new THREE.MeshBasicMaterial({
      color: 0x2ef2d0,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.catchRing = new THREE.Mesh(
      new THREE.RingGeometry(KEEPER.radius * 1.12, KEEPER.radius * 1.48, 28),
      this.catchRingMat
    );
    this.catchRing.rotation.x = -Math.PI / 2;
    this.catchRing.position.y = 0.04;
    this.catchRing.visible = false;
    this.mesh.add(this.catchRing);

    this.reset();
    scene.add(this.mesh);
  }

  setCatchWindowState(inCatchWindow, parryOnly = false) {
    if (inCatchWindow) {
      this.catchRing.visible = true;
      this.catchRingMat.color.setHex(0x2ef2d0);
      this.catchRingMat.opacity = 0.9;
      const pulse = 1.08 + Math.sin(performance.now() * 0.025) * 0.08;
      this.catchRing.scale.setScalar(pulse);
    } else if (parryOnly) {
      this.catchRing.visible = true;
      this.catchRingMat.color.setHex(0xfbbf24);
      this.catchRingMat.opacity = 0.42;
      this.catchRing.scale.setScalar(1.0);
    } else {
      this.catchRing.visible = false;
    }
  }

  updateNameTag(cameraPos, visible = true) {
    this.nameTag.visible = visible;
    if (!visible) return;
    const dist = cameraPos.distanceTo(this.position);
    const s = THREE.MathUtils.clamp(
      VISUALS.nameTagBaseScale / (1 + dist * VISUALS.nameTagDistFactor),
      VISUALS.nameTagMinScale,
      VISUALS.nameTagMaxScale
    );
    this.nameTag.scale.set(s * 1.5, s * 0.38, 1);
  }

  setMode(mode) {
    this.mode = mode === 'human' ? 'human' : 'bot';
  }

  reset(ball = null) {
    this.position.set(KEEPER.spawn.x, KEEPER.spawn.y, KEEPER.spawn.z);
    this.velocity.set(0, 0, 0);
    // Face +Z (toward the pitch)
    this.mesh.rotation.y = Math.PI;
    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.position.set(0, 0, 0);

    if (ball && ball.heldBy === this) {
      ball.heldBy = null;
    }
    this.holdingBall = false;
    this.diveTimer = 0;
    this.diveElapsed = 0;
    this.diveCooldown = 0;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.regrabLockTimer = 0;
    this.botReactionTimer = 0;
    this.botHoldTimer = 0;
    if (this.catchRing) this.catchRing.visible = false;
  }

  getFacingXZ(out = new THREE.Vector3()) {
    return out
      .set(-Math.sin(this.mesh.rotation.y), 0, -Math.cos(this.mesh.rotation.y))
      .normalize();
  }

  _startDive(dirXZ) {
    if (this.diveCooldown > 0 || this.diveTimer > 0 || this.slideTimer > 0 || this.holdingBall) {
      return false;
    }
    const dir = this._actionDir.copy(dirXZ).setY(0);
    if (dir.lengthSq() < 0.001) {
      this.getFacingXZ(dir);
    } else {
      dir.normalize();
    }

    this.velocity.x = dir.x * KEEPER.diveSpeed;
    this.velocity.z = dir.z * KEEPER.diveSpeed;
    this.velocity.y = KEEPER.diveLift;

    this.mesh.rotation.y = Math.atan2(-dir.x, -dir.z);
    this.diveTimer = KEEPER.diveDuration;
    this.diveElapsed = 0;
    this.diveCooldown = KEEPER.diveCooldown;
    return true;
  }

  _startSlide(dirXZ) {
    if (this.slideCooldown > 0 || this.slideTimer > 0 || this.diveTimer > 0 || this.holdingBall) {
      return false;
    }
    const dir = this._actionDir.copy(dirXZ).setY(0);
    if (dir.lengthSq() < 0.001) {
      this.getFacingXZ(dir);
    } else {
      dir.normalize();
    }

    this.velocity.x = dir.x * KEEPER.slideSpeed;
    this.velocity.z = dir.z * KEEPER.slideSpeed;
    this.mesh.rotation.y = Math.atan2(-dir.x, -dir.z);
    this.slideTimer = KEEPER.slideDuration;
    this.slideCooldown = KEEPER.slideCooldown;
    return true;
  }

  _releaseBall(ball, aimDir, speed, lift) {
    if (!this.holdingBall) return;
    this.holdingBall = false;
    ball.heldBy = null;
    this.regrabLockTimer = 0.35;
    ball.kick(aimDir, speed, lift, null);
  }

  updateHuman(input, cameraController, ball, raycastTargets, dt) {
    this._tickTimers(dt);

    const forward = cameraController.getForwardXZ(this._forward);
    const right = cameraController.getRightXZ(this._right);

    this._moveDir.set(0, 0, 0);
    this._moveDir.addScaledVector(forward, input.moveZ);
    this._moveDir.addScaledVector(right, input.moveX);

    // Space = dive toward aimed direction (camera-relative)
    if (input.dribbleMoveTriggered) {
      const diveDir = this._moveDir.lengthSq() > 0.01 ? this._moveDir : forward;
      this._startDive(diveDir);
    }

    // E = sliding tackle
    if (input.slideTriggered) {
      const slideDir = this._moveDir.lengthSq() > 0.01 ? this._moveDir : forward;
      this._startSlide(slideDir);
    }

    // V = grab / push, or throw if holding
    if (input.grabThrowTriggered) {
      if (this.holdingBall) {
        const aimDir = ball.getCrosshairAimDirection(cameraController, raycastTargets);
        this._releaseBall(ball, aimDir, KEEPER.throwSpeed, KEEPER.throwLift);
      } else {
        this._tryGrabOrPush(ball, forward);
      }
    }

    // Left mouse = kick when holding ball
    if (input.kickReleaseRatio !== null && this.holdingBall) {
      const aimDir = ball.getCrosshairAimDirection(cameraController, raycastTargets);
      const speed = THREE.MathUtils.lerp(KEEPER.throwSpeed, KEEPER.kickSpeed, input.kickReleaseRatio);
      const lift = THREE.MathUtils.lerp(KEEPER.throwLift, KEEPER.kickLift, input.kickReleaseRatio);
      this._releaseBall(ball, aimDir, speed, lift);
    }

    // Movement when not mid-dive or mid-slide
    if (this.diveTimer <= 0 && this.slideTimer <= 0) {
      if (this._moveDir.lengthSq() > 0.002) {
        this._moveDir.normalize();
        this.velocity.x += this._moveDir.x * KEEPER.acceleration * dt;
        this.velocity.z += this._moveDir.z * KEEPER.acceleration * dt;
        const speed = Math.hypot(this.velocity.x, this.velocity.z);
        if (speed > KEEPER.moveSpeed) {
          const s = KEEPER.moveSpeed / speed;
          this.velocity.x *= s;
          this.velocity.z *= s;
        }
        const targetAngle = Math.atan2(-this._moveDir.x, -this._moveDir.z);
        let diff = targetAngle - this.mesh.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.mesh.rotation.y += diff * Math.min(1, 14 * dt);
      } else {
        const damp = Math.exp(-KEEPER.damping * dt);
        this.velocity.x *= damp;
        this.velocity.z *= damp;
      }
    }

    // Face camera direction while holding ball so aiming feels natural
    if (this.holdingBall) {
      this.mesh.rotation.y = Math.atan2(-forward.x, -forward.z);
    }

    this._integrateAndPose(ball, dt);
  }

  updateBot(ball, dt) {
    this._tickTimers(dt);

    // If holding ball, wait briefly then clear toward midfield
    if (this.holdingBall) {
      this.velocity.set(0, 0, 0);
      this.mesh.rotation.y = Math.PI; // Face +Z
      this.botHoldTimer += dt;
      if (this.botHoldTimer >= KEEPER.botHoldReleaseDelay) {
        this.botHoldTimer = 0;
        const clearDir = new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.25, 1).normalize();
        this._releaseBall(ball, clearDir, KEEPER.throwSpeed, KEEPER.throwLift);
      }
      this._integrateAndPose(ball, dt);
      return;
    }

    // Track along goal line
    const maxLineX = GOAL.width / 2 - 0.55;
    let targetX = THREE.MathUtils.clamp(ball.position.x, -maxLineX, maxLineX);

    // Check if a shot is coming toward goal
    const shotIncoming =
      ball.velocity.z < -KEEPER.botShotSpeedThreshold &&
      ball.position.z < 6.0 &&
      ball.position.z > GOAL.zLine;

    if (shotIncoming) {
      const timeToGoal = Math.max(0.05, (KEEPER.spawn.z - ball.position.z) / ball.velocity.z);
      const predictedX = ball.position.x + ball.velocity.x * timeToGoal;
      targetX = THREE.MathUtils.clamp(predictedX, -maxLineX, maxLineX);

      this.botReactionTimer += dt;
      if (
        this.botReactionTimer >= KEEPER.botReactionDelay &&
        Math.abs(targetX - this.position.x) > 1.15
      ) {
        const diveDir = new THREE.Vector3(Math.sign(targetX - this.position.x), 0, 0);
        this._startDive(diveDir);
        this.botReactionTimer = 0;
      }
    } else {
      this.botReactionTimer = 0;
    }

    if (this.diveTimer <= 0 && this.slideTimer <= 0) {
      const dx = targetX - this.position.x;
      const dz = KEEPER.spawn.z - this.position.z;
      const desiredVx = THREE.MathUtils.clamp(dx * 5.0, -KEEPER.botMoveSpeed, KEEPER.botMoveSpeed);
      const desiredVz = THREE.MathUtils.clamp(dz * 4.0, -KEEPER.botMoveSpeed, KEEPER.botMoveSpeed);

      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, desiredVx, Math.min(1, 10 * dt));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, desiredVz, Math.min(1, 10 * dt));
      this.mesh.rotation.y = Math.PI;
    }

    this._integrateAndPose(ball, dt);
  }

  _tryGrabOrPush(ball, forward) {
    if (this.regrabLockTimer > 0) return;
    const dx = ball.position.x - this.position.x;
    const dz = ball.position.z - this.position.z;
    const distXZ = Math.hypot(dx, dz);

    if (distXZ <= KEEPER.grabRange && ball.position.y <= 1.65) {
      const speed = ball.velocity.length();
      if (speed < 14.0) {
        this.holdingBall = true;
        ball.heldBy = this;
        ball.velocity.set(0, 0, 0);
      } else {
        // Too fast to clean-grab with V: push/parry it forward
        ball.kick(forward, KEEPER.parrySpeedMin, 2.5, null);
      }
    }
  }

  _tickTimers(dt) {
    if (this.diveCooldown > 0) this.diveCooldown = Math.max(0, this.diveCooldown - dt);
    if (this.slideCooldown > 0) this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    if (this.regrabLockTimer > 0) this.regrabLockTimer = Math.max(0, this.regrabLockTimer - dt);

    if (this.diveTimer > 0) {
      this.diveTimer = Math.max(0, this.diveTimer - dt);
      this.diveElapsed += dt;
    }
    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }
  }

  _integrateAndPose(ball, dt) {
    // Vertical arc during dive
    if (this.position.y > 0 || this.velocity.y > 0) {
      this.velocity.y -= 18.0 * dt;
      this.position.y += this.velocity.y * dt;
      if (this.position.y <= 0) {
        this.position.y = 0;
        this.velocity.y = 0;
      }
    }

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    // Friction during dive/slide
    if (this.diveTimer > 0 || this.slideTimer > 0) {
      const drag = Math.exp(-3.2 * dt);
      this.velocity.x *= drag;
      this.velocity.z *= drag;
    }

    // Clamp inside half-circle goal zone (keeper can never leave)
    const minZ = GOAL_ZONE.centerZ + KEEPER.radius + 0.05;
    if (this.position.z < minZ) {
      this.position.z = minZ;
      if (this.velocity.z < 0) this.velocity.z = 0;
    }
    const zdx = this.position.x - GOAL_ZONE.centerX;
    const zdz = this.position.z - GOAL_ZONE.centerZ;
    const maxDist = GOAL_ZONE.radius - KEEPER.radius;
    const zDist = Math.hypot(zdx, zdz);
    if (zDist > maxDist && zDist > 0.0001) {
      const nx = zdx / zDist;
      const nz = zdz / zDist;
      this.position.x = GOAL_ZONE.centerX + nx * maxDist;
      this.position.z = GOAL_ZONE.centerZ + nz * maxDist;
      const vn = this.velocity.x * nx + this.velocity.z * nz;
      if (vn > 0) {
        this.velocity.x -= vn * nx;
        this.velocity.z -= vn * nz;
      }
    }

    // Visual dive / slide pose
    if (this.diveTimer > 0) {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, -1.25, Math.min(1, 16 * dt));
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0.35, Math.min(1, 16 * dt));
    } else if (this.slideTimer > 0) {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 1.15, Math.min(1, 18 * dt));
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0.25, Math.min(1, 18 * dt));
    } else {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 0, Math.min(1, 14 * dt));
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0, Math.min(1, 14 * dt));
    }

    // Ball interaction
    this.interactWithBall(ball);
  }

  interactWithBall(ball) {
    if (this.holdingBall) {
      const facing = this.getFacingXZ(this._facing);
      ball.position.set(
        this.position.x + facing.x * 0.72,
        this.position.y + 1.05,
        this.position.z + facing.z * 0.72
      );
      ball.velocity.set(0, 0, 0);
      ball.afterTouchTimer = 0;
      return;
    }

    if (this.regrabLockTimer > 0 || ball.heldBy) return;

    const hitRadius =
      this.slideTimer > 0 ? KEEPER.slideBlockRadius : KEEPER.radius + (this.diveTimer > 0 ? 0.32 : 0.08);
    const minDist = hitRadius + BALL.radius;

    const dx = ball.position.x - this.position.x;
    const dz = ball.position.z - this.position.z;
    const distXZ = Math.hypot(dx, dz);
    const keeperTop = this.position.y + KEEPER.bodyHeight + KEEPER.radius * 2 + (this.diveTimer > 0 ? 0.35 : 0);

    if (distXZ < minDist && ball.position.y < keeperTop + BALL.radius) {
      // Catch only if dive timing is right!
      const inCatchWindow =
        this.diveTimer > 0 &&
        this.diveElapsed >= KEEPER.catchWindowStart &&
        this.diveElapsed <= KEEPER.catchWindowEnd;

      if (inCatchWindow) {
        this.holdingBall = true;
        ball.heldBy = this;
        ball.velocity.set(0, 0, 0);
        ball.afterTouchTimer = 0;
        if (this.onSave) this.onSave(true);
        return;
      }

      // Otherwise parry / block
      const nx = distXZ > 0.0001 ? dx / distXZ : 0;
      const nz = distXZ > 0.0001 ? dz / distXZ : 1;
      const overlap = minDist - distXZ;
      ball.position.x += nx * overlap;
      ball.position.z += nz * overlap;

      const vn = ball.velocity.x * nx + ball.velocity.z * nz;
      if (vn < 0) {
        const impulse = -(1 + KEEPER.parryRestitution) * vn;
        ball.velocity.x += nx * impulse;
        ball.velocity.z += nz * impulse;
        if (this.onSave && Math.abs(vn) > 3.5) {
          this.onSave(false);
        }
      }
      const outSpeed = Math.hypot(ball.velocity.x, ball.velocity.z);
      if (outSpeed < KEEPER.parrySpeedMin) {
        ball.velocity.x = nx * KEEPER.parrySpeedMin;
        ball.velocity.z = nz * KEEPER.parrySpeedMin;
      }
      ball.velocity.y = Math.max(ball.velocity.y, 2.8);
      ball.afterTouchTimer = 0;
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.character?.dispose?.();
    this.mesh.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.map) m.map.dispose();
        m.dispose();
      }
    });
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
  }
}
