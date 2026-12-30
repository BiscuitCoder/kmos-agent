import React, { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Color, MathUtils } from 'three'
import { Core } from './Core'
import { Particles } from './Particles'

const processing = {
  PREPARING: new Color('#f0b840'),
  TRANSCRIBING: new Color('#40ffc0'),
  THINKING: new Color('#ff9629'),
  SYNTHESIZING: new Color('#478cff'),
}

const ACTIVE_STATES = new Set(['PREPARING', 'LISTENING', 'TRANSCRIBING', 'THINKING', 'SYNTHESIZING', 'SPEAKING'])

function createDrive() {
  const color = new Color('#3fd8f0')
  return {
    color,
    level: 0,
    listening: 0,
    focus: 0,
    open: 1.6,
    reactor: { color, visible: true, scale: 1, intensity: 1, spin: 1, style: 0 },
  }
}
export type Drive = ReturnType<typeof createDrive>

/**
 * Adaptive frame ticker to cut GPU/CPU energy usage:
 * - Hidden tab: 0 fps (completely paused)
 * - Idle state: ~30 fps
 * - Active voice/AI state: ~60 fps
 */
function FrameThrottle({ status }: { status: string }) {
  const invalidate = useThree((s) => s.invalidate)
  const statusRef = useRef(status)
  statusRef.current = status

  useEffect(() => {
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      if (!document.hidden) {
        const targetMs = ACTIVE_STATES.has(statusRef.current) ? 16 : 33
        if (now - last >= targetMs) {
          last = now
          invalidate()
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [invalidate])

  return null
}

function Rig({ meter, status }: { meter: React.MutableRefObject<any>; status: string }) {
  const drive = useMemo(createDrive, [])
  useFrame(({ clock }, dt) => {
    const clampedDt = Math.min(dt, 0.08)
    const audio = meter.current
    let volume = 0
    if (audio?.analyser) {
      const { analyser, samples } = audio
      analyser.getFloatTimeDomainData(samples)
      let sum = 0
      for (const sample of samples) sum += sample * sample
      volume = MathUtils.clamp((Math.sqrt(sum / samples.length) - 0.004) * 12, 0, 1)
    }
    const t = clock.elapsedTime
    const listening = status === 'LISTENING'
    drive.listening = MathUtils.damp(drive.listening, listening ? 1 : 0, 10, clampedDt)
    const tint = processing[status as keyof typeof processing]
    drive.focus = MathUtils.damp(drive.focus, tint ? 1 : 0, 6, clampedDt)
    const pulse = drive.focus * (0.5 + 0.5 * Math.sin(t * 5))
    const breath = 0.06 + 0.05 * Math.sin(t * 1.5)
    drive.level = MathUtils.damp(
      drive.level,
      listening ? 0.12 + 0.06 * Math.sin(t * 3) + 0.82 * volume : Math.max(volume, breath + 0.18 * pulse),
      14,
      clampedDt
    )
    drive.color.set(tint ?? (document.documentElement.style.getPropertyValue('--signal').trim() || '#3fd8f0'))
    drive.reactor.scale = 1.2 + drive.level * 0.13 - 0.12 * drive.focus + 0.05 * pulse
    drive.reactor.intensity = 0.9 + drive.level * 0.65 + 0.15 * pulse + 0.12 * drive.listening
    drive.reactor.spin = 0.8 + drive.level * 1.8 + 1.8 * drive.focus + 1.8 * pulse + 0.6 * drive.listening
  }, -1)
  return (
    <>
      <Core drive={drive} />
      <Particles drive={drive} />
    </>
  )
}

export const Scene = React.memo(function Scene({ meter, status, pressed, hidden }: { hidden: boolean; meter: React.MutableRefObject<any>; status: string; pressed: boolean }) {
  return (
    <div className="reactor" data-hidden={hidden} data-pressed={pressed}>
      <div className="reactor-visual">
        <Canvas
          frameloop="demand"
          resize={{ offsetSize: true }}
          camera={{ position: [0, 0, 6.2], fov: 45 }}
          dpr={[1, 1.25]}
          gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}
        >
          {!hidden && <FrameThrottle status={status} />}
          <Rig meter={meter} status={status} />
          <EffectComposer multisampling={0} resolutionScale={0.5}>
            <Bloom intensity={1.05} luminanceThreshold={0.24} luminanceSmoothing={0.85} mipmapBlur radius={0.68} />
          </EffectComposer>
        </Canvas>
        <span className="dial" aria-hidden="true" />
      </div>
    </div>
  )
})
