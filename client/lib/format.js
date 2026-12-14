export const inr = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

export const inrPlain = (rupees) =>
  `₹${Number(rupees || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export const rateLabel = (service) =>
  service.type === 'campaign' ? 'Budget based' : `${inr(service.rate_paise)} / 1000`

export function priceFor(service, quantity) {
  const qty = Number(quantity)
  if (!service || !Number.isFinite(qty) || qty <= 0) return 0
  if (service.type === 'campaign') return Math.round(qty * 100)
  return Math.round((service.rate_paise * qty) / 1000)
}

export function dateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function dateOnly(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const STATUS_LABELS = {
  pending: 'Pending',
  in_progress: 'In Progress',
  processing: 'Processing',
  completed: 'Completed',
  partial: 'Partial',
  canceled: 'Canceled',
  refunded: 'Refunded',
  approved: 'Approved',
  rejected: 'Rejected',
  open: 'Open',
  answered: 'Answered',
  closed: 'Closed',
  active: 'Active',
  suspended: 'Suspended',
  inactive: 'Inactive',
}

export const statusLabel = (status) => STATUS_LABELS[status] || status || '—'

export const ORDER_STATUSES = [
  'pending',
  'in_progress',
  'processing',
  'completed',
  'partial',
  'canceled',
  'refunded',
]

export const PLATFORMS = [
  { id: 'instagram', name: 'Instagram', color: '#e1306c' },
  { id: 'facebook', name: 'Facebook', color: '#1877f2' },
  { id: 'youtube', name: 'YouTube', color: '#ff0033' },
  { id: 'telegram', name: 'Telegram', color: '#2aabee' },
]

export const platformName = (id) => PLATFORMS.find((item) => item.id === id)?.name || id

export const copyToClipboard = async (text) => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {}
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}
