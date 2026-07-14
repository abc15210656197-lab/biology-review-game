import { useEffect, useMemo, useState } from 'react'
import {
  ClipboardList,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  UserPlus,
  UsersRound,
} from 'lucide-react'
import chapters from '../../data/chapters.json'
import {
  createTeacherAssignment,
  createTeacherClass,
  createTeacherClassInvite,
  getEngineerHealth,
  getOwnerUsers,
  getStudentClasses,
  getTeacherClasses,
  getTeacherClassOverview,
  joinStudentClass,
  updateOwnerUserStatus,
} from '../../utils/accountApi.js'
import { useAccount } from './AccountContext.jsx'

const ROLE_LABELS = {
  student: '学生',
  teacher: '老师',
  engineer: '工程师',
  owner: '系统所有者',
}

function Section({ title, detail, children }) {
  return (
    <section className="account-role-section">
      <header>
        <strong>{title}</strong>
        {detail ? <span>{detail}</span> : null}
      </header>
      {children}
    </section>
  )
}

function StudentTools({ session, onMessage }) {
  const [inviteCode, setInviteCode] = useState('')
  const [classes, setClasses] = useState([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    getStudentClasses()
      .then((result) => { if (active) setClasses(result.classes || []) })
      .catch((error) => { if (active) onMessage(error.message) })
    return () => { active = false }
  }, [onMessage])

  async function handleJoin(event) {
    event.preventDefault()
    setBusy(true)
    onMessage('')
    try {
      const result = await joinStudentClass(inviteCode, session.csrfToken)
      setClasses(result.classes || [])
      setInviteCode('')
      onMessage('已加入班级。')
    } catch (error) {
      onMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="我的班级" detail="使用老师发放的班级邀请码加入">
      <form className="account-tool-form inline" onSubmit={handleJoin}>
        <label className="account-tool-field">
          <span>班级邀请码</span>
          <input value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} autoComplete="one-time-code" required />
        </label>
        <button type="submit" className="account-command" disabled={busy}>
          <UserPlus size={17} /> 加入班级
        </button>
      </form>
      <div className="account-tool-list" aria-live="polite">
        {classes.length ? classes.map((item) => (
          <div className="account-tool-row" key={item.id}>
            <div><strong>{item.name}</strong><span>老师：{item.teacherNickname || '未设置昵称'}</span></div>
            <span>{item.assignmentCount} 个任务</span>
          </div>
        )) : <p className="account-empty-note">还没有加入班级。</p>}
      </div>
    </Section>
  )
}

