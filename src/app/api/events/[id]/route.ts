import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serialize, validateEventPayload } from '@/lib/events'
import { requireUser } from '@/lib/auth'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const { id } = await params
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON non valido' }, { status: 400 }) }
  const data = validateEventPayload(body)
  if (!data) return NextResponse.json({ error: 'Dati non validi' }, { status: 400 })
  const existing = await db.event.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Evento non trovato' }, { status: 404 })
  const updated = await db.event.update({ where: { id }, data: { title: data.title, num: data.num, start: data.start, end: data.end, cat: data.cat, audience: data.audience, link: data.link, desc: data.desc, needsSign: data.needsSign }, include: { signatures: true, attachments: true } })
  return NextResponse.json({ event: serialize(updated) })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const { id } = await params
  const existing = await db.event.findUnique({ where: { id } })
  if (!existing) return NextResponse.json({ error: 'Evento non trovato' }, { status: 404 })
  await db.event.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
