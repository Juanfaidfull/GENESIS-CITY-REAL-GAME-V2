import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEAD_FALL_ANIM_SEC,
  GROUND_BLOOD_CLUSTER_COUNT,
  GROUND_BLOOD_POOL_DEATH_SIZE,
  GROUND_BLOOD_POOL_FADE_SEC,
  GROUND_BLOOD_POOL_LIFE_SEC,
  GROUND_BLOOD_POOL_MAX_OPACITY,
  GROUND_BLOOD_POOL_MAX_RADIUS,
  GROUND_BLOOD_POOL_MIN_RADIUS,
  GROUND_BLOOD_POOL_START_OPACITY,
  GROUND_BLOOD_SPREAD_SEC,
  OFFICER_CAR_HIT_BLOOD_PARTICLES,
  OFFICER_EXPLOSION_BLOOD_PARTICLES,
  OFFICER_HIT_BLOOD_PARTICLES,
  OFFICER_LETHAL_BLOOD_PARTICLES,
  WRECK_FIRE_EMIT_MAX_SEC,
  WRECK_SMOKE_EMIT_MAX_SEC,
  computeBloodPoolCluster,
  computeFallPitchSign,
  computeGroundBloodPoolOpacity,
  computeGroundBloodPoolScale,
  computeGroundBloodRadius,
  computeOfficerHitDamage,
  isBloodPoolAnimationSettled,
  isInstantKillZone,
  resolveDefaultMaxFps,
  shouldApplyOfficerBulletMark,
  shouldEmitWreckFire,
  shouldEmitWreckSmoke,
  shouldFreezeDeadOfficerRig,
  shouldMoveCorpse,
  shouldSpawnBloodPoolOnOfficerHit,
} from './goreRules';

test('police officers never receive bullet marks or wound decals', () => {
  assert.equal(shouldApplyOfficerBulletMark(), false);
});

test('dead bodies cannot be dragged or pushed', () => {
  assert.equal(shouldMoveCorpse(), false);
});

test('ground blood pool only spawns on lethal hits, not every bullet', () => {
  assert.equal(shouldSpawnBloodPoolOnOfficerHit(false), false);
  assert.equal(shouldSpawnBloodPoolOnOfficerHit(true), true);
});

test('anatomical hit zones enforce 1-shot head, 2-shot chest/arm, 3-shot leg for firearms across tiers', () => {
  assert.equal(isInstantKillZone('head'), true);
  assert.equal(isInstantKillZone('chest'), false);
  assert.equal(isInstantKillZone('arm'), false);
  assert.equal(isInstantKillZone('leg'), false);

  for (const maxHp of [85, 105, 135]) {
    // Head: 1 shot instakill
    const headDmg = computeOfficerHitDamage(maxHp, 'head', true, 34);
    assert.ok(maxHp - headDmg <= 0, `Headshot should kill ${maxHp} HP in 1 shot`);

    // Chest: survives 1 shot, dies on 2nd
    const chestDmg = computeOfficerHitDamage(maxHp, 'chest', true, 34);
    assert.ok(maxHp - chestDmg > 0, `Chest shot 1 should leave ${maxHp} HP alive`);
    assert.ok(maxHp - chestDmg * 2 <= 0, `Chest shot 2 should kill ${maxHp} HP`);

    // Arm: survives 1 shot, dies on 2nd
    const armDmg = computeOfficerHitDamage(maxHp, 'arm', true, 145);
    assert.ok(maxHp - armDmg > 0, `Arm shot 1 should leave ${maxHp} HP alive even with sniper`);
    assert.ok(maxHp - armDmg * 2 <= 0, `Arm shot 2 should kill ${maxHp} HP`);

    // Leg/foot: survives 2 shots, dies on 3rd
    const legDmg = computeOfficerHitDamage(maxHp, 'leg', true, 74);
    assert.ok(maxHp - legDmg * 2 > 0, `Leg shot 2 should leave ${maxHp} HP alive`);
    assert.ok(maxHp - legDmg * 3 <= 0, `Leg shot 3 should kill ${maxHp} HP`);
  }
});

test('ground blood accumulates and slowly spreads over multiple staggered lobes', () => {
  const vals = [0.25, 0.5, 0.6, 0.4, 0.3, 0.7, 0.5];
  let idx = 0;
  const cluster = computeBloodPoolCluster(10, -4, () => vals[idx++ % vals.length]);
  assert.equal(cluster.length, GROUND_BLOOD_CLUSTER_COUNT);
  assert.equal(cluster[0].delaySec, 0);
  assert.ok(cluster[1].delaySec > cluster[0].delaySec);
  assert.ok(cluster[2].delaySec > cluster[1].delaySec);

  const r0 = cluster[0].targetRadius;
  const early = computeGroundBloodPoolScale(r0, 0.5, 0, GROUND_BLOOD_SPREAD_SEC);
  const mid = computeGroundBloodPoolScale(r0, 4.0, 0, GROUND_BLOOD_SPREAD_SEC);
  const late = computeGroundBloodPoolScale(r0, GROUND_BLOOD_SPREAD_SEC, 0, GROUND_BLOOD_SPREAD_SEC);

  assert.ok(early > 0 && early < mid && mid < late);
  assert.ok(Math.abs(late - r0) < 1e-6);

  // Delayed secondary lobe stays hidden until its delay passes
  assert.equal(computeGroundBloodPoolScale(cluster[1].targetRadius, 0.5, cluster[1].delaySec, cluster[1].spreadSec), 0);
  assert.ok(computeGroundBloodPoolScale(cluster[1].targetRadius, 3.0, cluster[1].delaySec, cluster[1].spreadSec) > 0);
});

