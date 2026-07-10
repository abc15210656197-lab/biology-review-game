const http = require('node:http')
const {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} = require('node:crypto')

const chapters = require('./data/chapters.json')
const questions = require('./data/questions.json')
const achievements = require('./data/achievements.json')

const USER_COLLECTION = 'bio_game_users'
const SAVE_COLLECTION = 'bio_game_saves'
const SESSION_COLLECTION = 'bio_game_sessions'
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60
const MAX_SAVE_BYTES = 250 * 1024
const USERNAME_PATTERN = /^[\p{L}\p{N}_-]{2,20}$/u
const QUESTION_BANK_STATUS = 'draft_teacher_review_required'

let cachedDb = null
let injectedDb = null

function env(name, fallback = '') {
  return process.env[name] || fallback
}

function nowIso() {
  return new Date().toISOString()
}

function addSeconds(date, seconds) {
  return new Date(date.getTime() + seconds * 1000).toISOString()
}

function lowerHeaders(headers = {}) {
  const result = {}
  for (const [key, value] of Object.entries(headers || {})) {
    result[key.toLowerCase()] = Array.isArray(value) ? value.join(',') : String(value)
  }
  return result
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': env('CORS_ORIGIN', env('FRONTEND_ORIGIN', '*')),
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization,Content-Type',
  }
}

function makeResponse(statusCode, body = '', headers = {}) {
  return {
    statusCode,
    headers: {
      'Cache-Control': 'no-store',
      ...corsHeaders(),
      ...headers,
    },
    body,
  }
}

function json(statusCode, data) {
  return makeResponse(statusCode, JSON.stringify(data), {
    'Content-Type': 'application/json; charset=utf-8',
  })
}

function getDatabase() {
  if (injectedDb) return injectedDb
  if (cachedDb) return cachedDb
  const cloudbase = require('@cloudbase/node-sdk')
  const app = cloudbase.init({
    env: env('CLOUDBASE_ENV_ID') || env('TCB_ENV') || cloudbase.SYMBOL_CURRENT_ENV,
  })
  cachedDb = app.database()
  return cachedDb
}

function setDatabaseForTests(db) {
  injectedDb = db
  cachedDb = null
}

function normalizeRecord(doc) {
  if (!doc) return null
  const data = Array.isArray(doc.data) ? doc.data[0] : doc.data
  if (!data) return null
  if (data.data && typeof data.data === 'object' && !data.userId && !data.tokenHash) return data.data
  return data
}

function normalizeList(result) {
  const rows = Array.isArray(result?.data) ? result.data : []
  return rows.map((row) => normalizeRecord({ data: row })).filter(Boolean)
}

async function setDoc(collectionName, id, record) {
  const db = getDatabase()
  await db.collection(collectionName).doc(id).set(record)
  return record
}

async function readDoc(collectionName, id) {
  const db = getDatabase()
  try {
    return normalizeRecord(await db.collection(collectionName).doc(id).get())
  } catch (error) {
    if (/not\s*found|does\s*not\s*exist|document/i.test(error.message || '')) return null
    throw error
  }
}

async function findUserByUsername(usernameLower) {
  const db = getDatabase()
  const result = await db.collection(USER_COLLECTION).where({ usernameLower }).get()
  return normalizeList(result)[0] || null
}

function normalizeUsername(username) {
  return String(username || '').trim()
}

function usernameKey(username) {
  return normalizeUsername(username).toLocaleLowerCase('zh-CN')
}

function validateCredentials(username, password) {
  const name = normalizeUsername(username)
  if (!USERNAME_PATTERN.test(name)) {
    return '用户名需为 2-20 个中文、字母、数字、下划线或短横线。'
  }
  if (typeof password !== 'string' || password.length < 4) return '密码至少 4 位。'
  if (password.length > 40) return '密码太长了。'
  return ''
}

function createUserId() {
  if (typeof randomUUID === 'function') return `u_${randomUUID().replace(/-/g, '').slice(0, 18)}`
  return `u_${randomBytes(12).toString('hex')}`
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('base64url')
  const hash = scryptSync(password, salt, 64).toString('base64url')
  return `scrypt:v1:${salt}:${hash}`
}

function verifyPassword(password, storedHash) {
  const [, version, salt, expected] = String(storedHash || '').split(':')
  if (version !== 'v1' || !salt || !expected) return false
  const expectedBuffer = Buffer.from(expected, 'base64url')
  const actualBuffer = scryptSync(password, salt, expectedBuffer.length)
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer)
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function getBearerToken(headers) {
  const header = headers.authorization || ''
  return header.startsWith('Bearer ') ? header.slice(7) : ''
}

