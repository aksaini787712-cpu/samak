import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Alert, Field } from '../components/ui.jsx'
import { Icon } from '../components/Icons.jsx'

const FAQS = [
  {
    q: 'What exactly does SAM SMM PANEL sell?',
    a: 'We sell promotional engagement for social media content and profiles — views, reach, followers, subscribers and members — plus budget based advertising campaigns. Every service listed is a legitimate promotion that follows the platform policies of Instagram, Facebook, YouTube and Telegram.',
  },
  {
    q: 'How do I add money to my wallet?',
    a: 'Open Add Funds, pay the amount to our UPI ID 7877120425@ybl (payee ANIL KUMAR SAINI) using PhonePe, then submit the UTR / transaction ID and a payment screenshot. The owner verifies every request manually and credits your wallet — never automatically.',
  },
  {
    q: 'How long does a payment approval take?',
    a: 'Most UPI payments are approved within 30–60 minutes during working hours. If a request stays pending longer, open a support ticket with your UTR number.',
  },
  {
    q: 'How is the order price calculated?',
    a: 'Quantity services are priced per 1000 units: total = rate × quantity ÷ 1000. Campaign services such as Instagram Advertising or Reach Campaigns use the amount you enter as the campaign budget. The server recalculates every total before charging your wallet, so the price you see is exactly what you pay.',
  },
  {
    q: 'How fast do orders start?',
    a: 'Most orders begin within minutes of placement. Some services have a start-time note in the description. You can track start count, remains and status from My Orders.',
  },
  {
    q: 'Can I cancel or get a refund?',
    a: 'You can request a cancellation while an order is still pending. Once a provider has started delivery, partial refunds are issued for the undelivered quantity. The owner reviews and processes every refund from the admin panel.',
  },
  {
    q: 'Do you need my password or login details?',
    a: 'Never. We only need the public link to your post, reel, video, channel or profile. Never share passwords, OTPs or two-factor codes with anyone, including us.',
  },
  {
    q: 'Is there an API for resellers?',
    a: 'The owner can connect standard SMM provider APIs from the admin panel to import services and sync prices. Keys are stored encrypted with AES-256-GCM and never exposed in the browser.',
  },
]

