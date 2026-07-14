import AppRouter from './routes/AppRouter.jsx'
import { AccountProvider } from './features/auth/AccountContext.jsx'

export default function App() {
  return (
    <AccountProvider>
      <AppRouter />
    </AccountProvider>
  )
}
