import chaptersData from './chapters.json'
import questionsData from './questions.json'
import achievementsData from './achievements.json'
import { validateQuestionBank } from '../utils/validation.js'

export const chapters = chaptersData
export const questions = questionsData
export const achievements = achievementsData

// 开发模式下校验题库，把问题直接打到控制台
if (import.meta.env.DEV) {
  const { errors, warnings } = validateQuestionBank({ chapters, questions, achievements })
  if (errors.length) console.error('[题库校验] 错误：\n' + errors.join('\n'))
  if (warnings.length) console.warn('[题库校验] 提示：\n' + warnings.join('\n'))
  if (!errors.length) console.info(`[题库校验] 通过 ✓（共 ${questions.length} 题）`)
}

export function getChapter(chapterId) {
  return chapters.find((c) => c.id === chapterId) || null
}
export function getLevel(chapterId, levelId) {
  const ch = getChapter(chapterId)
  return ch ? ch.levels.find((l) => l.id === levelId) || null : null
}
export function getQuestionsByLevel(chapterId, levelId) {
  return questions.filter((q) => q.chapterId === chapterId && q.levelId === levelId)
}
export function getQuestionById(id) {
  return questions.find((q) => q.id === id) || null
}
export function levelQuestionCount(levelId) {
  return questions.filter((q) => q.levelId === levelId).length
}

// 全部关卡按顺序拍平，用于"下一关"
export function flatLevels() {
  return chapters.flatMap((ch) => ch.levels.map((l) => ({ chapterId: ch.id, levelId: l.id, title: l.title })))
}
export function getNextLevel(chapterId, levelId) {
  const flat = flatLevels()
  const idx = flat.findIndex((x) => x.chapterId === chapterId && x.levelId === levelId)
  return idx >= 0 && idx < flat.length - 1 ? flat[idx + 1] : null
}
