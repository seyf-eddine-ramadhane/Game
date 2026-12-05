import { ARENA, BALL, BOT_DIFFICULTIES, GOAL, GOAL_ZONE, KEEPER, MATCH, PASS_CHAIN, PASSING, PLAYER, POSSESSION, RIG, SHOT, SKILL_REWARDS, TIMINGS } from '../src/config.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function createEntityState(role) {
  if (role === 'gk') {
    return {
      role: 'gk',
      x: KEEPER.spawn.x,
      y: KEEPER.spawn.y,
      z: KEEPER.spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      rotY: Math.PI,
      yaw: Math.PI,
      stamina: PLAYER.maxStamina,
      burstTimer: 0,
      dribbleStance: false,
      dribbleMoveCooldown: 0,
      holdingBall: false,
      diveTimer: 0,
      diveElapsed: 0,
      diveCooldown: 0,
      slideTimer: 0,
      slideCooldown: 0,
      regrabLockTimer: 0,
      callTimer: 0,
      botReactionTimer: 0,
      botHoldTimer: 0,
      botForceParry: false,
      playerId: 'Bot',
      lastSeq: 0,
    };
  }

  const spawn = role === 'att1' ? PLAYER.p1Spawn : PLAYER.p2Spawn;
  return {
    role,
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    rotY: 0,
    yaw: 0,
    stamina: PLAYER.maxStamina,
    burstTimer: 0,
    dribbleStance: false,
    dribbleMoveCooldown: 0,
    callTimer: 0,
    botKickCooldown: 0,
    botCallCooldown: 0,
    perfectPassCooldown: 0,
    skillCooldown: 0,
    possessLockout: 0,
    stridePhase: 0,
    lastTouchStride: -10,
    pendingKick: null,
    botPhase: Math.random() * Math.PI * 2,
    playerId: 'Bot',
    lastSeq: 0,
  };
}

export function createBallState() {
  return {
    x: BALL.spawnPosition.x,
    y: BALL.spawnPosition.y,
    z: BALL.spawnPosition.z,
    vx: 0,
    vy: 0,
    vz: 0,
    scored: false,
    heldByRole: null,
    ownerRole: null,
    intendedReceiverRole: null,
    receiverExpiry: 0,
    afterTouchTimer: 0,
    afterTouchRole: null,
    afterTouchSteerX: 0,
    afterTouchSteerZ: 0,
    afterTouchDir: 0,
    lastPassMeta: null,
    lastTouchId: null,
    prevTouchId: null,
    passChain: {
      count: 0,
      lastAttackerRole: null,
      lastAttackerId: null,
      prevAttackerId: null,
      idleTimer: 0,
    },
    shot: {
      active: false,
      shooterRole: null,
      shooterId: null,
      onTarget: false,
      saved: false,
      shotDist: 0,
      isBicycle: false,
    },
  };
}

export function resetEntities(entities, ball, drill = null) {
  for (const role of ['att1', 'att2', 'gk']) {
    const prevId = entities[role].playerId;
    const fresh = createEntityState(role);
    fresh.playerId = prevId;
    Object.assign(entities[role], fresh);
  }
  Object.assign(ball, createBallState());
  if (drill === 'shooting') {
    ball.x = 0;
    ball.y = BALL.radius;
    ball.z = -6.0;
    ball.passChain.count = PASS_CHAIN.requiredPasses;
    entities.att1.x = 0;
    entities.att1.z = -4.2;
  } else if (drill === 'keeper') {
    ball.x = -3.0;
    ball.y = BALL.radius;
    ball.z = 2.0;
    entities.att1.x = -3.0;
    entities.att1.z = 3.5;
    entities.att2.x = 3.5;
    entities.att2.z = -2.0;
  } else {
    // Place ball in front of att1 outside the goal zone
    ball.x = PLAYER.p1Spawn.x;
    ball.y = BALL.radius;
    ball.z = PLAYER.p1Spawn.z + MATCH.ballInFrontOffsetZ;
  }
}

export function isShotOnTarget(ball) {
  if (ball.vz >= -0.5 || ball.z <= GOAL.zLine) return false;
  const tGoal = (GOAL.zLine - ball.z) / ball.vz;
  if (tGoal <= 0 || tGoal > 4.0) return false;
  const xPred = ball.x + ball.vx * tGoal;
  const yPred = ball.y + ball.vy * tGoal - 0.5 * BALL.gravity * tGoal * tGoal;
  const halfMouth = GOAL.width / 2 - BALL.radius;
  return Math.abs(xPred) < halfMouth && yPred >= 0 && yPred <= GOAL.height - BALL.radius;
}

function recordBallTouch(ball, playerId) {
  if (!playerId) return;
  if (ball.lastTouchId !== playerId) {
    ball.prevTouchId = ball.lastTouchId;
    ball.lastTouchId = playerId;
  }
}

export function resetPassChain(ball) {
  ball.passChain.count = 0;
  ball.passChain.lastAttackerRole = null;
  ball.passChain.lastAttackerId = null;
  ball.passChain.prevAttackerId = null;
  ball.passChain.idleTimer = 0;
}

function registerAttackerTouch(ball, ent, events) {
  ball.passChain.idleTimer = 0;
  if (ball.passChain.lastAttackerRole && ball.passChain.lastAttackerRole !== ent.role) {
    ball.passChain.count += 1;
    ball.passChain.prevAttackerId = ball.passChain.lastAttackerId;
    const isPerfectPass = Boolean(
      ball.lastPassMeta &&
      ball.lastPassMeta.passerRole !== ent.role &&
      ball.lastPassMeta.dist >= SKILL_REWARDS.perfectPassMinDist
    );
    const comboTier =
      ball.passChain.count >= 4
        ? 'HOT STREAK!'
        : ball.passChain.count === 3
        ? 'COMBO x3!'
        : ball.passChain.count === 2
        ? 'COMBO x2!'
        : null;
    events.push({
      type: 'pass_complete',
      count: ball.passChain.count,
      receiverRole: ent.role,
      receiverId: ent.playerId,
      passerId: ball.passChain.lastAttackerId,
      perfectPass: isPerfectPass,
      comboTier,
    });
  }
  ball.lastPassMeta = null;
  ball.passChain.lastAttackerRole = ent.role;
  ball.passChain.lastAttackerId = ent.playerId;
  recordBallTouch(ball, ent.playerId);
}

