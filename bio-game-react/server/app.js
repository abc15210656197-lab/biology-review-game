import { D1Repository } from './d1Repository.js'
import { ApiError, assert } from './errors.js'
import {
  assertAuthSecrets,
  csrfTokenForSession,
  decryptPrivateText,
  encryptPrivateText,
  hashPassword,
  inviteCodeHash,
  privateLookupHash,
  randomReadableCode,
  randomToken,
  rateLimitKey,
  recoveryCodeHash,
  safeEqualText,
  sessionTokenHash,
  verifyPassword,
} from './security.js'
import {
  normalizeLoginName,
  validateAccountNickname,
  validateAccountStatus,
  validateAssignment,
  validateClassInviteRequest,
  validateClassName,
  validateInviteCode,
  validateInviteRequest,
  validateLoginName,
  validateNickname,
  validatePassword,
  validateRecoveryCode,
  validateRevision,
  validateRole,
  validateResourceId,
  validateSaveSnapshot,
  validateStudentNumber,
} from './validation.js'

const API_PREFIX = '/api/v1'
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const JSON_LIMIT_BYTES = 300000
const LOGIN_ATTEMPT_LIMIT = 8
const LOGIN_FREE_ATTEMPTS = 3
const SESSION_MAX_AGE_SECONDS = {
  student: 7 * 24 * 60 * 60,
  teacher: 12 * 60 * 60,
  engineer: 12 * 60 * 60,
  owner: 4 * 60 * 60,
}

function nowMs() {
  return Date.now()
}

function requestId() {
  return crypto.randomUUID()
}

function securityHeaders() {
  return {
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Content-Type': 'application/json; charset=utf-8',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  }
}

function configuredOrigins(request, env) {
  const values = new Set([new URL(request.url).origin])
  for (const value of String(env.APP_ORIGINS || '').split(',')) {
    const origin = value.trim()
    if (origin) values.add(origin)
  }
  return values
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin')
  if (!origin) return {}
  if (!configuredOrigins(request, env).has(origin)) {
    throw new ApiError(403, 'origin_denied', '请求来源不受信任。')
  }
  return {
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token, X-Bootstrap-Token',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Origin': origin,
    Vary: 'Origin',
  }
}

function response(request, env, id, body, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    ...securityHeaders(),
    ...corsHeaders(request, env),
    ...extraHeaders,
  })
  headers.set('X-Request-Id', id)
  return new Response(JSON.stringify(body), { status, headers })
}

function emptyResponse(request, env, id, status = 204, extraHeaders = {}) {
  const headers = new Headers({
    ...securityHeaders(),
    ...corsHeaders(request, env),
    ...extraHeaders,
  })
  headers.delete('Content-Type')
  headers.set('X-Request-Id', id)
  return new Response(null, { status, headers })
}

function cookieName(env) {
  return env.ENVIRONMENT === 'production' ? '__Host-bio_session' : 'bio_session_dev'
}

function parseCookies(header) {
  const result = new Map()
  for (const part of String(header || '').split(';')) {
    const separator = part.indexOf('=')
    if (separator <= 0) continue
    const key = part.slice(0, separator).trim()
    const value = part.slice(separator + 1).trim()
    result.set(key, value)
  }
  return result
}

function sessionCookie(token, role, env) {
  const maxAge = SESSION_MAX_AGE_SECONDS[role] || SESSION_MAX_AGE_SECONDS.student
  const secure = env.ENVIRONMENT === 'production' ? '; Secure' : ''
  return `${cookieName(env)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

function clearSessionCookie(env) {
  const secure = env.ENVIRONMENT === 'production' ? '; Secure' : ''
  return `${cookieName(env)}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
}

async function readJson(request) {
  const type = request.headers.get('Content-Type') || ''
  if (!type.toLowerCase().includes('application/json')) {
    throw new ApiError(415, 'json_required', '请求必须使用 JSON。')
  }
  const contentLength = Number(request.headers.get('Content-Length') || 0)
  if (contentLength > JSON_LIMIT_BYTES) {
    throw new ApiError(413, 'body_too_large', '请求内容过大。')
  }
  const text = await request.text()
  if (new TextEncoder().encode(text).byteLength > JSON_LIMIT_BYTES) {
    throw new ApiError(413, 'body_too_large', '请求内容过大。')
  }
  try {
    const body = JSON.parse(text || '{}')
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('object required')
    return body
  } catch {
    throw new ApiError(400, 'invalid_json', 'JSON 格式不正确。')
  }
}

