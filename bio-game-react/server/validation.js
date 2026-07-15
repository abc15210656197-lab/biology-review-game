import { ApiError } from './errors.js'

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/u
const LOGIN_PATTERN = /^[\p{L}\p{N}_-]+$/u
const STUDENT_NUMBER_PATTERN = /^[\p{L}\p{N}_.-]+$/u
const CONTENT_ID_PATTERN = /^[A-Za-z0-9_-]+$/
const ROLES = new Set(['student', 'teacher', 'engineer'])

function cleanText(value) {
  return typeof value === 'string' ? value.normalize('NFKC').trim() : ''
}

function validateDisplayText(value, label, min, max, required = true) {
  const cleaned = cleanText(value)
  if (!cleaned && !required) return null
  if (cleaned.length < min || cleaned.length > max || CONTROL_CHARACTERS.test(cleaned)) {
    throw new ApiError(400, 'invalid_input', `${label}格式不正确。`)
  }
  return cleaned
}

export function normalizeLoginName(value) {
  return cleanText(value).toLocaleLowerCase('zh-CN')
}

export function validateLoginName(value) {
  const display = validateDisplayText(value, '登录名', 2, 24)
  if (!LOGIN_PATTERN.test(display)) {
    throw new ApiError(400, 'invalid_input', '登录名只能使用中文、字母、数字、下划线或短横线。')
  }
  return { display, normalized: normalizeLoginName(display) }
}

export function validateAccountNickname(value) {
  const display = validateDisplayText(value, '昵称', 2, 20)
  if (!LOGIN_PATTERN.test(display)) {
    throw new ApiError(400, 'invalid_input', '昵称只能使用中文、字母、数字、下划线或短横线。')
  }
  return { display, normalized: normalizeLoginName(display) }
}

export function validateNickname(value) {
  return validateDisplayText(value, '昵称', 1, 20)
}

export function validateRealName(value) {
  return validateDisplayText(value, '姓名', 1, 30, false)
}

export function normalizeStudentNumber(value) {
  return cleanText(value).replace(/\s+/g, '').toLocaleUpperCase('zh-CN')
}

export function validateStudentNumber(value) {
  const normalized = normalizeStudentNumber(value)
  if (!normalized) return null
  if (normalized.length < 4 || normalized.length > 40 || !STUDENT_NUMBER_PATTERN.test(normalized)) {
    throw new ApiError(400, 'invalid_input', '学籍号格式不正确。')
  }
  return normalized
}

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 128 || CONTROL_CHARACTERS.test(value)) {
    throw new ApiError(400, 'invalid_input', '密码不能为空，且不能超过 128 个字符。')
  }
  return value
}

export function validateRole(value) {
  if (!ROLES.has(value)) throw new ApiError(400, 'invalid_role', '请选择正确的账号类型。')
  return value
}

export function validateInviteCode(value) {
  const code = cleanText(value).toLocaleUpperCase('zh-CN')
  if (code.length < 12 || code.length > 80) {
    throw new ApiError(403, 'invite_invalid', '邀请码无效或已过期。')
  }
  return code
}

export function validatePrivilegedInviteCode(value) {
  const code = cleanText(value)
  if (code.length !== 6) {
    throw new ApiError(403, 'invite_invalid', '邀请码不正确。')
  }
  return code
}

export function validateRecoveryCode(value) {
  const code = cleanText(value).toLocaleUpperCase('zh-CN')
  if (code.length < 20 || code.length > 100) {
    throw new ApiError(400, 'recovery_invalid', '找回信息不正确或已失效。')
  }
  return code
}

export function validateSaveSnapshot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'invalid_save', '存档格式不正确。')
  }
  if (value.schemaVersion !== 1) {
    throw new ApiError(400, 'invalid_save', '存档版本暂不支持。')
  }
  const serialized = JSON.stringify(value)
  if (new TextEncoder().encode(serialized).byteLength > 250000) {
    throw new ApiError(413, 'save_too_large', '存档内容过大。')
  }
  return serialized
}

export function validateRevision(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ApiError(400, 'invalid_revision', '存档版本不正确。')
  }
  return value
}

export function validateInviteRequest(body) {
  const role = body?.role
  if (role !== 'teacher' && role !== 'engineer') {
    throw new ApiError(400, 'invalid_role', '只能签发老师或工程师邀请码。')
  }
  const expiresInHours = Number(body?.expiresInHours ?? 72)
  const maxUses = Number(body?.maxUses ?? 1)
  if (!Number.isInteger(expiresInHours) || expiresInHours < 1 || expiresInHours > 720) {
    throw new ApiError(400, 'invalid_input', '邀请码有效期需为 1–720 小时。')
  }
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 50) {
    throw new ApiError(400, 'invalid_input', '邀请码使用次数需为 1–50 次。')
  }
  return { role, expiresInHours, maxUses }
}

export function validateClassName(value) {
  return validateDisplayText(value, '班级名称', 1, 40)
}

export function validateResourceId(value, label = '资源') {
  const id = cleanText(value)
  if (id.length < 1 || id.length > 80 || !CONTENT_ID_PATTERN.test(id)) {
    throw new ApiError(400, 'invalid_input', `${label}编号格式不正确。`)
  }
  return id
}

export function validateAssignment(body, now = Date.now()) {
  const title = validateDisplayText(body?.title, '任务名称', 1, 60)
  const chapterId = validateResourceId(body?.chapterId, '章节')
  const levelId = validateResourceId(body?.levelId, '关卡')
  let dueAt = null
  if (body?.dueAt !== undefined && body?.dueAt !== null && body?.dueAt !== '') {
    dueAt = Number(body.dueAt)
    const maxDueAt = now + 366 * 24 * 60 * 60 * 1000
    if (!Number.isSafeInteger(dueAt) || dueAt <= now || dueAt > maxDueAt) {
      throw new ApiError(400, 'invalid_input', '截止时间必须在未来一年内。')
    }
  }
  return { title, chapterId, levelId, dueAt }
}

export function validateClassInviteRequest(body) {
  const expiresInHours = Number(body?.expiresInHours ?? 168)
  const maxUses = Number(body?.maxUses ?? 50)
  if (!Number.isInteger(expiresInHours) || expiresInHours < 1 || expiresInHours > 720) {
    throw new ApiError(400, 'invalid_input', '班级邀请码有效期需为 1–720 小时。')
  }
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 200) {
    throw new ApiError(400, 'invalid_input', '班级邀请码使用次数需为 1–200 次。')
  }
  return { expiresInHours, maxUses }
}

export function validateAccountStatus(value) {
  if (value !== 'active' && value !== 'suspended') {
    throw new ApiError(400, 'invalid_input', '账号状态不正确。')
  }
  return value
}
