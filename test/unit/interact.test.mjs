// Run with: npm test (node --test, no browser needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { raycastVoxel, Interact } from '../../src/interact.js';
import { World } from '../../src/world.js';
import { AIR, STONE, PLANKS } from '../../src/blocks.js';
import { WORLD_H } from '../../src/config.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
/** Stone where y < floor, plus extra solid cells "x,y,z". */
function grid(floor, extra = []) {
  const solid = new Set(extra);
  return { getBlock: (x, y, z) => (y < floor || solid.has(`${x},${y},${z}`) ? STONE : AIR) };
}

test('raycast finds the first solid block and the face it entered through', () => {
  const w = grid(-100, ['5,0,0']);
  const hit = raycastVoxel(w, v(0.5, 0.5, 0.5), v(1, 0, 0), 10);
  assert.deepEqual([hit.x, hit.y, hit.z, hit.nx, hit.ny, hit.nz], [5, 0, 0, -1, 0, 0]);
  const back = raycastVoxel(w, v(9.5, 0.5, 0.5), v(-1, 0, 0), 10);
  assert.deepEqual([back.x, back.nx], [5, 1]);
});

test('raycast looking down lands on the floor with an upward normal', () => {
  const hit = raycastVoxel(grid(10), v(3.2, 14.7, -2.4), v(0, -1, 0), 10);
  assert.deepEqual([hit.x, hit.y, hit.z, hit.ny], [3, 9, -3, 1]);
});

test('raycast stops at its reach and works on diagonals and negative coordinates', () => {
  const w = grid(-100, ['-4,0,-4']);
  assert.equal(raycastVoxel(w, v(0.5, 0.5, 0.5), v(-1, 0, -1).normalize(), 3), null);
  const hit = raycastVoxel(w, v(0.5, 0.5, 0.5), v(-1, 0, -1).normalize(), 10);
  assert.deepEqual([hit.x, hit.y, hit.z], [-4, 0, -4]);
  assert.equal(Math.abs(hit.nx) + Math.abs(hit.ny) + Math.abs(hit.nz), 1);
});

test('setBlock reports whether anything changed', () => {
  const world = new World({ add() {}, remove() {} }, []);
  world.ensureData(0, 0);
  const version = () => world.editVersion;
  const v0 = version();
  assert.equal(world.setBlock(2, 60, 2, PLANKS), true);
  assert.equal(world.setBlock(2, 60, 2, PLANKS), false);   // already planks
  assert.equal(world.setBlock(2, 0, 2, AIR), false);       // bottom layer is fixed
  assert.equal(world.setBlock(2, WORLD_H, 2, PLANKS), false);
  assert.equal(version(), v0 + 1);                          // only the real change counts as an edit
});

/** An Interact aimed straight down at (x, z) from height eye, over a world. */
function aimedDown(world, x, eye, z) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, eye, z);
  camera.lookAt(x, eye - 10, z);
  camera.updateMatrixWorld();
  const player = { eyePos: v(x, eye, z), pos: v(x + 20, eye - 1.6, z + 20) };   // body far away
  const it = new Interact(world, player, camera, { add() {} });
  let swings = 0;
  it.onPlaceOrBreak = () => swings++;
  return { it, swings: () => swings };
}

test('breaking the bottom layer does nothing: no swing, no cooldown', () => {
  const world = new World({ add() {}, remove() {} }, []);
  world.ensureData(0, 0);
  for (let y = 1; y < WORLD_H; y++) world.setBlock(4, y, 4, AIR);   // dig a shaft down to y=0
  const { it, swings } = aimedDown(world, 4.5, 3.5, 4.5);
  it.update(0.016, { buttons: { left: true, right: false } });
  assert.equal(it.hit.y, 0);
  assert.equal(swings(), 0);
  assert.ok(it.cooldown <= 0);

  world.setBlock(4, 1, 4, STONE);
  it.update(0.016, { buttons: { left: true, right: false } });
  assert.equal(world.getBlock(4, 1, 4), AIR);
  assert.equal(swings(), 1);
});
