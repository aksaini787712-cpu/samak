import { Router } from 'express'
import { one, query, getSettings, tx } from '../db.js'
import { randomCode } from '../crypto.js'
import { requireAuth } from '../session.js'
import { HttpError, ah, formatINR, httpUrl, int, optionalStr, priceFor, str, toPaise } from '../util.js'
import { uploadImage, uploadedUrl } from '../upload.js'
import { submitProviderOrder } from '../providers.js'

const router = Router()
router.use(requireAuth)

const PAGE_SIZE = 20

function paging(req) {
  const page = Math.max(1, Number(req.query.page) || 1)
  return { page, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }
}

async function currentBalance(userId) {
  const row = await one('SELECT balance_paise FROM wallets WHERE user_id = $1', [userId])
  return row?.balance_paise ?? 0
}

router.get(
  '/dashboard',
  ah(async (req, res) => {
    const userId = req.user.id
    const orderStats = await one(
      `SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0)::int AS completed,
        COALESCE(SUM(CASE WHEN status IN ('pending', 'in_progress', 'processing') THEN 1 ELSE 0 END), 0)::int AS active,
        COALESCE(SUM(CASE WHEN status IN ('completed', 'in_progress', 'processing', 'partial') THEN amount_paise ELSE 0 END), 0)::int AS spent_paise
       FROM orders WHERE user_id = $1`,
      [userId],
    )
    const paymentStats = await one(
      `SELECT
        COALESCE(SUM(CASE WHEN status = 'pending' THEN amount_paise ELSE 0 END), 0)::int AS pending_paise,
        COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_paise ELSE 0 END), 0)::int AS approved_paise
       FROM payments WHERE user_id = $1`,
      [userId],
    )
    const tickets = await one(
      "SELECT COUNT(*)::int AS open FROM support_tickets WHERE user_id = $1 AND status <> 'closed'",
      [userId],
    )
    const recentOrders = await query(
      'SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 5',
      [userId],
    )
    const recentTransactions = await query(
      'SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 5',
      [userId],
    )
    res.json({
      balance_paise: await currentBalance(userId),
      orders: orderStats,
      payments: paymentStats,
      open_tickets: tickets?.open ?? 0,
      recent_orders: recentOrders,
      recent_transactions: recentTransactions,
    })
  }),
)

