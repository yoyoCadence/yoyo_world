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
