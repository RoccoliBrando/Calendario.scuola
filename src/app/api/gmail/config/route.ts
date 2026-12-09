import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireUser } from '@/lib/auth'
import { encryptPassword, toPublic } from '@/lib/gmail'

export async function GET(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const cfg = await db.gmailConfig.findUnique({ where: { id: 'singleton' } })
  if (!cfg) return NextResponse.json({ config: null })
  return NextResponse.json({ config: toPublic(cfg) })
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON non valido' }, { status: 400 }) }
  const p = body as Record<string, unknown>
  const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : ''
  const appPassword = typeof p.appPassword === 'string' ? p.appPassword.trim() : ''
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Email non valida' }, { status: 400 })
  if (appPassword.length < 8) return NextResponse.json({ error: 'App password non valida (min 8 caratteri)' }, { status: 400 })
  const folder = typeof p.folder === 'string' && p.folder ? p.folder : 'INBOX'
  const filterFrom = typeof p.filterFrom === 'string' ? p.filterFrom.trim() : ''
  const filterSubject = typeof p.filterSubject === 'string' ? p.filterSubject.trim() : 'circolare'
  const syncDays = typeof p.syncDays === 'number' && p.syncDays > 0 && p.syncDays <= 365 ? p.syncDays : 30
  const cfg = await db.gmailConfig.upsert({
    where: { id: 'singleton' },
    create: { id: 'singleton', email, appPasswordEnc: encryptPassword(appPassword), folder, filterFrom, filterSubject, syncDays },
    update: { email, appPasswordEnc: encryptPassword(appPassword), folder, filterFrom, filterSubject, syncDays },
  })
  return NextResponse.json({ config: toPublic(cfg) })
}
