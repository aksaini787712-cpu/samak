import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api.js'
import { Alert, Empty, Field, Spinner, useToast } from '../../components/ui.jsx'

export default function AdminSettings() {
  const { push } = useToast()
  const [settings, setSettings] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)

  const load = useCallback(async () => {
    try {
      const data = await api('/admin/settings')
      setSettings(data.settings)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const set = (key, value) => setSettings((current) => ({ ...current, [key]: value }))

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const payload = {
        site_name: settings.site_name,
        tagline: settings.tagline,
        support_email: settings.support_email,
        support_telegram: settings.support_telegram,
        support_whatsapp: settings.support_whatsapp,
        support_hours: settings.support_hours,
        announcement: settings.announcement,
        upi_id: settings.upi_id,
        payee_name: settings.payee_name,
        payment_app: settings.payment_app,
        min_deposit: settings.min_deposit,
        usd_inr: settings.usd_inr,
        orders_enabled: String(settings.orders_enabled) === 'true' ? 'true' : 'false',
      }
      const data = await api('/admin/settings', { method: 'PUT', body: payload })
      setSettings(data.settings)
      push('Settings saved')
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const uploadQr = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const body = new FormData()
    body.append('qr', file)
    setUploading(true)
    try {
      const data = await api('/admin/settings/qr', { method: 'POST', body })
      setSettings((current) => ({ ...current, qr_image: data.qr_image }))
      push('PhonePe QR uploaded — shown as-is on the Add Funds page')
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeQr = async () => {
    if (!window.confirm('Remove the uploaded QR image?')) return
    try {
      const data = await api('/admin/settings/qr', { method: 'DELETE' })
      setSettings((current) => ({ ...current, qr_image: '' }))
      push(data.ok ? 'QR image removed' : 'QR image removed')
    } catch (err) {
      push(err.message, 'error')
    }
  }

  if (error) return <Alert type="error">{error}</Alert>
  if (!settings) return <Spinner label="Loading settings…" />

  return (
    <form className="grid" style={{ gap: 18 }} onSubmit={save}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Website</span>
          <h1>Settings</h1>
          <p>Branding, support contacts, UPI payment details and store controls.</p>
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      <div className="grid grid-2">
        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>Branding</h3>
          </div>
          <Field label="Website name" id="set-name">
            <input
              id="set-name"
              className="input"
              required
              maxLength={60}
              value={settings.site_name || ''}
              onChange={(event) => set('site_name', event.target.value)}
            />
          </Field>
          <Field label="Tagline" id="set-tagline">
            <input
              id="set-tagline"
              className="input"
              maxLength={120}
              value={settings.tagline || ''}
              onChange={(event) => set('tagline', event.target.value)}
            />
          </Field>
          <Field label="Announcement bar" id="set-announcement" hint="Leave blank to hide.">
            <input
              id="set-announcement"
              className="input"
              maxLength={160}
              value={settings.announcement || ''}
              onChange={(event) => set('announcement', event.target.value)}
            />
          </Field>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.orders_enabled === true || settings.orders_enabled === 'true'}
              onChange={(event) => set('orders_enabled', event.target.checked)}
            />
            Accept new orders
          </label>
        </div>

        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>Support contacts</h3>
          </div>
          <Field label="Support email" id="set-email">
            <input
              id="set-email"
              className="input"
              type="email"
              value={settings.support_email || ''}
              onChange={(event) => set('support_email', event.target.value)}
            />
          </Field>
          <Field label="Telegram" id="set-telegram" hint="Username or full link.">
            <input
              id="set-telegram"
              className="input"
              value={settings.support_telegram || ''}
              onChange={(event) => set('support_telegram', event.target.value)}
            />
          </Field>
          <Field label="WhatsApp" id="set-whatsapp">
            <input
              id="set-whatsapp"
              className="input"
              value={settings.support_whatsapp || ''}
              onChange={(event) => set('support_whatsapp', event.target.value)}
            />
          </Field>
          <Field label="Support hours" id="set-hours">
            <input
              id="set-hours"
              className="input"
              maxLength={80}
              value={settings.support_hours || ''}
              onChange={(event) => set('support_hours', event.target.value)}
            />
          </Field>
        </div>
      </div>

      <div className="card card-pad-lg">
        <div className="card-head">
          <h3>PhonePe UPI collection</h3>
          <span className="badge badge-purple">{settings.payment_app || 'PhonePe'}</span>
        </div>
        <div className="grid grid-2">
          <div>
            <Field label="UPI ID" id="set-upi">
              <input
                id="set-upi"
                className="input"
                required
                value={settings.upi_id || ''}
                onChange={(event) => set('upi_id', event.target.value)}
              />
            </Field>
            <Field label="Payee name" id="set-payee">
              <input
                id="set-payee"
                className="input"
                required
                value={settings.payee_name || ''}
                onChange={(event) => set('payee_name', event.target.value)}
              />
            </Field>
            <Field label="Payment app" id="set-app">
              <input
                id="set-app"
                className="input"
                maxLength={40}
                value={settings.payment_app || ''}
                onChange={(event) => set('payment_app', event.target.value)}
              />
            </Field>
            <div className="grid grid-2">
              <Field label="Minimum deposit (₹)" id="set-min">
                <input
                  id="set-min"
                  className="input"
                  type="number"
                  min="1"
                  value={settings.min_deposit || ''}
                  onChange={(event) => set('min_deposit', event.target.value)}
                />
              </Field>
              <Field label="USD → INR rate" id="set-usd">
                <input
                  id="set-usd"
                  className="input"
                  type="number"
                  min="1"
                  step="0.01"
                  value={settings.usd_inr || ''}
                  onChange={(event) => set('usd_inr', event.target.value)}
                />
              </Field>
            </div>
          </div>
          <div>
            <span className="label">PhonePe QR image</span>
            {settings.qr_image ? (
              <div className="qr-preview">
                <img src={settings.qr_image} alt="PhonePe QR code" />
                <div className="btn-row" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                  >
                    Replace image
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={removeQr}>
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div className="upload-box" onClick={() => fileRef.current?.click()}>
                <p className="small">
                  {uploading ? 'Uploading…' : 'Click to upload your original PhonePe QR image (PNG/JPG, max 5 MB)'}
                </p>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={uploadQr}
            />
            <p className="small muted" style={{ marginTop: 10 }}>
              The image is displayed exactly as uploaded — it is never redrawn or edited.
            </p>
          </div>
        </div>
      </div>

      {!settings.qr_image ? (
        <Empty title="No QR uploaded yet">
          <p className="small muted">
            Users can still pay to UPI ID {settings.upi_id} and submit the UTR. Upload your PhonePe QR for one-tap
            scanning.
          </p>
        </Empty>
      ) : null}
    </form>
  )
}
