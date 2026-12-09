import { db } from '@/lib/db'
import { scryptSync, randomBytes, timingSafeEqual } from 'crypto'
import type { NextRequest } from 'next/server'
import type { User } from '@prisma/client'

export const COOKIE_NAME = 'circolari_session'
const SESSION_DAYS = 30

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const h = Buffer.from(hash, 'hex'), t = scryptSync(password, salt, 64)
  return h.length === t.length && timingSafeEqual(h, t)
}
export function newToken(): string { return randomBytes(32).toString('hex') }
export async function createSession(userId: string): Promise<string> {
  const token = newToken()
  await db.session.create({ data: { token, userId, expiresAt: new Date(Date.now()+SESSION_DAYS*86400000) } })
  return token
}
export function sessionCookie(token: string): string {
  const p = [`${COOKIE_NAME}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${SESSION_DAYS*86400}`]
  if (process.env.NODE_ENV === 'production') p.push('Secure')
  return p.join('; ')
}
export const COOKIE_CLEAR = `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
export function getToken(req: NextRequest): string | null {
  const h = req.headers.get('cookie') || ''
  const m = h.match(new RegExp(`${COOKIE_NAME}=([^;]+)`))
  return m ? m[1] : null
}
export type PublicUser = Pick<User, 'id'|'email'|'name'>
export async function getCurrentUser(req: NextRequest): Promise<PublicUser | null> {
  const token = getToken(req)
  if (!token) return null
  const s = await db.session.findUnique({ where: { token }, include: { user: true } })
  if (!s) return null
  if (s.expiresAt < new Date()) { await db.session.delete({ where: { id: s.id } }).catch(()=>{}); return null }
  return { id: s.user.id, email: s.user.email, name: s.user.name }
}
export async function requireUser(req: NextRequest) { return getCurrentUser(req) }
