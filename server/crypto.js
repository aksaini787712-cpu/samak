import crypto from 'node:crypto'
import { APP_SECRET } from './config.js'

const AES_KEY = crypto.createHash('sha256').update(`aes:${APP_SECRET}`).digest()
const HMAC_KEY = crypto.createHash('sha256').update(`hmac:${APP_SECRET}`).digest()

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex')
  return `scrypt:${salt}:${hash}`
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored || '').split(':')
    if (scheme !== 'scrypt' || !salt || !hash) return false
    const expected = Buffer.from(hash, 'hex')
    const actual = crypto.scryptSync(String(password), salt, 64)
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

/** AES-256-GCM encryption for provider API keys at rest. */
export function encryptSecret(plain) {
  if (!plain) return ''
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', AES_KEY, iv)
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

export function decryptSecret(payload) {
  if (!payload) return ''
  try {
    const [version, ivB64, tagB64, dataB64] = String(payload).split(':')
    if (version !== 'v1') return ''
    const decipher = crypto.createDecipheriv('aes-256-gcm', AES_KEY, Buffer.from(ivB64, 'base64'))
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8')
  } catch {
    return ''
  }
}

export function maskSecret(value) {
  const text = String(value || '')
  if (!text) return ''
  if (text.length <= 8) return '••••••••'
  return `${text.slice(0, 4)}••••••••${text.slice(-4)}`
}

const b64url = (buf) => Buffer.from(buf).toString('base64url')

export function signToken(payload, ttlMs) {
  const body = { ...payload, exp: Date.now() + ttlMs }
  const data = b64url(JSON.stringify(body))
  const sig = crypto.createHmac('sha256', HMAC_KEY).update(data).digest('base64url')
  return `${data}.${sig}`
}

export function verifyToken(token) {
  try {
    const [data, sig] = String(token || '').split('.')
    if (!data || !sig) return null
    const expected = crypto.createHmac('sha256', HMAC_KEY).update(data).digest('base64url')
    const a = Buffer.from(sig)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
    const body = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'))
    if (!body || typeof body.exp !== 'number' || body.exp < Date.now()) return null
    return body
  } catch {
    return null
  }
}

export function randomCode(prefix, length = 6) {
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let out = ''
  const bytes = crypto.randomBytes(length)
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length]
  return `${prefix}${out}`
}

export function randomToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url')
}