async function verifyTurnstile(body, request, env) {
  const secret = env.TURNSTILE_SECRET_KEY
  if (!secret && env.ENVIRONMENT !== 'production') return
  if (!secret) throw new ApiError(503, 'turnstile_unavailable', '人机验证暂不可用。')
  const token = body.turnstileToken
  if (!token || typeof token !== 'string') {
    throw new ApiError(400, 'turnstile_required', '请完成人机验证。')
  }
  const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret,
      response: token,
      remoteip: request.headers.get('CF-Connecting-IP') || undefined,
      idempotency_key: crypto.randomUUID(),
    }),
  })
  const result = await verification.json().catch(() => ({}))
  if (!verification.ok || result.success !== true) {
    throw new ApiError(400, 'turnstile_failed', '人机验证未通过，请重试。')
  }
}

async function enforceRateLimit(repository, scope, request, identity, env, now, limits) {
  const key = await rateLimitKey(scope, request, identity, env)
  const result = await repository.checkRateLimit(
    key,
    now,
    limits.windowMs,
    limits.limit,
    limits.blockMs
  )
  if (!result.allowed) {
    throw new ApiError(429, 'too_many_requests', '尝试次数过多，请稍后再试。', {
      retryAfterSeconds: Math.max(1, Math.ceil(result.retryAfterMs / 1000)),
    })
  }
  return { key, ...result }
}

async function publicUser(record, env) {
  return {
    id: record.user_id || record.id,
    role: record.role,
    nickname: record.nickname,
    studentNumber: await decryptPrivateText(record.student_number_cipher, env),
    leaderboardOptIn: Boolean(record.leaderboard_opt_in),
  }
}

function publicManagedUser(record) {
  return {
    id: record.id,
    nickname: record.nickname,
    role: record.role,
    status: record.status,
    createdAt: record.created_at,
    lastLoginAt: record.last_login_at || null,
  }
}

function publicClass(record) {
  return {
    id: record.id,
    teacherUserId: record.teacher_user_id,
    name: record.name,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
    memberCount: Number(record.member_count || 0),
    assignmentCount: Number(record.assignment_count || 0),
  }
}

function publicStudentClass(record) {
  return {
    id: record.id,
    name: record.name,
    teacherUserId: record.teacher_user_id,
    teacherNickname: record.teacher_nickname,
    joinedAt: record.joined_at,
    assignmentCount: Number(record.assignment_count || 0),
  }
}

function publicAssignment(record) {
  return {
    id: record.id,
    title: record.title,
    chapterId: record.chapter_id,
    levelId: record.level_id,
    dueAt: record.due_at || null,
    status: record.status,
    createdAt: record.created_at,
  }
}

function publicClassOverview(overview) {
  return {
    class: publicClass(overview.class),
    members: overview.members.map((member) => ({
      userId: member.user_id,
      nickname: member.nickname,
      joinedAt: member.joined_at,
    })),
    assignments: overview.assignments.map(publicAssignment),
  }
}

async function createSession(repository, user, env, now) {
  const token = randomToken(32)
  const tokenHash = await sessionTokenHash(token)
  const maxAge = SESSION_MAX_AGE_SECONDS[user.role] || SESSION_MAX_AGE_SECONDS.student
  await repository.createSession({
    tokenHash,
    userId: user.id,
    role: user.role,
    createdAt: now,
    expiresAt: now + maxAge * 1000,
  })
  return {
    token,
    csrfToken: await csrfTokenForSession(token, env),
    cookie: sessionCookie(token, user.role, env),
  }
}

