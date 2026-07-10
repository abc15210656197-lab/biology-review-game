import { HashRouter, Route, Routes } from 'react-router-dom'
import DnaReviewGame from '../pages/DnaReviewGame.jsx'

// 当前应用入口完全采用 Claude Design 的 DNA 单屏 UI。
// 旧页面文件保留在仓库中作为历史,但不再进入当前路由。
export default function AppRouter() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="*" element={<DnaReviewGame />} />
      </Routes>
    </HashRouter>
  )
}
