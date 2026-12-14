import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { dateTime } from '../../lib/format.js'
import { Alert, Empty, Field, Modal, Spinner, StatusBadge, useToast } from '../../components/ui.jsx'

export default function AdminSupport() {
  const { push } = useToast()
  const [tickets, setTickets] = useState([])
  const [resets, setResets] = useState([])
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null)
  const [thread, setThread] = useState(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [resetTarget, setResetTarget] = useState(null)
  const [newPassword, setNewPassword] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [ticketData, resetData, messageData] = await Promise.all([
        api('/admin/tickets'),
        api('/admin/password-resets'),
        api('/admin/contact-messages'),
      ])
      setTickets(ticketData.tickets)
      setResets(resetData.requests)
      setMessages(messageData.messages)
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

  const openTicket = async (ticket) => {
    setOpen(ticket)
    setThread(null)
    setReply('')
    try {
      const data = await api(`/admin/tickets/${ticket.id}`)
      setThread(data)
    } catch (err) {
      push(err.message, 'error')
    }
  }

  const sendReply = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api(`/admin/tickets/${open.id}/reply`, { method: 'POST', body: { message: reply } })
      const data = await api(`/admin/tickets/${open.id}`)
      setThread(data)
      setReply('')
      push('Reply sent to user')
      load()
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const setStatus = async (status) => {
    try {
      await api(`/admin/tickets/${open.id}`, { method: 'PATCH', body: { status } })
      push(`Ticket marked ${status}`)
      setOpen(null)
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  const resolveReset = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api(`/admin/password-resets/${resetTarget.id}/resolve`, {
        method: 'POST',
        body: { new_password: newPassword },
      })
      push('Password updated — share it with the user')
      setResetTarget(null)
      setNewPassword('')
      load()
    } catch (err) {
      push(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const markHandled = async (message) => {
    try {
      await api(`/admin/contact-messages/${message.id}`, { method: 'PATCH', body: { handled: !message.handled } })
      load()
    } catch (err) {
      push(err.message, 'error')
    }
  }

  if (loading) return <Spinner label="Loading support…" />

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Customer care</span>
          <h1>Support</h1>
          <p>Tickets, password reset requests and contact form messages.</p>
        </div>
        <div className="inline">
          <span className="badge badge-purple">{tickets.filter((t) => t.status === 'open').length} open</span>
          <span className="badge badge-neutral">{resets.length} reset requests</span>
        </div>
      </div>

      <Alert type="error">{error}</Alert>

      <div className="card">
        <div className="card-head" style={{ padding: '18px 20px 0' }}>
          <h3>Support tickets</h3>
        </div>
        {tickets.length === 0 ? (
          <Empty title="No tickets yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>User</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tickets.map((ticket) => (
                  <tr key={ticket.id}>
                    <td className="mono small">{ticket.id}</td>
                    <td>
                      <strong className="small">{ticket.user_name}</strong>
                      <div className="small muted">{ticket.user_email}</div>
                    </td>
                    <td className="small">{ticket.subject}</td>
                    <td>
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td className="small">{dateTime(ticket.updated_at)}</td>
                    <td>
                      <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openTicket(ticket)}>
                          Open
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

      <div className="grid grid-2">
        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>Password reset requests</h3>
          </div>
          {resets.length === 0 ? (
            <Empty title="No pending requests">
              <p className="small muted">Users requesting a reset appear here for manual verification.</p>
            </Empty>
          ) : (
            <div className="grid" style={{ gap: 12 }}>
              {resets.map((request) => (
                <div key={request.id} className="kv-card">
                  <div>
                    <strong className="small">{request.user_name || request.email}</strong>
                    <div className="small muted">{request.email}</div>
                    <div className="small muted">{dateTime(request.created_at)}</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setResetTarget(request)
                      setNewPassword('')
                    }}
                  >
                    Set password
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card card-pad-lg">
          <div className="card-head">
            <h3>Contact messages</h3>
          </div>
          {messages.length === 0 ? (
            <Empty title="No messages" />
          ) : (
            <div className="grid" style={{ gap: 12 }}>
              {messages.map((message) => (
                <div key={message.id} className="kv-card" style={{ alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }}>
                    <strong className="small">{message.name}</strong>{' '}
                    <span className="small muted">{message.email}</span>
                    <p className="small" style={{ margin: '6px 0' }}>
                      {message.message}
                    </p>
                    <div className="small muted">{dateTime(message.created_at)}</div>
                  </div>
                  <label className="check" style={{ whiteSpace: 'nowrap' }}>
                    <input type="checkbox" checked={Boolean(message.handled)} onChange={() => markHandled(message)} />
                    Handled
                  </label>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {open ? (
        <Modal title={`Ticket #${open.id} · ${open.subject}`} onClose={() => setOpen(null)}>
          {!thread ? (
            <Spinner label="Loading thread…" />
          ) : (
            <>
              <div className="thread">
                {thread.messages.map((message) => (
                  <div key={message.id} className={`bubble ${message.sender === 'admin' ? 'bubble-admin' : ''}`}>
                    <div className="small muted">
                      {message.sender === 'admin' ? 'You (admin)' : open.user_email} · {dateTime(message.created_at)}
                    </div>
                    <p style={{ margin: '4px 0 0' }}>{message.message}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={sendReply} style={{ marginTop: 14 }}>
                <Field label="Reply" id="t-reply">
                  <textarea
                    id="t-reply"
                    className="input"
                    rows={3}
                    required
                    maxLength={2000}
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                  />
                </Field>
                <div className="btn-row">
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy ? 'Sending…' : 'Send reply'}
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => setStatus('closed')}>
                    Close ticket
                  </button>
                </div>
              </form>
            </>
          )}
        </Modal>
      ) : null}

      {resetTarget ? (
        <Modal title={`Reset password · ${resetTarget.email}`} onClose={() => setResetTarget(null)}>
          <Alert type="info">
            Verify the user&apos;s identity first. Share the new password with them securely.
          </Alert>
          <form onSubmit={resolveReset}>
            <Field label="New password" id="r-pass" hint="Minimum 8 characters.">
              <input
                id="r-pass"
                className="input"
                required
                minLength={8}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </Field>
            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Update password'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setResetTarget(null)}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
