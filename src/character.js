import * as THREE from 'three';
import { COLORS } from './config.js';

export class LowPolyCharacter {
  constructor(scene, color, { isKeeper = false } = {}) {
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    const outfitMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.45,
      metalness: 0.15,
      flatShading: true,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x13182b,
      roughness: 0.6,
      flatShading: true,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf4cbb2,
      roughness: 0.65,
      flatShading: true,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: COLORS.shoeGlow,
      emissive: COLORS.shoeGlow,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.3), outfitMat);
    torso.position.y = 1.04;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Shorts
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.28), darkMat);
    shorts.position.y = 0.66;
    shorts.castShadow = true;
    this.bodyPivot.add(shorts);

    // Head + Visor
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), skinMat);
    head.position.y = 1.56;
    head.castShadow = true;
    this.bodyPivot.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.14), darkMat);
    visor.position.set(0, 1.58, -0.15);
    this.bodyPivot.add(visor);

    // Arms
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.34, 1.28, 0);
    const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), outfitMat);
    lArmMesh.position.y = -0.22;
    lArmMesh.castShadow = true;
    this.leftArm.add(lArmMesh);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.34, 1.28, 0);
    const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), outfitMat);
    rArmMesh.position.y = -0.22;
    rArmMesh.castShadow = true;
    this.rightArm.add(rArmMesh);

    if (isKeeper) {
      const gloveMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x2ef2d0,
        emissiveIntensity: 0.45,
      });
      const lGlove = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), gloveMat);
      lGlove.position.y = -0.48;
      const rGlove = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), gloveMat);
      rGlove.position.y = -0.48;
      this.leftArm.add(lGlove);
      this.rightArm.add(rGlove);
    }

    this.bodyPivot.add(this.leftArm, this.rightArm);

    // Legs + Glowing Neon Shoes
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.14, 0.56, 0);
    const lLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), darkMat);
    lLegMesh.position.y = -0.23;
    lLegMesh.castShadow = true;
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), shoeMat);
    lShoe.position.set(0, -0.5, -0.04);
    this.leftLeg.add(lLegMesh, lShoe);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.14, 0.56, 0);
    const rLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), darkMat);
    rLegMesh.position.y = -0.23;
    rLegMesh.castShadow = true;
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), shoeMat);
    rShoe.position.set(0, -0.5, -0.04);
    this.rightLeg.add(rLegMesh, rShoe);

    this.bodyPivot.add(this.leftLeg, this.rightLeg);

    // Sprint neon shoe light trail (world-space)
    this._trailLen = 12;
    this._trailPos = new Float32Array(this._trailLen * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this._trailPos, 3));
    this.sprintTrailMat = new THREE.LineBasicMaterial({
      color: COLORS.shoeGlow,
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

    // Reset base pose smoothly
    let bodyRotX = 0;
    let bodyY = 0;
    let lLegX = 0;
    let rLegX = 0;
    let lArmX = 0;
    let rArmX = 0;

    if (this.state === 'IDLE') {
      this.walkPhase += dt * 2.5;
      bodyY = Math.sin(this.walkPhase) * 0.02;
    } else if (this.state === 'RUN' || this.state === 'SPRINT' || this.state === 'DRIBBLE') {
      const freq = this.state === 'SPRINT' ? 15 : this.state === 'DRIBBLE' ? 12 : 10;
      const amp = this.state === 'SPRINT' ? 0.95 : this.state === 'DRIBBLE' ? 0.55 : 0.72;
      this.walkPhase += dt * freq;
      const s = Math.sin(this.walkPhase);
      lLegX = s * amp;
      rLegX = -s * amp;
      lArmX = -s * amp * 0.85;
      rArmX = s * amp * 0.85;
      bodyRotX = this.state === 'SPRINT' ? -0.22 : this.state === 'DRIBBLE' ? -0.18 : -0.1;
      bodyY = Math.abs(Math.cos(this.walkPhase)) * 0.06;
    } else if (this.state === 'WINDUP') {
      const c = Math.min(1, chargeRatio);
      bodyRotX = 0.14 + c * 0.22;
      rLegX = 0.45 + c * 0.85; // Pull kicking leg back
      lLegX = -0.25;
      lArmX = -0.55 - c * 0.45;
      rArmX = 0.45 + c * 0.35;
    } else if (this.state === 'KICK' || this.state === 'PASS') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const swing = Math.sin(t * Math.PI);
      rLegX = (this.state === 'KICK' ? -1.4 : -0.95) * swing;
      lArmX = -0.8 * swing;
      bodyRotX = 0.18 * swing;
    } else if (this.state === 'BICYCLE') {
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);
      const arc = Math.sin(t * Math.PI);
      bodyY = arc * 1.15;
      bodyRotX = t * Math.PI * 1.65;
      rLegX = -1.6 * arc;
      lLegX = 0.5 * arc;
    } else if (this.state === 'SLIDE') {
      bodyRotX = 1.15;
      bodyY = 0.24;
      rLegX = -0.85;
      lArmX = 0.7;
    } else if (this.state === 'DIVE') {
      // Speed-ramp extension: fast snap at start of dive
      const ramp = Math.min(1, this.diveElapsed * 7.5);
      const ease = 1 - Math.pow(1 - ramp, 3);
      bodyRotX = -1.28 * ease;
      bodyY = 0.38 * ease;
      lArmX = 2.6 * ease;
      rArmX = 2.6 * ease;
    }

    const blend = Math.min(1, 18 * dt);
    this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, bodyRotX, blend);
    this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, bodyY, blend);
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, lLegX, blend);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, rLegX, blend);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, lArmX, blend);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, rArmX, blend);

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
