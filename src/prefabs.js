// Ready-made builds the player can drop into the world. A blueprint is a list of [x, y, z, blockId].
import { AIR, STONE, PLANKS, LOG, GLOW } from './blocks.js';

/** Footprint radius of the lighthouse, in blocks (the gallery's railing reaches this far). */
export const LIGHTHOUSE_RADIUS = 3;
export const LIGHTHOUSE_HEIGHT = 18;

const disc = (r) => {
  const cells = [];
  for (let dz = -r; dz <= r; dz++)
    for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r + r) cells.push([dx, dz]);
  return cells;
};
const ring = (r) => disc(r).filter(([dx, dz]) => dx * dx + dz * dz > (r - 1) * (r - 1) + (r - 1));

/**
 * A banded lighthouse standing on (x, y, z): stone base, wood-and-stone tower with a doorway facing +x,
 * a plank gallery with a log railing, a glowing lantern room and a stone cap.
 */
export function lighthouse(x, y, z) {
  const out = [];
  const put = (dx, dy, dz, id) => out.push([x + dx, y + dy, z + dz, id]);

  for (const [dx, dz] of disc(3)) put(dx, 0, dz, STONE); // base
  for (let h = 1; h <= 12; h++) {
    const band = Math.floor((h - 1) / 2) % 2 === 0 ? STONE : PLANKS;
    for (const [dx, dz] of disc(2)) {
      const wall = ring(2).some(([rx, rz]) => rx === dx && rz === dz);
      const door = dx === 2 && dz === 0 && h <= 2;
      put(dx, h, dz, wall && !door ? band : AIR); // hollow inside, clearing any terrain in the way
    }
  }
  for (const [dx, dz] of disc(3)) put(dx, 13, dz, PLANKS); // gallery floor
  for (const [dx, dz] of ring(3)) if ((dx + dz) % 2 === 0) put(dx, 14, dz, LOG); // railing posts
  for (const [dx, dz] of disc(1)) {
    put(dx, 14, dz, GLOW); // lantern room
    put(dx, 15, dz, GLOW);
  }
  for (const [dx, dz] of disc(2)) put(dx, 16, dz, STONE); // roof
  put(0, 17, 0, STONE); // cap
  return out;
}
