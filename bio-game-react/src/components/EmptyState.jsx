import { Link } from 'react-router-dom'
import { Sprout, ArrowLeft } from 'lucide-react'

// 通用空状态 / 占位组件：用于尚未上线的页面与“暂无数据”场景
export default function EmptyState({ icon, title, message, stage }) {
  return (
    <div className="page">
      <div className="card empty-state">
        <div className="empty-icon">{icon || <Sprout size={40} />}</div>
        <h2>{title}</h2>
        {message && <p>{message}</p>}
        {stage && <span className="stage-pill">{stage}</span>}
        <Link to="/" className="btn btn-ghost">
          <ArrowLeft size={18} /> 返回首页
        </Link>
      </div>
    </div>
  )
}
