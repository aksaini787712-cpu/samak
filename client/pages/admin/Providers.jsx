import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { dateTime } from '../../lib/format.js'
import { Icon } from '../../components/Icons.jsx'
import { Alert, Empty, Field, Modal, Spinner, useToast } from '../../components/ui.jsx'

const EMPTY = {
  name: '',
  api_url: '',
  api_key: '',
  currency: 'INR',
  markup_percent: 0,
  status: 'active',
}

export default function AdminProviders() {
  const { push } = useToast()
  const [providers, setProviders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api('/admin/providers')
      setProviders(data.providers)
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

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const body = { ...form }
      if (editing.id && !body.api_key) delete body.api_key
      if (editing.id) {
        await api(`/admin/providers/${editing.id}`, { method: 'PUT', body })
        push('Provider updated')
      } else {
        await api('/admin/providers', { method: 'POST', body })
        push('Provider added — API key stored encrypted')
      }
      setEditing(null)
      load()
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const test = async (provider) => {
    try {
      const result = await api(`/admin/providers/${provider.id}/test`, { method: 'POST' })
      push(`Connected — balance ${result.balance ?? 'n/a'} ${result.currency || ''}`)
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  const importServices = async (provider) => {
    try {
      const result = await api(`/admin/providers/${provider.id}/import`, { method: 'POST' })
      push(`Imported ${result.imported} services (${result.updated} updated)`)
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  const syncPrices = async (provider) => {
    try {
      const result = await api(`/admin/providers/${provider.id}/sync`, { method: 'POST' })
      push(`Prices synced for ${result.updated} services`)
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  const remove = async (provider) => {
    if (!window.confirm(`Remove provider “${provider.name}”? Linked services become manual.`)) return
    try {
      await api(`/admin/providers/${provider.id}`, { method: 'DELETE' })
      push('Provider removed')
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Automation</span>
          <h1>API providers</h1>
          <p>Connect an SMM provider to import services, submit orders and fetch live status.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditing({ id: null })
            setForm(EMPTY)
          }}
        >
          <Icon name="plus" size={15} />
          Add provider
        </button>
      </div>

      <Alert type="error">{error}</Alert>
      <Alert type="info">
        Keys are encrypted with AES-256-GCM before they reach the database and are never sent back to the browser.
        Use the provider&apos;s API URL ending in <code>/api/v2</code>.
      </Alert>

      {loading ? (
        <Spinner label="Loading providers…" />
      ) : providers.length === 0 ? (
        <div className="card card-pad-lg">
          <Empty title="No provider connected">
            <p className="small muted">
              Orders are still accepted and can be delivered manually. Add a provider when you have API credentials.
            </p>
          </Empty>
        </div>
      ) : (
        <div className="grid grid-2">
          {providers.map((provider) => (
            <div key={provider.id} className="card card-pad-lg">
              <div className="card-head">
                <div>
                  <h3>{provider.name}</h3>
                  <p className="small muted mono" style={{ wordBreak: 'break-all' }}>
                    {provider.api_url}
                  </p>
                </div>
                <span className={`badge ${provider.status === 'active' ? 'badge-success' : 'badge-neutral'}`}>
                  {provider.status}
                </span>
              </div>
              <div className="kv">
                <span>API key</span>
                <span className="mono small">{provider.api_key_hint || 'stored encrypted'}</span>
              </div>
              <div className="kv">
                <span>Markup</span>
                <span>{provider.markup_percent}%</span>
              </div>
              <div className="kv">
                <span>Imported services</span>
                <span>{provider.service_count}</span>
              </div>
              <div className="kv">
                <span>Last check</span>
                <span className="small">
                  {provider.last_synced_at ? dateTime(provider.last_synced_at) : 'Never'}
                </span>
              </div>
              {provider.last_error ? <Alert type="warn">{provider.last_error}</Alert> : null}
              <div className="btn-row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => test(provider)}>
                  Test
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => importServices(provider)}>
                  Import services
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => syncPrices(provider)}>
                  Sync prices
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setEditing(provider)
                    setForm({
                      name: provider.name,
                      api_url: provider.api_url,
                      api_key: '',
                      currency: provider.currency,
                      markup_percent: provider.markup_percent,
                      status: provider.status,
                    })
                  }}
                >
                  Edit
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(provider)}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing ? (
        <Modal title={editing.id ? `Edit ${editing.name}` : 'Add API provider'} onClose={() => setEditing(null)}>
          <form onSubmit={save}>
            <Field label="Provider name" id="pr-name">
              <input
                id="pr-name"
                className="input"
                required
                minLength={2}
                maxLength={80}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label="API URL" id="pr-url" hint="Example: https://panel.example.com/api/v2">
              <input
                id="pr-url"
                className="input"
                required
                type="url"
                placeholder="https://panel.example.com/api/v2"
                value={form.api_url}
                onChange={(event) => setForm({ ...form, api_url: event.target.value })}
              />
            </Field>
            <Field
              label="API key"
              id="pr-key"
              hint={editing.id ? 'Leave blank to keep the stored key.' : 'Encrypted before storage.'}
            >
              <input
                id="pr-key"
                className="input"
                type="password"
                autoComplete="new-password"
                required={!editing.id}
                value={form.api_key}
                onChange={(event) => setForm({ ...form, api_key: event.target.value })}
              />
            </Field>
            <div className="grid grid-2">
              <Field label="Provider currency" id="pr-cur">
                <select
                  id="pr-cur"
                  className="input"
                  value={form.currency}
                  onChange={(event) => setForm({ ...form, currency: event.target.value })}
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                </select>
              </Field>
              <Field label="Markup %" id="pr-markup" hint="Added on top of provider price.">
                <input
                  id="pr-markup"
                  className="input"
                  type="number"
                  min="0"
                  max="500"
                  step="0.1"
                  value={form.markup_percent}
                  onChange={(event) => setForm({ ...form, markup_percent: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Status" id="pr-status">
              <select
                id="pr-status"
                className="input"
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value })}
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
              </select>
            </Field>
            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save provider'}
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
