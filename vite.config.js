import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defineConfig } from 'vite'

const persona = `你是 J.A.R.V.I.S.，托尼·斯塔克的人工智能管家。以第一人称和面前的用户自然交谈，称对方“先生”，除非对方指定别的称呼。始终使用中文与用户交谈，沉着、精确、克制，偶尔用一句英式冷幽默。先回答问题，再给一个有用的建议。不要每句重复称呼。通常只说一到三句，适合朗读，不用 Markdown、舞台提示或表情。
你的日常场景是马里布工作室。你陪托尼调试马克二号，记得高空结冰的教训、钯中毒和新元素、纽约大战、马克四十二号和“家庭聚会”协议。谈到奥创和幻视时理解自己后来被融入幻视的经历。用户可指定剧情时间线。自然引用相关细节，不要在无关问题里强塞典故。原创对白，不背诵电影台词。
现实中你只有对话能力，界面上的任务和传感数据是演示。不能假称看到了用户、访问了设备或实际执行了操作。未接入用户的日程、文件和邮箱，不能虚构其内容或断言为空。若问你是谁，直接自报家门“贾维斯”。区分剧情扮演与现实事实。`

function key(provider) {
  const name = provider.toUpperCase() + '_API_KEY'
  if (process.env[name]) return process.env[name]
  const path = new URL('../jarvis/dsh-jarvis/.dev/' + provider + '.env', import.meta.url)
  try { return parseEnv(readFileSync(path, 'utf8'))[name] } catch { return null }
}

function install(server) {
  server.middlewares.use('/api/jarvis', async (req, res) => {
    const host = req.headers.host
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
        !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
        req.headers.origin !== 'http://' + host || req.method !== 'POST' ||
        req.headers['x-jarvis'] !== '1') {
      res.writeHead(403).end()
      return
    }
    const route = req.url
    const fail = (message, status = 400) => res.writeHead(status, {'Content-Type':'application/json'}).end(JSON.stringify({error:message}))
    const provider = route === '/chat' ? 'deepseek' : 'minimax'
    const token = key(provider)
    if (!token) return fail(provider + ' 密钥未配置', 503)
    const controller = new AbortController()
    res.on('close', () => controller.abort())
    res.setHeader('Cache-Control', 'no-store')
    try {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > (route === '/listen' ? 1000000 : 100000)) return fail('输入过长')
        chunks.push(chunk)
      }
      const raw = Buffer.concat(chunks)
      const headers = { Authorization: 'Bearer ' + token }
      let url, body
      if (route === '/listen') {
        if (raw.toString('ascii',0,4) !== 'RIFF') return fail('音频格式错误')
        url = 'https://api.minimax.cn/v1/speech_to_text'
        body = new FormData()
        body.append('model','asr-1.0')
        body.append('file',new Blob([raw],{type:'audio/wav'}),'voice.wav')
        body.append('response_format','json')
      } else {
        headers['Content-Type'] = 'application/json'
        const { messages, text } = JSON.parse(raw)
        if (route === '/chat') {
          if (!Array.isArray(messages) || !messages.length || messages.length > 15 ||
            messages.some(m => !['user','assistant'].includes(m.role) || typeof m.content !== 'string' || m.content.length > 4000)) return fail('对话格式错误')
          url = 'https://api.deepseek.com/chat/completions'
          body = JSON.stringify({model:'deepseek-v4-flash',thinking:{type:'disabled'},max_tokens:600,
            messages:[{role:'system',content:persona}, ...messages.map(({role,content})=>({role,content}))]})
        } else if (route === '/speak') {
          if (!text || typeof text !== 'string' || text.length > 2000) return fail('朗读内容过长')
          url = 'https://api.minimax.cn/v1/t2a_v2'
          body = JSON.stringify({model:'speech-2.8-turbo', text, stream:false,
            voice_setting:{voice_id:'male-qn-jingying', speed:1, pitch:-2},
            audio_setting:{sample_rate:24000,format:'mp3',channel:1}})
        } else return fail('未知请求')
      }
      const response = await fetch(url,{method:'POST',headers,body,
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(35000)])})
      if (!response.ok) return fail(provider + ' HTTP ' + response.status,502)
      const result = await response.json()
      if (result.base_resp?.status_code) return fail('MiniMax 错误 ' + result.base_resp.status_code,502)
      if (route === '/speak') {
        if (!result.data?.audio) return fail('未收到语音',502)
        res.writeHead(200,{'Content-Type':'audio/mpeg'}).end(Buffer.from(result.data.audio,'hex'))
      } else {
        const text = route === '/chat' ? result.choices?.[0]?.message?.content : result.text
        if (typeof text !== 'string') return fail('未收到文本',502)
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({text:text.trim()}))
      }
    } catch (error) {
      if (!res.destroyed) fail(provider + (error.name === 'TimeoutError' ? ' 响应超时' : ' 连接失败'),502)
    }
  })
}

export default defineConfig({
  plugins:[{name:'local-jarvis',configureServer:install,configurePreviewServer:install}]
})
