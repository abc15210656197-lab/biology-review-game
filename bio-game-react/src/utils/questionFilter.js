import { questions, getQuestionById } from '../data/index.js'
import { getWrongQuestions } from './storage.js'

// 错题对应的题目对象（已从题库删除的会被过滤掉）
export function getWrongQuestionObjects() {
  return getWrongQuestions()
    .map((w) => getQuestionById(w.questionId))
    .filter(Boolean)
}

// 复习筛选：按章节 / 难度
export function filterQuestions({ chapterId, difficulty } = {}) {
  return questions.filter(
    (q) => (!chapterId || q.chapterId === chapterId) && (!difficulty || q.difficulty === difficulty)
  )
}
