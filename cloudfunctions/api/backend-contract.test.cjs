const assert = require('node:assert/strict')
const { __test } = require('./index.js')

async function call(path, { method = 'GET', token, body } = {}) {
  const url = new URL(path, 'http://localhost')
  const response = await __test.handleRequest({
    method,
    path: url.pathname,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    query: Object.fromEntries(url.searchParams.entries()),
    body: body || null,
  })
  const data = response.body ? JSON.parse(response.body) : null
  return { response, data }
}

async function main() {
  __test.setDatabaseForTests(__test.createMemoryDatabase())

  const health = await call('/api/health')
  assert.equal(health.response.statusCode, 200)
  assert.equal(health.data.authMode, 'username_password')

  const register = await call('/api/register', {
    method: 'POST',
    body: { username: 'student01', password: 'test1234' },
  })
  assert.equal(register.response.statusCode, 200)
  assert.equal(register.data.ok, true)
  assert.ok(register.data.token)
  assert.equal(register.data.username, 'student01')

  const duplicate = await call('/api/register', {
    method: 'POST',
    body: { username: 'student01', password: 'test1234' },
  })
  assert.equal(duplicate.response.statusCode, 409)

  const badLogin = await call('/api/login', {
    method: 'POST',
    body: { username: 'student01', password: 'wrong' },
  })
  assert.equal(badLogin.response.statusCode, 401)

  const login = await call('/api/login', {
    method: 'POST',
    body: { username: 'student01', password: 'test1234' },
  })
  assert.equal(login.response.statusCode, 200)
  assert.ok(login.data.token)

  const snapshot = {
    schemaVersion: 1,
    progress: { completedChapters: ['approach_cell'], totalAnswered: 4, totalCorrect: 3 },
    wrongQuestions: [],
    highScores: { cell_basic_unit: { chapterId: 'approach_cell', score: 80, correct: 4, total: 5 } },
    achievements: ['first_challenge'],
    settings: { sound: false },
  }
  const saved = await call('/api/progress', {
    method: 'POST',
    token: login.data.token,
    body: { data: snapshot },
  })
  assert.equal(saved.response.statusCode, 200)
  assert.equal(saved.data.ok, true)

  const loaded = await call('/api/progress', { token: login.data.token })
  assert.equal(loaded.response.statusCode, 200)
  assert.deepEqual(loaded.data.data.progress, snapshot.progress)

  const pack = await call('/api/question-pack')
  assert.equal(pack.response.statusCode, 200)
  assert.equal(pack.data.stats.totalLevels, 7)
  assert.equal(pack.data.stats.totalQuestions, 30)

  const filtered = await call('/api/questions?levelId=protein')
  assert.equal(filtered.response.statusCode, 200)
  assert.equal(filtered.data.count, 4)
  assert.ok(filtered.data.data.every((question) => question.levelId === 'protein'))

  const oneQuestion = await call('/api/questions/nucl_004')
  assert.equal(oneQuestion.response.statusCode, 200)
  assert.equal(oneQuestion.data.data.id, 'nucl_004')

  console.log('[后端自测] 通过: 注册/登录/云存档/题库接口')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
