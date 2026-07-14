export class AccountApiError extends Error {
  constructor(message, { status = 0, code = 'network_error', details = null } = {}) {
    super(message)
    this.name = 'AccountApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

function apiBase() {
  return String(import.meta.env.VITE_ACCOUNT_API_BASE || '').replace(/\/+$/, '')
}

function endpoint(path) {
  return `${apiBase()}/api/v1${path}`
}

async function request(path, { method = 'GET', body, csrfToken, signal } = {}) {
  const headers = new Headers()
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken)

  let response
  try {
    response = await fetch(endpoint(path), {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch {
    throw new AccountApiError('暂时连接不到账号服务，访客模式仍可正常使用。')
  }

  const contentType = response.headers.get('Content-Type') || ''
  let payload = null
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => null)
  }
  if (!response.ok || payload?.ok === false) {
    throw new AccountApiError(
      payload?.message || '账号服务暂时不可用，请稍后再试。',
      {
        status: response.status,
        code: payload?.error || 'request_failed',
        details: payload?.details || null,
      }
    )
  }
  if (!payload) throw new AccountApiError('账号服务返回了无法识别的内容。')
  return payload
}

export function getAccountSession(options) {
  return request('/session', options)
}

export function registerAccount(data) {
  return request('/auth/register', { method: 'POST', body: data })
}

export function loginAccount(data) {
  return request('/auth/login', { method: 'POST', body: data })
}

export function resetAccountPassword(data) {
  return request('/auth/recovery/reset', { method: 'POST', body: data })
}

export function logoutAccount(csrfToken) {
  return request('/auth/logout', { method: 'POST', body: {}, csrfToken })
}

export function changeAccountPassword(currentPassword, newPassword, csrfToken) {
  return request('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
    csrfToken,
  })
}

export function getCloudSave() {
  return request('/save')
}

export function putCloudSave(data, baseRevision, csrfToken) {
  return request('/save', {
    method: 'PUT',
    body: { data, baseRevision },
    csrfToken,
  })
}

export function createPrivilegedInvite(role, csrfToken) {
  return request('/owner/invites', {
    method: 'POST',
    body: { role, expiresInHours: 72, maxUses: 1 },
    csrfToken,
  })
}

export function getOwnerUsers() {
  return request('/owner/users')
}

export function updateOwnerUserStatus(userId, status, csrfToken) {
  return request(`/owner/users/${encodeURIComponent(userId)}/status`, {
    method: 'PUT',
    body: { status },
    csrfToken,
  })
}

export function getTeacherClasses() {
  return request('/teacher/classes')
}

export function createTeacherClass(name, csrfToken) {
  return request('/teacher/classes', {
    method: 'POST',
    body: { name },
    csrfToken,
  })
}

export function createTeacherClassInvite(classId, csrfToken) {
  return request(`/teacher/classes/${encodeURIComponent(classId)}/invites`, {
    method: 'POST',
    body: { expiresInHours: 168, maxUses: 50 },
    csrfToken,
  })
}

export function createTeacherAssignment(classId, assignment, csrfToken) {
  return request(`/teacher/classes/${encodeURIComponent(classId)}/assignments`, {
    method: 'POST',
    body: assignment,
    csrfToken,
  })
}

export function getTeacherClassOverview(classId) {
  return request(`/teacher/classes/${encodeURIComponent(classId)}/overview`)
}

export function getStudentClasses() {
  return request('/student/classes')
}

export function joinStudentClass(inviteCode, csrfToken) {
  return request('/student/classes/join', {
    method: 'POST',
    body: { inviteCode },
    csrfToken,
  })
}

export function getEngineerHealth() {
  return request('/engineer/health')
}
