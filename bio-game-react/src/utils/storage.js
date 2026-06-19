import { STORAGE_KEYS } from './storageKeys.js'

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* localStorage 不可用时静默失败，不影响游戏 */
  }
}

export function hasAnyGameData() {
  try {
    return Object.values(STORAGE_KEYS).some((key) => localStorage.getItem(key) !== null)
  } catch {
    return false
  }
}

export function clearAllGameData() {
  try {
    for (const key of Object.values(STORAGE_KEYS)) {
      localStorage.removeItem(key)
    }
    return true
  } catch {
    return false
  }
}

// ===== 进度 =====
export function getProgress() {
  return read(STORAGE_KEYS.progress, {
    completedChapters: [],
    lastPlayedLevel: null,
    totalAnswered: 0,
    totalCorrect: 0,
  })
}
export function saveProgress(p) {
  write(STORAGE_KEYS.progress, p)
}

// ===== 最高分（以 levelId 为键）=====
export function getHighScores() {
  return read(STORAGE_KEYS.highScores, {})
}
export function getLevelHighScore(levelId) {
  return getHighScores()[levelId] || null
}
export function saveHighScore(levelId, chapterId, { score, correct, total }) {
  const hs = getHighScores()
  const prev = hs[levelId]
  if (!prev || score > prev.score) {
    hs[levelId] = { chapterId, score, correct, total, updatedAt: new Date().toISOString() }
    write(STORAGE_KEYS.highScores, hs)
  }
}

// ===== 错题本 =====
export function getWrongQuestions() {
  return read(STORAGE_KEYS.wrongQuestions, [])
}
export function addWrongQuestion(entry) {
  const list = getWrongQuestions().filter((w) => w.questionId !== entry.questionId)
  list.push({ ...entry, timestamp: new Date().toISOString() })
  write(STORAGE_KEYS.wrongQuestions, list)
}
export function removeWrongQuestion(questionId) {
  write(
    STORAGE_KEYS.wrongQuestions,
    getWrongQuestions().filter((w) => w.questionId !== questionId)
  )
}
export function clearWrongQuestions() {
  write(STORAGE_KEYS.wrongQuestions, [])
}
// 一次答题后同步错题本：答错的入库，答对的（若在错题本里）移除
export function syncWrongAfterSession(sessionQuestions, wrongList) {
  const wrongIds = new Set(wrongList.map((w) => w.questionId))
  for (const w of wrongList) addWrongQuestion(w)
  for (const q of sessionQuestions) if (!wrongIds.has(q.id)) removeWrongQuestion(q.id)
}

// ===== 成就（已解锁 id 数组）=====
export function getUnlockedAchievements() {
  return read(STORAGE_KEYS.achievements, [])
}
export function unlockAchievements(ids) {
  const set = new Set(getUnlockedAchievements())
  let changed = false
  for (const id of ids) if (!set.has(id)) { set.add(id); changed = true }
  if (changed) write(STORAGE_KEYS.achievements, [...set])
  return changed
}

// ===== 设置 =====
export function getSettings() {
  return read(STORAGE_KEYS.settings, { sound: false })
}
export function saveSettings(s) {
  write(STORAGE_KEYS.settings, s)
}

export function getGameDataSnapshot() {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    progress: getProgress(),
    wrongQuestions: getWrongQuestions(),
    highScores: getHighScores(),
    achievements: getUnlockedAchievements(),
    settings: getSettings(),
  }
}

export function applyGameDataSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return false
  if (snapshot.progress) write(STORAGE_KEYS.progress, snapshot.progress)
  if (Array.isArray(snapshot.wrongQuestions)) write(STORAGE_KEYS.wrongQuestions, snapshot.wrongQuestions)
  if (snapshot.highScores && typeof snapshot.highScores === 'object') write(STORAGE_KEYS.highScores, snapshot.highScores)
  if (Array.isArray(snapshot.achievements)) write(STORAGE_KEYS.achievements, snapshot.achievements)
  if (snapshot.settings && typeof snapshot.settings === 'object') write(STORAGE_KEYS.settings, snapshot.settings)
  return true
}
