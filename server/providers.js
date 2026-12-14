import { decryptSecret } from './crypto.js'
import { query, one } from './db.js'
import { HttpError, normalizeOrderStatus } from './util.js'

const TIMEOUT_MS = 20000

async function callProvider(provider, params) {
  const key = decryptSecret(provider.api_key_encrypted)
  if (!key) throw new HttpError(400, 'Provider API key is missing or could not be decrypted. Re-save the provider key.')
  if (!/^https?:\/\//i.test(provider.api_url || '')) throw new HttpError(400, 'Provider API URL must start with http:// or https://.')
  const body = new URLSearchParams({ key, ...params })
  let response
  try {
    response = await fetch(provider.api_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    throw new HttpError(502, `Provider request failed: ${error.message}`)
  }
  const text = await response.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new HttpError(502, `Provider returned a non-JSON response (HTTP ${response.status}).`)
  }
  if (!response.ok) throw new HttpError(502, `Provider responded with HTTP ${response.status}.`)
  if (data && data.error) throw new HttpError(400, `Provider error: ${data.error}`)
  return data
}

export async function providerBalance(provider) {
  const data = await callProvider(provider, { action: 'balance' })
  return { balance: String(data.balance ?? ''), currency: String(data.currency ?? '') }
}

function mapProviderType(type) {
  const value = String(type || '').toLowerCase()
  if (value.includes('package') || value.includes('subscription')) return null
  return 'quantity'
}

/** Import the provider catalogue, keeping our own pricing markup. */
export async function importProviderServices(provider, usdInr) {
  const data = await callProvider(provider, { action: 'services' })
  if (!Array.isArray(data)) throw new HttpError(502, 'Provider did not return a service list.')
  const markup = 1 + Number(provider.markup_percent || 0) / 100
  const fx = String(provider.currency || 'INR').toUpperCase() === 'USD' ? Number(usdInr) || 88 : 1
  let created = 0
  let updated = 0
  for (const item of data) {
    const type = mapProviderType(item.type)
    if (!type) continue
    const rate = Number(item.rate)
    if (!Number.isFinite(rate) || rate <= 0) continue
    const ratePaise = Math.round(rate * fx * markup * 100)
    const name = String(item.name || `Service ${item.service}`).slice(0, 200)
    const category = String(item.category || 'General').slice(0, 80)
    const platform = detectPlatform(name, category)
    const min = Math.max(1, Number(item.min) || 1)
    const max = Math.max(min, Number(item.max) || 100000)
    const existing = await one('SELECT id FROM services WHERE provider_id = $1 AND provider_service_id = $2', [
      provider.id,
      String(item.service),
    ])
    if (existing) {
      await query('UPDATE services SET rate_paise = $1, min_qty = $2, max_qty = $3, name = $4 WHERE id = $5', [
        ratePaise,
        min,
        max,
        name,
        existing.id,
      ])
      updated += 1
    } else {
      await query(
        `INSERT INTO services (platform, category, name, description, type, rate_paise, min_qty, max_qty, provider_id, provider_service_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          platform,
          category,
          name,
          'Imported from provider API. Delivery depends on provider stock and platform policies.',
          type,
          ratePaise,
          min,
          max,
          provider.id,
          String(item.service),
        ],
      )
      created += 1
    }
  }
  await query('UPDATE api_providers SET last_sync = now() WHERE id = $1', [provider.id])
  return { created, updated, total: data.length }
}

/** Re-read rates from the provider and re-apply markup. */
export async function syncProviderPrices(provider, usdInr) {
  const data = await callProvider(provider, { action: 'services' })
  if (!Array.isArray(data)) throw new HttpError(502, 'Provider did not return a service list.')
  const markup = 1 + Number(provider.markup_percent || 0) / 100
  const fx = String(provider.currency || 'INR').toUpperCase() === 'USD' ? Number(usdInr) || 88 : 1
  const byId = new Map(data.map((item) => [String(item.service), item]))
  const rows = await query('SELECT id, provider_service_id FROM services WHERE provider_id = $1', [provider.id])
  let updated = 0
  for (const row of rows) {
    const item = byId.get(String(row.provider_service_id))
    if (!item) continue
    const rate = Number(item.rate)
    if (!Number.isFinite(rate) || rate <= 0) continue
    await query('UPDATE services SET rate_paise = $1 WHERE id = $2', [Math.round(rate * fx * markup * 100), row.id])
    updated += 1
  }
  await query('UPDATE api_providers SET last_sync = now() WHERE id = $1', [provider.id])
  return { updated, total: rows.length }
}

export async function submitProviderOrder(provider, service, order) {
  const data = await callProvider(provider, {
    action: 'add',
    service: String(service.provider_service_id),
    link: order.link,
    quantity: String(order.quantity),
  })
  if (!data.order) throw new HttpError(502, 'Provider did not return an order id.')
  await query('UPDATE orders SET provider_order_id = $1, status = $2, updated_at = now() WHERE id = $3', [
    String(data.order),
    'in_progress',
    order.id,
  ])
  return String(data.order)
}

export async function fetchProviderOrderStatus(provider, order) {
  if (!order.provider_order_id) throw new HttpError(400, 'This order has no provider order id yet.')
  const data = await callProvider(provider, { action: 'status', order: String(order.provider_order_id) })
  const status = normalizeOrderStatus(data.status)
  await query(
    `UPDATE orders SET status = $1, start_count = $2, remains = $3, updated_at = now() WHERE id = $4`,
    [status, Number(data.start_count) || 0, Number(data.remains) || 0, order.id],
  )
  return { status, start_count: Number(data.start_count) || 0, remains: Number(data.remains) || 0 }
}

export async function cancelProviderOrder(provider, order) {
  if (!order.provider_order_id) throw new HttpError(400, 'This order has no provider order id yet.')
  await callProvider(provider, { action: 'cancel', orders: String(order.provider_order_id) })
  return { canceled: true }
}

export function detectPlatform(name, category) {
  const haystack = `${name} ${category}`.toLowerCase()
  if (haystack.includes('instagram') || haystack.includes('insta') || haystack.includes('reel')) return 'instagram'
  if (haystack.includes('facebook') || haystack.includes('fb ')) return 'facebook'
  if (haystack.includes('youtube') || haystack.includes('yt ')) return 'youtube'
  if (haystack.includes('telegram') || haystack.includes('tg ')) return 'telegram'
  if (haystack.includes('twitter') || haystack.includes(' x ')) return 'twitter'
  return 'other'
}
