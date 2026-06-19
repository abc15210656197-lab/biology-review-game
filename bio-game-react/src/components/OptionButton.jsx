import { Check, X } from 'lucide-react'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

// state: 'idle' | 'selected' | 'correct' | 'wrong'
export default function OptionButton({ index, label, state, disabled, onClick }) {
  return (
    <button type="button" className={`option-btn option-${state}`} disabled={disabled} onClick={onClick}>
      <span className="option-letter">{LETTERS[index]}</span>
      <span className="option-text">{label}</span>
      {state === 'correct' && <Check size={20} className="option-mark" />}
      {state === 'wrong' && <X size={20} className="option-mark" />}
    </button>
  )
}
