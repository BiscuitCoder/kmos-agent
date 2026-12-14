import React, { useEffect, useRef, useState } from 'react'
import { Scene } from './scene/Scene'

function wave(samples) {
  const b = new ArrayBuffer(44 + samples.length * 2),
    v = new DataView(b)
  const put = (offset, str) => new Uint8Array(b).set(new TextEncoder().encode(str), offset)
  put(0, 'RIFF')
  v.setUint32(4, b.byteLength - 8, true)
  put(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, 16000, true)
  v.setUint32(28, 32000, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  put(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  samples.forEach((n, i) => v.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, n)) * 32767, true))
  return b
}

async function request(route, data, signal) {
  const response = await fetch('/api/jarvis/' + route, {
    method: 'POST', signal, headers: { 'X-Jarvis': '1' },
    body: route === 'listen' ? data : JSON.stringify(data)
  })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  return route === 'speak' ? response.arrayBuffer() : (await response.json()).text
}

// MiniMax returns mono audio. Mix a short metallic reflection behind the dry voice.
function addSuitResonance(buffer) {
  const samples = buffer.getChannelData(0)
  const delay = Math.round(buffer.sampleRate * 0.012)
  const step = 2 * Math.PI * 68 / buffer.sampleRate
  // Work backwards so the reflection never feeds back into itself.
  for (let i = samples.length - 1; i >= delay; i--) {
    samples[i] = samples[i] * 0.96 + samples[i - delay] * (0.05 + 0.07 * Math.sin(i * step))
  }
}

function updateFades(log) {
  const remaining = log.scrollHeight - log.clientHeight - log.scrollTop
  log.style.setProperty('--fade-top', Math.min(18, Math.max(0, log.scrollTop)) + 'px')
  log.style.setProperty('--fade-bottom', Math.min(18, Math.max(0, remaining)) + 'px')
}

