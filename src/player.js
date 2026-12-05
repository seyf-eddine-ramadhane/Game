import * as THREE from 'three';
import { CharacterRig } from './characterRig.js';
import { ARENA, CALL_MARKER, COLORS, GOAL_ZONE, PLAYER, VISUALS } from './config.js';

function createNameTagSprite(label, colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  const colorStr = `#${colorHex.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = 'rgba(11, 14, 30, 0.78)';
  ctx.strokeStyle = colorStr;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(16, 8, 224, 48, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.position.set(0, 2.08, 0);
  return sprite;
}

function createCallSprite(colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const colorStr = `#${colorHex.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = 'rgba(11, 18, 32, 0.88)';
  ctx.strokeStyle = colorStr;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(16, 16, 224, 72, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colorStr;
  ctx.beginPath();
  ctx.moveTo(112, 88);
  ctx.lineTo(144, 88);
  ctx.lineTo(128, 112);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PASS!', 128, 53);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.35, 0.68, 1);
  sprite.visible = false;
  return sprite;
}

function createPassPopupSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(11, 24, 22, 0.9)';
  ctx.strokeStyle = '#39ff88';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(16, 12, 224, 68, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#39ff88';
  ctx.font = 'bold 36px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+1 PASS', 128, 47);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })
  );
  sprite.scale.set(1.4, 0.52, 1);
  sprite.visible = false;
  return sprite;
}

export class Player {
  constructor(scene, { color = COLORS.p1Body, spawn = PLAYER.p1Spawn, label = 'Player' } = {}) {
    this.spawn = spawn;
    this.character = new CharacterRig(scene, color, { isKeeper: false });
    this.mesh = this.character.root;
    this.position = this.mesh.position;
    this.velocity = new THREE.Vector3();

    this.stamina = PLAYER.maxStamina;
    this.burstTimer = 0;
    this.dribbleStance = false;
    this.dribbleMoveCooldown = 0;
    this.callTimer = 0;
    this.callTimeElapsed = 0;
    this.passPopupTimer = 0;

    // Ground contact / dribble stance ring
    this.ringMat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(PLAYER.radius * 0.95, PLAYER.radius * 1.18, 28),
      this.ringMat
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    this.mesh.add(ring);

    this.nameTag = createNameTagSprite(label, color);
    this.mesh.add(this.nameTag);

    this.callSprite = createCallSprite(color);
    this.callSprite.position.set(0, CALL_MARKER.heightOffset, 0);
    this.mesh.add(this.callSprite);

    this.passPopup = createPassPopupSprite();
    this.passPopup.position.set(0, 2.55, 0);
    this.mesh.add(this.passPopup);

    this.reset();
    scene.add(this.mesh);

    this._moveDir = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
  }

  reset() {
    this.position.set(this.spawn.x, this.spawn.y, this.spawn.z);
    this.velocity.set(0, 0, 0);
    this.mesh.rotation.y = 0;
    this.stamina = PLAYER.maxStamina;
    this.burstTimer = 0;
    this.dribbleStance = false;
    this.dribbleMoveCooldown = 0;
    this.callTimer = 0;
    this.passPopupTimer = 0;
    if (this.callSprite) this.callSprite.visible = false;
    if (this.passPopup) this.passPopup.visible = false;
  }

  triggerPassPopup() {
    this.passPopupTimer = 1.25;
    this.passPopup.position.y = 2.45;
    this.passPopup.visible = true;
  }