function getForwardXZ(yaw) {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

function getRightXZ(yaw) {
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
}

function kickBall(ball, aimDir, speed, lift, ownerRole = null, entities = null) {
  const horizLen = Math.hypot(aimDir.x, aimDir.z);
  const hx = horizLen > 0.0001 ? aimDir.x / horizLen : 0;
  const hz = horizLen > 0.0001 ? aimDir.z / horizLen : -1;

  ball.vx = hx * speed;
  ball.vz = hz * speed;
  ball.vy = Math.max(0, (aimDir.y || 0) * speed * 0.45) + lift;
  ball.afterTouchTimer = BALL.afterTouchDuration;
  ball.afterTouchRole = ownerRole;
  ball.ownerRole = null;
  if (ownerRole && entities && entities[ownerRole]) {
    entities[ownerRole].possessLockout = POSSESSION.reacquireLockout;
  }
}

function solveAssistedPass(ball, passer, teammate, aimDir, isLob, chargeRatio = 0.4, gravity = BALL.gravity) {
  if (!teammate) return null;
  const dx = teammate.x - ball.x;
  const dz = teammate.z - ball.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.8 || dist > PASSING.maxRange) return null;

  const hLen = Math.hypot(aimDir.x, aimDir.z) || 1;
  const ax = aimDir.x / hLen;
  const az = aimDir.z / hLen;
  const dot = (dx / dist) * ax + (dz / dist) * az;
  const minCos = Math.cos((PASSING.coneAngleDeg * Math.PI) / 180);
  if (dot < minCos) return null;

  // Iterate 3 times to lead teammate's foot position
  let t = isLob
    ? lerp(PASSING.lobFlightTimeMin, PASSING.lobFlightTimeMax, clamp(dist / 20, 0, 1))
    : dist / lerp(10.5, 16.5, chargeRatio);
  let lx = teammate.x;
  let lz = teammate.z;
  for (let i = 0; i < 3; i++) {
    lx = clamp(teammate.x + teammate.vx * t, -ARENA.halfWidth + 0.6, ARENA.halfWidth - 0.6);
    lz = clamp(teammate.z + teammate.vz * t, -ARENA.halfDepth + 0.6, ARENA.halfDepth - 0.6);
    const ld = Math.hypot(lx - ball.x, lz - ball.z);
    if (isLob) {
      t = lerp(PASSING.lobFlightTimeMin, PASSING.lobFlightTimeMax, clamp(ld / 20, 0, 1));
    } else {
      const pace = lerp(10.5, 17.5, chargeRatio);
      t = Math.max(0.15, ld / pace);
    }
  }

  const fx = lx - ball.x;
  const fz = lz - ball.z;
  const fDist = Math.hypot(fx, fz) || 1;
  const dir = { x: fx / fDist, y: 0, z: fz / fDist };

  if (isLob) {
    const horizSpeed = clamp(fDist / t, PASSING.minSpeed, PASSING.maxSpeed);
    const lift = 0.5 * gravity * t;
    return { dir, speed: horizSpeed, lift, flightTime: t };
  }

  // Ground pass: compensate for turf friction so ball arrives with controlled pace
  const frictionComp = Math.pow(BALL.groundFriction, t * 60);
  const reqSpeed = clamp(
    (fDist / t) / Math.max(0.55, frictionComp) + PASSING.arrivalSpeed * 0.35,
    PASSING.minSpeed,
    PASSING.maxSpeed
  );
  return { dir, speed: reqSpeed, lift: 0.25, flightTime: t };
}

