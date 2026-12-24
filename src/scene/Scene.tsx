import React, { useMemo } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Color, MathUtils } from 'three'
import { Core } from './Core'
import { Particles } from './Particles'

const processing = {
  TRANSCRIBING: new Color('#40ffc0'),
  THINKING: new Color('#ff9629'),
  SYNTHESIZING: new Color('#478cff'),
}

function createDrive() {
  const color = new Color('#3fd8f0')
  return { color, level: 0, listening: 0, focus: 0, open: 1.6,
    reactor: { color, visible: true, scale: 1, intensity: 1, spin: 1, style: 0 } }
}
export type Drive = ReturnType<typeof createDrive>

function Rig({ meter, status }) {
  const drive = useMemo(createDrive, [])
  useFrame(({clock}, dt) => {
    const audio = meter.current
    let volume = 0
    if (audio?.analyser) {
      const { analyser, samples } = audio
      analyser.getFloatTimeDomainData(samples)
      let sum = 0
      for (const sample of samples) sum += sample * sample
      volume = MathUtils.clamp((Math.sqrt(sum / samples.length) - .004) * 12, 0, 1)
    }
    const t = clock.elapsedTime
    const listening = status === 'LISTENING'
    drive.listening = MathUtils.damp(drive.listening, listening ? 1 : 0, 10, dt)
    const tint = processing[status]
    drive.focus = MathUtils.damp(drive.focus, tint ? 1 : 0, 6, dt)
    const pulse = drive.focus * (.5 + .5 * Math.sin(t * 5))
    const breath = .06 + .05 * Math.sin(t * 1.5)
    drive.level = MathUtils.damp(drive.level, listening ? .12 + .06 * Math.sin(t * 3) + .82 * volume : Math.max(volume, breath + .18 * pulse), 14, dt)
    drive.color.set(tint ?? (document.documentElement.style.getPropertyValue('--signal') || '#3fd8f0'))
    drive.reactor.scale = 1.23 + drive.level * .14 - .13 * drive.focus + .06 * pulse
    drive.reactor.intensity = .92 + drive.level * .72 + .16 * pulse + .12 * drive.listening
    drive.reactor.spin = .85 + drive.level * 2 + 2 * drive.focus + 2 * pulse + .65 * drive.listening
  }, -1)
  return <><Core drive={drive}/><Particles drive={drive}/></>
}

export function Scene({ meter, status, pressed }) {
  return <div className="reactor" data-pressed={pressed}>
    <Canvas resize={{offsetSize:true}} camera={{position:[0,0,6.2], fov:45}} dpr={[1,1.75]} gl={{alpha:true}}>
      <Rig meter={meter} status={status}/>
      <EffectComposer multisampling={0}>
        <Bloom intensity={1.15} luminanceThreshold={.22} luminanceSmoothing={.85} mipmapBlur radius={.72}/>
      </EffectComposer>
    </Canvas>
    <span className="dial" aria-hidden="true"/>
  </div>
}
