import { getBearerToken, getGameKv, json, verifySessionToken } from './_shared.js'

function storageKey(openid) {
  return `bio-game:save:${openid}`
}

function requireSession(request) {
  const token = getBearerToken(request)
  const session = verifySessionToken(token)
  if (!session.ok) return session
  return session
}

export const onRequestGet = async ({ request }) => {
  const session = requireSession(request)
  if (!session.ok) return json(session, 401)

  const kv = getGameKv()
  if (!kv) {
    return json({
      ok: false,
      error: 'KV_NOT_BOUND',
      message: 'EdgeOne KV 还没有绑定到变量 bio_game_kv,云端存档暂不可用。',
    }, 501)
  }

  const raw = await kv.get(storageKey(session.payload.sub))
  const record = raw ? JSON.parse(raw) : null
  return json({ ok: true, data: record?.data || null, updatedAt: record?.updatedAt || null })
}

export const onRequestPost = async ({ request }) => {
  const session = requireSession(request)
  if (!session.ok) return json(session, 401)

  const kv = getGameKv()
  if (!kv) {
    return json({
      ok: false,
      error: 'KV_NOT_BOUND',
      message: 'EdgeOne KV 还没有绑定到变量 bio_game_kv,云端存档暂不可用。',
    }, 501)
  }

  const body = await request.json()
  const record = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    data: body.data,
  }
  await kv.put(storageKey(session.payload.sub), JSON.stringify(record))
  return json({ ok: true, updatedAt: record.updatedAt })
}
