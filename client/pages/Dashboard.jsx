import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { inr, statusLabel, dateTime, platformName } from '../lib/format.js'
import { Icon } from '../components/Icons.jsx'
import { Alert, Empty, Spinner, Stat, StatusBadge } from '../components/ui.jsx'

export default function Dashboard() {
  const { user, refresh } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api('/dashboard')
      .then((result) => {
        if (!active) return
        setData(result)
        refresh()
      })
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [refresh])

  if (error) return <Alert type="error">{error}</Alert>
  if (!data) return <Spinner label="Loading your dashboard…" />

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Dashboard</span>
          <h1>Welcome back, {user?.name?.split(' ')[0] || 'there'} 👋</h1>
          <p>Here is a quick look at your wallet, orders and support activity.</p>
        </div>
        <div className="btn-row">
          <Link to="/app/new-order" className="btn btn-primary">
            <Icon name="plus" size={16} /> New order
          </Link>
          <Link to="/app/add-funds" className="btn btn-outline">
            <Icon name="wallet" size={16} /> Add funds
          </Link>
        </div>
      </div>

      <div className="grid grid-4">
        <Stat label="Wallet balance" value={inr(data.balance_paise)} foot="Available to spend" />
        <Stat label="Active orders" value={data.orders.active} foot={`${data.orders.total} lifetime orders`} />
        <Stat label="Total spent" value={inr(data.orders.spent_paise)} foot={`${data.orders.completed} completed`} />
        <Stat
          label="Pending top-ups"
          value={inr(data.payments.pending_paise)}
          foot={data.open_tickets ? `${data.open_tickets} open ticket(s)` : 'No open tickets'}
        />
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-head">
            <h3>Recent orders</h3>
            <Link to="/app/orders" className="btn btn-ghost btn-sm">
              View all
            </Link>
          </div>
          {data.recent_orders.length === 0 ? (
            <Empty title="No orders yet">
              <p className="small">Your first campaign is one click away.</p>
              <Link to="/app/new-order" className="btn btn-primary btn-sm">
                Create order
              </Link>
            </Empty>
          ) : (
            <div className="grid" style={{ gap: 10 }}>
              {data.recent_orders.map((order) => (
                <div key={order.id} className="list-row">
                  <div>
                    <strong style={{ fontSize: '.9rem' }}>{order.service_name}</strong>
                    <div className="small muted">
                      {platformName(order.platform)} · {order.quantity.toLocaleString('en-IN')} · {dateTime(order.created_at)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 600 }}>{inr(order.amount_paise)}</div>
                    <StatusBadge status={order.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Recent wallet activity</h3>
            <Link to="/app/transactions" className="btn btn-ghost btn-sm">
              View all
            </Link>
          </div>
          {data.recent_transactions.length === 0 ? (
            <Empty title="No transactions yet">
              <p className="small">Add funds with UPI to start ordering.</p>
            </Empty>
          ) : (
            <div className="grid" style={{ gap: 10 }}>
              {data.recent_transactions.map((txn) => (
                <div key={txn.id} className="list-row">
                  <div>
                    <strong style={{ fontSize: '.9rem' }}>{statusLabel(txn.type)}</strong>
                    <div className="small muted">{txn.description}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 600, color: txn.amount_paise < 0 ? '#ffb3c7' : '#86efac' }}>
                      {txn.amount_paise < 0 ? '-' : '+'}
                      {inr(Math.abs(txn.amount_paise))}
                    </div>
                    <span className="small muted">{dateTime(txn.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Quick actions</h3>
        </div>
        <div className="grid grid-4">
          {[
            { to: '/app/new-order', icon: 'cart', title: 'New order', text: 'Launch a campaign' },
            { to: '/app/add-funds', icon: 'wallet', title: 'Add funds', text: 'UPI / PhonePe' },
            { to: '/app/support', icon: 'support', title: 'Support', text: 'Open a ticket' },
            { to: '/services', icon: 'grid', title: 'Price list', text: 'Browse services' },
          ].map((item) => (
            <Link key={item.to} to={item.to} className="quick-card">
              <Icon name={item.icon} size={20} />
              <strong>{item.title}</strong>
              <span className="small muted">{item.text}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
