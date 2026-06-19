import { useMemo, useState } from 'react'
import { Cloud, LogIn, LogOut, RefreshCw, Smartphone, UserCheck } from 'lucide-react'
import { clearAuthSession, createMockSession, getAuthSession, getWechatLoginUrl, maskUserId, saveAuthSession } from '../utils/auth.js'
import { pullCloudSave, pushCloudSave } from '../utils/cloudSync.js'

export default function AuthPanel({ onDataChanged }) {
  const [session, setSession] = useState(() => getAuthSession())
  const [status, setStatus] = useState('')
  const allowMock = import.meta.env.DEV || import.meta.env.VITE_ALLOW_MOCK_AUTH === '1'
  const userLabel = useMemo(() => maskUserId(session?.userId), [session])

  function refreshSession() {
    const next = getAuthSession()
    setSession(next)
    return next
  }

  function loginWithWechat() {
    window.location.href = getWechatLoginUrl()
  }

  function mockLogin() {
    const next = createMockSession()
    saveAuthSession(next)
    setSession(next)
    setStatus('已进入模拟微信登录状态,可本地测试界面。')
  }

  function logout() {
    clearAuthSession()
    setSession(null)
    setStatus('已退出微信登录。')
  }

  async function syncToCloud() {
    const current = refreshSession()
    if (!current?.token) {
      setStatus('请先微信登录。')
      return
    }
    try {
      setStatus('正在上传本机进度...')
      await pushCloudSave(current.token)
      setStatus('本机进度已提交到云端。')
    } catch (error) {
      setStatus(error.message)
    }
  }

  async function restoreFromCloud() {
    const current = refreshSession()
    if (!current?.token) {
      setStatus('请先微信登录。')
      return
    }
    try {
      setStatus('正在读取云端进度...')
      const result = await pullCloudSave(current.token)
      setStatus(result.data ? '已用云端进度更新本机。' : '云端还没有保存过进度。')
      onDataChanged?.()
    } catch (error) {
      setStatus(error.message)
    }
  }

  return (
    <section className="auth-panel card">
      <div className="auth-main">
        <span className="auth-icon"><Smartphone size={22} /></span>
        <div>
          <h2>{session ? '微信已授权' : '微信授权登录'}</h2>
          <p>{session ? `当前身份:${userLabel}` : '登录后可把闯关进度、错题和成就同步到云端。'}</p>
        </div>
      </div>
      {session && (
        <span className="auth-badge"><UserCheck size={15} /> 云同步可用</span>
      )}
      <div className="auth-actions">
        {session ? (
          <>
            <button type="button" className="btn btn-primary" onClick={syncToCloud}>
              <Cloud size={18} /> 上传进度
            </button>
            <button type="button" className="btn btn-ghost" onClick={restoreFromCloud}>
              <RefreshCw size={18} /> 读取云端
            </button>
            <button type="button" className="btn btn-ghost" onClick={logout}>
              <LogOut size={18} /> 退出
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary" onClick={loginWithWechat}>
              <LogIn size={18} /> 微信登录
            </button>
            {allowMock && (
              <button type="button" className="btn btn-ghost" onClick={mockLogin}>
                模拟登录
              </button>
            )}
          </>
        )}
      </div>
      {status && <p className="auth-status">{status}</p>}
    </section>
  )
}
