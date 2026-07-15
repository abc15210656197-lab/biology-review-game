import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { applyGameDataSnapshot, getGameDataSnapshot } from '../../utils/storage.js'
import {
  changeAccountPassword,
  createPrivilegedInvite,
  getAccountSession,
  getCloudSave,
  loginAccount,
  logoutAccount,
  putCloudSave,
  registerAccount,
  resetAccountPassword,
} from '../../utils/accountApi.js'

const AccountContext = createContext(null)
const AccountGameContext = createContext(null)

export function AccountProvider({ children }) {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [backendAvailable, setBackendAvailable] = useState(true)
  const [cloudSave, setCloudSave] = useState({ revision: 0, data: null, updatedAt: null })
  const [syncStatus, setSyncStatus] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const revisionRef = useRef(0)
  const syncInFlight = useRef(null)

  const setCloudState = useCallback((value) => {
    revisionRef.current = Number(value?.revision || 0)
    setCloudSave({
      revision: revisionRef.current,
      data: value?.data || null,
      updatedAt: value?.updatedAt || null,
    })
  }, [])

  const refreshCloudSave = useCallback(async () => {
    const save = await getCloudSave()
    setCloudState(save)
    return save
  }, [setCloudState])

  useEffect(() => {
    const controller = new AbortController()
    getAccountSession({ signal: controller.signal })
      .then(async (result) => {
        setBackendAvailable(true)
        if (result.authenticated) {
          setSession({ user: result.user, csrfToken: result.csrfToken })
          await refreshCloudSave().catch(() => null)
        }
      })
      .catch(() => setBackendAvailable(false))
      .finally(() => setReady(true))
    return () => controller.abort()
  }, [refreshCloudSave])

  const acceptAuthResult = useCallback(async (result) => {
    setSession({ user: result.user, csrfToken: result.csrfToken })
    setBackendAvailable(true)
    setRecoveryCode(result.recoveryCode || '')
    setSyncStatus('登录成功。本机进度尚未被覆盖。')
    await refreshCloudSave().catch(() => null)
    return result
  }, [refreshCloudSave])

  const register = useCallback(async (data) => {
    return acceptAuthResult(await registerAccount(data))
  }, [acceptAuthResult])

  const login = useCallback(async (data) => {
    return acceptAuthResult(await loginAccount(data))
  }, [acceptAuthResult])

  const logout = useCallback(async () => {
    if (session?.csrfToken) await logoutAccount(session.csrfToken)
    setSession(null)
    setRecoveryCode('')
    setCloudState({ revision: 0, data: null, updatedAt: null })
    setSyncStatus('已退出登录，本机进度仍然保留。')
  }, [session, setCloudState])

  const uploadLocal = useCallback(async () => {
    if (!session?.csrfToken) return null
    setSyncStatus('正在保存到云端…')
    try {
      const result = await putCloudSave(getGameDataSnapshot(), revisionRef.current, session.csrfToken)
      setCloudState({
        revision: result.revision,
        data: getGameDataSnapshot(),
        updatedAt: result.updatedAt,
      })
      setSyncStatus('本机进度已保存到云端。')
      return result
    } catch (error) {
      if (error.code === 'save_conflict') {
        setSyncStatus('云端已有较新的进度，请先读取云端内容。')
        await refreshCloudSave().catch(() => null)
      } else {
        setSyncStatus(error.message)
      }
      throw error
    }
  }, [refreshCloudSave, session, setCloudState])

  const downloadCloud = useCallback(async () => {
    if (!session) return false
    const latest = await refreshCloudSave()
    if (!latest.data) {
      setSyncStatus('云端还没有保存过进度。')
      return false
    }
    const applied = applyGameDataSnapshot(latest.data)
    setSyncStatus(applied ? '已用云端进度更新本机。' : '云端存档格式无法读取。')
    return applied
  }, [refreshCloudSave, session])

  const syncAfterGame = useCallback(() => {
    if (!session?.csrfToken || syncInFlight.current) return Promise.resolve(null)
    const promise = uploadLocal().catch(() => null).finally(() => {
      syncInFlight.current = null
    })
    syncInFlight.current = promise
    return promise
  }, [session, uploadLocal])

  const resetPassword = useCallback((data) => resetAccountPassword(data), [])
  const issueInvite = useCallback(async (role) => {
    if (!session?.csrfToken || session.user.role !== 'owner') return null
    return createPrivilegedInvite(role, session.csrfToken)
  }, [session])
  const changePassword = useCallback(async (currentPassword, newPassword) => {
    if (!session?.csrfToken) return null
    const result = await changeAccountPassword(currentPassword, newPassword, session.csrfToken)
    setSession(null)
    setRecoveryCode('')
    setCloudState({ revision: 0, data: null, updatedAt: null })
    setSyncStatus(result.message)
    return result
  }, [session, setCloudState])
  const clearRecoveryCode = useCallback(() => setRecoveryCode(''), [])

  const value = useMemo(() => ({
    session,
    ready,
    backendAvailable,
    cloudSave,
    syncStatus,
    recoveryCode,
    register,
    login,
    logout,
    uploadLocal,
    downloadCloud,
    syncAfterGame,
    resetPassword,
    issueInvite,
    changePassword,
    clearRecoveryCode,
  }), [
    session,
    ready,
    backendAvailable,
    cloudSave,
    syncStatus,
    recoveryCode,
    register,
    login,
    logout,
    uploadLocal,
    downloadCloud,
    syncAfterGame,
    resetPassword,
    issueInvite,
    changePassword,
    clearRecoveryCode,
  ])

  const gameValue = useMemo(() => ({
    session,
    syncAfterGame,
  }), [session, syncAfterGame])

  return (
    <AccountGameContext.Provider value={gameValue}>
      <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
    </AccountGameContext.Provider>
  )
}

export function useAccount() {
  const value = useContext(AccountContext)
  if (!value) throw new Error('useAccount must be used inside AccountProvider')
  return value
}

export function useAccountGame() {
  const value = useContext(AccountGameContext)
  if (!value) throw new Error('useAccountGame must be used inside AccountProvider')
  return value
}