export function stepAttacker(
  ent,
  input,
  isBot,
  ball,
  events,
  dt,
  teammate = null,
  gk = null,
  difficulty = 'pro',
  requiredPasses = PASS_CHAIN.requiredPasses,
  modifiers = {}
) {
  if (ent.callTimer > 0) ent.callTimer = Math.max(0, ent.callTimer - dt);
  if (ent.dribbleMoveCooldown > 0) ent.dribbleMoveCooldown = Math.max(0, ent.dribbleMoveCooldown - dt);
  if (ent.skillCooldown > 0) ent.skillCooldown = Math.max(0, ent.skillCooldown - dt);
  if (ent.possessLockout > 0) ent.possessLockout = Math.max(0, ent.possessLockout - dt);
  if (ent.pendingKick) {
    ent.pendingKick.timer -= dt;
    if (ent.pendingKick.timer <= 0) {
      const pk = ent.pendingKick;
      ent.pendingKick = null;
      const d = Math.hypot(ball.x - ent.x, ball.z - ent.z);
      if (d <= BALL.kickRange + TIMINGS.kickReachMargin && !ball.heldByRole) {
        kickBall(ball, pk.dir, pk.speed, pk.lift, ent.role);
        ent.possessLockout = POSSESSION.reacquireLockout;
        registerAttackerTouch(ball, ent, events);
        if (assisted && teammate && ent.perfectPassCooldown <= 0) {
          const passDist = Math.hypot(teammate.x - ent.x, teammate.z - ent.z);
          if (passDist >= SKILL_REWARDS.perfectPassMinDist) {
            ball.lastPassMeta = { passerRole: ent.role, dist: passDist };
            ent.perfectPassCooldown = SKILL_REWARDS.perfectPassCooldown;
          }
        }
        if (pk.receiverRole) {
          ball.intendedReceiverRole = pk.receiverRole;
          ball.receiverExpiry = pk.receiverExpiry;
          if (teammate && ent.perfectPassCooldown <= 0) {
            const passDist = Math.hypot(teammate.x - ent.x, teammate.z - ent.z);
            if (passDist >= SKILL_REWARDS.perfectPassMinDist) {
              ball.lastPassMeta = { passerRole: ent.role, dist: passDist };
              ent.perfectPassCooldown = SKILL_REWARDS.perfectPassCooldown;
            }
          }
        }
        let isPerfectShot = false;
        if (pk.isShot) {
          const totalSpeed = Math.hypot(ball.vx, ball.vy, ball.vz);
          if (pk.ratio >= SHOT.minPowerThreshold || totalSpeed >= SHOT.minBallSpeed) {
            const onTarget = isShotOnTarget(ball);
            const tGoal = ball.vz < -0.5 ? (GOAL.zLine - ball.z) / ball.vz : 0;
            const xAtGoal = ball.x + ball.vx * tGoal;
            const isBicycle = ball.y >= 0.85;
            isPerfectShot =
              onTarget &&
              pk.ratio >= SKILL_REWARDS.perfectShotMinPower &&
              (Math.abs(xAtGoal) >= GOAL.width * SKILL_REWARDS.perfectShotCornerRatio || isBicycle);
            ball.shot = {
              active: true,
              shooterRole: ent.role,
              shooterId: ent.playerId,
              onTarget,
              saved: false,
              nearMissTriggered: false,
              isPerfect: isPerfectShot,
              shotDist: Math.hypot(ball.x, ball.z - GOAL.zLine),
              isBicycle,
            };
          } else {
            ball.shot.active = false;
            ball.shot.onTarget = false;
            ball.shot.saved = false;
          }
        } else {
          ball.shot.active = false;
          ball.shot.onTarget = false;
          ball.shot.saved = false;
        }
        events.push({
          type: 'kick',
          role: ent.role,
          power: pk.ratio,
          kickType: pk.kickType,
          isPerfect: isPerfectShot,
          pos: { x: ball.x, y: ball.y, z: ball.z },
        });
      }
    }
  }
  const curSpeed = Math.hypot(ent.vx, ent.vz);
  if (curSpeed > 0.2) {
    ent.stridePhase += (curSpeed * dt * Math.PI * 2) / RIG.strideLength;
  }
  if (ent.botKickCooldown > 0) ent.botKickCooldown = Math.max(0, ent.botKickCooldown - dt);
  if (ent.botCallCooldown > 0) ent.botCallCooldown = Math.max(0, ent.botCallCooldown - dt);
  if (ent.perfectPassCooldown > 0) ent.perfectPassCooldown = Math.max(0, ent.perfectPassCooldown - dt);
  ent.botPhase = (ent.botPhase || 0) + dt * 1.4;

  const diff = BOT_DIFFICULTIES[difficulty] || BOT_DIFFICULTIES.pro;
  let moveX = 0;
  let moveZ = 0;
  let sprint = false;
  let dribbleStance = false;

  if (isBot) {
    const myBallDist = Math.hypot(ball.x - ent.x, ball.z - ent.z);
    const mateBallDist = teammate ? Math.hypot(ball.x - teammate.x, ball.z - teammate.z) : 999;
    const mateHasBall = teammate && mateBallDist + 0.85 < myBallDist;

    let targetX = ball.x;
    let targetZ = ball.z + 0.55;

    if (mateHasBall) {
      // Off-ball run into open space, avoiding bunching
      const sideSign = teammate.x >= 0 ? -1 : 1;
      targetX = clamp(sideSign * (4.8 + Math.sin(ent.botPhase) * 1.6), -9.5, 9.5);
      targetZ = clamp(ball.z - 3.2, -9.8, 7.5);
      if (Math.hypot(targetX - teammate.x, targetZ - teammate.z) < 4.5) {
        targetX = clamp(sideSign * 7.5, -10, 10);
      }
      if (ent.botCallCooldown <= 0) {
        ent.callTimer = 1.5;
        ent.botCallCooldown = 2.8;
      }
    }

    const dx = targetX - ent.x;
    const dz = targetZ - ent.z;
    const dist = Math.hypot(dx, dz);

    ent.yaw = Math.atan2(-(ball.x - ent.x), -(ball.z - ent.z));
    if (dist > 0.45) {
      const fwd = getForwardXZ(ent.yaw);
      const rgt = getRightXZ(ent.yaw);
      const dirX = dx / dist;
      const dirZ = dz / dist;
      moveZ = dirX * fwd.x + dirZ * fwd.z;
      moveX = dirX * rgt.x + dirZ * rgt.z;
      sprint = dist > 3.8;
    }

    if (myBallDist <= BALL.kickRange && ball.y < 1.6 && ent.botKickCooldown <= 0 && !ball.heldByRole) {
      registerAttackerTouch(ball, ent, events);
      const mateDist = teammate ? Math.hypot(teammate.x - ent.x, teammate.z - ent.z) : 999;
      const shouldPass =
        teammate &&
        mateDist > 2.2 &&
        (ball.passChain.count < requiredPasses || (ball.z > -3.5 && Math.random() < 0.48));

      if (shouldPass) {
        const flightT = clamp(mateDist / 13.5, 0.2, 0.72);
        let leadX = clamp(teammate.x + teammate.vx * flightT + (Math.random() - 0.5) * diff.aimError * 0.65, -ARENA.halfWidth + 1.2, ARENA.halfWidth - 1.2);
        let leadZ = clamp(teammate.z + teammate.vz * flightT + (Math.random() - 0.5) * diff.aimError * 0.65, -ARENA.halfDepth + 1.5, ARENA.halfDepth - 1.5);

        // Keep pass target outside semicircle GOAL_ZONE
        const gdx = leadX - GOAL_ZONE.centerX;
        const gdz = leadZ - GOAL_ZONE.centerZ;
        const gDist = Math.hypot(gdx, gdz);
        const minZone = GOAL_ZONE.radius + 0.9;
        if (gDist < minZone && gDist > 0.01) {
          leadX = GOAL_ZONE.centerX + (gdx / gDist) * minZone;
          leadZ = GOAL_ZONE.centerZ + (gdz / gDist) * minZone;
        }

        // Check if keeper blocks the ground passing lane
        let laneBlocked = false;
        if (gk) {
          const segX = leadX - ball.x;
          const segZ = leadZ - ball.z;
          const segLenSq = segX * segX + segZ * segZ;
          if (segLenSq > 0.1) {
            const tProj = clamp(((gk.x - ball.x) * segX + (gk.z - ball.z) * segZ) / segLenSq, 0.05, 0.95);
            const cx = ball.x + segX * tProj;
            const cz = ball.z + segZ * tProj;
            laneBlocked = Math.hypot(gk.x - cx, gk.z - cz) < 1.75;
          }
        }

        const px = leadX - ball.x;
        const pz = leadZ - ball.z;
        const pLen = Math.hypot(px, pz) || 1;
        const passSpeed = clamp(pLen / flightT + 1.2, PASSING.minSpeed, PASSING.maxSpeed * 0.88);
        const passLift = laneBlocked ? 7.2 : 0.35;
        const kickType = laneBlocked ? 'lob' : 'ground';

        kickBall(ball, { x: px / pLen, y: 0, z: pz / pLen }, laneBlocked ? passSpeed * 0.85 : passSpeed, passLift, ent.role);
        ball.intendedReceiverRole = teammate.role;
        ball.receiverExpiry = flightT + PASSING.receiverTagExpiryMargin;
        ball.shot.active = false;
        ball.shot.onTarget = false;
        events.push({
          type: 'kick',
          role: ent.role,
          power: laneBlocked ? 0.5 : 0.3,
          kickType,
          pos: { x: ball.x, y: ball.y, z: ball.z },
        });
      } else {
        // Choose shot corner away from keeper position
        const openCornerX = gk && gk.x >= 0 ? -GOAL.width * 0.34 : GOAL.width * 0.34;
        const aimX = openCornerX + (Math.random() - 0.5) * diff.aimError;
        const ax = aimX - ball.x;
        const az = GOAL.zLine - ball.z;

        const keeperOffLine = gk && gk.z > GOAL.zLine + 2.5;
        let shotSpeed = 21.5 * diff.speedScale;
        let shotLift = 3.2;
        let kickType = 'driven';
        let aimY = 1.0 - ball.y;

        if (keeperOffLine && Math.random() < 0.65) {
          kickType = 'lob';
          shotSpeed = 14.5;
          shotLift = 9.5;
          aimY = 1.8 - ball.y;
        } else if (Math.random() < 0.35) {
          kickType = 'ground';
          shotSpeed = 16.5;
          shotLift = 0.5;
          aimY = 0;
        }

        const len = Math.hypot(ax, aimY, az) || 1;
        kickBall(ball, { x: ax / len, y: aimY / len, z: az / len }, shotSpeed, shotLift, ent.role);
        ball.shot = {
          active: true,
          shooterRole: ent.role,
          shooterId: ent.playerId,
          onTarget: isShotOnTarget(ball),
          saved: false,
        };
        events.push({
          type: 'kick',
          role: ent.role,
          power: kickType === 'driven' ? 0.8 : 0.45,
          kickType,
          pos: { x: ball.x, y: ball.y, z: ball.z },
        });
      }
      ent.botKickCooldown = diff.passCooldown;
    }
  } else if (input) {
    ent.yaw = input.yaw ?? ent.yaw;
    moveX = clamp(input.moveX || 0, -1, 1);
    moveZ = clamp(input.moveZ || 0, -1, 1);
    sprint = Boolean(input.sprint);
    dribbleStance = Boolean(input.dribbleStance);

    if (input.burstTriggered && ent.burstTimer <= 0 && ent.stamina >= PLAYER.burstStaminaCost) {
      ent.stamina -= PLAYER.burstStaminaCost;
      ent.burstTimer = PLAYER.burstDuration;
    }

    if (input.callTriggered) {
      ent.callTimer = 2.2;
    }

    if (input.skillTriggered && ent.skillCooldown <= 0) {
      ent.skillCooldown = PLAYER.skillCooldown;
      const fwd = getForwardXZ(ent.yaw);
      const rgt = getRightXZ(ent.yaw);
      const d = Math.hypot(ball.x - ent.x, ball.z - ent.z);

      if (input.skillTriggered === 'stepover') {
        const side = moveX >= 0 ? 1 : -1;
        ent.vx = rgt.x * side * 9.5 + fwd.x * 5.5;
        ent.vz = rgt.z * side * 9.5 + fwd.z * 5.5;
        events.push({ type: 'skill', role: ent.role, skill: 'stepover' });
      } else if (input.skillTriggered === 'roulette') {
        ent.vx = fwd.x * 9.0;
        ent.vz = fwd.z * 9.0;
        if (d <= 1.85 && !ball.heldByRole) {
          ball.vx = fwd.x * 9.5;
          ball.vz = fwd.z * 9.5;
          registerAttackerTouch(ball, ent, events);
        }
        events.push({ type: 'skill', role: ent.role, skill: 'roulette' });
      } else if (input.skillTriggered === 'nutmeg') {
        if (d <= 1.85 && !ball.heldByRole) {
          kickBall(ball, { x: fwd.x, y: 0.1, z: fwd.z }, 15.5, 1.5, ent.role);
          registerAttackerTouch(ball, ent, events);
        }
        events.push({ type: 'skill', role: ent.role, skill: 'nutmeg' });
      }
    }

    if (input.dribbleMoveTriggered && ent.dribbleMoveCooldown <= 0 && !ball.heldByRole) {
      const d = Math.hypot(ball.x - ent.x, ball.z - ent.z);
      if (d <= PLAYER.dribbleMoveRange && ball.y <= 1.4) {
        const fwd = getForwardXZ(ent.yaw);
        ball.vx = ent.vx * 0.35 + fwd.x * PLAYER.dribbleMoveSpeed;
        ball.vz = ent.vz * 0.35 + fwd.z * PLAYER.dribbleMoveSpeed;
        ball.vy = Math.max(ball.vy, PLAYER.dribbleMoveLift);
        ball.afterTouchTimer = 0;
        ent.dribbleMoveCooldown = PLAYER.dribbleMoveCooldown;
        registerAttackerTouch(ball, ent, events);
        events.push({
          type: 'kick',
          power: 0.2,
          kickType: 'ground',
          pos: { x: ball.x, y: ball.y, z: ball.z },
        });
      }
    }

    if (input.kickReleaseRatio !== null && input.kickReleaseRatio !== undefined && !ball.heldByRole) {
      const d = Math.hypot(ball.x - ent.x, ball.z - ent.z);
      if (d <= BALL.kickRange && ball.y <= 1.8) {
        const ratio = clamp(input.kickReleaseRatio, 0, 1);
        const aimDir = input.aimDir || { ...getForwardXZ(ent.yaw), y: 0 };
        const isLob = Boolean(input.lobModifier);
        const isGroundPass = !isLob && ratio < BALL.quickTapThreshold;
        let speed;
        let lift;
        let kickType = 'driven';
        let finalDir = aimDir;

        if (isLob || isGroundPass) {
          const grav = modifiers.low_gravity ? BALL.gravity * 0.55 : BALL.gravity;
          const assisted = solveAssistedPass(ball, ent, teammate, aimDir, isLob, ratio, grav);
          if (assisted) {
            finalDir = assisted.dir;
            speed = assisted.speed;
            lift = assisted.lift;
            kickType = isLob ? 'lob' : 'ground';
            ball.intendedReceiverRole = teammate.role;
            ball.receiverExpiry = assisted.flightTime + PASSING.receiverTagExpiryMargin;
          } else if (isLob) {
            kickType = 'lob';
            speed = lerp(BALL.minKickSpeed, BALL.maxKickSpeed, ratio) * BALL.lobSpeedScale;
            lift = lerp(BALL.lobMinLift, BALL.lobMaxLift, ratio);
          } else {
            kickType = 'ground';
            speed = BALL.minKickSpeed;
            lift = BALL.minKickLift;
            finalDir.y = 0;
          }
        } else {
          // Shots stay 100% manual
          speed = lerp(BALL.minKickSpeed, BALL.maxKickSpeed, ratio);
          lift = lerp(BALL.minKickLift, BALL.maxKickLift, ratio);
        }
        const speedScale = modifiers.fast_ball ? 1.25 : 1.0;
        const contactDelay = isLob
          ? TIMINGS.lobContactDelay
          : isGroundPass
          ? TIMINGS.passContactDelay
          : TIMINGS.shotContactDelay;
        ent.pendingKick = {
          timer: contactDelay,
          dir: finalDir,
          speed: speed * speedScale,
          lift,
          ratio,
          kickType,
          isShot: !isLob && !isGroundPass,
          receiverRole: (isLob || isGroundPass) && ball.intendedReceiverRole ? ball.intendedReceiverRole : null,
          receiverExpiry: ball.receiverExpiry,
        };
      }
    }

    if (input.shortPassTriggered && !ball.heldByRole) {
      const d = Math.hypot(ball.x - ent.x, ball.z - ent.z);
      if (d <= BALL.kickRange && ball.y <= 1.8) {
        const aimDir = input.aimDir || { ...getForwardXZ(ent.yaw), y: 0 };
        const assisted = solveAssistedPass(ball, ent, teammate, aimDir, false, 0.35);
        if (assisted) {
          kickBall(ball, assisted.dir, assisted.speed, assisted.lift, ent.role);
          ball.intendedReceiverRole = teammate.role;
          ball.receiverExpiry = assisted.flightTime + PASSING.receiverTagExpiryMargin;
        } else {
          aimDir.y = 0;
          kickBall(ball, aimDir, BALL.shortPassSpeed, BALL.shortPassLift, ent.role);
        }
        ent.possessLockout = POSSESSION.reacquireLockout;
        registerAttackerTouch(ball, ent, events);
        if (assisted && teammate && ent.perfectPassCooldown <= 0) {
          const passDist = Math.hypot(teammate.x - ent.x, teammate.z - ent.z);
          if (passDist >= SKILL_REWARDS.perfectPassMinDist) {
            ball.lastPassMeta = { passerRole: ent.role, dist: passDist };
            ent.perfectPassCooldown = SKILL_REWARDS.perfectPassCooldown;
          }
        }
        ball.shot.active = false;
        ball.shot.onTarget = false;
        ball.shot.saved = false;
        events.push({
          type: 'kick',
          role: ent.role,
          power: 0.25,
          kickType: 'ground',
          pos: { x: ball.x, y: ball.y, z: ball.z },
        });
      }
    }
  }

  ent.dribbleStance = dribbleStance;
  if (ent.burstTimer > 0) ent.burstTimer = Math.max(0, ent.burstTimer - dt);

  const fwd = getForwardXZ(ent.yaw);
  const rgt = getRightXZ(ent.yaw);
  const wx = fwd.x * moveZ + rgt.x * moveX;
  const wz = fwd.z * moveZ + rgt.z * moveX;
  const wLen = Math.hypot(wx, wz);
  const isMoving = wLen > 0.04;

  let maxSpeed = PLAYER.walkSpeed * (isBot ? diff.speedScale : 1);
  if (ent.burstTimer > 0) {
    maxSpeed = PLAYER.burstSpeed;
  } else if (dribbleStance) {
    maxSpeed = PLAYER.dribbleStanceSpeed;
    ent.stamina = Math.min(PLAYER.maxStamina, ent.stamina + PLAYER.staminaRegen * dt);
  } else if (sprint && isMoving && ent.stamina > 0.5) {
    maxSpeed = PLAYER.sprintSpeed * (isBot ? diff.speedScale : 1);
    ent.stamina = Math.max(0, ent.stamina - PLAYER.sprintStaminaDrain * dt);
  } else {
    ent.stamina = Math.min(PLAYER.maxStamina, ent.stamina + PLAYER.staminaRegen * dt);
  }

  if (isMoving) {
    const mag = Math.min(1, wLen);
    const nx = wx / wLen;
    const nz = wz / wLen;
    const targetSpeed = maxSpeed * mag;

    ent.vx += nx * PLAYER.acceleration * dt;
    ent.vz += nz * PLAYER.acceleration * dt;
    const hSpeed = Math.hypot(ent.vx, ent.vz);
    if (hSpeed > targetSpeed) {
      const clamped = lerp(hSpeed, targetSpeed, Math.min(1, 14 * dt));
      const s = clamped / hSpeed;
      ent.vx *= s;
      ent.vz *= s;
    }

    const targetAngle = Math.atan2(-nx, -nz);
    let diff = targetAngle - ent.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ent.rotY += diff * Math.min(1, PLAYER.turnSpeed * dt);
  } else {
    const damp = Math.exp(-PLAYER.damping * dt);
    ent.vx *= damp;
    ent.vz *= damp;
  }

  ent.x += ent.vx * dt;
  ent.z += ent.vz * dt;
  clampAttackerToArena(ent, PLAYER.radius);
}

