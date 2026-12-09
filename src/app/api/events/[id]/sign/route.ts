import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serialize } from '@/lib/events'
import { requireUser } from '@/lib/auth'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const { id } = await params
  const event = await db.event.findUnique({ where: { id }, include: { signatures: true, attachments: true } })
  if (!event) return NextResponse.json({ error: 'Evento non trovato' }, { status: 404 })
  if (!event.needsSign) return NextResponse.json({ error: 'Questo evento non richiede firma' }, { status: 400 })
  const already = event.signatures.some(s => s.email.toLowerCase() === user.email.toLowerCase())
  if (already) return NextResponse.json({ error: 'Hai già firmato questo evento' }, { status: 409 })
  await db.signature.create({ data: { name: user.name, email: user.email, eventId: id } })
  const refreshed = await db.event.findUnique({ where: { id }, include: { signatures: true, attachments: true } })
  return NextResponse.json({ event: serialize(refreshed!) })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const { id } = await params
  const event = await db.event.findUnique({ where: { id }, include: { signatures: true, attachments: true } })
  if (!event) return NextResponse.json({ error: 'Evento non trovato' }, { status: 404 })
  const mine = event.signatures.find(s => s.email.toLowerCase() === user.email.toLowerCase())
  if (!mine) return NextResponse.json({ error: 'Nessuna tua firma da revocare' }, { status: 404 })
  await db.signature.delete({ where: { id: mine.id } })
  const refreshed = await db.event.findUnique({ where: { id }, include: { signatures: true, attachments: true } })
  return NextResponse.json({ event: serialize(refreshed!) })
}
