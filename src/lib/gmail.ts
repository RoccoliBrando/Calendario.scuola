import { db } from '@/lib/db'
import { ImapFlow } from 'imapflow'
import { simpleParser } from 'mailparser'
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'
import { saveAttachment } from '@/lib/attachments'

function getKey(): Buffer {
  const raw = process.env.GMAIL_ENCRYPTION_KEY || 'circolari-dev-key-change-in-prod-32b!!'
  const buf = Buffer.from(raw, 'utf8')
  if (buf.length >= 32) return buf.subarray(0, 32)
  const padded = Buffer.alloc(32); buf.copy(padded); return padded
}

export function encryptPassword(password: string): string {
  const key = getKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(password,'utf8'), cipher.final()])
  return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`
}
export function decryptPassword(enc: string): string {
  const [ivHex, tagHex, dataHex] = enc.split(':')
  if (!ivHex||!tagHex||!dataHex) throw new Error('Formato password non valido')
  const key = getKey()
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex,'hex'))
  d.setAuthTag(Buffer.from(tagHex,'hex'))
  return Buffer.concat([d.update(Buffer.from(dataHex,'hex')), d.final()]).toString('utf8')
}

export interface PublicGmailConfig {
  email: string; folder: string; filterFrom: string; filterSubject: string
  syncDays: number; lastSyncAt: string | null; lastSyncCount: number
}
export function toPublic(cfg: any): PublicGmailConfig {
  return { email: cfg.email, folder: cfg.folder, filterFrom: cfg.filterFrom, filterSubject: cfg.filterSubject,
    syncDays: cfg.syncDays, lastSyncAt: cfg.lastSyncAt ? cfg.lastSyncAt.toISOString() : null, lastSyncCount: cfg.lastSyncCount }
}

export interface SyncResult { imported: number; skipped: number; errors: string[] }

function parseEmailToEvent(msg: any) {
  const subject = (msg.subject || '').trim()
  if (!subject) return null
  const numMatch = subject.match(/n\.?\s*(\d+)/i)
  const num = numMatch ? numMatch[1] : ''
  const d = msg.date instanceof Date ? msg.date : new Date()
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const lower = subject.toLowerCase()
  let cat = 'circolare'
  if (/scrutin/i.test(lower)) cat = 'scadenza'
  else if (/collegio|riunione|consiglio/i.test(lower)) cat = 'riunione'
  else if (/assemblea.*student/i.test(lower)) cat = 'studenti'
  else if (/uscita|visita|gita/i.test(lower)) cat = 'studenti'
  const desc = (msg.text || '').trim().slice(0, 1500)
  const attachments = (msg.attachments || []).filter((a:any)=>a.content&&a.filename).map((a:any)=>({
    name: a.filename!, type: a.contentType||'application/octet-stream', size: a.size||a.content.length, data: a.content!,
  }))
  return { title: subject.slice(0,200), num, start, cat, audience: 'tutti', desc, needsSign: true, attachments }
}

export async function syncGmail(): Promise<SyncResult> {
  const cfg = await db.gmailConfig.findUnique({ where: { id: 'singleton' } })
  if (!cfg) throw new Error('Configurazione Gmail mancante')
  const password = decryptPassword(cfg.appPasswordEnc)
  const since = new Date(Date.now() - cfg.syncDays * 86400000)
  const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: cfg.email, pass: password }, logger: false })
  await client.connect()
  let lock
  try {
    lock = await client.getMailboxLock(cfg.folder || 'INBOX')
    const uids = await client.search({ since }, { uid: true })
    if (uids.length === 0) return { imported: 0, skipped: 0, errors: [] }
    const toFetch = uids.slice(-50)
    let imported = 0, skipped = 0; const errors: string[] = []
    for (const uid of toFetch) {
      try {
        const msg = await client.fetchOne(uid, { envelope: true, source: true, internalDate: true }, { uid: true })
        if (!msg || !msg.source) { skipped++; continue }
        const parsed = await simpleParser(msg.source)
        const subject = parsed.subject || ''
        const fromAddr = parsed.from?.value?.[0]?.address || ''
        const date = parsed.date || parsed.internalDate || new Date()
        const subjOk = !cfg.filterSubject || subject.toLowerCase().includes(cfg.filterSubject.toLowerCase())
        const fromOk = !cfg.filterFrom || fromAddr.toLowerCase().includes(cfg.filterFrom.toLowerCase())
        if (!subjOk || !fromOk) { skipped++; continue }
        const existing = await db.event.findFirst({ where: { title: subject.slice(0,200), start: new Date(date.getFullYear(),date.getMonth(),date.getDate()) } })
        if (existing) { skipped++; continue }
        const payload = parseEmailToEvent({ subject, date, from: parsed.from ? { value: parsed.from.value } : undefined,
          text: parsed.text, html: parsed.html,
          attachments: parsed.attachments?.map((a:any)=>({ filename: a.filename, contentType: a.contentType, content: a.content instanceof Buffer ? a.content : undefined, size: a.size })) })
        if (!payload) { skipped++; continue }
        const event = await db.event.create({ data: { title: payload.title, num: payload.num, start: payload.start, end: null, cat: payload.cat, audience: payload.audience, desc: payload.desc, needsSign: payload.needsSign } })
        for (const att of payload.attachments) {
          try { await saveAttachment(event.id, { name: att.name, type: att.type, size: att.size, data: att.data.buffer.slice(att.data.byteOffset, att.data.byteOffset+att.data.byteLength) }, cfg.email) }
          catch (e) { errors.push(`Allegato ${att.name}: ${(e as Error).message}`) }
        }
        imported++
      } catch (e) { errors.push(`UID ${uid}: ${(e as Error).message}`) }
    }
    await db.gmailConfig.update({ where: { id: 'singleton' }, data: { lastSyncAt: new Date(), lastSyncCount: imported } })
    return { imported, skipped, errors }
  } finally { if (lock) lock.release(); await client.logout().catch(()=>{}) }
}
