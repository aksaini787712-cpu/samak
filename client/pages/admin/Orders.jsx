import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { ORDER_STATUSES, dateTime, inr, platformName } from '../../lib/format.js'
import { Icon } from '../../components/Icons.jsx'
import { Alert, Empty, Field, Modal, Spinner, StatusBadge, useToast } from '../../components/ui.jsx'

export default function AdminOrders() {
  const { push } = useToast()
  const [orders, setOrders] = useState([])
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (nextStatus = status, term = search) => {
    setLoading(true)
    try {
      const data = await api(`/admin/orders?status=${nextStatus}&search=${encodeURIComponent(term)}`)
      setOrders(data.orders)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [search, status])

  useEffect(() => {
    load('all', '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const result = await api(`/admin/orders/${editing.id}`, {
        method: 'PATCH',
        body: {
          status: editing.status,
          start_count: editing.start_count,
          remains: editing.remains,
          note: editing.note || '',
        },
      })
      push(result.refunded ? 'Order updated and refunded to wallet' : 'Order updated')
      setEditing(null)
      load()
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const syncProvider = async (order) => {
    try {
      const result = await api(`/admin/orders/${order.id}/sync`, { method: 'POST' })
      push(`Provider status: ${result.status || 'updated'}`)
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  const cancelWithProvider = async (order) => {
    if (!window.confirm('Cancel this order at the provider and mark it canceled?')) return
    try {
      await api(`/admin/orders/${order.id}/provider-cancel`, { method: 'POST' })
      push('Canceled at provider')
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Manage</span>
          <h1>Orders</h1>
          <p>Update delivery status, sync providers and issue refunds.</p>
        </div>
        <form
          className="inline"
          onSubmit={(event) => {
            event.preventDefault()
            load(status, search)
          }}
        >
          <input
            className="input"
            placeholder="Order ID, link or email"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button type="submit" className="btn btn-outline btn-sm">
            <Icon name="search" size={15} />
            Search
          </button>
        </form>
      </div>

      <div className="inline" style={{ flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`tab ${status === 'all' ? 'active' : ''}`}
          onClick={() => {
            setStatus('all')
            load('all', search)
          }}
        >
          All
        </button>
        {ORDER_STATUSES.map((item) => (
          <button
            key={item}
            type="button"
            className={`tab ${status === item ? 'active' : ''}`}
            onClick={() => {
              setStatus(item)
              load(item, search)
            }}
          >
            {item.replace('_', ' ')}
          </button>
        ))}
      </div>

      <Alert type="error">{error}</Alert>

      <div className="card">
        {loading ? (
          <Spinner label="Loading orders…" />
        ) : orders.length === 0 ? (
          <Empty title="No orders match this filter" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>User</th>
                  <th>Service</th>
                  <th>Qty</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Placed</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong className="mono">{order.order_code}</strong>
                      <div className="small muted">{platformName(order.platform)}</div>
                      <a className="small link" href={order.link} target="_blank" rel="noreferrer noopener">
                        Open link
                      </a>
                    </td>
                    <td className="small">{order.user_email}</td>
                    <td className="small" style={{ maxWidth: 240 }}>
                      {order.service_name}
                    </td>
                    <td>{Number(order.quantity).toLocaleString('en-IN')}</td>
                    <td>{inr(order.amount_paise)}</td>
                    <td>
                      <StatusBadge status={order.status} />
                      {order.remains ? <div className="small muted">Remains {order.remains}</div> : null}
                    </td>
                    <td className="small">{dateTime(order.created_at)}</td>
                    <td>
                      <div className="btn-row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...order })}>
                          Update
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => syncProvider(order)}>
                          Sync
                        </button>
                        {order.status === 'pending' || order.status === 'in_progress' ? (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => cancelWithProvider(order)}>
                            Provider cancel
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing ? (
        <Modal title={`Order ${editing.order_code}`} onClose={() => setEditing(null)}>
          <div className="kv">
            <span>Service</span>
            <span>{editing.service_name}</span>
          </div>
          <div className="kv">
            <span>Link</span>
            <span className="small" style={{ wordBreak: 'break-all' }}>
              {editing.link}
            </span>
          </div>
          <div className="kv">
            <span>Amount</span>
            <span>{inr(editing.amount_paise)}</span>
          </div>
          <div className="divider" />
          <form onSubmit={save}>
            <Field label="Status" id="o-status" hint="Marking canceled or refunded returns the amount to the user wallet once.">
              <select
                id="o-status"
                className="input"
                value={editing.status}
                onChange={(event) => setEditing({ ...editing, status: event.target.value })}
              >
                {ORDER_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {item.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-2">
              <Field label="Start count" id="o-start">
                <input
                  id="o-start"
                  className="input"
                  type="number"
                  min="0"
                  value={editing.start_count ?? 0}
                  onChange={(event) => setEditing({ ...editing, start_count: event.target.value })}
                />
              </Field>
              <Field label="Remains" id="o-remains">
                <input
                  id="o-remains"
                  className="input"
                  type="number"
                  min="0"
                  value={editing.remains ?? 0}
                  onChange={(event) => setEditing({ ...editing, remains: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Note to user" id="o-note">
              <textarea
                id="o-note"
                className="input"
                rows={2}
                maxLength={500}
                value={editing.note || ''}
                onChange={(event) => setEditing({ ...editing, note: event.target.value })}
              />
            </Field>
            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save order'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                Close
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
