import { env, getGameKv, json } from './_shared.js'

export const onRequestGet = async () => json({
  ok: true,
  wechatConfigured: Boolean(env('WECHAT_APPID') && env('WECHAT_APPSECRET')),
  sessionSecretConfigured: Boolean(env('SESSION_SECRET')),
  kvBound: Boolean(getGameKv()),
})
