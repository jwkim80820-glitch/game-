import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { projectUV } from './material.ts'
import { loft } from './shape.ts'
import { support } from './arsenal.ts'
import { model } from './rules.ts'

const templates = new Map<string, T.Mesh>()
const leather = 0x2b2a2a,
  cloth = 0x57564b,
  seam = 0x83806f,
  pad = 0x1a1e20,
  strap = 0x34332f,
  sleeve = 0x4a5243
let weave: T.MeshStandardMaterial
function fabric() {
  if (weave) return weave
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!,
    data = g.createImageData(512, 512)
  let seed = 676
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const n =
        197 + 42 * (seed / 4294967296) + 17 * Math.sin(((x + y) * Math.PI) / 3.2) + 10 * Math.cos(((x - y) * Math.PI) / 4)
      data.data.set([n, n, n, 255], 4 * (x + y * 512))
    }
  g.putImageData(data, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return (weave = new T.MeshStandardMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: 0.00037,
    vertexColors: true,
    roughness: 0.84,
  }))
}

type Digit = { path: number[][]; radius: number }
type Hand = {
  fingers: Digit[]
  thumb: number[][]
  // Knuckle line to wrist, with [half width, half thickness] at each point.
  palm: { path: number[][]; radii: number[][]; up: number[] }
  // Outward direction of the back of the hand, where the knuckle guard sits.
  back: number[]
  wrist: number[]
  forearm: number[]
}

// Millimetres around the gripped part. +Z points back towards the elbow.
function shapeOf(style: string): Hand {
  if (style === 'right') {
    // Three fingers close around the front strap, the index reaches the trigger.
    const curl = (y: number, radius: number): Digit => ({
      radius,
      path: [
        [27, y, -9],
        [22, y - 1, -29],
        [4, y - 3, -37],
        [-16, y - 4, -33],
        [-24, y - 5, -18],
      ],
    })
    return {
      fingers: [
        {
          radius: 10.2,
          path: [
            [27, 24, -6],
            [25, 28, -28],
            [18, 27, -43],
            [5, 26, -48],
            [-5, 25, -46],
          ],
        },
        curl(4, 10.8),
        curl(-15, 10.4),
        curl(-33, 9.2),
      ],
      thumb: [
        [20, 4, 28],
        [11, 27, 28],
        [-10, 34, 19],
        [-24, 31, 0],
        [-27, 30, -19],
      ],
      palm: {
        path: [
          [27, -6, -13],
          [29, -6, 8],
          [23, -10, 29],
          [23, -16, 41],
        ],
        radii: [
          [37, 9],
          [40, 13],
          [31, 17],
          [27, 21],
        ],
        up: [0, 1, 0],
      },
      back: [1, 0, 0],
      wrist: [26, -15, 38],
      forearm: [0.52, -0.56, 0.71],
    }
  }
  if (style === 'pistol') {
    const curl = (y: number, radius: number): Digit => ({
      radius,
      path: [
        [-33, y, 1],
        [-25, y - 1, -22],
        [-4, y - 2, -33],
        [20, y - 3, -30],
        [33, y - 4, -13],
      ],
    })
    return {
      fingers: [curl(9, 10.4), curl(-10, 10.6), curl(-29, 10.2), curl(-46, 9)],
      thumb: [
        [-38, -4, 30],
        [-33, 22, 20],
        [-28, 31, 1],
        [-27, 34, -18],
        [-27, 35, -34],
      ],
      palm: {
        path: [
          [-33, -17, -1],
          [-35, -16, 16],
          [-41, -13, 28],
          [-45, -12, 34],
        ],
        radii: [
          [37, 9],
          [37, 13],
          [31, 17],
          [27, 21],
        ],
        up: [0, 1, 0],
      },
      back: [-1, 0, 0],
      wrist: [-44, -12, 31],
      forearm: [-0.57, -0.57, 0.66],
    }
  }
  if (style === 'vertical') {
    const curl = (y: number, radius: number): Digit => ({
      radius,
      path: [
        [-32, y, -2],
        [-24, y, -23],
        [-3, y, -31],
        [19, y, -26],
        [28, y, -8],
      ],
    })
    return {
      fingers: [curl(26, 10.2), curl(7, 10.6), curl(-12, 10.2), curl(-30, 9)],
      thumb: [
        [-42, 6, 24],
        [-30, 33, 14],
        [-13, 39, 3],
        [3, 39, -9],
        [13, 37, -19],
      ],
      palm: {
        path: [
          [-31, -2, -5],
          [-34, -4, 14],
          [-46, -13, 29],
          [-54, -21, 38],
        ],
        radii: [
          [37, 9],
          [37, 13],
          [31, 17],
          [27, 21],
        ],
        up: [0, 1, 0],
      },
      back: [-1, 0, 0],
      wrist: [-54, -21, 38],
      forearm: [-0.5, -0.36, 0.83],
    }
  }
  // Under the fore-end: fingers cup it from below, the thumb lies along the left side.
  return {
    fingers: [0, 1, 2, 3].map((i) => {
      const z = -32 + i * 20.5
      return {
        radius: [10.2, 10.8, 10.4, 9.2][i],
        path: [
          [-37, -9, z],
          [-22, -21, z - 1],
          [5, -22, z - 2],
          [27, -13, z - 3],
          [34, 6 - i * 2, z - 3],
          [31, 19 - i * 3, z - 2],
        ],
      }
    }),
    thumb: [
      [-47, -11, 32],
      [-46, 9, 20],
      [-39, 23, 2],
      [-33, 28, -19],
      [-30, 29, -37],
    ],
    palm: {
      path: [
        [-36, -13, -3],
        [-42, -14, 14],
        [-49, -17, 29],
        [-54, -21, 38],
      ],
      radii: [
        [41, 9],
        [38, 14],
        [30, 18],
        [27, 21],
      ],
      up: [0, 0, 1],
    },
    back: [-1, -0.45, 0],
    wrist: [-54, -21, 38],
    forearm: [-0.5, -0.36, 0.83],
  }
}

