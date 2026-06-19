import { useState, useMemo, useRef } from 'react'
import { Zap, BatteryCharging } from 'lucide-react'
import QuestionCard from './QuestionCard.jsx'
import FeedbackPanel from './FeedbackPanel.jsx'
import ProgressBar from './ProgressBar.jsx'
import { comboBonus, toScore } from '../utils/score.js'
import { ATP } from '../constants/gameConfig.js'
import { shuffle } from '../utils/shuffle.js'

// 通用答题引擎，供闯关与复习复用。
// props: questions（题目数组）、onFinish(result)
export default function QuizRunner({ questions, onFinish, mission = null }) {
  // 单选题打乱选项顺序；判断题保持「正确/错误」顺序
  const prepared = useMemo(
    () =>
      questions.map((q) => ({
        ...q,
        options: q.type === 'true_false' ? q.options : shuffle(q.options),
      })),
    [questions]
  )

  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState(null)
  const [answered, setAnswered] = useState(false)
  const [points, setPoints] = useState(0)
  const [streak, setStreak] = useState(0)
  const [atp, setAtp] = useState(0)
  const stats = useRef({ correct: 0, maxCombo: 0, wrong: [] })

  const q = prepared[index]
  const isLast = index === prepared.length - 1

  function handleSelect(opt) {
    if (answered) return
    setSelected(opt)
    setAnswered(true)
    if (opt === q.answer) {
      const s = streak + 1
      setStreak(s)
      stats.current.correct += 1
      stats.current.maxCombo = Math.max(stats.current.maxCombo, s)
      setPoints((p) => p + 10 + comboBonus(s))
      setAtp((a) => Math.min(ATP.full, a + ATP.perCorrect))
    } else {
      setStreak(0)
      stats.current.wrong.push({
        questionId: q.id,
        chapterId: q.chapterId,
        levelId: q.levelId,
        userAnswer: opt,
        correctAnswer: q.answer,
      })
    }
  }

  function handleNext() {
    if (!isLast) {
      setIndex((i) => i + 1)
      setSelected(null)
      setAnswered(false)
      return
    }
    const total = prepared.length
    const correct = stats.current.correct
    onFinish({
      total,
      correct,
      score: toScore(correct, total),
      accuracy: total ? correct / total : 0,
      points,
      maxCombo: stats.current.maxCombo,
      wrong: stats.current.wrong,
      questions: prepared,
    })
  }

  return (
    <div className="quiz-runner">
      <div className="quiz-hud card">
        {mission && (
          <div className="mission-brief">
            <span>{mission.code}</span>
            <strong>{mission.objective}</strong>
          </div>
        )}
        <div className="hud-row">
          <span className="hud-qnum">第 {index + 1} / {prepared.length} 题</span>
          <span className="hud-points">积分 {points}</span>
        </div>
        <ProgressBar value={answered ? index + 1 : index} max={prepared.length} />
        <div className="hud-meters">
          <span className={`hud-combo ${streak >= 2 ? 'active' : ''}`}>
            <Zap size={15} /> 连击 ×{streak}
          </span>
          <span className="hud-atp">
            <BatteryCharging size={15} /> ATP {atp}/{ATP.full}
          </span>
        </div>
        <div className="atp-track">
          <div className="atp-fill" style={{ width: `${(atp / ATP.full) * 100}%` }} />
        </div>
      </div>

      <QuestionCard question={q} selected={selected} answered={answered} onSelect={handleSelect} />

      {answered && (
        <FeedbackPanel
          correct={selected === q.answer}
          explanation={q.explanation}
          isLast={isLast}
          onNext={handleNext}
        />
      )}
    </div>
  )
}
