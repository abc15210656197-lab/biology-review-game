// 把 JSON 里的 lucide 图标名（kebab-case）解析成组件
import {
  Microscope,
  FlaskConical,
  Sprout,
  Zap,
  Award,
  Trophy,
  Eraser,
  Medal,
  HelpCircle,
} from 'lucide-react'

const MAP = {
  microscope: Microscope,
  'flask-conical': FlaskConical,
  sprout: Sprout,
  zap: Zap,
  award: Award,
  trophy: Trophy,
  eraser: Eraser,
  medal: Medal,
}

export function iconFor(name) {
  return MAP[name] || HelpCircle
}
