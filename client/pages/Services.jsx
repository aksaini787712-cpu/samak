import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { PLATFORMS, inr, rateLabel } from '../lib/format.js'
import { Icon } from '../components/Icons.jsx'
import { Alert, Empty, Spinner } from '../components/ui.jsx'

export default function Services() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const platform = params.get('platform') || 'all'

  useEffect(() => {
    let active = true
    setLoading(true)
    api('/services')
      .then((data) => active && setServices(data.services || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return services.filter((service) => {
      const platformOk = platform === 'all' || service.platform === platform
      const termOk =
        !term ||
        service.name.toLowerCase().includes(term) ||
        service.category.toLowerCase().includes(term) ||
        String(service.id) === term
      return platformOk && termOk
    })
  }, [services, platform, search])

  const grouped = useMemo(() => {
    const map = new Map()
    for (const service of filtered) {
      const key = `${service.platform}`
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(service)
    }
    return Array.from(map.entries())
  }, [filtered])

  return (
    <div className="container section">
      <div className="page-head">
        <div>
          <span className="eyebrow">Price list</span>
          <h1>Social media services</h1>
          <p>Transparent reseller rates. All prices in INR and calculated automatically at checkout.</p>
        </div>
        <Link to={user ? '/app/new-order' : '/register'} className="btn btn-primary">
          <Icon name="cart" size={16} /> {user ? 'New order' : 'Create account'}
        </Link>
      </div>

      <Alert type="error">{error}</Alert>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="inline" style={{ justifyContent: 'space-between' }}>
          <div className="tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`tab ${platform === 'all' ? 'active' : ''}`}
              onClick={() => setParams({})}
            >
              All platforms
            </button>
            {PLATFORMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`tab ${platform === item.id ? 'active' : ''}`}
                onClick={() => setParams({ platform: item.id })}
              >
                {item.name}
              </button>
            ))}
          </div>
          <div className="inline" style={{ minWidth: 240, flex: 1, maxWidth: 340 }}>
            <input
              className="input"
              placeholder="Search service or ID…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search services"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading services…" />
      ) : filtered.length === 0 ? (
        <div className="card">
          <Empty title="No services matched your filters">
            <p className="small">Try another platform or clear the search box.</p>
          </Empty>
        </div>
      ) : (
        grouped.map(([platformId, items]) => (
          <div key={platformId} style={{ marginBottom: 26 }}>
            <div className="card-head">
              <h3 style={{ textTransform: 'capitalize' }}>
                {PLATFORMS.find((item) => item.id === platformId)?.name || platformId}
              </h3>
              <span className="small muted">{items.length} services</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Service</th>
                    <th>Rate</th>
                    <th>Min</th>
                    <th>Max</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((service) => (
                    <tr key={service.id}>
                      <td className="mono">{service.id}</td>
                      <td>
                        <strong style={{ display: 'block', fontSize: '.88rem' }}>{service.name}</strong>
                        <span className="small muted">{service.category}</span>
                      </td>
                      <td className="nowrap">{rateLabel(service)}</td>
                      <td className="nowrap">{service.min_qty.toLocaleString('en-IN')}</td>
                      <td className="nowrap">{service.max_qty.toLocaleString('en-IN')}</td>
                      <td className="actions">
                        <Link
                          to={user ? `/app/new-order?service=${service.id}` : '/login'}
                          className="btn btn-primary btn-sm"
                        >
                          Order
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}

      <div className="card card-pad-lg" style={{ marginTop: 10 }}>
        <h3>How pricing works</h3>
        <p className="small" style={{ marginBottom: 0 }}>
          Quantity based services are priced per 1000 units: <span className="mono">total = rate × quantity ÷ 1000</span>.
          Campaign services (Instagram Advertising, Reach Campaigns, Facebook/YouTube/Telegram advertising) are budget
          based: the amount you enter is the campaign budget in INR. Final pricing is always recalculated on the server
          before your wallet is charged.
        </p>
      </div>
    </div>
  )
}
