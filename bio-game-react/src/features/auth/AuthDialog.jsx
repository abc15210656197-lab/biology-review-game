import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BookOpenCheck,
  CloudDownload,
  CloudUpload,
  Copy,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  UserRound,
  Wrench,
  X,
} from 'lucide-react'
import { useAccount } from './AccountContext.jsx'
import RoleTools from './RoleTools.jsx'
import TurnstileWidget from './TurnstileWidget.jsx'

const ROLE_OPTIONS = [
  { id: 'student', label: '学生', Icon: UserRound },
  { id: 'teacher', label: '老师', Icon: BookOpenCheck },
  { id: 'engineer', label: '工程师', Icon: Wrench },
]

const ROLE_LABELS = {
  student: '学生',
  teacher: '老师',
  engineer: '工程师',
  owner: '系统所有者',
}

function formatDate(value) {
  if (!value) return '尚未保存'
  try { return new Date(value).toLocaleString('zh-CN', { hour12: false }) } catch { return '时间未知' }
}

export default function AuthDialog({ open, onClose }) {
  const account = useAccount()
  const [role, setRole] = useState('student')
  const [mode, setMode] = useState('login')
  const [nickname, setNickname] = useState('')
  const [studentNumber, setStudentNumber] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [loginChallengeRequired, setLoginChallengeRequired] = useState(false)
  const [challengeNonce, setChallengeNonce] = useState(0)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDownload, setConfirmDownload] = useState(false)
  const [issuedInvite, setIssuedInvite] = useState(null)

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open])

  useEffect(() => {
    setMessage('')
    setConfirmDownload(false)
    setIssuedInvite(null)
    setTurnstileToken('')
    setLoginChallengeRequired(false)
    setChallengeNonce((value) => value + 1)
  }, [open, mode, role])

  if (!open) return null

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      if (mode === 'recovery') {
        if (password !== confirmPassword) throw new Error('两次输入的新密码不一致。')
        const result = await account.resetPassword({
          nickname,
          recoveryCode: recoveryCodeInput,
          newPassword: password,
          turnstileToken,
        })
        setMessage(result.message)
        setMode('login')
        setPassword('')
        setConfirmPassword('')
        return
      }

      if (mode === 'register') {
        if (password !== confirmPassword) throw new Error('两次输入的密码不一致。')
        await account.register({
          role,
          nickname,
          studentNumber: role === 'student' && studentNumber ? studentNumber : undefined,
          password,
          inviteCode: role === 'student' ? undefined : inviteCode,
          turnstileToken,
        })
        setMessage('注册并登录成功。请先保存下方账号恢复码。')
      } else {
        await account.login({ role, nickname, password, turnstileToken })
        setLoginChallengeRequired(false)
        setMessage('登录成功。本机进度没有被自动覆盖。')
      }
      setPassword('')
      setConfirmPassword('')
    } catch (error) {
      const challengeRequested = mode === 'login' && error.code === 'turnstile_required'
      if (challengeRequested) {
        setLoginChallengeRequired(true)
        setMessage('登录尝试较多，请完成安全验证后重试。')
      } else {
        setMessage(error.message || '操作没有完成，请稍后重试。')
      }
      if (mode !== 'login' || loginChallengeRequired || challengeRequested) {
        setTurnstileToken('')
        setChallengeNonce((value) => value + 1)
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleUpload() {
    setBusy(true)
    setMessage('')
    try { await account.uploadLocal() } catch { /* 状态由 context 统一显示 */ }
    finally { setBusy(false) }
  }

  async function handleDownload() {
    setMessage('')
    if (!confirmDownload) {
      setConfirmDownload(true)
      return
    }
    setBusy(true)
    try {
      const changed = await account.downloadCloud()
      if (changed) window.dispatchEvent(new Event('bio-game-data-changed'))
      setConfirmDownload(false)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    setBusy(true)
    setMessage('')
    try { await account.logout() } catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }

  async function handleIssueInvite(inviteRole) {
    setBusy(true)
    setMessage('')
    try {
      const result = await account.issueInvite(inviteRole)
      setIssuedInvite(result?.invite || null)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('已复制，请通过可信渠道交给对应人员。')
    } catch {
      setMessage('浏览器未允许自动复制，请手动记下这段代码。')
    }
  }

  const challengeRequired = mode !== 'login' || loginChallengeRequired
  const body = (
    <div className="account-modal-layer" role="presentation">
      <button type="button" className="account-modal-backdrop" aria-label="关闭登录选项" onClick={onClose} />
      <section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-dialog-title">
        <header className="account-modal-header">
          <div>
            <div className="account-eyebrow">ACCOUNT ACCESS</div>
            <h2 id="account-dialog-title">{account.session ? '账号与云存档' : '登录选项'}</h2>
          </div>
          <button type="button" className="account-icon-button" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </header>

        {account.session ? (
          <div className="account-session-view">
            <div className="account-identity-row">
              <span className="account-role-mark"><ShieldCheck size={22} /></span>
              <div>
                <strong>{account.session.user.nickname}</strong>
                <span>{ROLE_LABELS[account.session.user.role]}</span>
              </div>
            </div>

            {account.recoveryCode ? (
              <div className="account-recovery-code">
                <div>
                  <span>仅显示一次的账号恢复码</span>
                  <code>{account.recoveryCode}</code>
                </div>
                <button type="button" className="account-icon-button" onClick={() => copyText(account.recoveryCode)} aria-label="复制恢复码">
                  <Copy size={18} />
                </button>
              </div>
            ) : null}

            <div className="account-cloud-summary">
              <span>云端版本 {account.cloudSave.revision}</span>
              <span>{formatDate(account.cloudSave.updatedAt)}</span>
            </div>

            <div className="account-command-row">
              <button type="button" className="account-command primary" onClick={handleUpload} disabled={busy}>
                <CloudUpload size={18} /> 保存到云端
              </button>
              <button type="button" className="account-command" onClick={handleDownload} disabled={busy}>
                <CloudDownload size={18} /> {confirmDownload ? '确认覆盖本机' : '读取云端'}
              </button>
              <button type="button" className="account-command" onClick={handleLogout} disabled={busy}>
                <LogOut size={18} /> 退出登录
              </button>
            </div>

            {confirmDownload ? <p className="account-warning">读取云端会覆盖当前浏览器里的学习进度；再次点击按钮确认。</p> : null}

            {account.session.user.role === 'owner' ? (
              <div className="account-owner-tools">
                <div>
                  <span>特权账号邀请</span>
                  <p>邀请码只显示一次，72 小时内可使用一次。</p>
                </div>
                <div className="account-command-row">
                  <button type="button" className="account-command" onClick={() => handleIssueInvite('teacher')} disabled={busy}>生成老师邀请码</button>
                  <button type="button" className="account-command" onClick={() => handleIssueInvite('engineer')} disabled={busy}>生成工程师邀请码</button>
                </div>
                {issuedInvite ? (
                  <div className="account-recovery-code">
                    <div>
                      <span>{ROLE_LABELS[issuedInvite.role]}邀请码</span>
                      <code>{issuedInvite.code}</code>
                    </div>
                    <button type="button" className="account-icon-button" onClick={() => copyText(issuedInvite.code)} aria-label="复制邀请码"><Copy size={18} /></button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <RoleTools onMessage={setMessage} />

            {(message || account.syncStatus) ? <p className="account-status" aria-live="polite">{message || account.syncStatus}</p> : null}
          </div>
        ) : (
          <>
            <div className="account-role-tabs" role="tablist" aria-label="账号类型">
              {ROLE_OPTIONS.map(({ id, label, Icon }) => (
                <button key={id} type="button" className={role === id ? 'active' : ''} onClick={() => setRole(id)} role="tab" aria-selected={role === id}>
                  <Icon size={17} /> {label}
                </button>
              ))}
            </div>

            <div className="account-mode-switch">
              <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>登录</button>
              <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>注册</button>
            </div>

            <form className="account-form-modern" onSubmit={handleSubmit}>
              <label>
                <span>昵称</span>
                <input value={nickname} onChange={(event) => setNickname(event.target.value)} autoComplete={mode === 'register' ? 'nickname' : 'username'} minLength={2} maxLength={20} required />
              </label>

              {mode === 'register' ? (
                <>
                  {role === 'student' ? (
                    <label>
                      <span>学籍号 <small>选填，用于人工辅助找回</small></span>
                      <input value={studentNumber} onChange={(event) => setStudentNumber(event.target.value)} maxLength={40} />
                    </label>
                  ) : (
                    <label>
                      <span>{role === 'teacher' ? '老师' : '工程师'}邀请码</span>
                      <input value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} autoComplete="one-time-code" required />
                    </label>
                  )}
                </>
              ) : null}

              {mode === 'recovery' ? (
                <label>
                  <span>账号恢复码</span>
                  <input value={recoveryCodeInput} onChange={(event) => setRecoveryCodeInput(event.target.value)} autoComplete="one-time-code" required />
                </label>
              ) : null}

              <label>
                <span>{mode === 'recovery' ? '新密码' : '密码'}</span>
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={12} maxLength={128} required />
              </label>

              {mode === 'register' || mode === 'recovery' ? (
                <label>
                  <span>再次输入{mode === 'recovery' ? '新密码' : '密码'}</span>
                  <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required />
                </label>
              ) : null}

              {mode !== 'login' ? (
                <p className="account-password-notice">不要使用你在微信、QQ、邮箱或其他账号中用过的密码。重复使用密码可能危及你的其他账号。</p>
              ) : null}

              {challengeRequired ? (
                <TurnstileWidget key={`${mode}-${role}-${challengeNonce}`} onToken={setTurnstileToken} />
              ) : null}

              {!account.backendAvailable && account.ready ? <p className="account-warning">账号后端尚未连接，访客模式不受影响。</p> : null}
              {message ? <p className="account-status" aria-live="polite">{message}</p> : null}

              <button type="submit" className="account-submit" disabled={busy || (challengeRequired && !turnstileToken)}>
                {challengeRequired && !turnstileToken ? '正在准备安全验证…' : mode === 'recovery' ? <><KeyRound size={18} /> 重设密码</> : mode === 'register' ? <><ShieldCheck size={18} /> 注册并登录</> : <><LogIn size={18} /> 登录</>}
              </button>

              <button type="button" className="account-text-button" onClick={() => setMode(mode === 'recovery' ? 'login' : 'recovery')}>
                {mode === 'recovery' ? '返回登录' : '使用恢复码找回账号'}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  )

  return createPortal(body, document.body)
}
