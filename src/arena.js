import * as THREE from 'three';
import { ARENA, COLORS, GOAL, GOAL_ZONE } from './config.js';
import { ThemeManager } from './themes.js';

function createPitchTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1340;
  const ctx = canvas.getContext('2d');

  // Dark blue-purple mowing stripes
  const bands = 12;
  const bandHeight = canvas.height / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#161438' : '#1f1c4d';
    ctx.fillRect(0, i * bandHeight, canvas.width, bandHeight);
  }

  // Subtle wear patches near goal mouth & center spot
  const addWear = (cx, cy, r) => {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, 'rgba(42, 34, 68, 0.45)');
    grad.addColorStop(1, 'rgba(42, 34, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  addWear(512, 90, 140);
  addWear(512, 670, 120);

  // Subtle painterly stipple
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  for (let i = 0; i < 1600; i++) {
    const x = (i * 197) % canvas.width;
    const y = (i * 313) % canvas.height;
    ctx.fillRect(x, y, 6, 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createLedTexture(text, bgHex = '#0d142c', fgHex = '#2ef2d0') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = fgHex;
  ctx.font = '900 40px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 49);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addPitchMarkings(group) {
  const lineMat = new THREE.MeshBasicMaterial({
    color: COLORS.pitchLine,
  });

  const y = 0.014;
  const lineWidth = 0.16;

  const addRectOutline = (cx, cz, w, d) => {
    const halfW = w / 2;
    const halfD = d / 2;

    const top = new THREE.Mesh(new THREE.PlaneGeometry(w + lineWidth, lineWidth), lineMat);
    top.rotation.x = -Math.PI / 2;
    top.position.set(cx, y, cz - halfD);
    group.add(top);

    const bottom = new THREE.Mesh(new THREE.PlaneGeometry(w + lineWidth, lineWidth), lineMat);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(cx, y, cz + halfD);
    group.add(bottom);

    const left = new THREE.Mesh(new THREE.PlaneGeometry(lineWidth, d + lineWidth), lineMat);
    left.rotation.x = -Math.PI / 2;
    left.position.set(cx - halfW, y, cz);
    group.add(left);

    const right = new THREE.Mesh(new THREE.PlaneGeometry(lineWidth, d + lineWidth), lineMat);
    right.rotation.x = -Math.PI / 2;
    right.position.set(cx + halfW, y, cz);
    group.add(right);
  };

  addRectOutline(0, 0, ARENA.width - 0.8, ARENA.depth - 0.8);

  // Half-circle Goal Zone
  const zoneRadius = GOAL_ZONE.radius;
  const zoneTintMat = new THREE.MeshBasicMaterial({
    color: GOAL_ZONE.tintColor,
    transparent: true,
    opacity: GOAL_ZONE.tintOpacity,
    depthWrite: false,
  });
  const zoneTint = new THREE.Mesh(
    new THREE.CircleGeometry(zoneRadius, 48, Math.PI, Math.PI),
    zoneTintMat
  );
  zoneTint.rotation.x = -Math.PI / 2;
  zoneTint.position.set(GOAL_ZONE.centerX, y - 0.002, GOAL_ZONE.centerZ);
  group.add(zoneTint);

  const zoneArc = new THREE.Mesh(
    new THREE.RingGeometry(zoneRadius - lineWidth * 0.5, zoneRadius + lineWidth * 0.5, 64, 1, Math.PI, Math.PI),
    lineMat
  );
  zoneArc.rotation.x = -Math.PI / 2;
  zoneArc.position.set(GOAL_ZONE.centerX, y, GOAL_ZONE.centerZ);
  group.add(zoneArc);

  // Penalty spot & opposite D-arc
  const goalLineZ = -ARENA.halfDepth + 0.4;
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), lineMat);
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, y + 0.002, goalLineZ + 11.0);
  group.add(spot);

  const arc = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.36, 48, 1, 0, Math.PI), lineMat);
  arc.rotation.x = -Math.PI / 2;
  arc.rotation.z = Math.PI;
  arc.position.set(0, y, ARENA.halfDepth - 0.4);
  group.add(arc);

  return zoneTintMat;
}

