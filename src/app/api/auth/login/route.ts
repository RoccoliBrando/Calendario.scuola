import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyPassword, createSession, sessionCookie } from '@/lib/auth'

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON non valido' }, { status: 400 }) }
  const p = body as Record<string, unknown>
  const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : ''
  const password = typeof p.password === 'string' ? p.password : ''
  if (!email || !password) return NextResponse.json({ error: 'Email e password obbligatorie' }, { status: 400 })
  const user = await db.user.findUnique({ where: { email } })
  if (!user || !verifyPassword(password, user.passwordHash))
    return NextResponse.json({ error: 'Credenziali non valide' }, { status: 401 })
  const token = await createSession(user.id)
  const res = NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } })
  res.headers.set('Set-Cookie', sessionCookie(token))
  return res
}
