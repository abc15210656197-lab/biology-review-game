import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, XCircle } from 'lucide-react'
import { createMockSession, saveAuthSession } from '../utils/auth.js'
import { useDnaStage } from '../context/DnaStageContext.jsx'

export default function AuthCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { setStageMode } = useDnaStage()
  const [message, setMessage] = useState('正在完成微信登录...')
  const [ok, setOk] = useState(false)
  const returnTo = useMemo(() => params.get('returnTo') || '#/', [params])

  useEffect(() => {
    setStageMode('utility')
  }, [setStageMode])

  useEffect(() => {
    const error = params.get('error')
    const token = params.get('token')
    const mock = params.get('mock')
    const userId = params.get('uid')

    if (error) {
      setOk(false)
      setMessage(error)
      return
    }

    if (mock === '1') {
      saveAuthSession(createMockSession())
      setOk(true)
      setMessage('模拟微信登录完成。')
      return
    }

    if (!token) {
      setOk(false)
      setMessage('没有收到微信登录令牌,请回首页重试。')
      return
    }

    saveAuthSession({
      token,
      userId: userId || 'wechat-user',
      displayName: '微信用户',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    })
    setOk(true)
    setMessage('微信登录完成。')
  }, [params])

  function goBack() {
    if (returnTo.startsWith('#')) {
      window.location.href = returnTo
      return
    }
    navigate('/')
  }

  return (
    <div className="page auth-callback-page">
      <section className="auth-result card">
        {ok ? <CheckCircle2 size={42} /> : <XCircle size={42} />}
        <h1>{ok ? '登录成功' : '登录未完成'}</h1>
        <p>{message}</p>
        <button type="button" className="btn btn-primary" onClick={goBack}>
          回到游戏
        </button>
        <Link to="/" className="btn btn-ghost">返回首页</Link>
      </section>
    </div>
  )
}
