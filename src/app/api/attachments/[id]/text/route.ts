import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const att = await db.attachment.findUnique({ where: { id } })
  if (!att) return NextResponse.json({ error: 'Allegato non trovato' }, { status: 404 })
  return NextResponse.json({ id: att.id, originalName: att.originalName, mimeType: att.mimeType, text: att.textContent || '', hasText: !!att.textContent })
}