function glove(style: string) {
  const source = templates.get(style)
  if (source) return source.clone()
  const hand = shapeOf(style)
  const pieces: T.BufferGeometry[] = []
  function part(geo: T.BufferGeometry, c: number) {
    const { position, normal } = geo.attributes,
      colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3),
      col = new T.Color(c)
    for (let i = 0; i < position.count; i++) {
      const k = 0.83 + 0.18 * normal.getY(i) + 0.1 * normal.getZ(i)
      colors.setXYZ(i, col.r * k, col.g * k, col.b * k)
    }
    geo.setAttribute('color', colors)
    pieces.push(geo.index ? geo.toNonIndexed() : geo)
  }
  const curve = (points: number[][]) => new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))

  // Fingers: thick at the knuckle, two joints, a rounded tip and a sewn-on tip cover.
  const joints = (t: number) => 1 + 0.11 * Math.exp(-(((t - 0.36) / 0.08) ** 2)) + 0.08 * Math.exp(-(((t - 0.7) / 0.07) ** 2))
  function digit(path: number[][], radius: number, fat: number[], colour: number) {
    const radii = fat.map((k) => [radius * k, radius * k])
    part(loft(path, radii, { segs: 16, sides: 12, cap: 1, bump: joints }), colour)
    const line = curve(path)
    const tip = [0.76, 0.88, 1].map((t) => line.getPointAt(t).toArray())
    const last = radius * fat[fat.length - 1]
    part(loft(tip, [[last * 1.13, last * 1.13], [last * 1.11, last * 1.11]], { segs: 5, sides: 12, cap: 1 }), leather)
    // Raised joint line on the outside of the middle joint.
    const at = line.getPointAt(0.36),
      tangent = line.getTangentAt(0.36),
      ring = new T.TorusGeometry(radius * 1.06, 0.75, 5, 16)
    ring.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), tangent))
    part(ring.translate(at.x, at.y, at.z), seam)
  }
  hand.fingers.forEach((f) => digit(f.path, f.radius, [1.08, 1, 0.96, 0.86, 0.8], cloth))
  digit(hand.thumb, 12.2, [1.32, 1.1, 0.96, 0.84, 0.76], cloth)

  const { path, radii, up } = hand.palm
  part(loft(path, radii, { segs: 16, sides: 24, up, square: 2.7, cap: 0.55 }), cloth)

  // Knuckle guard: one shell per knuckle, set into the back of the hand.
  const back = new T.Vector3(...hand.back).normalize()
  hand.fingers.forEach((f) => {
    const line = curve(f.path)
    const lift = back.clone().multiplyScalar(f.radius * 0.72)
    const points = [0, 0.07, 0.16].map((t) => line.getPointAt(t).add(lift).toArray())
    part(loft(points, [[4.6, 4.6], [7, 6.4], [4.6, 4.6]], { segs: 6, sides: 10, square: 3 }), pad)
  })
  // A tendon ridge from every knuckle towards the wrist.
  const spine = curve(path)
  hand.fingers.forEach((f) => {
    const start = new T.Vector3(...f.path[0]).addScaledVector(back, f.radius * 0.6)
    const mid = spine.getPointAt(0.62).addScaledVector(back, radii[2][1] * 0.93)
    mid.lerp(start.clone().addScaledVector(back, 2), 0.35)
    part(loft([start.toArray(), mid.toArray()], [[1.3, 1.3], [0.9, 0.9]], { segs: 8, sides: 6 }), seam)
  })

  const wrist = new T.Vector3(...hand.wrist),
    dir = new T.Vector3(...hand.forearm).normalize()
  const at = (d: number) => wrist.clone().addScaledVector(dir, d).toArray()
  const tube = (from: number, to: number, size: number[][], colour: number, options = {}) =>
    part(
      loft([at(from), at((from + to) / 2), at(to)], size, { sides: 24, cap: 0, up: [0, 1, 0], ...options }),
      colour,
    )
  // Glove cuff with its closing strap, then the sleeve with compression folds.
  tube(-14, 74, [[27, 23], [34, 29], [39, 36]], leather, { segs: 14 })
  tube(20, 46, [[35, 31], [37, 34], [37, 34]], strap, { segs: 4 })
  for (const d of [23, 43]) tube(d - 1.3, d + 1.3, [[37, 34], [39, 36], [37, 34]], pad, { segs: 2 })
  tube(68, 86, [[41, 38], [47, 45], [45, 43]], pad, { segs: 4 })
  const folds = (t: number, angle: number) =>
    1 + 0.05 * Math.sin(t * 61 + 2.4 * Math.sin(angle * 2)) * Math.exp(-t * 2.3) + 0.018 * Math.sin(angle * 5 + t * 23)
  tube(78, 250, [[45, 43], [53, 51], [63, 59]], sleeve, { segs: 46, bump: folds })
  tube(244, 640, [[63, 59], [74, 71], [88, 82]], sleeve, { segs: 30, bump: folds })

  const geo = mergeGeometries(pieces)
  projectUV(geo, 103)
  geo.scale(0.001, 0.001, 0.001)
  pieces.forEach((p) => p.dispose())
  const m = new T.Mesh(geo, fabric())
  m.name = style === 'right' ? 'grip' : 'support'
  templates.set(style, m)
  return m.clone()
}
export function hands(id: number) {
  const group = new T.Group(),
    right = glove('right')
  right.position.set(0.001, id === 3 ? -0.014 : model(id) === 1 ? -0.064 : -0.074, 0.009)
  group.add(right)
  if (id === 3) return group
  const sidearm = model(id) === 1,
    vertical = [10, 12, 13, 19].includes(id)
  const left = glove(sidearm ? 'pistol' : vertical ? 'vertical' : 'fore')
  const drop = [
    0.032, 0.087, 0.044, 0, 0.087, 0.087, 0.087, 0.095, 0.091, 0.038, 0.061, 0.029, 0.069, 0.067, 0.061, 0.051, 0.035,
    0.036, 0.043, 0.057, 0.039, 0.045, 0.036, 0.035, 0.039,
  ]
  left.position.set(
    sidearm ? -0.012 : 0.004,
    sidearm ? -0.071 : -drop[id],
    -support[id] * 0.01 + (sidearm ? 0.035 : id === 0 ? 0.056 : 0),
  )
  group.add(left)
  return group
}
