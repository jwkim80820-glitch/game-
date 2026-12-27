import {replica} from './arsenal.ts'
import {hands} from './gloves.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {box,tube,V} from './yard.ts'
const black=0x141c23,edge=0x536271
export function gunModel(index:number){
 const weapon=replica(index)
 weapon.add(hands(index))
 weapon.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  // A material drawn by both the hand view and the map is re-evaluated twice a frame.
  o.material=o.material.clone()
  if(!o.material.transparent)o.castShadow=o.receiveShadow=true
 })
 return weapon
}
export const layout = [
  [0, -4],
  [-4.35, -1],
  [5.1, -1],
  [-2.2, -8],
  [2.3, -8],
  [-4.5, -14],
  [7, -14],
  [0.95, -23],
  [-2.5, -25],
  [4.8, -25],
]
// Bakes flat-coloured pieces into a single mesh, so each target costs far fewer draw calls.
function weld(parts: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]) {
  const pieces = parts.map((part) => {
    part.updateMatrix()
    const geo = part.geometry.toNonIndexed().applyMatrix4(part.matrix)
    const { r, g, b } = part.material.color
    const count = geo.attributes.position.count
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) colors.setXYZ(i, r, g, b)
    geo.setAttribute('color', colors)
    part.geometry.dispose()
    part.material.dispose()
    part.removeFromParent()
    return geo
  })
  const mesh = new T.Mesh(
    mergeGeometries(pieces),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  )
  mesh.receiveShadow = true
  return mesh
}
let painted: T.Mesh[] | undefined
export function target(scene: T.Scene, index: number) {
  const root = new T.Group(),
    body = new T.Group()
  scene.add(root)
  root.add(body)
  box(root, black, 1.03, 0.115, 0.48, 0, 0.059, 0)
  for (const x of [-0.36, 0.36]) box(root, edge, 0.18, 0.15, 0.54, x, 0.085, 0)
  const plates: T.Mesh[] = []
  function panel(w: number, h: number, cut: number, y: number, zone: number) {
    const shape = new T.Shape()
    const x = w / 2,
      a = h / 2
    shape.moveTo(-x, -a + cut)
    shape.lineTo(-x, a - cut)
    shape.lineTo(-x + cut, a)
    shape.lineTo(x - cut, a)
    shape.lineTo(x, a - cut)
    shape.lineTo(x, -a + cut)
    shape.lineTo(x - cut, -a)
    shape.lineTo(-x + cut, -a)
    shape.closePath()
    const mesh = new T.Mesh(
      new T.ExtrudeGeometry(shape, { depth: 0.085, bevelEnabled: false }),
      new T.MeshStandardMaterial({ color: zone === 0 ? 0xff4a25 : 0x202f40 }),
    )
    mesh.userData.zone = zone
    mesh.position.set(0, y, 0)
    body.add(mesh)
    mesh.castShadow = false
    plates.push(mesh)
    const points = shape.getPoints().map((v) => new V(v.x * 0.9, v.y * 0.92, 0.086))
    mesh.add(
      new T.LineLoop(
        new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({ color: 0xe5f1ec }),
      ),
    )
  }
  panel(0.345, 0.366, 0.065, 1.64, 0)
  panel(0.748, 0.77, 0.13, 1.073, 1)
  panel(0.49, 0.55, 0.06, 0.412, 2)
  for (let j = 0; j < 4; j++)
    tube(
      body,
      [0xff4824, 0xfdf1de, 0xf23816, 0xfffcdf][j],
      [0.254, 0.189, 0.172, 0.057][j],
      0.006,
      0,
      1.11,
      0.09 + j * 0.006,
      40,
    ).rotation.x = Math.PI / 2
  box(body, black, 0.115, 0.024, 0.01, 0, 1.64, 0.089)
  box(body, black, 0.024, 0.115, 0.01, 0, 1.64, 0.089)
  for (let j = 0; j < 3; j++)
    box(body, 0xf45830, 0.07, 0.09, 0.015, -0.109 + j * 0.11, 0.41, 0.09).rotation.z = -0.31
  const solid = (group: T.Group) =>
    group.children.filter(
      (o): o is T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> =>
        o instanceof T.Mesh && !plates.includes(o),
    )
  const base = solid(root),
    detail = solid(body)
  if (!painted) painted = [weld(base), weld(detail)]
  else for (const part of [...base, ...detail]) part.removeFromParent()
  root.add(painted[0].clone())
  body.add(painted[1].clone())
  root.traverse((o) => (o.castShadow = false))
  const shadow = new T.Mesh(
    new T.PlaneGeometry(0.7, 1.35),
    new T.MeshBasicMaterial({ color: 0x071730, transparent: true, opacity: 0.34, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.rotation.z = -0.72
  shadow.position.set(-0.39, 0.025, -0.44)
  root.add(shadow)
  const [x, z] = layout[index]
  root.position.set(x, 0, z)
  return { root, body, plates, hp: 100, respawn: 0, x, z }
}