export function stepKeeper(gk, input, isBot, ball, events, dt, difficulty = 'pro') {
  const diff = BOT_DIFFICULTIES[difficulty] || BOT_DIFFICULTIES.pro;
  if (gk.diveCooldown > 0) gk.diveCooldown = Math.max(0, gk.diveCooldown - dt);
  if (gk.slideCooldown > 0) gk.slideCooldown = Math.max(0, gk.slideCooldown - dt);
  if (gk.regrabLockTimer > 0) gk.regrabLockTimer = Math.max(0, gk.regrabLockTimer - dt);
  if (gk.diveTimer > 0) {
    gk.diveTimer = Math.max(0, gk.diveTimer - dt);
    gk.diveElapsed += dt;
  }
  if (gk.slideTimer > 0) gk.slideTimer = Math.max(0, gk.slideTimer - dt);

  const startDive = (dx, dz) => {
    if (gk.diveCooldown > 0 || gk.diveTimer > 0 || gk.slideTimer > 0 || gk.holdingBall) return;
    const len = Math.hypot(dx, dz);
    const nx = len > 0.001 ? dx / len : -Math.sin(gk.rotY);
    const nz = len > 0.001 ? dz / len : -Math.cos(gk.rotY);
    gk.vx = nx * KEEPER.diveSpeed;
    gk.vz = nz * KEEPER.diveSpeed;
    gk.vy = KEEPER.diveLift;
    gk.rotY = Math.atan2(-nx, -nz);
    gk.diveTimer = KEEPER.diveDuration;
    gk.diveElapsed = 0;
    gk.diveCooldown = KEEPER.diveCooldown;
  };

  const releaseBall = (aimDir, speed, lift) => {
    if (!gk.holdingBall) return;
    gk.holdingBall = false;
    ball.heldByRole = null;
    gk.regrabLockTimer = 0.35;
    kickBall(ball, aimDir, speed, lift, null);
    events.push({ type: 'kick', power: 0.6 });
  };

  if (isBot) {
    if (gk.holdingBall) {
      gk.vx = 0;
      gk.vz = 0;
      gk.rotY = Math.PI;
      gk.botHoldTimer += dt;
      if (gk.botHoldTimer >= KEEPER.botHoldReleaseDelay) {
        gk.botHoldTimer = 0;
        const rx = (Math.random() - 0.5) * 0.45;
        const len = Math.hypot(rx, 0.25, 1);
        releaseBall({ x: rx / len, y: 0.25 / len, z: 1 / len }, KEEPER.throwSpeed, KEEPER.throwLift);
      }
    } else {
      const maxLineX = GOAL.width / 2 - 0.55;
      let targetX = clamp(ball.x, -maxLineX, maxLineX);
      let targetZ = KEEPER.spawn.z;

      // Come off the line when ball is close in attacking third
      if (ball.z < -2.0 && ball.z > GOAL_ZONE.centerZ + 1.5 && ball.vz >= -3.0) {
        targetZ = KEEPER.spawn.z + diff.gkOffLineDist;
      }

      const shotSpeed = Math.hypot(ball.vx, ball.vz);
      const shotIncoming =
        ball.vz < -KEEPER.botShotSpeedThreshold &&
        ball.z < 6.0 &&
        ball.z > GOAL.zLine;

      if (shotIncoming) {
        const timeToGoal = Math.max(0.05, (KEEPER.spawn.z - ball.z) / ball.vz);
        const curveRead = difficulty === 'legend' ? 0.92 : difficulty === 'pro' ? 0.65 : 0.25;
        const curveT = Math.min(timeToGoal, ball.afterTouchTimer || 0);
        const curveOffsetX = 0.5 * (ball.afterTouchSteerX || 0) * curveT * curveT * curveRead;
        targetX = clamp(ball.x + ball.vx * timeToGoal + curveOffsetX, -maxLineX, maxLineX);
        const reactDelay = shotSpeed > 17 ? diff.reactionDelay * 0.72 : diff.reactionDelay;
        gk.botReactionTimer += dt;
        if (gk.botReactionTimer >= reactDelay && Math.abs(targetX - gk.x) > 1.05) {
          gk.botForceParry = shotSpeed > 18 || Math.random() < diff.gkParryChance;
          startDive(Math.sign(targetX - gk.x), 0);
          gk.botReactionTimer = 0;
        }
      } else {
        gk.botReactionTimer = 0;
        gk.botForceParry = false;
      }

      if (gk.diveTimer <= 0 && gk.slideTimer <= 0) {
        const dx = targetX - gk.x;
        const dz = targetZ - gk.z;
        const moveCap = KEEPER.botMoveSpeed * diff.speedScale;
        const dvx = clamp(dx * 5.0, -moveCap, moveCap);
        const dvz = clamp(dz * 4.0, -moveCap, moveCap);
        gk.vx = lerp(gk.vx, dvx, Math.min(1, 10 * dt));
        gk.vz = lerp(gk.vz, dvz, Math.min(1, 10 * dt));
        gk.rotY = Math.PI;
      }
    }
  } else if (input) {
    gk.yaw = input.yaw ?? gk.yaw;
    const fwd = getForwardXZ(gk.yaw);
    const rgt = getRightXZ(gk.yaw);
    const moveX = clamp(input.moveX || 0, -1, 1);
    const moveZ = clamp(input.moveZ || 0, -1, 1);
    const wx = fwd.x * moveZ + rgt.x * moveX;
    const wz = fwd.z * moveZ + rgt.z * moveX;
    const wLen = Math.hypot(wx, wz);

    if (input.dribbleMoveTriggered) {
      startDive(wLen > 0.05 ? wx : fwd.x, wLen > 0.05 ? wz : fwd.z);
    }

    if (input.slideTriggered && gk.slideCooldown <= 0 && gk.slideTimer <= 0 && gk.diveTimer <= 0 && !gk.holdingBall) {
      const sx = wLen > 0.05 ? wx / wLen : fwd.x;
      const sz = wLen > 0.05 ? wz / wLen : fwd.z;
      gk.vx = sx * KEEPER.slideSpeed;
      gk.vz = sz * KEEPER.slideSpeed;
      gk.rotY = Math.atan2(-sx, -sz);
      gk.slideTimer = KEEPER.slideDuration;
      gk.slideCooldown = KEEPER.slideCooldown;
    }

    if (input.grabThrowTriggered) {
      if (gk.holdingBall) {
        const aimDir = input.aimDir || { ...fwd, y: 0.15 };
        releaseBall(aimDir, KEEPER.throwSpeed, KEEPER.throwLift);
      } else if (gk.regrabLockTimer <= 0 && !ball.heldByRole) {
        const dist = Math.hypot(ball.x - gk.x, ball.z - gk.z);
        if (dist <= KEEPER.grabRange && ball.y <= 1.65) {
          const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
          if (speed < 14.0) {
            gk.holdingBall = true;
            ball.heldByRole = 'gk';
            ball.vx = ball.vy = ball.vz = 0;
            resetPassChain(ball);
          } else {
            kickBall(ball, { x: fwd.x, y: 0.2, z: fwd.z }, KEEPER.parrySpeedMin, 2.5, null);
            resetPassChain(ball);
            if (ball.shot.active && ball.shot.onTarget) {
              ball.shot.saved = true;
              ball.shot.active = false;
              events.push({
                type: 'save',
                shooterRole: ball.shot.shooterRole,
                shooterId: ball.shot.shooterId,
                keeperId: gk.playerId,
              });
            }
          }
        }
      }
    }

    if (input.skillTriggered === 'stepover' && !gk.holdingBall && !ball.heldByRole) {
      // Keeper Punch
      const dist = Math.hypot(ball.x - gk.x, ball.z - gk.z);
      if (dist <= 2.2 && ball.y <= 2.3) {
        kickBall(ball, { x: fwd.x, y: 0.25, z: fwd.z }, 19.5, 5.2, null);
        resetPassChain(ball);
        events.push({ type: 'skill', role: 'gk', skill: 'punch' });
      }
    }

    if (input.skillTriggered === 'nutmeg' && gk.holdingBall) {
      // Keeper Long Throw
      const aimDir = input.aimDir || { ...fwd, y: 0.35 };
      releaseBall(aimDir, 21.0, 7.5);
    }

    if (input.kickReleaseRatio !== null && input.kickReleaseRatio !== undefined && gk.holdingBall) {
      const ratio = clamp(input.kickReleaseRatio, 0, 1);
      const aimDir = input.aimDir || { ...fwd, y: 0.2 };
      const speed = lerp(KEEPER.throwSpeed, KEEPER.kickSpeed, ratio);
      const lift = lerp(KEEPER.throwLift, KEEPER.kickLift, ratio);
      releaseBall(aimDir, speed, lift);
    }

    if (gk.diveTimer <= 0 && gk.slideTimer <= 0) {
      if (wLen > 0.04) {
        const nx = wx / wLen;
        const nz = wz / wLen;
        gk.vx += nx * KEEPER.acceleration * dt;
        gk.vz += nz * KEEPER.acceleration * dt;
        const sp = Math.hypot(gk.vx, gk.vz);
        if (sp > KEEPER.moveSpeed) {
          const s = KEEPER.moveSpeed / sp;
          gk.vx *= s;
          gk.vz *= s;
        }
        const targetAngle = Math.atan2(-nx, -nz);
        let diff = targetAngle - gk.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        gk.rotY += diff * Math.min(1, 14 * dt);
      } else {
        const damp = Math.exp(-KEEPER.damping * dt);
        gk.vx *= damp;
        gk.vz *= damp;
      }
    }

    if (gk.holdingBall) {
      gk.rotY = Math.atan2(-fwd.x, -fwd.z);
    }
  }

  if (gk.y > 0 || gk.vy > 0) {
    gk.vy -= 18.0 * dt;
    gk.y += gk.vy * dt;
    if (gk.y <= 0) {
      gk.y = 0;
      gk.vy = 0;
    }
  }

  gk.x += gk.vx * dt;
  gk.z += gk.vz * dt;
  if (gk.diveTimer > 0 || gk.slideTimer > 0) {
    const drag = Math.exp(-3.2 * dt);
    gk.vx *= drag;
    gk.vz *= drag;
  }
  clampKeeperToZone(gk, KEEPER.radius);
}

