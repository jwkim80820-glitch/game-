const starter = [
  {
    name: 'AK-47',
    kind: '돌격소총',
    mag: 30,
    rpm: 600,
    reload: 2.4,
    speed: 1,
    zoom: 1.45,
    damage: [156, 39, 29],
    falloff: 0.004,
    min: 0.75,
    kick: 0.014,
    spread: 0.029,
    auto: true,
    sound: 'ak',
    pattern: [
      0, 0.08, -0.1, -0.18, 0.2, 0.28, 0.32, 0.38, -0.25, -0.45, -0.58, -0.55, -0.36, 0.19, 0.42, 0.49,
      0.59, 0.48,
    ],
  },
  {
    name: 'Glock 17',
    kind: '권총',
    mag: 17,
    rpm: 420,
    reload: 1.6,
    speed: 1.07,
    zoom: 1.32,
    damage: [108, 28, 21],
    falloff: 0.011,
    min: 0.55,
    kick: 0.009,
    spread: 0.018,
    auto: false,
    sound: 'glock',
    pattern: [0, 0.19, -0.17, 0.07, -0.22],
  },
  {
    name: 'AWM',
    kind: '저격소총',
    mag: 5,
    rpm: 42,
    reload: 3.4,
    speed: 0.88,
    zoom: 4,
    damage: [240, 125, 82],
    falloff: 0.002,
    min: 0.84,
    kick: 0.043,
    spread: 0.06,
    auto: false,
    sound: 'awm',
    pattern: [0.12, -0.1],
  },
  {
    name: '전투용 칼',
    kind: '근접 무기',
    mag: 0,
    rpm: 100,
    reload: 0,
    speed: 1.18,
    zoom: 1,
    damage: [150, 65, 55],
    falloff: 0,
    min: 1,
    kick: 0,
    spread: 0,
    auto: false,
    sound: 'knife',
    pattern: [0],
  },
]
const catalog: [
  string,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  boolean,
][] = [
  // name, type, price, mag, rpm, reload, head, body, leg, falloff, kick, spread, penetration, zoom, automatic
  ['Beretta M9', '권총', 300, 15, 490, 1.45, 115, 32, 24, 0.009, 0.01, 0.016, 0.14, 1.3, false],
  ['CZ 75 Auto', '권총', 450, 12, 850, 1.9, 99, 27, 19, 0.014, 0.014, 0.024, 0.12, 1.25, true],
  ['Five-seveN', '권총', 500, 20, 475, 1.75, 120, 33, 24, 0.008, 0.011, 0.017, 0.35, 1.34, false],
  ['Colt Python', '권총', 700, 6, 215, 2.65, 170, 55, 40, 0.006, 0.026, 0.032, 0.44, 1.5, false],
  ['Desert Eagle', '권총', 800, 7, 250, 2.2, 160, 52, 39, 0.005, 0.025, 0.035, 0.48, 1.55, false],
  ['MAC-10', '기관단총', 1050, 30, 1050, 2.2, 80, 24, 18, 0.018, 0.012, 0.019, 0.12, 1.22, true],
  ['UMP45', '기관단총', 1300, 25, 660, 2.1, 99, 32, 24, 0.014, 0.012, 0.016, 0.28, 1.35, true],
  ['MP5', '기관단총', 1500, 30, 810, 2.25, 88, 27, 21, 0.013, 0.009, 0.014, 0.22, 1.4, true],
  ['Vector', '기관단총', 1900, 25, 1200, 2, 74, 23, 17, 0.015, 0.008, 0.016, 0.18, 1.3, true],
  ['P90', '기관단총', 2200, 50, 915, 2.9, 86, 26, 19, 0.013, 0.011, 0.016, 0.27, 1.35, true],
  ['Remington 870', '산탄총', 900, 8, 74, 3.3, 36, 23, 16, 0.038, 0.035, 0.038, 0.1, 1.16, false],
  ['Benelli M4', '산탄총', 1850, 7, 200, 3.6, 28, 17, 12, 0.036, 0.028, 0.042, 0.13, 1.2, false],
  ['Galil ACE', '돌격소총', 1900, 35, 666, 2.65, 117, 32, 25, 0.007, 0.014, 0.028, 0.41, 1.4, true],
  ['FAMAS', '돌격소총', 2050, 25, 780, 2.45, 119, 32, 24, 0.006, 0.012, 0.026, 0.39, 1.45, true],
  ['M4A1', '돌격소총', 2900, 30, 750, 2.2, 127, 34, 26, 0.009, 0.009, 0.024, 0.5, 1.55, true],
  ['AUG A3', '돌격소총', 3100, 30, 708, 2.7, 132, 34, 25, 0.006, 0.011, 0.026, 0.47, 2, true],
  ['SCAR-H', '돌격소총', 3200, 20, 540, 2.55, 162, 44, 33, 0.005, 0.018, 0.036, 0.68, 1.6, true],
  ['Steyr Scout', '저격소총', 1700, 10, 66, 2.5, 195, 81, 58, 0.003, 0.025, 0.047, 0.63, 3, false],
  ['SVD', '저격소총', 3200, 10, 230, 2.95, 157, 65, 51, 0.003, 0.022, 0.054, 0.7, 2.6, false],
  ['PKM', '기관총', 2800, 100, 635, 5.8, 128, 37, 29, 0.005, 0.018, 0.048, 1.45, 1.35, true],
  ['M249', '기관총', 3200, 100, 850, 5.2, 113, 32, 24, 0.006, 0.015, 0.043, 1.28, 1.4, true],
]
export const weapons = [
  ...starter.map((w, i) => ({
    ...w,
    price: [2900, 0, 4700, 0][i],
    pen: [0.55, 0.12, 0.9, 0][i],
    pellets: 1,
  })),
  ...catalog.map(
    ([name, kind, price, mag, rpm, reload, h, b, l, falloff, kick, spread, pen, zoom, auto], i) => ({
      name,
      kind,
      price,
      mag,
      rpm,
      reload,
      damage: [h, b, l],
      falloff,
      kick,
      spread,
      pen,
      zoom,
      auto,
      min: kind === '산탄총' ? 0.08 : kind === '돌격소총' ? 0.67 : 0.45,
      pellets: kind === '산탄총' ? 9 : 1,
      speed:
        kind === '권총'
          ? 1.07
          : kind === '기관단총'
            ? 1.04
            : kind === '기관총'
              ? 0.8
              : kind === '저격소총'
                ? 0.91
                : 0.98,
      sound: 'gun' + (i + 4),
      pattern: Array.from({ length: 20 }, (_, j) =>
        j ? Math.sin(j * 0.69 + i) * (0.18 + Math.min(j, 8) * 0.05) : 0,
      ),
    }),
  ),
]
export const model = (i: number) =>
  weapons[i].kind === '권총' ? 1 : weapons[i].kind === '저격소총' ? 2 : i === 3 ? 3 : 0
