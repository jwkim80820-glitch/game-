import { Hub } from './hub.ts'
import { text, markup } from './dom.ts'
import { model, slot } from './rules.ts'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { yard, V } from './yard.ts'
import { layout, gunModel, target } from './models.ts'
import {
  bindings,
  defaults,
  preferences,
  keyName,
  RecordBook,
  damage,
  movement,
  modes,
  weapons,
  timeText,
  type Action,
} from './rules.ts'
import { ready, sound, stopReload } from './sound.ts'

const el = (s: string) => document.getElementById(s)!
const write = (id: string, s: string) => text(el(id), s)
const show = (id: string, on: boolean) => (el(id).hidden = !on)
const modal = el('modal') as HTMLDialogElement
let stored: unknown
try {
  stored = JSON.parse(localStorage.getItem('breakline-v1') || '{}')
} catch {}
const settings = preferences(stored)
const save = () => {
  try {
    localStorage.setItem('breakline-v1', JSON.stringify(settings))
    hub.sync()
  } catch {}
}
const keys = settings.keys,
  held = new Set<Action>()
const actions = Object.keys(bindings) as Action[]
const label = (k: Action) => keyName(keys[k])
const canvas = el('world') as HTMLCanvasElement
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
renderer.autoClear = false
const scene = new T.Scene(),
  view = new T.Scene(),
  camera = new T.PerspectiveCamera(70, 1, 0.04, 225)
const lens = new T.PerspectiveCamera(49, 1, 0.012, 6)
const light = new T.DirectionalLight(0xfff2da, 2.35)
light.position.set(-3, 5, -2)
const rim=new T.DirectionalLight(0xb6dfff,1.38)
rim.position.set(3,1,1)
view.add(rim)
view.add(light, new T.HemisphereLight(0xd9eeff, 0xaab8c5, 1.6))
const resize = () => {
  renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, [1,1.15,1.5][settings.quality]), [1,1.4,2][settings.quality], Math.max(1,3200 / innerWidth)))
  renderer.setSize(innerWidth, innerHeight, false)
  lens.aspect = camera.aspect = innerWidth / innerHeight
  lens.updateProjectionMatrix()
  camera.updateProjectionMatrix()
}
resize()
window.onresize = resize
const solids = yard(scene)
const guns: T.Group[] = []
function getGun(i: number) {
  return (guns[i] ??= gunModel(i))
}
function reflections() {
  const pmrem = new T.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  view.environment = pmrem.fromScene(room, 0.035).texture
  room.dispose()
  pmrem.dispose()
}
reflections()
// Render targets are not re-uploaded after a GPU reset, unlike ordinary textures.
canvas.addEventListener('webglcontextrestored', () => {
  reflections()
  renderer.shadowMap.needsUpdate = true
})
view.environmentIntensity = 0.94
const rig = new T.Group()
view.add(rig)
light.position.set(-.66,1.22,-.45)
light.target.position.set(0,0,-.17)
light.castShadow=true
light.shadow.mapSize.set(1024,1024)
Object.assign(light.shadow.camera,{left:-.61,right:.61,top:.61,bottom:-.61,near:.23,far:2.56})
light.shadow.normalBias=.00065
light.shadow.bias=-.00007
rig.add(light,light.target)
function drawWeapon(){
  renderer.clearDepth()
  renderer.shadowMap.needsUpdate=true
  renderer.render(view,lens)
}
const flash = new T.PointLight(0xff983d, 0, 0.98)
rig.add(flash)
const flare = new T.Mesh(new T.OctahedronGeometry(0.068), new T.MeshBasicMaterial({ color: 0xffe499 }))
rig.add(flare)
const shells = Array.from({ length: 9 }, () => {
  const mesh = new T.Mesh(
    new T.CylinderGeometry(0.007, 0.007, 0.036, 10),
    new T.MeshStandardMaterial({ color: 0xdfac52, metalness: 0.61, roughness: 0.31 }),
  )
  view.add(mesh)
  mesh.visible = false
  return { mesh, velocity: new V() }
})
const sparks = Array.from({ length: 9 }, () => {
  const mesh = new T.Mesh(new T.OctahedronGeometry(0.014), new T.MeshBasicMaterial({ color: 0xffc35b }))
  scene.add(mesh)
  mesh.visible = false
  return { mesh, velocity: new V() }
})
function scatter(point: T.Vector3) {
  for (const s of sparks) {
    s.mesh.position.copy(point)
    s.mesh.visible = true
    s.velocity.set(Math.random() * 5 - 2.5, Math.random() * 4, Math.random() * 2)
  }
}
const targets = layout.map((_, i) => target(scene, i))
const hitZones = targets.flatMap((t) => t.plates)
const radar = document.createElement('canvas')
radar.width = radar.height = 260
radar.id = 'radar'
el('hud').append(radar)
const ctx = radar.getContext('2d')!
function minimap() {
  ctx.clearRect(0, 0, 260, 260)
  ctx.save()
  ctx.translate(130, 130)
  ctx.rotate(yaw)
  ctx.scale(6.3, 6.3)
  ctx.translate(-player.x, -player.z)
  ctx.fillStyle = '#93a391'
  ctx.fillRect(-10, -31, 20, 46)
  ctx.fillStyle = '#2b3630'
  ctx.fillRect(-10, -23, 4, 26)
  ctx.fillRect(-5.7, 3.5, 2.4, 1)
  ctx.fillRect(-10, -31, 7.6, 4.2)
  ctx.fillRect(2.4, -31, 7.6, 4.2)
  for (const t of targets)
    if (t.hp > 0 && t.root.visible) {
      ctx.fillStyle = '#a93f22'
      ctx.beginPath()
      ctx.arc(t.root.position.x, t.z, 0.58, 0, 7)
      ctx.fill()
    }
  ctx.restore()
  ctx.fillStyle = '#f4b400'
  ctx.beginPath()
  ctx.moveTo(130, 117)
  ctx.lineTo(140, 140)
  ctx.lineTo(130, 136)
  ctx.lineTo(120, 140)
  ctx.fill()
}
let phase: 'lobby' | 'play' | 'pause' | 'result' = 'lobby'
let menuReady = false
let mode = 0,
  selected = 0,
  secondary = 1,
  id = 0,
  primary = 0,
  waiting: Action | undefined
