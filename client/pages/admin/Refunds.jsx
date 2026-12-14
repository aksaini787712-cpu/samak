import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { dateTime, inr } from '../../lib/format.js'
import { Alert, Empty, Spinner, StatusBadge } from '../../components/ui.jsx'

export default function AdminRefunds() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    api('/admin/refunds')
      .then((result) => alive && setData(result))
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  if (error) return <Alert type="error">{error}</Alert>
  if (!data) return <Spinner label="Loading refunds…" />

  const refundedTotal = data.transactions.reduce((sum, row) => sum + Math.abs(row.amount_paise), 0)

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Wallet</span>
          <h1>Refunds</h1>
          <p>Canceled and refunded orders plus every wallet refund transaction.</p>
        </div>
        <div className="pill">
          <span className="pill-dot" style={{ background: '#a855f7' }} />
          Refunded total {inr(refundedTotal)}
        </div>
      </div>

      <div className="card card-pad-lg">
        <div className="card-head">
          <h3>Canceled / refunded orders</h3>
          <span className="badge badge-purple">{data.orders.length}</span>
        </div>
        {data.orders.length === 0 ? (
          <Empty title="No canceled orders">
            <p className="small muted">Canceled orders appear here with their refund state.</p>
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>User</th>
                  <th>Service</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => (
                  <tr key={order.id}>
                    <td className="mono small">{order.order_code}</td>
                    <td className="small">{order.user_email}</td>
                    <td className="small">{order.service_name}</td>
                    <td>{inr(order.amount_paise)}</td>
                    <td>
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="small">{dateTime(order.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card card-pad-lg">
        <div className="card-head">
          <h3>Refund transactions</h3>
          <span className="badge badge-neutral">{data.transactions.length}</span>
        </div>
        {data.transactions.length === 0 ? (
          <Empty title="No refunds yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>User</th>
                  <th>Amount</th>
                  <th>Balance after</th>
                  <th>Description</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions.map((row) => (
                  <tr key={row.id}>
                    <td className="mono small">{row.reference}</td>
                    <td className="small">{row.user_email}</td>
                    <td>{inr(row.amount_paise)}</td>
                    <td>{inr(row.balance_after_paise)}</td>
                    <td className="small">{row.description}</td>
                    <td className="small">{dateTime(row.created_at)}</td>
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