export const slot = (i: number) => (i === 3 ? 2 : model(i) === 1 ? 1 : 0)
export function movement(crouch: boolean, quiet: boolean) {
  return {
    speed: crouch ? (quiet ? 1.8 : 2.7) : quiet ? 3.2 : 5.4,
    volume: quiet ? 0 : crouch ? 0.12 : 0.58,
    label: crouch ? (quiet ? '조용히 앉아 걷기' : '앉아 걷기') : quiet ? '조용히 걷기' : '달리기',
  }
}
export function damage(id: number, zone: number, distance: number) {
  const w = weapons[id]
  if (id === 3 && distance > 2.1) return 0
  return Math.round(w.damage[zone] * Math.max(w.min, 1 - Math.max(0, distance - 10) * w.falloff))
}
export const bindings = {
  forward: ['전진', 'KeyW'],
  back: ['후진', 'KeyS'],
  left: ['왼쪽', 'KeyA'],
  right: ['오른쪽', 'KeyD'],
  slow: ['조용히 걷기', 'ShiftLeft'],
  low: ['앉기', 'ControlLeft'],
  fire: ['공격', 'Mouse0'],
  aim: ['조준', 'Mouse2'],
  primary: ['주무기', 'Digit1'],
  pistol: ['보조무기', 'Digit2'],
  knife: ['칼', 'Digit3'],
  swap: ['상점 / 훈련 무기 변경', 'KeyB'],
  use: ['줍기 · 설치 · 해체', 'KeyF'],
  plant: ['폭탄 설치', 'Digit4'],
  drop: ['무기 버리기', 'KeyG'],
  reload: ['재장전', 'KeyR'],
  stats: ['기록 보기', 'Tab'],
  reset: ['훈련 재시작', 'KeyT'],
  prev: ['이전 무기', 'WheelUp'],
  next: ['다음 무기', 'WheelDown'],
}
export type Action = keyof typeof bindings
export const defaults = () =>
  Object.fromEntries(Object.entries(bindings).map(([k, v]) => [k, v[1]])) as Record<Action, string>
// Saved settings may be stale, hand-edited or corrupt: keep only usable values.
export function preferences(raw: unknown) {
  const v = Object(raw) as Record<string, any>
  const num = (n: unknown, lo: number, hi: number, fallback: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
  const keys = defaults()
  for (const k of Object.keys(keys) as Action[])
    if (typeof v.keys?.[k] === 'string' && /^[a-zA-Z0-9]+$/.test(v.keys[k])) keys[k] = v.keys[k]
  return {
    sensitivity: num(v.sensitivity, 10, 250, 100),
    volume: num(v.volume, 0, 100, 45),
    fov: num(v.fov, 55, 100, 75),
    quality: Math.round(num(v.quality, 0, 2, 1)),
    cross: Math.round(num(v.cross, 0, 2, 0)),
    keys,
    best: num(v.best, 0, 1e9, 0),
  }
}
export const keyName = (s: string) =>
  ({
    Mouse0: '좌클릭',
    Mouse1: '휠 클릭',
    Mouse2: '우클릭',
    WheelUp: '휠 ↑',
    WheelDown: '휠 ↓',
    ShiftLeft: 'Shift',
    ControlLeft: 'Ctrl',
    Space: 'Space',
  })[s] ?? s.replace(/^Key|^Digit/, '')
export const modes = ['고정 표적', '이동 표적', '30표적 도전']
export function timeText(t: number) {
  const centis = Math.round(t * 100)
  return (
    Math.floor(centis / 6000)
      .toString()
      .padStart(2, '0') +
    ':' +
    ((centis % 6000) / 100).toFixed(2).padStart(5, '0')
  )
}
export class RecordBook {
  shots = 0
  hits = 0
  kills = 0
  heads = 0
  elapsed = 0
  get accuracy() {
    return this.shots ? Math.round((this.hits / this.shots) * 100) : 0
  }
  hit(zone: number, dead: boolean) {
    this.hits++
    if (dead) this.kills++
    if (zone === 0) this.heads++
  }
}
