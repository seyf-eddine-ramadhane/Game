import * as THREE from 'three';
import { ARENA, BALL, BALL_VFX, COLORS, FEEL, GOAL, JUICE, PLAYER, POSSESSION } from './config.js';

function createBallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f2f7fa';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Asymmetric high-contrast hex/panel blocks so spin is unmistakable
  ctx.fillStyle = '#11182c';
  for (let i = 0; i < 6; i++) {
    const x = i * 86;
    const y = i % 2 === 0 ? 28 : 136;
    ctx.fillRect(x + 14, y, 48, 56);
  }

  ctx.strokeStyle = '#2ef2d0';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, canvas.height * 0.5);
  ctx.lineTo(canvas.width, canvas.height * 0.5);
  ctx.stroke();

  ctx.strokeStyle = '#ff7b3d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, canvas.height * 0.22);
  ctx.lineTo(canvas.width, canvas.height * 0.22);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Ball {
  constructor(scene, onGoal, onPostHit = null) {
    this.onGoal = onGoal;
    this.onPostHit = onPostHit;
    this.scored = false;
    this.afterTouchTimer = 0;
    this.afterTouchOwner = null; // { cameraController, moveX }
    this.heldBy = null;
    this.ownerPlayer = null;

    const geo = new THREE.SphereGeometry(BALL.radius, 28, 20);
    const mat = new THREE.MeshStandardMaterial({
      map: createBallTexture(),
      roughness: 0.35,
      metalness: 0.1,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;

    this.position = this.mesh.position;
    this.velocity = new THREE.Vector3();

    this._rollAxis = new THREE.Vector3();
    this._curveRight = new THREE.Vector3();
    this._facing = new THREE.Vector3();
    this._targetHold = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._ndcCenter = new THREE.Vector2(0, 0);
    this._aimPoint = new THREE.Vector3();
    this._aimDir = new THREE.Vector3();
    this._segA = new THREE.Vector3();
    this._segB = new THREE.Vector3();
    this._segAB = new THREE.Vector3();
    this._segAP = new THREE.Vector3();
    this._closest = new THREE.Vector3();

    this.reset();
    scene.add(this.mesh);

    // Tapered ribbon motion trail (zero per-frame allocations)
    this._trailCount = BALL_VFX.streakLength || FEEL.trailLength;
    this._trailPositions = new Float32Array(this._trailCount * 3);
    this._ribbonVerts = new Float32Array(this._trailCount * 2 * 3);
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', new THREE.BufferAttribute(this._ribbonVerts, 3));
    const indices = [];
    for (let i = 0; i < this._trailCount - 1; i++) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
    ribbonGeo.setIndex(indices);
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.trailMesh = new THREE.Mesh(ribbonGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;
    scene.add(this.trailMesh);

    // Directional after-touch curve indicator arrow
    this.curveArrowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.curveArrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 8), this.curveArrowMat);
    this.curveArrow.visible = false;
    scene.add(this.curveArrow);
    this._afterTouchDir = 0;

    // Green diamond/bracket marker visible even when ball is far away
    const markerGeo = new THREE.RingGeometry(0.38, 0.48, 4);
    const markerMat = new THREE.MeshBasicMaterial({
      color: BALL_VFX.markerColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.marker = new THREE.Mesh(markerGeo, markerMat);
    this.marker.renderOrder = 10;
    scene.add(this.marker);

    // Powerful kick glow flash
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.flashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), this.flashMat);
    this.flashTimer = 0;
    scene.add(this.flashMesh);

    // Charged-shot glowing aura around ball
    this.auraMat = new THREE.MeshBasicMaterial({
      color: 0x39ff88,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL.radius * 1.65, 16, 12), this.auraMat);
    scene.add(this.auraMesh);

    this._squash = 0;
    this._trailColorLow = new THREE.Color(0x7ce8ff);
    this._trailColorMid = new THREE.Color(0xffd166);
    this._trailColorHigh = new THREE.Color(0xffffff);

    this._resetTrail();
  }

  triggerSquash(amount = JUICE.ballSquashAmount) {
    this._squash = Math.max(this._squash, amount);
  }

  triggerKickFlash(power = 0.7) {
    this.triggerSquash(JUICE.ballSquashAmount * (0.5 + power * 0.6));
    if (power < 0.4) return;
    this.flashTimer = BALL_VFX.flashDuration;
    this.flashMesh.position.copy(this.position);
    this.flashMesh.scale.setScalar(0.6);
    this.flashMat.opacity = 0.85;
  }

  updateVFX(cameraPos, speed, dt) {
    // Squash-and-stretch recovery
    if (this._squash > 0.002) {
      this._squash = THREE.MathUtils.lerp(this._squash, 0, Math.min(1, JUICE.ballSquashRecover * dt));
      const sy = 1 - this._squash;
      const sxz = 1 + this._squash * 0.55;
      this.mesh.scale.set(sxz, sy, sxz);
    } else {
      this.mesh.scale.set(1, 1, 1);
    }

    // Update green diamond marker facing camera & scaling slightly with distance
    this.marker.position.set(
      this.position.x,
      this.position.y + BALL_VFX.markerHeightOffset,
      this.position.z
    );
    this.marker.lookAt(cameraPos);
    this.marker.rotateZ(performance.now() * 0.002);
    const dist = cameraPos.distanceTo(this.position);
    const mScale = THREE.MathUtils.clamp(0.75 + dist * 0.03, 0.75, 1.9);
    this.marker.scale.setScalar(mScale);

    // Speed-colored tapered motion trail
    const speedRatio = THREE.MathUtils.clamp(
      (speed - BALL_VFX.streakMinSpeed) / (BALL_VFX.streakMaxSpeed - BALL_VFX.streakMinSpeed),
      0,
      1
    );
    this.trailMat.opacity = speedRatio * 0.78;
    if (this._afterTouchDir !== 0) {
      this.trailMat.color.setHex(this._afterTouchDir < 0 ? 0x38bdf8 : 0xff7b3d);
    } else if (speedRatio < 0.5) {
      this.trailMat.color.lerpColors(this._trailColorLow, this._trailColorMid, speedRatio * 2);
    } else {
      this.trailMat.color.lerpColors(this._trailColorMid, this._trailColorHigh, (speedRatio - 0.5) * 2);
    }

    // After-touch directional curve arrow
    if (this._afterTouchDir !== 0 && speed > 2.5) {
      this.curveArrow.visible = true;
      const side = this._afterTouchDir;
      this.curveArrowMat.color.setHex(side < 0 ? 0x38bdf8 : 0xff7b3d);
      const vx = this.velocity.x || 0;
      const vz = this.velocity.z || -1;
      const vLen = Math.hypot(vx, vz) || 1;
      const rx = (-vz / vLen) * side;
      const rz = (vx / vLen) * side;
      this.curveArrow.position.set(this.position.x + rx * 0.52, this.position.y + 0.08, this.position.z + rz * 0.52);
      this.curveArrow.quaternion.setFromUnitVectors(
        this._upAxis || (this._upAxis = new THREE.Vector3(0, 1, 0)),
        this._curveRight.set(rx, 0, rz).normalize()
      );
    } else {
      this.curveArrow.visible = false;
    }

    // Glowing aura on fast/charged shots
    this.auraMesh.position.copy(this.position);
    this.auraMat.opacity = speed > 13.5 ? THREE.MathUtils.clamp((speed - 13.5) / 14, 0, 0.45) : 0;

    // Kick glow flash decay
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      const t = 1 - this.flashTimer / BALL_VFX.flashDuration;
      this.flashMesh.scale.setScalar(0.7 + t * 2.2);
      this.flashMat.opacity = (1 - t) * 0.8;
    } else {
      this.flashMat.opacity = 0;
    }
  }

  setAfterTouchDir(dir) {
    this._afterTouchDir = dir || 0;
  }

  _resetTrail() {
    if (!this._trailPositions) return;
    for (let i = 0; i < this._trailCount; i++) {
      this._trailPositions[i * 3] = this.position.x;
      this._trailPositions[i * 3 + 1] = this.position.y;
      this._trailPositions[i * 3 + 2] = this.position.z;
      if (this._ribbonVerts) {
        const vIdx = i * 6;
        this._ribbonVerts[vIdx] = this.position.x;
        this._ribbonVerts[vIdx + 1] = this.position.y;
        this._ribbonVerts[vIdx + 2] = this.position.z;
        this._ribbonVerts[vIdx + 3] = this.position.x;
        this._ribbonVerts[vIdx + 4] = this.position.y;
        this._ribbonVerts[vIdx + 5] = this.position.z;
      }
    }
    if (this.trailMesh) {
      this.trailMesh.geometry.attributes.position.needsUpdate = true;
    }
  }

  updateTrail() {
    for (let i = this._trailCount - 1; i > 0; i--) {
      this._trailPositions[i * 3] = this._trailPositions[(i - 1) * 3];
      this._trailPositions[i * 3 + 1] = this._trailPositions[(i - 1) * 3 + 1];
      this._trailPositions[i * 3 + 2] = this._trailPositions[(i - 1) * 3 + 2];
    }
    this._trailPositions[0] = this.position.x;
    this._trailPositions[1] = this.position.y;
    this._trailPositions[2] = this.position.z;

    if (this._ribbonVerts && this.trailMesh) {
      for (let i = 0; i < this._trailCount; i++) {
        const px = this._trailPositions[i * 3];
        const py = this._trailPositions[i * 3 + 1];
        const pz = this._trailPositions[i * 3 + 2];
        const nextIdx = Math.min(this._trailCount - 1, i + 1);
        const prevIdx = Math.max(0, i - 1);
        const tx = this._trailPositions[prevIdx * 3] - this._trailPositions[nextIdx * 3];
        const tz = this._trailPositions[prevIdx * 3 + 2] - this._trailPositions[nextIdx * 3 + 2];
        const tLen = Math.hypot(tx, tz) || 1;
        const rx = -tz / tLen;
        const rz = tx / tLen;
        const halfW = (1 - i / (this._trailCount - 1)) * 0.21;
        const vIdx = i * 6;
        this._ribbonVerts[vIdx] = px + rx * halfW;
        this._ribbonVerts[vIdx + 1] = py;
        this._ribbonVerts[vIdx + 2] = pz + rz * halfW;
        this._ribbonVerts[vIdx + 3] = px - rx * halfW;
        this._ribbonVerts[vIdx + 4] = py;
        this._ribbonVerts[vIdx + 5] = pz - rz * halfW;
      }
      this.trailMesh.geometry.attributes.position.needsUpdate = true;
    }
  }

  reset() {
    this.scored = false;
    this.afterTouchTimer = 0;
    this.afterTouchOwner = null;
    this.heldBy = null;
    this.ownerPlayer = null;
    this.position.set(
      BALL.spawnPosition.x,
      BALL.spawnPosition.y,
      BALL.spawnPosition.z
    );
    this.velocity.set(0, 0, 0);
    this.mesh.quaternion.identity();
    this._resetTrail();
  }

  getCrosshairAimDirection(cameraController, raycastTargets) {
    this._raycaster.setFromCamera(this._ndcCenter, cameraController.camera);
    const hits = raycastTargets
      ? this._raycaster.intersectObjects(raycastTargets, true)
      : [];

    if (hits.length > 0) {
      this._aimPoint.copy(hits[0].point);
    } else {
      this._aimPoint
        .copy(this._raycaster.ray.origin)
        .addScaledVector(this._raycaster.ray.direction, BALL.raycastMaxDist);
    }

    this._aimDir.subVectors(this._aimPoint, this.position);
    if (this._aimDir.lengthSq() < 0.001) {
      return cameraController.getForwardXZ(this._aimDir);
    }
    return this._aimDir.normalize();
  }

  kick(aimDir, speed, lift, cameraController = null) {
    const horizLen = Math.hypot(aimDir.x, aimDir.z);
    const hx = horizLen > 0.0001 ? aimDir.x / horizLen : 0;
    const hz = horizLen > 0.0001 ? aimDir.z / horizLen : -1;

    this.velocity.x = hx * speed;
    this.velocity.z = hz * speed;
    this.velocity.y = Math.max(0, aimDir.y * speed * 0.45) + lift;
    this.afterTouchTimer = BALL.afterTouchDuration;
    this.afterTouchOwner = cameraController;
  }

  tryChargedKick(player, cameraController, raycastTargets, chargeRatio, isLob) {
    const dx = this.position.x - player.position.x;
    const dz = this.position.z - player.position.z;
    const distXZ = Math.hypot(dx, dz);

    if (distXZ > BALL.kickRange || this.position.y > 1.8) return false;

    const aimDir = this.getCrosshairAimDirection(cameraController, raycastTargets);
    const isQuickTap = chargeRatio < BALL.quickTapThreshold;

    let speed;
    let lift;
    if (isLob) {
      speed = THREE.MathUtils.lerp(BALL.minKickSpeed, BALL.maxKickSpeed, chargeRatio) * BALL.lobSpeedScale;
      lift = THREE.MathUtils.lerp(BALL.lobMinLift, BALL.lobMaxLift, chargeRatio);
    } else if (isQuickTap) {
      speed = BALL.minKickSpeed;
      lift = BALL.minKickLift;
      aimDir.y = 0; // Crisp ground pass
    } else {
      speed = THREE.MathUtils.lerp(BALL.minKickSpeed, BALL.maxKickSpeed, chargeRatio);
      lift = THREE.MathUtils.lerp(BALL.minKickLift, BALL.maxKickLift, chargeRatio);
    }

    this.kick(aimDir, speed, lift, cameraController);
    return true;
  }

  tryShortPass(player, cameraController, raycastTargets) {
    const dx = this.position.x - player.position.x;
    const dz = this.position.z - player.position.z;
    const distXZ = Math.hypot(dx, dz);

    if (distXZ > BALL.kickRange || this.position.y > 1.8) return false;

    const aimDir = this.getCrosshairAimDirection(cameraController, raycastTargets);
    aimDir.y = 0;
    this.kick(aimDir, BALL.shortPassSpeed, BALL.shortPassLift, cameraController);
    return true;
  }

  tryDribbleMove(player, cameraController) {
    if (player.dribbleMoveCooldown > 0) return false;
    const dx = this.position.x - player.position.x;
    const dz = this.position.z - player.position.z;
    const distXZ = Math.hypot(dx, dz);

    if (distXZ <= PLAYER.dribbleMoveRange && this.position.y <= 1.4) {
      const dir = cameraController.getForwardXZ(this._facing);
      this.velocity.x = player.velocity.x * 0.35 + dir.x * PLAYER.dribbleMoveSpeed;
      this.velocity.z = player.velocity.z * 0.35 + dir.z * PLAYER.dribbleMoveSpeed;
      this.velocity.y = Math.max(this.velocity.y, PLAYER.dribbleMoveLift);
      this.afterTouchTimer = 0;
      player.dribbleMoveCooldown = PLAYER.dribbleMoveCooldown;
      return true;
    }
    return false;
  }

  debugKick(cameraController) {
    const aimDir = cameraController.getForwardXZ(this._facing);
    this.kick(aimDir, BALL.debugKickSpeed, BALL.debugKickLift, cameraController);
  }

  update(players, activeInputs, cameraControllers, dt) {
    if (this.heldBy) return;

    // After-touch curve: kicker's A/D (or left-stick X) bends flight relative to their camera
    if (this.afterTouchTimer > 0 && this.afterTouchOwner) {
      this.afterTouchTimer = Math.max(0, this.afterTouchTimer - dt);
      if (this.position.y > BALL.radius + 0.02) {
        const idx = cameraControllers.indexOf(this.afterTouchOwner);
        const steer = idx >= 0 ? activeInputs[idx].moveX : 0;
        if (Math.abs(steer) > 0.05) {
          this.afterTouchOwner.getRightXZ(this._curveRight);
          this.velocity.x += this._curveRight.x * steer * BALL.afterTouchAccel * dt;
          this.velocity.z += this._curveRight.z * steer * BALL.afterTouchAccel * dt;
        }
      }
    }

    // Gravity
    this.velocity.y -= BALL.gravity * dt;

    // Integrate
    this.position.addScaledVector(this.velocity, dt);

    // Ground collision & rolling friction / air drag
    if (this.position.y < BALL.radius) {
      this.position.y = BALL.radius;
      if (this.velocity.y < -1.2) {
        this.velocity.y = -this.velocity.y * BALL.groundRestitution;
      } else {
        this.velocity.y = 0;
        this.afterTouchTimer = 0;
      }
      const friction = Math.pow(BALL.groundFriction, dt * 60);
      this.velocity.x *= friction;
      this.velocity.z *= friction;
    } else {
      const drag = Math.pow(BALL.airDrag, dt * 60);
      this.velocity.x *= drag;
      this.velocity.z *= drag;
    }

    // Player interactions: possession dribbling + body overlap
    if (this.ownerPlayer) {
      const od = Math.hypot(this.position.x - this.ownerPlayer.position.x, this.position.z - this.ownerPlayer.position.z);
      if (od > POSSESSION.maxDistance || this.position.y > POSSESSION.maxBallHeight) {
        this.ownerPlayer = null;
      }
    }

    for (const player of players) {
      const dx = this.position.x - player.position.x;
      const dz = this.position.z - player.position.z;
      const dist = Math.hypot(dx, dz);
      const relSpeed = Math.hypot(this.velocity.x - player.velocity.x, this.velocity.z - player.velocity.z);

      if (!this.ownerPlayer && dist <= POSSESSION.controlRadius && this.position.y <= POSSESSION.maxBallHeight && relSpeed <= POSSESSION.maxRelSpeed) {
        this.ownerPlayer = player;
      }

      if (this.ownerPlayer === player) {
        const pSpeed = Math.hypot(player.velocity.x, player.velocity.z);
        const speedRatio = THREE.MathUtils.clamp(pSpeed / PLAYER.sprintSpeed, 0, 1);
        const offset = player.dribbleStance
          ? PLAYER.dribbleStanceHoldDist
          : THREE.MathUtils.lerp(POSSESSION.baseOffset, POSSESSION.sprintOffset, speedRatio);

        const facing = player.getFacingXZ(this._facing);
        const dirX = pSpeed > 0.6 ? player.velocity.x / pSpeed : facing.x;
        const dirZ = pSpeed > 0.6 ? player.velocity.z / pSpeed : facing.z;
        const tx = player.position.x + dirX * offset;
        const tz = player.position.z + dirZ * offset;

        const spring = Math.min(1, POSSESSION.springStrength * dt);
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, player.velocity.x + (tx - this.position.x) * 8.5, spring);
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, player.velocity.z + (tz - this.position.z) * 8.5, spring);
        this.afterTouchTimer = 0;
      }
      this._resolvePlayerBodyCollision(player);
    }

    // Goal post & crossbar collisions
    this._resolveGoalPostCollisions();

    // Arena boards/walls & goal net containment
    this._resolveArenaCollisions();

    // Visual rolling rotation
    const speedXZ = Math.hypot(this.velocity.x, this.velocity.z);
    if (speedXZ > 0.05) {
      this._rollAxis.set(this.velocity.z, 0, -this.velocity.x).normalize();
      const angle = (speedXZ * dt) / BALL.radius;
      this.mesh.rotateOnWorldAxis(this._rollAxis, angle);
    }
  }

  _applyDribbleStance(player, dt) {
    const dx = this.position.x - player.position.x;
    const dz = this.position.z - player.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist <= PLAYER.dribbleStanceRange && this.position.y <= 1.05) {
      const facing = player.getFacingXZ(this._facing);
      this._targetHold
        .copy(player.position)
        .addScaledVector(facing, PLAYER.dribbleStanceHoldDist);

      const errX = this._targetHold.x - this.position.x;
      const errZ = this._targetHold.z - this.position.z;

      const pull = Math.min(1, PLAYER.dribbleStancePull * dt);
      this.velocity.x = THREE.MathUtils.lerp(
        this.velocity.x,
        player.velocity.x + errX * 10.0,
        pull
      );
      this.velocity.z = THREE.MathUtils.lerp(
        this.velocity.z,
        player.velocity.z + errZ * 10.0,
        pull
      );
      this.afterTouchTimer = 0;
    }
  }

  _resolvePlayerBodyCollision(player) {
    const minDist = PLAYER.radius + BALL.radius;
    const dx = this.position.x - player.position.x;
    const dz = this.position.z - player.position.z;
    const dist = Math.hypot(dx, dz);

    const playerTop = PLAYER.bodyHeight + PLAYER.radius * 2;
    if (dist < minDist && this.position.y < playerTop + BALL.radius) {
      const nx = dist > 0.0001 ? dx / dist : 0;
      const nz = dist > 0.0001 ? dz / dist : -1;

      const overlap = minDist - dist;
      this.position.x += nx * overlap;
      this.position.z += nz * overlap;

      // Without dribble stance/move, body collision only nudges the ball
      const relVx = player.velocity.x - this.velocity.x;
      const relVz = player.velocity.z - this.velocity.z;
      const approach = relVx * nx + relVz * nz;
      if (approach > 0) {
        const nudge = player.dribbleStance ? 0.65 : BALL.bodyNudgeFactor;
        this.velocity.x += nx * approach * nudge;
        this.velocity.z += nz * approach * nudge;
      }
    }
  }

  _resolveGoalPostCollisions() {
    const halfW = GOAL.width / 2;
    const h = GOAL.height;
    const z = GOAL.zLine;
    const pr = GOAL.postRadius;

    this._collideSegment(
      this._segA.set(-halfW, 0, z),
      this._segB.set(-halfW, h, z),
      pr
    );
    this._collideSegment(
      this._segA.set(halfW, 0, z),
      this._segB.set(halfW, h, z),
      pr
    );
    this._collideSegment(
      this._segA.set(-halfW, h, z),
      this._segB.set(halfW, h, z),
      pr
    );
  }

  _collideSegment(a, b, segRadius) {
    this._segAB.subVectors(b, a);
    this._segAP.subVectors(this.position, a);
    const lenSq = this._segAB.lengthSq();
    const t = lenSq > 0 ? THREE.MathUtils.clamp(this._segAP.dot(this._segAB) / lenSq, 0, 1) : 0;

    this._closest.copy(a).addScaledVector(this._segAB, t);
    const dx = this.position.x - this._closest.x;
    const dy = this.position.y - this._closest.y;
    const dz = this.position.z - this._closest.z;
    const dist = Math.hypot(dx, dy, dz);
    const minDist = BALL.radius + segRadius;

    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;

      const overlap = minDist - dist;
      this.position.x += nx * overlap;
      this.position.y += ny * overlap;
      this.position.z += nz * overlap;

      const vn = this.velocity.x * nx + this.velocity.y * ny + this.velocity.z * nz;
      if (vn < 0) {
        const impulse = -(1 + BALL.postRestitution) * vn;
        this.velocity.x += nx * impulse;
        this.velocity.y += ny * impulse;
        this.velocity.z += nz * impulse;
        this.afterTouchTimer = 0;
        if (this.onPostHit && Math.abs(vn) > 2.5) {
          this.onPostHit();
        }
      }
    }
  }

  _resolveArenaCollisions() {
    const r = BALL.radius;
    const bounce = BALL.wallRestitution;
    const halfGoalW = GOAL.width / 2 - r;

    const inGoalX = Math.abs(this.position.x) < halfGoalW;
    const inGoalY = this.position.y < GOAL.height - r;

    if (this.position.z < GOAL.zLine + r) {
      if (inGoalX && inGoalY) {
        if (!this.scored && this.position.z < GOAL.zLine - r * 0.25) {
          this.scored = true;
          this.afterTouchTimer = 0;
          if (this.onGoal) this.onGoal();
        }

        if (this.position.z < GOAL.zLine - GOAL.depth + r) {
          this.position.z = GOAL.zLine - GOAL.depth + r;
          this.velocity.z = -this.velocity.z * 0.35;
        }
        if (this.position.x < -halfGoalW) {
          this.position.x = -halfGoalW;
          this.velocity.x = -this.velocity.x * 0.4;
        } else if (this.position.x > halfGoalW) {
          this.position.x = halfGoalW;
          this.velocity.x = -this.velocity.x * 0.4;
        }
        if (this.position.y > GOAL.height - r) {
          this.position.y = GOAL.height - r;
          this.velocity.y = -this.velocity.y * 0.4;
        }
        return;
      }

      this.position.z = GOAL.zLine + r;
      if (this.velocity.z < 0) {
        this.velocity.z = -this.velocity.z * bounce;
        this.afterTouchTimer = 0;
      }
    }

    if (this.position.z > ARENA.halfDepth - r) {
      this.position.z = ARENA.halfDepth - r;
      if (this.velocity.z > 0) {
        this.velocity.z = -this.velocity.z * bounce;
        this.afterTouchTimer = 0;
      }
    }

    if (this.position.x < -ARENA.halfWidth + r) {
      this.position.x = -ARENA.halfWidth + r;
      if (this.velocity.x < 0) {
        this.velocity.x = -this.velocity.x * bounce;
        this.afterTouchTimer = 0;
      }
    } else if (this.position.x > ARENA.halfWidth - r) {
      this.position.x = ARENA.halfWidth - r;
      if (this.velocity.x > 0) {
        this.velocity.x = -this.velocity.x * bounce;
        this.afterTouchTimer = 0;
      }
    }

    if (this.position.y > ARENA.wallTotalHeight + 2.0) {
      this.position.y = ARENA.wallTotalHeight + 2.0;
      if (this.velocity.y > 0) this.velocity.y = -this.velocity.y * 0.5;
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const obj of [this.mesh, this.trailMesh, this.marker, this.flashMesh, this.auraMesh, this.curveArrow]) {
      if (!obj) continue;
      obj.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.map) m.map.dispose();
          m.dispose();
        }
      });
      if (obj.parent) obj.parent.remove(obj);
    }
  }
}
