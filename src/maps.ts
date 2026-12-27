export const maps = ['항구', '골목 시장', '눈 덮인 기지']
export const modes = ['폭파전', '팀 데스매치', '개인 데스매치']
export const sites = [
  { x: -22, z: -23 },
  { x: 22, z: -23 },
]
export type Point = { x: number; z: number }
export type Block = Point & { w: number; d: number; h: number; type: string }
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export function makeMap(id: number) {
  const walls: Block[] = []
  const add = (x: number, z: number, w: number, d: number, h: number, type = 'hall') =>
    walls.push({ x, z, w, d, h, type })
  for (const s of [-1, 1]) {
    add(s * 33, 0, 2, 98, 4, 'wall')
    add(0, s * 48, 64, 2, 4, 'wall')
    if (id === 0) {
      add(s * 12, 20, 9, 19, 8)
      add(s * 13, -5, 10, 18, 6)
      add(s * 25, 16, 2.5, 6, 5.2, 'cargo')
      add(s * 28, -6, 6, 2.5, 2.6, 'cargo')
      add(s * 16, -31, 6, 2.5, 5.2, 'cargo')
      add(s * 24, -19, 3, 2, 1.3, 'crate')
      add(s * 7, -24, 4, 7, 3, 'crate')
      add(s * 3, s * 6, 2.5, 6, 2.6, 'cargo')
    } else if (id === 1) {
      add(s * 11.5, 24, 15, 13, 7)
      add(s * 14, 7, 12, 12, 10)
      add(s * 10, -10, 13, 12, 8)
      add(s * 27, 25, 9, 10, 9)
      add(s * 29, 4, 7, 17, 7)
      add(s * 28, -12, 7, 7, 10)
      add(s * 12, -29, 10, 11, 8)
      add(s * 29, -27, 4, 10, 5)
      add(s * 21, 12, 3, 2, 1.4, 'crate')
      add(s * 2, 14 * s, 2, 3, 2, 'crate')
      add(s * 21, -18, 3, 2, 1.5, 'crate')
    } else {
      add(s * 13, 14 * s, 8, 30, 12)
      add(s * 14, -21 * s, 7, 9, 6)
      add(s * 28, 13 * s, 6, 14, 5)
      add(s * 4, 25 * s, 3, 6, 2, 'crate')
      add(s * 24, -26, 4, 3, 1.4, 'crate')
      add(s * 20, -7 * s, 2, 4, 1.25, 'crate')
    }
    add(s * 24, 37, 4, 3, 2, 'crate')
    add(s * 19, -38, 4, 3, 2, 'crate')
  }
  if (id === 1) {
    add(1, 5, 5, 9, 4)
    add(-2, -23, 6, 5, 5)
  }
  if (id === 0) add(0, 27, 5, 2, 1.4, 'crate')
  if (id === 2) add(0, 0, 4, 5, 1.2, 'crate')
  return walls
}
export const layouts = [0, 1, 2].map(makeMap)
export function free(id: number, x: number, z: number, pad = 0.4) {
  return (
    Math.abs(x) < 32 - pad &&
    Math.abs(z) < 47 - pad &&
    !layouts[id].some((w) => Math.abs(x - w.x) < w.w / 2 + pad && Math.abs(z - w.z) < w.d / 2 + pad)
  )
}
export function move(id: number, p: Point, dx: number, dz: number) {
  if (free(id, p.x + dx, p.z)) p.x += dx
  if (free(id, p.x, p.z + dz)) p.z += dz
}
// Segment intersection in metres, including the height of low cover.
export function barrier(id: number, a: Point, b: Point, y = 1.56, end = 1.45) {
  const len = dist(a, b)
  let depth = 0
  for (const w of layouts[id]) {
    const dx = b.x - a.x || 1e-9,
      dz = b.z - a.z || 1e-9
    const x = (w.x - a.x) / dx,
      z = (w.z - a.z) / dz,
      hx = w.w / 2 / Math.abs(dx),
      hz = w.d / 2 / Math.abs(dz)
    const near = Math.max(0, x - hx, z - hz),
      far = Math.min(1, x + hx, z + hz)
    if (near >= far || Math.min(y + (end - y) * near, y + (end - y) * far) > w.h) continue
    if (w.type === 'hall' || w.type === 'wall') return Infinity
    depth += (far - near) * len * (w.type === 'crate' ? 0.34 : 0.65)
  }
  return depth
}
// Which grid cells a bot may stand on. Walls never move, so each map is tested once.
const grids: Uint8Array[] = []
function walkable(id: number) {
  return (grids[id] ??= Uint8Array.from({ length: 65 * 95 }, (_, i) =>
    +free(id, (i % 65) - 32, Math.floor(i / 65) - 47, 0.46),
  ))
}
// Shared flow fields. One grid per destination, reused by bots moving towards the same site.
const flows = new Map<string, Int32Array>()
export function waypoint(id: number, p: Point, b: Point) {
  const index = (p: Point) => Math.round(p.x) + 32 + (Math.round(p.z) + 47) * 65
  const point = (i: number) => ({ x: (i % 65) - 32, z: Math.floor(i / 65) - 47 })
  const dst = index(b),
    key = id + '/' + dst
  if (dist(p, b) < 1.5) return b
  let field = flows.get(key)
  if (!field) {
    const arr = new Int32Array(65 * 95).fill(-1),
      queue = [dst],
      open = walkable(id)
    arr[dst] = dst
    for (let i = 0; i < queue.length; i++) {
      const v = queue[i]
      for (const n of [v - 1, v + 1, v - 65, v + 65]) {
        if (arr[n] === -1 && open[n]) {
          arr[n] = v
          queue.push(n)
        }
      }
    }
    if (flows.size >= 64) flows.delete(flows.keys().next().value!)
    flows.set(key, arr)
    field = arr
  }
  let at = index(p)
  if (field[at] < 0) {
    for (const d of [1, -1, 65, -65, 66, -66, 64, -64]) if (field[at + d] >= 0) return point(at + d)
    return b
  }
  return field[at] === dst ? b : point(field[at])
}
