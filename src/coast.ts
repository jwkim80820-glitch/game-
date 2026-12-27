import * as T from 'three'
import { surface, projectUV } from './material.ts'
import { box, beam, tube } from './yard.ts'
const steel = 0x374652,
  metal = 0x737f87,
  yellow = 0xf1ae2a,
  slate = 0x79868f,
  light = 0xcbd1d0
function rand(x: number, z: number) {
  const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return n - Math.floor(n)
}
function noise(x: number, z: number) {
  const a = Math.floor(x),
    b = Math.floor(z),
    s = x - a,
    t = z - b
  const h = s * s * (3 - 2 * s),
    v = t * t * (3 - 2 * t)
  return T.MathUtils.lerp(
    T.MathUtils.lerp(rand(a, b), rand(a + 1, b), h),
    T.MathUtils.lerp(rand(a, b + 1), rand(a + 1, b + 1), h),
    v,
  )
}
// Ridge ring 0 (near) or 1 (far): distance from the map centre and ground height,
// for t from 0 at the inner edge to 1 at the outer edge.
const reach = (ring: number, angle: number, t: number) =>
  48 + ring * 54 + t * 58 + (noise(Math.cos(angle) * 5, Math.sin(angle) * 5) - 0.5) * 17
function altitude(ring: number, angle: number, t: number) {
  const seed = ring * 471,
    r = reach(ring, angle, t),
    x = r * Math.cos(angle),
    z = r * Math.sin(angle)
  let h = 0
  for (let j = 0; j < 6; j++) {
    const f = 2 ** j * 0.033
    h += ((1 - Math.abs(noise(x * f + seed, z * f) * 2 - 1)) * 12) / 1.8 ** j
  }
  const ridge = 1 - Math.abs(t * 2 - 1)
  return (
    -11 + ridge * (5 + ring * 17 + noise(x * 0.028 + seed, z * 0.028) * 18) + h * Math.min(0.76, t * 2.4)
  )
}
export function landscape(scene: T.Scene) {
  const water = new T.Mesh(
    new T.PlaneGeometry(290, 290),
    new T.ShaderMaterial({
      vertexShader:
        'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: `varying vec3 p;
    void main(){float a=sin(p.x*8.+p.z+sin(p.z*4.))+sin(22.*p.x+p.z*2.+sin(p.x*5.+p.z*.8));
    float f=clamp(length(cameraPosition-p)*.012,0.,1.);
    gl_FragColor=vec4(mix(vec3(.04,.17,.2),vec3(.38,.57,.66),f)+.024*a+.16*smoothstep(1.8,2.,a),1.);
    #include <colorspace_fragment>
    }`,
    }),
  )
  water.rotation.x = -Math.PI / 2
  water.position.y = -5
  water.renderOrder = 1
  scene.add(water)
  // Continuous, seeded ridges with exposed rock on steep faces.
  for (let ring = 0; ring < 2; ring++) {
    const geo = new T.PlaneGeometry(1, 1, 660, 88),
      pos = geo.attributes.position
    const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
    const seed = ring * 471
    for (let i = 0; i < pos.count; i++) {
      const angle = (pos.getX(i) + 0.5) * Math.PI * 2,
        t = pos.getY(i) + 0.5
      const r = reach(ring, angle, t)
      pos.setXYZ(i, r * Math.cos(angle), altitude(ring, angle, t), r * Math.sin(angle))
    }
    geo.computeVertexNormals()
    const normal = geo.attributes.normal
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i),
        s = Math.abs(normal.getY(i)),
        v = rand(i, seed)
      const c = new T.Color(y < 6 && s > 0.46 ? 0x345650 : 0x56616d)
      c.multiplyScalar(0.56 + v * 0.52)
      c.lerp(new T.Color(0xf6fbff), T.MathUtils.smoothstep(y * 0.022 + s * 0.7 + v * 0.25, 0.91, 1.13))
      colors.setXYZ(i, c.r, c.g, c.b)
    }
    geo.setAttribute('color', colors)
    projectUV(geo, 11)
    const map = surface('rock')
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      map,
    })
    // At the edge of a sliver triangle the GPU extrapolates the colour, even below zero,
    // which showed up as black specks along the ridges.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        'diffuseColor.rgb *= clamp(vColor, 0.03, 1.);',
      )
    }
    // The ring surrounds the player. Sectors share its vertices, and those behind are skipped.
    const index = geo.index!,
      sectors = 12,
      around = 660 / sectors
    for (let s = 0; s < sectors; s++) {
      const list: number[] = []
      for (let row = 0; row < 88; row++) {
        const from = (row * 660 + s * around) * 6
        for (let i = from; i < from + around * 6; i++) list.push(index.getX(i))
      }
      const part = new T.BufferGeometry()
      for (const name of ['position', 'normal', 'uv', 'color']) part.setAttribute(name, geo.attributes[name])
      part.setIndex(list)
      const bounds = new T.Box3(),
        v = new T.Vector3()
      for (const i of list) bounds.expandByPoint(v.fromBufferAttribute(pos, i))
      part.boundingBox = bounds
      part.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(part, material)
      mesh.renderOrder = 1
      scene.add(mesh)
    }
  }
  const tree = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 6),
    new T.MeshStandardMaterial({ color: 0x22443f }),
    2000,
  )
  const obj = new T.Object3D()
  for (let i = 0; i < tree.count; i++) {
    const angle = rand(i, 24) * Math.PI * 2,
      // Stand on the near slope, so no tree is buried up to its tip.
      t = 0.06 + rand(i, 27) * 0.24,
      r = reach(0, angle, t),
      height = 2 + rand(i, 1) * 4
    obj.position.set(Math.cos(angle) * r, altitude(0, angle, t) + height * 0.42, Math.sin(angle) * r)
    obj.scale.set(0.24 * height, height, 0.24 * height)
    obj.updateMatrix()
    tree.setMatrixAt(i, obj.matrix)
  }
  tree.renderOrder = 1
  scene.add(tree)
}
export function facility(scene: T.Scene, g: T.Group) {
  // Service building, recessed loading bay, catwalk, exposed pipes and storage tank.
  box(g, slate, 10, 8, 18, -13.6, 4, -13)
  box(g, light, 7, 4, 17, -10, 2, -13)
  box(g, 0x465968, 0.13, 1.05, 16.96, -6.47, 0.55, -13)
  box(g, 0x546777, 9.96, 1.23, 0.12, -13.6, 5, -4)
  for (let i = 0; i < 5; i++) {
    box(g, steel, 0.14, 0.68, 0.24, -14.6 + i * 1.39, 7.61, -3.9)
    box(g, steel, 0.1, 0.29, 1.24, -6.46, 2.85, -7.3 - i * 3.5)
  }
  box(g, steel, 10.3, 0.18, 1.2, -13.6, 8, -4)
  for (let j = 0; j < 3; j++) {
    tube(g, metal, 0.17, 5.2, -9.45 - j * 0.5, 2.6, -3.79)
    for (const y of [0.5, 2.45, 4.8]) tube(g, steel, 0.204, 0.17, -9.45 - j * 0.5, y, -3.79)
  }
  box(g, yellow, 0.8, 0.95, 0.46, -8.86, 1.95, -3.71)
  box(g, steel, 0.45, 0.08, 0.51, -8.86, 2.21, -3.71)
  box(g, steel, 7.2, 0.35, 17.4, -10, 4, -13)
  for (let j = 0; j < 12; j++) {
    box(g, metal, 0.08, 1.12, 0.08, -6.58, 4.66, -4.5 - j * 1.5)
  }
  for (let i = 0; i < 2; i++) box(g, yellow, 0.08, 0.07, 17.2, -6.55, 4.7 + i * 0.5, -13)
  for (let i = 0; i < 2; i++) {
    box(g, steel, 1.62, 1.07, 0.45, -12.64 + i * 1.75, 3.5, -3.78)
    for (let j = 0; j < 11; j++)
      box(g, metal, 1.47, 0.03, 0.12, -12.64 + i * 1.75, 3.08 + j * 0.084, -3.5)
  }
  for (let i = 0; i < 21; i++) {
    const y = 0.195 * (i + 1),
      z = 2.73 - i * 0.34
    box(g, steel, 1.95, 0.085, 0.32, -7.62, y, z)
    if (i % 4 === 0) for (const x of [-8.55, -6.7]) box(g, metal, 0.052, 1, 0.052, x, y + 0.5, z)
  }
  for (const x of [-8.55, -6.7]) {
    beam(g, steel, 0.17, [x, 0.03, 3], [x, 4, -3.84])
    for (let j = 0; j < 2; j++)
      beam(g, yellow, 0.063, [x, 0.62 + j * 0.45, 3], [x, 4.67 + j * 0.45, -3.84])
  }
  tube(g, 0xc4cbcb, 4.65, 8, -12, 9, -12, 48)
  for (let i = 0; i < 7; i++) tube(g, metal, 4.69, 0.095, -12, 6 + i * 1.15, -12, 48)
  tube(g, 0x314952, 4.71, 0.68, -12, 11.68, -12, 48)
  for (let i = 0; i < 30; i++) {
    const a = (i * Math.PI) / 15
    tube(g, steel, 0.043, 1.2, -12 + 4.54 * Math.sin(a), 13.56, -12 + 4.54 * Math.cos(a))
  }
  for (let i = 0; i < 2; i++) {
    const ring = new T.Mesh(
      new T.TorusGeometry(4.55, 0.046, 6, 60),
      new T.MeshStandardMaterial({ color: yellow }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(-12, 13.55 + i * 0.55, -12)
    g.add(ring)
  }
  for (let i = 0; i < 4; i++) {
    const c = i === 0 ? 0x337869 : metal
    tube(g, c, 0.136, 3.9, -6.29, 2, -5 - i * 0.48)
    for (let j = 0; j < 3; j++) tube(g, steel, 0.155, 0.1, -6.29, 1 + j, -5 - i * 0.48)
  }
  // Low wall and chain-link mesh at the water's edge.
  box(g, metal, 0.38, 0.28, 46, 10.1, 0.12, -8)
  for (let j = 0; j <= 23; j++) {
    box(g, steel, 0.083, 1.41, 0.083, 10.1, 0.695, 15 - j * 2)
    box(g, metal, 0.109, 0.08, 0.109, 10.1, 1.4, 15 - j * 2)
  }
  box(g, steel, 0.08, 0.08, 46, 10.1, 1.27, -8)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const ctx = cv.getContext('2d')!
  ctx.strokeStyle = '#27323a'
  ctx.lineWidth = 3
  ctx.moveTo(0, 0)
  ctx.lineTo(64, 64)
  ctx.moveTo(64, 0)
  ctx.lineTo(0, 64)
  ctx.stroke()
  const map = new T.CanvasTexture(cv)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(255, 6)
  map.anisotropy = 8
  const fence = new T.Mesh(
    new T.PlaneGeometry(46, 1.09),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide, transparent: true, depthWrite: false }),
  )
  fence.rotation.y = -Math.PI / 2
  fence.position.set(10.1, 0.75, -8)
  scene.add(fence)
  // Supply building with a shadowed aperture.
  for (const x of [-6.2, 6.2]) {
    box(g, light, 7.5, 6, 4, x, 3, -28.9)
    box(g, metal, 7.55, 1, 4.04, x, 0.52, -28.9)
    box(g, steel, 1.4, 1.36, 0.1, x, 2.7, -26.84)
    for (let j = 0; j < 9; j++) box(g, metal, 1.35, 0.047, 0.17, x, 2.12 + j * 0.143, -26.82)
  }
  box(g, light, 5, 2.35, 4, 0, 4.825, -28.9)
  box(g, steel, 20.35, 0.32, 4.58, 0, 6, -28.9)
  box(g, steel, 5.8, 0.17, 1.3, 0, 3.72, -26.4)
  box(g, 0xfff9d3, 2.6, 0.08, 0.23, 0, 3.58, -26.49)
  for (const x of [-2.42, 2.42]) {
    box(g, steel, 0.23, 3.6, 0.24, x, 1.8, -26.8)
    for (let i = 0; i < 4; i++) box(g, yellow, 0.25, 0.22, 0.26, x, 0.18 + i * 0.46, -26.78)
  }
}
