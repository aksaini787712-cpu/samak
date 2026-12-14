import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api.js'
import { dateTime, inr, platformName } from '../lib/format.js'
import { Icon } from '../components/Icons.jsx'
import { Alert, Empty, Modal, Pager, Spinner, StatusBadge, Tabs } from '../components/ui.jsx'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'partial', label: 'Partial' },
  { value: 'canceled', label: 'Canceled' },
  { value: 'refunded', label: 'Refunded' },
]

export default function Orders() {
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await api(`/orders?status=${status}&page=${page}`)
      setData(result)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [status, page])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">My orders</span>
          <h1>Order history</h1>
          <p>Track status, start count and remaining quantity for every order.</p>
        </div>
        <Link to="/app/new-order" className="btn btn-primary">
          <Icon name="plus" size={16} /> New order
        </Link>
      </div>

      <Alert type="error">{error}</Alert>

      <div className="card">
        <Tabs
          options={FILTERS}
          value={status}
          onChange={(value) => {
            setStatus(value)
            setPage(1)
          }}
        />
        {loading ? (
          <Spinner label="Loading orders…" />
        ) : !data || data.orders.length === 0 ? (
          <Empty title="No orders in this view">
            <p className="small">Place your first order to see it here.</p>
            <Link to="/app/new-order" className="btn btn-primary btn-sm">
              New order
            </Link>
          </Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Service</th>
                    <th>Link</th>
                    <th>Qty</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.orders.map((order) => (
                    <tr key={order.id}>
                      <td className="mono nowrap">{order.order_code}</td>
                      <td>
                        <strong style={{ display: 'block', fontSize: '.86rem' }}>{order.service_name}</strong>
                        <span className="small muted">{platformName(order.platform)}</span>
                      </td>
                      <td className="small" style={{ maxWidth: 200, wordBreak: 'break-all' }}>
                        {order.link}
                      </td>
                      <td className="nowrap">{order.quantity.toLocaleString('en-IN')}</td>
                      <td className="nowrap">{inr(order.amount_paise)}</td>
                      <td>
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="small nowrap muted">{dateTime(order.created_at)}</td>
                      <td className="actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(order)}>
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pages={data.pages} onChange={setPage} />
            <p className="small muted center" style={{ marginBottom: 0 }}>
              {data.total} order(s) found
            </p>
          </>
        )}
      </div>

      {selected ? (
        <Modal title={`Order ${selected.order_code}`} onClose={() => setSelected(null)}>
          <div className="kv">
            <span>Service</span>
            <span>{selected.service_name}</span>
          </div>
          <div className="kv">
            <span>Platform</span>
            <span>{platformName(selected.platform)}</span>
          </div>
          <div className="kv">
            <span>Link</span>
            <span style={{ wordBreak: 'break-all', textAlign: 'right', maxWidth: 260 }}>{selected.link}</span>
          </div>
          <div className="kv">
            <span>Quantity</span>
            <span>{selected.quantity.toLocaleString('en-IN')}</span>
          </div>
          <div className="kv">
            <span>Amount charged</span>
            <span>{inr(selected.amount_paise)}</span>
          </div>
          <div className="kv">
            <span>Start count</span>
            <span>{selected.start_count ?? '—'}</span>
          </div>
          <div className="kv">
            <span>Remains</span>
            <span>{selected.remains ?? '—'}</span>
          </div>
          <div className="kv">
            <span>Status</span>
            <span>
              <StatusBadge status={selected.status} />
            </span>
          </div>
          <div className="kv">
            <span>Placed on</span>
            <span>{dateTime(selected.created_at)}</span>
          </div>
          {selected.note ? <Alert type="info">{selected.note}</Alert> : null}
        </Modal>
      ) : null}
    </div>
  )
}