function createGlassWallSegment(width, startX, startZ, rotY, trimMat) {
  const wallGroup = new THREE.Group();
  wallGroup.position.set(startX, 0, startZ);
  wallGroup.rotation.y = rotY;

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: COLORS.glassTint,
    transparent: true,
    opacity: 0.12,
    roughness: 0.08,
    metalness: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(width, ARENA.wallTotalHeight),
    glassMat
  );
  glass.position.set(0, ARENA.wallTotalHeight / 2, -0.02);
  wallGroup.add(glass);

  const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, 0.08), trimMat);
  bottomRail.position.set(0, 0.04, -0.02);
  wallGroup.add(bottomRail);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.08), trimMat);
  topRail.position.set(0, ARENA.wallTotalHeight, -0.02);
  wallGroup.add(topRail);

  return wallGroup;
}

function createGoalFrameAndNet(zLine, netColor, flipZ = false) {
  const goalGroup = new THREE.Group();
  const halfW = GOAL.width / 2;
  const h = GOAL.height;
  const d = flipZ ? -GOAL.depth : GOAL.depth;
  const r = 0.065;

  const postMat = new THREE.MeshStandardMaterial({
    color: COLORS.goalFrame,
    emissive: 0x882233,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.35,
  });

  const postGeo = new THREE.CylinderGeometry(r, r, h, 14);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-halfW, h / 2, zLine);
  leftPost.castShadow = true;
  goalGroup.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(halfW, h / 2, zLine);
  rightPost.castShadow = true;
  goalGroup.add(rightPost);

  const crossbar = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, GOAL.width + r * 2, 14),
    postMat
  );
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, h, zLine);
  crossbar.castShadow = true;
  goalGroup.add(crossbar);

  const netMat = new THREE.MeshStandardMaterial({
    color: netColor,
    emissive: netColor,
    emissiveIntensity: 0.35,
    wireframe: true,
    transparent: true,
    opacity: 0.48,
  });

  const backNetGeo = new THREE.PlaneGeometry(GOAL.width, h, 18, 8);
  const backNet = new THREE.Mesh(backNetGeo, netMat);
  backNet.position.set(0, h / 2, zLine - d);
  goalGroup.add(backNet);

  const roofNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.width, Math.abs(d), 18, 6), netMat);
  roofNet.rotation.x = Math.PI / 2;
  roofNet.position.set(0, h, zLine - d / 2);
  goalGroup.add(roofNet);

  const leftNet = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(d), h, 6, 8), netMat);
  leftNet.rotation.y = Math.PI / 2;
  leftNet.position.set(-halfW, h / 2, zLine - d / 2);
  goalGroup.add(leftNet);

  const rightNet = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(d), h, 6, 8), netMat);
  rightNet.rotation.y = Math.PI / 2;
  rightNet.position.set(halfW, h / 2, zLine - d / 2);
  goalGroup.add(rightNet);

  return { goalGroup, netMat, postMat, backNetGeo };
}

