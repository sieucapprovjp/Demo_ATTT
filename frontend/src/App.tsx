import { Sidebar } from './components/layout/Sidebar'
import { useBackendHealth } from './hooks/useBackendHealth'
import { useHashRoute, type SectionId } from './lib/navigation'
import { AttackPage } from './pages/AttackPage'
import { DashboardPage } from './pages/DashboardPage'
import { PaymentPage } from './pages/PaymentPage'
import { SecurityCenterPage } from './pages/SecurityCenterPage'
import { TransactionsPage } from './pages/TransactionsPage'

function renderSection(section: SectionId) {
  switch (section) {
    case 'payment':
      return <PaymentPage />
    case 'attack':
      return <AttackPage />
    case 'security':
      return <SecurityCenterPage />
    case 'transactions':
      return <TransactionsPage />
    case 'dashboard':
    default:
      return <DashboardPage />
  }
}

export default function App() {
  const [section, navigate] = useHashRoute()
  const { state, recheck } = useBackendHealth()

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-foreground"
        href="#main-content"
      >
        Bỏ qua điều hướng
      </a>

      <Sidebar active={section} connection={state} onNavigate={navigate} onRecheck={recheck} />

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8" id="main-content">
          {renderSection(section)}
        </main>

        <footer className="border-t border-border px-5 py-5 sm:px-8">
          <p className="mx-auto max-w-6xl text-[11px] leading-relaxed text-muted">
            Payment Security Lab · mô phỏng giáo dục, không phải hệ thống thanh toán thật. Không có
            thông tin thẻ, tài khoản ngân hàng hay dữ liệu tài chính cá nhân. Không dùng cho môi
            trường production.
          </p>
        </footer>
      </div>
    </div>
  )
}
