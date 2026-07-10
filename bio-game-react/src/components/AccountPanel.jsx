import { useState } from 'react'
import { UserCircle2, Cloud, RefreshCw, LogOut, LogIn, UserPlus } from 'lucide-react'
import { getSession, register, login, logout, isCloudConfigured } from '../utils/account.js'
import { pushCloudSave, pullCloudSave } from '../utils/cloudSync.js'

export default function AccountPanel({ onDataChanged }) {
  const [session, setSession] = useState(() => getSession())
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const cloud = isCloudConfigured()

  async function handleSubmit(e) {
    e.preventDefault()
    setStatus('')
    setBusy(true)
    try {
      if (mode === 'register' && password !== confirm) throw new Error('两次输入的密码不一样。')
      const s = mode === 'register' ? await register(username, password) : await login(username, password)
      setSession(s)
      setPassword('')
      setConfirm('')
      try {
        const r = await pullCloudSave(s.token)
        if (r.data) {
          setStatus(`欢迎回来，${s.username}！已读取你的云端进度。`)
          onDataChanged?.()
        } else {
          setStatus(`欢迎，${s.username}！开始闯关吧，记得随时「上传进度」。`)
        }
      } catch {
        setStatus(`欢迎，${s.username}！`)
      }
    } catch (err) {
      setStatus(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleUpload() {
    setBusy(true)
    setStatus('正在上传…')
    try {
      await pushCloudSave(session.token)
      setStatus('已把本机进度保存到云端。')
    } catch (err) {
      setStatus(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDownload() {
    setBusy(true)
    setStatus('正在读取…')
    try {
      const r = await pullCloudSave(session.token)
      setStatus(r.data ? '已用云端进度更新本机。' : '云端还没有存过进度。')
      if (r.data) onDataChanged?.()
    } catch (err) {
      setStatus(err.message)
    } finally {
      setBusy(false)
    }
  }

  function handleLogout() {
    logout()
    setSession(null)
    setStatus('已退出登录。本机进度仍然保留。')
  }

  return (
    <section className="account-panel card">
      <div className="account-head">
        <span className="account-icon"><UserCircle2 size={24} /></span>
        <div>
          <h2>{session ? `你好，${session.username}` : '登录 / 注册，存住你的进度'}</h2>
          <p>{session ? '可以把闯关进度、错题、成就同步到云端，换设备也能找回。' : '注册一个账号，进度就不会因为换设备或清缓存而丢失。'}</p>
        </div>
      </div>

      {session ? (
        <div className="account-actions">
          <button type="button" className="btn btn-primary" onClick={handleUpload} disabled={busy}>
            <Cloud size={18} /> 上传进度
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleDownload} disabled={busy}>
            <RefreshCw size={18} /> 读取云端
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleLogout} disabled={busy}>
            <LogOut size={18} /> 退出
          </button>
        </div>
      ) : (
        <>
          <div className="account-tabs">
            <button type="button" className={`account-tab ${mode === 'login' ? 'active' : ''}`} onClick={() => setMode('login')}>登录</button>
            <button type="button" className={`account-tab ${mode === 'register' ? 'active' : ''}`} onClick={() => setMode('register')}>注册</button>
          </div>
          <form className="account-form" onSubmit={handleSubmit}>
            <input
              type="text"
              placeholder="用户名（2~20 个字，可用昵称）"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
            <input
              type="password"
              placeholder="密码（至少 4 位）"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            />
            {mode === 'register' && (
              <input
                type="password"
                placeholder="再输一次密码"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
              />
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {mode === 'register' ? <><UserPlus size={18} /> 注册并登录</> : <><LogIn size={18} /> 登录</>}
            </button>
          </form>
        </>
      )}

      {status && <p className="account-status">{status}</p>}

      {!cloud && (
        <p className="account-note">
          当前是<b>本地演示模式</b>：账号和进度只存在这台电脑上，用来先看效果。接上腾讯云后，才能真正换设备同步。
        </p>
      )}
    </section>
  )
}
