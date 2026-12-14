import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api.js'
import { dateTime, inr, platformName, statusLabel } from '../../lib/format.js'
import { Icon } from '../../components/Icons.jsx'
import { Alert, Empty, Spinner, Stat, StatusBadge } from '../../components/ui.jsx'

export default function AdminOverview() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    api('/admin/stats')
      .then((result) => alive && setData(result))
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  if (error) return <Alert type="error">{error}</Alert>
  if (!data) return <Spinner label="Loading panel analytics…" />

  const { totals, series, recent_orders: recentOrders, pending_payments: pendingPayments } = data
  const maxAmount = Math.max(1, ...series.map((point) => point.amount_paise))

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Super Admin</span>
          <h1>Panel overview</h1>
          <p>Live numbers for users, orders, revenue and wallet balances.</p>
        </div>
        <div className="btn-row">
          <Link to="/admin/payments" className="btn btn-primary btn-sm">
            <Icon name="card" size={15} />
            Review payments ({totals.pending_payments})
          </Link>
        </div>
      </div>

      <div className="stats-grid">
        <Stat label="Total revenue" value={inr(totals.revenue_paise)} foot="Approved UPI top-ups" />
        <Stat label="Order value" value={inr(totals.order_value_paise)} foot={`${totals.orders} orders`} />
        <Stat label="Registered users" value={totals.users} foot={`+${totals.new_users_week} this week`} />
        <Stat label="Wallet liability" value={inr(totals.wallet_total_paise)} foot="Total user balances" />
      </div>

      <div className="stats-grid">
        <Stat label="Orders today" value={totals.orders_today} />
        <Stat label="Completed value" value={inr(totals.completed_value_paise)} />
        <Stat label="Pending payments" value={inr(totals.pending_payments_paise)} foot={`${totals.pending_payments} requests`} />
        <Stat label="Open tickets" value={totals.open_tickets} foot={`${totals.services} active services`} />
      </div>

      <div className="card card-pad-lg">
        <div className="card-head">
          <h3>Last 7 days</h3>
          <span className="badge badge-purple">Order value</span>
        </div>
        <div className="chart">
          {series.map((point) => (
            <div key={point.date} className="chart-col" title={`${point.orders} orders · ${inr(point.amount_paise)}`}>
              <div
                className="chart-bar"
                style={{ height: `${Math.max(4, Math.round((point.amount_paise / maxAmount) * 100))}%` }}
              />
              <span>{new Date(point.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>Recent orders</h3>
            <Link to="/admin/orders" className="btn btn-ghost btn-sm">
              View all
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <Empty title="No orders yet" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>User</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <strong className="mono">{order.order_code}</strong>
                        <div className="small muted">{platformName(order.platform)}</div>
                      </td>
                      <td className="small">{order.user_email}</td>
                      <td>{inr(order.amount_paise)}</td>
                      <td>
                        <StatusBadge status={order.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>Payments waiting</h3>
            <Link to="/admin/payments" className="btn btn-ghost btn-sm">
              Review
            </Link>
          </div>
          {pendingPayments.length === 0 ? (
            <Empty title="No pending payments" >
              <p className="small muted">Every UPI top-up has been reviewed.</p>
            </Empty>
          ) : (
            <div className="grid" style={{ gap: 10 }}>
              {pendingPayments.map((payment) => (
                <div key={payment.id} className="list-row">
                  <div>
                    <strong>{inr(payment.amount_paise)}</strong>
                    <div className="small muted">
                      {payment.user_email} · UTR {payment.utr}
                    </div>
                    <div className="small muted">{dateTime(payment.created_at)}</div>
                  </div>
                  <span className="badge badge-pending">{statusLabel(payment.status)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
