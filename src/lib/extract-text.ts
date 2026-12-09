import { execFile } from 'child_process'
import { promisify } from 'util'
import { readFile, mkdir, writeFile, readdir, rm } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomBytes } from 'crypto'

const exec = promisify(execFile)
const MAX_TEXT = 50000

export async function extractText(filePath: string, mimeType: string, originalName: string): Promise<string> {
  const ext = originalName.toLowerCase()
  try {
    if (mimeType === 'application/pdf' || ext.endsWith('.pdf'))
      return await runCli('pdftotext', ['-layout', filePath, '-'])
    if (mimeType === 'application/msword' || ext.endsWith('.doc'))
      return await runCli('antiword', [filePath])
    if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || ext.endsWith('.docx'))
      return await extractDocx(filePath)
    if (mimeType === 'application/vnd.oasis.opendocument.text' || ext.endsWith('.odt'))
      return await extractOdt(filePath)
    if (mimeType === 'application/rtf' || ext.endsWith('.rtf'))
      return await convertWithLibreOffice(filePath, 'txt')
    if (mimeType === 'text/html' || ext.endsWith('.html') || ext.endsWith('.htm')) {
      const raw = await readFile(filePath, 'utf8')
      return stripHtml(raw)
    }
    if (mimeType === 'text/plain' || mimeType === 'text/csv' || mimeType === 'application/xml' || mimeType === 'text/xml' ||
        ext.endsWith('.txt') || ext.endsWith('.csv') || ext.endsWith('.xml'))
      return truncate(await readFile(filePath, 'utf8'))
    return ''
  } catch (e) {
    console.error(`extractText fallito per ${originalName}:`, (e as Error).message)
    return ''
  }
}

async function runCli(cmd: string, args: string[]): Promise<string> {
  const { stdout } = await exec(cmd, args, { maxBuffer: 10*1024*1024, timeout: 30000 })
  return truncate(stdout)
}

async function extractDocx(filePath: string): Promise<string> {
  const mammoth = await import('mammoth')
  const r = await mammoth.extractRawText({ path: filePath })
  return truncate(r.value || '')
}

async function extractOdt(filePath: string): Promise<string> {
  const AdmZip = (await import('adm-zip')).default
  const zip = new AdmZip(filePath)
  const entry = zip.getEntry('content.xml')
  if (!entry) return ''
  const xml = entry.getData().toString('utf8')
  const text = xml.replace(/<[^>]+>/g, ' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'")
  return truncate(text.replace(/\s+/g,' ').trim())
}

async function convertWithLibreOffice(filePath: string, targetFormat: string): Promise<string> {
  const outDir = join(tmpdir(), 'lo-'+randomBytes(8).toString('hex'))
  await mkdir(outDir, { recursive: true })
  try {
    await exec('libreoffice', ['--headless','--convert-to',targetFormat,'--outdir',outDir,filePath], { timeout: 45000 })
    const files = await readdir(outDir)
    const f = files.find(x => x.endsWith('.'+targetFormat))
    if (!f) return ''
    return truncate(await readFile(join(outDir, f), 'utf8'))
  } finally { await rm(outDir, { recursive: true, force: true }).catch(()=>{}) }
}

function stripHtml(html: string): string {
  return truncate(html
    .replace(/<script[\s\S]*?<\/script>/gi,' ')
    .replace(/<style[\s\S]*?<\/style>/gi,' ')
    .replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
    .replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&apos;/g,"'")
    .replace(/\s+/g,' ').trim())
}

function truncate(s: string): string {
  return s.length <= MAX_TEXT ? s : s.slice(0, MAX_TEXT) + '\n\n[... testo troncato]'
}
