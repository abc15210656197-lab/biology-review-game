import { useParams, useLocation, Link } from 'react-router-dom'
import { RotateCcw, Map, NotebookPen, ArrowRight } from 'lucide-react'
import { getChapter, getLevel, getNextLevel } from '../data/index.js'
import { getLevelHighScore } from '../utils/storage.js'
import { getTitle, studyAdvice } from '../utils/score.js'
import EmptyState from '../components/EmptyState.jsx'
import { getChapterQuest, getLevelMission, questGrade, questResultLine } from '../constants/questConfig.js'

export default function ResultPage() {
  const { chapterId, levelId } = useParams()
  const { state } = useLocation()
  const chapter = getChapter(chapterId)
  const level = getLevel(chapterId, levelId)
  const hs = getLevelHighScore(levelId)

  // 优先用本次成绩；刷新丢失则回退到最高分记录
  const result =
    state ||
    (hs ? { score: hs.score, correct: hs.correct, total: hs.total, accuracy: hs.correct / hs.total, wrong: [] } : null)

  if (!chapter || !level || !result) {
    return <EmptyState title="暂无成绩" message="先去完成一关再来看结果吧。" />
  }

  const title = getTitle(result.accuracy)
  const next = getNextLevel(chapterId, levelId)
  const pct = Math.round(result.accuracy * 100)
  const wrongCount = result.wrong?.length ?? 0
  const chapterQuest = getChapterQuest(chapterId)
  const mission = getLevelMission(levelId)

  return (
    <div className="page result-page">
      <div className="result-card card">
        <div className="result-quest-art" aria-hidden="true">
          <img src={chapterQuest.image} alt="" />
        </div>
        <p className="result-level">{chapterQuest.zoneName} · {mission.code}</p>
        <h1 className="result-mission-title">{mission.title}</h1>

        <div className="score-ring" style={{ '--pct': pct }}>
          <div className="score-inner">
            <span className="score-num">{result.score}</span>
            <span className="score-label">分</span>
          </div>
        </div>

        <span className="title-badge">{questGrade(result.accuracy)}</span>
        <span className="result-title-name">{title}</span>

        <div className="result-stats">
          <div className="stat">
            <span className="stat-num">{result.correct}/{result.total}</span>
            <span className="stat-label">答对</span>
          </div>
          <div className="stat">
            <span className="stat-num">{pct}%</span>
            <span className="stat-label">正确率</span>
          </div>
          <div className="stat">
            <span className="stat-num">{wrongCount}</span>
            <span className="stat-label">错题</span>
          </div>
          {hs && (
            <div className="stat">
              <span className="stat-num">{hs.score}</span>
              <span className="stat-label">最高分</span>
            </div>
          )}
        </div>

        {(result.maxCombo > 1 || result.points != null) && (
          <p className="result-fun">
            {result.maxCombo > 1 && `最高连击 ×${result.maxCombo}　`}
            {result.points != null && `本次积分 ${result.points}`}
          </p>
        )}

        <p className="result-advice">{studyAdvice(result.accuracy)}</p>
        <p className="result-advice quest-result-line">{questResultLine(result.accuracy)}</p>

        <div className="result-actions">
          <Link to={`/quiz/${chapterId}/${levelId}`} className="btn btn-ghost">
            <RotateCcw size={18} /> 再来一次
          </Link>
          {wrongCount > 0 && (
            <Link to="/wrong-book" className="btn btn-ghost">
              <NotebookPen size={18} /> 查看错题
            </Link>
          )}
          <Link to="/chapters" className="btn btn-ghost">
            <Map size={18} /> 返回地图
          </Link>
          {next && (
            <Link to={`/quiz/${next.chapterId}/${next.levelId}`} className="btn btn-primary">
              下一关 <ArrowRight size={18} />
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