test('ground blood pool radius stays restrained and bounded', () => {
  const low = computeGroundBloodRadius(GROUND_BLOOD_POOL_DEATH_SIZE, 0);
  const high = computeGroundBloodRadius(GROUND_BLOOD_POOL_DEATH_SIZE, 1);
  assert.ok(low >= GROUND_BLOOD_POOL_MIN_RADIUS);
  assert.ok(high <= GROUND_BLOOD_POOL_MAX_RADIUS);
  assert.ok(high <= 0.54, `Expected restrained blood radius (<=0.54m), got ${high}`);

  assert.equal(computeGroundBloodRadius(5.0, 1.0), GROUND_BLOOD_POOL_MAX_RADIUS);
  assert.equal(computeGroundBloodRadius(0.01, -2.0), GROUND_BLOOD_POOL_MIN_RADIUS);
});

test('ground blood pool opacity accumulates gently and fades smoothly to zero', () => {
  assert.equal(computeGroundBloodPoolOpacity(0, 0), 0);
  const earlyOp = computeGroundBloodPoolOpacity(0.1, 0);
  assert.ok(earlyOp >= GROUND_BLOOD_POOL_START_OPACITY && earlyOp < GROUND_BLOOD_POOL_MAX_OPACITY);
  assert.equal(computeGroundBloodPoolOpacity(5.0, 0), GROUND_BLOOD_POOL_MAX_OPACITY);

  const midFade = GROUND_BLOOD_POOL_LIFE_SEC - GROUND_BLOOD_POOL_FADE_SEC * 0.5;
  assert.ok(Math.abs(computeGroundBloodPoolOpacity(midFade, 0) - GROUND_BLOOD_POOL_MAX_OPACITY * 0.5) < 1e-6);

  assert.equal(computeGroundBloodPoolOpacity(GROUND_BLOOD_POOL_LIFE_SEC, 0), 0);
  assert.equal(computeGroundBloodPoolOpacity(GROUND_BLOOD_POOL_LIFE_SEC + 5, 0), 0);
});

test('blood hit particle bursts remain minimal', () => {
  assert.ok(OFFICER_HIT_BLOOD_PARTICLES.count <= 3);
  assert.ok(OFFICER_HIT_BLOOD_PARTICLES.size <= 0.035);
  assert.ok(OFFICER_EXPLOSION_BLOOD_PARTICLES.count <= 3);
  assert.ok(OFFICER_CAR_HIT_BLOOD_PARTICLES.count <= 3);
});

test('lethal hit bursts punchier than normal hits and falls follow the bullet direction', () => {
  // El golpe letal se ve más fuerte que un impacto normal, pero sigue siendo contenido
  assert.ok(OFFICER_LETHAL_BLOOD_PARTICLES.count > OFFICER_HIT_BLOOD_PARTICLES.count);
  assert.ok(OFFICER_LETHAL_BLOOD_PARTICLES.count <= 8);
  assert.ok(OFFICER_LETHAL_BLOOD_PARTICLES.size <= 0.035);
  // Oficial mirando a +Z (yaw = PI, forward = (-sin, -cos) = (0, 1)):
  // bala que viaja hacia -Z (de frente): cae de espaldas (supino, signo -1)
  assert.equal(computeFallPitchSign(Math.PI, 0, -1), -1);
  // bala que viaja hacia +Z (por la espalda): cae boca abajo (prono, signo +1)
  assert.equal(computeFallPitchSign(Math.PI, 0, 1), 1);
  // sin dirección conocida: cualquier signo es válido
  assert.ok([1, -1].includes(computeFallPitchSign(0, undefined, undefined)));
});

test('dead officers freeze rig updates once fall animation completes', () => {
  assert.equal(shouldFreezeDeadOfficerRig(0.2), false);
  assert.equal(shouldFreezeDeadOfficerRig(DEAD_FALL_ANIM_SEC - 0.05), false);
  assert.equal(shouldFreezeDeadOfficerRig(DEAD_FALL_ANIM_SEC + 0.05), true);
});

test('wreck fire and smoke cut off early while charred wrecks persist', () => {
  assert.equal(shouldEmitWreckFire(0), true);
  assert.equal(shouldEmitWreckFire(WRECK_FIRE_EMIT_MAX_SEC - 0.1), true);
  assert.equal(shouldEmitWreckFire(WRECK_FIRE_EMIT_MAX_SEC), false);
  assert.equal(shouldEmitWreckFire(45), false);

  assert.equal(shouldEmitWreckSmoke(WRECK_FIRE_EMIT_MAX_SEC + 1), true);
  assert.equal(shouldEmitWreckSmoke(WRECK_SMOKE_EMIT_MAX_SEC), false);
  assert.equal(shouldEmitWreckSmoke(45), false);
});

test('blood pool animation marks resting lobes settled to avoid redundant updates', () => {
  assert.equal(isBloodPoolAnimationSettled(1.0, 0, GROUND_BLOOD_SPREAD_SEC), false);
  assert.equal(isBloodPoolAnimationSettled(GROUND_BLOOD_SPREAD_SEC + 1, 0, GROUND_BLOOD_SPREAD_SEC), true);
  assert.equal(
    isBloodPoolAnimationSettled(GROUND_BLOOD_POOL_LIFE_SEC - GROUND_BLOOD_POOL_FADE_SEC + 0.5, 0, GROUND_BLOOD_SPREAD_SEC),
    false
  );
});

test('mobile defaults to 30 FPS battery saver while honoring explicit user preference', () => {
  assert.equal(resolveDefaultMaxFps(null, true), 30);
  assert.equal(resolveDefaultMaxFps('60', true), 60);
  assert.equal(resolveDefaultMaxFps('30', true), 30);
  assert.equal(resolveDefaultMaxFps(null, false), 60);
  assert.equal(resolveDefaultMaxFps('30', false), 30);
});
