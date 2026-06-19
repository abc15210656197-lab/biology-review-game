const http = require('node:http')
const { createHmac } = require('node:crypto')

const SAVE_COLLECTION = 'bio_game_saves'
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60
const STATE_TTL_SECONDS = 10 * 60

let cachedDb = null

function env(name, fallback = '') {
  return process.env[name] || fallback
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

function redirect(location) {
  return makeResponse(302, '', { Location: location })
}

function base64url(value) {
  return Buffer.from(value).toString('base64url')
}

function unbase64url(value) {
  return Buffer.from(value, 'base64url').toString('utf8')
}

function getSecret() {
  const secret = env('SESSION_SECRET')
  if (!secret) throw new Error('SESSION_SECRET is not configured')
  return secret
}

function sign(value) {
  return createHmac('sha256', getSecret()).update(value).digest('base64url')
}

function createSignedPayload(payload, ttlSeconds) {
  const body = base64url(JSON.stringify({
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  }))
  return `${body}.${sign(body)}`
}

function readSignedPayload(token) {
  const [body, signature] = String(token || '').split('.')
  if (!body || !signature) return null
  if (sign(body) !== signature) return null
  const payload = JSON.parse(unbase64url(body))
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null
  return payload
}

function createSessionToken(openid) {
  return createSignedPayload({
    sub: openid,
    provider: 'wechat',
  }, SESSION_TTL_SECONDS)
}

function verifySessionToken(token) {
  if (!token || token.startsWith('mock.')) {
    return { ok: false, status: 401, error: 'MOCK_TOKEN', message: '模拟登录不能访问云端接口。' }
  }

  try {
    const payload = readSignedPayload(token)
    if (!payload?.sub) {
      return { ok: false, status: 401, error: 'BAD_TOKEN', message: '登录令牌校验失败,请重新微信登录。' }
    }
    return { ok: true, payload }
  } catch (error) {
    return { ok: false, status: 401, error: 'BAD_TOKEN', message: error.message }
  }
}

function getBearerToken(headers) {
  const header = headers.authorization || ''
  return header.startsWith('Bearer ') ? header.slice(7) : ''
}

function maskId(value) {
  if (!value) return ''
  if (value.length <= 8) return value
  return `${value.slice(0, 4)}...${value.slice(-4)}`
}

function getDatabase() {
  if (cachedDb) return cachedDb
  const cloudbase = require('@cloudbase/node-sdk')
  const app = cloudbase.init({
    env: env('CLOUDBASE_ENV_ID') || env('TCB_ENV') || cloudbase.SYMBOL_CURRENT_ENV,
  })
  cachedDb = app.database()
  return cachedDb
}

function normalizeRecord(doc) {
  if (!doc) return null
  const data = Array.isArray(doc.data) ? doc.data[0] : doc.data
  if (!data) return null
  if (data.schemaVersion) return data
  if (data.data?.schemaVersion) return data.data
  return data
}

async function readSave(openid) {
  const db = getDatabase()
  const result = await db.collection(SAVE_COLLECTION).doc(openid).get()
  return normalizeRecord(result)
}

async function writeSave(openid, snapshot) {
  const db = getDatabase()
  const record = {
    schemaVersion: 1,
    provider: 'wechat',
    updatedAt: new Date().toISOString(),
    data: snapshot,
  }
  const ref = db.collection(SAVE_COLLECTION).doc(openid)

  try {
    await ref.set(record)
  } catch (error) {
    await ref.set({ data: record })
  }

  return record
}

function originFromRequest(request) {
  const proto = request.headers['x-forwarded-proto'] || 'https'
  const host = request.headers['x-forwarded-host'] || request.headers.host
  return host ? `${proto}://${host}` : env('FRONTEND_ORIGIN', '')
}

function frontendUrl(request, hashPath) {
  const url = new URL(env('FRONTEND_ORIGIN', request.origin || 'http://localhost'))
  url.hash = hashPath
  return url.toString()
}

function authCallbackUrl(request, params) {
  const search = new URLSearchParams(params)
  return frontendUrl(request, `/auth/callback?${search.toString()}`)
}

function errorRedirect(request, returnTo, message) {
  return redirect(authCallbackUrl(request, {
    error: message,
    returnTo: returnTo || '#/',
  }))
}

function normalizePath(pathname) {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/'
  const apiIndex = clean.indexOf('/api/')
  if (apiIndex >= 0) return clean.slice(apiIndex + 4)
  if (clean === '/api') return '/'
  return clean
}

async function fetchJson(url) {
  const response = await fetch(url)
  const text = await response.text()
  let data = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { errmsg: text }
  }
  return { ok: response.ok, data }
}