export function Faq() {
  const [open, setOpen] = useState(0)
  return (
    <div className="container section">
      <div className="page-head">
        <div>
          <span className="eyebrow">Help centre</span>
          <h1>Frequently asked questions</h1>
          <p>Everything about ordering, payments, delivery and refunds on SAM SMM PANEL.</p>
        </div>
      </div>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="grid" style={{ gap: 12 }}>
          {FAQS.map((item, index) => (
            <div key={item.q} className={`accordion ${open === index ? 'open' : ''}`}>
              <button type="button" className="accordion-head" onClick={() => setOpen(open === index ? -1 : index)}>
                <span>{item.q}</span>
                <Icon name="chevron" size={16} />
              </button>
              <div className="accordion-body">
                <p>{item.a}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="card card-pad-lg">
          <h3>Still need help?</h3>
          <p className="small">
            Our support desk answers tickets inside your dashboard. For payment issues, always include your UTR number.
          </p>
          <Link to="/app/support" className="btn btn-primary btn-block">
            <Icon name="support" size={16} /> Open a support ticket
          </Link>
          <Link to="/contact" className="btn btn-ghost btn-block" style={{ marginTop: 10 }}>
            Contact the owner
          </Link>
          <div className="divider" />
          <div className="kv">
            <span>Support email</span>
            <span>samsaini78771@gmail.com</span>
          </div>
          <div className="kv">
            <span>Payment UPI</span>
            <span>7877120425@ybl</span>
          </div>
          <div className="kv">
            <span>Working hours</span>
            <span>10:00 – 22:00 IST</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Contact() {
  const { settings } = useAuth()
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' })
  const [status, setStatus] = useState({ type: '', text: '' })
  const [busy, setBusy] = useState(false)

  const onSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setStatus({ type: '', text: '' })
    try {
      const data = await api('/contact', { method: 'POST', body: form })
      setStatus({ type: 'success', text: data.message })
      setForm({ name: '', email: '', subject: '', message: '' })
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container section">
      <div className="page-head">
        <div>
          <span className="eyebrow">Get in touch</span>
          <h1>Contact us</h1>
          <p>Questions about pricing, bulk orders or payments? Send a message and the owner will reply.</p>
        </div>
      </div>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card card-pad-lg">
          <form onSubmit={onSubmit}>
            <Alert type={status.type}>{status.text}</Alert>
            <div className="grid grid-2">
              <Field label="Your name" id="cname">
                <input
                  id="cname"
                  className="input"
                  required
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </Field>
              <Field label="Email" id="cemail">
                <input
                  id="cemail"
                  className="input"
                  type="email"
                  required
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Subject" id="csubject">
              <input
                id="csubject"
                className="input"
                value={form.subject}
                onChange={(event) => setForm({ ...form, subject: event.target.value })}
                placeholder="Bulk order, payment issue, API access…"
              />
            </Field>
            <Field label="Message" id="cmessage">
              <textarea
                id="cmessage"
                className="textarea"
                rows={6}
                required
                minLength={10}
                value={form.message}
                onChange={(event) => setForm({ ...form, message: event.target.value })}
                placeholder="Tell us what you need…"
              />
            </Field>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Sending…' : 'Send message'}
            </button>
          </form>
        </div>
        <div className="grid" style={{ gap: 16 }}>
          <div className="card">
            <h3>Direct contact</h3>
            <div className="kv">
              <span>Owner email</span>
              <span>{settings.support_email || 'samsaini78771@gmail.com'}</span>
            </div>
            <div className="kv">
              <span>WhatsApp</span>
              <span>{settings.support_whatsapp || '+91 78771 20425'}</span>
            </div>
            <div className="kv">
              <span>Hours</span>
              <span>{settings.support_hours || '10:00 – 22:00 IST'}</span>
            </div>
            <div className="kv">
              <span>Payee</span>
              <span>{settings.payee_name || 'ANIL KUMAR SAINI'}</span>
            </div>
          </div>
          <div className="card">
            <h3>Payment support</h3>
            <p className="small">
              Paid but wallet not credited? Submit the UTR from Add Funds, then raise a ticket with the same UTR. Never
              send money to any UPI ID other than <strong>{settings.upi_id || '7877120425@ybl'}</strong>.
            </p>
            <Link to="/app/add-funds" className="btn btn-outline btn-block">
              Go to Add Funds
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

function LegalPage({ title, updated, sections }) {
  return (
    <div className="container section">
      <div className="page-head">
        <div>
          <span className="eyebrow">Legal</span>
          <h1>{title}</h1>
          <p>Last updated: {updated}</p>
        </div>
      </div>
      <div className="card card-pad-lg prose">
        {sections.map((section) => (
          <section key={section.h}>
            <h3>{section.h}</h3>
            {section.p.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}

export function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="14 December 2026"
      sections={[
        {
          h: '1. Information we collect',
          p: [
            'When you register we store your name, email address, optional mobile number and a salted scrypt hash of your password. We never store plain-text passwords.',
            'When you place an order we store the public link you submit, the service chosen, quantity and the wallet transaction it produced.',
            'When you submit a UPI payment we store the amount, the UTR reference you provide and the screenshot you upload so the owner can verify it.',
          ],
        },
        {
          h: '2. How we use your data',
          p: [
            'Your data is used only to operate the panel: authenticating you, delivering orders, verifying wallet top-ups, and answering support tickets.',
            'We do not sell, rent or share personal data with advertisers. Order links are shared only with the delivery provider that fulfils the specific order.',
          ],
        },
        {
          h: '3. Payment information',
          p: [
            'Payments are made directly by you through your own UPI application to the UPI ID shown on the Add Funds page. We never ask for your UPI PIN, OTP, card number or bank credentials.',
            'Payment screenshots and UTR numbers are visible only to you and the panel owner.',
          ],
        },
        {
          h: '4. Security',
          p: [
            'Sessions use signed HTTP-only cookies. Provider API keys are encrypted with AES-256-GCM before storage. Access to the Super Admin dashboard is restricted to the single owner email.',
            'Uploads are validated by MIME type and size and served from a restricted directory.',
          ],
        },
        {
          h: '5. Data retention and deletion',
          p: [
            'Order and transaction records are retained for accounting purposes. You may request deletion of your account by opening a support ticket; records required for financial reconciliation may be retained.',
          ],
        },
        {
          h: '6. Contact',
          p: ['For any privacy question, email samsaini78771@gmail.com or open a support ticket inside the panel.'],
        },
      ]}
    />
  )
}

export function Terms() {
  return (
    <LegalPage
      title="Terms & Conditions"
      updated="14 December 2026"
      sections={[
        {
          h: '1. Service description',
          p: [
            'SAM SMM PANEL is an SMM reseller panel that provides promotional services for social media content and profiles on Instagram, Facebook, YouTube and Telegram.',
            'All services are promotional in nature. We do not guarantee sales, revenue, follower retention or any specific business outcome.',
          ],
        },
        {
          h: '2. Account responsibilities',
          p: [
            'You are responsible for keeping your password confidential and for all activity under your account. One account per person; sharing or reselling panel access is not allowed.',
            'You must be at least 18 years old, or use the panel under supervision of a parent or guardian.',
          ],
        },
        {
          h: '3. Orders and pricing',
          p: [
            'Prices are shown in INR. Quantity services are billed per 1000 units; campaign services are billed as the budget you enter. The server recalculates every order total before charging your wallet.',
            'Once an order is submitted to a delivery provider it cannot always be modified. Cancellations are possible only while an order is still pending.',
          ],
        },
        {
          h: '4. Wallet and UPI payments',
          p: [
            'Wallet funds are added only after the owner manually verifies your UPI payment against the UTR and screenshot you submit. Uploading a screenshot never credits your wallet automatically.',
            'Wallet balances are non-transferable and cannot be withdrawn as cash. Unused balance stays available for future orders.',
          ],
        },
        {
          h: '5. Prohibited use',
          p: [
            'You may not use the panel for content that is illegal, hateful, harassing, sexually exploitative, or that violates the terms of the platform where the promotion runs.',
            'You may not submit links you do not own or administer, and you may not attempt to bypass panel security, pricing or the owner-only admin controls.',
          ],
        },
        {
          h: '6. Refunds',
          p: [
            'If an order cannot be delivered, the undelivered portion is refunded to your wallet after owner review. Refunds are issued to the wallet, not to the original UPI source, unless the owner agrees otherwise.',
          ],
        },
        {
          h: '7. Limitation of liability',
          p: [
            'The panel is provided on an as-is basis. To the maximum extent permitted by law, our liability for any claim is limited to the amount you paid for the affected order.',
          ],
        },
        {
          h: '8. Changes',
          p: [
            'We may update these terms as the panel evolves. Continued use after an update means you accept the revised terms.',
          ],
        },
      ]}
    />
  )
}
