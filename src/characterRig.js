import * as THREE from 'three';
import { COLORS, COSMETICS, RIG } from './config.js';

function createJerseyTexture(baseColorHex, pattern = 'stripes', numberText = '10') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = `#${baseColorHex.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(12, 16, 32, 0.42)';
  if (pattern === 'stripes') {
    for (let x = 0; x < 256; x += 48) ctx.fillRect(x, 0, 22, 256);
  } else if (pattern === 'sash') {
    ctx.beginPath();
    ctx.moveTo(0, 20);
    ctx.lineTo(256, 200);
    ctx.lineTo(256, 256);
    ctx.lineTo(0, 80);
    ctx.closePath();
    ctx.fill();
  } else if (pattern === 'hoops') {
    for (let y = 0; y < 256; y += 52) ctx.fillRect(0, y, 256, 24);
  } else if (pattern === 'chevron') {
    ctx.beginPath();
    ctx.moveTo(0, 70);
    ctx.lineTo(128, 150);
    ctx.lineTo(256, 70);
    ctx.lineTo(256, 125);
    ctx.lineTo(128, 205);
    ctx.lineTo(0, 125);
    ctx.closePath();
    ctx.fill();
  } else if (pattern === 'split') {
    ctx.fillRect(128, 0, 128, 256);
  }

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10, 14, 28, 0.85)';
  ctx.lineWidth = 6;
  ctx.font = '900 84px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(numberText, 128, 128);
  ctx.fillText(numberText, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlobShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export class CharacterRig {
  constructor(
    scene,
    color,
    {
      isKeeper = false,
      kitPattern = isKeeper ? 'chevron' : 'stripes',
      headStyle = isKeeper ? 'helmet' : 'spiky',
      bootGlow = COSMETICS.bootGlows[0],
      number = isKeeper ? '1' : color === COLORS.p1Body ? '10' : '9',
    } = {}
  ) {
    this.baseColor = color;
    this.isKeeper = isKeeper;
    this.root = new THREE.Group();

    const scale = isKeeper ? RIG.keeperScale : RIG.attackerScale;
    this.hips = new THREE.Group();
    this.hips.position.y = 0.88 * scale;
    this.hips.scale.setScalar(scale);
    this.root.add(this.hips);
    this.bodyPivot = this.hips; // Alias for compatibility

    this.jerseyTex = createJerseyTexture(color, kitPattern, number);
    this.outfitMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.jerseyTex,
      emissive: color,
      emissiveIntensity: 0.14,
      roughness: 0.42,
      metalness: 0.15,
    });
    this.sleeveMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.14,
      roughness: 0.42,
      metalness: 0.15,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x13182b, roughness: 0.55 });
    const sockMat = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4cbb2, roughness: 0.62 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x101624, roughness: 0.35 });
    this.soleMat = new THREE.MeshStandardMaterial({
      color: bootGlow,
      emissive: bootGlow,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });

    // Pelvis / Shorts
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.1, 6, 12), darkMat);
    pelvis.scale.set(1.12, 1.0, 0.78);
    pelvis.castShadow = true;
    this.hips.add(pelvis);

    // Spine > Chest
    this.spine = new THREE.Group();
    this.spine.position.y = 0.08;
    this.hips.add(this.spine);

    this.chest = new THREE.Group();
    this.chest.position.y = 0.22;
    this.spine.add(this.chest);

    const torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.28, 6, 14), this.outfitMat);
    torsoMesh.scale.set(1.08, 1.0, 0.72);
    torsoMesh.position.y = 0.06;
    torsoMesh.castShadow = true;
    this.chest.add(torsoMesh);

    // Neck > Head
    this.neck = new THREE.Group();
    this.neck.position.y = 0.34;
    this.chest.add(this.neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 0.14;
    this.neck.add(this.headGroup);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), skinMat);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.12), darkMat);
    visor.position.set(0, 0.02, -0.13);
    this.headGroup.add(visor);

    this.headAccessoryGroup = new THREE.Group();
    this.headGroup.add(this.headAccessoryGroup);
    this._buildHeadStyle(headStyle, color, darkMat);

    // Articulated Arms: shoulder > upperArm > elbow > forearm > hand
    const buildArm = (xSign) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xSign * 0.28, 0.26, 0);

      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.18, 4, 10), this.sleeveMat);
      upperArm.position.y = -0.12;
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.24;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.05, 0.18, 4, 10),
        isKeeper ? this.sleeveMat : skinMat
      );
      forearm.position.y = -0.11;
      forearm.castShadow = true;
      elbow.add(forearm);

      const hand = new THREE.Group();
      hand.position.y = -0.23;
      elbow.add(hand);

      if (isKeeper) {
        this.gloveMat = this.gloveMat || new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x2ef2d0,
          emissiveIntensity: 0.55,
        });
        const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.07, 4, 10), this.gloveMat);
        hand.add(glove);
      } else {
        const handMesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
        hand.add(handMesh);
      }

      this.chest.add(shoulder);
      return { shoulder, elbow, hand };
    };

    this.leftArm = buildArm(-1);
    this.rightArm = buildArm(1);

    // Articulated Legs: hip > thigh > knee > shin > ankle > foot
    const buildLeg = (xSign) => {
      const hip = new THREE.Group();
      hip.position.set(xSign * 0.13, -0.04, 0);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.22, 4, 10), darkMat);
      thigh.position.y = -0.18;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.38;
      hip.add(knee);

      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.22, 4, 10), sockMat);
      shin.position.y = -0.18;
      shin.castShadow = true;
      knee.add(shin);

      const ankle = new THREE.Group();
      ankle.position.y = -0.38;
      knee.add(ankle);

      const foot = new THREE.Group();
      ankle.add(foot);

      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.14, 4, 10), bootMat);
      boot.rotation.x = Math.PI / 2;
      boot.position.set(0, -0.04, -0.04);
      foot.add(boot);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.26), this.soleMat);
      sole.position.set(0, -0.085, -0.04);
      foot.add(sole);

      this.hips.add(hip);
      return { hip, knee, ankle, foot };
    };

    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);

    // Soft contact blob shadow
    this.blobShadowMat = new THREE.MeshBasicMaterial({
      map: createBlobShadowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.blobShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), this.blobShadowMat);
    this.blobShadow.rotation.x = -Math.PI / 2;
    this.blobShadow.position.y = 0.016;
    this.root.add(this.blobShadow);

    // Sprint neon shoe light trail
    this._trailLen = 12;
    this._trailPos = new Float32Array(this._trailLen * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this._trailPos, 3));
    this.sprintTrailMat = new THREE.LineBasicMaterial({
      color: bootGlow,
      transparent: true,
      opacity: 0,
    });
    this.sprintTrail = new THREE.Line(trailGeo, this.sprintTrailMat);
    this.sprintTrail.frustumCulled = false;
    scene.add(this.sprintTrail);

    // Grass speed lines around feet
    this.speedLines = new THREE.Group();
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe0faff, transparent: true, opacity: 0.45 });
    const lineGeo = new THREE.PlaneGeometry(0.04, 0.9);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(lineGeo, lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((i % 2 === 0 ? -1 : 1) * (0.45 + (i % 3) * 0.2), 0.03, (i - 2.5) * 0.35);
      this.speedLines.add(m);
    }
    this.speedLines.visible = false;
    this.root.add(this.speedLines);

    // Animation state
    this.state = 'IDLE';
    this.actionTimer = 0;
    this.actionDuration = 0.3;
    this.stridePhase = 0;
    this.idleTime = 0;
    this.diveElapsed = 0;
    this._prevSpeed = 0;
    this._prevRotY = 0;
    this._baseHipsY = 0.88 * scale;
  }

  getStridePhase() {
    return this.stridePhase;
  }

  setGloveHighlight(inCatchWindow, parryOnly = false) {
    if (!this.gloveMat) return;
    if (inCatchWindow) {
      this.gloveMat.emissive.setHex(0x2ef2d0);
      this.gloveMat.emissiveIntensity = 1.65;
    } else if (parryOnly) {
      this.gloveMat.emissive.setHex(0xfbbf24);
      this.gloveMat.emissiveIntensity = 0.75;
    } else {
      this.gloveMat.emissive.setHex(0x2ef2d0);
      this.gloveMat.emissiveIntensity = 0.45;
    }
  }

  getFootWorldPosition(side = 'right', out = new THREE.Vector3()) {
    const leg = side === 'left' ? this.leftLeg : this.rightLeg;
    this.root.updateMatrixWorld(true);
    return leg.foot.getWorldPosition(out);
  }

  getHandWorldPosition(side = 'right', out = new THREE.Vector3()) {
    const arm = side === 'left' ? this.leftArm : this.rightArm;
    this.root.updateMatrixWorld(true);
    return arm.hand.getWorldPosition(out);
  }

  _buildHeadStyle(style, color, darkMat) {
    while (this.headAccessoryGroup.children.length > 0) {
      const c = this.headAccessoryGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
    }
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e2438, roughness: 0.7 });
    const accentMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 });

    if (style === 'helmet') {
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
        darkMat
      );
      shell.position.y = 0.02;
      this.headAccessoryGroup.add(shell);
    } else if (style === 'mohawk') {
      for (let i = 0; i < 3; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.1), accentMat);
        fin.position.set(0, 0.19, -0.05 + i * 0.07);
        this.headAccessoryGroup.add(fin);
      }
    } else if (style === 'headband') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 6, 16), accentMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.07;
      this.headAccessoryGroup.add(band);
    } else {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.18, 7), hairMat);
      cap.position.y = 0.17;
      this.headAccessoryGroup.add(cap);
    }
  }

  setCosmetics({ kitPattern, headStyle, bootGlow, number } = {}) {
    if (kitPattern || number) {
      const newTex = createJerseyTexture(this.baseColor, kitPattern || 'stripes', number || '10');
      this.jerseyTex.dispose();
      this.jerseyTex = newTex;
      this.outfitMat.map = newTex;
      this.outfitMat.needsUpdate = true;
    }
    if (headStyle) {
      this._buildHeadStyle(headStyle, this.baseColor, new THREE.MeshStandardMaterial({ color: 0x13182b }));
    }
    if (bootGlow !== undefined) {
      this.soleMat.color.setHex(bootGlow);
      this.soleMat.emissive.setHex(bootGlow);
      this.sprintTrailMat.color.setHex(bootGlow);
    }
  }

  triggerAction(actionName, duration = 0.35) {
    this.state = actionName;
    this.actionDuration = duration;
    this.actionTimer = duration;
  }

  updateAnimation(
    speed,
    {
      isSprinting = false,
      isDribbling = false,
      isSliding = false,
      isDiving = false,
      isLateral = false,
      isHoldingBall = false,
      aimYawOffset = 0,
      chargeRatio = 0,
      particlesEnabled = true,
    } = {},
    dt
  ) {
    const accel = (speed - this._prevSpeed) / Math.max(0.005, dt);
    this._prevSpeed = speed;

    // Advance stride phase strictly by distance travelled (prevents foot sliding)
    if (speed > 0.2 && !isSliding && !isDiving) {
      this.stridePhase += (speed * dt * Math.PI * 2) / RIG.strideLength;
    }
    this.idleTime += dt;

    if (isDiving) {
      if (this.state !== 'DIVE') this.diveElapsed = 0;
      this.diveElapsed += dt;
      this.state = 'DIVE';
    } else if (isSliding) {
      this.state = 'SLIDE';
    } else if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - dt);
      if (this.actionTimer <= 0) this.state = 'IDLE';
    } else if (chargeRatio > 0.04) {
      this.state = 'WINDUP';
    } else if (speed > 9.5 || isSprinting) {
      this.state = 'SPRINT';
    } else if (isDribbling && speed > 0.35) {
      this.state = 'DRIBBLE';
    } else if (speed > 0.35) {
      this.state = 'RUN';
    } else {
      this.state = 'IDLE';
    }

    // Turn bank
    let rotDelta = this.root.rotation.y - this._prevRotY;
    while (rotDelta > Math.PI) rotDelta -= Math.PI * 2;
    while (rotDelta < -Math.PI) rotDelta += Math.PI * 2;
    this._prevRotY = this.root.rotation.y;
    const turnBank = THREE.MathUtils.clamp(-rotDelta * 4.2, -RIG.turnBankMax, RIG.turnBankMax);

    // Target joint angles
    let hipsY = this._baseHipsY;
    let hipsRotX = 0;
    let hipsRotZ = turnBank;
    let spineRotX = 0;
    let spineRotY = 0;
    let headRotX = 0;
    let headRotY = 0;

    let lHipX = 0;
    let lHipZ = 0;
    let lKneeX = 0;
    let lAnkleX = 0;

    let rHipX = 0;
    let rHipZ = 0;
    let rKneeX = 0;
    let rAnkleX = 0;

    let lShX = 0;
    let lShZ = 0.14;
    let lElbX = -0.25;

    let rShX = 0;
    let rShZ = -0.14;
    let rElbX = -0.25;

    if (this.state === 'IDLE') {
      const breath = Math.sin(this.idleTime * 2.2);
      const shift = Math.sin(this.idleTime * 1.1) * 0.04;
      hipsRotZ = shift;
      if (this.isKeeper) {
        // Keeper ready crouch with hands out
        hipsY = this._baseHipsY - 0.12;
        spineRotX = -0.26;
        lHipX = 0.32;
        rHipX = 0.32;
        lKneeX = -0.58;
        rKneeX = -0.58;
        lHipZ = 0.14;
        rHipZ = -0.14;
        lShX = -0.65;
        rShX = -0.65;
        lShZ = 0.45;
        rShZ = -0.45;
        lElbX = -0.85;
        rElbX = -0.85;
      } else {
        hipsY = this._baseHipsY + breath * 0.015;
        spineRotX = -0.06 + breath * 0.02;
        lKneeX = -0.1;
        rKneeX = -0.1;
      }
      if (Math.abs(aimYawOffset) > 0.01) {
        const clampedAim = Math.max(-0.55, Math.min(0.55, aimYawOffset));
        spineRotY += clampedAim * 0.35;
        headRotY += clampedAim * 0.65;
      }
      if (isHoldingBall) {
        lShX = -0.95;
        rShX = -0.95;
        lElbX = -0.95;
        rElbX = -0.95;
        lShZ = -0.22;
        rShZ = 0.22;
      }
    } else if (this.state === 'RUN' || this.state === 'SPRINT' || this.state === 'DRIBBLE') {
      if (this.isKeeper && isLateral) {
        // Keeper lateral side-shuffle
        const shuffle = Math.sin(this.stridePhase * 1.2);
        hipsY = this._baseHipsY - 0.12 + Math.abs(shuffle) * 0.04;
        spineRotX = -0.24;
        lHipZ = 0.18 + shuffle * 0.22;
        rHipZ = -0.18 + shuffle * 0.22;
        lKneeX = -0.55;
        rKneeX = -0.55;
        lShX = -0.65;
        rShX = -0.65;
        lShZ = 0.42;
        rShZ = -0.42;
        lElbX = -0.8;
        rElbX = -0.8;
      } else {
        const speedNorm = THREE.MathUtils.clamp(speed / 12.2, 0.2, 1.15);
        const amp = this.state === 'DRIBBLE' ? 0.55 : 0.42 + speedNorm * 0.58;
        const s = Math.sin(this.stridePhase);
        const c = Math.cos(this.stridePhase);

        // Hip swing + swing-leg knee flexion + ankle heel-strike/toe-off
        lHipX = s * amp;
        rHipX = -s * amp;
        lKneeX = -Math.max(0, -c) * (0.65 + speedNorm * 0.65) - 0.12;
        rKneeX = -Math.max(0, c) * (0.65 + speedNorm * 0.65) - 0.12;
        lAnkleX = c * 0.28;
        rAnkleX = -c * 0.28;

        // Opposite arm swing with sprint elbow bend
        const armAmp = amp * 0.85;
        lShX = -s * armAmp;
        rShX = s * armAmp;
        const elbBend = this.state === 'SPRINT' ? -1.45 : -0.75 - speedNorm * 0.4;
        lElbX = elbBend;
        rElbX = elbBend;

        // Forward lean + decel lean + counter-rotation + hip bob
        const decelLean = accel < -4.0 ? RIG.decelBackwardLean : 0;
        spineRotX = -(speedNorm * RIG.maxForwardLean) + decelLean;
        spineRotY = s * 0.18 * speedNorm;
        headRotX = -spineRotX * 0.7; // Stabilize head
        hipsY = this._baseHipsY - 0.04 + Math.abs(c) * 0.065 * speedNorm;
      }
      if (Math.abs(aimYawOffset) > 0.01) {
        const clampedAim = Math.max(-0.55, Math.min(0.55, aimYawOffset));
        spineRotY += clampedAim * 0.35;
        headRotY += clampedAim * 0.65;
      }
      if (isHoldingBall) {
        lShX = -0.95;
        rShX = -0.95;
        lElbX = -0.95;
        rElbX = -0.95;
        lShZ = -0.22;
        rShZ = 0.22;
      }
    } else if (this.state === 'WINDUP') {
      const c = Math.min(1, chargeRatio);
      spineRotX = 0.12 + c * 0.22;
      spineRotY = -0.38 * c;
      rHipX = 0.45 + c * 0.85;
      rKneeX = -0.65 * c;
      lHipX = -0.25;
      lKneeX = -0.2;
      lShX = -0.75 - c * 0.4;
      rShX = 0.45 + c * 0.35;
      lElbX = -0.6;
    } else if (this.state === 'KICK' || this.state === 'PASS' || this.state === 'LOB' || this.state === 'CURVE_KICK') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const swing = Math.sin(t * Math.PI);
      const power = this.state === 'PASS' ? 0.95 : this.state === 'LOB' ? 1.25 : 1.48;
      rHipX = -power * swing;
      rKneeX = -0.25 * (1 - swing);
      lShX = -0.95 * swing;
      spineRotX = this.state === 'LOB' ? 0.28 * swing : 0.18 * swing;
      spineRotY = (this.state === 'CURVE_KICK' ? 0.52 : 0.36) * swing;
      if (this.state === 'CURVE_KICK') hipsRotZ = -0.24 * swing;
    } else if (this.state === 'TRAP') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const cushion = Math.sin(t * Math.PI);
      rHipX = -0.55 * cushion;
      rKneeX = -0.65 * cushion;
      spineRotX = 0.12 * cushion;
    } else if (this.state === 'PARRY') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const flick = Math.sin(t * Math.PI);
      rShX = -1.8 * flick;
      rShZ = -0.7 * flick;
    } else if (this.state === 'ROLL_OUT') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      rShX = (0.8 - t * 2.2) * Math.sin(t * Math.PI);
      spineRotX = -0.35 * Math.sin(t * Math.PI);
    } else if (this.state === 'JUMP') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const arc = Math.sin(t * Math.PI);
      hipsY = this._baseHipsY + arc * 0.75;
      lShX = -2.8 * arc;
      rShX = -2.8 * arc;
      lKneeX = -0.8 * arc;
      rKneeX = -0.8 * arc;
    } else if (this.state === 'BICYCLE') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const arc = Math.sin(t * Math.PI);
      hipsY = this._baseHipsY + arc * 1.1;
      hipsRotX = t * Math.PI * 1.65;
      rHipX = -1.55 * arc;
      lHipX = 0.45 * arc;
    } else if (this.state === 'SLIDE') {
      hipsY = this._baseHipsY - 0.56;
      hipsRotX = 1.18;
      rHipX = -0.9;
      lKneeX = -0.7;
      lShX = 0.7;
    } else if (this.state === 'DIVE') {
      const ramp = Math.min(1, this.diveElapsed * 7.5);
      const ease = 1 - Math.pow(1 - ramp, 3);
      hipsY = this._baseHipsY - 0.3 + ease * 0.15;
      hipsRotX = -1.28 * ease;
      lShX = 2.6 * ease;
      rShX = 2.6 * ease;
      lElbX = -0.15;
      rElbX = -0.15;
    } else if (this.state === 'CATCH') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const pull = Math.sin(t * Math.PI);
      lShX = -1.2 * pull;
      rShX = -1.2 * pull;
      lElbX = -1.1 * pull;
      rElbX = -1.1 * pull;
    } else if (this.state === 'THROW') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      rShX = -2.2 * Math.sin(t * Math.PI);
      spineRotX = -0.22 * Math.sin(t * Math.PI);
    } else if (this.state === 'CELEBRATE_1') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      hipsY = this._baseHipsY + Math.abs(Math.sin(t * Math.PI * 2)) * 0.45;
      rShX = -2.7;
      lShX = -0.4;
    } else if (this.state === 'CELEBRATE_2') {
      spineRotX = -0.25;
      lShZ = 1.45;
      rShZ = -1.45;
    } else if (this.state === 'CELEBRATE_3') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      hipsY = this._baseHipsY + Math.sin(t * Math.PI) * 1.05;
      hipsRotX = t * Math.PI * 2;
    } else if (this.state === 'STEPOVER') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      lHipX = Math.sin(t * Math.PI * 2) * 0.85;
      rHipX = -Math.sin(t * Math.PI * 2) * 0.85;
      spineRotY = Math.sin(t * Math.PI * 2) * 0.45;
    } else if (this.state === 'ROULETTE') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      spineRotY = t * Math.PI * 2;
      lShZ = 0.65;
      rShZ = -0.65;
    } else if (this.state === 'NUTMEG') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      rHipX = -1.25 * Math.sin(t * Math.PI);
      spineRotX = -0.25 * Math.sin(t * Math.PI);
    } else if (this.state === 'PUNCH') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      rShX = -2.4 * Math.sin(t * Math.PI);
      lShX = -2.4 * Math.sin(t * Math.PI);
      hipsY = this._baseHipsY + Math.sin(t * Math.PI) * 0.45;
    }

    const blend = Math.min(1, RIG.blendSpeed * dt);
    this.hips.position.y = THREE.MathUtils.lerp(this.hips.position.y, hipsY, blend);
    this.hips.rotation.x = THREE.MathUtils.lerp(this.hips.rotation.x, hipsRotX, blend);
    this.hips.rotation.z = THREE.MathUtils.lerp(this.hips.rotation.z, hipsRotZ, blend);
    this.spine.rotation.x = THREE.MathUtils.lerp(this.spine.rotation.x, spineRotX, blend);
    this.spine.rotation.y = THREE.MathUtils.lerp(this.spine.rotation.y, spineRotY, blend);
    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, headRotX, blend);
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, headRotY, blend);

    this.leftLeg.hip.rotation.x = THREE.MathUtils.lerp(this.leftLeg.hip.rotation.x, lHipX, blend);
    this.leftLeg.hip.rotation.z = THREE.MathUtils.lerp(this.leftLeg.hip.rotation.z, lHipZ, blend);
    this.leftLeg.knee.rotation.x = THREE.MathUtils.lerp(this.leftLeg.knee.rotation.x, lKneeX, blend);
    this.leftLeg.ankle.rotation.x = THREE.MathUtils.lerp(this.leftLeg.ankle.rotation.x, lAnkleX, blend);

    this.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(this.rightLeg.hip.rotation.x, rHipX, blend);
    this.rightLeg.hip.rotation.z = THREE.MathUtils.lerp(this.rightLeg.hip.rotation.z, rHipZ, blend);
    this.rightLeg.knee.rotation.x = THREE.MathUtils.lerp(this.rightLeg.knee.rotation.x, rKneeX, blend);
    this.rightLeg.ankle.rotation.x = THREE.MathUtils.lerp(this.rightLeg.ankle.rotation.x, rAnkleX, blend);

    this.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.leftArm.shoulder.rotation.x, lShX, blend);
    this.leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(this.leftArm.shoulder.rotation.z, lShZ, blend);
    this.leftArm.elbow.rotation.x = THREE.MathUtils.lerp(this.leftArm.elbow.rotation.x, lElbX, blend);

    this.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.rightArm.shoulder.rotation.x, rShX, blend);
    this.rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(this.rightArm.shoulder.rotation.z, rShZ, blend);
    this.rightArm.elbow.rotation.x = THREE.MathUtils.lerp(this.rightArm.elbow.rotation.x, rElbX, blend);

    // Blob shadow scales gently when jumping/diving
    const airOffset = Math.max(0, hipsY - this._baseHipsY);
    const heightScale = Math.max(0.45, 1 - airOffset * 0.35);
    this.blobShadow.scale.setScalar(heightScale);
    this.blobShadowMat.opacity = 0.72 * heightScale;

    // Sprint neon shoe trail & grass speed lines
    const showSprintVfx = particlesEnabled && this.state === 'SPRINT' && speed > 8.5;
    this.speedLines.visible = showSprintVfx;
    if (showSprintVfx) {
      this.speedLines.children.forEach((line, idx) => {
        line.position.z += dt * 16;
        if (line.position.z > 1.0) line.position.z = -1.0 - (idx % 2) * 0.3;
      });
    }

    this.sprintTrailMat.opacity = showSprintVfx ? 0.7 : Math.max(0, this.sprintTrailMat.opacity - dt * 3);
    for (let i = this._trailLen - 1; i > 0; i--) {
      this._trailPos[i * 3] = this._trailPos[(i - 1) * 3];
      this._trailPos[i * 3 + 1] = this._trailPos[(i - 1) * 3 + 1];
      this._trailPos[i * 3 + 2] = this._trailPos[(i - 1) * 3 + 2];
    }
    this._trailPos[0] = this.root.position.x;
    this._trailPos[1] = this.root.position.y + 0.12;
    this._trailPos[2] = this.root.position.z;
    this.sprintTrail.geometry.attributes.position.needsUpdate = true;
  }
}