  updatePopups(dt) {
    if (this.passPopupTimer > 0) {
      this.passPopupTimer = Math.max(0, this.passPopupTimer - dt);
      this.passPopup.position.y += dt * 0.65;
      if (this.passPopupTimer <= 0) {
        this.passPopup.visible = false;
      }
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

  triggerCall() {
    this.callTimer = CALL_MARKER.duration;
    this.callTimeElapsed = 0;
    this.callSprite.visible = true;
  }

  getFacingXZ(out = new THREE.Vector3()) {
    return out
      .set(-Math.sin(this.mesh.rotation.y), 0, -Math.cos(this.mesh.rotation.y))
      .normalize();
  }

  update(input, cameraController, dt) {
    if (this.callTimer > 0) {
      this.callTimer = Math.max(0, this.callTimer - dt);
      this.callTimeElapsed += dt;
      this.callSprite.position.y =
        CALL_MARKER.heightOffset +
        Math.sin(this.callTimeElapsed * CALL_MARKER.bobSpeed) * CALL_MARKER.bobAmount;
      if (this.callTimer <= 0) {
        this.callSprite.visible = false;
      }
    }

    this.dribbleStance = Boolean(input.dribbleStance);
    this.ringMat.opacity = this.dribbleStance ? 0.9 : 0.42;

    if (this.dribbleMoveCooldown > 0) {
      this.dribbleMoveCooldown = Math.max(0, this.dribbleMoveCooldown - dt);
    }

    // Extra-effort burst (double-tap Shift / double-tap LB)
    if (
      input.burstTriggered &&
      this.burstTimer <= 0 &&
      this.stamina >= PLAYER.burstStaminaCost
    ) {
      this.stamina -= PLAYER.burstStaminaCost;
      this.burstTimer = PLAYER.burstDuration;
    }

    if (this.burstTimer > 0) {
      this.burstTimer = Math.max(0, this.burstTimer - dt);
    }

    const forward = cameraController.getForwardXZ(this._forward);
    const right = cameraController.getRightXZ(this._right);

    this._moveDir.set(0, 0, 0);
    this._moveDir.addScaledVector(forward, input.moveZ);
    this._moveDir.addScaledVector(right, input.moveX);

    const isMoving = this._moveDir.lengthSq() > 0.002;

    // Determine target speed & stamina usage
    let maxSpeed = PLAYER.walkSpeed;
    if (this.burstTimer > 0) {
      maxSpeed = PLAYER.burstSpeed;
    } else if (this.dribbleStance) {
      maxSpeed = PLAYER.dribbleStanceSpeed;
      this.stamina = Math.min(PLAYER.maxStamina, this.stamina + PLAYER.staminaRegen * dt);
    } else if (input.sprint && isMoving && this.stamina > 0.5) {
      maxSpeed = PLAYER.sprintSpeed;
      this.stamina = Math.max(0, this.stamina - PLAYER.sprintStaminaDrain * dt);
    } else {
      this.stamina = Math.min(PLAYER.maxStamina, this.stamina + PLAYER.staminaRegen * dt);
    }

    if (isMoving) {
      const inputMag = Math.min(1, this._moveDir.length());
      this._moveDir.normalize();
      const targetSpeed = maxSpeed * inputMag;

      this.velocity.x += this._moveDir.x * PLAYER.acceleration * dt;
      this.velocity.z += this._moveDir.z * PLAYER.acceleration * dt;

      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (horizSpeed > targetSpeed) {
        // Smoothly clamp/ease down to target speed (e.g. when burst ends or entering dribble stance)
        const clamped = THREE.MathUtils.lerp(horizSpeed, targetSpeed, Math.min(1, 14 * dt));
        const scale = clamped / horizSpeed;
        this.velocity.x *= scale;
        this.velocity.z *= scale;
      }

      // Smoothly rotate capsule to face movement direction
      const targetAngle = Math.atan2(-this._moveDir.x, -this._moveDir.z);
      let diff = targetAngle - this.mesh.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.mesh.rotation.y += diff * Math.min(1, PLAYER.turnSpeed * dt);
    } else {
      const damping = Math.exp(-PLAYER.damping * dt);
      this.velocity.x *= damping;
      this.velocity.z *= damping;
    }

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    this.clampToArena();
  }

  clampToArena() {
    const limitX = ARENA.halfWidth - PLAYER.radius - 0.16;
    const limitZ = ARENA.halfDepth - PLAYER.radius - 0.16;

    if (this.position.x < -limitX) {
      this.position.x = -limitX;
      this.velocity.x = 0;
    } else if (this.position.x > limitX) {
      this.position.x = limitX;
      this.velocity.x = 0;
    }

    if (this.position.z < -limitZ) {
      this.position.z = -limitZ;
      this.velocity.z = 0;
    } else if (this.position.z > limitZ) {
      this.position.z = limitZ;
      this.velocity.z = 0;
    }

    // Half-circle goal zone barrier (attackers cannot enter)
    const dx = this.position.x - GOAL_ZONE.centerX;
    const dz = this.position.z - GOAL_ZONE.centerZ;
    const minDist = GOAL_ZONE.radius + PLAYER.radius;
    if (dz >= 0) {
      const dist = Math.hypot(dx, dz);
      if (dist < minDist) {
        const nx = dist > 0.0001 ? dx / dist : 0;
        const nz = dist > 0.0001 ? dz / dist : 1;
        this.position.x = GOAL_ZONE.centerX + nx * minDist;
        this.position.z = GOAL_ZONE.centerZ + nz * minDist;
        const vn = this.velocity.x * nx + this.velocity.z * nz;
        if (vn < 0) {
          this.velocity.x -= vn * nx;
          this.velocity.z -= vn * nz;
        }
      }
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

export function resolvePlayerVsPlayer(p1, p2) {
  const minDist = PLAYER.radius * 2;
  const dx = p2.position.x - p1.position.x;
  const dz = p2.position.z - p1.position.z;
  const dist = Math.hypot(dx, dz);

  if (dist < minDist) {
    const nx = dist > 0.0001 ? dx / dist : 1;
    const nz = dist > 0.0001 ? dz / dist : 0;
    const push = (minDist - dist) * 0.5;

    p1.position.x -= nx * push;
    p1.position.z -= nz * push;
    p2.position.x += nx * push;
    p2.position.z += nz * push;

    p1.clampToArena();
    p2.clampToArena();
  }
}
