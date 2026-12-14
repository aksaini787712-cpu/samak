import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { PLATFORMS, inr, rateLabel } from '../lib/format.js'
import { Icon, PlatformIcon } from '../components/Icons.jsx'
import { Spinner } from '../components/ui.jsx'

const FEATURES = [
  {
    icon: 'zap',
    title: 'Instant Delivery Start',
    text: 'Orders are pushed to our delivery network within minutes of placement — no manual waiting.',
  },
  {
    icon: 'wallet',
    title: 'UPI Wallet Top-up',
    text: 'Pay with PhonePe UPI, submit your UTR and get credited after owner verification. 100% traceable.',
  },
  {
    icon: 'shield',
    title: 'Policy-Safe Promotion',
    text: 'Only legitimate promotional services that respect platform guidelines. No bots, no fake logins.',
  },
  {
    icon: 'support',
    title: 'Real Human Support',
    text: 'Ticket-based support inside your dashboard with replies from the panel owner himself.',
  },
  {
    icon: 'zap',
    title: 'Provider API Ready',
    text: 'Owner can connect any standard SMM provider API to import services and sync prices automatically.',
  },
  {
    icon: 'chart',
    title: 'Live Order Tracking',
    text: 'Track start count, remains and status for every order from a single clean dashboard.',
  },
]

const STEPS = [
  { title: 'Create your account', text: 'Register in seconds with your email — no approval queue, no hidden charges.' },
  { title: 'Add funds with UPI', text: 'Scan the PhonePe QR, pay, then submit the UTR and screenshot for owner approval.' },
  { title: 'Place your order', text: 'Pick a service, paste your link, choose quantity and watch the delivery progress.' },
]

