// 16 kHz mono. Keep 240 ms of leading audio so short first syllables survive.
class Listener extends AudioWorkletProcessor {
  constructor() {
    super()
    this.floor = .003
    this.reset()
    this.port.onmessage = ({data}) => {
      this.paused = data
      this.reset()
    }
  }
  reset() {
    this.frames = []
    this.loud = this.quiet = 0
    this.talking = false
  }
  process(inputs) {
    const samples = inputs[0]?.[0]
    if (!samples || this.paused) return true
    let power = 0
    for (const n of samples) power += n*n
    const rms = Math.sqrt(power / samples.length)
    const threshold = Math.max(.011, this.floor * 2.6)
    this.frames.push(samples.slice())
    if (!this.talking) {
      if (this.frames.length > 30) this.frames.shift()
      this.floor += (rms - this.floor) * (rms < this.floor ? .02 : .0008)
      this.loud = rms > threshold ? this.loud + 1 : Math.max(0, this.loud - 2)
      if (this.loud >= 12) {
        this.talking = true
        this.port.postMessage('start')
      }
    } else {
      this.quiet = rms < threshold * .6 ? this.quiet + 1 : 0
      if (this.quiet >= 105 || this.frames.length >= 2500) {
        const pcm = new Float32Array(this.frames.length * samples.length)
        this.frames.forEach((frame,i) => pcm.set(frame,i*samples.length))
        this.port.postMessage(pcm,[pcm.buffer])
        this.reset()
      }
    }
    return true
  }
}
registerProcessor('jarvis-listener', Listener)