function publicSession(session) {
  return {
    token: session.token,
    userId: session.userId,
    username: session.username,
    expiresAt: session.expiresAt,
  }
}

async function createSession(user) {
  const issuedAt = new Date()
  const token = randomBytes(32).toString('base64url')
  const record = {
    tokenHash: hashToken(token),
    userId: user.userId,
    username: user.username,
    createdAt: issuedAt.toISOString(),
    lastSeenAt: issuedAt.toISOString(),
    expiresAt: addSeconds(issuedAt, SESSION_TTL_SECONDS),
  }
  await setDoc(SESSION_COLLECTION, record.tokenHash, record)
  return publicSession({ ...record, token })
}

async function requireSession(request) {
  const token = getBearerToken(request.headers)
  if (!token) {
    return { ok: false, status: 401, error: 'NO_TOKEN', message: '请先登录账号。' }
  }
  if (token.startsWith('mock.')) {
    return { ok: false, status: 401, error: 'MOCK_TOKEN', message: '本地演示账号不能访问真实云端接口。' }
  }

  const tokenHash = hashToken(token)
  const record = await readDoc(SESSION_COLLECTION, tokenHash)
  if (!record?.userId) {
    return { ok: false, status: 401, error: 'BAD_TOKEN', message: '登录已失效,请重新登录。' }
  }
  if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) {
    return { ok: false, status: 401, error: 'TOKEN_EXPIRED', message: '登录已过期,请重新登录。' }
  }

  record.lastSeenAt = nowIso()
  await setDoc(SESSION_COLLECTION, tokenHash, record)
  return { ok: true, session: record }
}

function validateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return '没有收到可保存的游戏进度。'
  }

  const byteLength = Buffer.byteLength(JSON.stringify(snapshot), 'utf8')
  if (byteLength > MAX_SAVE_BYTES) {
    return `云存档太大了,当前 ${Math.ceil(byteLength / 1024)}KB,上限 ${Math.floor(MAX_SAVE_BYTES / 1024)}KB。`
  }

  if (snapshot.progress && typeof snapshot.progress !== 'object') return 'progress 字段格式不正确。'
  if (snapshot.wrongQuestions && !Array.isArray(snapshot.wrongQuestions)) return 'wrongQuestions 字段格式不正确。'
  if (snapshot.highScores && typeof snapshot.highScores !== 'object') return 'highScores 字段格式不正确。'
  if (snapshot.achievements && !Array.isArray(snapshot.achievements)) return 'achievements 字段格式不正确。'
  if (snapshot.settings && typeof snapshot.settings !== 'object') return 'settings 字段格式不正确。'

  return ''
}

async function register(request) {
  const { username, password } = request.body || {}
  const credentialError = validateCredentials(username, password)
  if (credentialError) {
    return json(400, { ok: false, error: 'BAD_CREDENTIALS', message: credentialError })
  }

  const name = normalizeUsername(username)
  const usernameLower = usernameKey(name)

  try {
    const existing = await findUserByUsername(usernameLower)
    if (existing) {
      return json(409, { ok: false, error: 'USERNAME_EXISTS', message: '这个用户名已经被注册了,换一个吧。' })
    }

    const user = {
      userId: createUserId(),
      username: name,
      usernameLower,
      passwordHash: hashPassword(password),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      schemaVersion: 1,
    }
    await setDoc(USER_COLLECTION, user.userId, user)
    return json(200, { ok: true, ...(await createSession(user)) })
  } catch (error) {
    return json(500, {
      ok: false,
      error: 'REGISTER_FAILED',
      message: `账号注册失败:${error.message}`,
    })
  }
}

async function login(request) {
  const { username, password } = request.body || {}
  const name = normalizeUsername(username)
  if (!name || typeof password !== 'string') {
    return json(400, { ok: false, error: 'BAD_CREDENTIALS', message: '请输入用户名和密码。' })
  }

  try {
    const user = await findUserByUsername(usernameKey(name))
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return json(401, { ok: false, error: 'LOGIN_FAILED', message: '用户名或密码不对。' })
    }

    user.lastLoginAt = nowIso()
    user.updatedAt = nowIso()
    await setDoc(USER_COLLECTION, user.userId, user)
    return json(200, { ok: true, ...(await createSession(user)) })
  } catch (error) {
    return json(500, {
      ok: false,
      error: 'LOGIN_FAILED',
      message: `账号登录失败:${error.message}`,
    })
  }
}

