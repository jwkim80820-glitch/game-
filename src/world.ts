import * as T from 'three'
import { box, beam, tube, batch, container, crane, print } from './yard.ts'
import { surface } from './material.ts'
import { layouts, sites } from './maps.ts'
import { landscape } from './coast.ts'
import { skyDome, groundDetail } from './atmosphere.ts'

const white = 0xe8edf0,
  gun = 0x243142,
  iron = 0x43576a,
  gold = 0xffb727,
  red = 0xe94a28
// A cone whose rim is pulled into uneven, hanging branch tips.
function bough(r: number, h: number, c: number, seed: number, x: number, y: number, z: number) {
  const geo = new T.ConeGeometry(r, h, 14, 1, true)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > h * 0.4) continue
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const k = 1 + 0.2 * Math.sin(a * 9 + seed) + 0.11 * Math.sin(a * 4 - seed * 2.3)
    p.setXYZ(i, p.getX(i) * k, p.getY(i) - Math.max(0, k - 1) * h * 0.5, p.getZ(i) * k)
  }
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: c, side: T.DoubleSide }))
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}
function crate(g: T.Object3D, wood: number, frame: number, x: number, z: number, w: number, h: number, d: number) {
  // Core, then horizontal planks with shadow gaps on all four sides.
  box(g, 0x1d1a16, w - 0.12, h - 0.04, d - 0.12, x, h / 2, z)
  const rows = Math.max(3, Math.round(h / 0.28)),
    step = h / rows
  for (let j = 0; j < rows; j++) box(g, wood, w - 0.04, step - 0.03, d - 0.04, x, step * (j + 0.5), z)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) box(g, frame, 0.16, h + 0.02, 0.16, x + sx * (w / 2 - 0.08), h / 2, z + sz * (d / 2 - 0.08))
  for (const y of [0.07, h - 0.07]) {
    box(g, frame, w, 0.14, d, x, y, z)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) box(g, gun, 0.19, 0.16, 0.19, x + sx * (w / 2 - 0.08), y, z + sz * (d / 2 - 0.08))
  }
  // A diagonal brace on each face.
  for (const s of [-1, 1]) {
    const front = z + s * (d / 2 - 0.01),
      side = x + s * (w / 2 - 0.01)
    beam(g, frame, 0.09, [x - w / 2 + 0.14, 0.14, front], [x + w / 2 - 0.14, h - 0.14, front])
    beam(g, frame, 0.09, [side, 0.14, z - d / 2 + 0.14], [side, h - 0.14, z + d / 2 - 0.14])
  }
}
const shops = [
  '남도청과', '바다상회', '중앙철물', '새벽국수', '대성건어물', '은하세탁', '삼거리분식', '제일전파사', '우리약국',
  '형제정육점', '고려지업사', '동백미용실', '만물수선',
]
export function level(id: number) {
  const scene = new T.Scene(),
    g = new T.Group()
  const market = id === 1,
    snow = id === 2
  scene.add(g)
  const haze = [0xb9dbe9, 0xffdbb7, 0xc6d9ef][id]
  scene.background = new T.Color(haze)
  scene.fog = new T.FogExp2(haze, snow ? 0.014 : 0.0105)
  scene.add(skyDome(haze, [0x3e91cf, 0x86a3c8, 0x5b84ba][id]))
  const sun = new T.DirectionalLight(market ? 0xffdaab : 0xfff1dc, market ? 3.7 : 3.05)
  sun.position.set(-36, market ? 31 : 58, 28)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -59, right: 59, top: 59, bottom: -59, near: 1, far: 155 })
  sun.shadow.normalBias = 0.032
  sun.shadow.bias = -0.00029
  scene.add(sun, new T.HemisphereLight(0xd5e7ff, market ? 0xffccab : 0xb4c3d5, 1.5))
  const floor = box(scene, snow ? 0xe5f3ff : market ? 0xb8a294 : 0x88939b, 66, 0.2, 96, 0, -0.11, 0)
  const texture = surface(snow ? 'rock' : 'concrete').clone()
  texture.repeat.set(market ? 73 : 20, market ? 58 : 30)
  texture.needsUpdate = true
  floor.material.map = floor.material.bumpMap = texture
  floor.material.bumpScale = 0.017
  groundDetail(scene, id)
  if (snow) {
    landscape(scene)
    const flakes = new T.BufferGeometry()
    flakes.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        Array.from({ length: 7200 }, (_, i) => (Math.random() - 0.5) * [68, 28, 96][i % 3]),
        3,
      ),
    )
    const snowflakes = new T.Points(
      flakes,
      new T.PointsMaterial({ size: 0.041, color: white, transparent: true, opacity: 0.82 }),
    )
    scene.add(snowflakes)
    snowflakes.name = 'snow'
    for (const s of [-1, 1])
      for (let i = 0; i < 21; i++) {
        const x = s * (35 + Math.sin(i) * 2),
          z = i * 5 - 49,
          h = 5 + ((i * 7) % 8)
        const trunk = new T.Mesh(
          new T.CylinderGeometry(0.08, 0.3, h, 8),
          new T.MeshStandardMaterial({ color: 0x4a3a30 }),
        )
        trunk.position.set(x, h / 2, z)
        g.add(trunk)
        for (let j = 0; j < 6; j++) {
          const spread = 2.5 - j * 0.35,
            tall = h * 0.3,
            y = h * (0.36 + j * 0.135)
          g.add(bough(spread, tall, 0x25473f, i * 7 + j, x, y, z))
          g.add(bough(spread * 0.72, tall * 0.55, 0xe4eef6, i * 7 + j, x, y + tall * 0.27, z))
        }
      }
    for (const s of [-1, 1]) {
      tube(g, iron, 3.3, 17, s * 17, 8.5, -51)
      tube(g, red, 3.52, 0.8, s * 17, 16.7, -51)
      const radar = new T.Mesh(
        new T.IcosahedronGeometry(4.4, 2),
        new T.MeshStandardMaterial({ color: white, flatShading: true }),
      )
      radar.position.set(s * 17, 19, -51)
      g.add(radar)
    }
  } else if (!market) {
    crane(g, 33, -25, 2.88)
    crane(g, -35, 4, 0.42)
    crane(g, -16, -52, 0.25)
    for (let i = 0; i < 7; i++)
      for (let k = 0; k < 3; k++)
        container(g, -22 + i * 7, k * 2.6, -50, [0x2071a3, red, 0x227868][(i + k) % 3])
    for (let i = -2; i <= 2; i++)
      for (let j = -7; j <= 7; j++) box(g, gold, 0.1, 0.012, 3, i * 10, 0, j * 6)
  } else {
    for (let j = -3; j <= 3; j++) {
      for (let s = -1; s <= 1; s += 2) box(g, 0xb7957a, 9, 10 + ((j + 4) % 4) * 3, 10, s * 37, 4, j * 14)
      for (let k = -3; k <= 3; k++) {
        const z = j * 11
        const a = k * 5,
          y = 7 + 0.012 * a * a
        beam(g, gun, 0.035, [a, y, z], [a + 5, 7 + 0.012 * (a + 5) ** 2, z])
        tube(g, red, 0.37, 0.84, a, y - 0.5, z, 10)
        for (const i of [-1, 1]) tube(g, gold, 0.32, 0.1, a, y - 0.5 + i * 0.4, z)
        box(g, gold, 0.04, 0.3, 0.04, a, y - 1, z)
      }
    }
  }
  for (const [n, b] of layouts[id].entries()) {
    const { x, z, w, d, h, type } = b
    if (type === 'cargo') {
      for (let k = 0; k < h / 2.6; k++)
        container(
          g,
          x,
          2.6 * k,
          z,
          [0xe55b2b, 0x24669f, 0x178384, 0xe7a134][(n + k) % 4],
          w < d ? Math.PI / 2 : 0,
        )
      continue
    }
    if (type === 'wall') {
      box(g, market ? 0x8f6951 : snow ? 0x869daf : iron, w, h, d, x, h / 2, z)
      box(g, snow ? white : gun, w + 0.14, 0.19, d + 0.14, x, h, z)
      for (let i = -42; i <= 42; i += 6)
        if (w < 3 || Math.abs(i) < 32)
          box(
            g,
            gun,
            0.35,
            h + 0.35,
            0.35,
            w < 3 ? x - Math.sign(x) : i,
            h / 2,
            w < 3 ? i : z - Math.sign(z),
          )
      continue
    }
    if (type === 'crate') {
      crate(g, market ? 0x8a5a34 : snow ? 0x56665a : 0x6b6a48, market ? 0x6c4326 : snow ? 0x3f4c43 : 0x4f4e35, x, z, w, h, d)
      if (snow) box(g, white, w - 0.06, 0.07, d - 0.06, x, h + 0.03, z)
      continue
    }
    const color = market ? [0xcb8a69, 0xa17454, 0xffdda5, 0x709d93][n % 4] : snow ? 0xb3c8d6 : 0x99a9b3
    box(g, color, w, h, d, x, h / 2, z)
    box(g, gun, w + 0.55, 0.27, d + 0.55, x, h, z)
    box(g, market ? 0x543a33 : iron, w + 0.09, 1.2, d + 0.09, x, 0.61, z)
    box(g, snow ? white : market ? 0xb94330 : gold, w + 0.61, 0.17, d + 0.61, x, h + 0.19, z)
    // Roof silhouettes, ducts and recessed vents distinguish the three building sets.
    if (!market) {
      const tx = x + w * 0.22,
        top = h + 0.25
      box(g, iron, 2.6, 1.15, 2.1, tx, top + 0.57, z + d * 0.38)
      for (let j = 0; j < 6; j++)
        box(g, gun, 2.36, 0.089, 0.1, tx, top + 0.19 + j * 0.14, z + d * 0.38 + 1.06)
      if (snow) {
        box(g, white, 2.78, 0.19, 2.24, tx, top + 1.2, z + d * 0.38)
        tube(g, gun, 0.069, 5.9, x - w * 0.3, top + 2.92, z)
        for (let j = 0; j < 4; j++)
          box(g, iron, 2.25 - j * 0.36, 0.071, 0.065, x - w * 0.3, top + 2.78 + j * 0.78, z)
        tube(g, red, 0.098, 0.19, x - w * 0.3, top + 5.93, z)
        for (let j = 0; j < 28; j++) {
          const icicle = new T.Mesh(
            new T.ConeGeometry(0.065, 0.18 + (j % 5) * 0.086, 6),
            new T.MeshStandardMaterial({ color: 0xc8eeff }),
          )
          icicle.rotation.z = Math.PI
          icicle.position.set(x - w / 2 + (j * w) / 28, h - 0.19, z + d / 2 + 0.19)
          g.add(icicle)
        }
      } else {
        for (let j = 0; j <= 8; j++)
          box(g, iron, 0.059, 1.12, 0.059, x + (j / 8 - 0.5) * w, top + 0.56, z + d / 2)
        for (const y of [0.47, 1.09]) box(g, gold, w, 0.06, 0.07, x, top + y, z + d / 2)
        for (let j = 0; j < 3; j++)
          tube(g, iron, 0.15, 1.82 + j * 0.25, x - w * 0.32 + j * 0.51, top + 0.86, z + d * 0.39)
      }
    }
    for (let side = 0; side < 4; side++) {
      const f = new T.Group(),
        rot = (side * Math.PI) / 2
      const span = side % 2 ? d : w,
        depth = side % 2 ? w : d
      f.position.set(x + (Math.sin(rot) * depth) / 2, 0, z + (Math.cos(rot) * depth) / 2)
      f.rotation.y = rot
      g.add(f)
      for (let i = -span / 2 + 1; i < span / 2 - 0.6; i += 2.15) {
        box(f, gun, 1.7, 1.71, 0.135, i, h - 1.6, 0.04)
        box(f, market && i > 0 ? 0xffcd7b : 0x387087, 1.55, 1.56, 0.14, i, h - 1.6, 0.05)
        box(f, iron, 0.07, 1.6, 0.18, i, h - 1.6, 0.06)
        box(f, iron, 1.8, 0.08, 0.36, i, h - 2.45, 0.1)
      }
      if (span < 4.4) continue
      const edge = span / 2 - 0.39
      for (const s of [-1, 1]) {
        tube(f, market ? 0x664632 : iron, 0.099, h, edge * s, h * 0.5, 0.108)
        for (let k = 1; k < h; k += 1.7) tube(f, gun, 0.124, 0.106, edge * s, k, 0.106)
      }
      box(f, gun, span * 0.68, 3.46, 0.12, 0, 1.73, 0.04)
      if (market) {
        const paint = [0xad3425, 0x087e7d, 0x3c5480, 0xd48323][n % 4]
        // Low stalls carry their sign on the roof, where the eaves cannot cover it.
        const signY = h < 5 ? h + 0.85 : 3.75
        box(f, paint, span * 0.81, 1.23, 0.15, 0, signY, 0.12)
        if (side < 2 || side === 3)
          print(
            scene,
            shops[(n * 5 + side * 3) % shops.length],
            Math.min(4, span * 0.7),
            0.81,
            f.position.x + 0.21 * Math.sin(rot),
            signY,
            f.position.z + 0.21 * Math.cos(rot),
            rot,
          )
        const cnt = Math.floor(span / 0.65)
        for (let i = 0; i < cnt; i++) {
          const xx = (i - (cnt - 1) / 2) * 0.58,
            c = i % 2 ? 0xffe9c3 : paint
          box(f, c, 0.58, 0.09, 1.48, xx, 2.99, 0.73).rotation.x = 0.23
          box(f, c, 0.58, 0.24, 0.075, xx, 2.72, 1.43)
        }
        if (span > 6) {
          const shopX = -span * 0.28
          box(f, 0x604235, 1.56, 1.95, 0.185, shopX, 1.08, 0.19)
          for (let i = -1; i <= 1; i++) {
            box(f, 0xd9ac68, 1.53, 0.129, 0.42, shopX, 1 + i * 0.46, 0.34)
            for (let j = 0; j < 6; j++) {
              const fruit = new T.Mesh(
                new T.IcosahedronGeometry(0.128, 1),
                new T.MeshStandardMaterial({ color: [0xf38916, 0x8cb83d, 0xe53a2a][i + 1] }),
              )
              fruit.position.set(shopX - 0.62 + j * 0.24, 1.17 + i * 0.46, 0.4)
              f.add(fruit)
            }
          }
          box(f, 0x815339, 1.4, 2, 0.18, span * 0.28, 1.1, 0.17)
          for (let k = 0; k < 4; k++)
            box(f, 0xffe1ad, 0.255, 1.89, 0.09, span * 0.28 - 0.525 + k * 0.35, 1.1, 0.233)
          box(f, paint, 1.12, 0.48, 0.08, span * 0.28, 1.57, 0.3)
        }
        for (let i = -2; i <= 2; i++) box(f, 0x895134, 0.08, 2.6, 0.14, span * i * 0.132, 1.32, 0.12)
      } else {
        for (let j = 0; j < 11; j++) box(f, iron, span * 0.63, 0.24, 0.13, 0, 0.18 + j * 0.29, 0.075)
        for (const s of [-1, 1]) box(f, snow ? red : gold, 0.19, 3.7, 0.24, s * span * 0.35, 1.85, 0.07)
        box(f, gun, span * 0.78, 0.15, 1.36, 0, 3.62, 0.45)
        if (span >= 7) {
          const sideX = -span * 0.413
          box(f, gun, 0.77, 1.24, 0.19, sideX, 1.63, 0.13)
          box(f, snow ? red : gold, 0.68, 1.13, 0.22, sideX, 1.63, 0.13)
          for (let j = 0; j < 4; j++) box(f, gun, 0.39, 0.043, 0.04, sideX, 1.38 + 0.09 * j, 0.25)
          for (const s of [-1, 1]) tube(f, gun, 0.045, 0.83, sideX + s * 0.128, 0.68, 0.17)
          for (let j = 0; j < 6; j++)
            box(f, gun, 0.27, 0.22, 0.052, span * 0.35, 0.35 + j * 0.48, 0.198).rotation.z = -0.35
          box(f, iron, 0.91, 0.81, 0.16, span * 0.417, 2.3, 0.122)
          for (let j = 0; j < 7; j++) box(f, gun, 0.82, 0.042, 0.06, span * 0.417, 2 + j * 0.09, 0.218)
          box(f, snow ? red : gold, span, 0.16, 0.14, 0, h - 2.78, 0.062)
        }
        box(f, white, 1.95, 0.08, 0.18, 0, 3.51, 0.8)
        if (side === 0)
          print(
            scene,
            snow ? n + '번 격납고' : n + '번 창고',
            span * 0.54,
            0.86,
            x,
            2,
            z + d / 2 + 0.158,
          )
      }
    }
  }
  sites.forEach(({ x, z }, i) => {
    for (const s of [-1, 1]) {
      box(g, gold, 10, 0.018, 0.19, x, 0.005, z + s * 5)
      box(g, gold, 0.19, 0.018, 10, x + s * 5, 0.005, z)
    }
    print(scene, 'AB'[i], 4, 4, x, 0.03, z, 0, '#ff952f').rotation.x = -Math.PI / 2
    const px = i ? 30 : -30
    box(g, gun, 3, 3, 0.2, px, 3.75, -46.83)
    print(scene, 'AB'[i], 2.3, 2.45, px, 3.75, -46.7, 0, '#ffb832')
  })
  batch(g)
  return scene
}

export {operator} from './operator.ts'
