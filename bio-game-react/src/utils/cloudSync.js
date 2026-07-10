import { applyGameDataSnapshot, getGameDataSnapshot } from './storage.js'
import { apiSave, apiLoad } from './cloudBackend.js'

// 把本机学习数据打包上传到云端（或本地假云端）
export async function pushCloudSave(token) {
  return apiSave(token, getGameDataSnapshot())
}

// 从云端读取学习数据并覆盖到本机
export async function pullCloudSave(token) {
  const body = await apiLoad(token)
  if (body.data) applyGameDataSnapshot(body.data)
  return body
}
