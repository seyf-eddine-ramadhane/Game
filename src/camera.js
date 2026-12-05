import * as THREE from 'three';
import { ARENA, CAMERA, JUICE } from './config.js';

export class ThirdPersonCamera {
  constructor(camera, domElement, { usePointerLock = true } = {}) {
    this.camera = camera;
    this.domElement = domElement;
    this.usePointerLock = usePointerLock;

    // yaw = 0 looks toward -Z (the goal)
    this.yaw = 0;
    this.pitch = CAMERA.defaultPitch;
    this.isLocked = false;
    this.sensitivityScale = 1.0;
    this.invertY = false;
    this.shakeEnabled = true;
    this.shakeIntensity = 0;
    this.shakeTimer = 0;
    this.shakeDuration = 0.2;
    this.shakeDir = new THREE.Vector3();
    this.snapOffset = 0;

    this._pivot = new THREE.Vector3();
    this._desiredPos = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._snapTargetYaw = null;
    this._snapTargetPitch = null;
    this._snapTimer = 0;

    if (this.usePointerLock) {
      this._onMouseMove = (e) => {
        if (!this.isLocked) return;
        const sens = CAMERA.sensitivity * this.sensitivityScale;
        const ySign = this.invertY ? -1 : 1;
        this.yaw -= e.movementX * sens;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch + e.movementY * sens * ySign,
          CAMERA.minPitch,
          CAMERA.maxPitch
        );
      };

      this._onPointerLockChange = () => {
        this.isLocked = document.pointerLockElement === this.domElement;
        if (this.onLockChange) this.onLockChange(this.isLocked);
      };

      this._onPointerLockError = () => {
        this.isLocked = false;
        if (this.onLockError) this.onLockError();
      };

      document.addEventListener('mousemove', this._onMouseMove);
      document.addEventListener('pointerlockchange', this._onPointerLockChange);
      document.addEventListener('pointerlockerror', this._onPointerLockError);
    }
  }

  requestLock() {
    if (!this.usePointerLock || !this.domElement?.requestPointerLock) {
      return Promise.resolve(false);
    }
    try {
      const result = this.domElement.requestPointerLock();
      if (result && typeof result.then === 'function') {
        return result.then(() => true).catch((err) => {
          if (this.onLockError) this.onLockError(err);
          return false;
        });
      }
      return Promise.resolve(true);
    } catch (err) {
      if (this.onLockError) this.onLockError(err);
      return Promise.resolve(false);
    }
  }

  applyStickLook(lookX, lookY, dt) {
    if (lookX === 0 && lookY === 0) return;
    this.yaw -= lookX * CAMERA.gamepadLookSpeed * dt;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + lookY * CAMERA.gamepadLookSpeed * dt,
      CAMERA.minPitch,
      CAMERA.maxPitch
    );
  }

  getForwardXZ(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  getRightXZ(out = new THREE.Vector3()) {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
  }

  snapToBall(playerPos, ballPos, immediate = false) {
    const dx = ballPos.x - playerPos.x;
    const dz = ballPos.z - playerPos.z;
    const horizDist = Math.hypot(dx, dz);
    const targetYaw = horizDist > 0.05 ? Math.atan2(-dx, -dz) : this.yaw;

    const dy = ballPos.y - CAMERA.pivotHeight;
    const targetPitch = THREE.MathUtils.clamp(
      0.18 - Math.atan2(dy, Math.max(horizDist, 1.0)) * 0.65,
      CAMERA.minPitch,
      CAMERA.maxPitch
    );

    if (immediate) {
      this.yaw = targetYaw;
      this.pitch = targetPitch;
      this._snapTimer = 0;
    } else {
      this._snapTargetYaw = targetYaw;
      this._snapTargetPitch = targetPitch;
      this._snapTimer = 0.28;
    }
  }

  setShakeEnabled(enabled) {
    this.shakeEnabled = enabled;
    if (!enabled) {
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
    }
  }

  addShake(intensity, duration = 0.22, dir = null) {
    if (!this.shakeEnabled) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(duration, 0.05);
    this.shakeTimer = this.shakeDuration;
    if (dir) {
      this.shakeDir.set(dir.x || 0, 0, dir.z || 0).normalize();
    } else {
      this.shakeDir.set(0, 0, 0);
    }
  }

  triggerReleaseSnap() {
    this.snapOffset = JUICE.chargeSnapOffset;
  }

  updateFov(isSprinting, dt, chargeRatio = 0, isBursting = false, reduceMotion = false) {
    const bonus = reduceMotion
      ? 0
      : (isSprinting ? CAMERA.sprintFovBonus : 0) +
        (isBursting ? 3.5 : 0) +
        chargeRatio * JUICE.chargeFovBonus;
    const targetFov = CAMERA.fov + bonus;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(
        this.camera.fov,
        targetFov,
        Math.min(1, CAMERA.fovLerpSpeed * dt)
      );
      this.camera.updateProjectionMatrix();
    }
  }

  update(playerPos, dt, chargeRatio = 0) {
    if (this._snapTimer > 0 && this._snapTargetYaw !== null) {
      this._snapTimer = Math.max(0, this._snapTimer - dt);
      const t = 1 - Math.exp(-16 * dt);
      let diff = this._snapTargetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * t;
      this.pitch = THREE.MathUtils.lerp(this.pitch, this._snapTargetPitch, t);
    }

    const forward = this.getForwardXZ(this._forward);
    const right = this.getRightXZ(this._right);

    this._pivot
      .copy(playerPos)
      .addScaledVector(right, CAMERA.shoulderOffset);
    this._pivot.y += CAMERA.pivotHeight;

    this.snapOffset = THREE.MathUtils.lerp(this.snapOffset, 0, Math.min(1, 16 * dt));
    const effectiveDist =
      CAMERA.distance + chargeRatio * JUICE.chargePullback - this.snapOffset;

    const horizDist = Math.cos(this.pitch) * effectiveDist;
    const vertOffset = Math.sin(this.pitch) * effectiveDist;

    this._desiredPos
      .copy(this._pivot)
      .addScaledVector(forward, -horizDist);
    this._desiredPos.y += vertOffset;

    // Analytic camera collision avoidance against glass boards & bounds (pull inward along pivot->desired ray)
    const margin = 0.45;
    const maxX = ARENA.halfWidth - margin;
    const maxZ = ARENA.halfDepth - margin;
    const dx = this._desiredPos.x - this._pivot.x;
    const dy = this._desiredPos.y - this._pivot.y;
    const dz = this._desiredPos.z - this._pivot.z;
    let tHit = 1.0;

    if (this._desiredPos.x > maxX && dx > 0.001) tHit = Math.min(tHit, (maxX - this._pivot.x) / dx);
    if (this._desiredPos.x < -maxX && dx < -0.001) tHit = Math.min(tHit, (-maxX - this._pivot.x) / dx);
    if (this._desiredPos.z > maxZ && dz > 0.001) tHit = Math.min(tHit, (maxZ - this._pivot.z) / dz);
    if (this._desiredPos.z < -maxZ && dz < -0.001) tHit = Math.min(tHit, (-maxZ - this._pivot.z) / dz);
    if (this._desiredPos.y < 0.45 && dy < -0.001) tHit = Math.min(tHit, (0.45 - this._pivot.y) / dy);

    tHit = THREE.MathUtils.clamp(tHit, 0.15, 1.0);
    this._desiredPos.set(
      this._pivot.x + dx * tHit,
      Math.max(0.45, this._pivot.y + dy * tHit),
      this._pivot.z + dz * tHit
    );

    const alpha = 1 - Math.exp(-CAMERA.smoothFollow * dt);
    this.camera.position.lerp(this._desiredPos, alpha);

    if (this.shakeTimer > 0 && this.shakeEnabled) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / this.shakeDuration;
      const mag = this.shakeIntensity * decay;
      const dirKick = Math.sin(this.shakeTimer * 48) * mag * 0.9;
      this.camera.position.x += (Math.random() - 0.5) * 1.4 * mag + this.shakeDir.x * dirKick;
      this.camera.position.y += (Math.random() - 0.5) * 1.4 * mag;
      this.camera.position.z += (Math.random() - 0.5) * 1.4 * mag + this.shakeDir.z * dirKick;
      if (this.shakeTimer <= 0) this.shakeIntensity = 0;
    }

    this._lookTarget
      .copy(this._pivot)
      .addScaledVector(forward, 6.0);
    this._lookTarget.y -= Math.sin(this.pitch) * 2.2;
    this.camera.lookAt(this._lookTarget);
  }

  dispose() {
    if (this.usePointerLock) {
      document.removeEventListener('mousemove', this._onMouseMove);
      document.removeEventListener('pointerlockchange', this._onPointerLockChange);
      document.removeEventListener('pointerlockerror', this._onPointerLockError);
    }
  }
}
