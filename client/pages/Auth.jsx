import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Alert, Field } from '../components/ui.jsx'
import { Icon } from '../components/Icons.jsx'

function AuthShell({ title, subtitle, children, foot }) {
  const { settings } = useAuth()
  return (
    <div className="container section auth-wrap">
      <div className="card card-pad-lg auth-card">
        <span className="eyebrow">
          <Icon name="shield" size={13} /> {settings.site_name || 'SAM SMM PANEL'}
        </span>
        <h1 style={{ fontSize: '1.7rem', marginBottom: 6 }}>{title}</h1>
        <p className="small" style={{ marginBottom: 22 }}>
          {subtitle}
        </p>
        {children}
        {foot ? <div className="auth-foot">{foot}</div> : null}
      </div>
    </div>
  )
}

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const onSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const user = await login(form.email.trim(), form.password)
      const target = location.state?.from || (user.role === 'admin' ? '/admin' : '/app')
      navigate(target, { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to your panel to place orders, add funds and track deliveries."
      foot={
        <>
          New to SAM? <Link to="/register">Create an account</Link>
        </>
      }
    >
      <form onSubmit={onSubmit}>
        <Alert type="error">{error}</Alert>
        <Field label="Email address" id="email">
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" id="password" hint="Passwords are case-sensitive.">
          <div style={{ position: 'relative' }}>
            <input
              id="password"
              className="input"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              style={{ paddingRight: 74 }}
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="Your password"
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)' }}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </Field>
        <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
          <label className="checkbox">
            <input type="checkbox" defaultChecked /> Remember me
          </label>
          <Link to="/forgot-password" className="small">
            Forgot password?
          </Link>
        </div>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Signing in…' : 'Login to dashboard'}
        </button>
      </form>
      <p className="small muted center" style={{ marginTop: 16, marginBottom: 0 }}>
        Owner admin? Log in with your owner email to reach the Super Admin dashboard. Tap “Show” to check
        exactly what you typed — one wrong character or an auto-capitalised letter is the usual cause.
      </p>
    </AuthShell>
  )
}

export function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' })
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const onSubmit = async (event) => {
    event.preventDefault()
    if (form.password !== form.confirm) {
      setError('Passwords do not match')
      return
    }
    if (!accepted) {
      setError('Please accept the Terms & Conditions to continue')
      return
    }
    setBusy(true)
    setError('')
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
      })
      navigate('/app', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Create your panel account"
      subtitle="Free registration. No minimum deposit required to browse services."
      foot={
        <>
          Already registered? <Link to="/login">Login here</Link>
        </>
      }
    >
      <form onSubmit={onSubmit}>
        <Alert type="error">{error}</Alert>
        <div className="grid grid-2">
          <Field label="Full name" id="name">
            <input
              id="name"
              className="input"
              required
              minLength={2}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Your name"
            />
          </Field>
          <Field label="Mobile number" id="phone">
            <input
              id="phone"
              className="input"
              inputMode="numeric"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              placeholder="10 digit number"
            />
          </Field>
        </div>
        <Field label="Email address" id="email">
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="you@example.com"
          />
        </Field>
        <div className="grid grid-2">
          <Field label="Password" id="password" hint="Minimum 8 characters">
            <input
              id="password"
              className="input"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </Field>
          <Field label="Confirm password" id="confirm">
            <input
              id="confirm"
              className="input"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={form.confirm}
              onChange={(event) => setForm({ ...form, confirm: event.target.value })}
            />
          </Field>
        </div>
        <label className="checkbox" style={{ marginBottom: 16 }}>
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
          <span>
            I agree to the <Link to="/terms">Terms &amp; Conditions</Link> and <Link to="/privacy">Privacy Policy</Link>.
          </span>
        </label>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating account…' : 'Create free account'}
        </button>
      </form>
    </AuthShell>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const onSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const data = await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } })
      setMessage(data.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Submit your registered email. The panel owner will issue a one-time reset code."
      foot={
        <>
          Remembered it? <Link to="/login">Back to login</Link>
        </>
      }
    >
      <form onSubmit={onSubmit}>
        <Alert type="error">{error}</Alert>
        <Alert type="success">{message}</Alert>
        <Field label="Registered email" id="email">
          <input
            id="email"
            className="input"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Submitting…' : 'Request password reset'}
        </button>
      </form>
      <p className="small muted" style={{ marginTop: 16, marginBottom: 0 }}>
        Reset requests are reviewed manually for security — no automatic email links are used on this panel.
      </p>
    </AuthShell>
  )
}
