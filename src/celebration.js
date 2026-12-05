import * as THREE from 'three';
import { CELEBRATION, COLORS, GOAL } from './config.js';

export class GoalCelebration {
  constructor(scene, goalNetMat) {
    this.scene = scene;
    this.goalNetMat = goalNetMat;
    this.baseNetIntensity = goalNetMat.emissiveIntensity;
    this.active = false;
    this.elapsed = 0;

    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    // 1) Pooled Instanced Team-Colored Confetti Particles
    const pGeo = new THREE.BoxGeometry(0.18, 0.08, 0.24);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particles = new THREE.InstancedMesh(pGeo, pMat, CELEBRATION.particleCount);
    this.particleData = [];
    const confettiPalette = [COLORS.accentCyan, COLORS.accentOrange, 0xfbbf24, 0xffffff];
    const col = new THREE.Color();
    for (let i = 0; i < CELEBRATION.particleCount; i++) {
      this.particleData.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
      });
      col.setHex(confettiPalette[i % confettiPalette.length]);
      this.particles.setColorAt(i, col);
    }
    this.group.add(this.particles);

    // 2) Light beams erupting from goal
    this.beams = [];
    const beamMat = new THREE.MeshBasicMaterial({
      color: COLORS.accentCyan,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < CELEBRATION.beamCount; i++) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.85, 11, 8, 1, true), beamMat);
      const t = i / Math.max(1, CELEBRATION.beamCount - 1);
      beam.position.set(-3.2 + t * 6.4, 5.2, GOAL.zLine - 0.8);
      beam.rotation.z = (t - 0.5) * 0.45;
      beam.rotation.x = Math.PI;
      this.beams.push(beam);
      this.group.add(beam);
    }

    // 3) Rising crystal spikes behind the goal
    this.crystals = [];
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: COLORS.accentCyan,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      flatShading: true,
    });
    for (let i = 0; i < CELEBRATION.crystalCount; i++) {
      const t = i / Math.max(1, CELEBRATION.crystalCount - 1);
      const h = 2.4 + ((i * 7) % 5) * 0.55;
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.45, h, 5), crystalMat);
      crystal.position.set(-5.2 + t * 10.4, -h / 2, GOAL.zLine - 2.6 - (i % 2) * 0.9);
      crystal.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
      crystal.userData = { targetY: h * 0.48, startY: -h / 2 };
      this.crystals.push(crystal);
      this.group.add(crystal);
    }

    // 4) Sky Constellation Hologram of a player mid-kick
    this.hologram = this._buildConstellationHologram();
    this.hologram.position.set(0, 13.5, -14);
    this.group.add(this.hologram);

    this._dummy = new THREE.Object3D();
  }

  _buildConstellationHologram() {
    const holo = new THREE.Group();
    // Stylized mid-bicycle-kick player joints in local 2D/3D space
    const joints = [
      new THREE.Vector3(-0.2, 0.9, 0),   // 0: head
      new THREE.Vector3(0.0, 0.4, 0),    // 1: chest
      new THREE.Vector3(0.3, -0.3, 0),   // 2: hip
      new THREE.Vector3(-0.9, 0.5, 0.2), // 3: left hand
      new THREE.Vector3(0.8, 0.6, -0.2), // 4: right hand
      new THREE.Vector3(0.9, -0.8, 0),   // 5: trailing foot
      new THREE.Vector3(-0.4, 1.5, 0),   // 6: overhead kicking foot
    ];
    const edges = [
      [0, 1], [1, 2],
      [1, 3], [1, 4],
      [2, 5], [2, 6],
    ];

    const linePositions = [];
    for (const [a, b] of edges) {
      linePositions.push(joints[a].x, joints[a].y, joints[a].z);
      linePositions.push(joints[b].x, joints[b].y, joints[b].z);
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const lines = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.75 })
    );
    holo.add(lines);

    const starGeo = new THREE.OctahedronGeometry(0.14, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const j of joints) {
      const star = new THREE.Mesh(starGeo, starMat);
      star.position.copy(j);
      holo.add(star);
    }

    holo.scale.setScalar(2.6);
    return holo;
  }

  trigger(particlesEnabled = true) {
    this.active = true;
    this.elapsed = 0;
    this.group.visible = true;
    this.goalNetMat.emissiveIntensity = CELEBRATION.netGlowIntensity;
    this.particles.visible = particlesEnabled;

    for (let i = 0; i < CELEBRATION.particleCount; i++) {
      const p = this.particleData[i];
      p.pos.set((Math.random() - 0.5) * GOAL.width, 0.8 + Math.random() * 1.4, GOAL.zLine - 0.4);
      p.vel.set(
        (Math.random() - 0.5) * 12,
        4 + Math.random() * 9,
        2 + Math.random() * 10
      );
    }

    for (const c of this.crystals) {
      c.position.y = c.userData.startY;
    }
  }

  stop() {
    this.active = false;
    this.group.visible = false;
    this.goalNetMat.emissiveIntensity = this.baseNetIntensity;
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;

    // Update particles
    if (this.particles.visible) {
      for (let i = 0; i < CELEBRATION.particleCount; i++) {
        const p = this.particleData[i];
        p.vel.y -= 14 * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y < 0.1) {
          p.pos.y = 0.1;
          p.vel.y *= -0.45;
        }
        this._dummy.position.copy(p.pos);
        this._dummy.rotation.set(this.elapsed * 3 + i, this.elapsed * 2, 0);
        this._dummy.scale.setScalar(Math.max(0.1, 1 - this.elapsed * 0.35));
        this._dummy.updateMatrix();
        this.particles.setMatrixAt(i, this._dummy.matrix);
      }
      this.particles.instanceMatrix.needsUpdate = true;
    }

    // Rise crystals behind goal
    const riseAlpha = Math.min(1, this.elapsed * 2.4);
    for (const c of this.crystals) {
      c.position.y = THREE.MathUtils.lerp(c.userData.startY, c.userData.targetY, riseAlpha);
    }

    // Gentle hologram pulse & rotation
    this.hologram.rotation.y = Math.sin(this.elapsed * 1.2) * 0.25;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.stop();
    const mats = new Set();
    this.group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      const mList = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mList) {
        if (m) mats.add(m);
      }
    });
    for (const m of mats) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
