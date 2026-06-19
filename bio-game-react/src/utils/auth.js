const AUTH_KEY = 'bioGame_authSession'
const DEFAULT_API_BASE = '/api'

export function getApiBase() {
  return (import.meta.env.VITE_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '')
}

export function buildApiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${getApiBase()}${normalizedPath}`
}

function readSession() {
  try {
    const raw = localStorage.getItem(AUTH_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeSession(session) {
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify(session))
  } catch {
    /* 登录状态写入失败时,游戏仍可本地使用 */
  }
}

export function getAuthSession() {
  const session = readSession()
  if (!session?.token) return null
  if (session.expiresAt && new Date(session.expiresAt).getTime() < Date.now()) {
    clearAuthSession()
    return null
  }
  return session
}

export function saveAuthSession(session) {
  writeSession({
    provider: 'wechat',
    displayName: '微信用户',
    ...session,
    updatedAt: new Date().toISOString(),
  })
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(AUTH_KEY)
  } catch {
    /* 忽略 */
  }
}

export function createMockSession() {
  return {
    provider: 'mock',
    userId: 'mock-local-user',
    displayName: '模拟微信用户',
    token: `mock.${Date.now()}`,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  }
}

export function getWechatLoginUrl(returnTo = window.location.hash || '#/') {
  const params = new URLSearchParams({ returnTo })
  return buildApiUrl(`/wechat-start?${params.toString()}`)
}

export function maskUserId(userId) {
  if (!userId) return '未登录'
  if (userId.length <= 8) return userId
  return `${userId.slice(0, 4)}...${userId.slice(-4)}`
}
