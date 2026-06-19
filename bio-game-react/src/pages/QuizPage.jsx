import { useMemo } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { chapters, getChapter, getLevel, getQuestionsByLevel } from '../data/index.js'
import { shuffle } from '../utils/shuffle.js'
import {
  saveHighScore,
  getProgress,
  saveProgress,
  getHighScores,
  syncWrongAfterSession,
  unlockAchievements,
} from '../utils/storage.js'
import { evaluateAchievements } from '../utils/achievements.js'
import QuizRunner from '../components/QuizRunner.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { getChapterQuest, getLevelMission } from '../constants/questConfig.js'

export default function QuizPage() {
  const { chapterId, levelId } = useParams()
  const navigate = useNavigate()
  const chapter = getChapter(chapterId)
  const level = getLevel(chapterId, levelId)
  const questions = useMemo(() => shuffle(getQuestionsByLevel(chapterId, levelId)), [chapterId, levelId])
  const chapterQuest = getChapterQuest(chapterId)
  const mission = getLevelMission(levelId)

  if (!chapter || !level) {
    return <EmptyState title="找不到这一关" message="链接可能有误，回首页重新选择吧。" />
  }
  if (questions.length === 0) {
    return <EmptyState title={level.title} message="这一关还没有题目，敬请期待。" stage="题库建设中" />
  }

  function handleFinish(result) {
    // 最高分
    saveHighScore(levelId, chapterId, result)
    // 进度
    const p = getProgress()
    p.totalAnswered += result.total
    p.totalCorrect += result.correct
    p.lastPlayedLevel = levelId
    const hs = getHighScores()
    p.completedChapters = chapters
      .filter((ch) => ch.levels.every((l) => hs[l.id]))
      .map((ch) => ch.id)
    saveProgress(p)
    // 错题本
    syncWrongAfterSession(result.questions, result.wrong)
    // 成就
    unlockAchievements(evaluateAchievements({ justFinishedQuiz: true, maxCombo: result.maxCombo }))
    // 结果页
    navigate(`/result/${chapterId}/${levelId}`, { state: result })
  }

  return (
    <div className="page quiz-page">
      <div className="quiz-topbar">
        <span className="quiz-title">
          <span className="quiz-zone">{chapterQuest.zoneName}</span>
          {mission.code} · {mission.title}
        </span>
        <Link to="/chapters" className="quiz-exit" aria-label="退出本关"><X size={20} /></Link>
      </div>
      <QuizRunner questions={questions} onFinish={handleFinish} mission={mission} />
    </div>
  )
}
