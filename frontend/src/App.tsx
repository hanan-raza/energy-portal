import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.tsx'
import SignInGate, { StaffOnly } from './components/SignInGate.tsx'
import { LoadingState } from './components/QueryStates.tsx'
import { customerHome, useUser } from './features/auth/user.ts'
import CustomerDetailPage from './pages/CustomerDetailPage.tsx'
import CustomersPage from './pages/CustomersPage.tsx'
import InvoiceDetailPage from './pages/InvoiceDetailPage.tsx'
import InvoicesPage from './pages/InvoicesPage.tsx'
import LoadProfilePage from './pages/LoadProfilePage.tsx'
import MessageDetailPage from './pages/MessageDetailPage.tsx'
import MessagesPage from './pages/MessagesPage.tsx'
import NoAccountPage from './pages/NoAccountPage.tsx'
import NotFoundPage from './pages/NotFoundPage.tsx'
import OverviewPage from './pages/OverviewPage.tsx'
import TariffAdvisorPage from './pages/TariffAdvisorPage.tsx'

// Recharts is most of the bundle; pages without charts should not wait for it.
const ConsumptionChartPage = lazy(() => import('./pages/ConsumptionChartPage.tsx'))
const LiveMeterPage = lazy(() => import('./pages/LiveMeterPage.tsx'))
const Co2Page = lazy(() => import('./pages/Co2Page.tsx'))

export default function App() {
  return (
    <SignInGate>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="no-account" element={<NoAccountPage />} />
          <Route
            path="customers"
            element={
              <StaffOnly>
                <CustomersPage />
              </StaffOnly>
            }
          />
          <Route path="customers/:id" element={<CustomerDetailPage />} />
          <Route path="customers/:id/invoices" element={<InvoicesPage />} />
          <Route path="customers/:id/tariff-advice" element={<TariffAdvisorPage />} />
          <Route path="invoices/:id" element={<InvoiceDetailPage />} />
          <Route
            path="messages"
            element={
              <StaffOnly>
                <MessagesPage />
              </StaffOnly>
            }
          />
          <Route
            path="messages/:id"
            element={
              <StaffOnly>
                <MessageDetailPage />
              </StaffOnly>
            }
          />
          <Route
            path="live"
            element={
              <Suspense fallback={<LoadingState label="Loading chart…" shape="chart" />}>
                <LiveMeterPage />
              </Suspense>
            }
          />
          <Route
            path="market-locations/:maLoId/consumption"
            element={
              <Suspense fallback={<LoadingState label="Loading chart…" shape="chart" />}>
                <ConsumptionChartPage />
              </Suspense>
            }
          />
          <Route path="market-locations/:maLoId/load-profile" element={<LoadProfilePage />} />
          <Route
            path="market-locations/:maLoId/co2"
            element={
              <Suspense fallback={<LoadingState label="Loading chart…" shape="chart" />}>
                <Co2Page />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </SignInGate>
  )
}

// Staff start on the overview; a customer's start page is their own account.
function Home() {
  const user = useUser()
  return user.role === 'staff' ? <OverviewPage /> : <Navigate to={customerHome(user)} replace />
}
