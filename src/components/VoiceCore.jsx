import React, { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiFetch } from '../lib/api'
import { AppIcon } from './ui/AppIcon'
import { HudButton } from './ui/HudButton'
import { MarkdownText } from './ui/MarkdownText'
import { formatBytes, getProfileDisplayName } from '../lib/formatters'
import { getExecutionModes } from '../lib/domain'
import { getSkinDisplay } from '../skins/registry'
import { useI18n } from '../lib/i18n'

const LazyScene = lazy(() =>
  import('../scene/Scene').then((m) => ({ default: m.Scene }))
)

function wave(samples) {
  const b = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(b)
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

function addResonance(buffer) {
  const samples = buffer.getChannelData(0)
  const delay = Math.round(buffer.sampleRate * 0.012)
  const step = (2 * Math.PI * 68) / buffer.sampleRate
  for (let i = samples.length - 1; i >= delay; i--) {
    samples[i] = samples[i] * 0.96 + samples[i - delay] * (0.05 + 0.07 * Math.sin(i * step))
  }
}

function updateFades(log) {
  if (!log) return
  const remaining = log.scrollHeight - log.clientHeight - log.scrollTop
  log.style.setProperty('--fade-top', Math.min(16, Math.max(0, log.scrollTop)) + 'px')
  log.style.setProperty('--fade-bottom', Math.min(16, Math.max(0, remaining)) + 'px')
}

function ExecModePicker({ value = 'guarded', onChange, disabled = false }) {
  const { tr } = useI18n()
  const executionModes = getExecutionModes(tr)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const current = executionModes.find((m) => m.value === value) || executionModes[1]

  useEffect(() => {
    if (!open) return
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrapRef} className={`cmd-mode-wrap${open ? ' open' : ''}`}>
      <button
        type="button"
        className={`cmd-mode-btn ${current.value}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={tr(`执行权限模式：${current.label} — ${current.desc}`, `Execution mode: ${current.label} — ${current.desc}`)}
        onClick={() => setOpen((v) => !v)}
      >
        <AppIcon name={current.icon} size={11} />
        <span>{current.label}</span>
        <AppIcon name="chevronDown" size={11} className={`cm-chev${open ? ' rot' : ''}`} />
      </button>

      {open && (
        <div className="cmd-mode-menu" role="listbox" aria-label={tr('选择执行权限模式', 'Select execution mode')}>
          {executionModes.map((mode) => {
            const active = mode.value === current.value
            return (
              <button
                key={mode.value}
                type="button"
                role="option"
                aria-selected={active}
                className={`cmd-mode-opt ${mode.value}${active ? ' on' : ''}`}
                onClick={() => {
                  setOpen(false)
                  if (mode.value !== current.value) onChange?.(mode.value)
                }}
              >
                <AppIcon name={mode.icon} size={13} className="cmo-ico" />
                <span className="cmo-text">
                  <b>{mode.label}</b>
                  <small>{mode.desc}</small>
                </span>
                {active && <AppIcon name="check" size={12} style={{ color: 'var(--signal-hi)', flex: 'none' }} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function VoiceWaveCanvas({ meter }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const BAR_COUNT = 36
    const bars = new Float32Array(BAR_COUNT)
    let freqBuf = new Uint8Array(512)
    let raf = 0
    let frame = 0
    let signal = '#3fd8f0'

    const syncColors = () => {
      const style = getComputedStyle(document.documentElement)
      signal = style.getPropertyValue('--signal').trim() || '#3fd8f0'
    }
    syncColors()

    const render = (now) => {
      const w = canvas.clientWidth || 320
      const h = canvas.clientHeight || 58
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const targetW = Math.round(w * dpr)
      const targetH = Math.round(h * dpr)
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      if (++frame % 30 === 0) syncColors()

      const audio = meter.current
      let energy = 0
      if (audio?.analyser) {
        const analyser = audio.analyser
        if (freqBuf.length !== analyser.frequencyBinCount) {
          freqBuf = new Uint8Array(analyser.frequencyBinCount)
        }
        analyser.getByteFrequencyData(freqBuf)
        let sum = 0
        const sampleBins = Math.min(96, freqBuf.length)
        for (let i = 1; i < sampleBins; i++) sum += freqBuf[i]
        energy = sum / (sampleBins * 255)
      }

      const t = now * 0.004
      const midY = h * 0.5
      const step = w / BAR_COUNT
      const barW = Math.min(3, Math.max(2, step * 0.42))
      const half = (BAR_COUNT - 1) / 2

      const maxBarHalf = h * 0.44
      for (let i = 0; i < BAR_COUNT; i++) {
        const dist = Math.abs(i - half) / half
        const envelope = Math.pow(1 - dist, 0.72)
        const binIdx = 2 + Math.floor(dist * Math.min(58, Math.max(12, freqBuf.length - 4)))
        const rawFreq = audio?.analyser ? (freqBuf[binIdx] || 0) / 255 : 0
        const ripple = 0.08 + 0.07 * Math.sin(t * 2.1 - dist * 5.2) + 0.05 * Math.cos(t * 1.4 + i * 0.45)
        const target = Math.min(1, (rawFreq * 1.35 + energy * 0.55 + ripple) * envelope)
        bars[i] += (target - bars[i]) * (target > bars[i] ? 0.34 : 0.16)
      }

      ctx.save()
      ctx.fillStyle = signal
      for (let i = 0; i < BAR_COUNT; i++) {
        const x = i * step + (step - barW) * 0.5
        const amp = Math.max(2, bars[i] * maxBarHalf)
        const dist = Math.abs(i - half) / half
        ctx.globalAlpha = 0.45 + 0.5 * (1 - dist) * Math.min(1, bars[i] * 1.4 + 0.2)
        ctx.beginPath()
        ctx.roundRect(x, midY - amp, barW, amp * 2, barW * 0.5)
        ctx.fill()
      }
      ctx.restore()

      raf = requestAnimationFrame(render)
    }

    raf = requestAnimationFrame(render)
    return () => cancelAnimationFrame(raf)
  }, [meter])

  return <canvas ref={canvasRef} className="voice-wave-canvas" aria-hidden="true" />
}

function getChatCacheKey(profileId) {
  return `aegis_chat_cache_${profileId || 'command'}`
}

function readChatCache(profileId) {
  try {
    const raw = localStorage.getItem(getChatCacheKey(profileId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.slice(-60) : []
  } catch {
    return []
  }
}

function writeChatCache(profileId, messages) {
  try {
    const slim = (Array.isArray(messages) ? messages : []).slice(-60).map((m) => ({
      role: m.role,
      content: m.content,
      ...(m.author ? { author: m.author } : {}),
      ...(Array.isArray(m.files) && m.files.length ? { files: m.files } : {}),
    }))
    localStorage.setItem(getChatCacheKey(profileId), JSON.stringify(slim))
  } catch {
    // ignore storage quota errors
  }
}

function clearChatCache(profileId) {
  try {
    localStorage.removeItem(getChatCacheKey(profileId))
  } catch {
    // ignore
  }
}

export function VoiceCore({ history, chatHistory = [], settings, activeProfile, activeSkin, actions, localSkills = [], onGoSkills, draftCommand, ttsEnabled = true, onToggleTts, onOpenSettings }) {
  const { locale, tr } = useI18n()
  const skinDisplay = getSkinDisplay(activeSkin, locale)
  const meter = useRef(null)
  const session = useRef(null)
  const log = useRef(null)
  const atBottom = useRef(true)
  const [dialogHeight, setDialogHeight] = useState(0)
  const [sceneHidden, setSceneHidden] = useState(false)
  const dragOffset = useRef(0)

  function resizeDialog(handle, height, dragging = false) {
    const panel = handle.parentElement
    const available = panel.parentElement.clientHeight
    const minimum = parseFloat(getComputedStyle(panel).minHeight)
    const collapsed = height <= minimum + 1
    setDialogHeight(collapsed ? 0 : Math.min(100, height / available * 100))
    if (height - minimum >= (available - minimum) * 0.14) setSceneHidden(true)
    else if (collapsed && !dragging) setSceneHidden(false)
  }

  const inputRef = useRef(null)
  const cmdWrapRef = useRef(null)
  const fileInputRef = useRef(null)
  const sendRef = useRef(null)
  const profileId = activeProfile?.id || 'command'
  const activeProfileIdRef = useRef(profileId)
  const hydratedProfileRef = useRef(new Set())
  const [messages, setMessages] = useState(() => {
    if (history.current?.length) return history.current
    const cached = readChatCache(profileId)
    if (cached.length) {
      history.current = cached
      return cached
    }
    return []
  })
  const [inputText, setInputText] = useState('')
  const [pendingAttachments, setPendingAttachments] = useState([])
  const [slashDismissed, setSlashDismissed] = useState(false)
  const [slashIndex, setSlashIndex] = useState(0)
  const [slashRect, setSlashRect] = useState(null)
  const [status, setStatus] = useState('IDLE')
  const [voicePhase, setVoicePhase] = useState('idle')
  const [pressed, setPressed] = useState(false)
  const [busy, setBusy] = useState(false)
  const muted = !ttsEnabled
  const [error, setError] = useState('')

  const speakerName = activeProfile?.id === 'command'
    ? settings.assistantName || 'KMOS'
    : getProfileDisplayName(activeProfile, locale)
  const userTitle = settings.userTitle || tr('指挥官', 'Commander')
  const idleLabel = muted ? tr('静音模式', 'Muted') : skinDisplay?.persona?.idleLabel || tr('按住空格对话', 'Hold Space to talk')
  const hasKey = Boolean(settings.hasDeepseekKey)
  const missingKeyTag = tr('未配置 API KEY', 'API KEY MISSING')

  useEffect(() => {
    if (activeProfileIdRef.current !== profileId) {
      activeProfileIdRef.current = profileId
      const cached = readChatCache(profileId)
      const next = Array.isArray(chatHistory) && chatHistory.length > 0 ? chatHistory : cached
      history.current = next
      setMessages(next)
      if (next.length > 0) writeChatCache(profileId, next)
      return
    }
    if (!hydratedProfileRef.current.has(profileId) && history.current.length === 0 && Array.isArray(chatHistory) && chatHistory.length > 0) {
      hydratedProfileRef.current.add(profileId)
      history.current = chatHistory
      setMessages(chatHistory)
      writeChatCache(profileId, chatHistory)
    }
  }, [profileId, chatHistory, history])

  useEffect(() => {
    if (hasKey && (error === '未配置 API KEY' || error === 'API KEY MISSING')) {
      setError('')
    }
  }, [hasKey, error])

  useEffect(() => {
    if (!error || error === '未配置 API KEY' || error === 'API KEY MISSING') return
    const timer = setTimeout(() => setError(''), 3200)
    return () => clearTimeout(timer)
  }, [error])

  useEffect(() => {
    if (log.current) {
      log.current.scrollTop = log.current.scrollHeight
      updateFades(log.current)
    }
  }, [messages])

  useEffect(() => {
    if (!log.current) return
    const observer = new ResizeObserver(([{ target }]) => {
      if (atBottom.current) target.scrollTop = target.scrollHeight
      updateFades(target)
    })
    observer.observe(log.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    function stop() {
      session.current?.abort()
      session.current = meter.current = null
      setBusy(false)
      setVoicePhase('idle')
    }
    function start() {
      stop()
      if (document.hidden) return
      const life = new AbortController()
      const { signal } = life
      session.current = life
      setError('')
      life.idle = idleLabel
      setStatus('IDLE')

      function finish(submit = false) {
        const recording = life.recording
        if (!recording) return
        life.recording = null
        setPressed(false)
        setVoicePhase('idle')
        if (recording.timer != null) {
          clearTimeout(recording.timer)
          recording.timer = null
          if (!signal.aborted) setStatus('IDLE')
          return
        }
        if (recording.readyTimer != null) {
          clearTimeout(recording.readyTimer)
          recording.readyTimer = null
        }
        recording.release?.()
        if (signal.aborted) return
        setStatus('IDLE')
        if (submit && recording.ready && recording.length >= 1600) {
          sendRef.current?.(wave(recording.samples.subarray(0, recording.length)))
        }
      }

      function interrupt() {
        life.turn?.abort()
        life.turn = null
        window.speechSynthesis?.cancel?.()
        setBusy(false)
        setError('')
      }

      document.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'Escape' || event.repeat) return
          finish()
          interrupt()
          setStatus('IDLE')
        },
        { signal, capture: true }
      )

      try {
        const context = new AudioContext({ sampleRate: 16000 })
        life.context = context
        signal.addEventListener('abort', () => context.close())
        const analyser = context.createAnalyser()
        analyser.fftSize = 1024
        meter.current = { analyser, samples: new Float32Array(1024) }
        const resume = (event) => {
          if (event.key !== 'Escape') context.resume().catch(() => {})
        }
        document.addEventListener('pointerdown', resume, { signal })
        document.addEventListener('keydown', resume, { signal })
        if (muted) return

        let moduleReady
        const isEditing = (target) =>
          target.isContentEditable || target.closest?.('input, textarea, select, [role="textbox"]')

        function begin(event) {
          if (
            event.code !== 'Space' ||
            event.isComposing ||
            event.defaultPrevented ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            isEditing(event.target) ||
            event.target.closest?.('button, [role="button"]')
          )
            return
          event.preventDefault()
          if (event.repeat || life.recording) return
          const recording = { length: 0, ready: false, timer: null, readyTimer: null }
          life.recording = recording
          setPressed(true)
          setError('')
          setVoicePhase('preparing')
          setStatus('PREPARING')
          recording.timer = setTimeout(() => record(recording), 60)
        }

        async function record(recording) {
          recording.timer = null
          interrupt()
          setVoicePhase('preparing')
          setStatus('PREPARING')
          try {
            if (context.state === 'suspended') {
              await context.resume().catch(() => {})
            }
            if (life.recording !== recording) return
            moduleReady ??= context.audioWorklet.addModule('/listen.js')
            await moduleReady
            if (life.recording !== recording) return
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            })
            const release = () => stream.getTracks().forEach((track) => track.stop())
            if (life.recording !== recording) return release()
            recording.release = release
            const mic = context.createMediaStreamSource(stream)
            const listener = new AudioWorkletNode(context, 'aegis-listener')
            recording.release = () => {
              release()
              mic.disconnect()
              listener.disconnect()
              listener.port.close()
            }
            const markReady = () => {
              if (life.recording !== recording || recording.ready) return
              recording.ready = true
              if (recording.readyTimer != null) {
                clearTimeout(recording.readyTimer)
                recording.readyTimer = null
              }
              setVoicePhase('listening')
              setStatus('LISTENING')
            }
            const samples = (recording.samples = new Float32Array(16000 * 60))
            listener.port.onmessage = ({ data }) => {
              if (life.recording !== recording) return
              markReady()
              if (recording.length + data.length > samples.length) {
                finish()
                setError(tr('最长 60 秒', 'Max 60s'))
                return
              }
              samples.set(data, recording.length)
              recording.length += data.length
            }
            mic.connect(analyser)
            mic.connect(listener).connect(context.destination)
            recording.readyTimer = setTimeout(markReady, 120)
          } catch {
            if (life.recording !== recording) return
            moduleReady = null
            finish()
            setError(tr('麦克风不可用', 'Microphone unavailable'))
          }
        }
        document.addEventListener('keydown', begin, { signal })
        window.addEventListener('keyup', (event) => {
          if (event.code === 'Space') finish(true)
        }, { signal })
        window.addEventListener('blur', () => finish(), { signal })
        signal.addEventListener('abort', () => finish())
      } catch {
        if (!signal.aborted) {
          setStatus('IDLE')
        }
      }
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => {
      document.removeEventListener('visibilitychange', start)
      stop()
    }
  }, [muted, idleLabel, tr])

  const isImageFile = (file) =>
    Boolean(file && (file.type?.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name || '')))

  const addAttachmentFiles = (fileList) => {
    const incoming = Array.from(fileList || []).filter(Boolean)
    if (!incoming.length) return
    const MAX_BYTES = 15 * 1024 * 1024
    const MAX_COUNT = 6
    incoming.slice(0, MAX_COUNT).forEach((file) => {
      if (file.size > MAX_BYTES) {
        setError(tr('单个附件不能超过 15MB', 'Each attachment must be under 15 MB'))
        return
      }
      const isImg = isImageFile(file)
      const reader = new FileReader()
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : ''
        if (!result) return
        const base64 = result.replace(/^data:[^;]+;base64,/, '')
        setPendingAttachments((prev) => {
          if (prev.length >= MAX_COUNT) return prev
          return [
            ...prev,
            {
              id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              kind: isImg ? 'image' : 'file',
              name: file.name || (isImg ? 'image.png' : 'attachment'),
              mimeType: file.type || (isImg ? 'image/png' : 'application/octet-stream'),
              size: file.size || 0,
              data: base64,
              previewUrl: isImg ? result : null,
            },
          ].slice(0, MAX_COUNT)
        })
      }
      reader.readAsDataURL(file)
    })
  }

  async function send(input, attachments = []) {
    const life = session.current
    if (!life || life.turn) return

    const attachedImages = attachments.filter((item) => item.kind === 'image')
    const attachedFiles = attachments.filter((item) => item.kind !== 'image')

    function append(role, content, author, imgs, files) {
      history.current = [...history.current, { role, content, author, images: imgs, files }].slice(-60)
      setMessages(history.current)
      writeChatCache(profileId, history.current)
    }

    if (typeof input === 'string' && attachments.length === 0) {
      const trimmedCmd = input.trim()
      if (/^\/(?:new|clear|reset|新对话)$/i.test(trimmedCmd)) {
        setBusy(true)
        setError('')
        try {
          await actions.newChat(activeProfile?.id)
          clearChatCache(profileId)
          history.current = [
            { role: 'assistant', content: tr('已开启新对话，当前上下文已重置。', 'Started a new conversation. Context has been reset.'), author: speakerName },
          ]
          setMessages(history.current)
          writeChatCache(profileId, history.current)
        } catch (e) {
          setError(e?.message || tr('重置对话失败', 'Failed to reset conversation'))
        } finally {
          setBusy(false)
          setStatus('IDLE')
        }
        return
      }
      const compactMatch = trimmedCmd.match(/^\/(?:compact|compress|压缩)(?:\s+([\s\S]*))?$/i)
      if (compactMatch) {
        if (!hasKey) {
          append('assistant', tr('尚未配置大语言模型 API Key，无法执行上下文压缩。', 'LLM API key is not configured. Cannot compact context.'), speakerName)
          setError(missingKeyTag)
          return
        }
        setBusy(true)
        setError('')
        setStatus('COMPACTING')
        try {
          const instructions = (compactMatch[1] || '').trim()
          const res = await actions.compactChat(activeProfile?.id, instructions)
          const detail =
            res?.ok && res?.summary
              ? `${res.message}\n\n${tr('摘要预览：', 'Summary preview: ')}${res.summary.slice(0, 260)}${res.summary.length > 260 ? '…' : ''}`
              : res?.message || tr('当前对话暂无需压缩。', 'No compaction needed right now.')
          append('assistant', detail, speakerName)
        } catch (e) {
          const msg = e?.message || tr('上下文压缩失败', 'Context compaction failed')
          setError(msg)
          append('assistant', msg, speakerName)
        } finally {
          setBusy(false)
          setStatus('IDLE')
        }
        return
      }
    }

    if (!hasKey && !(attachedImages.length > 0 && settings.hasVisionKey && settings.visionModel)) {
      append(
        'assistant',
        tr(
          '尚未配置大语言模型 API Key，请点击右上角「设置 → 模型」完成配置后开始对话。',
          'LLM API key is not configured yet. Click Settings → Models in the top-right corner to get started.'
        ),
        speakerName
      )
      setError(missingKeyTag)
      return
    }

    const turn = new AbortController()
    life.turn = turn
    const signal = AbortSignal.any([life.signal, turn.signal])
    setBusy(true)
    setError('')
    try {
      let text = input
      if (typeof input !== 'string') {
        setStatus('TRANSCRIBING')
        const asr = await apiFetch('/api/voice/listen', { method: 'POST', body: input, signal })
        if (asr.fallback) {
          setError(
            asr.error ||
              (settings.hasMinimaxKey
                ? tr('语音识别服务异常', 'ASR service error')
                : tr('请配置 MiniMax 语音密钥', 'Configure MiniMax voice key'))
          )
          return
        }
        if (!asr.text || !asr.text.trim()) {
          setError(tr('未识别到语音，请重试', 'No speech detected. Try again.'))
          return
        }
        text = asr.text
      }
      signal.throwIfAborted()
      const finalText =
        text.trim() ||
        (attachedFiles.length && attachedImages.length
          ? tr('请帮我分析这些图片和附件。', 'Please analyze these images and attachments.')
          : attachedFiles.length
            ? tr('请帮我读取并分析这些附件。', 'Please read and analyze these attachments.')
            : attachedImages.length
              ? tr('请帮我分析这张图片。', 'Please analyze this image.')
              : '')
      if (!finalText) return
      const payloadImages = attachedImages.map(({ data, mimeType, name }) => ({ data, mimeType, name }))
      const payloadFiles = attachedFiles.map(({ data, mimeType, name, size }) => ({ data, mimeType, name, size }))
      append(
        'user',
        finalText,
        undefined,
        attachedImages.map((im) => im.previewUrl),
        attachedFiles.map((f) => ({ name: f.name, size: f.size }))
      )
      setStatus('THINKING')
      const result = await actions.sendChat(
        history.current.slice(-15).map(({ role, content }) => ({ role, content })),
        activeProfile?.id,
        payloadImages,
        payloadFiles
      )
      signal.throwIfAborted()
      append('assistant', result.text, speakerName)
      if (!muted) {
        setStatus('SYNTHESIZING')
        try {
          const res = await apiFetch('/api/voice/speak', {
            method: 'POST',
            body: JSON.stringify({
              text: result.text,
              speed: activeSkin?.audio?.voiceSpeed,
              pitch: activeSkin?.audio?.voicePitch,
            }),
            rawResponse: true,
            signal,
          })
          const ctype = res.headers.get('content-type') || ''
          if (ctype.includes('audio/')) {
            const mp3 = await res.arrayBuffer()
            const context = life.context
            if (context) {
              const buffer = await context.decodeAudioData(mp3)
              signal.throwIfAborted()
              if (activeSkin?.audio?.resonance) addResonance(buffer)
              const source = context.createBufferSource()
              source.buffer = buffer
              if (meter.current?.analyser) source.connect(meter.current.analyser)
              source.connect(context.destination)
              setStatus('SPEAKING')
              await new Promise((resolve) => {
                source.onended = resolve
                signal.addEventListener('abort', () => { source.stop(); resolve() }, { once: true })
                source.start()
              })
            }
          }
        } catch {
          // Speech synthesis optional on transient errors
        }
      }
    } catch (e) {
      if (!signal.aborted) {
        setError(e?.message || tr('请求失败', 'Request failed'))
        append('assistant', e?.message || tr('连接引擎失败，请检查 API 配置。', 'Failed to reach engine. Check API settings.'), speakerName)
      }
    } finally {
      if (!life.signal.aborted && life.turn === turn) {
        life.turn = null
        setStatus('IDLE')
        setBusy(false)
      }
    }
  }

  sendRef.current = send

  useEffect(() => {
    if (!draftCommand?.text) return
    setInputText(draftCommand.text)
    setSlashDismissed(false)
    setTimeout(() => inputRef.current?.focus(), 40)
  }, [draftCommand?.seq])

  const builtinCommands = [
    {
      id: 'builtin:new',
      slug: 'new',
      name: tr('开启新对话', 'New Conversation'),
      description: tr('清空当前分身会话上下文，开启全新对话（也可用 /clear /新对话）', 'Clear current profile context and start fresh (also /clear /reset)'),
      agent: 'builtin',
      agentLabel: tr('内置命令', 'Built-in'),
      aliases: ['new', 'reset', 'clear', '新对话'],
    },
    {
      id: 'builtin:compact',
      slug: 'compact',
      name: tr('压缩上下文', 'Compact Context'),
      description: tr('调用 Pi 原生压缩算法总结历史消息并释放上下文窗口（可选附带保留重点）', 'Summarize history via Pi compaction to free context window'),
      agent: 'builtin',
      agentLabel: tr('内置命令', 'Built-in'),
      aliases: ['compact', 'compress', '压缩'],
    },
    {
      id: 'builtin:w',
      slug: 'w',
      name: tr('新建工作台', 'New Workbench Widget'),
      description: tr('让智能体按你的描述创建独立工作台小组件（如 /w 帮我新建一个新闻收集器）', 'Ask the agent to create a custom widget (e.g. /w create a news feed)'),
      agent: 'builtin',
      agentLabel: tr('内置命令', 'Built-in'),
      aliases: ['w', 'workbench', '工作台'],
    },
  ]

  const dedupedSkills = (() => {
    const map = new Map()
    const sorted = [
      ...(localSkills || []).filter((s) => s.agent === 'aegis'),
      ...(localSkills || []).filter((s) => s.agent !== 'aegis'),
    ]
    for (const sk of sorted) {
      const key = (sk.slug || sk.name || '').toLowerCase()
      if (key && !map.has(key)) map.set(key, sk)
    }
    return [...builtinCommands, ...map.values()]
  })()

  const slashMatch = inputText.match(/^\/([^\s]*)$/)
  const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : ''
  const slashOpen = Boolean(slashMatch) && !slashDismissed
  const matchedSkills = slashOpen
    ? dedupedSkills.filter((sk) => {
        if (!slashQuery) return true
        const extra = Array.isArray(sk.aliases) ? sk.aliases.join(' ') : ''
        return `${sk.slug} ${sk.name} ${sk.description} ${extra}`.toLowerCase().includes(slashQuery)
      })
    : []

  useEffect(() => {
    setSlashIndex(0)
  }, [slashQuery, slashOpen])

  useEffect(() => {
    if (!slashOpen) {
      setSlashRect(null)
      return
    }
    const update = () => {
      const rect = cmdWrapRef.current?.getBoundingClientRect()
      if (!rect) return
      setSlashRect({ left: rect.left, width: rect.width, top: rect.top })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [slashOpen, pendingAttachments.length])

  const pickSkill = (sk) => {
    setInputText(`/${sk.slug} `)
    setSlashDismissed(true)
    inputRef.current?.focus()
  }

  const chipStatus =
    error ||
    (status === 'PREPARING'
      ? tr('准备麦克风…', 'Preparing mic…')
      : status === 'LISTENING'
        ? tr('请开始讲话', 'Listening')
        : status === 'TRANSCRIBING'
          ? tr('语音识别中', 'Transcribing')
          : status === 'THINKING'
            ? tr('思考中', 'Thinking')
            : status === 'COMPACTING'
              ? tr('压缩上下文中', 'Compacting')
              : status === 'SYNTHESIZING'
                ? tr('语音合成中', 'Synthesizing')
                : status === 'SPEAKING'
                  ? tr('播报中', 'Speaking')
                  : idleLabel)

  return (
    <div className="center-stage" style={{ '--dialog-height': dialogHeight + '%' }}>
      <Suspense fallback={<div className="reactor" aria-hidden="true" />}>
        <LazyScene hidden={sceneHidden} meter={meter} status={status === 'IDLE' ? idleLabel : status} pressed={pressed && voicePhase === 'preparing'} />
      </Suspense>

      <section
        className="dialogue pn live"
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes('Files')) e.preventDefault()
        }}
        onDrop={(e) => {
          const files = e.dataTransfer?.files
          if (files?.length) {
            e.preventDefault()
            addAttachmentFiles(files)
          }
        }}
      >
        <div className="pn-edge" />
        <div className="pn-fill" />
        <div
          className="dialog-resize"
          role="separator"
          aria-label={tr('调整对话框高度', 'Resize dialog height')}
          aria-orientation="horizontal"
          aria-valuenow={Math.round(dialogHeight)}
          tabIndex={0}
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return
            e.currentTarget.setPointerCapture(e.pointerId)
            dragOffset.current = e.clientY - e.currentTarget.getBoundingClientRect().top
          }}
          onPointerMove={(e) => {
            const handle = e.currentTarget
            if (!handle.hasPointerCapture(e.pointerId)) return
            resizeDialog(handle, handle.parentElement.getBoundingClientRect().bottom - e.clientY + dragOffset.current, true)
          }}
          onLostPointerCapture={() => { if (!dialogHeight) setSceneHidden(false) }}
          onKeyDown={(e) => {
            const handle = e.currentTarget
            if (e.key === 'Home') resizeDialog(handle, 0)
            else if (e.key === 'End') resizeDialog(handle, Infinity)
            else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              resizeDialog(handle, handle.parentElement.clientHeight + (e.key === 'ArrowUp' ? 32 : -32))
            } else return
            e.preventDefault()
          }}
        />
        <div className="pn-in">
          <header className="pn-hd">
            <AppIcon name={activeProfile?.icon || 'command'} size={13} className="pn-ico" />
            <h2 className="pn-title">
              {activeProfile?.id === 'command'
                ? tr(`主控对话 · ${speakerName}`, `Master Chat · ${speakerName}`)
                : tr(`分身对话 · ${speakerName}`, `Profile Chat · ${speakerName}`)}
            </h2>
            {!hasKey ? (
              <button type="button" className="chip warn" style={{ cursor: 'pointer', background: 'none' }} onClick={onOpenSettings}>
                {tr('需配置密钥', 'Key Needed')}
              </button>
            ) : (
              <span className="m9" style={{ color: 'var(--signal)' }}>{settings.deepseekModel}</span>
            )}
            <button
              type="button"
              className="icon-btn"
              disabled={busy}
              onClick={onToggleTts}
              title={muted ? tr('开启 AI 语音朗读', 'Enable AI voice output') : tr('静音 AI 语音朗读', 'Mute AI voice output')}
            >
              <AppIcon name={muted ? 'volumeOff' : 'volumeOn'} size={13} />
            </button>
            <span className={error ? 'chip warn' : 'chip'} role="status">
              {chipStatus}
            </span>
          </header>
          <div className="pn-bd col" style={{ gap: 6 }}>
            <div className="dialog-log" lang={locale === 'en' ? 'en' : 'zh-CN'} ref={log} role="log" onScroll={({ currentTarget }) => {
              atBottom.current = currentTarget.scrollHeight - currentTarget.clientHeight - currentTarget.scrollTop < 1
              updateFades(currentTarget)
            }}>
              {!messages.length && (
                <div className="dialog-msg assistant">
                  <span className="dialog-author">{speakerName}</span>
                  <div className="dialog-body">
                    {hasKey
                      ? tr(
                          `${skinDisplay?.persona?.greeting || '系统在线。'} ${userTitle}，当前对话对象为「${speakerName}」。`,
                          `${skinDisplay?.persona?.greeting || 'Systems online.'} ${userTitle}, you are speaking with ${speakerName}.`
                        )
                      : tr(
                          '请先在右上角「设置 → 模型」填入大语言模型 API Key（及可选 MiniMax 语音密钥），即可启动完整 Pi 多智能体与语音交互。',
                          'Open Settings → Models in the top-right corner and add an LLM API key (plus optional MiniMax voice key) to enable full Pi multi-agent chat and voice.'
                        )}
                  </div>
                </div>
              )}
              {messages.map(({ role, content, author, images, files }, i) => (
                <div key={i} className={`dialog-msg ${role}`}>
                  <span className="dialog-author">{role === 'user' ? tr('我', 'You') : author || speakerName}</span>
                  <div className="dialog-body">
                    {Array.isArray(images) && images.length > 0 && (
                      <div className="msg-imgs">
                        {images.map((src, idx) => (
                          <img key={idx} src={src} alt="" className="msg-img" />
                        ))}
                      </div>
                    )}
                    {Array.isArray(files) && files.length > 0 && (
                      <div className="msg-files">
                        {files.map((f, idx) => (
                          <span key={idx} className="msg-file-chip" title={f.name}>
                            <AppIcon name="file" size={11} />
                            <span className="file-chip-name">{f.name}</span>
                            {f.size > 0 && <span className="file-chip-size">{formatBytes(f.size)}</span>}
                          </span>
                        ))}
                      </div>
                    )}
                    {role === 'user' ? content : <MarkdownText content={content} />}
                  </div>
                </div>
              ))}
            </div>

            <div className="cmd-wrap" ref={cmdWrapRef}>
              {slashOpen && slashRect && createPortal(
                <div
                  className="slash-menu slash-menu-portal"
                  role="listbox"
                  aria-label={tr('斜杠技能列表', 'Slash commands')}
                  style={{
                    position: 'fixed',
                    left: `${Math.round(slashRect.left)}px`,
                    width: `${Math.round(slashRect.width)}px`,
                    bottom: `${Math.max(12, Math.round(window.innerHeight - slashRect.top + 6))}px`,
                    maxHeight: `${Math.min(280, Math.max(150, Math.round(slashRect.top - 56)))}px`,
                  }}
                >
                  <div className="slash-hd">
                    <span>{tr('斜杠技能指令 · ↑↓ 选择 · Enter / Tab 填入', 'Slash commands · ↑↓ navigate · Enter / Tab insert')}</span>
                    {onGoSkills && (
                      <button type="button" className="lnk" onClick={onGoSkills}>
                        {tr('管理技能 →', 'Manage Skills →')}
                      </button>
                    )}
                  </div>
                  <div className="scroll-y col" style={{ gap: 2, maxHeight: '100%', flex: 1, minHeight: 0 }}>
                    {matchedSkills.length === 0 ? (
                      <div className="empty-sm" style={{ minHeight: 44, padding: '8px 10px' }}>
                        <span>{tr('未找到匹配的本机技能', 'No matching local skills')}</span>
                        {onGoSkills && (
                          <button type="button" className="lnk" style={{ marginLeft: 8 }} onClick={onGoSkills}>
                            {tr('前往技能市场', 'Browse SkillHub')}
                          </button>
                        )}
                      </div>
                    ) : (
                      matchedSkills.map((sk, idx) => (
                        <button
                          key={sk.id || sk.slug}
                          type="button"
                          role="option"
                          aria-selected={idx === slashIndex}
                          className={`slash-item${idx === slashIndex ? ' on' : ''}`}
                          onMouseEnter={() => setSlashIndex(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault()
                            pickSkill(sk)
                          }}
                        >
                          <div className="slash-item-top">
                            <span className="slash-slug">/{sk.slug}</span>
                            <b className="ell">{sk.name}</b>
                            <span className="tag" style={{ marginLeft: 'auto', color: sk.agent === 'builtin' ? 'var(--signal-hi)' : undefined }}>
                              {sk.agent === 'aegis' ? tr('已挂载', 'Mounted') : sk.agentLabel}
                            </span>
                          </div>
                          <div className="slash-item-desc ell">{sk.description}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>,
                document.body
              )}

              {pendingAttachments.length > 0 && (
                <div className="img-preview-strip">
                  {pendingAttachments.map((att) =>
                    att.kind === 'image' ? (
                      <div key={att.id} className="img-thumb" title={att.name}>
                        <img src={att.previewUrl} alt={att.name} />
                        <button
                          type="button"
                          className="img-thumb-del"
                          aria-label={tr('移除图片', 'Remove image')}
                          onClick={() => setPendingAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                        >
                          <AppIcon name="close" size={10} />
                        </button>
                      </div>
                    ) : (
                      <div key={att.id} className="file-chip" title={att.name}>
                        <AppIcon name="file" size={12} style={{ flex: 'none', color: 'var(--signal-dim)' }} />
                        <span className="file-chip-name">{att.name}</span>
                        {att.size > 0 && <span className="file-chip-size">{formatBytes(att.size)}</span>}
                        <button
                          type="button"
                          className="file-chip-del"
                          aria-label={tr('移除附件', 'Remove attachment')}
                          onClick={() => setPendingAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                        >
                          <AppIcon name="close" size={10} />
                        </button>
                      </div>
                    )
                  )}
                </div>
              )}

              <form
                className="cmd"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (slashOpen && matchedSkills.length > 0) {
                    pickSkill(matchedSkills[slashIndex] || matchedSkills[0])
                    return
                  }
                  if (busy || session.current?.recording || (!inputText.trim() && !pendingAttachments.length)) return
                  send(inputText, pendingAttachments)
                  setInputText('')
                  setPendingAttachments([])
                  setSlashDismissed(false)
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    addAttachmentFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  className="icon-x"
                  title={tr('添加附件（图片、文档、代码等）', 'Attach files (images, docs, code, etc.)')}
                  aria-label={tr('添加附件', 'Attach file')}
                  onClick={() => fileInputRef.current?.click()}
                  style={{ flex: 'none' }}
                >
                  <AppIcon name="add" size={15} style={{ color: 'var(--signal-dim)' }} />
                </button>
                <textarea
                  rows={1}
                  ref={inputRef}
                  name="prompt"
                  aria-label={tr('发送指令', 'Send prompt')}
                  maxLength={2000}
                  autoComplete="off"
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value)
                    setSlashDismissed(false)
                  }}
                  onPaste={(e) => {
                    const items = Array.from(e.clipboardData?.items || [])
                    const pastedFiles = items
                      .filter((it) => it.kind === 'file')
                      .map((it) => it.getAsFile())
                      .filter(Boolean)
                    if (pastedFiles.length > 0) {
                      addAttachmentFiles(pastedFiles)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      e.currentTarget.form.requestSubmit()
                      return
                    }
                    if (!slashOpen) return
                    if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      if (matchedSkills.length) setSlashIndex((i) => (i + 1) % matchedSkills.length)
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      if (matchedSkills.length) setSlashIndex((i) => (i - 1 + matchedSkills.length) % matchedSkills.length)
                    } else if (e.key === 'Tab' && matchedSkills.length > 0) {
                      e.preventDefault()
                      pickSkill(matchedSkills[slashIndex] || matchedSkills[0])
                    } else if (e.key === 'Escape') {
                      e.preventDefault()
                      e.stopPropagation()
                      setSlashDismissed(true)
                    }
                  }}
                  placeholder={hasKey
                    ? tr(`向「${speakerName}」发号施令，输入 / 调技能或 /new /compact /w…`, `Message ${speakerName}, type / for skills or /new /compact /w…`)
                    : tr('请先配置密钥以启用智能对话…', 'Configure an API key to start chatting…')}
                />
                <ExecModePicker
                  value={settings.executionMode || 'guarded'}
                  onChange={(mode) => actions.updateSettings({ executionMode: mode })}
                />
                {busy ? (
                  <HudButton variant="danger" size="xs" icon="stop" onClick={() => session.current?.turn?.abort()}>
                    {tr('停止', 'Stop')}
                  </HudButton>
                ) : (
                  <HudButton type="submit" variant="primary" size="xs" icon="send">
                    {tr('发送', 'Send')}
                  </HudButton>
                )}
              </form>
            </div>
          </div>
        </div>
        {voicePhase !== 'idle' && (
          <div className={`voice-overlay ${voicePhase}`} role="status" aria-live="polite">
            {voicePhase === 'preparing' ? (
              <>
                <div className="vo-ring">
                  <span className="vo-ring-outer" aria-hidden="true" />
                  <AppIcon name="loader" size={18} className="spin" />
                </div>
                <div className="vo-title">{tr('正在准备语音通道…', 'Preparing voice channel…')}</div>
                <div className="vo-sub">{tr('请稍候，保持按住空格键', 'Hold Space while initializing')}</div>
              </>
            ) : (
              <>
                <VoiceWaveCanvas meter={meter} />
                <div className="vo-title">
                  <AppIcon name="mic" size={13} />
                  <span>{tr('正在聆听 · 请开始说话', 'Listening · Speak now')}</span>
                </div>
                <div className="vo-sub">{tr('松开空格发送 · 按 ESC 取消', 'Release Space to send · ESC to cancel')}</div>
              </>
            )}
          </div>
        )}
        {['tl', 'tr', 'bl', 'br'].map((corner) => (
          <span key={corner} className={`bk ${corner}`} />
        ))}
      </section>
    </div>
  )
}
