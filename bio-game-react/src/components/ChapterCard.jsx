import { Link } from 'react-router-dom'
import { Star, Lock, CheckCircle2 } from 'lucide-react'
import { iconFor } from '../utils/icons.js'
import { getLevelHighScore } from '../utils/storage.js'
import { levelQuestionCount } from '../data/index.js'
import { getChapterQuest, getLevelMission } from '../constants/questConfig.js'

export default function ChapterCard({ chapter }) {
  const Icon = iconFor(chapter.coverIcon)
  const doneCount = chapter.levels.filter((l) => getLevelHighScore(l.id)).length
  const quest = getChapterQuest(chapter.id)

  return (
    <div className={`chapter-card card quest-${quest.accent}`}>
      <div className="chapter-cover" aria-hidden="true">
        <img src={quest.image} alt="" />
        <span className="chapter-codename">{quest.codename}</span>
      </div>
      <div className="chapter-head">
        <span className="chapter-icon"><Icon size={26} /></span>
        <div className="chapter-meta">
          <span className="quest-zone">{quest.zoneName}</span>
          <h2>{chapter.title}</h2>
          <p className="muted">{quest.briefing}</p>
          <span className="chapter-progress">
            进度 {doneCount} / {chapter.levels.length} 关
          </span>
        </div>
      </div>

      <div className="level-list">
        {chapter.levels.map((lv, i) => {
          const hs = getLevelHighScore(lv.id)
          const count = levelQuestionCount(lv.id)
          const playable = count > 0
          const Wrapper = playable ? Link : 'div'
          const props = playable ? { to: `/quiz/${chapter.id}/${lv.id}` } : {}
          const mission = getLevelMission(lv.id)
          return (
            <Wrapper key={lv.id} className={`level-node ${hs ? 'done' : ''} ${playable ? '' : 'empty'}`} {...props}>
              <span className="level-order">{i + 1}</span>
              <span className="level-info">
                <span className="level-code">{mission.code} · {mission.title}</span>
                <span className="level-title">{lv.title}</span>
                <span className="level-sub">
                  {playable ? `${count} 题` : '题库建设中'}
                  {hs && ` · 最高 ${hs.score} 分`}
                </span>
              </span>
              <span className="level-status">
                {!playable ? <Lock size={18} /> : hs ? <CheckCircle2 size={18} /> : <Star size={18} />}
              </span>
            </Wrapper>
          )
        })}
      </div>
    </div>
  )
}
