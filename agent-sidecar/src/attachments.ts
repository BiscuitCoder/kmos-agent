import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { inflateRawSync, inflateSync } from 'node:zlib'

export interface UploadedFilePayload {
  name: string
  mimeType?: string
  data: string
  size?: number
}

export interface ParsedAttachment {
  name: string
  mimeType: string
  size: number
  savedPath: string
  kind: 'text' | 'document' | 'binary'
  text?: string
  truncated?: boolean
  note?: string
}

export interface ExtractedFileText {
  kind: 'text' | 'document' | 'binary'
  text: string
  truncated: boolean
  note?: string
}

const MAX_UPLOAD_FILES = 6
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.jsonl', '.yaml', '.yml',
  '.toml', '.ini', '.cfg', '.conf', '.env', '.xml', '.html', '.htm', '.css', '.scss',
  '.less', '.svg', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx',
  '.py', '.rb', '.go', '.rs', '.java', '.kt', '.swift', '.c', '.h', '.cpp', '.hpp',
  '.cs', '.php', '.sh', '.zsh', '.bash', '.ps1', '.sql', '.log', '.diff', '.patch',
  '.vue', '.svelte', '.astro', '.graphql', '.gql', '.proto', '.tex', '.srt', '.vtt',
])

const TEXTUTIL_EXTENSIONS = new Set(['.rtf', '.doc', '.odt', '.webarchive'])

function clampMaxChars(maxChars?: number): number {
  return Math.min(Math.max(Math.floor(maxChars ?? 30000), 100), 200000)
}

function truncateText(raw: string, maxChars: number): { text: string; truncated: boolean } {
  if (raw.length <= maxChars) return { text: raw, truncated: false }
  return {
    text: `${raw.slice(0, maxChars)}\n...（已截断，共 ${raw.length} 字符）`,
    truncated: true,
  }
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : _m
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : _m
    })
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function readZipEntries(buf: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>()
  if (buf.length < 22) return entries

  // Locate End of Central Directory (0x06054b50) within last 65557 bytes
  const minOffset = Math.max(0, buf.length - 65557)
  let eocdOffset = -1
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) return entries

  const totalEntries = buf.readUInt16LE(eocdOffset + 10)
  const cdOffset = buf.readUInt32LE(eocdOffset + 16)
  let cursor = cdOffset

  for (let i = 0; i < totalEntries && cursor + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) break
    const method = buf.readUInt16LE(cursor + 10)
    const compressedSize = buf.readUInt32LE(cursor + 20)
    const nameLen = buf.readUInt16LE(cursor + 28)
    const extraLen = buf.readUInt16LE(cursor + 30)
    const commentLen = buf.readUInt16LE(cursor + 32)
    const localOffset = buf.readUInt32LE(cursor + 42)
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8')
    cursor += 46 + nameLen + extraLen + commentLen

    if (localOffset + 30 > buf.length) continue
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) continue
    const localNameLen = buf.readUInt16LE(localOffset + 26)
    const localExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const dataEnd = dataStart + compressedSize
    if (dataEnd > buf.length) continue

    const slice = buf.subarray(dataStart, dataEnd)
    try {
      if (method === 0) {
        entries.set(name, Buffer.from(slice))
      } else if (method === 8) {
        entries.set(name, inflateRawSync(slice))
      }
    } catch {
      // Skip corrupted zip entry
    }
  }

  return entries
}

function extractXmlTextNodes(xml: string): string {
  const parts: string[] = []
  const re = /<(?:[a-zA-Z0-9_-]+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?t>/g
  let match: RegExpExecArray | null
  while ((match = re.exec(xml)) !== null) {
    parts.push(decodeXmlEntities(match[1]))
  }
  return parts.join('')
}

function normalizeXmlText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^[ \t]+|[ \t]+$/g, ''))
    .filter((line) => line.length > 0)
    .join('\n')
}

function extractDocxText(buf: Buffer): string {
  const entries = readZipEntries(buf)
  const docXml = entries.get('word/document.xml')?.toString('utf8')
  if (!docXml) return ''
  const withBreaks = docXml
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<\/w:tc>/g, '\t')
    .replace(/<\/w:p>/g, '\n')
  const stripped = withBreaks.replace(/<[^>]+>/g, '')
  return normalizeXmlText(decodeXmlEntities(stripped))
}