let stats = new RecordBook(),
  ammo = weapons.map((w) => w.mag)
const player = new V(),
  velocity = new V()
let yaw = 0,
  pitch = 0,
  kick = 0,
  side = 0,
  reload = 0,
  draw = 0,
  cooldown = 0,
  chain = 0,
  lastShot = 0,
  aim = 0
let height = 0,
  walk = 0,
  eye = 1.64,
  clock = 0,
  impact = 0,
  feedback = 0,
  countIn = 0,
  sway = 0,
  moveSpread = 0
let active = 0,
  step = 0,
  pressed = false,
  locked = false,
  drag = false
const inChallenge = () => mode === 2
const row = (k: string, v: string | number) => '<div class="row">' + k + '<b>' + v + '</b></div>'
function open(title: string, html: string) {
  write('heading', title)
  el('content').innerHTML = html
  show('close', phase !== 'result')
  if (!modal.open) modal.showModal()
}
function showModes() {
  document.querySelectorAll('#modes button').forEach((b, i) => b.classList.toggle('active', mode === i))
  write(
    'tip',
    [
      '거리별 피해와 반동을 자유롭게 연습하세요.',
      '좌우로 움직이는 표적을 따라 조준하세요.',
      settings.best
        ? '최고 기록 ' + timeText(settings.best)
        : '표적 30개를 최대한 빠르게 쓰러뜨리세요.',
    ][mode],
  )
  const w = weapons[selected]
  el('weaponName').innerHTML = w.name + '<span>' + w.kind + '</span>'
  preview()
}
// The range menu shows the chosen gun in the player's hands.
function preview() {
  if (!menuReady || hub.visible) return
  guns.forEach((g) => rig.remove(g))
  rig.add(getGun(selected))
  const kind = model(selected)
  rig.position.set(0.1, kind === 1 ? -0.08 : -0.13, kind === 1 ? -0.4 : -0.5)
  rig.rotation.set(0.05, 0.42, -0.05)
  rig.visible = true
  flare.visible = false
  flash.intensity = 0
}
document.querySelectorAll<HTMLButtonElement>('#modes button').forEach(
  (b, i) =>
    (b.onclick = () => {
      mode = i
      showModes()
    }),
)
el('prev').onclick = () => {
  selected = (selected + 24) % 25
  if (selected === 3) selected = 2
  showModes()
}
el('next').onclick = () => {
  selected = (selected + 1) % 25
  if (selected === 3) selected = 4
  showModes()
}
showModes()
function controls() {
  open(
    '조작법과 키 변경',
    '<p>버튼을 누른 다음 원하는 키나 마우스 버튼을 입력하세요. Esc는 취소 또는 일시정지입니다.</p>' +
      actions
        .map((k) => row(bindings[k][0], '<button data-key="' + k + '">' + label(k) + '</button>'))
        .join('') +
      '<button id="defaults" class="secondary">기본 조작으로 복원</button>',
  )
  document.querySelectorAll<HTMLButtonElement>('[data-key]').forEach(
    (b) =>
      (b.onclick = () => {
        waiting = b.dataset.key as Action
        b.textContent = '입력 대기'
      }),
  )
  el('defaults').onclick = () => {
    Object.assign(keys, defaults())
    controls()
    save()
  }
}
function options() {
  const slider = (key: 'sensitivity' | 'volume' | 'fov', name: string, lo: number, hi: number) =>
    row(
      name,
      '<input type="range" id="' +
        key +
        '" min="' +
        lo +
        '" max="' +
        hi +
        '" value="' +
        settings[key] +
        '"> <output>' +
        settings[key] +
        '</output>',
    )
  const select = (k: 'quality' | 'cross', name: string, items: string[]) =>
    row(
      name,
      '<select id="set-' +
        k +
        '">' +
        items
          .map((v, i) => '<option ' + (i === settings[k] ? 'selected' : '') + '>' + v + '</option>')
          .join('') +
        '</select>',
    )
  open(
    '설정',
    slider('sensitivity', '마우스 감도', 10, 250) +
      slider('fov', '시야각', 55, 100) +
      slider('volume', '효과음', 0, 100) +
      select('quality', '화질', ['낮음', '보통', '높음']) +
      select('cross', '조준점', ['십자', '점', '숨김']) +
      '<button id="bind" class="secondary">조작법과 키 변경</button>',
  )
  for (const k of ['sensitivity', 'fov', 'volume'] as const) {
    const node = el(k) as HTMLInputElement
    node.oninput = () => {
      settings[k] = +node.value
      node.nextElementSibling!.textContent = node.value
      save()
      if (k === 'volume') ready(settings.volume)
    }
  }
  for (const k of ['cross', 'quality'] as const)
    el('set-' + k).onchange = () => {
      settings[k] = (el('set-' + k) as HTMLSelectElement).selectedIndex
      resize()
      save()
    }
  el('bind').onclick = controls
}
el('options').onclick = options
el('controls').onclick = controls
el('credits').onclick = () =>
  open(
    '만든 사람들',
    '<p>3D 렌더링은 Three.js(MIT)로 만들었습니다. 글꼴은 우아한형제들의 도현체와 한양정보통신의 Gothic A1(SIL OFL 1.1)입니다. 아래 효과음은 모두 CC0 1.0입니다.</p>' +
      '<p><a target="_blank" rel="noopener" href="https://opengameart.org/content/the-free-firearm-sound-library">The Free Firearm Sound Library</a><br>Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney</p>' +
      '<p><a target="_blank" rel="noopener" href="https://opengameart.org/content/gun-reload-sounds">Gun reload sounds</a><br>SpringySpringo</p>' +
      '<p><a target="_blank" rel="noopener" href="https://opengameart.org/content/fantozzis-footsteps-grasssand-stone">Footsteps</a><br>Fantozzi, qubodup</p>',
  )
