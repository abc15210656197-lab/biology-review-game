import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { achievements } from '../data/index.js'
import { getUnlockedAchievements } from '../utils/storage.js'
import { evaluateAchievements } from '../utils/achievements.js'
import BadgeCard from '../components/BadgeCard.jsx'

export default function AchievementPage() {
  // 已存的解锁 ∪ 当前可由数据推出的解锁
  const unlocked = new Set([...getUnlockedAchievements(), ...evaluateAchievements({})])
  const count = achievements.filter((a) => unlocked.has(a.id)).length

  return (
    <div className="page">
      <div className="page-head">
        <Link to="/" className="back-link"><ArrowLeft size={18} /> 首页</Link>
        <h1 className="page-title">成就徽章</h1>
        <p className="muted">已解锁 {count} / {achievements.length} 枚。闯关、连击、满分都会点亮新徽章。</p>
      </div>

      <div className="badge-grid">
        {achievements.map((a) => (
          <BadgeCard key={a.id} achievement={a} unlocked={unlocked.has(a.id)} />
        ))}
      </div>
    </div>
  )
}
