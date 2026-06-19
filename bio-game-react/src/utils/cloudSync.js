import { applyGameDataSnapshot, getGameDataSnapshot } from './storage.js'
import { buildApiUrl } from './auth.js'

async function parseResponse(response) {
  const text = await response.text()
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    return { ok: false, message: text || '接口返回格式不是 JSON' }
  }
}

export async function pushCloudSave(token) {
  const response = await fetch(buildApiUrl('/progress'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: getGameDataSnapshot() }),
  })
  const body = await parseResponse(response)
  if (!response.ok || body.ok === false) {
    throw new Error(body.message || body.error || '云端保存失败')
  }
  return body
}

export async function pullCloudSave(token) {
  const response = await fetch(buildApiUrl('/progress'), {
    headers: { Authorization: `Bearer ${token}` },
  })
  const body = await parseResponse(response)
  if (!response.ok || body.ok === false) {
    throw new Error(body.message || body.error || '云端读取失败')
  }
  if (body.data) applyGameDataSnapshot(body.data)
  return body
}
