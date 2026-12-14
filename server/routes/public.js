import { Router } from 'express'
import { one, query, getSettings } from '../db.js'
import { ah, HttpError, isEmail, optionalStr, str } from '../util.js'
import { publicSettings } from './auth.js'
import { rateLimit } from '../session.js'

const router = Router()

router.get('/health', (req, res) => res.json({ ok: true, service: 'sam-smm-panel' }))

router.get(
  '/settings',
  ah(async (req, res) => {
    const settings = await publicSettings()
    const counts = await one(
      `SELECT
        (SELECT COUNT(*)::int FROM services WHERE active = TRUE) AS services,
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM orders WHERE status = 'completed') AS completed_orders`,
    )
    res.json({ settings, stats: counts })
  }),
)

router.get(
  '/services',
  ah(async (req, res) => {
    const platform = String(req.query.platform || '').trim().toLowerCase()
    const params = []
    let where = 'WHERE active = TRUE'
    if (platform && platform !== 'all') {
      params.push(platform)
      where += ` AND platform = $${params.length}`
    }
    const services = await query(
      `SELECT id, platform, category, name, description, type, rate_paise, min_qty, max_qty
       FROM services ${where} ORDER BY sort_order ASC, id ASC`,
      params,
    )
    res.json({ services })
  }),
)

const contactLimit = rateLimit({ name: 'contact', max: 10, windowMs: 60 * 60 * 1000 })

router.post(
  '/contact',
  contactLimit,
  ah(async (req, res) => {
    const name = str(req.body?.name, { min: 2, max: 80, field: 'Name' })
    const email = String(req.body?.email || '').trim().toLowerCase()
    if (!isEmail(email)) throw new HttpError(400, 'Please enter a valid email address.')
    const subject = optionalStr(req.body?.subject, 120) || 'Website enquiry'
    const message = str(req.body?.message, { min: 10, max: 2000, field: 'Message' })
    await query('INSERT INTO contact_messages (name, email, subject, message) VALUES ($1, $2, $3, $4)', [
      name,
      email,
      subject,
      message,
    ])
    res.status(201).json({ ok: true, message: 'Thanks! Your message has reached the SAM SMM PANEL team.' })
  }),
)

router.get(
  '/payment-details',
  ah(async (req, res) => {
    const settings = await getSettings()
    res.json({
      payment: {
        upi_id: settings.upi_id,
        payee_name: settings.payee_name,
        payment_app: settings.payment_app,
        qr_image: settings.qr_image,
        min_deposit: settings.min_deposit,
      },
    })
  }),
)

export default router
