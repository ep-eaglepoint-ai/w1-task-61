import type { AppRole, AuthenticatedUser, ManagedSessionSummary, SessionSummary, UserSummary } from '@leaseops/shared'

import type { DatabaseClient } from '../../db/client.js'

export interface UserRecord {
  id: string
  username: string
  display_name: string
  email: string
  status: 'active' | 'disabled'
  require_mfa: number
}

export interface UserCredentialRecord {
  user_id: string
  password_hash: string
}

export interface UserSessionRecord {
  id: string
  user_id: string
  device_label: string
  refresh_token_hash: string
  csrf_token_hash: string
  last_activity_at: string
  expires_at: string
  revoked_at: string | null
}

export interface ManagedSessionRecord extends UserSessionRecord {
  username: string
  user_display_name: string
  user_roles: string | null
}

export interface MfaSecretRecord {
  user_id: string
  secret: string
  enabled: number
}

function mapRoles(rows: { name: AppRole }[]): AppRole[] {
  return rows.map((row) => row.name)
}

export async function findUserByUsername(database: DatabaseClient, username: string): Promise<UserRecord | null> {
  const rows = await database.query<UserRecord>(
    'SELECT id, username, display_name, email, status, require_mfa FROM users WHERE username = ? LIMIT 1',
    [username],
  )

  return rows[0] ?? null
}

export async function findUserById(database: DatabaseClient, userId: string): Promise<UserRecord | null> {
  const rows = await database.query<UserRecord>(
    'SELECT id, username, display_name, email, status, require_mfa FROM users WHERE id = ? LIMIT 1',
    [userId],
  )

  return rows[0] ?? null
}

export async function findUserByEmail(database: DatabaseClient, email: string): Promise<UserRecord | null> {
  const rows = await database.query<UserRecord>(
    'SELECT id, username, display_name, email, status, require_mfa FROM users WHERE email = ? LIMIT 1',
    [email],
  )

  return rows[0] ?? null
}

export async function findUserCredential(database: DatabaseClient, userId: string): Promise<UserCredentialRecord | null> {
  const rows = await database.query<UserCredentialRecord>(
    'SELECT user_id, password_hash FROM user_credentials WHERE user_id = ? LIMIT 1',
    [userId],
  )

  return rows[0] ?? null
}

export async function getUserRoles(database: DatabaseClient, userId: string): Promise<AppRole[]> {
  const rows = await database.query<{ name: AppRole }>(
    `SELECT roles.name
     FROM roles
     INNER JOIN user_role_assignments ON user_role_assignments.role_id = roles.id
     WHERE user_role_assignments.user_id = ?
     ORDER BY roles.name ASC`,
    [userId],
  )

  return mapRoles(rows)
}

export async function getUserPermissions(database: DatabaseClient, userId: string): Promise<string[]> {
  const rows = await database.query<{ permission_key: string }>(
    `SELECT DISTINCT role_permissions.permission_key
     FROM role_permissions
     INNER JOIN user_role_assignments ON user_role_assignments.role_id = role_permissions.role_id
     WHERE user_role_assignments.user_id = ?
     ORDER BY role_permissions.permission_key ASC`,
    [userId],
  )

  return rows.map((row) => row.permission_key)
}

export async function buildAuthenticatedUser(database: DatabaseClient, user: UserRecord): Promise<AuthenticatedUser> {
  const [roles, permissions, mfaSecret] = await Promise.all([
    getUserRoles(database, user.id),
    getUserPermissions(database, user.id),
    getMfaSecret(database, user.id),
  ])

  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    require_mfa: Boolean(user.require_mfa),
    mfa_enrolled: Boolean(mfaSecret?.enabled),
    roles,
    permissions,
  }
}

export async function listTagAssignmentsForUser(database: DatabaseClient, userId: string): Promise<string[]> {
  const rows = await database.query<{ tag_id: string }>(
    'SELECT tag_id FROM user_tag_assignments WHERE user_id = ? ORDER BY tag_id ASC',
    [userId],
  )

  return rows.map((row) => row.tag_id)
}

export async function listPersonaAssignmentsForUser(database: DatabaseClient, userId: string): Promise<string[]> {
  const rows = await database.query<{ persona_id: string }>(
    'SELECT persona_id FROM user_persona_assignments WHERE user_id = ? ORDER BY persona_id ASC',
    [userId],
  )

  return rows.map((row) => row.persona_id)
}

