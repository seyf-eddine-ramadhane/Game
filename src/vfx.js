import * as THREE from 'three';
import { ARENA, COLORS, JUICE } from './config.js';

export class VfxManager {
  constructor(scene) {
    this.scene = scene;
    this.enabled = true;

    // Pooled sparks (InstancedMesh)
    this.maxSparks = 48;
    const sparkGeo = new THREE.OctahedronGeometry(0.08, 0);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });
    this.sparksMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, this.maxSparks);
    this.sparksMesh.frustumCulled = false;
    this.sparks = Array.from({ length: this.maxSparks }, () => ({
      active: false,
      life: 0,
      maxLife: 0.3,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
    }));
    scene.add(this.sparksMesh);

    // Pooled turf/footstep dust (InstancedMesh)
    this.maxDust = 40;
    const dustGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.45,
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, this.maxDust);
    this.dustMesh.frustumCulled = false;
    this.dust = Array.from({ length: this.maxDust }, () => ({
      active: false,
      life: 0,
      maxLife: 0.4,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
    }));
    scene.add(this.dustMesh);

    // Pooled expanding rings (shockwaves, pass receiver rings, glass ripples)
    this.rings = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: COLORS.accentCyan,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 24), mat);
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.3,
        maxScale: 3.0,
      });
    }

    this._dummy = new THREE.Object3D();
    this._zeroMatrix();
  }

  _zeroMatrix() {
    this._dummy.scale.setScalar(0);
    this._dummy.updateMatrix();
    for (let i = 0; i < this.maxSparks; i++) this.sparksMesh.setMatrixAt(i, this._dummy.matrix);
    for (let i = 0; i < this.maxDust; i++) this.dustMesh.setMatrixAt(i, this._dummy.matrix);
    this.sparksMesh.instanceMatrix.needsUpdate = true;
    this.dustMesh.instanceMatrix.needsUpdate = true;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.sparksMesh.visible = enabled;
    this.dustMesh.visible = enabled;
  }

  spawnSparks(pos, count = JUICE.sparkCount) {
    if (!this.enabled || !pos) return;
    let spawned = 0;
    for (const s of this.sparks) {
      if (!s.active) {
        s.active = true;
        s.life = 0;
        s.maxLife = 0.22 + Math.random() * 0.18;
        s.pos.set(pos.x, pos.y, pos.z);
        s.vel.set(
          (Math.random() - 0.5) * 14,
          2 + Math.random() * 7,
          (Math.random() - 0.5) * 14
        );
        if (++spawned >= count) break;
      }
    }
  }

  spawnDust(pos, count = 5) {
    if (!this.enabled || !pos) return;
    let spawned = 0;
    for (const d of this.dust) {
      if (!d.active) {
        d.active = true;
        d.life = 0;
        d.maxLife = 0.28 + Math.random() * 0.2;
        d.pos.set(pos.x + (Math.random() - 0.5) * 0.35, 0.12, pos.z + (Math.random() - 0.5) * 0.35);
        d.vel.set((Math.random() - 0.5) * 2.4, 0.8 + Math.random() * 1.4, (Math.random() - 0.5) * 2.4);
        if (++spawned >= count) break;
      }
    }
  }

  spawnRing(pos, { color = 0xffffff, maxScale = 3.2, duration = 0.28, rotX = -Math.PI / 2, rotY = 0 } = {}) {
    if (!pos) return;
    const r = this.rings.find((item) => !item.active) || this.rings[0];
    r.active = true;
    r.life = 0;
    r.maxLife = duration;
    r.maxScale = maxScale;
    r.mat.color.setHex(color);
    r.mat.opacity = 0.9;
    r.mesh.position.set(pos.x, Math.max(0.04, pos.y), pos.z);
    r.mesh.rotation.set(rotX, rotY, 0);
    r.mesh.scale.setScalar(0.5);
    r.mesh.visible = true;
  }

  spawnGlassRipple(pos) {
    if (!pos) return;
    const nearSideX = Math.abs(Math.abs(pos.x) - ARENA.halfWidth) < 1.0;
    this.spawnRing(pos, {
      color: 0x7ce8ff,
      maxScale: 4.0,
      duration: JUICE.glassRippleDuration,
      rotX: 0,
      rotY: nearSideX ? Math.PI / 2 : 0,
    });
  }

  update(dt) {
    if (this.enabled) {
      let sparksDirty = false;
      for (let i = 0; i < this.maxSparks; i++) {
        const s = this.sparks[i];
        if (!s.active) continue;
        sparksDirty = true;
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.active = false;
          this._dummy.scale.setScalar(0);
        } else {
          s.vel.y -= 18 * dt;
          s.pos.addScaledVector(s.vel, dt);
          const t = 1 - s.life / s.maxLife;
          this._dummy.position.copy(s.pos);
          this._dummy.rotation.set(s.life * 12, s.life * 9, 0);
          this._dummy.scale.setScalar(t);
        }
        this._dummy.updateMatrix();
        this.sparksMesh.setMatrixAt(i, this._dummy.matrix);
      }
      if (sparksDirty) this.sparksMesh.instanceMatrix.needsUpdate = true;

      let dustDirty = false;
      for (let i = 0; i < this.maxDust; i++) {
        const d = this.dust[i];
        if (!d.active) continue;
        dustDirty = true;
        d.life += dt;
        if (d.life >= d.maxLife) {
          d.active = false;
          this._dummy.scale.setScalar(0);
        } else {
          d.pos.addScaledVector(d.vel, dt);
          const t = d.life / d.maxLife;
          this._dummy.position.copy(d.pos);
          this._dummy.scale.setScalar((1 - t) * 1.15);
        }
        this._dummy.updateMatrix();
        this.dustMesh.setMatrixAt(i, this._dummy.matrix);
      }
      if (dustDirty) this.dustMesh.instanceMatrix.needsUpdate = true;
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        const t = r.life / r.maxLife;
        r.mesh.scale.setScalar(0.5 + t * r.maxScale);
        r.mat.opacity = (1 - t) * 0.85;
      }
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const inst of [this.sparksMesh, this.dustMesh]) {
      if (!inst) continue;
      if (inst.geometry) inst.geometry.dispose();
      if (inst.material) inst.material.dispose();
      if (inst.parent) inst.parent.remove(inst);
    }
    for (const r of this.rings) {
      if (r.mesh.geometry) r.mesh.geometry.dispose();
      if (r.mat) r.mat.dispose();
      if (r.mesh.parent) r.mesh.parent.remove(r.mesh);
    }
    this.rings.length = 0;
  }
}
