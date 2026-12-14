import { Router } from 'express'
import { hashPassword, verifyPassword } from '../crypto.js'
import { one, query, getSettings } from '../db.js'
import { HttpError, ah, isEmail, optionalStr, str } from '../util.js'
import { USER_COLUMNS, endSession, rateLimit, requireAuth, startSession } from '../session.js'

const router = Router()
const authLimit = rateLimit({ name: 'auth', max: 40, windowMs: 10 * 60 * 1000 })

async function loadUser(id) {
  return one(
    `SELECT ${USER_COLUMNS} FROM users u LEFT JOIN wallets w ON w.user_id = u.id WHERE u.id = $1`,
    [id],
  )
}

export const publicSettings = async () => {
  const settings = await getSettings()
  const keys = [
    'site_name',
    'tagline',
    'upi_id',
    'payee_name',
    'payment_app',
    'qr_image',
    'min_deposit',
    'support_email',
    'support_whatsapp',
    'support_hours',
    'announcement',
    'currency',
  ]
  const out = {}
  for (const key of keys) out[key] = settings[key] ?? ''
  return out
}

router.post(
  '/register',
  authLimit,
  ah(async (req, res) => {
    const name = str(req.body?.name, { min: 2, max: 60, field: 'Name' })
    const email = String(req.body?.email || '').trim().toLowerCase()
    if (!isEmail(email)) throw new HttpError(400, 'Please enter a valid email address.')
    const password = String(req.body?.password || '')
    if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters long.')
    if (password.length > 100) throw new HttpError(400, 'Password is too long.')
    const phone = optionalStr(req.body?.phone, 20)

    const existing = await one('SELECT id FROM users WHERE lower(email) = $1', [email])
    if (existing) throw new HttpError(409, 'An account with this email already exists. Please log in.')

    const created = await one(
      'INSERT INTO users (name, email, phone, password_hash) VALUES ($1, $2, $3, $4) RETURNING id',
      [name, email, phone, hashPassword(password)],
    )
    await query('INSERT INTO wallets (user_id, balance_paise) VALUES ($1, 0) ON CONFLICT (user_id) DO NOTHING', [
      created.id,
    ])
    const user = await loadUser(created.id)
    startSession(res, req, user)
    res.status(201).json({ user })
  }),
)

router.post(
  '/login',
  authLimit,
  ah(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const password = String(req.body?.password || '')
    if (!email || !password) throw new HttpError(400, 'Email and password are required.')
    const account = await one('SELECT * FROM users WHERE lower(email) = $1', [email])
    if (!account || !verifyPassword(password, account.password_hash)) {
      throw new HttpError(401, 'Invalid email or password.')
    }
    if (account.status !== 'active') throw new HttpError(403, 'Your account is suspended. Please contact support.')
    const user = await loadUser(account.id)
    startSession(res, req, user)
    res.json({ user })
  }),
)

router.post('/logout', (req, res) => {
  endSession(res)
  res.json({ ok: true })
})

router.get(
  '/me',
  ah(async (req, res) => {
    res.json({ user: req.user || null, settings: await publicSettings() })
  }),
)

router.put(
  '/profile',
  requireAuth,
  ah(async (req, res) => {
    const name = str(req.body?.name, { min: 2, max: 60, field: 'Name' })
    const phone = optionalStr(req.body?.phone, 20)
    await query('UPDATE users SET name = $1, phone = $2 WHERE id = $3', [name, phone, req.user.id])
    res.json({ user: await loadUser(req.user.id) })
  }),
)

router.post(
  '/change-password',
  requireAuth,
  authLimit,
  ah(async (req, res) => {
    const current = String(req.body?.current_password || '')
    const next = String(req.body?.new_password || '')
    if (next.length < 8) throw new HttpError(400, 'New password must be at least 8 characters long.')
    const account = await one('SELECT password_hash FROM users WHERE id = $1', [req.user.id])
    if (!account || !verifyPassword(current, account.password_hash)) {
      throw new HttpError(400, 'Your current password is incorrect.')
    }
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashPassword(next), req.user.id])
    res.json({ ok: true })
  }),
)

router.post(
  '/forgot-password',
  authLimit,
  ah(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase()
    if (!isEmail(email)) throw new HttpError(400, 'Please enter a valid email address.')
    const account = await one('SELECT id FROM users WHERE lower(email) = $1', [email])
    if (account) {
      const pending = await one("SELECT id FROM password_resets WHERE user_id = $1 AND status = 'pending'", [
        account.id,
      ])
      if (!pending) {
        await query('INSERT INTO password_resets (user_id, email) VALUES ($1, $2)', [account.id, email])
      }
    }
    res.json({
      ok: true,
      message:
        'Password reset request received. The panel owner will reset your password and contact you at your registered email.',
    })
  }),
)

export default router
