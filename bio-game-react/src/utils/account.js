// 账号会话管理（用户名 + 密码）。底层走 cloudBackend（mock 或真实云端）。
import { apiRegister, apiLogin, isCloudConfigured } from './cloudBackend.js'

const SESSION_KEY = 'bioGame_account'

export { isCloudConfigured }

export function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null } catch { return null }
}
function saveSession(s) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)) } catch { /* ignore */ }
}
export function clearSession() {
  try { localStorage.removeItem(SESSION_KEY) } catch { /* ignore */ }
}

export function validateCredentials(username, password) {
  const name = (username || '').trim()
  if (name.length < 2) return '用户名至少 2 个字。'
  if (name.length > 20) return '用户名最多 20 个字。'
  if (!password || password.length < 4) return '密码至少 4 位。'
  if (password.length > 40) return '密码太长了。'
  return null
}

function toSession(result, fallbackName) {
  return {
    token: result.token,
    userId: result.userId,
    username: result.username || fallbackName,
    loginAt: new Date().toISOString(),
  }
}

export async function register(username, password) {
  const err = validateCredentials(username, password)
  if (err) throw new Error(err)
  const name = username.trim()
  const session = toSession(await apiRegister(name, password), name)
  saveSession(session)
  return session
}

export async function login(username, password) {
  const name = (username || '').trim()
  if (!name || !password) throw new Error('请输入用户名和密码。')
  const session = toSession(await apiLogin(name, password), name)
  saveSession(session)
  return session
}

export function logout() {
  clearSession()
}
