import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { dateTime, statusLabel } from '../lib/format.js'
import { Icon } from '../components/Icons.jsx'
import { Alert, Empty, Field, Modal, Spinner, StatusBadge } from '../components/ui.jsx'
import { useToast } from '../components/ui.jsx'

const CATEGORIES = ['General', 'Order issue', 'Payment issue', 'API / integration', 'Refund']

export default function Support() {
  const { push } = useToast()
  const [tickets, setTickets] = useState(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ subject: '', category: 'General', priority: 'normal', message: '' })
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(null)
  const [thread, setThread] = useState(null)
  const [reply, setReply] = useState('')

  const load = useCallback(async () => {
    try {
      const data = await api('/tickets')
      setTickets(data.tickets)
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const openTicket = async (id) => {
    setOpen(id)
    setThread(null)
    try {
      const data = await api(`/tickets/${id}`)
      setThread(data)
    } catch (err) {
      setError(err.message)
    }
  }

  const createTicket = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = await api('/tickets', { method: 'POST', body: form })
      push(`Ticket ${data.ticket.ticket_code} created`)
      setCreating(false)
      setForm({ subject: '', category: 'General', priority: 'normal', message: '' })
      load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const sendReply = async (event) => {
    event.preventDefault()
    if (!reply.trim()) return
    setBusy(true)
    try {
      await api(`/tickets/${open}/messages`, { method: 'POST', body: { message: reply.trim() } })
      setReply('')
      const data = await api(`/tickets/${open}`)
      setThread(data)
      load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="eyebrow">Support</span>
          <h1>Support tickets</h1>
          <p>Order issues, payment queries or refunds — the owner replies here.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} /> New ticket
        </button>
      </div>

      <Alert type="error">{error}</Alert>

      <div className="card">
        {!tickets ? (
          <Spinner label="Loading tickets…" />
        ) : tickets.length === 0 ? (
          <Empty title="No tickets yet">
            <p className="small">Need help? Open a ticket and we will reply within 24 hours.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>
              Open ticket
            </button>
          </Empty>
        ) : (
          <div className="grid" style={{ gap: 10 }}>
            {tickets.map((ticket) => (
              <button key={ticket.id} type="button" className="list-row list-btn" onClick={() => openTicket(ticket.id)}>
                <div>
                  <strong style={{ fontSize: '.9rem' }}>{ticket.subject}</strong>
                  <div className="small muted">
                    {ticket.ticket_code} · {ticket.category} · {ticket.message_count} message(s) ·{' '}
                    {dateTime(ticket.updated_at)}
                  </div>
                </div>
                <div className="inline" style={{ gap: 8 }}>
                  <span className="badge badge-neutral">{statusLabel(ticket.priority)}</span>
                  <StatusBadge status={ticket.status} />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {creating ? (
        <Modal title="Open a support ticket" onClose={() => setCreating(false)}>
          <form onSubmit={createTicket}>
            <Field label="Subject" id="subject">
              <input
                id="subject"
                className="input"
                required
                minLength={4}
                maxLength={140}
                value={form.subject}
                onChange={(event) => setForm({ ...form, subject: event.target.value })}
                placeholder="Order 245 not started"
              />
            </Field>
            <div className="grid grid-2" style={{ gap: 12 }}>
              <Field label="Category" id="category">
                <select
                  id="category"
                  className="select"
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Priority" id="priority">
                <select
                  id="priority"
                  className="select"
                  value={form.priority}
                  onChange={(event) => setForm({ ...form, priority: event.target.value })}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </Field>
            </div>
            <Field label="Message" id="message" hint="At least 10 characters. Include order ID if relevant.">
              <textarea
                id="message"
                className="textarea"
                required
                minLength={10}
                maxLength={2000}
                rows={5}
                value={form.message}
                onChange={(event) => setForm({ ...form, message: event.target.value })}
              />
            </Field>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Creating…' : 'Create ticket'}
            </button>
          </form>
        </Modal>
      ) : null}

      {open ? (
        <Modal title={thread?.ticket?.subject || 'Ticket'} onClose={() => setOpen(null)}>
          {!thread ? (
            <Spinner label="Loading conversation…" />
          ) : (
            <>
              <div className="inline" style={{ gap: 8, marginBottom: 12 }}>
                <span className="badge badge-neutral">{thread.ticket.ticket_code}</span>
                <StatusBadge status={thread.ticket.status} />
              </div>
              <div className="thread">
                {thread.messages.map((message) => (
                  <div key={message.id} className={`bubble ${message.sender === 'admin' ? 'bubble-admin' : ''}`}>
                    <div className="small muted" style={{ marginBottom: 4 }}>
                      {message.sender === 'admin' ? 'SAM Support' : 'You'} · {dateTime(message.created_at)}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{message.message}</div>
                  </div>
                ))}
              </div>
              {thread.ticket.status === 'closed' ? (
                <Alert type="info">This ticket is closed. Open a new ticket if you still need help.</Alert>
              ) : (
                <form onSubmit={sendReply} style={{ marginTop: 12 }}>
                  <Field label="Reply" id="reply">
                    <textarea
                      id="reply"
                      className="textarea"
                      rows={3}
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      placeholder="Type your message…"
                    />
                  </Field>
                  <button type="submit" className="btn btn-primary" disabled={busy || !reply.trim()}>
                    Send reply
                  </button>
                </form>
              )}
            </>
          )}
        </Modal>
      ) : null}
    </div>
  )
}
