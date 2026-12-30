import React, { useEffect, useRef } from 'react'
import { Meter, Panel } from '../ui/Panel'
import { formatTelemetrySource } from '../../lib/formatters'
import { useI18n } from '../../lib/i18n'
import { useTelemetry } from '../../store/telemetryStore'

/**
 * Minimalist single-curve live scrolling CPU line driven by real host cpuPercent.
 * No box lines, no reference gridlines, no filled rectangle — just one clean smooth curve.
 */
function CpuLiveCurve({ cpuPercent }) {
  const canvasRef = useRef(null)
  const targetRef = useRef(cpuPercent)
  const currentRef = useRef(cpuPercent)
  const samplesRef = useRef(new Array(72).fill(cpuPercent))
  targetRef.current = cpuPercent

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let raf = 0
    let lastFrame = 0
    let lastPush = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.round(rect.width * dpr))
      canvas.height = Math.max(1, Math.round(rect.height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const draw = (now) => {
      raf = requestAnimationFrame(draw)
      if (document.hidden || now - lastFrame < 32) return
      const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0.033
      lastFrame = now

      currentRef.current += (targetRef.current - currentRef.current) * Math.min(1, dt * 3.8)

      if (now - lastPush >= 50) {
        lastPush = now
        const arr = samplesRef.current
        arr.shift()
        const wave = Math.sin(now * 0.008) * Math.max(0.3, currentRef.current * 0.035)
        arr.push(Math.max(0, Math.min(100, currentRef.current + wave)))
      }

      const rect = canvas.getBoundingClientRect()
      const w = rect.width
      const h = rect.height
      if (w <= 2 || h <= 2) return

      const styles = getComputedStyle(document.documentElement)
      const signal = styles.getPropertyValue('--signal').trim() || '#3FD8F0'
      const warn = styles.getPropertyValue('--warn').trim() || '#FFB547'
      const lineCol = targetRef.current >= 80 ? warn : signal

      ctx.clearRect(0, 0, w, h)

      const pts = samplesRef.current
      const pad = 4
      const usableH = Math.max(4, h - pad * 2)
      const stepX = w / (pts.length - 1)
      const yOf = (v) => pad + usableH * (1 - v / 100)

      ctx.beginPath()
      ctx.moveTo(0, yOf(pts[0]))
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (i * stepX + (i + 1) * stepX) / 2
        const yc = (yOf(pts[i]) + yOf(pts[i + 1])) / 2
        ctx.quadraticCurveTo(i * stepX, yOf(pts[i]), xc, yc)
      }
      ctx.lineTo((pts.length - 1) * stepX, yOf(pts[pts.length - 1]))
      ctx.strokeStyle = lineCol
      ctx.lineWidth = 1.4
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()
    }

    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
}

function formatUptime(secs, tr) {
  const total = Math.max(0, Math.floor(Number(secs) || 0))
  if (total <= 0) return '—'
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const mins = Math.floor((total % 3600) / 60)
  if (days > 0) return tr(`${days}天 ${hours}时`, `${days}d ${hours}h`)
  if (hours > 0) return tr(`${hours}小时 ${mins}分`, `${hours}h ${mins}m`)
  return tr(`${Math.max(1, mins)}分钟`, `${Math.max(1, mins)}m`)
}

export function TelemetryWidget({ telemetry: telemetryProp, compact = false }) {
  const liveTelemetry = useTelemetry()
  const telemetry = telemetryProp || liveTelemetry
  const { tr } = useI18n()
  const memPct = Math.round((telemetry.memUsedGb / Math.max(1, telemetry.memTotalGb)) * 100)
  const hasDisk = Number(telemetry.diskTotalGb) > 0
  const diskPct = hasDisk
    ? Math.max(0, Math.min(100, Number(telemetry.diskPercent) || Math.round((telemetry.diskUsedGb / telemetry.diskTotalGb) * 100)))
    : 0
  const loadVal = Number(telemetry.loadAvg1m || 0)
  const loadLabel = loadVal > 0 ? loadVal.toFixed(2) : '—'
  const diskFreeLabel = hasDisk ? `${telemetry.diskFreeGb} GB` : '—'

  return (
    <div className="col" style={{ gap: compact ? 7 : 11, height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, flex: 'none', minWidth: 66 }}>
          <span className="n22 tab" style={{ color: telemetry.cpuPercent >= 80 ? 'var(--warn)' : 'var(--signal-hi)' }}>
            {telemetry.cpuPercent}%
          </span>
          <span className="lbl">CPU</span>
        </div>
        <div style={{ flex: 1, minWidth: 0, height: 32, overflow: 'hidden' }}>
          <CpuLiveCurve cpuPercent={telemetry.cpuPercent} />
        </div>
      </div>

      <div className="col" style={{ gap: 3 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span className="lbl">{tr(`处理器 (${telemetry.cpuCount} 核)`, `Processor (${telemetry.cpuCount} cores)`)}</span>
          <span className="m10 tab">{telemetry.cpuPercent}%</span>
        </div>
        <Meter percent={telemetry.cpuPercent} segments={24} warnAt={80} />
      </div>

      <div className="col" style={{ gap: 3 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span className="lbl">{tr('内存占用', 'Memory')}</span>
          <span className="m10 tab">{telemetry.memUsedGb} / {telemetry.memTotalGb} GB</span>
        </div>
        <Meter percent={memPct} segments={24} warnAt={82} />
      </div>

      <div className="col" style={{ gap: 3 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span className="lbl">{tr('磁盘存储', 'Disk Storage')}</span>
          <span className="m10 tab">
            {hasDisk ? `${telemetry.diskUsedGb} / ${telemetry.diskTotalGb} GB` : tr('采集中…', 'Loading…')}
          </span>
        </div>
        <Meter percent={diskPct} segments={24} warnAt={85} />
      </div>

      <div className="telem-meta-grid">
        <div className="telem-meta-cell">
          <span className="lbl">{tr('系统负载', 'Load Avg')}</span>
          <span className="telem-meta-val tab">{loadLabel}</span>
        </div>
        <div className="telem-meta-cell">
          <span className="lbl">{tr('磁盘可用', 'Disk Free')}</span>
          <span className="telem-meta-val tab">{diskFreeLabel}</span>
        </div>
        <div className="telem-meta-cell">
          <span className="lbl">{tr('运行时长', 'Uptime')}</span>
          <span className="telem-meta-val tab">{formatUptime(telemetry.uptimeSecs, tr)}</span>
        </div>
      </div>

      <div className="gap m9" style={{ color: 'var(--muted)', marginTop: 'auto' }}>
        <span className="ell">{telemetry.cpuBrand}</span>
        <span style={{ marginLeft: 'auto', color: 'var(--second)' }}>{telemetry.source}</span>
      </div>
    </div>
  )
}

export function TelemetryPanel({ compact = false, action }) {
  const telemetry = useTelemetry()
  const { locale, tr } = useI18n()
  return (
    <Panel
      title={tr('系统遥测', 'Telemetry')}
      icon="telemetry"
      chip={formatTelemetrySource(telemetry.source, locale)}
      action={action}
    >
      <TelemetryWidget telemetry={telemetry} compact={compact} />
    </Panel>
  )
}
