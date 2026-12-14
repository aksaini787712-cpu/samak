import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { inr } from '../lib/format.js'
import { Icon } from './Icons.jsx'
import { Spinner } from './ui.jsx'

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Services' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
]

export function Brand({ compact = false }) {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark">S</span>
      <span>
        SAM SMM PANEL
        {!compact ? <small>Grow with SAM</small> : null}
      </span>
    </Link>
  )
}

function Navbar() {
  const { user, isAdmin, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  const onLogout = async () => {
    await logout()
    navigate('/')
  }

  return (
    <header className="nav">
      <div className="container">
        <div className="nav-inner">
          <Brand />
          <nav className="nav-links">
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.to === '/'}>
                {link.label}
              </NavLink>
            ))}
            {user ? (
              <NavLink to={isAdmin ? '/admin' : '/app'}>{isAdmin ? 'Admin Panel' : 'Dashboard'}</NavLink>
            ) : null}
          </nav>
          <div className="nav-actions">
            {user ? (
              <>
                {!isAdmin ? (
                  <Link to="/app/add-funds" className="btn btn-ghost btn-sm hide-sm">
                    <Icon name="wallet" size={15} />
                    {inr(user.balance_paise)}
                  </Link>
                ) : null}
                <button type="button" className="btn btn-outline btn-sm hide-sm" onClick={onLogout}>
                  <Icon name="logout" size={15} />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm hide-sm">
                  Login
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Get Started
                </Link>
              </>
            )}
            <button type="button" className="nav-toggle" onClick={() => setOpen((value) => !value)} aria-label="Menu">
              <Icon name={open ? 'close' : 'menu'} size={18} />
            </button>
          </div>
        </div>
        <div className={`nav-mobile ${open ? 'open' : ''}`}>
          {NAV_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.to === '/'}>
              {link.label}
            </NavLink>
          ))}
          {user ? (
            <>
              <NavLink to={isAdmin ? '/admin' : '/app'}>{isAdmin ? 'Admin Panel' : 'Dashboard'}</NavLink>
              <NavLink to="/app/orders">My Orders</NavLink>
              <NavLink to="/app/add-funds">Add Funds</NavLink>
              <NavLink to="/app/support">Support</NavLink>
              <button type="button" className="btn btn-outline btn-block" style={{ marginTop: 8 }} onClick={onLogout}>
                Logout
              </button>
            </>
          ) : (
            <div className="btn-row" style={{ marginTop: 8 }}>
              <Link to="/login" className="btn btn-ghost">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary">
                Create Account
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

function Footer() {
  const { settings } = useAuth()
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Brand />
            <p className="small" style={{ marginTop: 14, maxWidth: 320 }}>
              {settings.tagline || 'Grow Your Social Media With SAM.'} Premium SMM reseller panel for Instagram,
              Facebook, YouTube and Telegram promotion with instant ordering and UPI wallet top-ups.
            </p>
            <div className="pill" style={{ marginTop: 8 }}>
              <span className="pill-dot" style={{ background: '#34d399' }} />
              All systems operational
            </div>
          </div>
          <div>
            <h4>Services</h4>
            <ul>
              <li>
                <Link to="/services?platform=instagram">Instagram Promotion</Link>
              </li>
              <li>
                <Link to="/services?platform=facebook">Facebook Promotion</Link>
              </li>
              <li>
                <Link to="/services?platform=youtube">YouTube Promotion</Link>
              </li>
              <li>
                <Link to="/services?platform=telegram">Telegram Promotion</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Panel</h4>
            <ul>
              <li>
                <Link to="/app">Dashboard</Link>
              </li>
              <li>
                <Link to="/app/new-order">New Order</Link>
              </li>
              <li>
                <Link to="/app/add-funds">Add Funds</Link>
              </li>
              <li>
                <Link to="/app/support">Support Tickets</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Company</h4>
            <ul>
              <li>
                <Link to="/faq">FAQ</Link>
              </li>
              <li>
                <Link to="/contact">Contact Us</Link>
              </li>
              <li>
                <Link to="/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link to="/terms">Terms &amp; Conditions</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} SAM SMM PANEL. All rights reserved.</span>
          <span>
            Payments via UPI ({settings.payment_app || 'PhonePe'}) · {settings.support_email || 'support@samsmmpanel.com'}
          </span>
        </div>
      </div>
    </footer>
  )
}

export function SiteLayout() {
  return (
    <>
      <Navbar />
      <main>
        <Outlet />
      </main>
      <Footer />
    </>
  )
}

const USER_LINKS = [
  { to: '/app', label: 'Dashboard', icon: 'grid', end: true },
  { to: '/app/new-order', label: 'New Order', icon: 'cart' },
  { to: '/app/orders', label: 'My Orders', icon: 'layers' },
  { to: '/app/add-funds', label: 'Add Funds', icon: 'wallet' },
  { to: '/app/payments', label: 'Payment History', icon: 'card' },
  { to: '/app/transactions', label: 'Transactions', icon: 'trend' },
  { to: '/app/support', label: 'Support Tickets', icon: 'support' },
  { to: '/app/profile', label: 'My Profile', icon: 'user' },
]

const ADMIN_LINKS = [
  { to: '/admin', label: 'Overview', icon: 'chart', end: true },
  { to: '/admin/orders', label: 'Orders', icon: 'layers' },
  { to: '/admin/payments', label: 'Payments', icon: 'card' },
  { to: '/admin/users', label: 'Users', icon: 'users' },
  { to: '/admin/services', label: 'Services', icon: 'grid' },
  { to: '/admin/providers', label: 'API Providers', icon: 'zap' },
  { to: '/admin/refunds', label: 'Refunds', icon: 'refresh' },
  { to: '/admin/support', label: 'Support', icon: 'support' },
  { to: '/admin/settings', label: 'Settings', icon: 'settings' },
]

function SidebarShell({ links, foot, children }) {
  return (
    <div className="container">
      <div className="shell">
        <aside className="sidebar">
          <div className="side-label">Navigation</div>
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
            >
              <Icon name={link.icon} size={17} />
              {link.label}
            </NavLink>
          ))}
          <div className="side-foot">{foot}</div>
        </aside>
        <div>{children}</div>
      </div>
    </div>
  )
}

