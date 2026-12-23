// Run with: npm test (node --test, no browser needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/world.js';
import { Player } from '../../src/player.js';
import { CHUNK } from '../../src/config.js';
import { AIR, STONE, PLANKS } from '../../src/blocks.js';

const scene = { add() {}, remove() {} };

test('a placed block is still there after its chunk unloads and reloads', () => {
  const world = new World(scene, []);
  world.ensureData(0, 0);
  world.setBlock(3, 60, 4, PLANKS);
  world.setBlock(5, 2, 5, AIR); // a dug-out block too
  assert.equal(world.getBlock(3, 60, 4), PLANKS);

  // walk far away: chunk (0,0) drops out of memory
  world.update(CHUNK * 40, CHUNK * 40, 0, 0);
  assert.equal(world.chunkAt(0, 0), undefined);

  world.ensureData(0, 0);
  assert.equal(world.getBlock(3, 60, 4), PLANKS);
  assert.equal(world.getBlock(5, 2, 5), AIR);
});

/** A world with one solid wall: every block with x === wallX. */
function wallWorld(wallX) {
  return { getBlock: (x, y) => (y < 0 || x === wallX ? STONE : AIR) };
}

test('a fast glide does not pass through a one-block wall', () => {
  const player = new Player(wallWorld(5));
  player.pos.set(4.6, 50, 0.5);
  player.vel.set(48, 0, 0); // top glide speed
  for (let i = 0; i < 10; i++) player.moveAndCollide(0.05); // the longest frame main.js allows
  assert.ok(player.pos.x < 5, `player ended at x=${player.pos.x}, past the wall`);
});

test('the same move still lands on the ground and reports onGround', () => {
  const player = new Player({ getBlock: (x, y) => (y < 10 ? STONE : AIR) });
  player.pos.set(0.5, 12.3, 0.5);
  player.vel.set(0, -60, 0);
  player.moveAndCollide(0.05);
  assert.ok(Math.abs(player.pos.y - 10.001) < 1e-6, `feet at ${player.pos.y}`);
  assert.equal(player.onGround, true);
});

import { SAVE_KEY, clearEdits, loadEdits, restoreEdits, saveEdits, serializeEdits } from '../../src/save.js';

/** A minimal in-memory stand-in for localStorage. */
function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('block edits survive a reload through storage', () => {
  const storage = memoryStorage();
  const before = new World(scene, []);
  before.ensureData(0, 0);
  before.setBlock(3, 60, 4, PLANKS);
  before.setBlock(-20, 50, -7, PLANKS); // a chunk at negative coordinates
  before.setBlock(5, 2, 5, AIR);
  assert.equal(saveEdits(storage, before), true);

  // a fresh page: new world, edits loaded before any chunk exists
  const after = new World(scene, []);
  assert.equal(loadEdits(storage, after), 3);
  after.ensureData(0, 0);
  after.ensureData(-2, -1);
  assert.equal(after.getBlock(3, 60, 4), PLANKS);
  assert.equal(after.getBlock(-20, 50, -7), PLANKS);
  assert.equal(after.getBlock(5, 2, 5), AIR);

  clearEdits(storage);
  assert.equal(storage.getItem(SAVE_KEY), null);
});

test('a damaged or foreign save is ignored instead of crashing the game', () => {
  const world = new World(scene, []);
  for (const bad of [null, 42, 'x', [], { v: 2, chunks: {} }, { v: 1, chunks: null }]) {
    assert.equal(restoreEdits(world, bad), 0);
  }
  const loaded = restoreEdits(world, {
    v: 1,
    chunks: {
      'not-a-key': [[1, PLANKS]],
      '0,0': [[1, PLANKS], [-1, PLANKS], [1e9, PLANKS], [2, 999], [3.5, PLANKS], 'junk', [4, AIR]],
    },
  });
  assert.equal(loaded, 2); // only [1, PLANKS] and [4, AIR] are valid
  const storage = memoryStorage();
  storage.setItem(SAVE_KEY, '{not json');
  assert.equal(loadEdits(storage, new World(scene, [])), 0);
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem() {} };
  assert.equal(saveEdits(full, world), false);
  assert.deepEqual(Object.keys(serializeEdits(world).chunks), ['0,0']);
});

import { photoFileName } from '../../src/photo.js';

test('photo file names sort by time and are safe on every OS', () => {
  assert.equal(photoFileName(new Date(2026, 0, 5, 7, 3, 9)), 'yoyo-world-20260105-070309.png');
  assert.match(photoFileName(), /^yoyo-world-\d{8}-\d{6}\.png$/);
});

import { lighthouse, LIGHTHOUSE_RADIUS, LIGHTHOUSE_HEIGHT } from '../../src/prefabs.js';
import { GLOW } from '../../src/blocks.js';

test('the lighthouse blueprint stays inside its stated footprint and has a lit lantern', () => {
  const blocks = lighthouse(100, 40, -50);
  for (const [x, y, z] of blocks) {
    assert.ok(Math.abs(x - 100) <= LIGHTHOUSE_RADIUS && Math.abs(z + 50) <= LIGHTHOUSE_RADIUS, `(${x},${z}) outside footprint`);
    assert.ok(y >= 40 && y < 40 + LIGHTHOUSE_HEIGHT, `y=${y} outside height`);
  }
  assert.ok(blocks.some(([, , , id]) => id === GLOW));
  // the doorway at the foot of the tower is open
  const at = (dx, dy, dz) => blocks.filter(([x, y, z]) => x === 100 + dx && y === 40 + dy && z === -50 + dz).at(-1)?.[3];
  assert.equal(at(2, 1, 0), AIR);
  assert.equal(at(-2, 1, 0) !== AIR, true);
});

test('setBlocks writes a whole build and rebuilds each touched chunk once', () => {
  const world = new World(scene, []);
  for (let cz = -1; cz <= 1; cz++) for (let cx = -1; cx <= 1; cx++) world.ensureData(cx, cz);
  let rebuilds = 0;
  const original = world.remesh.bind(world);
  world.remesh = (c) => { rebuilds++; original(c); };
  for (const c of world.chunks.values()) c.mesh = null; // as if meshed once already

  const build = lighthouse(8, 60, 8); // fits inside chunk (0,0), away from its edges
  const before = world.editVersion;
  const changes = build.filter(([x, y, z, id]) => world.getBlock(x, y, z) !== id).length; // air already there is skipped
  assert.ok(changes > 0 && changes <= build.length);
  assert.equal(world.setBlocks(build), changes);
  assert.equal(world.setBlocks(build), 0); // a second time changes nothing and is no edit
  assert.equal(world.editVersion, before + 1);
  assert.equal(rebuilds, 1);
  assert.equal(world.getBlock(8, 77, 8), STONE); // the cap
});