async function getProgress(request) {
  const session = await requireSession(request)
  if (!session.ok) return json(session.status, session)

  try {
    const record = await readDoc(SAVE_COLLECTION, session.session.userId)
    return json(200, {
      ok: true,
      data: record?.data || null,
      updatedAt: record?.updatedAt || null,
      userId: session.session.userId,
      username: session.session.username,
    })
  } catch (error) {
    return json(500, {
      ok: false,
      error: 'DATABASE_READ_FAILED',
      message: `CloudBase 数据库读取失败:${error.message}`,
    })
  }
}

async function postProgress(request) {
  const session = await requireSession(request)
  if (!session.ok) return json(session.status, session)

  const snapshot = request.body?.data
  const snapshotError = validateSnapshot(snapshot)
  if (snapshotError) {
    return json(400, { ok: false, error: 'BAD_SAVE_DATA', message: snapshotError })
  }

  try {
    const record = {
      userId: session.session.userId,
      schemaVersion: 1,
      updatedAt: nowIso(),
      data: snapshot,
    }
    await setDoc(SAVE_COLLECTION, session.session.userId, record)
    return json(200, { ok: true, updatedAt: record.updatedAt })
  } catch (error) {
    return json(500, {
      ok: false,
      error: 'DATABASE_WRITE_FAILED',
      message: `CloudBase 数据库保存失败:${error.message}`,
    })
  }
}

function buildQuestionStats() {
  const byChapter = {}
  const byLevel = {}
  const byDifficulty = {}
  const byType = {}
  const levels = chapters.flatMap((chapter) =>
    (chapter.levels || []).map((level) => ({
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      levelId: level.id,
      levelTitle: level.title,
      order: level.order,
    }))
  )

  for (const chapter of chapters) byChapter[chapter.id] = 0
  for (const level of levels) byLevel[level.levelId] = 0

  for (const question of questions) {
    byChapter[question.chapterId] = (byChapter[question.chapterId] || 0) + 1
    byLevel[question.levelId] = (byLevel[question.levelId] || 0) + 1
    byDifficulty[question.difficulty] = (byDifficulty[question.difficulty] || 0) + 1
    byType[question.type] = (byType[question.type] || 0) + 1
  }

  return {
    status: QUESTION_BANK_STATUS,
    totalQuestions: questions.length,
    totalChapters: chapters.length,
    totalLevels: levels.length,
    byChapter,
    byLevel,
    byDifficulty,
    byType,
    levels,
  }
}

function questionBankIssues() {
  const stats = buildQuestionStats()
  const warnings = []
  for (const level of stats.levels) {
    const count = stats.byLevel[level.levelId] || 0
    if (count < 3) warnings.push(`关卡 ${level.levelId} 题量不足 3 题,当前 ${count} 题。`)
  }
  return {
    errors: [],
    warnings,
    teacherReviewRequired: true,
  }
}

function questionPack() {
  return json(200, {
    ok: true,
    schemaVersion: 1,
    status: QUESTION_BANK_STATUS,
    chapters,
    questions,
    achievements,
    stats: buildQuestionStats(),
    validation: questionBankIssues(),
  })
}

function getChapters() {
  return json(200, { ok: true, data: chapters, count: chapters.length })
}

function filterQuestions(query = {}) {
  return questions.filter((question) => {
    if (query.id && question.id !== query.id) return false
    if (query.chapterId && question.chapterId !== query.chapterId) return false
    if (query.levelId && question.levelId !== query.levelId) return false
    if (query.difficulty && question.difficulty !== query.difficulty) return false
    if (query.type && question.type !== query.type) return false
    return true
  })
}

function getQuestions(request) {
  const data = filterQuestions(request.query)
  return json(200, {
    ok: true,
    data,
    count: data.length,
    status: QUESTION_BANK_STATUS,
  })
}

function getQuestionById(route) {
  const id = decodeURIComponent(route.replace('/questions/', ''))
  const question = questions.find((item) => item.id === id)
  if (!question) {
    return json(404, { ok: false, error: 'QUESTION_NOT_FOUND', message: `没有找到题目:${id}` })
  }
  return json(200, { ok: true, data: question, status: QUESTION_BANK_STATUS })
}

function getQuestionStats() {
  return json(200, {
    ok: true,
    stats: buildQuestionStats(),
    validation: questionBankIssues(),
  })
}

function health() {
  let databaseConfigured = true
  try {
    getDatabase()
  } catch {
    databaseConfigured = false
  }

  return json(200, {
    ok: true,
    cloudbase: true,
    authMode: 'username_password',
    databaseConfigured,
    collections: {
      users: USER_COLLECTION,
      saves: SAVE_COLLECTION,
      sessions: SESSION_COLLECTION,
    },
    questionBank: {
      status: QUESTION_BANK_STATUS,
      totalQuestions: questions.length,
      totalLevels: buildQuestionStats().totalLevels,
    },
  })
}

