import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { dateTime, inr } from '../../lib/format.js'
import { Alert, Empty, Field, Modal, Spinner, StatusBadge, useToast } from '../../components/ui.jsx'

const FILTERS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
]

export default function AdminPayments() {
  const { push } = useToast()
  const [payments, setPayments] = useState([])
  const [status, setStatus] = useState('pending')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reviewing, setReviewing] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (nextStatus = status) => {
    setLoading(true)
    try {
      const data = await api(`/admin/payments?status=${nextStatus}`)
      setPayments(data.payments)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    load('pending')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const review = async (approve) => {
    setBusy(true)
    try {
      const result = await api(`/admin/payments/${reviewing.id}/${approve ? 'approve' : 'reject'}`, {
        method: 'POST',
        body: { note },
      })
      push(
        approve
          ? `Approved — wallet credited${result.balance_paise !== null ? ` to ${inr(result.balance_paise)}` : ''}`
          : 'Payment rejected',
      )
      setReviewing(null)
      setNote('')
      load()
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Wallet</span>
          <h1>UPI payments</h1>
          <p>Verify each PhonePe transaction before crediting a wallet. Never credit from a screenshot alone.</p>
        </div>
      </div>

      <div className="inline">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            className={`tab ${status === filter.value ? 'active' : ''}`}
            onClick={() => {
              setStatus(filter.value)
              load(filter.value)
            }}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <Alert type="error">{error}</Alert>

      <div className="card">
        {loading ? (
          <Spinner label="Loading payments…" />
        ) : payments.length === 0 ? (
          <Empty title="No payments in this view" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>User</th>
                  <th>Amount</th>
                  <th>UTR</th>
                  <th>Screenshot</th>
                  <th>Status</th>
                  <th>Requested</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="mono small">{payment.payment_code}</td>
                    <td>
                      <strong className="small">{payment.user_name}</strong>
                      <div className="small muted">{payment.user_email}</div>
                    </td>
                    <td>
                      <strong>{inr(payment.amount_paise)}</strong>
                    </td>
                    <td className="mono small">{payment.utr}</td>
                    <td>
                      {payment.screenshot ? (
                        <a className="link small" href={payment.screenshot} target="_blank" rel="noreferrer noopener">
                          View
                        </a>
                      ) : (
                        <span className="small muted">None</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={payment.status} />
                      {payment.admin_note ? <div className="small muted">{payment.admin_note}</div> : null}
                    </td>
                    <td className="small">{dateTime(payment.created_at)}</td>
                    <td>
                      {payment.status === 'pending' ? (
                        <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setReviewing(payment)
                              setNote('')
                            }}
                          >
                            Review
                          </button>
                        </div>
                      ) : (
                        <span className="small muted">{payment.reviewed_at ? dateTime(payment.reviewed_at) : ''}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {reviewing ? (
        <Modal title={`Review ${inr(reviewing.amount_paise)} top-up`} onClose={() => setReviewing(null)}>
          <div className="kv">
            <span>User</span>
            <span>{reviewing.user_email}</span>
          </div>
          <div className="kv">
            <span>UTR / Transaction ID</span>
            <span className="mono">{reviewing.utr}</span>
          </div>
          <div className="kv">
            <span>Requested</span>
            <span>{dateTime(reviewing.created_at)}</span>
          </div>
          {reviewing.screenshot ? (
            <div style={{ marginTop: 12 }}>
              <a href={reviewing.screenshot} target="_blank" rel="noreferrer noopener">
                <img
                  src={reviewing.screenshot}
                  alt="Payment screenshot"
                  style={{ width: '100%', borderRadius: 14, border: '1px solid rgba(168,130,255,0.2)' }}
                />
              </a>
            </div>
          ) : null}
          <Field label="Admin note" id="p-note" hint="Optional. Shown to the user in payment history.">
            <textarea
              id="p-note"
              className="input"
              rows={2}
              maxLength={300}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <Alert type="info">
            Check your PhonePe statement for UTR {reviewing.utr} before approving. Approving credits the wallet
            immediately.
          </Alert>
          <div className="btn-row">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => review(true)}>
              Approve &amp; credit wallet
            </button>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => review(false)}>
              Reject
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
