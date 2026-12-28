import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import {
  extractFileText,
  formatAttachmentsForPrompt,
  saveAndParseUploadedFiles,
} from './attachments'

function buildZip(entries: Array<{ name: string; content: string | Buffer; deflate?: boolean }>): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const rawBuf = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content, 'utf8')
    const method = entry.deflate ? 8 : 0
    const compBuf = entry.deflate ? deflateRawSync(rawBuf) : rawBuf

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(0, 6)
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(0, 10)
    localHeader.writeUInt16LE(0, 12)
    localHeader.writeUInt32LE(0, 14)
    localHeader.writeUInt32LE(compBuf.length, 18)
    localHeader.writeUInt32LE(rawBuf.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28)

    localParts.push(localHeader, nameBuf, compBuf)

    const cdHeader = Buffer.alloc(46)
    cdHeader.writeUInt32LE(0x02014b50, 0)
    cdHeader.writeUInt16LE(20, 4)
    cdHeader.writeUInt16LE(20, 6)
    cdHeader.writeUInt16LE(0, 8)
    cdHeader.writeUInt16LE(method, 10)
    cdHeader.writeUInt16LE(0, 12)
    cdHeader.writeUInt16LE(0, 14)
    cdHeader.writeUInt32LE(0, 16)
    cdHeader.writeUInt32LE(compBuf.length, 20)
    cdHeader.writeUInt32LE(rawBuf.length, 24)
    cdHeader.writeUInt16LE(nameBuf.length, 28)
    cdHeader.writeUInt16LE(0, 30)
    cdHeader.writeUInt16LE(0, 32)
    cdHeader.writeUInt16LE(0, 34)
    cdHeader.writeUInt16LE(0, 36)
    cdHeader.writeUInt32LE(0, 38)
    cdHeader.writeUInt32LE(offset, 42)

    centralParts.push(cdHeader, nameBuf)
    offset += localHeader.length + nameBuf.length + compBuf.length
  }

  const cdBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, cdBuf, eocd])
}

const tempDirs: string[] = []
function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'aegis-att-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('attachments parser', () => {
  test('reads plain text and truncates when exceeding maxChars', () => {
    const dir = makeTempDir()
    const file = join(dir, 'notes.txt')
    writeFileSync(file, 'A'.repeat(250), 'utf8')
    const res = extractFileText(file, 100)
    expect(res.kind).toBe('text')
    expect(res.truncated).toBe(true)
    expect(res.text).toContain('已截断，共 250 字符')
  })

  test('detects binary files and returns helpful note', () => {
    const dir = makeTempDir()
    const file = join(dir, 'blob.bin')
    writeFileSync(file, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x00, 0x01, 0x02]))
    const res = extractFileText(file)
    expect(res.kind).toBe('binary')
    expect(res.text).toBe('')
    expect(res.note).toContain('二进制文件')
  })

  test('extracts text from DOCX zip entries (deflated)', () => {
    const dir = makeTempDir()
    const file = join(dir, 'report.docx')
    const docXml = `<?xml version="1.0" encoding="UTF-8"?>
      <w:document><w:body>
        <w:p><w:r><w:t>第一段 &amp; 标题</w:t></w:r></w:p>
        <w:p><w:r><w:t>第二段内容</w:t></w:r></w:p>
      </w:body></w:document>`
    writeFileSync(file, buildZip([{ name: 'word/document.xml', content: docXml, deflate: true }]))
    const res = extractFileText(file)
    expect(res.kind).toBe('document')
    expect(res.text).toBe('第一段 & 标题\n第二段内容')
  })

  test('extracts text from XLSX using sharedStrings, inlineStr, and numeric values', () => {
    const dir = makeTempDir()
    const file = join(dir, 'budget.xlsx')
    const sst = `<sst><si><t>项目</t></si><si><t>金额</t></si><si><t>咖啡</t></si></sst>`
    const sheet1 = `<worksheet><sheetData>
      <row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row>
      <row><c t="s"><v>2</v></c><c><v>38</v></c></row>
      <row><c t="inlineStr"><is><t>备注</t></is></c><c><v>100</v></c></row>
    </sheetData></worksheet>`
    writeFileSync(
      file,
      buildZip([
        { name: 'xl/sharedStrings.xml', content: sst, deflate: true },
        { name: 'xl/worksheets/sheet1.xml', content: sheet1, deflate: false },
      ])
    )
    const res = extractFileText(file)
    expect(res.kind).toBe('document')
    expect(res.text).toContain('[工作表 1]')
    expect(res.text).toContain('项目\t金额')
    expect(res.text).toContain('咖啡\t38')
    expect(res.text).toContain('备注\t100')
  })

  test('extracts slides in numeric order from PPTX', () => {
    const dir = makeTempDir()
    const file = join(dir, 'deck.pptx')
    writeFileSync(
      file,
      buildZip([
        { name: 'ppt/slides/slide10.xml', content: '<p:sld><a:p><a:r><a:t>第十页总结</a:t></a:r></a:p></p:sld>' },
        { name: 'ppt/slides/slide2.xml', content: '<p:sld><a:p><a:r><a:t>第二页目录</a:t></a:r></a:p></p:sld>', deflate: true },
      ])
    )
    const res = extractFileText(file)
    expect(res.kind).toBe('document')
    const idx2 = res.text.indexOf('[幻灯片 2]')
    const idx10 = res.text.indexOf('[幻灯片 10]')
    expect(idx2).toBeGreaterThanOrEqual(0)
    expect(idx10).toBeGreaterThan(idx2)
    expect(res.text).toContain('第二页目录')
    expect(res.text).toContain('第十页总结')
  })

  test('saves uploaded files safely and formats prompt block', () => {
    const dir = makeTempDir()
    const parsed = saveAndParseUploadedFiles(dir, [
      {
        name: '../测试文档.md',
        mimeType: 'text/markdown',
        data: Buffer.from('# Hello\n附件测试内容', 'utf8').toString('base64'),
      },
    ])
    expect(parsed.length).toBe(1)
    expect(existsSync(parsed[0].savedPath)).toBe(true)
    expect(parsed[0].savedPath.startsWith(dir)).toBe(true)
    expect(parsed[0].text).toContain('附件测试内容')
    const promptBlock = formatAttachmentsForPrompt(parsed)
    expect(promptBlock).toContain('<attached_files>')
    expect(promptBlock).toContain('</attached_files>')
    expect(promptBlock).toContain('测试文档.md')
    expect(promptBlock).toContain('附件测试内容')
  })
})
