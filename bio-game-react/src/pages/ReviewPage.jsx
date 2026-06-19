import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Shuffle, NotebookPen, Layers, Gauge } from 'lucide-react'
import { chapters } from '../data/index.js'
import { shuffle, sample } from '../utils/shuffle.js'
import { filterQuestions, getWrongQuestionObjects } from '../utils/questionFilter.js'
import { syncWrongAfterSession, unlockAchievements } from '../utils/storage.js'
import { evaluateAchievements } from '../utils/achievements.js'
import { getTitle } from '../utils/score.js'
import QuizRunner from '../components/QuizRunner.jsx'
import EmptyState from '../components/EmptyState.jsx'

const MAX_PER_SESSION = 10
const DIFFICULTIES = [
  { key: 'easy', label: '基础' },
  { key: 'medium', label: '进阶' },
  { key: 'hard', label: '挑战' },
]

export default function ReviewPage() {
  const { state } = useLocation()
  const [session, setSession] = useState(() =>
    state?.mode === 'wrong' ? buildWrong() : null
  )
  const [result, setResult] = useState(null)

  function buildWrong() {
    const qs = shuffle(getWrongQuestionObjects())
    return { label: '错题重做', questions: qs }
  }

  function start(label, questions) {
    if (!questions.length) {
      window.alert('这个分类下暂时没有题目。')
      return
    }
    setResult(null)
    setSession({ label, questions: sample(questions, MAX_PER_SESSION) })
  }

  function handleFinish(r) {
    syncWrongAfterSession(r.questions, r.wrong)
    unlockAchievements(evaluateAchievements({ maxCombo: r.maxCombo }))
    setResult(r)
    setSession(null)
  }

  // —— 答题中 ——
  if (session) {
    return (
      <div className="page quiz-page">
        <div className="quiz-topbar">
          <span className="quiz-title">复习 · {session.label}</span>
          <button type="button" className="quiz-exit" onClick={() => setSession(null)} aria-label="退出">✕</button>
        </div>
        <QuizRunner questions={session.questions} onFinish={handleFinish} />
      </div>
    )
  }

  // —— 选择模式 ——
  return (
    <div className="page">
      <div className="page-head">
        <Link to="/" className="back-link"><ArrowLeft size={18} /> 首页</Link>
        <h1 className="page-title">复习模式</h1>
        <p className="muted">挑一种方式刷题。复习答对的错题会自动移出错题本。</p>
      </div>

      {result && (
        <div className="review-result card">
          <p>本组完成：答对 <b>{result.correct}/{result.total}</b>（{Math.round(result.accuracy * 100)}%）· {getTitle(result.accuracy)}</p>
        </div>
      )}

      <div className="review-section">
        <h2 className="review-h"><NotebookPen size={18} /> 只刷错题</h2>
        <button type="button" className="btn btn-ghost" onClick={() => start('错题重做', getWrongQuestionObjects())}>
          <RotateCcw size={18} /> 开始重做错题
        </button>
      </div>

      <div className="review-section">
        <h2 className="review-h"><Shuffle size={18} /> 随机抽题</h2>
        <button type="button" className="btn btn-ghost" onClick={() => start('随机练习', filterQuestions())}>
          随机 {MAX_PER_SESSION} 题
        </button>
      </div>

      <div className="review-section">
        <h2 className="review-h"><Layers size={18} /> 按章节</h2>
        <div className="chip-row">
          {chapters.map((ch) => (
            <button key={ch.id} type="button" className="chip" onClick={() => start(ch.title, filterQuestions({ chapterId: ch.id }))}>
              {ch.title}
            </button>
          ))}
        </div>
      </div>

      <div className="review-section">
        <h2 className="review-h"><Gauge size={18} /> 按难度</h2>
        <div className="chip-row">
          {DIFFICULTIES.map((d) => (
            <button key={d.key} type="button" className="chip" onClick={() => start(`${d.label}难度`, filterQuestions({ difficulty: d.key }))}>
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
