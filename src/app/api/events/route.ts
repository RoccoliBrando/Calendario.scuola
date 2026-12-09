import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { loadAllEvents, serialize, validateEventPayload } from '@/lib/events'
import { requireUser } from '@/lib/auth'

export async function GET() {
  const events = await loadAllEvents()
  return NextResponse.json({ events: events.map(serialize) })
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON non valido' }, { status: 400 }) }
  const data = validateEventPayload(body)
  if (!data) return NextResponse.json({ error: 'Dati evento non validi' }, { status: 400 })
  const created = await db.event.create({ data: { title: data.title, num: data.num, start: data.start, end: data.end, cat: data.cat, audience: data.audience, link: data.link, desc: data.desc, needsSign: data.needsSign }, include: { signatures: true, attachments: true } })
  return NextResponse.json({ event: serialize(created) }, { status: 201 })
}