function createStadiumRing(group) {
  const standMat = new THREE.MeshStandardMaterial({ color: 0x11152c, roughness: 0.85 });

  // Tiered stands on left, right, and +Z end
  const stands = [
    [-16.8, 1.5, 0, 3.6, 3.0, 36],
    [16.8, 1.5, 0, 3.6, 3.0, 36],
    [0, 1.5, 20.8, 30, 3.0, 3.6],
  ];
  for (const [x, y, z, w, h, d] of stands) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), standMat);
    m.position.set(x, y, z);
    group.add(m);
  }

  // Generic neon LED boards along stands
  const ledSpecs = [
    ['REMATCH BOX', -14.8, 1.2, 0, Math.PI / 2, 18, '#2ef2d0'],
    ['PASS TO SCORE', 14.8, 1.2, 0, -Math.PI / 2, 18, '#ff7b3d'],
    ['18-YARD ARENA', 0, 1.2, 18.8, Math.PI, 16, '#a855f7'],
  ];
  for (const [label, x, y, z, rotY, w, fg] of ledSpecs) {
    const tex = createLedTexture(label, '#090e22', fg);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 1.35),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    board.position.set(x, y, z);
    board.rotation.y = rotY;
    group.add(board);
  }

  // 4 Floodlight towers + translucent light cones
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xe0f7ff });
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const corners = [
    [-16, -20],
    [16, -20],
    [-16, 20],
    [16, 20],
  ];
  for (const [cx, cz] of corners) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 16, 8), towerMat);
    pole.position.set(cx, 8, cz);
    group.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.6), lampMat);
    head.position.set(cx, 16, cz);
    head.lookAt(0, 0, 0);
    group.add(head);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(7.5, 18, 12, 1, true), coneMat);
    cone.position.set(cx * 0.65, 8.5, cz * 0.65);
    cone.lookAt(0, 0, 0);
    cone.rotateX(Math.PI / 2);
    group.add(cone);
  }

  // Instanced animated crowd in stands (1 draw call)
  const crowdCount = 180;
  const crowdGeo = new THREE.BoxGeometry(0.42, 0.72, 0.42);
  const crowdMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
    roughness: 0.45,
  });
  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdCount);
  const crowdBase = [];
  const color = new THREE.Color();
  const palette = [0x2ef2d0, 0xff7b3d, 0xa855f7, 0xfbbf24, 0x60a5fa];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < crowdCount; i++) {
    let x, y, z, rotY;
    if (i < 130) {
      const side = i < 65 ? -1 : 1;
      const idx = i % 65;
      const row = idx % 2;
      const col = Math.floor(idx / 2);
      x = side * (15.8 + row * 1.15);
      y = 3.35 + row * 0.75;
      z = -16 + (col / 32) * 32;
      rotY = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    } else {
      const idx = i - 130;
      const row = idx % 2;
      const col = Math.floor(idx / 2);
      x = -13 + (col / 24) * 26;
      y = 3.35 + row * 0.75;
      z = 19.8 + row * 1.15;
      rotY = Math.PI;
    }
    crowdBase.push({ x, y, z, rotY, phase: i * 0.7 });
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(palette[i % palette.length]);
    crowdMesh.setColorAt(i, color);
  }
  group.add(crowdMesh);

  // Jumbotron above -Z goal
  const jumboCanvas = document.createElement('canvas');
  jumboCanvas.width = 512;
  jumboCanvas.height = 192;
  const jumboCtx = jumboCanvas.getContext('2d');
  const jumboTex = new THREE.CanvasTexture(jumboCanvas);
  jumboTex.colorSpace = THREE.SRGBColorSpace;

  const jumbotron = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 3.8, 0.6),
    [
      new THREE.MeshBasicMaterial({ color: 0x111827 }),
      new THREE.MeshBasicMaterial({ color: 0x111827 }),
      new THREE.MeshBasicMaterial({ color: 0x111827 }),
      new THREE.MeshBasicMaterial({ color: 0x111827 }),
      new THREE.MeshBasicMaterial({ map: jumboTex }),
      new THREE.MeshBasicMaterial({ color: 0x111827 }),
    ]
  );
  jumbotron.position.set(0, 8.2, -19.2);
  group.add(jumbotron);

  let lastJumboKey = '';
  function updateJumbotron(goals, saves, timerStr, banner) {
    const key = `${goals}|${saves}|${timerStr}|${banner}`;
    if (key === lastJumboKey) return;
    lastJumboKey = key;

    jumboCtx.fillStyle = '#090d1f';
    jumboCtx.fillRect(0, 0, 512, 192);
    jumboCtx.strokeStyle = '#2ef2d0';
    jumboCtx.lineWidth = 6;
    jumboCtx.strokeRect(8, 8, 496, 176);

    jumboCtx.fillStyle = '#94a3b8';
    jumboCtx.font = '700 22px Inter, Segoe UI, sans-serif';
    jumboCtx.textAlign = 'center';
    jumboCtx.fillText(banner || 'REMATCH BOX • 18-YARD ARENA', 256, 42);

    jumboCtx.fillStyle = '#2ef2d0';
    jumboCtx.font = '900 58px Inter, Segoe UI, sans-serif';
    jumboCtx.fillText(`${goals}`, 130, 120);

    jumboCtx.fillStyle = '#ffffff';
    jumboCtx.font = '800 44px Inter, Segoe UI, sans-serif';
    jumboCtx.fillText(timerStr, 256, 118);

    jumboCtx.fillStyle = '#fbbf24';
    jumboCtx.font = '900 58px Inter, Segoe UI, sans-serif';
    jumboCtx.fillText(`${saves}`, 382, 120);

    jumboCtx.fillStyle = '#64748b';
    jumboCtx.font = '700 16px Inter, Segoe UI, sans-serif';
    jumboCtx.fillText('TEAM GOALS', 130, 162);
    jumboCtx.fillText('SAVES', 382, 162);

    jumboTex.needsUpdate = true;
  }

  updateJumbotron(0, 0, '01:30', '');

  return { crowdMesh, crowdBase, updateJumbotron };
}

