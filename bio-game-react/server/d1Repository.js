export class D1Repository {
  constructor(database) {
    if (!database) throw new Error('D1 binding DB is missing')
    this.db = database
  }

  async ping() {
    const row = await this.db.prepare('SELECT 1 AS ok').first()
    return row?.ok === 1
  }

  async findUserByLoginNorm(loginNameNorm) {
    return this.db.prepare(`
      SELECT
        u.id, u.login_name, u.login_name_norm, u.role, u.status,
        u.created_at, u.updated_at, u.last_login_at,
        c.password_algorithm, c.password_iterations, c.password_salt, c.password_hash,
        p.nickname, p.real_name_cipher, p.student_number_cipher,
        p.student_number_hash, p.leaderboard_opt_in
      FROM users u
      JOIN credentials c ON c.user_id = u.id
      JOIN profiles p ON p.user_id = u.id
      WHERE u.login_name_norm = ?1
      LIMIT 1
    `).bind(loginNameNorm).first()
  }

  async countRole(role) {
    const row = await this.db.prepare(
      'SELECT COUNT(*) AS total FROM users WHERE role = ?1 AND status != ?2'
    ).bind(role, 'deleted').first()
    return Number(row?.total || 0)
  }

  async createUser(record) {
    const statements = [
      this.db.prepare(`
        INSERT INTO users (
          id, login_name, login_name_norm, role, status, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, 'active', ?5, ?5)
      `).bind(record.id, record.loginName, record.loginNameNorm, record.role, record.createdAt),
      this.db.prepare(`
        INSERT INTO credentials (
          user_id, password_algorithm, password_iterations, password_salt,
          password_hash, password_changed_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      `).bind(
        record.id,
        record.credential.algorithm,
        record.credential.iterations,
        record.credential.salt,
        record.credential.hash,
        record.createdAt
      ),
      this.db.prepare(`
        INSERT INTO profiles (
          user_id, nickname, real_name_cipher, student_number_cipher,
          student_number_hash, leaderboard_opt_in, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)
      `).bind(
        record.id,
        record.nickname,
        record.realNameCipher,
        record.studentNumberCipher,
        record.studentNumberHash,
        record.createdAt
      ),
      this.db.prepare(`
        INSERT INTO recovery_codes (code_hash, user_id, created_at, used_at)
        VALUES (?1, ?2, ?3, NULL)
      `).bind(record.recoveryCodeHash, record.id, record.createdAt),
    ]
    await this.db.batch(statements)
  }

  async updateLastLogin(userId, now) {
    await this.db.prepare(
      'UPDATE users SET last_login_at = ?2, updated_at = ?2 WHERE id = ?1'
    ).bind(userId, now).run()
  }

  async updateProfile(userId, profile, now) {
    await this.db.batch([
      this.db.prepare(`
        UPDATE users
        SET login_name = ?2,
            login_name_norm = ?3,
            updated_at = ?4
        WHERE id = ?1
      `).bind(userId, profile.loginName, profile.loginNameNorm, now),
      this.db.prepare(`
        UPDATE profiles
        SET nickname = ?2,
            real_name_cipher = ?3,
            student_number_cipher = ?4,
            student_number_hash = ?5,
            leaderboard_opt_in = ?6,
            updated_at = ?7
        WHERE user_id = ?1
      `).bind(
        userId,
        profile.nickname,
        profile.realNameCipher,
        profile.studentNumberCipher,
        profile.studentNumberHash,
        profile.leaderboardOptIn ? 1 : 0,
        now
      ),
    ])
  }

  async createSession(record) {
    await this.db.prepare(`
      INSERT INTO sessions (
        token_hash, user_id, role, created_at, last_seen_at, expires_at, revoked_at
      ) VALUES (?1, ?2, ?3, ?4, ?4, ?5, NULL)
    `).bind(record.tokenHash, record.userId, record.role, record.createdAt, record.expiresAt).run()
  }

  async findSession(tokenHash, now) {
    return this.db.prepare(`
      SELECT
        s.token_hash, s.user_id, s.role, s.created_at AS session_created_at,
        s.last_seen_at, s.expires_at,
        u.login_name, u.status,
        p.nickname, p.real_name_cipher, p.student_number_cipher, p.leaderboard_opt_in
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      JOIN profiles p ON p.user_id = s.user_id
      WHERE s.token_hash = ?1
        AND s.revoked_at IS NULL
        AND s.expires_at > ?2
        AND u.status = 'active'
      LIMIT 1
    `).bind(tokenHash, now).first()
  }

  async touchSession(tokenHash, now) {
    await this.db.prepare(
      'UPDATE sessions SET last_seen_at = ?2 WHERE token_hash = ?1 AND last_seen_at < ?2 - 900000'
    ).bind(tokenHash, now).run()
  }

  async revokeSession(tokenHash, now) {
    await this.db.prepare(
      'UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?2) WHERE token_hash = ?1'
    ).bind(tokenHash, now).run()
  }

  async revokeAllSessions(userId, now) {
    await this.db.prepare(
      'UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?2) WHERE user_id = ?1'
    ).bind(userId, now).run()
  }

  async changePassword(userId, credential, now) {
    await this.db.batch([
      this.db.prepare(`
        UPDATE credentials
        SET password_algorithm = ?2,
            password_iterations = ?3,
            password_salt = ?4,
            password_hash = ?5,
            password_changed_at = ?6
        WHERE user_id = ?1
      `).bind(
        userId,
        credential.algorithm,
        credential.iterations,
        credential.salt,
        credential.hash,
        now
      ),
      this.db.prepare(
        'UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?2) WHERE user_id = ?1'
      ).bind(userId, now),
    ])
  }

  async updateUserStatus(userId, status, now) {
    const result = await this.db.prepare(`
      UPDATE users
      SET status = ?2, updated_at = ?3
      WHERE id = ?1 AND role != 'owner' AND status != 'deleted'
    `).bind(userId, status, now).run()
    if (Number(result.meta?.changes || 0) !== 1) return false
    if (status === 'suspended') await this.revokeAllSessions(userId, now)
    return true
  }

  async listUsers() {
    const result = await this.db.prepare(`
      SELECT
        u.id, u.login_name, u.role, u.status, u.created_at, u.last_login_at,
        p.nickname
      FROM users u
      JOIN profiles p ON p.user_id = u.id
      WHERE u.status != 'deleted'
      ORDER BY u.created_at DESC
      LIMIT 200
    `).all()
    return result.results || []
  }

  async getSave(userId) {
    return this.db.prepare(
      'SELECT revision, data_json, updated_at FROM game_saves WHERE user_id = ?1'
    ).bind(userId).first()
  }

  async putSave(userId, baseRevision, dataJson, now) {
    if (baseRevision === 0) {
      const inserted = await this.db.prepare(`
        INSERT INTO game_saves (user_id, revision, data_json, updated_at)
        VALUES (?1, 1, ?2, ?3)
        ON CONFLICT(user_id) DO NOTHING
      `).bind(userId, dataJson, now).run()
      if (Number(inserted.meta?.changes || 0) === 1) {
        return { ok: true, revision: 1, updatedAt: now }
      }
    } else {
      const updated = await this.db.prepare(`
        UPDATE game_saves
        SET revision = revision + 1, data_json = ?3, updated_at = ?4
        WHERE user_id = ?1 AND revision = ?2
      `).bind(userId, baseRevision, dataJson, now).run()
      if (Number(updated.meta?.changes || 0) === 1) {
        return { ok: true, revision: baseRevision + 1, updatedAt: now }
      }
    }
    const current = await this.getSave(userId)
    return {
      ok: false,
      revision: Number(current?.revision || 0),
      updatedAt: current?.updated_at || null,
    }
  }

  async createInvite(record) {
    await this.db.prepare(`
      INSERT INTO invite_codes (
        id, code_hash, role, created_by, created_at, expires_at,
        max_uses, use_count, revoked_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, NULL)
    `).bind(
      record.id,
      record.codeHash,
      record.role,
      record.createdBy,
      record.createdAt,
      record.expiresAt,
      record.maxUses
    ).run()
  }

  async consumeInvite(codeHash, role, now) {
    const result = await this.db.prepare(`
      UPDATE invite_codes
      SET use_count = use_count + 1
      WHERE code_hash = ?1
        AND role = ?2
        AND revoked_at IS NULL
        AND expires_at > ?3
        AND use_count < max_uses
    `).bind(codeHash, role, now).run()
    return Number(result.meta?.changes || 0) === 1
  }

  async listInvites() {
    const result = await this.db.prepare(`
      SELECT id, role, created_by, created_at, expires_at, max_uses, use_count, revoked_at
      FROM invite_codes
      ORDER BY created_at DESC
      LIMIT 100
    `).all()
    return result.results || []
  }

  async createClass(record) {
    await this.db.prepare(`
      INSERT INTO classes (id, teacher_user_id, name, created_at, updated_at, archived_at)
      VALUES (?1, ?2, ?3, ?4, ?4, NULL)
    `).bind(record.id, record.teacherUserId, record.name, record.createdAt).run()
  }

  async listClassesForTeacher(teacherUserId = null) {
    const result = await this.db.prepare(`
      SELECT
        c.id, c.teacher_user_id, c.name, c.created_at, c.updated_at,
        (SELECT COUNT(*) FROM class_memberships m
          WHERE m.class_id = c.id AND m.status = 'active') AS member_count,
        (SELECT COUNT(*) FROM assignments a
          WHERE a.class_id = c.id AND a.status = 'active') AS assignment_count
      FROM classes c
      WHERE c.archived_at IS NULL
        AND (?1 IS NULL OR c.teacher_user_id = ?1)
      ORDER BY c.created_at DESC
      LIMIT 100
    `).bind(teacherUserId).all()
    return result.results || []
  }

  async findClassForTeacher(classId, teacherUserId = null) {
    return this.db.prepare(`
      SELECT id, teacher_user_id, name, created_at, updated_at
      FROM classes
      WHERE id = ?1
        AND archived_at IS NULL
        AND (?2 IS NULL OR teacher_user_id = ?2)
      LIMIT 1
    `).bind(classId, teacherUserId).first()
  }

  async createClassInvite(record) {
    await this.db.prepare(`
      INSERT INTO class_invites (
        id, class_id, code_hash, created_by, created_at,
        expires_at, max_uses, use_count, revoked_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, NULL)
    `).bind(
      record.id,
      record.classId,
      record.codeHash,
      record.createdBy,
      record.createdAt,
      record.expiresAt,
      record.maxUses
    ).run()
  }

  async consumeClassInvite(codeHash, now) {
    return this.db.prepare(`
      UPDATE class_invites
      SET use_count = use_count + 1
      WHERE code_hash = ?1
        AND revoked_at IS NULL
        AND expires_at > ?2
        AND use_count < max_uses
        AND EXISTS (
          SELECT 1 FROM classes c
          WHERE c.id = class_invites.class_id AND c.archived_at IS NULL
        )
      RETURNING id, class_id
    `).bind(codeHash, now).first()
  }

  async addClassMember(classId, userId, now) {
    await this.db.prepare(`
      INSERT INTO class_memberships (class_id, user_id, status, joined_at, left_at)
      VALUES (?1, ?2, 'active', ?3, NULL)
      ON CONFLICT(class_id, user_id) DO UPDATE SET
        status = 'active',
        joined_at = excluded.joined_at,
        left_at = NULL
    `).bind(classId, userId, now).run()
  }

  async listClassesForStudent(userId) {
    const result = await this.db.prepare(`
      SELECT
        c.id, c.name, c.teacher_user_id, m.joined_at,
        p.nickname AS teacher_nickname,
        (SELECT COUNT(*) FROM assignments a
          WHERE a.class_id = c.id AND a.status = 'active') AS assignment_count
      FROM class_memberships m
      JOIN classes c ON c.id = m.class_id AND c.archived_at IS NULL
      JOIN profiles p ON p.user_id = c.teacher_user_id
      WHERE m.user_id = ?1 AND m.status = 'active'
      ORDER BY m.joined_at DESC
    `).bind(userId).all()
    return result.results || []
  }

  async createAssignment(record) {
    await this.db.prepare(`
      INSERT INTO assignments (
        id, class_id, created_by, title, chapter_id, level_id,
        due_at, status, created_at, updated_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'active', ?8, ?8)
    `).bind(
      record.id,
      record.classId,
      record.createdBy,
      record.title,
      record.chapterId,
      record.levelId,
      record.dueAt,
      record.createdAt
    ).run()
  }

  async getClassOverview(classId, teacherUserId = null) {
    const classRecord = await this.findClassForTeacher(classId, teacherUserId)
    if (!classRecord) return null
    const [members, assignments] = await this.db.batch([
      this.db.prepare(`
        SELECT u.id AS user_id, u.login_name, p.nickname, m.joined_at
        FROM class_memberships m
        JOIN users u ON u.id = m.user_id AND u.status = 'active'
        JOIN profiles p ON p.user_id = m.user_id
        WHERE m.class_id = ?1 AND m.status = 'active'
        ORDER BY m.joined_at ASC
      `).bind(classId),
      this.db.prepare(`
        SELECT id, title, chapter_id, level_id, due_at, status, created_at
        FROM assignments
        WHERE class_id = ?1
        ORDER BY created_at DESC
        LIMIT 100
      `).bind(classId),
    ])
    return {
      class: classRecord,
      members: members.results || [],
      assignments: assignments.results || [],
    }
  }

  async findRecovery(codeHash) {
    return this.db.prepare(`
      SELECT
        r.code_hash, r.user_id, r.used_at,
        u.login_name_norm, u.status,
        c.password_algorithm, c.password_iterations, c.password_salt, c.password_hash
      FROM recovery_codes r
      JOIN users u ON u.id = r.user_id
      JOIN credentials c ON c.user_id = r.user_id
      WHERE r.code_hash = ?1 AND r.used_at IS NULL
      LIMIT 1
    `).bind(codeHash).first()
  }

  async resetPassword(userId, recoveryCodeHashValue, credential, now) {
    await this.db.batch([
      this.db.prepare(`
        UPDATE credentials
        SET password_algorithm = ?2,
            password_iterations = ?3,
            password_salt = ?4,
            password_hash = ?5,
            password_changed_at = ?6
        WHERE user_id = ?1
      `).bind(
        userId,
        credential.algorithm,
        credential.iterations,
        credential.salt,
        credential.hash,
        now
      ),
      this.db.prepare(
        'UPDATE recovery_codes SET used_at = ?2 WHERE code_hash = ?1 AND used_at IS NULL'
      ).bind(recoveryCodeHashValue, now),
      this.db.prepare(
        'UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?2) WHERE user_id = ?1'
      ).bind(userId, now),
    ])
  }

  async addAudit(event) {
    await this.db.prepare(`
      INSERT INTO audit_events (
        id, actor_user_id, action, target_type, target_id,
        outcome, request_id, metadata_json, created_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
    `).bind(
      event.id,
      event.actorUserId,
      event.action,
      event.targetType,
      event.targetId,
      event.outcome,
      event.requestId,
      event.metadataJson,
      event.createdAt
    ).run()
  }

  async listAuditEvents() {
    const result = await this.db.prepare(`
      SELECT id, actor_user_id, action, target_type, target_id,
             outcome, request_id, metadata_json, created_at
      FROM audit_events
      ORDER BY created_at DESC
      LIMIT 100
    `).all()
    return result.results || []
  }

  async checkRateLimit(counterKey, now, windowMs, limit, blockMs) {
    const current = await this.db.prepare(`
      SELECT window_started_at, count, blocked_until
      FROM security_counters
      WHERE counter_key = ?1
    `).bind(counterKey).first()

    if (current?.blocked_until && current.blocked_until > now) {
      return { allowed: false, retryAfterMs: current.blocked_until - now }
    }

    const windowExpired = !current || current.window_started_at + windowMs <= now
    const nextCount = windowExpired ? 1 : Number(current.count) + 1
    const windowStartedAt = windowExpired ? now : current.window_started_at
    const blockedUntil = nextCount > limit ? now + blockMs : null

    await this.db.prepare(`
      INSERT INTO security_counters (
        counter_key, window_started_at, count, blocked_until, updated_at
      ) VALUES (?1, ?2, ?3, ?4, ?5)
      ON CONFLICT(counter_key) DO UPDATE SET
        window_started_at = excluded.window_started_at,
        count = excluded.count,
        blocked_until = excluded.blocked_until,
        updated_at = excluded.updated_at
    `).bind(counterKey, windowStartedAt, nextCount, blockedUntil, now).run()

    return blockedUntil
      ? { allowed: false, retryAfterMs: blockMs }
      : { allowed: true, remaining: Math.max(0, limit - nextCount) }
  }

  async clearRateLimit(counterKey) {
    await this.db.prepare('DELETE FROM security_counters WHERE counter_key = ?1').bind(counterKey).run()
  }

  async getSystemCounts(now) {
    const [users, sessions, saves, classes, assignments] = await this.db.batch([
      this.db.prepare("SELECT COUNT(*) AS total FROM users WHERE status = 'active'"),
      this.db.prepare(
        'SELECT COUNT(*) AS total FROM sessions WHERE revoked_at IS NULL AND expires_at > ?1'
      ).bind(now),
      this.db.prepare('SELECT COUNT(*) AS total FROM game_saves'),
      this.db.prepare('SELECT COUNT(*) AS total FROM classes WHERE archived_at IS NULL'),
      this.db.prepare("SELECT COUNT(*) AS total FROM assignments WHERE status = 'active'"),
    ])
    return {
      users: Number(users.results?.[0]?.total || 0),
      activeSessions: Number(sessions.results?.[0]?.total || 0),
      saves: Number(saves.results?.[0]?.total || 0),
      classes: Number(classes.results?.[0]?.total || 0),
      activeAssignments: Number(assignments.results?.[0]?.total || 0),
    }
  }
}
