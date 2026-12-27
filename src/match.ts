import { weapons, slot, damage, movement, model } from './rules.ts'
import { sites, dist, move, barrier, waypoint, type Point } from './maps.ts'
export const standard = {
  map: 0,
  mode: 0,
  bots: 7,
  difficulty: 1,
  target: 8,
  money: 800,
  friendly: false,
}
export type Config = typeof standard
export const neutral = () => ({
  x: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  low: false,
  slow: false,
  fire: false,
  aim: false,
  use: false,
  seq: 0,
})
export type Input = ReturnType<typeof neutral>
export function predict(map: number, p: Point, k: Input, id: number, dt: number) {
  const r =
    (movement(k.low, k.slow).speed * weapons[id].speed * (k.aim ? 0.58 : 1) * dt) /
    Math.max(1, Math.hypot(k.x, k.z))
  const c = Math.cos(k.yaw),
    s = Math.sin(k.yaw)
  move(map, p, (k.x * c + k.z * s) * r, (k.z * c - k.x * s) * r)
}
const inventory = () => [-1, 1, 3]
export class Soldier {
  x = 0
  z = 0
  hp = 100
  ap = 0
  money = 0
  k = 0
  d = 0
  a = 0
  heads = 0
  ping = 0
  team = 0
  guns = inventory()
  ammo = weapons.map((w) => w.mag)
  // Deathmatch weapons to restore on respawn: primary, pistol.
  kit = [0, 1]
  held = 1
  input = neutral()
  fired = false
  cool = 0
  reload = 0
  chain = 0
  last = -1
  respawn = 0
  action = 0
  step = 0
  contributors = new Set<number>()
  seen = -1
  react = 0
  dest = { x: 0, z: 0 }
  think = 0
  history: { x: number; z: number; low: boolean; time: number }[] = []
  refunds: { guns: number[]; ap: number; money: number; held: number }[] = []
  id: number
  name: string
  bot: boolean
  constructor(id: number, name: string, bot = false) {
    this.id = id
    this.name = name
    this.bot = bot
    this.team = id % 2
  }
  get gun() {
    return this.guns[this.held]
  }
}
type Drop = Point & { gun: number; ammo: number }
export type Event = { kind: string; id: number; value: number; extra: number }
export class Match {
  config: Config
  players: Soldier[] = []
  phase = 'buy'
  time = 30
  elapsed = 0
  round = 1
  score = [0, 0]
  loss = [0, 0]
  attack = 0
  winner = -1
  message = ''
  site = -1
  half = 0
  defuser = -1
  events: Event[] = []
  drops: Drop[] = []
  constructor(config: Config, fill = true) {
    this.config = config
    if (fill) {
      this.join('PLAYER')
      for (let i = 0; i < config.bots; i++)
        this.join(['코멧', '제트기류', '바람', '모래', '노을', '가람', '별빛'][i], true)
      this.begin()
    }
  }
  join(name: string, bot = false, team = -1) {
    const id = Array.from({ length: 8 }, (_, i) => i).find((i) => !this.players.some((p) => p.id === i))!
    const p = new Soldier(id, name, bot)
    const a = this.players.filter((l) => !l.team).length
    p.team = team >= 0 ? team : +(a > this.players.length - a)
    this.players.push(p)
    this.spawn(p, true)
    return p
  }
  spawn(p: Soldier, reset: boolean) {
    const { mode, money } = this.config
    const atk = p.team === this.attack
    const index = this.players.filter((q) => q.team === p.team).indexOf(p)
    p.x = [-6, 6, -11, 11][index] ?? 0
    p.z = atk ? 42 : -42
    if (mode === 2) {
      const points = [
        [-6, 42],
        [6, -42],
        [22, 0],
        [-23, 0],
        [-18, 41],
        [18, -41],
        [22, 33],
        [-22, -33],
      ]
      const others = this.players.filter((q) => q !== p && q.hp > 0)
      const room = (a: number[]) => Math.min(...others.map((q) => dist(q, { x: a[0], z: a[1] })))
      const a =
        this.elapsed && others.length
          ? points.reduce((best, v) => (room(v) > room(best) ? v : best))
          : points[p.id]
      p.x = a[0]
      p.z = a[1]
    }
    p.input = neutral()
    p.input.yaw = p.z > 0 ? 0 : Math.PI
    if (reset || p.hp <= 0) {
      p.guns = inventory()
      p.ap = 0
    }
    if (reset) p.money = money
    if (mode) {
      p.money = 9000
      p.guns[0] = p.kit[0]
      p.guns[1] = p.kit[1]
      p.ap = 50
    }
    p.hp = 100
    p.cool = p.reload = p.chain = p.action = p.respawn = p.think = p.react = 0
    p.seen = -1
    p.fired = false
    p.history = []
    p.contributors.clear()
    p.refunds = []
    p.ammo = weapons.map((w) => w.mag)
    // A survivor may have dropped both guns: fall back to the knife.
    p.held = p.guns[0] >= 0 ? 0 : p.guns[1] >= 0 ? 1 : 2
    if (p.bot) {
      const choices = weapons
        .map((w, i) => i)
        .filter((i) => slot(i) === 0 && weapons[i].price <= p.money)
      if (choices.length && (p.guns[0] < 0 || mode))
        this.buy(p, choices[Math.floor(Math.random() * choices.length)])
      if (p.ap < 25) this.buy(p, p.money >= 1000 ? 26 : 25)
    }
  }
  begin() {
    const t = this.config.target
    this.attack = this.round < t ? 0 : this.round < 2 * t - 1 ? 1 : (this.round - 1) % 2
    this.phase = this.config.mode ? 'live' : 'buy'
    this.time = this.config.mode ? 300 : 30
    this.winner = -1
    this.site = -1
    this.defuser = -1
    this.half = 0
    this.drops = []
    this.message = ''
    const reset = this.round === 1 || this.round === t || this.round >= 2 * t - 1
    if (reset) this.loss = [0, 0]
    for (const p of this.players) this.spawn(p, reset)
  }
  event(kind: string, p: Soldier, value = 0, extra = 0) {
    this.events.push({ kind, id: p.id, value, extra })
    if (this.events.length > 160) this.events.shift()
  }
  buy(p: Soldier, item: number) {
    if (p.refunds.length > 100 && item !== -1) return
    if (
      !p.hp ||
      !(this.phase === 'buy' || (this.config.mode && this.phase === 'live')) ||
      !Number.isInteger(item)
    )
      return
    if (item === -1) {
      if (this.phase === 'buy') {
        const prev = p.refunds.pop()
        if (prev) Object.assign(p, prev)
      }
      return
    }
    if (item < 0 || item > 26 || item === 3) return
    const price = item >= 25 ? (item === 25 ? 400 : 1000) : weapons[item].price
    if (
      p.money < price ||
      (item >= 25 && p.ap >= (item === 25 ? 25 : 50)) ||
      (item < 25 && p.guns.includes(item))
    )
      return
    if (this.phase === 'buy')
      p.refunds.push({ guns: p.guns.slice(), money: p.money, held: p.held, ap: p.ap })
    if (!this.config.mode) p.money -= price
    if (item >= 25) p.ap = item === 25 ? 25 : 50
    else {
      p.held = slot(item)
      p.guns[p.held] = item
      if (this.config.mode) p.kit[p.held] = item
      p.ammo[item] = weapons[item].mag
      p.reload = 0
      p.cool = Math.max(0.38, p.cool)
    }
  }
  command(p: Soldier, action: string, n = 0) {
    if (!p.hp || this.phase === 'over' || this.phase === 'end') return
    if (action === 'buy') this.buy(p, n)
    if (action === 'equip' && Number.isInteger(n) && n >= 0 && n < 3 && p.guns[n] >= 0 && p.held !== n) {
      p.held = n
      p.reload = 0
      p.cool = Math.max(0.24, p.cool)
      p.chain = 0
    }
    if (action === 'reload' && !p.reload && p.ammo[p.gun] < weapons[p.gun].mag) {
      p.reload = weapons[p.gun].reload
      this.event('reload', p, p.gun)
    }
    if (action === 'drop' && p.gun !== 3 && (this.phase === 'live' || this.phase === 'bomb')) {
      this.drop(p, p.held)
      p.held = 2
      p.reload = 0
    }
    if (action === 'pick' && (this.phase === 'live' || this.phase === 'bomb')) {
      const i = this.drops.findIndex((d) => dist(d, p) < 2)
      if (i < 0) return
      const d = this.drops.splice(i, 1)[0],
        s = slot(d.gun)
      if (p.guns[s] >= 0) this.drop(p, s)
      p.guns[s] = d.gun
      p.ammo[d.gun] = d.ammo
      p.held = s
      p.reload = 0
      p.cool = 0.25
    }
  }
  drop(p: Soldier, s: number) {
    const gun = p.guns[s]
    if (gun < 0 || gun === 3) return
    this.drops.push({ x: p.x, z: p.z, gun, ammo: p.ammo[gun] })
    p.guns[s] = -1
    if (this.drops.length > 32) this.drops.shift()
  }
  enemy(p: Soldier, q: Soldier) {
    return p !== q && (this.config.mode === 2 || p.team !== q.team)
  }
  finish(winner: number, why: string) {
    if (this.phase === 'end' || this.phase === 'over') return
    this.message = why
    this.winner = winner
    this.time = 4
    if (this.config.mode) {
      this.phase = 'over'
      return
    }
    this.score[winner]++
    this.loss[winner] = 0
    const loss = Math.min(2900, 1900 + 500 * this.loss[1 - winner]++)
    for (const p of this.players) p.money = Math.min(9000, p.money + (p.team === winner ? 3000 : loss))
    const [a, b] = this.score,
      t = this.config.target
    this.phase =
      Math.max(a, b) >= t && (t === 1 || Math.min(a, b) < t - 1 || Math.abs(a - b) >= 2) ? 'over' : 'end'
  }
  kill(p: Soldier, q: Soldier, head: boolean) {
    q.hp = 0
    q.d++
    q.respawn = 3
    if (this.enemy(p, q)) {
      p.k++
      if (head) p.heads++
      p.money = Math.min(9000, p.money + 200)
      for (const other of this.players)
        if (other !== p && q.contributors.has(other.id) && this.enemy(other, q)) other.a++
    }
    if (q.held < 2) this.drop(q, q.held)
    q.held = 2
    q.reload = 0
    this.event('kill', p, q.id, p.gun)
    if (this.config.mode === 1 && this.enemy(p, q)) {
      this.score[p.team]++
      if (this.score[p.team] >= this.config.target) this.finish(p.team, '목표 킬 달성')
    } else if (this.config.mode === 2 && p.k >= this.config.target) this.finish(p.id, '목표 킬 달성')
  }
  shoot(p: Soldier) {
    const k = p.input,
      id = p.gun,
      w = weapons[id]
    if (!w) return
    if (p.cool > 0 || p.reload > 0 || !k.fire || (p.fired && !w.auto)) return
    p.fired = true
    if (id !== 3 && !p.ammo[id]) {
      this.event('empty', p)
      p.cool = 0.35
      return
    }
    if (id !== 3) p.ammo[id]--
    this.event('shot', p, id)
    if (this.elapsed - p.last > 0.32) p.chain = 0
    const yaw = k.yaw + w.pattern[p.chain % w.pattern.length] * w.kick
    const pitch = k.pitch + Math.min(p.chain, 6) * w.kick * 0.4 * (k.low ? 0.7 : 1)
    p.chain++
    p.last = this.elapsed
    p.cool = 60 / w.rpm
    const spread =
      (Math.hypot(k.x, k.z) ? w.spread * (k.slow ? 0.29 : k.low ? 0.46 : 1) : 0.00045) +
      (model(id) === 2 && !k.aim ? 0.026 : 0) +
      (w.pellets > 1 ? 0.055 : 0)
    const eye = k.low ? 1.04 : 1.64
    for (let j = 0; j < w.pellets; j++) {
      const a = yaw + (Math.random() - 0.5) * spread,
        v = pitch + (Math.random() - 0.5) * spread
      let best = 130,
        target: Soldier | undefined,
        zone = 1,
        atten = 1
      for (const q of this.players) {
        if (!q.hp || q === p || (!this.config.friendly && !this.enemy(p, q))) continue
        const at = this.elapsed - Math.min(0.2, p.ping * 0.0005 + 0.05)
        const pos = (!p.bot &&
          q.history
            .slice()
            .reverse()
            .find((h) => h.time <= at)) || { ...q, low: q.input.low }
        const dx = pos.x - p.x,
          dz = pos.z - p.z,
          t = -dx * Math.sin(a) - dz * Math.cos(a)
        if (t <= 0 || t >= best) continue
        const height = (eye + t * Math.tan(v)) / (pos.low ? 0.65 : 1)
        if (
          height < 0 ||
          height > 1.88 ||
          Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) > (height > 1.46 ? 0.21 : 0.32)
        )
          continue
        const wall = barrier(this.config.map, p, pos, eye, height * (pos.low ? 0.65 : 1))
        if (wall > w.pen) continue
        atten = wall > 0 ? 0.52 : 1
        target = q
        best = t
        zone = height > 1.46 ? 0 : height > 0.74 ? 1 : 2
      }
      if (!target) continue
      const hp = Math.round(damage(id, zone, best) * atten)
      if (!hp) continue
      const absorbed = Math.min(target.ap, Math.floor(hp * 0.32))
      target.ap -= absorbed
      target.hp -= hp - absorbed
      target.contributors.add(p.id)
      this.event('hit', p, hp - absorbed, target.id)
      if (target.hp <= 0) this.kill(p, target, zone === 0)
    }
  }
  bot(p: Soldier, dt: number) {
    const k = p.input,
      { map, mode, difficulty: d } = this.config,
      atk = p.team === this.attack
    p.think -= dt
    p.react -= dt
    if (p.think <= 0) {
      p.think = 0.14 + Math.random() * 0.11
      const foe = this.players
        .filter(
          (q) =>
            q.hp &&
            this.enemy(p, q) &&
            dist(p, q) < [21, 33, 55][d] &&
            !barrier(map, p, q, 1.64, q.input.low ? 1.06 : 1.34),
        )
        .sort((a, b) => dist(a, p) - dist(b, p))[0]
      if (p.seen !== (foe?.id ?? -1)) p.react = [0.68, 0.36, 0.17][d]
      p.seen = foe?.id ?? -1
      const site = sites[this.site >= 0 ? this.site : atk ? this.round % 2 : Math.floor(p.id / 2) % 2]
      const push = !atk && this.time < 72 && this.site < 0
      let goal = site
      if (mode || push) {
        const enemy = this.players
          .filter((q) => q.hp && this.enemy(p, q))
          .sort((a, b) => dist(a, p) - dist(b, p))[0]
        if (enemy) goal = enemy
      } else if (!atk && this.site < 0) goal = { x: site.x + (p.id % 2 ? 3 : -3), z: -19 }
      else if (atk && this.site < 0 && p.z > 28) goal = { x: site.x, z: 27 }
      p.dest = waypoint(map, p, goal)
    }
    const foe = this.players.find((q) => q.id === p.seen && q.hp)
    const obj = sites[this.site >= 0 ? this.site : this.round % 2]
    // One teammate handles the bomb; the rest keep fighting.
    const taken = this.players.some(
      (q) =>
        q !== p &&
        q.hp > 0 &&
        q.team === p.team &&
        dist(q, obj) < 5 &&
        (q.action > 0 ||
          (q.bot &&
            !p.action &&
            (dist(q, obj) < dist(p, obj) || (dist(q, obj) === dist(p, obj) && q.id < p.id)))),
    )
    k.use =
      !mode &&
      !taken &&
      ((atk && this.site < 0 && dist(p, obj) < 4) || (!atk && this.site >= 0 && dist(p, obj) < 2.6))
    k.x = k.z = 0
    k.fire = false
    k.aim = false
    if (!p.ammo[p.gun] && p.gun !== 3) this.command(p, 'reload')
    if (foe && !k.use) {
      const aimError = [0.065, 0.031, 0.012][d]
      k.yaw = Math.atan2(p.x - foe.x, p.z - foe.z) + aimError * Math.sin(this.elapsed * 7 + p.id)
      k.pitch =
        Math.atan2((foe.input.low ? 0.8 : 1.25) - 1.64, dist(p, foe)) +
        aimError * Math.sin(this.elapsed * 5)
      k.aim = true
      k.fire = p.react <= 0 && p.cool <= 0
    } else if (!k.use && dist(p, p.dest) > 0.13) {
      k.yaw = Math.atan2(p.x - p.dest.x, p.z - p.dest.z)
      k.pitch = 0
      k.z = -1
    }
  }
  tick(dt = 1 / 60) {
    if (this.phase === 'over') return
    this.elapsed += dt
    this.time -= dt
    if (this.phase === 'end') {
      if (this.time <= 0) {
        this.round++
        this.begin()
      }
      return
    }
    if (this.phase === 'buy') {
      if (this.time <= 0) {
        this.time = 100
        this.phase = 'live'
      }
      return
    }
    const prevDef = this.defuser
    this.defuser = -1
    for (const p of this.players) {
      if (!p.hp) {
        if (this.config.mode && (p.respawn -= dt) <= 0) this.spawn(p, true)
        continue
      }
      if (p.bot) this.bot(p, dt)
      const k = p.input
      if (!k.fire) p.fired = false
      p.cool -= dt
      if (p.reload > 0 && (p.reload -= dt) <= 0) {
        p.reload = 0
        p.ammo[p.gun] = weapons[p.gun].mag
      }
      const ox = p.x,
        oz = p.z
      predict(this.config.map, p, k, p.gun, dt)
      p.history.push({ time: this.elapsed, x: p.x, z: p.z, low: k.low })
      if (p.history.length > 16) p.history.shift()
      p.step += Math.hypot(p.x - ox, p.z - oz)
      if (p.step > 1.54) {
        p.step = 0
        if (!k.slow) this.event('step', p, +k.low)
      }
      const near = sites.findIndex((s) => dist(p, s) < 5)
      if (
        !this.config.mode &&
        k.use &&
        !k.x &&
        !k.z &&
        this.phase === 'live' &&
        p.team === this.attack &&
        near >= 0
      ) {
        if ((p.action += dt) >= 4) {
          this.site = near
          this.phase = 'bomb'
          this.time = 45
          p.action = 0
          p.money = Math.min(9000, p.money + 300)
          this.event('plant', p, near)
        }
      } else if (
        k.use &&
        !k.x &&
        !k.z &&
        this.phase === 'bomb' &&
        p.team !== this.attack &&
        dist(p, sites[this.site]) < 3 &&
        this.defuser < 0
      ) {
        this.defuser = p.id
        p.action = (prevDef === p.id ? p.action : this.half) + dt
        if (p.action >= 3.5) this.half = 3.5
        if (p.action >= 7) {
          this.finish(1 - this.attack, '폭탄 해체')
          return
        }
      } else {
        p.action = 0
        this.shoot(p)
      }
      if (this.winner >= 0) return
    }
    if (this.config.mode) {
      if (this.time <= 0) {
        const sorted = this.players.slice().sort((a, b) => b.k - a.k)
        this.finish(
          this.config.mode === 1
            ? this.score[0] === this.score[1]
              ? -1
              : +(this.score[1] > this.score[0])
            : sorted[0]?.k === sorted[1]?.k
              ? -1
              : sorted[0].id,
          '시간 종료',
        )
      }
      return
    }
    const alive = (team: number) => this.players.some((p) => p.team === team && p.hp > 0)
    if (this.time <= 0)
      this.finish(
        this.site >= 0 ? this.attack : 1 - this.attack,
        this.site >= 0 ? '폭탄 폭발' : '시간 종료',
      )
    else if (!alive(1 - this.attack) && this.players.some((p) => p.team !== this.attack))
      this.finish(this.attack, '수비팀 전멸')
    // A team with no members (a match without bots) has not been eliminated.
    else if (this.site < 0 && !alive(this.attack) && this.players.some((p) => p.team === this.attack))
      this.finish(1 - this.attack, '공격팀 전멸')
  }
  snapshot(me: number) {
    const self = this.players.find((p) => p.id === me)!
    return {
      me,
      config: this.config,
      time: this.time,
      phase: this.phase,
      score: [...this.score],
      round: this.round,
      attack: this.attack,
      site: this.site,
      winner: this.winner,
      message: this.message,
      drops: this.drops.slice(),
      events: this.events.slice(),
      players: this.players.map((p) => ({
        x: p.x,
        z: p.z,
        id: p.id,
        name: p.name,
        team: p.team,
        bot: p.bot,
        gun: p.gun,
        money:
          p === self || ((!this.config.mode || this.config.mode === 1) && self.team === p.team)
            ? p.money
            : undefined,
        guns: p === self ? p.guns.slice() : [],
        low: p.input.low,
        yaw: p.input.yaw,
        seq: p.input.seq,
        action: p.action,
        ammo: p.ammo[p.gun],
        reload: p.reload,
        respawn: p.respawn,
        k: p.k,
        d: p.d,
        a: p.a,
        hp: p.hp,
        ap: p.ap,
        ping: p.ping,
      })),
    }
  }
}
export type Snapshot = ReturnType<Match['snapshot']>