async function wechatStart(request) {
  const appid = env('WECHAT_APPID')
  const returnTo = request.query.returnTo || '#/'

  if (!appid) {
    return errorRedirect(request, returnTo, '服务端还没有配置 WECHAT_APPID。')
  }

  try {
    getSecret()
  } catch (error) {
    return errorRedirect(request, returnTo, error.message)
  }

  const redirectUri = env('WECHAT_REDIRECT_URI', `${request.origin}/api/wechat-callback`)
  const scope = env('WECHAT_SCOPE', 'snsapi_base')
  const state = createSignedPayload({ returnTo }, STATE_TTL_SECONDS)
  const url = new URL('https://open.weixin.qq.com/connect/oauth2/authorize')
  url.searchParams.set('appid', appid)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', scope)
  url.searchParams.set('state', state)

  return redirect(`${url.toString()}#wechat_redirect`)
}

async function wechatCallback(request) {
  const code = request.query.code
  const state = request.query.state
  const appid = env('WECHAT_APPID')
  const secret = env('WECHAT_APPSECRET')

  let payload = null
  try {
    payload = readSignedPayload(state)
  } catch {
    payload = null
  }
  const returnTo = payload?.returnTo || '#/'

  if (!code) return errorRedirect(request, returnTo, '微信没有返回授权 code。')
  if (!appid || !secret) return errorRedirect(request, returnTo, '服务端缺少 WECHAT_APPID 或 WECHAT_APPSECRET。')

  const tokenUrl = new URL('https://api.weixin.qq.com/sns/oauth2/access_token')
  tokenUrl.searchParams.set('appid', appid)
  tokenUrl.searchParams.set('secret', secret)
  tokenUrl.searchParams.set('code', code)
  tokenUrl.searchParams.set('grant_type', 'authorization_code')

  const result = await fetchJson(tokenUrl)
  if (!result.ok || result.data.errcode || !result.data.openid) {
    return errorRedirect(request, returnTo, result.data.errmsg || '微信授权换取 openid 失败。')
  }

  let token
  try {
    token = createSessionToken(result.data.openid)
  } catch (error) {
    return errorRedirect(request, returnTo, error.message)
  }

  return redirect(authCallbackUrl(request, {
    token,
    uid: maskId(result.data.openid),
    returnTo,
  }))
}

function requireSession(request) {
  return verifySessionToken(getBearerToken(request.headers))
}

async function getProgress(request) {
  const session = requireSession(request)
  if (!session.ok) return json(session.status, session)

  try {
    const record = await readSave(session.payload.sub)
    return json(200, {
      ok: true,
      data: record?.data || null,
      updatedAt: record?.updatedAt || null,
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
  const session = requireSession(request)
  if (!session.ok) return json(session.status, session)

  const snapshot = request.body?.data
  if (!snapshot || typeof snapshot !== 'object') {
    return json(400, {
      ok: false,
      error: 'BAD_SAVE_DATA',
      message: '没有收到可保存的游戏进度。',
    })
  }

  try {
    const record = await writeSave(session.payload.sub, snapshot)
    return json(200, {
      ok: true,
      updatedAt: record.updatedAt,
    })
  } catch (error) {
    return json(500, {
      ok: false,
      error: 'DATABASE_WRITE_FAILED',
      message: `CloudBase 数据库保存失败:${error.message}`,
    })
  }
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
    databaseConfigured,
    wechatAppid: Boolean(env('WECHAT_APPID')),
    wechatSecret: Boolean(env('WECHAT_APPSECRET')),
    sessionSecret: Boolean(env('SESSION_SECRET')),
    frontendOrigin: env('FRONTEND_ORIGIN', ''),
    saveCollection: SAVE_COLLECTION,
  })
}

async function handleRequest(request) {
  if (request.method === 'OPTIONS') return makeResponse(204)

  const route = normalizePath(request.path)
  if (route === '/health' && request.method === 'GET') return health()
  if (route === '/wechat-start' && request.method === 'GET') return wechatStart(request)
  if (route === '/wechat-callback' && request.method === 'GET') return wechatCallback(request)
  if (route === '/progress' && request.method === 'GET') return getProgress(request)
  if (route === '/progress' && request.method === 'POST') return postProgress(request)

  return json(404, {
    ok: false,
    error: 'NOT_FOUND',
    message: `没有这个接口:${route}`,
  })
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

exports.main = async (event, context) => {
  return handleRequest(requestFromEvent(event, context))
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