function clampAttackerToArena(ent, radius) {
  const limitX = ARENA.halfWidth - radius - 0.16;
  const limitZ = ARENA.halfDepth - radius - 0.16;
  if (ent.x < -limitX) {
    ent.x = -limitX;
    ent.vx = 0;
  } else if (ent.x > limitX) {
    ent.x = limitX;
    ent.vx = 0;
  }
  if (ent.z < -limitZ) {
    ent.z = -limitZ;
    ent.vz = 0;
  } else if (ent.z > limitZ) {
    ent.z = limitZ;
    ent.vz = 0;
  }

  // Half-circle goal zone barrier (attackers cannot enter)
  const dx = ent.x - GOAL_ZONE.centerX;
  const dz = ent.z - GOAL_ZONE.centerZ;
  const minDist = GOAL_ZONE.radius + radius;
  if (dz >= 0) {
    const dist = Math.hypot(dx, dz);
    if (dist < minDist) {
      const nx = dist > 0.0001 ? dx / dist : 0;
      const nz = dist > 0.0001 ? dz / dist : 1;
      ent.x = GOAL_ZONE.centerX + nx * minDist;
      ent.z = GOAL_ZONE.centerZ + nz * minDist;
      const vn = ent.vx * nx + ent.vz * nz;
      if (vn < 0) {
        ent.vx -= vn * nx;
        ent.vz -= vn * nz;
      }
    }
  }
}

