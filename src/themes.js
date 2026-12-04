import * as THREE from 'three';
import { ARENA, COLORS } from './config.js';

function disposeObject3D(obj) {
  if (obj.geometry) obj.geometry.dispose();
  if (obj.material) {
    if (Array.isArray(obj.material)) {
      obj.material.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    } else {
      if (obj.material.map) obj.material.map.dispose();
      obj.material.dispose();
    }
  }
}

export class ThemeManager {
  constructor(scene, lights, apronMat, trimMat) {
    this.scene = scene;
    this.lights = lights;
    this.apronMat = apronMat;
    this.trimMat = trimMat;
    this.themeGroup = new THREE.Group();
    this.scene.add(this.themeGroup);

    this.currentTheme = 'volcano';
    this.fogEnabled = true;
    this.particlesEnabled = true;
    this.currentFogColor = 0x260c14;

    this._elapsed = 0;
    this._lavaMat = null;
    this._embers = null;
    this._emberData = [];
    this._snow = null;
    this._snowData = [];
    this._aurora = null;
    this._planet = null;
    this._nebulaMat = null;
    this._dummy = new THREE.Object3D();
  }

  setFogEnabled(enabled) {
    this.fogEnabled = enabled;
    this.scene.fog = enabled
      ? new THREE.FogExp2(this.currentFogColor, 0.011)
      : null;
  }

  setParticlesEnabled(enabled) {
    this.particlesEnabled = enabled;
    if (this._embers) this._embers.visible = enabled;
    if (this._snow) this._snow.visible = enabled;
  }

  applyTheme(themeName) {
    this.currentTheme = themeName;
    this._lavaMat = null;
    this._embers = null;
    this._emberData = [];
    this._snow = null;
    this._snowData = [];
    this._aurora = null;
    this._planet = null;
    this._nebulaMat = null;

    // Properly dispose both geometries and materials on theme switch
    while (this.themeGroup.children.length > 0) {
      const child = this.themeGroup.children.pop();
      child.traverse((node) => disposeObject3D(node));
    }

    if (themeName === 'volcano') {
      this._buildVolcano();
    } else if (themeName === 'forest') {
      this._buildFrozenForest();
    } else {
      this._buildSpaceNebula();
    }

    this.setFogEnabled(this.fogEnabled);
    this.setParticlesEnabled(this.particlesEnabled);
  }

