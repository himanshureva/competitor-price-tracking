import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AlertsPage } from './pages/AlertsPage'
import { CoveragePage } from './pages/CoveragePage'
import { GapsPage } from './pages/GapsPage'
import { MatchReviewPage } from './pages/MatchReviewPage'
import { ProductDetailPage } from './pages/ProductDetailPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<CoveragePage />} />
          <Route path="gaps" element={<GapsPage />} />
          <Route path="products/:productId" element={<ProductDetailPage />} />
          <Route path="matches" element={<MatchReviewPage />} />
          <Route path="alerts" element={<AlertsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
