import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Play, Map, NotebookPen, Medal, RefreshCw, BookOpen, ShieldCheck } from 'lucide-react'
import { getProgress } from '../utils/storage.js'
import { getTitle } from '../utils/score.js'
import { HOME_QUEST } from '../constants/questConfig.js'
import SaveResetPanel from '../components/SaveResetPanel.jsx'
import AuthPanel from '../components/AuthPanel.jsx'

const ENTRIES = [
  { to: '/chapters', icon: <Map size={22} />, label: '章节选择', desc: '挑选闯关地图' },
  { to: '/review', icon: <RefreshCw size={22} />, label: '复习模式', desc: '按知识点刷题' },
  { to: '/wrong-book', icon: <NotebookPen size={22} />, label: '错题回顾', desc: '攻克易错点' },
  { to: '/achievements', icon: <Medal size={22} />, label: '成就徽章', desc: '收集你的勋章' },
  { to: '/teacher-guide', icon: <BookOpen size={22} />, label: '教师维护', desc: '题库与发布说明' },
]

export default function HomePage() {
  const [resetTick, setResetTick] = useState(0)
  const [heroImage, setHeroImage] = useState(HOME_QUEST.image)
  const progress = useMemo(() => getProgress(), [resetTick])
  const hasData = progress.totalAnswered > 0
  const accuracy = hasData ? progress.totalCorrect / progress.totalAnswered : 0

  return (
    <div className="page home">
      <section className="hero card">
        <div className="hero-text">
          <span className="hero-kicker">{HOME_QUEST.eyebrow} · 人教版必修一</span>
          <h1>{HOME_QUEST.title}</h1>
          <p className="hero-sub">{HOME_QUEST.subtitle}</p>
          <div className="hero-mission-strip" aria-label="任务规则">
            <span><ShieldCheck size={16} /> 微信授权同步</span>
            <span>7 个任务关卡</span>
            <span>未登录本机存档</span>
          </div>
          <Link to="/chapters" className="btn btn-primary hero-cta">
            <Play size={20} /> 开始挑战
          </Link>
        </div>
        <div className="hero-art quest-visual" aria-hidden="true">
          <img
            src={heroImage}
            alt=""
            onError={() => setHeroImage(HOME_QUEST.fallbackImage)}
          />
        </div>
      </section>

      <section className="entry-grid">
        {ENTRIES.map((e) => (
          <Link key={e.to} to={e.to} className="entry-card card">
            <span className="entry-icon">{e.icon}</span>
            <span className="entry-label">{e.label}</span>
            <span className="entry-desc">{e.desc}</span>
          </Link>
        ))}
      </section>

      <AuthPanel onDataChanged={() => setResetTick((tick) => tick + 1)} />

      <section className="progress-summary card">
        <h2>本机学习进度</h2>
        {hasData ? (
          <>
            <div className="home-stats">
              <div className="home-stat">
                <span className="home-stat-num">{progress.totalAnswered}</span>
                <span className="home-stat-label">累计答题</span>
              </div>
              <div className="home-stat">
                <span className="home-stat-num">{Math.round(accuracy * 100)}%</span>
                <span className="home-stat-label">总正确率</span>
              </div>
              <div className="home-stat">
                <span className="home-stat-num">{progress.completedChapters.length}</span>
                <span className="home-stat-label">通关地图</span>
              </div>
              <div className="home-stat">
                <span className="home-stat-num">{getTitle(accuracy)}</span>
                <span className="home-stat-label">当前称号</span>
              </div>
            </div>
            <p className="muted home-privacy">未登录时只保存在本机浏览器;微信授权后可手动同步到云端。</p>
          </>
        ) : (
          <p className="muted">
            完成首次闯关后，这里会显示你的累计答题、正确率和称号。未登录时只保存在本机浏览器。
          </p>
        )}
        <SaveResetPanel onReset={() => setResetTick((tick) => tick + 1)} />
      </section>
    </div>
  )
}
