import assert from 'node:assert/strict'
import test from 'node:test'
import { createApiHandler } from '../app.js'
import { ApiError } from '../errors.js'
import { MemoryRepository } from '../testing/memoryRepository.js'

const origin = 'https://biology-review-game.pages.dev'
const env = {
  ENVIRONMENT: 'test',
  APP_ORIGINS: origin,
  PASSWORD_ITERATIONS: '1200',
  PASSWORD_PEPPER: 'test-password-pepper-32-characters',
  CSRF_SECRET: 'test-csrf-secret-32-characters-long',
  INVITE_HMAC_SECRET: 'test-invite-secret-32-characters',
  RECOVERY_HMAC_SECRET: 'test-recovery-secret-32-characters',
  PII_ENCRYPTION_KEY: 'test-pii-encryption-key-32-characters',
  PII_HMAC_SECRET: 'test-pii-hmac-secret-32-characters',
  RATE_LIMIT_SECRET: 'test-rate-limit-secret-32-characters',
  OWNER_BOOTSTRAP_TOKEN: 'test-owner-bootstrap-token-32-characters',
}

function setup(options = {}) {
  const repository = new MemoryRepository()
  let clock = 1_720_000_000_000
  const handler = createApiHandler({
    repositoryFactory: () => repository,
    now: () => clock,
    turnstileVerifier: options.turnstileVerifier,
  })

  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {})
    if (options.body !== undefined) headers.set('Content-Type', 'application/json')
    if (options.origin !== false) headers.set('Origin', origin)
    if (options.cookie) headers.set('Cookie', options.cookie)
    if (options.csrf) headers.set('X-CSRF-Token', options.csrf)
    const response = await handler(new Request(`${origin}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    }), env)
    const payload = response.status === 204 ? null : await response.json()
    return { response, payload }
  }

  return {
    api,
    repository,
    advance(ms) { clock += ms },
  }
}

function cookieFrom(response) {
  return response.headers.get('Set-Cookie')?.split(';')[0] || ''
}

const studentRegistration = {
  role: 'student',
  nickname: '细胞观察员',
  studentNumber: 'STU-2026-001',
  password: 'correct horse battery staple',
}

test('health exposes readiness without leaking configuration values', async () => {
  const { api } = setup()
  const { response, payload } = await api('/api/v1/health', { origin: false })
  assert.equal(response.status, 200)
  assert.equal(payload.database, 'connected')
  assert.equal(payload.authConfigured, true)
  assert.equal(JSON.stringify(payload).includes(env.PASSWORD_PEPPER), false)
})

test('student registration uses HttpOnly cookie and versioned save conflicts', async () => {
  const { api } = setup()
  const registered = await api('/api/v1/auth/register', {
    method: 'POST',
    body: studentRegistration,
  })
  assert.equal(registered.response.status, 201)
  assert.equal(registered.payload.user.role, 'student')
  assert.equal(registered.payload.user.nickname, studentRegistration.nickname)
  assert.equal('loginName' in registered.payload.user, false)
  assert.equal('realName' in registered.payload.user, false)
  assert.match(registered.payload.recoveryCode, /^REC-/)
  assert.equal('token' in registered.payload, false)
  assert.match(registered.response.headers.get('Set-Cookie'), /HttpOnly/)
  const cookie = cookieFrom(registered.response)

  const session = await api('/api/v1/session', { cookie })
  assert.equal(session.payload.authenticated, true)
  assert.equal(session.payload.user.studentNumber, studentRegistration.studentNumber)

  const snapshot = {
    schemaVersion: 1,
    progress: { completedChapters: ['approach_cell'], totalAnswered: 5, totalCorrect: 4 },
    wrongQuestions: [],
    highScores: {},
    achievements: [],
    settings: { sound: false },
  }
  const firstSave = await api('/api/v1/save', {
    method: 'PUT',
    cookie,
    csrf: session.payload.csrfToken,
    body: { baseRevision: 0, data: snapshot },
  })
  assert.equal(firstSave.response.status, 200)
  assert.equal(firstSave.payload.revision, 1)

  const conflict = await api('/api/v1/save', {
    method: 'PUT',
    cookie,
    csrf: session.payload.csrfToken,
    body: { baseRevision: 0, data: snapshot },
  })
  assert.equal(conflict.response.status, 409)
  assert.equal(conflict.payload.error, 'save_conflict')
  assert.equal(conflict.payload.details.revision, 1)

  const loaded = await api('/api/v1/save', { cookie })
  assert.equal(loaded.payload.revision, 1)
  assert.deepEqual(loaded.payload.data.progress, snapshot.progress)
})

test('normal login skips Turnstile and repeated failures request a challenge', async () => {
  let challengeCalls = 0
  const { api } = setup({
    turnstileVerifier: async (body) => {
      challengeCalls += 1
      if (body.turnstileToken !== 'verified') {
        throw new ApiError(400, 'turnstile_required', '请完成人机验证。')
      }
    },
  })
  const registered = await api('/api/v1/auth/register', {
    method: 'POST',
    body: { ...studentRegistration, turnstileToken: 'verified' },
  })
  assert.equal(registered.response.status, 201)

  const normalLogin = await api('/api/v1/auth/login', {
    method: 'POST',
    body: {
      role: 'student',
      nickname: studentRegistration.nickname,
      password: studentRegistration.password,
    },
  })
  assert.equal(normalLogin.response.status, 200)
  assert.equal(challengeCalls, 1)

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const failed = await api('/api/v1/auth/login', {
      method: 'POST',
      body: {
        role: 'student',
        nickname: studentRegistration.nickname,
        password: 'wrong password for this account',
      },
    })
    assert.equal(failed.response.status, 401)
  }

  const challenge = await api('/api/v1/auth/login', {
    method: 'POST',
    body: {
      role: 'student',
      nickname: studentRegistration.nickname,
      password: studentRegistration.password,
    },
  })
  assert.equal(challenge.response.status, 400)
  assert.equal(challenge.payload.error, 'turnstile_required')

  const verifiedLogin = await api('/api/v1/auth/login', {
    method: 'POST',
    body: {
      role: 'student',
      nickname: studentRegistration.nickname,
      password: studentRegistration.password,
      turnstileToken: 'verified',
    },
  })
  assert.equal(verifiedLogin.response.status, 200)
  assert.equal(challengeCalls, 3)
})

test('owner issues role-bound invite and teacher cannot use engineer endpoint', async () => {
  const { api } = setup()
  const owner = await api('/api/v1/bootstrap/owner', {
    method: 'POST',
    headers: { 'X-Bootstrap-Token': env.OWNER_BOOTSTRAP_TOKEN },
    body: {
      loginName: 'system_owner',
      nickname: '系统所有者',
      password: 'owner password only for this test',
    },
  })
  assert.equal(owner.response.status, 201)
  const ownerCookie = cookieFrom(owner.response)

  const issued = await api('/api/v1/owner/invites', {
    method: 'POST',
    cookie: ownerCookie,
    csrf: owner.payload.csrfToken,
    body: { role: 'teacher', expiresInHours: 24, maxUses: 1 },
  })
  assert.equal(issued.response.status, 201)
  assert.match(issued.payload.invite.code, /^TCH-/)

  const teacher = await api('/api/v1/auth/register', {
    method: 'POST',
    body: {
      role: 'teacher',
      nickname: '生物老师',
      password: 'teacher password unique to this site',
      inviteCode: issued.payload.invite.code,
    },
  })
  assert.equal(teacher.response.status, 201)
  const teacherCookie = cookieFrom(teacher.response)

  const overview = await api('/api/v1/teacher/overview', { cookie: teacherCookie })
  assert.equal(overview.response.status, 200)

  const engineerDenied = await api('/api/v1/engineer/health', { cookie: teacherCookie })
  assert.equal(engineerDenied.response.status, 403)

  const reused = await api('/api/v1/auth/register', {
    method: 'POST',
    body: {
      role: 'teacher',
      nickname: '另一位老师',
      password: 'another unique teacher password',
      inviteCode: issued.payload.invite.code,
    },
  })
  assert.equal(reused.response.status, 403)
  assert.equal(reused.payload.error, 'invite_invalid')
})

test('recovery code revokes old password and is single use', async () => {
  const { api } = setup()
  const registered = await api('/api/v1/auth/register', {
    method: 'POST',
    body: studentRegistration,
  })
  const recoveryCode = registered.payload.recoveryCode

  const reset = await api('/api/v1/auth/recovery/reset', {
    method: 'POST',
    body: {
      nickname: studentRegistration.nickname,
      recoveryCode,
      newPassword: 'a completely new student password',
    },
  })
  assert.equal(reset.response.status, 200)

  const oldLogin = await api('/api/v1/auth/login', {
    method: 'POST',
    body: {
      role: 'student',
      nickname: studentRegistration.nickname,
      password: studentRegistration.password,
    },
  })
  assert.equal(oldLogin.response.status, 401)

  const newLogin = await api('/api/v1/auth/login', {
    method: 'POST',
    body: {
      role: 'student',
      nickname: studentRegistration.nickname,
      password: 'a completely new student password',
    },
  })
  assert.equal(newLogin.response.status, 200)

  const secondReset = await api('/api/v1/auth/recovery/reset', {
    method: 'POST',
    body: {
      nickname: studentRegistration.nickname,
      recoveryCode,
      newPassword: 'yet another password for this account',
    },
  })
  assert.equal(secondReset.response.status, 400)
})

test('state-changing authenticated requests require CSRF token', async () => {
  const { api } = setup()
  const registered = await api('/api/v1/auth/register', {
    method: 'POST',
    body: studentRegistration,
  })
  const cookie = cookieFrom(registered.response)
  const denied = await api('/api/v1/save', {
    method: 'PUT',
    cookie,
    body: {
      baseRevision: 0,
      data: { schemaVersion: 1 },
    },
  })
  assert.equal(denied.response.status, 403)
  assert.equal(denied.payload.error, 'csrf_failed')
})

test('password change revokes every old session and rejects the previous password', async () => {
  const { api } = setup()
  const registered = await api('/api/v1/auth/register', {
    method: 'POST',
    body: studentRegistration,
  })
  const cookie = cookieFrom(registered.response)
  const changed = await api('/api/v1/auth/change-password', {
    method: 'POST',
    cookie,
    csrf: registered.payload.csrfToken,
    body: {
      currentPassword: studentRegistration.password,
      newPassword: 'new password unique to this biology game',
    },
  })
  assert.equal(changed.response.status, 200)
  assert.match(changed.response.headers.get('Set-Cookie'), /Max-Age=0/)

  const oldSession = await api('/api/v1/session', { cookie })
  assert.equal(oldSession.payload.authenticated, false)

  const oldPassword = await api('/api/v1/auth/login', {
    method: 'POST',
    body: {
      role: 'student',
      nickname: studentRegistration.nickname,
      password: studentRegistration.password,
    },
  })
  assert.equal(oldPassword.response.status, 401)

  const newPassword = await api('/api/v1/auth/login', {
    method: 'POST',
    body: {
      role: 'student',
      nickname: studentRegistration.nickname,
      password: 'new password unique to this biology game',
    },
  })
  assert.equal(newPassword.response.status, 200)
})

test('teacher class ownership blocks horizontal access while students can join by invite', async () => {
  const { api } = setup()
  const owner = await api('/api/v1/bootstrap/owner', {
    method: 'POST',
    headers: { 'X-Bootstrap-Token': env.OWNER_BOOTSTRAP_TOKEN },
    body: {
      loginName: 'class_owner',
      nickname: 'System Owner',
      password: 'owner password only for class tests',
    },
  })
  const ownerCookie = cookieFrom(owner.response)

  async function registerTeacher(loginName) {
    const issued = await api('/api/v1/owner/invites', {
      method: 'POST',
      cookie: ownerCookie,
      csrf: owner.payload.csrfToken,
      body: { role: 'teacher', expiresInHours: 24, maxUses: 1 },
    })
    const teacher = await api('/api/v1/auth/register', {
      method: 'POST',
      body: {
        role: 'teacher',
        nickname: loginName,
        password: `unique password for ${loginName}`,
        inviteCode: issued.payload.invite.code,
      },
    })
    return { ...teacher, cookie: cookieFrom(teacher.response) }
  }

  const teacherA = await registerTeacher('teacher_alpha')
  const teacherB = await registerTeacher('teacher_beta')
  const classCreated = await api('/api/v1/teacher/classes', {
    method: 'POST',
    cookie: teacherA.cookie,
    csrf: teacherA.payload.csrfToken,
    body: { name: 'Class Alpha' },
  })
  assert.equal(classCreated.response.status, 201)
  const classId = classCreated.payload.class.id

  const classInvite = await api(`/api/v1/teacher/classes/${classId}/invites`, {
    method: 'POST',
    cookie: teacherA.cookie,
    csrf: teacherA.payload.csrfToken,
    body: { expiresInHours: 24, maxUses: 10 },
  })
  assert.equal(classInvite.response.status, 201)
  assert.match(classInvite.payload.invite.code, /^CLS-/)

  const student = await api('/api/v1/auth/register', {
    method: 'POST',
    body: studentRegistration,
  })
  const studentCookie = cookieFrom(student.response)
  const joined = await api('/api/v1/student/classes/join', {
    method: 'POST',
    cookie: studentCookie,
    csrf: student.payload.csrfToken,
    body: { inviteCode: classInvite.payload.invite.code },
  })
  assert.equal(joined.response.status, 200)
  assert.equal(joined.payload.classes[0].id, classId)

  const assignment = await api(`/api/v1/teacher/classes/${classId}/assignments`, {
    method: 'POST',
    cookie: teacherA.cookie,
    csrf: teacherA.payload.csrfToken,
    body: {
      title: 'Review cells',
      chapterId: 'chapter_1',
      levelId: 'level_1',
    },
  })
  assert.equal(assignment.response.status, 201)

  const overview = await api(`/api/v1/teacher/classes/${classId}/overview`, {
    cookie: teacherA.cookie,
  })
  assert.equal(overview.response.status, 200)
  assert.equal(overview.payload.members.length, 1)
  assert.equal(overview.payload.members[0].nickname, studentRegistration.nickname)
  assert.equal('loginName' in overview.payload.members[0], false)
  assert.equal(overview.payload.assignments.length, 1)
  assert.equal('realName' in overview.payload.members[0], false)
  assert.equal('studentNumber' in overview.payload.members[0], false)

  const crossTeacherRead = await api(`/api/v1/teacher/classes/${classId}/overview`, {
    cookie: teacherB.cookie,
  })
  assert.equal(crossTeacherRead.response.status, 404)

  const crossTeacherWrite = await api(`/api/v1/teacher/classes/${classId}/invites`, {
    method: 'POST',
    cookie: teacherB.cookie,
    csrf: teacherB.payload.csrfToken,
    body: { expiresInHours: 24, maxUses: 1 },
  })
  assert.equal(crossTeacherWrite.response.status, 404)
})

test('owner can suspend an account without exposing private profile fields', async () => {
  const { api } = setup()
  const owner = await api('/api/v1/bootstrap/owner', {
    method: 'POST',
    headers: { 'X-Bootstrap-Token': env.OWNER_BOOTSTRAP_TOKEN },
    body: {
      loginName: 'status_owner',
      nickname: 'Status Owner',
      password: 'owner password only for status tests',
    },
  })
  const ownerCookie = cookieFrom(owner.response)
  const student = await api('/api/v1/auth/register', {
    method: 'POST',
    body: studentRegistration,
  })
  const studentCookie = cookieFrom(student.response)

  const users = await api('/api/v1/owner/users', { cookie: ownerCookie })
  assert.equal(users.response.status, 200)
  const managedStudent = users.payload.users.find((item) => item.id === student.payload.user.id)
  assert.equal(managedStudent.nickname, studentRegistration.nickname)
  assert.equal('loginName' in managedStudent, false)
  assert.equal('realName' in managedStudent, false)
  assert.equal('studentNumber' in managedStudent, false)

  const suspended = await api(`/api/v1/owner/users/${student.payload.user.id}/status`, {
    method: 'PUT',
    cookie: ownerCookie,
    csrf: owner.payload.csrfToken,
    body: { status: 'suspended' },
  })
  assert.equal(suspended.response.status, 200)

  const session = await api('/api/v1/session', { cookie: studentCookie })
  assert.equal(session.payload.authenticated, false)

  const ownerProtected = await api(`/api/v1/owner/users/${owner.payload.user.id}/status`, {
    method: 'PUT',
    cookie: ownerCookie,
    csrf: owner.payload.csrfToken,
    body: { status: 'suspended' },
  })
  assert.equal(ownerProtected.response.status, 404)
})