async function handleRequest(request) {
  if (request.method === 'OPTIONS') return makeResponse(204)

  const route = normalizePath(request.path)
  if (route === '/health' && request.method === 'GET') return health()
  if (route === '/register' && request.method === 'POST') return register(request)
  if (route === '/login' && request.method === 'POST') return login(request)
  if (route === '/progress' && request.method === 'GET') return getProgress(request)
  if (route === '/progress' && request.method === 'POST') return postProgress(request)
  if (route === '/question-pack' && request.method === 'GET') return questionPack()
  if (route === '/chapters' && request.method === 'GET') return getChapters()
  if (route === '/questions' && request.method === 'GET') return getQuestions(request)
  if (route.startsWith('/questions/') && request.method === 'GET') return getQuestionById(route)
  if (route === '/question-stats' && request.method === 'GET') return getQuestionStats()

  return json(404, {
    ok: false,
    error: 'NOT_FOUND',
    message: `没有这个接口:${route}`,
  })
}

function normalizePath(pathname) {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/'
  const apiIndex = clean.indexOf('/api/')
  if (apiIndex >= 0) return clean.slice(apiIndex + 4)
  if (clean === '/api') return '/'
  return clean
}

function parseQuery(rawQueryString = '', queryStringParameters = {}) {
  const params = new URLSearchParams(rawQueryString)
  for (const [key, value] of Object.entries(queryStringParameters || {})) {
    if (!params.has(key) && value !== undefined && value !== null) params.set(key, String(value))
  }
  return Object.fromEntries(params.entries())
}

function parseBody(body, isBase64Encoded) {
  if (!body) return null
  const text = isBase64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function originFromRequest(request) {
  const proto = request.headers['x-forwarded-proto'] || 'https'
  const host = request.headers['x-forwarded-host'] || request.headers.host
  return host ? `${proto}://${host}` : env('FRONTEND_ORIGIN', '')
}

function requestFromEvent(event = {}) {
  const headers = lowerHeaders(event.headers || {})
  const rawQueryString = event.rawQueryString || event.queryString || ''
  const query = parseQuery(rawQueryString, event.queryStringParameters)
  const path = event.path || event.rawPath || event.requestContext?.path || '/'
  const origin = originFromRequest({ headers })

  return {
    method: (event.httpMethod || event.method || event.requestContext?.http?.method || 'GET').toUpperCase(),
    path,
    query,
    headers,
    body: parseBody(event.body, event.isBase64Encoded),
    origin,
  }
}

async function readStreamBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString('utf8')
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

async function requestFromHttp(req) {
  const headers = lowerHeaders(req.headers)
  const origin = originFromRequest({ headers })
  const url = new URL(req.url, origin || 'http://localhost')

  return {
    method: req.method.toUpperCase(),
    path: url.pathname,
    query: Object.fromEntries(url.searchParams.entries()),
    headers,
    body: await readStreamBody(req),
    origin,
  }
}

function writeHttpResponse(res, response) {
  res.statusCode = response.statusCode
  for (const [key, value] of Object.entries(response.headers || {})) {
    res.setHeader(key, value)
  }
  res.end(response.body || '')
}

function createMemoryDatabase() {
  const stores = new Map()
  function storeFor(name) {
    if (!stores.has(name)) stores.set(name, new Map())
    return stores.get(name)
  }
  return {
    collection(name) {
      const store = storeFor(name)
      return {
        doc(id) {
          return {
            async get() {
              return { data: store.get(id) || null }
            },
            async set(payload) {
              store.set(id, payload)
              return { ok: true }
            },
          }
        },
        where(query) {
          return {
            async get() {
              const rows = [...store.values()].filter((row) =>
                Object.entries(query || {}).every(([key, value]) => row?.[key] === value)
              )
              return { data: rows }
            },
          }
        },
      }
    },
    __stores: stores,
  }
}

exports.main = async (event, context) => {
  return handleRequest(requestFromEvent(event, context))
}

exports.__test = {
  createMemoryDatabase,
  handleRequest,
  setDatabaseForTests,
}

if (require.main === module) {
  const port = Number(env('PORT', 9000))
  const server = http.createServer(async (req, res) => {
    try {
      const response = await handleRequest(await requestFromHttp(req))
      writeHttpResponse(res, response)
    } catch (error) {
      writeHttpResponse(res, json(500, {
        ok: false,
        error: 'INTERNAL_ERROR',
        message: error.message,
      }))
    }
  })

  server.listen(port, () => {
    console.log(`bio-game CloudBase api listening on ${port}`)
  })
}
