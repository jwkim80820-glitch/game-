import { projectUV, surface } from './material.ts'
import { landscape, facility } from './coast.ts'
import { skyDome, groundDetail } from './atmosphere.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Parent = T.Object3D
export const V = T.Vector3
export function box(
  parent: Parent,
  c: number,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
) {
  const m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color: c, roughness: 0.78 }),
  )
  m.position.set(x, y, z)
  parent.add(m)
  m.castShadow = m.receiveShadow = true
  return m
}
export function tube(
  parent: Parent,
  c: number,
  r: number,
  h: number,
  x: number,
  y: number,
  z: number,
  n = 12,
) {
  const m = new T.Mesh(new T.CylinderGeometry(r, r, h, n), new T.MeshStandardMaterial({ color: c }))
  m.position.set(x, y, z)
  parent.add(m)
  m.castShadow = m.receiveShadow = true
  return m
}
export function beam(parent: Parent, c: number, r: number, a: number[], b: number[]) {
  const start = new V(...a),
    end = new V(...b),
    mid = start.clone().lerp(end, 0.5)
  const m = box(parent, c, r, start.distanceTo(end), r, mid.x, mid.y, mid.z)
  m.quaternion.setFromUnitVectors(new V(0, 1, 0), end.sub(start).normalize())
  return m
}
// Side of the square map tiles, in metres. Tiles outside the view are skipped by the renderer.
const TILE = 18
// Collapse the painted metal and concrete pieces into vertex-coloured batches: one mesh
// for a gun or body part, one per tile for a map.
export function batch(group: T.Group, gun = false) {
  const tiles = new Map<string, T.BufferGeometry[]>()
  const middle = new V()
  group.updateMatrixWorld()
  group.traverse((obj) => {
    if (!(obj instanceof T.Mesh) || obj.material.map) return
    const geo: T.BufferGeometry = obj.geometry.clone()
    // Shared corners keep boxes at 24 vertices instead of 36.
    if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i))
    geo.applyMatrix4(obj.matrixWorld)
    projectUV(geo, gun ? 0.137 : 2.45)
    const color = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
    const { r, g, b } = obj.material.color
    for (let i = 0; i < color.count; i++) color.setXYZ(i, r, g, b)
    geo.setAttribute('color', color)
    geo.computeBoundingBox()
    geo.boundingBox!.getCenter(middle)
    const key = gun ? '' : Math.floor(middle.x / TILE) + '/' + Math.floor(middle.z / TILE)
    if (!tiles.has(key)) tiles.set(key, [])
    tiles.get(key)!.push(geo)
    obj.geometry.dispose()
    obj.material.dispose()
  })
  group.clear()
  const map = surface(gun ? 'gun' : 'concrete')
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    roughness: gun ? 0.49 : 0.82,
    metalness: gun ? 0.36 : 0.04,
    bumpMap: map,
    bumpScale: gun ? 0.00023 : 0.014,
  })
  for (const pieces of tiles.values()) {
    const mesh = new T.Mesh(mergeGeometries(pieces), material)
    pieces.forEach((p) => p.dispose())
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
}
export function print(
  p: Parent,
  txt: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  angle = 0,
  col = '#ffffff',
) {
  const c = document.createElement('canvas')
  c.height = 180
  c.width = Math.min(1024, Math.round((180 * w) / h))
  const ctx = c.getContext('2d')!
  const map = new T.CanvasTexture(c)
  // Letters keep their own proportions; the sign is only as full as the words are long.
  const paint = () => {
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.fillStyle = col
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = "150px DoHyeon, 'Malgun Gothic', sans-serif"
    const size = Math.min(150, (150 * c.width * 0.94) / ctx.measureText(txt).width)
    ctx.font = size + "px DoHyeon, 'Malgun Gothic', sans-serif"
    ctx.fillText(txt, c.width / 2, c.height / 2 + size * 0.06)
    map.needsUpdate = true
  }
  paint()
  // Signs painted before the lettering font is ready are painted again.
  if (!document.fonts.check('20px DoHyeon', txt)) document.fonts.load('20px DoHyeon', txt).then(paint, () => {})
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  mesh.position.set(x, y, z)
  mesh.rotation.y = angle
  p.add(mesh)
  return mesh
}
const steel = 0x2e424d,
  dark = 0x182b34,
  orange = 0xfa5b22,
  yellow = 0xffbb32,
  milk = 0xede6d6
