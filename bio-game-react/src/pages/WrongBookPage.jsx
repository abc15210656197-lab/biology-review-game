import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Trash2, RotateCcw, NotebookPen } from 'lucide-react'
import { chapters, getChapter, getQuestionById } from '../data/index.js'
import {
  getWrongQuestions,
  clearWrongQuestions,
  unlockAchievements,
} from '../utils/storage.js'
import { evaluateAchievements } from '../utils/achievements.js'
import WrongQuestionItem from '../components/WrongQuestionItem.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function WrongBookPage() {
  const navigate = useNavigate()
  const [wrongs, setWrongs] = useState(() => getWrongQuestions())

  if (wrongs.length === 0) {
    return (
      <EmptyState
        icon={<NotebookPen size={40} />}
        title="错题本是空的"
        message="还没有错题，继续闯关吧！答错的题会自动收进这里。"
      />
    )
  }

  // 按章节分组
  const groups = chapters
    .map((ch) => ({
      chapter: ch,
      items: wrongs
        .filter((w) => w.chapterId === ch.id)
        .map((w) => ({ wrong: w, question: getQuestionById(w.questionId) }))
        .filter((x) => x.question),
    }))
    .filter((g) => g.items.length > 0)

  function handleClear() {
    if (!window.confirm('确定要清空错题本吗？此操作不可恢复。')) return
    clearWrongQuestions()
    unlockAchievements(evaluateAchievements({ clearedWrongbook: true }))
    setWrongs([])
  }

  return (
    <div className="page">
      <div className="page-head">
        <Link to="/" className="back-link"><ArrowLeft size={18} /> 首页</Link>
        <h1 className="page-title">错题本</h1>
        <p className="muted">共 {wrongs.length} 道错题，按地图分类。攻克它们就是提分最快的路。</p>
      </div>

      <div className="wrong-toolbar">
        <button type="button" className="btn btn-primary" onClick={() => navigate('/review', { state: { mode: 'wrong' } })}>
          <RotateCcw size={18} /> 重做全部错题
        </button>
        <button type="button" className="btn btn-ghost danger" onClick={handleClear}>
          <Trash2 size={18} /> 清空错题本
        </button>
      </div>

      {groups.map((g) => (
        <section key={g.chapter.id} className="wrong-group">
          <h2 className="wrong-group-title">{g.chapter.title}</h2>
          {g.items.map((x) => (
            <WrongQuestionItem key={x.wrong.questionId} wrong={x.wrong} question={x.question} />
          ))}
        </section>
      ))}
    </div>
  )
}