function extractPptxText(buf: Buffer): string {
  const entries = readZipEntries(buf)
  const slides: Array<{ num: number; name: string }> = []
  for (const name of entries.keys()) {
    const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(name)
    if (m) slides.push({ num: parseInt(m[1], 10), name })
  }
  slides.sort((a, b) => a.num - b.num)
  const sections: string[] = []
  for (const slide of slides) {
    const xml = entries.get(slide.name)?.toString('utf8') || ''
    const withBreaks = xml
      .replace(/<a:br[^>]*\/>/g, '\n')
      .replace(/<\/a:p>/g, '\n')
    const text = normalizeXmlText(decodeXmlEntities(withBreaks.replace(/<[^>]+>/g, '')))
    if (text) sections.push(`[幻灯片 ${slide.num}]\n${text}`)
  }
  return sections.join('\n\n')
}

function extractXlsxText(buf: Buffer): string {
  const entries = readZipEntries(buf)
  const sharedStrings: string[] = []
  const sstXml = entries.get('xl/sharedStrings.xml')?.toString('utf8')
  if (sstXml) {
    const siRe = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g
    let siMatch: RegExpExecArray | null
    while ((siMatch = siRe.exec(sstXml)) !== null) {
      sharedStrings.push(extractXmlTextNodes(siMatch[1]))
    }
  }

  const sheets: Array<{ num: number; name: string }> = []
  for (const name of entries.keys()) {
    const m = /^xl\/worksheets\/sheet(\d+)\.xml$/.exec(name)
    if (m) sheets.push({ num: parseInt(m[1], 10), name })
  }
  sheets.sort((a, b) => a.num - b.num)

  const sections: string[] = []
  for (const sheet of sheets) {
    const xml = entries.get(sheet.name)?.toString('utf8') || ''
    const rows: string[] = []
    const rowRe = /<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g
    let rowMatch: RegExpExecArray | null
    while ((rowMatch = rowRe.exec(xml)) !== null) {
      const cells: string[] = []
      const cellRe = /<c(\s[^>]*)?>([\s\S]*?)<\/c>/g
      let cellMatch: RegExpExecArray | null
      while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
        const attrs = cellMatch[1] || ''
        const inner = cellMatch[2] || ''
        const typeMatch = /\bt="([^"]+)"/.exec(attrs)
        const cellType = typeMatch ? typeMatch[1] : ''
        if (cellType === 's') {
          const vMatch = /<v[^>]*>([\s\S]*?)<\/v>/.exec(inner)
          const idx = vMatch ? parseInt(vMatch[1].trim(), 10) : -1
          cells.push(idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '')
        } else if (cellType === 'inlineStr') {
          const isMatch = /<is(?:\s[^>]*)?>([\s\S]*?)<\/is>/.exec(inner)
          cells.push(isMatch ? extractXmlTextNodes(isMatch[1]) : '')
        } else if (cellType === 'str' || cellType === 'b' || !cellType) {
          const vMatch = /<v[^>]*>([\s\S]*?)<\/v>/.exec(inner)
          cells.push(vMatch ? decodeXmlEntities(vMatch[1].trim()) : '')
        } else {
          const vMatch = /<v[^>]*>([\s\S]*?)<\/v>/.exec(inner)
          cells.push(vMatch ? decodeXmlEntities(vMatch[1].trim()) : '')
        }
      }
      if (cells.some((c) => c !== '')) {
        rows.push(cells.join('\t'))
      }
    }
    if (rows.length > 0) {
      sections.push(`[工作表 ${sheet.num}]\n${rows.join('\n')}`)
    }
  }

  return sections.join('\n\n')
}

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\\r?\n/g, '')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\b/g, '\b')
    .replace(/\\f/g, '\f')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_m, oct) => String.fromCharCode(parseInt(oct, 8)))
}

function extractPdfStringsFromStream(content: string): string[] {
  const chunks: string[] = []
  // Match (...) Tj
  const tjRe = /\(((?:\\.|[^\\()])*)\)\s*Tj/g
  let m: RegExpExecArray | null
  while ((m = tjRe.exec(content)) !== null) {
    const s = unescapePdfLiteral(m[1]).trim()
    if (s) chunks.push(s)
  }
  // Match [...] TJ
  const tjArrRe = /\[([\s\S]*?)\]\s*TJ/g
  while ((m = tjArrRe.exec(content)) !== null) {
    const inner = m[1]
    const litRe = /\(((?:\\.|[^\\()])*)\)/g
    let lm: RegExpExecArray | null
    const lineParts: string[] = []
    while ((lm = litRe.exec(inner)) !== null) {
      lineParts.push(unescapePdfLiteral(lm[1]))
    }
    const joined = lineParts.join('').trim()
    if (joined) chunks.push(joined)
  }
  return chunks.filter((c) => /[\x20-\x7e\u4e00-\u9fff]/.test(c))
}