async function getAuth(request, repository, env, now, required = true) {
  const token = parseCookies(request.headers.get('Cookie')).get(cookieName(env))
  if (!token) {
    if (required) throw new ApiError(401, 'authentication_required', '请先登录。')
    return null
  }
  const tokenHash = await sessionTokenHash(token)
  const session = await repository.findSession(tokenHash, now)
  if (!session) {
    if (required) throw new ApiError(401, 'session_expired', '登录已失效，请重新登录。')
    return null
  }
  await repository.touchSession(tokenHash, now)
  return {
    token,
    tokenHash,
    session,
    csrfToken: await csrfTokenForSession(token, env),
  }
}

function requireCsrf(request, auth) {
  const supplied = request.headers.get('X-CSRF-Token') || ''
  if (!safeEqualText(supplied, auth.csrfToken)) {
    throw new ApiError(403, 'csrf_failed', '页面状态已失效，请刷新后重试。')
  }
}

function requireRole(auth, ...roles) {
  if (!roles.includes(auth.session.role)) {
    throw new ApiError(403, 'permission_denied', '没有执行此操作的权限。')
  }
}

async function audit(repository, id, now, event) {
  try {
    await repository.addAudit({
      id: crypto.randomUUID(),
      actorUserId: event.actorUserId || null,
      action: event.action,
      targetType: event.targetType || null,
      targetId: event.targetId || null,
      outcome: event.outcome || 'success',
      requestId: id,
      metadataJson: event.metadata ? JSON.stringify(event.metadata) : null,
      createdAt: now,
    })
  } catch (error) {
    console.error('audit_write_failed', { requestId: id, message: error?.message })
  }
}

function isProductionMutationWithoutOrigin(request, env, pathname) {
  return env.ENVIRONMENT === 'production'
    && MUTATING_METHODS.has(request.method)
    && !request.headers.get('Origin')
    && pathname !== `${API_PREFIX}/bootstrap/owner`
}

