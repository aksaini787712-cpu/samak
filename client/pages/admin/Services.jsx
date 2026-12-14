import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { PLATFORMS, inr, platformName } from '../../lib/format.js'
import { Icon } from '../../components/Icons.jsx'
import { Alert, Empty, Field, Modal, Spinner, useToast } from '../../components/ui.jsx'

const EMPTY = {
  platform: 'instagram',
  category: 'Followers',
  name: '',
  description: '',
  type: 'quantity',
  rate: '',
  min_qty: 100,
  max_qty: 10000,
  active: true,
}

export default function AdminServices() {
  const { push } = useToast()
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [platform, setPlatform] = useState('all')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api('/admin/services')
      setServices(data.services)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(
    () => (platform === 'all' ? services : services.filter((service) => service.platform === platform)),
    [services, platform],
  )

  const openNew = () => {
    setEditing({ id: null })
    setForm(EMPTY)
  }

  const openEdit = (service) => {
    setEditing(service)
    setForm({
      platform: service.platform,
      category: service.category,
      name: service.name,
      description: service.description || '',
      type: service.type,
      rate: service.rate_paise / 100,
      min_qty: service.min_qty,
      max_qty: service.max_qty,
      active: service.active,
    })
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      if (editing.id) {
        await api(`/admin/services/${editing.id}`, { method: 'PUT', body: form })
        push('Service updated')
      } else {
        await api('/admin/services', { method: 'POST', body: form })
        push('Service created')
      }
      setEditing(null)
      load()
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (service) => {
    if (!window.confirm(`Remove “${service.name}”? Services with orders are deactivated instead of deleted.`)) return
    try {
      const result = await api(`/admin/services/${service.id}`, { method: 'DELETE' })
      push(result.message || 'Service removed')
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Catalogue</span>
          <h1>Services &amp; pricing</h1>
          <p>Add services, edit prices and control availability.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openNew}>
          <Icon name="plus" size={15} />
          Add service
        </button>
      </div>

      <Alert type="error">{error}</Alert>

      <div className="inline">
        <button type="button" className={`tab ${platform === 'all' ? 'active' : ''}`} onClick={() => setPlatform('all')}>
          All ({services.length})
        </button>
        {PLATFORMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`tab ${platform === item.id ? 'active' : ''}`}
            onClick={() => setPlatform(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className="card">
        {loading ? (
          <Spinner label="Loading services…" />
        ) : filtered.length === 0 ? (
          <Empty title="No services yet">
            <p className="small muted">Add your first service to start taking orders.</p>
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Service</th>
                  <th>Type</th>
                  <th>Rate</th>
                  <th>Min / Max</th>
                  <th>Provider</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((service) => (
                  <tr key={service.id}>
                    <td className="mono small">{service.id}</td>
                    <td>
                      <strong>{service.name}</strong>
                      <div className="small muted">
                        {platformName(service.platform)} · {service.category}
                      </div>
                    </td>
                    <td className="small">{service.type === 'campaign' ? 'Budget' : 'Quantity'}</td>
                    <td>{inr(service.rate_paise)}</td>
                    <td className="small">
                      {service.min_qty.toLocaleString('en-IN')} – {service.max_qty.toLocaleString('en-IN')}
                    </td>
                    <td className="small">{service.provider_name || 'Manual'}</td>
                    <td>
                      <span className={`badge ${service.active ? 'badge-success' : 'badge-neutral'}`}>
                        {service.active ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td>
                      <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(service)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => remove(service)}>
                          Remove
                        </button>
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
        <Modal title={editing.id ? `Edit service #${editing.id}` : 'New service'} onClose={() => setEditing(null)}>
          <form onSubmit={save}>
            <div className="grid grid-2">
              <Field label="Platform" id="s-platform">
                <select
                  id="s-platform"
                  className="input"
                  value={form.platform}
                  onChange={(event) => setForm({ ...form, platform: event.target.value })}
                >
                  {PLATFORMS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Category" id="s-category">
                <input
                  id="s-category"
                  className="input"
                  maxLength={60}
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Service name" id="s-name">
              <input
                id="s-name"
                className="input"
                required
                minLength={3}
                maxLength={160}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label="Description" id="s-desc">
              <textarea
                id="s-desc"
                className="input"
                rows={3}
                maxLength={500}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            <div className="grid grid-2">
              <Field label="Pricing model" id="s-type" hint="Quantity: price per 1000. Budget: ₹ per unit of budget.">
                <select
                  id="s-type"
                  className="input"
                  value={form.type}
                  onChange={(event) => setForm({ ...form, type: event.target.value })}
                >
                  <option value="quantity">Quantity based</option>
                  <option value="campaign">Campaign budget</option>
                </select>
              </Field>
              <Field label="Rate (₹)" id="s-rate">
                <input
                  id="s-rate"
                  className="input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={form.rate}
                  onChange={(event) => setForm({ ...form, rate: event.target.value })}
                />
              </Field>
            </div>
            <div className="grid grid-2">
              <Field label="Minimum quantity" id="s-min">
                <input
                  id="s-min"
                  className="input"
                  type="number"
                  min="1"
                  required
                  value={form.min_qty}
                  onChange={(event) => setForm({ ...form, min_qty: event.target.value })}
                />
              </Field>
              <Field label="Maximum quantity" id="s-max">
                <input
                  id="s-max"
                  className="input"
                  type="number"
                  min="1"
                  required
                  value={form.max_qty}
                  onChange={(event) => setForm({ ...form, max_qty: event.target.value })}
                />
              </Field>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={Boolean(form.active)}
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
              />
              Show this service on the website
            </label>
            <div className="btn-row" style={{ marginTop: 16 }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : editing.id ? 'Save service' : 'Create service'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