export function Jarvis({ history }) {
  const meter = useRef(null)
  const session = useRef(null)
  const log = useRef(null)
  const [messages, setMessages] = useState(history.current)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [muted, setMuted] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight
    updateFades(log.current)
  }, [messages])

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => updateFades(entry.target))
    observer.observe(log.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    function stop() {
      session.current?.abort()
      session.current = meter.current = null
      setBusy(false)
    }
    async function start() {
      stop()
      if (document.hidden) return
      const life = new AbortController()
      const { signal } = life
      session.current = life
      setError('')
      setStatus('CONNECTING')
      try {
        const context = new AudioContext({ sampleRate: 16000 })
        life.context = context
        signal.addEventListener('abort', () => context.close())
        const analyser = context.createAnalyser()
        analyser.fftSize = 1024
        meter.current = { analyser, samples: new Float32Array(1024) }
        const resume = () => context.resume().catch(() => {})
        document.addEventListener('pointerdown', resume, { signal })
        document.addEventListener('keydown', resume, { signal })
        if (muted) { setStatus('TEXT ONLY'); return }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation:true, noiseSuppression:true, autoGainControl:true }
        })
        const release = () => stream.getTracks().forEach(track => track.stop())
        if (signal.aborted) return release()
        signal.addEventListener('abort', release)
        stream.getAudioTracks()[0].onended = () => setMuted(true)
        resume()
        await context.audioWorklet.addModule('/listen.js')
        if (signal.aborted) return
        const mic = context.createMediaStreamSource(stream)
        const listener = new AudioWorkletNode(context, 'jarvis-listener')
        life.port = listener.port
        if (life.turn) life.port.postMessage(true)
        mic.connect(analyser)
        mic.connect(listener).connect(context.destination)
        listener.port.onmessage = ({ data }) => {
          if (signal.aborted || life.turn) return
          if (data === 'start') setStatus('LISTENING')
          else send(wave(data))
        }
        const ready = () => {
          if (!signal.aborted && !life.turn) setStatus(context.state === 'running' ? 'READY' : 'TAP TO ENABLE AUDIO')
        }
        context.onstatechange = ready
        ready()
      } catch {
        if (!signal.aborted) {
          if (!muted) setMuted(true)
          setStatus('TEXT ONLY')
        }
      }
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => { document.removeEventListener('visibilitychange', start); stop() }
  }, [muted])

  async function send(input) {
    const life = session.current
    if (!life || life.turn) return
    const turn = new AbortController()
    life.turn = turn
    const signal = AbortSignal.any([life.signal, turn.signal])
    life.port?.postMessage(true)
    setBusy(true)
    setError('')
    function append(role, content) {
      history.current = [...history.current, {role, content}].slice(-60)
      setMessages(history.current)
    }
    try {
      let text = input
      if (typeof input !== 'string') {
        setStatus('TRANSCRIBING')
        text = await request('listen', input, signal)
      }
      if (!text.trim()) return
      append('user', text.trim())
      setStatus('THINKING')
      const answer = await request('chat', {messages:history.current.slice(-15)}, signal)
      append('assistant', answer)
      const context = life.context
      if (!context) return
      setStatus('SYNTHESIZING')
      const mp3 = await request('speak', {text:answer.slice(0,2000)}, signal)
      const buffer = await context.decodeAudioData(mp3)
      signal.throwIfAborted()
      addSuitResonance(buffer)
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(meter.current.analyser)
      source.connect(context.destination)
      setStatus(context.state === 'running' ? 'SPEAKING' : 'TAP TO PLAY')
      await new Promise(resolve => {
        source.onended = resolve
        signal.addEventListener('abort', () => { source.stop(); resolve() }, {once:true})
        source.start()
      })
      await new Promise(resolve => setTimeout(resolve, 300))
    } catch {
      if (!signal.aborted) setError('REQUEST FAILED')
    } finally {
      if (!life.signal.aborted) {
        life.turn = null
        life.port?.postMessage(false)
        setStatus(life.port ? 'READY' : 'TEXT ONLY')
        setBusy(false)
      }
    }
  }

  return <>
    <Scene meter={meter} status={status}/>
    <section className="dialogue pn">
      <div className="pn-edge"/><div className="pn-fill"/>
      <div className="pn-in">
        <header className="pn-hd">
          <h2 className="pn-title">WAITING ON YOU</h2>
          <button className="lnk" disabled={busy} onClick={() => setMuted(!muted)}>
            {muted ? 'UNMUTE' : 'MUTE'}
          </button>
          <span className={error ? 'chip warn' : 'chip'} role="status">{error || status}</span>
        </header>
        <div className="pn-bd col">
          <div className="dialog-log" lang="zh-CN" ref={log} role="log" onScroll={e => updateFades(e.currentTarget)}>
            {!messages.length && <p><b>JARVIS</b>欢迎回来，sir。很高兴又和您一起工作。</p>}
            {messages.map(({ role, content }, i) => <p key={i} className={role}>
              <b>{role === 'user' ? 'YOU' : 'JARVIS'}</b>{content}
            </p>)}
          </div>
          <form className="cmd" onSubmit={event => {
            event.preventDefault()
            const field = event.currentTarget.elements.prompt
            if (busy || !field.value.trim()) return
            send(field.value)
            field.value = ''
          }}>
            <span className="lbl">›</span>
            <input name="prompt" aria-label="Message JARVIS" maxLength={2000} autoComplete="off"
              placeholder={muted ? 'Type a message…' : 'Speak or type a message…'}/>
            {busy ? <button className="btn no" type="button" onClick={() => session.current?.turn?.abort()}>STOP</button> :
              <button className="btn go" type="submit">SEND ↵</button>}
          </form>
        </div>
      </div>
      {['tl', 'tr', 'bl', 'br'].map(corner => <span key={corner} className={'bk ' + corner}/>)}
    </section>
  </>
}
