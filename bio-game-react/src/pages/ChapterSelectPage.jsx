import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { chapters } from '../data/index.js'
import ChapterCard from '../components/ChapterCard.jsx'

export default function ChapterSelectPage() {
  return (
    <div className="page">
      <div className="page-head">
        <Link to="/" className="back-link"><ArrowLeft size={18} /> 首页</Link>
        <h1 className="page-title">选择闯关地图</h1>
        <p className="muted">点开任意一关开始挑战。每张地图按教材章节展开。</p>
      </div>

      <div className="chapter-grid">
        {chapters.map((ch) => (
          <ChapterCard key={ch.id} chapter={ch} />
        ))}
      </div>
    </div>
  )
}
