import { CheckCircle2, XCircle, ArrowRight } from 'lucide-react'

export default function FeedbackPanel({ correct, explanation, isLast, onNext }) {
  return (
    <div className={`feedback-panel card ${correct ? 'fb-correct' : 'fb-wrong'}`}>
      <div className="fb-head">
        {correct ? <CheckCircle2 size={22} /> : <XCircle size={22} />}
        <span>{correct ? '修复成功！' : '发现漏洞'}</span>
      </div>
      <p className="fb-explanation">{explanation}</p>
      <button type="button" className="btn btn-primary btn-block" onClick={onNext}>
        {isLast ? '查看结果' : '下一题'} <ArrowRight size={18} />
      </button>
    </div>
  )
}
