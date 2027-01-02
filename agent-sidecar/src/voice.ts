import type { WorkbenchDB } from './db'
import { broadcast } from './events'

export async function transcribeAudio(
  db: WorkbenchDB,
  audioBuffer: ArrayBuffer
): Promise<{ text?: string; empty?: boolean; fallback?: boolean; code?: string; error?: string }> {
  const settings = db.getSettings()
  const token = settings.minimaxApiKey
  if (!token) {
    return { fallback: true, code: 'MISSING_MINIMAX_KEY', error: '未配置 MiniMax 语音密钥' }
  }
  const bytes = new Uint8Array(audioBuffer)
  if (bytes.length < 4 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'RIFF') {
    return { error: '音频格式错误（需为 WAV）' }
  }

  const form = new FormData()
  form.append('model', 'asr-1.0')
  form.append('file', new Blob([audioBuffer], { type: 'audio/wav' }), 'voice.wav')
  form.append('response_format', 'json')

  const res = await fetch('https://api.minimax.cn/v1/speech_to_text', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) return { fallback: true, error: `MiniMax ASR HTTP ${res.status}` }
  const json = (await res.json()) as any
  if (json.base_resp?.status_code) {
    return {
      fallback: true,
      error: `MiniMax ASR 错误：${json.base_resp.status_msg || json.base_resp.status_code}`,
    }
  }
  const text = typeof json.text === 'string' ? json.text.trim() : ''
  const durationSec = Math.max(1, (audioBuffer.byteLength - 44) / 32000)
  const estTokensIn = Math.round(durationSec * 25)
  const estTokensOut = text.length
  const estCostUsd = Number(((durationSec / 60) * 0.006).toFixed(6))
  db.addUsage('voice-asr', 'minimax/asr-1.0', estTokensIn, estTokensOut, estCostUsd)
  broadcast('data:updated', { scope: 'usage' })
  if (!text) {
    return { text: '', empty: true }
  }
  return { text }
}

function normalizeTextForTts(text: string): string {
  const hasZh = /[\u4e00-\u9fff]/.test(text)
  return text.replace(/\bKMOS\b/gi, hasZh ? '凯莫斯' : 'Kaymos')
}

export async function synthesizeSpeech(
  db: WorkbenchDB,
  text: string,
  options?: { voiceId?: string; speed?: number; pitch?: number }
): Promise<{ audio?: Uint8Array; fallback?: boolean; error?: string }> {
  const settings = db.getSettings()
  const token = settings.minimaxApiKey
  if (!token) {
    return { fallback: true }
  }
  const clippedText = normalizeTextForTts(text.slice(0, 2000))
  const res = await fetch('https://api.minimax.cn/v1/t2a_v2', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'speech-2.8-turbo',
      text: clippedText,
      stream: false,
      voice_setting: {
        voice_id: options?.voiceId || settings.voiceId || 'male-qn-jingying',
        speed: options?.speed ?? settings.voiceSpeed ?? 1.08,
        pitch: options?.pitch ?? -2,
      },
      audio_setting: { sample_rate: 24000, format: 'mp3', channel: 1 },
    }),
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) return { fallback: true, error: `MiniMax TTS HTTP ${res.status}` }
  const json = (await res.json()) as any
  if (json.base_resp?.status_code || !json.data?.audio) return { fallback: true }
  const hex = json.data.audio as string
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16)
  }
  const chars = Number(json.extra_info?.usage_characters || clippedText.length)
  const ttsCostUsd = Number(((chars / 1_000_000) * 60).toFixed(6))
  db.addUsage('voice-tts', 'minimax/speech-2.8-turbo', chars, 0, ttsCostUsd)
  broadcast('data:updated', { scope: 'usage' })
  return { audio: bytes }
}
