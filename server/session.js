import { SESSION_COOKIE, SESSION_TTL_MS, OWNER_EMAIL } from './config.js'
import { signToken, verifyToken } from './crypto.js'
import { one } from './db.js'

export function parseCookies(header) {
  const out = {}
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const key = part.slice(0, index).trim()
    if (!key) continue
    out[key] = decodeURIComponent(part.slice(index + 1).trim())
  }
  return out
}

export function startSession(res, req, user) {
  const token = signToken({ uid: user.id }, SESSION_TTL_MS)
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: SESSION_TTL_MS,
    path: '/',
  })
}

export function endSession(res) {
  res.clearCookie(SESSION_COOKIE, { path: '/' })
}

export const USER_COLUMNS = `u.id, u.name, u.email, u.phone, u.role, u.status, u.created_at,
  COALESCE(w.balance_paise, 0) AS balance_paise`

export async function attachUser(req, res, next) {
  try {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE]
    if (!token) return next()
    const payload = verifyToken(token)
    if (!payload || !payload.uid) return next()
    const user = await one(
      `SELECT ${USER_COLUMNS} FROM users u LEFT JOIN wallets w ON w.user_id = u.id WHERE u.id = $1`,
      [payload.uid],
    )
    if (user && user.status === 'active') req.user = user
    next()
  } catch (error) {
    next(error)
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in to continue.' })
  next()
}

/** Only the single configured owner account can reach admin endpoints. */
export async function requireAdmin(req, res, next) {
  try {
    if (!req.user) return res.status(401).json({ error: 'Please log in to continue.' })
    if (req.user.role !== 'admin' || req.user.email.toLowerCase() !== OWNER_EMAIL.toLowerCase()) {
      return res.status(403).json({ error: 'Super admin access is restricted to the owner account.' })
    }
    const ownerRow = await one('SELECT id FROM admins WHERE user_id = $1 AND lower(email) = $2', [
      req.user.id,
      OWNER_EMAIL.toLowerCase(),
    ])
    if (!ownerRow) return res.status(403).json({ error: 'Super admin access is restricted to the owner account.' })
    next()
  } catch (error) {
    next(error)
  }
}

const buckets = new Map()

export function rateLimit({ windowMs = 10 * 60 * 1000, max = 30, name = 'default' } = {}) {
  return (req, res, next) => {
    const key = `${name}:${req.ip || 'unknown'}`
    const now = Date.now()
    const bucket = buckets.get(key)
    if (!bucket || bucket.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs })
      return next()
    }
    bucket.count += 1
    if (bucket.count > max) {
      const retry = Math.ceil((bucket.resetAt - now) / 1000)
      res.set('Retry-After', String(retry))
      return res.status(429).json({ error: `Too many attempts. Please try again in ${Math.ceil(retry / 60)} minutes.` })
    }
    next()
  }
}