function clampKeeperToZone(gk, radius) {
  const minZ = GOAL_ZONE.centerZ + radius + 0.05;
  if (gk.z < minZ) {
    gk.z = minZ;
    if (gk.vz < 0) gk.vz = 0;
  }
  const dx = gk.x - GOAL_ZONE.centerX;
  const dz = gk.z - GOAL_ZONE.centerZ;
  const maxDist = GOAL_ZONE.radius - radius;
  const dist = Math.hypot(dx, dz);
  if (dist > maxDist && dist > 0.0001) {
    const nx = dx / dist;
    const nz = dz / dist;
    gk.x = GOAL_ZONE.centerX + nx * maxDist;
    gk.z = GOAL_ZONE.centerZ + nz * maxDist;
    const vn = gk.vx * nx + gk.vz * nz;
    if (vn > 0) {
      gk.vx -= vn * nx;
      gk.vz -= vn * nz;
    }
  }
}

export function resolveAttackerVsAttacker(a, b) {
  const minDist = PLAYER.radius * 2;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist < minDist) {
    const nx = dist > 0.0001 ? dx / dist : 1;
    const nz = dist > 0.0001 ? dz / dist : 0;
    const push = (minDist - dist) * 0.5;
    a.x -= nx * push;
    a.z -= nz * push;
    b.x += nx * push;
    b.z += nz * push;
    clampAttackerToArena(a, PLAYER.radius);
    clampAttackerToArena(b, PLAYER.radius);
  }
}

function collideBallSegment(ball, ax, ay, az, bx, by, bz, segRadius, events) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  const apx = ball.x - ax;
  const apy = ball.y - ay;
  const apz = ball.z - az;
  const t = lenSq > 0 ? clamp((apx * abx + apy * aby + apz * abz) / lenSq, 0, 1) : 0;

  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;

  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const dz = ball.z - cz;
  const dist = Math.hypot(dx, dy, dz);
  const minDist = BALL.radius + segRadius;

  if (dist < minDist && dist > 0.0001) {
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    const overlap = minDist - dist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;
    ball.z += nz * overlap;

    const vn = ball.vx * nx + ball.vy * ny + ball.vz * nz;
    if (vn < 0) {
      const imp = -(1 + BALL.postRestitution) * vn;
      ball.vx += nx * imp;
      ball.vy += ny * imp;
      ball.vz += nz * imp;
      ball.afterTouchTimer = 0;
      ball.shot.active = false;
      ball.shot.onTarget = false;
      if (Math.abs(vn) > 2.5) {
        events.push({ type: 'post', pos: { x: ball.x, y: ball.y, z: ball.z } });
        events.push({ type: 'near_miss', pos: { x: ball.x, y: ball.y, z: ball.z } });
      }
    }
  }
}

