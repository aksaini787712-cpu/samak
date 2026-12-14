import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { copyToClipboard, statusLabel } from '../lib/format.js'
import { Icon } from './Icons.jsx'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const push = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((current) => [...current, { id, message, type }])
    setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 4200)
  }, [])

  const value = useMemo(() => ({ push }), [push])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-wrap">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.type}`}>
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  return context || { push: () => {} }
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="loader">
      <div className="spinner" />
      <p className="small muted" style={{ marginTop: 12 }}>
        {label}
      </p>
    </div>
  )
}

export function Empty({ title = 'Nothing here yet', children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
    </div>
  )
}

const STATUS_CLASS = {
  pending: 'badge-pending',
  open: 'badge-pending',
  in_progress: 'badge-progress',
  processing: 'badge-progress',
  answered: 'badge-progress',
  completed: 'badge-success',
  approved: 'badge-success',
  active: 'badge-success',
  partial: 'badge-purple',
  canceled: 'badge-danger',
  rejected: 'badge-danger',
  suspended: 'badge-danger',
  refunded: 'badge-purple',
  closed: 'badge-neutral',
  inactive: 'badge-neutral',
}

export function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_CLASS[status] || 'badge-neutral'}`}>{statusLabel(status)}</span>
}

export function Stat({ label, value, foot }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {foot ? <div className="stat-foot">{foot}</div> : null}
    </div>
  )
}

export function Field({ label, hint, children, id }) {
  return (
    <div className="field">
      {label ? <label htmlFor={id}>{label}</label> : null}
      {children}
      {hint ? <div className="hint">{hint}</div> : null}
    </div>
  )
}

export function Alert({ type = 'info', children }) {
  if (!children) return null
  return <div className={`alert alert-${type}`}>{children}</div>
}

export function Modal({ title, onClose, children, footer }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <div className="card-head">
          <h3>{title}</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
        {footer ? <div className="btn-row" style={{ marginTop: 18, justifyContent: 'flex-end' }}>{footer}</div> : null}
      </div>
    </div>
  )
}

export function CopyButton({ value, label = 'Copy', className = 'btn btn-ghost btn-sm' }) {
  const { push } = useToast()
  const [copied, setCopied] = useState(false)

  const onClick = async () => {
    const ok = await copyToClipboard(value)
    if (ok) {
      setCopied(true)
      push('Copied to clipboard')
      setTimeout(() => setCopied(false), 2000)
    } else {
      push('Copy failed — please copy manually', 'error')
    }
  }

  return (
    <button type="button" className={className} onClick={onClick}>
      <Icon name={copied ? 'check' : 'copy'} size={14} />
      {copied ? 'Copied' : label}
    </button>
  )
}

export function Pager({ page, pages, onChange }) {
  if (!pages || pages <= 1) return null
  return (
    <div className="inline" style={{ justifyContent: 'center', marginTop: 16 }}>
      <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </button>
      <span className="small muted">
        Page {page} of {pages}
      </span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </button>
    </div>
  )
}

export function Tabs({ options, value, onChange }) {
  return (
    <div className="tabs">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`tab ${value === option.value ? 'active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
