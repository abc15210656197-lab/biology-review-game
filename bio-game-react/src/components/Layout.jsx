import { Link, Outlet } from 'react-router-dom'
import { Dna } from 'lucide-react'

// 全站外壳：顶栏 + 内容区 + 页脚
export default function Layout() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <Link to="/" className="brand">
          <span className="brand-mark"><Dna size={22} /></span>
          <span className="brand-name">生命闯关</span>
        </Link>
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="app-footer">
        未登录可本机练习;微信授权后可同步学习进度,不填写姓名、班级、学号或手机号
      </footer>
    </div>
  )
}
