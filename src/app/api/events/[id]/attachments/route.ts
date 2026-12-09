import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serialize } from '@/lib/events'
import { requireUser } from '@/lib/auth'

/// GET /api/events/[id]/attachments -> lista allegati di un evento.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const event = await db.event.findUnique({ where: { id }, include: { attachments: true } })
  if (!event) return NextResponse.json({ error: 'Evento non trovato' }, { status: 404 })
  return NextResponse.json({ attachments: event.attachments.map(a => ({ id: a.id, originalName: a.originalName, mimeType: a.mimeType, size: a.size, url: `/api/attachments/${a.id}` })) })
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const { id } = await params
  const event = await db.event.findUnique({ where: { id } })
  if (!event) return NextResponse.json({ error: 'Evento non trovato' }, { status: 404 })
  const form = await req.formData()
  const files = form.getAll('files').filter((f): f is File => f instanceof File)
  if (files.length === 0) return NextResponse.json({ error: 'Nessun file ricevuto' }, { status: 400 })
  const { saveAttachment } = await import('@/lib/attachments')
  const created = []
  for (const file of files) {
    try { created.push(await saveAttachment(id, { name: file.name, type: file.type, size: file.size, data: await file.arrayBuffer() }, user.email)) }
    catch (e) { console.error(`Upload fallito per ${file.name}:`, (e as Error).message) }
  }
  if (created.length === 0) return NextResponse.json({ error: 'Nessun file caricato (verifica tipo e dimensione)' }, { status: 400 })
  const refreshed = await db.event.findUnique({ where: { id }, include: { signatures: true, attachments: true } })
  return NextResponse.json({ event: serialize(refreshed!), uploaded: created.length })
}