  _buildVolcano() {
    this.scene.background = new THREE.Color(0x11070f);
    this.currentFogColor = 0x260c14;
    this.apronMat.color.setHex(0x140b12);
    this.trimMat.color.setHex(0xff5a2a);
    this.trimMat.emissive.setHex(0xff5a2a);

    this.lights.hemi.color.setHex(0x7c4dff);
    this.lights.hemi.groundColor.setHex(0x2a0b08);
    this.lights.hemi.intensity = 0.85;
    this.lights.sun.color.setHex(0xffb38a);
    this.lights.sun.intensity = 1.45;
    this.lights.rim.color.setHex(0xff4518);
    this.lights.rim.intensity = 1.15;

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x1e131c,
      roughness: 0.9,
      flatShading: true,
    });
    this._lavaMat = new THREE.MeshStandardMaterial({
      color: 0xff5500,
      emissive: 0xff3b00,
      emissiveIntensity: 1.7,
      roughness: 0.3,
    });

    const peaks = [
      [-30, -34, 16, 22],
      [28, -36, 18, 25],
      [-36, 4, 14, 18],
      [37, 8, 15, 20],
      [-26, 36, 17, 21],
      [30, 34, 16, 19],
      [0, -46, 22, 28],
    ];

    peaks.forEach(([x, z, r, h], idx) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      cone.position.set(x, h / 2 - 1, z);
      cone.rotation.y = idx * 0.9;
      this.themeGroup.add(cone);

      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.65, h * 0.72, 0.45), this._lavaMat);
      vein.position.set(x * 0.82, h * 0.3, z * 0.82);
      vein.lookAt(0, 0, 0);
      vein.rotateX(0.45);
      this.themeGroup.add(vein);
    });

    // Instanced rising volcano embers
    const emberCount = 70;
    const emberGeo = new THREE.OctahedronGeometry(0.11, 0);
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff8c32 });
    this._embers = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
    this._embers.frustumCulled = false;
    for (let i = 0; i < emberCount; i++) {
      this._emberData.push({
        x: (Math.random() - 0.5) * 52,
        y: Math.random() * 18,
        z: (Math.random() - 0.5) * 56,
        speed: 1.8 + Math.random() * 2.5,
      });
    }
    this.themeGroup.add(this._embers);
  }

  _buildFrozenForest() {
    this.scene.background = new THREE.Color(0x181130);
    this.currentFogColor = 0x46245c;
    this.apronMat.color.setHex(0x1f1938);
    this.trimMat.color.setHex(0xe879f9);
    this.trimMat.emissive.setHex(0xe879f9);

    this.lights.hemi.color.setHex(0xa5e4ff);
    this.lights.hemi.groundColor.setHex(0x2d183f);
    this.lights.hemi.intensity = 1.0;
    this.lights.sun.color.setHex(0xdbeafe);
    this.lights.sun.intensity = 1.35;
    this.lights.rim.color.setHex(0xe879f9);
    this.lights.rim.intensity = 1.0;

    // Instanced bare white trees
    const treeCount = 60;
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 7.5, 6);
    const branchGeo = new THREE.CylinderGeometry(0.05, 0.1, 3.0, 5);
    const whiteBarkMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5ff,
      emissive: 0x3b2654,
      emissiveIntensity: 0.25,
      roughness: 0.75,
      flatShading: true,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, whiteBarkMat, treeCount);
    const branches = new THREE.InstancedMesh(branchGeo, whiteBarkMat, treeCount * 2);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.08;
      const dist = 24 + (i % 5) * 4.2;
      const tx = Math.cos(angle) * dist;
      const tz = Math.sin(angle) * (dist + 4);
      const scale = 0.75 + (i % 4) * 0.22;

      dummy.position.set(tx, 3.6 * scale, tz);
      dummy.rotation.set(((i % 3) - 1) * 0.05, angle, ((i % 2) - 0.5) * 0.06);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      for (let b = 0; b < 2; b++) {
        dummy.position.set(tx + (b === 0 ? 0.5 : -0.5) * scale, (4.8 + b * 0.9) * scale, tz);
        dummy.rotation.set(0.4, angle + b * 2.1, b === 0 ? -0.75 : 0.75);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        branches.setMatrixAt(i * 2 + b, dummy.matrix);
      }
    }
    this.themeGroup.add(trunks, branches);

    // Aurora ribbon in sky
    const auroraMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    this._aurora = new THREE.Mesh(new THREE.PlaneGeometry(76, 8, 24, 2), auroraMat);
    this._aurora.position.set(0, 24, -34);
    this._aurora.rotation.x = 0.35;
    this.themeGroup.add(this._aurora);

    // Instanced falling snow
    const snowCount = 90;
    this._snow = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.08, 0),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
      snowCount
    );
    this._snow.frustumCulled = false;
    for (let i = 0; i < snowCount; i++) {
      this._snowData.push({
        x: (Math.random() - 0.5) * (ARENA.width + 20),
        y: Math.random() * 18 + 1,
        z: (Math.random() - 0.5) * (ARENA.depth + 20),
        speed: 1.6 + Math.random() * 1.4,
      });
    }
    this.themeGroup.add(this._snow);
  }

  _buildSpaceNebula() {
    this.scene.background = new THREE.Color(0x050614);
    this.currentFogColor = 0x0d0b28;
    this.apronMat.color.setHex(0x090a1c);
    this.trimMat.color.setHex(COLORS.accentCyan);
    this.trimMat.emissive.setHex(COLORS.accentCyan);

    this.lights.hemi.color.setHex(0x818cf8);
    this.lights.hemi.groundColor.setHex(0x090d1f);
    this.lights.hemi.intensity = 0.9;
    this.lights.sun.color.setHex(0xe0f2fe);
    this.lights.sun.intensity = 1.4;
    this.lights.rim.color.setHex(0x22d3ee);
    this.lights.rim.intensity = 1.1;

    // Instanced starfield
    const starCount = 260;
    const stars = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0xe0f7ff }),
      starCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < starCount; i++) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const phi = Math.acos(1 - ((i + 0.5) / starCount) * 0.75);
      const r = 56 + (i % 7) * 4;
      dummy.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        Math.max(4, r * Math.cos(phi)),
        r * Math.sin(phi) * Math.sin(theta)
      );
      dummy.scale.setScalar(0.6 + (i % 4) * 0.35);
      dummy.updateMatrix();
      stars.setMatrixAt(i, dummy.matrix);
    }
    this.themeGroup.add(stars);

    // Nebula shader backdrop
    this._nebulaMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float n = sin(p.x * 7.0 + uTime * 0.3) * cos(p.y * 6.0 - uTime * 0.25);
          float glow = smoothstep(0.5, 0.0, length(p)) * (0.5 + 0.5 * n);
          vec3 col = mix(vec3(0.45, 0.12, 0.85), vec3(0.05, 0.8, 0.95), vUv.x);
          gl_FragColor = vec4(col, glow * 0.42);
        }
      `,
    });
    const nebulaPlane = new THREE.Mesh(new THREE.PlaneGeometry(90, 40), this._nebulaMat);
    nebulaPlane.position.set(0, 22, -46);
    this.themeGroup.add(nebulaPlane);

    // Rotating ringed planet
    this._planet = new THREE.Group();
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 24, 18),
      new THREE.MeshStandardMaterial({ color: 0x6366f1, emissive: 0x1e1b4b, roughness: 0.6 })
    );
    const pRing = new THREE.Mesh(
      new THREE.RingGeometry(7.2, 10.2, 48),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    pRing.rotation.x = Math.PI / 2.4;
    this._planet.add(sphere, pRing);
    this._planet.position.set(24, 24, -44);
    this.themeGroup.add(this._planet);
  }

  update(dt, intensity = 0) {
    this._elapsed += dt;

    if (this._lavaMat) {
      // Beat-pulsing lava veins
      const beat = Math.pow(0.5 + 0.5 * Math.sin(this._elapsed * 4.2), 2);
      this._lavaMat.emissiveIntensity = 1.2 + beat * (0.8 + intensity * 1.1);
    }

    if (this._embers && this._embers.visible) {
      for (let i = 0; i < this._emberData.length; i++) {
        const e = this._emberData[i];
        e.y += e.speed * dt;
        if (e.y > 20) e.y = 0.5;
        this._dummy.position.set(e.x + Math.sin(this._elapsed * 2 + i) * 0.4, e.y, e.z);
        this._dummy.scale.setScalar(0.8);
        this._dummy.updateMatrix();
        this._embers.setMatrixAt(i, this._dummy.matrix);
      }
      this._embers.instanceMatrix.needsUpdate = true;
    }

    if (this._aurora) {
      this._aurora.position.x = Math.sin(this._elapsed * 0.35) * 4.0;
    }

    if (this._snow && this._snow.visible) {
      for (let i = 0; i < this._snowData.length; i++) {
        const s = this._snowData[i];
        s.y -= s.speed * dt;
        if (s.y < 0.2) s.y = 18;
        this._dummy.position.set(s.x + Math.sin(this._elapsed + i) * 0.3, s.y, s.z);
        this._dummy.scale.setScalar(1);
        this._dummy.updateMatrix();
        this._snow.setMatrixAt(i, this._dummy.matrix);
      }
      this._snow.instanceMatrix.needsUpdate = true;
    }

    if (this._planet) {
      this._planet.rotation.y += dt * 0.14;
    }
    if (this._nebulaMat) {
      this._nebulaMat.uniforms.uTime.value = this._elapsed;
    }
  }
}
