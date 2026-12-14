import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import { UPLOAD_DIR } from '../config.js'
import { encryptSecret, hashPassword, maskSecret } from '../crypto.js'
import { getSettings, one, purgeUsers, query, setSetting, tx } from '../db.js'
import { requireAdmin, requireAuth } from '../session.js'
import { uploadImage, uploadedUrl } from '../upload.js'
import {
  HttpError,
  ah,
  httpUrl,
  int,
  normalizeOrderStatus,
  optionalStr,
  priceFor,
  str,
  toPaise,
} from '../util.js'
import {
  cancelProviderOrder,
  fetchProviderOrderStatus,
  importProviderServices,
  providerBalance,
  syncProviderPrices,
} from '../providers.js'

const router = Router()
router.use(requireAuth, requireAdmin)

const SETTING_KEYS = new Set([
  'site_name',
  'tagline',
  'upi_id',
  'payee_name',
  'payment_app',
  'qr_image',
  'min_deposit',
  'support<｜begin▁of▁sentence｜>// email'.replace('// ', ''),
  'support_whatsapp',
  'support_hours',
  'announcement',
  'currency',
  'usd_inr',
  'orders_enabled',
])

/* ------------------------------- dashboard ------------------------------- */

router.get(
  '/stats',
  ah(async (req, res) => {
    const totals = await one(`SELECT
      (SELECT COUNT(*)::int FROM users WHERE role = 'user') AS users,
      (SELECT COUNT(*)::int FROM orders) AS orders,
      (SELECT COALESCE(SUM(amount_paise), 0)::int FROM orders WHERE status NOT IN ('canceled', 'refunded')) AS order_value_paise,
      (SELECT COALESCE(SUM(amount_paise), 0)::int FROM orders WHERE status = 'completed') AS completed_value_paise,
      (SELECT COALESCE(SUM(amount_paise), 0)::int FROM payments WHERE status = 'approved') AS revenue_paise,
      (SELECT COUNT(*)::int FROM payments WHERE status = 'pending') AS pending_payments,
      (SELECT COALESCE(SUM(amount_paise), 0)::int FROM payments WHERE status = 'pending') AS pending_payments_paise,
      (SELECT COUNT(*)::int FROM support_tickets WHERE status <> 'closed') AS open_tickets,
      (SELECT COUNT(*)::int FROM api_providers) AS providers,
      (SELECT COUNT(*)::int FROM services WHERE active = TRUE) AS services,
      (SELECT COALESCE(SUM(balance_paise), 0)::int FROM wallets) AS wallet_total_paise,
      (SELECT COUNT(*)::int FROM orders WHERE created_at >= now() - interval '1 day') AS orders_today,
      (SELECT COUNT(*)::int FROM users WHERE created_at >= now() - interval '7 days') AS new_users_week`)

    const recentOrders = await query(
      `SELECT o.*, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC, o.id DESC LIMIT 8`,
    )
    const pendingPayments = await query(
      `SELECT p.*, u.email AS user_email, u.name AS user_name FROM payments p JOIN users u ON u.id = p.user_id
       WHERE p.status = 'pending' ORDER BY p.created_at ASC LIMIT 8`,
    )
    const weekOrders = await query(
      "SELECT created_at, amount_paise FROM orders WHERE created_at >= now() - interval '7 days'",
    )
    const series = []
    for (let i = 6; i >= 0; i -= 1) {
      const day = new Date(Date.now() - i * 86400000)
      const key = day.toISOString().slice(0, 10)
      series.push({ date: key, orders: 0, amount_paise: 0 })
    }
    for (const row of weekOrders) {
      const key = new Date(row.created_at).toISOString().slice(0, 10)
      const bucket = series.find((item) => item.date === key)
      if (bucket) {
        bucket.orders += 1
        bucket.amount_paise += row.amount_paise
      }
    }
    res.json({ totals, recent_orders: recentOrders, pending_payments: pendingPayments, series })
  }),
)

/* --------------------------------- users --------------------------------- */