function TeacherTools({ session, onMessage }) {
  const [classes, setClasses] = useState([])
  const [className, setClassName] = useState('')
  const [selectedClassId, setSelectedClassId] = useState('')
  const [overview, setOverview] = useState(null)
  const [issuedInvite, setIssuedInvite] = useState(null)
  const [assignmentTitle, setAssignmentTitle] = useState('')
  const [levelKey, setLevelKey] = useState('')
  const [busy, setBusy] = useState(false)

  const levels = useMemo(() => chapters.flatMap((chapter) => chapter.levels.map((level) => ({
    key: `${chapter.id}::${level.id}`,
    chapterId: chapter.id,
    levelId: level.id,
    label: `${chapter.title} · ${level.title}`,
  }))), [])

  async function refreshClasses(preferredId = '') {
    const result = await getTeacherClasses()
    const next = result.classes || []
    setClasses(next)
    setSelectedClassId((current) => preferredId || current || next[0]?.id || '')
  }

  useEffect(() => {
    let active = true
    getTeacherClasses()
      .then((result) => {
        if (!active) return
        const next = result.classes || []
        setClasses(next)
        setSelectedClassId(next[0]?.id || '')
      })
      .catch((error) => { if (active) onMessage(error.message) })
    return () => { active = false }
  }, [onMessage])

  useEffect(() => {
    if (!selectedClassId) {
      setOverview(null)
      return undefined
    }
    let active = true
    getTeacherClassOverview(selectedClassId)
      .then((result) => { if (active) setOverview(result) })
      .catch((error) => { if (active) onMessage(error.message) })
    return () => { active = false }
  }, [onMessage, selectedClassId])

  async function handleCreateClass(event) {
    event.preventDefault()
    setBusy(true)
    onMessage('')
    try {
      const result = await createTeacherClass(className, session.csrfToken)
      setClassName('')
      await refreshClasses(result.class.id)
      onMessage('班级已创建。')
    } catch (error) {
      onMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleClassInvite() {
    if (!selectedClassId) return
    setBusy(true)
    onMessage('')
    try {
      const result = await createTeacherClassInvite(selectedClassId, session.csrfToken)
      setIssuedInvite(result.invite)
      onMessage('班级邀请码已生成，有效期 7 天。')
    } catch (error) {
      onMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleAssignment(event) {
    event.preventDefault()
    if (!selectedClassId || !levelKey) return
    const level = levels.find((item) => item.key === levelKey)
    if (!level) return
    setBusy(true)
    onMessage('')
    try {
      await createTeacherAssignment(selectedClassId, {
        title: assignmentTitle,
        chapterId: level.chapterId,
        levelId: level.levelId,
      }, session.csrfToken)
      setAssignmentTitle('')
      setLevelKey('')
      setOverview(await getTeacherClassOverview(selectedClassId))
      await refreshClasses(selectedClassId)
      onMessage('复习任务已布置。')
    } catch (error) {
      onMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(issuedInvite.code)
      onMessage('班级邀请码已复制。')
    } catch {
      onMessage('浏览器未允许自动复制，请手动记下邀请码。')
    }
  }

  return (
    <Section title="班级与任务" detail="老师只能查看自己创建的班级">
      <form className="account-tool-form inline" onSubmit={handleCreateClass}>
        <label className="account-tool-field">
          <span>新班级名称</span>
          <input value={className} onChange={(event) => setClassName(event.target.value)} maxLength={40} required />
        </label>
        <button type="submit" className="account-command" disabled={busy}><Plus size={17} /> 创建班级</button>
      </form>

      {classes.length ? (
        <>
          <div className="account-tool-form inline">
            <label className="account-tool-field">
              <span>当前班级</span>
              <select value={selectedClassId} onChange={(event) => { setSelectedClassId(event.target.value); setIssuedInvite(null) }}>
                {classes.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
              </select>
            </label>
            <button type="button" className="account-command" onClick={handleClassInvite} disabled={busy}>
              <UsersRound size={17} /> 生成入班码
            </button>
          </div>

          {issuedInvite ? (
            <div className="account-recovery-code">
              <div><span>班级邀请码</span><code>{issuedInvite.code}</code></div>
              <button type="button" className="account-icon-button" onClick={copyInvite} aria-label="复制班级邀请码"><Copy size={18} /></button>
            </div>
          ) : null}

          <form className="account-tool-form" onSubmit={handleAssignment}>
            <label className="account-tool-field">
              <span>任务名称</span>
              <input value={assignmentTitle} onChange={(event) => setAssignmentTitle(event.target.value)} maxLength={60} required />
            </label>
            <label className="account-tool-field">
              <span>复习关卡</span>
              <select value={levelKey} onChange={(event) => setLevelKey(event.target.value)} required>
                <option value="">选择关卡</option>
                {levels.map((item) => <option value={item.key} key={item.key}>{item.label}</option>)}
              </select>
            </label>
            <button type="submit" className="account-command" disabled={busy || !levelKey}>
              <ClipboardList size={17} /> 布置任务
            </button>
          </form>

          <div className="account-tool-summary">
            <span>{overview?.members?.length || 0} 名学生</span>
            <span>{overview?.assignments?.length || 0} 个任务</span>
          </div>
        </>
      ) : <p className="account-empty-note">先创建一个班级，再生成入班码和布置任务。</p>}
    </Section>
  )
}

function EngineerTools({ onMessage }) {
  const [health, setHealth] = useState(null)
  const [busy, setBusy] = useState(false)

  async function refresh() {
    setBusy(true)
    try {
      setHealth(await getEngineerHealth())
    } catch (error) {
      onMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { refresh() }, [])

  return (
    <Section title="系统健康" detail="只显示汇总数量，不返回个人资料">
      <div className="account-health-grid">
        <span><strong>{health?.counts?.users ?? '—'}</strong>活跃账号</span>
        <span><strong>{health?.counts?.activeSessions ?? '—'}</strong>在线会话</span>
        <span><strong>{health?.counts?.classes ?? '—'}</strong>班级</span>
        <span><strong>{health?.counts?.activeAssignments ?? '—'}</strong>进行中任务</span>
      </div>
      <button type="button" className="account-command" onClick={refresh} disabled={busy}>
        <RefreshCw size={17} /> 刷新状态
      </button>
    </Section>
  )
}

function OwnerUserTools({ session, onMessage }) {
  const [users, setUsers] = useState([])
  const [busyId, setBusyId] = useState('')

  async function loadUsers() {
    const result = await getOwnerUsers()
    setUsers(result.users || [])
  }

  useEffect(() => {
    let active = true
    getOwnerUsers().then((result) => { if (active) setUsers(result.users || []) }).catch((error) => onMessage(error.message))
    return () => { active = false }
  }, [onMessage])

  async function toggleUser(user) {
    setBusyId(user.id)
    onMessage('')
    try {
      const status = user.status === 'active' ? 'suspended' : 'active'
      await updateOwnerUserStatus(user.id, status, session.csrfToken)
      await loadUsers()
      onMessage(status === 'active' ? '账号已恢复。' : '账号已冻结，旧会话已经撤销。')
    } catch (error) {
      onMessage(error.message)
    } finally {
      setBusyId('')
    }
  }

  return (
    <Section title="账号状态" detail="学籍号和密码不会显示在这里">
      <div className="account-tool-list compact">
        {users.map((user) => (
          <div className="account-tool-row" key={user.id}>
            <div><strong>{user.nickname}</strong><span>{ROLE_LABELS[user.role] || user.role}</span></div>
            <button type="button" className="account-compact-button" onClick={() => toggleUser(user)} disabled={user.role === 'owner' || busyId === user.id}>
              {user.role === 'owner' ? '受保护' : user.status === 'active' ? '冻结' : '恢复'}
            </button>
          </div>
        ))}
      </div>
    </Section>
  )
}

function PasswordTools({ onMessage }) {
  const account = useAccount()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (newPassword !== confirmPassword) {
      onMessage('两次输入的新密码不一致。')
      return
    }
    setBusy(true)
    onMessage('')
    try {
      const result = await account.changePassword(currentPassword, newPassword)
      onMessage(result.message)
    } catch (error) {
      onMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="修改密码" detail="修改后所有设备都需要重新登录">
      <form className="account-tool-form" onSubmit={submit}>
        <label className="account-tool-field"><span>当前密码</span><input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" maxLength={128} required /></label>
        <label className="account-tool-field"><span>新密码</span><input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label className="account-tool-field"><span>再次输入新密码</span><input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <p className="account-password-notice">不要使用你在其他账号中用过的密码。</p>
        <button type="submit" className="account-command" disabled={busy}><KeyRound size={17} /> 修改并重新登录</button>
      </form>
    </Section>
  )
}

export default function RoleTools({ onMessage }) {
  const account = useAccount()
  const { session } = account
  if (!session) return null
  const role = session.user.role

  return (
    <div className="account-role-tools">
      {role === 'student' ? <StudentTools session={session} onMessage={onMessage} /> : null}
      {role === 'teacher' || role === 'owner' ? <TeacherTools session={session} onMessage={onMessage} /> : null}
      {role === 'engineer' || role === 'owner' ? <EngineerTools onMessage={onMessage} /> : null}
      {role === 'owner' ? <OwnerUserTools session={session} onMessage={onMessage} /> : null}
      <PasswordTools onMessage={onMessage} />
    </div>
  )
}
