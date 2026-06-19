import { createSessionToken, env, json, maskId, readState, redirect } from './_shared.js'

export const onRequestGet = async ({ request }) => {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = readState(url.searchParams.get('state'))
  const returnTo = state.returnTo || '#/'
  const appid = env('WECHAT_APPID')
  const secret = env('WECHAT_APPSECRET')

  function backWithError(message) {
    const target = new URL(url.origin)
    target.hash = `/auth/callback?error=${encodeURIComponent(message)}&returnTo=${encodeURIComponent(returnTo)}`
    return redirect(target.toString())
  }

  if (!code) return backWithError('微信没有返回授权 code。')
  if (!appid || !secret) return backWithError('服务端缺少 WECHAT_APPID 或 WECHAT_APPSECRET。')

  const tokenUrl = new URL('https://api.weixin.qq.com/sns/oauth2/access_token')
  tokenUrl.searchParams.set('appid', appid)
  tokenUrl.searchParams.set('secret', secret)
  tokenUrl.searchParams.set('code', code)
  tokenUrl.searchParams.set('grant_type', 'authorization_code')

  const response = await fetch(tokenUrl)
  const data = await response.json()
  if (!response.ok || data.errcode || !data.openid) {
    return json({
      ok: false,
      error: 'WECHAT_TOKEN_EXCHANGE_FAILED',
      message: data.errmsg || '微信授权换取 openid 失败。',
      detail: data,
    }, 502)
  }

  let token
  try {
    token = createSessionToken({ openid: data.openid })
  } catch (error) {
    return backWithError(error.message)
  }

  const target = new URL(url.origin)
  target.hash = `/auth/callback?token=${encodeURIComponent(token)}&uid=${encodeURIComponent(maskId(data.openid))}&returnTo=${encodeURIComponent(returnTo)}`
  return redirect(target.toString())
}
