import * as THREE from 'three';
import { COLORS, COSMETICS } from './config.js';

function createJerseyTexture(baseColorHex, pattern = 'stripes', numberText = '10') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const base = `#${baseColorHex.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = base;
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

  // Crisp jersey number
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
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export class LowPolyCharacter {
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
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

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
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x13182b,
      roughness: 0.55,
    });
    const sockMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.5,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf4cbb2,
      roughness: 0.62,
    });
    this.shoeMat = new THREE.MeshStandardMaterial({
      color: 0x101624,
      roughness: 0.35,
    });
    this.soleMat = new THREE.MeshStandardMaterial({
      color: bootGlow,
      emissive: bootGlow,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });

    // Rounded Torso (jersey)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.32, 6, 14), this.outfitMat);
    torso.scale.set(1.08, 1.0, 0.72);
    torso.position.y = 1.02;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Shorts / Pelvis
    const shorts = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.12, 6, 12), darkMat);
    shorts.scale.set(1.05, 1.0, 0.74);
    shorts.position.y = 0.66;
    shorts.castShadow = true;
    this.bodyPivot.add(shorts);

    // Head + Visor + Hair/Helmet styles
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.56;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.14), darkMat);
    visor.position.set(0, 0.02, -0.15);
    this.headGroup.add(visor);

    this.headAccessoryGroup = new THREE.Group();
    this.headGroup.add(this.headAccessoryGroup);
    this._buildHeadStyle(headStyle, color, darkMat);
    this.bodyPivot.add(this.headGroup);

    // Rounded Arms
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.33, 1.26, 0);
    const lArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 10), this.sleeveMat);
    lArmMesh.position.y = -0.21;
    lArmMesh.castShadow = true;
    this.leftArm.add(lArmMesh);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.33, 1.26, 0);
    const rArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 10), this.sleeveMat);
    rArmMesh.position.y = -0.21;
    rArmMesh.castShadow = true;
    this.rightArm.add(rArmMesh);

    if (isKeeper) {
      const gloveMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x2ef2d0,
        emissiveIntensity: 0.55,
      });
      const lGlove = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.08, 4, 10), gloveMat);
      lGlove.position.y = -0.46;
      const rGlove = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.08, 4, 10), gloveMat);
      rGlove.position.y = -0.46;
      this.leftArm.add(lGlove);
      this.rightArm.add(rGlove);
    }

    this.bodyPivot.add(this.leftArm, this.rightArm);

    // Rounded Legs + Socks + Boots with Glowing Soles
    const buildLeg = (xOffset) => {
      const leg = new THREE.Group();
      leg.position.set(xOffset, 0.56, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.2, 4, 10), darkMat);
      thigh.position.y = -0.14;
      thigh.castShadow = true;

      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.24, 10), sockMat);
      sock.position.y = -0.35;
      sock.castShadow = true;

      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.14, 4, 10), this.shoeMat);
      boot.rotation.x = Math.PI / 2;
      boot.position.set(0, -0.48, -0.04);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.28), this.soleMat);
      sole.position.set(0, -0.54, -0.04);

      leg.add(thigh, sock, boot, sole);
      return leg;
    };

    this.leftLeg = buildLeg(-0.14);
    this.rightLeg = buildLeg(0.14);
    this.bodyPivot.add(this.leftLeg, this.rightLeg);

    // Soft contact blob shadow (stays active even in low-graphics mode)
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

    // Sprint neon shoe light trail (world-space)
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
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0xe0faff,
      transparent: true,
      opacity: 0.45,
    });
    const lineGeo = new THREE.PlaneGeometry(0.04, 0.9);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(lineGeo, lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((i % 2 === 0 ? -1 : 1) * (0.45 + (i % 3) * 0.2), 0.03, (i - 2.5) * 0.35);
      this.speedLines.add(m);
    }
    this.speedLines.visible = false;
    this.root.add(this.speedLines);

    // Animation state machine
    this.state = 'IDLE';
    this.actionTimer = 0;
    this.actionDuration = 0.3;
    this.walkPhase = 0;
    this.diveElapsed = 0;
    this._prevRotY = 0;
  }

  _buildHeadStyle(style, color, darkMat) {
    while (this.headAccessoryGroup.children.length > 0) {
      const c = this.headAccessoryGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
    }
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e2438, roughness: 0.7 });
    const accentMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 });

    if (style === 'helmet') {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), darkMat);
      shell.position.y = 0.02;
      this.headAccessoryGroup.add(shell);
    } else if (style === 'mohawk') {
      for (let i = 0; i < 3; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.12), accentMat);
        fin.position.set(0, 0.22, -0.06 + i * 0.08);
        this.headAccessoryGroup.add(fin);
      }
    } else if (style === 'headband') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.03, 6, 16), accentMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.08;
      this.headAccessoryGroup.add(band);
    } else {
      // spiky
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 7), hairMat);
      cap.position.y = 0.2;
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
      chargeRatio = 0,
      particlesEnabled = true,
    } = {},
    dt
  ) {
    if (isDiving) {
      if (this.state !== 'DIVE') this.diveElapsed = 0;
      this.diveElapsed += dt;
      this.state = 'DIVE';
    } else if (isSliding) {
      this.state = 'SLIDE';
    } else if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - dt);
      if (this.actionTimer <= 0) {
        this.state = 'IDLE';
      }
    } else if (chargeRatio > 0.04) {
      this.state = 'WINDUP';
    } else if (speed > 9.5 || isSprinting) {
      this.state = 'SPRINT';
    } else if (isDribbling && speed > 0.4) {
      this.state = 'DRIBBLE';
    } else if (speed > 0.5) {
      this.state = 'RUN';
    } else {
      this.state = 'IDLE';
    }

    // Turn lean into direction changes
    let rotDelta = this.root.rotation.y - this._prevRotY;
    while (rotDelta > Math.PI) rotDelta -= Math.PI * 2;
    while (rotDelta < -Math.PI) rotDelta += Math.PI * 2;
    this._prevRotY = this.root.rotation.y;
    const targetLeanZ = THREE.MathUtils.clamp(-rotDelta * 4.5, -0.28, 0.28);

    let bodyRotX = 0;
    let bodyRotY = 0;
    let bodyY = 0;
    let lLegX = 0;
    let rLegX = 0;
    let lArmX = 0;
    let rArmX = 0;
    let lArmZ = 0.12;
    let rArmZ = -0.12;

    if (this.state === 'IDLE') {
      this.walkPhase += dt * 2.4;
      bodyY = Math.sin(this.walkPhase) * 0.025;
      lArmX = Math.sin(this.walkPhase) * 0.05;
      rArmX = -Math.sin(this.walkPhase) * 0.05;
    } else if (this.state === 'RUN' || this.state === 'SPRINT') {
      const freq = this.state === 'SPRINT' ? 15.5 : 10.5;
      const amp = this.state === 'SPRINT' ? 1.0 : 0.74;
      this.walkPhase += dt * freq;
      const s = Math.sin(this.walkPhase);
      lLegX = s * amp;
      rLegX = -s * amp;
      lArmX = -s * amp * 0.85;
      rArmX = s * amp * 0.85;
      bodyRotX = this.state === 'SPRINT' ? -0.24 : -0.11;
      bodyY = Math.abs(Math.cos(this.walkPhase)) * 0.065;
    } else if (this.state === 'DRIBBLE') {
      // Quick, tight foot touches near the ball
      this.walkPhase += dt * 14;
      const s = Math.sin(this.walkPhase);
      lLegX = s * 0.45;
      rLegX = -s * 0.55;
      lArmX = -0.25;
      rArmX = 0.25;
      lArmZ = 0.35;
      rArmZ = -0.35;
      bodyRotX = -0.2;
      bodyY = Math.abs(Math.cos(this.walkPhase)) * 0.04;
    } else if (this.state === 'WINDUP') {
      const c = Math.min(1, chargeRatio);
      bodyRotX = 0.14 + c * 0.24;
      bodyRotY = -0.35 * c;
      rLegX = 0.45 + c * 0.9;
      lLegX = -0.25;
      lArmX = -0.6 - c * 0.45;
      rArmX = 0.45 + c * 0.35;
    } else if (this.state === 'KICK' || this.state === 'PASS') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const swing = Math.sin(t * Math.PI);
      rLegX = (this.state === 'KICK' ? -1.45 : -0.95) * swing;
      lArmX = -0.85 * swing;
      bodyRotX = 0.2 * swing;
      bodyRotY = 0.32 * swing;
    } else if (this.state === 'BICYCLE') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const arc = Math.sin(t * Math.PI);
      bodyY = arc * 1.15;
      bodyRotX = t * Math.PI * 1.65;
      rLegX = -1.65 * arc;
      lLegX = 0.5 * arc;
    } else if (this.state === 'SLIDE') {
      bodyRotX = 1.15;
      bodyY = 0.24;
      rLegX = -0.85;
      lArmX = 0.7;
    } else if (this.state === 'DIVE') {
      const ramp = Math.min(1, this.diveElapsed * 7.5);
      const ease = 1 - Math.pow(1 - ramp, 3);
      bodyRotX = -1.28 * ease;
      bodyY = 0.38 * ease;
      lArmX = 2.6 * ease;
      rArmX = 2.6 * ease;
    } else if (this.state === 'CATCH') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const pull = Math.sin(t * Math.PI);
      lArmX = -1.3 * pull;
      rArmX = -1.3 * pull;
      bodyRotX = -0.15 * pull;
    } else if (this.state === 'THROW') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      rArmX = -2.2 * Math.sin(t * Math.PI);
      bodyRotX = -0.25 * Math.sin(t * Math.PI);
    } else if (this.state === 'CELEBRATE_1') {
      // Fist pump jump
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      bodyY = Math.abs(Math.sin(t * Math.PI * 2)) * 0.45;
      rArmX = -2.7;
      lArmX = -0.4;
    } else if (this.state === 'CELEBRATE_2') {
      // Airplane wings
      bodyRotX = -0.28;
      lArmZ = 1.4;
      rArmZ = -1.4;
    } else if (this.state === 'CELEBRATE_3') {
      // Backflip celebration
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      bodyY = Math.sin(t * Math.PI) * 1.1;
      bodyRotX = t * Math.PI * 2;
    } else if (this.state === 'STEPOVER') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      lLegX = Math.sin(t * Math.PI * 2) * 0.9;
      rLegX = -Math.sin(t * Math.PI * 2) * 0.9;
      bodyRotY = Math.sin(t * Math.PI * 2) * 0.45;
    } else if (this.state === 'ROULETTE') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      bodyRotY = t * Math.PI * 2;
      lArmZ = 0.65;
      rArmZ = -0.65;
    } else if (this.state === 'NUTMEG') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      rLegX = -1.25 * Math.sin(t * Math.PI);
      bodyRotX = -0.25 * Math.sin(t * Math.PI);
    } else if (this.state === 'PUNCH') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      rArmX = -2.4 * Math.sin(t * Math.PI);
      lArmX = -2.4 * Math.sin(t * Math.PI);
      bodyY = Math.sin(t * Math.PI) * 0.45;
    }

    const blend = Math.min(1, 18 * dt);
    this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, bodyRotX, blend);
    this.bodyPivot.rotation.y = THREE.MathUtils.lerp(this.bodyPivot.rotation.y, bodyRotY, blend);
    this.bodyPivot.rotation.z = THREE.MathUtils.lerp(this.bodyPivot.rotation.z, targetLeanZ, blend);
    this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, bodyY, blend);
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, lLegX, blend);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, rLegX, blend);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lArmX, blend);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rArmX, blend);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, lArmZ, blend);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, rArmZ, blend);

    // Blob shadow scales down gently when player is airborne
    const heightScale = Math.max(0.45, 1 - bodyY * 0.35);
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