export async function buildUserSummary(database: DatabaseClient, user: UserRecord): Promise<UserSummary> {
  const [roles, mfaSecret, tagIds, personaIds] = await Promise.all([
    getUserRoles(database, user.id),
    getMfaSecret(database, user.id),
    listTagAssignmentsForUser(database, user.id),
    listPersonaAssignmentsForUser(database, user.id),
  ])

  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    email: user.email,
    status: user.status,
    require_mfa: Boolean(user.require_mfa),
    mfa_enrolled: Boolean(mfaSecret?.enabled),
    roles,
    tag_ids: tagIds,
    persona_ids: personaIds,
  }
}

export async function listUsers(database: DatabaseClient): Promise<UserSummary[]> {
  const users = await database.query<UserRecord>(
    'SELECT id, username, display_name, email, status, require_mfa FROM users ORDER BY created_at ASC',
  )

  return Promise.all(users.map((user) => buildUserSummary(database, user)))
}

export async function listSessionsForUser(
  database: DatabaseClient,
  userId: string,
  currentSessionId?: string,
): Promise<SessionSummary[]> {
  const rows = await database.query<UserSessionRecord>(
    `SELECT id, user_id, device_label, refresh_token_hash, csrf_token_hash, last_activity_at, expires_at, revoked_at
     FROM user_sessions
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 10`,
    [userId],
  )

  return rows.map((row) => ({
    id: row.id,
    device_label: row.device_label,
    is_current: row.id === currentSessionId,
    last_activity_at: new Date(row.last_activity_at).toISOString(),
    expires_at: new Date(row.expires_at).toISOString(),
    revoked_at: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
  }))
}

export async function listManagedSessions(
  database: DatabaseClient,
  currentSessionId?: string,
): Promise<ManagedSessionSummary[]> {
  const rows = await database.query<ManagedSessionRecord>(
    `SELECT
       user_sessions.id,
       user_sessions.user_id,
       user_sessions.device_label,
       user_sessions.refresh_token_hash,
       user_sessions.csrf_token_hash,
       user_sessions.last_activity_at,
       user_sessions.expires_at,
       user_sessions.revoked_at,
       users.username,
       users.display_name AS user_display_name,
       GROUP_CONCAT(DISTINCT roles.name ORDER BY roles.name SEPARATOR ',') AS user_roles
     FROM user_sessions
     INNER JOIN users ON users.id = user_sessions.user_id
     LEFT JOIN user_role_assignments ON user_role_assignments.user_id = users.id
     LEFT JOIN roles ON roles.id = user_role_assignments.role_id
     WHERE user_sessions.revoked_at IS NULL
     GROUP BY user_sessions.id, users.username, users.display_name
     ORDER BY user_sessions.last_activity_at DESC, user_sessions.created_at DESC
     LIMIT 50`,
  )

  return rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    username: row.username,
    user_display_name: row.user_display_name,
    user_roles: row.user_roles ? (row.user_roles.split(',') as AppRole[]) : [],
    device_label: row.device_label,
    is_current: row.id === currentSessionId,
    last_activity_at: new Date(row.last_activity_at).toISOString(),
    expires_at: new Date(row.expires_at).toISOString(),
    revoked_at: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
  }))
}

export async function findSessionById(database: DatabaseClient, sessionId: string): Promise<UserSessionRecord | null> {
  const rows = await database.query<UserSessionRecord>(
    `SELECT id, user_id, device_label, refresh_token_hash, csrf_token_hash, last_activity_at, expires_at, revoked_at
     FROM user_sessions WHERE id = ? LIMIT 1`,
    [sessionId],
  )

  return rows[0] ?? null
}

export async function findSessionByRefreshHash(
  database: DatabaseClient,
  refreshTokenHash: string,
): Promise<UserSessionRecord | null> {
  const rows = await database.query<UserSessionRecord>(
    `SELECT id, user_id, device_label, refresh_token_hash, csrf_token_hash, last_activity_at, expires_at, revoked_at
     FROM user_sessions WHERE refresh_token_hash = ? LIMIT 1`,
    [refreshTokenHash],
  )

  return rows[0] ?? null
}

