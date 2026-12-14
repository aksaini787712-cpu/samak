import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Isolated database directory so the test never touches real panel data.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sam-panel-test-'))
process.env.DATA_DIR = dataDir
process.env.APP_SECRET = 'test-secret-'.padEnd(48, 'x')

const { startServer } = await import('../server/index.js')
const { server } = await startServer(0)
const base = `http://127.0.0.1:${server.address().port}`

function client() {
  let cookie = ''
  return async function call(pathname, { method = 'GET', body, form } = {}) {
    const headers = {}
    if (cookie) headers.cookie = cookie
    let payload
    if (form) {
      payload = form
    } else if (body !== undefined) {
      headers['content-type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    const response = await fetch(`${base}${pathname}`, { method, headers, body: payload })
    const setCookie = response.headers.getSetCookie?.() || []
    if (setCookie.length) cookie = setCookie.map((value) => value.split(';')[0]).join('; ')
    const text = await response.text()
    const data = text ? JSON.parse(text) : {}
    return { status: response.status, data }
  }
}

test.after(() => {
  server.close()
  fs.rmSync(dataDir, { recursive: true, force: true })
})

test('public catalogue and UPI settings are served', async () => {
  const call = client()
  const services = await call('/api/services')
  assert.equal(services.status, 200)
  assert.ok(services.data.services.length >= 10, 'seeded services should be listed')
  const platforms = new Set(services.data.services.map((service) => service.platform))
  for (const platform of ['instagram', 'facebook', 'youtube', 'telegram']) {
    assert.ok(platforms.has(platform), `${platform} services should exist`)
  }

  const settings = await call('/api/settings')
  assert.equal(settings.status, 200)
  assert.equal(settings.data.settings.upi_id, '7877120425@ybl')
  assert.equal(settings.data.settings.payee_name, 'ANIL KUMAR SAINI')
  assert.equal(settings.data.settings.payment_app, 'PhonePe')
})

test('registration, wallet top-up, order placement, refund and admin access', async () => {
  const user = client()
  const email = `tester${Date.now()}@example.com`

  const registered = await user('/api/auth/register', {
    method: 'POST',
    body: { name: 'Test Buyer', email, password: 'TestPass123' },
  })
  assert.equal(registered.status, 201)
  assert.equal(registered.data.user.email, email)
  assert.equal(registered.data.user.role, 'user')

  const me = await user('/api/auth/me')
  assert.equal(me.data.user.email, email)

  // A normal user must never reach the owner dashboard.
  const forbidden = await user('/api/admin/stats')
  assert.equal(forbidden.status, 403)

  // PhonePe top-up request: pending until the owner verifies the UTR.
  const utr = `UTR${Date.now()}`
  const payment = await user('/api/payments', { method: 'POST', body: { amount: 500, utr } })
  assert.equal(payment.status, 201)
  assert.equal(payment.data.payment.status, 'pending')

  const duplicate = await user('/api/payments', { method: 'POST', body: { amount: 500, utr } })
  assert.equal(duplicate.status, 409, 'duplicate UTR must be rejected')

  const walletBefore = await user('/api/dashboard')
  assert.equal(walletBefore.data.balance_paise, 0, 'screenshot alone must not credit the wallet')

  const admin = client()
  const ownerLogin = await admin('/api/auth/login', {
    method: 'POST',
    body: { email: 'samsaini78771@gmail.com', password: 'SamPanel@78771' },
  })
  assert.equal(ownerLogin.status, 200)
  assert.equal(ownerLogin.data.user.role, 'admin')

  const pending = await admin('/api/admin/payments?status=pending')
  const target = pending.data.payments.find((row) => row.utr === utr)
  assert.ok(target, 'pending payment should be visible to admin')

  const approved = await admin(`/api/admin/payments/${target.id}/approve`, { method: 'POST', body: { note: 'ok' } })
  assert.equal(approved.status, 200)
  assert.equal(approved.data.balance_paise, 50000)

  const afterApproval = await user('/api/dashboard')
  assert.equal(afterApproval.data.balance_paise, 50000)

  // Place an order priced by the server, not the browser.
  const catalogue = await user('/api/services')
  const service = catalogue.data.services.find((row) => row.type === 'quantity')
  const order = await user('/api/orders', {
    method: 'POST',
    body: { service_id: service.id, link: 'https://instagram.com/p/test-reel', quantity: service.min_qty },
  })
  assert.equal(order.status, 201)
  assert.match(order.data.order.order_code, /^SAM/)
  assert.equal(order.data.order.amount_paise, Math.round((service.rate_paise * service.min_qty) / 1000))
  assert.equal(order.data.balance_paise, 50000 - order.data.order.amount_paise)

  const tooMany = await user('/api/orders', {
    method: 'POST',
    body: { service_id: service.id, link: 'https://instagram.com/p/test-reel', quantity: service.max_qty + 1 },
  })
  assert.equal(tooMany.status, 400, 'quantity above maximum must be rejected')

  // Admin moves the order forward, then cancels it so the wallet is refunded once.
  const completed = await admin(`/api/admin/orders/${order.data.order.id}`, {
    method: 'PATCH',
    body: { status: 'in_progress', start_count: 100, remains: service.min_qty },
  })
  assert.equal(completed.status, 200)
  assert.equal(completed.data.order.status, 'in_progress')

  const canceled = await admin(`/api/admin/orders/${order.data.order.id}`, {
    method: 'PATCH',
    body: { status: 'canceled', note: 'Target private' },
  })
  assert.equal(canceled.status, 200)
  assert.equal(canceled.data.refunded, true)

  const refundedWallet = await user('/api/dashboard')
  assert.equal(refundedWallet.data.balance_paise, 50000, 'canceled order must return funds')

  const transactions = await user('/api/transactions')
  assert.ok(transactions.data.transactions.some((row) => row.type === 'refund'))

  const stats = await admin('/api/admin/stats')
  assert.equal(stats.status, 200)
  assert.equal(stats.data.totals.users, 1, 'only the registered buyer counts as a user')
  assert.equal(stats.data.totals.orders, 1)
})

test('admin can manage services and settings', async () => {
  const admin = client()
  await admin('/api/auth/login', {
    method: 'POST',
    body: { email: 'samsaini78771@gmail.com', password: 'SamPanel@78771' },
  })

  const created = await admin('/api/admin/services', {
    method: 'POST',
    body: {
      platform: 'youtube',
      category: 'Views',
      name: 'YouTube Test Views',
      description: 'Test service',
      type: 'quantity',
      rate: 25,
      min_qty: 500,
      max_qty: 5000,
      active: true,
    },
  })
  assert.equal(created.status, 201)

  const updated = await admin(`/api/admin/services/${created.data.service.id}`, {
    method: 'PUT',
    body: { ...created.data.service, rate: 40, active: false },
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.data.service.rate_paise, 4000)
  assert.equal(updated.data.service.active, false)

  const removed = await admin(`/api/admin/services/${created.data.service.id}`, { method: 'DELETE' })
  assert.equal(removed.status, 200)

  const settings = await admin('/api/admin/settings', {
    method: 'PUT',
    body: { support_whatsapp: '+919876543210', min_deposit: '100', orders_enabled: 'true' },
  })
  assert.equal(settings.status, 200)
  assert.equal(settings.data.settings.min_deposit, '100')

  const invalidUpi = await admin('/api/admin/settings', { method: 'PUT', body: { upi_id: 'not-a-upi' } })
  assert.equal(invalidUpi.status, 400)
})

test('support tickets work end to end', async () => {
  const user = client()
  await user('/api/auth/register', {
    method: 'POST',
    body: { name: 'Ticket User', email: `ticket${Date.now()}@example.com`, password: 'TestPass123' },
  })
  const ticket = await user('/api/tickets', {
    method: 'POST',
    body: { subject: 'Order not started', message: 'My Instagram order is still pending after 2 hours.', priority: 'high' },
  })
  assert.equal(ticket.status, 201)

  const admin = client()
  await admin('/api/auth/login', {
    method: 'POST',
    body: { email: 'samsaini78771@gmail.com', password: 'SamPanel@78771' },
  })
  const list = await admin('/api/admin/tickets')
  const found = list.data.tickets.find((row) => row.id === ticket.data.ticket.id)
  assert.ok(found, 'admin should see the new ticket')

  const reply = await admin(`/api/admin/tickets/${found.id}/reply`, {
    method: 'POST',
    body: { message: 'We have escalated this to the provider.' },
  })
  assert.equal(reply.status, 201)

  const detail = await user(`/api/tickets/${found.id}`)
  assert.equal(detail.data.ticket.status, 'answered')
  assert.ok(detail.data.messages.some((row) => row.sender === 'admin'))
})

test('owner can remove every account except the owner email', async () => {
  const user = client()
  const email = `purge${Date.now()}@example.com`
  const registered = await user('/api/auth/register', {
    method: 'POST',
    body: { name: 'Purge Me', email, password: 'TestPass123' },
  })
  assert.equal(registered.status, 201)
  await user('/api/payments', { method: 'POST', body: { amount: 200, utr: `PURGE${Date.now()}` } })
  await user('/api/tickets', { method: 'POST', body: { subject: 'Purge test', message: 'Please remove this account.', priority: 'low' } })

  const admin = client()
  const login = await admin('/api/auth/login', {
    method: 'POST',
    body: { email: 'samsaini78771@gmail.com', password: 'SamPanel@78771' },
  })
  assert.equal(login.status, 200)

  const guarded = await admin('/api/admin/users/reset', { method: 'POST', body: { confirm: 'nope' } })
  assert.equal(guarded.status, 400, 'reset must require the confirmation word')

  const notAdmin = await user('/api/admin/users/reset', { method: 'POST', body: { confirm: 'RESET' } })
  assert.equal(notAdmin.status, 403, 'a normal user must never purge accounts')

  const reset = await admin('/api/admin/users/reset', { method: 'POST', body: { confirm: 'RESET' } })
  assert.equal(reset.status, 200)
  assert.equal(reset.data.owner_email, 'samsaini78771@gmail.com')
  assert.ok(reset.data.removed_emails.includes(email), 'the extra account email should be reported as removed')
  assert.ok(reset.data.removed_users >= 1)

  const remaining = await admin('/api/admin/users')
  assert.deepEqual(
    remaining.data.users.map((row) => row.email),
    ['samsaini78771@gmail.com'],
    'only the owner email may remain',
  )

  const stats = await admin('/api/admin/stats')
  assert.equal(stats.data.totals.users, 0, 'no buyer accounts should be left')
  assert.equal(stats.data.totals.orders, 0)

  const deletedSession = await user('/api/auth/me')
  assert.equal(deletedSession.data.user, null, 'a deleted account must lose its session')
  const blocked = await user('/api/dashboard')
  assert.equal(blocked.status, 401, 'a deleted account must not reach protected data')

  const services = await admin('/api/admin/services')
  assert.ok(services.data.services.length >= 10, 'the service catalogue must survive the reset')
})
