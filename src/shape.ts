import * as T from 'three'

export type LoftOptions = {
  // Rings along the path and points around each ring.
  segs?: number
  sides?: number
  // Direction the first radius points to.
  up?: number[]
  // 2 is an ellipse, larger values square the section off.
  square?: number
  // Length of the rounded ends, as a share of the end radius. 0 leaves the end open.
  cap?: number
  // Radius multiplier at (position along the path, angle around it): folds, knuckles, muscle.
  bump?: (t: number, angle: number) => number
}

// One continuous surface swept along a smooth path, with a changing elliptic section.
// radii holds [alongUp, across] pairs, spread evenly over the control points.
export function loft(path: number[][], radii: number[][], options: LoftOptions = {}) {
  const { segs = 18, sides = 14, up = [0, 1, 0], square = 2, cap = 0.8, bump } = options
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
  const radius = (t: number) => {
    const at = t * (radii.length - 1),
      i = Math.min(radii.length - 2, Math.floor(at)),
      f = at - i
    return [0, 1].map((k) => T.MathUtils.lerp(radii[i][k], radii[i + 1][k], f))
  }
  const u = new T.Vector3(...up),
    v = new T.Vector3()
  const rings: { c: T.Vector3; u: T.Vector3; v: T.Vector3; a: number; b: number; t: number }[] = []
  for (let j = 0; j <= segs; j++) {
    const t = j / segs
    const c = curve.getPointAt(t),
      tangent = curve.getTangentAt(t)
    // Carry the previous frame forward so the surface does not twist.
    u.addScaledVector(tangent, -u.dot(tangent))
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0).addScaledVector(tangent, -tangent.x)
    u.normalize()
    v.crossVectors(tangent, u)
    const [a, b] = radius(t)
    rings.push({ c, u: u.clone(), v: v.clone(), a, b, t })
  }
  if (cap) {
    for (const end of [0, 1]) {
      const ring = rings[end ? rings.length - 1 : 0]
      const out = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1)
      const length = Math.min(ring.a, ring.b) * cap
      for (const step of [0.45, 0.8, 1]) {
        const k = Math.max(0.04, Math.cos((step * Math.PI) / 2))
        const next = {
          ...ring,
          c: ring.c.clone().addScaledVector(out, length * Math.sin((step * Math.PI) / 2)),
          a: ring.a * k,
          b: ring.b * k,
        }
        if (end) rings.push(next)
        else rings.unshift(next)
      }
    }
  }
  const position: number[] = [],
    index: number[] = []
  const point = new T.Vector3()
  rings.forEach((r, j) => {
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides,
        cos = Math.cos(angle),
        sin = Math.sin(angle),
        k = bump ? bump(r.t, angle) : 1
      point
        .copy(r.c)
        .addScaledVector(r.u, Math.sign(cos) * Math.abs(cos) ** (2 / square) * r.a * k)
        .addScaledVector(r.v, Math.sign(sin) * Math.abs(sin) ** (2 / square) * r.b * k)
      position.push(point.x, point.y, point.z)
      if (j) {
        const low = (j - 1) * sides,
          high = j * sides,
          n = (i + 1) % sides
        index.push(low + i, low + n, high + i, low + n, high + n, high + i)
      }
    }
  })
  // Close whatever is left of each end with a fan.
  if (cap) {
    const first = position.length / 3
    for (const j of [0, rings.length - 1]) position.push(rings[j].c.x, rings[j].c.y, rings[j].c.z)
    const last = (rings.length - 1) * sides
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides
      index.push(first, n, i, first + 1, last + i, last + n)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}
