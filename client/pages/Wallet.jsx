import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { dateTime, inr, statusLabel } from '../lib/format.js'
import { Icon } from '../components/Icons.jsx'
import { Alert, CopyButton, Empty, Field, Pager, Spinner, StatusBadge } from '../components/ui.jsx'
import { useToast } from '../components/ui.jsx'

export function AddFunds() {
  const { user, settings, refresh } = useAuth()
  const { push } = useToast()
  const [form, setForm] = useState({ amount: '', utr: '' })
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [status, setStatus] = useState({ type: '', text: '' })
  const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState([])
  const fileRef = useRef(null)
  const upiId = settings.upi_id || '7877120425@ybl'
  const payee = settings.payee_name || 'ANIL KUMAR SAINI'
  const minDeposit = Number(settings.min_deposit) || 50

  const loadRecent = useCallback(async () => {
    try {
      const data = await api('/payments?page=1')
      setRecent(data.payments.slice(0, 4))
    } catch {}
  }, [])

  useEffect(() => {
    loadRecent()
  }, [loadRecent])

  const onFile = (event) => {
    const selected = event.target.files?.[0] || null
    setFile(selected)
    if (preview) URL.revokeObjectURL(preview)
    setPreview(selected ? URL.createObjectURL(selected) : '')
  }

  const onSubmit = async (event) => {
    event.preventDefault()
    setStatus({ type: '', text: '' })
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount < minDeposit) {
      setStatus({ type: 'error', text: `Minimum top-up amount is ₹${minDeposit}.` })
      return
    }
    setBusy(true)
    try {
      const body = new FormData()
      body.append('amount', String(amount))
      body.append('utr', form.utr.trim())
      if (file) body.append('screenshot', file)
      const data = await api('/payments', { method: 'POST', form: body })
      setStatus({ type: 'success', text: data.message })
      push('Payment request submitted for verification')
      setForm({ amount: '', utr: '' })
      setFile(null)
      setPreview('')
      if (fileRef.current) fileRef.current.value = ''
      loadRecent()
      refresh()
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Add funds</span>
          <h1>Wallet top-up via UPI</h1>
          <p>Pay with PhonePe, then submit your UTR. The owner verifies every payment manually.</p>
        </div>
        <div className="pill">
          <Icon name="wallet" size={14} /> Balance {inr(user?.balance_paise)}
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>1. Pay with PhonePe / UPI</h3>
            <span className="badge badge-purple">{settings.payment_app || 'PhonePe'}</span>
          </div>
          <div className="qr-box">
            {settings.qr_image ? (
              <img src={settings.qr_image} alt="PhonePe UPI QR code" className="qr-img" />
            ) : (
              <div className="qr-placeholder">
                <Icon name="card" size={28} />
                <strong>QR image coming soon</strong>
                <span className="small muted center">
                  The owner has not uploaded the official PhonePe QR yet. Pay to the UPI ID below instead.
                </span>
              </div>
            )}
          </div>
          <div className="kv">
            <span>UPI ID</span>
            <span className="inline" style={{ gap: 8 }}>
              <strong className="mono">{upiId}</strong>
              <CopyButton value={upiId} />
            </span>
          </div>
          <div className="kv">
            <span>Payee name</span>
            <span>{payee}</span>
          </div>
          <div className="kv">
            <span>Payment app</span>
            <span>{settings.payment_app || 'PhonePe'}</span>
          </div>
          <div className="kv">
            <span>Minimum top-up</span>
            <span>₹{minDeposit}</span>
          </div>
          <Alert type="info">
            Send the exact amount you enter below. Payments from any other UPI ID cannot be verified.
          </Alert>
        </div>

        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>2. Submit payment proof</h3>
            <span className="badge badge-pending">Manual review</span>
          </div>
          <form onSubmit={onSubmit}>
            <Alert type={status.type}>{status.text}</Alert>
            <Field label="Amount paid (INR)" id="amount" hint={`Minimum ₹${minDeposit}`}>
              <input
                id="amount"
                className="input"
                type="number"
                min={minDeposit}
                step="1"
                required
                value={form.amount}
                onChange={(event) => setForm({ ...form, amount: event.target.value })}
                placeholder="500"
              />
            </Field>
            <div className="btn-row" style={{ marginTop: -8 }}>
              {[100, 250, 500, 1000, 2500].map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  onClick={() => setForm({ ...form, amount: String(value) })}
                >
                  ₹{value}
                </button>
              ))}
            </div>
            <Field label="UTR / Transaction ID" id="utr" hint="12-digit UTR or PhonePe transaction ID">
              <input
                id="utr"
                className="input"
                required
                minLength={6}
                maxLength={40}
                value={form.utr}
                onChange={(event) => setForm({ ...form, utr: event.target.value })}
                placeholder="e.g. 412345678901"
              />
            </Field>
            <Field label="Payment screenshot" hint="PNG, JPG, WEBP or GIF up to 5 MB">
              <input
                ref={fileRef}
                className="input"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={onFile}
              />
            </Field>
            {preview ? <img src={preview} alt="Payment screenshot preview" className="preview-img" /> : null}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Submitting…' : 'Submit payment request'}
            </button>
            <p className="small muted center" style={{ marginTop: 10, marginBottom: 0 }}>
              Wallet is credited only after the owner approves this request. Never automatic.
            </p>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Recent top-up requests</h3>
          <Link to="/app/payments" className="btn btn-ghost btn-sm">
            Payment history
          </Link>
        </div>
        {recent.length === 0 ? (
          <Empty title="No payment requests yet">
            <p className="small">Your submitted UPI payments will appear here.</p>
          </Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Amount</th>
                  <th>UTR</th>
                  <th>Status</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((payment) => (
                  <tr key={payment.id}>
                    <td className="mono">{payment.payment_code}</td>
                    <td>{inr(payment.amount_paise)}</td>
                    <td className="mono small">{payment.utr}</td>
                    <td>
                      <StatusBadge status={payment.status} />
                    </td>
                    <td className="small muted">{dateTime(payment.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export function Payments() {
  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    api(`/payments?page=${page}`)
      .then((result) => active && setData(result))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [page])

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Payment history</span>
          <h1>Your UPI top-ups</h1>
          <p>Every payment request with its verification status and reference.</p>
        </div>
        <Link to="/app/add-funds" className="btn btn-primary">
          <Icon name="plus" size={16} /> Add funds
        </Link>
      </div>
      <Alert type="error">{error}</Alert>
      <div className="card">
        {loading ? (
          <Spinner label="Loading payments…" />
        ) : !data || data.payments.length === 0 ? (
          <Empty title="No payments yet">
            <p className="small">Submit your first UPI payment to add wallet balance.</p>
          </Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Amount</th>
                    <th>UTR</th>
                    <th>Status</th>
                    <th>Admin note</th>
                    <th>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {data.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="mono nowrap">{payment.payment_code}</td>
                      <td className="nowrap">{inr(payment.amount_paise)}</td>
                      <td className="mono small">{payment.utr}</td>
                      <td>
                        <StatusBadge status={payment.status} />
                      </td>
                      <td className="small muted">{payment.admin_note || '—'}</td>
                      <td className="small muted nowrap">{dateTime(payment.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pages={data.pages} onChange={setPage} />
          </>
        )}
      </div>
    </div>
  )
}

export function Transactions() {
  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    api(`/transactions?page=${page}`)
      .then((result) => active && setData(result))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [page])

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Wallet ledger</span>
          <h1>Transaction history</h1>
          <p>Every credit and debit with the running wallet balance.</p>
        </div>
        <div className="pill">
          <Icon name="wallet" size={14} /> Balance {inr(data?.balance_paise)}
        </div>
      </div>
      <Alert type="error">{error}</Alert>
      <div className="card">
        {loading ? (
          <Spinner label="Loading transactions…" />
        ) : !data || data.transactions.length === 0 ? (
          <Empty title="No transactions yet">
            <p className="small">Add funds or place an order to create ledger entries.</p>
          </Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Description</th>
                    <th>Amount</th>
                    <th>Balance after</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.map((txn) => (
                    <tr key={txn.id}>
                      <td>
                        <span className="badge badge-neutral">{statusLabel(txn.type)}</span>
                      </td>
                      <td className="small">{txn.description}</td>
                      <td className="nowrap" style={{ color: txn.amount_paise < 0 ? '#ffb3c7' : '#86efac' }}>
                        {txn.amount_paise < 0 ? '-' : '+'}
                        {inr(Math.abs(txn.amount_paise))}
                      </td>
                      <td className="nowrap">{inr(txn.balance_after_paise)}</td>
                      <td className="small muted nowrap">{dateTime(txn.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pages={data.pages} onChange={setPage} />
          </>
        )}
      </div>
    </div>
  )
}
