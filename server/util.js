export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function ah(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next)
}

export const toPaise = (rupees) => Math.round(Number(rupees) * 100)
export const toRupees = (paise) => Math.round(Number(paise || 0)) / 100
export const formatINR = (paise) => `₹${toRupees(paise).toFixed(2)}`

/** Server-side authoritative price calculation (all money in paise). */
export function priceFor(service, quantity) {
  if (service.type === 'campaign') return Math.round(quantity * 100)
  return Math.round((Number(service.rate_paise) * quantity) / 1000)
}

export function str(value, { min = 1, max = 500, field = 'Value' } = {}) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length < min) throw new HttpError(400, `${field} must be at least ${min} characters.`)
  if (text.length > max) throw new HttpError(400, `${field} must be at most ${max} characters.`)
  return text
}

export function optionalStr(value, max = 200) {
  const text = typeof value === 'string' ? value.trim() : ''
  return text.slice(0, max)
}

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(value || '').trim())
}

export function int(value, { min = 0, max = Number.MAX_SAFE_INTEGER, field = 'Value' } = {}) {
  const num = Number(value)
  if (!Number.isFinite(num) || !Number.isInteger(num)) throw new HttpError(400, `${field} must be a whole number.`)
  if (num < min) throw new HttpError(400, `${field} must be at least ${min}.`)
  if (num > max) throw new HttpError(400, `${field} must be at most ${max}.`)
  return num
}

export function httpUrl(value, field = 'Link') {
  const text = str(value, { min: 5, max: 500, field })
  let url
  try {
    url = new URL(text)
  } catch {
    throw new HttpError(400, `${field} must be a valid URL starting with http:// or https://.`)
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new HttpError(400, `${field} must start with http:// or https://.`)
  }
  return text
}

export const ORDER_STATUSES = [
  'pending',
  'in_progress',
  'processing',
  'completed',
  'partial',
  'canceled',
  'refunded',
]

export function normalizeOrderStatus(value) {
  const status = String(value || '').toLowerCase()
  return ORDER_STATUSES.includes(status) ? status : 'pending'
}
