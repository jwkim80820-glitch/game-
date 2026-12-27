declare const SAMPLES: Record<string, string>
const buffers = new Map<string, AudioBuffer>()
let ctx: AudioContext, master: GainNode, reloading: AudioBufferSourceNode | undefined
export function ready(volume: number) {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    const limiter = ctx.createDynamicsCompressor()
    master.connect(limiter).connect(ctx.destination)
    for (const [name, data] of Object.entries(SAMPLES)) {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      ctx
        .decodeAudioData(bytes.buffer)
        .then((sound) => buffers.set(name, sound))
        .catch((e) => console.error(name, e))
    }
  }
  master.gain.value = volume / 100
  void ctx.resume()
}
export function stopReload() {
  reloading?.stop()
  reloading = undefined
}
export function sound(name: string, level = 1, rate = 1, seconds = 0, pan = 0, far = false) {
  const buffer = buffers.get(name)
  if (!buffer) return
  const src = ctx.createBufferSource(),
    gain = ctx.createGain()
  src.buffer = buffer
  src.playbackRate.value = seconds ? buffer.duration / seconds : rate
  if (seconds) reloading = src
  gain.gain.value = level
  const stereo = ctx.createStereoPanner()
  stereo.pan.value = Math.max(-1, Math.min(1, pan))
  if (far) {
    const filter = ctx.createBiquadFilter()
    filter.frequency.value = 1800
    src.connect(filter).connect(gain)
  } else src.connect(gain)
  gain.connect(stereo).connect(master)
  src.start()
}
