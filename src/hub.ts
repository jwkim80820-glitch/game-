import {library,inspect,rest} from './showcase.ts'
import {replica} from './arsenal.ts'
import * as T from 'three'
import { level, operator } from './world.ts'
import { maps, modes, sites, layouts, dist } from './maps.ts'
import { Match, standard, neutral, predict, type Input, type Snapshot } from './match.ts'
import { weapons, slot, model, bindings, keyName, preferences, type Action } from './rules.ts'
import { sound, ready } from './sound.ts'
import { text, markup } from './dom.ts'
import { box } from './yard.ts'

const $ = (id: string) => document.getElementById(id)!
const show = (id: string, on = true) => ($(id).hidden = !on)
const val = (id: string) => ($(id) as HTMLInputElement).value
const esc = (value: unknown) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const button = (act: string, text: string, cl = '') =>
  '<button data-act="' + act + '" class="' + cl + '">' + text + '</button>'
const tabs = ['플레이', '사격장', '무기고', '전적', '순위표']
const input = (id: string, placeholder: string, type = 'text') =>
  '<input id="' +
  id +
  '" type="' +
  type +
  '" placeholder="' +
  placeholder +
  '" autocomplete="off" maxlength="96">'
// Local match history; a damaged entry must not break the history tab or match end.
const localHistory = (): { map: number; mode: number; won: boolean; k: number; d: number; a: number }[] => {
  try {
    const v = JSON.parse(localStorage.getItem('bl-local') || '[]')
    return Array.isArray(v) ? v.filter((m) => m && typeof m === 'object') : []
  } catch {
    return []
  }
}
const list = (names: string[], i: number, act: string) =>
  names.map((s, j) => button(act + j, s, i === j ? 'on' : '')).join('')
const row = (a: string, b: string) => '<div class="row">' + a + '<span>' + b + '</span></div>'
const cards = (money = 99999, held = -1) =>
  Array.from(new Set(weapons.filter((_, i) => i !== 3).map((w) => w.kind)))
    .map(
      (kind) =>
        '<div class="rack"><h4>' +
        kind +
        '</h4>' +
        weapons
          .map((w, i) =>
            w.kind === kind
              ? button(
                  'gun' + i,
                  '<strong>' +
                    w.name +
                    '</strong><b>$' +
                    w.price +
                    '</b><small>피해 ' +
                    w.damage[1] * w.pellets +
                    ', 연사 ' +
                    w.rpm +
                    ', ' +
                    w.mag +
                    '발</small>',
                  i === held ? 'held' : w.price > money ? 'dim' : '',
                )
              : '',
          )
          .join('') +
        '</div>',
    )
    .join('')
