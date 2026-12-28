import { execFileSync } from 'node:child_process'

const DEFAULT_SIDECAR_PORT = Number(process.env.AEGIS_PORT || 4318)
const DEFAULT_WEB_PORT = 5173

function parsePorts(args) {
  const raw = args.length ? args : ['sidecar', 'web']
  const seen = new Set()
  const ports = []

  for (const arg of raw) {
    let port
    if (arg === 'sidecar') {
      port = DEFAULT_SIDECAR_PORT
    } else if (arg === 'web') {
      port = DEFAULT_WEB_PORT
    } else if (/^\d+$/.test(arg)) {
      port = Number(arg)
    } else {
      throw new Error(`Invalid port argument: ${arg}`)
    }

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`Port out of range (1-65535): ${arg}`)
    }

    if (!seen.has(port)) {
      seen.add(port)
      ports.push(port)
    }
  }

  return ports
}

function filterValidPids(pids) {
  const unique = new Set()
  for (const pid of pids) {
    if (Number.isInteger(pid) && pid > 1 && pid !== process.pid && pid !== process.ppid) {
      unique.add(pid)
    }
  }
  return [...unique]
}

function getListeningPids(port) {
  try {
    if (process.platform === 'win32') {
      const output = execFileSync('netstat', ['-ano', '-p', 'TCP'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      const pids = []
      const suffix = `:${port}`
      for (const line of output.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.includes('LISTENING')) continue
        const parts = trimmed.split(/\s+/)
        if (parts.length < 5) continue
        const localAddress = parts[1]
        const state = parts[3]
        const pid = Number(parts[4])
        if (state === 'LISTENING' && localAddress.endsWith(suffix)) {
          pids.push(pid)
        }
      }
      return filterValidPids(pids)
    }

    const output = execFileSync(
      'lsof',
      ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    )
    const pids = output
      .split(/\r?\n/)
      .map((line) => Number(line.trim()))
      .filter((pid) => Number.isInteger(pid))
    return filterValidPids(pids)
  } catch {
    // lsof exits with code 1 when no process is listening on the port
    return []
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function sendSignal(pid, signal) {
  try {
    process.kill(pid, signal)
  } catch (err) {
    if (err && err.code !== 'ESRCH') {
      throw err
    }
  }
}

async function waitUntilFree(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (getListeningPids(port).length === 0) return true
    await sleep(100)
  }
  return getListeningPids(port).length === 0
}

async function freePort(port) {
  const pids = getListeningPids(port)
  if (pids.length === 0) return true

  console.log(`[free-ports] Port ${port} occupied by PID(s) ${pids.join(', ')} — stopping previous process...`)

  if (process.platform === 'win32') {
    for (const pid of pids) {
      try {
        execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
      } catch {
        // Ignore if process already exited
      }
    }
    const freed = await waitUntilFree(port, 2000)
    if (!freed) {
      console.error(`[free-ports] Warning: port ${port} may still be in use`)
      return false
    }
    console.log(`[free-ports] Port ${port} is now free.`)
    return true
  }

  for (const pid of pids) {
    sendSignal(pid, 'SIGTERM')
  }

  let freed = await waitUntilFree(port, 1500)
  if (!freed) {
    const remaining = getListeningPids(port)
    for (const pid of remaining) {
      sendSignal(pid, 'SIGKILL')
    }
    freed = await waitUntilFree(port, 1000)
  }

  if (!freed) {
    console.error(`[free-ports] Warning: port ${port} may still be in use`)
    return false
  }

  console.log(`[free-ports] Port ${port} is now free.`)
  return true
}

async function main() {
  const ports = parsePorts(process.argv.slice(2))
  let allFreed = true
  for (const port of ports) {
    const ok = await freePort(port)
    if (!ok) allFreed = false
  }
  if (!allFreed) {
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(`[free-ports] Error: ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
