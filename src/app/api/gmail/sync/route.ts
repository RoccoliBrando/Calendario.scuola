import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireUser } from '@/lib/auth'
import { syncGmail } from '@/lib/gmail'

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  const cfg = await db.gmailConfig.findUnique({ where: { id: 'singleton' } })
  if (!cfg) return NextResponse.json({ error: 'Configura prima Gmail nelle impostazioni' }, { status: 400 })
  try {
    const result = await syncGmail()
    return NextResponse.json(result)
  } catch (e) {
    const msg = (e as Error).message
    if (/auth/i.test(msg)) return NextResponse.json({ error: 'Autenticazione Gmail fallita: verifica email e app password' }, { status: 401 })
    if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(msg)) return NextResponse.json({ error: 'Impossibile connettersi a imap.gmail.com (rete)' }, { status: 502 })
    return NextResponse.json({ error: `Errore sincronizzazione: ${msg}` }, { status: 500 })
  }
}