// Where the party waits in the lobby: x, z, turn, gun. The first place is the player's.
const stand = [
  [-0.55, 0.5, -0.3, 0],
  [-1.9, -0.35, 0.35, 18],
  [0.85, -0.3, -0.45, 14],
  [2.15, 0.1, -0.5, 2],
]
const quay = 37
type Profile = {
  // False on a login-only server: matches then run on this PC.
  matches?: boolean
  uid: number
  name: string
  count: number
  party: string[]
  chat: string[]
  rooms: { code: string; count: number; map: number; mode: number }[]
  friends: { name: string; id: number; online: boolean; added: number; incoming: number }[]
  stats?: Stats
  history: (Stats & { map: number; mode: number; won: number; score: string })[]
  ranks: Stats[]
}
type Stats = {
  rating: number
  heads: number
  wins: number
  games: number
  k: number
  d: number
  a: number
  name: string
}
type Pref = {
  sensitivity: number
  volume: number
  fov: number
  cross: number
  quality: number
  keys: Record<Action, string>
}
// Releases what the graphics card holds. Anything still shared is uploaded again when next drawn.
function discard(scene: T.Scene) {
  scene.traverse((o: any) => {
    o.geometry?.dispose()
    for (const m of [o.material ?? []].flat()) {
      m.map?.dispose()
      m.dispose()
    }
    if (o.isInstancedMesh || o.isLight) o.dispose()
  })
}
export class Hub {
  visible = true
  inGame = false
  shot = false
  hit = ''
  aim = 0
  speed = 0
  config = { ...standard }
  state?: Snapshot
  local?: Match
  my?: Snapshot['players'][number]
  profile: Profile = {
    name: '게스트',
    uid: 0,
    count: 1,
    party: ['게스트'],
    friends: [],
    chat: [],
    rooms: [],
    history: [],
    ranks: [],
  }
  areas: T.Scene[] = []
  actors = new Map<number, ReturnType<typeof operator>>()
  ws?: WebSocket
  code = ''
  page = ''
  seq = 0
  lastInput = 0
  sinceInput = 0
  syncTimer = 0
  threat = { x: 0, z: 0, until: 0 }
  lastFrame = 0
  tick = 0
  yaw = 0
  pitch = 0
  kick = 0
  bob = 0
  lastPhase = ''
  toast = 0
  pressed = false
  held = new Set<Action>()
  pending: { input: Input; dt: number }[] = []
  feed: string[] = []
  drag = false
  position = { x: 0, z: 0 }
  // Mouse position over the window, -1 to 1, and the eased value the lobby uses.
  pointer = { x: 0, y: 0 }
  look = { x: 0, y: 0 }
  drops: T.Group[] = []
  crew: ReturnType<typeof operator>[] = []
  bomb = new T.Group()
  constructor(
    public camera: T.PerspectiveCamera,
    public renderer: T.WebGLRenderer,
    public prefs: Pref,
    public hide: () => void,
    public range: (i?: number) => void,
    public options: () => void,
    public controls: () => void,
    public save: () => void,
  ) {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<section id="panel" hidden></section><div id="toast" hidden></div>',
    )
    $('hub').innerHTML =
      '<nav>' +
      document.querySelector('.logo')!.outerHTML +
      '<div class="menu">' +
      list(tabs, 0, 'tab') +
      '</div><div class="tools">' +
      button('account', '게스트', 'avatar') +
      button('settings', '설정') +
      '</div></nav><div id="lineup"></div><div id="deck"><div id="launch"></div><div id="dock"></div></div>'
    for (const id of ['panel', 'hub'])
      $(id).onclick = (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]')
        if (b) this.act(b.dataset.act!)
      }
    window.addEventListener('keydown', (e) => {
      if (!this.visible || $('modal').hasAttribute('open')) return
      if (e.code === 'Escape') {
        e.preventDefault()
        if (this.inGame && !this.page) this.pause()
        else if (this.page) this.close()
      } else if (this.page) {
        if (e.key === 'Enter' && this.page === 'chat') this.act('send')
        if (e.code === this.prefs.keys.swap && this.page === 'shop' && !e.repeat) this.close()
      } else if (this.inGame) {
        e.preventDefault()
        if (!e.repeat) this.key(e.code, true)
      }
    })
    window.addEventListener('keyup', (e) => this.key(e.code, false))
    window.addEventListener('mousedown', (e) => {
      if (this.inGame && !this.page) {
        this.drag = true
        if (!document.pointerLockElement) this.lock()
        this.key('Mouse' + e.button, true)
      }
    })
    window.addEventListener('mouseup', (e) => {
      this.drag = false
      this.key('Mouse' + e.button, false)
    })
    window.addEventListener('mousemove', (e) => {
      this.pointer.x = (e.clientX / innerWidth) * 2 - 1
      this.pointer.y = (e.clientY / innerHeight) * 2 - 1
      if (!this.inGame || this.page || (!document.pointerLockElement && !this.drag)) return
      const f = (this.prefs.sensitivity * 0.000019 * this.camera.fov) / this.prefs.fov
      this.yaw -= e.movementX * f
      this.pitch = T.MathUtils.clamp(this.pitch - e.movementY * f, -1.48, 1.48)
    })
    window.addEventListener('contextmenu', (e) => {
      if (this.inGame) e.preventDefault()
    })
    window.addEventListener('wheel', (e) => {
      if (this.inGame && !this.page) {
        const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp'
        this.key(code, true)
        this.key(code, false)
      }
    })
    window.addEventListener('blur', () => this.pause())
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement) this.pause()
    })
    box(this.bomb, 0x1b252d, 0.52, 0.35, 0.38, 0, 0.2, 0)
    box(this.bomb, 0xf43119, 0.5, 0.08, 0.42, 0, 0.31, 0)
    this.home()
    if (location.protocol.startsWith('http')) this.connect()
  }
  get connected() {
    return this.ws?.readyState === 1
  }
  connect() {
    const ws = (this.ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host,
    ))
    ws.onopen = () => {
      this.send({ type: 'restore', token: localStorage.getItem('bl-token') })
      this.redraw()
    }
    ws.onclose = () => {
      if (this.inGame && !this.local) this.home()
      this.profile = {
        ...this.profile,
        uid: 0,
        name: '게스트',
        party: ['게스트'],
        rooms: [],
        chat: [],
        friends: [],
        ranks: [],
        history: [],
        stats: undefined,
      }
      this.redraw()
      setTimeout(() => this.connect(), 3500)
    }
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      switch (msg.type) {
        case 'auth':
          localStorage.setItem('bl-token', msg.token)
          if (msg.settings) {
            // The range record belongs to this PC, not the account.
            const { best, keys, ...rest } = preferences({ ...this.prefs, ...msg.settings, keys: { ...this.prefs.keys, ...msg.settings.keys } })
            Object.assign(this.prefs, rest)
            Object.assign(this.prefs.keys, keys)
            this.save()
            window.dispatchEvent(new Event('resize'))
          }
          this.close()
          break
        case 'lobby':
          this.profile = msg
          this.redraw()
          if (this.page === 'chat') this.chatLog()
          if (this.page === 'party') this.refreshParty()
          break
        case 'closed':
          this.home()
          this.note(msg.message)
          break
        case 'entered':
          this.code = msg.code
          this.launch()
          break
        case 'state':
          if (this.inGame && !this.local) this.apply(msg.state)
          break
        case 'invite':
          this.panel(
            'invite',
            '파티 초대',
            '<p>' + esc(msg.name) + ' 님의 초대입니다.</p>' + button('accept', '참가', 'start'),
          )
          break
        default:
          this.note(msg.message)
      }
    }
  }
  // The lobby changes whenever anyone connects or chats: keep the name being typed.
  refreshParty() {
    const typed = document.getElementById('friend')
    const focused = typed === document.activeElement
    this.act('party')
    const next = document.getElementById('friend')
    if (!typed || !next) return
    next.replaceWith(typed)
    if (focused) typed.focus()
  }
  sync() {
    // Sliders fire many events; send only the final value.
    clearTimeout(this.syncTimer)
    this.syncTimer = window.setTimeout(() => {
      if (this.profile.uid && this.connected) this.send({ type: 'settings', settings: this.prefs })
    }, 400)
  }
  send(data: object) {
    if (this.connected) this.ws!.send(JSON.stringify(data))
    else this.note('계정과 온라인 기능은 Windows 앱 또는 게임 서버에서 이용하세요.')
  }
  note(text: string) {
    $('toast').textContent = text
    show('toast')
    clearTimeout(this.toast)
    this.toast = window.setTimeout(() => show('toast', false), 3600)
  }
  home() {
    if (this.inGame && !this.local && this.connected) this.send({ type: 'leave' })
    this.inGame = false
    this.visible = true
    this.local = undefined
    this.state = undefined
    this.my = undefined
    document.exitPointerLock?.()
    this.hide()
    this.close()
    show('hub')
    this.actors.forEach((a) => a.root.removeFromParent())
    this.actors.clear()
    show('threat', false)
    this.drops.forEach((d) => d.removeFromParent())
    this.bomb.removeFromParent()
    $('battle').innerHTML = ''
    $('hud').classList.remove('match')
    $('bl').removeAttribute('style')
    this.renderer.shadowMap.needsUpdate = true
    this.redraw()
  }
  redraw() {
    const { map, mode } = this.config,
      p = this.profile
    document.querySelector('.avatar')!.textContent = p.name
    $('lineup').innerHTML = stand
      .map((_, i) => {
        const name = p.party[i],
          bot = !name && this.filled(i)
        return button(
          'party',
          bot || name
            ? esc(name || '봇 ' + i) + '<small>' + (!i ? '나' : bot ? '빈자리를 채움' : '파티원') + '</small>'
            : '친구 초대',
          !i ? 'me' : bot || name ? '' : 'open',
        )
      })
      .join('')
    $('launch').innerHTML =
      '<div class="pick"><span>맵</span>' +
      list(maps, map, 'map') +
      '</div><div class="pick"><span>방식</span>' +
      list(modes, mode, 'mode') +
      '</div><div class="go">' +
      button('room', '방 목록', 'secondary') +
      button('custom', '방 만들기', 'secondary') +
      button('quick', '매치 시작', 'launch') +
      '</div>'
    $('dock').innerHTML =
      button('chat', '로비 채팅') +
      '<span>' +
      (this.connected ? '접속 ' + p.count + '명' : '오프라인, 봇전만 가능') +
      '</span>' +
      button('party', '친구와 파티 ' + p.party.length + '/4') +
      button('controls', '조작법')
    this.muster()
  }
  // Bots only take a side in team modes.
  filled(i: number) {
    return this.config.mode !== 2 && i <= Math.min(this.config.bots + this.profile.party.length - 1, 2)
  }
  // The party, standing where the match will be played.
  muster() {
    const scene = this.area(this.config.map)
    stand.forEach(([x, z, turn, gun], i) => {
      const on = !!this.profile.party[i] || this.filled(i)
      if (!on && !this.crew[i]) return
      const a = (this.crew[i] ??= operator(0))
      a.root.visible = on
      a.root.position.set(x, 0, quay + z)
      a.root.rotation.y = Math.PI + turn
      a.pose(0, false, false, gun, 0, 1, true)
      if (a.root.parent !== scene) scene.add(a.root)
    })
  }
  panel(id: string, title: string, html: string) {
    if (id !== 'arsenal') rest()
    this.page = id
    this.held.clear()
    this.pressed = false
    if (this.inGame) document.exitPointerLock?.()
    $('panel').innerHTML =
      '<article class="' +
      id +
      '"><div class="title"><h2>' +
      title +
      '</h2>' +
      button('close', '×') +
      '</div>' +
      html +
      '</article>'
    show('panel')
  }
  close() {
    if (this.page === 'over') {
      this.page = ''
      this.home()
      return
    }
    this.page = ''
    rest()
    show('panel', false)
    if (this.inGame) this.lock()
  }
  lock() {
    try {
      $('world')
        .requestPointerLock()
        ?.catch(() => {})
    } catch {}
  }
  pause() {
    if (this.inGame && !this.page)
      this.panel(
        'pause',
        this.local ? '일시정지' : '경기 진행 중',
        this.board() + button('close', '계속하기', 'start') + button('settings', '설정과 키 변경', 'secondary') + button('exit', '로비로', 'secondary'),
      )
  }
  chatLog() {
    const l = $('log')
    l.textContent = this.profile.chat.join('\n') || '첫 메시지를 남겨 보세요.'
    l.scrollTop = l.scrollHeight
  }
  act(a: string) {
    const n = Number(a.match(/\d+$/)?.[0] || 0),
      p = this.profile
    const line = (s: string) => '<div class="inline">' + s + '</div>'
    if (a.startsWith('map')) {
      this.config.map = n
      this.renderer.shadowMap.needsUpdate = true
      this.redraw()
      return
    }
    if (a.startsWith('mode')) {
      this.config.mode = n
      this.config.target = n ? 30 : 8
      this.redraw()
      return
    }
    if (a.startsWith('gun')) {
      if (this.inGame) {
        this.cmd('buy', n)
        return
      }
      inspect(n,i=>this.toRange(i))
      return
    }
    if (a.startsWith('invite')) {
      this.send({ type: 'invite', id: n })
      return
    }
    if (a.startsWith('join') && n) {
      this.send({ type: 'join', code: String(n) })
      return
    }
    if (a.startsWith('add')) {
      if (p.friends[n]) this.send({ type: 'friend', name: p.friends[n].name })
      return
    }
    switch (a) {
      case 'exit':
      case 'tab0':
        this.home()
        break
      case 'close':
        this.close()
        break
      case 'tab1':
        this.toRange()
        break
      case 'tab2':
        this.panel('arsenal','무기고',library())
        inspect(0,i=>this.toRange(i))
        break
      case 'tab3': {
        const s = p.stats
        const offline = localHistory()
        this.panel(
          'history',
          '내 전적',
          !s
            ? offline
                .map((m) =>
                  row(
                    maps[m.map] + ' · ' + modes[m.mode],
                    (m.won ? '승' : '패') + '　' + m.k + ' / ' + m.d + ' / ' + m.a,
                  ),
                )
                .join('') +
                (offline.length ? '' : '<p>아직 기록이 없습니다. 매치를 한 번 끝내면 여기에 남습니다.</p>') +
                '<p>회원으로 로그인하면 경기 기록이 서버에 저장됩니다.</p>' +
                button('account', '계정', 'secondary')
            : row('승률', Math.round((100 * s.wins) / Math.max(s.games, 1)) + '%') +
                row('K / D', (s.k / Math.max(s.d, 1)).toFixed(2)) +
                row('헤드샷', Math.round((100 * s.heads) / Math.max(s.k, 1)) + '%') +
                row('실력 점수', String(s.rating)) +
                '<h4>최근 10경기</h4>' +
                p.history
                  .map((m) =>
                    row(
                      maps[m.map] + ' · ' + modes[m.mode],
                      (m.won ? '승' : '패') + '　' + m.k + ' / ' + m.d + ' / ' + m.a,
                    ),
                  )
                  .join(''),
        )
        break
      }
      case 'tab4':
        this.panel(
          'ranks',
          '순위표',
          p.ranks
            .map((s, i) => row(i + 1 + '위 ' + esc(s.name), s.wins + '승, ' + s.rating + '점'))
            .join('') || '<p>순위에 오른 사람이 아직 없습니다. 로그인하고 온라인 경기를 하면 점수가 올라갑니다.</p>',
        )
        break
      case 'settings':
        this.options()
        break
      case 'controls':
        this.controls()
        break
      case 'custom': {
        const c = this.config
        const picker = (k: 'map' | 'mode' | 'difficulty', items: string[]) =>
          '<select id="cfg' +
          k +
          '">' +
          items
            .map((s, i) => '<option ' + (i === c[k] ? 'selected' : '') + '>' + s + '</option>')
            .join('') +
          '</select>'
        const count = (k: 'money' | 'bots' | 'target', max: number) =>
          '<input type="number" id="' +
          k +
          '" min="' +
          (k === 'target' ? 1 : 0) +
          '" max="' +
          max +
          '" value="' +
          c[k] +
          '">'
        this.panel(
          'custom',
          '방 만들기',
          row('맵', picker('map', maps)) +
            row('게임 모드', picker('mode', modes)) +
            row('승리 라운드 또는 목표 처치', count('target', 50)) +
            row('봇 수', count('bots', 7)) +
            row('봇 난이도', picker('difficulty', ['쉬움', '보통', '어려움'])) +
            row('시작 자금', count('money', 9000)) +
            row(
              '아군 피해',
              '<input type="checkbox" id="friendly" ' + (c.friendly ? 'checked' : '') + '>',
            ) +
            (this.connected ? row('비공개 방', input('secret', '비밀번호 선택', 'password')) : '') +
            button('create', this.connected ? '방 만들기' : '봇전 시작', 'start'),
        )
        $('cfgmode').onchange = () =>
          (($('target') as HTMLInputElement).value = ($('cfgmode') as HTMLSelectElement).selectedIndex
            ? '30'
            : '8')
        break
      }
      case 'create': {
        for (const k of ['map', 'mode', 'difficulty'] as const)
          this.config[k] = ($('cfg' + k) as HTMLSelectElement).selectedIndex
        for (const [key, hi] of [
          ['bots', 7],
          ['money', 9000],
          ['target', 50],
        ] as const)
          this.config[key] = T.MathUtils.clamp(Math.floor(+val(key)), key === 'target' ? 1 : 0, hi)
        this.config.friendly = ($('friendly') as HTMLInputElement).checked
        this.play(false)
        break
      }
      case 'quick':
        this.play(true)
        break
      case 'account':
        this.panel(
          'account',
          '계정',
          p.uid
            ? row(esc(p.name), button('logout', '로그아웃'))
            : this.connected
              ? input('name', '아이디 겸 닉네임') +
                input('password', '비밀번호 8자 이상', 'password') +
                button('login', '로그인', 'start') +
                button('register', '회원가입', 'secondary')
              : '<p>지금은 파일로 바로 연 상태라 계정을 쓸 수 없습니다. Windows 앱이나 게임 서버로 접속하면 로그인할 수 있습니다.</p>',
        )
        break
      case 'register':
      case 'login':
        this.send({
          type: 'auth',
          register: a === 'register',
          name: val('name'),
          password: val('password'),
        })
        break
      case 'logout':
      case 'unparty':
      case 'accept':
        this.send({ type: a })
        this.close()
        break
      case 'chat':
        this.panel(
          'chat',
          '로비 채팅',
          '<div id="log"></div>' + line(input('say', '메시지') + button('send', '전송')),
        )
        this.chatLog()
        break
      case 'send':
        this.send({ type: 'chat', text: val('say') })
        ;($('say') as HTMLInputElement).value = ''
        break
      case 'room':
        this.panel(
          'room',
          '공개 방',
          p.rooms
            .map((r) =>
              row(
                maps[r.map] + ', ' + modes[r.mode] + ' (' + r.count + '/8)',
                button('join' + r.code, r.code + ' 참가'),
              ),
            )
            .join('') +
            '<h4>초대 코드로 참가</h4>' +
            line(
              input('code', '6자리 코드') +
                input('secret', '비밀번호', 'password') +
                button('join', '입장'),
            ),
        )
        break
      case 'join':
        this.send({ type: 'join', code: val('code'), secret: val('secret') })
        break
      case 'party':
        this.panel(
          'party',
          '친구와 파티',
          row(esc(p.party.join(', ')), p.party.length > 1 ? button('unparty', '나가기') : '1 / 4') +
            (p.uid
              ? p.friends
                  .map((f, i) =>
                    row(
                      esc(f.name),
                      !f.added
                        ? button('add' + i, '수락')
                        : !f.incoming
                          ? '요청 중'
                          : f.online
                            ? button('invite' + f.id, '초대')
                            : '오프라인',
                    ),
                  )
                  .join('') + line(input('friend', '친구 이름') + button('friend', '추가'))
              : button('account', '계정 로그인', 'secondary')) +
            button('room', '코드로 참가', 'secondary') +
            button('report', '플레이어 신고', 'secondary'),
        )
        break
      case 'friend':
        this.send({ type: 'friend', name: val('friend') })
        break
      case 'report':
        this.panel(
          'report',
          '플레이어 신고',
          input('subject', '플레이어 이름') +
            input('reason', '신고 사유') +
            button('file', '신고 접수', 'secondary'),
        )
        break
      case 'file':
        this.send({ type: 'report', name: val('subject'), reason: val('reason') })
        this.close()
        break
      case 'light':
      case 'heavy':
      case 'undo':
        this.cmd('buy', a === 'undo' ? -1 : a === 'light' ? 25 : 26)
        break
    }
  }
  toRange(i?: number) {
    this.camera.clearViewOffset()
    this.visible = false
    this.close()
    show('hub', false)
    this.range(i)
  }
  play(quick: boolean) {
    ready(this.prefs.volume)
    if (quick)
      this.config = {
        ...standard,
        map: this.config.map,
        mode: this.config.mode,
        target: this.config.mode ? 30 : 8,
      }
    if (this.connected && this.profile.matches !== false) {
      this.send({
        type: quick ? 'quick' : 'create',
        ...this.config,
        secret: !quick && $('secret') ? val('secret') : '',
      })
      return
    }
    this.local = new Match({ ...this.config })
    this.code = 'OFFLINE'
    this.launch()
    this.apply(this.local.snapshot(0))
  }
  launch() {
    this.inGame = true
    this.visible = true
    this.crew.forEach((a) => a.root.removeFromParent())
    this.lastPhase = ''
    this.threat.until = this.sinceInput = 0
    this.kick = this.seq = this.tick = this.aim = this.bob = 0
    this.pending = []
    this.held.clear()
    this.feed = []
    this.pressed = false
    this.close()
    this.hide()
    show('hub', false)
    show('hud')
    $('hud').classList.add('match')
    this.renderer.shadowMap.needsUpdate = true
    ready(this.prefs.volume)
  }

  cmd(action: string, value = 0) {
    if (this.local) this.local.command(this.local.players[0], action, value)
    else this.send({ type: 'command', action, value })
  }
  key(code: string, down: boolean) {
    if (!this.inGame || this.page || !this.my || !this.state) return
    const k = (Object.keys(bindings) as Action[]).find((k) => this.prefs.keys[k] === code)
    if (!k) return
    if (!down) {
      this.held.delete(k)
      return
    }
    this.held.add(k)
    if (k === 'fire') this.pressed = true
    const idx = ['primary', 'pistol', 'knife'].indexOf(k)
    if (idx >= 0) this.cmd('equip', idx)
    if (k === 'reload' || k === 'drop') this.cmd(k)
    if (k === 'use') this.cmd('pick')
    if (k === 'prev' || k === 'next') {
      const i = this.my.guns.indexOf(this.my.gun)
      for (let step = 1; step < 3; step++) {
        const n = (i + (k === 'next' ? step : -step) + 3) % 3
        if (this.my.guns[n] >= 0) {
          this.cmd('equip', n)
          break
        }
      }
    }
    if (k === 'swap') {
      if (!this.state.config.mode && this.state.phase !== 'buy') {
        this.note('구매 시간이 끝났습니다.')
        return
      }
      this.panel(
        'shop',
        '총기 상점<span id="funds"></span>',
        '<div class="inline">' +
          button('light', '방탄 25 추가 $400') +
          button('heavy', '방탄 50 추가 $1000') +
          (this.state.phase === 'buy' ? button('undo', '마지막 구매 환불') : '') +
          '</div><div class="catalog">' +
          cards(this.my.money, this.my.gun) +
          '</div><p>피해는 몸통 기준, 연사는 분당 발사 수입니다. 흐린 총은 자금이 부족합니다.</p>',
      )
    }
  }
  apply(s: Snapshot) {
    const p = s.players.find((v) => v.id === s.me)!
    const spawn = !this.my || (!this.my.hp && p.hp) || s.round !== this.state?.round
    // A room joined by code can be on another map, whose shadows were never drawn.
    if (s.config.map !== this.config.map) this.renderer.shadowMap.needsUpdate = true
    this.config = s.config
    if (spawn) {
      // Face the way the server spawns players. p.yaw may already hold the last round's input.
      this.yaw = p.z > 0 ? 0 : Math.PI
      this.pitch = this.kick = 0
      this.pending = []
      this.position = { x: p.x, z: p.z }
    }
    const old = this.my
    this.state = s
    this.my = p
    if (old && old.hp > p.hp) {
      $('hud').classList.add('hurt')
      setTimeout(() => $('hud').classList.remove('hurt'), 250)
    }
    if (!this.local) {
      this.pending = this.pending.filter((f) => f.input.seq > p.seq)
      const target = { x: p.x, z: p.z }
      // The server ignores movement while buying, between rounds and when dead.
      if (p.hp && (s.phase === 'live' || s.phase === 'bomb'))
        for (const f of this.pending) predict(s.config.map, target, f.input, p.gun, f.dt)
      const weight = dist(this.position, target) > 1.5 ? 1 : 0.36
      this.position.x += (target.x - this.position.x) * weight
      this.position.z += (target.z - this.position.z) * weight
    } else this.position = { x: p.x, z: p.z }
    if (this.lastPhase === 'buy' && s.phase !== 'buy' && this.page === 'shop') this.close()
    this.lastPhase = s.phase
    let dealt = 0
    for (const ev of s.events) {
      const q = s.players.find((q) => q.id === ev.id)
      if (!q) continue
      const self = ev.id === p.id,
        d = dist(q, p),
        pan = d ? ((q.x - p.x) * Math.cos(this.yaw) - (q.z - p.z) * Math.sin(this.yaw)) / d : 0
      const fade = 1 / (1 + d * 0.08)
      if (ev.kind === 'shot') {
        this.actors.get(q.id+8*(s.config.mode===2?1:q.team))?.fire()
        const w = weapons[ev.value]
        sound(ev.value === 3 ? 'draw' : w.sound, fade, ev.value === 2 ? 0.86 : 1, 0, pan, d > 17)
        if (self) {
          this.shot = true
          this.kick += w.kick
        }
      }
      if (ev.kind === 'empty' && self) sound('empty', 0.5)
      if (ev.kind === 'reload')
        sound(
          model(ev.value) === 1 ? 'reload-p' : 'reload-r',
          0.53 * fade,
          1,
          weapons[ev.value].reload,
          pan,
          d > 14,
        )
      if (ev.kind === 'step' && d < (ev.value ? 4 : 24))
        sound(
          'Fantozzi-StoneL' + (1 + Math.floor(Math.random() * 3)),
          fade * (ev.value ? 0.12 : 0.65),
          1,
          0,
          pan,
        )
      if (ev.kind === 'hit' && self) this.hit = '−' + (dealt += ev.value)
      if (ev.kind === 'hit' && ev.extra === p.id && !self)
        this.threat = { x: q.x, z: q.z, until: performance.now() + 1100 }
      if (ev.kind === 'kill') {
        const dead = s.players.find((v) => v.id === ev.value)
        this.feed.unshift(esc(q.name) + '<em>' + weapons[ev.extra].name + '</em>' + esc(dead?.name))
        this.feed.length = Math.min(4, this.feed.length)
        if (self) this.hit = '처치'
      }
    }
    if (s.phase === 'over' && this.page !== 'over') {
      const win = s.winner === (s.config.mode === 2 ? p.id : p.team)
      this.panel(
        'over',
        s.winner < 0 ? '무승부' : win ? '승리' : '패배',
        this.board() + button('exit', '로비로 돌아가기', 'start'),
      )
      if (this.local) {
        const history = localHistory()
        history.unshift({ map: s.config.map, mode: s.config.mode, won: win, k: p.k, d: p.d, a: p.a })
        localStorage.setItem('bl-local', JSON.stringify(history.slice(0, 10)))
      }
    }
  }
  board() {
    const s = this.state!
    return (
      '<div class="score">' +
      '<span>' +
      maps[s.config.map] +
      ', ' +
      modes[s.config.mode] +
      '</span>' +
      (s.config.mode === 2
        ? ''
        : '<b>우리 ' + s.score[this.my!.team] + ' : ' + s.score[1 - this.my!.team] + ' 상대</b>') +
      '</div><table><thead><tr><th>대원</th><th>처치 / 사망 / 도움</th><th>자금</th><th>무기</th><th>핑</th></tr></thead><tbody>' +
      s.players
        .slice()
        .sort((a, b) => (s.config.mode === 2 ? b.k - a.k : a.team - b.team))
        .map(
          (p) =>
            '<tr class="' +
            (p.id === this.my!.id ? 'me ' : '') +
            (s.config.mode === 2 ? (p.id === this.my!.id ? '' : 'foe ') : p.team !== this.my!.team ? 'foe ' : '') +
            (p.hp ? '' : 'dead') +
            '"><td>' +
            esc(p.name) +
            '</td><td>' +
            [p.k, p.d, p.a].join(' / ') +
            '</td><td>' +
            (p.money ?? '—') +
            '</td><td>' +
            weapons[p.gun].name +
            '</td><td>' +
            p.ping +
            '</td></tr>',
        )
        .join('') +
      '</tbody></table>'
    )
  }
  radar() {
    const s = this.state!,
      p = this.my!,
      ctx = ($('radar') as HTMLCanvasElement).getContext('2d')!
    ctx.clearRect(0, 0, 260, 260)
    ctx.save()
    ctx.translate(130, 130)
    ctx.scale(2.26, 2.26)
    ctx.fillStyle = '#93a391'
    ctx.fillRect(-32, -47, 64, 94)
    ctx.fillStyle = '#2b3630'
    for (const w of layouts[s.config.map]) ctx.fillRect(w.x - w.w / 2, w.z - w.d / 2, w.w, w.d)
    ctx.font = '12px DoHyeon'
    ctx.fillStyle = '#fff'
    if (!s.config.mode) sites.forEach((a, i) => ctx.fillText('AB'[i], a.x - 3, a.z + 3))
    if (s.config.mode !== 2)
      for (const q of s.players)
        if (q.team === p.team && q.hp && q !== p) {
          ctx.fillStyle = '#1f5c99'
          ctx.beginPath()
          ctx.arc(q.x, q.z, 2.2, 0, 7)
          ctx.fill()
        }
    ctx.translate(p.x, p.z)
    ctx.rotate(-this.yaw)
    ctx.beginPath()
    ctx.moveTo(0, -5)
    ctx.lineTo(3, 3)
    ctx.lineTo(-3, 3)
    ctx.fillStyle = '#f4b400'
    ctx.fill()
    ctx.restore()
  }
  drawHUD() {
    const s = this.state!,
      p = this.my!,
      w = weapons[p.gun],
      phase = s.phase,
      atk = p.team === s.attack
    const key = (k: Action) => keyName(this.prefs.keys[k])
    const bomb = s.site >= 0,
      dm = !!s.config.mode
    const title = dm ? modes[s.config.mode] : s.round + '라운드 ' + (atk ? '공격' : '수비')
    text($('mode'), maps[s.config.map] + '\n' + title)
    text($('hint'), (this.local ? '' : '방 ' + this.code + ', ') + key('stats') + ' 점수판')
    const ffa = s.config.mode === 2
    const left = Math.max(0, Math.ceil(s.time))
    markup(
      $('stats'),
      '<b class="us">' +
        (ffa ? p.k : s.score[p.team]) +
        '</b><span>' +
        (phase === 'buy' ? '구매 ' : bomb ? 'AB'[s.site] + ' 폭탄 ' : '') +
        Math.floor(left / 60) +
        ':' +
        String(left % 60).padStart(2, '0') +
        '</span><b class="' + (ffa ? 'goal' : 'them') + '">' +
        (ffa ? s.config.target : s.score[1 - p.team]) +
        '</b>',
    )
    markup($('stance'), '체력<b' + (p.hp < 30 ? ' class="low"' : '') + '>' + p.hp + '</b>방탄<b>' + p.ap + '</b>')
    text($('speed'), '자금 $' + p.money)
    text($('weapon'), w.name)
    markup($('ammo'), p.gun === 3 ? '—' : p.ammo + ' <span>/ ∞</span>')
    if (this.page === 'shop')
      text($('funds'), '자금 $' + p.money + ', ' + w.name + ', 방탄 ' + p.ap)
    markup($('battle'), this.feed.map((t) => '<div>' + t + '</div>').join(''))
    const inSite = sites.findIndex((site) => dist(p, site) < 5)
    const use = p.action
      ? (atk ? '설치 ' : '해체 ') + p.action.toFixed(1) + ' / ' + (atk ? 4 : 7) + '초'
      : !dm && atk && !bomb && inSite !== -1
        ? key('plant') + ' 길게 눌러 설치'
        : bomb && !atk && dist(p, sites[s.site]) < 3
          ? key('use') + ' 길게 눌러 해체'
          : s.drops.some((d) => dist(d, p) < 2)
            ? key('use') + ' 줍기'
            : ''
    const info =
      phase === 'end' || phase === 'over'
        ? s.message
        : !p.hp
          ? dm
            ? '부활 ' + Math.ceil(p.respawn) + '초'
            : '다음 라운드 대기'
          : phase === 'buy'
            ? key('swap') + ' 총기 상점, ' + (atk ? 'A 또는 B에 폭탄 설치' : 'A와 B를 방어하세요')
            : p.reload > 0
              ? '재장전 ' + p.reload.toFixed(1)
              : use ||
                (!p.ammo && p.gun !== 3
                  ? key('reload') + ' 재장전'
                  : dm
                    ? key('swap') + ' 무기 선택'
                    : bomb
                      ? '폭탄 ' + 'AB'[s.site]
                      : '')
    text($('info'), info)
    show('board', this.held.has('stats'))
    if (this.held.has('stats')) markup($('board'), this.board())
    this.radar()
  }
  // A built map holds tens of MB, so the others are freed and rebuilt when picked again.
  area(id: number) {
    if (this.areas[id]) return this.areas[id]
    this.areas.forEach(discard)
    this.areas = []
    this.renderer.shadowMap.needsUpdate = true
    return (this.areas[id] = level(id))
  }
  update(now: number, dt: number) {
    const id = this.config.map,
      scene = this.area(id),
      camera = this.camera
    const snow = scene.getObjectByName('snow')
    if (snow) snow.position.y = 9 - ((now * 0.0018) % 8)
    if (!this.inGame || !this.my || !this.state) {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches,
        look = this.look
      look.x = T.MathUtils.damp(look.x, still ? 0 : this.pointer.x, 5, dt)
      look.y = T.MathUtils.damp(look.y, still ? 0 : this.pointer.y, 5, dt)
      camera.position.set(look.x * 0.7, 1.62 - look.y * 0.25, quay + 6.7)
      camera.lookAt(0, 0.74, quay)
      // Keep all four in frame on narrow windows.
      camera.fov = Math.max(34, 60 / Math.max(0.6, camera.aspect))
      camera.clearViewOffset()
      camera.updateMatrixWorld()
      const at = new T.Vector3(stand[0][0], -0.06, quay + stand[0][1]).project(camera)
      // Slide the picture up when the bottom bar would cover the nearest name plate.
      const covered = (1 - at.y) * 0.5 * innerHeight + 66 - $('deck').offsetTop
      if (covered > 0) camera.setViewOffset(innerWidth, innerHeight, 0, covered, innerWidth, innerHeight)
      stand.forEach(([x, z, , gun], i) => {
        const a = this.crew[i]
        if (a?.root.visible) {
          a.pose(now * 0.001 + i * 1.9, false, false, gun, 0, dt, true)
          a.root.rotation.y = Math.PI + stand[i][2] + look.x * 0.4
        }
        const plate = $('lineup').children[i] as HTMLElement
        at.set(x, -0.06, quay + z).project(camera)
        plate.style.left = (at.x + 1) * 50 + '%'
        plate.style.top = (1 - at.y) * 50 + '%'
      })
      return scene
    }
    if (camera.view?.enabled) camera.clearViewOffset()
    let s = this.state,
      p = this.my
    const has = (k: Action) => this.held.has(k)
    const input: Input = {
      ...neutral(),
      x: +has('right') - +has('left'),
      z: +has('back') - +has('forward'),
      yaw: this.yaw,
      pitch: this.pitch,
      low: has('low'),
      slow: has('slow'),
      aim: has('aim'),
      fire: this.pressed || has('fire'),
      use: has('use') || has('plant'),
    }
    if (this.local) {
      if (this.page !== 'pause') {
        this.tick += dt
        const due = this.tick >= 1 / 60
        while (this.tick >= 1 / 60) {
          this.local.players[0].input = input
          this.local.tick()
          this.tick -= 1 / 60
          this.pressed = false
        }
        // On screens faster than 60 Hz most frames have nothing new to copy.
        if (due) {
          this.apply(this.local.snapshot(0))
          this.local.events = []
        }
      }
    } else {
      this.sinceInput += dt
      if (now - this.lastInput >= 1000 / 60 || this.pressed) {
        input.seq = ++this.seq
        this.send({ type: 'input', ...input })
        this.lastInput = now
        this.pressed = false
        this.pending.push({ input, dt: this.sinceInput })
        this.sinceInput = 0
        if (this.pending.length > 25) this.pending.shift()
      }
      if (p.hp && (s.phase === 'live' || s.phase === 'bomb'))
        predict(id, this.position, input, p.gun, dt)
    }
    s = this.state!
    p = this.my!
    this.speed =
      p.hp && s.phase !== 'buy'
        ? Math.min(1, Math.hypot(input.x, input.z)) * (input.low ? 0.45 : input.slow ? 0.6 : 1)
        : 0
    this.bob += dt * this.speed * 9
    this.aim = T.MathUtils.damp(this.aim, input.aim && !p.reload && p.gun !== 3 ? 1 : 0, 19, dt)
    this.kick = T.MathUtils.damp(this.kick, 0, 9, dt)
    const watch = !p.hp && s.config.mode === 0 ? s.players.find((v) => v.hp && v.team === p.team) : null
    const eyes = watch || this.position
    camera.position.set(
      eyes.x,
      (watch ? watch.low : input.low) ? 1.04 : 1.64 + Math.sin(this.bob * 2) * 0.014 * this.speed,
      eyes.z,
    )
    camera.rotation.set(watch ? 0 : this.pitch + this.kick, watch ? watch.yaw : this.yaw, 0, 'YXZ')
    camera.fov = this.prefs.fov / (1 + (weapons[p.gun].zoom - 1) * this.aim)
    camera.updateProjectionMatrix()
    const danger = $('threat')
    danger.hidden = !p.hp || now > this.threat.until
    if (!danger.hidden) {
      const dx = this.threat.x - this.position.x,
        dz = this.threat.z - this.position.z,
        c = Math.cos(this.yaw),
        n = Math.sin(this.yaw)
      danger.style.transform = 'rotate(' + Math.atan2(dx * c - dz * n, -dx * n - dz * c) + 'rad)'
      danger.style.opacity = String(Math.min(1, (this.threat.until - now) / 500))
    }
    for (const a of this.actors.values()) a.root.visible = false
    for (const q of s.players) {
      if (q === p || !q.hp || watch === q) continue
      const index = q.id + 8 * (s.config.mode === 2 ? 1 : q.team)
      let a = this.actors.get(index)
      if (!a) {
        a = operator(s.config.mode === 2 ? 1 : q.team)
        scene.add(a.root)
        this.actors.set(index, a)
      }
      const root = a.root,
        delta = Math.hypot(root.position.x - q.x, root.position.z - q.z)
      root.visible = true
      root.position.lerp(new T.Vector3(q.x, 0, q.z), delta > 2 ? 1 : 1 - Math.exp(-dt * 19))
      root.rotation.y = q.yaw
      a.pose(now*.001,delta>.025,q.low,q.gun,q.reload,dt)
    }
    this.drops.forEach((d) => (d.visible = false))
    s.drops.forEach((d, i) => {
      if (!this.drops[i]) {
        const g = new T.Group()

        this.drops.push(g)
      }
      const g = this.drops[i]
      if(g.userData.gun!==d.gun){
        const mesh=replica(d.gun)
        mesh.rotation.z=Math.PI*.5
        mesh.position.y=.071
        g.clear().add(mesh)
        g.userData.gun=d.gun
      }
      if (g.parent !== scene) scene.add(g)
      g.visible = true
      g.position.set(d.x, 0, d.z)
    })
    if (s.site >= 0) {
      if (this.bomb.parent !== scene) scene.add(this.bomb)
      this.bomb.position.set(sites[s.site].x, 0, sites[s.site].z)
      this.bomb.children[1].visible = Math.sin(s.time * (s.time < 8 ? 17 : 6)) > 0
    } else this.bomb.removeFromParent()
    if (now - this.lastFrame > 49) {
      this.lastFrame = now
      this.drawHUD()
    }
    return scene
  }
}