export async function upsertSession(
  database: DatabaseClient,
  input: {
    id: string
    userId: string
    deviceLabel: string
    refreshTokenHash: string
    csrfTokenHash: string
    expiresAt: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO user_sessions (id, user_id, device_label, refresh_token_hash, csrf_token_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       refresh_token_hash = VALUES(refresh_token_hash),
       csrf_token_hash = VALUES(csrf_token_hash),
       expires_at = VALUES(expires_at),
       revoked_at = NULL,
       revoked_by = NULL,
       last_activity_at = CURRENT_TIMESTAMP`,
    [input.id, input.userId, input.deviceLabel, input.refreshTokenHash, input.csrfTokenHash, input.expiresAt],
  )
}

export async function touchSession(database: DatabaseClient, sessionId: string): Promise<void> {
  await database.execute('UPDATE user_sessions SET last_activity_at = CURRENT_TIMESTAMP WHERE id = ?', [sessionId])
}

export async function revokeSession(database: DatabaseClient, sessionId: string, revokedBy: string): Promise<void> {
  await database.execute(
    'UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP, revoked_by = ? WHERE id = ?',
    [revokedBy, sessionId],
  )
}

export async function recordLoginAttempt(
  database: DatabaseClient,
  username: string,
  success: boolean,
  ipAddress: string | null,
): Promise<void> {
  await database.execute(
    'INSERT INTO login_attempts (username, success, ip_address) VALUES (?, ?, ?)',
    [username, success ? 1 : 0, ipAddress],
  )
}

export async function countRecentFailedAttempts(
  database: DatabaseClient,
  username: string,
  windowMinutes: number,
): Promise<number> {
  const rows = await database.query<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM login_attempts
     WHERE username = ? AND success = 0 AND attempted_at >= (CURRENT_TIMESTAMP - INTERVAL ? MINUTE)`,
    [username, windowMinutes],
  )

  return rows[0]?.count ?? 0
}

export async function getMfaSecret(database: DatabaseClient, userId: string): Promise<MfaSecretRecord | null> {
  const rows = await database.query<MfaSecretRecord>(
    'SELECT user_id, secret, enabled FROM mfa_secrets WHERE user_id = ? LIMIT 1',
    [userId],
  )

  return rows[0] ?? null
}

export async function upsertMfaSecret(
  database: DatabaseClient,
  input: { userId: string; secret: string; enabled: boolean },
): Promise<void> {
  await database.execute(
    `INSERT INTO mfa_secrets (user_id, secret, enabled)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE secret = VALUES(secret), enabled = VALUES(enabled), updated_at = CURRENT_TIMESTAMP`,
    [input.userId, input.secret, input.enabled ? 1 : 0],
  )
}

export async function deleteMfaSecret(database: DatabaseClient, userId: string): Promise<void> {
  await database.execute('DELETE FROM mfa_secrets WHERE user_id = ?', [userId])
}

export async function setUserRequireMfa(database: DatabaseClient, userId: string, requireMfa: boolean): Promise<void> {
  await database.execute('UPDATE users SET require_mfa = ? WHERE id = ?', [requireMfa ? 1 : 0, userId])
}

export async function createUser(
  database: DatabaseClient,
  input: {
    id: string
    username: string
    displayName: string
    email: string
    passwordHash: string
    requireMfa: boolean
    roleNames: AppRole[]
    tagIds?: string[]
    personaIds?: string[]
  },
): Promise<void> {
  await database.execute(
    'INSERT INTO users (id, username, display_name, email, status, require_mfa) VALUES (?, ?, ?, ?, ?, ?)',
    [input.id, input.username, input.displayName, input.email, 'active', input.requireMfa ? 1 : 0],
  )
  await database.execute('INSERT INTO user_credentials (user_id, password_hash) VALUES (?, ?)', [input.id, input.passwordHash])

  await replaceUserRoles(database, input.id, input.roleNames)
  await replaceUserAudienceAssignments(database, input.id, input.tagIds ?? [], input.personaIds ?? [])
}

export async function replaceUserRoles(database: DatabaseClient, userId: string, roleNames: AppRole[]): Promise<void> {
  await database.execute('DELETE FROM user_role_assignments WHERE user_id = ?', [userId])

  for (const roleName of roleNames) {
    const role = await database.query<{ id: string }>('SELECT id FROM roles WHERE name = ? LIMIT 1', [roleName])

    if (role[0]) {
      await database.execute('INSERT INTO user_role_assignments (user_id, role_id) VALUES (?, ?)', [userId, role[0].id])
    }
  }
}

export async function replaceUserAudienceAssignments(
  database: DatabaseClient,
  userId: string,
  tagIds: string[],
  personaIds: string[],
): Promise<void> {
  await database.execute('DELETE FROM user_tag_assignments WHERE user_id = ?', [userId])
  await database.execute('DELETE FROM user_persona_assignments WHERE user_id = ?', [userId])

  for (const tagId of tagIds) {
    await database.execute('INSERT IGNORE INTO user_tag_assignments (user_id, tag_id) VALUES (?, ?)', [userId, tagId])
  }

  for (const personaId of personaIds) {
    await database.execute('INSERT IGNORE INTO user_persona_assignments (user_id, persona_id) VALUES (?, ?)', [userId, personaId])
  }
}

export async function updateUserRecord(
  database: DatabaseClient,
  input: {
    userId: string
    displayName: string
    email: string
    status: 'active' | 'disabled'
    requireMfa: boolean
  },
): Promise<void> {
  await database.execute(
    'UPDATE users SET display_name = ?, email = ?, status = ?, require_mfa = ? WHERE id = ?',
    [input.displayName, input.email, input.status, input.requireMfa ? 1 : 0, input.userId],
  )
}

export async function updateUserPasswordHash(database: DatabaseClient, userId: string, passwordHash: string): Promise<void> {
  await database.execute(
    'UPDATE user_credentials SET password_hash = ?, password_updated_at = CURRENT_TIMESTAMP WHERE user_id = ?',
    [passwordHash, userId],
  )
}

export async function revokeAllSessionsForUser(
  database: DatabaseClient,
  userId: string,
  revokedBy: string,
  exceptSessionId?: string,
): Promise<void> {
  if (exceptSessionId) {
    await database.execute(
      'UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP, revoked_by = ? WHERE user_id = ? AND revoked_at IS NULL AND id <> ?',
      [revokedBy, userId, exceptSessionId],
    )
    return
  }

  await database.execute(
    'UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP, revoked_by = ? WHERE user_id = ? AND revoked_at IS NULL',
    [revokedBy, userId],
  )
}

export async function ensureBootstrapAdmin(
  database: DatabaseClient,
  input: {
    id: string
    username: string
    displayName: string
    email: string
    passwordHash: string
  },
): Promise<void> {
  const existingById = await findUserById(database, input.id)
  const existingByUsername = existingById ? null : await findUserByUsername(database, input.username)
  const existing = existingById ?? existingByUsername

  if (!existing) {
    await database.execute(
      'INSERT INTO users (id, username, display_name, email, status, require_mfa) VALUES (?, ?, ?, ?, ?, ?)',
      [input.id, input.username, input.displayName, input.email, 'active', 0],
    )
    await database.execute('INSERT INTO user_credentials (user_id, password_hash) VALUES (?, ?)', [input.id, input.passwordHash])
  } else {
    await database.execute(
      'UPDATE users SET username = ?, display_name = ?, email = ?, status = ?, require_mfa = ? WHERE id = ?',
      [input.username, input.displayName, input.email, 'active', 0, existing.id],
    )
    await database.execute('UPDATE user_credentials SET password_hash = ?, password_updated_at = CURRENT_TIMESTAMP WHERE user_id = ?', [input.passwordHash, existing.id])
  }

  const user = (await findUserById(database, input.id)) ?? (await findUserByUsername(database, input.username))

  if (user) {
    const role = await database.query<{ id: string }>('SELECT id FROM roles WHERE name = ? LIMIT 1', ['administrator'])

    if (role[0]) {
      await database.execute(
        'INSERT IGNORE INTO user_role_assignments (user_id, role_id) VALUES (?, ?)',
        [user.id, role[0].id],
      )
    }
  }
}

export async function storeNonce(database: DatabaseClient, sessionId: string, nonce: string): Promise<void> {
  await database.execute('INSERT INTO request_nonces (session_id, nonce) VALUES (?, ?)', [sessionId, nonce])
}
