import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { dateTime, inr } from '../../lib/format.js'
import { Icon } from '../../components/Icons.jsx'
import { Alert, Empty, Field, Modal, Spinner, StatusBadge, useToast } from '../../components/ui.jsx'

export default function AdminUsers() {
  const { push } = useToast()
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [balanceForm, setBalanceForm] = useState({ amount: '', note: '' })
  const [resetForm, setResetForm] = useState({ new_password: '' })
  const [purgeConfirm, setPurgeConfirm] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (term = '') => {
    setLoading(true)
    try {
      const data = await api(`/admin/users?search=${encodeURIComponent(term)}`)
      setUsers(data.users)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load('')
  }, [load])

  const saveUser = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api(`/admin/users/${editing.id}`, {
        method: 'PATCH',
        body: { name: editing.name, phone: editing.phone, status: editing.status },
      })
      push('User updated')
      setEditing(null)
      load(search)
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const toggleStatus = async (user) => {
    try {
      await api(`/admin/users/${user.id}`, {
        method: 'PATCH',
        body: { status: user.status === 'active' ? 'suspended' : 'active' },
      })
      push(user.status === 'active' ? 'User suspended' : 'User activated')
      load(search)
    } catch (err) {
      push(err.message, 'error')
    }
  }

  const adjustBalance = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api(`/admin/users/${editing.id}/balance`, { method: 'POST', body: balanceForm })
      push('Wallet adjusted')
      setBalanceForm({ amount: '', note: '' })
      setEditing(null)
      load(search)
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const resetPassword = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api(`/admin/users/${editing.id}/reset-password`, { method: 'POST', body: resetForm })
      push('Password reset — share the new password with the user')
      setResetForm({ new_password: '' })
      setEditing(null)
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const purgeAccounts = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const result = await api('/admin/users/reset', { method: 'POST', body: { confirm: purgeConfirm } })
      push(`Removed ${result.removed_users} account(s) — only ${result.owner_email} remains`)
      setPurgeConfirm('')
      load(search)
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
          <span className="eyebrow">Manage</span>
          <h1>Users</h1>
          <p>Suspend accounts, adjust wallets and reset passwords.</p>
        </div>
        <form
          className="inline"
          onSubmit={(event) => {
            event.preventDefault()
            load(search)
          }}
        >
          <input
            className="input"
            placeholder="Search name or email"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button type="submit" className="btn btn-outline btn-sm">
            <Icon name="search" size={15} />
            Search
          </button>
        </form>
      </div>

      <Alert type="error">{error}</Alert>

      <div className="card">
        {loading ? (
          <Spinner label="Loading users…" />
        ) : users.length === 0 ? (
          <Empty title="No users found" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Balance</th>
                  <th>Orders</th>
                  <th>Spent</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <strong>{user.name}</strong>
                      <div className="small muted">{user.email}</div>
                      {user.phone ? <div className="small muted">{user.phone}</div> : null}
                    </td>
                    <td>{inr(user.balance_paise)}</td>
                    <td>{user.order_count}</td>
                    <td>{inr(user.spent_paise)}</td>
                    <td>
                      <StatusBadge status={user.status} />
                      {user.role === 'admin' ? <span className="badge badge-purple">Owner</span> : null}
                    </td>
                    <td className="small">{dateTime(user.created_at)}</td>
                    <td>
                      <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...user })}>
                          Manage
                        </button>
                        {user.role === 'admin' ? null : (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => toggleStatus(user)}>
                            {user.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card" style={{ borderColor: 'rgba(239, 68, 68, 0.35)' }}>
        <h3 style={{ marginBottom: 6 }}>Reset all accounts</h3>
        <p className="small muted" style={{ marginBottom: 14 }}>
          Deletes every account except the owner ({users.find((row) => row.role === 'admin')?.email || 'owner'}),
          along with their orders, payments, transactions, tickets and contact messages. Services, API providers and
          settings are kept. This cannot be undone.
        </p>
        <form className="inline" onSubmit={purgeAccounts}>
          <input
            className="input"
            aria-label="Type RESET to confirm"
            placeholder="Type RESET to confirm"
            value={purgeConfirm}
            onChange={(event) => setPurgeConfirm(event.target.value)}
          />
          <button
            type="submit"
            className="btn btn-outline"
            style={{ borderColor: '#ef4444', color: '#ef4444' }}
            disabled={busy || purgeConfirm.trim().toUpperCase() !== 'RESET'}
          >
            <Icon name="trash" size={15} />
            Delete all other accounts
          </button>
        </form>
      </div>

      {editing ? (
        <Modal title={`Manage ${editing.email}`} onClose={() => setEditing(null)}>
          <form onSubmit={saveUser}>
            <Field label="Name" id="u-name">
              <input
                id="u-name"
                className="input"
                value={editing.name}
                onChange={(event) => setEditing({ ...editing, name: event.target.value })}
              />
            </Field>
            <Field label="Phone" id="u-phone">
              <input
                id="u-phone"
                className="input"
                value={editing.phone || ''}
                onChange={(event) => setEditing({ ...editing, phone: event.target.value })}
              />
            </Field>
            <Field label="Status" id="u-status">
              <select
                id="u-status"
                className="input"
                value={editing.status}
                onChange={(event) => setEditing({ ...editing, status: event.target.value })}
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </Field>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Save user
            </button>
          </form>

          <div className="divider" />

          <form onSubmit={adjustBalance}>
            <h4 style={{ marginBottom: 10 }}>Adjust wallet</h4>
            <Field label="Amount in ₹" hint="Use a negative number to debit the wallet." id="u-amount">
              <input
                id="u-amount"
                className="input"
                type="number"
                step="0.01"
                required
                value={balanceForm.amount}
                onChange={(event) => setBalanceForm({ ...balanceForm, amount: event.target.value })}
              />
            </Field>
            <Field label="Note" id="u-note">
              <input
                id="u-note"
                className="input"
                maxLength={200}
                value={balanceForm.note}
                onChange={(event) => setBalanceForm({ ...balanceForm, note: event.target.value })}
              />
            </Field>
            <button type="submit" className="btn btn-outline" disabled={busy}>
              Apply wallet change
            </button>
          </form>

          <div className="divider" />

          <form onSubmit={resetPassword}>
            <h4 style={{ marginBottom: 10 }}>Reset password</h4>
            <Field label="New password" id="u-password" hint="Minimum 8 characters.">
              <input
                id="u-password"
                className="input"
                type="text"
                minLength={8}
                required
                value={resetForm.new_password}
                onChange={(event) => setResetForm({ new_password: event.target.value })}
              />
            </Field>
            <button type="submit" className="btn btn-outline" disabled={busy}>
              Set new password
            </button>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
