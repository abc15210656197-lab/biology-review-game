import { createHmac } from 'node:crypto'

export function env(name, fallback = '') {
  return process?.env?.[name] || fallback
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

export function redirect(location, status = 302) {
  return new Response(null, {
    status,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
    },
  })
}

function base64url(input) {
  return Buffer.from(input).toString('base64url')
}

function unbase64url(input) {
  return Buffer.from(input, 'base64url').toString('utf8')
}

function secret() {
  return env('SESSION_SECRET')
}

function sign(value) {
  const key = secret()
  if (!key) throw new Error('SESSION_SECRET is not configured')
  return createHmac('sha256', key).update(value).digest('base64url')
}

export function createState(data) {
  return base64url(JSON.stringify(data))
}

export function readState(value) {
  if (!value) return {}
  try {
    return JSON.parse(unbase64url(value))
  } catch {
    return {}
  }
}

export function createSessionToken({ openid }) {
  const payload = {
    sub: openid,
    provider: 'wechat',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
  }
  const body = base64url(JSON.stringify(payload))
  return `${body}.${sign(body)}`
}

export function verifySessionToken(token) {
  if (!token || token.startsWith('mock.')) {
    return { ok: false, error: 'MOCK_TOKEN', message: '模拟登录不能访问云端接口。' }
  }
  const [body, signature] = token.split('.')
  if (!body || !signature) return { ok: false, error: 'BAD_TOKEN', message: '登录令牌格式不正确。' }
  let expected
  try {
    expected = sign(body)
  } catch {
    return { ok: false, error: 'SESSION_SECRET_MISSING', message: '服务端缺少 SESSION_SECRET。' }
  }
  if (signature !== expected) return { ok: false, error: 'BAD_SIGNATURE', message: '登录令牌校验失败。' }
  try {
    const payload = JSON.parse(unbase64url(body))
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return { ok: false, error: 'TOKEN_EXPIRED', message: '登录已过期,请重新微信登录。' }
    }
    return { ok: true, payload }
  } catch {
    return { ok: false, error: 'BAD_PAYLOAD', message: '登录令牌内容不正确。' }
  }
}

export function getBearerToken(request) {
  const header = request.headers.get('Authorization') || ''
  return header.startsWith('Bearer ') ? header.slice(7) : ''
}

export function maskId(value) {
  if (!value) return ''
  if (value.length <= 8) return value
  return `${value.slice(0, 4)}...${value.slice(-4)}`
}

export function getGameKv() {
  const candidates = ['bio_game_kv', 'BIO_GAME_KV', 'my_kv']
  for (const name of candidates) {
    const binding = globalThis[name]
    if (binding?.get && binding?.put) return binding
  }
  return null
}