export function createApiHandler(options = {}) {
  const repositoryFactory = options.repositoryFactory || ((env) => new D1Repository(env.DB))
  const clock = options.now || nowMs
  const turnstileVerifier = options.turnstileVerifier || verifyTurnstile

  return async function handleApi(request, env = {}) {
    const id = requestId()
    const now = clock()
    const url = new URL(request.url)
    const pathname = url.pathname.replace(/\/+$/, '') || '/'

    try {
      corsHeaders(request, env)
      if (request.method === 'OPTIONS') return emptyResponse(request, env, id)
      if (!pathname.startsWith(API_PREFIX)) {
        throw new ApiError(404, 'not_found', '接口不存在。')
      }
      if (isProductionMutationWithoutOrigin(request, env, pathname)) {
        throw new ApiError(403, 'origin_required', '请求来源不受信任。')
      }

      const repository = repositoryFactory(env)
      const ownerStatusMatch = pathname.match(/^\/api\/v1\/owner\/users\/([A-Za-z0-9-]+)\/status$/)
      const teacherClassMatch = pathname.match(/^\/api\/v1\/teacher\/classes\/([A-Za-z0-9-]+)\/(invites|assignments|overview)$/)

      if (request.method === 'GET' && pathname === `${API_PREFIX}/health`) {
        const database = await repository.ping()
        let authConfigured = true
        try { assertAuthSecrets(env) } catch { authConfigured = false }
        return response(request, env, id, {
          ok: true,
          service: 'biology-review-api',
          version: 1,
          database: database ? 'connected' : 'unavailable',
          authConfigured,
        }, database ? 200 : 503)
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/bootstrap/owner`) {
        assertAuthSecrets(env)
        const supplied = request.headers.get('X-Bootstrap-Token') || ''
        const expected = String(env.OWNER_BOOTSTRAP_TOKEN || '')
        assert(expected.length >= 24 && safeEqualText(supplied, expected), 403, 'bootstrap_denied', '初始化凭证无效。')
        assert(await repository.countRole('owner') === 0, 409, 'owner_exists', '系统所有者已经存在。')
        const body = await readJson(request)
        const login = validateLoginName(body.loginName)
        const nickname = validateNickname(body.nickname)
        const password = validatePassword(body.password)
        assert(!(await repository.findUserByLoginNorm(login.normalized)), 409, 'registration_unavailable', '暂时无法完成注册。')
        const recoveryCode = randomReadableCode('REC', 5, 4)
        const credential = await hashPassword(password, env)
        const userId = crypto.randomUUID()
        await repository.createUser({
          id: userId,
          loginName: login.display,
          loginNameNorm: login.normalized,
          role: 'owner',
          nickname,
          realNameCipher: null,
          studentNumberCipher: null,
          studentNumberHash: null,
          credential,
          recoveryCodeHash: await recoveryCodeHash(recoveryCode, env),
          createdAt: now,
        })
        const session = await createSession(repository, { id: userId, role: 'owner' }, env, now)
        const userRecord = await repository.findUserByLoginNorm(login.normalized)
        await audit(repository, id, now, { actorUserId: userId, action: 'owner.bootstrap', targetType: 'user', targetId: userId })
        return response(request, env, id, {
          ok: true,
          authenticated: true,
          user: await publicUser(userRecord, env),
          csrfToken: session.csrfToken,
          recoveryCode,
        }, 201, { 'Set-Cookie': session.cookie })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/auth/register`) {
        assertAuthSecrets(env)
        const body = await readJson(request)
        const role = validateRole(body.role || 'student')
        const identity = validateAccountNickname(body.nickname)
        const { key: rateKey } = await enforceRateLimit(repository, 'register', request, identity.normalized, env, now, {
          windowMs: 60 * 60 * 1000,
          limit: 5,
          blockMs: 60 * 60 * 1000,
        })
        await turnstileVerifier(body, request, env)
        const password = validatePassword(body.password)
        const studentNumber = role === 'student' ? validateStudentNumber(body.studentNumber) : null
        if (await repository.findUserByLoginNorm(identity.normalized)) {
          throw new ApiError(409, 'registration_unavailable', '暂时无法完成注册，请更换昵称或稍后再试。')
        }
        if (role === 'teacher' || role === 'engineer') {
          const code = validateInviteCode(body.inviteCode)
          const consumed = await repository.consumeInvite(await inviteCodeHash(code, env), role, now)
          assert(consumed, 403, 'invite_invalid', '邀请码无效或已过期。')
        }

        const recoveryCode = randomReadableCode('REC', 5, 4)
        const userId = crypto.randomUUID()
        await repository.createUser({
          id: userId,
          loginName: identity.display,
          loginNameNorm: identity.normalized,
          role,
          nickname: identity.display,
          realNameCipher: null,
          studentNumberCipher: await encryptPrivateText(studentNumber, env),
          studentNumberHash: await privateLookupHash(studentNumber, env),
          credential: await hashPassword(password, env),
          recoveryCodeHash: await recoveryCodeHash(recoveryCode, env),
          createdAt: now,
        })
        await repository.clearRateLimit(rateKey)
        const session = await createSession(repository, { id: userId, role }, env, now)
        const userRecord = await repository.findUserByLoginNorm(identity.normalized)
        await audit(repository, id, now, { actorUserId: userId, action: 'auth.register', targetType: 'user', targetId: userId, metadata: { role } })
        return response(request, env, id, {
          ok: true,
          authenticated: true,
          user: await publicUser(userRecord, env),
          csrfToken: session.csrfToken,
          recoveryCode,
        }, 201, { 'Set-Cookie': session.cookie })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/auth/login`) {
        assertAuthSecrets(env)
        const body = await readJson(request)
        const loginNameNorm = normalizeLoginName(body.nickname ?? body.loginName)
        const expectedRole = validateRole(body.role || 'student')
        const loginRate = await enforceRateLimit(repository, 'login', request, loginNameNorm, env, now, {
          windowMs: 15 * 60 * 1000,
          limit: LOGIN_ATTEMPT_LIMIT,
          blockMs: 15 * 60 * 1000,
        })
        const attemptsUsed = LOGIN_ATTEMPT_LIMIT - loginRate.remaining
        if (attemptsUsed > LOGIN_FREE_ATTEMPTS) await turnstileVerifier(body, request, env)
        const user = await repository.findUserByLoginNorm(loginNameNorm)
        const passwordOk = user ? await verifyPassword(String(body.password || ''), user, env) : false
        const roleMatches = user?.role === expectedRole || (expectedRole === 'engineer' && user?.role === 'owner')
        if (!user || !passwordOk || user.status !== 'active' || !roleMatches) {
          await audit(repository, id, now, { action: 'auth.login', outcome: 'denied', metadata: { role: expectedRole } })
          throw new ApiError(401, 'login_failed', '昵称、密码或账号类型不正确。')
        }
        await repository.clearRateLimit(loginRate.key)
        await repository.updateLastLogin(user.id, now)
        const session = await createSession(repository, user, env, now)
        await audit(repository, id, now, { actorUserId: user.id, action: 'auth.login', targetType: 'user', targetId: user.id })
        return response(request, env, id, {
          ok: true,
          authenticated: true,
          user: await publicUser(user, env),
          csrfToken: session.csrfToken,
        }, 200, { 'Set-Cookie': session.cookie })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/auth/recovery/reset`) {
        assertAuthSecrets(env)
        const body = await readJson(request)
        const loginNameNorm = normalizeLoginName(body.nickname ?? body.loginName)
        await enforceRateLimit(repository, 'recovery', request, loginNameNorm, env, now, {
          windowMs: 60 * 60 * 1000,
          limit: 3,
          blockMs: 60 * 60 * 1000,
        })
        await turnstileVerifier(body, request, env)
        const code = validateRecoveryCode(body.recoveryCode)
        const newPassword = validatePassword(body.newPassword)
        const codeHash = await recoveryCodeHash(code, env)
        const recovery = await repository.findRecovery(codeHash)
        if (!recovery || recovery.login_name_norm !== loginNameNorm || recovery.status !== 'active') {
          throw new ApiError(400, 'recovery_invalid', '找回信息不正确或已失效。')
        }
        await repository.resetPassword(recovery.user_id, codeHash, await hashPassword(newPassword, env), now)
        await audit(repository, id, now, { actorUserId: recovery.user_id, action: 'auth.recovery.reset', targetType: 'user', targetId: recovery.user_id })
        return response(request, env, id, { ok: true, message: '密码已更新，请重新登录。' })
      }

      if (request.method === 'GET' && pathname === `${API_PREFIX}/session`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now, false)
        if (!auth) return response(request, env, id, { ok: true, authenticated: false })
        return response(request, env, id, {
          ok: true,
          authenticated: true,
          user: await publicUser(auth.session, env),
          csrfToken: auth.csrfToken,
        })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/auth/logout`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireCsrf(request, auth)
        await repository.revokeSession(auth.tokenHash, now)
        await audit(repository, id, now, { actorUserId: auth.session.user_id, action: 'auth.logout', targetType: 'user', targetId: auth.session.user_id })
        return response(request, env, id, { ok: true }, 200, { 'Set-Cookie': clearSessionCookie(env) })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/auth/logout-all`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireCsrf(request, auth)
        await repository.revokeAllSessions(auth.session.user_id, now)
        await audit(repository, id, now, { actorUserId: auth.session.user_id, action: 'auth.logout_all', targetType: 'user', targetId: auth.session.user_id })
        return response(request, env, id, { ok: true }, 200, { 'Set-Cookie': clearSessionCookie(env) })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/auth/change-password`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireCsrf(request, auth)
        const body = await readJson(request)
        const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
        const newPassword = validatePassword(body.newPassword)
        const { key: rateKey } = await enforceRateLimit(
          repository,
          'password-change',
          request,
          auth.session.user_id,
          env,
          now,
          { windowMs: 30 * 60 * 1000, limit: 5, blockMs: 30 * 60 * 1000 }
        )
        const user = await repository.findUserByLoginNorm(normalizeLoginName(auth.session.login_name))
        const currentPasswordOk = user && currentPassword.length <= 128
          ? await verifyPassword(currentPassword, user, env)
          : false
        if (!currentPasswordOk) {
          await audit(repository, id, now, {
            actorUserId: auth.session.user_id,
            action: 'auth.password.change',
            targetType: 'user',
            targetId: auth.session.user_id,
            outcome: 'denied',
          })
          throw new ApiError(401, 'password_check_failed', '当前密码不正确。')
        }
        if (await verifyPassword(newPassword, user, env)) {
          throw new ApiError(400, 'password_unchanged', '新密码不能与当前密码相同。')
        }
        await repository.clearRateLimit(rateKey)
        await repository.changePassword(auth.session.user_id, await hashPassword(newPassword, env), now)
        await audit(repository, id, now, {
          actorUserId: auth.session.user_id,
          action: 'auth.password.change',
          targetType: 'user',
          targetId: auth.session.user_id,
        })
        return response(request, env, id, {
          ok: true,
          message: '密码已更新，请使用新密码重新登录。',
        }, 200, { 'Set-Cookie': clearSessionCookie(env) })
      }

      if (request.method === 'GET' && pathname === `${API_PREFIX}/me`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        return response(request, env, id, { ok: true, user: await publicUser(auth.session, env) })
      }

      if (request.method === 'PUT' && pathname === `${API_PREFIX}/me`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireCsrf(request, auth)
        const body = await readJson(request)
        const identity = validateAccountNickname(body.nickname)
        const conflictingUser = await repository.findUserByLoginNorm(identity.normalized)
        if (conflictingUser && conflictingUser.id !== auth.session.user_id) {
          throw new ApiError(409, 'nickname_unavailable', '这个昵称暂时不能使用。')
        }
        const studentNumber = auth.session.role === 'student'
          ? validateStudentNumber(body.studentNumber)
          : null
        const leaderboardOptIn = body.leaderboardOptIn === true
        await repository.updateProfile(auth.session.user_id, {
          loginName: identity.display,
          loginNameNorm: identity.normalized,
          nickname: identity.display,
          realNameCipher: null,
          studentNumberCipher: await encryptPrivateText(studentNumber, env),
          studentNumberHash: await privateLookupHash(studentNumber, env),
          leaderboardOptIn,
        }, now)
        const updated = await repository.findUserByLoginNorm(identity.normalized)
        await audit(repository, id, now, { actorUserId: auth.session.user_id, action: 'profile.update', targetType: 'user', targetId: auth.session.user_id })
        return response(request, env, id, { ok: true, user: await publicUser(updated, env) })
      }

      if (request.method === 'GET' && pathname === `${API_PREFIX}/save`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        const save = await repository.getSave(auth.session.user_id)
        return response(request, env, id, {
          ok: true,
          revision: Number(save?.revision || 0),
          data: save ? JSON.parse(save.data_json) : null,
          updatedAt: save?.updated_at || null,
        })
      }

      if (request.method === 'PUT' && pathname === `${API_PREFIX}/save`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireCsrf(request, auth)
        const body = await readJson(request)
        const baseRevision = validateRevision(body.baseRevision)
        const dataJson = validateSaveSnapshot(body.data)
        const result = await repository.putSave(auth.session.user_id, baseRevision, dataJson, now)
        if (!result.ok) {
          throw new ApiError(409, 'save_conflict', '云端已有较新的进度，请先读取后再决定。', {
            revision: result.revision,
            updatedAt: result.updatedAt,
          })
        }
        await audit(repository, id, now, { actorUserId: auth.session.user_id, action: 'save.write', targetType: 'game_save', targetId: auth.session.user_id, metadata: { revision: result.revision } })
        return response(request, env, id, { ok: true, revision: result.revision, updatedAt: result.updatedAt })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/owner/invites`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireCsrf(request, auth)
        requireRole(auth, 'owner')
        const body = await readJson(request)
        const invite = validateInviteRequest(body)
        const prefix = invite.role === 'teacher' ? 'TCH' : 'ENG'
        const code = randomReadableCode(prefix, 4, 4)
        const record = {
          id: crypto.randomUUID(),
          codeHash: await inviteCodeHash(code, env),
          role: invite.role,
          createdBy: auth.session.user_id,
          createdAt: now,
          expiresAt: now + invite.expiresInHours * 60 * 60 * 1000,
          maxUses: invite.maxUses,
        }
        await repository.createInvite(record)
        await audit(repository, id, now, { actorUserId: auth.session.user_id, action: 'invite.create', targetType: 'invite', targetId: record.id, metadata: { role: invite.role, maxUses: invite.maxUses } })
        return response(request, env, id, {
          ok: true,
          invite: {
            id: record.id,
            code,
            role: record.role,
            expiresAt: record.expiresAt,
            maxUses: record.maxUses,
          },
        }, 201)
      }

      if (request.method === 'GET' && pathname === `${API_PREFIX}/owner/invites`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'owner')
        return response(request, env, id, { ok: true, invites: await repository.listInvites() })
      }

      if (request.method === 'GET' && pathname === `${API_PREFIX}/owner/users`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'owner')
        const users = await repository.listUsers()
        return response(request, env, id, { ok: true, users: users.map(publicManagedUser) })
      }

      if (request.method === 'PUT' && ownerStatusMatch) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireCsrf(request, auth)
        requireRole(auth, 'owner')
        const targetUserId = validateResourceId(ownerStatusMatch[1], '用户')
        const body = await readJson(request)
        const status = validateAccountStatus(body.status)
        const updated = await repository.updateUserStatus(targetUserId, status, now)
        if (!updated) throw new ApiError(404, 'user_not_found', '账号不存在或不能修改。')
        await audit(repository, id, now, {
          actorUserId: auth.session.user_id,
          action: 'owner.user.status',
          targetType: 'user',
          targetId: targetUserId,
          metadata: { status },
        })
        return response(request, env, id, { ok: true, userId: targetUserId, status })
      }

      if (request.method === 'GET' && pathname === `${API_PREFIX}/owner/audit`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'owner')
        return response(request, env, id, { ok: true, events: await repository.listAuditEvents() })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/teacher/classes`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'teacher', 'owner')
        requireCsrf(request, auth)
        const body = await readJson(request)
        const classRecord = {
          id: crypto.randomUUID(),
          teacherUserId: auth.session.user_id,
          name: validateClassName(body.name),
          createdAt: now,
        }
        await repository.createClass(classRecord)
        await audit(repository, id, now, {
          actorUserId: auth.session.user_id,
          action: 'teacher.class.create',
          targetType: 'class',
          targetId: classRecord.id,
        })
        return response(request, env, id, {
          ok: true,
          class: publicClass({
            id: classRecord.id,
            teacher_user_id: classRecord.teacherUserId,
            name: classRecord.name,
            created_at: now,
            updated_at: now,
          }),
        }, 201)
      }

      if (request.method === 'GET' && (pathname === `${API_PREFIX}/teacher/classes` || pathname === `${API_PREFIX}/teacher/overview`)) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'teacher', 'owner')
        const teacherScope = auth.session.role === 'owner' ? null : auth.session.user_id
        const classes = await repository.listClassesForTeacher(teacherScope)
        return response(request, env, id, {
          ok: true,
          role: auth.session.role,
          classes: classes.map(publicClass),
        })
      }

      if (request.method === 'POST' && teacherClassMatch?.[2] === 'invites') {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'teacher', 'owner')
        requireCsrf(request, auth)
        const classId = validateResourceId(teacherClassMatch[1], '班级')
        const teacherScope = auth.session.role === 'owner' ? null : auth.session.user_id
        const classRecord = await repository.findClassForTeacher(classId, teacherScope)
        if (!classRecord) throw new ApiError(404, 'class_not_found', '班级不存在。')
        const body = await readJson(request)
        const invite = validateClassInviteRequest(body)
        const code = randomReadableCode('CLS', 4, 4)
        const record = {
          id: crypto.randomUUID(),
          classId,
          codeHash: await inviteCodeHash(code, env),
          createdBy: auth.session.user_id,
          createdAt: now,
          expiresAt: now + invite.expiresInHours * 60 * 60 * 1000,
          maxUses: invite.maxUses,
        }
        await repository.createClassInvite(record)
        await audit(repository, id, now, {
          actorUserId: auth.session.user_id,
          action: 'teacher.class.invite.create',
          targetType: 'class',
          targetId: classId,
          metadata: { maxUses: record.maxUses },
        })
        return response(request, env, id, {
          ok: true,
          invite: {
            id: record.id,
            code,
            classId,
            expiresAt: record.expiresAt,
            maxUses: record.maxUses,
          },
        }, 201)
      }

      if (request.method === 'POST' && teacherClassMatch?.[2] === 'assignments') {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'teacher', 'owner')
        requireCsrf(request, auth)
        const classId = validateResourceId(teacherClassMatch[1], '班级')
        const teacherScope = auth.session.role === 'owner' ? null : auth.session.user_id
        const classRecord = await repository.findClassForTeacher(classId, teacherScope)
        if (!classRecord) throw new ApiError(404, 'class_not_found', '班级不存在。')
        const assignment = validateAssignment(await readJson(request), now)
        const record = {
          id: crypto.randomUUID(),
          classId,
          createdBy: auth.session.user_id,
          ...assignment,
          createdAt: now,
        }
        await repository.createAssignment(record)
        await audit(repository, id, now, {
          actorUserId: auth.session.user_id,
          action: 'teacher.assignment.create',
          targetType: 'assignment',
          targetId: record.id,
          metadata: { classId, chapterId: record.chapterId, levelId: record.levelId },
        })
        return response(request, env, id, {
          ok: true,
          assignment: publicAssignment({
            id: record.id,
            title: record.title,
            chapter_id: record.chapterId,
            level_id: record.levelId,
            due_at: record.dueAt,
            status: 'active',
            created_at: now,
          }),
        }, 201)
      }

      if (request.method === 'GET' && teacherClassMatch?.[2] === 'overview') {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'teacher', 'owner')
        const classId = validateResourceId(teacherClassMatch[1], '班级')
        const teacherScope = auth.session.role === 'owner' ? null : auth.session.user_id
        const overview = await repository.getClassOverview(classId, teacherScope)
        if (!overview) throw new ApiError(404, 'class_not_found', '班级不存在。')
        return response(request, env, id, { ok: true, ...publicClassOverview(overview) })
      }

      if (request.method === 'POST' && pathname === `${API_PREFIX}/student/classes/join`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'student')
        requireCsrf(request, auth)
        const body = await readJson(request)
        const code = validateInviteCode(body.inviteCode)
        const invite = await repository.consumeClassInvite(await inviteCodeHash(code, env), now)
        if (!invite) throw new ApiError(403, 'class_invite_invalid', '班级邀请码无效或已过期。')
        await repository.addClassMember(invite.class_id, auth.session.user_id, now)
        await audit(repository, id, now, {
          actorUserId: auth.session.user_id,
          action: 'student.class.join',
          targetType: 'class',
          targetId: invite.class_id,
        })
        const classes = await repository.listClassesForStudent(auth.session.user_id)
        return response(request, env, id, { ok: true, classes: classes.map(publicStudentClass) })
      }

      if (request.method === 'GET' && pathname === `${API_PREFIX}/student/classes`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'student')
        const classes = await repository.listClassesForStudent(auth.session.user_id)
        return response(request, env, id, { ok: true, classes: classes.map(publicStudentClass) })
      }

      if (request.method === 'GET' && pathname === `${API_PREFIX}/engineer/health`) {
        assertAuthSecrets(env)
        const auth = await getAuth(request, repository, env, now)
        requireRole(auth, 'engineer', 'owner')
        return response(request, env, id, {
          ok: true,
          service: 'biology-review-api',
          version: 1,
          counts: await repository.getSystemCounts(now),
        })
      }

      throw new ApiError(404, 'not_found', '接口不存在。')
    } catch (error) {
      if (error instanceof ApiError) {
        const headers = {}
        if (error.status === 429 && error.details?.retryAfterSeconds) {
          headers['Retry-After'] = String(error.details.retryAfterSeconds)
        }
        return response(request, env, id, {
          ok: false,
          error: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        }, error.status, headers)
      }
      console.error('api_unhandled_error', { requestId: id, message: error?.message })
      return response(request, env, id, {
        ok: false,
        error: 'internal_error',
        message: '服务暂时不可用，请稍后再试。',
      }, 500)
    }
  }
}

export const handleApiRequest = createApiHandler()
