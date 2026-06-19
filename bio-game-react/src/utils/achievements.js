import { achievements, chapters } from '../data/index.js'
import { getHighScores, getProgress } from './storage.js'

// 评估当前应解锁的成就 id。
// events: { justFinishedQuiz, maxCombo, clearedWrongbook }（事件型条件靠这些标记）
export function evaluateAchievements(events = {}) {
  const hs = getHighScores()
  const progress = getProgress()
  const unlocked = []

  for (const a of achievements) {
    const c = a.condition
    let ok = false

    if (c === 'complete_first_quiz') {
      ok = !!events.justFinishedQuiz || progress.totalAnswered > 0
    } else if (/^streak_(\d+)$/.test(c)) {
      const n = Number(c.match(/^streak_(\d+)$/)[1])
      ok = (events.maxCombo || 0) >= n
    } else if (c.startsWith('perfect_chapter:')) {
      const chId = c.split(':')[1]
      const ch = chapters.find((x) => x.id === chId)
      ok = !!ch && ch.levels.every((l) => (hs[l.id]?.score ?? 0) >= 100)
    } else if (c.startsWith('perfect_level:')) {
      const lvId = c.split(':')[1]
      ok = (hs[lvId]?.score ?? 0) >= 100
    } else if (c === 'complete_all_chapters') {
      const all = chapters.flatMap((ch) => ch.levels)
      ok = all.length > 0 && all.every((l) => !!hs[l.id])
    } else if (c === 'clear_wrongbook_once') {
      ok = !!events.clearedWrongbook
    }

    if (ok) unlocked.push(a.id)
  }
  return unlocked
}