export function stepBall(
  ball,
  entities,
  inputsByRole,
  events,
  dt,
  requiredPasses = PASS_CHAIN.requiredPasses,
  modifiers = {},
  goalWidth = GOAL.width,
  goalOffsetX = 0
) {
  const gk = entities.gk;
  if (gk.holdingBall) {
    const fx = -Math.sin(gk.rotY);
    const fz = -Math.cos(gk.rotY);
    ball.x = gk.x + fx * 0.72;
    ball.y = gk.y + 1.05;
    ball.z = gk.z + fz * 0.72;
    ball.vx = ball.vy = ball.vz = 0;
    ball.afterTouchTimer = 0;
    return;
  }

  // After-touch curve
  ball.afterTouchSteerX = 0;
  ball.afterTouchSteerZ = 0;
  ball.afterTouchDir = 0;
  if (ball.afterTouchTimer > 0 && ball.afterTouchRole) {
    ball.afterTouchTimer = Math.max(0, ball.afterTouchTimer - dt);
    if (ball.y > BALL.radius + 0.02) {
      const ownerEnt = entities[ball.afterTouchRole];
      const ownerInput = inputsByRole[ball.afterTouchRole];
      const steer = ownerInput ? clamp(ownerInput.moveX || 0, -1, 1) : 0;
      if (ownerEnt && Math.abs(steer) > 0.05) {
        const rgt = getRightXZ(ownerEnt.yaw);
        const ax = rgt.x * steer * BALL.afterTouchAccel;
        const az = rgt.z * steer * BALL.afterTouchAccel;
        ball.vx += ax * dt;
        ball.vz += az * dt;
        ball.afterTouchSteerX = ax;
        ball.afterTouchSteerZ = az;
        ball.afterTouchDir = Math.sign(steer);
      }
    }
  }

  const grav = modifiers.low_gravity ? BALL.gravity * 0.55 : BALL.gravity;
  const rawStepDist = Math.hypot(ball.vx, ball.vy, ball.vz) * dt;
  const subSteps = rawStepDist > BALL.radius * 0.85 ? Math.min(3, Math.ceil(rawStepDist / (BALL.radius * 0.85))) : 1;
  const subDt = dt / subSteps;
  const prevBallZ = ball.z;
  for (let s = 0; s < subSteps; s++) {
    ball.vy -= grav * subDt;
    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;
    ball.z += ball.vz * subDt;

    if (ball.y < BALL.radius) {
      ball.y = BALL.radius;
      if (ball.vy < -1.2) {
        if (ball.vy < -2.2) {
          events.push({
            type: 'turf',
            speed: Math.abs(ball.vy),
            pos: { x: ball.x, y: ball.y, z: ball.z },
          });
        }
        ball.vy = -ball.vy * BALL.groundRestitution;
      } else {
        ball.vy = 0;
        ball.afterTouchTimer = 0;
      }
      const friction = Math.pow(BALL.groundFriction, subDt * 60);
      ball.vx *= friction;
      ball.vz *= friction;
    } else {
      const drag = Math.pow(BALL.airDrag, subDt * 60);
      ball.vx *= drag;
      ball.vz *= drag;
    }

    const hwSub = goalWidth / 2;
    const gx1Sub = goalOffsetX - hwSub;
    const gx2Sub = goalOffsetX + hwSub;
    collideBallSegment(ball, gx1Sub, 0, GOAL.zLine, gx1Sub, GOAL.height, GOAL.zLine, GOAL.postRadius, events);
    collideBallSegment(ball, gx2Sub, 0, GOAL.zLine, gx2Sub, GOAL.height, GOAL.zLine, GOAL.postRadius, events);
    collideBallSegment(ball, gx1Sub, GOAL.height, GOAL.zLine, gx2Sub, GOAL.height, GOAL.zLine, GOAL.postRadius, events);
  }
  const totalBallSpeed = Math.hypot(ball.vx, ball.vy, ball.vz);
  if (totalBallSpeed < PASS_CHAIN.idleSpeedThreshold && ball.y <= BALL.radius + 0.05) {
    if (ball.passChain.count > 0 || ball.passChain.lastAttackerRole) {
      ball.passChain.idleTimer += dt;
      if (ball.passChain.idleTimer >= PASS_CHAIN.idleResetSeconds) {
        resetPassChain(ball);
      }
    }
  } else {
    ball.passChain.idleTimer = 0;
  }

  // Re-check shot on-target in flight
  if (ball.shot.active) {
    ball.shot.onTarget = isShotOnTarget(ball);
  }

  if (ball.receiverExpiry > 0) {
    ball.receiverExpiry = Math.max(0, ball.receiverExpiry - dt);
    if (ball.receiverExpiry <= 0) ball.intendedReceiverRole = null;
  }

  // Possession hysteresis + cushioned pass receive + attacker dribble + body overlap
  if (ball.ownerRole) {
    const owner = entities[ball.ownerRole];
    const od = owner ? Math.hypot(ball.x - owner.x, ball.z - owner.z) : 999;
    if (!owner || owner.possessLockout > 0 || od > POSSESSION.maxDistance || ball.y > POSSESSION.maxBallHeight) {
      ball.ownerRole = null;
    }
  }

  for (const role of ['att1', 'att2']) {
    const ent = entities[role];
    const dx = ball.x - ent.x;
    const dz = ball.z - ent.z;
    const dist = Math.hypot(dx, dz);
    const relSpeed = Math.hypot(ball.vx - ent.vx, ball.vz - ent.vz);

    // Cushioned first touch for targeted pass receiver (bypasses reacquire lockout)
    if (
      ball.intendedReceiverRole === role &&
      ball.receiverExpiry > 0 &&
      dist <= POSSESSION.controlRadius + 0.35 &&
      ball.y <= 1.15
    ) {
      ball.intendedReceiverRole = null;
      ball.receiverExpiry = 0;
      ball.ownerRole = role;
      ball.vx = lerp(ball.vx, ent.vx, 0.78);
      ball.vz = lerp(ball.vz, ent.vz, 0.78);
      ball.vy = 0;
      ent.possessLockout = 0;
      ent.lastTouchStride = ent.stridePhase - POSSESSION.touchIntervalRad;
      registerAttackerTouch(ball, ent, events);
    }

    if (!ball.ownerRole && ent.possessLockout <= 0 && dist <= POSSESSION.controlRadius && ball.y <= POSSESSION.maxBallHeight && relSpeed <= POSSESSION.maxRelSpeed) {
      ball.ownerRole = role;
      ent.lastTouchStride = ent.stridePhase - POSSESSION.touchIntervalRad;
      registerAttackerTouch(ball, ent, events);
    }

    if (ball.ownerRole === role) {
      const pSpeed = Math.hypot(ent.vx, ent.vz);
      const speedRatio = clamp(pSpeed / PLAYER.sprintSpeed, 0, 1);
      const offset = ent.dribbleStance
        ? PLAYER.dribbleStanceHoldDist
        : lerp(POSSESSION.baseOffset, POSSESSION.sprintOffset, speedRatio);

      const dirX = pSpeed > 0.6 ? ent.vx / pSpeed : -Math.sin(ent.rotY);
      const dirZ = pSpeed > 0.6 ? ent.vz / pSpeed : -Math.cos(ent.rotY);
      const tx = ent.x + dirX * offset;
      const tz = ent.z + dirZ * offset;

      const strideDue = ent.stridePhase - ent.lastTouchStride >= POSSESSION.touchIntervalRad;
      const stopped = pSpeed < 0.6;
      if (strideDue || stopped || ent.dribbleStance) {
        if (strideDue) ent.lastTouchStride = ent.stridePhase;
        const spring = Math.min(1, POSSESSION.springStrength * dt);
        const leadPush = strideDue && pSpeed > 1.0 ? 1.12 : 1.0;
        ball.vx = lerp(ball.vx, ent.vx * leadPush + (tx - ball.x) * 8.5, spring);
        ball.vz = lerp(ball.vz, ent.vz * leadPush + (tz - ball.z) * 8.5, spring);
        ball.afterTouchTimer = 0;
      }
    }

    const minDist = PLAYER.radius + BALL.radius;
    const playerTop = PLAYER.bodyHeight + PLAYER.radius * 2;
    if (dist < minDist && ball.y < playerTop + BALL.radius) {
      const nx = dist > 0.0001 ? dx / dist : 0;
      const nz = dist > 0.0001 ? dz / dist : -1;
      const overlap = minDist - dist;
      ball.x += nx * overlap;
      ball.z += nz * overlap;
      const approach = (ent.vx - ball.vx) * nx + (ent.vz - ball.vz) * nz;
      if (approach > 0) {
        const nudge = ball.ownerRole === role ? 0.45 : BALL.bodyNudgeFactor;
        ball.vx += nx * approach * nudge;
        ball.vz += nz * approach * nudge;
        registerAttackerTouch(ball, ent, events);
      }
    }
  }

  // Keeper collision (catch vs parry)
  if (gk.regrabLockTimer <= 0) {
    const hitRadius =
      gk.slideTimer > 0 ? KEEPER.slideBlockRadius : KEEPER.radius + (gk.diveTimer > 0 ? 0.32 : 0.08);
    const minDist = hitRadius + BALL.radius;
    const dx = ball.x - gk.x;
    const dz = ball.z - gk.z;
    const distXZ = Math.hypot(dx, dz);
    const gkTop = gk.y + KEEPER.bodyHeight + KEEPER.radius * 2 + (gk.diveTimer > 0 ? 0.35 : 0);

    if (distXZ < minDist && ball.y < gkTop + BALL.radius) {
      const inCatchWindow =
        !gk.botForceParry &&
        gk.diveTimer > 0 &&
        gk.diveElapsed >= KEEPER.catchWindowStart &&
        gk.diveElapsed <= KEEPER.catchWindowEnd;

      if (inCatchWindow) {
        gk.holdingBall = true;
        ball.heldByRole = 'gk';
        ball.ownerRole = null;
        ball.vx = ball.vy = ball.vz = 0;
        ball.afterTouchTimer = 0;
        resetPassChain(ball);
        if (ball.shot.active && ball.shot.onTarget) {
          ball.shot.saved = true;
          ball.shot.active = false;
          events.push({
            type: 'save',
            isCatch: true,
            shooterRole: ball.shot.shooterRole,
            shooterId: ball.shot.shooterId,
            keeperId: gk.playerId,
            pos: { x: ball.x, y: ball.y, z: ball.z },
          });
        }
        return;
      }

      const nx = distXZ > 0.0001 ? dx / distXZ : 0;
      const nz = distXZ > 0.0001 ? dz / distXZ : 1;
      const overlap = minDist - distXZ;
      ball.x += nx * overlap;
      ball.z += nz * overlap;

      const vn = ball.vx * nx + ball.vz * nz;
      if (vn < 0) {
        const imp = -(1 + KEEPER.parryRestitution) * vn;
        ball.vx += nx * imp;
        ball.vz += nz * imp;
        ball.ownerRole = null;
        resetPassChain(ball);
        if (ball.shot.active && ball.shot.onTarget) {
          ball.shot.saved = true;
          ball.shot.active = false;
          events.push({
            type: 'save',
            isCatch: false,
            shooterRole: ball.shot.shooterRole,
            shooterId: ball.shot.shooterId,
            keeperId: gk.playerId,
            pos: { x: ball.x, y: ball.y, z: ball.z },
          });
        }
      }
      const outSpeed = Math.hypot(ball.vx, ball.vz);
      if (outSpeed < KEEPER.parrySpeedMin) {
        ball.vx = nx * KEEPER.parrySpeedMin;
        ball.vz = nz * KEEPER.parrySpeedMin;
      }
      ball.vy = Math.max(ball.vy, 2.8);
      ball.afterTouchTimer = 0;
    }
  }

  // Arena walls & goal detection
  const hw = goalWidth / 2;
  const r = BALL.radius;
  const bounce = modifiers.fast_ball ? 0.9 : BALL.wallRestitution;
  const halfGoalW = hw - r;
  const inGoalX = Math.abs(ball.x - goalOffsetX) < halfGoalW;
  const inGoalY = ball.y < GOAL.height - r;

  if (ball.z < GOAL.zLine + r) {
    const crossedLine = prevBallZ >= GOAL.zLine - r * 0.25 && ball.z < GOAL.zLine - r * 0.25;
    if (inGoalX && inGoalY) {
      if (!ball.scored && (ball.z < GOAL.zLine - r * 0.25 || crossedLine)) {
        ball.scored = true;
        ball.afterTouchTimer = 0;
        const shotDist = ball.shot.shotDist || Math.hypot(ball.x, ball.z - GOAL.zLine);
        const isBicycle = Boolean(ball.shot.isBicycle);
        ball.shot.active = false;

        if (ball.passChain.count >= requiredPasses) {
          events.push({
            type: 'goal',
            scorerId: ball.passChain.lastAttackerId || ball.lastTouchId,
            assistId: ball.passChain.prevAttackerId || ball.prevTouchId,
            passCount: ball.passChain.count,
            shotDist,
            isBicycle,
            pos: { x: ball.x, y: ball.y, z: ball.z },
          });
        } else {
          events.push({
            type: 'no_goal',
            passCount: ball.passChain.count,
            required: requiredPasses,
          });
        }
      }
      if (ball.z < GOAL.zLine - GOAL.depth + r) {
        ball.z = GOAL.zLine - GOAL.depth + r;
        ball.vz = -ball.vz * 0.35;
      }
      if (ball.x < goalOffsetX - halfGoalW) {
        ball.x = goalOffsetX - halfGoalW;
        ball.vx = -ball.vx * 0.4;
      } else if (ball.x > goalOffsetX + halfGoalW) {
        ball.x = goalOffsetX + halfGoalW;
        ball.vx = -ball.vx * 0.4;
      }
      if (ball.y > GOAL.height - r) {
        ball.y = GOAL.height - r;
        ball.vy = -ball.vy * 0.4;
      }
      return;
    }

    ball.z = GOAL.zLine + r;
    if (ball.vz < 0) {
      if (Math.abs(ball.vz) > 3.0) {
        events.push({ type: 'glass', pos: { x: ball.x, y: ball.y, z: ball.z } });
      }
      if (
        ball.shot.active &&
        !ball.shot.nearMissTriggered &&
        Math.abs(ball.x) < GOAL.width / 2 + SKILL_REWARDS.nearMissMaxMarginX &&
        ball.y < SKILL_REWARDS.nearMissMaxY
      ) {
        ball.shot.nearMissTriggered = true;
        events.push({ type: 'near_miss', pos: { x: ball.x, y: ball.y, z: ball.z } });
      }
      ball.vz = -ball.vz * bounce;
      ball.afterTouchTimer = 0;
      ball.shot.active = false;
      ball.shot.onTarget = false;
    }
  }

  if (ball.z > ARENA.halfDepth - r) {
    ball.z = ARENA.halfDepth - r;
    if (ball.vz > 0) {
      if (Math.abs(ball.vz) > 3.0) {
        events.push({ type: 'glass', pos: { x: ball.x, y: ball.y, z: ball.z } });
      }
      ball.vz = -ball.vz * bounce;
      ball.afterTouchTimer = 0;
      ball.shot.active = false;
      ball.shot.onTarget = false;
    }
  }

  if (ball.x < -ARENA.halfWidth + r) {
    ball.x = -ARENA.halfWidth + r;
    if (ball.vx < 0) {
      if (Math.abs(ball.vx) > 3.0) {
        events.push({ type: 'glass', pos: { x: ball.x, y: ball.y, z: ball.z } });
      }
      ball.vx = -ball.vx * bounce;
      ball.afterTouchTimer = 0;
      ball.shot.active = false;
      ball.shot.onTarget = false;
    }
  } else if (ball.x > ARENA.halfWidth - r) {
    ball.x = ARENA.halfWidth - r;
    if (ball.vx > 0) {
      if (Math.abs(ball.vx) > 3.0) {
        events.push({ type: 'glass', pos: { x: ball.x, y: ball.y, z: ball.z } });
      }
      ball.vx = -ball.vx * bounce;
      ball.afterTouchTimer = 0;
      ball.shot.active = false;
      ball.shot.onTarget = false;
    }
  }

  if (ball.y > ARENA.wallTotalHeight + 2.0) {
    ball.y = ARENA.wallTotalHeight + 2.0;
    if (ball.vy > 0) ball.vy = -ball.vy * 0.5;
  }
}
