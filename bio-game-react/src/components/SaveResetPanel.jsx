import { useState } from 'react'
import { RotateCcw, ShieldAlert } from 'lucide-react'
import { clearAllGameData, hasAnyGameData } from '../utils/storage.js'

export default function SaveResetPanel({ onReset }) {
  const [confirming, setConfirming] = useState(false)
  const [message, setMessage] = useState('')

  function handleReset() {
    const ok = clearAllGameData()
    setConfirming(false)
    setMessage(ok ? '本机存档已清空。' : '浏览器暂时不允许清空存档。')
    if (ok) onReset?.()
  }

  const hasData = hasAnyGameData()

  return (
    <div className="save-reset-panel">
      <div className="save-reset-copy">
        <span className="save-reset-icon"><ShieldAlert size={18} /></span>
        <div>
          <strong>本机存档</strong>
          <p>可清空进度、最高分、错题本、成就和设置。不会删除任何项目文件。</p>
        </div>
      </div>

      {message && <p className="save-reset-message">{message}</p>}

      {!confirming ? (
        <button
          type="button"
          className="btn btn-ghost save-reset-btn"
          onClick={() => setConfirming(true)}
          disabled={!hasData}
        >
          <RotateCcw size={18} /> {hasData ? '清空本机存档' : '暂无本机存档'}
        </button>
      ) : (
        <div className="save-reset-confirm">
          <button type="button" className="btn danger" onClick={handleReset}>
            确认清空
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>
            取消
          </button>
        </div>
      )}
    </div>
  )
}
