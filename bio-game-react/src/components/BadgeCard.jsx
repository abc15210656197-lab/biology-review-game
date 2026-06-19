import { Lock } from 'lucide-react'
import { iconFor } from '../utils/icons.js'

export default function BadgeCard({ achievement, unlocked }) {
  const Icon = iconFor(achievement.icon)
  return (
    <div className={`badge-card card ${unlocked ? 'unlocked' : 'locked'}`}>
      <span className="badge-icon">{unlocked ? <Icon size={28} /> : <Lock size={24} />}</span>
      <span className="badge-title">{achievement.title}</span>
      <span className="badge-desc">{achievement.description}</span>
    </div>
  )
}
