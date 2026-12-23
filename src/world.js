import { CHUNK, WORLD_H, RENDER_RADIUS, GEN_RADIUS } from './config.js';
import { genChunkData } from './terrain.js';
import { buildChunkMesh } from './mesher.js';
import { STONE, AIR } from './blocks.js';

const key = (cx, cz) => cx + ',' + cz;

// 预排序的螺旋偏移(按距离)
function sortedOffsets(r) {
  const list = [];
  for (let dz = -r; dz <= r; dz++)
    for (let dx = -r; dx <= r; dx++)
      if (dx * dx + dz * dz <= (r + 0.5) * (r + 0.5)) list.push([dx, dz, dx * dx + dz * dz]);
  list.sort((a, b) => a[2] - b[2]);
  return list;
}
const GEN_OFFSETS = sortedOffsets(GEN_RADIUS);
const MESH_OFFSETS = sortedOffsets(RENDER_RADIUS);

export class World {
  constructor(scene, materials) {
    this.scene = scene;
    this.materials = materials; // [terrainMat, glowMat]
    this.chunks = new Map();    // key -> { cx, cz, data, mesh, dirty }
    // Player edits survive chunk unloading: key -> Map(index -> block id), replayed on regeneration
    this.edits = new Map();
    this.editVersion = 0; // bumps on every edit, so the autosave knows when there is something new
    this.getBlock = this.getBlock.bind(this);
  }

  chunkAt(cx, cz) { return this.chunks.get(key(cx, cz)); }

  ensureData(cx, cz) {
    let c = this.chunks.get(key(cx, cz));
    if (!c) {
      const data = genChunkData(cx, cz);
      const edits = this.edits.get(key(cx, cz));
      if (edits) for (const [i, id] of edits) data[i] = id;
      c = { cx, cz, data, mesh: null, dirty: true };
      this.chunks.set(key(cx, cz), c);
    }
    return c;
  }

  getBlock(x, y, z) {
    if (y < 0) return STONE;
    if (y >= WORLD_H) return AIR;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const c = this.chunks.get(key(cx, cz));
    if (!c) return AIR;
    const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
    return c.data[lx + CHUNK * (lz + CHUNK * y)];
  }

  /** Sets a block; returns false (and changes nothing) outside the editable height or when it is already that block. */
  setBlock(x, y, z, id) {
    return this.setBlocks([[x, y, z, id]]) > 0;
  }

  /**
   * Writes many blocks, then rebuilds each affected chunk once (a prefab of a few hundred blocks would
   * otherwise rebuild the same chunks hundreds of times). Entries are [x, y, z, id]. Returns how many were written; a block that already has that id, or lies outside the editable height, is skipped.
   */
  setBlocks(list) {
    const dirty = new Set();
    let written = 0;
    for (const [x, y, z, id] of list) {
      if (y < 1 || y >= WORLD_H) continue;
      const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
      const c = this.ensureData(cx, cz);
      const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
      const i = lx + CHUNK * (lz + CHUNK * y);
      if (c.data[i] === id) continue;
      c.data[i] = id;
      let edits = this.edits.get(key(cx, cz));
      if (!edits) this.edits.set(key(cx, cz), (edits = new Map()));
      edits.set(i, id);
      written++;
      // 受影响区块(含 AO 跨界)
      dirty.add(key(cx, cz));
      if (lx <= 0) dirty.add(key(cx - 1, cz));
      if (lx >= CHUNK - 1) dirty.add(key(cx + 1, cz));
      if (lz <= 0) dirty.add(key(cx, cz - 1));
      if (lz >= CHUNK - 1) dirty.add(key(cx, cz + 1));
      if (lx <= 0 && lz <= 0) dirty.add(key(cx - 1, cz - 1));
      if (lx <= 0 && lz >= CHUNK - 1) dirty.add(key(cx - 1, cz + 1));
      if (lx >= CHUNK - 1 && lz <= 0) dirty.add(key(cx + 1, cz - 1));
      if (lx >= CHUNK - 1 && lz >= CHUNK - 1) dirty.add(key(cx + 1, cz + 1));
    }
    if (written) this.editVersion++;
    for (const k of dirty) {
      const cc = this.chunks.get(k);
      if (cc && cc.mesh !== undefined) this.remesh(cc);
    }
    return written;
  }

  neighborsReady(cx, cz) {
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++)
        if (!this.chunks.has(key(cx + dx, cz + dz))) return false;
    return true;
  }

  remesh(c) {
    if (c.mesh) {
      this.scene.remove(c.mesh);
      c.mesh.geometry.dispose();
    }
    c.mesh = buildChunkMesh(c.cx, c.cz, this.getBlock, this.materials);
    if (c.mesh) this.scene.add(c.mesh);
    c.dirty = false;
  }

  /** 每帧流式加载。返回是否仍有待处理任务 */
  update(px, pz, genBudget = 5, meshBudget = 3) {
    const pcx = Math.floor(px / CHUNK), pcz = Math.floor(pz / CHUNK);
    let busy = false;

    // 玩家脚下的区块必须同步存在(碰撞安全)
    this.ensureData(pcx, pcz);

    for (const [dx, dz] of GEN_OFFSETS) {
      if (genBudget <= 0) { busy = true; break; }
      if (!this.chunks.has(key(pcx + dx, pcz + dz))) {
        this.ensureData(pcx + dx, pcz + dz);
        genBudget--;
      }
    }

    for (const [dx, dz] of MESH_OFFSETS) {
      if (meshBudget <= 0) { busy = true; break; }
      const c = this.chunks.get(key(pcx + dx, pcz + dz));
      if (c && c.dirty && this.neighborsReady(c.cx, c.cz)) {
        this.remesh(c);
        meshBudget--;
      }
    }

    // 卸载远区块
    const limit = GEN_RADIUS + 3;
    for (const [k, c] of this.chunks) {
      const dx = c.cx - pcx, dz = c.cz - pcz;
      if (dx * dx + dz * dz > limit * limit) {
        if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
        this.chunks.delete(k);
      }
    }
    return busy;
  }
}
