import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, DEFAULT_SETTINGS, OWNER_EMAIL, OWNER_NAME, OWNER_PASSWORD } from './config.js'
import { hashPassword, verifyPassword } from './crypto.js'

let mode = 'pglite'
let pglite = null
let pool = null
let queue = Promise.resolve()

function enqueue(fn) {
  const run = queue.then(fn, fn)
  queue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export async function initDb() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import('pg')
    const connectionString = process.env.DATABASE_URL
    const local = /localhost|127\.0\.0\.1/.test(connectionString)
    pool = new pg.Pool({ connectionString, max: 5, ssl: local ? undefined : { rejectUnauthorized: false } })
    mode = 'pg'
  } else {
    const { PGlite } = await import('@electric-sql/pglite')
    const dir = path.join(DATA_DIR, 'pgdata')
    fs.mkdirSync(dir, { recursive: true })
    pglite = new PGlite(dir)
    await pglite.waitReady
    mode = 'pglite'
  }
  await migrate()
  await seed()
  return mode
}

export function dbMode() {
  return mode
}

/**
 * Deletes every account except the owner together with everything attached to
 * those accounts (orders, payments, transactions, tickets, password resets,
 * admin grants, wallets) plus public contact enquiries, leaving the panel with
 * a single admin email. Services, API providers and site settings are kept.
 */
export async function purgeUsers() {
  const owner = await one('SELECT id, email FROM users WHERE email = $1', [OWNER_EMAIL])
  if (!owner) throw new Error('Owner account is missing, refusing to reset accounts.')
  return tx(async (scoped) => {
    const notOwner = 'SELECT id FROM users WHERE id <> $1'
    const tickets = await scoped(`DELETE FROM support_tickets WHERE user_id IN (${notOwner}) RETURNING id`, [owner.id])
    const admins = await scoped(`DELETE FROM admins WHERE user_id IN (${notOwner}) RETURNING id`, [owner.id])
    const resets = await scoped(`DELETE FROM password_resets WHERE user_id IN (${notOwner}) RETURNING id`, [owner.id])
    const transactions = await scoped(`DELETE FROM transactions WHERE user_id IN (${notOwner}) RETURNING id`, [owner.id])
    const payments = await scoped(`DELETE FROM payments WHERE user_id IN (${notOwner}) RETURNING id`, [owner.id])
    const orders = await scoped(`DELETE FROM orders WHERE user_id IN (${notOwner}) RETURNING id`, [owner.id])
    await scoped(`DELETE FROM wallets WHERE user_id IN (${notOwner})`, [owner.id])
    const removed = await scoped('DELETE FROM users WHERE id <> $1 RETURNING email', [owner.id])
    const contacts = await scoped('DELETE FROM contact_messages RETURNING id')
    return {
      owner_email: owner.email,
      removed_users: removed.length,
      removed_emails: removed.map((row) => row.email),
      orders: orders.length,
      payments: payments.length,
      transactions: transactions.length,
      tickets: tickets.length,
      admin_grants: admins.length,
      password_resets: resets.length,
      contact_messages: contacts.length,
    }
  })
}

export async function query(sql, params = []) {
  if (mode === 'pg') {
    const result = await pool.query(sql, params)
    return result.rows
  }
  const result = await enqueue(() => pglite.query(sql, params))
  return result.rows
}

export async function one(sql, params = []) {
  const rows = await query(sql, params)
  return rows[0] || null
}

/**
 * Runs fn inside a transaction. The callback receives a scoped query helper and
 * MUST use it (calling the module-level query() inside would deadlock on PGlite).
 */
