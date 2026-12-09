import { NextRequest, NextResponse } from 'next/server'
import { loadAllEvents, serialize } from '@/lib/events'
import { requireUser } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const events = await loadAllEvents()
  const today = new Date().toISOString().slice(0,10)
  return NextResponse.json(events.map(serialize), { headers: { 'Content-Disposition': `attachment; filename="circolari-${today}.json"` } })
}
