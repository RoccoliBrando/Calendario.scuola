import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { readAttachmentFile, deleteAttachment } from '@/lib/attachments'
import { requireUser } from '@/lib/auth'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const att = await db.attachment.findUnique({ where: { id } })
  if (!att) return NextResponse.json({ error: 'Allegato non trovato' }, { status: 404 })
  try {
    const data = await readAttachmentFile(att.filename)
    const headers = new Headers()
    headers.set('Content-Type', att.mimeType)
    headers.set('Content-Length', String(data.length))
    headers.set('Content-Disposition', `inline; filename="${encodeURIComponent(att.originalName)}"`)
    headers.set('Cache-Control', 'private, max-age=3600')
    return new NextResponse(data, { headers })
  } catch { return NextResponse.json({ error: 'File non trovato su disco' }, { status: 410 }) }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const { id } = await params
  const ok = await deleteAttachment(id)
  if (!ok) return NextResponse.json({ error: 'Allegato non trovato' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
