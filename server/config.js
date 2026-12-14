import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

export const ROOT = process.cwd()
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data')
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
fs.mkdirSync(UPLOAD_DIR, { recursive: true })

function loadSecret() {
  if (process.env.APP_SECRET) return process.env.APP_SECRET
  const file = path.join(DATA_DIR, 'app-secret.key')
  try {
    const saved = fs.readFileSync(file, 'utf8').trim()
    if (saved.length >= 32) return saved
  } catch {}
  const generated = crypto.randomBytes(32).toString('hex')
  try {
    fs.writeFileSync(file, generated, { mode: 0o600 })
  } catch {}
  return generated
}

export const APP_SECRET = loadSecret()
export const PORT = Number(process.env.PORT || 3000)

// The single owner / super admin of this panel.
export const OWNER_EMAIL = 'samsaini78771@gmail.com'
export const OWNER_NAME = 'SAM (Owner)'
// Initial owner password. Set OWNER_PASSWORD in the environment to rotate it.
export const OWNER_PASSWORD = process.env.OWNER_PASSWORD || 'SamPanel@78771'
// Owner mobile used as the second check for instant self-service password reset.
export const OWNER_PHONE = process.env.OWNER_PHONE || '7877120425'

export const SITE = {
  name: 'SAM SMM PANEL',
  tagline: 'Grow Your Social Media With SAM.',
  ownerEmail: OWNER_EMAIL,
}

export const DEFAULT_SETTINGS = {
  site_name: SITE.name,
  tagline: SITE.tagline,
  upi_id: '7877120425@ybl',
  payee_name: 'ANIL KUMAR SAINI',
  payment_app: 'PhonePe',
  qr_image: '/phonepe-qr.png',
  min_deposit: '50',
  support_email: OWNER_EMAIL,
  support_whatsapp: '',
  support_hours: 'Mon - Sat, 10:00 AM - 8:00 PM IST',
  announcement: 'Wallet top-ups are verified manually by the admin, usually within 30 minutes.',
  currency: 'INR',
  usd_inr: '88',
  orders_enabled: 'true',
}

export const SESSION_COOKIE = 'sam_session'
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7