router.get(
  '/users',
  ah(async (req, res) => {
    const term = String(req.query.search || '').trim().toLowerCase()
    const like = term ? `%${term}%` : ''
    const users = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.created_at,
        COALESCE(w.balance_paise, 0) AS balance_paise,
        (SELECT COUNT(*)::int FROM orders o WHERE o.user_id = u.id) AS order_count,
        (SELECT COALESCE(SUM(o.amount_paise), 0)::int FROM orders o WHERE o.user_id = u.id AND o.status NOT IN ('canceled', 'refunded')) AS spent_paise
       FROM users u LEFT JOIN wallets w ON w.user_id = u.id
       WHERE ($1 = '' OR lower(u.name) LIKE $1 OR lower(u.email) LIKE $1)
       ORDER BY u.created_at DESC, u.id DESC LIMIT 300`,
      [like],
    )
    res.json({ users })
  }),
)

// Owner-only hard reset: removes every account except the owner email.
router.post(
  '/users/reset',
  ah(async (req, res) => {
    const confirm = String(req.body?.confirm || '').trim().toUpperCase()
    if (confirm !== 'RESET') throw new HttpError(400, 'Type RESET to confirm this action.')
    const result = await purgeUsers()
    res.json({
      ok: true,
      ...result,
      message: `Removed ${result.removed_users} account(s). Only ${result.owner_email} remains.`,
    })
  }),
)

router.patch(
  '/users/:id',
  ah(async (req, res) => {
    const userId = int(req.params.id, { min: 1, field: 'User id' })
    const target = await one('SELECT * FROM users WHERE id = $1', [userId])
    if (!target) throw new HttpError(404, 'User not found.')
    const name = req.body?.name !== undefined ? str(req.body.name, { min: 2, max: 60, field: 'Name' }) : target.name
    const phone = req.body?.phone !== undefined ? optionalStr(req.body.phone, 20) : target.phone
    let status = target.status
    if (req.body?.status !== undefined) {
      status = ['active', 'suspended'].includes(String(req.body.status)) ? String(req.body.status) : target.status
    }
    if (target.role === 'admin' && status === 'suspended') {
      throw new HttpError(400, 'The owner account cannot be suspended.')
    }
    await query('UPDATE users SET name = $1, phone = $2, status = $3 WHERE id = $4', [name, phone, status, userId])
    res.json({ ok: true })
  }),
)

router.post(
  '/users/:id/balance',
  ah(async (req, res) => {
    const userId = int(req.params.id, { min: 1, field: 'User id' })
    const amount = Number(req.body?.amount)
    if (!Number.isFinite(amount) || amount === 0) throw new HttpError(400, 'Enter a non-zero amount in INR.')
    const amountPaise = toPaise(amount)
    const note = optionalStr(req.body?.note, 200) || (amountPaise > 0 ? 'Wallet credit by admin' : 'Wallet debit by admin')
    const balance = await tx(async (q) => {
      const rows = await q('SELECT balance_paise FROM wallets WHERE user_id = $1', [userId])
      if (!rows.length) throw new HttpError(404, 'Wallet not found for this user.')
      const next = rows[0].balance_paise + amountPaise
      if (next < 0) throw new HttpError(400, 'Wallet balance cannot go negative.')
      await q('UPDATE wallets SET balance_paise = $1, updated_at = now() WHERE user_id = $2', [next, userId])
      await q(
        `INSERT INTO transactions (user_id, type, amount_paise, balance_after_paise, description, reference)
         VALUES ($1, $2, $3, $4, $5, 'ADMIN')`,
        [userId, amountPaise > 0 ? 'admin_credit' : 'admin_debit', amountPaise, next, note],
      )
      return next
    })
    res.json({ balance_paise: balance })
  }),
)

router.post(
  '/users/:id/reset-password',
  ah(async (req, res) => {
    const userId = int(req.params.id, { min: 1, field: 'User id' })
    const password = String(req.body?.new_password || '')
    if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters long.')
    const target = await one('SELECT id FROM users WHERE id = $1', [userId])
    if (!target) throw new HttpError(404, 'User not found.')
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashPassword(password), userId])
    await query(
      "UPDATE password_resets SET status = 'resolved', resolved_at = now() WHERE user_id = $1 AND status = 'pending'",
      [userId],
    )
    res.json({ ok: true })
  }),
)

/* -------------------------------- services ------------------------------- */

router.get(
  '/services',
  ah(async (req, res) => {
    const services = await query(
      `SELECT s.*, p.name AS provider_name FROM services s
       LEFT JOIN api_providers p ON p.id = s.provider_id
       ORDER BY s.sort_order ASC, s.id ASC`,
    )
    res.json({ services })
  }),
)

function servicePayload(body, existing = null) {
  const platform = str(body?.platform ?? existing?.platform, { min: 2, max: 30, field: 'Platform' }).toLowerCase()
  const category = optionalStr(body?.category ?? existing?.category, 60) || 'General'
  const name = str(body?.name ?? existing?.name, { min: 3, max: 160, field: 'Service name' })
  const description = optionalStr(body?.description ?? existing?.description, 500)
  const type = ['quantity', 'campaign'].includes(String(body?.type ?? existing?.type))
    ? String(body?.type ?? existing?.type)
    : 'quantity'
  const rate = Number(body?.rate ?? (existing ? existing.rate_paise / 100 : 0))
  if (!Number.isFinite(rate) || rate <= 0) throw new HttpError(400, 'Rate must be greater than 0.')
  const minQty = int(body?.min_qty ?? existing?.min_qty ?? 1, { min: 1, field: 'Minimum quantity' })
  const maxQty = int(body?.max_qty ?? existing?.max_qty ?? 1000, { min: minQty, field: 'Maximum quantity' })
  const active = body?.active === undefined ? (existing ? existing.active : true) : Boolean(body.active)
  return {
    platform,
    category,
    name,
    description,
    type,
    rate_paise: toPaise(rate),
    min_qty: minQty,
    max_qty: maxQty,
    active,
  }
}

router.post(
  '/services',
  ah(async (req, res) => {
    const data = servicePayload(req.body)
    const created = await one(
      `INSERT INTO services (platform, category, name, description, type, rate_paise, min_qty, max_qty, active, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0) RETURNING *`,
      [data.platform, data.category, data.name, data.description, data.type, data.rate_paise, data.min_qty, data.max_qty, data.active],
    )
    res.status(201).json({ service: created })
  }),
)

router.put(
  '/services/:id',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Service id' })
    const existing = await one('SELECT * FROM services WHERE id = $1', [id])
    if (!existing) throw new HttpError(404, 'Service not found.')
    const data = servicePayload(req.body, existing)
    const updated = await one(
      `UPDATE services SET platform = $1, category = $2, name = $3, description = $4, type = $5,
        rate_paise = $6, min_qty = $7, max_qty = $8, active = $9 WHERE id = $10 RETURNING *`,
      [data.platform, data.category, data.name, data.description, data.type, data.rate_paise, data.min_qty, data.max_qty, data.active, id],
    )
    res.json({ service: updated })
  }),
)

router.delete(
  '/services/:id',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Service id' })
    const used = await one('SELECT COUNT(*)::int AS count FROM orders WHERE service_id = $1', [id])
    if (used.count > 0) {
      await query('UPDATE services SET active = FALSE WHERE id = $1', [id])
      return res.json({ ok: true, deactivated: true, message: 'Service has orders, so it was deactivated instead of deleted.' })
    }
    await query('DELETE FROM services WHERE id = $1', [id])
    res.json({ ok: true, deleted: true })
  }),
)

/* --------------------------------- orders -------------------------------- */

router.get(
  '/orders',
  ah(async (req, res) => {
    const status = String(req.query.status || '').trim()
    const platform = String(req.query.platform || '').trim().toLowerCase()
    const term = String(req.query.search || '').trim().toLowerCase()
    const params = []
    const clauses = []
    if (status && status !== 'all') {
      params.push(status)
      clauses.push(`o.status = $${params.length}`)
    }
    if (platform && platform !== 'all') {
      params.push(platform)
      clauses.push(`o.platform = $${params.length}`)
    }
    if (term) {
      params.push(`%${term}%`)
      clauses.push(`(lower(o.order_code) LIKE $${params.length} OR lower(o.link) LIKE $${params.length} OR lower(u.email) LIKE $${params.length})`)
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const orders = await query(
      `SELECT o.*, u.email AS user_email, u.name AS user_name FROM orders o JOIN users u ON u.id = o.user_id
       ${where} ORDER BY o.created_at DESC, o.id DESC LIMIT 300`,
      params,
    )
    res.json({ orders })
  }),
)

router.patch(
  '/orders/:id',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Order id' })
    const order = await one('SELECT * FROM orders WHERE id = $1', [id])
    if (!order) throw new HttpError(404, 'Order not found.')
    const status = req.body?.status !== undefined ? normalizeOrderStatus(req.body.status) : order.status
    const startCount = req.body?.start_count !== undefined ? int(req.body.start_count, { min: 0, field: 'Start count' }) : order.start_count
    const remains = req.body?.remains !== undefined ? int(req.body.remains, { min: 0, field: 'Remains' }) : order.remains
    const note = req.body?.note !== undefined ? optionalStr(req.body.note, 500) : order.note

    const result = await tx(async (q) => {
      await q('UPDATE orders SET status = $1, start_count = $2, remains = $3, note = $4, updated_at = now() WHERE id = $5', [
        status,
        startCount,
        remains,
        note,
        id,
      ])
      let refunded = false
      if (['canceled', 'refunded'].includes(status)) {
        const existingRefund = await q(
          "SELECT id FROM transactions WHERE reference = $1 AND type = 'refund'",
          [order.order_code],
        )
        if (!existingRefund.length) {
          const walletRows = await q('SELECT balance_paise FROM wallets WHERE user_id = $1', [order.user_id])
          const balance = walletRows[0]?.balance_paise ?? 0
          const next = balance + order.amount_paise
          await q('UPDATE wallets SET balance_paise = $1, updated_at = now() WHERE user_id = $2', [next, order.user_id])
          await q(
            `INSERT INTO transactions (user_id, type, amount_paise, balance_after_paise, description, reference)
             VALUES ($1, 'refund', $2, $3, $4, $5)`,
            [order.user_id, order.amount_paise, next, `Refund for order ${order.order_code}`, order.order_code],
          )
          refunded = true
        }
      }
      return { refunded }
    })

    res.json({ ok: true, refunded: result.refunded, order: await one('SELECT * FROM orders WHERE id = $1', [id]) })
  }),
)

router.post(
  '/orders/:id/sync',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Order id' })
    const order = await one('SELECT * FROM orders WHERE id = $1', [id])
    if (!order) throw new HttpError(404, 'Order not found.')
    const service = await one('SELECT * FROM services WHERE id = $1', [order.service_id])
    if (!service?.provider_id) throw new HttpError(400, 'This order is not linked to an API provider.')
    const provider = await one('SELECT * FROM api_providers WHERE id = $1', [service.provider_id])
    if (!provider) throw new HttpError(404, 'Provider not found.')
    const status = await fetchProviderOrderStatus(provider, order)
    res.json({ ok: true, ...status })
  }),
)

router.post(
  '/orders/:id/provider-cancel',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Order id' })
    const order = await one('SELECT * FROM orders WHERE id = $1', [id])
    if (!order) throw new HttpError(404, 'Order not found.')
    const service = await one('SELECT * FROM services WHERE id = $1', [order.service_id])
    if (!service?.provider_id) throw new HttpError(400, 'This order is not linked to an API provider.')
    const provider = await one('SELECT * FROM api_providers WHERE id = $1', [service.provider_id])
    if (!provider) throw new HttpError(404, 'Provider not found.')
    await cancelProviderOrder(provider, order)
    await query("UPDATE orders SET status = 'canceled', updated_at = now() WHERE id = $1", [id])
    res.json({ ok: true })
  }),
)

/* -------------------------------- payments ------------------------------- */

router.get(
  '/payments',
  ah(async (req, res) => {
    const status = String(req.query.status || '').trim()
    const params = []
    let where = ''
    if (status && status !== 'all') {
      params.push(status)
      where = 'WHERE p.status = $1'
    }
    const payments = await query(
      `SELECT p.*, u.email AS user_email, u.name AS user_name FROM payments p JOIN users u ON u.id = p.user_id
       ${where} ORDER BY p.created_at DESC, p.id DESC LIMIT 300`,
      params,
    )
    res.json({ payments })
  }),
)

async function reviewPayment(req, approve) {
  const id = int(req.params.id, { min: 1, field: 'Payment id' })
  const note = optionalStr(req.body?.note, 300)
  const payment = await one('SELECT * FROM payments WHERE id = $1', [id])
  if (!payment) throw new HttpError(404, 'Payment request not found.')
  if (payment.status !== 'pending') throw new HttpError(400, `This payment is already ${payment.status}.`)
  return tx(async (q) => {
    let balance = null
    if (approve) {
      const walletRows = await q('SELECT balance_paise FROM wallets WHERE user_id = $1', [payment.user_id])
      if (!walletRows.length) throw new HttpError(404, 'Wallet not found for this user.')
      balance = walletRows[0].balance_paise + payment.amount_paise
      await q('UPDATE wallets SET balance_paise = $1, updated_at = now() WHERE user_id = $2', [balance, payment.user_id])
      await q(
        `INSERT INTO transactions (user_id, type, amount_paise, balance_after_paise, description, reference)
         VALUES ($1, 'deposit', $2, $3, $4, $5)`,
        [payment.user_id, payment.amount_paise, balance, `UPI top-up approved (UTR ${payment.utr})`, payment.payment_code],
      )
    }
    await q(
      "UPDATE payments SET status = $1, admin_note = $2, reviewed_at = now() WHERE id = $3",
      [approve ? 'approved' : 'rejected', note, id],
    )
    return { balance_paise: balance }
  })
}

router.post(
  '/payments/:id/approve',
  ah(async (req, res) => {
    const result = await reviewPayment(req, true)
    res.json({ ok: true, ...result })
  }),
)

router.post(
  '/payments/:id/reject',
  ah(async (req, res) => {
    await reviewPayment(req, false)
    res.json({ ok: true })
  }),
)

router.get(
  '/refunds',
  ah(async (req, res) => {
    const orders = await query(
      `SELECT o.*, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id
       WHERE o.status IN ('canceled', 'refunded') ORDER BY o.updated_at DESC LIMIT 200`,
    )
    const transactions = await query(
      `SELECT t.*, u.email AS user_email FROM transactions t JOIN users u ON u.id = t.user_id
       WHERE t.type = 'refund' ORDER BY t.created_at DESC LIMIT 200`,
    )
    res.json({ orders, transactions })
  }),
)

/* ------------------------------- providers ------------------------------- */

router.get(
  '/providers',
  ah(async (req, res) => {
    const providers = await query(
      `SELECT p.*, (SELECT COUNT(*)::int FROM services s WHERE s.provider_id = p.id) AS service_count
       FROM api_providers p ORDER BY p.id ASC`,
    )
    res.json({
      providers: providers.map((row) => ({
        id: row.id,
        name: row.name,
        api_url: row.api_url,
        api_key_masked: maskSecret('key-' + String(row.id)),
        has_key: Boolean(row.api_key_encrypted),
        status: row.status,
        currency: row.currency,
        markup_percent: row.markup_percent,
        balance: row.balance,
        last_sync: row.last_sync,
        service_count: row.service_count,
      })),
    })
  }),
)

function providerPayload(body) {
  const name = str(body?.name, { min: 2, max: 80, field: 'Provider name' })
  const apiUrl = httpUrl(body?.api_url, 'Provider API URL')
  const currency = ['INR', 'USD'].includes(String(body?.currency || 'INR').toUpperCase())
    ? String(body?.currency || 'INR').toUpperCase()
    : 'INR'
  const markup = Number(body?.markup_percent ?? 0)
  if (!Number.isFinite(markup) || markup < 0 || markup > 100000) throw new HttpError(400, 'Markup must be between 0 and 100000.')
  const status = ['active', 'inactive'].includes(String(body?.status)) ? String(body.status) : 'active'
  return { name, apiUrl, currency, markup: Math.round(markup), status }
}

router.post(
  '/providers',
  ah(async (req, res) => {
    const { name, apiUrl, currency, markup, status } = providerPayload(req.body)
    const apiKey = str(req.body?.api_key, { min: 4, max: 300, field: 'API key' })
    const created = await one(
      `INSERT INTO api_providers (name, api_url, api_key_encrypted, currency, markup_percent, status)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, api_url, currency, markup_percent, status, last_sync`,
      [name, apiUrl, encryptSecret(apiKey), currency, markup, status],
    )
    res.status(201).json({ provider: created })
  }),
)

router.put(
  '/providers/:id',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Provider id' })
    const existing = await one('SELECT * FROM api_providers WHERE id = $1', [id])
    if (!existing) throw new HttpError(404, 'Provider not found.')
    const { name, apiUrl, currency, markup, status } = providerPayload({
      ...existing,
      ...req.body,
      api_url: req.body?.api_url ?? existing.api_url,
    })
    const apiKey = optionalStr(req.body?.api_key, 300)
    const keyEncrypted = apiKey ? encryptSecret(apiKey) : existing.api_key_encrypted
    await query(
      `UPDATE api_providers SET name = $1, api_url = $2, api_key_encrypted = $3, currency = $4,
        markup_percent = $5, status = $6 WHERE id = $7`,
      [name, apiUrl, keyEncrypted, currency, markup, status, id],
    )
    res.json({ ok: true })
  }),
)

router.delete(
  '/providers/:id',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Provider id' })
    await query('UPDATE services SET provider_id = NULL, provider_service_id = NULL WHERE provider_id = $1', [id])
    await query('DELETE FROM api_providers WHERE id = $1', [id])
    res.json({ ok: true })
  }),
)

router.post(
  '/providers/:id/test',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Provider id' })
    const provider = await one('SELECT * FROM api_providers WHERE id = $1', [id])
    if (!provider) throw new HttpError(404, 'Provider not found.')
    const balance = await providerBalance(provider)
    await query('UPDATE api_providers SET balance = $1, last_sync = now() WHERE id = $2', [
      `${balance.balance} ${balance.currency}`.trim(),
      id,
    ])
    res.json({ ok: true, ...balance })
  }),
)

router.post(
  '/providers/:id/import',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Provider id' })
    const provider = await one('SELECT * FROM api_providers WHERE id = $1', [id])
    if (!provider) throw new HttpError(404, 'Provider not found.')
    const settings = await getSettings()
    const result = await importProviderServices(provider, settings.usd_inr)
    res.json({ ok: true, ...result })
  }),
)

router.post(
  '/providers/:id/sync',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Provider id' })
    const provider = await one('SELECT * FROM api_providers WHERE id = $1', [id])
    if (!provider) throw new HttpError(404, 'Provider not found.')
    const settings = await getSettings()
    const result = await syncProviderPrices(provider, settings.usd_inr)
    res.json({ ok: true, ...result })
  }),
)

/* -------------------------------- settings ------------------------------- */

router.get(
  '/settings',
  ah(async (req, res) => {
    res.json({ settings: await getSettings() })
  }),
)

router.put(
  '/settings',
  ah(async (req, res) => {
    const body = req.body || {}
    for (const [key, value] of Object.entries(body)) {
      if (!SETTING_KEYS.has(key)) continue
      if (key === 'min_deposit') {
        const amount = Number(value)
        if (!Number.isFinite(amount) || amount < 1) throw new HttpError(400, 'Minimum deposit must be at least ₹1.')
      }
      if (key === 'upi_id' && value && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(String(value).trim())) {
        throw new HttpError(400, 'UPI ID looks invalid. Example: 9876543210@ybl')
      }
      if (key === 'orders_enabled' && !['true', 'false'].includes(String(value))) {
        throw new HttpError(400, 'Orders enabled must be true or false.')
      }
      await setSetting(key, value)
    }
    res.json({ settings: await getSettings() })
  }),
)

router.post(
  '/settings/qr',
  uploadImage.single('qr'),
  ah(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Please choose a QR image file.')
    const url = uploadedUrl(req.file)
    const previous = (await getSettings()).qr_image
    await setSetting('qr_image', url)
    if (previous && previous.startsWith('/uploads/')) {
      const previousPath = path.join(UPLOAD_DIR, path.basename(previous))
      fs.promises.unlink(previousPath).catch(() => {})
    }
    res.json({ ok: true, qr_image: url })
  }),
)

router.delete(
  '/settings/qr',
  ah(async (req, res) => {
    const previous = (await getSettings()).qr_image
    await setSetting('qr_image', '')
    if (previous && previous.startsWith('/uploads/')) {
      const previousPath = path.join(UPLOAD_DIR, path.basename(previous))
      fs.promises.unlink(previousPath).catch(() => {})
    }
    res.json({ ok: true })
  }),
)

/* --------------------------------- support ------------------------------- */

router.get(
  '/tickets',
  ah(async (req, res) => {
    const tickets = await query(
      `SELECT t.*, u.email AS user_email, u.name AS user_name
       FROM support_tickets t JOIN users u ON u.id = t.user_id
       ORDER BY t.updated_at DESC, t.id DESC LIMIT 200`,
    )
    res.json({ tickets })
  }),
)

router.get(
  '/tickets/:id',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Ticket id' })
    const ticket = await one(
      'SELECT t.*, u.email AS user_email FROM support_tickets t JOIN users u ON u.id = t.user_id WHERE t.id = $1',
      [id],
    )
    if (!ticket) throw new HttpError(404, 'Ticket not found.')
    const messages = await query('SELECT * FROM ticket_messages WHERE ticket_id = $1 ORDER BY id ASC', [id])
    res.json({ ticket, messages })
  }),
)

router.post(
  '/tickets/:id/reply',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Ticket id' })
    const ticket = await one('SELECT * FROM support_tickets WHERE id = $1', [id])
    if (!ticket) throw new HttpError(404, 'Ticket not found.')
    const message = str(req.body?.message, { min: 1, max: 2000, field: 'Message' })
    await query('INSERT INTO ticket_messages (ticket_id, sender, message) VALUES ($1, $2, $3)', [id, 'admin', message])
    await query("UPDATE support_tickets SET status = 'answered', updated_at = now() WHERE id = $1", [id])
    res.status(201).json({ ok: true })
  }),
)

router.patch(
  '/tickets/:id',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Ticket id' })
    const status = ['open', 'answered', 'closed'].includes(String(req.body?.status)) ? String(req.body.status) : null
    if (!status) throw new HttpError(400, 'Invalid ticket status.')
    await query('UPDATE support_tickets SET status = $1, updated_at = now() WHERE id = $2', [status, id])
    res.json({ ok: true })
  }),
)

router.get(
  '/password-resets',
  ah(async (req, res) => {
    const requests = await query(
      `SELECT r.*, u.name AS user_name FROM password_resets r JOIN users u ON u.id = r.user_id
       WHERE r.status = 'pending' ORDER BY r.created_at ASC`,
    )
    res.json({ requests })
  }),
)

router.post(
  '/password-resets/:id/resolve',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Request id' })
    const password = String(req.body?.new_password || '')
    if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters long.')
    const request = await one('SELECT * FROM password_resets WHERE id = $1', [id])
    if (!request) throw new HttpError(404, 'Reset request not found.')
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashPassword(password), request.user_id])
    await query("UPDATE password_resets SET status = 'resolved', resolved_at = now() WHERE id = $1", [id])
    res.json({ ok: true })
  }),
)

router.get(
  '/contact-messages',
  ah(async (req, res) => {
    const messages = await query('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200')
    res.json({ messages })
  }),
)

router.patch(
  '/contact-messages/:id',
  ah(async (req, res) => {
    const id = int(req.params.id, { min: 1, field: 'Message id' })
    await query('UPDATE contact_messages SET handled = $1 WHERE id = $2', [Boolean(req.body?.handled), id])
    res.json({ ok: true })
  }),
)

export default router
