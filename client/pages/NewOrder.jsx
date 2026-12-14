import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { PLATFORMS, inr, priceFor, rateLabel } from '../lib/format.js'
import { Icon } from '../components/Icons.jsx'
import { Alert, Field, Spinner } from '../components/ui.jsx'
import { useToast } from '../components/ui.jsx'

export default function NewOrder() {
  const { user, refresh } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ platform: '', service_id: '', link: '', quantity: '' })

  useEffect(() => {
    let active = true
    api('/services')
      .then((data) => {
        if (!active) return
        const list = data.services || []
        setServices(list)
        const preset = Number(params.get('service'))
        const match = list.find((service) => service.id === preset)
        if (match) {
          setForm({
            platform: match.platform,
            service_id: String(match.id),
            link: '',
            quantity: String(match.min_qty),
          })
        }
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [params])

  const platformServices = useMemo(
    () => services.filter((service) => !form.platform || service.platform === form.platform),
    [services, form.platform],
  )

  const service = useMemo(
    () => services.find((item) => item.id === Number(form.service_id)) || null,
    [services, form.service_id],
  )

  const quantity = Number(form.quantity) || 0
  const total = service ? priceFor(service, quantity) : 0
  const balance = user?.balance_paise ?? 0
  const insufficient = total > 0 && total > balance

  const selectPlatform = (platform) => {
    const first = services.find((item) => item.platform === platform)
    setForm((current) => ({
      ...current,
      platform,
      service_id: first ? String(first.id) : '',
      quantity: first ? String(first.min_qty) : '',
    }))
  }

  const selectService = (id) => {
    const match = services.find((item) => item.id === Number(id))
    setForm((current) => ({
      ...current,
      service_id: id,
      quantity: match ? String(match.min_qty) : current.quantity,
    }))
  }

  const onSubmit = async (event) => {
    event.preventDefault()
    setError('')
    if (!service) {
      setError('Please choose a service first.')
      return
    }
    if (!/^https?:\/\/.+/i.test(form.link.trim())) {
      setError('Please enter a valid link starting with http:// or https://')
      return
    }
    if (quantity < service.min_qty || quantity > service.max_qty) {
      setError(
        `Quantity must be between ${service.min_qty.toLocaleString('en-IN')} and ${service.max_qty.toLocaleString('en-IN')}.`,
      )
      return
    }
    setBusy(true)
    try {
      const data = await api('/orders', {
        method: 'POST',
        body: { service_id: service.id, link: form.link.trim(), quantity },
      })
      await refresh()
      push(`Order ${data.order.order_code} placed successfully`)
      navigate('/app/orders')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Spinner label="Loading services…" />

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">New order</span>
          <h1>Place a new order</h1>
          <p>Select a platform, choose a service and enter your target link. Pricing is verified on the server.</p>
        </div>
        <div className="pill">
          <Icon name="wallet" size={14} /> Balance {inr(balance)}
        </div>
      </div>

      <Alert type="error">{error}</Alert>

      <form onSubmit={onSubmit} className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card card-pad-lg">
          <Field label="1. Select platform">
            <div className="grid grid-4" style={{ gap: 8 }}>
              {PLATFORMS.map((platform) => (
                <button
                  key={platform.id}
                  type="button"
                  className={`platform-btn ${form.platform === platform.id ? 'active' : ''}`}
                  onClick={() => selectPlatform(platform.id)}
                >
                  <span style={{ color: platform.color }}>
                    <Icon name={platform.id} size={18} />
                  </span>
                  {platform.name}
                </button>
              ))}
            </div>
          </Field>

          <Field label="2. Select service" id="service" hint={service ? service.description : 'Choose a platform first'}>
            <select
              id="service"
              className="select"
              value={form.service_id}
              onChange={(event) => selectService(event.target.value)}
              required
            >
              <option value="">— Select a service —</option>
              {platformServices.map((item) => (
                <option key={item.id} value={item.id}>
                  #{item.id} · {item.name} — {rateLabel(item)}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="3. Target link"
            id="link"
            hint={
              service?.type === 'campaign'
                ? 'Link to the profile, post or channel you want to advertise.'
                : 'Public post, reel, video, channel or profile link.'
            }
          >
            <input
              id="link"
              className="input"
              placeholder="https://instagram.com/p/..."
              value={form.link}
              onChange={(event) => setForm({ ...form, link: event.target.value })}
              required
            />
          </Field>

          <Field
            label={service?.type === 'campaign' ? '4. Campaign budget (INR)' : '4. Quantity'}
            id="quantity"
            hint={
              service
                ? service.type === 'campaign'
                  ? 'Minimum ₹500 budget. The amount you enter is charged from your wallet.'
                  : `Min ${service.min_qty.toLocaleString('en-IN')} · Max ${service.max_qty.toLocaleString('en-IN')}`
                : undefined
            }
          >
            <input
              id="quantity"
              className="input"
              type="number"
              inputMode="numeric"
              min={service?.min_qty || 1}
              max={service?.max_qty || undefined}
              step={service?.type === 'campaign' ? 1 : 1}
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
              required
            />
          </Field>

          {service && service.type !== 'campaign' ? (
            <div className="btn-row" style={{ marginTop: -6 }}>
              {[service.min_qty, Math.round((service.min_qty + service.max_qty) / 4), Math.round(service.max_qty / 2)]
                .filter((value, index, array) => array.indexOf(value) === index)
                .map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="chip"
                    onClick={() => setForm({ ...form, quantity: String(value) })}
                  >
                    {value.toLocaleString('en-IN')}
                  </button>
                ))}
            </div>
          ) : null}
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="card card-pad-lg">
            <div className="card-head">
              <h3>Order summary</h3>
              <span className="badge badge-purple">Auto-calculated</span>
            </div>
            <div className="kv">
              <span>Service</span>
              <span>{service ? service.name : '—'}</span>
            </div>
            <div className="kv">
              <span>Service ID</span>
              <span className="mono">{service ? service.id : '—'}</span>
            </div>
            <div className="kv">
              <span>Rate</span>
              <span>{service ? rateLabel(service) : '—'}</span>
            </div>
            <div className="kv">
              <span>{service?.type === 'campaign' ? 'Budget' : 'Quantity'}</span>
              <span>{quantity ? quantity.toLocaleString('en-IN') : '—'}</span>
            </div>
            <div className="divider" />
            <div className="inline" style={{ justifyContent: 'space-between' }}>
              <span>Total payable</span>
              <strong style={{ fontSize: '1.3rem' }}>{inr(total)}</strong>
            </div>
            <div className="kv" style={{ marginTop: 6 }}>
              <span>Wallet after order</span>
              <span style={{ color: insufficient ? '#ffb3c7' : '#86efac' }}>{inr(Math.max(0, balance - total))}</span>
            </div>
            {insufficient ? (
              <Alert type="error">
                Insufficient balance. You need {inr(total - balance)} more.{' '}
                <Link to="/app/add-funds">Add funds now</Link>.
              </Alert>
            ) : null}
            <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 16 }} disabled={busy || !service}>
              {busy ? 'Placing order…' : `Confirm order · ${inr(total)}`}
            </button>
            <p className="small muted center" style={{ marginTop: 10, marginBottom: 0 }}>
              Your wallet is charged only after the server validates the price.
            </p>
          </div>
          <div className="card">
            <h3 style={{ fontSize: '.95rem' }}>Before you order</h3>
            <ul className="small" style={{ paddingLeft: 18, margin: 0, color: 'var(--muted)' }}>
              <li>Keep your profile or post public during delivery.</li>
              <li>Never share your password or OTP with anyone.</li>
              <li>Do not place a second order on the same link until the first completes.</li>
              <li>Delivery speed varies by service; check the description.</li>
            </ul>
          </div>
        </div>
      </form>
    </div>
  )
}
