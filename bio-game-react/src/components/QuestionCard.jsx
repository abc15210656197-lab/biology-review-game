import OptionButton from './OptionButton.jsx'

export default function QuestionCard({ question, selected, answered, onSelect }) {
  const stateOf = (opt) => {
    if (!answered) return selected === opt ? 'selected' : 'idle'
    if (opt === question.answer) return 'correct'
    if (opt === selected) return 'wrong'
    return 'idle'
  }

  return (
    <div className="question-card card">
      <span className="q-type-badge">{question.type === 'true_false' ? '判断题' : '单选题'}</span>
      <h2 className="q-stem">{question.question}</h2>
      <div className="q-options">
        {question.options.map((opt, i) => (
          <OptionButton
            key={i}
            index={i}
            label={opt}
            state={stateOf(opt)}
            disabled={answered}
            onClick={() => onSelect(opt)}
          />
        ))}
      </div>
    </div>
  )
}
