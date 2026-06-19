import { createState, env, json, redirect } from './_shared.js'

export const onRequestGet = async ({ request }) => {
  const url = new URL(request.url)
  const appid = env('WECHAT_APPID')
  const returnTo = url.searchParams.get('returnTo') || '#/'

  if (!appid) {
    return json({
      ok: false,
      error: 'WECHAT_APPID_MISSING',
      message: '服务端还没有配置 WECHAT_APPID,请先在 EdgeOne 环境变量中配置微信 AppID。',
      mockCallback: `${url.origin}/#/auth/callback?mock=1&returnTo=${encodeURIComponent(returnTo)}`,
    }, 503)
  }

  const redirectUri = env('WECHAT_REDIRECT_URI', `${url.origin}/api/wechat-callback`)
  const scope = env('WECHAT_SCOPE', 'snsapi_base')
  const state = createState({ returnTo })
  const authUrl = new URL('https://open.weixin.qq.com/connect/oauth2/authorize')
  authUrl.searchParams.set('appid', appid)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', scope)
  authUrl.searchParams.set('state', state)

  return redirect(`${authUrl.toString()}#wechat_redirect`)
}
