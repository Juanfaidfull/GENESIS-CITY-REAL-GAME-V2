import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyWreckFade,
  wreckAlphaForAge,
  WRECK_FADE_SECONDS,
  WRECK_TOTAL_SECONDS,
  WRECK_VISIBLE_SECONDS,
} from './wreckFade';

test('wreck lifetime is 12 s visible plus a 3 s fade', () => {
  assert.equal(WRECK_VISIBLE_SECONDS, 12);
  assert.equal(WRECK_FADE_SECONDS, 3);
  assert.equal(WRECK_TOTAL_SECONDS, 15);
});

test('wreck alpha stays opaque for 12 s, fades during the next 3 s and is gone at 15 s', () => {
  assert.equal(wreckAlphaForAge(0), 1);
  assert.equal(wreckAlphaForAge(12), 1);
  const mid = wreckAlphaForAge(13.5);
  assert.ok(mid > 0 && mid < 1, `expected partial alpha, got ${mid}`);
  assert.ok(Math.abs(mid - 0.5) < 1e-9, 'smoothstep midpoint should be 0.5');
  assert.equal(wreckAlphaForAge(15), 0);
  assert.equal(wreckAlphaForAge(40), 0);
});

test('wreck alpha is monotonically non-increasing during the fade', () => {
  let prev = 1;
  for (let t = 12; t <= 15; t += 0.05) {
    const a = wreckAlphaForAge(t);
    assert.ok(a <= prev + 1e-12, `alpha increased at t=${t}`);
    prev = a;
  }
});

test('applyWreckFade fades a model via cloned materials, hides it, and restores it on respawn', () => {
  const root = new THREE.Group();
  const original = new THREE.MeshStandardMaterial({ color: 0x884422 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), original);
  root.add(mesh);

  applyWreckFade(root, 0.5);
  assert.notEqual(mesh.material, original, 'fading must use a cloned material');
  const faded = mesh.material as THREE.MeshStandardMaterial;
  assert.equal(faded.transparent, true);
  assert.equal(faded.depthWrite, false);
  assert.ok(Math.abs(faded.opacity - 0.5) < 1e-9);
  assert.equal(root.visible, true);
  assert.equal(original.transparent, false, 'original material must stay untouched');

  applyWreckFade(root, 0);
  assert.equal(root.visible, false);

  applyWreckFade(root, 1);
  assert.equal(root.visible, true, 'respawned vehicle must become visible again');
  assert.equal(mesh.material, original, 'original material must be restored');
});

test('applyWreckFade never shows a model that was hidden by other code', () => {
  const root = new THREE.Group();
  root.visible = false;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  root.add(mesh);
  applyWreckFade(root, 1);
  assert.equal(root.visible, false);
  applyWreckFade(root, 0.2);
  applyWreckFade(root, 0);
  applyWreckFade(root, 1);
  assert.equal(root.visible, false, 'a root hidden by other code must stay hidden');
});