export function DashboardLayout() {
  const { user, isAdmin } = useAuth()
  return (
    <SidebarShell
      links={USER_LINKS}
      foot={
        <>
          <div style={{ marginBottom: 6 }}>Wallet balance</div>
          <strong style={{ color: '#e9dcff', fontSize: '1rem' }}>{inr(user?.balance_paise)}</strong>
          {isAdmin ? (
            <div style={{ marginTop: 12 }}>
              <Link to="/admin" className="btn btn-outline btn-sm btn-block">
                Open Admin Panel
              </Link>
            </div>
          ) : null}
        </>
      }
    >
      <Outlet />
    </SidebarShell>
  )
}

export function AdminLayout() {
  const { user } = useAuth()
  return (
    <SidebarShell
      links={ADMIN_LINKS}
      foot={
        <>
          <div>Signed in as owner</div>
          <strong style={{ color: '#e9dcff', wordBreak: 'break-all' }}>{user?.email}</strong>
          <div style={{ marginTop: 12 }}>
            <Link to="/app" className="btn btn-ghost btn-sm btn-block">
              User Dashboard
            </Link>
          </div>
        </>
      }
    >
      <Outlet />
    </SidebarShell>
  )
}

export function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner label="Checking your session…" />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  return <Outlet />
}

export function RequireAdmin() {
  const { user, isAdmin, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner label="Checking your session…" />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!isAdmin) {
    return (
      <div className="container section">
        <div className="card card-pad-lg center">
          <h2>Admin access only</h2>
          <p>The Super Admin dashboard is reserved for the panel owner account.</p>
          <Link to="/app" className="btn btn-primary">
            Go to my dashboard
          </Link>
        </div>
      </div>
    )
  }
  return <Outlet />
}
