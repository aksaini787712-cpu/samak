import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import express from 'express'
import multer from 'multer'
import { PORT, ROOT, UPLOAD_DIR } from './config.js'
import { initDb } from './db.js'
import { attachUser } from './session.js'
import { HttpError } from './util.js'
import authRoutes from './routes/auth.js'
import publicRoutes from './routes/public.js'
import userRoutes from './routes/user.js'
import adminRoutes from './routes/admin.js'

export async function createApp() {
  await initDb()
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: false, limit: '1mb' }))
  app.use(attachUser)

  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', fallthrough: true }))
  app.use('/api/auth', authRoutes)
  app.use('/api', publicRoutes)
  app.use('/api', userRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }))

  const distDir = path.join(ROOT, 'dist')
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }))
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next()
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next()
      const indexFile = path.join(distDir, 'index.html')
      if (!fs.existsSync(indexFile)) return next()
      res.sendFile(indexFile)
    })
  }

  app.use((req, res) => res.status(404).json({ error: 'Not found.' }))

  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
      const message =
        error.code === 'LIMIT_FILE_SIZE' ? 'Image is too large. Maximum size is 5 MB.' : `Upload failed: ${error.message}`
      return res.status(400).json({ error: message })
    }
    const status = error instanceof HttpError ? error.status : error.status && error.status < 500 ? error.status : 500
    if (status >= 500) console.error('[api error]', error)
    res.status(status).json({ error: error.message || 'Something went wrong. Please try again.' })
  })

  return app
}

export async function startServer(port = PORT) {
  const app = await createApp()
  return new Promise((resolve, reject) => {
    const server = app.listen(port, '0.0.0.0', () => resolve({ app, server }))
    server.on('error', reject)
  })
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  startServer()
    .then(() => {
      console.log(`SAM SMM PANEL running on http://0.0.0.0:${PORT}`)
    })
    .catch((error) => {
      console.error('Failed to start SAM SMM PANEL:', error)
      process.exit(1)
    })
}