router.post(
  '/orders',
  ah(async (req, res) => {
    const settings = await getSettings()
    if (String(settings.orders_enabled) !== 'true') {
      throw new HttpError(403, 'New orders are temporarily paused. Please try again later.')
    }
    const serviceId = int(req.body?.service_id, { min: 1, field: 'Service' })
    const service = await one('SELECT * FROM services WHERE id = $1', [serviceId])
    if (!service || !service.active) throw new HttpError(404, 'This service is not available right now.')
    const link = httpUrl(req.body?.link, 'Target link')
    const quantity = int(req.body?.quantity, {
      min: service.min_qty,
      max: service.max_qty,
      field: service.type === 'campaign' ? 'Campaign budget (INR)' : 'Quantity',
    })
    const amount = priceFor(service, quantity)

    const order = await tx(async (q) => {
      const walletRows = await q('SELECT balance_paise FROM wallets WHERE user_id = $1', [req.user.id])
      const balance = walletRows[0]?.balance_paise ?? 0
      if (balance < amount) {
        throw new HttpError(
          402,
          `Insufficient balance. This order needs ${formatINR(amount)} and your wallet has ${formatINR(balance)}. Please add funds first.`,
        )
      }
      const newBalance = balance - amount
      await q('UPDATE wallets SET balance_paise = $1, updated_at = now() WHERE user_id = $2', [
        newBalance,
        req.user.id,
      ])
      const code = randomCode('SAM', 8)
      const created = (
        await q(
          `INSERT INTO orders (order_code, user_id, service_id, service_name, platform, link, quantity, amount_paise)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
          [code, req.user.id, service.id, service.name, service.platform, link, quantity, amount],
        )
      )[0]
      await q(
        `INSERT INTO transactions (user_id, type, amount_paise, balance_after_paise, description, reference)
         VALUES ($1, 'order', $2, $3, $4, $5)`,
        [req.user.id, -amount, newBalance, `Order ${code} - ${service.name}`, code],
      )
      return created
    })

    if (service.provider_id) {
      const provider = await one('SELECT * FROM api_providers WHERE id = $1', [service.provider_id])
      if (provider && provider.status === 'active') {
        try {
          await submitProviderOrder(provider, service, order)
        } catch (error) {
          await query('UPDATE orders SET note = $1, updated_at = now() WHERE id = $2', [
            `Provider submission failed: ${error.message}`.slice(0, 500),
            order.id,
          ])
        }
      }
    }

    const saved = await one('SELECT * FROM orders WHERE id = $1', [order.id])
    res.status(201).json({ order: saved, balance_paise: await currentBalance(req.user.id) })
  }),
)

router.get(
  '/orders',
  ah(async (req, res) => {
    const { page, limit, offset } = paging(req)
    const status = String(req.query.status || '').trim()
    const params = [req.user.id]
    let where = 'WHERE user_id = $1'
    if (status && status !== 'all') {
      params.push(status)
      where += ` AND status = $${params.length}`
    }
    const total = await one(`SELECT COUNT(*)::int AS count FROM orders ${where}`, params)
    params.push(limit, offset)
    const orders = await query(
      `SELECT * FROM orders ${where} ORDER BY created_at DESC, id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    )
    res.json({ orders, total: total.count, page, pages: Math.max(1, Math.ceil(total.count / limit)) })
  }),
)

router.get(
  '/orders/:id',
  ah(async (req, res) => {
    const order = await one('SELECT * FROM orders WHERE id = $1 AND user_id = $2', [
      int(req.params.id, { min: 1, field: 'Order id' }),
      req.user.id,
    ])
    if (!order) throw new HttpError(404, 'Order not found.')
    res.json({ order })
  }),
)

router.post(
  '/payments',
  uploadImage.single('screenshot'),
  ah(async (req, res) => {
    const settings = await getSettings()
    const minDeposit = Math.max(1, Number(settings.min_deposit) || 50)
    const amount = Number(req.body?.amount)
    if (!Number.isFinite(amount)) throw new HttpError(400, 'Please enter the amount you paid.')
    if (amount < minDeposit) throw new HttpError(400, `Minimum top-up amount is ₹${minDeposit}.`)
    if (amount > 500000) throw new HttpError(400, 'For top-ups above ₹5,00,000 please contact support directly.')
    const utr = str(req.body?.utr, { min: 6, max: 40, field: 'UTR / Transaction ID' })
    if (!/^[A-Za-z0-9-]+$/.test(utr)) throw new HttpError(400, 'UTR should contain only letters, numbers or dashes.')
    const amountPaise = toPaise(amount)
    if (amountPaise <= 0) throw new HttpError(400, 'Please enter a valid amount.')

    const duplicate = await one("SELECT id FROM payments WHERE utr = $1 AND status <> 'rejected'", [utr])
    if (duplicate) throw new HttpError(409, 'This UTR is already submitted. Please wait for admin verification.')

    const screenshot = uploadedUrl(req.file)
    const code = randomCode('PAY', 6)
    const payment = await one(
      `INSERT INTO payments (payment_code, user_id, amount_paise, utr, screenshot)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [code, req.user.id, amountPaise, utr, screenshot],
    )
    res.status(201).json({
      payment,
      message: 'Payment request submitted. Your wallet will be credited after the admin verifies your UTR.',
    })
  }),
)

router.get(
  '/payments',
  ah(async (req, res) => {
    const { page, limit, offset } = paging(req)
    const total = await one('SELECT COUNT(*)::int AS count FROM payments WHERE user_id = $1', [req.user.id])
    const payments = await query(
      'SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3',
      [req.user.id, limit, offset],
    )
    res.json({ payments, total: total.count, page, pages: Math.max(1, Math.ceil(total.count / limit)) })
  }),
)

router.get(
  '/transactions',
  ah(async (req, res) => {
    const { page, limit, offset } = paging(req)
    const total = await one('SELECT COUNT(*)::int AS count FROM transactions WHERE user_id = $1', [req.user.id])
    const transactions = await query(
      'SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3',
      [req.user.id, limit, offset],
    )
    res.json({
      transactions,
      total: total.count,
      page,
      pages: Math.max(1, Math.ceil(total.count / limit)),
      balance_paise: await currentBalance(req.user.id),
    })
  }),
)

router.post(
  '/tickets',
  ah(async (req, res) => {
    const subject = str(req.body?.subject, { min: 4, max: 140, field: 'Subject' })
    const message = str(req.body?.message, { min: 10, max: 2000, field: 'Message' })
    const category = optionalStr(req.body?.category, 40) || 'General'
    const priority = ['low', 'normal', 'high'].includes(String(req.body?.priority))
      ? String(req.body.priority)
      : 'normal'
    const code = randomCode('TKT', 6)
    const ticket = await one(
      `INSERT INTO support_tickets (ticket_code, user_id, subject, category, priority)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [code, req.user.id, subject, category, priority],
    )
    await query('INSERT INTO ticket_messages (ticket_id, sender, message) VALUES ($1, $2, $3)', [
      ticket.id,
      'user',
      message,
    ])
    res.status(201).json({ ticket })
  }),
)

router.get(
  '/tickets',
  ah(async (req, res) => {
    const tickets = await query(
      `SELECT t.*, (SELECT COUNT(*)::int FROM ticket_messages m WHERE m.ticket_id = t.id) AS message_count
       FROM support_tickets t WHERE t.user_id = $1 ORDER BY t.updated_at DESC, t.id DESC`,
      [req.user.id],
    )
    res.json({ tickets })
  }),
)

router.get(
  '/tickets/:id',
  ah(async (req, res) => {
    const ticket = await one('SELECT * FROM support_tickets WHERE id = $1 AND user_id = $2', [
      int(req.params.id, { min: 1, field: 'Ticket id' }),
      req.user.id,
    ])
    if (!ticket) throw new HttpError(404, 'Ticket not found.')
    const messages = await query('SELECT * FROM ticket_messages WHERE ticket_id = $1 ORDER BY id ASC', [ticket.id])
    res.json({ ticket, messages })
  }),
)

router.post(
  '/tickets/:id/messages',
  ah(async (req, res) => {
    const ticket = await one('SELECT * FROM support_tickets WHERE id = $1 AND user_id = $2', [
      int(req.params.id, { min: 1, field: 'Ticket id' }),
      req.user.id,
    ])
    if (!ticket) throw new HttpError(404, 'Ticket not found.')
    if (ticket.status === 'closed') throw new HttpError(400, 'This ticket is closed. Please open a new ticket.')
    const message = str(req.body?.message, { min: 1, max: 2000, field: 'Message' })
    await query('INSERT INTO ticket_messages (ticket_id, sender, message) VALUES ($1, $2, $3)', [
      ticket.id,
      'user',
      message,
    ])
    await query("UPDATE support_tickets SET status = 'open', updated_at = now() WHERE id = $1", [ticket.id])
    res.status(201).json({ ok: true })
  }),
)

export default router
