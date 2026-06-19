// 题库校验函数（规范见 项目说明.md 第 6.6 节）
// 返回 { errors, warnings }：errors 非空表示题库不合法。

const SUPPORTED_TYPES = ['single_choice', 'true_false']
const RESERVED_TYPES = ['image_choice', 'matching', 'multiple_choice', 'fill_blank']
const DIFFICULTIES = ['easy', 'medium', 'hard']
const TRUE_FALSE_OPTIONS = ['正确', '错误']
const REQUIRED = ['question', 'options', 'answer', 'explanation', 'source']

export function validateQuestionBank({ chapters = [], questions = [], achievements = [] }) {
  const errors = []
  const warnings = []

  // —— 章节 / 关卡 id 唯一性，建立索引 ——
  const chapterIds = new Set()
  const levelIndex = new Map() // levelId -> chapterId
  for (const ch of chapters) {
    if (chapterIds.has(ch.id)) errors.push(`章节 id 重复：${ch.id}`)
    chapterIds.add(ch.id)
    if (!Array.isArray(ch.levels) || ch.levels.length === 0) {
      warnings.push(`章节「${ch.title || ch.id}」没有任何关卡`)
      continue
    }
    for (const lv of ch.levels) {
      if (levelIndex.has(lv.id)) errors.push(`关卡 id 重复：${lv.id}`)
      levelIndex.set(lv.id, ch.id)
    }
  }

  // —— 题目校验 ——
  const seenIds = new Set()
  const levelQuestionCount = new Map()
  for (const q of questions) {
    const tag = `题目 ${q.id || '(缺 id)'}`
    if (!q.id) errors.push('存在缺少 id 的题目')
    else if (seenIds.has(q.id)) errors.push(`题目 id 重复：${q.id}`)
    else seenIds.add(q.id)

    if (!chapterIds.has(q.chapterId)) errors.push(`${tag}：chapterId「${q.chapterId}」不存在于 chapters`)
    if (!levelIndex.has(q.levelId)) {
      errors.push(`${tag}：levelId「${q.levelId}」不存在`)
    } else {
      if (levelIndex.get(q.levelId) !== q.chapterId)
        errors.push(`${tag}：levelId「${q.levelId}」不属于 chapterId「${q.chapterId}」`)
      levelQuestionCount.set(q.levelId, (levelQuestionCount.get(q.levelId) || 0) + 1)
    }

    if (!SUPPORTED_TYPES.includes(q.type)) {
      if (RESERVED_TYPES.includes(q.type)) warnings.push(`${tag}：题型「${q.type}」为预留类型，第一版尚未实现`)
      else errors.push(`${tag}：未知题型「${q.type}」`)
    }
    if (!DIFFICULTIES.includes(q.difficulty)) errors.push(`${tag}：难度「${q.difficulty}」不在 easy/medium/hard 内`)

    for (const f of REQUIRED) {
      const v = q[f]
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0))
        errors.push(`${tag}：必填字段「${f}」为空`)
    }

    if (Array.isArray(q.options)) {
      if (q.options.length < 2) errors.push(`${tag}：选项少于 2 个`)
      if (!q.options.includes(q.answer)) errors.push(`${tag}：answer 不在 options 中`)
      if (q.type === 'true_false') {
        const ok = q.options.length === 2 && TRUE_FALSE_OPTIONS.every((o, i) => q.options[i] === o)
        if (!ok) errors.push(`${tag}：判断题 options 必须恰为 ["正确","错误"]`)
      }
    }
  }

  // —— 空关卡警告 ——
  for (const [levelId, chapterId] of levelIndex) {
    if (!levelQuestionCount.get(levelId)) warnings.push(`关卡「${levelId}」(${chapterId}) 还没有题目`)
  }

  // —— 成就 condition 受控词表 ——
  const conditionOk = (c) =>
    ['complete_first_quiz', 'complete_all_chapters', 'clear_wrongbook_once'].includes(c) ||
    /^streak_\d+$/.test(c) ||
    /^perfect_chapter:.+$/.test(c) ||
    /^perfect_level:.+$/.test(c)
  for (const a of achievements) {
    if (!conditionOk(a.condition)) warnings.push(`成就「${a.id}」的 condition「${a.condition}」不在受控词表内`)
  }

  return { errors, warnings }
}
