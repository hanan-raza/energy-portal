import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.tsx'
import CustomerDetailPage from './pages/CustomerDetailPage.tsx'
import CustomersPage from './pages/CustomersPage.tsx'
import NotFoundPage from './pages/NotFoundPage.tsx'
import OverviewPage from './pages/OverviewPage.tsx'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<OverviewPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
