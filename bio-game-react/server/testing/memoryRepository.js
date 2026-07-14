export class MemoryRepository {
  constructor() {
    this.users = new Map()
    this.loginIndex = new Map()
    this.sessions = new Map()
    this.saves = new Map()
    this.invites = new Map()
    this.classes = new Map()
    this.classInvites = new Map()
    this.memberships = new Map()
    this.assignments = new Map()
    this.recovery = new Map()
    this.audits = []
    this.counters = new Map()
  }

  async ping() {
    return true
  }

  async findUserByLoginNorm(loginNameNorm) {
    const id = this.loginIndex.get(loginNameNorm)
    return id ? { ...this.users.get(id) } : null
  }

  async countRole(role) {
    return [...this.users.values()].filter((user) => user.role === role && user.status !== 'deleted').length
  }

  async createUser(record) {
    if (this.loginIndex.has(record.loginNameNorm)) throw new Error('UNIQUE constraint failed')
    const user = {
      id: record.id,
      login_name: record.loginName,
      login_name_norm: record.loginNameNorm,
      role: record.role,
      status: 'active',
      created_at: record.createdAt,
      updated_at: record.createdAt,
      last_login_at: null,
      password_algorithm: record.credential.algorithm,
      password_iterations: record.credential.iterations,
      password_salt: record.credential.salt,
      password_hash: record.credential.hash,
      nickname: record.nickname,
      real_name_cipher: record.realNameCipher,
      student_number_cipher: record.studentNumberCipher,
      student_number_hash: record.studentNumberHash,
      leaderboard_opt_in: 0,
    }
    this.users.set(record.id, user)
    this.loginIndex.set(record.loginNameNorm, record.id)
    this.recovery.set(record.recoveryCodeHash, {
      code_hash: record.recoveryCodeHash,
      user_id: record.id,
      used_at: null,
    })
  }

  async updateLastLogin(userId, now) {
    const user = this.users.get(userId)
    if (user) user.last_login_at = now
  }

  async updateProfile(userId, profile, now) {
    const user = this.users.get(userId)
    if (!user) return
    const conflictingId = this.loginIndex.get(profile.loginNameNorm)
    if (conflictingId && conflictingId !== userId) throw new Error('UNIQUE constraint failed')
    this.loginIndex.delete(user.login_name_norm)
    user.login_name = profile.loginName
    user.login_name_norm = profile.loginNameNorm
    user.nickname = profile.nickname
    user.real_name_cipher = profile.realNameCipher
    user.student_number_cipher = profile.studentNumberCipher
    user.student_number_hash = profile.studentNumberHash
    user.leaderboard_opt_in = profile.leaderboardOptIn ? 1 : 0
    user.updated_at = now
    this.loginIndex.set(profile.loginNameNorm, userId)
  }

  async createSession(record) {
    this.sessions.set(record.tokenHash, {
      token_hash: record.tokenHash,
      user_id: record.userId,
      role: record.role,
      session_created_at: record.createdAt,
      last_seen_at: record.createdAt,
      expires_at: record.expiresAt,
      revoked_at: null,
    })
  }

  async findSession(tokenHash, now) {
    const session = this.sessions.get(tokenHash)
    if (!session || session.revoked_at || session.expires_at <= now) return null
    const user = this.users.get(session.user_id)
    if (!user || user.status !== 'active') return null
    return { ...session, ...user, user_id: user.id, token_hash: tokenHash }
  }

  async touchSession(tokenHash, now) {
    const session = this.sessions.get(tokenHash)
    if (session && session.last_seen_at < now - 900000) session.last_seen_at = now
  }

  async revokeSession(tokenHash, now) {
    const session = this.sessions.get(tokenHash)
    if (session && !session.revoked_at) session.revoked_at = now
  }

  async revokeAllSessions(userId, now) {
    for (const session of this.sessions.values()) {
      if (session.user_id === userId && !session.revoked_at) session.revoked_at = now
    }
  }

  async changePassword(userId, credential, now) {
    const user = this.users.get(userId)
    if (!user) return
    user.password_algorithm = credential.algorithm
    user.password_iterations = credential.iterations
    user.password_salt = credential.salt
    user.password_hash = credential.hash
    await this.revokeAllSessions(userId, now)
  }

  async updateUserStatus(userId, status, now) {
    const user = this.users.get(userId)
    if (!user || user.role === 'owner' || user.status === 'deleted') return false
    user.status = status
    user.updated_at = now
    if (status === 'suspended') await this.revokeAllSessions(userId, now)
    return true
  }

  async listUsers() {
    return [...this.users.values()]
      .filter((user) => user.status !== 'deleted')
      .map((user) => ({
        id: user.id,
        login_name: user.login_name,
        role: user.role,
        status: user.status,
        created_at: user.created_at,
        last_login_at: user.last_login_at,
        nickname: user.nickname,
      }))
      .sort((a, b) => b.created_at - a.created_at)
  }

  async getSave(userId) {
    const save = this.saves.get(userId)
    return save ? { ...save } : null
  }

  async putSave(userId, baseRevision, dataJson, now) {
    const current = this.saves.get(userId)
    const revision = Number(current?.revision || 0)
    if (revision !== baseRevision) {
      return { ok: false, revision, updatedAt: current?.updated_at || null }
    }
    const next = { revision: revision + 1, data_json: dataJson, updated_at: now }
    this.saves.set(userId, next)
    return { ok: true, revision: next.revision, updatedAt: now }
  }

  async createInvite(record) {
    this.invites.set(record.codeHash, {
      id: record.id,
      code_hash: record.codeHash,
      role: record.role,
      created_by: record.createdBy,
      created_at: record.createdAt,
      expires_at: record.expiresAt,
      max_uses: record.maxUses,
      use_count: 0,
      revoked_at: null,
    })
  }

  async consumeInvite(codeHash, role, now) {
    const invite = this.invites.get(codeHash)
    if (!invite || invite.role !== role || invite.revoked_at || invite.expires_at <= now || invite.use_count >= invite.max_uses) {
      return false
    }
    invite.use_count += 1
    return true
  }

  async listInvites() {
    return [...this.invites.values()]
      .map(({ code_hash: _codeHash, ...invite }) => ({ ...invite }))
      .sort((a, b) => b.created_at - a.created_at)
  }

  async createClass(record) {
    this.classes.set(record.id, {
      id: record.id,
      teacher_user_id: record.teacherUserId,
      name: record.name,
      created_at: record.createdAt,
      updated_at: record.createdAt,
      archived_at: null,
    })
  }

  async listClassesForTeacher(teacherUserId = null) {
    return [...this.classes.values()]
      .filter((item) => !item.archived_at && (!teacherUserId || item.teacher_user_id === teacherUserId))
      .map((item) => ({
        ...item,
        member_count: [...this.memberships.values()].filter(
          (member) => member.class_id === item.id && member.status === 'active'
        ).length,
        assignment_count: [...this.assignments.values()].filter(
          (assignment) => assignment.class_id === item.id && assignment.status === 'active'
        ).length,
      }))
      .sort((a, b) => b.created_at - a.created_at)
  }

  async findClassForTeacher(classId, teacherUserId = null) {
    const item = this.classes.get(classId)
    if (!item || item.archived_at || (teacherUserId && item.teacher_user_id !== teacherUserId)) return null
    return { ...item }
  }

  async createClassInvite(record) {
    this.classInvites.set(record.codeHash, {
      id: record.id,
      class_id: record.classId,
      code_hash: record.codeHash,
      created_by: record.createdBy,
      created_at: record.createdAt,
      expires_at: record.expiresAt,
      max_uses: record.maxUses,
      use_count: 0,
      revoked_at: null,
    })
  }

  async consumeClassInvite(codeHash, now) {
    const invite = this.classInvites.get(codeHash)
    const classRecord = invite ? this.classes.get(invite.class_id) : null
    if (!invite || !classRecord || classRecord.archived_at || invite.revoked_at || invite.expires_at <= now || invite.use_count >= invite.max_uses) return null
    invite.use_count += 1
    return { id: invite.id, class_id: invite.class_id }
  }

  async addClassMember(classId, userId, now) {
    this.memberships.set(`${classId}:${userId}`, {
      class_id: classId,
      user_id: userId,
      status: 'active',
      joined_at: now,
      left_at: null,
    })
  }

  async listClassesForStudent(userId) {
    return [...this.memberships.values()]
      .filter((member) => member.user_id === userId && member.status === 'active')
      .map((member) => {
        const item = this.classes.get(member.class_id)
        const teacher = this.users.get(item?.teacher_user_id)
        return {
          id: item.id,
          name: item.name,
          teacher_user_id: item.teacher_user_id,
          joined_at: member.joined_at,
          teacher_nickname: teacher?.nickname || '',
          assignment_count: [...this.assignments.values()].filter(
            (assignment) => assignment.class_id === item.id && assignment.status === 'active'
          ).length,
        }
      })
  }

  async createAssignment(record) {
    this.assignments.set(record.id, {
      id: record.id,
      class_id: record.classId,
      created_by: record.createdBy,
      title: record.title,
      chapter_id: record.chapterId,
      level_id: record.levelId,
      due_at: record.dueAt,
      status: 'active',
      created_at: record.createdAt,
      updated_at: record.createdAt,
    })
  }

  async getClassOverview(classId, teacherUserId = null) {
    const item = await this.findClassForTeacher(classId, teacherUserId)
    if (!item) return null
    const members = [...this.memberships.values()]
      .filter((member) => member.class_id === classId && member.status === 'active')
      .map((member) => {
        const user = this.users.get(member.user_id)
        return {
          user_id: user.id,
          login_name: user.login_name,
          nickname: user.nickname,
          joined_at: member.joined_at,
        }
      })
    const assignments = [...this.assignments.values()]
      .filter((assignment) => assignment.class_id === classId)
      .sort((a, b) => b.created_at - a.created_at)
    return { class: item, members, assignments }
  }

  async findRecovery(codeHash) {
    const recovery = this.recovery.get(codeHash)
    if (!recovery || recovery.used_at) return null
    const user = this.users.get(recovery.user_id)
    return user ? { ...recovery, ...user, user_id: user.id } : null
  }

  async resetPassword(userId, recoveryCodeHashValue, credential, now) {
    const user = this.users.get(userId)
    if (!user) return
    user.password_algorithm = credential.algorithm
    user.password_iterations = credential.iterations
    user.password_salt = credential.salt
    user.password_hash = credential.hash
    const recovery = this.recovery.get(recoveryCodeHashValue)
    if (recovery) recovery.used_at = now
    await this.revokeAllSessions(userId, now)
  }

  async addAudit(event) {
    this.audits.unshift({
      id: event.id,
      actor_user_id: event.actorUserId,
      action: event.action,
      target_type: event.targetType,
      target_id: event.targetId,
      outcome: event.outcome,
      request_id: event.requestId,
      metadata_json: event.metadataJson,
      created_at: event.createdAt,
    })
  }

  async listAuditEvents() {
    return this.audits.slice(0, 100).map((event) => ({ ...event }))
  }

  async checkRateLimit(counterKey, now, windowMs, limit, blockMs) {
    let current = this.counters.get(counterKey)
    if (current?.blockedUntil > now) {
      return { allowed: false, retryAfterMs: current.blockedUntil - now }
    }
    if (!current || current.windowStartedAt + windowMs <= now) {
      current = { windowStartedAt: now, count: 0, blockedUntil: null }
    }
    current.count += 1
    if (current.count > limit) current.blockedUntil = now + blockMs
    this.counters.set(counterKey, current)
    return current.blockedUntil
      ? { allowed: false, retryAfterMs: blockMs }
      : { allowed: true, remaining: Math.max(0, limit - current.count) }
  }

  async clearRateLimit(counterKey) {
    this.counters.delete(counterKey)
  }

  async getSystemCounts(now) {
    return {
      users: [...this.users.values()].filter((user) => user.status === 'active').length,
      activeSessions: [...this.sessions.values()].filter(
        (session) => !session.revoked_at && session.expires_at > now
      ).length,
      saves: this.saves.size,
      classes: [...this.classes.values()].filter((item) => !item.archived_at).length,
      activeAssignments: [...this.assignments.values()].filter(
        (assignment) => assignment.status === 'active'
      ).length,
    }
  }
}
