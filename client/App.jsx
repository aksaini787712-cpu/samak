import { Navigate, Route, Routes } from 'react-router-dom'
import {
  AdminLayout,
  DashboardLayout,
  RequireAdmin,
  RequireAuth,
  SiteLayout,
} from './components/Layout.jsx'
import { ToastProvider } from './components/ui.jsx'
import Home from './pages/Home.jsx'
import Services from './pages/Services.jsx'
import { ForgotPassword, Login, Register } from './pages/Auth.jsx'
import { Contact, Faq, Privacy, Terms } from './pages/Info.jsx'
import Dashboard from './pages/Dashboard.jsx'
import NewOrder from './pages/NewOrder.jsx'
import Orders from './pages/Orders.jsx'
import { AddFunds, Payments, Transactions } from './pages/Wallet.jsx'
import Support from './pages/Support.jsx'
import Profile from './pages/Profile.jsx'
import AdminOverview from './pages/admin/Overview.jsx'
import AdminOrders from './pages/admin/Orders.jsx'
import AdminPayments from './pages/admin/Payments.jsx'
import AdminUsers from './pages/admin/Users.jsx'
import AdminServices from './pages/admin/Services.jsx'
import AdminProviders from './pages/admin/Providers.jsx'
import AdminRefunds from './pages/admin/Refunds.jsx'
import AdminSupport from './pages/admin/Support.jsx'
import AdminSettings from './pages/admin/Settings.jsx'

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<SiteLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/services" element={<Services />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
        </Route>

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        <Route element={<RequireAuth />}>
          <Route path="/app" element={<DashboardLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="new-order" element={<NewOrder />} />
            <Route path="orders" element={<Orders />} />
            <Route path="add-funds" element={<AddFunds />} />
            <Route path="payments" element={<Payments />} />
            <Route path="transactions" element={<Transactions />} />
            <Route path="support" element={<Support />} />
            <Route path="profile" element={<Profile />} />
          </Route>
        </Route>

        <Route element={<RequireAdmin />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverview />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="services" element={<AdminServices />} />
            <Route path="providers" element={<AdminProviders />} />
            <Route path="refunds" element={<AdminRefunds />} />
            <Route path="support" element={<AdminSupport />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>
        </Route>

        {/* Friendly short paths so the pages listed in the brief work directly.
            Signed-out visitors are handled by RequireAuth, which redirects to /login. */}
        <Route path="/dashboard" element={<Navigate to="/app" replace />} />
        <Route path="/new-order" element={<Navigate to="/app/new-order" replace />} />
        <Route path="/orders" element={<Navigate to="/app/orders" replace />} />
        <Route path="/add-funds" element={<Navigate to="/app/add-funds" replace />} />
        <Route path="/payments" element={<Navigate to="/app/payments" replace />} />
        <Route path="/transactions" element={<Navigate to="/app/transactions" replace />} />
        <Route path="/support" element={<Navigate to="/app/support" replace />} />
        <Route path="/profile" element={<Navigate to="/app/profile" replace />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ToastProvider>
  )
}
