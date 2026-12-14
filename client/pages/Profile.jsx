import { useState } from 'react'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { dateTime, inr } from '../lib/format.js'
import { Icon } from '../components/Icons.jsx'
import { Alert, Field } from '../components/ui.jsx'
import { useToast } from '../components/ui.jsx'

export default function Profile() {
  const { user, refresh } = useAuth()
  const { push } = useToast()
  const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '' })
  const [password, setPassword] = useState({ current_password: '', new_password: '', confirm: '' })
  const [status, setStatus] = useState({ type: '', text: '' })
  const [busy, setBusy] = useState('')

  const saveProfile = async (event) => {
    event.preventDefault()
    setBusy('profile')
    setStatus({ type: '', text: '' })
    try {
      await api('/auth/profile', { method: 'PUT', body: profile })
      await refresh()
      push('Profile updated')
      setStatus({ type: 'success', text: 'Profile updated successfully.' })
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setBusy('')
    }
  }

  const savePassword = async (event) => {
    event.preventDefault()
    setStatus({ type: '', text: '' })
    if (password.new_password !== password.confirm) {
      setStatus({ type: 'error', text: 'New password and confirmation do not match.' })
      return
    }
    setBusy('password')
    try {
      await api('/auth/change-password', { method: 'POST', body: password })
      setPassword({ current_password: '', new_password: '', confirm: '' })
      push('Password changed')
      setStatus({ type: 'success', text: 'Password changed successfully.' })
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">My profile</span>
          <h1>Account settings</h1>
          <p>Update your contact details and password.</p>
        </div>
      </div>

      <Alert type={status.type}>{status.text}</Alert>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>Account details</h3>
            <span className="badge badge-purple">{user?.role === 'admin' ? 'Owner' : 'Reseller'}</span>
          </div>
          <div className="kv">
            <span>Email</span>
            <span className="mono">{user?.email}</span>
          </div>
          <div className="kv">
            <span>Wallet balance</span>
            <span>{inr(user?.balance_paise)}</span>
          </div>
          <div className="kv">
            <span>Member since</span>
            <span>{dateTime(user?.created_at)}</span>
          </div>
          <div className="divider" />
          <form onSubmit={saveProfile}>
            <Field label="Full name" id="name">
              <input
                id="name"
                className="input"
                required
                minLength={2}
                maxLength={60}
                value={profile.name}
                onChange={(event) => setProfile({ ...profile, name: event.target.value })}
              />
            </Field>
            <Field label="Phone / WhatsApp" id="phone" hint="Optional, used for order updates.">
              <input
                id="phone"
                className="input"
                maxLength={20}
                value={profile.phone}
                onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
                placeholder="+91 90000 00000"
              />
            </Field>
            <button type="submit" className="btn btn-primary" disabled={busy === 'profile'}>
              {busy === 'profile' ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </div>

        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>Change password</h3>
            <Icon name="lock" size={16} />
          </div>
          <form onSubmit={savePassword}>
            <Field label="Current password" id="current">
              <input
                id="current"
                className="input"
                type="password"
                required
                value={password.current_password}
                onChange={(event) => setPassword({ ...password, current_password: event.target.value })}
              />
            </Field>
            <Field label="New password" id="new" hint="Minimum 8 characters.">
              <input
                id="new"
                className="input"
                type="password"
                required
                minLength={8}
                value={password.new_password}
                onChange={(event) => setPassword({ ...password, new_password: event.target.value })}
              />
            </Field>
            <Field label="Confirm new password" id="confirm">
              <input
                id="confirm"
                className="input"
                type="password"
                required
                minLength={8}
                value={password.confirm}
                onChange={(event) => setPassword({ ...password, confirm: event.target.value })}
              />
            </Field>
            <button type="submit" className="btn btn-primary" disabled={busy === 'password'}>
              {busy === 'password' ? 'Updating…' : 'Update password'}
            </button>
          </form>
          <Alert type="info">
            Forgot your password? Sign out and use “Forgot password” on the login page — the owner approves resets
            manually.
          </Alert>
        </div>
      </div>
    </div>
  )
}