export async function tx(fn) {
  if (mode === 'pg') {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const scoped = async (sql, params = []) => (await client.query(sql, params)).rows
      const result = await fn(scoped)
      await client.query('COMMIT')
      return result
    } catch (error) {
      try {
        await client.query('ROLLBACK')
      } catch {}
      throw error
    } finally {
      client.release()
    }
  }
  return enqueue(async () => {
    await pglite.exec('BEGIN')
    try {
      const scoped = async (sql, params = []) => (await pglite.query(sql, params)).rows
      const result = await fn(scoped)
      await pglite.exec('COMMIT')
      return result
    } catch (error) {
      try {
        await pglite.exec('ROLLBACK')
      } catch {}
      throw error
    }
  })
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS admins (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS wallets (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    balance_paise INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS services (
    id SERIAL PRIMARY KEY,
    platform TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'quantity',
    rate_paise INTEGER NOT NULL DEFAULT 0,
    min_qty INTEGER NOT NULL DEFAULT 100,
    max_qty INTEGER NOT NULL DEFAULT 100000,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    provider_id INTEGER,
    provider_service_id TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    order_code TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id),
    service_id INTEGER NOT NULL,
    service_name TEXT NOT NULL,
    platform TEXT NOT NULL,
    link TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    amount_paise INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    start_count INTEGER NOT NULL DEFAULT 0,
    remains INTEGER NOT NULL DEFAULT 0,
    provider_order_id TEXT,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    payment_code TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id),
    amount_paise INTEGER NOT NULL,
    utr TEXT NOT NULL,
    screenshot TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT NOT NULL DEFAULT '',
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    type TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    balance_after_paise INTEGER NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    reference TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS api_providers (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    api_url TEXT NOT NULL,
    api_key_encrypted TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    markup_percent INTEGER NOT NULL DEFAULT 0,
    balance TEXT NOT NULL DEFAULT '',
    last_sync TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS support_tickets (
    id SERIAL PRIMARY KEY,
    ticket_code TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id),
    subject TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS ticket_messages (
    id SERIAL PRIMARY KEY,
    ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    sender TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS contact_messages (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    handled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS payments_user_idx ON payments(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS transactions_user_idx ON transactions(user_id, created_at DESC)`,
]

const SEED_SERVICES = [
  ['instagram', 'Reels', 'Instagram Reels Promotion - Views', 'Fast reel view promotion delivered by our partner network. Public reels only.', 'quantity', 2000, 500, 500000],
  ['instagram', 'Reels', 'Instagram Reels Promotion - Engagement Pack', 'Reel promotion pack with views, likes and saves for better reach.', 'quantity', 18000, 500, 20000],
  ['instagram', 'Posts', 'Instagram Post Likes', 'High quality post likes from active accounts. Gradual delivery.', 'quantity', 9000, 50, 50000],
  ['instagram', 'Posts', 'Instagram Post Promotion - Reach', 'Post impressions and reach promotion for public posts.', 'quantity', 15000, 1000, 100000],
  ['instagram', 'Profile', 'Instagram Profile Promotion - Followers', 'Profile follower promotion, 30 day refill guaranteed.', 'quantity', 45000, 100, 25000],
  ['instagram', 'Profile', 'Instagram Profile Promotion - Premium', 'Premium profile promotion with high quality accounts.', 'quantity', 90000, 100, 10000],
  ['instagram', 'Advertising', 'Instagram Advertising Campaign', 'Budget based ad campaign management. Enter your campaign budget in INR.', 'campaign', 10000, 500, 100000],
  ['instagram', 'Reach Campaigns', 'Instagram Reach Campaign', 'Budget based reach campaign for a profile or post link.', 'campaign', 10000, 300, 50000],
  ['facebook', 'Page', 'Facebook Page Promotion - Likes', 'Page likes promotion to grow your business page.', 'quantity', 22000, 100, 50000],
  ['facebook', 'Post', 'Facebook Post Promotion - Reactions', 'Post reactions promotion for public posts.', 'quantity', 14000, 50, 50000],
  ['facebook', 'Post', 'Facebook Post Promotion - Shares', 'Post share promotion to increase organic reach.', 'quantity', 12000, 50, 20000],
  ['facebook', 'Advertising', 'Facebook Advertising Campaign', 'Budget based Facebook ad campaign. Enter campaign budget in INR.', 'campaign', 10000, 500, 100000],
  ['youtube', 'Video', 'YouTube Video Promotion - Views', 'Video view promotion with slow and safe delivery.', 'quantity', 16000, 500, 500000],
  ['youtube', 'Video', 'YouTube Video Promotion - Likes', 'Video like promotion from real looking profiles.', 'quantity', 9000, 50, 20000],
  ['youtube', 'Channel', 'YouTube Channel Promotion - Subscribers', 'Channel subscriber promotion, 60 day refill guaranteed.', 'quantity', 150000, 100, 10000],
  ['youtube', 'Advertising', 'YouTube Advertising Campaign', 'Budget based YouTube ad campaign. Enter campaign budget in INR.', 'campaign', 10000, 1000, 200000],
  ['telegram', 'Channel', 'Telegram Channel Promotion - Members', 'Channel member promotion for public channels.', 'quantity', 40000, 100, 50000],
  ['telegram', 'Post', 'Telegram Post Promotion - Views', 'Post view promotion for public channels.', 'quantity', 4000, 500, 200000],
  ['telegram', 'Advertising', 'Telegram Advertising Campaign', 'Budget based Telegram promotion campaign. Enter budget in INR.', 'campaign', 10000, 300, 50000],
]

async function migrate() {
  for (const statement of SCHEMA) {
    await query(statement)
  }
  // Forward-compatible column additions for existing databases.
  await query("ALTER TABLE api_providers ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR'")
}

async function seed() {
  const owner = await one('SELECT * FROM users WHERE email = $1', [OWNER_EMAIL])
  let ownerId
  if (!owner) {
    const created = await one(
      'INSERT INTO users (name, email, password_hash, role, status) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [OWNER_NAME, OWNER_EMAIL, hashPassword(OWNER_PASSWORD), 'admin', 'active'],
    )
    ownerId = created.id
  } else {
    ownerId = owner.id
    const needsUpdate =
      owner.role !== 'admin' || !verifyPassword(process.env.OWNER_PASSWORD || OWNER_PASSWORD, owner.password_hash)
    if (needsUpdate) {
      await query('UPDATE users SET role = $1, status = $2, password_hash = $3 WHERE id = $4', [
        'admin',
        'active',
        hashPassword(process.env.OWNER_PASSWORD || OWNER_PASSWORD),
        ownerId,
      ])
    }
  }
  await query('INSERT INTO admins (user_id, email) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING', [
    ownerId,
    OWNER_EMAIL,
  ])
  await query('INSERT INTO wallets (user_id, balance_paise) VALUES ($1, 0) ON CONFLICT (user_id) DO NOTHING', [ownerId])

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING', [key, String(value)])
  }

  const existing = await one('SELECT COUNT(*)::int AS count FROM services')
  if (!existing || existing.count === 0) {
    let order = 0
    for (const item of SEED_SERVICES) {
      const [platform, category, name, description, type, ratePaise, min, max] = item
      await query(
        `INSERT INTO services (platform, category, name, description, type, rate_paise, min_qty, max_qty, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [platform, category, name, description, type, ratePaise, min, max, order++],
      )
    }
  }
}

export async function getSettings() {
  const rows = await query('SELECT key, value FROM settings')
  const out = { ...DEFAULT_SETTINGS }
  for (const row of rows) out[row.key] = row.value
  return out
}

export async function setSetting(key, value) {
  await query(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, String(value ?? '')],
  )
}
