import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.tsx'
import { LoadingState } from './components/QueryStates.tsx'
import CustomerDetailPage from './pages/CustomerDetailPage.tsx'
import CustomersPage from './pages/CustomersPage.tsx'
import InvoiceDetailPage from './pages/InvoiceDetailPage.tsx'
import InvoicesPage from './pages/InvoicesPage.tsx'
import LoadProfilePage from './pages/LoadProfilePage.tsx'
import MessageDetailPage from './pages/MessageDetailPage.tsx'
import MessagesPage from './pages/MessagesPage.tsx'
import NotFoundPage from './pages/NotFoundPage.tsx'
import OverviewPage from './pages/OverviewPage.tsx'
import TariffAdvisorPage from './pages/TariffAdvisorPage.tsx'

// Recharts is most of the bundle; pages without charts should not wait for it.
const ConsumptionChartPage = lazy(() => import('./pages/ConsumptionChartPage.tsx'))
const LiveMeterPage = lazy(() => import('./pages/LiveMeterPage.tsx'))
const Co2Page = lazy(() => import('./pages/Co2Page.tsx'))

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<OverviewPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="customers/:id/invoices" element={<InvoicesPage />} />
        <Route path="customers/:id/tariff-advice" element={<TariffAdvisorPage />} />
        <Route path="invoices/:id" element={<InvoiceDetailPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="messages/:id" element={<MessageDetailPage />} />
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
  )
}
