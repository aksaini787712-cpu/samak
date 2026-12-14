import multer from 'multer'
import crypto from 'node:crypto'
import { UPLOAD_DIR } from './config.js'

const EXTENSIONS = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = EXTENSIONS[file.mimetype] || ''
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`)
  },
})

export const uploadImage = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!EXTENSIONS[file.mimetype]) {
      const error = new Error('Only PNG, JPG, WEBP or GIF images are allowed.')
      error.status = 400
      return cb(error)
    }
    cb(null, true)
  },
})

export const uploadedUrl = (file) => (file ? `/uploads/${file.filename}` : '')