export function createArena(scene) {
  const hemi = new THREE.HemisphereLight(0x9ee6ff, 0x0d1b24, 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff8ee, 1.45);
  sun.position.set(14, 24, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(COLORS.accentCyan, 0.9);
  rim.position.set(-16, 12, -18);
  scene.add(rim);

  const arenaGroup = new THREE.Group();

  const apronMat = new THREE.MeshStandardMaterial({ color: 0x09101c, roughness: 0.95 });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.02;
  apron.receiveShadow = true;
  arenaGroup.add(apron);

  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.width, ARENA.depth),
    new THREE.MeshStandardMaterial({
      map: createPitchTexture(),
      roughness: 0.8,
      metalness: 0.06,
    })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  arenaGroup.add(pitch);

  const zoneTintMat = addPitchMarkings(arenaGroup);

  const trimMat = new THREE.MeshStandardMaterial({
    color: COLORS.boardTrim,
    emissive: COLORS.boardTrim,
    emissiveIntensity: 0.45,
  });

  arenaGroup.add(createGlassWallSegment(ARENA.depth, -ARENA.halfWidth, 0, Math.PI / 2, trimMat));
  arenaGroup.add(createGlassWallSegment(ARENA.depth, ARENA.halfWidth, 0, -Math.PI / 2, trimMat));
  arenaGroup.add(createGlassWallSegment(ARENA.width, 0, ARENA.halfDepth, Math.PI, trimMat));

  const sideWingWidth = (ARENA.width - GOAL.width) / 2;
  const wingCenterX = GOAL.width / 2 + sideWingWidth / 2;
  arenaGroup.add(createGlassWallSegment(sideWingWidth, -wingCenterX, -ARENA.halfDepth, 0, trimMat));
  arenaGroup.add(createGlassWallSegment(sideWingWidth, wingCenterX, -ARENA.halfDepth, 0, trimMat));

  const aboveGoalHeight = ARENA.wallTotalHeight - GOAL.height;
  const aboveGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(GOAL.width, aboveGoalHeight),
    new THREE.MeshPhysicalMaterial({
      color: COLORS.glassTint,
      transparent: true,
      opacity: 0.12,
      roughness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  aboveGlass.position.set(0, GOAL.height + aboveGoalHeight / 2, -ARENA.halfDepth - 0.02);
  arenaGroup.add(aboveGlass);

  const cornerPostMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
    metalness: 0.6,
  });
  const cornerGeo = new THREE.CylinderGeometry(0.09, 0.09, ARENA.wallTotalHeight, 10);
  for (const [cx, cz] of [
    [-ARENA.halfWidth, -ARENA.halfDepth],
    [ARENA.halfWidth, -ARENA.halfDepth],
    [-ARENA.halfWidth, ARENA.halfDepth],
    [ARENA.halfWidth, ARENA.halfDepth],
  ]) {
    const cp = new THREE.Mesh(cornerGeo, cornerPostMat);
    cp.position.set(cx, ARENA.wallTotalHeight / 2, cz);
    arenaGroup.add(cp);
  }

  // Active Goal (-Z): Teal net
  const activeGoal = createGoalFrameAndNet(GOAL.zLine, COLORS.accentCyan, false);
  arenaGroup.add(activeGoal.goalGroup);

  // Opposite decorative backdrop frame (+Z): dimmed behind glass so only -Z reads as playable goal
  const backGoal = createGoalFrameAndNet(ARENA.halfDepth + 0.55, 0x475569, true);
  backGoal.postMat.color.setHex(0x334155);
  backGoal.postMat.emissive.setHex(0x000000);
  backGoal.postMat.emissiveIntensity = 0;
  backGoal.netMat.opacity = 0.12;
  backGoal.netMat.emissiveIntensity = 0.04;
  arenaGroup.add(backGoal.goalGroup);

  const { crowdMesh, crowdBase, updateJumbotron } = createStadiumRing(arenaGroup);

  scene.add(arenaGroup);

  const themeManager = new ThemeManager(scene, { hemi, sun, rim }, apronMat, trimMat);
  themeManager.applyTheme('volcano');

  // Net ripple & arena animation state
  let netRippleTimer = 0;
  let elapsed = 0;
  const backPosAttr = activeGoal.backNetGeo.attributes.position;
  const baseBackZ = new Float32Array(backPosAttr.count);
  for (let i = 0; i < backPosAttr.count; i++) baseBackZ[i] = backPosAttr.getZ(i);
  const dummy = new THREE.Object3D();

  function triggerNetRipple() {
    netRippleTimer = 0.9;
  }

  function update(dt, { intensity = 0, goalUnlocked = false, celebrating = false, goals = 0, saves = 0, timerStr = '01:30', banner = '' } = {}) {
    elapsed += dt;
    themeManager.update(dt, intensity);
    updateJumbotron(goals, saves, timerStr, banner);

    // Goal zone pulse when pass chain unlocks goal
    zoneTintMat.opacity = goalUnlocked
      ? GOAL_ZONE.tintOpacity + 0.08 * (0.5 + 0.5 * Math.sin(elapsed * 5.0))
      : GOAL_ZONE.tintOpacity * 0.65;

    // Animated instanced crowd
    const jumpAmp = celebrating ? 0.45 : 0.05 + intensity * 0.14;
    const jumpSpeed = celebrating ? 9.5 : 3.0 + intensity * 3.5;
    for (let i = 0; i < crowdBase.length; i++) {
      const c = crowdBase[i];
      const jump = Math.abs(Math.sin(elapsed * jumpSpeed + c.phase)) * jumpAmp;
      dummy.position.set(c.x, c.y + jump, c.z);
      dummy.rotation.set(0, c.rotY, 0);
      dummy.updateMatrix();
      crowdMesh.setMatrixAt(i, dummy.matrix);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;

    // Physical net ripple on goal/impact
    if (netRippleTimer > 0) {
      netRippleTimer = Math.max(0, netRippleTimer - dt);
      const amp = (netRippleTimer / 0.9) * 0.45;
      for (let i = 0; i < backPosAttr.count; i++) {
        const x = backPosAttr.getX(i);
        const y = backPosAttr.getY(i);
        const wave = Math.sin(x * 1.4 + elapsed * 18) * Math.cos(y * 1.6 + elapsed * 14);
        backPosAttr.setZ(i, baseBackZ[i] - wave * amp);
      }
      backPosAttr.needsUpdate = true;
    }
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    themeManager?.dispose?.();
    const geos = new Set();
    const mats = new Set();
    arenaGroup.traverse((child) => {
      if (child.geometry) geos.add(child.geometry);
      const mList = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mList) {
        if (m) mats.add(m);
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) {
      if (m.map) m.map.dispose();
      if (m.emissiveMap) m.emissiveMap.dispose();
      m.dispose();
    }
    if (arenaGroup.parent) arenaGroup.parent.remove(arenaGroup);
  }

  return {
    arenaGroup,
    themeManager,
    sunLight: sun,
    activeGoalGroup: activeGoal.goalGroup,
    goalNetMat: activeGoal.netMat,
    goalFrameMat: activeGoal.postMat,
    triggerNetRipple,
    update,
    dispose,
  };
}