function extractPdfText(filePath: string, buf: Buffer): string {
  // 1) Prefer system pdftotext if available
  try {
    const proc = Bun.spawnSync(['pdftotext', '-layout', filePath, '-'], {
      stdout: 'pipe',
      stderr: 'ignore',
    })
    if (proc.exitCode === 0) {
      const out = normalizeWhitespace(new TextDecoder('utf-8', { fatal: false }).decode(proc.stdout))
      if (out) return out
    }
  } catch {
    // pdftotext unavailable, fall back to pure-TS stream scan
  }

  // 2) Pure-TS fallback scanning PDF streams
  const extracted: string[] = []
  const streamToken = Buffer.from('stream')
  const endStreamToken = Buffer.from('endstream')
  let pos = 0

  while (pos < buf.length) {
    const idx = buf.indexOf(streamToken, pos)
    if (idx < 0) break
    let dataStart = idx + streamToken.length
    if (buf[dataStart] === 0x0d && buf[dataStart + 1] === 0x0a) dataStart += 2
    else if (buf[dataStart] === 0x0a) dataStart += 1
    else {
      pos = idx + 1
      continue
    }
    const endIdx = buf.indexOf(endStreamToken, dataStart)
    if (endIdx < 0) break

    let dataEnd = endIdx
    while (dataEnd > dataStart && (buf[dataEnd - 1] === 0x0a || buf[dataEnd - 1] === 0x0d)) {
      dataEnd--
    }
    const headerSlice = buf.subarray(Math.max(0, idx - 256), idx).toString('latin1')
    const rawStream = buf.subarray(dataStart, dataEnd)
    let decodedStr = ''

    if (/\/FlateDecode\b/.test(headerSlice)) {
      try {
        decodedStr = inflateSync(rawStream).toString('latin1')
      } catch {
        // Ignore un-inflatable stream
      }
    } else {
      decodedStr = rawStream.toString('latin1')
    }

    if (decodedStr && (decodedStr.includes('Tj') || decodedStr.includes('TJ'))) {
      extracted.push(...extractPdfStringsFromStream(decodedStr))
    }
    pos = endIdx + endStreamToken.length
  }

  return normalizeWhitespace(extracted.join('\n'))
}

function extractViaTextutil(filePath: string): string {
  if (process.platform !== 'darwin') return ''
  try {
    const proc = Bun.spawnSync(['textutil', '-convert', 'txt', '-stdout', filePath], {
      stdout: 'pipe',
      stderr: 'ignore',
    })
    if (proc.exitCode === 0) {
      return normalizeWhitespace(new TextDecoder('utf-8', { fatal: false }).decode(proc.stdout))
    }
  } catch {
    // textutil unavailable
  }
  return ''
}

function isLikelyBinary(buf: Buffer, ext: string): boolean {
  const sampleLen = Math.min(buf.length, 8192)
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) return true
  }
  if (TEXT_EXTENSIONS.has(ext)) return false
  return false
}

