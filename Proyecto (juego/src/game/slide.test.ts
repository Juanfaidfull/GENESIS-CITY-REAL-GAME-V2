import test from 'node:test';
import assert from 'node:assert/strict';
import { stepPlayerPhysics } from './physics';
import type { InputSnapshot, PlayerState } from './types';

const idle: InputSnapshot = {
  moveX: 0,
  moveY: 0,
  sprint: false,
  aimHeld: false,
  jumpJustPressed: false,
  attackHeld: false,
  attackJustPressed: false,
  reloadJustPressed: false,
  interactJustPressed: false,
  hornHeld: false,
  handbrakeHeld: false,
};

function runner(vx: number): PlayerState {
  return {
    x: 0, y: 0, z: 0, vx, vy: 0, vz: 0, yaw: 0, pitch: 0,
    grounded: true, coyoteTimer: 0, jumpBuffer: 0, stamina: 100,
    isClimbing: false, climbTimer: 0, climbDuration: 0.8,
    climbStartX: 0, climbStartY: 0, climbStartZ: 0,
    climbEndX: 0, climbEndY: 0, climbEndZ: 0,
    walkDistance: 0, inCar: false,
  };
}

test('slide starts when grounded and moving fast enough, and pushes forward', () => {
  const p = runner(7);
  stepPlayerPhysics(p, { ...idle, slideJustPressed: true }, [], 1 / 60, [], []);
  assert.equal(p.slideActive, true, 'slide should be active');
  assert.ok(Math.hypot(p.vx, p.vz) > 7, `slide should carry momentum, got ${Math.hypot(p.vx, p.vz).toFixed(2)}`);
});

test('slide does not start when standing still', () => {
  const p = runner(0);
  stepPlayerPhysics(p, { ...idle, slideJustPressed: true }, [], 1 / 60, [], []);
  assert.equal(p.slideActive ?? false, false);
});

test('slide travels a real distance and ends by itself within its max time', () => {
  const p = runner(8);
  const dt = 1 / 60;
  stepPlayerPhysics(p, { ...idle, slideJustPressed: true }, [], dt, [], []);
  let frames = 1;
  while (p.slideActive && frames < 200) {
    stepPlayerPhysics(p, idle, [], dt, [], []);
    frames++;
  }
  assert.equal(p.slideActive, false, 'slide must end');
  assert.ok(frames * dt <= 1.2, `slide must end within ~1.1 s, took ${(frames * dt).toFixed(2)} s`);
  assert.ok(p.x > 6, `slide should cover several meters, got x=${p.x.toFixed(2)}`);
});

test('jumping during a slide keeps and boosts the momentum', () => {
  const p = runner(8);
  const dt = 1 / 60;
  stepPlayerPhysics(p, { ...idle, slideJustPressed: true }, [], dt, [], []);
  for (let i = 0; i < 10; i++) stepPlayerPhysics(p, idle, [], dt, [], []);
  const before = Math.hypot(p.vx, p.vz);
  stepPlayerPhysics(p, { ...idle, jumpJustPressed: true }, [], dt, [], []);
  assert.equal(p.slideActive, false, 'jump must cancel the slide');
  assert.ok(Math.hypot(p.vx, p.vz) >= before * 1.05, 'slide-jump should keep and boost speed');
  assert.ok(p.vy > 0, 'player must leave the ground');
});

test('a new slide cannot start right after one ends (cooldown)', () => {
  const p = runner(8);
  const dt = 1 / 60;
  stepPlayerPhysics(p, { ...idle, slideJustPressed: true }, [], dt, [], []);
  for (let i = 0; i < 120 && p.slideActive; i++) stepPlayerPhysics(p, idle, [], dt, [], []);
  assert.equal(p.slideActive, false);
  p.vx = 8;
  stepPlayerPhysics(p, { ...idle, slideJustPressed: true }, [], dt, [], []);
  assert.equal(p.slideActive ?? false, false, 'cooldown must block an immediate restart');
});

import { slideArmTargets } from './models';

test('slide arm pose: fists reach toward the floor', () => {
  const fists = slideArmTargets('fists', 1);
  assert.ok(fists.right.py < -0.55, `right fist must reach low toward the floor, py=${fists.right.py.toFixed(3)}`);
  assert.ok(fists.right.pz < 0, 'right fist must reach forward');
});
