import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { COOKIE_CLEAR, getToken } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const token = getToken(req)
  if (token) await db.session.deleteMany({ where: { token } }).catch(()=>{})
  const res = NextResponse.json({ ok: true })
  res.headers.set('Set-Cookie', COOKIE_CLEAR)
  return res
}