function clear() {
  held.clear()
  pressed = drag = false
  show('board', false)
}
function close() {
  waiting = undefined
  if (phase === 'pause') pauseMenu()
  else if (phase === 'lobby') modal.close()
}
el('close').onclick = close
modal.oncancel = (e) => {
  e.preventDefault()
  if (waiting) {
    waiting = undefined
    controls()
  } else close()
}
function report() {
  return (
    row('훈련 시간', timeText(stats.elapsed)) +
    row('표적 처치', stats.kills) +
    row('명중률', stats.accuracy + '%') +
    row('명중 / 발사', stats.hits + ' / ' + stats.shots) +
    row('헤드샷', stats.heads)
  )
}
function pauseMenu() {
  open(
    '일시정지',
    report() +
      '<button id="resume" class="start">계속하기</button><button class="secondary" id="set">설정과 키 변경</button><button class="secondary" id="leave">훈련 종료</button>',
  )
  show('close', false)
  el('resume').onclick = resume
  el('set').onclick = options
  el('leave').onclick = lobby
}
function pause() {
  if (phase !== 'play') return
  phase = 'pause'
  clear()
  stopReload()
  document.exitPointerLock?.()
  pauseMenu()
}
function lobby() {
  sparks.forEach((p) => (p.mesh.visible = false))
  phase = 'lobby'
  modal.close()
  show('hud', false)
  show('lobby', true)
  showModes()
  clear()
  stopReload()
  targets.forEach((t) => {
    t.hp = 100
    t.root.visible = true
    t.root.position.x = t.x
    t.body.rotation.x = 0
    t.root.rotation.y = 0
  })
  marks.forEach((m) => (m.visible = false))
  renderer.shadowMap.needsUpdate = true
}
function resume() {
  modal.close()
  phase = 'play'
  locked = false
  ready(settings.volume)
  show('lobby', false)
  show('hud', true)
  write('mode', modes[mode])
  write('hint', label('swap') + ' 주무기 교체, Esc 메뉴')
  grab()
}
function grab() {
  try {
    canvas.requestPointerLock()?.catch(() => {
      locked = false
    })
  } catch {}
}
document.onpointerlockchange = () => {
  if (document.pointerLockElement === canvas) locked = true
  else if (locked) {
    locked = false
    pause()
  }
}
window.onblur = pause
function result() {
  phase = 'result'
  clear()
  document.exitPointerLock?.()
  const best = !settings.best || stats.elapsed < settings.best
  if (best) {
    settings.best = stats.elapsed
    save()
  }
  open(
    best ? '최고 기록 달성' : '도전 완료',
    report() +
      row('최고 기록', timeText(settings.best)) +
      '<button id="retry" class="start">다시 도전</button><button id="leave" class="secondary">훈련 종료</button>',
  )
  el('retry').onclick = start
  el('leave').onclick = lobby
}
function equip(n: number) {
  if (slot(n) === 0) primary = n
  if (slot(n) === 1) secondary = n
  id = n
  stopReload()
  reload = 0
  draw = 0.32
  chain = aim = 0
  pressed = false
  guns.forEach((g) => rig.remove(g))
  rig.add(getGun(n))
  flare.position.set(0, 0, -getGun(n).userData.muzzle)
  flash.position.copy(flare.position)
  sound(n === 3 ? 'empty' : 'draw', 0.48, n === 1 ? 1.23 : 0.95)
  write('weapon', weapons[id].name)
}
function resetTarget(t: (typeof targets)[number]) {
  t.hp = 100
  t.respawn = 0
  t.body.rotation.x = 0
  t.root.position.x = t.x
  t.root.visible = true
}
function start() {
  resume()
  clear()
  stats = new RecordBook()
  ammo = weapons.map((w) => w.mag)
  player.set(0, 1.64, 10)
  velocity.set(0, 0, 0)
  height = yaw = pitch = side = kick = cooldown = walk = feedback = impact = sway = 0
  eye = 1.64
  lastShot = -5
  for (const p of [...shells, ...sparks]) p.mesh.visible = false
  active = 0
  primary = 0
  secondary = 1
  equip(selected)
  countIn = inChallenge() ? 3 : 0
  targets.forEach((t, i) => {
    resetTarget(t)
    t.root.visible = !inChallenge() || i === active
  })
  marks.forEach((m) => (m.visible = false))
  renderer.shadowMap.needsUpdate = true
}
el('start').onclick = start
function handle(code: string, down: boolean) {
  if (waiting && down) {
    if (code === 'Escape') return
    const old = actions.find((a) => keys[a] === code)
    if (old) keys[old] = keys[waiting]
    keys[waiting] = code
    waiting = undefined
    save()
    controls()
    return
  }
  if (phase !== 'play') return
  if (code === 'Escape' && down) {
    pause()
    return
  }
  const a = actions.find((k) => keys[k] === code)
  if (!a) return
  if (!down) {
    held.delete(a)
    if (a === 'stats') show('board', false)
    return
  }
  if (held.has(a)) return
  held.add(a)
  if (a === 'fire') pressed = true
  if (a === 'primary') equip(primary)
  if (a === 'pistol') equip(secondary)
  if (a === 'knife') equip(3)
  if (a === 'swap') equip(primary === 0 ? 2 : 0)
  const slots = [primary, secondary, 3]
  if (a === 'prev' || a === 'next') equip(slots[(slots.indexOf(id) + (a === 'next' ? 1 : 2)) % 3])
  if (a === 'reset') start()
  if (a === 'reload' && ammo[id] < weapons[id].mag && !reload && !draw) {
    reload = weapons[id].reload
    sound(model(id) === 1 ? 'reload-p' : 'reload-r', 0.64, 1, reload)
  }
}
window.addEventListener('keydown', (e) => {
  if (phase === 'play' || waiting) {
    if (e.code !== 'Escape') e.preventDefault()
    if (!e.repeat) handle(e.code, true)
  }
})
window.addEventListener('keyup', (e) => handle(e.code, false))
window.addEventListener('mousedown', (e) => {
  if (phase === 'play' || waiting) {
    e.preventDefault()
    drag = true
    if (phase === 'play' && !locked) grab()
    handle('Mouse' + e.button, true)
  }
})
window.onmouseup = (e) => {
  drag = false
  handle('Mouse' + e.button, false)
}
window.oncontextmenu = (e) => {
  if (phase === 'play' || waiting) e.preventDefault()
}
window.addEventListener(
  'wheel',
  (e) => {
    if (phase !== 'play' && !waiting) return
    e.preventDefault()
    const k = e.deltaY < 0 ? 'WheelUp' : 'WheelDown'
    handle(k, true)
    handle(k, false)
  },
  { passive: false },
)
window.onmousemove = (e) => {
  if (phase !== 'play' || (!locked && !drag)) return
  const f = (0.000019 * settings.sensitivity * camera.fov) / settings.fov
  yaw -= e.movementX * f
  pitch = T.MathUtils.clamp(pitch - e.movementY * f, -1.48, 1.48)
  sway = T.MathUtils.clamp(sway + e.movementX * 0.00027, -0.026, 0.026)
}

