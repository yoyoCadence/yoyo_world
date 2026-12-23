// Saves the player's block edits to localStorage so a build survives a page reload.
// Only edits are stored: the terrain itself is regenerated from the seed.
import { CHUNK, WORLD_H } from './config.js';
import { BLOCKS } from './blocks.js';

export const SAVE_KEY = 'yoyo-world-edits-v1';
const CELLS = CHUNK * CHUNK * WORLD_H;
const VALID_IDS = new Set([0, ...Object.keys(BLOCKS).map(Number)]);

/** World edits → plain JSON: { v: 1, chunks: { "cx,cz": [[index, id], ...] } } */
export function serializeEdits(world) {
  const chunks = {};
  for (const [key, edits] of world.edits) {
    if (edits.size) chunks[key] = [...edits];
  }
  return { v: 1, chunks };
}

/**
 * Loads saved edits into an empty world. Anything malformed is skipped, never thrown,
 * so a damaged save can't stop the game from starting. Returns how many edits were loaded.
 */
export function restoreEdits(world, data) {
  if (!data || data.v !== 1 || typeof data.chunks !== 'object' || data.chunks === null) return 0;
  let n = 0;
  for (const [key, list] of Object.entries(data.chunks)) {
    if (!/^-?\d+,-?\d+$/.test(key) || !Array.isArray(list)) continue;
    const edits = new Map();
    for (const pair of list) {
      if (!Array.isArray(pair)) continue;
      const [i, id] = pair;
      if (!Number.isInteger(i) || i < 0 || i >= CELLS || !VALID_IDS.has(id)) continue;
      edits.set(i, id);
    }
    if (edits.size) {
      world.edits.set(key, edits);
      n += edits.size;
    }
  }
  return n;
}

export function saveEdits(storage, world) {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(serializeEdits(world)));
    return true;
  } catch {
    return false; // storage full or blocked (private mode): keep playing without a save
  }
}

export function loadEdits(storage, world) {
  try {
    const raw = storage.getItem(SAVE_KEY);
    return raw ? restoreEdits(world, JSON.parse(raw)) : 0;
  } catch {
    return 0;
  }
}

export function clearEdits(storage) {
  try { storage.removeItem(SAVE_KEY); } catch { /* nothing to clear */ }
}
