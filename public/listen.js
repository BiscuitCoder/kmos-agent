class Listener extends AudioWorkletProcessor {
  process(inputs) {
    const samples = inputs[0]?.[0]
    if (!samples) return true
    this.port.postMessage(samples)
    return true
  }
}
registerProcessor('jarvis-listener', Listener)
