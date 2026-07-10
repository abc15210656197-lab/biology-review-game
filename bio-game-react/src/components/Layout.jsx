import { Link, Outlet } from 'react-router-dom'
import { Sprout } from 'lucide-react'

// 全站外壳：顶栏 + 内容区 + 隐私页脚
export default function Layout() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <Link to="/" className="brand">
          <span className="brand-mark"><Sprout size={22} /></span>
          <span className="brand-name">生命闯关</span>
        </Link>
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="app-footer">
        本游戏不收集任何个人信息 · 学习数据仅保存在本机浏览器
      </footer>
    </div>
  )
}
