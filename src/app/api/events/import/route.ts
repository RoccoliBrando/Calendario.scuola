import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { loadAllEvents, validateEventPayload } from '@/lib/events'
import { requireUser } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON non valido' }, { status: 400 }) }
  if (!Array.isArray(body)) return NextResponse.json({ error: 'Atteso un array di eventi' }, { status: 400 })
  let imported = 0
  for (const raw of body) {
    const data = validateEventPayload(raw)
    if (!data) continue
    const created = await db.event.create({ data: { title: data.title, num: data.num, start: data.start, end: data.end, cat: data.cat, audience: data.audience, link: data.link, desc: data.desc, needsSign: data.needsSign } })
    const sigs = (raw as Record<string,unknown>)?.signatures
    if (Array.isArray(sigs)) {
      for (const s of sigs) {
        if (!s || typeof s !== 'object') continue
        const r = s as Record<string,unknown>
        const name = typeof r.name === 'string' ? r.name.trim().slice(0,120) : ''
        const email = typeof r.email === 'string' ? r.email.trim().toLowerCase().slice(0,200) : ''
        if (!name) continue
        const at = typeof r.at === 'string' ? new Date(r.at) : new Date()
        if (Number.isNaN(at.getTime())) continue
        await db.signature.create({ data: { name, email, at, eventId: created.id } }).catch(()=>{})
      }
    }
    imported++
  }
  return NextResponse.json({ imported })
}
