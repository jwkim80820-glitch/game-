import * as T from 'three'

// Shared surface maps, made locally so the range also works from a file URL.
const cache = new Map<string, T.CanvasTexture>()
export function surface(kind: 'wood' | 'gun' | 'concrete' | 'rock') {
  const existing = cache.get(kind)
  if (existing) return existing
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  const data = g.createImageData(512, 512)
  let seed = 32
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const values = new Float32Array(512 * 512)
  for (let size = 4; size <= 512; size *= 2) {
    const layer = Float32Array.from({ length: size * size }, () => random() - 0.5)
    const sample = (a: number, b: number) => layer[(a % size) + size * (b % size)]
    for (let i = 0; i < values.length; i++) {
      const x = ((i % 512) * size) / 512,
        y = (Math.floor(i / 512) * size) / 512,
        a = Math.floor(x),
        b = Math.floor(y)
      const p = T.MathUtils.lerp(sample(a, b), sample(a + 1, b), x - a)
      const q = T.MathUtils.lerp(sample(a, b + 1), sample(a + 1, b + 1), x - a)
      values[i] += T.MathUtils.lerp(p, q, y - b) * (kind === 'rock' ? 39 : kind === 'gun' ? 7 : 15)
    }
  }
  for (let i = 0; i < values.length; i++) {
    const x=i%512,y=i>>9
    const grain=y*.56+Math.sin(.036*y+Math.sin(.01227*x))*4.7+Math.sin(.02454*x+y*.026)*1.3
    const v = kind==='wood'? 194+Math.sin(grain)*13+Math.sin(grain*2.32)*10+Math.sin(grain*.27)*23+random()*16+values[i]*.29 : 215 + values[i] + random() * 36
    data.data.set([v, v, v, 255], 4 * i)
  }
  g.putImageData(data, 0, 0)
  if (kind === 'gun') {
    for (let i = 0; i < 1100; i++) {
      const x = random() * 512,
        y = random() * 512
      g.strokeStyle = random() > 0.55 ? '#ffffffbb' : '#0a141b48'
      g.lineWidth = random()
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + random() * 27, y - random() * 12)
      g.stroke()
    }
  } else if (kind === 'concrete') {
    g.strokeStyle = '#030a1f62'
    g.lineWidth = 2
    g.strokeRect(0, 0, 512, 512)
    g.strokeStyle = '#ffffff60'
    g.strokeRect(2, 2, 508, 508)
    for (const x of [33, 479])
      for (const y of [30, 482]) {
        g.fillStyle = '#21272866'
        g.beginPath()
        g.arc(x, y, 3.4, 0, 7)
        g.fill()
      }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = '#1117220b'
      g.fillRect(random() * 512, random() * 512, 1 + random() * 4, random() * 128)
    }
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  cache.set(kind, tex)
  return tex
}
export function projectUV(geo: T.BufferGeometry, size: number) {
  const { position: p, normal: n, uv } = geo.attributes
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (Math.abs(n.getY(i)) > 0.68) uv.setXY(i, x / size, z / size)
    else if (Math.abs(n.getX(i)) > 0.68) uv.setXY(i, z / size, y / size)
    else uv.setXY(i, x / size, y / size)
  }
}
