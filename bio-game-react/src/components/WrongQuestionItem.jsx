export default function WrongQuestionItem({ wrong, question }) {
  return (
    <div className="wrong-item card">
      <span className="q-type-badge">{question.type === 'true_false' ? '判断题' : '单选题'}</span>
      <p className="wrong-q">{question.question}</p>
      <div className="wrong-answers">
        <span className="ans-wrong">你的答案：{wrong.userAnswer}</span>
        <span className="ans-correct">正确答案：{wrong.correctAnswer}</span>
      </div>
      <p className="wrong-explanation">{question.explanation}</p>
    </div>
  )
}