export function extractFileText(filePath: string, maxChars = 30000): ExtractedFileText {
  const limit = clampMaxChars(maxChars)
  const ext = extname(filePath).toLowerCase()
  const buf = readFileSync(filePath)

  if (ext === '.docx') {
    const raw = extractDocxText(buf)
    if (!raw) {
      return { kind: 'document', text: '', truncated: false, note: '未能从 DOCX 中提取到文本内容（文件可能为空或已加密）。' }
    }
    const res = truncateText(raw, limit)
    return { kind: 'document', ...res }
  }

  if (ext === '.xlsx') {
    const raw = extractXlsxText(buf)
    if (!raw) {
      return { kind: 'document', text: '', truncated: false, note: '未能从 XLSX 中提取到表格数据（文件可能为空或已加密）。' }
    }
    const res = truncateText(raw, limit)
    return { kind: 'document', ...res }
  }

  if (ext === '.pptx') {
    const raw = extractPptxText(buf)
    if (!raw) {
      return { kind: 'document', text: '', truncated: false, note: '未能从 PPTX 中提取到文本内容（文件可能为空或已加密）。' }
    }
    const res = truncateText(raw, limit)
    return { kind: 'document', ...res }
  }

  if (ext === '.pdf') {
    const raw = extractPdfText(filePath, buf)
    if (!raw) {
      return {
        kind: 'document',
        text: '',
        truncated: false,
        note: '未能直接提取 PDF 文本（可能是扫描件或加密 PDF），文件已保留在本地路径供进一步处理。',
      }
    }
    const res = truncateText(raw, limit)
    return { kind: 'document', ...res }
  }

  if (TEXTUTIL_EXTENSIONS.has(ext)) {
    const raw = extractViaTextutil(filePath)
    if (raw) {
      const res = truncateText(raw, limit)
      return { kind: 'document', ...res }
    }
    if (isLikelyBinary(buf, ext)) {
      return {
        kind: 'binary',
        text: '',
        truncated: false,
        note: `暂无法直接解析 ${ext} 文档内容，已保留本地文件路径。`,
      }
    }
  }

  if (isLikelyBinary(buf, ext)) {
    return {
      kind: 'binary',
      text: '',
      truncated: false,
      note: '二进制文件，无法直接按纯文本解析',
    }
  }

  const raw = buf.toString('utf8')
  const res = truncateText(raw, limit)
  return { kind: 'text', ...res }
}

function sanitizeFileName(rawName: string): string {
  const base = basename(rawName || 'attachment').replace(/[\0\/\\:*?"<>|]/g, '_')
  const cleaned = base.replace(/[^\u4e00-\u9fff\w.\-]/g, '_').replace(/^\.+/, '')
  return (cleaned || 'attachment').slice(0, 120)
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function saveAndParseUploadedFiles(
  uploadsDir: string,
  files: UploadedFilePayload[],
  perFileMaxChars = 20000
): ParsedAttachment[] {
  if (!Array.isArray(files) || files.length === 0) return []
  if (!existsSync(uploadsDir)) {
    mkdirSync(uploadsDir, { recursive: true })
  }

  const results: ParsedAttachment[] = []
  const now = Date.now()
  const slice = files.slice(0, MAX_UPLOAD_FILES)

  slice.forEach((file, idx) => {
    if (!file || typeof file.data !== 'string') return
    const safeName = sanitizeFileName(file.name)
    const mimeType = file.mimeType || 'application/octet-stream'
    const cleanB64 = file.data.replace(/^data:[^;]+;base64,/, '').trim()
    const buf = Buffer.from(cleanB64, 'base64')

    if (buf.length > MAX_UPLOAD_BYTES) {
      results.push({
        name: file.name || safeName,
        mimeType,
        size: buf.length,
        savedPath: '',
        kind: 'binary',
        note: `文件超过 15 MB 上限（${formatByteSize(buf.length)}），已跳过保存与解析。`,
      })
      return
    }

    const savedPath = join(uploadsDir, `${now}-${idx}-${safeName}`)
    writeFileSync(savedPath, buf)
    const size = statSync(savedPath).size
    const extracted = extractFileText(savedPath, perFileMaxChars)
    results.push({
      name: file.name || safeName,
      mimeType,
      size,
      savedPath,
      kind: extracted.kind,
      text: extracted.text,
      truncated: extracted.truncated,
      note: extracted.note,
    })
  })

  return results
}

export function formatAttachmentsForPrompt(parsed: ParsedAttachment[]): string {
  if (!parsed.length) return ''
  const blocks = parsed.map((item, idx) => {
    const header = [
      `附件 ${idx + 1}：${item.name}`,
      `大小：${formatByteSize(item.size)}`,
      item.savedPath ? `本地路径：${item.savedPath}` : '本地路径：（未保存）',
      `类型：${item.kind === 'document' ? '文档' : item.kind === 'binary' ? '二进制文件' : '文本/代码'}`,
    ].join(' | ')
    if (item.text && item.text.trim()) {
      return `${header}\n--- 内容开始 ---\n${item.text}\n--- 内容结束 ---`
    }
    return `${header}\n说明：${item.note || '无可直接读取的文本内容。'}`
  })
  return `<attached_files>\n${blocks.join('\n\n')}\n</attached_files>`
}
