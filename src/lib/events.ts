import { db } from '@/lib/db'
import type { Event, Signature, Attachment } from '@prisma/client'

export const CATS = ['circolare', 'docenti', 'studenti', 'riunione', 'scadenza'] as const
export type Cat = (typeof CATS)[number]
export const AUDIENCES = ['docenti', 'studenti', 'tutti'] as const
export type Audience = (typeof AUDIENCES)[number]

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
export function fromDateStr(s: string): Date {
  const [y,m,d] = s.split('-').map(Number)
  if (!y||!m||!d) throw new Error(`Data non valida: ${s}`)
  return new Date(y, m-1, d)
}

export interface EventDTO {
  id: string; title: string; num: string; start: string; end: string
  cat: string; audience: string; link: string; desc: string; needsSign: boolean
  signatures: { name: string; email?: string; at: string }[]
  attachments: { id: string; originalName: string; mimeType: string; size: number }[]
}

type EventWithRels = Event & { signatures: Signature[]; attachments: Attachment[] }

export function serialize(e: EventWithRels): EventDTO {
  return {
    id: e.id, title: e.title, num: e.num ?? '', start: toDateStr(e.start),
    end: e.end ? toDateStr(e.end) : '', cat: e.cat, audience: e.audience,
    link: e.link ?? '', desc: e.desc ?? '', needsSign: e.needsSign,
    signatures: (e.signatures ?? []).map(s => ({ name: s.name, email: s.email||undefined, at: s.at.toISOString() })).sort((a,b)=>a.name.localeCompare(b.name)),
    attachments: (e.attachments ?? []).map(a => ({ id: a.id, originalName: a.originalName, mimeType: a.mimeType, size: a.size })).sort((a,b)=>a.originalName.localeCompare(b.originalName)),
  }
}

export async function loadAllEvents(): Promise<EventWithRels[]> {
  return db.event.findMany({ include: { signatures: true, attachments: true }, orderBy: { start: 'asc' } })
}

export function validateEventPayload(input: unknown) {
  if (!input || typeof input !== 'object') return null
  const p = input as Record<string, unknown>
  const title = typeof p.title === 'string' ? p.title.trim().slice(0,200) : ''
  if (!title) return null
  const startStr = typeof p.start === 'string' ? p.start : ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startStr)) return null
  let start: Date
  try { start = fromDateStr(startStr) } catch { return null }
  const endStr = typeof p.end === 'string' ? p.end : ''
  let end: Date | null = null
  if (endStr && /^\d{4}-\d{2}-\d{2}$/.test(endStr)) {
    try { end = fromDateStr(endStr) } catch { return null }
    if (end < start) return null
  }
  const cat = CATS.includes(p.cat as Cat) ? (p.cat as Cat) : 'circolare'
  const audience = AUDIENCES.includes(p.audience as Audience) ? (p.audience as Audience) : 'tutti'
  let link = ''
  if (typeof p.link === 'string') {
    const t = p.link.trim()
    if (t) { try { const u = new URL(t); if (/^https?:$/.test(u.protocol)) link = u.href } catch {} }
  }
  const num = typeof p.num === 'string' ? p.num.trim().slice(0,20) : ''
  const desc = typeof p.desc === 'string' ? p.desc.slice(0,2000) : ''
  const needsSign = !!p.needsSign
  return { title, num, start, end, cat, audience, link, desc, needsSign }
}
