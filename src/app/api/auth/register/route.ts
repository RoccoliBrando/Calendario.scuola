import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword, createSession, sessionCookie } from '@/lib/auth'

export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'JSON non valido' }, { status: 400 }) }
  const p = body as Record<string, unknown>
  const name = typeof p.name === 'string' ? p.name.trim().replace(/\s+/g,' ').slice(0,120) : ''
  const email = typeof p.email === 'string' ? p.email.trim().toLowerCase().slice(0,200) : ''
  const password = typeof p.password === 'string' ? p.password : ''
  if (!name) return NextResponse.json({ error: 'Nome e cognome obbligatori' }, { status: 400 })
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Email non valida' }, { status: 400 })
  if (password.length < 6) return NextResponse.json({ error: 'Password di almeno 6 caratteri' }, { status: 400 })
  const existing = await db.user.findUnique({ where: { email } })
  if (existing) return NextResponse.json({ error: 'Email già registrata' }, { status: 409 })
  const user = await db.user.create({ data: { name, email, passwordHash: hashPassword(password) } })
  const token = await createSession(user.id)
  const res = NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } }, { status: 201 })
  res.headers.set('Set-Cookie', sessionCookie(token))
  return res
}