export function container(p: Parent, x: number, y: number, z: number, color: number, angle = 0) {
  const g = new T.Group()
  p.add(g)
  g.position.set(x, y, z)
  g.rotation.y = angle
  box(g, color, 6, 2.52, 2.42, 0, 1.27, 0)
  for (const s of [-1, 1]) {
    for (let i = -14; i <= 14; i++) box(g, color, 0.095, 2.38, 0.08, i * 0.196, 1.27, s * 1.22)
    for (let i = 0; i < 2; i++) box(g, color, 6.12, 0.12, 0.13, 0, 0.09 + i * 2.4, 1.22 * s)
    for (let j = -1; j <= 1; j++) box(g, dark, 0.04, 2.32, 0.04, s * 3.006, 1.27, j * 1.13)
    for (let j = -1; j <= 2; j++) {
      box(g, 0xb2bbba, 0.055, 2.38, 0.055, s * 3.04, 1.28, (j - 0.5) * 0.58)
      box(g, steel, 0.08, 0.08, 0.3, s * 3.055, 0.87, (j - 0.5) * 0.58)
    }
    for (const t of [-1, 1]) box(g, color, 0.14, 2.6, 0.14, 2.97 * t, 1.3, 1.2 * s)
  }
  box(g, milk, 0.42, 0.29, 0.02, 2.42, 1.94, 1.28)
  box(g, milk, 1.5, 0.3, 0.02, -1.8, 1.94, 1.28)
}
export function crane(p: Parent, x: number, z: number, angle: number) {
  const g = new T.Group()
  p.add(g)
  g.position.set(x, 0, z)
  g.rotation.y = angle
  for (let i = 0; i < 4; i++) {
    const face = new T.Group()
    g.add(face)
    face.rotation.y = (i * Math.PI) / 2
    box(face, yellow, 0.26, 20, 0.26, -1, 10, 1)
    for (let j = 0; j < 10; j++) {
      beam(face, yellow, 0.13, [-1, j * 2, 1], [1, 2 + j * 2, 1])
      box(face, yellow, 2, 0.12, 0.14, 0, 2 + j * 2, 1)
    }
  }
  box(g, steel, 4, 1, 3, 0, 19.5, 0)
  box(g, milk, 2.1, 2.2, 2, 1.9, 19.5, 0.2)
  box(g, dark, 2.2, 1.4, 2.1, 1.9, 19.7, 0.2)
  for (const s of [-0.75, 0.75]) {
    for (const y of [20, 21.5]) box(g, yellow, 31, 0.23, 0.21, 7.5, y, s)
    for (let j = 0; j < 31; j++) beam(g, yellow, 0.13, [j - 8, 20, s], [j - 7, 21.5, s])
    beam(g, orange, 0.32, [-2, 21, s], [0, 26, s])
    beam(g, orange, 0.32, [2, 21, s], [0, 26, s])
    for (const t of [22, 11, -7]) beam(g, dark, 0.08, [0, 26, s], [t, 21.5, s])
  }
  box(g, steel, 4, 2.4, 2, -6, 20.5, 0)
  for (const t of [15, 15.35]) box(g, dark, 0.045, 9, 0.045, t, 15.5, 0)
  box(g, orange, 0.65, 0.85, 0.6, 15.2, 11, 0)
}
function noiseMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#737986'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 35000; i++) {
    g.fillStyle = Math.random() < 0.5 ? '#1a1b2020' : '#ffffff30'
    g.fillRect(Math.random() * 512, Math.random() * 512, Math.random() * 3, Math.random() * 2)
  }
  g.strokeStyle = '#313f4850'
  g.lineWidth = 2
  g.strokeRect(0, 0, 512, 512)
  for (let i = 10; i < 512; i += 490) for (let j = 10; j < 512; j += 490) g.fillRect(i, j, 4, 4)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(14, 25)
  map.anisotropy = 8
  return map
}
export function yard(scene: T.Scene) {
  scene.background = new T.Color(0xc6e3f2)
  scene.fog = new T.FogExp2(0xc2dcf5, 0.0108)
  scene.add(skyDome(0xdcf0fa, 0x296ebd))
  const sun = new T.DirectionalLight(0xfff4e5, 3.2)
  sun.position.set(23, 33, 9)
  sun.target.position.set(0, 0, -8)
  scene.add(sun, sun.target, new T.HemisphereLight(0xcbe2ff, 0xd5c8ba, 1.43))
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 0.5, far: 95 })
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.00018
  const g = new T.Group()
  scene.add(g)
  const floor = box(scene, 0xffffff, 28, 0.2, 50, -3.9, -0.1, -10)
  floor.material.map = noiseMap()
  floor.material.bumpMap = floor.material.map
  floor.material.bumpScale = 0.018
  floor.castShadow = false
  groundDetail(scene, 3)
  // Rear berm, lookout tower, rooftop rails and a gantry crane.
  box(g, 0x7c909a, 35, 8, 2, 0, 4, -34)
  for (let x = -16; x <= 16; x += 4) {
    box(g, steel, 0.36, 9, 0.4, x, 4.5, -32.9)
    box(g, steel, 0.09, 1.35, 0.09, x, 9.6, -32.9)
  }
  for (let j = 0; j < 3; j++) box(g, steel, 33, 0.05, 0.05, 0, 9.3 + j * 0.44, -32.9)
  box(g, 0x425663, 32, 2.2, 0.15, 0, 4, -32.87)
  box(g, orange, 32, 0.18, 0.15, 0, 5.2, -32.83)
  print(scene, '5번 야적장', 2.4, 0.6, 0, 3.25, -32.73)
  print(scene, '7번 창고', 4.2, 1.16, -11.9, 6.33, -3.96, 0, '#edf3f1')
  print(scene, '화물 7', 3.8, 0.95, -12, 10.88, -7.3, 0, '#25333a')
  crane(g, 13, -43, 2.82)
  crane(g, -35, -14, -0.85)
  landscape(scene)
  facility(scene, g)
  print(scene, '사격장', 4.5, 1.05, 0, 4.77, -26.87, 0, '#263e50')
  for (const s of [-1]) {
    box(g, 0x859398, 1, 4, 52, 15 * s, 2, -8)
    box(g, 0x294557, 1.02, 1.5, 52, 15 * s, 0.75, -8)
    for (let j = 0; j < 11; j++) box(g, steel, 0.45, 4.25, 0.34, 14.45 * s, 2, -32 + j * 5)
    const z = -18
    box(g, 0xd0d2c9, 9, 10, 16, 19.4 * s, 5, z)
    for (let i = 0; i < 54; i++) box(g, 0xb9c2c0, 0.1, 6, 0.07, 14.9 * s, 7, z - 7.96 + i * 0.296)
    box(g, steel, 9.7, 0.42, 17, 19.3 * s, 10, z)
    box(g, orange, 0.22, 0.45, 16, 14.68 * s, 5.1, z)
    for (let i = 0; i < 6; i++) {
      box(g, dark, 0.18, 1.95, 2.32, 14.7 * s, 8.1, z - 6.5 + i * 2.6)
      box(g, 0x426e83, 0.2, 1.7, 2.1, 14.65 * s, 8.1, z - 6.5 + i * 2.6)
      box(g, steel, 0.24, 1.7, 0.09, 14.56 * s, 8.1, z - 6.5 + i * 2.6)
    }
    box(g, steel, 6.3, 6, 0.24, 19 * s, 5, z + 8.02)
    print(scene, s === 1 ? '1' : '2', 4.7, 4.4, 19 * s, 5, z + 8.17)
    for (let i = 0; i < 4; i++) {
      box(g, steel, 0.17, 8, 0.17, 13.65 * s, 4, 9 - i * 12)
      box(g, dark, 1.75, 0.66, 0.26, 13.65 * s, 8, 9 - i * 12)
      for (let j = -1; j <= 1; j++)
        box(g, 0xfffce0, 0.46, 0.44, 0.3, 13.65 * s + j * 0.54, 8, 9 - i * 12)
    }
    for (let j = 1; j < 2; j++) {
      container(g, s * 13.2, 0, -3 - j * 18, s === 1 ? 0x1574ac : orange, Math.PI / 2)
      container(g, s * 12.7, 2.6, -3 - j * 18, s === 1 ? orange : 0x268499, Math.PI / 2)
    }
    for (let j = 0; j < 3; j++) {
      container(g, 10.4 * s, j * 2.6, -29, j === 1 ? 0xf07132 : 0x22669e)
      container(g, 10.4 * s, j * 2.6, 14, 0x2f627d)
    }
    for (let j = 0; j < 6; j++) {
      const z = 5 - j * 6
      box(g, steel, 1.02, 0.85, 2.9, 10.65 * s, 0.43, z)
      for (let k = 0; k < 6; k++)
        box(g, yellow, 0.04, 0.7, 0.2, 10.12 * s, 0.43, z - 1.14 + k * 0.44).rotation.x = -0.4
    }
  }
  box(g, steel, 32, 5, 1, 0, 2.5, 16)
  box(g, steel, 25, 0.4, 5.8, 0, 5.2, 13.3)
  for (const x of [-6, -3, 0, 3, 6, 9]) {
    for (let j = 0; j < 13; j++) box(g, milk, 0.054, 0.01, 1.35, x + 0.01, 0.005, 9 - j * 3)
    box(g, steel, 0.17, 5.1, 0.17, x, 2.55, 12)
  }
  for (const z of [5, 0, -10, -20]) {
    box(g, yellow, 20, 0.014, 0.115, 0, 0.012, z)
    for (let j = -9; j <= 9; j++) box(g, yellow, 0.075, 0.012, 0.25, j, 0.012, z - 0.2)
    for (const s of [1]) {
      print(scene, 10 - z + 'm', 1.9, 0.84, s * 7.4, 0.026, z + 0.74).rotation.x = -Math.PI / 2
      box(g, dark, 1.65, 1.12, 0.24, 9.35 * s, 0.68, z)
      print(scene, 10 - z + 'm', 1.36, 0.67, 9.35 * s, 0.7, z + 0.13)
    }
  }
  container(g, -11, 0, 6, 0x176191, Math.PI / 2)
  for (const x of [-4.5]) {
    box(g, steel, 2.4, 0.98, 1, x, 0.49, 4)
    box(g, orange, 2.45, 0.1, 1.04, x, 0.97, 4)
    for (let j = 0; j < 9; j++) box(g, dark, 0.07, 0.88, 1.02, x - 1 + j * 0.25, 0.47, 4)
  }
  for (let i = 0; i < 3; i++) container(g, (i - 1) * 6.1, 0, -31, 0x2f505e)
  batch(g)
  return [floor, ...g.children]
}
