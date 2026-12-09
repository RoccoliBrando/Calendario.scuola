import { db } from '@/lib/db'
import { randomBytes } from 'crypto'
import { mkdir, writeFile, readFile, unlink } from 'fs/promises'
import { join, extname } from 'path'

const STORAGE_DIR = join(process.cwd(), 'storage')
export const MAX_FILE_SIZE = 25 * 1024 * 1024

export const ALLOWED_MIME = [
  'application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.text', 'application/rtf',
  'text/plain', 'text/html', 'text/csv', 'application/zip',
] as const

export const ALLOWED_EXT = ['.pdf','.png','.jpg','.jpeg','.gif','.webp','.doc','.docx','.xls','.xlsx','.odt','.rtf','.txt','.html','.htm','.csv','.zip'] as const

async function ensureStorage() { await mkdir(STORAGE_DIR, { recursive: true }) }

function mimeToExt(mime: string): string {
  const m: Record<string,string> = {
    'application/pdf':'.pdf', 'image/png':'.png', 'image/jpeg':'.jpg', 'image/gif':'.gif',
    'image/webp':'.webp', 'application/msword':'.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'.docx',
    'application/vnd.ms-excel':'.xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'.xlsx',
    'application/vnd.oasis.opendocument.text':'.odt', 'application/rtf':'.rtf',
    'text/plain':'.txt', 'text/html':'.html', 'text/csv':'.csv', 'application/zip':'.zip',
  }
  return m[mime] || '.bin'
}

export function safeFilename(original: string, mimeType: string): string {
  const ext = extname(original).toLowerCase() || mimeToExt(mimeType)
  return randomBytes(16).toString('hex') + ext
}

export function isAllowed(mimeType: string, filename: string): boolean {
  const ext = extname(filename).toLowerCase()
  return (ALLOWED_MIME as readonly string[]).includes(mimeType) || (ALLOWED_EXT as readonly string[]).includes(ext)
}

export async function saveAttachment(
  eventId: string,
  file: { name: string; type: string; size: number; data: ArrayBuffer },
  uploadedBy = ''
) {
  await ensureStorage()
  if (file.size > MAX_FILE_SIZE) throw new Error(`File troppo grande (max ${MAX_FILE_SIZE/1024/1024} MB)`)
  if (!isAllowed(file.type, file.name)) throw new Error(`Tipo di file non consentito: ${file.type || file.name}`)
  const filename = safeFilename(file.name, file.type)
  const path = join(STORAGE_DIR, filename)
  await writeFile(path, Buffer.from(file.data))
  let textContent = ''
  try {
    const { extractText } = await import('@/lib/extract-text')
    textContent = await extractText(path, file.type || 'application/octet-stream', file.name)
  } catch (e) { console.error('Estrazione testo fallita:', (e as Error).message) }
  return db.attachment.create({
    data: { eventId, filename, originalName: file.name.slice(0,200), mimeType: file.type||'application/octet-stream', size: file.size, uploadedBy, textContent }
  })
}

export async function readAttachmentFile(filename: string): Promise<Buffer> {
  return readFile(join(STORAGE_DIR, filename))
}
export async function deleteAttachment(id: string): Promise<boolean> {
  const att = await db.attachment.findUnique({ where: { id } })
  if (!att) return false
  await db.attachment.delete({ where: { id } })
  await unlink(join(STORAGE_DIR, att.filename)).catch(()=>{})
  return true
}