const marks = Array.from({ length: 65 }, () => {
  const m = new T.Mesh(
    new T.CircleGeometry(0.034, 10),
    new T.MeshBasicMaterial({ color: 0x14202b, side: T.DoubleSide }),
  )
  scene.add(m)
  m.visible = false
  return m
})
let mark = 0
const ray = new T.Raycaster()

function shoot() {
  const w = weapons[id]
  if (!ammo[id] && id !== 3) {
    sound('empty', 0.52)
    cooldown = 0.28
    return
  }
  if (id !== 3) {
    ammo[id]--
    const shell = shells[stats.shots % shells.length]
    shell.mesh.visible = true
    shell.mesh.position.copy(rig.position).add(new V(0.047, 0.09, -0.11))
    shell.velocity.set(1.22, 0.93 + Math.random() * 0.5, -0.25)
  }
  sound(id === 3 ? 'draw' : w.sound, id === 3 ? 0.24 : 0.96, id === 2 ? 0.86 : id === 3 ? 1.6 : 1)
  cooldown = 60 / w.rpm
  stats.shots++
  if (clock - lastShot > 0.3) chain = 0
  const spread =
    (moveSpread * w.spread +
      (model(id) === 2 ? (1 - aim) * 0.032 : id === 3 ? 0 : 0.00054) +
      Math.min(chain, 8) * 0.00053) *
    (1 - aim * 0.37)
  const a = Math.random() * Math.PI * 2,
    r = spread * Math.sqrt(Math.random())
  const dir = new V(Math.cos(a) * r, Math.sin(a) * r, -1).normalize().applyQuaternion(camera.quaternion)
  ray.set(camera.position, dir)
  const hit = ray.intersectObjects(hitZones, false).find((h) => {
    const t = targets.find((t) => t.plates.includes(h.object as T.Mesh))!
    return t.root.visible && t.hp > 0
  })
  const wall = ray.intersectObjects(solids, false)[0]
  const stop = wall?.distance ?? Infinity
  if (hit && hit.distance < stop && (id !== 3 || hit.distance <= 2.1)) {
    const t = targets.find((t) => t.plates.includes(hit.object as T.Mesh))!
    const zone = hit.object.userData.zone,
      power =
        damage(id, zone, hit.distance) *
        Math.max(1, Math.round(w.pellets * Math.min(1, 7 / hit.distance)))
    scatter(hit.point)
    t.hp -= power
    stats.hit(zone, t.hp <= 0)
    impact = 0.15
    feedback = 0.78
    write(
      'feedback',
      ['머리', '몸통', '다리'][zone] + ' ' + power + ', ' + Math.round(hit.distance) + 'm',
    )
    el('feedback').className = t.hp <= 0 ? 'down' : ''
    if (t.hp <= 0) {
      t.respawn = 1.65
      if (inChallenge()) {
        if (stats.kills === 30) result()
        else {
          t.root.visible = false
          active = (active + 1 + Math.floor(Math.random() * (targets.length - 1))) % targets.length
          resetTarget(targets[active])
        }
      }
    }
  } else if (id !== 3) {
    const h = wall
    if (h && h.face) {
      const m = marks[mark++ % marks.length]
      m.visible = true
      m.position.copy(h.point).addScaledVector(dir, -0.014)
      m.quaternion.setFromUnitVectors(
        new V(0, 0, 1),
        h.face.normal.clone().transformDirection(h.object.matrixWorld),
      )
    }
  }
  lastShot = clock
  kick += w.kick * (1 - aim * 0.27) * (held.has('low') ? 0.78 : 1)
  side += w.pattern[chain % w.pattern.length] * w.kick
  chain++
}
function move(dt: number) {
  const low = held.has('low'),
    slow = held.has('slow'),
    m = movement(low, slow)
  const x = +held.has('right') - +held.has('left'),
    z = +held.has('back') - +held.has('forward')
  const v = new V(x, 0, z)
    .normalize()
    .applyAxisAngle(new V(0, 1, 0), yaw)
    .multiplyScalar(m.speed * weapons[id].speed * (1 - aim * 0.42))
  velocity.lerp(v, 1 - Math.exp(-dt * 22))
  const ox = player.x,
    oz = player.z
  function valid(x: number, z: number) {
    if (x > -6.02 && x < -2.98 && z > 3.18 && z < 4.82) return false
    if (x < -6 && z < 3.2) {
      if (x < -6.98 && x > -8.21) return z > -20.85
      return false
    }
    if (x > 8.17 && [5, 0, -10, -20].some((v) => Math.abs(z - v) < 0.49)) return false
    return !targets.some((t) => t.root.visible && Math.hypot(t.root.position.x - x, t.z - z) < 0.8)
  }
  const nx = T.MathUtils.clamp(player.x + velocity.x * dt, -8.08, 9.56)
  const nz = T.MathUtils.clamp(player.z + velocity.z * dt, inChallenge() ? 0.4 : -25.82, 11.55)
  if (valid(nx, oz)) player.x = nx
  if (valid(player.x, nz)) player.z = nz
  const dist = Math.hypot(player.x - ox, player.z - oz),
    speed = dist / dt
  walk += dist * (low ? 3.1 : 2.04)
  step += dist
  if (step > (low ? 1.01 : 1.54)) {
    step = 0
    if (m.volume)
      sound(
        'Fantozzi-Stone' + (Math.cos(walk) > 0 ? 'R' : 'L') + (1 + Math.floor(Math.random() * 3)),
        m.volume,
        low ? 0.89 : 1,
      )
  }
  moveSpread = Math.min(1, speed / 5.4) * (slow ? 0.35 : low ? 0.58 : 1)
  eye = T.MathUtils.damp(eye, low ? 1.04 : 1.64, 16, dt)
  const rise = player.x < -6.9 ? T.MathUtils.clamp((3.04 - player.z) * 0.58, 0, 4.18) : 0
  height = T.MathUtils.damp(height, rise, 22, dt)
  player.y = height + eye + Math.sin(walk * 2) * 0.016 * moveSpread
  write('stance', speed < 0.06 ? (low ? '앉기' : '정지') : m.label)
  write('speed', speed.toFixed(1) + ' m/s')
}
function training(dt: number) {
  clock += dt
  stats.elapsed += Math.max(0, dt - countIn)
  countIn = Math.max(0, countIn - dt)
  cooldown = Math.max(0, cooldown - dt)
  draw = Math.max(0, draw - dt)
  if (reload) {
    reload = Math.max(0, reload - dt)
    if (!reload) ammo[id] = weapons[id].mag
  }
  feedback -= dt
  impact -= dt
  const w = weapons[id]
  aim = T.MathUtils.damp(aim, held.has('aim') && !reload && !draw && id !== 3 ? 1 : 0, 22, dt)
  kick = T.MathUtils.damp(kick, 0, clock - lastShot > 0.15 ? 13 : 3, dt)
  side = T.MathUtils.damp(side, 0, 5, dt)
  sway = T.MathUtils.damp(sway, 0, 11, dt)
  if (!countIn) move(dt)
  else {
    write('stance', '준비')
    write('speed', '0.0 m/s')
  }
  camera.position.copy(player)
  camera.rotation.set(pitch + kick, yaw + side, 0, 'YXZ')
  camera.fov = settings.fov / (1 + (w.zoom - 1) * aim)
  camera.updateProjectionMatrix()
  targets.forEach((t, i) => {
    if (!t.root.visible) return
    if (t.hp <= 0) {
      t.respawn -= dt
      t.body.rotation.x = -Math.min(1, (1.65 - t.respawn) * 4) * 1.55
      if (t.respawn <= 0) resetTarget(t)
    }
    if (mode === 1) {
      const x = t.x + Math.sin(clock * (1.3 + 0.09 * i) + i) * (t.x < 0 ? 1 : 1.34)
      if (Math.hypot(player.x - x, player.z - t.z) > 0.83) t.root.position.x = x
    }
    t.root.rotation.y = Math.atan2(player.x - t.root.position.x, player.z - t.z)
    t.root.updateMatrixWorld()
  })
  if (!countIn && !draw && !cooldown && !reload && (pressed || (held.has('fire') && w.auto))) shoot()
  pressed = false
  animate(dt)
}
function animate(dt: number) {
  const w = weapons[id],
    kind = model(id)
  const age = clock - lastShot,
    shot = Math.exp(-age * 14)
  for (const s of sparks)
    if (s.mesh.visible) {
      s.mesh.position.addScaledVector(s.velocity, dt)
      s.velocity.y -= dt * 15
      s.mesh.scale.setScalar(Math.max(0, 1.4 - age * 7))
      if (age > 0.2) s.mesh.visible = false
    }
  for (const s of shells)
    if (s.mesh.visible) {
      s.mesh.position.addScaledVector(s.velocity, dt)
      s.velocity.y -= dt * 6
      s.mesh.rotation.x += dt * 13
      s.mesh.rotation.z += dt * 21
      if (s.mesh.position.y < -0.6) s.mesh.visible = false
    }
  const swing = id === 3 && age < 0.36 ? Math.sin((age / 0.36) * Math.PI) : 0
  const loading = reload ? Math.sin((reload / w.reload) * Math.PI) : 0
  const optic = kind===2 || getGun(id).userData.scope
  const zoom = optic ? 0 : aim
  const hipX = kind === 1 ? .122 : .191,
    hipY = kind === 1 ? -.087 : kind === 2 ? -.186 : -.154
  const weapon=getGun(id)
  const sight = -weapon.userData.line - .002
  const mag=weapon.getObjectByName('mag'),bolt=weapon.getObjectByName('bolt')
  if(mag)mag.position.y=(id===13?.093:-.19)*Math.pow(loading,4)
  const hand=weapon.getObjectByName('support')
  if(hand){
    if(hand.userData.y===undefined) hand.userData.y=hand.position.y
    hand.position.y=hand.userData.y-.29*loading*loading
  }
  if(bolt)bolt.position.z=id===7?0:id===14?.087*Math.sin(Math.min(1,age*2)*Math.PI):.029*shot
  const bob = moveSpread * (1 - zoom)
  rig.position.set(
    T.MathUtils.lerp(hipX, 0, zoom) + Math.sin(walk) * 0.016 * bob - sway * 0.42 - swing * 0.33,
    T.MathUtils.lerp(hipY, sight, zoom) +
      Math.cos(walk * 2) * 0.009 * bob -
      draw * 0.95 -
      loading * 0.056 +
      swing * 0.06,
    (kind === 1 ? -.343 : kind === 2 ? -.46 : -.407) + shot * 0.031 + loading * 0.038 - swing * 0.25,
  )
  rig.rotation.set(
    (kind === 1 ? 0.056 : 0.047) * (1 - zoom) + shot * 0.068 - loading * 0.27 - draw * 0.9,
    (.213 + sway) * (1 - zoom) + swing * 0.46,
    -.071*(1-zoom) -loading * 0.66 - sway - swing * 0.94,
  )
  flare.visible = age < 0.044 && id !== 3
  flare.scale.set(1, 0.75, 1.9)
  flare.rotation.z = clock * 96
  flash.intensity = flare.visible ? 0.48 : 0
  const scoped = optic && aim > 0.72
  rig.visible = !scoped
  show('scope', scoped)
  show('cross', settings.cross !== 2 && !scoped)
  el('cross').className = settings.cross === 0 && zoom < .94 ? 'plus' : ''
  el('hit').style.opacity = impact > 0 ? '1' : '0'
  show('feedback', feedback > 0)
  if (hub.inGame) return
  write(
    'info',
    countIn
      ? String(Math.ceil(countIn))
      : reload
        ? '재장전 ' + reload.toFixed(1) + '초'
        : !ammo[id] && id !== 3
          ? label('reload') + ' 재장전'
          : !locked
            ? '마우스를 누른 채 시점 이동'
            : '',
  )
  const ammoText = id === 3 ? '—' : ammo[id] + ' <span>/ ∞</span>'
  markup(el('ammo'), ammoText)
  markup(
    el('stats'),
    '처치 <b>' +
    stats.kills +
    (inChallenge() ? ' / 30' : '') +
    '</b> 명중률 <b>' +
    stats.accuracy +
    '%</b> ' +
    timeText(stats.elapsed).slice(0, inChallenge() ? 8 : 5),
  )
  show('board', held.has('stats'))
  if (held.has('stats')) markup(el('board'), report())
  if (clock - mapped > 0.049 || clock < mapped) {
    mapped = clock
    minimap()
  }
}
let mapped = 0
let prev = performance.now(),
  lastRender = -100