export default function Home() {
  const { settings, user } = useAuth()
  const [services, setServices] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api('/settings')
      .then((data) => {
        if (!active) return
        setStats(data.stats)
      })
      .catch(() => {})
    api('/services')
      .then((data) => {
        if (!active) return
        setServices(data.services || [])
      })
      .catch(() => {})
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  const featured = services.filter((service) => service.type === 'quantity').slice(0, 6)

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">
              <Icon name="spark" size={13} /> India&apos;s premium SMM reseller panel
            </span>
            <h1>
              Grow Your Social Media <span className="gradient-text">With SAM.</span>
            </h1>
            <p className="lead">
              {settings.tagline || 'Grow Your Social Media With SAM.'} Buy Instagram, Facebook, YouTube and Telegram
              promotion at reseller rates, pay securely with UPI and track every order in real time.
            </p>
            <div className="hero-cta">
              <Link to={user ? '/app/new-order' : '/register'} className="btn btn-primary">
                <Icon name="cart" size={17} />
                {user ? 'Place a New Order' : 'Start Growing Now'}
              </Link>
              <Link to="/services" className="btn btn-outline">
                Explore Services
                <Icon name="chevron" size={15} />
              </Link>
            </div>
            <div className="platform-pills">
              {PLATFORMS.map((platform) => (
                <Link key={platform.id} to={`/services?platform=${platform.id}`} className="pill">
                  <span className="pill-dot" style={{ background: platform.color }} />
                  {platform.name}
                </Link>
              ))}
            </div>
            <div className="hero-stats">
              <div className="hero-stat">
                <strong>{stats?.services ?? services.length ?? '—'}</strong>
                <span>Live services</span>
              </div>
              <div className="hero-stat">
                <strong>{stats ? `${stats.users}+` : '—'}</strong>
                <span>Panel members</span>
              </div>
              <div className="hero-stat">
                <strong>{stats ? stats.completed_orders : '—'}</strong>
                <span>Orders completed</span>
              </div>
              <div className="hero-stat">
                <strong>24×7</strong>
                <span>Ticket support</span>
              </div>
            </div>
          </div>
          <div className="card card-pad-lg">
            <div className="card-title">
              <h3>Today&apos;s panel snapshot</h3>
              <span className="badge badge-success">Live</span>
            </div>
            <div className="grid" style={{ gap: 12 }}>
              {PLATFORMS.map((platform) => {
                const count = services.filter((service) => service.platform === platform.id).length
                const cheapest = services
                  .filter((service) => service.platform === platform.id && service.type === 'quantity')
                  .sort((a, b) => a.rate_paise - b.rate_paise)[0]
                return (
                  <div
                    key={platform.id}
                    className="inline"
                    style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px dashed rgba(168,130,255,.14)' }}
                  >
                    <span className="inline" style={{ gap: 10 }}>
                      <span
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 10,
                          display: 'grid',
                          placeItems: 'center',
                          background: `${platform.color}22`,
                          color: platform.color,
                        }}
                      >
                        <PlatformIcon platform={platform.id} size={16} />
                      </span>
                      <span>
                        <strong style={{ display: 'block', fontSize: '.9rem' }}>{platform.name}</strong>
                        <span className="small muted">{count} services</span>
                      </span>
                    </span>
                    <span className="small" style={{ textAlign: 'right' }}>
                      {cheapest ? (
                        <>
                          <span className="muted">from</span>
                          <strong style={{ display: 'block', color: '#e9dcff' }}>{rateLabel(cheapest)}</strong>
                        </>
                      ) : (
                        <span className="muted">coming soon</span>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
            <Link to="/services" className="btn btn-primary btn-block" style={{ marginTop: 18 }}>
              View full price list
            </Link>
            <p className="small muted center" style={{ margin: '12px 0 0' }}>
              Wallet top-up via {settings.payment_app || 'PhonePe'} UPI · {settings.upi_id || '7877120425@ybl'}
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="center" style={{ marginBottom: 34 }}>
            <span className="eyebrow">Why SAM SMM PANEL</span>
            <h2>Everything a reseller needs, in one panel</h2>
            <p style={{ maxWidth: 620, margin: '0 auto' }}>
              Built for agencies, creators and resellers who want fast delivery, transparent pricing and a panel that
              actually works on mobile.
            </p>
          </div>
          <div className="grid grid-3">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="card card-hover">
                <span
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    display: 'grid',
                    placeItems: 'center',
                    background: 'rgba(168,85,247,.16)',
                    color: '#d8b4fe',
                    marginBottom: 14,
                  }}
                >
                  <Icon name={feature.icon} size={19} />
                </span>
                <h3>{feature.title}</h3>
                <p className="small" style={{ margin: 0 }}>
                  {feature.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: 'rgba(18,12,34,.45)' }}>
        <div className="container">
          <div className="card-head">
            <div>
              <span className="eyebrow">Popular services</span>
              <h2 style={{ margin: 0 }}>Best-selling promotions</h2>
            </div>
            <Link to="/services" className="btn btn-outline btn-sm">
              See all services
            </Link>
          </div>
          {loading ? (
            <Spinner label="Loading live price list…" />
          ) : (
            <div className="grid grid-3">
              {featured.map((service) => (
                <div key={service.id} className="card card-hover">
                  <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                    <span className="badge badge-purple">#{service.id}</span>
                    <span className="small muted" style={{ textTransform: 'capitalize' }}>
                      {service.platform}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '1rem', marginBottom: 8 }}>{service.name}</h3>
                  <p className="small" style={{ minHeight: 40 }}>
                    {service.description}
                  </p>
                  <div className="kv">
                    <span>Rate</span>
                    <span>{rateLabel(service)}</span>
                  </div>
                  <div className="kv">
                    <span>Min / Max</span>
                    <span>
                      {service.min_qty.toLocaleString('en-IN')} / {service.max_qty.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <Link
                    to={user ? `/app/new-order?service=${service.id}` : '/register'}
                    className="btn btn-primary btn-block"
                    style={{ marginTop: 14 }}
                  >
                    Order now
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="center" style={{ marginBottom: 30 }}>
            <span className="eyebrow">How it works</span>
            <h2>Three steps to your first order</h2>
          </div>
          <div className="grid grid-3">
            {STEPS.map((step, index) => (
              <div key={step.title} className="step-card">
                <div className="step-num">{index + 1}</div>
                <h3>{step.title}</h3>
                <p className="small" style={{ margin: 0 }}>
                  {step.text}
                </p>
              </div>
            ))}
          </div>
          <div className="card card-pad-lg" style={{ marginTop: 26, textAlign: 'center' }}>
            <h2 style={{ marginBottom: 8 }}>Ready to grow with SAM?</h2>
            <p style={{ maxWidth: 540, margin: '0 auto 20px' }}>
              Create your free panel account, add funds with UPI and launch your first campaign in under five minutes.
            </p>
            <div className="btn-row" style={{ justifyContent: 'center' }}>
              <Link to={user ? '/app/new-order' : '/register'} className="btn btn-primary">
                {user ? 'New order' : 'Create free account'}
              </Link>
              <Link to="/contact" className="btn btn-ghost">
                Talk to us
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
