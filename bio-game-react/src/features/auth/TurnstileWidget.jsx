import { useEffect, useRef } from 'react'

const SCRIPT_ID = 'bio-game-turnstile-script'
const DEFAULT_SITE_KEY = '0x4AAAAAAD1w28IuI5omv6d_'
const TEST_SITE_KEY = '1x00000000000000000000AA'

function ensureScript() {
  if (window.turnstile) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID)
    if (existing) {
      existing.addEventListener('load', resolve, { once: true })
      existing.addEventListener('error', reject, { once: true })
      return
    }
    const script = document.createElement('script')
    script.id = SCRIPT_ID
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
    script.addEventListener('load', resolve, { once: true })
    script.addEventListener('error', reject, { once: true })
    document.head.appendChild(script)
  })
}

export default function TurnstileWidget({ onToken }) {
  const containerRef = useRef(null)
  const widgetRef = useRef(null)
  const localHostname = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
  const siteKey = import.meta.env.DEV || localHostname
    ? TEST_SITE_KEY
    : (import.meta.env.VITE_TURNSTILE_SITE_KEY || DEFAULT_SITE_KEY)

  useEffect(() => {
    onToken('')
    if (!siteKey || !containerRef.current) return undefined
    let cancelled = false
    ensureScript().then(() => {
      if (cancelled || !containerRef.current || !window.turnstile) return
      widgetRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: 'dark',
        size: 'flexible',
        callback: (token) => onToken(token),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      })
    }).catch(() => onToken(''))
    return () => {
      cancelled = true
      if (widgetRef.current != null && window.turnstile) {
        window.turnstile.remove(widgetRef.current)
      }
    }
  }, [onToken, siteKey])

  return <div ref={containerRef} className="account-turnstile" />
}