function frame(now: number) {
  requestAnimationFrame(frame)
  const play = phase === 'play' || hub.inGame
  const still = !play || (hub.inGame && (hub.page === 'pause' || hub.page === 'over'))
  if (still && now - lastRender < 50) return
  lastRender = now
  const dt = Math.max(0.0001, Math.min(0.1, (now - prev) * 0.001))
  prev = now
  if (hub.visible) {
    const area = hub.update(now, dt)
    renderer.clear()
    renderer.render(area, camera)
    if (hub.inGame && hub.my) {
      const p = hub.my
      if (p.gun !== id || !rig.children.includes(guns[id])) equip(p.gun)
      clock += dt
      draw = Math.max(0, draw - dt)
      reload = Math.max(0, p.reload)
      aim = hub.aim
      moveSpread = hub.speed
      walk += moveSpread * dt * 10
      impact -= dt
      feedback -= dt
      sway = 0
      if (hub.shot) {
        const shell = shells[Math.floor(clock * 10) % shells.length]
        shell.mesh.visible = id !== 3
        shell.mesh.position.copy(rig.position).add(new V(0.047, 0.09, -0.11))
        shell.velocity.set(1.22, 0.93 + Math.random() * 0.5, -0.25)
        lastShot = clock
        hub.shot = false

      }
      if (hub.hit) {
        impact = 0.16
        feedback = 0.65
        write('feedback', hub.hit)
        el('feedback').className = hub.hit === '처치' ? 'down' : ''
        hub.hit = ''
      }
      animate(dt)
      if (p.hp > 0) {
        drawWeapon()
      }
    }
    return
  }
  if (play) training(dt)
  if (phase === 'lobby') {
    camera.position.set(-1.85 + Math.sin(now * 0.00018) * 0.13, 1.49, 1.48)
    camera.rotation.set(-0.04, 0.01, 0, 'YXZ')
    camera.fov = 55
    camera.updateProjectionMatrix()
  }
  renderer.clear()
  renderer.render(scene, camera)
  drawWeapon()
}
const hub = new Hub(
  camera,
  renderer,
  settings,
  () => {
    modal.close()
    show('lobby', false)
    show('hud', false)
    clear()
  },
  (i?: number) => {
    if (i !== undefined) selected = i
    lobby()
  },
  options,
  controls,
  save,
)
menuReady = true
el('backHub').onclick = () => hub.home()
if (location.hash === '#range') {
  hub.visible = false
  lobby()
  show('hub', false)
}
requestAnimationFrame(frame)
