import * as THREE from 'three';
import { VISUALS } from './config.js';

export class ThemeManager {
  constructor(scene, lights, apronMat) {
    this.scene = scene;
    this.lights = lights; // { hemi, sun, rim }
    this.apronMat = apronMat;
    this.themeGroup = new THREE.Group();
    this.scene.add(this.themeGroup);

    this.currentTheme = VISUALS.defaultTheme;
    this.fogEnabled = true;
    this.currentFogColor = 0x16112c;
  }

  setFogEnabled(enabled) {
    this.fogEnabled = enabled;
    this.scene.fog = enabled
      ? new THREE.FogExp2(this.currentFogColor, VISUALS.fogDensity)
      : null;
  }

  applyTheme(themeName) {
    this.currentTheme = themeName;
    // Clear previous theme meshes
    while (this.themeGroup.children.length > 0) {
      const child = this.themeGroup.children.pop();
      if (child.geometry) child.geometry.dispose();
    }

    if (themeName === 'volcano') {
      this._buildVolcano();
    } else if (themeName === 'forest') {
      this._buildFrozenForest();
    } else {
      this._buildSpaceNebula();
    }

    this.setFogEnabled(this.fogEnabled);
  }

  _buildVolcano() {
    this.scene.background = new THREE.Color(0x11070f);
    this.currentFogColor = 0x260c14;
    this.apronMat.color.setHex(0x140b12);

    this.lights.hemi.color.setHex(0x7c4dff);
    this.lights.hemi.groundColor.setHex(0x2a0b08);
    this.lights.hemi.intensity = 0.85;
    this.lights.sun.color.setHex(0xffb38a);
    this.lights.sun.intensity = 1.45;
    this.lights.rim.color.setHex(0xff4518);
    this.lights.rim.intensity = 1.1;

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x1e131c,
      roughness: 0.9,
      flatShading: true,
    });
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0xff5500,
      emissive: 0xff3b00,
      emissiveIntensity: 1.9,
      roughness: 0.3,
    });

    // Volcanic peaks around the arena
    const peaks = [
      [-28, -32, 16, 22],
      [26, -34, 18, 25],
      [-34, 4, 14, 18],
      [35, 8, 15, 20],
      [-24, 34, 17, 21],
      [28, 32, 16, 19],
      [0, -44, 22, 28],
    ];

    peaks.forEach(([x, z, r, h], idx) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      cone.position.set(x, h / 2 - 1, z);
      cone.rotation.y = idx * 0.9;
      this.themeGroup.add(cone);

      // Glowing lava vein running down each volcano
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.65, h * 0.72, 0.45), lavaMat);
      vein.position.set(x * 0.82, h * 0.3, z * 0.82);
      vein.lookAt(0, 0, 0);
      vein.rotateX(0.45);
      this.themeGroup.add(vein);
    });

    // Ground lava cracks
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 18), lavaMat);
      crack.rotation.x = -Math.PI / 2;
      crack.rotation.z = angle;
      crack.position.set(Math.cos(angle) * 26, 0.01, Math.sin(angle) * 28);
      this.themeGroup.add(crack);
    }
  }

  _buildFrozenForest() {
    this.scene.background = new THREE.Color(0x181130);
    this.currentFogColor = 0x46245c; // Pink-purple mist
    this.apronMat.color.setHex(0x1f1938);

    this.lights.hemi.color.setHex(0xa5e4ff);
    this.lights.hemi.groundColor.setHex(0x2d183f);
    this.lights.hemi.intensity = 1.0;
    this.lights.sun.color.setHex(0xdbeafe);
    this.lights.sun.intensity = 1.35;
    this.lights.rim.color.setHex(0xe879f9);
    this.lights.rim.intensity = 0.95;

    // Instanced bare white trees
    const treeCount = 64;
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
      const dist = 21 + (i % 5) * 4.2;
      const tx = Math.cos(angle) * dist;
      const tz = Math.sin(angle) * (dist + 4);
      const scale = 0.75 + (i % 4) * 0.22;

      dummy.position.set(tx, 3.6 * scale, tz);
      dummy.rotation.set((i % 3 - 1) * 0.05, angle, (i % 2 - 0.5) * 0.06);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Two bare branches per tree
      for (let b = 0; b < 2; b++) {
        dummy.position.set(tx + (b === 0 ? 0.5 : -0.5) * scale, (4.8 + b * 0.9) * scale, tz);
        dummy.rotation.set(0.4, angle + b * 2.1, b === 0 ? -0.75 : 0.75);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        branches.setMatrixAt(i * 2 + b, dummy.matrix);
      }
    }

    this.themeGroup.add(trunks, branches);
  }

  _buildSpaceNebula() {
    this.scene.background = new THREE.Color(0x050614);
    this.currentFogColor = 0x0d0b28;
    this.apronMat.color.setHex(0x090a1c);

    this.lights.hemi.color.setHex(0x818cf8);
    this.lights.hemi.groundColor.setHex(0x090d1f);
    this.lights.hemi.intensity = 0.9;
    this.lights.sun.color.setHex(0xe0f2fe);
    this.lights.sun.intensity = 1.4;
    this.lights.rim.color.setHex(0x22d3ee);
    this.lights.rim.intensity = 1.05;

    // Instanced starfield
    const starCount = 260;
    const starGeo = new THREE.OctahedronGeometry(0.16, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xe0f7ff });
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < starCount; i++) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const phi = Math.acos(1 - ((i + 0.5) / starCount) * 0.75);
      const r = 52 + (i % 7) * 4;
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

    // Nebula rings in sky
    const nebulaColors = [0x9333ea, 0x06b6d4, 0xec4899];
    nebulaColors.forEach((col, i) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(28 + i * 7, 1.4, 8, 48),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.22,
        })
      );
      ring.position.set((i - 1) * 8, 22 + i * 3, -24);
      ring.rotation.set(0.9 + i * 0.2, 0.3 * i, 0.2);
      this.themeGroup.add(ring);
    });

    // Instanced stadium crowd in stands around the arena
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x131633,
      roughness: 0.7,
    });
    const standLeft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 34), standMat);
    standLeft.position.set(-16.5, 1.6, 0);
    const standRight = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 34), standMat);
    standRight.position.set(16.5, 1.6, 0);
    this.themeGroup.add(standLeft, standRight);

    const crowdCount = 160;
    const specGeo = new THREE.BoxGeometry(0.45, 0.75, 0.45);
    const specMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    });
    const crowd = new THREE.InstancedMesh(specGeo, specMat, crowdCount);
    const color = new THREE.Color();
    const palette = [0x2ef2d0, 0xff7b3d, 0xa855f7, 0xfbbf24];

    for (let i = 0; i < crowdCount; i++) {
      const side = i < crowdCount / 2 ? -1 : 1;
      const idx = i % (crowdCount / 2);
      const row = idx % 2;
      const colIdx = Math.floor(idx / 2);
      const z = -15.5 + (colIdx / (crowdCount / 4 - 1)) * 31;

      dummy.position.set(side * (15.6 + row * 1.1), 2.8 + row * 0.9, z);
      dummy.rotation.set(0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      crowd.setMatrixAt(i, dummy.matrix);

      color.setHex(palette[i % palette.length]);
      crowd.setColorAt(i, color);
    }
    this.themeGroup.add(crowd);
  }
}
