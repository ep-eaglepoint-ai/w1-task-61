export const permissionKeys = {
  usersRead: 'users.read',
  usersManage: 'users.manage',
  sessionsRead: 'sessions.read',
  sessionsRevoke: 'sessions.revoke',
  authSelfRead: 'auth.self.read',
} as const

export const refreshCookiePath = '/api/v1/auth'
