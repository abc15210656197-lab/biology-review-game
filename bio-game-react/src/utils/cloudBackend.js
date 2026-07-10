// 云后端调度层：
// - 配置了 VITE_API_BASE（接上腾讯云 CloudBase 云函数）→ 走真实网络请求。
// - 没配置 → 走本地“假云端”（数据存在本机 localStorage），用于本地演示，无需任何服务器。

const MOCK_KEY = 'bioGame_cloudMock'

export function getApiBase() {
  const base = import.meta.env.VITE_API_BASE
  return base ? String(base).replace(/\/+$/, '') : ''
}
export function isCloudConfigured() {
  return Boolean(getApiBase())
}

/* ---------- 本地“假云端”（仅本地演示，无需服务器） ---------- */
function readMock() {
  try { return JSON.parse(localStorage.getItem(MOCK_KEY)) || { users: {}, saves: {} } }
  catch { return { users: {}, saves: {} } }
}
function writeMock(db) {
  try { localStorage.setItem(MOCK_KEY, JSON.stringify(db)) } catch { /* ignore */ }
}
function genId() {
  try { return 'u_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12) }
  catch { return 'u_' + Date.now().toString(36) }
}
// 仅本地演示用的简单遮挡；真正的密码哈希在云函数里用 scrypt 完成。
function obscure(s) { try { return btoa(unescape(encodeURIComponent(s))) } catch { return String(s) } }
function tokenUserId(token) { return String(token || '').startsWith('mock.') ? token.slice(5) : null }

function mockRegister(username, password) {
  const db = readMock()
  const key = username.toLowerCase()
  if (db.users[key]) throw new Error('这个用户名已经被注册了，换一个吧。')
  const userId = genId()
  db.users[key] = { userId, username, pwd: obscure(password) }
  writeMock(db)
  return { token: `mock.${userId}`, userId, username }
}
function mockLogin(username, password) {
  const db = readMock()
  const u = db.users[username.toLowerCase()]
  if (!u || u.pwd !== obscure(password)) throw new Error('用户名或密码不对。')
  return { token: `mock.${u.userId}`, userId: u.userId, username: u.username }
}
function mockSave(token, snapshot) {
  const userId = tokenUserId(token)
  if (!userId) throw new Error('请先登录。')
  const db = readMock()
  db.saves[userId] = { data: snapshot, updatedAt: new Date().toISOString() }
  writeMock(db)
  return { ok: true, updatedAt: db.saves[userId].updatedAt }
}
function mockLoad(token) {
  const userId = tokenUserId(token)
  if (!userId) throw new Error('请先登录。')
  const rec = readMock().saves[userId]
  return { ok: true, data: rec?.data || null, updatedAt: rec?.updatedAt || null }
}

/* ---------- 真实 CloudBase 云函数 ---------- */
async function httpJson(path, { method = 'GET', token, body } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body) headers['Content-Type'] = 'application/json'
  const res = await fetch(getApiBase() + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  let data = {}
  try { data = await res.json() } catch { /* 非 JSON 响应 */ }
  if (!res.ok || data.ok === false) throw new Error(data.message || data.error || '网络请求失败，请稍后再试。')
  return data
}

/* ---------- 统一导出（前端只调用这些，不关心走 mock 还是云端） ---------- */
export async function apiRegister(username, password) {
  if (!isCloudConfigured()) return mockRegister(username, password)
  return httpJson('/register', { method: 'POST', body: { username, password } })
}
export async function apiLogin(username, password) {
  if (!isCloudConfigured()) return mockLogin(username, password)
  return httpJson('/login', { method: 'POST', body: { username, password } })
}
export async function apiSave(token, snapshot) {
  if (!isCloudConfigured()) return mockSave(token, snapshot)
  return httpJson('/progress', { method: 'POST', token, body: { data: snapshot } })
}
export async function apiLoad(token) {
  if (!isCloudConfigured()) return mockLoad(token)
  return httpJson('/progress', { token })
}
