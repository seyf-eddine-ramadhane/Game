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

  // Subtle painterly stipple for stylized look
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

function addPitchMarkings(group) {
  const lineMat = new THREE.MeshBasicMaterial({
    color: COLORS.pitchLine,
  });

  const y = 0.014;
  const lineWidth = 0.16; // Thick bright white lines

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

  // Outer 18-yard box perimeter
  addRectOutline(0, 0, ARENA.width - 0.8, ARENA.depth - 0.8);

  // Half-circle Goal Zone
  const zoneRadius = GOAL_ZONE.radius;
  const zoneTint = new THREE.Mesh(
    new THREE.CircleGeometry(zoneRadius, 48, Math.PI, Math.PI),
    new THREE.MeshBasicMaterial({
      color: GOAL_ZONE.tintColor,
      transparent: true,
      opacity: GOAL_ZONE.tintOpacity,
      depthWrite: false,
    })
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

  // Penalty spot
  const goalLineZ = -ARENA.halfDepth + 0.4;
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), lineMat);
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, y + 0.002, goalLineZ + 11.0);
  group.add(spot);

  // Opposite end D-arc
  const arc = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 4.36, 48, 1, 0, Math.PI),
    lineMat
  );
  arc.rotation.x = -Math.PI / 2;
  arc.rotation.z = Math.PI;
  arc.position.set(0, y, ARENA.halfDepth - 0.4);
  group.add(arc);
}

function createGlassWallSegment(width, startX, startZ, rotY) {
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

  const trimMat = new THREE.MeshStandardMaterial({
    color: COLORS.boardTrim,
    emissive: COLORS.boardTrim,
    emissiveIntensity: 0.45,
  });

  // Full-height transparent glass board
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(width, ARENA.wallTotalHeight),
    glassMat
  );
  glass.position.set(0, ARENA.wallTotalHeight / 2, -0.02);
  wallGroup.add(glass);

  // Thin bottom & top trim rails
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
  const r = 0.065; // Thin white frame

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

  // Tinted glowing net
  const netMat = new THREE.MeshStandardMaterial({
    color: netColor,
    emissive: netColor,
    emissiveIntensity: 0.35,
    wireframe: true,
    transparent: true,
    opacity: 0.45,
  });

  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.width, h, 18, 8), netMat);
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

  return { goalGroup, netMat, postMat };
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
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.02;
  apron.receiveShadow = true;
  arenaGroup.add(apron);

  // Painterly dark blue-purple pitch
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

  addPitchMarkings(arenaGroup);

  // Transparent glass boards
  arenaGroup.add(createGlassWallSegment(ARENA.depth, -ARENA.halfWidth, 0, Math.PI / 2));
  arenaGroup.add(createGlassWallSegment(ARENA.depth, ARENA.halfWidth, 0, -Math.PI / 2));
  arenaGroup.add(createGlassWallSegment(ARENA.width, 0, ARENA.halfDepth, Math.PI));

  const sideWingWidth = (ARENA.width - GOAL.width) / 2;
  const wingCenterX = GOAL.width / 2 + sideWingWidth / 2;
  arenaGroup.add(createGlassWallSegment(sideWingWidth, -wingCenterX, -ARENA.halfDepth, 0));
  arenaGroup.add(createGlassWallSegment(sideWingWidth, wingCenterX, -ARENA.halfDepth, 0));

  // Glass above goal crossbar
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

  // Thin corner posts
  const cornerPostMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
    metalness: 0.6,
  });
  const cornerGeo = new THREE.CylinderGeometry(0.09, 0.09, ARENA.wallTotalHeight, 10);
  const corners = [
    [-ARENA.halfWidth, -ARENA.halfDepth],
    [ARENA.halfWidth, -ARENA.halfDepth],
    [-ARENA.halfWidth, ARENA.halfDepth],
    [ARENA.halfWidth, ARENA.halfDepth],
  ];
  for (const [cx, cz] of corners) {
    const cp = new THREE.Mesh(cornerGeo, cornerPostMat);
    cp.position.set(cx, ARENA.wallTotalHeight / 2, cz);
    arenaGroup.add(cp);
  }

  // Active Goal (-Z): Teal net
  const activeGoal = createGoalFrameAndNet(GOAL.zLine, COLORS.accentCyan, false);
  arenaGroup.add(activeGoal.goalGroup);

  // Visual-only opposite net (+Z outside glass): Orange net
  const backGoal = createGoalFrameAndNet(ARENA.halfDepth + 0.06, COLORS.accentOrange, true);
  arenaGroup.add(backGoal.goalGroup);

  scene.add(arenaGroup);

  const themeManager = new ThemeManager(scene, { hemi, sun, rim }, apronMat);
  themeManager.applyTheme('volcano');

  return {
    arenaGroup,
    themeManager,
    goalNetMat: activeGoal.netMat,
    goalFrameMat: activeGoal.postMat,
  };
}
